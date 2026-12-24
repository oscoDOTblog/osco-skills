---
name: manga-arcade-web
description: "Style game menus, HUDs and web pages like a manga arcade racer: slanted paper plates, thick ink borders, hard drop shadows, heavy italic capitals and an orange-to-yellow selected bar. Use for a manga, comic or retro arcade interface, a racing game menu, or a HUD with speed, score and boost meters. Not for quiet dashboards or 3D scene styling."
---

# Manga Arcade for Web

Apply a loud, inked arcade look with [manga-arcade.css](assets/manga-arcade.css). It has no framework dependencies. See the [sample](assets/sample.html) ([preview](assets/preview.jpg)).

The look is informed by the menus of [Touge Sakura](https://github.com/ketan-ux/Initial-D) by ketan-ux (marked MIT in its package.json), with new CSS. Use the host project's own names, logo and artwork.

## Visual signature

- **Slanted plates.** Buttons are paper-white parallelograms leaning 12°, with a 3px ink border and a hard 5px shadow. The shape leans, while the text keeps its normal italic so it stays readable.
- **One hot bar.** Orange-to-yellow marks the current choice or main action. Use one per group. Pair it with the arrow so it doesn't rely on color alone.
- **Heavy inked type.** Kanit 800 to 900 italic, in capitals, for titles, buttons and numbers. White titles get a thick ink outline. Set sentences in regular Kanit with normal capitalization.
- **Comic cards.** Dark violet panels with a paper frame, faint halftone dots and a hard shadow. No rounded corners, blur or glow.
- **Cyan means focus.** Keep it for keyboard and gamepad focus only.
- **One burst per screen,** behind a logo or a result such as "New record".

## Apply it

1. Add `class="manga"` to a wrapper and map the host's components to the `ma-` classes: `ma-plate`, `ma-menu`, `ma-card`, `ma-tag`, `ma-meter`, `ma-number`, `ma-title` and `ma-burst`.
2. Self-host Kanit (open license, available as `@fontsource/kanit`) in 400, 800 italic and 900 italic. The sample loads it from a CDN for convenience.
3. Mark the current item with `aria-current`, `aria-pressed`, `aria-selected` or `aria-checked`. The selected style follows from it. Use `is-primary` for a main action.
4. Leave 10px or more between plates for the slant, shadow and focus ring, and don't clip them with `overflow: hidden`.
5. Over moving 3D, keep the HUD to the corners and the center clear. Show speed largest and update numbers no more than about 10 times a second.

## In VR

HTML and CSS don't appear inside a headset. Draw the same plates on a canvas texture or rebuild them in the engine's UI system. Simplify them: thicker borders, fewer words, no halftone, and text at least 1.5° tall in the player's view. Whether IWSDK's panels can draw slanted shapes hasn't been checked, so fall back to square plates with the same colors.

## Check

1. Tab through every control. Focus must be visible on paper, orange and dark areas.
2. Try long labels, a 390px wide screen and 200% text size.
3. Check disabled, selected and pressed states side by side.
4. Turn on reduced motion and high contrast. Both are handled in the CSS, so make sure host styles don't undo them.
