<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, defineAsyncComponent } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ArrowDown, ArrowRight, RotateCcw, Boxes, SunMoon, Columns2 } from '@lucide/vue'
import { mountPanel, neutral } from './mechanics.mjs'
import Tree from './Tree.vue'
import References from './References.vue'
import { studies, cases, providers, label, branchOf, kinds, kindNames, peers, twin } from './studies'
import type { Kind, Model } from './studies'
const Studio = defineAsyncComponent(() => import('./Studio.vue'))
const router = useRouter(),
  route = useRoute()
const study = studies.find((s) => s.id === route.params.study)
const others = cases.filter((s) => s.id !== study?.id)
const models = study?.models ?? []
const find = (id: unknown) => models.find((m) => m.id === id || m.id === id + '-near')
const a = computed(() => find(route.params.a || study?.default)),
  b = computed(() => find(route.params.b))
const base = '/showcases/' + study?.id + '/'
const path = (x: string, y?: string) => base + (y ? 'compare/' + x + '/' + y : x)
const blendUrl = (file: string) =>
  'https://github.com/oscoDOTblog/osco-skills/raw/' +
  (import.meta.env.VITE_SOURCE_REF || 'main') + '/showcases/' + study?.id + '/source/' + file
// Prefer an explicit pair, then the same version on another branch, then the study default.
const other = computed(() => {
  const m = a.value!,
    pair = study?.compare
  return m.compareWith ?? peers(study!, m)[0]?.id ?? (pair && (m.id === pair[0] ? pair[1] : pair[0]))
})
const who = (m: Model) => branchOf(study!, m)?.short ?? providers[m.provider]
const tris = (m: Model) => m.triangles.toLocaleString('en-US') + ' triangles'
const groups = (study?.branches ?? []).map((branch) => ({
  title: branch.title + ' / ' + branch.short,
  models: models.filter((m) => m.branch === branch.id),
}))
const top = ref<HTMLElement>(),
  history = ref<HTMLElement>()
const smooth = () =>
  matchMedia('(prefers-reduced-motion: reduce)').matches ? ('auto' as const) : ('smooth' as const)
const show = (el?: HTMLElement) => el?.scrollIntoView({ behavior: smooth(), block: 'start' })
// Switching a finish or detail level in the timeline keeps the pressed button where it is,
// even when the notes above it get longer or shorter.
function hold(event: MouseEvent) {
  const el = event.currentTarget as HTMLElement,
    before = el.getBoundingClientRect().top
  const stop = router.afterEach(async () => {
    stop()
    await nextTick()
    window.scrollBy({ top: el.getBoundingClientRect().top - before, behavior: 'instant' })
  })
}
const steers = computed(
  () => study?.vehicle && [a.value, b.value].some((m) => m && m.steer !== false),
)
// Switches between the plain car and its livery. In a comparison both sides change where they can.
const paint = computed({
  get: () => a.value!.kind!,
  set: (kind: Kind) => {
    const other = (m: Model) => (m.kind === kind ? m : (twin(study!, m) ?? m)).id
    router.push(path(other(a.value!), b.value && other(b.value)))
  },
})
const paints = computed(
  () =>
    (!b.value || a.value?.kind === b.value.kind) &&
    [a.value, b.value].some((m) => m && twin(study!, m)),
)
const wire = ref(false),
  dusk = ref(false),
  split = ref(false),
  turn = ref(0),
  angle = ref(0)
const viewer = ref<{ reset: () => void }>()
const mechanical = computed(() => !!(a.value?.mechanical || b.value?.mechanical))
const parts = ref(neutral())
const panel = ref<HTMLDivElement>()
let controls: ReturnType<typeof mountPanel> | undefined
onMounted(() => {
  if (!panel.value) return
  const doors = models.some((m) => m.mechanical && m.doors === 4) ? 4 : 2
  controls = mountPanel(panel.value, (value) => (parts.value = value), {}, false, doors)
})
onBeforeUnmount(() => controls?.dispose())
const cockpit = computed(() =>
  find(b.value?.mechanical && !a.value?.mechanical ? b.value.cockpit : a.value?.cockpit ?? b.value?.cockpit),
)
const validation = computed(() =>
  study?.id === 'challenger' ? [a.value, b.value].find(m => m?.version === 6) : undefined,
)
async function checkVR() {
  const m = validation.value
  if (!m) return
  const { openQuestTest } = await import('./quest-test.mjs')
  const finish = m.variant?.split(' ')[0] ?? 'Amiya'
  await openQuestTest(
    finish,
    ['near', 'mid', 'far'].map(level => '/studies/challenger/v6-' + finish.toLowerCase() + '-' + level + '.glb'),
  )
}
async function drive() {
  const m = cockpit.value
  if (!m || !study) return
  const { openCockpit } = await import('./cockpit.mjs')
  const file = '/studies/' + study.id + '/' + m.file,
    { finish } = m
  await openCockpit(
    file + '.glb',
    m.variant ?? m.title,
    m.mechanical ? parts.value : undefined,
    m.version,
    {
      title: branchOf(study, m)?.title ?? study.title,
      dress: finish
        ? async (car) => (await import('./skin')).dress(car, file, finish, m.relief)
        : undefined,
    },
  )
}
function select(side: number, event: Event) {
  const id = (event.target as HTMLSelectElement).value
  const x = a.value!.id,
    y = b.value?.id
  router.push(side ? path(x, id) : path(id, y))
}
function reset() {
  angle.value = turn.value = 0
  wire.value = dusk.value = false
  controls?.reset()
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
      <div class="jump">
        <button v-if="study.branches" class="btn" @click="show(history)">
          Version timeline <ArrowDown />
        </button>
        <RouterLink class="btn" :to="'/workflows/' + study.workflow"
          >View workflow <ArrowRight
        /></RouterLink>
      </div>
    </div>
    <div ref="top" class="toolbar">
      <label v-for="(model, i) in b ? [a, b] : [a]" :key="i"
        >{{ i ? 'B' : 'A' }}
        <select :value="model.id" @change="select(i, $event)">
          <template v-if="study.branches">
            <optgroup v-for="g in groups" :key="g.title" :label="g.title">
              <option v-for="m in g.models" :value="m.id" :key="m.id" :disabled="(i ? a : b)?.id === m.id">
                {{ label(m) }} — {{ m.title }}
              </option>
            </optgroup>
          </template>
          <template v-else>
            <option v-for="m in models" :value="m.id" :key="m.id" :disabled="(i ? a : b)?.id === m.id">
              {{ label(m) }} — {{ m.title }}
            </option>
          </template>
        </select>
      </label>
      <RouterLink
        v-if="b || other"
        class="btn"
        :class="{ on: b }"
        :to="b ? path(a.id) : path(a.id, other)"
        ><Columns2 /> {{ b ? 'Single view' : 'Compare' }}</RouterLink
      >
      <button v-if="cockpit" class="btn primary" @click="drive">Try V{{ cockpit.version }} cockpit</button>
      <button v-if="validation" class="btn" @click="checkVR">V6 headset test</button>
      <button v-if="b" class="btn" :aria-pressed="split" @click="split = !split">
        {{ split ? 'Side by side' : 'Wipe' }}
      </button>
    </div>
    <div class="stage" :class="{ even: b && !split, night: dusk }">
      <Studio
        ref="viewer"
        :study="study.id"
        :a="a.id"
        :b="b?.id"
        :angle="angle"
        :wire="wire"
        :parts="mechanical ? parts : undefined"
        :dusk="dusk"
        :turn="turn"
        :split="split && !!b"
      />
      <div class="stamp">
        {{ label(a) }} / {{ who(a) }}<b>{{ tris(a) }}</b>
      </div>
      <div v-if="b" class="stamp second">
        {{ label(b) }} / {{ who(b) }}<b>{{ tris(b) }}</b>
      </div>
    </div>
    <div class="toolbar under">
      <select v-model.number="angle" aria-label="Camera angle">
        <option v-for="(s, i) in ['Front ¾', 'Side', 'Front', 'Rear ¾', 'Top']" :value="i" :key="s">
          {{ s }}
        </option>
      </select>
      <select v-if="paints" v-model="paint" aria-label="Paint">
        <option v-for="k in kinds" :value="k" :key="k">{{ kindNames[k] }}</option>
      </select>
      <label v-if="steers" class="steer"
        >Steer <input v-model.number="turn" type="range" min="-30" max="30" />
        <output>{{ turn }}°</output></label
      >
      <button class="btn" :aria-pressed="wire" @click="wire = !wire"><Boxes /> Wireframe</button>
      <button class="btn" :aria-pressed="dusk" @click="dusk = !dusk"><SunMoon /> Dusk</button>
      <button class="btn" @click="reset"><RotateCcw /> Reset</button>
    </div>
    <div v-if="models.some(m => m.mechanical)" v-show="mechanical" ref="panel" class="mechanics"></div>
    <div class="revisions">
      <article v-for="(m, i) in b ? [a, b] : [a]" :key="i">
        <span class="mono"
          >{{ i ? 'B' : 'A' }} / {{ branchOf(study, m)?.title ?? study.title }} {{ label(m) }} /
          {{ branchOf(study, m)?.model ?? providers[m.provider] }}</span
        >
        <h2>{{ m.title }}</h2>
        <p>{{ m.note }}</p>
        <div class="numbers">
          <span>{{ m.triangles.toLocaleString('en-US') }} triangles</span
          ><span>{{ (m.sourceBytes / 1e6).toFixed(2) }} MB source</span
          ><span>{{ Math.round(m.bytes / 1000) }} KB web</span>
          <template v-if="m.audit">
            <span title="Three.js r180, single vehicle with lights on">{{ m.audit.calls }} draw calls</span>
            <span title="Estimated RGBA8 atlas memory including mipmaps"
              >{{ (m.audit.textureBytes / 1048576).toFixed(2) }} MiB textures</span
            >
          </template>
        </div>
        <div v-if="m.blend" class="model-files">
          <a class="btn" :href="'/studies/' + study.id + '/' + m.file + '.glb'" download>
            <ArrowDown /> Download GLB{{ m.finish ? ' (unpainted)' : '' }}
          </a>
          <a class="btn" :href="blendUrl(m.blend)"><ArrowDown /> Blender master</a>
        </div>
        <RouterLink class="textlink" :to="'/skills/' + m.skill">{{ m.skill }} <ArrowRight /></RouterLink>
      </article>
    </div>
    <template v-if="study.branches">
      <h2 ref="history">Version timeline</h2>
      <References v-if="study.references" :study="study" />
      <Tree :study="study" :shown="b ? [a.id, b.id] : [a.id]" @open="show(top)" @swap="hold" />
    </template>
    <template v-else>
      <h2>In this set</h2>
      <RouterLink
        class="line"
        v-for="m in models"
        :key="m.id"
        :to="path(m.id)"
        :class="{ current: m.id === a.id }"
      >
        <span class="mono">{{ label(m) }}</span><strong>{{ m.title }}</strong
        ><span>{{ m.triangles.toLocaleString('en-US') }} tris</span><ArrowRight />
      </RouterLink>
    </template>
    <p class="fine">{{ study.footnote }}</p>
    <RouterLink class="line" to="/showcases">All showcases <ArrowRight /></RouterLink>
    <RouterLink v-for="s in others" :key="s.id" class="line" :to="'/showcases/' + s.id"
      >{{ s.title }} <ArrowRight
    /></RouterLink>
  </section>
  <section v-else>
    <h1>Unknown model</h1>
    <RouterLink to="/showcases" class="btn">See the showcases</RouterLink>
  </section>
</template>
