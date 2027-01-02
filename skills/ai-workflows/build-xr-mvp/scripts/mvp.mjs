#!/usr/bin/env node
// Keeps an unattended MVP build honest: the approved brief can't change quietly, and a stage passes only when its checks do.
// Run from the game's root folder. Node 20+, no dependencies.
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { copyFileSync, cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { isDeepStrictEqual } from 'node:util';

const HELP = `node mvp.mjs <command>
  init              copy the brief to mvp/brief.json
  approve "<who>"   freeze the brief and mvp/plan.md after the user said yes
  handover <repo>   push the approved plan to an empty repository for the build agent.
                    Add --with-research only if that repository is private
  next              where the build stands and what to do now (start here after a break)
  red <id>          run a new smoke before the feature exists. It has to fail
  check             run the current stage's checks on committed work
  cut <id> "<why>"  drop a must-have that is on the brief's cut list
  site git <branch> use a Vercel project that builds every push to <branch>, made with Claude's Vercel connector
  site              or create the project with the Vercel CLI, while the user is there to sign in
  publish           put the last passed stage on the test site
  online <url>      record the site after a git publish, once you saw this version there without signing in
  report            write mvp/REPORT.md for the headset test
Exit codes: 0 fine, 1 a check failed, 2 can't run, 3 stop trying and cut or hand over`;
const BRIEF = 'mvp/brief.json', LOG = 'mvp/log.json', NOTES = 'mvp/notes.md', PLAN = 'mvp/plan.md', RESEARCH = 'mvp/research';
const json = path => JSON.parse(readFileSync(path, 'utf8'));
const SITE = /^([a-z0-9][a-z0-9-]*\/)?[a-z0-9][a-z0-9-]{0,80}$/;
const save = log => writeFileSync(LOG, JSON.stringify(log, null, 2) + '\n');
const stop = (code, text) => { console.log(text); process.exit(code); };
const git = (...args) => spawnSync('git', args, { encoding: 'utf8' }).stdout.trim();
const now = () => new Date().toISOString();
const planHash = () => existsSync(PLAN) ? createHash('sha256').update(readFileSync(PLAN, 'utf8').replace(/\r\n/g, '\n')).digest('hex') : undefined;

function problems(brief) {
  const found = [], ids = (brief.must ?? []).map(m => m.id);
  for (const key of ['title', 'pitch', 'fun', 'look']) if (!brief[key]?.trim()) found.push(`"${key}" is empty`);
  if ((brief.loop ?? []).length < 3 || brief.loop.some(step => !step.trim())) found.push('"loop" needs at least 3 steps');
  if (ids.length < 1 || ids.length > 5) found.push('"must" needs 1 to 5 entries');
  if (new Set(ids).size !== ids.length || ids.some(id => !/^[a-z][a-z0-9-]*$/.test(id) || id === 'loop' || id === 'boot')) found.push('every "must" needs its own short lowercase id, not loop or boot');
  for (const m of brief.must ?? []) if (!m.do?.trim() || !m.see?.trim()) found.push(`"${m.id}" needs "do" (the player's action) and "see" (what the game then shows)`);
  if ((brief.cuts ?? []).some(id => !ids.includes(id))) found.push('"cuts" may only list ids from "must"');
  if (ids.length > 1 && !brief.cuts?.length) found.push('"cuts" needs the ids to drop first when time runs out');
  if (!(brief.test?.firstActionSeconds > 0 && brief.test.whyVr?.trim() && brief.test.stop?.trim())) found.push('"test" needs firstActionSeconds, "whyVr" (what a flat screen would lose) and "stop" (the headset result that ends the idea)');
  const organic = brief.test?.organicContent;
  // Optional for older briefs; a new plan records an observation target, not a build-stage gate.
  if (organic !== undefined &&
      (!organic || ![organic.minutes, organic.targetDistinctClips, organic.minClipSeconds, organic.maxClipSeconds].every(n => Number.isInteger(n) && n > 0) ||
       organic.minClipSeconds > organic.maxClipSeconds ||
       !Array.isArray(organic.hypotheses) || !organic.hypotheses.length || organic.hypotheses.some(h => typeof h !== 'string' || !h.trim()))) {
    found.push('"test.organicContent" needs positive integer minutes, targetDistinctClips, minClipSeconds <= maxClipSeconds and at least one nonempty moment hypothesis');
  }
  if (!(brief.limits?.attempts > 0 && brief.limits?.hours > 0)) found.push('"limits" needs attempts and hours');
  if (brief.allow?.testSite && !SITE.test(brief.allow.testSite)) found.push('"testSite" is a new Vercel project name, such as my-game or my-team/my-game, in lowercase');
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
  if (log.plan && log.plan !== planHash()) stop(2, `${PLAN} changed after ${log.approvedBy} approved it. Put it back, or get a new yes and run approve again.`);
  return { brief, log, must: brief.must.filter(m => !log.cut.some(c => c.id === m.id)), stage: brief.stages.find(s => !log.passed[s.id]) };
}
const nextCut = ({ brief, must }) => brief.cuts.find(id => must.some(m => m.id === id));
// The clock starts with the first check, because an approved plan can wait days for its build agent. Older logs have no startedAt.
const startedAt = log => log.startedAt ?? (Object.keys(log.passed).length ? log.approvedAt : now());
const hoursLeft = ({ brief, log }) => brief.limits.hours - (Date.now() - Date.parse(startedAt(log))) / 36e5;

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

// The test site. With "site git", Vercel builds what publish pushes. Otherwise publish uploads the build itself. Its production address is the only one that opens without a Vercel login, so every version goes there.
// That is safe only because the project is new and holds nothing but this game.
function vercel(command, { brief }) {
  const [project, team] = brief.allow.testSite.split('/').reverse();
  const result = spawnSync(`npx -y vercel@69 ${command.replace('PROJECT', project)} --non-interactive${team ? ` --scope ${team}` : ''}`, { shell: true, encoding: 'utf8', timeout: 6e5, maxBuffer: 64e6 });
  let reply = {};
  // Errors arrive as JSON on either stream.
  for (const text of [result.stderr, result.stdout]) try { reply = JSON.parse(text); } catch {}
  return { ok: result.status === 0, reply, output: (result.stdout + result.stderr).trim().slice(-1500) };
}
const lastPassed = ({ brief, log }) => brief.stages.findLast(s => log.passed[s.id]);
function unpublished(state) {
  const { brief, log } = state, last = lastPassed(state);
  return brief.allow?.testSite && last && log.site?.commit !== log.passed[last.id].commit && !((log.fails.publish ?? 0) >= brief.limits.attempts);
}
const get = url => fetch(url, { redirect: 'manual', signal: AbortSignal.timeout(30000) });
/** Compares every file with what a stranger gets from the site. Returns what is wrong, or nothing. */
async function compare(url, files) {
  for (let i = 0; ; i++) {
    const page = await get(url + '/').catch(error => ({ status: 0, why: error.cause?.message ?? error.message }));
    if ([401, 403].includes(page.status) || /vercel\.com/.test(page.headers?.get('location') ?? '')) return 'It asks for a login. Leave the protection alone and park it: the user can set Deployment Protection to Standard Protection in the project settings.';
    if (page.status === 200 && Buffer.from(await page.arrayBuffer()).equals(readFileSync('dist/index.html'))) break;
    if (i === 10) return `${url} does not show this version (${page.why ?? 'status ' + page.status})`;
    await new Promise(done => setTimeout(done, 3000));
  }
  for (const file of files) {
    const reply = await get(`${url}/${file.split('/').map(encodeURIComponent).join('/')}`);
    if (file !== 'index.html' && (reply.status !== 200 || !Buffer.from(await reply.arrayBuffer()).equals(readFileSync('dist/' + file)))) return `${file} is missing or different (status ${reply.status})`;
  }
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
    save({ approvedBy: who, approvedAt: now(), plan: planHash(), brief, passed: {}, fails: {}, red: old.red ?? {}, cut: [],
      ...(old.site && old.site.project === brief.allow?.testSite ? { site: old.site } : {}) });
    stop(0, `Approved by ${who}. ${existsSync('package.json') ? 'Now run: next' : 'Now ask the user for an empty repository, then run: handover <repo>'}`);
  },
  handover(repo, flag) {
    const { brief, log } = load();
    if (!repo || (flag && flag !== '--with-research')) stop(2, 'Run: handover <repo> [--with-research]');
    if (!log.plan) stop(2, `${PLAN} was not there when the brief was approved. Write it, show it to the user and run approve again.`);
    const dir = mkdtempSync(join(tmpdir(), 'mvp-'));
    const at = (...args) => spawnSync('git', ['-C', dir, ...args], { encoding: 'utf8' });
    const quit = (code, text) => { rmSync(dir, { recursive: true, force: true }); stop(code, text); };
    // Cloning, not "git init", keeps the object format the repository was created with.
    const clone = spawnSync('git', ['clone', '-q', '--', repo, dir], { encoding: 'utf8' });
    if (clone.status !== 0) quit(2, 'Could not open the repository:\n' + clone.stderr);
    if (at('for-each-ref').stdout.trim()) quit(2, 'That repository is not empty. Ask for a new one without a README, license or .gitignore.');
    const prompt = `Use build-xr-mvp to build the approved plan in ${repo}. Work alone until mvp.mjs next prints READY FOR THE HEADSET.`;
    mkdirSync(join(dir, 'mvp'));
    for (const path of [BRIEF, LOG, NOTES, PLAN]) if (existsSync(path)) copyFileSync(path, join(dir, path));
    if (flag && existsSync(RESEARCH)) cpSync(RESEARCH, join(dir, RESEARCH), { recursive: true });
    writeFileSync(join(dir, 'README.md'), `# ${brief.title}\n\n${brief.pitch}\n\nNot built yet. ${log.approvedBy} approved [the plan](${PLAN}) on ${log.approvedAt.slice(0, 10)}. To build it, give a new agent session this request:\n\n\`\`\`text\n${prompt}\n\`\`\`\n`);
    at('add', '-A');
    for (const step of [['commit', '-qm', `Approved plan for ${brief.title}`], ['push', '-q', 'origin', 'HEAD:refs/heads/main']]) {
      const done = at(...step);
      if (done.status !== 0) quit(2, `git ${step[0]} failed, so nothing was handed over:\n${done.stdout}${done.stderr}`);
    }
    quit(0, `The plan is in ${repo}${flag ? ', with the research' : ', without the research'}. Give the user this line for a new session, and stop here:\n\n${prompt}`);
  },
  next() {
    const state = load(), { brief, log, must, stage } = state;
    console.log(`${brief.title}: ${Object.keys(log.passed).length} of ${brief.stages.length} stages passed, ${Math.max(0, hoursLeft(state)).toFixed(1)} h left`);
    for (const m of must) console.log(`- ${m.id}: ${m.do} -> ${m.see}`);
    for (const c of log.cut) console.log(`- ${c.id}: CUT, ${c.why}`);
    if (log.site?.url) console.log(`Online: ${log.site.url} has "${log.site.stage}" (${log.site.commit})`);
    if (unpublished(state)) console.log(log.site?.pushed?.commit === log.passed[lastPassed(state).id].commit ? 'First check the pushed version, then run: online <url>' : log.site ? `First run: publish. "${lastPassed(state).id}" passed and is not online yet.` : 'No test site yet. While the user is there, run: site');
    if (!stage && log.site && unpublished(state)) stop(0, 'Then run: next');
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
    log.startedAt = startedAt(log);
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
    log.passed[stage.id] = { commit: git('rev-parse', '--short', 'HEAD'), at: now() };
    delete log.fails.publish; save(log);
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
  site(how, branch = 'main') {
    const state = load(), { brief, log } = state, project = brief.allow?.testSite;
    if (!project) stop(2, 'The brief has no "testSite", so nothing may go online');
    if (log.site) stop(0, `${project} is ready`);
    if (how === 'git') {
      if (!brief.allow.push) stop(2, 'This route publishes by pushing to GitHub, and the brief does not allow "push"');
      if (!git('remote', 'get-url', 'origin')) stop(2, 'This project has no GitHub repository as "origin"');
      log.site = { project, branch, createdAt: now() }; save(log);
      stop(0, `${project} builds every push to ${branch}. From now on only publish pushes to ${branch}.`);
    }
    // "project create" also succeeds for a project that exists, so look first. Publishing there would replace a live site.
    const found = vercel('project inspect PROJECT --json', state);
    if (found.ok) stop(2, `Vercel already has a project called ${project}. Choose a new name in the brief and get a new yes.`);
    if (found.reply.reason === 'login_required') stop(2, 'Not signed in to Vercel. The user runs: npx vercel@69 login');
    if (found.reply.reason !== 'project_not_found') stop(2, 'Vercel did not answer clearly, so nothing was created:\n' + found.output);
    const made = vercel('project create PROJECT', state);
    if (!made.ok) stop(2, made.output);
    log.site = { project, createdAt: now() }; save(log);
    stop(0, `Created ${project}. Run publish after each passed stage.`);
  },
  async publish() {
    const state = load(), { brief, log } = state, last = lastPassed(state);
    if (!log.site) stop(2, 'No test site. Run: site');
    if (!last) stop(2, 'No stage has passed yet');
    const { commit } = log.passed[last.id];
    if (git('status', '--porcelain', '--', '.', ':!mvp') || git('diff', '--name-only', commit, 'HEAD', '--', '.', ':!mvp'))
      stop(2, `The game changed after "${last.id}" passed at ${commit}. Only tested versions go online, so pass the next stage first.`);
    const failed = why => {
      const tries = log.fails.publish = (log.fails.publish ?? 0) + 1; save(log);
      stop(tries < brief.limits.attempts ? 1 : 3, `${why}\nAttempt ${tries} of ${brief.limits.attempts}.${tries < brief.limits.attempts ? '' : ` Write it in ${NOTES} under Parked and go on building. The next passed stage tries again.`}`);
    };
    if (log.site.branch) {
      const pushed = spawnSync('git', ['push', 'origin', `HEAD:refs/heads/${log.site.branch}`], { encoding: 'utf8' });
      if (pushed.status !== 0) failed('The push failed:\n' + pushed.stderr.trim());
      log.site = { ...log.site, pushed: { commit, stage: last.id, head: git('rev-parse', 'HEAD') } }; save(log);
      stop(0, `Pushed "${last.id}" as ${log.site.pushed.head}. Wait until the connector shows that Vercel's build of this commit is ready. Then open the project's address in a browser that is not signed in, and run: online <url>`);
    }
    const build = spawnSync('npm run build', { shell: true, encoding: 'utf8', maxBuffer: 64e6 });
    if (build.status !== 0) failed((build.stdout + build.stderr).trim().slice(-2000));
    const files = readdirSync('dist', { recursive: true, withFileTypes: true }).filter(f => f.isFile()).map(f => `${f.parentPath ?? f.path}/${f.name}`.replaceAll('\\', '/').replace(/^dist\//, ''));
    const secret = files.find(f => /(^|\/)\.env|\.(pem|key|p12|jks|keystore)$/i.test(f));
    if (secret) stop(2, `dist/${secret} looks like a secret. Nothing was uploaded.`);
    const sent = vercel('deploy --cwd dist --project PROJECT --prod --yes --json', state);
    const url = sent.reply.deployment?.productionUrl;
    if (!sent.ok || !url) failed('The upload failed:\n' + sent.output);
    const wrong = await compare(url, files).catch(error => error.message);
    if (wrong) failed(wrong);
    log.site = { ...log.site, url, stage: last.id, commit, at: now() }; delete log.fails.publish; save(log);
    stop(0, `"${last.id}" is online at ${url}. All ${files.length} files match, and it opens without a login.`);
  },
  online(url) {
    const { log } = load(), { pushed, ...site } = log.site ?? {};
    if (!pushed) stop(2, 'Nothing was pushed. Run: publish');
    if (!/^https:\/\/[^/]+$/.test(url ?? '')) stop(2, 'Give the address, such as https://my-game.vercel.app');
    log.site = { ...site, url, stage: pushed.stage, commit: pushed.commit, at: now() }; delete log.fails.publish; save(log);
    stop(0, `"${pushed.stage}" is online at ${url}`);
  },
  report() {
    const { brief, log, must, stage } = load(), goals = brief.test; // Briefs approved before these goals existed have none.
    const read = path => existsSync(path) ? readFileSync(path, 'utf8').trim() : '';
    const organic = goals?.organicContent;
    const notes = read(NOTES).replace(/^# .*\n+/, '').replace(/^## /gm, '### ');
    const lines = [`# ${brief.title}`, '', brief.pitch, '',
      stage ? `**Not finished.** It stopped at "${stage.id}".` : '**Every stage passed in the emulator.** Nobody has played it on a headset yet.', '',
      '## Play it', '', log.site?.url ? `Open ${log.site.url} in the headset's browser and enter XR. It has the version that passed "${log.site.stage}" (${log.site.commit}). Anyone with the address can open it.` : '<!-- Commands to open it on the headset -->', '',
      '## Headset test, about 10 minutes', '', `Play twice without help, ${brief.player.posture}, with ${brief.player.input.join(' and ')}. Say what you expect before each action. If you can, let someone who has never seen the game go first: you already know what to do. One or two people can show problems, not whether others will like or buy it.`, '',
      '| Question | Answer |', '| --- | --- |',
      goals ? `| What did you try first? Was it the right thing, within ${goals.firstActionSeconds} seconds and without help? | |` : '| What did you try first, and was it the right thing? | |',
      '| Could you reach and read everything without leaning? | |',
      '| Did anything float, clip, or sit at the wrong height? | |',
      '| Did each hand grab, use and let go every time, also after a menu? | |',
      `| Did it stay smooth and comfortable${brief.player.slowest ? `, also on a ${brief.player.slowest}? Say which headset you used` : '?'} | |`,
      `| Was this true: "${brief.fun}" | |`,
      ...(goals ? ['| Did you start another round before anyone asked you to? | |', `| Is it better in VR than on a flat screen? The brief says: "${goals.whyVr}" | |`, `| Did this happen: "${goals.stop}"? The brief says to stop if it did | |`] : []),
      '| Play again, change one thing, or drop the idea? | |', '',
      '## Organic content test', '',
      ...(organic ? [
        '**Pending human play.** Not an emulator check or a prediction of views.',
        `Observe ${organic.minutes} minutes of ordinary play; target at least ${organic.targetDistinctClips} distinct compelling ${organic.minClipSeconds}–${organic.maxClipSeconds}-second moments. No staged outcomes or extra capture features. Notes suffice; capture only with authorization, and do not publish as part of this test.`,
        '', 'Moment hypotheses:', ...organic.hypotheses.map(h => '- ' + h), '',
        'Log each candidate: timestamp, moment type, trigger/action/payoff, whether a newcomer could understand it without lengthy narration, and first-person/vertical-crop readability. Count distinct qualifying moments only.',
        '', '| Timestamp | Moment type | Trigger/action/payoff | Readability / viewer appeal | Qualifies? |', '| --- | --- | --- | --- | --- |', '| | | | | |',
        '', '- Distinct qualifying moments: pending', '- Target: pending (met / unmet after human play)', '- Limitations / next decision: pending', '',
        'Review the clip target separately from the approved stop criterion. An unmet target is not an automatic rejection.'
      ] : ['Not planned in this approved brief. Do not change the frozen brief without a new approval.']), '',
      '## What works', '', '| Must-have | Player does | Player sees | Smoke |', '| --- | --- | --- | --- |',
      ...must.map(m => `| ${m.id} | ${m.do} | ${m.see} | ${log.passed.game ? 'passed' : 'not proven'} |`),
      ...log.cut.map(c => `| ${c.id} | | Cut: ${c.why} | |`), '',
      '## Stages', '', ...brief.stages.map(s => `- ${s.id}: ${log.passed[s.id] ? 'passed at ' + log.passed[s.id].commit : 'not passed'}`), '',
      '## Notes', '', notes, ''];
    if (existsSync('mvp/REPORT.md')) stop(2, 'mvp/REPORT.md already exists. Move it first');
    writeFileSync('mvp/REPORT.md', lines.join('\n'));
    stop(0, `Wrote mvp/REPORT.md. ${log.site?.url ? 'Hand it over.' : 'Fill in "Play it", then hand over.'}`);
  },
};
const [command, ...args] = process.argv.slice(2);
if (!commands[command]) stop(command === undefined || command === 'help' ? 0 : 2, HELP);
await commands[command](...args);
