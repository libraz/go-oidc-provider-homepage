---
title: 永続化（SQL）
description: database/sql アダプタで SQLite / MySQL / PostgreSQL を使い、追加型のスキーマ migration と定期的な retention GC を運用する。
pageClass: pg-use-cases-sql-store
---

# ユースケース — 永続化（SQL）

## OP は何を保存し、保存先はなぜ重要か

OP が保持する行のうち、OAuth / OIDC 仕様が **再起動越しに保持** することを要求するもの:

- **リフレッシュトークンチェーン**（RFC 6749 §6, RFC 9700 §4.14）— 失えば全ユーザのセッションが切れる。
- **登録クライアント**（DCR が ON なら OIDC Dynamic Client Registration 1.0 / RFC 7591、OFF なら静的シード）— 失えば全 RP が動かなくなる。
- **セッション**（OIDC RP-Initiated Logout 1.0）— ブラウザのログイン状態と RP-Initiated Logout の状態を再起動後も保持する。
- **同意グラント**（OIDC Core 1.0 §3.1.2.4）— 失えば再起動のたびに全ユーザに再同意を強いることになる。
- **監査 / introspection / revocation の shadow 行** — [Tokens](/ja/concepts/tokens) で説明したアクセストークン registry。

既定の `inmem` ストアは再起動で全てを失う点で、テスト・デモには十分ですが本番には不向きです。ライブラリは [`op/storeadapter/sql`](https://github.com/libraz/go-oidc-provider/tree/main/op/storeadapter/sql) を同梱しており、`database/sql` アダプタで **SQLite / MySQL 8.0+ / PostgreSQL 14+** を対象にします。CI のテストは MySQL 8.4 と PostgreSQL 16 に対して実行しています。MariaDB 10.5 以降は MySQL dialect で動作する見込みですが、CI のテストの対象外です。

> **ソース:**
> - [`examples/06-sql-store`](https://github.com/libraz/go-oidc-provider/tree/main/examples/06-sql-store) — SQLite クイックスタート（CGO 不要）。
> - [`examples/07-mysql-store`](https://github.com/libraz/go-oidc-provider/tree/main/examples/07-mysql-store) — 本番形プールを持つ MySQL。OP と in-process RP を組み合わせ、docker-compose スタックとして同梱。
> - [`examples/53-production-sql`](https://github.com/libraz/go-oidc-provider/tree/main/examples/53-production-sql) — 本番の構成を 1 か所にまとめた例。起動時のスキーマ検証、鍵ファイル、SIGHUP でのリロード、定期 GC、静的クライアントの同期、既存の users テーブルを扱います。

::: tip users テーブルがすでにある場合
アダプタのテーブルが保持するのはプロトコルのレコードだけです。ユーザは今の場所に置いたまま、その投影を OP に渡してください。配線は [既存ユーザストアの投影](/ja/use-cases/byo-userstore) にあります。その場合、下のコードで `storage.UserPasswords()` を渡している箇所に、その投影を渡します。
:::

## なぜサブモジュール

SQL アダプタは **別 Go モジュール** として公開されているので、明示的に追加するまで driver 依存（SQL driver、migration ライブラリ）は `go.sum` に混入しません:

```sh
go get github.com/libraz/go-oidc-provider/op/storeadapter/sql@latest
```

Redis アダプタと DynamoDB アダプタも、同じ理由で別モジュールです。

## アーキテクチャ

<figure class="fig">
  <div class="fig-head">アダプタ 1 つ、サブストアごとにテーブル 1 つ</div>
  <svg class="fig-svg" role="img" aria-labelledby="uc-sqlstore-title" viewBox="0 0 960 144" xmlns="http://www.w3.org/2000/svg">
    <title id="uc-sqlstore-title">OP は Store インタフェース越しに SQL ストアアダプタを呼び、アダプタが各サブストアを、既に運用しているデータベース内の専用テーブルへ永続化します。</title>
    <!-- provider -->
    <rect class="fg-box" x="32" y="24" width="272" height="96" rx="8"/>
    <text class="fg-m" x="48" y="52">op.Provider</text>
    <text class="fg-s" x="48" y="76">SQL について何も知らない</text>
    <text class="fg-mxs" x="48" y="100">Store インタフェース経由</text>
    <path class="fg-edge" d="M304,72 H344" marker-end="url(#fg-a)"/>
    <!-- adapter -->
    <rect class="fg-box fg-box--accent" x="344" y="24" width="272" height="96" rx="8"/>
    <text class="fg-m fg-accent" x="360" y="52">storeadapter/sql</text>
    <text class="fg-s" x="360" y="76">SQL を話すのはここだけ</text>
    <text class="fg-s" x="360" y="100">サブストアごとにテーブル 1 つ</text>
    <path class="fg-edge fg-edge--accent" d="M616,72 H656" marker-end="url(#fg-ac)"/>
    <!-- database -->
    <rect class="fg-box" x="656" y="24" width="272" height="96" rx="8"/>
    <text class="fg-t2" x="672" y="52">自社の SQL データベース</text>
    <text class="fg-mxs" x="672" y="76">oidc_* tables</text>
    <text class="fg-s" x="672" y="100">既に運用中のスキーマ</text>
  </svg>
  <figcaption class="fig-note">テーブル名に <code>oidc_</code> の接頭辞を付けているのは、既存のスキーマにそのまま同居させても衝突しないようにするためです。その上の層はスキーマの存在を知りません。</figcaption>
</figure>

[サブストア](/ja/concepts/glossary)はそれぞれ 1 つのテーブルに対応し、全部で 25 個です。推奨は、`Store.Migrations()` のファイルを migration ツールで適用してすべてのテーブルを作り（[既存 DB で最初のリクエストを受ける前に](#sql-migration-before-first-request)を参照）、使わないものは空のままにしておくことです。`schema/<dialect>/v1.sql` は同じ現行スキーマ全体を 1 ファイルにしたもので、開発用 DB 向けです。リリースごとの migration は任意のテーブルにも `ALTER` を行い、`Store.ValidateSchema` もすべてのテーブルを検証します。`op.New` 自体が構築時に確認するのは設定が使うテーブルだけで、足りなければその名前を挙げて止まります。そのため、設定していない機能のテーブルは起動時には存在しなくても構いません。既定の構成で必要なのは 13 個で、`op.New` が `oidc_users` を要求するのは、アダプタ自身の `Users()` か `UserPasswords()` を `op.WithUserStore` や `op.PrimaryPassword` に渡したときだけなので、自前のユーザストアを使えば要求せず（それでも作成してください。空のままです）、`op.WithAuthnLockoutStore` を使えば `oidc_authn_lockouts` も要求しません。空のデータベースに対して実行すれば、設定に必要なテーブルがエラーに一度に列挙されます。多くのテーブルは、それを使う機能を設定したときにだけ書き込まれますが、失効処理やトークン検査が設定にかかわらず参照する数個は、常に確認され、空のままのこともあります。

[`schema/TABLES.md`](https://github.com/libraz/go-oidc-provider/blob/main/op/storeadapter/sql/schema/TABLES.md) はテーブルごとのリファレンスです。冒頭で最小構成に必要なテーブルを挙げ、続いて各テーブルの `WithNaming` のキー、保持する内容、`op.New` が確認する条件、行が現れる条件、カラムを載せています。アダプタのソースから生成されており、モジュールに含まれるコピーは、実行しているリリースと一致します。組み込み側の `users` テーブルが再利用されない不透明な識別子をすでに持っていれば、カラムは増えません。OP は `store.UserStore` を通じてその subject を読み、その場合 `oidc_users` は空のままです。auto-increment の ID やメールアドレスしか持たないテーブルには、そうした列を 1 つ足します。[subject の選び方](/ja/use-cases/byo-userstore#subject-の選び方)を参照してください。

::: info 失効の書き込みは grant と同じトランザクションに入る
`oidc_grant_revocations` と `oidc_revoked_jtis` は、既定の `RevocationStrategyGrantTombstone` を支えます。`oidc_opaque_access_tokens` に書き込まれるのは、opaque 形式のアクセストークンを設定したときだけです。どちらのグループも、起点となる grant やリフレッシュの書き込みと同じトランザクションでコミットされるため、カスケードが途中で切れて「失効した grant の隣に、まだ引き換え可能なトークンが残る」状況にはなりません。

自前の `Store` を実装する場合に、どのサブストアを `nil` にできるかは別の規則です。[ストアバックエンドを自前実装する](/ja/use-cases/byo-store) を参照してください。
:::

## コード

```go
import (
  "context"
  databasesql "database/sql"
  _ "modernc.org/sqlite" // または MySQL / Postgres driver

  "github.com/libraz/go-oidc-provider/op"
  oidcsql "github.com/libraz/go-oidc-provider/op/storeadapter/sql"
)

db, err := databasesql.Open("sqlite", "file:op.db?_pragma=journal_mode(WAL)&_pragma=busy_timeout(5000)")
if err != nil { /* ... */ }

storage, err := oidcsql.New(db, oidcsql.SQLite()) // または oidcsql.MySQL() / oidcsql.Postgres()
if err != nil { /* ... */ }

// 開発用の簡易手段。本番では storage.Migrations() を migration ツールで適用する（後述）。
if err := storage.Migrate(context.Background()); err != nil {
  /* ... */
}

provider, err := op.New(
  op.WithIssuer("https://op.example.com"),
  op.WithStore(storage),
  op.WithKeyset(myKeyset),
  op.WithCookieKeys(myCookieKey),
  op.WithLoginFlow(op.LoginFlow{
    Primary: op.PrimaryPassword{Store: storage.UserPasswords()}, // oidc_users のユーザ。自前の投影でもよい
  }),
)
```

上の `Migrate` は開発用の簡易手段です。本番では、`Store.Migrations()` のファイルを自前の migration ツールで適用すると、プロセスの起動時に `op.New` がスキーマを確認します。設定が使わないテーブルも含めてすべてを検証したい deploy gate や CI では、あわせて `Store.ValidateSchema`（v1.5 以降）を実行してください。

開発用 DB やレビュー用の DDL は [`op/storeadapter/sql/schema/<dialect>/v1.sql`](https://github.com/libraz/go-oidc-provider/tree/main/op/storeadapter/sql/schema)（`sqlite`、`mysql`、`postgres`）から取得します。`WithTablePrefix` や `WithNaming` でテーブル名を変えている場合は `storage.Schema()` を使います。スキーマの確認はカタログを読むだけで、作成・変更・削除は一切行いません。そのため OP が接続する DB ロールに `CREATE` 権限は要りません。テーブルが無ければ `oidcsql: schema for <table> is missing`、参照 DDL が定義するカラムが無ければ `... is missing required columns: <names>` で失敗します。後のリリースで追加されたカラムなら、続けて `; apply migration <file>` が付きます。組み込み側が足したカラムは許容され、カラムの型は確認しません。テーブルが無い場合は、作り方を示す 1 行が最後に付き、確認した範囲（PostgreSQL では接続の `search_path` のスキーマ、MySQL では既定のデータベース）も示されます。テーブル名を変えている場合、この行は `Store.Schema()` を案内します。同梱の `v1.sql` が作るのは既定名のテーブルだからです。migration を飛ばしても、負荷のかかった状態でクエリエラーとして現れるのではなく、起動時に止まります。欠落は 1 つのエラーに 1 行ずつすべて並ぶので、1 回の実行で残りの migration 全体が分かります。

MySQL の DSN には既定のデータベースを含めてください。含めないと、すべてのテーブルが欠けているように見えます。

::: tip マイグレーション
本番の経路は、`Store.Migrations()` を migration ツールで適用することです。`Migrate` と `Schema()` は開発用の簡易手段です。`Store.Migrate(ctx)` は、アクティブな dialect 用の同梱 `CREATE TABLE IF NOT EXISTS` を実行したあと、`ValidateSchema` を実行し、テーブルや必須カラムの欠落を検出すると失敗します。既存テーブルは変更しないので、新しい開発用 DB 向けです。既存環境では、先に migration ファイルを自前の migration ツールで適用してください。適用しないと、`Migrate` は不足カラム名を挙げてエラーで止まります。`Schema()` は現在の DDL を文字列で返すので、レビューに使えます。スキーマファイルは [`op/storeadapter/sql/schema/`](https://github.com/libraz/go-oidc-provider/tree/main/op/storeadapter/sql/schema) に embed されています。
:::

## 既存 DB で最初のリクエストを受ける前に {#sql-migration-before-first-request}

SQL は `op/storeadapter/sql/schema/migrations/<dialect>/` にあり、リリースごとに golang-migrate 形式で 1 ファイルです。`000001_v1.0.0.up.sql` が v1.0.0 のスキーマを作り、以降の `000006_v1.5.0.up.sql` までが 1 リリース分の変更を適用します。各リリースの内容は [`schema/MIGRATIONS.md`](https://github.com/libraz/go-oidc-provider/blob/main/op/storeadapter/sql/schema/MIGRATIONS.md) にあります。`Store.Migrations()`（v1.5 以降）は、アクティブな dialect のファイルを、`WithTablePrefix` / `WithNaming` のテーブル名を適用した `fs.FS` として返します。

```go
src, err := iofs.New(storage.Migrations(), ".")
if err != nil { /* ... */ }
// x-migrations-table で、OP のバージョン履歴をアプリケーションのものと分けます。
databaseURL := "postgres://user:pass@db/app?x-migrations-table=oidc_schema_migrations"
m, err := migrate.NewWithSourceInstance("iofs", src, databaseURL)
if err != nil { /* ... */ }
err = m.Up()
```

OP のファイルとアプリケーション自身の migration は、どちらも 1 から採番されます。両方を 1 つのテーブルに記録するツールでは、後から適用する側が適用済み、または順序違反に見えてしまいます。OP には専用のバージョンテーブルを用意してください(ファイルをディスクから読むツールでは、専用のディレクトリも用意します)。

- **golang-migrate**: 上の `x-migrations-table` URL パラメータを使います。`WithInstance` でドライバを組み立てる場合は `Config.MigrationsTable` です。`migrate force N` はそのテーブルだけを対象にするので、アプリケーションの履歴には触れません。
- **goose**: OP のファイルを専用のディレクトリに置き、`goose -table oidc_goose_db_version ...` で実行します。
- **Flyway**: OP のファイルには、別の `table` と別の `locations` を使います。

Atlas を含む詳細は [`schema/MIGRATIONS.md`](https://github.com/libraz/go-oidc-provider/blob/main/op/storeadapter/sql/schema/MIGRATIONS.md) にあります。

- **既存の DB** は、最後に適用したリリースをまず記録し、それより後のファイルだけを適用します。golang-migrate では、v1.3.0 で作成した DB は OP のバージョンテーブルに対して `migrate force 4` を実行してから `migrate up` で v1.4.0 以降を適用します。
- **`v1.sql`、`Schema()`、`Migrate`（開発用の簡易手段）で作成した DB** は最新のスキーマを持ちますが、バージョンの記録がありません。migration ツールへ渡す前に、最新の migration（`migrate force N`。N は番号が最大のファイル。OP 専用のバージョンテーブルに対して実行します）として記録してください。記録しないと、ツールが最初のファイルから適用し直します。最初から migration ツールを使う予定なら、`Migrations()` から DB を作成してください。
- **MySQL** では、各ファイルが複数の statement を含むため、golang-migrate の DSN に `multiStatements=true` が必要です。
- **Atlas** は、`atlas migrate hash` で `atlas.sum` を作成したあと、`format=golang-migrate` でファイルを読みます。
- **goose** は、各ファイルをコピーして先頭に `-- +goose Up` を足します。
- **Flyway** は、各ファイルを `V<N>__vX_Y_Z.sql` にリネームします。
- **その他のツール**は、ファイルを番号順に適用します。down ファイルはありません。

PostgreSQL で `public` 以外のスキーマを使う場合、アダプタは接続の `search_path` でテーブルを解決し、スキーマ確認もクエリと同じ `search_path` をたどります。DSN か接続の `search_path` に OP のスキーマを含めてください（例: `search_path=oidc`）。`WithTablePrefix` や `WithNaming` に渡す名前は単なる識別子で、スキーマ修飾はしません。インデックス名にはテーブル名が含まれるため、長い接頭辞や名前でインデックス名が識別子の長さの上限を超えると、構築時に失敗します。

カラムが欠けている場合、スキーマの確認は適用すべきファイルを示します。リファレンス DDL のインデックスが無いテーブルでも失敗します。照合はインデックス名ではなく先頭カラムで行います。既存の MySQL / MariaDB が自力では取り込めないのは、このインデックスです。`CREATE TABLE` の中で宣言されているため、既存テーブルに加わるのは migration ファイルを適用したときだけです。MySQL / MariaDB の識別子カラムに必要な `MODIFY ... COLLATE utf8mb4_bin` の文も、同じファイルに含まれます。MySQL の既定の照合順序は大文字小文字とアクセント記号を区別しないため、適用しないと `PutUserWithPassword("Alice", ...)` が既存の `alice` の行を上書きし、`GetClient("MYAPP")` が `myapp` に解決されてしまいます。識別子カラムの照合順序が `utf8mb4_bin` でも `utf8mb4_0900_bin` でもなければ確認は失敗し、カラムとファイルを示します。既存の値が binary 照合順序で衝突すると `MODIFY` は失敗し、整理すべき行がエラーに示されます。SQLite と PostgreSQL はもともとバイト単位で比較します。

既存 DB の更新を新しい `v1.sql` の実行だけに任せないでください。

カラムの性質から、ロールアウトの規則は 2 つあります。

- **MFA テーブル。** `oidc_totp_secrets` と `oidc_email_otps` に、旧 writer と現行 writer を同時に向けないでください。旧 writer は更新から `row_version` を外し、compare-and-swap の手順を迂回します。旧 writer を止め、カラムを追加して検証してから、現行 writer だけを起動します。
- **認可ごとの状態と失効のカラム。** カラムが存在すれば、旧 writer と現行 writer を並行して動かせます。旧バイナリは `authorization_recorded` を 0 のままにし、現行バイナリはその行を grant から解決するためです。差が残るのは 1 点だけです。旧ノードは `access_revoked_at` を読まないので、全ノードが現行バイナリになるまでは、リフレッシュトークン 1 つの失効で grant が失効した JWT アクセストークンが、旧ノードでは検証を通ります。

ロールアウトの全体の順序は [ストレージの保守](/ja/operations/storage-maintenance) にまとめています。

## テーブル名を差し替える

同梱テーブルの名前は、既定では `oidc_clients`、`oidc_refresh_tokens` のように `oidc_` 接頭辞が付きます。既に `clients` テーブルを持つ DB に OP を組み込みたい場合や、社内規約が `oidc_` 接頭辞を許さない場合は、`oidcsql.WithTablePrefix` と `oidcsql.WithNaming` で OP 内部レコードの物理テーブル名を差し替えられます。アダプタは物理名を SQL 標準の識別子文法で検証し、同梱 DDL を書き換え、すべてのクエリを差し替え後のテーブルに対して組み立てます。そのため `Schema()` / `Migrate()` と実行時クエリは常に一致します。

すべてのテーブルの `oidc_` 接頭辞をまとめて置き換えるには、`oidcsql.WithTablePrefix` を使います。

```go
storage, err := oidcsql.New(db, oidcsql.Postgres(), oidcsql.WithTablePrefix("auth_"))
// oidc_clients は auth_clients に、oidc_refresh_tokens は auth_refresh_tokens になります
```

個別のテーブルだけを差し替えるには `WithNaming` を渡します。列挙した種別については、接頭辞付きの既定名より `WithNaming` の指定が優先されます。

```go
storage, err := oidcsql.New(db, oidcsql.Postgres(), oidcsql.WithNaming(map[string]string{
  "clients":             "auth_clients",
  "refresh_tokens":      "auth_refresh_tokens",
  "authorization_codes": "auth_codes",
  // ...必要なだけ差し替え可能。指定しない種別は oidc_ 既定のまま。
}))
```

map のキーは物理名ではなく論理的なレコード種別です。`oidcsql.New` が受け付けるのは次の 25 個です。

| 区分 | 論理キー |
|---|---|
| クライアントと grant | `clients`、`grants`、`authorization_codes`、`refresh_tokens` |
| アクセストークン | `access_tokens`、`opaque_access_tokens` |
| 失効 | `grant_revocations`、`revoked_jtis` |
| ブラウザ側の状態 | `sessions`、`interactions` |
| PAR と再利用検出マーカ | `par_records`、`consumed_jtis` |
| ユーザ | `users` |
| 動的登録 | `initial_access_tokens`、`registration_access_tokens` |
| OP メタデータ | `op_metadata` |
| デバイスフローと CIBA | `device_codes`、`ciba_requests` |
| 認証器の factor | `totp_secrets`、`passkeys`、`recovery_codes`、`email_otps`、`authn_lockouts` |
| Shared Signals | `ssf_streams`、`ssf_events` |

未知のキーを渡すと `oidcsql.New` が即座にエラーを返すので、タイポは最初のクエリではなく構築時に検出できます。

解決後の物理テーブル名はすべて相互に異なる必要があります。2 つの論理ストアが同じテーブルへ map される場合や、override が未指定の既定テーブル名と衝突する場合、`oidcsql.New` は構築時に失敗します。スキーマの書き換えは、同梱 DDL にある既定の `oidc_` テーブル名を、長い名前から順に部分文字列として 1 回の走査で置き換えます。テーブル名を含むインデックス名（`idx_oidc_access_tokens_expires_at` など）が、名前を変えたテーブルに追従するのはこのためです。

> **ソース:** [`examples/25-byo-table-names`](https://github.com/libraz/go-oidc-provider/tree/main/examples/25-byo-table-names) は 25 テーブルすべてを `auth_` 接頭辞へ差し替え、`sqlite_master` から読み戻して書き換えが効いたことを確認しています。

::: warning 差し替えられるのはテーブル名のみ、カラム名は不可
`WithTablePrefix` と `WithNaming` が書き換えるのはテーブル名だけです。カラム構成はアダプタが所有しており固定です。カラム名まで自由にしたい場合（reshape できない既存スキーマ、暗号化カラム、共有テーブルなど）は、同梱アダプタを使わず `store` インターフェースを自分で実装してください。[ストアバックエンドを自前実装する](/ja/use-cases/byo-store) を参照。
:::

## MySQL プールサイズ

[`examples/07-mysql-store`](https://github.com/libraz/go-oidc-provider/tree/main/examples/07-mysql-store) は本番形の DSN を示します:

```go
db, err := databasesql.Open("mysql",
  "oidc:secret@tcp(mysql:3306)/op?parseTime=true&charset=utf8mb4&loc=UTC")
db.SetMaxOpenConns(50)
db.SetMaxIdleConns(10)
db.SetConnMaxLifetime(30 * time.Minute)
db.SetConnMaxIdleTime(5 * time.Minute)
```

アダプタはプールを調整しないので、上限は組み込み側で決めます。

`charset=utf8mb4` は維持してください。4 バイト UTF-8（絵文字、CJK 拡張）を claim 値で切り詰めずに往復させるためです。

DSN の connection collation は、カラムに明示された `utf8mb4_bin` の定義を置き換えません。既存の MySQL / MariaDB では、[上の migration の節](#sql-migration-before-first-request)の `MODIFY` 文を別途適用してください。

## ユーザ名 + password による認証情報

SQL アダプタは `store.UserPasswordStore`（inmem リファレンスアダプタと同じインターフェース）を実装するので、組み込みの [`op.PrimaryPassword`](/ja/use-cases/mfa-step-up) Step を SQL バックエンドに対してそのまま組み込めます。glue コードは不要です:

```go
flow := op.LoginFlow{
  Primary: op.PrimaryPassword{Store: storage.UserPasswords()},
}

provider, err := op.New(
  /* ... */
  op.WithLoginFlow(flow),
)
```

スキーマは `oidc_users` に 2 つのカラムを追加します。ユーザ名検索用の一意インデックス（`FindByUsername` が利用）と、PHC 形式のハッシュを保持する `password_hash` カラム（`ReadPasswordHash` が読み出す）です。

ハッシュ符号化は組み込み側の責務です — 補助の writer `*sql.Store.PutUserWithPassword(ctx, user, username, hash)` は `op.HashPassword`（argon2id、ライブラリ既定値）が返したハッシュを受け取り、`PutUser` と同じ upsert を経由します:

```go
hash, _ := op.HashPassword("demo")
_ = storage.PutUserWithPassword(ctx, &store.User{
  Subject: "demo-user",
  Claims:  map[string]any{"name": "Demo User"},
}, "demo", hash)
```

ユーザ名を空文字、ハッシュを `nil` にして渡すと認証情報を消去できます — passkey 専用に移行したユーザを扱うときに便利です。

`ReadPasswordHash` は subject が未知の場合と、行は存在するが password を持たない場合の両方で `store.ErrNotFound` を返すので、`LoginFlow` 側はどちらの場合も user enumeration 攻撃に対して安全な応答を返せます。

`oidc_users` はアダプタ自身の users テーブルで、ユーザが別の場所にある場合は空のままです。`op.WithStore` に渡した `store.Store` がユーザの参照元になることはなく、このアダプタのテーブルが使われるのは、`Users()` を `op.WithUserStore` に渡した場合（passkey のみなど `PrimaryPassword` のないフロー）か、`UserPasswords()` を `op.PrimaryPassword` に渡した場合だけです。`op.PrimaryPassword{Store: ...}` に自前の `store.UserPasswordStore` を渡せば、claim もそのストアから読まれ、同梱のテーブルには書き込まれません。[自前のユーザストア](/ja/use-cases/byo-userstore) を参照してください。

## session の耐久性

SQL アダプタの session ストアは、セッションが再起動後も残ることを報告します。そのため `op.WithSessionDurabilityPosture` を指定しなくても、`op.New` は session 耐久性の方針（バックチャネルログアウトの `bcl.no_sessions_for_subject` 監査イベントに付くラベル）を durable と判断します。SQLite の `:memory:` は durable ではないため、開発用に限ってください。推論を上書きしたい場合は、方針を明示的に宣言します。

## Contract test ハーネス

`inmem` を検査する同じ contract test suite (`op/store/contract`) が、SQL アダプタに対しても `go test -tags=testcontainers` で testcontainers-go 経由の実 MySQL / Postgres を起動して実行されます。「SQL アダプタは `Store` interface を実装する」というライブラリの主張は、モックではなく実エンジンに対して検証されたものです。

固定しているイメージ（`mysql:8.4`、`postgres:16-alpine`）は、`examples/07-mysql-store` および `examples/09-redis-volatile` の docker-compose スタックが使うエンジンマトリクスと揃えてあるので、アダプタレベルと example レベルの統合検証で同じ組み合わせを共有できます。

## retention GC をスケジュールする

SQL アダプタは、期限切れの行をすべてリクエスト経路で削除するわけではありません。アプリケーションの cron、leader election した worker、または別の保守スケジューラから `(*oidcsql.Store).GC(ctx, cutoff)` を呼び出します。

```go
cutoff := time.Now().UTC().Add(-15 * time.Minute) // 短い調査用猶予を残す
stats, err := storage.GC(ctx, cutoff)
if err != nil {
  return err
}
log.Printf("oidc GC removed %d rows", stats.Total())
```

`GC` を 1 回呼ぶと 9 つのテーブルを sweep し、`oidcsql.GCStats` がそれぞれの削除件数を返します。対象は、期限切れの認可コード、PAR、interaction、session、refresh token ローテーション履歴、access token registry の row、opaque access token、grant revocation（tombstone と失効済み `jti` の denylist）、consumed `jti` のマーカー（`ConsumedJTIs`）です。実行する replica は 1 つで足ります。複数の replica で並行して sweep しても、`DELETE` は冪等で互いの作業を繰り返すだけなので安全です。HTTP ルートの背後には置かないでください。sweep は 1 テーブルの期限切れ row を 1 文で削除するため、backlog が大きい場合の初回 sweep はオフピークに実行してください。refresh sweep は grant 配下の refresh token がすべて有効期限を過ぎるまで履歴を保持し（grant ごとの anti-join なので、大きなテーブルでは最も重い処理です）、row 自体を残す場合でも predecessor 自身の期限を過ぎた sealed retry-response blob を消します。blob の消去は row 件数に加算されません。過去の cutoff は猶予期間を残し、`time.Now()` はその時点ですでに期限切れのものを回収します。アダプタはバックグラウンド GC goroutine も timer も起動しないため、呼び出しのスケジュールと監視は組み込み側が担当します。自前の goroutine でループさせるなら、`storage.RunGC(ctx, time.Hour, report)`（v1.5 以降）が即座に 1 回 sweep し、その後は `ctx` が終わるまで interval ごとに sweep して、各 sweep の `GCStats` とエラーを `report` に渡します。`GCStats`、所要時間、エラー、各テーブルの残量を記録し、sweep の停止を検知できるようにしてください。access token、opaque token、grant revocation の各サブストアは、単独のテーブルを別のスケジュールで回収したい場合のために独自の `GC` メソッドを持ち続けています。device code と CIBA の row は insert 経路で期限切れが排除されます。それ以外のテーブルは sweep の対象外です。email OTP のコードは subject ごとに上書きされ、Shared Signals のイベントは同機能の worker が削除し、クライアント、ユーザ、認証要素のレコード、ロックアウトのカウンタ、登録トークンは、各 store 自身の削除で消えます。

## いつ Redis を載せるか

Hot データ（interaction、およびキャッシュ消失後の再ログインを許容するなら session）は生成と陳腐化のサイクルが速く、永続 DB に載せるとテーブルが肥大化します。次ページの [Hot / Cold + Redis](/ja/use-cases/hot-cold-redis) で、永続サブストアを SQL に保ったまま揮発サブストアを Redis にルーティングする方法を示します。
