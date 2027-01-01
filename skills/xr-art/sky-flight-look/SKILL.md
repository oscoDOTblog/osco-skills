---
name: sky-flight-look
description: "Art style and whimsy of the Magic-Girl flight film for WebGL, three.js, or image and video prompts: sculpted clouds, coloured haze, rush blur, a small bright figure and a companion that touch the world in passing. Use for 'Magic-Girl style', 'flight film look', or playful, magical flights over sky, sea, meadows, storms or night cities. Not for headset frame budgets, cel shading with ink lines, or 2D menus."
---

# Sky flight look

A stylised 3D picture-book world seen from behind a small bright figure that flies through it fast. It looks like a feature animation shot with a real camera: sculpted cumulus, saturated air, a smooth toy-like figure, everything at the edges streaming past.

The look is light, colour and camera. It is not the original film's cast: give every project its own figure. A girl with a red bow and a black cat on a broom reads as a famous film character, so leave that combination out.

## What makes the look

Most results that miss it miss one of these.

1. **Cool world, warm figure.** Sky, sea and shade stay blue to violet. The figure carries the saturated reds, ochres and creams, and keeps the same colours in every scene; only the light on it changes.
2. **Shade has a colour.** Cloud undersides are blue-grey by day and lilac in the evening, night is violet-blue. Nothing falls to black or to neutral grey.
3. **Clouds are bodies.** Flat base, round heads on round heads, sharp creases between them, one sunlit side. Three colours per scene: lit, side, base. Soft fog balls and noise wisps are the usual mistake.
4. **Distance is haze in the sky's own colour.** Far things go towards the colour at the horizon, lighter and flatter, never grey.
5. **The sun stands ahead, high left or right.** It backlights the figure, so a thin rim of the background's light creeps round its edge. The glow round the sun runs out softly, with no visible disc edge.
6. **Speed is seen in the blur.** Motion blur comes from real movement, plus a smear outwards from the point flown to. A calm disc round the figure stays sharp. No drawn speed lines.
7. **Wide lens, low or high, never in between.** 70 degrees vertical. Either 2 to 6 m over the ground or far above the clouds.
8. **Something in every depth.** Near, middle and far ground each hold real things. Large smooth areas are allowed only in sky and inside clouds.
9. **The world plays along.** The figure and a small companion notice things, touch them, and something answers. This is where the charm comes from.
10. **Calm finish.** A little bloom, a light vignette, film tone curve, almost no grain. The colours come from the scene, not from a filter on top.

## Steps

1. **Fix the scene.** Take the closest card in `references/scenes.md`: palette, sun, haze, lens, grade. Change one thing at a time from there. For a place that has no card, mix two and keep the rule "cool world, warm figure".
2. **Pick the route.**
   - *Web page or rendered film:* copy `assets/starter.html` and work in the copy. It is one file without libraries and already has the sky, clouds, sea, meadow, a placeholder figure and the whole finish. Change `SCENES`, then `HERO`, then the shaders.
   - *An existing three.js or other engine project:* read `references/recipes.md` and bring over the finish first (tone curve, blur, rim, bloom). That changes more than any model does.
   - *Image or video generator, or a style setting for another workflow:* use `references/prompts.md`.
3. **Replace the placeholder figure** with the project's own: smooth, clay-like, two or three big colours, one loose thing that streams behind (scarf, ribbon, coat). Keep it on its own layer so that the world's blur never touches it.
4. **Plan the whimsy, also when nobody asks for it.** Read `references/whimsy.md`. By default give the figure a companion and each place one small moment: look, reach, contact, answer, afterglow. Name the planned moments to the user in a line or two. For a single picture, choose one moment and show it at contact or just after. Leave this out only for a plain background or if the user wants it calm.
5. **Look at pictures early.** Draw one still per scene and compare it with `assets/preview.jpg` and the ten points above.
6. **Measure, then judge by eye.**

```
node scripts/shoot.mjs <page.html> <out> day:120 above:120 meadow:100-189     # needs Playwright with Chromium
python3 scripts/check_look.py <out>/day_00120.png --scene day                   # needs numpy, Pillow
```

`check_look.py` marks thin detail, empty ground, black or grey shade, a figure that does not stand out, and colours far from the card. Its limits were set on stills of the film. The inside of a cloud is thin there too, so a mark is a reason to look, not a fault.

For a longer film without cuts, use the `one-take-flight` skill as well if it is installed.

## Rules for the code

- **Every picture is a pure function of its frame number.** No state from frame to frame, no `Math.random()` without a seed. Any frame can then be drawn alone, in any order, and a film can be rendered on several machines.
- **Write colours as they should appear on screen** and undo the tone curve in the shader (`D()` in the starter). Otherwise every palette drifts once the curve is applied.
- **Use that only for surfaces.** A lamp, a sun or a glint is a light: plain linear colour times a strength. Undoing the curve on a near-white sun turns it orange.
- **Let fine detail fade to its mean** before it gets smaller than a pixel, or smaller than what passes in one frame. Otherwise it flickers in motion although the still looks fine.
- **Check in motion.** A still hides flashing glints, popping and a camera that sinks into the ground. Draw at least 60 frames in a row and watch them.

## Files

- `references/scenes.md`: nine scene cards with colours, sun, lens and grade numbers
- `references/whimsy.md`: companion, playful moments and how to time them
- `references/recipes.md`: how each part is made, and the order of the finish
- `references/prompts.md`: wording for image and video generators
- `assets/starter.html`: working page with five scenes (`?scene=above&frame=120` holds one picture, `&q=1` for full resolution)
- `assets/preview.jpg`: what the starter draws
- `scripts/shoot.mjs`, `scripts/check_look.py`: draw and measure

Source of the look: the 3D version of [Magic-Girl](https://github.com/oscoDOTblog/Magic-Girl), whose README points to drgoldenpants/Magic-Girl for its other versions. The starter and scripts are written from scratch; the scene numbers were read from that project's stills and settings.
