---
name: skate-history-shorts
description: Takes a skateboarding history topic to a finished 40-60 second vertical short, or a short series of them, with a sourced script, narration, animation drawn in code, captions and sound. Works with any AI assistant or none, and renders on the user's computer. Use whenever the user wants a skate history short, episode, script or shot list, wants one in a certain animation style (paper cutout, clay, chalkboard, a zine or skate magazine look, or a new one), wants their own character as host, a story about real skaters drawn from their own character sheets, re-render or fix a shot, or add a voiceover, including "do the next episode", "make one about the 900", "show it in clay", "make it a three-part series", or the same pipeline for surf, snowboard, BMX or arcade history.
---

# Skate history shorts

Turns one topic into a finished short. The included animation is drawn in code on the user's computer, so there are no
video credits and the host always looks the same. The animation style is chosen once, at the start. No step depends on a
particular AI provider.

| File | Holds |
|---|---|
| `episode.json` | The facts, script and shots |
| `scenes.js` | The drawing for each shot |
| `providers.json` | Who does the research, writing, voice, art and review. It never changes the picture and never holds a key |

Everything else is generated, so fix mistakes in those files and rebuild.

## Tell the user where they are

There are eight steps. Start every update with the one you are on, such as "Step 3 of 7: Script", and end with what comes next and
what you need from them.

| Step | Who |
|---|---|
| 0. Setup: style, narrator, host | They choose |
| 1. Topic and format | They choose |
| 2. Research | You |
| 3. Script and shot list | You, then **they approve** |
| 4. Voice | You, then they listen |
| 5. Scenes | You, then **they approve** |
| 6. Render | You |
| 7. Package | You, then they publish |

If they change something from an earlier step, say which step you are going back to, and redo only what depends on it. A changed script is no
longer approved: set `script_approved` back to `false` and ask again.

## Step 0: Setup (once per series)

`SKILL` means this skill's folder. Run commands from the user's series folder.
In a clone of the osco-skills repository, use `./shorts` instead, as its `AGENTS.md` says.

Ask the user which style they want before anything else, and show them `assets/styles.jpg`: `paper-cutout` (the default), `clay`,
`chalkboard`, `zine`, `zine-ditto`, `zine-newsprint`, `zine-cutpaste` or `zine-riso`. `references/styles.md` says what each one suits. Set it here, and everything after follows it. Do not draw or render other styles to compare unless they ask.

```bash
python3 SKILL/scripts/skate.py init my-series --style paper-cutout && cd my-series
python3 SKILL/scripts/skate.py example          # a finished episode to look at
python3 SKILL/scripts/film.py sheet             # the cast, as reference sheets
python3 SKILL/scripts/film.py frames 001        # one frame from each shot of the example
```

`skate.py` needs only Python 3.9+. `film.py` also needs ffmpeg, Chrome, and
`pip install playwright numpy pillow`. For the narrator, see `references/animation-guide.md`.

`providers.json` starts neutral: use the tools you have, and the user for the final review. If the user wants a certain
assistant, person or tool for a role, set it there and keep to it. When a named choice is not available, say so and
ask before using another. Never switch providers to get around a refusal. Details are in `references/provider-routing.md`.

Settle the narrator once too. `voice_model` in `series.json` holds the built-in voice, its speed and its pauses in seconds, and every episode in the series uses
it. Leave it alone between episodes. For another series, copy the same values across. If the user narrates, have them record every episode.

```json
"voice_model": {"name": "af_heart", "speed": 0.97, "pause": 0.4, "shot_pause": 0.8}
```

Settle the host with the user before the first real episode. Dewey the pelican in `cast.js` is an
example: change him, or replace him with their own character. `references/host-guide.md` covers drawing a person who can be posed, and what
to ask when they send a picture. Show them the `film.py sheet` result. Set `approved: true` in `series.json` only
once they agree. `skate.py bible` writes the result to `bible.md`.

The host leads stories about inventions, places, businesses and myths. A story about real skaters shows those skaters instead, each drawn from their
own sheet. See Step 1.

## Steps 1 to 7: Make an episode

Work through the steps in order. Stop for the user at the two marked points: a wrong fact or a weak
script is cheap to fix before the scenes are drawn, and slow after.

### 1. Pick the topic and format
If the user has no topic, offer choices from `references/topics.md` (10 researched topics with view
evidence, starting facts and known disputes). Choose a format from `references/story-formats.md`.
Run `skate.py status` first, and vary the story and structure from the last episode, not just the wording or the
style. YouTube judges repetition by story.

```bash
python3 SKILL/scripts/skate.py new the-900 --format impossible-attempt --title "He landed it after the clock ran out"
```

This makes `episodes/005-the-900`: the next number in the series, then the topic. Commands take the number (`005`) or the whole folder name.
Episodes named by date, such as `2027-01-01-the-900-005`, still work.

**If the story is about real skaters, they replace the host.** Give each one a sheet before Step 5, and add `--skater ID` to `new`:

```bash
python3 SKILL/scripts/skate.py skater tony-hawk-1999 --name "Tony Hawk" --era "1999 X Games"
```

`references/real-skaters.md` says what to base the look on, what to leave out and how to draw the sheet. Show the user `reference/<id>.png` and set
`approved: true` under `skaters` in `series.json` only once they agree. Reuse approved sheets in later episodes.

The episode uses the series style. If the user wants this one to look different, add `--style clay` to that command now. To make a
style of their own, read `references/styles.md` first.

If the story holds more than about five facts, offer a series of parts instead of a crowded short. `references/story-formats.md` says how to split one.

### 2. Research
Search the web. Fill `claims` in the episode file with only what the script will say. The facts in
`topics.md` are leads to confirm, not finished research. Give each claim a status:

| Status | Means | In the narration |
|---|---|---|
| `verified` | Two or more independent sources agree | State it plainly |
| `attributed` | One strong source | Name who says so |
| `disputed` | Good sources conflict | Say that accounts differ, or use wording true under all of them |
| `cut` | Could not be supported | Leave it out |

Open each source and find the sentence that supports the claim. A search snippet is not enough: in the
example episode, a photo that seemed to prove an empty pool in 1976 never said the pool was empty.
Independent means they did not copy each other. A press release and five articles rewriting it are one
source, and a second model agreeing is not a source. A conflict is usually good material rather than a problem.

### 3. Script and shot list
Write 6-8 shots into `shots`, following `references/story-formats.md`. Each needs one narration line, one clear
action, a camera, a setting, a sound and the ids of its claims. The first sentence has to land in about two
seconds. Pick a `route` for each:

| Route | Use for |
|---|---|
| `motion-2d` | The host, or a moment with movement |
| `still` | A mood or an object that slowly changes |
| `diagram` | Numbers, dates, maps and comparisons |
| `controlled-3d` | Board movement that has to look right; see `film/bowl.js` |
| `archive` | A photo the user has the right to use. Put it in `media/` and fill in `media_credit` |

For a plain title, comparison, timeline, board or pool diagram, add a `scene` template instead of drawing it by hand. The
fields are in `references/native-production.md`. If a shot needs original art made elsewhere, describe it under
`ingredients`, and `build` puts it in `asset-briefs.md`.

Use contractions and short sentences. Each episode needs one thing viewers will not get from the top
search result. `show_as` swaps spoken numbers for digits in captions, such as "seventy-six" for "’76".

```bash
python3 SKILL/scripts/skate.py check 002
```

Fix every error. Weigh each warning, and tell the user about any you leave in place.

**Stop here:** show the narration, the runtime and the claims with their sources. Set
`script_approved: true` only when the user approves.

### 4. Voice first
```bash
python3 SKILL/scripts/film.py voice 002                          # built-in narrator
python3 SKILL/scripts/film.py voice 002 --recordings ~/my-takes  # the user's own: 01.wav, 02.wav, one per shot
```

This measures when each line is spoken, and pictures, captions and sound all follow it. The user's own voice makes
the video more clearly theirs. If `providers.json` gives narration to a person or another tool, only `--recordings` works.
Use a voice only with its owner's permission. Say that you cannot hear the result, and ask them to listen.

### 5. Draw the scenes
Read `references/animation-guide.md`, then write `scenes.js`. In a real-skater episode, pose the skaters from their sheets where the host
would go, and keep the host out. `assets/example/scenes.js` is a complete episode.
Each shot comes from the first of these that exists: its approved take, its scene, its template, or a card with its brief.
So there is something to watch from the start.

```bash
python3 SKILL/scripts/film.py frames 002               # one frame from each shot
python3 SKILL/scripts/film.py frames 002 --at 5:crash 6:off+.3 41.5  # a word in a shot, just after one, or seconds
```

Look at the sheets and fix what you see: covered faces, text past its card, anything important under the captions
(centre 1452) or below 1540, where YouTube puts its buttons. Check the busiest moment of each shot, not only the
default frame.

**Google Flow is optional.** Draw every shot unless the user asks for generated footage. If they do, load the `google-flow-clips` skill for the shots they
choose. It stays inside this step, has its own price and approval stops, and hands its clips back here as takes.

To use a Blender render, clip or illustration for a shot, file it, look at it with the user, then approve the take they choose.
Filing never selects a take by itself.

```bash
python3 SKILL/scripts/skate.py file 002 3 ~/ollie.mp4   # becomes take 1 of shot 3
python3 SKILL/scripts/skate.py approve 002 3 1          # 0 goes back to the drawn version
```

**Stop here:** show the user the frames and a `--scale .5` draft, because timing and jokes cannot be judged from stills. Once they have approved the look and the script,
`skate.py ready 002` confirms that nothing is missing.

### 6. Render
```bash
python3 SKILL/scripts/film.py render 002 --scale .5        # quick draft, no approvals needed
python3 SKILL/scripts/film.py render 002 --clean           # full size once approved, plus each shot without captions
python3 SKILL/scripts/film.py render 002 --shots 3 6       # redraw only what changed
```

The film goes to `renders/final.mp4`, and drafts to `renders/draft/`. For editing elsewhere, `--clean` adds separate shots, and `audio/` has the
voice, effects and music as separate files. Look at frames from the finished film before you call it done.
`render-log.csv` records how long each render took. Keep `provider-usage.csv` up to date with who or what made each asset and
its rights. Count tokens, credits, render time and the user's own minutes separately.

### 7. Package
Offer 10 titles and opening lines that differ in angle, not just in wording. Do not promise anything
the claims do not support. Read `references/youtube-rules.md` before the first upload and whenever
the user asks about monetization or AI labels. Paste `sources.md` into the description. Set `status` to `published`
only after the user has published it. If they post with Immria, the `immria-uploads` skill drafts, checks and schedules the upload.

## Rules that protect the channel

- **Real skaters only from an approved sheet.** Name real people in the narration if the sources support it, and list them in
  `real_people`. The skaters a story is about are drawn from their own sheet, stylized and never realistic, with no logos and no
  invented words (`references/real-skaters.md`). Never generate them with Flow or another model. Every other real person is
  shown only through objects, hands and silhouettes.
- **No logos or borrowed characters.** Draw a generic object.
- **Label reconstructions.** Put "Illustrated reconstruction" on scenes that show a historical moment.
- **Be careful with living people's worst moments.** Addiction, crime and family trouble get views, but
  a cartoon of them in 50 seconds is unfair and risky. Prefer stories about attempts, inventions,
  places and businesses.
- **Get the skating right.** Check the era, the board and the motion. A labeled diagram is better than a trick that moves wrongly.
- **No how-to for dangerous stunts.** Injuries can be reported without being shown.
- **Only media the user has rights to.** The included sounds and music are computed from scratch. Do not imitate a real
  person's voice or a known song.

## Batching

Finish one complete episode before scaling. For five, do research and script approval for all first, then voices,
then scenes, then renders. Give them the same `batch_id`. `skate.py status` lists every episode and writes `episodes.csv`.
