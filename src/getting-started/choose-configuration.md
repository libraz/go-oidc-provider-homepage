---
title: Choose a configuration
description: Match your deployment to a row (first-party web SSO, B2B SaaS, tenant-owned issuers, mobile, SPA, machine-to-machine, FAPI 2.0) and read off the client type, profile, consent, sender constraint, subject type, tables and example.
pageClass: pg-getting-started-choose-configuration
---

# Choose a configuration

Seven deployment shapes cover most OPs. Find the row that matches yours, then read the page named in its first column. Every cell below is the choice that shape needs, not the only one the library allows.

| Deployment | Client type (seed) | Profile | Consent | Sender constraint | Subject type | Tables beyond the default set | Example |
|---|---|---|---|---|---|---|---|
| First-party web SSO ([guide](/use-cases/first-party)) | `op.ConfidentialClient` for a server-side app, or `op.PublicClient` | `profile.OAuth21` (the default) | skipped for the clients in `WithFirstPartyClients` | none | public | none | [`40-first-party-skip-consent`](https://github.com/libraz/go-oidc-provider/tree/main/examples/40-first-party-skip-consent) |
| B2B SaaS where the tenants are RPs of one OP ([guide](/use-cases/pairwise-subject)) | one `op.ConfidentialClient` per tenant with `SubjectType: "pairwise"`; tenants onboard through dynamic registration | `profile.OAuth21` | shown; a dynamically registered client cannot be first-party | none | pairwise (`WithPairwiseSubject(salt)`) | `oidc_initial_access_tokens` and `oidc_registration_access_tokens` when tenants register dynamically | [`34-pairwise-saas`](https://github.com/libraz/go-oidc-provider/tree/main/examples/34-pairwise-saas), [`41-dynamic-registration`](https://github.com/libraz/go-oidc-provider/tree/main/examples/41-dynamic-registration) |
| Multi-tenant where each tenant owns its users and its issuer ([guide](/concepts/issuer)) | the tenant's own seeds, in that tenant's provider | `profile.OAuth21` | shown | none | public | one full table set per tenant (`oidcsql.WithTablePrefix`), or one database per tenant | none; one `op.Provider` per issuer, see [Tenants that own their users](#tenants-that-own-their-users) |
| Mobile or native app ([guide](/concepts/redirect-uri)) | `op.PublicClient` with `ApplicationType: "native"` | `profile.OAuth21` | shown | none; DPoP is optional and binds a public client's refresh chain | public | none | [`38-native-app`](https://github.com/libraz/go-oidc-provider/tree/main/examples/38-native-app): a public client with PKCE and a loopback `127.0.0.1` redirect |
| SPA ([guide](/use-cases/cors-spa)) | `op.PublicClient` | `profile.OAuth21` | shown | none; DPoP is optional | public | none | [`14-cors-spa`](https://github.com/libraz/go-oidc-provider/tree/main/examples/14-cors-spa); the login screens as a SPA: [`10-react-login`](https://github.com/libraz/go-oidc-provider/tree/main/examples/10-react-login) |
| Machine-to-machine ([guide](/use-cases/client-credentials)) | `op.ConfidentialClient`, or `op.PrivateKeyJWTClient` | `profile.OAuth21`, with `WithGrants(grant.ClientCredentials)`; `WithGrants` replaces the default grant set, so also list `grant.AuthorizationCode` (and `grant.RefreshToken`) when browser login must keep working | none; no user takes part | none; DPoP or mTLS is optional | not applicable | none; the four tables only browser logins use stay empty | [`05-client-credentials`](https://github.com/libraz/go-oidc-provider/tree/main/examples/05-client-credentials) |
| FAPI 2.0, open banking ([guide](/use-cases/fapi2-baseline)) | `op.PrivateKeyJWTClient`; with `feature.MTLS`, `op.TLSClientAuthClient` or `op.SelfSignedTLSClientAuthClient` | `profile.FAPI2Baseline`, or `profile.FAPI2MessageSigning` ([guide](/use-cases/fapi2-message-signing)) | shown; `WithFirstPartyClients` is refused | DPoP (enabled by the profile) or mTLS (`feature.MTLS`) | public | `oidc_par_records` | [`03-fapi2`](https://github.com/libraz/go-oidc-provider/tree/main/examples/03-fapi2), [`50-fapi-tls-jwks`](https://github.com/libraz/go-oidc-provider/tree/main/examples/50-fapi-tls-jwks), [`51-dpop-nonce`](https://github.com/libraz/go-oidc-provider/tree/main/examples/51-dpop-nonce) |

The default set is the 13 tables a code-flow OP with password login reads; [`TABLES.md`](https://github.com/libraz/go-oidc-provider/blob/main/op/storeadapter/sql/schema/TABLES.md#which-tables-a-configuration-reads) lists them, and the other tables an option adds. Apply every migration file whichever row you pick. A table that no feature of your configuration writes to stays empty. A bundled `oidc_users` table is needed only when you pass the adapter's own user store, and your own users table (the usual case, see [Integrate with an existing database](/getting-started/existing-db)) needs none.

## Reading the columns

- **Client type** is the seed passed to `op.WithStaticClients`. The seed fixes the token-endpoint authentication method, so `op.PublicClient` means `none` with PKCE, `op.ConfidentialClient` a client secret, and the private-key and certificate seeds an asymmetric method. Dynamic registration and an admin API create the same kinds of client at run time ([Client onboarding](/use-cases/client-onboarding)).
- **Profile** is one per OP, not per client. `profile.OAuth21` is what an OP gets without `op.WithProfile`; it requires PKCE and nothing else. A FAPI profile narrows client authentication to asymmetric methods for every client, so public clients and shared-secret clients cannot share an OP with it. Run a SPA and a FAPI API as two OPs, or leave the FAPI profile out.
- **Consent** is shown unless a static client is listed in `op.WithFirstPartyClients`. The list accepts only statically seeded clients and is refused together with a FAPI 2.0 profile.
- **Sender constraint** binds a token to a key or certificate. A FAPI profile requires one; the other rows run on bearer tokens unless you enable `feature.DPoP` or `feature.MTLS`. [Sender constraint](/concepts/sender-constraint) compares the two.
- **Subject type** is `public` unless `op.WithPairwiseSubject` is set and the client asks for `pairwise`. The mode is fixed once grants exist, so decide it before launch.

## Mixing shapes

One OP serves several client types at once under `profile.OAuth21`: a first-party web app, a SPA, a native app and a machine client differ only in their seed. The profile and the grant set are the OP-wide settings. `op.WithGrants` replaces the default grant set, so an OP that has browser logins and machine clients lists all of them: `grant.AuthorizationCode`, `grant.RefreshToken` and `grant.ClientCredentials`.

## Tenants that own their users {#tenants-that-own-their-users}

An OP has exactly one issuer: `op.WithIssuer` is single-valued, and the issuer is the `iss` of every token and the root of the discovery document. When each tenant owns its users and must be its own issuer, run one `op.Provider` per tenant. Give each its own store, or its own table prefix on a shared database with `oidcsql.WithTablePrefix`, and mount it under its issuer path (`https://login.example.com/tenant-a`, `https://login.example.com/tenant-b`). [Issuer](/concepts/issuer) explains the subpath form and the two discovery locations. This differs from the B2B row above, where the tenants are relying parties of one OP and only their `sub` values are kept apart.

## Read next

- [Start here](/getting-started/start-here) — pick the next page by goal.
- [Required options](/getting-started/required-options) — what `op.New` refuses to start without.
- [Declaring a security profile](/use-cases/security-profile) — the profiles side by side.
