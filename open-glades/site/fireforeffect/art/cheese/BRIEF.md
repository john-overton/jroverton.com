# Pixel art brief: the cheese board's room

Fire for Effect is a pixel-art artillery game (tiny tanks on destructible ground). In the "Swiss cheese"
biome the battlefield is a pile of cheese on a table, and the BACKDROP is a cosy sitting room seen from the
table top. We need three hand-quality pixel-art sprites for that backdrop, each with animation frames.
Generate them (use image generation if you have it, then clean up with scripts), and save PNGs here in
`art/cheese/`. Do NOT edit anything outside `art/cheese/` - another agent wires the art into the game.

## Style
- True pixel art: hard edges, no anti-aliasing, no blur, no gradients; 1 art pixel = 1 PNG pixel at the sizes below.
- Limited warm palette (about 24-32 colours per sprite), dark outline or selective outlining, clear readable shapes.
- Transparent background (real alpha, fully transparent or fully opaque pixels only). No drop shadows on the ground, no text, no border.
- Lighting from the upper left (a window is to the left of the room).
- It sits behind the action, in front of sage-green striped wallpaper (#7a9f8e) and dark wood panelling (#6b4a32), so it must read against both.

## 1. `granny-0.png` ... `granny-3.png` (each exactly 260 x 190)
An elderly woman fast asleep and snoring in a big overstuffed La-Z-Boy style recliner - plush, puffy, rolled
arms, thick padded back and a pop-up padded footrest, the kind of armchair that swallows you. NOT a
hospital or dentist chair: no thin slab back, no metal struts.
- Side view, her head at the LEFT (resting back on the chair), feet at the RIGHT up on the footrest. Fully reclined-ish (about 40 degrees).
- Granny: grey curly hair in a bun, round spectacles, mouth open mid-snore, lavender cardigan over a flowered dress, plaid blanket over her legs, fluffy pink slippers, knitting and a ball of red wool in her lap, one hand on her tummy.
- Chair upholstery: deep rose / burgundy fabric, with a lace doily on the headrest.
- The chair must reach the bottom edge of the canvas (it is cut off by the table in game, so no feet or floor needed).
- 4 frames of a breathing loop: frame 0 = chest at rest, 1 = rising, 2 = fully up (peak of the snore, mouth widest), 3 = falling. ONLY her chest/tummy, the hand on it, and her mouth may change between frames; everything else must be pixel-identical across frames (same canvas, same position).

## 2. `clock-0.png` ... `clock-7.png` (each exactly 100 x 340)
A tall, handsome antique grandfather (longcase) clock, front view, dark walnut with brass details: swan-neck
pediment with finials, round or arched dial with roman numerals and a moon dial, a long glass door in the trunk
showing brass weights on chains and a brass pendulum, and a plinth base that reaches the bottom of the canvas.
- 8 frames of the pendulum swinging: frame 0 = far left, frame 4 = far right, frames 1-3 swing left to right, frames 5-7 swing back right to left (so 0..7 loops smoothly). ONLY the pendulum (rod and bob) changes; everything else pixel-identical.

## 3. `mouse-0.png` ... `mouse-5.png` (each exactly 110 x 110)
A cute grey house mouse standing up on his hind legs, facing RIGHT, big round pink-lined ears, bright black
eye, pink nose, whiskers, little pink paws held up in front. He peeks in from the LEFT edge of the screen, so
his body should run off the LEFT edge of the canvas (cut off there) and his feet reach the bottom edge.
- Frames: 0 = idle, looking right; 1 = idle, ears and nose twitched slightly; 2 = blink (eye closed); 3 = squeak, mouth open, ears back a little; 4 = squeak, mouth wide open, whiskers splayed; 5 = looking slightly up, sniffing.
- Same body position in every frame; only head details move.

## Deliverables
- The PNG frames above, exact sizes, RGBA.
- `preview.png`: a contact sheet of every frame on a #7a9f8e background, scaled up 3x with nearest-neighbour, so a person can review it.
- `NOTES.md`: how you made them, the palette, and anything that did not come out to spec.
- Verify with a script before finishing: sizes exact, alpha only 0 or 255, non-animated regions identical between frames (report the bounding box of pixels that differ per sprite).
