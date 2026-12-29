/** Near, Mid or Far. Empty for a model without detail levels. */
export const level = (m) => m.variant?.match(/(Near|Mid|Far)$/)?.[0] ?? ''
export const sameCar = (a, b) => a.branch === b.branch && a.version === b.version
/** The same car, version and detail level with the other kind of paint. */
export const twin = (models, model) =>
  models.find((m) => m.kind !== model.kind && sameCar(m, model) && level(m) === level(model))
/** One version of one AI model, as close to the wanted paint and detail level as it exists. */
export function car(models, branch, version, kind, detail) {
  const own = models.filter((m) => sameCar(m, { branch, version }))
  const painted = own.filter((m) => m.kind === kind)
  const set = painted.length ? painted : own
  return set.find((m) => level(m) === detail) ?? set[0]
}
const common = (values) => (new Set(values).size === 1 ? values[0] : '')
/**
 * What the shared buttons show for the cars on screen. A car that exists in one paint or one
 * detail level has no say in it. Empty means the two sides differ.
 */
export function shared(models, shown) {
  const [a, b] = shown
  const free = shown.filter((m) => twin(models, m)),
    detailed = shown.filter(level)
  const both = !!b && sameCar(a, b) && a.kind !== b.kind
  return {
    paint: both ? 'both' : common((free.length ? free : shown).map((m) => m.kind)),
    detail: common(detailed.map(level)),
    free: free.length > 0,
    detailed: detailed.length > 0,
  }
}
/** A tap on the map. Returns the new cars, or nothing when the choice does not exist. */
export function pickCar(models, shown, side, branch, version) {
  const { paint, detail } = shared(models, shown)
  if (paint === 'both') {
    const a = car(models, branch, version, shown[0].kind, detail),
      b = twin(models, a)
    return b && [a, b]
  }
  // The car of the other side: the two change places.
  if (shown[1] && sameCar(shown[1 - side], { branch, version })) return [shown[1], shown[0]]
  const next = [...shown]
  next[side] = car(models, branch, version, paint || shown[side].kind, detail || level(shown[side]))
  return next
}
export const pickPaint = (models, shown, kind) =>
  shown.map((m) => (m.kind === kind ? m : (twin(models, m) ?? m)))
export const pickDetail = (models, shown, detail) =>
  shown.map((m) => car(models, m.branch, m.version, m.kind, detail))
/** One car in both paints, base first. The car of A, or of B when A has only one paint. */
export function pickBoth(models, shown) {
  const m = shown.find((m) => twin(models, m)),
    other = m && twin(models, m)
  return m && (m.kind === 'base' ? [m, other] : [other, m])
}
