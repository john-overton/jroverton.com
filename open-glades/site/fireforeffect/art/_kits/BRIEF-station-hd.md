# Station backdrop, HD pass ($imagegen)

Use $imagegen, then make the strips tile by script. Work only inside `art/station/kit/`. Do not ask questions.
Same deliverable format and style rules as `art/_kits/BRIEF-distant-ranges.md` and `art/_kits/BRIEF-ground.md`
(read both): three tileable range strips plus a ground strip, tiny landmarks, at game scale, crisp pixel art,
binary alpha, transparent above each strip's skyline, bottom rows one flat colour.

## The place
`art/_kits/station-current.png` shows the biome now (the low grey blocks are code-drawn and are being
replaced; the Earth and stars behind stay - the game draws those, so leave the sky transparent).
The battlefield is the hull of a huge space station in low Earth orbit. Behind it we look ACROSS THE REST OF
THE STATION, stretching away, with the Earth and black space beyond. Hard vacuum light: no haze at all, crisp
high contrast, a strong sun from the upper left, deep black shadows, small coloured lights.
- `far.png` (768 x 150): the far end of the station, small with distance - long trusses, solar array wings in
  gold and deep blue, radiator panels, a ring or drum section, spindly antenna masts. Lots of gaps (transparent)
  between trusses so the Earth shows through. Tiny scale: modules 10-20 px.
- `mid.png` (768 x 150): mid-distance superstructure - pressurised modules with rows of lit portholes, docking
  ports, fuel spheres, a control tower with a windowed bridge, pipe runs, radar housings. Grey-white hull with
  blue-grey shadow, orange and teal accent panels.
- `near.png` (768 x 120): the next hull section over, just behind the fight - chunky plating, hatches, handrails,
  vents, cable trays, hazard stripes, crane rails. Strongest contrast, still no object over 40 px.
- `ground.png` (768 x 120): hull deck continuing toward the viewer - plating seams, rivets, grilles, painted
  lane markings, scuffs; quiet and darkening toward the bottom (see BRIEF-ground.md for the exact rules about
  its top rows matching near.png's bottom colour).
Landmarks (trimmed, transparent, bottom edge = hull):
- `landmark-beacon-0..1` (warning mast, red light on/off, 8x30)
- `landmark-radar-0..3` (dish rotating through 4 frames, 22x24)
- `landmark-shuttle` (small shuttle parked nose-up on a pad, 22x40)
- `landmark-tower` (control tower with lit windows, 20x38)
Keep the existing movers in this folder (`shuttle-fly`, `astronaut-eva-*`, `cargo-drone-*`, `comet`) untouched.

Also update this folder's `manifest.json` and `catalogue.png`, write `preview.png` (the strips stacked as the
game shows them - far, mid 70 px lower, near 70 px lower, ground under near - tiled across 1000 px on black with
a blue-white Earth arc behind, landmarks placed), verify (sizes, seams, flat bottom rows, binary alpha, ground's
top rows = near's bottom colour) and write `verification-hd.json` when everything is finished.
Quality bar: this is the "HD pass" - make it the best-looking backdrop in the game.
