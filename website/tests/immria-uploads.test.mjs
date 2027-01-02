import { test } from 'node:test'
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { createServer } from 'node:http'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import {
  cancel,
  checkDraft,
  createClient,
  loadConfig,
  nextSlot,
  readDraft,
  readLog,
  refresh,
  saveDraft,
  send,
  setCoverage,
  takenAccounts,
  threadsLength,
  uploadSummary,
  videoSeconds,
} from '../../skills/video/immria-uploads/scripts/immria.mjs'
import { scanStories } from '../local-stories.mjs'
import { localUploadsPlugin, uploadsMiddleware } from '../local-uploads.mjs'

const TOKEN = 'secret-token-123'
const ACCOUNTS = [
  { accountId: 'yt_1', platform: 'youtube', username: 'channel' },
  { accountId: 'ig_1', platform: 'instagram', username: 'reels' },
  { accountId: 'tt_1', platform: 'tiktok', username: 'toks' },
  { accountId: 'li_1', platform: 'linkedin', username: 'work' },
]
const IN_TWO_DAYS = new Date(Date.now() + 48 * 3600_000).toISOString()

const listen = (t, handler) =>
  new Promise((done) => {
    const server = createServer(handler).listen(0, '127.0.0.1', () => done(`http://127.0.0.1:${server.address().port}`))
    t.after(() => server.close())
  })

const body = async (req) => {
  const chunks = []
  for await (const chunk of req) chunks.push(chunk)
  return Buffer.concat(chunks)
}

/** Answers like Immria's /api/v1 and like its storage. `onPost` can break the last step. */
async function fakeImmria(t) {
  const state = { posts: [], uploads: [], results: new Map(), onPost: null }
  const url = await listen(t, async (req, res) => {
    const answer = (status, data) => {
      res.writeHead(status, { 'Content-Type': 'application/json' })
      res.end(JSON.stringify(data))
    }
    const data = await body(req)
    if (req.url.startsWith('/storage/')) {
      state.uploads.push({ headers: req.headers, size: data.length })
      return res.writeHead(200).end()
    }
    if (req.headers.authorization !== 'Bearer ' + TOKEN) return answer(401, { error: 'Unauthorized' })
    const path = req.url.replace('/api/v1/', '')
    if (path === 'accounts') return answer(200, { success: true, accounts: ACCOUNTS })
    if (path === 'account-sets')
      return answer(200, {
        success: true,
        accountSets: [{ setId: 's1', name: 'Skate', accountIds: ACCOUNTS.map((a) => a.accountId), accounts: ACCOUNTS }],
      })
    if (path === 'uploads/presign')
      return answer(200, { success: true, uploadUrl: url + '/storage/x', mediaKey: 'post-media/x.mp4', contentType: 'video/mp4' })
    if (path === 'posts') {
      const input = JSON.parse(data)
      state.posts.push(input)
      if (state.onPost) return state.onPost(answer, res)
      const id = 'id-' + state.posts.length
      const status = input.schedule ? 'scheduled' : 'processing'
      const accounts = input.accountIds.map((accountId) => ({ ...ACCOUNTS.find((a) => a.accountId === accountId), status }))
      state.results.set(id, { status, errorMessage: null, accounts })
      return answer(202, {
        success: true,
        status,
        [input.schedule ? 'scheduleId' : 'postId']: id,
        ...(input.schedule && { scheduledFor: input.schedule.scheduledFor }),
        redirectUrl: '/posts/status/' + id,
      })
    }
    const [kind, id] = path.split('/')
    const result = state.results.get(id)
    if (!result) return answer(404, { error: 'Not found' })
    if (req.method === 'DELETE') {
      if (result.status !== 'scheduled') return answer(409, { error: 'This post is no longer waiting, so it cannot be cancelled' })
      result.status = 'cancelled'
    }
    return answer(200, { success: true, [kind === 'posts' ? 'post' : 'schedule']: result })
  })
  return { url, state, client: createClient({ url, token: TOKEN }) }
}

function makeEpisode(t, name = '011-el-toro') {
  const root = mkdtempSync(join(tmpdir(), 'osco-uploads-'))
  t.after(() => rmSync(root, { recursive: true, force: true }))
  const dir = join(root, 'skate/episodes', name)
  mkdirSync(join(dir, 'renders'), { recursive: true })
  writeFileSync(join(root, 'skate/series.json'), '{"name":"Skate"}')
  writeFileSync(join(dir, 'renders/final.mp4'), 'x'.repeat(2048))
  writeFileSync(
    join(dir, 'episode.json'),
    JSON.stringify({
      title: 'Twenty <stairs>',
      claims: [
        { text: 'a', status: 'verified', sources: [{ title: 'Artefact', url: 'https://example.com/a' }] },
        { text: 'b', status: 'cut', sources: [{ title: 'Cut', url: 'https://example.com/cut' }] },
      ],
    }),
  )
  return { root, dir }
}

const ready = (dir, more) => saveDraft(dir, { ...readDraft(dir).draft, accountIds: ['yt_1', 'ig_1'], ...more })

test('A first draft comes from package.md, or from the episode and its sources', (t) => {
  const { dir } = makeEpisode(t)
  const plain = readDraft(dir)
  assert.equal(plain.saved, false)
  assert.equal(plain.draft.youtube.title, 'Twenty stairs')
  assert.equal(plain.draft.youtube.description, 'Twenty stairs\n\nSources:\n- Artefact: https://example.com/a')
  assert.equal(plain.draft.caption, 'Twenty stairs')

  writeFileSync(
    join(dir, 'package.md'),
    '# Package\n\n## Description draft\n\nTwenty stairs.\n\nPlease do not skate there.\n\nSources:\n\n- A: https://example.com/a\n\n## AI disclosure\n\nNo.\n',
  )
  const { draft } = readDraft(dir)
  assert.equal(draft.youtube.description, 'Twenty stairs.\n\nPlease do not skate there.\n\nSources:\n\n- A: https://example.com/a')
  assert.equal(draft.caption, 'Twenty stairs.\n\nPlease do not skate there.')
  assert.equal(existsSync(join(dir, 'upload.json')), false)
})

test('The next episode starts with the accounts of the last one', (t) => {
  const { root, dir } = makeEpisode(t)
  ready(dir)
  const next = join(root, 'skate/episodes/012-hubba')
  mkdirSync(next)
  writeFileSync(join(next, 'episode.json'), '{"title":"Hubba"}')
  assert.deepEqual(readDraft(next).draft.accountIds, ['yt_1', 'ig_1'])
})

test('A draft is checked against what each platform accepts', (t) => {
  const { dir } = makeEpisode(t)
  const problems = (more) => checkDraft(dir, { ...ready(dir), ...more }, ACCOUNTS).join('\n')
  assert.equal(problems({}), '')
  assert.match(problems({ accountIds: [] }), /at least one account/)
  assert.match(problems({ accountIds: ['gone'] }), /Not connected in Immria any more: gone/)
  assert.match(problems({ accountIds: ['li_1'] }), /cannot post videos to: linkedin/)
  assert.match(problems({ video: 'renders/none.mp4' }), /no finished video/)
  assert.match(problems({ caption: 'x'.repeat(2201) }), /2,200/)
  const { youtube } = ready(dir)
  assert.match(problems({ youtube: { ...youtube, title: '' } }), /needs a title/)
  assert.match(problems({ youtube: { ...youtube, title: 'a < b' } }), /does not allow/)
  assert.match(problems({ youtube: { ...youtube, description: 'é'.repeat(2501) } }), /5,000 bytes/)
  assert.match(problems({ scheduledFor: '2027-01-03T17:02:00' }), /with an offset/)
  assert.match(problems({ scheduledFor: '2020-01-03T17:02:00Z' }), /has passed/)
  assert.match(problems({ scheduledFor: new Date(Date.now() + 40 * 86400_000).toISOString() }), /25 days/)
  assert.equal(nextSlot('2027-01-03T17:02:00-08:00'), '2027-01-04T01:02:00.000Z')
  assert.equal(nextSlot('2027-01-03T17:02:01-08:00'), '2027-01-04T01:17:00.000Z')
  assert.equal(nextSlot('2027-01-03T23:50:00Z'), '2027-01-04T00:02:00.000Z')
})

/** The start of an .mp4 file that says how long it is. */
function mp4(seconds) {
  const box = (type, data) => {
    const head = Buffer.alloc(8)
    head.writeUInt32BE(data.length + 8)
    head.write(type, 4, 'latin1')
    return Buffer.concat([head, data])
  }
  const mvhd = Buffer.alloc(100)
  mvhd.writeUInt32BE(1000, 12)
  mvhd.writeUInt32BE(seconds * 1000, 16)
  return Buffer.concat([box('ftyp', Buffer.from('isom')), box('mdat', Buffer.alloc(64)), box('moov', box('mvhd', mvhd))])
}

test('Facebook gets short videos only, and Threads its own short text', async (t) => {
  const { dir } = makeEpisode(t)
  const video = join(dir, 'renders/final.mp4')
  const accounts = ['facebook', 'threads'].map((platform) => ({ accountId: platform, platform, username: 'skate' }))
  const sentence = 'Twenty stairs. '
  const caption = sentence.repeat(45).trim()
  writeFileSync(join(dir, 'package.md'), `## Description\n\n${caption}\n\n## End\n`)
  const { draft } = readDraft(dir)
  assert.equal(draft.caption, caption)
  assert.equal(draft.threads.text, sentence.repeat(33).trim())
  const problems = (more) => checkDraft(dir, { ...draft, accountIds: ['facebook', 'threads'], ...more }, accounts).join()

  assert.equal(videoSeconds(video), null)
  writeFileSync(video, mp4(91))
  assert.equal(videoSeconds(video), 91)
  assert.match(problems({}), /3 to 90 seconds\. This one is 91/)
  writeFileSync(video, mp4(45))
  assert.equal(problems({}), '')
  assert.match(problems({ threads: { text: '' } }), /Threads is 674 characters/)
  assert.match(problems({ threads: { text: [1, 2, 3, 4, 5, 6].map((n) => 'https://a.co/' + n).join(' ') } }), /5 links/)
  assert.equal(threadsLength(' a🛹 '), 5)

  const posts = []
  const client = { url: 'https://immria.com', accounts: async () => accounts, upload: async () => 'key' }
  client.post = async (body) => posts.push(body) && { status: 'processing', postId: 'p', redirectUrl: '/p' }
  saveDraft(dir, { ...draft, accountIds: ['facebook'] })
  await send(dir, client)
  saveDraft(dir, { ...draft, accountIds: ['threads'] })
  await send(dir, client)
  assert.deepEqual(posts.map((post) => post.threads), [undefined, draft.threads])
})

test('Sending uploads the file, keeps the token from storage, and never repeats an account', async (t) => {
  const { dir } = makeEpisode(t)
  const { client, state, url } = await fakeImmria(t)
  ready(dir)
  const entry = await send(dir, client)
  assert.equal(entry.status, 'processing')
  assert.equal(entry.page, url + '/posts/status/id-1')
  assert.equal(state.uploads[0].size, 2048)
  assert.equal(state.uploads[0].headers.authorization, undefined)
  assert.equal(state.uploads[0].headers['content-type'], 'video/mp4')
  assert.equal(state.posts[0].youtube.title, 'Twenty stairs')
  assert.equal(state.posts[0].schedule, undefined)
  assert.ok(!readFileSync(join(dir, 'upload-log.json'), 'utf8').includes(TOKEN))

  await assert.rejects(send(dir, client), /Already sent to youtube channel, instagram reels/)
  assert.equal(state.posts.length, 1)

  // YouTube worked and Instagram did not, so only Instagram may be sent again.
  const result = state.results.get('id-1')
  result.status = 'partial'
  result.accounts[0] = { ...result.accounts[0], status: 'success', url: 'https://youtube.com/shorts/x' }
  result.accounts[1] = { ...result.accounts[1], status: 'failed', error: 'Too long' }
  const [settled] = await refresh(dir, client)
  assert.equal(settled.status, 'partial')
  assert.deepEqual(takenAccounts(readLog(dir)).map((a) => a.accountId), ['yt_1'])
  ready(dir, { accountIds: ['ig_1'] })
  await send(dir, client)
  assert.equal(state.posts[1].youtube, undefined)
  assert.equal(readLog(dir).length, 2)
})

test('An account set shows which of its accounts have the video', () => {
  const set = { setId: 's1', name: 'Skate', accounts: ACCOUNTS }
  const log = (...entries) =>
    entries.map(([status, accounts], key) => ({
      key, status, sentAt: new Date().toISOString(),
      accounts: Object.entries(accounts).map(([accountId, state]) => ({ accountId, status: state })),
    }))
  const states = (entries) => setCoverage(set, entries).accounts.map((a) => a.status)
  assert.deepEqual(states([]), ['missing', 'missing', 'missing', 'unsupported'])

  const partial = setCoverage(set, log(['partial', { yt_1: 'success', ig_1: 'failed' }], ['scheduled', { tt_1: 'scheduled' }]))
  assert.deepEqual([partial.done, partial.total, partial.missing], [1, 4, ['ig_1']])
  assert.deepEqual(partial.accounts.map((a) => a.text), ['posted', 'failed', 'scheduled', 'post it on the Immria website'])

  // Cancelled posts do not count, a retry replaces a failure, and a later failure does not undo a success.
  assert.deepEqual(states(log(['cancelled', { yt_1: 'scheduled' }])).slice(0, 1), ['missing'])
  assert.equal(states(log(['failed', { ig_1: 'failed' }], ['processing', { ig_1: 'processing' }]))[1], 'processing')
  assert.equal(states(log(['posted', { ig_1: 'success' }], ['failed', { ig_1: 'failed' }]))[1], 'success')
  // Nobody knows whether this one went out, so it must not be offered again.
  assert.deepEqual(setCoverage(set, log(['unknown', { yt_1: 'unknown' }])).missing, ['ig_1', 'tt_1'])
})

test('Two sends at once post once', async (t) => {
  const { dir } = makeEpisode(t)
  const { client, state } = await fakeImmria(t)
  ready(dir)
  const results = await Promise.allSettled([send(dir, client), send(dir, client)])
  assert.deepEqual(results.map((r) => r.status).sort(), ['fulfilled', 'rejected'])
  assert.equal(state.posts.length, 1)
})

test('A scheduled post can be cancelled and then sent again', async (t) => {
  const { dir } = makeEpisode(t)
  const { client, state } = await fakeImmria(t)
  ready(dir, { scheduledFor: IN_TWO_DAYS })
  await send(dir, client)
  assert.deepEqual(state.posts[0].schedule.scheduledFor, nextSlot(IN_TWO_DAYS))
  assert.deepEqual(uploadSummary(dir).status, 'scheduled')
  await cancel(dir, client)
  assert.equal(uploadSummary(dir).status, 'cancelled')
  await assert.rejects(cancel(dir, client), /no scheduled post/)
  await send(dir, client)
  assert.equal(state.posts.length, 2)
  // A schedule is "posted" in Immria even when one account failed.
  const result = state.results.get('id-2')
  Object.assign(result, { status: 'posted' })
  result.accounts[1].status = 'failed'
  await refresh(dir, client)
  assert.equal(uploadSummary(dir).status, 'partial')
})

test('A refusal can be retried, but a lost answer blocks a second post', async (t) => {
  const { dir } = makeEpisode(t)
  const { client, state } = await fakeImmria(t)
  ready(dir)
  state.onPost = (answer) => answer(400, { error: 'Video validation failed' })
  await assert.rejects(send(dir, client), /Video validation failed/)
  assert.equal(readLog(dir)[0].status, 'failed')

  state.onPost = (answer, res) => res.destroy()
  await assert.rejects(send(dir, client), /may still have been posted/)
  assert.equal(readLog(dir)[1].status, 'unknown')
  state.onPost = null
  await assert.rejects(send(dir, client), /Already sent/)
  assert.equal((await send(dir, client, { again: true })).status, 'processing')
})

test('A crash halfway is read as the safe answer', (t) => {
  const { dir } = makeEpisode(t)
  const entry = (status) => ({ key: status, status, sentAt: new Date(Date.now() - 3600_000).toISOString(), accounts: [{ accountId: 'yt_1', status }] })
  writeFileSync(join(dir, 'upload-log.json'), JSON.stringify([entry('uploading')]))
  assert.equal(takenAccounts(readLog(dir)).length, 0)
  writeFileSync(join(dir, 'upload-log.json'), JSON.stringify([entry('sending')]))
  assert.equal(readLog(dir)[0].status, 'unknown')
  assert.equal(takenAccounts(readLog(dir)).length, 1)
})

test('The token comes from the nearest .env.local and only goes to https or this computer', (t) => {
  const { root, dir } = makeEpisode(t)
  writeFileSync(join(root, '.env.local'), `IMMRIA_API_TOKEN="${TOKEN}"\n`)
  assert.deepEqual(loadConfig({ env: {}, from: dir }), { url: 'https://immria.com', token: TOKEN })
  assert.equal(loadConfig({ env: { IMMRIA_API_TOKEN: 'mine' }, from: dir }).token, 'mine')
  assert.throws(() => loadConfig({ env: { IMMRIA_API_URL: 'http://example.com' }, from: dir }), /https/)
})

test('The command line sends nothing without --yes, and finds episodes by number', async (t) => {
  const { root, dir } = makeEpisode(t)
  mkdirSync(join(root, 'skate/episodes/2027-01-02-hubba-012'))
  const { url, state } = await fakeImmria(t)
  const run = (...args) =>
    new Promise((done) => {
      const child = spawn('./shorts', ['skate', 'upload', ...args], {
        env: { ...process.env, SHORTS_DIR: root, IMMRIA_API_URL: url, IMMRIA_API_TOKEN: TOKEN },
      })
      let out = ''
      for (const stream of [child.stdout, child.stderr]) stream.on('data', (chunk) => (out += chunk))
      child.on('close', (code) => done({ code, out }))
    })
  assert.match((await run('accounts')).out, /yt_1 {2}youtube channel\n[\s\S]*li_1 {2}linkedin work {2}\(not available here\)/)
  assert.match((await run('check', '11')).out, /error: Choose at least one account/)
  assert.equal((await run('draft', '011')).code, 0)
  // Folders named by date still work.
  assert.match((await run('draft', '12')).out, /2027-01-02-hubba-012\/upload\.json/)
  ready(dir, { scheduledFor: IN_TWO_DAYS })
  assert.match((await run('check', '011')).out, /Ready\. Nothing was sent/)
  assert.match((await run('send', '011')).out, /Nothing was sent\. Once the user has agreed/)
  assert.equal(state.uploads.length + state.posts.length, 0)
  assert.match((await run('send', '011', '--yes')).out, /SCHEDULED/)
  assert.equal(state.posts.length, 1)
  assert.match((await run('status', '011')).out, /Set "Skate": 0 of 4\n {2}youtube channel: scheduled/)
  assert.match((await run('cancel', '011')).out, /CANCELLED/)
  assert.match((await run('send', '011', '--force')).out, /Unknown option --force/)
})

test('The viewer can post from localhost only, and never shows the token', async (t) => {
  const { root, dir } = makeEpisode(t)
  const immria = await fakeImmria(t)
  const envFile = join(root, '.env.local')
  const handler = uploadsMiddleware(root, envFile)
  const viewer = await listen(t, (req, res) => handler(req, res, () => res.writeHead(404).end('next')))
  const path = '/__uploads/skate/011-el-toro'
  const ask = async (suffix = '', input, headers = {}) => {
    const res = await fetch(viewer + path + suffix, {
      ...(input && { method: 'POST', body: JSON.stringify(input) }),
      headers: { 'Content-Type': 'application/json', ...headers },
    })
    return { status: res.status, text: await res.text() }
  }
  const view = (answer) => JSON.parse(answer.text)
  const saved = { IMMRIA_API_TOKEN: process.env.IMMRIA_API_TOKEN, IMMRIA_API_URL: process.env.IMMRIA_API_URL }
  delete process.env.IMMRIA_API_TOKEN
  delete process.env.IMMRIA_API_URL
  t.after(() => Object.entries(saved).forEach(([key, value]) => value !== undefined && (process.env[key] = value)))

  assert.equal(view(await ask()).immria.connected, false)
  writeFileSync(envFile, `IMMRIA_API_TOKEN=${TOKEN}\nIMMRIA_API_URL=${immria.url}\n`)
  const first = await ask()
  assert.ok(!first.text.includes(TOKEN))
  assert.deepEqual(view(first).immria.accounts.map((a) => a.platform), ['youtube', 'instagram', 'tiktok'])
  assert.deepEqual(view(first).immria.accountSets[0].accountIds, ['yt_1', 'ig_1', 'tt_1'])

  const draft = { ...view(first).draft, accountIds: ['yt_1'], video: '../../../../.env.local' }
  assert.equal((await ask('/send', { draft }, { Origin: 'https://evil.example' })).status, 403)
  assert.equal((await ask('/send', { draft }, { 'Content-Type': 'text/plain' })).status, 403)
  assert.equal(immria.state.posts.length, 0)

  assert.equal((await ask('/save', {})).status, 400)
  assert.equal(view(await ask('/save', { draft })).draft.video, 'renders/final.mp4')
  const sent = view(await ask('/send', { draft }, { Origin: viewer }))
  assert.equal(sent.log[0].status, 'processing')
  assert.deepEqual(sent.taken, ['yt_1'])
  const repeat = await ask('/send', { draft })
  assert.equal(repeat.status, 400)
  assert.match(view(repeat).error, /Already sent/)
  assert.equal(immria.state.posts.length, 1)
  assert.equal(scanStories(root).series[0].episodes[0].upload.status, 'processing')

  const list = await (await fetch(viewer + '/__uploads/skate')).json()
  assert.deepEqual(list.episodes['011-el-toro'].map((s) => [s.name, s.done, s.total]), [['Skate', 0, 4]])
  assert.equal((await fetch(viewer + '/__uploads/nothing')).status, 404)
  assert.equal((await fetch(viewer + '/__uploads/skate', { headers: { Origin: 'https://evil.example' } })).status, 403)
  assert.equal((await ask('/constructor', {})).status, 405)
  assert.equal((await fetch(viewer + '/__uploads/skate/..%2f..')).status, 404)
  assert.equal(await (await fetch(viewer + '/other')).text(), 'next')
  assert.equal(readDraft(dir).saved, true)
  assert.equal(localUploadsPlugin(root, envFile).apply, 'serve')
})

test('Agents in a clone can load the skill', () => {
  assert.ok(existsSync(resolve('.agents/skills/immria-uploads/SKILL.md')))
})
