# Techniques

Implementation notes for each technique in the skill. APIs move quickly in three.js and React Three Fiber, so check the current docs for exact names before writing code.

## Contents

- [Renderer setup](#renderer-setup)
- [Draw calls and materials](#draw-calls-and-materials)
- [Textures](#textures)
- [Shadows](#shadows)
- [Stylized rendering](#stylized-rendering)
- [Characters](#characters)
- [Physics and controls](#physics-and-controls)
- [Networking](#networking)
- [Device testing](#device-testing)

## Renderer setup

- Import from `three/webgpu` and create a `WebGPURenderer`. Await `renderer.init()` before the first render. It uses WebGL 2 when WebGPU is unavailable, so test both paths.
- Write custom materials as node materials (TSL) so one shader source runs on both backends.
- In React Three Fiber, the renderer is created through the canvas's renderer/`gl` prop, which accepts an async factory in recent versions. Confirm the prop name and WebGPU support for the installed version.
- HDR output makes bright elements (sun, glows, data arcs) read clearly. Pair it with tone mapping and check it on SDR screens too.

## Draw calls and materials

- Every mesh × material pair is roughly one draw call, and shadow passes add more. Count with `renderer.info.render.calls`.
- Uber material: pass a per-vertex `surfaceId` attribute (or pack it into vertex color) and branch to procedural patterns in the shader. Keep the branch count small and test on mobile GPUs, where divergent branches cost more.
- Triplanar mapping: sample the pattern three times using world-space XY, YZ, and XZ, and blend by the absolute normal. Good for architecture and blocky levels without UVs.
- Merge static meshes that share a material (`BufferGeometryUtils.mergeGeometries`, or merge in Blender). Use `InstancedMesh` or `EXT_mesh_gpu_instancing` for repeated props.
- If the level fits the triangle budget as one mesh, skip LODs. Frustum culling then works at the level of the whole mesh, so split only if profiling shows the vertex stage is the bottleneck.

## Textures

- KTX2 (Basis Universal) stays compressed on the GPU, which cuts VRAM and avoids the main-thread decode stalls that PNG and JPEG cause at load time.
- Convert with glTF Transform: `npx @gltf-transform/cli etc1s in.glb out.glb` for color maps, `uastc` for normal maps. Both need the KTX-Software `ktx` CLI installed.
- Load with `KTX2Loader`: set the transcoder path and call `detectSupport(renderer)` before loading.
- Compress geometry with Meshopt (`EXT_meshopt_compression`) or Draco, and check the decoder's size against what it saves.

## Shadows

From cheapest to most expensive:

1. **Baked AO and blob shadows.** Free at runtime. Characters get a soft decal under them. Works for static lighting.
2. **One camera-following shadow map.** Fit a tight orthographic frustum around the area near the camera and snap it to texel increments to stop shimmering.
3. **Cascaded shadow maps.** Good quality over distance, but each cascade re-renders the scene. Often too slow on phones, so use them on desktop only.
4. **Virtual (tiled, cached) shadow maps.** Split the world into a large grid of small shadow tiles. Each frame, a compute pass marks the tiles the camera can see. Render only tiles that are newly visible or affected by moving objects, and cache the rest on the GPU. Needs WebGPU compute. Shopify reported about 0.1 ms on desktop and 1 ms on mobile for this approach.

Baking into large textures is the trap to avoid: it either blows the download budget or looks blurry.

## Stylized rendering

- Toon shading: quantize N·L into two or three bands. Use one shared toon material where possible.
- Outlines: a screen-space edge pass on depth and normals is cheaper than inverted-hull meshes for whole scenes. Add slight noise to line width for a hand-drawn wobble, and fade line strength with distance.
- Anti-aliasing: SMAA as the last post pass. MSAA is wasted once post-processing renders to an offscreen target.
- Transitions between modes (dashboard ↔ game, light ↔ dark) can be a single post-processing pass driven by one uniform, so no second scene is needed.

## Characters

- Modular outfits: at load, merge the selected parts into one `SkinnedMesh` that shares one skeleton. This turns four or more draw calls into one, and costs well under a millisecond.
- Procedural layers: add lean from turn rate, crouch from speed or charge, and foot or hand IK on top of the clip mixer. This gives responsiveness without authoring more clips.

## Physics and controls

- Rapier through `@react-three/rapier`, or `@dimforge/rapier3d-compat` directly. Use a capsule collider with the kinematic character controller for predictable movement.
- Trajectory prediction: when the player jumps, simulate the arc forward and pick the best landing target or rail. Then auto-align, auto-trick, or apply a small assist force.
- Use fixed-timestep physics and interpolate rendering between steps.

## Networking

- WebTransport datagrams are unreliable and unordered, like UDP, which suits position updates where only the latest value matters. Use reliable streams for events such as joining, scoring, and chat.
- Run a lightweight relay server that forwards updates within a room, so clients never connect peer to peer. Private rooms are a room ID plus a share link.
- Check browser support for WebTransport and keep a WebSocket fallback.
- Send compact binary updates (position, rotation as a quaternion or yaw, and state flags) at a fixed rate. Interpolate remote players about 100 ms in the past.
- Server-sent events suit one-way live feeds. Measure latency from the source event to the frame on screen.

## Device testing

- Keep two or three phones and a tablet on chargers running the benchmark build in a loop, reporting to a small endpoint or log.
- Record per run: commit, device, median and 95th-percentile frame time, draw calls, triangles, JS heap, and load time.
- For agent-driven optimization, give the agent the budget, the benchmark command, the fixed screenshot views, and a rule to make one change per iteration and revert anything that doesn't improve a measured number.
