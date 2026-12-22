# How it works

## Layout

| Branch | Stack | Address |
| --- | --- | --- |
| `main` | `xr-app-my-game` | `https://my-game.example.com` |
| `dev` | `xr-app-my-game-dev` | `https://my-game-dev.example.com` |

Each stack has its own bucket, distribution and deploy role, so a problem in one site can't affect another. Only the certificate and GitHub's sign-in to the account are shared.

The repository variable `WEB_SITES` lists the sites by branch. It holds no secrets. The workflow reads the entry for the branch it runs on, and skips the deploy when there is none.

DNS records are set to DNS only in Cloudflare. CloudFront is already the CDN, and a second cache in front of it can keep serving an old build after a deploy.

## Sign-in from GitHub

The workflow gets short-lived AWS credentials through OIDC, so GitHub stores no AWS keys. The role trusts one branch of one repository. Repositories created since July 2026 have numeric IDs in their OIDC subject and older ones don't, so the script asks GitHub for the right form.

The build runs in a separate job without AWS access, so a bad npm package can't reach the account.

## In-app routes

A CloudFront function serves `index.html` for any path whose last part has no dot, so a link to `/settings` works when opened directly. A missing file such as `/models/old.glb` still returns 404. Paths under `/.well-known/` are left alone.

## Caching

| Files | Browser | Why |
| --- | --- | --- |
| Names that Vite made from the content, such as `assets/index-AbCd1234.js` | 1 year | A changed file gets a new name |
| Everything else, including models, audio and `public/assets/` | Checks on every load | The name stays the same when the content changes |

Import a model from `src/` instead of keeping it in `public/` to give it a hashed name and the one-year cache.

Each deploy uploads assets first and pages last, removes files that are gone from the build, clears CloudFront, then compares every live file with the build. Old hashed bundles stay for 14 days after the last deploy that used them, so open pages keep working.

## Roll back

Run the workflow again from the last good commit's run in the Actions tab, or revert the commit and push. S3 also keeps replaced files for 7 days.

## Remove a site

These steps can't be undone, so confirm each one with the user first.

1. Delete the DNS record in Cloudflare.
2. Remove the branch from the `WEB_SITES` variable and from the workflow's `branches` list.
3. Delete the site's `xr-app-` stack. This keeps the bucket, so empty and delete it separately.

Leave the certificate, its validation record and the GitHub OIDC provider in place. Every other site needs them.
