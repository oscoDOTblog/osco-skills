# Working in Flow

Flow is a manual web app and its menus change. If a label differs, follow the closest match and tell the user.

## Order of work
1. **Make the reference images first.** Use Flow's image tool or Gemini. For a character: one figure, full body, plain background,
   even light. For an object: the object alone. For a location: no people in it.
2. **Choose the best one, save it** under the file name shown in `flow-prompts.md`, and use that same image in every shot.
3. **Generate shots with Ingredients to Video**, attaching the images listed for that shot. Three is the limit.
   Set portrait 9:16 before generating.
4. **Paste each prompt whole.** The character description is repeated word for word on purpose, because rewording it is a common
   cause of drift.
5. **Download the keepers** and file them with `skate.py file`.

## Clip length
With reference images, Veo clips are 8 seconds. Other models in Flow may offer other lengths. Narration lines run shorter than
that, so generate the full clip and cut to the length in `edit-sheet.csv`. The spare seconds let you choose the best moment.

Use Extend only when one action has to run past 8 seconds. For a new angle, generate a new shot with the same ingredients.

## When a shot goes wrong
| Problem | Try |
|---|---|
| Face or clothes drift | Fewer ingredients; make the character larger in frame |
| Board or trick looks impossible | Show the setup and the aftermath, or a close-up of wheels, hands or shadow |
| Garbled lettering | Ask for blank signs; add text in the editor |
| Style slips toward realism | Move the style words first; use a style reference as an ingredient |
| Refusal | Remove names, brands and children. Google's API docs allow adults only with reference images, so make young skaters puppets or animals |
| Shots do not cut together | Match screen direction and time of day; repeat the location ingredient |

Tricks are the hardest thing for these models. Suggesting a trick usually looks better than showing it.

## Sound
Generated sound effects can stay low in the mix. Prompts ask for no speech and no music, so the voiceover is clean and nothing
clashes at the cuts.
