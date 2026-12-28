<script setup lang="ts">
import { ArrowRight } from '@lucide/vue'
import { providers, type Study, type Branch, type Model } from './studies'
const props = defineProps<{ study: Study; shown: string[] }>()
const emit = defineEmits<{ open: []; swap: [event: MouseEvent] }>()
const branches = props.study.branches!
const base = '/showcases/' + props.study.id + '/'
const last = (b: Branch) =>
  Math.max(...props.study.models.filter((m) => m.branch === b.id).map((m) => m.version!))
// Every branch has a cell in every row, so equal versions always sit side by side.
const rows = Array.from({ length: Math.max(...branches.map(last)) }, (_, i) => {
  const cells = branches.map((b) =>
    props.study.models.filter((m) => m.branch === b.id && m.version === i + 1),
  )
  const both = cells.filter((c) => c.length).map((c) => c[0].id)
  return { version: i + 1, cells, compare: both.length > 1 ? both.slice(0, 2) : undefined }
})
const active = (cell: Model[]) => cell.find((m) => props.shown.includes(m.id)) ?? cell[0]
</script>
<template>
  <div
    class="tree"
    :style="{ '--n': branches.length, gridTemplateColumns: `repeat(${branches.length}, minmax(0, 1fr))` }"
  >
    <div class="root mono">{{ study.label }}</div>
    <div class="fork" :class="{ one: branches.length === 1 }"></div>
    <header v-for="b in branches" :key="b.id">
      <h3>{{ b.title }}</h3>
      <span class="mono">{{ b.short }} / {{ providers[b.provider] }}</span>
    </header>
    <template v-for="row in rows" :key="row.version">
      <div class="version">
        <b>V{{ row.version }}</b>
        <RouterLink
          v-if="row.compare"
          class="textlink"
          :to="base + 'compare/' + row.compare.join('/')"
          @click="emit('open')"
          >Compare side by side <ArrowRight
        /></RouterLink>
      </div>
      <div
        v-for="(cell, i) in row.cells"
        :key="branches[i].id"
        :class="{ node: cell.length, last: row.version === last(branches[i]) }"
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
              width="640"
              height="400"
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
              >{{ m.variant }}</RouterLink
            >
          </div>
        </template>
        <div v-else class="gap">No V{{ row.version }} yet</div>
      </div>
    </template>
  </div>
</template>
