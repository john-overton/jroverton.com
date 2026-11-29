# Granny, round two

The clock and mouse are approved - do not touch `clock-*.png` or `mouse-*.png`. The granny sprite is rejected:
redo `granny-0.png` ... `granny-3.png` (overwrite them). Same style rules as BRIEF.md (true pixel art, hard
edges, binary alpha, transparent background, light from the upper left, reads against sage wallpaper #7a9f8e
and dark wood panelling #6b4a32).

## What was wrong
The first one was a flat side view and the chair read as a wedge. It needs depth and it needs to be
unmistakably a La-Z-Boy.

## What to draw
Look at `reference-recliner.png` (a photo, for POSE, ANGLE and CHAIR SHAPE only - do not copy the man).
Draw an elderly woman asleep in a recliner seen from that same three-quarter front angle, slightly from above:
- The chair faces toward the viewer's right-front, exactly as in the photo: we see the front face of the near
  rolled arm, the inside of the far arm, the big padded back behind her head and shoulders, the seat, and the
  padded footrest popped out toward the lower right with her legs resting on it.
- Chair: a plush, overstuffed La-Z-Boy in deep rose / burgundy fabric - thick rounded arms, pillowy back with
  a couple of horizontal cushion seams, piping along the edges, fabric texture/shading that shows its volume,
  a lace doily over the top of the back. Short wooden feet are fine but the lower part of the chair may run off
  the bottom of the canvas.
- Granny: head tipped back on the cushion, mouth open snoring, eyes shut, round spectacles, grey curly hair in a
  bun, lavender cardigan over a flowered dress, hands folded on her tummy (or one hand on the chair arm like the
  photo), plaid blanket over her lap and legs, fluffy pink slippers on the footrest, knitting needles and a ball
  of red wool in her lap. Kindly, a bit plump, clearly an old lady. Make her face readable: it is the focal point.
- Canvas: exactly 240 x 220, RGBA. Fill the canvas well (chair roughly 220 px wide); no floor, no wall, no shadow.

## Animation (4 frames, loop)
0 = at rest, 1 = breathing in, 2 = chest fully up and mouth widest (peak of the snore), 3 = breathing out.
Her whole chest and tummy should visibly rise (3-4 px at the peak), with her hands riding on it, and her head
may lift 1 px. Everything else pixel-identical between frames.

## Deliverables
- The four PNGs, a refreshed `preview.png` (all sprites, 3x nearest-neighbour, on #7a9f8e), verification as before.
- In NOTES.md add a line `granny mouth: x,y` giving the pixel position of her mouth in the 240x220 canvas
  (the game floats "Z"s up from there).
- Take the time to make this one good: if you can generate an image to work from, do, then pixelise and clean
  it by script; look at your own preview and iterate at least once before you finish.
