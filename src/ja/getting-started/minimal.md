---
title: 最小構成 OP
description: 約 30 行で動く OpenID Connect Provider。
pageClass: pg-getting-started-minimal
---

# 最小構成 OP

このページでは、[インストール](/ja/getting-started/install)した Go モジュールで OpenID プロバイダ（OP）を起動し、アプリが接続先や公開鍵を取得できることを確認します。ログイン画面を先に試したい場合は、アプリも起動する[ログインデモ](/ja/getting-started/start-here#first-login)に進んでください。

初めてなら下の **net/http** を選びます。発行元 URL、保存先、署名鍵の 3 つはどの OP にも必要です。この例ではブラウザでのログインに備えて、Cookie を保護する鍵とログイン方法も指定します。[必須オプション](/ja/getting-started/required-options)では、サービス間通信だけの場合に省ける設定も説明します。

`op.New` がエラーを返した場合、HTTP サーバを起動する前に設定が拒否されています。この例では `log.Fatal(err)` が理由を表示してプログラムを終了します。メッセージにあるオプションを直してから、もう一度起動してください。

<figure class="fig">
  <div class="fig-head">5 つの値を渡すと handler が 1 つ返る</div>
  <svg class="fig-svg" role="img" aria-labelledby="min-op-title" viewBox="0 0 960 536" xmlns="http://www.w3.org/2000/svg">
    <title id="min-op-title">最小構成の OP は issuer・store・keyset・cookie 鍵・ログインフローの 5 つを op.New に渡します。op.New はそれらを検証し、通常の HTTP handler を返します。</title>
    <!-- five inputs -->
    <rect class="fg-box" x="32" y="24" width="392" height="72" rx="8"/>
    <text class="fg-m" x="48" y="52">Issuer</text>
    <text class="fg-s" x="48" y="76">OP の公開 https URL</text>
    <rect class="fg-box" x="32" y="128" width="392" height="72" rx="8"/>
    <text class="fg-m" x="48" y="156">Store</text>
    <text class="fg-s" x="48" y="180">認可コード · session · クライアント · 連鎖</text>
    <rect class="fg-box" x="32" y="232" width="392" height="72" rx="8"/>
    <text class="fg-m" x="48" y="260">Keyset</text>
    <text class="fg-s" x="48" y="284">ES256 署名鍵</text>
    <rect class="fg-box" x="32" y="336" width="392" height="72" rx="8"/>
    <text class="fg-m" x="48" y="364">Cookie keys</text>
    <text class="fg-s" x="48" y="384">session / interaction: AES-256-GCM</text>
    <text class="fg-s" x="48" y="400">CSRF cookie: HMAC</text>
    <rect class="fg-box" x="32" y="440" width="392" height="72" rx="8"/>
    <text class="fg-m" x="48" y="468">Login flow</text>
    <text class="fg-s" x="48" y="492">ユーザのサインイン方法</text>
    <!-- bus -->
    <path class="fg-leader" d="M424,60 H448 M424,164 H448 M424,268 H448 M424,372 H448 M424,476 H448 M448,60 V476"/>
    <path class="fg-edge" d="M448,268 H512" marker-end="url(#fg-a)"/>
    <!-- op.New -->
    <rect class="fg-box fg-box--accent" x="512" y="220" width="416" height="96" rx="8"/>
    <text class="fg-t fg-accent" x="528" y="248">op.New(…)</text>
    <text class="fg-s" x="528" y="272">構成を起動時に検証し、</text>
    <text class="fg-s" x="528" y="296">不備があれば起動を拒否する</text>
    <path class="fg-edge fg-edge--accent" d="M720,316 V364" marker-end="url(#fg-ac)"/>
    <!-- handler -->
    <rect class="fg-box" x="512" y="364" width="416" height="96" rx="8"/>
    <text class="fg-t" x="528" y="392">HTTP handler</text>
    <text class="fg-mxs" x="528" y="416">http.Handler</text>
    <text class="fg-s" x="528" y="440">マウントしても直接使ってもよい</text>
  </svg>
  <figcaption class="fig-note">ここにフレームワークはありません。返ってくるのは他と変わらない <code>http.Handler</code> です。だからこそ、既にあるルータのどこにでも OP を置けます。</figcaption>
</figure>

::: code-group

```go [net/http]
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
  // 揮発性 ECDSA P-256 (ES256) — 本番では Vault / KMS の鍵に差し替えてください。
  // Keyset は {KeyID, Signer} のスライスです。
  priv, err := ecdsa.GenerateKey(elliptic.P256(), rand.Reader)
  if err != nil {
    log.Fatal(err)
  }
  cookieKey := make([]byte, 32) // AES-256-GCM
  if _, err := rand.Read(cookieKey); err != nil {
    log.Fatal(err)
  }

  st := inmem.New()
  handler, err := op.New(
    op.WithIssuer("http://127.0.0.1:8080"),
    op.WithLogger(slog.Default()),
    op.WithStore(st),
    op.WithKeyset(op.Keyset{{KeyID: "k1", Signer: priv}}),
    op.WithCookieKeys(cookieKey),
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

```go [chi]
package main

import (
  "crypto/ecdsa"
  "crypto/elliptic"
  "crypto/rand"
  "log"
  "log/slog"
  "net/http"

  "github.com/go-chi/chi/v5"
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
    op.WithLogger(slog.Default()),
    op.WithStore(st),
    op.WithKeyset(op.Keyset{{KeyID: "k1", Signer: priv}}),
    op.WithCookieKeys(cookieKey),
    op.WithLoginFlow(op.LoginFlow{
      Primary: op.PrimaryPassword{Store: st.UserPasswords()},
    }),
  )
  if err != nil {
    log.Fatal(err)
  }

  r := chi.NewRouter()
  r.Mount("/", handler)
  log.Fatal(http.ListenAndServe("127.0.0.1:8080", r))
}
```

```go [gin]
package main

import (
  "crypto/ecdsa"
  "crypto/elliptic"
  "crypto/rand"
  "log"
  "log/slog"
  "net/http"

  "github.com/gin-gonic/gin"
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
    op.WithLogger(slog.Default()),
    op.WithStore(st),
    op.WithKeyset(op.Keyset{{KeyID: "k1", Signer: priv}}),
    op.WithCookieKeys(cookieKey),
    op.WithLoginFlow(op.LoginFlow{
      Primary: op.PrimaryPassword{Store: st.UserPasswords()},
    }),
  )
  if err != nil {
    log.Fatal(err)
  }

  r := gin.New()
  r.Any("/*path", gin.WrapH(handler))
  log.Fatal(http.ListenAndServe("127.0.0.1:8080", r))
}
```

:::

上のタブから 1 つだけ選び、コード全体をモジュールの `main.go` に保存します。そのディレクトリで依存パッケージを解決し、サーバを起動します。

```sh
go mod tidy
go run .
```

ターミナルは開いたまま、ブラウザで次の URL を順に確認します。ローカルの HTTP 接続に関する警告が出ても、サーバが起動していれば確認を続けられます。

1. `http://127.0.0.1:8080/.well-known/openid-configuration` を開きます。JSON の `issuer` が `http://127.0.0.1:8080` なら、アプリが OP の設定情報を取得できます。
2. 同じ JSON の `jwks_uri`（この例では `http://127.0.0.1:8080/oidc/jwks`）を開きます。`keys` に `kid` が `k1` の公開鍵があれば成功です。

この段階ではトップページにログイン画面はありません。次の手順に進む前に、ターミナルで Ctrl+C を押して停止してください。

::: tip 本番運用の注意
- **鍵**: ここでは起動のたびに生成しています。本番では Vault / KMS から読み込み、再起動後もトークンが有効なままにします。
- **ストア**: ここでは in-memory です。本番では `op/storeadapter/sql`、`op/storeadapter/dynamodb`、`composite` のいずれかを使います。Redis は `composite` 構成の揮発層で、単独のストアにはなりません。
- **issuer**: ブラウザで確認できるよう、ここではループバックの `http` URL にしています。本番では公開する `https` URL にします。
- **リスナ**: ここでは平文 HTTP です。前段に TLS 終端の ingress を置いてください。
:::

## クライアントとユーザを 1 つずつ追加する

RP（Relying Party）は、OP にユーザのサインインを依頼するアプリケーションです。上の例は OP を起動しますが、クライアントとユーザを登録していないため、ブラウザ認可は完了できません。以下は独立したプログラムではなく、上の `net/http` 例に加えるコードです。まず import ブロックに 2 つの import を追加します。

```go
"context"
"github.com/libraz/go-oidc-provider/op/store"
```

`st := inmem.New()` の後、`handler, err := op.New(...)` の前に、デモ用ユーザを追加します。

```go
hash, err := op.HashPassword("demo")
if err != nil {
  log.Fatal(err)
}
st.PutUserWithPassword(context.Background(), &store.User{
  Subject: "demo-user",
  Claims:  map[string]any{"name": "Demo User", "email": "demo@example.com"},
}, "demo", hash)
```

`op.New` 内の既存の `op.WithLoginFlow(...)` を、次の 2 つのオプションで置き換えます。

```go
op.WithLoginFlow(op.LoginFlow{
  Primary: op.PrimaryPassword{Store: st.UserPasswords()},
}),
op.WithStaticClients(op.PublicClient{
  ID:           "demo-rp",
  RedirectURIs: []string{"http://127.0.0.1:9090/callback"},
  Scopes:       []string{"openid", "profile"},
}),
```

`PutUserWithPassword` はハッシュをそのまま保存するため、平文のパスワードを渡すと一致しません。`op.HashPassword` でハッシュ化してください。`PublicClient` はシークレットを持たず PKCE に依存するので、RP は code challenge を送る必要があります。下の初回ログインデモでは、code challenge を送る RP を使います。

ブラウザログインを一通り試すには、OP と RP が対になった[初回ログインのデモ](/ja/getting-started/start-here#first-login)を使ってください。OP と RP が同時に起動し、デモ用クライアントとユーザが登録されます。サインイン後は、RP が検証した claim を確認できます。

## 次へ

- [必須オプション](/ja/getting-started/required-options): この 5 つが必要な理由。
- [ルータへのマウント](/ja/getting-started/mount): `chi`、`gin`、prefix の付け方。
- [ユースケース: 最小構成の OP と RP のペア](/ja/use-cases/minimal-op): クライアント登録と authenticator を組み込んだ同じ OP。
