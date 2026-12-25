---
title: 運用ログの一覧
description: OP が op.WithLogger のロガーに書くすべての行を、レベル、メッセージ、キーとともに分類して載せ、アラートの条件を示します。
outline: 2
pageClass: pg-reference-log-lines
---

# 運用ログの一覧

OP は監査イベント（[カタログ](/ja/reference/audit-events)）と運用ログを出力します。内部障害の原因を含む運用ログを残すには `op.WithLogger(logger)` を渡してください。監査イベントは `op.WithAuditLogger` が設定されていればそのロガーへ、設定されていなければ `op.WithLogger` のロガーへ出力されます。`op.WithLogger` がなければ運用ログは破棄されます。どちらのロガーも設定していない場合は、監査イベントも破棄されます。本ページには運用ログの行を載せています。

エラーの文面は運用ログにしか入りません。監査イベントは失敗した場所（`endpoint`、`failure_stage`）を示し、対になる運用ログの行は同じ名前に `error` を加えて持ちます。

::: tip アラートの条件
error レベルの行はすべてアラートの対象にしてください。どれも OP 側、ストア、組み込み側が渡したコードのいずれかの失敗か、OP が配信をあきらめた記録です。warn の行は、設定の問題か、OP が運用していないホストの失敗です。
:::

これらの行は人が読むためのものです。メッセージとキーはマイナーリリースで変わることがあるため、アラートの条件にはレベルと監査イベント名を使ってください。`…` を付けたメッセージは、実際のログではもっと長くなります。

## 共通のキー

| キー | 意味 |
|---|---|
| `event` | その行に対応する監査イベント。イベントのない行には付かない |
| `client_id` | クライアント（判明している場合） |
| `endpoint`、`failure_stage` | [`endpoint.server_error`](/ja/reference/audit-events) と同じ閉じた集合 |
| `reason` | 監査イベントの `reason` |
| `error` | エラーの文面。ラップしたエラーの文面も含む |
| `option` | 起動時の行が対象にしているオプション |

渡したハンドラは、資格情報の名前を持つ属性を伏せるフックで包まれます（[可観測性](/ja/operations/observability)）。フックは `error` の文面の中までは見ません。ストアが返すエラーに資格情報を含めないでください。

クライアントが途中で切断したリクエストは、失敗の行を残しません。

## 監査イベントの原因

監査イベントの背後にエラーがあると、OP はイベントと同じレベルとメッセージで 1 行を書きます。キーは `event`、`client_id`、`endpoint`、`failure_stage`、`reason`、`error` で、イベントが持つものだけが付きます。`endpoint.server_error` のメッセージは `a request failed for a reason inside the OP` です。

1 つのエラーは 1 回だけ書きます。`session.destroy_failed` のような具体的なイベントが先に発火したリクエストでは、行にはその名前が入り、`endpoint.server_error` の行は続きません。

この行を伴うことがあるイベント:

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

`dcr.cascade.*` は、クライアント削除に伴う一連のイベントを指します。

## 起動時

`op.New` の実行中に書きます。`WithLogger` がないときは `slog.Default()` に出ます。

| レベル | メッセージ | キー | 意味 |
|---|---|---|---|
| warn | `neither WithLogger nor WithAuditLogger is configured, …` | `option` | 起動後は両方のストリームが捨てられる。`WithAuditLogger` だけがあるときは `WithLogger is not configured` で始まる |
| warn | `static client <id> lists grant_type <grant> … but the OP has not enabled that grant, …` | `client_id`、`grant_type` | 静的クライアントとグラントの組ごとに 1 行。そのグラントのトークンリクエストは `unsupported_grant_type` で拒否される |
| warn | `WithAllowPrivateNetwork(…) is enabled together with …` | `option` | このオプションで内部アドレスに届くようになる URL を、未認証の呼び出し側が選べる |
| info | `WithAllowPrivateNetwork(…) is enabled: …` | `option` | 同じオプションで、そうした呼び出し側がいない場合 |
| warn | `WithAllowInsecureOutboundForDev(…) admits plain-http …` | `option` | ログアウトトークンや security event token を平文の http で送れる。開発専用 |
| warn | `WithAllowLocalhostRedirectURIs admits the textual "localhost" host …` | `option` | `localhost` で待ち受けるネイティブクライアントだけに使う |
| warn | `WithAllowLocalhostIssuerForDev is a development option: …` | `option` | issuer に `localhost` を書ける状態 |
| warn | `the issuer uses plain http on a loopback address, …` | `option` | トークンと資格情報が TLS なしで流れる |
| warn | `the issuer path has characters that a URL has to percent-encode, …` | `option`、`valid_spelling` | 公開する URL を厳格なクライアントが拒否することがある |
| warn | `WithTrustedProxies contains <prefix>, so every peer of that address family counts as a trusted proxy: …` | `option` | 代わりにプロキシのアドレスを列挙する |
| warn | `proxy: WithTrustedProxies configured without a host allowlist; …` | — | 信頼したプロキシの `X-Forwarded-Host` をすべて受け入れる |
| warn | `WithFeature(feature.PKCE) has no effect: …` | `option` | S256 の PKCE は常に使える |
| warn | `WithSessionDurabilityPosture(SessionDurabilityDurable) is declared but the session store reports …` | `option` | この宣言はバックチャネルログアウトの監査イベントに付く表示だけを変える |
| warn | `a StepCaptcha is scheduled in the LoginFlow but the interaction UI is the built-in HTML driver, …` | — | 組み込みページはスクリプトを動かさないため、captcha のウィジェットを表示できない |
| warn | `WithEncryptionKeyset holds <n> <family> keys for one alg, above the …` | — | `kid` のない暗号化 request object は拒否される |
| warn | `subject-mode immutability gate skipped: …` | `mode` | ストアに `MetadataStore` がなく、subject 方式を変えても検出できない |
| warn | `the login flow authenticates against a different user store than the one claims are read from; …` | `step`、`step_field`、`claim_source` | 両方に同じユーザストアを渡す |
| info | `resolved the source of ID Token and /userinfo claims` | `claim_source` | claim の取得元になっているオプション名 |
| info | `the store does not implement optional capabilities this configuration uses; …` | `missing` | それぞれ、ドキュメントに書かれた代替動作になる |

## 通信から分かる設定の問題

| レベル | メッセージ | キー | 意味 |
|---|---|---|---|
| warn | `forwarded headers received but WithTrustedProxies is not configured; …` | — | provider ごとに 1 回。監査、リスク、試行回数の判定には接続元アドレスが使われる |
| warn | `request rejected: the browser sent Origin: null on a same-origin form POST; …` | — | provider ごとに 1 回。OP のページに付いた `Referrer-Policy: no-referrer` が原因 |
| warn | `authorization request refused: code_challenge is required` | `client_id`、`hint` | 有効なプロファイルが、このクライアントに PKCE を要求している |
| warn | `a standard claim from the user store has the wrong JSON type and is left out …` | `claim`、`go_type` | claim ごとに 1 回。`FindBySubject` で変換する |
| warn | `a claim from the user store does not encode as JSON that is Unicode text …` | `claim`、`go_type`、`error` | claim ごとに 1 回。その claim は ID トークンと `/userinfo` から除かれる |
| warn | `a deleted client has more subjects than its logout and snapshot hook cover` | `client_id`、`endpoint`、`limit` | `limit` を超えた subject には通知されず、スナップショットにも入らない |

## ログイン

| レベル | メッセージ | キー | 意味 |
|---|---|---|---|
| warn / error | `authn: factor could not evaluate the submitted credential` | `authenticator_type`、`error` | 障害なら error、認証要素が `op.ErrFactorAbort` で試行を終えたなら warn。ログイン失敗には数えない |
| warn | `authn: refused a sign-in for a subject the user store does not report` | `subject`、`client_id` | ログイン中にアカウントが削除または無効化されたか、認証要素が未知の subject を返した |
| error | `authn: enrollment could not be read; the step stays demanded` | `subject`、`client_id`、`error` | ユーザにはそのステップが求められる |
| error | `authn: risk-required factor is not reachable in this LoginFlow` | `required_factors`、`subject`、`client_id` | assessor が、フローにない認証要素を要求した |
| error | `authn: risk assessor returned an unknown decision` | `decision`、`subject`、`client_id` | 拒否として扱う |
| info | `authn: risk assessor denied` | `reason`、`subject`、`client_id` | `RiskAssessor` が拒否した |
| info | `authn: risk assessor required a step-up` | `reason`、`subject`、`client_id` | `RiskAssessor` がステップアップを要求した |
| info | `authn: LoginFlow denied` | `reason`、`subject`、`client_id` | `Decider` が拒否を返した |
| error | `authn: LoginFlow Decider.Require references unknown StepKind` | `step_kind` | そのステップがフローにない |
| warn | `authn: dropping unregistered AMR value` | `authenticator_type`、`amr` | RFC 8176 の登録値ではないため `amr` に入らない |
| warn | `password factor: a stored password hash is not argon2id and no configured legacy scheme recognizes it; …` | — | `PrimaryPassword.LegacySchemes` を設定する |
| info | `password factor: store does not support hash updates; stored hashes are kept` | — | ストアが argon2id のハッシュを保存できない |
| error | `password factor: rehash to argon2id failed; will retry on next login` | `subject`、`error` | ログイン自体は成功する |
| error | `email OTP factor: user could not be read after a wrong code; the factor starts over` | `subject`、`error` | ユーザは新しいコードを受け取り直す |
| error | `lockout: an attempt without a verdict could not be returned; it stays counted as a failure` | `subject`、`error` | 実際の失敗回数より早くロックアウトに達することがある |
| error | `chooser: user could not be read; the account is shown by its subject` | `error` | アカウント選択ページは使える |

## 応答に表れない失敗

リクエストには通常の応答、またはもともと返すはずだった拒否を返したものの、それに付随する処理が失敗した場合の行です。監査イベントは発火しません。すべて error レベルで、キーは `client_id`、`endpoint`、`failure_stage`、`error` です。

| メッセージ | `endpoint` | `failure_stage` |
|---|---|---|
| `the recorded grant could not be read; the user is asked for consent` | `authorize`、`interaction` | `grant_lookup` |
| `the session picked in the account chooser could not be read; its user signs in again` | `authorize`、`interaction` | `auth_context_read` |
| `a sign-in page goes on without the hinted username` | `authorize`、`interaction` | `user_lookup`、`subject_project` |
| `the interaction of a refused authorization could not be deleted; it stays until it expires` | `authorize`、`interaction` | `interaction_save` |
| `an id_token_hint could not be compared with the session` | `end_session` | `session_lookup`、`subject_project` |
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

クライアント、トークン、グラントを削除または失効できなかったと書かれた行では、ストアに記録が残っています。手作業で取り除いてください。

## 外部への取得

相手ホストの失敗なら warn、取得のうち OP 側で起きた失敗なら error です。

| メッセージ | キー | 補足 |
|---|---|---|
| `a request was refused because signing keys could not be fetched` | `client_id`、`endpoint`、`failure_stage`、`error` | `failure_stage` は、クライアントの `jwks_uri` なら `client_keys_fetch`、信頼する assertion 発行者なら `issuer_keys_fetch` |
| `a request was refused because its request_uri could not be fetched` | `client_id`、`endpoint`、`failure_stage`、`error` | `failure_stage` は `request_object_fetch` |
| `client metadata was refused because its sector_identifier_uri was not accepted` | `client_id`、`endpoint`、`failure_stage`、`error` | `failure_stage` は `sector_identifier_fetch` |
| `outbound fetch refused by the private-network deny-list` | `fetch`、`client_id`、`error` | 常に warn。`fetch` は `jwks_uri`、`request_uri`、`client_id_metadata` のいずれか。拒否を解除するオプション名は `error` に入る |

## バックグラウンド処理

| レベル | メッセージ | キー | 意味 |
|---|---|---|---|
| error | `ssf: claim due SETs` | `error` | 次の周回で再試行する |
| error | `ssf: load stream for push` | `stream_id`、`error` | この周回ではイベントを送らない |
| error | `ssf: signing key for push` | `stream_id`、`jti`、`error` | 使える署名鍵がない |
| error | `ssf: sign SET for push` | `stream_id`、`jti`、`error` | 署名に失敗した |
| error | `ssf: reschedule SET` | `stream_id`、`jti`、`error` | 送信に失敗し、再送の予定も保存できなかった。送信側の原因は warn の行 `security event token push failed` に入る |
| error | `ssf: ack SET` | `stream_id`、`jti`、`error` | 受信側に同じイベントがもう一度届くことがある |
| error | `ssf: delete expired SETs` | `deleted`、`error` | 期限切れのイベントは、後の周回までストアに残る |
| warn | `ssf: deleting expired SETs ran out of time and goes on in the next rounds` | `deleted` | 一度に多くのイベントが期限切れになった |
| warn | `ssf: a push round ran too long; a SET it did not begin waits for its lease to end` | — | 受信側の応答が遅い |
| error | `op: InMemoryDPoPNonceSource rotation failed; serving the previous nonce` | `error`、`rotation_failures` | nonce source に渡したロガーに書く |
| error | `oidcredis: DPoP nonce state unavailable` | `failures`、`error` | Redis の nonce source に渡したロガーに書く |
| warn | `reload: the outgoing provider did not finish its logout deliveries and clean-ups` | `error` | 新しい provider はすでに応答している |
| error | `op: RevokeSubject did not revoke a grant completely` | `grant_id`、`error` | `RevokeSubject` もエラーを返す |

## 回復した panic

組み込み側が渡したコードや OP の goroutine で panic が起きると、メッセージ `recovered a panic` の error 行を 1 行書きます。キーは `unit`、`panic_type`、`function`、`source` です。panic の値には資格情報が入っている可能性があるため、Go の型だけを書き、`error` は付けません。

| `unit` | 追加のキー | panic した箇所 |
|---|---|---|
| `login flow: rule predicate` | `rule_index` | `Rule` の判定関数。ルールは一致したものとして扱う |
| `login flow: decider` | — | `Decider`。ログインは拒否される |
| `login attempt observer` | `factor` | ログイン試行の observer |
| `audit record` / `cause of an event` | `event` | 渡した `slog.Handler` が記録を書いている途中 |
| `metrics update` | `event` | Prometheus のカウンタ |
| `back-channel logout: client list` / `target` / `fan-out` / `client lookup` / `subject projection` / `signing` | — | ログアウト配信中のストア、subject 生成器、署名器 |
| `remote document: load` / `fetch` | — | JWK Set やクライアント文書の取得 |
| `ssf: claim round` / `push of a SET` / `delivery of a SET` / `delete expired SETs` | — | 送信ワーカー中のストアや署名器 |
| `DPoP nonce rotation` | — | インメモリ nonce source の乱数源 |

カスタムグラントのハンドラで起きた panic は、代わりに `custom_grant.failed` として報告します。メッセージは `custom grant handler panicked` で、panic の場所は `error` に入ります。

## リソースサーバ用パッケージ

`op/rs` は、自身の `rs.Config` に渡されたロガーに warn レベルで書きます。

- `rs: DPoP replay protection uses an in-process store; …`: 複数のインスタンスを動かすなら `Config.DPoPReplay` を設定する
- `rs: introspection request failed`（`error` 付き）
- `rs: introspection response JWT is not acceptable`（`error` 付き）
- `rs: introspection response is not JSON`（`error` 付き）
- `rs: introspection response is malformed`（`error` 付き）
- `rs: discovery failed`（`error` 付き）
- `rs: JWK Set fetch failed`（`error` 付き）
- `rs: DPoP replay store write failed`（`error` 付き）

## 関連ページ

- [可観測性](/ja/operations/observability): 2 つのロガーの設定
- [監査イベントカタログ](/ja/reference/audit-events)
- [エラーカタログ](/ja/reference/errors)
