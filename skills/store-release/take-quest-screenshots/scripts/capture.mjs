#!/usr/bin/env node
// Take store screenshots and trailer clips from the IWSDK emulator.
// Usage (from the IWSDK project): node capture.mjs shots.json --out media [--only a,b] [--force]
//        node capture.mjs check FOLDER     check five finished screenshots from any source
// take-quest-screenshots and make-quest-trailer each carry this file so they install alone. Keep the copies identical.
// Needs Node 20+, a running `iwsdk dev up` session, and ffmpeg for clips.
import { spawn, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { once } from 'node:events';
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { createInterface } from 'node:readline';
import { parseArgs } from 'node:util';

const SIZE = [2560, 1440];
const DEVICES = ['headset', 'controller-left', 'controller-right', 'hand-left', 'hand-right'];
const PRESS_SECONDS = 0.15;
const sleep = (s) => new Promise((r) => setTimeout(r, s * 1000));
class ShotError extends Error {}
const fail = (message) => { throw new ShotError(message); };

/* ---------- shot list ---------- */

const isNum = (n) => typeof n === 'number' && Number.isFinite(n);
const isVec = (v) => Array.isArray(v) && v.length === 3 && v.every(isNum);
const onlyKeys = (obj, allowed, where) => {
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) fail(`${where} must be an object`);
  const extra = Object.keys(obj).filter((k) => !allowed.includes(k));
  if (extra.length) fail(`${where}: unknown key ${extra.join(', ')}. Use: ${allowed.join(', ')}`);
};

function readShots(file) {
  let data;
  try { data = JSON.parse(readFileSync(file, 'utf8')); } catch (e) { fail(`Can't read ${file}: ${e.message}`); }
  onlyKeys(data, ['fps', 'settle', 'shots'], 'shot list');
  const { fps = 30, settle = 3, shots } = data;
  if (![24, 25, 30, 50, 60].includes(fps)) fail('fps must be 24, 25, 30, 50 or 60');
  if (!isNum(settle) || settle < 0) fail('settle must be 0 or more seconds');
  if (!Array.isArray(shots) || !shots.length) fail('The shot list has no shots');
  const names = new Set();
  for (const shot of shots) {
    const at = `shot "${shot?.name}"`;
    onlyKeys(shot, ['name', 'at', 'seconds', 'setup', 'keys', 'actions', 'continue'], at);
    if (!/^[a-z0-9][a-z0-9-]*$/.test(shot.name ?? '')) fail(`${at}: name must use lowercase letters, digits and dashes`);
    if (names.has(shot.name)) fail(`${at}: name is used twice`);
    names.add(shot.name);
    if ('at' in shot && 'seconds' in shot) fail(`${at}: use "at" for a screenshot or "seconds" for a clip, not both`);
    if ('at' in shot && (!isNum(shot.at) || shot.at < 0)) fail(`${at}: at must be 0 or more`);
    if ('seconds' in shot && (!isNum(shot.seconds) || shot.seconds <= 0 || shot.seconds > 60)) fail(`${at}: seconds must be over 0 and at most 60`);
    for (const list of ['setup', 'keys', 'actions']) if (shot[list] !== undefined && !Array.isArray(shot[list])) fail(`${at}: ${list} must be a list`);
    for (const step of shot.setup ?? []) {
      onlyKeys(step, ['run', 'wait', 'set', 'tool', 'args'], `${at} setup`);
      if (['run', 'wait', 'set', 'tool'].filter((k) => k in step).length !== 1) fail(`${at}: each setup step needs one of run, wait, set or tool`);
      for (const k of ['run', 'wait']) if (k in step && (!isNum(step[k]) || step[k] < 0)) fail(`${at}: ${k} must be 0 or more seconds`);
      if (step.set) checkSet(step.set, at);
    }
    let last = -1;
    for (const key of shot.keys ?? []) {
      onlyKeys(key, ['t', ...DEVICES], `${at} keys`);
      if (!isNum(key.t) || key.t < 0 || key.t <= last) fail(`${at}: key times must start at 0 or later and increase`);
      last = key.t;
      for (const d of DEVICES) if (key[d]) {
        onlyKeys(key[d], ['position', 'lookAt'], `${at} ${d}`);
        if (!isVec(key[d].position) || !isVec(key[d].lookAt)) fail(`${at}: ${d} needs position and lookAt, each [x, y, z]`);
      }
    }
    for (const a of shot.actions ?? []) {
      onlyKeys(a, ['t', 'press', 'set', 'tool', 'args'], `${at} actions`);
      if (!isNum(a.t) || a.t < 0) fail(`${at}: each action needs a time t`);
      if (['press', 'set', 'tool'].filter((k) => k in a).length !== 1) fail(`${at}: each action needs one of press, set or tool`);
      if (a.press && !DEVICES.slice(1).includes(a.press)) fail(`${at}: press must be one of ${DEVICES.slice(1).join(', ')}`);
      if (a.set) checkSet(a.set, at);
    }
  }
  return { fps, settle, shots };
}

function checkSet(set, at) {
  onlyKeys(set, ['component', 'field', 'value', 'name'], `${at} set`);
  if (!set.component || !set.field || !('value' in set)) fail(`${at}: set needs component, field and value`);
}

/* ---------- motion ---------- */

// Smooth curve through the keys that never overshoots and eases in and out.
function curve(times, values, t) {
  const n = times.length;
  if (t <= times[0]) return values[0];
  if (t >= times[n - 1]) return values[n - 1];
  const i = times.findIndex((x) => x > t) - 1;
  const slope = (k) => (values[k + 1] - values[k]) / (times[k + 1] - times[k]);
  const tangent = (k) => {
    if (k === 0 || k === n - 1) return 0;
    const a = slope(k - 1), b = slope(k);
    return a * b <= 0 ? 0 : (2 * a * b) / (a + b);
  };
  const h = times[i + 1] - times[i], u = (t - times[i]) / h, u2 = u * u, u3 = u2 * u;
  return (2 * u3 - 3 * u2 + 1) * values[i] + (u3 - 2 * u2 + u) * h * tangent(i)
    + (3 * u2 - 2 * u3) * values[i + 1] + (u3 - u2) * h * tangent(i + 1);
}

function pose(keys, device, t) {
  const own = keys.filter((k) => k[device]);
  if (!own.length) return null;
  const times = own.map((k) => k.t);
  const at = (field) => [0, 1, 2].map((i) => curve(times, own.map((k) => k[device][field][i]), t));
  const p = at('position'), l = at('lookAt');
  const [dx, dy, dz] = l.map((v, i) => v - p[i]);
  if (Math.hypot(dx, dy, dz) < 1e-6) fail(`${device}: position and lookAt meet at ${t.toFixed(2)}s`);
  const yaw = Math.atan2(-dx, -dz) / 2, pitch = Math.atan2(dy, Math.hypot(dx, dz)) / 2;
  const [cy, sy, cp, sp] = [Math.cos(yaw), Math.sin(yaw), Math.cos(pitch), Math.sin(pitch)];
  return {
    device,
    position: { x: p[0], y: p[1], z: p[2] },
    orientation: { x: cy * sp, y: sy * cp, z: -sy * sp, w: cy * cp },
  };
}

/* ---------- emulator ---------- */

class Emulator {
  static async open(project) {
    const dir = join(project, 'node_modules/@iwsdk/cli');
    if (!existsSync(join(dir, 'package.json'))) fail(`No IWSDK CLI in ${project}. Run this from the IWSDK project, or pass --project.`);
    const { bin } = JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8'));
    const emu = new Emulator();
    emu.waiting = new Map();
    emu.id = 0;
    emu.child = spawn(process.execPath, [join(dir, typeof bin === 'string' ? bin : bin.iwsdk), 'mcp', 'stdio'], { cwd: project, stdio: ['pipe', 'pipe', 'inherit'] });
    emu.child.on('exit', () => {
      for (const { reject } of emu.waiting.values()) reject(new ShotError('The IWSDK connection closed'));
      emu.waiting.clear();
    });
    createInterface({ input: emu.child.stdout }).on('line', (line) => {
      let msg;
      try { msg = JSON.parse(line); } catch { return; }
      const job = emu.waiting.get(msg.id);
      if (job) { emu.waiting.delete(msg.id); clearTimeout(job.timer); job.resolve(msg); }
    });
    await emu.request('initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'quest-store-capture', version: '1' } });
    emu.child.stdin.write('{"jsonrpc":"2.0","method":"notifications/initialized"}\n');
    return emu;
  }

  request(method, params) {
    return new Promise((resolve, reject) => {
      const id = ++this.id;
      const timer = setTimeout(() => { this.waiting.delete(id); reject(new ShotError(`${params.name ?? method} took over two minutes`)); }, 120_000);
      this.waiting.set(id, { resolve, reject, timer });
      this.child.stdin.write(`${JSON.stringify({ jsonrpc: '2.0', id, method, params })}\n`);
    });
  }

  async call(name, args = {}) {
    const { result, error } = await this.request('tools/call', { name, arguments: args });
    const text = result?.content?.find((c) => c.type === 'text')?.text ?? '';
    if (error || result?.isError) fail(`${name}: ${error?.message ?? text}`);
    try { return JSON.parse(text); } catch { return text; }
  }

  // Loading a page briefly drops the connection, so keep asking until XR is active.
  async enterXr() {
    const deadline = Date.now() + 60_000;
    let problem = 'no session was offered';
    while (Date.now() < deadline) {
      try {
        const status = await this.call('xr_get_session_status');
        if (status.sessionActive) return;
        if (status.sessionOffered) await this.call('xr_accept_session');
      } catch (e) { problem = e.message; }
      await sleep(0.5);
    }
    fail(`Couldn't enter XR within a minute: ${problem}`);
  }

  async step(seconds, fps) {
    for (let left = Math.round(seconds * fps); left > 0; left -= 120) {
      await this.call('ecs_step', { count: Math.min(left, 120), delta: 1 / fps });
    }
  }

  async set({ component, field, value, name }) {
    const { entities } = await this.call('ecs_find_entities', { withComponents: [component], ...(name ? { namePattern: name } : {}) });
    if (entities.length !== 1) fail(`set ${component}.${field}: found ${entities.length} matching entities, need exactly one. Add "name" to pick it.`);
    await this.call('ecs_set_component', { entityIndex: entities[0].entityIndex, componentId: component, field, value });
  }

  async frame(options) {
    const shot = await this.call('browser_screenshot', options);
    const bytes = readFileSync(shot.screenshotPath);
    rmSync(shot.screenshotPath, { force: true });
    if (shot.width !== SIZE[0] || shot.height !== SIZE[1]) {
      fail(`The emulator is drawing ${shot.width}x${shot.height}. Restart it at store size:\n`
        + `npx iwsdk dev restart --ai-mode agent --screenshot-width ${SIZE[0]} --screenshot-height ${SIZE[1]}`);
    }
    return bytes;
  }
}

/* ---------- capture ---------- */

// 24-bit PNG means 8 bits per channel, RGB, no alpha.
function pngProblem(bytes) {
  if (bytes.length < 33 || bytes.toString('latin1', 1, 4) !== 'PNG') return 'is not a PNG';
  const [w, h, depth, type] = [bytes.readUInt32BE(16), bytes.readUInt32BE(20), bytes[24], bytes[25]];
  if (w !== SIZE[0] || h !== SIZE[1]) return `is ${w}x${h}`;
  return depth === 8 && type === 2 ? null : 'is not a 24-bit RGB PNG';
}

const hashOf = (bytes) => createHash('sha256').update(bytes).digest('hex');

function checkFolder(folder) {
  const names = readdirSync(folder).filter((n) => /\.(png|jpe?g|webp)$/i.test(n)).sort();
  const seen = new Map();
  let bad = 0;
  for (const name of names) {
    const bytes = readFileSync(join(folder, name));
    const twin = seen.get(hashOf(bytes));
    const problem = pngProblem(bytes) ?? (twin && `is the same as ${twin}`);
    seen.set(hashOf(bytes), name);
    bad += problem ? 1 : 0;
    console.log(problem ? `FAIL  ${name} ${problem}` : `ok    ${name}`);
  }
  if (names.length !== 5) { bad++; console.log(`FAIL  ${names.length} screenshots, the store asks for 5`); }
  return bad ? 1 : 0;
}

async function perform(emu, step) {
  if (step.set) return emu.set(step.set);
  return emu.call(step.tool, step.args ?? {});
}

async function capture(emu, shot, { fps, settle }, out) {
  if (!shot.continue) {
    await emu.call('browser_reload_page');
    await sleep(1);
  }
  await emu.enterXr();
  if (!shot.continue) await sleep(settle);
  await emu.call('ecs_pause');
  const keys = shot.keys ?? [];
  const moving = DEVICES.filter((d) => keys.some((k) => k[d]));
  const place = async (t) => { for (const d of moving) await emu.call('xr_set_transform', pose(keys, d, t)); };
  await place(0);
  for (const step of shot.setup ?? []) {
    if ('wait' in step) await sleep(step.wait);
    else if ('run' in step) await emu.step(step.run, fps);
    else await perform(emu, step);
  }

  const events = (shot.actions ?? []).flatMap((a) => a.press
    ? [{ t: a.t, value: 1 }, { t: a.t + PRESS_SECONDS, value: 0 }].map((e) => ({ t: e.t, tool: 'xr_set_select_value', args: { device: a.press, value: e.value } }))
    : [a]).sort((a, b) => a.t - b.t);
  const clip = 'seconds' in shot;
  const frames = Math.max(1, Math.round((clip ? shot.seconds : shot.at ?? 0) * fps) + (clip ? 0 : 1));
  const file = join(out, clip ? 'clips' : 'screenshots', `${shot.name}.${clip ? 'mp4' : 'png'}`);
  const partial = `${file}.partial`;
  let ffmpeg, closed;
  if (clip) {
    ffmpeg = spawn('ffmpeg', ['-v', 'error', '-y', '-f', 'image2pipe', '-c:v', 'mjpeg', '-framerate', String(fps), '-i', '-',
      '-vf', 'scale=out_color_matrix=bt709:out_range=tv,format=yuv420p', '-c:v', 'libx264', '-preset', 'medium', '-crf', '14',
      '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-color_range', 'tv',
      '-movflags', '+faststart', '-f', 'mp4', partial], { stdio: ['pipe', 'ignore', 'inherit'] });
    closed = once(ffmpeg, 'close');
    ffmpeg.stdin.on('error', () => {});
  }
  try {
    for (let i = 0; i < frames; i++) {
      const t = i / fps;
      await place(t);
      while (events.length && events[0].t <= t + 1e-6) await perform(emu, events.shift());
      await emu.call('ecs_step', { count: 1, delta: 1 / fps });
      if (clip) {
        if (!ffmpeg.stdin.write(await emu.frame({ format: 'jpeg', quality: 96 }))) await Promise.race([once(ffmpeg.stdin, 'drain'), closed]);
        if (ffmpeg.exitCode !== null) fail(`${shot.name}: ffmpeg stopped`);
        if (i % fps === fps - 1) process.stdout.write(`      ${shot.name}: ${(i + 1) / fps}s of ${shot.seconds}s\n`);
      }
    }
    if (clip) {
      ffmpeg.stdin.end();
      const [code] = await closed;
      if (code !== 0) fail(`${shot.name}: ffmpeg failed`);
      renameSync(partial, file);
      const seconds = frames / fps;
      spawnSync('ffmpeg', ['-v', 'error', '-y', '-i', file, '-vf', `fps=${6 / seconds},scale=640:-2,tile=3x2`, '-frames:v', '1', '-update', '1', join(out, 'clips', `${shot.name}-review.jpg`)]);
      console.log(`ok    ${file} (${seconds}s at ${fps}fps)`);
    } else {
      const bytes = await emu.frame({ format: 'png' });
      const problem = pngProblem(bytes);
      if (problem) fail(`${shot.name}: the capture ${problem}`);
      writeFileSync(file, bytes);
      console.log(`ok    ${file}`);
      return { name: shot.name, hash: hashOf(bytes) };
    }
  } finally {
    // Never leave a trigger held, a half-written clip or a paused game behind.
    if (ffmpeg && ffmpeg.exitCode === null) { ffmpeg.stdin.destroy(); ffmpeg.kill(); }
    rmSync(partial, { force: true });
    for (const e of events) if (e.args?.value === 0) await perform(emu, e).catch(() => {});
    await emu.call('ecs_resume').catch(() => {});
  }
}

async function main() {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      out: { type: 'string' }, only: { type: 'string' }, project: { type: 'string', default: '.' },
      force: { type: 'boolean' }, help: { type: 'boolean', short: 'h' },
    },
  });
  if (positionals[0] === 'check' && positionals.length === 2) return checkFolder(positionals[1]);
  if (values.help || positionals.length !== 1 || !values.out) {
    console.log('Usage: node capture.mjs shots.json --out DIR [--only name,name] [--project DIR] [--force]\n       node capture.mjs check DIR');
    return values.help ? 0 : 2;
  }
  const list = readShots(positionals[0]);
  const only = values.only?.split(',').map((s) => s.trim()).filter(Boolean);
  const unknown = only?.filter((n) => !list.shots.some((s) => s.name === n));
  if (unknown?.length) fail(`No shot called ${unknown.join(', ')}`);
  const shots = only ? list.shots.filter((s) => only.includes(s.name)) : list.shots;
  const out = resolve(values.out);
  const fileOf = (s) => join(out, 'seconds' in s ? `clips/${s.name}.mp4` : `screenshots/${s.name}.png`);
  const taken = shots.map(fileOf).filter(existsSync);
  if (taken.length && !values.force) fail(`Already there:\n${taken.join('\n')}\nPass --force to replace, or choose another --out.`);
  if (shots.some((s) => 'seconds' in s) && spawnSync('ffmpeg', ['-version']).error) fail('Clips need ffmpeg. Install it first.');
  for (const s of shots) mkdirSync(join(fileOf(s), '..'), { recursive: true });

  const emu = await Emulator.open(resolve(values.project));
  const stills = [];
  try {
    for (const shot of shots) {
      const still = await capture(emu, shot, list, out);
      if (still) stills.push(still);
    }
  } finally { emu.child.kill(); }
  for (const [i, a] of stills.entries()) for (const b of stills.slice(i + 1)) if (a.hash === b.hash) console.log(`note  ${a.name} and ${b.name} are identical`);
  const count = list.shots.filter((s) => !('seconds' in s)).length;
  if (count && count !== 5) console.log(`note  Screenshots in the list: ${count}. The store asks for 5.`);
  return 0;
}

main().then((code) => { process.exitCode = code; }, (e) => {
  console.error(e instanceof ShotError || e.code?.startsWith?.('ERR_PARSE_ARGS') ? e.message : e);
  process.exitCode = 1;
});
