---
name: web-3d-live-experience
description: "Plan and build the gameplay, multiplayer and live-data side of a browser 3D experience. Use for physics and character feel, player assists, realtime multiplayer, private rooms, live data feeds, quests, sharing, or deciding what happens after a launch event. Not for frame rate, download size or rendering cost."
---

# Web 3D Live Experience

Make a browser 3D game or live data page feel good to play, stay in sync, and give people a reason to stay and come back.

Patterns here are distilled from Shopify's BFCM 2026 skate game breakdown and generalized. Implementation notes are in [techniques](references/techniques.md). For frame time, draw calls and load size, use web-3d-perf-budget if it is available.

## 1. Settle the product decisions first

Write down the answers before building, because each one changes the architecture:

- What does a player do in the first 30 seconds, and what brings them back?
- Is it single-player, shared rooms, or one shared world? How many players per room?
- Which data is live, and how late can it be before it stops feeling live?
- Does the experience stay online after the event, and who pays for the servers?

Skip the sections below that don't apply.

## 2. Make movement feel good

- **Physics.** Rapier (WASM) with a capsule character collider. Tune the feel with someone who knows the real activity.
- **Assist the player.** Predict the trajectory and snap to a good landing or trigger the move automatically, so simple controls (WASD + Space, or touch) still feel skilled.
- **Budget time for feel, not only frame rate.** Bring in a specialist for the parts players judge by feel, such as physics tuning, audio, and level flow, and expect many iterations on the level.

## 3. Keep players and data in sync

- **Realtime multiplayer.** Send positions as unreliable datagrams (WebTransport) through a relay server, with a WebSocket fallback where WebTransport isn't supported. Interpolate remote players and send only what changed.
- **One-way live data.** Use server-sent events for a stream like live orders.
- **Publish a latency number for anything called live.** Set a target (for example, 95% of events on screen within a few seconds), measure it from the source event to the screen, and show it.

## 4. Give people a reason to stay and share

- **Give a data page a playable layer.** A game or hidden easter eggs around a dashboard keep people on it long enough to take in the data. Keep the data visible from inside the playable layer, for example on in-world screens.
- **Make the mode switch continuous.** Move between the data view and the playable view with a single animated transition in the same canvas, not a page load.
- **Build in reasons to share and return.** Private rooms with a share link, a few short quests or challenges, and collectibles tied to the event's name or brand. Small identity touches, such as country flags, are cheap and travel well.

## 5. Plan for after the event

If the experience may stay online, plan a mode that works without live data, and estimate the relay-server and hosting cost of keeping it up.

## 6. Check it before launch

1. Play the core loop on touch and keyboard, with someone who hasn't seen it before.
2. Test two or more real clients with added latency and packet loss. Remote players should move smoothly, and joins, scores and chat should all arrive.
3. Block WebTransport and confirm the WebSocket fallback works.
4. Drop and restore the connection mid-session, then stop the live feed. The page should recover or say the data is delayed.
5. Open a share link on a second device and confirm it joins the right room.
6. Report the measured latency against the target, and list anything that wasn't tested.
