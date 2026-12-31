# Provider-agnostic native animation production

## Architecture
- **Research and writing capabilities:** source research, skeptical claim review, script and art direction.
- **Illustration capability:** original host turnaround, editorial illustrations and textures; one approved asset reused across episodes.
- **Speech/audio capabilities:** authorized consistent narration, original effects and original/rights-cleared soundtrack. Keep dry speech separate and mix in post. Use the active host's music policy and authorized tools; no automatic provider substitution.
- **Animation authoring capability:** scene data, reusable motion primitives, native render queue, assets, captions and checks.
- **Local execution:** Python/SVG and FFmpeg first, Blender or Three.js when complex 3D earns its cost. No separate AI service subscription or paid API is required.
- **Provider selection:** edit the separate `providers.json` profile and read `references/provider-routing.md`; the renderer never reads provider selections.

## Native templates v1
`scripts/native_scene.py` is an actual deterministic frame renderer, not a generative video wrapper. It creates original editorial SVG frames and optionally encodes them through FFmpeg. Shapes are abstractions, not evidence or exact trick mechanics.

| scene.template | Fields | Role |
|---|---|---|
| title | title, optional subtitle | Animated title and schematic board |
| comparison | title, left, right, optional subtitle | Two wheel illustrations and labels (no fabricated numbers) |
| timeline | title, 2–4 items with label/detail, optional subtitle | Sequential date/event reveal |
| board-profile | title, optional subtitle | Schematic deck, truck and wheels |
| pool-profile | title, optional subtitle | Illustrative pool cross-section |

Example:
```json
{"template":"comparison","title":"Compare wheel materials","left":"Material A","right":"Material B","subtitle":"Illustrative comparison, not to scale"}
```

Set `scene` on a motion-2d or diagram shot, use `ingredients: []` for purely procedural shapes.
The current renderer does not composite arbitrary reference images; use a still/custom scene for
those files. Templates are intentionally a small starter kit; they do not implement the series'
fictional character or a precise skate simulation. A custom-native route may be authored in
code and filed separately. Style and palette are proposed defaults, not final branding.

## Local commands
From the series root:
```bash
python3 SKILL/scripts/skate.py build 001 --seconds 50
python3 SKILL/scripts/skate.py render 001 1 --preview --width 540
python3 SKILL/scripts/skate.py ready 001 1
python3 SKILL/scripts/skate.py render 001 1 --width 1080 --fps 30
```
Use a 270×480 or 540×960 preview for fast iteration, then 1080×1920/30 fps for final
production. Python 3.9+ generates SVG with no package installs. MP4 needs an FFmpeg build
with the librsvg decoder and libx264 encoder; check `ffmpeg -decoders`. A 2021 M1 Pro
with 16 GB RAM is a reasonable local target for simple 2D scenes; benchmark final clips
rather than assuming real-time rendering. If codec support is missing, use the SVG preview
or install an appropriate local FFmpeg build. The command uses a temporary frame directory,
then creates the clip and logs elapsed seconds. The result is silent; mix narration and sound
separately. Inspect selected outputs at final size, because layout, text wrap and historical
interpretation still require review.

## Workflow roadmap
| Phase | Deliverable | Acceptance |
|---|---|---|
| 0 | Approve series bible, host, palette, voice and 2D style | One consistent visual identity; no additional AI provider required |
| 1 | Built-in 2D SVG scene library and clip export (in this PR) | Deterministic previews, render queue, optional actual MP4, explicit approval |
| 2 | Single complete pilot | 45–55s episode, accurate claim ledger, original imagery and sound, synchronized captions, final human approval |
| 3 | 2D animation kit v2 | Reusable rigged host, props, locations, paper textures, camera moves and layouts; independently test 5 distinct scripts |
| 4 | Deterministic assembly | Build approved clips with measured narration, caption timing, original SFX/music and final vertical master; one command with QC |
| 5 | Controlled 3D | Deck/truck/wheels and rider rig, verified ollie/manual/kickflip key poses, reusable cameras; review mechanics before using in a factual episode |
| 6 | Batch scale | Five distinct shorts per batch with asset reuse, timed render jobs, review queues and analytics feedback |

Do not build a giant 3D library before the complete pilot. Keep the 2D/3D scene interface
renderer-independent; migrate to Remotion/Three.js or Blender as needed, not just for novelty.
For a legacy episode, change video routes explicitly to motion-2d, still, diagram or controlled-3d;
remove obsolete clip-length and credit config fields if desired, keep historical attempts/takes
as records, reset old selected takes only after planning a replacement. Old provider queues
are not part of the new build and must not be used.
