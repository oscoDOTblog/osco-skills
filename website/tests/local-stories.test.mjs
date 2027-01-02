import { test } from 'node:test'
import assert from 'node:assert/strict'
import { EventEmitter } from 'node:events'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import {
  localStoriesPlugin,
  parseEpisodeName,
  readEpisodeDetail,
  scanStories,
  storiesMiddleware,
} from '../local-stories.mjs'

function makeFixture(t) {
  const root = mkdtempSync(join(tmpdir(), 'osco-local-stories-'))
  t.after(() => rmSync(root, { recursive: true, force: true }))

  const seriesDir = join(root, 'shorts-skate')
  mkdirSync(join(seriesDir, 'reference'), { recursive: true })
  writeFileSync(
    join(seriesDir, 'series.json'),
    JSON.stringify({
      name: 'Shorts Skate',
      style: 'zine-newsprint',
      look: '1970s skate-zine newsprint',
      approved: true,
      words_per_second: 2.3,
      host: { name: 'Ousi', description: 'stylized skater' },
      skaters: {
        'tony-hawk-1999': {
          name: 'Tony Hawk',
          era: '1999 X Games',
          stance: 'goofy',
          description: 'tall lanky skater with plain helmet and pads',
          sources: [{ title: '1999 footage', url: 'https://example.com/hawk-99' }],
          approved: true,
        },
      },
    }),
  )
  writeFileSync(join(seriesDir, 'reference/host.png'), 'PNGHOST')
  writeFileSync(join(seriesDir, 'reference/tony-hawk-1999.png'), 'PNGHAWK')

  // Legacy episode (number-first)
  const ep1 = join(seriesDir, 'episodes/001-the-kicktail')
  mkdirSync(join(ep1, 'renders/draft/shots'), { recursive: true })
  mkdirSync(join(ep1, 'audio'), { recursive: true })
  writeFileSync(
    join(ep1, 'episode.json'),
    JSON.stringify({
      id: '001-the-kicktail',
      title: 'The bend that reshaped skateboarding',
      format: 'origin-story',
      status: 'scripted',
      script_approved: true,
      batch_id: 'kicktail-01',
      real_people: ['Larry Stevenson'],
      claims: [
        {
          id: 'c1',
          text: 'Makaha was founded in 1963.',
          status: 'verified',
          sources: [{ title: 'LA Times', url: 'https://example.com/lat' }],
        },
      ],
      shots: [
        {
          n: 1,
          route: 'motion-2d',
          narration: 'Boards used to be completely flat.',
          camera: 'Wide',
          action: 'Ousi holds a flat board',
          setting: 'Workshop',
          claims: ['c1'],
        },
      ],
    }),
  )
  writeFileSync(join(ep1, 'scenes.js'), 'scene(1,(t,g)=>{})\n')
  writeFileSync(
    join(ep1, 'timing.json'),
    JSON.stringify({ measured: true, total: 42.5, shots: [{ n: 1, start: 0, end: 42.5 }] }),
  )
  writeFileSync(join(ep1, 'audio/voice.wav'), 'RIFFVOICE')
  writeFileSync(join(ep1, 'renders/frames.jpg'), 'JPGFRAMES')
  writeFileSync(join(ep1, 'renders/draft/final.mp4'), '0123456789ABCDEF')
  writeFileSync(join(ep1, 'renders/draft/shots/shot01.mp4'), 'SHOT1')
  writeFileSync(
    join(ep1, 'render-log.csv'),
    'when,renderer,style,shots,scale,render_seconds\n2027-01-01T18:24:19,film,zine-newsprint,1,0.5,37.6\n',
  )

  // Second part of the same multi-part batch (dated folder)
  const ep2 = join(seriesDir, 'episodes/2027-01-01-the-kicktail-patent-war-002')
  mkdirSync(join(ep2, 'renders'), { recursive: true })
  writeFileSync(
    join(ep2, 'episode.json'),
    JSON.stringify({
      id: '2027-01-01-the-kicktail-patent-war-002',
      title: 'Two courts split over the kicktail',
      format: 'business-twist',
      status: 'packaged',
      script_approved: true,
      batch_id: 'kicktail-01',
      real_people: ['Larry Stevenson'],
      claims: [{ id: 'c1', text: 'Two courts disagreed.', status: 'verified', sources: [] }],
      shots: [{ n: 1, route: 'motion-2d', narration: 'Two courts disagreed.', camera: 'Wide', action: 'Board on table', setting: 'Court', claims: ['c1'] }],
    }),
  )
  writeFileSync(join(ep2, 'renders/final.mp4'), 'FINALVIDEO2')

  // Dated standalone episode with a real skater
  const ep3 = join(seriesDir, 'episodes/2027-01-01-the-900-003')
  mkdirSync(join(ep3, 'renders'), { recursive: true })
  writeFileSync(
    join(ep3, 'episode.json'),
    JSON.stringify({
      id: '2027-01-01-the-900-003',
      title: 'Eleven tries, zero time left',
      format: 'impossible-attempt',
      status: 'packaged',
      script_approved: true,
      real_people: ['Tony Hawk'],
      skaters: ['tony-hawk-1999'],
      claims: [{ id: 'c1', text: 'Eleven tries.', status: 'verified', sources: [] }],
      shots: [{ n: 1, route: 'motion-2d', narration: 'Eleven tries.', camera: 'Low', action: 'Hawk drops in', setting: 'Vert', claims: ['c1'] }],
    }),
  )
  writeFileSync(join(ep3, 'renders/final.mp4'), 'FINALVIDEO')

  // Broken JSON episode (simulates another agent mid-write) should be skipped without throwing
  const epBroken = join(seriesDir, 'episodes/2027-01-01-writing-004')
  mkdirSync(epBroken, { recursive: true })
  writeFileSync(join(epBroken, 'episode.json'), '{ "id": "half-written')

  return root
}

function invoke(mw, reqUrl, headers = {}) {
  return new Promise((resolve, reject) => {
    const resHeaders = {}
    const chunks = []
    const res = new EventEmitter()
    res.statusCode = 200
    res.setHeader = (k, v) => {
      resHeaders[k.toLowerCase()] = String(v)
    }
    res.write = (chunk) => {
      chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk))
      return true
    }
    res.end = (chunk) => {
      if (chunk) res.write(chunk)
      resolve({ status: res.statusCode, headers: resHeaders, body: Buffer.concat(chunks) })
    }
    res.on('error', reject)
    mw({ url: reqUrl, method: 'GET', headers }, res, () => resolve({ next: true }))
  })
}

test('parseEpisodeName supports both date-topic-number and legacy number-topic folders', () => {
  assert.deepEqual(parseEpisodeName('2027-01-01-the-900-003'), {
    number: 3,
    date: '2027-01-01',
    slug: 'the-900',
  })
  assert.deepEqual(parseEpisodeName('001-the-kicktail'), {
    number: 1,
    date: null,
    slug: 'the-kicktail',
  })
})

test('scanStories indexes series, real-skater sheets, renders and tolerates half-written files', (t) => {
  const root = makeFixture(t)
  const data = scanStories(root)
  assert.equal(data.series.length, 1)
  const [ser] = data.series
  assert.equal(ser.sheets.length, 2)
  assert.equal(ser.sheets[0].kind, 'host')
  assert.equal(ser.sheets[1].id, 'tony-hawk-1999')
  assert.equal(ser.sheets[1].approved, true)

  // Broken episode is skipped; legacy 001 sorts before dated 002 and 003
  assert.deepEqual(
    ser.episodes.map((e) => e.id),
    ['001-the-kicktail', '2027-01-01-the-kicktail-patent-war-002', '2027-01-01-the-900-003'],
  )
  assert.equal(ser.multiPartSets.length, 1)
  assert.deepEqual(ser.multiPartSets[0].episodeIds, [
    '001-the-kicktail',
    '2027-01-01-the-kicktail-patent-war-002',
  ])
  assert.deepEqual(ser.episodes[0].part, { batchId: 'kicktail-01', index: 1, total: 2 })
  assert.deepEqual(ser.episodes[1].part, { batchId: 'kicktail-01', index: 2, total: 2 })
  assert.equal(ser.episodes[2].part, null)

  assert.equal(ser.episodes[0].stage, 'Draft ready')
  assert.equal(ser.episodes[0].durationSeconds, 42.5)
  assert.equal(ser.episodes[0].renderSeconds, 38)
  assert.equal(ser.episodes[2].stage, 'Final rendered')
  assert.equal(ser.episodes[2].date, '2027-01-01')
  assert.deepEqual(ser.episodes[2].skaters, ['tony-hawk-1999'])

  const detail = readEpisodeDetail(root, 'shorts-skate', '001-the-kicktail')
  assert.equal(detail.episode.shots[0].madeBy, 'scenes.js')
  assert.equal(detail.episode.shots[0].start, 0)
  assert.equal(detail.episode.shots[0].clipDraft.name, 'shot01.mp4')
  assert.equal(detail.episode.renderLog.length, 1)
  assert.equal(detail.parts.length, 2)
  assert.deepEqual(detail.episode.part, { batchId: 'kicktail-01', index: 1, total: 2 })
})

test('storiesMiddleware serves API JSON, Range video bytes, and blocks traversal or JSON leaks', async (t) => {
  const root = makeFixture(t)
  const mw = storiesMiddleware(root)

  const api = await invoke(mw, '/__stories/api')
  assert.equal(api.status, 200)
  assert.equal(JSON.parse(api.body.toString()).series[0].id, 'shorts-skate')

  const ep = await invoke(mw, '/__stories/api/shorts-skate/2027-01-01-the-900-003')
  assert.equal(ep.status, 200)
  assert.equal(JSON.parse(ep.body.toString()).episode.title, 'Eleven tries, zero time left')

  // HTTP Range request for MP4 video scrubbing
  const partial = await invoke(mw, '/__stories/media/shorts-skate/episodes/001-the-kicktail/renders/draft/final.mp4', {
    range: 'bytes=4-9',
  })
  assert.equal(partial.status, 206)
  assert.equal(partial.headers['content-type'], 'video/mp4')
  assert.equal(partial.headers['content-range'], 'bytes 4-9/16')
  assert.equal(partial.body.toString(), '456789')

  // Traversal and non-media files are rejected
  assert.equal((await invoke(mw, '/__stories/media/shorts-skate/../../etc/passwd')).status, 404)
  assert.equal((await invoke(mw, '/__stories/media/shorts-skate/%2e%2e/%2e%2e/etc/passwd')).status, 404)
  assert.equal((await invoke(mw, '/__stories/media/shorts-skate/series.json')).status, 404)
  assert.equal((await invoke(mw, '/other-route')).next, true)
})

test('localStoriesPlugin is serve-only so production builds never mount it', () => {
  const plugin = localStoriesPlugin('/tmp/does-not-matter')
  assert.equal(plugin.apply, 'serve')
})
