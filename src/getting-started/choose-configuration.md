---
title: Choose a configuration
description: Pick your deployment (web SSO, B2B SaaS, mobile, SPA, machine-to-machine, FAPI 2.0) and read off the client type, profile, sender constraint and example.
pageClass: pg-getting-started-choose-configuration
---

# Choose a configuration

Where will your app handle tokens? A timesheet app whose Go server receives tokens needs a different client type from one that handles them entirely in browser JavaScript. Answer the questions below or compare the seven cards, then open the guide closest to your situation.

<ConfigWizard />

**If you use the SQL store**, the default set is the 13 tables a code-flow OP with password login reads; [`TABLES.md`](https://github.com/libraz/go-oidc-provider/blob/main/op/storeadapter/sql/schema/TABLES.md#which-tables-a-configuration-reads) lists them, and the other tables an option adds. Apply every migration file whichever shape you pick. A table that no feature of your configuration writes to stays empty. A bundled `oidc_users` table is needed only when you pass the adapter's own user store, and your own users table (the usual case, see [Integrate with an existing database](/getting-started/existing-db)) needs none.

## Reading the card fields

- **Client type** is the seed passed to `op.WithStaticClients`. The seed fixes the token-endpoint authentication method, so `op.PublicClient` means `none` with PKCE, `op.ConfidentialClient` a client secret, and the private-key and certificate seeds an asymmetric method. Dynamic registration and an admin API create the same kinds of client at run time ([Client onboarding](/use-cases/client-onboarding)).
- **Profile** is one per OP, not per client. `profile.OAuth21` is what an OP gets without `op.WithProfile`; it requires PKCE for the authorization code flow. A FAPI profile narrows client authentication to asymmetric methods for every client, so public clients and shared-secret clients cannot share an OP with it. Run a SPA and a FAPI API as two OPs, or leave the FAPI profile out.
- **Consent** normally appears on first use. The provider may skip the prompt when an earlier approval covers the request. To skip consent for your own apps, list statically registered clients in `op.WithFirstPartyClients`. This option is incompatible with FAPI 2.0 profiles.
- **Sender constraint** binds a token to a key or certificate. A FAPI profile requires one; the other shapes run on bearer tokens unless you enable `feature.DPoP` or `feature.MTLS`. [Sender constraint](/concepts/sender-constraint) compares the two.
- **Subject type** is `public` unless `op.WithPairwiseSubject` is set and the client asks for `pairwise`. The mode is fixed once grants exist, so decide it before launch.

## Mixing shapes

One OP serves several client types at once under `profile.OAuth21`: a first-party web app, a SPA, a native app and a machine client differ only in their seed. The profile and the grant set are the OP-wide settings. `op.WithGrants` replaces the default grant set, so an OP that has browser logins and machine clients lists all of them: `grant.AuthorizationCode`, `grant.RefreshToken` and `grant.ClientCredentials`.

## Tenants that own their users {#tenants-that-own-their-users}

An OP has exactly one issuer: `op.WithIssuer` is single-valued, and the issuer is the `iss` of every token and the root of the discovery document. When each tenant owns its users and must be its own issuer, run one `op.Provider` per tenant. Give each its own store, or its own table prefix on a shared database with `oidcsql.WithTablePrefix`, and mount it under its issuer path (`https://login.example.com/tenant-a`, `https://login.example.com/tenant-b`). [Issuer](/concepts/issuer) explains the subpath form and the two discovery locations. This differs from the B2B SaaS card above, where the tenants are relying parties of one OP and only their `sub` values are kept apart.

## Read next

- [Start here](/getting-started/start-here) — pick the next page by goal.
- [Required options](/getting-started/required-options) — what `op.New` refuses to start without.
- [Declaring a security profile](/use-cases/security-profile) — the profiles side by side.
