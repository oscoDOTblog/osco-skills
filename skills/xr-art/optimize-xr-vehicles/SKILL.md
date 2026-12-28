---
name: optimize-xr-vehicles
description: "Generate near, mid and far GLBs from a rigid build-xr-vehicles sedan. Preserve wheel and steering pivots, paint slots and driver sockets while reducing geometry and batching compatible sibling meshes."
---

# Optimize XR Vehicles

Use Blender 4.3+ and an uncompressed self-contained GLB from build-xr-vehicles. Set SKILL to this folder and VEHICLE to build-xr-vehicles. Keep the original master and its exact sedan configuration. Choose a new output directory on every run.

```sh
blender -b --factory-startup --python-exit-code 1 -P "$SKILL/scripts/levels.py" -- study/base.glb levels
for f in levels/LOD*.glb; do
  blender -b --factory-startup --python-exit-code 1 -P "$VEHICLE/scripts/check.py" -- car.json "$f" || exit 1
done
blender -b --factory-startup --python-exit-code 1 -P "$VEHICLE/scripts/clearance.py" -- levels/LOD*.glb
```

1. Use a single rigid scene with empty pivot parents. Each level starts from the input. Joining changes mesh names. Keep any object with a gameplay identity under its own named parent. Do not use this on rigged or animated assets.
2. The near level batches compatible sibling meshes by material and vertex attributes. Mid and far also target 55% and 25% on eligible parts only. Tires, paint, textured geometry and small parts stay detailed. Author simpler replacements when these dominate. For calibrated projections run this after projection. For a swappable atlas generate the UVs after reduction.
3. Read levels.json. Compare actual bytes, triangles and primitive counts. A round trip can increase bytes. Primitive counts are not render calls. Inspect seams, projected textures, normals, tire contact and cockpit sight lines. Run audit-xr-glb with --lods in near-to-far order before accepting a set. If geometry does not decrease, revise the protected parts manually.
4. Use one center-eye distance per vehicle for both eyes. Start with 10 m and 22 m thresholds and a 10% return margin. Keep the last level per vehicle, copy wheel and steering pose when switching and force near in the cabin. Measure transitions and frame times on hardware.
