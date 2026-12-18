---
name: build-xr-worlds
description: Design or implement procedural environments, terrain, stable prop scattering, vegetation, instancing, streaming, LOD transitions and shader detail for Three.js, IWSDK or WebXR. Use when expanding a game world or dressing an existing traversal route while preserving gameplay.
---

# Build XR Worlds

1. Inspect the target project, installed engine version, world axes, update loop, physics, asset loaders and test commands. Preserve the current movement model, rail targets, player envelope and hand reach unless changes are requested. In standalone work, specify the assumed camera, units and controls.
2. Build one representative segment first. Map the route and critical views. For skating, reserve entry tangents, landing zones, turn sightlines and recovery space. For a checkpoint, keep hand sweeps, faces and counter items legible. For a shooter, test sightlines at each cover height. Choose one landmark to orient the player.
3. Establish one authoritative world-space surface for ground placement and physics. Keep interactive geometry and collision paths independent of cosmetic detail. For rolling terrain use continuous sampling across tile seams, match the road profile to wheel contact, and update only exposed strips where practical.
4. Read references/placement.md for the bundled deterministic cell sampler, its limitations and renderer integration. Use scripts/cells.mjs or the project's equivalent. Place repeated decor with stable per-slot seeds. Vary silhouette, yaw, tint and spacing deliberately. Keep landmark and gameplay placement authored. Exclude obstacles using the full scaled footprint. Pool cells, cap work per frame and warm the visible region first.
5. Draw shared static assets in spatial batches. Use simpler silhouettes at distance, then sparse impostors or haze when useful. Tune transitions from projected size and actual riding speed. Keep a distance margin to prevent switching back and forth. Preserve one level across both eyes. Test optional wind, contact shading, water reflections and color grading separately. Start with a single light and baked detail for constrained headsets.
6. Run the project tests and a repeatable route in both directions. Verify deterministic placement, clear lanes, seams, pop-in, reset, cell recycling, interaction accuracy and memory. Compare baseline and updated timings on the same path. Use audit-xr-glb for asset-level diagnosis when helpful. Identify desktop-only checks and any missing headset measurements.
7. Return the playable change or requested design, seed, tuning controls, route checks and remaining constraints. Keep generation settings with the project. Use build-xr-assets for missing original models when available.
