---
name: google-flow-clips
description: Makes the images and video clips for a vertical short with Google's models, either by hand in Google Flow on the user's subscription credits or through the paid Gemini API, with spending limits and a log of every attempt. Use when the user wants Flow, Veo, Omni or Nano Banana shots, paste-ready Flow prompts, a generated host or keyframes, or asks what a set of generated shots will cost. For shorts drawn in code with no credits, use skate-history-shorts.
---

# Google Flow clips

Turns a shot list into generated images and clips, two ways:

| | By hand in Flow | Gemini API |
|---|---|---|
| Pays with | The credits in the user's Google AI plan | Money, on an API key with billing |
| Who does it | The user pastes prompts and downloads | `clips.py make` |
| Good for | Using credits they already have | Many shots, or no clicking |

**The two never share a balance.** Flow has no official API, and its credits cannot pay for API calls. Unofficial tools that drive a
signed-in Flow account may break Google's terms and put the account at risk, so do not use them or work around Flow's checks.

Ask which way the user wants before anything else. One short can mix them.

`SKILL` means this skill's folder. Everything needs only Python 3.9+. `DIR` is the folder for one short. With `skate-history-shorts`, run
commands from the series folder and use the episode's folder, such as `episodes/002-the-900`.

## 1. Plan

```bash
python3 SKILL/scripts/clips.py start DIR    # writes flow.json, filled from episode.json if there is one
python3 SKILL/scripts/clips.py plan DIR     # the price of every item, both ways
```

Edit `flow.json` with the user:
- **`limits`**: `credits` and `usd` for this short, and `attempts` for each item. They start empty, and the API cannot spend until `usd` is set.
- **`make`** for each shot: `video`, `image` or `skip`. Leave numbers, maps, diagrams and exact board tricks on `skip`, because
  generated ones come out wrong. Three or four generated shots are usually enough.
- **`prompt`**: one clear action, a camera and a place. `look` is added to every prompt, so style words go there once.
- **`seconds`**: leave it `null` to follow the recorded voice.

Read `references/prompting.md` before writing prompts. Prices change: when `plan` says they are old, check the two pages linked there.

## 2. Reference images first

Each entry in `references` is a picture that keeps something the same between shots: the host, a place, a prop. List its id in a shot's
`references`, or as `first_frame` to start the clip from that exact picture.

Use original art only. Never upload a photo of a real person, a logo or someone else's character.

Art that the user already has costs nothing. File it with `--credits 0`:

```bash
python3 SKILL/scripts/clips.py add DIR host reference/host.png --credits 0
python3 SKILL/scripts/clips.py approve DIR host 1     # once the user agrees
```

## 3a. By hand in Flow

```bash
python3 SKILL/scripts/clips.py prompts DIR                          # writes flow-prompts.md
python3 SKILL/scripts/clips.py add DIR 3 ~/Downloads/clip.mp4 --credits 18
python3 SKILL/scripts/clips.py miss DIR 3 --credits 18 --note "board floats"
```

The user opens Flow, attaches the listed files, pastes the prompt and downloads the result. Log what Flow really charged, including
attempts nobody kept. Run `prompts` again after approving a reference, so that the file names are filled in.

## 3b. Through the API

The user creates a key at https://aistudio.google.com/apikey and sets `GEMINI_API_KEY` in their own terminal. Never ask for it in chat or
write it to a file.

```bash
python3 SKILL/scripts/clips.py make DIR 3            # shows the request and the price. Sends nothing
python3 SKILL/scripts/clips.py make DIR 3 --spend    # sends it
```

**Show the user the price and wait for a yes before every `--spend`**, unless they already approved a list of shots with its total. Make one
shot and look at it together before the rest. For a cheap test, set `video.resolution` to `360p`.

It stops at the limits, never retries by itself and logs the price before sending. If a clip was made but not downloaded, `fetch DIR`
gets it without paying again. The log holds list prices, so the real bill is the one in Google AI Studio.

## 4. Choose and hand over

Results go to `DIR/flow/` as `shot03_v1.mp4`, each with its prompt beside it. Look at the first, middle and last moment of each clip for extra
fingers, drifting faces, boards that float and invented lettering. After two bad attempts, draw the shot or change what it shows.

With `skate-history-shorts`, file the chosen one, and the normal render uses it:

```bash
python3 SKATE/scripts/skate.py file 002 3 DIR/flow/shot03_v1.mp4 --prompt-file DIR/flow/shot03_v1.txt
python3 SKATE/scripts/skate.py approve 002 3 1
```

The clip's own sound is left out there, and captions, voice and effects are added as usual. Add a row to `provider-usage.csv` for each clip you use.
Anywhere else, give the files to the editor.

Every picture and clip from these models carries Google's invisible SynthID mark. If a shot could pass for real footage, the user has to disclose
it when they upload.
