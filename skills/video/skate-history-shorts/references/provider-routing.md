# Provider routing and handoff contract

The studio owns the workflow, original assets, manifest and deterministic renderer. A provider
is only a replaceable implementation of a capability. The same episode schema and native
scene data can be produced with different assistants, manual work or local tools.

## Profile

`skate.py init` creates `providers.json` with neutral defaults. Existing series without
a profile use those defaults; copy `assets/providers.template.json` into the series root to
customize. Run `skate.py providers` to inspect the current role map.

Example changes to the profile (keep all roles in the complete JSON):

```json
{
  "research": {"mode": "host", "provider": null, "model": null},
  "fact_check": {"mode": "manual", "provider": "Independent reviewer", "model": null},
  "narration": {"mode": "local", "provider": "User recording", "model": null},
  "animation_authoring": {"mode": "host", "provider": null, "model": null}
}
```

- `host`: use the current assistant/tool environment if suitable and authorized.
- `manual`: hand the input to the operator or explicitly chosen service for a reviewed result.
- `local`: author/provide media with local tools or user-supplied material.
- `provider` and `model` are optional descriptive labels, not endpoints, credentials or guarantees of availability. Null means no specific provider is required.
- Named providers are choices, not fallback lists. A valid profile does not prove the provider is installed, available or authorized. Stop or ask before replacing an explicit choice. Never switch to bypass a provider's restrictions.
- There is intentionally no API execution mode in v1. Future adapters should be opt-in, validate credentials outside the repo and report costs/usage before calls. A handoff is not an API or a guarantee a particular model can perform a task.

Examples: one current-host-only profile, a mixed profile with a separate fact-check reviewer
and user-recorded narration, or an entirely manual/local profile. Switching profiles changes
the handoff plan but not the scene schema, approved original assets, timeline or native frames.
Voice and style lock still matter; changing an audio or illustration provider may require
matching references, fresh consent and human approval.

## What each role hands over

| Role | Gets | Returns |
|---|---|---|
| research | Topic and series bible | Claims with direct sources |
| fact_check | Claims and source links | A verdict and corrected wording for each |
| scripting | Verified claims | Narration, shots and visual intent in `episode.json` |
| illustration | `asset-briefs.md` and approved references | Numbered original PNG or SVG files, or the user's own |
| narration | Approved `narration.txt` and voice direction | One recording per shot, `01.wav`, `02.wav` and so on |
| sound | Shot timing and the sound notes | Cues in `scenes.js`, or separate original or licensed tracks |
| animation_authoring | `render-plan.json`, `visual-plan.md` and references | `scenes.js`, a template, or takes to file |
| quality_review | Finished film, sources and captions | Approval or corrections |

`skate.py build` writes these choices to `provider-handoffs.json`. `render-plan.json` has no provider in it, and changing
`providers.json` never changes a frame. The one place a choice is enforced is `film.py voice`: when narration is given to a person or a
named tool other than Kokoro, it asks for their recordings instead of using the built-in voice.

If someone sends one voiceover file for the whole episode, `skate.py build 002 --audio voiceover.wav` fits the captions to its length for
editing elsewhere. To use it in the film, split it into one file per shot.

## Records and review
`provider-usage.csv` records who or what made each asset, its rights, its review status and what it used. `film.py voice` adds its own
row; add the rest by hand or as you work. Treat tokens, video credits, human time and local render time as different things.
Never commit keys, private voice samples or personal data you do not need.

Use only voices whose owner agreed, and only original, user-provided or licensed audio. The included effects and music are computed on
this computer. If the user asks for a certain music service, use that one, and do not suggest another to get around its limits. This file
does not override any provider's rules on safety, rights, price or disclosure.
