---
title: Start here
description: Pick the page and the runnable example that match what you are building, from the smallest OP to production operations.
pageClass: pg-getting-started-start-here
---

# Start here

Imagine a staff portal and a timesheet app that share employee accounts. An OpenID Provider (OP) checks the employee’s identity and tells each app who signed in. This library lets your Go service act as that provider. If your app only needs to sign in through an existing provider, use an OIDC client library for the app, also called the relying party (RP).

- **See a sign-in from start to finish** with the [demo below](#first-login). It runs both the app and the provider.
- **Add a provider to your Go project** by [installing the library](/getting-started/install) and [running the provider on its own](/getting-started/minimal).
- **Learn how sign-in differs from permission to call an API** in the [OAuth 2.0 and OpenID Connect primer](/concepts/oauth2-oidc-primer).

## Your first browser sign-in {#first-login}

You need Go 1.26 or later, Git, a browser and free ports 8080 and 9090. The sample listens on all network interfaces on both ports. Use a trusted development environment and only the demo account.

### Get the examples

Run these commands once in a terminal. Installing with `go get` alone does not put `examples` in your working directory. If you already have a checkout, go to the root of the library repository and skip to the next step.

```sh
git clone --branch v1.6.0 https://github.com/libraz/go-oidc-provider.git
cd go-oidc-provider
```

### Start the app and provider together

```sh
(cd examples/01-minimal && GOWORK=off go run -tags example .)
```

Leave the terminal running and switch to your browser.

1. Open the app (RP) at `http://127.0.0.1:9090/` and choose **Log in via the OP**.
2. On the provider at port `8080`, enter `demo` for both username and password. Approve access if prompted. The provider may remember earlier consent.
3. Look for `"sub": "demo-user"` in the JSON on the app’s `/me` page. These fields are the claims from the ID token the app verified. The issuer (`iss`) is `http://127.0.0.1:8080`, the subject (`sub`) identifies the user at that issuer, and the audience (`aud`) names the app, `demo-rp`.

If the root of port `8080` returns 404, start at `9090`. If you see `address already in use`, stop any earlier sample using the same port. Press Ctrl+C in the terminal to stop this demo. After a restart, close old sign-in tabs and begin again at step 1.

## From a goal to a page

| I want to... | Read | Run |
|---|---|---|
| Decide which client types, profile and options my deployment needs | [Choose a configuration](/getting-started/choose-configuration) | the example on your chosen card |
| Get the smallest OP running | [Minimal OP](/getting-started/minimal), [Minimal OP and RP pair](/use-cases/minimal-op) | [`01-minimal`](https://github.com/libraz/go-oidc-provider/tree/main/examples/01-minimal) |
| Use my existing users table and database | [Integrate with an existing database](/getting-started/existing-db), [Bring your own user store](/use-cases/byo-userstore), [Persistent storage (SQL)](/use-cases/sql-store) | [`24-byo-userstore`](https://github.com/libraz/go-oidc-provider/tree/main/examples/24-byo-userstore), [`53-production-sql`](https://github.com/libraz/go-oidc-provider/tree/main/examples/53-production-sql) |
| Build my login screens as a SPA | [SPA / custom interaction](/use-cases/spa-custom-interaction) | [`10-react-login`](https://github.com/libraz/go-oidc-provider/tree/main/examples/10-react-login), [`17-spa-composite-store`](https://github.com/libraz/go-oidc-provider/tree/main/examples/17-spa-composite-store) |
| Let my SPA be the relying party that signs users in | [CORS for SPA](/use-cases/cors-spa) | [`14-cors-spa`](https://github.com/libraz/go-oidc-provider/tree/main/examples/14-cors-spa) |
| Sign users in to my own web app without a consent screen (first-party web login) | [First-party consent skip](/use-cases/first-party) | [`40-first-party-skip-consent`](https://github.com/libraz/go-oidc-provider/tree/main/examples/40-first-party-skip-consent) |
| Let a nightly reporting job call an API as itself | [client_credentials](/use-cases/client-credentials) | [`05-client-credentials`](https://github.com/libraz/go-oidc-provider/tree/main/examples/05-client-credentials) |
| Run a FAPI 2.0 API | [FAPI 2.0 Baseline](/use-cases/fapi2-baseline), and [FAPI 2.0 Message Signing](/use-cases/fapi2-message-signing) for signed requests and responses | [`03-fapi2`](https://github.com/libraz/go-oidc-provider/tree/main/examples/03-fapi2), [`50-fapi-tls-jwks`](https://github.com/libraz/go-oidc-provider/tree/main/examples/50-fapi-tls-jwks) |
| Accept MCP-style public clients that identify themselves by URL | [MCP authorization server](/use-cases/mcp-authorization-server) | none |
| Require a second factor or step-up | [MFA / step-up](/use-cases/mfa-step-up) | [`20-mfa-totp`](https://github.com/libraz/go-oidc-provider/tree/main/examples/20-mfa-totp), [`23-step-up`](https://github.com/libraz/go-oidc-provider/tree/main/examples/23-step-up), [`28-email-otp-recovery`](https://github.com/libraz/go-oidc-provider/tree/main/examples/28-email-otp-recovery) |
| Let users sign in with a passkey instead of a password | [Passwordless passkey](/use-cases/passwordless-passkey) | [`29-passkey`](https://github.com/libraz/go-oidc-provider/tree/main/examples/29-passkey) |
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
