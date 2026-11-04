---
title: Start here
description: Pick the page and the runnable example that match what you are building, from the smallest OP to production operations.
pageClass: pg-getting-started-start-here
---

# Start here

The documentation is organised by topic, and the topics are many. This page goes the other way: find what you want to build, then open the page that explains it and the example that runs it.

Each example is a self-contained program in the [`examples/`](https://github.com/libraz/go-oidc-provider/tree/main/examples) directory of the source repository. Examples build behind the `example` build tag, so run one from its own directory:

```sh
cd examples/01-minimal && GOWORK=off go run -tags example .
```

New to the library? Do the first row, then come back for the row that matches your deployment.

## From a goal to a page

| I want to... | Read | Run |
|---|---|---|
| Decide which client types, profile and options my deployment needs | [Choose a configuration](/getting-started/choose-configuration) | the example named in the row you pick |
| Get the smallest OP running | [Minimal OP](/getting-started/minimal), [Minimal OP and RP pair](/use-cases/minimal-op) | [`01-minimal`](https://github.com/libraz/go-oidc-provider/tree/main/examples/01-minimal) |
| Use my existing users table and database | [Integrate with an existing database](/getting-started/existing-db), [Bring your own user store](/use-cases/byo-userstore), [Persistent storage (SQL)](/use-cases/sql-store) | [`24-byo-userstore`](https://github.com/libraz/go-oidc-provider/tree/main/examples/24-byo-userstore), [`53-production-sql`](https://github.com/libraz/go-oidc-provider/tree/main/examples/53-production-sql) |
| Build my login screens as a SPA | [SPA / custom interaction](/use-cases/spa-custom-interaction). Option: `WithUI(op.SPAUI{...})` | [`10-react-login`](https://github.com/libraz/go-oidc-provider/tree/main/examples/10-react-login), [`17-spa-composite-store`](https://github.com/libraz/go-oidc-provider/tree/main/examples/17-spa-composite-store) |
| Let my SPA be the relying party that signs users in | [CORS for SPA](/use-cases/cors-spa). Options: `op.PublicClient` in `WithStaticClients`, `WithCORSOrigins` | [`14-cors-spa`](https://github.com/libraz/go-oidc-provider/tree/main/examples/14-cors-spa) |
| Sign users in to my own web app without a consent screen (first-party web login) | [First-party consent skip](/use-cases/first-party). Options: `WithFirstPartyClients`, plus `WithStaticClients` for the same client IDs; not combinable with a FAPI 2.0 profile | [`40-first-party-skip-consent`](https://github.com/libraz/go-oidc-provider/tree/main/examples/40-first-party-skip-consent) |
| Issue tokens to a backend service (machine-to-machine) | [client_credentials](/use-cases/client-credentials). Options: `WithGrants(grant.ClientCredentials)` (`WithGrants` replaces the default grant set, so an app that also has browser login lists all its grants: `grant.AuthorizationCode`, `grant.RefreshToken`, `grant.ClientCredentials`), `WithStaticClients` with a confidential client, `WithScope`, and `WithHighEntropyClientSecrets` for generated secrets | [`05-client-credentials`](https://github.com/libraz/go-oidc-provider/tree/main/examples/05-client-credentials) |
| Run a FAPI 2.0 API | [FAPI 2.0 Baseline](/use-cases/fapi2-baseline), and [FAPI 2.0 Message Signing](/use-cases/fapi2-message-signing) for signed requests and responses. Options: `WithProfile(profile.FAPI2Baseline)`, `WithStaticClients`. The profile enables DPoP for you; add `WithFeature(feature.MTLS)` to use mTLS instead | [`03-fapi2`](https://github.com/libraz/go-oidc-provider/tree/main/examples/03-fapi2), [`50-fapi-tls-jwks`](https://github.com/libraz/go-oidc-provider/tree/main/examples/50-fapi-tls-jwks) |
| Accept MCP-style public clients that identify themselves by URL | [MCP authorization server](/use-cases/mcp-authorization-server). Options: `WithClientIDMetadataDocuments`, `WithProtectedResources` | none |
| Require a second factor or step-up | [MFA / step-up](/use-cases/mfa-step-up) | [`20-mfa-totp`](https://github.com/libraz/go-oidc-provider/tree/main/examples/20-mfa-totp), [`23-step-up`](https://github.com/libraz/go-oidc-provider/tree/main/examples/23-step-up), [`28-email-otp-recovery`](https://github.com/libraz/go-oidc-provider/tree/main/examples/28-email-otp-recovery) |
| Let users sign in with a passkey instead of a password | [Passwordless passkey](/use-cases/passwordless-passkey). Options: `WithLoginFlow` with `PrimaryPasskey` and `WithUI(op.SPAUI{...})` (the built-in HTML pages cannot run the WebAuthn ceremony), plus `WithUserStore` when the flow has no `PrimaryPassword` | [`29-passkey`](https://github.com/libraz/go-oidc-provider/tree/main/examples/29-passkey) |
| Protect my API with the OP's tokens | [Protect an API](/use-cases/resource-server) | [`36-resource-server`](https://github.com/libraz/go-oidc-provider/tree/main/examples/36-resource-server) |
| Mount the OP under an existing router | [Mount on your router](/getting-started/mount) | [`36-resource-server`](https://github.com/libraz/go-oidc-provider/tree/main/examples/36-resource-server) |
| Run it in production | [Go-live checklist](/operations/go-live), [Key rotation](/operations/key-rotation), [Storage maintenance](/operations/storage-maintenance), [Client onboarding](/use-cases/client-onboarding) | [`53-production-sql`](https://github.com/libraz/go-oidc-provider/tree/main/examples/53-production-sql) |
| Move users with bcrypt hashes over without a reset | [Migrating bcrypt passwords](/use-cases/legacy-passwords) | [`53-production-sql`](https://github.com/libraz/go-oidc-provider/tree/main/examples/53-production-sql) |

Example 53 appears in several rows because it is the one program that wires the production pieces together: signing and cookie keys read from files, a SQL schema checked at startup, a reloadable handler driven by SIGHUP, a retention sweep, an existing users table with bcrypt hashes, a command that synchronises static clients, and graceful shutdown. It defaults to SQLite so it runs without a database server. A real deployment switches to MySQL or PostgreSQL by opening that database's driver and passing the matching dialect to the SQL store.

## If your goal is not in the table

- [Use cases](/use-cases/) lists every example and the page that goes with it, grouped by topic.
- [Concepts](/concepts/) explains OAuth and OIDC from the three roles up, for the options you are about to set.
- [Required options](/getting-started/required-options) names what `op.New` refuses to start without.
- [Reference](/reference/options) is the option-by-option listing.
