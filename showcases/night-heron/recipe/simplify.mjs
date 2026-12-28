// Reduces one part of the car. Called by build.py. Needs "npm install --no-save meshoptimizer" in the folder it starts from.
import fs from 'node:fs'; import path from 'node:path'; import { createRequire } from 'node:module'; import { pathToFileURL } from 'node:url';
const { MeshoptSimplifier: S } = await import(pathToFileURL(createRequire(path.join(process.cwd(), 'x.js')).resolve('meshoptimizer')).href); await S.ready;
const [,, dir, target, err] = process.argv, r = (f, T) => { const b = fs.readFileSync(`${dir}/${f}`); return new T(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)); };
const P = r('p.bin', Float32Array), N = r('n.bin', Float32Array), I = r('i.bin', Uint32Array);
const [J, e] = S.simplifyWithAttributes(I, P, 3, N, 3, [.35, .35, .35], null, +target * 3, +err, []); fs.writeFileSync(`${dir}/o.bin`, Buffer.from(J.buffer, J.byteOffset, J.byteLength)); console.log(J.length / 3, 'triangles, error', (e * S.getScale(P, 3) * 1000).toFixed(1), 'mm');
