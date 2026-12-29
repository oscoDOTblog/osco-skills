import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { cockpitInput, seatOrigin } from '../src/cockpit-input.mjs'
const rim = (a) => [Math.cos(a) * 0.171, Math.sin(a) * 0.171, 0]
test('Grab at the rim, cross the angle boundary, swap hands, release and lose tracking', () => {
  const c = cockpitInput(),
    s = c.state
  assert(!c.acquire(0, [0, 0, 0]))
  assert(!c.acquire(0, [0.171, 0, 0.124]))
  assert(c.acquire(1, rim(Math.PI - 0.05)))
  c.move(new Map([[1, rim(-Math.PI + 0.05)]]))
  assert(Math.abs(s.turn + 0.1 / (1.5 * Math.PI)) < 1e-6)
  const previous = s.turn
  assert(c.acquire(2, rim(0)))
  c.move(
    new Map([
      [1, rim(-Math.PI + 0.25)],
      [2, rim(0.2)],
    ]),
  )
  assert(Math.abs(s.turn - previous + 0.2 / (1.5 * Math.PI)) < 1e-6)
  const before = s.turn
  c.release(1)
  c.move(new Map([[2, rim(0.2)]]))
  assert.equal(s.turn, before)
  for (let i = 1; i <= 24; i++) c.move(new Map([[2, rim(0.2 + i * 0.25)]]))
  assert.equal(s.turn, -1)
  c.move(new Map())
  assert(!c.holding(2))
  for (let i = 0; i < 20; i++) c.step(0.05)
  assert.equal(s.turn, 0)
  assert(c.acquire(2, rim(0)))
  c.reset()
  assert(!c.holding(2))
})
test('Pedals, neutral, shift limits, gauges and reset', () => {
  const c = cockpitInput(),
    s = c.state
  for (let i = 0; i < 40; i++) c.step(0.05, { throttle: 1 })
  assert(s.speed > 30 && s.rpm > 3000)
  c.step(0.05, { clutch: 1 })
  assert.equal(s.clutch, 1)
  assert(c.shift(-1))
  assert(!c.shift(-1))
  for (let i = 0; i < 45; i++) c.step(0.05, { throttle: 1, brake: 1 })
  assert.equal(s.speed, 0)
  assert(s.rpm > 7000)
  for (let i = 0; i < 8; i++) c.shift(1)
  assert.equal(s.gear, 6)
  c.reset()
  assert.deepEqual(s, cockpitInput().state)
})
test('Seat recenter maps eyes and forward to the tracked pose without pitch or roll', () => {
  const eye = { x: 0.363, y: 1.179, z: -0.165 },
    head = { x: 0.6, y: 1.5, z: -1 }
  for (const a of [0, 0.5, Math.PI, -2]) {
    const dir = { x: Math.sin(a), y: 0.2, z: Math.cos(a) },
      o = seatOrigin(eye, head, dir)
    const c = Math.cos(o.yaw),
      s = Math.sin(o.yaw)
    assert(Math.abs(s - dir.x) + Math.abs(c - dir.z) < 1e-6)
    assert(
      Math.abs(o.x + c * eye.x + s * eye.z - head.x) +
        Math.abs(o.z - s * eye.x + c * eye.z - head.z) <
        1e-6,
    )
    assert.equal(o.y + eye.y, head.y)
  }
})
for (const version of [3, 4, 5, 6])
  test(
    'V' + version + ' keeps cockpit sockets across all six GLBs, movable parts at Near and Mid',
    () => {
      for (const finish of ['amiya', 'silver'])
        for (const level of ['near', 'mid', 'far']) {
          const buf = readFileSync(
            'website/public/studies/challenger/v' + version + '-' + finish + '-' + level + '.glb',
          )
          const { nodes } = JSON.parse(buf.subarray(20, 20 + buf.readUInt32LE(12)))
          const required = [
            'SOCKET_driver',
            'SOCKET_chase',
            'SOCKET_grip_L',
            'SOCKET_grip_R',
            'SOCKET_shift',
            'NODE_SteeringWheel',
            'NODE_Shifter',
          ]
          if (level !== 'far')
            required.push('NODE_Throttle', 'NODE_Brake', 'NODE_Clutch', 'NODE_Speed', 'NODE_Tach')
          for (const name of required)
            assert.equal(nodes.filter((n) => n.name === name).length, 1, name)
        }
    },
  )
