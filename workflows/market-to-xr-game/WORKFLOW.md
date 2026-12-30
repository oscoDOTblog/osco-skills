# Market to XR game

Draft v0.4 manual template for finding durable demand, building an original Quest/WebXR concept and planning optional paid add-ons. Default to **Quest-first reverse discovery: identify an XR-native opportunity, then back-map it to evergreen Roblox demand**. Use Roblox-first only for an explicitly requested trend follow-up or documented exception. Repeat weekly only after evidence collection proves useful; nothing here schedules a scan or authorizes a port, launch, purchase or release.

## Scout Quest gaps and back-map demand

Search the Quest catalog and VR substitutes by job/role and physical action before concept ideation. Log queries, current listings, direct versus adjacent overlap, coverage, and a falsifiable XR-native need. Back-map each hypothesis to independent Roblox titles using role/verbs and long-running genres; distinguish actual loop demand from adjacent interest. Scout roughly 70/20/10 established, emerging and exploratory/faded candidates and retain sourced descriptions of every game reviewed. Prefer 1,000–10,000 30-day mean CCU and ≥85% positive votes as adjustable research signals; keep out-of-band and incomplete evidence in labeled watch lanes. Compare normal-period and year-spanning history; never infer XR demand from a snapshot or a missing competitor result.

**Check** — Each hypothesis has a dated Quest query/competitor log, coverage and a falsifiable physical-loop distinction; each Roblox candidate has a short sourced description, direct or adjacent fit, demand screen, history, missing evidence and separate durability and momentum. Record exceptions to the Quest-first order.

## Screen and rank

Recheck eligibility and the Quest gap hypothesis against released and in-development substitutes, then apply the unchanged evergreen-first weighted rubric. Put direct overlap on HOLD until substantive distinction is demonstrated; adjacent-only demand is capped at evergreen 3/5. Keep provisional candidates separate from the verified shortlist. Record rubric version and compare prior games under the new weights rather than comparing incompatible totals.

**Check** — Rights and production gates remain separate from the 100-point evergreen-first rubric (25 points durable demand, 5 momentum); incomplete evidence stays provisional and material competitor overlap can block a high score.

## Design an original XR concept

Translate a broad demand hypothesis into original mechanics, assets and setting. Write the experience brief only for the leading candidate or a reversible spike.

**Check** — The concept has a distinct identity, physical verbs, a complete free solo loop and concrete differentiation.

## Plan optional add-ons

Define add-on value, price hypotheses, fairness and purchase tests. Confirm the Quest distribution model before implementation.

**Check** — At least five coherent optional products preserve the free loop; current platform and entitlement requirements are identified.

## Scope and decide

Prepare an MVP estimate and a test plan. Prioritize a 72-hour reversible interaction spike within the seven-day plan: verify physical fun, replay, distinctness versus flat play, and a modular expansion on the same system. Review the strongest counterargument and hand off for approval; no production launch or purchases are implied.

**Check** — The seven-day experiment includes a 72-hour research spike hypothesis, XR-over-flat and replay checks, modular expansion test, explicit unknowns and a continue, revise or kill decision.

## Build and deploy a Vercel review

After the owner approves the reversible prototype and its preview exposure, implement the scoped slice with the appropriate XR game/world skills. Build and test locally, then deploy a Vercel review build and provide the actual HTTPS URL and commit. Review the core loop and iterate on Vercel; keep all device checks that have not been performed pending. This is a test deployment, not a store launch or production authorization. No approved prototype or no deploy access means the deployment step remains pending.

**Check** — An approved implemented prototype has a verified Vercel review URL tied to its revision, with test results and pending device checks; AWS stays deferred until explicit approval of that preview and authorization to proceed. If implementation or preview access is not approved, record pending and do not deploy.

AWS is not a default step in this workflow. After the owner approves the exact Vercel build and authorizes AWS, hand off separately to host-xr-app. No AWS resources, CI deployment changes or DNS cutover before the gate.

## Install the skills used across these steps

```sh
npx skills add oscoDOTblog/osco-skills --skill scout-game-trends evaluate-xr-opportunities design-original-xr-game plan-xr-addons scope-xr-prototype stress-test-ai-work deploy-xr-preview
```

The five discovery/scoping skills and deploy-xr-preview include an `assets/template.md`. Copy them to the project research folder, retain dated evidence and record the decision. Keep the repo templates generic; store real pilot reports privately by default. For an approved project, use the existing concept-to-XR-asset and Quest store release workflows.
