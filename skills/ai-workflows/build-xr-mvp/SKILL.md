---
name: build-xr-mvp
description: "Take an XR game idea to a playable IWSDK MVP with two moments of user time: approving a one-page brief, and a headset test at the end. Use when asked to build, prototype or generate a new VR or MR game from an idea, or to keep building one unattended, overnight or with /goal. Not for adding to an existing game, a single model, or a store release."
---

# Build an XR MVP

The user approves one brief, then you work alone until the game is ready for a headset. Scripted checks take the place of asking.

- [mvp.mjs](scripts/mvp.mjs) freezes the brief, runs each stage's checks and says what comes next
- [brief.json](assets/brief.json) is the brief with its five stages
- [xr.mjs](assets/xr.mjs) plays the game in the emulator with real controller input, and [smoke-boot.mjs](assets/smoke-boot.mjs) is the first test

Needs Node 22.12+. Tested with IWSDK 1.3 and iwsdk-agent-kit 0.7. Set `SKILL` to this directory.

## 1. Agree on the brief

Ask at most five questions in one message, each with the answer you'd choose, so "yes" is enough. Ask only what changes the game: what the hands do, what makes it hard, seated or standing, controllers or hands, the look. Decide everything else yourself.

Then challenge the idea once. Which assumption would make a well-built version boring? If the action isn't fun with plain boxes, change the action now.

Scaffold (step 2), run `node "$SKILL/scripts/mvp.mjs" init` and fill in `mvp/brief.json`:

| Key | What to put |
| --- | --- |
| `pitch`, `fun` | One sentence each: what the player does, and what should be true if it's fun. The headset test asks about `fun` |
| `loop` | The one interaction, from start to start again |
| `must` | 1 to 5 things on top of the loop. `do` is the player's action, `see` is what the game shows. Leave out anything the loop already covers |
| `cuts` | Ids from `must` to give up, least important first |
| `later` | Good ideas that aren't in this version |
| `limits` | Tries per failing check, and hours for the whole run |
| `allow` | What you may do alone: push, deploy to an address that already exists, spend on assets, use extra agents. The default is no |
| `smoke` | On a machine without a graphics card use `npm run runtime -- run --require-server -- node`. Checks that depend on speed, such as throws, aren't reliable there |

Show the brief as a short list and get a yes. Then `mvp.mjs approve "<name>"`. From here the brief is frozen, and a changed one needs a new yes. Never approve it yourself.

**Concept art needs the user's choices.** If one object has to look a certain way, settle its picture with model-from-concept-art together with the brief, or leave it for after the headset test.

## 2. Start from something that runs

```sh
npx -y @iwsdk/create@latest my-game --yes --plan "<the pitch>" --install --git
cd my-game
npx --no-install iwsdk-blocks verify
git add -A && git commit -m "Untouched starter"
npm install --save-dev "github:oscoDOTblog/iwsdk-agent-kit#semver:^0.7.0"
npx iwsdk-agent-kit init
mkdir -p scripts && cp "$SKILL"/assets/*.mjs scripts/
npm run runtime -- dev up
```

- **Read the starter it picked.** `--plan` matches words and can miss. `npx --no-install iwsdk-blocks list` shows the others.
- **Write down what fails before you change anything.** The verifier's boot check doesn't use a real browser and can fail on an untouched starter. If the emulator loads the same page without errors, use `verify --no-smoke` and rely on `smoke:boot`.
- Read the project's own `iwsdk-blocks` skill. Its rooms, props, sounds and held tools replace most of the code you'd write.
- On Linux with a graphics card, run `npm run runtime -- patch-gpu` first.

## 3. Work alone

Repeat until it says `READY FOR THE HEADSET`:

1. `mvp.mjs next` shows the stage and its open checks. Also run it after every break or context reset. The files know more than you remember.
2. Build the smallest thing that moves one check forward, and commit.
3. `mvp.mjs check` runs the stage on that commit.

**Don't ask. Decide.** Take the choice that's easiest to undo, write one line under "Decided without asking" in `mvp/notes.md`, and go on. Put real questions under "Parked for the user" and work on something else.

**Stop only for** money, accounts and keys, anything public, deleting work that isn't yours, or a check that can't pass and can't be cut. Those wait even if the run ends there.

**After three failed tries** the runner stops you. Cut it if it's on the list, build a simpler version, or try one clearly different approach. Never edit a smoke to make it pass unless the smoke is wrong, and then say so in the notes.

To keep running, start it in Claude Code or Codex with `/goal` and the condition "mvp.mjs next prints READY FOR THE HEADSET, or the notes say what the run is parked on". Allow `npm`, `npx`, `node` and `git` first, or it will wait for permission.

## 4. The stages

| Stage | Build | Easy to miss |
| --- | --- | --- |
| `base` | Nothing. The starter builds, enters XR and logs no errors | Fix the setup here, not later |
| `loop` | The one interaction with plain shapes, start to start again, twice without reloading and with each hand | Use the hand that just pressed Start. Try it again while that hand still touches the last object |
| `game` | The must-haves, one at a time | `mvp.mjs red <id>` before building each one. Its smoke has to fail at that feature, not at an earlier step |
| `look` | One look, sound, and a start view that shows what to do | Smokes can all pass while the game looks nothing like the brief |
| `ship` | Fixes only | Test the production build too, not only the dev server |

**Smokes.** `scripts/smoke-loop.mjs` and one `scripts/smoke-<id>.mjs` per must-have. Let the game describe itself in the dev build:

```js
if (import.meta.env.DEV) globalThis.__mvp = () => ({ phase, score, held, places: { goal: world.player.worldToLocal(goal.getWorldPosition(new Vector3())) } });
```

```js
import { enter, grab, moveTo, noErrors, press, squeeze, state, target, until } from './xr.mjs';
enter();
for (const side of ['right', 'left']) {
  press('start', side);
  until('fresh round', state, s => s.phase === 'playing' && s.score === 0);
  grab('lantern', side);
  until('held', state, s => s.held === 'lantern');
  moveTo(target('goal'), side);
  squeeze(0, side);
  until('scored', state, s => s.score === 1);
}
noErrors();
```

Only read `__mvp`. A smoke that sets the score proves nothing.

**`look`.** Take pictures with `picture()` at the start, mid-action and at the end, open them, and compare each with the brief in `mvp/look.md`: what matches, what doesn't, what you changed. Check that the first thing to use is in the first view, within reach, resting on something, and not covered by another thing. Use the blocks' props and scene kits first. Make your own models only where the pitch needs one, with direct-xr-art, build-xr-assets and audit-xr-glb.

**`ship`.** Serve the production build and run playtest-web-game's `chaos` on it. Then have a reviewer who hasn't seen the work read the brief, the pictures and the code, and name what would spoil the first playtest. Use a fresh session if `allow.extraAgents` is false, and say so if you had to review it yourself. Put findings and fixes in `mvp/review.md`.

## 5. Hand over

`mvp.mjs report` writes `mvp/REPORT.md` with the headset test, what works, what was cut and your notes. Fill in how to open it:

- **`allow.deployTo` is set:** push to the branch that deploys there. A new address needs host-xr-app and the user.
- **Otherwise:** give the steps for the user's headset from the project's `iwsdk-native-xr-test` skill.

Tell the user in a few lines: how to play, what was cut, what is parked, and that comfort, reach and real frame rate are untested. The emulator can't show those.

**After the test,** answer the last question first: play again, change one thing, or drop it. If it goes on, turn at most five notes into a new brief and run the loop again. The code is now an existing app, so leave step 2 out.

## Limits

- Tried once from start to finish, on a small seated game with controllers in a cloud container without a graphics card. Hands, mixed reality, a real headset and an overnight run haven't been tried.
- The runner is a guard rail, not a lock. An agent that edits `mvp/log.json` can get around it.
- For a car game add build-race-tracks and build-vr-cockpit. For parallel work on a finished MVP use the agent kit's feature batches.
