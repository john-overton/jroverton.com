# Fridge kit: the jello backdrop as parts ($imagegen)

Use $imagegen for the artwork in this task: generate real images, then cut, scale and clean them by script.
Work only inside `art/jello/kit/` (create it). Do not edit anything else.

## Why
The game's "Jello Bowl" backdrop is the inside of a fridge. The owner likes the single painted image
`art/jello/fridge-source.png` (LOOK AT IT: it is the style reference - match its pixel-art style, palette,
outline weight, shading and level of detail exactly). But one flat image cannot fit every screen: phones in
landscape are 2.2:1, tablets 4:3, portrait phones 1:2. So we need the same fridge as a KIT OF PARTS that the
game assembles to fit any size: a tiling wall, shelves at any width, and groceries placed along them.

## Scale
Everything at one scale, in game pixels (1 art pixel = 1 PNG pixel, no anti-aliasing, binary alpha 0/255,
crisp nearest-neighbour edges). The reference image is about 2.05x the game scale: an item that is 200 px tall in
`fridge-source.png` should be about 98 px tall in the kit. Keep relative sizes between items as in the reference.

## Parts to deliver (PNG, RGBA)
Structure:
- `wall.png` - 64 x 64, opaque, seamlessly tileable in BOTH directions: the pale ice-blue ribbed plastic back
  wall (vertical ribs as in the reference). No lighting gradient, so it tiles invisibly.
- `shelf.png` - 64 x 12, seamlessly tileable horizontally: the glass shelf seen edge-on (bright glass edge,
  thin shadow line under it; transparent where there is no shelf).
- `rail.png` - 12 x 32, seamlessly tileable vertically: the slotted metal shelf rail at the fridge's side.
- `lamp.png` - about 120 x 22: the interior lamp fitting (glowing), transparent around it.
- `glow.png` - about 260 x 110: the lamp's soft warm glow on the wall, as a DITHERED pixel pattern with binary
  alpha (no semi-transparency), transparent elsewhere.

Groceries, each a separate trimmed sprite on a transparent background, standing upright, bottom edge = the
surface it stands on, no shadow, no shelf:
- Small (shelf items, roughly 40-75 px tall): `eggs`, `pickles`, `ketchup`, `mustard`, `fruit-bowl` (bananas,
  apples, oranges, grapes), `oj-carton`, `yoghurts` (two pots stacked), `butter-dish`, `jam-red`, `jam-purple`,
  `can-red`, `can-blue`, `can-green`, `cheese-wedge`, `lettuce`, `soda-bottle-small`, `mayo-jar`, `cake-slice`.
- Large (stand on the bottom shelf beside the bowl, roughly 110-150 px tall): `milk` (labelled MILK),
  `leftovers` (three stacked containers with red, blue, purple lids and a white takeaway box on top),
  `beer` (cardboard six-pack labelled BEER with brown bottles), `cola` (big bottle, red label),
  `pineapple`, `juice-jug`, `watermelon` (a whole one or a big half), `wine-bottle`.
File names exactly as above with `.png`. The first thirteen small items and the first five large ones should be
recognisably THE SAME objects as in the reference image; the rest are new, in the same style.

Also:
- `manifest.json`: for every sprite `{ "name", "file", "w", "h", "kind": "small" | "large" | "structure" }`.
- `preview.png`: a mock-up assembling the kit at 760 x 400 (wall tiled, rails, lamp and glow, one shelf at
  y = 150 with the small items along it, large items along the bottom at the left and right with the middle third
  empty), scaled 2x nearest-neighbour. And `preview-tall.png`: the same kit assembled at 400 x 800 with three
  shelves, to prove it works in portrait.
- `NOTES.md`: how it was made, anything not to spec.
- Verify by script: sizes, binary alpha, tiles really seamless (compare opposite edges), every listed file exists.

Quality bar: this replaces art the owner already likes, so it must look at least as good as the reference.
Generate, inspect your own previews next to `fridge-source.png`, and iterate until the style matches.
