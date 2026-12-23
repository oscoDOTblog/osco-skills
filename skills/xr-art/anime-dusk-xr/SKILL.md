---
name: anime-dusk-xr
description: "Give a Three.js, WebXR or IWSDK scene an anime dusk look: violet mist, a peach sunset, an oversized moon, hard cel shading, pink edge light and ink lines on key objects. Use for a cel-shaded, anime or twilight world, or for a stylized look that avoids real-time lights on Quest. Not for photoreal scenes, daytime palettes or 2D menus."
---

# Anime Dusk for XR

Restyle a 3D scene with [anime-dusk.mjs](assets/anime-dusk.mjs), written for `WebGLRenderer`, which IWSDK also uses. It won't work with `WebGPURenderer`. The [demo](assets/demo.html) shows everything together ([preview](assets/preview.jpg)).

The look is informed by the anime mode of [Touge Sakura](https://github.com/ketan-ux/Initial-D) by ketan-ux (marked MIT in its package.json), with new shaders.

## What makes the look

- **Violet, never black.** Shadows are violet and the darkest large areas are deep indigo. Keep near-black for ink lines, tree trunks and tires.
- **One air color.** Fog, background and far hills all use the same mist violet, so distant objects melt into the horizon. This also hides a short draw distance.
- **Cool world, warm accents.** Peach belongs to the sunset side of the sky and amber to lamps. Use warm light to show where to go.
- **Three hard bands.** Surfaces step between lit, mid and shade with no blending. Large, simple, faceted shapes read best.
- **Pink edge light** on upward-facing edges separates objects from the dark.
- **Ink on heroes only.** Outline vehicles, characters and things the player uses. Leave scenery plain.

## Apply it

1. Record the current look, lights, fog and frame time first. Keep gameplay colors such as hazards and team markers recognizable.
2. Add the sky and air. Aim the sunset down the main view, and place the moon behind or beside the player so it lights the faces they see.

   ```js
   import { dusk, applyDuskAir, createDuskSky, celMaterial, addInk } from './anime-dusk.mjs';

   dusk.sunsetDir.value.set( 0.4, 0, - 0.9 ).normalize();
   dusk.keyDir.value.set( - 0.7, 0.5, 0.35 ).normalize();
   applyDuskAir( scene, { visibility: 300 } ); // metres until about 90% mist
   scene.add( createDuskSky() );
   ```

   Set `dusk.time.value` to the elapsed seconds each frame so the stars twinkle.
3. Swap materials for `celMaterial()`, carrying over `color`, `map` and `vertexColors`. Share one material across objects with the same settings. Pass `flatShading: true` for faceted foliage and `rim: 0` for ground.
4. Pick base colors lighter and more saturated than the result you want, because the violet light darkens them.
5. Use `glowMaterial()` for lamps and signs, and `lightPool()` for the light they throw on the ground.
6. Call `addInk( mesh, thickness )` on hero objects. Start around 1% of the object's height.
7. Remove lights and shadow maps that no longer affect anything visible.

In IWSDK, use the scene, camera and mesh objects from its world, and check that its environment or lighting setup doesn't add a second sky or fog.

## Costs

- The sky is one draw call with no textures. Cel surfaces cost about the same as unlit materials, because no scene lights are evaluated.
- Each ink line adds a draw call. If the headset is struggling, remove these first.
- Shadows aren't included. Ground objects with a dark disc or baked shading.

## Check

1. View the scene toward the sunset, away from it, straight up and at ground level. The horizon should have no visible edge.
2. Check that important objects stand out in a grayscale screenshot.
3. In a headset, look for shimmering ink lines and mismatched eyes, and measure frame time. This module has been rendered in desktop Chromium only, so say if headset testing is still missing.

For matching menus, use manga-arcade-web if it is available. For deciding a style from other references, use direct-xr-art.
