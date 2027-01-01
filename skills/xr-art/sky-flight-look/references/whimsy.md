# Whimsy

Without this layer the look is a handsome landscape flight. The charm of the film comes from a small traveller and a companion who keep noticing things, and from a world that answers them.

## How much

| Level | What it means | When |
|---|---|---|
| quiet | the companion looks at things, loose parts live, no events | calm backgrounds, product pages |
| **playful** (default) | one touch or encounter per place | films, shorts, story pages |
| magical | playful, plus one real spell or impossible thing in the whole piece | when the story wants it |

Use *playful* unless the user says otherwise. Tell them in one line which moments were planned, so they can swap them.

## Five sources

1. **A companion with its own mind.** A small animal or creature that is not steered by the story. It glances about, holds each look for one to three seconds, then turns quickly. It notices things before the traveller does, and it is brave one moment and flat with its ears back the next.
2. **Touch.** A hand, wing or tail meets the world in passing, and the thing answers.
3. **Someone waves back.** A passing creature or machine gives one friendly sign: a gull alongside, a thumbs up, a light switched on.
4. **Big beside small.** A tiny traveller next to an airliner, a liner, a great wave, and quite at ease there.
5. **Ordinary magic.** One thing breaks the rules and is treated as normal. Magic has a cause and a path: a finger draws it, it lights up in order, it ends.

## The shape of a moment

**Look, reach, contact, answer, afterglow.**

1. *Look:* the eyes find it first, then the head, then the body.
2. *Reach:* the hand leaves late and goes in a curve.
3. *Contact:* short, and seen clearly. Nothing else happens in the picture then.
4. *Answer:* the thing does something of its own. It bends and springs back, rings, lights up, splashes, takes fright.
5. *Afterglow:* something stays for a second or two: petals whirling, a line of foam, a look back.

Count two to four seconds for all of it. If the answer is missing, it reads as a collision or as nothing at all.

## Moments by place

From the film:

| Place | Moment |
|---|---|
| Farm | the companion gallops up, leaps on, the craft dips under it; rings of wind run out through the grass, petals rise, one held breath, then off |
| Glowing wood | a tap on a lantern flower, and it lights up; the companion swats at a firefly |
| Flowers | a hand runs through the heads, they bend and spring back; the companion snaps at a petal |
| Cliff edge | sits up, looks down, hangs still for a moment, then lets go |
| Sea | fingertips draw a line of foam; a dolphin leaps twice and is stroked the second time |
| Rain | the companion shakes the drops off, twice |
| Clouds | a hand cuts a furrow into a cloud; a long stretch in the evening sun, eyes shut |
| City | a bunch of balloons taken along for a while and let go; a cheeky gull shooed away |
| Race | a letter handed to a driver at full speed, thumbs up |
| Fireworks | a slow circle drawn with one finger, signs light up along it, and the sparks obey |
| End | the world goes dark, the companion jumps from place to place, and each landing writes one letter of the title |

Use these as patterns, not as a list to copy. To invent one for a new place, ask: *What here would a child want to touch? What would it do back? What would the companion make of it?*

More in the same spirit: a wind chime rung in passing; a kite that follows for a while; a lighthouse that winks; a snowman's hat borrowed and returned; lanterns that drift up and nod; a whale's breath that lifts the traveller; washing on a line that waves.

## The companion

Invent one that suits the figure: a robin, a wind-up mouse, a paper fox, a small round cloud, a hedgehog in goggles. The film's black cat belongs to the film.

- Parts follow each other: eyes, head, chest, hip, tail.
- Small things happen at their own times: an ear turns, a blink, a paw is set anew.
- Wide pupils in the dark, slits in the sun.
- It braces before a dive, leans with the bends and looks back at what has passed.
- At most one clear move per place. Small movements, so it never hides the figure.
- No turn in under eight frames at 30 per second, or it looks as if frames were missing.

## Keep it light

- **One moment at a time**, with calm flight between. A moment every 10 to 20 seconds is plenty.
- **Played straight.** No winking at the viewer, no cartoon stretch, no sound-effect stars. The world is real and the delight is in it.
- **Weight stays true.** The craft dips under a landing, cloth and hair answer late, drops fall at their own pace.
- **Invent names and signs.** Ships, shops and cars get made-up ones, a little funny if they can be read at all.
- **Warm little lights** in cool places: a lit window, a lamp, smoke from a chimney.
- **End softly.** The last moment belongs to the two of them, not to the landscape.

## In code

Each moment is a small function of the frame: start, contact and end frame, one curve for the reach, one for the answer. Draw hand, companion and thing in the figure's layer, so they cover each other correctly and stay sharp. Loose parts are springs worked out from the frames before, never from stored state.

`assets/starter.html` has the world and a placeholder figure. It has no companion and no moments yet, so build them for the project.
