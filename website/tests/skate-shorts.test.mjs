import { test } from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'

const skill = resolve('skills/ai-workflows/skate-history-shorts')
function series(t) {
  const cwd = mkdtempSync(join(tmpdir(), 'skate-'))
  t.after(() => rmSync(cwd, { recursive: true, force: true }))
  const run = (...args) =>
    spawnSync('python3', [join(skill, 'scripts/skate.py'), ...args], { cwd, encoding: 'utf8' })
  assert.equal(run('init', '.').status, 0)
  assert.equal(run('new', 'dry-pools', '--format', 'myth-check', '--title', 'Pools').status, 0)
  const folder = join(cwd, 'episodes/001-dry-pools')
  const write = (episode) => writeFileSync(join(folder, 'episode.json'), JSON.stringify(episode))
  return { run, cwd, folder, write }
}
const example = () => JSON.parse(readFileSync(join(skill, 'assets/example-episode.json'), 'utf8'))

test('Skate example builds prompts, and captions run to the voiceover length', (t) => {
  const { run, folder, write } = series(t)
  write(example())
  const built = run('build', '1', '--seconds', '50')
  assert.equal(built.status, 0, built.stdout + built.stderr)
  assert.match(readFileSync(join(folder, 'captions.srt'), 'utf8'), /--> 00:00:50,000\n.+\n$/)
  assert.equal(readFileSync(join(folder, 'flow-prompts.md'), 'utf8').match(/^### Shot /gm).length, 3)
  assert.equal(readFileSync(join(folder, 'visual-plan.md'), 'utf8').match(/^### Shot /gm).length, 8)
  assert.match(readFileSync(join(folder, 'flow-queue.csv'), 'utf8'), /shared-ingredients\/host_v1.png/)
})

test('Skate check stops thin sourcing, real names in prompts and overlong lines', (t) => {
  const { run, write } = series(t)
  const cases = [
    [(e) => e.claims.find((c) => c.status === 'verified').sources.pop(), /needs two independent sites/],
    [(e) => (e.shots[0].action = 'Hugh Holland waves'), /contains the real name/],
    [(e) => (e.shots[0].narration = 'word '.repeat(30)), /Split the shot/],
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

test('Legacy all-video manifests still build; stills can outlast video clip defaults', (t) => {
  const { run, folder, write } = series(t)
  const e = example()
  e.shots.forEach((shot) => delete shot.route)
  write(e)
  assert.equal(run('build', '1').status, 0)
  assert.equal(readFileSync(join(folder, 'flow-prompts.md'), 'utf8').match(/^### Shot /gm).length, 8)
  e.shots[1].route = 'still'
  e.shots[1].clip_seconds = 1
  write(e)
  assert.equal(run('check', '1').status, 0)
  e.shots[1].route = 'nonsense'
  write(e)
  assert.match(run('check', '1').stdout, /invalid route/)
})

test('Flow preflight requires approvals and files and enforces retry and batch budgets', (t) => {
  const { run, cwd, folder, write } = series(t)
  const e = example()
  const sp = join(cwd, 'series.json')
  const ser = JSON.parse(readFileSync(sp, 'utf8'))
  const ready = (credits = '5') => run('ready', '1', '1', '--next-credits', credits)
  const log = (credits) => run('attempt', '1', '1', '--credits', credits, '--model', 'test', '--resolution', '720p', '--seconds', '8', '--outcome', 'rejected')
  write(e)
  assert.match(ready().stderr, /approve the series bible and script/)
  ser.approved = true
  ser.production.episode_credit_cap = 15
  ser.production.batch_credit_cap = 12
  writeFileSync(sp, JSON.stringify(ser))
  e.script_approved = true
  e.ingredients.forEach((i) => i.approved = true)
  write(e)
  assert.match(ready().stderr, /must be approved and exist/)
  mkdirSync(join(cwd, 'shared-ingredients'), { recursive: true })
  writeFileSync(join(cwd, 'shared-ingredients', 'host_v1.png'), 'test-only')
  writeFileSync(join(folder, 'ingredients/pool.png'), 'test-only')
  assert.equal(ready().status, 0)
  assert.match(ready('16').stderr, /episode credit cap/)
  assert.match(ready('13').stderr, /batch credit cap/)
  assert.equal(log('5').status, 0)
  assert.match(ready('8').stderr, /batch credit cap/)
  assert.equal(log('5').status, 0)
  assert.match(ready('1').stderr, /attempt limit reached/)
  const budget = JSON.parse(run('budget', '1').stdout)
  assert.equal(budget.actual_credits, 10)
  assert.equal(budget.video_shots, 3)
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
