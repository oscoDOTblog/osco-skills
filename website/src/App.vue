<script setup lang="ts">
import { ref, computed, watch, defineAsyncComponent } from 'vue'
import { useRoute } from 'vue-router'
import {
  Sun,
  Moon,
  ArrowUpRight,
  ArrowRight,
  ArrowLeft,
  Search,
  Copy,
  Check,
  Orbit,
  CarFront,
  Box,
  Languages,
  Glasses,
} from '@lucide/vue'
import catalog from './catalog.json'
import Study from './Study.vue'
import Prose from './Prose.vue'
import Cases from './Cases.vue'
import { studies, branchOf } from './studies'
const Studio = defineAsyncComponent(() => import('./Studio.vue'))
const isDev = import.meta.env.DEV
const Stories = isDev ? defineAsyncComponent(() => import('./Stories.vue')) : null
const route = useRoute()
const repo = 'https://github.com/oscoDOTblog/osco-skills'
const refName = import.meta.env.VITE_SOURCE_REF || 'main'
const source = (file: string) => repo + '/blob/' + refName + '/' + file
const showcase = '/showcases/evo-x/'
const light = ref(document.documentElement.dataset.theme === 'light')
function toggle() {
  const value = (light.value = !light.value) ? 'light' : 'dark'
  document.documentElement.dataset.theme = value
  try {
    localStorage.setItem('osco-theme', value)
  } catch {}
}
const { skills, workflows } = catalog
const icons: Record<string, typeof Box> = {
  'xr-vehicle-production': CarFront,
  'concept-to-xr-asset': Box,
  'avmt-vocabulary-production': Languages,
  'quest-store-release': Glasses,
}
const groups: Record<string, string> = {
  'xr-art': 'XR art',
  'design-systems': 'Design systems',
  gameplay: 'Gameplay',
  'performance-hosting': 'Performance & hosting',
  'store-release': 'Store release',
  video: 'Video',
  'ai-workflows': 'AI workflows',
}
const rev = ref(4),
  query = ref(''),
  filter = ref(''),
  copied = ref('')
const selection = computed(() => (rev.value === 4 ? 'v4-near' : 'v' + rev.value))
const filtered = computed(() =>
  skills
    .filter(
      (s) =>
        (!filter.value || filter.value === s.group) &&
        [s.name, s.title, s.description, s.summary, groups[s.group]]
          .join(' ')
          .toLowerCase()
          .includes(query.value.trim().toLowerCase()),
    )
    .sort((a, b) => Number(b.name === query.value.trim()) - Number(a.name === query.value.trim())),
)
const ordered = [...workflows].sort(
  (a, b) => Number(b.id === 'xr-vehicle-production') - Number(a.id === 'xr-vehicle-production'),
)
const skill = computed(() =>
  route.name === 'skill' ? skills.find((s) => s.name === route.params.id) : undefined,
)
const flow = computed(() =>
  route.name === 'workflow' ? workflows.find((w) => w.id === route.params.id) : undefined,
)
const study = computed(() => studies.find((s) => s.id === route.params.study))
// The newest model made with this skill.
const result = computed(() => {
  for (const s of studies) {
    const m = s.models.filter((m) => m.skill === skill.value?.name).at(-1)
    if (m) return { to: '/showcases/' + s.id + '/' + m.id, title: branchOf(s, m)?.title ?? s.title }
  }
})
const related = computed(() =>
  workflows.filter((w) => w.steps.some((step) => step.skills.includes(skill.value?.name ?? ''))),
)
const install = computed(() =>
  skill.value ? [skill.value.name] : [...new Set(flow.value?.steps.flatMap((s) => s.skills))],
)
const command = computed(
  () => 'npx skills add oscoDOTblog/osco-skills --skill ' + install.value.join(' '),
)
async function copy() {
  try {
    await navigator.clipboard.writeText(command.value)
    copied.value = 'Copied'
  } catch {
    const range = document.createRange()
    range.selectNodeContents(document.querySelector('code')!)
    window.getSelection()?.removeAllRanges()
    window.getSelection()?.addRange(range)
    copied.value = 'Selected • copy manually'
  }
  setTimeout(() => (copied.value = ''), 2200)
}
watch(
  () => route.fullPath,
  () => {
    copied.value = ''
    const name =
      skill.value?.title ||
      flow.value?.title ||
      (
        {
          skills: 'Skills',
          workflows: 'Workflows',
          showcases: 'Showcase',
          study: study.value?.title,
          compare: study.value && 'Compare ' + study.value.title,
          ...(isDev
            ? {
                stories: 'Local Stories',
                series: String(route.params.series || 'Local Stories'),
                episode: String(route.params.episode || 'Episode'),
              }
            : {}),
        } as Record<string, string | undefined>
      )[String(route.name)]
    document.title = name ? name + ' · OSCO Skills' : 'OSCO Skills'
  },
  { immediate: true },
)
</script>
<template>
  <header>
    <div class="wrap mast">
      <RouterLink class="logo" to="/" aria-label="OSCO Skills home">
        <svg viewBox="0 0 36 38" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true">
          <path
            d="M18 2 33 10.5V27.5L18 36 3 27.5V10.5ZM3 10.5 18 19 33 10.5M18 19V36M10.5 6.25 25.5 14.75V23.25L18 27.5 10.5 23.25V14.75L25.5 6.25"
          />
        </svg>
        OSCO <span>Skills</span>
      </RouterLink>
      <nav>
        <RouterLink to="/" :class="{ active: route.name === 'home' }">Overview</RouterLink>
        <RouterLink to="/skills" :class="{ active: route.path.startsWith('/skills') }"
          >Skills</RouterLink
        >
        <RouterLink to="/workflows" :class="{ active: route.path.startsWith('/workflows') }"
          >Workflows</RouterLink
        >
        <RouterLink to="/showcases" :class="{ active: route.path.startsWith('/showcases') }"
          >Showcase</RouterLink
        >
        <RouterLink
          v-if="isDev"
          to="/stories"
          :class="{ active: route.path.startsWith('/stories') }"
          >Stories</RouterLink
        >
      </nav>
      <div class="utils">
        <button :aria-label="light ? 'Use dark theme' : 'Use light theme'" @click="toggle">
          <Moon v-if="light" /><Sun v-else />
        </button>
        <a :href="repo">GitHub <ArrowUpRight /></a>
      </div>
    </div>
  </header>
  <main class="wrap">
    <section v-if="route.name === 'home'" class="hero">
      <div class="intro">
        <div class="eyebrow">XR development toolkit</div>
        <h1>OSCO Skills<em>.</em></h1>
        <p>Build XR projects with reusable skills for Blender, Three.js and Meta Quest.</p>
        <div class="actions">
          <RouterLink class="btn primary" to="/skills"
            >Browse {{ skills.length }} skills <ArrowRight
          /></RouterLink>
          <RouterLink class="btn" to="/workflows">View workflows</RouterLink>
        </div>
      </div>
      <div class="exhibit">
        <div class="art">
          <div class="ring"></div>
          <Studio :a="selection" hero />
          <span class="hint"><Orbit /> Drag to orbit</span>
        </div>
        <div class="artfoot">
          <RouterLink :to="showcase + selection">Evo X <ArrowUpRight /></RouterLink>
          <div class="pills">
            <button v-for="i in 4" :key="i" @click="rev = i" :aria-pressed="rev === i">V{{ i }}</button>
          </div>
        </div>
      </div>
    </section>
    <section
      v-if="route.name === 'workflows' || route.name === 'home'"
      :class="{ strip: route.name === 'home' }"
    >
      <div v-if="route.name === 'home'" class="spread">
        <h2>Production workflows</h2>
        <RouterLink class="textlink" to="/workflows">View all <ArrowRight /></RouterLink>
      </div>
      <template v-else
        ><div class="eyebrow">Production guides</div>
        <h1>Workflows<em>.</em></h1>
        <p>Follow a project from its first reference to its final checks.</p></template
      >
      <div class="grid workflows">
        <RouterLink v-for="(w, i) in ordered" :key="w.id" class="card" :to="'/workflows/' + w.id">
          <div class="spread"><component :is="icons[w.id] || Box" class="ico" /><ArrowUpRight /></div>
          <h3>{{ w.title }}</h3>
          <p>{{ w.intro }}</p>
          <div class="mono">0{{ i + 1 }} <b>/</b> {{ w.steps.length }} steps</div>
        </RouterLink>
      </div>
    </section>
    <section v-else-if="route.name === 'skills'">
      <div class="eyebrow">Install by name</div>
      <h1>Skills<em>.</em></h1>
      <div class="search">
        <Search /><input
          aria-label="Search skills"
          placeholder="Search by skill, tool or task"
          type="search"
          v-model="query"
        /><span>{{ filtered.length }} / {{ skills.length }}</span>
      </div>
      <div class="filters">
        <button :aria-pressed="!filter" @click="filter = ''">All</button>
        <button
          v-for="(label, id) in groups"
          :key="id"
          @click="filter = String(id)"
          :aria-pressed="filter === id"
        >
          {{ label }}
        </button>
      </div>
      <div class="grid skills">
        <RouterLink v-for="s in filtered" :key="s.name" :to="'/skills/' + s.name" class="card">
          <div class="spread">
            <span class="mono">{{ groups[s.group] }} {{ s.draft ? ' / Draft' : '' }}</span
            ><ArrowUpRight />
          </div>
          <h3>{{ s.title }}</h3>
          <p>{{ s.summary }}</p>
        </RouterLink>
      </div>
      <template v-if="!filtered.length"
        ><p>No matching skills.</p>
        <button class="btn" @click="query = filter = ''">Clear filters</button></template
      >
    </section>
    <section class="detail" v-else-if="skill || flow">
      <RouterLink :to="skill ? '/skills' : '/workflows'" class="textlink"
        ><ArrowLeft /> {{ skill ? 'Skills' : 'Workflows' }}</RouterLink
      >
      <h1>{{ skill?.title || flow?.title }}<em>.</em></h1>
      <p v-if="skill">{{ skill.description }}</p>
      <Prose v-else :text="flow!.intro" />
      <div v-if="flow?.id === 'xr-vehicle-production'" class="feature">
        <RouterLink class="btn primary" :to="showcase + 'compare/v3/v4-near'"
          >Compare V3 and V4 <ArrowRight
        /></RouterLink>
      </div>
      <div v-if="result" class="feature">
        <RouterLink class="btn primary" :to="result.to"
          >See {{ result.title }} <ArrowRight
        /></RouterLink>
      </div>
      <h2>Install {{ install.length > 1 ? install.length + ' skills' : 'skill' }}</h2>
      <div class="command">
        <code>{{ command }}</code><button class="btn" @click="copy">
          <Check v-if="copied" /><Copy v-else />{{ copied || 'Copy' }}
        </button>
      </div>
      <a class="textlink" :href="source((skill || flow)!.path)"
        >Read {{ skill ? 'SKILL.md' : 'WORKFLOW.md' }} on GitHub <ArrowUpRight
      /></a>
      <template v-if="flow">
        <article v-for="(s, i) in flow.steps" class="step" :key="s.title">
          <div class="mono">Step 0{{ i + 1 }}</div>
          <h2>{{ s.title }}</h2>
          <Prose :text="s.body" />
          <div class="step-check">
            <strong>Check</strong>
            <ul v-if="Array.isArray(s.acceptance)">
              <li v-for="rule in s.acceptance" :key="rule">{{ rule }}</li>
            </ul>
            <template v-else>&nbsp;{{ s.acceptance }}</template>
          </div>
          <div class="tags">
            <RouterLink v-for="id in s.skills" :key="id" :to="'/skills/' + id">{{ id }}</RouterLink>
          </div>
        </article>
      </template>
      <template v-else-if="related.length"
        ><h2>Used in</h2>
        <RouterLink class="line" v-for="w in related" :key="w.id" :to="'/workflows/' + w.id"
          >{{ w.title }} <ArrowRight
        /></RouterLink>
      </template>
    </section>
    <section v-else-if="route.name === 'showcases'">
      <div class="eyebrow">By use case</div>
      <h1>Showcase<em>.</em></h1>
      <p>See how different AI models handled the same project, version by version.</p>
      <Cases />
    </section>
    <Study v-else-if="route.name === 'study' || route.name === 'compare'" :key="String(route.params.study)" />
    <component
      :is="Stories"
      v-else-if="isDev && Stories && (route.name === 'stories' || route.name === 'series' || route.name === 'episode')"
    />
    <section v-else>
      <h1>Page not found</h1>
      <RouterLink class="btn" to="/">Back to overview</RouterLink>
    </section>
    <section v-if="route.name === 'home'" class="strip">
      <div class="spread">
        <h2>Showcase</h2>
        <RouterLink class="textlink" to="/showcases">View all <ArrowRight /></RouterLink>
      </div>
      <Cases />
    </section>
  </main>
  <footer class="wrap">
    <span class="mono">OSCO / XR</span><a :href="repo">Source on GitHub <ArrowUpRight /></a>
  </footer>
</template>
