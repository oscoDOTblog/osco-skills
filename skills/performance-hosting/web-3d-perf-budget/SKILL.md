---
name: web-3d-perf-budget
description: "Set and hold performance limits for a whole browser 3D or WebXR app (three.js, React Three Fiber, WebGPU) on phones and Quest headsets. Use when planning a download, draw-call and frame-time budget, when a scene is slow, stutters or takes too long to load, or when choosing a renderer, textures, shadows, outlines or character setup by cost. Not for inspecting a single GLB, and not for gameplay, networking or engagement."
---

# Web 3D Performance Budget

Ship browser 3D that loads fast and holds frame rate on a mid-range phone or a standalone headset, not just on a dev laptop. The workflow is budget-first: decide the limits, design the content to fit them, and measure on real devices on every change.

Patterns here are distilled from Shopify's BFCM 2026 skate game breakdown (three.js + React Three Fiber on the WebGPU renderer, multiplayer, under 20 MB, mobile-capable) and generalized. The runtime adaptation patterns are informed by [Touge Sakura](https://github.com/ketan-ux/Initial-D) by ketan-ux (marked MIT in its package.json), a WebXR racer for Quest. Details for each technique are in [techniques](references/techniques.md).

This skill covers the running app. If they are available, use audit-xr-glb to check individual model files, build-xr-worlds to batch and stream scenery, and web-3d-live-experience for physics, multiplayer and engagement.

## 1. Set the budget before building

Write a `BUDGET.md` (or a section of the README) with numbers, the target devices, and how each number is measured. Start from these defaults and adjust to the project:

| Budget | Phone default | Quest default | How to measure |
| --- | --- | --- | --- |
| First-load transfer | ≤ 20 MB total, ≤ 5 MB before first interactive frame | Same | Network panel, file sizes for models |
| Frame time | ≤ 16.6 ms (60 fps) | ≤ 13.9 ms (72 Hz), ≤ 11.1 ms (90 Hz) | In-app timing overlay, GPU timestamp queries, OVR Metrics Tool on Quest |
| Draw calls | ≤ 100 per frame | ≤ 200 per frame, both eyes counted | `renderer.info.render.calls` |
| Triangles in view | ≤ 500K | ≤ 750K, both eyes counted | `renderer.info.render.triangles` |
| Textures | Only where a shader can't do the job, GPU-compressed | Same | Per-model check with audit-xr-glb |

For any other refresh rate, the frame budget in milliseconds is 1000 divided by the rate in Hz. Leave headroom below it.

The Quest draw-call and triangle limits come from [Meta's ranges for Quest 2](https://developers.meta.com/vr/documentation/unreal/unreal-debug-android/), taking the top of the range for a busy simulation (80–200 calls) and the bottom of the triangle range (750K–1M). Meta wrote them for native engines, so treat them as upper limits in a browser and adjust after measuring.

Name the slowest devices you support as the floor: one cheap Android phone and one older iPhone, plus the oldest headset if the app supports WebXR. Desktop numbers are a ceiling check, not the target. For headset games the floor is usually Quest 2. [Running well on Quest 2](references/quest-2.md) has what differs, the code that asks for 72 Hz, and Meta's deadline for new Quest 2 games.

## 2. Design content to the budget

Make the art plan and the performance plan the same plan:

- **Few materials, many looks.** Prefer one shared "uber" material whose shader chooses a procedural pattern (checker, wood, concrete, noise) per surface from a vertex attribute or material ID. Fewer materials means fewer draw calls and less shader compilation.
- **Merge static geometry.** A small hand-built level can be one large merged mesh with no LODs if the triangle budget holds. For large or streamed worlds, merge by area instead so off-screen parts can be culled. Use instancing for repeated props.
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
- **Headsets.** Every pixel is drawn for two eyes, so stay on the lowest rungs above. Prefer MSAA on the XR framebuffer and foveated rendering over full-screen post-processing passes, including outlines and SMAA. Check that the renderer you picked supports WebXR in the installed three.js version.

## 4. Adapt while it runs

Budgets keep the average down. These two handle the moments when a real device still falls behind. Details are in [techniques](references/techniques.md#keeping-frame-rate-steady).

- **Step quality down when frames are missed.** Prepare three or four levels that trade draw distance, scenery density and decoration, and hide the shorter distance with fog. [frame-governor.mjs](scripts/frame-governor.mjs) picks the level from the measured frame rate. Never let it change anything that affects gameplay.
- **Draw everything once before play starts.** The first time an object appears, its shader is built and its data is uploaded, which causes a visible hitch. Do that during a loading screen or countdown instead.

## 5. Verify continuously on real devices

1. Build a fixed benchmark path: a scripted camera flight or replayed input through the heaviest part of the scene. Include the largest crowd or prop count the app allows. Lock the quality level so runs are comparable.
2. Run it on the floor devices on every merge, or on a loop against a dev build. Warm caches first and keep quality settings the same. Log median and 95th-percentile frame time, draw calls, triangles, and memory next to the commit, and check memory again after unloading.
3. Count all render passes, and reset the renderer counters once per measured frame. Test shadows, reflections, transparency, and post effects one at a time to find the expensive one.
4. For headsets, measure in stereo on the device before reporting headset performance. Report CPU time, GPU time, and overall frame pacing separately.
5. Fail the build when a model is over its limit. The audit-xr-glb skill includes a dependency-free checker for this.
6. Optimize with an agent loop when shader or material count is the bottleneck: the agent proposes one merge or trim, the benchmark runs, and the change is kept only if frame time or memory improves and a screenshot diff of fixed views stays within the agreed threshold. Revert everything else.
7. Report results against `BUDGET.md`, including any budget that could not be measured. If no device is available, give the route to run and what to record.
