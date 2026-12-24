---
name: take-quest-screenshots
description: Take and check the five Meta Quest store screenshots for an IWSDK game. Poses the player in the emulator from a repeatable shot list and saves 2560 x 1440 PNGs, and can include screenshots the user took on a headset. Use for store or DLC screenshots of a WebXR game, or to resize and check existing ones. Not for video or trailers, covers and icons, or bug-report screenshots.
---

# Take Quest Screenshots

The store asks for **five different screenshots**, 2560 x 1440, 24-bit PNG. This takes them from the IWSDK emulator and fits in any the user takes on a headset.

The script needs Node 20+ and an IWSDK project. It was tested with IWSDK 1.3. Set SKILL to this directory.

## 1. Choose five moments

Each one should sell a different reason to play: the main action, the best place, an enemy or boss, a special power or tool, and something surprising. For a DLC pack, show what's in the pack.

Ask whether the user wants to take any themselves. Mixed reality has to come from a headset, because the emulator shows a made-up room.

Meta's [asset guidelines](https://developers.meta.com/vr/resources/asset-guidelines/) say screenshots must be unedited and show real in-experience content. They recommend the player's view, allow one or two mixed reality or third-person shots, and don't mention emulators. So:

- Show only what a player can reach. Setting a level or phase to get there is fine. Inventing a score, enemy or effect that can't happen isn't.
- Add no titles, logos, badges or marketing text, and don't reuse the covers.
- Keep debug panels and developer text out of the frame.

## 2. Start the emulator at store size

```sh
npx iwsdk dev up --ai-mode agent --screenshot-width 2560 --screenshot-height 1440
```

Wait until `npx iwsdk dev status` shows `browserCommandReady: true`. Don't restart a session that someone else is using.

If the project has iwsdk-agent-kit, go through its guard so agents don't collide: `npm run runtime -- dev up` with the same options, then `npm run runtime -- run --require-server -- node ...` for the capture.

## 3. Write the shot list

```json
{
  "shots": [
    {
      "name": "01-first-wave",
      "at": 0.5,
      "setup": [
        { "set": { "component": "GameState", "field": "phase", "value": "playing" } },
        { "run": 3 }
      ],
      "keys": [
        {
          "t": 0,
          "headset": { "position": [0, 1.6, 0], "lookAt": [0, 1.4, -2] },
          "controller-right": { "position": [0.25, 1.4, -0.4], "lookAt": [0.4, 1.5, -2] }
        }
      ],
      "actions": [ { "t": 0.4, "press": "controller-right" } ]
    }
  ]
}
```

| Key | Does |
| --- | --- |
| `at` | When to take the picture, in seconds of game time after `setup`. The default is 0 |
| `setup` | Gets the game to the moment. `set` changes one component field, `run` plays game time, `wait` waits real time for loading, and `tool` with `args` calls any IWSDK runtime tool |
| `keys` | Where the headset, controllers or hands are at time `t`, in metres from the player's start. -Z is forward |
| `actions` | Things that happen at time `t`: `press` pulls a trigger or pinches briefly. `set` and `tool` work as in `setup` |
| `continue` | `true` carries on from the previous shot. Otherwise the page reloads, so each shot starts fresh |
| `settle` | At the top level: real seconds to wait after each reload. The default is 3 |

Find component and field names with `npx iwsdk ecs find` and `npx iwsdk ecs query`. If `set` matches several entities, add `name`. If the moment can't be reached this way, look for the project's own start or debug hook before editing game code.

**Framing**
- Give each picture one clear subject and move close. The emulator's view is wide, so things look smaller than in the headset.
- Set both controllers. One that isn't in `keys` stays at its default place.
- Catch the action halfway, such as a shot landing, rather than before or after it.

## 4. Take them

Run from the IWSDK project. Get one right first, then drop `--only`:

```sh
node "$SKILL/scripts/capture.mjs" shots.json --out store-media --only 01-first-wave
```

They're saved in `store-media/screenshots/`. Existing files are kept unless you add `--force`. Games that use random numbers look different each time, so take a few and keep the best.

## 5. Add the user's own

Keep their original. Crop and resize a copy to the right shape, and change nothing else:

```sh
ffmpeg -i original.jpg -vf "scale=2560:1440:force_original_aspect_ratio=increase:flags=lanczos,crop=2560:1440" \
  -frames:v 1 -pix_fmt rgb24 store-media/screenshots/03-boss.png
```

If the original is much smaller, ask for a larger one, because enlarging it looks soft. For the best quality, they can cast with Meta Quest Developer Hub in 16:9 and use its camera button.

## 6. Check and hand over

```sh
node "$SKILL/scripts/capture.mjs" check store-media/screenshots
```

This checks the count, size, format and exact duplicates. Then open every picture at full size:

- All five show different things, and the strongest is first.
- Nothing is missing, half-loaded or clipping through the camera. Files from the internet may need a longer `settle`.
- Text is sharp, and there are no debug panels, notifications or private details.
- At least one matches the same view on a real headset. The emulator runs in a desktop browser, so detail and effects can differ.

Return the five PNGs and the shot list, and say which came from the emulator. Stop the emulator if you started it.

For the trailer, use [make-quest-trailer](https://github.com/oscoDOTblog/osco-skills/tree/main/skills/store-release/make-quest-trailer).
