# FIRE FOR EFFECT title logo (REDO as painted pixel art)

Use $imagegen to generate the art, then cut, scale and palette-reduce with ImageMagick/Python. Do not draw the art with code.

The game's main menu shows its title as styled text today: the words FIRE and EFFECT in big slanted block capitals with a
fiery orange-to-yellow gradient, cream inner outline and dark navy outer outline, and between them a small tilted olive-drab
stencilled tag reading FOR. Remake it as ONE painted pixel-art wordmark with the same idea but far more character:
- reads exactly: FIRE FOR EFFECT (one line; FIRE and EFFECT large, FOR small on a tilted olive military stencil plate or
  ammo-crate tag between them);
- chunky, heavy, slightly italic (leaning right) block capitals like a 1980s-90s arcade/war-game title: hot gradient inside
  the letters (deep red at the bottom through orange to pale yellow at the top), a bright cream bevel highlight on the upper
  left edges, a thick dark navy outline (#141226) and a hard black drop shadow down-right;
- battle wear: a few chips, scorch marks and bullet nicks in the letters; rivets on the FOR plate;
- flavour, kept small so the words stay perfectly readable: a little artillery shell streaking over the top with a short smoke
  trail, and a small burst/explosion star behind the final T or the E of EFFECT;
- pixel-art, crisp hard edges, NO anti-aliasing, no soft glow, no gradients smoother than visible pixel bands, no extra words,
  no real-world logos. Spelling must be exactly FIRE FOR EFFECT.

Deliver in `art/ui/kit/`:
- `logo.png`: exactly 640 x 150, transparent background, binary alpha, at most 48 colours, the wordmark filling the width with
  about 8 px of clear margin. It is shown at about 320-520 px wide on a dark navy panel (#141226 at 94% over a bright scene),
  so it must read on dark navy; check it there.
- `logo-preview.png`: the logo at 1x and 2x on dark navy and on a mid blue.
- `logo-verification.json` (size, colour count, alpha binary, the text you read back from the image), written LAST: it is the
  signal that the job is done.
