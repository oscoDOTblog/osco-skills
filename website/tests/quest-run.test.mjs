import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createRun, detail, course, describe } from '../src/quest-run.mjs'

test('detail uses separate approach and retreat thresholds', () => {
  assert.deepEqual([9, 10, 22].map(m => detail(m)), [0, 1, 2])
  let last = 0
  const path = [10.9, 11, 24.1, 24.2, 19.8, 19.7, 9, 8.9]
  assert.deepEqual(path.map(m => (last = detail(m, last))), [0, 1, 1, 2, 2, 1, 1, 0])
  assert.equal(detail(5, 2), 0)
  assert.throws(() => detail(NaN))
})

test('wheels follow displacement and return to the starting angle', () => {
  for (const period of [10, 15, 30]) {
    assert.equal(course(period / 2, period).distance, 29)
    assert.equal(course(period / 2, period).angle, -24 / 0.36)
    assert.deepEqual(course(period, period), course(0, period))
  }
})

test('nearest rank statistics preserve the input and require a stable refresh rate for misses', () => {
  const intervals = Array.from({ length: 100 }, (_, i) => 100 - i)
  assert.deepEqual(describe(intervals, 75), {
    count: 100, medianMs: 50, p95Ms: 95, p99Ms: 99, maxMs: 100, overOneAndHalfPeriods: 80,
  })
  assert.equal(intervals[0], 100)
  assert.equal(describe([], 72), null)
  const run = createRun({ immersive: true, cars: 4 })
  run.step(0, 72)
  run.step(10000, 72)
  run.step(10012, 90)
  const report = run.snapshot()
  assert.equal(report.refreshRates.length, 2)
  assert.equal(report.summary.overOneAndHalfPeriods, null)
  assert.deepEqual(report.frameIntervalsMs, [12])
  assert.equal(report.sustained, false)
})

test('a complete browser preview cannot validate a headset', () => {
  const run = createRun({ immersive: false, cars: 1 })
  run.step(0)
  run.step(15000)
  const report = run.snapshot()
  assert.equal(report.mode, 'browser-preview')
  assert.equal(report.complete, true)
  assert.equal(report.sustained, false)
  assert.throws(() => createRun({ immersive: true, cars: 2 }))
})

test('the warm-up and pauses are excluded and interrupted sessions need a repeat', () => {
  for (const paused of [false, true]) {
    const run = createRun({ immersive: true, cars: 4, hz: 100 })
    for (let t = 0; t <= 60000; t += 10) run.step(t)
    if (paused) {
      run.pause()
      run.pause()
      run.step(65000)
    }
    for (let t = 60010; t <= 130000; t += 10) run.step(t + (paused ? 5000 : 0))
    const report = run.snapshot()
    assert.equal(report.complete, true)
    assert.equal(report.recordedMs, 120000)
    assert.equal(report.summary.maxMs, 10)
    assert.equal(report.sustained, !paused)
    assert.equal(report.interruptions, Number(paused))
  }
})
