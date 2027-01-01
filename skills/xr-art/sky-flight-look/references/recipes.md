# Recipes

How each part is made. All of it can be read as working code in `assets/starter.html`; this file says what matters and what to do in another engine.

Contents: order of the finish, colour, sky, clouds, water, ground, far land, figure, air and weather, other engines, render cost.

## Order of the finish

The order matters more than the single effects.

1. World in linear light, 16-bit float, with a second target that holds screen movement (xy) and distance (z, 0 for sky).
2. Motion blur along that movement. Shutter about half a frame, .3 over flowers. Fast pixels spread a few pixels over their neighbours, so edges have no teeth.
3. Rush: smear outwards from the point flown to. Strength grows with the square of the speed and starts outside a disc round the figure (from .3 to 1.0 picture heights).
4. Figure from its own layer, antialiased more than the rest.
5. Rim: blur the background without the figure, and add it at the figure's edge where the background is brighter than the figure. Cap the background's brightness first, or the figure turns to milk before a white cloud.
6. Sun shafts: bright sky near the sun, drawn outwards in two passes of 12 steps. Only for a low sun.
7. Bloom: six half-size steps, always starting from the same size, so the glow is as wide at every resolution.
8. Small lens colour error at the corners, mild sharpening, exposure, vignette, film curve, saturation, contrast, noise of one 8-bit step against bands in the sky.

## Colour

- Tone curve: `(x(2.51x+.03))/(x(2.43x+.59)+.14)`, then gamma 2.2.
- `D(c)` is its inverse. Mix colours first as screen colours, then put them through `D()`.
- Lights, glints, lamps and glow: `pow(c, 2.2) * strength`, without `D()`.

## Sky

- Five colours by elevation with soft steps between them. The step at the horizon is the largest.
- Glow: a wide weak one plus a narrow strong one, both running out without an edge.
- Feather clouds: noise stretched about 14 to 1 along the wind. Turn the wind 40 to 60 degrees off the flight, or they fan out like rays. Above the clouds the fan is wanted.

## Clouds

1. **Plan.** A tiling map of cloud heights from above. Each cloud is a heap of domes: one broad, about a dozen smaller, higher in the middle. Three sizes of cloud, few large ones.
2. **Billows.** A tiling 3D block of overlapping round bulges where the highest wins. That leaves round heads with sharp creases. Ordinary smooth noise gives smoke instead.
3. **Body.** Height from the plan, flat base, bulges added in two or three sizes. They fade out at the base.
4. **Light.** March a few steps to the sun, then choose between base, side and lit colour by what gets through, by height, and by how deep a fold lies. Thin edges near the sun get extra light.
5. **Distance.** Fade to the sky colour in that direction.

Over time they drift. Let heads grow and dissolve slowly and out of sight; a cloud that changes on the spot looks wrong. Put the same plan on the ground as moving shadow and in the water as reflection, so that sky and land belong together.

## Water

- Slopes from six or seven wave sizes. Waves finer than a pixel become roughness, not glitter.
- Reflection by angle: dark and deep below the eye, sky colour towards the horizon.
- Reflect the clouds' side colour, not their white tops.
- Sun path: narrow and bright far off, weak and soft near the eye. Near glints flash as they pass.
- Foam only from a cause: wind, rock, hull, a hand, the wake.

## Ground

- One height field for land, plants and camera. Keep a flat lane where the eye flies, or take the eye's height from the ground. The camera must not sink in.
- Grass: broad patches, then middle patches, then fine streaks that fade to their mean.
- Flowers: several turned grids of different cell sizes, so that no rows show. Size near 5 cm. A slow noise decides which kind grows where.
- At speed they become streaks by themselves. Do not draw streaks.
- Close plants for slow shots need real geometry: single blades, petals, stalks. The starter does not have them.
- Put a soft blue-green shadow of the figure on the ground when it flies low.

## Far land

- Three ridges behind each other, each lighter and nearer to the horizon colour.
- Gullies and woods as soft light and dark, sunlit on one side.
- At night: no detail, only outline and lights that get denser towards the water.

## Figure

- Smooth body shapes blended into each other. Broad soft highlight, light from the sky above, light from the ground below, dark seams where parts meet.
- It leans into a bend a little more than the camera does, and slightly before it.
- Loose parts (scarf, hair, cloth) follow late, in waves that run from root to tip.
- Seen from behind most of the time, a little off the middle, a fifth to a third of the picture high.

## Air and weather

- Speed is shown by blur, hair, cloth, spray and dust. Use short soft streaks sparingly and only in open air.
- Rain: two or three layers of slanted strokes at different distances, paler than the sky behind them.
- Lightning: one stroke and one or two weaker ones in the same channel, about seven frames at 30 per second, and it lights the cloud round it.

## Other engines

- Render to half-float targets and switch the engine's own tone mapping off. Apply the curve once, at the end.
- three.js: set `renderer.toneMapping = THREE.NoToneMapping`, keep the scene linear, write movement and distance to a second target, and build steps 2 to 8 as full-screen passes.
- Without a movement target, work the blur out from distance and the camera matrices of two moments. That is right for everything that does not move by itself.
- A baked sky picture is fine for a short shot. For a long flight the clouds must be real places that are passed.

## Render cost

- Live: world at .6 of the picture size, figure and finish at full size. Lower `q` first if it stutters.
- Film: `q=1` and a large size, frame by frame with `scripts/shoot.mjs`.
- A phone may not manage the live page. Give it a rendered film instead.
