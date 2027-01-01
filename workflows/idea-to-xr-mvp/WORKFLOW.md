# Idea to XR MVP

Turn a game idea into a playable IWSDK MVP. You approve a one-page brief, the agent works alone, and you play the result on a headset. No idea yet? [Market to XR game](../market-to-xr-game/WORKFLOW.md) (draft) helps you choose one.

## Agree on the brief

The user answers at most five questions and approves one page: the pitch, the core loop, up to five must-haves, what to cut first, limits, and what the agent may do alone. It also says what the headset test has to show: how soon a new player gets going, why the game needs VR, and which result ends the idea. If test builds may go online, agree on the name of the test site. Challenge the idea here, while changing it is free. Settle concept art for a hero object now or leave it for after the headset test.

**Check** — The user said yes to the finished brief, and it is frozen.

## Start from something that runs

Scaffold with IWSDK's planner and blocks, commit the untouched starter, and add iwsdk-agent-kit for its runtime guard. Stay with one agent. Record anything that already fails, so it isn't blamed on new code later. If the brief has a test site, create it now, while the user is there.

**Check** — The untouched starter builds, enters XR in the emulator and logs no errors.

## Prove the core loop

Build the one interaction with plain shapes: start, grab, act, see the result, start again. No art, no second mechanic. Problems after a menu, a reset or a change of hands show up here.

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
npx skills add oscoDOTblog/osco-skills --skill build-xr-mvp stress-test-ai-work direct-xr-art build-xr-assets audit-xr-glb playtest-web-game web-3d-perf-budget
```

## Start it

Give the agent the idea and this request. Your time goes into the brief and the headset test.

```text
Use build-xr-mvp to turn this idea into a playable MVP: <your idea>.
Agree on the brief with me first. After my yes, work alone until mvp.mjs next
prints READY FOR THE HEADSET.
```

For a long run, put `/goal` in front in Claude Code or Codex, and allow `npm`, `npx`, `node` and `git` beforehand.

## Test builds online

With a `testSite` in the brief, every passed stage goes to one Vercel address that stays the same, so you can try the core loop on your headset while the agent goes on. Only versions that passed their checks are published.

- **In Claude, connect Vercel once.** For a new game you create the GitHub repository, and the agent sets up the site. Every push to `main` then goes live.
- **In Codex or without the connector,** run `npx vercel@69 login` once per computer.
- **Anyone with the address can open it.** The site holds only the built game, not your source.
- **AWS comes later.** When you decide to keep a game, give it its own address with [host-xr-app](../../skills/performance-hosting/host-xr-app/SKILL.md).
- **Check your plan.** Vercel's [free plan](https://vercel.com/docs/limits/fair-use-guidelines) is for non-commercial personal use.

## Why it works this way

| Choice | Reason |
| --- | --- |
| Two moments for the user | What to build and whether it feels right are the user's to judge. The rest can be checked by a script. |
| One interaction before anything else | The costly problems tend to appear once the main action already works: after a menu, a reset or a change of hands. |
| Smokes from the first stage, and red first | Tests written at the end describe the game as it was. A test that never failed may be checking nothing. |
| Looks after rules | Art gets replaced. The smokes show that the game still works underneath. |
| One agent, not the agent kit's Conductor | The Conductor schedules a feature batch that already exists, and its evidence needs a person to sign it off. It fits once the MVP exists and has independent features. |
| The brief can't change quietly | An agent working alone could otherwise reach the finish by lowering the bar. |
| Test builds on Vercel, kept games on AWS | A test site needs no bucket, certificate or DNS record, so a new idea costs you no setup. |
| The reason to stop is agreed in advance | After the work is done, almost any result looks worth one more week. |
| Cuts agreed in advance | Something playable at the end is worth more than a missing feature that was never questioned. |

## After the headset test

- **Play again:** put at most five notes into a new brief and repeat from "Make it a game".
- **It has independent features to add:** use the feature batches in [iwsdk-agent-kit](https://github.com/oscoDOTblog/iwsdk-agent-kit).
- **You want to keep it:** set up its own site with [host-xr-app](../../skills/performance-hosting/host-xr-app/SKILL.md).
- **You want to sell add-ons:** plan them now with [plan-xr-addons](../../skills/store-release/plan-xr-addons/SKILL.md) (draft), not before the free game is fun.
- **It is going to the store:** continue with [Quest store release](../quest-store-release/WORKFLOW.md).
