# Layout recipes

## Application frame

Use this geometry when the app has persistent navigation or media controls. The main content scrolls under the top bar. The player and mobile navigation occupy their own rows below it.

| Element | Reference geometry | Styling |
| --- | --- | --- |
| Desktop rail | 256px wide, 12px padding | Base canvas and a subtle right divider. 20px bold accent wordmark. |
| Rail destination | 12px inline and 8px block padding, 12px icon gap | 8px radius. Secondary rest text, hover surface on hover, elevated-2 and primary text for current route. |
| Top bar | 56px tall at narrow widths, then 64px, 16px inline padding | Slightly translucent base, bottom divider, optional blur. Search and account controls stay on one row. |
| Global search | About 36–40px high, up to 448px wide | Full-radius elevated-2 well, 16px search icon, 8px gap. Use a label even when it is visually hidden. |
| Mobile nav | 56px plus device safe area | Elevated, top divider, equal-width destinations with 22px icon over 12px label. Current icon and label take accent text. |
| Content | 16px inline and 20px block padding narrow, 24px wide | Use min-size constraints on the main flex child so route content can scroll without widening the shell. |
| Persistent footer | 64px narrow, then 80px | Elevated and separated by a fine top rule. Desktop bar spans the rail and main column. |

The source switches from mobile nav to a rail around 768px. Use a host breakpoint when the product’s labels or rail width need more room. At narrow or short sizes, reserve space for persistent UI, use safe-area padding on the outer bottom bar, and keep the last row usable. On an isolated form, use a normal page frame with the same canvas and surface roles.

## Browse, search and library

- Put the first section close to the page title. Alternate artwork grids and compact lists by entity type. Group mixed search results with section titles and omit empty groups. A lightweight library switcher uses a fine baseline and 2px accent underline under the active label.
- The source grid is 2, 3, 4, then 6 columns with 16px gutters. The starter uses container thresholds of 36, 48, and 64rem so cards have room with a rail present. Use the same wrapper and columns for skeletons. A two-column grid should still leave readable titles at 320px.
- Browse tiles use 16px padding, 12px outer radius, 12px art-to-title spacing, square cover wells, and a 14px title plus 12px secondary line. At the narrowest widths use 12px tile padding. The outer panel sits on elevated and lifts by one surface on hover or focus.
- Fill a square art well with a cover crop and 8px corners. Use a circle for people. Playlist art uses one full cover, a vertical split for two or three available covers, or a 2×2 mosaic for four. Use a centered domain icon in an elevated-2 well for missing art. Feed real product artwork to the pattern where available.

## Detail and dense list

- **Album or collection detail.** Use an artwork and metadata column of about 17–22rem beside the collection on wide screens, with a 40px gap. The source keeps that column sticky 24px below the scroll container top. Stack and center the artwork and identity on narrow screens, with cover width up to 224px on phones and 320px on tablets. Use a 16px crop and strong artwork shadow. Keep the title large, the metadata in one or two short lines, and the primary action first in a wrapping action row.
- **People and playlist details.** Use a roughly 160px portrait on wide screens or a 112–160px playlist square. Pair it with a short type label where needed, 30–36px display name, compact count or duration, and the action cluster. Stack on narrow screens when the identity label would be squeezed.
- **Dense rows.** Start with a `2rem minmax(0, 1fr) auto` grid, 12px inline and 8px block padding, 12–16px gaps, and 8px corners. Add optional 40px cover art beside the two-line name block. Keep index, playback, or drag at left and tabular duration and actions at right. Use 14px medium title and 12px secondary line. At larger widths add album, artist, date/year and duration columns as appropriate. Share the column grid between header and rows.
- **Row states.** Keep the resting row flat. Use the hover surface on hover and focus-within. Use accent text with a play/pause or current indicator for the active row. Keep the trailing slot width stable when swapping duration for an overflow control. Move optional details below the title on narrow screens and leave overflow actions accessible.

## Tasks and persistent media

- **Form or upload page.** Use a centered `48rem` maximum content width with a 30px title. Use up to `56rem` for queues, review, and editors. Put a pair of 16px-radius, 24px-padded method cards in a two-column grid when there is room. The reference cards are at least 208px high with 48px icon wells. Drop to one column on a phone. Use a dashed, elevated panel for a native file/folder chooser, with one solid pill and a quieter alternative.
- **Settings.** Separate major sections with a full-width fine divider and 24–40px vertical spacing. Use small elevated rows for accounts and keys. Group editor metadata in a bordered panel and the dense rows below it. For unsaved changes, the reference editor uses a sticky, elevated 12px-radius footer with an accent-tinted edge, status text, and a compact action group.
- **Sign-in.** Center a card about 384px wide with `32px` padding, 16px radius, and a deeper shadow. Use a 56px soft-accent icon well, a 24px title, and a full-width 48px primary submit below the fields. Keep the form reachable on short screens and with the keyboard open.
- **Desktop player.** Use a three-zone footer with cover and title at left, transport and seek in the middle, and compact extras at right. Artwork is about 56px square. Main transport is an inverse foreground/base circular button. Shuffle, repeat, and saved states use accent text where active.
- **Mobile player.** Use a 48px cover, title and secondary line, inverse play/pause and a compact next button. A 2px accent progress stripe runs across the top. In the expanded player use a full base canvas, up to 384px square artwork, a centered title, a full-width seek line, and a prominent 64px transport button. Let the layout scroll or shrink in short landscape viewports.

## Source anchors

See `web/src/components/layout/`, `web/src/components/music/{AlbumCard,ArtistCard,PlaylistCover,SongRow,LibrarySongs}.tsx`, `web/src/components/player/{BottomPlayer,NowPlayingSheet}.tsx`, and `web/src/app/(main)/`. The Add Music, metadata editor, and sign-in pages provide the form layouts.
