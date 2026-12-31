# Production on your own computer

Nothing here needs a video service or a paid API. Python and Chrome draw the pictures, FFmpeg joins them, and Blender or Three.js
is optional for 3D.

## Where a shot's picture comes from
`film.py` uses the first of these that exists. `render-queue.csv` shows which one each shot has now.

| Source | Good for | Follows the style |
|---|---|---|
| Approved take: a clip or still made elsewhere | 3D renders, illustrations, licensed footage | No |
| `scenes.js` | Anything with the host or a real idea in it | Yes |
| `scene` template in `episode.json` | Titles, dates, comparisons and simple diagrams | Yes |
| A card with the shot's brief | Watching the cut before it is drawn | Yes |

## Templates
Add `scene` to a shot. All five work in every style, and `skate.py check` reports text that is too long.

| `template` | Fields | Shows |
|---|---|---|
| `title` | `title`, optional `subtitle` | A big title and a rolling board |
| `comparison` | `title`, `left`, `right`, optional `subtitle` | Two wheels with labels |
| `timeline` | `title`, 2-4 `items` with `label` and `detail`, optional `subtitle` | Dates that appear one by one |
| `board-profile` | `title`, optional `subtitle` | Deck, trucks and wheels, labeled |
| `pool-profile` | `title`, optional `subtitle` | A cross-section of a pool and a line through it |

```json
{"template":"comparison","title":"Two kinds of wheel","left":"Clay","right":"Polyurethane","subtitle":"Illustration, not to scale"}
```

They are simple drawings, not evidence, and they do not show how a trick works. The words still need a source like any other claim.

`skate.py sketch 002 1` draws a template as a plain SVG with nothing installed, in the `native_palette` colors from `series.json`.
`--video` turns it into a silent clip, which needs an FFmpeg with librsvg and libx264. The sketch does not follow the animation style.

## Takes made elsewhere
1. Give the maker `visual-plan.md` and `render-plan.json`, which has the exact start and end of each shot. Record the voice first.
2. `skate.py file 002 3 clip.mp4` copies it into `clips/` as the next take. Older takes are kept.
3. Look at it, then `skate.py approve 002 3 1`. Only an approved take reaches the film.

Takes fill the 9:16 frame and are cropped at the edges, so portrait works best. A clip's own sound is left out, and its last picture is
held if it is too short. A still gets a slow push in. If you change the shot's route later, `check` asks for a new take.

## Reference art
List shared drawings, rigs and locations under `ingredients`, each with an `image_prompt` and either `file` (in the episode) or
`shared_file` (in the series, such as `shared-ingredients/van_v1.png`). `{host}` in a prompt becomes the host's description. Set
`approved: true` once the user accepts the file. To change it, save `_v2` and approve that. `ready` stops while a reference that a shot uses
is missing or not approved.

## Older episodes
`animation` still works and means `motion-2d`. A `video` route is an error, because someone has to decide what replaces it. A
`series.json` whose `style` is a sentence still works, and `check` says where to move it.

## Roadmap
| Phase | Result | State |
|---|---|---|
| 0 | Approved host, palette, voice and default style | Yours to approve |
| 1 | Templates and a scene library | Done: five templates, four styles, the host, a 3D pool |
| 2 | One complete pilot, sourced, voiced and approved | The example is a full draft to judge by |
| 3 | More reusable parts: props, places, poses, camera moves | Grows with each episode |
| 4 | One command from approved shots to the finished film | Done: `film.py render` |
| 5 | Checked 3D board and rider for ollies, manuals and kickflips | Not started. The pool has riders, but no tricks |
| 6 | Batches of five different stories, with results fed back | After the pilot |

Do not build a large 3D library before the pilot is finished.
