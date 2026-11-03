---
title: Integrate with an existing database
description: Add an OP to an application that already has a users table and a database, in five steps from the subject column to retiring a user.
pageClass: pg-getting-started-existing-db
---

# Integrate with an existing database

You have an application with a users table and a database, and you want it to sign users in as an OpenID Provider. The OP keeps its own records (clients, codes, tokens, sessions) in tables it creates, and reads your users through three methods. Your users table is never moved or replaced.

## 1. Give each user a subject

Every user needs an opaque identifier that is assigned once and never reused. It becomes the `sub` claim, and every relying party keys its local account on it. An email address, a username or an auto-increment id does not qualify.

If your table has no such column, add one and backfill it once. It is the only change the OP asks of your users table. [Choosing the subject](/use-cases/byo-userstore#choosing-the-subject) has the SQL for PostgreSQL, MySQL and SQLite.

## 2. Write the user store

Write a type with three methods over your users table. Each returns `store.ErrNotFound` for an unknown user.

```go
func (u users) FindBySubject(ctx context.Context, sub string) (*store.User, error)
func (u users) FindByUsername(ctx context.Context, login string) (*store.User, error)
func (u users) ReadPasswordHash(ctx context.Context, sub string) ([]byte, error) // PHC argon2id
```

`FindBySubject` loads the claims for the ID token and `/userinfo`, `FindByUsername` turns a login identifier into a subject, and `ReadPasswordHash` returns the stored hash. PostgreSQL spells query placeholders `$1`, `$2`, not `?`. [Bring your own user store](/use-cases/byo-userstore) covers the contract, claim types and bcrypt hashes you already hold.

## 3. Apply the OP's migrations

The SQL adapter owns the OP's tables. Open it on your existing connection and apply its migrations with the migration tool you already run:

```go
db, err := sql.Open("pgx", dsn) // your existing database
if err != nil {
    log.Fatal(err)
}
st, err := oidcsql.New(db, oidcsql.Postgres()) // op/storeadapter/sql
if err != nil {
    log.Fatal(err)
}
// Apply st.Migrations() with your migration tool.
```

`Store.Migrations()` is the production path. It returns the migration files as an `fs.FS` in the golang-migrate naming convention. Apply all of them, even the ones for tables your configuration leaves unused. [Persistent storage (SQL)](/use-cases/sql-store#sql-migration-before-first-request) describes the order, and [`TABLES.md`](https://github.com/libraz/go-oidc-provider/blob/main/op/storeadapter/sql/schema/TABLES.md) lists the tables.

## 4. Construct the provider

Load the keys from files and pass them with the store and the user store to `op.New`:

```go
keys, err := op.LoadKeyset("signing.pem") // PEM private key
if err != nil {
    log.Fatal(err)
}
cookieKeys, err := op.LoadSymmetricKeys("cookie.key") // 32 bytes, AES-256-GCM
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

Generate the keys once:

```sh
openssl ecparam -name prime256v1 -genkey -noout | openssl pkcs8 -topk8 -nocrypt -out signing.pem
openssl rand -hex 32 > cookie.key
```

The store behind `PrimaryPassword` also supplies the ID token and `/userinfo` claims, so `op.WithUserStore` is not needed. [Required options](/getting-started/required-options) names what `op.New` refuses to start without, and [`53-production-sql`](https://github.com/libraz/go-oidc-provider/tree/main/examples/53-production-sql) is the runnable version with an existing users table.

## 5. When a user leaves

Decide whether you are disabling the user or erasing them.

- **Disable.** Make your user store answer `store.ErrNotFound` for the subject, then call `Provider.RevokeSubject(ctx, subject)`. Login and refresh stop, and every grant of the subject, with its access and refresh tokens, is revoked.
- **Erase.** Make your user store answer `store.ErrNotFound` for the subject, then call `Provider.ForgetSubject(ctx, subject)`. It runs `RevokeSubject` itself and also deletes the subject's browser sessions, lockout record and second-factor records. It refuses with a `configuration_error` while any user store still resolves the subject, so the order is enforced.

Your own user row is yours to delete in both cases. [Deleted and disabled users](/use-cases/byo-userstore#deleted-and-disabled-users) lists what each call reaches and what it leaves behind.

## Read next

- [Bring your own user store](/use-cases/byo-userstore) — the projection contract in full.
- [Persistent storage (SQL)](/use-cases/sql-store) — migrations, table names and retention.
- [Go-live checklist](/operations/go-live) — what to check before real traffic.
