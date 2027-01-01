import { test } from 'node:test'
import assert from 'node:assert/strict'
import { spawn, spawnSync } from 'node:child_process'
import { createServer } from 'node:http'
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'

const script = resolve('skills/ai-workflows/google-flow-clips/scripts/clips.py')
const skate = resolve('skills/ai-workflows/skate-history-shorts/scripts/skate.py')
const json = (path) => JSON.parse(readFileSync(path, 'utf8'))
const env = { ...process.env, GEMINI_API_KEY: '', PYTHONDONTWRITEBYTECODE: '1' }

function folder(t) {
  const cwd = mkdtempSync(join(tmpdir(), 'flow-'))
  t.after(() => rmSync(cwd, { recursive: true, force: true }))
  const py = (file, ...args) => spawnSync('python3', [file, ...args], { cwd, encoding: 'utf8', env })
  const clips = (command, ...args) => py(script, command, 'short', ...args)
  const edit = (change) => {
    const path = join(cwd, 'short/flow.json')
    const plan = json(path)
    change(plan)
    writeFileSync(path, JSON.stringify(plan))
  }
  const log = () => json(join(cwd, 'short/flow-spend.json'))
  return { cwd, py, clips, edit, log }
}
function ready(t) {
  const f = folder(t)
  assert.equal(f.clips('start').status, 0)
  f.edit((p) => {
    p.prices_checked = new Date().toISOString().slice(0, 10)
    p.limits.usd = 1
    p.shots[0].prompt = 'A board rolls off a curb'
    p.shots[0].references = ['host']
  })
  writeFileSync(join(f.cwd, 'host.png'), 'picture')
  return f
}

/** Runs clips.py against a stand-in for Google, never the real one. */
async function online(t, f, answer) {
  const seen = []
  const server = createServer(async (q, s) => {
    let body = ''
    for await (const part of q) body += part
    seen.push({ method: q.method, url: q.url, key: q.headers['x-goog-api-key'], body: body && JSON.parse(body) })
    answer(q, s, 'http://127.0.0.1:' + server.address().port)
  })
  await new Promise((done) => server.listen(0, '127.0.0.1', done))
  t.after(() => server.close())
  const boot = `import sys
sys.path.insert(0,${JSON.stringify(join(script, '..'))})
import clips
clips.API="http://127.0.0.1:${server.address().port}"
clips.time.sleep=lambda s:None
clips.main()`
  const run = (command, ...args) =>
    new Promise((done) => {
      const p = spawn('python3', ['-c', boot, command, 'short', ...args], {
        cwd: f.cwd,
        env: { ...env, GEMINI_API_KEY: 'test-key', no_proxy: '127.0.0.1', NO_PROXY: '127.0.0.1' },
      })
      let out = ''
      p.stdout.on('data', (x) => (out += x))
      p.stderr.on('data', (x) => (out += x))
      p.on('close', (status) => done({ status, out }))
    })
  return { run, seen }
}

test('Flow clips start from a skate episode, follow its timing and hand a clip back to it', (t) => {
  const f = folder(t)
  assert.equal(f.py(skate, 'init', '.').status, 0)
  assert.equal(f.py(skate, 'example').status, 0)
  assert.equal(f.py(skate, 'build', '1', '--seconds', '50').status, 0)
  const dir = 'episodes/001-dry-pools'
  const started = f.py(script, 'start', dir)
  assert.equal(started.status, 0, started.stderr)
  const plan = json(join(f.cwd, dir, 'flow.json'))
  const episode = json(join(f.cwd, dir, 'episode.json'))
  assert.equal(plan.shots.length, episode.shots.length)
  for (const [i, s] of plan.shots.entries())
    assert.equal(s.make, { 'motion-2d': 'video', still: 'image' }[episode.shots[i].route] ?? 'skip')
  assert.match(plan.references[0].prompt, /pelican/)
  assert.deepEqual(plan.shots[0].references, ['host'])
  assert.deepEqual(plan.shots[3].references, [])
  const prices = f.py(script, 'plan', dir)
  assert.equal(prices.status, 0, prices.stderr)
  const n = plan.shots.find((s) => s.make === 'video').n
  writeFileSync(join(f.cwd, 'clip.mp4'), 'clip')
  const added = f.py(script, 'add', dir, String(n), 'clip.mp4', '--credits', '18')
  assert.equal(added.status, 0, added.stderr)
  const args = added.stdout.match(/skate\.py (file .+?), then/)[1].split(' ')
  const filed = f.py(skate, ...args)
  assert.equal(filed.status, 0, filed.stderr)
  assert.equal(f.py(skate, 'approve', '1', String(n), '1').status, 0)
  assert.equal(f.py(script, 'start', dir).status, 1)
})

test('Flow clips describe the series style, and later parts reuse the approved pictures', (t) => {
  const f = folder(t)
  f.py(skate, 'init', '.', '--style', 'zine-newsprint')
  for (const slug of ['one', 'two', 'three', 'four']) assert.equal(f.py(skate, 'new', slug, '--format', 'origin-story', '--title', slug).status, 0)
  const look = (n) => json(join(f.cwd, 'episodes', n, 'flow.json')).look
  const episode = (n, change) => {
    const path = join(f.cwd, 'episodes', n, 'episode.json')
    writeFileSync(path, JSON.stringify({ ...json(path), ...change }))
  }
  assert.equal(f.py(script, 'start', 'episodes/001-one').status, 0)
  assert.match(look('001-one'), /^1970s colour newsprint.+Palette: sun-faded orange/)
  assert.doesNotMatch(look('001-one'), /cutout/)
  episode('002-two', { style: 'zine-ditto' })
  f.py(script, 'start', 'episodes/002-two')
  assert.match(look('002-two'), /one purple ink/)
  assert.doesNotMatch(look('002-two'), /Palette/)
  episode('003-three', { style: 'paper-cutout' })
  f.py(script, 'start', 'episodes/003-three')
  assert.match(look('003-three'), /cutout/)

  writeFileSync(join(f.cwd, 'host.png'), 'picture')
  f.py(script, 'add', 'episodes/001-one', 'host', 'host.png', '--credits', '0')
  f.py(script, 'approve', 'episodes/001-one', 'host', '1')
  const like = f.py(script, 'start', 'episodes/004-four', '--like', 'episodes/001-one')
  assert.equal(like.status, 0, like.stderr)
  const part = json(join(f.cwd, 'episodes/004-four/flow.json'))
  assert.equal(part.references[0].approved, 'flow/host_v1.png')
  assert.equal(readFileSync(join(f.cwd, 'episodes/004-four/flow/host_v1.png'), 'utf8'), 'picture')
  assert.deepEqual([part.title, part.look], ['four', look('001-one')])
  assert.ok(!existsSync(join(f.cwd, 'episodes/004-four/flow-spend.json')))
  for (const n of ['001-one', '004-four']) {
    const path = join(f.cwd, 'episodes', n, 'flow.json')
    const plan = json(path)
    plan.shots[0].seconds = 5
    writeFileSync(path, JSON.stringify(plan))
  }
  const both = f.py(script, 'plan', 'episodes/001-one', 'episodes/004-four')
  assert.match(both.stdout, /all 2: 30 credits by hand, or \$0\.70 by API/, both.stderr)
})

test('Flow clips by hand: prompts name the files, versions are kept and every credit is counted', (t) => {
  const f = ready(t)
  f.edit((p) => (p.limits.credits = 30))
  assert.equal(f.clips('add', 'host', '../host.png', '--credits', '0').status, 1)
  for (let i = 0; i < 2; i++) assert.equal(f.clips('add', 'host', 'host.png', '--credits', '0').status, 0)
  assert.equal(f.clips('approve', 'host', '2').status, 0)
  assert.equal(f.clips('prompts').status, 0)
  const text = readFileSync(join(f.cwd, 'short/flow-prompts.md'), 'utf8')
  assert.match(text, /video, 6 seconds, 720p/)
  assert.match(text, /about 18, attempt 1/)
  assert.match(text, /Ingredients: `flow\/host_v2\.png`/)
  assert.doesNotMatch(text, /IMAGE_REF/)
  assert.doesNotMatch(f.clips('miss', '1', '--credits', '21').stdout, /over the limit/)
  assert.match(f.clips('miss', '1', '--credits', '21').stdout, /over the limit of 30/)
  assert.equal(f.log().reduce((n, r) => n + r.amount, 0), 42)
  assert.equal(f.clips('miss', '1', '--credits', '-5').status, 2)
})

test('Flow clips never send without a limit, a price, an approved reference, a key and --spend', (t) => {
  const f = ready(t)
  assert.match(f.clips('make', '1').stderr, /reference 'host' is not approved/)
  f.clips('add', 'host', 'host.png', '--credits', '0')
  f.clips('approve', 'host', '1')
  const dry = f.clips('make', '1')
  assert.equal(dry.status, 0, dry.stderr)
  assert.match(dry.stdout, /\$0\.420[\s\S]+"duration": "6s"[\s\S]+nothing was sent/)
  assert.match(f.clips('make', '1', '--spend').stderr, /GEMINI_API_KEY is not set/)
  const blocked = [
    [(p) => (p.limits.usd = null), /set limits\.usd/],
    [(p) => (p.limits.usd = 0.3), /needs 0\.42 usd/],
    [(p) => (p.video.resolution = '900p'), /no price/],
    [(p) => (p.prices_checked = '2020-01-01'), /days old/],
    [(p) => (p.shots[0].seconds = 20), /stops at 15s/],
    [(p) => (p.shots[0].make = 'skip'), /set to skip/],
    [(p) => (p.references[0].approved = '../host.png'), /must be a file inside/],
    [(p) => (p.shots[0].first_frame = 'host'), /not both/],
  ]
  const original = readFileSync(join(f.cwd, 'short/flow.json'), 'utf8')
  for (const [change, message] of blocked) {
    f.edit(change)
    const r = f.clips('make', '1', '--spend')
    assert.equal(r.status, 1)
    assert.match(r.stderr, message)
    writeFileSync(join(f.cwd, 'short/flow.json'), original)
  }
  writeFileSync(join(f.cwd, 'short/episode.json'), JSON.stringify({ script_approved: false }))
  assert.match(f.clips('make', '1', '--spend').stderr, /script is not approved/)
  writeFileSync(join(f.cwd, 'short/episode.json'), JSON.stringify({ script_approved: true, real_people: ['Ann Board'] }))
  f.edit((p) => (p.shots[0].prompt = 'Board waves'))
  assert.match(f.clips('make', '1', '--spend').stderr, /real person/)
  assert.equal(f.log().length, 1)
})

test('Flow clips by API: a clip is paid for once, even when its download fails the first time', async (t) => {
  const f = ready(t)
  f.clips('add', 'host', 'host.png', '--credits', '0')
  f.clips('approve', 'host', '1')
  let down = true
  const reply = (s, x) => s.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify(x))
  const { run, seen } = await online(t, f, (q, s, base) => {
    if (q.url === '/interactions')
      reply(s, { id: 'i1', status: 'completed', steps: [{ type: 'thought' }, { type: 'model_output', content: [
        { type: 'video', mime_type: 'video/mp4', uri: base + '/v1beta/files/abc:download?alt=media' }] }] })
    else if (q.url === '/files/abc') reply(s, { state: 'ACTIVE' })
    else if (q.url.startsWith('/files/abc:download') && down) s.writeHead(503).end()
    else if (q.url.startsWith('/files/abc:download'))
      // Another host name, as when Google passes a download to its storage.
      s.writeHead(302, { location: base.replace('127.0.0.1', 'localhost') + '/stored' }).end()
    else s.writeHead(200).end('the clip')
  })
  const first = await run('make', '1', '--spend')
  assert.equal(first.status, 1)
  assert.match(first.out, /paid for, so run fetch again/)
  down = false
  const second = await run('fetch')
  assert.equal(second.status, 0, second.out)
  assert.equal(readFileSync(join(f.cwd, 'short/flow/shot01_v1.mp4'), 'utf8'), 'the clip')
  assert.match((await run('fetch')).out, /nothing is waiting/)
  const sent = seen.filter((x) => x.url === '/interactions')
  assert.equal(sent.length, 1)
  assert.equal(sent[0].key, 'test-key')
  assert.equal(sent[0].body.generation_config.video_config.task, 'reference_to_video')
  assert.deepEqual(sent[0].body.input.map((x) => x.type), ['image', 'text'])
  assert.match(sent[0].body.input[1].text, /<IMAGE_REF_0>/)
  assert.equal(seen.find((x) => x.url === '/stored').key, undefined)
  const paid = f.log().filter((r) => r.unit === 'usd')
  assert.deepEqual([paid.length, paid[0].amount, paid[0].file], [1, 0.42, 'flow/shot01_v1.mp4'])
  assert.doesNotMatch(readFileSync(join(f.cwd, 'short/flow-spend.json'), 'utf8'), /test-key/)
  // $0.42 of $1 is used, so a second fits and a third does not.
  assert.equal((await run('make', '1', '--spend')).status, 0)
  assert.match((await run('make', '1', '--spend')).out, /needs 0\.42 usd, and 0\.16/)
})

test('Flow clips by API: refused requests are free, broken ones are not, and nothing is sent twice', async (t) => {
  const f = ready(t)
  f.edit((p) => (p.limits.attempts = 9))
  const answers = [
    (s) => s.writeHead(400).end(JSON.stringify({ error: { message: 'bad duration' } })),
    (s) => s.writeHead(500).end('oops'),
    (s) => s.socket.destroy(),
    (s) => s.writeHead(200).end(JSON.stringify({ status: 'completed', steps: [{ type: 'model_output', content: [{ type: 'text', text: 'I cannot draw that' }] }] })),
    (s) => s.writeHead(200).end(JSON.stringify({ steps: [{ type: 'model_output', content: [{ type: 'image', mime_type: 'image/jpeg', data: Buffer.from('pic').toString('base64') }] }] })),
  ]
  const { run, seen } = await online(t, f, (q, s) => answers[seen.length - 1](s))
  for (const message of [/bad duration.+Logged \$0$/m, /oops.+Logged \$0\.0504/, /may have been charged/, /I cannot draw that/, /host_v1\.jpg/])
    assert.match((await run('make', 'host', '--spend')).out, message)
  assert.equal(seen.length, 5)
  assert.ok(existsSync(join(f.cwd, 'short/flow/host_v1.jpg')))
  assert.equal(f.log().filter((r) => r.amount > 0).length, 4)
})
