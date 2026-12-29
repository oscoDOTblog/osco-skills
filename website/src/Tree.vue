<script setup lang="ts">
import { ArrowRight } from '@lucide/vue'
import { kinds, kindNames, providers, type Study, type Model } from './studies'
import { level } from './choose.mjs'
const props = defineProps<{ study: Study; shown: string[] }>()
const emit = defineEmits<{ open: []; swap: [event: MouseEvent] }>()
const { study } = props
const branches = study.branches!
const base = '/showcases/' + study.id + '/'
const pick = (branch: string, kind: string, version: number) =>
  study.models.filter((m) => m.branch === branch && m.kind === kind && m.version === version)
// One AI model: base and livery are the two columns. Several: each model has a column,
// and every version has a row for base and a row for livery, so equal cars sit side by side.
const solo = branches.length === 1
const columns = solo
  ? kinds.map((k) => ({
      title: kindNames[k],
      sub: study.models.find((m) => m.kind === k)?.variant?.replace(/ (Near|Mid|Far)$/, ''),
    }))
  : branches.map((b) => ({ title: b.title, sub: b.short + ' / ' + providers[b.provider] }))
const pair = (cells: Model[][]) => {
  const ids = cells.filter((c) => c.length).map((c) => c[0].id)
  return ids.length > 1 ? base + 'compare/' + ids[0] + '/' + ids[1] : undefined
}
const versions = Array.from(
  { length: Math.max(...study.models.map((m) => m.version!)) },
  (_, i) => {
    const version = i + 1
    if (solo) {
      const cells = kinds.map((k) => pick(branches[0].id, k, version))
      return { version, compare: pair(cells), rows: [{ kind: '', cells, compare: undefined }] }
    }
    const rows = kinds
      .map((k) => {
        const cells = branches.map((b) => pick(b.id, k, version))
        return { kind: kindNames[k], cells, compare: pair(cells) }
      })
      .filter((r) => r.cells.some((c) => c.length))
    return { version, compare: undefined, rows }
  },
)
const rows = versions.flatMap((v) => v.rows)
const last = columns.map((_, i) => rows.filter((r) => r.cells[i].length).at(-1))
const active = (cell: Model[]) => cell.find((m) => props.shown.includes(m.id)) ?? cell[0]
function missing(version: number, row: (typeof rows)[number], column: number) {
  const own = versions[version - 1].rows
  if (own.some((r) => r.cells[column].length)) return 'No ' + row.kind.toLowerCase() + ' version'
  return row === own[0] ? 'No V' + version + ' yet' : ''
}
</script>
<template>
  <div
    class="tree"
    :style="{ '--n': columns.length, gridTemplateColumns: `repeat(${columns.length}, minmax(0, 1fr))` }"
  >
    <div class="root mono">
      {{ study.label }}<template v-if="solo"> / {{ branches[0].short }} / {{ providers[branches[0].provider] }}</template>
    </div>
    <div class="fork"></div>
    <header v-for="c in columns" :key="c.title + c.sub">
      <h3>{{ c.title }}</h3>
      <span class="mono">{{ c.sub }}</span>
    </header>
    <template v-for="v in versions" :key="v.version">
      <div class="version">
        <b>V{{ v.version }}</b>
        <RouterLink v-if="v.compare" class="textlink" :to="v.compare" @click="emit('open')"
          >Compare base and livery <ArrowRight
        /></RouterLink>
      </div>
      <template v-for="row in v.rows" :key="row.kind">
        <div v-if="row.kind" class="version kind">
          <span class="mono">{{ row.kind }}</span>
          <RouterLink v-if="row.compare" class="textlink" :to="row.compare" @click="emit('open')"
            >Compare side by side <ArrowRight
          /></RouterLink>
        </div>
        <div
          v-for="(cell, i) in row.cells"
          :key="i"
          :class="{ node: cell.length, last: row === last[i] }"
        >
          <template v-if="cell.length">
            <RouterLink
              class="card"
              :class="{ current: cell.some((m) => shown.includes(m.id)) }"
              :to="base + active(cell).id"
              @click="emit('open')"
            >
              <img
                :src="'/studies/' + study.id + '/' + active(cell).id + '-card.webp'"
                alt=""
                width="1280"
                height="800"
                loading="lazy"
              />
              <h3>{{ active(cell).title }}</h3>
              <p>{{ active(cell).triangles.toLocaleString('en-US') }} triangles</p>
            </RouterLink>
            <div v-if="cell.length > 1" class="pills">
              <RouterLink
                v-for="m in cell"
                :key="m.id"
                :class="{ current: shown.includes(m.id) }"
                :to="base + m.id"
                @click="emit('swap', $event)"
                >{{ level(m) }}</RouterLink
              >
            </div>
          </template>
          <div v-else-if="missing(v.version, row, i)" class="gap">{{ missing(v.version, row, i) }}</div>
        </div>
      </template>
    </template>
  </div>
</template>
