---
name: web-3d-perf-budget
description: "Plan, build, and optimize browser 3D (three.js, React Three Fiber, WebGPU) under a download, draw-call, and frame-time budget that holds on phones. Use when starting a web 3D experience, game, or data-viz globe, when a scene is slow on mobile or too heavy to download, or when choosing textures, shadows, outlines, character setup, physics, or multiplayer transport."
---

# Web 3D Performance Budget

Ship browser 3D that loads fast and holds frame rate on a mid-range phone, not just on a dev laptop. The workflow is budget-first: decide the limits, design the content to fit them, and measure on real devices on every change.

Patterns here are distilled from Shopify's BFCM 2026 skate game breakdown (three.js + React Three Fiber on the WebGPU renderer, multiplayer, under 20 MB, mobile-capable) and generalized. Details for each technique are in [techniques](references/techniques.md).

## 1. Set the budget before building

Write a `BUDGET.md` (or a section of the README) with numbers, the target devices, and how each number is measured. Start from these defaults and adjust to the project:

| Budget | Phone default | How to measure |
| --- | --- | --- |
| First-load transfer | ≤ 20 MB total, ≤ 5 MB before first interactive frame | Network panel, `scripts/glb-budget.mjs` for models |
| Frame time | ≤ 16.6 ms (60 fps) on the slowest target phone | In-app timing overlay or `renderer.info` + GPU timestamp queries |
| Draw calls | ≤ 100 per frame | `renderer.info.render.calls`, script estimate for static content |
| Triangles in view | ≤ 500K | `renderer.info.render.triangles` |
| Textures | Only where a shader can't do the job, GPU-compressed | Script flags PNG/JPEG textures |

Name one cheap Android phone and one older iPhone as the floor. Desktop numbers are a ceiling check, not the target.

## 2. Design content to the budget

Make the art plan and the performance plan the same plan:

- **Few materials, many looks.** Prefer one shared "uber" material whose shader chooses a procedural pattern (checker, wood, concrete, noise) per surface from a vertex attribute or material ID. Fewer materials means fewer draw calls and less shader compilation.
- **Merge static geometry.** A hand-built level can be one large merged mesh with no LODs if the triangle budget holds. Use instancing for repeated props.
- **Skip UVs where possible.** Triplanar mapping textures surfaces from world position, which removes UV work and seams on blocky geometry.
- **Detail in the shader, not in textures.** Grain, splotches, and wear are cheaper as shader noise than as texture downloads. When a texture is unavoidable, ship it as KTX2.
- **Many screens, one shader.** In-world displays of live data can share one shader that draws text and numbers directly, instead of rendering each one to its own render target.
- **Secondary motion in the vertex shader.** Wind in cloth and leaves, and rope sway, cost almost nothing as vertex displacement and need no bones or CPU updates.

## 3. Choose rendering features by cost

Walk each ladder from the cheapest rung and stop at the first that looks good enough on the floor device. See [techniques](references/techniques.md) for the options on each rung.

- **Renderer.** Use three.js `WebGPURenderer` (it falls back to WebGL 2) when you need compute shaders, HDR, or node materials. Check how your React Three Fiber version accepts an async renderer before pinning versions.
- **Shadows.** Static ambient occlusion or blob shadows, then one tight shadow map that follows the camera, then cascaded maps on desktop only, then cached tiled ("virtual") shadow maps with compute culling for large worlds where cascades are too slow on mobile.
- **Stylized look.** Toon shading plus an outline pass, with ink that fades with distance so far detail doesn't turn into noise. Use SMAA instead of MSAA when post-processing is on.
- **Characters.** Merge modular parts (head, top, bottom, shoes) into one skinned mesh at load time, then layer procedural lean, crouch, and IK on top of baked clips.

## 4. Gameplay and networking that stay light

- **Physics.** Rapier (WASM) with a capsule character collider. Tune the feel with someone who knows the real activity.
- **Assist the player.** Predict the trajectory and snap to a good landing or trigger the move automatically, so simple controls (WASD + Space, or touch) still feel skilled.
- **Realtime multiplayer.** Send positions as unreliable datagrams (WebTransport) through a relay server, with a WebSocket fallback where WebTransport isn't supported. Interpolate remote players and send only what changed.
- **One-way live data.** Use server-sent events for a stream like live orders. Track and publish an end-to-end latency figure (for example, the 95th percentile from event to on-screen).

## 5. Verify continuously on real devices

1. Build a fixed benchmark path: a scripted camera flight or replayed input through the heaviest part of the scene.
2. Run it on the floor devices on every merge, or on a loop against a dev build, and log frame time, draw calls, and memory next to the commit.
3. Run `node scripts/glb-budget.mjs <models...> --max-mb N --max-draws N --max-tris N` in CI so an asset that breaks the budget fails the build.
4. Optimize with an agent loop when shader or material count is the bottleneck: the agent proposes one merge or trim, the benchmark runs, and the change is kept only if frame time or memory improves and a screenshot diff of fixed views stays within the agreed threshold. Revert everything else.
5. Report results against `BUDGET.md`, including any budget that could not be measured.
