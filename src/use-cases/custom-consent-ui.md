---
title: Custom consent UI
description: Customise consent with op.HTMLUI, locale bundles, or the JSON driver while respecting the provider's CSP policy and ceremony-origin rules.
---

# Use case — Custom consent UI

## What is "consent" in OIDC?

After the user authenticates, OIDC Core 1.0 §3.1.2.4 requires the OP to obtain an authorization decision before it releases information. One permitted way is an interactive dialogue in which **the user, not the RP, approves or denies the requested scopes** (`profile`, `email`, whatever the RP listed). Prior administrative consent or another established condition can also suffice. This page covers the library's interactive consent screen between login and the redirect back to the RP; [Consent](/concepts/consent) explains when the OP shows it and when it remembers an earlier answer.

The bundled consent page works, but you will usually want your own logo, copy, privacy and terms links, and languages. The built-in page names the client by `client_name`, or by its `client_id`. It shows no logo and no link to the client's homepage, privacy policy or terms, although OpenID Connect Dynamic Client Registration recommends showing each of them when a client registers it. To show them, render `Client.LogoURL`, `Client.PolicyURI` and `Client.TosURI` in your own template and allow the logo's origin in `Consent.ContentSecurityPolicy`. `LogoURL` is always empty for a client identified by a metadata document URL.

Pick the lightest path that gets you there:

| You want to change | Use | The OP keeps |
|---|---|---|
| Strings only (wording, translation) | Path 1: `op.WithLocaleBundle` | bundled HTML, CSP, CSRF |
| The page's markup, server-rendered | Path 2: `op.HTMLUI{Consent: ...}` | state, CSRF, consent persistence |
| Everything, rendered in a SPA | Path 3: `op.DriverUI` with `interaction.JSONDriver`, or `op.SPAUI` | state, CSRF, consent persistence |

::: details Specs referenced on this page
- [OpenID Connect Core 1.0](https://openid.net/specs/openid-connect-core-1_0.html) — §3.1.2.4 (authorization decision and consent)
- [RFC 6749](https://datatracker.ietf.org/doc/html/rfc6749) — OAuth 2.0 Authorization Framework, §3.1 (authorization endpoint)
- [RFC 9700](https://datatracker.ietf.org/doc/html/rfc9700) — OAuth 2.0 Security Best Current Practice (CSRF mitigation, etc.)
:::

::: details Vocabulary refresher
- **Consent screen**: the page between login and the redirect back with a code, where the user approves the scopes a particular RP requests. The RP decides what to ask for; the user decides whether to release it.
- **CSRF token**: a secret embedded in a form so a hostile site cannot make the browser submit "Approve" on the user's behalf. The OP issues and validates it; your template or SPA only echoes it back in the POST body (`csrf_token`) or the `X-CSRF-Token` header.
- **Content Security Policy (CSP)**: a response header (`Content-Security-Policy: default-src 'none'; ...`) that tells the browser which resources a page may load. The OP serves the bundled consent page under a strict default policy that blocks scripts, inline handlers, and external assets, so a hostile RP `client_name` cannot turn into XSS.
:::

## Path 1 — Locale bundle overlay (minor copy / i18n)

If you only need to change strings (brand voice, translations, partial translations), `op.WithLocaleBundle` overlays your keys on the seed `en` and `ja` bundles one key at a time. The bundled consent page picks up the overlay automatically. The consent screen reads `consent.title` and `consent.subtitle` (both take a `{client_name}` placeholder), `consent.button.allow`, and `consent.scope_required`.

```go
brandJa, _ := op.LocaleBundleFromMap("ja", map[string]string{
  "consent.title":    "{client_name} へのアクセス許可",
  "consent.subtitle": "{client_name} が次の情報へのアクセスを求めています。",
})

op.New(
  /* required options */
  op.WithLocaleBundle(brandJa),
)
```

The scope lines are not bundle keys. Each row shows the scope name and the `Description` from the `op.Scope` you registered, in its default language; `Scope.I18n` is stored but the consent prompt does not read it. To show translated scope text, look it up by scope name in your own template (Path 2) or SPA (Path 3).

See [i18n / locale negotiation](/use-cases/i18n) for the key catalogue and how the OP picks a locale. This path keeps the bundled HTML driver, CSP, and CSRF and cookie scheme.

## Path 2 — Custom consent template (server-rendered)

When you want branded HTML but still want the OP to own state, CSRF, and consent persistence, pass `op.HTMLUI{Consent: ...}` to `op.WithUI`, with a parsed `*html/template.Template` inside an `op.PageTemplate`. The template receives `interaction.ConsentTemplateData`: `Client` (name, logo, policy and terms URLs), `Scopes` (each with `Name`, `Description`, `Required`), `Claims`, `AuthorizationDetails`, `Locale`, `StateRef`, `CSRFToken`, `ApprovedScopesField`, `SubmitMethod`, and `SubmitAction`.

```go
tmpl := template.Must(template.ParseFiles("consent.html"))

op.New(
  /* required options */
  op.WithUI(op.HTMLUI{
    Consent: op.PageTemplate{Template: tmpl},
  }),
)
```

A template must list every name in `Claims` and every element of `AuthorizationDetails`, and say that approving shares and grants them all: the OP records the approval whether or not the page showed them.

The form your template renders must POST three values to `SubmitAction`: `state_ref`, `csrf_token`, and a field named `ApprovedScopesField` (`approved_scopes`) holding the approved scope names joined by spaces. A template that approves every requested scope with one button, as [`examples/11-custom-consent-ui`](https://github.com/libraz/go-oidc-provider/tree/main/examples/11-custom-consent-ui) does, posts all of them. Per-scope checkboxes need client-side script to build the joined value; the bundled screen has no decline button for the same reason. A required scope cannot be dropped, and `openid` is always required when the request asks for it: a submission without one gets a 400 and can be corrected on the same page.

`op.WithUI` may be called once and takes one mode, so `op.HTMLUI` and `op.SPAUI` are alternatives. `Login` and `Chooser` can sit in the same `op.HTMLUI` as `Consent`; a page you leave out keeps the built-in markup. To lay the template over a driver of your own, pass an `interaction.TemplateOverlayDriver` with that driver as `Inner` to `op.DriverUI` instead.

::: warning Texts are yours
`ConsentTemplateData` carries the resolved `Locale` but no message bundle. Choose the texts by `Locale` in the template yourself.
:::

### CSP for a custom template

`op.PageTemplate` has a `ContentSecurityPolicy` field. An empty value selects the library default (`default-src 'none'; style-src 'none'; frame-ancestors 'none'; base-uri 'none'`), which blocks every subresource. A template that loads a stylesheet, logo, or webfont then renders unstyled, and the OP never sees a failure because the browser does the blocking.

A non-empty value is normalized by `interaction.NormalizeCSP` when `op.New` runs. You may add the `style-src`, `img-src`, `font-src`, or `script-src` your template needs, with these exceptions:

- `form-action` is refused, because browsers apply it to redirect targets and it would block the cross-origin redirect that completes a successful consent.
- `frame-ancestors` and `base-uri` must be exactly `'none'` when present; if you omit them, the OP appends them.
- The policy must contain `default-src` or `script-src`; one with neither would allow every script.
- A comma, a control character, or a non-ASCII byte is refused.

A refused policy fails `op.New` with `interaction.ErrCSPNotPermitted`.

Allowing scripts is a trust decision: the page contains the CSRF token and the continuation state, so any script that runs on it can complete the consent without the user. `html/template` escaping protects values such as the RP's display name, but it does not make arbitrary script execution harmless. Branding needs `style-src`, `img-src`, and `font-src`, not `script-src`.

## Path 3 — JSON driver (full markup control)

If you need to own the markup (custom layout, brand assets, framework-rendered consent), switch to the JSON driver. The OP returns the consent prompt as JSON; your page or SPA renders it and posts the user's choice back. The members of `data` are snake_case:

```json
{
  "type": "consent.scope",
  "data": {
    "scopes": [{"name": "openid", "description": "...", "required": true}, {"name": "email", "description": "...", "required": false}],
    "claims": ["phone_number"],
    "client": {"client_id": "demo-spa", "name": "Demo", "logo_url": "", "client_uri": "", "policy_uri": "", "tos_uri": ""}
  },
  "state_ref": "...",
  "csrf_token": "...",
  "locale": "ja"
}
```

`claims` and `authorization_details` are absent when the request has none to show. When they are present, show every name and every element, and say that approving shares and grants them all. `data` holds the values as the client sent them: replace the Unicode direction controls U+202A-U+202E and U+2066-U+2069 with U+FFFD before showing them, in Go with `interaction.DisplayText`. `JSON.parse` rounds an integer above 2^53, so let a detail type carry such a value as a string.

The SPA POSTs `{ "state_ref": "...", "values": { "approved_scopes": "openid email" } }` back. A user who declines the whole request sends `DELETE` to the same interaction URL.

```go
import "github.com/libraz/go-oidc-provider/op/interaction"

op.New(
  /* required options */
  op.WithUI(op.DriverUI{Driver: interaction.JSONDriver{}}),
)
```

Under `op.SPAUI`, `SPAUI.ContentSecurityPolicy` sets the policy of the SPA shell; a bundle that loads external scripts, uses inline scripts or a `<base>` element must supply its own. The SPA copies `csrf_token` from the prompt into the `X-CSRF-Token` header; the OP compares it with the `__Host-oidc_csrf` cookie (double-submit pattern). [SPA / custom interaction](/use-cases/spa-custom-interaction) walks through the whole flow.

## What you don't have to write either way

| Concern | Owned by the OP |
|---|---|
| CSRF token generation / validation | yes |
| Origin / Referer check on the POST | yes |
| Cookie scope (`__Host-`, `Secure`, `SameSite`) | yes |
| Session lookup / consent persistence | yes |
| Rendering the redirect back to the RP after approval | yes |

Path 1 keeps the bundled CSP and HTML. In Path 2, declare your asset origins in `Consent.ContentSecurityPolicy`; do not try to add `form-action` for the RP redirect. In Path 3, your own page sets the CSP it needs.

The OP checks the POST's `Origin` / `Referer` against the issuer origin and any origin you passed to `op.WithCORSOrigins`. A client's `redirect_uri` origin does not qualify, so a page on another client's origin cannot submit interaction or end-session state.

## Read next

- [SPA / custom interaction](/use-cases/spa-custom-interaction) — full SPA wiring on the JSON driver.
- [i18n / locale negotiation](/use-cases/i18n) — the locale bundle overlay path.
- [CORS for SPA](/use-cases/cors-spa) — when your front-end is on another origin.
