# Backdrop kits for ten biomes ($imagegen)

Use $imagegen for all artwork: generate real images, then cut, scale and clean them by script.
Fire for Effect is a pixel-art artillery game with tiny 14 px tanks on destructible ground. Each biome keeps the
game's own sky, sun/moon, clouds and two ranges of silhouette hills; you supply a KIT OF PARTS per biome that
the game scatters along those hills and animates, so backdrops fit any screen shape and feel alive.
You already made two such kits: look at `art/yard/kit/catalogue.png` and `art/jello/kit/catalogue.png` and
MATCH THAT STYLE AND QUALITY (detailed, cheerful 16-bit pixel art, dark selective outlines, rich shading).

## Rules for every sprite
- True pixel art at game scale: 1 art pixel = 1 PNG pixel, crisp edges, no anti-aliasing, binary alpha (0/255),
  transparent background, trimmed, no ground shadow, no text or logos.
- DELIVER AT THE SIZES GIVEN (within 10%). "far" sprites sit on distant hills and are small; "near" sprites sit
  on the nearer hills and are larger. Bottom edge = the ground the thing stands on (leave 4-6 px of roots/base
  that can sink into the hill).
- Light from the upper left, daytime colours (the game tints them itself for dusk, night and storms).
- Animation frames: same canvas size for every frame of a set, registered, named `name-0.png`, `name-1.png`...
  Creatures face RIGHT unless stated.
- One folder per biome: `art/<biome>/kit/` containing the PNGs, `manifest.json` (`{name,file,w,h,kind}` per
  sprite, kind = far | near | mover | misc), `catalogue.png` (all sprites on a fitting sky colour, 2x
  nearest-neighbour, labelled) and a short `NOTES.md`. Verify by script (sizes, binary alpha, frame sets
  consistent, files present) and write `verification.json`.
- Do the biomes IN THIS ORDER and FINISH each folder completely (manifest + catalogue + verification) before
  starting the next, because another agent picks each one up as soon as its `verification.json` appears.
- Work only inside `art/<biome>/kit/` folders. Do not touch anything else.

## 1. `grass` - rolling farmland
far (30-70 px tall): `oak-far-1`, `oak-far-2`, `pine-far`, `barn` (red barn, 70x50), `farmhouse` (60x48),
`windmill-0..3` (old wooden windmill, 4 frames of the sails turning, each 56x84), `haystack` (30x24),
`cow` (28x20), `sheep` (20x16), `fence-far` (rail fence, 64x14, tileable horizontally).
near (60-150 px tall): `oak-near-1`, `oak-near-2` (big leafy oaks, about 120x140), `birch` (60x130),
`bush-1`, `bush-2` (60x40), `wildflowers-1`, `wildflowers-2` (patch, 70x30), `scarecrow` (50x80),
`signpost` (wooden, blank, 36x56), `boulder` (50x34).
movers: `bird-0..3` (small dark bird flapping, 20x16), `butterfly-0..3` (white, 16x14).

## 2. `beach` - tropical shore
far: `island` (small palm island silhouette in colour, 90x40), `lighthouse` (red and white, 36x90),
`sailboat-0..1` (2 frames rocking, 48x52), `rock-far` (50x28), `palm-far-1`, `palm-far-2` (40x70).
near: `palm-near-1`, `palm-near-2`, `palm-near-3` (leaning coconut palms, about 110x150), `umbrella` (striped
beach umbrella, 80x80), `deckchair` (46x40), `sandcastle` (56x44), `surfboard` (stuck upright in sand, 26x80),
`beach-rock` (60x36), `driftwood` (70x24), `lifeguard-tower` (70x100).
movers: `gull-0..3` (seagull flapping, 26x18), `crab-0..1` (red crab scuttling, 24x16, faces left).

## 3. `jungle` - dense rainforest
far: `jungle-tree-far-1..3` (tall canopy trees with vines, 60-90 wide x 110-150 tall), `ruin-far` (overgrown
stone temple steps, 90x70), `waterfall-0..2` (3 frames, falling water down a rock face, 40x110).
near: `jungle-tree-near-1..2` (huge buttress-rooted trees, 140x190), `fern-1`, `fern-2` (giant ferns, 90x70),
`banana-plant` (80x110), `idol` (mossy stone head, 60x70), `vines` (hanging curtain of vines, 90x150, top edge =
where it hangs from), `flower-bush` (tropical flowers, 70x50), `toucan-perch` (toucan on a branch stub, 44x40).
movers: `parrot-0..3` (scarlet macaw flying, 34x26), `monkey-0..1` (small monkey swinging, 30x40),
`firefly` (single glowing dot with halo, 7x7).

## 4. `desert` - the old west
far: `mesa-far-1`, `mesa-far-2` (flat-topped buttes, 120x70), `cactus-far-1`, `cactus-far-2` (saguaro, 24x50),
`windpump` (lattice windpump, 36x80), `wagon` (covered wagon, 60x40).
near: `saguaro-1`, `saguaro-2`, `saguaro-3` (tall saguaros, 60-80 wide x 130-160 tall), `barrel-cactus`
(with a flower, 40x36), `dead-tree` (bleached, 90x110), `skull` (cow skull, 34x24), `boulders` (80x50),
`sign-old` (weathered blank wooden sign, 44x60), `yucca` (60x70).
movers: `vulture-0..3` (soaring/flapping, 40x22), `tumbleweed-0..3` (4 frames of it rolling, 30x30),
`lizard-0..1` (24x10).

## 5. `snow` - winter
far: `pine-snow-far-1..3` (snow-laden firs, 30-44 wide x 60-90 tall), `cabin-far` (log cabin with lit window and
snowy roof, 64x46), `igloo` (50x30), `ice-crag` (70x60).
near: `pine-snow-near-1..3` (big snowy firs, 90-110 wide x 140-180 tall), `snowman` (48x66), `sled` (50x22),
`ice-rocks` (80x44), `signpost-snow` (36x60), `frozen-bush` (60x36), `reindeer` (56x60).
movers: `smoke-0..2` (chimney smoke puff rising, 3 frames, 18x24), `snow-bird-0..3` (white bird flapping,
20x16), `penguin-0..1` (waddling, 20x26).

## 6. `mountain` - high alps
far: `peak-pine-1..2` (wind-bent pines, 30x60), `chalet` (alpine chalet, 70x50), `crag-1`, `crag-2` (jagged rock
spires, 60-80 wide x 90-120 tall), `summit-cross` (20x40), `pylon` (cable-car pylon, 30x90).
near: `mountain-pine-1..3` (dark firs, 80-100 x 140-180), `boulder-1`, `boulder-2` (90x60), `goat` (mountain
goat on a rock, 50x56), `cairn` (stacked stones, 30x44), `alpine-flowers` (70x26), `fallen-log` (90x30).
movers: `eagle-0..3` (soaring/flapping, 44x24), `gondola` (cable car cabin, 30x34), `marmot-0..1` (26x22).

## 7. `city` - downtown (the game draws its own skyline; add street furniture and sky traffic)
far: `water-tower` (rooftop tank, 36x56), `crane` (tower crane, 120x150), `billboard` (blank, lit, on legs,
90x60), `antenna-mast` (20x90), `smokestacks` (60x100).
near: `streetlamp` (24x90), `traffic-light` (22x70), `bus-stop` (70x60), `hydrant` (18x24), `dumpster` (56x38),
`tree-city` (street tree in a planter, 60x90), `fence-chainlink` (64x50, tileable horizontally), `phone-box`
(30x64), `newsstand` (70x60).
movers: `blimp` (120x50, plain, no text), `helicopter-0..1` (2 rotor frames, 70x30), `pigeon-0..3` (flapping,
18x14), `plane` (small airliner, 60x20).

## 8. `mars` - a research outpost
far: `habitat-dome` (pressurised dome with airlock, 90x50), `lander` (60x60), `antenna-dish` (40x56),
`rock-spire-1`, `rock-spire-2` (red rock, 40-60 x 70-100), `solar-field` (row of solar panels, 80x30).
near: `rover` (six-wheeled science rover, 90x60), `boulder-mars-1..3` (60-90 x 40-60), `crater-rim` (120x30),
`supply-crates` (60x44), `flag-pole` (plain flag, no emblem, 30x70), `drill-rig` (60x100).
movers: `dust-devil-0..3` (4 frames, 40x90, semi-opaque look done with dithering), `drone-0..1` (small
helicopter drone, 30x16), `satellite` (24x12).

## 9. `moon` - the lunar surface
far: `lander-moon` (classic lunar module, 70x60), `flag-moon` (plain flag, 26x50), `crater-far` (90x24),
`moon-rocks-far` (60x30), `antenna-moon` (30x60).
near: `buggy` (lunar rover buggy, 80x50), `moon-boulder-1..3` (60-100 x 40-70), `footprints` (60x14),
`instrument` (science experiment on a tripod, 36x44), `crater-near` (130x34).
movers: `astronaut-0..3` (4 frames of a slow bouncing moon-walk, 34x48), `satellite-moon` (24x12),
`shooting-star` (30x8).

## 10. `station` - a space station in low orbit (the game draws its own towers; add hardware)
far: `solar-array-1`, `solar-array-2` (big gold/blue panel wings on a truss, 120x60), `radar-dish` (50x50),
`antenna-cluster` (40x80), `docking-arm` (90x50), `module-pod` (cylindrical module with ports, 90x44).
near: `shuttle-docked` (small shuttle nose-up on a pad, 70x120), `fuel-tanks` (60x70), `crane-arm` (robot arm,
100x90), `cargo-pods` (70x44), `beacon-0..1` (warning light mast, 2 frames on/off, 16x60), `hatch` (44x50).
movers: `shuttle-fly` (small shuttle in flight, 50x22), `astronaut-eva-0..1` (tethered astronaut drifting,
30x36), `cargo-drone-0..1` (36x20), `comet` (40x12).

When all ten are done, write `art/_kits/DONE.md` listing each biome and its sprite count.
