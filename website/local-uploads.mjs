// Lets the local stories viewer post through Immria. The token stays in this process and never reaches the page.
import { existsSync, readdirSync } from 'node:fs'
import { join, resolve } from 'node:path'
import {
  PLATFORMS,
  cancel,
  checkDraft,
  createClient,
  loadConfig,
  readDraft,
  readLog,
  refresh,
  saveDraft,
  send,
  setCoverage,
  statusText,
  takenAccounts,
} from '../skills/video/immria-uploads/scripts/immria.mjs'
import { SAFE_SEGMENT, sendJson } from './local-stories.mjs'

const LOCAL_HOST = /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/
const MAX_BODY = 100_000
const ACCOUNTS_MS = 60_000

/** Only this computer's own viewer may post: not another website open in the browser, nor another device. */
function refusal(req) {
  const { host = '', origin } = req.headers
  if (!LOCAL_HOST.test(host)) return 'Open the viewer on localhost to use uploads'
  if (origin && origin !== 'http://' + host) return 'This request came from another website'
  if (req.method !== 'GET' && !/^application\/json\b/.test(req.headers['content-type'] ?? '')) return 'Send JSON'
  return ''
}

async function readBody(req) {
  const chunks = []
  let size = 0
  for await (const chunk of req) {
    size += chunk.length
    if (size > MAX_BODY) throw Error('That is too much text')
    chunks.push(chunk)
  }
  return size ? JSON.parse(Buffer.concat(chunks).toString('utf8')) : {}
}

export function uploadsMiddleware(storiesDir, envFile) {
  const root = resolve(storiesDir)
  let known = { at: 0, key: '', accounts: [], accountSets: [] }

  /** Read every time, so adding the token needs no restart. */
  const connect = () => createClient(loadConfig({ file: envFile }))

  async function connection(client, fresh) {
    if (!client.connected) return { connected: false, url: client.url, error: '', accounts: [], accountSets: [] }
    if (fresh || known.key !== client.url || Date.now() - known.at > ACCOUNTS_MS) {
      try {
        const [accounts, accountSets] = await Promise.all([client.accounts(), client.accountSets()])
        known = { at: Date.now(), key: client.url, accounts, accountSets }
      } catch (error) {
        return { connected: false, url: client.url, error: error.message, accounts: [], accountSets: [] }
      }
    }
    const usable = (account) => PLATFORMS.includes(account.platform)
    return {
      connected: true,
      url: client.url,
      error: '',
      accounts: known.accounts.filter(usable),
      accountSets: known.accountSets
        .map(({ setId, name, accounts }) => ({ setId, name, accountIds: accounts.filter(usable).map((a) => a.accountId) }))
        .filter((set) => set.accountIds.length),
    }
  }

  async function view(dir, client, { fresh = false, error = '' } = {}) {
    const immria = await connection(client, fresh)
    const { saved, draft } = readDraft(dir)
    const log = readLog(dir)
    return {
      immria,
      saved,
      draft,
      problems: immria.connected ? checkDraft(dir, draft, immria.accounts) : [],
      coverage: immria.connected ? known.accountSets.map((set) => setCoverage(set, log)) : [],
      taken: [...new Set(takenAccounts(log).map((account) => account.accountId))],
      log: log
        .map((entry) => ({ ...entry, accounts: entry.accounts.map((a) => ({ ...a, text: statusText(a) })) }))
        .reverse(),
      error,
    }
  }

  /** For the list: each episode that was sent, with the account sets it has reached. */
  async function seriesCoverage(seriesDir, client) {
    const { connected } = await connection(client, false)
    const episodes = {}
    for (const name of connected ? readdirSync(join(seriesDir, 'episodes')) : []) {
      const dir = join(seriesDir, 'episodes', name)
      if (!existsSync(join(dir, 'upload-log.json'))) continue
      const log = readLog(dir)
      const sent = new Set(log.flatMap((entry) => entry.accounts.map((account) => account.accountId)))
      episodes[name] = known.accountSets
        .filter((set) => set.accounts.some((account) => sent.has(account.accountId)))
        .map((set) => setCoverage(set, log))
    }
    return { episodes }
  }

  const actions = {
    async save(dir, client, { draft }) {
      if (!draft || typeof draft !== 'object') throw Error('There is no draft to save')
      // The page cannot choose which file is sent.
      saveDraft(dir, { ...draft, video: readDraft(dir).draft.video })
    },
    async send(dir, client, body) {
      await actions.save(dir, client, body)
      await send(dir, client, { again: body.again === true })
    },
    refresh,
    cancel: (dir, client, { id }) => cancel(dir, client, String(id ?? '')),
  }

  return async (req, res, next) => {
    if (!req.url?.startsWith('/__uploads/')) return next()
    const refused = refusal(req)
    if (refused) return sendJson(res, 403, { error: refused })

    const { pathname, searchParams } = new URL(req.url, 'http://localhost')
    const series = /^\/__uploads\/([^/]+)$/.exec(pathname)?.[1]
    if (series && req.method === 'GET') {
      const seriesDir = join(root, series)
      if (!SAFE_SEGMENT.test(series) || /^\.+$/.test(series) || !existsSync(join(seriesDir, 'episodes')))
        return sendJson(res, 404, { error: 'Series not found' })
      try {
        return sendJson(res, 200, await seriesCoverage(seriesDir, connect()))
      } catch (error) {
        return sendJson(res, 500, { error: error.message })
      }
    }

    const [, seriesId, episodeId, action] = /^\/__uploads\/([^/]+)\/([^/]+)(?:\/([a-z]+))?$/.exec(pathname) ?? []
    const named = [seriesId, episodeId].every((part) => part && SAFE_SEGMENT.test(part) && !/^\.+$/.test(part))
    const dir = named && join(root, seriesId, 'episodes', episodeId)
    if (!dir || !existsSync(join(dir, 'episode.json'))) return sendJson(res, 404, { error: 'Episode not found' })

    try {
      const client = connect()
      if (req.method === 'GET' && !action)
        return sendJson(res, 200, await view(dir, client, { fresh: searchParams.has('fresh') }))
      if (req.method !== 'POST' || !Object.hasOwn(actions, action)) return sendJson(res, 405, { error: 'Method not allowed' })

      let error = ''
      try {
        await actions[action](dir, client, await readBody(req))
      } catch (problem) {
        error = problem.message
      }
      return sendJson(res, error ? 400 : 200, await view(dir, client, { error }))
    } catch (error) {
      return sendJson(res, 500, { error: error.message })
    }
  }
}

export function localUploadsPlugin(storiesDir, envFile) {
  return {
    name: 'osco-local-uploads',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use(uploadsMiddleware(storiesDir, envFile))
    },
  }
}
