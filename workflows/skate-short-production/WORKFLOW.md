# Skate short production

Take one skateboarding story from research to a finished 45 to 55 second vertical video. Generate only hero clips by hand in Google Flow; use illustrated stills and deterministic diagrams or controlled 3D for the rest.

## Set the look

Settle the art style, palette, narrator and one original recurring host. Save the series bible for any other model you use. Version and lock shared references.

**Check** — The host description is approved and no reference image shows a real person, logo or borrowed character.

## Pick a story and check the facts

Choose one story, not the whole history of skateboarding. The skill lists ten researched topics with view counts and known disputes. Challenge the claims with a second model when one is available.

**Check** — Each claim is marked verified, attributed or disputed, and has a working source link.

## Write the script and shot list

Write six to eight shots, with about three on the video route, in a different story format from the last episode. Read the narration and sources before spending credits.

**Check** — `skate.py check` reports no errors and the user has approved the narration.

## Produce and approve visuals

Make and approve missing reference images first. Check the current Flow quote with `skate.py ready`, log actual attempts and use fallback routes after the configured retry limit. File and approve specific takes, not simply the last download.

**Check** — Each shot has an explicitly approved media take, the budget/retry log is current, and the host, period details, props and mechanics pass review.

## Edit and publish

Record the voiceover before expensive generation when possible; rebuild captions to its real length and sync them in the editor. Cut from the edit sheet, then add the sources to the description.

**Check** — Captions match the voiceover, the title is supported by the claims and the AI disclosure question is answered for this video.

## Batch production

Pilot one complete episode; then research and script five distinct episodes together, prepare missing shared assets, generate only hero shots, review, edit and package. Track actual credits via `skate.py status` and `skate.py budget`. Use a shared batch_id and configured cap. Human approval remains required for spending and publishing.

## Install the skills used across these steps

```sh
npx skills add oscoDOTblog/osco-skills --skill skate-history-shorts stress-test-ai-work
```
