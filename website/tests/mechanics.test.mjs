import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { Vector3 } from 'three'
import { applyParts, limit, neutral } from '../src/mechanics.mjs'

const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
const hinges = {
  left: ['Door_L', 'y', -58],
  right: ['Door_R', 'y', 58],
  hood: ['Hood', 'x', -54],
  trunk: ['Trunk', 'x', 64],
  glove: ['Glovebox', 'x', -48],
  console: ['Armrest', 'x', -65],
}
const hubs = ['Steer_FL', 'Steer_FR', 'Hub_RL', 'Hub_RR']
const close = (a, b) => assert(Math.abs(a - b) < 1e-6, a + ' vs ' + b)

test('Doorway limit applies only to the left door and rejects invalid commands', () => {
  assert.equal(limit('left', -1, true), 0.42)
  assert.equal(limit('right', -1, true), 0)
  assert.equal(limit('left', 0.6, true), 0.6)
  assert.equal(limit('left', 2), 1)
  assert.throws(() => limit('left', NaN))
  assert.throws(() => limit('unknown', 0))
})

for (const version of [4, 5, 6])
  for (const level of ['near', 'mid', 'far'])
    test(
      'V' + version + ' ' + level + ' binds both finishes and holds wheel heights through travel',
      async () => {
        const bytes = (finish) =>
          readFileSync(
            'website/public/studies/challenger/v' + version + '-' + finish + '-' + level + '.glb',
          )
        const wrap = bytes('amiya')
        const { nodes } = JSON.parse(wrap.subarray(20, 20 + wrap.readUInt32LE(12)))
        const { scene } = await loader.parseAsync(Uint8Array.from(bytes('silver')).buffer, '')
        const part = (n) => scene.getObjectByName('NODE_' + n)
        for (const name of [
          ...Object.values(hinges).map(([n]) => n),
          'Beams',
          'Tails',
          ...hubs,
          ...hubs.map((n) => 'Travel_' + n.slice(-2)),
        ]) {
          assert.equal(nodes.filter((n) => n.name === 'NODE_' + name).length, 1, name)
          assert(part(name), name)
        }
        const height = (n) => part(n).getWorldPosition(new Vector3()).y
        const before = hubs.map(height)
        part('Steer_FL').rotation.y = 0.25
        for (const amount of [0, 0.5, 1, 0.25, 0]) {
          applyParts(scene, Object.fromEntries(Object.keys(neutral()).map((k) => [k, amount])))
          for (const [node, axis, deg] of Object.values(hinges))
            close(part(node).rotation[axis], ((deg * Math.PI) / 180) * amount)
          for (const n of ['Beams', 'Tails']) assert.equal(part(n).visible, amount >= 0.5)
          close(scene.position.y, 0.034 * amount)
          close(part('Steer_FL').rotation.y, 0.25)
          hubs.forEach((n, i) => close(height(n), before[i]))
        }
        applyParts(scene, { left: 1 })
        close(part('Door_R').rotation.y, 0)
        close(part('Door_L').rotation.y, (-58 * Math.PI) / 180)
        applyParts(scene, neutral())
        close(part('Door_L').rotation.y, 0)
      },
    )
