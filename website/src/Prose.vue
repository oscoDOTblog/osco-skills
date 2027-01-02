<script setup lang="ts">
// Shows the small part of Markdown that workflow guides use: paragraphs, one level of lists, bold, code and links.
import { computed } from 'vue'
const props = defineProps<{ text: string }>()
type Piece = { kind: 'text' | 'strong' | 'code' | 'a'; text: string; href?: string }
const marks = /\*\*(.+?)\*\*|`([^`]+)`|\[([^\]]+)\]\(([^)]+)\)/g
function pieces(line: string): Piece[] {
  const out: Piece[] = []
  let end = 0
  for (const m of line.matchAll(marks)) {
    if (m.index > end) out.push({ kind: 'text', text: line.slice(end, m.index) })
    if (m[1]) out.push({ kind: 'strong', text: m[1].replace(/`|\[([^\]]+)\]\([^)]+\)/g, '$1') })
    else if (m[2]) out.push({ kind: 'code', text: m[2] })
    else out.push({ kind: 'a', text: m[3]!, href: link(m[4]!) })
    end = m.index + m[0].length
  }
  if (end < line.length) out.push({ kind: 'text', text: line.slice(end) })
  return out
}
// Guides link to files beside them. The site has a page for each of those.
function link(to: string) {
  const own = to.match(/([a-z0-9-]+)\/(SKILL|WORKFLOW)\.md$/)
  return own ? (own[2] === 'SKILL' ? '/skills/' : '/workflows/') + own[1] : to
}
const item = /^(-|\d+\.) /
const blocks = computed(() =>
  props.text.split(/\n{2,}/).filter((b) => b.trim()).map((block) => {
    const lines = block.trim().split('\n')
    return lines.every((l) => item.test(l))
      ? { tag: /^\d/.test(lines[0]!) ? 'ol' : 'ul', rows: lines.map((l) => pieces(l.replace(item, ''))) }
      : { tag: 'p', rows: [pieces(lines.join(' '))] }
  }),
)
</script>

<template>
  <component v-for="(b, i) in blocks" :is="b.tag" :key="i">
    <component v-for="(row, j) in b.rows" :is="b.tag === 'p' ? 'span' : 'li'" :key="j">
      <template v-for="(p, k) in row" :key="k">
        <template v-if="p.kind === 'text'">{{ p.text }}</template>
        <RouterLink v-else-if="p.kind === 'a' && p.href!.startsWith('/')" :to="p.href!" class="inline">{{ p.text }}</RouterLink>
        <component v-else :is="p.kind" :href="p.href" :class="{ inline: p.kind === 'a' }">{{ p.text }}</component>
      </template>
    </component>
  </component>
</template>

<style scoped>
.inline {
  display: inline;
  color: var(--amber);
  text-decoration: underline;
  text-underline-offset: 3px;
}
p + p {
  margin-top: 14px;
}
</style>
