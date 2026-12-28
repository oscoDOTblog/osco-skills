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
  const { models } = JSON.parse(text('showcases/evo-x/showcase.json'))
  const count = models.filter((m) =>
    existsSync(new URL('website/public/studies/evo-x/' + m.id + '.glb', root)),
  ).length
  if (count !== models.length) throw Error('Incomplete Evo X study')
  const allowed = new Set(['third-party.txt', ...models.map((m) => 'studies/evo-x/' + m.id + '.glb')])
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
