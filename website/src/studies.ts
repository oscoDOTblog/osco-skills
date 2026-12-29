export type Model = {
  id: string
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
type Finish = { id: string; title: string }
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
  finishes?: Finish[]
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
  return study
})
export const cases = studies.filter((s) => s.listed !== false)
export function branchOf(study: Study, model?: Model) {
  return study.branches?.find((b) => b.id === model?.branch)
}
export const finishesOf = (study: Study, model?: Model) =>
  branchOf(study, model)?.finishes ?? study.finishes
export const label = (m: Model) =>
  m.version ? 'V' + m.version + (m.variant ? ' · ' + m.variant.toUpperCase() : '') : m.id.toUpperCase()
/** The same version from the other branches, first variant only. */
export const peers = (study: Study, model: Model) =>
  (study.branches ?? [])
    .filter((b) => b.id !== model.branch)
    .flatMap((b) => study.models.find((m) => m.branch === b.id && m.version === model.version) ?? [])
