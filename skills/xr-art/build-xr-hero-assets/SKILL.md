---
name: build-xr-hero-assets
description: "Build a detailed centerpiece 3D model from code in Blender, or take an existing heavy model, and bake it into one small GLB with levels of detail for Quest, Three.js, IWSDK or WebXR. Use for vehicles, cockpits, helmets, tools, machines and other hero objects seen up close, for baking high-poly to low-poly, or for reducing a GLB that is too heavy. Not for simple low-poly props, plants or whole environments."
---

# Build XR Hero Assets

Model an object with every screw in place, then bake it down to something a headset can draw. The bundled helmet goes from 401,662 triangles to 21,323, 7,846 and 2,322, with one set of textures and three draw calls ([preview](assets/preview.jpg)).

- [kit.py](scripts/kit.py) and [panels.py](scripts/panels.py): modeling tools for Blender Python
- [bake_hero.py](scripts/bake_hero.py): detailed model to game-ready GLB
- [compare_hero.py](scripts/compare_hero.py): both side by side at headset size, with the difference in numbers
- [hero-lod.mjs](assets/hero-lod.mjs): shows the right level in Three.js
- [example_helmet.py](assets/example_helmet.py): a complete recipe to copy

Adapted from the workflow of [RallyBench](https://github.com/matthewthedude/rallybench) and [its film](https://github.com/matthewthedude/rallybench-film) by Matthew Abides, MIT. Keep `LICENSE-rallybench.txt` with the scripts. The car and other models of that project are CC BY 4.0 and aren't included.

## Setup

Needs Blender 4.5 or newer, Node 20.11 or newer, and `npm install --save-dev meshoptimizer` in the project. Without the Blender app, `pip install bpy` and start the scripts with `python` instead of `blender -b ... -P`. Set `SKILL` to this directory.

If a detailed model already exists as .blend, .glb, .fbx or .obj, go straight to step 3.

## 1. Plan

1. **Write the measurements first.** Put every key position in one block at the top of the recipe, or in one file when several recipes share it: overall size, hinges, grips, openings, the player's eye. All parts read their numbers from there, so they fit together.
2. **Decide how close the player gets.** The distances drive everything later. A held object is seen from about 0.4 m, a dashboard from 0.6 m.
3. **Collect references** for proportions and materials. Invent brands, and design an original shape rather than copying a real product.

## 2. Model

Copy the example and work from large to small. Render after every stage and look at the pictures before going on.

1. **Blockout.** Grey boxes, viewed from the player's own eye position. Fix proportions here.
2. **Body as one formula.** For curved shells, write one function that is negative inside, then cut every panel out of it. Reflections then run on across the gaps, which is what makes it look manufactured.
3. **Hardware.** Fasteners, seams, welds, cables, straps and stitches are ready in the kit.
4. **Materials in layers.** Start with a base, then roughness variation, wear on edges, and dust on upward faces.
5. **Game parts.** Use `K.node("visor", pivot)` for anything that moves, `K.socket("grip", ...)` for attachment points, and the name `COL_...` for collision shapes.

Read [modeling.md](references/modeling.md) for which tool suits which shape and for common faults.

```sh
blender -b --factory-startup --python-exit-code 1 -P "$SKILL/assets/example_helmet.py" -- out/helmet review=1
```

If a rigid sedan needs separate paint slots or live wheel pivots, keep a copy before baking. Use optimize-xr-vehicles on that copy. The single-material bake below cannot preserve independent livery slots.

## 3. Bake

```sh
blender -b --factory-startup --python-exit-code 1 -P "$SKILL/scripts/bake_hero.py" -- \
  out/helmet/helmet.blend out/helmet/game distances=0.4,1.5,5 texture=2048 triangles=0,0,2500 dense="lining=.35;strap=.7"
```

- `distances` sets where each level is first seen. The script works out the allowed error from what one Quest 3 pixel covers there.
- `triangles` sets upper limits, with 0 for none. If a limit costs too much shape, the report says from what distance the level really holds.
- `eye=x,y,z,reach` is for cockpits and rooms, in Blender coordinates. Everything the player's head can't see from there is removed. Separate several positions with `;`.
- `dense` gives parts more or fewer texels by name.
- For quick tries add `texture=1024 ss=1 samples=2`.

It writes the GLB, `collision.glb` and `report.json`. All levels share one material. Textures are PNG, because IWSDK's build step compresses them to KTX2. Elsewhere use glTF Transform.

## 4. Compare

```sh
blender -b --factory-startup --python-exit-code 1 -P "$SKILL/scripts/compare_hero.py" -- \
  out/helmet/helmet.blend out/helmet/game/helmet.glb out/helmet/compare
```

Open `sheet.png` as well as reading the numbers. If a level is off:

| Sign | Fix |
| --- | --- |
| Outline below 0.97 | Raise or remove that level's `triangles` limit |
| Blurry up close | Larger `texture`, or lower `dense` for hidden and plain parts |
| Holes | A part is only visible in a pose the cameras missed. Add an `eye`, or use `keep=1` |
| Too dark or bright | Look for glass, clear coat or mixed shaders. Only one Principled material per surface is baked |
| Far level still heavy | Many small loose parts. Join or drop them in the recipe |

## 5. Use it

```js
import { createHeroLevels } from './hero-lod.mjs';

const { scene: helmet } = await loader.loadAsync( 'helmet.glb' );
const levels = createHeroLevels( helmet );
levels.update( headPosition );                          // every frame
helmet.getObjectByName( 'visor' ).rotation.x = 0.7;     // moving parts keep one node for all levels
```

## Limits

- Glass becomes a tinted see-through surface without refraction.
- Clear coat is folded into the roughness, and subsurface and sheen are left out.
- Skinned characters aren't supported.
- Tested with Blender's Python module 4.5 and 5.3 and in desktop Chromium. If the result hasn't been seen in a headset, say so.

Use audit-xr-glb for limits in CI, direct-xr-art to match a style and paint-xr-textures for tiling surfaces, if they are available. For simple props, build-xr-assets is quicker.
