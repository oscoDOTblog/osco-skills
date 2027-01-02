import { test } from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const script = fileURLToPath(new URL('../../skills/ai-workflows/make-xr-objects/scripts/objects.mjs', import.meta.url))
const lid = { name: 'Lid', pivot: [0, 0.2, -0.1], moves: 'Opens backwards' }
const chest = { id: 'chest', name: 'Chest', why: 'Holds coins', design: 'A fat chest', make: 'astra', because: 'The lid opens', role: 'prop', size: [0.3, 0.2, 0.2], parts: [lid] }
const apple = { id: 'apple', name: 'Apple', why: 'Gets eaten', design: 'A round apple', make: 'meshy', because: 'Organic', role: 'prop', size: [0.1, 0.1, 0.1] }
const stone = { ...chest, id: 'stone', name: 'Stone', parts: [] }

function project(t, objects, limits = {}) {
  const cwd = mkdtempSync(join(tmpdir(), 'objects-'))
  t.after(() => rmSync(cwd, { recursive: true, force: true }))
  const run = (...args) => {
    const r = spawnSync(process.execPath, [script, ...args], { cwd, encoding: 'utf8' })
    return { code: r.status, out: r.stdout + r.stderr }
  }
  assert.equal(run('init').code, 0)
  const write = (list) => writeFileSync(join(cwd, 'art/objects.json'), JSON.stringify({ game: 'T', look: 'Toy', palette: { red: '#D8402F' }, avoid: 'text', limits: { versions: 3, credits: 0, ...limits }, objects: list }))
  write(objects)
  writeFileSync(join(cwd, 'shot.png'), 'picture')
  return { cwd, run, write, glb: (nodes, options) => { writeFileSync(join(cwd, 'm.glb'), glb(nodes, options)); return 'm.glb' } }
}
/** A GLB of boxes. Each node is { name, at, box: [min, max], children }. */
function glb(nodes, { color = [0.686, 0.051, 0.028, 1] } = {}) {
  const g = { asset: { version: '2.0' }, scene: 0, scenes: [{ nodes: [] }], nodes: [], meshes: [], accessors: [], bufferViews: [], materials: [{ pbrMetallicRoughness: { baseColorFactor: color } }] }
  const parts = []
  const add = (n) => {
    const node = { name: n.name, ...(n.at ? { translation: n.at } : {}) }
    const index = g.nodes.push(node) - 1
    if (n.box) {
      const [a, b] = n.box
      const corners = new Float32Array([a, [b[0], a[1], a[2]], b].flat())
      g.bufferViews.push({ buffer: 0, byteOffset: parts.length * 36, byteLength: 36 })
      parts.push(Buffer.from(corners.buffer))
      g.accessors.push({ bufferView: g.bufferViews.length - 1, componentType: 5126, count: 3, type: 'VEC3' })
      node.mesh = g.meshes.push({ primitives: [{ attributes: { POSITION: g.accessors.length - 1 }, material: 0 }] }) - 1
    }
    if (n.children) node.children = n.children.map(add)
    return index
  }
  g.scenes[0].nodes = nodes.map(add)
  const bin = Buffer.concat(parts)
  g.buffers = [{ byteLength: bin.length }]
  let text = JSON.stringify(g)
  text += ' '.repeat((4 - (text.length % 4)) % 4)
  const head = Buffer.alloc(20), mid = Buffer.alloc(8)
  head.write('glTF', 'latin1'); head.writeUInt32LE(2, 4); head.writeUInt32LE(28 + text.length + bin.length, 8); head.writeUInt32LE(text.length, 12); head.write('JSON', 16, 'latin1')
  mid.writeUInt32LE(bin.length, 0); mid.write('BIN\0', 4, 'latin1')
  return Buffer.concat([head, Buffer.from(text), mid, bin])
}
const body = { name: 'chest', children: [{ name: 'chest_mesh', box: [[-0.15, 0, -0.1], [0.15, 0.2, 0.1]] }] }
const top = { name: 'Lid', at: [0, 0.2, -0.1], children: [{ name: 'Lid_mesh', box: [[-0.1, -0.02, 0], [0.1, 0, 0.1]] }] }
const block = (min, max, name = 'stone') => [{ name, box: [min, max] }]

test('A list with gaps is refused, and so is a moving part for Meshy', (t) => {
  const p = project(t, [{ ...chest, size: [0, 0, 0], why: '' }, { ...apple, parts: [lid] }, { ...chest, id: 'x', parts: [{ ...lid, name: 'The.Lid' }] }])
  const r = p.run('check')
  assert.equal(r.code, 1)
  for (const text of [/chest: "why" is empty/, /chest: "size" needs/, /apple: has moving parts/, /"The.Lid" may only use/]) assert.match(r.out, text)
})
test('Nothing can be ordered before the user said yes, or after the design changed', (t) => {
  const p = project(t, [chest])
  assert.equal(p.run('brief', 'chest').code, 2)
  assert.equal(p.run('approve', 'Sam', 'chest').code, 0)
  const order = p.run('brief', 'chest')
  assert.equal(order.code, 0)
  assert.match(order.out, /30 x 20 x 20 cm/)
  assert.match(order.out, /\| `Lid` \| 0, 0.2, -0.1 \|/)
  p.write([{ ...chest, design: 'A thin chest' }])
  assert.match(p.run('brief', 'chest').out, /changed since the yes/)
})
test('With several pictures the user has to pick one', (t) => {
  const p = project(t, [chest])
  mkdirSync(join(p.cwd, 'art/chest/pictures'), { recursive: true })
  for (const f of ['a.png', 'b.png']) writeFileSync(join(p.cwd, 'art/chest/pictures', f), 'x')
  assert.equal(p.run('sheet').code, 0)
  assert.match(readFileSync(join(p.cwd, 'art/sheet.html'), 'utf8'), /data:image\/png;base64/)
  assert.match(p.run('approve', 'Sam', 'all').out, /Say which one/)
  assert.equal(p.run('approve', 'Sam', 'chest=b').code, 0)
  assert.match(p.run('brief', 'chest').out, /pictures\/b\.png/)
})
test('A model that matches its order is kept as a version', (t) => {
  const p = project(t, [chest])
  p.run('approve', 'Sam', 'all')
  const r = p.run('fit', 'chest', p.glb([body, top]))
  assert.equal(r.code, 0, r.out)
  assert.ok(existsSync(join(p.cwd, 'art/chest/v1.glb')))
})
test('Faults that once reached a game are named', (t) => {
  const p = project(t, [chest, stone])
  p.run('approve', 'Sam', 'all')
  const cases = [
    ['chest', [body, { ...top, name: 'chest:Lid' }], /loses a character when three.js loads it/],
    ['chest', [body, { ...top, at: [0, 0.1, 0] }], /Lid turns around/],
    ['chest', [body, top, { name: 'geometry_0', box: [[-0.1, 0, 0], [0.1, 0.1, 0.1]] }], /"geometry_0" .* is in no ordered part/],
    ['chest', [{ name: 'Lid', at: [0, 0.2, -0.1], box: [[-0.15, -0.2, 0], [0.15, 0, 0.2]] }], /nothing is left that stands still/],
    ['stone', block([-0.15, 0.03, -0.1], [0.15, 0.23, 0.1]), /underside is at 3 cm/],
    ['stone', block([-15, 0, -10], [15, 20, 10]), /Scale it by 0.01/],
    ['stone', block([-0.1, 0, -0.1], [0.1, 0.3, 0.1]), /looks turned/],
    ['stone', block([-0.15, 0, -0.1], [0.15, 0.05, 0.1]), /proportions differ/],
  ]
  for (const [id, nodes, expected] of cases) {
    const r = p.run('fit', id, p.glb(nodes))
    assert.equal(r.code, 1, r.out)
    assert.match(r.out, expected)
  }
  assert.match(p.run('fit', 'stone', p.glb(block([-0.15, 0, -0.1], [0.15, 0.2, 0.1]), { color: [0.85, 0.25, 0.18, 1] })).out, /is not in the palette/)
})
test('One object goes first, and the rest wait until the user accepted it in the game', (t) => {
  const p = project(t, [chest, stone])
  p.run('approve', 'Sam', 'all')
  assert.match(p.run('brief', 'stone').out, /Finish chest first/)
  p.run('fit', 'chest', p.glb([body, top]))
  assert.equal(p.run('accept', 'Sam', 'chest').code, 2)
  assert.equal(p.run('placed', 'chest', 'missing.png').code, 2)
  assert.equal(p.run('placed', 'chest', 'shot.png').code, 0)
  assert.equal(p.run('accept', 'Sam', 'chest').code, 0)
  assert.equal(p.run('brief', 'stone').code, 0)
  p.run('cut', 'stone', 'Not needed')
  assert.match(p.run('next').out, /ALL OBJECTS DONE/)
})
test('A revision lists only the notes, and the third unhappy version stops the work', (t) => {
  const p = project(t, [chest])
  p.run('approve', 'Sam', 'all')
  for (const version of [1, 2, 3]) {
    assert.equal(p.run('fit', 'chest', p.glb([body, top])).code, 0)
    p.run('note', 'chest', `Note ${version}`)
    const r = p.run('brief', 'chest')
    assert.equal(r.code, version < 3 ? 0 : 3)
    if (version === 2) { assert.match(r.out, /- Note 2/); assert.doesNotMatch(r.out, /- Note 1/) }
  }
})
test('Meshy waits for a credit limit from the user', (t) => {
  const p = project(t, [apple])
  p.run('approve', 'Sam', 'all')
  assert.equal(p.run('brief', 'apple').code, 3)
  const paid = project(t, [apple], { credits: 30 })
  paid.run('approve', 'Sam', 'all')
  assert.match(paid.run('brief', 'apple').out, /0 of 30 used/)
  paid.run('spend', 'apple', '30')
  assert.equal(paid.run('brief', 'apple').code, 3)
})
