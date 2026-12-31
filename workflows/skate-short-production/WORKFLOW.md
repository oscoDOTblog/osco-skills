# Provider-agnostic skate short production

Produce a sourced, captioned 45–55 second vertical short through interchangeable research, writing, illustration, narration and animation-authoring capabilities, with deterministic local rendering. Choose providers by role in providers.json, or use the current host, manual work and local tools. No external AI video generation or separate AI service subscription is required.

## 1. Set the look
Approve an original host, art style, palette, narration voice and caption style. Version
shared assets. Review the separate provider profile and handoffs. Local Python, SVG, Blender,
Three.js and FFmpeg are execution engines, not AI providers. Record actual provider/model and provenance when producing assets; never switch to bypass restrictions.

**Check** — Approved series bible, original character and approved shared asset versions.

## 2. Pick a story and check facts
Research and source every material claim, including disputed firsts. Independently challenge
the sources with stress-test-ai-work or a separate skeptical research pass.

**Check** — Each claim has direct evidence and verified/attributed/disputed wording.

## 3. Script, voice and native plan
Write six to eight distinct beats, approve the script, create the clean narration, then build
the scene manifest against measured audio. Route shots to motion-2d, diagram, still or
controlled-3d (rights-cleared archive is optional).

**Check** — `skate.py check` reports no errors; user approves narrative and visual plan.

## 4. Render and review
Preview built-in SVG scenes, use `skate.py ready`, render locally with optional FFmpeg, or
author custom native 2D/3D media. File and explicitly approve each selected take.

**Check** — All media match the era, continuity, original art, physical board mechanics and rights.

## 5. Edit, review and publish
Align approved shots and captions to narration, mix original sound separately, export a
vertical master, inspect on a phone, review sources/rights/disclosure and publish manually.

**Check** — Human final approval; no automatic publication.

## Scale only after the pilot
Complete and time one short, then build reusable scene primitives and a batch of five. The
current MVP renders native SVG clips; the full assembly engine, rigged host and controlled
3D trick library are later phases. Track local render seconds, human review time, asset reuse and provider-specific usage units.

```sh
npx skills add oscoDOTblog/osco-skills --skill skate-history-shorts stress-test-ai-work
```
