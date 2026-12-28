---
name: build-xr-vehicles
description: "Build editable road car models with measured proportions, fitted wheel arches, steering pivots, wheel meshes and sockets. Use for car reference matching, sedan blockouts and vehicle GLB preparation for WebXR or Three.js."
---

# Build XR vehicles

Start with a measured body and an editable axle layout. Use model-from-concept-art to compare supplied views, build-xr-hero-assets for detailed panels, design-xr-liveries for alternate paint and audit-xr-glb for delivery checks.

## Start a sedan study

Set SKILL to this folder. Use Blender 4.3+ with glTF support and a new output directory. Copy [sedan.json](assets/sedan.json) into the project and edit the copy. Length, width and height refer to the nominal body envelope in metres. Exclude mirrors, antenna, exhaust and lamps. Track is measured between tire centers. Use rolling radius and full tire width. Paint takes linear RGB. Toggle wing and pods independently.

```sh
cp "$SKILL/assets/sedan.json" car.json
blender -b --factory-startup --python-exit-code 1 -P "$SKILL/scripts/sedan.py" -- car.json study
blender -b --factory-startup --python-exit-code 1 -P "$SKILL/scripts/check.py" -- car.json study/base.glb
```

Keep base.blend and base.glb. Adapt the recipe for a different silhouette. Its four-door proportions, smoked opaque canopy and simplified brakes suit a sport sedan study. Rebuild the roof profile, axle offsets and arch transitions for other body types. Record estimates separately from verified measurements.

## Fit and refine

1. Match wheel centers, then tire ground contact, sill, belt, A and C pillars, deck and overhangs. Use one camera per image. Fit perspective before adjusting the model to a foreshortened photo. Compare the opposite side and both ends as well.
2. Work in metres with the origin on the ground, nose −Y and vehicle left +X. Check GLB nose +Z and up +Y. Use NODE_Steer_FL and FR for yaw about exported Y. Roll NODE_Wheel_FL, FR, RL and RR about local X. Keep brake calipers on the parent. Set actual cockpit and chase positions before using the placeholder sockets.
3. Replace the study surfaces with a continuous shell cut into panels. Check long reflections across closures. Give the wheel houses, grille, lamp buckets and underbody real depth. Keep a clean paint master and stable Paint_L and Paint_R slots. Change the bumper mesh or split slots before projecting distinct front and rear art.
4. Inspect at both steering stops and at suspension limits. Check the tire envelope against liners and brakes. Inspect glass, cabin and gaps at driver and chase distances. The supplied check reimports this recipe's GLB and checks pose, radius, width, sockets and hierarchy. Inspect clearances and appearance separately.
5. Preserve part pivots through baking and draw-call reduction. Merge compatible static pieces per moving assembly. Verify bounds and materials again on the exported file. Report measured costs, any unfinished details and whether the model ran on the intended device.

## Review a revised sedan

Save the clean shell before adding glass or artwork. Compare the same front three-quarter, side and rear views after each pass. Inspect dashboard height from SOCKET_driver, sight lines past both pillars and the steering wheel at both stops. A smoked canopy with a placeholder socket is a study, not a finished interior.

Run the following after export and on every optimized level. It tests both complete front assemblies against stationary body triangles at static ride height from −30° through +30° in 1° increments. It fails on any sampled surface intersection. Check internal brake clearance, suspension travel and other steering ranges separately.

```sh
blender -b --factory-startup --python-exit-code 1 -P "$SKILL/scripts/clearance.py" -- study/base.glb
```

For exchangeable skins, use wrap-xr-liveries. For calibrated side images use design-xr-liveries. Use optimize-xr-vehicles on the rigid sedan hierarchy and compare its exports in build-xr-gallery.
