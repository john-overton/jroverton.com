# Strike aircraft sprites: jet, high bomber, AC-130 gunship

Use $imagegen to generate the art, then cut, scale and palette-reduce with ImageMagick/Python. Do not draw the art with code.

These are small side-view aircraft for a 2D artillery game (tanks are 30 px long). They fly across the battlefield, seen from
the side, and the game mirrors them for the other direction, so EVERY frame faces RIGHT (nose to the right).
Style: crisp pixel art to match the game: dark navy outline #141226, limited palette, no anti-aliasing, no glow or halo, lit
from the upper left, readable against bright sky and dark night sky. No readable text, no real insignia, no flags.
All frames of one aircraft must be the same aircraft at the same scale and palette, so they can be swapped mid-flight.

Deliver in `art/air/kit/` (transparent background, binary alpha, at most 32 colours each):

1. Strike jet (a single-seat ground-attack jet, grey, bombs under the wings), each frame exactly 64 x 32, aircraft centred:
   - `jet-0.png` diving in: nose about 25 degrees down
   - `jet-1.png` levelling: nose about 10 degrees down
   - `jet-2.png` level flight, pure side view
   - `jet-3.png` pulling up: nose about 20 degrees up, afterburner lit
   - `jet-4.png` banking away from the viewer: rolled so the top of the wings and the back show, nose slightly up
2. High-altitude bomber (a big swept-wing jet bomber, dark grey, seen small and far up), each frame exactly 72 x 24:
   - `bomber-0.png` level side view
   - `bomber-1.png` the same with the bomb-bay doors open underneath
3. AC-130 style gunship (four-engine turboprop transport, dark gunmetal grey, high wing, guns pointing out of the LEFT side
   of the fuselage toward the viewer/ground), each frame exactly 96 x 40. Propellers drawn as blurred discs:
   - `gunship-0.png` level side view
   - `gunship-1.png` in a left pylon turn: banked about 25 degrees so the belly tilts away and the gun side faces down
     toward the viewer, gun barrels visible under the wing root
   - `gunship-2.png` the same bank with muzzle flashes at the guns

Also `planes-preview.png` (all frames at 4x on sky blue and on dark navy), and LAST of all `planes-verification.json`
(file sizes, colour counts, alpha binary): it is the signal that the job is done.
