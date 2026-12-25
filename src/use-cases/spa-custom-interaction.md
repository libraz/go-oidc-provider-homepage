---
title: SPA / custom interaction
description: Drive login and consent from a SPA through the JSON state endpoint; terminal envelopes, CSP, and ceremony-origin rules are explicit.
pageClass: pg-use-cases-spa-custom-interaction
---

# Use case — SPA / custom interaction

## What is the "interaction" layer?

Between the RP's `/auth` redirect and the OP's redirect back with a code, the OP runs an **interaction**: login, optional MFA step-up, optional consent, optional account chooser. OIDC Core 1.0 §3.1 specifies what crosses the wire (the request parameters and the final response) but says nothing about **how the OP renders these intermediate pages**. Each OP chooses its own UX.

The library models that UX as a pluggable `interaction.Driver`. The default driver renders server-side HTML. The JSON driver returns the same prompts as JSON so a SPA can render them. A custom driver can talk to whatever front end you ship. The state machine stays in the OP in every case: the front end fetches the next prompt, posts the user's answer, and the OP decides what comes next.

::: info Which option do I use?
| Goal | Use |
|---|---|
| A SPA (React, Vue, Svelte, ...) that handles the whole login | `op.WithUI(op.SPAUI{LoginMount: "/login"})`. The OP mounts the state endpoint `/login/state/{uid}`; with `StaticDir` set it also serves the shell and assets. The OP converts the final redirect into a JSON envelope the SPA can follow, and renders the prompts as JSON (`interaction.JSONDriver`). |
| A non-browser client, or a driver that renders something other than HTML | `op.WithUI(op.DriverUI{Driver: ...})`, for example `interaction.JSONDriver{}`. The state endpoint is `/interaction/{uid}`, and the final response is the plain `302` to the RP, which `fetch()` cannot follow. |

This page covers the SPA path. [`examples/10-react-login`](https://github.com/libraz/go-oidc-provider/tree/main/examples/10-react-login) shows it end to end; despite the name, its bundle is plain HTML, CSS, and JS.
:::

::: details Specs referenced on this page
- [OpenID Connect Core 1.0](https://openid.net/specs/openid-connect-core-1_0.html) — §3.1 (authorization endpoint), §3.1.2.4 (consent)
- [OpenID Connect RP-Initiated Logout 1.0](https://openid.net/specs/openid-connect-rpinitiated-1_0.html) — `/end_session`
- [RFC 7636](https://datatracker.ietf.org/doc/html/rfc7636) — PKCE (Proof Key for Code Exchange)
- [RFC 8252](https://datatracker.ietf.org/doc/html/rfc8252) — OAuth 2.0 for Native Apps, §8.1 (browser-side public clients)
- [RFC 6749](https://datatracker.ietf.org/doc/html/rfc6749) — §5.2 (error response JSON envelope)
:::

::: details Vocabulary refresher
- **Interaction layer**: everything between the RP's `/auth` redirect and the OP's redirect back with the code. The wire parameters are fixed by the spec; how the intermediate pages look is not, and that is the seam this page exposes.
- **JSON driver**: the driver that returns prompts as JSON instead of HTML. The front end fetches `{ type: "auth.password" | "consent.scope" | ... }`, renders it, and posts the answer back.
- **CSP (Content Security Policy)**: a response header (`Content-Security-Policy: default-src 'none'; ...`) that tells the browser which resources a page may load. The OP's own HTML pages carry a strict policy, so a hostile `error_description` cannot become XSS.
:::

> **Sources:** [`examples/10-react-login`](https://github.com/libraz/go-oidc-provider/tree/main/examples/10-react-login) is the OP-mounted SPA wiring through `op.SPAUI`. [`examples/16-custom-interaction`](https://github.com/libraz/go-oidc-provider/tree/main/examples/16-custom-interaction) wraps `JSONDriver` in a custom driver. [`examples/17-spa-composite-store`](https://github.com/libraz/go-oidc-provider/tree/main/examples/17-spa-composite-store) is the production-shaped combination: SPA interaction, MySQL for durable state, and Redis for sessions, interactions, and consumed JTIs. The bundle there is hand-rolled so it runs without a build step; the seam is framework-neutral.

## Choosing a UI path {#choosing-a-ui-path}

`op.WithUI` takes exactly one mode, so you pick the row that matches what you want and pass its value. The modes do not combine, and there is nothing to reconcile.

| You want | Pass to `op.WithUI` |
|---|---|
| The OP's own pages as they are | nothing (the built-in HTML pages are the default), or `op.HTMLUI{}` |
| The OP's pages in your markup, one screen or several | `op.HTMLUI{Login: ..., Consent: ..., Chooser: ...}`; each field is an `op.PageTemplate`, and a screen you leave out keeps the built-in markup |
| A SPA that owns every screen | `op.SPAUI{LoginMount: "/login", StaticDir: ...}` |
| No HTML from the OP, or a front end of your own | `op.DriverUI{Driver: ...}`, for example `interaction.JSONDriver{}`. A browser SPA should use `op.SPAUI` instead, because the driver's terminal response is a `302` that `fetch()` cannot follow |
| Your own driver plus page templates | `op.DriverUI{Driver: interaction.TemplateOverlayDriver{Inner: yourDriver, ConsentTemplate: ...}}` |

`op.WithLogoutUI` is a separate option that applies in every mode: the logout pages stay server-rendered, so it composes with all of the rows above. Locale overlays through `op.WithLocaleBundle` apply to the built-in pages.

The built-in HTML driver renders no client-side script, so a `PrimaryPasskey` step needs `op.SPAUI` or an `op.DriverUI` whose driver runs the ceremony.

## Architecture

With `op.SPAUI`, `/auth` redirects the browser to `LoginMount/{uid}`. The SPA then talks to the OP at `LoginMount/state/{uid}`:

| Method | Path | Role |
|---|---|---|
| `GET` | `LoginMount/{uid}` | SPA shell (`index.html`), served by the OP when `StaticDir` is set, otherwise by your own route |
| `GET` | `LoginMount/assets/{path...}` | bundled assets, served when `StaticDir` is set |
| `GET` | `LoginMount/state/{uid}` | current prompt as JSON |
| `POST` | `LoginMount/state/{uid}` | the user's submission for the current prompt |
| `DELETE` | `LoginMount/state/{uid}` | cancel the in-flight interaction |

`LoginMount` is the only routing field of `op.SPAUI`. Consent goes through the same state route, and the logout confirmation stays on the normal `/end_session` flow, rendered by the server. To restyle the logout pages, use `op.WithLogoutUI`, which applies in every mode, `op.SPAUI` included (see [Brand the logout pages](/concepts/sessions-and-logout#brand-the-logout-pages)).

<figure class="fig">
  <div class="fig-head">The SPA asks for each screen as JSON</div>
  <svg class="fig-svg" role="img" aria-labelledby="uc-spa-title" viewBox="0 0 960 920" xmlns="http://www.w3.org/2000/svg">
    <title id="uc-spa-title">The authorize endpoint redirects the browser to the SPA shell at the login mount. From there the SPA fetches each interaction state from the OP as JSON, posts the answers back, and finally follows a redirect envelope to the RP.</title>
    <line class="fg-life" x1="192" y1="88" x2="192" y2="896"/>
    <line class="fg-life" x1="512" y1="88" x2="512" y2="896"/>
    <line class="fg-life fg-life--accent" x1="824" y1="88" x2="824" y2="896"/>
    <!-- actors -->
    <rect class="fg-box" x="88" y="24" width="208" height="64" rx="8"/>
    <text class="fg-t" x="192" y="50" text-anchor="middle">User's browser</text>
    <text class="fg-xs" x="192" y="72" text-anchor="middle">follows redirects</text>
    <rect class="fg-box" x="408" y="24" width="208" height="64" rx="8"/>
    <text class="fg-t" x="512" y="50" text-anchor="middle">SPA bundle</text>
    <text class="fg-xs" x="512" y="72" text-anchor="middle">your code · your UI</text>
    <rect class="fg-box fg-box--accent" x="720" y="24" width="208" height="64" rx="8"/>
    <text class="fg-t fg-accent" x="824" y="50" text-anchor="middle">OP</text>
    <text class="fg-mxs" x="824" y="72" text-anchor="middle">go-oidc-provider</text>
    <!-- authorize request -->
    <path class="fg-edge" d="M192,136 H824" marker-end="url(#fg-a)"/>
    <text class="fg-m fg-halo" x="508" y="126" text-anchor="middle">GET /auth?…</text>
    <!-- redirect to shell -->
    <path class="fg-edge fg-edge--accent" d="M824,208 H192" marker-end="url(#fg-ac)"/>
    <text class="fg-m fg-halo" x="508" y="174" text-anchor="middle">302 → /login/{uid}</text>
    <text class="fg-xs fg-halo" x="508" y="196" text-anchor="middle">uid created · cookie set</text>
    <!-- fetch shell -->
    <path class="fg-edge" d="M192,272 H512" marker-end="url(#fg-a)"/>
    <text class="fg-m" x="352" y="262" text-anchor="middle">GET /login/{uid}</text>
    <!-- shell returned -->
    <path class="fg-edge fg-edge--muted" d="M512,328 H192" marker-end="url(#fg-am)"/>
    <text class="fg-m" x="352" y="318" text-anchor="middle">200 index.html</text>
    <!-- fetch state -->
    <path class="fg-edge" d="M512,400 H824" marker-end="url(#fg-a)"/>
    <text class="fg-m" x="668" y="366" text-anchor="middle">GET /login/state/{uid}</text>
    <text class="fg-mxs" x="668" y="388" text-anchor="middle">Accept: application/json</text>
    <!-- prompt -->
    <path class="fg-edge fg-edge--accent" d="M824,472 H512" marker-end="url(#fg-ac)"/>
    <text class="fg-m" x="668" y="438" text-anchor="middle">200 { type:"auth.password" }</text>
    <text class="fg-mxs" x="668" y="460" text-anchor="middle">inputs · state_ref · …</text>
    <!-- render the form -->
    <path class="fg-edge fg-edge--muted" d="M512,504 h40 v24 h-40" marker-end="url(#fg-am)"/>
    <text class="fg-s" x="568" y="510">renders the form, your way</text>
    <!-- submit credentials -->
    <path class="fg-edge" d="M512,592 H824" marker-end="url(#fg-a)"/>
    <text class="fg-m" x="668" y="558" text-anchor="middle">POST /login/state/{uid}</text>
    <text class="fg-mxs" x="668" y="580" text-anchor="middle">{ state_ref, values }</text>
    <!-- consent prompt -->
    <path class="fg-edge fg-edge--accent" d="M824,664 H512" marker-end="url(#fg-ac)"/>
    <text class="fg-m" x="668" y="630" text-anchor="middle">200 { type:"consent.scope" }</text>
    <text class="fg-xs" x="668" y="652" text-anchor="middle">or a redirect envelope</text>
    <!-- submit scopes -->
    <path class="fg-edge" d="M512,736 H824" marker-end="url(#fg-a)"/>
    <text class="fg-m" x="668" y="702" text-anchor="middle">POST /login/state/{uid}</text>
    <text class="fg-mxs" x="668" y="724" text-anchor="middle">approved_scopes</text>
    <!-- redirect envelope -->
    <path class="fg-edge fg-edge--accent" d="M824,808 H512" marker-end="url(#fg-ac)"/>
    <text class="fg-m" x="668" y="774" text-anchor="middle">200 { type:"redirect", … }</text>
    <text class="fg-mxs" x="668" y="796" text-anchor="middle">location=https://rp/cb?code=…</text>
    <!-- navigate -->
    <path class="fg-edge" d="M512,872 H192" marker-end="url(#fg-a)"/>
    <text class="fg-s" x="352" y="862" text-anchor="middle">send the browser to location</text>
  </svg>
  <figcaption class="fig-note">After the shell loads, the OP only ever answers in JSON. It describes what each screen has to ask for; how it looks, and which framework draws it, is entirely on your side of the boundary.</figcaption>
</figure>

## Code

### Mount the SPA

```go
provider, err := op.New(
  /* required options */
  op.WithUI(op.SPAUI{
    LoginMount: "/login",
    StaticDir:  "./web/dist", // optional: the OP serves the shell and assets
  }),
)
if err != nil {
  log.Fatal(err)
}
http.ListenAndServe(":8080", provider)
```

When `StaticDir` is empty, the OP serves only the state route and redirects to `LoginMount/{uid}`; you serve that shell yourself:

```go
mux := http.NewServeMux()
mux.Handle("GET /login/{uid}", spaShell) // returns your index.html
mux.Handle("/", provider)                // the OP owns /login/state/{uid} and the protocol endpoints
```

Without `op.WithUI` the default is the built-in HTML pages. Passing `op.WithUI(op.DriverUI{Driver: interaction.JSONDriver{}})` moves the same JSON contract to `/interaction/{uid}`, but the terminal response there is a `302` that a `fetch()` call cannot read, so a browser SPA should use `op.SPAUI`.

### Content-Security-Policy of the shell

When the OP serves the shell (`StaticDir` set), the response carries a default `Content-Security-Policy`; asset responses carry none:

```text
default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; connect-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'
```

The bundle must therefore load its script from the OP's own origin, with no inline script and no `<base>` element (`base-uri 'none'` forbids it; use paths that resolve against `LoginMount/{uid}`). A bundle that needs inline scripts, other origins, or a `<base>` sets `op.SPAUI.ContentSecurityPolicy`. A non-empty value replaces the default and is checked by the same rules as `op.PageTemplate.ContentSecurityPolicy`, so `op.New` fails on a value those rules reject, such as one that drops `frame-ancestors` or sets `form-action`.

### Frontend snippet

::: code-group

```jsx [React]
import { useEffect, useState } from "react";

// FieldKind values: "text", "password", "otp_code", "email", "hidden".
const inputTypeFor = (kind) =>
  ({ password: "password", email: "email", hidden: "hidden" })[kind] ?? "text";

// The final authorization response arrives as an envelope, not a redirect.
function deliver(next) {
  if (next.type === "redirect") {
    window.location.href = next.location;
    return true;
  }
  if (next.type === "form_post") {
    const form = document.createElement("form");
    form.method = "post";
    form.action = next.action;
    for (const [name, value] of Object.entries(next.fields)) {
      const input = document.createElement("input");
      Object.assign(input, { type: "hidden", name, value });
      form.appendChild(input);
    }
    document.body.appendChild(form);
    form.submit();
    return true;
  }
  return false;
}

const FALLBACK_ERROR = "The details you entered are incorrect. Try again.";

export function Interaction({ uid }) {
  const stateURL = `/login/state/${uid}`;
  const [prompt, setPrompt] = useState(null);
  const [values, setValues] = useState({});
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    fetch(stateURL, {
      headers: { Accept: "application/json" },
      credentials: "same-origin",
    })
      .then((r) => (r.ok ? r.json() : Promise.reject(r.status)))
      .then(setPrompt);
  }, [uid]);

  async function onSubmit(e) {
    e.preventDefault();
    const r = await fetch(stateURL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-CSRF-Token": prompt.csrf_token ?? "",
        Accept: "application/json",
      },
      credentials: "same-origin",
      body: JSON.stringify({ state_ref: prompt.state_ref, values }),
    });
    if (!r.ok) {
      // check the status before parsing: the body may not be JSON
      setFailed(true);
      return;
    }
    const next = await r.json();
    if (!deliver(next)) {
      setPrompt(next); // after a rejected submission, next.error is set
      setValues({});
    }
  }

  if (failed) return <p role="alert">Sign-in cannot continue. Start again from the application.</p>;
  if (!prompt) return null;
  return (
    <form onSubmit={onSubmit}>
      {prompt.error && (
        <p role="alert">{prompt.error.message || FALLBACK_ERROR}</p>
      )}
      {prompt.inputs?.map((f) => (
        <label key={f.name}>
          <span>{f.label_text || f.label || f.name}</span>
          <input
            name={f.name}
            type={inputTypeFor(f.kind)}
            required={f.required}
            onChange={(e) =>
              setValues((v) => ({ ...v, [f.name]: e.target.value }))
            }
          />
        </label>
      ))}
      <button type="submit">Continue</button>
    </form>
  );
}
```

```vue [Vue 3]
<script setup>
import { ref, reactive, onMounted } from "vue";

const props = defineProps({ uid: String });
const stateURL = `/login/state/${props.uid}`;
const prompt = ref(null);
const values = reactive({});
const failed = ref(false);

const FALLBACK_ERROR = "The details you entered are incorrect. Try again.";

// FieldKind values: "text", "password", "otp_code", "email", "hidden".
const inputTypeFor = (kind) =>
  ({ password: "password", email: "email", hidden: "hidden" })[kind] ?? "text";

// The final authorization response arrives as an envelope, not a redirect.
function deliver(next) {
  if (next.type === "redirect") {
    window.location.href = next.location;
    return true;
  }
  if (next.type === "form_post") {
    const form = document.createElement("form");
    form.method = "post";
    form.action = next.action;
    for (const [name, value] of Object.entries(next.fields)) {
      const input = document.createElement("input");
      Object.assign(input, { type: "hidden", name, value });
      form.appendChild(input);
    }
    document.body.appendChild(form);
    form.submit();
    return true;
  }
  return false;
}

onMounted(async () => {
  const r = await fetch(stateURL, {
    headers: { Accept: "application/json" },
    credentials: "same-origin",
  });
  if (r.ok) prompt.value = await r.json();
});

async function onSubmit() {
  const r = await fetch(stateURL, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-CSRF-Token": prompt.value.csrf_token ?? "",
      Accept: "application/json",
    },
    credentials: "same-origin",
    body: JSON.stringify({
      state_ref: prompt.value.state_ref,
      values,
    }),
  });
  if (!r.ok) {
    // check the status before parsing: the body may not be JSON
    failed.value = true;
    return;
  }
  const next = await r.json();
  if (!deliver(next)) {
    prompt.value = next; // after a rejected submission, next.error is set
    for (const k of Object.keys(values)) delete values[k];
  }
}
</script>

<template>
  <p v-if="failed" role="alert">Sign-in cannot continue. Start again from the application.</p>
  <form v-else-if="prompt" @submit.prevent="onSubmit">
    <p v-if="prompt.error" role="alert">{{ prompt.error.message || FALLBACK_ERROR }}</p>
    <label v-for="f in prompt.inputs" :key="f.name">
      <span>{{ f.label_text || f.label || f.name }}</span>
      <input
        :name="f.name"
        :type="inputTypeFor(f.kind)"
        :required="f.required"
        v-model="values[f.name]"
      />
    </label>
    <button type="submit">Continue</button>
  </form>
</template>
```

:::

Both tabs follow the same loop: GET the prompt, render its `inputs`, POST `{ state_ref, values }`, and repeat until the response is a terminal envelope. They render only generic `inputs`, show the label from `label_text` (falling back on the `label` key), and show `error` when a submission was rejected. A real front end also branches on `prompt.type`, because consent, the chooser, captcha, and passkey prompts carry their content in `data`.

The wire shapes come straight from `op/interaction`:

- **Prompt**: `type`, `data`, `inputs`, `state_ref`, `csrf_token`, `error` (only after a rejected submission), plus the locale fields `locale`, `ui_locales_hint`, and `locales_available` (see [i18n / locale negotiation](/use-cases/i18n#reading-the-resolved-locale)). The built-in types are `auth.password`, `auth.totp`, `auth.email_otp.send`, `auth.email_otp.verify`, `auth.passkey`, `auth.recovery_code`, `auth.choose_factor`, `captcha`, `consent.scope`, and `interaction.chooser`; your own prompts use an organisation prefix.
- **`FieldSpec` and `data`**: every member is snake_case too (`name`, `kind`, `label`, `label_text`, `required`, `max_len`, `min_len`, `pattern`; `scopes`, `client`, `accounts`, `add_account_url`). `label` is an i18n key and `label_text` is that key resolved in `locale`; a factor-choice prompt (`auth.choose_factor`) carries the same pair on each entry of `data.options`. An initialism stays one word: `allow_credentials`, `site_key`, `session_id`, `client_id`, `logo_url`, `tos_uri`. `kind` is one of the strings shown above. Byte fields (`challenge`, a credential's `id`) are standard base64.
- **Status first**: `200` carries a prompt or a terminal envelope; `204` means the interaction was cancelled and there was no `redirect_uri` to notify; anything else is an error whose body is normally `{"error", "error_description"}` but may be `text/plain`. Check `r.ok` before calling `r.json()`. The table under [Status codes](#status-codes) says what to do for each.
- **Terminal envelopes**: the final authorization response cannot be a redirect, because `fetch()` cannot follow a cross-origin redirect or run an auto-submitting HTML page. The OP sends one of two envelopes for the SPA to deliver at document level.

| `type` | Shape | The SPA does | Response modes |
|---|---|---|---|
| `redirect` | `{"type":"redirect","location":"<url>"}` | `window.location.href = location` | `query`, and JARM `query.jwt` / `fragment.jwt` |
| `form_post` | `{"type":"form_post","action":"<redirect_uri>","fields":{...}}` | build a hidden form and submit it | `form_post`, and JARM `form_post.jwt` |

A front end that skips the `form_post` case strands the flow: the RP never receives a response.

::: tip Consent step
For `prompt.type === "consent.scope"`, read the scopes from `prompt.data.scopes` (each has `name`, `description`, `required`) and the client from `prompt.data.client`. The prompt also declares one text input, `approved_scopes`; the SPA submits `{ approved_scopes: "openid profile" }`, the approved scope names joined by spaces. Approving a subset is allowed; omitting a required scope, or a requested `openid`, is refused with a 400. Show every name in `prompt.data.claims` and every element of `prompt.data.authorization_details` too, and say that approving shares and grants them all. To decline the whole request, send `DELETE` to the state URL (see [Cancel](#cancel)). See [Custom consent UI](/use-cases/custom-consent-ui).
:::

For `auth.passkey`, pass `rp_id` and `user_verification` to the browser's call when they are present. For `auth.password`, when `id_token_hint_locked` is true, show a non-empty `username_hint` read-only; when it is empty, leave the field editable.

::: info Why send `X-CSRF-Token`?
The OP sets an `HttpOnly` `__Host-oidc_csrf` cookie and copies the same value into each prompt as `csrf_token`. Because script cannot read the cookie, the prompt is the only way the SPA gets the value. The SPA's job is to copy `prompt.csrf_token` into the `X-CSRF-Token` header on each POST; the OP compares header and cookie (double-submit pattern). The SPA never generates or stores the token.
:::

## Show a rejected submission

A wrong password, a wrong TOTP code or a wrong email code does not fail the request. The OP answers `200` with the same factor's prompt again, and that prompt carries a one-shot notice:

```json
{
  "type": "auth.password",
  "inputs": [{ "name": "password", "kind": "password", "label": "login.password.label", "label_text": "Password", "required": true }],
  "state_ref": "...",
  "csrf_token": "...",
  "locale": "en",
  "error": {
    "code": "credentials_rejected",
    "message": "The details you entered are incorrect. Try again."
  }
}
```

- `error.code` comes from a closed set, and `credentials_rejected` is the only value today. It is the same whether the account exists or not, so the notice does not reveal which usernames are registered. Treat an unknown code as a generic failure.
- `error.message` is the notice in the prompt's `locale`. It is absent when the OP was built without a locale resolver; then show a message of your own keyed on `code`.
- The notice is not stored. Reloading with `GET` runs the step again and returns a prompt without `error`, and so does the next prompt after a correct answer. It can also arrive on a multi-step factor's second screen (a wrong email code stays on the verify screen) and on a prompt that interposes a captcha first.
- The OP's own HTML driver renders the same notice as a `<p role="alert">` above the form, with the same fallback text.

The attempt that engages the lockout is different. Earlier wrong attempts answered `200` with `error`; the one that trips the limit answers `400` with the plain `{"error", "error_description"}` envelope and no prompt, and further attempts against the locked factor answer `400` too. The envelope never says "locked", because that would confirm the account exists. Show a generic "sign-in cannot continue" screen and send the user back to the application to start again.

## Status codes

Every method of the state route answers with one of these. Branch on the status before reading the body.

| Status | Meaning | The SPA does |
|---|---|---|
| `200` | The next prompt (with `error` after a rejection) or a terminal envelope | Render it, or deliver the envelope |
| `204` | `DELETE` cancelled the interaction and there is no `redirect_uri` to notify | Show a "cancelled" screen |
| `400` | The body could not be parsed, or the factor cannot continue: the attempt that locked it, an exhausted captcha, a locked factor | Stop. Show a generic failure and restart from the application |
| `403` | Origin not allowed, CSRF token missing or wrong, or `state_ref` rejected | `GET` the prompt again for a fresh `csrf_token` and `state_ref`, then resubmit once. If it persists, check [CORS and cookies](#cors-and-cookies) and the `Referrer-Policy` note below |
| `404` | The interaction cookie is missing or does not match the `uid`, the interaction expired, or the stored interaction state cannot be decoded | Restart authorization. The OP answers the same for "unknown uid" and "not yours" |
| `409` | The interaction changed since the prompt you hold, for example the user acted in another tab | `GET` the prompt again |
| `410` | The interaction already completed | Restart from the application |

### Cancel

`DELETE` takes the same `X-CSRF-Token` header and credentials as `POST`, with no body. A request without the header is refused with `403`.

```js
await fetch(stateURL, {
  method: "DELETE",
  headers: { "X-CSRF-Token": prompt.csrf_token ?? "", Accept: "application/json" },
  credentials: "same-origin",
});
```

The answer is a terminal envelope carrying `access_denied` for the client when the request has a `redirect_uri`, and `204` when it has none.

### Referrer-Policy and form posts

`fetch()` in the default `cors` mode sends the real `Origin`, so the snippets above are unaffected by a `Referrer-Policy`. A plain HTML form post from a page served under `Referrer-Policy: no-referrer` is different: the browser sends `Origin: null`, and the state route answers `403`. The same applies to the logout confirmation form. The OP logs one `WARN` per provider when it sees that combination. See [Compose with your own middleware](/getting-started/mount#compose-with-your-own-middleware).

## Error rendering

How the OP reports a failure before it can trust a redirect target (an unregistered `client_id`, a malformed request) depends on the driver. The JSON driver always answers with the RFC 6749 §5.2 envelope, `{"error": "...", "error_description": "...", "state": "..."}`. The HTML driver does too, unless the request prefers `Accept: text/html`; then it answers with a page that exposes the same fields as `data-*` attributes on one element:

```html
<div id="op-error"
     data-code="invalid_request_uri"
     data-description="request_uri has expired"
     data-state="abc">
  <h1>Authorization error</h1>
  ...
</div>
```

The page contains no script, style, or image, and every value is HTML-escaped, including the attacker-controlled `state`. It is served under the HTML driver's default policy, `default-src 'none'; style-src 'none'; frame-ancestors 'none'; base-uri 'none'`.

## CORS and cookies

When the SPA shell is served from the OP's origin, as in the snippets above, no CORS setup is needed and `credentials: "same-origin"` is correct.

When the SPA lives on another origin, add that origin with `op.WithCORSOrigins`. The ceremony (state route, `/end_session` confirmation) accepts only the issuer origin and origins you pass to `op.WithCORSOrigins`; a client's `redirect_uri` origin does not count for it. The origin must also be same-site with the issuer. A genuinely cross-site origin may pass the preflight, but the browser withholds the `__Host-` ceremony cookies (`__Host-oidc_interaction` is `SameSite=Lax`; `__Host-oidc_csrf` and `__Host-oidc_logout_csrf` are `SameSite=Strict`), and the state route answers `404`. Put the login UI on an issuer-sibling host such as `login.example.com` beside `op.example.com`, call the OP by its absolute URL, and use `credentials: "include"`. [CORS for SPA](/use-cases/cors-spa) covers the API side.

## Custom consent UI without a full SPA

To change only the consent wording, overlay keys with `op.WithLocaleBundle`; the bundled HTML driver picks them up and you keep its CSP and CSRF handling. To own the consent markup while the OP keeps the transport, pass `op.HTMLUI{Consent: ...}` to `op.WithUI`; it is an alternative to `op.SPAUI`, since one mode is active at a time. See [Custom consent UI](/use-cases/custom-consent-ui) and [i18n / locale negotiation](/use-cases/i18n).
