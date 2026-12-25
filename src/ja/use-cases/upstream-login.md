---
title: 上流プロバイダでサインインする
description: op.StepRedirect で Google や社内 IdP、既存のログインシステムへユーザを送り、戻ってきたところからログインを続けます。
pageClass: pg-use-cases-upstream-login
---

# 上流プロバイダでサインインする

`op.StepRedirect` は、ブラウザを別のサイトへ送り、戻ってきた時点で完了するログインステップです。「Google でサインイン」を提供する、社内の IdP に認証を任せる、既存のログインシステムを OP の手前に残す、といった用途に使います。

役割は 2 つに分かれます。OP は、ブラウザの往復を安全に保ちます。`state` と PKCE verifier の管理、同じブラウザへの紐付け、コールバックを 1 回しか使えなくすることが OP の仕事です。組み込み側は `op.Redirector` を実装し、上流のプロトコルを受け持ちます。認可 URL の組み立て、トークン交換、ID トークンの検証、上流のアイデンティティと自分のアカウントの対応付けです。

実行できる例: [`39-upstream-oidc`](https://github.com/libraz/go-oidc-provider/tree/main/examples/39-upstream-oidc)

## 往復の流れ

1. ログインがこのステップに到達すると、OP が `state` と PKCE challenge を作り、`AuthorizeURL` を呼びます。
2. OP は返された URL を検査し、ブラウザをリダイレクトします。
3. ユーザが上流でサインインし、ブラウザが `code` を持って OP のコールバックに戻ります。
4. OP はブラウザの cookie、`state`、期限を確かめ、コールバックを使用済みにします。そのあとで `Callback` を呼びます。呼び出しは 1 つの `state` につき 1 回までです。
5. 組み込み側がコードを交換し、subject を返します。ログインは次のステップ（たとえば TOTP のルール）に進みます。

ブラウザは 10 分以内に戻る必要があります。

## ステップを設定する

```go
op.WithLoginFlow(op.LoginFlow{Primary: op.StepOneOf{Steps: []op.Step{
  op.PrimaryPassword{Store: passwords},
  op.StepRedirect{
    Redirector:   up,
    KindLabel:    "example.google",
    AllowedHosts: []string{"accounts.google.com"},
  },
}}})
```

- `KindLabel` はステップの名前です。ドットを含み、`A-Z a-z 0-9 . _ -` だけで 64 文字以内にします。
- `AllowedHosts` には、認可 URL に使ってよいホストを列挙します。既定以外のポートはホストに付けて書きます。照合は完全一致です。空のままだと `op.New` が失敗します。
- `CountFailures` を有効にすると、このステップも[ログインのロックアウト](/ja/use-cases/mfa-step-up)の対象になります。`Primary` ではまだユーザが決まっていないため、false のままにします。

このステップは `Primary`、`op.StepOneOf` の選択肢、ルールの中のステップとして使えます。`LoginFlow.Registration` では使えません。

## コールバック URL を登録する

OP はステップごとにコールバックを 1 つマウントします。

```
<issuer><マウントプレフィックス>/callback/<KindLabel>
```

issuer が `https://login.example.com` でプレフィックスが既定値なら、上のステップの URL は `https://login.example.com/oidc/callback/example.google` です。これを上流プロバイダにリダイレクト URI として登録します。同じ URL は `RedirectInput.CallbackURL` でも渡されます。パスの `/callback` は `Endpoints.Callback` の値で、`StepRedirect` を設定したときだけ存在します。

## Redirector を実装する

```go
type upstream struct {
  oauth *oauth2.Config // client at the provider; RedirectURL is the OP callback URL
}

func (*upstream) Type() op.FactorType { return "example.google" }
func (*upstream) AAL() op.AAL         { return op.AAL1 }
func (*upstream) AMR() string         { return "" }

func (u *upstream) AuthorizeURL(_ context.Context, in op.RedirectInput) (op.RedirectTarget, error) {
  nonce := rand.Text() // crypto/rand
  opts := []oauth2.AuthCodeOption{
    oauth2.SetAuthURLParam("code_challenge", in.CodeChallenge),
    oauth2.SetAuthURLParam("code_challenge_method", "S256"),
    oauth2.SetAuthURLParam("nonce", nonce),
  }
  if in.ReauthRequired {
    opts = append(opts, oauth2.SetAuthURLParam("prompt", "login"))
  }
  return op.RedirectTarget{
    URL:     u.oauth.AuthCodeURL(in.State, opts...),
    Scratch: []byte(nonce), // サーバ側に保持され、Callback に渡される
  }, nil
}

func (u *upstream) Callback(ctx context.Context, in op.CallbackInput) (interaction.Result, error) {
  if e := in.Query.Get("error"); e == "access_denied" {
    return interaction.Result{}, op.ErrFactorDenied
  } else if e != "" {
    return interaction.Result{}, fmt.Errorf("upstream returned %q: %w", e, op.ErrFactorAbort)
  }
  tok, err := u.oauth.Exchange(ctx, in.Query.Get("code"), oauth2.VerifierOption(in.CodeVerifier))
  if err != nil {
    return interaction.Result{}, fmt.Errorf("code exchange: %w", op.ErrFactorAbort)
  }
  // 署名、iss、aud、exp、nonce を検証する。
  id, err := u.verifyIDToken(ctx, tok, string(in.Scratch))
  if err != nil {
    return interaction.Result{}, fmt.Errorf("id_token: %w", op.ErrFactorAbort)
  }
  // (iss, sub) で引く自前の処理。初回のサインインではアカウントを作る。
  subject, err := u.accountFor(ctx, id.Issuer, id.Subject)
  if err != nil {
    return interaction.Result{}, err
  }
  return interaction.Result{Subject: subject, AuthTime: id.AuthTime}, nil
}
```

### 認可 URL の条件

次の条件を満たさない URL は OP が拒否し、ログインはサーバエラーで終わります。

- 8192 バイト以内の絶対 `https` URL で、ユーザ情報とフラグメントを含まない
- ホストが `AllowedHosts` にあり、OP 自身のホストではない
- OP が渡した `state` と `code_challenge`、`code_challenge_method=S256` をそれぞれ 1 つだけ持つ

PAR や署名付き request object を使い、これらの値を URL に載せない上流には対応していません。上流はクエリで応答する必要があります（`response_mode=query`）。

### Callback で検証すること

- **発行者**: 応答に `iss`（RFC 9207）があれば照合します。上流が複数あるなら、`iss` のない応答は拒否してください。受け入れると、あるプロバイダのコードを別のプロバイダのトークンエンドポイントへ送らされるおそれがあります。
- **ID トークン**: 署名、`iss`、`aud`、`exp` と、`Scratch` に入れた `nonce` を検証します。
- **アカウント**: 上流の `iss` と `sub` の組で引きます。メールアドレスでアカウントを結び付けないでください。上流でそのアドレスを持つ人が、アカウントを乗っ取れてしまいます。

### Callback の戻り値

| 戻り値 | 結果 |
|---|---|
| `Subject` と `AuthTime` を持つ `Result` | ステップ完了 |
| `op.ErrFactorDenied` | RP に `access_denied` が返る |
| `op.ErrFactorAbort` をラップしたエラー | 400 のページでログインが終わる |
| `op.ErrFactorRetry` をラップしたエラー | `CountFailures` が有効なら失敗を 1 回数え、あとは `ErrFactorAbort` と同じ |
| その他のエラー | 500 のページと [`endpoint.server_error`](/ja/reference/audit-events) |

`AuthTime` は、ユーザが上流で認証した時刻です。ゼロ値と、60 秒を超えて未来の時刻は拒否されます。

subject は、ログインが終わる時点でユーザストアに存在していなければなりません。ストアが知らない subject は 400 で拒否され、セッションは作られません。アカウントは `Callback` の中で作ってください。

## 再認証を求められたとき

RP が `prompt=login` を指定したか、セッションが `max_age` を満たさない場合、`RedirectInput.ReauthRequired` が true になります。上流には `prompt=login` か `max_age=0` として伝えてください。この場合 OP は、リダイレクトした時刻より古い `AuthTime` も拒否します。許容するずれは 60 秒です。

通常のログインでは false です。上流は、自身のセッションを使ってユーザに何も尋ねずに応答してかまいません。

## 独自のログイン UI と組み合わせる

組み込みの HTML ページでは何もする必要がありません。`op.SPAUI` のフロントエンドは、state ルートから `{"type":"redirect","location":"<url>"}` を受け取り、`window.location.href` でブラウザを移動させます。ブラウザは `LoginMount/{uid}` に戻り、state ルートへの新しい GET でログインを続けます。ページのメモリに置いた値は往復の間に失われます。

## 運用

- コールバック URL のクエリには上流の `code` が入ります。アクセスログにクエリを残さないでください。
- 組み込み側のコードに渡す前に OP が拒否したコールバックには 400 を返し、`reason` 付きの [`interaction.callback_rejected`](/ja/reference/audit-events) を記録します。`no_pending` は、ユーザが古いタブを開き直しただけでも発生します。`state_mismatch` や `missing_binding` が多発するときは攻撃の可能性があります。
- `AuthorizeURL` が失敗するか、拒否される URL を返すと、`login.step_begin_failed` が発火します。
- `Callback` のエラーの文面は[運用ログ](/ja/reference/log-lines)に入ります。トークンを含めないでください。

## 関連ページ

- [カスタム認証器](/ja/use-cases/custom-authenticator): ログインページの中で完結する認証要素
- [MFA / ステップアップ](/ja/use-cases/mfa-step-up): ステップとルールの組み合わせ
- [既存ユーザストアの投影](/ja/use-cases/byo-userstore)
