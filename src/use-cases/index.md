---
title: Use cases
description: Choose a flow for web sign-in, service calls, delegated API access, device approval or step-up authentication.
pageClass: pg-use-cases-index
---

# Use cases

Start with two questions. Whose permissions does the application need? If a person must approve access, which device can they use?

| What you are building | Which flow fits | What to check |
|---|---|---|
| A customer signs in to an order history page. | [Authorization code with PKCE](/use-cases/minimal-op) | The web app verifies the ID Token and identifies the account by `iss` and `sub`. It uses an access token to call the orders API. |
| A nightly job reads orders for reconciliation. | [Client credentials](/use-cases/client-credentials) | The job acts under its own identity. Give it read access to the orders API and check that it cannot modify orders. |
| A customer opens an order and the orders service needs to look up delivery details on their behalf. | [Token exchange](/use-cases/token-exchange) | The delivery API gets a token addressed to it. The customer remains the subject and the orders service is the current actor. |
| A TV displays a sign-in code before it knows who is watching. | [Device authorization](/use-cases/device-code) | The viewer enters the code on a phone and approves access. The TV polls for the result. |
| A checkout terminal already knows which member to contact. | [CIBA](/use-cases/ciba) | Your application sends the request to the member’s registered device. The cashier never needs the member’s password. |
| Customers can view a profile after signing in, but changing a payout account requires a second factor. | [Step-up authentication](/use-cases/mfa-step-up) | Before saving the change, verify that the new ID Token identifies the same user and meets the required authentication level. |

To try a browser sign-in, run this command from the [library checkout](/getting-started/start-here#first-login) and open `http://127.0.0.1:9090/`. Sign in with `demo` as both username and password, approve access if prompted and inspect the verified claims on `/me`.

```sh
(cd examples/01-minimal && GOWORK=off go run -tags example .)
```

[Start here](/getting-started/start-here) maps common tasks to configuration options and runnable examples.

<figure class="fig">
  <div class="fig-head">A reading order for these pages</div>
  <svg class="fig-svg" role="img" aria-labelledby="uc-index-title" viewBox="0 0 960 536" xmlns="http://www.w3.org/2000/svg">
    <title id="uc-index-title">Start from the minimal OP, then branch into whichever of the five areas the deployment actually needs: profile and flow, UI, storage and authentication, advanced grants, or cryptography and operations.</title>
    <rect class="fg-box fg-box--accent" x="32" y="232" width="256" height="72" rx="8"/>
    <text class="fg-t fg-accent" x="48" y="260">Minimal OP</text>
    <text class="fg-s" x="48" y="284">get it booting first</text>
    <!-- bus -->
    <path class="fg-leader" d="M288,268 H312 M312,60 V476"/>
    <path class="fg-edge fg-edge--thin" d="M312,60 H336" marker-end="url(#fg-a)"/>
    <rect class="fg-box" x="336" y="24" width="592" height="72" rx="8"/>
    <text class="fg-t" x="352" y="52">Profile and flow</text>
    <text class="fg-s" x="352" y="76">FAPI, CIBA, device code, token exchange</text>
    <path class="fg-edge fg-edge--thin" d="M312,164 H336" marker-end="url(#fg-a)"/>
    <rect class="fg-box" x="336" y="128" width="592" height="72" rx="8"/>
    <text class="fg-t" x="352" y="156">UI and SPA</text>
    <text class="fg-s" x="352" y="180">custom screens, the account chooser, step-up MFA</text>
    <path class="fg-edge fg-edge--thin" d="M312,268 H336" marker-end="url(#fg-a)"/>
    <rect class="fg-box" x="336" y="232" width="592" height="72" rx="8"/>
    <text class="fg-t" x="352" y="260">Storage and authentication</text>
    <text class="fg-s" x="352" y="284">SQL, DynamoDB, Redis, your own user store</text>
    <path class="fg-edge fg-edge--thin" d="M312,372 H336" marker-end="url(#fg-a)"/>
    <rect class="fg-box" x="336" y="336" width="592" height="72" rx="8"/>
    <text class="fg-t" x="352" y="364">Advanced grants</text>
    <text class="fg-s" x="352" y="388">grant management, authorization details, dynamic registration</text>
    <path class="fg-edge fg-edge--thin" d="M312,476 H336" marker-end="url(#fg-a)"/>
    <rect class="fg-box" x="336" y="440" width="592" height="72" rx="8"/>
    <text class="fg-t" x="352" y="468">Cryptography and operations</text>
    <text class="fg-s" x="352" y="492">JWE, pairwise subjects, protected-resource metadata</text>
  </svg>
  <figcaption class="fig-note">The five rows are independent — take the one that matches what you are building. Only the box on the left has to come first.</figcaption>
</figure>

## The reference application

Use [`sample/`](https://github.com/libraz/go-oidc-provider/tree/main/sample) to try the full account lifecycle, from creating an account to signing in with it. One `docker compose up` starts the application with MySQL and Redis, combined through `op/storeadapter/composite`. You can try the following features.

- signup owned by the application: account creation itself stays with the application, which plugs into the library's [registration seam](/use-cases/custom-authenticator#registration-step) (`LoginFlow.Registration` and `prompt=create`)
- Argon2id password storage
- login and consent through an [`interaction.Driver`](/use-cases/spa-custom-interaction) the application implements itself
- TOTP enrolment from an account settings page
- a relying party completing the round-trip

```sh
docker compose -f sample/compose.yaml up -d --build
```

The Compose file publishes the OP and RP only on `127.0.0.1`. The sample protects application-owned POST routes with a double-submit CSRF token and an `Origin` check; password changes and TOTP enrolment confirmation also require the current password, verified with `op.VerifyPassword`. These protections belong to the application, outside the OP's interaction endpoint.

Its consent page is a worked example of granular per-scope consent, which the [bundled HTML driver](/use-cases/custom-consent-ui) deliberately does not offer. Treat it as a demonstration rather than a template: the schema is one embedder's model, signing and cookie keys are regenerated on every start, and it is not built to be hosted.

## Index

Every example folder maps to one of the use-case pages below.

### Bootstrap & wiring

| Use case | Example | Page |
|---|---|---|
| Smallest possible OP | [`01-minimal`](https://github.com/libraz/go-oidc-provider/tree/main/examples/01-minimal) | [Minimal OP and RP pair](/use-cases/minimal-op) |
| Comprehensive bundle (every option a typical embedder uses) | [`02-bundle`](https://github.com/libraz/go-oidc-provider/tree/main/examples/02-bundle) | [Comprehensive bundle](/use-cases/bundle) |

### Profile & flow

| Use case | Example | Page |
|---|---|---|
| Declare OAuth 2.1 or legacy OIDC posture | [`00-security-profile`](https://github.com/libraz/go-oidc-provider/tree/main/examples/00-security-profile) | [Declaring a security profile](/use-cases/security-profile) |
| Plain OAuth 2.0 alongside OIDC | [`04-oauth2-only`](https://github.com/libraz/go-oidc-provider/tree/main/examples/04-oauth2-only) | [OAuth 2.0 (no openid)](/use-cases/oauth2-only) |
| FAPI 2.0 Baseline (library PAR + JAR + DPoP default) | [`03-fapi2`](https://github.com/libraz/go-oidc-provider/tree/main/examples/03-fapi2) | [FAPI 2.0 Baseline](/use-cases/fapi2-baseline) |
| FAPI 2.0 Message Signing (signed requests, JARM, signed introspection, DPoP nonce source) | [`54-fapi2-message-signing`](https://github.com/libraz/go-oidc-provider/tree/main/examples/54-fapi2-message-signing), and [`51-dpop-nonce`](https://github.com/libraz/go-oidc-provider/tree/main/examples/51-dpop-nonce) for the nonce handshake | [FAPI 2.0 Message Signing](/use-cases/fapi2-message-signing) |
| FAPI 2.0 with certificate-bound tokens behind a TLS-terminating proxy (`WithMTLSProxy` + `WithTrustedProxies`) | [`55-mtls-proxy`](https://github.com/libraz/go-oidc-provider/tree/main/examples/55-mtls-proxy) | [FAPI 2.0 Baseline](/use-cases/fapi2-baseline#behind-a-tls-terminating-proxy) |
| Native app: public client, PKCE, loopback `127.0.0.1` redirect | [`38-native-app`](https://github.com/libraz/go-oidc-provider/tree/main/examples/38-native-app) | [Choose a configuration](/getting-started/choose-configuration) |
| Service-to-service tokens | [`05-client-credentials`](https://github.com/libraz/go-oidc-provider/tree/main/examples/05-client-credentials) | [client_credentials](/use-cases/client-credentials) |
| MCP clients that identify themselves by an HTTPS URL, with no pre-registration | none | [MCP authorization server](/use-cases/mcp-authorization-server) |
| DPoP server nonce flow | [`51-dpop-nonce`](https://github.com/libraz/go-oidc-provider/tree/main/examples/51-dpop-nonce) | [DPoP nonce flow](/use-cases/dpop-nonce) |
| Protect an API with the OP's tokens (`op/rs`), mounted route by route | [`36-resource-server`](https://github.com/libraz/go-oidc-provider/tree/main/examples/36-resource-server) | [Protect an API](/use-cases/resource-server) |
| Publish protected resource metadata (RFC 9728) for the APIs an OP fronts | none | [Protected resource metadata](/use-cases/protected-resource-metadata) |

### UI

| Use case | Example | Page |
|---|---|---|
| Built-in HTML login, consent, and chooser | [`19-default-ui`](https://github.com/libraz/go-oidc-provider/tree/main/examples/19-default-ui) | [Choosing a UI path](/use-cases/spa-custom-interaction#choosing-a-ui-path) |
| Drive UI from a SPA | [`16-custom-interaction`](https://github.com/libraz/go-oidc-provider/tree/main/examples/16-custom-interaction), [`10-react-login`](https://github.com/libraz/go-oidc-provider/tree/main/examples/10-react-login), [`17-spa-composite-store`](https://github.com/libraz/go-oidc-provider/tree/main/examples/17-spa-composite-store) | [SPA / custom interaction](/use-cases/spa-custom-interaction) |
| Custom HTML sign-in page | [`37-custom-login-ui`](https://github.com/libraz/go-oidc-provider/tree/main/examples/37-custom-login-ui) | [Custom login UI](/use-cases/custom-login-ui) |
| Custom HTML consent page | [`11-custom-consent-ui`](https://github.com/libraz/go-oidc-provider/tree/main/examples/11-custom-consent-ui) | [Custom consent UI](/use-cases/custom-consent-ui) |
| Custom HTML account chooser | [`12-custom-chooser-ui`](https://github.com/libraz/go-oidc-provider/tree/main/examples/12-custom-chooser-ui) | [Custom chooser UI](/use-cases/custom-chooser-ui) |
| Multi-account chooser (`prompt=select_account`) | [`13-multi-account`](https://github.com/libraz/go-oidc-provider/tree/main/examples/13-multi-account) | [Multi-account chooser](/use-cases/multi-account) |
| Cross-origin SPA (CORS) | [`14-cors-spa`](https://github.com/libraz/go-oidc-provider/tree/main/examples/14-cors-spa) | [CORS for SPA](/use-cases/cors-spa) |
| Locale negotiation | [`15-i18n-locale`](https://github.com/libraz/go-oidc-provider/tree/main/examples/15-i18n-locale) | [i18n / locale](/use-cases/i18n) |

### Storage

| Use case | Example | Page |
|---|---|---|
| Persist on a real database | [`06-sql-store`](https://github.com/libraz/go-oidc-provider/tree/main/examples/06-sql-store), [`07-mysql-store`](https://github.com/libraz/go-oidc-provider/tree/main/examples/07-mysql-store) | [Persistent storage (SQL)](/use-cases/sql-store) |
| Persist on DynamoDB | [`18-dynamodb-store`](https://github.com/libraz/go-oidc-provider/tree/main/examples/18-dynamodb-store) | [DynamoDB storage](/use-cases/dynamodb-store) |
| Rename SQL adapter tables | [`25-byo-table-names`](https://github.com/libraz/go-oidc-provider/tree/main/examples/25-byo-table-names) | [Persistent storage (SQL) § Renaming the tables](/use-cases/sql-store#renaming-the-tables) |
| Implement a store from scratch | [`26-byo-store-from-scratch`](https://github.com/libraz/go-oidc-provider/tree/main/examples/26-byo-store-from-scratch) | [Bring your own store backend](/use-cases/byo-store) |
| Hot/cold split (Redis volatile) | [`08-composite-hot-cold`](https://github.com/libraz/go-oidc-provider/tree/main/examples/08-composite-hot-cold), [`09-redis-volatile`](https://github.com/libraz/go-oidc-provider/tree/main/examples/09-redis-volatile) | [Hot/cold + Redis](/use-cases/hot-cold-redis) |
| Choose between SQL, DynamoDB, Redis hot/cold and a custom store | none | [Choosing a storage layout](/use-cases/storage-decision) |

### Scopes & claims

| Use case | Example | Page |
|---|---|---|
| Public / internal scope split | [`60-scopes-public-private`](https://github.com/libraz/go-oidc-provider/tree/main/examples/60-scopes-public-private) | [Public / internal scopes](/use-cases/scopes) |
| OIDC §5.5 claims request parameter | [`61-claims-request`](https://github.com/libraz/go-oidc-provider/tree/main/examples/61-claims-request) | [Claims request](/use-cases/claims-request) |
| Rich authorization requests (RFC 9396) | none | [Rich authorization requests](/use-cases/authorization-details) |

### Authentication

| Use case | Example | Page |
|---|---|---|
| MFA, captcha, step-up | [`20-mfa-totp`](https://github.com/libraz/go-oidc-provider/tree/main/examples/20-mfa-totp), [`21-risk-based-mfa`](https://github.com/libraz/go-oidc-provider/tree/main/examples/21-risk-based-mfa), [`22-login-captcha`](https://github.com/libraz/go-oidc-provider/tree/main/examples/22-login-captcha), [`23-step-up`](https://github.com/libraz/go-oidc-provider/tree/main/examples/23-step-up) | [MFA / step-up](/use-cases/mfa-step-up) |
| Durable MFA factor stores on the core database | [`27-durable-mfa-store`](https://github.com/libraz/go-oidc-provider/tree/main/examples/27-durable-mfa-store) | [MFA / step-up](/use-cases/mfa-step-up) |
| Email OTP or recovery codes | [`28-email-otp-recovery`](https://github.com/libraz/go-oidc-provider/tree/main/examples/28-email-otp-recovery) | [MFA / step-up](/use-cases/mfa-step-up#where-authenticators-come-from) |
| Sign in with a passkey instead of a password | [`29-passkey`](https://github.com/libraz/go-oidc-provider/tree/main/examples/29-passkey) | [Passwordless passkey](/use-cases/passwordless-passkey) |
| Sign in through Google or another upstream provider | [`39-upstream-oidc`](https://github.com/libraz/go-oidc-provider/tree/main/examples/39-upstream-oidc) | [Sign in through an upstream provider](/use-cases/upstream-login) |
| Bring your own user store | [`24-byo-userstore`](https://github.com/libraz/go-oidc-provider/tree/main/examples/24-byo-userstore) | [Bring your own user store](/use-cases/byo-userstore) |
| Migrate bcrypt password hashes to argon2id on login | [`53-production-sql`](https://github.com/libraz/go-oidc-provider/tree/main/examples/53-production-sql) | [Migrating bcrypt passwords](/use-cases/legacy-passwords) |
| An account page that requires a recent sign-in (`max_age`, `rs.RequireMaxAge`) | none | [Account page](/use-cases/account-page) |

### Advanced grants

| Use case | Example | Page |
|---|---|---|
| Custom grant_type URN | [`30-custom-grant`](https://github.com/libraz/go-oidc-provider/tree/main/examples/30-custom-grant) | [Custom Grant](/use-cases/custom-grant) |
| Device code (RFC 8628) | [`31-device-code-cli`](https://github.com/libraz/go-oidc-provider/tree/main/examples/31-device-code-cli) | [Device Code](/use-cases/device-code) |
| CIBA poll mode | [`32-ciba-pos`](https://github.com/libraz/go-oidc-provider/tree/main/examples/32-ciba-pos) | [CIBA](/use-cases/ciba) |
| Token Exchange (RFC 8693) | [`33-token-exchange-delegation`](https://github.com/libraz/go-oidc-provider/tree/main/examples/33-token-exchange-delegation) | [Token Exchange](/use-cases/token-exchange) |
| Exchange a trusted partner's signed assertion for an access token (RFC 7523) | none | [JWT bearer grant](/use-cases/jwt-bearer) |
| Identity chaining across organisations: issue or redeem an ID-JAG (experimental) | none | [ID-JAG](/use-cases/id-jag) |
| Long-lived grants the client can query, merge and revoke by id | none | [Grant management](/use-cases/grant-management) |

### Crypto & subjects

| Use case | Example | Page |
|---|---|---|
| Pairwise subject (OIDC Core §8.1) | [`34-pairwise-saas`](https://github.com/libraz/go-oidc-provider/tree/main/examples/34-pairwise-saas) | [Pairwise subject](/use-cases/pairwise-subject) |
| Encrypted id_token (JWE) | [`35-encrypted-id-token`](https://github.com/libraz/go-oidc-provider/tree/main/examples/35-encrypted-id-token) | [JWE encryption](/use-cases/jwe-encryption) |

### Governance

| Use case | Example | Page |
|---|---|---|
| First-party consent skip | [`40-first-party-skip-consent`](https://github.com/libraz/go-oidc-provider/tree/main/examples/40-first-party-skip-consent) | [First-party consent skip](/use-cases/first-party) |
| Dynamic Client Registration (RFC 7591) | [`41-dynamic-registration`](https://github.com/libraz/go-oidc-provider/tree/main/examples/41-dynamic-registration) | [Dynamic Client Registration](/use-cases/dynamic-registration) |
| Back-Channel Logout 1.0 | [`42-back-channel-logout`](https://github.com/libraz/go-oidc-provider/tree/main/examples/42-back-channel-logout) | [Back-Channel Logout](/use-cases/back-channel-logout) |
| Register, update and remove RPs: static seeds and code seams | [`53-production-sql`](https://github.com/libraz/go-oidc-provider/tree/main/examples/53-production-sql) | [Client onboarding patterns](/use-cases/client-onboarding) |

### Operations

| Use case | Example | Page |
|---|---|---|
| Prometheus metrics | [`52-prometheus-metrics`](https://github.com/libraz/go-oidc-provider/tree/main/examples/52-prometheus-metrics) | [Prometheus metrics](/use-cases/prometheus) |
| FAPI TLS policy and public-JWKS loading | [`50-fapi-tls-jwks`](https://github.com/libraz/go-oidc-provider/tree/main/examples/50-fapi-tls-jwks) | [FAPI 2.0 Baseline](/use-cases/fapi2-baseline) |

## Numeric inventory

The example folders are grouped by topic, not by the order they were written:

| Band  | Topic |
|-------|-------|
| 00–09 | bootstrap, core flows, profiles, storage adapters |
| 10–19 | UI and browser integration (SPA, consent, chooser, CORS, i18n) |
| 20–29 | MFA, authentication rules, and user-store projection |
| 30–39 | advanced grants, subject modes, encrypted tokens, federation, resource servers; 37 holds the UI overflow |
| 40–49 | governance: first-party, DCR, back-channel logout |
| 50–59 | operations: FAPI helpers, metrics, tracing, DPoP nonce |
| 60–69 | scopes, claims, and compliance-adjacent examples |

The README in the source repo is the authoritative inventory.
