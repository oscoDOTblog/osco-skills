---
name: capture-quest-media
description: Take Meta Quest store screenshots and trailer clips from an IWSDK game in the emulator, without a headset. Poses the player, plays scripted actions and saves 2560 x 1440 screenshots or smooth video clips from a shot list. Use for store screenshots, gameplay footage, B-roll or repeatable captures of a WebXR game built with IWSDK. Not for mixed reality shots, editing footage into a trailer, covers and icons, or performance checks.
---

# Capture Quest Media

Write a shot list once, then retake every screenshot and clip whenever the game changes.

- **Screenshots:** the store asks for five different ones, 2560 x 1440, 24-bit PNG.
- **Clips:** silent MP4s for [cut-quest-trailer](https://github.com/oscoDOTblog/osco-skills/tree/main/skills/store-release/cut-quest-trailer), which combines them with footage the user records.

The script needs Node 20+, an IWSDK project, and ffmpeg for clips. It was tested with IWSDK 1.3. Set SKILL to this directory.

## 1. Decide what to capture here

Go through the moments worth showing and split them:

| Capture here | Leave for the user to record on a headset |
| --- | --- |
| Places, views, bosses, menus, effects | Mixed reality, because the emulator shows a made-up room |
| Simple aiming, shooting, grabbing and movement | Skilled, fast or funny play, and natural hand motion |
| Shots that must match exactly between takes | Multiplayer, voices and anything that needs game sound |

Ask the user which moments they want to record. Put those in the trailer plan, not in this shot list.

Meta's [asset guidelines](https://developers.meta.com/vr/resources/asset-guidelines/) say screenshots must be unedited and show real in-experience content. They recommend the player's view, allow one or two mixed reality or third-person shots, and don't mention emulators. So:

- Show only what a player can reach. Setting a level or phase to get there is fine. Inventing a score, enemy or effect that can't happen isn't.
- Keep debug panels and developer text out of the frame.
- Add no titles, logos or badges, and don't use the covers as screenshots.

## 2. Start the emulator at store size

```sh
npx iwsdk dev up --ai-mode agent --screenshot-width 2560 --screenshot-height 1440
```

Wait until `npx iwsdk dev status` shows `browserCommandReady: true`. Don't restart a session that someone else is using.

If the project has iwsdk-agent-kit, go through its guard so agents don't collide: `npm run runtime -- dev up` with the same options, then `npm run runtime -- run --require-server -- node ...` for the capture.

## 3. Write the shot list

```json
{
  "fps": 30,
  "shots": [
    {
      "name": "01-first-wave",
      "at": 0.5,
      "setup": [
        { "set": { "component": "GameState", "field": "phase", "value": "playing" } },
        { "run": 3 }
      ],
      "keys": [
        { "t": 0, "headset": { "position": [0, 1.6, 0], "lookAt": [0, 1.4, -2] } }
      ]
    },
    {
      "name": "lean-and-shoot",
      "seconds": 4,
      "keys": [
        { "t": 0, "headset": { "position": [0, 1.6, 0], "lookAt": [0, 1.4, -2] },
          "controller-right": { "position": [0.25, 1.4, -0.4], "lookAt": [0.8, 1.6, -2] } },
        { "t": 3, "headset": { "position": [0.25, 1.6, -0.15], "lookAt": [0.2, 1.4, -2] },
          "controller-right": { "position": [0.3, 1.4, -0.5], "lookAt": [0.3, 1.45, -2] } }
      ],
      "actions": [ { "t": 1.2, "press": "controller-right" } ]
    }
  ]
}
```

`seconds` makes a clip. Without it the shot is a screenshot, taken `at` that many seconds in.

| Key | Does |
| --- | --- |
| `setup` | Gets the game to the moment. `set` changes one component field, `run` plays game time, `wait` waits real time for loading, and `tool` with `args` calls any IWSDK runtime tool |
| `keys` | Where the headset, controllers or hands are at time `t`, in metres from the player's start. -Z is forward. The script moves smoothly between keys |
| `actions` | Things that happen at time `t`: `press` pulls a trigger or pinches briefly. `set` and `tool` work as in `setup` |
| `continue` | `true` carries on from the previous shot. Otherwise the page reloads, so each shot starts fresh |
| `settle` | At the top level: real seconds to wait after each reload. The default is 3 |

Find component and field names with `npx iwsdk ecs find` and `npx iwsdk ecs query`. If `set` matches several entities, add `name`. If the moment can't be reached this way, look for the project's own start or debug hook before editing game code.

**Framing**
- Give every shot one clear subject. Fill the frame, because the emulator's view is wide and things look smaller than in the headset.
- Move the head slowly, less than about 0.3 m or 20° per second.
- Start clips a second early and end them a second late, so there's room to cut.
- Set both controllers. One that isn't in `keys` stays at its default place in space while the head moves.

## 4. Capture

Run from the IWSDK project:

```sh
node "$SKILL/scripts/capture.mjs" shots.json --out store-media --only 01-first-wave
```

Get one screenshot right first, then drop `--only`. Existing files are kept unless you add `--force`.

Clips are drawn one frame at a time, so a slow computer still gives smooth video, only later. Without a graphics card, a 2560 x 1440 frame took about 0.7 seconds, or 20 seconds for each second at 30 fps. Test a clip with a short `seconds` first.

## 5. Look at everything

Open each PNG at full size and each `clips/<name>-review.jpg`, which shows six moments from the clip. Then watch the clips.

- The five screenshots show five different things: places, enemies or actions.
- Nothing is missing, half-loaded or clipping through the camera. Controller models and other files from the internet may need a longer `settle`.
- Text is sharp and readable, and no debug panel shows.
- Actions landed. Check the score or state with `ecs query` if you can't tell.
- Effects move at normal speed. Anything timed by the real clock instead of the game's own `delta`, such as videos and some shaders, runs wrong in stepped clips. Leave those for a headset recording.
- Compare one shot with the same view on a real headset before submitting. The emulator runs in a desktop browser, so detail or effects can differ.

Games that use random numbers give a different result each time. Take a few and keep the best, or use the game's seed if it has one.

## 6. Hand over

Return the screenshots, the clips and the shot list. List the moments that still need a headset, with what to do in each. Stop the emulator if you started it.
