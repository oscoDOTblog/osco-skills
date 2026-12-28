<script setup lang="ts">
import { computed, ref, defineAsyncComponent } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ArrowRight, RotateCcw, Boxes, SunMoon, Columns2 } from '@lucide/vue'
import { studies, providers, label } from './studies'
const Studio = defineAsyncComponent(() => import('./Studio.vue'))
const router = useRouter(),
  route = useRoute()
const study = studies.find((s) => s.id === route.params.study)
const next = studies[(studies.indexOf(study!) + 1) % studies.length]
const models = study?.models ?? []
const find = (id: unknown) => models.find((m) => m.id === id || m.id === id + '-near')
const a = computed(() => find(route.params.a || study?.default)),
  b = computed(() => find(route.params.b))
const base = '/showcases/' + study?.id + '/'
const path = (x: string, y?: string) => base + (y ? 'compare/' + x + '/' + y : x)
const pair = study?.compare
const steers = computed(
  () => study?.vehicle && [a.value, b.value].some((m) => m && m.steer !== false),
)
const finish = ref(study?.finishes?.[0].id)
const wire = ref(false),
  dusk = ref(false),
  split = ref(false),
  turn = ref(0),
  angle = ref(0)
const viewer = ref<{ reset: () => void }>()
function select(side: number, event: Event) {
  const id = (event.target as HTMLSelectElement).value
  const x = a.value!.id,
    y = b.value?.id
  router.push(side ? path(x, id) : path(id, y))
}
function reset() {
  angle.value = turn.value = 0
  wire.value = dusk.value = false
  viewer.value?.reset()
}
</script>
<template>
  <section v-if="study && a && (!route.params.b || b)" class="study">
    <div class="spread">
      <div>
        <div class="eyebrow">{{ study.label }}</div>
        <h1>{{ study.title }}<em>.</em></h1>
      </div>
      <RouterLink class="btn" :to="'/workflows/' + study.workflow"
        >View workflow <ArrowRight
      /></RouterLink>
    </div>
    <div class="toolbar">
      <label v-for="(model, i) in b ? [a, b] : [a]" :key="i"
        >{{ i ? 'B' : 'A' }}
        <select :value="model.id" @change="select(i, $event)">
          <option v-for="m in models" :value="m.id" :key="m.id" :disabled="(i ? a : b)?.id === m.id">
            {{ label(m.id) }} — {{ m.title }}
          </option>
        </select>
      </label>
      <RouterLink
        v-if="pair"
        class="btn"
        :class="{ on: b }"
        :to="b ? path(a.id) : path(a.id, a.id === pair[0] ? pair[1] : pair[0])"
        ><Columns2 /> {{ b ? 'Single view' : 'Compare' }}</RouterLink
      >
      <button v-if="b" class="btn" :aria-pressed="split" @click="split = !split">
        {{ split ? 'Side by side' : 'Wipe' }}
      </button>
    </div>
    <div class="stage" :class="{ even: b && !split, night: dusk }">
      <Studio
        ref="viewer"
        :study="study.id"
        :finish="finish"
        :a="a.id"
        :b="b?.id"
        :angle="angle"
        :wire="wire"
        :dusk="dusk"
        :turn="turn"
        :split="split && !!b"
      />
      <div class="stamp">A / {{ label(a.id) }}</div>
      <div v-if="b" class="stamp second">B / {{ label(b.id) }}</div>
    </div>
    <div class="toolbar under">
      <select v-model.number="angle" aria-label="Camera angle">
        <option v-for="(s, i) in ['Front ¾', 'Side', 'Front', 'Rear ¾', 'Top']" :value="i" :key="s">
          {{ s }}
        </option>
      </select>
      <select v-if="study.finishes" v-model="finish" aria-label="Paint">
        <option v-for="f in study.finishes" :value="f.id" :key="f.id">{{ f.title }}</option>
      </select>
      <label v-if="steers">Steer <input v-model.number="turn" type="range" min="-30" max="30" /> {{ turn }}°</label>
      <button class="btn" :aria-pressed="wire" @click="wire = !wire"><Boxes /> Wireframe</button>
      <button class="btn" :aria-pressed="dusk" @click="dusk = !dusk"><SunMoon /> Dusk</button>
      <button class="btn" @click="reset"><RotateCcw /> Reset</button>
    </div>
    <div class="revisions">
      <article v-for="(m, i) in b ? [a, b] : [a]" :key="i">
        <span class="mono"
          >{{ i ? 'B' : 'A' }} / {{ label(m.id) }} / {{ providers[m.provider] }}</span
        >
        <h2>{{ m.title }}</h2>
        <p>{{ m.note }}</p>
        <div class="numbers">
          <span>{{ m.triangles.toLocaleString('en-US') }} triangles</span
          ><span>{{ (m.sourceBytes / 1e6).toFixed(2) }} MB source</span
          ><span>{{ Math.round(m.bytes / 1000) }} KB web</span>
        </div>
        <RouterLink class="textlink" :to="'/skills/' + m.skill">{{ m.skill }} <ArrowRight /></RouterLink>
      </article>
    </div>
    <h2>{{ study.kind === 'revisions' ? 'Revision history' : 'In this set' }}</h2>
    <RouterLink
      class="line"
      v-for="m in models"
      :key="m.id"
      :to="path(m.id)"
      :class="{ current: m.id === a.id }"
    >
      <span class="mono">{{ label(m.id) }}</span><strong>{{ m.title }}</strong
      ><span>{{ m.triangles.toLocaleString('en-US') }} tris</span><ArrowRight />
    </RouterLink>
    <p class="fine">{{ study.footnote }}</p>
    <RouterLink class="line" to="/showcases">Back to the timeline <ArrowRight /></RouterLink>
    <RouterLink class="line" :to="'/showcases/' + next.id"
      >Next study · {{ next.title }} <ArrowRight
    /></RouterLink>
  </section>
  <section v-else>
    <h1>Unknown model</h1>
    <RouterLink to="/showcases" class="btn">Open the timeline</RouterLink>
  </section>
</template>
