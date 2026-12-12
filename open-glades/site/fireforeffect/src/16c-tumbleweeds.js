  // ---------- tumbleweeds: the Desert's own, blown along the battlefield itself ----------
  // Looks only: they roll and hop over the ground the tanks stand on, the way the wind is going, and touch nothing. Not part of the
  // shared game (their dice are Math.random). Online the host sends where its own are about once a second during a battle (an 'evc',
  // 21-online-play.js), so everyone sees the same ones; in between each device rolls them on by itself.
  const weedArt = [0, 1, 2, 3].map(function (n) { const im = artImg('art/desert/parts/tumbleweed-' + n + '.png'); return im; });
  let weeds = [], weedG = null;
  function weedNew(w, anywhere) {
    const R = Math.random, dir = wind < 0 ? -1 : 1;
    w.x = anywhere ? R() * W : dir > 0 ? -12 : W + 12; w.y = groundAt(clamp(Math.round(w.x), 0, W - 1)) - 8; w.vx = 0; w.vy = 0; w.rot = R() * 4; w.wait = anywhere ? 0 : 2 + R() * 9; w.k = 0.7 + R() * 0.6;
    return w;
  }
  function stepWeeds() {
    if (!ENV || ENV.key !== 'desert') { weeds.length = 0; weedG = null; return; }
    if (weedG !== G) { weedG = G; weeds = []; for (let i = 0; i < 3; i++) weeds.push(weedNew({}, true)); }
    const R = Math.random;
    for (let i = 0; i < weeds.length; i++) {
      const w = weeds[i]; if (w.wait > 0) { w.wait -= DT; continue; }
      const want = wind * 8 * w.k; w.vx += (want - w.vx) * DT * 1.6; w.vy += GRAV * 0.45 * DT;   // light: it takes the wind's speed and falls slowly
      const nx = w.x + w.vx * DT; let ny = w.y + w.vy * DT;
      if (nx < -14 || nx > W + 14) { weedNew(w, false); continue; }                              // off the end: another comes in at the windward side in a while
      const ix = clamp(Math.round(nx), 0, W - 1), gy = groundAt(ix);
      if ((cell(ix, Math.round(ny) + 6) & 7) === WATER) { weedNew(w, false); continue; }         // into the water: gone
      if (gy - 8 < w.y - 9) { w.vx = -w.vx * 0.3; w.vy = -55 - R() * 30; w.y += w.vy * DT; continue; }   // a bank too tall to roll up: it bumps, hops and tries again
      if (ny >= gy - 8) { ny = gy - 8; const sp = Math.abs(w.vx); w.vy = sp > 6 ? -(14 + R() * 46) * Math.min(1, sp / 30) : 0; }   // touches down and bounces on, higher the faster it is going
      w.x = nx; w.y = ny; w.rot += w.vx * DT / 6;
    }
  }
  function drawWeeds() {
    for (let i = 0; i < weeds.length; i++) {
      const w = weeds[i]; if (w.wait > 0) continue; const im = weedArt[((Math.floor(w.rot) % 4) + 4) % 4]; if (!im.naturalWidth) continue;
      cx.drawImage(im, Math.round(w.x) - 9 - camXi, Math.round(w.y) - 9 - camYi);
    }
  }
