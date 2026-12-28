---
name: build-xr-gallery
description: "Build a local Three.js comparison gallery for model revisions, finishes or LODs. Use for side-by-side inspection with synchronized orbit, view presets and dusk lighting."
---

# Build XR Gallery

Set SKILL to this directory. Copy the viewer into a new, dedicated folder. Use Node and Python 3.

```sh
mkdir review && cd review
cp "$SKILL/assets/index.html" "$SKILL/assets/review.mjs" .
npm install --no-save three@0.180.0
python3 -m http.server 8080 --bind 127.0.0.1
```

Open http://127.0.0.1:8080 and select two or more local GLBs at once. The review page uses the local Three.js installation and reads chosen files in the browser. Use self-contained, uncompressed models with a shared unit scale, origin and +Z forward. External resources and decoder-dependent files need a separate project viewer.

1. Start with a single finish across revisions. Choose A and B. The first view is on the left or above the second on narrow screens. Drag or zoom once to move both. Fit all uses the union of the selected files, including inactive revisions.
2. Inspect the silhouette from both sides and the rear, then compare finishes within one revision. Use dusk to expose roughness or highlight problems. Choose Single view for one model.
3. Record filenames, angle, lighting and the issue seen. Compare against audit-xr-glb metrics separately. This is a desktop review tool. Headset tests and frame timing require the target app.
4. For release, package only approved models and metadata. Keep raw references, old embedded comparison pages and editable sources out of a public build unless explicitly cleared.
