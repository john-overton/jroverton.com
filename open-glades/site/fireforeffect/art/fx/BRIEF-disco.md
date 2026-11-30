# Disco ball sprite (the DISCO BOMB's mirror ball)

Use $imagegen to generate the art, then cut, scale and palette-reduce with ImageMagick/Python. Do not draw the art with code.

A classic mirror ball for a 2D pixel-art artillery game. It pops up out of the ground, hangs in the air spinning and throws
coloured light and bomblets. Today it is a 10 px code-drawn disc; this sprite replaces it at about three times the size.

Deliver in `art/fx/kit/` FOUR frames of ONE ball spinning about its vertical axis, each exactly 32 x 32, transparent
background, binary alpha, at most 32 colours:
- `disco-0.png`, `disco-1.png`, `disco-2.png`, `disco-3.png`
- a round ball about 28 px across, centred, covered in small square mirror tiles in rows that follow the curve of the sphere;
  silver and pale steel tiles with a dark navy outline (#141226) and dark grout between tiles;
- bright white glints on some tiles and a few tiles reflecting neon colours (hot pink #ff4fd8, cyan #4ff0ff, lime #7dff5a,
  yellow #ffe14f, violet #b06bff, orange #ff8a3c);
- from frame to frame the tile columns shift sideways by about a quarter of a tile-width step so the four frames loop as a
  smooth rotation, and the glints and coloured reflections move to different tiles; the outline and size must be IDENTICAL in
  all four frames (only the surface changes);
- a small dark cap and short stub of chain at the very top (2-3 px), the same in every frame;
- lit from the upper left, slightly darker lower right; crisp pixel art, no anti-aliasing, no glow or halo, no rays (the game
  draws the light rays itself), readable against bright sky and against night sky.

Also `disco-preview.png` (the four frames at 6x on sky blue and on dark navy) and LAST of all `disco-verification.json`
(sizes, colour counts, alpha binary, outline identical across frames): it is the signal that the job is done.
