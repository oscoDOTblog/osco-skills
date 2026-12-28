# OSCO Skills website

Run from the repository root with Node 22.12+ and Python 3.9+.

```sh
npm ci
npm test
npm run dev
npm run build
npm run preview
```

The static build lands in root `dist/`. Use the hosting recipe's app-route fallback for deep links. Deploy only the build directory. No AWS resources, CI deploy triggers or secrets are required to preview.

## Content

- The catalog generator runs before dev and build. Restart dev after editing skills or workflows. It reads skill front matter, the first heading, README summaries, workflow manifests and their guides. It rejects duplicate skill names and dangling steps.
- The site includes skill summaries and installation commands. Full instructions link to GitHub. Set VITE_SOURCE_REF to the commit when previewing unmerged content. The install CLI reads the public repository's default branch.
- The Night Heron study uses the existing sedan from wrap-xr-liveries. The Night Heron texture is a WebP copy of the skill's sample color map. Reproduce the PNG with the skill's paint command at size=2048 using the bundled sedan.glb, details.json and heron.json.
- The Silver Evo X history lives in `showcases/evo-x/showcase.json`. Source and web sizes are decimal bytes. V4 has three levels. Six Silver web exports are tracked under `website/public/studies/evo-x/`. No source archives, wrapped Evo X models or embedded galleries are required.
- The six filenames are the manifest IDs with a .glb extension. Run the tests, then rebuild. Partial sets fail. The viewer expects a shared origin, metres, +Y up and +Z forward. The example web copies use Meshopt with retained triangle counts.
- The catalog generator checks the public file list before Vite copies it to the build. Never publish a local review build or add unapproved files to the deployment environment. Use a clean checkout for public builds.

## Review

Test history links by reloading directly on a workflow or skill, check keyboard navigation and both themes at phone width, and verify the model switches between solid and wireframe. Check /showcases/evo-x/compare/v3/v4-near in both split modes. The browser viewer is for model inspection. Use device measurements for headset performance.
