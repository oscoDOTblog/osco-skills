---
name: bake-xr-lighting
description: "Bake sunlight, sky, lamps and bounced light of a still scene with Blender and show it in Three.js, IWSDK or WebXR at almost no cost: a lightmap for the scene, and a grid of light for hands, players, vehicles and plants that move through it. Use for soft shadows, dark corners, color that spills from a wall, or when real-time lights and shadows are too slow on Quest. Not for scenes that players rebuild, moving suns, or real-time shadows."
---

# Bake XR Lighting

Blender works out once where the light goes. The game only looks it up. See the [preview](assets/preview.jpg): Blender on the left, the browser on the right.

- [bake_light.py](scripts/bake_light.py): bakes a `.blend` or `.glb`
- [baked-light.mjs](assets/baked-light.mjs): shows the result in three.js
- [viewer.html](assets/viewer.html): game and Blender side by side, and the difference in numbers

**Two parts.** What stands still gets a lightmap. What moves gets its light from a grid of points, each storing the light from six directions and how much sun arrives. So a hand gets dark under a roof and reddish beside a red wall.

The six plates per point follow [RallyBench](https://github.com/matthewthedude/rallybench) by Matthew Abides, MIT. Keep `LICENSE-rallybench.txt` with the script. Needs `pip install bpy` or the Blender app. Set `SKILL` to this directory.

## 1. Prepare the scene

- **Only what never moves.** Leave out doors, vehicles and loose things with `moves=door,car`.
- Faces must point outwards, and the ground must reach far enough. Light comes in through missing walls.
- Real sizes in meters. Repeated objects are fine, but each copy gets its own light and becomes its own mesh, so merge or drop tiny ones.
- Plants from grow-xr-plants stay out of the bake. Light them from the grid.

## 2. Bake

```sh
python "$SKILL/scripts/bake_light.py" yard.glb out/light samples=32 size=1024          # a first look
python "$SKILL/scripts/bake_light.py" yard.glb out/light sun=-40:35:4:fff0d8:2 sky=8fb4d8:d9e2e6:6b6a5e:1
blender -b -P "$SKILL/scripts/bake_light.py" -- yard.blend out/light                   # keeps the sun, lamps and sky of the file
```

`python "$SKILL/scripts/bake_light.py"` alone lists every option. Read what it prints:

- **`one pixel is 2.3 cm`** decides how sharp shadows are. 2 to 5 cm is good near the player. Raise `size`, or give far things fewer pixels with `detail=cliff:.3`.
- **`black`:** hidden undersides are normal. A quarter or more means faces that point inwards.
- **Grid:** `probe=1.5` outdoors, about `0.8` in rooms. It should be finer than the doorways. Limit it to where the player can be with `box=`.
- Spots or grain: more `samples`. Without a graphics card a 1024 bake with 128 samples of the small example took three minutes.

## 3. Show it

```js
import { loadBakedLight } from './baked-light.mjs';

const light = await loadBakedLight( 'light/light.json' );
const { scene: yard } = await gltfLoader.loadAsync( 'light/static.glb' );
scene.add( light.applyStatic( yard ), light.sun );
light.applyMoving( car ); light.applyMoving( hands ); light.applyMoving( forest.object );
```

- **Remove the other lights** and the environment lighting from this scene, or everything is lit twice. In IWSDK that includes the default lighting of the level.
- `applyStatic` turns materials into unlit ones with a lightmap, the cheapest there is. `{ glint: true }` keeps the original materials with the glint of the sun. Use it for a few things, such as wet stone. Bare metal looks like gray paint without it, and needs an environment map to look like metal.
- `applyMoving` works with standard, Lambert, Phong and toon materials, with instances and skinned figures. The grid is read per vertex, so large objects need some vertices.
- **Give moving things a soft dark patch on the ground.** They don't cast shadows on baked surfaces.
- `light.at( position )` returns the light at a place, for sprites, particles or a glowing screen.
- `static.glb` can go through the usual compression, as long as the second UVs stay. For a compressed lightmap, convert the PNG to KTX2, change `file` in `light.json`, and pass `{ textures: ktx2Loader }`.

## 4. Compare

Serve the folder and open `viewer.html?light=light/light.json`. Move the slider, look at every view with `1` to `9`, and press `M`. Blender's own pictures come with the bake, with white balls that are lit by the grid.

| | Good | Example |
| --- | --- | --- |
| Scene, stops | within 0.1 | 0.01 |
| Pixel error | below 0.15 | 0.06 to 0.08 |
| Balls | within 0.3 | up to 0.31, at the edge of a shadow |

- **Scene too bright:** another light is still on. **Too dark:** a color space or tone mapping is applied twice.
- **Balls wrong beside walls or in doorways:** the grid is too coarse there.
- Glossy surfaces look flatter than in Blender. That is the price, not a fault.

Then look at it in the headset. Baked light is often darker than expected there: raise the lamps in the bake, not the exposure of the game.

## Budget

The example takes 12 draw calls and 33 kB for the grid. A 2048 lightmap uses about 22 MB of graphics memory uncompressed, about 5 MB as KTX2. Merge static meshes that share a material to lower draw calls.

## Limits

- Tested in Blender 5.3 and 4.5 as Python packages and in Chrome, on a yard and a room with a lamp. Not tested in the Blender app, in IWSDK, or on a headset.
- The sun can't move. For day and evening bake twice and switch during a cut.
- One lightmap per bake. For a large world bake it in areas.
