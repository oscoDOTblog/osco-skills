# Styles

A style decides how every shape, line and word is drawn. It is set once, at the start: `skate.py init my-series --style clay` for the
series, or `skate.py new ... --style clay` for one episode. Scenes never mention it, so they do not need changing.

| Style | Look | Suits |
|---|---|---|
| `paper-cutout` | Torn construction paper, soft shadows, small jitters | Warm, funny, any era |
| `clay` | Rounded plasticine with a bevel and thumbprints | Characters, objects, business stories |
| `chalkboard` | Loose colored chalk on a school board | Explaining, dates, myth-checks |
| `zine` | Photocopied black marker, dot screens, one spot color | 1980s and 90s street stories, attitude |
| `zine-ditto` | 1960s school duplicator: one purple ink, pen hatching. The least contrast | Early homemade stories |
| `zine-newsprint` | 1970s color newsprint: muted inks that miss their outlines, aged paper | Surf, pools, beach towns, most history |
| `zine-cutpaste` | 1980s cut and paste: ransom-note letters, hard black, one red | Rivalries, attitude. Keep large lettering short |
| `zine-riso` | Modern art zine: pink, blue and yellow inks slightly out of line | Any era |

The zine styles copy printing methods, not any magazine's logo, lettering or layout. Keep it that way.

`assets/styles.jpg` shows them all. To change an episode later, edit `style` in its `episode.json`. The next render redraws every shot.

## Make a new one
Copy the closest file from the skill's `film/styles/` into the series folder's `styles/`, rename it, and change the name in `addStyle`. A file there with
the same name as an included style replaces it. Set it as the `style`, then run `film.py frames` and look at every shot, because a style that works on
one can fail on another. Only `shape` is required:

```js
addStyle('blueprint',{
  boil:4,                                   // how often edges are redrawn, times a second
  poses:10,                                 // pictures a second: 10 is choppy, 15 smoother. Must divide 30
  setup(){},                                // make textures once
  shape(points,color,{seed,amp,edge,sh,tex}){}, // a filled piece. sh is shadow strength. tex:0 asks for no texture, for faces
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
