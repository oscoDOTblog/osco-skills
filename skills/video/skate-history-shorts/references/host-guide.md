# The host

The host is drawn by code in the series' `cast.js`, so they look the same in every shot and every episode.

## When the user sends a picture
1. **Ask whether the character is theirs, or whether they have the right to use it.** Until they say so, do not publish it or copy it into a public repo.
2. If it is someone else's published character, do not draw that character in new clothes. Take only general traits the user wants, such as short
   silver hair and a calm look, and make a new one.
3. List back the traits you will keep, in words, and put them in `host.description` in `series.json`.
4. Draw the sheet: standing, doing what this episode needs, riding, and four expressions. Show it, change it, and ask again.

Never base a host on a real person without their permission. Real skaters in a story get their own sheets instead: see `real-skaters.md`.

## Draw someone who can be posed
Put the origin on the ground between the feet, and let each scene say where the hands and feet go. The elbows and knees follow:

```js
// where the elbow or knee goes, for two limb lengths. bend is 1 or -1
function joint(a,b,l1,l2,bend){const dx=b[0]-a[0],dy=b[1]-a[1],d=cl(Math.hypot(dx,dy),1,l1+l2-1),k=(l1*l1-l2*l2+d*d)/(2*d),
  h=Math.sqrt(Math.max(0,l1*l1-k*k)),q=Math.hypot(dx,dy)||1;return[a[0]+dx/q*k-dy/q*h*bend,a[1]+dy/q*k+dx/q*h*bend]}
const elbow=joint(shoulder,hand,104,100,1);
shape(ribbon(spline([shoulder,elbow,hand],8,false),u=>lerp(70,50,u)),SLEEVE,{seed:690});   // one sleeve
```

`host({handNear,handFar,footNear,footFar,hip,lean,head,look,blink,mood})` is enough to push, ride, heave, sit, shrug and point.

- **Draw back to front:** far arm, far leg, near leg, body, head, near arm.
- **Draw hair as one or two large shapes** with a few strands on top. Many small locks read as a helmet.
- **Keep faces clean.** Pass `{tex:0}` to `shape` for skin, eyes and hair, so the zine styles leave out their dots.
- **Make the eyes large and the mouth simple.** Shorts are watched at the size of a playing card.
- Turn the head a little to the side, toward the action. Leave the eye nearer the viewer uncovered.
- Move something small in every shot: a blink, a breath, a tilt.

The real skaters a story is about are drawn from their own approved sheets, the same way, and the host stays out of that episode
(`real-skaters.md`). Other real people appear only as a hand and sleeve, a shadow or an object. Never the host, and never a face.
