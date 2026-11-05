<script setup lang="ts">
import { useData } from 'vitepress'
import { computed } from 'vue'

type Part = { text: string; mono?: boolean }
type Row = { key: string; parts: Part[]; link: string }

const { lang } = useData()
const isJa = computed(() => lang.value === 'ja')

const heading = computed(() => (isJa.value ? 'ライブラリ仕様' : 'Specification'))

const rows = computed<Row[]>(() =>
  isJa.value
    ? [
        {
          key: 'INTERFACE',
          parts: [
            { text: 'op.New(...)', mono: true },
            { text: ' が ' },
            { text: 'http.Handler', mono: true },
            { text: ' を返す — ' },
            { text: 'net/http', mono: true },
            { text: '、' },
            { text: 'chi', mono: true },
            { text: '、' },
            { text: 'gin', mono: true }
          ],
          link: '/ja/getting-started/mount'
        },
        {
          key: 'SAFETY',
          parts: [
            { text: 'op.New', mono: true },
            {
              text: ' が安全でない構成・矛盾した構成を拒否 — 短いクライアントシークレット、欠けたテーブル、重複したオプション'
            }
          ],
          link: '/ja/security/posture'
        },
        {
          key: 'PROFILE',
          parts: [
            { text: 'op.WithProfile(profile.FAPI2Baseline)', mono: true },
            { text: ' — PAR · PKCE · DPoP を一括で適用' }
          ],
          link: '/ja/use-cases/fapi2-baseline'
        },
        {
          key: 'LOGIN',
          parts: [
            { text: 'op.WithLoginFlow', mono: true },
            {
              text: ' — パスワード、パスキー、TOTP、メール OTP、リカバリーコード、ステップアップの規則を 1 つの構造体で'
            }
          ],
          link: '/ja/use-cases/mfa-step-up'
        },
        {
          key: 'UI',
          parts: [
            { text: 'op.WithUI(HTMLUI | SPAUI | DriverUI)', mono: true },
            { text: ' — 組み込みページ、自前の SPA、独自の driver から選ぶ' }
          ],
          link: '/ja/use-cases/custom-login-ui'
        },
        {
          key: 'GRANTS',
          parts: [
            { text: 'Device code · CIBA · Token Exchange · JWT bearer — それぞれ ' },
            { text: 'op.With<Name>Grant(…)', mono: true },
            { text: ' 1 つで有効化' }
          ],
          link: '/ja/use-cases/'
        },
        {
          key: 'STORAGE',
          parts: [
            { text: '同梱フルストア — inmem · SQL · DynamoDB。Redis は composite 経由の揮発ティア' }
          ],
          link: '/ja/use-cases/sql-store'
        },
        {
          key: 'TOKENS',
          parts: [
            { text: 'リフレッシュトークンのローテーションと再利用検知（FAPI 2.0 以外）、' },
            { text: 'offline_access', mono: true },
            { text: ' の TTL 分離' }
          ],
          link: '/ja/concepts/refresh-tokens'
        },
        {
          key: 'CONFORMANCE',
          parts: [
            { text: 'OFCS 201 PASSED / 全 259 モジュール · 9 プラン · strict release blocker 0' }
          ],
          link: '/ja/compliance/ofcs'
        }
      ]
    : [
        {
          key: 'INTERFACE',
          parts: [
            { text: 'op.New(...)', mono: true },
            { text: ' returns ' },
            { text: 'http.Handler', mono: true },
            { text: ' — ' },
            { text: 'net/http', mono: true },
            { text: ', ' },
            { text: 'chi', mono: true },
            { text: ', ' },
            { text: 'gin', mono: true }
          ],
          link: '/getting-started/mount'
        },
        {
          key: 'SAFETY',
          parts: [
            { text: 'op.New', mono: true },
            {
              text: ' refuses unsafe or conflicting configuration — short client secrets, missing tables, repeated options'
            }
          ],
          link: '/security/posture'
        },
        {
          key: 'PROFILE',
          parts: [
            { text: 'op.WithProfile(profile.FAPI2Baseline)', mono: true },
            { text: ' — PAR · PKCE · DPoP at one switch' }
          ],
          link: '/use-cases/fapi2-baseline'
        },
        {
          key: 'LOGIN',
          parts: [
            { text: 'op.WithLoginFlow', mono: true },
            {
              text: ' — password, passkey, TOTP, email OTP, recovery codes and step-up rules in one struct'
            }
          ],
          link: '/use-cases/mfa-step-up'
        },
        {
          key: 'UI',
          parts: [
            { text: 'op.WithUI(HTMLUI | SPAUI | DriverUI)', mono: true },
            { text: ' — the built-in pages, your SPA, or your own driver' }
          ],
          link: '/use-cases/custom-login-ui'
        },
        {
          key: 'GRANTS',
          parts: [
            { text: 'Device code · CIBA · token exchange · JWT bearer — each one ' },
            { text: 'op.With<Name>Grant(…)', mono: true }
          ],
          link: '/use-cases/'
        },
        {
          key: 'STORAGE',
          parts: [
            {
              text: 'Bundled full stores — inmem · SQL · DynamoDB; Redis is a volatile tier through composite'
            }
          ],
          link: '/use-cases/sql-store'
        },
        {
          key: 'TOKENS',
          parts: [
            { text: 'Refresh rotation and reuse detection outside FAPI 2.0, ' },
            { text: 'offline_access', mono: true },
            { text: ' TTL bucket' }
          ],
          link: '/concepts/refresh-tokens'
        },
        {
          key: 'CONFORMANCE',
          parts: [{ text: 'OFCS 201 PASSED / 259 MODULES · 9 plans · 0 strict release blockers' }],
          link: '/compliance/ofcs'
        }
      ]
)
</script>

<template>
  <section class="op-spec" :aria-label="heading">
    <div class="op-spec-inner">
      <header class="op-spec-header">
        <span class="op-spec-kicker">§ SPEC</span>
        <h2 class="op-spec-heading">{{ heading }}</h2>
      </header>
      <div class="op-spec-list" role="list">
        <a v-for="row in rows" :key="row.key" :href="row.link" class="op-spec-row" role="listitem">
          <span class="op-spec-key">{{ row.key }}</span>
          <span class="op-spec-desc">
            <template v-for="(p, j) in row.parts" :key="j"
              ><code v-if="p.mono">{{ p.text }}</code
              ><template v-else>{{ p.text }}</template></template
            >
          </span>
        </a>
      </div>
    </div>
  </section>
</template>
