---
title: Sign in through an upstream provider
description: Send users to Google, a corporate identity provider or an existing login system with op.StepRedirect, and continue the login when they return.
pageClass: pg-use-cases-upstream-login
---

# Sign in through an upstream provider

`op.StepRedirect` is a login step that sends the browser to another site and completes when the browser comes back. Use it to offer "Sign in with Google", to delegate to a corporate identity provider, or to keep an existing login system in front of the OP.

The work is divided in two. The OP keeps the browser round trip safe: the `state`, the PKCE verifier, the binding to the same browser, one use per callback. You implement `op.Redirector`, which knows the upstream protocol: the authorization URL, the token exchange, the ID Token checks, and which of your accounts the upstream identity belongs to.

Runnable example: [`39-upstream-oidc`](https://github.com/libraz/go-oidc-provider/tree/main/examples/39-upstream-oidc).

## The round trip

1. The login reaches the step. The OP creates a `state` and a PKCE challenge and calls `AuthorizeURL`.
2. The OP checks the URL you return and redirects the browser to it.
3. The user signs in upstream. The browser comes back to the OP callback with a `code`.
4. The OP checks the browser cookie, the `state` and the expiry, and marks the callback as used. Then it calls `Callback`, at most once per `state`.
5. You exchange the code and return the subject. The login goes on with the next step, for example a TOTP rule.

The browser has 10 minutes to come back.

## Configure the step

```go
op.WithLoginFlow(op.LoginFlow{Primary: op.StepOneOf{Steps: []op.Step{
  op.PrimaryPassword{Store: passwords},
  op.StepRedirect{
    Redirector:   up,
    KindLabel:    "example.google",
    AllowedHosts: []string{"accounts.google.com"},
  },
}}})
```

- `KindLabel` names the step. It has to contain a dot, consists of `A-Z a-z 0-9 . _ -`, and is at most 64 characters long.
- `AllowedHosts` lists the hosts, with a port if it is not the default, that the authorization URL may name. The match is exact. An empty list makes `op.New` fail.
- `CountFailures` puts the step under the [login lockout](/use-cases/mfa-step-up). It has to stay false at `Primary`, where no user is known yet.

The step can be the `Primary`, one choice of an `op.StepOneOf`, or a step in a rule. It cannot be used in `LoginFlow.Registration`.

## Register the callback URL

The OP mounts one callback per step:

```
<issuer><mount prefix>/callback/<KindLabel>
```

With the issuer `https://login.example.com` and the default prefix, the step above has `https://login.example.com/oidc/callback/example.google`. Register that URL as the redirect URI at the upstream provider. The OP also passes it as `RedirectInput.CallbackURL`. The path `/callback` is `Endpoints.Callback`, and it exists only when a `StepRedirect` is configured.

## Implement the Redirector

```go
type upstream struct {
  oauth *oauth2.Config // client at the provider; RedirectURL is the OP callback URL
}

func (*upstream) Type() op.FactorType { return "example.google" }
func (*upstream) AAL() op.AAL         { return op.AAL1 }
func (*upstream) AMR() string         { return "" }

func (u *upstream) AuthorizeURL(_ context.Context, in op.RedirectInput) (op.RedirectTarget, error) {
  nonce := rand.Text() // crypto/rand
  opts := []oauth2.AuthCodeOption{
    oauth2.SetAuthURLParam("code_challenge", in.CodeChallenge),
    oauth2.SetAuthURLParam("code_challenge_method", "S256"),
    oauth2.SetAuthURLParam("nonce", nonce),
  }
  if in.ReauthRequired {
    opts = append(opts, oauth2.SetAuthURLParam("prompt", "login"))
  }
  return op.RedirectTarget{
    URL:     u.oauth.AuthCodeURL(in.State, opts...),
    Scratch: []byte(nonce), // kept on the server, handed back to Callback
  }, nil
}

func (u *upstream) Callback(ctx context.Context, in op.CallbackInput) (interaction.Result, error) {
  if e := in.Query.Get("error"); e == "access_denied" {
    return interaction.Result{}, op.ErrFactorDenied
  } else if e != "" {
    return interaction.Result{}, fmt.Errorf("upstream returned %q: %w", e, op.ErrFactorAbort)
  }
  tok, err := u.oauth.Exchange(ctx, in.Query.Get("code"), oauth2.VerifierOption(in.CodeVerifier))
  if err != nil {
    return interaction.Result{}, fmt.Errorf("code exchange: %w", op.ErrFactorAbort)
  }
  // Checks signature, iss, aud, exp and the nonce.
  id, err := u.verifyIDToken(ctx, tok, string(in.Scratch))
  if err != nil {
    return interaction.Result{}, fmt.Errorf("id_token: %w", op.ErrFactorAbort)
  }
  // Your own lookup by (iss, sub). It creates the account on the first sign-in.
  subject, err := u.accountFor(ctx, id.Issuer, id.Subject)
  if err != nil {
    return interaction.Result{}, err
  }
  return interaction.Result{Subject: subject, AuthTime: id.AuthTime}, nil
}
```

### What the authorization URL must have

The OP refuses the URL, and the login ends with a server error, unless it

- is an absolute `https` URL of at most 8192 bytes, without user info or a fragment
- names a host in `AllowedHosts` that is not the OP's own host
- has the OP's `state` once, its `code_challenge` once, and `code_challenge_method=S256` once

An upstream that takes these values out of the URL, through PAR or a signed request object, is not supported. The upstream has to answer in the query (`response_mode=query`).

### What Callback has to check

- **The issuer.** When the response has an `iss` (RFC 9207), compare it. With more than one upstream, refuse a response without it, or the code of one provider can be sent to the token endpoint of another.
- **The ID Token.** Signature, `iss`, `aud`, `exp` and the `nonce` you put in `Scratch`.
- **The account.** Key it on the upstream `iss` and `sub`. Do not link accounts by email address: whoever controls that address at the upstream would take over the account.

### What Callback returns

| Return value | Result |
|---|---|
| a `Result` with `Subject` and `AuthTime` | the step is complete |
| `op.ErrFactorDenied` | the relying party receives `access_denied` |
| an error that wraps `op.ErrFactorAbort` | the login ends with a 400 page |
| an error that wraps `op.ErrFactorRetry` | counts one failure when `CountFailures` is set, then ends like `ErrFactorAbort` |
| any other error | a 500 page and [`endpoint.server_error`](/reference/audit-events) |

`AuthTime` is the time the user authenticated upstream. A zero value, or one more than 60 seconds in the future, is refused.

The subject has to exist in your user store when the login ends. One the store does not know is refused with 400 and gets no session, so create the account inside `Callback`.

## A fresh login

`RedirectInput.ReauthRequired` is true when the relying party asked for a new authentication, with `prompt=login` or a `max_age` the session does not meet. Pass it on as `prompt=login` or `max_age=0`. The OP then also refuses an `AuthTime` older than the redirect, with a tolerance of 60 seconds.

On an ordinary login it is false, and the upstream may answer from its own session without asking the user.

## With your own login UI

The built-in HTML pages need nothing. An `op.SPAUI` front end receives `{"type":"redirect","location":"<url>"}` from the state route and sends the browser there with `window.location.href`. The browser returns to `LoginMount/{uid}`, where a new GET on the state route goes on with the login. Nothing kept in page memory survives the trip.

## Operating it

- The callback URL has the upstream `code` in its query. Keep the query out of your access logs.
- A callback the OP refuses before it reaches your code is answered with 400 and recorded as [`interaction.callback_rejected`](/reference/audit-events) with a `reason`. `no_pending` is also what a user produces who reopens an old tab. `state_mismatch` and `missing_binding` in numbers can be an attack.
- An `AuthorizeURL` that fails or returns a refused URL raises `login.step_begin_failed`.
- The text of a `Callback` error is in the [operational log](/reference/log-lines). Do not put tokens in it.

## See also

- [Custom authenticator](/use-cases/custom-authenticator): a factor that stays on the login page
- [MFA / step-up](/use-cases/mfa-step-up): composing steps and rules
- [Bring your own user store](/use-cases/byo-userstore)
