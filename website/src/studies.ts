export type Model = {
  id: string
  title: string
  note: string
  skill: string
  provider: 'claude' | 'codex'
  made: string
  triangles: number
  sourceBytes: number
  bytes: number
  steer?: boolean
  relief?: boolean
  turn?: number
}
export type Study = {
  id: string
  title: string
  label: string
  kind: 'revisions' | 'set'
  workflow: string
  default: string
  compare?: [string, string]
  footnote: string
  vehicle?: boolean
  finishes?: { id: string; title: string }[]
  models: Model[]
}
const files = import.meta.glob('../../showcases/*/showcase.json', { eager: true, import: 'default' })
export const studies = Object.entries(files).map(
  ([path, data]) => ({ ...(data as object), id: path.split('/').at(-2) }) as Study,
)
export const providers = { claude: 'Claude', codex: 'Codex' }
export const label = (id: string) => id.replace('-', ' · ').toUpperCase()

/** Every model, newest first. Revisions made at the same moment keep their order. */
export const timeline = studies
  .flatMap((study) => study.models.map((model, order) => ({ study, model, order })))
  .sort((a, b) => Date.parse(b.model.made) - Date.parse(a.model.made) || b.order - a.order)
