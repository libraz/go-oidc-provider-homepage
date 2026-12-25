---
title: セッションとログアウト
description: OP のブラウザセッションの表し方、RP-Initiated Logout の範囲、上限付きの Back-Channel Logout、Front-Channel Logout を実装しない理由を説明します。
pageClass: pg-concepts-sessions-and-logout
---

# セッションとログアウト

**セッション** とは、「このブラウザは時刻 T、保証レベル A で、ユーザ X として認証された」という OP 側の状態です。小さな暗号化 cookie が、ブラウザをその状態に紐付けます。**ログアウト** はその状態を破棄することを意味します — そして任意で、その状態に依存していた RP に「ユーザは去った」ことを通知します。

::: details このページで触れる仕様
- [OpenID Connect Core 1.0](https://openid.net/specs/openid-connect-core-1_0.html) — §2（`auth_time`、`acr`、`amr`）
- [OpenID Connect RP-Initiated Logout 1.0](https://openid.net/specs/openid-connect-rpinitiated-1_0.html)
- [OpenID Connect Back-Channel Logout 1.0](https://openid.net/specs/openid-connect-backchannel-1_0.html)
- [OpenID Connect Front-Channel Logout 1.0](https://openid.net/specs/openid-connect-frontchannel-1_0.html) — 意図的な非実装の文脈で参照
- [RFC 6265bis](https://datatracker.ietf.org/doc/html/draft-ietf-httpbis-rfc6265bis) — `__Host-` cookie、`SameSite`
:::

::: tip 30 秒のメンタルモデル
- セッションは **OP 側** に生きていて、cookie の中ではありません。
- cookie はセッション行を指す暗号化されたポインタにすぎません。
- 「ログアウト」とはその行を消すこと。任意で RP に通知を fan-out できます。
- ブラウザの cookie だけを消しても、OP 側にはセッション行が残ります。行が削除された場合やセッションの期限が切れた場合、`/auth` はユーザをサインアウト済みとして扱い、cookie は残します。次のサインインで新しい cookie に置き換わります。
:::

## 本ライブラリでのセッション表現

OP は `store.SessionStore` に次の行を保持します。

| フィールド | 内容 |
|---|---|
| `ID` | 不透明な OP ブラウザセッション識別子。cookie / セッション検索と監査相関に使います。`sid` claim としては発行されず、本 OP が送る Back-Channel Logout Token は `sub` だけを持ちます。 |
| `Subject` | OP 内部の安定したユーザ ID。ID トークンの `sub` になります（pairwise subject を有効にした場合はクライアントごとに射影されます）。 |
| `AuthTime` | ユーザがいつ認証したか。このセッションから発行されるトークンの `auth_time` にコピーされます。 |
| `ACR` | Authentication Context Class Reference — セッションが満たす保証レベル。 |
| `AMR` | Authentication Methods References（RFC 8176） — `pwd`、`otp`、`mfa`、`hwk`、… |
| `ChooserGroupID` | マルチアカウントチューザのグループ識別子。同じブラウザに属する複数セッションが共有します。 |
| `ExpiresAt`、`CreatedAt`、`UpdatedAt` | ライフサイクルのタイムスタンプ。 |

暗号化された `__Host-oidc_session` cookie には、chooser group の ID、現在のセッション ID、OP が cookie を書き込んだ時刻が入ります。OP は保存したセッション行を参照して有効期限を確認します。

`/auth` がセッションの検索時に cookie を削除するのは、cookie を読み取れない場合と、chooser group の ID がセッション行の値と一致しない場合だけです。以前から開いていたタブが、終了したセッションの ID を送ることがあります。このとき cookie を削除すると、応答が遅れて届いたときに、別のタブでサインインして取得した新しい cookie まで消えてしまいます。

OP が使う 5 つの cookie は `internal/cookie/profile.go` で定義しています。

| Cookie | 用途 | 仕様 |
|---|---|---|
| `__Host-oidc_session` | 永続セッションへのポインタ。 | 不透明な payload を AES-256-GCM で AEAD 暗号化。`__Host-` 接頭辞で同一 origin に強制。`SameSite=Lax`、最大 14 日。 |
| `__Host-oidc_interaction` | 進行中のインタラクション（ログインフォーム、MFA チャレンジ）の状態。 | 同じ AEAD。1 時間 TTL。 |
| `__Host-oidc_csrf` | インタラクションフォームの double-submit CSRF トークン。 | HMAC のみ（AEAD なし）。`SameSite=Strict`。ブラウザセッション cookie。 |
| `__Host-oidc_logout_csrf` | `/end_session` の確認画面を GET ページから POST まで運ぶ double-submit CSRF トークン。 | HMAC のみ（AEAD なし）。`SameSite=Strict`。5 分 TTL。 |
| `__Host-oidc_locale` | インタラクション画面をまたいでユーザが選んだ UI ロケールを覚えておく。 | 平文（暗号化なし）。1 年 TTL。`SameSite=Lax`。 |

::: details `__Host-` 接頭辞とは
RFC 6265bis により、cookie 名が `__Host-` で始まるとき、ブラウザは `Secure`、`Path=/`、そして `Domain` 属性 **なし** を同時に満たさないと cookie を受理しません — つまり、OP の origin に厳密に縛られます。サブドメイン侵害でも偽造できず、兄弟ドメインからも読めません。本ライブラリが平文 HTTP では起動しないのは、まさに `__Host-` 接頭辞がそれでは成立しないからです。
:::

セッション行は `store.SessionStore` を経由します — 組み込み側がライブラリの不変条件を破ることなく、揮発性のバックエンド（Redis など）に振り向けてもよいサブストアです。トレードオフは [設計判断 #10](/ja/security/design-judgments#dj-10) を参照。

## `/auth` でのセッションの再利用

ブラウザが有効なセッションを持って `/auth` に来たとき、OP はリクエストごとに、そのセッションで処理してよいかを判断します。

| リクエスト | 挙動 |
|---|---|
| `prompt=login` | セッションは再利用せず、ユーザは最初から再認証する。 |
| セッションの `auth_time` からの経過時間より短い `max_age` | 同じく、完全な再認証。 |
| セッションの `acr` が満たさない `acr_values` または必須指定（essential）の `acr` | step-up を実行する。発行されるトークンはセッションの `acr`・`amr`・`auth_time` を保持し、step-up の認証要素は `mfa.*` イベントとして監査される。 |
| `LoginFlow` のルールまたは `Decider` が別の step を要求 | セッションの subject からチェーンを実行するため、`Primary` は繰り返さない。 |
| 上のいずれにも該当しない | セッションが要求を処理し、トークンはその `auth_time`・`acr`・`amr` を持つ。 |

`prompt=none` ではログイン、step-up、同意の画面を出せないため、画面が必要ならエラーを返します。有効なセッションがない場合や `max_age` による再認証が必要な場合は `login_required`、セッションが要求された `acr` を満たさない場合は `interaction_required`、要求されたアクセスに未同意なら `consent_required` です。どの条件にも当てはまらなければ、OP は画面を出さずに code を発行できます。`prompt=none` は別の `prompt` 値と併用できません。

## ログアウトの分類

ログアウトに関わる OIDC 仕様は 3 つあります。本ライブラリは 2 つを実装します。

### RP-Initiated Logout 1.0

RP はブラウザを次の URL にリダイレクトします。

```
GET /end_session?id_token_hint=<id_token>&post_logout_redirect_uri=<uri>&state=<opaque>
```

OP は次のことを行います。

1. `id_token_hint` を検証する。署名、`aud` が登録済みクライアントを指すこと、`typ` が無いか `JWT` であることを確認し、logout token やアクセストークンは拒否します。期限切れの ID トークンは受理します。古いタブからのログアウトが典型的だからです。
2. ヒントの `sub` がセッション cookie の subject と一致し、かつログアウトが他のアカウントを終了させない場合を除き、確認画面を表示する。ヒントが別の subject のものである場合や、ヒントが無い場合は、必ず確認画面を挟みます。一致するヒントでも、同じブラウザにサインインしている他のアカウントまで終了することになるときは確認画面を挟みます。
3. `logout_scope` を解決し、選択されたセッション行を削除。
4. `post_logout_redirect_uri` がそのクライアントに登録されていれば、`state` を反射させてブラウザをリダイレクト。

| `logout_scope` | 破棄されるセッション |
|---|---|
| 省略（既定） | ブラウザの chooser group にあるすべてのセッション。 |
| `current` | アクティブなセッションだけ。兄弟セッションが残れば cookie をそのセッションへ再バインドする。 |
| 空値、未知の値、重複 | なし。状態を変更する前に HTTP 400 で拒否する。 |

別サイトからの POST には、`SameSite=Lax` のセッション cookie が付きません。OP は 303 を返し、cookie が付く GET として処理を続けます。パラメータが 8 KiB を超える場合、OP は `id_token_hint` を落とし、ユーザに確認を求めます。それでも長すぎる場合は 414 を返します。別サイトのページに埋め込まれた場合のように、フレーム内の GET がセッション cookie なしで届いたときは 400 を返します。ブラウザは、トップレベルのナビゲーションで `/end_session` へ移動させてください。

セッション cookie の subject と一致しない `id_token_hint` では確認画面を省略できません。OP がセッションを解決する間にセッションストアが失敗した場合や、`id_token_hint` か `client_id` が指すクライアントの検索でクライアントストアが失敗した場合、`/end_session` は静的な HTTP 503 ページを返します。`post_logout_redirect_uri` へはリダイレクトせず、cookie とセッション行をそのまま残します。セッションを破棄する間にセッションストアが失敗した場合も同じページを返し、cookie を残すので、ユーザはもう一度試せます。ただし、そのブラウザのセッションの一部はすでに消えていることがあり、トークンの失効と Back-Channel Logout もすでに始まっています。

セッションが存在しない、または期限切れの場合は、これとは別の、安全に継続できるケースです。cookie が指すセッションは終了していても、同じブラウザの別のセッションが有効なら、ログアウトは確認を求めたうえで、それらを終了させます。

`/end_session` が返す確認画面とブラウザ向けエラー HTML には、`X-Frame-Options: DENY` と `frame-ancestors 'none'` を含む Content-Security-Policy の両方が付くため、どちらの画面も埋め込めません。

ネイティブ / public クライアントでは、`redirect_uri` と同じ RFC 8252 の loopback の任意ポートルールを `post_logout_redirect_uri` にも適用します。固定の loopback URI を登録しておき、ログアウト時には別の一時ポートで戻る形を許容します。変動できるのはポートだけで、host / scheme / path は登録形状と一致している必要があります。

主眼は **このブラウザの OP セッションを終わらせる** ことです。ログアウトを起点にした RP はそれを把握していますが、他の RP は、OP が Back-Channel Logout も動かしていない限り把握できません。

### Back-Channel Logout 1.0

`/end_session` がセッションを終了すると、OP はその subject の grant から導出した対象 RP それぞれに、署名された `logout_token` JWT を `POST` します。RP は JWT を検証し、自身のローカルセッションを無効化します。

これは server-to-server で動きます。ブラウザは関与しないので、ユーザがタブを閉じていても、別のブラウザに移っていても動作します。公開されているセッションログアウトの入口は `/end_session` です。

外向き HTTP リクエストは、JWKS / sector_identifier_uri 取得と同じ SSRF 拒否リストでガードされます — 組み込み側が `op.WithAllowPrivateNetwork(op.OutboundBackchannel)` でオプトインしない限り、private network には到達しません。リダイレクトは追従しません。`BackchannelLogout.Transport` で独自の `http.RoundTripper`（社内 CA や共通の計装など）に差し替えても、拒否リストは外れません。失敗は `audit.LogoutBackChannelFailed`、成功は `audit.LogoutBackChannelDelivered` で記録されます。session-bearing logout notice の grant 由来 RP audience が空の場合は `audit.BCLNoSessionsForSubject` が出ます — 「RP の対象を解決できなかった」と「配送に失敗した」を区別するのに有用です。

detached fan-out には独立した 2 つの時間制限があります。`op.WithBackchannelLogout` に渡す `BackchannelLogout.Timeout` は 1 RP への HTTP 配送（既定 5 秒）を制限し、`BackchannelLogout.FanOutBudget` は detached fan-out 全体（既定 30 秒）を制限します。後者は RP ごとの timeout ではなく、イベント全体の予算です。`Provider.Shutdown(ctx)` は、実行中の fan-out の完了も待ちます。

::: warning 揮発セッション下では Back-Channel Logout は best-effort
揮発な `store.SessionStore` が `/end_session` の解決と snapshot 取得より前に行を追い出すと、ブラウザからのログアウトの契機を失い detached fan-out は起動しません。snapshot を取得できた場合、RP audience は `SessionStore` の行を辿らず grant store から解決されます。session-bearing notice で grant 由来 RP 対象が 0 件の場合だけ、対象 0 件として監査されます。`op.SessionDurabilityPosture` ノブは trigger / snapshot の喪失と対象 0 件をダッシュボードで解釈する文脈を提供します。詳細は [設計判断 #10](/ja/security/design-judgments#dj-10) を参照。
:::

### Front-Channel Logout 1.0 — 非実装

Front-Channel Logout は、OP が RP ごとの `frontchannel_logout_uri` をひとつずつ `<iframe>` で並べた HTML を返し、各 iframe がサードパーティ文脈で自身の cookie を読みに行って消す、という仕組みです。この仕組みは「サードパーティの iframe が埋め込み文脈から自身の cookie を読める」という前提に依存しており、主要ブラウザは段階的にこの能力を取り去ってきました。

- Safari ITP（2017 年〜）
- Firefox ETP（2019 年〜）
- Chrome の `SameSite=Lax` 既定化（2020 年〜）
- third-party cookie の段階的廃止（2024〜2025 年）

本ライブラリは Front-Channel Logout を **実装しません**。discovery 文書でも `frontchannel_logout_supported` は広告しません。fan-out 型のログアウトが必要な組み込み側は、ブラウザの cookie ポリシーから独立した server-to-server の Back-Channel Logout 1.0 を使います。完全な背景は [設計判断 #5](/ja/security/design-judgments#dj-5) を参照。

## ログアウト画面をブランド化する

`/end_session` は 2 つのページを自分で描画します。ユーザの意思を示す証拠がないままリクエストが届いたときに出す確認ページと、`post_logout_redirect_uri` を伴わないリクエストのあとに出すサインアウト完了ページです。既定では、どちらも固定のテンプレートで、変えられるのは文言だけです（`logout.*` キーを使います。[i18n](/ja/use-cases/i18n#翻訳対象)を参照）。`op.WithLogoutUI` を使うと、両方を自前の `html/template` に置き換えられます。

```go
confirm := template.Must(template.New("confirm").Parse(`<!doctype html>
<html lang="{{.Locale}}"><head><meta charset="utf-8"><title>{{.Title}}</title>
<link rel="stylesheet" href="/static/logout.css"></head>
<body><main>
  <h1>{{.Title}}</h1>
  <p>{{.Body}}</p>
  <form method="{{.SubmitMethod}}" action="{{.SubmitAction}}">
    {{range .Fields}}<input type="hidden" name="{{.Name}}" value="{{.Value}}">
    {{end}}<button type="submit">{{.Button}}</button>
  </form>
</main></body></html>`))

signedOut := template.Must(template.New("signed-out").Parse(`<!doctype html>
<html lang="{{.Locale}}"><head><meta charset="utf-8"><title>{{.Title}}</title></head>
<body><main><h1>{{.Title}}</h1><p>{{.Body}}</p></main></body></html>`))

op.New(
  /* 必須オプション */
  op.WithLogoutUI(op.LogoutUI{
    ConfirmTemplate:       confirm,
    SignedOutTemplate:     signedOut,
    ContentSecurityPolicy: "default-src 'none'; style-src 'self'; img-src 'self' data:; sandbox allow-forms allow-same-origin",
  }),
)
```

- **テンプレートは 2 つとも必須**で、オプションは 1 回しか呼べません。サインアウトの途中で見た目が変わることはありません。
- **テンプレートに渡るデータ。** 確認テンプレートは `interaction.LogoutConfirmTemplateData` で実行されます。フィールドは `Locale`、`Title`、`Body`、`Button`、`SubmitMethod`（常に `"POST"`）、`SubmitAction`、`ClientName`（リクエスト元クライアントの表示名。特定できなければ空）、`Fields` です。サインアウト完了テンプレートには `interaction.LogoutSignedOutTemplateData` が渡され、フィールドは `Locale`、`Title`、`Body` です。`Title`、`Body`、`Button` は、リクエストのロケールで解決済みです。
- **`Fields` は必ず range で出力します。** 各要素（`Name`、`Value`）は、form がそのまま送り返す hidden フィールドで、double-submit の CSRF トークンと `session_binding` もその中にあります。`.Fields` への `range` を書き忘れたテンプレートは、確認のたびに `400` で失敗してしまいます。そのため `op.New` は、サンプルの値でテンプレートを 1 回実行し、出力に欠けた値があれば拒否します。
- **CSP はヘッダ全体を置き換えます。** `ContentSecurityPolicy` が空なら既定の `default-src 'none'; frame-ancestors 'none'; base-uri 'none'; sandbox allow-forms allow-same-origin` が残ります。宣言した値は `sandbox` を含めてすべてを置き換えるので、`sandbox allow-forms allow-same-origin` を残すかどうかは宣言する側の判断です。`allow-forms` がないと、確認の form は送信できません。値は `op.New` のときに `interaction.NormalizeCSP` を通り、組み込み側が緩めてはならないディレクティブや、`default-src` と `script-src` のどちらも持たないポリシーは拒否されます。描画時にもう一度通り、そこで失敗した場合は厳格な既定が残ります。
- **失敗時は閉じる側に倒れます。** テンプレートはまずバッファに描画されます。実行に失敗すると、OP は固定のエラーページを `500` で返し、途中までの出力は送りません。
- **変わらないもの。** `Referrer-Policy` は `same-origin` のままです。確認の POST が同一 origin の `Origin` に依存するためです。エラーページはテンプレート化されません。
- **どの `op.WithUI` のモードでも有効です。** SPA モードでもログアウトはサーバが描画し、`op.SPAUI` にログアウト用の route はありません。

## SPA でのセッション

SPA は、自分でトークンを持つ relying party です。OP のセッション cookie `__Host-oidc_session` は OP の origin のものであり、SPA はこれを読みません。ここから 2 つの問いが出ます。SPA がどうやってサインイン状態を保つか、そしてログアウトがどこまで届くかです。

**サインイン状態を保つ。** 更新の方法は 2 つあり、挙動が異なります。

| 方法 | 仕組み | 制約 |
|---|---|---|
| リフレッシュトークン | SPA が `grant_type=refresh_token` で `/token` を呼びます。cookie も OP のページも関与しません。 | 連鎖の存続期間とローテーションの規則が適用されます。[リフレッシュトークン](/ja/concepts/refresh-tokens)を参照してください。リフレッシュが失敗したら、サインアウトされたものとして扱います。 |
| 隠し iframe での `prompt=none` | UI を出してはならない認可リクエストを SPA が送ります。有効なセッションがあり、要求されたアクセスに同意済みなら code が返ります。未ログイン、認証要件の不足、未同意の場合は、それぞれ対応する `*_required` エラーになります。 | iframe の中から OP のセッション cookie をブラウザが送る必要があります。cookie は `SameSite=Lax` なので、SPA と OP が same-site のときだけ動きます。cross-site の iframe では cookie が送られないため、OP は `login_required` を返します。 |

リフレッシュトークンを推奨します。サードパーティ cookie の方針に左右されず、OP のセッションを参照することもありません。

**ログアウトが届く範囲。** `/end_session` は、そのブラウザの OP セッションを終了し、ユーザの grant 配下で発行されたアクセストークンとリフレッシュトークンを失効させ（下の節を参照）、`backchannel_logout_uri` を登録した relying party ごとに Back-Channel Logout トークンを送ります。このトークンは `sub` だけを持ち、`sid` はありません。受け取ったサーバは、そのユーザについて持つすべてのセッションを終了できますが、特定の 1 つを選ぶことはできません。front-channel ログアウトはないので、別のタブで開いている SPA には何も届きません。SPA は、次のリフレッシュが失敗したときや、短命なアクセストークンを API が拒否したときに、それを知ります。サーバ側の要素を持たない SPA には、back-channel の POST を受ける場所もありません。受信は、その SPA を配信しているバックエンドに置いてください。SPA からサインアウトするには、自分のトークンを破棄してから、`id_token_hint` と登録済みの `post_logout_redirect_uri` を付けて、ブラウザを `/end_session` に遷移させます。

## End-session カスケード

`/end_session` は cookie を消すだけではありません。破棄するセッションに含まれる subject ごとに、本ライブラリはその subject が持つすべての grant を走査し、grant の配下で発行された認証情報（JWT と opaque のアクセストークン、リフレッシュトークン）を失効させます。grant の記録自体は残るため、ユーザの同意は覚えられたままです。JWT アクセストークンは OP が応答するエンドポイント（`/userinfo`、`/introspect`）で inactive になります。opaque アクセストークンは introspection を経由するすべての RS で inactive になります。

<figure class="fig">
  <div class="fig-head">セッション終了は連鎖するが、全トークンには届かない</div>
  <svg class="fig-svg" role="img" aria-labelledby="session-cascade-title" viewBox="0 0 960 720" xmlns="http://www.w3.org/2000/svg">
    <title id="session-cascade-title">上段はセッションモデル。OP オリジンに紐づく 5 つの cookie のうち 1 つが SessionStore の行 ID を運び、OP 側の状態はその行が持ちます。下段は end-session のカスケード。行を削除し、各 grant を走査してその配下のアクセストークンとリフレッシュトークンを失効させ、登録済みの back-channel logout URI すべてに logout_token を POST します。注記として、JWT アクセストークンを拒否するのは OP だけで、opaque なトークンは各リソースサーバが introspect して初めて無効になります。</title>
    <!-- session model band -->
    <rect class="fg-group" x="32" y="24" width="896" height="176" rx="8"/>
    <text class="fg-lbl" x="56" y="52">セッションモデル</text>
    <rect class="fg-box" x="56" y="80" width="336" height="96" rx="8"/>
    <text class="fg-t2" x="72" y="108">ブラウザの cookie</text>
    <text class="fg-mxs" x="72" y="132">__Host-oidc_* × 5</text>
    <text class="fg-xs" x="72" y="156">OP オリジンに紐づき、RP には渡らない</text>
    <path class="fg-edge" d="M392,128 H488" marker-end="url(#fg-a)"/>
    <text class="fg-s" x="440" y="118" text-anchor="middle">行 ID</text>
    <rect class="fg-box fg-box--accent" x="488" y="80" width="416" height="96" rx="8"/>
    <text class="fg-t fg-accent" x="504" y="108">SessionStore</text>
    <text class="fg-xs" x="504" y="132">1 セッション 1 行で OP 側の状態を持つ</text>
    <text class="fg-mxs" x="504" y="156">ID · Subject · AuthTime · ACR · AMR</text>
    <!-- cascade band -->
    <rect class="fg-group" x="32" y="232" width="896" height="464" rx="8"/>
    <text class="fg-lbl" x="56" y="260">end-session カスケード</text>
    <rect class="fg-box" x="56" y="440" width="192" height="72" rx="8"/>
    <text class="fg-m" x="72" y="468">/end_session</text>
    <text class="fg-xs" x="72" y="492">RP 起点のログアウト</text>
    <path class="fg-leader" d="M248,476 H272 M272,324 V636"/>
    <!-- SessionStore -->
    <path class="fg-edge fg-edge--thin" d="M272,324 H296" marker-end="url(#fg-a)"/>
    <rect class="fg-box" x="296" y="288" width="264" height="72" rx="8"/>
    <text class="fg-t2" x="312" y="316">SessionStore</text>
    <text class="fg-xs" x="312" y="340">行を削除する</text>
    <!-- Grants -->
    <path class="fg-edge fg-edge--thin" d="M272,428 H296" marker-end="url(#fg-a)"/>
    <rect class="fg-box" x="296" y="392" width="264" height="72" rx="8"/>
    <text class="fg-t2" x="312" y="420">Grants</text>
    <text class="fg-xs" x="312" y="444">grant ごとに失効処理を実行する</text>
    <!-- Tokens under each grant -->
    <path class="fg-edge fg-edge--thin" d="M272,532 H296" marker-end="url(#fg-a)"/>
    <rect class="fg-box" x="296" y="496" width="264" height="72" rx="8"/>
    <text class="fg-t2" x="312" y="524">各 grant 配下のトークン</text>
    <text class="fg-xs" x="312" y="548">アクセス / リフレッシュを失効</text>
    <!-- Back-channel logout -->
    <path class="fg-edge fg-edge--thin" d="M272,636 H296" marker-end="url(#fg-a)"/>
    <rect class="fg-box" x="296" y="600" width="264" height="72" rx="8"/>
    <text class="fg-t2" x="312" y="628">Back-Channel Logout</text>
    <text class="fg-mxs" x="312" y="652">logout_token → 各 RP</text>
    <!-- reach note -->
    <path class="fg-edge fg-edge--muted" d="M560,532 H608" marker-end="url(#fg-am)"/>
    <rect class="fg-box fg-box--muted" x="608" y="496" width="296" height="96" rx="8"/>
    <text class="fg-t2" x="624" y="524">どこまで届くか</text>
    <text class="fg-xs" x="624" y="548">JWT: OP は拒否する</text>
    <text class="fg-xs" x="624" y="572">opaque: RS の introspect 待ち</text>
    <rect class="fg-pill fg-pill--warn" x="608" y="624" width="224" height="32" rx="16"/>
    <text class="fg-s" x="720" y="645" text-anchor="middle">到達範囲は各 RS 次第</text>
  </svg>
  <figcaption class="fig-note">最初の 2 つのステップは同期的で、OP の制御下にあります。トークンの失効と back-channel logout はそうではありません。すでに配られた JWT は有効期限まで形式上は正当なままですし、バックチャネル通知が効くのは URI を登録して応答する RP に限られます。</figcaption>
</figure>

cookie は単なるポインタで、セッションの実体は `SessionStore` の行です。ブラウザ側で cookie を消しても行は残るため、OP が行そのものを削除する必要があります。

| 組み込まれた store | カスケード挙動 |
|---|---|
| `Grants` を組み込み済み（同梱アダプタを使えば既定） | カスケード発火。JWT AT は `/userinfo` と `/introspect` で拒否、opaque AT は全 RS で拒否、リフレッシュトークンは更新できなくなる。 |
| `Grants` が nil | カスケードは行われない。AT は自然に `exp` まで生存。 |
| JWT の失効戦略が `None` | JWT 側は行われない。opaque AT とリフレッシュトークンは引き続き失効する。 |

理由と JWT / opaque のカスケード到達範囲の非対称性は [設計判断 #17](/ja/security/design-judgments#dj-17) を参照。

## 揮発ストアと永続ストアの選択

セッションのサブストアは、トランザクショナルストア（認可コード、リフレッシュトークン、client）から意図的に分離されています。組み込み側は典型的には次のいずれかを選びます。

| 方針 | `SessionStore` のバックエンド | トレードオフ |
|---|---|---|
| **Hot/cold 分離**（高トラフィック向けに推奨） | Redis（揮発） | セッション書き込みのレイテンシが低い。追い出しとログアウトが競合すると BCL は best-effort。 |
| **すべて永続** | トランザクショナルストアと同じ SQL クラスタ | BCL 配送は完全配送が前提。セッション書き込みはトークン書き込みとレイテンシを共有。 |

`op.WithSessionDurabilityPosture(...)` で組み込み側のスタンスを宣言することで、監査トレイル（`audit.BCLNoSessionsForSubject`）を正しく解釈できます。完全な実装例は [Hot / Cold 分離の使い方](/ja/use-cases/hot-cold-redis) を参照。

graceful shutdown では、先に HTTP サーバを止め、次に provider の処理の完了を待ちます。2 つの呼び出しには別々の context を渡し、`Provider.Shutdown` には 90 秒以上を確保してください。ストアを閉じるのは、両方が nil を返したときだけです。

```go
httpCtx, cancelHTTP := context.WithTimeout(context.Background(), 90*time.Second)
defer cancelHTTP()
httpErr := srv.Shutdown(httpCtx) // 受付を停止

opCtx, cancelOP := context.WithTimeout(context.Background(), 90*time.Second)
defer cancelOP()
opErr := provider.Shutdown(opCtx) // provider 自身の処理の完了を待つ

if httpErr == nil && opErr == nil {
  db.Close()
}
```

## セッションライフサイクルの監査イベント

| イベント | 発火タイミング |
|---|---|
| `audit.SessionCreated` | 新規セッション発行。 |
| `audit.SessionDestroyed` | セッション行が削除された（ログアウト、追い出し、GC）。 |
| `audit.SessionAlreadyAbsent` | ログアウト対象のセッションがすでに存在しない、または期限切れだった。 |
| `audit.SessionDestroyFailed` | セッション削除がストア障害になった。リクエストは静的 503 となり、状態は保持される。 |
| `audit.LogoutClientLookupFailed` | ログアウト対象クライアントの解決中に client registry の参照が障害になった。通信路上は一律の拒否で、正常な「client が存在しない」結果では発火しない。 |
| `audit.LogoutRPInitiated` | **予約語** — OP は RP が要求したことだけを示すイベントを発火しない。 |
| `audit.LogoutTokenRevokeFailed` | logout token またはログアウトカスケードの失効処理がストア障害になった。 |
| `audit.LogoutBackChannelDelivered` | RP が `logout_token` の POST に 2xx を返した。 |
| `audit.LogoutBackChannelFailed` | RP が non-2xx を返した、ネットワークエラー、または拒否リストで URL が遮断された。 |
| `audit.LogoutBackChannelResolveFailed` | grant ベースの配送先解決に失敗した。 |
| `audit.LogoutBackChannelOverflow` | 上限付き配送先解決が上限を超えた。 |
| `audit.BCLNoSessionsForSubject` | session-bearing `/end_session` notice で grant 由来の RP 対象が 0 件だった。 |

`audit.LogoutRPInitiated` は予約されたカタログ語彙です。OP は個別の「RP が要求した」イベントではなく、結果としてのセッション／配送イベントを記録します。

## 次に読む

- [ユースケース: バックチャネルログアウト](/ja/use-cases/back-channel-logout) — RP の `backchannel_logout_uri` の設定、署名鍵の選択、`logout_token` の payload。
- [設計判断](/ja/security/design-judgments) — #5、#10、#17 がログアウト方針の背後にある明示的な解釈を扱っています。
- [運用: マルチインスタンス](/ja/operations/multi-instance) — 揮発ストアでセッションを共有しつつロードバランサ越しに OP を動かす場合の話。
