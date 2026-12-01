# Fireworks Show launcher racks ("bleachers" of mortar tubes with American flags)

Use $imagegen to generate the art, then cut, scale and palette-reduce with ImageMagick/Python. Do not draw the art with code.

A fun utility in a 2D pixel-art artillery game (tanks are 30 px long): the player deploys a FIREWORKS SHOW. A rack like this
stands on the ground on each side of the tank and fires fireworks into the sky for 30 seconds. The game mirrors the sprite for
the other side, so draw it ONCE, leaning/facing RIGHT.

The rack: a small set of stepped BLEACHERS (a three-tier aluminium-and-wood grandstand frame, seen from the side/three-quarter
front) used as a launch stand, with rows of firework MORTAR TUBES stacked on every tier — fat cardboard/HDPE tubes in red,
white and blue with gold bands, pointing up and fanned a little outward, a few fuses and wires hanging between them — and
TWO American flags (stars and stripes) on short poles at the top corners, STREAMING in the wind to the left (trailing behind).
Festive, a bit over the top, 4th-of-July feeling: bunting along the front rail, a couple of spent tubes on the ground.

Style: crisp pixel art to match the game: dark navy outline #141226, limited palette, no anti-aliasing, no glow or halo, lit
from the upper left, readable against bright sky and night sky. No readable text.

Deliver in `art/fx/kit/` FOUR animation frames of the SAME rack, each exactly 72 x 60, transparent background, binary alpha,
at most 40 colours, the rack's feet resting on the BOTTOM edge of the image and centred:
- `show-rack-0.png` .. `show-rack-3.png`: identical rack and tubes in every frame (pixel-for-pixel), only the two flags and
  the bunting ripple through a 4-frame wave cycle that loops smoothly.
Also `show-rack-fire.png` (72 x 60): the same rack as frame 0 with bright muzzle flashes and smoke puffs at the mouths of
several tubes (the game flashes this for a frame or two when a volley goes up).
Also `show-preview.png` (all frames at 4x on sky blue and on dark navy) and LAST of all `show-verification.json` (sizes,
colour counts, alpha binary, rack identical across the four frames outside the flag/bunting pixels): the signal that the job
is done.
