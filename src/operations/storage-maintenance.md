---
title: Storage maintenance
description: Apply SQL schema changes in the right order, schedule retention GC, and monitor the storage work that keeps an OP safe to restart.
outline: 2
---

# Storage maintenance

An OP restart is routine only when the schema, the writers, and the retention jobs agree on the same storage contract. Use this page as the checklist for upgrading an existing deployment. It covers the SQL adapter in detail, then calls out what DynamoDB and custom stores need.

::: info Why a schema step exists
A release that adds columns needs `ALTER TABLE` statements on a database created by an earlier release. Those statements ship as migration files, and `Store.Migrate` or your migration tool applies them. `Migrate` re-reads the tables afterwards and fails when a required column is missing, so a skipped migration stops the deploy instead of surfacing later as a query error. A deployment that never calls `Migrate` is covered too: `op.New` runs the same schema check at construction and refuses to start on a missing table or column.
:::

## The order of work

Complete these steps before sending traffic to a binary that expects the current storage shape:

1. **Quiesce old MFA writers.** Drain the workers that write TOTP or Email OTP records. Do not run an old writer beside a writer that uses the `row_version` compare-and-swap columns: the old statements do not participate in the opaque version protocol and can overwrite a generation without checking it. The authorization-state and chain columns below do not need this: older binaries can keep writing alongside newer ones.
2. **Take a backup and record the migration.** Keep the schema backup, the exact statements applied, and the validation result with the deployment record. Confirm that the recovery procedure in [Backup & disaster recovery](/operations/backup) can restore the durable stores and signing material.
3. **Apply the additive schema changes.** Run the migration files from `Store.Migrations()` (or `op/storeadapter/sql/schema/migrations/<dialect>/`) through the normal migration tool; [`schema/MIGRATIONS.md`](https://github.com/libraz/go-oidc-provider/blob/main/op/storeadapter/sql/schema/MIGRATIONS.md) explains how to record an existing database's release first. Without a migration tool, call `Store.Migrate(ctx)` once from the deploy job: it applies the files after the recorded version, in order, and records each in `oidc_schema_migrations`. Do not call it from every replica's startup, and give it a context long enough for the DDL. See [Persistent storage (SQL)](/use-cases/sql-store#sql-migrate-version-table) for the version table, locking and recovery. Do not drop and recreate protocol tables to make the new shape appear.
4. **Validate before starting writers.** Check every added column, the indexes, and the MySQL collations and column lengths of the sections you applied, and the migration tool's recorded state. On MySQL, existing tables need the index, collation and length changes the migration files carry; a fresh `CREATE TABLE` definition cannot upgrade them. `Store.ValidateSchema` validates all tables, the required columns, the leading columns of the reference indexes and, on MySQL, the identifier-column collations, the lengths of the columns that `000007_v1.6.0` widens, the server version (8.0.20 or later) and a strict `sql_mode`, without creating anything, so a role with no `CREATE` privilege can run it as a deploy gate. `op.New` runs the same check for the tables the configuration uses.
5. **Start the version-aware writers and run a smoke test.** Verify one TOTP or Email OTP write and conditional update, then exercise the protocol path that uses the store. Start the OP replicas only after this check passes.
6. **Enable the retention schedule.** Run the GC job from one replica, then watch its counts and latency as traffic resumes. Run the first sweep over a large backlog off-peak. Each sweep deletes in batches of 500 rows and commits every batch by itself, so a sweep that is cut short keeps what it deleted and the next call goes on from there.

### Additive SQL shape

`op/storeadapter/sql/schema/migrations/<dialect>/` holds one file per release that changed the schema, and [`schema/MIGRATIONS.md`](https://github.com/libraz/go-oidc-provider/blob/main/op/storeadapter/sql/schema/MIGRATIONS.md) explains each. Record the release your database was created by or last migrated to (`migrate force N` in golang-migrate, run against the OP's own version table, separate from your application's; see [Persistent storage (SQL)](/use-cases/sql-store#sql-migration-before-first-request)), then apply the later files in order. `Store.Migrations()` returns them with the physical names selected by `WithTablePrefix` and `WithNaming`. To get the files without a running database, run `op-schema export` from a Go module that depends on this library. It writes migrations in the layout of golang-migrate, goose or Flyway. This example uses the default table names:

```sh
go run github.com/libraz/go-oidc-provider/op/storeadapter/sql/cmd/op-schema export \
  --dialect postgres --format goose --out db/migrations
```

Change `postgres` to `mysql` or `sqlite` to match your database. If your store uses a custom table prefix or names, add `--prefix acme_` or repeat `--naming clients=partner_clients` for the tables you renamed. These flags are optional.

A `*sql.DB` passed to golang-migrate's `mysql.WithInstance` needs `multiStatements=true` in its DSN (a `mysql://` URL gets it automatically), and Atlas needs `atlas migrate hash` first.

The schema check names the file to apply when a column is missing, reports each table whose reference index is missing (`oidcsql: <table> has no index on <column>`), and, when only later-release items are missing, ends with the `migrate force N` number for your database. Three things about an existing MySQL database need attention:

- **Indexes.** MySQL declares indexes inside `CREATE TABLE`, so an existing table gains them only from the migration files. `Migrate` or your tool applies those files; running the current `v1.sql` alone does not add them.
- **Collations.** Existing MySQL installs need the `MODIFY` statements in the migration files. `000007_v1.6.0` moves client IDs, subjects, usernames, device user codes, and the IDs of grants, sessions, chooser groups, interactions and Shared Signals streams and events to `utf8mb4_0900_bin`, so identifiers that differ in case, accents or trailing spaces stay distinct rows. The schema check fails on one of the moved columns left with another collation. IDs the OP generates and stores in other columns, such as the `jti` of an access token, keep the database's default collation, and the schema check does not look at them. Apply the files before provisioning such identifiers. A `MODIFY` in an earlier file fails when two existing values collide under the binary collation, and you resolve those rows first; `000007_v1.6.0` only makes more values distinct, so it adds no collision. SQLite and PostgreSQL already compare these columns byte for byte.
- **Table copies.** 20 of the 25 statements in `000007_v1.6.0` copy their table. Reads continue, but writes to a table wait until its copy ends, so logins and token refreshes stall. Run `Store.GC` first, time the migration on a copy of the database, and apply it in a quiet period with no long transaction open. On PostgreSQL and SQLite the file only adds columns.

Two properties of the added columns shape the rollout:

- **Defaults read as "not recorded".** A row with `authorization_recorded = 0` or an empty `chain_id` resolves from its grant, which is how a row written before the columns existed behaves. Old and new binaries may therefore write the same tables side by side.
- **Old nodes do not see the new tombstone.** An older binary never reads `access_revoked_at`. Until every node runs the new binary, a JWT access token whose grant was revoked by revoking a single refresh token still verifies on the older nodes.

`row_version` is an adapter-managed opaque equality token. Applications must not increment it, compare its order, reuse it after delete/recreate, or assign it meaning. Existing rows start at `1`; a successful conditional transition receives a fresh token.

## Schedule retention GC

The SQL adapter exposes `(*oidcsql.Store).GC(ctx, cutoff) (oidcsql.GCStats, error)`. It does not start a background goroutine, so the application must schedule it. Here `storage` is the `*oidcsql.Store` you passed to `op.WithStore`:

```go
cutoff := time.Now().UTC().Add(-15 * time.Minute) // keep a short grace window
stats, err := storage.GC(ctx, cutoff)
if err != nil {
  return err
}
log.Printf("oidc GC removed %d rows", stats.Total())
```

Without a scheduler of your own, `(*oidcsql.Store).RunGC(ctx, interval, report)` is the loop: it sweeps once at startup and then every `interval` until `ctx` ends, cuts off at the current time, and passes each sweep's `GCStats` and error to `report`. It blocks, so run it on a goroutine of one replica. Stop it before you close the database: end its context, wait for it to return, then close the store after `http.Server.Shutdown` and `Provider.Shutdown` both returned nil.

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
    log.Print(err) // a non-positive interval
  }
}()
```

One `GC` call runs eleven sweeps, and `GCStats` reports a count for each. `GrantRevocations` covers two tables, the grant tombstones and the revoked access-token IDs.

| `GCStats` field | What it counts |
|---|---|
| `AuthorizationCodes` | expired authorization codes |
| `PushedAuthRequests` | pushed authorization request (PAR) records a day after they expired, including ones never redeemed |
| `Interactions` | expired interaction records |
| `Sessions` | expired sessions |
| `RefreshTokens` | refresh-token rotation records |
| `AccessTokens` | expired rows of the access-token registry |
| `OpaqueAccessTokens` | expired opaque access tokens |
| `GrantRevocations` | expired grant tombstones and revoked-`jti` denylist rows, counted together |
| `ConsumedJTIs` | expired consumed-`jti` replay markers |
| `DeviceCodes` | expired device codes |
| `CIBARequests` | expired CIBA requests |

`stats.Total()` sums them. Device codes and CIBA requests need the sweep like the others: saving one removes only an expired row that holds the same key. The substores behind the access-token, opaque-token and grant-revocation counts also have their own `GC` methods for a caller who wants to reclaim one table on its own schedule, but the single `Store.GC` call already covers them. The device-code and CIBA substores have one too, but their interfaces do not declare it: assert `storage.DeviceCodes()` or `storage.CIBARequests()` to `interface{ GC(context.Context, time.Time) (int, error) }`. Consumed-`jti` markers are reachable only through `Store.GC`.

Every sweep takes only rows whose `expires_at` is strictly before the cutoff. A PAR record goes a day later, because a login that began with it may still be in progress. A grant-revocation tombstone is written with an expiry past the access tokens it covers, so sweeping at the current time never un-revokes a live token, and deleting an expired access-token, revocation, or consumed-`jti` row never weakens replay detection. A failing table does not stop the others: `GC` runs every sweep and returns the counts that landed with the joined errors. Refresh history is the exception to the plain cutoff rule: a rotation record survives while its grant still has a live refresh token. Once a predecessor has expired, the adapter clears its sealed retry-response blob even when the containing row stays, and that cleanup does not move a row count. The cutoff is how you choose a grace period — a cutoff in the past leaves one, and `time.Now()` reclaims everything already expired.

The refresh-token sweep is the expensive one, because it reads every expired record, including those it keeps, and looks up their grants. It runs last, so it cannot take time from the others. On a large table, schedule it off-peak. If a table fails part-way or the context's deadline ends the call, `GC` returns the counts collected so far with the error, and repeating the sweep is safe.

The refresh-token sweep remembers its place in memory only. A job that runs one `GC` and exits starts it at the oldest record each time, so give that job enough time to read the refresh records it keeps.

Run the job at a cadence that keeps expired-row growth within the database's capacity. One replica is enough: a cron entry, a worker on a single replica, or an equivalent. Concurrent sweeps are safe, because they are idempotent `DELETE`s of already-expired rows that only repeat each other's work, so no leader election is needed. Never expose `GC` on an HTTP route. Record `GCStats`, duration, errors, and the remaining table sizes, and alert when the sweep fails or the backlog grows. A missed sweep costs table size rather than safety: a code, PAR record, interaction, session, or refresh token that has passed its `expires_at` is refused on read whether or not the sweep has reached it.

## When the job or migration fails

Do not start new writers against a partially validated schema. Check the migration tool's state, inspect the added columns, all required indexes, and the MySQL collations and column lengths, then follow the dialect-specific rollback or retry procedure. Keep old MFA writers stopped until the version-aware path is ready; a mixed deployment is unsupported.

GC is a retention operation, not a backup. Keep the durable-store backup and the migration record separate from the GC schedule. After a transient GC error, fix the backend problem, run the same cutoff policy again, and confirm that the next `GCStats` and table-size measurements move in the expected direction.

## DynamoDB and custom stores

DynamoDB and Redis have no `GC` to schedule. DynamoDB items carry a TTL attribute and DynamoDB reclaims them asynchronously, while the adapter still enforces expiry on read; Redis keys expire through native TTL. The in-memory adapter sweeps expired records as part of its writes. Only the SQL adapter needs a scheduled sweep.

DynamoDB items carry no fixed column set, so there is no `ALTER` step; a release that adds a table or index instead needs `CreateTables`, or the matching entries from `TableDefinitions()` in infrastructure-managed tables (the `cascade_links` table and the sessions table's `by_subject` index), and `ValidateSchema` refuses a deployment without them. The adapter implements chain-scoped revocation, but it does not persist the per-authorization fields marked by `AuthorizationRecorded`, so those values resolve from the grant. Provision tables and TTL settings as described in [DynamoDB storage](/use-cases/dynamodb-store).

A bring-your-own store takes the new fields as an opt-in. `store.RefreshToken` and `store.OpaqueAccessToken` carry `ChainID`, `store.GrantTombstone` carries `AccessTokensOnly`, and the authorization code, refresh token, and opaque access token carry the per-authorization fields marked by `AuthorizationRecorded`. Two optional interfaces use them: `store.OpaqueAccessTokenChainRevoker` retires one chain's opaque access tokens, and `store.IssuanceRevocationChecker` lets an access-token-only tombstone leave refresh and code redemption alone. A store that persists none of this keeps the grant-wide behaviour: revoking one refresh token or rotating one device's chain then reaches that user's other sessions on the same client. See [Bring your own store backend](/use-cases/byo-store).

## Choose the rest of the storage plan

- [Choosing a storage layout](/use-cases/storage-decision) — choose SQL, DynamoDB, a hot/cold split, or a custom boundary.
- [Backup & disaster recovery](/operations/backup) — decide what to restore, what to discard, and how to rehearse recovery.
- [Persistent storage (SQL)](/use-cases/sql-store) — apply the SQL schema and schedule `GC`.
- [DynamoDB storage](/use-cases/dynamodb-store) — provision tables, transactional device-code reservations, and TTL-aware reads.
- [Bring your own store backend](/use-cases/byo-store) — implement hashing, transactions, and concurrency contracts for a custom backend.
