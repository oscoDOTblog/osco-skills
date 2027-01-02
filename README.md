# OSCO Skills

[Website setup and preview](website/README.md) · [Add a model to the showcase](website/README.md#add-a-model)

Install any skill by name:

```sh
npx skills add oscoDOTblog/osco-skills --skill <name>
```

You can list several names after `--skill`. Install only what a project needs, because every installed skill adds to what the agent reads.

**Jump to:** [Workflows](#workflows) · [Web styles](#web-styles) · [XR art](#xr-art) · [Gameplay](#gameplay) · [Performance and hosting](#performance-and-hosting) · [Store release](#store-release) · [Video](#video) · [AI workflows](#ai-workflows)

## Workflows

Follow a guide across multiple skills. Each folder contains a WORKFLOW.md for people and a workflow.json with ordered steps, skill names and acceptance checks for the catalog. Install the skills by name. Keep individual skill references and automation in their original folders. Run `python3 workflows/check.py` to verify the guides.

**When to use each XR game workflow**

![Flow diagram: Market to XR plan, XR plan to MVP, then play it on your headset. If it is worth keeping, XR playtest rounds repeat, with XR MVP to objects and XR characters as side trips. Quest store release comes last.](workflows/xr-game-map.svg)

Games aim for [Quest 2 as the slowest headset](skills/performance-hosting/web-3d-perf-budget/references/quest-2.md), which leaves room to spare on Quest 3.

You can start partway. With your own idea, skip the market research in part 1 and go straight to writing the plan. Do the first pass of Meta's requirements as soon as you decide to publish, not at the end.

| Workflow | Outcome |
| --- | --- |
| [Market to XR plan](workflows/market-to-xr-plan/WORKFLOW.md) | Part 1 of the XR game pipeline. Research what is worth building and end with one approved game plan in its own repository. Builds nothing. |
| [XR plan to MVP](workflows/xr-plan-to-mvp/WORKFLOW.md) | Part 2. Let an agent turn an approved plan into a playable IWSDK MVP, then test it on your headset. |
| [XR MVP to objects](workflows/xr-mvp-to-objects/WORKFLOW.md) | Part 3. List the objects the game needs, approve one style sheet, then have Astra or Meshy make them and revise. |
| [XR characters](workflows/xr-characters/WORKFLOW.md) | An extension of part 3. Plan few bodies with many looks, prove one in the game, then make the rest. |
| [XR playtest rounds](workflows/xr-playtest-rounds/WORKFLOW.md) | Part 4, and it repeats. Turn your headset notes into up to five proven changes, a health check and a short checklist. |
| [XR vehicle production](workflows/xr-vehicle-production/WORKFLOW.md) | Build a rigid car from measured references, test three detail levels and optionally publish a versioned showcase. |
| [Concept to XR asset](workflows/concept-to-xr-asset/WORKFLOW.md) | Turn an approved image into a reusable model and capture its visual rules. |
| [AVMT vocabulary production](workflows/avmt-vocabulary-production/WORKFLOW.md) | Build vocabulary props and matching cards for A Very Mandarin Time. |
| [Quest store release](workflows/quest-store-release/WORKFLOW.md) | Check Meta's requirements and prepare a reviewable store media and data-use package. |
| [Skate short production](workflows/skate-short-production/WORKFLOW.md) | Turn one skateboarding story into a sourced, captioned vertical video, on the web or your own computer. Google Flow shots are optional. |

### Make skate shorts from a clone

Clone this repository and make the whole video on your own computer: script, narration, animation, captions and sound. Needs Python 3.10 to 3.13,
ffmpeg and Chrome. On a Mac, `brew install python@3.13 ffmpeg` covers the first two.

```sh
git clone https://github.com/oscoDOTblog/osco-skills && cd osco-skills
./shorts setup    # once; downloads the narrator, about 350 MB
opencode          # then ask: make a skate short about the first skateboards
```

OpenCode finds the skill by itself. Pick a model that can see images, because it checks its own frames. The assistant researches, writes and draws the
scenes as code. Your computer makes the audio and video, so there are no video credits. `./shorts help` lists the commands to run yourself.
For generated footage in some shots, ask for Google Flow. That uses your Flow credits or a paid Gemini API key.

Every series is saved in `stories/`, which git ignores. That also means GitHub has no copy, and `git clean -x` would delete it, so back it up. To
bring in a series you started elsewhere, put its folder in `stories/`.

## Web styles

A complete look for menus, dashboards and pages.

| Skill | The look |
| --- | --- |
| [manga-arcade-web](skills/design-systems/manga-arcade-web/SKILL.md) | Manga arcade racer: slanted plates, ink borders, orange selected bar |
| [sao-main-menu-web](skills/design-systems/sao-main-menu-web/SKILL.md) | Sword Art Online launcher: light panels on charcoal, HP-bar statuses |
| [sao-menu-icons](skills/design-systems/sao-menu-icons/SKILL.md) | Round two-tone SVG icons to match, with 26 starter glyphs |
| [sao-motion-lab-web](skills/design-systems/sao-motion-lab-web/SKILL.md) | Link Start: near-black or warm ivory, small amber accents |
| [sway-styling-web](skills/design-systems/sway-styling-web/SKILL.md) | dtp-tunes: quiet charcoal with one hot-pink accent |

## XR art

Models, worlds and the look of a 3D scene, for Three.js, WebXR and IWSDK.

**Which one do I use?**

| You want to | Start with |
| --- | --- |
| Turn a picture or idea into an object | model-from-concept-art |
| Make a simple prop without a picture to match | build-xr-assets |
| Make all the objects a working game needs | make-xr-objects, which runs the others |
| Make people or other characters with a skeleton | make-xr-characters |
| Set the look of a game, or check that new models fit it | direct-xr-art |
| Make a fast, playful flight film or web page over clouds, sea and fields | sky-flight-look |
| Make a matching set | model-from-concept-art for the first one, then direct-xr-art to save its look for the rest |
| Put artwork, numbers or team colors on a car | wrap-xr-liveries |
| Calibrate left and right panel images on a Blender master | design-xr-liveries |
| Compare model revisions at identical scale | build-xr-gallery |
| Make a word for A Very Mandarin Time | build-avmt-objects, which runs the others |

The four that work together on one object:

```sh
npx skills add oscoDOTblog/osco-skills --skill model-from-concept-art direct-xr-art build-xr-assets audit-xr-glb
```

Each project sets its own number of concept rounds and its Meta Quest limits in one [project.json](skills/xr-art/model-from-concept-art/assets/project.json).

| Skill | Use it to |
| --- | --- |
| [direct-xr-art](skills/xr-art/direct-xr-art/SKILL.md) | Decide how a set of 3D assets should look, and check new ones match |
| [anime-dusk-xr](skills/xr-art/anime-dusk-xr/SKILL.md) | Give a scene a cel-shaded violet twilight without real-time lights |
| [sky-flight-look](skills/xr-art/sky-flight-look/SKILL.md) | Make whimsical flights with sculpted clouds and rush blur, on a web page, as a film or as image prompts (not headset-ready) |
| [bake-xr-lighting](skills/xr-art/bake-xr-lighting/SKILL.md) | Bake soft shadows and bounced light, also for things that move |
| [model-from-concept-art](skills/xr-art/model-from-concept-art/SKILL.md) | Turn concept art into a 3D model, refined in rounds until it matches |
| [build-xr-vehicles](skills/xr-art/build-xr-vehicles/SKILL.md) | Build a measured sport sedan with steering pivots and check the exported wheels |
| [optimize-xr-vehicles](skills/xr-art/optimize-xr-vehicles/SKILL.md) | Batch rigid vehicle parts and export three levels with independent paint and pivots |
| [build-xr-gallery](skills/xr-art/build-xr-gallery/SKILL.md) | Inspect local GLBs side by side with shared camera and lighting |
| [build-xr-assets](skills/xr-art/build-xr-assets/SKILL.md) | Make low-poly models in Blender and export them as GLB |
| [make-xr-characters](skills/xr-art/make-xr-characters/SKILL.md) | Order, rig, repair and recolor a small cast, and match their walk to their speed |
| [build-xr-hero-assets](skills/xr-art/build-xr-hero-assets/SKILL.md) | Make a detailed centerpiece model, or shrink a heavy one, and bake it for a headset |
| [design-xr-liveries](skills/xr-art/design-xr-liveries/SKILL.md) | Calibrate side-specific art to surveyed panels on the Blender master |
| [paint-xr-textures](skills/xr-art/paint-xr-textures/SKILL.md) | Paint seamless surfaces, signs and wet roads from a script |
| [wrap-xr-liveries](skills/xr-art/wrap-xr-liveries/SKILL.md) | Paint a livery onto a car so it runs across the doors, and swap it in the game |
| [grow-xr-plants](skills/xr-art/grow-xr-plants/SKILL.md) | Grow trees and grass, and fill a scene with thousands of them |
| [build-xr-worlds](skills/xr-art/build-xr-worlds/SKILL.md) | Lay out terrain, plants and props in a scene |
| [audit-xr-glb](skills/xr-art/audit-xr-glb/SKILL.md) | Check an exported GLB's size, triangles and textures |

### For one project

| Skill | Use it to |
| --- | --- |
| [build-avmt-objects](skills/xr-art/avmt/build-avmt-objects/SKILL.md) | Make Mandarin vocabulary props, people, phrase scenes and matching cards for A Very Mandarin Time |

## Gameplay

Controls, tracks, and what players do.

| Skill | Use it to |
| --- | --- |
| [add-tilt-controls](skills/gameplay/add-tilt-controls/SKILL.md) | Steer by tilting a phone, with an on-screen fallback |
| [build-vr-cockpit](skills/gameplay/build-vr-cockpit/SKILL.md) (draft) | Build a seated VR cockpit with a grabbable wheel and levers |
| [interact-xr-vehicles](skills/gameplay/interact-xr-vehicles/SKILL.md) | Move hinged and sliding vehicle parts, switch lights and keep control state across detail levels |
| [build-race-tracks](skills/gameplay/build-race-tracks/SKILL.md) | Make circuits or roads with a racing line and computer rivals |
| [build-vehicle-sound](skills/gameplay/build-vehicle-sound/SKILL.md) | Give vehicles live engine, tire and wind sound without recordings |
| [add-online-racing](skills/gameplay/add-online-racing/SKILL.md) | Add ghosts, a checked leaderboard and two-player races |
| [web-3d-live-experience](skills/gameplay/web-3d-live-experience/SKILL.md) | Plan game feel, multiplayer, live data and sharing |

## Performance and hosting

| Skill | Use it to |
| --- | --- |
| [web-3d-perf-budget](skills/performance-hosting/web-3d-perf-budget/SKILL.md) | Set speed and size limits, and fix a slow 3D app |
| [playtest-web-game](skills/performance-hosting/playtest-web-game/SKILL.md) | Let a robot play a game, photograph every place and flag glitches |
| [host-xr-app](skills/performance-hosting/host-xr-app/SKILL.md) | Put an app online with S3, CloudFront, Cloudflare and GitHub Actions |

## Store release

| Skill | Use it to |
| --- | --- |
| [plan-xr-addons](skills/store-release/plan-xr-addons/SKILL.md) (draft) | Plan optional add-ons, price hypotheses and entitlement checks for a game that passed its headset test |
| [make-quest-dlc-art](skills/store-release/make-quest-dlc-art/SKILL.md) | Make the logo, icon, covers and hero image for a Meta Quest add-on |
| [check-quest-requirements](skills/store-release/check-quest-requirements/SKILL.md) | Go through Meta's store requirements early and on the final build, with proof for each |
| [take-quest-screenshots](skills/store-release/take-quest-screenshots/SKILL.md) | Take the five store screenshots for an IWSDK game |
| [make-quest-trailer](skills/store-release/make-quest-trailer/SKILL.md) | Film, plan and edit a trailer, including your own recordings |
| [pass-quest-data-use-checkup](skills/store-release/pass-quest-data-use-checkup/SKILL.md) | Get Meta's approval for in-app purchases: privacy policy, form answers and checks |

## Video

Shorts and films, from script to finished file. For a game trailer, see make-quest-trailer under [Store release](#store-release).

| Skill | Use it to |
| --- | --- |
| [skate-history-shorts](skills/video/skate-history-shorts/SKILL.md) | Turn a skateboarding story into a sourced, narrated short, animated in code in the style you pick, with any AI assistant or none |
| [google-flow-clips](skills/video/google-flow-clips/SKILL.md) | Make a short's images and clips in Google Flow or through the Gemini API, with prices, limits and a spending log |
| [immria-uploads](skills/video/immria-uploads/SKILL.md) | Post or schedule a finished video to YouTube, Instagram, Facebook, Threads and TikTok through Immria, after you approve it, and never twice |
| [one-take-flight](skills/video/one-take-flight/SKILL.md) | Plan a journey through many places without a cut, and check the film for seams |

## AI workflows

Find, plan, build and check a project with an agent.

| Skill | Use it to |
| --- | --- |
| [scout-game-trends](skills/ai-workflows/scout-game-trends/SKILL.md) (draft) | Find Quest gap hypotheses and back-map to dated evergreen Roblox and other game demand signals |
| [evaluate-xr-opportunities](skills/ai-workflows/evaluate-xr-opportunities/SKILL.md) (draft) | Screen and score XR opportunities with evidence and hard eligibility gates |
| [plan-xr-mvp](skills/ai-workflows/plan-xr-mvp/SKILL.md) | Turn research or your own idea into an approved game plan, and hand it to a build agent in a new repository |
| [build-xr-mvp](skills/ai-workflows/build-xr-mvp/SKILL.md) | Build an approved XR game plan into a playable MVP with little input, checked stage by stage |
| [make-xr-objects](skills/ai-workflows/make-xr-objects/SKILL.md) | Replace a working game's plain shapes with finished objects: list, style sheet, orders for Astra or Meshy, checks and revisions |
| [run-playtest-round](skills/ai-workflows/run-playtest-round/SKILL.md) | Turn playtest notes into up to five proven changes, with a health check and a headset checklist |
| [stress-test-ai-work](skills/ai-workflows/stress-test-ai-work/SKILL.md) | Challenge a plan, set pass/fail checks and review AI-made work |

## Adding or moving a skill

Skills live in `skills/<group>/<name>/`, or `skills/<group>/<project>/<name>/` when only one project needs them. Put a new one in the group that fits and add one row to its table. Never put a skill inside another skill's folder, because the installer then hides it. Keep the details in its `SKILL.md`. Skill names must stay the same when they move, because installs use the name.

Previously `sao-ux-web`: use `sao-main-menu-web`.
