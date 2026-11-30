# Station: a close-up astronaut in a manoeuvring unit, drifting past (REDO)

Use $imagegen to generate the art, then cut, scale and palette-reduce with ImageMagick/Python. Do not draw the art with code.

The first version (a plain front-on spacewalker) is not what is wanted. Look at `art/station/kit/astronaut-reference.png`: that
is the pose and the kit to go for. An astronaut flying FREE, with no tether, strapped into a jet backpack "manoeuvring unit":
- the big white box of the unit behind the back and shoulders, taller than the helmet, with its two arms coming forward at
  waist height on either side, each ending in a hand-controller the gloved hands rest on;
- small thruster blocks at the unit's corners, a camera or lamp on a short arm above one shoulder;
- white EVA suit, bulky, with a gold strap across the chest, red bands round the thighs, a chest control box;
- helmet with a dark gold visor (a curved reflection of the blue Earth and a glint), turned a little toward the viewer;
- seen three-quarters from the front and slightly from below, the whole figure tilted back about 30 degrees as in the photo,
  legs together, bent a little at the knee and trailing down and forward, boots toward the lower left. Relaxed and weightless.
Make it an original drawing in that spirit, not a trace: no readable text, no agency logos, no real flags or mission patches.
Style: crisp pixel art to match the game (dark navy outline #141226, limited palette, no anti-aliasing, no soft glow or halo),
lit from the upper left, readable against a black starry sky and against a bright blue Earth.

Deliver in `art/station/kit/`, replacing the earlier files of the same names:
- `astronaut-close-0.png` and `astronaut-close-1.png`, both exactly 104 x 104, transparent background, binary alpha, at most
  56 colours, the figure filling most of the square. Frame 1 is the same astronaut with a small weightless change: the legs
  drifted a few pixels, one hand shifted on its controller, and a tiny puff from one thruster block. The two alternate slowly,
  so the unit, torso and helmet must line up exactly between frames.
- `astronaut-close-preview.png`: both frames at 4x on black and on blue.
- `astronaut-close-verification.json` (sizes, colour counts, alpha binary), written LAST: it is the signal that the job is done.
