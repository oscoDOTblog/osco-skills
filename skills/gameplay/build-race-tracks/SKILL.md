---
name: build-race-tracks
description: "Build race tracks and computer rivals for a browser or VR racing game from a short list of straights and corners, or from a seed. Covers circuits, point-to-point roads and multi-lane highways, the road mesh, racing line, lap progress, off-road checks, minimaps, AI drivers and everyday traffic. Use for cars, karts, boats, hoverbikes or downhill runs in Three.js, IWSDK or WebXR. Not for vehicle handling, scenery or multiplayer."
---

# Build Race Tracks

Describe a track in a few lines and get everything a race needs from it. The [demo](assets/demo.html) runs a four-car race ([preview](assets/preview.jpg)).

- [race-track.mjs](scripts/race-track.mjs): road shape, racing line, target speeds, positions and mesh
- [rival-driver.mjs](scripts/rival-driver.mjs): computer drivers that queue, overtake and brake for corners
- [traffic.mjs](scripts/traffic.mjs): slower cars to weave through
- [check-track.mjs](scripts/check-track.mjs): finds problems and draws a map

None of them has dependencies. Copy the ones you need into the project, with their `.d.mts` files for TypeScript. The approach is informed by [Touge Sakura](https://github.com/ketan-ux/Initial-D) by ketan-ux (marked MIT in its package.json), with new code.

## 1. Write the layout

```js
const track = new RaceTrack( [
	{ straight: 120, name: 'Start' },
	{ turn: 90, radius: 40 },               // right is positive, left is negative
	{ straight: 80, grade: -0.05 },         // drops 5 m per 100 m
	{ turn: -165, radius: 20, name: 'Hairpin' },
	{ straight: 150, name: 'Finish' }
], { width: 9 } );
```

- **Give the player a rhythm.** Follow a fast section with a hard stop, link two or three corners, then allow a rest. Name the corners worth remembering.
- **Leave room to react.** Allow about three seconds of straight at top speed before the hardest corners, and start on a straight of 100 m or more.
- **Circuits:** pass `closed: true`. The corners must add up to about 360° or -360°, and the end must land near the start. If it doesn't, the error says how far off it is and in which direction, so adjust two straights that point in different directions. See [example-circuit.json](assets/example-circuit.json).
- **Generated roads:** `generateLayout( { seed: 7, length: 3000, style: 'technical' } )`, `'flowing'` or `'highway'`. A seed always gives the same road. Use it to find ideas, then save the layout and edit it by hand.

## 2. Check it before building anything

```sh
node scripts/check-track.mjs my-track.json map.svg
node scripts/check-track.mjs --seed 7 --length 3000 map.svg
```

It reports corners too tight for the road, steep hills, and places where the road runs into itself, with each marked red on the map. Open the map and look at it too.

Set `grip`, `topSpeed`, `accel` and `braking` to match the game's own vehicle. The racing line speeds and the rivals depend on them. If a rival slides wide, `grip` is probably set higher than the vehicle can manage.

## 3. Highways and traffic (draft)

For fast expressway racing, start from [example-highway.json](assets/example-highway.json), a 6 km loop.

- **Wide and gentle.** Use three lanes of 3.5 to 4 m, a 14 m road, and corners of 230 m radius or more. Put one or two corners that need lifting off between long flat-out stretches, or the loop gets dull.
- **Long easing and little banking.** `easing: 60` and `maxBank: 0.05` keep the road smooth at 280 km/h.
- **Landmarks.** Name and dress each section differently, with a tunnel, a bridge or a tower. On a highway they are how players learn where they are.
- **Traffic.** `new Traffic( track, { lanes: 3, seed } )`, then `traffic.near( progress, time )` each step. `progress` counts total distance over all laps. Every row leaves a lane open, and the same seed and clock put every car in the same place for all players.
- Draw traffic with one instanced mesh per vehicle kind. Look at least 400 m ahead at 280 km/h, about five seconds.
- Pass traffic to rivals in `others` along with the racers.
- `track.lanes()`, `track.dashes()` and `track.ribbon( { left: 7, right: 7, liftRight: 0.9 } )` give lane positions, lane markings and barriers.

Row spacing, traffic speed and density need tuning by people driving it. Start with a density of 0.4 and raise it with difficulty.

## 4. Build the road

- `track.ribbon()` returns positions, UVs and triangles for the road. Call it again with other edges for painted lines, kerbs and verges.
- Make pieces of about 60 m with `start` and `end`, so off-screen road is skipped.
- Place walls, signs and scenery with `track.at( s, side )`. Before placing something far from the road, use `track.locate()` to check it isn't sitting on another part of the track.
- Take vehicle height and tilt from the same track data as the mesh.

## 5. Run the race

- Call `track.locate( x, z, lastS )` for each vehicle every frame. It gives distance along the road, distance from the center, and whether it is on the road. Always pass the last distance, or a vehicle can jump to a nearby part of the track.
- **Count laps with progress, not a finish line alone.** Add up small changes in `s`, and require a few checkpoints in order, so driving backward or cutting across doesn't count.
- To put a vehicle back, use `track.at( s )` with its last good position and heading.
- Rivals return `steer`, `throttle` and `brake`. Feed those into the same physics the player uses. Set `skill` per rival, and set `catchUp: 0` for time trials or serious competition.
- Rivals steer around other cars but don't handle collisions. The game needs its own.

These modules use heading 0 toward -Z, growing clockwise, with right positive. In Three.js, `object.rotation.y = - heading`.

## 6. For VR

- Avoid sharp crests and dips, and keep `maxBank` low. Level the player's view even when the vehicle leans.
- Roads feel narrower and faster from a seat. Start with a 10 m road and check the first corner in the headset before building more.

## Check

1. Run the checker, then let one rival drive the whole track alone. It should finish without leaving the road.
2. Race the full grid for several laps. Look for cars stuck together or stuck still.
3. Drive it by hand in both the slowest and fastest vehicle.
4. Report what was tested. The bundled rivals were tested in simulation, with a simple car and with arcade-car-handling, not with every kind of vehicle physics.

If they are available, use arcade-car-handling for the player's car, build-xr-worlds for scenery and build-vr-cockpit for a grabbable wheel.
