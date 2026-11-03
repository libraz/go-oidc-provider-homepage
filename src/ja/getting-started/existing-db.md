---
title: 既存のデータベースに組み込む
description: users テーブルとデータベースを持つ既存アプリケーションに OP を組み込む手順を、subject 列の用意からユーザの無効化・消去まで 5 ステップで示します。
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
db, err := sql.Open("pgx", dsn) // 既存のデータベース
if err != nil {
    log.Fatal(err)
}
st, err := oidcsql.New(db, oidcsql.Postgres()) // op/storeadapter/sql
if err != nil {
    log.Fatal(err)
}
// st.Migrations() を migration ツールで適用する。
```

本番での経路は `Store.Migrations()` です。golang-migrate の命名規則に沿った migration ファイルを `fs.FS` として返します。構成で使わないテーブルのものも含め、すべて適用してください。適用順は [永続化（SQL）](/ja/use-cases/sql-store#sql-migration-before-first-request)、テーブルの一覧は [`TABLES.md`](https://github.com/libraz/go-oidc-provider/blob/main/op/storeadapter/sql/schema/TABLES.md) にあります。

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

## 5. ユーザがいなくなるとき

ユーザを無効化するのか、消去するのかを決めます。

- **無効化**: ユーザストアがその subject に `store.ErrNotFound` を返すようにし、`Provider.RevokeSubject(ctx, subject)` を呼びます。ログインとリフレッシュが止まり、その subject の全 grant がアクセストークンとリフレッシュトークンごと失効します。
- **消去**: ユーザストアがその subject に `store.ErrNotFound` を返すようにしてから、`Provider.ForgetSubject(ctx, subject)` を呼びます。`RevokeSubject` は内部で実行され、さらにブラウザのセッション、lockout の記録、第 2 要素のレコードも削除します。ユーザストアのどれかがまだその subject を解決する間は `configuration_error` で拒否するので、順序は強制されます。

どちらの場合も、自分のユーザ行を削除するのは組み込み側の役割です。それぞれの呼び出しが届く範囲と残るものは [削除・無効化したユーザ](/ja/use-cases/byo-userstore#deleted-and-disabled-users) にまとめています。

## 続きはこちら

- [既存ユーザストアの投影](/ja/use-cases/byo-userstore) — 投影の契約の詳細。
- [永続化（SQL）](/ja/use-cases/sql-store) — migration、テーブル名、保持期間。
- [本番投入チェックリスト](/ja/operations/go-live) — 本番トラフィックの前に確認すること。
