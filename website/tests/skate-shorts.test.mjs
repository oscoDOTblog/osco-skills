import { test } from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import vm from 'node:vm'

const skill = resolve('skills/video/skate-history-shorts')
const styleFiles = readdirSync(join(skill, 'film/styles')).sort()
const json = (path) => JSON.parse(readFileSync(path, 'utf8'))
function series(t) {
  const cwd = mkdtempSync(join(tmpdir(), 'skate-'))
  t.after(() => rmSync(cwd, { recursive: true, force: true }))
  const run = (...args) =>
    spawnSync('python3', [join(skill, 'scripts/skate.py'), ...args], { cwd, encoding: 'utf8' })
  assert.equal(run('init', '.').status, 0)
  assert.equal(run('example').status, 0)
  const [name] = readdirSync(join(cwd, 'episodes'))
  assert.match(name, /^\d{4}-\d{2}-\d{2}-dry-pools-001$/)
  const folder = join(cwd, 'episodes', name)
  const write = (episode) => writeFileSync(join(folder, 'episode.json'), JSON.stringify(episode))
  return { run, cwd, folder, name, write, episode: () => json(join(folder, 'episode.json')) }
}

test('Skate example builds, and captions run to the chosen length without crossing a cut', (t) => {
  const { run, cwd, folder } = series(t)
  const built = run('build', '1', '--seconds', '50')
  assert.equal(built.status, 0, built.stdout + built.stderr)
  const timing = json(join(folder, 'timing.json'))
  assert.equal(timing.shots.length, 8)
  assert.ok(Math.abs(timing.total - 50) < 0.01)
  for (const c of timing.captions) {
    const shot = timing.shots.find((s) => s.n === c.n)
    assert.ok(c.t0 >= shot.start - 0.01 && c.t1 <= shot.end + 0.01 && c.t1 > c.t0, c.s)
  }
  const captions = readFileSync(join(folder, 'captions.srt'), 'utf8')
  assert.match(captions, /--> 00:00:50,000\n.+\n$/)
  assert.match(captions, /150,000/)
  assert.match(captions, /’76/)
  assert.equal(readFileSync(join(folder, 'visual-plan.md'), 'utf8').match(/^### Shot /gm).length, 8)
  assert.ok(existsSync(join(cwd, 'cast.js')))
})

test('Skate check stops thin sourcing, drawn real people, uncredited photos and overlong lines', (t) => {
  const { run, write, episode } = series(t)
  const original = episode()
  const cases = [
    [(e) => e.claims.find((c) => c.status === 'verified').sources.pop(), /needs two independent sites/],
    [(e) => (e.shots[0].action = 'Tony Alva waves'), /contains the real name/],
    [(e) => (e.shots[0].narration = 'word '.repeat(30)), /Split the shot/],
    [(e) => (e.shots[1].route = 'archive'), /needs media_credit/],
    [(e) => (e.shots[1].route = 'nonsense'), /invalid route/],
    [(e) => (e.shots[0].route = 'video'), /Plan it again as one of/],
    [(e) => (e.shots[0].scene.template = 'nonsense'), /scene.template must be one of/],
    [(e) => (e.shots[0].ingredients = ['van']), /ingredient 'van' is not defined/],
    [(e) => (e.ingredients = [{ id: 'van', file: '../../van.png', image_prompt: 'A van' }]), /unsafe path/],
    [(e) => (e.style = 'oil-paint'), /is not one of: chalkboard, clay, paper-cutout, zine, zine-cutpaste, zine-ditto, zine-newsprint, zine-riso/],
  ]
  for (const [damage, message] of cases) {
    const e = structuredClone(original)
    damage(e)
    write(e)
    const checked = run('check', '1')
    assert.equal(checked.status, 1)
    assert.match(checked.stdout, message)
  }
  // The older name for this route still works.
  const old = structuredClone(original)
  old.shots[0].route = 'animation'
  write(old)
  assert.equal(run('check', '1').status, 0)
})

test('The style is set when a series or episode starts', (t) => {
  const { run, cwd } = series(t)
  const style = (path) => json(join(cwd, path)).style
  assert.equal(run('init', 'zines', '--style', 'zine').status, 0)
  assert.equal(style('zines/series.json'), 'zine')
  assert.equal(style('series.json'), 'paper-cutout')
  assert.equal(json(join(cwd, 'series.json')).voice_model.name, 'af_heart')
  const start = (...args) => run('new', ...args, '--format', 'myth-check', '--title', 'Pools', '--date', '2027-01-02')
  assert.equal(start('one', '--style', 'clay').status, 0)
  assert.equal(start('two').status, 0)
  assert.equal(style('episodes/2027-01-02-one-002/episode.json'), 'clay')
  assert.equal(style('episodes/2027-01-02-two-003/episode.json'), null)
  assert.match(start('three', '--style', 'oil-paint').stderr, /no style 'oil-paint'/)
  assert.equal(existsSync(join(cwd, 'episodes/2027-01-02-three-004')), false)
  assert.match(run('new', 'bad-date', '--format', 'myth-check', '--title', 'Pools', '--date', '01-02-2027').stderr, /YYYY-MM-DD/)
})

test('Episodes are named date-topic-number, and legacy numbered folders still work alongside them', (t) => {
  const cwd = mkdtempSync(join(tmpdir(), 'skate-order-'))
  t.after(() => rmSync(cwd, { recursive: true, force: true }))
  const run = (...args) => spawnSync('python3', [join(skill, 'scripts/skate.py'), ...args], { cwd, encoding: 'utf8' })
  assert.equal(run('init', '.').status, 0)
  const legacy = join(cwd, 'episodes/001-first-story')
  mkdirSync(legacy, { recursive: true })
  writeFileSync(
    join(legacy, 'episode.json'),
    JSON.stringify({ id: '001-first-story', title: 'First', format: 'origin-story', status: 'research', claims: [], shots: [] }),
  )
  assert.equal(run('new', 'the-900', '--format', 'impossible-attempt', '--title', 'The 900', '--date', '2027-01-03').status, 0)
  assert.ok(existsSync(join(cwd, 'episodes/2027-01-03-the-900-002/episode.json')))
  assert.equal(json(join(cwd, 'episodes/2027-01-03-the-900-002/episode.json')).id, '2027-01-03-the-900-002')
  const st = run('status')
  assert.equal(st.status, 0, st.stderr)
  assert.ok(st.stdout.indexOf('001-first-story') < st.stdout.indexOf('2027-01-03-the-900-002'))
  assert.match(run('prompt', '2', '1').stdout, /.*/)
  assert.match(run('prompt', '2027-01-03-the-900-002', '1').stdout, /.*/)
})

test('Real-skater stories use approved skater sheets instead of the host and block generated likenesses', (t) => {
  const { run, cwd, folder, write, episode } = series(t)
  assert.equal(run('skater', 'tony-alva-1976', '--name', 'Tony Alva', '--era', '1976 Dogtown').status, 0)
  assert.match(run('skater', 'tony-alva-1976', '--name', 'Tony Alva', '--era', '1976').stderr, /already in series\.json/)
  assert.equal(run('new', 'dogtown', '--format', 'origin-story', '--title', 'Dogtown', '--skater', 'tony-alva-1976', '--date', '2027-01-05').status, 0)
  const ep2 = json(join(cwd, 'episodes/2027-01-05-dogtown-002/episode.json'))
  assert.deepEqual(ep2.skaters, ['tony-alva-1976'])
  assert.deepEqual(ep2.real_people, ['Tony Alva'])

  // Wire the real skater into episode 1 to test check, ready and bible.
  const serPath = join(cwd, 'series.json')
  const setSeries = (fn) => {
    const s = json(serPath)
    fn(s)
    writeFileSync(serPath, JSON.stringify(s))
  }
  const e = episode()
  e.skaters = ['tony-alva-1976']
  e.shots[0].action = 'Tony Alva carves the coping'
  e.shots[1].action = 'Dewey points at the pool'
  write(e)
  // Missing description errors before anything else.
  assert.match(run('check', '1').stdout, /describe how they are drawn/)
  setSeries((s) => {
    s.approved = true
    s.skaters['tony-alva-1976'].description = 'lean teen skater, long brown hair, plain white tee, high-top canvas shoes'
    s.skaters['tony-alva-1976'].sources = [{ title: '1976 pool footage', url: 'https://example.com/alva-1976' }]
  })
  const checked = run('check', '1')
  assert.equal(checked.status, 0, checked.stdout)
  assert.match(checked.stdout, /sheets replace the host\. Dewey appears in a shot/)

  // Generated-art ingredients still cannot name a real skater.
  const withIng = structuredClone(e)
  withIng.ingredients = [{ id: 'alva', file: 'media/alva.png', image_prompt: 'Tony Alva carving a pool' }]
  write(withIng)
  assert.match(run('check', '1').stdout, /Generated art never shows real people/)

  // Unlisted real people still error in shots.
  const unlisted = structuredClone(e)
  unlisted.real_people.push('Stacy Peralta')
  unlisted.shots[0].action = 'Stacy Peralta waves'
  write(unlisted)
  assert.match(run('check', '1').stdout, /Give them a skater sheet/)

  // Ready waits for the skater's approved sheet PNG.
  e.script_approved = true
  write(e)
  assert.match(run('ready', '1').stderr, /skater sheet 'tony-alva-1976'/)
  setSeries((s) => {
    s.skaters['tony-alva-1976'].approved = true
  })
  assert.match(run('ready', '1').stderr, /skater sheet 'tony-alva-1976'/)
  mkdirSync(join(cwd, 'reference'), { recursive: true })
  writeFileSync(join(cwd, 'reference/tony-alva-1976.png'), 'sheet')
  assert.equal(run('ready', '1').status, 0)
  assert.equal(run('bible').status, 0)
  assert.match(readFileSync(join(cwd, 'bible.md'), 'utf8'), /tony-alva-1976.*Tony Alva, 1976 Dogtown.*Approved/)
})

test('Measured voice timing is kept until the narration changes', (t) => {
  const { run, folder, write, episode } = series(t)
  assert.equal(run('build', '1', '--seconds', '50').status, 0)
  const path = join(folder, 'timing.json')
  writeFileSync(path, JSON.stringify({ ...json(path), measured: true }))
  assert.match(run('build', '1').stdout, /50\.0s, timed to the voice/)
  const e = episode()
  e.shots[4].narration = 'Water got cut back. Pools sat bone dry.'
  write(e)
  const rebuilt = run('build', '1')
  assert.match(rebuilt.stdout, /Run film.py voice again/)
  assert.match(rebuilt.stdout, /estimated timing/)
})

// Runs the real drawing code against a canvas that records nothing but rejects bad numbers.
function stage(style, timing, episode, scenes) {
  const context = () => {
    const state = { globalAlpha: 1, setTransform() {}, getTransform: () => ({ inverse: () => ({}) }) }
    state.measureText = (s) => ({ width: s.length * 40 })
    state.createImageData = (w, h) => ({ data: new Uint8ClampedArray(w * h * 4) })
    state.createLinearGradient = state.createRadialGradient = () => ({ addColorStop: (k, c) => assert.match(c, /^(#[0-9a-f]{6}|rgba?\()/i) })
    state.createPattern = () => ({ setTransform() {} })
    return new Proxy(state, {
      get: (o, k) => k in o ? o[k] : (...a) => a.forEach((v) => typeof v === 'number' && assert.ok(Number.isFinite(v), `${style}: ${String(k)}(${a})`)),
      set: (o, k, v) => {
        if (/Style$/.test(k) && typeof v === 'string') assert.match(v, /^(#[0-9a-f]{3,8}|rgba?\([^N]*\))$/i, `${style}: ${k}=${v}`)
        o[k] = v
        return true
      },
    })
  }
  const box = vm.createContext({ console, structuredClone, OffscreenCanvas: class { getContext() { return context() } } })
  const load = (path) => vm.runInContext(readFileSync(path, 'utf8'), box, { filename: path })
  load(join(skill, 'film/engine.js'))
  styleFiles.forEach((f) => load(join(skill, 'film/styles', f)))
  load(join(skill, 'film/bowl.js'))
  load(join(skill, 'film/templates.js'))
  load(join(skill, 'assets/cast.js'))
  box.data = { timing, episode, ctx: context() }
  vm.runInContext(`const EPISODE=data.episode;TM=data.timing;SH=TM.shots;ctx=data.ctx;useStyle(${JSON.stringify(style)})`, box)
  if (scenes) load(scenes)
  return (code) => vm.runInContext(code, box)
}

test('Each style on offer can draw the whole example, and every sound cue exists', (t) => {
  const { run, folder, episode } = series(t)
  assert.equal(run('build', '1').status, 0)
  const timing = json(join(folder, 'timing.json'))
  const known = readFileSync(join(skill, 'scripts/sound.py'), 'utf8')
  for (const file of styleFiles) {
    const js = stage(file.replace('.js', ''), timing, episode(), join(folder, 'scenes.js'))
    assert.equal(30 % js('STYLE.poses'), 0, file)
    assert.equal(js('SCENES.filter(Boolean).length'), 8)
    for (const s of timing.shots)
      for (const k of [0.02, 0.35, 0.7, 0.98]) js(`draw(${s.start + (s.end - s.start) * k})`)
    for (const c of js('CUES')) {
      assert.match(known, new RegExp(`^def ${c.fx}\\(d, o\\):`, 'm'))
      assert.ok(c.t >= 0 && c.t < timing.total, c.fx)
    }
  }
})

test('Each style on offer can draw every template, and a shot without one shows its brief', (t) => {
  const { run, folder, episode } = series(t)
  assert.equal(run('build', '1').status, 0)
  const e = episode()
  const item = { label: 'October 1976', detail: 'As many letters as a detail line can have, 48 ok' }
  const scenes = [
    { template: 'title', title: 'A long title that uses up all of the seventy-two letters it is allowed!' },
    { template: 'comparison', title: 'Wheels', left: 'Clay', right: 'Polyurethane', subtitle: 'Not to scale' },
    { template: 'timeline', title: 'Dates', items: [item, item] },
    { template: 'timeline', title: 'Dates', items: [item, item, item, item] },
    { template: 'board-profile', title: 'Board' },
    { template: 'pool-profile', title: 'Pool' },
  ]
  e.shots.forEach((s, i) => (s.scene = scenes[i]))
  for (const file of styleFiles) {
    const js = stage(file.replace('.js', ''), json(join(folder, 'timing.json')), e)
    assert.deepEqual([...js('Object.keys(TEMPLATES)')].sort(), [...new Set(scenes.map((s) => s.template))].sort())
    js('for(const s of SH)for(const k of [0,.1,.35,.7,.99])draw(s.start+(s.end-s.start)*k)')
  }
})

test('Pool riders keep their energy and their wheels stay on the wall', (t) => {
  const { run, folder, episode } = series(t)
  assert.equal(run('build', '1').status, 0)
  const js = stage('clay', json(join(folder, 'timing.json')), episode(), join(folder, 'scenes.js'))
  for (const [drift, gap, top] of js(`RIDES.map(([p])=>{const e=p.slice(0,240).map(energy);return[(Math.max(...e)-Math.min(...e))/e[0],Math.max(...Array.from({length:120},(_,i)=>rideAt(p,i/30).gap)),Math.max(...p.map(s=>surf(Math.abs(s[0])).z))]})`)) {
    assert.ok(drift < 1e-3 && gap < 1e-6, `drift ${drift}, gap ${gap}`)
    assert.ok(top > 1 && top < js('T0'), `height ${top}`)
  }
})

test('Filing never selects a take; approving one does, for its route only', (t) => {
  const { run, cwd, folder, write, episode } = series(t)
  const clip = join(cwd, 'test.mp4')
  writeFileSync(clip, 'test-only media')
  assert.equal(run('file', '1', '1', clip).status, 0)
  assert.equal(run('file', '1', '1', clip).status, 0)
  assert.equal(episode().shots[0].status, 'review')
  assert.equal(episode().shots[0].approved_take, undefined)
  const madeBy = () => {
    assert.equal(run('build', '1').status, 0)
    return json(join(folder, 'render-plan.json')).shots[0].made_by
  }
  assert.equal(madeBy(), 'scenes.js')
  assert.doesNotMatch(readFileSync(join(folder, 'edit-sheet.csv'), 'utf8'), /shot01_take/)
  assert.equal(run('approve', '1', '1', '1').status, 0)
  assert.equal(madeBy(), 'approved take')
  assert.match(readFileSync(join(folder, 'edit-sheet.csv'), 'utf8'), /shot01_take1\.mp4/)
  assert.equal(run('file', '1', '1', clip).status, 0)
  assert.equal(episode().shots[0].approved_take, 'clips/shot01_take1.mp4')
  const e = episode()
  e.shots[0].route = 'still'
  write(e)
  assert.match(run('check', '1').stdout, /approved take belongs to a different route/)
  assert.equal(run('approve', '1', '1', '0').status, 0)
  assert.equal(madeBy(), 'scenes.js')
  writeFileSync(join(folder, 'scenes.js'), '// scene(1,()=>{})\n')
  assert.equal(madeBy(), 'template')
})

test('Production waits for the look, the script and every reference to be approved', (t) => {
  const { run, cwd, write, episode } = series(t)
  const e = episode()
  e.ingredients = [{ id: 'van', kind: 'prop', shared_file: 'shared-ingredients/van_v1.png', approved: true, image_prompt: 'A van' }]
  e.shots[4].ingredients = ['van']
  write(e)
  assert.match(run('ready', '1').stderr, /the series look .*the script .*reference 'van'/)
  const path = join(cwd, 'series.json')
  writeFileSync(path, JSON.stringify({ ...json(path), approved: true }))
  e.script_approved = true
  write(e)
  assert.equal(run('ready', '1', '1').status, 0)
  assert.match(run('ready', '1').stderr, /reference 'van'/)
  writeFileSync(join(cwd, 'shared-ingredients/van_v1.png'), 'test-only media')
  assert.equal(run('ready', '1').status, 0)
})

test('A template sketch is repeatable, escapes its text and makes a clip where FFmpeg can read SVG', (t) => {
  const { run, folder, write, episode } = series(t)
  const e = episode()
  e.shots[0].scene.title = 'A < B & C'
  write(e)
  const sketch = () => {
    const r = run('sketch', '1', '1', '--width', '270')
    assert.equal(r.status, 0, r.stderr)
    return readFileSync(join(folder, 'shot01-sketch.svg'), 'utf8')
  }
  const first = sketch()
  assert.match(first, /width="270" height="480"/)
  assert.match(first, /A &lt; B &amp; C/)
  assert.equal(sketch(), first)
  const deps = spawnSync('ffmpeg', ['-hide_banner', '-decoders'], { encoding: 'utf8' })
  if (deps.status !== 0 || !deps.stdout.includes('librsvg')) return t.diagnostic('FFmpeg with librsvg absent; SVG only')
  const clip = run('sketch', '1', '1', '--video', '--fps', '2', '--width', '270')
  assert.equal(clip.status, 0, clip.stderr)
  assert.ok(existsSync(join(folder, 'shot01-sketch.mp4')))
  assert.match(readFileSync(join(folder, 'render-log.csv'), 'utf8'), /svg sketch/)
})

test('Changing providers changes the handoffs, not the render plan', (t) => {
  const { run, cwd, folder } = series(t)
  const path = join(cwd, 'providers.json')
  const profile = json(path)
  assert.equal(profile.roles.research.provider, null)
  assert.equal(run('build', '1', '--seconds', '50').status, 0)
  const plan = readFileSync(join(folder, 'render-plan.json'), 'utf8')
  profile.roles.research = { mode: 'manual', provider: 'Example assistant', model: 'Example model' }
  writeFileSync(path, JSON.stringify(profile))
  assert.equal(run('build', '1', '--seconds', '50').status, 0)
  assert.equal(readFileSync(join(folder, 'render-plan.json'), 'utf8'), plan)
  const handoff = json(join(folder, 'provider-handoffs.json'))
  assert.equal(handoff.execution, 'handoff_only')
  assert.equal(handoff.roles.find((x) => x.role === 'research').selection.provider, 'Example assistant')
  profile.roles.research.mode = 'api'
  writeFileSync(path, JSON.stringify(profile))
  assert.match(run('providers').stderr, /mode must be one of/)
  assert.notEqual(run('build', '1').status, 0)
  rmSync(path) // a series without the file uses the neutral defaults
  assert.equal(run('build', '1').status, 0)
})

test('A frame can be asked for by shot and word', (t) => {
  const { run, folder } = series(t)
  assert.equal(run('build', '1').status, 0)
  const timing = json(join(folder, 'timing.json'))
  const code = "import sys,json;sys.path.insert(0,sys.argv[1]);import film;print(film.moment(json.load(open(sys.argv[2])),sys.argv[3]))"
  const at = (key) => spawnSync('python3', ['-c', code, join(skill, 'scripts'), join(folder, 'timing.json'), key], { encoding: 'utf8' })
  const word = timing.shots[3].words.find((w) => /^driest/.test(w.s))
  assert.ok(Math.abs(Number(at('4:driest').stdout) - word.t0) < 1e-6)
  assert.ok(Math.abs(Number(at('4:driest+.3').stdout) - word.t0 - 0.3) < 1e-6)
  assert.equal(Number(at('12.5').stdout), 12.5)
  assert.match(at('4:banana').stderr, /shot 4 does not say 'banana'/)
  assert.match(at('soon').stderr, /use seconds, or a shot and a word/)
})

test('A clone keeps stories out of git, and its launcher runs commands in the right series', (t) => {
  const stories = mkdtempSync(join(tmpdir(), 'shorts-'))
  t.after(() => rmSync(stories, { recursive: true, force: true }))
  const shorts = (...args) => spawnSync('./shorts', args, { encoding: 'utf8', env: { ...process.env, SHORTS_DIR: stories } })
  assert.equal(shorts('init', 'my-series', '--style', 'zine-newsprint').status, 0)
  assert.equal(json(join(stories, 'my-series/series.json')).style, 'zine-newsprint')
  assert.equal(shorts('list').stdout, 'my-series\n')
  assert.equal(shorts('my-series', 'example').status, 0)
  const [epDir] = readdirSync(join(stories, 'my-series/episodes'))
  assert.match(epDir, /^\d{4}-\d{2}-\d{2}-dry-pools-001$/)
  assert.match(shorts('my-series').stdout, new RegExp(epDir))
  assert.equal(shorts('my-series', 'check', '001').status, 0)
  assert.equal(shorts('my-series', 'ready', '001').status, 1)
  const flow = (...args) => shorts('my-series', 'flow', ...args, `episodes/${epDir}`)
  assert.equal(shorts('my-series', 'build', '001').status, 0)
  assert.equal(flow('start').status, 0)
  assert.match(flow('plan').stdout, /credits by hand, or \$/)
  assert.match(shorts('nothing', 'status').stderr, /no series 'nothing'/)
  assert.notEqual(shorts('init', '../outside').status, 0)
  assert.equal(spawnSync('git', ['check-ignore', '-q', 'stories/my-series/series.json']).status, 0)
  assert.match(readFileSync('.ignore', 'utf8'), /^!\/stories$/m)
  assert.equal(realpathSync('.agents/skills/skate-history-shorts'), skill)
  assert.ok(existsSync('.agents/skills/google-flow-clips/SKILL.md'))
})
