---
title: Audit event catalog
description: The audit catalog, distinguishing signals emitted by the OP from reserved vocabulary and documenting each event's extras.
outline: 2
pageClass: pg-reference-audit-events
---

# Audit event catalog

The OP emits structured audit events from a closed catalog defined in the `op/audit` package. The catalog is a vocabulary, not a promise that every constant fires: this page marks the signals emitted by the OP and the names reserved for a future implementation or the embedder's account/device plane. Each identifier has shape `<area>.<verb>` (or `<area>.<verb>.<qualifier>`) so SOC dashboards can pre-aggregate by area without parsing free-form messages.

<figure class="fig">
  <div class="fig-head">One closed catalog, three destinations</div>
  <svg class="fig-svg" role="img" aria-labelledby="audit-flow-title" viewBox="0 0 960 368" xmlns="http://www.w3.org/2000/svg">
    <title id="audit-flow-title">Every code path in the OP emits from one closed catalog of audit events. Each emission carries its context in extras and reaches structured logs, whatever SOC pipeline consumes them, and the Prometheus counters.</title>
    <text class="fg-lbl" x="32" y="40">emitted from</text>
    <text class="fg-lbl" x="680" y="40">lands in</text>
    <!-- emitters -->
    <rect class="fg-box" x="32" y="64" width="256" height="72" rx="8"/>
    <text class="fg-t2" x="48" y="92">login / MFA</text>
    <text class="fg-xs" x="48" y="116">factor outcomes, step-ups</text>
    <rect class="fg-box" x="32" y="168" width="256" height="72" rx="8"/>
    <text class="fg-t2" x="48" y="196">token / grant</text>
    <text class="fg-xs" x="48" y="220">issue, rotate, revoke</text>
    <rect class="fg-box" x="32" y="272" width="256" height="72" rx="8"/>
    <text class="fg-t2" x="48" y="300">DCR / device</text>
    <text class="fg-xs" x="48" y="324">registration, approvals</text>
    <path class="fg-leader" d="M288,100 H320 M288,204 H320 M288,308 H320 M320,100 V308"/>
    <path class="fg-edge fg-edge--accent" d="M320,204 H360" marker-end="url(#fg-ac)"/>
    <!-- catalog -->
    <rect class="fg-box fg-box--accent" x="360" y="156" width="256" height="96" rx="8"/>
    <text class="fg-t2 fg-accent" x="376" y="184">Audit event</text>
    <text class="fg-mxs" x="376" y="208">audit.* — closed set</text>
    <text class="fg-xs" x="376" y="232">context rides in extras</text>
    <path class="fg-leader" d="M616,204 H648 M648,100 V308"/>
    <path class="fg-edge fg-edge--thin" d="M648,100 H680" marker-end="url(#fg-a)"/>
    <path class="fg-edge fg-edge--thin" d="M648,204 H680" marker-end="url(#fg-a)"/>
    <path class="fg-edge fg-edge--thin" d="M648,308 H680" marker-end="url(#fg-a)"/>
    <!-- destinations -->
    <rect class="fg-box" x="680" y="64" width="248" height="72" rx="8"/>
    <text class="fg-t2" x="696" y="92">slog, as JSON</text>
    <text class="fg-xs" x="696" y="116">one object per event</text>
    <rect class="fg-box" x="680" y="168" width="248" height="72" rx="8"/>
    <text class="fg-t2" x="696" y="196">SOC / SIEM</text>
    <text class="fg-xs" x="696" y="220">queryable by event name</text>
    <rect class="fg-box" x="680" y="272" width="248" height="72" rx="8"/>
    <text class="fg-t2" x="696" y="300">Prometheus</text>
    <text class="fg-xs" x="696" y="324">counters by outcome</text>
  </svg>
  <figcaption class="fig-note">The catalog being closed is what makes the right-hand column possible. An alert can key on an event name because the set of names is fixed and versioned, not assembled from a format string at the call site.</figcaption>
</figure>

## Subscribing

```go
op.New(
    /* required options */
    op.WithAuditLogger(slog.New(myJSONHandler)),
)
```

`op.WithAuditLogger` takes a `*slog.Logger`. Each event is recorded as a structured log entry. The `event` attribute contains the event identifier (e.g. `"token.issued"`), and `msg` is the short human-readable message. The canonical fields are optional top-level attributes: `actor_id`, `client_id`, `session_id`, `request_id`, `ip`, `user_agent`, and `tag` are omitted when unset. A non-empty `extras` group carries category-specific fields. Emission is synchronous on the caller's goroutine: the handler must not block on slow I/O or an unbounded queue, and it must be safe for concurrent calls.

If `WithAuditLogger` is not supplied, audit events fall through to the logger configured by `WithLogger`. If neither logger is supplied, audit emission is discarded.

::: tip Prometheus mirror
A curated subset of these events is mirrored onto Prometheus counters when [`WithPrometheus`](/use-cases/prometheus) is configured. A single emission updates both the slog stream and the matching counter — there is no separate metrics emit step.
:::

## Enumerating the catalog in code

The event constants and the OP's own registry of audit events are public, in the `github.com/libraz/go-oidc-provider/op/audit` package (`audit.LoginSuccess`, `audit.TokenIssued`, and so on; the string values are the event names below). `audit.Catalog()` returns a copy of every event as `[]audit.EventDefinition`:

```go
import "github.com/libraz/go-oidc-provider/op/audit"

for _, def := range audit.Catalog() {
    // def.Event       — the audit event identifier, e.g. "token.issued"
    // def.MetricName  — the Prometheus counter it feeds; empty for audit-only events
    // def.MetricLabel — the bounded label value for category counters; often empty
}
```

Read it when you need the event set as data rather than as prose — provisioning SIEM rules, asserting in a test that a dashboard covers every event, or checking which events have a metric projection. Because the same registry drives both the in-tree emitters and the Prometheus bridge, event discovery and metric routing cannot drift apart.

## Common attributes

Each emitted event carries `audit` and `event`. Canonical fields are optional and omitted when unset; `extras` is omitted when empty. With `slog.JSONHandler`, the record timestamp, level, and message also appear:

| Attribute | Type | Notes |
|---|---|---|
| `audit` | string | always `"true"` |
| `event` | string | event identifier, such as `"token.issued"` |
| `actor_id` | string | subject identifier for a user-initiated event, or `client_id` for a client-initiated event; omitted when unset |
| `client_id` | string | OAuth `client_id`; omitted when unset |
| `session_id` | string | OP session identifier when applicable; omitted when unset |
| `request_id` | string | request correlation identifier; omitted when unset |
| `ip` | string | client IP observed at the OP edge; omitted when unset |
| `user_agent` | string | observed `User-Agent` value; omitted when unset |
| `tag` | string | operator-supplied DCR tag; omitted when unset |
| `extras` | group | category-specific fields (see each section); omitted when empty |
| `time` | timestamp | `slog.Record.Time`, from `WithClock` or the system clock |
| `level` | string | `slog.Record.Level`, such as `INFO`, `WARN`, or `ERROR` |
| `msg` | string | `slog.Record.Message`, the short human-readable message |

## Event catalog

The catalog is regrouped by feature area. Each group opens with a short note on what the events mean for SOC and operations, followed by a table of `event constant` (the Go identifier in the `op/audit` package), `when it fires` or why it is reserved, `severity hint` (a starting point for routing — `info` for routine activity, `warn` for suspicious / failure conditions, `alert` for replay or store-fault signals), and the page that documents the surrounding behaviour. Rows explicitly labelled **Reserved** are not emitted by the OP; an absent reserved event is not evidence that the underlying action did not occur.

### Provider lifecycle

`startup.profile` is the audit-stream anchor for an OP instance. It fires once after `op.New` has validated the configuration and before the provider is returned. Its extras cover two groups:

- **Declared** — `profiles`, `features`, `grants`. `profiles` holds lowercase identifiers in declaration order: `oauth21`, `oidc-core`, `fapi2-baseline`, `fapi2-message-signing`, `fapi-ciba`. Without `op.WithProfile` it is `["oauth21"]`. `features` can also hold `shared_signals` and `client_id_metadata_document`.
- **Resolved policy** — `signing_alg` (`ES256` or `RS256`), PKCE, PAR, nonce and state-or-nonce, sender-constraint, client-authentication, token-TTL, token-format, refresh grace and rotation, DPoP nonce, JAR, signed backchannel request, JARM, signed introspection, `access_token_revocation`, `https_redirect_required`, and the two `insecure_*_for_dev` flags.

| Event constant | When it fires | Severity hint | Linked doc |
|---|---|---|---|
| `audit.StartupProfile` | a validated provider starts | info | [Options reference](/reference/options) |

### Account management

**Reserved.** These names cover out-of-band admin paths the OP does not host directly — provisioning, recovery, federation linking. The embedder may emit them through its audit sink; the OP itself does not.

| Event constant | When it fires | Severity hint | Linked doc |
|---|---|---|---|
| `audit.AccountCreated` | **Reserved** — user account provisioned by the embedder | info | — |
| `audit.AccountDeleted` | **Reserved** — user account removed by the embedder | info | — |
| `audit.AccountEmailAdded` | **Reserved** — email address added to an account | info | — |
| `audit.AccountEmailVerified` | **Reserved** — email ownership proven | info | — |
| `audit.AccountEmailRemoved` | **Reserved** — email address removed | info | — |
| `audit.AccountEmailSetPrimary` | **Reserved** — primary email changed | info | — |
| `audit.AccountPasskeyRegistered` | **Reserved** — WebAuthn credential added | info | — |
| `audit.AccountPasskeyRemoved` | **Reserved** — WebAuthn credential removed | info | — |
| `audit.AccountTOTPEnabled` | **Reserved** — TOTP enrollment completed | info | — |
| `audit.AccountTOTPDisabled` | **Reserved** — TOTP removed | info | — |
| `audit.AccountPasswordChanged` | **Reserved** — password reset or changed | info | — |
| `audit.AccountRecoveryRegenerated` | **Reserved** — recovery batch reissued | info | — |
| `audit.RecoverySupportEscalation` | **Reserved** — manual recovery or support override invoked | warn | — |
| `audit.AccountFederationLinked` | **Reserved** — external IdP credential linked | info | — |
| `audit.AccountFederationUnlinked` | **Reserved** — external IdP credential unlinked | info | — |

### Login, MFA, step-up

`login.*` and `mfa.*` are emitted by the authenticator chain after a factor resolves. The first factor of a chain is reported as `login.*`; every later factor is `mfa.*`. That includes a step-up on a reused session, where the session's earlier methods already count as completed. `login.failed` and `mfa.failed` are the routine probing signals; sustained increases on either are the canonical credential-stuffing tell. Under `WithAuthnLockoutStore`, the failed guess that engages the lockout is reported as one of these failure events too, followed by `lockout.engaged`. `audit.MFARequired`, `audit.StepUpRequired`, and `audit.StepUpSuccess` are **Reserved**: the OP does not emit them. Step-up is decided by the resource server and an ordinary authorization request reaches the OP.

| Event constant | When it fires | Severity hint | Linked doc |
|---|---|---|---|
| `audit.LoginSuccess` | primary credential verified, subject bound | info | [Use case: MFA / step-up](/use-cases/mfa-step-up) |
| `audit.LoginFailed` | primary credential rejected | warn | [Use case: MFA / step-up](/use-cases/mfa-step-up) |
| `audit.LockoutStalled` | cross-factor lockout CAS contention abandoned a failed attempt without counting it, so the subject's failure budget did not advance | alert | [Use case: MFA / step-up](/use-cases/mfa-step-up) |
| `audit.LockoutEngaged` | a failed attempt newly engaged the cross-factor brute-force lock (password, TOTP, email OTP or recovery code); fires once, with the subject as `ActorID`, and not again for attempts made while the lock runs. A locked password attempt is answered exactly like a wrong password, so this event is the operator's signal that the user cannot log in | warn | [Use case: MFA / step-up](/use-cases/mfa-step-up) |
| `audit.StepBeginFailed` (`login.step_begin_failed`) | a login-flow step could not begin, so a factor that refuses before prompting still leaves a record. `extras` carry `step_kind` and `reason` (`not_enrolled`, `aborted`, `locked`, `not_enrolled_skipped`, `error`); `actor_id` is the subject when one is bound; a request the client cancelled is not recorded | warn; info for `not_enrolled_skipped` (a one-of step passed over because the subject has none of its factors) | [Use case: MFA / step-up](/use-cases/mfa-step-up) |
| `audit.MFARequired` | **Reserved** — catalog vocabulary; the OP does not emit a separate requirement event | info | [Use case: MFA / step-up](/use-cases/mfa-step-up) |
| `audit.MFASuccess` | second factor accepted | info | [Use case: MFA / step-up](/use-cases/mfa-step-up) |
| `audit.MFAFailed` | second factor rejected | warn | [Use case: MFA / step-up](/use-cases/mfa-step-up) |
| `audit.StepUpRequired` | **Reserved** — resource-server decision; the OP does not emit it | info | [Use case: MFA / step-up](/use-cases/mfa-step-up) |
| `audit.StepUpSuccess` | **Reserved** — resource-server outcome; the OP does not emit it | info | [Use case: MFA / step-up](/use-cases/mfa-step-up) |

::: details extras
- `factor` — `password`, `passkey`, `totp`, `email_otp`, `captcha`, `recovery_code`, or a user-defined Step kind

`aal`, `acr` and `amr_values` are not carried by these events.
:::

### Consent

`audit.ConsentGranted` and `audit.ConsentGrantedFirstParty` are emitted by the consent prompt and first-party fast-path. The two `*Dropped` events say that a grant reached a size limit and lost its oldest entries. The other consent constants are **Reserved**: incremental consent is recorded as ordinary `consent.granted`, reuse of an existing grant has no audit event, and grant withdrawal uses Grant Management's `grant_management.revoked`.

| Event constant | When it fires | Severity hint | Linked doc |
|---|---|---|---|
| `audit.ConsentGranted` | user clicked consent in the prompt | info | [Concepts: consent](/concepts/consent) |
| `audit.ConsentGrantedFirstParty` | first-party auto-consent applied (no prompt) | info | [Use case: first-party consent](/use-cases/first-party) |
| `audit.ConsentDetailsDropped` (`consent.details_dropped`) | a grant passed 256 KiB of `authorization_details` and lost its oldest elements; extras carry `grant_id` and `dropped` | warn | [Concepts: consent](/concepts/consent) |
| `audit.ConsentClaimsDropped` (`consent.claims_dropped`) | the approved claim names of a grant passed 16 KiB and it lost its oldest ones; extras carry `grant_id` and `dropped` | warn | [Concepts: consent](/concepts/consent) |
| `audit.ConsentGrantedDelta` | **Reserved** — incremental request is emitted as ordinary `audit.ConsentGranted` | info | [Concepts: consent](/concepts/consent) |
| `audit.ConsentSkippedExisting` | **Reserved** — reuse of a stored consent is not emitted | info | [Concepts: consent](/concepts/consent) |
| `audit.ConsentRevoked` | **Reserved** — Grant Management withdrawal emits `audit.GrantManagementRevoked` | info | [Concepts: consent](/concepts/consent) |

::: details extras
- `grant_id` — the grant the consent was recorded under
- `scope` — the scopes the code was minted with
- `completion_id` — irreversible fingerprint of the authorization code the browser is about to carry to the RP
:::

### Code and token lifecycle

Fire from the authorize-code path and the token endpoint. The replay-detection events (`code.replay_detected`, `refresh.replay_detected`) and the substore-fault events (`token.revoke_failed`, `refresh.chain_revoke_failed`, `refresh.grant_revoke_failed`) are the high-signal alerts in this group; the rest is steady-state lifecycle telemetry.

| Event constant | When it fires | Severity hint | Linked doc |
|---|---|---|---|
| `audit.CodeIssued` | authorization code minted; exactly once for each issued code, including interactive and silent paths | info | [Concepts: authorization code + PKCE](/concepts/authorization-code-pkce) |
| `audit.CodeConsumed` | code redeemed at `/token` | info | [Concepts: authorization code + PKCE](/concepts/authorization-code-pkce) |
| `audit.CodeReplayDetected` | code presented twice — chain revoked | alert | [Concepts: authorization code + PKCE](/concepts/authorization-code-pkce) |
| `audit.TokenIssued` | a first refresh token is persisted for a grant (the event is not a counter for every access token) | info | [Concepts: tokens](/concepts/tokens) |
| `audit.TokenRefreshed` | refresh token rotated and the rotation is durable; a refresh that lost a concurrent presentation at commit, or rolled back, records nothing | info | [Concepts: refresh tokens](/concepts/refresh-tokens) |
| `audit.TokenRevoked` | `/revoke` revoked a token; also recorded at warn level when `/token` refuses a redemption because the grant's subject no longer exists and everything under it was revoked. When a store failed there, `token.revoke_failed` is raised alone | info | [Concepts: tokens](/concepts/tokens) |
| `audit.TokenRevokeFailed` | a revocation, or the lookup before it, failed. `/revoke` still answers 200 per RFC 7009 §2.2; `/token` raises it for a replayed code, for the grant or approval of a deleted user, and for tokens it had stored for a request it then refused or answered with a 500 | alert | [Concepts: tokens](/concepts/tokens) |
| `audit.TokenPairwiseSectorUnproven` (`token.pairwise_sector_unproven`) | a stored pairwise client that registration would refuse today got a token; once per client and process, with `sector` | warn | [Use case: pairwise subject](/use-cases/pairwise-subject) |
| `audit.RefreshReplayDetected` | refresh token presented past rotation grace — chain revoked | alert | [Concepts: refresh tokens](/concepts/refresh-tokens) |
| `audit.RefreshChainRevokeFailed` | cascade revoke from a replay observed a substore fault | alert | [Concepts: refresh tokens](/concepts/refresh-tokens) |
| `audit.RefreshGrantRevokeFailed` | grant-tombstone write failed during refresh-rotation cascade | alert | [Concepts: refresh tokens](/concepts/refresh-tokens) |
| `audit.RefreshPriorAccessTokenRevokeFailed` | refresh rotation could not revoke the prior access token; extras identify whether retry is possible | alert | [Concepts: refresh tokens](/concepts/refresh-tokens) |
| `audit.RefreshSubjectChanged` (`refresh.subject_changed`) | a refresh was refused because the client's current metadata yields another `sub`; the chain stays valid | warn | [Use case: pairwise subject](/use-cases/pairwise-subject) |

`code_id` and `completion_id` are irreversible fingerprints of the authorization-code identifier. They are correlation values, not raw authorization codes or internal identifiers. `code.issued` is emitted exactly once for each issued code.

::: details extras
- `refresh_origin` — the typed origin recorded on the refresh chain: `authorization_code`, `device_code`, `ciba`, or `custom_grant`; an unknown or missing origin is projected as `unknown` by the metrics bridge. This is the grant that actually minted the refresh chain, not an arbitrary request `grant_type` label.
- `grant_id` — on `token.issued`, `token.refreshed`, `token.revoked` and `code.*`: the grant the credential belongs to; on `token.revoke_failed` (token endpoint) and `refresh.grant_revoke_failed`: the grant whose teardown failed
- `scope` — on `code.issued` and `code.consumed`: the scope of the code
- `code_id` — on `code.*`: irreversible fingerprint of the authorization code
- `offline_access` — on `token.issued` and `token.refreshed`: bool; true on an `offline_access` chain
- `ttl_bucket` — on `token.issued` and `token.refreshed`: which refresh-token lifetime applied
- `surface` — on `token.revoked`: `jwt_access_token`, `opaque_access_token`, `refresh_chain`, or `refresh_grant` (the chain root could not be resolved, so `/revoke` fell back to revoking the grant's refresh tokens); `subject_deprovisioned` for a refused redemption, and `subject_deprovisioned_approval` on `token.revoke_failed` for a device code or CIBA request that could not be used up. On `token.revoke_failed`: which step observed the fault, for example `refresh_chain_walk`, `refresh_chain`, `refresh_grant`, `opaque_access_token_lookup`; the token endpoint prefixes the cascade name, as in `code_replay_jwt_access_tokens`
- `jti` — on `token.revoked` for a JWT access token
- `reason` — on `refresh.chain_revoke_failed`: one of four fixed words that name the step
- `err` — on `refresh.grant_revoke_failed`: `grant_unresolved`, when the grant to revoke was not found; there is no other value
- `failure_stage`, `retryable` — on an event for a revocation that failed in a store: which step failed, and whether trying again can help. A warn-level event has neither: it says that the grant or token chain to revoke was not resolved. If a store failure was the reason, an error-level `refresh.chain_revoke_failed` of the same request names it

No event carries the text of an error; that is in the `op.WithLogger` stream ([Operational log lines](/reference/log-lines)).
:::

### Client credentials

Fire from the `client_credentials` grant at `/token`, once the client is authenticated.

| Event constant | When it fires | Severity hint | Linked doc |
|---|---|---|---|
| `audit.ClientCredentialsGranted` (`client_credentials.granted`) | an access token was issued | info | [Use case: client_credentials](/use-cases/client-credentials) |
| `audit.ClientCredentialsRejected` (`client_credentials.rejected`) | the request was refused; `reason` names the check (`public_client`, `scope`, `resource`, `authorization_details`, `binding`, `issuance_fault`) | info | [Use case: client_credentials](/use-cases/client-credentials) |

### Sessions and logout

The session and logout rows below are emitted by the session manager, `/end_session`, and the detached Back-Channel Logout coordinator. `audit.LogoutRPInitiated` is **Reserved**: `/end_session` records the resulting session and delivery outcomes, not a separate marker that an RP asked.

| Event constant | When it fires | Severity hint | Linked doc |
|---|---|---|---|
| `audit.SessionCreated` | new browser session minted (post-login) | info | [Concepts: sessions and logout](/concepts/sessions-and-logout) |
| `audit.SessionDestroyed` | session deleted (logout, expiry, eviction) | info | [Concepts: sessions and logout](/concepts/sessions-and-logout) |
| `audit.SessionAlreadyAbsent` | logout targeted a session already absent or expired | info | [Concepts: sessions and logout](/concepts/sessions-and-logout) |
| `audit.SessionDestroyFailed` | session deletion hit a store failure; the request returns static 503 and preserves state | alert | [Concepts: sessions and logout](/concepts/sessions-and-logout) |
| `audit.LogoutClientLookupFailed` | client-registry lookup failed with a store error while resolving an RP-initiated logout; the wire response remains generic | alert | [Concepts: sessions and logout](/concepts/sessions-and-logout) |
| `audit.LogoutRPInitiated` | **Reserved** — no separate RP-initiated marker is emitted | info | [Concepts: sessions and logout](/concepts/sessions-and-logout) |
| `audit.LogoutTokenRevokeFailed` | logout-token or logout cascade revocation hit a store failure | alert | [Concepts: sessions and logout](/concepts/sessions-and-logout) |
| `audit.LogoutBackChannelDelivered` | Back-Channel logout token delivered to RP | info | [Use case: Back-Channel Logout](/use-cases/back-channel-logout) |
| `audit.LogoutBackChannelFailed` | Back-Channel delivery failed (HTTP error / timeout / verification) | warn | [Use case: Back-Channel Logout](/use-cases/back-channel-logout) |
| `audit.LogoutBackChannelResolveFailed` | grant-based target resolution failed | alert | [Use case: Back-Channel Logout](/use-cases/back-channel-logout) |
| `audit.LogoutBackChannelOverflow` | bounded target resolution overflowed | warn | [Use case: Back-Channel Logout](/use-cases/back-channel-logout) |
| `audit.BCLNoSessionsForSubject` | a session-bearing `/end_session` notice resolved zero grant-derived RP targets (no RPs to notify) | info | [Use case: Back-Channel Logout](/use-cases/back-channel-logout) |

The events for a store that failed (`session.destroy_failed`, `logout.token_revoke_failed`, `logout.back_channel.failed`, `logout.back_channel.resolve_failed` and `logout.client_lookup_failed`) carry `failure_stage` and `retryable`, not the text of the error.

::: details `bcl.no_sessions_for_subject` rationale
This event is emitted only when `Notice.SessionID` is present and grant-based audience resolution returns zero RP targets; it does not mean that the coordinator walked `SessionStore` or that a session was evicted. If `SessionStore` loses the row before `/end_session` can snapshot it, the handler does not start detached fan-out and this event is not emitted. INFO-level by design: zero grant-derived targets can be an ordinary no-op, so SOC tooling should alert on elevated rates rather than per-event. The event includes the configured `WithSessionDurabilityPosture` as context for trigger/snapshot loss versus a no-target outcome.
:::

### Defensive signals

The OP emits the PKCE, redirect-mismatch, CORS, DPoP (when the opt-in loose verifier is used), and retired-key signals below. Rate-limit names are **Reserved for the embedder**. The legacy-algorithm name is **Reserved catalog vocabulary**: the OP rejects those requests but does not emit the audit event.

| Event constant | When it fires | Severity hint | Linked doc |
|---|---|---|---|
| `audit.RateLimitExceeded` | request rejected by rate limiter — **embedder-emitted** vocabulary; the library does not implement a generic per-IP / per-endpoint HTTP throttle | warn | — |
| `audit.RateLimitBypassed` | rate-limit bypass token consumed (operator override) — **embedder-emitted** vocabulary; same scoping as `audit.RateLimitExceeded` | warn | — |
| `audit.PKCEViolation` | a `code_verifier` failed at `/token`; extras carry `endpoint` and `reason` (`verifier_mismatch`, `verifier_format`, `challenge_method_unsupported`), never the verifier | warn | [Concepts: authorization code + PKCE](/concepts/authorization-code-pkce) |
| `audit.RedirectURIMismatch` | `/authorize`, `/par` or `/end_session` received a redirect URI the OP does not use, or `/token` one that differs from the authorization request; extras carry `endpoint`, the presented `redirect_uri` and, except at `/token`, `registered`. The `/token` answer stays a generic `invalid_grant`, so this event is where the cause shows | warn | [Concepts: redirect URI](/concepts/redirect-uri) |
| `audit.AlgLegacyUsed` | **Reserved** — no OP path emits a legacy-algorithm telemetry event | warn | [Concepts: JOSE basics](/concepts/jose-basics) |
| `audit.CORSPreflightAllowed` | a CORS preflight matched the strict allow-list | info | [Use case: CORS for SPA](/use-cases/cors-spa) |
| `audit.CORSOriginRejected` (`cors.origin_rejected`) | a CORS preflight came from an origin outside the allow-list and got 403; extras carry `origin`. An actual request from such an origin raises nothing | warn | [Use case: CORS for SPA](/use-cases/cors-spa) |
| `audit.DPoPLooseMethodCaseAdmitted` | **Conditional** — emitted only by a verifier configured with the loose method-case bridge; the standard `op.New` path is strict | info | [Concepts: DPoP](/concepts/dpop) |
| `audit.KeyRetiredKidPresented` | request presented a kid past the JWKS grace window — verifier rejected | warn | [Operations: key rotation](/operations/key-rotation) |

### Interaction

The OP emits a render-failure signal only when the interaction driver fails before committing a response. If the driver has already committed the response, the OP cannot replace it and emits no duplicate event.

| Event constant | When it fires | Severity hint | Linked doc |
|---|---|---|---|
| `audit.InteractionRenderFailed` | the interaction driver's render failed before response commitment; the OP serves a generic `server_error` page | alert | [Use case: SPA custom interaction](/use-cases/spa-custom-interaction) |
| `audit.InteractionCallbackRejected` (`interaction.callback_rejected`) | the callback of an `op.StepRedirect` was refused before it reached the `Redirector`; `reason` is `malformed`, `missing_binding`, `no_pending`, `kind_mismatch`, `state_mismatch` or `expired`. No query value is recorded | warn | [Use case: upstream sign-in](/use-cases/upstream-login) |

### Internal failures

`endpoint.server_error` says that a fault inside the OP, such as a store that did not answer or a signer that refused, changed the outcome of a request. It is raised once per request, also beside a more specific event and also when the answer looks normal (an inactive introspection, a 200 revocation). Alert on every one. It has no Prometheus counter.

| Event constant | When it fires | Severity hint | Linked doc |
|---|---|---|---|
| `audit.EndpointServerError` (`endpoint.server_error`) | a fault inside the OP changed the outcome of a request; extras carry `endpoint`, `failure_stage` (the step that failed) and `retryable` (whether the client can send the request again) | alert | [Operations: observability](/operations/observability) |

### Introspection

Fire from `/introspect` when client authentication rejects or a store lookup fails while a token is checked: the token, its grant, its revocation record or, for a refresh token, its user. A clean inactive miss emits no error event. For a non-`NotFound` lookup fault, the audit event surfaces the outage while the RFC 7662 wire response remains HTTP 200 with `{"active":false}`; client-authentication failures retain the canonical error response.

| Event constant | When it fires | Severity hint | Linked doc |
|---|---|---|---|
| `audit.IntrospectionError` | `/introspect` rejected inbound client credentials or a store failed while a token was checked (`reason` `store_unavailable`, with `failure_stage` and `retryable`) | warn / alert | [Operations: observability](/operations/observability) |

### Client authentication

Fire from `/token`, `/par`, `/device_authorization`, and `/bc-authorize` whenever client authentication rejects. The wire response stays at the canonical `invalid_client`; this event exposes the attempted `client_id` and a short reason code so SOC tooling can spot probing. `/introspect` uses `audit.IntrospectionError` instead, and `/revoke` does not emit this event.

| Event constant | When it fires | Severity hint | Linked doc |
|---|---|---|---|
| `audit.ClientAuthnFailure` | `/token`, `/par`, `/device_authorization`, or `/bc-authorize` rejected the client (wrong secret, expired assertion, alg mismatch, missing `private_key_jwt`) | warn | [Concepts: client types](/concepts/client-types) |
| `audit.ClientAuthnPreviousSecret` (`client_authn.previous_secret`) | a client authenticated with `client_secret_basic` or `client_secret_post` using its previous secret inside the rotation window; `extras["method"]` names the method and the secret is never attached. Use it to find clients that still have to switch before the window closes | warn | [Concepts: client types](/concepts/client-types) |

### Client ID Metadata Documents

**Experimental**, like `op.WithClientIDMetadataDocuments`. These events fire when the OP resolves a URL-form `client_id` (see [MCP authorization server](/use-cases/mcp-authorization-server)).

| Event constant | When it fires | Severity hint | Linked doc |
|---|---|---|---|
| `audit.CIMDFetched` (`cimd.fetched`) | a client ID metadata document was fetched and validated | info | [Use case: MCP authorization server](/use-cases/mcp-authorization-server) |
| `audit.CIMDFetchFailed` (`cimd.fetch_failed`) | fetching or validating a document failed; `extras["reason"]` is one of `status`, `network`, `too_large`, `content_type`, `json`, `validation`, and `extras["error_code"]` carries the validation error code for `validation` | warn | [Use case: MCP authorization server](/use-cases/mcp-authorization-server) |
| `audit.CIMDClientDenied` (`cimd.client_denied`) | the `ClientIDMetadataDocuments.Allow` hook refused a `client_id` URL | warn | [Use case: MCP authorization server](/use-cases/mcp-authorization-server) |

### Dynamic Client Registration

Fire from `/register` and `/register/{client_id}`. RAT and IAT failure events are the canonical probing signal under DCR.

| Event constant | When it fires | Severity hint | Linked doc |
|---|---|---|---|
| `audit.DCRIATConsumed` | an Initial Access Token with no use left was presented; info instead of warn when a concurrent registration took the last use | warn / info | [Use case: Dynamic Client Registration](/use-cases/dynamic-registration) |
| `audit.DCRIATExpired` | IAT presented past TTL | info | [Use case: Dynamic Client Registration](/use-cases/dynamic-registration) |
| `audit.DCRIATInvalid` | unknown IAT presented | info | [Use case: Dynamic Client Registration](/use-cases/dynamic-registration) |
| `audit.DCROpenRegistrationUsed` | open (no-IAT) registration accepted | info | [Use case: Dynamic Client Registration](/use-cases/dynamic-registration) |
| `audit.DCRClientRegistered` | new client created | info | [Use case: Dynamic Client Registration](/use-cases/dynamic-registration) |
| `audit.DCRClientMetadataRead` | RAT-bearing GET against `/register/{client_id}` | info | [Use case: Dynamic Client Registration](/use-cases/dynamic-registration) |
| `audit.DCRClientMetadataUpdated` | RAT-bearing PUT against `/register/{client_id}` | info | [Use case: Dynamic Client Registration](/use-cases/dynamic-registration) |
| `audit.DCRClientDeleted` | RAT-bearing DELETE against `/register/{client_id}` | info | [Use case: Dynamic Client Registration](/use-cases/dynamic-registration) |
| `audit.DCRRATInvalid` | Registration Access Token rejected; `reason` is `client_not_found`, `non_dynamic_client`, `rat_missing` or `hash_mismatch`, and the response is the same for all four | warn | [Use case: Dynamic Client Registration](/use-cases/dynamic-registration) |
| `audit.DCRMetadataValidation` | metadata payload failed policy | warn | [Use case: Dynamic Client Registration](/use-cases/dynamic-registration) |
| `audit.DCRCascadeRefreshRevokeFailed` | client deletion could not revoke that client's refresh-token rows | alert | [Use case: Dynamic Client Registration](/use-cases/dynamic-registration) |
| `audit.DCRCascadeGrantRevokeFailed` | client deletion could not revoke that client's grants | alert | [Use case: Dynamic Client Registration](/use-cases/dynamic-registration) |
| `audit.DCRCascadeAccessTokenRevokeFailed` | client deletion could not revoke that client's JWT access-token rows | alert | [Use case: Dynamic Client Registration](/use-cases/dynamic-registration) |
| `audit.DCRCascadeOpaqueAccessTokenRevokeFailed` | client deletion could not revoke that client's opaque access-token rows | alert | [Use case: Dynamic Client Registration](/use-cases/dynamic-registration) |
| `audit.DCRCascadeSSFStreamDeleteFailed` | the client's Shared Signals stream could not be looked up or deleted. With `retryable` true the DELETE answered 500 and the client is still registered, so send it again; with false the client is gone and a stream of it may be left, so look for one and delete it | alert | [Use case: Dynamic Client Registration](/use-cases/dynamic-registration) |
| `audit.DCRCascadeSubjectSnapshotFailed` | the client was deleted but its users could not be listed, so its Back-Channel Logout was not sent or `OnClientDeletedSnapshot` was not called | alert | [Use case: Dynamic Client Registration](/use-cases/dynamic-registration) |

### Device Code (RFC 8628)

Fire from `/device_authorization`, the embedder's verification ceremony helpers in `op/devicecodekit`, and the token-endpoint device-code grant. `device_code.verification.user_code_brute_force` and `device_code.token.slow_down` are the canonical poll-abuse signals.

| Event constant | When it fires | Severity hint | Linked doc |
|---|---|---|---|
| `audit.DeviceAuthorizationIssued` | `/device_authorization` returned a fresh `device_code` + `user_code` pair | info | [Concepts: device code](/concepts/device-code) |
| `audit.DeviceAuthorizationRejected` | `/device_authorization` rejected the inbound request (unknown client, scope refusal, etc.) | warn | [Concepts: device code](/concepts/device-code) |
| `audit.DeviceAuthorizationUnboundRejected` | DPoP / mTLS proof was required but absent from `/device_authorization` | warn | [Concepts: sender-constrained tokens](/concepts/sender-constraint) |
| `audit.DeviceCodeVerificationApproved` | embedder's verification page reported the user approved the pending code | info | [Use case: device code](/use-cases/device-code) |
| `audit.DeviceCodeVerificationDenied` | embedder's verification page reported the user denied the pending code (or the per-record brute-force gate locked the row out) | warn | [Use case: device code](/use-cases/device-code) |
| `audit.DeviceCodeUserCodeBruteForce` | a `user_code` submission missed; counter incremented (lockout fires after `devicecodekit.MaxUserCodeStrikes`, default 5) | alert | [Use case: device code](/use-cases/device-code) |
| `audit.DeviceCodeTokenIssued` | `/token` minted a token for an approved device authorization | info | [Use case: device code](/use-cases/device-code) |
| `audit.DeviceCodeTokenRejected` | `/token` rejected the device-code grant (`access_denied`, `expired_token`, etc.) | warn | [Use case: device code](/use-cases/device-code) |
| `audit.DeviceCodeTokenSlowDown` | `/token` returned `slow_down`; 5 seconds were added to the substore row's polling interval | warn | [Use case: device code](/use-cases/device-code) |
| `audit.DeviceCodePollAbuseLockout` (`device_code.poll_abuse.lockout`) | a device kept polling faster than the interval and the record was denied; extras carry `strikes` and `max_strikes` | alert | [Use case: device code](/use-cases/device-code) |
| `audit.DeviceCodeRevoked` | `op/devicecodekit.Revoke` flipped the row to denied; the helper cascades under the grant the device flow allocated; extras report each surface it attempted (`cascade_complete`, `revoked_access_tokens`, `grant_tombstone_written`, `revoked_opaque_access_tokens`, `refresh_token_cascade_complete`), and `grant_record_deleted` when the optional `Deps.Grants` is set | info | [Use case: device code](/use-cases/device-code) |
| `audit.DeviceCodePollObservationFailed` | persisting the `LastPolledAt` stamp on a poll faulted; decision still proceeds (best-effort observability) | alert | [Use case: device code](/use-cases/device-code) |

### CIBA

Fire from `/bc-authorize` and the token-endpoint CIBA grant. `ciba.poll_abuse.lockout` is the canonical client-misbehaviour signal. The authentication-device approval and denial names are **Reserved**: the embedder calls `CIBARequestStore.Approve` or `Deny` directly, outside an OP emission point.

| Event constant | When it fires | Severity hint | Linked doc |
|---|---|---|---|
| `audit.CIBAAuthorizationIssued` | `/bc-authorize` returned a fresh `auth_req_id` | info | [Concepts: CIBA](/concepts/ciba) |
| `audit.CIBAAuthorizationRejected` | `/bc-authorize` rejected the inbound request (unknown user, hint resolver failed, scope refusal) | warn | [Concepts: CIBA](/concepts/ciba) |
| `audit.CIBAAuthorizationUnboundRejected` | DPoP / mTLS proof was required but absent from `/bc-authorize` | warn | [Concepts: sender-constrained tokens](/concepts/sender-constraint) |
| `audit.CIBAAuthDeviceApproved` | **Reserved** — embedder authentication-device callback; the OP does not observe the direct `Approve` call | info | [Use case: CIBA](/use-cases/ciba) |
| `audit.CIBAAuthDeviceDenied` | **Reserved** — embedder authentication-device callback; the OP does not observe the direct `Deny` call | warn | [Use case: CIBA](/use-cases/ciba) |
| `audit.CIBAPollAbuseLockout` | poll cadence sustained well below the negotiated interval; the request was locked out | alert | [Use case: CIBA](/use-cases/ciba) |
| `audit.CIBATokenIssued` | `/token` minted a token for an approved CIBA request; the redemption records a grant, so later requests for the same scopes skip the consent screen | info | [Use case: CIBA](/use-cases/ciba) |
| `audit.CIBATokenRejected` | `/token` rejected the CIBA grant (`access_denied`, `expired_token`, `authorization_pending`) | warn | [Use case: CIBA](/use-cases/ciba) |
| `audit.CIBATokenSlowDown` | `/token` returned `slow_down` because the client polled faster than the negotiated interval | warn | [Use case: CIBA](/use-cases/ciba) |
| `audit.CIBAPollObservationFailed` | persisting the `LastPolledAt` stamp on a poll faulted; decision still proceeds (best-effort observability) | alert | [Use case: CIBA](/use-cases/ciba) |

### Token Exchange (RFC 8693)

Fire from the in-tree `WithTokenExchangeGrant` handler. `requested` is emitted at handler entry, before parsing and structural validation, so structurally rejected attempts are included. Every successful exchange then emits `requested` + `granted`, with `granted` and `refresh_issued` recorded only once issuance has succeeded; an issuance failure records `custom_grant.failed` instead. Later rejections emit `requested` + one of the failure-class events. `policy_denied`, `scope_inflation_blocked`, and `audience_blocked` are the policy-decision signals SOC dashboards usually want.

| Event constant | When it fires | Severity hint | Linked doc |
|---|---|---|---|
| `audit.TokenExchangeRequested` | `/token` dispatched an RFC 8693 attempt to the exchange handler, before parsing and structural validation | info | [Concepts: token exchange](/concepts/token-exchange) |
| `audit.TokenExchangeGranted` | exchange admitted and issuance succeeded; recorded only after the tokens are minted | info | [Use case: token exchange](/use-cases/token-exchange) |
| `audit.TokenExchangePolicyDenied` | the embedder-supplied `TokenExchangePolicy` refused; `error_code` carries the code and `reason` the `error_description` the client gets. For a refused ID-JAG there is no `error_code`, and `reason` is `unknown_audience`, `denied` or `resource_not_granted` | info | [Use case: token exchange](/use-cases/token-exchange) |
| `audit.TokenExchangePolicyError` | the policy returned an error that is not a refusal, or an `*op.Error` with `server_error`, `temporarily_unavailable` or `configuration_error`; `cause` is then `policy_failed`. Also raised for a decision with a value that cannot go into a token; `cause` then names it: `extra_claims_unusable`, or for ID-JAG `empty_client_id`, `client_id_unusable`, `email_unusable`, `scope_unusable` or `resource_not_requested`. A lifetime under one second is not among them: it raises `endpoint.server_error`. An ID-JAG policy refuses only with `op.ErrIDJAGDenied` and `op.ErrIDJAGUnknownAudience`; any other error is raised here | alert | [Use case: token exchange](/use-cases/token-exchange) |
| `audit.TokenExchangeScopeInflationBlocked` | requested scope exceeded the subject_token's scope or the client's allow-list | warn | [Use case: token exchange](/use-cases/token-exchange) |
| `audit.TokenExchangeAudienceBlocked` | requested audience was not in the policy's allow-list | warn | [Use case: token exchange](/use-cases/token-exchange) |
| `audit.TokenExchangeTTLCapped` | issued TTL was clipped against (handler request, subject_token remaining, global ceiling) | info | [Use case: token exchange](/use-cases/token-exchange) |
| `audit.TokenExchangeActChainTooDeep` | the subject_token's nested `act` chain exceeded the five-level depth limit; checked before the policy runs | warn | [Use case: token exchange](/use-cases/token-exchange) |
| `audit.TokenExchangeEmptyScopeRejected` | exchange requested a non-empty scope subset that resolved to the empty set | warn | [Use case: token exchange](/use-cases/token-exchange) |
| `audit.TokenExchangeActorEqualsSubject` | actor_token resolved to the same subject as subject_token; the exchange is rejected as `invalid_request` | info | [Use case: token exchange](/use-cases/token-exchange) |
| `audit.TokenExchangeSubjectTokenExternal` | subject_token did not resolve in the local registry; treated as opaque external | info | [Use case: token exchange](/use-cases/token-exchange) |
| `audit.TokenExchangeActorTokenExternal` | actor_token did not resolve in the local registry; treated as opaque external | info | [Use case: token exchange](/use-cases/token-exchange) |
| `audit.TokenExchangeSubjectTokenInvalid` | subject_token verification failed (signature / TTL / cnf mismatch) | warn | [Use case: token exchange](/use-cases/token-exchange) |
| `audit.TokenExchangeSubjectTokenRegistryError` | a store or the subject generator failed while the `subject_token` or `actor_token` was checked; the client gets `500 server_error` | alert | [Use case: token exchange](/use-cases/token-exchange) |
| `audit.TokenExchangeRefreshIssued` | exchange opted into refresh issuance (`IssueRefreshToken=op.PtrBool(true)`) and the refresh token was issued | info | [Use case: token exchange](/use-cases/token-exchange) |
| `audit.TokenExchangeSelfExchange` | no `actor_token` was sent and the subject_token was issued to the calling client itself (a self-exchange; no `act` claim is added) | info | [Use case: token exchange](/use-cases/token-exchange) |
| `audit.TokenExchangeIDJAGIssued` (`token_exchange.idjag_issued`) | an ID-JAG was issued in answer to an ID-JAG token exchange, recorded once the response is written. `extras` carries `audience`, `aud_client_id`, `granted_scope`, `resource`, `ttl_seconds` and the ID-JAG `jti` | info | [Use case: token exchange](/use-cases/token-exchange) |

### JWT bearer grant (RFC 7523)

These events come from the `urn:ietf:params:oauth:grant-type:jwt-bearer` grant at `/token`, for both the plain and the ID-JAG profile. The rejection `reason` is the verifier stage that failed (`parse`, `issuer`, `typ`, `signature`, `claims`, `idjag`, `replay`) or a token-endpoint check (for example `public_client`, `missing_assertion`, `client_not_allowed`, `scope`, `resource`, `binding`, `unknown_subject`, `key_source_unavailable`, `verifier_fault`).

| Event constant | When it fires | Severity hint | Linked doc |
|---|---|---|---|
| `audit.JWTBearerGranted` (`jwt_bearer.granted`) | an assertion was redeemed and an access token issued; `extras` carries the assertion `issuer` and the `profile`, and the actor is the resolved subject | info | [Use case: token exchange](/use-cases/token-exchange) |
| `audit.JWTBearerRejected` (`jwt_bearer.rejected`) | a redemption was refused; `extras` carries `reason` and, once the assertion's `iss` was read, `issuer` | info | [Use case: token exchange](/use-cases/token-exchange) |

### Custom Grant

The dispatcher emits `custom_grant.requested` at dispatch entry for every attempt that reaches a registered custom handler, including successes and attempts that fail a gate before the handler runs. An unknown or unregistered `grant_type` returns before custom-grant dispatch and emits no custom-grant audit event. The dispatcher emits one `custom_grant.failed` at the single failure exit; a handler panic is recovered and produces that same one failed event with the stack in `extras`, without the panic value.

| Event | Meaning | Level | See |
|---|---|---|---|
| `audit.CustomGrantRequested` (`custom_grant.requested`) | every dispatch attempt that reaches a registered custom handler, including pre-handler gate failures | info | [Use case: custom grant](/use-cases/custom-grant) |
| `audit.CustomGrantFailed` (`custom_grant.failed`) | custom grant dispatch or handler failed; emitted once per failed attempt, including a recovered panic. The level is error for a panic or a handler error answered as a server error, otherwise info, also when the OP answers 500 because the handler's response is unusable or issuance fails (`audit.EndpointServerError` reports those) | alert / info | [Use case: custom grant](/use-cases/custom-grant) |
| `audit.CustomGrantRefreshDropped` (`custom_grant.refresh_dropped`) | handler asked for a refresh token with `IssueRefreshToken`, but a condition for one is not met; `reason` names it (`provider_grant_disabled`, `client_not_registered`, `empty_subject`, `empty_scope`, `multiple_resource_audience`); the access-token response still succeeds | info | [Use case: custom grant](/use-cases/custom-grant) |

### Grant management

These events come from the OAuth 2.0 Grant Management endpoint. The failure signal is emitted when the authenticated revoke request cannot complete its grant cascade.

| Event constant | When it fires | Severity hint | Linked doc |
|---|---|---|---|
| `audit.GrantManagementRevoked` | a `DELETE` to the grant management endpoint revoked a grant and cascaded its tokens | info | [Use case: grant management](/use-cases/grant-management) |
| `audit.GrantManagementRevokeFailed` | a `DELETE` was authenticated but the grant-revoke side effect failed | alert | [Use case: grant management](/use-cases/grant-management) |

### Shared Signals

These events come from the Shared Signals transmitter enabled by `op.WithSharedSignals` (see [Shared Signals](/operations/shared-signals)). None of them updates a metric. Delivery events carry `stream_id`, `jti`, `kind` and `event_type` in `extras`.

| Event constant | When it fires | Severity hint | Linked doc |
|---|---|---|---|
| `audit.SSFStreamCreated` (`ssf.stream.created`) | a receiver created its stream | info | [Operations: Shared Signals](/operations/shared-signals) |
| `audit.SSFStreamUpdated` (`ssf.stream.updated`) | a receiver updated or replaced its stream, or changed its status | info | [Operations: Shared Signals](/operations/shared-signals) |
| `audit.SSFStreamDeleted` (`ssf.stream.deleted`) | a receiver deleted its stream; every event still queued for it is dropped | info | [Operations: Shared Signals](/operations/shared-signals) |
| `audit.SSFSETEnqueued` (`ssf.set.enqueued`) | a Security Event Token was queued for a stream. `extras` carry `stream_id`, `jti`, `event_type`, `delivery` and `held` | info | [Operations: Shared Signals](/operations/shared-signals) |
| `audit.SSFEnqueueFailed` (`ssf.enqueue_failed`) | an event could not be queued for its receivers. The operation that raised it (a logout, `RevokeSubject`) is not failed. `extras["reason"]` names the cause; `fanout_capacity` means the subject had more receivers than one fan-out reads | alert | [Operations: Shared Signals](/operations/shared-signals) |
| `audit.SSFPushDelivered` (`ssf.push_delivered`) | a receiver accepted a pushed SET with 202 | info | [Operations: Shared Signals](/operations/shared-signals) |
| `audit.SSFPushRejected` (`ssf.push_rejected`) | a receiver answered a pushed SET with 400; the SET is dropped without a retry. `extras["err"]` carries the receiver's error code when it sent one | warn | [Operations: Shared Signals](/operations/shared-signals) |
| `audit.SSFPushRetried` (`ssf.push_retried`) | a push failed transiently (5xx, 429, network) and was rescheduled. `extras` carry `attempts` and `next_attempt_at` | warn | [Operations: Shared Signals](/operations/shared-signals) |
| `audit.SSFPushAbandoned` (`ssf.push_abandoned`) | a SET was dropped after its last retry, or because the stream's authorization header could no longer be unsealed (`extras["reason"] = "seal"`) | alert | [Operations: Shared Signals](/operations/shared-signals) |
| `audit.SSFPollSETError` (`ssf.poll_set_error`) | a polling receiver reported a SET it could not process (RFC 8936 `setErrs`); the SET is dropped. `extras` carry `err` and `description` | warn | [Operations: Shared Signals](/operations/shared-signals) |

## Stability

Audit event names are part of the public API surface:

- New events MAY be added in any minor release.
- Existing event names are renamed only in a major release with a deprecation notice.
- The events marked Experimental in godoc (`audit.TokenExchangeIDJAGIssued` and the `audit.CIMD*` events) follow the IETF drafts they track and MAY change in a minor release.

Pin your dashboards on the names; do not rely on the order or the extras shape for any field not documented here.

## Verifying this list

```sh
git clone https://github.com/libraz/go-oidc-provider.git
cd go-oidc-provider
audit_catalog_tmp=$(mktemp ./audit-catalog-XXXXXX.go)
trap 'rm -f "$audit_catalog_tmp"' EXIT
cat >"$audit_catalog_tmp" <<'EOF'
package main

import (
  "fmt"
  "github.com/libraz/go-oidc-provider/op/audit"
)

func main() {
  for _, def := range audit.Catalog() {
    fmt.Println(def.Event)
  }
}
EOF
go run "$audit_catalog_tmp"
```

This calls the public `audit.Catalog()` API and prints the closed catalog this page mirrors.
