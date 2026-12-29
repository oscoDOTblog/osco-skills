import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { Vector3 } from 'three'
import { studies } from '../catalog.mjs'
import { applyParts, neutral } from '../src/mechanics.mjs'

const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
const { models } = studies().find((s) => s.id === 'evo-x')
const heron = (id) => models.find((m) => m.id === 'heron-' + id)
async function open(id) {
  const bytes = readFileSync('website/public/studies/evo-x/heron-' + id + '.glb')
  const { scene } = await loader.parseAsync(Uint8Array.from(bytes).buffer, '')
  scene.updateMatrixWorld(true)
  return scene
}
const at = (scene, name) => scene.getObjectByName(name).getWorldPosition(new Vector3())
const sockets = ['SOCKET_driver', 'SOCKET_chase', 'SOCKET_shift', 'SOCKET_grip_L', 'SOCKET_grip_R']
const controls = ['SteeringWheel', 'Shifter', 'Throttle', 'Brake', 'Clutch', 'Speed', 'Tach']
const levels = ['v4', ...['v5', 'v6'].flatMap((v) => ['near', 'mid', 'far'].map((l) => v + '-' + l))]
const doors = { left: ['FL', -58], right: ['FR', 58], rearLeft: ['RL', -58], rearRight: ['RR', 58] }

test('Night Heron keeps every seat, grip and control in place from V3 to V6', async () => {
  const first = await open('v3')
  assert(at(first, 'SOCKET_driver').x < 0, 'driver sits on the right')
  for (const id of levels) {
    const scene = await open(id)
    for (const name of [...sockets, ...controls.map((c) => 'NODE_' + c)])
      assert(at(scene, name).distanceTo(at(first, name)) < 1e-4, id + ' ' + name)
  }
})

test('Night Heron opens four doors one by one, holds its wheels on the ground and closes again', async () => {
  for (const id of levels) {
    const scene = await open(id)
    const part = (n) => scene.getObjectByName('NODE_' + n)
    const hubs = ['Steer_FL', 'Steer_FR', 'Hub_RL', 'Hub_RR']
    const before = hubs.map((n) => at(scene, 'NODE_' + n).y)
    for (const [key, [node, deg]] of Object.entries(doors)) {
      applyParts(scene, { ...neutral(), [key]: 1 })
      for (const [other, [name]] of Object.entries(doors)) {
        const turn = other === key ? (deg * Math.PI) / 180 : 0
        assert(Math.abs(part('Door_' + name).rotation.y - turn) < 1e-6, id + ' ' + key + ' ' + node + ' ' + name)
      }
    }
    applyParts(scene, { ...neutral(), hood: 1, trunk: 1, lift: 1, lamps: 1 })
    assert(part('Hood').rotation.x < -0.9 && part('Trunk').rotation.x > 1.1 && part('Beams').visible, id)
    scene.updateMatrixWorld(true)
    assert(scene.position.y > 0.03, id)
    hubs.forEach((n, i) => assert(Math.abs(at(scene, 'NODE_' + n).y - before[i]) < 1e-6, id + ' ' + n))
    applyParts(scene, neutral())
    assert.equal(part('Beams').visible, false)
    for (const [name] of Object.values(doors)) assert(Math.abs(part('Door_' + name).rotation.y) < 1e-6, id)
  }
})

test('Night Heron V5 and V6 cost less than V4 and get cheaper with distance', () => {
  for (const v of ['v5', 'v6']) {
    const line = [heron('v4'), ...['near', 'mid', 'far'].map((l) => heron(v + '-' + l))]
    for (let i = 1; i < line.length; i++) {
      assert(line[i].triangles < line[i - 1].triangles && line[i].bytes < line[i - 1].bytes, line[i].id)
      assert(line[i].audit.calls < line[i - 1].audit.calls, line[i].id)
      assert(line[i].audit.textureBytes < line[i - 1].audit.textureBytes, line[i].id)
    }
  }
})
