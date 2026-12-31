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

## Capability contracts

| Role | Input | Output |
|---|---|---|
| research | topic and series bible | claim ledger with direct sources |
| fact_check | claims + source URLs | verified/attributed/disputed/cut verdict and corrected wording |
| scripting | verified claims | episode.json narration, beats and visual intent |
| illustration | asset brief and approved references | versioned original PNG/SVG or user-provided media |
| narration | approved narration.txt and voice profile | clean voiceover.wav + measured duration |
| sound | sound brief and approved timeline | separately recorded original or rights-cleared WAV stems |
| animation_authoring | render-plan.json, visual brief, approved assets | native scene code/rig or rendered clips |
| quality_review | draft media, sources and captions | explicit approval or corrections |

`skate.py build` emits `provider-handoffs.json` with the chosen role labels and expected handoffs.
The `render-plan.json` contains no provider profile. `skate.py render` uses only native scenes
and timing, independently of the profile. The helper makes no network/provider calls.

## Provenance and review
Use `provider-usage.csv` (created by init; for older series create from the same header in the
script) to record actual provider/model, role, claim/asset ID, input, output, rights/provenance,
review status, elapsed seconds, usage amount and unit. Treat token counts, video credits,
human time and local compute as separate quantities. Never commit credentials, private
voice samples or unnecessary sensitive data. Maintain license/permission evidence, version
approved files, and human review before publishing.

For narration/audio: use authorized, consented voices, original or user-provided/rights-cleared
material; no imitation of a protected composition. In ChatGPT use its authorized Sound tool
by default for original music. A specific third-party music model is only used when explicitly
requested for that task; do not suggest alternate generators as a workaround. Keep speech
separate from music and SFX and review the final mix. The routing abstraction does not override
the host's safety, rights, pricing or disclosure rules.
