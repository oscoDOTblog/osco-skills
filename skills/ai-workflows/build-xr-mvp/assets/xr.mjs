// Plays the game in the IWSDK emulator with real controller or hand input. Copy to scripts/xr.mjs.
// The dev server has to run: npm run runtime -- dev up. Exit codes: 1 a check failed, 2 the test itself broke.
import { iwsdkSync } from 'iwsdk-agent-kit/cli-sync';

process.on('uncaughtException', error => { console.log(error.failed ? error.message : 'BROKE  ' + (error.stack ?? error)); process.exit(error.failed ? 1 : 2); });

function cli(...args) {
  const reply = JSON.parse(iwsdkSync(args));
  if (!reply.ok) throw Error(`${args[0]} ${args[1]}: ${JSON.stringify(reply.error).slice(0, 600)}`);
  return reply.data;
}
/** Any `npx iwsdk <group> <action>` command. */
export const call = (group, action, input = {}) => cli(group, action, '--input-json', JSON.stringify(input)).result;
const sleep = seconds => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, seconds * 1000);
/** Fails the test and prints the value it saw. */
export function check(name, ok, saw) {
  if (!ok) throw Object.assign(Error(`FAIL  ${name}   saw ${JSON.stringify(saw)}`), { failed: true });
  console.log('ok    ' + name);
}
/** Reads until `test(value)` is true, then returns that value. Fails with the last value after `seconds`. */
export function until(name, read, test, seconds = 8) {
  const end = Date.now() + seconds * 1000;
  let value, broke;
  do {
    try { value = read(); broke = null; if (test(value)) { console.log('ok    ' + name); return value; } } catch (error) { broke = error; }
    sleep(0.1);
  } while (Date.now() < end);
  if (broke) throw broke;
  check(name, false, value);
}

const page = () => cli('browser', 'run', 'scripts/xr.mjs').result;
/** What the game says about itself: the plain object that globalThis.__mvp() returns in the dev build. */
export function state() {
  const { value } = page();
  if (!value) throw Error('The game has no globalThis.__mvp() yet');
  return value;
}
/** The page needs a button that starts XR. The headset browser's own toolbar option is easy to miss. Call it before enter(). */
export function hasEnterButton() {
  call('browser', 'reload');
  until('the page has an Enter button', () => page().buttons, b => b.some(text => /enter (vr|ar|mr|xr)/i.test(text)), 60);
}
export default ({ page, frame }) => (frame ?? page).evaluate(() => ({
  value: globalThis.__mvp?.(),
  buttons: [...document.querySelectorAll('button')].filter(b => !b.disabled && b.checkVisibility()).map(b => b.textContent.trim()),
}));

let loadedAt = 0;
/** Loads the game fresh and enters XR. `mode` is "controller" or "hand". */
export function enter(mode = 'controller') {
  loadedAt = Date.now();
  call('browser', 'reload');
  sleep(1);
  until('the page offers XR', () => call('xr', 'status'), s => s.sessionOffered && !s.sessionActive, 60);
  call('xr', 'enter');
  until('XR has started', () => call('xr', 'status'), s => s.sessionActive, 20);
  call('xr', 'set-input-mode', { mode });
}
/** Fails on errors logged since enter(). Call it last. `ignore` lists parts of messages that are fine. Say why beside it. */
export function noErrors(ignore = []) {
  const logs = call('browser', 'logs', { level: ['error'], count: 200, since: loadedAt }), all = logs.logs ?? logs;
  check('no errors in the browser log', !all.some(l => !ignore.some(i => l.message.includes(i))), all.map(l => l.message.slice(0, 200)));
}
/**
 * Where a named button or object is, in metres from the player's start. Ask again right before aiming at moving things.
 * The emulator only lists what can be pressed or picked up. For other things, such as a goal, let __mvp() return
 * places: { goal: world.player.worldToLocal(goal.getWorldPosition(new Vector3())) }.
 */
export function target(name) {
  const targets = call('xr', 'list-targets').targets ?? [];
  const position = targets.find(t => t.name === name)?.position ?? state().places?.[name];
  check(`found ${name}`, position, targets.map(t => t.name).slice(0, 40));
  return position;
}
/** Points a controller ray at a button or object and pulls the trigger. */
export function press(name, side = 'right') {
  const position = target(name);
  call('xr', 'look-at', { device: 'headset', target: position });
  call('xr', 'look-at', { device: 'controller-' + side, target: position });
  sleep(0.15);
  call('xr', 'select', { device: 'controller-' + side });
}
// The emulator moves the controller's ray. Held level, the grip sits this far from it (measured with Quest 3 controllers).
const GRIP = { x: 0.004, y: -0.016, z: 0.05 };
/** Moves a level controller so that its grip is at a point. */
export function moveTo(point, side = 'right', seconds = 0.4) {
  call('xr', 'animate-to', { device: 'controller-' + side, duration: seconds, orientation: { pitch: 0, yaw: 0, roll: 0 },
    position: { x: point.x - GRIP.x, y: point.y - GRIP.y, z: point.z - GRIP.z } });
}
export function squeeze(value, side = 'right') {
  call('xr', 'set-gamepad-state', { device: 'controller-' + side, buttons: [{ index: 1, value }] });
  sleep(0.2);
}
/** Reaches for a named object with the controller and grabs it. */
export function grab(name, side = 'right') {
  const position = target(name);
  call('xr', 'look-at', { device: 'headset', target: position });
  moveTo(position, side);
  squeeze(1, side);
}
/**
 * Counts what the headset has to draw right now, for both eyes. Call it at the busiest moment. The limits are for Quest 2.
 * A real headset can draw both eyes in one go, so this is the cautious number. It doesn't show the frame rate.
 */
export function weight(calls = 200, triangles = 750000) {
  if (!call('xr', 'status').sessionActive) throw Error('weight() needs XR. Call enter() first');
  const seen = call('scene', 'render-stats');
  check(`weight: ${seen.calls} draw calls, ${seen.triangles} triangles`, seen.calls <= calls && seen.triangles <= triangles, { limit: { calls, triangles } });
}
/** A picture of what the player sees. Returns its path. */
export const picture = () => cli('browser', 'screenshot').screenshotPath;
