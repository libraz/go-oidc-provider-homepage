---
title: Rich authorization requests (RFC 9396)
description: Register and validate RFC 9396 authorization_details, force consent for new details, and echo granted details on tokens and introspection.
pageClass: pg-use-cases-authorization-details
---

# Use case — Rich authorization requests (RFC 9396)

Scopes are coarse: `scope=payments` says *this client may move money*, not *move €40 from IBAN X to IBAN Y once*. [RFC 9396](https://datatracker.ietf.org/doc/html/rfc9396) (Rich Authorization Requests, "RAR") adds an `authorization_details` parameter — a JSON array of typed objects — so the client can describe exactly what it is asking for, the OP can bind that description to the grant, and every token minted from the grant carries it.

The library accepts `authorization_details` at `/auth`, `/par`, and `/token`, validates each element against a type you register, persists the granted details on the grant, and returns them in the token response, in JWT access tokens (RFC 9068 §2.2.3) and from introspection (RFC 9396 §9). When mounted at `/oidc`, the authorization endpoint is `/oidc/auth`.

Use RAR when the resource server must decide from structured facts such as amount, account, location, action, or datatype. Skip it as a way to mint more scope names: if `read:orders` or `payments:initiate` is precise enough, scopes are simpler and better supported by existing clients.

::: details Specs referenced on this page
- [RFC 9396](https://datatracker.ietf.org/doc/html/rfc9396) — OAuth 2.0 Rich Authorization Requests (§2 structure, §5 errors, §9 introspection, §10 discovery)
- [RFC 9068](https://datatracker.ietf.org/doc/html/rfc9068) — JWT access tokens (§2.2.3 carries `authorization_details`)
- [OpenID Connect Core 1.0](https://openid.net/specs/openid-connect-core-1_0.html) — §5.5 (the `claims` request, the coarser sibling)
:::

::: details Quick refresher
- **`authorization_details`** — a JSON array; each element is an object with a `type` string plus type-specific members (`actions`, `locations`, `datatypes`, or whatever the type defines).
- **`type`** — the RFC 9396 §2 identifier (e.g. `payment_initiation`). The OP only accepts types you have registered; an unrecognised type is rejected.
- **Validator** — the OP checks the structure; the *meaning* of every member beyond `type` is yours to enforce in a per-type validator.
:::

## What the library checks, and what you check

The split is deliberate. The library owns the RFC 9396 §2.1 **structure**: the value is a JSON array of objects, each carries a non-empty string `type` the OP recognises, and the whole request is within conservative size limits. Everything type-specific — that a `payment_initiation` element carries a non-empty `actions` array, that an amount is positive, that a location is one this client may touch — is delegated to the `Validate` function you register with the type.

A type registered without a validator would accept arbitrary payloads under that type, so `op.New` refuses a nil `Validate`.

<figure class="fig">
  <div class="fig-head">The OP checks the envelope; your code checks the contents</div>
  <svg class="fig-svg" role="img" aria-labelledby="uc-authzdetails-title" viewBox="0 0 960 400" xmlns="http://www.w3.org/2000/svg">
    <title id="uc-authzdetails-title">For one authorization_details element the OP checks the array shape and the type member; a validator you register checks every other member. The granted elements meant for the token are then returned on the token response, inside a JWT access token, and from introspection.</title>
    <!-- one array element -->
    <text class="fg-lbl" x="32" y="40">one array element</text>
    <rect class="fg-box fg-box--sub" x="32" y="56" width="312" height="96" rx="8"/>
    <text class="fg-mxs fg-accent" x="48" y="84">"type": "payment_initiation",</text>
    <text class="fg-mxs" x="48" y="108">"actions": ["initiate"],</text>
    <text class="fg-mxs" x="48" y="132">"amount": "40.00"</text>
    <!-- bus into the two checkers -->
    <path class="fg-leader" d="M344,104 H376 M376,92 V196"/>
    <path class="fg-edge fg-edge--accent fg-edge--thin" d="M376,92 H424" marker-end="url(#fg-ac)"/>
    <path class="fg-edge fg-edge--thin" d="M376,196 H424" marker-end="url(#fg-a)"/>
    <!-- the OP checks -->
    <rect class="fg-box fg-box--accent" x="424" y="56" width="504" height="72" rx="8"/>
    <text class="fg-t2 fg-accent" x="440" y="84">The OP checks</text>
    <text class="fg-s" x="440" y="108">the array shape, and that type is registered</text>
    <!-- your Validate checks -->
    <rect class="fg-box" x="424" y="160" width="504" height="72" rx="8"/>
    <text class="fg-t2" x="440" y="188">Your Validate checks</text>
    <text class="fg-s" x="440" y="212">every other member — it is your vocabulary</text>
    <!-- echo -->
    <path class="fg-rule" d="M32,264 H928"/>
    <text class="fg-lbl" x="32" y="296">once granted, the elements meant for the token appear in three places</text>
    <!-- echo 1 -->
    <rect class="fg-box" x="32" y="312" width="272" height="72" rx="8"/>
    <text class="fg-m" x="48" y="340">the token response</text>
    <text class="fg-s" x="48" y="364">as authorization_details</text>
    <!-- echo 2 -->
    <rect class="fg-box" x="344" y="312" width="272" height="72" rx="8"/>
    <text class="fg-m" x="360" y="340">a JWT access token</text>
    <text class="fg-s" x="360" y="364">RFC 9068 §2.2.3</text>
    <!-- echo 3 -->
    <rect class="fg-box" x="656" y="312" width="272" height="72" rx="8"/>
    <text class="fg-m" x="672" y="340">introspection</text>
    <text class="fg-s" x="672" y="364">RFC 9396 §9</text>
  </svg>
  <figcaption class="fig-note">The split is the point of the feature. The OP has no opinion about what an amount or an action means, so it verifies the envelope and hands the contents to code that does.</figcaption>
</figure>

## Wiring

Register each type you accept with `op.WithAuthorizationDetailTypes`. This enables RAR: `authorization_details` becomes acceptable at the three endpoints, granted details are persisted and returned, and discovery advertises `authorization_details_types_supported`. There is no separate feature flag; without registered types, the parameter is ignored as an unknown extension.

```go
import (
  "context"
  "errors"

  "github.com/libraz/go-oidc-provider/op"
  "github.com/libraz/go-oidc-provider/op/grant"
  "github.com/libraz/go-oidc-provider/op/store"
  "github.com/libraz/go-oidc-provider/op/storeadapter/inmem"
)

st := inmem.New()
loginFlow := op.LoginFlow{Primary: op.PrimaryPassword{Store: st.UserPasswords()}}

op.New(
  op.WithIssuer("https://op.example.com"),
  op.WithStore(st),
  op.WithKeyset(myKeyset),
  op.WithCookieKeys(myCookieKey),
  op.WithLoginFlow(loginFlow),
  op.WithGrants(grant.AuthorizationCode, grant.RefreshToken),
  op.WithAuthorizationDetailTypes(op.AuthorizationDetailType{
    Type: "payment_initiation",
    Validate: func(_ context.Context, el map[string]any, _ *store.Client) error {
      if _, ok := el["actions"].([]any); !ok {
        return errors.New("payment_initiation requires an actions array")
      }
      return nil
    },
  }),
)
```

`Validate` receives the decoded element (`el["type"]` already equals the registered `Type`) and the authenticated `*store.Client` the request belongs to, so a validator can refuse a `location` the client is not entitled to. It MUST NOT mutate `el`. A non-nil return rejects the whole request with `invalid_authorization_details`. Under a FAPI profile the OP itself also requires every entry of `locations` to be a registered `Resources` value of the client.

Each `Type` must be non-empty and unique; a duplicate is rejected at construction. Repeated calls append, so a base set can be layered with a deployment-specific overlay.

The discovery document then advertises:

```json
{
  "authorization_details_types_supported": ["payment_initiation"]
}
```

## Driving it

The client sends `authorization_details` as a URL-encoded JSON array:

```sh
DETAILS='[{"type":"payment_initiation","actions":["initiate"]}]'
curl -G --data-urlencode "authorization_details=$DETAILS" \
  --data-urlencode 'response_type=code' \
  --data-urlencode 'client_id=demo' \
  --data-urlencode 'redirect_uri=https://rp.example.com/callback' \
  --data-urlencode 'scope=openid' \
  --data-urlencode 'code_challenge_method=S256' \
  --data-urlencode "code_challenge=$CHALLENGE" \
  https://op.example.com/oidc/auth
```

The same parameter is accepted on a [PAR](/use-cases/fapi2-baseline) push. Once the user has consented, the token response carries what was granted:

```json
{
  "access_token": "...",
  "token_type": "Bearer",
  "authorization_details": [{"type": "payment_initiation", "actions": ["initiate"]}]
}
```

A JWT access token carries the same array as an `authorization_details` claim (RFC 9068 §2.2.3), and introspecting the token returns it in the introspection response (RFC 9396 §9), so a resource server reaches the granted details whether it parses the JWT itself or asks the OP.

All three are filtered to the audience of the token. For a token issued for a `resource` they hold the elements whose `locations` name that resource, compared as a whole identifier, and the elements without `locations`. A token requested without `resource` carries every element. To keep the details meant for one resource server from another, the client names the resource in `locations` and requests each token with `resource`.

Every authorization code, refresh chain, and access token takes its details from the authorization that issued it. A later authorization by the same user and client never adds details to tokens that already exist, and a Grant Management `replace` can only take details away from opaque access tokens and refresh chains (see [Grant management](/use-cases/grant-management)).

### At the token endpoint

`authorization_details` on `/token` is validated by the same registered types, but it does not widen anything:

| Request | Effect of `authorization_details` |
|---|---|
| `authorization_code` or `refresh_token` | Narrows. Each requested element must deeply equal one the authorization granted, or the request fails with `invalid_authorization_details`. Omitted, the full granted set is kept. |
| `client_credentials` | The validated elements go on the token as requested. There is no user and no consent record, so your `Validate` function is the only check on what the client may ask for (a FAPI profile adds the check of `locations`). |
| device code, CIBA or jwt-bearer | Refused with `invalid_request`, at `/token` and at the device-authorization and backchannel-authentication endpoints, because these grants have no place to record the details. The device code, `auth_req_id` or assertion stays usable. |

## Reconsent and detail coverage

The OP reuses an existing grant without showing consent only when every requested scope is already on it and every requested `authorization_details` element deeply equals an element already on it. A new element, or a changed value such as `amount: "100"` → `"999"`, sends the user back through consent, and the ordinary consent path then adds the element to the grant. `prompt=consent` forces consent even when both sets are covered. A first-party client's consent skip never applies to a request that carries `authorization_details`.

The built-in consent page shows every requested element, its `type` as a heading and the other members as JSON, and says that approving grants them all. There is no approval per element: the user can untick optional scopes, but the requested details are granted as a unit. A custom consent template, driver or SPA renders the `AuthorizationDetails` field (`authorization_details`) itself and says the same; see [Custom consent UI](/use-cases/custom-consent-ui). `Validate` is the place to refuse an element outright.

## Errors

| Condition | Error |
|---|---|
| The value is over 16 KiB | `invalid_request` |
| The value holds invalid UTF-8, an escaped NUL, an escape for half of a surrogate pair (`\ud800`), or an unescaped control character below U+0020 other than tab, line feed and carriage return | `invalid_request` |
| The value is not a JSON array of 1 to 32 objects, an object names one member twice, or an element has no registered `type` | `invalid_authorization_details` |
| A number is neither a signed 64-bit integer nor a decimal that a float64 gives back unchanged. `12.34` passes, a decimal with 20 significant digits does not; send it as a string | `invalid_authorization_details` |
| Under a FAPI profile, `locations` names a resource the client has not registered | `invalid_authorization_details` |
| A registered type's `Validate` returns non-nil | `invalid_authorization_details` |
| At `/token`, a requested element is not in the granted set | `invalid_authorization_details` |

A grant holds at most 256 KiB of details. Past that the oldest elements are dropped and the audit event `consent.details_dropped` is raised, except that a Grant Management `merge` is refused with `invalid_request`.

## RAR vs the `claims` parameter

Both go beyond what a coarse scope can say, and they answer different questions. The [`claims` parameter](/use-cases/claims-request) asks for *which claims appear where* in the id_token and userinfo. `authorization_details` describes *what the access token may do* at a resource server. A request may carry both.

## Read next

- [Claims request parameter](/use-cases/claims-request) — the per-claim sibling mechanism.
- [Grant management](/use-cases/grant-management) — query and revoke the grant your `authorization_details` were bound to.
- [Access token format](/concepts/access-token-format) — where the granted details land on a JWT access token.
