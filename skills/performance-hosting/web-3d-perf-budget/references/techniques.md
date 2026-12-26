# Techniques

Implementation notes for each technique in the skill. APIs move quickly in three.js and React Three Fiber, so check the current docs for exact names before writing code.

## Contents

- [Renderer setup](#renderer-setup)
- [Draw calls and materials](#draw-calls-and-materials)
- [Textures](#textures)
- [Shadows](#shadows)
- [Stylized rendering](#stylized-rendering)
- [Characters](#characters)
- [Keeping frame rate steady](#keeping-frame-rate-steady)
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
- Compress models before they go into the app. IWSDK copies files from `public/` as they are. Its older `@iwsdk/vite-plugin-gltf-optimizer` skips KTX2 with only a warning if `ktx` isn't installed, including on a build server.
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

## Keeping frame rate steady

**Quality levels.** Write them as a table so they are easy to review. For example:

| Level | Draw distance | Scenery | Decoration |
| --- | --- | --- | --- |
| 0 | 170 m | Full near the route | Particles on |
| 1 | 145 m | Near the route only | Half |
| 2 | 120 m | 60% | Off |
| 3 | 100 m | 35% | Off |

- Raise fog density as draw distance falls, so nothing appears at the edge. A painted skyline in the fog color fills the gap.
- To thin instanced scenery, shuffle the instances once, put the most important first, then lower `count`. Nothing needs rebuilding.
- Start one level below the best on headsets, and let the governor climb.
- Call `reset()` after loading or a scene change. Don't call `update()` while paused, during warm-up, or while the XR session's `visibilityState` isn't `visible`.
- The governor sees frame rate only, so it can't tell a CPU problem from a GPU one. Use it as a safety net after profiling, not in place of it.

**Warm-up.** `renderer.compileAsync( scene, camera )` builds shaders but doesn't upload every mesh and texture. Finish by drawing hidden and off-screen objects in small batches behind a loading screen:

```js
function* warmUp( scene, perFrame = 4 ) {

	const list = [];
	scene.traverse( ( o ) => { if ( o.isMesh ) list.push( o ); } );
	for ( let i = 0; i < list.length; i += perFrame ) {

		const batch = list.slice( i, i + perFrame ).map( ( o ) => [ o, o.visible, o.frustumCulled ] );
		for ( const [ o ] of batch ) { o.visible = true; o.frustumCulled = false; }
		yield; // render one frame here
		for ( const [ o, visible, culled ] of batch ) { o.visible = visible; o.frustumCulled = culled; }

	}

}
```

Call `next()` once before each render until it reports `done`. A hidden parent still hides its children, and a `LOD` resets its levels every frame, so turn off the LOD's `autoUpdate` while its levels are being warmed.

**Regular spikes** usually come from something that runs every few frames. Touge Sakura's author reported two on Quest 3: mirrors, which redraw the whole scene, and canvas textures uploaded every frame. Use static mirrors in VR, redraw a canvas only when its content changes, cap it at about 8 updates a second, and turn off its mipmaps.

**Lights in a cockpit.** An interior fills most of both eyes, so per-pixel lights there are expensive. Swap to an unlit version of the material in VR with the shading painted or stepped in the shader.

**`WebGPURenderer` in a headset.** The same author found that three.js 0.186 drew incorrectly on Quest 3 through WebXR projection layers and multiview, and used the plain WebGL layer. Test both on the device with your version before relying on either.

## Device testing

- Keep two or three phones and a tablet on chargers running the benchmark build in a loop, reporting to a small endpoint or log.
- Record per run: commit, device, median and 95th-percentile frame time, draw calls, triangles, JS heap, and load time.
- For agent-driven optimization, give the agent the budget, the benchmark command, the fixed screenshot views, and a rule to make one change per iteration and revert anything that doesn't improve a measured number.
