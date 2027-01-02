// Checks that every Blender master in showcases/*/source/SHA256SUMS is in its GitHub release, unchanged.
import { readdirSync, existsSync, readFileSync } from 'node:fs'
const root = new URL('../showcases/', import.meta.url)
const token = process.env.GITHUB_TOKEN
let missing = 0
for (const study of readdirSync(root)) {
  const sums = new URL(study + '/source/SHA256SUMS', root)
  if (!existsSync(sums)) continue
  const tag = 'blender-' + study
  const reply = await fetch('https://api.github.com/repos/oscoDOTblog/osco-skills/releases/tags/' + tag, {
    headers: token ? { authorization: 'Bearer ' + token } : {},
  })
  if (!reply.ok && reply.status !== 404) throw Error('GitHub answered ' + reply.status + ' for ' + tag)
  const assets = reply.ok ? (await reply.json()).assets : []
  const files = readFileSync(sums, 'utf8').trim().split('\n').map((line) => line.split(/\s+/))
  const wrong = files.filter(([sum, name]) => assets.find((a) => a.name === name)?.digest !== 'sha256:' + sum)
  for (const [, name] of wrong) console.error('Missing or different in release ' + tag + ': ' + name)
  console.log(tag + ': ' + (files.length - wrong.length) + ' of ' + files.length + ' files are there')
  missing += wrong.length
}
if (missing) process.exit(1)
