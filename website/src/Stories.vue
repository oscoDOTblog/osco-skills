<script setup lang="ts">
import { ref, computed, watch, onMounted, onUnmounted } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import {
  ArrowLeft,
  ArrowUpRight,
  Check,
  Clock,
  FileText,
  Film,
  Image as ImageIcon,
  Layers,
  Play,
  RefreshCw,
  Send,
  User,
  Users,
  Volume2,
  X,
} from '@lucide/vue'
import UploadPanel from './UploadPanel.vue'

interface MediaFile {
  name: string
  path: string
  size: number
  mtimeMs: number
  url: string
}

interface ShotClip extends MediaFile {
  n: number
  kind: 'full' | 'draft'
}

interface StepCheck {
  id: string
  label: string
  done: boolean
}

interface SheetInfo {
  id: string
  kind: 'host' | 'skater' | 'other'
  name: string
  era: string
  stance?: string
  description: string
  sources?: { title: string; url: string }[]
  approved: boolean
  image: MediaFile | null
}

interface PartInfo {
  batchId: string
  index: number
  total: number
}

interface PartSibling {
  id: string
  number: number | null
  title: string
  format: string
  stage: string
  partIndex: number
  hasDraft: boolean
  hasFinal: boolean
}

interface MultiPartSet {
  batchId: string
  total: number
  finalCount: number
  draftCount: number
  totalDurationSeconds: number
  episodeIds: string[]
}

interface EpisodeSummary {
  id: string
  number: number | null
  date: string | null
  slug: string
  title: string
  format: string
  status: string
  stage: string
  style: string
  batchId: string
  part: PartInfo | null
  scriptApproved: boolean
  realPeople: string[]
  skaters: string[]
  shotsCount: number
  drawnCount: number
  claimsCount: number
  sourcesCount: number
  durationSeconds: number
  timingMeasured: boolean
  renderSeconds: number
  updatedAt: number
  checks: StepCheck[]
  completedSteps: number
  upload: { status: string; scheduledFor: string | null; sentAt: string } | null
  media: {
    finalVideo: MediaFile | null
    draftVideo: MediaFile | null
    voiceAudio: MediaFile | null
    contactSheets: MediaFile[]
    shotClipsCount: number
    shotClips?: ShotClip[]
  }
}

interface DetailedShot {
  n: number
  route: string
  status: string
  madeBy: string
  narration: string
  camera: string
  action: string
  setting: string
  sound: string
  claims: string[]
  start: number | null
  end: number | null
  clipFull: ShotClip | null
  clipDraft: ShotClip | null
}

interface DetailedClaim {
  id: string
  text: string
  status: string
  note: string
  sources: { title: string; url: string }[]
}

interface RenderLogRow {
  when: string
  renderer: string
  style: string
  shots: string
  scale: number | null
  renderSeconds: number
}

interface EpisodeDetail extends EpisodeSummary {
  hookPattern: string
  claims: DetailedClaim[]
  shots: DetailedShot[]
  renderLog: RenderLogRow[]
}

interface SeriesSummary {
  id: string
  name: string
  style: string
  look: string
  palette: string
  approved: boolean
  host: { name: string; description: string } | null
  voice: string
  voiceModel: { name: string; speed: number; pause: number; shot_pause: number } | null
  sheets: SheetInfo[]
  multiPartSets: MultiPartSet[]
  episodes: EpisodeSummary[]
  updatedAt: number
}

interface StoriesIndex {
  storiesDir: string
  generatedAt: number
  series: SeriesSummary[]
}

const route = useRoute()
const router = useRouter()

const loading = ref(true)
const error = ref('')
const index = ref<StoriesIndex | null>(null)
const detail = ref<{
  series: Pick<SeriesSummary, 'id' | 'name' | 'style' | 'approved' | 'host' | 'sheets'> | null
  parts: PartSibling[]
  episode: EpisodeDetail
} | null>(null)
const lastSync = ref(Date.now())
const nowTick = ref(Date.now())
const filterMode = ref<'all' | 'video' | 'draft' | 'final' | 'progress' | 'unsent' | 'multipart'>('all')
const groupParts = ref(true)
const detailTab = ref<'shots' | 'claims' | 'renders' | 'upload'>('shots')
const previewMode = ref<'final' | 'draft' | 'voice' | 'sheet' | 'shot'>('final')
const activeSheetIndex = ref(0)
const activeShotClip = ref<ShotClip | null>(null)
const videoEl = ref<HTMLVideoElement | null>(null)
const lightbox = ref<{ url: string; title: string; subtitle?: string } | null>(null)

const seriesParam = computed(() => (typeof route.params.series === 'string' ? route.params.series : ''))
const episodeParam = computed(() => (typeof route.params.episode === 'string' ? route.params.episode : ''))

const activeSeries = computed(() => {
  const list = index.value?.series ?? []
  if (!list.length) return null
  if (seriesParam.value) return list.find((s) => s.id === seriesParam.value) ?? list[0]
  return list[0]
})

const isUnsent = (e: EpisodeSummary) =>
  Boolean(e.media.finalVideo) &&
  e.status !== 'published' &&
  (!e.upload || ['failed', 'cancelled', 'deleted'].includes(e.upload.status))

function uploadLabel(upload: NonNullable<EpisodeSummary['upload']>) {
  if (upload.status !== 'scheduled' || !upload.scheduledFor) return 'Upload: ' + upload.status
  const time = new Date(upload.scheduledFor)
  return (
    'Scheduled ' +
    time.toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })
  )
}

const filteredEpisodes = computed(() => {
  const eps = activeSeries.value?.episodes ?? []
  return eps.filter((e) => {
    if (filterMode.value === 'video') return Boolean(e.media.finalVideo || e.media.draftVideo)
    if (filterMode.value === 'draft') return Boolean(e.media.draftVideo)
    if (filterMode.value === 'final') return Boolean(e.media.finalVideo)
    if (filterMode.value === 'progress') return !e.media.finalVideo
    if (filterMode.value === 'unsent') return isUnsent(e)
    if (filterMode.value === 'multipart') return Boolean(e.part)
    return true
  })
})

type EpisodeListBlock =
  | { kind: 'single'; key: string; episode: EpisodeSummary }
  | { kind: 'arc'; key: string; batchId: string; set: MultiPartSet | null; episodes: EpisodeSummary[] }

const episodeBlocks = computed<EpisodeListBlock[]>(() => {
  const eps = filteredEpisodes.value
  if (!groupParts.value) {
    return eps.map((episode) => ({ kind: 'single', key: episode.id, episode }))
  }
  const sets = new Map((activeSeries.value?.multiPartSets ?? []).map((s) => [s.batchId, s]))
  const seenBatch = new Set<string>()
  const blocks: EpisodeListBlock[] = []
  for (const ep of eps) {
    if (ep.part) {
      if (seenBatch.has(ep.part.batchId)) continue
      seenBatch.add(ep.part.batchId)
      const group = eps.filter((other) => other.part?.batchId === ep.part!.batchId)
      blocks.push({
        kind: 'arc',
        key: 'arc:' + ep.part.batchId,
        batchId: ep.part.batchId,
        set: sets.get(ep.part.batchId) ?? null,
        episodes: group,
      })
    } else {
      blocks.push({ kind: 'single', key: ep.id, episode: ep })
    }
  }
  return blocks
})

const activeEpisode = computed(() => detail.value?.episode ?? null)
const activeParts = computed(() => detail.value?.parts ?? [])

const episodeSheets = computed(() => {
  const sheets = detail.value?.series?.sheets ?? activeSeries.value?.sheets ?? []
  const ep = activeEpisode.value
  if (!ep) return sheets
  if (ep.skaters.length) {
    return sheets.filter((s) => ep.skaters.includes(s.id))
  }
  return sheets.filter((s) => s.kind === 'host')
})

const activeContactSheet = computed(() => {
  const list = activeEpisode.value?.media.contactSheets ?? []
  return list[activeSheetIndex.value] ?? list[0] ?? null
})

function pickDefaultPreview(ep: EpisodeDetail) {
  if (previewMode.value === 'final' && ep.media.finalVideo) return
  if (previewMode.value === 'draft' && ep.media.draftVideo) return
  if (previewMode.value === 'voice' && ep.media.voiceAudio) return
  if (previewMode.value === 'sheet' && ep.media.contactSheets.length) return
  if (previewMode.value === 'shot' && activeShotClip.value) return

  if (ep.media.finalVideo) previewMode.value = 'final'
  else if (ep.media.draftVideo) previewMode.value = 'draft'
  else if (ep.media.contactSheets.length) previewMode.value = 'sheet'
  else if (ep.media.voiceAudio) previewMode.value = 'voice'
  else previewMode.value = 'draft'
}

interface SetCoverage {
  setId: string
  name: string
  done: number
  total: number
  accounts: { platform: string; username: string; text: string }[]
}
const coverage = ref<Record<string, SetCoverage[]>>({})

/** How much of each account set has the video. The list works without it, for example before Immria is connected. */
async function fetchCoverage() {
  const id = activeSeries.value?.id
  if (!id || episodeParam.value) return
  try {
    const res = await fetch('/__uploads/' + encodeURIComponent(id), { cache: 'no-store' })
    const data = res.ok ? await res.json() : { episodes: {} }
    if (id === activeSeries.value?.id) coverage.value = data.episodes
  } catch {
    coverage.value = {}
  }
}

async function fetchIndex() {
  try {
    const res = await fetch('/__stories/api', { cache: 'no-store' })
    if (!res.ok) throw new Error(`HTTP ${res.status}`)
    index.value = (await res.json()) as StoriesIndex
    lastSync.value = Date.now()
    error.value = ''
  } catch (err) {
    error.value = err instanceof Error ? err.message : 'Could not load stories'
  } finally {
    loading.value = false
  }
}

async function fetchEpisode(seriesId: string, epId: string, resetPreview = false) {
  if (!seriesId || !epId) {
    detail.value = null
    return
  }
  try {
    const res = await fetch(
      `/__stories/api/${encodeURIComponent(seriesId)}/${encodeURIComponent(epId)}`,
      { cache: 'no-store' },
    )
    if (!res.ok) throw new Error(`Episode not found (HTTP ${res.status})`)
    const data = await res.json()
    detail.value = data
    if (resetPreview) {
      activeSheetIndex.value = 0
      activeShotClip.value = null
      previewMode.value = 'final'
    }
    pickDefaultPreview(data.episode)
    lastSync.value = Date.now()
    error.value = ''
  } catch (err) {
    error.value = err instanceof Error ? err.message : 'Could not load episode'
  }
}

async function refreshAll() {
  await fetchIndex()
  if (seriesParam.value && episodeParam.value) {
    await fetchEpisode(seriesParam.value, episodeParam.value, false)
  }
}

function selectSeries(id: string) {
  router.push('/stories/' + encodeURIComponent(id))
}

function openEpisode(seriesId: string, epId: string) {
  router.push(`/stories/${encodeURIComponent(seriesId)}/${encodeURIComponent(epId)}`)
}

function playShotClip(clip: ShotClip) {
  activeShotClip.value = clip
  previewMode.value = 'shot'
}

function seekTo(seconds: number | null) {
  if (seconds === null) return
  if (previewMode.value !== 'final' && previewMode.value !== 'draft') {
    const ep = activeEpisode.value
    if (ep?.media.finalVideo) previewMode.value = 'final'
    else if (ep?.media.draftVideo) previewMode.value = 'draft'
  }
  requestAnimationFrame(() => {
    if (!videoEl.value) return
    videoEl.value.currentTime = seconds
    videoEl.value.play().catch(() => {})
  })
}

function formatNum(n: number | null) {
  return n === null ? '---' : String(n).padStart(3, '0')
}

function formatBytes(bytes: number) {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

function formatAgo(ms: number) {
  if (!ms) return '—'
  const diff = Math.max(0, Math.round((nowTick.value - ms) / 1000))
  if (diff < 10) return 'just now'
  if (diff < 60) return `${diff}s ago`
  if (diff < 3600) return `${Math.floor(diff / 60)}m ago`
  if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`
  return new Date(ms).toLocaleDateString()
}

function isRecent(ms: number) {
  return Boolean(ms && nowTick.value - ms < 120_000)
}

function onKey(e: KeyboardEvent) {
  if (e.key === 'Escape') lightbox.value = null
}

watch([() => activeSeries.value?.id, episodeParam, () => index.value?.generatedAt], fetchCoverage)

let clockTimer: ReturnType<typeof setInterval> | null = null

watch(
  [seriesParam, episodeParam],
  ([s, e]) => {
    if (s && e) fetchEpisode(s, e, true)
    else detail.value = null
  },
  { immediate: true },
)

onMounted(() => {
  fetchIndex()
  window.addEventListener('keydown', onKey)
  clockTimer = setInterval(() => {
    nowTick.value = Date.now()
  }, 5000)
  if (import.meta.hot) {
    import.meta.hot.on('osco:stories-changed', () => {
      refreshAll()
    })
  }
})

onUnmounted(() => {
  window.removeEventListener('keydown', onKey)
  if (clockTimer) clearInterval(clockTimer)
})
</script>

<template>
  <section class="stories-page">
    <div class="spread stories-top">
      <div>
        <div class="eyebrow">Local workspace · dev only (not published)</div>
        <h1 v-if="!episodeParam">Stories<em>.</em></h1>
        <template v-else>
          <RouterLink
            class="textlink"
            :to="seriesParam ? '/stories/' + encodeURIComponent(seriesParam) : '/stories'"
          >
            <ArrowLeft /> {{ detail?.series?.name || seriesParam }}
          </RouterLink>
          <h1 class="ep-h1">{{ activeEpisode?.title || episodeParam }}<em>.</em></h1>
        </template>
      </div>
      <div class="stories-sync">
        <span class="live-pill"><span class="live-dot"></span> Live · {{ formatAgo(lastSync) }}</span>
        <button class="btn" @click="refreshAll"><RefreshCw /> Refresh</button>
      </div>
    </div>

    <div v-if="error" class="stories-banner error">{{ error }}</div>
    <div v-else-if="loading && !index" class="stories-banner">Scanning local stories…</div>

    <!-- SERIES OVERVIEW -->
    <template v-else-if="!episodeParam">
      <div v-if="!index?.series.length" class="stories-empty card">
        <h3>No local stories yet</h3>
        <p>Start a series in this clone and it will appear here automatically:</p>
        <div class="command"><code>./shorts init my-series --style zine-newsprint</code></div>
      </div>

      <template v-else-if="activeSeries">
        <div v-if="index.series.length > 1" class="filters series-tabs">
          <button
            v-for="s in index.series"
            :key="s.id"
            :aria-pressed="s.id === activeSeries.id"
            @click="selectSeries(s.id)"
          >
            {{ s.name }} <span class="mono">({{ s.episodes.length }})</span>
          </button>
        </div>

        <div class="series-card">
          <div class="spread series-head">
            <div>
              <div class="mono">
                {{ activeSeries.id }} <b>/</b> {{ activeSeries.style }}
                <template v-if="activeSeries.voiceModel">
                  <b>/</b> voice {{ activeSeries.voiceModel.name }} ({{ activeSeries.voiceModel.speed }}x)
                </template>
              </div>
              <h2>{{ activeSeries.name }}</h2>
              <p v-if="activeSeries.look" class="series-look">{{ activeSeries.look }}</p>
            </div>
            <div class="badges">
              <span class="badge" :class="activeSeries.approved ? 'ok' : 'warn'">
                {{ activeSeries.approved ? 'Look approved' : 'Look unapproved' }}
              </span>
              <span class="badge">
                {{ activeSeries.episodes.length }}
                {{ activeSeries.episodes.length === 1 ? 'episode' : 'episodes' }}
              </span>
              <span v-if="activeSeries.multiPartSets.length" class="badge amber">
                <Layers />
                {{ activeSeries.multiPartSets.length }}
                {{ activeSeries.multiPartSets.length === 1 ? 'multi-part story' : 'multi-part stories' }}
              </span>
            </div>
          </div>

          <div v-if="activeSeries.sheets.length" class="sheets-strip">
            <div class="mono strip-label">Cast &amp; skater sheets</div>
            <div class="sheets-grid">
              <button
                v-for="sh in activeSeries.sheets"
                :key="sh.id"
                class="sheet-tile"
                :disabled="!sh.image"
                @click="
                  sh.image &&
                    (lightbox = {
                      url: sh.image.url,
                      title: sh.name,
                      subtitle: `${sh.era}${sh.stance ? ' · ' + sh.stance : ''} · ${sh.approved ? 'Approved' : 'Unapproved'}`,
                    })
                "
              >
                <div class="sheet-thumb">
                  <img v-if="sh.image" :src="sh.image.url" :alt="sh.name" loading="lazy" />
                  <div v-else class="sheet-missing"><User /> No PNG yet</div>
                </div>
                <div class="sheet-meta">
                  <div class="sheet-name">
                    {{ sh.name }}
                    <span class="badge tiny" :class="sh.approved ? 'ok' : 'warn'">
                      {{ sh.approved ? 'Approved' : 'Draft' }}
                    </span>
                  </div>
                  <div class="mono small">{{ sh.kind }} · {{ sh.era || sh.id }}</div>
                </div>
              </button>
            </div>
          </div>
        </div>

        <div class="spread ep-toolbar">
          <div class="filters">
            <button :aria-pressed="filterMode === 'all'" @click="filterMode = 'all'">
              All ({{ activeSeries.episodes.length }})
            </button>
            <button :aria-pressed="filterMode === 'video'" @click="filterMode = 'video'">
              Has video ({{ activeSeries.episodes.filter((e) => e.media.finalVideo || e.media.draftVideo).length }})
            </button>
            <button :aria-pressed="filterMode === 'draft'" @click="filterMode = 'draft'">
              Draft ({{ activeSeries.episodes.filter((e) => e.media.draftVideo).length }})
            </button>
            <button :aria-pressed="filterMode === 'final'" @click="filterMode = 'final'">
              Final ({{ activeSeries.episodes.filter((e) => e.media.finalVideo).length }})
            </button>
            <button :aria-pressed="filterMode === 'progress'" @click="filterMode = 'progress'">
              In progress ({{ activeSeries.episodes.filter((e) => !e.media.finalVideo).length }})
            </button>
            <button :aria-pressed="filterMode === 'unsent'" @click="filterMode = 'unsent'">
              Ready to upload ({{ activeSeries.episodes.filter(isUnsent).length }})
            </button>
            <button
              v-if="activeSeries.multiPartSets.length"
              :aria-pressed="filterMode === 'multipart'"
              @click="filterMode = 'multipart'"
            >
              <Layers /> Multi-part ({{ activeSeries.episodes.filter((e) => Boolean(e.part)).length }})
            </button>
          </div>
          <div v-if="activeSeries.multiPartSets.length" class="filters">
            <button :aria-pressed="groupParts" @click="groupParts = !groupParts">
              <Layers /> {{ groupParts ? 'Grouped by arc' : 'Flat list' }}
            </button>
          </div>
        </div>

        <div class="ep-list">
          <template v-for="block in episodeBlocks" :key="block.key">
            <div v-if="block.kind === 'arc'" class="arc-group">
              <div class="spread arc-head">
                <div class="arc-title-row">
                  <span class="badge amber"><Layers /> Multi-part story</span>
                  <strong class="mono">{{ block.batchId }}</strong>
                  <span class="mono small">
                    {{ block.set?.total ?? block.episodes.length }} parts
                    <template v-if="block.set">
                      · {{ block.set.finalCount }}/{{ block.set.total }} final · ~{{ block.set.totalDurationSeconds }}s total
                    </template>
                  </span>
                </div>
              </div>
              <div class="arc-items">
                <article
                  v-for="ep in block.episodes"
                  :key="ep.id"
                  class="ep-card"
                  @click="openEpisode(activeSeries.id, ep.id)"
                >
                  <div class="ep-card-main">
                    <div class="spread ep-card-top">
                      <div class="ep-id-row">
                        <span v-if="ep.part" class="badge amber">
                          Part {{ ep.part.index }} of {{ ep.part.total }}
                        </span>
                        <span class="ep-num">#{{ formatNum(ep.number) }}</span>
                        <span v-if="ep.date" class="mono small">{{ ep.date }}</span>
                        <span class="badge">{{ ep.format || 'episode' }}</span>
                        <span class="badge" :class="ep.media.finalVideo ? 'ok' : ep.media.draftVideo ? 'amber' : ''">
                          {{ ep.stage }}
                        </span>
                        <span v-if="isRecent(ep.updatedAt)" class="badge live-active">Active</span>
                      </div>
                      <span class="mono small"><Clock /> {{ formatAgo(ep.updatedAt) }}</span>
                    </div>

                    <h3>{{ ep.title }}</h3>
                    <div class="mono small ep-folder">{{ ep.id }}</div>

                    <div class="progress-bar" :title="`${ep.completedSteps} / ${ep.checks.length} stages`">
                      <div
                        v-for="chk in ep.checks"
                        :key="chk.id"
                        class="progress-seg"
                        :class="{ done: chk.done }"
                      >
                        <span>{{ chk.label }}</span>
                      </div>
                    </div>

                    <div class="ep-metrics">
                      <span class="mono small">
                        {{ ep.timingMeasured ? '' : '~' }}{{ ep.durationSeconds }}s
                      </span>
                      <span class="mono small">
                        {{ ep.shotsCount }} shots ({{ ep.drawnCount }} drawn)
                      </span>
                      <span class="mono small">{{ ep.claimsCount }} claims · {{ ep.sourcesCount }} sources</span>
                      <span v-if="ep.renderSeconds" class="mono small">rendered {{ ep.renderSeconds }}s</span>
                      <span v-if="ep.skaters.length" class="badge amber">
                        <Users /> {{ ep.skaters.join(', ') }}
                      </span>
                    </div>

                    <div class="ep-artifacts">
                      <span v-if="ep.upload" class="chip ready"><Send /> {{ uploadLabel(ep.upload) }}</span>
                      <span
                        v-for="set in coverage[ep.id] ?? []"
                        :key="set.setId"
                        class="chip"
                        :class="{ ready: set.done > 0 }"
                        :title="set.accounts.map((a) => `${a.platform} ${a.username}: ${a.text}`).join('\n')"
                      >
                        {{ set.name }}: {{ set.done }} of {{ set.total }}
                      </span>
                      <span class="chip" :class="{ ready: Boolean(ep.media.finalVideo) }">
                        <Film /> Final MP4
                      </span>
                      <span class="chip" :class="{ ready: Boolean(ep.media.draftVideo) }">
                        <Play /> Draft MP4
                      </span>
                      <span class="chip" :class="{ ready: Boolean(ep.media.voiceAudio) }">
                        <Volume2 /> Voice
                      </span>
                      <span class="chip" :class="{ ready: ep.media.contactSheets.length > 0 }">
                        <ImageIcon />
                        {{ ep.media.contactSheets.length }}
                        {{ ep.media.contactSheets.length === 1 ? 'sheet' : 'sheets' }}
                      </span>
                    </div>
                  </div>

                  <div v-if="ep.media.contactSheets.length" class="ep-thumb">
                    <img
                      :src="ep.media.contactSheets[0].url"
                      :alt="`${ep.title} contact sheet`"
                      loading="lazy"
                    />
                  </div>
                </article>
              </div>
            </div>

            <article
              v-else
              class="ep-card"
              @click="openEpisode(activeSeries.id, block.episode.id)"
            >
              <div class="ep-card-main">
                <div class="spread ep-card-top">
                  <div class="ep-id-row">
                    <span class="ep-num">#{{ formatNum(block.episode.number) }}</span>
                    <span v-if="block.episode.part" class="badge amber">
                      <Layers /> {{ block.episode.part.batchId }} · Part {{ block.episode.part.index }} of
                      {{ block.episode.part.total }}
                    </span>
                    <span v-else-if="block.episode.batchId" class="badge">
                      batch {{ block.episode.batchId }}
                    </span>
                    <span v-if="block.episode.date" class="mono small">{{ block.episode.date }}</span>
                    <span class="badge">{{ block.episode.format || 'episode' }}</span>
                    <span
                      class="badge"
                      :class="block.episode.media.finalVideo ? 'ok' : block.episode.media.draftVideo ? 'amber' : ''"
                    >
                      {{ block.episode.stage }}
                    </span>
                    <span v-if="isRecent(block.episode.updatedAt)" class="badge live-active">Active</span>
                  </div>
                  <span class="mono small"><Clock /> {{ formatAgo(block.episode.updatedAt) }}</span>
                </div>

                <h3>{{ block.episode.title }}</h3>
                <div class="mono small ep-folder">{{ block.episode.id }}</div>

                <div
                  class="progress-bar"
                  :title="`${block.episode.completedSteps} / ${block.episode.checks.length} stages`"
                >
                  <div
                    v-for="chk in block.episode.checks"
                    :key="chk.id"
                    class="progress-seg"
                    :class="{ done: chk.done }"
                  >
                    <span>{{ chk.label }}</span>
                  </div>
                </div>

                <div class="ep-metrics">
                  <span class="mono small">
                    {{ block.episode.timingMeasured ? '' : '~' }}{{ block.episode.durationSeconds }}s
                  </span>
                  <span class="mono small">
                    {{ block.episode.shotsCount }} shots ({{ block.episode.drawnCount }} drawn)
                  </span>
                  <span class="mono small">
                    {{ block.episode.claimsCount }} claims · {{ block.episode.sourcesCount }} sources
                  </span>
                  <span v-if="block.episode.renderSeconds" class="mono small">
                    rendered {{ block.episode.renderSeconds }}s
                  </span>
                  <span v-if="block.episode.skaters.length" class="badge amber">
                    <Users /> {{ block.episode.skaters.join(', ') }}
                  </span>
                </div>

                <div class="ep-artifacts">
                  <span v-if="block.episode.upload" class="chip ready"><Send /> {{ uploadLabel(block.episode.upload) }}</span>
                  <span
                    v-for="set in coverage[block.episode.id] ?? []"
                    :key="set.setId"
                    class="chip"
                    :class="{ ready: set.done > 0 }"
                    :title="set.accounts.map((a) => `${a.platform} ${a.username}: ${a.text}`).join('\n')"
                  >
                    {{ set.name }}: {{ set.done }} of {{ set.total }}
                  </span>
                  <span class="chip" :class="{ ready: Boolean(block.episode.media.finalVideo) }">
                    <Film /> Final MP4
                  </span>
                  <span class="chip" :class="{ ready: Boolean(block.episode.media.draftVideo) }">
                    <Play /> Draft MP4
                  </span>
                  <span class="chip" :class="{ ready: Boolean(block.episode.media.voiceAudio) }">
                    <Volume2 /> Voice
                  </span>
                  <span class="chip" :class="{ ready: block.episode.media.contactSheets.length > 0 }">
                    <ImageIcon />
                    {{ block.episode.media.contactSheets.length }}
                    {{ block.episode.media.contactSheets.length === 1 ? 'sheet' : 'sheets' }}
                  </span>
                </div>
              </div>

              <div v-if="block.episode.media.contactSheets.length" class="ep-thumb">
                <img
                  :src="block.episode.media.contactSheets[0].url"
                  :alt="`${block.episode.title} contact sheet`"
                  loading="lazy"
                />
              </div>
            </article>
          </template>
        </div>
      </template>
    </template>

    <!-- EPISODE DETAIL VIEW -->
    <template v-else-if="activeEpisode">
      <div class="ep-meta-bar">
        <span class="ep-num">#{{ formatNum(activeEpisode.number) }}</span>
        <span v-if="activeEpisode.part" class="badge amber">
          <Layers /> {{ activeEpisode.part.batchId }} · Part {{ activeEpisode.part.index }} of
          {{ activeEpisode.part.total }}
        </span>
        <span v-if="activeEpisode.date" class="mono small">{{ activeEpisode.date }}</span>
        <span class="mono small">{{ activeEpisode.id }}</span>
        <span class="badge">{{ activeEpisode.format }}</span>
        <span class="badge">{{ activeEpisode.style }}</span>
        <span class="badge" :class="activeEpisode.scriptApproved ? 'ok' : 'warn'">
          {{ activeEpisode.scriptApproved ? 'Script approved' : 'Script unapproved' }}
        </span>
        <span class="mono small">
          {{ activeEpisode.timingMeasured ? '' : '~' }}{{ activeEpisode.durationSeconds }}s
        </span>
        <span class="mono small">Updated {{ formatAgo(activeEpisode.updatedAt) }}</span>
      </div>

      <div v-if="activeEpisode.part && activeParts.length > 1" class="parts-switcher">
        <div class="mono small parts-label">
          <Layers /> Multi-part story · {{ activeEpisode.part.batchId }}
        </div>
        <div class="parts-pills">
          <button
            v-for="p in activeParts"
            :key="p.id"
            class="part-pill"
            :class="{ current: p.id === activeEpisode.id }"
            @click="openEpisode(seriesParam, p.id)"
          >
            <span class="ep-num">Part {{ p.partIndex }}</span>
            <span class="part-title">{{ p.title }}</span>
            <span class="badge tiny" :class="p.hasFinal ? 'ok' : p.hasDraft ? 'amber' : ''">
              {{ p.hasFinal ? 'Final' : p.hasDraft ? 'Draft' : p.stage }}
            </span>
          </button>
        </div>
      </div>

      <div class="ep-workspace">
        <!-- LEFT: 9:16 MEDIA STAGE -->
        <div class="stage-col">
          <div class="filters stage-tabs">
            <button
              :disabled="!activeEpisode.media.finalVideo"
              :aria-pressed="previewMode === 'final'"
              @click="previewMode = 'final'"
            >
              <Film /> Final
            </button>
            <button
              :disabled="!activeEpisode.media.draftVideo"
              :aria-pressed="previewMode === 'draft'"
              @click="previewMode = 'draft'"
            >
              <Play /> Draft
            </button>
            <button
              :disabled="!activeEpisode.media.voiceAudio"
              :aria-pressed="previewMode === 'voice'"
              @click="previewMode = 'voice'"
            >
              <Volume2 /> Voice
            </button>
            <button
              :disabled="!activeEpisode.media.contactSheets.length"
              :aria-pressed="previewMode === 'sheet'"
              @click="previewMode = 'sheet'"
            >
              <ImageIcon /> Frames ({{ activeEpisode.media.contactSheets.length }})
            </button>
            <button
              v-if="activeShotClip"
              :aria-pressed="previewMode === 'shot'"
              @click="previewMode = 'shot'"
            >
              Shot {{ activeShotClip.n }} ({{ activeShotClip.kind }})
            </button>
          </div>

          <div class="player-frame">
            <template v-if="previewMode === 'final' && activeEpisode.media.finalVideo">
              <video
                ref="videoEl"
                :key="activeEpisode.media.finalVideo.url"
                class="vertical-video"
                :src="activeEpisode.media.finalVideo.url"
                controls
                playsinline
              ></video>
              <div class="player-foot mono small">
                <span>renders/final.mp4 · {{ formatBytes(activeEpisode.media.finalVideo.size) }}</span>
                <span>{{ formatAgo(activeEpisode.media.finalVideo.mtimeMs) }}</span>
              </div>
            </template>

            <template v-else-if="previewMode === 'draft' && activeEpisode.media.draftVideo">
              <video
                ref="videoEl"
                :key="activeEpisode.media.draftVideo.url"
                class="vertical-video"
                :src="activeEpisode.media.draftVideo.url"
                controls
                playsinline
              ></video>
              <div class="player-foot mono small">
                <span>renders/draft/final.mp4 · {{ formatBytes(activeEpisode.media.draftVideo.size) }}</span>
                <span>{{ formatAgo(activeEpisode.media.draftVideo.mtimeMs) }}</span>
              </div>
            </template>

            <template v-else-if="previewMode === 'shot' && activeShotClip">
              <video
                ref="videoEl"
                :key="activeShotClip.url"
                class="vertical-video"
                :src="activeShotClip.url"
                controls
                playsinline
              ></video>
              <div class="player-foot mono small">
                <span>{{ activeShotClip.path }} · {{ formatBytes(activeShotClip.size) }}</span>
                <span>{{ formatAgo(activeShotClip.mtimeMs) }}</span>
              </div>
            </template>

            <template v-else-if="previewMode === 'voice' && activeEpisode.media.voiceAudio">
              <div class="audio-box">
                <Volume2 class="big-ico" />
                <div class="mono">Narration track ({{ activeEpisode.durationSeconds }}s)</div>
                <audio
                  :key="activeEpisode.media.voiceAudio.url"
                  :src="activeEpisode.media.voiceAudio.url"
                  controls
                ></audio>
                <div class="mono small">
                  audio/voice.wav · {{ formatBytes(activeEpisode.media.voiceAudio.size) }} ·
                  {{ formatAgo(activeEpisode.media.voiceAudio.mtimeMs) }}
                </div>
              </div>
            </template>

            <template v-else-if="previewMode === 'sheet' && activeContactSheet">
              <div class="sheet-stage">
                <div v-if="activeEpisode.media.contactSheets.length > 1" class="filters sheet-pills">
                  <button
                    v-for="(cs, idx) in activeEpisode.media.contactSheets"
                    :key="cs.name"
                    :aria-pressed="idx === activeSheetIndex"
                    @click="activeSheetIndex = idx"
                  >
                    {{ cs.name }}
                  </button>
                </div>
                <button
                  class="sheet-zoom-btn"
                  @click="
                    lightbox = {
                      url: activeContactSheet.url,
                      title: `${activeEpisode.title} · ${activeContactSheet.name}`,
                      subtitle: formatAgo(activeContactSheet.mtimeMs),
                    }
                  "
                >
                  <img :src="activeContactSheet.url" :alt="activeContactSheet.name" />
                </button>
                <div class="player-foot mono small">
                  <span>Click image to zoom · {{ activeContactSheet.name }}</span>
                  <span>{{ formatAgo(activeContactSheet.mtimeMs) }}</span>
                </div>
              </div>
            </template>

            <div v-else class="empty-player">
              <Film class="big-ico" />
              <p>No draft or final video rendered yet.</p>
              <code class="mono small"
                >./shorts {{ seriesParam }} render {{ formatNum(activeEpisode.number) }} --scale .5</code
              >
            </div>
          </div>
        </div>

        <!-- RIGHT: PIPELINE, CAST & TABS -->
        <div class="inspector-col">
          <div class="panel-box">
            <div class="mono small box-label">Pipeline progress</div>
            <div class="checklist">
              <span
                v-for="chk in activeEpisode.checks"
                :key="chk.id"
                class="chk-pill"
                :class="{ done: chk.done }"
              >
                <Check v-if="chk.done" /> {{ chk.label }}
              </span>
            </div>
          </div>

          <div v-if="episodeSheets.length || activeEpisode.realPeople.length" class="panel-box">
            <div class="mono small box-label">
              {{ activeEpisode.skaters.length ? 'Real-skater sheets (replaces host)' : 'Cast & real people' }}
            </div>
            <div v-if="episodeSheets.length" class="mini-sheets">
              <button
                v-for="sh in episodeSheets"
                :key="sh.id"
                class="mini-sheet"
                :disabled="!sh.image"
                @click="
                  sh.image &&
                    (lightbox = {
                      url: sh.image.url,
                      title: sh.name,
                      subtitle: `${sh.era} · ${sh.approved ? 'Approved' : 'Unapproved'}`,
                    })
                "
              >
                <img v-if="sh.image" :src="sh.image.url" :alt="sh.name" />
                <div class="mini-sheet-text">
                  <strong>{{ sh.name }}</strong>
                  <span class="mono small">{{ sh.era || sh.kind }}</span>
                </div>
                <span class="badge tiny" :class="sh.approved ? 'ok' : 'warn'">
                  {{ sh.approved ? 'Approved' : 'Pending' }}
                </span>
              </button>
            </div>
            <div v-if="activeEpisode.realPeople.length" class="mono small real-people-line">
              Named in narration: {{ activeEpisode.realPeople.join(', ') }}
            </div>
          </div>

          <div class="filters detail-tabs">
            <button :aria-pressed="detailTab === 'shots'" @click="detailTab = 'shots'">
              <FileText /> Shots ({{ activeEpisode.shots.length }})
            </button>
            <button :aria-pressed="detailTab === 'claims'" @click="detailTab = 'claims'">
              Claims &amp; Sources ({{ activeEpisode.claims.length }})
            </button>
            <button :aria-pressed="detailTab === 'renders'" @click="detailTab = 'renders'">
              Render log ({{ activeEpisode.renderLog.length }})
            </button>
            <button :aria-pressed="detailTab === 'upload'" @click="detailTab = 'upload'">
              <Send /> {{ activeEpisode.upload ? uploadLabel(activeEpisode.upload) : 'Upload' }}
            </button>
          </div>

          <!-- SHOTS -->
          <div v-if="detailTab === 'shots'" class="shots-list">
            <article v-for="s in activeEpisode.shots" :key="s.n" class="shot-card">
              <div class="spread shot-head">
                <div class="shot-tags">
                  <span class="ep-num">Shot {{ String(s.n).padStart(2, '0') }}</span>
                  <button
                    v-if="s.start !== null && s.end !== null"
                    class="badge clickable"
                    title="Jump video player to this shot"
                    @click="seekTo(s.start)"
                  >
                    {{ s.start.toFixed(1) }}s – {{ s.end.toFixed(1) }}s
                  </button>
                  <span class="badge">{{ s.route }}</span>
                  <span class="badge" :class="s.madeBy === 'scenes.js' || s.madeBy === 'approved take' ? 'ok' : ''">
                    {{ s.madeBy }}
                  </span>
                </div>
                <div class="shot-clip-btns">
                  <button
                    v-if="s.clipFull"
                    class="badge clickable amber"
                    @click="playShotClip(s.clipFull)"
                  >
                    <Play /> Full
                  </button>
                  <button
                    v-else-if="s.clipDraft"
                    class="badge clickable"
                    @click="playShotClip(s.clipDraft)"
                  >
                    <Play /> Draft
                  </button>
                </div>
              </div>
              <p v-if="s.narration" class="shot-narration">“{{ s.narration }}”</p>
              <dl class="shot-dl">
                <template v-if="s.action"><dt>Action</dt><dd>{{ s.action }}</dd></template>
                <template v-if="s.camera"><dt>Camera</dt><dd>{{ s.camera }}</dd></template>
                <template v-if="s.setting"><dt>Setting</dt><dd>{{ s.setting }}</dd></template>
                <template v-if="s.claims.length">
                  <dt>Claims</dt><dd class="mono small">{{ s.claims.join(', ') }}</dd>
                </template>
              </dl>
            </article>
          </div>

          <!-- CLAIMS -->
          <div v-else-if="detailTab === 'claims'" class="claims-list">
            <article v-for="c in activeEpisode.claims" :key="c.id" class="claim-card">
              <div class="claim-head">
                <span class="mono">{{ c.id }}</span>
                <span
                  class="badge"
                  :class="
                    c.status === 'verified'
                      ? 'ok'
                      : c.status === 'disputed' || c.status === 'attributed'
                        ? 'amber'
                        : 'warn'
                  "
                >
                  {{ c.status || 'unchecked' }}
                </span>
              </div>
              <p>{{ c.text || '(empty claim)' }}</p>
              <p v-if="c.note" class="claim-note">{{ c.note }}</p>
              <ul v-if="c.sources.length" class="source-links">
                <li v-for="src in c.sources" :key="src.url">
                  <a :href="src.url" target="_blank" rel="noopener noreferrer" class="textlink">
                    {{ src.title || src.url }} <ArrowUpRight />
                  </a>
                </li>
              </ul>
            </article>
          </div>

          <!-- UPLOAD -->
          <UploadPanel
            v-else-if="detailTab === 'upload'"
            :series="seriesParam"
            :episode="activeEpisode.id"
            :updated-at="lastSync"
          />

          <!-- RENDER LOG -->
          <div v-else class="render-log-box">
            <p v-if="!activeEpisode.renderLog.length" class="mono small">No renders recorded yet.</p>
            <table v-else class="render-table">
              <thead>
                <tr>
                  <th>When</th>
                  <th>Style</th>
                  <th>Scale</th>
                  <th>Shots</th>
                  <th>Time</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="(r, i) in activeEpisode.renderLog" :key="i">
                  <td class="mono small">{{ r.when.replace('T', ' ') }}</td>
                  <td class="mono small">{{ r.style || r.renderer }}</td>
                  <td class="mono small">{{ r.scale ?? '—' }}</td>
                  <td class="mono small">{{ r.shots }}</td>
                  <td class="mono small">{{ r.renderSeconds }}s</td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </template>

    <!-- LIGHTBOX -->
    <div v-if="lightbox" class="lightbox" @click.self="lightbox = null">
      <div class="lightbox-inner">
        <div class="spread lightbox-head">
          <div>
            <strong>{{ lightbox.title }}</strong>
            <div v-if="lightbox.subtitle" class="mono small">{{ lightbox.subtitle }}</div>
          </div>
          <button class="btn" aria-label="Close preview" @click="lightbox = null"><X /> Close</button>
        </div>
        <img :src="lightbox.url" :alt="lightbox.title" />
      </div>
    </div>
  </section>
</template>

<style scoped>
.stories-page {
  display: flex;
  flex-direction: column;
  gap: 24px;
}
.stories-top {
  align-items: flex-end;
  flex-wrap: wrap;
  gap: 16px;
}
.ep-h1 {
  font-size: clamp(28px, 4vw, 44px);
  margin-top: 6px;
}
.stories-sync {
  display: flex;
  align-items: center;
  gap: 12px;
}
.live-pill {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  font: 12px var(--mono);
  color: var(--muted);
  padding: 6px 11px;
  border: 1px solid var(--line);
  border-radius: 999px;
}
.live-dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: #3fb950;
  box-shadow: 0 0 0 3px rgba(63, 185, 80, 0.2);
}
.stories-banner {
  padding: 16px 20px;
  border: 1px solid var(--line);
  border-radius: 10px;
  background: var(--panel);
}
.stories-banner.error {
  border-color: #d9534f;
  color: #f48771;
}
.series-card,
.panel-box {
  background: var(--panel);
  border: 1px solid var(--line);
  border-radius: 12px;
  padding: 20px;
  display: flex;
  flex-direction: column;
  gap: 16px;
}
.series-head {
  align-items: flex-start;
  flex-wrap: wrap;
  gap: 12px;
}
.series-head h2 {
  margin-top: 4px;
}
.series-look {
  color: var(--muted);
  margin-top: 6px;
  max-width: 72ch;
  font-size: 14px;
  line-height: 1.5;
}
.badges {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}
.badge {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  font: 12px var(--mono);
  padding: 4px 9px;
  border-radius: 6px;
  border: 1px solid var(--line);
  color: var(--muted);
  background: var(--bg);
}
.badge.tiny {
  font-size: 11px;
  padding: 2px 6px;
}
.badge.ok {
  color: #3fb950;
  border-color: rgba(63, 185, 80, 0.4);
  background: rgba(63, 185, 80, 0.08);
}
.badge.amber {
  color: var(--amber);
  border-color: var(--edge);
  background: var(--warm);
}
.badge.warn {
  color: #e3a008;
  border-color: rgba(227, 160, 8, 0.35);
}
.badge.live-active {
  color: #3fb950;
  border-color: rgba(63, 185, 80, 0.5);
}
.badge.clickable {
  cursor: pointer;
}
.badge.clickable:hover {
  border-color: var(--amber);
  color: var(--amber);
}
.small {
  font-size: 12px;
  color: var(--muted);
}
.strip-label,
.box-label {
  text-transform: uppercase;
  letter-spacing: 0.08em;
}
.sheets-strip {
  display: flex;
  flex-direction: column;
  gap: 10px;
  border-top: 1px solid var(--line);
  padding-top: 16px;
}
.sheets-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(220px, 1fr));
  gap: 12px;
}
.sheet-tile {
  width: 100%;
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 10px;
  border: 1px solid var(--line);
  border-radius: 10px;
  background: var(--bg);
  text-align: left;
}
.sheet-tile:not(:disabled):hover {
  border-color: var(--amber);
}
.sheet-thumb {
  width: 56px;
  height: 56px;
  border-radius: 8px;
  overflow: hidden;
  background: var(--panel);
  flex: none;
  display: grid;
  place-items: center;
}
.sheet-thumb img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}
.sheet-missing {
  display: flex;
  flex-direction: column;
  align-items: center;
  font-size: 10px;
  color: var(--muted);
  gap: 2px;
}
.sheet-meta {
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 4px;
}
.sheet-name {
  display: flex;
  align-items: center;
  gap: 6px;
  font-weight: 600;
  font-size: 14px;
}
.ep-list {
  display: flex;
  flex-direction: column;
  gap: 14px;
}
.ep-toolbar {
  flex-wrap: wrap;
  gap: 12px;
}
.arc-group {
  border: 1px solid var(--edge);
  border-radius: 14px;
  background: var(--warm);
  padding: 14px;
  display: flex;
  flex-direction: column;
  gap: 12px;
}
.arc-head {
  flex-wrap: wrap;
  gap: 10px;
}
.arc-title-row {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 10px;
}
.arc-items {
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.parts-switcher {
  background: var(--panel);
  border: 1px solid var(--edge);
  border-radius: 12px;
  padding: 14px 16px;
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.parts-label {
  display: flex;
  align-items: center;
  gap: 6px;
  text-transform: uppercase;
  letter-spacing: 0.08em;
}
.parts-pills {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}
.part-pill {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  padding: 8px 12px;
  border-radius: 8px;
  border: 1px solid var(--line);
  background: var(--bg);
  font-size: 13px;
}
.part-pill:hover,
.part-pill.current {
  border-color: var(--amber);
  background: var(--warm);
}
.part-title {
  max-width: 28ch;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.ep-card {
  display: grid;
  grid-template-columns: 1fr auto;
  gap: 20px;
  padding: 20px;
  border: 1px solid var(--line);
  border-radius: 12px;
  background: var(--panel);
  cursor: pointer;
  transition: border-color 0.16s, transform 0.16s;
}
.ep-card:hover {
  border-color: var(--amber);
}
.ep-card-main {
  display: flex;
  flex-direction: column;
  gap: 10px;
  min-width: 0;
}
.ep-card-top {
  flex-wrap: wrap;
  gap: 8px;
}
.ep-id-row {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
}
.ep-num {
  font: 600 13px var(--mono);
  color: var(--amber);
}
.ep-folder {
  margin-top: -6px;
}
.progress-bar {
  display: grid;
  grid-template-columns: repeat(7, minmax(0, 1fr));
  gap: 4px;
  margin-top: 2px;
}
.progress-seg {
  font: 11px var(--mono);
  text-align: center;
  padding: 5px 4px;
  border-radius: 5px;
  border: 1px solid var(--line);
  color: var(--muted);
  background: var(--bg);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.progress-seg.done {
  border-color: var(--edge);
  background: var(--warm);
  color: var(--amber);
}
.ep-metrics,
.ep-artifacts,
.ep-meta-bar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px;
}
.chip {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  font: 12px var(--mono);
  padding: 3px 8px;
  border-radius: 6px;
  border: 1px dashed var(--line);
  color: var(--muted);
  opacity: 0.55;
}
.chip.ready {
  opacity: 1;
  border-style: solid;
  border-color: var(--edge);
  color: var(--fg);
}
.chip svg {
  width: 14px;
  height: 14px;
}
.ep-thumb {
  width: 190px;
  align-self: center;
  border-radius: 8px;
  overflow: hidden;
  border: 1px solid var(--line);
  background: var(--bg);
}
.ep-thumb img {
  width: 100%;
  display: block;
}
.ep-workspace {
  display: grid;
  grid-template-columns: minmax(290px, 390px) minmax(0, 1fr);
  gap: 24px;
  align-items: start;
}
.stage-col {
  display: flex;
  flex-direction: column;
  gap: 12px;
  position: sticky;
  top: 20px;
}
.stage-tabs button:disabled {
  opacity: 0.4;
  cursor: not-allowed;
}
.player-frame {
  border: 1px solid var(--line);
  border-radius: 12px;
  background: var(--panel);
  overflow: hidden;
  display: flex;
  flex-direction: column;
}
.vertical-video {
  width: 100%;
  aspect-ratio: 9 / 16;
  max-height: 680px;
  background: #000;
  display: block;
}
.player-foot {
  display: flex;
  justify-content: space-between;
  gap: 8px;
  padding: 10px 14px;
  border-top: 1px solid var(--line);
}
.audio-box,
.empty-player {
  padding: 40px 20px;
  display: flex;
  flex-direction: column;
  align-items: center;
  text-align: center;
  gap: 14px;
}
.audio-box audio {
  width: 100%;
}
.big-ico {
  width: 34px;
  height: 34px;
  color: var(--amber);
}
.sheet-stage {
  display: flex;
  flex-direction: column;
}
.sheet-pills {
  padding: 10px 12px;
  border-bottom: 1px solid var(--line);
  flex-wrap: wrap;
}
.sheet-zoom-btn {
  width: 100%;
  display: block;
  padding: 0;
}
.sheet-zoom-btn img {
  width: 100%;
  display: block;
}
.inspector-col {
  display: flex;
  flex-direction: column;
  gap: 16px;
  min-width: 0;
}
.checklist {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}
.chk-pill {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  font: 12px var(--mono);
  padding: 5px 10px;
  border-radius: 999px;
  border: 1px solid var(--line);
  color: var(--muted);
}
.chk-pill.done {
  border-color: rgba(63, 185, 80, 0.45);
  background: rgba(63, 185, 80, 0.1);
  color: #3fb950;
}
.chk-pill svg {
  width: 13px;
  height: 13px;
}
.mini-sheets {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
}
.mini-sheet {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 8px 10px;
  border: 1px solid var(--line);
  border-radius: 8px;
  background: var(--bg);
}
.mini-sheet:not(:disabled):hover {
  border-color: var(--amber);
}
.mini-sheet img {
  width: 40px;
  height: 40px;
  border-radius: 6px;
  object-fit: cover;
}
.mini-sheet-text {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  font-size: 13px;
}
.real-people-line {
  margin-top: 2px;
}
.shots-list,
.claims-list {
  display: flex;
  flex-direction: column;
  gap: 12px;
}
.shot-card,
.claim-card {
  background: var(--panel);
  border: 1px solid var(--line);
  border-radius: 10px;
  padding: 16px;
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.shot-head,
.claim-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 8px;
}
.shot-tags,
.shot-clip-btns {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
}
.shot-narration {
  font-size: 15px;
  line-height: 1.5;
  color: var(--fg);
}
.shot-dl {
  margin: 0;
  display: grid;
  grid-template-columns: 76px 1fr;
  gap: 4px 12px;
  font-size: 13px;
}
.shot-dl dt {
  font: 12px var(--mono);
  color: var(--muted);
}
.shot-dl dd {
  margin: 0;
  color: var(--muted);
  line-height: 1.45;
}
.claim-note {
  font-size: 13px;
  color: var(--muted);
}
.source-links {
  margin: 0;
  padding-left: 18px;
  display: flex;
  flex-direction: column;
  gap: 4px;
  font-size: 13px;
}
.render-log-box {
  background: var(--panel);
  border: 1px solid var(--line);
  border-radius: 10px;
  padding: 16px;
  overflow-x: auto;
}
.render-table {
  width: 100%;
  border-collapse: collapse;
}
.render-table th,
.render-table td {
  text-align: left;
  padding: 8px 10px;
  border-bottom: 1px solid var(--line);
}
.render-table th {
  font: 12px var(--mono);
  color: var(--muted);
}
.lightbox {
  position: fixed;
  inset: 0;
  background: rgba(0, 0, 0, 0.8);
  z-index: 100;
  display: grid;
  place-items: center;
  padding: 24px;
}
.lightbox-inner {
  max-width: min(1100px, 95vw);
  max-height: 92vh;
  background: var(--panel);
  border: 1px solid var(--line);
  border-radius: 12px;
  overflow: hidden;
  display: flex;
  flex-direction: column;
}
.lightbox-head {
  padding: 12px 16px;
  border-bottom: 1px solid var(--line);
}
.lightbox-inner img {
  max-width: 100%;
  max-height: calc(92vh - 68px);
  object-fit: contain;
  display: block;
  background: #111;
}
@media (max-width: 900px) {
  .ep-workspace {
    grid-template-columns: 1fr;
  }
  .stage-col {
    position: static;
  }
  .ep-card {
    grid-template-columns: 1fr;
  }
  .ep-thumb {
    width: 100%;
  }
  .progress-bar {
    grid-template-columns: repeat(4, minmax(0, 1fr));
  }
}
</style>
