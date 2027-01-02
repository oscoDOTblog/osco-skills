---
name: one-take-flight
description: Plan, build and check one unbroken camera journey through several places, without cuts or fades. Use for one-take films, endless fly-throughs, scroll journeys, linking video clips, or smoothing camera paths. Not for films told in separate shots.
---

# One-take flight

A workflow for a film or web experience that travels through many places in a single shot. It comes from the three-minute flight in the Magic-Girl film: farm, train, forest, meadow, cliff, sea, storm, clouds, city, race, home.

It sets the order, the links, the movement and the checks. It works with any visual style; for that film's own look, use the `sky-flight-look` skill if it is installed.

## Four rules

1. **The next place is already there.** It is seen ahead, small and in haze, then nearer, then the camera is in it. The last place stays behind or below.
2. **Nothing covers a change.** No fade, dissolve, white-out, or wall of fog, leaves or smoke. A cloud, hill or wood may hide a change only if it was seen coming, has a size and a place, and there is a reason to fly through it.
3. **Light only moves forward.** Time of day, weather, sun and wind glide on and never go back. No colour changes faster than one can feel.
4. **The traveller has weight.** Speed, turn and climb change gently. The traveller leans into a bend, and the camera follows behind and never jumps.

They matter because a viewer forgives a simple picture but feels a broken journey at once.

## Steps

### 1. Storyboard
Fill in the table in `references/storyboard.md`: picture number, place, what happens, time of day, weather, height, speed. Order the places so that a real traveller could go that way on one day.

Alternate the character of the places: low and fast, then high and wide; bright, then dark; open, then narrow.

Give each place one small moment that the traveller or a companion has with it: look, reach, contact, answer, afterglow, two to four seconds in all. Examples: a hand through flowers, a gull alongside, a cloud cut with a fingertip. The thing must answer, or it reads as a collision. Leave calm flight between moments. If the `sky-flight-look` skill is installed, its `references/whimsy.md` has many more.

Show the user the table before building. Changing the order later means rebuilding links.

### 2. Links
Write one line per change: what is seen ahead, from when, what the traveller does, where the old place goes. If a line needs "then it fades", the order or the geography is wrong. Common links are in `references/storyboard.md`.

### 3. One clock, one world
- Every picture is a pure function of its frame number: camera, weather, cloth, particles.
- Give every place a fixed position on one map. Where two places are separate scenes, draw the first one's far distance from the real shape of the second, or let both share land, sky and sun in the frames round the change.
- Keep the day in one table: frame, sun direction, warmth of light, colour of shade, haze. All places read from it. Places must not bring their own hour.

### 4. Movement
- Write the way as a few keys and run a smooth curve through them. If keys were measured or drawn by hand, average them over a bell of 10 to 20 frames first. Measured paths tremble.
- Take the traveller's lean from the real bend of the path: rate of turn times a factor, limited to about 40 degrees. Start it slightly before the bend.
- Speed up with a crouch, slow down by sitting up. Loose parts answer later.
- Change speed over a second or more. Before a big moment slow down almost to rest, hold, then go.
- Keep the traveller in the calm middle of the picture, mostly seen from behind.

### 5. Rough cut first
Draw the whole way at small size with simple shapes and watch it at full speed. Fix order, links and pace now. Detail comes after that.

### 6. Detail
Name the richest place as the yardstick for all others: things in the near, middle and far ground, nothing smooth or empty. Then bring the thin places up to it.

### 7. Check

```
python3 scripts/check_take.py film.mp4
python3 scripts/check_take.py folder_with_frames --first 1200
```

It needs numpy, plus ffmpeg for films or Pillow for folders. It reports:

| Line | Meaning | Usual cure |
|---|---|---|
| JUMP | a colour changes at once | 10 or more: a cut or a pop. 2 to 4: often something rushing past close by, look at it |
| DRIFT | the whole picture changes colour within a second | spread the change of light over more frames, or match haze and sky on both sides |
| CURTAIN | almost nothing is visible | take away the fade or fog, show the next place earlier |
| HELD | the same picture several times | the clock stops or frames were doubled |

Lightning is a wanted JUMP. Then watch the 60 frames round every link in motion. A camera jerk or a wrong turn does not show in these numbers.

## With generated video clips

A true single take needs one world. With a generator, come close like this:

- Use the last picture of each clip as the first of the next.
- Cut where the movement is the same on both sides: direction, speed, height, horizon.
- Put the next place into the prompt of the earlier clip, as something far ahead.
- Keep style, light and figure wording identical, and change only the place and the hour.
- Run the check on the joined film. JUMP shows the seams that need work.

## On a web page

- Scroll or time drives the same frame number. Smooth the scroll value, not the camera.
- Draw the first picture before loading the rest, and load each place while the one before is being flown.
- Respect the setting for reduced motion: hold single pictures per place instead of flying.
- Offer a rendered film where a device cannot draw the scene live.
