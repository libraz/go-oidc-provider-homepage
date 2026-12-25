---
title: 概念を学ぶ
description: 最初のログイン、OIDC の役割とフロー、必要な機能の参照など、目的に合う読み方を選べます。
---

# 概念を学ぶ

ここでは、本ライブラリが扱うプロトコルと設定上の選択肢を説明します。ページはトピック別に並べてあります。すべてを順番に読む必要はなく、作業に関係するページを選んでください。

::: tip 目的に合わせて選ぶ
- **まずブラウザログインを試したい。** [最初のログインの手順](/ja/getting-started/start-here#first-login)で本体リポジトリを取得し、OP と RP を起動してデモユーザでサインインします。
- **OAuth / OIDC が初めて。** [OAuth 2.0 / OIDC 入門](/ja/concepts/oauth2-oidc-primer)を読んでから[認可コード + PKCE](/ja/concepts/authorization-code-pkce)へ進みます。用語が分からないときは[用語集](/ja/concepts/glossary)を参照してください。
- **社内ログインサービスを作る。** [go-oidc-provider とは](/ja/why)を読み、[ここから始める](/ja/getting-started/start-here)か[ユースケース](/ja/use-cases/)から構成を選びます。
- **既存 OP を使って Go アプリにサインインしたい。** アプリは RP です。本パッケージは OP を作る側のものです。役割の違いは[入門](/ja/concepts/oauth2-oidc-primer)で説明します。
- **特定のフローや機能を調べたい。** 下の該当ページを直接開いてください。前提知識があるページは、必要な説明へリンクしています。
:::

## 役割と設定の基礎

「OP」「RP」「RS」「JWT」「PKCE」のいずれかが曖昧であれば、ここから始めてください。

- [OAuth 2.0 / OIDC 入門](/ja/concepts/oauth2-oidc-primer) — 3 つの役割、それらが共有する 1 つの流れ、そしてドキュメントの残りで繰り返し出てくる略語の早見表。

## OP とクライアントの登録

以降のすべてのページが前提にしている語彙です。処理の流れやトークンの話はまだ出てこず、OP とそのクライアントを識別する文字列・URL・鍵を扱います。

- [issuer / 発行者](/ja/concepts/issuer) — OP の識別 URL、`iss` claim、そしてなぜ正規形がただひとつでなければならないか。
- [redirect URI](/ja/concepts/redirect-uri) — RP が登録する値、なぜ完全一致が現代の標準なのか、本ライブラリがどう検証するか。
- [クライアント種別](/ja/concepts/client-types) — `confidential` と `public`、それぞれが対応するクライアント認証方式。
- [scope と claim](/ja/concepts/scopes-and-claims) — scope が何を許可し、claim が何を運ぶか、`openid`/`profile`/`email` が userinfo 応答にどう対応するか。
- [discovery](/ja/concepts/discovery) — `/.well-known/openid-configuration`、RP がそこから何を読むか、OP が安定させるべき項目は何か。
- [JOSE 入門（JWS / JWE / JWK / JWKS / kid）](/ja/concepts/jose-basics) — JWS、JWE、JWK、JWKS、`kid`、そしてどのページにも繰り返し現れるアルゴリズム名。

## フローを選ぶ

よく使うフローは、それぞれ異なる目的に対応します。人がブラウザでサインインする場合は認可コード + PKCE を使い、RP が後でアクセスを更新する場合はリフレッシュトークンを追加します。ユーザを伴わずバックエンドサービスが自身として認証する場合は client credentials を使います。

- [認可コードフロー + PKCE](/ja/concepts/authorization-code-pkce) — ユーザ向けの既定フロー。`OIDCCore` プロファイルを宣言しない限り、PKCE は全クライアントで必須。
- [リフレッシュトークン](/ja/concepts/refresh-tokens) — 長寿命セッションの仕組み、ローテーション、RFC 9700 の再利用検知のルール。
- [Client Credentials](/ja/concepts/client-credentials) — サービス間通信。ユーザなし、リフレッシュトークンなし、クライアントが自身を認証するだけ。

## 発行されるトークンを理解する

OP が実際に発行するもの、そしてなぜ「JWT か opaque か」が仕様の選択ではなく運用の選択なのか。

- [ID トークン / アクセストークン / userinfo](/ja/concepts/tokens) — 2 つのトークン、2 つの audience、2 つの目的。よくある混同源。
- [アクセストークンの形式（JWT と opaque）](/ja/concepts/access-token-format) — JWT アクセストークン（RFC 9068） を選ぶべき場面、opaque を維持すべき場面、introspection のコスト。

## OP のセッションと同意

トークンが発行された後、ユーザは OP にセッションを持ち、何に同意したかの記録が残ります。この 2 つのページは、ほとんどの処理が残す OP 側の状態を扱います。

- [セッションとログアウト](/ja/concepts/sessions-and-logout) — OP のセッションと RP のセッション、RP-Initiated Logout、Back-Channel Logout。
- [同意](/ja/concepts/consent) — 同意画面が記録するもの、スキップできる条件、本ライブラリでのファーストパーティクライアントのモデル化。

## トークンの盗難に備える

bearer トークンは「持っている人なら誰でも使える」トークンです。送信者制約付きトークンは、クライアントが保持を証明できる鍵にトークンを結び付けます。まず選び方ガイドを読んでください。DPoP や mTLS がそもそも必要かどうかを、そこで判断できます。

- [送信者制約 — DPoP と mTLS の選び方](/ja/concepts/sender-constraint) — 必要になる場面、2 つの方式の選び方。
- [DPoP](/ja/concepts/dpop) — リクエストごとに署名された JWT による所持証明。Web に馴染む選択肢。
- [mTLS](/ja/concepts/mtls) — クライアントの TLS 証明書による所持証明。インフラ側の負担が大きく、一部の FAPI 配備では必須。

## 特定の要件に対応するフローとプロファイル

頻度の低い処理やプロファイルです。具体的な必要があるとき — TV のような機器、電話を認証器にする構成、サービス間のトークン交換、FAPI を要求する規制 — に限って読んでください。

- [Device Code（RFC 8628）](/ja/concepts/device-code) — 入力が制約されたデバイス: TV、CLI、IoT。
- [CIBA](/ja/concepts/ciba) — リクエストを発する機器にブラウザがない構成での、電話への push 認証。
- [ブラウザを使わないフロー（CIBA と Device Code）](/ja/concepts/no-browser-flows) — 要求元の機器にブラウザがないとき、2 つのどちらを選ぶか。
- [Token Exchange（RFC 8693）](/ja/concepts/token-exchange) — 別の audience や actor を持つトークンへの交換。
- [JARM（署名付き認可レスポンス）](/ja/concepts/jarm) — OP による認可レスポンス自体の署名。FAPI 2.0 Message Signing の方式の 1 つ。
- [FAPI 2.0 入門](/ja/concepts/fapi) — PAR + 送信者制約 + 厳格なクライアント認証をひとつにまとめたプロファイル。Open Banking などの規制対象 API で採用されています。

## ヘルプ

概念ページに答えがない質問がある場合はこちら。

- [FAQ](/ja/faq) — 繰り返し聞かれる質問への短い答え。本ページとほぼ同じ並びで整理しています。
