# Skate short production

Take one skateboarding story from research to a finished 40 to 60 second vertical video, or a few linked parts. The animation is drawn in code, in the style you choose at the start, with no video service. Any assistant, person or local tool can take each role.

There is one workflow, wherever you run it. In a web app, the assistant's own cloud computer runs the scripts. From a clone of this repository, your computer does, through `./shorts`. Move the series folder to switch between them. Google Flow is an option for single shots, not another workflow.

## Set the look

Pick one animation style first, because everything after follows it. Then settle the narrator and one recurring host, who is original or the user's own character. Stories about real skaters draw each skater from their own approved sheet instead of the host. Choose who handles research, writing, voice, art and review in `providers.json`, or keep the neutral defaults. Save the result as the series bible.

**Check** — The style and host are approved, each role has someone or something assigned, the user has the rights to the host, and nothing shows a logo, a borrowed character or an unapproved real person.

## Pick a story and check the facts

Choose one story, not the whole history of skateboarding. The skill lists ten researched topics with view counts and known disputes. Open every source, then challenge the claims with a second model when one is available.

**Check** — Each claim is marked verified, attributed or disputed, and its source was opened and supports it.

## Write the script and shot list

Start the episode in `episodes/DATE-TOPIC-NUMBER` and write six to eight shots in a different story format from the last episode. If the story is about real skaters, register each skater in the series so their sheet replaces the host. If the script feels crowded, split it into parts that each work alone. Choose 2D motion, a still, a diagram, controlled 3D or a licensed photo for each.

**Check** — `skate.py check` reports no errors and the user has approved the narration and shot list.

## Record the voice and make the scenes

Record the narration first, because every picture is timed to it. If the episode is about real skaters, draw and approve each skater's sheet in `cast.js` before drawing the scenes, and keep real skaters out of generated footage. Draw the scenes in code or use a template, look at real frames and fix what looks wrong. File any clip or art made elsewhere, and approve the take to use.

**Optional: generate some shots with Google Flow.** Use it only for shots that gain from generated footage, and keep drawing diagrams, numbers and exact tricks. See the price of the whole list and set a limit, approve the reference images, then make one shot and look at it before the rest. You can work by hand in Flow on your subscription credits, or let the Gemini API do it for money. The two are billed separately. After two bad attempts, draw the shot instead.

**Check** — Every shot has a scene, a template or an approved take, any real-skater sheet is approved, its busiest frames have been looked at, and the user has approved them. If any shot was generated, the user agreed to its price first and spending is inside the limits.

## Render and publish

Render a draft, then the full-size film once the look and script are approved. Redraw only the shots that change. Listen to it once from start to finish. Add the sources to the description, and disclose any shot that could pass for real footage.

**Check** — The user has watched the finished film, captions match the voice, media rights are recorded and the AI disclosure question is answered for this video.

## Batch production

Finish one complete episode first. Then research and script five together, record their voices, draw the scenes and render. Vary the story and structure between episodes. A new style alone does not make a repeated story original.

## Install the skills used across these steps

```sh
npx skills add oscoDOTblog/osco-skills --skill skate-history-shorts stress-test-ai-work google-flow-clips
```

Leave out `google-flow-clips` if you draw every shot.
