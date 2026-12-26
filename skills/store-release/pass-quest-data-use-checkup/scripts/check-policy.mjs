#!/usr/bin/env node
// Checks the wording of a Quest game's privacy policy. It cannot tell whether the policy is true.
import { readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';

const HELP = `Usage: check-policy.mjs <file.html | https://...> --app "Game Name" [--iap]

  --app   The game's name as it appears in the policy (required)
  --iap   The game has add-ons or in-app purchases

Exits with 1 if anything fails.`;

const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', rsquo: '’', lsquo: '‘', ldquo: '“', rdquo: '”', mdash: '—', ndash: '–' };
const NEGATIVE = /\b(?:not|never|no longer|without|neither|nor|cannot)\b|n[’']t\b/i;

/** Visible text, with one line for each block of the page. */
export function toText(html) {
  return html
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<(script|style|noscript|template|head)\b[\s\S]*?<\/\1\s*>/gi, ' ')
    .replace(/\s+/g, ' ')
    .replace(/<\/?(?:p|div|li|ul|ol|h[1-6]|tr|td|th|table|section|main|header|footer|nav|br)\b[^>]*>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&#(x?)([\da-f]+);/gi, (_, hex, n) => String.fromCodePoint(parseInt(n, hex ? 16 : 10)))
    .replace(/&(\w+);/g, (all, name) => ENTITIES[name] ?? all)
    .split('\n').map(line => line.replace(/\s+/g, ' ').trim()).filter(Boolean).join('\n');
}

export function toSentences(text) {
  return text.split('\n').flatMap(line => line.split(/(?<=[.!?][”"]?)\s+(?=[\p{Lu}“"])/u));
}

export function checkPolicy(html, { app, iap = false }) {
  const text = toText(html);
  const sentences = toSentences(text);
  const name = app.toLowerCase();
  const has = pattern => pattern.test(text);
  const results = [];
  const add = (ok, bad, label, help) => results.push({ level: ok ? 'PASS' : bad, label, help: ok ? '' : help });

  const blanks = [...new Set(html.replace(/<!--[\s\S]*?-->/g, '').match(/\{\{[^{}]*\}\}/g) ?? [])];
  add(!blanks.length, 'FAIL', 'No blanks left to fill in', `Still there: ${blanks.join(', ')}`);
  add(text.toLowerCase().includes(name), 'FAIL', `Names ${app}`, 'The policy must clearly cover this game, not only the website.');
  add(sentences.some(s => {
    const at = s.toLowerCase().indexOf(name);
    return at >= 0 && /\bcollects?\b/i.test(s.slice(at)) && !NEGATIVE.test(s);
  }), 'FAIL', `Says that ${app} collects data`, `Add a plain sentence such as "${app} collects and processes user data". Saying it "checks", "uses" or "processes" data isn't enough.`);
  add(sentences.some(s => /\b(?:we|it) uses?\b|\b(?:is|are) used (?:to|for)\b|\bto (?:unlock|restore|confirm|render|deliver)\b/i.test(s)), 'FAIL', 'Says what the data is for', 'Give a reason for each kind of data.');
  if (iap) {
    add(sentences.some(s => /\bcollects?\b/i.test(s) && /purchase|add-on|\bIAP\b/i.test(s) && !NEGATIVE.test(s)), 'FAIL', 'Says that purchase data is collected', 'Name the purchase data the game collects, such as product IDs and purchase tokens.');
  }
  const deletion = /\b(?:delet\w+|eras\w+)\b/i;
  add(sentences.some(s => deletion.test(s) && /\brequest/i.test(s) && !NEGATIVE.test(s)), 'FAIL', 'Says users can request deletion', 'Explain how a user can ask for their data to be deleted.');
  add(/mailto:/i.test(html) || has(/[\w.+-]+@[\w-]+\.[\w.]+/) || /<form\b/i.test(html), 'FAIL', 'Gives a way to send the request', 'Add an email address or a form that needs no login.');

  add(has(/\b(?:all|any) users?\b|regardless of|irrespective of|wherever you/i), 'CHECK', 'Deletion is open to every region', 'Say that all users can ask, in any country.');
  add(has(/free of charge|\bno (?:fee|charge|cost)\b|\bfor free\b/i), 'CHECK', 'Deletion is free', 'Meta bans charging for it. Saying so is clearer.');
  add(has(/data controller|entity responsible|responsible for (?:your|the|determining)/i), 'CHECK', 'Names who is responsible', 'Name the person or company, spelled as on the form.');
  add(has(/(?:last )?updated|effective (?:date|from|as of)/i), 'CHECK', 'Shows a date', 'Add a "Last updated" date.');
  add(!/discord\.(?:gg|com)/i.test(html), 'CHECK', 'No Discord link', 'Discord needs a login. Don\'t make it the way to request deletion.');

  const claims = sentences.filter(s => /\b(?:collect|request|receive|send|sent|share|sell|store|save|saved)\b/i.test(s) && NEGATIVE.test(s));
  return { results, claims };
}

/** Rules in robots.txt that block the path for any crawler. Wildcards are read as "anything". */
export function robotsBlocks(robots, path) {
  let agents = [], inRules = false;
  const groups = new Map();
  for (const raw of robots.split(/\r?\n/)) {
    const m = raw.replace(/#.*/, '').match(/^\s*(user-agent|allow|disallow)\s*:\s*(.*?)\s*$/i);
    if (!m) continue;
    const key = m[1].toLowerCase();
    if (key === 'user-agent') {
      if (inRules) { agents = []; inRules = false; }
      agents.push(m[2]);
      if (!groups.has(m[2])) groups.set(m[2], []);
    } else {
      inRules = true;
      if (m[2]) for (const a of agents) groups.get(a).push({ allow: key === 'allow', rule: m[2] });
    }
  }
  const matches = rule => new RegExp('^' + rule.replace(/[.+?^{}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*').replace(/\$(?!$)/g, '\\$')).test(path);
  return [...groups].filter(([, rules]) => {
    const hit = rules.filter(r => matches(r.rule)).sort((a, b) => b.rule.length - a.rule.length || b.allow - a.allow)[0];
    return hit && !hit.allow;
  }).map(([agent]) => agent);
}

async function load(target) {
  if (!/^https?:\/\//i.test(target)) return { html: await readFile(target, 'utf8'), results: [] };
  const url = new URL(target);
  const results = [];
  const add = (ok, bad, label, help) => results.push({ level: ok ? 'PASS' : bad, label, help: ok ? '' : help });
  const page = await fetch(url, { signal: AbortSignal.timeout(20000) });
  const final = new URL(page.url || url);
  const type = page.headers.get('content-type') ?? '';
  add(final.protocol === 'https:', 'FAIL', 'Uses https', 'Meta requires https with a trusted certificate.');
  add(page.ok, 'FAIL', 'The page loads', `It returned HTTP ${page.status}.`);
  add(url.pathname === '/' || final.pathname !== '/', 'FAIL', "Doesn't redirect to the homepage", `It ended at ${final.href}.`);
  add(/html/i.test(type), 'FAIL', 'Is a web page', `It is "${type}". Meta doesn't accept PDFs or downloads.`);
  const robots = await fetch(new URL('/robots.txt', final), { signal: AbortSignal.timeout(20000) }).catch(() => null);
  const blocked = robots?.ok ? robotsBlocks(await robots.text(), final.pathname) : [];
  add(!blocked.length, 'CHECK', "robots.txt doesn't block the page", `Blocked for: ${blocked.join(', ')}. Meta's crawler has to be able to read it.`);
  return { html: await page.text(), results };
}

async function main(argv) {
  let target, app, iap = false;
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--help' || argv[i] === '-h') { console.log(HELP); return 0; }
    if (argv[i] === '--iap') iap = true;
    else if (argv[i] === '--app') app = argv[++i];
    else if (argv[i].startsWith('--') || target) { console.error(`Unexpected: ${argv[i]}\n\n${HELP}`); return 2; }
    else target = argv[i];
  }
  if (!target || !app?.trim()) { console.error(HELP); return 2; }
  let page;
  try { page = await load(target); } catch (error) {
    console.error(`Could not read ${target}: ${error.cause?.message ?? error.message}`); return 2;
  }
  const { results, claims } = checkPolicy(page.html, { app: app.trim(), iap });
  const all = [...page.results, ...results];
  for (const r of all) console.log(`${r.level.padEnd(5)} ${r.label}${r.help ? `\n      ${r.help}` : ''}`);
  if (claims.length) {
    console.log('\nThe policy says these things do NOT happen. Make sure the code and the form agree:');
    for (const c of claims) console.log(`  - ${c}`);
  }
  const failed = all.filter(r => r.level === 'FAIL').length;
  console.log(failed ? `\n${failed} failed.` : '\nThe wording passes. Meta makes the final decision.');
  return failed ? 1 : 0;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) process.exitCode = await main(process.argv.slice(2));
