# Market to XR plan

Find out what is worth building and end with one approved game plan in its own repository. Nothing gets built here. [XR plan to MVP](../xr-plan-to-mvp/WORKFLOW.md) builds the plan, in a new session.

The market scan is a manual research process; pilot findings are directional, not validation of demand transfer. The handover still requires explicit approval.

## Find gaps and demand

Start with what hands can do, then look for demand.

1. **Pick a physical verb,** then derive roles from it. Static: align/fit, mix/measure, tune/calibrate, inspect/classify, arrange/exhibit, prepare/serve. Dynamic: balance/stabilize, aim/redirect, intercept/catch, route/connect, detect/resolve. For dynamic loops, describe changing state, consequence and recovery, and distinguish motor skill from decision-making.
2. **Search Quest first** for unmet needs, including announced and in-development competitors.
3. **Then check Roblox.** Do players perform the same core action, and does demand last? Separate optional actions, flat button timing, and social or economy-dependent engagement from solo embodied play.

- Hold adjacent-only, holiday-driven or unconfirmed evidence rather than assuming a gap. Never equate missing data with zero demand.
- Start from dated evidence, and give last time's `decisions.md` to the scan so rejected concepts don't come back.

**Already have an idea?** Skip to "Write the plan".

**Check**

- Each hypothesis has dated searches by physical verb and by role, including dynamic precision where relevant, and an XR-native distinction that could be proven wrong.
- Released and upcoming Quest competitors are logged with dated rating counts or unknowns. Competitive pressure is separate from market validation.
- Each Roblox candidate has a sourced description, what players actually do, direct, adjacent or confounded fit, an evidence class, and comparable metrics or unknowns.
- Deduplicated games and evidence coverage are counted.
- Comedy and surprise hypotheses are recorded: expected versus actual consequence, and recurrence evidence or unknowns.
- Touch and desktop controls are mapped separately, with the payoff that survives, risks and unknowns.

## Rank the options

Check rights, scope and direct competitors before scoring, including an independent recheck of upcoming titles. Then rank what is left.

**Score with the current rubric** in [evaluate-xr-opportunities](../../skills/ai-workflows/evaluate-xr-opportunities/SKILL.md). It alone holds the current version, weights and score limits. Organic content weighs the most: can ordinary player choices, curiosity, experimentation and recoverable mistakes repeatedly produce distinct, funny, absurd or expectation-breaking 10–30-second moments?

**Evidence**

- Separate same-day discovery from later confirmation, and do not promote event spikes.
- Log evidence or design hypotheses, not inferred virality.
- For a dynamic core, record tracking, timing, recovery, comfort and performance risks, and the smallest system that could be reused.

**Competition**

- Separate market validation, competitive pressure and original differentiation.
- Use public rating-count bands with age, growth, quality and overlap, including upcoming risks. Below 1,000 ratings is a soft open-market signal. It doesn't prove demand or whitespace, and it isn't an automatic HOLD.
- Discard concepts with no defensible original advantage or with unresolved material blockers.
- Research holds based solely on competition can be reviewed again when warranted, without overriding owner rejections.

**Platforms**

- Quest stays the first target, with the rubric's minimum XR interaction score for the shortlist plus all gates.
- Score mobile touch and desktop controls separately, for keeping the same core decisions and payoff. That is not code compatibility or proven market demand.
- A strong port score does not waive XR fit or authorize a port.

**Earlier reports** keep their totals. Rescore them only as the skill describes.

**If no candidate qualifies,** record the decision and stop, or propose a reversible 72-hour experiment on paper. Do not force a prototype.

**Check**

- Upcoming titles were rechecked independently. Rights and the other gates are kept apart from the score.
- Same-day discovery, later confirmation and unresolved evidence stay distinct, and so do evidence, hypotheses and unknowns.
- Dynamic input, recovery, comfort, tracking and performance risks are explicit.
- Scores use the current rubric, weights and score limits in evaluate-xr-opportunities, and the report names its version.
- No concept is on HOLD only because of competitors below 1,000 ratings, and rating count is not treated as market validation.
- If no candidate qualifies, the work stops or proposes a reversible test on paper.

## Write the plan

If a candidate qualifies or the owner explicitly requests a research experiment, turn it into one original game: a one-page plan, and the brief the build agent works from.

The brief holds:

- the core loop, up to five must-haves, what to cut first, and limits
- the slowest headset it has to run on, Quest 2 by default
- what the headset test has to show
- comedy and surprise hypotheses: intended task, player choice, expected versus actual consequence, and recovery
- the target of the manual clip test: 3 distinct clips in 10 minutes of play
- what the build agent may do alone

The plan also separates shared rules and assets from touch and desktop input/UI adapters. Defer all unapproved flat-platform implementation and tests.

Challenge the plan here, while changing it is free.

**Check**

- Someone who reads only the plan and the brief could build the game.
- They include player-driven comedy and surprise hypotheses, and the target of the manual clip test.
- Shared rules and assets are separate from the touch and desktop adapters, and unapproved ports are deferred.
- No game code exists yet.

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
