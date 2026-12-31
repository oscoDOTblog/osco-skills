---
name: skate-history-shorts
description: Produce researched, fact-checked 45–55 second skateboarding history shorts in a provider-agnostic workflow using research, original illustrations and audio, deterministic code-based animation, reusable 3D assets and captions. Use for skate history episodes, animation storyboards, native renders, shorts and batch production, including adjacent surf, snowboard, BMX or arcade history.
---

# Provider-agnostic skate history studio

Build reusable animation infrastructure instead of generating individual video clips with external AI services. Keep the production stages, episode manifest, source ledger, original assets and deterministic renderer independent of any assistant or model vendor. Providers are selected by capability in `providers.json`; the active host's authorized tools or human/local work are the defaults. Explicit provider choices must be respected; if unavailable, explain the blocker or ask before changing the selection. Never switch providers to bypass a refusal. Python, FFmpeg, Blender and Three.js are local execution runtimes; no separate AI subscription or paid API is required.

`episode.json` is the source of truth for content; `providers.json` is a separate routing profile, not a scene parameter and never a secret store. Read `references/native-production.md` for scene templates and roadmap, and `references/provider-routing.md` for capability contracts and profile selection.

## 1. Setup and lock the visual system

From a new series folder (Python 3.9+; FFmpeg with librsvg is optional for video export):

```bash
python3 SKILL/scripts/skate.py init my-series
cd my-series
python3 SKILL/scripts/skate.py bible
python3 SKILL/scripts/skate.py providers
```

Choose an original host, skate-zine art direction, palette, narrator and caption style. The existing pelican host is a placeholder, not an approved character. Use original, authorized illustration tools or hand-authored art when needed; preserve versioned references and source files. Set `series.json: approved` only after the user approves the series identity. If generating narration, use a selected authorized speech workflow, audition/approve a voice as required and keep a consistent authorized voice. For original sound and music use the active host's allowed audio workflow (in ChatGPT, Sound by default for original music); accept user-provided or rights-cleared assets when appropriate. Use a third-party music model only when the user explicitly requests that specific model for the task. Keep narration separate and mix afterward. Never recreate a protected song or imitate an identifiable skater's voice.

## 2. Select and research

Select a distinct story from `references/topics.md` or a new evergreen topic, and a format from `references/story-formats.md`. Research using available source tools and the selected research role. Start with one pilot, then five distinct stories. Run `skate.py status` first to avoid repetitive angles. Set a shared `batch_id` for a batch.

```bash
python3 SKILL/scripts/skate.py new dry-pools --format myth-check --title "Did a drought invent pool skating?"
```

Fill `claims` with what the script actually says. Retain source URLs, excerpts/paraphrases, dates and qualifications. Open the sources rather than relying on model agreement.

| Status | Meaning |
|---|---|
| verified | Two independent sources directly support the claim |
| attributed | One strong source; say who says it |
| disputed | Good sources conflict; acknowledge the dispute |
| cut | Not supported; leave out |

Use a separate skeptical research pass (or the stress-test-ai-work skill) to independently open sources and verify invention credits, dates and causal claims. A second model response is not independent evidence. Source domains are only a heuristic; determine genuine independence. Research links do not confer rights to media.

## 3. Script and animation plan

Write 6–8 distinct beats timed for about 45–55 seconds, a hook around two seconds, one original insight, and claim IDs per fact-bearing line. Plan each shot using a route:

| Route | Use |
|---|---|
| motion-2d | Programmatic original animated titles, maps, cutouts, character scenes |
| diagram | Precise visual explanation, comparison, timeline or board anatomy |
| still | Original approved illustration, animated by local camera motion or editorial cuts |
| controlled-3d | Reusable Blender/Three.js rig, skateboard, location or mechanically accurate trick |
| archive | Optional rights-cleared source, never essential to an episode |

Prefer 2D first; build 3D only when it adds explanatory or visual value. Use built-in `scene.template` for simple scenes or specify an original custom scene for complex ones. For local reusable asset paths use `shared_file` and versioned filenames. Verify and approve the exact files; do not overwrite approved versions. Any legacy `video` route must be explicitly replanned, not silently treated as a native render.

```bash
python3 SKILL/scripts/skate.py check 001
```

Fix errors. Review warnings and claim accuracy. Show the script, timing and visual plan to the user; set `script_approved: true` only after approval.

## 4. Voice and scene build

Create clean narration through the selected speech capability or use the user's recording. Confirm actual voiceover duration before rendering. Use illustration tools for missing original art only; create/edit deterministic visuals locally where possible. Record provider/model, input, output, provenance, usage units and review status in provider-usage.csv. Build writes provider-handoffs.json separately from the render plan; the helper does not call providers.

```bash
python3 SKILL/scripts/skate.py build 001 --audio episodes/001-dry-pools/voiceover.wav
# Or use measured duration if ffprobe is unavailable:
python3 SKILL/scripts/skate.py build 001 --seconds 50
```

| Output | Purpose |
|---|---|
| provider-handoffs.json | Capability routing, expected inputs/outputs and approval gates (planning only) |
| asset-briefs.md | Original illustration/ref creation and reuse instructions |
| visual-plan.md | All shots, routes and briefs |
| render-plan.json | Structured start/end times and scene parameters |
| render-queue.csv | Native/external-local renderer, status and duration per shot |
| narration.txt, captions.srt | Voiceover and draft captions |
| edit-sheet.csv, sources.md | Approved takes, edit timing and source credits |

Caption times are estimates by word count; sync every caption against spoken narration. Run a preview for the shot's template, iterate the scene parameters and lock the result.

## 5. Render and approve

```bash
python3 SKILL/scripts/skate.py render 001 1 --preview --width 540
python3 SKILL/scripts/skate.py ready 001 1
python3 SKILL/scripts/skate.py render 001 1 --width 1080 --fps 30
python3 SKILL/scripts/skate.py file 001 1 episodes/001-dry-pools/shot01-native.mp4
python3 SKILL/scripts/skate.py approve 001 1 1
```

`render --preview` produces an SVG without external dependencies. Native video export requires
FFmpeg including librsvg and libx264. For scenes without a built-in template, author local native
code or a rig/render using the visual plan, file the resulting media and approve its take. No
generative-video provider or calls are part of this workflow. Review render candidates before
approval; the edit sheet contains only explicitly selected takes. Keep old take history.
The render command records elapsed render time; no external AI video credits are needed. Any optional provider usage is tracked separately.

Review the correct era, board anatomy, exact skating motion, continuity, mobile legibility and
rights. Do not present generated drawings as archival evidence, create invented quotations or
replicate identifiable living people in prompts. If precise 3D mechanics aren't available, use
a verified diagram instead of an inaccurate animation. Avoid dangerous stunt instruction.

## 6. Edit, publish and learn

Assemble approved clips against the measured narration, add timed captions and separate
original soundtrack/effects where appropriate. FFmpeg/local editing can handle deterministic
concatenation and mixing; final creative review is required. The starter renderer exports
individual native video clips; complete automatic episode assembly, a Blender trick library and
advanced cutout rigs are subsequent milestones, not implemented features.

Read `references/youtube-rules.md` before publication; record media rights, label illustrative
reconstructions honestly, make accurate title and description options, and check current upload
disclosure requirements. Do not publish automatically. Only mark status published after actual
publication with user approval.

Pilot one episode; compare render time, original asset creation, review cycles and viewer
retention. Batch five only once style/accuracy are accepted. `skate.py status` records native
template count and local render seconds. Track human minutes and AI usage separately from
local compute; do not compare unlike credit/token units as if equivalent. Avoid interchangeable episode plots, even when sharing the same infrastructure.
