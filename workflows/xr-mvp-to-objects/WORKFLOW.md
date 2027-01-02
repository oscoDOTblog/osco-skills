# XR MVP to objects

Part 3 of the XR game pipeline. Turn the plain shapes of a game that works into finished objects: a list, one style sheet, the models, then revisions. [XR plan to MVP](../xr-plan-to-mvp/WORKFLOW.md) comes first.

## List the objects

Go through the game that works today and write down what should become a real object. Names and sizes come from the running game, not from memory. The list starts with what the player handles most.

Each entry also says who makes it:

- **Astra with Blender** for what moves, holds something or has to line up
- **Meshy** for soft, one-piece shapes such as animals, food and cloth
- **Nobody** for text, effects, and copies in another color

**Check**

- Every object has a job in the game, a maker with a reason, and a size measured in the running game.
- Text, effects and shapes the game bends stay as they are, and no object is listed twice in another color.
- `check` finds no gaps, and the total fits the headset's limits.

## Approve the style sheet

One page shows all objects together: how each looks today, pictures of how it could look, real sizes side by side, the palette and the cost. You answer by number, such as "1 yes, 2b, 3 cut".

The first object gets the full concept rounds and sets the look. The others get a few options each. Both numbers are set per project.

**Check**

- The sheet shows every object with its size next to a hand, its maker and the shared colors.
- The user said yes, change or cut for each number, and picked a picture where there were several.
- Nothing was modeled or paid for before that answer.

## Make the objects

The list turns into one order per object, ready to hand to Astra or Meshy. One object per maker goes first, all the way into the game. What goes wrong there would go wrong with all of them.

The plain shape stays in the game as the invisible body, so grabbing and scoring don't change. The new model only covers it.

**Check**

- One object per maker was accepted in the game before the others were started.
- Every model passes `fit`: size, origin, part names and pivots, leftovers, colors and cost.
- A picture shows each one in the running game, and the game's smokes still pass.

## Revise in the game

You look at the objects in the game and say what to change. Each new version is made from the last one and your notes, and everything else stays. After three versions that still aren't right, the agent stops and offers another way.

**Check**

- Every note is in the user's words, and each revision changed only that.
- Each object is accepted by the user, cut, or back to its plain shape.
- Anything not seen in a headset is named.

## Install the skills used across these steps

```sh
npx skills add oscoDOTblog/osco-skills --skill make-xr-objects model-from-concept-art direct-xr-art build-xr-assets build-xr-hero-assets audit-xr-glb build-xr-gallery web-3d-perf-budget
```

## Start it

In the game's repository:

```text
Follow the XR MVP to objects workflow. List the objects this game needs, then
show me the style sheet. Make nothing and spend nothing until I answer.
```

## Why it works this way

These rules come from Gate Boss, which went through several rounds of art before it reached the store.

| What happened | What this does instead |
| --- | --- |
| About one in five models generated with Meshy was never used, mostly because the feature was cut or the shape didn't fit. | Art starts after the headset test, and every object needs a job in the game. |
| The art changed source several times: plain shapes, a licensed pack, Meshy, then Blender. | The look and the maker are settled on one sheet, before the first model. |
| Lids, levers and buttons came out of Meshy in one piece and had to be cut apart. A bell and a tool tray were never usable. | Anything that moves is built in Blender, with exact pivots. |
| The Blender props typically took 7 draw calls each, and a workbench took 34. Most Meshy props took 1. | The order sets a limit, and `fit` refuses a model above it. |
| Models loaded but stayed invisible, because their part names changed on the way into the game. The player noticed, not the tests. | Names are checked, and a picture from the running game is required. |
| A tall model was squeezed into a wide, low shape and ended up tiny. | Sizes are measured first, and proportions have to match. |
| Seven finished files still contained the uncut original mesh. | `fit` names every mesh that nobody ordered. |
| Dozens of models were finished while their headset check was still open. | One object per maker goes all the way first. |
| The plain shapes stayed as invisible bodies under the art. Gameplay never had to change. | Kept. |
| 40 small props were built in Blender from measured sizes, with pictures of each finished file. None had to be rebuilt. | Kept. This is the standard order for Astra. |

## What comes next

- **There are people in the game:** continue with [XR characters](../xr-characters/WORKFLOW.md).
- **Play it again:** [XR playtest rounds](../xr-playtest-rounds/WORKFLOW.md), part 4.
- **The game is going to the store:** continue with [Quest store release](../quest-store-release/WORKFLOW.md).
- **One object should be a showpiece:** give it its own rounds with [Concept to XR asset](../concept-to-xr-asset/WORKFLOW.md).
- **A new feature gets added later:** add its objects to the same list. The look stays.
