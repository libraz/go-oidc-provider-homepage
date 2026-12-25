---
title: Mount on your router
description: Mounting the op.Provider on net/http, chi, gin, and friends.
pageClass: pg-getting-started-mount
---

# Mount on your router

`op.New` returns a `*op.Provider`, and its `ServeHTTP` method makes it a standard `http.Handler`. The library does not own the listener and works with any router.

The provider is a sibling of your own handlers inside your router. Your middleware still wraps it, and every path it does not claim stays yours.

<figure class="fig">
  <div class="fig-head">Where the provider sits in your server</div>
  <svg class="fig-svg" role="img" aria-labelledby="mount-title" viewBox="0 0 960 488" xmlns="http://www.w3.org/2000/svg">
    <title id="mount-title">The provider handler sits inside your own router, next to your own handlers. Your listener and your middleware wrap both of them, so telemetry and access logging cover the OP endpoints without any extra wiring.</title>
    <!-- request path: listener, middleware, router -->
    <rect class="fg-box" x="32" y="24" width="896" height="72" rx="8"/>
    <text class="fg-t" x="48" y="52">Your listener</text>
    <text class="fg-mxs" x="48" y="76">http.ListenAndServe</text>
    <path class="fg-edge" d="M480,96 V136" marker-end="url(#fg-a)"/>
    <rect class="fg-box" x="32" y="136" width="896" height="72" rx="8"/>
    <text class="fg-t" x="48" y="164">Your middleware</text>
    <text class="fg-mxs" x="48" y="188">otelhttp · promhttp · access log</text>
    <path class="fg-edge" d="M480,208 V248" marker-end="url(#fg-a)"/>
    <rect class="fg-box" x="32" y="248" width="896" height="72" rx="8"/>
    <text class="fg-t" x="48" y="276">Your router</text>
    <text class="fg-mxs" x="48" y="300">net/http · chi · gin</text>
    <!-- router dispatches to two subtrees -->
    <path class="fg-leader" d="M480,320 V344 M244,344 H716"/>
    <path class="fg-edge fg-edge--thin" d="M244,344 V368" marker-end="url(#fg-a)"/>
    <path class="fg-edge fg-edge--thin" d="M716,344 V368" marker-end="url(#fg-a)"/>
    <rect class="fg-box" x="32" y="368" width="424" height="96" rx="8"/>
    <text class="fg-t" x="48" y="396">Your handlers</text>
    <text class="fg-mxs" x="48" y="420">/ · /api/* · /healthz · /metrics</text>
    <text class="fg-s" x="48" y="444">everything the OP has no opinion about</text>
    <rect class="fg-box fg-box--accent" x="504" y="368" width="424" height="96" rx="8"/>
    <text class="fg-t fg-accent" x="520" y="396">op.Provider</text>
    <text class="fg-mxs" x="520" y="420">/oidc/*</text>
    <text class="fg-s" x="520" y="444">or the mount prefix you choose; one subtree</text>
  </svg>
  <figcaption class="fig-note">Every request passes through your listener and middleware before the router splits it, so telemetry and access logs cover the OP too. The provider claims one subtree and nothing outside it. For a host-only issuer, discovery is at the host root; an issuer with a path also has the discovery locations defined by RFC 8414 and OpenID Connect Discovery.</figcaption>
</figure>

## Mount on net/http, chi, or gin

::: code-group

```go [net/http]
mux := http.NewServeMux()
mux.Handle("/", provider)
http.ListenAndServe(":8080", mux)
```

```go [chi]
r := chi.NewRouter()
r.Mount("/oidc", provider) // the same path as WithMountPrefix (default "/oidc")
r.Handle("/.well-known/*", provider)
http.ListenAndServe(":8080", r)
```

```go [gin]
r := gin.New()
h := gin.WrapH(provider)
r.Any("/oidc/*path", h)        // the same prefix as WithMountPrefix (default "/oidc")
r.Any("/.well-known/*path", h) // discovery and other well-known documents
http.ListenAndServe(":8080", r)
```

:::

## Choose the URL prefix

The handler routes on full request paths, so the router must pass the path through unchanged and the library decides where its endpoints live. On net/http, register the handler at the root. On chi, `Mount` it at the same path you gave `WithMountPrefix` (default `/oidc`) and route `/.well-known/*` to it at the root, because the discovery documents sit outside the prefix. gin takes the same two subtrees as two wildcard routes, `/oidc/*path` and `/.well-known/*path`. A root catch-all such as `r.Any("/*path", ...)` would make the OP answer every path your own routes leave unclaimed, your 404s included. `r.Mount("/", provider)` on chi panics when the router already has a `/*` catch-all. Do not wrap the handler in `http.StripPrefix`: the stripped path no longer matches any endpoint. To move the endpoints, use `WithMountPrefix`:

```go
op.New(
  op.WithMountPrefix("/"), // default is "/oidc"
  /* ... */
)
```

With the default prefix `/oidc`, the endpoint `/auth` becomes `/oidc/auth`, `/token` becomes `/oidc/token`, and so on. If the issuer URL carries a path, that path comes first. The mount prefix applies to these protocol endpoints only; it never moves the discovery document.

| Issuer | Mount prefix | Token endpoint | Discovery document |
|---|---|---|---|
| `https://op.example.com` | `/oidc` (default) | `/oidc/token` | `/.well-known/openid-configuration` |
| `https://op.example.com` | `/` | `/token` | `/.well-known/openid-configuration` |
| `https://example.com/tenant` | `/oidc` | `/tenant/oidc/token` | `/.well-known/openid-configuration/tenant` and `/tenant/.well-known/openid-configuration` |

An issuer with a path is discoverable at both the RFC 8414 location and the OpenID Connect Discovery 1.0 §4 location, so the provider serves both.

## Custom endpoint paths

```go
op.New(
  op.WithEndpoints(op.Endpoints{
    Authorize: "/oauth/authorize",
    Token:     "/oauth/token",
  }),
  /* ... */
)
```

Empty fields keep the default, and discovery advertises every override. The defaults are `/auth`, `/token`, `/userinfo`, `/end_session` and `/jwks`, plus the endpoints that exist only when you enable their feature: `/par`, `/introspect`, `/revoke`, `/register`, `/device_authorization`, `/bc-authorize` and `/grant_management`. `op.New` rejects overrides that collide with each other.

## Mount route by route

Routing `/` to the provider makes it answer every path your router has no handler for, so an unknown URL gets the OP's 404 rather than your application's. When the application already owns its router and its own 404 page, register the provider's patterns one by one instead. `(*op.Provider).Routes()` returns the `http.ServeMux` patterns the provider registered, in registration order, and the slice is a copy:

```go
provider, err := op.New(
  op.WithIssuer("https://app.example.com"),
  op.WithMountPrefix("/identity"),
  /* ... */
)
if err != nil {
  log.Fatal(err)
}

mux := http.NewServeMux()
mux.HandleFunc("GET /healthz", healthz)

for _, pattern := range provider.Routes() {
  mux.Handle(pattern, provider)
}
```

With `WithMountPrefix("/identity")` the endpoints sit under `/identity` (`/identity/token`, `/identity/auth`) and discovery stays at `/.well-known/openid-configuration`. Every other path, `/no-such-page` included, reaches your own handlers and your own 404.

The set of patterns follows the configuration. Optional endpoints, `op.SPAUI`, `WithMountPrefix` and `WithGrantManagement` add, move or drop entries, so build the loop from `Routes()` rather than writing the list by hand. Patterns use `net/http` syntax, and a pattern carries no HTTP method because the handlers check methods themselves. For another router, translate `{name}` (one path segment, for example `/login/state/{uid}`) to its single-segment parameter form and `{path...}` (the rest of the path, for example `/login/assets/{path...}`) to its catch-all form.

`WithMountPrefix` moves the protocol endpoints only. `SPAUI.LoginMount` is an absolute path: with `LoginMount: "/login"` the SPA entry is served at `/login` and its state endpoint at `/login/state/{uid}`, whatever the mount prefix is. If the OP lives under `/identity` and you want the login page there too, write `LoginMount: "/identity/login"`.

[`examples/36-resource-server`](https://github.com/libraz/go-oidc-provider/tree/main/examples/36-resource-server) mounts an OP under `/identity` this way beside an API guarded by [`op/rs`](/use-cases/resource-server).

## Compose with your own middleware

Middleware that observes requests can wrap the OP, as the figure above shows: access logs, tracing and metrics see every request. Middleware that changes security behaviour is different. The OP sets its own CORS answers, double-submit CSRF cookies, `Content-Security-Policy`, `Referrer-Policy` and session cookies, so apply your CORS, CSRF, security-header and session middleware to your own routes and leave the OP outside it. Attach them per route or per route group, never to the router as a whole:

```go
mux := http.NewServeMux()
mux.Handle("/api/", withCORS(withCSRF(withSecurityHeaders(api)))) // your routes get the middleware
mux.Handle("/", provider)                                          // the OP does not
http.ListenAndServe(":8080", accessLog(mux))                       // observation only: wraps everything
```

Two interactions show up in practice.

### Client IP and `WithTrustedProxies`

The OP trusts `X-Forwarded-For`, `X-Forwarded-Proto` and `X-Forwarded-Host` only when the TCP peer, `r.RemoteAddr`, is inside a CIDR you gave to `op.WithTrustedProxies`. chi's `middleware.RealIP` rewrites `RemoteAddr` from those headers for every caller, so behind it the OP no longer sees the proxy as its peer. It then ignores the forwarded scheme and host, and the client address it records for audit and risk decisions is whatever the header said, which a client that reaches the server directly can forge. Pick one: remove `RealIP` from the path to the OP and list the proxy ranges in `op.WithTrustedProxies`, or keep `RealIP` on your own route group only.

### `Referrer-Policy: no-referrer` breaks the form posts

The OP's login and logout pages submit forms to themselves and need a same-origin `Origin` header. When a proxy, a security-header middleware or a `<meta name="referrer">` in a template you embed sets `Referrer-Policy: no-referrer` on those pages, the browser sends `Origin: null` instead. The OP keeps its rule that anything outside the allow-list is refused: the SPA state route answers `403` and `/end_session` answers `400`. Once per provider it also logs a `WARN`:

```text
request rejected: the browser sent Origin: null on a same-origin form POST; a Referrer-Policy of no-referrer on the OP's pages (from a proxy, a security-header middleware, or a <meta name=referrer> in an embedder template) causes this — the OP's login and logout pages need same-origin
```

Remove the header for the OP's paths, or set `same-origin` (the value the OP's own pages use). `fetch()` in its default `cors` mode sends the real `Origin` whatever the policy is, so a SPA that talks to the state route with `fetch()` is not affected. `Origin: null` shows up for HTML form posts and for a `fetch()` made with `mode: "same-origin"`.

## What the OP does NOT mount

The OP keeps its footprint on your router small:

| The OP mounts | The OP does NOT mount |
|---|---|
| discovery (issuer-dependent path) | `/metrics` (you mount it with `promhttp`) |
| `/jwks` | `/healthz`, `/readyz` |
| `/auth`, `/token`, `/userinfo` | request-duration histogram middleware |
| `/end_session` | OpenTelemetry HTTP server span middleware |
| Optional: `/par`, `/introspect`, `/revoke`, `/register`, `/device_authorization`, `/bc-authorize`, `/grant_management` | a `/debug/pprof` mount |
| `/interaction/{uid}` (login and consent screens), or with `op.SPAUI` the paths under its `LoginMount` | a generic per-IP rate limiter |

The OP emits **business** metrics and log and audit events through `op.WithPrometheus`, `op.WithLogger` and `op.WithAuditLogger`, into sinks you own. It creates no OpenTelemetry spans. **HTTP-lifecycle observation belongs to you**: wrap the router with `otelhttp` or `promhttp.InstrumentHandler` the way your SRE conventions require.

::: tip TLS / proxies
The OP expects to run behind a TLS-terminating ingress. Use `op.WithTrustedProxies(cidrs ...)` to allow-list the proxy ranges that supply `X-Forwarded-For`.

Without it the OP ignores `X-Forwarded-For`, `X-Forwarded-Proto`, and `X-Forwarded-Host` and uses the peer address for audit, risk, and rate decisions. The first request that carries one of those headers logs a single warning per provider on the configured logger.

If the proxy also terminates client TLS and forwards the certificate in a header for RFC 8705 certificate-bound access tokens, enable `feature.MTLS` and add `op.WithMTLSProxy(op.MTLSProxy{HeaderName: headerName, TrustedProxies: cidrs})`; `op.New` refuses `op.WithMTLSProxy` without `feature.MTLS`. An empty `TrustedProxies` falls back to the `op.WithTrustedProxies` ranges. `op.New` refuses `op.WithMTLSProxy` when the list that applies holds `0.0.0.0/0`, `::/0` or an address with an IPv6 zone, or when `HeaderName` is not a valid header name.
:::

## Shut down gracefully

`/end_session` answers the browser as soon as the OP session is gone, then delivers Back-Channel Logout tokens to the relying parties in the background. Nothing on the request path waits for that delivery. A clean-up such as revoking the tokens of a replayed code runs in its request, but `http.Server.Shutdown` stops waiting for that request once an HTTP/2 client has left or `http.TimeoutHandler` has fired. A process that exits right after `http.Server.Shutdown` can lose both.

Stop the HTTP server first and drain the provider second. Give each call a context of its own, because the first call can use up a shared one; allow `Provider.Shutdown` at least 90 seconds; and close the store only when both returned nil:

```go
srv := &http.Server{Addr: ":8080", Handler: mux}
// ... on SIGTERM:
httpCtx, cancelHTTP := context.WithTimeout(context.Background(), 30*time.Second)
defer cancelHTTP()
httpErr := srv.Shutdown(httpCtx) // stop accepting, finish in-flight requests

opCtx, cancelOP := context.WithTimeout(context.Background(), 90*time.Second)
defer cancelOP()
opErr := provider.Shutdown(opCtx) // wait for clean-ups and back-channel logout delivery

if httpErr == nil && opErr == nil {
	_ = db.Close() // the database behind the store
}
```

`Provider.Shutdown` returns `nil` when the work is done and the context's error when it ran out of time. Call it on every provider, also one that never mounts `/end_session`, because the clean-ups exist there too. The upstream examples do this through `examples/internal/serve`.

## Next

- [Learn the concepts](/concepts/): new to OAuth and OIDC? A reading order from the three roles up to DPoP and FAPI, so each option you just set makes sense.
- [Use cases](/use-cases/): concrete setups for SPA login, `client_credentials`, hot/cold storage, MFA and more.
- [Security: posture](/security/posture): the cookie, CSRF and SSRF defaults, and how to widen them when you need to.
