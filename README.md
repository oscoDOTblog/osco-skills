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

## AI workflows

### [stress-test-ai-work](skills/ai-workflows/stress-test-ai-work/SKILL.md)

Challenge assumptions, turn vague requirements into pass/fail checks, and verify AI-assisted work before automating recurring tasks.

```sh
npx skills add oscoDOTblog/osco-skills --skill stress-test-ai-work
```

## Web 3D

### [web-3d-perf-budget](skills/web-3d/web-3d-perf-budget/SKILL.md)

Budget-first workflow for browser 3D (three.js, React Three Fiber, WebGPU) that holds up on phones: draw-call, texture, shadow, character, physics, multiplayer, and engagement patterns distilled from Shopify's BFCM 2026 skate game, plus a dependency-free GLB budget checker for CI.

```sh
npx skills add oscoDOTblog/osco-skills --skill web-3d-perf-budget
```

### [direct-xr-art](skills/web-3d/direct-xr-art/SKILL.md)

Capture material values from a reference GLB and check new models for visual consistency. Includes example profiles for GateBoss tools and Tideline street props, plus guidance for comparing shape, scale, and readability.

```sh
npx skills add oscoDOTblog/osco-skills --skill direct-xr-art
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

Preview GLBs in Chromium with Three.js and Python Playwright. Check dimensions, attachment points, draw calls, and triangle counts across detail levels before testing on a headset.

```sh
npx skills add oscoDOTblog/osco-skills --skill audit-xr-glb
```

### [build-avmt-objects](skills/web-3d/build-avmt-objects/SKILL.md)

Create original Mandarin vocabulary props and matching text-free cards for [A Very Mandarin Time](https://github.com/oscoDOTblog/atos-avmt). Includes editable apple and book recipes, a proposed ink-inspired palette, and a Blender 4.x renderer for static GLBs. Use the shared Web 3D skills above for batch exports, material checks and browser previews.

```sh
npx skills add oscoDOTblog/osco-skills --skill build-avmt-objects
```

Example request with Astra 6.3 High selected in your client

> Use $build-avmt-objects to make 水 and 茶 as a matched pair. Show how a learner can tell them apart without color or text. Deliver editable Blender files, GLBs and transparent cards for review.

| 苹果 | 书 |
| --- | --- |
| ![Apple with a folded leaf](skills/web-3d/build-avmt-objects/assets/apple.png) | ![Indigo thread-bound book](skills/web-3d/build-avmt-objects/assets/book.png) |
