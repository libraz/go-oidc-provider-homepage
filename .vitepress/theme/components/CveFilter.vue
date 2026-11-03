<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'

// Filters the statically rendered matrix entries (see .vitepress/cve-matrix/plugin.ts)
// by hiding the ones that do not match; the rows themselves are never re-rendered.
const props = defineProps<{ placeholder: string; label: string; status: string; empty: string }>()

interface Row {
  el: HTMLElement
  text: string
  ids: number
}

const query = ref('')
const shown = ref(0)
const total = ref(0)
let rows: Row[] = []
let sections: HTMLElement[] = []

const statusText = computed(() =>
  props.status.replace('{shown}', String(shown.value)).replace('{total}', String(total.value))
)

function apply() {
  const terms = query.value.toLowerCase().split(/\s+/).filter(Boolean)
  let count = 0
  for (const row of rows) {
    const match = terms.every((t) => row.text.includes(t))
    row.el.hidden = !match
    if (match) count += row.ids
  }
  for (const section of sections) {
    section.hidden = !section.querySelector('[data-cvx-entry]:not([hidden])')
  }
  shown.value = count
}

watch(query, apply)

onMounted(() => {
  const root = document.querySelector('.vp-doc')
  if (!root) return
  rows = [...root.querySelectorAll<HTMLElement>('[data-cvx-entry]')].map((el) => ({
    el,
    text: (el.textContent ?? '').toLowerCase(),
    ids: Number(el.dataset.cvxIds)
  }))
  sections = [...root.querySelectorAll<HTMLElement>('[data-cvx-group]')]
  total.value = rows.reduce((n, r) => n + r.ids, 0)
  shown.value = total.value
})
</script>

<template>
  <div class="cvx-filter">
    <input
      v-model="query"
      type="search"
      :placeholder="placeholder"
      :aria-label="label"
      autocomplete="off"
      spellcheck="false"
      @keydown.esc="query = ''"
    />
    <p class="cvx-filter-status" aria-live="polite">
      <template v-if="total && shown === 0">{{ empty }}</template>
      <template v-else-if="total">{{ statusText }}</template>
    </p>
  </div>
</template>
