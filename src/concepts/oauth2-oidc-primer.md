---
title: OAuth 2.0 / OIDC primer
description: A from-scratch explainer of OAuth 2.0 roles and what OpenID Connect adds. Written for engineers seeing this for the first time.
pageClass: pg-concepts-oauth2-oidc-primer
---

# OAuth 2.0 / OpenID Connect — a from-scratch primer

Alice opens her order history in a shopping app. The app needs to know who signed in, and the orders API needs to know which orders the app may read. OpenID Connect answers the first question. OAuth 2.0 lets the app request permission to call the API.

::: details Acronym cheat sheet (open me first)
**The people and software roles**
- **Resource owner** — the person who can grant access to the resource. In Alice's case, Alice owns the orders in her account.
- **OP** (OpenID Provider) — the server that authenticates Alice and issues tokens. `go-oidc-provider` is an OP. In OAuth-only terminology, it is an **AS** (Authorization Server).
- **RP** (Relying Party) — the shop application that asks the OP to sign Alice in. It is the OAuth **client**.
- **RS** (Resource Server) — the orders API that receives an access token and decides whether it permits the requested operation.

The OP, RP and RS are three software roles. A deployment can combine roles in one program. The resource owner is the person using it.

**Tokens and crypto**
- **JWT** (JSON Web Token, RFC 7519) — a set of claims carried in a JWS or JWE. A common signed compact form is `header.payload.signature`.
- **JWS** (JSON Web Signature, RFC 7515) — a format for integrity-protected data, including signed JWTs.
- **JWE** (JSON Web Encryption, RFC 7516) — encrypted variant; outer envelope wraps an inner JWS.
- **JWK** / **JWKS** (RFC 7517) — JSON Web Key / Key **Set**. The OP's public keys, fetched from `/jwks`. See [JOSE basics](/concepts/jose-basics).
- **PKCE** (RFC 7636) — proof of possession on the authorization code; stops code-interception attacks. Pronounced "pixie."

**Profile / hardening acronyms**
- **PAR** (RFC 9126) — Pushed Authorization Request. The RP POSTs the authorize request to the OP first; the browser only carries a `request_uri` reference.
- **JAR** (RFC 9101) — JWT-Secured Authorization Request. The authorize request is itself a signed JWT.
- **JARM** (OpenID FAPI) — JWT-Secured Authorization Response Mode. The authorize **response** is a signed JWT.
- **DPoP** (RFC 9449) — Demonstrating Proof of Possession. Binds a token to a key the client holds, on every request.
- **mTLS** (RFC 8705) — mutual TLS. Same idea as DPoP, but the binding is the client's TLS certificate.
- **FAPI** (Financial-grade API) — OpenID Foundation profiles that set security requirements for APIs. Requirements vary by profile.
- **CIBA** — Client-Initiated Backchannel Authentication. Push-to-phone flow, no browser on the device.

**Identity claims you'll see early**
- **`sub`** — Subject. The user's opaque identifier on this OP.
- **`aud`** — Audience. Who the token is for.
- **`iss`** — Issuer. The OP that signed the token.
- **`scope`** — space-separated permission list (`openid profile email`).
- **`acr`** (Authentication Context Class Reference) — assurance level the auth method provided. Used by step-up.
- **`amr`** (Authentication Methods References) — RFC 8176 codes for the factors actually used (`pwd`, `otp`, `mfa`, `hwk`, `face`, `fpt`).
- **`cnf`** — confirmation. The key the token is bound to (DPoP `jkt` thumbprint or mTLS `x5t#S256`).
:::

::: details Specs referenced on this page
- [RFC 6749](https://datatracker.ietf.org/doc/html/rfc6749) — OAuth 2.0 Authorization Framework
- [RFC 6750](https://datatracker.ietf.org/doc/html/rfc6750) — Bearer Token Usage
- [RFC 7519](https://datatracker.ietf.org/doc/html/rfc7519) — JSON Web Token (JWT)
- [RFC 7636](https://datatracker.ietf.org/doc/html/rfc7636) — PKCE
- [RFC 7662](https://datatracker.ietf.org/doc/html/rfc7662) — Token Introspection
- [RFC 9068](https://datatracker.ietf.org/doc/html/rfc9068) — JWT Profile for OAuth 2.0 Access Tokens
- [OpenID Connect Core 1.0](https://openid.net/specs/openid-connect-core-1_0.html)
- [OpenID Connect RP-Initiated Logout 1.0](https://openid.net/specs/openid-connect-rpinitiated-1_0.html)
- [FAPI 2.0 Security Profile](https://openid.net/specs/fapi-security-profile-2_0.html)
:::

## Three software roles and the resource owner {#the-three-roles}

<figure class="fig">
  <div class="fig-head">The app delegates sign-in; the API checks access</div>
  <svg class="fig-svg" role="img" aria-labelledby="primer-roles-title" viewBox="0 0 960 400" xmlns="http://www.w3.org/2000/svg">
    <title id="primer-roles-title">The three software roles in OAuth and OIDC. The human resource owner grants access through the Relying Party. The RP delegates login to the OpenID Provider, then calls the Resource Server with an access token that the RS validates against the expected issuer, audience, lifetime and signature, or checks through introspection.</title>
    <!-- arches above the row: delegate (inner), tokens back (outer) -->
    <path class="fg-edge" d="M208,152 V104 H432 V152" marker-end="url(#fg-a)"/>
    <text class="fg-s" x="320" y="94" text-anchor="middle">delegate the login</text>
    <path class="fg-edge fg-edge--accent" d="M560,152 V56 H96 V152" marker-end="url(#fg-ac)"/>
    <text class="fg-m" x="328" y="46" text-anchor="middle">id_token · access_token</text>
    <!-- Relying Party -->
    <rect class="fg-box" x="32" y="152" width="272" height="96" rx="8"/>
    <text class="fg-t" x="48" y="180">Relying Party</text>
    <text class="fg-s" x="48" y="204">your app: starts the login</text>
    <text class="fg-s" x="48" y="228">holds tokens, calls the API</text>
    <!-- OpenID Provider -->
    <rect class="fg-box fg-box--accent" x="344" y="152" width="272" height="96" rx="8"/>
    <text class="fg-t fg-accent" x="360" y="180">OpenID Provider</text>
    <text class="fg-mxs" x="360" y="204">go-oidc-provider</text>
    <text class="fg-s" x="360" y="228">authenticates, signs tokens</text>
    <!-- Resource Server -->
    <rect class="fg-box" x="656" y="152" width="272" height="96" rx="8"/>
    <text class="fg-t" x="672" y="180">Resource Server</text>
    <text class="fg-s" x="672" y="204">your API: checks the token</text>
    <text class="fg-s" x="672" y="228">returns the data</text>
    <!-- arches below the row: signature check (inner), Bearer call (outer) -->
    <path class="fg-edge fg-edge--muted" d="M720,248 V320 H480 V248" marker-end="url(#fg-am)"/>
    <text class="fg-s" x="600" y="286" text-anchor="middle">validate the token</text>
    <text class="fg-mxs" x="600" y="308" text-anchor="middle">/jwks · /introspect</text>
    <path class="fg-edge" d="M96,248 V376 H864 V248" marker-end="url(#fg-a)"/>
    <text class="fg-m" x="480" y="366" text-anchor="middle">Authorization: Bearer &lt;access_token&gt;</text>
  </svg>
  <figcaption class="fig-note">The Resource Server receives an access token instead of Alice's password. It validates the token and checks whether its scope or other authorization details permit the requested operation. A valid signature alone does not grant permission to every API route.</figcaption>
</figure>

The arrow shows a Bearer request. With DPoP or mTLS sender constraint, the RP also sends the matching proof or uses the bound client certificate. The diagram above shows who is responsible for what. The login steps themselves (redirect to `/auth`, code exchange, token retrieval) are in the [authorization code + PKCE flow](#authorization-code-pkce) below.

::: tip One program, two roles
A backend-for-frontend can be both the **RP** (it logs users in) and the **RS** (it serves APIs that the SPA calls with the access token). If one program performs both, it still has to validate the token as the API.
:::

## OAuth 2.0 vs OpenID Connect

OAuth 2.0 lets Alice, the **resource owner**, authorize the shop, the **client**, to access a protected resource. It is the access token that carries the authorization to the orders API. OAuth by itself does not give the shop a standardized identity result for Alice. The token can be opaque or self-contained, depending on the authorization server.

OpenID Connect (OIDC) adds a standard sign-in result to OAuth. The OP issues a signed **ID Token** to the shop. Its `sub` identifies the authenticated user, while its `aud` contains the shop's `client_id`, because the RP is the intended recipient. The access token serves a different purpose and goes to the orders API. OIDC also defines the `/userinfo` endpoint and a [discovery document](/concepts/discovery).

::: details JWT — what's that?
A **signed compact JWS** often used as a JWT has three base64url-encoded parts joined by dots: `header.payload.signature`. The header and payload are JSON, and the signature can be checked with the issuer's public key. A JWT can also use other serializations. An encrypted compact JWE has five parts and can wrap a signed JWT.

In OIDC, **ID Tokens are always JWTs**. Access tokens issued by `go-oidc-provider` are JWTs by default and become opaque tokens if you opt in. An access token is a credential. A Bearer token can be used by whoever holds it, so keep it secret and send it only to its intended resource server. A DPoP or mTLS-bound token also requires the matching proof or certificate.
:::

::: details Opaque vs JWT — quick refresher
- **Opaque token**: a random string that means nothing to whoever holds it. To learn what it grants, the receiver calls the issuer's introspection endpoint (RFC 7662), which looks the token up.
- **JWT**. The API can verify the signature locally. It must also check the token type, issuer, audience, expiry and permissions for the operation.

Introspection can reflect a revocation as soon as the OP records it. Caching an active result delays that check. An API validating a JWT offline needs a separate revocation check to notice a revoked token before it expires. See [Token validation](/concepts/tokens).
:::

::: details So when do I use which?
- Pure OAuth 2.0: an API that just needs to say "this token is allowed to call `POST /things`." Common for service-to-service.
- OIDC: anything where a human logs in and the app needs to say "hello, Alice." Almost every web/mobile app login is OIDC.

`go-oidc-provider` requires the `openid` scope by default. `op.WithOpenIDScopeOptional()` also lets clients make OAuth requests without it. A request that still includes `openid` remains an OIDC request and receives an ID Token.
:::

## The authorization code and three tokens {#the-four-token-types-you-ll-meet}

| Item | Lifetime | What it is | Where it goes |
|---|---|---|---|
| **Authorization code** | Seconds (default 60s) | A one-time credential that the RP exchanges for tokens. | Browser redirects it to the RP, then the RP sends it to OP `/token`. |
| **Access token** | Minutes (default 5 min) | Sent to an API as `Authorization: Bearer …` when no sender constraint is used. JWT or opaque. | RP → RS. |
| **Refresh token** | Days–weeks (30d default) | Long-lived; lets the RP get a new access token without re-authenticating. | RP → OP `/token`. |
| **ID Token** | Minutes (default 10 min) | Signed JWT proving who the user is. *Never* sent to APIs. | OP → RP, consumed inside the RP. |

::: warning Don't put ID Tokens on Bearer
A common beginner mistake is sending the ID Token to an API. It is addressed to the RP, so an API that accepts it has failed to check the intended audience and may expose claims that belong at the RP. The API should use the **access token**, with a DPoP proof or client certificate too when the token is sender-constrained. With a JWT, check its signature, expected issuer and audience, expiry, and authorization claims. With introspection (RFC 7662), check that the response identifies an active token for this API, then enforce the required permission.

```http
# Wrong: the ID Token the OP issued to the RP is sent to the API
GET /orders HTTP/1.1
Host: api.example.com
Authorization: Bearer eyJ...id_token...

# Right: the access token whose audience is the API
GET /orders HTTP/1.1
Host: api.example.com
Authorization: Bearer eyJ...access_token...
```
:::

## The flow you'll see most often: Authorization Code + PKCE {#authorization-code-pkce}

<figure class="fig">
  <div class="fig-head">The code travels by browser, the tokens do not</div>
  <svg class="fig-svg" role="img" aria-labelledby="primer-seq-title" viewBox="0 0 960 728" xmlns="http://www.w3.org/2000/svg">
    <title id="primer-seq-title">The Authorization Code flow with PKCE in short: the browser carries the user between the Relying Party and the OpenID Provider for login and consent, the Relying Party swaps the returned code for tokens directly at the token endpoint, and then calls the Resource Server with the access token.</title>
    <!-- lifelines -->
    <line class="fg-life" x1="192" y1="88" x2="192" y2="704"/>
    <line class="fg-life" x1="512" y1="88" x2="512" y2="704"/>
    <line class="fg-life fg-life--accent" x1="824" y1="88" x2="824" y2="704"/>
    <!-- actors -->
    <rect class="fg-box" x="88" y="24" width="208" height="64" rx="8"/>
    <text class="fg-t" x="192" y="50" text-anchor="middle">Relying Party</text>
    <text class="fg-xs" x="192" y="72" text-anchor="middle">your app</text>
    <rect class="fg-box" x="408" y="24" width="208" height="64" rx="8"/>
    <text class="fg-t" x="512" y="50" text-anchor="middle">User</text>
    <text class="fg-xs" x="512" y="72" text-anchor="middle">browser</text>
    <rect class="fg-box fg-box--accent" x="720" y="24" width="208" height="64" rx="8"/>
    <text class="fg-t fg-accent" x="824" y="50" text-anchor="middle">OP</text>
    <text class="fg-mxs" x="824" y="72" text-anchor="middle">go-oidc-provider</text>
    <!-- open the app, redirect to the OP -->
    <path class="fg-edge" d="M512,144 H192" marker-end="url(#fg-a)"/>
    <text class="fg-s" x="352" y="134" text-anchor="middle">open the app</text>
    <path class="fg-edge" d="M192,216 H512" marker-end="url(#fg-a)"/>
    <text class="fg-m" x="352" y="182" text-anchor="middle">302 → /auth</text>
    <text class="fg-mxs" x="352" y="204" text-anchor="middle">redirect_uri · code_challenge</text>
    <path class="fg-edge" d="M512,272 H824" marker-end="url(#fg-a)"/>
    <text class="fg-edge-lbl" x="668" y="262" text-anchor="middle">GET /auth</text>
    <!-- login and consent -->
    <path class="fg-edge" d="M824,312 h-40 v24 h40" marker-end="url(#fg-a)"/>
    <text class="fg-s" x="768" y="318" text-anchor="end">login and consent</text>
    <text class="fg-xs" x="768" y="340" text-anchor="end">the user signs in, approves</text>
    <!-- redirect back with the code -->
    <path class="fg-edge" d="M824,412 H512" marker-end="url(#fg-a)"/>
    <text class="fg-m" x="668" y="378" text-anchor="middle">302 → redirect_uri</text>
    <text class="fg-mxs" x="668" y="400" text-anchor="middle">?code=xyz&amp;state=…</text>
    <path class="fg-edge" d="M512,468 H192" marker-end="url(#fg-a)"/>
    <text class="fg-edge-lbl" x="352" y="458" text-anchor="middle">GET /callback?code=xyz</text>
    <!-- back channel: skips the browser lane -->
    <path class="fg-edge" d="M192,540 H824" marker-end="url(#fg-a)"/>
    <text class="fg-m fg-halo" x="508" y="506" text-anchor="middle">POST /token · client auth</text>
    <text class="fg-mxs fg-halo" x="508" y="528" text-anchor="middle">code · code_verifier</text>
    <path class="fg-edge fg-edge--accent" d="M824,612 H192" marker-end="url(#fg-ac)"/>
    <text class="fg-edge-lbl fg-halo" x="508" y="602" text-anchor="middle">{ access_token · id_token · refresh_token }</text>
    <!-- call the API -->
    <path class="fg-edge" d="M192,652 h40 v24 h-40" marker-end="url(#fg-a)"/>
    <text class="fg-s" x="248" y="658">call the Resource Server</text>
    <text class="fg-mxs" x="248" y="680">Bearer &lt;access_token&gt;</text>
  </svg>
  <figcaption class="fig-note">Everything before <code>/token</code> travels through the browser, which is why <code>state</code> and <code>code_challenge</code> are sent that early: they are the only things tying the redirect that comes back to the request that went out. The token call skips the browser lane entirely — a direct back-channel request the browser never sees.</figcaption>
</figure>

The PKCE part (`code_challenge` on the redirect to `/auth`, `code_verifier` on `POST /token`) stops a malicious app from using an authorization code it intercepted. An OP built without `op.WithProfile` requires it on every authorization request (`profile.OAuth21`); `profile.OIDCCore` makes it optional for confidential clients. See the [detailed walk-through](/concepts/authorization-code-pkce).

## Concepts you'll see in this site's docs

| Term | Meaning |
|---|---|
| **[Scope](/concepts/scopes-and-claims)** | Space-separated list of permissions, e.g. `openid profile email`. The user consents to these. |
| **[Claim](/concepts/scopes-and-claims)** | A field inside a token, e.g. `sub`, `email`, `email_verified`. |
| **[Consent](/concepts/consent)** | The "this app wants to read your email" screen. The OP records the answer and skips the screen on later logins for the same scopes. |
| **Audience (`aud`)** | The token's intended recipient. An ID Token names the RP's `client_id`; an access token names the API or other recipient that should accept it. |
| **[Issuer](/concepts/issuer) (`iss`)** | The OP that signed the token. RP and RS both check it against the value they expect. |
| **[JWKS](/concepts/jose-basics)** | JSON Web Key Set, the OP's public keys, fetched from `/jwks`. RPs use it to verify ID Tokens. |
| **[Discovery document](/concepts/discovery)** | `/.well-known/openid-configuration`, a JSON catalog of the OP's endpoints, scopes, algorithms and features. |

::: details `acr` and `amr` in one paragraph
`acr` says **how strong** the authentication was (an assurance-level label like `aal2`); `amr` says **which factors** were used (`["pwd","otp"]`). An RP that needs stronger assurance for a sensitive operation asks for a higher `acr` through `acr_values`, and the OP runs step-up authentication and issues a new ID Token. RFC 8176 lists the standard `amr` codes; RFC 9470 standardises step-up through `WWW-Authenticate: error="insufficient_user_authentication"`. See [MFA / step-up](/use-cases/mfa-step-up) for the setup.
:::

## What FAPI 2.0 adds

A banking-grade or healthcare-grade OP needs the **FAPI 2.0 Security Profile** on top of OIDC: sender-constrained tokens (DPoP / mTLS), PAR (the authorization request is pushed server-to-server first), and a tighter algorithm allow-list. The profile does not mandate JAR (a signed authorization request), although this library's `FAPI2Baseline` configuration turns it on. One option enables the configuration:

```go
op.WithProfile(profile.FAPI2Baseline)
```

A primer with all the acronyms expanded lives at [FAPI 2.0 primer](/concepts/fapi). For mechanics, see [sender constraint](/concepts/sender-constraint); for the full wiring, see [Use case: FAPI 2.0 Baseline](/use-cases/fapi2-baseline).

## Read these next

- [Authorization Code + PKCE flow](/concepts/authorization-code-pkce) — the flow above as a full sequence diagram, with a parameter glossary.
- [Client Credentials](/concepts/client-credentials) — service-to-service, no end user.
- [Refresh tokens](/concepts/refresh-tokens) — rotation, reuse detection, grace period.
- [ID Token vs access token vs userinfo](/concepts/tokens) — they look the same, they're not.
- [Sender constraint (DPoP / mTLS)](/concepts/sender-constraint) — what FAPI 2.0 actually adds.
- [FAPI 2.0 primer](/concepts/fapi) — what the FAPI profile is, what each acronym (PAR, JAR, JARM, …) does, and why a profile beats "OIDC + best practices."
