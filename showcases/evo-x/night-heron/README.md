# Night Heron V2 recipe

Builds the car from formulas, without a source model. Original design, 27,280 triangles and 9 draw calls. V3 to V6 have [their own recipe](v3-v6/README.md).

```sh
pip install bpy numpy scipy opencv-python cairocffi
npm install --no-save meshoptimizer
sh showcases/evo-x/night-heron/make.sh
```

Run it from the repository root. It takes about two minutes and writes to `night-heron/out/`, which git ignores.

| File | Holds |
| --- | --- |
| [shape.py](shape.py) | Measurements and the body formula. Change the look here |
| [build.py](build.py) | Wheels, lamps, trim, mesh reduction, soft shading and part names |
| [details.py](details.py) | Painted windows, door gaps and both finishes |

It uses the modeling tools of build-xr-hero-assets and the painter of wrap-xr-liveries. After changing the body or wheels, run the steering check of build-xr-vehicles on `out/sedan.glb`. That skill's `check.py` and optimize-xr-vehicles expect its own sedan recipe and don't apply here.

The lettering uses the fonts Archivo Black, Anton and Fira Sans.
