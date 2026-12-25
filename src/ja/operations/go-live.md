---
title: 本番投入チェックリスト
description: 本番トラフィックを受ける前に満たしておく条件を 1 行ずつ挙げ、それぞれを説明するページへリンクします。
outline: 2
---

# 本番投入チェックリスト

各項目は、本番投入前に満たしておく条件と、それを説明するページへのリンクです。[`examples/53-production-sql`](https://github.com/libraz/go-oidc-provider/tree/main/examples/53-production-sql) は、このうち大半を 1 つのプログラムにまとめています。

## 鍵

- 署名鍵と cookie 鍵を `op.LoadKeyset` と `op.LoadSymmetricKeys` で永続的な保管場所から読み込む。どのレプリカも同じ `kid` を公開し、再起動してもユーザがログアウトされません。[鍵ローテーション](/ja/operations/key-rotation)を参照してください。
- KMS や HSM にある署名鍵には、プロセスの起動時に接続できる。`op.New` が現用の鍵で 1 回署名するためです。[鍵ローテーション](/ja/operations/key-rotation)を参照してください。
- ローテーションの計画がある。退役中の署名鍵と cookie 鍵は、それが保護していたトークンとセッションの期限が切れるまで一覧に残します。[鍵ローテーション](/ja/operations/key-rotation)を参照してください。

## ストレージ

- SQL アダプタのデータベースは、厳格な `sql_mode` の MySQL 8.0.20 以降（OP 自身の DSN で `SELECT @@SESSION.sql_mode` を確認）、PostgreSQL 14 以降、SQLite のいずれかである。MariaDB、それより古い MySQL、厳格でないセッションは `op.New` が拒否します。PostgreSQL のバージョンは確認しません。pgx の `sslmode=verify-ca` で証明書チェーンだけを検証する場合は、サーバのルート証明書を設定してください。設定しない場合、pgx v5.14.0 はホスト名も検証します。[永続化（SQL）](/ja/use-cases/sql-store#postgres-pgx)を参照してください。
- スキーマはリリースごとにデプロイジョブから 1 回適用する。`Store.Migrations()` を自前のマイグレーションツールで適用するか `Store.Migrate(ctx)` を呼び、各レプリカの起動時には適用しない。[ストレージの保守](/ja/operations/storage-maintenance)を参照してください。
- MySQL では、既存データベースのインデックスとバイナリ照合順序は `Store.Migrations()` のファイルから入り、`Store.Migrate` かマイグレーションツールが適用する。スキーマの確認が報告するのは、インデックスの欠落と、MySQL では照合順序が `utf8mb4_0900_bin` でない識別子のカラム、`000007_v1.6.0` で広げるはずがまだ短いカラムです。[永続化（SQL）](/ja/use-cases/sql-store#sql-migration-before-first-request)を参照してください。
- 起動時に `op.New` が、設定が使うテーブルのスキーマを確認する。テーブルやカラムが足りなければ、後続のリクエストが失敗するのではなく起動が止まります。すべてのテーブルを検証するのは、デプロイ時のチェックでの `Store.ValidateSchema` です。[永続化（SQL）](/ja/use-cases/sql-store#sql-migration-before-first-request)を参照してください。
- retention sweep（`Store.GC` または `RunGC`）を、1 つのレプリカでスケジュールする。1 つで足り、複数のレプリカで重なって動いても安全なので、リーダー選出は要りません。期限切れの行を消す処理はほかにないため、sweep が動くまでテーブルは際限なく増え続けます。[ストレージの保守](/ja/operations/storage-maintenance)を参照してください。
- サブストアごとにバックアップと復旧目標を決めてある。[バックアップ / DR](/ja/operations/backup)を参照してください。

## ネットワークとクライアント

- リバースプロキシや ingress の CIDR を `op.WithTrustedProxies` に渡す。OP が実際のクライアントアドレスとスキームを認識します。未設定の間は `X-Forwarded-*` ヘッダを無視します。指定するのはプロキシのアドレスか、そのプライベートな範囲です。`0.0.0.0/0` と `::/0` は、ここでは起動時の警告になり、`op.WithMTLSProxy` では `op.New` が拒否します。[ルータへのマウント](/ja/getting-started/mount)を参照してください。
- static クライアントは、新しいバージョンを起動する前に、デプロイジョブから `op.SyncStaticClients` で同期する。定義を変更したまま同期しないと、起動時に拒否されます。[クライアントオンボーディングのパターン](/ja/use-cases/client-onboarding)を参照してください。
- セキュリティプロファイルを意図して選んである。`startup.profile` 監査イベントで、デプロイした姿勢を確認できます。`op.WithProfile` を渡さない場合は全クライアントに PKCE が必須になり、PKCE を送れない RP を受け入れるには `profile.OIDCCore` を宣言します。[セキュリティプロファイルの宣言](/ja/use-cases/security-profile)を参照してください。
- static の confidential クライアントはすべて、32 バイト以上の平文 `Secret`（`op.NewClientSecret` で生成）か `SecretHash` を持つ。それより短い `Secret` は `op.New` が拒否します。[クライアントオンボーディングのパターン](/ja/use-cases/client-onboarding)を参照してください。
- DPoP proof を送るクライアントは、discovery で OP が公開しているエンドポイント URL に署名する。プロキシの内側の内部アドレスなど、それ以外の URL に署名した proof は、プロファイルに関係なく拒否されます。

## 運用

- 本番のオプション一覧に `op.WithAllowInsecureOutboundForDev` と `op.WithAllowLocalhostIssuerForDev` を含めない。どちらも開発用 issuer のためのもので、前者は開発用以外の issuer に対して `op.New` が拒否します。
- `op.WithAuditLogger` を設定していても、`op.WithLogger` を設定する。失敗したリクエストの原因が出るのは `op.WithLogger` だけで、監査イベントにエラー文は入りません。未設定だと、リクエスト時の運用ログは破棄され、`op.WithAuditLogger` もなければ監査記録も破棄されます。その場合は `op.New` が警告を出します。[可観測性](/ja/operations/observability)を参照してください。
- 監査イベント `endpoint.server_error` にアラートを設定してある。OP 内部の障害が結果を変えたとき、リクエストごとに 1 回発火します。応答からは障害がわからない場合も含みます（失敗した revocation も 200 を返します）。クライアントが途中で打ち切ったリクエストでは発火しません。[可観測性](/ja/operations/observability)を参照してください。
- コンテナのメモリ上限に、ハッシュ計算用の `GOMAXPROCS × 64 MiB` を見込む。パスワードの検証も `client_secret` の検証も、1 回あたり 64 MiB・約 90 ms の Argon2id を実行し、同時実行は `GOMAXPROCS` までです。高頻度の machine-to-machine クライアントは `op.WithHighEntropyClientSecrets` でこのコストを避けられます。[サービス間（client_credentials）](/ja/use-cases/client-credentials)を参照してください。
- すべてのレプリカで、session、grant、replay 防御の集合のストアを共有する。DPoP の server nonce を有効にしている場合は同じ `op.DPoPNonceSource` も共有し、パスワードや第二要素のステップがあるログインフローには、永続的で共有されるロックアウトストアを用意する。[マルチインスタンス展開](/ja/operations/multi-instance)を参照してください。
- 停止時は先に HTTP サーバを止め、次に `Provider.Shutdown` を呼んでキューに残った back-channel logout の送信を終わらせ、どちらも nil を返したときだけストアを閉じる。それぞれの呼び出しに別の context を渡し、`Provider.Shutdown` には 90 秒以上を与えます。コンテナの停止猶予は、両方の合計を収められる長さにします。[マルチインスタンス展開](/ja/operations/multi-instance)を参照してください。
- ハンドラを `op.NewReloadable` で作っている場合は、鍵やオプションの変更を `Reload` で反映し、起動時と再読み込みのたびに同じオプション一覧を使う。[鍵ローテーション](/ja/operations/key-rotation)を参照してください。
