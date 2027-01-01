# Market to XR game

Draft v0.5 manual template for deciding what to build: find durable demand and turn it into one original Quest/WebXR concept. It ends with an approved concept, and [Idea to XR MVP](../idea-to-xr-mvp/WORKFLOW.md) builds it. Already have an idea? Start there instead. Default to **Quest-first reverse discovery: identify an XR-native opportunity, then back-map it to evergreen Roblox demand**. Use Roblox-first only for an explicitly requested trend follow-up or documented exception. Repeat weekly only after evidence collection proves useful; nothing here schedules a scan or authorizes a port, launch, purchase or release.

## Scout Quest gaps and back-map demand

Search the Quest catalog and VR substitutes by job/role and physical action before concept ideation. Log queries, current listings, direct versus adjacent overlap, coverage, and a falsifiable XR-native need. Back-map each hypothesis to independent Roblox titles using role/verbs and long-running genres; distinguish actual loop demand from adjacent interest. Scout roughly 70/20/10 established, emerging and exploratory/faded candidates and retain sourced descriptions of every game reviewed. Prefer 1,000–10,000 30-day mean CCU and ≥85% positive votes as adjustable research signals; keep out-of-band and incomplete evidence in labeled watch lanes. Compare normal-period and year-spanning history; never infer XR demand from a snapshot or a missing competitor result.

**Check** — Each hypothesis has a dated Quest query/competitor log, coverage and a falsifiable physical-loop distinction; each Roblox candidate has a short sourced description, direct or adjacent fit, demand screen, history, missing evidence and separate durability and momentum. Record exceptions to the Quest-first order.

## Screen and rank

Recheck eligibility and the Quest gap hypothesis against released and in-development substitutes, then apply the unchanged evergreen-first weighted rubric. Put direct overlap on HOLD until substantive distinction is demonstrated; adjacent-only demand is capped at evergreen 3/5. Keep provisional candidates separate from the verified shortlist. Record rubric version and compare prior games under the new weights rather than comparing incompatible totals.

**Check** — Rights and production gates remain separate from the 100-point evergreen-first rubric (25 points durable demand, 5 momentum); incomplete evidence stays provisional and material competitor overlap can block a high score.

## Design an original XR concept

Translate a broad demand hypothesis into original mechanics, assets and setting. Write the concept only for the leading candidate.

**Check** — The concept has a distinct identity, physical verbs, a complete free solo loop and concrete differentiation.

## Approve and hand over

Review the strongest counterargument before anyone builds. Then show the user the leading concept with its evidence, its unknowns and the cheapest way to prove it wrong, and let them choose: build it, go back to the ranking, or stop. The handover table becomes the draft of the [Idea to XR MVP](../idea-to-xr-mvp/WORKFLOW.md) brief, which the user approves separately before building.

**Check** — The user said yes to one concept, every row of its handover table is filled in, and rights and eligibility gates are settled or the yes covers a small test build only.

## Install the skills used across these steps

```sh
npx skills add oscoDOTblog/osco-skills --skill scout-game-trends evaluate-xr-opportunities design-original-xr-game stress-test-ai-work
```

The first three skills include an `assets/template.md`. Copy them to the project research folder, retain dated evidence and record the decision. Keep the repo templates generic and store real pilot reports privately by default.

## What comes next

1. **Build and test:** [Idea to XR MVP](../idea-to-xr-mvp/WORKFLOW.md) builds the concept, can put test builds on Vercel and ends with a headset test. This workflow has no build or hosting steps of its own.
2. **Plan add-ons after that test:** if the user keeps the game, use [plan-xr-addons](../../skills/store-release/plan-xr-addons/SKILL.md). The ranking already checks whether add-ons would fit. Products and prices can wait until the free game is fun.
3. **Release:** use [Quest store release](../quest-store-release/WORKFLOW.md).
