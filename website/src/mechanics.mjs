import { vehicleControls } from '../../skills/gameplay/interact-xr-vehicles/assets/vehicle-controls.mjs'

// The rest pose is authored into every GLB. Positive input is always toward open.
const hinges = {
  left: ['Door_L', 'y', -58],
  right: ['Door_R', 'y', 58],
  hood: ['Hood', 'x', -54],
  trunk: ['Trunk', 'x', 64],
  glove: ['Glovebox', 'x', -48],
  console: ['Armrest', 'x', -65],
}
// Four-door cars use NODE_Door_FL to NODE_Door_RR. The front pair keeps the ids left and right.
const fourDoors = {
  left: ['Door_FL', 'y', -58],
  right: ['Door_FR', 'y', 58],
  rearLeft: ['Door_RL', 'y', -58],
  rearRight: ['Door_RR', 'y', 58],
}
const labels = {
  left: 'Left door',
  right: 'Right door',
  rearLeft: 'Rear left door',
  rearRight: 'Rear right door',
  hood: 'Hood',
  trunk: 'Trunk',
  glove: 'Glovebox',
  console: 'Armrest',
  lift: 'Suspension',
  lamps: 'Lights',
}
const travel = 0.034
const wheels = ['FL', 'FR', 'RL', 'RR']
function specFor(hinges) {
  const spec = {
    beams: { node: 'NODE_Beams', kind: 'lamp' },
    tails: { node: 'NODE_Tails', kind: 'lamp' },
  }
  for (const [id, [node, axis, deg]] of Object.entries(hinges))
    spec[id] = { node: 'NODE_' + node, kind: 'hinge', axis, travel: (deg * Math.PI) / 180 }
  for (const id of wheels)
    spec[id] = { node: 'NODE_Travel_' + id, kind: 'slide', axis: 'y', travel: -travel }
  return spec
}

export function neutral() {
  return Object.fromEntries(Object.keys(labels).map((k) => [k, 0]))
}
export function limit(key, amount, occupied = false) {
  if (!Object.hasOwn(labels, key) || !Number.isFinite(amount))
    throw Error('Invalid mechanical command')
  return Math.max(occupied && key === 'left' ? 0.42 : 0, Math.min(1, amount))
}
const bindings = new WeakMap()
export function applyParts(root, values, stationary = false) {
  const four = !!root.getObjectByName('NODE_Travel_FL') && !!root.getObjectByName('NODE_Door_FL')
  if (!four && !root.getObjectByName('NODE_Door_L')) return
  const moving = four ? { ...hinges, ...fourDoors } : hinges
  if (!bindings.has(root)) {
    const controls = vehicleControls(specFor(moving))
    controls.bind(root)
    bindings.set(root, { controls, last: {}, ground: root.position.y })
  }
  const { controls, last, ground } = bindings.get(root)
  function set(id, v) {
    if (v !== last[id]) {
      controls.set(id, v)
      last[id] = v
    }
  }
  for (const k in moving) set(k, limit(k, values[k] ?? 0))
  const light = limit('lamps', values.lamps ?? 0)
  set('beams', light)
  set('tails', light)
  // The seated camera and car stay fixed in the cockpit. In the gallery the tires stay grounded.
  if (!stationary) {
    const lift = limit('lift', values.lift ?? 0)
    for (const id of wheels) set(id, lift)
    root.position.y = ground + lift * travel
  }
}

// Shared between the gallery and the portable viewer. Time-based travel is interrupted
// on a new command, so a slider or reversal never jumps back to a previous stop.
export function mountPanel(host, changed, initial = {}, cabin = false, doors = 2) {
  const shadow = host.shadowRoot ?? host.attachShadow({ mode: 'open' })
  const values = { ...neutral(), ...initial }
  const keys = Object.keys(labels).filter(
    (k) =>
      (!cabin || ['glove', 'console', 'lamps'].includes(k)) && (doors === 4 || !k.startsWith('rear')),
  )
  const buttons = new Map(),
    runs = new Map()
  let active = cabin ? 'glove' : 'hood',
    frame = 0
  shadow.innerHTML = `<style>
 *{box-sizing:border-box} section{font:13px system-ui;color:#f3f1eb;background:#1b1b1e;border:1px solid #414144;border-radius:13px;padding:12px 14px;display:grid;gap:10px}
 nav,div,label{display:flex;align-items:center;gap:7px;flex-wrap:wrap}
 button{font:600 13px system-ui;color:inherit;cursor:pointer;border:1px solid #47474a;padding:8px 12px;background:#28282d;border-radius:7px}
 button:hover,button:focus-visible{border-color:#ffbd58}
 button[aria-pressed=true]{color:#18181b;background:#ffbd58;border-color:#ffbd58}
 label{cursor:pointer}input{accent-color:#ffbd58}input[type=range]{min-width:78px;flex:1}
 .track{flex:1 1 240px}output{width:48px;font-variant-numeric:tabular-nums;color:#ffbd58}
 strong{min-width:82px}small{color:#ccc;font-size:12px} [hidden]{display:none}
 @media(max-width:590px){button{padding:7px 9px;font-size:12px}section{padding:10px;gap:8px}nav{gap:5px}}
 </style>
 <section aria-label="Vehicle mechanical controls"><nav></nav><div><label class="track"><strong></strong><input type="range" min="0" max="100" value="0"><output></output></label>
 <label class="occupied"><input type="checkbox">Left doorway occupied</label><button class="reset">Reset parts</button></div><small role="status" hidden>Left door stopped at 42% to keep the doorway clear.</small></section>`
  const get = (s) => shadow.querySelector(s),
    slider = get('[type=range]'),
    occupied = get('[type=checkbox]')
  get('.occupied').hidden = cabin
  function render() {
    for (const [id, b] of buttons) b.setAttribute('aria-pressed', String(values[id] > 0.001))
    slider.value = Math.round(values[active] * 100)
    get('strong').textContent = labels[active]
    get('output').textContent =
      active === 'lift' ? Math.round(values.lift * travel * 1000) + ' mm' : slider.value + '%'
    get('small').hidden = !occupied.checked || values.left > 0.421
    changed({ ...values })
  }
  function tick(t) {
    frame = 0
    for (const [k, { start, end, time }] of runs) {
      const u = Math.min(1, Math.max(0, (t - time) / 550))
      values[k] = limit(k, start + (end - start) * u * u * (3 - 2 * u), occupied.checked)
      if (u >= 1) runs.delete(k)
    }
    render()
    if (runs.size) frame = requestAnimationFrame(tick)
  }
  function toggle(id) {
    if (!keys.includes(id)) return
    const end = (runs.get(id)?.end ?? values[id]) > 0.5 ? 0 : 1
    if (id === 'lamps') {
      values.lamps = end
      render()
      return
    }
    active = id
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
      values[id] = limit(id, end, occupied.checked)
      render()
      return
    }
    runs.set(id, { start: values[id], end, time: performance.now() })
    if (!frame) frame = requestAnimationFrame(tick)
  }
  for (const k of keys) {
    const b = document.createElement('button')
    b.type = 'button'
    b.textContent = labels[k]
    b.onclick = () => toggle(k)
    buttons.set(k, b)
    get('nav').append(b)
  }
  slider.oninput = () => {
    runs.delete(active)
    values[active] = limit(active, +slider.value / 100, occupied.checked)
    render()
  }
  occupied.onchange = () => {
    active = 'left'
    runs.delete('left')
    values.left = limit('left', values.left, occupied.checked)
    render()
  }
  function reset() {
    runs.clear()
    occupied.checked = false
    Object.assign(values, neutral())
    render()
  }
  get('.reset').onclick = reset
  render()
  return {
    reset,
    dispose() {
      cancelAnimationFrame(frame)
      shadow.replaceChildren()
    },
  }
}
