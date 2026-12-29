import { test } from 'node:test'
import assert from 'node:assert/strict'
import { studies } from '../catalog.mjs'
import { level, pickBoth, pickCar, pickDetail, pickPaint, shared } from '../src/choose.mjs'
// Finishes become separate models, as in studies.ts.
const load = (id) => {
  const study = studies().find((s) => s.id === id)
  return study.models.flatMap((m) => {
    const finishes = study.branches.find((b) => b.id === m.branch).finishes
    return finishes?.map((f) => ({ ...m, id: m.id + (f.kind === 'base' ? '-' + f.id : ''), kind: f.kind })) ?? m
  })
}
const evo = load('evo-x'),
  challenger = load('challenger')
const get = (models, ...ids) => ids.map((id) => models.find((m) => m.id === id) ?? assert.fail(id))
const ids = (cars) => cars?.map((m) => m.id)

test('Every square of the version map opens one car per paint and detail level', () => {
  for (const models of [evo, challenger])
    for (const m of models) {
      const found = models.filter(
        (o) => o.branch === m.branch && o.version === m.version && o.kind === m.kind && level(o) === level(m),
      )
      assert.deepEqual(ids(found), [m.id])
    }
})
test('A pick keeps paint and detail level, or takes the closest the car has', () => {
  const cars = get(evo, 'heron-v6-far-silver', 'v4-far')
  assert.deepEqual(ids(pickCar(evo, cars, 0, 'opus', 5)), ['heron-v5-far-silver', 'v4-far'])
  assert.deepEqual(ids(pickCar(evo, cars, 1, 'gemini', 6)), ['heron-v6-far-silver', 'gemini-v6-far'])
  assert.deepEqual(ids(pickCar(evo, cars, 1, 'astra', 2)), ['heron-v6-far-silver', 'v2'])
  // Gemini has no base version, but the next car is still a base.
  const mixed = get(evo, 'heron-v6-near-silver', 'gemini-v6-near')
  assert.equal(shared(evo, mixed).paint, 'base')
  assert.deepEqual(ids(pickCar(evo, mixed, 1, 'astra', 4)), ['heron-v6-near-silver', 'v4-near'])
})
test('Picking the car of the other side swaps the two', () => {
  const cars = get(evo, 'v4-near', 'heron-v4-silver')
  assert.deepEqual(ids(pickCar(evo, cars, 0, 'opus', 4)), ['heron-v4-silver', 'v4-near'])
})
test('Paint and detail change both cars', () => {
  const cars = get(challenger, 'v6-amiya-near', 'v5-amiya-near')
  assert.deepEqual(ids(pickPaint(challenger, cars, 'base')), ['v6-silver-near', 'v5-silver-near'])
  assert.deepEqual(ids(pickDetail(challenger, cars, 'Far')), ['v6-amiya-far', 'v5-amiya-far'])
  assert.deepEqual(ids(pickDetail(evo, get(evo, 'v4-near', 'v3'), 'Mid')), ['v4-mid', 'v3'])
})
test('Base vs livery shows one car both ways and follows the map', () => {
  const cars = pickBoth(evo, get(evo, 'gemini-v6-near', 'heron-v6-near'))
  assert.deepEqual(ids(cars), ['heron-v6-near-silver', 'heron-v6-near'])
  assert.equal(shared(evo, cars).paint, 'both')
  assert.deepEqual(ids(pickCar(evo, cars, 0, 'astra', 3)), ['v3', 'miyabi-v3'])
  assert.equal(pickCar(evo, cars, 0, 'gemini', 6), undefined)
  assert.equal(pickBoth(evo, get(evo, 'gemini-v6-near')), undefined)
})
