---
title: Public / Internal スコープ
description: scope を「discovery に出す（Public）」と「管理用途で出さない（Internal）」に分離 — OP は前者だけ宣伝、両方発行。
---

# ユースケース — Public / Internal スコープ

## そもそも scope とは

OAuth 2.0（RFC 6749 §3.3）における **scope** は、クライアントが `/auth` 要求に付けて *どんな種類のアクセスを要求するか* を表す文字列です（例: `email` / `profile` / `billing.read`）。OP が許可する scope を決め、アクセストークンに許可された scope が乗り、リソースサーバが API 認可判断に使います。

OIDC Core 1.0 §3.1.2.1 では `openid` が OIDC リクエストを示し、§5.4 では `profile`、`email`、`address`、`phone` がユーザ claim に対応します。配備独自の scope も定義できます。このページでは、それらを **公開 scope**（Discovery に掲載し、同意画面にも表示）と **内部 scope**（許可したクライアントだけが使え、Discovery には掲載しない）に分ける方法を説明します。

::: details このページで触れる仕様
- [RFC 6749](https://datatracker.ietf.org/doc/html/rfc6749) — OAuth 2.0 Authorization Framework, §3.3（scope）
- [OpenID Connect Core 1.0](https://openid.net/specs/openid-connect-core-1_0.html) — §5.4（`profile` / `email` / … と claim 集合の対応）
- [OpenID Connect Discovery 1.0](https://openid.net/specs/openid-connect-discovery-1_0.html) — `scopes_supported`
:::

::: details 用語の補足
- **Scope と claim** — *scope* はクライアントが `/auth` に付けて *どんな種類のアクセスを要求するか* を表す文字列（`email`、`billing.read` など）。*claim* は最終的に `id_token` や `/userinfo` に乗る identity の key/value（`email`、`email_verified` など）。scope は粗い単位で、1 scope は claim の *束* に対応します。claim 単位の細かい制御は [Claims リクエストパラメータ](/ja/use-cases/claims-request) を参照。
- **`scopes_supported`** — OP が公開する scope を列挙する discovery フィールド。RP はこれを見て要求可能な scope を知ります。掲載されない scope でも発行は可能です — `scopes_supported` は *公開リスト* であって *認可* ではありません。
:::

> **ソース:** [`examples/60-scopes-public-private`](https://github.com/libraz/go-oidc-provider/tree/main/examples/60-scopes-public-private)

## 分離の宣言

`op.PublicScope(name, label)` と `op.InternalScope(name)` は `Scope` 値を返すコンストラクタです。scope 名に使えるのは、空白、二重引用符、バックスラッシュを除く印字可能な ASCII 文字で、それ以外は `op.New` が拒否します。`op.WithScope` に 1 つずつ渡します:

```go
op.WithScope(op.PublicScope("billing.read", "請求データの閲覧")),
op.WithScope(op.InternalScope("internal:audit")),
```

`PublicScope`:
- `scopes_supported` に掲載されます。
- 自身の seed の `Scopes` に列挙した任意の登録 RP に発行できます。

`InternalScope`:
- `scopes_supported` には **掲載されません**。
- 受理可否は `Scope.AllowedClients` で制御されます。空のリストはどの RP からも要求可能、要素を持つリストはそのリストに掲載されたクライアントのみ受理し、それ以外は RFC 6749 §5.2 の `invalid_scope` で拒否されます。
- OIDC 標準の scope 名で `InternalScope` を作ろうとすると `op.New` が拒否します。discovery 文書が OIDC Discovery 1.0 §3 に違反しないようにするためです。

Public かどうかが決めるのは discovery への掲載だけです。同意画面に出るかどうかは `Public` と無関係で、ユーザに同意を求める場面では、要求された scope が public でも internal でもすべて並びます。組み込みの画面は、各 scope の `Name` と、設定されていれば `Description` を表示します。`PublicScope(name, label)` はラベルを `Scope.Title` に保存しますが、同意画面には `Title` が渡りません。ユーザ向けの説明文を出すには、構造体の形（`op.Scope{Name: ..., Description: ..., Public: true}`、次節参照）を使ってください。[カスタム同意 UI](/ja/use-cases/custom-consent-ui) が受け取るのも、同じ `Name`、`Description`、`Required` です。

::: tip OIDC 標準スコープ
`openid`、`profile`、`email`、`address`、`phone`、`offline_access` は組み込み既定で自動登録されます。明示宣言は不要 — 例は **OP 独自の** scope カタログに焦点を当てています。
:::

## カスタム claim を `Scope.Claims` で開示する

カスタム scope は、`Scope.Claims` スライスに claim 名を列挙することで、その scope が `/userinfo` で開示する claim を宣言できます。scope が granted されると、OP は標準 OIDC マッピングと並んで、宣言された claim 名を `/userinfo` 応答に乗せます:

```go
op.WithScope(op.Scope{
    Name:        "billing.read",
    Title:       "請求情報",
    Description: "請求履歴の閲覧",
    Claims:      []string{"billing_tier", "billing_account_id"},
    Public:      true,
}),
```

クライアントに `billing.read` が付与されると、`/userinfo` 応答には `profile` / `email` 等が開示するものに加えて `billing_tier` と `billing_account_id` が乗ります。`UserStore`（または interaction driver に組み込まれた claim resolver）が当該 subject に対してその claim 名を実際に提供している場合に限ります。

::: tip カスタム scope は宣言済 claim を開示します
設定済みの scope カタログは、実行時の scope → claim 名マップに反映されます。カスタム scope が付与されると、`/userinfo` は `Scope.Claims` に宣言された claim 名を自動で開示します。ただし、その subject に該当 claim の値が存在する場合に限ります。
:::

::: info OIDC 標準 scope は影響を受けません
`profile` / `email` / `address` / `phone` は OIDC Core §5.4 で定義されている claim マッピングをそのまま保ちます。`Scope.Claims` はカスタム scope のための hook です — 通常運用で標準 scope の claim 集合を上書きする必要はありません。標準 scope の `Public: true` を外すと `op.New` が拒否します。
:::

## scope の claim を ID Token に載せる

既定では、scope の claim は `/userinfo` からだけ返されます。OIDC Core 1.0 §5.4 は、リクエストがアクセストークンを求める場合、`profile`、`email`、`address`、`phone` の claim は UserInfo エンドポイントから返し、ID Token は小さく保つとしています。`op.WithIDTokenScopeClaims` は、この規則から意図的に外れるオプションです。ID Token にも claim を書き込みたい scope を指定します。

```go
op.WithScope(op.Scope{
    Name:   "billing.read",
    Claims: []string{"billing_tier"},
    Public: true,
}),
op.WithIDTokenScopeClaims("profile", "email", "billing.read"),
```

- 対象は `authorization_code`、`refresh_token`、`device_code`、CIBA の各 grant です。custom grant の ID Token はハンドラが組み立てるため、影響を受けません。
- 応答の scope に、その claim を開放する scope が含まれるときに、claim が追加されます。refresh では、最初に付与された scope ではなく、リクエストで絞った後の scope が基準です。
- ユーザのレコードにない claim は載りません。`UserStore` が未設定なら、何も追加されません。
- `claims` リクエストパラメータとは組み合わせて使えます。そこで名指しされた claim は、そのリクエストの `value` / `values` の制約で決まります。制約を満たさなければ、指定した scope が開放する claim でも載りません。
- `profile` と `address` は claim が多く、ID Token がその分大きくなります。クライアントがトークンから読む scope だけを指定してください。

次の設定は `op.New` が拒否します。`profile`、`email`、`address`、`phone`、または `Claims` が空でない登録済みの custom scope のどれでもない名前。名前が `openid`、`offline_access`、空文字のいずれかである場合。引数のない呼び出し、2 回の呼び出し。さらに、ID Token が予約している claim（`iss`、`sub`、`aud`、`iat`、`exp`、`auth_time`、`nonce`、`acr`、`amr`、`azp`、`at_hash`、`c_hash`、`sid`）を `Claims` に含む custom scope も拒否します。発行時に黙って落とさず構築時に失敗させるので、設定ミスは起動時に分かります。このオプションが解決する audience の問題は、[同じ SPA から API と `/userinfo` を呼ぶ](/ja/use-cases/resource-server#同じ-spa-から-api-と-userinfo-を呼ぶ)を参照してください。

## クライアント単位の許可リスト

クライアントの `Scopes` に scope を追加します:

```go
op.WithStaticClients(
  op.PublicClient{
    ID:           "billing-app",
    RedirectURIs: []string{"https://billing.example.com/callback"},
    Scopes:       []string{"openid", "billing.read"},
  },
  op.PublicClient{
    ID:           "audit-dashboard",
    RedirectURIs: []string{"https://audit.example.com/callback"},
    Scopes:       []string{"openid", "internal:audit"},
  },
)
```

クライアントが許可リストに無い scope を要求すると `invalid_scope` で拒否されます — カタログとクライアント許可は **AND** で評価されます。Internal scope は加えて `Scope.AllowedClients` との AND が掛かるため、その allow list に無いクライアントは scope を自身に列挙していても拒否されます。

## 確認

```sh
curl -s http://localhost:8080/.well-known/openid-configuration | jq .scopes_supported
# [
#   "openid", "profile", "email", "address", "phone", "offline_access",
#   "billing.read"
# ]
```

`internal:audit` は含まれません。それが狙いです。

## いつ使うか

| シナリオ | 選択 |
|---|---|
| 同じ OP に社内管理アプリを乗せ、ユーザ向け discovery には隠したい | `InternalScope` |
| 限定許可リストで段階公開中の β scope | `InternalScope` + scope 自体の `AllowedClients` を埋める |
| 全 scope を公開し誰でも要求できる API marketplace | すべて `PublicScope` |
