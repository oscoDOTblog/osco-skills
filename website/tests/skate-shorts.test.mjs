import { test } from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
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
  return { run, folder, write }
}
const example = () => JSON.parse(readFileSync(join(skill, 'assets/example-episode.json'), 'utf8'))

test('Skate example builds prompts, and captions run to the voiceover length', (t) => {
  const { run, folder, write } = series(t)
  write(example())
  const built = run('build', '1', '--seconds', '50')
  assert.equal(built.status, 0, built.stdout + built.stderr)
  assert.match(readFileSync(join(folder, 'captions.srt'), 'utf8'), /--> 00:00:50,000\n.+\n$/)
  assert.equal(readFileSync(join(folder, 'flow-prompts.md'), 'utf8').match(/^### Shot /gm).length, 8)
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
