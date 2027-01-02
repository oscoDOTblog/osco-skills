import { existsSync, readFileSync, writeFileSync, readdirSync } from 'node:fs'
import { parse } from 'yaml'
import { dirname, basename } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = new URL('../', import.meta.url)
const text = (path) => readFileSync(new URL(path, root), 'utf8').replaceAll('\r\n', '\n')
function list(folder, filename) {
  return readdirSync(new URL(folder, root), { recursive: true })
    .map((p) => folder + '/' + p.replaceAll('\\', '/'))
    .filter((p) => basename(p) === filename)
    .sort()
}

export const providers = ['claude', 'codex', 'gemini']
/** Every showcases/<id>/showcase.json with the public files it needs. */
export function studies() {
  return list('showcases', 'showcase.json').map((path) => {
    const id = basename(dirname(path))
    const study = JSON.parse(text(path))
    const branch = (m) => study.branches?.find((b) => b.id === m.branch)
    for (const m of study.models) m.provider ??= branch(m)?.provider
    const files = study.models.flatMap((m) => [
      m.id + '.glb',
      m.id + '-card.webp',
      ...(branch(m)?.finishes ?? []).flatMap((f) => [
        m.id + '-' + f.id + '.webp',
        m.id + '-' + f.id + '-gloss.webp',
        ...(f.kind === 'base' ? [m.id + '-' + f.id + '-card.webp'] : []),
      ]),
      ...(m.relief ? [m.id + '-relief.webp'] : []),
    ])
    files.push(...(study.references?.images ?? []).map((image) => image.file))
    return { ...study, id, files: files.map((name) => 'studies/' + id + '/' + name) }
  })
}

/** Width and height of a WebP with transparency. */
function pictureSize(file) {
  const bytes = readFileSync(new URL('website/public/' + file, root))
  if (bytes.toString('latin1', 12, 16) !== 'VP8X') throw Error(file + ' needs transparency')
  return [bytes.readUIntLE(24, 3) + 1, bytes.readUIntLE(27, 3) + 1]
}

export function catalog() {
  const readme = text('README.md')
  const skills = list('skills', 'SKILL.md').map((path) => {
    const raw = text(path)
    const header = raw.match(/^---\n([\s\S]+?)\n---\n/)
    if (!header) throw Error('Missing front matter in ' + path)
    const { name, description } = parse(header[1])
    if (name !== basename(dirname(path)) || !description) throw Error('Invalid skill ' + path)
    const line = readme.split('\n').find((line) => line.includes('](' + path + ')'))
    const summary = line?.split('|')[2]?.trim() || description
    return {
      name,
      description,
      summary,
      path,
      group: path.split('/')[1],
      title: raw.match(/^# (.+)$/m)?.[1] || name,
      draft: !!line?.includes('(draft)'),
    }
  })
  const names = new Set(skills.map((s) => s.name))
  if (names.size !== skills.length) throw Error('Duplicate skill name')
  const workflows = list('workflows', 'workflow.json').map((path) => {
    const data = JSON.parse(text(path))
    const guide = dirname(path) + '/WORKFLOW.md'
    const sections = text(guide).split('\n## ')
    const intro = sections.shift().split('\n').slice(1).join('\n').trim()
    const steps = data.steps.map((step, index) => {
      const section = sections[index]
      if (!section.startsWith(step.title + '\n') || step.skills.some((name) => !names.has(name)))
        throw Error('Unresolved step ' + path + ' / ' + step.title)
      return { ...step, body: section.slice(step.title.length).split('**Check**')[0].trim() }
    })
    return { ...data, intro, steps, path: guide }
  })
  const allowed = new Set(['third-party.txt'])
  for (const study of studies()) {
    if (!workflows.some((w) => w.id === study.workflow)) throw Error('Unknown workflow in ' + study.id)
    if (study.frameScale !== undefined && !(Number.isFinite(study.frameScale) && study.frameScale > 0))
      throw Error('Invalid camera scale in ' + study.id)
    for (const file of study.files) {
      if (!existsSync(new URL('website/public/' + file, root))) throw Error('Missing ' + file)
      allowed.add(file)
    }
    if (study.branches)
      for (const file of study.files.filter((f) => f.endsWith('-card.webp'))) {
        const [w, h] = pictureSize(file)
        if (w !== 1280 || h !== 800) throw Error(file + ' is ' + w + ' x ' + h + ', not 1280 x 800')
      }
    for (const b of study.branches ?? [])
      if (!study.models.some((m) => m.id === b.cover && m.branch === b.id))
        throw Error('Unknown cover in ' + study.id + '/' + b.id)
    for (const m of study.models) {
      if (study.branches && !(m.version > 0 && study.branches.some((b) => b.id === m.branch)))
        throw Error('Add a branch and a version to ' + study.id + '/' + m.id)
      const looks = study.branches?.find((b) => b.id === m.branch)?.finishes ?? [m]
      if (study.branches && !looks.every((f) => ['base', 'livery'].includes(f.kind)))
        throw Error('Say whether ' + study.id + '/' + m.id + ' is a base or a livery')
      if (m.compareWith !== undefined &&
          (m.compareWith === m.id || !study.models.some((other) => other.id === m.compareWith)))
        throw Error('Unknown comparison for ' + study.id + '/' + m.id)
      if (m.cockpit !== undefined &&
          !study.models.some((other) => other.id === m.cockpit && other.branch === m.branch && other.version === m.version &&
            (other.id.endsWith('-near') || !other.variant)))
        throw Error('Invalid cockpit target for ' + study.id + '/' + m.id)
      if (m.blend !== undefined &&
          (!/^[a-z0-9-]+[.]blend$/.test(m.blend) ||
            !text('showcases/' + study.id + '/source/SHA256SUMS').includes('  ' + m.blend + '\n')))
        throw Error('Missing Blender master for ' + study.id + '/' + m.id)
      if (!names.has(m.skill)) throw Error('Unknown skill in ' + study.id + '/' + m.id)
      if (!providers.includes(m.provider) || Number.isNaN(Date.parse(m.made)))
        throw Error('Add a provider and a date to ' + study.id + '/' + m.id)
    }
  }
  for (const path of readdirSync(new URL('website/public/', root), {
    recursive: true,
    withFileTypes: true,
  })) {
    if (!path.isFile()) continue
    const relative = path.parentPath
      .replaceAll('\\', '/')
      .split('/website/public')
      .pop()
      .replace(/^\//, '')
    const name = relative ? relative + '/' + path.name : path.name
    if (!allowed.has(name)) throw Error('Unexpected public file: ' + name)
  }
  return { skills, workflows }
}
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const data = catalog()
  writeFileSync(new URL('src/catalog.json', import.meta.url), JSON.stringify(data, null, 2))
  console.log('Indexed', data.skills.length, 'skills and', data.workflows.length, 'workflows')
}
