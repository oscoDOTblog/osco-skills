---
name: build-vehicle-sound
description: "Give a car, motorcycle or electric vehicle in a browser or VR game live sound that is computed while driving, without recordings: engine, gears, turbo, tires, wind, rain, wall scrapes, tunnel echo, and rivals that pass with the right pitch change. Use for racing and driving games in Three.js, IWSDK or WebXR, or to replace a looping engine sample. Not for music, voices, menu sounds, aircraft or trains."
---

# Build Vehicle Sound

The engine is calculated from its firing order, pipes and revs, so it follows the throttle at once and never loops. No sound files to license or download. Open the [demo](assets/demo.html) through a local server to try all engines ([preview](assets/preview.jpg)).

- [vehicle-synth.mjs](scripts/vehicle-synth.mjs): the sound itself. Runs in the browser's audio thread and in Node. Must stay free of imports
- [vehicle-sound.mjs](scripts/vehicle-sound.mjs): starts it from the page and places rivals in the world
- [gearbox.mjs](scripts/gearbox.mjs): revs and gears for games whose physics has only a speed
- [render.mjs](scripts/render.mjs): drives without a game, writes WAV files and measures them

Copy the first three, with their `.d.mts` files for TypeScript. Nothing to install. The method follows [RallyBench](https://github.com/matthewthedude/rallybench) by Matthew Abides, MIT. Keep `LICENSE-rallybench.txt` with the scripts.

## 1. Choose the engine

| Name | Character |
| --- | --- |
| `turbo4` | Rally car: rough, with turbo whistle and flutter when you lift |
| `straight6` | Smooth Japanese sports car |
| `flat6` | Hoarse, high-revving, no turbo |
| `muscleV8` | Uneven rumble |
| `rotary` | Raw, buzzing, very even |
| `twin` | Motorcycle |
| `electric` | Motor whine, silent when standing |

To make your own, pass an object instead of a name. The fields are explained above `ENGINES` in the synth. **Uneven `pipes` lengths make a growl, equal ones a clean howl**, and uneven gaps in `fire` make a rumble. Change those two before anything else.

## 2. Connect it

```js
import { createVehicleSound, fromDrive } from './vehicle-sound.mjs';
import { Gearbox } from './gearbox.mjs';

const listener = new THREE.AudioListener(); camera.add( listener );
const sound = await createVehicleSound( listener.context, { engine: 'straight6', out: listener.getInput() } );
const box = new Gearbox( { topSpeed: 80, idle: 800, redline: 8000 } );       // same idle and redline as the engine

// every frame
const drive = box.update( car.speed, input.throttle, dt );
sound.player.set( fromDrive( drive, { speed: car.speed, lean: car.lean, throttle: input.throttle, wall: touching ? 1 : 0 } ) );
```

- Browsers keep sound off until the first press. Call `sound.resume()` from the button that enters VR.
- Use the game's own `AudioContext`. A page needs only one.
- If the physics has its own revs and gears, skip the gearbox.
- After a reset or teleport call `box.place( speed )` and `sound.player.jump( values )`, or the revs glide from the old value.
- Values are smoothed over a few hundredths of a second, so uneven frames don't crackle. If the page stops sending for 0.4 s, for example in a paused game, it goes silent.
- `fromDrive` also takes `sideways`, `wet`, `loose`, `rain`, `tunnel` and `inside`. Leave out what the game doesn't have.

## 3. Rivals

```js
const rival = sound.addRival( { engine: 'muscleV8' } );
rival.set( { rpm, throttle, speed, gear }, rivalPosition, headPosition );     // every frame, world positions
```

The pitch bends by itself as the distance changes. Don't add another Doppler effect. Call `rival.moved()` after a teleport. Give sound only to the closest three or four, and `remove()` the others.

## 4. Measure, then listen

```sh
node scripts/render.mjs out/sound turbo4 my-engine.json
```

Writes a 24-second drive per engine with idle, gear changes, braking, a slide, a wall, a tunnel and rain, plus a rival going past. It fails on overload, clicks, a wrong firing note, too little change with the throttle, engines that aren't equally loud, and a wrong Doppler shift. For a new engine it prints the `level` to use.

In the picture, time runs right and pitch up. The bright lines must follow the green dashes and step down at each gear change.

**Then play the WAV files to a person.** An agent can check that a sound is correct, not that it is good. Ask one question at a time, such as "is the rumble too strong at idle?", and change one field.

## 5. For VR

- Keep the seat sound below about -12 LUFS at full power, as the presets do, so voices and warnings stay audible.
- Feed gear changes (`shifted`) and wall contact to the controllers' vibration as well. The two together feel stronger than louder sound.
- Set `inside: 0` when the camera leaves the car.

## Check

1. Run the renderer for every engine the game uses.
2. In the browser, hold the throttle through all gears, lift at high revs, and let a rival pass on each side.
3. On the headset, watch for crackling at the busiest spot with all rivals on. If it crackles, remove rivals first, then use `hrtf: false`.
4. Report what was heard by a person and what was only measured.

## Limits

- One player vehicle took 3 to 5 % of a server processor core and each rival 1 to 2 %. It has not been measured on a Quest.
- Hosting must send `.mjs` files as JavaScript, or the browser refuses to load the audio file. If the bundler moves it, pass its address as `url`.
- The echo is a general tunnel, not computed from the scene.

For handling use arcade-car-handling, and for tracks and rivals build-race-tracks, if they are available.
