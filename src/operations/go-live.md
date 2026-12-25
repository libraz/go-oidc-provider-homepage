---
title: Go-live checklist
description: One line per condition that must hold before the OP takes production traffic, each linked to the page that explains it.
outline: 2
---

# Go-live checklist

Each item states what must be true before production and links to the page that explains it. [`examples/53-production-sql`](https://github.com/libraz/go-oidc-provider/tree/main/examples/53-production-sql) wires most of them in one program.

## Keys

- Signing keys and cookie keys are loaded from persistent storage with `op.LoadKeyset` and `op.LoadSymmetricKeys`, so every replica publishes the same `kid` and a restart does not log users out. See [Key rotation](/operations/key-rotation).
- A signing key in a KMS or HSM is reachable when the process starts, because `op.New` signs once with the active key. See [Key rotation](/operations/key-rotation).
- A rotation plan exists: the retiring signing key and the retiring cookie key stay listed until the tokens and sessions they protected have expired. See [Key rotation](/operations/key-rotation#reload-without-a-restart).

## Storage

- With the SQL adapter, the database is MySQL 8.0.20 or later with a strict `sql_mode` (check `SELECT @@SESSION.sql_mode` through the OP's own DSN), PostgreSQL 14 or later, or SQLite. `op.New` refuses MariaDB, an older MySQL and a non-strict session; it does not check the PostgreSQL version. With pgx and `sslmode=verify-ca`, configure a specific server root certificate if you intend to check only the certificate chain; without one, pgx v5.14.0 also checks the host name. See [Persistent storage (SQL)](/use-cases/sql-store#postgres-pgx).
- The schema is applied once per release from a deploy job, either by your migration tool from `Store.Migrations()` or by `Store.Migrate(ctx)`, not from every replica's startup. See [Storage maintenance](/operations/storage-maintenance).
- On MySQL, the indexes and the binary collations of an existing database come from the files in `Store.Migrations()`, which `Store.Migrate` or your tool applies. The schema check reports a missing index and, on MySQL, an identifier column whose collation is not `utf8mb4_0900_bin` and a column that `000007_v1.6.0` widens and that is still too short. See [Persistent storage (SQL)](/use-cases/sql-store#sql-migration-before-first-request).
- `op.New` checks at startup the schema of the tables the configuration uses, so a missing table or column stops the start-up instead of failing a later request; `Store.ValidateSchema` validates all tables in a deploy gate. See [Persistent storage (SQL)](/use-cases/sql-store#sql-migration-before-first-request).
- A retention sweep (`Store.GC` or `RunGC`) is scheduled on one replica. One is enough, and sweeps that overlap on several replicas are safe, so no leader election is needed. Nothing else deletes expired rows, so the tables grow without bound until it runs. See [Storage maintenance](/operations/storage-maintenance#schedule-retention-gc).
- Backups and recovery targets are set for each substore. See [Backup & disaster recovery](/operations/backup).

## Network and clients

- `op.WithTrustedProxies` lists the CIDRs of the reverse proxy or ingress, so the OP sees the real client address and scheme. Without it the `X-Forwarded-*` headers are ignored. Name the proxy's addresses or its private range: `0.0.0.0/0` and `::/0` give a startup warning here, and `op.New` refuses them with `op.WithMTLSProxy`. See [Mount on your router](/getting-started/mount#client-ip-and-withtrustedproxies).
- Static clients are synchronised with `op.SyncStaticClients` from a deploy job before the new version starts. A changed definition is refused at startup until then. See [Client onboarding](/use-cases/client-onboarding).
- The security profile is chosen on purpose, and the `startup.profile` audit event shows the posture you deployed. Without `op.WithProfile` PKCE is required of every client; a relying party that cannot send it is admitted only by declaring `profile.OIDCCore`. See [Declaring a security profile](/use-cases/security-profile).
- Every static confidential client has a plaintext `Secret` of at least 32 bytes (mint one with `op.NewClientSecret`) or a `SecretHash`; `op.New` refuses a shorter `Secret`. See [Client onboarding](/use-cases/client-onboarding).
- Clients that send DPoP proofs sign the endpoint URL the OP advertises in discovery, not an internal address behind the proxy; any other URL is refused whatever the profile.

## Running it

- No `op.WithAllowInsecureOutboundForDev` or `op.WithAllowLocalhostIssuerForDev` is in the production option list; both exist for a development issuer, and `op.New` refuses the former against any other.
- `op.WithLogger` is set, also when `op.WithAuditLogger` is. The cause of a failed request is written only there: audit events carry no error text. Without it, request-time operational logs are discarded, and so are audit records unless `op.WithAuditLogger` is set; `op.New` logs a warning about that. See [Observability](/operations/observability).
- An alert exists for the audit event `endpoint.server_error`. It is raised once per request when a fault inside the OP changed the outcome, even if the answer does not show it (a revocation that failed still answers 200). A request its client gave up on raises nothing. See [Observability](/operations/observability).
- The container memory limit allows `GOMAXPROCS × 64 MiB` for hashing. Each password check and each `client_secret` check runs Argon2id at 64 MiB and about 90 ms, and checks run concurrently up to `GOMAXPROCS`. A high-rate machine-to-machine client avoids the cost with `op.WithHighEntropyClientSecrets`. See [Service-to-service (client_credentials)](/use-cases/client-credentials).
- Replicas share the session, grant and replay-set stores. With DPoP server nonces enabled they also share one `op.DPoPNonceSource`, and a login flow with a password or second-factor step has a durable, shared lockout store. See [Multi-instance deployment](/operations/multi-instance).
- Shutdown stops the HTTP server first, then calls `Provider.Shutdown` so queued back-channel logout deliveries finish, and closes the store only when both returned nil. Each call has a context of its own, and `Provider.Shutdown` has at least 90 seconds. The container's stop period covers both. See [Multi-instance deployment](/operations/multi-instance#graceful-shutdown-and-detached-logout).
- If the handler is built with `op.NewReloadable`, a key or option change is applied with `Reload`, and the same option list is used at startup and on every reload. See [Key rotation](/operations/key-rotation#reload-without-a-restart).
