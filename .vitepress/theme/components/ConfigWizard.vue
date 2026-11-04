<script setup lang="ts">
// Configuration finder for the "Choose a configuration" page: a short question
// sequence that narrows seven deployment shapes to one, above a card per shape.
// Every card is rendered on the server; the questions only dim and highlight them.
import { useData } from 'vitepress'
import { computed, nextTick, ref } from 'vue'

type ShapeId = 'first-party' | 'b2b-pairwise' | 'multi-tenant' | 'native' | 'spa' | 'm2m' | 'fapi2'
type FieldKey = 'client' | 'profile' | 'consent' | 'sender' | 'subject' | 'tables' | 'example'
type QuestionId = 'user' | 'fapi' | 'tenancy' | 'runtime'

interface Option {
  value: string
  label: string
  crumb: string
}
interface Question {
  id: QuestionId
  text: string
  options: Option[]
}
interface Shape {
  id: ShapeId
  title: string
  guide: string
  fields: Record<FieldKey, string>
}
interface Strings {
  label: string
  step: string
  reset: string
  result: string
  resultHint: string
  goToCard: string
  matched: string
  guide: string
  fields: Record<FieldKey, string>
  questions: Question[]
  shapes: Shape[]
}

const GH = 'https://github.com/libraz/go-oidc-provider/tree/main/examples/'

// Field values carry two inline marks: `code` and [text](href).
const en: Strings = {
  label: 'Configuration finder',
  step: 'Step',
  reset: 'Start over',
  result: 'Result',
  resultHint: 'The matching card is highlighted below; the others are dimmed.',
  goToCard: 'Go to the card',
  matched: 'Matched',
  guide: 'Guide',
  fields: {
    client: 'Client type (seed)',
    profile: 'Profile',
    consent: 'Consent',
    sender: 'Sender constraint',
    subject: 'Subject type',
    tables: 'Tables beyond the default set',
    example: 'Example'
  },
  questions: [
    {
      id: 'user',
      text: 'Does an end user sign in?',
      options: [
        { value: 'yes', label: 'Yes, users sign in', crumb: 'User sign-in' },
        { value: 'no', label: 'No, machine-to-machine only', crumb: 'No end user' }
      ]
    },
    {
      id: 'fapi',
      text: 'Is it a regulated API that needs FAPI 2.0, such as open banking?',
      options: [
        { value: 'yes', label: 'Yes, FAPI 2.0', crumb: 'FAPI 2.0' },
        { value: 'no', label: 'No', crumb: 'Not FAPI' }
      ]
    },
    {
      id: 'tenancy',
      text: 'Does the OP serve tenants?',
      options: [
        { value: 'none', label: 'No tenants', crumb: 'No tenants' },
        {
          value: 'rp',
          label: 'Tenants are RPs of one OP and must not see linkable user IDs',
          crumb: 'Tenants as RPs'
        },
        {
          value: 'issuer',
          label: 'Each tenant owns its users and its own issuer',
          crumb: 'Tenant-owned issuers'
        }
      ]
    },
    {
      id: 'runtime',
      text: 'Where does the client run?',
      options: [
        { value: 'server', label: 'Server-side web app', crumb: 'Server-side' },
        { value: 'spa', label: 'Browser-only SPA', crumb: 'SPA' },
        { value: 'native', label: 'Mobile or desktop app', crumb: 'Native' }
      ]
    }
  ],
  shapes: [
    {
      id: 'first-party',
      title: 'First-party web SSO',
      guide: '/use-cases/first-party',
      fields: {
        client: '`op.ConfidentialClient` for a server-side app, or `op.PublicClient`',
        profile: '`profile.OAuth21` (the default)',
        consent: 'skipped for the clients in `WithFirstPartyClients`',
        sender: 'none',
        subject: 'public',
        tables: 'none',
        example: `[\`40-first-party-skip-consent\`](${GH}40-first-party-skip-consent)`
      }
    },
    {
      id: 'b2b-pairwise',
      title: 'B2B SaaS where the tenants are RPs of one OP',
      guide: '/use-cases/pairwise-subject',
      fields: {
        client:
          'one `op.ConfidentialClient` per tenant with `SubjectType: "pairwise"`; tenants onboard through dynamic registration',
        profile: '`profile.OAuth21`',
        consent: 'shown; a dynamically registered client cannot be first-party',
        sender: 'none',
        subject: 'pairwise (`WithPairwiseSubject(salt)`)',
        tables:
          '`oidc_initial_access_tokens` and `oidc_registration_access_tokens` when tenants register dynamically',
        example: `[\`34-pairwise-saas\`](${GH}34-pairwise-saas), [\`41-dynamic-registration\`](${GH}41-dynamic-registration)`
      }
    },
    {
      id: 'multi-tenant',
      title: 'Multi-tenant where each tenant owns its users and its issuer',
      guide: '/concepts/issuer',
      fields: {
        client: "the tenant's own seeds, in that tenant's provider",
        profile: '`profile.OAuth21`',
        consent: 'shown',
        sender: 'none',
        subject: 'public',
        tables:
          'one full table set per tenant (`oidcsql.WithTablePrefix`), or one database per tenant',
        example:
          'none; one `op.Provider` per issuer, see [Tenants that own their users](#tenants-that-own-their-users)'
      }
    },
    {
      id: 'native',
      title: 'Mobile or native app',
      guide: '/concepts/redirect-uri',
      fields: {
        client: '`op.PublicClient` with `ApplicationType: "native"`',
        profile: '`profile.OAuth21`',
        consent: 'shown',
        sender: "none; DPoP is optional and binds a public client's refresh chain",
        subject: 'public',
        tables: 'none',
        example: `[\`38-native-app\`](${GH}38-native-app): a public client with PKCE and a loopback \`127.0.0.1\` redirect`
      }
    },
    {
      id: 'spa',
      title: 'SPA',
      guide: '/use-cases/cors-spa',
      fields: {
        client: '`op.PublicClient`',
        profile: '`profile.OAuth21`',
        consent: 'shown',
        sender: 'none; DPoP is optional',
        subject: 'public',
        tables: 'none',
        example: `[\`14-cors-spa\`](${GH}14-cors-spa); the login screens as a SPA: [\`10-react-login\`](${GH}10-react-login)`
      }
    },
    {
      id: 'm2m',
      title: 'Machine-to-machine',
      guide: '/use-cases/client-credentials',
      fields: {
        client: '`op.ConfidentialClient`, or `op.PrivateKeyJWTClient`',
        profile:
          '`profile.OAuth21`, with `WithGrants(grant.ClientCredentials)`; `WithGrants` replaces the default grant set, so also list `grant.AuthorizationCode` (and `grant.RefreshToken`) when browser login must keep working',
        consent: 'none; no user takes part',
        sender: 'none; DPoP or mTLS is optional',
        subject: 'not applicable',
        tables: 'none; the four tables only browser logins use stay empty',
        example: `[\`05-client-credentials\`](${GH}05-client-credentials)`
      }
    },
    {
      id: 'fapi2',
      title: 'FAPI 2.0, open banking',
      guide: '/use-cases/fapi2-baseline',
      fields: {
        client:
          '`op.PrivateKeyJWTClient`; with `feature.MTLS`, `op.TLSClientAuthClient` or `op.SelfSignedTLSClientAuthClient`',
        profile:
          '`profile.FAPI2Baseline`, or `profile.FAPI2MessageSigning` ([guide](/use-cases/fapi2-message-signing))',
        consent: 'shown; `WithFirstPartyClients` is refused',
        sender: 'DPoP (enabled by the profile) or mTLS (`feature.MTLS`)',
        subject: 'public',
        tables: '`oidc_par_records`',
        example: `[\`03-fapi2\`](${GH}03-fapi2), [\`50-fapi-tls-jwks\`](${GH}50-fapi-tls-jwks), [\`51-dpop-nonce\`](${GH}51-dpop-nonce)`
      }
    }
  ]
}

const ja: Strings = {
  label: '構成の絞り込み',
  step: 'ステップ',
  reset: 'やり直す',
  result: '結果',
  resultHint: '下のカードのうち、当てはまるものを強調し、ほかは薄く表示しています。',
  goToCard: 'カードへ移動',
  matched: '該当',
  guide: 'ガイド',
  fields: {
    client: 'クライアント種別（seed）',
    profile: 'プロファイル',
    consent: '同意',
    sender: '送信者制約',
    subject: 'subject 種別',
    tables: '既定のテーブル以外',
    example: 'example'
  },
  questions: [
    {
      id: 'user',
      text: 'エンドユーザはサインインしますか？',
      options: [
        { value: 'yes', label: 'はい、ユーザがサインインする', crumb: 'サインインあり' },
        { value: 'no', label: 'いいえ、マシン間通信だけ', crumb: 'エンドユーザなし' }
      ]
    },
    {
      id: 'fapi',
      text: 'オープンバンキングのように、FAPI 2.0 が求められる規制対象の API ですか？',
      options: [
        { value: 'yes', label: 'はい、FAPI 2.0', crumb: 'FAPI 2.0' },
        { value: 'no', label: 'いいえ', crumb: 'FAPI 以外' }
      ]
    },
    {
      id: 'tenancy',
      text: 'OP はテナントを扱いますか？',
      options: [
        { value: 'none', label: 'テナントはない', crumb: 'テナントなし' },
        {
          value: 'rp',
          label: 'テナントは 1 つの OP の RP で、ユーザ ID を突き合わせられないようにする',
          crumb: 'RP としてのテナント'
        },
        {
          value: 'issuer',
          label: 'テナントがユーザと issuer を自分で持つ',
          crumb: 'テナント固有の issuer'
        }
      ]
    },
    {
      id: 'runtime',
      text: 'クライアントはどこで動きますか？',
      options: [
        { value: 'server', label: 'サーバサイドの Web アプリ', crumb: 'サーバサイド' },
        { value: 'spa', label: 'ブラウザだけで動く SPA', crumb: 'SPA' },
        { value: 'native', label: 'モバイル・デスクトップアプリ', crumb: 'ネイティブ' }
      ]
    }
  ],
  shapes: [
    {
      id: 'first-party',
      title: 'ファーストパーティ Web SSO',
      guide: '/ja/use-cases/first-party',
      fields: {
        client: 'サーバサイドのアプリなら `op.ConfidentialClient`、または `op.PublicClient`',
        profile: '`profile.OAuth21`（既定）',
        consent: '`WithFirstPartyClients` に挙げたクライアントは省略',
        sender: 'なし',
        subject: 'public',
        tables: 'なし',
        example: `[\`40-first-party-skip-consent\`](${GH}40-first-party-skip-consent)`
      }
    },
    {
      id: 'b2b-pairwise',
      title: 'B2B SaaS で、テナントが 1 つの OP の RP である場合',
      guide: '/ja/use-cases/pairwise-subject',
      fields: {
        client:
          'テナントごとに `SubjectType: "pairwise"` を指定した `op.ConfidentialClient`。テナントは動的登録で追加',
        profile: '`profile.OAuth21`',
        consent: '表示。動的登録したクライアントはファーストパーティにできない',
        sender: 'なし',
        subject: 'pairwise（`WithPairwiseSubject(salt)`）',
        tables:
          'テナントを動的登録するなら `oidc_initial_access_tokens` と `oidc_registration_access_tokens`',
        example: `[\`34-pairwise-saas\`](${GH}34-pairwise-saas)、[\`41-dynamic-registration\`](${GH}41-dynamic-registration)`
      }
    },
    {
      id: 'multi-tenant',
      title: 'テナントがユーザと issuer を自分で持つマルチテナント',
      guide: '/ja/concepts/issuer',
      fields: {
        client: 'そのテナントの provider に、テナント固有の seed',
        profile: '`profile.OAuth21`',
        consent: '表示',
        sender: 'なし',
        subject: 'public',
        tables:
          'テナントごとにテーブル一式（`oidcsql.WithTablePrefix`）、またはテナントごとのデータベース',
        example:
          'なし。issuer ごとに `op.Provider` を 1 つ立てます。[テナントがユーザを持つ場合](#テナントがユーザを持つ場合)を参照'
      }
    },
    {
      id: 'native',
      title: 'モバイル・ネイティブアプリ',
      guide: '/ja/concepts/redirect-uri',
      fields: {
        client: '`ApplicationType: "native"` を指定した `op.PublicClient`',
        profile: '`profile.OAuth21`',
        consent: '表示',
        sender: 'なし。DPoP は任意で、public クライアントのリフレッシュ連鎖を結び付ける',
        subject: 'public',
        tables: 'なし',
        example: `[\`38-native-app\`](${GH}38-native-app)。PKCE を使う public クライアントと、loopback \`127.0.0.1\` の redirect`
      }
    },
    {
      id: 'spa',
      title: 'SPA',
      guide: '/ja/use-cases/cors-spa',
      fields: {
        client: '`op.PublicClient`',
        profile: '`profile.OAuth21`',
        consent: '表示',
        sender: 'なし。DPoP は任意',
        subject: 'public',
        tables: 'なし',
        example: `[\`14-cors-spa\`](${GH}14-cors-spa)。ログイン画面を SPA にする場合は [\`10-react-login\`](${GH}10-react-login)`
      }
    },
    {
      id: 'm2m',
      title: 'マシン間通信',
      guide: '/ja/use-cases/client-credentials',
      fields: {
        client: '`op.ConfidentialClient`、または `op.PrivateKeyJWTClient`',
        profile:
          '`profile.OAuth21` と `WithGrants(grant.ClientCredentials)`。`WithGrants` は既定の grant 集合を置き換えるため、ブラウザログインも使うなら `grant.AuthorizationCode`（と `grant.RefreshToken`）も列挙する',
        consent: 'なし。ユーザが関与しない',
        sender: 'なし。DPoP または mTLS は任意',
        subject: '該当なし',
        tables: 'なし。ブラウザログインだけが使う 4 つのテーブルは空のまま',
        example: `[\`05-client-credentials\`](${GH}05-client-credentials)`
      }
    },
    {
      id: 'fapi2',
      title: 'FAPI 2.0、オープンバンキング',
      guide: '/ja/use-cases/fapi2-baseline',
      fields: {
        client:
          '`op.PrivateKeyJWTClient`。`feature.MTLS` があれば `op.TLSClientAuthClient` や `op.SelfSignedTLSClientAuthClient` も',
        profile:
          '`profile.FAPI2Baseline`、または `profile.FAPI2MessageSigning`（[ガイド](/ja/use-cases/fapi2-message-signing)）',
        consent: '表示。`WithFirstPartyClients` は拒否される',
        sender: 'DPoP（プロファイルが有効化）または mTLS（`feature.MTLS`）',
        subject: 'public',
        tables: '`oidc_par_records`',
        example: `[\`03-fapi2\`](${GH}03-fapi2)、[\`50-fapi-tls-jwks\`](${GH}50-fapi-tls-jwks)、[\`51-dpop-nonce\`](${GH}51-dpop-nonce)`
      }
    }
  ]
}

const FIELD_ORDER: FieldKey[] = [
  'client',
  'profile',
  'consent',
  'sender',
  'subject',
  'tables',
  'example'
]

const { lang } = useData()
const isJa = computed(() => lang.value === 'ja')
const t = computed(() => (isJa.value ? ja : en))

// --- Inline marks -------------------------------------------------------

type Part =
  | { kind: 'text'; text: string }
  | { kind: 'code'; text: string }
  | { kind: 'link'; href: string; parts: Part[] }

const MARK = /`([^`]+)`|\[([^\]]+)\]\(([^)]+)\)/g

function parse(src: string): Part[] {
  const out: Part[] = []
  let last = 0
  for (const m of src.matchAll(MARK)) {
    const at = m.index ?? 0
    if (at > last) out.push({ kind: 'text', text: src.slice(last, at) })
    if (m[1] !== undefined) out.push({ kind: 'code', text: m[1] })
    else out.push({ kind: 'link', href: m[3], parts: parse(m[2]) })
    last = at + m[0].length
  }
  if (last < src.length) out.push({ kind: 'text', text: src.slice(last) })
  return out
}

const isExternal = (href: string) => href.startsWith('http')

const cards = computed(() =>
  t.value.shapes.map((s, i) => ({
    ...s,
    num: String(i + 1).padStart(2, '0'),
    rows: FIELD_ORDER.map((key) => ({
      key,
      label: t.value.fields[key],
      parts: parse(s.fields[key])
    }))
  }))
)

// --- Decision path ------------------------------------------------------

const answers = ref<Partial<Record<QuestionId, string>>>({})

// The next unanswered question on the current path, or the matched shape.
function walk(a: Partial<Record<QuestionId, string>>): { ask: QuestionId } | { shape: ShapeId } {
  if (!a.user) return { ask: 'user' }
  if (a.user === 'no') return { shape: 'm2m' }
  if (!a.fapi) return { ask: 'fapi' }
  if (a.fapi === 'yes') return { shape: 'fapi2' }
  if (!a.tenancy) return { ask: 'tenancy' }
  if (a.tenancy === 'rp') return { shape: 'b2b-pairwise' }
  if (a.tenancy === 'issuer') return { shape: 'multi-tenant' }
  if (!a.runtime) return { ask: 'runtime' }
  return { shape: a.runtime === 'server' ? 'first-party' : a.runtime === 'spa' ? 'spa' : 'native' }
}

// Shapes still reachable from the answers given so far.
function candidates(a: Partial<Record<QuestionId, string>>): Set<ShapeId> {
  const all: ShapeId[] = [
    'first-party',
    'b2b-pairwise',
    'multi-tenant',
    'native',
    'spa',
    'm2m',
    'fapi2'
  ]
  const left = new Set(all)
  const drop = (...ids: ShapeId[]) => {
    for (const id of ids) left.delete(id)
  }
  const keep = (id: ShapeId) => {
    for (const x of all) if (x !== id) left.delete(x)
  }
  if (a.user === 'no') keep('m2m')
  if (a.user === 'yes') drop('m2m')
  if (a.fapi === 'yes') keep('fapi2')
  if (a.fapi === 'no') drop('fapi2')
  if (a.tenancy === 'rp') keep('b2b-pairwise')
  if (a.tenancy === 'issuer') keep('multi-tenant')
  if (a.tenancy === 'none') drop('b2b-pairwise', 'multi-tenant')
  return left
}

const state = computed(() => walk(answers.value))
const current = computed(() => ('ask' in state.value ? state.value.ask : null))
const matched = computed(() => ('shape' in state.value ? state.value.shape : null))
const live = computed(() => candidates(answers.value))
const answered = computed(() => Object.keys(answers.value).length > 0)
const matchedTitle = computed(() => t.value.shapes.find((s) => s.id === matched.value)?.title ?? '')

// Answered steps in path order, for the breadcrumb.
const trail = computed(() =>
  t.value.questions
    .filter((q) => answers.value[q.id] !== undefined)
    .map((q) => ({
      id: q.id,
      crumb: q.options.find((o) => o.value === answers.value[q.id])?.crumb ?? ''
    }))
)

const stepNo = computed(() => {
  const n = trail.value.length
  return matched.value ? n : n + 1
})

function cardState(id: ShapeId) {
  if (matched.value) return id === matched.value ? 'match' : 'out'
  return live.value.has(id) ? 'live' : 'out'
}

const ORDER: QuestionId[] = ['user', 'fapi', 'tenancy', 'runtime']

// The answers given before step q; going back to a step clears it and every later one.
function before(q: QuestionId): Partial<Record<QuestionId, string>> {
  const kept: Partial<Record<QuestionId, string>> = {}
  for (const id of ORDER.slice(0, ORDER.indexOf(q))) {
    if (answers.value[id] !== undefined) kept[id] = answers.value[id]
  }
  return kept
}

function answer(q: QuestionId, value: string) {
  answers.value = { ...before(q), [q]: value }
  const shape = matched.value
  if (shape) nextTick(() => reveal(shape))
}

function back(q: QuestionId) {
  answers.value = before(q)
}

function reset() {
  answers.value = {}
}

function reveal(shape: ShapeId) {
  const el = document.getElementById(`shape-${shape}`)?.closest<HTMLElement>('.cw-card')
  if (!el) return
  const nav =
    Number.parseFloat(
      getComputedStyle(document.documentElement).getPropertyValue('--vp-nav-height')
    ) || 64
  const r = el.getBoundingClientRect()
  if (r.top >= nav && r.bottom <= window.innerHeight) return
  const smooth = !window.matchMedia('(prefers-reduced-motion: reduce)').matches
  el.scrollIntoView({ behavior: smooth ? 'smooth' : 'auto', block: 'start' })
}
</script>

<template>
  <div class="cw">
    <section class="cw-panel" :aria-label="t.label">
      <header class="cw-head">
        <span class="cw-kicker">{{ t.label }}</span>
        <span class="cw-step">
          <template v-if="matched">{{ t.result }}</template>
          <template v-else>{{ t.step }} {{ stepNo }}</template>
        </span>
        <button type="button" class="cw-reset" :disabled="!answered" @click="reset">{{ t.reset }}</button>
      </header>

      <nav class="cw-trail" :aria-label="t.step">
        <ol>
          <li v-for="c in trail" :key="c.id">
            <button type="button" class="cw-crumb" @click="back(c.id)">{{ c.crumb }}</button>
          </li>
        </ol>
      </nav>

      <!-- Every state sits in one grid cell, so the panel is as tall as the tallest one. -->
      <div class="cw-stage">
        <div
          v-for="q in t.questions"
          :key="q.id"
          class="cw-state"
          :class="{ 'is-on': current === q.id }"
          :aria-hidden="current !== q.id"
          :inert="current !== q.id"
        >
          <p class="cw-question">{{ q.text }}</p>
          <div class="cw-options" :class="`n${q.options.length}`">
            <button
              v-for="o in q.options"
              :key="o.value"
              type="button"
              class="cw-option"
              :aria-pressed="answers[q.id] === o.value"
              @click="answer(q.id, o.value)"
            >
              {{ o.label }}
            </button>
          </div>
        </div>
        <div
          class="cw-state cw-result"
          :class="{ 'is-on': matched !== null }"
          :aria-hidden="matched === null"
          :inert="matched === null"
        >
          <p class="cw-result-title">{{ matchedTitle || t.shapes[0].title }}</p>
          <p class="cw-result-hint">{{ t.resultHint }}</p>
          <a class="cw-go" :href="`#shape-${matched ?? 'first-party'}`">{{ t.goToCard }}</a>
        </div>
      </div>

      <p class="cw-sr" aria-live="polite">
        <template v-if="matched">{{ t.matched }}: {{ matchedTitle }}</template>
      </p>
    </section>

    <div class="cw-cards">
      <article
        v-for="c in cards"
        :key="c.id"
        class="cw-card"
        :class="answered ? `is-${cardState(c.id)}` : ''"
        :aria-labelledby="`shape-${c.id}`"
      >
        <header class="cw-card-head">
          <span class="cw-num">{{ c.num }}</span>
          <span v-if="matched === c.id" class="cw-badge">{{ t.matched }}</span>
          <a class="cw-guide" :href="c.guide">{{ t.guide }} →</a>
        </header>
        <h3 :id="`shape-${c.id}`" class="cw-title" tabindex="-1">{{ c.title }}</h3>
        <dl class="cw-fields">
          <div v-for="r in c.rows" :key="r.key" class="cw-field">
            <dt>{{ r.label }}</dt>
            <dd>
              <template v-for="(p, i) in r.parts" :key="i"
                ><code v-if="p.kind === 'code'">{{ p.text }}</code
                ><a
                  v-else-if="p.kind === 'link'"
                  :href="p.href"
                  :target="isExternal(p.href) ? '_blank' : undefined"
                  :rel="isExternal(p.href) ? 'noreferrer' : undefined"
                  ><template v-for="(q, j) in p.parts" :key="j"
                    ><code v-if="q.kind === 'code'">{{ q.text }}</code
                    ><template v-else-if="q.kind === 'text'">{{ q.text }}</template></template
                  ></a
                ><template v-else>{{ p.text }}</template></template
              >
            </dd>
          </div>
        </dl>
      </article>
    </div>
  </div>
</template>

<style scoped>
.cw {
  margin: 1.6rem 0 2rem;
}

/* --- Panel --- */
.cw-panel {
  border: 1px solid var(--vp-c-divider);
  border-radius: var(--radius-lg);
  background: var(--vp-c-bg-soft);
  padding: 14px 18px 18px;
}

.cw-head {
  display: flex;
  align-items: center;
  gap: 12px;
  min-height: 28px;
}

.cw-kicker,
.cw-step,
.cw-num,
.cw-badge,
.cw-fields dt {
  font-family: var(--font-mono);
  font-size: 0.66rem;
  font-weight: 500;
  letter-spacing: 0.12em;
  text-transform: uppercase;
  font-variant-numeric: tabular-nums;
}

.cw-kicker {
  color: var(--vp-c-brand-1);
}

.cw-step {
  color: var(--vp-c-text-3);
}

.cw-reset {
  margin-left: auto;
  font-family: var(--font-reading);
  font-size: 0.8rem;
  color: var(--vp-c-text-2);
  padding: 2px 10px;
  border: 1px solid var(--vp-c-divider);
  border-radius: var(--radius-sm);
  background: var(--vp-c-bg);
  transition:
    color var(--transition-fast),
    border-color var(--transition-fast);
}

.cw-reset:hover:not(:disabled) {
  color: var(--vp-c-brand-1);
  border-color: var(--vp-c-brand-1);
}

.cw-reset:disabled {
  opacity: 0.45;
  cursor: default;
}

/* One line, always present: a long path scrolls sideways instead of
   pushing the stage down. */
.cw-trail {
  /* The padding leaves room for the crumbs' focus ring inside the scroll box. */
  margin: 6px -4px 0;
  padding: 4px;
  height: 28px;
  box-sizing: content-box;
  overflow-x: auto;
  overflow-y: hidden;
  scrollbar-width: none;
}

.cw-trail ol {
  display: flex;
  align-items: center;
  gap: 0;
  margin: 0;
  padding: 0;
  list-style: none;
  white-space: nowrap;
}

.cw-trail li {
  display: flex;
  align-items: center;
  margin: 0;
  padding: 0;
  font-size: 0.8rem;
  line-height: 1;
}

.cw-trail li + li::before {
  content: "›";
  margin: 0 6px;
  color: var(--vp-c-text-3);
}

.cw-crumb {
  font-family: var(--font-reading);
  font-size: 0.8rem;
  line-height: 1;
  padding: 6px 9px;
  border: 1px solid color-mix(in srgb, var(--vp-c-brand-1) 28%, transparent);
  border-radius: var(--radius-sm);
  background: color-mix(in srgb, var(--vp-c-brand-1) 8%, var(--vp-c-bg));
  color: var(--vp-c-text-1);
  transition: border-color var(--transition-fast);
}

.cw-crumb:hover {
  border-color: var(--vp-c-brand-1);
}

/* --- Stage: all states stacked in one cell --- */
.cw-stage {
  display: grid;
  margin-top: 12px;
}

.cw-state {
  grid-area: 1 / 1;
  visibility: hidden;
  opacity: 0;
  transition: opacity var(--transition-fast);
}

.cw-state.is-on {
  visibility: visible;
  opacity: 1;
}

.vp-doc .cw-question,
.vp-doc .cw-result-title {
  margin: 0 0 12px;
  font-family: var(--font-display);
  font-size: 1.08rem;
  font-weight: 600;
  line-height: 1.4;
  color: var(--vp-c-text-1);
}

.cw-options {
  display: flex;
  gap: 8px;
}

.cw-option {
  flex: 1 1 0;
  min-width: 0;
  min-height: 52px;
  padding: 10px 14px;
  border: 1px solid var(--vp-c-divider);
  border-radius: var(--radius-md);
  background: var(--vp-c-bg);
  color: var(--vp-c-text-1);
  font-family: var(--font-reading);
  font-size: 0.9rem;
  line-height: 1.4;
  text-align: center;
  transition:
    border-color var(--transition-fast),
    background-color var(--transition-fast);
}

.cw-option:hover {
  border-color: var(--vp-c-brand-1);
}

.cw-option[aria-pressed="true"] {
  border-color: color-mix(in srgb, var(--vp-c-brand-1) 28%, transparent);
  background: color-mix(in srgb, var(--vp-c-brand-1) 10%, var(--vp-c-bg));
}

.cw-reset:focus-visible,
.cw-crumb:focus-visible,
.cw-option:focus-visible,
.cw-go:focus-visible,
.cw-title:focus-visible {
  outline: 2px solid var(--vp-c-brand-1);
  outline-offset: 2px;
}

.vp-doc .cw-result-title {
  margin-bottom: 4px;
}

.vp-doc .cw-result-hint {
  margin: 0 0 12px;
  font-size: 0.88rem;
  line-height: 1.55;
  color: var(--vp-c-text-2);
}

.vp-doc a.cw-go {
  display: inline-flex;
  align-items: center;
  min-height: 34px;
  padding: 0 14px;
  border: 1px solid var(--vp-c-brand-1);
  border-radius: var(--radius-md);
  background: var(--vp-c-brand-1);
  background-image: none;
  color: var(--vp-c-bg);
  font-size: 0.88rem;
  font-weight: 500;
}

.vp-doc a.cw-go:hover {
  background-image: none;
  background: var(--vp-c-brand-2);
}

.cw-sr {
  position: absolute;
  width: 1px;
  height: 1px;
  margin: -1px;
  overflow: hidden;
  clip-path: inset(50%);
  white-space: nowrap;
}

/* --- Cards --- */
.cw-cards {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 14px;
  margin-top: 16px;
}

.cw-card {
  min-width: 0;
  padding: 14px 18px 8px;
  border: 1px solid var(--vp-c-divider);
  border-radius: var(--radius-md);
  background: var(--vp-c-bg);
  scroll-margin-top: calc(var(--vp-nav-height, 64px) + 16px);
  transition:
    opacity var(--transition-default),
    border-color var(--transition-default),
    background-color var(--transition-default);
}

.cw-card.is-out {
  opacity: 0.4;
}

.cw-card.is-match,
.cw-card:has(:target) {
  border-color: color-mix(in srgb, var(--vp-c-brand-1) 45%, transparent);
  background: color-mix(in srgb, var(--vp-c-brand-1) 6%, var(--vp-c-bg));
}

.cw-card-head {
  display: flex;
  align-items: center;
  gap: 10px;
}

.cw-num {
  color: var(--vp-c-text-3);
}

.cw-badge {
  padding: 2px 7px;
  border: 1px solid color-mix(in srgb, var(--vp-c-brand-1) 28%, transparent);
  border-radius: var(--radius-sm);
  background: color-mix(in srgb, var(--vp-c-brand-1) 10%, transparent);
  color: var(--vp-c-brand-1);
  line-height: 1.3;
}

.vp-doc .cw-guide {
  margin-left: auto;
  font-size: 0.84rem;
  white-space: nowrap;
}

.vp-doc .cw-title {
  margin: 6px 0 8px;
  padding: 0;
  border: none;
  font-family: var(--font-display);
  font-size: 1.06rem;
  font-weight: 600;
  line-height: 1.4;
  /* Lands the card's own top edge, not the heading, below the nav. */
  scroll-margin-top: calc(var(--vp-nav-height, 64px) + 56px);
}

.vp-doc .cw-title:focus {
  outline: none;
}

.cw-fields {
  margin: 0;
}

.cw-field {
  padding: 7px 0 8px;
  border-top: 1px solid var(--vp-c-divider);
}

.cw-fields dt {
  margin-bottom: 2px;
  color: var(--vp-c-brand-1);
}

.cw-fields dd {
  margin: 0;
  font-family: var(--font-reading);
  font-size: 0.9rem;
  line-height: 1.6;
  color: var(--vp-c-text-1);
  overflow-wrap: break-word;
}

/* Identifiers never split: the line breaks around them, not inside. */
.cw-fields dd code {
  white-space: nowrap;
  word-break: keep-all;
  overflow-wrap: normal;
  font-size: 0.84em;
}

html[lang="ja"] .cw-fields dd {
  line-height: 1.7;
  letter-spacing: 0.02em;
}

@media (max-width: 720px) {
  /* Narrow screens wrap the path onto a reserved second line. */
  .cw-trail {
    height: 60px;
    overflow: hidden;
  }

  .cw-trail ol {
    flex-wrap: wrap;
    row-gap: 6px;
  }

  .cw-cards {
    grid-template-columns: minmax(0, 1fr);
  }

  .cw-options.n3 {
    flex-direction: column;
  }

  .cw-options.n3 .cw-option {
    flex: 0 0 auto;
    min-height: 44px;
  }
}

@media (prefers-reduced-motion: reduce) {
  .cw-state,
  .cw-card,
  .cw-option {
    transition: none;
  }
}
</style>
