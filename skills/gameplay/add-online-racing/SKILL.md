---
name: add-online-racing
description: "Add ghosts, a leaderboard whose times are proven, and two-player online races to a browser or VR racing game, with a small Cloudflare server. A run is stored as what the player did, a few kilobytes, and driven again to check it. Use for time trials, replays, ghosts, online duels or cheated high scores in Three.js, IWSDK or WebXR games with their own vehicle physics. Not for rooms with many players, shared physics objects, voice chat or matchmaking."
---

# Add Online Racing

One idea carries all of it: **the vehicle always does the same with the same input.** Then a run is only a list of what the player did. Driving it again gives the replay, the ghost, and the proof of the time. See the [preview](assets/preview.jpg).

| File | For |
| --- | --- |
| [replay.mjs](scripts/replay.mjs) | Record a run, check it, ghosts. Runs in the game, in Node and on the server |
| [exact.mjs](scripts/exact.mjs) | Sine and the others with the same digits in every browser |
| [scores.mjs](scripts/scores.mjs) | Leaderboard, page side. Keeps runs while the server is away |
| [link.mjs](scripts/link.mjs) | Two browsers in a room: WebRTC, with the server as a fallback |
| [duel.mjs](scripts/duel.mjs) | A whole two-player race: shared start, rival, result |
| [worker.mjs](server/worker.mjs) | Cloudflare Worker with rooms and leaderboard. [schema.sql](server/schema.sql), [wrangler.jsonc](server/wrangler.jsonc) |
| [check-sim.mjs](scripts/check-sim.mjs) | Tells whether the physics are fit for this |

Stop after any step: ghosts need no server, the leaderboard needs no rooms. The method follows [RallyBench](https://github.com/matthewthedude/rallybench) by Matthew Abides, MIT. Keep `LICENSE-rallybench.txt` and the notice in `exact.mjs`.

## 1. Put the physics into a sim

Write one file without graphics that exports `sim` and `setups`. The contract is at the top of [replay.mjs](scripts/replay.mjs), the smallest example is [the demo's](assets/demo/sim.mjs), and [arcade-car-sim.mjs](assets/arcade-car-sim.mjs) wraps the car of arcade-car-handling on a track of build-race-tracks, if those skills are available.

- **Steps of equal length.** `replay.mjs` makes them. The physics must not see the frame time.
- **Everything that can change the drive is an input or part of the setup:** steering help, automatic braking, the chosen car.
- **No clock, no `Math.random`.** Computer rivals and traffic that the player can hit have to be part of the state.
- **Tuning belongs in `setups`**, never in the request to the server.
- Existing code with `Math.sin` can stay. It runs inside `exactly()`. Replace `x ** 2` by `x * x`.

```sh
node scripts/check-sim.mjs src/sim.mjs
```

Fix everything it reports before going on. It repeats a drive, repeats it with the mathematics of a foreign browser, saves and loads in the middle, and drives a rival over a bad connection. A `robot()` export makes the test realistic.

## 2. Record and race a ghost

```js
const run = new Run( sim, setups.ring ), ghost = new Ghost( sim, setups.ring, savedText );

run.update( dt, { steer, throttle, brake } );             // every frame
draw( car, run.pose() );                                  // between two steps, else it trembles
draw( ghostCar, ghost.at( run.tick + run.rest ) );
const behind = run.seconds - ghost.timeAt( run.progress );
if ( run.finished ) save( run.text );                     // 5 to 10 kB a minute
```

Draw the ghost see-through, and hide it when it is closer than about 3 m in VR. Changing the physics makes old records useless. `Ghost` throws then, so catch it and go on without a ghost.

## 3. Leaderboard

Change the import of the sim in `worker.mjs`, then:

```sh
npx wrangler d1 create racing                                          # put the id into wrangler.jsonc
npx wrangler d1 execute racing --remote --file=schema.sql
npx wrangler deploy
```

Creating the database and deploying are the user's decision: ask first. Test locally with `--local` and `npx wrangler dev`, the first lines of `wrangler.jsonc` say how. List the game's address in `ORIGINS` when it is hosted elsewhere, for example on S3.

- The server ignores any time the page claims and drives the run itself. A changed physics starts a new table by itself.
- **Check the milliseconds** that `check-sim.mjs` prints. Cloudflare's free plan allows 10 ms of computing per request. A long run with a heavy track can need the paid plan.
- It stops invented times and copied records. It can't tell a person from a program that drives.
- Names are cut to 20 letters and digits, not judged. Have a way to delete one.
- The table stores a name, a random player number and the run. Say so in the privacy text and in Meta's data use form. `scores.forget()` deletes a player's runs.

## 4. Two players

```js
const link = new Link( code, { url: 'https://racing.example.workers.dev/api/race' } );      // both open the same code, see roomCode()
const duel = new Duel( { sim, setup: setups.ring, link, name } );
duel.onchange = () => showLobby( duel.phase, duel.them, duel.result );
button.onclick = () => duel.setReady();

const { seconds, own, rival } = duel.update( { steer, throttle, brake } );                  // every frame
```

Each computer decides only about its own car, so steering is never late. The rival is driven here too, from the last word with his inputs, up to this moment. Both send their run at the finish, and each side checks the other's time.

- **Let cars pass through each other first.** Then both runs count for the leaderboard. Contact with `apart()` is possible, but the pushes are not in the record: don't send those runs.
- WebRTC shows each player the other's internet address. Between strangers use `ways: [ 'near' ]`, so everything goes over the server.
- A tab in the background stops drawing and falls behind. It catches up in one go when it is back.

## 5. For VR

- Show the lobby in the room, not on a page: code in large letters, and a button to say ready.
- Start only when both are in the headset. The countdown is a good moment to recenter the view.
- Move the rival with `pose()` only. Never move the player's own seat because of the network.

## Check

1. `check-sim.mjs` passes for every setup, also after each change of the physics.
2. Two different browsers, for example Chrome and Firefox or Safari, finish a race and show the same two times.
3. Send a record with one letter changed. The server must refuse it.
4. Two headsets on different networks, one on a phone's hotspot. Look at the rival in tight corners.
5. Report which of these was done.

## Limits

- Tested in Node, in Cloudflare's local server and between two Chrome windows over all three ways, also with a simulated 100 ms and 3 % loss. Not tested on Cloudflare itself, between Safari or Firefox, or on headsets.
- Two seats per room. There is no search for opponents: players share the code.
- No TURN server is included. Where WebRTC can't connect, the race runs over the server.
