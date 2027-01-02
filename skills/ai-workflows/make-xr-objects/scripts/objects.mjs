#!/usr/bin/env node
// Takes a game's objects from a list, through one approved style sheet, to checked models. Run from the game's root folder. Node 20+, no dependencies.
import { createHash } from 'node:crypto';
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { basename, dirname, extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HELP = `node objects.mjs <command>
  init                         start art/objects.json and art/project.json
  check                        look for gaps in the list, and add up what it costs the headset
  sheet                        write art/sheet.html for the user to choose from
  approve "<who>" <id>[=a]...  the user said yes to these objects, and to picture a. "all" takes the whole sheet
  cut <id> "<why>"             drop an object
  next                         where things stand and what to do now (start here after a break)
  brief <id>                   write the order for Astra or Meshy, new or as a revision
  spend <id> <credits>         record what a paid step cost
  fit <id> <file.glb>          check a model against its order, and keep it as the next version
  placed <id> <picture>        the new model is in the game, and this picture shows it there
  note <id> "<text>"           something the user wants changed
  accept "<who>" <id>...       the user is happy with it in the game
Exit codes: 0 fine, 1 a check failed, 2 can't run, 3 stop and ask the user`;
const LIST = 'art/objects.json', PROJECT = 'art/project.json', LOG = 'art/objects-log.json', SHEET = 'art/sheet.html';
const MAKERS = { astra: 'GPT-6.3 Astra, or another coding agent with Blender', meshy: 'Meshy', keep: 'nobody, it stays as the game draws it', reuse: 'nobody, it reuses another model' };
const assets = fileURLToPath(new URL('../assets/', import.meta.url));
const json = path => JSON.parse(readFileSync(path, 'utf8'));
const stop = (code, text) => { console.log(text); process.exit(code); };
const now = () => new Date().toISOString();
const cm = meters => +(meters * 100).toFixed(1);
const size3 = ([w, h, d]) => `${cm(w)} x ${cm(h)} x ${cm(d)} cm`;

// ---- The list and the log. People and agents edit the list, only this script writes the log.
function load() {
  if (!existsSync(LIST) || !existsSync(PROJECT)) stop(2, 'No list yet. Run: init');
  const list = json(LIST), project = json(PROJECT), log = existsSync(LOG) ? json(LOG) : { objects: {}, spent: [] };
  for (const o of list.objects) {
    log.objects[o.id] ??= {};
    o.limits = { ...project.roles?.[o.role], ...o.limits };
    o.copies ??= o.limits.copies ?? 1;
    o.log = log.objects[o.id];
    o.pictures = picturesOf(o.id);
  }
  return { list, project, log };
}
const save = log => writeFileSync(LOG, JSON.stringify(log, null, 2) + '\n');
const picturesOf = id => existsSync(`art/${id}/pictures`) ? readdirSync(`art/${id}/pictures`).filter(f => /\.(png|jpe?g|webp)$/i.test(f)).sort() : [];
const isMade = o => o.make === 'astra' || o.make === 'meshy';
// What the user said yes to. A change to any of this needs a new yes.
const order = o => createHash('sha256').update(JSON.stringify([o.design, o.make, o.size, o.origin, o.parts, o.stays])).digest('hex').slice(0, 16);
function find(list, id) {
  const o = list.objects.find(o => o.id === id);
  return o ?? stop(2, `No object "${id}". The list has: ${list.objects.map(o => o.id).join(', ')}`);
}
const latest = o => o.log.versions?.at(-1);
const openNotes = o => (o.log.notes ?? []).filter(n => n.version === latest(o)?.version);
// Versions since the last yes, so a new yes gives the object a fresh start.
const tries = o => (o.log.versions ?? []).filter(v => v.at > (o.log.approved?.at ?? '')).length;
function state(o) {
  if (o.log.cut) return 'cut';
  if (!o.log.approved) return 'waiting for a yes';
  if (!isMade(o)) return 'nothing to make';
  if (o.log.approved.order !== order(o)) return 'changed since the yes';
  if (!latest(o)) return 'ready to make';
  if (openNotes(o).length) return 'to revise';
  if (o.log.accepted?.version === latest(o).version) return 'done';
  return o.log.placed?.version === latest(o).version ? 'waiting for the user in the game' : 'made, not in the game';
}

function problems({ list, project }) {
  const found = [], seen = new Set();
  for (const key of ['game', 'look']) if (!list[key]?.trim()) found.push(`"${key}" is empty`);
  if (!Object.keys(list.palette ?? {}).length || Object.values(list.palette).some(c => !/^#[0-9a-f]{6}$/i.test(c))) found.push('"palette" needs named colors such as "cream": "#F5E9D0"');
  for (const o of list.objects) {
    const say = text => found.push(`${o.id || 'an object without an id'}: ${text}`);
    if (!/^[a-z][a-z0-9-]*$/.test(o.id) || seen.has(o.id)) say('needs its own id in lowercase letters, digits and dashes');
    seen.add(o.id);
    for (const key of ['name', 'why', 'because']) if (!o[key]?.trim()) say(`"${key}" is empty`);
    if (!MAKERS[o.make]) say(`"make" is one of ${Object.keys(MAKERS).join(', ')}`);
    if (o.make === 'reuse' && !list.objects.some(other => other.id === o.of && isMade(other))) say('"of" names the object whose model it reuses');
    if (!isMade(o)) continue;
    if (!o.design?.trim()) say('"design" is empty');
    if (o.size?.length !== 3 || o.size.some(n => !(n > 0))) say('"size" needs width, height and depth in meters, measured in the game');
    else if (Math.max(...o.size) > 20) say('"size" is in meters, and this is more than 20 m');
    if (!project.roles?.[o.role]) say(`"role" is one of ${Object.keys(project.roles ?? {}).join(', ')}`);
    if (!['base', 'own'].includes(o.origin ?? 'base')) say('"origin" is "base" (center of the underside) or "own" (explain it in "fits")');
    for (const p of o.parts ?? []) {
      // three.js drops . : / [ ] from names and turns spaces into _, so the game would look for a part that isn't there.
      if (!/^[A-Za-z][A-Za-z0-9_]*$/.test(p.name ?? '')) say(`part "${p.name}" may only use letters, digits and _`);
      if (p.pivot?.length !== 3 || !p.moves?.trim()) say(`part "${p.name}" needs "pivot" in meters from the origin, and "moves"`);
    }
    if (new Set((o.parts ?? []).map(p => p.name)).size !== (o.parts ?? []).length) say('two parts share a name');
    if (o.make === 'meshy' && o.parts?.length) say('has moving parts. Give it to astra, or list each part as its own object');
  }
  return found;
}
function totals({ list, project }) {
  const made = list.objects.filter(o => isMade(o) && !o.log.cut);
  // A reused model costs as much as the original every time it is drawn.
  const drawn = [...made.map(o => [o, o.copies]), ...list.objects.filter(o => o.make === 'reuse' && !o.log.cut).map(o => [list.objects.find(x => x.id === o.of), o.copies])];
  const sum = key => drawn.reduce((n, [o, copies]) => n + (latest(o)?.[key] ?? o.limits[key === 'triangles' ? 'maxTriangles' : 'maxDrawCalls'] ?? 0) * copies * 2, 0);
  const share = (n, of) => `${n.toLocaleString('en-US')} of ${of.toLocaleString('en-US')} (${Math.round(n / of * 100)}%)`;
  return [`${made.length} to make: ${made.filter(o => o.make === 'astra').length} for Astra, ${made.filter(o => o.make === 'meshy').length} for Meshy`,
    `Everything in view at once, both eyes: ${share(sum('drawCalls'), project.scene.maxDrawCalls)} draw calls, ${share(sum('triangles'), project.scene.maxTriangles)} triangles`];
}

// ---- Reading a GLB: names, sizes and costs, without a 3D library.
const mul = (a, b) => Array.from({ length: 16 }, (_, i) => [0, 1, 2, 3].reduce((n, k) => n + a[k * 4 + i % 4] * b[(i >> 2) * 4 + k], 0));
const at = (m, [x, y, z]) => [0, 1, 2].map(i => m[i] * x + m[4 + i] * y + m[8 + i] * z + m[12 + i]);
function local(n) {
  if (n.matrix) return n.matrix;
  const [x, y, z, w] = n.rotation ?? [0, 0, 0, 1], [sx, sy, sz] = n.scale ?? [1, 1, 1], t = n.translation ?? [0, 0, 0];
  return [(1 - 2 * (y * y + z * z)) * sx, 2 * (x * y + z * w) * sx, 2 * (x * z - y * w) * sx, 0, 2 * (x * y - z * w) * sy, (1 - 2 * (x * x + z * z)) * sy, 2 * (y * z + x * w) * sy, 0,
    2 * (x * z + y * w) * sz, 2 * (y * z - x * w) * sz, (1 - 2 * (x * x + y * y)) * sz, 0, ...t, 1];
}
function read(file) {
  const bytes = readFileSync(file);
  if (bytes.length < 20 || bytes.toString('latin1', 0, 4) !== 'glTF') stop(2, `${file} is not a GLB`);
  const end = 20 + bytes.readUInt32LE(12), g = JSON.parse(bytes.toString('utf8', 20, end)), bin = end + 8;
  if (g.extensionsRequired?.some(e => /draco|meshopt/i.test(e))) stop(2, `${file} is compressed. Check the file from before compression`);
  const points = index => {
    const a = g.accessors[index], view = g.bufferViews?.[a.bufferView];
    if (!view || a.componentType !== 5126 || a.sparse) stop(2, `${file} has packed positions. Check the file from before compression`);
    const start = bin + (view.byteOffset ?? 0) + (a.byteOffset ?? 0), step = view.byteStride ?? 12;
    return Array.from({ length: a.count }, (_, i) => [0, 4, 8].map(k => bytes.readFloatLE(start + i * step + k)));
  };
  const nodes = [], materials = new Set();
  (function walk(ids, parent, owners) {
    for (const id of ids) {
      const n = g.nodes[id], m = mul(parent, local(n)), name = n.name ?? '', node = { name, owners: [...owners, name], pivot: m.slice(12, 15), triangles: 0, drawCalls: 0, points: [] };
      if (n.mesh !== undefined) for (const p of g.meshes[n.mesh].primitives) {
        if ((p.mode ?? 4) !== 4) continue;
        node.drawCalls++;
        node.triangles += (p.indices !== undefined ? g.accessors[p.indices] : g.accessors[p.attributes.POSITION]).count / 3;
        for (const v of points(p.attributes.POSITION)) node.points.push(at(m, v));
        materials.add(p.material);
      }
      nodes.push(node);
      walk(n.children ?? [], m, node.owners);
    }
  })(g.scenes?.[g.scene ?? 0]?.nodes ?? [], [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1], []);
  const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
  for (const n of nodes) for (const p of n.points) for (let i = 0; i < 3; i++) { min[i] = Math.min(min[i], p[i]); max[i] = Math.max(max[i], p[i]); }
  const used = [...materials].map(i => g.materials?.[i] ?? {});
  return { nodes, min, max, size: max.map((v, i) => v - min[i]), triangles: nodes.reduce((n, x) => n + x.triangles, 0), drawCalls: nodes.reduce((n, x) => n + x.drawCalls, 0),
    seeThrough: used.filter(m => m.alphaMode === 'BLEND').length, unlit: used.filter(m => m.extensions?.KHR_materials_unlit).length, bytes: bytes.length,
    // Colors of plain materials as hex. glTF stores them linear.
    colors: used.filter(m => !m.pbrMetallicRoughness?.baseColorTexture).map(m => '#' + (m.pbrMetallicRoughness?.baseColorFactor ?? [1, 1, 1]).slice(0, 3)
      .map(c => Math.round((c <= 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055) * 255).toString(16).padStart(2, '0')).join('')),
    extras: [g.cameras?.length && 'a camera', g.extensions?.KHR_lights_punctual && 'lights'].filter(Boolean) };
}
/** Compares a model with its order. Every line here is a fault that once reached a game unnoticed. */
function compare(o, m, palette) {
  const bad = [], L = o.limits, tell = (ok, text) => ok || bad.push(text);
  if (!m.drawCalls) return ['it has nothing to draw'];
  // Size. Too big pokes out of the space the game keeps free, too small means the proportions don't match and it was shrunk to fit.
  const off = s => s.some((v, i) => v > o.size[i] * 1.05 + 0.001 || v < o.size[i] * 0.85 - 0.001);
  if (off(m.size)) {
    // How far the three sides are from one common scale, as the model lies and when it is turned. 1 is the same shape.
    const ratios = t => t.map((from, i) => m.size[from] / o.size[i]), uneven = r => Math.max(...r) / Math.min(...r), as = ratios([0, 1, 2]);
    const turned = Math.min(...[[0, 2, 1], [1, 0, 2], [2, 1, 0], [1, 2, 0], [2, 0, 1]].map(t => uneven(ratios(t))));
    bad.push(`it is ${size3(m.size)}, ordered ${size3(o.size)} (width, height, depth). ` + (uneven(as) < 1.2 ? `Scale it by ${(2 / (Math.max(...as) + Math.min(...as))).toPrecision(3)}`
      : turned < 1.3 ? 'It looks turned: another side should face up or forward' : 'The proportions differ, so scaling can\'t fix it. Change the model, or the stand-in and the order'));
  } else if ((o.origin ?? 'base') === 'base') {
    const slack = Math.max(0.003, Math.max(...o.size) * 0.03);
    tell(Math.abs(m.min[1]) <= slack, `its underside is at ${cm(m.min[1])} cm and has to be at 0, or it will float or sink`);
    for (const [i, axis] of [[0, 'x'], [2, 'z']]) tell(Math.abs(m.min[i] + m.max[i]) / 2 <= slack, `it is ${cm((m.min[i] + m.max[i]) / 2)} cm off center along ${axis}`);
  }
  // Names and parts.
  for (const n of m.nodes) if (/[[\].:/\s]/.test(n.name)) bad.push(`"${n.name}" loses a character when three.js loads it. Use letters, digits, - and _`);
  for (const p of o.parts ?? []) {
    const hits = m.nodes.filter(n => n.name === p.name), part = hits[0];
    if (hits.length !== 1) { bad.push(hits.length ? `${hits.length} nodes are called ${p.name}` : `part ${p.name} is missing. It has ${m.nodes.map(n => n.name || '(no name)').join(', ')}`); continue; }
    tell(m.nodes.some(n => n.owners.includes(p.name) && n.drawCalls), `part ${p.name} is empty`);
    const gap = Math.hypot(...part.pivot.map((v, i) => v - p.pivot[i]));
    tell(gap <= 0.005, `${p.name} turns around [${part.pivot.map(v => v.toFixed(3))}], ordered [${p.pivot}]`);
  }
  const names = (o.parts ?? []).map(p => p.name);
  if (names.length) tell(m.nodes.some(n => n.drawCalls && n.owners.includes(o.id) && !n.owners.some(x => names.includes(x))), `nothing is left that stands still. "${o.id}" has no mesh of its own, so the whole object would move with a part`);
  const known = new Set([o.id, ...names]);
  for (const n of m.nodes) if (n.drawCalls && !n.owners.some(name => known.has(name))) bad.push(`"${n.name}" (${Math.round(n.triangles)} triangles) is in no ordered part. Remove it if it is left over, or put it under "${o.id}"`);
  // Cost.
  tell(!(m.triangles > L.maxTriangles), `${m.triangles} triangles, limit ${L.maxTriangles}`);
  tell(!(m.drawCalls > L.maxDrawCalls), `${m.drawCalls} draw calls, limit ${L.maxDrawCalls}. Join what shares a part and a material, or run merge-draws.mjs from build-xr-assets`);
  tell(!(m.seeThrough > (L.maxSeeThrough ?? 0)), `${m.seeThrough} see-through materials, limit ${L.maxSeeThrough ?? 0}`);
  const rgb = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
  for (const c of new Set(m.colors)) tell(Object.values(palette).some(p => rgb(p).every((v, i) => Math.abs(v - rgb(c)[i]) <= 12)), `color ${c} is not in the palette. Blender wants linear values, not the hex numbers divided by 255`);
  tell(!m.unlit, 'it has unlit materials, which ignore the game\'s light');
  tell(!m.extras.length, `it contains ${m.extras.join(' and ')}`);
  return bad;
}

// ---- The order for the maker.
function pictureOf(o) { return o.log.approved?.picture ? `art/${o.id}/pictures/${o.log.approved.picture}` : null; }
function picturePrompt(list, o) {
  const colors = Object.entries(list.palette).map(([name, hex]) => `${name} ${hex}`).join(', ');
  return `One ${o.name.toLowerCase()} for a game. ${o.design} ${list.look} Colors: ${colors}. One connected object with thick, simple shapes and a clear outline, nothing floating. ` +
    `Proportions: ${['width', 'height', 'depth'].map((side, i) => `${side} ${(o.size[i] / Math.max(...o.size)).toFixed(2)}`).join(', ')}. Shown whole from a front corner, slightly above, with space around it, in even light on a plain light gray background. No ${list.avoid}.`;
}
function brief({ list, log }, o) {
  const before = latest(o), version = (before?.version ?? 0) + 1, L = o.limits, folder = `art/${o.id}`, picture = pictureOf(o), out = [];
  const add = (...lines) => out.push(...lines, '');
  add(`# ${o.name}, version ${version}`);
  if (before) add(`**This is a revision.** Start from version ${before.version} (\`${before.file}\`) and its source in \`${folder}/source/\`. Change only this, and keep everything else as it is:`, '', ...openNotes(o).map(n => `- ${n.text}`));
  add(`For: ${MAKERS[o.make]}. Object id: \`${o.id}\`. Work in \`${folder}/\`.`);
  add('## What it is', '', o.design, '', `In the game: ${o.why}${o.fits ? ` ${o.fits}` : ''}`);
  add('## How it looks', '', picture ? `The approved picture is \`${picture}\`. It decides shape and color. The numbers below decide size.` : 'There is no picture. Follow the words, and decide the rest in the same style.', '', list.look,
    '', `Use only these colors: ${Object.entries(list.palette).map(([name, hex]) => `${name} ${hex}`).join(', ')}.`, `It is seen from about ${L.viewFrom ?? 0.5} m. Leave out anything too small to see from there.`, `Leave out: ${list.avoid}.`);
  if (o.stays) add('## What the game draws itself', '', `${o.stays} Leave room for it and don't model it.`);
  add('## Size and position', '', `- ${size3(o.size)} (width, height, depth) in the finished GLB, in meters. Up to 5% bigger or 15% smaller on a side is fine.`, '- The front faces +Z and up is +Y in the GLB. In Blender that is -Y and +Z.',
    (o.origin ?? 'base') === 'base' ? '- The origin is the center of the underside, so it stands on its spot without floating.' : '- The origin is described under "What it is".');
  add('## Parts', '', ...(o.parts?.length ? ['Each of these is an empty with exactly this name at the pivot, with its mesh below it. Merging tools then leave it alone. Close the surfaces that show when it moves.', '', '| Node | Pivot in meters | How it moves |', '| --- | --- | --- |', ...o.parts.map(p => `| \`${p.name}\` | ${p.pivot.join(', ')} | ${p.moves} |`), '',
    `Everything that doesn't move goes below one empty called \`${o.id}\`.`] : [`Nothing moves. Deliver one joined mesh in a node called \`${o.id}\`.`]));
  add('## Limits', '', `- ${L.maxTriangles} triangles, ${L.maxDrawCalls} draw calls (one per material in each part), ${L.maxSeeThrough || 'no'} see-through materials`, '- Lit materials, no camera, no lights, no animation');
  if (o.make === 'astra') add('## Make it', '', `1. Write one Blender Python script, \`${folder}/source/build.py\`, that builds the object from nothing each time. Keep the sizes and pivots above as numbers at the top. Convert the hex colors to linear values.`, '2. Join everything that shares a part and a material. Loose screws and planks are what makes code-built models expensive.',
    `3. Save \`${folder}/source/${o.id}.blend\` and export the GLB.`, '4. Load that GLB into an empty scene and render it from the front, the back, one side and the player\'s eye. Look at the pictures and fix what is wrong.', ...(o.parts?.length ? ['5. Also render each moving part at both ends of its travel.'] : []));
  else {
    const spent = log.spent.reduce((n, s) => n + s.credits, 0), cap = list.limits?.credits ?? 0;
    add('## Make it', '', `Credits: ${spent} of ${cap} used. Look up today's models, settings and prices at https://docs.meshy.ai/llms.txt first, because they change monthly. Stop if this would pass ${cap}.`, '',
      picture ? '1. Use the approved picture as the input.' : `1. Make a picture first, and check it before paying for a mesh:\n\n   > ${picturePrompt(list, o)}\n`, `2. Image to 3D: the low-poly (smart topology) model, triangles, about ${Math.round(L.maxTriangles * 0.8 / 100) * 100} of them, a base color texture only, as GLB.`,
      `3. Download it at once to \`${folder}/source/raw.glb\`. The links expire after about three days. Record the price with \`spend\`.`, '4. In Blender: look which way it faces, turn the front to +Z, scale it to the size above, put the origin under it, join it to one mesh, and shrink the texture to 512 px. Don\'t assume the direction. Meshy turns long objects sideways.');
  }
  add('## Check it', '', '```sh', `node "$SKILL/scripts/objects.mjs" fit ${o.id} <file.glb>`, '```');
  return out.join('\n');
}

// ---- The style sheet: one page the user can answer from.
const esc = text => String(text ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
function sheet(all) {
  const { list } = all, objects = list.objects.filter(o => !o.log.cut), made = objects.filter(isMade), rest = objects.filter(o => !isMade(o));
  const number = new Map([...made, ...rest].map((o, i) => [o.id, i + 1]));
  const image = path => `data:image/${extname(path).slice(1).replace('jpg', 'jpeg').toLowerCase()};base64,${readFileSync(path).toString('base64')}`;
  // All objects side by side at one scale, next to an 18 cm hand. Rows wrap at 2 m, and big scenery gets its own scale.
  const strip = (items, width) => {
    const k = 900 / width, gap = width * 0.035, rows = [[]];
    let x = gap;
    for (const o of items) { if (x + o.size[0] + gap > width && rows.at(-1).length) { rows.push([]); x = gap; } rows.at(-1).push({ ...o, x }); x += Math.max(o.size[0], width * 0.035) + gap; }
    return rows.map(row => {
      const top = Math.max(...row.map(o => o.size[1])) * k + 26, height = top + 8;
      return `<svg viewBox="0 0 900 ${height.toFixed(0)}" role="img" aria-label="Objects at one scale">${row.map(o => `<rect x="${(o.x * k).toFixed(1)}" y="${(top - o.size[1] * k).toFixed(1)}" width="${Math.max(2, o.size[0] * k).toFixed(1)}" height="${Math.max(2, o.size[1] * k).toFixed(1)}" rx="3" class="${o.hand ? 'hand' : 'box'}"/>` +
        `<text x="${((o.x + o.size[0] / 2) * k).toFixed(1)}" y="${(top - o.size[1] * k - 7).toFixed(1)}">${o.hand ? 'hand' : number.get(o.id)}</text>`).join('')}<line x1="0" x2="900" y1="${top}" y2="${top}"/></svg>`;
    }).join('');
  };
  const hand = { hand: true, size: [0.09, 0.18, 0.03] }, small = made.filter(o => Math.max(...o.size) <= 1), big = made.filter(o => Math.max(...o.size) > 1);
  const maker = { astra: 'Astra + Blender', meshy: 'Meshy' };
  const current = o => ['png', 'jpg', 'webp'].map(e => `art/${o.id}/now.${e}`).filter(existsSync).map(f => `<figure><img src="${image(f)}" alt="${esc(o.name)} in the game today"><figcaption>today</figcaption></figure>`).join('');
  const card = o => `<article id="${o.id}"><div class="pictures">${current(o)}${o.pictures.length ? o.pictures.map(f => `<figure class="${o.log.approved?.picture === f ? 'picked' : ''}"><img src="${image(`art/${o.id}/pictures/${f}`)}" alt="${esc(o.name)}, picture ${esc(basename(f, extname(f)))}"><figcaption>${esc(basename(f, extname(f)))}</figcaption></figure>`).join('') : '<p class="none">No picture yet</p>'}</div>
<h3><b>${number.get(o.id)}</b> ${esc(o.name)}</h3><p>${esc(o.design)}</p><dl><dt>In the game</dt><dd>${esc(o.why)}</dd><dt>Size</dt><dd>${size3(o.size)}${o.copies > 1 ? `, ${o.copies} copies` : ''}</dd>${o.parts?.length ? `<dt>Moves</dt><dd>${o.parts.map(p => `${esc(p.name)}: ${esc(p.moves)}`).join('<br>')}</dd>` : ''}${o.stays ? `<dt>Stays as is</dt><dd>${esc(o.stays)}</dd>` : ''}<dt>Made with</dt><dd>${maker[o.make]}. ${esc(o.because)}</dd></dl><p class="state">${esc(state(o))} <code>${o.id}</code></p></article>`;
  return `<!DOCTYPE html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${esc(list.game)} style sheet</title><style>
:root{color-scheme:light dark;--ink:#1d2327;--soft:#5d676d;--paper:#f6f5f2;--card:#fff;--line:#d9d7d0;--box:#b9c6cc}@media(prefers-color-scheme:dark){:root{--ink:#eceae4;--soft:#a5adb1;--paper:#16191b;--card:#202527;--line:#363c3f;--box:#4c5a61}}
body{margin:0;background:var(--paper);color:var(--ink);font:16px/1.5 system-ui,sans-serif}main{max-width:1180px;margin:auto;padding:32px 20px 64px}h1{font-size:2rem;margin:0 0 8px}h2{margin:40px 0 12px;font-size:1.25rem}.look{max-width:70ch;margin:0 0 16px}
.colors{display:flex;flex-wrap:wrap;gap:12px;padding:0;margin:0;list-style:none}.colors i{display:block;width:72px;height:40px;border-radius:6px;border:1px solid var(--line)}.colors li{font-size:.8rem;color:var(--soft)}
svg{display:block;width:100%;height:auto;margin-bottom:10px}svg text{font:600 15px system-ui,sans-serif;text-anchor:middle;fill:var(--ink)}svg .box{fill:var(--box)}svg .hand{fill:none;stroke:var(--soft);stroke-dasharray:4 3}svg line{stroke:var(--line)}
.cards{display:grid;grid-template-columns:repeat(auto-fill,minmax(310px,1fr));gap:18px}article{background:var(--card);border:1px solid var(--line);border-radius:10px;padding:16px;display:flex;flex-direction:column}article p{margin:0 0 10px}h3{margin:12px 0 6px;font-size:1.1rem}h3 b{display:inline-grid;place-items:center;min-width:1.7em;height:1.7em;border-radius:50%;background:var(--ink);color:var(--card);font-size:.85em;margin-right:4px}
.pictures{display:grid;grid-template-columns:repeat(auto-fit,minmax(120px,1fr));gap:8px}figure{margin:0;border-radius:6px;overflow:hidden;border:2px solid transparent}figure.picked{border-color:#1f9d55}img{width:100%;display:block;aspect-ratio:1;object-fit:contain;background:#e9e9e7}figcaption{text-align:center;font-weight:600}.none{display:grid;place-items:center;height:72px;border:1px dashed var(--line);border-radius:6px;color:var(--soft)}
dl{display:grid;grid-template-columns:auto 1fr;gap:4px 12px;margin:0 0 12px;font-size:.9rem}dt{color:var(--soft)}dd{margin:0}.state{margin:auto 0 0!important;color:var(--soft);font-size:.85rem}table{border-collapse:collapse;width:100%}td,th{text-align:left;padding:8px;border-bottom:1px solid var(--line);vertical-align:top}
</style><main><h1>${esc(list.game)} style sheet</h1><p class="look">${esc(list.look)}</p><ul class="colors">${Object.entries(list.palette).map(([name, hex]) => `<li><i style="background:${esc(hex)}"></i>${esc(name)}<br>${esc(hex)}</li>`).join('')}</ul>
<h2>How to answer</h2><p class="look">Say what to do with each number: yes, change something, or cut. Where there are several pictures, add the letter, such as "3b". ${esc(totals(all).join('. '))}.</p>
<h2>Real sizes, side by side</h2>${small.length ? strip([hand, ...small], 2) : ''}${big.length ? strip([hand, ...big], Math.max(8, ...big.map(o => o.size[0] * 1.3))) : ''}
<h2>To make</h2><div class="cards">${made.map(card).join('')}</div>${rest.length ? `<h2>Not to make</h2><table><tr><th></th><th>Object</th><th>What happens</th></tr>${rest.map(o => `<tr><td>${number.get(o.id)}</td><td>${esc(o.name)}</td><td>${o.make === 'keep' ? 'Stays as the game draws it' : 'Reuses another model'}. ${esc(o.because)}</td></tr>`).join('')}</table>` : ''}</main></html>\n`;
}

// ---- Commands
const [command, ...args] = process.argv.slice(2);
// One object per maker goes all the way first, because Astra and Meshy each have their own typical faults.
const firstOf = (list, make) => list.objects.find(o => o.make === make && !o.log.cut && o.log.accepted) ?? list.objects.find(o => o.make === make && !o.log.cut && latest(o)) ?? list.objects.find(o => o.make === make && !o.log.cut && o.log.approved);
const mayStart = (list, o) => { const first = firstOf(list, o.make); return !first || first.id === o.id || first.log.accepted ? null : first; };

if (command === 'init') {
  mkdirSync('art', { recursive: true });
  for (const [file, path] of [['objects.json', LIST], ['project.json', PROJECT]]) console.log(existsSync(path) ? `${path} exists, left alone` : (copyFileSync(join(assets, file), path), `${path} written`));
} else if (command === 'check' || command === 'sheet') {
  const all = load(), found = problems(all);
  if (found.length) stop(1, found.map(p => '- ' + p).join('\n'));
  if (command === 'sheet') writeFileSync(SHEET, sheet(all));
  console.log((command === 'sheet' ? `${SHEET} written. Show it to the user\n` : 'The list is complete\n') + totals(all).join('\n'));
} else if (command === 'approve') {
  const all = load(), [who, ...picks] = args, found = problems(all);
  if (!who || !picks.length) stop(2, 'Usage: approve "<who>" <id>[=picture]... or all');
  if (found.length) stop(1, found.map(p => '- ' + p).join('\n'));
  const wanted = picks[0] === 'all' ? all.list.objects.filter(o => !o.log.cut).map(o => [o.id]) : picks.map(p => p.split('='));
  for (const [id, letter] of wanted) {
    const o = find(all.list, id), match = o.pictures.filter(f => basename(f, extname(f)) === letter);
    if (letter && !match.length) stop(2, `${id} has no picture "${letter}". It has: ${o.pictures.join(', ') || 'none'}`);
    if (!letter && o.pictures.length > 1) stop(2, `${id} has ${o.pictures.length} pictures. Say which one, such as ${id}=${basename(o.pictures[0], extname(o.pictures[0]))}`);
    delete o.log.cut;
    o.log.approved = { by: who, at: now(), order: order(o), ...(o.pictures.length ? { picture: match[0] ?? o.pictures[0] } : {}) };
  }
  save(all.log);
  console.log(`${wanted.length} approved by ${who}`);
} else if (command === 'cut') {
  const { list, log } = load(), o = find(list, args[0]);
  if (!args[1]) stop(2, 'Say why, so it is not suggested again');
  o.log.cut = { why: args[1], at: now() };
  save(log);
  console.log(`${o.id} is cut`);
} else if (command === 'brief') {
  const all = load(), { list } = all, o = find(list, args[0]), s = state(o), first = mayStart(list, o), max = list.limits?.versions ?? 3;
  if (!isMade(o)) stop(2, `${o.id} needs no model: ${o.because}`);
  if (!['ready to make', 'to revise'].includes(s)) stop(2, `${o.id} is "${s}". ${/yes/.test(s) ? 'Show the sheet, and run approve after the user said yes' : 'To change it, add a note first'}`);
  if (first) stop(2, `Finish ${first.id} first. It is the trial object for ${MAKERS[o.make]}, and the user hasn't accepted it in the game yet`);
  if (tries(o) >= max) stop(3, `${o.id} had ${tries(o)} versions and still has notes. Ask the user: try the other maker, simplify the design, or keep the stand-in. A new yes starts a fresh count`);
  if (o.make === 'meshy' && all.log.spent.reduce((n, x) => n + x.credits, 0) >= (list.limits?.credits ?? 0)) stop(3, `The credit limit of ${list.limits?.credits ?? 0} is used up. Ask the user for an amount and put it in "limits.credits"`);
  mkdirSync(`art/${o.id}/source`, { recursive: true });
  const text = brief(all, o), path = `art/${o.id}/brief-v${(latest(o)?.version ?? 0) + 1}.md`;
  writeFileSync(path, text);
  console.log(`${text}\n(saved as ${path})`);
} else if (command === 'spend') {
  const { list, log } = load(), o = find(list, args[0]), credits = Number(args[1]);
  if (!(credits > 0)) stop(2, 'Usage: spend <id> <credits>');
  log.spent.push({ id: o.id, credits, at: now() });
  save(log);
  console.log(`${log.spent.reduce((n, s) => n + s.credits, 0)} of ${list.limits?.credits ?? 0} credits used`);
} else if (command === 'fit') {
  const { list, log } = load(), o = find(list, args[0]), file = args[1];
  if (!file || !existsSync(file)) stop(2, 'Usage: fit <id> <file.glb>');
  const m = read(file), bad = compare(o, m, list.palette), facts = `${size3(m.size)}, ${m.triangles} triangles, ${m.drawCalls} draw calls, ${Math.round(m.bytes / 1000)} KB`;
  if (bad.length) stop(1, `${o.id} does not fit: ${facts}\n${bad.map(b => '- ' + b).join('\n')}`);
  if (!['ready to make', 'to revise', 'made, not in the game'].includes(state(o))) stop(0, `It fits: ${facts}\nNot kept as a version, because ${o.id} is "${state(o)}"`);
  const version = (latest(o)?.version ?? 0) + 1, kept = `art/${o.id}/v${version}.glb`;
  mkdirSync(dirname(kept), { recursive: true });
  if (file !== kept) copyFileSync(file, kept);
  (o.log.versions ??= []).push({ version, file: kept, at: now(), triangles: m.triangles, drawCalls: m.drawCalls });
  save(log);
  console.log(`It fits: ${facts}\nKept as ${kept}. Open its pictures, put it in the game, then run: placed ${o.id} <picture>`);
} else if (command === 'placed') {
  const { list, log } = load(), o = find(list, args[0]);
  if (!latest(o)) stop(2, `${o.id} has no model yet`);
  if (!args[1] || !existsSync(args[1])) stop(2, 'Give a picture of it in the running game. A model can fail to load without anyone noticing');
  o.log.placed = { version: latest(o).version, picture: args[1], at: now() };
  save(log);
  console.log(`${o.id} v${latest(o).version} is in the game. Show the user the picture`);
} else if (command === 'note') {
  const { list, log } = load(), o = find(list, args[0]);
  if (!latest(o) || !args[1]) stop(2, 'Usage: note <id> "<text>", for an object that has a model');
  (o.log.notes ??= []).push({ version: latest(o).version, text: args[1], at: now() });
  delete o.log.accepted;
  save(log);
  console.log(`Noted for ${o.id} v${latest(o).version}. Run: brief ${o.id}`);
} else if (command === 'accept') {
  const { list, log } = load(), [who, ...ids] = args;
  if (!who || !ids.length) stop(2, 'Usage: accept "<who>" <id>...');
  for (const o of ids.map(id => find(list, id))) {
    if (state(o) !== 'waiting for the user in the game') stop(2, `${o.id} is "${state(o)}"`);
    o.log.accepted = { version: latest(o).version, by: who, at: now() };
  }
  save(log);
  console.log(`${ids.join(', ')} accepted by ${who}`);
} else if (command === 'next') {
  const all = load(), { list } = all, found = problems(all);
  if (found.length) stop(1, 'Finish the list:\n' + found.map(p => '- ' + p).join('\n'));
  for (const o of list.objects) console.log(`${state(o).padEnd(34)} ${o.id}${latest(o) ? ' v' + latest(o).version : ''}${openNotes(o).map(n => `\n${' '.repeat(35)}- ${n.text}`).join('')}`);
  const pick = s => list.objects.find(o => state(o) === s && !mayStart(list, o)), ids = s => list.objects.filter(o => state(o) === s).map(o => o.id);
  const asking = [...ids('waiting for a yes'), ...ids('changed since the yes')], waiting = ids('waiting for the user in the game');
  const todo = pick('to revise') ? `Revise it: brief ${pick('to revise').id}` : pick('made, not in the game') ? `Put ${pick('made, not in the game').id} in the game, then: placed ${pick('made, not in the game').id} <picture>`
    : pick('ready to make') ? `Make it: brief ${pick('ready to make').id}` : waiting.length ? `Ask the user about ${waiting.join(', ')}. Then accept, or note` : asking.length ? 'Write the sheet, show it to the user and wait for an answer' : 'ALL OBJECTS DONE';
  console.log('\nNow: ' + todo + (asking.length && !/sheet/.test(todo) ? `\nAlso still waiting for a yes: ${asking.join(', ')}` : ''));
} else stop(command ? 2 : 0, HELP);
