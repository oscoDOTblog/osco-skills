#!/usr/bin/env node
// Host an XR web app on S3 and CloudFront, with Cloudflare DNS and GitHub Actions deploys.
// Shows a plan by default. Changes nothing until you add --apply. Safe to run again.
//
//   node host.mjs shared --zone example.com --bucket example-xr-sites [--apply]   once per AWS account
//   node host.mjs app    --domain my-game.example.com [--apply]                   once per app, from its repository
//   node host.mjs check  --domain my-game.example.com                             read-only checks of a live app
//
// Needs Node 20.12+, the AWS CLI (signed in) and, for `app`, the GitHub CLI (signed in).
// Set CLOUDFLARE_API_TOKEN to manage DNS. Without it, the script prints the records to add by hand.

import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";

const assets = join(dirname(fileURLToPath(import.meta.url)), "..", "assets");
const USAGE = readFileSync(fileURLToPath(import.meta.url), "utf8").split("\n").slice(1, 11).map((l) => l.replace(/^\/\/ ?/, "")).join("\n");
const LABEL = /^[a-z0-9]([a-z0-9-]{0,38}[a-z0-9])?$/;
const HOST = /^([a-z0-9]([a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,}$/;

class Stop extends Error {}
const stop = (message) => { throw new Stop(message); };

function run(cmd, args, { allow } = {}) {
  const r = spawnSync(cmd, args, { encoding: "utf8", maxBuffer: 1 << 26, env: { ...process.env, AWS_PAGER: "", GH_PROMPT_DISABLED: "1" } });
  if (r.error?.code === "ENOENT") stop(`${cmd} is not installed`);
  if (r.status !== 0) {
    if (allow?.test(r.stderr)) return null;
    stop(`${cmd} ${args.slice(0, 3).join(" ")} failed:\n${(r.stderr || r.stdout).trim()}`);
  }
  return r.stdout.trim();
}
const json = (text) => (text ? JSON.parse(text) : null);

let opts, region;
const aws = (args, o = {}) => json(run("aws", [...args, "--region", o.region ?? region, "--output", "json"], o));

const done = (text) => console.log(`  ok    ${text}`);
const note = (text) => console.log(`  note  ${text}`);
const todo = [];
async function change(text, action) {
  if (!opts.apply) { console.log(`  plan  ${text}`); return null; }
  console.log(`  do    ${text}`);
  return action();
}

// AWS

function account() {
  region = opts.region ?? process.env.AWS_REGION ?? process.env.AWS_DEFAULT_REGION
    ?? run("aws", ["configure", "get", "region"], { allow: /^/ });
  if (!region) stop("Set a region with --region");
  const who = aws(["sts", "get-caller-identity"]);
  console.log(`AWS account ${who.Account}, region ${region}, as ${who.Arn}\n`);
}

const stack = (name) => aws(["cloudformation", "describe-stacks", "--stack-name", name], { allow: /does not exist/ })?.Stacks[0];
const outputs = (s) => Object.fromEntries((s?.Outputs ?? []).map((o) => [o.OutputKey, o.OutputValue]));

function deployStack(name, template, params) {
  run("aws", ["cloudformation", "deploy", "--region", region, "--stack-name", name, "--template-file", join(assets, template),
    "--capabilities", "CAPABILITY_IAM", "--no-fail-on-empty-changeset",
    "--parameter-overrides", ...Object.entries(params).map(([k, v]) => `${k}=${v}`)]);
  return outputs(stack(name));
}

// One wildcard certificate covers every app one level below the zone.
function certificate(host) {
  const parent = host.split(".").slice(1).join(".");
  const list = aws(["acm", "list-certificates", "--certificate-statuses", "ISSUED", "PENDING_VALIDATION",
    "--includes", "keyTypes=RSA_2048,EC_prime256v1"], { region: "us-east-1" }).CertificateSummaryList;
  const covers = (c) => [c.DomainName, ...(c.SubjectAlternativeNameSummaries ?? [])].some((n) => n === host || n === `*.${parent}`);
  const found = list.filter(covers);
  return found.find((c) => c.Status === "ISSUED") ?? found[0];
}

// The shared stack is found by its exports, whatever it is called.
function sharedStack() {
  const suffix = "-BucketRegionalDomainName";
  const names = (aws(["cloudformation", "list-exports"]).Exports ?? []).filter((e) => e.Name.endsWith(suffix)).map((e) => e.Name.slice(0, -suffix.length));
  if (opts["shared-stack"]) return names.includes(opts["shared-stack"]) ? opts["shared-stack"] : stop(`No shared stack called ${opts["shared-stack"]} in ${region}`);
  if (names.length > 1) stop(`Several shared stacks in ${region}: ${names.join(", ")}. Choose one with --shared-stack.`);
  return names[0];
}

// Cloudflare

const token = process.env.CLOUDFLARE_API_TOKEN;
async function cloudflare(path, init = {}) {
  const res = await fetch(`https://api.cloudflare.com/client/v4${path}`, {
    ...init, headers: { authorization: `Bearer ${token}`, "content-type": "application/json" }, signal: AbortSignal.timeout(30000),
  });
  const body = await res.json().catch(() => ({}));
  if (!body.success) stop(`Cloudflare refused ${init.method ?? "GET"} ${path.split("?")[0]}: ${body.errors?.map((e) => e.message).join("; ") || res.status}`);
  return body.result;
}
async function zoneFor(host) {
  const labels = host.split(".");
  for (let i = 0; i < labels.length - 1; i++) {
    const [zone] = await cloudflare(`/zones?name=${labels.slice(i).join(".")}`);
    if (zone) return zone;
  }
  return stop(`This Cloudflare token can't see a zone for ${host}`);
}

const clean = (s) => s.toLowerCase().replace(/\.$/, "");
// Reads the current record first and stops on a conflict, so nothing is overwritten by accident.
async function cname(name, target) {
  name = clean(name);
  if (!token) return { state: "manual", name };
  const zone = await zoneFor(name);
  const records = (await cloudflare(`/zones/${zone.id}/dns_records?name=${encodeURIComponent(name)}&per_page=100`)).filter((r) => ["A", "AAAA", "CNAME"].includes(r.type));
  if (!records.length) return { state: "missing", name, zone };
  const [r] = records;
  const right = target && records.length === 1 && r.type === "CNAME" && clean(r.content) === clean(target);
  if (right) return { state: r.proxied ? "proxied" : "ok", name, zone, record: r };
  return { state: "conflict", name, zone, record: r, text: records.map((x) => `${x.type} ${x.content}`).join(", ") };
}
async function ensureCname(name, target, why) {
  const now = await cname(name, target);
  const show = `${now.name} CNAME ${clean(target)} (DNS only)`;
  if (now.state === "ok") return done(`DNS ${show}`);
  if (now.state === "manual") { todo.push(`Add this record in Cloudflare, ${why}:\n      ${show}`); return note("CLOUDFLARE_API_TOKEN is not set, so DNS is a manual step"); }
  const body = JSON.stringify({ type: "CNAME", name: now.name, content: clean(target), proxied: false, ttl: 1, comment: "Added by host-xr-app" });
  if (now.state === "missing") return change(`DNS ${show}`, () => cloudflare(`/zones/${now.zone.id}/dns_records`, { method: "POST", body }));
  if (now.state === "proxied") return change(`DNS turn off the Cloudflare proxy for ${now.name}`, () => cloudflare(`/zones/${now.zone.id}/dns_records/${now.record.id}`, { method: "PATCH", body: '{"proxied":false}' }));
  return stop(`${now.name} already points elsewhere (${now.text}). Remove that record in Cloudflare if this app should replace it.`);
}

// Commands

async function shared() {
  const { zone, bucket } = opts;
  if (!zone || !HOST.test(zone)) stop("Set --zone to the domain your apps go under, such as example.com");
  account();

  const existing = sharedStack();
  const name = opts["shared-stack"] ?? existing ?? "xr-sites";
  if (existing) done(`shared stack ${existing}, bucket ${outputs(stack(existing)).BucketName}`);
  else {
    if (!bucket) stop("Set --bucket to a new, globally unique name that isn't tied to one app");
    const providers = aws(["iam", "list-open-id-connect-providers"]).OpenIDConnectProviderList;
    const hasProvider = providers.some((p) => p.Arn.endsWith("/token.actions.githubusercontent.com"));
    note(hasProvider ? "this account already has a GitHub OIDC provider, which will be reused" : "the stack also creates the account's GitHub OIDC provider");
    await change(`create stack ${name} with bucket ${bucket}`, () => deployStack(name, "shared.yml", { BucketName: bucket, CreateGitHubOidcProvider: String(!hasProvider) }));
  }

  let cert = certificate(`any.${zone}`);
  if (cert?.Status === "ISSUED") return done(`certificate for *.${zone}`);
  if (!cert) {
    cert = await change(`request a certificate for *.${zone} and ${zone} in us-east-1`, () =>
      aws(["acm", "request-certificate", "--domain-name", `*.${zone}`, "--subject-alternative-names", zone, "--validation-method", "DNS"], { region: "us-east-1" }));
    if (!cert) return note("the plan stops here: the certificate's DNS record is only known after the request");
  }
  const arn = cert.CertificateArn;
  let record;
  for (let i = 0; !record && i < 20; i++) {
    if (i) await new Promise((r) => setTimeout(r, 3000));
    record = aws(["acm", "describe-certificate", "--certificate-arn", arn], { region: "us-east-1" }).Certificate.DomainValidationOptions?.find((o) => o.ResourceRecord)?.ResourceRecord;
  }
  if (!record) stop("AWS has not returned the certificate's DNS record yet. Run this again in a minute.");
  await ensureCname(record.Name, record.Value, "and keep it, because AWS checks it at every renewal");
  if (!opts.apply) return;
  if (!token) return todo.push("Run this command again once the record is live, to confirm that the certificate was issued");
  console.log("  wait  certificate validation, usually a few minutes");
  run("aws", ["acm", "wait", "certificate-validated", "--certificate-arn", arn, "--region", "us-east-1"]);
  done(`certificate for *.${zone}`);
}

async function app() {
  const { domain } = opts;
  if (domain && !HOST.test(domain)) stop(`${domain} is not a valid hostname`);
  if (domain && domain.split(".").length < 3) stop("Use a subdomain, such as my-game.example.com. Each app needs its own hostname.");
  const slug = opts.slug ?? domain?.split(".")[0];
  if (!slug) stop("Set --domain, or --slug to use a cloudfront.net address");
  if (!LABEL.test(slug)) stop(`${slug} can't be a folder name. Use lowercase letters, numbers and hyphens, up to 40 characters, with --slug.`);
  const project = resolve(opts.project ?? ".");
  if (!existsSync(join(project, "package.json"))) stop(`${project} has no package.json. Run this from the app's repository, or set --project.`);
  if (!existsSync(join(project, "package-lock.json"))) note("no package-lock.json: the workflow uses npm ci, so commit one or adapt the workflow");
  account();

  // GitHub
  const cwd = process.cwd();
  process.chdir(project);
  const repoInfo = json(run("gh", ["repo", "view", ...(opts.repo ? [opts.repo] : []), "--json", "nameWithOwner,defaultBranchRef"]));
  process.chdir(cwd);
  const repo = repoInfo.nameWithOwner;
  const branch = opts.branch ?? repoInfo.defaultBranchRef?.name;
  if (!branch) stop(`${repo} has no default branch yet. Push a first commit, or set --branch.`);
  if (!/^[\w./-]+$/.test(branch)) stop(`Branch name ${branch} is not supported`);
  // Newer repositories have IDs in their OIDC subject and older ones don't, so ask instead of guessing.
  const oidc = json(run("gh", ["api", `repos/${repo}/actions/oidc/customization/sub`]));
  if (oidc.use_default === false) stop(`${repo} customizes its OIDC subject. Reset it to the default, or set up the deploy role by hand.`);
  const subject = `${oidc.sub_claim_prefix ?? `repo:${repo}`}:ref:refs/heads/${branch}`;
  done(`repository ${repo}, deploys from ${branch}`);
  const set = Object.fromEntries(json(run("gh", ["variable", "list", "--repo", repo, "--json", "name,value"])).map((v) => [v.name, v.value]));
  if (set.WEB_FOLDER ? set.WEB_FOLDER !== slug : set.AWS_DEPLOY_ROLE_ARN)
    stop(`${repo} already deploys ${set.WEB_FOLDER ? `to ${set.WEB_FOLDER}/` : "to AWS with another setup"}. Continuing would redirect it. Remove its deploy variables first if that is what you want.`);

  // AWS
  const sharedName = sharedStack() ?? stop(`No shared stack in ${region}. Run the shared command first.`);
  const bucket = outputs(stack(sharedName)).BucketName;
  done(`shared stack ${sharedName}, bucket ${bucket}`);
  let certArn = "";
  if (domain) {
    const cert = certificate(domain);
    if (cert?.Status !== "ISSUED") stop(cert ? `The certificate for ${domain} is still waiting for validation` : `No certificate in us-east-1 covers ${domain}. Run the shared command for ${domain.split(".").slice(1).join(".")}.`);
    certArn = cert.CertificateArn;
    done(`certificate ${cert.DomainName}`);
  }
  const stackName = `xr-app-${slug}`;
  const current = stack(stackName);
  const params = Object.fromEntries((current?.Parameters ?? []).map((p) => [p.ParameterKey, p.ParameterValue]));
  if (current && params.GitHubSubject !== subject) stop(`${stackName} belongs to ${params.GitHubSubject}, not ${subject}. Choose another --slug.`);
  if (current && params.DomainName && params.DomainName !== (domain ?? "") && !opts["change-domain"])
    stop(`${stackName} is live at ${params.DomainName}. Players' saves and installed Quest builds stay with the old address. Add --change-domain to move it anyway.`);
  if (!current && aws(["s3api", "list-objects-v2", "--bucket", bucket, "--prefix", `${slug}/`, "--max-items", "1"])?.Contents?.length)
    stop(`Folder ${slug}/ in ${bucket} already has files from something else. Choose another --slug.`);
  // Check for a DNS conflict before creating anything.
  if (domain) {
    const now = await cname(domain, outputs(current).DistributionDomainName);
    if (now.state === "conflict") stop(`${domain} already points elsewhere (${now.text}). Remove that record in Cloudflare if this app should replace it.`);
  }

  // Files that already exist in the project are never overwritten.
  const node = existsSync(join(project, ".nvmrc")) ? "node-version-file: .nvmrc" : "node-version: lts/*";
  const files = {
    ".github/workflows/deploy-web.yml": readFileSync(join(assets, "deploy-web.yml"), "utf8").replaceAll("__BRANCH__", branch).replace("__NODE_VERSION__", node),
    "scripts/deploy-web.mjs": readFileSync(join(assets, "deploy-web.mjs"), "utf8"),
  };
  for (const [path, text] of Object.entries(files)) {
    const file = join(project, path);
    if (!existsSync(file)) await change(`write ${path}`, () => { mkdirSync(dirname(file), { recursive: true }); writeFileSync(file, text); });
    else if (readFileSync(file, "utf8") === text) done(path);
    else note(`${path} differs from this skill's version and was left alone. Compare them before deploying.`);
  }

  const out = (await change(`${current ? "update" : "create"} stack ${stackName}${current ? "" : ", which takes about 5 minutes"}`, () =>
    deployStack(stackName, "app.yml", { AppSlug: slug, SharedStackName: sharedName, DomainName: domain ?? "", CertificateArn: certArn, GitHubSubject: subject })));
  if (domain) {
    if (out) await ensureCname(domain, out.DistributionDomainName, "so the address works");
    else await change(`DNS ${domain} CNAME to the new distribution (DNS only)`);
  }
  // The role is set last because the workflow only deploys once it exists.
  const variables = out
    ? { AWS_REGION: region, WEB_BUCKET: bucket, WEB_FOLDER: out.Folder, WEB_DISTRIBUTION_ID: out.DistributionId, WEB_ORIGIN: out.Origin, AWS_DEPLOY_ROLE_ARN: out.DeployRoleArn }
    : {};
  await change(`set 6 repository variables on ${repo}`, () => {
    for (const [k, v] of Object.entries(variables)) run("gh", ["variable", "set", k, "--repo", repo, "--body", v]);
  });
  todo.push(`Commit the two project files and push to ${branch}. The push deploys the app.`);
  if (domain) todo.push(`After the deploy, run this script's check command with --domain ${domain}`);
}

async function check() {
  const { domain } = opts;
  if (!domain || !HOST.test(domain)) stop("Set --domain");
  const get = (path, scheme = "https") => fetch(`${scheme}://${domain}${path}`, { redirect: "manual", signal: AbortSignal.timeout(20000) });
  let failed = 0;
  const expect = (ok, text) => { if (!ok) failed++; console.log(`  ${ok ? "ok   " : "FAIL "} ${text}`); };
  let home;
  try { home = await get("/"); } catch (e) { stop(`https://${domain}/ can't be reached: ${e.cause?.message ?? e.message}`); }
  const html = await home.text();
  expect(home.status === 200, `/ returned ${home.status}`);
  expect(!home.headers.has("cf-ray"), "DNS goes straight to CloudFront, not through the Cloudflare proxy");
  expect(/no-cache|max-age=0/.test(home.headers.get("cache-control") ?? ""), `/ is checked for updates on every load (${home.headers.get("cache-control")})`);
  const http = await get("/", "http").catch(() => null);
  expect(http && [301, 302, 307, 308].includes(http.status), "http redirects to https, which WebXR needs");
  const missing = await get("/host-xr-app-missing-file");
  expect(missing.status === 404, `a missing file returned ${missing.status}, expected 404`);
  const script = html.match(/src="(?:\.?\/)?(assets\/[^"]+\.js)"/)?.[1];
  if (script) {
    const js = await get(`/${script}`);
    expect(js.status === 200 && /immutable/.test(js.headers.get("cache-control") ?? ""), `${script} is cached for a year`);
  }
  for (const [path, type] of [["/manifest.webmanifest", "application/manifest+json"], ["/.well-known/assetlinks.json", "application/json"]]) {
    const r = await get(path);
    if (r.status === 404) console.log(`  note  ${path} is not published. Only Quest Store builds need it.`);
    else expect(r.status === 200 && r.headers.get("content-type")?.startsWith(type), `${path} returned ${r.status} ${r.headers.get("content-type")}`);
  }
  if (failed) stop(`${failed} check${failed > 1 ? "s" : ""} failed`);
}

try {
  const { values, positionals } = parseArgs({ allowPositionals: true, options: {
    zone: { type: "string" }, bucket: { type: "string" }, domain: { type: "string" }, slug: { type: "string" }, repo: { type: "string" },
    branch: { type: "string" }, project: { type: "string" }, region: { type: "string" }, "shared-stack": { type: "string" },
    "change-domain": { type: "boolean" }, apply: { type: "boolean" }, help: { type: "boolean", short: "h" },
  } });
  opts = values;
  const command = { shared, app, check }[positionals[0]];
  if (opts.help || !command) { console.log(USAGE); process.exit(opts.help ? 0 : 2); }
  await command();
  if (todo.length && opts.apply) console.log(`\nNext:\n${todo.map((t, i) => `  ${i + 1}. ${t}`).join("\n")}`);
  if (!opts.apply && positionals[0] !== "check") console.log("\nThis was a plan. Nothing changed. Add --apply to carry it out.");
} catch (e) {
  if (!(e instanceof Stop) && !e.code?.startsWith("ERR_PARSE_ARGS")) throw e;
  console.error(`\nStopped: ${e.message}`);
  process.exit(1);
}
