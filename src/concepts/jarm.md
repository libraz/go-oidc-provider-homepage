---
title: JARM — JWT Authorization Response Mode
description: Wrap the authorization response in a signed (and optionally encrypted) JWT so the response itself is cryptographically attributable to the OP.
pageClass: pg-concepts-jarm
---

# JARM — JWT Authorization Response Mode

By default the OP returns the authorization response (`code`, `state`, `iss`, …) as plain URL query parameters; `form_post` is the alternative non-JARM delivery. Anyone who can rewrite the redirect — a malicious browser extension, a compromised intermediary, a mix-up between two OPs — can substitute fields before the RP sees them. **JARM** (the OpenID Foundation FAPI WG specification "JWT Secured Authorization Response Mode for OAuth 2.0", referenced informationally by RFC 9101 §10.2) wraps that response into a single signed JWT delivered through one `response` parameter, so the response itself becomes tamper-evident and cryptographically attributable to the OP.

<figure class="fig">
  <div class="fig-head">JARM replaces three loose parameters with one signature</div>
  <svg class="fig-svg" role="img" aria-labelledby="jarm-shape-title" viewBox="0 0 960 448" xmlns="http://www.w3.org/2000/svg">
    <title id="jarm-shape-title">A plain authorization response returns the code, the state and the issuer as separate query parameters, each of which the Relying Party has to check on its own. JARM wraps the same values in a signed JWT returned as a single response parameter.</title>
    <!-- plain response -->
    <rect class="fg-group" x="32" y="24" width="432" height="400" rx="8"/>
    <text class="fg-lbl" x="56" y="52">plain response</text>
    <rect class="fg-box" x="56" y="80" width="384" height="72" rx="8"/>
    <text class="fg-t" x="72" y="108">OP</text>
    <text class="fg-xs" x="72" y="132">returns the fields as they are</text>
    <path class="fg-edge" d="M248,152 V192" marker-end="url(#fg-a)"/>
    <rect class="fg-box fg-box--sub" x="56" y="192" width="384" height="96" rx="8"/>
    <text class="fg-t2" x="72" y="220">three separate parameters</text>
    <text class="fg-mxs" x="72" y="244">?code=… &amp; state=… &amp; iss=…</text>
    <text class="fg-xs" x="72" y="268">nothing binds them together</text>
    <path class="fg-edge" d="M248,288 V328" marker-end="url(#fg-a)"/>
    <rect class="fg-box" x="56" y="328" width="384" height="72" rx="8"/>
    <text class="fg-t" x="72" y="356">RP</text>
    <text class="fg-xs" x="72" y="380">checks each field on its own</text>
    <!-- jarm response -->
    <rect class="fg-group" x="496" y="24" width="432" height="400" rx="8"/>
    <text class="fg-lbl fg-accent" x="520" y="52">jarm response</text>
    <rect class="fg-box" x="520" y="80" width="384" height="72" rx="8"/>
    <text class="fg-t" x="536" y="108">OP</text>
    <text class="fg-xs" x="536" y="132">signs the whole response</text>
    <path class="fg-edge fg-edge--accent" d="M712,152 V192" marker-end="url(#fg-ac)"/>
    <rect class="fg-box fg-box--accent" x="520" y="192" width="384" height="96" rx="8"/>
    <text class="fg-t2 fg-accent" x="536" y="220">one signed JWT</text>
    <text class="fg-mxs" x="536" y="244">?response=&lt;JWT&gt;</text>
    <text class="fg-mxs" x="536" y="268">iss · aud · exp · code or error</text>
    <path class="fg-edge fg-edge--accent" d="M712,288 V328" marker-end="url(#fg-ac)"/>
    <rect class="fg-box" x="520" y="328" width="384" height="72" rx="8"/>
    <text class="fg-t" x="536" y="356">RP</text>
    <text class="fg-xs" x="536" y="380">verifies one signature, then reads</text>
  </svg>
  <figcaption class="fig-note">On the left, an attacker who can rewrite the query string can swap one parameter and leave the rest intact. On the right there is nothing to swap — the values are inside a document that only the OP's key can produce.</figcaption>
</figure>

JARM is the signed-authorization-response method defined by FAPI 2.0 Message Signing. The same specification treats signed authorization requests and signed introspection responses as separate methods; it does not define a signature wrapper for every resource-server API request and response. Each method has its own conformance option, so a deployment can choose the messages it needs.

::: details Specs referenced on this page
- [OAuth 2.0 JARM](https://openid.net/specs/oauth-v2-jarm.html) — JWT Secured Authorization Response Mode
- [RFC 9101](https://datatracker.ietf.org/doc/html/rfc9101) — JAR (cross-references JARM in §10.2)
- [RFC 9207](https://datatracker.ietf.org/doc/html/rfc9207) — `iss` parameter on the authorization response
- [FAPI 2.0 Message Signing](https://openid.net/specs/fapi-message-signing-2_0.html) — Final
- [OIDC Discovery 1.0](https://openid.net/specs/openid-connect-discovery-1_0.html)
:::

## Why JARM exists

The classic redirect carries `code` and `state` as query parameters. Two attack shapes target that wire format:

- **Mix-up.** The user is logged into two OPs simultaneously. An attacker who controls one of them can swap their own `code` for the legitimate OP's `code` in the redirect, tricking the RP into exchanging the attacker's code at the legitimate OP's `/token` and binding the attacker's identity to the user's session.
- **Mid-channel rewrite.** Anything that sits between the user agent and the RP — a browser extension, a corporate proxy, a compromised CDN edge — can rewrite the response before the RP receives it. PKCE binds the code to the RP-chosen verifier so the rewriter cannot redeem the substituted code itself, but it does not prove **which OP** issued the code the RP ends up exchanging.

> **OAuth 2.0 JARM §1 (paraphrased)** the authorization response is cryptographically protected so that neither the issuer of the response nor the values it carries can be tampered with after the OP signs it.

[RFC 9207](https://datatracker.ietf.org/doc/html/rfc9207) (the `iss` parameter on the authorization response) is the lightweight defence: the OP appends its issuer URL to the redirect, the RP rejects any redirect whose `iss` does not match the OP it sent the user to. That stops the mix-up class without a JWT round-trip, and the FAPI 2.0 Security Profile mandates it. JARM is the heavyweight option, used when the response itself must carry a portable signature — for audit trails, for on-the-wire forwarding through brokers, or when the signed-authorization-response method is selected from FAPI 2.0 Message Signing.

## Wire format

The client opts in by setting `response_mode` on the authorize (or PAR) request to one of the four JARM values (see `internal/jarm/mode.go`):

| `response_mode` | Delivery | Used for |
|---|---|---|
| `query.jwt` | `?response=<JWT>` on the redirect URL | Code flow; the bare `jwt` alias resolves here |
| `fragment.jwt` | `#response=<JWT>` on the redirect URL | Code or error envelope delivered in the URL fragment |
| `form_post.jwt` | hidden `response` field in an auto-submitted HTML form | Browsers that need to avoid the URL bar |
| `jwt` | bare alias — always resolved to `query.jwt` | Default-aware clients |

The OP returns one parameter — `response` — whose value is the JWT. Nothing else lives on the redirect. The JWT carries the original response fields as claims (see `internal/jarm/encode.go`):

| Claim | Meaning |
|---|---|
| `iss` | OP issuer URL (matches discovery's `issuer`) |
| `aud` | the requesting client's `client_id` |
| `exp` | short-lived expiry; the library defaults to 60 seconds (`jarm.DefaultExpiry`) |
| `iat`, `nbf` | issued-at and not-before, set equal so a strict consumer can apply a uniform nbf-or-fail rule |
| `code` | success path — the authorization code |
| `state` | success or error path, when the request supplied it |
| `error`, `error_description`, `error_uri` | error path — same triple as a non-JARM error response |

`code` and `error` are mutually exclusive; the OP populates one or the other. Validation lives in `internal/jarm/encode.go`'s `validatePayload` and is enforced by every `Sign` call.

Two request-time refusals to know about, both `unsupported_response_mode`, and both raised at `/par` as well as `/auth` so the RP does not spend a `request_uri` on a request that would fail:

| Situation | Result |
|---|---|
| A JARM `response_mode` while `feature.JARM` is off | `unsupported_response_mode` |
| `response_mode` omitted or plain under `profile.FAPI2MessageSigning` | `unsupported_response_mode`; the profile requires every response to be JARM-wrapped, so the RP must pick one of the four values |

## Signing

The OP signs JARM with the same key it uses for ID Tokens and JWT access tokens. The signing algorithm is the OP's single issuing algorithm, from a closed list of two:

> **Source:** `internal/jarm/encode.go` — the signer resolves the algorithm from the active key and accepts only ECDSA P-256 (`ES256`) or RSA of 2048 bits or more (`RS256`), and rejects every other key shape with `jose.ErrUnsupportedKeyShape`. Which of the two is used follows `op.WithSigningAlgorithm`; the default is `ES256`.

There is no `authorization_signed_response_alg` per-client override. Discovery advertises a single value, the OP's algorithm:

```json
"authorization_signing_alg_values_supported": ["ES256"]
```

With `op.WithSigningAlgorithm(op.AlgRS256)` the value is `["RS256"]`. `RS256` is refused together with `profile.FAPI2MessageSigning`, so an OP that applies that profile always signs JARM with `ES256`.

`alg=none` and the `HS*` family are structurally absent from the type — see [Design judgments #11](/security/design-judgments#dj-11) for the closed-enum rationale that applies uniformly to every JOSE surface in the library.

The restriction to `ES256` or `RS256` is a library choice. The Final FAPI 2.0 Security Profile and Message Signing specification allow the FAPI JWT algorithm set (`PS256`, `ES256`, and `EdDSA`) where their respective signed objects use JWT signatures.

::: details Why a single alg and not a negotiable list?
JOSE alg negotiation is the historical source of `alg=none` and the HMAC-with-public-key ("alg confusion") class of bugs. The library refuses to negotiate: the wire-side allow-list and the type-level enum agree, and any input naming an alg outside the list is rejected before the bytes reach a verifier. The choice of one algorithm per OP is an implementation decision, not a requirement of the FAPI specifications.
:::

## Encryption

A client that registered `authorization_encrypted_response_alg` and `authorization_encrypted_response_enc` receives a JARM response wrapped in a JWE around the signed JWT (JWS-then-JWE). The wrapping happens in `internal/authorizeendpoint/jarm_encrypt.go`'s `maybeEncryptJARM`:

- The OP looks up the client's encryption JWKs through `internal/clientencjwks/` (statically registered or fetched from the client's `jwks_uri`).
- The signed JARM JWT is encrypted to the resolved recipient using the registered `alg` / `enc` pair.
- If the encryption fails, the OP refuses to fall back to a plaintext `?code=...` redirect — it returns `server_error` instead. Sending the code in the clear after the client demanded an encrypted envelope would be a worse outcome than failing closed.

The `alg` / `enc` allow-list is the same closed list the library uses for ID Token / userinfo / introspection encryption (`op.SupportedEncryptionAlgs` and `op.SupportedEncryptionEncs`): `RSA-OAEP-256`, `ECDH-ES`, `ECDH-ES+A128KW` / `ECDH-ES+A256KW` for key management, and `A128GCM` / `A256GCM` for content encryption. `RSA1_5`, `dir`, `A*KW` / `A*GCMKW`, and the AES-CBC-HS content encryption variants are intentionally excluded. See [JWE encryption](/use-cases/jwe-encryption) for the full alg matrix and the rationale.

The OP advertises `authorization_encryption_alg_values_supported` and `_enc_values_supported` in discovery only when both the JARM feature and `op.WithEncryptionKeyset` are wired (see `internal/discovery/document.go`).

## How clients verify

The client treats `?response=<JWT>` (or its fragment / form_post equivalent) as the entire authorization response. Verification follows the OAuth 2.0 JARM specification §4.4:

1. Fetch the OP's JWKS from the `jwks_uri` advertised in discovery.
2. Verify the JWT signature against the matching `kid`.
3. Check `iss` equals the configured OP issuer (string-equal, no normalisation).
4. Check `aud` equals the client's own `client_id`.
5. Check `exp` is in the future (and, for strict consumers, `nbf` is in the past).
6. If the JWT is encrypted, decrypt with the client's private encryption key first, then verify the inner signature against the OP's signing JWKS.

Once those checks pass, the client extracts `code`, `state`, and the optional `error` triple from the JWT claims and proceeds exactly as if the values had arrived as plain query parameters. The redirect-URI exact-match check, the `state` round-trip check, and the PKCE code-verifier computation all run on the values pulled out of the JWT.

## When JARM is required

| Profile / context | JARM status |
|---|---|
| **FAPI 2.0 Message Signing** | required when the signed-authorization-response method is selected (`feature.JARM` is auto-enabled by `op.WithProfile(profile.FAPI2MessageSigning)`, and every request must then name a JARM `response_mode`) — see [FAPI 2.0](/concepts/fapi) |
| **FAPI 2.0 Security Profile** | optional (RFC 9207 `iss` parameter is sufficient) |
| **FAPI-CIBA** | not applicable — CIBA has no front-channel authorization response |
| **Plain OIDC / OAuth** | pure choice — most deployments rely on RFC 9207 `iss` and skip JARM |

JARM is never the only mitigation against a particular CVE class. The role it plays is **cryptographic auditability of the authorization response**, which matters most when the response is forwarded out-of-band (broker architectures or logs) or when a deployment selects signed responses as part of its message-integrity contract.

## Wiring this library

JARM is gated by `feature.JARM` (see `op/feature/feature.go`). Two ways to enable it:

**Profile-driven.** `op.WithProfile(profile.FAPI2MessageSigning)` adds JARM to the required feature set alongside PAR and JAR (`op/profile/constraints.go` — `RequiredFeatures`). `op.WithProfile` enables `feature.JARM` itself, so no separate `op.WithFeature` call is needed.

```go
import (
  "github.com/libraz/go-oidc-provider/op"
  "github.com/libraz/go-oidc-provider/op/profile"
)

op.New(
  /* required options */
  op.WithProfile(profile.FAPI2MessageSigning),
)
```

**Manual feature flag.** Add `feature.JARM` directly when you want JARM outside FAPI 2.0 Message Signing — for example, on an OIDC deployment that wants signed responses for audit reasons.

```go
import (
  "github.com/libraz/go-oidc-provider/op"
  "github.com/libraz/go-oidc-provider/op/feature"
)

op.New(
  /* required options */
  op.WithFeature(feature.JARM),
)
```

The signer is constructed once at `op.New` (see `op/op_builders.go` — `buildJARMSigner`) using the active OP signing key. No separate keyset, no per-request key lookup.

**Per-client metadata.** When `feature.JARM` is on, the client metadata accepts (see `op/registration.go`):

| Field | Effect |
|---|---|
| `authorization_encrypted_response_alg` | Request a JWE-wrapped JARM response with the named JWE `alg`. Must be on `op.SupportedEncryptionAlgs`. |
| `authorization_encrypted_response_enc` | Pair with `authorization_encrypted_response_alg`. Must be on `op.SupportedEncryptionEncs`. |

Set both on the `store.Client` records of your own client store, or let clients register them through Dynamic Client Registration (`POST /register`), which validates them against the same allow-list. The typed static seeds (`op.ConfidentialClient` and friends) do not carry these fields. The library does not implement an `authorization_signed_response_alg` per-client override; the OP-wide signing algorithm applies to every JARM-using client.

## JARM and DPoP / mTLS

JARM signs the authorization response. [DPoP](/concepts/dpop) and [mTLS](/concepts/mtls) bind issued tokens to a key the legitimate client holds. The two layers are orthogonal — JARM protects the **handshake step that delivers the code**, sender constraint protects the **tokens issued in exchange for that code** — and the FAPI 2.0 Security Profile requires one sender-constraint method. Message Signing inherits that requirement.

The library's `op.WithProfile(profile.FAPI2MessageSigning)` combines PAR, JAR, and JARM and imposes the DPoP-or-mTLS `RequiredAnyOf` constraint; DPoP is selected by default unless mTLS is explicitly enabled. When DPoP is active, the library also requires a configured DPoP nonce source. In the Final Message Signing specification, those signing methods remain independently selectable and a DPoP nonce is not required.

## Read next

- [FAPI 2.0](/concepts/fapi) — where JARM fits in the FAPI 2.0 Security Profile / Message Signing split.
- [Sender constraint — selection guide](/concepts/sender-constraint) — DPoP vs mTLS for the token-binding layer that runs alongside JARM.
- [FAPI 2.0 Security Profile](/use-cases/fapi2-baseline) — full wiring for the Security Profile, the starting point before adding JARM.
- [JWE encryption](/use-cases/jwe-encryption) — encrypted JARM, encrypted ID Token, encrypted userinfo, encrypted introspection (one keyset, four targets).
- [Design judgments](/security/design-judgments) — closed alg enum (#11) and other resolved spec tensions that JARM inherits.
