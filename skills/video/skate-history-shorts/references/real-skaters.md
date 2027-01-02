# Real skaters

When a story is about real, named skaters, draw them rather than the host. Each one gets their own character sheet, which the user approves once,
and the host stays out of that episode. The narrator still tells the story.

Use this for the people the story is about: the skater at the contest, the inventor on the board. Everyone else real, such as a judge, a parent or
a company owner, is still named in the narration and never drawn.

## One sheet per skater and era

A skater looks different at 14 and at 31, so the id includes the era: `tony-hawk-1999`, `tony-hawk-1985`. The sheet belongs to the series, so later
episodes reuse it.

```bash
python3 SKILL/scripts/skate.py skater tony-hawk-1999 --name "Tony Hawk" --era "1999 X Games"
python3 SKILL/scripts/skate.py new the-900 --format impossible-attempt --title "..." --skater tony-hawk-1999
```

`skater` adds an entry to `skaters` in `series.json`. Fill it in:

```json
"tony-hawk-1999": {
  "name": "Tony Hawk", "era": "1999 X Games",
  "description": "tall and lanky, short brown hair under a plain helmet, knee and elbow pads, baggy shirt, plain vert board",
  "stance": "goofy",
  "sources": [{"title": "Photo page or footage the look is based on", "url": "https://..."}],
  "approved": false
}
```

`new --skater` lists the id in the episode's `skaters` and adds the name to `real_people`.

## What to base the look on

Open photos and footage from that exact event or year, and list them in `sources`. Take only what identifies the skater in that moment:

- build and height, hair, skin tone
- stance (regular or goofy), the way they ride, and their signature trick if the story has one
- era-correct gear: helmet, pads, shoe type, board shape and wheels
- plain clothing colours

Leave out:

- traced photos, or the pose and framing of a famous photograph
- sponsor logos, board graphics, pro-model art and brand marks. Draw a plain board and plain clothes
- a realistic, portrait-accurate face. Draw the face at the same level of simplification as the host. The narration, the era and the gear tell the
  viewer who it is

## Draw the sheet

Draw each skater in the series' `cast.js` the same way as the host (`host-guide.md`): a function whose origin is between the feet, that a scene can
pose. Add an entry to `SHEETS` with the same id as `series.json`:

```js
function hawk99(o={}){ /* posable, like the host */ }
const SHEETS={host:..., 'tony-hawk-1999':()=>{at(420,1400,0,1.6,()=>hawk99({}));at(1120,1400,0,1.6,()=>hawk99({ride:1}))}};
```

The sheet shows them standing, riding in their own stance, doing what this episode needs, and three or four expressions. Run `film.py sheet`, look at
`reference/<id>.png`, then show it to the user next to the sources. Set `approved: true` in `series.json` only once they agree. `skate.py ready` waits
for that, and for the picture.

## In the scenes

- **Show only what the sources say happened.** The trick, the number of attempts and the outcome follow the claims. Get the motion right or use a
  diagram.
- **Never give them invented words.** No speech bubbles, no lip-sync to lines they did not say. A real quote can go on a card with its source named.
- **Label reconstructions.** Scenes of a real moment carry "Illustrated reconstruction".
- **Keep their dignity.** No mocking exaggeration, no injuries in detail, and no worst moments of living people (see the rules in `SKILL.md`).
- **No endorsement.** Do not use a real skater in the channel's intro, outro, branding or thumbnails in a way that suggests they are part of it or
  back it.
- **Never generate them.** Real skaters are drawn in code only. Google Flow and other image or video models do not get their names, photos or sheets,
  and `clips.py` refuses prompts that name them. Shots with generated footage show places, objects and crowds instead.

`skate.py check` lets a shot's description name a skater who is listed under the episode's `skaters`. It still stops any other real name, and any
real name in a generated-art prompt. It warns when the host appears in a real-skater episode.

## Rights

A stylized portrait of a public figure, in a factual and sourced piece, is common practice, but it is not legal advice. If the user wants to sell
merchandise, run ads built around a skater, or make them a recurring character, tell them to ask the skater first.
