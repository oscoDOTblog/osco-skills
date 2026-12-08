# Visual foundations

## Palette and surface hierarchy

Use [sway-tokens.css](../assets/sway-tokens.css) for the complete values and the per-accent overrides. The color relationships are more important than copying utility class names.

| Role | Dark | Light | Placement |
| --- | --- | --- | --- |
| Base | `#0a0a0c` | `#f7f5f7` | Canvas, rail, full-screen player |
| Elevated | `#121214` | `#ffffff` | Cards, player and nav, menus and dialogs |
| Elevated 2 | `#181819` | `#f0eef1` | Inputs, artwork wells, active desktop nav |
| Hover | `#1f1f22` | `#ece9ec` | Rows, quiet controls and surface transitions |
| Subtle border | `#232326` | `#e3e0e3` | Dividers and adjacent surface edges |
| Foreground | `#f5f5f7` | `#17161a` | Headings, labels, values |
| Secondary | `#a3a3ab` | `#55535c` | Body support, metadata, placeholders |
| Muted | `#6b6b73` | `#8b8892` | Decorative or redundant detail |
| Default accent | `#ff1493` | `#ff1493` | Primary fill, large indicator, selected accent mark |
| Default accent soft | `#2b0f1f` | `#fce4f1` | Tinted selection, icon well, callout |
| Default accent text | `#ff47ab` | `#a50c60` | Small accent text, focus outline, accessible icon |
| Slider fill | `#ffffff` | `#17161a` | Seek and volume tracks |

Use `--sway-accent-on-fill` on a vivid primary fill. The starter adds text-safe accent and status colors, a stronger control border, and soft status surfaces to support legibility. Reserve the subtle border for separation. Use the control border when the edge of a light or dark field needs to be visually identifiable. Carry semantic information with text, an icon or a shape as well as color.

The preset accent fills are Hot pink `#ff1493`, Green `#1db954`, Blue `#3b82f6`, Purple `#a855f7`, and Orange `#f97316`. The starter picks up system light mode and sets the native control scheme. To offer a color picker, set `data-accent` on the document root with a validated preset before first paint. Labeled pill swatches use a 16px color dot, thin outline, and check mark for the active choice. Persist only when the app offers this preference and use the app’s own storage key.

Use flat fills across the app. A translucent top bar or floating control can use a mild backdrop blur. Use the 20%-opaque shadow for cropped artwork and the deeper 35–45% shadows for flyouts and sheets. In light mode the same stacking order uses softer shadows. Keep the largest artwork and important overlays visually distinct from everyday panels.

## Scale

| Role | Size and weight | Treatment |
| --- | --- | --- |
| Entity title | 24px narrow, 30–36px wide, 700 | Tight line height around 1.1–1.2. Wrap when space runs out. |
| Page title | 24/32px, 700 | Primary text. Group closely with the description. |
| Section heading | 18/28px, 600 | Start 16px above a card grid. |
| Large option title | 20/28px, 600 | Use inside an intake or method selection panel. |
| Body and item title | 14/20px, 400–600 | Medium weight for row titles and semibold for card titles. |
| Metadata and field labels | 12/16px, 400–600 | Secondary text. Use tabular numerals for counts, times and sortable numbers. |
| Short entity type | 12/16px, 600 | Optional uppercase with about 0.04em tracking. |

Use the supplied native system sans stack. Match familiar platform letterforms and rendering. Use 4, 8, and 12px within control groups and 16, 20, 24, and 32px for panels and page rhythm. Start with 16px horizontal and 20px vertical page padding, then use 24px on wider screens. Group sections about 24–32px apart and use up to 40px for roomy home or settings pages.

| Radius | Common placement |
| --- | --- |
| 4–6px | Row thumbnails, playlist mosaic, skeleton bars |
| 8px | Inputs, compact rows, art crop, menus |
| 12px | Browse cards, bordered job cards, small toasts |
| 16px | Large cover, modal/sheet, prominent intake option |
| Full | Buttons, chips, avatars, progress tracks |

Use compact outline icons in the style of Lucide. Typical sizes are 14–16px in actions and metadata, 16–20px in helpers, 20–22px in navigation, and 32–48px in empty state or identity artwork. Use filled play/pause symbols where the control benefits from fast recognition. Keep icon size separate from its hit area.

## Integration

For plain CSS import or copy `sway-tokens.css` first. Add `sway-components.css` for opt-in class recipes. Apply `sway-canvas` to the app frame if it needs the starter’s canvas and font. Map semantic roles into existing controls when present.

For Tailwind CSS v4, keep variables at runtime and expose aliases with `@theme inline`. Extend this mapping with the tokens used by the target screen.

```css
@import "tailwindcss";
@import "./sway-tokens.css";

@theme inline {
  --color-bg-base: var(--sway-bg-base);
  --color-bg-elevated: var(--sway-bg-elevated);
  --color-bg-elevated-2: var(--sway-bg-elevated-2);
  --color-bg-hover: var(--sway-bg-hover);
  --color-border-subtle: var(--sway-border-subtle);
  --color-fg-primary: var(--sway-fg-primary);
  --color-fg-secondary: var(--sway-fg-secondary);
  --color-accent: var(--sway-accent);
  --color-accent-text: var(--sway-accent-text);
  --color-accent-soft: var(--sway-accent-soft);
  --color-accent-ink: var(--sway-accent-on-fill);
}
```

Use classes such as `bg-bg-elevated`, `text-fg-secondary`, and `bg-accent text-accent-ink`. When referencing the source, map its intended surface role to the shared token system, including on pages with one-off classes.

## Source anchors

See `web/src/app/globals.css`, `web/src/app/layout.tsx`, `web/src/lib/accent.ts`, and the appearance picker in `web/src/app/(main)/settings/page.tsx`. The checked-in CSS is the source for palette values.
