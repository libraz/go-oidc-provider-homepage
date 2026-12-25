---
title: Minimal OP
description: A runnable OpenID Connect Provider in ~30 lines.
pageClass: pg-getting-started-minimal
---

# Minimal OP

Start an OpenID Provider (OP) in the Go module you prepared during [installation](/getting-started/install). You will check that apps can discover the endpoints and fetch the public keys. To try the sign-in screen first, use the [login demo](/getting-started/start-here#first-login), which also runs an app.

Choose **net/http** below if you are starting from scratch. Every provider needs an issuer URL, a store and signing keys. This example also configures a cookie key and a login method for browser sign-in. [Required options](/getting-started/required-options) explains which settings you can omit for service-to-service calls.

If `op.New` returns an error, the configuration was rejected before the HTTP server started. In these examples, `log.Fatal(err)` prints the error and exits the program. Fix the option named in the message, then run the program again.

<figure class="fig">
  <div class="fig-head">Five values in, one handler out</div>
  <svg class="fig-svg" role="img" aria-labelledby="min-op-title" viewBox="0 0 960 536" xmlns="http://www.w3.org/2000/svg">
    <title id="min-op-title">A minimal OP takes five values — an issuer, a store, a keyset, cookie keys and a login flow — into op.New, which validates them and returns an ordinary HTTP handler.</title>
    <!-- five inputs -->
    <rect class="fg-box" x="32" y="24" width="392" height="72" rx="8"/>
    <text class="fg-m" x="48" y="52">Issuer</text>
    <text class="fg-s" x="48" y="76">the public https URL of the OP</text>
    <rect class="fg-box" x="32" y="128" width="392" height="72" rx="8"/>
    <text class="fg-m" x="48" y="156">Store</text>
    <text class="fg-s" x="48" y="180">codes · sessions · clients · chains</text>
    <rect class="fg-box" x="32" y="232" width="392" height="72" rx="8"/>
    <text class="fg-m" x="48" y="260">Keyset</text>
    <text class="fg-s" x="48" y="284">ES256 signing keys</text>
    <rect class="fg-box" x="32" y="336" width="392" height="72" rx="8"/>
    <text class="fg-m" x="48" y="364">Cookie keys</text>
    <text class="fg-s" x="48" y="384">session / interaction: AES-256-GCM</text>
    <text class="fg-s" x="48" y="400">CSRF cookie: HMAC</text>
    <rect class="fg-box" x="32" y="440" width="392" height="72" rx="8"/>
    <text class="fg-m" x="48" y="468">Login flow</text>
    <text class="fg-s" x="48" y="492">how a user signs in</text>
    <!-- bus -->
    <path class="fg-leader" d="M424,60 H448 M424,164 H448 M424,268 H448 M424,372 H448 M424,476 H448 M448,60 V476"/>
    <path class="fg-edge" d="M448,268 H512" marker-end="url(#fg-a)"/>
    <!-- op.New -->
    <rect class="fg-box fg-box--accent" x="512" y="220" width="416" height="96" rx="8"/>
    <text class="fg-t fg-accent" x="528" y="248">op.New(…)</text>
    <text class="fg-s" x="528" y="272">validates the configuration up front</text>
    <text class="fg-s" x="528" y="296">and refuses to start on a bad one</text>
    <path class="fg-edge fg-edge--accent" d="M720,316 V364" marker-end="url(#fg-ac)"/>
    <!-- handler -->
    <rect class="fg-box" x="512" y="364" width="416" height="96" rx="8"/>
    <text class="fg-t" x="528" y="392">HTTP handler</text>
    <text class="fg-mxs" x="528" y="416">http.Handler</text>
    <text class="fg-s" x="528" y="440">mount it, or serve it directly</text>
  </svg>
  <figcaption class="fig-note">Nothing here is a framework. What comes back is an <code>http.Handler</code> like any other, which is why the OP can sit anywhere in a router you already have.</figcaption>
</figure>

::: code-group

```go [net/http]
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
  // Ephemeral ECDSA P-256 (ES256) — replace with a vault / KMS key in
  // production. The Keyset is a slice of {KeyID, Signer}.
  priv, err := ecdsa.GenerateKey(elliptic.P256(), rand.Reader)
  if err != nil {
    log.Fatal(err)
  }
  cookieKey := make([]byte, 32) // AES-256-GCM
  if _, err := rand.Read(cookieKey); err != nil {
    log.Fatal(err)
  }

  st := inmem.New()
  handler, err := op.New(
    op.WithIssuer("http://127.0.0.1:8080"),
    op.WithLogger(slog.Default()),
    op.WithStore(st),
    op.WithKeyset(op.Keyset{{KeyID: "k1", Signer: priv}}),
    op.WithCookieKeys(cookieKey),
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

```go [chi]
package main

import (
  "crypto/ecdsa"
  "crypto/elliptic"
  "crypto/rand"
  "log"
  "log/slog"
  "net/http"

  "github.com/go-chi/chi/v5"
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
    op.WithLogger(slog.Default()),
    op.WithStore(st),
    op.WithKeyset(op.Keyset{{KeyID: "k1", Signer: priv}}),
    op.WithCookieKeys(cookieKey),
    op.WithLoginFlow(op.LoginFlow{
      Primary: op.PrimaryPassword{Store: st.UserPasswords()},
    }),
  )
  if err != nil {
    log.Fatal(err)
  }

  r := chi.NewRouter()
  r.Mount("/", handler)
  log.Fatal(http.ListenAndServe("127.0.0.1:8080", r))
}
```

```go [gin]
package main

import (
  "crypto/ecdsa"
  "crypto/elliptic"
  "crypto/rand"
  "log"
  "log/slog"
  "net/http"

  "github.com/gin-gonic/gin"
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
    op.WithLogger(slog.Default()),
    op.WithStore(st),
    op.WithKeyset(op.Keyset{{KeyID: "k1", Signer: priv}}),
    op.WithCookieKeys(cookieKey),
    op.WithLoginFlow(op.LoginFlow{
      Primary: op.PrimaryPassword{Store: st.UserPasswords()},
    }),
  )
  if err != nil {
    log.Fatal(err)
  }

  r := gin.New()
  r.Any("/*path", gin.WrapH(handler))
  log.Fatal(http.ListenAndServe("127.0.0.1:8080", r))
}
```

:::

Save the entire contents of one tab as `main.go` in your module. From that directory, resolve the dependencies and start the server.

```sh
go mod tidy
go run .
```

Leave the terminal running and check these URLs in your browser. A warning about local HTTP is expected when the server starts.

1. Open `http://127.0.0.1:8080/.well-known/openid-configuration`. Look for `issuer` set to `http://127.0.0.1:8080` in the JSON. An app can now retrieve the provider configuration.
2. Open the value of `jwks_uri` in that JSON (`http://127.0.0.1:8080/oidc/jwks` here). Check that `keys` contains a public key with `kid` set to `k1`.

There is no sign-in screen at the root URL. Press Ctrl+C in the terminal to stop the server before continuing.

::: tip Production caveats
- **Keys**: generated at start-up here. Load them from a vault or KMS in production, so tokens survive a restart.
- **Store**: in memory here. Use `op/storeadapter/sql`, `op/storeadapter/dynamodb` or `composite` in production. Redis is the volatile tier of a `composite` deployment, not a store on its own.
- **Issuer**: a loopback `http` URL here for the browser checks above. Use the public `https` URL in production.
- **Listener**: plain HTTP here. Put a TLS-terminating ingress in front.
:::

## Add one client and one user

A relying party (RP) is an application that asks the OP to sign users in. The example above starts an OP but has no registered client or user, so a browser authorization request cannot complete. The snippets below are overlays for the `net/http` example above, not a separate program. Add the two imports to its import block:

```go
"context"
"github.com/libraz/go-oidc-provider/op/store"
```

After `st := inmem.New()` and before `handler, err := op.New(...)`, add a demo user:

```go
hash, err := op.HashPassword("demo")
if err != nil {
  log.Fatal(err)
}
st.PutUserWithPassword(context.Background(), &store.User{
  Subject: "demo-user",
  Claims:  map[string]any{"name": "Demo User", "email": "demo@example.com"},
}, "demo", hash)
```

Replace the existing `op.WithLoginFlow(...)` option inside `op.New` with both options below.

```go
op.WithLoginFlow(op.LoginFlow{
  Primary: op.PrimaryPassword{Store: st.UserPasswords()},
}),
op.WithStaticClients(op.PublicClient{
  ID:           "demo-rp",
  RedirectURIs: []string{"http://127.0.0.1:9090/callback"},
  Scopes:       []string{"openid", "profile"},
}),
```

`PutUserWithPassword` stores the hash as given, so a plaintext password would never match; hash it with `op.HashPassword`. A `PublicClient` has no secret and relies on PKCE, so the RP must send a code challenge. The paired demo linked below includes an RP that sends one.

For a complete browser sign-in, try the paired [first-login demo](/getting-started/start-here#first-login). It starts an OP and an RP together, registers the demo client and user, and shows the claims the RP verifies after you sign in.

## Next

- [Required options](/getting-started/required-options): why these five.
- [Mount on your router](/getting-started/mount): `chi`, `gin` and prefixes.
- [Use case: Minimal OP and RP pair](/use-cases/minimal-op): the same OP with a registered client and an authenticator wired in.
