---
title: FAPI 2.0 Message Signing
description: profile.FAPI2MessageSigning が FAPI2Baseline に足す要件（署名付き request object、JARM、署名付き introspection、DPoP nonce source）の一覧。
pageClass: pg-use-cases-fapi2-message-signing
---

# ユースケース — FAPI 2.0 Message Signing

組織をまたいで認可リクエストと認可レスポンスを署名検証できる必要がある場合に使います。Baseline の上に成り立ち、RP は `/par` に送るリクエストに署名し、ブラウザ経由で戻る JARM response を処理します。署名付きメッセージが連携要件や監査要件に含まれるときに選んでください。そこまでの要件がなければ Baseline の方がシンプルです。

`profile.FAPI2MessageSigning` は、[FAPI 2.0 Baseline](/ja/use-cases/fapi2-baseline) に 3 つの署名付きメッセージ（認可リクエスト、認可レスポンス、introspection レスポンス）を加えたものです。Baseline のページに挙げた内容はすべてそのまま当てはまります。PAR、PKCE、DPoP または mTLS、`private_key_jwt` または証明書によるクライアント認証、クライアント assertion の `aud` を issuer だけにすること、ローテーションしないリフレッシュトークンです。このページが扱うのは、そこから変わる点だけです。

```go
op.New(
  /* FAPI2Baseline と同じオプション */
  op.WithProfile(profile.FAPI2MessageSigning),
  op.WithDPoPNonceSource(nonces), // DPoP が有効な間は必須。下記を参照
)
```

::: details このページで触れる仕様
- [FAPI 2.0 Message Signing](https://openid.net/specs/fapi-message-signing-2_0.html) — 最終版
- [RFC 9101](https://datatracker.ietf.org/doc/html/rfc9101) — JWT-Secured Authorization Request (JAR)
- [JARM](https://openid.net/specs/oauth-v2-jarm.html) — JWT-Secured Authorization Response Mode
- [RFC 9701](https://datatracker.ietf.org/doc/html/rfc9701) — JWT Response for OAuth Token Introspection
- [RFC 9449](https://datatracker.ietf.org/doc/html/rfc9449) — DPoP
:::

## プロファイルが入れるもの、利用者が用意するもの

Message Signing は、[Baseline の表](/ja/use-cases/fapi2-baseline#what-the-profile-does-and-what-you-supply)の内容をすべて含み、次の行が加わります。

| プロファイルが入れるもの | 利用者が用意するもの |
|---|---|
| `/par` では署名付き JAR request object が必須。ブラウザは後から `client_id` と返された `request_uri` を `/auth` に送る | 各クライアントの鍵セット（`JWKS` または `JWKSURI`）と、`PS256`・`ES256`・`EdDSA` で署名するクライアント |
| JARM response（`response_mode=jwt` など）: `/auth` のレスポンスは署名付き JWT | 署名付き PAR request に対応する JARM の `response_mode` を含め、OP の JWKS で JARM response を検証できるクライアント |
| 署名付き introspection: `/introspect` は RFC 9701 の JWT で応答 | リソースサーバが呼ぶ場合は `feature.Introspect`、署名付き応答を検証するリソースサーバ（[API を保護する](/ja/use-cases/resource-server#with-a-fapi-2-0-op)） |
| DPoP が有効な間は DPoP nonce のチャレンジ | nonce source: レプリカ 1 台なら `op.NewInMemoryDPoPNonceSource`、複数なら `op/storeadapter/redis` の `Store.DPoPNonceSource` など共有できるもの |

Baseline の表もこの表も、すべてのレプリカで共有するストアと、プロキシの背後では `op.WithTrustedProxies`（mTLS ならさらに `op.WithMTLSProxy` と `op.WithMTLSRootCAs`）を前提にしています。動かせる版は [`examples/54-fapi2-message-signing`](https://github.com/libraz/go-oidc-provider/tree/main/examples/54-fapi2-message-signing) です。

## チェックリスト

### 署名付き request object が必須になる

認可リクエストは、署名付き JAR request object として `/par` に送ります。ブラウザから `/auth` へ送るのは request object ではなく、`client_id` と `/par` が返した `request_uri` です。Baseline は `/par` で署名のない認可パラメータも受け付けますが、Message Signing は拒否します。JARM response を受け取るには、署名付き object に `response_mode=jwt` など対応する JARM の response mode も含めてください。

- OP が request object を検証できる鍵セット（`JWKS` または `JWKSURI`）を、クライアントに登録します。`private_key_jwt` のクライアントなら、すでに持っています。
- クライアントの署名は `PS256`、`ES256`、`EdDSA` のいずれかで、`RS256` は拒否されます。
- `response_mode=jwt` など、認可パラメータをすべて署名付き object に入れてください。`/par` では署名されていない form パラメータとマージせず、object が置き換えます。その後、`/auth` には `client_id` と `request_uri` だけを送ります。
- オブジェクトの `iat` は最大 60 分前まで許容されます（`profile.MaxRequestObjectAge`）。`exp` は `nbf` から 60 分以内でなければならず、それより長い有効期間は `invalid_request_object` になります。

### 認可レスポンスは JARM になる

対応する JARM response mode を選び、レスポンス段階まで進んだ認可リクエストでは、`/auth` は成功応答やリダイレクト可能な OAuth エラーを OP の有効な署名鍵で署名した JWT に包みます。クライアントは署名付き PAR request で `response_mode=jwt` などの JARM mode を指定します。プロファイルが `feature.JARM` を有効にします。RP は OP の JWKS で JWT を検証し、その claim から `code`、`state`、`iss` を読み取ります。クライアントや response mode を特定する前に起きた エンドポイント内部の失敗などは、通常の OAuth エラー応答になる場合があります。

### introspection レスポンスが署名される

`/introspect` をマウントしている場合、成功レスポンスはすべて RFC 9701 の JWT 形式になり、呼び出し側が送った `Accept` ヘッダやクライアントのメタデータにかかわらず、OP の有効な鍵で署名されます。プロファイル自体はこのエンドポイントをマウントしません。リソースサーバが呼び出すなら `feature.Introspect` を有効にし、呼び出し側が署名付き JWT のレスポンスを受け付けて JWKS で検証できることを確認してください。

### DPoP が有効な間は DPoP nonce source が必須になる

DPoP が有効で nonce source が未設定だと、`op.New` は `WithProfile(profile.FAPI2MessageSigning) requires a DPoP nonce source because DPoP is active` というエラーで失敗します。DPoP が有効になるのは、`feature.DPoP` を指定した場合と、`feature.DPoP` も `feature.MTLS` も指定しなかったためにプロファイルが DPoP を自動で選んだ場合です。送信者制約に `feature.MTLS` を選んだ OP は、nonce source を必要としません。

この要件は本ライブラリのプリセットによるものです。最終版の FAPI 2.0 Security Profile と Message Signing 仕様では DPoP nonce は任意なので、適合の主張はこの要件に左右されません。source を設定すると、`/token`、`/par`、`/userinfo` は、受理できる nonce を含まない proof に `use_dpop_nonce` と新しい `DPoP-Nonce` ヘッダで応答します（[DPoP nonce フロー](/ja/use-cases/dpop-nonce)）。`profile.FAPICIBA` も同じ要件を持ちます。

### 複数レプリカでは nonce source を共有する

`op.NewInMemoryDPoPNonceSource` はプロセス内で閉じているため、あるレプリカが発行した nonce は別のレプリカでは通用しません。`op/storeadapter/redis` の Redis source を使ってください。

```go
nonces, err := redisStore.DPoPNonceSource(time.Minute)
if err != nil {
  log.Fatal(err)
}
op.WithDPoPNonceSource(nonces)
```

store のキー prefix を共有するレプリカは、nonce の状態も共有します。障害時の挙動は [複数インスタンス運用](/ja/operations/multi-instance#dpop-server-nonce-ストア) にあります。

## 変わらないもの

クライアント認証の選択肢、`aud` の規則、ローテーションしないリフレッシュトークン、アクセストークン 10 分の上限、`WithPARTTL` の上限、`redirect_uri` の完全一致、TLS まわりの判断（プロキシの扱い、`op.FAPITLSConfig` に必要な RSA 証明書）は Baseline と同じです。これらは Baseline のページを参照してください。

## 次に読む

- [FAPI 2.0 Baseline](/ja/use-cases/fapi2-baseline) — このページの土台になるプロファイル。
- [DPoP nonce フロー](/ja/use-cases/dpop-nonce) — nonce のやり取りと組み込み手順。
- [FAPI 2.0 入門](/ja/concepts/fapi) — 署名付きメッセージそれぞれの目的。
- [JARM](/ja/concepts/jarm) — 署名付き認可レスポンスの組み立てと検証。
