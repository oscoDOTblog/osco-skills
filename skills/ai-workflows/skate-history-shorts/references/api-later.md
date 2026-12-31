# Automating generation later

Not built and not tested. API use is billed separately from a Gemini subscription, so agree on a budget before the first call.

**Status on 31 December 2026:** Google's docs say the Veo 3.1 preview was shut down in the Gemini API, and point to Gemini Omni Flash
instead. Veo is still offered on Google Cloud. Check these first:
- https://ai.google.dev/gemini-api/docs/video
- https://ai.google.dev/gemini-api/docs/omni

Keep the manifest provider-independent. Only submit shots whose route is video, with explicit preflight approval and current pricing; other routes go to local production.

| `episode.json` | Request |
|---|---|
| Prompt from `skate.py prompt 001 3` | text input |
| `ingredients` on shot, resolve `shared_file` (series root) or `file` (episode root) | approved reference images |
| `aspect_ratio` | `9:16` |
| `clip_seconds` | duration (Omni Flash docs: 3 to 15 seconds) |
| `takes`, `approved_take`, `attempts` | file candidates, select after review, log actual charges |

Build it with a dry run that prints the prompt, images and estimated cost for each shot, a limit on takes per shot, and a skip for
shots with an approved take. Respect the episode and batch caps; log actual costs including failures and stop after the retry limit. Generate one shot and have the user approve it before running the rest.
