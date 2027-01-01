# Skate short with Google Flow

Make the same sourced 40 to 60 second skate short, or a few linked parts, but with Google's image and video models for the shots that need them. You can work by hand in Flow on your subscription credits, or let the Gemini API make the shots for money. The two are billed separately. To spend nothing, use the "Provider-agnostic skate short production" workflow, which draws everything in code.

## Settle the story and voice

Choose the style, narrator and host, then research one story, write six to eight shots and record the narration. Split a crowded story into parts that each work alone. This is the same as steps 0 to 4 of the code-drawn workflow, so an episode that is already that far can start here at the next step.

**Check** — The user has approved the host and script, every claim has an opened source, and the voice is recorded so each shot has a real length.

## Choose the shots and set a limit

Pick who makes the shots: the user in Flow on subscription credits, the Gemini API for money, or a mix. Generate only the shots that gain from it, and leave diagrams, numbers and exact tricks to be drawn in code. Set a limit for credits and dollars.

**Check** — The user has seen the price of the whole list and agreed to the limits.

## Make the reference images

File the sheet of the host you already approved, and make one picture for each place or prop that appears twice. Use art the user has the rights to, never a photo of a real person. Approve each one before any video, because every clip copies its mistakes. Later parts reuse the same pictures.

**Check** — Every reference that a shot uses is approved and in the chosen style, and the user has the rights to it.

## Generate the shots

Make one shot first and look at it together. Then do the rest, one action per clip. Log every attempt, including the ones nobody keeps. After two bad attempts, draw the shot instead.

**Check** — Spending is inside the limits, and each kept clip has been watched for drifting faces, floating boards and invented lettering.

## Assemble and publish

File and approve the chosen clips and draw the remaining shots. Approve the frames and a half-size draft, then render the full film with captions, voice and sound. Watch it once from start to finish. Add the sources to the description.

**Check** — The user has approved the draft and watched the finished film, media rights are recorded, and any shot that could pass for real footage is disclosed.

## Install the skills used across these steps

```sh
npx skills add oscoDOTblog/osco-skills --skill skate-history-shorts stress-test-ai-work google-flow-clips
```
