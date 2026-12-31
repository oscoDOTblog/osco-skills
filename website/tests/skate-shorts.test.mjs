import { test } from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, writeFileSync, existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'

const skill = resolve('skills/ai-workflows/skate-history-shorts')
function series(t) {
  const cwd = mkdtempSync(join(tmpdir(), 'skate-'))
  t.after(() => rmSync(cwd, { recursive: true, force: true }))
  const run = (...args) => spawnSync('python3', [join(skill, 'scripts/skate.py'), ...args], { cwd, encoding: 'utf8' })
  assert.equal(run('init', '.').status, 0)
  assert.equal(run('new', 'dry-pools', '--format', 'myth-check', '--title', 'Pools').status, 0)
  const folder = join(cwd, 'episodes/001-dry-pools')
  const write = (episode) => writeFileSync(join(folder, 'episode.json'), JSON.stringify(episode))
  return { run, cwd, folder, write }
}
const example = () => JSON.parse(readFileSync(join(skill, 'assets/example-episode.json'), 'utf8'))

test('Native episode builds eight planned shots and voiceover-timed captions; no video-generation queue', (t) => {
  const { run, folder, write } = series(t)
  write(example())
  const built = run('build', '1', '--seconds', '50')
  assert.equal(built.status, 0, built.stdout + built.stderr)
  assert.match(readFileSync(join(folder, 'captions.srt'), 'utf8'), /--> 00:00:50,000\n.+\n$/)
  const plan = JSON.parse(readFileSync(join(folder, 'render-plan.json'), 'utf8'))
  assert.equal(plan.shots.length, 8)
  assert.equal(plan.shots.filter(s => s.renderer === 'built-in-svg').length, 7)
  assert.equal(plan.shots.filter(s => s.renderer === 'blender-or-three').length, 1)
  assert.ok(Math.abs(plan.duration - 50) < 1e-6)
  assert.equal(existsSync(join(folder, 'flow-queue.csv')), false)
})

test('Skate check stops thin sourcing, real names in prompts, legacy video routes and invalid scene params', (t) => {
  const { run, write } = series(t)
  const cases = [
    [(e) => e.claims.find((c) => c.status === 'verified').sources.pop(), /needs two independent sites/],
    [(e) => (e.shots[0].action = 'Hugh Holland waves'), /contains the real name/],
    [(e) => (e.shots[0].route = 'video'), /migrate legacy video/],
    [(e) => (e.shots[0].scene.template = 'nonexistent'), /scene.template/],
  ]
  for (const [damage, message] of cases) {
    const episode = example()
    damage(episode)
    write(episode)
    const checked = run('check', '1')
    assert.equal(checked.status, 1)
    assert.match(checked.stdout, message)
  }
})

test('Native preview is deterministic and production preflight requires explicit approval', (t) => {
  const { run, cwd, folder, write } = series(t)
  const e = example()
  write(e)
  assert.match(run('ready','1','1').stderr, /approve the series bible and script/)
  let preview = run('render','1','1','--preview','--width','270')
  assert.equal(preview.status,0,preview.stderr)
  const path = join(folder,'shot01-preview.svg')
  const first = readFileSync(path,'utf8')
  assert.match(first,/width="270" height="480"/)
  assert.equal(run('render','1','1','--preview','--width','270').status,0)
  assert.equal(readFileSync(path,'utf8'),first)
  const sp = join(cwd,'series.json')
  const s = JSON.parse(readFileSync(sp,'utf8'))
  s.approved = true
  e.script_approved = true
  write(e)
  writeFileSync(sp,JSON.stringify(s))
  assert.equal(run('ready','1','1').status,0)
  assert.match(run('ready','1','6').stderr,/must be approved and exist/)
  assert.match(run('render','1','1').stderr,/run build first/)
})

test('Filing never selects a take until explicit review approval', (t) => {
  const { run, cwd, folder, write } = series(t)
  write(example())
  const source = join(cwd, 'test.mp4')
  writeFileSync(source, 'test-only media')
  assert.equal(run('file', '1', '1', source).status, 0)
  assert.equal(run('file', '1', '1', source).status, 0)
  let e = JSON.parse(readFileSync(join(folder, 'episode.json'), 'utf8'))
  assert.equal(e.shots[0].status, 'review')
  assert.equal(e.shots[0].approved_take, undefined)
  assert.equal(run('build', '1').status, 0)
  assert.doesNotMatch(readFileSync(join(folder, 'edit-sheet.csv'), 'utf8'), /shot01_take/)
  assert.equal(run('approve', '1', '1', '1').status, 0)
  e = JSON.parse(readFileSync(join(folder, 'episode.json'), 'utf8'))
  assert.equal(e.shots[0].approved_take, 'clips/shot01_take1.mp4')
  assert.equal(run('build', '1').status, 0)
  const csv = readFileSync(join(folder, 'edit-sheet.csv'), 'utf8')
  assert.match(csv, /shot01_take1\.mp4/)
  assert.doesNotMatch(csv, /shot01_take2\.mp4/)
  assert.equal(run('file', '1', '1', source).status, 0)
  e = JSON.parse(readFileSync(join(folder, 'episode.json'), 'utf8'))
  assert.equal(e.shots[0].approved_take, 'clips/shot01_take1.mp4')
  e.shots[0].route = 'still'
  write(e)
  assert.match(run('check', '1').stdout, /approved take belongs to a different route/)
})

test('SVG frame rendering escapes text and changes with progress; video export if FFmpeg supports SVG', (t) => {
  const {run,cwd,folder,write} = series(t)
  const e = example()
  const s = JSON.parse(readFileSync(join(cwd,'series.json'),'utf8'))
  s.approved=true
  e.script_approved=true
  e.shots[0].scene.title = 'A < B & C'
  write(e)
  writeFileSync(join(cwd,'series.json'),JSON.stringify(s))
  assert.equal(run('render','1','1','--preview','--width','270').status,0)
  assert.match(readFileSync(join(folder,'shot01-preview.svg'),'utf8'), /A &lt; B &amp; C/)
  const deps = spawnSync('ffmpeg',['-hide_banner','-decoders'],{encoding:'utf8'})
  if (deps.status !== 0 || !deps.stdout.includes('librsvg')) return t.diagnostic('FFmpeg with librsvg absent; SVG preview verified')
  assert.equal(run('build','1','--seconds','50').status,0)
  const r = run('render','1','1','--fps','2','--width','270')
  assert.equal(r.status,0,r.stderr)
  assert.ok(existsSync(join(folder,'shot01-native.mp4')))
  const log = JSON.parse(readFileSync(join(folder,'episode.json'),'utf8')).shots[0].render_log
  assert.ok(log[0].frames > 0)
})

test('Provider selection changes handoff routing, not scene data, timeline or native frames', (t) => {
  const {run,cwd,folder,write} = series(t)
  write(example())
  const path = join(cwd,'providers.json')
  const profile = JSON.parse(readFileSync(path,'utf8'))
  assert.equal(profile.roles.research.provider,null)
  assert.equal(run('build','1','--seconds','50').status,0)
  assert.equal(run('render','1','1','--preview','--width','270').status,0)
  const plan = readFileSync(join(folder,'render-plan.json'),'utf8')
  const svg = readFileSync(join(folder,'shot01-preview.svg'),'utf8')
  profile.roles.research = {mode:'manual',provider:'Example research assistant',model:'Example model A'}
  profile.roles.narration = {mode:'local',provider:'User recording',model:null}
  writeFileSync(path,JSON.stringify(profile))
  assert.equal(run('build','1','--seconds','50').status,0)
  assert.equal(run('render','1','1','--preview','--width','270').status,0)
  assert.equal(readFileSync(join(folder,'render-plan.json'),'utf8'),plan)
  assert.equal(readFileSync(join(folder,'shot01-preview.svg'),'utf8'),svg)
  const handoff = JSON.parse(readFileSync(join(folder,'provider-handoffs.json'),'utf8'))
  assert.equal(handoff.execution,'handoff_only')
  assert.equal(handoff.roles.find(x=>x.role==='research').selection.provider,'Example research assistant')
  assert.equal(handoff.roles.find(x=>x.role==='narration').selection.provider,'User recording')
  assert.equal(run('providers').status,0)
  profile.roles.research.mode='api'
  writeFileSync(path,JSON.stringify(profile))
  assert.match(run('providers').stderr,/mode must be one of/)
  assert.notEqual(run('build','1').status,0)
  rmSync(path)
  assert.equal(run('providers').status,0) // old series without profile uses neutral defaults
  assert.equal(run('build','1','--seconds','50').status,0)
})
