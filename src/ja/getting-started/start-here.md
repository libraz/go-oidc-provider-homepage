---
title: ここから始める
description: 作りたいものに合わせて、最小構成の OP から本番運用まで、読むページと動かす example を選びます。
pageClass: pg-getting-started-start-here
---

# ここから始める

ドキュメントはトピック別に整理されていて、トピックの数は多くなります。このページは逆の向きで使います。作りたいものを探し、それを説明するページと、それを動かす example を開いてください。

example は、ソースリポジトリの [`examples/`](https://github.com/libraz/go-oidc-provider/tree/main/examples) ディレクトリにある、単独で動くプログラムです。example は `example` ビルドタグの背後でビルドされるので、それぞれのディレクトリから実行します。

```sh
cd examples/01-minimal && GOWORK=off go run -tags example .
```

初めての方は、まず 1 行目を試し、そのあとで自分の構成に合う行へ戻ってください。

## 目的からページを引く

| やりたいこと | 読む | 動かす |
|---|---|---|
| 自分の配備に必要なクライアント種別、プロファイル、オプションを決める | [構成を選ぶ](/ja/getting-started/choose-configuration) | 選んだ行に挙げた example |
| 最小構成の OP を動かす | [最小構成 OP](/ja/getting-started/minimal)、[最小構成の OP と RP のペア](/ja/use-cases/minimal-op) | [`01-minimal`](https://github.com/libraz/go-oidc-provider/tree/main/examples/01-minimal) |
| 既存の users テーブルと DB を使う | [既存のデータベースに組み込む](/ja/getting-started/existing-db)、[既存ユーザストアの投影](/ja/use-cases/byo-userstore)、[永続化（SQL）](/ja/use-cases/sql-store) | [`24-byo-userstore`](https://github.com/libraz/go-oidc-provider/tree/main/examples/24-byo-userstore)、[`53-production-sql`](https://github.com/libraz/go-oidc-provider/tree/main/examples/53-production-sql) |
| ログイン画面を SPA で作る | [SPA / 対話画面のカスタマイズ](/ja/use-cases/spa-custom-interaction)。使うオプション: `WithUI(op.SPAUI{...})` | [`10-react-login`](https://github.com/libraz/go-oidc-provider/tree/main/examples/10-react-login)、[`17-spa-composite-store`](https://github.com/libraz/go-oidc-provider/tree/main/examples/17-spa-composite-store) |
| 自前の SPA を RP（サインインさせる側のアプリ）にする | [SPA 向け CORS](/ja/use-cases/cors-spa)。使うオプション: `WithStaticClients` の `op.PublicClient`、`WithCORSOrigins` | [`14-cors-spa`](https://github.com/libraz/go-oidc-provider/tree/main/examples/14-cors-spa) |
| 自社の Web アプリへ、同意画面なしでサインインさせる（ファーストパーティの Web ログイン） | [ファーストパーティ同意スキップ](/ja/use-cases/first-party)。使うオプション: `WithFirstPartyClients` と、同じクライアント ID を登録する `WithStaticClients`。FAPI 2.0 プロファイルとは併用できません | [`40-first-party-skip-consent`](https://github.com/libraz/go-oidc-provider/tree/main/examples/40-first-party-skip-consent) |
| バックエンドサービスにトークンを発行する（マシン間通信） | [サービス間（client_credentials）](/ja/use-cases/client-credentials)。使うオプション: `WithGrants(grant.ClientCredentials)`（`WithGrants` は既定の grant の集合を置き換えるため、ブラウザログインも使うアプリは、`grant.AuthorizationCode`、`grant.RefreshToken`、`grant.ClientCredentials` のようにすべての grant を列挙します）、confidential クライアントを指定した `WithStaticClients`、`WithScope`、生成したシークレット向けの `WithHighEntropyClientSecrets` | [`05-client-credentials`](https://github.com/libraz/go-oidc-provider/tree/main/examples/05-client-credentials) |
| FAPI 2.0 の API を運用する | [FAPI 2.0 Baseline](/ja/use-cases/fapi2-baseline)。署名付きリクエストと署名付きレスポンスが必要なら [FAPI 2.0 Message Signing](/ja/use-cases/fapi2-message-signing)。使うオプション: `WithProfile(profile.FAPI2Baseline)`、`WithStaticClients`。プロファイルが DPoP を有効にします。mTLS を使うなら `WithFeature(feature.MTLS)` を足します | [`03-fapi2`](https://github.com/libraz/go-oidc-provider/tree/main/examples/03-fapi2)、[`50-fapi-tls-jwks`](https://github.com/libraz/go-oidc-provider/tree/main/examples/50-fapi-tls-jwks) |
| URL で名乗る MCP 型のパブリッククライアントを受け入れる | [MCP 認可サーバ](/ja/use-cases/mcp-authorization-server)。使うオプション: `WithClientIDMetadataDocuments`、`WithProtectedResources` | なし |
| 第 2 要素やステップアップを要求する | [MFA / ステップアップ](/ja/use-cases/mfa-step-up) | [`20-mfa-totp`](https://github.com/libraz/go-oidc-provider/tree/main/examples/20-mfa-totp)、[`23-step-up`](https://github.com/libraz/go-oidc-provider/tree/main/examples/23-step-up)、[`28-email-otp-recovery`](https://github.com/libraz/go-oidc-provider/tree/main/examples/28-email-otp-recovery) |
| パスワードの代わりに passkey でサインインさせる | [パスワードレス passkey](/ja/use-cases/passwordless-passkey)。使うオプション: `PrimaryPasskey` を指定した `WithLoginFlow` と `WithUI(op.SPAUI{...})`（組み込みの HTML ページでは WebAuthn の手順を実行できません）。フローに `PrimaryPassword` がなければ `WithUserStore` も必要です | [`29-passkey`](https://github.com/libraz/go-oidc-provider/tree/main/examples/29-passkey) |
| OP のトークンで API を守る | [API を守る](/ja/use-cases/resource-server) | [`36-resource-server`](https://github.com/libraz/go-oidc-provider/tree/main/examples/36-resource-server) |
| 既存のルータの配下に OP をマウントする | [ルータへのマウント](/ja/getting-started/mount) | [`36-resource-server`](https://github.com/libraz/go-oidc-provider/tree/main/examples/36-resource-server) |
| 本番で運用する | [本番投入チェックリスト](/ja/operations/go-live)、[鍵ローテーション](/ja/operations/key-rotation)、[ストレージの保守](/ja/operations/storage-maintenance)、[クライアントオンボーディングのパターン](/ja/use-cases/client-onboarding) | [`53-production-sql`](https://github.com/libraz/go-oidc-provider/tree/main/examples/53-production-sql) |
| bcrypt ハッシュのユーザを、リセットなしで移す | [bcrypt パスワードの移行](/ja/use-cases/legacy-passwords) | [`53-production-sql`](https://github.com/libraz/go-oidc-provider/tree/main/examples/53-production-sql) |

example 53 が複数の行に出てくるのは、本番に必要な部品を 1 つのプログラムにまとめているからです。ファイルから読む署名鍵と cookie 鍵、起動時の SQL スキーマの確認、SIGHUP で再読み込みするハンドラ、保持期間を過ぎたデータの掃除、bcrypt ハッシュを持つ既存の users テーブル、静的クライアントを同期するコマンド、グレースフルシャットダウンを含みます。既定は SQLite なので、DB サーバなしで動きます。実際の運用では、MySQL または PostgreSQL のドライバを開き、対応する SQL 方言（dialect）を SQL ストアに渡して切り替えます。

## 目的が表にないとき

- [ユースケース](/ja/use-cases/)は、すべての example と対応するページを、トピック別に並べています。
- [ガイド](/ja/concepts/)は、これから設定するオプションの背景として、OAuth と OIDC を 3 つの役割から説明します。
- [必須オプション](/ja/getting-started/required-options)は、`op.New` が起動を拒否する条件を示します。
- [リファレンス](/ja/reference/options)は、オプションごとの一覧です。
