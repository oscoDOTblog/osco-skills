---
name: cut-quest-trailer
description: Plan and edit a Meta Quest store trailer from headset recordings, emulator clips and still images. Makes a list of moments for the user to record, shows a rough cut with labelled cards for missing shots, then exports an MP4 that fits Meta's format. Use when making, recutting or checking a Quest game trailer, or adding the user's own recordings to one. Not for capturing footage from the emulator, store screenshots or cover images.
---

# Cut Quest Trailer

The user can record any moment themselves. Everything else can come from the emulator or stills, and one plan holds it all together.

The script needs Python 3.9+, ffmpeg with ffprobe, and Pillow 10.4+ for draft cards. Set SKILL to this directory.

## 1. Agree on the shots

Ask what the player should feel and which moments the user wants to record. Ask for music they have the rights to. Then write a plan of 30 to 60 seconds:

1. **Open on action.** Put the best moment in the first three seconds. Logos can wait.
2. **Show the core loop.** One clear action per shot, 2 to 4 seconds each.
3. **Build.** New places, enemies, tools or powers, each bigger than the last.
4. **End on the logo** for about 3 seconds.

Meta's [rules for trailers](https://developers.meta.com/vr/resources/asset-guidelines/): 30 seconds to 2 minutes, graphics and play that match the real game, logos only at the start and end, and no other platforms' logos or headsets. For a DLC pack, show what's in the pack.

## 2. Write the plan

Save `trailer.json` next to the footage. Paths are relative to it.

```json
{
  "music": { "file": "music.mp3", "volume": 0.5 },
  "clips": [
    { "name": "first shot", "file": "store-media/clips/lean-and-shoot.mp4", "start": 0.8, "seconds": 3 },
    {
      "name": "boss grab",
      "file": "recordings/boss-grab.mp4",
      "seconds": 4,
      "record": "Pull the core free with your left hand and hold it up. Turn your head slowly."
    },
    { "name": "end card", "file": "store/trailer-cover.png", "seconds": 3 }
  ]
}
```

| Key | Does |
| --- | --- |
| `start`, `seconds` | Which part of the footage to use |
| `record` | Marks a shot the user records, with what to do in it |
| `focus` | The point to keep when cropping square or tall footage, `[x, y]` from 0 to 1. The default is the middle |
| `volume` | Loudness of a clip's own sound. Use 0 to mute it |
| `size`, `fps` | At the top level: `[2560, 1440]` at 30 by default. `[1920, 1080]` also works. Use 60 only if most footage is 60 |
| `fadeIn`, `fadeOut` | At the top level, in seconds |

The end card can be the cover or trailer cover from [make-quest-dlc-art](https://github.com/oscoDOTblog/osco-skills/tree/main/skills/store-release/make-quest-dlc-art). For emulator clips, use [capture-quest-media](https://github.com/oscoDOTblog/osco-skills/tree/main/skills/store-release/capture-quest-media).

## 3. Show a rough cut before the user records

```sh
python3 "$SKILL/scripts/trailer.py" build trailer.json --out draft.mp4 --draft
```

Missing shots become cards with the name, length and instructions. Send the draft so the user can feel the pace before putting on the headset. Change the plan now, while it's cheap.

Then give them the recording list, with the settings and tips from [recording.md](references/recording.md):

```sh
python3 "$SKILL/scripts/trailer.py" plan trailer.json
```

## 4. Add the recordings

Save each one under the `file` name in the plan and keep the originals. Never edit or overwrite them.

Look through each recording to choose `start`. Pull still frames with ffmpeg if you can't play video:

```sh
ffmpeg -i recordings/boss-grab.mp4 -vf "fps=1,scale=480:-2,tile=5x4" -frames:v 1 look.jpg
```

Use the user's take even when an emulator clip is smoother. They chose that moment for a reason. If a take has a problem, such as a visible notification, say so and let them decide.

## 5. Export and check

```sh
python3 "$SKILL/scripts/trailer.py" build trailer.json --out trailer.mp4
```

This refuses to run while shots are missing, evens out the loudness and checks the format, size and length. For a trailer edited elsewhere, run `trailer.py check trailer.mp4`.

A passing check doesn't mean it's good. Look at `trailer-review.jpg`, with one frame per clip, then watch the whole thing or ask the user to:

- The first three seconds make sense with the sound off.
- Every cut lands on a new action, and nothing repeats.
- The crop doesn't cut off hands or the subject. Fix it with `focus`.
- Emulator and headset shots don't clash in brightness or sharpness. Replace anything the script reports as enlarged a lot.
- No notifications, room, faces or names show by accident.

You can't judge music timing without hearing it, so ask the user to listen.

## 6. Hand over

Return the MP4, the plan and any notes the script printed. Say which shots came from the emulator and that the music rights are the user's to confirm. Leave uploading to the user unless they ask.

The form also needs a trailer cover image, 2560 x 1440. `make-quest-dlc-art` makes it.
