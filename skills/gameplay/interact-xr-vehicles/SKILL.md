---
name: interact-xr-vehicles
description: "Make rigid Three.js vehicle parts interactive. Use for opening doors, hoods, trunks, sliding windows, pedals, suspension travel, light controls and preserving mechanical state across GLB detail levels."
---

# Interactive vehicle parts

Use this for independently moving rigid assemblies. Use build-vr-cockpit for hand tracking and continuous steering. The helper here applies poses. The app owns input, physics, collision, timing and sound.

## Prepare the car

1. Record each action, input, allowed states, stops and feedback. Choose what happens on release, tracking loss, reset and an occupied doorway. Start with one working part.
2. In the editable master, place a uniquely named empty at the actual hinge or rail. Align one local axis to the motion and parent the entire moving assembly under it. Keep the outer panel, lining, handle, glass and attached mirror together. Provide an inner jamb and sill behind a door. Inspect both sides at full travel.
3. Put a sliding window pivot under its door. For suspension, put a travel node above the steering or hub group. Leave the existing wheel parent and brake relationships intact. Drive the slide from the suspension simulation. Keep the head camera independent of chassis roll.
4. For lights, keep the housing visible. Toggle a separate emissive insert or light group and bind before the first render. Use the renderer to verify illumination. Hiding the only lens mesh leaves a hole.
5. Keep the same moving parent names, neutral transforms and local axes in every required level. Batch within each moving assembly. A missing optional detail can disappear at distance. A missing required hinge should block that swap.

## Bind controls

Copy [vehicle-controls.mjs](assets/vehicle-controls.mjs) into the runtime and use one instance per car. The sample assumes the named nodes exist. Replace the example travel with measured radians and metres. Opposite doors usually need opposite signs.

```js
import { vehicleControls } from './vehicle-controls.mjs'

const controls = vehicleControls({
  door: { node: 'NODE_Door_L', kind: 'hinge', axis: 'y', travel: -1.12 },
  hood: { node: 'NODE_Hood', kind: 'hinge', axis: 'x', travel: 0.85 },
  trunk: { node: 'NODE_Trunk', kind: 'hinge', axis: 'x', travel: -0.95 },
  window: { node: 'NODE_Window_L', kind: 'slide', axis: 'y', travel: -0.32, optional: true },
  beams: { node: 'NODE_Beams', kind: 'lamp' },
})
controls.bind(near.scene)
controls.set('door', 0.6)
controls.set('beams', 1)
controls.bind(mid.scene) // Same pose on the new level. The previous root returns to rest.
```

Use 0 for closed or off and 1 for full travel or on. Lamps switch at 0.5. The helper clamps finite inputs and applies absolute poses from the authored rest state. Call reset() on the controller to close parts and turn lamps off, then unbind() on disposal to restore the authored transforms and visibility. Do not drive the same node with an animation mixer.

## Connect and test

- On grab, capture the initiating hand or pointer and the starting pose. Project handle motion onto the hinge plane or rail. Feed the normalized travel to set(). Reject a second grab of the same part. Release capture on cancellation and tracking loss.
- For taps or keyboard input, advance toward the chosen endpoint using elapsed time. Stop or reverse before an obstruction. Trigger a latch or sound once on crossing the endpoint. Do not trigger it every frame at the stop.
- Test closed, half-open and open poses in both directions. Check collision against the body and nearby parts through the sweep, including steered wheels at full compression. Verify a nested window follows the door. Switch levels and finishes halfway through movement. Reset, repeat and confirm two nearby cars remain independent.
- Record the exact car revision, device, input method, observed failures and untested cases. A desktop pose test cannot verify hand reach, contact, tracking loss or headset comfort.
