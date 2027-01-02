# Evo X · Gemini Neon (V1–V6 Miyabi progression)

Six-stage XR vehicle build following `workflows/xr-vehicle-production/WORKFLOW.md` from the supplied garage reference screenshots (`website/public/studies/evo-x/reference-1.webp` through `reference-8.webp`). Every revision keeps a packed editable Blender master in `showcases/evo-x/source/` and a Meshopt-compressed web GLB in `website/public/studies/evo-x/`.

## Revision summary

| Revision | Focus | Model ID(s) | Triangles | Source bytes | Web bytes (Meshopt) | Images |
| --- | --- | --- | ---: | ---: | ---: | ---: |
| V1 | Foundation & projected wrap | `gemini-v1` | 47,010 | 2,466,824 | 1,770,840 | 1 |
| V2 | Visual fidelity & redrawn decals | `gemini-v2` | 50,666 | 2,265,596 | 1,506,080 | 1 |
| V3 | Interactive RHD cockpit | `gemini-v3` | 55,854 | 2,422,640 | 1,608,440 | 1 |
| V4 | Articulated doors, engine bay & lights | `gemini-v4` | 59,256 | 2,560,820 | 1,725,692 | 1 |
| V5 | XR optimization (Near / Mid / Far) | `gemini-v5-near` / `mid` / `far` | 37,402 / 18,564 / 13,158 | 2,278,744 / 1,138,848 / 644,792 | 1,574,380 / 778,280 / 385,380 | 1 |
| V6 | Production validation (Near / Mid / Far) | `gemini-v6-near` / `mid` / `far` | 36,606 / 17,740 / 8,156 | 2,237,540 / 1,098,256 / 471,632 | 1,543,208 / 750,992 / 322,144 | 1 |

## Controls and articulated hierarchy

- **RHD Interactive Cockpit (V3–V6)**: Ready for interactive WebXR/desktop cockpit bindings. Exposes `SOCKET_driver` (`(-0.36, 1.17, -0.17)` in glTF), `SOCKET_chase`, `SOCKET_grip_L/R` (±0.171 m rim radius), `SOCKET_shift`, `NODE_SteeringWheel`, `NODE_Shifter`, `NODE_Clutch`, `NODE_Brake`, `NODE_Throttle`, `NODE_Tach`, and `NODE_Speed`. Far LOD retains the core anchor sockets and drops cabin meshes.
- **Mechanical Assemblies (V4–V6)**: Compatible with `skills/gameplay/interact-xr-vehicles/assets/vehicle-controls.mjs`:
  - Four hinged doors (`NODE_Door_FL/FR/RL/RR`) with mirrors parented to front doors, sliding front windows (`NODE_Window_FL/FR`), and inner door jambs/sills.
  - Hinged vented hood (`NODE_Hood`) revealing a modeled 4B11T turbo inline-4 engine bay, and hinged trunk (`NODE_Trunk`) carrying the cambered Evo X rear wing.
  - Vertical suspension travel nodes (`NODE_Susp_FL/FR/RL/RR`) above `NODE_Steer_FL/FR` and `NODE_Hub_RL/RR`.
  - Separate toggleable emissive light groups (`NODE_Beams`, `NODE_RallyPods`, `NODE_TailLights`, `NODE_BrakeLights`) inside visible lamp housings.

## Verification and open device work

- **Geometry & steering clearance**: All 10 GLBs passed `skills/xr-art/build-xr-vehicles/scripts/check.py` (wheel pivots, rolling radius 0.335 m, tire width 0.235 m, ground contact, sockets) and `clearance.py` with **0 static steering intersections** across −30° to +30°.
- **Budget & LOD monotonicity**: V6 passed `glb-budget.mjs` under strict caps (Near < 40k tris / 1.8 MB, Mid < 20k tris / 0.9 MB, Far < 12k tris / 0.45 MB) with strictly decreasing triangles (`36,606 → 17,740 → 8,156`) and download bytes (`1.54 MB → 751 KB → 322 KB`).
- **Automated runtime tests**: `npm test` verifies manifest integrity, GLB triangle/byte/image counts, RHD cockpit sockets across V3–V6, and articulated door/window/hood/trunk/suspension/lamp nodes across V4–V6 Near/Mid/Far LODs. All six `.blend` masters, now in the [blender-evo-x release](https://github.com/oscoDOTblog/osco-skills/releases/tag/blender-evo-x), reopened under `--factory-startup` with packed textures verified.
- **Pending physical headset validation**: Sustained headset frame times, hand-tracking reach/comfort, and full-scene multi-vehicle draw profiling remain pending until tested on target standalone XR hardware.
