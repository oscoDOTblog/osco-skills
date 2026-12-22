#!/usr/bin/env node
// Publish a Vite build to its S3 bucket, refresh CloudFront and compare the live site with the build.
// Needs the AWS CLI and WEB_SITE, one site's entry from the repository variable WEB_SITES.
//
// Usage: node scripts/deploy-web.mjs [dist] [--dry-run]

import { execFileSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { request } from "node:https";
import { tmpdir } from "node:os";
import { basename, dirname, extname, join, relative, sep } from "node:path";

const YEAR = "public, max-age=31536000, immutable";
// Browsers check for changes on every load. CloudFront keeps a copy until the next deploy clears it.
const REVALIDATE = "public, max-age=0, must-revalidate, s-maxage=86400";
const KEEP_OLD_BUNDLES_DAYS = 14;

// The AWS CLI guesses types from the machine it runs on, and can miss these.
const TYPES = {
  ".css": "text/css; charset=utf-8",
  ".glb": "model/gltf-binary",
  ".gltf": "model/gltf+json",
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json",
  ".ktx2": "image/ktx2",
  ".mjs": "text/javascript; charset=utf-8",
  ".uikitml": "text/plain; charset=utf-8",
  ".wasm": "application/wasm",
  ".webmanifest": "application/manifest+json",
};

export function listFiles(dir) {
  return readdirSync(dir, { recursive: true, withFileTypes: true })
    .filter((e) => e.isFile())
    .map((e) => relative(dir, join(e.parentPath ?? e.path, e.name)).split(sep).join("/"))
    .filter((f) => !/(^|\/)(\.vite\/|\.DS_Store$|AGENTS\.md$|CLAUDE\.md$)/.test(f))
    .sort();
}

// Only names that Vite generated from the file's content are safe to cache for a year. A file copied from
// public/assets/ keeps its name when it changes, so it must not be.
export function isHashed(file, isPublic = () => false) {
  return /^assets\/(.+\/)?[^/]+-[\w-]{8}\.[^/]+$/.test(file) && !isPublic(file);
}

// Pages, the service worker and the manifest go last, after everything they point to.
const isEntry = (f) => /\.(html|webmanifest)$/.test(f) || /^(sw|service-worker)\.js$/.test(f) || f.startsWith(".well-known/");

export function plan(files, isPublic) {
  const steps = [[], [], []];
  for (const f of files) steps[isEntry(f) ? 2 : isHashed(f, isPublic) ? 0 : 1].push(f);
  return steps.flatMap((step, i) => {
    const groups = new Map();
    for (const f of step) {
      const type = TYPES[extname(f).toLowerCase()] ?? "";
      groups.set(type, [...(groups.get(type) ?? []), f]);
    }
    return [...groups].map(([type, members]) => ({ cache: i === 0 ? YEAR : REVALIDATE, type, files: members }));
  });
}

// Every deploy uploads all current files, so an old bundle's date is the last deploy that used it.
export function stale(objects, files, now = Date.now()) {
  const current = new Set(files);
  const cutoff = now - KEEP_OLD_BUNDLES_DAYS * 864e5;
  return objects
    .filter(({ file, modified }) => !current.has(file) && (!isHashed(file) || Date.parse(modified) < cutoff))
    .map(({ file }) => file);
}

export function unsafe(files) {
  return files.filter((f) => /(^|\/)\.env|\.(keystore|jks|p12|pem|key)$/i.test(f) || /(^|\/)\.git\//.test(f));
}

function fail(message) {
  console.error(`${process.env.GITHUB_ACTIONS ? "::error::" : "deploy-web: "}${message}`);
  process.exit(1);
}

const aws = (...args) =>
  execFileSync("aws", args, { encoding: "utf8", stdio: ["ignore", "pipe", "inherit"], maxBuffer: 1 << 28, env: { ...process.env, AWS_PAGER: "" } });

// Connects straight to the distribution, so the check also works before the DNS record exists.
export function get({ host, edge }, path) {
  return new Promise((ok, no) => {
    const req = request({ host: edge, servername: host, path, headers: { host }, timeout: 30000 }, (res) => {
      const chunks = [];
      res.on("data", (c) => chunks.push(c)).on("error", no)
        .on("end", () => ok({ status: res.statusCode, headers: res.headers, body: Buffer.concat(chunks) }));
    });
    req.on("timeout", () => req.destroy(new Error("timed out"))).on("error", no).end();
  });
}

async function checkFile(site, path, body, group, tries = 3) {
  let problem;
  for (let i = 0; i < tries; i++) {
    if (i) await new Promise((r) => setTimeout(r, 5000));
    try {
      const res = await get(site, path);
      if (res.status !== 200) problem = `returned ${res.status}`;
      else if (!res.body.equals(body)) problem = "is not the file from this build";
      else if (group.type && res.headers["content-type"] !== group.type) problem = `has type ${res.headers["content-type"]}, expected ${group.type}`;
      else if (res.headers["cache-control"] !== group.cache) problem = `has cache-control ${res.headers["cache-control"]}, expected ${group.cache}`;
      else return null;
    } catch (e) {
      problem = `can't be reached: ${e.message}`;
    }
  }
  return `${path} ${problem}`;
}

async function checkLive(site, dist, groups) {
  const page = groups.find((g) => g.files.includes("index.html"));
  const home = readFileSync(join(dist, "index.html"));
  // The page goes first with more tries, because a new distribution can need a moment.
  const first = await checkFile(site, "/", home, page, 12);
  if (first) fail(`https://${site.host}${first}`);
  const checks = groups.flatMap((g) => g.files.map((f) => [`/${f.split("/").map(encodeURIComponent).join("/")}`, f, g]));
  if (site.routes) checks.push(["/deploy-web-route-check", "index.html", page]);
  const problems = [];
  const count = checks.length;
  await Promise.all(Array.from({ length: 8 }, async () => {
    for (let c; (c = checks.shift()); ) {
      const problem = await checkFile(site, c[0], readFileSync(join(dist, c[1])), c[2]);
      if (problem) problems.push(problem);
    }
  }));
  if (problems.length) fail(`The live site differs from the build:\n${problems.slice(0, 20).join("\n")}`);
  return `Live at https://${site.host}, ${count} files checked`;
}

async function main() {
  const args = process.argv.slice(2);
  const dryRun = args.includes("--dry-run");
  const dist = args.find((a) => !a.startsWith("--")) ?? "dist";
  if (!existsSync(join(dist, "index.html"))) fail(`${dist}/index.html is missing. Build the app first.`);
  const files = listFiles(dist);
  const bad = unsafe(files);
  if (bad.length) fail(`These files look private and would become public: ${bad.join(", ")}`);
  const groups = plan(files, (f) => existsSync(join("public", f)));
  if (dryRun) {
    for (const g of groups) console.log(`${g.cache === YEAR ? "1 year   " : "no-cache "} ${g.type || "(guessed)"}\n  ${g.files.join("\n  ")}`);
    return;
  }

  let site;
  try { site = JSON.parse(process.env.WEB_SITE); } catch { fail("Set WEB_SITE to this site's entry from the WEB_SITES repository variable"); }
  const { bucket, distribution } = site;
  for (const k of ["bucket", "distribution", "host", "edge"]) if (!site[k]) fail(`WEB_SITE has no ${k}`);

  const temp = mkdtempSync(join(tmpdir(), "deploy-web-"));
  try {
    groups.forEach((group, i) => {
      const stage = join(temp, String(i));
      for (const f of group.files) {
        mkdirSync(dirname(join(stage, f)), { recursive: true });
        copyFileSync(join(dist, f), join(stage, f));
      }
      aws("s3", "cp", stage, `s3://${bucket}/`, "--recursive", "--only-show-errors", "--cache-control", group.cache,
        ...(group.type ? ["--content-type", group.type] : []));
    });
    console.log(`Uploaded ${files.length} files to ${bucket}`);

    const listed = JSON.parse(aws("s3api", "list-objects-v2", "--bucket", bucket, "--output", "json", "--query", "Contents[].{key:Key,modified:LastModified}") || "[]") ?? [];
    const old = stale(listed.map(({ key, modified }) => ({ file: key, modified })), files);
    for (let i = 0; i < old.length; i += 1000) {
      const request = join(temp, "delete.json");
      writeFileSync(request, JSON.stringify({ Quiet: true, Objects: old.slice(i, i + 1000).map((f) => ({ Key: f })) }));
      const result = aws("s3api", "delete-objects", "--bucket", bucket, "--delete", `file://${request}`, "--output", "json");
      const errors = result.trim() ? JSON.parse(result).Errors : null;
      if (errors?.length) fail(`Could not delete ${errors.map((e) => e.Key).join(", ")}`);
    }
    if (old.length) console.log(`Removed ${old.length} old files`);
  } finally {
    rmSync(temp, { recursive: true, force: true });
  }

  const id = aws("cloudfront", "create-invalidation", "--distribution-id", distribution, "--paths", "/*", "--query", "Invalidation.Id", "--output", "text").trim();
  aws("cloudfront", "wait", "invalidation-completed", "--distribution-id", distribution, "--id", id);
  const summary = await checkLive(site, dist, groups);
  console.log(summary);
  if (process.env.GITHUB_STEP_SUMMARY) writeFileSync(process.env.GITHUB_STEP_SUMMARY, `${summary}\n`, { flag: "a" });
}

if (process.argv[1] && basename(process.argv[1]) === "deploy-web.mjs") await main();
