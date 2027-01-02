# Running well on Quest 2

Quest 2 is the slowest headset our games aim for. A game that holds its frame rate there has plenty of room on Quest 3, whose graphics chip is [about 2.5 times as fast](https://developers.meta.com/vr/resources/device-optimization-comparison/).

## The window closes in December 2027

| When | What ends |
| --- | --- |
| March 2027 | The last system version (v2.13) has reached every Quest 2 |
| **December 2027** | **The last new apps for Quest 2 can be submitted.** Security patches stop too |
| After that | Apps that are already there keep working and can still be updated. New ones are for Quest 3, 3S and later |

Source: [Meta's support page](https://developers.meta.com/vr/resources/quest-2-quest-pro-legacy-support/), read on January 1, 2027. It doesn't say whether a game that launched only on Quest 3 can add Quest 2 afterwards, so include it in the first submission.

## What is different

| | Quest 2 | What to do |
| --- | --- | --- |
| Frame rate | Web games run at **90** unless they ask for less | Ask for 72, see below |
| Draw calls | Meta's range for a busy scene is 80 to 200. On Quest 3 it is 200 to 300 | Stay under 200, both eyes counted |
| Triangles | 750,000 to 1 million. On Quest 3 it is 1.3 to 1.8 million | Stay under 750,000, both eyes counted |
| Memory | 6 GB instead of 8 | Smaller textures, compressed as KTX2 |
| Sharpness | 20 pixels per degree instead of 25 | Check small text on it |
| Room view | Gray and blurry, no depth sensor | The game can't need colors or depth from the room. A mixed reality game that does is for Quest 3 only |

The ranges are from Meta's pages for [Unreal](https://developers.meta.com/vr/documentation/unreal/unreal-debug-android/) and [Unity](https://developers.meta.com/horizon/documentation/unity/unity-perf/). Treat them as upper limits, because a browser game has more overhead.

## Ask for 72

[Meta's browser](https://developers.meta.com/horizon/documentation/web/webxr-frames/) starts a VR session at 90 frames per second on Quest 2. That leaves 11.1 ms per frame instead of 13.9, on the slowest headset. Neither three.js nor IWSDK 1.3 changes it for you.

```ts
const xr = world.renderer.xr; // In plain three.js: renderer.xr
xr.addEventListener('sessionstart', () => {
  const session = xr.getSession();
  if (session?.supportedFrameRates?.includes(72)) void session.updateTargetFrameRate?.(72);
});
```

To check it, read `session.frameRate` a second later. IWSDK's emulator claims 72 for Quest 2 from the start, so there only its Quest 3 shows whether the request works: 90 before, 72 after.

## Start with less on Quest 2

Start one quality level lower, and let [frame-governor.mjs](../scripts/frame-governor.mjs) correct it from the measured frame rate.

```js
const start = /Quest 2\b/.test(navigator.userAgent) ? 1 : 0; // 0 = best looking
```

Use the browser's name only for this first guess. Meta advises against it for finding out what a headset can do.

Turn down in this order, and measure after each step:

1. Live shadows, then see-through effects such as smoke and glow
2. Draw calls: join things that never move, and share materials
3. Work the game does every frame, such as physics, pointer tests and animation far away
4. Texture sizes, then how much scenery is visible

Never change anything that affects the rules, reach or difficulty. Players on both headsets play the same game.

## What proves it

- **The emulator** can count draw calls and triangles. It can also pretend to be a Quest 2 (`"dev": { "emulator": { "device": "metaQuest2" } }` in `iwsdk.config.json`), which changes the controllers and the browser's name, not the speed.
- **Only a real Quest 2** shows its frame rate. A good result on Quest 3 doesn't count, because the processor and the graphics chip are both slower.
- **No Quest 2 at hand?** Say that it is untested, and don't list it in the store before somebody has played it on one.

These limits are untested in our own games. Nobody has measured one of them on a Quest 2 yet.
