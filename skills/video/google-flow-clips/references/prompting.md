# Prompts, models and prices

## What the script adds
`clips.py` puts `look` first, then the shot's `prompt`, then which reference is which, and asks for one continuous shot with no text, speech or
music. Do not repeat those.

## Writing one
- **One action.** "Dewey rolls off the curb and keeps going" works. Three things in five seconds does not.
- **Say what the camera does**, even if it holds still.
- **Say what is behind the action**: place, time of day, era.
- **Describe motion, not a trick's name.** Show the run-up and the landing, or wheels, hands and shadow up close.
- **Keep the bottom quarter plain.** Captions and YouTube's buttons go there.

## Which input to use
| Want | Set |
|---|---|
| The same host in every shot | `references: ["host"]` |
| The exact opening picture, in the right style | Make an image first, approve it, then `first_frame` |
| A slow push on one picture | `make: "image"`. It is cheaper, and the edit can move it |

To make an opening picture, add a reference such as `{"id": "pool-open", "name": "The pool", "aspect_ratio": "9:16", "prompt": "...", "approved": null}`.

`look` describes the style in words, which gets close but not exact. To get closest, start from the film's own drawing: render the shot with
`film.py render 002 --scale .5 --clean`, save a picture from `renders/draft/shots/shot03.mp4`, which has no captions, and use it as `first_frame`.

## When it goes wrong
| Problem | Try |
|---|---|
| Face or clothes drift | Fewer references, and the character larger in the frame |
| The board or trick is impossible | A close-up, the moment before or after, or a drawn shot |
| Garbled lettering | Ask for blank signs, and add text in the edit |
| Slides toward realism | Start from an approved picture |
| Refused | Read the reason and change the scene. Do not reword it to get around the filter |

## Models and prices
Checked 31 December 2026. Change them in `flow.json`, not in the script.

| | Flow | API |
|---|---|---|
| Omni 1.2 Flash, 720p | 3 credits a second, then 6 after 10 seconds | $0.07 a second |
| Omni 1.2 Flash, 360p | 1 credit a second, then 2 after 10 seconds | $0.023 a second |
| Veo 3.1 Lite, 4, 6 or 8 seconds | 10 credits a clip, 5 on Ultra | Not offered by this script |
| Nano Banana 3, 2K | Flow's help page gives no price | $0.05 an image |

- Flow credits: https://support.google.com/flow/answer/16526234
- API prices: https://ai.google.dev/gemini-api/docs/pricing
- API requests: https://ai.google.dev/gemini-api/docs/omni and https://ai.google.dev/gemini-api/docs/image-generation

Clips run 3 to 15 whole seconds. A shot that follows the voice is rounded up, so there is something to trim. Clips longer than 10 seconds
need a paid plan in Flow.
