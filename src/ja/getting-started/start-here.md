---
title: ここから始める
description: 作りたいものに合わせて、最小構成の OP から本番運用まで、読むページと動かす example を選びます。
pageClass: pg-getting-started-start-here
---

# ここから始める

社内ポータルと勤怠アプリで同じ社員アカウントを使うとします。ログイン画面で本人を確認し、各アプリに結果を伝えるのが OpenID プロバイダ（OP）です。このライブラリを使うと、既存の Go サービスがその役割を担えます。既存のプロバイダでログインする機能だけをアプリに追加する場合は、アプリ側のライブラリ（RP 用の OIDC クライアント）を使います。

- **ログインの流れを見たい** → [下のデモ](#first-login)で、アプリと OP の両方を起動します。
- **自分の Go プロジェクトに組み込みたい** → [インストール](/ja/getting-started/install)の後、[最小構成](/ja/getting-started/minimal)で OP 単体の動作を確認します。
- **認証と認可の違いを知りたい** → [OAuth 2.0 と OpenID Connect の入門](/ja/concepts/oauth2-oidc-primer)から読んでください。

## ブラウザで初めてログインする {#first-login}

Go 1.26 以上、Git、ブラウザを用意し、ポート 8080 と 9090 を空けてください。サンプルは両ポートで外部からの接続も受け付けます。信頼できる開発環境で、デモ用のアカウントだけを使ってください。

### サンプルを入手する

初回はターミナルで次のコマンドを実行します。`go get` だけでは作業ディレクトリに `examples` は作られません。すでに取得済みなら、本体リポジトリのルートに移動して次の起動手順に進みます。

```sh
git clone --branch v1.6.0 https://github.com/libraz/go-oidc-provider.git
cd go-oidc-provider
```

### アプリと OP を一緒に起動する

```sh
(cd examples/01-minimal && GOWORK=off go run -tags example .)
```

ターミナルはそのままにして、ブラウザで次の操作をします。

1. アプリ（RP）の `http://127.0.0.1:9090/` を開き、**Log in via the OP** を選びます。
2. OP のポート `8080` に移ったら、ユーザ名とパスワードにそれぞれ `demo` を入力します。同意画面が表示されたら **許可する** を選びます。すでに許可した場合はこの画面を省略することがあります。
3. アプリの `/me` に戻り、JSON に `"sub": "demo-user"` があれば成功です。アプリが検証した ID トークンの各項目を claim と呼びます。`iss` は発行元（`http://127.0.0.1:8080`）、`sub` はその発行元でのユーザ識別子、`aud` は宛先のアプリ（`demo-rp`）です。

`8080` のトップページで 404 が出たら、`9090` から始めてください。`address already in use` が出たら、同じポートで起動中のサンプルを停止します。終了するときはターミナルで Ctrl+C を押します。再起動後は古いログイン画面を閉じ、手順 1 からやり直してください。

## 目的からページを引く

| やりたいこと | 読む | 動かす |
|---|---|---|
| アプリに合う設定を選ぶ | [構成を選ぶ](/ja/getting-started/choose-configuration) | カードにあるサンプル |
| 最小構成の OP を動かす | [最小構成 OP](/ja/getting-started/minimal)、[最小構成の OP と RP のペア](/ja/use-cases/minimal-op) | [`01-minimal`](https://github.com/libraz/go-oidc-provider/tree/main/examples/01-minimal) |
| 既存の users テーブルと DB を使う | [既存のデータベースに組み込む](/ja/getting-started/existing-db)、[既存ユーザストアの投影](/ja/use-cases/byo-userstore)、[永続化（SQL）](/ja/use-cases/sql-store) | [`24-byo-userstore`](https://github.com/libraz/go-oidc-provider/tree/main/examples/24-byo-userstore)、[`53-production-sql`](https://github.com/libraz/go-oidc-provider/tree/main/examples/53-production-sql) |
| ログイン画面を SPA で作る | [SPA / 対話画面のカスタマイズ](/ja/use-cases/spa-custom-interaction) | [`10-react-login`](https://github.com/libraz/go-oidc-provider/tree/main/examples/10-react-login)、[`17-spa-composite-store`](https://github.com/libraz/go-oidc-provider/tree/main/examples/17-spa-composite-store) |
| 自前の SPA を RP（サインインさせる側のアプリ）にする | [SPA 向け CORS](/ja/use-cases/cors-spa) | [`14-cors-spa`](https://github.com/libraz/go-oidc-provider/tree/main/examples/14-cors-spa) |
| 自社の Web アプリへ、同意画面なしでサインインさせる（ファーストパーティの Web ログイン） | [ファーストパーティ同意スキップ](/ja/use-cases/first-party) | [`40-first-party-skip-consent`](https://github.com/libraz/go-oidc-provider/tree/main/examples/40-first-party-skip-consent) |
| 毎晩の集計バッチに API を呼び出す権限を与える | [サービス間（client_credentials）](/ja/use-cases/client-credentials) | [`05-client-credentials`](https://github.com/libraz/go-oidc-provider/tree/main/examples/05-client-credentials) |
| FAPI 2.0 の API を運用する | [FAPI 2.0 Baseline](/ja/use-cases/fapi2-baseline)。署名付きリクエストと署名付きレスポンスが必要なら [FAPI 2.0 Message Signing](/ja/use-cases/fapi2-message-signing) | [`03-fapi2`](https://github.com/libraz/go-oidc-provider/tree/main/examples/03-fapi2)、[`50-fapi-tls-jwks`](https://github.com/libraz/go-oidc-provider/tree/main/examples/50-fapi-tls-jwks) |
| URL で名乗る MCP 型のパブリッククライアントを受け入れる | [MCP 認可サーバ](/ja/use-cases/mcp-authorization-server) | なし |
| 第 2 要素やステップアップを要求する | [MFA / ステップアップ](/ja/use-cases/mfa-step-up) | [`20-mfa-totp`](https://github.com/libraz/go-oidc-provider/tree/main/examples/20-mfa-totp)、[`23-step-up`](https://github.com/libraz/go-oidc-provider/tree/main/examples/23-step-up)、[`28-email-otp-recovery`](https://github.com/libraz/go-oidc-provider/tree/main/examples/28-email-otp-recovery) |
| パスワードの代わりに passkey でサインインさせる | [パスワードレス passkey](/ja/use-cases/passwordless-passkey) | [`29-passkey`](https://github.com/libraz/go-oidc-provider/tree/main/examples/29-passkey) |
| OP のトークンで API を守る | [API を守る](/ja/use-cases/resource-server) | [`36-resource-server`](https://github.com/libraz/go-oidc-provider/tree/main/examples/36-resource-server) |
| 既存のルータの配下に OP をマウントする | [ルータへのマウント](/ja/getting-started/mount) | [`36-resource-server`](https://github.com/libraz/go-oidc-provider/tree/main/examples/36-resource-server) |
| 本番で運用する | [本番投入チェックリスト](/ja/operations/go-live)、[鍵ローテーション](/ja/operations/key-rotation)、[ストレージの保守](/ja/operations/storage-maintenance)、[クライアントオンボーディングのパターン](/ja/use-cases/client-onboarding) | [`53-production-sql`](https://github.com/libraz/go-oidc-provider/tree/main/examples/53-production-sql) |
| bcrypt ハッシュのユーザを、リセットなしで移す | [bcrypt パスワードの移行](/ja/use-cases/legacy-passwords) | [`53-production-sql`](https://github.com/libraz/go-oidc-provider/tree/main/examples/53-production-sql) |

サンプル 53 が複数の行に出てくるのは、本番に必要な部品を 1 つのプログラムにまとめているからです。ファイルから読む署名鍵と cookie 鍵、起動時の SQL スキーマの確認、SIGHUP で再読み込みするハンドラ、保持期間を過ぎたデータの掃除、bcrypt ハッシュを持つ既存の users テーブル、静的クライアントを同期するコマンド、グレースフルシャットダウンを含みます。既定は SQLite なので、DB サーバなしで動きます。実際の運用では、MySQL または PostgreSQL のドライバを開き、対応する SQL 方言（dialect）を SQL ストアに渡して切り替えます。

## 目的が表にないとき

- [ユースケース](/ja/use-cases/)は、サンプルと対応するページを、トピック別に並べています。
- [ガイド](/ja/concepts/)は、これから設定するオプションの背景として、OAuth と OIDC を 3 つの役割から説明します。
- [必須オプション](/ja/getting-started/required-options)は、`op.New` が起動を拒否する条件を示します。
- [リファレンス](/ja/reference/options)は、オプションごとの一覧です。
