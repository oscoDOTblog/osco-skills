---
name: build-xr-mvp
description: "Take an XR game idea to a playable IWSDK MVP with two moments of user time: approving a one-page brief, and a headset test at the end. Use when asked to build, prototype or generate a new VR or MR game from an idea, or to keep building one unattended, overnight or with /goal. Not for adding to an existing game, a single model, or a store release."
---

# Build an XR MVP

The user approves one brief, then you work alone until the game is ready for a headset. Scripted checks take the place of asking.

- [mvp.mjs](scripts/mvp.mjs) freezes the brief, runs each stage's checks, puts passed stages online and says what comes next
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
| `test` | What the headset test has to show, agreed before anyone is attached to the result. `firstActionSeconds`: how soon a new player does the right first thing. `whyVr`: what a flat screen would lose. `stop`: the result that ends the idea, such as "nobody wants a second round" |
| `must` | 1 to 5 things on top of the loop. `do` is the player's action, `see` is what the game shows. Leave out anything the loop already covers |
| `cuts` | Ids from `must` to give up, least important first |
| `later` | Good ideas that aren't in this version |
| `limits` | Tries per failing check, and hours for the whole run |
| `allow` | What you may do alone: push to GitHub, publish test builds, spend on assets, use extra agents. The default is no. For test builds, `testSite` is a new Vercel project name such as `my-game` or `my-team/my-game`. Say that anyone with the address can open it |
| `smoke` | On a machine without a graphics card use `npm run runtime -- run --require-server -- node`. Checks that depend on speed, such as throws, aren't reliable there |

Show the brief as a short list and get a yes. Then `mvp.mjs approve "<name>"`. From here the brief is frozen, and a changed one needs a new yes. Never approve it yourself.

If the brief has a `testSite`, set it up right after the starter is committed (step 2), while the user is still there. Use the first route that fits:

1. **Claude's Vercel connector**, when its tools are in the session. The user needs no login. It needs a GitHub repository as `origin`, and `push` allowed in the brief.
   1. Look for the name with `list_projects` and stop if it exists. `create_git_project` would reuse a project that is already linked to this repository.
   2. Push the untouched starter to `main` and create the project with `create_git_project`. Vercel then builds every push to `main`.
   3. Run `mvp.mjs site git`.
2. **The Vercel CLI**, in Codex or without the connector. `mvp.mjs site` creates the project and refuses a name that exists. If nobody is signed in, the user runs `npx vercel@69 login`, or sets `VERCEL_TOKEN` on a machine without a browser. Never ask for the token in chat.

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
- The scaffolder writes this computer's folder into `opencode.json`. Make those paths relative (`./node_modules/...`) before the first push.
- On Linux with a graphics card, run `npm run runtime -- patch-gpu` first.

## 3. Work alone

Repeat until it says `READY FOR THE HEADSET`:

1. `mvp.mjs next` shows the stage and its open checks. Also run it after every break or context reset. The files know more than you remember.
2. Build the smallest thing that moves one check forward, and commit.
3. `mvp.mjs check` runs the stage on that commit.
4. With a test site, `mvp.mjs publish` puts each passed stage online before you build on. See "The test site" below.

**Don't ask. Decide.** Take the choice that's easiest to undo, write one line under "Decided without asking" in `mvp/notes.md`, and go on. Put real questions under "Parked for the user" and work on something else.

**Stop only for** money, accounts and keys, anything public other than the brief's test site, deleting work that isn't yours, or a check that can't pass and can't be cut. Those wait even if the run ends there.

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
import { enter, grab, hasEnterButton, moveTo, noErrors, press, squeeze, state, target, until } from './xr.mjs';
hasEnterButton();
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

`hasEnterButton()` fails when the page has no HTML button such as "Enter VR". Add one that calls `world.launchXR()`, and hide it during the session. Without it, people have to find a small option in the headset browser's toolbar.

Only read `__mvp`. A smoke that sets the score proves nothing.

**`look`.** Take pictures with `picture()` at the start, mid-action and at the end, open them, and compare each with the brief in `mvp/look.md`: what matches, what doesn't, what you changed. Check that the first thing to use is in the first view, within reach, resting on something, and not covered by another thing. Use the blocks' props and scene kits first. Make your own models only where the pitch needs one, with direct-xr-art, build-xr-assets and audit-xr-glb.

**`ship`.** Serve the production build and run playtest-web-game's `chaos` on it. Then have a reviewer who hasn't seen the work read the brief, the pictures and the code, and name what would spoil the first playtest. Use a fresh session if `allow.extraAgents` is false, and say so if you had to review it yourself. Put findings and fixes in `mvp/review.md`.

**The test site.** Its address stays the same, so the user can try the core loop on a headset while you go on. `publish` refuses anything but a passed version. If you already changed the game, pass the next stage first.

- **With the connector,** `publish` pushes to `main`. Don't push there yourself before the last stage. Work on another branch if you want to push in between. Wait for the build of that commit with `list_deployments`, and read a failed one with `list_deployment_events`. Then open the address without signing in and run `mvp.mjs online <url>`.
- **With the CLI,** `publish` uploads the build, downloads every file without signing in and compares it.
- Use the project's production address, such as `https://my-game.vercel.app`. Vercel asks for a login on the others by default. That is why the project has to be new and hold only this game.
- **A blank page can be your browser.** A browser without WebGL shows nothing. Serve the same build locally in one that has it before you look for a bug.
- If the site asks for a login anyway, don't change the protection or use a bypass. Park it for the user.
- If publishing fails, keep building. The next passed stage tries again.

## 5. Hand over

`mvp.mjs report` writes `mvp/REPORT.md` with the headset test, what works, what was cut and your notes. With a test site it also has the address and the version that is there. Commit it, and push once more if the site builds from `main`. The game itself is unchanged by that. Without one, fill in the steps for the user's headset from the project's `iwsdk-native-xr-test` skill or its AGENTS.md.

Tell the user in a few lines: how to play, what was cut, what is parked, and that comfort, reach and real frame rate are untested. The emulator can't show those.

**After the test,** start with the last two answers. If the brief's `stop` happened, say so plainly and recommend dropping the idea or changing its core action. Don't offer more features as the fix. The user decides: play again, change one thing, or drop it. If it goes on, turn at most five notes into a new brief and run the loop again. The code is now an existing app, so leave step 2 out. The test site stays.

If the user decides to keep the game, host-xr-app gives it its own address on AWS. Set that up only when they ask. If they drop it, offer to delete the Vercel project, and do it only after a yes.

## Limits

- Tried once from start to finish, on a small seated game with controllers in a cloud container without a graphics card. Hands, mixed reality, a real headset and an overnight run haven't been tried.
- The connector route ran on a real account with a public repository. The CLI route ran only against a local stand-in for Vercel.
- On Vercel's Hobby plan, commits by anyone but the account's owner can be blocked in private repositories.
- Vercel's free Hobby plan is for non-commercial personal use and takes up to 100 MB per upload. A game that is meant to earn money needs a paid plan or another host.
- The runner is a guard rail, not a lock. An agent that edits `mvp/log.json` can get around it.
- For a car game add build-race-tracks and build-vr-cockpit. For parallel work on a finished MVP use the agent kit's feature batches.
