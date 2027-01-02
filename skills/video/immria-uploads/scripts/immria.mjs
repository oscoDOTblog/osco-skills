#!/usr/bin/env node
// Sends a finished video to Immria, which posts it to YouTube, Instagram, Facebook, Threads and TikTok. Needs Node 22+ and nothing else.
// Each video has a folder with two files: upload.json is the draft anyone may edit, upload-log.json is what was really sent.
import { randomUUID } from 'node:crypto'
import {
  closeSync, existsSync, openAsBlob, openSync, readdirSync, readFileSync, readSync, realpathSync, renameSync, statSync, writeFileSync,
} from 'node:fs'
import { basename, dirname, extname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseEnv } from 'node:util'

export const PLATFORMS = ['youtube', 'instagram', 'facebook', 'threads', 'tiktok']
const PRIVACY = ['public', 'unlisted', 'private']
const TYPES = { '.mp4': 'video/mp4', '.mov': 'video/quicktime' }
const MB = 1024 * 1024
const MINUTE = 60_000
// Immria deletes uploaded files after 30 days, so a later post would find nothing to send.
const MAX_DAYS_AHEAD = 25

const draftFile = (dir) => join(dir, 'upload.json')
const logFile = (dir) => join(dir, 'upload-log.json')

function readJson(path) {
  try {
    return JSON.parse(readFileSync(path, 'utf8'))
  } catch (error) {
    if (error.code === 'ENOENT') return null
    throw Error(`${path} is not valid JSON: ${error.message}`)
  }
}

function writeJson(path, data) {
  writeFileSync(path + '.part', JSON.stringify(data, null, 2) + '\n')
  renameSync(path + '.part', path)
}

// ---------------------------------------------------------------- connection

/** The address and token, from the environment or the nearest .env.local that has them. */
export function loadConfig({ env = process.env, file = env.IMMRIA_ENV_FILE, from = process.cwd() } = {}) {
  let saved = {}
  const files = file ? [file] : []
  for (let dir = resolve(from); !file; dir = dirname(dir)) {
    files.push(join(dir, '.env.local'))
    if (dir === dirname(dir)) break
  }
  for (const path of files) {
    if (!existsSync(path)) continue
    const values = parseEnv(readFileSync(path, 'utf8'))
    if (values.IMMRIA_API_TOKEN) {
      saved = values
      break
    }
  }
  const token = (env.IMMRIA_API_TOKEN || saved.IMMRIA_API_TOKEN || '').trim()
  const url = (env.IMMRIA_API_URL || saved.IMMRIA_API_URL || 'https://immria.com').trim().replace(/\/+$/, '')
  const { protocol, hostname } = new URL(url)
  if (protocol !== 'https:' && !['localhost', '127.0.0.1'].includes(hostname))
    throw Error('IMMRIA_API_URL must start with https://, because the token is sent to it')
  return { url, token }
}

export class ImmriaError extends Error {
  constructor(message, status = 0) {
    super(message)
    this.status = status
  }
}

export function createClient({ url, token }) {
  async function call(method, path, body) {
    if (!token) throw new ImmriaError('Not connected to Immria. Set IMMRIA_API_TOKEN in .env.local', 401)
    let res
    try {
      res = await fetch(url + '/api/v1/' + path, {
        method,
        redirect: 'error',
        signal: AbortSignal.timeout(MINUTE),
        headers: { Authorization: 'Bearer ' + token, ...(body && { 'Content-Type': 'application/json' }) },
        body: body && JSON.stringify(body),
      })
    } catch (error) {
      throw new ImmriaError(`Could not reach ${url}: ${error.cause?.code || error.message}`)
    }
    const data = await res.json().catch(() => null)
    if (res.ok && data?.success) return data
    const reason =
      res.status === 401
        ? "Immria refused the token. IMMRIA_API_TOKEN must match Immria's APP_API_UPLOAD_TOKEN"
        : data?.error ||
          `Immria answered HTTP ${res.status}` + (res.status === 404 ? '. It may be a version without this feature' : '')
    throw new ImmriaError(reason, res.status)
  }

  return {
    url,
    connected: Boolean(token),
    accounts: async () => (await call('GET', 'accounts')).accounts,
    accountSets: async () => (await call('GET', 'account-sets')).accountSets,
    post: (body) => call('POST', 'posts', body),
    getPost: async (id) => (await call('GET', 'posts/' + encodeURIComponent(id))).post,
    getSchedule: async (id) => (await call('GET', 'schedules/' + encodeURIComponent(id))).schedule,
    cancelSchedule: async (id) => (await call('DELETE', 'schedules/' + encodeURIComponent(id))).schedule,
    /** Uploads the file straight to storage and returns its mediaKey. Nothing is posted yet. */
    async upload(path) {
      const contentType = TYPES[extname(path).toLowerCase()]
      const size = statSync(path).size
      const target = await call('POST', 'uploads/presign', { fileName: basename(path), contentType, size })
      // The signed address is the permission. Storage rejects any other credentials.
      const res = await fetch(target.uploadUrl, {
        method: 'PUT',
        headers: { 'Content-Type': target.contentType },
        body: await openAsBlob(path, { type: target.contentType }),
        signal: AbortSignal.timeout(15 * MINUTE),
      }).catch((error) => {
        throw new ImmriaError(`The video did not upload: ${error.cause?.code || error.message}`)
      })
      if (!res.ok) throw new ImmriaError(`The video did not upload: storage answered HTTP ${res.status}`, res.status)
      return target.mediaKey
    },
  }
}

// ---------------------------------------------------------------- draft

const clean = (text) => String(text ?? '').replace(/[<>]/g, '').trim()
const bytes = (text) => Buffer.byteLength(text, 'utf8')

const THREADS_LENGTH = 500
const EMOJI_PART = /[\p{Extended_Pictographic}\p{Emoji_Modifier}\p{Regional_Indicator}\u200d\ufe0f\u20e3]/u
/** Threads counts an emoji as its bytes, and everything else as one character. */
export const threadsLength = (text) =>
  [...text.trim()].reduce((total, char) => total + (EMOJI_PART.test(char) ? bytes(char) : 1), 0)

/** Own text for Threads if the caption is too long: as many whole sentences as fit. */
function shortText(caption) {
  if (threadsLength(caption) <= THREADS_LENGTH) return ''
  let text = ''
  for (const sentence of caption.split('\n\n')[0].match(/.+?(?:[.!?]+(?=\s|$)|$)/gs) ?? []) {
    if (threadsLength(text + sentence) > THREADS_LENGTH) break
    text += sentence
  }
  return text.trim()
}

/** Length of an .mp4 or .mov from its header, or null if it cannot be read. */
export function videoSeconds(path) {
  let file
  try {
    file = openSync(path, 'r')
    const head = Buffer.alloc(16)
    for (let at = 0; readSync(file, head, 0, 16, at) >= 8; ) {
      const size = head.readUInt32BE(0) === 1 ? Number(head.readBigUInt64BE(8)) : head.readUInt32BE(0)
      if (size < 8) return null
      if (head.toString('latin1', 4, 8) === 'moov') {
        const moov = Buffer.alloc(Math.min(size, 32 * MB))
        readSync(file, moov, 0, moov.length, at)
        const info = moov.indexOf('mvhd') + 4
        if (info < 4) return null
        const long = moov[info] === 1
        const scale = moov.readUInt32BE(info + (long ? 20 : 12))
        const length = long ? Number(moov.readBigUInt64BE(info + 24)) : moov.readUInt32BE(info + 16)
        return scale ? length / scale : null
      }
      at += size
    }
    return null
  } catch {
    return null
  } finally {
    if (file !== undefined) closeSync(file)
  }
}

/** The text under "## Description" in package.md. */
function packagedDescription(dir) {
  try {
    const text = readFileSync(join(dir, 'package.md'), 'utf8').replaceAll('\r\n', '\n')
    return clean(/^## Description.*\n([\s\S]*?)(?=^## |$(?![\s\S]))/m.exec(text)?.[1])
  } catch {
    return ''
  }
}

/** The accounts used last time in this series. */
function lastAccounts(dir) {
  const parent = dirname(resolve(dir))
  const drafts = readdirSync(parent)
    .map((name) => draftFile(join(parent, name)))
    .filter((path) => path !== draftFile(resolve(dir)) && existsSync(path))
    .sort((a, b) => statSync(b).mtimeMs - statSync(a).mtimeMs)
  for (const path of drafts) {
    try {
      const { accountIds } = readJson(path)
      if (Array.isArray(accountIds) && accountIds.length) return accountIds
    } catch {
      // Another episode's broken draft is not this one's problem.
    }
  }
  return []
}

/** A first draft from the episode's own files. */
export function suggestDraft(dir) {
  const ep = readJson(join(dir, 'episode.json')) ?? {}
  const title = clean(ep.title || basename(resolve(dir)))
  let description = packagedDescription(dir)
  if (!description) {
    const sources = new Map(
      (ep.claims ?? [])
        .filter((claim) => claim.status !== 'cut')
        .flatMap((claim) => claim.sources ?? [])
        .filter((source) => source.url)
        .map((source) => [source.url, `- ${clean(source.title) || 'Source'}: ${clean(source.url)}`]),
    )
    description = [title, sources.size && ['Sources:', ...sources.values()].join('\n')].filter(Boolean).join('\n\n')
  }
  while (bytes(description) > 5000) description = description.slice(0, Math.max(0, description.lastIndexOf('\n'))) || title
  const caption = description.split(/^Sources:?\s*$/m)[0].trim().slice(0, 2200)
  return normalizeDraft({
    accountIds: lastAccounts(dir),
    caption,
    threads: { text: shortText(caption) },
    youtube: { title: title.slice(0, 100), description },
  })
}

/** Keeps only the known fields, each with the right type. */
export function normalizeDraft(input) {
  const draft = input && typeof input === 'object' ? input : {}
  const text = (value) => (typeof value === 'string' ? value : '')
  return {
    video: text(draft.video) || 'renders/final.mp4',
    accountIds: [...new Set((Array.isArray(draft.accountIds) ? draft.accountIds : []).filter((id) => id && typeof id === 'string'))],
    caption: text(draft.caption),
    shareToFeed: draft.shareToFeed !== false,
    // Empty means the caption.
    threads: { text: text(draft.threads?.text) },
    youtube: {
      title: text(draft.youtube?.title),
      description: text(draft.youtube?.description),
      privacyStatus: text(draft.youtube?.privacyStatus) || 'public',
      madeForKids: draft.youtube?.madeForKids === true,
    },
    // Empty means as soon as it is sent.
    scheduledFor: text(draft.scheduledFor),
    timezone: text(draft.timezone) || Intl.DateTimeFormat().resolvedOptions().timeZone,
  }
}

export function readDraft(dir) {
  const saved = readJson(draftFile(dir))
  return { saved: Boolean(saved), draft: saved ? normalizeDraft(saved) : suggestDraft(dir) }
}

export function saveDraft(dir, input) {
  const draft = normalizeDraft(input)
  writeJson(draftFile(dir), draft)
  return draft
}

/** Immria publishes at :02, :17, :32 and :47. Returns the first of those at or after this time. */
export function nextSlot(time) {
  let minute = Math.ceil(new Date(time).getTime() / MINUTE)
  while (minute % 15 !== 2) minute++
  return new Date(minute * MINUTE).toISOString()
}

/** Everything that would stop this draft from being posted. `accounts` is the list from Immria. */
export function checkDraft(dir, draft, accounts) {
  const errors = []
  const chosen = draft.accountIds.map((id) => accounts.find((account) => account.accountId === id))
  const on = (platform) => chosen.some((account) => account?.platform === platform)

  if (!chosen.length) errors.push('Choose at least one account')
  const missing = draft.accountIds.filter((_, i) => !chosen[i])
  if (missing.length) errors.push('Not connected in Immria any more: ' + missing.join(', '))
  const unsupported = chosen.filter((account) => account && !PLATFORMS.includes(account.platform))
  if (unsupported.length)
    errors.push("Immria's API cannot post videos to: " + [...new Set(unsupported.map((a) => a.platform))].join(', '))

  const type = TYPES[extname(draft.video).toLowerCase()]
  const file = statSync(resolve(dir, draft.video), { throwIfNoEntry: false })
  if (!type) errors.push('The video must be an .mp4 or .mov file')
  else if (!file?.isFile() || !file.size) errors.push(`There is no finished video at ${draft.video}`)
  else {
    if (file.size > 500 * MB) errors.push('The video is over 500 MB')
    else if (on('instagram') && file.size > 300 * MB) errors.push('Instagram takes videos up to 300 MB')
    if (on('youtube') && type !== 'video/mp4') errors.push('YouTube needs an .mp4 file')
    const seconds = videoSeconds(resolve(dir, draft.video))
    if (seconds !== null) {
      const long = `This one is ${Math.round(seconds)} seconds`
      if (on('facebook') && (seconds < 3 || seconds > 90)) errors.push(`Facebook Reels must be 3 to 90 seconds. ${long}`)
      if (on('youtube') && seconds > 180) errors.push(`YouTube Shorts can be up to 3 minutes. ${long}`)
      if (on('threads') && seconds > 300) errors.push(`Threads videos can be up to 5 minutes. ${long}`)
    }
  }

  if (on('instagram') && draft.caption.length > 2200) errors.push('The caption is over 2,200 characters')
  if (on('threads')) {
    const text = draft.threads.text.trim() || draft.caption.trim()
    const length = threadsLength(text)
    if (length > THREADS_LENGTH) errors.push(`The text for Threads is ${length} characters, and the most is ${THREADS_LENGTH}`)
    if (new Set(text.match(/(?:https?:\/\/|www\.)\S+/gi)).size > 5) errors.push('Threads allows up to 5 links')
  }
  if (on('youtube')) {
    const { title, description, privacyStatus } = draft.youtube
    if (!title.trim()) errors.push('YouTube needs a title')
    if (title.length > 100) errors.push('The YouTube title is over 100 characters')
    if (bytes(description) > 5000) errors.push('The YouTube description is over 5,000 bytes')
    if (/[<>]/.test(title + description)) errors.push('YouTube does not allow < or > in the title or description')
    if (!PRIVACY.includes(privacyStatus)) errors.push('YouTube visibility must be public, unlisted or private')
  }

  if (draft.scheduledFor) {
    // Without an offset, the time would depend on the computer that reads it.
    if (!/(Z|[+-]\d\d:?\d\d)$/.test(draft.scheduledFor) || Number.isNaN(Date.parse(draft.scheduledFor)))
      errors.push('scheduledFor must be a full time with an offset, such as 2027-01-03T17:02:00-08:00')
    else {
      const wait = Date.parse(nextSlot(draft.scheduledFor)) - Date.now()
      if (wait < 3 * MINUTE) errors.push('The scheduled time has passed or is less than 3 minutes away')
      if (wait > MAX_DAYS_AHEAD * 24 * 60 * MINUTE) errors.push(`Immria can hold a video for up to ${MAX_DAYS_AHEAD} days`)
    }
  }
  return errors
}

// ---------------------------------------------------------------- what was sent

const accountName = ({ platform, username, displayName }) => `${platform} ${username || displayName || ''}`.trim()

/** What a status means for the user. TikTok only takes drafts, so its "success" is not a published video. */
export function statusText({ platform, status }) {
  if (status === 'success') return platform === 'tiktok' ? 'in your TikTok inbox: open TikTok to caption and post it' : 'posted'
  return status === 'unknown' ? 'not known' : status
}

const DEAD = ['failed', 'cancelled', 'deleted']
const WAITING = ['scheduled', 'processing']

export function readLog(dir) {
  const log = readJson(logFile(dir)) ?? []
  const age = (entry) => Date.now() - Date.parse(entry.sentAt)
  return log.map((entry) => {
    // The program stopped halfway. Before "sending", nothing had been posted. After it, nobody knows.
    if (entry.status === 'uploading' && age(entry) > 20 * MINUTE)
      return { ...entry, status: 'failed', error: 'Stopped before anything was posted' }
    if (entry.status === 'sending' && age(entry) > 3 * MINUTE)
      return { ...entry, status: 'unknown', error: 'Stopped while posting. Look in Immria before sending again' }
    return entry
  })
}

function saveEntry(dir, entry) {
  const log = readLog(dir)
  const at = log.findIndex((other) => other.key === entry.key)
  if (at < 0) log.push(entry)
  else if (JSON.stringify(log[at]) === JSON.stringify(entry)) return entry
  else log[at] = entry
  writeJson(logFile(dir), log)
  return entry
}

/** Accounts that already have this video, or will get it. */
export function takenAccounts(log) {
  return log
    .filter((entry) => !DEAD.includes(entry.status))
    .flatMap((entry) => entry.accounts.filter((account) => !DEAD.includes(account.status)))
}

/** How far one video has got in an account set: the newest status that counts, for each account. */
export function setCoverage(set, log) {
  const accounts = set.accounts.map(({ accountId, platform, username, displayName }) => {
    const sent = log
      .filter((entry) => !['cancelled', 'deleted'].includes(entry.status))
      .flatMap((entry) => entry.accounts)
      .filter((account) => account.accountId === accountId)
    // A video that is there stays there, whatever a later attempt did.
    const best = sent.find((account) => account.status === 'success') ??
      sent.findLast((account) => !DEAD.includes(account.status)) ??
      sent.at(-1)
    const supported = PLATFORMS.includes(platform)
    const status = best?.status ?? (supported ? 'missing' : 'unsupported')
    return {
      accountId, platform, username: username || displayName || '', status,
      text: { missing: 'not sent', unsupported: 'post it on the Immria website' }[status] ?? statusText({ platform, status }),
    }
  })
  return {
    setId: set.setId,
    name: set.name,
    total: accounts.length,
    done: accounts.filter((account) => account.status === 'success').length,
    missing: accounts.filter((account) => ['missing', 'failed'].includes(account.status)).map((account) => account.accountId),
    accounts,
  }
}

/** One line about the episode for lists, or null if it was never sent. */
export function uploadSummary(dir) {
  let log
  try {
    log = readLog(dir)
  } catch {
    return null
  }
  const entry = log.findLast((e) => !DEAD.includes(e.status)) ?? log.at(-1)
  return entry ? { status: entry.status, scheduledFor: entry.scheduledFor, sentAt: entry.sentAt } : null
}

const inFlight = new Set()

/** Uploads the video, then posts or schedules it. Records each stage first, so a crash cannot cause a second post. */
export async function send(dir, client, { again = false } = {}) {
  const key = realpathSync(dir)
  if (inFlight.has(key)) throw Error('This video is already being sent')
  inFlight.add(key)
  try {
    const { draft } = readDraft(dir)
    const accounts = await client.accounts()
    const errors = checkDraft(dir, draft, accounts)
    if (errors.length) throw Error(errors.join('. '))
    // Frees accounts whose post has failed since. Without an answer, the log still says what was sent.
    await refresh(dir, client).catch(() => {})

    const chosen = draft.accountIds.map((id) => accounts.find((account) => account.accountId === id))
    const taken = takenAccounts(readLog(dir)).filter((account) => draft.accountIds.includes(account.accountId))
    if (taken.length && !again)
      throw Error(`Already sent to ${[...new Set(taken.map(accountName))].join(', ')}. Leave those out, or cancel the scheduled post first`)

    const scheduledFor = draft.scheduledFor ? nextSlot(draft.scheduledFor) : null
    const video = resolve(dir, draft.video)
    let entry = saveEntry(dir, {
      key: randomUUID(),
      id: null,
      status: 'uploading',
      sentAt: new Date().toISOString(),
      scheduledFor,
      accounts: chosen.map(({ accountId, platform, username, displayName }) => ({
        accountId, platform, username: username || displayName, status: 'uploading', url: null, error: null,
      })),
      video: { file: draft.video, size: statSync(video).size },
      title: draft.youtube.title,
      page: null,
      error: null,
    })
    const update = (status, more = {}) => {
      const each = entry.accounts.map((account) => ({ ...account, status }))
      entry = saveEntry(dir, { ...entry, accounts: each, ...more, status })
      return entry
    }

    let mediaKey
    try {
      mediaKey = await client.upload(video)
    } catch (error) {
      update('failed', { error: error.message })
      throw error
    }

    update('sending')
    let sent
    try {
      sent = await client.post({
        mediaKey,
        mediaName: basename(video),
        mediaSize: entry.video.size,
        accountIds: draft.accountIds,
        caption: draft.caption,
        shareToFeed: draft.shareToFeed,
        ...(draft.threads.text.trim() && chosen.some((account) => account.platform === 'threads') && { threads: draft.threads }),
        ...(chosen.some((account) => account.platform === 'youtube') && { youtube: draft.youtube }),
        ...(scheduledFor && { schedule: { scheduledFor, timezone: draft.timezone, snapToGrid: true } }),
      })
    } catch (error) {
      // A 4xx is a clear no. After anything else, Immria may have posted it and failed to say so.
      const refused = (error.status >= 400 && error.status < 500) || error.status === 503
      const message = refused ? error.message : error.message + '. It may still have been posted: look in Immria before sending again'
      update(refused ? 'failed' : 'unknown', { error: message })
      throw Error(message)
    }
    return update(sent.status, {
      id: sent.scheduleId ?? sent.postId,
      scheduledFor: sent.scheduledFor ?? null,
      page: client.url + sent.redirectUrl,
    })
  } finally {
    inFlight.delete(key)
  }
}

/** Asks Immria about everything that is not settled yet. */
export async function refresh(dir, client) {
  for (const entry of readLog(dir)) {
    if (!entry.id || !WAITING.includes(entry.status)) continue
    const now = entry.scheduledFor ? await client.getSchedule(entry.id) : await client.getPost(entry.id)
    saveEntry(dir, withResult(entry, now))
  }
  return readLog(dir)
}

const withResult = (entry, now) => ({
  ...entry,
  // A schedule says "posted" even if some of its accounts failed.
  status: now.status === 'posted' && now.accounts.some((account) => account.status === 'failed') ? 'partial' : now.status,
  error: now.errorMessage,
  accounts: now.accounts.map(({ accountId, platform, username, status, url, error }) => ({
    accountId, platform, username, status, url, error,
  })),
})

export async function cancel(dir, client, id) {
  const entry = readLog(dir).find((e) => e.status === 'scheduled' && (!id || e.id === id))
  if (!entry) throw Error('There is no scheduled post to cancel')
  return saveEntry(dir, withResult(entry, await client.cancelSchedule(entry.id)))
}

// ---------------------------------------------------------------- command line


/** A folder, or the number of an episode in the series you are in. */
export function findFolder(name = '.') {
  if (existsSync(name) && statSync(name).isDirectory()) return name
  if (/^\d+$/.test(name) && existsSync('episodes')) {
    const found = readdirSync('episodes').filter((folder) => {
      const number = /^\d{4}-\d\d-\d\d-.+-(\d{3,})$/.exec(folder)?.[1] ?? /^(\d{3,})-/.exec(folder)?.[1]
      return Number(number) === Number(name)
    })
    if (found.length === 1) return join('episodes', found[0])
  }
  throw Error(`No folder or episode '${name}'`)
}

function printCoverage(sets, log) {
  for (const set of sets.map((each) => setCoverage(each, log))) {
    console.log(`Set "${set.name}": ${set.done} of ${set.total}`)
    for (const account of set.accounts) console.log(`  ${accountName(account)}: ${account.text}`)
  }
}

function printLog(log) {
  if (!log.length) return console.log('Never sent')
  for (const entry of log) {
    const when = entry.scheduledFor ? 'for ' + new Date(entry.scheduledFor).toLocaleString() : 'on ' + new Date(entry.sentAt).toLocaleString()
    console.log(`${entry.status.toUpperCase()}  ${when}${entry.error ? '\n  ' + entry.error : ''}`)
    for (const account of entry.accounts)
      console.log(`  ${accountName(account)}: ${[statusText(account), account.url, account.error].filter(Boolean).join('  ')}`)
    if (entry.page) console.log('  ' + entry.page)
  }
}

const USAGE = `immria.mjs accounts          accounts and account sets connected in Immria
immria.mjs draft  FOLDER     write upload.json if there is none, and show it
immria.mjs check  FOLDER     show exactly what would be posted. Sends nothing
immria.mjs send   FOLDER --yes [--again]   post it, or schedule it if scheduledFor is set
immria.mjs status FOLDER     ask Immria what happened, and which accounts of each set are done
immria.mjs cancel FOLDER     cancel the scheduled post

FOLDER holds upload.json. In a skate shorts series, an episode number works too.
Needs IMMRIA_API_TOKEN, and IMMRIA_API_URL if it is not https://immria.com, in the environment or .env.local.`

async function main([command, ...rest]) {
  const flags = rest.filter((arg) => arg.startsWith('--'))
  const unknown = flags.find((flag) => !['--yes', '--again'].includes(flag))
  if (unknown) throw Error('Unknown option ' + unknown)
  if (!command || command === 'help') return console.log(USAGE)
  const client = createClient(loadConfig())

  if (command === 'accounts') {
    const [accounts, sets] = await Promise.all([client.accounts(), client.accountSets()])
    for (const account of accounts)
      console.log(`${account.accountId}  ${accountName(account)}${PLATFORMS.includes(account.platform) ? '' : '  (not available here)'}`)
    for (const set of sets) console.log(`Set "${set.name}": ${set.accountIds.join(', ')}`)
    return
  }
  if (!['draft', 'check', 'send', 'status', 'cancel'].includes(command)) throw Error(`Unknown command '${command}'\n${USAGE}`)

  const dir = findFolder(rest.find((arg) => !arg.startsWith('--')))
  if (command === 'status') {
    const log = await refresh(dir, client)
    printLog(log)
    return printCoverage(await client.accountSets(), log)
  }
  if (command === 'cancel') return printLog([await cancel(dir, client)])
  const { saved, draft } = readDraft(dir)
  if (command === 'draft') {
    if (!saved) saveDraft(dir, draft)
    console.log(JSON.stringify(draft, null, 2))
    return console.log(`${saved ? 'Already there' : 'Written'}: ${draftFile(dir)}`)
  }

  const accounts = await client.accounts()
  const errors = checkDraft(dir, draft, accounts)
  const chosen = draft.accountIds.map((id) => accounts.find((account) => account.accountId === id) ?? { platform: id })
  const { youtube } = draft
  console.log(`Video     ${draft.video}
Accounts  ${chosen.map(accountName).join(', ') || 'none'}
When      ${draft.scheduledFor && !errors.length ? new Date(nextSlot(draft.scheduledFor)).toLocaleString([], { timeZone: draft.timezone, timeZoneName: 'short' }) : draft.scheduledFor || 'as soon as it is sent'}
YouTube   ${youtube.title} (${youtube.privacyStatus}${youtube.madeForKids ? ', made for kids' : ''})

Description for YouTube:
${youtube.description}

Caption for Instagram and Facebook:
${draft.caption}

Text for Threads:
${draft.threads.text.trim() || '(the caption)'}
`)
  if (errors.length) throw Error(errors.join('\nerror: '))
  const taken = takenAccounts(readLog(dir)).filter((account) => draft.accountIds.includes(account.accountId))
  if (taken.length) console.log('Already sent to: ' + taken.map(accountName).join(', '))
  if (command === 'check') return console.log('Ready. Nothing was sent.')
  if (!flags.includes('--yes')) return console.log('Nothing was sent. Once the user has agreed to exactly this, add --yes')

  await send(dir, client, { again: flags.includes('--again') })
  let log = readLog(dir)
  for (let tries = 0; tries < 30 && log.at(-1).status === 'processing'; tries++) {
    await new Promise((done) => setTimeout(done, 6000))
    log = await refresh(dir, client)
  }
  printLog(log.slice(-1))
  if (DEAD.includes(log.at(-1).status)) process.exitCode = 1
}

if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url))
  main(process.argv.slice(2)).catch((error) => {
    console.error('error: ' + error.message)
    process.exitCode = 1
  })
