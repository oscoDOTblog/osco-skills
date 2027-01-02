import { test } from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('../../skills/', import.meta.url))
function project(t, script) {
  const cwd = mkdtempSync(join(tmpdir(), 'rounds-'))
  t.after(() => rmSync(cwd, { recursive: true, force: true }))
  const sh = (cmd, ...args) => {
    const r = spawnSync(cmd, args, { cwd, encoding: 'utf8' })
    return { code: r.status, out: r.stdout + r.stderr }
  }
  const write = (path, text) => { mkdirSync(join(cwd, path, '..'), { recursive: true }); writeFileSync(join(cwd, path), text) }
  sh('git', 'init', '-q')
  const commit = () => { sh('git', 'add', '-A'); sh('git', '-c', 'user.name=t', '-c', 'user.email=t@example.com', 'commit', '-qm', 'x') }
  write('game.txt', 'broken')
  commit()
  return { cwd, write, commit, run: (...args) => sh(process.execPath, join(root, script), ...args), read: (path) => readFileSync(join(cwd, path), 'utf8') }
}
function playtest(t, settings = {}) {
  const p = project(t, 'ai-workflows/run-playtest-round/scripts/rounds.mjs')
  assert.equal(p.run('init').code, 0)
  p.write('playtest/settings.json', JSON.stringify({ perRound: 2, openChecks: 1, smoke: 'node', health: ['smoke:*'], fps: { target: 72, everyRounds: 2 }, ...settings }))
  p.items = (...list) => p.write('playtest/items.json', JSON.stringify(list))
  p.start = (text) => { p.write('notes.md', text); return p.run('start', 'notes.md', 'Sam') }
  // Passes once game.txt says "fixed".
  p.write('scripts/smoke-menu.mjs', `import { readFileSync } from 'node:fs'; if (!readFileSync('game.txt', 'utf8').includes('fixed')) { console.log('FAIL  grabs after the menu   saw nothing'); process.exit(1) }`)
  return p
}
const bug = { id: 'grab', round: 1, kind: 'bug', quote: "can't grab after the menu", do: 'Hands grab after the menu', ask: 'Can you grab after the menu?' }
const big = { id: 'physics', round: 1, kind: 'rework', quote: 'full physics please', do: 'Things fall', ask: 'Did things fall?' }
const notes = "- can't grab after the menu\n- full physics please"

test('No line of the notes gets lost, and quotes are the player\'s words', (t) => {
  const p = playtest(t)
  p.start(notes)
  p.items(bug)
  assert.match(p.run('check').out, /not sorted yet: "- full physics please"/)
  p.items(bug, { ...big, quote: 'add physics' })
  assert.match(p.run('check').out, /physics: the quote isn't in the notes/)
  p.items(bug, big)
  assert.equal(p.run('check').code, 0)
})
test('A bug has to fail first, and a round ends only on a healthy, committed version', (t) => {
  const p = playtest(t)
  p.start(notes)
  p.items(bug, big)
  assert.equal(p.run('pick', 'Sam', 'grab').code, 0)
  assert.equal(p.run('prove', 'grab').code, 2)
  assert.equal(p.run('red', 'grab', 'menu').code, 0)
  assert.equal(p.run('prove', 'grab').code, 1)
  p.write('game.txt', 'fixed')
  assert.equal(p.run('prove', 'grab').code, 0)
  assert.equal(p.run('finish').code, 1)
  assert.equal(p.run('health').code, 2)
  p.commit()
  assert.equal(p.run('health').code, 0)
  assert.equal(p.run('finish').code, 0)
  const list = p.read('playtest/round-1.md')
  assert.match(list, /\| Can you grab after the menu\? \| grab \|/)
  assert.match(list, /never been read on a headset/)
})
test('A wish that comes back needs an answer, and a confirmed fix reopens when it is reported again', (t) => {
  const p = playtest(t)
  const finish = () => { p.commit(); p.run('health'); return p.run('finish') }
  p.start(notes)
  p.items(bug, big)
  p.run('pick', 'Sam', 'grab')
  p.run('red', 'grab', 'menu')
  p.write('game.txt', 'fixed')
  p.run('prove', 'grab')
  assert.equal(finish().code, 0)
  assert.equal(p.run('answer', 'grab', 'yes').code, 0)
  assert.doesNotMatch(p.run('next').out, /grab/)
  assert.equal(p.start('grabbing fails again\nphysics!').code, 0)
  p.items(bug, big, { id: 'grab-2', round: 2, kind: 'bug', quote: 'grabbing fails again', same: 'grab' }, { id: 'physics-2', round: 2, kind: 'rework', quote: 'physics!', same: 'physics' })
  assert.match(p.run('check').out, /grab .*came up in 2 rounds/)
  const asked = p.run('pick', 'Sam', 'grab')
  assert.equal(asked.code, 3)
  assert.match(asked.out, /physics: Things fall \(2 rounds\)/)
  p.run('no', 'Sam', 'physics', 'Nothing may get lost')
  assert.equal(p.run('pick', 'Sam', 'grab').code, 0)
})
test('Too many unconfirmed changes stop the next round, and missing tests are named', (t) => {
  const p = playtest(t, { openChecks: 0 })
  p.write('scripts/smoke-old.mjs', '')
  p.start(notes)
  p.items({ ...bug, kind: 'feel' }, big)
  p.write('shot.png', 'x')
  p.write('game.txt', 'fixed')
  p.run('pick', 'Sam', 'grab')
  p.run('prove', 'grab', 'shot.png')
  p.commit()
  p.run('health')
  assert.equal(p.run('finish').code, 0)
  assert.equal(p.start('more').code, 3)
  p.run('answer', 'grab', 'no', 'still odd')
  assert.equal(p.start('more').code, 0)
  rmSync(join(p.cwd, 'scripts/smoke-old.mjs'))
  p.commit()
  assert.match(p.run('health').out, /No longer checked since the last round: smoke:old/)
})
test('Only the slowest headset settles the frame rate, and health shows when the scene gets heavier', (t) => {
  const p = playtest(t, { fps: { target: 72, headset: 'Quest 2', everyRounds: 2 } })
  const weigh = (calls) => p.write('scripts/smoke-busy.mjs', `console.log('ok    weight: ${calls} draw calls, 44119 triangles')`)
  const round = (n) => {
    p.write('shot.png', 'x')
    p.write('game.txt', 'fixed ' + n)
    p.run('pick', 'Sam', 'grab')
    p.run('prove', 'grab', 'shot.png')
    p.commit()
    const health = p.run('health').out
    assert.equal(p.run('finish').code, 0)
    return health
  }
  p.start(notes)
  p.items({ ...bug, kind: 'feel' }, big)
  assert.match(p.run('fps', '72', 'busiest moment, Quest 3').out, /never been read on a Quest 2\. 72 fps elsewhere/)
  assert.match(round(1), /No smoke weighs the scene/)
  assert.match(p.read('playtest/round-1.md'), /busiest moment, on a Quest 2\? Target 72/)
  assert.match(p.run('fps', '61', 'busiest moment, Quest 2').out, /61 fps in round 1/)
  assert.match(p.run('fps', '72', 'busiest moment, Quest 3').out, /61 fps in round 1/, 'a faster headset does not hide it')
  assert.match(p.run('fps', '72', 'busiest moment, Quest 2').out, /72 fps, target 72/)
  p.run('answer', 'grab', 'no')
  p.run('no', 'Sam', 'physics', 'not now')
  weigh(136)
  p.start('still bad')
  p.items({ ...bug, kind: 'feel' }, big, { id: 'grab-2', round: 2, kind: 'feel', quote: 'still bad', same: 'grab' })
  assert.match(round(2), /Heaviest moment: 136 draw calls and 44119 triangles\n/)
  assert.match(p.read('playtest/round-2.md'), /Heaviest moment: 136 draw calls/)
  weigh(190)
  p.commit()
  assert.match(p.run('health').out, /190 draw calls and 44119 triangles\. Last round: 136 draw calls/)
})
test('Store requirements need real proof, and expire when the game changes', (t) => {
  const p = project(t, 'store-release/check-quest-requirements/scripts/requirements.mjs')
  assert.equal(p.run('init', 'wheels').code, 2)
  assert.equal(p.run('init', 'online').code, 0)
  assert.doesNotMatch(p.run('next').out, /Ads\.1-7|Input\.8/)
  assert.match(p.run('pass', 'Functional.1', 'it ran fine on my computer').out, /counts only on the installed app/)
  assert.equal(p.run('pass', 'Functional.1', 'Quest 3, build 7: played for 20 minutes').code, 0)
  assert.equal(p.run('pass', 'Functional.5', 'Quest 3: leaned in every direction').code, 0)
  p.commit()
  assert.doesNotMatch(p.run('next').out, /Functional\.1:/)
  p.write('game.txt', 'changed')
  p.commit()
  const again = p.run('next').out
  assert.match(again, /Functional\.1 \(check again, the game changed\)/)
  assert.doesNotMatch(again, /Functional\.5/)
  assert.equal(p.run('report').code, 1)
})
test('The store scan reads a small project', (t) => {
  const p = project(t, 'store-release/check-quest-requirements/scripts/requirements.mjs')
  p.write('iwsdk.config.json', JSON.stringify({ world: { xr: { features: { handTracking: false } } } }))
  p.write('src/game.ts', "// see https://ignored.com\nfetch('https://scores.test.io/top'); localStorage.setItem('a', '1');")
  const { out } = p.run('scan')
  assert.match(out, /Functional\.2 +Nothing in src reacts/)
  assert.match(out, /scores\.test\.io/)
  assert.match(out, /Performance\.1 +Nothing in src asks for a frame rate/)
  assert.doesNotMatch(out, /ignored\.com/)
  assert.match(out, /Hand tracking is off/)
})
test('Walking follows the real speed, and the same name keeps its look', async () => {
  const { WalkBlend } = await import('../../skills/xr-art/make-xr-characters/assets/walk.mjs')
  const { pick } = await import('../../skills/xr-art/make-xr-characters/assets/recolor.mjs')
  const after = (speed, forward) => {
    const walk = new WalkBlend({ clipSeconds: 1, stride: 0.45, height: 0.8 })
    for (let i = 0; i < 144; i++) walk.update(speed / 72, 1 / 72, forward)
    return walk
  }
  assert(after(0).weight < 0.01)
  assert(after(0.45).weight > 0.98 && Math.abs(after(0.45).rate - 1) < 0.02)
  assert(after(0.45, -1).rate < 0)
  assert(after(8).weight < 0.01, 'thrown, not walking')
  const colors = ['a', 'b', 'c', 'd']
  assert.equal(pick('Elowen', colors), pick('Elowen', colors))
  assert(new Set(['Ann', 'Bo', 'Cy', 'Di', 'Ed', 'Flo'].map((n) => pick(n, colors))).size > 1)
})
