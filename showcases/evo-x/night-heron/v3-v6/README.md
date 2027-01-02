# Night Heron V3 to V6

An original rally sedan, built from formulas without a source model. The [xr-vehicle-production](../../../../workflows/xr-vehicle-production/WORKFLOW.md) milestones set what each version is for. V2 has [its own recipe](../README.md).

```sh
pip install bpy numpy scipy opencv-python cairocffi cairosvg trimesh embreex
npm install --no-save meshoptimizer
sh showcases/evo-x/night-heron/v3-v6/make.sh
```

Run it from the repository root. It takes about ten minutes on two cores, needs about 4 GB of memory and writes to `v3-v6/out/`, which git ignores. The formulas are the master. To edit a finished car by hand, use the [Blender files](#blender-files).

| File | Holds |
| --- | --- |
| [form.py](form.py) | The body as one formula, and the outlines that cut it into panels and windows. Change the look here |
| [skins.py](skins.py) | Panel thickness, folded edges, seams and glass |
| [parts.py](parts.py) | Wheels, lamps, aero, cabin, engine and trunk |
| [art.py](art.py), [paintwork.py](paintwork.py) | The livery drawing, black panels, seams and both finishes |
| [car.py](car.py) | Assembly, hinges, ray-traced soft shadows, detail levels |
| [dress.py](dress.py) | Paints a finished car |
| [check.py](check.py) | Swings every moving part and lists what touches |
| [blend.py](blend.py) | Blender files of V1 to V6 |
| [publish.mjs](publish.mjs), [pictures.py](pictures.py) | Compressed copies for the website |

The lettering uses the fonts Archivo Black, Anton and Fira Sans.

## What changed

| Version | Goal | Change |
| --- | --- | --- |
| V3 | Interactive cockpit | New body: 2.01 m across the flares, 13 cm wider than V2, with a 3 cm lower roof, extractor hood, roof scoop, bigger wing and a deeper front end. Real glass. Right-hand-drive cabin with a moving wheel, shifter, pedals and gauges. New livery |
| V4 | Moving parts | Four doors, hood, trunk, glovebox, armrest, 34 mm of suspension travel and switchable lamps. Engine bay and trunk fitted out |
| V5 | Optimization | All solid surfaces share one material. Small swatches in the paint picture give tires, trim and metal their own gloss. Near, mid and far levels. Gloss and relief pictures at half size |
| V6 | Validation | Fixes for what the checks below found in V5 |

The wheelbase grew by 4 cm from V2 to V3, to 2.78 m.

## Cost per car

Draw calls were counted in Three.js r180 with one car and its lamps on. Texture memory assumes uncompressed pictures with mipmaps. Web bytes are the compressed model without its paint pictures, which add about 330 KB at Near for the Night Heron finish.

| Model | Triangles | Draw calls | Texture memory | Web bytes |
| --- | ---: | ---: | ---: | ---: |
| V2 | 27,280 | 9 | 48.00 MiB | 181,528 |
| V3 | 84,759 | 40 | 48.00 MiB | 764,824 |
| V4 | 92,789 | 79 | 48.00 MiB | 956,356 |
| V5 Near | 64,875 | 34 | 32.00 MiB | 711,624 |
| V5 Mid | 32,633 | 26 | 8.00 MiB | 382,004 |
| V5 Far | 13,721 | 19 | 2.00 MiB | 177,516 |
| V6 Near | 64,873 | 34 | 32.00 MiB | 712,624 |
| V6 Mid | 33,270 | 26 | 8.00 MiB | 391,268 |
| V6 Far | 13,995 | 19 | 2.00 MiB | 180,008 |

## Checks

- **Contact:** `check.py` tests each hinge at 91 positions against the rest of the car, neighboring doors in 81 combinations, and steering from −30° to +30° at three ride heights. V3, V4 and all V6 levels had no contacts. V5 had three, each a few triangles between a door and the frame around it, on Near and Far. These are samples, and contact between two positions isn't ruled out.
- **Detail changes:** Near and Mid were rendered at 25 pixels per degree, about the sharpness of a Quest 3, from three sides. At 15 m the change affected 4.7% of the car's pixels in V5 and 1.3% in V6. The missing white tire line, silver rim edge and roll cage had caused most of it.
- **Mid to Far** still changes about 11% at 15 m, because dark solid windows replace the glass. That saves five draw calls per car. Start with 12 m for Mid and 30 m for Far, and tune both in the target scene.
- **Files:** All eight models passed the Khronos glTF validator without errors or warnings, before and after compression. Every pivot and socket kept its position.
- **Reach:** From an estimated chest point, the wheel grips are 39 cm away and the shifter is 57 cm away.

## Blender files

`heron-v1.blend` to `heron-v6.blend` in the [blender-evo-x release](https://github.com/oscoDOTblog/osco-skills/releases/tag/blender-evo-x) hold the uncompressed models with every picture packed. They were saved with Blender 5.3 and need Blender 5 or later.

- **Paint:** open the node group `FINISH` in the shader editor and set its value to 0 for Night Heron or 1 for Silver.
- **Moving parts:** rotate the empties that start with `NODE_`, such as `NODE_Door_FL`. The matching mesh follows.
- **Detail levels:** V5 and V6 have the collections `near`, `mid` and `far`. Mid and far start hidden.

Changes made in Blender don't flow back into the formulas. Rebuild the files with `python showcases/evo-x/night-heron/v3-v6/blend.py showcases/evo-x/source`, then upload them as the [website README](../../../../website/README.md#add-a-model) says.

## Still open

- Nothing has been measured or tried on a headset: frame rate, reach, comfort, hand tracking and the detail changes. This is the part of V6 that needs hardware.
- Far keeps 19 draw calls because its panels still open. For traffic that never opens a door, merge them.
- Use KTX2 pictures in the app. The website uses WebP, which takes full memory once loaded.
- Mid and Far don't move the pedals, shifter, gauge needles, glovebox or armrest. Always show Near from the driver's seat.
