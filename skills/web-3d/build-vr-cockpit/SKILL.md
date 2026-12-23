---
name: build-vr-cockpit
description: "Draft: build a seated VR cockpit with a steering wheel, levers, shifter and switches the player grabs by hand, for cars, boats, aircraft or machines in WebXR, Three.js or IWSDK. Use for grabbable wheels, hand-over-hand steering, seat recentering, controller vibration, or motion comfort while driving. Not for walking or teleporting, and not for ordinary grabbable props."
---

# Build a VR Cockpit

> **Draft.** The wheel helper is tested with simulated hands only. The distances, timings and comfort numbers are starting points that nobody has tried in a headset with this skill yet. See [What still needs finishing](#what-still-needs-finishing).

The approach is informed by [Touge Sakura](https://github.com/ketan-ux/Initial-D) by ketan-ux (marked MIT in its package.json), with new wheel code.

## 1. Seat the player

1. Place the player's head at the driver's eye point when the session starts, once a head pose has arrived. Use heading only. Never tilt the player's horizon to match the vehicle's pitch or roll.
2. Give recentering its own button, and repeat it when the headset reports a new origin (the reference space `reset` event).
3. Keep the wheel and levers within easy seated reach, roughly 35 to 60 cm from the chest. Let the player slide the seat.

## 2. Make the controls grabbable

- **Wheel.** Use [grab-wheel.mjs](scripts/grab-wheel.mjs). It takes hand positions in the wheel's own space and returns steering from -1 to 1. It adds up movement frame by frame, so one hand, two hands and hand-over-hand all work.
- **Measure hands against a fixed parent** of the wheel, not the part that visibly spins. Otherwise the wheel's own rotation feeds back into the reading.
- **Let go gently.** A released wheel should ease back toward the direction of travel. Pass that as `selfAlign`.
- **Grab on press, not on touch,** and keep hold until the grip button is released, even if the hand drifts off the rim. Allow about 10 cm of slack.
- **Levers and shifters.** Store where the hand was when it grabbed, then map its movement along one axis. A sequential shifter should fire once per throw and only re-arm near the middle.
- **Show what can be grabbed.** Glow the part when a free hand is in range, and give a short vibration when it is caught.
- **IWSDK.** Use its input and grab systems for controller state, but don't let a general grab component carry the wheel away. The wheel stays in place and only its angle changes. Check the current IWSDK docs for the right component.

## 3. Always offer an easier way

Holding your arms up gets tiring. Let a thumbstick steer whenever neither hand is on the wheel, and let a button stand in for each lever. Put throttle and brake on the analog triggers.

## 4. Keep it comfortable

- Keep the cabin solid and still around the player. It is their main anchor.
- During fast turns or slides, darken only the view outside the windows. Draw the vignette farther away than the cabin and test it against depth, so the dashboard stays visible. Fade in fast (about 0.15 s) and out slowly (about 0.6 s).
- Start with the vignette on, and offer strength and off settings.
- Skip camera shake, forced head turns and roll in VR. Show impacts with vibration and sound.

## 5. Use vibration sparingly

| Event | Strength | Length |
| --- | --- | --- |
| Catching a control | 0.3 | 25 ms |
| Gear change | 0.3 to 0.5 | 25 to 40 ms |
| Road texture | 0.05 to 0.15, rising with speed | Short repeating pulses |
| Sliding | 0.35 to 0.9, rising with the slide | Repeating while it lasts |
| Hitting something | 0.5 to 1 | 140 ms |

Send road and slide vibration only to hands on the wheel, and include an off switch.

## 6. Check

1. In an emulator: catch the rim with each hand, turn past full lock and back, and swap hands mid-turn. The wheel must never jump.
2. Confirm the vehicle can be driven from start to finish without touching the wheel.
3. In a headset, drive for ten minutes. Note arm fatigue, missed grabs and any discomfort, and say what wasn't tested.

## What still needs finishing

- [ ] Tune grab distances, wheel range and return speed in a Quest headset.
- [ ] Test the vignette with several people, including someone who gets motion sick.
- [ ] Add a working IWSDK example once the atos-wbmn cockpit is built.
- [ ] Decide how bare-hand tracking should replace the grip button and triggers.
