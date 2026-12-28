# XR vehicle production

Build a rigid car from measured references, test three detail levels and optionally publish a versioned showcase.

## Define the car and its budget

Copy CAR-BRIEF.md into the working project. Choose a body style, intended views, moving parts and finishes. Set a target device, refresh rate, number of visible cars and limits per level for geometry, draws, textures and download size. Derive these from the whole scene, leaving room for the track and other vehicles.

**Check** — Record which limits are measured or provisional. The supplied recipe assumes a rigid four-door sedan. Identify any body, axle or rig changes before modeling.

## Plan the next revision

Use V1 for the foundation, V2 for visual fidelity, V3 for the interactive cockpit, V4 for mechanical parts, V5 for XR optimization and V6 for device validation. Revisit the relevant steps below on each pass. Keep the same car ID across revisions. Silver and wrapped finishes and their near, mid and far levels all belong to the same revision.

**Check** — Preserve the prior source and exports. Set one observable goal and a regression check per change. Record what stays out of scope.

## Match the silhouette

Collect both sides, front, rear and a three-quarter view. Save source permissions and camera settings separately. Copy sedan.json to car.json and enter dimensions in metres. Mark estimates. Generate a simple body, match perspective per image and compare overlays before cutting panels. For a different body style, reshape the pillars, roof, overhangs and arches.

**Check** — Wheel centers, ground contact, roofline and overhangs match the references within the recorded tolerances. If axle offsets or tracks change, adapt the generator and its matching dimension checks together.

## Build the clean car

Keep an editable base.blend and an uncompressed base.glb. Export in metres, ground origin, +Y up and +Z forward. Refine panel gaps, lamps, wheel wells and reflections. Preserve four wheel parents, front steering pivots and separate paint slots. Place driver and chase sockets. For a drivable cockpit, check seat height, pillar visibility and steering reach before detailing. Plan named hinges and moving groups before batching. Keep each control independent of the selected finish.

**Check** — Reimport and sweep the front assemblies from −30° to +30° at static ride height. Check internal brake clearance, suspension travel and any wider steering range separately. Flag unfinished cabin work.

## Choose the finish

Keep a clean baseline. For calibrated artwork, test an asymmetric grid on the Blender master, project each side, inspect coverage and compare clean and wrapped exports before reduction. Preserve those UVs. For interchangeable skins, select only the intended paint surfaces now and unwrap each level after reduction. A plain finish can skip both paths.

**Check** — Projected panels retain the clean geometry, pivots and sockets. Check lettering on both sides and seams at grazing angles. For swaps, verify the selection excludes glass, lights, tires and trim.

## Produce the levels

Start each revision and finish in a fresh folder. Generate LOD0, LOD1 and LOD2 from the same uncompressed, indexed rigid source. For runtime skins, generate a guide and atlas per final level with the same paint selector throughout. Pair each texture set with its own model. Recheck each export after wrapping.

**Check** — Compare levels.json with the brief and measure the finished exports again. Triangles must decrease from near to far. If protected paint, tires or textured parts dominate, simplify them by hand and repeat the checks.

## Compare and audit

Compare uncompressed revisions with the same finish, camera and light, then change only the finish. Inspect the sides, roof, front, rear and cabin. Audit one finish at a time in near-to-far order. Keep each revision and its report. Repeat previously working controls, record performance changes and name the next improvement. Fix body defects in the clean master and rebuild affected outputs.

**Check** — Verify pivot hierarchy, wheel motion, socket transforms and clearances on every level. Record triangles, bytes and estimated draws separately from measured renderer calls. Load compressed copies and external textures with the target loader.

## Review in the target app

Use one center-eye distance for both eyes. Force the near model in the cabin, preserve steering and wheel rotation across swaps, and use separate approach and retreat thresholds to avoid flicker. Drive through both transitions in both directions under the planned scene load. Check decals, silhouette and cockpit sight lines.

**Check** — Record device, visible cars, switch distances, frame times and visible jumps against the brief. Mark missing headset tests explicitly. A desktop preview alone cannot establish headset performance.

## Publish an optional showcase

Use one showcase per car, one branch per AI model and one version per design revision. Use variants for finishes or detail levels with distinct GLBs. Use the paint switcher for compatible texture swaps on one GLB. Keep stable IDs and previous revision links. Add a gallery entry with the change, measurements and known issues for every reviewed revision, first in private and then on the website if cleared. Add only approved reference images with credits and alt text.

**Check** — Inspect embedded images, texture files and cards for private material. Verify the manifest, production build, direct links, steering, comparisons and mobile layout. After an approved release, check the deployed files and routes.

## Install the skills used across these steps

```sh
npx skills add oscoDOTblog/osco-skills --skill direct-xr-art web-3d-perf-budget build-xr-gallery interact-xr-vehicles audit-xr-glb model-from-concept-art build-xr-vehicles build-xr-hero-assets build-vr-cockpit design-xr-liveries wrap-xr-liveries optimize-xr-vehicles
```

## Revision milestones

Use the following defaults for a drivable car. Scope the plan to the project and record any skipped work. Audit early exports as you go. V5 is the dedicated tuning pass.

| Version | Focus | Evidence to keep |
| --- | --- | --- |
| V1 | Foundation | Matched silhouette, proportions, baseline cabin, clean paint and initial wrap. Preserve the source and camera settings. |
| V2 | Visual fidelity | Compare body contours, grille depth, lamps, wheels and artwork at matched angles. Check straight and grazing views for seams and baked highlights. |
| V3 | Interactive cockpit | Demonstrate steering, gauges, shifter and pedals. Test hand acquisition, release, tracking loss and recentering. Record desktop and headset observations separately. |
| V4 | Mechanical interactions | Test doors, hood, trunk, lights and suspension at both stops and in between. Check obstructions, reset and persistence through detail changes. |
| V5 | XR optimization | Compare draw calls, triangles, download bytes and texture memory at each level. Repeat all previous controls during swaps and check the cabin override. |
| V6 | Production validation | Record sustained frame times on the intended headset at representative load. Recheck input, comfort, transitions, final gallery links and publication clearance. Leave device validation pending if hardware is unavailable. |

For every pass, copy the revision record in [CAR-BRIEF.md](CAR-BRIEF.md). Save a matched before/after view, current and prior costs, interaction regressions, known issues and next priorities. V1 establishes the baseline. Keep earlier records immutable. Use the [interaction guide](../../skills/gameplay/interact-xr-vehicles/SKILL.md) for moving parts and [cockpit guidance](../../skills/gameplay/build-vr-cockpit/SKILL.md) for hands and seating.

## Start a new car

Copy the [car brief](CAR-BRIEF.md) and the [sedan dimensions](../../skills/xr-art/build-xr-vehicles/assets/sedan.json) into the project's private working folder. Keep the brief separate from car.json. Follow the [vehicle recipe](../../skills/xr-art/build-xr-vehicles/SKILL.md) to generate the first editable study. The [reducer](../../skills/xr-art/optimize-xr-vehicles/SKILL.md) expects a single scene without skins, morph targets or animation clips. Plan a separate export path for those features. The optional [VR cockpit helper](../../skills/gameplay/build-vr-cockpit/SKILL.md) is a draft tested with simulated hands. Validate reach and controls in the headset if you use it.

- **Calibrated projection** — Run the [paired export check](../../skills/xr-art/design-xr-liveries/SKILL.md) before reducing geometry. Replacing the UVs afterwards breaks the projection.
- **Runtime skins** — Use the [same selector](../../skills/xr-art/wrap-xr-liveries/SKILL.md) such as `"material=Paint_*"` for unwrap, guide, paint and apply. Reuse the artwork layers across levels. Rebuild maps whenever the layout changes.

## Check one finished set

Run from the repository root with Blender 4.3+, Node, Python Playwright, Chromium and local Three.js as described in the [audit setup](../../skills/xr-art/audit-xr-glb/SKILL.md). Set these paths to one sedan revision and finish. Use the three self-contained, uncompressed exports and a fresh report directory. If Playwright has no bundled browser, add `--browser /path/to/chromium` to the final Python command. For runtime skins, also exercise each real texture swap in the app.

```sh
set -eu
work=../car-work
car="$work/car.json"
levels="$work/v1/clean/levels"
report="$work/v1/clean/review"
vehicle=skills/xr-art/build-xr-vehicles/scripts
audit=skills/xr-art/audit-xr-glb/scripts
set -- "$levels/LOD0.glb" "$levels/LOD1.glb" "$levels/LOD2.glb"

for model in "$@"; do
  blender -b --factory-startup --python-exit-code 1 -P "$vehicle/check.py" -- "$car" "$model"
done
blender -b --factory-startup --python-exit-code 1 -P "$vehicle/clearance.py" -- "$@"
node "$audit/glb-budget.mjs" "$@" --per-file
python3 "$audit/check.py" "$@" --three node_modules/three --out "$report" --lods \
  --require SOCKET_driver --require SOCKET_chase \
  --require NODE_Steer_FL --require NODE_Steer_FR
```

Record the static triangle count for the asset and the submitted triangles and calls for each browser view separately. Multiple rendering passes can increase the submitted count. The static report above measures costs without enforcing project limits. Run it again for each delivery file with its own `--max-tris`, `--max-draws` and `--max-mb` values. The [local gallery](../../skills/xr-art/build-xr-gallery/SKILL.md) and browser audit expect uncompressed models. Use the configured app to verify final decoding, materials and performance.

## Add the car to the website

Follow the [website content guide](../../website/README.md#add-a-model) and use [Evo X](../../showcases/evo-x/showcase.json) as an example.

1. Create `showcases/<car-id>/showcase.json` with `workflow` set to `xr-vehicle-production`, `vehicle` set to true, and valid cover, default and comparison IDs. Omit the comparison pair until two models exist.
2. Put each approved GLB and transparent 640 × 400 `<model>-card.webp` in `website/public/studies/<car-id>/`. Record the actual web bytes, triangle count and embedded image count. Review every embedded texture, because even a small decal can contain an entire reference screenshot.
3. The [website viewer](../../website/src/Studio.vue) swaps maps on a material named `paint`. Prepare a web copy with that material and the matching color and gloss maps for each finish, or publish separate baked variants. Keep the editable master's paint slots intact.
4. Run `npm test` and `npm run build` from the root after `npm ci`. Preview `/showcases/<car-id>/<model>` and, when available, `/showcases/<car-id>/compare/<a>/<b>`. Check side-by-side and wipe views. Keep private sources and review pages outside the public repository.
