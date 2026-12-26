# Modeling from code

## Which tool for which shape

| Shape | Tool |
| --- | --- |
| Boxes, housings, buttons | `K.box( r= )`. Always round the edges, since a sharp edge catches no light |
| Turned parts: knobs, wheels, nozzles | `K.lathe( profile )` |
| Flat plates with holes | `K.plate( [ outer, hole, ... ], thickness )` |
| Tubes, frames, hoses, cables | `K.tube` for bent corners, `K.cable` for soft curves, `K.sweep` for any profile |
| Belts and webbing | `K.strap`, then `K.stitches` along both edges |
| Curved shells with gaps | `P.panel` on a formula |
| Closed curved bodies with openings | `P.solid` on a formula |
| Organic, melted-together shapes: grips, hands | `K.SDF` with smooth unions |
| Screws, rivets, bolts | `K.fastener( kind, diameter, position, normal )`. Copies share geometry and texels |
| Weld beads | `K.weld` along a joint |

`K` is `kit`, `P` is `panels`.

## Bodies as formulas

A body is a function `F( x, y, z )` on arrays, negative inside and roughly in meters near the surface.

- Join shapes with `P.rmin( a, b, radius )` and cut with `P.rmax( a, -b, radius )`. The radius rounds the edge.
- Use `np.abs( x )` for a symmetric body.
- Add creases, bulges and steps as small terms with `P.sstep`.
- `P.Planar` looks at the body from one side, `P.Fan` unrolls it around a vertical axis. Draw panel outlines in that view. If outline points miss the surface, the error names one of them.
- `gap` pulls the edge back from the drawn line, so half the visible gap. Real gaps are 2 to 4 mm on a car and under 1 mm on a tool.
- Raise parts by using the same body with `offset=`. They follow its curve exactly.
- `P.solid` needs a voxel size of about a quarter of the smallest radius. Halving it takes eight times the memory.

## Materials

`K.M( name, color, roughness, metal )` wraps one Principled shader. Chain layers from fine to coarse:

`.micro()` fine grain, `.rough_var( lo, hi )` uneven gloss, `.wear( color )` scuffed edges, `.dust()` dirt on upward faces, then `.mat`.

- Colors are linear. Few real surfaces are darker than 0.02 or lighter than 0.8.
- Uneven roughness does more for realism than color variation.
- `wear` needs a reasonably dense mesh at the edges.
- Patterns follow object coordinates, so they survive the bake even though all parts are joined there.

## Working in stages

These habits are what made the original project work, with about 100 scripts and one shared result:

- **One script per part, one file of measurements for all.** Each script rebuilds its part from nothing.
- **Fixed random seeds,** so a rebuild changes only what was edited.
- **A set of named cameras per part,** always the same, including the player's own view and one close-up per detail.
- **Look at every render before continuing.** Fix the largest visible fault first, then render the same views again.
- **Keep the detailed render as the yardstick** and measure the game version against it, not against memory.

## Common faults

| What you see | Cause |
| --- | --- |
| Dark star shapes on smooth panels | Bad normals. Pass `N` from `P.panel` or `P.solid` to `P.build` |
| Light leaking through gaps | Nothing behind the gap. Add a dark strip with `P.backing` |
| Everything looks like plastic | One roughness everywhere, or edges without radius |
| Flickering surfaces | Two faces in the same place. Offset one by at least 0.3 mm |
| Part turned inside out | Order of the outline or faces. Pass `flip=True` to `P.build` |
