---
layout: home
title: go-oidc-provider — Go 用 OpenID Connect Provider ライブラリ
titleTemplate: false
description: "Go アプリに http.Handler として組み込める OpenID Connect Provider ライブラリ。PKCE は既定で必須、FAPI 2.0 Final に対応し、安全でない構成は op.New が拒否します。"
pageClass: pg-index
---

<figure class="fig">
  <div class="fig-head">プロバイダはアプリの中で動くハンドラ</div>
  <svg class="fig-svg" role="img" aria-labelledby="home-embed-title" viewBox="0 0 1440 472" xmlns="http://www.w3.org/2000/svg">
    <title id="home-embed-title">クライアントは HTTPS で OpenID Provider を呼び出す。プロバイダは http.Handler で、Go アプリのルータに登録する。パスのない issuer では Discovery 文書はルート直下にあり、ほかのエンドポイントは既定で /oidc 配下にある。discovery・JWKS・認可・トークン・userinfo・ログアウトのエンドポイントは既定の構成で提供し、PAR・introspection・失効・登録・デバイス・CIBA は機能を有効にしたときに加わる。ストレージ・署名鍵・ログインフローには op.New に渡したオプションを通してアクセスする。</title>
    <!-- 1440-wide viewBox: the landing column is ~1.6x a docs column, so this keeps the docs type scale at full width -->
    <text class="fg-lbl" x="32" y="52">クライアント</text>
    <rect class="fg-box" x="32" y="72" width="304" height="96" rx="8"/>
    <text class="fg-t2" x="48" y="100">Web アプリ (RP)</text>
    <text class="fg-mxs fg-dim" x="48" y="124">confidential client</text>
    <text class="fg-xs fg-faint" x="48" y="148">認可コード + PKCE</text>
    <path class="fg-edge" d="M336,120 H430" marker-end="url(#fg-a)"/>
    <rect class="fg-box" x="32" y="200" width="304" height="96" rx="8"/>
    <text class="fg-t2" x="48" y="228">SPA・モバイル・CLI</text>
    <text class="fg-mxs fg-dim" x="48" y="252">public client</text>
    <text class="fg-xs fg-faint" x="48" y="276">PKCE・デバイスコード</text>
    <path class="fg-edge" d="M336,248 H430" marker-end="url(#fg-a)"/>
    <rect class="fg-box" x="32" y="328" width="304" height="96" rx="8"/>
    <text class="fg-t2" x="48" y="356">リソースサーバ</text>
    <text class="fg-mxs fg-dim" x="48" y="380">アクセストークンを検証</text>
    <text class="fg-xs fg-faint" x="48" y="404">JWKS・/introspect</text>
    <path class="fg-edge" d="M336,376 H430" marker-end="url(#fg-a)"/>
    <!-- application boundary -->
    <rect class="fg-frame fg-frame--dashed" x="400" y="24" width="1008" height="424" rx="8"/>
    <text class="fg-lbl" x="424" y="52">あなたの Go アプリ</text>
    <text class="fg-lbl" x="1384" y="52" text-anchor="end">渡すオプション</text>
    <!-- provider -->
    <rect class="fg-box fg-box--accent" x="432" y="72" width="576" height="352" rx="8"/>
    <text class="fg-t fg-accent" x="448" y="100">op.New(…)</text>
    <text class="fg-mxs fg-dim" x="448" y="124">ルータに登録する http.Handler</text>
    <path class="fg-rule" d="M448,144 H992"/>
    <text class="fg-lbl" x="448" y="176">既定の構成</text>
    <text class="fg-m" x="448" y="204">/auth</text>
    <text class="fg-m" x="592" y="204">/jwks</text>
    <text class="fg-m" x="448" y="228">/token</text>
    <text class="fg-m" x="592" y="228">/end_session</text>
    <text class="fg-m" x="448" y="252">/userinfo</text>
    <text class="fg-m" x="448" y="276">/.well-known/openid-configuration</text>
    <path class="fg-rule" d="M776,160 V328"/>
    <text class="fg-lbl" x="800" y="176">有効化したとき</text>
    <text class="fg-m fg-dim" x="800" y="204">/par</text>
    <text class="fg-m fg-dim" x="800" y="228">/introspect</text>
    <text class="fg-m fg-dim" x="800" y="252">/revoke</text>
    <text class="fg-m fg-dim" x="800" y="276">/register</text>
    <text class="fg-m fg-dim" x="800" y="300">/device_authorization</text>
    <text class="fg-m fg-dim" x="800" y="324">/bc-authorize</text>
    <path class="fg-rule" d="M448,344 H992"/>
    <text class="fg-lbl" x="448" y="372">組み込み</text>
    <text class="fg-m" x="448" y="400">PKCE · PAR · JAR · JARM · DPoP · mTLS · FAPI 2.0 プロファイル</text>
    <!-- supplied through options -->
    <path class="fg-edge" d="M1008,120 H1070" marker-end="url(#fg-a)"/>
    <rect class="fg-box" x="1072" y="72" width="312" height="96" rx="8"/>
    <text class="fg-t2" x="1088" y="100">ストア</text>
    <text class="fg-mxs fg-accent" x="1088" y="124">WithStore</text>
    <text class="fg-xs fg-faint" x="1088" y="148">inmem · SQL · DynamoDB</text>
    <path class="fg-edge" d="M1008,248 H1070" marker-end="url(#fg-a)"/>
    <rect class="fg-box" x="1072" y="200" width="312" height="96" rx="8"/>
    <text class="fg-t2" x="1088" y="228">署名鍵</text>
    <text class="fg-mxs fg-accent" x="1088" y="252">WithKeyset</text>
    <text class="fg-xs fg-faint" x="1088" y="276">ES256 · ローテーション</text>
    <path class="fg-edge" d="M1008,376 H1070" marker-end="url(#fg-a)"/>
    <rect class="fg-box" x="1072" y="328" width="312" height="96" rx="8"/>
    <text class="fg-t2" x="1088" y="356">ログインフロー</text>
    <text class="fg-mxs fg-accent" x="1088" y="380">WithLoginFlow</text>
    <text class="fg-xs fg-faint" x="1088" y="404">password · TOTP · passkey</text>
  </svg>
  <figcaption class="fig-note">別のサーバを立てるわけではなく、net/http・chi・gin など任意のルータにマウントします。ストレージ・鍵・ログインはアプリ側の部品で、プロバイダはそれを呼び出します。ログとメトリクスも同じく <code>WithLogger</code> と <code>WithPrometheus</code> で渡します。issuer にパスがない場合、Discovery 文書はホストのルート直下で取得できます。図のほかのパスには既定で <code>/oidc</code> が付きます。</figcaption>
</figure>

## 代表的なユースケース

最初の例では、手元で OP を起動して Discovery 文書を取得します。続く例はパートナー連携、サービス間通信、ログイン画面のカスタマイズ、ストレージの共有です。誰がログインし、誰の権限で API を呼ぶかは[ユースケースの比較](/ja/use-cases/)で確認できます。

### 1. 最小構成の OP を立ち上げる

[インストール](/ja/getting-started/install)を済ませた Go モジュールで、次のコードを `main.go` に保存し、`go mod tidy`、`go run .` の順に実行します。`http://127.0.0.1:8080/.well-known/openid-configuration` を開くと、アプリが使えるエンドポイントを確認できます。ブラウザでログインするには、クライアントとユーザを登録済みの[ログインデモ](/ja/getting-started/start-here#first-login)を使ってください。

```go
package main

import (
  "crypto/ecdsa"
  "crypto/elliptic"
  "crypto/rand"
  "log"
  "log/slog"
  "net/http"

  "github.com/libraz/go-oidc-provider/op"
  "github.com/libraz/go-oidc-provider/op/storeadapter/inmem"
)

func main() {
  priv, err := ecdsa.GenerateKey(elliptic.P256(), rand.Reader)
  if err != nil {
    log.Fatal(err)
  }
  cookieKey := make([]byte, 32)
  if _, err := rand.Read(cookieKey); err != nil {
    log.Fatal(err)
  }
  st := inmem.New()
  handler, err := op.New(
    op.WithIssuer("http://127.0.0.1:8080"),
    op.WithLogger(slog.Default()), // 未指定だと、リクエスト時の警告は捨てられる
    op.WithStore(st),
    op.WithKeyset(op.Keyset{{KeyID: "demo", Signer: priv}}),
    op.WithCookieKeys(cookieKey), // 32 バイト — AES-256-GCM
    op.WithLoginFlow(op.LoginFlow{
      Primary: op.PrimaryPassword{Store: st.UserPasswords()},
    }),
  )
  if err != nil {
    log.Fatal(err)
  }
  log.Fatal(http.ListenAndServe("127.0.0.1:8080", handler))
}
```

> [`examples/01-minimal`](https://github.com/libraz/go-oidc-provider/tree/main/examples/01-minimal) と [最小構成の OP](/ja/getting-started/minimal) を参照。

以下の例 2〜5 は設定の抜粋です。鍵の準備やエラー処理などを省いています。実行するときは各節のリンク先にあるサンプルを使ってください。

### 2. 本ライブラリの FAPI 2.0 Baseline プロファイルで OP を動かす

```go
st := inmem.New()
clientJWKS, _ := op.LoadPublicJWKS("conformance/keys/fapi-client.jwks.json")
handler, _ := op.New(
  op.WithIssuer("https://op.example.com"),
  op.WithStore(st),
  op.WithKeyset(myKeyset),
  op.WithCookieKeys(cookieKey),
  op.WithLoginFlow(op.LoginFlow{
    Primary: op.PrimaryPassword{Store: st.UserPasswords()},
  }),
  op.WithProfile(profile.FAPI2Baseline), // PAR、PKCE、feature.MTLS を有効にしなければ DPoP
  op.WithStaticClients(op.PrivateKeyJWTClient{
    ID: "demo-fapi",
    JWKS: clientJWKS,
    RedirectURIs: []string{"https://app.example.com/callback"},
    Scopes: []string{"openid", "profile"},
  }),
)
```

::: tip プロファイル 1 行で済む理由
`op.WithProfile(profile.FAPI2Baseline)` は、FAPI 2.0 Security Profile（Final）を OP 全体に適用します。

- すべての認可リクエストは PKCE 付きで PAR を通ります。
- アクセストークンには送信者制約が付きます。DPoP も mTLS も設定しなければ、プロファイルが DPoP を有効にします。両方使う場合は両方を明示的に有効にします。
- クライアント認証は `private_key_jwt` か mTLS に限られ、client assertion の `aud` は issuer です。
- リフレッシュトークンはローテーションせず、アクセストークンの有効期間は最長 10 分です。

署名付きリクエストオブジェクトは受け付けますが、必須ではありません。必須にするのは `profile.FAPI2MessageSigning` です。詳細は [ユースケース: FAPI 2.0 Baseline](/ja/use-cases/fapi2-baseline) を参照してください。
:::

### 3. バックエンド向けトークンを発行する（エンドユーザなし）

```go
handler, _ := op.New(
  op.WithIssuer("https://op.example.com"),
  op.WithStore(inmem.New()),
  op.WithKeyset(myKeyset),
  op.WithGrants(grant.ClientCredentials),
  op.WithStaticClients(op.ConfidentialClient{
    ID: "backend-service",
    Secret: "cc-demo-secret-rotate-me-0123456789abcdef",
    AuthMethod: op.AuthClientSecretBasic,
    GrantTypes: []string{"client_credentials"},
    Scopes: []string{"api:read"},
  }),
  op.WithScope(op.PublicScope("api:read", "API リソースの読み取り")),
)
```

> [`examples/05-client-credentials`](https://github.com/libraz/go-oidc-provider/tree/main/examples/05-client-credentials) と [ユースケース: サービス間（client_credentials）](/ja/use-cases/client-credentials) を参照。

### 4. ログインと同意を SPA から扱う

```go
st := inmem.New()
handler, _ := op.New(
  op.WithIssuer("https://op.example.com"),
  op.WithStore(st),
  op.WithKeyset(myKeyset),
  op.WithCookieKeys(cookieKey),
  op.WithLoginFlow(op.LoginFlow{
    Primary: op.PrimaryPassword{Store: st.UserPasswords()},
  }),
  op.WithUI(op.SPAUI{
    LoginMount: "/login",
    StaticDir:  "../internal/webui/static",
  }),
)
```

::: info UI オプション
`op.WithUI` は 3 つのモードのうち 1 つを受け取ります。OP 側で SPA の入口を公開する `op.SPAUI`、組み込みページにログイン・同意・アカウント選択の独自テンプレートを差し込む `op.HTMLUI`、自前の `interaction.Driver` を使う `op.DriverUI` です。SPA の配信を自前のルータで行いたい場合は `interaction.JSONDriver` も使えます。詳細は [`examples/10-react-login`](https://github.com/libraz/go-oidc-provider/tree/main/examples/10-react-login) と [ユースケース: SPA](/ja/use-cases/spa-custom-interaction)、[カスタム同意 UI](/ja/use-cases/custom-consent-ui) を参照してください。
:::

### 5. 永続ストアと揮発ストアを分離する

```go
import (
  "context"

  "github.com/libraz/go-oidc-provider/op"
  "github.com/libraz/go-oidc-provider/op/storeadapter/composite"
  oidcredis "github.com/libraz/go-oidc-provider/op/storeadapter/redis"
  oidcsql "github.com/libraz/go-oidc-provider/op/storeadapter/sql"
)

durable, _  := oidcsql.New(db, oidcsql.MySQL())
volatile, _ := oidcredis.New(context.Background(),
  oidcredis.WithDSN("rediss://redis:6380/0"),
  oidcredis.WithRedisAuth(redisUser, redisPassword),
)
combined, _ := composite.New(
  composite.WithDefault(durable), // 残りはすべて永続側。消費済み JTI のマーカーも含む
  composite.With(composite.Sessions, volatile),
  composite.With(composite.Interactions, volatile),
)

loginFlow := op.LoginFlow{Primary: op.PrimaryPassword{Store: durable.UserPasswords()}}
handler, _ := op.New(
  op.WithIssuer("https://op.example.com"),
  op.WithStore(combined),
  op.WithKeyset(myKeyset),
  op.WithCookieKeys(cookieKey),
  op.WithLoginFlow(loginFlow),
)
```

> [`examples/09-redis-volatile`](https://github.com/libraz/go-oidc-provider/tree/main/examples/09-redis-volatile) と [ユースケース: Hot/Cold 分離（Redis 揮発）](/ja/use-cases/hot-cold-redis) を参照。

---

## どこから読むか

| あなたの状況 | 最初に読むページ |
|---|---|
| OAuth 2.0 / OIDC が初めて | [OAuth 2.0 / OIDC 入門](/ja/concepts/oauth2-oidc-primer)、続いて [最小構成 OP](/ja/getting-started/minimal) |
| すぐ動かしたい | [インストール](/ja/getting-started/install)、[必須オプション](/ja/getting-started/required-options)、[ルータへのマウント](/ja/getting-started/mount) |
| 採用を判断したい | [go-oidc-provider とは](/ja/why)、[セキュリティ方針](/ja/security/posture)、[FAQ](/ja/faq) |
| 具体的な構成を探している | [ユースケース](/ja/use-cases/) |

## インストール

```sh
go get github.com/libraz/go-oidc-provider@v1.6.0
```

::: info 更新時の注意
v1.6.0 は安定 API の挙動を変更しています。公開シンボルの削除はないのでコードはそのままコンパイルできますが、`op.New`、各エンドポイント、ストアの契約が拒否するものは増えています。

- SQL アダプタでは、新しいバイナリを起動する前に migration `000007_v1.6.0` を適用してください。MySQL は 8.0.20 以降で、`sql_mode` が厳格モードである必要があります。pgx で PostgreSQL に接続する場合は、更新前に[接続設定を確認してください](/ja/use-cases/sql-store#postgres-pgx)。
- SQL で device code または CIBA の grant を使う場合は、`Store.GC` を定期的に実行してください。期限切れの行はこの処理が削除します。
- 独自のストアには新しい規則が加わりました。`op/store/contract` のテストスイートで確認してください。
- デプロイ前に、信頼するプロキシの範囲を確認してください。`op.WithMTLSProxy` がクライアント証明書の転送元として信頼する範囲に `0.0.0.0/0` や `::/0` が含まれると、`op.New` は起動を拒否します。`op.WithMTLSProxy` を使わず、`op.WithTrustedProxies` だけを設定した場合は、起動時に警告が出ます。
- `op.StepRedirect` が加わりました。[上流のプロバイダでサインインさせる](/ja/use-cases/upstream-login)ためのログインステップです。

更新の手順は、[`CHANGELOG.md`](https://github.com/libraz/go-oidc-provider/blob/main/CHANGELOG.md) の v1.6.0 冒頭に、作業する順で並べてあります。マイナーリリースには安定 API の破壊的変更が入ることもあり、CHANGELOG はその項目に **BREAKING** と付けて対処方法を示します。godoc で `Experimental:` と記されたシンボルは安定 API ではありません。
:::

## ライセンスと関連情報

Apache-2.0。ソースは [`libraz/go-oidc-provider`](https://github.com/libraz/go-oidc-provider)。脆弱性報告は [SECURITY.md](https://github.com/libraz/go-oidc-provider/blob/main/.github/SECURITY.md) を参照してください。
