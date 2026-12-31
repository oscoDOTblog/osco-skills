import { test } from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import vm from 'node:vm'

const skill = resolve('skills/ai-workflows/skate-history-shorts')
const styleFiles = readdirSync(join(skill, 'film/styles')).sort()
const json = (path) => JSON.parse(readFileSync(path, 'utf8'))
function series(t) {
  const cwd = mkdtempSync(join(tmpdir(), 'skate-'))
  t.after(() => rmSync(cwd, { recursive: true, force: true }))
  const run = (...args) =>
    spawnSync('python3', [join(skill, 'scripts/skate.py'), ...args], { cwd, encoding: 'utf8' })
  assert.equal(run('init', '.').status, 0)
  assert.equal(run('example').status, 0)
  const folder = join(cwd, 'episodes/001-dry-pools')
  const write = (episode) => writeFileSync(join(folder, 'episode.json'), JSON.stringify(episode))
  return { run, cwd, folder, write, episode: () => json(join(folder, 'episode.json')) }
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
  assert.equal(readFileSync(join(folder, 'storyboard.md'), 'utf8').match(/^### Shot /gm).length, 8)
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
    [(e) => (e.style = 'oil-paint'), /is not one of: chalkboard, clay, paper-cutout, zine/],
  ]
  for (const [damage, message] of cases) {
    const e = structuredClone(original)
    damage(e)
    write(e)
    const checked = run('check', '1')
    assert.equal(checked.status, 1)
    assert.match(checked.stdout, message)
  }
  // Episodes from before the film kit still load.
  const old = structuredClone(original)
  old.shots[0].route = 'video'
  write(old)
  assert.equal(run('check', '1').status, 0)
  assert.match(run('check', '1').stdout, /treated as 'animation'/)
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
  load(join(skill, 'assets/cast.js'))
  box.data = { timing, episode, ctx: context() }
  vm.runInContext(`const EPISODE=data.episode;TM=data.timing;SH=TM.shots;ctx=data.ctx;useStyle(${JSON.stringify(style)})`, box)
  if (scenes) load(scenes)
  return (code) => vm.runInContext(code, box)
}

test('Every style draws every shot of the example, and every sound cue exists', (t) => {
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
  // With no scenes yet, each shot shows its brief.
  stage('zine', timing, episode())('SH.forEach(s=>draw(s.start+.1))')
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
