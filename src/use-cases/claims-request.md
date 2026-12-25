---
title: Claims request parameter
description: OIDC Core 1.0 §5.5 — RP asks for specific claims via `claims`; the OP projects them when claims support is enabled.
pageClass: pg-use-cases-claims-request
---

# Use case — Claims request parameter

## What is the `claims` parameter?

By default, the RP picks claims via **scopes**: `scope=openid profile email` asks for the bundle of claims OIDC Core 1.0 §5.4 maps to those scopes (`name`, `given_name`, ..., `email`, `email_verified`). That bundle is fixed.

OIDC Core 1.0 §5.5 adds a finer mechanism: the RP sends a `claims=...` JSON object listing **individual claims** (e.g. just `email_verified` and `phone_number`) and where they should appear (in the `id_token`, in `/userinfo`, or both), with optional `essential` markers and value constraints.

This is useful for three cases:
1. **Step-up authentication** — the RP asks for an essential `acr` value that the current session does not satisfy, prompting re-authentication.
2. **Privacy-minimising sign-in** — the RP asks for only the claims it needs, not the full scope bundle.
3. **Known-account sign-in** — an application that has already selected an account names its `sub`, so the OP cannot issue a code for a different signed-in user.

The two mechanisms differ in how finely they select claims and where those claims appear. In the authorization code flow, the standard `profile`, `email`, `address`, and `phone` scopes request claims from `/userinfo`; a `claims` member requests only the claims it names, at the destination it specifies. In an ID Token-only response with no access token, scope-derived claims instead appear in the ID Token.

<figure class="fig">
  <div class="fig-head">Each request lands in one place</div>
  <svg class="fig-svg" role="img" aria-labelledby="uc-claims-title" viewBox="0 0 960 360" xmlns="http://www.w3.org/2000/svg">
    <title id="uc-claims-title">In the authorization code flow, the id_token member requests claims in the ID Token; the userinfo member and standard profile scopes request claims from UserInfo.</title>
    <text class="fg-lbl" x="32" y="36">what you ask with</text>
    <text class="fg-lbl" x="568" y="36">where it comes out</text>
    <!-- claims["id_token"] -->
    <rect class="fg-box" x="32" y="56" width="376" height="72" rx="8"/>
    <text class="fg-m" x="48" y="84">claims["id_token"]</text>
    <text class="fg-s" x="48" y="108">exactly the claims it names</text>
    <!-- claims["userinfo"] -->
    <rect class="fg-box" x="32" y="160" width="376" height="72" rx="8"/>
    <text class="fg-m" x="48" y="188">claims["userinfo"]</text>
    <text class="fg-s" x="48" y="212">exactly the claims it names</text>
    <!-- scope -->
    <rect class="fg-box fg-box--accent" x="32" y="264" width="376" height="72" rx="8"/>
    <text class="fg-m fg-accent" x="48" y="292">scope</text>
    <text class="fg-s" x="48" y="316">the whole bundle OIDC Core §5.4 defines</text>
    <!-- edges -->
    <path class="fg-edge" d="M408,92 H568" marker-end="url(#fg-a)"/>
    <path class="fg-edge" d="M408,196 H568" marker-end="url(#fg-a)"/>
    <path class="fg-edge fg-edge--accent" d="M408,300 H568" marker-end="url(#fg-ac)"/>
    <!-- ID token -->
    <rect class="fg-box" x="568" y="56" width="360" height="72" rx="8"/>
    <text class="fg-t2" x="584" y="84">The ID token</text>
    <text class="fg-s" x="584" y="108">signed into the JWT, read by the RP</text>
    <!-- UserInfo -->
    <rect class="fg-box" x="568" y="160" width="360" height="176" rx="8"/>
    <text class="fg-t2" x="584" y="188">UserInfo</text>
    <text class="fg-m" x="584" y="212">GET /userinfo</text>
    <text class="fg-s" x="584" y="236">returned in the response</text>
  </svg>
  <figcaption class="fig-note">This diagram shows the authorization code flow. A claim requested only under <code>claims["userinfo"]</code> is not requested for the ID Token; the two members are separate requests.</figcaption>
</figure>

`essential` does not change that routing. For ordinary claims other than the special `sub` constraint, it signals importance to the OP but does not require an error when the claim is unavailable. An essential `acr` request with a required value has special matching rules and can trigger re-authentication.

::: details Specs referenced on this page
- [OpenID Connect Core 1.0](https://openid.net/specs/openid-connect-core-1_0.html) — §5.4 (scope-to-claim mapping), §5.5 (claims request)
- [RFC 9396](https://datatracker.ietf.org/doc/html/rfc9396) — Authorization Details (a structured alternative to scopes)
- [RFC 9101](https://datatracker.ietf.org/doc/html/rfc9101) — JAR (when the claims request rides inside a signed request object)
:::

::: details Quick refresher
- **Scope** — a coarse permission bundle (`profile`, `email`, …). One scope maps to a fixed set of claims.
- **Claim request** — a fine-grained, per-claim ask. The RP specifies exactly which claims it wants and where they should appear (`id_token` vs `userinfo`), with optional `essential` markers.
- **Essential vs voluntary** — for an ordinary claim, `essential` marks its importance but does not make absence an error. `claims.id_token.sub` with `value` or `values` is a separate subject constraint. `acr` with `essential: true` and a required value has special matching rules (see [MFA / step-up](/use-cases/mfa-step-up)).
:::

> **Source:** [`examples/61-claims-request`](https://github.com/libraz/go-oidc-provider/tree/main/examples/61-claims-request)

## Wiring

```go
op.New(
  /* required options */
  op.WithClaimsSupported(
    "sub", "iss", "aud", "exp", "iat", "auth_time", "nonce",
    "name", "given_name", "family_name", "preferred_username",
    "email", "email_verified",
    "locale",
  ),
)
```

`claims_parameter_supported` defaults to `true`. Pass `op.WithClaimsParameterDisabled()` to remove the advertisement and ignore valid `claims` payloads. Scope-derived claims continue to work; malformed JSON is still rejected at the request boundary. `WithClaimsSupported` only fills the discovery `claims_supported` list (omitted when unset).

What the OP releases about the user is decided by consent: a user claim named in the request needs an approved scope that releases it, or an approval by name. The consent page lists every requested user claim that no requested scope releases, except one that belongs only to scopes the client may not request, which is dropped, and approving the page approves them all. Claims the OP issues itself, such as `acr` and `auth_time`, need no consent and are not listed; a first-party client (`WithFirstPartyClients`) can get the approval without a page.

The discovery document then advertises:

```json
{
  "claims_parameter_supported": true,
  "claims_supported": ["sub", "iss", "aud", "exp", "iat", "auth_time", "nonce", "name", "given_name", "family_name", "preferred_username", "email", "email_verified", "locale"]
}
```

## Driving it

```sh
CLAIMS='{"id_token":{"email":{"essential":true}},"userinfo":{"locale":null}}'
curl -G --data-urlencode "claims=$CLAIMS" \
  --data-urlencode 'response_type=code' \
  --data-urlencode 'client_id=demo' \
  --data-urlencode 'redirect_uri=http://localhost:5173/callback' \
  --data-urlencode 'scope=openid' \
  --data-urlencode 'code_challenge_method=S256' \
  --data-urlencode "code_challenge=$CHALLENGE" \
  http://localhost:8080/oidc/auth
```

After the flow:

| Place | Outcome |
|---|---|
| `id_token` | `email` is included if the user approved it on the consent page and the user store has it; if not, the OP omits it without failing the request |
| `/userinfo` response | `locale` is included if the user approved it and the user store has it (voluntary) |

## Essential vs voluntary

For ordinary claims (anything other than `acr` or the `sub` subject constraint), `essential` communicates importance to the authorization experience. OIDC Core 1.0 §5.5.1 says the OP must not generate an error merely because an essential claim cannot be returned, unless a claim-specific rule says otherwise. This library omits an unavailable ordinary claim.

- `{"essential": true}` — the OP includes the claim if the user consented to it and the value exists and meets any `value` or `values` the request sets; otherwise it silently omits it, exactly as it would for a voluntary request. At `/userinfo`, a claim that a granted scope releases is returned whatever `value` or `values` say. There is no error code and no re-prompt tied to a missing ordinary claim.
- `{"essential": false}` or `null` — the same rules apply; the claim is only marked as less important.

`sub` has a separate rule: a `value` or `values` under `claims.id_token.sub` names which user may sign in. The OP compares it with the subject value this client would receive, including a pairwise subject if configured. A different signed-in user cannot receive a code for this request. A conflicting `id_token_hint` or combining a named subject with `prompt=create` makes the request invalid. With `prompt=none`, the OP returns `login_required` if the named user is not signed in.

The claim where `essential` can trigger a new authentication step is `acr`. An essential `acr` request (`{"id_token":{"acr":{"essential":true,"values":[...]}}}`) that the current session's authentication context doesn't satisfy forces re-authentication — `interaction_required` under `prompt=none`, or an interactive login redirect otherwise — via the RFC 9470 step-up path. See [MFA / step-up](/use-cases/mfa-step-up) for that mechanism.

## Exact value constraints

`value` and `values` are exact JSON constraints, not hints or coercions:

- `value` requires the candidate claim to be JSON-equal to that one value.
- `values` requires the candidate claim to be JSON-equal to at least one member of the list; it is membership, not a range.
- When both are present, both constraints must pass.
- The user's claim is compared by its JSON, whatever Go type the user store returns, so a `[]string` or a type with its own `MarshalJSON` matches too.
- Numbers written as integers that fit a signed 64-bit integer compare exactly, across `json.Number` and the Go integer types, so adjacent values above 2^53 cannot become equal through rounding. Other numbers, and an integer against a floating-point store value, compare as `float64`.

If the candidate does not satisfy the constraint, the requested claim is omitted without an error.

## `updated_at`

When selected for the `id_token` or `/userinfo`, `updated_at` is sourced from `store.User.UpdatedAt` as Unix seconds. A non-zero `UpdatedAt` therefore produces the same value in both objects for the same subject and grant; an explicit `updated_at` in the user `Claims` map takes precedence, and a zero timestamp does not synthesize the claim.

## With JAR

When [JAR](/use-cases/fapi2-baseline) is enabled, the `claims` JSON goes inside the request object:

```json
{
  "iss": "client",
  "aud": "https://op.example.com",
  "client_id": "demo",
  "response_type": "code",
  "redirect_uri": "https://rp.example.com/callback",
  "scope": "openid",
  "claims": {"id_token": {"email": {"essential": true}}}
}
```

The library parses both shapes — query parameter and JAR-embedded — through the same merge path.

## Each authorization keeps its own request

The `claims` request belongs to the authorization that carried it. The authorization code records it, and the refresh tokens and access tokens descended from that code keep it: a JWT access token carries the `userinfo` member in a private `userinfo_claims` claim (`{}` when the request named none), and `/userinfo` releases claims from it. Resource servers should ignore the claim; the name is reserved, so a custom grant cannot set it.

Two consequences follow for a user who authorizes the same client twice:

- Tokens from the first authorization keep releasing exactly what the first request asked for. A later authorization that asks for more claims, or fewer, does not change them.
- An authorization served silently (`prompt=none`, or a cached grant that covers the request) without a `claims` parameter releases only the scope-derived claims. It does not inherit a `claims` request from an earlier authorization on the same grant. Send `claims` again on each authorization that needs it.

With `prompt=none`, a claim the grant does not cover is left out without an error, also an essential one, unless first-party auto-consent (`WithFirstPartyClients`) applies and approves it. A claim that belongs to a scope of this OP is left out for a client that may request none of the scopes that release it.

A refresh rotation carries the request of the token it replaces. A bring-your-own store that does not persist the per-authorization fields (see `AuthorizationRecorded` on `store.AuthorizationCode`, `store.RefreshToken` and `store.OpaqueAccessToken`) falls back to the request last stored on the grant.

When claims support is disabled, the OP stops releasing requested claims for every token, including ones issued while it was on and refresh chains descended from them. This applies to both ID Tokens and UserInfo; claims released by scopes are unaffected, and nothing is rewritten, re-prompted, or failed. The recorded requests are kept, so re-enabling the option restores the projection.

## Authorization Details (RFC 9396)

The `claims` parameter narrows *which claims* land in the ID Token / `/userinfo`. Its structured sibling, RFC 9396 `authorization_details`, describes *what the access token may do* at a resource server. The two compose on the same merge path — the library distinguishes the JSON array (`authorization_details`) from the JSON object (`claims`) by shape — but `authorization_details` is only accepted once you register the accepted types. See [Rich authorization requests](/use-cases/authorization-details).

## Read next

- [Tokens primer](/concepts/tokens) — what claims live where.
- [Rich authorization requests](/use-cases/authorization-details) — the structured `authorization_details` sibling.
- [FAPI 2.0 Baseline](/use-cases/fapi2-baseline) — JAR + claims combined.
