# Component recipes

Use existing primitives and keep one set of style variants. The [starter CSS](../assets/sway-components.css) supplies public class names for frequently reused treatments. See the [style sample](../assets/sway-style-sample.html) for markup and combinations.

## Buttons and inputs

| Component | Rest style | Hover, focus or selected style |
| --- | --- | --- |
| Primary pill | Accent fill and dark ink, 600 weight | Button hover uses the lighter fill. Focus has an independent visible outline. |
| Secondary pill | Elevated-2 and primary text | Hover surface |
| Outline pill | Transparent with thin control border | Hover uses raised surface and stronger text edge. |
| Ghost | Transparent with secondary label | Hover surface and primary label |
| Destructive action | Outline and danger text for an exposed alternative | Soft danger surface on hover. Use an explicit action name. |
| Icon button | Circular, neutral icon, touch-size hit area | Hover surface, accent text for toggled state. |
| Text input/select | Approximately 44px high, 8px radius, elevated-2 fill and fine visible border | Accent text tone for focus border and an independent focus ring. Invalid state uses the danger border plus a message. |
| Chips and tabs | Filter chips are neutral pills. View tabs sit on a subtle baseline. | Selected chip has accent tint and a visible cue. Selected tab has a 2px accent underline. |

Use 32px, 40px, and 48px button heights for dense, default, and large actions. On coarse pointers increase the area of compact controls to reach roughly 44px. Keep input placeholders in secondary text. Use a visible label, small secondary hint, and inline error below. Place the spinner or status text inside the same button while saving. The disabled convention is reduced emphasis and the disabled attribute.

Use a 2px focus-visible outline with about 2px offset in the scheme-aware accent text tone. Avoid clipped focus rings in scrollable panels or art wells. Prefer short (about 150ms) transitions for state changes. For reduced motion, remove entrance translation and pulsing while preserving final states.

## Cards, trays and panels

- **Browse card.** Elevated rounded outer panel, a stronger artwork shadow inside, and neutral typography. A hover play affordance uses a 44px accent disc, dark icon, and slight rise. If a card navigates and also offers play, place the play button next to the link in the markup. Use a separate 32px overflow button on a translucent surface. Show it on touch and focus as well as hover.
- **Task panel.** Elevated with a fine border, 12–16px radius, and 16–24px padding. Use this for review forms and job cards. A soft-accent or soft-danger panel changes the surface only where a result or issue deserves emphasis. Use icon plus text for a state label. Keep grouped controls on the same baseline until they need to wrap.
- **Anchored menu.** Start at about 192px wide on an elevated surface with 8px corners, a subtle border, a floating shadow, and 4px block padding. Items use 12px inline and 8px block padding, 12px gap between icon and label, and a hover or focus surface. Position against the trigger with about a 4px gap. Keep the end edge in view.
- **Dialog or sheet.** Use a roughly 60% black scrim. Center a 512–672px panel on a wider screen. On mobile use the full available width against the bottom with 16px top corners and safe-area spacing for actions. Keep the heading and close in a divided header with roughly 20px inline and 16px block padding. Scroll the body inside bounded height, around 85–92dvh. Use primary/secondary pills in the footer when actions are present.
- **Full-screen sheet.** Keep its base surface opaque. Align the close control with the short 12px type label. Use the full-width body for the focused feature and reserve wider margins for layouts such as large artwork.

## Feedback and progress

| State | Treatment |
| --- | --- |
| Loading skeleton | Elevated-2 block cropped to the final shape. Group placeholders by the real grid/list geometry. Use a soft pulse when motion is allowed. |
| Loading in place | Neutral 14px copy or small spinner beside a relevant action. Keep surrounding layout steady. |
| Empty or no match | Center a 32–40px neutral icon, short 18px title, readable description, and a relevant action if available. Use relaxed vertical padding up to 80px. |
| Recoverable load error | Keep the empty-state geometry, add a danger icon and plain-language error, and use a quiet retry pill. |
| Inline error or success | Put the labeled state adjacent to the form, item, or job. Use themed foreground and a soft surface when it needs a panel. |
| Toast | Elevated 12px-radius panel, fine tone border, 14px label, 12–16px padding, strong floating shadow. Stack with 8px gaps and keep a dismiss control visible. Position above nav and media bars. |
| Progress | A 4–8px rounded track, accent fill for jobs, elapsed/count metadata beside it. Show a named indeterminate state while the total is unavailable. |
| Seek and volume | Thin 4px high-contrast fill with a 12px solid thumb. Use the scheme-aware slider fill against the quiet track. Keep native range semantics and a visible focus ring. |

## Starter classes

| Classes | Use |
| --- | --- |
| `sway-canvas`, `sway-page`, `sway-page-title`, `sway-section-title`, `sway-meta` | Opt-in canvas and page hierarchy |
| `sway-panel`, `sway-panel--selected` | Bordered task surface and soft selected state |
| `sway-button`, `sway-button--secondary`, `sway-button--outline`, `sway-button--ghost`, `sway-button--danger` | Default accent pill and style variants |
| `sway-button--small`, `sway-button--large`, `sway-icon-button`, `sway-field`, `sway-search`, `sway-chip`, `sway-tab` | Sizes and common controls |
| `sway-collection`, `sway-grid`, `sway-card`, `sway-art`, `sway-art--portrait` | Content-width collection grid and art/card recipes |
| `sway-row`, `sway-row__main`, `sway-row__value`, `sway-title` | Dense list with flexible copy and aligned numeric data |
| `sway-menu`, `sway-menu__item`, `sway-dialog`, `sway-dialog__header`, `sway-dialog__body` | Overlay surfaces. Connect them to the host’s menu/dialog behavior. |
| `sway-status`, `sway-status--success`, `sway-status--danger`, `sway-skeleton`, `sway-progress` | Status tags, loading shapes and native progress styling |

## Source anchors

See `web/src/components/ui/`, card and row components in `web/src/components/music/`, and `web/src/components/player/PlayerLyricsDialog.tsx`. The review and queue views in `web/src/app/(main)/add-music/` provide the reference job and progress treatments.
