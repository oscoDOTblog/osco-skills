// Position samples are in metres in the fixed steering column's local frame.
// A wheel point is [right, up, depth]. Releasing one hand never re-bases the other.
const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x))
const lock = 1.5 * Math.PI
export function cockpitInput() {
  const hands = new Map()
  const state = {}
  function release(id) {
    hands.delete(id)
  }
  function reset() {
    hands.clear()
    Object.assign(state, {
      turn: 0,
      speed: 0,
      rpm: 850,
      gear: 1,
      lever: 0,
      throttle: 0,
      brake: 0,
      clutch: 0,
    })
  }
  reset()
  function acquire(id, [x, y, d]) {
    if (hands.has(id) || Math.abs(d) > 0.075 || Math.abs(Math.hypot(x, y) - 0.171) > 0.055)
      return false
    hands.set(id, Math.atan2(y, x))
    return true
  }
  function move(samples) {
    let sum = 0,
      count = 0
    for (const [id, last] of hands) {
      const point = samples.get(id)
      if (!point) {
        release(id)
        continue
      }
      const [x, y, d] = point,
        r = Math.hypot(x, y)
      if (Math.abs(d) > 0.135 || Math.abs(r - 0.171) > 0.12) {
        release(id)
        continue
      }
      const angle = Math.atan2(y, x),
        delta = angle - last
      hands.set(id, angle)
      sum += Math.atan2(Math.sin(delta), Math.cos(delta))
      count++
    }
    if (count) state.turn = clamp(state.turn - sum / count / lock, -1, 1)
  }
  function shift(by) {
    const next = clamp(state.gear + Math.sign(by), 0, 6)
    if (next === state.gear) return false
    state.gear = next
    state.lever = Math.sign(by)
    return true
  }
  // Bench response for instruments only. No chassis movement or road simulation.
  function step(seconds, input = {}) {
    const dt = clamp(seconds, 0, 0.05)
    if (!hands.size)
      state.turn = clamp(
        state.turn + clamp((input.steer || 0) - state.turn, -dt * 1.6, dt * 1.6),
        -1,
        1,
      )
    for (const p of ['throttle', 'brake', 'clutch']) state[p] = clamp(input[p] || 0, 0, 1)
    state.lever *= Math.exp(-10 * dt)
    const drive = state.gear ? 1 - state.clutch : 0
    const ratio = [0, 95, 62, 45, 36, 30, 26][state.gear]
    const pull =
      ((state.throttle * drive * 29) / (1 + 0.25 * state.gear)) *
      clamp((7900 - state.speed * ratio) / 1000, 0, 1)
    state.speed = clamp(
      state.speed + dt * (pull - 52 * state.brake - 2 - state.speed * 0.02),
      0,
      240,
    )
    const rpm =
      850 + drive * Math.max(0, state.speed * ratio - 850) + (1 - drive) * state.throttle * 7000
    state.rpm += (clamp(rpm, 850, 8000) - state.rpm) * (1 - Math.exp(-8 * dt))
  }
  return { state, reset, shift, step, acquire, release, move, holding: (id) => hands.has(id) }
}

// Align the first tracked pose to the driver's eyes. Use yaw only, even if the head is tilted.
export function seatOrigin(eye, head, forward) {
  const yaw = Math.atan2(-forward.x, -forward.z) - Math.PI
  const c = Math.cos(yaw),
    s = Math.sin(yaw)
  return {
    yaw,
    x: head.x - c * eye.x - s * eye.z,
    y: head.y - eye.y,
    z: head.z + s * eye.x - c * eye.z,
  }
}
