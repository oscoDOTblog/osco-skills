# Market to XR plan

Find out what is worth building and end with one approved game plan in its own repository. Nothing gets built here. [XR plan to MVP](../xr-plan-to-mvp/WORKFLOW.md) builds the plan, in a new session.

The market scan is a manual research process; pilot findings are directional, not validation of demand transfer. The handover still requires explicit approval.

## Find gaps and demand

Start from reusable physical verbs (align/fit, mix/measure, tune/calibrate, inspect/classify, arrange/exhibit, prepare/serve; also balance/stabilize, aim/redirect, intercept/catch, route/connect, detect/resolve), then derive roles. For dynamic loops describe changing state, consequence and recovery, and distinguish motor skill from decision-making. Search Quest first for unmet needs, including announced and in-development competitors. Then check whether Roblox players perform the same core action and show lasting demand; separate optional actions, flat button timing and social/economy-dependent engagement from solo embodied play. Hold adjacent-only, holiday-driven, or unconfirmed evidence rather than assuming a gap. Never treat missing data as zero demand. Start from dated evidence, and give last time's `decisions.md` to the scan so rejected concepts don't come back. **Already have an idea?** Skip to "Write the plan".

**Check** — Each hypothesis has dated physical-verb and role searches (including dynamic precision as relevant), released/upcoming Quest competitors, dated rating counts/bands or unknowns, pressure separate from market validation, and a falsifiable XR-native distinction. Each Roblox candidate has a sourced description, actual action/agency, core/adjacent or confounded fit, evidence class, comparable metrics or explicit unknowns. Deduplicated identity and evidence coverage counts recorded. Organic content hypotheses and source evidence or unknowns recorded. Separate mobile touch and desktop control mappings, preserved payoff, risks and unknowns are recorded.

## Rank the options

Check rights, scope and direct competitors before scoring, including an independent upcoming-title recheck. Then rank what is left. Separate same-day discovery from later confirmation, and do not promote event spikes. If no candidate qualifies, record the decision and stop or propose a reversible 72-hour experiment on paper; do not force a prototype. For a dynamic core, explicitly record tracking/timing/recovery, comfort and performance risks and the smallest system that could be reused. Separate market validation, competitive pressure and original differentiation. Use public rating-count bands and age/growth/quality/overlap, including upcoming risks; sub-1,000 ratings are a soft open-market signal, not proof of demand or whitespace and not an automatic HOLD. Discard concepts with no defensible original advantage or unresolved material blockers; re-review research holds based solely on competition when warranted without overriding owner rejections.

Rubric v0.5 prioritizes organic content potential (30/100), evergreen demand (14), mobile portability (12), XR interaction (10), Quest opportunity (9), desktop portability (8), replayability (6), development simplicity (5), add-ons (4), momentum (1), solo viability/reuse (1). Can ordinary gameplay generate distinct, understandable 10–30-second moments from its mechanics, repeatedly and without staged content? Log evidence or design hypotheses, not inferred virality; design-only organic scores are capped at 3/5. Score mobile touch and desktop controls separately for preserving the same core decisions/payoff, not code compatibility or proven market demand. A strong port score does not waive XR fit or authorize a port. Keep Quest as the initial target with a minimum XR interaction score of 3/5 for shortlist eligibility plus all existing gates. Preserve old v0.2–v0.4 reports; explicitly rescore while retaining old totals and uncertainty.

**Check** — Independent upcoming-title recheck, rights and other gates kept apart from the 100-point score. Same-day discovery, later confirmation, and unresolved evidence stay distinct. Dynamic input/recovery, comfort, tracking and performance risks are explicit. Rubric v0.5 makes organic content potential the highest weight (30/100; design-only capped at 3/5), adds mobile portability (12) and desktop portability (8), reduces XR interaction to 10 but retains a minimum score of 3/5 for Quest shortlist eligibility; sub-1,000-rated competitors do not automatically HOLD a concept, and rating count is not market validation. Evidence versus hypotheses and unknowns remain distinct from gates. If no candidate qualifies, stop or propose a reversible test on paper.

## Write the plan

If a candidate qualifies or the owner explicitly requests a research experiment, turn it into one original game: a one-page plan, and the brief the build agent works from. The brief holds the core loop, up to five must-haves, what to cut first, limits, what the headset test has to show, organic content hypotheses and a manual 10-minute / 3-distinct-clip target, and what the build agent may do alone. The plan documents shared rules/assets versus touch and desktop input/UI adapters; defer all unapproved flat-platform implementation and tests. Challenge the plan here, while changing it is free.

**Check** — Someone who reads only the plan and the brief could build the game, including the manual organic content test hypotheses and target; the plan documents shared rules/assets and separate touch/desktop adapters with unapproved ports deferred; no game code exists yet.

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
