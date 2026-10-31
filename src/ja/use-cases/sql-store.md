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

既定の `inmem` ストアは再起動で全てを失う点で、テスト・デモには十分ですが本番には不向きです。ライブラリは [`op/storeadapter/sql`](https://github.com/libraz/go-oidc-provider/tree/main/op/storeadapter/sql) を同梱しており、`database/sql` アダプタで **SQLite / MySQL 8.0+ / PostgreSQL 14+** を対象にします。

> **ソース:**
> - [`examples/06-sql-store`](https://github.com/libraz/go-oidc-provider/tree/main/examples/06-sql-store) — SQLite クイックスタート（CGO 不要）。
> - [`examples/07-mysql-store`](https://github.com/libraz/go-oidc-provider/tree/main/examples/07-mysql-store) — 本番形プールを持つ MySQL。OP と in-process RP を組み合わせ、docker-compose スタックとして同梱。
> - [`examples/53-production-sql`](https://github.com/libraz/go-oidc-provider/tree/main/examples/53-production-sql) — 本番の構成を 1 か所にまとめた例。起動時のスキーマ検証、鍵ファイル、SIGHUP でのリロード、定期 GC、静的クライアントの同期、既存の users テーブルを扱います。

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

サブストアはそれぞれ 1 つのテーブルに対応し、全部で 23 個です。`ValidateSchema` が起動時にすべてを確認するため、どのテーブルも存在している必要がありますが、多くは、それを使う機能を設定したときにだけ書き込まれます。設定が触れないテーブルは空のままです。作成して、そのままにしてください。

| コードを発行するすべての構成で書き込まれる | 設定したとき、またはその事象が起きたときだけ書き込まれる |
|---|---|
| `oidc_clients`、`oidc_op_metadata`、`oidc_grants`、`oidc_authorization_codes`、`oidc_sessions`、`oidc_interactions` | リフレッシュトークン、失効の tombstone（トークンや grant を失効させたとき）、opaque アクセストークン、JTI レジストリ、PAR、replay 集合（JAR、`private_key_jwt`、DPoP）、動的登録、デバイスフロー、CIBA、`oidc_users`、認証器のテーブル |

[`schema/TABLES.md`](https://github.com/libraz/go-oidc-provider/blob/main/op/storeadapter/sql/schema/TABLES.md) はテーブルごとのリファレンスです。`WithNaming` のキー、テーブルが保持する内容、OP がそのテーブルを使うようになるオプションや手順、カラムを載せています。アダプタのソースから生成されており、モジュールに含まれるコピーは、実行しているリリースと一致します。組み込み側の `users` テーブルにカラムは増えません。OP は `store.UserStore` を通じて、そこから安定した subject を読み、その場合 `oidc_users` は空のままです。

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

if err := storage.Migrate(context.Background()); err != nil {
  /* ... */
}

provider, err := op.New(
  op.WithIssuer("https://op.example.com"),
  op.WithStore(storage),
  op.WithKeyset(myKeyset),
  op.WithCookieKeys(myCookieKey),
  op.WithLoginFlow(op.LoginFlow{
    Primary: op.PrimaryPassword{Store: storage.UserPasswords()},
  }),
)
```

上の `Migrate` は開発用の経路です。本番では、DDL を自前の migration ツールで適用し、プロセスは起動時に確認だけを行います。

```go
if err := storage.ValidateSchema(ctx); err != nil {
  log.Fatal(err) // テーブルかカラムが無い: migration が実行されていない
}
```

DDL は [`op/storeadapter/sql/schema/<dialect>/v1.sql`](https://github.com/libraz/go-oidc-provider/tree/main/op/storeadapter/sql/schema)（`sqlite`、`mysql`、`postgres`）から取得します。`WithNaming` でテーブル名を変えている場合は `storage.Schema()` を使います。`ValidateSchema` はカタログを読むだけで、作成・変更・削除は一切行いません。そのため OP が接続する DB ロールに `CREATE` 権限は要りません。テーブルが無ければ `oidcsql: schema for <table> is missing`、リリースをまたいで形が変わったテーブルに必須カラムが無ければ `... is missing required columns: <names>; apply the <release> section of schema/MIGRATIONS.md` で失敗します。migration を飛ばしても、負荷のかかった状態でクエリエラーとして現れるのではなく、起動時に止まります。

::: tip マイグレーション
`Store.Migrate(ctx)` は、アクティブな dialect 用の同梱 `CREATE TABLE IF NOT EXISTS` を実行したあと、`ValidateSchema` を実行し、テーブルや必須カラムの欠落を検出すると失敗します。既存テーブルは変更しないので、新しい DB や開発環境向けです。既存環境では、先に [`schema/MIGRATIONS.md`](https://github.com/libraz/go-oidc-provider/blob/main/op/storeadapter/sql/schema/MIGRATIONS.md) の `ALTER` 文を自前の migration ツールで適用してください。適用しないと、`Migrate` は不足カラム名を挙げてエラーで止まります。`Schema()` は現在の DDL を文字列で返すので、レビューや migration ツールへの投入に使えます。スキーマファイルは [`op/storeadapter/sql/schema/`](https://github.com/libraz/go-oidc-provider/tree/main/op/storeadapter/sql/schema) に embed されています。
:::

## 既存 DB で最初のリクエストを受ける前に {#sql-migration-before-first-request}

[`schema/MIGRATIONS.md`](https://github.com/libraz/go-oidc-provider/blob/main/op/storeadapter/sql/schema/MIGRATIONS.md) には、スキーマを変更したリリースごとに 1 つのセクションがあり、各セクションに SQLite、MySQL / MariaDB、PostgreSQL 用の statement が載っています。DB を作成した、または最後に migration したリリースを確認し、それより後のセクションをすべて、お使いのエンジン用に、新しいバイナリを起動する前に順番に適用します。カラムの型はエンジンごとに異なるため、自分で書かずに statement をコピーし、物理名は `WithNaming` で選んだものに置き換えてください。

カラムが欠けている場合、`ValidateSchema` は適用すべきセクションを示します。インデックスと照合順序は確認しません。既存の MySQL / MariaDB が自力では取り込めないのは、この 2 つです。

- **インデックス。** SQLite と PostgreSQL は、DDL が独立した `CREATE INDEX IF NOT EXISTS` を使うため、`Migrate()` で新しいインデックスを取り込みます。MySQL と MariaDB はインデックスを `CREATE TABLE` の中で宣言するので、既存テーブルに加わるのは、`MIGRATIONS.md` の `ALTER TABLE ... ADD INDEX` を適用したときだけです。
- **照合順序。** MySQL と MariaDB には、`oidc_users.username`、`oidc_clients.id`、およびすべての `client_id` と `subject` カラムに対する `MODIFY ... COLLATE utf8mb4_bin` の文が必要です。MySQL の既定の照合順序は大文字小文字とアクセント記号を区別しないため、適用しないと `PutUserWithPassword("Alice", ...)` が既存の `alice` の行を上書きし、`GetClient("MYAPP")` が `myapp` に解決されてしまいます。大文字小文字やアクセントだけが異なる識別子を登録する前に適用してください。既存の値が binary 照合順序で衝突すると `MODIFY` は失敗し、整理すべき行がエラーに示されます。SQLite と PostgreSQL はもともとバイト単位で比較します。

既存 DB の更新を新しい `v1.sql` の実行だけに任せないでください。

カラムの性質から、ロールアウトの規則は 2 つあります。

- **MFA テーブル。** `oidc_totp_secrets` と `oidc_email_otps` に、旧 writer と現行 writer を同時に向けないでください。旧 writer は更新から `row_version` を外し、compare-and-swap の手順を迂回します。旧 writer を止め、カラムを追加して検証してから、現行 writer だけを起動します。
- **認可ごとの状態と失効のカラム。** カラムが存在すれば、旧 writer と現行 writer を並行して動かせます。旧バイナリは `authorization_recorded` を 0 のままにし、現行バイナリはその行を grant から解決するためです。差が残るのは 1 点だけです。旧ノードは `access_revoked_at` を読まないので、全ノードが現行バイナリになるまでは、リフレッシュトークン 1 つの失効で grant が失効した JWT アクセストークンが、旧ノードでは検証を通ります。

ロールアウトの全体の順序は [ストレージの保守](/ja/operations/storage-maintenance) にまとめています。

## テーブル名を差し替える

同梱テーブルの名前は `oidc_clients`、`oidc_refresh_tokens` のように `oidc_` 接頭辞で固定されています。既に `clients` テーブルを持つ DB に OP を組み込みたい場合や、社内規約が `oidc_` 接頭辞を許さない場合は、`oidcsql.WithNaming` で OP 内部レコードの物理テーブル名を任意に差し替えられます。アダプタは物理名を SQL 標準の識別子文法で検証し、同梱 DDL を書き換え、すべてのクエリを差し替え後のテーブルに対して組み立てます。そのため `Schema()` / `Migrate()` と実行時クエリは常に一致します。

```go
storage, err := oidcsql.New(db, oidcsql.Postgres(), oidcsql.WithNaming(map[string]string{
  "clients":             "auth_clients",
  "refresh_tokens":      "auth_refresh_tokens",
  "authorization_codes": "auth_codes",
  // ...必要なだけ差し替え可能。指定しない種別は oidc_ 既定のまま。
}))
```

map のキーは物理名ではなく論理的なレコード種別です。`oidcsql.New` が受け付けるのは次の 23 個です。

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

未知のキーを渡すと `oidcsql.New` が即座にエラーを返すので、タイポは最初のクエリではなく構築時に検出できます。

解決後の物理テーブル名はすべて相互に異なる必要があります。2 つの論理ストアが同じテーブルへ map される場合や、override が未指定の既定テーブル名と衝突する場合、`oidcsql.New` は構築時に失敗します。スキーマ書き換えは exact-name ベースなので、`clients` の override が `client_secrets` のような部分文字列を誤って書き換えることもありません。

> **ソース:** [`examples/25-byo-table-names`](https://github.com/libraz/go-oidc-provider/tree/main/examples/25-byo-table-names) は 23 テーブルすべてを `auth_` 接頭辞へ差し替え、`sqlite_master` から読み戻して書き換えが効いたことを確認しています。

::: warning 差し替えられるのはテーブル名のみ、カラム名は不可
`WithNaming` が書き換えるのはテーブル名だけです。カラム構成はアダプタが所有しており固定です。カラム名まで自由にしたい場合（reshape できない既存スキーマ、暗号化カラム、共有テーブルなど）は、同梱アダプタを使わず `store` インターフェースを自分で実装してください。[ストアバックエンドを自前実装する](/ja/use-cases/byo-store) を参照。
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

`oidc_users` はアダプタ自身の users テーブルで、ユーザが別の場所にある場合は空のままです。`op.PrimaryPassword{Store: ...}` に自前の `store.UserPasswordStore` を渡せば、claim もそのストアから読まれ、同梱のテーブルには書き込まれません。[自前のユーザストア](/ja/use-cases/byo-userstore) を参照してください。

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

`GC` を 1 回呼ぶと 9 つのテーブルを sweep し、`oidcsql.GCStats` がそれぞれの削除件数を返します。対象は、期限切れの認可コード、PAR、interaction、session、refresh token ローテーション履歴、access token registry の row、opaque access token、grant revocation（tombstone と失効済み `jti` の denylist）、consumed `jti` のマーカー（`ConsumedJTIs`）です。実行する replica はちょうど 1 つにし、HTTP ルートの背後には置かないでください。refresh sweep は grant 配下の refresh token がすべて有効期限を過ぎるまで履歴を保持し（grant ごとの anti-join なので、大きなテーブルでは最も重い処理です）、row 自体を残す場合でも predecessor 自身の期限を過ぎた sealed retry-response blob を消します。blob の消去は row 件数に加算されません。過去の cutoff は猶予期間を残し、`time.Now()` はその時点ですでに期限切れのものを回収します。アダプタはバックグラウンド GC goroutine も timer も起動しないため、呼び出しのスケジュールと監視は組み込み側が担当します。`GCStats`、所要時間、エラー、各テーブルの残量を記録し、sweep の停止を検知できるようにしてください。access token、opaque token、grant revocation の各サブストアは、単独のテーブルを別のスケジュールで回収したい場合のために独自の `GC` メソッドを持ち続けています。device code と CIBA の row は insert 経路で期限切れが排除されます。

## いつ Redis を載せるか

Hot データ（interaction、およびキャッシュ消失後の再ログインを許容するなら session）は生成と陳腐化のサイクルが速く、永続 DB に載せるとテーブルが肥大化します。次ページの [Hot / Cold + Redis](/ja/use-cases/hot-cold-redis) で、永続サブストアを SQL に保ったまま揮発サブストアを Redis にルーティングする方法を示します。
