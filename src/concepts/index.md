---
title: Learn the concepts
description: Try your first sign-in, learn OIDC roles and flows, or look up a specific feature.
---

# Learn the concepts

These pages explain the protocol and the choices exposed by this library. They are grouped by topic, not arranged as a required sequence; open only the pages that match your task.

::: tip Pick a route
- **I want to try a browser login first.** Follow the [first-login demo](/getting-started/start-here#first-login) to get the provider repository, start an OP and RP together, and sign in with the demo user.
- **I am new to OAuth or OIDC.** Read the [OAuth 2.0 / OIDC primer](/concepts/oauth2-oidc-primer), then [Authorization Code + PKCE](/concepts/authorization-code-pkce). Use the [glossary](/concepts/glossary) when a term is unfamiliar.
- **I am building a company login service.** Start with [Why go-oidc-provider](/why), then choose a concrete setup from [Start here](/getting-started/start-here) or [Use cases](/use-cases/).
- **I already have an OP and need my Go app to sign in through it.** Your app is an RP; this package is for building the OP. The [primer](/concepts/oauth2-oidc-primer) explains the distinction.
- **I came for one flow or feature.** Open that page directly below. The flow pages link to prerequisites where needed.
:::

## Roles and setup vocabulary

Start here if any of "OP", "RP", "RS", "JWT", "PKCE" feel unclear.

- [OAuth 2.0 / OIDC primer](/concepts/oauth2-oidc-primer) — the three roles, the one flow they always share, and an acronym cheat sheet for the rest of the docs.

## Registering an OP and its clients

The vocabulary every later page assumes. These pages are not about flows or tokens yet; they cover the strings, URLs, and keys that identify an OP and its clients.

- [issuer](/concepts/issuer) — the OP's identity URL, the `iss` claim, and why exactly one canonical form matters.
- [Redirect URI](/concepts/redirect-uri) — what an RP registers, why exact-match is the modern rule, and how this library validates it.
- [Client types](/concepts/client-types) — `confidential` vs `public`, and which client authentication methods each supports.
- [Scopes and claims](/concepts/scopes-and-claims) — what a scope grants, what a claim carries, and how `openid` / `profile` / `email` map to the user-info response.
- [Discovery](/concepts/discovery) — `/.well-known/openid-configuration`, what RPs read from it, and what the OP must keep stable.
- [JOSE basics](/concepts/jose-basics) — JWS, JWE, JWK, JWKS, `kid`, and the algorithm names you will see repeated everywhere.

## Choose a flow

The common flows solve different jobs. Use authorization code + PKCE when a person signs in through a browser; add refresh tokens when the RP needs to renew access later. Use client credentials when a backend service authenticates as itself, with no person involved.

- [Authorization Code + PKCE](/concepts/authorization-code-pkce) — the default user-facing flow. PKCE is required for every client unless the deployment declares the `OIDCCore` profile.
- [Refresh tokens](/concepts/refresh-tokens) — how long-lived sessions work, rotation, and the reuse-detection rule from RFC 9700.
- [Client Credentials](/concepts/client-credentials) — service-to-service. No user, no refresh token, just a client authenticating to itself.

## Understand issued tokens

What the OP actually emits, and why "JWT vs opaque" is a deployment choice rather than a spec choice.

- [ID Token vs access token](/concepts/tokens) — two tokens, two audiences, two purposes. A common source of bugs.
- [Access token format (JWT vs opaque)](/concepts/access-token-format) — when to ship JWT access tokens (RFC 9068), when to keep them opaque, and what introspection costs.

## OP sessions and consent

Once tokens are issued, the user has a session at the OP and a record of what they consented to. These two pages cover the OP-side state most flows leave behind.

- [Sessions and logout](/concepts/sessions-and-logout) — the OP session vs the RP session, RP-Initiated Logout, and Back-Channel Logout.
- [Consent](/concepts/consent) — what the consent screen records, when it can be skipped, and how this library models first-party clients.

## Protect tokens against theft

A bearer token means "whoever holds it can use it". A sender-constrained token binds the token to a key the client has to prove it still holds. Read the selection guide first: it tells you whether your deployment needs DPoP or mTLS at all.

- [Sender constraint (DPoP / mTLS) — selection guide](/concepts/sender-constraint) — when you need it, and how to choose between the two.
- [DPoP](/concepts/dpop) — proof-of-possession via a per-request signed JWT. The web-friendly choice.
- [mTLS](/concepts/mtls) — proof-of-possession via the client's TLS certificate. The infrastructure-heavy choice; mandatory in some FAPI deployments.

## Flows and profiles for specific needs

Less common flows and profiles. Read these only when you have a concrete reason — for example a TV-style device, a phone-as-authenticator pattern, an inter-service token swap, or a regulator that names FAPI.

- [Device Code (RFC 8628)](/concepts/device-code) — input-constrained devices: TVs, CLIs, IoT.
- [CIBA](/concepts/ciba) — push-to-phone authentication where the user has no browser on the device making the request.
- [No-browser flows (CIBA vs Device Code)](/concepts/no-browser-flows) — how to choose between the two when the requesting device has no browser.
- [Token Exchange (RFC 8693)](/concepts/token-exchange) — swapping one token for another with different audience or actor.
- [JARM (signed authorization response)](/concepts/jarm) — having the OP sign the authorization response itself, one of the methods in FAPI 2.0 Message Signing.
- [FAPI 2.0 primer](/concepts/fapi) — the profile that pins PAR + sender constraint + strict client auth into one set, used by open banking and equivalent regulated APIs.

## Help

When a concept page does not answer your question.

- [FAQ](/faq) — short answers to recurring questions, organized roughly the same way as this index.
