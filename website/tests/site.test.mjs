import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, existsSync } from 'node:fs'
import { catalog } from '../catalog.mjs'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
const study = JSON.parse(readFileSync('showcases/evo-x/showcase.json', 'utf8'))
const index = catalog()
test('Workflow and study links resolve', () => {
  const names = new Set(index.skills.map((s) => s.name))
  assert(index.workflows.some((w) => w.id === study.workflow))
  assert(
    index.workflows.every((w) =>
      w.steps.every((s) => s.body && s.skills.every((name) => names.has(name))),
    ),
  )
  assert(study.models.every((m) => names.has(m.skill)))
  assert.equal(names.size, index.skills.length)
})
const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
test('Each eligible Silver revision decodes with the expected triangle count and no embedded artwork', async () => {
  assert.deepEqual(
    study.models.map((m) => m.id),
    ['v1', 'v2', 'v3', 'v4-near', 'v4-mid', 'v4-far'],
  )
  const paths = study.models.map((m) => 'website/public/studies/evo-x/' + m.id + '.glb')
  if (!index.hasStudy) {
    assert(paths.every((p) => !existsSync(p)))
    const bytes = readFileSync('skills/xr-art/wrap-xr-liveries/assets/example/sedan.glb')
    const { scene } = await loader.parseAsync(Uint8Array.from(bytes).buffer, '')
    assert(scene.getObjectByName('body'))
    return
  }
  for (const [i, path] of paths.entries()) {
    const m = study.models[i]
    const bytes = readFileSync(path)
    assert.equal(bytes.length, m.bytes)
    const data = JSON.parse(bytes.subarray(20, 20 + bytes.readUInt32LE(12)).toString())
    assert(!data.images?.length && !data.buffers.some((b) => b.uri))
    const { scene } = await loader.parseAsync(Uint8Array.from(bytes).buffer, '')
    let triangles = 0
    scene.traverse((o) => {
      if (o.isMesh) triangles += (o.geometry.index?.count ?? o.geometry.attributes.position.count) / 3
    })
    assert.equal(triangles, m.triangles)
    for (const side of ['FL', 'FR']) assert(scene.getObjectByName('NODE_Steer_' + side))
  }
})
