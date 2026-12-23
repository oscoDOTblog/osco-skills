# OSCO Skills

Skills are grouped by use case under `skills/<use-case>/<skill-name>/`. Install commands use only the skill name, so they don't change when a skill moves between groups.

- [Design systems](#design-systems): visual styles to apply to web apps
- [AI workflows](#ai-workflows): planning, checking, and automating AI-assisted work
- [Web 3D](#web-3d): three.js, React Three Fiber, WebGPU, and XR on the web

To add a skill, put it in the use-case folder that fits, or create a new one, and add an entry under that heading here.

## Design systems

### [sao-main-menu-web](skills/design-systems/sao-main-menu-web/SKILL.md)

Sword Art Online launcher and dashboard styling: light panels on charcoal, angular cuts, and HP-bar statuses. Previously installed as `sao-ux-web`; use the new name in install commands and skill references.

```sh
npx skills add oscoDOTblog/osco-skills --skill sao-main-menu-web
```

### [sao-menu-icons](skills/design-systems/sao-menu-icons/SKILL.md)

Round two-tone SVG icons in the Sword Art Online menu style. Includes 25 original starter glyphs, drawing rules for new ones, and a dependency-free script that builds every state: selected, idle, light, dark, confirm, and cancel, for light and dark pages.

```sh
npx skills add oscoDOTblog/osco-skills --skill sao-menu-icons
```

### [sao-motion-lab-web](skills/design-systems/sao-motion-lab-web/SKILL.md)

Link Start's visual style for any website: near-black and warm-ivory themes, restrained amber accents, bold titles, and small monospace labels.

```sh
npx skills add oscoDOTblog/osco-skills --skill sao-motion-lab-web
```

### [sway-styling-web](skills/design-systems/sway-styling-web/SKILL.md)

The dtp-tunes visual system for web apps: quiet charcoal surfaces, one hot-pink accent, compact system typography, and responsive layout and component recipes.

```sh
npx skills add oscoDOTblog/osco-skills --skill sway-styling-web
```

### [manga-arcade-web](skills/design-systems/manga-arcade-web/SKILL.md)

Manga arcade menus and HUDs: slanted paper plates, thick ink borders, hard shadows, and an orange-to-yellow selected bar. Includes framework-free CSS and a sample page.

```sh
npx skills add oscoDOTblog/osco-skills --skill manga-arcade-web
```

## AI workflows

### [stress-test-ai-work](skills/ai-workflows/stress-test-ai-work/SKILL.md)

Challenge assumptions, turn vague requirements into pass/fail checks, and verify AI-assisted work before automating recurring tasks.

```sh
npx skills add oscoDOTblog/osco-skills --skill stress-test-ai-work
```

## Web 3D

Each skill covers one job and works on its own:

| I want to | Skill |
| --- | --- |
| Decide or check how assets look | [direct-xr-art](#direct-xr-art) |
| Give a scene an anime twilight look | [anime-dusk-xr](#anime-dusk-xr) |
| Make a 3D model | [build-xr-assets](#build-xr-assets) |
| Place models in a scene | [build-xr-worlds](#build-xr-worlds) |
| Check an exported GLB file | [audit-xr-glb](#audit-xr-glb) |
| Fix a slow or heavy app | [web-3d-perf-budget](#web-3d-perf-budget) |
| Add gameplay, multiplayer or live data | [web-3d-live-experience](#web-3d-live-experience) |
| Steer by tilting the phone | [add-tilt-controls](#add-tilt-controls) |
| Build a cockpit with a grabbable wheel (draft) | [build-vr-cockpit](#build-vr-cockpit) |
| Put an app online | [host-xr-app](#host-xr-app) |

### [direct-xr-art](skills/web-3d/direct-xr-art/SKILL.md)

Capture material values from a reference GLB and check new models for visual consistency. Includes example profiles for GateBoss tools and Tideline street props, plus guidance for comparing shape, scale, and readability.

```sh
npx skills add oscoDOTblog/osco-skills --skill direct-xr-art
```

### [anime-dusk-xr](skills/web-3d/anime-dusk-xr/SKILL.md)

Violet mist, a peach sunset, hard cel shading, and ink lines for Three.js and IWSDK scenes, with no real-time lights. Includes a shader module for `WebGLRenderer` and a demo scene. Not yet tested in a headset.

```sh
npx skills add oscoDOTblog/osco-skills --skill anime-dusk-xr
```

### [build-xr-assets](skills/web-3d/build-xr-assets/SKILL.md)

Generate editable Blender models from Python recipes. Export GLBs at multiple detail levels, check attachment points, and keep collision meshes separate from visible geometry.

```sh
npx skills add oscoDOTblog/osco-skills --skill build-xr-assets
```

### [build-xr-worlds](skills/web-3d/build-xr-worlds/SKILL.md)

Populate Three.js and WebXR scenes with repeatable scenery. Includes a JavaScript helper for seeded placement, path clearance, and stable detail transitions as the camera moves.

```sh
npx skills add oscoDOTblog/osco-skills --skill build-xr-worlds
```

### [audit-xr-glb](skills/web-3d/audit-xr-glb/SKILL.md)

Check exported GLB files. A dependency-free Node script reports size, draw calls, triangles, and textures, and can fail CI. A second script previews models in Chromium with Three.js and Python Playwright and checks dimensions, attachment points, and detail levels.

```sh
npx skills add oscoDOTblog/osco-skills --skill audit-xr-glb
```

### [web-3d-perf-budget](skills/web-3d/web-3d-perf-budget/SKILL.md)

Budget-first workflow for browser 3D (three.js, React Three Fiber, WebGPU) that holds up on phones and Quest headsets: download, draw-call, and frame-time limits, choosing textures and shadows by cost, stepping quality down when frames are missed, and testing on real devices. Based on patterns from Shopify's BFCM 2026 skate game.

```sh
npx skills add oscoDOTblog/osco-skills --skill web-3d-perf-budget
```

### [web-3d-live-experience](skills/web-3d/web-3d-live-experience/SKILL.md)

Gameplay feel, multiplayer, live data, sharing, and post-launch planning for browser 3D. Based on patterns from Shopify's BFCM 2026 skate game.

```sh
npx skills add oscoDOTblog/osco-skills --skill web-3d-live-experience
```

### [add-tilt-controls](skills/web-3d/add-tilt-controls/SKILL.md)

Tilt steering for phone browser games. Includes a dependency-free module that handles the iPhone permission prompt, both landscape directions, centering, smoothing, and falling back to on-screen controls.

```sh
npx skills add oscoDOTblog/osco-skills --skill add-tilt-controls
```

### [build-vr-cockpit](skills/web-3d/build-vr-cockpit/SKILL.md)

**Draft.** Seated VR cockpits with a wheel, levers, and shifter the player grabs by hand, plus vibration and motion comfort. Includes a wheel helper for one or two hands. Needs tuning in a headset.

```sh
npx skills add oscoDOTblog/osco-skills --skill build-vr-cockpit
```

### [host-xr-app](skills/web-3d/host-xr-app/SKILL.md)

Host an IWSDK or other static Vite app on your own AWS account: private S3 bucket, CloudFront, Cloudflare DNS, and a GitHub Actions deploy on every push. One script sets up the account once, then adds each site with one command, including a separate dev site for another branch. It shows a plan before changing anything.

```sh
npx skills add oscoDOTblog/osco-skills --skill host-xr-app
```
