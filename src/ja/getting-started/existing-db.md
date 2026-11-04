---
title: 既存のデータベースに組み込む
description: users テーブルとデータベースを持つ既存アプリケーションに OP を組み込む手順を、subject 列の用意からユーザの無効化・消去まで 6 ステップで示します。
pageClass: pg-getting-started-existing-db
---

# 既存のデータベースに組み込む

users テーブルとデータベースを持つアプリケーションを、OpenID Provider としてユーザをサインインさせる側にします。OP は自身のレコード（クライアント、コード、トークン、セッション）を、自分で作るテーブルに保存し、ユーザは 3 つのメソッドで読み取ります。既存の users テーブルを移したり置き換えたりすることはありません。

## 1. ユーザごとに subject を用意する

ユーザごとに、一度だけ割り当てて再利用しない不透明な識別子が必要です。これが `sub` claim になり、どの RP もこの値でローカルのアカウントを識別します。メールアドレス、ユーザ名、auto-increment の ID は使えません。

テーブルにそうした列が無ければ、1 列追加して一度だけ値を埋めてください。OP が users テーブルに求める変更はこの列だけです。PostgreSQL、MySQL、SQLite 向けの SQL は [subject の選び方](/ja/use-cases/byo-userstore#choosing-the-subject) にあります。

## 2. ユーザストアを書く

users テーブルを読む 3 つのメソッドを持つ型を書きます。未知のユーザには、いずれも `store.ErrNotFound` を返します。

```go
func (u users) FindBySubject(ctx context.Context, sub string) (*store.User, error)
func (u users) FindByUsername(ctx context.Context, login string) (*store.User, error)
func (u users) ReadPasswordHash(ctx context.Context, sub string) ([]byte, error) // PHC argon2id
```

`FindBySubject` は ID トークンと `/userinfo` 用の claim を読み、`FindByUsername` はログイン識別子を subject に変換し、`ReadPasswordHash` は保存済みのハッシュを返します。PostgreSQL ではクエリのプレースホルダが `?` ではなく `$1`、`$2` になります。契約の詳細、claim の型、すでに持っている bcrypt ハッシュの扱いは [既存ユーザストアの投影](/ja/use-cases/byo-userstore) を参照してください。

## 3. OP の migration を適用する

OP のテーブルは SQL アダプタが管理します。既存の接続でアダプタを開き、すでに使っている migration ツールで migration を適用します。

```go
db, err := sql.Open("mysql", dsn) // 既存のデータベース
if err != nil {
    log.Fatal(err)
}
st, err := oidcsql.New(db, oidcsql.MySQL()) // op/storeadapter/sql
if err != nil {
    log.Fatal(err)
}
// st.Migrations() を migration ツールで適用するか、
// deploy job から err = st.Migrate(ctx) を 1 回実行する。
```

golang-migrate では、`st.Migrations()` を `iofs` ソースに渡し、OP 専用のバージョンテーブルを指定します。`github.com/golang-migrate/migrate/v4/database/mysql` を blank import すると、`mysql://` ドライバが登録されます。

```go
src, err := iofs.New(st.Migrations(), ".")
if err != nil {
    log.Fatal(err)
}
m, err := migrate.NewWithSourceInstance("iofs", src,
    "mysql://user:pass@tcp(db:3306)/app?x-migrations-table=oidc_schema_migrations")
if err != nil {
    log.Fatal(err)
}
if err := m.Up(); err != nil && !errors.Is(err, migrate.ErrNoChange) {
    log.Fatal(err)
}
```

OP のファイルとアプリケーション自身の migration は、どちらも 1 番から採番されます。既定の `schema_migrations` テーブルを共有すると、OP の migration が適用済みとみなされて飛ばされるため、別のテーブルを指定します。URL ではなく既存の `*sql.DB` を `mysql.WithInstance` に渡す場合は、各ファイルが複数の文を含むため、DSN に `multiStatements=true` を付けて開いてください。PostgreSQL は [永続化（SQL）](/ja/use-cases/sql-store#sql-migration-before-first-request) を参照してください。

`Store.Migrations()` は、golang-migrate の命名規則に沿った migration ファイルを `fs.FS` として返します。構成で使わないテーブルのものも含め、すべて適用してください。有効にしていない機能のテーブルは空のまま残るので、スキーマレビューでは OP が書き込む数より多くの `oidc_*` テーブルが見えます。構成が実際に読むテーブルは [TABLES.md の該当節](https://github.com/libraz/go-oidc-provider/blob/main/op/storeadapter/sql/schema/TABLES.md#which-tables-a-configuration-reads) にあります。migration ツールがない場合は、`Store.Migrate(ctx)` がファイルを順に適用し、進捗を `oidc_schema_migrations` テーブルに記録します。各レプリカの起動時ではなく deploy job から 1 回だけ、DDL に十分な長さの context で呼んでください。作成される `oidc_users` テーブルは、自前のユーザーストアがユーザーを返している間は空のままで、同期は要りません。適用順は [永続化（SQL）](/ja/use-cases/sql-store#sql-migration-before-first-request)、テーブルの一覧は [`TABLES.md`](https://github.com/libraz/go-oidc-provider/blob/main/op/storeadapter/sql/schema/TABLES.md) にあります。

期限切れの認可コード・トークン・セッションはリクエスト処理の中では削除されないため、retention sweep を動かすまでこれらのテーブルは増え続けます。プロバイダと並べて sweep を起動してください。1 つのレプリカで足り、複数のレプリカで重なって動いても安全なので、リーダー選出は要りません。

```go
go func() {
    if err := st.RunGC(ctx, time.Hour, nil); err != nil { // すぐに 1 回、以後 1 時間ごと
        log.Print(err)
    }
}()
```

自前のスケジューラから sweep を呼ぶ方法は [retention GC をスケジュールする](/ja/use-cases/sql-store#schedule-retention-gc) にあります。

## 4. プロバイダを構築する

鍵をファイルから読み、ストアとユーザストアと一緒に `op.New` へ渡します。

```go
keys, err := op.LoadKeyset("signing.pem") // PEM の秘密鍵
if err != nil {
    log.Fatal(err)
}
cookieKeys, err := op.LoadSymmetricKeys("cookie.key") // 32 バイト、AES-256-GCM
if err != nil {
    log.Fatal(err)
}

handler, err := op.New(
    op.WithIssuer("https://idp.example.com"),
    op.WithStore(st),
    op.WithKeyset(keys),
    op.WithCookieKeys(cookieKeys...),
    op.WithLoginFlow(op.LoginFlow{
        Primary: op.PrimaryPassword{Store: users{db}},
    }),
)
if err != nil {
    log.Fatal(err)
}
log.Fatal(http.ListenAndServe(":8080", handler))
```

鍵は一度だけ生成します。

```sh
openssl ecparam -name prime256v1 -genkey -noout | openssl pkcs8 -topk8 -nocrypt -out signing.pem
openssl rand -hex 32 > cookie.key
```

`PrimaryPassword` のストアが ID トークンと `/userinfo` の claim も供給するので、`op.WithUserStore` は不要です。`op.New` が起動を拒否する条件は [必須オプション](/ja/getting-started/required-options)、既存の users テーブルを使って動かせる版は [`53-production-sql`](https://github.com/libraz/go-oidc-provider/tree/main/examples/53-production-sql) にあります。

**サインイン画面。** `op.WithUI` を指定しなければ、OP 組み込みの HTML のログイン画面と同意画面（`interaction.HTMLDriver`）が使われます。ログインと同意を自前の SPA に任せるなら `op.WithUI(op.SPAUI{...})`（[SPA / 対話画面のカスタマイズ](/ja/use-cases/spa-custom-interaction)）、自前のサーバサイド描画のページにするなら独自の `interaction.Driver` を `op.DriverUI{Driver: ...}` に渡します。`op.HTMLUI{Consent: ...}` が差し替えるのは同意画面のテンプレートだけで、ログイン画面は組み込みのままです（[カスタム同意 UI](/ja/use-cases/custom-consent-ui)）。

**既存のサーバに載せる。** 上の `ListenAndServe` は OP を単体で動かす形です。すでにルータを持つアプリケーションでは、`http.StripPrefix` で包まず、そのルータのルートに自分のルートと並べて handler を登録します。

```go
mux.Handle("/", handler) // 自分のルートはこの隣にそのまま登録しておける
```

エンドポイントは `/oidc` 配下に置かれ（`op.WithMountPrefix` で移動できます）、discovery ドキュメントは issuer 直下の `/.well-known/openid-configuration` のままです。リバースプロキシの後ろでは、OP がクライアントのアドレスとスキームを正しく得られるよう、プロキシの CIDR を `op.WithTrustedProxies` に渡します。chi や gin、パス付きの issuer は [ルータへのマウント](/ja/getting-started/mount) を参照してください。

## 5. RP を登録する

OP は登録済みのクライアントからのリクエストしか受け付けないため、1 件も登録しないうちは `/oidc/auth` がすべてのリクエストを拒否します。ユーザをサインインさせるアプリケーションを、同じオプション列で `op.WithStaticClients` に宣言します。

```go
op.WithStaticClients(op.ConfidentialClient{
    ID:           "my-app",
    Secret:       secretFromYourSecretStore, // または SecretHash（後述）
    AuthMethod:   op.AuthClientSecretBasic,
    RedirectURIs: []string{"https://app.example.com/callback"},
    Scopes:       []string{"openid", "profile", "email"},
}),
```

起動時、ストアに無いクライアントは書き込まれますが、保存済みのレコードが定義と食い違うクライアントがあると起動を拒否します。そのため、定義の変更（redirect URI の追加、シークレットのローテーションなど）は、新しいバージョンを起動する前にデプロイジョブから `op.SyncStaticClients(ctx, st, seeds...)` で反映します。平文を設定に置きたくない場合は、`go run github.com/libraz/go-oidc-provider/cmd/op-client-secret -argon2id` が出力するハッシュを `SecretHash` に設定します。動的登録や管理 API は [クライアントオンボーディングのパターン](/ja/use-cases/client-onboarding) を参照してください。

::: tip 古い RP
既定値のうち 2 つが、それより前に作られた RP を止めることがあります。OP は認可コードのリクエストすべてに PKCE を要求するため、`code_challenge` を送らない confidential client は拒否されます。`op.WithProfile(profile.OIDCCore)`（`github.com/libraz/go-oidc-provider/op/profile`）を指定すると、confidential client では PKCE が任意になります。また OP は ES256 で署名するため、RS256 の ID トークンしか受け付けないクライアントには、`op.WithSigningAlgorithm(op.AlgRS256)` と、`op.WithKeyset` に渡す 2048 ビット以上の RSA 鍵が必要です。[セキュリティプロファイルの宣言](/ja/use-cases/security-profile) と [必須オプション](/ja/getting-started/required-options) を参照してください。
:::

OP はクライアントへ claim を渡す前に同意画面を表示します。RP が自社のアプリケーションであれば、`op.WithFirstPartyClients("my-app")` にその ID を指定すると同意画面を省略できます。指定する ID は `op.WithStaticClients` でも宣言されている必要があり、FAPI 2.0 プロファイルではこのオプションを指定すると起動を拒否します。このオプションが表す信頼の判断は [ファーストパーティ同意スキップ](/ja/use-cases/first-party) で説明しています。

## 6. ユーザがいなくなるとき

ユーザを無効化するのか、消去するのかを決めます。

- **無効化**: ユーザストアがその subject に `store.ErrNotFound` を返すようにし、`Provider.RevokeSubject(ctx, subject)` を呼びます。ログインとリフレッシュが止まり、その subject の全 grant がアクセストークンとリフレッシュトークンごと失効します。
- **消去**: ユーザストアがその subject に `store.ErrNotFound` を返すようにしてから、`Provider.ForgetSubject(ctx, subject)` を呼びます。`RevokeSubject` は内部で実行され、さらにブラウザのセッション、lockout の記録、第 2 要素のレコードも削除します。ユーザストアのどれかがまだその subject を解決する間は `configuration_error` で拒否するので、順序は強制されます。

どちらの場合も、自分のユーザ行を削除するのは組み込み側の役割です。それぞれの呼び出しが届く範囲と残るものは [削除・無効化したユーザ](/ja/use-cases/byo-userstore#deleted-and-disabled-users) にまとめています。

## 続きはこちら

- [既存ユーザストアの投影](/ja/use-cases/byo-userstore) — 投影の契約の詳細。
- [永続化（SQL）](/ja/use-cases/sql-store) — migration、テーブル名、保持期間。
- [本番投入チェックリスト](/ja/operations/go-live) — 本番トラフィックの前に確認すること。
