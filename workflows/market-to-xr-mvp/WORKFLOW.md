# Market to XR MVP

Find out what is worth building, approve a plan, and only then have it built. One agent researches and plans. After your yes, a second agent builds an IWSDK game you can play on a headset.

The build half has made one small trial game. The market scan and the handover haven't been used for a real game yet.

## Find gaps and demand

Search Quest first for physical activities that nobody offers well. Then check whether Roblox players show lasting demand for the same kind of play. Start from dated evidence, and give last time's `decisions.md` to the scan so rejected concepts don't come back. **Already have an idea?** Skip to "Write the plan".

**Check** — Each hypothesis has dated Quest searches, its competitors and a reason it needs physical interaction. Each Roblox candidate has a source, its history and what is missing.

## Rank the options

Check rights, scope and direct competitors before scoring. Then rank what is left. A close competitor keeps a concept on hold until there is a real difference, whatever its score.

**Check** — Rights and other gates are kept apart from the 100-point score, and incomplete evidence stays marked as provisional.

## Write the plan

Turn the leading candidate into one original game: a one-page plan, and the brief the build agent works from. The brief holds the core loop, up to five must-haves, what to cut first, limits, what the headset test has to show, and what the build agent may do alone. Challenge the plan here, while changing it is free.

**Check** — Someone who reads only the plan and the brief could build the game, and no game code exists yet.

## Approve, then create the repository

The user reads the finished plan and answers: build it, change something, try another candidate, or stop. Only after a yes does the agent ask for an empty GitHub repository. It pushes the approved plan there, leaves the market research out, gives the user one line for the build agent, and stops.

**Check** — The user said a clear yes, the plan and brief are frozen, and they are in a repository the user created for this game.

## Start from something that runs

**This starts a new agent session.** It opens the repository and checks that the plan is approved and unchanged. Without that it builds nothing. Then it scaffolds with IWSDK's planner and blocks, commits the untouched starter, and adds iwsdk-agent-kit for its runtime guard. It records anything that already fails, so it isn't blamed on new code later. If the brief has a test site, it is created now, while the user is there.

**Check** — The untouched starter builds, enters XR in the emulator and logs no errors.

## Prove the core loop

Build the one interaction with plain shapes: start, grab, act, see the result, start again. No art, no second mechanic. Problems after a menu, a reset or a change of hands show up here. With a test site the user can try it now, which is the cheapest moment to stop.

**Check** — Real controller input completes the loop twice without reloading, once with each hand.

## Make it a game

Add the must-haves one at a time. Each gets a smoke that fails before the feature exists and passes after. After three failed tries the agent cuts, simplifies or changes approach. It writes small decisions down and does not ask.

**Check** — Every must-have passes its own smoke or is listed as cut, and a round starts, ends and restarts.

## Give it one look

Dress the working game with the starter's scene kits, props and sounds. Model only what the pitch needs, within one style. Compare pictures of the start, the action and the end with the brief, because passing smokes say nothing about the look.

**Check** — The pictures match the brief, the first thing to use is visible and in reach, and all smokes still pass.

## Try to break it

Test the production build, not only the dev server. Let a robot press random keys, resize and lose the graphics. Have a fresh reviewer look for whatever would spoil the first playtest. Fix, and add nothing new.

**Check** — The production build survives the robot, the download is within its limit and no finding that blocks a playtest is open.

## Hand over for the headset

Write the report: how to open it, a ten-minute headset test, what works, what was cut, what was decided and what is parked. The test site already has the last passed stage. The user plays it, ideally after someone who has never seen it, and compares it with the goals in the brief. Then they choose to go on, change one thing or drop it.

**Check** — The user can open the game and has the test in hand. Comfort, reach and frame rate on the device are marked untested.

## Install the skills used across these steps

```sh
npx skills add oscoDOTblog/osco-skills --skill scout-game-trends evaluate-xr-opportunities plan-xr-mvp stress-test-ai-work build-xr-mvp direct-xr-art build-xr-assets audit-xr-glb playtest-web-game web-3d-perf-budget
```

## Start it

**First session, research and plan:**

```text
Follow the Market to XR MVP workflow up to the approval. Research first, then show
me one finished plan. Build nothing. After my yes, ask me for a repository.
```

With your own idea, use this instead: `Use plan-xr-mvp to plan this game: <your idea>. Build nothing.`

**Second session, build.** The first agent gives you this line with the address filled in:

```text
Use build-xr-mvp to build the approved plan in <repository>. Work alone until
mvp.mjs next prints READY FOR THE HEADSET.
```

For a long build, put `/goal` in front in Claude Code or Codex, and allow `npm`, `npx`, `node` and `git` beforehand.

## Test builds online

With a `testSite` in the brief, every passed stage goes to one Vercel address that stays the same, so you can try the core loop on your headset while the agent goes on. Only versions that passed their checks are published.

- **In Claude, connect Vercel once.** The build agent sets up the site for the game's repository. Every push to `main` then goes live.
- **In Codex or without the connector,** run `npx vercel@69 login` once per computer.
- **Anyone with the address can open it.** The site holds only the built game, not your source.
- **AWS comes later.** When you decide to keep a game, give it its own address with [host-xr-app](../../skills/performance-hosting/host-xr-app/SKILL.md).
- **Check your plan.** Vercel's [free plan](https://vercel.com/docs/limits/fair-use-guidelines) is for non-commercial personal use.

## Why it works this way

| Choice | Reason |
| --- | --- |
| Two moments for the user | What to build and whether it feels right are the user's to judge. The rest can be checked by a script. |
| No game code before the yes | A demo of an unapproved concept costs hours and makes it harder to say no. |
| The repository comes after the yes | Rejected concepts leave no empty projects behind, and the research stays out of a public one. |
| A second agent builds | If it can't work from the plan alone, the plan wasn't finished. |
| One interaction before anything else | The costly problems tend to appear once the main action already works: after a menu, a reset or a change of hands. |
| Smokes from the first stage, and red first | Tests written at the end describe the game as it was. A test that never failed may be checking nothing. |
| Looks after rules | Art gets replaced. The smokes show that the game still works underneath. |
| One agent, not the agent kit's Conductor | The Conductor schedules a feature batch that already exists, and its evidence needs a person to sign it off. It fits once the MVP exists and has independent features. |
| The plan can't change quietly | An agent working alone could otherwise reach the finish by lowering the bar. |
| Test builds on Vercel, kept games on AWS | A test site needs no bucket, certificate or DNS record, so a new idea costs you no setup. |
| The reason to stop is agreed in advance | After the work is done, almost any result looks worth one more week. |
| Cuts agreed in advance | Something playable at the end is worth more than a missing feature that was never questioned. |

## After the headset test

- **Play again:** put at most five notes into a new brief in the same repository, approve it, and repeat from "Make it a game".
- **It has independent features to add:** use the feature batches in [iwsdk-agent-kit](https://github.com/oscoDOTblog/iwsdk-agent-kit).
- **Drop it:** add the reason to `decisions.md` for the next scan.
- **You want to keep it:** set up its own site with [host-xr-app](../../skills/performance-hosting/host-xr-app/SKILL.md).
- **You want to sell add-ons:** plan them now with [plan-xr-addons](../../skills/store-release/plan-xr-addons/SKILL.md) (draft), not before the free game is fun.
- **It is going to the store:** continue with [Quest store release](../quest-store-release/WORKFLOW.md).
