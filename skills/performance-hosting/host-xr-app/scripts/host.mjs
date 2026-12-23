#!/usr/bin/env node
// Host an XR web app on S3 and CloudFront, with Cloudflare DNS and GitHub Actions deploys.
// Shows a plan by default. Changes nothing until you add --apply. Safe to run again.
//
//   node host.mjs account --zone example.com [--apply]                                  once per AWS account and domain
//   node host.mjs site    --domain my-game.example.com [--apply]                        once per site, from its repository
//   node host.mjs site    --domain my-game-dev.example.com --branch dev [--apply]       a second site for another branch
//   node host.mjs check   --domain my-game.example.com                                  read-only checks of a live site
//
// Needs Node 20.12+, the AWS CLI (signed in) and, for `site`, the GitHub CLI (signed in).
// Set CLOUDFLARE_API_TOKEN to manage DNS. Without it, the script prints the records to add by hand.

import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";

const assets = join(dirname(fileURLToPath(import.meta.url)), "..", "assets");
const USAGE = readFileSync(fileURLToPath(import.meta.url), "utf8").split("\n").slice(1, 12).map((l) => l.replace(/^\/\/ ?/, "")).join("\n");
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

const hasOidcProvider = () => aws(["iam", "list-open-id-connect-providers"]).OpenIDConnectProviderList
  .some((p) => p.Arn.endsWith("/token.actions.githubusercontent.com"));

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
async function ensureCname(name, target, zone, why) {
  const now = await cname(name, target);
  const show = `${now.name} CNAME ${clean(target)} (DNS only)`;
  if (now.state === "ok") return done(`DNS ${show}`);
  const body = JSON.stringify({ type: "CNAME", name: now.name, content: clean(target), proxied: false, ttl: 1 });
  if (now.state === "manual") { todo.push(`Add this record in Cloudflare, ${why}:\n       ${show}\n     With the Cloudflare CLI: cf dns records create --zone ${zone} --body '${body}'`); return note("CLOUDFLARE_API_TOKEN is not set, so DNS is a manual step"); }
  if (now.state === "missing") return change(`DNS ${show}`, () => cloudflare(`/zones/${now.zone.id}/dns_records`, { method: "POST", body }));
  if (now.state === "proxied") return change(`DNS turn off the Cloudflare proxy for ${now.name}`, () => cloudflare(`/zones/${now.zone.id}/dns_records/${now.record.id}`, { method: "PATCH", body: '{"proxied":false}' }));
  return stop(`${now.name} already points elsewhere (${now.text}). Remove that record in Cloudflare if this site should replace it.`);
}

// Commands

async function setUpAccount() {
  const { zone } = opts;
  if (!zone || !HOST.test(zone)) stop("Set --zone to the domain your apps go under, such as example.com");
  account();
  if (hasOidcProvider()) done("GitHub can sign in to this account");
  else await change("let GitHub sign in to this account (OIDC provider)", () =>
    aws(["iam", "create-open-id-connect-provider", "--url", "https://token.actions.githubusercontent.com", "--client-id-list", "sts.amazonaws.com"]));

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
  await ensureCname(record.Name, record.Value, zone, "and keep it, because AWS checks it at every renewal");
  if (!opts.apply) return;
  if (!token) return todo.push("Run this command again once the record is live, to confirm that the certificate was issued");
  console.log("  wait  certificate validation, usually a few minutes");
  run("aws", ["acm", "wait", "certificate-validated", "--certificate-arn", arn, "--region", "us-east-1"]);
  done(`certificate for *.${zone}`);
}

const workflow = (branches, node) => readFileSync(join(assets, "deploy-web.yml"), "utf8")
  .replace("__BRANCHES__", branches.join(", ")).replace("__NODE_VERSION__", node);

async function addSite() {
  const { domain } = opts;
  const routes = opts["app-routes"];
  if (routes && !["true", "false"].includes(routes)) stop("--app-routes must be true or false");
  if (domain && !HOST.test(domain)) stop(`${domain} is not a valid hostname`);
  if (domain && domain.split(".").length < 3) stop("Use a subdomain, such as my-game.example.com. Each site needs its own hostname.");
  const name = opts.name ?? domain?.split(".")[0];
  if (!name) stop("Set --domain, or --name to use a cloudfront.net address");
  if (!LABEL.test(name)) stop(`${name} can't be used as a name. Set --name to lowercase letters, numbers and hyphens, up to 40 characters.`);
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
  done(`${repo}, branch ${branch}`);
  const variables = Object.fromEntries(json(run("gh", ["variable", "list", "--repo", repo, "--json", "name,value"])).map((v) => [v.name, v.value]));
  const sites = JSON.parse(variables.WEB_SITES ?? "{}");
  if (!variables.WEB_SITES && variables.AWS_DEPLOY_ROLE_ARN) stop(`${repo} already deploys to AWS with its own setup. Keep using that, or remove it first.`);
  const stackName = `xr-app-${name}`;
  if (sites[branch] && sites[branch].stack !== stackName) stop(`Branch ${branch} already deploys to ${sites[branch].host}. Set --branch to give this site its own branch.`);

  // AWS
  if (!hasOidcProvider()) stop("GitHub can't sign in to this AWS account yet. Run the account command first.");
  let certArn = "";
  if (domain) {
    const cert = certificate(domain);
    if (cert?.Status !== "ISSUED") stop(cert ? `The certificate for ${domain} is still waiting for validation` : `No certificate in us-east-1 covers ${domain}. Run the account command with --zone ${domain.split(".").slice(1).join(".")}.`);
    certArn = cert.CertificateArn;
    done(`certificate ${cert.DomainName}`);
  }
  const current = stack(stackName);
  const params = Object.fromEntries((current?.Parameters ?? []).map((p) => [p.ParameterKey, p.ParameterValue]));
  if (current && params.GitHubSubject !== subject) stop(`${stackName} belongs to ${params.GitHubSubject}, not ${subject}. Choose another --name.`);
  if (current && params.DomainName && params.DomainName !== (domain ?? "") && !opts["change-domain"])
    stop(`${stackName} is live at ${params.DomainName}. Players' saves and installed Quest builds stay with the old address. Add --change-domain to move it anyway.`);
  // Check for a DNS conflict before creating anything.
  if (domain) {
    const now = await cname(domain, outputs(current).DistributionDomainName);
    if (now.state === "conflict") stop(`${domain} already points elsewhere (${now.text}). Remove that record in Cloudflare if this site should replace it.`);
  }

  // Project files. Anything the project changed is left alone.
  const node = existsSync(join(project, ".nvmrc")) ? "node-version-file: .nvmrc" : "node-version: lts/*";
  const branches = [...new Set([...Object.keys(sites), branch])];
  const files = [
    [".github/workflows/deploy-web.yml", workflow(branches, node), workflow(Object.keys(sites), node), branches.length > 1 ? ` Make sure its branches list has ${branches.join(" and ")}.` : ""],
    ["scripts/deploy-web.mjs", readFileSync(join(assets, "deploy-web.mjs"), "utf8"), null, ""],
  ];
  for (const [path, text, previous, hint] of files) {
    const file = join(project, path);
    const now = existsSync(file) ? readFileSync(file, "utf8") : null;
    if (now === text) done(path);
    else if (now === null || now === previous) await change(`${now === null ? "write" : "update"} ${path}`, () => { mkdirSync(dirname(file), { recursive: true }); writeFileSync(file, text); });
    else note(`${path} was changed in this project, so it was left alone.${hint}`);
  }

  const out = await change(`${current ? "update" : "create"} stack ${stackName}${current ? "" : " (bucket, CloudFront, deploy role), which takes about 5 minutes"}`, () =>
    deployStack(stackName, "site.yml", { DomainName: domain ?? "", CertificateArn: certArn, GitHubSubject: subject, ...(routes ? { AppRoutes: routes } : {}) }));
  const host = domain ?? out?.DistributionDomainName;
  if (domain) {
    if (out) await ensureCname(domain, out.DistributionDomainName, domain.split(".").slice(1).join("."), "so the address works");
    else await change(`DNS ${domain} CNAME to the new distribution (DNS only)`);
  }
  // Set last, because the workflow deploys a branch once it is listed here.
  await change(`list ${branch} -> ${host ?? "the new address"} in the WEB_SITES variable of ${repo}`, () => {
    sites[branch] = { host, stack: stackName, region, bucket: out.BucketName, distribution: out.DistributionId, edge: out.DistributionDomainName, role: out.DeployRoleArn, routes: out.AppRoutes !== "false" };
    run("gh", ["variable", "set", "WEB_SITES", "--repo", repo, "--body", JSON.stringify(sites)]);
  });
  todo.push(`Commit the project files and push them to ${branch}. The push deploys https://${host}.`);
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
  const missing = await get("/host-xr-app-check/missing.txt");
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
    zone: { type: "string" }, domain: { type: "string" }, name: { type: "string" }, repo: { type: "string" },
    branch: { type: "string" }, project: { type: "string" }, region: { type: "string" }, "app-routes": { type: "string" },
    "change-domain": { type: "boolean" }, apply: { type: "boolean" }, help: { type: "boolean", short: "h" },
  } });
  opts = values;
  const command = { account: setUpAccount, site: addSite, check }[positionals[0]];
  if (opts.help || !command) { console.log(USAGE); process.exit(opts.help ? 0 : 2); }
  await command();
  if (todo.length && opts.apply) console.log(`\nNext:\n${todo.map((t, i) => `  ${i + 1}. ${t}`).join("\n")}`);
  if (!opts.apply && positionals[0] !== "check") console.log("\nThis was a plan. Nothing changed. Add --apply to carry it out.");
} catch (e) {
  if (!(e instanceof Stop) && !e.code?.startsWith("ERR_PARSE_ARGS")) throw e;
  console.error(`\nStopped: ${e.message}`);
  process.exit(1);
}
