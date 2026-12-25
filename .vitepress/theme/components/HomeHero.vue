<script setup lang="ts">
import { useData } from 'vitepress'
import { computed } from 'vue'

const { lang } = useData()
const isJa = computed(() => lang.value === 'ja')

type Part = { text: string; mono?: boolean }

const copy = computed(() =>
  isJa.value
    ? {
        wordmark: 'go-oidc-provider',
        claimParts: [
          { text: 'Go の ' },
          { text: 'http.Handler', mono: true },
          { text: ' に組み込める OpenID Connect Provider。' }
        ] as Part[],
        sub: '社内ポータルと勤怠アプリで、同じ社員アカウントを使えるようにします。まずは手元でログインを試し、その後で自社のユーザデータベースに接続できます。',
        codeComment: '鍵の生成処理は省略しています。',
        primary: { text: 'クイックスタート', link: '/ja/getting-started/start-here' },
        secondaryGh: { text: 'GitHub で見る', link: 'https://github.com/libraz/go-oidc-provider' },
        secondaryWhy: { text: 'go-oidc-provider とは', link: '/ja/why' },
        trust: [
          'FAPI 2.0 FINAL',
          'OFCS 202 PASSED / 全 262 モジュール · 9 プラン',
          'APACHE-2.0',
          'GO ≥ 1.26'
        ],
        codeLabel: 'main.go の抜粋',
        codeLang: 'GO'
      }
    : {
        wordmark: 'go-oidc-provider',
        claimParts: [
          { text: 'OpenID Connect Provider you mount on any Go ' },
          { text: 'http.Handler', mono: true },
          { text: '.' }
        ] as Part[],
        sub: 'Let employees sign in to the staff portal and the timesheet app with the same account. Try a local sign-in first, then connect your own user database.',
        codeComment: 'Key generation omitted.',
        primary: { text: 'Quick Start', link: '/getting-started/start-here' },
        secondaryGh: { text: 'View on GitHub', link: 'https://github.com/libraz/go-oidc-provider' },
        secondaryWhy: { text: 'Why this library', link: '/why' },
        trust: [
          'FAPI 2.0 FINAL',
          'OFCS 202 PASSED / 262 MODULES · 9 PLANS',
          'APACHE-2.0',
          'GO ≥ 1.26'
        ],
        codeLabel: 'main.go excerpt',
        codeLang: 'GO'
      }
)
</script>

<template>
  <section class="op-hero">
    <div class="op-hero-inner">
      <div class="op-hero-info">
        <h1 class="op-hero-wordmark">{{ copy.wordmark }}</h1>
        <p class="op-hero-claim">
          <template v-for="(p, j) in copy.claimParts" :key="j"
            ><code v-if="p.mono">{{ p.text }}</code
            ><template v-else>{{ p.text }}</template></template
          >
        </p>
        <p class="op-hero-sub">{{ copy.sub }}</p>
        <div class="op-hero-actions">
          <a :href="copy.primary.link" class="op-cta op-cta-primary">{{ copy.primary.text }}</a>
          <a
            :href="copy.secondaryGh.link"
            class="op-cta op-cta-link"
            rel="noopener"
            target="_blank"
            >{{ copy.secondaryGh.text }}</a
          >
          <a :href="copy.secondaryWhy.link" class="op-cta op-cta-link">{{
            copy.secondaryWhy.text
          }}</a>
        </div>
        <p class="op-hero-trust">{{ copy.trust.join('  ·  ') }}</p>
      </div>
      <aside class="op-hero-code" :aria-label="copy.codeLabel">
        <header class="op-hero-code-bar">
          <span class="op-hero-code-label">{{ copy.codeLabel }}</span>
          <span class="op-hero-code-lang">{{ copy.codeLang }}</span>
        </header>
        <pre
          class="op-hero-code-body"
        ><code><span class="tk-c">// {{ copy.codeComment }}</span>
store := inmem.<span class="tk-fn">New</span>()
handler, err := op.<span class="tk-fn">New</span>(
    op.<span class="tk-fn">WithIssuer</span>(<span class="tk-s">"http://127.0.0.1:8080"</span>),
    op.<span class="tk-fn">WithStore</span>(store),
    op.<span class="tk-fn">WithKeyset</span>(keys),
    op.<span class="tk-fn">WithCookieKeys</span>(cookieKey),
    op.<span class="tk-fn">WithLoginFlow</span>(op.LoginFlow{
        Primary: op.PrimaryPassword{Store: store.UserPasswords()},
    }),
)
if err != nil { log.Fatal(err) }
log.Fatal(http.<span class="tk-fn">ListenAndServe</span>(<span class="tk-s">"127.0.0.1:8080"</span>, handler))</code></pre>
      </aside>
    </div>
  </section>
</template>
