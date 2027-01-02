import { createReadStream, existsSync, readdirSync, readFileSync, realpathSync, statSync, watch } from 'node:fs'
import { basename, extname, join, resolve } from 'node:path'
import { uploadSummary } from '../skills/video/immria-uploads/scripts/immria.mjs'

const DATED = /^(\d{4}-\d{2}-\d{2})-([a-z0-9-]+)-(\d{3,})$/
const NUMBERED = /^(\d{3,})-([a-z0-9-]+)$/
export const SAFE_SEGMENT = /^[a-zA-Z0-9._-]+$/

const MIME = {
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
  '.mov': 'video/quicktime',
  '.wav': 'audio/wav',
  '.mp3': 'audio/mpeg',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.srt': 'text/plain; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.md': 'text/markdown; charset=utf-8',
}

export function parseEpisodeName(name) {
  let m = DATED.exec(name)
  if (m) return { number: Number(m[3]), date: m[1], slug: m[2] }
  m = NUMBERED.exec(name)
  if (m) return { number: Number(m[1]), date: null, slug: m[2] }
  return { number: null, date: null, slug: name }
}

function episodeOrder(a, b) {
  const an = a.number ?? Number.MAX_SAFE_INTEGER
  const bn = b.number ?? Number.MAX_SAFE_INTEGER
  return an - bn || a.id.localeCompare(b.id)
}

function readJsonSafe(path) {
  try {
    return JSON.parse(readFileSync(path, 'utf8'))
  } catch {
    return null
  }
}

function statSafe(path) {
  try {
    return statSync(path)
  } catch {
    return null
  }
}

function listFiles(dir) {
  try {
    return readdirSync(dir).sort()
  } catch {
    return []
  }
}

function parseCsv(text) {
  const lines = text.replaceAll('\r\n', '\n').split('\n').filter((l) => l.trim())
  if (lines.length < 2) return []
  const parseRow = (line) => {
    const out = []
    let cur = ''
    let quoted = false
    for (let i = 0; i < line.length; i++) {
      const ch = line[i]
      if (quoted) {
        if (ch === '"' && line[i + 1] === '"') {
          cur += '"'
          i++
        } else if (ch === '"') quoted = false
        else cur += ch
      } else if (ch === '"') quoted = true
      else if (ch === ',') {
        out.push(cur)
        cur = ''
      } else cur += ch
    }
    out.push(cur)
    return out
  }
  const headers = parseRow(lines[0])
  return lines.slice(1).map((line) => {
    const cols = parseRow(line)
    return Object.fromEntries(headers.map((h, i) => [h, cols[i] ?? '']))
  })
}

function mediaUrl(seriesId, relPath, mtimeMs) {
  const encoded = relPath
    .split('/')
    .map((part) => encodeURIComponent(part))
    .join('/')
  return `/__stories/media/${encodeURIComponent(seriesId)}/${encoded}?v=${Math.round(mtimeMs)}`
}

function mediaInfo(seriesId, seriesDir, relPath) {
  const st = statSafe(join(seriesDir, relPath))
  if (!st?.isFile()) return null
  return {
    name: basename(relPath),
    path: relPath,
    size: st.size,
    mtimeMs: Math.round(st.mtimeMs),
    url: mediaUrl(seriesId, relPath, st.mtimeMs),
  }
}

function drawnShots(scenesPath) {
  try {
    const text = readFileSync(scenesPath, 'utf8').replace(/^\s*\/\/.*$/gm, '')
    return [...new Set([...text.matchAll(/\bscene\(\s*(\d+)\s*,/g)].map((m) => Number(m[1])))].sort(
      (a, b) => a - b,
    )
  } catch {
    return []
  }
}

function wordCount(text) {
  return (String(text || '').match(/[\p{L}\p{N}]+(?:['’][\p{L}\p{N}]+)*/gu) ?? []).length
}

function readRenderLog(epDir) {
  const path = join(epDir, 'render-log.csv')
  if (!existsSync(path)) return []
  try {
    return parseCsv(readFileSync(path, 'utf8')).map((row) => ({
      when: row.when || '',
      renderer: row.renderer || '',
      style: row.style || '',
      shots: row.shots || '',
      scale: row.scale ? Number(row.scale) : null,
      renderSeconds: row.render_seconds ? Number(row.render_seconds) : 0,
    }))
  } catch {
    return []
  }
}

function scanEpisode(seriesId, seriesDir, seriesData, epName, includeDetail = false) {
  const epDir = join(seriesDir, 'episodes', epName)
  const epPath = join(epDir, 'episode.json')
  const ep = readJsonSafe(epPath)
  if (!ep) return null

  const parsed = parseEpisodeName(epName)
  const rel = (sub) => `episodes/${epName}/${sub}`
  const timing = readJsonSafe(join(epDir, 'timing.json'))
  const renderLog = readRenderLog(epDir)
  const drawn = drawnShots(join(epDir, 'scenes.js'))

  const finalVideo = mediaInfo(seriesId, seriesDir, rel('renders/final.mp4'))
  const draftVideo = mediaInfo(seriesId, seriesDir, rel('renders/draft/final.mp4'))
  const voiceAudio = mediaInfo(seriesId, seriesDir, rel('audio/voice.wav'))

  const rendersDir = join(epDir, 'renders')
  const contactSheets = listFiles(rendersDir)
    .filter((f) => /\.(jpe?g|png|webp)$/i.test(f))
    .map((f) => mediaInfo(seriesId, seriesDir, rel(`renders/${f}`)))
    .filter(Boolean)

  const shotClips = []
  for (const [kind, sub] of [
    ['full', 'renders/shots'],
    ['draft', 'renders/draft/shots'],
  ]) {
    for (const f of listFiles(join(epDir, sub))) {
      const m = /^shot(\d+)\.mp4$/i.exec(f)
      if (!m) continue
      const info = mediaInfo(seriesId, seriesDir, rel(`${sub}/${f}`))
      if (info) shotClips.push({ n: Number(m[1]), kind, ...info })
    }
  }

  const shots = Array.isArray(ep.shots) ? ep.shots : []
  const claims = Array.isArray(ep.claims) ? ep.claims : []
  const sources = new Set(
    claims.flatMap((c) => (c.status === 'cut' ? [] : (c.sources || []).map((s) => s.url).filter(Boolean))),
  )

  const wps = Number(seriesData.words_per_second) || 2.3
  const estimatedSeconds =
    shots.length > 0
      ? Math.round(shots.reduce((sum, s) => sum + Math.max(1, wordCount(s.narration)), 0) / wps)
      : 0
  const durationSeconds =
    typeof timing?.total === 'number' && Number.isFinite(timing.total)
      ? Math.round(timing.total * 10) / 10
      : estimatedSeconds

  const hasClaims = claims.some((c) => String(c.text || '').trim())
  const hasShots = shots.some((s) => String(s.narration || '').trim())
  const scriptApproved = Boolean(ep.script_approved)
  const hasVoice = Boolean(voiceAudio) || Boolean(timing?.measured)
  const hasScenes =
    drawn.length > 0 ||
    shots.some((s) => s.approved_take && s.status === 'done') ||
    contactSheets.length > 0
  const hasDraft = Boolean(draftVideo)
  const hasFinal = Boolean(finalVideo)
  const published = ep.status === 'published'

  const checks = [
    { id: 'research', label: 'Research', done: hasClaims },
    { id: 'script', label: 'Script', done: hasShots },
    { id: 'approved', label: 'Approved', done: scriptApproved },
    { id: 'voice', label: 'Voice', done: hasVoice },
    { id: 'scenes', label: 'Scenes', done: hasScenes },
    { id: 'draft', label: 'Draft', done: hasDraft },
    { id: 'final', label: 'Final', done: hasFinal },
  ]
  const completedSteps = checks.filter((c) => c.done).length
  const stage = published
    ? 'Published'
    : hasFinal
      ? 'Final rendered'
      : hasDraft
        ? 'Draft ready'
        : hasScenes
          ? 'Scenes drawn'
          : hasVoice
            ? 'Voice recorded'
            : scriptApproved
              ? 'Script approved'
              : hasShots
                ? 'Scripted'
                : 'Research'

  const mtimes = [
    statSafe(epPath)?.mtimeMs ?? 0,
    statSafe(join(epDir, 'scenes.js'))?.mtimeMs ?? 0,
    statSafe(join(epDir, 'timing.json'))?.mtimeMs ?? 0,
    finalVideo?.mtimeMs ?? 0,
    draftVideo?.mtimeMs ?? 0,
    voiceAudio?.mtimeMs ?? 0,
    ...contactSheets.map((c) => c.mtimeMs),
  ]
  const updatedAt = Math.round(Math.max(0, ...mtimes))
  const renderSeconds = Math.round(renderLog.reduce((sum, r) => sum + (r.renderSeconds || 0), 0))
  const skaters = Array.isArray(ep.skaters) ? ep.skaters : []
  const realPeople = Array.isArray(ep.real_people) ? ep.real_people : []

  const summary = {
    id: epName,
    number: parsed.number,
    date: parsed.date,
    slug: parsed.slug,
    title: ep.title || epName,
    format: ep.format || '',
    status: ep.status || 'research',
    stage,
    style: ep.style || seriesData.style || 'paper-cutout',
    batchId: ep.batch_id || '',
    scriptApproved,
    realPeople,
    skaters,
    shotsCount: shots.length,
    drawnCount: drawn.length,
    claimsCount: claims.filter((c) => c.status !== 'cut' && String(c.text || '').trim()).length,
    sourcesCount: sources.size,
    durationSeconds,
    timingMeasured: Boolean(timing?.measured),
    renderSeconds,
    updatedAt,
    checks,
    completedSteps,
    upload: uploadSummary(epDir),
    media: {
      finalVideo,
      draftVideo,
      voiceAudio,
      contactSheets,
      shotClipsCount: shotClips.length,
    },
  }

  if (!includeDetail) return summary

  const timingByShot = new Map((timing?.shots || []).map((s) => [s.n, s]))
  const detailedShots = shots.map((s) => {
    const t = timingByShot.get(s.n)
    const clipFull = shotClips.find((c) => c.n === s.n && c.kind === 'full') || null
    const clipDraft = shotClips.find((c) => c.n === s.n && c.kind === 'draft') || null
    const madeBy =
      s.status === 'done' && s.approved_take
        ? 'approved take'
        : drawn.includes(s.n)
          ? 'scenes.js'
          : s.scene
            ? `template:${s.scene.template || 'scene'}`
            : 'brief card'
    return {
      n: s.n,
      route: s.route === 'animation' ? 'motion-2d' : s.route || 'motion-2d',
      status: s.status || 'todo',
      madeBy,
      narration: s.narration || '',
      camera: s.camera || '',
      action: s.action || '',
      setting: s.setting || '',
      sound: s.sound || '',
      claims: Array.isArray(s.claims) ? s.claims : [],
      start: typeof t?.start === 'number' ? Math.round(t.start * 100) / 100 : null,
      end: typeof t?.end === 'number' ? Math.round(t.end * 100) / 100 : null,
      clipFull,
      clipDraft,
    }
  })

  return {
    ...summary,
    hookPattern: ep.hook_pattern || '',
    claims: claims.map((c) => ({
      id: c.id || '',
      text: c.text || '',
      status: c.status || '',
      note: c.note || '',
      sources: Array.isArray(c.sources) ? c.sources.filter((s) => s && (s.url || s.title)) : [],
    })),
    shots: detailedShots,
    renderLog,
    media: {
      ...summary.media,
      shotClips,
    },
  }
}

function scanSeries(storiesDir, seriesId) {
  const seriesDir = join(storiesDir, seriesId)
  const serPath = join(seriesDir, 'series.json')
  const ser = readJsonSafe(serPath)
  if (!ser) return null

  const skatersObj = ser.skaters && typeof ser.skaters === 'object' ? ser.skaters : {}
  const refFiles = listFiles(join(seriesDir, 'reference')).filter((f) => /\.(png|jpe?g|webp)$/i.test(f))
  const refMap = new Map(
    refFiles.map((f) => {
      const id = f.replace(/\.[^.]+$/, '')
      return [id, mediaInfo(seriesId, seriesDir, `reference/${f}`)]
    }),
  )

  const sheets = []
  if (refMap.has('host')) {
    sheets.push({
      id: 'host',
      kind: 'host',
      name: ser.host?.name || 'Host',
      era: 'Series host',
      description: ser.host?.description || '',
      approved: Boolean(ser.approved),
      image: refMap.get('host'),
    })
  }
  for (const [id, sk] of Object.entries(skatersObj)) {
    sheets.push({
      id,
      kind: 'skater',
      name: sk?.name || id,
      era: sk?.era || '',
      stance: sk?.stance || '',
      description: sk?.description || '',
      sources: Array.isArray(sk?.sources) ? sk.sources.filter((s) => s && s.url) : [],
      approved: Boolean(sk?.approved),
      image: refMap.get(id) || null,
    })
  }
  for (const [id, image] of refMap.entries()) {
    if (id === 'host' || id in skatersObj) continue
    sheets.push({
      id,
      kind: 'other',
      name: id,
      era: 'Supporting sheet',
      description: '',
      approved: Boolean(ser.approved),
      image,
    })
  }

  const episodes = listFiles(join(seriesDir, 'episodes'))
    .map((name) => scanEpisode(seriesId, seriesDir, ser, name, false))
    .filter(Boolean)
    .sort(episodeOrder)

  const byBatch = new Map()
  for (const ep of episodes) {
    if (!ep.batchId) continue
    const list = byBatch.get(ep.batchId) ?? []
    list.push(ep)
    byBatch.set(ep.batchId, list)
  }
  const multiPartSets = []
  for (const [batchId, group] of byBatch.entries()) {
    if (group.length < 2) continue
    group.forEach((ep, idx) => {
      ep.part = { batchId, index: idx + 1, total: group.length }
    })
    multiPartSets.push({
      batchId,
      total: group.length,
      finalCount: group.filter((e) => Boolean(e.media.finalVideo)).length,
      draftCount: group.filter((e) => Boolean(e.media.draftVideo)).length,
      totalDurationSeconds: Math.round(group.reduce((s, e) => s + (e.durationSeconds || 0), 0)),
      episodeIds: group.map((e) => e.id),
    })
  }
  for (const ep of episodes) {
    if (!('part' in ep)) ep.part = null
  }

  const updatedAt = Math.round(
    Math.max(
      statSafe(serPath)?.mtimeMs ?? 0,
      ...sheets.map((s) => s.image?.mtimeMs ?? 0),
      ...episodes.map((e) => e.updatedAt),
    ),
  )

  return {
    id: seriesId,
    name: ser.name || seriesId,
    style: ser.style || 'paper-cutout',
    look: ser.look || '',
    palette: ser.palette || '',
    approved: Boolean(ser.approved),
    host: ser.host || null,
    voice: ser.voice || '',
    voiceModel: ser.voice_model || null,
    skaters: skatersObj,
    sheets,
    multiPartSets,
    episodes,
    updatedAt,
  }
}

export function scanStories(storiesDir) {
  const root = resolve(storiesDir)
  if (!existsSync(root)) return { storiesDir: root, generatedAt: Date.now(), series: [] }
  const series = listFiles(root)
    .filter((name) => SAFE_SEGMENT.test(name) && existsSync(join(root, name, 'series.json')))
    .map((name) => scanSeries(root, name))
    .filter(Boolean)
  return { storiesDir: root, generatedAt: Date.now(), series }
}

export function readEpisodeDetail(storiesDir, seriesId, episodeId) {
  if (!SAFE_SEGMENT.test(seriesId) || !SAFE_SEGMENT.test(episodeId)) return null
  const root = resolve(storiesDir)
  const seriesDir = join(root, seriesId)
  const ser = readJsonSafe(join(seriesDir, 'series.json'))
  if (!ser) return null
  const episode = scanEpisode(seriesId, seriesDir, ser, episodeId, true)
  if (!episode) return null
  const series = scanSeries(root, seriesId)
  const matching = series?.episodes.find((e) => e.id === episodeId)
  episode.part = matching?.part ?? null
  const parts =
    episode.part && series
      ? series.episodes
          .filter((e) => e.batchId === episode.part.batchId)
          .map((e) => ({
            id: e.id,
            number: e.number,
            title: e.title,
            format: e.format,
            stage: e.stage,
            partIndex: e.part?.index ?? 1,
            hasDraft: Boolean(e.media.draftVideo),
            hasFinal: Boolean(e.media.finalVideo),
          }))
      : []
  return {
    series: series
      ? {
          id: series.id,
          name: series.name,
          style: series.style,
          approved: series.approved,
          host: series.host,
          sheets: series.sheets,
        }
      : null,
    parts,
    episode,
  }
}

function safeMediaPath(storiesDir, rawRel) {
  const root = resolve(storiesDir)
  if (!existsSync(root)) return null
  const parts = rawRel.split('/').filter(Boolean)
  if (parts.length < 2) return null
  for (const part of parts) {
    if (part === '.' || part === '..' || part.includes('\0') || part.includes('\\')) return null
  }
  const candidate = resolve(root, ...parts)
  const realRoot = realpathSync(root)
  if (!existsSync(candidate)) return null
  const realFile = realpathSync(candidate)
  if (realFile !== realRoot && !realFile.startsWith(realRoot + '/')) return null
  const mime = MIME[extname(realFile).toLowerCase()]
  if (!mime) return null
  return { file: realFile, mime }
}

function serveMedia(req, res, file, mime) {
  const st = statSafe(file)
  if (!st?.isFile()) {
    res.statusCode = 404
    res.end('Not found')
    return
  }
  const range = req.headers.range
  res.setHeader('Content-Type', mime)
  res.setHeader('Accept-Ranges', 'bytes')
  res.setHeader('Cache-Control', 'no-cache')

  if (range) {
    const m = /^bytes=(\d*)-(\d*)$/.exec(range)
    if (!m) {
      res.statusCode = 416
      res.setHeader('Content-Range', `bytes */${st.size}`)
      res.end()
      return
    }
    const start = m[1] ? Number(m[1]) : Math.max(0, st.size - Number(m[2]))
    const end = m[2] ? Math.min(st.size - 1, Number(m[2])) : st.size - 1
    if (start > end || start >= st.size || start < 0) {
      res.statusCode = 416
      res.setHeader('Content-Range', `bytes */${st.size}`)
      res.end()
      return
    }
    res.statusCode = 206
    res.setHeader('Content-Range', `bytes ${start}-${end}/${st.size}`)
    res.setHeader('Content-Length', String(end - start + 1))
    if (req.method === 'HEAD') return res.end()
    createReadStream(file, { start, end }).pipe(res)
    return
  }

  res.statusCode = 200
  res.setHeader('Content-Length', String(st.size))
  if (req.method === 'HEAD') return res.end()
  createReadStream(file).pipe(res)
}

export function sendJson(res, status, data) {
  res.statusCode = status
  res.setHeader('Content-Type', 'application/json; charset=utf-8')
  res.setHeader('Cache-Control', 'no-store')
  res.end(JSON.stringify(data))
}

export function storiesMiddleware(storiesDir) {
  return (req, res, next) => {
    if (!req.url?.startsWith('/__stories/')) return next()
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      res.statusCode = 405
      res.end('Method not allowed')
      return
    }
    const url = new URL(req.url, 'http://localhost')
    const pathname = url.pathname

    if (pathname === '/__stories/api' || pathname === '/__stories/api/') {
      return sendJson(res, 200, scanStories(storiesDir))
    }

    const epMatch = /^\/__stories\/api\/([^/]+)\/([^/]+)$/.exec(pathname)
    if (epMatch) {
      let seriesId, episodeId
      try {
        seriesId = decodeURIComponent(epMatch[1])
        episodeId = decodeURIComponent(epMatch[2])
      } catch {
        return sendJson(res, 400, { error: 'Invalid path' })
      }
      const detail = readEpisodeDetail(storiesDir, seriesId, episodeId)
      if (!detail) return sendJson(res, 404, { error: 'Episode not found' })
      return sendJson(res, 200, detail)
    }

    if (pathname.startsWith('/__stories/media/')) {
      let rel
      try {
        rel = pathname
          .slice('/__stories/media/'.length)
          .split('/')
          .map((part) => decodeURIComponent(part))
          .join('/')
      } catch {
        res.statusCode = 400
        res.end('Invalid path')
        return
      }
      const found = safeMediaPath(storiesDir, rel)
      if (!found) {
        res.statusCode = 404
        res.end('Not found')
        return
      }
      return serveMedia(req, res, found.file, found.mime)
    }

    res.statusCode = 404
    res.end('Not found')
  }
}

export function localStoriesPlugin(storiesDir) {
  return {
    name: 'osco-local-stories',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use(storiesMiddleware(storiesDir))
      const root = resolve(storiesDir)
      if (!existsSync(root)) return
      let timer = null
      let watcher = null
      try {
        watcher = watch(root, { recursive: true }, () => {
          clearTimeout(timer)
          timer = setTimeout(() => {
            server.ws.send({ type: 'custom', event: 'osco:stories-changed', data: { at: Date.now() } })
          }, 250)
        })
      } catch {
        // Recursive fs.watch may not be available on every filesystem; the UI still has a Refresh button.
      }
      server.httpServer?.once('close', () => {
        clearTimeout(timer)
        watcher?.close()
      })
    },
  }
}
