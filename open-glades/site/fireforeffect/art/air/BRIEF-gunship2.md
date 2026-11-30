# Gunship sprites: REDO with the right number of engines

Use $imagegen to generate the art, then cut, scale and palette-reduce with ImageMagick/Python. Do not draw the art with code.

The three gunship frames in `art/air/kit/` (`gunship-0.png`, `gunship-1.png`, `gunship-2.png`) show FOUR propellers on the
side facing the viewer. That is wrong. An AC-130 has four engines in total: TWO on each wing. Seen from the side, only the
near wing's TWO engines and TWO propeller discs are visible (the far wing's pair is hidden behind the fuselage, or at most
hinted as slivers behind it). Redo all three frames so each shows exactly TWO propeller discs on the visible side.

Everything else stays as the first brief asked (`art/air/BRIEF-planes.md`, item 3): AC-130 style four-engine turboprop
gunship, dark gunmetal grey, high straight wing, tall tail fin, each frame exactly 96 x 40, facing RIGHT, transparent
background, binary alpha, at most 32 colours, dark navy outline #141226, crisp pixel art, no anti-aliasing, no glow, no text
or insignia. Propellers drawn as blurred discs. Same aircraft, scale and palette in all three frames:
- `gunship-0.png` level side view
- `gunship-1.png` in a left pylon turn: banked about 25 degrees so the belly tilts away and the gun side faces down toward
  the viewer, gun barrels visible under the wing root; in this view the banked wing may show its top, still TWO engines on it
- `gunship-2.png` the same bank with muzzle flashes at the guns

Overwrite those three files in `art/air/kit/`. Also write `gunship2-preview.png` (the three frames at 4x on sky blue and on
dark navy) and LAST of all `gunship2-verification.json` (sizes, colour counts, alpha binary, propeller discs visible per
frame): it is the signal that the job is done.
