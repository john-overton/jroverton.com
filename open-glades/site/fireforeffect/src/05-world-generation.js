  // ---------- world generation ----------
  function noise1(r, n) { const a = []; for (let i = 0; i < n + 2; i++) a.push(r()); return function (x) { const i = Math.floor(x), f = x - i, s = f * f * (3 - 2 * f); return a[i % n] * (1 - s) + a[(i + 1) % n] * s; }; }
  function hash2(a, b) { const n = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return n - Math.floor(n); }
  function panelShade(x, y, d) {                                          // hull plating: staggered panels, seams, vents, greebles and the odd lit port
    if (d === 0) return 5; if (d === 1) return 4;
    const by = y >> 4, ox = (hash2(by, 7) * 28) | 0, bx = ((x + ox) / 28) | 0, lx = (x + ox) % 28, ly = y & 15, h = hash2(bx, by);
    if (lx === 0 || ly === 0) return 4;
    if (lx === 1 || ly === 1) return 5 - 5 * (h > 0.5);
    if (hash2(bx + 50, by) > 0.84 && ly === 8 && lx > 4 && lx < 24 && lx % 4 < 2) return 6;
    if (h > 0.66) return lx % 7 === 0 || ly % 5 === 0 ? 3 : 1 + (((lx / 7) | 0) + ((ly / 5) | 0)) % 2;
    if (h < 0.2) return ly > 3 && ly < 13 && lx > 3 && lx < 25 ? (ly & 1 ? 3 : 1) : 1;
    return (h * 5 | 0) % 3;
  }
  // swiss cheese: blocks and wedges stacked any old how into a mound, on a china plate, on a wooden table
  function cheesePile(r, surf, n6) {
    const TY = H - FLOOR - 2, PY = TY - 7;                                // table top; the flat of the plate
    for (let x = 0; x < W; x++) {
      const e = Math.abs(x - W / 2) / (W / 2), top = PY - Math.round(Math.pow(e, 6) * 12);   // the rim lifts toward both ends
      for (let y = top; y < H; y++) G[y * W + x] = ROCK | (y >= TY ? (y === TY ? 4 : (y * 5 + (x >> 2) + ((x >> 5) & 1) * 2) % 7 === 0 ? 3 : 2) : y - top < 2 ? 5 : y === TY - 1 ? 1 : 0) << 3;
      surf[x] = top;
    }
    // one block: w by h, turned by a, dropped at cx until it touches. wd: 0 a slab, 1 or -1 a wedge thinning to that side. ceil(x): how high the pile may reach there
    const put = function (cx, w, h, a, sh, wd, ceil) {
      const ca = Math.cos(a), sa = Math.sin(a), hw = w / 2, hh = h / 2, ex = Math.abs(ca) * hw + Math.abs(sa) * hh, ey = Math.abs(sa) * hw + Math.abs(ca) * hh;
      const x0 = Math.max(0, Math.ceil(cx - ex)), x1 = Math.min(W - 1, Math.floor(cx + ex));
      let cy = H;
      for (let x = x0; x <= x1; x++) {                                    // lowest point of the block over each column, to find where it comes to rest
        const dx = x - cx; let lo = -ey - 1;
        for (let dy = Math.ceil(ey); dy >= -ey; dy--) { if (Math.abs(dx * ca + dy * sa) <= hw && Math.abs(dy * ca - dx * sa) <= hh) { lo = dy; break; } }
        if (lo > -ey - 1) cy = Math.min(cy, surf[x] - lo);
      }
      cy = Math.round(cy + 3);                                            // bedded in a little, so it is not balanced on a point
      if (cy - ey < ceil) return false;
      for (let x = x0; x <= x1; x++) for (let dy = Math.ceil(ey), under = false; dy >= -ey; dy--) {
        const dx = x - cx, u = dx * ca + dy * sa, v = dy * ca - dx * sa, y = cy + dy;
        if (!under && Math.abs(u) <= hw && Math.abs(v) <= hh) { under = true; for (let yy = y + 1; yy < H && G[yy * W + x] === 0; yy++) G[yy * W + x] = DIRT | 5 << 3; }   // what it leans on, in its shadow
        if (Math.abs(u) > hw || Math.abs(v) > hh || y < 0 || y >= H) continue;
        const cut = wd ? -hh + (wd * u + hw) / w * h * 0.82 : -hh, dt = v - cut;   // a wedge's top slopes down to its thin end
        if (dt < 0 || (G[y * W + x] & 7) === ROCK) continue;
        const edge = Math.min(hw - Math.abs(u), hh - v);
        G[y * W + x] = DIRT | (dt < 1.6 ? GRASS : edge < 1.2 ? 5 : sh + (n6(x * 0.7 + y * 0.9) > 0.66 ? 1 : 0) + (dt < 4 ? 0 : hh - v < 3 ? 1 : 0)) << 3;
        if (y < surf[x]) surf[x] = y;
      }
      return true;
    };
    let x = Math.round(12 + r() * 12);
    while (x < W - 34) {                                                  // the bottom course, end to end and nearly level
      const w = Math.round(Math.min(34 + r() * 44, W - 14 - x)), e = Math.abs(x + w / 2 - W / 2) / (W / 2), wd = r() < 0.25 ? (x < W / 2 ? -1 : 1) : 0;
      put(x + w / 2, w, (34 + r() * 30) * (1 - e * e * 0.5), 0, (r() * 3) | 0, e > 0.6 ? wd : 0, 0);
      x += w + 1 + (r() < 0.3 ? 1 : 0);                                   // side by side: any overlap and each would climb onto the last
    }
    for (let k = 0, n = (W / 7) | 0; k < n; k++) {                       // then whatever was thrown on top, thickest in the middle
      const cx = W / 2 + (r() + r() - 1) * (W / 2 - 40), e = Math.abs(cx - W / 2) / (W / 2), wd = r() < 0.3 ? (r() < 0.5 ? 1 : -1) : 0;
      put(cx, 22 + r() * 46, 14 + r() * 30, (r() - 0.5) * (wd ? 0.3 : 0.6), (r() * 3) | 0, wd, 100 + e * 150 + (r() - 0.5) * 30);                       // a rough cone: nothing sheer for long
    }
  }
  function generate(seed) {
    const r = rngOf(seed), B = ENV.b;
    cityStreet = null; cityBld = null;                                    // last round's street plan must not hold this round's ground up
    SOFT = B.soft || 0; FIRM = !!B.firm; JELLO = !!B.jello;
    W = Math.round(clamp(VW, 780, 1260) * FIELD_K); G = new Uint8Array(W * H);   // half as wide again as the screen: the tanks are big now, and the view can be moved
    const n1 = noise1(r, 64), n2 = noise1(r, 64), n3 = noise1(r, 64), n4 = noise1(r, 64), n5 = noise1(r, 64), n6 = noise1(r, 256);
    const surf = new Int16Array(W), rock = new Int16Array(W), tilt = B.sea ? (r() < 0.5 ? 1 : -1) : 0;
    for (let x = 0; x < W; x++) {
      let s = H * 0.56 + ((n1(x / 170) - 0.5) * 120 + (n2(x / 62) - 0.5) * 46 + (n3(x / 21) - 0.5) * (B.peaks ? 34 : B.smooth ? 0 : 10)) * B.amp;
      if (B.peaks) s -= Math.pow(Math.abs(Math.sin(x / 47 + n1(x / 90) * 4)), 3) * 30;
      if (tilt) s += (x / W - 0.5) * 90 * tilt + 6;
      surf[x] = s;
    }
    for (let k = 0; k < (B.craters || 0); k++) {                          // old impact craters, with a raised rim
      const cxr = 30 + r() * (W - 60), cr = 10 + r() * r() * 30;
      for (let x = Math.max(0, cxr - cr - 6 | 0); x < Math.min(W, cxr + cr + 6); x++) { const d = Math.abs(x - cxr); surf[x] += d < cr ? Math.sqrt(cr * cr - d * d) * 0.45 - 2 : -2 * (1 - (d - cr) / 6); }
    }
    let street = null, bld = null;
    if (B.city) {                                                         // streets with towers standing on them
      street = new Int16Array(W); bld = new Int16Array(W); for (let x = 0; x < W; x++) street[x] = Math.round(H * 0.7 + (surf[x] - H * 0.56) * 0.6);
      let x = 6 + (r() * 16 | 0), id = 1;
      while (x < W - 30) { const w = 28 + (r() * 40 | 0), base = Math.max(street[x], street[Math.min(W - 1, x + w - 1)]), top = Math.max(92, base - 22 - (r() * r() * 150 | 0) - (r() * 30 | 0)); for (let i = x; i < Math.min(W, x + w); i++) { surf[i] = top; bld[i] = id; street[i] = base; } id++; x += w + (r() < 0.3 ? 0 : 12 + (r() * 26 | 0)); }
      for (let x = 0; x < W; x++) if (!bld[x]) surf[x] = street[x];
    }
    if (B.station) {                                                      // decks at set heights, joined by ramps or the odd sheer wall
      const wall = new Uint8Array(W + 1); let x = 0;
      while (x < W) { const w = 24 + (r() * 70 | 0), hh = clamp(Math.round(surf[Math.min(W - 1, x + (w >> 1))] / 12) * 12 + ((r() * 3 | 0) - 1) * 12, 96, H - 80); if (r() < 0.25) wall[x] = 1; for (let i = x; i < Math.min(W, x + w); i++) surf[i] = hh; x += w; }
      for (x = 1; x < W; x++) if (!wall[x] && surf[x] < surf[x - 1] - 2) surf[x] = surf[x - 1] - 2;
      for (x = W - 2; x >= 0; x--) if (!wall[x + 1] && surf[x] < surf[x + 1] - 2) surf[x] = surf[x + 1] - 2;
    }
    if (SOFT) for (let pass = 0; pass < 2; pass++) { for (let x = 1; x < W; x++) if (surf[x] < surf[x - 1] - 1) surf[x] = surf[x - 1] - 1; for (let x = W - 2; x >= 0; x--) if (surf[x] < surf[x + 1] - 1) surf[x] = surf[x + 1] - 1; }
    for (let x = 0; x < W; x++) {
      let s = clamp(Math.round(surf[x]), 84, H - 66);
      let k = H - 20 - n4(x / 80) * 30 - Math.max(0, n5(x / 60) - 0.74) * 240;   // bedrock, with the odd outcrop
      if (B.rocky) k = Math.min(k, s + 7 + n4(x / 26) * 24 - Math.max(0, n5(x / 40) - 0.6) * 60);
      if (B.noRock || B.plate) k = H;
      if (B.station) k = s;
      if (B.city) k = Math.max(k, street[x] + 8);
      if (B.bowl) { const e = Math.abs(x - W / 2) / (W / 2); k = H - 12 - e * e * 14 - Math.pow(e, 9) * H * 0.6; }   // a china bowl: thin floor, sides that rise past the jello
      k = Math.max(Math.round(k), B.bowl ? 0 : s - 12);
      if (k < s) s = k;
      surf[x] = s; rock[x] = k;
    }
    if (B.pile) cheesePile(r, surf, n6);
    else for (let x = 0; x < W; x++) for (let y = surf[x]; y < H; y++) {
      const d = y - surf[x]; let c;
      if (B.station) c = ROCK | panelShade(x, y, d) << 3;
      else if (B.city && y < rock[x] && y < H - FLOOR) {
        if (bld[x] && y < street[x]) {                                    // a tower: brick or concrete, with a window grid
          const id = bld[x], brick = hash2(id, 3) > 0.5, lx = x - (function () { let q = x; while (q > 0 && bld[q - 1] === id) q--; return q; })(), wy = d % 8, wx = lx % 7;
          if (d < 2) c = DIRT | 6 << 3;
          else if (lx > 1 && wx >= 2 && wx <= 4 && wy >= 3 && wy <= 6 && bld[Math.min(W - 1, x + 2)] === id) c = DIRT | (hash2(id * 31 + (lx / 7 | 0), d / 8 | 0) < (ENV.time === 'day' ? 0.08 : 0.4) ? 5 : 4) << 3;
          else c = DIRT | (brick ? (wy === 0 || (x + (d >> 2 & 1) * 3) % 6 === 0 && wy % 4 ? 3 : 2) : (wy === 0 ? 1 : 0)) << 3;
        } else { const g = y - street[x]; c = DIRT | (g < 2 ? 6 : g === 2 ? 4 : g > 5 && g % 9 === 0 ? 4 : 1) << 3; }   // the street and what is under it
      }
      else if ((B.bowl || B.plate) && (y >= rock[x] || y >= H - FLOOR)) c = ROCK | (y - Math.min(rock[x], H - FLOOR) < 2 ? 5 : (y + (x >> 1)) % 9 === 0 ? 1 : 0) << 3;   // glazed china
      else if (y >= rock[x] || y >= H - FLOOR) c = ROCK | (((n6(x * 0.31 + y * 0.17) * 6) | 0) + ((x * 3 + y * 5) % 17 === 0 ? 1 : 0)) % 6 << 3;
      else if (d < B.topD + (n6(x * 0.9) > 0.6 ? 1 : 0)) c = DIRT | GRASS << 3;
      else if (B.holes) c = DIRT | ((n6(x * 0.7 + y * 0.9) > 0.66 ? 1 : 0) + (n6(x * 0.05 + y * 0.04) > 0.55 ? 1 : 0)) << 3;
      else if (B.jello) c = DIRT | clamp((d / 20 | 0) + (n6(x * 0.21 + y * 0.33) > 0.8 ? 1 : 0), 0, 5) << 3;
      else c = DIRT | clamp(((d + n6(x * 0.13) * 22) / 13 | 0) % 4 + (n6(x * 0.7 + y * 0.9) > 0.62 ? 1 : 0) + (d > 60 ? 1 : 0), 0, 5) << 3;
      G[y * W + x] = c;
    }
    if (B.holes) for (let k = 0, n = W / 7 | 0; k < n; k++) {               // the holes
      const hx = 6 + (r() * (W - 12) | 0), hy = surf[hx] + 2 + (r() * (H - FLOOR - surf[hx]) | 0), hr = 3 + r() * r() * 11, sq = 0.8 + r() * 0.4;
      for (let y = -hr | 0; y <= hr; y++) for (let x = -hr - 2 | 0; x <= hr + 2; x++) {
        const px = hx + x, py = hy + y; if (px < 0 || px >= W || py < 0 || py >= H - FLOOR || (G[py * W + px] & 7) === ROCK) continue;
        const q = x * x * sq + y * y / sq, i = py * W + px;
        if (q < hr * hr) G[i] = 0; else if (q < (hr + 1.6) * (hr + 1.6) && (G[i] & 7) === DIRT && y > 0) G[i] = DIRT | 3 << 3;   // a shaded lower lip
      }
    }
    for (let k = 0, n = B.mudN ? B.mudN - 1 + (r() * 3 | 0) : 0; k < n; k++) {   // mud pockets
      const mx = 30 + (r() * (W - 60) | 0), my = surf[mx] + (r() * 26 | 0), mr = 10 + r() * 12;
      for (let y = -mr - 4 | 0; y <= mr + 4; y++) for (let x = -mr - 4 | 0; x <= mr + 4; x++) {
        const px = mx + x, py = my + y; if (px < 0 || px >= W || py < 0 || py >= H) continue;
        const i = py * W + px;
        if ((G[i] & 7) === DIRT && x * x + y * y * 1.6 < mr * mr * (0.6 + n6(px * 0.2 + py * 0.3) * 0.8)) G[i] = MUD | (G[i] & 0x38);
      }
    }
    if (r() < B.waterP) {                                                 // water in the low ground, with a muddy bed
      const sorted = Array.from(surf).sort(function (a, b) { return a - b; }), wl = sorted[Math.floor(W * (B.sea ? 0.55 : 0.8 + r() * 0.08))];
      for (let x = 0; x < W; x++) {
        if (surf[x] <= wl) continue;
        for (let y = wl; y < surf[x]; y++) G[y * W + x] = WATER | ((x + y) & 1) << 3;
        if (!SOFT) for (let y = surf[x]; y < surf[x] + 3 && y < H; y++) if ((G[y * W + x] & 7) === DIRT) G[y * W + x] = MUD | (r() * 4 | 0) << 3;
      }
    }
    for (let i = 0; i < (SOFT ? 320 : 160); i++) tick();   // let mud and sand find their slope before anyone sets up on them
    cityBld = B.city ? bld : null; cityStreet = B.city ? street : null; shocks = []; cityOut = 0; hillsDark = []; blinkT.fill(-99); if (B.city) cityLights(true);
  }

