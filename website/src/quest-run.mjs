// One distance per car, measured from the center of the viewer's eyes.
export const levels = ['Near', 'Mid', 'Far']
export function detail(m, previous = -1) {
  if (!Number.isFinite(m) || m < 0) throw new RangeError('Invalid distance')
  if (m < (previous === 0 ? 11 : previous < 0 ? 10 : 9)) return 0
  if (m < (previous === 2 ? 19.8 : previous < 0 ? 22 : 24.2)) return 1
  return 2
}
export function course(seconds, period = 30) {
  const offset = 12 * (1 - Math.cos((2 * Math.PI * seconds) / period))
  // The nose points along +Z. Retreating towards -Z rotates around -X.
  return { distance: 5 + offset, angle: -offset / 0.36 }
}
export function describe(intervals, hz) {
  if (!intervals.length) return null
  const sorted = intervals.slice().sort((a, b) => a - b)
  const p = (q) => sorted[Math.ceil(q * sorted.length) - 1]
  return {
    count: sorted.length,
    medianMs: p(0.5),
    p95Ms: p(0.95),
    p99Ms: p(0.99),
    maxMs: p(1),
    overOneAndHalfPeriods: hz > 0 ? sorted.filter((t) => t > 1500 / hz).length : null,
  }
}
export function createRun({ immersive, cars, finish, hz = null, device, source }) {
  if (![1, 4].includes(cars)) throw new RangeError('Unsupported car count')
  const warmup = immersive ? 10000 : 0,
    duration = immersive ? 120000 : 15000
  let elapsed = 0,
    previous = null,
    interruptions = 0
  const intervals = [],
    changes = [],
    loads = [],
    rates = []
  function pause() {
    if (previous !== null) interruptions++
    previous = null
  }
  function step(now, rate = hz) {
    if (previous !== null && now <= previous) return elapsed
    const delta = previous === null ? 0 : now - previous
    if (elapsed >= warmup && delta > 0) intervals.push(+delta.toFixed(4))
    previous = now
    elapsed += delta
    if (rate > 0 && rates.at(-1)?.hz !== rate) rates.push({ timeMs: elapsed, hz: rate })
    return elapsed
  }
  function snapshot() {
    const complete = elapsed >= duration + warmup
    return {
      schema: 1,
      revision: 6,
      source,
      finish,
      mode: immersive ? 'immersive-vr' : 'browser-preview',
      device: immersive ? device : 'Desktop or mobile preview',
      cars,
      refreshRates: rates,
      warmupMs: warmup,
      targetMs: duration,
      recordedMs: intervals.reduce((sum, x) => sum + x, 0),
      interruptions,
      complete,
      sustained: !!(immersive && complete && interruptions === 0 && intervals.length > 0),
      distanceBandsM: { outward: [11, 24.2], inward: [19.8, 9] },
      transitions: changes,
      sceneSamples: loads,
      frameIntervalsMs: intervals,
      summary: describe(intervals, rates.length === 1 ? rates[0].hz : null),
    }
  }
  return { step, pause, snapshot, warmup, duration, changes, loads }
}
