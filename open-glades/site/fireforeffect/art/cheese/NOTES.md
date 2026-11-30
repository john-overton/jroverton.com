> Granny has since been replaced: `granny-0.png` to `granny-3.png` are now cut from John's own sprite sheet (206 x 233, mouth near 82,50). What follows about the granny frames, `remake_granny.py`, `granny-review.png` and the granny in `preview.png` describes the earlier Codex version, which is gone.

# Cheese room backdrop sprites

## Granny — round two (current)

granny mouth: 100,69

The mouth coordinate is a stable game anchor in the 240 × 220 canvas, measured from the top-left (zero-based). It lies inside the mouth in every frame. At peak the head lifts one pixel and the mouth opens wider downward, so this same anchor remains suitable for the floating Zs.

Replaced only `granny-0.png` through `granny-3.png`; all eight clock and six mouse PNGs are byte-for-byte unchanged. `approved-sha256.txt` records their pre-revision hashes and `verify.py` checks them on every run.

### Artwork and iteration

`reference-recliner.png` was inspected for its three-quarter camera angle, broad reclining back, near arm front face, far arm interior and projecting footrest. The person in the photo was not copied. The new artwork is drawn directly at native pixel resolution in `remake_granny.py`, using integer polygons, lines, ellipses and deliberately placed highlight clusters. No antialiasing, blur, gradients, floor or ground shadow. The dark area underneath the footrest is the upholstered chair body.

The burgundy chair has a broad pillowy back, two inset cushion seams, lace doily, separate rolled arms, a deep seat, piping, sparse fixed fabric stitches and a thick padded footrest. Granny has a larger face, two round spectacle lenses, closed eyes, grey curls and bun, an open snoring mouth, lavender cardigan, folded hands, flowered dress hem, plaid blanket, pink slippers and red knitting in her lap.

The initial new contact sheet was inspected, then the artwork was revised: the belly silhouette was rounded and broadened, a belly highlight and fold added, and the back cushions received additional upper-left highlight clusters. The final rest/peak poses were reviewed on both sage wallpaper `#7a9f8e` and wood `#6b4a32`; `granny-review.png` preserves that 2× comparison. `preview.png` is the requested all-frame sheet, exactly 3× nearest-neighbour (3360 × 2262), with granny, clock and mouse rows in ascending frame order.

Image generation was not used: its default generated-file location is outside this directory, while the task restricts work to `art/cheese/`. This is original scripted pixel artwork, not a pixelised photo.

### Animation

- Frame 0: rest; torso and head offsets 0.
- Frame 1: inhaling; whole chest/tummy, sleeves and folded hands lifted 2 px.
- Frame 2: peak; chest/tummy and hands lifted 4 px, head lifted 1 px, mouth widest.
- Frame 3: exhaling; torso and hands lifted 2 px, head at rest. Intentionally identical to frame 1 for the symmetric loop.

The chair, doily, plaid blanket, legs, slippers, needles and wool are fixed layers. Only the torso/hand layer and head change; moving silhouette edges reveal the fixed art behind them.

### Palette

Granny uses 26 opaque colours, plus transparent pixels. Shared source palette remains capped at 32 colours:

- Burgundy: `#51343f #713e50 #954c62 #b7697b #d58b96`
- Outline: `#302735`
- Skin: `#f2d9b0 #d9b490 #b98170 #915d5c`
- Hair/lace: `#555363 #797987 #a5a5ad #ccc9c3 #f3e9cf` (the sprite uses the needed subset)
- Lavender: `#625575 #88729b #b49ac0 #d4bfd5`
- Plaid: `#344a49 #53736b #83988a #c49a48`
- Wool/slippers: `#bc5261 #e993a0 #f8bdc0`

The exact used palettes are in `verification.json`. Approved clock and mouse palettes remain 12 and 10 opaque colours respectively.

### Verification results

**PASS** for all 18 delivered frames: exact dimensions, RGBA mode, alpha only 0/255, palette at most 32 colours, intended bottom-edge contact, mouse left-edge crop, invariant non-animated areas, exact reconstructed 3× preview, and SHA-256 identity of the approved clock/mouse PNGs.

Difference bounds compare every frame with frame 0 and take the union. Coordinates are `(left, top, right exclusive, bottom exclusive)`:

| Sprite | Frames | Canvas | Changed-pixel bounds |
| --- | --- | --- | --- |
| Granny | 4 | 240 × 220 | (49, 26, 135, 145) |
| Clock, unchanged | 8 | 100 × 340 | (23, 177, 78, 270) |
| Mouse, unchanged | 6 | 110 × 110 | (0, 7, 94, 75) |

The checker uses authored head/torso silhouettes swept across allowed animation offsets (with a one-pixel contour allowance), not a mask inferred from the measured differences. All RGBA channels are compared outside those masks. Clock checks the pendulum silhouettes; mouse checks its head-detail regions.

### Limitations and interpretation

Most of the dress is covered by the cardigan and blanket, leaving the floral hem visible. The chair is stylised to fit the small canvas; its silhouette spans approximately 226 pixels in width. Clock and mouse continue to use fewer than the original suggested approximately 24–32 colours. No known format or animation-invariance failures remain.

### Reproduction

Use Python 3.13 with Pillow 13.0.0. From the project root:

```sh
uv --cache-dir art/cheese/.cache pip install --python 3.13 --target art/cheese/.deps 'pillow==13.0.0'
"$(uv python find 3.13)" art/cheese/remake_granny.py
"$(uv python find 3.13)" art/cheese/verify.py
```

`remake_granny.py` reads approved clock/mouse frames to assemble the preview but never writes them. `make_sprites.py` retains the original drawing helpers and source for the approved sprites; its command-line entry point now delegates to the granny-only rebuild so it cannot accidentally restore the rejected granny or rewrite approved PNGs. Production dependency/cache directories were removed after verification.
