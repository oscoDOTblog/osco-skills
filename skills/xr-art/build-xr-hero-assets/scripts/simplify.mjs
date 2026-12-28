// Mesh reduction for bake_hero.py, with meshoptimizer. Positions, normals and atlas coordinates all count, and chart borders stay borders.
//   node simplify.mjs job.json        (needs "npm install meshoptimizer" in the project or next to this file)
// Method from pipeline/car/out_lod.mjs in RallyBench, https://github.com/matthewthedude/rallybench, Copyright (c) 2026 @matthewabides, MIT licence.
import fs from 'node:fs'; import path from 'node:path'; import { createRequire } from 'node:module'; import { pathToFileURL } from 'node:url';

async function load() {
	for (const from of [process.cwd(), import.meta.dirname]) {
		try { return await import(pathToFileURL(createRequire(path.join(from, 'x.js')).resolve('meshoptimizer')).href); } catch { /* next place */ }
	}
	console.error('simplify: meshoptimizer is missing. Run "npm install --save-dev meshoptimizer" in the project.'); process.exit(2);
}
const { MeshoptSimplifier: S } = await load(); await S.ready;
const job = JSON.parse(fs.readFileSync(process.argv[2])), dir = path.dirname(path.resolve(process.argv[2]));
const read = (f, T) => { const b = fs.readFileSync(path.join(dir, f)); return new T(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)); };
const P = read('pos.bin', Float32Array), A = read('attr.bin', Float32Array), ext = S.getScale(P, 3), out = [];
let I = read('idx.bin', Uint32Array);
for (const [l, { error, triangles }] of job.levels.entries()) {
	// an error e in the position weighs as much as a normal turned by 1 / normal rad, or an atlas shift of 1 / uv
	const run = (I, e, flags = []) => S.simplifyWithAttributes(I, P, 3, A, 5, [job.normal, job.normal, job.normal, job.uv, job.uv].map(w => w * e / ext), null, 0, e, ['ErrorAbsolute', ...(job.prune ? ['Prune'] : []), ...flags]);
	let [J, worst] = run(I, error); const [K, w] = run(J, error); if (K.length < J.length * .97) { J = K; worst = Math.max(worst, w); }                    // a second pass still finds some
	// over the limit: allow a larger error step by step, so that small parts go first and the shape stays. Stops at 12 times the wanted error
	for (let f = 1.25; triangles && J.length > triangles * 3 && f < 12; f *= 1.25) { const [Q, e] = run(I, error * f, ['Permissive']); if (Q.length && Q.length < J.length) { J = Q; worst = e; } }
	if (!J.length) J = I;                                                                    // never let a part vanish
	fs.writeFileSync(path.join(dir, `lod${l}.bin`), Buffer.from(J.buffer, J.byteOffset, J.byteLength)); out.push({ triangles: J.length / 3, error: worst }); I = J;
}
fs.writeFileSync(path.join(dir, 'result.json'), JSON.stringify(out)); console.log(JSON.stringify(out));
