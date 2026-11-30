# Distant range kits — complete

All ten biomes are complete in the requested order. Each `verification-ranges.json` was published only after that biome's manifest, catalogue, native preview, notes and checks were finished. A final read-only rerun of all ten verification scripts passed, all published sprite hashes are unchanged, and the publication timestamps are strictly ordered.

**120 active PNG sprites: 24 range strips, 36 landmark sprites/frames and 60 mover sprites/frames.** The first eight biomes have three ranges each. City and station intentionally provide sky traffic only, with no strips or game-owned skyline/towers.

All new artwork used the **built-in imagegen tool**, followed by scripted cropping, scale cleanup, palette treatment, animation and seamless wrapping. Original sources and prompts are retained under each kit's `sources-ranges/` and `generation-prompts-ranges.json`. Existing imagegen-derived artwork was reused where documented; the approved grass bird/butterfly and beach gull/crab PNGs were preserved byte-for-byte.

## Delivery index

| Order | Biome | Range strips | Active sprites | Review | Verification |
| ---: | --- | ---: | ---: | --- | --- |
| 1 | [grass](../grass/kit/manifest.json) | 3 | 17 | [Preview](../grass/kit/preview.png) · [Catalogue](../grass/kit/catalogue.png) | [PASS](../grass/kit/verification-ranges.json) |
| 2 | [beach](../beach/kit/manifest.json) | 3 | 14 | [Preview](../beach/kit/preview.png) · [Catalogue](../beach/kit/catalogue.png) | [PASS](../beach/kit/verification-ranges.json) |
| 3 | [jungle](../jungle/kit/manifest.json) | 3 | 12 | [Preview](../jungle/kit/preview.png) · [Catalogue](../jungle/kit/catalogue.png) | [PASS](../jungle/kit/verification-ranges.json) |
| 4 | [desert](../desert/kit/manifest.json) | 3 | 17 | [Preview](../desert/kit/preview.png) · [Catalogue](../desert/kit/catalogue.png) | [PASS](../desert/kit/verification-ranges.json) |
| 5 | [snow](../snow/kit/manifest.json) | 3 | 12 | [Preview](../snow/kit/preview.png) · [Catalogue](../snow/kit/catalogue.png) | [PASS](../snow/kit/verification-ranges.json) |
| 6 | [mountain](../mountain/kit/manifest.json) | 3 | 10 | [Preview](../mountain/kit/preview.png) · [Catalogue](../mountain/kit/catalogue.png) | [PASS](../mountain/kit/verification-ranges.json) |
| 7 | [mars](../mars/kit/manifest.json) | 3 | 12 | [Preview](../mars/kit/preview.png) · [Catalogue](../mars/kit/catalogue.png) | [PASS](../mars/kit/verification-ranges.json) |
| 8 | [moon](../moon/kit/manifest.json) | 3 | 12 | [Preview](../moon/kit/preview.png) · [Catalogue](../moon/kit/catalogue.png) | [PASS](../moon/kit/verification-ranges.json) |
| 9 | [city](../city/kit/manifest.json) | 0 | 8 | [Preview](../city/kit/preview.png) · [Catalogue](../city/kit/catalogue.png) | [PASS](../city/kit/verification-ranges.json) |
| 10 | [station](../station/kit/manifest.json) | 0 | 6 | [Preview](../station/kit/preview.png) · [Catalogue](../station/kit/catalogue.png) | [PASS](../station/kit/verification-ranges.json) |

## Verified

- Exact range sizes: `far.png` and `mid.png` 768 × 150; `near.png` 768 × 120.
- Every active sprite exists and matches its manifest dimensions; RGBA alpha is only 0 or 255.
- Every range is fully opaque below its irregular skyline.
- Left/right edge columns **and their immediate neighbours** match exactly; measured seam jump is zero.
- The bottom ten rows of every range are one flat opaque colour, recorded in its verification report and `range-layout.json` for downward extension.
- Landmark heights are at most 40 px; animation families use consistent registered canvases and have actual changing frames.
- Landscape previews are 1000 × 340 at native **1×**, with range tops at y=40, 110 and 180. City/station previews are 1000 × 300 sky-traffic layouts. Catalogues are also native 1×.
- Preview and catalogue pixels exactly match independent reconstructions.
- Moon terrain is neutral greyscale with sharp contrast and no atmospheric haze tint.

## Integration notes

Use each **current `manifest.json`** as the authoritative active asset list. Unlisted close-up prop PNGs from the cancelled batch are retained for reversibility, but are not part of these new backdrops. Earlier manifests/catalogues, where present, are under `legacy-props/`. Do not load every PNG in a kit directory indiscriminately.

Biome-specific choices, reuse, animation behaviour and rebuild commands are recorded in each `NOTES.md`. In particular, the beach sailboat is placed on the sea, the jungle waterfall descends into its ridge, the mountain gondola uses a hanging anchor, and walking/rolling movers are previewed on the land rather than floating in the sky. No cheese, fridge or back-yard artwork was changed.

## Publication order (UTC)

1. `grass` — `2026-11-30T01:36:57.313626+00:00`
2. `beach` — `2026-11-30T01:44:13.933703+00:00`
3. `jungle` — `2026-11-30T01:47:21.699781+00:00`
4. `desert` — `2026-11-30T01:52:31.158962+00:00`
5. `snow` — `2026-11-30T01:58:51.745890+00:00`
6. `mountain` — `2026-11-30T02:02:28.432513+00:00`
7. `mars` — `2026-11-30T02:06:51.266292+00:00`
8. `moon` — `2026-11-30T02:10:56.176177+00:00`
9. `city` — `2026-11-30T02:14:54.935907+00:00`
10. `station` — `2026-11-30T02:18:10.917716+00:00`

The previous ten-biome close-up prop batch was stopped when the direction changed. This completion report refers only to `BRIEF-distant-ranges.md`.
