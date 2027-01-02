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
- Every generated model lives in a study: one folder in `showcases/` with a showcase.json. The banners at /showcases and the study pages are built from these files.
- Sizes are decimal bytes. The viewer expects a shared origin, metres, +Y up and +Z forward for vehicles. Other objects are scaled to fit. The web copies use Meshopt with retained triangle counts and carry no pictures, unless `images` states how many.
- Night Heron V2 can be rebuilt with `showcases/evo-x/night-heron/make.sh`. V1 is the sample of wrap-xr-liveries. The apple, book, helmet and trees come from the example commands of their skills.
- The catalog generator checks the public file list before Vite copies it to the build. Never publish a local review build or add unapproved files to the deployment environment. Use a clean checkout for public builds.
- During `npm run dev` (or `./shorts ui`), a dev-only `/stories` route reads local skate-short series from `stories/` (or `SHORTS_DIR`) to preview progress, character sheets, contact sheets and rendered drafts live. `npm run build` strips this route and never bundles `stories/`.
- The **Upload** tab of an episode posts through [Immria](https://immria.com), using the same code as the [immria-uploads](../skills/video/immria-uploads/SKILL.md) skill. Put `IMMRIA_API_TOKEN` in `.env.local` in the repository root. Only the dev server reads it, and it only answers to localhost. `local-uploads.mjs` has the endpoints.

## Add a model

A study is one use case. Its `branches` are the AI models that worked on it, and every branch gets its own column in the version timeline. Equal versions share a row and can be compared with one click.

1. Add the model to the showcase.json of its use case with a `branch`, a `version` and `made`, the UTC time it was first committed. Set `kind` to `base` for the plain car or `livery` for the car with its artwork. They get separate cards, and with several AI models separate rows. Several models of one version also get a `variant`: the name of the paint, then the detail level, such as `Silver Near`. No website code changes.
2. For another AI model, add a branch with its `model`, `short` name, `provider` (`claude` or `codex`), `title` and `cover`. For another provider, also extend the lists in `website/catalog.mjs` and `website/src/studies.ts`.
3. Put the files in `website/public/studies/<id>/`. They must match the manifest exactly, or the build fails.

| File | Needed |
| --- | --- |
| `<model>.glb` | Always |
| `<model>-card.webp` | Always, 1280 × 800 with transparency. `python website/cards.py <id> <model>` takes it from the site's own viewer |
| `<model>-<finish>.webp`, `<model>-<finish>-gloss.webp` | For each of the `finishes` of its branch. They go on the material called `paint` |
| `<model>-<finish>-card.webp` | For each finish with the `kind` `base`. The livery uses the plain `<model>-card.webp` |
| `<model>-relief.webp` | With `"relief": true` |

For a longer vehicle, use a study-level `frameScale` above 1 to move the camera back. The Challenger uses 1.16 to keep the splitter above the wipe slider.

With `finishes`, one GLB serves as base and livery, and each finish has an `id`, a `title` and a `kind`. The site turns them into separate models: `heron-v6-near` is the livery and `heron-v6-near-silver` the base. If the title or note of a model is about its artwork, add `base` with another `title` or `note` for the plain car.

A model may set `compareWith` to the exact model ID to compare by default. Use this to keep the finish and detail level the same across revisions. For an approved editable Blender master, set `blend` to its lowercase, hyphenated filename and publish it as described below. The viewer links to the selected GLB and its Blender master. Several levels can share one master. Reopen packed sources without the original texture folder before publishing. 
**Blender masters are in GitHub releases, not in git,** because every version would make each clone bigger. The release is called `blender-<id>`, and `showcases/<id>/source/SHA256SUMS` lists its files. To add one, upload it before opening the pull request:

```sh
gh release upload blender-challenger showcases/challenger/source/v7-amiya.blend
(cd showcases/challenger/source && sha256sum v7-amiya.blend >> SHA256SUMS)    # on a Mac: shasum -a 256
```

`node website/blender.mjs` compares the list with the releases, and runs on pull requests that change it. To get the files: `gh release download blender-challenger -D showcases/challenger/source`.

`references` shows the pictures a use case began with above its timeline: a `title`, a `note` and `images`, each with a `file` in the same folder and an `alt` text. Credit other people's characters or photos in the note.

A new folder in `showcases/` becomes a new banner. `"listed": false` keeps a study off that page. It stays reachable by its address and from the page of its skill. Without `branches`, a study shows a plain list, and each model needs a `provider`. `"vehicle": true` turns on wheel shadows and the steering slider. Add `"steer": false` to a car without `NODE_Steer_FL` and `NODE_Steer_FR`, and `"turn": 180` to an object that faces backwards. `"mechanical": true` turns on the panel for moving parts. It expects the node names in [mechanics.mjs](src/mechanics.mjs), with `NODE_Door_L` and `NODE_Door_R`, or `"doors": 4` with `NODE_Door_FL` to `NODE_Door_RR`. `cockpit` names the near model that the cockpit button opens.

With `branches`, the study page picks cars from a map: one row per AI model, one square per version. Paint and detail level belong to both cars of a comparison, and "Base vs livery" shows one car both ways. The rules are in [choose.mjs](src/choose.mjs). Each combination of branch, version, `kind` and detail level must exist only once, and the tests check it.

## Review

Test history links by reloading directly on a workflow or skill, check keyboard navigation and both themes at phone width, and verify the model switches between solid and wireframe. Pick cars on the version map, switch paint and detail, and try Base vs livery. Check /showcases/evo-x/compare/v3/v4-near and /showcases/evo-x/compare/v2/heron-v2 in both split modes. The browser viewer is for model inspection. Use device measurements for headset performance.
