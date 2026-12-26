---
name: grow-xr-plants
description: "Grow grass, ferns, bushes, trees and conifers from a script and fill a Three.js, IWSDK or WebXR scene with thousands of them, with matching levels of detail, wind and instancing. Use for forests, roadsides, gardens and meadows, for plants that pop or change color between levels, or when leaf textures with transparency are too slow on Quest. Not for terrain, rocks, crops with fruit or single showpiece plants."
---

# Grow XR Plants

Every leaf is a small triangle, so there are no see-through leaf textures, which are slow on headsets. Each simpler level covers the same area in the same color as the full plant, so the switch is hard to see. The [preview](assets/preview.jpg) is a scene with 11,930 plants, about 4,700 of them drawn at once, beside a road painted with paint-xr-textures. It takes 21 draw calls and 437,000 triangles per eye, which is too much for a Quest: use a higher `px` for a forest that dense.

- [grow.py](scripts/grow.py): grows a plant and writes the GLB
- [plant-field.mjs](assets/plant-field.mjs): draws thousands of them, with wind

The method comes from [RallyBench](https://github.com/matthewthedude/rallybench) by Matthew Abides, MIT. Keep `LICENSE-rallybench.txt` with the scripts. Needs Python 3 with numpy, but no Blender. Set `SKILL` to this directory.

## 1. Grow

```sh
python "$SKILL/scripts/grow.py" list
python "$SKILL/scripts/grow.py" tree out/plants name=birch_a seed=3 height=8 leaf=6f8f34,c9a227 bark=cfcac0
python "$SKILL/scripts/grow.py" grass out/plants name=verge_a height=.3 dry=.3 px=40
```

- **Grow three or four per kind** with different seeds. With turning, scaling and tint that is enough for a forest.
- **`leaf` takes several colors** and mixes between them, so autumn is only a different list.
- **`px` is the cost dial:** how many headset pixels one triangle covers when its level appears. Use 24 for a few plants and 40 or more for crowds.
- **`distances`** sets where each level starts. For a slow walk start levels later, for a fast vehicle earlier.

Open `_levels.png`. The lower row shows, for each switch, the plant before and after at the size the headset shows. In the report, `covers` should stay between 0.9 and 1.15. Only the last level of grass, a triangle or two per tuft, may go higher.

## 2. Plant

```js
import { createPlantField } from './plant-field.mjs';

const { scene: birch } = await loader.loadAsync( 'birch_a.glb' );
const forest = createPlantField( birch, [ { x: 4, y: 0, z: - 9 }, { x: 6, y: 0.2, z: - 14, yaw: 1, scale: 1.2 } ] );
scene.add( forest.object );

forest.update( headPosition, headDirection, seconds );     // every frame, once for both eyes
```

- Positions are in world space. Leave `forest.object` unmoved.
- Share one `plantMaterial()` between fields to keep shader changes low, and set `wind` there.
- The far distance is thinned: only some plants are drawn, each a little larger, so the wood looks equally dense.
- Use build-xr-worlds for deciding where things stand, if it is available. Put plants in clumps, larger ones at the back, and keep roads and hands clear.

## 3. Hold the budget

1. Read `forest.triangles` at the heaviest spot and double it for two eyes.
2. If it is too much, raise `px` first, then shorten the view with fog, then plant fewer of the most expensive kind.
3. Near trees cost most. Keep the first few meters beside the player to grass and ferns.

## Add a kind

Write a function in `grow.py` like the others: place stems, blades and leaves, then return `p.done()` and add it to `KINDS` and `NEAR`. Levels, light, wind and preview come by themselves.

## Limits

- Leaves are plain triangles, so within about half a meter they look simple. Use a hero model there.
- Plants don't cast shadows. The light inside each plant is baked, so put a soft dark patch on the ground below trees.
- Tested in desktop Chromium. Measure in the headset before reporting frame rates.
