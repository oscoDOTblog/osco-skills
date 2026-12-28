---
name: playtest-web-game
description: "Let a robot play a browser 3D or WebXR game and look at it: pictures of every place, flags for black screens, flickering surfaces, holes in the ground, stuck players, broken numbers, crashes and memory leaks, plus before and after pictures of a change. Use after changing a Three.js or IWSDK game, before a release, or to find what makes a picture slow. Not for store screenshots, unit tests, or judging whether a game is fun."
---

# Playtest Web Game

A robot opens the game in Chrome, plays it with real key presses, and takes pictures. It holds the game's clock and moves it by hand, so a slow computer plays the same game as a fast one. See the [preview](assets/preview.jpg).

- [playtest.mjs](scripts/playtest.mjs): the robot
- [test-hooks.mjs](assets/test-hooks.mjs): what the game tells it. Copy this into the project
- [example-game.html](assets/example-game.html): a small game with the hooks connected, and faults to switch on

Needs Node 20, Chrome and `npm i -D playwright-core`. The method follows the tools of [RallyBench](https://github.com/matthewthedude/rallybench) by Matthew Abides, MIT. Keep `LICENSE-rallybench.txt` with the script. Set `SKILL` to this directory.

## 1. Connect the game

```js
if ( new URLSearchParams( location.search ).has( 'test' ) ) ( await import( './test-hooks.mjs' ) ).installTestHooks( {
	renderer, scene, camera,                               // IWSDK: world.renderer, world.scene, world.camera
	state: () => ( { x: car.x, y: car.y, z: car.z, heading: car.heading, speed: car.speed, progress: car.s, finished: race.done } ),
	places: { start: 0, bridge: 420 }, go: ( s ) => putCar( s ),
	want: () => ( { steer, throttle, brake } ),            // what a good player would do now
	restart: () => race.restart(),
	parts: { plants, road, sky }
} );
```

Everything is optional, and players never load it. More hooks allow more checks:

| Without | The robot can't |
| --- | --- |
| any hooks | do more than press random keys, change the window and look for errors |
| `renderer`, `scene`, `camera` | take other views, count draw calls, find flickering surfaces and holes |
| `places` and `go` | tour the game |
| `want` | play to the finish. With build-race-tracks use its rival driver here |

`heading` 0 looks along -Z and grows clockwise. `x`, `y`, `z` are the player's feet.

## 2. Look at every place

```sh
node "$SKILL/scripts/playtest.mjs" tour "http://localhost:5173/?test" shots/now
```

Open `sheet.jpg` first. Places with a suspicion are red, with the reason:

- **black, one single color, specks:** a missing texture, a broken shader, or numbers that overflow
- **surfaces fighting:** two surfaces lie in the same place. Move one by a centimeter or two
- **sky below the horizon:** a hole in the ground or the end of the world. Fine on a bridge or cliff
- **draw calls, triangles:** over the limit for one picture. Both eyes of a headset draw it, so halve the headset budget: `calls=100 triangles=375000`
- **same picture as another place:** `go()` probably did nothing

**Look at all pictures, not only the red ones.** The robot doesn't notice a tree in the road or an ugly color.

Choose places where something changes: each new area, the busiest spot, tunnels, the far end. For a world without named places, take one every 50 meters.

## 3. Let it play

```sh
node "$SKILL/scripts/playtest.mjs" drive "http://localhost:5173/?test" shots/drive keys=wasd
node "$SKILL/scripts/playtest.mjs" chaos "http://localhost:5173/?test" shots/chaos
```

`drive` plays until `finished` and reports where it got stuck, jumped, or produced broken numbers. `chaos` presses random keys, changes the window, leaves for thirty seconds, hides the tab, takes the graphics away and restarts six times. The same `seed` presses the same keys, so a crash can be repeated.

For walking or shooting games, `want` can return `press: [ 'Space' ]`, and `keys=` maps the four directions to any keys. `input=pad` steers with a pretend gamepad instead.

## 4. Check a change

```sh
node "$SKILL/scripts/playtest.mjs" tour "$URL" shots/before      # before the change
node "$SKILL/scripts/playtest.mjs" tour "$URL" shots/after       # after it
node "$SKILL/scripts/playtest.mjs" compare shots/before shots/after shots/diff
```

It lists the pictures that changed, largest first, with a picture of the difference. Anything on the list that the change wasn't meant to touch is a finding. If the list is long without a change, something in the game is random: use a fixed seed when `?test` is set.

## 5. Find what costs time

```sh
node "$SKILL/scripts/playtest.mjs" cost "http://localhost:5173/?test" place=bridge
```

It leaves out one of `parts` at a time and measures. Without a graphics card only the counts mean anything. **On a headset the times are real:** connect it by USB with developer mode on, then

```sh
adb reverse tcp:5173 tcp:5173
adb forward tcp:9222 localabstract:chrome_devtools_remote
node "$SKILL/scripts/playtest.mjs" cost "http://localhost:5173/?test" on=http://localhost:9222
```

All commands take `on=`. The game runs in the headset's browser window then, not in VR.

## Report

Say what was run, what was red, and what each red picture turned out to be. Add the contact sheet. Name what a robot can't judge: comfort, fun, sound and how it feels in the hands.

## Limits

- Tested with the example game, where it found all ten built-in faults, and with a second Chrome through `on=`. The headset route has not been tried.
- It plays the normal page, not an immersive session. For poses with controllers in the IWSDK emulator use take-quest-screenshots, if it is available.
- Views, flicker and holes need a WebGL renderer that is called as `renderer.render( scene, camera )`. With postprocessing, pictures and flags for black, specks and calls still work.
- Workers and audio keep their own time.
