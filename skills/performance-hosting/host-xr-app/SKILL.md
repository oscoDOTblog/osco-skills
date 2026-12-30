---
name: host-xr-app
description: Put an IWSDK, Three.js or other static Vite app online on our own AWS setup, with a private S3 bucket, CloudFront, Cloudflare DNS and automatic GitHub Actions deploys. Use when a new XR project needs hosting, a domain, a dev site or a deploy workflow, or when one of these deploys fails. Use instead of iwsdk-hosting when the app goes on AWS. Not for Vercel, server-side apps or packaging a Quest APK.
---

# Host an XR App

Set up hosting for a static web app so that every push to a branch goes live on that branch's own HTTPS address.

- **Once per AWS account:** GitHub sign-in to AWS, and a wildcard certificate for the domain.
- **Once per site:** a private bucket, a CloudFront distribution, a DNS record and a deploy role for one branch.

A project usually has one site for `main` and can add a second for `dev`. They share nothing, so dev can't change production.

`scripts/host.mjs` does all of it. It prints a plan by default, changes nothing without `--apply`, and is safe to run again. Set SKILL to this directory.

## Production handoff gate for new XR prototypes

For new projects following the Vercel-first review workflow, defer AWS hosting until the owner explicitly approves the exact Vercel review revision and authorizes the AWS handoff. Use deploy-xr-preview first; retain the review URL, commit, review evidence and approval. A successful build or merged PR is not approval. Before the gate, do not create resources, configure AWS deploy workflows or change DNS. This is not a requirement to migrate existing AWS-hosted apps or to delay their authorized maintenance.

## 1. Check the project

- It must build to static files in `dist/` with `npm run build`. The workflow also runs `npm test` if the project has that script.
- If the project already deploys to AWS with its own workflow, keep using that. The script stops when it finds one.
- If it deploys somewhere else, ask whether this replaces it. Don't turn off the old host until the new one passes step 5.
- Settle the address before the first real players. Saves in local storage, XR permission and an installed Quest app all belong to one address and don't move to another.
- Give every site its own subdomain, such as `my-game.example.com`. Apps in subfolders of one domain would share saves and service workers.

## 2. Check access

The user signs in themselves. Never ask for keys or tokens in chat, and never write them to a file.

- `aws sts get-caller-identity` works, with rights to create CloudFormation, S3, CloudFront, IAM and ACM resources. Confirm with the user that it is the right account.
- `gh auth status` works, with admin rights on the repository.
- `CLOUDFLARE_API_TOKEN` is set in the shell. The token needs Zone Read and DNS Edit for one zone. Don't add it to GitHub, because deploys never change DNS. Without it, the script prints the DNS records to add by hand.

If this session can't reach AWS, give the user the commands to run and continue from their output.

## 3. Set up the account, once

```sh
node "$SKILL/scripts/host.mjs" account --zone example.com
```

Skip the rest of this step if the plan shows only `ok` lines. Otherwise show the user the plan, get a yes, then run it again with `--apply`.

## 4. Add a site

Run from the app's repository:

```sh
node "$SKILL/scripts/host.mjs" site --domain my-game.example.com
```

Show the plan, get a yes, then add `--apply`. It creates the stack and the DNS record, lists the site in the repository variable `WEB_SITES`, and writes `.github/workflows/deploy-web.yml` and `scripts/deploy-web.mjs`. It never overwrites a file, DNS record or stack that belongs to something else. When it stops, tell the user why instead of working around it.

- **Dev site:** run it again with `--domain my-game-dev.example.com --branch dev`. The dev site is public too.
- **Several HTML pages:** add `--app-routes false`. By default, a path without a file extension, such as `/settings`, serves the app, as the Vite dev server does.
- **Quick prototype:** replace `--domain` with `--name my-game` to use a `cloudfront.net` address.
- **More checks:** if the project has linting or browser tests, add them to the workflow's `build` job, not to `deploy`.

Run `node scripts/deploy-web.mjs dist --dry-run` to see how each file will be cached. Then commit the project files. Push only if the user asked for that, because the push deploys the site.

## 5. Check it

The workflow compares every live file with the build, and works before the DNS record exists. After it passes:

```sh
node "$SKILL/scripts/host.mjs" check --domain my-game.example.com
```

This also checks DNS and the HTTPS redirect. Then open the address on a headset and enter XR. A passing check doesn't prove that the app runs there.

Report the address, what was created, any DNS records still to add and anything not tested. If a step fails, read [troubleshooting](references/troubleshooting.md). Read [how it works](references/how-it-works.md) before changing the templates, rolling back or removing a site.
