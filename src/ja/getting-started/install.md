---
title: インストール
description: Go モジュールに go-oidc-provider を追加する。
---

# インストール

## Go モジュールに追加する

`go version` で Go のバージョンを確認してください。本モジュールには Go 1.26.0 以上が必要です。

アプリケーションの `go.mod` があるディレクトリでコマンドを実行します。既存の Go モジュールに追加する場合は、次のようにします。

```sh
go get github.com/libraz/go-oidc-provider@v1.6.0
```

新しいプロジェクトで使う場合は、先にディレクトリを作り、Go モジュールを初期化します。

```sh
mkdir my-oidc-provider
cd my-oidc-provider
go mod init example.com/my-oidc-provider
go get github.com/libraz/go-oidc-provider@v1.6.0
```

`example.com/my-oidc-provider` は仮のモジュールパスです。モジュールを公開するときは、自分のリポジトリのパスに置き換えてください。

SQL / Redis / DynamoDB のストアアダプタサブモジュールを使う場合は、同じタグに揃えてください:

```sh
go get github.com/libraz/go-oidc-provider/op/storeadapter/sql@v1.6.0
go get github.com/libraz/go-oidc-provider/op/storeadapter/redis@v1.6.0
go get github.com/libraz/go-oidc-provider/op/storeadapter/dynamodb@v1.6.0
```

本モジュールは **Go 1.26.0 以上**を要求します（`go.mod` は `go 1.26.0` を宣言）。リリースは `toolchain go1.27.5` に固定してビルド・テストしています。この指定は利用者のビルドには及びません。標準ライブラリの最新のセキュリティ修正が入った Go 1.26.12、1.27.5、またはそれ以降でビルドしてください。

## パッケージとサブモジュール

| import パス | import するタイミング |
|---|---|
| `github.com/libraz/go-oidc-provider/op` | 常に。公開 API です。 |
| `github.com/libraz/go-oidc-provider/op/storeadapter/inmem` | 参考実装、開発、テスト用のストア。メインモジュールに含まれます。 |
| `github.com/libraz/go-oidc-provider/op/storeadapter/sql` | SQLite / MySQL / Postgres 用の永続ストア。サブモジュールなので、使うまで DB ドライバは `go.sum` に入りません。 |
| `github.com/libraz/go-oidc-provider/op/storeadapter/redis` | 揮発性サブストア（セッション、interaction、消費済み JTI）。`composite` 経由で永続ストアと組み合わせます。サブモジュール。 |
| `github.com/libraz/go-oidc-provider/op/storeadapter/dynamodb` | DynamoDB 用ストア。サブモジュールなので、使うまで AWS SDK は `go.sum` に入りません。 |
| `github.com/libraz/go-oidc-provider/op/storeadapter/composite` | Hot / Cold 分離。永続サブストアと揮発サブストアを別々のバックエンドに振り分けます。メインモジュールに含まれます。 |

::: tip サブモジュール
SQL、Redis、DynamoDB のアダプタは Go サブモジュールとして公開しています。実際に使うモジュールだけがドライバや AWS SDK の依存を持ちます。
:::

## 安定性

バージョン番号の付け方は Semantic Versioning に沿っていますが、1 点だけ違います。マイナーリリースに、安定 API の破壊的変更が入ることがあります。[`CHANGELOG.md`](https://github.com/libraz/go-oidc-provider/blob/main/CHANGELOG.md) はその項目に **BREAKING** と付けて対処方法を示すので、新しいマイナーバージョンに移る前に該当の節を読んでください。

v1.6.0 で削除された公開シンボルはありませんが、v1.5.0 で通っていた設定、リクエスト、保存済みのレコード、独自ストアが拒否されることがあります。デプロイの前に、v1.6.0 の節の冒頭にある更新手順を順に確認してください。デプロイ前の準備、独自ストア、設定、クライアント開発者から見える変化、運用の順に並んでいます。

SQL アダプタを使っている場合は、新しいリリースを動かす前に、`Store.Migrations()` の migration ファイル（説明は [`MIGRATIONS.md`](https://github.com/libraz/go-oidc-provider/blob/main/op/storeadapter/sql/schema/MIGRATIONS.md)）を適用してください。適用は migration ツールで行うか、デプロイのジョブから `Store.Migrate(ctx)` を 1 回呼びます。`Migrate` は同じファイルを順に適用し、golang-migrate 互換のバージョンテーブルに進捗を記録します。`Store.Schema()` は現行の完全なスキーマを返す参照用です。設定が使うテーブルに必要な列がなければ `op.New` が起動を拒否します。

godoc が `Experimental:` で始まるシンボルは、安定 API ではありません。現在の一覧は生成済みの [experimental API の一覧](https://github.com/libraz/go-oidc-provider/blob/main/api/experimental.txt) にあります。現在の対象は Grant Management（`op.GrantManagementAction` と `op.WithGrantManagement`）、Client ID Metadata Document（`op.WithClientIDMetadataDocuments`）、JWT bearer grant と token exchange の ID-JAG プロファイル、Shared Signals で配信する RISC のイベント型（`op.AccountDisabled` など）です。いずれも、通信形式がまだ変わり得るドラフト段階の仕様に従っているためです。

それ以外はすべて安定 API です。ログインとインタラクションの面（`op.LoginFlow`、`op.WithLoginFlow`、`op.WithInteractions`、`op.WithUI` と `op.HTMLUI`・`op.SPAUI`・`op.DriverUI`、`op/interaction` パッケージ）と、DynamoDB アダプタ（`op/storeadapter/dynamodb`）も含まれます。

## 次へ

- [最小構成 OP](/ja/getting-started/minimal): `go run` で動く OP を約 30 行で書きます。
- [必須オプション](/ja/getting-started/required-options): `op.New` が必ず求めるものと、欠けると起動を拒否するもの。
- [ルータへのマウント](/ja/getting-started/mount): `net/http`、`chi`、`gin` への載せ方。
