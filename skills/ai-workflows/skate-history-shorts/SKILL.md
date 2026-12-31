---
name: skate-history-shorts
description: Takes a skateboarding history topic to a sourced, fact-checked script, a numbered shot list, paste-ready Google Flow prompts and captions for a 45-55 second vertical short. Use whenever the user wants a skate history short, episode, script, shot list, Flow or Veo prompts, reference sheets, captions, or episode tracking, including "do the next episode", "make one about the 900", or the same pipeline for surf, snowboard, BMX or arcade history.
---

# Skate history shorts

Turns one topic into everything needed to generate and edit a short. The user generates the
clips by hand in Google Flow; this skill does the research, writing, prompts, filing and captions.

`episode.json` is the single source of truth. Every other file is generated from it, so fix
mistakes there and rebuild rather than editing generated files.

## Setup (once per series)

Paths below are relative to the user's series folder. `SKILL` means this skill's folder. The script needs Python 3.9+;
`ffprobe` is optional.

```bash
python3 SKILL/scripts/skate.py init my-series
```

This writes `series.json`: art style, palette, recurring host, narrator voice, pacing. The defaults
are placeholders. Show them to the user and settle the host and style before the first episode,
because changing either later breaks visual continuity across the series. Then run
`skate.py bible` to get `bible.md`, which they can paste into a Claude Project, ChatGPT Project or Gem.

## Make an episode

Work through the stages in order. Stop for the user at the two marked points, because generating
clips costs them credits and time that a wrong fact or a weak script would waste.

### 1. Pick the topic and format
If the user has no topic, offer choices from `references/topics.md` (10 researched topics with view
evidence, starting facts and known disputes). Choose a format from `references/story-formats.md`.
Run `skate.py status` first: a different format from the last episode keeps the channel clear
of YouTube's rule against repeated storyline templates.

```bash
python3 SKILL/scripts/skate.py new dry-pools --format myth-check --title "Did a drought invent pool skating?"
```

### 2. Research
Search the web. Fill `claims` in the episode file with only what the script will say. The facts in
`topics.md` are leads to confirm, not finished research. Give each claim a status:

| Status | Means | In the narration |
|---|---|---|
| `verified` | Two or more independent sources agree | State it plainly |
| `attributed` | One strong source | Name who says so |
| `disputed` | Good sources conflict | Say that accounts differ, or use wording true under all of them |
| `cut` | Could not be supported | Leave it out |

Independent means they did not copy each other. A press release and five articles rewriting it are
one source. Skate history is full of oral tradition, so dates, "firsts" and distances often conflict.
A conflict is usually good material rather than a problem.

If another model is available, have the user paste it the claims and ask it to find what is wrong.

### 3. Script and shot list
Write 6-8 shots into `shots`. Read `references/story-formats.md` for structure. Each shot needs one
narration line, one clear action, a camera, a setting, up to three ingredients and the ids of the
claims it relies on. The first sentence has to land in about two seconds.

Read the narration aloud in your head: contractions, short sentences, and no line that would fit
any other video. Each episode needs one thing viewers will not get from the top search result.

```bash
python3 SKILL/scripts/skate.py check 001
```

Fix every error. Weigh each warning, and tell the user about any you leave in place.

**Stop here:** show the narration, the runtime and the claims with their sources. Continue when the
user approves.

### 4. Build the working files

```bash
python3 SKILL/scripts/skate.py build 001
```

| File | Use |
|---|---|
| `flow-prompts.md` | Reference image prompts, then one prompt per shot, in paste order |
| `narration.txt` | Voiceover script |
| `captions.srt` | Captions, on estimated timing until there is a voiceover |
| `edit-sheet.csv` | Order, cut length and clip file for each shot |
| `sources.md` | Sources, for the video description |

### 5. Generate in Flow (the user does this)
**Stop here:** hand over `flow-prompts.md`. `references/flow-guide.md` covers ingredients, extending clips
and what to do when a shot drifts. As the user downloads clips, file them:

```bash
python3 SKILL/scripts/skate.py file 001 3 ~/Downloads/flow_clip.mp4
```

That copies the clip in as the next numbered take and saves the prompt that made it alongside.
If the user shares frames, compare face, clothes and props with the reference sheet, and suggest
changes to the prompt in `episode.json`.

### 6. Voiceover and captions
When the voiceover exists, rebuild with it so that captions and cut lengths match the real length:

```bash
python3 SKILL/scripts/skate.py build 001 --audio episodes/001-dry-pools/voiceover.mp3
```

Timing is spread by word count across the real length, so spot-check a few captions in the editor.
Reading the audio length needs `ffprobe`; without it, use `--seconds 51.2`.

### 7. Package
Offer 10 titles and opening lines that differ in angle, not just in wording. Do not promise anything
the claims do not support. Read `references/youtube-rules.md` before the first upload and whenever
the user asks about monetization or AI labels. Then set `status` to `published` in the episode file.

## Rules that protect the channel

- **No real likenesses.** Name real people in the narration if the sources support it, and list them in
  `real_people`. Keep their names and distinguishing looks out of image and video prompts, and do not
  put invented words in their mouths. Show the story through the host, objects, hands and silhouettes.
- **No logos or borrowed characters** in prompts. Describe a generic object.
- **Be careful with living people's worst moments.** Addiction, crime and family trouble get views, but
  a cartoon of them in 50 seconds is unfair and risky. Prefer stories about attempts, inventions,
  places and businesses.
- **No how-to for dangerous stunts.** Injuries can be reported without being shown.

## Batching

For five episodes, run stages 1-3 for all of them in one session, stage 5 in the next, and stages 6-7
in the third. `skate.py status` lists every episode and writes `episodes.csv`.

## Moving to an API later

`references/api-later.md` maps the shot list to a video API. Check the provider's current
docs before writing any code, because these models are replaced often.
