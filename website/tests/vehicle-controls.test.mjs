import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Group } from 'three'
import { vehicleControls } from '../../skills/gameplay/interact-xr-vehicles/assets/vehicle-controls.mjs'

const spec = {
  door: { node: 'Door', kind: 'hinge', axis: 'y', travel: -1 },
  window: { node: 'Window', kind: 'slide', axis: 'y', travel: -0.4, optional: true },
  lamp: { node: 'Lamp', kind: 'lamp' },
}
function car(detail = true) {
  const root = new Group(), door = new Group(), glass = new Group(), lamp = new Group()
  door.name = 'Door'
  door.rotateX(0.2)
  glass.name = 'Window'
  glass.position.y = 1
  lamp.name = 'Lamp'
  root.add(door, lamp)
  if (detail) door.add(glass)
  return { root, door, glass, lamp }
}

test('Local motion preserves rest pose and survives rebinding and optional LOD parts', () => {
  const a = car(), b = car(false), c = vehicleControls(spec)
  const rest = a.door.quaternion.clone()
  const half = a.door.clone().rotateY(-0.5).quaternion
  c.bind(a.root)
  assert.equal(a.lamp.visible, false)
  c.set('door', 0.5)
  c.set('window', 2)
  c.set('lamp', 1)
  c.bind(a.root)
  assert(a.door.quaternion.equals(half))
  assert.equal(a.glass.position.y, 0.6)
  c.bind(b.root)
  assert(a.door.quaternion.equals(rest))
  assert.equal(a.glass.position.y, 1)
  assert(b.door.quaternion.equals(half))
  assert.equal(b.lamp.visible, true)
  c.bind(a.root)
  assert.equal(a.glass.position.y, 0.6)
  c.reset()
  assert(a.door.quaternion.equals(rest))
  assert.equal(a.lamp.visible, false)
  c.unbind()
  assert.equal(a.lamp.visible, true)
})
test('Invalid swaps preserve the current car and input stays isolated', () => {
  const a = car(), b = car(), c = vehicleControls(spec), other = vehicleControls(spec)
  c.bind(a.root)
  other.bind(b.root)
  c.set('door', 1)
  assert.throws(() => c.bind(new Group()), /Missing/)
  const bad = car()
  bad.root.add(bad.door.clone())
  assert.throws(() => c.bind(bad.root), /Ambiguous/)
  assert.throws(() => c.set('door', NaN), /Invalid/)
  assert.throws(() => c.set('unknown', 1), /Invalid/)
  assert.throws(() => vehicleControls({ x: { ...spec.door, axis: 'bad' } }), /Invalid/)
  c.set('lamp', 1)
  assert(a.lamp.visible && !b.lamp.visible)
  assert(!a.door.quaternion.equals(b.door.quaternion))
  c.set('door', -1)
  assert(a.door.quaternion.equals(b.door.quaternion))
})
