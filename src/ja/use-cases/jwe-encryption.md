---
title: JWE 暗号化 — id_token / userinfo / JARM / introspection
description: JWE の組み込み — 暗号化鍵集合を登録、JWE request_object を受理、出力応答をクライアントの use=enc JWK 宛に暗号化。
pageClass: pg-use-cases-jwe-encryption
---

# ユースケース — JWE 暗号化（RFC 7516）

連携先から「ID トークンの内容を読めるのは受け取り先のアプリだけにしたい」と求められた場合を考えます。署名で改ざんは検出できますが、署名だけの JWT はコピーを入手した人も claim を読めます。連携先の暗号化用公開鍵を登録して ID トークンを暗号化すると、連携先は対応する秘密鍵で復号してから OP の署名を検証できます。通信には引き続き TLS を使います。

どちらの鍵を登録するかは、メッセージの受け取り先で決まります。

- OP の `use=enc` 鍵集合宛の JWE 形式 request object（JAR / PAR §6.1）を **復号**
- 発行する `id_token`、JWT 形式 `userinfo`、JARM 認可応答、RFC 9701 JWT introspection 応答をクライアント登録の `use=enc` JWK 宛に **暗号化**

利用できる暗号アルゴリズムは後述の一覧を参照してください。

<figure class="fig">
  <div class="fig-head">JWE が JWS を包む</div>
  <svg class="fig-svg" role="img" aria-labelledby="uc-jwe-title" viewBox="0 0 960 240" xmlns="http://www.w3.org/2000/svg">
    <title id="uc-jwe-title">OP は claim を JWS に署名し、その JWS を RP の暗号化鍵宛の JWE の中に入れて暗号化します。RP はまず外側を復号し、その後で内側の署名を検証します。</title>
    <!-- OP -->
    <rect class="fg-box" x="32" y="68" width="240" height="96" rx="8"/>
    <text class="fg-t2" x="48" y="96">OP</text>
    <text class="fg-s" x="48" y="120">claim を組み立て、</text>
    <text class="fg-s" x="48" y="144">署名する</text>
    <path class="fg-edge fg-edge--accent" d="M272,116 H312" marker-end="url(#fg-ac)"/>
    <!-- outer JWE -->
    <rect class="fg-box fg-box--accent" x="312" y="24" width="336" height="184" rx="8"/>
    <text class="fg-lbl fg-accent" x="336" y="52">外側 · JWE</text>
    <text class="fg-s" x="336" y="76">RP の use=enc JWK 宛に暗号化する</text>
    <!-- inner JWS -->
    <rect class="fg-box fg-box--sub" x="336" y="96" width="288" height="96" rx="8"/>
    <text class="fg-lbl" x="352" y="124">内側 · JWS</text>
    <text class="fg-s" x="352" y="148">署名された claim(変更なし)</text>
    <text class="fg-s" x="352" y="172">復号するまで読めない</text>
    <path class="fg-edge fg-edge--accent" d="M648,116 H688" marker-end="url(#fg-ac)"/>
    <!-- RP -->
    <rect class="fg-box" x="688" y="68" width="240" height="96" rx="8"/>
    <text class="fg-t2" x="704" y="96">RP</text>
    <text class="fg-s" x="704" y="120">外側の JWE を復号し、</text>
    <text class="fg-s" x="704" y="144">内側の JWS を検証する</text>
  </svg>
  <figcaption class="fig-note">順序はどちらの向きでも重要です。先に署名するから署名の対象が暗号文ではなく claim になり、先に復号するから RP は読めなかったものに対して署名検証をせずに済みます。署名は誰が発行したかを示し、暗号化は誰が読めるかを決めます。ここでは両方が必要です。</figcaption>
</figure>

::: details JWS と JWE の違い
**JWS**（RFC 7515 — JSON Web Signature）はおなじみの JOSE 形式で、ヘッダ + 本文 + 署名の構成です。鍵があれば誰でも本文を読めますが、署名は改ざんが無いことしか保証しません。**JWE**（RFC 7516 — JSON Web Encryption）は本文を暗号文に包み、対応する秘密鍵を持つ受信者だけが読めるようにします。id_token は既定で署名（JWS）されており、その上にさらに JWE で暗号化すれば、想定 RP 以外には本文が不透明になります。RP 以外が TLS を終端するような構成で有用です。
:::

::: details `alg` と `enc` の違い
JWE はアルゴリズム指定を 2 つ持つため、初見では混乱しやすいです。**`alg` は鍵ラップアルゴリズム** で、メッセージごとにランダム生成される CEK（Content Encryption Key）をどうやって受信者に届けるかを規定します。`RSA-OAEP-256` なら CEK を受信者の RSA 公開鍵で暗号化し、`ECDH-ES` ならその場の ECDH 交換から導出します。**`enc` はコンテンツ暗号化アルゴリズム** で、その CEK を使って実際の本文をどう暗号化するかを規定します（例: `A256GCM` = AES-256 GCM モード）。常に各 1 つを選びます。`alg` は「対称鍵をどう合意するか」、`enc` は「合意した対称鍵でどの暗号を使うか」です。
:::

::: details `use=sig` と `use=enc` とは
[RFC 7517 §4.2](https://www.rfc-editor.org/rfc/rfc7517.html#section-4.2) の `use` は JWK の用途を示す任意の項目です。`sig` は署名と検証、`enc` は暗号化と復号に使います。このライブラリでは、OP の署名用と暗号化用に別々の鍵を用意します。
:::

## JWE が欲しい場面

- **通信路上の機密性**。TLS 終端境界が信頼境界と一致しない（企業ゲートウェイが TLS を開くが id_token の本文は見るべきでない、等）
- **エンドツーエンド暗号化**。規制対象で claim 内容（PII、金融データ）が中間者に見えてもいけない場合
- **コンプライアンスフレームワーク**。一部地域の FAPI Open Banking プロファイルが encrypted JARM や encrypted id_token を要求

TLS の区間暗号化で十分で、RP がすでに署名検証しているなら、JWE は鍵配布・ローテーション・アルゴリズム選択の運用複雑性を増やすだけになりがちです。必要性が明確な場合だけ使ってください。

## 閉じた許可リスト

OP が広告 + 受理するもの:

| ファミリ | 値 |
|---|---|
| Key wrap（`alg`） | `RSA-OAEP-256`、`ECDH-ES`、`ECDH-ES+A128KW`、`ECDH-ES+A256KW` |
| コンテンツ暗号化（`enc`） | `A128GCM`、`A256GCM` |

::: details ECDH-ES とは
Elliptic Curve Diffie-Hellman Ephemeral Static の略。送信側がその場で EC 鍵ペアを生成し、受信者の固定公開鍵に対して ECDH を実行、共有秘密から CEK を導出して、生成した一時公開鍵を JWE ヘッダに同梱します。受信者は自身の秘密鍵 + 一時公開鍵で ECDH を再実行し、同じ CEK にたどり着きます。通信路上には鍵ラップされた CEK は乗りません。派生形 `+A128KW` / `+A256KW` は、同じ本文を複数の受信者に向けて暗号化したい場合のためにラップを再導入したものです。
:::

::: details A256GCM とは
AES-256 を Galois/Counter Mode で動かしたものです。256-bit の鍵は `alg` 側が届けてくれた CEK で、GCM が認証タグを付け加えるので受信側で改ざんを検出できます。`A128GCM` は同じ構成で鍵長が 128-bit。OP は GCM のみを採用し、CBC モードは見送っています。GCM なら 1 パスで機密性と完全性が同時に得られ、padding oracle 系のバグクラスに当たらないためです。
:::

次のアルゴリズムは現在の許可リスト外です:

- `RSA-OAEP-384`、`RSA-OAEP-512`
- `dir` — 対称直接暗号化モード
- `A*KW`（対称鍵のみ key wrap）

**永続的に拒否** するもの:

- `RSA1_5` — CVE-2017-11424 padding oracle。発送せず

`op.WithSupportedEncryptionAlgs(op.EncryptionAlgs{KeyManagement, ContentEncryption})` は許可セットを **狭める** ことだけができます（ECDH-ES + A256GCM のみなど）。広げることはできません。狭めた結果は広告だけでなく強制されます。除外した `alg` / `enc` を名指しする inbound の request object は、鍵に触れる前に拒否されます。除外した組を指定したクライアントは DCR でも静的シードでも登録できず、outbound 応答がその組で暗号化されることもありません。許可リスト外の値は `op.New` で構成エラーになり、`KeyManagement`（`alg`）と `ContentEncryption`（`enc`）はそれぞれ 1 回の呼び出しでしか狭められません。

## 暗号化鍵集合の登録

```go
import (
  "github.com/libraz/go-oidc-provider/op"
  "github.com/libraz/go-oidc-provider/op/grant"
  "github.com/libraz/go-oidc-provider/op/storeadapter/inmem"
)

// inbound JWE request object 用の OP 側秘密鍵を 1 つ以上生成（または KMS から読み込み）。
// 秘密鍵 1 つ以上が必要。複数鍵はローテーション中の重なり期間用。
st := inmem.New()
loginFlow := op.LoginFlow{Primary: op.PrimaryPassword{Store: st.UserPasswords()}}

provider, err := op.New(
  op.WithIssuer("https://op.example.com"),
  op.WithStore(st),
  op.WithKeyset(myKeyset),                // 署名鍵（use=sig）
  op.WithCookieKeys(myCookieKey),
  op.WithLoginFlow(loginFlow),
  op.WithGrants(grant.AuthorizationCode, grant.RefreshToken),

  op.WithEncryptionKeyset(op.EncryptionKeyset{
    {KeyID: "enc-2026-05", PrivateKey: rsaKey1},  // 新しい inbound 鍵
    {KeyID: "enc-2025-11", PrivateKey: rsaKey2},  // 退役中。inbound overlap 用
  }),

  // 任意: 広告 alg を狭める
  op.WithSupportedEncryptionAlgs(op.EncryptionAlgs{
    KeyManagement:     []string{"RSA-OAEP-256"}, // JWE alg
    ContentEncryption: []string{"A256GCM"},      // JWE enc
  }),
)
```

::: warning 署名鍵と暗号化鍵を分ける
`WithKeyset` と `WithEncryptionKeyset` に同じ `kid` があると、`op.New` は起動を拒否します。`kid` を変えても公開鍵が同じなら起動できません。用途ごとに鍵を生成してください。
:::

### EncryptionKey の形

| フィールド | 説明 |
|---|---|
| `KeyID` | JWKS で広告し、inbound JWE で照合する `kid`。keyset 内で unique |
| `PrivateKey` | `*rsa.PrivateKey`（2048 bit 以上）または `*ecdsa.PrivateKey`（P-256 / P-384 / P-521）。それ以外は `op.New` で拒否 |
| `Algorithm` | 任意の明示 `alg`（`ECDH-ES+A256KW` 等）。指定すると、その鍵が復号するのはその `alg` だけになる。空のときは、鍵に合い、`op.WithSupportedEncryptionAlgs` が許すすべての `alg` を受け付ける（RSA は `RSA-OAEP-256`、ECDSA は既定で `ECDH-ES` 系の 3 種）。JWKS のエントリが `alg` を持つのは、候補が 1 つに絞られるときだけ。RP は `request_object_encryption_alg_values_supported` を参照する |
| `NotAfter` | 任意の退役期限。この時刻以降は厳格に適用され、OP はこの kid 宛の JWE を復号せず、**public 半も JWKS から落とす**。OP がもう受け付けない鍵へ RP を誘導しないため |

`EncryptionKeyset` は **inbound 専用**です。どの entry も outbound 暗号化のアクティブ鍵にはなりません。outbound JWE 応答はクライアントの JWKS から選んだ `use=enc` 鍵で暗号化します。entry は復号候補の順序で並び、`use=enc` 鍵として公開されます。`kid` があれば OP は一致する live entry を選びます。`kid` がなければ、保護ヘッダの `alg` が要求する鍵ファミリに候補を絞り、スライス順に試します（RFC 7516 §4.1.6）。絞り込み後の候補が `op.MaxKidlessEncryptionTrialKeys`（既定値 4）を超える場合、OP は候補を切り詰めず復号を拒否します。`op.New` はファミリが大きすぎる構成に対して構築時 warning を出します。その上限を超えるファミリを使う場合は、RP に `kid` を必ず含めさせてください。

::: details ローテーション overlap とは
RP は OP の JWKS 応答をキャッシュします（数時間オーダーが一般的）。一発で inbound 暗号化鍵を入れ替えてしまうと、古い `kid` をまだキャッシュしている RP は OP がもう受け付けない鍵に request object を暗号化することになり、認可が失敗するウィンドウが生じます。対策は「最低 1 キャッシュ寿命の間、新旧 2 鍵を併存させる」ことです。新鍵を先頭に置いて kidless inbound JWE で先に試し、両秘密鍵を inbound 復号で受け付け、キャッシュウィンドウと受理対象 request の寿命が満了したら古い鍵を取り除きます。新鍵は outbound 鍵ではなく、応答の暗号化先は常にクライアントの鍵です。Provider の差し替え手順は[鍵ローテーション](/ja/operations/key-rotation)を参照してください。
:::

## クライアント別メタデータが出力暗号化を決める

OP は **クライアントメタデータがその応答型に対する暗号化 alg/enc ペアを名指したとき限定で** 出力応答を暗号化します。対象は 5 種類です。

| 応答 | クライアントメタデータフィールド |
|---|---|
| id_token | `id_token_encrypted_response_alg`、`id_token_encrypted_response_enc` |
| userinfo（JWT） | `userinfo_encrypted_response_alg`、`userinfo_encrypted_response_enc` |
| request_object（inbound、JAR / PAR） | 任意の `request_object_encryption_alg`、`request_object_encryption_enc`。OP のどの鍵でも復号できない `alg` は拒否し、OP が request object を受け付けないときは登録内容から省く。OP は `request_object_encryption_alg_values_supported` を広告し、クライアントの登録内容にかかわらず、そこに載る `alg` をすべて復号する |
| authorization（JARM） | `authorization_encrypted_response_alg`、`authorization_encrypted_response_enc` |
| introspection（RFC 9701） | `introspection_encrypted_response_alg`、`introspection_encrypted_response_enc` |

::: details JARM とは
JWT Secured Authorization Response Mode（OpenID Foundation FAPI WG）の略。redirect 上で `code` や `state` を生のクエリパラメータで返すかわりに、OP が `response` という単一パラメータに署名済（必要なら追加で暗号化済）の JWT を入れて返す方式です。これにより man-in-the-browser がリダイレクト途中で `code` を書き換える攻撃を防ぎ、応答が URL バーに平文で残ることもなくなります。JARM はクライアントごとに `authorization_signed_response_alg` / `_encrypted_response_alg` / `_enc` で有効化します。
:::

::: details JWT introspection とは
RFC 9701（"OAuth 2.0 JWT Response for Introspection"）。通常の `/introspect`（RFC 7662）は plain な JSON を返しますが、RFC 9701 ではリソースサーバが代わりに署名済（必要なら暗号化済）の JWT を要求できます。リソースサーバが「AS は alice のトークンだとこの時刻に言った」という否認不能な記録を保持したい場合や、introspection 応答自体が信頼境界をまたぐ場合に有用です。
:::

登録時の検証は実行時と同じ許可リストを使います。そのため、`/register` が受け付けた値は、後で OP が実際に暗号化に使える値です。discovery が広告していない応答に対するメンバーは、`invalid_client_metadata` で拒否します。

::: warning 暗号化のパラメータは 2 つ一緒に登録する
ID トークンを暗号化する RP では、クライアントのメタデータに次の 2 項目を加えます。最初の項目で鍵管理の方式を、次の項目で本文の暗号化方式を指定します。片方だけでは `invalid_client_metadata` になります。暗号化しない場合は両方とも省略します。

```json
{
  "id_token_encrypted_response_alg": "RSA-OAEP-256",
  "id_token_encrypted_response_enc": "A256GCM"
}
```
:::

クライアントは `use=enc` 鍵を含む `jwks`（または `jwks_uri`）も公開します。OP が RP 側ローテーションに合わせて適切な鍵を解決します。どちらか一方だけを持つ必要があり、両方を持つクライアントレコードは暗号化の段階で拒否されます。

## Discovery 露出

discovery は `op.WithSupportedEncryptionAlgs` による narrowing 後の、実効的な JWE ポリシーを反映します:

- `jwks_uri` は既存の `use=sig` 素材と並べて、設定上 usable な `use=enc` JWK を含めます（RFC 7517 §4.2）。公開する `alg` も同じ narrowing を反映します。
- 出力応答用の `id_token_encryption_*` と `userinfo_encryption_*`、および feature 有効時の `authorization_encryption_*`（JARM）と `introspection_encryption_*` は、実効的な alg/enc リストを広告します。これらはクライアントの鍵への暗号化を表し、`op.WithEncryptionKeyset` には依存しません。
- `request_object_encryption_alg_values_supported` / `_enc_values_supported` は JAR と `op.WithEncryptionKeyset` の両方が有効な場合だけ出力します。`alg` リストは OP が実際に復号できる鍵ファミリへさらに絞られ、`enc` リストは設定した narrowing に従います。

`op.WithEncryptionKeyset` を設定しない場合、request object 暗号化の discovery field は absent になり、inbound の暗号化 request object は `invalid_request_object` で失敗します。一方、feature とクライアントメタデータが整っていれば、outbound 応答暗号化は広告・利用できます。supported alg または enc を明示的に空にすると、JWE negotiation は抑止されます。

## userinfo 署名 — 常時有効

暗号化鍵集合とは独立に、`userinfo_signing_alg_values_supported` は、常に OP の署名アルゴリズムを公開します。既定では `["ES256"]`、`op.WithSigningAlgorithm(op.AlgRS256)` を指定した場合は `["RS256"]` です。JWT 形式の userinfo パスは `Accept: application/jwt` で常に利用可能です。署名付き userinfo を望む RP は暗号化メタデータを登録する必要がありません。`userinfo_signed_response_alg` に OP の署名アルゴリズムを登録したクライアントには、`Accept` ヘッダの内容にかかわらず、常に JWT を返します。

署名付き JWT には OP の `iss` とクライアントの `aud` が必ず入り、claim ソースが `iss`、`aud` などの予約済み JWT claim 名を供給することはできません。

## 動かしてみる

本体リポジトリをまだ clone していない場合は、[clone と最初の起動手順](/ja/getting-started/start-here#first-login)を参照してください。リポジトリのルートで [`examples/35-encrypted-id-token`](https://github.com/libraz/go-oidc-provider/tree/main/examples/35-encrypted-id-token) を起動し、そのまま動かしておきます。

```sh
(cd examples/35-encrypted-id-token && GOWORK=off go run -tags example .)
```

ブラウザで `http://127.0.0.1:9090/` を開き、**Log in via the OP** を選びます。ユーザ名 `demo`、パスワード `demo` でサインインしてください。OP が暗号化した ID トークンを返すと、RP が復号して内側の署名を検証し、`/me` にリダイレクトします。検証済み claim が JSON で表示されます。ターミナルで Ctrl-C を押すと、両方のサーバが停止します。

この OP+RP のペアのサンプルは、RSA-OAEP-256 / A256GCM で ID トークンを暗号化します。OP は `use=enc` JWKS を公開し、RP は `id_token_encrypted_response_alg=RSA-OAEP-256` と `_enc=A256GCM` を登録します。RP は JWE を復号してから、内側の JWS を検証します。`op.go` は `WithEncryptionKeyset` を使った OP の組み立て、`rp.go` は RP 側の復号と署名検証、`jose.go` は鍵生成と JWKS の変換を示します。

## 続きはこちら

- [RFC 対応一覧 § RFC 7516 JWE](/ja/compliance/rfc-matrix#jose-系)
- [鍵ローテーション](/ja/operations/key-rotation) — RP のキャッシュが古くても失敗しないよう、切替ウィンドウ内で新旧 2 つの暗号化鍵を共存させる
