  // ---------- backdrop: a dithered sky for the time of day, sun or moon, two ranges of hills, drifting clouds ----------
  // the Earth, seen from the Moon: a lit sphere with oceans, continents, ice caps, cloud and a night side
  function vnoise(x, y) {
    const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi, h = function (a, b) { const n = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return n - Math.floor(n); };
    const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
    return (h(xi, yi) * (1 - sx) + h(xi + 1, yi) * sx) * (1 - sy) + (h(xi, yi + 1) * (1 - sx) + h(xi + 1, yi + 1) * sx) * sy;
  }
  function fbm(x, y) { return vnoise(x, y) * 0.55 + vnoise(x * 2.1 + 7, y * 2.1 + 3) * 0.3 + vnoise(x * 4.3 + 13, y * 4.3 + 9) * 0.15; }
  function earthPixel(nx, ny, px, py, zoom) {
    const z = Math.sqrt(Math.max(0, 1 - nx * nx - ny * ny)), lit = -nx * 0.55 - ny * 0.45 + z * 0.7;   // sun from the upper left
    const lon = (Math.atan2(nx, z) * 1.25 + 0.9) * (zoom || 1), lat = Math.asin(clamp(ny, -1, 1)) * (zoom || 1), dith = (px + py) & 1;
    const land = fbm(lon * 1.9 + 2.3, lat * 1.9 + 5.1), cloud = fbm(lon * 2.6 + 11, lat * 4.4 + 2), ice = Math.abs(ny) > 0.84 - vnoise(lon * 3, 1) * 0.1;
    if (lit < -0.04 || (lit < 0.06 && dith)) return land > 0.56 && !ice && vnoise(px * 0.9, py * 0.9) > 0.82 ? '#ffd27a' : '#070d20';   // night side, with a few city lights
    let col;
    if (ice) col = '#f4f8ff';
    else if (land > 0.56) col = Math.abs(lat) < 0.42 && fbm(lon * 3 + 1, lat * 3) > 0.52 ? (land > 0.66 ? '#b89a5a' : '#cdb26e') : land > 0.68 ? '#2f7a3c' : '#4a9a48';
    else col = land > 0.52 ? '#57b4e6' : lit > 0.62 ? '#3f8fdc' : '#2a6cc4';
    if (cloud > 0.6 && (cloud > 0.66 || dith)) col = lit > 0.3 ? '#ffffff' : '#c8d4e8';
    if (lit < 0.24 && !dith) col = shadeHex(col, 0.55);                   // dusk band toward the terminator
    return col;
  }
  // hand-drawn backdrop layers for biomes where rolling hills would be wrong
  function pxEll(k, x0, y0, rx, ry, col) { k.fillStyle = col; for (let y = -ry; y <= ry; y++) { const w = Math.round(rx * Math.sqrt(Math.max(0, 1 - y * y / (ry * ry)))); k.fillRect(Math.round(x0 - w), Math.round(y0 + y), w * 2 + 1, 1); } }
  function pxLine(k, x0, y0, x1, y1, w, col) { k.fillStyle = col; const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)) | 0; for (let i = 0; i <= n; i++) { const t = n ? i / n : 0; k.fillRect(Math.round(x0 + (x1 - x0) * t - w / 2), Math.round(y0 + (y1 - y0) * t - w / 2), w, w); } }
  function blade(k, x, base, h, w, lean, col, rim) {                     // one blade of lawn grass, tapering and bending at the tip
    for (let i = 0; i < h; i++) { const t = i / h, bw = Math.max(1, Math.round(w * (1 - t * t))), bx = Math.round(x + lean * t * t * h * 0.5 - bw / 2); k.fillStyle = col; k.fillRect(bx, base - i, bw, 1); k.fillStyle = rim; k.fillRect(lean > 0 ? bx : bx + bw - 1, base - i, bw > 3 ? 2 : 1, 1); }
  }
  function ant(k, ax, gy, dk, md, lt, ph) {                                   // a worker ant, facing left, about 190 px long: a monster next to a 14 px tank
    const by = gy - 46;
    [[-28, 0], [6, 1], [34, 2]].forEach(function (L) {                    // far-side legs first, darker
      const g = ph + (L[1] & 1 ? 0 : Math.PI), sw = Math.cos(g) * 9, up = Math.max(0, Math.sin(g)) * 6;   // far legs step opposite the near ones
      const hx = ax + L[0] * 0.5 + 8, kx = ax + L[0] * 1.5 - 8 + L[1] * 14 + sw * 0.4, fx = kx + (L[1] - 1) * 20 - 6 + sw;
      pxLine(k, hx, by + 6, kx, by - 26, 3, dk); pxLine(k, kx, by - 26, fx, gy - up, 3, dk);
    });
    pxEll(k, ax + 78, by - 10, 44, 27, md); pxEll(k, ax + 72, by - 20, 30, 12, lt); for (let i = 0; i < 3; i++) pxLine(k, ax + 58 + i * 18, by - 35 + i * 2, ax + 54 + i * 18, by + 14 - i * 2, 1, dk);   // abdomen, banded
    pxEll(k, ax + 30, by + 2, 8, 6, md);                                  // waist
    pxEll(k, ax, by, 26, 14, md); pxEll(k, ax - 4, by - 6, 16, 5, lt);    // thorax
    pxEll(k, ax - 44, by - 6, 19, 16, md); pxEll(k, ax - 48, by - 13, 10, 5, lt);   // head
    pxEll(k, ax - 52, by - 6, 4, 5, dk); k.fillStyle = '#f4e8d8'; k.fillRect(Math.round(ax - 54), Math.round(by - 9), 2, 2);   // eye
    pxLine(k, ax - 58, by + 6, ax - 72, by + 14, 3, dk); pxLine(k, ax - 72, by + 14, ax - 64, by + 20, 3, dk); pxLine(k, ax - 52, by + 8, ax - 62, by + 20, 2, dk);   // jaws
    { const f = Math.sin(ph * 0.5) * 6, f2 = Math.cos(ph * 0.5) * 5; pxLine(k, ax - 50, by - 20, ax - 66, by - 50, 2, dk); pxLine(k, ax - 66, by - 50, ax - 96, by - 40 + f, 2, dk); pxLine(k, ax - 42, by - 21, ax - 52, by - 56, 2, dk); pxLine(k, ax - 52, by - 56, ax - 82, by - 58 + f2, 2, dk); }   // feelers, twitching
    [[-28, 0], [6, 1], [34, 2]].forEach(function (L) {                    // near-side legs
      const g = ph + (L[1] & 1 ? Math.PI : 0), sw = Math.cos(g) * 9, up = Math.max(0, Math.sin(g)) * 6;   // tripod gait
      const hx = ax + L[0] * 0.5, kx = ax + L[0] * 1.5 - 22 + L[1] * 14 + sw * 0.4, fx = kx + (L[1] - 1) * 22 - 4 + sw;
      pxLine(k, hx, by + 8, kx, by - 20, 4, md); pxLine(k, kx, by - 20, fx, gy - up, 3, md); pxLine(k, fx, gy - up, fx - 7, gy - up + 1, 3, md);
    });
  }
  let antFrames = null;
  function drawAnt() {                                                    // strolls through the lawn, between the far grass and the near
    if (!antFrames) { antFrames = []; for (let f = 0; f < 8; f++) { const c = document.createElement('canvas'); c.width = 250; c.height = 130; ant(c.getContext('2d'), 108, 126, '#1c100c', '#3c2218', '#60382a', f * Math.PI / 4); antFrames.push(c); } }
    const span = VW + 560, walk = time * 7 + VW * 0.45 + 280, ax = span - (walk % span) - 280, bob = (walk * 0.5) % 1 < 0.5 ? 0 : 1;
    cx.drawImage(antFrames[((walk * 0.55) | 0) % 8], Math.round(ax - clamp(camX * 0.2 + 40, 0, 260)), Math.round(VH * 0.7 - 126 + bob - (camY - (H - VH)) * 0.2));
  }
  const SCENES = {
    yard: function (k, hw, li, r) {
      const base = VH + 4, far = ['#4c8a58', '#579662', '#437c50', '#62a068', '#4f9160'], near = ['#2c6632', '#357438', '#255a2e', '#3f7e3a', '#2f6c2a', '#3a7a44'];
      const pick = function (a) { return a[(r() * a.length) | 0]; };
      if (li === 0) {                                                     // the far lawn: a hazy wall of grass and one daisy
        for (let x = -6; x < hw + 6; x += 5 + (r() * 7 | 0)) { const c = pick(far); blade(k, x, base, VH * (0.42 + r() * 0.3), 8 + (r() * 7 | 0), (r() - 0.5) * 0.5, c, shadeHex(c, 1.14)); }
        const dx = Math.round(hw * 0.3), dy = Math.round(VH * 0.36); pxLine(k, dx, base, dx + 6, dy, 5, '#5a9a62');
        for (let a = 0; a < 12; a++) pxEll(k, dx + 6 + Math.cos(a * 0.5236) * 20, dy + Math.sin(a * 0.5236) * 16, 9, 6, a & 1 ? '#e4e8e0' : '#f2f4ee');
        pxEll(k, dx + 6, dy, 10, 8, '#e8be44'); pxEll(k, dx + 4, dy - 2, 5, 3, '#f4d87a');
      } else {                                                            // nearer blades; the ant walks behind these (see drawAnt)
        for (let x = -6; x < hw + 6; x += 8 + (r() * 10 | 0)) { const c = pick(near); blade(k, x, base, VH * (0.34 + r() * 0.3), 10 + (r() * 8 | 0), (r() - 0.5) * 0.6, shadeHex(c, 0.86), c); }
        for (let x = -6; x < hw + 6; x += 10 + (r() * 12 | 0)) { const c = pick(near); blade(k, x, base, VH * (0.24 + r() * 0.3), 11 + (r() * 9 | 0), (r() - 0.5) * 0.7, c, shadeHex(c, 1.16)); }
      }
    },
    city: function (k, hw, li, r, L) {                                    // a skyline: towers with setbacks, masts, water tanks and lit windows
      const night = ENV.time === 'night' ? 0.45 : ENV.time === 'dusk' || ENV.sky === 'storm' ? 0.28 : ENV.time === 'dawn' ? 0.1 : 0, lit = '#ffd97a', dark = shadeHex(L[0], 0.8);
      let x = -4;
      while (x < hw) {
        const w = (li ? 22 : 14) + (r() * (li ? 40 : 30) | 0), tall = r() < 0.22, t = Math.round(VH * ((li ? 0.62 : 0.48) - r() * (tall ? 0.34 : 0.16)));
        k.fillStyle = L[0]; k.fillRect(x, t, w, VH - t); k.fillStyle = L[1]; k.fillRect(x, t, w, 1); k.fillRect(x, t, 1, VH - t);
        const kind = r();
        if (kind < 0.25 && w > 16) { const sw = w - 8 - (r() * 6 | 0), sh = 6 + (r() * 16 | 0); k.fillStyle = L[0]; k.fillRect(x + ((w - sw) >> 1), t - sh, sw, sh); k.fillStyle = L[1]; k.fillRect(x + ((w - sw) >> 1), t - sh, sw, 1); if (tall) { k.fillRect(x + (w >> 1), t - sh - 14, 1, 14); k.fillStyle = '#e0524a'; k.fillRect(x + (w >> 1), t - sh - 14, 1, 1); } }
        else if (kind < 0.4) { k.fillStyle = L[1]; k.fillRect(x + 3 + (r() * (w - 6) | 0), t - 9 - (r() * 10 | 0), 1, 20); }
        else if (kind < 0.52 && w > 14) { const tx = x + 3 + (r() * (w - 12) | 0); k.fillStyle = dark; k.fillRect(tx, t - 7, 7, 5); k.fillRect(tx + 1, t - 2, 1, 2); k.fillRect(tx + 5, t - 2, 1, 2); k.fillStyle = L[1]; k.fillRect(tx, t - 8, 7, 1); }
        const gx = li ? 5 : 4, gy = li ? 6 : 5;
        for (let wy = t + 4; wy < VH; wy += gy) for (let wx = x + 3; wx < x + w - 3; wx += gx) { k.fillStyle = r() < night ? lit : dark; k.fillRect(wx, wy, li ? 3 : 2, li ? 3 : 2); }
        x += w + (r() < 0.2 ? 2 + (r() * 8 | 0) : 0);
      }
    },
    orbit: function (k, hw, li, r, L) {                                   // the rest of the station: towers, masts and lit ports against the Earth
      let x = 0, top = Math.round(VH * (li ? 0.84 : 0.72));
      while (x < hw) {
        const w = 12 + (r() * (li ? 46 : 30) | 0), t = Math.round(top + (r() - 0.5) * VH * (li ? 0.12 : 0.16));
        k.fillStyle = L[0]; k.fillRect(x, t, w, VH - t); k.fillStyle = L[1]; k.fillRect(x, t, w, 1); k.fillRect(x, t, 1, VH - t);
        k.fillStyle = shadeHex(L[0], 0.78); for (let y = t + 7; y < VH; y += 9) k.fillRect(x + 1, y, w - 1, 1);
        if (r() < 0.3) { const mx = x + 3 + (r() * (w - 6) | 0), mh = 8 + (r() * 22 | 0); k.fillStyle = L[1]; k.fillRect(mx, t - mh, 1, mh); if (r() < 0.5) { k.fillStyle = '#e0524a'; k.fillRect(mx, t - mh, 1, 1); } }
        for (let n = (r() * 4) | 0; n > 0; n--) { k.fillStyle = r() < 0.8 ? '#ffe27a' : '#7cc4ff'; k.fillRect(x + 2 + (r() * (w - 4) | 0), t + 3 + (r() * 30 | 0), 2, 1); }
        x += w;
      }
    }
  };
  const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
  function buildBackdrop() {
    const r = rngOf(7 + ENV.key.length * 13 + ENV.sky.length), K = SKY[ENV.sky], B = ENV.b;
    sky = document.createElement('canvas'); sky.width = VW; sky.height = VH;
    const c = sky.getContext('2d'), im = c.createImageData(VW, VH), b = new Uint32Array(im.data.buffer);
    const bands = K.bands.map(function (h) { return abgr(h); });
    const hz = VH * 0.82;
    for (let y = 0; y < VH; y++) {
      const t = clamp(y / hz, 0, 1) * (bands.length - 1), i = Math.min(bands.length - 2, t | 0), f = t - i;
      for (let x = 0; x < VW; x++) b[y * VW + x] = (f * 16 > BAYER[(x & 3) + (y & 3) * 4] + 0.5) ? bands[i + 1] : bands[i];
    }
    const star = abgr('#f4e9ff'), dim = abgr('#8a90b8');
    for (let k = 0; k < VW / 5 * K.stars; k++) { const x = (r() * VW) | 0, y = (r() * (K.stars > 2 ? r() * 0.5 + 0.5 : r()) * VH * (K.stars > 2 ? 0.8 : 0.4)) | 0; b[y * VW + x] = k % 3 ? star : dim; }
    c.putImageData(im, 0, 0);
    if (K.dots) K.dots.forEach(function (d) { c.fillStyle = d[3]; c.fillRect(Math.round(VW * d[0]), Math.round(VH * d[1]), d[2], d[2]); });
    if (K.limb) {                                                         // low orbit: the Earth fills the lower sky
      const R = VW * 0.95, ex = VW * 0.5, ey = VH * 0.4 + R;
      for (let y = Math.floor(VH * 0.4) - 3; y < VH; y++) for (let x = 0; x < VW; x++) {
        const dx = x - ex, dy = y - ey, d = Math.sqrt(dx * dx + dy * dy);
        if (d <= R) { c.fillStyle = earthPixel(dx / R * 0.9 - 0.15, (dy / R + 1) * 0.9 - 0.2, x, y, 3.2); c.fillRect(x, y, 1, 1); }
        else if (d <= R + 2.5 && (d <= R + 1.2 || ((x + y) & 1))) { c.fillStyle = '#7cc4ff'; c.fillRect(x, y, 1, 1); }
      }
    }
    if (K.orb) {                                                          // sun, moon or the Earth
      const O = K.orb, sx = Math.round(VW * O.x), sy = Math.round(VH * O.y), sr = Math.round(Math.min(VW, VH) * O.r);
      for (let y = -sr - 6; y <= sr + 6; y++) for (let x = -sr - 6; x <= sr + 6; x++) {
        const d = Math.sqrt(x * x + y * y);
        if (d <= sr) {
          let col = y > sr * 0.25 && ((y / 3) | 0) % 2 ? O.c2 : O.c;
          if (O.moon) col = ((x + 3) * (x + 3) + (y - 2) * (y - 2) < sr * sr * 0.1 || (x - sr * 0.4) * (x - sr * 0.4) + (y + sr * 0.4) * (y + sr * 0.4) < sr * sr * 0.05) ? O.c2 : x - y > sr * 0.9 ? O.c2 : O.c;
          if (O.earth) col = earthPixel(x / sr, y / sr, x, y);
          c.fillStyle = col; c.fillRect(sx + x, sy + y, 1, 1);
        } else if (O.earth) { if (d <= sr + 1.5 && x + y < sr * 0.5 && (d <= sr + 0.8 || ((x + y) & 1))) { c.fillStyle = '#7cc4ff'; c.fillRect(sx + x, sy + y, 1, 1); } }   // a thin rim of atmosphere on the sunlit side
        else if (d <= sr + 6 && ((x + y) & 1) && (d < sr + 3 || ((x - y) & 2))) { c.fillStyle = O.halo; c.fillRect(sx + x, sy + y, 1, 1); }
      }
    }
    hills = [];
    [[K.hills[0][0], K.hills[0][1], 0.44, 0.012, 0.12], [K.hills[1][0], K.hills[1][1], 0.6, 0.02, 0.25]].concat(K.more || []).forEach(function (L, li) {
      const hc = document.createElement('canvas'), hw = VW + 260; hc.width = hw; hc.height = VH;
      if (K.scene || B.scene) { SCENES[K.scene || B.scene](hc.getContext('2d'), hw, li, r, L); hills.push({ c: hc, par: L[4] }); return; }
      const k = hc.getContext('2d'), ph = [r() * 9, r() * 9, r() * 9], amp = B.peaks ? 1.7 : B.soft === 2 ? 0.35 : B.sea ? 0.3 : 1;
      if (B.sea && li === 1) { k.fillStyle = shadeHex(B.water, 0.8); k.fillRect(0, Math.round(VH * 0.6), hw, VH); k.fillStyle = B.foam; for (let x = 0; x < hw; x += 9) k.fillRect(x + (x * 7) % 5, Math.round(VH * 0.6) + (x * 3) % 14, 4, 1); }
      for (let x = 0; x < hw; x++) {
        let n = Math.sin(x * L[3] + ph[0]) * 0.5 + Math.sin(x * L[3] * 2.7 + ph[1]) * 0.28 + Math.sin(x * L[3] * 6.1 + ph[2]) * 0.12;
        if (B.peaks) n = n * 0.6 + Math.abs(Math.sin(x * L[3] * 3.3 + ph[1])) * 0.55 - 0.45;   // sharp summits
        if (B.mesa) n = Math.round((Math.sin(x * L[3] + ph[0]) * 0.5 + Math.sin(x * L[3] * 2.7 + ph[1]) * 0.28) * 2.5) / 2.5;   // flat-topped mesas
        if (B.bumpy) n -= Math.abs(Math.sin(x * 0.35 + li)) * 0.06 + Math.abs(Math.sin(x * 0.13 + ph[2])) * 0.05;
        const jag = B.soft === 2 || B.mesa || B.smooth ? 0 : ((x * 7 + li * 13) % 11 < 3 ? 1 : 0) + ((x >> 2) % 3 === 0 ? 1 : 0);
        const top = Math.round(VH * (L[2] + (B.sea ? 0.12 : 0)) + n * VH * 0.13 * amp + jag);
        if (B.sea && li === 1) continue;
        k.fillStyle = L[0]; k.fillRect(x, top, 1, VH - top);
        k.fillStyle = B.rim || L[1]; k.fillRect(x, top, 1, 2 + ((x * 5) % 7 < 2 ? 3 : 0));   // rim light, or snow on the tops
      }
      if (K.fade && li === 1) { k.globalCompositeOperation = 'source-atop'; const y0 = Math.round(VH * 0.5), n = 10, sh = Math.ceil((VH - y0) / n); for (let q = 1; q <= n; q++) { k.fillStyle = 'rgba(0,0,0,' + (K.fade * q / n).toFixed(3) + ')'; k.fillRect(0, y0 + (q - 1) * sh, hw, sh); } }   // darkens toward the bottom, so a hole reads as depth
      hills.push({ c: hc, par: L[4] });
    });
    clouds = [];
    if (K.cloud) for (let i = 0, nC = K.clouds || 5; i < nC; i++) {
      const w = 34 + (r() * 40 | 0) + (K.clouds ? 30 : 0), h = 9 + (r() * 6 | 0) + (K.clouds ? 5 : 0), cc = document.createElement('canvas'); cc.width = w; cc.height = h;
      const k = cc.getContext('2d');
      for (let n = 0; n < 6; n++) {
        const bx = 4 + r() * (w - 8), bw = 8 + r() * 14, by = 1 + r() * 4;
        k.fillStyle = K.cloud[0]; k.fillRect(Math.round(bx - bw / 2), Math.round(by), Math.round(bw), h - Math.round(by) - 2);
      }
      k.fillStyle = K.cloud[0]; k.fillRect(2, h - 5, w - 4, 3);
      k.globalCompositeOperation = 'source-atop'; k.fillStyle = K.cloud[1]; k.fillRect(0, h - 4, w, 4); k.fillStyle = K.cloud[2]; k.fillRect(0, 0, w, 2);
      clouds.push({ c: cc, x: r() * VW, y: Math.round(VH * (0.04 + r() * (K.clouds ? 0.22 : 0.3))), k: 0.4 + r() * 0.6 });
    }
  }

