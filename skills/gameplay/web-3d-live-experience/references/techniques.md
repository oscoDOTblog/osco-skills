# Techniques

Implementation notes for the skill. Library and browser APIs move quickly, so check the current docs for exact names before writing code.

## Physics and controls

- Rapier through `@react-three/rapier`, or `@dimforge/rapier3d-compat` directly. Use a capsule collider with the kinematic character controller for predictable movement.
- Trajectory prediction: when the player jumps, simulate the arc forward and pick the best landing target or rail. Then auto-align, auto-trick, or apply a small assist force.
- Use fixed-timestep physics and interpolate rendering between steps.

## Networking

- WebTransport datagrams are unreliable and unordered, like UDP, which suits position updates where only the latest value matters. Use reliable streams for events such as joining, scoring, and chat.
- Run a lightweight relay server that forwards updates within a room, so clients never connect peer to peer. Private rooms are a room ID plus a share link.
- Check browser support for WebTransport and keep a WebSocket fallback.
- Send compact binary updates (position, rotation as a quaternion or yaw, and state flags) at a fixed rate. Interpolate remote players about 100 ms in the past.
- Server-sent events suit one-way live feeds. Measure latency from the source event to the frame on screen.
