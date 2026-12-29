// Compresses finished cars for the website: node publish.mjs OUT_FOLDER v5-near=heron-v5-near ...
// Needs "npm install --no-save @gltf-transform/core@4 @gltf-transform/extensions@4 @gltf-transform/functions@4 meshoptimizer" in the folder it starts from.
import path from 'node:path'; import fs from 'node:fs'; import { createRequire } from 'node:module'; import { pathToFileURL, fileURLToPath } from 'node:url';
const here = path.dirname(fileURLToPath(import.meta.url)), need = createRequire(path.join(process.cwd(), 'x.js')), get = (n) => import(pathToFileURL(need.resolve(n)).href);
const { NodeIO } = await get('@gltf-transform/core'), { ALL_EXTENSIONS } = await get('@gltf-transform/extensions'), { meshopt, weld } = await get('@gltf-transform/functions'), { MeshoptEncoder, MeshoptDecoder } = await get('meshoptimizer');
await Promise.all([MeshoptEncoder.ready, MeshoptDecoder.ready]);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder }), [, , out, ...jobs] = process.argv;
for (const job of jobs) { const [from, to] = job.split('='), doc = await io.read(`${here}/out/${from}.glb`); await doc.transform(weld(), meshopt({ encoder: MeshoptEncoder, level: 'high', quantizeTexcoord: 14 })); await io.write(`${out}/${to}.glb`, doc); console.log(to, fs.statSync(`${out}/${to}.glb`).size); }
