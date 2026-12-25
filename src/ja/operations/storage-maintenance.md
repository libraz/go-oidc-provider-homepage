---
title: ストレージの保守
description: SQL スキーマ変更の順序、retention GC のスケジュール、OP の再起動を支えるストレージ監視をまとめます。
outline: 2
---

# ストレージの保守

OP を安全に再起動できるのは、スキーマ、writer、retention job が同じストレージ契約に従っている場合です。既存環境をアップグレードするときのチェックリストとして、このページを使ってください。SQL アダプタを中心に説明し、DynamoDB と自前ストアで必要な作業も補足します。

::: info スキーマ変更の手順がある理由
カラムが増えるリリースでは、以前のリリースで作った DB に `ALTER TABLE` が必要です。この文は migration ファイルとして配布され、`Store.Migrate` か migration ツールが適用します。`Migrate` は実行後にテーブルを読み直し、必須カラムが無ければ失敗します。migration を飛ばしても、後からクエリエラーとして現れるのではなくデプロイの時点で止まります。`Migrate` を呼ばない構成でも同じです。`op.New` が構築時に同じスキーマ検査を行い、テーブルやカラムが不足していれば起動を拒否します。
:::

## 作業の順序

現在のストレージ形状を必要とするバイナリへトラフィックを流す前に、次の順序で作業します。

1. **古い MFA writer を停止します。** TOTP または Email OTP のレコードを書き込む worker を drain します。`row_version` カラムを使う writer と古い writer を同時に動かしてはいけません。古い statement は opaque version protocol に参加しないため、世代を検証せず上書きできます。後述の認可状態と chain のカラムにこの制約はなく、古いバイナリと新しいバイナリが並行して書き込めます。
2. **バックアップを取得し、migration を記録します。** スキーマのバックアップ、適用した正確な statement、検証結果をデプロイ記録と一緒に保管します。[バックアップ / DR](/ja/operations/backup) にある復旧手順で永続ストアと署名鍵を復元できることも確認します。
3. **追加型のスキーマ変更を適用します。** `Store.Migrations()`（または `op/storeadapter/sql/schema/migrations/<dialect>/`）の migration ファイルを通常の migration ツールで実行します。既存 DB が適用済みのリリースを先に記録する方法は [`schema/MIGRATIONS.md`](https://github.com/libraz/go-oidc-provider/blob/main/op/storeadapter/sql/schema/MIGRATIONS.md) にあります。migration ツールがない場合は、deploy job から `Store.Migrate(ctx)` を 1 回呼びます。記録済みのバージョンより後のファイルを順に適用し、それぞれを `oidc_schema_migrations` に記録します。各レプリカの起動時には呼ばず、DDL に十分な長さの context を渡してください。バージョンテーブル、lock、復旧の手順は [永続化（SQL）](/ja/use-cases/sql-store#sql-migrate-version-table) にあります。新しい形を作るためにプロトコルテーブルを drop / 再作成しないでください。
4. **writer を起動する前に検証します。** 追加したすべてのカラム、適用したセクションのインデックス、MySQL の照合順序とカラム長、migration ツールの記録済み状態を確認します。MySQL の既存テーブルには、migration ファイルが持つインデックス、照合順序、カラム長の変更が必要です。新しい `CREATE TABLE` 定義を実行するだけでは更新されません。`Store.ValidateSchema` は、すべてのテーブル、必須カラム、リファレンス DDL のインデックスの先頭カラムを検証します。MySQL ではさらに、識別子カラムの照合順序、`000007_v1.6.0` が広げるカラムの長さ、サーバのバージョン（8.0.20 以降）、`sql_mode` が厳格であることも確認します。検証するだけで何も作らないため、`CREATE` 権限のないロールでも deploy gate として実行できます。`op.New` は、設定が使うテーブルについて同じ確認を行います。
5. **version-aware writer を起動し、smoke test を実行します。** TOTP または Email OTP の書き込みと条件付き更新を 1 回確認し、ストアを使うプロトコル経路も検証します。この確認が通ってから OP の replica を起動します。
6. **retention のスケジュールを有効にします。** GC job は 1 つの replica から実行し、トラフィックを戻す間に件数と遅延を監視します。期限切れの row が大量にたまっている場合、初回の sweep は負荷の低い時間帯に実行してください。どの sweep も 500 row ずつ削除し、そのつどコミットします。途中で打ち切られても削除済みの分は残り、次の呼び出しが続きから進めます。

### SQL に追加する形

`op/storeadapter/sql/schema/migrations/<dialect>/` にはスキーマを変更したリリースごとに 1 ファイルがあり、各リリースの内容は [`schema/MIGRATIONS.md`](https://github.com/libraz/go-oidc-provider/blob/main/op/storeadapter/sql/schema/MIGRATIONS.md) にあります。DB を作成した、または最後に migration したリリースを記録し（golang-migrate では `migrate force N`。アプリケーションとは別の、OP 専用のバージョンテーブルに対して実行します。[永続化（SQL）](/ja/use-cases/sql-store#sql-migration-before-first-request) を参照）、それより後のファイルを順番に適用します。`Store.Migrations()` は `WithTablePrefix` と `WithNaming` で選んだ物理名を適用して返します。起動中の DB がなくてもファイルが要る場合は、このライブラリを依存関係に追加した Go module から `op-schema export` を実行します。以下は golang-migrate、goose、Flyway のいずれかの配置で、既定のテーブル名を使って書き出す例です。

```sh
go run github.com/libraz/go-oidc-provider/op/storeadapter/sql/cmd/op-schema export \
  --dialect postgres --format goose --out db/migrations
```

利用中の DB に合わせて `postgres` を `mysql` または `sqlite` に変更してください。ストアで独自のテーブル prefix や名前を使う場合は、`--prefix acme_` を追加するか、変更したテーブルごとに `--naming clients=partner_clients` のような指定を繰り返します。どちらも省略できます。

golang-migrate の `mysql.WithInstance` に渡す `*sql.DB` には DSN の `multiStatements=true` が（`mysql://` URL なら自動で有効）、Atlas には事前の `atlas migrate hash` が必要です。

スキーマの確認は、カラムが欠けていれば適用すべきファイルを示し、リファレンス DDL のインデックスが無いテーブルを `oidcsql: <table> has no index on <column>` の形で報告します。欠けているのが後のリリースで追加されたものだけなら、最後にその DB の `migrate force N` の番号を示します。既存の MySQL では、次の 3 点に注意してください。

- **インデックス。** MySQL はインデックスを `CREATE TABLE` の中で宣言するので、既存テーブルには migration ファイルを適用しないと反映されません。そのファイルは `Migrate` か migration ツールが適用します。現行の `v1.sql` を流すだけでは入りません。
- **照合順序。** 既存の MySQL には、migration ファイルの `MODIFY` 文が必要です。`000007_v1.6.0` は、クライアント ID、subject、ユーザ名、デバイスの user code と、grant、session、アカウント選択グループ、interaction、Shared Signals の stream と event の ID を `utf8mb4_0900_bin` に変えます。これで、大文字小文字、アクセント、末尾の空白だけが違う識別子も別の row になります。対象のカラムに別の照合順序が残っていると、スキーマの確認は失敗します。アクセストークンの `jti` のように OP が生成して他のカラムに保存する ID は、データベースの既定の照合順序のままで、スキーマの確認の対象にもなりません。こうした識別子を発行する前に、ファイルを適用してください。それ以前のファイルの `MODIFY` は、バイナリ照合順序で既存の値が衝突すると失敗するため、先にその row を解消します。`000007_v1.6.0` は区別される値を増やすだけなので、新たな衝突は起こりません。SQLite と PostgreSQL は、もともとこれらのカラムをバイト単位で比較します。
- **テーブルのコピー。** `000007_v1.6.0` の 25 文のうち 20 文は、対象のテーブルをコピーします。読み取りは続けられますが、そのテーブルへの書き込みはコピーが終わるまで待たされ、ログインやトークンのリフレッシュが滞ります。先に `Store.GC` を実行し、DB の複製で所要時間を測ったうえで、長いトランザクションが開いていない閑散時に適用してください。PostgreSQL と SQLite では、このファイルはカラムを追加するだけです。

追加したカラムには、ロールアウトに影響する性質が 2 つあります。

- **既定値は「記録なし」を意味します。** `authorization_recorded = 0` や空の `chain_id` の row は grant から解決されます。カラムが無かった時期に書かれた row と同じ扱いです。そのため古いバイナリと新しいバイナリが同じテーブルへ並行して書き込めます。
- **古いノードは新しい tombstone を見ません。** 古いバイナリは `access_revoked_at` を読みません。すべてのノードが新しいバイナリになるまで、単一の refresh token の失効で grant が失効した JWT アクセストークンは、古いノードでは検証を通り続けます。

`row_version` はアダプタが管理する opaque な等価比較用 token です。アプリケーションが増分したり、順序を比較したり、削除 / 再作成後に再利用したり、意味を割り当てたりしてはいけません。既存 row は `1` で始まり、条件付き遷移が成功すると新しい token が割り当てられます。

## retention GC をスケジュールする

SQL アダプタは `(*oidcsql.Store).GC(ctx, cutoff) (oidcsql.GCStats, error)` を公開します。バックグラウンド goroutine は起動しないため、組み込み側がスケジュールします。ここでの `storage` は、`op.WithStore` に渡した `*oidcsql.Store` です。

```go
cutoff := time.Now().UTC().Add(-15 * time.Minute) // 短い猶予期間を残す
stats, err := storage.GC(ctx, cutoff)
if err != nil {
  return err
}
log.Printf("oidc GC removed %d rows", stats.Total())
```

自前の scheduler が無ければ、`(*oidcsql.Store).RunGC(ctx, interval, report)` をループとして使えます。起動時に 1 回 sweep し、その後は `ctx` が終わるまで `interval` ごとに sweep します。cutoff は現在時刻で、各 sweep の `GCStats` とエラーを `report` に渡します。呼び出しはブロックするので、1 つの replica の goroutine に載せて実行してください。DB を閉じる前には必ず止めます。context を終わらせて戻るのを待ち、`http.Server.Shutdown` と `Provider.Shutdown` がどちらも nil を返してからストアを閉じてください。

```go
go func() {
  err := storage.RunGC(ctx, time.Hour, func(stats oidcsql.GCStats, err error) {
    if err != nil {
      log.Printf("oidc GC failed after %d rows: %v", stats.Total(), err)
      return
    }
    log.Printf("oidc GC removed %d rows", stats.Total())
  })
  if err != nil {
    log.Print(err) // interval が 0 以下
  }
}()
```

`GC` を 1 回呼ぶと 11 の sweep が動き、`GCStats` がそれぞれの件数を返します。`GrantRevocations` は、grant の tombstone と失効済みアクセストークン ID の 2 テーブルが対象です。

| `GCStats` のフィールド | 数える対象 |
|---|---|
| `AuthorizationCodes` | 期限切れの認可コード |
| `PushedAuthRequests` | 期限切れから 1 日が過ぎた Pushed Authorization Request (PAR) レコード。一度も使われなかったものを含みます |
| `Interactions` | 期限切れの interaction レコード |
| `Sessions` | 期限切れの session |
| `RefreshTokens` | refresh token のローテーション履歴レコード |
| `AccessTokens` | access token registry の期限切れ row |
| `OpaqueAccessTokens` | 期限切れの opaque access token |
| `GrantRevocations` | 期限切れの grant tombstone と、失効済み `jti` の denylist row（合算） |
| `ConsumedJTIs` | 期限切れの consumed `jti` の replay マーカー |
| `DeviceCodes` | 期限切れの device code |
| `CIBARequests` | 期限切れの CIBA request |

`stats.Total()` が全フィールドの合計です。device code と CIBA request にも、他と同じく sweep が必要です。保存時に消えるのは、同じキーを持つ期限切れの row だけです。アクセストークン、opaque トークン、grant revocation の各サブストアは、単独のテーブルを別のスケジュールで回収したい場合のために独自の `GC` メソッドも持っていますが、`Store.GC` を 1 回呼べばそれらも対象になります。device code と CIBA のサブストアにも `GC` はありますが、インターフェースには宣言されていません。`storage.DeviceCodes()` または `storage.CIBARequests()` を `interface{ GC(context.Context, time.Time) (int, error) }` に型アサーションして呼び出します。consumed `jti` のマーカーは `Store.GC` からしか回収できません。

どの sweep も、`expires_at` が cutoff より厳密に前の row だけを対象にします。PAR レコードを消すのはその 1 日後です。そのレコードで始まったログインがまだ続いていることがあるためです。grant revocation の tombstone は、対象のアクセストークンより後の期限で書かれます。現在時刻で sweep しても、有効なトークンの失効が取り消されることはなく、期限切れの access token、失効、consumed `jti` の row を消しても replay 検知は弱まりません。あるテーブルが失敗しても他の sweep は止まらず、`GC` はすべての sweep を実行して、成功した分の件数を結合したエラーと一緒に返します。ローテーション履歴は cutoff だけの規則に当てはまらない例外で、その grant に有効な refresh token が残る間は保持します。predecessor が期限切れになれば、アダプタは row 自体を残す場合でも sealed retry-response blob を消します。この blob の消去は row 件数に含めません。猶予期間は cutoff で決めます。過去の cutoff は猶予を残し、`time.Now()` を渡すとすでに期限切れのものをすべて回収します。

refresh token の sweep は最も重い処理です。残すものも含めて期限切れのレコードをすべて読み、それぞれの grant を調べるためです。他の sweep の時間を奪わないよう、最後に実行されます。大きなテーブルでは、負荷の低い時間帯に実行してください。途中のテーブルで失敗した場合や、context の期限で打ち切られた場合、`GC` はそこまでの件数をエラーと一緒に返します。sweep を繰り返しても安全です。

refresh token の sweep がどこまで進んだかは、メモリにしか残りません。`GC` を 1 回実行して終了する job では、毎回いちばん古いレコードから始まります。残しておく refresh token のレコードを読み切れるだけの時間を与えてください。

DB の容量に対して期限切れ row の増加が収まる頻度で job を実行します。実行する replica は 1 つあれば十分です。cron、単一 replica 上の worker、または同等の仕組みを使ってください。並行して sweep が走っても安全です。sweep は期限切れ row を削除する冪等な `DELETE` で、互いの作業を繰り返すだけなので、leader election は要りません。`GC` を HTTP ルートに公開してはいけません。`GCStats`、所要時間、エラー、テーブル残量を記録し、sweep の失敗や backlog の増加を検知します。sweep を落としても失われるのは安全性ではなくテーブル容量です。認可コード、PAR レコード、interaction、session、refresh token は `expires_at` を過ぎていれば、sweep が届いているかどうかに関係なく read 時に拒否されます。

## job や migration が失敗したとき

スキーマの検証が済んでいない状態で新しい writer を起動しないでください。migration ツールの状態を確認し、追加したカラム、必要なすべてのインデックス、MySQL の照合順序とカラム長を調べ、dialect ごとの rollback または retry 手順に従います。version-aware path の準備が終わるまで古い MFA writer を停止したままにしてください。古い writer と新しい writer の混在はサポートしません。

GC は retention の処理であり、バックアップではありません。永続ストアのバックアップと migration の記録を GC のスケジュールとは別に保管します。一時的な GC エラーの後は DB の問題を直して同じ cutoff 方針で再実行し、次の `GCStats` とテーブル残量が想定どおり動いたことを確認します。

## DynamoDB と自前ストア

DynamoDB と Redis にはスケジュールする `GC` がありません。DynamoDB の item は TTL 属性を持ち、DynamoDB が非同期に回収しますが、アダプタは read 時にも失効を確認します。Redis のキーはネイティブの TTL で期限切れになります。インメモリアダプタは、書き込みの中で期限切れのレコードを sweep します。スケジュールした sweep が要るのは SQL アダプタだけです。

DynamoDB の item には固定のカラム集合がないため、`ALTER` の手順はありません。代わりに、リリースがテーブルやインデックスを追加したときは `CreateTables` を実行するか、インフラ管理のテーブルに `TableDefinitions()` の該当定義（`cascade_links` テーブルと sessions テーブルの `by_subject` インデックス）を加えます。これらがないと `ValidateSchema` が拒否します。アダプタは chain 単位の失効を実装していますが、`AuthorizationRecorded` が示す認可単位のフィールドは保存しないため、それらの値は grant から解決されます。テーブルと TTL の設定は [DynamoDB ストア](/ja/use-cases/dynamodb-store) のとおりに用意してください。

自前ストアは、新しいフィールドを任意で取り込めます。`store.RefreshToken` と `store.OpaqueAccessToken` には `ChainID`、`store.GrantTombstone` には `AccessTokensOnly` があり、認可コード、refresh token、opaque access token には `AuthorizationRecorded` が印を付ける認可単位のフィールドがあります。これらを使うオプションのインターフェースが 2 つあります。`store.OpaqueAccessTokenChainRevoker` は 1 つの chain の opaque access token だけを失効させ、`store.IssuanceRevocationChecker` は access token だけを対象にした tombstone が refresh と認可コードの引き換えを妨げないようにします。どちらも実装せず、フィールドも保存しないストアは、grant 全体に及ぶ挙動のままです。1 つの refresh token を失効させたり、1 台のデバイスの chain をローテーションしたりすると、同じクライアントにおけるそのユーザの他のセッションにも影響します。[ストアバックエンドを自前実装する](/ja/use-cases/byo-store) を参照してください。

## 残りのストレージ構成を選ぶ

- [ストレージ構成の選び方](/ja/use-cases/storage-decision) — SQL、DynamoDB、Hot / Cold 分離、自前の境界を選びます。
- [バックアップ / DR](/ja/operations/backup) — 復元するもの、捨てるもの、復旧訓練を決めます。
- [永続化（SQL）](/ja/use-cases/sql-store) — SQL スキーマを適用し、`GC` をスケジュールします。
- [DynamoDB ストア](/ja/use-cases/dynamodb-store) — テーブル、デバイスコードのトランザクション予約、TTL と read 時の失効確認を扱います。
- [ストアバックエンドを自前実装する](/ja/use-cases/byo-store) — 自前バックエンドのハッシュ化、トランザクション、並行性契約を実装します。
