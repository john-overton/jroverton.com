# Pixel art brief: inside the fridge (jello biome backdrop)

Fire for Effect is a pixel-art artillery game (tiny 14 px tanks on destructible ground). In the "Jello Bowl"
biome the battlefield is a big china bowl of translucent jello, and the BACKDROP is the inside of a household
refrigerator: the bowl is sitting on a fridge shelf among the groceries, seen from shelf height, so everything
around it looks enormous. Produce TWO different sample backdrops (A and B) so the owner can choose. Work only
inside `art/jello/`. Do not edit anything else - another agent wires the art into the game.

## What to draw (both samples)
The interior of an open, lit fridge, looking straight at the back wall:
- Back wall: pale cool white/ice-blue moulded plastic with vertical ribs, an interior light at the top
  centre casting a soft warm glow, slotted shelf rails near the left and right edges.
- A glass shelf crossing the full width at about 40% of the height from the top, seen edge-on (a bright
  glass edge with a thin shadow under it), with smaller groceries standing on it.
- Big groceries standing on the lower shelf (the one the bowl is on), tall enough to rise from the bottom edge
  to just under the glass shelf. These crowd in from the left and right; keep the middle 30% of the width
  lower and less busy, because the jello mound and the action are there.
- Must include, clearly readable: a carton of MILK, bottles of BEER (a six-pack is ideal), STACKED LEFTOVERS
  (tupperware / takeaway boxes with coloured lids), and FRUIT (e.g. a bowl with bananas, apples, oranges,
  grapes; a pineapple or watermelon). Fill out with the usual things: eggs, pickles, ketchup and mustard,
  orange juice, yoghurts, butter dish, jam, soda cans, a cola bottle, a pizza box, cheese, a lettuce.
- Labels may carry short generic words (MILK, BEER, OJ) in a tiny pixel font; no real brands or logos.

## Style
- True pixel art: crisp hard edges, no anti-aliasing, no blur, no smooth gradients (dither or band instead),
  1 art pixel = 1 PNG pixel at the sizes below. Limited palette, about 32-48 colours per image.
- Cheerful, clean, readable shapes with dark selective outlines on the groceries; cool pale background so the
  colourful food and the (red / green / orange / purple / blue) jello stand out against it.
- Light from the top centre (the fridge lamp). No text other than tiny labels. No border, no watermark.

## Deliverables, for EACH sample (A and B)
The game draws the backdrop as two parallax layers, so deliver each sample as two PNGs plus a composite:
- `fridge-A-back.png` : exactly 940 x 400, fully opaque. Back wall, light, rails, the glass shelf and
  everything standing on it. Nothing important in the bottom 150 px (it is hidden by the bowl).
- `fridge-A-front.png`: exactly 940 x 400, transparent background, binary alpha (0 or 255 only). The big
  foreground groceries only, standing on the bottom edge; their tops must stay below y = 170.
- `fridge-A-preview.png`: the front layer composited over the back layer, scaled 2x nearest-neighbour.
- Same three files for B (`fridge-B-...`).
Make A and B genuinely different takes (different arrangement, different mix of items, different palette
warmth) - not the same picture twice.

Also write `NOTES.md` (how you made them, palettes, anything not to spec) and verify by script before you
finish: exact sizes, opaque back layers, binary alpha on front layers, front content within y >= 170.
Take the time to make these good: if you can generate images to work from, do so, then pixelise and clean
them by script; look at your own previews and iterate at least once.
