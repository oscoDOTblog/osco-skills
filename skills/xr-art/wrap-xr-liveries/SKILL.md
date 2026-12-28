---
name: wrap-xr-liveries
description: "Paint a livery, wrap, itasha or decal set onto a 3D vehicle or other model from artwork and a small settings file, and swap it at runtime, for Three.js, IWSDK, WebXR and Quest. Use for race numbers, sponsor lettering, two-tone or fading paint, team colors, and character art that runs across doors, or when a model has no usable UVs for its paint. Not for modeling the vehicle, tiling surfaces, or drawing the artwork itself."
---

# Wrap XR Liveries

Paint is projected onto the model from five sides, like a vinyl wrap ([preview](assets/preview.jpg)). Artwork therefore runs straight across door gaps and corners, fades follow the real height of the body, and each new livery is one picture on the same GLB.

- [wrap.py](scripts/wrap.py): flattens the paint, draws guides, paints liveries
- [livery.mjs](assets/livery.mjs): puts a livery on a car at runtime
- [example](assets/example): an original sedan with its details and one livery

Needs Python 3 with `numpy scipy opencv-python cairocffi`. No Blender. Set `SKILL` to this directory.

## 1. Prepare the model

1. Give everything that can be painted one material called `paint`, and nothing else. Wheels, trim and real glass keep their own. If the paint is already split into several, name them all in every command, such as `"material=Paint_*"`. They share one picture.
2. Reduce the model first. Painting a dense source model is slow.
3. Use the version from before Draco, Meshopt or KTX2 compression.
4. Front is +Z and up is +Y, in meters.

```sh
python "$SKILL/scripts/wrap.py" unwrap car.glb car-uv.glb size=2048
```

This gives every side its own flat piece and prints how close the player can get before the paint looks soft. Skip it if the paint already has UVs where no two places share a spot. Mirrored halves don't work, because lettering would come out backwards on one side. `paint` warns about them.

## 2. Split the picture in two

| File | Holds | Changes |
| --- | --- | --- |
| `details.json` | Windows, lamps, door gaps, grille, with `"over": 1` | Once per car |
| `livery.json` | Colors, artwork, numbers, lettering | Once per livery |

Details always lie above the livery, so artwork can cross a window line without covering the glass. Copy both from the example. `"parts"` at the top of `details.json` names the nodes that artwork may land on, so it doesn't also cover the wing and mirrors.

## 3. Paint

```sh
python "$SKILL/scripts/wrap.py" guide car-uv.glb out/guide details.json                # blank sides to draw on
python "$SKILL/scripts/wrap.py" paint car-uv.glb out/heron details.json livery.json
```

It writes `_base.png` (color), `_orm.png` (gloss) and a flat picture of each side. For a viewer, an audit or a car that never changes paint, put them into a copy of the model:

```sh
python "$SKILL/scripts/wrap.py" apply car-uv.glb out/heron car-heron.glb
```

| Layer | Main keys |
| --- | --- |
| `fill` | `color`, `parts` (node names) |
| `fade` | `axis`, `from`, `to`, `color`, `color2` |
| `image` | `on`, `file`, `at`, `width` |
| `text` | `on`, `at`, `text`, `font`, `height`, `slant`, `outline` |
| `shape`, `line`, `disc` | `on`, `points` or `at` and `r`, `color`, `width`, `round` |

All take `rough` and `metal`. Drawn layers also take `opacity` and `over`, and images and text take `turn`. `on` is `left`, `right`, `top`, `front` or `rear`.

- **Positions are meters as seen on that side.** On the left side, minus is towards the front. On top, front is up.
- **Both sides at once:** `"on": ["left", "right"]` mirrors artwork so it faces forwards on both, but keeps lettering readable.
- **Install the fonts you name.** A missing one is replaced by a default without a warning. The example uses Anton, Archivo Black and Fira Sans.

## 4. Artwork

- Use only pictures the user made or may use. Don't recreate characters, logos or car makers' badges.
- Settle new artwork with the concept rounds of model-from-concept-art, if available. Draw on the guide, so wheels and handles don't land on a face.
- Export it as PNG with transparency, at about 1000 px per meter.
- Keep it bold. Cel shading and night light darken paint, so check the livery in the game's own light before approving it.

## 5. Use it

```js
import { createLivery } from './livery.mjs';

const livery = createLivery( car );       // each car gets its own paint material
livery.wear( heronTexture );
```

- Compress the finished picture to KTX2, and load only the liveries on screen.
- Player and rival can share one GLB with different paint.
- Projected lamps don't glow. Put lit parts in their own mesh.

## Check

1. Look at both sides, the back and the top. Lettering must read correctly on each.
2. Follow one line of the artwork across every door gap and corner.
3. Look from the distance and light the player has. Say if it wasn't seen in a headset.
4. Check the file with audit-xr-glb, if available.
