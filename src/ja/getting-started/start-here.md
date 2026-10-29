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
| 最小構成の OP を動かす | [最小構成 OP](/ja/use-cases/minimal-op) | [`01-minimal`](https://github.com/libraz/go-oidc-provider/tree/main/examples/01-minimal) |
| 既存の users テーブルと DB を使う | [既存ユーザストアの投影](/ja/use-cases/byo-userstore)、[永続化（SQL）](/ja/use-cases/sql-store) | [`24-byo-userstore`](https://github.com/libraz/go-oidc-provider/tree/main/examples/24-byo-userstore)、[`53-production-sql`](https://github.com/libraz/go-oidc-provider/tree/main/examples/53-production-sql) |
| 自前の SPA からサインインする | [SPA / 対話画面のカスタマイズ](/ja/use-cases/spa-custom-interaction) | [`10-react-login`](https://github.com/libraz/go-oidc-provider/tree/main/examples/10-react-login)、[`17-spa-composite-store`](https://github.com/libraz/go-oidc-provider/tree/main/examples/17-spa-composite-store) |
| 第 2 要素やステップアップを要求する | [MFA / ステップアップ](/ja/use-cases/mfa-step-up) | [`20-mfa-totp`](https://github.com/libraz/go-oidc-provider/tree/main/examples/20-mfa-totp)、[`23-step-up`](https://github.com/libraz/go-oidc-provider/tree/main/examples/23-step-up)、[`28-email-otp-recovery`](https://github.com/libraz/go-oidc-provider/tree/main/examples/28-email-otp-recovery) |
| パスワードの代わりに passkey でサインインさせる | [パスワードレス passkey](/ja/use-cases/passwordless-passkey) | [`29-passkey`](https://github.com/libraz/go-oidc-provider/tree/main/examples/29-passkey) |
| OP のトークンで API を守る | [API を守る](/ja/use-cases/resource-server) | [`36-resource-server`](https://github.com/libraz/go-oidc-provider/tree/main/examples/36-resource-server) |
| 既存のルータの配下に OP をマウントする | [ルータへのマウント](/ja/getting-started/mount) | [`36-resource-server`](https://github.com/libraz/go-oidc-provider/tree/main/examples/36-resource-server) |
| 本番で運用する | [鍵ローテーション](/ja/operations/key-rotation)、[ストレージの保守](/ja/operations/storage-maintenance)、[クライアントオンボーディングのパターン](/ja/use-cases/client-onboarding) | [`53-production-sql`](https://github.com/libraz/go-oidc-provider/tree/main/examples/53-production-sql) |
| bcrypt ハッシュのユーザを、リセットなしで移す | [bcrypt パスワードの移行](/ja/use-cases/legacy-passwords) | [`53-production-sql`](https://github.com/libraz/go-oidc-provider/tree/main/examples/53-production-sql) |

example 53 が複数の行に出てくるのは、本番に必要な部品を 1 つのプログラムにまとめているからです。ファイルから読む署名鍵と cookie 鍵、起動時の SQL スキーマの確認、SIGHUP で再読み込みするハンドラ、保持期間を過ぎたデータの掃除、bcrypt ハッシュを持つ既存の users テーブル、static クライアントを同期するコマンド、graceful shutdown を含みます。既定は SQLite なので、DB サーバなしで動きます。実際の運用では、MySQL または PostgreSQL のドライバを開き、対応する dialect を SQL ストアに渡して切り替えます。

## 目的が表にないとき

- [ユースケース](/ja/use-cases/)は、すべての example と対応するページを、トピック別に並べています。
- [ガイド](/ja/concepts/)は、これから設定するオプションの背景として、OAuth と OIDC を 3 つの役割から説明します。
- [必須オプション](/ja/getting-started/required-options)は、`op.New` が起動を拒否する条件を示します。
- [リファレンス](/ja/reference/options)は、オプションごとの一覧です。
