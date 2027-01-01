# Market to XR plan

Find out what is worth building and end with one approved game plan in its own repository. Nothing gets built here. [XR plan to MVP](../xr-plan-to-mvp/WORKFLOW.md) builds the plan, in a new session.

The market scan and the handover haven't been used for a real game yet.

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

## Install the skills used across these steps

```sh
npx skills add oscoDOTblog/osco-skills --skill scout-game-trends evaluate-xr-opportunities plan-xr-mvp stress-test-ai-work build-xr-mvp
```

## Start it

```text
Follow the Market to XR plan workflow. Research first, then show me one finished
plan. Build nothing. After my yes, ask me for a repository.
```

With your own idea, use this instead: `Use plan-xr-mvp to plan this game: <your idea>. Build nothing.`

## Why it works this way

| Choice | Reason |
| --- | --- |
| No game code before the yes | A demo of an unapproved concept costs hours and makes it harder to say no. |
| One finished plan, not a list | A yes or no to one worked-out plan is easier than choosing between five rough ideas. The runner-up is named in the plan. |
| The repository comes after the yes | Rejected concepts leave no empty projects behind, and the research stays out of a public one. |
| The reason to stop is agreed in advance | After the work is done, almost any result looks worth one more week. |
| A separate workflow builds | If a new agent can't work from the plan alone, the plan wasn't finished. |

## What comes next

- **You said yes:** start [XR plan to MVP](../xr-plan-to-mvp/WORKFLOW.md) in a new session, with the line the agent gives you.
- **You said no:** the reason goes into `decisions.md` for the next scan.
