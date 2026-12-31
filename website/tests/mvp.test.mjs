import { test } from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const script = fileURLToPath(new URL('../../skills/ai-workflows/build-xr-mvp/scripts/mvp.mjs', import.meta.url))
function project(t) {
  const cwd = mkdtempSync(join(tmpdir(), 'mvp-'))
  t.after(() => rmSync(cwd, { recursive: true, force: true }))
  const run = (cmd, ...args) => {
    const r = spawnSync(cmd, args, { cwd, encoding: 'utf8' })
    return { code: r.status, out: r.stdout + r.stderr }
  }
  const mvp = (...args) => run(process.execPath, script, ...args)
  const write = (path, text) => writeFileSync(join(cwd, path), text)
  const commit = () => { run('git', 'add', '-A'); run('git', '-c', 'user.name=t', '-c', 'user.email=t@example.com', 'commit', '-qm', 'x') }
  // A smoke that passes, fails a check, or breaks before it checks anything.
  const smoke = (id, result) => write(`scripts/smoke-${id}.mjs`, { pass: '', fail: 'console.log("FAIL  it lights up   saw 0");process.exit(1)', broke: 'process.exit(1)' }[result])
  const edit = (change) => {
    const brief = JSON.parse(readFileSync(join(cwd, 'mvp/brief.json'), 'utf8'))
    change(brief)
    write('mvp/brief.json', JSON.stringify(brief))
  }
  run('git', 'init', '-q')
  mkdirSync(join(cwd, 'scripts'))
  assert.equal(mvp('init').code, 0)
  return { mvp, write, commit, smoke, edit }
}
const fill = (brief) => Object.assign(brief, {
  title: 'T', pitch: 'p', fun: 'f', look: 'l', loop: ['a', 'b', 'c'], smoke: 'node', cuts: ['extra'],
  must: [{ id: 'main', do: 'd', see: 's' }, { id: 'extra', do: 'd', see: 's' }],
  stages: [{ id: 'loop', goal: 'g', checks: ['smoke:loop'] }, { id: 'game', goal: 'g', checks: ['smoke:*'] }],
})

test('An unfinished brief is refused, and an approved one is frozen', (t) => {
  const p = project(t)
  assert.equal(p.mvp('approve', 'Sam').code, 2)
  p.edit(fill)
  assert.equal(p.mvp('approve', 'Sam').code, 0)
  assert.equal(p.mvp('next').code, 0)
  p.edit((b) => { b.stages[0].checks = [] })
  const changed = p.mvp('check')
  assert.equal(changed.code, 2)
  assert.match(changed.out, /changed after Sam approved it: stages/)
})
test('A must-have passes only after its smoke was seen failing', (t) => {
  const p = project(t)
  p.edit(fill)
  p.mvp('approve', 'Sam')
  for (const id of ['loop', 'main', 'extra']) p.smoke(id, 'pass')
  assert.equal(p.mvp('red', 'main').code, 2, 'the loop comes first')
  assert.equal(p.mvp('check').code, 2, 'uncommitted work')
  p.commit()
  assert.equal(p.mvp('check').code, 0)
  assert.match(p.mvp('check').out, /Never seen failing/)
  assert.equal(p.mvp('red', 'main').code, 1, 'it passes without the feature')
  p.smoke('main', 'broke')
  assert.equal(p.mvp('red', 'main').code, 2, 'a missing server is not a failed check')
  for (const id of ['main', 'extra']) {
    p.smoke(id, 'fail')
    assert.equal(p.mvp('red', id).code, 0)
    p.smoke(id, 'pass')
  }
  p.commit()
  assert.equal(p.mvp('check').code, 0)
  assert.equal(p.mvp('report').code, 0)
  assert.match(p.mvp('next').out, /READY FOR THE HEADSET/)
})
test('Three failed tries stop the agent, and only agreed must-haves can be cut', (t) => {
  const p = project(t)
  p.edit(fill)
  p.mvp('approve', 'Sam')
  p.smoke('loop', 'pass')
  for (const id of ['main', 'extra']) p.smoke(id, 'fail')
  p.commit()
  p.mvp('check')
  for (const id of ['main', 'extra']) p.mvp('red', id)
  p.smoke('main', 'pass')
  p.commit()
  assert.deepEqual([1, 2, 3].map(() => p.mvp('check').code), [1, 1, 3])
  assert.equal(p.mvp('cut', 'main', 'no').code, 2)
  assert.equal(p.mvp('cut', 'extra', 'too', 'slow').code, 0)
  assert.equal(p.mvp('check').code, 0)
})
