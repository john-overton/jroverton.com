# Fire for Effect: touch control buttons (pixel art)

Use $imagegen to generate the art, then cut, scale and palette-reduce it with ImageMagick/Python. Do not draw the art with code.

These are the on-screen control buttons of a pixel-art artillery game (tanks lobbing shells over hills). They sit over the
battlefield on a phone, so they must be small, chunky and readable, in the game's look: thick dark navy outline `#141226`,
cream `#f7eedd`, brass/gold `#e8b838`, gunmetal greys, fire red `#e0524a`, cyan glass `#4ff0ff`. Military field-radio /
cockpit hardware feel: bolted metal plates, rubber keys, a missile-launch switch. No text or letters anywhere in the art.

Deliver every frame as its own PNG in `art/ui/kit/`, true pixel art at the native size given (one art pixel = one image
pixel, no anti-aliasing, no soft shadows), transparent background with binary alpha, at most 32 colours per sprite.
Frames of one button must be the same size and line up exactly (the base plate must not move between frames).

1. `arrow-0.png`, `arrow-1.png`, `arrow-2.png`: 32x32. A square rubber/metal key with a bold arrow pointing LEFT.
   0 = idle, 1 = pressed down (key sunk 2 px, darker), 2 = lit (arrow glowing gold, a small highlight). The game mirrors
   it for right, and rotates it for up and down, so keep the lighting neutral (lit from straight on / top).
2. `plus-0..2.png` and `minus-0..2.png`: 32x32, the same key with a plus and with a minus, same three states.
3. `fire-0.png` .. `fire-5.png`: 56x56. A big round red launch button on a hazard-striped (black/yellow) bolted base plate,
   under a hinged clear glass safety cover. 0 = cover closed over the button (glass glints, button dim beneath);
   1, 2 = cover swinging up on its hinge at the back/top edge; 3 = cover fully up, button exposed and glowing, ready;
   4 = button pressed in, bright flash; 5 = button released, cover still up, after-glow.
4. `kit-0.png`, `kit-1.png`: 32x32. A key showing a small shield/toolbox emblem (the "kit" of shields and repair items).
   0 = idle, 1 = pressed.
5. `weapon-frame.png`: 72x32. An empty recessed display panel (dark glass with a thin gold bezel, bolted corners) that
   the game draws the current weapon's icon and name into. Keep the middle empty and dark.

Also write `art/ui/kit/preview.png`: every frame laid out on a mid-grey and on a grass-green background at 4x, and
`art/ui/kit/verification.json` listing each file, its size, colour count and whether alpha is binary. Write the
verification file LAST: it is the signal that the job is finished. Keep sources under `art/ui/kit/sources/`.
