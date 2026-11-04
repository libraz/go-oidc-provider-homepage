---
title: 構成を選ぶ
description: Web SSO、B2B SaaS、モバイル、SPA、マシン間通信、FAPI 2.0 から配備の形を選び、クライアント種別、プロファイル、送信者制約、example を確認します。
pageClass: pg-getting-started-choose-configuration
---

# 構成を選ぶ

多くの OP は 7 つの配備の形のどれかに当てはまります。質問に答えて 1 つに絞り込むか、カードを見比べて自分の配備に合う形を探し、そのカードにあるガイドを読んでください。カードの各項目は、その形に必要な選択肢で、ライブラリが許す唯一の選択ではありません。

<ConfigWizard />

既定のテーブルとは、パスワードログインを使う認可コードフローの OP が読む 13 個のテーブルです。一覧とオプションごとに増えるテーブルは [`TABLES.md`](https://github.com/libraz/go-oidc-provider/blob/main/op/storeadapter/sql/schema/TABLES.md#which-tables-a-configuration-reads) にあります。どの形を選んでも migration ファイルはすべて適用してください。構成のどの機能も書き込まないテーブルは、空のままです。同梱の `oidc_users` テーブルが必要なのは、アダプタ自身のユーザストアを渡す場合だけです。自前の users テーブルを使う一般的な構成（[既存のデータベースに組み込む](/ja/getting-started/existing-db)）では要りません。

## カードの項目の読み方

- **クライアント種別** は `op.WithStaticClients` に渡す seed です。seed が token endpoint の認証方式を決めます。`op.PublicClient` は PKCE を伴う `none`、`op.ConfidentialClient` はクライアントシークレット、秘密鍵と証明書の seed は非対称方式です。動的登録や管理 API でも、実行時に同じ種類のクライアントを作れます（[クライアントオンボーディングのパターン](/ja/use-cases/client-onboarding)）。
- **プロファイル** は OP に 1 つで、クライアントごとではありません。`profile.OAuth21` は `op.WithProfile` を指定しない OP の既定で、要求するのは PKCE だけです。FAPI プロファイルはすべてのクライアントの認証を非対称方式に絞るため、public クライアントや共有シークレットのクライアントとは同じ OP に同居できません。SPA と FAPI の API は別々の OP として動かすか、FAPI プロファイルを使わない構成にします。
- **同意** は、静的クライアントが `op.WithFirstPartyClients` に挙がっていなければ表示されます。この一覧に指定できるのは静的に seed したクライアントだけで、FAPI 2.0 プロファイルとは併用できず拒否されます。
- **送信者制約** はトークンを鍵または証明書に結び付けます。FAPI プロファイルは必須とし、ほかの形は `feature.DPoP` か `feature.MTLS` を有効にしない限り bearer トークンで動きます。2 つの比較は [送信者制約](/ja/concepts/sender-constraint) にあります。
- **subject 種別** は、`op.WithPairwiseSubject` を設定し、クライアントが `pairwise` を求めたときだけ pairwise になり、それ以外は `public` です。grant ができた後でモードは変えられないため、公開前に決めてください。

## 形を混在させる

`profile.OAuth21` の下では、1 つの OP が複数のクライアント種別を同時に扱えます。ファーストパーティの Web アプリ、SPA、ネイティブアプリ、マシンクライアントは seed だけが違います。OP 全体で決める設定は、プロファイルと grant の集合です。`op.WithGrants` は既定の grant 集合を置き換えるため、ブラウザログインとマシンクライアントの両方を持つ OP では、`grant.AuthorizationCode`、`grant.RefreshToken`、`grant.ClientCredentials` をすべて列挙します。

## テナントがユーザを持つ場合 {#テナントがユーザを持つ場合}

OP の issuer は 1 つだけです。`op.WithIssuer` は単一値で、issuer はすべてのトークンの `iss` であり、discovery 文書の起点でもあります。テナントごとにユーザを持ち、テナントごとに別の issuer にしたい場合は、テナントごとに `op.Provider` を 1 つ立てます。それぞれに専用のストアを渡すか、共有データベース上で `oidcsql.WithTablePrefix` によりテーブル prefix を分け、issuer のパス（`https://login.example.com/tenant-a`、`https://login.example.com/tenant-b`）の下にマウントします。サブパス形式と 2 つの discovery の位置は [Issuer](/ja/concepts/issuer) にあります。上の B2B SaaS のカードは、テナントが 1 つの OP の RP で、`sub` だけを分ける構成であり、ここで述べる構成とは別です。

## 次に読む

- [ここから始める](/ja/getting-started/start-here) — 目的からページを選びます。
- [必須オプション](/ja/getting-started/required-options) — `op.New` が起動を拒否する条件です。
- [セキュリティプロファイルの宣言](/ja/use-cases/security-profile) — プロファイルの比較です。
