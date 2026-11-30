# One more strip per biome: `ground.png` ($imagegen)

Use $imagegen, then make it tile by script. Work only inside `art/<biome>/kit/` folders; create nothing else.
Another agent is, right now, producing `far.png`, `mid.png`, `near.png` for each biome (see
`art/_kits/BRIEF-distant-ranges.md` - read it for the style rules, they all apply). You add ONE file per biome.

## The problem
`art/_kits/feedback-bare-below-near.webp` is a screenshot of the game: when the battlefield is blasted away, the
space under the `near` range shows as a flat dark fill. The painted land must carry on all the way down the
screen.

## What to make, for each biome that has a `near.png`
`art/<biome>/kit/ground.png` - exactly 768 x 120, fully opaque, SEAMLESSLY TILEABLE HORIZONTALLY.
It is the land between the `near` ridge and the battlefield - the same place, continuing toward the viewer -
and the game draws it directly underneath `near.png`, overlapping near's bottom 10 rows.
- Its top 10 rows must be exactly the flat colour of the bottom rows of that biome's `near.png` (read the
  pixel and use it), so the two join with no visible line; let detail grow out of that colour below row 10.
- Content is the same terrain as the near ridge, a little closer: for grassland, meadow grass with drifts of
  wildflowers, a worn track, a hedge line; for the beach, sand with ripples, shells, tide lines and tufts of
  dune grass; for the jungle, undergrowth, broad leaves, roots and a dark stream; desert: cracked earth,
  scrub, stones, a dry wash; snow: wind-carved drifts, half-buried rocks, animal tracks; mountain: scree,
  alpine turf, boulders; mars: rippled dust, pebbles, rover tracks; moon: regolith, small craters, bootprints,
  hard shadows.
- Keep it QUIET: it sits right behind the fight, so medium-low contrast, no bright eye-catching objects, and it
  darkens gradually toward the bottom. The bottom 6 rows are one flat colour (the game extends it).
- Still distant scale and the same pixel-art style as near.png: 1 art pixel = 1 PNG pixel, crisp, no
  anti-aliasing, daytime colours.

## Order and timing
Do `grass`, `beach`, `jungle` first (their near.png exist now). Then for `desert`, `snow`, `mountain`, `mars`,
`moon`: each is ready for you once `art/<biome>/kit/verification-ranges.json` exists; if it does not exist yet,
wait and check again every minute (sleep in a shell loop) - do not make a ground strip before its near.png is
final. After writing each ground.png, write `art/<biome>/kit/verification-ground.json` (size, top-10-rows
colour equals near's bottom colour, horizontal seam check, bottom rows flat) - another agent picks the strip up
when that file appears. Do not edit any other file in those folders. Do not ask questions. When all eight are
done, reply with a summary.
