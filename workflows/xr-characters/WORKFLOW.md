# XR characters

An extension of part 3, for games with people in them. Plan few bodies with many looks, prove one in the game, then order the rest.

## Plan the cast

Two to four bodies usually cover a whole cast. Colors, hats and height do the rest. Stiff characters such as robots don't need a skeleton and are made like other objects.

**Check**

- Everyone the player meets is listed, with a shared body wherever possible.
- The parts that change color, the pieces that come off and the bones the game needs are written down.
- You approved the list and the price.

## Order one body

Start with the character the player sees most. The picture decides the look, the marker colors make it changeable, and the skeleton lets all bodies share their animations.

**Check**

- The picture was approved before the model was paid for.
- Parts that change color use marker colors found nowhere else on the body.
- The skeleton is the one all bodies will share, and the untouched download is saved.

## Repair and check it

A script sets the size, adds room between the pieces of the texture and takes pictures from all sides and in a bent pose.

**Check**

- Height, feet, facing, bones and triangles are right in the exported file.
- The bent pose shows no torn shoulders or knees.
- Seams stay invisible from a distance.

## Prove it in the game

One body in several looks shows almost every problem the others would have. After your yes, the rest of the cast follows the same steps, and changes go through playtest rounds.

**Check**

- Several copies with different colors walk, stop and turn without sliding.
- The largest crowd keeps the frame rate on a headset, or that is marked as not measured.
- You accepted it before the other bodies were ordered.

## Install the skills used across these steps

```sh
npx skills add oscoDOTblog/osco-skills --skill make-xr-characters direct-xr-art model-from-concept-art audit-xr-glb web-3d-perf-budget
```

## Start it

```text
Follow the XR characters workflow for this game. Plan the cast and show me the
list. Order nothing until I answer.
```

## Why it works this way

| What happened in Gate Boss | What this does instead |
| --- | --- |
| Nine bodies were made, and players still said that everyone looked the same. | Looks are planned before bodies. |
| Changing colors later needed a mask for every body, each tuned by hand. | Marker colors in the order make the parts easy to find. |
| Every skeleton had to be renamed bone by bone. | The skeleton is chosen when it's ordered. |
| Thin cracks showed on faces and clothes, first noticed two weeks later. | The texture gets its room before the body enters the game. |
| People glided, slid and walked backwards, in three playtests. | The walk follows the real speed from the first day. |
