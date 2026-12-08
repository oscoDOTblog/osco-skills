# Interaction reference

Use these patterns when implementing the corresponding behaviors in addition to styling.

## Navigation and collections

- For global search, use one field with a shareable query in the URL. Submit from elsewhere to enter results. On the results view, use a short debounce (about 250ms) and replace query history for typing. Synchronize input with navigation and ignore stale results. Distinguish blank query, loading, no matches, and error.
- Keep a local filter inside its collection. Adapt sortable columns to compact labeled sort controls on a phone. Mark the active route with `aria-current` and use appropriate semantics for selected or pressed views.
- Use the same handlers for a row’s visible overflow and optional context menu. Keep menus reachable by touch and keyboard, and use the host’s menu primitives for focus, Arrow keys and Escape. Use a labeled, accessible dialog primitive for modal focus containment and return.
- For collection pickers, show artwork, names, counts, already-present state and optional search and inline creation. Keep ordering accessible via keyboard or explicit up/down actions. Use stable entry keys with duplicates, announce movement, keep related metadata in sync, and recover the prior order if a save fails.
- For media products, mount one playback controller and queue above route boundaries. All visual controls share the same item and progress. Row play starts at the selected position in its current list. Keep playback across routes and avoid applying shortcuts in inputs, focused controls, or other overlays.

## Forms, uploads and background work

- Provide an explicit route back to input method selection. Reveal review details after successful load, invalidate them after editing the source, and preview files and editable metadata before committing. Keep edited values through recoverable errors.
- Show save/discard controls when a long editor has unsaved changes. Give a specific blocking message. Account for partial saves by updating what succeeded and retaining unsaved fields. Confirm destructive changes with the affected name and consequence.
- Prevent repeated submissions while pending. Link durable work to a job or review view and show named states, determinate progress when available, and valid actions such as review, cancel, retry, and remove. Stop polling when it no longer serves the view.
- Keep corrections or skips available during review. On completion summarize outcomes, carry through any partial failures, and link to results when useful. Use dismissible live-region toasts for short successes and persistent feedback for unresolved issues.

See `web/src/components/layout/TopBar.tsx`, `web/src/components/music/SaveToPlaylistDialog.tsx`, `web/src/components/player/`, and the Add Music, Import Playlist, and metadata editor routes under `web/src/app/(main)/`.
