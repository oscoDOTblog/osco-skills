---
name: audit-xr-glb
description: Inspect, measure, troubleshoot or optimize GLB assets for WebXR, Three.js, IWSDK and Meta Quest. Use for browser previews, missing sockets, dimensions, LOD comparisons, model costs, draw calls or integration checks before headset testing.
---

# Audit XR GLB

1. Identify the exported files, intended use, dimensions, required named nodes, target device, and project-specific budgets. Separate visual models from collision meshes. Preserve originals. For a review, report findings before modifying project assets.
2. For ordinary self-contained GLBs use scripts/check.py with scripts/render.js in the same directory. Use a trusted local Three.js installation, Python Playwright and Chromium with WebGL. Set SKILL to this directory. Pass --browser with a Chromium executable if Playwright has no bundled browser. If needed use a disposable environment with the project's pinned Three.js version. Keep project dependencies unchanged during standalone inspection.

```sh
python3 "$SKILL/scripts/check.py" lod0.glb lod1.glb --three ./node_modules/three --out ./review-01 --lods --height 0.40 --require SOCKET_grip --require SOCKET_tip
```

3. Adapt or omit example constraints. Use an empty output directory. With --lods supply levels of one asset ordered high to low. The script compares SOCKET_ world transforms at 0.0001 component tolerance and requires decreasing submitted triangles. Use --require for exact loaded names, --height for Y extent in meters, --tolerance for height tolerance in meters (default 0.002), and --max-triangles only for a known cap. Run a separate check for proxies. A failed load or check exits nonzero.
4. Read report.json and inspect both views of each numbered PNG. Check dimensions, orientation, visible holes, normals, palette, scale, attachment positions, draw calls and material splits. Views auto-fit each GLB. Compare numeric bounds for scale and use a shared camera in-engine to judge transitions. Counts describe a single static preview render. Inspect joints, deforming bounds, loaded clip names and representative animated poses separately. Texture counts reflect material references, not memory.
5. For compressed models needing Draco, Meshopt or KTX2, external resources, custom shaders or unsupported loaders, use the project's configured loader and asset paths. The preview blocks requests outside the provided files. For format errors use an available glTF validator. Report missing checks if runtime tools are unavailable.
6. Read references/runtime.md when integrating, troubleshooting or profiling. Reproduce the issue at gameplay scale, isolate the largest measured cost, then retest the same route. Distinguish model inspection, desktop simulation and on-device results. Report findings in order of gameplay impact, measurements, fixes applied or recommended and outstanding device tests.
