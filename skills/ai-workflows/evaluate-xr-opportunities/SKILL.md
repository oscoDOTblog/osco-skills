---
name: evaluate-xr-opportunities
description: "Screen and rank original XR game opportunities from Quest-first gap hypotheses and Roblox or other market evidence using hard eligibility gates, an editable 100-point rubric, evidence gaps, and Quest competitor checks."
---

# Evaluate XR Opportunities

Draft v0.11 template, **rubric v0.6: comedy and surprise first**. Run it manually and revise it after a real pilot. Do not claim that the process is automated or validated.

This file is the only place that holds the rubric version, weights and score limits. Other files point here, so change them here only.

## Separate eligibility from appeal

Start with the scout-game-trends hypothesis ID, query and competitor log, Roblox back-map and niche screen result. A screen result is a research signal, not rights or production eligibility.

Apply the gates before ranking. Mark each one pass, fail or unresolved. Any fail rejects. Any unresolved gate blocks a production greenlight, but a small test build can be proposed.

- **Rights**
  - Plan an original identity, assets, levels, audio, UI and mechanics implementation. Do not recreate a particular game.
  - For a proposed official port, require documented authorization that covers the relevant rights and XR commercialization.
  - Flag franchise, likeness and licensed material, and seek appropriate review.
- **Solo launch:** fun without matchmaking, with no reliance on an established player community.
- **Scope**
  - The core loop is one physical interaction that build-xr-mvp can prove with plain shapes, plus at most five must-haves.
  - The store-ready target is 4–6 weeks, with named assumptions and asset reuse.
- **XR fit** (Quest-first)
  - Look for physical verbs, comfortable movement, readable interactions, and feasible Quest performance and input.
  - Isolate the delight of the core physical action, without upgrade currencies, idle accrual, matchmaking, or licensed or source-specific content.
  - State what the flat comparator would do and why the interaction should be better in XR. A good mobile or desktop translation does not replace meaningful XR interaction.
  - The XR interaction score must be at least 3/5 for the shortlist. Below 3 fails this gate, and unknown stays unresolved. The score does not replace device evidence.
- **Dynamic feasibility** (for a core driven by timing or physics)
  - Assess input sampling, pose stability, release and timing tolerance, occlusion, feedback, recoverable errors, fatigue, standing space and the worst-case active physics load.
  - Do not assume force feedback or real weight. Specify controller or hand tracking, and compare equivalent objectives against flat input.
  - Treat PvP, social, economy or action confounds in the source as adjacent evidence until the standalone core is shown to carry the experience.
- **Add-ons:** five credible optional products or content expansions, with a satisfying free game.
- **Store and audience:** confirm current Meta guidance, age suitability, permissions, safety and privacy. Make no unverified compliance claim.

## Score independently

Score each dimension 0–5: 0 absent, 1 poor, 2 weak, 3 plausible, 4 strong, 5 exceptional. For every number, record the specific evidence or assumption, and say whether it is measured or a design judgment. Use unknown where no score can be defended.

| Dimension | Weight | Anchor for 5 |
| --- | ---: | --- |
| Organic content potential | 30 | Ordinary gameplay repeatedly generates distinct, immediately readable humorous, absurd or expectation-breaking moments across sessions |
| Evergreen demand | 14 | Recurring meaningful activity across year-spanning evidence windows, including non-event periods, and a durable loop |
| Mobile portability | 12 | Touch-first controls preserve the same satisfying core decisions and payoff with little redesign |
| XR interaction potential | 10 | Physical input is the core pleasure |
| Quest opportunity | 9 | Low competitive pressure and a specific underserved need with credible original differentiation |
| Desktop portability | 8 | Mouse/keyboard or controller preserve the core decisions and payoff with little redesign |
| Replayability | 6 | Systemic variance, skill growth or procedural goals |
| Development simplicity | 5 | Small scope, feasible implementation and defensible estimate |
| Add-on potential | 4 | Five meaningful optional expansions that fit the loop |
| Recent market momentum | 1 | Strong sustained comparable growth, not a one-day spike |
| Solo viability and asset reuse | 1 | Strong solo loop and verified reusable systems/assets |

**Evergreen demand anchors**

- 0: no durable demand.
- 1: new hit with weak evidence, or faded.
- 2: promising short history, or indirect weak signals.
- 3: an established family of games, but imperfect evidence for this specific loop.
- 4: strong current demand, and historical interest or corroboration across independent titles or periods, but incomplete year-spanning continuity outside events.
- 5: proven recurring meaningful demand across year-spanning comparable evidence, including non-event periods.
- Unknown: age, history or genre relevance is too uncertain to assess.

Age alone, historical peaks, single snapshots and the latest holiday events cannot justify a 5. Distinguish direct source history from adjacent genre evidence, and cap indirect-only support at 3.

**Recent momentum anchors**

Compare like-for-like recent windows, and use unknown if no comparable metric exists.

- 0: adverse or no demand.
- 1: weak or declining.
- 2: stable or limited.
- 3: modest growth.
- 4: strong growth.
- 5: sustained strong growth.

Solo launch remains a hard gate even if reuse is strong.

## Organic content potential: comedy and surprise first

Evaluate how well the loop generates amusing, absurd or startling short-form moments during ordinary player-led play. Do not score predicted views, existing creator reach, trailer quality, paid promotion or revenue.

The aim is a self-contained chain that a first-time viewer understands quickly: expectation → player action → unexpected consequence or reaction. Comedy and harmless surprise come first. Satisfying motion, routine mastery and attractive visuals support content but are not enough by themselves.

Use these **relative design priorities within the criterion**. They are not five new weights or a second additive calculation. Keep the single evidence-anchored 0–5 rating.

| Lens | Relative emphasis | What to look for |
| --- | ---: | --- |
| Comedy and absurdity | 35% | Visually readable incongruity, comic character/object reactions, absurd player decisions |
| Unexpected outcomes | 30% | A clear baseline expectation is broken by an unusual result or discovery |
| Unpredictable chain reactions | 20% | Interacting rules produce surprising, recoverable consequences; varied rather than predetermined |
| Visual satisfaction and skill | 10% | Execution, satisfying reversal/recovery, transformations that support the punchline |
| Spectacular visuals | 5% | Readable visual emphasis that reinforces a moment, not art quality alone |

- A moment may span lenses. Identify its primary payoff and supporting factors, and do not count the same event more than once.
- For every lens, weigh frequency, distinct variety, repeatability, evidence confidence, and how readable it is, including in a vertical crop.

**Ask of each candidate**

1. What is the intended task?
2. What plausible curiosity, wrong choice, tool combination or experiment might a player try?
3. What funny or unexpected, yet bounded, systemic outcome results, and how does it reset or recover?

**Prefer and avoid**

- Prefer mechanics whose normal interactions and optional experiments give diverse consequences from shared rules, not a constantly authored list of jokes, NPC lines or fixed random reveals.
- Distinguish emergent variation from staged outcomes, and from replayability, which is why players return.
- Choose safe fictional, audience-appropriate comedy and recoverable surprises.
- Do not reward harmful shock, cruelty, harassment, humiliation of real people, graphic injury, unsafe behavior, misleading editing or exploit-driven glitches.
- Do not claim that any type guarantees viral reach.

**Organic content anchors**

- 0: evidence that ordinary gameplay produces no compelling standalone moment.
- 1: an interesting clip relies on staging, extensive explanation, editing or a one-off authored gag; normal play offers little punchline potential.
- 2: a recognizable or satisfying payoff, occasional surprise, or a funny outcome that recurs or varies too little.
- 3: plausible repeatable, player-driven funny, absurd or expectation-breaking outcomes with readable setup, action and payoff and multiple possible variations, including normal play or safe recoverable mistakes.
- 4: credible evidence of recurring, distinct humorous or startling moment families from interacting mechanics, player choices or recoverable failure during ordinary play.
- 5: repeated distinct compelling humorous or expectation-breaking moments observed across multiple ordinary sessions of the proposed prototype, without staging or scripting each outcome.
- Unknown: not enough evidence even for a defensible hypothesis.

**Score limits**

- Visually pleasing routine interaction alone cannot score above 2.
- Design-only hypotheses can reach 3 but not 4 or 5. Label design judgments provisional.
- Comparable ordinary-play evidence may support a provisional 4 if it shows recurrence of the actual proposed mechanic.
- A 5 requires observation across multiple ordinary sessions of this game.
- Do not claim observed recurrence from a curated montage or a concept alone.

### Manual clip test

For new plans, identify distinct moment families where plausible within the approved loop, prioritize the cheapest falsifier, and propose the manual organic clip test: **10 minutes of uninterrupted ordinary play, at least 3 distinct compelling 10–30-second moments.**

- **Look for** funny or expectation-breaking outcomes. Record merely satisfying clips separately, and whether they qualify under the approved content goal.
- **Log for each moment**
  - timestamp, expected outcome, trigger or player choice, and actual outcome or reaction
  - primary lens, recovery and variation
  - readability in a vertical crop, and why a viewer who doesn't know the game would care
- **Reactions:** note spontaneous laughter, surprise, replay or a neutral reaction where observed. Never infer viewer reach from it.
- **Result:** compare actual counts and limitations to the target. Unmet is distinct from untested. Where feasible, repeat across fresh players or sessions before raising evidence-based scores.
- **Capture** only with authorization. Timestamp notes are enough: no publication, staged outcomes, extra progression or custom capture features.
- **Use:** the target is a decision aid, not a hard gate. A miss prompts a second look at the core loop or content strategy. Do not add scope to rescue it.
- **Existing approved briefs** keep their own content goal. Do not change their test or approval afterwards.

## Cross-platform portability (mobile and desktop scored separately)

Stay XR-first for Quest prototyping, and cross-platform by design. Assess an independently enjoyable mobile touch version and a desktop mouse/keyboard/controller version of the original core loop. Running the same WebXR code is not the same as good flat-screen gameplay.

**Record per platform**

- The mapping of input → decision → feedback → outcome, and what is kept or lost.
- Screen and performance constraints, and changes to UI, reach and accessibility.
- The smallest adapter boundary: shared gameplay state, rules and assets, with separate input, camera and UI.
- One equivalently scoped falsifier.
- **Mobile:** touch targets, gestures/drag/tap, occlusion, camera and framing, small display and plausible device performance.
- **Desktop:** input precision, camera and control scheme, aspect and UI, hardware and feedback.

**Keep apart**

- Portability (the core experience survives), simplicity (MVP cost), reuse (verified assets and systems) and XR fit (what embodied input adds). Do not double count.
- Design hypotheses, comparator evidence and actual device tests.
- A portability score does not show market validation, store compatibility, engine support or monetization. If a port is prioritized later, research that platform independently.

**Anchors, for each platform on its own**

- 0: the core action or payoff cannot meaningfully translate.
- 1: almost complete gameplay redesign required.
- 2: much of the central appeal is lost or relies on VR-only affordances.
- 3: meaningful mechanical adaptation needed, but the core decisions and payoff might survive.
- 4: the core preserves its appeal with mostly input/camera/UI adaptations.
- 5: natural platform-native input and direct translation of the core decisions, variation and payoff, with minimal mechanical redesign.
- Unknown: the mapping or constraints are too unclear for a defensible score. A defensible design mapping may get a provisional one.

For new plans, specify the target Quest interaction, a touch mapping, a desktop mapping, and shared gameplay state versus platform adapters. Park unapproved flat builds and device testing in later work. Designing for portability does not authorize implementing or launching every version, and do not promise concurrent releases.

## Competition-aware Quest opportunity

Separate market validation from competitive pressure. A small competing game may corroborate interest, but it does not prove demand or dominate a market. Record public rating count and written review count separately.

**Default rating-count bands per title** (research heuristics, not validated benchmarks)

| Public ratings | Band |
| --- | --- |
| 0–49 | Minimal footprint |
| 50–249 | Early niche |
| 250–999 | Open/emerging |
| 1,000–4,999 | Established |
| 5,000–19,999 | Major |
| 20,000+ | Potential leader |

- No band alone determines a score, HOLD, eligibility or commercial potential. Unknown never equals zero.
- Counts do not measure sales, retention, active players or revenue.
- Assess direct versus adjacent overlap, and cumulative or fragmented pressure.
- Assess release age, recent like-for-like rating-count growth and update cadence.
- Assess execution quality, physical depth, replayability, price and value, and recurring feedback, with sample-size caveats.
- A new title with rapid growth, or a credible upcoming competitor, can override the low-count signal.
- A low count alone proves neither poor execution nor whitespace.

**Quest opportunity anchors**

- 0: adequate evidence that the proposed experience has no defensible advantage against existing alternatives.
- 1: strong direct competitors already address most needs; meaningful differentiation is weak.
- 2: established competition or significant upcoming threats; substantive distinction remains difficult or unproven.
- 3: moderate or fragmented competition and a credible specific original advantage worth researching.
- 4: small/fragmented competitors and evidenced player pain points or underserved needs the design could address.
- 5: low observed competitive pressure, credible evidence of a specific unmet need, and a compelling original XR advantage.
- Unknown: competitor coverage or overlap, player need, or differentiation evidence is insufficient for a defensible score.

Label design judgments provisional. Market validation can be weak even when competitive pressure is low.

**When to hold**

- Direct overlap alone, or competitors below 1,000 ratings, is neither an automatic HOLD nor a greenlight.
- A competing loop can stay a research priority when all three are true:
  - The independent design has a specific meaningful improvement, such as embodied feel, depth, readability, systemic variation, quality or value.
  - There is credible evidence or a falsifiable hypothesis.
  - There is a reversible test.
- Hold if the unmet need or advantage is indefensible, a strong competitor already satisfies it, or another material blocker remains unresolved.
- Original identity, independent implementation and rights gates apply to every competitor. A cosmetic reskin or a recreation of a specific existing game never qualifies.
- Production eligibility still requires all gates and explicit approval.

## Recheck competitors before ranking

Review the Quest-first scan before ideation.

- **Evidence mix:** check it separately from age counts, and separate recent growth or decline from durable demand. A fresh same-day scan is discovery, not a completed 7-/14-day or ordinary-period confirmation.
- **Where to look:** the Quest/Horizon Store, relevant VR marketplaces, upcoming titles and devlogs, and current web results, for competitors and substitutes. Use role and physical-action terms.
- **What to record:** search date, region, device/platform, coverage, URLs, overlap, strengths, weaknesses and differentiation.
- **In development:** run an independent search immediately before ranking. Label planned versus released features and unknown status.
- **Confidence:** record market-validation confidence separately from competitive pressure, the unmet need and the strongest counterargument.
- **Gaps:** no result is not proof of an empty market. Mark Quest opportunity unknown when coverage is insufficient.
- **Adjacent audiences:** do not score a large one as direct demand for an untested role.
- **Eligibility:** record the difference between preferred 30-day CCU/rating band evidence and actual eligibility.
- **Platform behavior:** use official Meta documentation for how the platform works now.

## Add up the score

- Contribution = weight × score / 5. Add the known contributions.
- For unknowns, report the possible range, [known total, known total + unknown weight], and coverage, which is 100 minus the unknown weight.
- Never turn unknown into a favorable score or normalize partial evidence to 100.
- A shortlist requires all gates to pass, including the XR interaction minimum, a complete rubric and at least 75 points. Otherwise label it provisional, watchlist or reject.
- 75 points or more without all gates passing is a research priority only, not a shortlist or production greenlight.
- Scores and thresholds are decision aids, not probabilities.

Rank qualified candidates by score. Keep provisional candidates separate, and rank research priorities with their uncertainty. Report the strongest counterargument and the fastest falsification experiment.

### Earlier rubric versions

- v0.6 applies from now on. Keep v0.2–v0.5 reports as historical observations.
- For a comedy/surprise sensitivity pass, re-evaluate only the organic rating and preserve every other dimension and all gates. Label and justify any separate design change.
- When rescoring an old report, do it explicitly, record missing evidence as unknown, and keep the old totals and any changes to the design.
- Preserve owner rejections. Earlier research holds based solely on competition may be reviewed again under the competition-aware policy, with dated reasons.

## Propose a 72-hour test on paper

For a promising but unresolved hypothesis, propose a reversible 72-hour test. Do not force a prototype when no candidate merits one.

**It contains**

- one core physical loop, and named reusable systems and assets, verified versus hypothesized
- a same-task flat comparator, with touch and desktop mappings on paper
- ordinary-play clip hypotheses and measures
- time-boxed milestones, test measures, pass thresholds and explicit kill criteria

**For dynamic loops,** choose measures that suit the verb and agree on thresholds beforehand:

- input success and error rate, and unintentional tracking failures
- restart or recovery time
- subjective agency and comfort, and repeat choice without rewards
- a target-device performance check

Do not prescribe an input mode or a universal numeric threshold without a rationale.

**Limits**

- No code, repository, device test or deployment in the market and planning workflow.
- The test needs the user's explicit plan approval and an approved handover to the separate XR plan to MVP workflow.
- If that workflow later prepares an authorized review, use the Vercel-first gate. Defer AWS until the user approves the exact review build and separately authorizes AWS.
- Missing tests and approvals stay pending.

## Output

Copy [the report template](assets/template.md) into the planning folder's `mvp/research/` (plan-xr-mvp keeps it out of the game's repository), fill it with evidence and explicitly mark unknowns. Do not publish project-specific research, credentials, or unpublished business plans without authorization.
