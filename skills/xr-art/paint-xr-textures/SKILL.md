---
name: paint-xr-textures
description: "Paint seamless PBR textures, signs and lettering with a Python script instead of an image model or photo scans, for Three.js, IWSDK, WebXR or Blender. Use for asphalt, concrete, painted or brushed metal, leather, fabric, carbon fiber, forest floor and similar surfaces, for decals and labels, or for wet roads and puddles. Not for baking a model's own textures, characters or illustrations."
---

# Paint XR Textures

Make surfaces from noise, stones, threads and strokes in a second or two each. They tile, have a true size in meters, and always come out the same for the same seed ([preview](assets/preview.jpg)).

- [paint.py](scripts/paint.py): nine ready surfaces, including lettering
- [texkit.py](scripts/texkit.py): the brushes they are made of
- [wet-ground.mjs](assets/wet-ground.mjs): rain and puddles for any ground, in Three.js

Adapted from [RallyBench: the film](https://github.com/matthewthedude/rallybench-film) by Matthew Abides, MIT. Keep `LICENSE-rallybench.txt` with the scripts. Needs Python 3 with numpy. Set `SKILL` to this directory.

## 1. Paint

```sh
python "$SKILL/scripts/paint.py" list
python "$SKILL/scripts/paint.py" painted_metal out/textures color=2f6f8f chips=.6 seed=4 name=door
python "$SKILL/scripts/paint.py" label out/textures text="PIT 4|KEEP CLEAR" plate=1f2a30 color=f2efe6
```

Each surface writes:

| File | Content |
| --- | --- |
| `_base.png` | Color. Alpha holds the height, or the coverage for `label` |
| `_normal.png` | Normal map in the glTF direction |
| `_orm.png` | Occlusion, roughness, metal |
| `_preview.png` | Left: tiled three times, to show repetition. Right: full size |
| `.json` | Size in meters, sharpest viewing distance, mean color |

Look at the preview every time. In the left half, look for anything the eye finds again, such as one bright stone or a dark cloud.

## 2. Choose the size

- **Texels per meter decide sharpness.** The script prints the distance from which the texture is sharp on a Quest 3. For something held in the hand, use a smaller piece (`metres=.2`), not a larger picture.
- **2048 px is the usual limit,** and 1024 px is often enough for walls and floors.
- **Set the repeat from the true size:** a 6 m wide road with a 2 m texture repeats 3 times.

## 3. Hide the repetition

1. Keep one tile calm. Leave cracks, stains and leaves out of large areas, and add them as decals or a second layer.
2. Vary tone in the shader with slow noise. `wet-ground.mjs` does this even when dry.
3. Break up long views with objects, seams and edges.

## 4. Wet ground

```js
import { makeWet } from './wet-ground.mjs';

const road = new MeshStandardMaterial( { map, normalMap, roughnessMap: orm, metalnessMap: orm, aoMap: orm } );
const rain = makeWet( road, { wetness: 1, puddles: 0.45 } );
rain.wetness.value = 0;     // dry again
```

Water collects where the height map is low, so stones stick out at the edge of a puddle. Puddles mirror `scene.environment`, so give it the same sky and lamps as the scene. The map's alpha must survive compression, so check it after the build.

## 5. Paint something new

Copy the function in `paint.py` that comes closest. Work in this order:

1. **Height first,** in meters. Normals and occlusion follow from it.
2. **Color from height:** dirt in the hollows, wear on the tops.
3. **Roughness last,** and never one value everywhere.

`X.noise` gives clouds and grain, with a stretch for brushed or woven looks. `X.worley` gives cells, pebbles and grain. `X.Canvas` draws strokes and shapes, and `X.scatter` lays stones or leaves on top of each other. `X.rank` turns any noise into even values, so `rank < 0.3` covers exactly 30%.

Photo scans still win for bark, moss and natural rock. Poly Haven has free ones (CC0). Crop, tint and mix them with `texkit` so that they match.

## Check

1. The seam value should be about 1 or less.
2. View it in the scene at the player's eye height, near and far. Shimmer in the distance means missing mipmaps or too little anisotropy.
3. Check with audit-xr-glb if available, and say if headset testing is still missing.
