---
name: plan-xr-mvp
description: "Turn XR market research or the user's own idea into one original game plan, get it approved, and hand it to a separate build agent in a new repository. Use when asked to plan a VR or MR game, choose what to build, or prepare an MVP brief. Writes no game code. Use build-xr-mvp for the build."
---

# Plan an XR MVP

One session plans and another builds. This one ends with a plan the user approved, in the game's own repository. Nothing gets built from a concept nobody said yes to.

**Before the yes:** write only the planning files. No game code, scaffold, repository, website or paid assets, not even as a demo. If a question can only be settled by trying it, say so in the plan.

- [plan.md](assets/plan.md) is the plan the user reads
- `mvp.mjs` and the brief template come with [build-xr-mvp](../build-xr-mvp/SKILL.md). Set `BUILD` to that skill's folder

Needs Node 22.12+ and git. The handover was tested with local repositories. Nobody has planned a real game with this skill yet.

## 1. Start the folder

Make a folder with the game's working name and run `node "$BUILD/scripts/mvp.mjs" init` in it. Everything goes into its `mvp/` folder.

- **From research:** put the scan and the ranking in `mvp/research/`. Plan only the leading candidate.
- **From the user's own idea:** skip the market scan. Look for close competitors on Quest once, and say in the plan that demand wasn't researched.

## 2. Write the plan

Copy `assets/plan.md` to `mvp/plan.md` and fill it in, about one page. Keep sources, numbers and candidate lists in `mvp/research/`, because the plan may end up in a public repository.

- **Use general demand, never a particular game.** No copied characters, levels, text, music or names. Name three design choices of your own. One has to be an interaction that works because the player's hands are in the space.
- **Keep it small.** One interaction that is fun with plain boxes, and a round of a few minutes. Progression and longer sessions come later.
- Choose posture, hands or controllers, reach and movement. Plan for either hand.
- **Plan for Quest 2 as the slowest headset.** Keep few things moving or visible at once, and don't rely on color or depth from the room, which Quest 2 doesn't have. If the idea needs them, say that it is for Quest 3 only. New Quest 2 games have to be submitted by December 2027, so say so when the plan may take longer.
- Specify how the same original game state, decisions and payoff could map to mobile touch and desktop mouse/keyboard/controller input; document expected UI/camera adapters, unresolved constraints and what shared rules/assets can be preserved. Keep both ports in `later` unless explicitly approved for this build. Do not add platform-specific implementations or validation to a Quest-only MVP.
- Organic content is the highest ranking criterion. Prefer comedy, absurd surprises and unpredictable recoverable consequences over merely satisfying interactions or spectacle. Name distinct moment hypotheses from the same core rules: intended task, player choice/curiosity/mistake, expected vs actual punchline/reaction and recovery. Avoid staged jokes, harmful shock, extra NPCs or mechanics merely to generate footage. Do not bolt on capture features. Agree on the manual organic clip target: 10 minutes of ordinary gameplay, at least 3 distinct compelling 10–30-second moments with a readable action and payoff. Note that it tests sustainable moment-generation potential, not guaranteed virality or a mandatory go/no-go outcome. Log ordinary-play outcomes, qualifying funny/surprising clips separately from merely satisfying ones, and unprompted player reactions where observed. An unmet target calls for reassessing the core loop or content strategy.
- List what can be reused, and check permission before counting on licensed assets.
- Describe add-on ideas in one line under `later`. Plan them with plan-xr-addons only when the user keeps the game after a headset test.
- If one object has to look a certain way, settle its picture now with model-from-concept-art, or leave it for after the headset test.

## 3. Fill in the brief

The build agent works from `mvp/brief.json`. Decide everything you can. Collect at most five questions the user has to answer, and ask them together with the finished plan, each with the answer you'd choose.

| Key | What to put |
| --- | --- |
| `pitch`, `fun` | One sentence each: what the player does, and what should be true if it's fun. The headset test asks about `fun` |
| `loop` | The one interaction, from start to start again |
| `test` | What the headset test has to show, agreed before anyone is attached to the result. `firstActionSeconds`: how soon a new player does the right first thing. `whyVr`: what a flat screen would lose. `stop`: the result that ends the idea, such as "nobody wants a second round". `organicContent`: fill `hypotheses` with specific natural, funny or expectation-breaking moment types (expected vs actual consequence and recovery); keep the default 10-minute / 3 distinct / 10–30-second target unless the user explicitly approves different values. This is a manual observation, separate from `stop` |
| `player` | Posture, input, and minutes per round. `slowest` is the weakest headset it has to run on, Quest 2 by default. Use Quest 3 only if the user agrees |
| `must` | 1 to 5 things on top of the loop. `do` is the player's action, `see` is what the game shows. Leave out anything the loop already covers |
| `cuts` | Ids from `must` to give up, least important first |
| `later` | Good ideas that aren't in this version, including unapproved mobile/desktop adapters and tests |
| `limits` | Tries per failing check, and hours for the whole build. The clock starts with the build agent's first check |
| `allow` | What the build agent may do alone. `push` is needed to save its work to the repository and for test builds through the Vercel connector. `testSite` is a new Vercel project name such as `my-game` or `my-team/my-game`. Say that anyone with the address can open it. Spending money and extra agents are off unless the user says yes |
| `smoke` | The command for the computer that will build the game. On a machine without a graphics card use `npm run runtime -- run --require-server -- node`. Checks that depend on speed, such as throws, aren't reliable there |

## 4. Challenge it once

Use stress-test-ai-work on the plan. Which assumption would make a well-built version boring? If the action isn't fun with plain boxes, change the action now. Then read only `plan.md` and `brief.json`, as the build agent will. Anything you still need from the chat belongs in one of them.

## 5. Ask for the yes

Show the plan in the chat: the game in one sentence, why this one, the strongest argument against it, the loop, the must-haves, what gets cut first, which headset result ends the idea, the organic content hypotheses and manual clip target, the mobile/desktop mapping and scope parked for later, and what the build agent may do alone. Then offer four answers: **build it, change something, try another candidate, or stop.**

- Only a clear yes to this plan counts. "Looks interesting" or silence doesn't. Never approve it yourself.
- **Yes:** run `mvp.mjs approve "<name>"`. It freezes the plan and the brief. Any later change needs a new yes.
- **No:** add the concept and the reason to `mvp/research/decisions.md`. Give that file to the next scan, so it isn't suggested again.

## 6. Ask for a repository, then hand over

Only now ask the user to create an **empty** GitHub repository, with no README, license or .gitignore, and to send the link. Suggest a name. Recommend private unless they want the plan to be public. With a test site on Vercel's free plan, mention that Vercel can block commits to a private repository that don't come from the account's owner. Don't create the repository yourself.

```sh
node "$BUILD/scripts/mvp.mjs" handover https://github.com/me/my-game
```

It refuses a plan that isn't approved or has changed, and a repository that isn't empty. It pushes the plan, the brief and the approval, and leaves the research out. Add `--with-research` only after you checked that the repository is private.

Give the user the line it prints, for a **new** session. Then stop. If they ask you to build it here, explain once that a fresh agent shows whether the plan is complete, and follow their choice.
