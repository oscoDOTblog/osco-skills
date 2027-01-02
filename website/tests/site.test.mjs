import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { catalog, studies } from '../catalog.mjs'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
const index = catalog()
const all = studies()
test('Workflow and study links resolve', () => {
  const names = new Set(index.skills.map((s) => s.name))
  assert(
    index.workflows.every((w) =>
      w.steps.every((s) => s.body && s.skills.every((name) => names.has(name))),
    ),
  )
  for (const study of all) {
    const ids = study.models.map((m) => m.id)
    assert.equal(new Set(ids).size, ids.length)
    assert(ids.includes(study.default) && (study.compare ?? []).every((id) => ids.includes(id)), study.id)
  }
  assert.equal(names.size, index.skills.length)
})
const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
test('Each model decodes with the size, triangles and pictures its manifest states', async () => {
  assert.deepEqual(
    all.find((s) => s.id === 'evo-x').models.map((m) => m.id),
    [
      'v1', 'v2', 'v3', 'v4-near', 'v4-mid', 'v4-far',
      'miyabi-v1', 'miyabi-v2', 'miyabi-v3', 'miyabi-v4-near', 'miyabi-v4-mid', 'miyabi-v4-far',
      'heron-v1', 'heron-v2', 'heron-v3', 'heron-v4',
      'heron-v5-near', 'heron-v5-mid', 'heron-v5-far',
      'heron-v6-near', 'heron-v6-mid', 'heron-v6-far',
      'gemini-v1', 'gemini-v2', 'gemini-v3', 'gemini-v4',
      'gemini-v5-near', 'gemini-v5-mid', 'gemini-v5-far',
      'gemini-v6-near', 'gemini-v6-mid', 'gemini-v6-far',
    ],
  )
  for (const study of all)
    for (const m of study.models) {
      const name = study.id + '/' + m.id
      const bytes = readFileSync('website/public/studies/' + name + '.glb')
      assert.equal(bytes.length, m.bytes, name)
      const data = JSON.parse(bytes.subarray(20, 20 + bytes.readUInt32LE(12)).toString())
      assert.equal(data.images?.length ?? 0, m.images ?? 0, name)
      assert(!data.buffers.some((b) => b.uri), name)
      const steer = ['FL', 'FR'].every((side) => data.nodes.some((n) => n.name === 'NODE_Steer_' + side))
      assert.equal(steer, !!study.vehicle && m.steer !== false, name)
      const meshes = data.nodes.flatMap((n) => (n.mesh === undefined ? [] : data.meshes[n.mesh].primitives))
      const count = (p) => data.accessors[p.indices ?? p.attributes.POSITION].count / 3
      assert.equal(meshes.reduce((sum, p) => sum + count(p), 0), m.triangles, name)
      if (!m.images) await loader.parseAsync(Uint8Array.from(bytes).buffer, '')
    }
})
test('Challenger comparisons preserve finish and detail and link the matching master', () => {
  const study = all.find((s) => s.id === 'challenger')
  assert.equal(study.references.images.length, 11)
  assert.equal(study.models.length, 36)
  for (const version of [1, 2, 3, 4, 5, 6])
    for (const finish of ['amiya', 'silver'])
      for (const level of ['near', 'mid', 'far']) {
        const model = study.models.find((m) => m.id === `v${version}-${finish}-${level}`)
        assert.equal(model.blend, `v${version}-${finish}.blend`)
        assert.equal(model.compareWith, `v${version === 1 ? 2 : version - 1}-${finish}-${level}`)
        if (version >= 4) assert.equal(model.mechanical, true)
        if (version >= 3) assert.equal(model.cockpit, `v${version}-${finish}-near`)
      }
})

test('Every vehicle version is split into base and livery', () => {
  for (const study of all.filter((s) => s.branches)) {
    for (const m of study.models) {
      const finishes = study.branches.find((b) => b.id === m.branch).finishes
      if (finishes) {
        assert.deepEqual(finishes.map((f) => f.kind).sort(), ['base', 'livery'])
        assert.equal(m.kind, undefined, m.id)
        continue
      }
      assert(['base', 'livery'].includes(m.kind), m.id)
      assert.equal(m.kind === 'base', m.variant.startsWith('Silver'), m.id)
      // A comparison never mixes the plain car with its livery.
      const other = study.models.find((o) => o.id === m.compareWith)
      if (other) assert.equal(other.kind, m.kind, m.id)
    }
  }
  const { models } = all.find((s) => s.id === 'challenger')
  for (const m of models)
    assert.equal(
      models.filter((o) => o.kind !== m.kind && o.version === m.version && o.id.split('-')[2] === m.id.split('-')[2])
        .length,
      1,
      m.id,
    )
})

test('V5 lowers geometry, renderer calls and download size for each matching V4 car', () => {
  const { models } = all.find((s) => s.id === 'challenger')
  for (const m of models.filter((m) => m.version === 5)) {
    const prev = models.find((p) => p.id === m.compareWith)
    assert(m.triangles < prev.triangles && m.bytes < prev.bytes, m.id)
    assert(m.audit.calls > 0 && m.audit.calls < prev.audit.calls, m.id)
    if (m.images) {
      assert(m.audit.textureBytes > 0 && m.audit.textureBytes < prev.audit.textureBytes, m.id)
    } else assert.equal(m.audit.textureBytes, 0)
  }
})

test('Evo X Gemini V3–V6 preserve RHD cockpit sockets and V4–V6 mechanical pivots across LODs', () => {
  const models = [
    ['gemini-v3', true, false],
    ['gemini-v4', true, true],
    ['gemini-v5-near', true, true], ['gemini-v5-mid', true, true], ['gemini-v5-far', false, true],
    ['gemini-v6-near', true, true], ['gemini-v6-mid', true, true], ['gemini-v6-far', false, true],
  ]
  for (const [id, hasInterior, hasMech] of models) {
    const bytes = readFileSync('website/public/studies/evo-x/' + id + '.glb')
    const { nodes } = JSON.parse(bytes.subarray(20, 20 + bytes.readUInt32LE(12)).toString())
    const required = [
      'SOCKET_driver', 'SOCKET_chase', 'SOCKET_grip_L', 'SOCKET_grip_R', 'SOCKET_shift',
      'NODE_SteeringWheel', 'NODE_Shifter',
    ]
    if (hasInterior) required.push('NODE_Throttle', 'NODE_Brake', 'NODE_Clutch', 'NODE_Speed', 'NODE_Tach')
    if (hasMech)
      required.push(
        'NODE_Door_FL', 'NODE_Door_FR', 'NODE_Door_RL', 'NODE_Door_RR',
        'NODE_Window_FL', 'NODE_Window_FR', 'NODE_Hood', 'NODE_Trunk',
        'NODE_Susp_FL', 'NODE_Susp_FR', 'NODE_Susp_RL', 'NODE_Susp_RR',
        'NODE_Beams', 'NODE_RallyPods', 'NODE_TailLights', 'NODE_BrakeLights',
      )
    for (const name of required)
      assert.equal(nodes.filter((n) => n.name === name).length, 1, id + ':' + name)
  }
})

test('The XR rubric adds up to 100, and its weights and version stay in one file', () => {
  const home = 'skills/ai-workflows/evaluate-xr-opportunities/SKILL.md'
  const rubric = readFileSync(home, 'utf8')
  const weights = [...rubric.matchAll(/^\| ([^|]+) \| (\d+) \|/gm)]
  assert.equal(weights.length, 11)
  assert.equal(weights.reduce((sum, [, , w]) => sum + Number(w), 0), 100)
  const version = rubric.match(/rubric (v\d+\.\d+)/)[1]
  const template = readFileSync('skills/ai-workflows/evaluate-xr-opportunities/assets/template.md', 'utf8')
  for (const [, name] of weights) assert(template.includes('| ' + name + ' | [ ] |'), name)
  for (const file of [
    'skills/ai-workflows/evaluate-xr-opportunities/assets/template.md',
    'skills/ai-workflows/scout-game-trends/SKILL.md',
    'skills/ai-workflows/scout-game-trends/assets/template.md',
    'skills/ai-workflows/plan-xr-mvp/SKILL.md',
    'skills/ai-workflows/plan-xr-mvp/assets/plan.md',
    'skills/ai-workflows/build-xr-mvp/SKILL.md',
    'workflows/market-to-xr-plan/WORKFLOW.md',
    'workflows/market-to-xr-plan/workflow.json',
  ]) {
    const text = readFileSync(file, 'utf8')
    assert(!text.includes(version), file + ' repeats the rubric version')
    assert.doesNotMatch(text, /\d+\/100\b/, file + ' repeats a rubric weight')
  }
})
