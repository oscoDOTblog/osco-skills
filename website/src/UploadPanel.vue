<script setup lang="ts">
import { computed, onUnmounted, ref, watch } from 'vue'
import { ArrowUpRight, Check, Clock, RefreshCw, Save, Send, X } from '@lucide/vue'

interface Account {
  accountId: string
  platform: string
  username: string | null
  displayName?: string | null
}
interface Draft {
  accountIds: string[]
  caption: string
  shareToFeed: boolean
  threads: { text: string }
  youtube: { title: string; description: string; privacyStatus: string; madeForKids: boolean }
  scheduledFor: string
  timezone: string
}
interface LogEntry {
  key: string
  id: string | null
  status: string
  sentAt: string
  scheduledFor: string | null
  title: string
  page: string | null
  error: string | null
  accounts: (Account & { status: string; text: string; url: string | null; error: string | null })[]
}
interface Coverage {
  setId: string
  name: string
  total: number
  done: number
  missing: string[]
  accounts: (Account & { status: string; text: string })[]
}
interface View {
  immria: {
    connected: boolean
    url: string
    error: string
    accounts: Account[]
    accountSets: { setId: string; name: string; accountIds: string[] }[]
  }
  saved: boolean
  draft: Draft
  problems: string[]
  coverage: Coverage[]
  taken: string[]
  log: LogEntry[]
  error: string
}

const props = defineProps<{ series: string; episode: string; updatedAt: number }>()

const view = ref<View | null>(null)
const draft = ref<Draft | null>(null)
const lastSaved = ref('')
const busy = ref('')
const error = ref('')
const confirming = ref<'send' | 'cancel' | ''>('')

const dirty = computed(() => Boolean(draft.value) && JSON.stringify(draft.value) !== lastSaved.value)
const chosen = computed(() =>
  (view.value?.immria.accounts ?? []).filter((a) => draft.value?.accountIds.includes(a.accountId)),
)
const has = (platform: string) => chosen.value.some((a) => a.platform === platform)
const repeated = computed(() => chosen.value.filter((a) => view.value?.taken.includes(a.accountId)))
const descriptionBytes = computed(() => new TextEncoder().encode(draft.value?.youtube.description ?? '').length)
const LABELS: Record<string, string> = {
  youtube: 'YouTube',
  instagram: 'Instagram',
  tiktok: 'TikTok',
  threads: 'Threads',
  facebook: 'Facebook',
}
const label = (platform: string) => LABELS[platform] ?? platform
/** Threads counts an emoji as its bytes. This is the text it gets: its own, or the caption. */
const EMOJI_PART = /[\p{Extended_Pictographic}\p{Emoji_Modifier}\p{Regional_Indicator}\u200d\ufe0f\u20e3]/u
const threadsCount = computed(() =>
  [...(draft.value?.threads.text.trim() || draft.value?.caption.trim() || '')].reduce(
    (total, char) => total + (EMOJI_PART.test(char) ? new TextEncoder().encode(char).length : 1),
    0,
  ),
)
const names = (accounts: Account[]) =>
  accounts.map((a) => `${label(a.platform)} ${a.username || a.displayName || ''}`.trim()).join(', ')

const base = computed(() => `/__uploads/${encodeURIComponent(props.series)}/${encodeURIComponent(props.episode)}`)

/** Shows what the server has. Unsaved typing stays, unless it was just saved. */
function show(data: View, replace: boolean) {
  const keep = !replace && dirty.value
  view.value = data
  if (keep) return
  draft.value = structuredClone(data.draft)
  lastSaved.value = JSON.stringify(data.draft)
}

async function call(path: string, body?: object) {
  const target = base.value
  const res = await fetch(target + path, {
    cache: 'no-store',
    ...(body && { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }),
  })
  const data = await res.json()
  // Another episode was opened while this one was answering.
  return target === base.value ? (data as View) : null
}

async function load(fresh = false) {
  try {
    const data = await call(fresh ? '?fresh' : '')
    if (!data) return
    if (data.draft) show(data, false)
    else error.value = data.error
  } catch {
    error.value = 'The local server did not answer. Is ./shorts ui still running?'
  }
}

async function run(action: 'save' | 'send' | 'refresh' | 'cancel', body: object = {}) {
  busy.value = action
  error.value = ''
  confirming.value = ''
  try {
    const data = await call('/' + action, body)
    if (!data) return
    if (data.draft) show(data, action === 'save' || action === 'send')
    error.value = data.error
  } catch {
    error.value = 'The local server did not answer. Is ./shorts ui still running?'
  } finally {
    busy.value = ''
  }
}

const save = () => run('save', { draft: draft.value })
const send = () => run('send', { draft: draft.value, again: repeated.value.length > 0 })

function toggle(id: string) {
  if (!draft.value) return
  const ids = draft.value.accountIds
  draft.value.accountIds = ids.includes(id) ? ids.filter((other) => other !== id) : [...ids, id]
}

// <input type="datetime-local"> has no time zone: it shows the time on this computer.
const two = (n: number) => String(n).padStart(2, '0')
function toLocal(iso: string) {
  const d = new Date(iso)
  if (!iso || Number.isNaN(d.getTime())) return ''
  return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}T${two(d.getHours())}:${two(d.getMinutes())}`
}
/** Immria publishes at :02, :17, :32 and :47. */
function slot(time: Date) {
  let minute = Math.ceil(time.getTime() / 60_000)
  while (minute % 15 !== 2) minute++
  return new Date(minute * 60_000)
}
function setTime(value: string) {
  if (!draft.value) return
  const time = new Date(value)
  if (Number.isNaN(time.getTime())) return
  draft.value.scheduledFor = slot(time).toISOString()
  draft.value.timezone = Intl.DateTimeFormat().resolvedOptions().timeZone
}
function schedule() {
  const tomorrow = new Date()
  tomorrow.setDate(tomorrow.getDate() + 1)
  tomorrow.setHours(17, 0, 0, 0)
  setTime(toLocal(tomorrow.toISOString()))
}
const when = (iso: string) =>
  new Date(iso).toLocaleString([], {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    timeZoneName: 'short',
  })

const mark = (status: string) =>
  status === 'success' ? '✓' : status === 'failed' ? '✗' : ['missing', 'unsupported'].includes(status) ? '–' : '…'

const badge = (status: string) =>
  ['posted', 'success'].includes(status)
    ? 'ok'
    : ['failed', 'unknown', 'partial'].includes(status)
      ? 'warn'
      : ['cancelled', 'deleted'].includes(status)
        ? ''
        : 'amber'

watch(
  base,
  () => {
    view.value = null
    draft.value = null
    lastSaved.value = ''
    error.value = ''
    confirming.value = ''
    load()
  },
  { immediate: true },
)
// The episode's files changed, perhaps because an agent wrote the draft.
watch(
  () => props.updatedAt,
  () => {
    if (!busy.value) load()
  },
)
// What is confirmed must be what is on the screen.
watch(draft, () => (confirming.value = ''), { deep: true })

const timer = setInterval(() => {
  if (!busy.value && view.value?.immria.connected && view.value.log.some((e) => e.status === 'processing')) run('refresh')
}, 8000)
onUnmounted(() => clearInterval(timer))
</script>

<template>
  <div class="upload">
    <div v-if="error" class="note bad" role="alert">{{ error }}</div>
    <p v-if="!view && !error" class="small">Loading…</p>

    <template v-if="view && draft">
      <div v-if="!view.immria.connected" class="box">
        <strong>Not connected to Immria</strong>
        <p v-if="view.immria.error" class="small">{{ view.immria.error }}</p>
        <p class="small">
          Add this line to <code>.env.local</code> in this repository, with the value of
          <code>APP_API_UPLOAD_TOKEN</code> from Immria. Git ignores the file. You can write the draft below without it.
        </p>
        <code class="line">IMMRIA_API_TOKEN=…</code>
        <button class="btn" @click="load(true)"><RefreshCw /> Try again</button>
      </div>

      <section v-if="view.log.length" class="box">
        <div class="row">
          <strong>Sent</strong>
          <button class="btn" :disabled="Boolean(busy)" @click="run('refresh')">
            <RefreshCw /> {{ busy === 'refresh' ? 'Checking…' : 'Check status' }}
          </button>
        </div>
        <article v-for="entry in view.log" :key="entry.key" class="entry">
          <div class="row">
            <span>
              <span class="tag" :class="badge(entry.status)">{{ entry.status }}</span>
              {{ when(entry.scheduledFor || entry.sentAt) }}
            </span>
            <a v-if="entry.page" class="textlink" :href="entry.page" target="_blank" rel="noopener noreferrer">
              Open in Immria <ArrowUpRight />
            </a>
          </div>
          <p v-if="entry.error" class="small bad-text">{{ entry.error }}</p>
          <ul>
            <li v-for="account in entry.accounts" :key="account.accountId">
              <b>{{ label(account.platform) }}</b> {{ account.username }}: {{ account.text }}
              <a v-if="account.url" class="textlink" :href="account.url" target="_blank" rel="noopener noreferrer">
                Watch <ArrowUpRight />
              </a>
              <span v-if="account.error" class="bad-text">{{ account.error }}</span>
            </li>
          </ul>
          <template v-if="entry.status === 'scheduled'">
            <button v-if="confirming !== 'cancel'" class="btn" :disabled="Boolean(busy)" @click="confirming = 'cancel'">
              <X /> Cancel this post
            </button>
            <div v-else class="buttons">
              <button class="btn strong" @click="run('cancel', { id: entry.id })">Yes, cancel it</button>
              <button class="btn" @click="confirming = ''">Keep it</button>
            </div>
          </template>
        </article>
      </section>

      <section v-if="view.coverage.length" class="box coverage">
        <strong>Account sets</strong>
        <article v-for="set in view.coverage" :key="set.setId" class="entry">
          <div class="row">
            <span>
              {{ set.name }}
              <span class="tag" :class="set.done === set.total ? 'ok' : set.done ? 'amber' : ''">{{ set.done }} of {{ set.total }}</span>
            </span>
            <button v-if="set.missing.length" class="btn" @click="draft.accountIds = [...set.missing]">Select missing</button>
          </div>
          <ul class="marks">
            <li v-for="account in set.accounts" :key="account.accountId" :class="account.status">
              <span aria-hidden="true">{{ mark(account.status) }}</span>
              <span><b>{{ label(account.platform) }}</b> {{ account.username }}: {{ account.text }}</span>
            </li>
          </ul>
        </article>
        <p class="small">Counts videos sent from here. Immria does not report ones you posted on its website.</p>
      </section>

      <section class="box">
        <div class="row">
          <strong>Accounts</strong>
          <a class="textlink small" :href="view.immria.url + '/connections'" target="_blank" rel="noopener noreferrer">
            Manage in Immria <ArrowUpRight />
          </a>
        </div>
        <div v-if="view.immria.accountSets.length" class="buttons">
          <button
            v-for="set in view.immria.accountSets"
            :key="set.setId"
            class="btn"
            @click="draft.accountIds = [...set.accountIds]"
          >
            {{ set.name }}
          </button>
        </div>
        <div class="buttons">
          <button
            v-for="account in view.immria.accounts"
            :key="account.accountId"
            class="btn account"
            :aria-pressed="draft.accountIds.includes(account.accountId)"
            @click="toggle(account.accountId)"
          >
            <Check v-if="draft.accountIds.includes(account.accountId)" />
            <b>{{ label(account.platform) }}</b> {{ account.username || account.displayName }}
          </button>
        </div>
        <p v-if="view.immria.connected && !view.immria.accounts.length" class="small">
          Immria has no account connected that can post videos.
        </p>
        <p v-if="has('tiktok')" class="small">
          TikTok gets the video as a draft in your inbox, without the caption. You finish it in the TikTok app.
        </p>
      </section>

      <section class="box">
        <strong>YouTube</strong>
        <label>
          <span class="row">Title <span class="count" :class="{ over: draft.youtube.title.length > 100 }">{{ draft.youtube.title.length }} / 100</span></span>
          <input v-model="draft.youtube.title" type="text" />
        </label>
        <label>
          <span class="row">Description <span class="count" :class="{ over: descriptionBytes > 5000 }">{{ descriptionBytes }} / 5000 bytes</span></span>
          <textarea v-model="draft.youtube.description" rows="9"></textarea>
        </label>
        <div class="row wrap-row">
          <label class="inline">
            Visibility
            <select v-model="draft.youtube.privacyStatus">
              <option value="public">Public</option>
              <option value="unlisted">Unlisted</option>
              <option value="private">Private</option>
            </select>
          </label>
          <label class="inline"><input v-model="draft.youtube.madeForKids" type="checkbox" /> Made for kids</label>
        </div>
        <p class="small">
          Immria does not answer YouTube's altered content question. If your answer is yes, set it in YouTube Studio.
        </p>
      </section>

      <section class="box">
        <strong>Instagram and Facebook</strong>
        <label>
          <span class="row">Caption <span class="count" :class="{ over: draft.caption.length > 2200 }">{{ draft.caption.length }} / 2200</span></span>
          <textarea v-model="draft.caption" rows="6"></textarea>
        </label>
        <label class="inline"><input v-model="draft.shareToFeed" type="checkbox" /> Show the Instagram Reel in the feed too</label>
        <p v-if="has('facebook')" class="small">Facebook posts a public Reel to your Page. It takes videos of 3 to 90 seconds.</p>
      </section>

      <section v-if="has('threads')" class="box">
        <strong>Threads</strong>
        <label>
          <span class="row">Text <span class="count" :class="{ over: threadsCount > 500 }">{{ threadsCount }} / 500</span></span>
          <textarea v-model="draft.threads.text" rows="4" placeholder="Leave empty to use the caption above"></textarea>
        </label>
      </section>

      <section class="box">
        <strong>When</strong>
        <div class="buttons">
          <button class="btn" :aria-pressed="!draft.scheduledFor" @click="draft.scheduledFor = ''">Now</button>
          <button class="btn" :aria-pressed="Boolean(draft.scheduledFor)" @click="draft.scheduledFor || schedule()">
            <Clock /> Schedule
          </button>
          <input
            v-if="draft.scheduledFor"
            type="datetime-local"
            aria-label="Date and time"
            :value="toLocal(draft.scheduledFor)"
            @change="setTime(($event.target as HTMLInputElement).value)"
          />
        </div>
        <p v-if="draft.scheduledFor" class="small">
          Posts {{ when(draft.scheduledFor) }}. Immria publishes at :02, :17, :32 and :47, so other times move to the next one.
        </p>
      </section>

      <section class="box">
        <ul v-if="!dirty && view.problems.length" class="problems">
          <li v-for="problem in view.problems" :key="problem">{{ problem }}</li>
        </ul>
        <p v-if="repeated.length" class="note bad">
          Already has this video, or will get it: {{ names(repeated) }}. Leave out any that should not get it twice.
        </p>

        <div v-if="confirming === 'send'" class="confirm">
          <p>
            {{ draft.scheduledFor ? `Schedule for ${when(draft.scheduledFor)}` : 'Post now' }} to
            <b>{{ names(chosen) }}</b>{{ repeated.length ? ', including accounts that already have it' : '' }}?
          </p>
          <div class="buttons">
            <button class="btn strong" @click="send">
              <Send /> {{ draft.scheduledFor ? 'Yes, schedule it' : 'Yes, post it' }}
            </button>
            <button class="btn" @click="confirming = ''">Not yet</button>
          </div>
        </div>
        <div v-else class="buttons">
          <button class="btn" :disabled="Boolean(busy) || (view.saved && !dirty)" @click="save">
            <Save /> {{ busy === 'save' ? 'Saving…' : view.saved && !dirty ? 'Draft saved' : 'Save draft' }}
          </button>
          <button
            class="btn strong"
            :disabled="Boolean(busy) || !view.immria.connected || !chosen.length || (!dirty && view.problems.length > 0)"
            @click="confirming = 'send'"
          >
            <Send />
            {{ busy === 'send' ? 'Uploading…' : draft.scheduledFor ? 'Schedule…' : 'Post now…' }}
          </button>
        </div>
      </section>
    </template>
  </div>
</template>

<style scoped>
.upload,
.box,
label {
  display: flex;
  flex-direction: column;
  gap: 12px;
}
.box {
  background: var(--panel);
  border: 1px solid var(--line);
  border-radius: 12px;
  padding: 18px;
}
label {
  gap: 6px;
  font-size: 14px;
}
.row,
.inline,
.buttons {
  display: flex;
  flex-direction: row;
  align-items: center;
  gap: 10px;
}
.row {
  justify-content: space-between;
}
.wrap-row,
.buttons {
  flex-wrap: wrap;
}
.wrap-row {
  justify-content: flex-start;
  gap: 24px;
}
input[type='text'],
input[type='datetime-local'],
textarea,
select {
  font: inherit;
  font-size: 14px;
  color: inherit;
  background: var(--bg);
  border: 1px solid var(--line);
  border-radius: 8px;
  padding: 9px 11px;
}
input[type='text'],
textarea {
  width: 100%;
}
textarea {
  resize: vertical;
  line-height: 1.5;
}
input[type='checkbox'] {
  width: 17px;
  height: 17px;
  accent-color: var(--amber);
}
.btn[aria-pressed='true'] {
  color: var(--amber);
  border-color: var(--edge);
  background: var(--warm);
}
.btn:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}
.strong:not(:disabled) {
  color: var(--amber);
  border-color: var(--amber);
}
.small,
.count {
  font-size: 13px;
  line-height: 1.5;
  color: var(--muted);
}
.count {
  font-family: var(--mono);
}
.over,
.bad-text,
.problems {
  color: #e3a008;
}
.note {
  padding: 12px 14px;
  border: 1px solid var(--line);
  border-radius: 8px;
  font-size: 14px;
  line-height: 1.5;
}
.note.bad {
  color: #e3a008;
  border-color: rgba(227, 160, 8, 0.35);
}
.line {
  font: 13px var(--mono);
  padding: 10px 12px;
  background: var(--bg);
  border: 1px solid var(--line);
  border-radius: 8px;
}
ul {
  margin: 0;
  padding-left: 18px;
  display: grid;
  gap: 6px;
  font-size: 14px;
  line-height: 1.5;
}
li .textlink {
  display: inline-flex;
}
.entry {
  display: flex;
  flex-direction: column;
  gap: 10px;
  border-top: 1px solid var(--line);
  padding-top: 12px;
}
.marks {
  list-style: none;
  padding: 0;
}
.marks li {
  display: grid;
  grid-template-columns: 14px 1fr;
  gap: 6px;
}
.marks .success > :first-child {
  color: #3fb950;
}
.marks .failed {
  color: #e3a008;
}
.marks .missing,
.marks .unsupported {
  color: var(--muted);
}
.confirm {
  display: grid;
  gap: 12px;
  line-height: 1.5;
}
.tag {
  font: 12px var(--mono);
  padding: 3px 8px;
  margin-right: 6px;
  border: 1px solid var(--line);
  border-radius: 6px;
  color: var(--muted);
}
.tag.ok {
  color: #3fb950;
  border-color: rgba(63, 185, 80, 0.4);
}
.tag.amber {
  color: var(--amber);
  border-color: var(--edge);
}
.tag.warn {
  color: #e3a008;
  border-color: rgba(227, 160, 8, 0.35);
}
</style>
