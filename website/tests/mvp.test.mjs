import { test } from 'node:test'
import assert from 'node:assert/strict'
import { spawn, spawnSync } from 'node:child_process'
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const script = fileURLToPath(new URL('../../skills/ai-workflows/build-xr-mvp/scripts/mvp.mjs', import.meta.url))
function project(t) {
  const cwd = mkdtempSync(join(tmpdir(), 'mvp-'))
  t.after(() => rmSync(cwd, { recursive: true, force: true }))
  const env = { ...process.env }
  const run = (cmd, ...args) => {
    const r = spawnSync(cmd, args, { cwd, env, encoding: 'utf8' })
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
  return { cwd, env, run, mvp, write, commit, smoke, edit }
}
const fill = (brief) => Object.assign(brief, {
  title: 'T', pitch: 'p', fun: 'f', look: 'l', loop: ['a', 'b', 'c'], smoke: 'node', cuts: ['extra'],
  test: { firstActionSeconds: 20, whyVr: 'you reach for it', stop: 'nobody plays twice' },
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
test('The brief needs playtest goals, and the report asks about each one', (t) => {
  const p = project(t)
  p.edit((b) => { fill(b); b.test.stop = '' })
  const refused = p.mvp('approve', 'Sam')
  assert.equal(refused.code, 2)
  assert.match(refused.out, /"test" needs/)
  p.edit(fill)
  assert.equal(p.mvp('approve', 'Sam').code, 0)
  assert.equal(p.mvp('report').code, 0)
  const report = readFileSync(join(p.cwd, 'mvp/REPORT.md'), 'utf8')
  for (const goal of [/within 20 seconds/, /another round/, /you reach for it/, /nobody plays twice/]) assert.match(report, goal)
  assert.match(report, /Not planned in this approved brief/)
})
test('Organic clip test stays pending for human play and its approved target is frozen', (t) => {
  const p = project(t)
  p.edit((b) => { fill(b); b.test.organicContent = { minutes: 10, targetDistinctClips: 3, minClipSeconds: 10, maxClipSeconds: 30, hypotheses: [] } })
  assert.match(p.mvp('approve', 'Sam').out, /test\.organicContent/)
  p.edit((b) => { b.test.organicContent.hypotheses = ['Catch a falling prop at the last second'] })
  assert.equal(p.mvp('approve', 'Sam').code, 0)
  assert.equal(p.mvp('report').code, 0)
  const report = readFileSync(join(p.cwd, 'mvp/REPORT.md'), 'utf8')
  for (const pattern of [/Pending human play/, /10 minutes of ordinary play/, /3 distinct compelling 10–30-second moments/, /Catch a falling prop/, /Distinct qualifying moments: pending/, /not an automatic rejection/]) assert.match(report, pattern)
  p.edit((b) => { b.test.organicContent.targetDistinctClips = 2 })
  assert.match(p.mvp('next').out, /changed after Sam approved it: test/)
})
test('An approved plan goes to an empty repository, and the build clock waits for it', (t) => {
  const p = project(t), repo = join(p.cwd, 'repo.git'), built = join(p.cwd, 'built')
  Object.assign(p.env, { GIT_AUTHOR_NAME: 't', GIT_AUTHOR_EMAIL: 't@example.com', GIT_COMMITTER_NAME: 't', GIT_COMMITTER_EMAIL: 't@example.com' })
  p.run('git', 'init', '-q', '--bare', '--initial-branch=main', '--object-format=sha256', repo)
  p.edit(fill)
  mkdirSync(join(p.cwd, 'mvp/research'))
  p.write('mvp/research/scan.md', 'private')
  assert.match(p.mvp('handover', repo).out, /not approved/)
  p.mvp('approve', 'Sam')
  assert.match(p.mvp('handover', repo).out, /plan\.md was not there/)
  p.write('mvp/plan.md', 'one')
  assert.match(p.mvp('approve', 'Sam').out, /ask the user for an empty repository/)
  p.write('mvp/plan.md', 'two')
  assert.match(p.mvp('handover', repo).out, /plan\.md changed after Sam approved it/)
  p.write('mvp/plan.md', 'one')
  const done = p.mvp('handover', repo)
  assert.equal(done.code, 0, done.out)
  assert.match(done.out, /without the research/)
  assert.match(p.mvp('handover', repo).out, /not empty/)

  p.run('git', 'clone', '-q', repo, built)
  assert.ok(!existsSync(join(built, 'mvp/research')), 'the research stays private')
  assert.match(readFileSync(join(built, 'README.md'), 'utf8'), /Sam approved/)
  const log = JSON.parse(readFileSync(join(built, 'mvp/log.json'), 'utf8'))
  log.approvedAt = '2020-01-01T00:00:00.000Z'
  writeFileSync(join(built, 'mvp/log.json'), JSON.stringify(log))
  const next = p.run(process.execPath, '-e', `process.chdir('built');process.argv=['','','next'];import('${new URL('../../skills/ai-workflows/build-xr-mvp/scripts/mvp.mjs', import.meta.url)}')`)
  assert.match(next.out, /6\.0 h left/)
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

// Stands in for Vercel: npx answers like `vercel@69`, and a small server is the public site.
const fakeNpx = `#!/usr/bin/env node
const { cpSync, existsSync, mkdirSync, appendFileSync } = require('node:fs'), args = process.argv.slice(2).join(' ')
appendFileSync('calls.txt', args + '\\n')
const say = (o, code = 0) => { console[o.reason === 'login_required' ? 'error' : 'log'](JSON.stringify(o)); process.exit(code) }
if (/project inspect/.test(args)) existsSync('exists') ? say({ name: 'my-game' }) : say({ reason: process.env.REASON || 'project_not_found' }, 1)
if (/project create/.test(args)) say({})
if (/deploy/.test(args)) { mkdirSync('live', { recursive: true }); cpSync('dist', 'live', { recursive: true }); say({ deployment: { productionUrl: process.env.SITE } }) }
`
const server = `const { createServer } = require('node:http'), { existsSync, readFileSync } = require('node:fs')
createServer((q, r) => { const f = 'live' + (q.url === '/' ? '/index.html' : q.url)
  if (existsSync('login')) { r.writeHead(302, { location: 'https://vercel.com/sso-api' }); return r.end() }
  existsSync(f) ? r.end(readFileSync(f)) : (r.writeHead(404), r.end()) }).listen(0, '127.0.0.1', function () { console.log(this.address().port) })`
test('Only a passed stage goes online, on a new project, and every file is compared', async (t) => {
  const p = project(t)
  p.edit((b) => { fill(b); b.allow.testSite = 'my-team/my-game' })
  mkdirSync(join(p.cwd, 'bin'))
  p.write('bin/npx', fakeNpx)
  chmodSync(join(p.cwd, 'bin/npx'), 0o755)
  p.write('.gitignore', 'bin\nlive\ndist\ncalls.txt\nexists\nlogin\n')
  p.write('package.json', JSON.stringify({ scripts: { build: `node -e "const f=require('fs');f.mkdirSync('dist/a',{recursive:true});f.writeFileSync('dist/index.html','hi');f.writeFileSync('dist/a/b.bin','x')"` } }))
  const site = spawn(process.execPath, ['-e', server], { cwd: p.cwd })
  t.after(() => site.kill())
  const port = await new Promise((done) => site.stdout.once('data', (d) => done(String(d).trim())))
  Object.assign(p.env, { SITE: `http://127.0.0.1:${port}`, PATH: `${join(p.cwd, 'bin')}:${process.env.PATH}` })
  p.mvp('approve', 'Sam')
  p.smoke('loop', 'pass')
  p.commit()

  p.write('exists', '')
  assert.match(p.mvp('site').out, /already has a project/)
  rmSync(join(p.cwd, 'exists'))
  p.env.REASON = 'something_else'
  assert.equal(p.mvp('site').code, 2, 'an unclear answer creates nothing')
  p.env.REASON = 'login_required'
  assert.match(p.mvp('site').out, /The user runs/)
  delete p.env.REASON
  assert.doesNotMatch(readFileSync(join(p.cwd, 'calls.txt'), 'utf8'), /create/)
  assert.equal(p.mvp('site').code, 0)

  assert.equal(p.mvp('publish').code, 2, 'nothing has passed')
  assert.equal(p.mvp('check').code, 0)
  assert.match(p.mvp('next').out, /First run: publish/)
  p.write('later.txt', 'x')
  p.commit()
  assert.match(p.mvp('publish').out, /Only tested versions go online/)
  rmSync(join(p.cwd, 'later.txt'))
  p.commit()
  p.write('login', '')
  assert.match(p.mvp('publish').out, /asks for a login[^]*Attempt 1 of 3/)
  rmSync(join(p.cwd, 'login'))
  const done = p.mvp('publish')
  assert.equal(done.code, 0, done.out)
  assert.match(done.out, /All 2 files match/)
  assert.match(readFileSync(join(p.cwd, 'calls.txt'), 'utf8'), /deploy --cwd dist --project my-game --prod .*--scope my-team/)
  assert.match(p.mvp('next').out, /Online: http/)
  p.mvp('report')
  assert.match(readFileSync(join(p.cwd, 'mvp/REPORT.md'), 'utf8'), /Open http:\/\/127/)
})
test('With a git site, publish pushes the passed version and waits for a look at it', (t) => {
  const p = project(t)
  p.edit((b) => { fill(b); b.allow.testSite = 'my-game' })
  p.mvp('approve', 'Sam')
  p.smoke('loop', 'pass')
  p.commit()
  assert.match(p.mvp('site', 'git').out, /does not allow "push"/)
  p.edit((b) => { b.allow.push = true })
  p.mvp('approve', 'Sam')
  assert.match(p.mvp('site', 'git').out, /no GitHub repository/)
  p.run('git', 'init', '-q', '--bare', 'remote')
  p.write('.gitignore', 'remote\n')
  p.commit()
  p.run('git', 'remote', 'add', 'origin', join(p.cwd, 'remote'))
  assert.equal(p.mvp('site', 'git').code, 0)
  assert.equal(p.mvp('online', 'https://my-game.vercel.app').code, 2, 'nothing was pushed')
  p.mvp('check')
  assert.equal(p.mvp('publish').code, 0)
  assert.equal(p.run('git', '-C', 'remote', 'rev-parse', 'main').out, p.run('git', 'rev-parse', 'HEAD').out)
  assert.match(p.mvp('next').out, /run: online/)
  assert.equal(p.mvp('online', 'my-game').code, 2)
  assert.equal(p.mvp('online', 'https://my-game.vercel.app').code, 0)
  assert.match(p.mvp('next').out, /Online: https:\/\/my-game/)
  p.write('later.txt', 'x')
  p.commit()
  assert.match(p.mvp('publish').out, /Only tested versions go online/)
})
