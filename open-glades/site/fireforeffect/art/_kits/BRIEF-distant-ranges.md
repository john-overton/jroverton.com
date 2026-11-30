# Change of direction: distant ranges, not close-up props ($imagegen)

STOP the ten-biome prop batch (`BRIEF-all-biomes.md`). The owner's verdict on the first two (see
`art/_kits/feedback-grass-too-close.png` and `feedback-beach-too-close.png`): full-size detailed trees, a
lighthouse and a scarecrow standing on flat silhouette hills look out of place. The battlefield is the
foreground; everything behind it must read as FAR AWAY LAND - distant mountains, hills and shores - painted
as one coherent landscape, not props on a hill. (The cheese, fridge and back-yard biomes are different: there
the tanks are miniature, so big objects are right. Do not touch those.)

So for each biome below, paint the background itself as three parallax RANGES, plus a few tiny distant
landmarks and the sky traffic. Use $imagegen, then make the strips tile by script.

## The three strips (per biome, in `art/<biome>/kit/`)
Each is a horizontal strip of landscape: an irregular skyline along the top (transparent above it), fully
opaque below the skyline, and SEAMLESSLY TILEABLE HORIZONTALLY (the game repeats it to any width - verify the
left and right edges match, and avoid any single eye-catching feature that would betray the repeat).
The bottom 10 rows of each strip must be one flat colour (the game extends that colour downward).
- `far.png` - 768 x 150. The most distant range: pale, low contrast, bluish/hazy with atmospheric perspective,
  soft detail only (snow lines, ridges, mist bands).
- `mid.png` - 768 x 150. Middle distance: more colour and contrast, real texture and detail at DISTANT SCALE -
  forests are canopy texture, buildings are 6-14 px, trees 6-16 px.
- `near.png` - 768 x 120. The last ridge just behind the battlefield: strongest colour, crispest detail, but
  still distant: trees 14-34 px tall, no object taller than 40 px.
Style: the same rich, detailed 16-bit pixel art as your earlier kits (see `art/yard/kit/catalogue.png`), but as
landscape painting: dithered bands, layered ridges, tiny highlights. True pixel art at game scale (1 art pixel =
1 PNG pixel), crisp, binary alpha, daytime colours with light from the upper left (the game tints for dusk,
night and storms itself). The three strips of a biome must look like one place when stacked: far behind mid
behind near, each overlapping the one behind by about half its height.

## Tiny landmarks and movers (per biome)
`landmark-*` sprites sit on the mid or near strip at distant scale (no taller than 40 px), trimmed, transparent,
bottom edge = ground. Animated ones are `name-0.png`, `name-1.png`... on one canvas size.
Movers cross the sky; creatures face RIGHT; frames registered.

1. `grass` - far: blue mountains. mid: patchwork farmland hills, hedgerows, tiny barns and copses. near: a wooded
   ridge of oaks with a rail fence and meadow. Landmarks: `landmark-windmill-0..3` (sails turning, 22x34),
   `landmark-farm` (barn + silo, 34x22), `landmark-church` (steeple, 16x34). Movers: ALREADY DONE (bird,
   butterfly in art/grass/kit) - do not redo.
2. `beach` - far: hazy headlands and islands on the horizon. mid: a band of turquoise sea with wave lines,
   sandbars and islets with tiny palms (the strip's skyline is the sea horizon with islands breaking it).
   near: a dune ridge with beach grass and small windswept palms. Landmarks: `landmark-lighthouse-0..1` (lamp
   on/off, 14x38), `landmark-sailboat-0..1` (rocking, 20x22), `landmark-huts` (thatched huts on stilts, 36x20).
   Movers: ALREADY DONE (gull, crab).
3. `jungle` - far: misty table mountains and a volcano with a wisp of smoke. mid: rolling rainforest canopy with
   mist in the valleys, a waterfall ribbon, a ruined temple top poking out. near: a dense treeline of palms,
   emergent trees and hanging vines. Landmarks: `landmark-temple` (36x30), `landmark-waterfall-0..2` (12x40).
   Movers: `parrot-0..3` (scarlet macaw flying, 28x20), `firefly` (7x7 glowing dot).
4. `desert` - far: pale buttes and mesas. mid: red rock canyon walls, arches and dunes. near: a scrub ridge with
   small saguaros, yucca and boulders. Landmarks: `landmark-windpump-0..3` (wheel turning, 16x36),
   `landmark-wagon` (24x16), `landmark-ranch` (30x18). Movers: `vulture-0..3` (36x20),
   `tumbleweed-0..3` (rolling, 18x18).
5. `snow` - far: icy peaks under snow. mid: snow-laden pine forest hills. near: a ridge of snowdrifts and firs.
   Landmarks: `landmark-cabin-0..2` (log cabin, lit window, chimney smoke in 3 frames, 28x26), `landmark-igloo`
   (20x12), `landmark-church-snow` (16x32). Movers: `snow-bird-0..3` (18x14).
6. `mountain` - far: jagged snow-capped alps. mid: rocky slopes with dark pine forest and scree, a glacier
   tongue. near: a crag ridge with firs. Landmarks: `landmark-chalet` (30x22), `landmark-summit-cross` (10x22),
   `landmark-gondola` (cable car cabin, 14x16). Movers: `eagle-0..3` (40x22).
7. `mars` - far: a pale shield volcano and crater rims under dusty air. mid: red canyon mesas and dune fields.
   near: a ridge of boulders and wind-carved rock. Landmarks: `landmark-outpost-0..1` (habitat dome with a
   blinking light, 34x20), `landmark-rover` (18x12), `landmark-dish` (14x20). Movers: `dust-devil-0..3`
   (dithered, 24x56), `satellite` (20x10).
8. `moon` - NO haze (no air): hard, sharp, high-contrast greys against black. far: crater-rim mountains on
   the horizon. mid: rolling regolith with craters and long shadows. near: a boulder-field ridge. Landmarks:
   `landmark-lander` (22x20), `landmark-flag` (8x16), `landmark-buggy` (18x10). Movers: `astronaut-0..3`
   (slow bouncing walk, 16x24), `satellite-moon` (20x10), `shooting-star` (30x8).
Then sky traffic only (no strips - the game draws these two itself) for:
9. `city` - movers: `blimp` (90x38, plain), `helicopter-0..1` (54x24), `pigeon-0..3` (16x12), `plane` (50x16).
10. `station` - movers: `shuttle-fly` (44x20), `astronaut-eva-0..1` (24x30), `cargo-drone-0..1` (30x16),
    `comet` (40x12).

## Per biome also deliver
`manifest.json`, `catalogue.png`, and `preview.png`: the three strips stacked as the game will show them (far,
then mid 70 px lower, then near 70 px lower again, each tiled across 1000 px, on that biome's sky colour, with
the landmarks placed), 1x and not scaled, so the tiling and the sense of distance can be judged. Run a
verification script: sizes exact for strips, seam check (left column vs right column neighbour continuity),
bottom 10 rows one colour, binary alpha, frame sets consistent; write `verification-ranges.json`.
Do the biomes in order 1-10, finishing each (verification-ranges.json written) before the next: another agent
picks each up as it appears. Do not ask questions; decide and note it in NOTES.md. When all are done write
`art/_kits/DONE-ranges.md`.
