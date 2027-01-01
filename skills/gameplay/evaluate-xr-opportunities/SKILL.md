---
name: evaluate-xr-opportunities
description: "Screen and rank original XR game opportunities from Quest-first gap hypotheses and Roblox or other market evidence using hard eligibility gates, an editable 100-point rubric, evidence gaps, and Quest competitor checks."
---

# Evaluate XR Opportunities

Draft v0.9 template (rubric v0.5). Run manually and revise after a real pilot; do not claim the process is automated or validated.

## Separate eligibility from appeal

Start with the scout-game-trends hypothesis ID, query/competitor log, Roblox back-map and niche screen result. A screen result is a research signal, not rights or production eligibility. Apply gates before ranking. Status each pass, fail or unresolved; any fail rejects and any unresolved blocks a production greenlight (a small test build can be proposed).

- Rights: plan an original identity, assets, levels, audio, UI, and mechanics implementation. Do not recreate a particular game. If an official port is proposed, require documented authorization covering the relevant rights and XR commercialization. Flag franchise/likeness/licensed material and seek appropriate review.
- Solo launch: fun without matchmaking; no reliance on established player community.
- Scope: the core loop is one physical interaction that build-xr-mvp can prove with plain shapes, plus at most five must-haves; store-ready target 4–6 weeks, with named assumptions and asset reuse.
- XR fit (Quest-first; minimum XR interaction score 3/5 for shortlist eligibility, without replacing device evidence): physical verbs, comfortable movement, readable interactions, feasible Quest performance and input. Isolate the delight of the core physical action without upgrade currencies, idle accrual, matchmaking, or licensed/source-specific content; state what the flat comparator would do and why the interaction should be better in XR. A good mobile/desktop translation is not a substitute for meaningful XR interaction; a score below 3 fails this Quest-first gate, and unknown stays unresolved.
- Dynamic feasibility: for a timing/physics-driven core, explicitly assess input sampling, pose stability, release/timing tolerance, occlusion, feedback, recoverable errors, fatigue/standing space and worst-case active physics load. Do not assume force feedback or real weight; specify controller or hand tracking and compare equivalent objectives against flat input. Treat source PvP/social/economy/action confounds as adjacent evidence until the standalone core is shown to carry the experience.
- Add-ons: five credible optional products or content expansions with a satisfying free game.
- Store and audience suitability: confirm current Meta guidance, age suitability, permissions, safety and privacy; no unverified compliance claim.

## Score independently

Use scores 0–5: 0 absent, 1 poor, 2 weak, 3 plausible, 4 strong, 5 exceptional. For a numeric score, record a specific evidence/assumption and distinguish measured from design judgment. Use unknown where no defensible score exists.

| Dimension | Weight | Anchor for 5 |
| --- | ---: | --- |
| Organic content potential | 30 | Ordinary gameplay repeatedly generates distinct, immediately readable short-form moments across sessions |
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

Evergreen scoring anchors: 0 no durable demand; 1 new hit/weak evidence or faded; 2 promising short history or indirect weak signals; 3 established family of games but imperfect evidence for this specific loop; 4 strong current demand and historical interest/corroboration across independent titles or periods, but incomplete year-spanning non-event continuity; 5 proven recurring meaningful demand across year-spanning comparable evidence including non-event periods. Unknown when age/history/genre relevance is too uncertain to assess. Age alone, historical peaks, single snapshots and latest holiday events cannot justify a 5. Distinguish direct source history from adjacent genre evidence; cap indirect-only support at 3. Momentum uses comparable recent windows (0 adverse/no demand; 1 weak/declining; 2 stable/limited; 3 modest growth; 4 strong growth; 5 sustained strong growth); use unknown if no comparable metric exists. Solo launch remains a hard gate even if reuse is strong.

Organic content potential (30/100, the highest-weighted dimension) measures whether the core loop naturally generates short-form video moments during normal play, not the size of an influencer audience, existing view counts, trailer quality, paid promotion or the likelihood of going viral. Consider visible cause → action → payoff, surprise or skill, understandable stakes without lengthy narration, frequency, variety, and legibility in ordinary first-person capture (including a vertical crop). Distinguish this from replayability (why a player returns). Prioritize mechanics that repeatedly produce fresh standalone clips: setup/action/payoff, recoverable failures, surprising systemic combinations, skill mastery, visible transformations, or funny consequences. Avoid dependent scripted gags, repetitive fixed reveals and content that requires paid acquisition or a constant stream of manually authored scenarios. Assess shareability in a normal vertical crop, not guaranteed reach or sustainable revenue. Record the specific event-producing mechanics, example moments, frequency evidence, and whether observations come from the proposed prototype, comparable ordinary gameplay, or design hypotheses. Do not reward staged glitches, harassment, sensational edits, or unsafe behavior. An attractive montage may demonstrate a moment, not its normal frequency.

Organic content anchors (0–5):
- 0: ordinary gameplay offers no compelling standalone moment, supported by evidence.
- 1: moments require substantial explanation, staging or editing to become interesting.
- 2: occasional recognizable payoff, but limited variety or frequency.
- 3: a plausible recurring, self-contained moment with a visible action and payoff.
- 4: several distinct kinds of moment emerge from interacting mechanics, skill, variation or recoverable mistakes, with credible evidence of recurrence.
- 5: repeatable, distinct, compelling moments observed across multiple ordinary play sessions, without scripting.
- Unknown: insufficient evidence to justify a score. Label design judgments provisional; design-only hypotheses can reach 3 but not 4 or 5. Comparable ordinary-play evidence may support a provisional 4 if it demonstrates recurrence of the actual proposed mechanic; 5 requires observation across multiple ordinary sessions of the proposed game. Do not claim observed recurrence from a concept or a curated highlight reel alone.

For new plans, identify multiple distinct moment families where plausible (not extra features), prioritize organic evidence in the cheapest falsifier, and write hypotheses and a manual 10-minute organic clip test: aim for at least 3 distinct, compelling 10–30-second moments from uninterrupted ordinary play, with no staged outcomes, extra progression or custom capture features. Log timestamps, moment type, trigger/action/payoff, readability in a vertical crop, and why a viewer would care. A person unfamiliar with the game should be able to understand the moment without a long explanation. Log the actual count and limitations; distinguish an unmet target from an untested target. Capture only with authorization; timestamp notes suffice for the test, and publication is not required. The test is a decision aid, not a new hard eligibility gate or a prediction of views. A failed clip target prompts reconsideration of the core loop/content strategy, not automatic rejection.

## Cross-platform portability (mobile and desktop scored separately)

Remain XR-first for Quest prototyping, cross-platform by design. Assess an independently enjoyable mobile touch version and desktop mouse/keyboard/controller version of the original core loop; do not confuse the ability to run the same WebXR code with good flat-screen gameplay. Record per platform: mapping of the input → decision → feedback → outcome; what is retained/lost, screen and performance constraints, UI/reach/accessibility changes, smallest adapter boundary (shared gameplay state/rules/assets, separate input/camera/UI), and one equivalently scoped falsifier. Mobile: touch targets, gestures/drag/tap, occlusion, camera/framing, small display and plausible device performance. Desktop: input precision, camera/control scheme, aspect/UI, hardware and feedback. Do not assume market validation, store compatibility, engine support or monetization from a portability score; if a port is prioritized later, research that platform independently. Distinguish portability (core experience preserved) from simplicity (MVP cost), reuse (verified assets/systems) and XR fit (what embodied input adds). Do not double count or promise concurrent releases.

Score each platform independently, using 0–5; report design hypotheses, comparator evidence, and actual device tests separately. A defensible design mapping may receive a provisional score; mark unknown if mapping or constraints are too unclear.
- 0: core action/payoff cannot meaningfully translate.
- 1: almost complete gameplay redesign required.
- 2: much of the central appeal is lost or relies on VR-only affordances.
- 3: meaningful mechanical adaptation needed, but the core decisions and payoff might survive.
- 4: core preserves its appeal with mostly input/camera/UI adaptations.
- 5: natural platform-native input and direct translation of the core decisions, variation and payoff, with minimal mechanical redesign.
- Unknown: insufficient evidence even for a defensible mapping.

For new plans, specify the target Quest interaction, a touch mapping and a desktop mapping, and shared gameplay state versus platform adapters. Park unapproved flat builds/device testing in later work. Designing for portability does not authorize implementing or launching all versions.

## Competition-aware Quest opportunity

Separate market validation from competitive pressure: a small competing game may corroborate interest but does not prove demand or dominate a market. Record public rating count and written review count separately. Default rating-count bands per title (research heuristics, not validated benchmarks): 0–49 minimal footprint; 50–249 early niche; 250–999 open/emerging; 1,000–4,999 established; 5,000–19,999 major; 20,000+ potential leader. No band alone determines a score, HOLD, eligibility, or commercial potential. Unknown never equals zero; counts do not measure sales, retention, active players or revenue. Assess direct versus adjacent overlap, cumulative/fragmented pressure, release age, recent like-for-like rating-count growth, update cadence, execution quality, physical depth, replayability, price/value and recurring feedback with sample-size caveats. A new title with rapid growth or a credible upcoming competitor can override the low-count signal. A low count alone proves neither poor execution nor whitespace.

Quest opportunity anchors (0–5):
- 0: adequate evidence that the proposed experience has no defensible advantage against existing alternatives.
- 1: strong direct competitors already address most needs; meaningful differentiation is weak.
- 2: established competition or significant upcoming threats; substantive distinction remains difficult or unproven.
- 3: moderate or fragmented competition and a credible specific original advantage worth researching.
- 4: small/fragmented competitors and evidenced player pain points or underserved needs the design could address.
- 5: low observed competitive pressure, credible evidence of a specific unmet need, and a compelling original XR advantage.
- Unknown: competitor coverage or overlap, player need, or differentiation evidence is insufficient for a defensible score. Label design judgments provisional; market validation can be weak even when competitive pressure is low.

Sub-1,000 direct competitors do not automatically trigger HOLD. A competing loop can remain a research priority when the proposed independent design has a specific meaningful improvement (e.g. embodied feel, depth, readability, systemic variation, quality or value), credible evidence or a falsifiable hypothesis, and a reversible test. Hold if the unmet need/advantage is indefensible, a strong competitor already satisfies it, or another material blocker remains unresolved. Original identity, independent implementation, and rights gates remain unchanged for all competitors; a cosmetic reskin or specific existing-game recreation never qualifies. Production eligibility still requires all gates and explicit approval.

Rubric versions: v0.5 applies prospectively, with v0.2–v0.4 reports preserved as historical observations. Use explicit retrospective rescoring with missing evidence recorded as unknown, retain old totals and state changes to the design. Preserve owner rejections; earlier research holds based solely on competition may be re-reviewed under the competition-aware policy with dated reasons.

Contribution = weight × score / 5. Add known contributions; for unknowns report the possible score range [known total, known total + unknown weight] and coverage (100 minus unknown weight). Never convert unknown into a favorable score or normalize partial evidence to 100. A shortlist requires all gates pass (including XR interaction ≥3/5), complete rubric and ≥75; otherwise label provisional/watchlist/reject. Scores and thresholds are decision aids, not probabilities.

Review the Quest-first scan before ideation. Check the evidence-class mix separately from age counts, and separate recent growth/decline from durable demand. A fresh same-day scan is discovery, not a completed 7-/14-day or ordinary-period confirmation. Recheck Quest/Horizon Store, relevant VR marketplaces, upcoming titles/devlogs and current web results for competitors and substitutes using role and physical-action terms. Record search date, region, device/platform, coverage, URLs, overlap, strengths, weaknesses and differentiation. Run an independent in-development competitor search immediately before ranking; label planned versus released features and unknown status. Apply the competition-aware anchors above; direct overlap and sub-1,000 ratings alone are neither automatic HOLD nor a greenlight. Record market-validation confidence separately from competitive pressure, the unmet need and the strongest counterargument. Lack of a result is not proof of an empty market; mark Quest opportunity unknown when coverage is insufficient. Do not score a large adjacent audience as direct demand for an untested role. Record the difference between preferred 30-day CCU/rating band evidence and actual eligibility. For current platform behavior use official Meta documentation.

For a promising but unresolved hypothesis, propose a reversible 72-hour test on paper: one core physical loop, named reusable systems/assets (verified vs hypothesized), same-task flat comparator (touch and desktop mappings on paper), ordinary-play clip hypotheses and measures, time-boxed milestones, test measures, pass thresholds and explicit kill criteria. For dynamic loops, include input success/error rate, unintentional tracking failures, restart/recovery time, subjective agency/comfort, repeat choice without rewards, and a target-device performance check; choose measures appropriate to the verb and preagree thresholds. Do not prescribe an input mode or a universal numeric threshold without a rationale. No code, repo creation, device test or deployment in the market/planning workflow. It needs the user's explicit plan approval and approved handover to the separate XR plan to MVP workflow. If that workflow later prepares an authorized review, use the Vercel-first gate and defer AWS until the user approves the exact review build and separately authorizes AWS. Missing tests/approvals stay pending. Do not force a prototype when no candidate merits one. A complete ≥75-point score without all gates passing is research priority only, not a shortlist or production greenlight.

Rank qualified candidates by score; separate provisional candidates and rank research priorities with uncertainty. Report strongest counterargument and fastest falsification experiment.

## Output

Copy [the report template](assets/template.md) into the planning folder's `mvp/research/` (plan-xr-mvp keeps it out of the game's repository), fill it with evidence and explicitly mark unknowns. Do not publish project-specific research, credentials, or unpublished business plans without authorization.
