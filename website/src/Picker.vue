<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { branchOf, kinds, kindNames, type Kind, type Model, type Study } from './studies'
import { level, pickBoth, pickCar, pickDetail, pickPaint, sameCar, shared } from './choose.mjs'
// A map of every version. In a comparison the taps go to A and B in turn, and the paint and
// the detail level belong to both cars.
const props = defineProps<{ study: Study; a: Model; b?: Model }>()
const emit = defineEmits<{ pick: [cars: Model[]] }>()
const { study } = props,
  { models } = study
const branches = study.branches!,
  solo = branches.length === 1
const versions = Math.max(...models.map((m) => m.version!)),
  details = ['Near', 'Mid', 'Far'].filter((d) => models.some((m) => level(m) === d))
const has = (branch: string, version: number) => models.some((m) => sameCar(m, { branch, version }))
const shown = computed(() => (props.b ? [props.a, props.b] : [props.a]))
const now = computed(() => shared(models, shown.value))
const both = computed(() => now.value.paint === 'both')
const side = ref(0),
  refusal = ref('')
const who = (m: { branch?: string }) => (solo ? study.title : branches.find((b) => b.id === m.branch)!.short)
const on = (branch: string, version: number) =>
  shown.value.map((m, i) => (sameCar(m, { branch, version }) ? 'AB'[i] : '')).join('')
const note = computed(() => {
  if (refusal.value) return refusal.value
  const { paint, detail } = now.value,
    lines: string[] = []
  shown.value.forEach((m) => {
    if (paint && !both.value && m.kind !== paint)
      lines.push(`${who(m)} has no ${paint} version, so it stays in its ${m.kind === 'base' ? 'base paint' : 'livery'}.`)
    if (detail && detail !== 'Near' && !level(m)) lines.push(`${who(m)} V${m.version} has one detail level.`)
  })
  if (lines.length) return lines.join(' ')
  if (!props.b) return ''
  return both.value ? 'Pick a version to see it both ways.' : `Your next pick changes ${'AB'[side.value]}.`
})
watch([() => props.a.id, () => props.b?.id], ([, b], [, before]) => {
  refusal.value = ''
  if (b && !before) side.value = 1
})
function go(cars: Model[] | undefined, reason: string) {
  refusal.value = cars ? '' : reason
  if (cars) emit('pick', cars)
}
function choose(branch: string, version: number) {
  const at = props.b ? side.value : 0
  const cars = pickCar(models, shown.value, at, branch, version)
  go(cars, `${who({ branch })} has no base version to compare.`)
  if (cars && props.b && !both.value) side.value = 1 - at
}
const names = () => [...new Set(shown.value.map(who))].join(' and ')
function paint(kind: Kind) {
  const same = !now.value.free && kind !== props.a.kind
  go(same ? undefined : pickPaint(models, shown.value, kind), `No ${kind} version of ${names()}.`)
}
function detail(d: string) {
  go(now.value.detailed ? pickDetail(models, shown.value, d) : undefined, 'Only one detail level here.')
}
</script>
<template>
  <div class="picker" role="group" aria-label="Choose the cars">
    <div v-if="b" class="sides">
      <component
        :is="both ? 'span' : 'button'"
        v-for="(m, i) in shown"
        :key="i"
        class="btn"
        :aria-pressed="both ? undefined : side === i"
        @click="side = i"
      >
        <b>{{ 'AB'[i] }}</b>
        <span
          >{{ branchOf(study, m)!.title }} V{{ m.version
          }}<small>{{ branchOf(study, m)!.short }} / {{ kindNames[m.kind!] }}</small></span
        >
      </component>
    </div>
    <div class="map" :style="{ '--v': versions }">
      <div v-for="r in branches" :key="r.id" class="choice" role="group" :aria-label="solo ? 'Version' : r.short">
        <span class="mono">{{ solo ? 'Version' : r.short }}</span>
        <template v-for="v in versions" :key="v">
          <button
            v-if="has(r.id, v)"
            class="btn"
            :aria-pressed="!!on(r.id, v)"
            :aria-label="`${who({ branch: r.id })} V${v}` + (b && on(r.id, v) ? ', car ' + on(r.id, v).split('').join(' and ') : '')"
            @click="choose(r.id, v)"
          >
            V{{ v }}<b v-if="b && on(r.id, v)">{{ on(r.id, v) }}</b>
          </button>
          <span v-else class="hole" :title="'No V' + v + ' yet'"></span>
        </template>
      </div>
    </div>
    <div class="shared">
      <div class="choice" role="group" aria-label="Paint">
        <span class="mono">Paint</span>
        <button
          v-for="k in kinds"
          :key="k"
          class="btn"
          :aria-pressed="now.paint === k"
          :aria-disabled="!now.free && a.kind !== k"
          @click="paint(k)"
        >
          {{ kindNames[k] }}
        </button>
        <button
          class="btn wide"
          :aria-pressed="both"
          :aria-disabled="!now.free"
          @click="go(pickBoth(models, shown), `No base version of ${names()}.`)"
        >
          Base vs livery
        </button>
      </div>
      <div v-if="details.length" class="choice" role="group" aria-label="Detail">
        <span class="mono">Detail</span>
        <button
          v-for="d in details"
          :key="d"
          class="btn"
          :aria-pressed="now.detail === d"
          :aria-disabled="!now.detailed"
          @click="detail(d)"
        >
          {{ d }}
        </button>
      </div>
      <p class="fine" aria-live="polite">{{ note }}</p>
    </div>
  </div>
</template>
