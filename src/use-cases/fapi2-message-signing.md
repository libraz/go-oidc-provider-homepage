---
title: FAPI 2.0 Message Signing
description: "What profile.FAPI2MessageSigning adds over FAPI2Baseline: signed request objects, JARM, signed introspection and a DPoP nonce source, as a checklist."
pageClass: pg-use-cases-fapi2-message-signing
---

# Use case — FAPI 2.0 Message Signing

Use this profile when partner clients and API operators need signed authorization requests and signed authorization responses that can be verified across organizational boundaries. It builds on Baseline and asks the RP to sign the request it pushes to `/par`, then process the JARM response returned through the browser. Choose it when those signed messages are part of your integration or audit requirements; otherwise Baseline is the simpler FAPI profile.

`profile.FAPI2MessageSigning` is [FAPI 2.0 Baseline](/use-cases/fapi2-baseline) with three signed messages added: the authorization request, the authorization response and the introspection response. Everything the Baseline page lists still applies: PAR, PKCE, DPoP or mTLS, `private_key_jwt` or certificate client authentication, an issuer-only `aud` on client assertions, and refresh tokens that are not rotated. This page covers only what changes for you.

```go
op.New(
  /* the same options as for FAPI2Baseline */
  op.WithProfile(profile.FAPI2MessageSigning),
  op.WithDPoPNonceSource(nonces), // required while DPoP is active, see below
)
```

::: details Specs referenced on this page
- [FAPI 2.0 Message Signing](https://openid.net/specs/fapi-message-signing-2_0.html) — Final
- [RFC 9101](https://datatracker.ietf.org/doc/html/rfc9101) — JWT-Secured Authorization Request (JAR)
- [JARM](https://openid.net/specs/oauth-v2-jarm.html) — JWT-Secured Authorization Response Mode
- [RFC 9701](https://datatracker.ietf.org/doc/html/rfc9701) — JWT Response for OAuth Token Introspection
- [RFC 9449](https://datatracker.ietf.org/doc/html/rfc9449) — DPoP
:::

## What the profile does and what you supply

Message Signing includes everything in the [Baseline table](/use-cases/fapi2-baseline#what-the-profile-does-and-what-you-supply) and adds the rows below.

| The profile turns on | You supply |
|---|---|
| A signed JAR request object is mandatory at `/par`; the browser later sends `client_id` and the returned `request_uri` to `/auth` | A key set (`JWKS` or `JWKSURI`) on every client, and clients that sign requests with `PS256`, `ES256` or `EdDSA` |
| JARM response (`response_mode=jwt` or another supported JARM mode): `/auth` responses are signed JWTs | Clients that put a supported JARM `response_mode` in the signed PAR request and verify the response against the OP's JWKS |
| Signed introspection: `/introspect` answers with an RFC 9701 JWT | `feature.Introspect` when resource servers call it, and resource servers that verify the signed response ([Protect an API](/use-cases/resource-server#with-a-fapi-2-0-op)) |
| A DPoP nonce challenge whenever DPoP is active | A nonce source: `op.NewInMemoryDPoPNonceSource` for a single replica, a shared source such as `Store.DPoPNonceSource` from `op/storeadapter/redis` for several |

Both Baseline's list and this one assume stores shared by every replica and, behind a proxy, `op.WithTrustedProxies` (plus `op.WithMTLSProxy` and `op.WithMTLSRootCAs` for mTLS). The runnable version is [`examples/54-fapi2-message-signing`](https://github.com/libraz/go-oidc-provider/tree/main/examples/54-fapi2-message-signing).

## Checklist

### Signed request objects are mandatory

Every authorization request is pushed to `/par` as a signed JAR request object. The browser does not send that object to `/auth`; it sends `client_id` and the `request_uri` returned by `/par`. Baseline allows an unsigned authorization parameter set at `/par`, but Message Signing rejects it. In addition, the signed object must include a supported JARM response mode, such as `response_mode=jwt`. Configure the client and request as follows:

- Register each client with a key set (`JWKS` or `JWKSURI`) that the OP can verify request objects against. A `private_key_jwt` client already has one.
- The client signs with `PS256`, `ES256` or `EdDSA`; `RS256` is rejected.
- Put every authorization parameter, including a JARM `response_mode` such as `response_mode=jwt`, inside the signed object. At `/par`, the object replaces unsigned form parameters instead of merging with them. The later `/auth` request contains only `client_id` and `request_uri`.
- The `iat` of the object may be up to 60 minutes old (`profile.MaxRequestObjectAge`), and `exp` lies at most 60 minutes after `nbf`; a longer lifetime is `invalid_request_object`.

### Authorization responses are JARM

For an authorization request that reaches the response stage with a supported JARM mode, `/auth` wraps the success or redirectable OAuth error response in a JWT signed with the OP's active signing key. The client must select a JARM mode, such as `response_mode=jwt`, in its signed PAR request. `feature.JARM` is enabled by the profile. The relying party verifies the JWT against the OP's JWKS and then reads `code`, `state` and `iss` from its claims. Endpoint-local failures that happen before the OP can validate the client and response mode can still use an ordinary OAuth error response.

### Introspection responses are signed

When `/introspect` is mounted, every successful response uses the RFC 9701 JWT format, signed with the OP's active key, whatever `Accept` header or client metadata the caller sent. The profile does not mount the endpoint. Enable `feature.Introspect` when resource servers call it, and make sure those callers accept a signed JWT response and verify it against the JWKS.

### A DPoP nonce source is required while DPoP is active

`op.New` fails with `WithProfile(profile.FAPI2MessageSigning) requires a DPoP nonce source because DPoP is active` when DPoP is on and no nonce source is configured. DPoP is on if you enabled `feature.DPoP`, and also when you enabled neither DPoP nor `feature.MTLS`, because the profile then selects DPoP itself. An OP that chooses `feature.MTLS` for sender constraint needs no nonce source.

This requirement belongs to this library's preset. The Final FAPI 2.0 Security Profile and Message Signing specifications make DPoP nonces optional, so a conformance claim does not depend on it. With the source configured, `/token`, `/par` and `/userinfo` answer a proof without an accepted nonce with `use_dpop_nonce` and a fresh `DPoP-Nonce` header ([DPoP nonce flow](/use-cases/dpop-nonce)). `profile.FAPICIBA` carries the same requirement.

### Several replicas share one nonce source

`op.NewInMemoryDPoPNonceSource` is process-local, so a nonce issued by one replica fails on another. Use the Redis source of `op/storeadapter/redis`:

```go
nonces, err := redisStore.DPoPNonceSource(time.Minute)
if err != nil {
  log.Fatal(err)
}
op.WithDPoPNonceSource(nonces)
```

Replicas that share the store's key prefix share the nonce state. [Multi-instance deployment](/operations/multi-instance#dpop-server-nonce-store) covers the failure behaviour.

## What stays the same

Client authentication choices, the `aud` rule, non-rotating refresh tokens, the 10-minute access-token cap, the `WithPARTTL` ceiling, exact-match `redirect_uri` and the TLS decisions (proxy handling, RSA certificate for `op.FAPITLSConfig`) are identical to Baseline. Keep using the Baseline page for them.

## Read next

- [FAPI 2.0 Baseline](/use-cases/fapi2-baseline) — the profile this page builds on.
- [DPoP nonce flow](/use-cases/dpop-nonce) — the nonce handshake and its wiring.
- [FAPI 2.0 primer](/concepts/fapi) — what each signed message is for.
- [JARM](/concepts/jarm) — how the signed authorization response is built and verified.
