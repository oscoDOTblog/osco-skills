# Scene cards

Colours are as seen on screen. They were sampled from stills of the film, so they already include haze and grade. `lit / side / base` are the three colours of a cloud. Scenes marked * are in `assets/starter.html`.

Grade: `bloom` strength, `th` brightness from which light glows, `vig` vignette, `con` contrast curve, `sat` saturation, `rim` light round the figure's edge, `rays` sun shafts. Start from the card and move in small steps: the whole range in the film is narrow (bloom .05 to .11, saturation 1.0 to 1.08).

| Scene | bloom | th | vig | con | sat | rim | rays |
|---|---|---|---|---|---|---|---|
| Farm morning, flower hills * | .05-.07 | 1.1-2.2 | .10-.20 | .03-.12 | 1.03-1.08 | .41-.51 | .14-.16 |
| Misty forest from above | .05 | 1.1 | .20 | .12 | 1.08 | .51 | 0 |
| Glowing wood | .11 | .9 | .24 | .20 | 1.04 | .58 | 0 |
| Coast * | .07 | 1.0 | .30-.55 | .08-.14 | 1.04-1.06 | .37 | 0 |
| Storm * | .05-.06 | .95-1.15 | 0-.40 | 0-.06 | 1.0 | .51-.54 | .32 (low sun only) |
| Above the clouds * | .065-.075 | 1.05-1.15 | .22-.27 | 0-.03 | 1.0 | .58 | .30 |
| Blue-hour city | .085 | 1.05 | .22 | .03 | 1.0 | .41 | 0 |
| Night race | .06 | 1.0 | .22 | .10 | 1.06 | .51 | 0 |
| Moonlit farm, bay * | .09 | .95 | .22 | .05 | 1.05 | .40 | 0 |

The starter's own values sit inside or close to these ranges, tuned for its simpler shaders.

## Farm morning and flower hills
- Sky `#2b9df0` high, `#a6d6f4` at the horizon. Clouds `#fbfaf7` / `#bdd0ea` / `#869cc0`.
- Grass `#3c5725` `#5a7335` `#7aa63a` in the sun, trees `#223a11` to `#41652a`, path `#9c8561` to `#c7ad87`.
- Flowers stand in drifts of one kind: white, cosmos pink `#dd7fa6`, poppy `#c4452f`, buttercup yellow. Single flowers far out, closed beds in the middle of the way.
- Sun high and ahead (about 30 to 40 degrees to one side, 46 to 56 high). Eye 1 to 3 m over the ground.

## Misty forest from above
- Firs `#477070` in shade to `#869487` in light, mist `#cfddef` and `#93b5cf`, dark iron and timber `#3e454c` `#17141d`.
- Mist lies in the valleys and tears at the slopes. Tree tops stand out of it one by one.
- One large hard-edged thing beside the figure (train, bridge, tower) gives the scale.

## Glowing wood
- Almost one colour: `#0c3c89` `#0d4cb8` `#166cd2` `#309cea`, opening to `#98c6f2` where light falls in. Moss `#122860` going green near the exit.
- One accent only: violet-pink light plants `#ba5ceb`, small and scattered.
- Trunks are dark shapes in bright mist. Depth comes from mist, not from detail. Shade is lifted a little towards blue so that it never closes.

## Coast
- Zenith `#1a72bd`, mid `#4993c2`, horizon `#a5cfe4`. Clouds `#fbf9f5` / `#b4c5dc` / `#7c90ae`.
- Water `#05213b` to `#143f61` below the eye, `#466185` and sky colour towards the horizon, turquoise where it is thin or full of air.
- Rock in level beds, ochre and grey-brown `#39383d` to `#858d6d`. White water only where something causes it.
- Eye 3 to 6 m over the water.

## Storm
- Sky `#3a3d4e` `#4d5064` `#646780`, brighter streak `#7a7e97` low over the horizon. Water `#0a1018` `#111d2e` with a green tint in thin crests.
- It stays violet-grey, never plain grey. Rain hangs as slanted curtains far off before it is round the figure.
- It is seen coming from far away: a white tower on a dark base, then the base closes overhead.

## Above the clouds
- Zenith `#2b3384`, mid `#6d70ac`, horizon `#c9b3dc`. Clouds `#f3dfe0` / `#ab95c0` / `#68639c`, rims near the sun almost white.
- Sea far below `#1d346d`, with a broad pale path under the sun.
- Sun low ahead (13 to 16 degrees) beside a tall tower of cloud. Feather clouds fan out from there.
- Later the same place goes down to `#47357a` `#32245e` `#1c122d`: bright cloud loses light faster than the sky does.

## Blue-hour city
- Sky `#363d6b` `#585c8a`, buildings `#232638` `#40393e`, lit windows `#bca086` to warm white, streets as bands of gold light.
- Most windows are dark or dim. A few are bright, in different warm tones.
- Moon, sea and mountains keep the picture open behind the houses.

## Night race
- Asphalt `#666678` to `#737e94`, wet, with long reflections. Sky `#3a477d`. Cars in strong single colours, red `#a72f21` first.
- Long lens here: 38 degrees vertical instead of 70. Strong sideways blur, one car held sharp beside the figure.
- Rows of lamps flicker at speed. Draw them as one band of light, or stand them far apart.

## Moonlit farm or bay
- Sky `#30437c` `#627397`, grass `#2b4244` `#1b292d` `#435a5a`, moon `#e0dcda`.
- One warm island of light: a house `#9b8158` to `#ddcb88`, a town on the shore, a lantern.
- Moonlight is pale lilac, and shade still shows its colour.

## The figure
- Blue cloth in the film: `#224194` lit, `#061031` in the folds. Leather and straw `#c87a3a` to `#d8b070`, one red accent.
- In a new project: one dominant colour that is missing in the world, one light colour, one small accent.
- Broad soft shine, no fine texture from afar, big simple locks or folds.
