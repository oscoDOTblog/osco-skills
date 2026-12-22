# How it works

## Layout

```text
s3://example-xr-sites/     private, one per account
  my-game/                 CloudFront distribution -> https://my-game.example.com
  other-game/              CloudFront distribution -> https://other-game.example.com
```

Each app has its own stack, `xr-app-<slug>`. A problem in one app's distribution or role can't affect another. Use a separate AWS account for an app that belongs to someone else.

DNS records are set to DNS only in Cloudflare. CloudFront is already the CDN, and a second cache in front of it can keep serving an old build after a deploy.

## Sign-in from GitHub

The workflow gets short-lived AWS credentials through OIDC, so GitHub stores no AWS keys. The role trusts one branch of one repository. Repositories created since July 2026 have numeric IDs in their OIDC subject and older ones don't, so the script asks GitHub for the right form.

The build runs in a separate job without AWS access, so a bad npm package can't reach the account.

## Caching

| Files | Browser | Why |
| --- | --- | --- |
| Names that Vite made from the content, such as `assets/index-AbCd1234.js` | 1 year | A changed file gets a new name |
| Everything else, including models, audio and `public/assets/` | Checks on every load | The name stays the same when the content changes |

Import a model from `src/` instead of keeping it in `public/` to give it a hashed name and the one-year cache.

Each deploy uploads assets first and pages last, removes files that are gone from the build, and clears CloudFront. Old hashed bundles stay for 14 days after the last deploy that used them, so open pages keep working.

## Roll back

Run the workflow again from the last good commit's run in the Actions tab, or revert the commit and push. S3 also keeps replaced files for 7 days.

## Remove an app

These steps can't be undone, so confirm each one with the user first.

1. Delete the DNS record in Cloudflare.
2. Delete the `xr-app-<slug>` stack.
3. Delete the app's folder in the bucket and the repository variables that start with `WEB_` or `AWS_`.

Leave the shared stack, the certificate and its validation record in place. Every other app needs them.
