# XR playtest rounds

Part 4 of the XR game pipeline, and the one that repeats. You play, the agent sorts your notes, you pick up to five, and a proven version comes back with a short checklist. Every game has a different scope, so the picks are always yours. Only the round stays the same.

## Sort the notes

Send your notes as they are, typed or dictated, in any order. The agent keeps them word for word and turns each wish into one sentence about the game and one question you can answer in the headset.

**Check**

- The answers to the last checklist are recorded first.
- Every line of the notes belongs to an item, word for word, as a bug, a feel problem, an idea, a rework or something you liked.
- Wishes that came up before are linked to the first time.

## Pick up to five

You get the sorted list with a suggestion. What stops people from playing comes first, then a slow frame rate, then what confuses newcomers. A "no" is as useful as a "yes", because the wish stops coming back.

**Check**

- You chose the items, and at most one is a rework.
- Everything that came up more than once has an answer: now, later or no.

## Change and prove

One change at a time. A test in the emulator shows that something works. Whether it feels right is a question for the headset, and it goes on the checklist.

**Check**

- Each bug has a test that failed before the change and passes after it.
- Each other change has a test or a picture from the running game.
- Nothing was added that you didn't pick.

## Check the health

This happens in every round, also when the changes were small. Problems that grow slowly are cheap to fix in the week they start. That includes how much the game draws: one emulator test counts it at the busiest moment and fails above Quest 2's limits.

**Check**

- Typecheck, all emulator tests, the production build and the download size pass on the same version.
- No test disappeared without a reason.
- The frame rate was read on the slowest headset the game is for, usually Quest 2, within the last rounds. Otherwise the checklist asks for it.

## Play the checklist

Play normally first. Then go through the questions and answer yes or no, in your own words. Those answers and your new notes start the next round.

**Check**

- The checklist fits in about ten minutes and belongs to the version you are playing.
- Changes nobody has confirmed stay on it.

## Install the skills used across these steps

```sh
npx skills add oscoDOTblog/osco-skills --skill run-playtest-round make-xr-objects web-3d-perf-budget playtest-web-game
```

## Start it

```text
Follow the XR playtest rounds workflow with these notes. Sort them, show me the
list and wait for my pick:

<your notes>
```

## Why it works this way

These rules come from Gate Boss's first six weeks.

| What happened | What this does instead |
| --- | --- |
| Notes mixed bugs, ideas and reworks. The same large wish came back three times without a decision. | Every line is sorted, and a repeated wish needs an answer. |
| Features were built, got art, and were removed again. | At most five changes, one rework, and the old version stays until you confirm the new one. |
| "Done, headset check pending" piled up over weeks. | Unconfirmed changes stay on the checklist. Too many of them stop the next round. |
| The game ran at 40 frames per second before anyone measured. Getting to 72 took five passes. | The frame rate belongs to every round. |
| Emulator tests were paused for eleven days. Catching up took most of three days. | Tests are updated in the same round as the game. |
| Things players loved were easy to forget in a list of problems. | What you liked comes back as a question, so nothing breaks it quietly. |

## When to leave the loop

- **Nothing gets better after two tries:** try another approach or go back. More tuning rarely helps.
- **It needs real objects or people:** [XR MVP to objects](../xr-mvp-to-objects/WORKFLOW.md) and [XR characters](../xr-characters/WORKFLOW.md). Their revisions can run inside a round.
- **You decide to publish it:** run check-quest-requirements once right away, then finish with [Quest store release](../quest-store-release/WORKFLOW.md).
- **It isn't fun:** stop, and give the reason to the next [market scan](../market-to-xr-plan/WORKFLOW.md).
