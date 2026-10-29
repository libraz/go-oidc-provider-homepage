---
title: Key rotation
description: Rotating signing, inbound encryption, and cookie keys without dropping live sessions.
outline: 2
pageClass: pg-operations-key-rotation
---

# Key rotation

Three distinct key roles rotate on different cadences:

- **Signing keys** (`op.Keyset`) — the ECDSA P-256 private keys used to sign ID Tokens, JWT access tokens, JARM, and userinfo JWTs. Public half lives in `/jwks`.
- **Cookie keys** (`op.WithCookieKeys`) — the 32-byte AES-256-GCM keys used to seal the session, interaction, and CSRF cookies.
- **Inbound encryption keys** (`op.EncryptionKeyset`) — the private keys used to decrypt client-encrypted request objects. Their public halves are published as `use=enc` keys in `/jwks`; they are not outbound encryption keys.

All three are rotated by constructing a new `*Provider` and atomically swapping it in. `op.Reloadable` does the swap for you (see [Reload without a restart](#reload-without-a-restart)). The library never mutates a key slice in place.

<figure class="fig">
  <div class="fig-head">Rotating a key without a flag day</div>
  <svg class="fig-svg" role="img" aria-labelledby="key-rotation-title" viewBox="0 0 960 288" xmlns="http://www.w3.org/2000/svg">
    <title id="key-rotation-title">The shape of a signing or cookie key rotation: generate a new key, build a Provider with the new key first and the old one still present, swap the handler atomically, wait out the token lifetime and every cached key set, and only then drop the old key.</title>
    <!-- generate -->
    <rect class="fg-box" x="32" y="24" width="272" height="96" rx="8"/>
    <text class="fg-t" x="48" y="52">Generate</text>
    <text class="fg-s" x="48" y="76">a new key</text>
    <text class="fg-s" x="48" y="100">with a new kid</text>
    <!-- first -->
    <rect class="fg-box fg-box--accent" x="344" y="24" width="272" height="96" rx="8"/>
    <text class="fg-t fg-accent" x="360" y="52">Put it first</text>
    <text class="fg-mxs" x="360" y="76">[new, old]</text>
    <text class="fg-s" x="360" y="100">first signs, the rest verify</text>
    <!-- new -->
    <rect class="fg-box" x="656" y="24" width="272" height="96" rx="8"/>
    <text class="fg-m" x="672" y="52">op.New</text>
    <text class="fg-s" x="672" y="76">revalidates the whole</text>
    <text class="fg-s" x="672" y="100">configuration again</text>
    <path class="fg-edge" d="M304,72 H344" marker-end="url(#fg-a)"/>
    <path class="fg-edge" d="M616,72 H656" marker-end="url(#fg-a)"/>
    <!-- wrap -->
    <path class="fg-leader" d="M792,120 V144 H168"/>
    <path class="fg-edge fg-edge--thin" d="M168,144 V168" marker-end="url(#fg-a)"/>
    <!-- swap -->
    <rect class="fg-box" x="32" y="168" width="272" height="96" rx="8"/>
    <text class="fg-t" x="48" y="196">Swap the handler</text>
    <text class="fg-s" x="48" y="220">atomic: no request sees</text>
    <text class="fg-s" x="48" y="244">a half-rotated provider</text>
    <!-- wait -->
    <rect class="fg-box fg-box--warn" x="344" y="168" width="272" height="96" rx="8"/>
    <text class="fg-t" x="360" y="196">Wait it out</text>
    <text class="fg-s" x="360" y="220">the token TTL and every RP's</text>
    <text class="fg-s" x="360" y="244">JWKS cache window</text>
    <!-- drop -->
    <rect class="fg-box fg-box--muted" x="656" y="168" width="272" height="96" rx="8"/>
    <text class="fg-t" x="672" y="196">Drop the old key</text>
    <text class="fg-s" x="672" y="220">not before the wait ends</text>
    <text class="fg-s" x="672" y="244">only then is it safe</text>
    <path class="fg-edge" d="M304,216 H344" marker-end="url(#fg-a)"/>
    <path class="fg-edge fg-edge--muted" d="M616,216 H656" marker-end="url(#fg-am)"/>
  </svg>
  <figcaption class="fig-note">For a routine rotation, the old key stays published for the whole overlap and only stops signing. Removing it early can break this: a verifier still holding the previous key set has no way to check a token it already accepted. A compromised key is an incident exception and must be removed promptly.</figcaption>
</figure>

## Signing key rotation

### Cadence

- **Routine:** every 60 – 90 days; retain the retiring key through the normal overlap, then remove it after the token-lifetime and RP-JWKS-cache bounds below.
- **Compromised:** replace it immediately and rebuild the `Keyset` without the compromised entry so it is removed from JWKS promptly. Do not keep a compromised key for the routine overlap; handle tokens signed with it under your incident-response and revocation procedure.

### Procedure

Keep one file per key and let the OP read them. `op.LoadKeyset` takes the active key's path first and the retiring keys after it, the same order `op.WithKeyset` uses:

```go
// Step 1. Generate the new key and write it to the key directory,
// for example: openssl genpkey -algorithm EC -pkeyopt ec_paramgen_curve:P-256
// The previous active file becomes the retiring one.

// Step 2. Load the new key first and the previous key after it.
ks, err := op.LoadKeyset("/etc/op/keys/signing.pem", "/etc/op/keys/signing-retiring.pem")
if err != nil { /* keep serving the old configuration, alert */ }

// Step 3. Optional: bound how long the OP itself trusts the retiring kid.
// NotAfter is zero when loaded; see "When to drop the retiring key".
ks[1].NotAfter = time.Now().Add(2*time.Hour + 5*time.Minute)

// Step 4. Hand the Keyset to a reload (next section).
opts := append(baseOptions, op.WithKeyset(ks))
```

`op.LoadSigningKey(path)` loads a single key. Both accept a PKCS#8 PEM, a SEC1 PEM, or a private JWK, and only ECDSA P-256: an encrypted PEM, another curve, an RSA key, or a malformed file is an error that names the path and never carries key material. The `kid` is the JWK's `kid` member when it has one, otherwise the RFC 7638 SHA-256 thumbprint of the public key, so every replica that mounts the same file publishes the same `kid`. `LoadKeyset` rejects a `kid` that appears twice, including the same key loaded from two files.

The first entry in the `Keyset` is always the active signer; the rest are advertised in JWKS for verification only. RPs that have a JWKS already cached pick up the new `kid` on their next refresh, or immediately when they meet a `kid` they do not know. See [JWKS endpoint](/operations/jwks) for the cache headers.

`NotAfter` on a retiring entry is a hard stop for the OP's own verification: from that instant the OP rejects a token that names the `kid`, including its own JWT access tokens at `/userinfo` and `/introspect`, and records `key.retired_kid_presented`. The public key stays in `/jwks` until you rebuild the `Keyset` without it. Set `retireAfter` to the end of the overlap computed below, never to the rotation instant. The active entry must have no `NotAfter` or one in the future; if it has already reached `NotAfter`, `op.New` fails.

### When to drop the retiring key

Count from the moment the new provider starts serving, and wait for both of these:

- The longest lifetime of anything the old key signed: access tokens (default `WithAccessTokenTTL` = 5 min) and ID tokens.
- The RP-side JWKS cache window. `/jwks` is served with `max-age=3600, stale-while-revalidate=3600`, so a cache can take up to 2 h to turn over.

With the defaults that is about **2 hours and 5 minutes** (an ID token that lives longer extends it). An operator with longer-lived tokens adds that lifetime on top. Dropping earlier means a verifier that fetches `/jwks` afterwards cannot check a token the old key signed.

<figure class="fig">
  <div class="fig-head">How long the old key has to stay</div>
  <svg class="fig-svg" role="img" aria-labelledby="key-overlap-title" viewBox="0 0 960 368" xmlns="http://www.w3.org/2000/svg">
    <title id="key-overlap-title">A timeline that starts when the handler is swapped and the old key stops signing. Tokens the old key already signed stay valid for one token lifetime. RP caches of the previous key set can take up to two hours to turn over. The old key stays in the Keyset and in JWKS until the last of these has ended, and that moment is the earliest it may be dropped.</title>
    <text class="fg-lbl" x="32" y="40">after the swap</text>
    <path class="fg-rule fg-rule--strong" d="M32,56 H928"/>
    <path class="fg-tick" d="M256,48 V64"/>
    <text class="fg-s" x="272" y="40">the old key stops signing</text>
    <!-- Tokens it signed -->
    <text class="fg-s" x="32" y="118">Tokens it signed</text>
    <rect class="fg-box" x="256" y="88" width="96" height="48" rx="8"/>
    <text class="fg-s" x="368" y="118">valid for one more token lifetime (5 min by default)</text>
    <!-- RP key-set caches -->
    <text class="fg-s" x="32" y="198">RP key-set caches</text>
    <rect class="fg-box fg-box--warn" x="256" y="168" width="592" height="48" rx="8"/>
    <text class="fg-s" x="272" y="198">may still serve the previous set (up to 2 h by default)</text>
    <!-- Old key in the Keyset -->
    <text class="fg-s" x="32" y="278">Old key in the Keyset</text>
    <rect class="fg-box fg-box--accent" x="256" y="248" width="592" height="48" rx="8"/>
    <text class="fg-s" x="272" y="278">keep it published and trusted until the last bar above ends</text>
    <!-- earliest drop -->
    <path class="fg-rule fg-rule--strong fg-rule--dashed" d="M848,64 V320"/>
    <text class="fg-s" x="848" y="344" text-anchor="middle">earliest drop</text>
  </svg>
  <figcaption class="fig-note">Bar lengths are schematic. The old key is safe to remove only when the longest bar has ended: with defaults that is the cache window, and with long-lived tokens the token bar can overtake it.</figcaption>
</figure>

::: tip Rotation overlap signal
Pass `op.WithJWKSRotationActive(predicate)` at provider construction. While the predicate returns true, `/jwks` answers with `Cache-Control: public, max-age=300, must-revalidate` (5 minutes) instead of the long-cache default, so RP caches refresh promptly. Hold it true during the overlap window. With `op.Reloadable`, the predicate can read a flag or deadline that outlives each reload, so one closure covers the rotation reload and the later one that drops the retiring key. See [JWKS endpoint](/operations/jwks#rotation-cache-control).
:::

## Inbound encryption key rotation

`op.EncryptionKeyset` is the OP's inbound-only JWE keyset for encrypted request objects at `/auth` and `/par`. It never supplies an active key for outbound responses: those JWE responses are encrypted to a `use=enc` key from the client's JWKS.

```go
encKeys := op.EncryptionKeyset{
    {KeyID: "enc-2026-09", PrivateKey: newEncPriv},
    {KeyID: "enc-2026-05", PrivateKey: oldEncPriv, NotAfter: oldEncExpiry},
}

newProv, err := op.New(
    op.WithIssuer("https://op.example.com"),
    op.WithStore(myStore),
    op.WithKeyset(signingKeys),
    op.WithEncryptionKeyset(encKeys),
    op.WithCookieKeys(cookieKey),
    /* ... rest of options ... */
)
```

Entries are ordered inbound decryption candidates and are published as `use=enc`. A JWE with `kid` selects its matching live entry. A kidless JWE is filtered to live keys in the same family as its protected `alg`; if more than `op.MaxKidlessEncryptionTrialKeys` (default: 4) remain, decryption is refused rather than truncated. `op.New` warns when a configured family exceeds that limit, so RPs should include `kid`.

Publish the new and retiring entries through the RP JWKS cache window and the longest accepted request-object lifetime. `NotAfter` is a hard cutoff: on or after it, the OP refuses that key and removes its public half from JWKS. Remove the retiring entry after the overlap; outbound response encryption has no OP-side key to rotate.

## Cookie key rotation

### Cadence

- **Routine:** quarterly (low risk; the cookies use the `__Host-` prefix and their lifetime is bounded by the session lifetime).
- **Compromised:** immediately.

### Procedure

```go
// Generate a fresh 32-byte key.
newKey := make([]byte, 32)
if _, err := rand.Read(newKey); err != nil { /* abort */ }

// First key encrypts; subsequent keys are tried for decryption.
op.WithCookieKeys(newKey, oldKey)
```

Or read the keys from files with `op.LoadSymmetricKeys`, which returns them in the order given (the first path is the active key):

```go
keys, err := op.LoadSymmetricKeys("/etc/op/keys/cookie.key", "/etc/op/keys/cookie-retiring.key")
if err != nil { /* ... */ }
op.WithCookieKeys(keys...)
```

Each file holds exactly 32 raw bytes, 64 hex characters, or base64 of 32 bytes; surrounding whitespace is ignored. Any other length is rejected, including a 32-character printable-ASCII file such as the output of `openssl rand -hex 16`, which carries only 128 bits of entropy. Generate keys with `openssl rand -hex 32`.

`WithCookieKeys` retains the old key in the decrypt slot so live sessions stay valid. Sessions default to 14 days idle and 30 days absolute, so keep `oldKey` for up to 30 days; dropping it earlier signs out the users whose cookies were sealed with it. Once every such session has ended, remove `oldKey` from the slice. With more than one replica, roll the change out in the three steps described in [Multi-instance deployment](/operations/multi-instance#cookie-key-consistency), so that no replica seals a cookie another cannot open.

::: warning Order matters
The first key in `WithCookieKeys` is the active encryption key. Putting the old key first **silently downgrades** new sessions to the compromised key. The order is enforced by convention, not type — so review carefully on every rotation.
:::

## MFA encryption key rotation

`WithMFAEncryptionKeys` follows the same "current first, previous in tail" shape as cookie keys. The 32-byte key seals TOTP secrets at rest (AES-256-GCM, with the subject identifier as additional authenticated data). A `StepTOTP` with its own `EncryptionKey` uses that key instead.

```go
op.WithMFAEncryptionKeys(currentKey, previousKey)
```

`op.LoadSymmetricKeys` reads these keys too. Retire `previousKey` only after every persisted TOTP record has been re-sealed under `currentKey`. This is your store's migration path — the OP does not re-seal automatically.

## Reload without a restart {#reload-without-a-restart}

`op.NewReloadable` builds the first `*Provider` with `op.New` and returns an `http.Handler` that serves whichever provider is current. `Reload` builds a replacement and swaps it in; a build failure leaves the running provider serving. Pass the same function's option list at start-up and on every reload, so a reload re-reads the key files and nothing else drifts:

```go
r, err := op.NewReloadable(buildOptions()...)
if err != nil { log.Fatal(err) }
srv := &http.Server{Addr: ":8080", Handler: r}

hup := make(chan os.Signal, 1)
signal.Notify(hup, syscall.SIGHUP)
go func() {
    for range hup {
        ctx, cancel := context.WithTimeout(context.Background(), time.Minute)
        if err := r.Reload(ctx, buildOptions()...); err != nil {
            slog.Error("reload rejected; the previous configuration keeps serving", "error", err)
        }
        cancel()
    }
}()
```

A router that mounts the OP pattern by pattern registers `r` for each entry of `r.Routes()`. Call `r.Shutdown(ctx)` when the process stops.

What a reload keeps and what it asks of you:

- **Complete option list.** `Reload` takes every option, exactly as `op.New` does, not a delta.
- **Same store.** Sessions, interactions, lockout counters, and every other persisted record survive only because the new provider reads the store the old one wrote. Reconnecting to the same database through a new handle is fine; a different backend drops that state.
- **Issuer and routes are fixed.** A changed issuer or route set is refused with an error that wraps `op.ErrReloadIncompatible` (match it with `errors.Is`); change those by restarting the process. When the route set is what changed, the replacement had already been built, so new `WithStaticClients` seeds are already in the store. Restarting with the same options applies the same seeds.
- **Retiring keys stay listed second.** Put the new cookie key or MFA key first and keep the retiring one as a later entry in `op.WithCookieKeys` and `op.WithMFAEncryptionKeys`. Dropping a key the running sessions or enrolled TOTP secrets were sealed with makes them unreadable: every user is logged out and TOTP enrolments must be redone. Keep the retiring signing key in the `Keyset` until the tokens it signed have expired.
- **In-memory state starts afresh.** A DPoP nonce source built inside the option builder restarts (nonces the old one issued stop verifying). A predicate handed to `op.WithJWKSRotationActive` is whatever the new option list carries, so a closure over a flag or timestamp that outlives the reload spans reloads; one rebuilt on each call does not.
- **Prometheus.** With `op.WithPrometheus`, the outgoing provider's collectors are unregistered and the new ones registered on the same registry. A scrape between the two sees no series for the issuer, and the counters restart from zero; `rate()` treats that as a counter reset. If the reload is refused, the old collectors are registered again.
- **Draining.** After the swap, `Reload` waits for the outgoing provider's in-flight back-channel logout deliveries before it returns, so a slow RP delays `Reload` and the next one waits behind it. Bound the wait with the context. Requests already running on the outgoing provider finish on it.
- **Never expose `Reload` on an HTTP path.** It rebuilds the OP's security configuration; trigger it from a signal, a file watcher, or an administrative process the OP's clients cannot reach.

> **Source:** [`examples/53-production-sql`](https://github.com/libraz/go-oidc-provider/tree/main/examples/53-production-sql) reads the signing and cookie keys from a key directory with `op.LoadKeyset` and `op.LoadSymmetricKeys`, serves through `op.NewReloadable`, and reloads on SIGHUP. Rotating the cookie key there is `mv cookie.key cookie-retiring.key`, write a new `cookie.key`, then `kill -HUP`.

## What you do *not* rotate

- **Issuer.** Changing `WithIssuer` invalidates every issued token (`iss` is part of the JWT) and every RP's discovery cache. Treat as a deployment, not a rotation.
- **`KeyID`s in your `Keyset`.** Once advertised in JWKS, a `kid` is a public identifier RPs cache. Reusing a `kid` for a different key makes any RP that cached the old public key fail verification. Generate fresh `kid` values per rotation.

## Verification checklist

After every rotation:

1. `curl https://op.example.com/jwks` — confirm the new `kid` is present and the retired `kid` is still listed (unless you've completed the drop step).
2. New token `kid` header points at the new key: `echo "<jwt>" | cut -d. -f1 | base64 -d | jq .kid`.
3. No `key.retired_kid_presented` audit events fire after the cut-over. The OP emits this event when a JWS / JWE names a `kid` whose `NotAfter` has passed, so it only applies to entries where you set `NotAfter`; silence is the success signal.
4. A browser session established before rotation can resume an authorization request at `/auth` without re-authentication (the session cookie still decrypts).

## Why a new `Provider` instead of a mutate-in-place API

Rotation changes a fundamental security property of the OP. Forcing a fresh `op.New(...)` call:

- Re-runs every option-conflict check (so a typo can't survive).
- Atomically replaces the verification path (no half-rotated state).
- Surfaces the change as a fresh log line / audit event from the supervisor, not a silent in-process mutation.

`op.Reloadable` keeps that supervisor small: it serializes reloads, swaps the provider atomically, and refuses a change of issuer or routes.
