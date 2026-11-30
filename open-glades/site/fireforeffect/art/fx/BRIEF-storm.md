# Thunderstorm cloud sprites (the THUNDER CLOUD weapon)

Use $imagegen to generate the art, then cut, scale and palette-reduce with ImageMagick/Python. Do not draw the art with code.

A weapon seeds a thunderstorm over half the battlefield of a 2D pixel-art artillery game (tanks are 30 px long). The game
builds the storm by layering these pieces side by side and letting them grow in, so they must overlap well: towers behind,
flat dark bases in front along the bottom, ragged scud drifting underneath. Think of a real cumulonimbus seen from the side:
towering, cauliflower-billowed, heavy, with a dark flat rain base and (on the big ones) a spreading anvil top.

Style: crisp pixel art, NO anti-aliasing, NO outline, binary alpha, edges broken with a little dithering/ragged pixels so
pieces merge when overlapped. Storm palette only: near-black slate #1c2029, #262b36, #323745, #454b5a, #5a6172, lighter
billow tops #7c8496 and a few #a4acbc highlights on the upper left (lit from the upper left). The UNDERSIDE of every piece
is the darkest part and is flat-ish. At most 16 colours each. Transparent background.

Deliver in `art/fx/kit/`:
1. Towers, each exactly 144 x 104, the cloud's flat base resting on the BOTTOM edge of the image and centred:
   - `cb-tower-0.png` a tall cumulonimbus with a wide flat ANVIL top spreading to both sides
   - `cb-tower-1.png` a bulging cauliflower tower, no anvil, rounded turrets, a bit lopsided
   - `cb-tower-2.png` a lower, broader congestus mass with two humps
2. Bases, each exactly 192 x 44, to be tiled side by side with overlap: a long, heavy, dark shelf of cloud, billowed along
   the top, flat and darkest along the bottom, both ends fading out raggedly (not cut off square):
   - `cb-base-0.png`, `cb-base-1.png` (different billow shapes)
3. Scud wisps, each exactly 56 x 20: small torn fragments of dark low cloud:
   - `cb-wisp-0.png`, `cb-wisp-1.png`, `cb-wisp-2.png`

Also `storm-preview.png`: a mock-up at 3x on dusk-purple and on night-navy showing three towers side by side overlapping with
two bases laid across their bottoms and a few wisps below, plus each piece on its own. LAST of all write
`storm-verification.json` (sizes, colour counts, alpha binary): it is the signal that the job is done.
