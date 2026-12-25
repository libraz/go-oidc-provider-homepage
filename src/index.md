---
layout: home
title: go-oidc-provider — OpenID Connect Provider library for Go
titleTemplate: false
description: "Mount an OpenID Connect Provider on any Go http.Handler: PKCE by default, PAR, DPoP, mTLS, FAPI 2.0 Final profiles, and op.New refusing unsafe configuration."
pageClass: pg-index
---

<figure class="fig">
  <div class="fig-head">The provider is a handler inside your application</div>
  <svg class="fig-svg" role="img" aria-labelledby="home-embed-title" viewBox="0 0 1440 472" xmlns="http://www.w3.org/2000/svg">
    <title id="home-embed-title">Clients call the OpenID Provider over HTTPS. The provider is an http.Handler that your Go application mounts on its router. With a pathless issuer, discovery sits at the host root and the other endpoints default to /oidc. The default configuration serves discovery, JWKS, authorization, token, userinfo and logout endpoints, adds PAR, introspection, revocation, registration, device and CIBA endpoints when those features are enabled, and reaches storage, signing keys and the login flow through the options you pass to op.New.</title>
    <!-- 1440-wide viewBox: the landing column is ~1.6x a docs column, so this keeps the docs type scale at full width -->
    <text class="fg-lbl" x="32" y="52">clients</text>
    <rect class="fg-box" x="32" y="72" width="304" height="96" rx="8"/>
    <text class="fg-t2" x="48" y="100">Web app (RP)</text>
    <text class="fg-mxs fg-dim" x="48" y="124">confidential client</text>
    <text class="fg-xs fg-faint" x="48" y="148">authorization code + PKCE</text>
    <path class="fg-edge" d="M336,120 H430" marker-end="url(#fg-a)"/>
    <rect class="fg-box" x="32" y="200" width="304" height="96" rx="8"/>
    <text class="fg-t2" x="48" y="228">SPA · mobile · CLI</text>
    <text class="fg-mxs fg-dim" x="48" y="252">public client</text>
    <text class="fg-xs fg-faint" x="48" y="276">PKCE · device code</text>
    <path class="fg-edge" d="M336,248 H430" marker-end="url(#fg-a)"/>
    <rect class="fg-box" x="32" y="328" width="304" height="96" rx="8"/>
    <text class="fg-t2" x="48" y="356">Resource server</text>
    <text class="fg-mxs fg-dim" x="48" y="380">verifies access tokens</text>
    <text class="fg-xs fg-faint" x="48" y="404">JWKS · /introspect</text>
    <path class="fg-edge" d="M336,376 H430" marker-end="url(#fg-a)"/>
    <!-- application boundary -->
    <rect class="fg-frame fg-frame--dashed" x="400" y="24" width="1008" height="424" rx="8"/>
    <text class="fg-lbl" x="424" y="52">your Go application</text>
    <text class="fg-lbl" x="1384" y="52" text-anchor="end">options you pass</text>
    <!-- provider -->
    <rect class="fg-box fg-box--accent" x="432" y="72" width="576" height="352" rx="8"/>
    <text class="fg-t fg-accent" x="448" y="100">op.New(…)</text>
    <text class="fg-mxs fg-dim" x="448" y="124">http.Handler on the application router</text>
    <path class="fg-rule" d="M448,144 H992"/>
    <text class="fg-lbl" x="448" y="176">default configuration</text>
    <text class="fg-m" x="448" y="204">/auth</text>
    <text class="fg-m" x="592" y="204">/jwks</text>
    <text class="fg-m" x="448" y="228">/token</text>
    <text class="fg-m" x="592" y="228">/end_session</text>
    <text class="fg-m" x="448" y="252">/userinfo</text>
    <text class="fg-m" x="448" y="276">/.well-known/openid-configuration</text>
    <path class="fg-rule" d="M776,160 V328"/>
    <text class="fg-lbl" x="800" y="176">when enabled</text>
    <text class="fg-m fg-dim" x="800" y="204">/par</text>
    <text class="fg-m fg-dim" x="800" y="228">/introspect</text>
    <text class="fg-m fg-dim" x="800" y="252">/revoke</text>
    <text class="fg-m fg-dim" x="800" y="276">/register</text>
    <text class="fg-m fg-dim" x="800" y="300">/device_authorization</text>
    <text class="fg-m fg-dim" x="800" y="324">/bc-authorize</text>
    <path class="fg-rule" d="M448,344 H992"/>
    <text class="fg-lbl" x="448" y="372">built in</text>
    <text class="fg-m" x="448" y="400">PKCE · PAR · JAR · JARM · DPoP · mTLS · FAPI 2.0 profile</text>
    <!-- supplied through options -->
    <path class="fg-edge" d="M1008,120 H1070" marker-end="url(#fg-a)"/>
    <rect class="fg-box" x="1072" y="72" width="312" height="96" rx="8"/>
    <text class="fg-t2" x="1088" y="100">Store</text>
    <text class="fg-mxs fg-accent" x="1088" y="124">WithStore</text>
    <text class="fg-xs fg-faint" x="1088" y="148">inmem · SQL · DynamoDB</text>
    <path class="fg-edge" d="M1008,248 H1070" marker-end="url(#fg-a)"/>
    <rect class="fg-box" x="1072" y="200" width="312" height="96" rx="8"/>
    <text class="fg-t2" x="1088" y="228">Signing keys</text>
    <text class="fg-mxs fg-accent" x="1088" y="252">WithKeyset</text>
    <text class="fg-xs fg-faint" x="1088" y="276">ES256 · rotation</text>
    <path class="fg-edge" d="M1008,376 H1070" marker-end="url(#fg-a)"/>
    <rect class="fg-box" x="1072" y="328" width="312" height="96" rx="8"/>
    <text class="fg-t2" x="1088" y="356">Login flow</text>
    <text class="fg-mxs fg-accent" x="1088" y="380">WithLoginFlow</text>
    <text class="fg-xs fg-faint" x="1088" y="404">password · TOTP · passkey</text>
  </svg>
  <figcaption class="fig-note">Nothing runs as a separate server — the handler mounts on net/http, chi, gin or any other router. Storage, keys and sign-in are parts of your application that the provider calls. Logging and metrics hook in the same way, through <code>WithLogger</code> and <code>WithPrometheus</code>. For an issuer without a path, discovery sits at the host root. The other paths shown here use the default <code>/oidc</code> prefix.</figcaption>
</figure>

## Standard use cases

Start with local discovery, then choose a configuration for partner access, machine-to-machine calls, a custom sign-in screen or shared storage. [Compare use cases](/use-cases/) to see who signs in and whose permissions each flow uses.

### 1. Stand up the smallest possible OP

After [installation](/getting-started/install), save this as `main.go` in your Go module. Run `go mod tidy`, then `go run .`. Open `http://127.0.0.1:8080/.well-known/openid-configuration` to see the endpoints your app can use. For browser sign-in, try the [login demo](/getting-started/start-here#first-login), which includes a client and a user.

```go
package main

import (
  "crypto/ecdsa"
  "crypto/elliptic"
  "crypto/rand"
  "log"
  "log/slog"
  "net/http"

  "github.com/libraz/go-oidc-provider/op"
  "github.com/libraz/go-oidc-provider/op/storeadapter/inmem"
)

func main() {
  priv, err := ecdsa.GenerateKey(elliptic.P256(), rand.Reader)
  if err != nil {
    log.Fatal(err)
  }
  cookieKey := make([]byte, 32)
  if _, err := rand.Read(cookieKey); err != nil {
    log.Fatal(err)
  }
  st := inmem.New()
  handler, err := op.New(
    op.WithIssuer("http://127.0.0.1:8080"),
    op.WithLogger(slog.Default()), // without it, request-time warnings are discarded
    op.WithStore(st),
    op.WithKeyset(op.Keyset{{KeyID: "demo", Signer: priv}}),
    op.WithCookieKeys(cookieKey), // 32 bytes — AES-256-GCM
    op.WithLoginFlow(op.LoginFlow{
      Primary: op.PrimaryPassword{Store: st.UserPasswords()},
    }),
  )
  if err != nil {
    log.Fatal(err)
  }
  log.Fatal(http.ListenAndServe("127.0.0.1:8080", handler))
}
```

> See [`examples/01-minimal`](https://github.com/libraz/go-oidc-provider/tree/main/examples/01-minimal) and [Minimal OP](/getting-started/minimal).

Examples 2–5 show configuration excerpts. They omit setup such as key generation and error handling. Follow the links in each section for runnable examples.

### 2. Run the library's FAPI 2.0 Baseline profile

```go
st := inmem.New()
clientJWKS, _ := op.LoadPublicJWKS("conformance/keys/fapi-client.jwks.json")
handler, _ := op.New(
  op.WithIssuer("https://op.example.com"),
  op.WithStore(st),
  op.WithKeyset(myKeyset),
  op.WithCookieKeys(cookieKey),
  op.WithLoginFlow(op.LoginFlow{
    Primary: op.PrimaryPassword{Store: st.UserPasswords()},
  }),
  op.WithProfile(profile.FAPI2Baseline), // PAR, PKCE, DPoP unless feature.MTLS is enabled
  op.WithStaticClients(op.PrivateKeyJWTClient{
    ID: "demo-fapi",
    JWKS: clientJWKS,
    RedirectURIs: []string{"https://app.example.com/callback"},
    Scopes: []string{"openid", "profile"},
  }),
)
```

::: tip Why one switch is enough
`op.WithProfile(profile.FAPI2Baseline)` applies the FAPI 2.0 Security Profile (Final) to the whole OP.

- Every authorization request goes through PAR, with PKCE.
- Access tokens are sender-constrained. The profile enables DPoP if neither DPoP nor mTLS is configured. To support both, enable both features explicitly.
- Clients authenticate with `private_key_jwt` or mTLS, and a client assertion's `aud` is the issuer.
- Refresh tokens do not rotate, and access tokens live at most 10 minutes.

Signed request objects are accepted but not required; `profile.FAPI2MessageSigning` requires them. See [Use case: FAPI 2.0 Baseline](/use-cases/fapi2-baseline).
:::

### 3. Issue tokens to backend services (no end user)

```go
handler, _ := op.New(
  op.WithIssuer("https://op.example.com"),
  op.WithStore(inmem.New()),
  op.WithKeyset(myKeyset),
  op.WithGrants(grant.ClientCredentials),
  op.WithStaticClients(op.ConfidentialClient{
    ID: "backend-service",
    Secret: "cc-demo-secret-rotate-me-0123456789abcdef",
    AuthMethod: op.AuthClientSecretBasic,
    GrantTypes: []string{"client_credentials"},
    Scopes: []string{"api:read"},
  }),
  op.WithScope(op.PublicScope("api:read", "Read API resources")),
)
```

> See [`examples/05-client-credentials`](https://github.com/libraz/go-oidc-provider/tree/main/examples/05-client-credentials) and [Use case: client_credentials](/use-cases/client-credentials).

### 4. Drive login and consent from an SPA

```go
st := inmem.New()
handler, _ := op.New(
  op.WithIssuer("https://op.example.com"),
  op.WithStore(st),
  op.WithKeyset(myKeyset),
  op.WithCookieKeys(cookieKey),
  op.WithLoginFlow(op.LoginFlow{
    Primary: op.PrimaryPassword{Store: st.UserPasswords()},
  }),
  op.WithUI(op.SPAUI{
    LoginMount: "/login",
    StaticDir:  "../internal/webui/static",
  }),
)
```

::: info UI ownership options
`op.WithUI` takes one of three modes: `op.SPAUI` (OP-mounted SPA shell), `op.HTMLUI` (the built-in pages with your own login, consent or account chooser templates), or `op.DriverUI` (your own `interaction.Driver`). `interaction.JSONDriver` is still the lower-level route when you want your own router to serve the shell. See [`examples/10-react-login`](https://github.com/libraz/go-oidc-provider/tree/main/examples/10-react-login), [Use case: SPA](/use-cases/spa-custom-interaction), and [Custom consent UI](/use-cases/custom-consent-ui).
:::

### 5. Persist on a real database, split hot from cold

```go
import (
  "context"

  "github.com/libraz/go-oidc-provider/op"
  "github.com/libraz/go-oidc-provider/op/storeadapter/composite"
  oidcredis "github.com/libraz/go-oidc-provider/op/storeadapter/redis"
  oidcsql "github.com/libraz/go-oidc-provider/op/storeadapter/sql"
)

durable, _  := oidcsql.New(db, oidcsql.MySQL())
volatile, _ := oidcredis.New(context.Background(),
  oidcredis.WithDSN("rediss://redis:6380/0"),
  oidcredis.WithRedisAuth(redisUser, redisPassword),
)
combined, _ := composite.New(
  composite.WithDefault(durable), // everything else, consumed-JTI markers included
  composite.With(composite.Sessions, volatile),
  composite.With(composite.Interactions, volatile),
)

loginFlow := op.LoginFlow{Primary: op.PrimaryPassword{Store: durable.UserPasswords()}}
handler, _ := op.New(
  op.WithIssuer("https://op.example.com"),
  op.WithStore(combined),
  op.WithKeyset(myKeyset),
  op.WithCookieKeys(cookieKey),
  op.WithLoginFlow(loginFlow),
)
```

> See [`examples/09-redis-volatile`](https://github.com/libraz/go-oidc-provider/tree/main/examples/09-redis-volatile) and [Use case: hot/cold split](/use-cases/hot-cold-redis).

---

## Where to start

| You are | Start with |
|---|---|
| New to OAuth 2.0 and OIDC | [OAuth 2.0 / OIDC primer](/concepts/oauth2-oidc-primer), then [Minimal OP](/getting-started/minimal) |
| Ready to run the library | [Install](/getting-started/install), [Required options](/getting-started/required-options), [Mount on your router](/getting-started/mount) |
| Deciding whether to adopt it | [Why go-oidc-provider](/why), [Security posture](/security/posture), [FAQ](/faq) |
| Building something specific | [Use cases](/use-cases/) |

## Install

```sh
go get github.com/libraz/go-oidc-provider@v1.6.0
```

::: info Upgrading
v1.6.0 changes how the stable surface behaves. No exported symbol is removed, so your code compiles unchanged, but `op.New`, the endpoints and the store contract refuse more.

- Apply SQL migration `000007_v1.6.0` before starting the new binary. MySQL requires 8.0.20 or later and a strict `sql_mode`. If you use PostgreSQL with pgx, [check the connection settings](/use-cases/sql-store#postgres-pgx) before upgrading.
- On SQL with the device-code or CIBA grant, `Store.GC` has to run on a schedule: it is what deletes their expired rows.
- Custom stores have new rules to pass; run the suites in `op/store/contract`.
- Check the proxy addresses before deploying. `op.New` rejects `0.0.0.0/0` and `::/0` in the list that `op.WithMTLSProxy` uses to trust forwarded client certificates. With `op.WithTrustedProxies` alone, these ranges trigger a startup warning.
- `op.StepRedirect` is new: a login step that [signs users in through an upstream provider](/use-cases/upstream-login).

The upgrade list at the top of the v1.6.0 entry in [`CHANGELOG.md`](https://github.com/libraz/go-oidc-provider/blob/main/CHANGELOG.md) gives the steps in the order to act. A minor release may also break the stable API; the changelog marks each case **BREAKING** and says what to do. Symbols marked `Experimental:` in godoc are not stable.
:::

## License & related

Apache-2.0. Source: [`libraz/go-oidc-provider`](https://github.com/libraz/go-oidc-provider). Vulnerability disclosure: [SECURITY.md](https://github.com/libraz/go-oidc-provider/blob/main/.github/SECURITY.md).
