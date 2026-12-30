# Market to XR game

Draft v0.3 manual template for finding proven demand, building an original Quest/WebXR concept and planning optional paid add-ons. Default to the hybrid strategy: scout trends, build evergreen IP. Repeat weekly only after evidence collection proves useful; nothing here schedules a scan or authorizes a port, launch, purchase or release.

## Scout market demand

Scout established games first, emerging trends second, and exploratory niches/faded controls last (roughly 70/20/10 per regular scan). Capture short sourced descriptions for every candidate, date-stamped observations, historical normal-period activity when available, and carry-forward watchlists. Do not mistake popularity or age for growth or assume audience transfer.

**Check** — Every candidate has dated sources, a short sourced gameplay description, explicitly identified missing evidence, and separate durability and momentum evidence.

## Screen and rank

Check eligibility, released and in-development Quest substitutes, and the evergreen-first weighted rubric. Keep provisional candidates separate from the verified shortlist. Record rubric version and compare prior games under the new weights rather than comparing incompatible totals.

**Check** — Rights and production gates remain separate from the 100-point evergreen-first rubric (25 points durable demand, 5 momentum); incomplete evidence stays provisional and material competitor overlap can block a high score.

## Design an original XR concept

Translate a broad demand hypothesis into original mechanics, assets and setting. Write the experience brief only for the leading candidate or a reversible spike.

**Check** — The concept has a distinct identity, physical verbs, a complete free solo loop and concrete differentiation.

## Plan optional add-ons

Define add-on value, price hypotheses, fairness and purchase tests. Confirm the Quest distribution model before implementation.

**Check** — At least five coherent optional products preserve the free loop; current platform and entitlement requirements are identified.

## Scope and decide

Prepare an MVP estimate and a test plan. Review the strongest counterargument and hand off for approval; no production launch or purchases are implied.

**Check** — The seven-day experiment has measurable checks, explicit unknowns and a continue, revise or kill decision.

## Build and deploy a Vercel review

After the owner approves the reversible prototype and its preview exposure, implement the scoped slice with the appropriate XR game/world skills. Build and test locally, then deploy a Vercel review build and provide the actual HTTPS URL and commit. Review the core loop and iterate on Vercel; keep all device checks that have not been performed pending. This is a test deployment, not a store launch or production authorization. No approved prototype or no deploy access means the deployment step remains pending.

**Check** — An approved implemented prototype has a verified Vercel review URL tied to its revision, with test results and pending device checks; AWS stays deferred until explicit approval of that preview and authorization to proceed. If implementation or preview access is not approved, record pending and do not deploy.

AWS is not a default step in this workflow. After the owner approves the exact Vercel build and authorizes AWS, hand off separately to host-xr-app. No AWS resources, CI deployment changes or DNS cutover before the gate.

## Install the skills used across these steps

```sh
npx skills add oscoDOTblog/osco-skills --skill scout-game-trends evaluate-xr-opportunities design-original-xr-game plan-xr-addons scope-xr-prototype stress-test-ai-work deploy-xr-preview
```

The five discovery/scoping skills and deploy-xr-preview include an `assets/template.md`. Copy them to the project research folder, retain dated evidence and record the decision. Keep the repo templates generic; store real pilot reports privately by default. For an approved project, use the existing concept-to-XR-asset and Quest store release workflows.
