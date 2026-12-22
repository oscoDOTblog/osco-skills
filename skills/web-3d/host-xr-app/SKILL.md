---
name: host-xr-app
description: Put an IWSDK, Three.js or other static Vite app online on our own AWS setup, with a private S3 bucket, CloudFront, Cloudflare DNS and automatic GitHub Actions deploys. Use when a new XR project needs hosting, a domain or a deploy workflow, or when one of these deploys fails. Use instead of iwsdk-hosting when the app goes on AWS. Not for Vercel, server-side apps or packaging a Quest APK.
---

# Host an XR App

Set up hosting for a static web app so that every push to its main branch goes live on its own HTTPS address.

- **Once per AWS account:** a private bucket, GitHub sign-in to AWS and a wildcard certificate.
- **Once per app:** a folder in that bucket, a CloudFront distribution, a DNS record, a deploy role that can only touch that app, and a deploy workflow.

`scripts/host.mjs` does all of it. It prints a plan by default, changes nothing without `--apply`, and is safe to run again. Set SKILL to this directory.

## 1. Check the project

- It must build to static files in `dist/` with `npm run build`. The workflow also runs `npm test` if the project has that script.
- Settle the address before the first real players. Saves in local storage, XR permission and an installed Quest app all belong to one address and don't move to another.
- Give every app its own subdomain, such as `my-game.example.com`. Don't put apps in subfolders of one domain, because they would share saves and service workers.
- If the project already deploys somewhere, ask whether this replaces it. Don't turn off the old host until the new one passes step 5.

## 2. Check access

The user signs in themselves. Never ask for keys or tokens in chat, and never write them to a file.

- `aws sts get-caller-identity` works, with rights to create CloudFormation, S3, CloudFront, IAM and ACM resources. Confirm with the user that it is the right account.
- `gh auth status` works, with admin rights on the repository.
- `CLOUDFLARE_API_TOKEN` is set in the shell. The token needs Zone Read and DNS Edit for one zone. Without it, the script prints the DNS records to add by hand.

If this session can't reach AWS, give the user the commands to run and continue from their output.

## 3. Shared setup, once per account

Run the plan first. It finds an existing shared stack in the region by itself, whatever the stack is called, so skip this step if the plan shows both the stack and the certificate as `ok`.

```sh
node "$SKILL/scripts/host.mjs" shared --zone example.com --bucket example-xr-sites
```

Show the user the plan, get a yes, then run it again with `--apply`. The bucket can't be renamed later, so don't name it after one app. Use the same region for the shared setup and every app.

## 4. Add the app

Run from the app's repository:

```sh
node "$SKILL/scripts/host.mjs" app --domain my-game.example.com
```

Show the plan, get a yes, then add `--apply`. It creates the stack, the DNS record and the repository variables, and writes `.github/workflows/deploy-web.yml` and `scripts/deploy-web.mjs`. It never overwrites a file, DNS record or folder that belongs to something else. When it stops, tell the user why instead of working around it.

Leave out `--domain` and pass `--slug my-game` for a quick prototype on a `cloudfront.net` address. Run `node scripts/deploy-web.mjs dist --dry-run` to see how each file will be cached. Then commit the two files. Push only if the user asked for that, because the push deploys the app.

## 5. Check it

After the workflow passes:

```sh
node "$SKILL/scripts/host.mjs" check --domain my-game.example.com
```

Then open the address on a headset and enter XR. A passing check doesn't prove that the app runs there.

Report the address, what was created, any DNS records still to add and anything not tested. If a step fails, read [troubleshooting](references/troubleshooting.md). Read [how it works](references/how-it-works.md) before changing the templates, rolling back or removing an app.
