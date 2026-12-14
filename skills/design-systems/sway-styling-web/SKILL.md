---
name: sway-styling-web
description: "Style web applications using the dtp-tunes visual system. Use for Sway styling, a dtp-tunes-inspired look, or implementation of its palette, typography, responsive layouts, and component styling."
---

# Sway Styling for Web

Apply the visual language of dtp-tunes to the host app. Work through its existing theme, components, and page layouts. For a new app, use the bundled, framework-neutral CSS as a starting point.

## Visual signature

- **Quiet surfaces.** Start with near-black charcoal or the system-light equivalent. Separate canvas, panel, input, and hover surfaces by tone. Use fine dividers and reserve pronounced shadows for artwork and floating surfaces.
- **One saturated accent.** Hot pink is the default. Put the accent on the main action, current selection, active playback, or determinate progress. Use the scheme-aware accent text token for small colored text and the soft tint for selected wells.
- **Compact system typography.** Use a 24px bold page title, 18px semibold section titles, 14px primary labels, and 12px secondary metadata. Give entity titles more space. Keep all caps for short type labels.
- **A consistent shape hierarchy.** Use modestly rounded rows and inputs, more rounded cards and overlays, pill buttons and chips, square collection art, and circular portraits. Keep art, rather than ornamental UI, the dominant visual element on browse pages.
- **A steady frame.** Use the desktop rail and mobile bottom nav for multi-route products. Adapt grids to usable content width, keep comparable rows aligned, and let detail layouts stack naturally on smaller screens.

## Apply to the project

1. Map the palette and scale into the project’s theme. Start with [visual foundations](references/foundations.md) and [CSS tokens](assets/sway-tokens.css).
2. Match the screen to a [layout recipe](references/layouts.md), then style the states and variants in [component recipes](references/components.md). Use [starter component CSS](assets/sway-components.css) or implement the same roles in the host primitives. The [style sample](assets/sway-style-sample.html) shows the bundled CSS in use.
3. Keep the existing product scope and semantics. Consult the [interaction reference](references/interaction.md) when the request includes search, collections, playback, uploads, or background work.
4. Inspect the result at narrow and wide widths and in each supported scheme. Check long labels, missing artwork, focus, selected and disabled controls, and loading, empty, and error states that the requested screen exposes.
