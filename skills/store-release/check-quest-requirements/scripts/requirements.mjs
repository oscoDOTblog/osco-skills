#!/usr/bin/env node
// Keeps Meta's store requirements next to the game, with proof for each. Run from the game's root. Node 20+, no dependencies.
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { extname, join } from 'node:path';

const HELP = `node requirements.mjs <command>
  init <feature>...        start store/requirements.json. Features this game has: hands, online, ads, streamed, "content from players", "mixed reality"
  scan [dist]              look through the code and the production build for what reviews tend to catch
  next [build|release|listing]  what is still open, most often failed first
  pass <id> "<proof>"      it was checked. Say what was done, on which device and version
  fail <id> "<what>"       it was checked and doesn't hold
  skip <id> "<why>"        it doesn't apply, or a recommendation is left out on purpose
  report                   write store/REQUIREMENTS.md
Exit codes: 0 nothing open, 1 something is open, 2 can't run`;
const FILE = 'store/requirements.json', REPORT = 'store/REQUIREMENTS.md';
const stop = (code, text) => { console.log(text); process.exit(code); };
const git = (...args) => spawnSync('git', args, { encoding: 'utf8' }).stdout.trim();
const head = () => git('rev-parse', '--short', 'HEAD');
const load = () => existsSync(FILE) ? JSON.parse(readFileSync(FILE, 'utf8')) : stop(2, 'Run: init <feature>...');
const save = doc => writeFileSync(FILE, JSON.stringify(doc, null, 2) + '\n');
const WHEN = { build: 'While building', release: 'On the installed app', listing: 'In the store listing' };

/** open, passed, failed, skipped, or "again" when the game changed after a check that every release needs. */
function state(r) {
  if (!r.result) return 'open';
  if (r.result.is !== 'passed') return r.result.is;
  return r.again && git('diff', '--name-only', r.result.commit, 'HEAD', '--', '.', ':!store', ':!docs', ':!playtest', ':!*.md') ? 'again' : 'passed';
}
const isOpen = r => ['open', 'failed', 'again'].includes(state(r));

function* files(folder, types) {
  if (!existsSync(folder)) return;
  for (const f of readdirSync(folder, { recursive: true, withFileTypes: true })) {
    const path = join(f.parentPath ?? f.path, f.name);
    if (f.isFile() && !/node_modules|(^|\/)\.git\//.test(path) && (!types || types.includes(extname(path)))) yield path;
  }
}
function scan(dist) {
  const found = [], tell = (id, text) => found.push([id, text]);
  const code = [...files('src', ['.ts', '.js', '.tsx', '.jsx', '.mjs']), ...['index.html'].filter(existsSync)].map(path => ({ path, text: readFileSync(path, 'utf8') }));
  const where = pattern => code.filter(f => pattern.test(f.text)).map(f => f.path), list = paths => paths.slice(0, 3).join(', ') + (paths.length > 3 ? ` and ${paths.length - 3} more` : '');
  if (!code.length) stop(2, 'No src folder here');
  const config = existsSync('iwsdk.config.json') ? JSON.parse(readFileSync('iwsdk.config.json', 'utf8')) : {}, hands = config.world?.xr?.features?.handTracking;

  const pause = where(/visibilitychange|visibilityState|visible-blurred/);
  tell('Functional.2', pause.length ? `Reacts to being hidden in ${list(pause)}. Check that time, movement and sound all stop` : 'Nothing in src reacts to the Meta menu or the headset coming off (visibilitychange, or the XR session\'s visibilityState). The framework may pause drawing, but not your timers');
  const saving = where(/localStorage|indexedDB/);
  tell('Functional.4', saving.length ? `Saves in ${list(saving)}. Saves belong to the web address, so moving the game to another one loses them` : 'Saves nothing. Fine for a short game, but then no text may promise progress');
  const offline = [...files('public'), ...files(dist)].filter(p => /offline|(^|\/)sw\.js$|service-?worker/i.test(p)), hears = where(/navigator\.onLine|['"]offline['"]/);
  tell('Functional.7', offline.length || hears.length ? `Offline handling: ${list([...new Set([...offline, ...hears])])}. An immersive app never shows a flat page, so the notice has to start its own VR session` : 'No service worker, offline page or "offline" listener. A hosted game shows nothing without internet. See IWSDK\'s iwsdk-offline skill');
  if (hands !== undefined) tell('Security.2', hands ? 'Hand tracking is on. Declare hands as an input and test a full session with them' : 'Hand tracking is off in the game. Make sure the APK doesn\'t ask for it, because packaging tools can add the permission by themselves');
  const rate = where(/updateTargetFrameRate/);
  tell('Performance.1', rate.length ? `Asks for a frame rate in ${list(rate)}. Check that it is 72` : 'Nothing in src asks for a frame rate. The browser on Quest 2 then runs at 90, which is harder to hold than 72 (updateTargetFrameRate)');
  const brands = where(/\b(PlayStation|PSVR|PS VR|HTC|Vive|SteamVR|Valve Index|Pico)\b/i);
  if (brands.length) tell('Functional.6', `Other headset brands are named in ${list(brands)}. Fine in code, not on screen`);
  const trigger = code.filter(f => f.text.split('\n').some(l => /grab/i.test(l) && /trigger/i.test(l) && /(getButton|Pressed|Down|select|pointer)/.test(l))).map(f => f.path);
  if (trigger.length) tell('Input.2', `Grab and trigger appear together in ${list(trigger)}. Objects should be picked up with the grip`);
  // Comments and markup namespaces aren't requests.
  const hosts = new Map();
  for (const f of code) for (const [, host] of f.text.replace(/(^|\s)\/\/.*$|\/\*[\s\S]*?\*\//gm, '').matchAll(/['"`]https?:\/\/([a-z0-9.-]+\.[a-z]{2,})/gi)) if (!/w3\.org|example\.|localhost/.test(host)) hosts.set(host, f.path);
  tell('Privacy.1-5', hosts.size ? `Other addresses in the code: ${[...hosts].map(([h, p]) => `${h} (${p})`).join(', ')}. The privacy policy has to cover what is sent there` : 'No other web addresses in the code');
  const manifest = [...files('public'), ...files(dist)].find(p => /manifest\.(webmanifest|json)$/.test(p));
  if (!manifest) tell('Packaging.1-6', 'No web app manifest yet. See IWSDK\'s iwsdk-pwa-packaging skill');
  else {
    const sizes = (JSON.parse(readFileSync(manifest, 'utf8')).icons ?? []).map(i => i.sizes).join(' ');
    tell('Packaging.1-6', `${manifest}: icons ${sizes || 'missing'}${/512x512/.test(sizes) ? '' : ', and 512x512 is needed'}`);
  }
  if (existsSync(dist)) {
    const all = [...files(dist)].map(p => [p, statSync(p).size]).sort((a, b) => b[1] - a[1]), total = all.reduce((n, [, s]) => n + s, 0);
    tell('Performance.3', `${dist} is ${(total / 1e6).toFixed(1)} MB. Largest: ${all.slice(0, 3).map(([p, s]) => `${p} ${(s / 1e6).toFixed(1)}`).join(', ')}. Check that the game really loads them`);
    const notes = all.filter(([p]) => /\.(md|map|blend|psd)$|\.env/i.test(p)).map(([p]) => p);
    if (notes.length) tell('Packaging.1-6', `These probably shouldn't be public: ${list(notes)}`);
  } else tell('Performance.3', `No ${dist} folder. Build the production version and scan again`);
  return found;
}

const commands = {
  init(...has) {
    if (existsSync(FILE)) stop(2, FILE + ' already exists');
    const doc = JSON.parse(readFileSync(new URL('../assets/requirements.json', import.meta.url), 'utf8')), known = [...new Set(doc.requirements.map(r => r.if).filter(Boolean))];
    const unknown = has.filter(h => !known.includes(h));
    if (unknown.length) stop(2, `Unknown: ${unknown.join(', ')}. Use ${known.join(', ')}`);
    doc.features = has;
    doc.requirements = doc.requirements.filter(r => !r.if || has.includes(r.if));
    mkdirSync('store', { recursive: true });
    save(doc);
    stop(0, `${doc.requirements.length} requirements in ${FILE}. They were read from Meta's page on ${doc.read}. Open ${doc.source}, compare, and then run: scan`);
  },
  scan(dist = 'dist') {
    for (const [id, text] of scan(dist)) console.log(`${id.padEnd(16)} ${text}`);
    stop(0, '\nThese are leads, not results. Nothing passes until it was tried');
  },
  next(when) {
    const { requirements } = load(), open = requirements.filter(r => isOpen(r) && (!when || r.when === when));
    const rank = r => (state(r) === 'failed' ? 0 : 2) + (r.must ? 0 : 4) + (r.often ? 0 : 1);
    for (const w of Object.keys(WHEN)) {
      const rows = open.filter(r => r.when === w).sort((a, b) => rank(a) - rank(b));
      if (rows.length) console.log(`\n${WHEN[w]}`);
      for (const r of rows) console.log(`  ${r.id}${r.must ? '' : ' (recommended)'}${r.often ? ' (often failed)' : ''}${state(r) === 'again' ? ' (check again, the game changed)' : ''}: ${state(r) === 'failed' ? 'FAILED, ' + r.result.text : r.what}\n      ${r.proof}`);
    }
    const must = open.filter(r => r.must).length;
    stop(open.length ? 1 : 0, open.length ? `\n${must} required and ${open.length - must} recommended open` : 'Nothing open');
  },
  pass: (...a) => record('passed', a), fail: (...a) => record('failed', a), skip: (...a) => record('skipped', a),
  report() {
    const doc = load(), rows = doc.requirements, count = s => rows.filter(r => state(r) === s).length, cell = t => String(t ?? '').replaceAll('|', '/').replaceAll('\n', ' ');
    writeFileSync(REPORT, [`# Store requirements`, '', `Version ${head()}. ${count('passed')} passed, ${rows.filter(r => r.must && isOpen(r)).length} required still open. Compared with [Meta's page](${doc.source}), last read ${doc.read}.`, '',
      ...Object.keys(WHEN).flatMap(w => [`## ${WHEN[w]}`, '', '| | Requirement | State | Proof |', '| --- | --- | --- | --- |', ...rows.filter(r => r.when === w).map(r => `| ${r.id} | ${cell(r.what)}${r.must ? '' : ' (recommended)'} | ${state(r) === 'again' ? 'check again' : state(r)} | ${r.result ? `${cell(r.result.text)} (${r.result.commit}, ${r.result.at.slice(0, 10)})` : ''} |`), ''])].join('\n'));
    stop(rows.some(r => r.must && isOpen(r)) ? 1 : 0, `${REPORT} written. ${rows.filter(r => r.must && isOpen(r)).length} required still open`);
  },
};
function record(is, [id, ...words]) {
  const doc = load(), r = doc.requirements.find(r => r.id === id), text = words.join(' ').trim();
  if (!r) stop(2, `No requirement "${id}"`);
  if (text.length < 10) stop(2, is === 'skipped' ? 'Say why' : 'Say what was done, on which device and version');
  if (is === 'skipped' && r.must) console.log(`${id} is required. Skip it only if it can't apply to this game`);
  if (is === 'passed' && r.when === 'release' && !/quest|headset|dashboard/i.test(text)) stop(2, `${id} counts only on the installed app. Name the headset in the proof`);
  r.result = { is, text, commit: head(), at: new Date().toISOString() };
  save(doc);
  stop(0, `${id}: ${is}`);
}
const [command, ...args] = process.argv.slice(2);
if (!commands[command]) stop(command === undefined || command === 'help' ? 0 : 2, HELP);
commands[command](...args);
