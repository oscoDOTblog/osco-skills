# Placement and streaming

Copy scripts/cells.mjs into the project if its XZ convention fits. Adapt paths and TypeScript declarations as needed. Call only when building a cell or changing density. Seed each family separately. Generate decisions in absolute coordinates before floating-origin offsets. Keep indices within signed 32-bit range.

```js
import {cell, levelAt} from './cells.mjs'
const opts = {
  seed: 23, slots: 8, spacing: 4, radius: 1.1, variants: 3,
  corridors: [{points: [[-20,0],[20,0],[30,10]], halfWidth: 2.5}],
  heightAt: (x,z)=>terrain.height(x,z),
  accepts: p=>terrain.slope(p.x,p.z)<0.4
}
const width=opts.slots*opts.spacing
const rows=cell(Math.floor(player.x/width),Math.floor(player.z/width),opts)
const next=levelAt(distance,[12,35],lastLevel,0.12)
```

Use the project's real terrain API and confirm slope units. One jittered position per slot leaves room for a circumscribed radius including scaling, yaw and maximum movement. Check across different families with a shared occupancy grid or fixed priorities. For winding rails, sample splines densely and pad clearance for chord error. The mask conservatively excludes all heights, including beneath bridges. Use an explicit height-aware test for stacked routes. Add landing and takeoff polygons, spawn pads and sightlines via accepts. Return NaN for water or missing surfaces if appropriate.

For Three.js, group rows by cell, geometry, material and level. Flatten static mesh child transforms relative to the asset origin, then multiply placement by each child transform. Set all instance matrices, update count, mark instanceMatrix.needsUpdate, and recompute bounds after movement. Avoid per-frame object allocation. Use shared geometry and material ownership. Dispose instance buffers on eviction and shared resources only after the last reference. Avoid rigid instancing for independently skinned characters.

For wind, store a height weight with zero at roots and keep a common clock. Reproduce the deformation in any shadow pass and expand culling bounds. Compare opaque geometry against alpha-cut cards on device. Use one LOD decision for both eyes and avoid camera-facing rotations that differ per eye.

Run the same seed with different load orders, cross negative cell boundaries, return to spawn, and teleport across two level thresholds. Compare IDs and transforms before and after. Lower density with the same seed to remove a stable subset. Verify no family clips a reserved path, memory returns to a plateau, and collision remains unchanged during level transitions.
