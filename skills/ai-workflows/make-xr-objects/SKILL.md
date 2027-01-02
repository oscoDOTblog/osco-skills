---
name: make-xr-objects
description: "Replace the plain shapes of a playable XR game with finished 3D objects. List what the game needs, get one style sheet approved, write the order for Astra (Blender) or Meshy, check each model and revise it from the user's notes. Use when an MVP works and needs real art, for a list of objects to generate, or for prompts for Meshy or Astra. Not for a single model without a game, rigged characters, or whole environments."
---

# Make XR Objects

The game works with plain shapes. This turns them into real objects, in four steps: list, style sheet, object, revision. The user decides twice: on the sheet, and when an object is in the game.

- [objects.mjs](scripts/objects.mjs) keeps the list, writes the sheet and the orders, checks models and says what comes next
- [measure.mjs](assets/measure.mjs) reads real sizes from the running game
- [objects.json](assets/objects.json) and [project.json](assets/project.json) are the templates for `art/`. `project.json` holds the headset limits and the number of concept rounds, and model-from-concept-art reads the same file

Needs Node 20+. Set `SKILL` to this directory and work from the game's root. Start with `node "$SKILL/scripts/objects.mjs" next`, also after every break.

**Start once the user keeps the game,** usually after the headset test of build-xr-mvp. Art for a feature that gets cut is wasted. If they want art earlier, say that once and go on.

## 1. List the objects

Run `init`, then find out what is there:

1. Read `mvp/plan.md`, the notes from the headset test and the code that builds the scene.
2. Give every group that could get a model a name in the code. Parts that move get their own name.
3. Copy `measure.mjs` to the game's `scripts/` and run it, as described at its top. If the game joins still shapes when it starts, switch that off while you measure. Repeat it in every phase of the game, because objects that haven't appeared yet are missing.

Write one entry per thing the player would name, **most handled first**.

| Key | What to put |
| --- | --- |
| `why` | Its job in the game. No job means it isn't on the list |
| `design` | One or two sentences. Start with the outline, and make it recognizable from that alone |
| `make`, `because` | Who makes it, from the table below, and the reason |
| `size` | Width, height and depth in meters, from `measure.mjs`. If the design needs other proportions, change the plain shape in the game first and measure again |
| `parts` | What moves by itself: node name, pivot in meters from the model's origin, and how it moves |
| `fits` | What has to go in, on or through it |
| `stays` | What the game keeps drawing: changing text, flames, glass, effects |
| `role`, `copies` | A role from `project.json`, and how many are in view at once |

| `make` | For | Because |
| --- | --- | --- |
| `astra` | Anything that moves, holds something, has to line up, or repeats: furniture, tools, buttons, doors, trays, buildings | Code hits exact sizes and pivots. Its weak spot is many loose pieces, which cost draw calls |
| `meshy` | Soft or organic shapes in one piece: animals, food, cloth, plants, sculptures | One textured mesh, one draw call. Its weak spot is moving parts, which come out fused |
| `reuse` | The same thing in another color or size. Name the other object in `of` | |
| `keep` | Text, effects, and shapes the game bends or stretches | A finished model would break them |

Then fill in `look`, `palette` and `avoid`. They go into every order, so the set matches. If the game has a style profile from direct-xr-art, take them from there. Run `check`.

## 2. Get the style sheet approved

1. **Pictures of today.** Save a cutout of each object from the running game as `art/<id>/now.png`.
2. **New pictures.** Save them as `art/<id>/pictures/a.png`, `b.png` and so on. `concepts` in `project.json` sets how many: full rounds for the first object, then a few options each. Follow model-from-concept-art for the rounds. Without an image generator, leave them out. Astra can work from the words, while Meshy needs a picture before the mesh.
3. Run `sheet` and give the user `art/sheet.html`. It shows every object, its size next to a hand, who makes it and what it costs the headset.
4. Ask for an answer per number: yes, change or cut. Record it with `approve "<who>" lever=b tray=a` and `cut <id> "<why>"`.

Never approve anything yourself. A later change to an approved design, size or part needs a new yes.

## 3. Make the object

**One object per maker goes first,** all the way into the game and past the user. The script holds the others back until then. Pick one with a moving part for Astra.

1. `brief <id>` writes the order. Follow it yourself if you have Blender, or hand it to Astra in Codex. For modeling use build-xr-assets, or build-xr-hero-assets for a detailed centerpiece. For Meshy, use its connector.
2. **Meshy costs credits.** The limit starts at 0. Ask the user for an amount, and record each step with `spend`. Meshy's models, prices and API change often, so read its current docs and never copy settings from an older game.
3. `fit <id> <file.glb>` compares the model with the order and keeps it as the next version. Run it before compressing textures. Too many draw calls? Run merge-draws.mjs from build-xr-assets, then `fit` again.
4. Look at the pictures of the exported file, from behind too. The script can't see ugly.

**Put it in the game without touching the rules:**

- The plain shape stays as the invisible body for grabbing, hitting and resting. Hide its meshes and add the model inside it, at `spot` from `measure.mjs`. That isn't always 0, 0, 0.
- Keep what `stays` lists visible. Hide everything else, or the old shape shows through.
- If a model or a part is missing, show the plain shape and log an error that the smokes catch.
- Run the game's smokes again and move every part once.

Then take a picture in the running game and run `placed <id> <picture>`. Look for anything floating, sunk, turned around, or covering a sign.

Once the user accepts the first object, save its colors and materials with direct-xr-art. The others then follow in any order.

## 4. Revise

Show the user the object in the game, in the headset when they can.

- **They want a change:** `note <id> "<their words>"`, then `brief <id>`. The new order lists only the notes and says to keep the rest. Show both versions from the same spot, or side by side with build-xr-gallery.
- **They're happy:** `accept "<who>" <id>`.
- **Three versions and still notes:** the script stops. Offer the other maker, a simpler design, or the plain shape. Another round of the same rarely helps.

`next` prints `ALL OBJECTS DONE` at the end. Commit `art/`, including the sources. Check the whole scene with web-3d-perf-budget, and say which objects nobody has seen in a headset.

## Limits

- Tried on one finished MVP: nine objects listed, two modeled in Blender by Claude, one revised, both checked in the emulator. Astra hasn't worked from these orders yet, and no Meshy model was bought for the test.
- `fit` was also run on older models with known faults. It finds wrong sizes, turned models, lost part names, leftovers and cost. It can't judge looks.
- Rigged characters need bones, poses and color masks, which this doesn't cover.
- `measure.mjs` needs IWSDK's dev server. Elsewhere, take the sizes from the code.
