# Back yard kit ($imagegen)

Use $imagegen for the artwork: generate real images, then cut, scale and clean them by script.
Work only inside `art/yard/kit/` (create it). Do not edit anything else.

## Context
Fire for Effect is a pixel-art artillery game with tiny 14 px tanks. The "Back Yard" biome is an ordinary
lawn seen from TANK HEIGHT, so blades of grass tower overhead like trees and an ant is a monster.
`art/yard/current-screenshot.png` shows it now (2x scale): flat code-drawn blades, one daisy and an ant.
It needs love: richer, more detailed, more alive. The game keeps its own sky, sun and clouds - you supply the
lawn and its inhabitants as a KIT OF PARTS which the game scatters to fit any screen shape (phones 2.2:1,
tablets 4:3, portrait 1:2).

## Style
Match `art/jello/kit/catalogue.png` and `art/jello/fridge-source.png` (look at both): detailed, cheerful
16-bit pixel art, dark selective outlines, rich shading, saturated colour. True pixel art at game scale:
1 art pixel = 1 PNG pixel, crisp edges, no anti-aliasing, binary alpha (0 or 255), transparent backgrounds,
no ground shadows. Sunny afternoon light from the upper left. DELIVER AT THE SIZES GIVEN (the fridge kit came
out 1.4x too big and had to be shrunk).

## Parts (each a separate trimmed PNG; bottom edge = ground level unless noted)
Grass, the main event - blades and clumps seen from below, tapering, bending, overlapping, with lit edges:
- `grass-far-1..4.png`: hazy, bluish-green distant clumps, each about 110-160 wide x 180-260 tall.
- `grass-near-1..5.png`: saturated mid-green foreground clumps, each about 130-190 wide x 200-300 tall,
  a few with a dewdrop or a seed head.
- `grass-tuft-1..3.png`: short thick tufts about 80 wide x 60-90 tall, to hide the bottoms of things.
Flowers and plants (tall, on stems, seen from below):
- `daisy.png` (about 90 x 230), `dandelion-yellow.png` (80 x 210), `dandelion-clock.png` (seed head, 80 x 220),
  `clover.png` (three-leaf, with a white clover flower, 90 x 120), `tulip-red.png` (70 x 240),
  `buttercup.png` (60 x 170), `mushroom.png` (red toadstool with white spots, 90 x 100).
Garden things looming in the distance (big, far away):
- `gnome.png` (garden gnome, red hat, about 110 x 190), `watering-can.png` (150 x 130),
  `ball.png` (a kids' ball, 120 x 120), `flowerpot.png` (terracotta with a plant, 120 x 150),
  `fence.png` (white picket fence section, 96 wide x 220 tall, seamlessly tileable horizontally).
Creatures (side view; animation frames must share one canvas size and stay registered):
- `ant-0..7.png`: a worker ant walking LEFT, 8-frame walk cycle (tripod gait), each frame 200 x 110,
  feet on the bottom edge. Chestnut brown, glossy, a little menacing.
- `butterfly-0..3.png`: a butterfly flapping, 4 frames, each 40 x 36 (orange and black, facing right).
- `bee-0..1.png`: a bumblebee, 2 wing frames, each 34 x 26, facing right.
- `ladybird-0..1.png`: a ladybird walking, 2 frames, each 26 x 18, facing right.
- `snail.png`: a garden snail, 80 x 56, facing left.
- `seed.png`: one drifting dandelion seed, about 12 x 16.

## Also deliver
- `manifest.json`: `{ name, file, w, h, kind }` for every sprite (kind: grass-far, grass-near, tuft, flower,
  object, creature, misc).
- `catalogue.png`: every sprite laid out on a sky-blue (#78b4ea) background, 2x nearest-neighbour.
- `preview.png` (760 x 400, shown 2x) and `preview-tall.png` (400 x 800, shown 2x): mock-ups of a lawn assembled
  from the kit over a blue sky - fence far back, far grass, flowers and a gnome among it, the ant walking through,
  near grass in front, the bottom 120 px left clear (terrain covers it).
- `NOTES.md`, and a verification script run: sizes within 10% of those asked, binary alpha, the fence tile
  seamless, animation frames the same size, every file present.
Quality bar: at least as good as the fridge kit. Inspect your previews and iterate until it looks lush.
