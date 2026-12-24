---
name: make-quest-dlc-art
description: Make and check the store images for a Meta Quest add-on or DLC pack, including the transparent logo, icon, landscape, square, portrait and mini landscape covers, hero cover and trailer cover. Use for Meta Horizon Store art, Developer Dashboard asset uploads, resizing key art to Meta's sizes, or images rejected in store review. Also works for a base app's store art. Not for in-game models, screenshots, editing a trailer, or setting up purchases.
---

# Make Quest DLC Art

Turn one background, one cutout and one logo into the eight images Meta asks for, at the exact sizes and formats.

![Example set for a made-up game](assets/preview.jpg)

| File | Size | Where it goes |
| --- | --- | --- |
| `logo.png` | 360 x 360 to 9000 x 1440, transparent | Logo |
| `icon.png` | 512 x 512 | Icon |
| `cover-landscape.png` | 2560 x 1440 | Cover art, Landscape |
| `cover-square.png` | 1440 x 1440 | Cover art, Square |
| `cover-portrait.png` | 1008 x 1440 | Cover art, Portrait |
| `cover-mini-landscape.png` | 1080 x 360 | Cover art, Mini landscape |
| `hero.png` | 3000 x 900 | PDP art, Hero cover |
| `trailer-cover.png` | 2560 x 1440 | Trailer, Cover image |

The logo is a 32-bit PNG and the rest are 24-bit. The dashboard labels the logo 24-bit too, but transparency needs the extra channel and Meta's guidelines say 32-bit. Set SKILL to this directory. The script needs Python 3.9+ and Pillow 10.4+.

## 1. Settle what the art must say

- **Is it shown in the store?** Only add-ons with **Show in Store** turned on get their own listing. If it's off, ask before making the full set.
- **Exact names.** Get the app title and the add-on name as typed in the dashboard. Match spelling, spacing and accents.
- **What's in the pack.** Show things the buyer really gets. Read the project or ask. Don't invent items.
- **The app's current art.** Find its logo file, covers and icon in the project, or ask for them. Never redraw or retype an existing logo.
- **The upload form.** If the user pasted or can show it, compare it with the table above. Meta changes these sizes. If one differs, follow the form and update `ASSETS` in the script and [store-specs.md](references/store-specs.md).

Read [store-specs.md](references/store-specs.md) before choosing any wording for the images.

## 2. Pick one idea

Keep the app's logo, rendering style and main character or object. Change the place, light or palette to what's new in the pack. At thumbnail size, a player should see that it's the same game and a different pack.

Choose one focal subject with a clear outline. One subject survives the crop from 10:3 to 7:10, and a crowd doesn't.

## 3. Make three layers

| Layer | What to make |
| --- | --- |
| Background | The pack's setting, 3840 x 2160 or larger. Keep the middle calm and put nothing essential near the edges |
| Focal | The subject alone as a transparent PNG, about 2000px tall |
| Logo | The app logo with the pack name under it, transparent, 1800px wide or more |

Use the best source available, in this order:

1. **Layered key art** the user already has.
2. **Renders from the game's own models.** Render the setting and the subject separately, the subject on a transparent background. This keeps the art honest and on style.
3. **An image generator**, if the session has one. Attach the app's art as a reference. Ask for no text, letters, logos, borders or interface, because generators misspell titles. Generate the setting and the subject separately.

If none of these is possible, say what's missing. Don't pass off placeholder shapes as finished store art. Use only art and fonts the user has the rights to.

Add the pack name with a real font, so the spelling is exact:

```sh
python3 "$SKILL/scripts/dlc_art.py" lockup --logo art/app-logo.png --name "Frozen Harbor" \
  --font art/Poppins-Bold.ttf --color "#7ff0e0" --outline "#14203c" --out art/lockup.png
```

The name stays smaller than the app title. That follows Meta's rule for covers.

## 4. Build the set

Write `dlc.json` next to the art. Paths are relative to it.

```json
{
  "background": "art/background.png",
  "focal": "art/focal.png",
  "logo": "art/lockup.png",
  "shade": 0.45,
  "shadeColor": "#061226",
  "assets": {
    "icon": { "focus": [0.4, 0.5] },
    "trailer-cover": { "background": "art/gameplay-frame.png", "focal": null }
  }
}
```

```sh
python3 "$SKILL/scripts/dlc_art.py" build dlc.json --out store
```

| Key | Does |
| --- | --- |
| `focus` | The point to keep when cropping the background, `[x, y]` from 0 to 1 |
| `shade`, `shadeColor` | A soft shadow behind the logo, from 0 to 1. Use a light color behind a dark logo |
| `focalBox`, `logoBox` | Under one image in `assets` only: the area to fit that layer in, as `[left, top, right, bottom]` fractions |

Any image can also replace `background`, `focal` or `logo`, or drop the last two with `null`. The icon has no logo by default, because small text can't be read there.

The script won't replace existing files without `--force`. Before using it, check that nobody has retouched those files by hand. `--only hero,icon` rebuilds part of the set.

## 5. Look at every image

A passing check covers size and format only. Open `store/review-sheet.jpg`, then each full-size PNG:

- The title and pack name are spelled exactly right, and the title is the largest text.
- The title is inside the pink guide and readable in the small versions.
- The logo doesn't hide the subject's face or main feature. Move either one with `logoBox` or `focalBox`.
- The logo reads on white, gray and black. If not, add an outline to the source art.
- The icon is recognizable at 64px and differs from the app's own icon.
- There are no cut edges, halos, stretched art or soft areas. Replace any layer the script reports as enlarged.

The pink guide is a cautious stand-in. Before submitting, compare the covers with Meta's own templates, linked in [store-specs.md](references/store-specs.md).

If someone retouches a file or makes one elsewhere, check the finished folder again:

```sh
python3 "$SKILL/scripts/dlc_art.py" check store --sheet store/review-sheet.jpg
```

## 6. Hand over

Return the eight PNGs, `dlc.json`, the source layers and the review sheet. Keep the sources out of the app's public or build folder. Say which art was generated, anything you couldn't check and which names the user should confirm. Leave uploading and submitting to the user unless they ask.

The form also asks for a trailer video and screenshots. Use [make-quest-trailer](https://github.com/oscoDOTblog/osco-skills/tree/main/skills/store-release/make-quest-trailer) and [take-quest-screenshots](https://github.com/oscoDOTblog/osco-skills/tree/main/skills/store-release/take-quest-screenshots) for those.
