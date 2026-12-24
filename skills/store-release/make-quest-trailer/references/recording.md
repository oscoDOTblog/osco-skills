# Recording on a headset

Share this with the user along with their shot list. Settings come from Meta's pages on [capturing apps](https://developers.meta.com/vr/resources/video-capture-mr-vr/) and [Meta Quest Developer Hub](https://developers.meta.com/vr/documentation/unity/ts-mqdh-media/) (MQDH), read in December 2026. Menus change, so trust the screen over this page.

## Pick a way to record

| Way | Good for | Settings |
| --- | --- | --- |
| **MQDH Record** | Best quality, with a cable | Single eye, 16:9, 2160p at 60 fps, 40 Mbps. Up to 3 minutes per recording |
| **MQDH Cast** | A helper watching and recording | Cropped or Cinematic 16:9. The speaker icon turns game sound on |
| **Headset Camera app** | Quick, no computer | Landscape 1920 x 1080, 20 Mbps, 36 fps, low stabilization |

- MQDH's defaults are square and low quality, so change them first.
- If the game stutters while recording, lower the resolution before the frame rate.
- **Record five seconds and play it back before the real take.** Check the shape, the sharpness and the sound. Meta's page contradicts itself on whether MQDH Record saves sound.
- For mixed reality, Meta recommends a Quest 3.

Recording a play session in the emulator with a normal screen recorder works too. Start it with `npx iwsdk dev up --ai-mode collaborate`.

## Before each take

- Turn on Do Not Disturb, and close anything that can pop up.
- Hide debug panels and use a build that matches the release.
- Clear the play area. For mixed reality, also tidy the room and remove photos, screens, addresses and brand logos.
- Put the wrist straps on if controllers or hands will be seen.
- Clean the lenses and cameras for mixed reality.

## During the take

- Move your head slowly and hold still on the subject. Head movement that feels normal looks shaky on a flat screen.
- Keep your hands and the target near the middle. The edges are cropped.
- Wait two seconds before the action and two seconds after it.
- Do each shot three times. The second or third is usually the best.

## Afterwards

Copy the files over without trimming them, and name them as in the plan. Tell the agent if a take has a moment you especially like, with the time.
