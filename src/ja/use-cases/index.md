---
title: ユースケース
description: upstream リポジトリで動作確認済みの本番形シナリオ。
pageClass: pg-use-cases-index
---

# ユースケース

以下の各ページは、ソースリポジトリの [`examples/`](https://github.com/libraz/go-oidc-provider/tree/main/examples) にある実行可能な例と対応しています。例は `example` build tag の背後でビルドされるので、`go test ./...` にも自分の `go.sum` にも入りません。

```sh
(cd examples/01-minimal && GOWORK=off go run -tags example .)
```

多くのページは、その機能が解決する問題から始めます。続けて、複雑さに見合う構成と、標準の仕組みで足りる場合を示します。

初めて読む場合は [最小構成の OP と RP のペア](/ja/use-cases/minimal-op)、次に [Comprehensive bundle](/ja/use-cases/bundle) を確認し、自分の構成にその必要が出てきた段階で下の各ページへ進むのがおすすめです。トピックではなく、作りたいものからページを選ぶ場合は[ここから始める](/ja/getting-started/start-here)を使ってください。

<figure class="fig">
  <div class="fig-head">このセクションの読み進め方</div>
  <svg class="fig-svg" role="img" aria-labelledby="uc-index-title" viewBox="0 0 960 536" xmlns="http://www.w3.org/2000/svg">
    <title id="uc-index-title">最小構成の OP から始め、実際に必要になった領域へ進みます。プロファイルとフロー、UI、ストレージと認証、拡張グラント、暗号と運用の 5 つです。</title>
    <rect class="fg-box fg-box--accent" x="32" y="232" width="256" height="72" rx="8"/>
    <text class="fg-t fg-accent" x="48" y="260">最小構成の OP</text>
    <text class="fg-s" x="48" y="284">まず起動させる</text>
    <!-- bus -->
    <path class="fg-leader" d="M288,268 H312 M312,60 V476"/>
    <path class="fg-edge fg-edge--thin" d="M312,60 H336" marker-end="url(#fg-a)"/>
    <rect class="fg-box" x="336" y="24" width="592" height="72" rx="8"/>
    <text class="fg-t" x="352" y="52">プロファイルとフロー</text>
    <text class="fg-s" x="352" y="76">FAPI、CIBA、デバイスコード、token exchange</text>
    <path class="fg-edge fg-edge--thin" d="M312,164 H336" marker-end="url(#fg-a)"/>
    <rect class="fg-box" x="336" y="128" width="592" height="72" rx="8"/>
    <text class="fg-t" x="352" y="156">UI と SPA</text>
    <text class="fg-s" x="352" y="180">独自画面、アカウントチューザ、ステップアップ MFA</text>
    <path class="fg-edge fg-edge--thin" d="M312,268 H336" marker-end="url(#fg-a)"/>
    <rect class="fg-box" x="336" y="232" width="592" height="72" rx="8"/>
    <text class="fg-t" x="352" y="260">ストレージと認証</text>
    <text class="fg-s" x="352" y="284">SQL、DynamoDB、Redis、自前のユーザストア</text>
    <path class="fg-edge fg-edge--thin" d="M312,372 H336" marker-end="url(#fg-a)"/>
    <rect class="fg-box" x="336" y="336" width="592" height="72" rx="8"/>
    <text class="fg-t" x="352" y="364">拡張グラント</text>
    <text class="fg-s" x="352" y="388">grant management、authorization details、動的登録</text>
    <path class="fg-edge fg-edge--thin" d="M312,476 H336" marker-end="url(#fg-a)"/>
    <rect class="fg-box" x="336" y="440" width="592" height="72" rx="8"/>
    <text class="fg-t" x="352" y="468">暗号と運用</text>
    <text class="fg-s" x="352" y="492">JWE、pairwise subject、protected resource metadata</text>
  </svg>
  <figcaption class="fig-note">5 つの行は互いに独立しています。いま作っているものに合う行を選んでください。順番が決まっているのは左の箱だけです。</figcaption>
</figure>

## リファレンスアプリケーション

番号付きの example は 1 つのオプションを 200 〜 500 行で切り出したものです。[`sample/`](https://github.com/libraz/go-oidc-provider/tree/main/sample) はそれとは別で、example が飛ばしている「アカウントが生まれてから使われるまで」の一連の流れを扱います。`op/storeadapter/composite` で束ねた MySQL + Redis の上で動き、`docker compose up` 一発で次の範囲を通しで試せます。

- アプリケーション側が持つサインアップ: アカウントの作成自体はアプリケーションの責務のままで、ライブラリの[登録用の接続点](/ja/use-cases/custom-authenticator#registration-step)(`LoginFlow.Registration` と `prompt=create`)に組み込みます
- Argon2id によるパスワード保管
- アプリケーション自身が実装する [`interaction.Driver`](/ja/use-cases/spa-custom-interaction) を通したログインと同意
- アカウント設定画面からの TOTP 登録
- round-trip を完了する RP

```sh
docker compose -f sample/compose.yaml up -d --build
```

Compose ファイルは OP と RP を `127.0.0.1` だけに公開します。サンプルは、アプリケーションが所有する POST 経路を double-submit 方式の CSRF トークンと `Origin` の確認で保護しています。パスワード変更と TOTP 登録の確定時には、`op.VerifyPassword` で現在のパスワードも確認します。これらの保護は OP の対話エンドポイントの外側にあり、アプリケーション側が担当します。

同意画面は scope 単位の granular consent の実装例になっています。これは[同梱の HTML driver](/ja/use-cases/custom-consent-ui) が意図的に提供していない部分です。ただしテンプレートではなくデモとして扱ってください。スキーマはあくまで一組み込み側のモデルで、署名鍵と cookie key は起動のたびに再生成され、公開ホスティングを想定した作りにもなっていません。

## 一覧

各 example フォルダはいずれかのページに対応しています。

### 起動と組み込み

| ユースケース | 例 | ページ |
|---|---|---|
| 最小 OP | [`01-minimal`](https://github.com/libraz/go-oidc-provider/tree/main/examples/01-minimal) | [最小構成の OP と RP のペア](/ja/use-cases/minimal-op) |
| 典型的な option をまとめた構成 | [`02-bundle`](https://github.com/libraz/go-oidc-provider/tree/main/examples/02-bundle) | [Comprehensive bundle](/ja/use-cases/bundle) |

### プロファイルとフロー

| ユースケース | 例 | ページ |
|---|---|---|
| OAuth 2.1 または既存 OIDC の姿勢を宣言 | [`00-security-profile`](https://github.com/libraz/go-oidc-provider/tree/main/examples/00-security-profile) | [セキュリティプロファイルの宣言](/ja/use-cases/security-profile) |
| OIDC と並走する純粋 OAuth 2.0 | [`04-oauth2-only`](https://github.com/libraz/go-oidc-provider/tree/main/examples/04-oauth2-only) | [OAuth 2.0（openid なし）](/ja/use-cases/oauth2-only) |
| FAPI 2.0 Baseline（ライブラリの PAR + JAR + DPoP 既定値） | [`03-fapi2`](https://github.com/libraz/go-oidc-provider/tree/main/examples/03-fapi2) | [FAPI 2.0 Baseline](/ja/use-cases/fapi2-baseline) |
| FAPI 2.0 Message Signing（署名付きリクエスト、JARM、署名付き introspection、DPoP nonce source） | [`54-fapi2-message-signing`](https://github.com/libraz/go-oidc-provider/tree/main/examples/54-fapi2-message-signing)。nonce のやり取りは [`51-dpop-nonce`](https://github.com/libraz/go-oidc-provider/tree/main/examples/51-dpop-nonce) | [FAPI 2.0 Message Signing](/ja/use-cases/fapi2-message-signing) |
| TLS を終端するプロキシの背後で、証明書に結び付いたトークンを使う FAPI 2.0（`WithMTLSProxy` + `WithTrustedProxies`） | [`55-mtls-proxy`](https://github.com/libraz/go-oidc-provider/tree/main/examples/55-mtls-proxy) | [FAPI 2.0 Baseline](/ja/use-cases/fapi2-baseline#tls-を終端するプロキシの後ろで動かす) |
| ネイティブアプリ: public クライアント、PKCE、loopback `127.0.0.1` の redirect | [`38-native-app`](https://github.com/libraz/go-oidc-provider/tree/main/examples/38-native-app) | [構成を選ぶ](/ja/getting-started/choose-configuration) |
| サービス間通信用のトークン | [`05-client-credentials`](https://github.com/libraz/go-oidc-provider/tree/main/examples/05-client-credentials) | [client_credentials](/ja/use-cases/client-credentials) |
| 事前登録なしで、HTTPS URL で名乗る MCP クライアントを受け入れる | なし | [MCP 認可サーバ](/ja/use-cases/mcp-authorization-server) |
| DPoP のサーバ nonce フロー | [`51-dpop-nonce`](https://github.com/libraz/go-oidc-provider/tree/main/examples/51-dpop-nonce) | [DPoP nonce](/ja/use-cases/dpop-nonce) |
| OP のトークンで API（`op/rs`）を守り、ルートごとにマウントする | [`36-resource-server`](https://github.com/libraz/go-oidc-provider/tree/main/examples/36-resource-server) | [API を守る](/ja/use-cases/resource-server) |
| OP が守る API の protected resource メタデータ（RFC 9728）を公開する | なし | [Protected resource メタデータ](/ja/use-cases/protected-resource-metadata) |

### UI

| ユースケース | 例 | ページ |
|---|---|---|
| 組み込み HTML のログイン・同意・アカウント選択 | [`19-default-ui`](https://github.com/libraz/go-oidc-provider/tree/main/examples/19-default-ui) | [UI の方式を選ぶ](/ja/use-cases/spa-custom-interaction#choosing-a-ui-path) |
| SPA から UI を扱う | [`16-custom-interaction`](https://github.com/libraz/go-oidc-provider/tree/main/examples/16-custom-interaction)、[`10-react-login`](https://github.com/libraz/go-oidc-provider/tree/main/examples/10-react-login)、[`17-spa-composite-store`](https://github.com/libraz/go-oidc-provider/tree/main/examples/17-spa-composite-store) | [SPA / 対話画面のカスタマイズ](/ja/use-cases/spa-custom-interaction) |
| カスタム HTML サインイン画面 | [`37-custom-login-ui`](https://github.com/libraz/go-oidc-provider/tree/main/examples/37-custom-login-ui) | [カスタムログイン UI](/ja/use-cases/custom-login-ui) |
| カスタム HTML 同意画面 | [`11-custom-consent-ui`](https://github.com/libraz/go-oidc-provider/tree/main/examples/11-custom-consent-ui) | [カスタム同意 UI](/ja/use-cases/custom-consent-ui) |
| カスタム HTML アカウント選択 | [`12-custom-chooser-ui`](https://github.com/libraz/go-oidc-provider/tree/main/examples/12-custom-chooser-ui) | [カスタムアカウント選択 UI](/ja/use-cases/custom-chooser-ui) |
| マルチアカウント選択（`prompt=select_account`） | [`13-multi-account`](https://github.com/libraz/go-oidc-provider/tree/main/examples/13-multi-account) | [マルチアカウント選択](/ja/use-cases/multi-account) |
| クロスオリジン SPA (CORS) | [`14-cors-spa`](https://github.com/libraz/go-oidc-provider/tree/main/examples/14-cors-spa) | [SPA 向け CORS](/ja/use-cases/cors-spa) |
| ロケール解決 | [`15-i18n-locale`](https://github.com/libraz/go-oidc-provider/tree/main/examples/15-i18n-locale) | [i18n / ロケール](/ja/use-cases/i18n) |

### ストレージ

| ユースケース | 例 | ページ |
|---|---|---|
| 実 DB に永続化 | [`06-sql-store`](https://github.com/libraz/go-oidc-provider/tree/main/examples/06-sql-store)、[`07-mysql-store`](https://github.com/libraz/go-oidc-provider/tree/main/examples/07-mysql-store) | [SQL ストア](/ja/use-cases/sql-store) |
| DynamoDB に永続化 | [`18-dynamodb-store`](https://github.com/libraz/go-oidc-provider/tree/main/examples/18-dynamodb-store) | [DynamoDB ストア](/ja/use-cases/dynamodb-store) |
| SQL アダプタのテーブル名を差し替える | [`25-byo-table-names`](https://github.com/libraz/go-oidc-provider/tree/main/examples/25-byo-table-names) | [SQL ストア § テーブル名を差し替える](/ja/use-cases/sql-store#テーブル名を差し替える) |
| ストアをゼロから実装する | [`26-byo-store-from-scratch`](https://github.com/libraz/go-oidc-provider/tree/main/examples/26-byo-store-from-scratch) | [ストアバックエンドを自前実装する](/ja/use-cases/byo-store) |
| Hot / Cold 分離（Redis 揮発） | [`08-composite-hot-cold`](https://github.com/libraz/go-oidc-provider/tree/main/examples/08-composite-hot-cold)、[`09-redis-volatile`](https://github.com/libraz/go-oidc-provider/tree/main/examples/09-redis-volatile) | [Hot / Cold 分離](/ja/use-cases/hot-cold-redis) |
| SQL、DynamoDB、Redis の Hot / Cold 分離、自前ストアから選ぶ | なし | [ストレージ構成の選び方](/ja/use-cases/storage-decision) |

### スコープ / claim

| ユースケース | 例 | ページ |
|---|---|---|
| Public / Internal スコープ分離 | [`60-scopes-public-private`](https://github.com/libraz/go-oidc-provider/tree/main/examples/60-scopes-public-private) | [Public / Internal スコープ](/ja/use-cases/scopes) |
| OIDC §5.5 claims リクエスト | [`61-claims-request`](https://github.com/libraz/go-oidc-provider/tree/main/examples/61-claims-request) | [Claims リクエスト](/ja/use-cases/claims-request) |
| Rich authorization requests（RFC 9396） | なし | [Rich authorization requests](/ja/use-cases/authorization-details) |

### 認証

| ユースケース | 例 | ページ |
|---|---|---|
| MFA、captcha、ステップアップ | [`20-mfa-totp`](https://github.com/libraz/go-oidc-provider/tree/main/examples/20-mfa-totp)、[`21-risk-based-mfa`](https://github.com/libraz/go-oidc-provider/tree/main/examples/21-risk-based-mfa)、[`22-login-captcha`](https://github.com/libraz/go-oidc-provider/tree/main/examples/22-login-captcha)、[`23-step-up`](https://github.com/libraz/go-oidc-provider/tree/main/examples/23-step-up) | [MFA / ステップアップ](/ja/use-cases/mfa-step-up) |
| MFA 要素を本体と同じ DB に永続化 | [`27-durable-mfa-store`](https://github.com/libraz/go-oidc-provider/tree/main/examples/27-durable-mfa-store) | [MFA / ステップアップ](/ja/use-cases/mfa-step-up) |
| Email OTP、recovery code | [`28-email-otp-recovery`](https://github.com/libraz/go-oidc-provider/tree/main/examples/28-email-otp-recovery) | [MFA / ステップアップ](/ja/use-cases/mfa-step-up) |
| パスワードの代わりに passkey でサインイン | [`29-passkey`](https://github.com/libraz/go-oidc-provider/tree/main/examples/29-passkey) | [パスワードレス passkey](/ja/use-cases/passwordless-passkey) |
| 既存ユーザストアの投影 | [`24-byo-userstore`](https://github.com/libraz/go-oidc-provider/tree/main/examples/24-byo-userstore) | [既存ユーザストアの投影](/ja/use-cases/byo-userstore) |
| bcrypt のパスワードハッシュをログイン時に argon2id へ移行 | [`53-production-sql`](https://github.com/libraz/go-oidc-provider/tree/main/examples/53-production-sql) | [bcrypt パスワードの移行](/ja/use-cases/legacy-passwords) |
| 直近のサインインを要求するアカウントページ（`max_age`、`rs.RequireMaxAge`） | なし | [アカウントページ](/ja/use-cases/account-page) |

### 拡張グラント

| ユースケース | 例 | ページ |
|---|---|---|
| Custom grant_type URN | [`30-custom-grant`](https://github.com/libraz/go-oidc-provider/tree/main/examples/30-custom-grant) | [Custom Grant](/ja/use-cases/custom-grant) |
| Device Code (RFC 8628) | [`31-device-code-cli`](https://github.com/libraz/go-oidc-provider/tree/main/examples/31-device-code-cli) | [Device Code](/ja/use-cases/device-code) |
| CIBA poll mode | [`32-ciba-pos`](https://github.com/libraz/go-oidc-provider/tree/main/examples/32-ciba-pos) | [CIBA](/ja/use-cases/ciba) |
| Token Exchange (RFC 8693) | [`33-token-exchange-delegation`](https://github.com/libraz/go-oidc-provider/tree/main/examples/33-token-exchange-delegation) | [Token Exchange](/ja/use-cases/token-exchange) |
| 信頼するパートナーの署名付き assertion を access token と引き換える（RFC 7523） | なし | [JWT bearer grant](/ja/use-cases/jwt-bearer) |
| 組織をまたぐアイデンティティチェーン: ID-JAG の発行と引き換え（experimental） | なし | [ID-JAG](/ja/use-cases/id-jag) |
| クライアントが id で参照・マージ・失効できる長命な grant | なし | [Grant management](/ja/use-cases/grant-management) |

### 暗号と subject

| ユースケース | 例 | ページ |
|---|---|---|
| Pairwise subject（OIDC Core §8.1） | [`34-pairwise-saas`](https://github.com/libraz/go-oidc-provider/tree/main/examples/34-pairwise-saas) | [Pairwise subject](/ja/use-cases/pairwise-subject) |
| Encrypted id_token（JWE） | [`35-encrypted-id-token`](https://github.com/libraz/go-oidc-provider/tree/main/examples/35-encrypted-id-token) | [JWE 暗号化](/ja/use-cases/jwe-encryption) |

### ガバナンス

| ユースケース | 例 | ページ |
|---|---|---|
| ファーストパーティ同意スキップ | [`40-first-party-skip-consent`](https://github.com/libraz/go-oidc-provider/tree/main/examples/40-first-party-skip-consent) | [ファーストパーティ同意スキップ](/ja/use-cases/first-party) |
| Dynamic Client Registration（RFC 7591） | [`41-dynamic-registration`](https://github.com/libraz/go-oidc-provider/tree/main/examples/41-dynamic-registration) | [Dynamic Client Registration](/ja/use-cases/dynamic-registration) |
| Back-Channel Logout 1.0 | [`42-back-channel-logout`](https://github.com/libraz/go-oidc-provider/tree/main/examples/42-back-channel-logout) | [Back-Channel Logout](/ja/use-cases/back-channel-logout) |
| RP の登録・更新・削除: 静的 seed とコード上の差し込み口 | [`53-production-sql`](https://github.com/libraz/go-oidc-provider/tree/main/examples/53-production-sql) | [クライアントオンボーディングのパターン](/ja/use-cases/client-onboarding) |

### 運用

| ユースケース | 例 | ページ |
|---|---|---|
| Prometheus メトリクス | [`52-prometheus-metrics`](https://github.com/libraz/go-oidc-provider/tree/main/examples/52-prometheus-metrics) | [Prometheus メトリクス](/ja/use-cases/prometheus) |
| FAPI TLS ポリシーと public JWKS の読み込み | [`50-fapi-tls-jwks`](https://github.com/libraz/go-oidc-provider/tree/main/examples/50-fapi-tls-jwks) | [FAPI 2.0 Baseline](/ja/use-cases/fapi2-baseline) |

## 番号体系

例フォルダは、書かれた順ではなくトピック別に分けています。

| 帯  | トピック |
|-------|---------|
| 00–09 | bootstrap、core flow、profile、storage adapter |
| 10–19 | UI / browser integration（SPA、consent、chooser、CORS、i18n） |
| 20–29 | MFA、認証ルール、user-store projection |
| 30–39 | advanced grant、subject mode、encrypted token、federation、resource server。37 は UI のあふれ分 |
| 40–49 | governance: first-party、DCR、back-channel logout |
| 50–59 | operations: FAPI helpers、metrics、tracing、DPoP nonce |
| 60–69 | scope、claim、compliance-adjacent example |

ソースリポジトリの README が一次インベントリです。
