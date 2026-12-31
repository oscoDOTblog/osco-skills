# Hybrid production and credit controls

## Route each shot

| Route | Production method |
|---|---|
| video | Flow with approved references; meaningful motion only |
| still | Create an illustrated still and pan/zoom in the editor |
| diagram | Deterministic timeline, map, comparison or board anatomy with verified labels |
| controlled-3d | Reusable rig or procedural animation for mechanically precise tricks |
| archive | Rights-cleared archival material with provenance recorded separately from research |

Default per 45–55 second episode: 6–8 beats, at most three hero video shots, motion on stills
and diagrams for the rest. This is a proposed target, not a hard shape rule. Use the existing
episode manifest, not a second schema. The example is a planning seed, not publication approval.

- `shots[].route`: one of the five routes above, defaults to video for older manifests.
- `clip_seconds`: proposed duration of a video generation, not timeline duration. Verify UI support.
- `ingredients[].file`: episode-relative filename; optional `shared_file`: series-root-relative file
  for a versioned reusable reference, e.g. `shared-ingredients/host_v1.png`. The latter takes
  precedence. Paths in generated queues are series-root-relative.
- `ingredients[].approved`: true only after reviewing the exact file. Reuse the same approved
  sheet across episodes. Copy a revised asset to a new versioned path and review again, rather
  than overwriting it. Approval is metadata, not automatic image/rights verification.
- `series.json: approved` and `episode.json: script_approved`: explicit user approvals.
- `batch_id`: optional identifier shared by the five episodes, required if a batch cap is set.
- `production` in series.json: hero_shots (3), max_attempts (2), optional credits_per_attempt,
  episode_credit_cap and batch_credit_cap. Override the per-episode cap with `credit_cap` and
  a shot's estimated quote with `credits_per_attempt`. Null means unpriced/unlimited, not zero.
  Set caps before production; live quotes vary by model, resolution, length and plan.
- `status: review`: media filed but not approved. `status: done` and `approved_take`: explicitly
  selected media. Old done entries without a selection need review before export.

## Preflight and bookkeeping (no generation API)

Run from the series root. Use current Flow quote in the preflight; it checks the series/script
approval, local reference existence and approval for the shot, remaining retry allowance, and
configured episode/batch caps. It does not spend credits or lock an external generation.

```bash
python3 SKILL/scripts/skate.py budget 001
python3 SKILL/scripts/skate.py ready 001 1 --next-credits 10
# Now manually generate in Flow if approved.
python3 SKILL/scripts/skate.py attempt 001 1 --credits 10 --model MODEL --resolution 720p --seconds 8 --outcome rejected --note "board contact impossible"
# For reference images, stills or upscales, record actual costs using --kind reference/image/upscale.
python3 SKILL/scripts/skate.py attempt 001 1 --kind reference --credits 2 --model MODEL --resolution 1024px --seconds 0 --outcome usable
```

Numbers above are examples, not provider pricing. Charge a reusable reference once to the
episode that creates it (do not double count reuse). The actual cost includes logged failures,
images, extensions and upscales. Video and extend attempts count toward the video retry limit.
Log every billable event, including overages; logging is deliberately not blocked by caps.
The first-attempt estimate covers only untouched video shots; remaining-attempt ceiling assumes
the current estimate for each remaining video attempt, excludes other media and is not a provider quote.
No estimate is fabricated when rates are absent. For image, reference and upscale spend check cap
manually before requesting it; preflight is for the next video attempt. See current pricing:
https://support.google.com/flow/answer/16526234

By default stop after one initial video attempt and one repair, or sooner when cap is reached.
Fallback to still, diagram or controlled-3d by changing route. If changing a selected route,
clear approved_take and set status to todo; retain existing takes/attempt history. Rebuild,
file the replacement under that route, inspect, approve. The edit sheet uses only selected media.

## Quality gate

- Match locked host identity, hair/clothing/scale, board, lighting and connected shot direction.
- Review era details and physical board/truck/wheel/foot contact against verified references.
- Avoid fake archival footage, invented signage, dialogue, logos, borrowed characters or
  fabricated real-person actions. Clearly identify reconstructions in the finished episode.
- Keep research URLs separate from media license/permission records, including sound/music.
- Check 9:16 phone-size legibility, captions against actual narration, mix clarity and export.
- Final human review before publishing. One pilot first, then batches of five; do not equate
  repeated branding with identical stories. Track actual credits, attempts, production minutes,
  approval rate, retention and viewer feedback after a consistent measurement window.
