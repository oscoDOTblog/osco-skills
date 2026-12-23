---
name: add-tilt-controls
description: "Add phone or tablet tilt steering to a browser game, using motion sensors with an on-screen fallback. Use for tilt, gyro or accelerometer controls in racing, flying, skating or marble games, for the iPhone motion permission prompt, or when tilt steering is jittery, reversed, off-center or dead on some phones. Not for headset controls or for looking around with the phone."
---

# Add Tilt Controls

Let players steer by turning the phone like a steering wheel. [tilt-steering.mjs](scripts/tilt-steering.mjs) does the sensor work and returns one number from -1 (left) to 1 (right). It has no dependencies, so copy it into the project.

The approach is informed by [Touge Sakura](https://github.com/ketan-ux/Initial-D) by ketan-ux (marked MIT in its package.json), with a new implementation.

## 1. Fit it into the game's input

1. Find where the game reads steering. Feed tilt into the same value as keys, sticks and touch, so the vehicle never knows which device is in use.
2. Tilt and touch are less precise than a stick. At speed, limit full tilt to the sharpest turn the vehicle can hold, and give tilt players more steering help. Don't change the vehicle itself per device.
3. Draw the phone view from behind the vehicle. Put brake and drift under the left thumb and throttle under the right, at least 90px wide, and clear of the notch and home bar with `env(safe-area-inset-*)`. Consider automatic throttle for a casual game.

## 2. Start it from a tap

```js
import { TiltSteering } from './tilt-steering.mjs';

const tilt = new TiltSteering( { onFallback: ( reason ) => showDragSteering( reason ) } );
playButton.addEventListener( 'click', () => tilt.start() );

// every frame, dt in seconds
input.steer = tilt.update( dt );
```

- iPhones and iPads only show the permission prompt when `start()` runs directly inside a tap handler, on an HTTPS page. Don't await anything before calling it.
- **Always connect `onFallback`.** It runs when the player says no, the browser has no sensor, or no reading arrives. Show working on-screen steering there. A message alone leaves the player unable to steer.
- After a "no", iOS may not ask again until the page is reloaded or the site's data is cleared. Say so in settings beside the tilt option.
- An embedded page needs `allow="accelerometer; gyroscope"` on its iframe.

## 3. Handle the screen turning

Tilting far enough makes the phone switch between landscape and portrait mid-corner.

- Keep full steering at about 30° or less.
- On Android, go full screen and then call `screen.orientation.lock( 'landscape' )`, and ignore a refusal. iPhone browsers don't support this lock, so the small steering range is the protection there.
- If the phone is held in portrait, show a "turn your phone" message instead of a squeezed view.

## 4. Tune on a real phone

| Setting | Default | Change it when |
| --- | --- | --- |
| `fullLock` | 30° | Turning feels slow: 22 to 26. Twitchy: raise it, but watch for the screen flipping |
| `deadZone` | 2° | The vehicle drifts while held straight: 3 |
| `curve` | 1.3 | Hard to make small corrections: 1.5 |
| `smoothing` | 0.06 s | Jitter: 0.09. Laggy: 0.04 |

Offer a sensitivity slider, a "set center" button that calls `tilt.recenter()`, and a switch to on-screen steering. Call `recenter()` at the start line too. Call `tilt.stop()` when leaving the game.

## 5. Check

1. Turn the phone clockwise in both landscape directions. It should steer right each time.
2. Steer while sitting up and while leaning back. The same turn should give the same steering.
3. Refuse the permission prompt. The game must still be playable.
4. Lay the phone flat mid-game. Steering should hold, not jump.
5. Test at least one iPhone in Safari and one Android phone in Chrome. Desktop emulation can't show jitter, delay or the permission prompt, so report which real phones were tested.
