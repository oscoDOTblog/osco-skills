#!/usr/bin/env node
// Keeps an unattended MVP build honest: the approved brief can't change quietly, and a stage passes only when its checks do.
// Run from the game's root folder. Node 20+, no dependencies.
import { spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { isDeepStrictEqual } from 'node:util';

const HELP = `node mvp.mjs <command>
  init              copy the brief to mvp/brief.json
  approve "<who>"   freeze the brief after the user said yes
  next              where the build stands and what to do now (start here after a break)
  red <id>          run a new smoke before the feature exists. It has to fail
  check             run the current stage's checks on committed work
  cut <id> "<why>"  drop a must-have that is on the brief's cut list
  report            write mvp/REPORT.md for the headset test
Exit codes: 0 fine, 1 a check failed, 2 can't run, 3 stop trying and cut or hand over`;
const BRIEF = 'mvp/brief.json', LOG = 'mvp/log.json', NOTES = 'mvp/notes.md';
const json = path => JSON.parse(readFileSync(path, 'utf8'));
const save = log => writeFileSync(LOG, JSON.stringify(log, null, 2) + '\n');
const stop = (code, text) => { console.log(text); process.exit(code); };
const git = (...args) => spawnSync('git', args, { encoding: 'utf8' }).stdout.trim();
const now = () => new Date().toISOString();

function problems(brief) {
  const found = [], ids = (brief.must ?? []).map(m => m.id);
  for (const key of ['title', 'pitch', 'fun', 'look']) if (!brief[key]?.trim()) found.push(`"${key}" is empty`);
  if ((brief.loop ?? []).length < 3 || brief.loop.some(step => !step.trim())) found.push('"loop" needs at least 3 steps');
  if (ids.length < 1 || ids.length > 5) found.push('"must" needs 1 to 5 entries');
  if (new Set(ids).size !== ids.length || ids.some(id => !/^[a-z][a-z0-9-]*$/.test(id) || id === 'loop' || id === 'boot')) found.push('every "must" needs its own short lowercase id, not loop or boot');
  for (const m of brief.must ?? []) if (!m.do?.trim() || !m.see?.trim()) found.push(`"${m.id}" needs "do" (the player's action) and "see" (what the game then shows)`);
  if ((brief.cuts ?? []).some(id => !ids.includes(id))) found.push('"cuts" may only list ids from "must"');
  if (ids.length > 1 && !brief.cuts?.length) found.push('"cuts" needs the ids to drop first when time runs out');
  if (!(brief.limits?.attempts > 0 && brief.limits?.hours > 0)) found.push('"limits" needs attempts and hours');
  if (!brief.stages?.length || !brief.smoke) found.push('keep "stages" and "smoke" from the template');
  return found;
}
function load() {
  if (!existsSync(BRIEF)) stop(2, 'No brief yet. Run: init');
  const brief = json(BRIEF);
  if (!existsSync(LOG)) stop(2, 'The brief is not approved.\n' + (problems(brief).map(p => '- ' + p).join('\n') || 'It is complete. Show it to the user, then run: approve "<who>"'));
  const log = json(LOG);
  const changed = [...new Set([...Object.keys(brief), ...Object.keys(log.brief)])].filter(key => !isDeepStrictEqual(brief[key], log.brief[key]));
  if (changed.length) stop(2, `The brief changed after ${log.approvedBy} approved it: ${changed.join(', ')}. Put it back, or get a new yes and run approve again.`);
  return { brief, log, must: brief.must.filter(m => !log.cut.some(c => c.id === m.id)), stage: brief.stages.find(s => !log.passed[s.id]) };
}
const nextCut = ({ brief, must }) => brief.cuts.find(id => must.some(m => m.id === id));
const hoursLeft = ({ brief, log }) => brief.limits.hours - (Date.now() - Date.parse(log.approvedAt)) / 36e5;

// A check is a shell command, smoke:<name>, smoke:* (every must-have), file:<path> or size:<folder><<MB>.
function expand(check, must) {
  if (check === 'smoke:*') return must.map(m => 'smoke:' + m.id);
  return [check];
}
const smokeFile = id => `scripts/smoke-${id}.mjs`;
const bytes = folder => readdirSync(folder, { recursive: true, withFileTypes: true }).reduce((sum, f) => sum + (f.isFile() ? statSync(`${f.parentPath ?? f.path}/${f.name}`).size : 0), 0);
function run(check, { brief, log }) {
  const [, kind, rest] = check.match(/^(smoke|file|size):(.+)$/) ?? [];
  if (kind === 'file') {
    const text = existsSync(rest) ? readFileSync(rest, 'utf8').trim() : '';
    return { code: text.length > 80 ? 0 : 1, output: text.length > 80 ? '' : `${rest} is missing or almost empty` };
  }
  if (kind === 'size') {
    const [folder, limit] = rest.split('<');
    if (!existsSync(folder)) return { code: 2, output: folder + ' does not exist' };
    const mb = bytes(folder) / 1e6;
    return { code: mb <= Number(limit) ? 0 : 1, output: `${folder} is ${mb.toFixed(1)} MB, limit ${limit} MB` };
  }
  if (kind === 'smoke' && !existsSync(smokeFile(rest))) return { code: 1, output: smokeFile(rest) + ' does not exist' };
  if (kind === 'smoke' && brief.must.some(m => m.id === rest) && !log.red[rest]) return { code: 1, output: `Never seen failing. Before building it, run: red ${rest}` };
  const result = spawnSync(kind === 'smoke' ? `${brief.smoke} ${smokeFile(rest)}` : check, { shell: true, encoding: 'utf8', timeout: 9e5, maxBuffer: 64e6 });
  const output = (result.stdout + result.stderr).trim();
  // Only a FAIL line from the smoke is a failed check. A missing GPU or server also exits 1.
  const broke = kind === 'smoke' && result.status === 1 && !/^FAIL {2}/m.test(output);
  return { code: broke ? 2 : result.status ?? 2, output };
}

const commands = {
  init() {
    if (existsSync(BRIEF)) stop(2, BRIEF + ' already exists');
    mkdirSync('mvp', { recursive: true });
    copyFileSync(new URL('../assets/brief.json', import.meta.url), BRIEF);
    writeFileSync(NOTES, '# Notes\n\n## Decided without asking\n\n## Parked for the user\n\n');
    stop(0, 'Fill in ' + BRIEF);
  },
  approve(...words) {
    const who = words.join(' ').trim();
    if (!who) stop(2, 'Say who approved it');
    if (!existsSync(BRIEF)) stop(2, 'No brief yet. Run: init');
    const brief = json(BRIEF), found = problems(brief);
    if (found.length) stop(2, found.map(p => '- ' + p).join('\n'));
    const old = existsSync(LOG) ? json(LOG) : {};
    // A new brief means new acceptance: earlier passes no longer count, but smokes already seen failing do.
    save({ approvedBy: who, approvedAt: now(), brief, passed: {}, fails: {}, red: old.red ?? {}, cut: [] });
    stop(0, `Approved by ${who}. Now run: next`);
  },
  next() {
    const state = load(), { brief, log, must, stage } = state;
    console.log(`${brief.title}: ${Object.keys(log.passed).length} of ${brief.stages.length} stages passed, ${Math.max(0, hoursLeft(state)).toFixed(1)} h left`);
    for (const m of must) console.log(`- ${m.id}: ${m.do} -> ${m.see}`);
    for (const c of log.cut) console.log(`- ${c.id}: CUT, ${c.why}`);
    if (!stage) stop(0, existsSync('mvp/REPORT.md') ? 'READY FOR THE HEADSET. See mvp/REPORT.md' : 'All stages passed. Run: report');
    console.log(`Now: ${stage.id}. ${stage.goal}`);
    for (const check of stage.checks.flatMap(c => expand(c, must))) console.log(`  [ ] ${check}${log.fails[check] ? `   failed ${log.fails[check]} of ${brief.limits.attempts}` : ''}`);
    if (hoursLeft(state) <= 0) console.log(`Time is up. Add nothing new. ${nextCut(state) ? `Cut what does not pass, "${nextCut(state)}" first, then finish` : 'Finish'} the remaining stages with what works.`);
  },
  red(id) {
    const { brief, log, must } = load();
    if (!must.some(m => m.id === id)) stop(2, `"${id}" is not an open must-have`);
    if (!log.passed.loop) stop(2, 'Pass the loop stage first. Until then every smoke fails at the same first step, which proves nothing.');
    if (!existsSync(smokeFile(id))) stop(2, smokeFile(id) + ' does not exist');
    const result = run('smoke:' + id, { brief, log: { red: { [id]: true } } });
    console.log(result.output.slice(-3000));
    if (result.code === 0) stop(1, `It passes already, so it proves nothing. Make it check what "${id}" says the player sees. If the core loop covers that, it isn't a separate must-have.`);
    if (result.code !== 1) stop(2, 'It broke instead of failing a check. Fix the smoke or the emulator first.');
    const saw = result.output.match(/^FAIL {2}.*/m)[0];
    log.red[id] = { saw: saw.slice(0, 300), commit: git('rev-parse', '--short', 'HEAD'), at: now() }; save(log);
    stop(0, `Seen failing. If that FAIL line is about "${id}" itself, build it now. If it is an earlier step, fix the smoke and run red again.`);
  },
  check() {
    const state = load(), { brief, log, must, stage } = state;
    if (!stage) stop(0, 'All stages passed. Run: report');
    const dirty = git('status', '--porcelain', '--', '.', ':!mvp');
    if (!git('rev-parse', '--verify', '-q', 'HEAD') || dirty) stop(2, 'Commit first, so the result belongs to a version:\n' + dirty);
    mkdirSync('mvp/logs', { recursive: true });
    writeFileSync('mvp/logs/.gitignore', '*\n');
    for (const check of stage.checks.flatMap(c => expand(c, must))) {
      const { code, output } = run(check, state);
      writeFileSync(`mvp/logs/${stage.id}-${check.replace(/[^a-z0-9]+/gi, '-').slice(0, 60)}.txt`, output + '\n');
      console.log(`${code === 0 ? 'ok   ' : code === 1 ? 'FAIL ' : 'BROKE'} ${check}`);
      if (code === 0) { delete log.fails[check]; continue; }
      const failed = log.fails[check] = (log.fails[check] ?? 0) + 1; save(log);
      console.log(output.slice(-3000));
      if (failed < brief.limits.attempts) stop(1, `Attempt ${failed} of ${brief.limits.attempts}. Find the cause before changing code.`);
      const id = check.replace('smoke:', '');
      if (code === 1 && check.startsWith('smoke:') && brief.cuts.includes(id)) stop(3, `Attempt ${failed}: stop here. "${id}" is on the cut list. Build a simpler version that still does what the brief says, or cut it.`);
      stop(3, `Attempt ${failed}: stop here. This can't be cut. Try one clearly different approach. If that fails too, write the cause in ${NOTES} under Parked and hand over the last version that passed.`);
    }
    log.passed[stage.id] = { commit: git('rev-parse', '--short', 'HEAD'), at: now() }; save(log);
    stop(0, `Stage "${stage.id}" passed at ${log.passed[stage.id].commit}. Run: next`);
  },
  cut(id, ...rest) {
    const { brief, log, must } = load(), why = rest.join(' ');
    if (!brief.cuts.includes(id) || !must.some(m => m.id === id)) stop(2, `Only these can be cut: ${brief.cuts.filter(c => must.some(m => m.id === c)).join(', ') || 'nothing left'}`);
    if (!why) stop(2, 'Say why');
    if (must.length === 1) stop(3, 'One must-have has to stay. Hand over the last version that passed.');
    log.cut.push({ id, why, at: now() }); delete log.fails['smoke:' + id]; save(log);
    stop(0, `Cut "${id}". Remove its unfinished parts from the game, so the player doesn't find them.`);
  },
  report() {
    const { brief, log, must, stage } = load();
    const read = path => existsSync(path) ? readFileSync(path, 'utf8').trim() : '';
    const notes = read(NOTES).replace(/^# .*\n+/, '').replace(/^## /gm, '### ');
    const lines = [`# ${brief.title}`, '', brief.pitch, '',
      stage ? `**Not finished.** It stopped at "${stage.id}".` : '**Every stage passed in the emulator.** Nobody has played it on a headset yet.', '',
      '## Play it', '', '<!-- Address or commands to open it on the headset -->', '',
      '## Headset test, about 10 minutes', '', `Play twice without help, ${brief.player.posture}, with ${brief.player.input.join(' and ')}. Say what you expect before each action.`, '',
      '| Question | Answer |', '| --- | --- |',
      '| What did you try first, and was it the right thing? | |',
      '| Could you reach and read everything without leaning? | |',
      '| Did anything float, clip, or sit at the wrong height? | |',
      '| Did each hand grab, use and let go every time, also after a menu? | |',
      '| Did it stay smooth and comfortable? | |',
      `| Was this true: "${brief.fun}" | |`,
      '| Play again, change one thing, or drop the idea? | |', '',
      '## What works', '', '| Must-have | Player does | Player sees | Smoke |', '| --- | --- | --- | --- |',
      ...must.map(m => `| ${m.id} | ${m.do} | ${m.see} | ${log.passed.game ? 'passed' : 'not proven'} |`),
      ...log.cut.map(c => `| ${c.id} | | Cut: ${c.why} | |`), '',
      '## Stages', '', ...brief.stages.map(s => `- ${s.id}: ${log.passed[s.id] ? 'passed at ' + log.passed[s.id].commit : 'not passed'}`), '',
      '## Notes', '', notes, ''];
    if (existsSync('mvp/REPORT.md')) stop(2, 'mvp/REPORT.md already exists. Move it first');
    writeFileSync('mvp/REPORT.md', lines.join('\n'));
    stop(0, 'Wrote mvp/REPORT.md. Fill in "Play it", then hand over.');
  },
};
const [command, ...args] = process.argv.slice(2);
if (!commands[command]) stop(command === undefined || command === 'help' ? 0 : 2, HELP);
commands[command](...args);
