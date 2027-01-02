# XR plan to MVP

Turn an approved plan into an IWSDK game you can play on a headset. The agent works alone, and you judge the result. No approved plan yet? [Market to XR plan](../market-to-xr-plan/WORKFLOW.md) comes first, also for your own ideas.

It has made one small trial game, from a brief written in the same session.

## Open the approved plan

Clone the game's repository in a new session and read the plan and the brief. Without an approval, or if the plan changed after it, build nothing. If something is missing to build from these two files, ask now, in one message. An answer that changes the plan needs a new yes.

**Check** — The runner shows the first stage, which it only does for a plan that is approved and unchanged.

## Start from something that runs

Scaffold around the plan with IWSDK's planner and blocks, commit the untouched starter, and add iwsdk-agent-kit for its runtime guard. Stay with one agent. Record anything that already fails, so it isn't blamed on new code later. If the brief has a test site, create it now, while the user is there.

**Check** — The untouched starter builds, enters XR in the emulator and logs no errors.

## Prove the core loop

Build the one interaction with plain shapes: start, grab, act, see the result, start again. No art, no second mechanic. Problems after a menu, a reset or a change of hands show up here. With a test site the user can try it now, which is the cheapest moment to stop.

**Check** — Real controller input completes the loop twice without reloading, once with each hand.

## Make it a game

Add the must-haves one at a time. Each gets a smoke that fails before the feature exists and passes after. After three failed tries the agent cuts, simplifies or changes approach. It writes small decisions down and does not ask.

**Check** — Every must-have passes its own smoke or is listed as cut, and a round starts, ends and restarts.

## Give it one look

Dress the working game with the starter's scene kits, props and sounds. Model only what the pitch needs, within one style and within what a Quest 2 can draw. Compare pictures of the start, the action and the end with the brief, because passing smokes say nothing about the look.

**Check** — The pictures match the brief, the first thing to use is visible and in reach, and all smokes still pass.

## Try to break it

Test the production build, not only the dev server. Let a robot press random keys, resize and lose the graphics. Have a fresh reviewer look for whatever would spoil the first playtest. Fix, and add nothing new.

**Check** — The production build survives the robot, the download is within its limit and no finding that blocks a playtest is open.

## Hand over for the headset

Write the report: how to open it, a ten-minute headset test, what works, what was cut, what was decided and what is parked. The test site already has the last passed stage. The user plays it, ideally after someone who has never seen it, and compares it with the goals in the brief. When the approved brief includes organic content goals, log the manual clip test during normal play (default: 10 minutes, at least 3 distinct compelling 10–30-second moments). Record timestamps, action and payoff, legibility and actual count. For comedy/surprise-first approved plans, log expected vs actual outcome, recovery, and player reactions if observed; distinguish qualifying funny/surprising clips from merely satisfying ones. Preserve the original test in frozen briefs. No staged outcomes, capture tooling or publishing required. Mark pending until human play, or not planned for older briefs. Evaluate this separately from the headset stop criterion. Then they choose to go on, change one thing or drop it.

**Check** — The user can open the game and has the test in hand. Comfort, reach and frame rate on the device are marked untested; approved organic content test is included and pending human play, or not planned for older briefs.

## Install the skills used across these steps

```sh
npx skills add oscoDOTblog/osco-skills --skill build-xr-mvp direct-xr-art build-xr-assets audit-xr-glb playtest-web-game web-3d-perf-budget stress-test-ai-work
```

## Start it

Market to XR plan ends with this line, with the address filled in:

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
- **Check your Vercel account.** The [free plan](https://vercel.com/docs/limits/fair-use-guidelines) is for non-commercial personal use.

## Why it works this way

| Choice | Reason |
| --- | --- |
| Only an approved plan gets built | What to build is the user's call. The agent can't start on a concept nobody said yes to. |
| One moment for the user at the end | Whether it feels right is the user's to judge. The rest can be checked by a script. |
| One interaction before anything else | The costly problems tend to appear once the main action already works: after a menu, a reset or a change of hands. |
| Smokes from the first stage, and red first | Tests written at the end describe the game as it was. A test that never failed may be checking nothing. |
| Looks after rules | Art gets replaced. The smokes show that the game still works underneath. |
| One agent, not the agent kit's Conductor | The Conductor schedules a feature batch that already exists, and its evidence needs a person to sign it off. It fits once the MVP exists and has independent features. |
| The plan can't change quietly | An agent working alone could otherwise reach the finish by lowering the bar. |
| Test builds on Vercel, kept games on AWS | A test site needs no bucket, certificate or DNS record, so a new idea costs you no setup. |
| Quest 2 as the slowest headset | A game that holds its frame rate there has room to spare on Quest 3. Slimming one down afterwards costs far more. Meta takes new Quest 2 games until December 2027. |
| Cuts agreed in advance | Something playable at the end is worth more than a missing feature that was never questioned. |

## After the headset test

- **Play again:** give your notes to [XR playtest rounds](../xr-playtest-rounds/WORKFLOW.md), part 4. You pick up to five changes per round.
- **It has independent features to add:** use the feature batches in [iwsdk-agent-kit](https://github.com/oscoDOTblog/iwsdk-agent-kit).
- **Drop it:** add the reason to `decisions.md` for the next scan.
- **You want to keep it and it needs real art:** continue with [XR MVP to objects](../xr-mvp-to-objects/WORKFLOW.md), part 3.
- **You want to keep it online:** set up its own site with [host-xr-app](../../skills/performance-hosting/host-xr-app/SKILL.md).
- **You want to sell add-ons:** plan them now with [plan-xr-addons](../../skills/store-release/plan-xr-addons/SKILL.md) (draft), not before the free game is fun.
- **It is going to the store:** continue with [Quest store release](../quest-store-release/WORKFLOW.md).
