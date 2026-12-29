# Car brief

Copy this file into the private project folder for each new car. Fill in the first three sections before detailed modeling. Use “unknown” for missing measurements and “untested” for checks that have not run.

## Intended use

- Car ID, revision and previous revision —
- Body style, year or design target and distinguishing features —
- Primary view, closest viewing distance and required interior detail —
- Moving parts, steering range, suspension travel and seat controls —
- Finishes and delivery method (plain, projected or swappable) —
- Target app, device, refresh rate, frame budget and visible vehicle count —

## Reference and fit

Record a source and confidence level for each dimension. Use metres. Keep the recipe's numeric inputs in car.json. Record deviations here, including any differences between front and rear axles.

| Measurement | Value | Source or estimate | Allowed error |
| --- | --- | --- | --- |
| Body length, width and height | | | |
| Wheelbase and overhangs | | | |
| Front and rear track between tire centers | | | |
| Rolling radius and full tire width | | | |
| Driver eye point and chase camera | | | |

| View or artwork | Source and camera | Allowed uses and credit | Public copy approved? |
| --- | --- | --- | --- |
| Left and right | | | |
| Front and rear | | | |
| Three-quarter and interior | | | |
| Livery artwork | | | |

- Silhouette review, fixed camera overlays and unresolved estimates —
- Changes to the sedan generator and corresponding checks —

## Performance targets

Budget for the full scene first. Record whether each limit is measured or provisional and whether draws are per eye or for the whole frame. Include external textures in transfer totals.

| Level | Intended distance | Triangles | Draws | Texture memory | Transfer bytes |
| --- | --- | --- | --- | --- | --- |
| LOD0 near | | | | | |
| LOD1 mid | | | | | |
| LOD2 far | | | | | |

## Revision record

Copy for each design revision. Keep the original car ID and give finishes and detail levels their own variant IDs.

- Version, goal and prior baseline —
- Intended milestone and excluded work —
- Matched camera, lighting, finish and before/after views —
- Private gallery entry, stable model IDs and publication status —

| Metric | Previous | Current | Change and reason |
| --- | --- | --- | --- |
| Geometry triangles and submitted triangles | | | |
| Measured calls and frame time | | | |
| GLB bytes and texture memory | | | |

| Interaction | Action and expected result | Prior result | Current result and device |
| --- | --- | --- | --- |
| Steering and cabin | | | |
| Moving parts and lights | | | |
| Mid-action swap, release and reset | | | |

- Regressions, accepted tradeoffs and unresolved issues —
- Next revision priorities and how to check them —

### Export and test record

Repeat for each revision and finish. Keep the original source and record the path to the exact files tested.

- Revision, finish, editable source, config and export folder —
- Per-level GLB, paired textures, triangles, bytes, estimated draws and measured calls —
- Reimport, steering sweep, brake clearance, suspension, pivots and socket checks —
- Matched views, cabin visibility, seam inspection and remaining issues —
- Hardware, scene load, approach and retreat thresholds, frame times and visible jumps —
- Cleared public files, embedded image review, credits and publication decision —
- Showcase IDs, comparison links and release verification, if applicable —
