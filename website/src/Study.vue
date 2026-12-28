<script setup lang="ts">
import { computed, ref, defineAsyncComponent } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ArrowRight, RotateCcw, Boxes, SunMoon, Columns2 } from '@lucide/vue'
import { hasStudy } from './catalog.json'
import showcase from '../../showcases/evo-x/showcase.json'
const Studio = defineAsyncComponent(() => import('./Studio.vue'))
const router = useRouter(),
  route = useRoute()
const models = showcase.models
const find = (id: unknown) => models.find((m) => m.id === id || (id === 'v4' && m.id === 'v4-near'))
const a = computed(() => find(route.params.a || 'v4')),
  b = computed(() => find(route.params.b))
const base = '/showcases/evo-x/'
const path = (x: string, y?: string) => base + (y ? 'compare/' + x + '/' + y : x)
const label = (id: string) => id.replace('-', ' · ').toUpperCase()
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
  <section v-if="!hasStudy" class="study">
    <div class="eyebrow">Vehicle production / Sample sedan</div>
    <h1>Night Heron<em>.</em></h1>
    <p>
      Inspect the painted sedan from wrap-xr-liveries. Drag to orbit, scroll to zoom or switch to
      wireframe to follow the mesh.
    </p>
    <div class="toolbar">
      <button class="btn" :aria-pressed="wire" @click="wire = !wire"><Boxes /> Wireframe</button>
      <button class="btn" :aria-pressed="dusk" @click="dusk = !dusk"><SunMoon /> Dusk</button>
      <button class="btn" @click="reset"><RotateCcw /> Reset</button>
      <RouterLink class="btn" :to="'/workflows/' + showcase.workflow"
        >View workflow <ArrowRight
      /></RouterLink>
    </div>
    <div class="stage" :class="{ night: dusk }">
      <Studio ref="viewer" a="sample" :wire="wire" :dusk="dusk" />
    </div>
    <h2>Evo X development notes</h2>
    <p class="fine">
      These figures describe the separate Silver Evo X study. The model above is the public sample sedan.
    </p>
    <article class="step" v-for="m in models" :key="m.id">
      <span class="mono">{{ label(m.id) }} / {{ m.triangles.toLocaleString('en-US') }} triangles</span>
      <h2>{{ m.title }}</h2>
      <p>{{ m.note }}</p>
      <RouterLink class="textlink" :to="'/skills/' + m.skill">{{ m.skill }} <ArrowRight /></RouterLink>
    </article>
  </section>
  <section v-else-if="a && (!route.params.b || b)" class="study">
    <div class="spread">
      <div>
        <div class="eyebrow">Study 01 / Silver</div>
        <h1>{{ showcase.title }}<em>.</em></h1>
      </div>
      <RouterLink class="btn" :to="'/workflows/' + showcase.workflow"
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
        class="btn"
        :class="{ on: b }"
        :to="b ? path(a.id) : path(a.id === 'v3' ? 'v3' : a.id, a.id === 'v3' ? 'v4-near' : 'v3')"
        ><Columns2 /> {{ b ? 'Single view' : 'Compare' }}</RouterLink
      >
      <button v-if="b" class="btn" :aria-pressed="split" @click="split = !split">
        {{ split ? 'Side by side' : 'Wipe' }}
      </button>
    </div>
    <div class="stage" :class="{ even: b && !split, night: dusk }">
      <Studio
        ref="viewer"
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
      <label>Steer <input v-model.number="turn" type="range" min="-30" max="30" /> {{ turn }}°</label>
      <button class="btn" :aria-pressed="wire" @click="wire = !wire"><Boxes /> Wireframe</button>
      <button class="btn" :aria-pressed="dusk" @click="dusk = !dusk"><SunMoon /> Dusk</button>
      <button class="btn" @click="reset"><RotateCcw /> Reset</button>
    </div>
    <div class="revisions">
      <article v-for="(m, i) in b ? [a, b] : [a]" :key="i">
        <span class="mono">{{ i ? 'B' : 'A' }} / {{ label(m.id) }}</span>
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
    <h2>Revision history</h2>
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
    <p class="fine">
      Source sizes refer to the original Silver exports. The viewer uses Meshopt-compressed copies. V4
      near has 69% fewer triangles than V3. These figures describe geometry, not headset performance.
    </p>
  </section>
  <section v-else>
    <h1>Unknown revision</h1>
    <RouterLink :to="base + 'v4'" class="btn">Open V4</RouterLink>
  </section>
</template>
