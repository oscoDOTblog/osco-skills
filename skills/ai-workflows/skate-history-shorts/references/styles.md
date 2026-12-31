# Styles

A style decides how every shape, line and word is drawn. Scenes never mention it, so any episode can be rendered in any style.

| Style | Look | Suits |
|---|---|---|
| `paper-cutout` | Torn construction paper, soft shadows, small jitters | Warm, funny, any era |
| `clay` | Rounded plasticine with a bevel and thumbprints | Characters, objects, business stories |
| `chalkboard` | Loose colored chalk on a school board | Explaining, dates, myth-checks |
| `zine` | Photocopied black marker, dot screens, one spot color | 1980s and 90s street stories, attitude |

`film.py styles 001` draws one frame from each shot in every style. A style that works on one shot can fail on another, so compare them all.

## Make a new one
Copy the closest file from the skill's `film/styles/` into the series folder's `styles/`, rename it, and change the name in `addStyle`. A file there with
the same name as an included style replaces it. Only `shape` is required:

```js
addStyle('blueprint',{
  boil:4,                                   // how often edges are redrawn, times a second
  poses:10,                                 // pictures a second: 10 is choppy, 15 smoother. Must divide 30
  setup(){},                                // make textures once
  shape(points,color,{seed,amp,edge,sh}){}, // a filled piece. sh is shadow strength, 0 for none
  line(points,width,color,alpha){},
  face(points,color){},                     // touching faces of a 3D surface: no outline
  text(string,x,y,size,color){},            // font and alignment are already set
  sky(top,bottom){},
  caption(string,width,fontSize){},         // drawn around 0,0
  finish(vignette){},                       // grain, light or dust over everything
});
```

What usually goes wrong:
- **Lettering disappears.** Scenes put cream text on dark cards and dark text on light ones. If your style changes colors, keep that contrast in `text`.
- **See-through pieces.** Scenes layer shapes, so fill each one completely before adding texture.
- **Fades stop working.** Multiply `ctx.globalAlpha` rather than setting it.
- **Texture grows and shrinks.** Patterns scale with the drawing. `fixed()` in `zine.js` keeps dots one size.
- **Slow renders.** Make patterns once in `setup` and reuse them.

Ideas to try: blueprint, risograph with two inks, cardboard and tape, stained glass, embroidered patch, woodcut, 8-bit. Describe a technique rather than
copying a living artist, a studio or a brand's look.
