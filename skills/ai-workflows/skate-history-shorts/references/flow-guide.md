# Working in Flow

Flow is a manual web app and its menus change. If a label differs, follow the closest match and tell the user.

## Order of work
1. **Make the reference images first.** Use Flow's image tool or Gemini. For a character: one figure, full body, plain background,
   even light. For an object: the object alone. For a location: no people in it.
2. **Choose the best one, save it** under the file name shown in `flow-prompts.md`, and use that same image in every shot.
3. **Generate only video-route shots with Ingredients/References to Video**, attaching the actual files listed for that shot. Confirm the active model's reference limits in the UI (the manifest uses a conservative three).
   Set portrait 9:16 before generating.
4. **Paste each prompt whole.** The character description is repeated word for word on purpose, because rewording it is a common
   cause of drift.
5. **Log every attempt**, download the usable media, file it with `skate.py file`, then review and approve a specific take. Keep the versioned shared ingredients unchanged.

## Clip length
Flow models, supported reference modes, generation durations and prices change. Read
https://support.google.com/flow/answer/16352836 and the active prompt settings before spending.
The example uses 8 seconds as a planning default, not a promise. Choose a supported length that
covers the timeline cut and log the actual credits. Extend only when a continuous action really
needs more footage; for a new angle use a new shot with the same references. Do not regenerate
the same action unnecessarily.

## When a shot goes wrong
| Problem | Try |
|---|---|
| Face or clothes drift | Fewer ingredients; make the character larger in frame |
| Board or trick looks impossible | Show the setup and the aftermath, or a close-up of wheels, hands or shadow |
| Garbled lettering | Ask for blank signs; add text in the editor |
| Style slips toward realism | Move the style words first; use a style reference as an ingredient |
| Refusal | Review the reason; choose a compliant original fictional scene, adult host or non-person visual, or use a diagram. Do not bypass safety filters. |
| Shots do not cut together | Match screen direction and time of day; repeat the location ingredient |

Tricks are the hardest thing for these models. Suggesting a trick usually looks better than showing it. For an exact trick explanation use a verified sequence diagram or reusable controlled 3D. After one repair attempt, switch routes unless more spend is expressly approved.

## Sound
Generated sound effects can stay low in the mix. Prompts ask for no speech and no music, so the voiceover is clean and nothing
clashes at the cuts.
