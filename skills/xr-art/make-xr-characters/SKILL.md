---
name: make-xr-characters
description: "Make a small cast of rigged characters for a headset game: plan few bodies with many looks, order them from Meshy with the right skeleton, repair the file in Blender, recolor each copy in the game and match the walk to its speed. Use for NPCs, customers, guards, creatures with two legs, characters that all look the same, cracks on a model's skin, or people who slide instead of walking. Not for props, or for the player's own hands."
---

# Make XR Characters

A game needs fewer bodies than it seems. One good body in six colors, with two hats, is a crowd. So plan the looks first, prove one body in the game, and only then order the rest.

- [body.py](scripts/body.py) repairs a rigged character, checks it and takes pictures, also in a bent pose
- [recolor.mjs](assets/recolor.mjs) gives every copy its own colors without extra textures
- [walk.mjs](assets/walk.mjs) matches the walk to the real speed, so nobody slides

Needs Blender 4.5 or newer, or `pip install bpy`. Set `SKILL` to this directory.

**Does it need a skeleton?** Robots, toys, puppets and blobs can be a few stiff parts. Order those with make-xr-objects. They are cheaper to make, easier to change, and can't tear.

## 1. Plan the cast

List everyone the player meets, and what they have to do. Then reduce it:

| Question | Answer shapes |
| --- | --- |
| Who can share a body? | Same build, different colors, hat or beard. Usually 2 to 4 bodies are enough |
| What gets its own color? | Two or three parts per body, such as shirt, trousers, cloak |
| What comes off or changes? | Hats, helmets, bags and tools are separate objects from make-xr-objects, attached to a bone |
| How many at once? | Each body is at least one draw call per eye. Plan for about 8 in view at 3,000 triangles each, then measure |
| Which bones does the game use? | Write down the exact names, for example `head` and both hands |

If faces have to talk or show emotion, decide how now. Head tilts, posture and speech bubbles need nothing special. Moving faces do.

Show the user the list and the expected price. Nothing gets ordered before their yes.

## 2. Order one body

Start with the one the player sees most. Two things save the most work later:

**Marker colors.** Ask for every part that changes color in one strong, flat color that appears nowhere else on the body: teal `#00a0a0`, magenta `#c000c0` or blue `#3050e0`. Never brown, orange or red, because skin, leather and wood are close to them. The game replaces the markers.

**The skeleton.** Meshy can rig to several standard skeletons. Choose the one whose bone names the game should use, and keep it for every body, so they share animations.

Picture, to be approved first:

```text
One [who], full body, for a game. [Look from the project's style.] Large head, short body, big hands.
[Shirt] in flat teal #00a0a0 and [trousers] in flat magenta #c000c0, with no pattern. These two colors appear nowhere else.
Bare head, short hair, no hat. Empty hands. T-pose, facing the viewer, arms away from the body, legs apart.
Even light, plain light gray background. No text, no props, no base.
```

Then image to 3D (triangles, about 3,000, one color texture), and rigging with the height in meters. Meshy's models, settings and prices change often, so read its [current docs](https://docs.meshy.ai/llms.txt) first. Use its connector, and record the credits as in make-xr-objects. Download the character, the walk and the run right away, because the links expire.

Keep the untouched download. Every repair starts from it.

## 3. Repair and check

```sh
blender -b --factory-startup --python-exit-code 1 -P "$SKILL/scripts/body.py" -- raw/guard.glb models/guard.glb \
  height=1.7 need=Head,LeftHand,RightHand colors=shirt:#00a0a0,trousers:#c000c0 preview=pictures/guard
```

It sets the height, puts the feet on the floor, and lays the texture out again with room around each piece. Without that room, thin lines appear on faces and clothes as soon as the character stands a few meters away. `seamStep` shows the difference.

Everything marked `FIX` has to go. Then open the pictures:

- **front, side, back:** does it look like the approved picture, with nothing missing behind?
- **bent:** do shoulders, elbows and knees hold? Cloth that stretches between the legs or an arm that drags the belly along means a new rig, or a new body with more room between the limbs.

## 4. Bring it to life

- **Colors:** clone the material for each character and call `recolor`. `pick(name, colors)` gives the same person the same look every time. Keep colors with a meaning in the game, such as red for danger, out of the lists.
- **Walking:** feed `WalkBlend` the distance moved per frame. Arrivals, queues and patrols then animate by themselves. Measure `stride` once: a foot on the floor must not slide.
- **Turning:** a character faces where it goes, unless it means to back away.
- **Everything else:** breathing, looking around and flinching can be small turns of the spine and head, on top of the walk. They work for every body with the same skeleton.
- **Load:** use one size of bounding sphere per body. Three.js otherwise works it out for every new character by moving all its points, which shows as a stutter when someone arrives.
- **Cloning:** use `clone` from Three.js's SkeletonUtils. A normal clone shares the skeleton, and all copies move together.

Take a picture in the running game with the largest crowd, close up and from the far end. Then let the user see it in the headset. **Only after their yes order the other bodies.**

## 5. Changes

| The player says | Try first |
| --- | --- |
| "They all look the same" | Colors, then a hat or a different height, then another body |
| "I see cracks or lines" | Run `body.py` on the raw file. Compare `seamStep` |
| "They slide" or "walk backwards" | `walk.mjs`, `stride`, and the facing |
| "They look stiff" | Breathing and glances, before new clips |
| "It got slow" | Fewer in view, then fewer triangles. Measure on the headset |

## Limits

- `body.py` was tested on three finished Gate Boss characters in the state before their seams were repaired. On one it cut the brightness step across seams, seen from afar, from 0.124 to 0.016. The game's own repair reaches 0.011.
- `recolor.mjs` was tested in a desktop browser on a shirt that happened to have a color of its own. No body has been ordered with marker colors yet.
- Nothing here has been seen in a headset, and no new character was generated for the test.
- Four-legged animals need their own skeleton and walk. `body.py` may complain about their facing.
