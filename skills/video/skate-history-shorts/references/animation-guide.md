# Drawing a scene

The canvas is 1080 x 1920. Pictures change 10 to 15 times a second, which gives the handmade look. Films render at 30 fps.

## Files
| File | Holds |
|---|---|
| `episodes/DATE-TOPIC-NNN/scenes.js` | This episode's scenes, sound cues and music |
| `cast.js` (series folder) | Host, real skaters, supporting cast and shared sets, reused by every episode. See `host-guide.md` and `real-skaters.md` |
| `styles/` (series folder) | Your own styles |
| Skill's `film/engine.js`, `film/bowl.js`, `film/templates.js` | Drawing functions, the 3D pool, and ready-made shots with parts to reuse: `sideBoard`, `note`, `wrap`. Read these before inventing helpers |

## A scene
```js
scene(4,(t,g)=>{                                  // t: seconds into the shot. g.start: when it begins
  const dry=word(4,/driest/)-g.start;             // when the narrator says it
  sky('#7FA9A8','#E79A55');
  shape(ell(760,430,200,200),C.yellow,{seed:4});
  card(500,900,820,126,-.01,pop(dry,t),C.dteal,736,()=>text('driest years',0,4,46,C.cream,'label'));
  at(400,1300,0,1,()=>dewey({arm:.4,look:.6}));   // origin is between his feet
});
```

**Tie moments to words, never to clock times.** A new voice or a changed line then moves the pictures with it. `word()` matches the
caption text, so write `/’76/` if `show_as` turns the number into digits.

| Need | Use |
|---|---|
| Shapes | `shape(points,color,{seed})` with `rect`, `rrect`, `ell`, `spline`, `ribbon` |
| Strokes and lettering | `line(points,width,color)`, `text(string,x,y,size,color,'display' or 'label')`, `textWidth` |
| Backdrops | `sky(top,bottom)` |
| Position, turn and scale | `at(x,y,rotation,scale,draw)` |
| Labels that pop in | `card(x,y,w,h,rotation,scale,color,seed,draw)` with `pop(start,t)` |
| Timing curves | `ss(from,to,t)` eases 0 to 1, `lerp(a,b,k)` |
| Many copies of something | `sprite(name,w,h,draw)` once, then `ctx.drawImage` |
| Licensed photo | `photo('file.jpg',x,y,width)` from the episode's `media/` |
| Flat 3D faces, soft contact shadow | `face`, `shade` |

- **Always go through these functions** rather than setting `ctx.fillStyle`. That is what lets one scene work in every style.
- **Give each piece its own `seed`** and keep it constant, or its edge flickers. For water or foam, add `BOIL` to the seed so it shimmers.
- **Draw back to front.** Large shapes cost the most time, so hide what is off screen.
- Keep one idea per shot, with a change every one to two seconds. Freezing everything on the punchline is a change too.
- Put sets and props that return in `cast.js`, not in `scenes.js`, so the next part can use them.
- Keep text clear of the captions, centred at y=1452, and of everything below 1540.

## Board movement
`film/bowl.js` rolls riders around a round pool without friction, so speed comes only from height, and it rests each wheel on the
surface. See shot 6 of the example. Put the camera to the side of the wall. Facing it head-on squashes the riders. For a trick it does
not cover, check a reliable reference and draw a labeled sequence rather than inventing the movement.

## Sound
Place effects in `scenes.js`, tied to words in the same way:
```js
cue(word(4,/quit/),'whoosh',{gain:.13,pan:-.5});
cue(SH[3].start,'rain',{gain:.07,dur:1.2});
music({bpm:104,bars:[[40,[64,67,71]],[43,[62,67,71]]],end:word(8,/opened/)});
```
Effects: `paper thump tick bubble drain surf rain wind tap whoosh rustle squeak drip roll creak clack`. Options: `gain`, `pan`, `panTo`,
`dur`, and `pitch` for `tick` and `bubble`. Keep gains between .02 and .45. Effects and music dip under the voice, and the film is
leveled to -14 LUFS. Music is optional: each bar is a bass note and three chord notes as MIDI numbers, and `level` scales it. To use licensed
music instead, leave it out and add the track in an editor.

## The narrator
The built-in voice is Kokoro, which runs on the user's computer. Set it up once:
1. `pip install kokoro-onnx`
2. Put `kokoro-v1.0.onnx` and `voices-v1.0.bin` in `~/.cache/kokoro`, or in a folder named by `KOKORO_DIR`. Both are linked from the
   [kokoro-onnx README](https://github.com/thewh1teagle/kokoro-onnx#readme).
3. Choose a voice and speed under `voice_model` in `series.json`. The default is `af_heart`. `am_michael` and `bm_george` are other good starting points.
   `pause` is the gap between sentences and `shot_pause` the gap between shots, in seconds. Raise them if the film feels rushed.

Kokoro's voices are synthetic, and its model is under the Apache 2.0 license.

With `--recordings`, each file is trimmed and leveled. Sentence times inside a shot are estimated from their length, so check the captions.
