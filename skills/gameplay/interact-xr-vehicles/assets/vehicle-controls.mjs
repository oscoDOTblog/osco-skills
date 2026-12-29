// One controller per car. Feed normalized input from hands, buttons or a replay.
// Nodes use local coordinates. Positive angles follow the right-hand rule.
const axis = { x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] }
export function vehicleControls(spec) {
  const parts = new Map()
  const names = new Set()
  for (const [key, { node, kind, axis: local, travel, optional = false }] of Object.entries(spec)) {
    if (!node || names.has(node)) throw Error('Missing or repeated control node for ' + key)
    if (!['hinge', 'slide', 'lamp'].includes(kind)) throw Error('Invalid kind for ' + key)
    if (kind !== 'lamp' && (!Object.hasOwn(axis, local) || !Number.isFinite(travel) || !travel))
      throw Error('Invalid axis or travel for ' + key)
    names.add(node)
    parts.set(key, { node, kind, local, travel, optional, value: 0 })
  }
  let bindings = []
  function restore() {
    for (const { part, object, rest } of bindings) {
      if (part.kind === 'lamp') object.visible = rest
      else if (part.kind === 'slide') object.position[part.local] = rest
      else object.quaternion.copy(rest)
    }
  }
  function apply() {
    for (const { part, object, rest, direction } of bindings) {
      const { kind, value, local, travel } = part
      if (kind === 'lamp') object.visible = value >= 0.5
      else if (kind === 'slide') object.position[local] = rest + travel * value
      else {
        object.quaternion.copy(rest)
        object.rotateOnAxis(direction, travel * value)
      }
    }
  }
  function bind(root) {
    const found = new Map()
    root.traverse((o) => {
      if (!names.has(o.name)) return
      if (found.has(o.name)) throw Error('Ambiguous control node ' + o.name)
      found.set(o.name, o)
    })
    // Validate before detaching the old LOD. Rebinding the same root must not drift.
    for (const { node, optional } of parts.values())
      if (!optional && !found.has(node)) throw Error('Missing control node ' + node)
    restore()
    bindings = []
    for (const part of parts.values()) {
      const object = found.get(part.node)
      if (!object) continue
      const rest = part.kind === 'lamp' ? object.visible
        : part.kind === 'slide' ? object.position[part.local] : object.quaternion.clone()
      const direction = part.kind === 'hinge' ? object.position.clone().set(...axis[part.local]) : null
      bindings.push({ part, object, rest, direction })
    }
    apply()
  }
  function set(key, value) {
    const part = parts.get(key)
    if (!part || !Number.isFinite(value)) throw Error('Invalid control input for ' + key)
    part.value = Math.max(0, Math.min(1, value))
    apply()
  }
  function reset() {
    for (const part of parts.values()) part.value = 0
    apply()
  }
  function unbind() {
    restore()
    bindings = []
  }
  return { bind, set, reset, unbind }
}
