# Troubleshooting

| Symptom | Likely cause and fix |
| --- | --- |
| `Not authorized to perform sts:AssumeRoleWithWebIdentity` | The role doesn't match the repository or branch. This happens after a rename or transfer. Compare the stack's `GitHubSubject` parameter with `gh api repos/OWNER/REPO/actions/oidc/customization/sub`. Also check that the deploy job has no `environment:`, which changes the subject. |
| The deploy job is skipped | The `WEB_SITES` variable has no entry for this branch. Run the script's `site` command with `--branch`. |
| A push to `dev` doesn't start the workflow | The workflow file must exist on `dev`, with `dev` in its `branches` list. |
| The live site differs from the build | If one file type fails, compare its headers with the dry run. If only `/deploy-web-route-check` fails, the stack's `AppRoutes` parameter and the site's `routes` value in `WEB_SITES` don't match. Run the `site` command again. |
| The certificate stays pending | The validation record is missing or proxied in Cloudflare. If the zone has CAA records, one must allow `amazon.com`. |
| The stack fails because the hostname is in use | Another CloudFront distribution still lists it. Remove it there first. |
| The stack is in `ROLLBACK_COMPLETE` | The first creation failed. Read the reason in its events, fix it, delete the stack and run the script again. |
| The new address doesn't resolve | DNS can take a few minutes. A device that looked it up too early may remember the failure for longer. |
| An old build still shows | Check that the Cloudflare record is DNS only. Then check the app's service worker, which can serve its own cached files. |
| A model or `.wasm` file fails to load only when hosted | File names are case-sensitive on S3 but not on most Macs and Windows PCs. Compare the request with the name in `dist/`. |
| `.well-known/assetlinks.json` is missing | It belongs in `public/.well-known/`. The workflow needs `include-hidden-files: true` on its upload step. |
| The app loads but XR doesn't start | Open the `https` address directly. In an iframe, the page needs `allow="xr-spatial-tracking"`. |
