# XR vehicle production

Take a rigid sedan from measured references to a tested set of detail levels.

## Lock the reference

Gather side, front and rear views. Store reference permissions, scale, wheelbase, track, tire dimensions, lighting and camera alongside a copy of sedan.json. Flag estimates.

**Check** — Axles and roofline align in a fixed camera. A clean master can be shared separately from private references.

## Build the clean car

Use the sedan recipe to produce base.blend and base.glb. Refine body panels in the source. Set the driver and chase sockets, then check steering, tire contact and sight lines.

**Check** — The reimport check and static clearance sweep pass. Record any missing interior or suspension work.

## Choose the finish

For surveyed panel images use design-xr-liveries on the Blender master. Run the grid before real artwork, then compare clean and wrapped GLBs. For runtime skins keep the clean Paint_* slots and defer the atlas until after reduction.

**Check** — The projection preserves pivots and has readable lettering on both sides, or the clean paint selector covers every intended panel.

## Produce the levels

Generate LOD0, LOD1 and LOD2 in a fresh folder per finish. For runtime skins use wrap-xr-liveries with material=Paint_* on each level independently. Keep the mapping between each atlas and its model.

**Check** — Compare levels.json with project limits. Verify wheel pivots and socket positions on every delivered level, including any post-wrap export.

## Compare and iterate

Select two revisions in the viewer. Check a common finish first, then isolate the wrap. Inspect side, rear, roof and front at identical zoom. If the body changes, return to the clean source, regenerate downstream work and retain the previous revision.

**Check** — The GLB audit passes in near-to-far order. Document triangle counts, bytes, renderer calls, visual regressions and work still needed.

## Review in the target app

Measure near and far transitions from both directions, including a driver view. Record hardware, frame timings and visible issues. Keep the revision ID, finish, level, measurements and approved asset paths together.

**Check** — State whether hardware testing actually ran. Publish only explicitly approved assets and check older embedded viewers for private content.

## Install the skills used across these steps

```sh
npx skills add oscoDOTblog/osco-skills --skill direct-xr-art model-from-concept-art build-xr-vehicles design-xr-liveries wrap-xr-liveries optimize-xr-vehicles build-xr-gallery audit-xr-glb web-3d-perf-budget
```
