# Provider-agnostic skate short production

Take one skateboarding story from research to a finished 45 to 55 second vertical video. The animation is drawn in code on your own computer, so one episode can be rendered in any style with no video service. Any assistant, person or local tool can take each role.

## Set the look

Settle the narrator, one original recurring host and a default animation style. Compare the included styles on the example episode. Choose who handles research, writing, voice, art and review in `providers.json`, or keep the neutral defaults. Save the result as the series bible.

**Check** — The host and default style are approved, each role has someone or something assigned, and nothing shows a real person, logo or borrowed character.

## Pick a story and check the facts

Choose one story, not the whole history of skateboarding. The skill lists ten researched topics with view counts and known disputes. Open every source, then challenge the claims with a second model when one is available.

**Check** — Each claim is marked verified, attributed or disputed, and its source was opened and supports it.

## Write the script and shot list

Write six to eight shots in a different story format from the last episode. Choose 2D motion, a still, a diagram, controlled 3D or a licensed photo for each.

**Check** — `skate.py check` reports no errors and the user has approved the narration and shot list.

## Record the voice and draw the scenes

Record the narration first, because every picture is timed to it. Draw the scenes in code or use a template, compare styles on real frames and fix what looks wrong. File any clip or art made elsewhere, and approve the take to use.

**Check** — Every shot has a scene, a template or an approved take, its busiest frames have been looked at, and the user has chosen the style.

## Render and publish

Render a draft, then the full-size film once the look and script are approved. Redraw only the shots that change. Listen to it once from start to finish. Add the sources to the description.

**Check** — The user has watched the finished film, captions match the voice, media rights are recorded and the AI disclosure question is answered for this video.

## Batch production

Finish one complete episode first. Then research and script five together, record their voices, draw the scenes and render. Vary the story and structure between episodes. A new style alone does not make a repeated story original.

## Install the skills used across these steps

```sh
npx skills add oscoDOTblog/osco-skills --skill skate-history-shorts stress-test-ai-work
```
