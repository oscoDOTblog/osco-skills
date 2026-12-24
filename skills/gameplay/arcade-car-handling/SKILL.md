---
name: arcade-car-handling
description: "Draft: give cars forgiving arcade handling that never spins out, for highway racers, kart games and other pick-up-and-play driving in Three.js, IWSDK or WebXR. Use when a car feels slippery, twitchy, floaty or hard to control, or to add wall sliding, slipstream, car contact, steering help or a power-versus-handling choice. Not for realistic simulation, drift scoring, or building tracks."
---

# Arcade Car Handling

> **Draft.** Tested in simulation only. The numbers are starting points until people have driven with them in a headset and on a phone. See [What still needs finishing](#what-still-needs-finishing).

Make a car anyone can drive right away, where getting faster is the challenge. Copy [arcade-car.mjs](scripts/arcade-car.mjs) into the project, plus its `.d.mts` file for TypeScript. It has no dependencies.

## The idea

- **Mistakes cost speed, not control.** The car can run wide, scrape a wall or slow down. It cannot spin, flip or stop dead.
- **Steering is a request.** Full steering always means "the tightest turn this car can hold right now", so it is never too much. This is the most common fix for a slippery car: many games let the wheels turn far past the point where the tires grip, and extra steering then makes the car turn *less*.
- **Smooth is fast.** Turning costs a little speed, so a clean line beats a busy one without punishing beginners.
- **The road is the opponent.** With the car easy to control, the challenge comes from traffic, rivals, slipstreams and picking a line.

This suits games in the spirit of highway arcade racers. For drifting or simulation, use a tire model instead.

## Use it

```js
import { ArcadeCar, keepOnRoad, slipstream, bump, tune } from './arcade-car.mjs';

const car = new ArcadeCar( tune( 0.3 ) ); // -1 all handling, 1 all power
car.place( track.at( 0, 3 ) );
let s = 0;

// every step
const here = track.at( s );
car.update( { steer, throttle, brake }, dt, {
	road: { heading: here.heading, bend: track.sample( track.curvature, s ) }, // steering help
	draft: slipstream( carsNearby ) // [ { ahead, side, speed } ]
} );
for ( const other of carsNearby ) bump( car, other );
const wall = keepOnRoad( car, track, dt, { near: s } );
s = wall.s;
```

`track` is a `RaceTrack` from build-race-tracks. Without one, skip `road` and `keepOnRoad` and handle walls in the game.

- **Match the frame exactly.** Cut each rendered frame into equal steps of 1/60 of a second or less that add up to the frame time. A fixed 1/120 step that ignores the frame rate makes the world judder at speed, because 1/120 of a second at 288 km/h is 67 cm. Use a fixed step only if you also blend between steps when drawing.
- Send every control (wheel, stick, keys, tilt) into the same `steer` value. Don't change the car per device. If one device needs help, raise `assist` for it.
- Give computer cars the same `ArcadeCar`. Pass `steerFor: ( bend, speed ) => car.steerFor( bend, speed )` to `RivalDriver`.

## Tune it

Change one number at a time, in this order. Put them on a live panel so nobody has to reload.

| If the car feels | Change |
| --- | --- |
| Slippery, or runs wide everywhere | Raise `grip` |
| Glued to the road, corners are dull | Lower `grip` |
| Twitchy at speed | Lower `steerSpeed` |
| Slow to answer | Raise `steerSpeed` |
| Punishing in corners | Lower `scrub` |
| Like it drives itself | Lower `assist` |
| Hard to keep straight | Raise `assist` or `centreSpeed` |

Set top speed and track together. At speed `v` in m/s, the tightest corner the car can take flat out has a radius of about `v² / ( grip × 9.81 )` metres: roughly 380 m at 288 km/h with the defaults.

## Make it feel fast

- Lean the car body with `car.lean`, a few degrees at most. Never lean the camera with it in VR.
- Widen the flat-screen field of view slightly with speed. Never change it in VR.
- Close objects create speed: lane dashes, barriers, lamp posts and tunnels.
- Raise engine and wind sound with speed, and give the slipstream its own sound.

## In VR

- This model suits VR because the view turns smoothly and never whips around.
- Keep the wall response eased. Never snap the car's heading in one frame, including when putting it back on the road. Fade to black for that.
- Start with a comfort vignette, and test at top speed. Speed itself can cause discomfort even without sliding.

## Check

1. Hold full steering at top speed for eight seconds. The car should slow down and tighten its turn, and never spin.
2. Steer and brake at random for several minutes. It should never face backward or leave the walls.
3. Let go of the steering on a gentle bend. It should drift wide slowly.
4. Ask someone who has never played to finish a lap. They should manage it on the first try.
5. Say which devices and headsets were really tested.

## What still needs finishing

- [ ] Tune every number in a headset, on a phone and with a grabbed wheel.
- [ ] Decide on an optional brake-tap drift for tight courses.
- [ ] Add gears and engine sound, or a separate skill for them.
- [ ] Replace this list with lessons from the atos-wbmn game.
