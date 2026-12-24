# Filming clips in the emulator

For IWSDK projects. Needs Node 20+ and ffmpeg, and was tested with IWSDK 1.3. The clips are silent MP4s at 2560 x 1440.

## Start the emulator

```sh
npx iwsdk dev up --ai-mode agent --screenshot-width 2560 --screenshot-height 1440
```

Wait until `npx iwsdk dev status` shows `browserCommandReady: true`. Don't restart a session that someone else is using.

If the project has iwsdk-agent-kit, go through its guard so agents don't collide: `npm run runtime -- dev up` with the same options, then `npm run runtime -- run --require-server -- node ...` for the capture.

## Write the clip list

```json
{
  "fps": 30,
  "shots": [
    {
      "name": "lean-and-shoot",
      "seconds": 4,
      "setup": [
        { "set": { "component": "GameState", "field": "phase", "value": "playing" } },
        { "run": 3 }
      ],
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

| Key | Does |
| --- | --- |
| `seconds` | Clip length, up to 60 |
| `setup` | Gets the game to the moment. `set` changes one component field, `run` plays game time, `wait` waits real time for loading, and `tool` with `args` calls any IWSDK runtime tool |
| `keys` | Where the headset, controllers or hands are at time `t`, in metres from the player's start. -Z is forward. The script moves smoothly between keys |
| `actions` | Things that happen at time `t`: `press` pulls a trigger or pinches briefly. `set` and `tool` work as in `setup` |
| `continue` | `true` carries on from the previous clip. Otherwise the page reloads, so each clip starts fresh |
| `fps`, `settle` | At the top level: match `fps` to the trailer. `settle` is real seconds to wait after each reload, 3 by default |

Find component and field names with `npx iwsdk ecs find` and `npx iwsdk ecs query`. If `set` matches several entities, add `name`. If the moment can't be reached this way, look for the project's own start or debug hook before editing game code.

- Give each clip one clear subject and move close. The emulator's view is wide, so things look smaller than in the headset.
- Move the head slowly, less than about 0.3 m or 20° per second.
- Start a second early and end a second late, so there's room to cut.
- Set both controllers. One that isn't in `keys` stays at its default place while the head moves.

## Film

Run from the IWSDK project:

```sh
node "$SKILL/scripts/capture.mjs" clips.json --out store-media --only lean-and-shoot
```

Clips are drawn one frame at a time, so a slow computer still gives smooth video, only later. Without a graphics card, a frame took about 0.7 seconds, or 20 seconds for each second at 30 fps. Try a short `seconds` first. Existing files are kept unless you add `--force`.

Open `store-media/clips/<name>-review.jpg`, which shows six moments, then watch the clip:

- Actions landed. Check the score or state with `ecs query` if you can't tell.
- Nothing is missing, half-loaded or clipping through the camera, and no debug panel shows.
- Effects move at normal speed. Anything timed by the real clock instead of the game's own `delta`, such as videos and some shaders, runs wrong here. Ask the user to record those.
- Games that use random numbers differ each time. Film a few and keep the best.

Stop the emulator when you're done, if you started it.
