# Fire for Effect: backdrop panoramas (replaces the tiled range strips)

Use $imagegen to generate the art, then cut, scale and palette-reduce with ImageMagick/Python. Do not draw the art with code.

## Why
The old backdrops were short strips tiled sideways, and the seam blending left ugly speckled/dithered patches and a flat dead band
under the nearest range. We are replacing them with two wide, untiled panoramas per biome. The game shows only a screen-wide
window of each, picked at a random place, so NOTHING is tiled or blended any more. Look at
`art/_kits/feedback-pano-grass.png`, `feedback-pano-snow.png`, `feedback-pano-jungle.png` for what must go away (the circled
dotted patches and the dull flat band).

## What to deliver, per biome, in `art/<biome>/pano/`
Two PNGs, true pixel art (one art pixel = one image pixel, crisp, no anti-aliasing, no blur), transparent sky, binary alpha,
at most 96 colours each, daytime lighting (the game tints them for dusk, night and storm itself):

1. `far.png`, exactly 1800 x 320. The distant range: what is far away on the horizon for this biome, hazy and low in contrast,
   small in scale. The sky above the skyline is fully transparent. The skyline's highest point is between 90 and 130 px from
   the top of the image; its lowest dip is no lower than 190 px from the top. EVERYTHING below the skyline is opaque, right to
   the bottom edge and to both side edges: no holes, no transparent pixels, no flat single-colour fill. Paint receding land all
   the way down (foothills, valleys, tree lines, haze).
2. `near.png`, exactly 1800 x 280. The nearer country, in front of the far range but still well behind the battlefield:
   clearly closer (larger shapes, stronger colour and contrast, individual trees/rocks readable but still small: this is still
   a backdrop, things here are far smaller than a tank). Transparent sky. Skyline between 50 and 150 px from the top, with real
   variety along the width (a rise here, a valley there). Opaque from the skyline to the bottom edge, and FULLY DETAILED the
   whole way down, as if the land is coming toward the viewer: slopes, fields or dunes or canopy, paths, streams, rocks,
   getting gradually larger and richer toward the bottom. No flat bands, no single-colour fill, no dithered noise patches.

Rules for both:
- One continuous scene across the whole 1800 px. Generate it as one wide image (or as overlapping pieces joined with real
  painted-over joins), and check the joins at 4x zoom: there must be no visible seam, no speckled/dither blending, no repeated
  section. If a join shows, repaint or regenerate; do not hide it with dithering or noise.
- It does NOT need to tile. Left and right edges can be anything.
- No sky, clouds, sun, moon, stars, birds, people, vehicles, text or borders. No large single landmarks (the game adds its own
  small ones). Keep it a calm backdrop: the fight in front of it must stay readable, so avoid pure black and pure white and
  keep contrast lower than a foreground would have.
- far and near of one biome must share a palette family and light direction (sun from the upper left).

## Biomes (do them in this order; finish and verify one before starting the next)
1. grass: rolling green farmland and wooded hills; far = soft blue-green mountains.
2. snow: snowy pine-covered hills; far = white alpine peaks.
3. jungle: dense rainforest canopy ridges, mist in the valleys; far = misty green mountains.
Then, only after 1-3 pass: mountain (rocky alpine slopes; far = jagged grey peaks with snow), beach (far = sea horizon with small
islands, haze; near = dunes, palms, shoreline and shallows coming closer), desert (far = mesas; near = dunes, rock, scrub),
mars (red rock, craters, dust; no vegetation), moon (grey regolith, craters, sharp shadows; no atmosphere haze).

## Check and hand over
For each biome write `art/<biome>/pano/preview.png` (far and near composited over a plain sky colour, near's bottom on the
bottom edge, far's bottom 40 px above it, cropped to three 900 x 420 windows from different places) and
`art/<biome>/pano/verification.json`: sizes, colour counts, alpha binary, skyline min/max per image, count of transparent pixels
below the skyline (must be 0), and the longest run of identical colour in any row of the lower half (flag anything over 120 px).
Write each biome's verification.json LAST for that biome: it is the signal the game side waits for. Keep sources in
`art/<biome>/pano/sources/`.
