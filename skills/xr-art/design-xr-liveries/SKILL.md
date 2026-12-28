---
name: design-xr-liveries
description: "Calibrate side-specific artwork to measured stations on a Blender master. Use for left/right photo matching, panel strip charts, an asymmetric UV test or paired clean and projected exports. For general paint, decals or runtime texture swaps use wrap-xr-liveries."
---

# Design XR liveries

Use an editable base and export a second variant with the same geometry, pivots and sockets. Start with the requested finish, source art and a view of each side. Use paint-xr-textures for underlying surfaces and lettering. Use build-xr-vehicles for a missing body.

## Prepare the surface

1. Keep a clean master. Work in metres with the nose at −Y, roof at +Z, vehicle left at +X. Assign exact material names to the face regions that receive paint. Share one slot name across doors and fenders on the same side. Exclude trim, inside faces, rubber, glass and wheel wells. Split artwork at sharp bends.
2. Start from flat art where available. For a reference projection mark the axles, belt line and sill. Account for perspective and occlusion. Flag reflections, baked handles and missing areas for repaint. Use separate readable wordmarks on both sides even when the illustration flips.
3. Use complete opaque color maps for the projected slots. Composite transparent artwork over the paint first. For continuous art around corners or severe foreshortening, unwrap and paint the actual UV islands in Blender instead. Check seams with an asymmetric grid.

## Project

Set SKILL to this folder. Use Blender 4.3+ in background mode. Start from the clean source on every run. The sample requires Paint_L and Paint_R on a body within ±3 m of the origin along Y and 0–2 m in height.

```sh
blender -b base.blend --python-exit-code 1 -P "$SKILL/scripts/wrap.py" -- "$SKILL/assets/grid.json" preview
```

Copy [grid.json](assets/grid.json) into the project. Replace @grid with image paths relative to the JSON. Use a fresh output directory. Each material rule takes an image and view, or a solid `"linear_rgb": [0.01,0.16,0.17]`. Optional keys are Metallic, Roughness and Coat Weight in 0–1. The assigned slots get fresh Principled shaders. Preserve special shader graphs separately.

Each station contains seven numbers in this order.

| Values | Meaning |
| --- | --- |
| position | Horizontal coordinate in the chart, strictly increasing |
| low, high | Vertical extent at that position, in world metres |
| uLow, vLow | Source image point for the low edge, normalized from the top left |
| uHigh, vHigh | Source point for the high edge, same convention |

Both left and right use (Y,Z). Increase U toward the tail on the left and decrease it on the right for already readable side photos. Use (X,Y) for top, (−X,Z) for rear and (X,Z) for front. Break strips at landmarks. Add mesh loops at station boundaries because the exporter interpolates within triangles. The script rejects folded or out-of-range charts. Use `"clamp": true` only for intended edge extensions.

## Verify

Run `python3 "$SKILL/scripts/check.py" base.glb preview/wrap.glb` for paired Blender exports with unique node names. It compares transforms, child names, triangle counts and local bounds, then checks UV presence on textured wrap slots. Inspect coverage.json, then open wrap.glb with audit-xr-glb. Compare wheel centers, object names, bounds and face counts against the base. Check both sides straight on and at a grazing angle. Inspect letters, door handles, arch boundaries, thin stripes, bumper joins and distant mipmaps. Verify the packed wrap.blend can reopen without external art. A projection can embed the entire source image. Keep private references out of public outputs and use cleared, flattened maps for release.
