/** The plain car, or the car with its artwork. */
export type Kind = 'base' | 'livery'
export const kinds: Kind[] = ['base', 'livery']
export const kindNames = { base: 'Base', livery: 'Livery' }
export type Model = {
  id: string
  /** Name of the GLB. Finishes of one model share it. */
  file: string
  kind?: Kind
  /** Pictures for the material "paint", when the GLB has none of its own. */
  finish?: string
  /** Other words for the base of a model whose title or note is about its livery. */
  base?: { title?: string; note?: string }
  title: string
  note: string
  skill: string
  provider: keyof typeof providers
  made: string
  triangles: number
  sourceBytes: number
  bytes: number
  steer?: boolean
  relief?: boolean
  turn?: number
  branch?: string
  version?: number
  variant?: string
  blend?: string
  compareWith?: string
  cockpit?: string
  mechanical?: boolean
  /** Four doors get four buttons. Two is the default. */
  doors?: number
  audit?: { calls: number; textureBytes: number }
}
/** One AI model's line of versions inside a use case. */
export type Branch = {
  id: string
  provider: keyof typeof providers
  model: string
  short: string
  title: string
  cover: string
  finishes?: Finish[]
}
type Finish = { id: string; title: string; kind: Kind }
export type Study = {
  id: string
  title: string
  label: string
  workflow: string
  default: string
  compare?: [string, string]
  footnote: string
  vehicle?: boolean
  frameScale?: number
  /** False keeps a study off /showcases. Its page still works and is linked from its skills. */
  listed?: boolean
  intro?: string
  /** The pictures a use case began with. */
  references?: { title: string; note: string; images: { file: string; alt: string }[] }
  branches?: Branch[]
  models: Model[]
}
const files = import.meta.glob('../../showcases/*/showcase.json', { eager: true, import: 'default' })
export const providers = { claude: 'Claude', codex: 'Codex', gemini: 'Gemini' }
export const studies = Object.entries(files).map(([path, data]) => {
  const study = { ...(data as object), id: path.split('/').at(-2) } as Study
  for (const m of study.models) m.provider ??= branchOf(study, m)!.provider
  study.models = study.models.flatMap((m) => finished(study, m))
  return study
})
/** A model with finishes becomes one entry per finish. The livery keeps the plain id. */
function finished(study: Study, m: Model): Model[] {
  const finishes = branchOf(study, m)?.finishes
  if (!finishes) return [{ ...m, file: m.id }]
  return finishes.map((f) => {
    const own = (id: string) => (f.kind === 'livery' ? id : id + '-' + f.id)
    return {
      ...m,
      ...(f.kind === 'base' ? m.base : {}),
      id: own(m.id),
      file: m.id,
      kind: f.kind,
      finish: f.id,
      variant: [f.title, m.variant].filter(Boolean).join(' '),
      compareWith: m.compareWith && own(m.compareWith),
      cockpit: m.cockpit && own(m.cockpit),
    }
  })
}
export const cases = studies.filter((s) => s.listed !== false)
export function branchOf(study: Study, model?: Model) {
  return study.branches?.find((b) => b.id === model?.branch)
}
export const label = (m: Model) =>
  m.version ? 'V' + m.version + (m.variant ? ' · ' + m.variant.toUpperCase() : '') : m.id.toUpperCase()
/** Near, Mid or Far. Empty for a model without detail levels. */
export const level = (m: Model) => m.variant?.match(/(Near|Mid|Far)$/)?.[0] ?? ''
/** The same car, version and detail level with the other kind of paint. */
export const twin = (study: Study, model: Model) =>
  study.models.find(
    (m) =>
      m.kind !== model.kind &&
      m.branch === model.branch &&
      m.version === model.version &&
      level(m) === level(model),
  )
/** The same version and kind of paint from the other branches, first level only. */
export const peers = (study: Study, model: Model) =>
  (study.branches ?? [])
    .filter((b) => b.id !== model.branch)
    .flatMap((b) => {
      const same = study.models.filter((m) => m.branch === b.id && m.version === model.version)
      return same.find((m) => m.kind === model.kind) ?? same[0] ?? []
    })
