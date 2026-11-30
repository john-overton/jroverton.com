# Helicopter, drone, cruise missile and guided bomb sprites

Use $imagegen to generate the art, then cut, scale and palette-reduce with ImageMagick/Python. Do not draw the art with code.

Small side-view sprites for a 2D artillery game (tanks are 30 px long). The game mirrors them for the other direction, so
EVERY frame faces RIGHT (nose to the right).
Style: crisp pixel art to match the game: dark navy outline #141226, limited palette, no anti-aliasing, no glow or halo, lit
from the upper left, readable against bright sky and dark night sky. No readable text, no real insignia, no flags.
All frames of one subject must be the same subject at the same scale and palette, so they can be swapped mid-flight.

Deliver in `art/air/kit/` (transparent background, binary alpha, at most 32 colours each):

1. Attack helicopter (two-seat gunship, olive drab, stub wings with rocket pods, chin gun), each frame exactly 64 x 32.
   Draw the helicopter WITHOUT its main rotor blades (hub only): the game draws the spinning rotor itself. Keep the rotor hub
   at the same pixel position in every frame and tell me that position in the verification file.
   - `heli-0.png` nose-down approach, about 15 degrees
   - `heli-1.png` hover, level
   - `heli-2.png` hover, level, chin gun firing (muzzle flash)
   - `heli-3.png` banking away: rolled so the top and back show, nose slightly up
2. Strafing drone (a slim grey propeller drone with long straight wings, a bulbous nose and a V tail, missile under the wing),
   each frame exactly 48 x 24:
   - `drone-0.png` shallow dive, nose about 10 degrees down
   - `drone-1.png` level, gun or missile firing (small flash)
   - `drone-2.png` banking away, top of the wings showing
3. Cruise missile (a long grey cylinder with a rounded nose, small straight wings mid-body, tail fins, jet exhaust at the back),
   each frame exactly 40 x 16, missile pointing RIGHT and level in all three (the game rotates it):
   - `tomahawk-0.png` boost: wings folded away, big rocket flame
   - `tomahawk-1.png` cruise: wings out, small jet flame
   - `tomahawk-2.png` cruise, the flame flickered a little differently
4. Laser-guided bomb (a fat olive bomb with a pointed seeker nose on a thin neck, small canard fins at the front and big
   pop-out tail fins), exactly 24 x 10, pointing RIGHT and level (the game rotates it to point down):
   - `lgb-0.png`

Also `rotor-preview.png` (all frames at 4x on sky blue and on dark navy), and LAST of all `rotor-verification.json`
(file sizes, colour counts, alpha binary, helicopter rotor hub x,y): it is the signal that the job is done.
