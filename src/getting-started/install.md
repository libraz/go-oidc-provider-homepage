---
title: Install
description: Adding go-oidc-provider to a Go module.
---

# Install

## Add the module to your project

Check your Go version with `go version`. This module requires Go 1.26.0 or newer.

Use the directory that contains your application's `go.mod`. If the project already has a Go module, run:

```sh
go get github.com/libraz/go-oidc-provider@v1.6.0
```

For a new project, create a directory and initialize its module first:

```sh
mkdir my-oidc-provider
cd my-oidc-provider
go mod init example.com/my-oidc-provider
go get github.com/libraz/go-oidc-provider@v1.6.0
```

`example.com/my-oidc-provider` is a placeholder module path. Replace it with your repository path when you publish the module.

If you use the SQL, Redis, or DynamoDB adapter sub-modules, pin them to the same tag:

```sh
go get github.com/libraz/go-oidc-provider/op/storeadapter/sql@v1.6.0
go get github.com/libraz/go-oidc-provider/op/storeadapter/redis@v1.6.0
go get github.com/libraz/go-oidc-provider/op/storeadapter/dynamodb@v1.6.0
```

The module needs **Go 1.26.0 or newer** (the `go.mod` directive is `go 1.26.0`). The release itself is built and tested with the pinned `toolchain go1.27.5`. That line does not bind your build: use Go 1.26.12, 1.27.5 or later, which carry the standard library's current security fixes.

## Packages and sub-modules

| Import path | When to import |
|---|---|
| `github.com/libraz/go-oidc-provider/op` | Always. This is the public API. |
| `github.com/libraz/go-oidc-provider/op/storeadapter/inmem` | Reference, dev and test store. Part of the main module. |
| `github.com/libraz/go-oidc-provider/op/storeadapter/sql` | Durable store on SQLite, MySQL or Postgres. Sub-module, so DB drivers stay out of your `go.sum` until you use it. |
| `github.com/libraz/go-oidc-provider/op/storeadapter/redis` | Volatile substores (sessions, interactions, consumed JTIs), meant to be paired with a durable store through `composite`. Sub-module. |
| `github.com/libraz/go-oidc-provider/op/storeadapter/dynamodb` | DynamoDB store. Sub-module, so the AWS SDK stays out of your `go.sum` until you use it. |
| `github.com/libraz/go-oidc-provider/op/storeadapter/composite` | Hot/cold splitter. Part of the main module. |

::: tip Sub-modules
The SQL, Redis, and DynamoDB adapters are published as Go sub-modules. You only pay the driver or AWS SDK dependency cost in modules that use them.
:::

## Stability

Versions are numbered as in Semantic Versioning, with one difference: a minor release may contain breaking changes to the stable API. [`CHANGELOG.md`](https://github.com/libraz/go-oidc-provider/blob/main/CHANGELOG.md) marks each of them **BREAKING** and says what to do, so read its entry before you move to a new minor version.

v1.6.0 removes no exported symbol, but it refuses configurations, requests, stored records and custom stores that v1.5.0 accepted. Work through the upgrade list at the top of its entry before you deploy. The list is in the order to act: before deploying, custom stores, configuration, what client developers see, operations.

A deployment on the SQL adapter applies the migration files from `Store.Migrations()` (explained in [`MIGRATIONS.md`](https://github.com/libraz/go-oidc-provider/blob/main/op/storeadapter/sql/schema/MIGRATIONS.md)) before it runs a new release. Either apply them with your migration tool, or call `Store.Migrate(ctx)` once from a deploy job: it applies the same files in order and records its progress in a golang-migrate-compatible version table. `Store.Schema()` returns the complete current schema for reference. Also, `op.New` refuses to start when a table the configuration uses lacks a column the adapter needs.

Symbols marked `Experimental:` in godoc are not stable. The generated [experimental API manifest](https://github.com/libraz/go-oidc-provider/blob/main/api/experimental.txt) is the current list: Grant Management (`op.GrantManagementAction` and `op.WithGrantManagement`), Client ID Metadata Documents (`op.WithClientIDMetadataDocuments`), the ID-JAG profile of the JWT bearer grant and of token exchange, and the RISC event types delivered through Shared Signals (`op.AccountDisabled` and its siblings). Each follows a draft specification whose wire format may still change.

Everything else is stable, including the login and interaction surface (`op.LoginFlow`, `op.WithLoginFlow`, `op.WithInteractions`, `op.WithUI` with `op.HTMLUI`, `op.SPAUI` and `op.DriverUI`, and the `op/interaction` package) and the DynamoDB adapter (`op/storeadapter/dynamodb`).

## Next

- [Minimal OP](/getting-started/minimal): an OP you can run with `go run`, in about 30 lines.
- [Required options](/getting-started/required-options): what `op.New` insists on, and what it refuses to start without.
- [Mount on your router](/getting-started/mount): putting the handler on `net/http`, `chi` or `gin`.
