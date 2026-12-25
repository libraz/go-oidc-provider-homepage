---
title: Operational log lines
description: Every line the OP writes to the op.WithLogger logger, by group, with its level, message and keys, and what to alert on.
outline: 2
pageClass: pg-reference-log-lines
---

# Operational log lines

The OP writes audit events ([catalog](/reference/audit-events)) and operational logs. Pass `op.WithLogger(logger)` to keep operational log lines, including the cause of internal failures. Audit events use the logger passed to `op.WithAuditLogger` when one is configured. Otherwise they use the logger from `op.WithLogger`. Without `op.WithLogger`, operational log lines are discarded. Audit events are discarded when neither logger is configured. This page lists the operational log lines.

The text of an error is in this stream only. An audit event names the place of a failure (`endpoint`, `failure_stage`), and the operational line next to it has the same names plus `error`.

::: tip What to alert on
Alert on every line at error level: each one is a failure on the OP's side, of your store or of code you passed in, or a delivery the OP gave up on. Warn lines are configuration problems or failures of hosts the OP does not run.
:::

The lines are for people. Messages and keys may change in a minor release; build alert rules on the level and on audit event names. A message shown here with `…` is longer in the log.

## Common keys

| Key | Meaning |
|---|---|
| `event` | the audit event that the line belongs to. Lines without an event do not have it |
| `client_id` | the client, when it is known |
| `endpoint`, `failure_stage` | the same closed sets as in [`endpoint.server_error`](/reference/audit-events) |
| `reason` | the `reason` of the audit event |
| `error` | the text of the error, with that of the errors it wraps |
| `option` | the option a start-up line is about |

The handler you pass is wrapped with a redaction hook for attributes named after credentials ([Observability](/operations/observability)). The hook does not look inside the text of `error`, so keep credentials out of the errors your store returns.

A request that its client gave up on writes no failure line.

## Causes of audit events

When an audit event has an error behind it, the OP writes one line with the level and the message of the event and the keys `event`, `client_id`, `endpoint`, `failure_stage`, `reason` and `error`, as far as the event has them. For `endpoint.server_error` the message is `a request failed for a reason inside the OP`.

One error is written once. When a request raises a specific event first, such as `session.destroy_failed`, the line carries that name and no second line follows for `endpoint.server_error`.

These events can have such a line:

- `endpoint.server_error`
- `interaction.render_failed`
- `session.destroy_failed`
- `logout.client_lookup_failed`
- `logout.token_revoke_failed`
- `logout.back_channel.failed`
- `logout.back_channel.resolve_failed`
- `ciba.authorization.rejected`
- `ciba.poll_observation.failed`
- `device_code.poll_observation.failed`
- `cimd.fetch_failed`
- `custom_grant.failed`
- `token_exchange.policy_error`
- `token_exchange.subject_token_registry_error`
- `grant_management.revoke_failed`
- `introspection.error`
- `refresh.chain_revoke_failed`
- `refresh.grant_revoke_failed`
- `refresh.prior_access_token_revoke_failed`
- `token.revoke_failed`
- `dcr.iat.invalid`
- `dcr.iat.expired`
- `dcr.iat.consumed`
- `dcr.rat.invalid`
- `dcr.cascade.*`
- `ssf.enqueue_failed`
- `ssf.push_retried`
- `ssf.push_rejected`
- `ssf.push_abandoned`

`dcr.cascade.*` stands for each event of the client deletion cascade.

## Start-up

Written while `op.New` runs. Without `WithLogger` they go to `slog.Default()`.

| Level | Message | Keys | Meaning |
|---|---|---|---|
| warn | `neither WithLogger nor WithAuditLogger is configured, …` | `option` | Both streams are discarded after start-up. With `WithAuditLogger` alone the line starts with `WithLogger is not configured` |
| warn | `static client <id> lists grant_type <grant> … but the OP has not enabled that grant, …` | `client_id`, `grant_type` | One line per static client and grant. Token requests with that grant are refused with `unsupported_grant_type` |
| warn | `WithAllowPrivateNetwork(…) is enabled together with …` | `option` | An unauthenticated caller can choose the URL that this option lets reach private addresses |
| info | `WithAllowPrivateNetwork(…) is enabled: …` | `option` | The same option without such a caller |
| warn | `WithAllowInsecureOutboundForDev(…) admits plain-http …` | `option` | Plain-http delivery of logout tokens or security event tokens is on; development only |
| warn | `WithAllowLocalhostRedirectURIs admits the textual "localhost" host …` | `option` | Keep it to native clients that listen on `localhost` |
| warn | `WithAllowLocalhostIssuerForDev is a development option: …` | `option` | The issuer may name `localhost` |
| warn | `the issuer uses plain http on a loopback address, …` | `option` | Tokens and credentials travel without TLS |
| warn | `the issuer path has characters that a URL has to percent-encode, …` | `option`, `valid_spelling` | A strict client may refuse the published URLs |
| warn | `WithTrustedProxies contains <prefix>, so every peer of that address family counts as a trusted proxy: …` | `option` | List the addresses of the proxies instead |
| warn | `proxy: WithTrustedProxies configured without a host allowlist; …` | — | `X-Forwarded-Host` of any trusted proxy is honoured |
| warn | `WithFeature(feature.PKCE) has no effect: …` | `option` | PKCE with S256 is always available |
| warn | `WithSessionDurabilityPosture(SessionDurabilityDurable) is declared but the session store reports …` | `option` | The posture only labels back-channel logout audit events |
| warn | `a StepCaptcha is scheduled in the LoginFlow but the interaction UI is the built-in HTML driver, …` | — | The built-in page runs no script, so a captcha widget cannot be shown there |
| warn | `WithEncryptionKeyset holds <n> <family> keys for one alg, above the …` | — | An encrypted request object without `kid` is refused |
| warn | `subject-mode immutability gate skipped: …` | `mode` | The store has no `MetadataStore`, so a changed subject strategy goes unnoticed |
| warn | `the login flow authenticates against a different user store than the one claims are read from; …` | `step`, `step_field`, `claim_source` | Pass the same user store to both |
| info | `resolved the source of ID Token and /userinfo claims` | `claim_source` | Names the option the claims come from |
| info | `the store does not implement optional capabilities this configuration uses; …` | `missing` | Each one falls back to its documented behaviour |

## Configuration problems seen in traffic

| Level | Message | Keys | Meaning |
|---|---|---|---|
| warn | `forwarded headers received but WithTrustedProxies is not configured; …` | — | Once per provider. The peer address is used in audit, risk and rate decisions |
| warn | `request rejected: the browser sent Origin: null on a same-origin form POST; …` | — | Once per provider. A `Referrer-Policy: no-referrer` on the OP pages causes it |
| warn | `authorization request refused: code_challenge is required` | `client_id`, `hint` | The active profile requires PKCE for this client |
| warn | `a standard claim from the user store has the wrong JSON type and is left out …` | `claim`, `go_type` | Once per claim. Convert it in `FindBySubject` |
| warn | `a claim from the user store does not encode as JSON that is Unicode text …` | `claim`, `go_type`, `error` | Once per claim. The claim is left out of the ID Token and `/userinfo` |
| warn | `a deleted client has more subjects than its logout and snapshot hook cover` | `client_id`, `endpoint`, `limit` | The subjects past `limit` are not told and not in the snapshot |

## Login

| Level | Message | Keys | Meaning |
|---|---|---|---|
| warn / error | `authn: factor could not evaluate the submitted credential` | `authenticator_type`, `error` | Error for a fault, warn when the factor ended the attempt with `op.ErrFactorAbort`. Not counted as a failed login |
| warn | `authn: refused a sign-in for a subject the user store does not report` | `subject`, `client_id` | The account was deleted or disabled during the login, or a factor returned an unknown subject |
| error | `authn: enrollment could not be read; the step stays demanded` | `subject`, `client_id`, `error` | The user is asked for the step |
| error | `authn: risk-required factor is not reachable in this LoginFlow` | `required_factors`, `subject`, `client_id` | The assessor asked for a factor that the flow does not have |
| error | `authn: risk assessor returned an unknown decision` | `decision`, `subject`, `client_id` | Treated as a denial |
| info | `authn: risk assessor denied` | `reason`, `subject`, `client_id` | The `RiskAssessor` refused the login |
| info | `authn: risk assessor required a step-up` | `reason`, `subject`, `client_id` | The `RiskAssessor` asked for another factor |
| info | `authn: LoginFlow denied` | `reason`, `subject`, `client_id` | The `Decider` returned a denial |
| error | `authn: LoginFlow Decider.Require references unknown StepKind` | `step_kind` | The step is not in the flow |
| warn | `authn: dropping unregistered AMR value` | `authenticator_type`, `amr` | The value is not in the RFC 8176 registry and is left out of `amr` |
| warn | `password factor: a stored password hash is not argon2id and no configured legacy scheme recognizes it; …` | — | Set `PrimaryPassword.LegacySchemes` |
| info | `password factor: store does not support hash updates; stored hashes are kept` | — | The store cannot save the argon2id hash |
| error | `password factor: rehash to argon2id failed; will retry on next login` | `subject`, `error` | The login itself succeeds |
| error | `email OTP factor: user could not be read after a wrong code; the factor starts over` | `subject`, `error` | The user requests a new code |
| error | `lockout: an attempt without a verdict could not be returned; it stays counted as a failure` | `subject`, `error` | The user is closer to the lockout than their failures explain |
| error | `chooser: user could not be read; the account is shown by its subject` | `error` | The chooser page still works |

## Failures the response does not show

The request got its normal answer, or a refusal that was due anyway, but something beside it failed. No audit event is raised. All are at error level, with the keys `client_id`, `endpoint`, `failure_stage` and `error`.

| Message | `endpoint` | `failure_stage` |
|---|---|---|
| `the recorded grant could not be read; the user is asked for consent` | `authorize`, `interaction` | `grant_lookup` |
| `the session picked in the account chooser could not be read; its user signs in again` | `authorize`, `interaction` | `auth_context_read` |
| `a sign-in page goes on without the hinted username` | `authorize`, `interaction` | `user_lookup`, `subject_project` |
| `the interaction of a refused authorization could not be deleted; it stays until it expires` | `authorize`, `interaction` | `interaction_save` |
| `an id_token_hint could not be compared with the session` | `end_session` | `session_lookup`, `subject_project` |
| `authorization_details were not checked on a used authorization code: its grant could not be read` | `token` | `grant_lookup` |
| `the grant of a redemption that issued nothing was not fully revoked` | `token` | `grant_revoke` |
| `a poll violation could not be counted` | `token` | `poll_evaluate` |
| `a poll-abuse lockout could not be stored` | `token` | `poll_evaluate` |
| `a replayed refresh token could be read only at the second attempt` | `token` | `refresh_token_lookup` |
| `a replayed refresh chain was revoked below an ancestor that could not be read` | `token` | `refresh_token_lookup` |
| `a refresh chain was revoked below an ancestor that could not be read` | `revocation` | `refresh_token_lookup` |
| `the client of a failed registration could not be deleted` | `registration` | `client_delete` |
| `the client of a refused registration could not be deleted` | `registration` | `client_delete` |
| `the registration access token of a refused registration could not be deleted` | `registration` | `registration_token_save` |
| `a client keeps an update whose new registration access token could not be saved` | `registration` | `client_save` |
| `the registration access token of a deleted client could not be deleted` | `registration` | `registration_token_save` |
| `a deleted client could not be told by back-channel logout` | `registration` | `client_delete` |
| `the OnClientDeletedSnapshot hook of a deleted client failed` | `registration` | `client_delete` |
| `the OnClientDeleted hook of a deleted client failed` | `registration` | `client_delete` |

Lines that say a client, a token or a grant could not be deleted or revoked leave a record in your store. Remove it by hand.

## Outbound fetches

Warn when the remote host failed, error when the failure was on the OP's side of the fetch.

| Message | Keys | Notes |
|---|---|---|
| `a request was refused because signing keys could not be fetched` | `client_id`, `endpoint`, `failure_stage`, `error` | `failure_stage` is `client_keys_fetch` for a client's `jwks_uri` and `issuer_keys_fetch` for a trusted assertion issuer |
| `a request was refused because its request_uri could not be fetched` | `client_id`, `endpoint`, `failure_stage`, `error` | `failure_stage` is `request_object_fetch` |
| `client metadata was refused because its sector_identifier_uri was not accepted` | `client_id`, `endpoint`, `failure_stage`, `error` | `failure_stage` is `sector_identifier_fetch` |
| `outbound fetch refused by the private-network deny-list` | `fetch`, `client_id`, `error` | Always warn. `fetch` is `jwks_uri`, `request_uri` or `client_id_metadata`; `error` names the option that lifts the refusal |

## Background work

| Level | Message | Keys | Meaning |
|---|---|---|---|
| error | `ssf: claim due SETs` | `error` | The next round tries again |
| error | `ssf: load stream for push` | `stream_id`, `error` | The event is not pushed in this round |
| error | `ssf: signing key for push` | `stream_id`, `jti`, `error` | No usable signing key |
| error | `ssf: sign SET for push` | `stream_id`, `jti`, `error` | The signer failed |
| error | `ssf: reschedule SET` | `stream_id`, `jti`, `error` | The push failed and its retry could not be saved. A warn line `security event token push failed` carries the cause of the push |
| error | `ssf: ack SET` | `stream_id`, `jti`, `error` | The receiver may get the event again |
| error | `ssf: delete expired SETs` | `deleted`, `error` | Expired events stay in the store until a later round |
| warn | `ssf: deleting expired SETs ran out of time and goes on in the next rounds` | `deleted` | Many events expired at once |
| warn | `ssf: a push round ran too long; a SET it did not begin waits for its lease to end` | — | Receivers answer slowly |
| error | `op: InMemoryDPoPNonceSource rotation failed; serving the previous nonce` | `error`, `rotation_failures` | Written to the logger given to the nonce source |
| error | `oidcredis: DPoP nonce state unavailable` | `failures`, `error` | Written to the logger given to the Redis nonce source |
| warn | `reload: the outgoing provider did not finish its logout deliveries and clean-ups` | `error` | The new provider is already serving |
| error | `op: RevokeSubject did not revoke a grant completely` | `grant_id`, `error` | `RevokeSubject` returns an error too |

## Recovered panics

A panic in code you passed in, or in a goroutine of the OP, writes one error line with the message `recovered a panic` and the keys `unit`, `panic_type`, `function` and `source`. It has no `error`: the value of the panic may hold a credential, so only its Go type is written.

| `unit` | Further key | What panicked |
|---|---|---|
| `login flow: rule predicate` | `rule_index` | A `Rule` predicate. The rule counts as matched |
| `login flow: decider` | — | The `Decider`. The login is denied |
| `login attempt observer` | `factor` | The login attempt observer |
| `audit record` / `cause of an event` | `event` | The `slog.Handler` you passed, while it wrote a record |
| `metrics update` | `event` | The Prometheus counters |
| `back-channel logout: client list` / `target` / `fan-out` / `client lookup` / `subject projection` / `signing` | — | Your store, subject generator or signer during a logout delivery |
| `remote document: load` / `fetch` | — | The fetch of a JWK Set or a client document |
| `ssf: claim round` / `push of a SET` / `delivery of a SET` / `delete expired SETs` | — | Your store or signer in the push worker |
| `DPoP nonce rotation` | — | The random source of the in-memory nonce source |

A panic in a custom grant handler is reported as `custom_grant.failed` instead, with the message `custom grant handler panicked` and the place of the panic in `error`.

## Resource server package

`op/rs` writes to the logger of its own `rs.Config`, at warn level.

- `rs: DPoP replay protection uses an in-process store; …`: set `Config.DPoPReplay` when more than one instance runs
- `rs: introspection request failed`, with `error`
- `rs: introspection response JWT is not acceptable`, with `error`
- `rs: introspection response is not JSON`, with `error`
- `rs: introspection response is malformed`, with `error`
- `rs: discovery failed`, with `error`
- `rs: JWK Set fetch failed`, with `error`
- `rs: DPoP replay store write failed`, with `error`

## See also

- [Observability](/operations/observability): configuring both loggers
- [Audit event catalog](/reference/audit-events)
- [Error catalog](/reference/errors)
