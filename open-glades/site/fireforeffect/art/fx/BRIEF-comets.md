# Comets for the Station and Moon skies

Use $imagegen to generate the art, then cut, scale and palette-reduce with ImageMagick/Python. Do not draw the art with code.

The space biomes have a small "comet" streak crossing the black starry sky (see the current ones: `art/station/parts/comet.png`,
a 40x12 blue blob with a stubby tail, and `art/moon/parts/shooting-star.png`, a 30x8 white dash). They do not read as comets.
Replace them with ACTUAL comets, as seen in astrophotography:
- a small, very bright, nearly white nucleus with a soft-edged rounded coma around it (done with dithered pixel steps, NOT
  anti-aliasing or alpha glow);
- a long, broad, gently CURVED dust tail fanning out behind and fading to nothing through a few dithered steps;
- a second thin, straight, fainter ion tail leaving at a slightly different angle from the dust tail;
- a few loose specks of debris along the tail.
Each comet travels to the RIGHT: nucleus at the right end, tails streaming to the left. The game mirrors it for the other way.

Deliver in `art/fx/kit/` FOUR variants, each exactly 96 x 32, transparent background, binary alpha, at most 24 colours, crisp
pixel art, no anti-aliasing, no outline (it is a glowing thing on a black sky):
- `comet-0.png` RED: white-hot nucleus, orange coma, deep red/crimson dust tail, pale pink ion tail
- `comet-1.png` RED-GOLD: yellow-white nucleus, amber coma, red-orange dust tail with a shorter, wider fan
- `comet-2.png` BLUE: white nucleus, cyan coma, electric blue dust tail, pale violet ion tail
- `comet-3.png` ICE BLUE-GREEN: white nucleus, teal-green coma, long narrow blue tail
Vary the tail length, curve and width between the four so they look like different comets, not recolours.

Also `comets-preview.png` (the four at 4x on black with a few stars) and LAST of all `comets-verification.json` (sizes, colour
counts, alpha binary): it is the signal that the job is done.
