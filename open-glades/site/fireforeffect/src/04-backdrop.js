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
  // the cheese board's room: a papered wall with a grandfather clock, and granny asleep in her recliner. The clock and granny
  // are sprite frames from art/cheese/ (see BRIEF.md there), loaded the first time the room is built; ROOM says where they go
  let ROOM = null, roomWas = { tick: -1, snore: -1, squeak: -1 }, roomArt = null;
  function roomLoad() {
    if (roomArt) return;
    roomArt = {};
    [['granny', 4], ['clock', 8]].forEach(function (a) { roomArt[a[0]] = []; for (let n = 0; n < a[1]; n++) { const im = new Image(); im.src = 'art/cheese/' + a[0] + '-' + n + '.png'; roomArt[a[0]].push(im); } });
  }
  function roomFrame(name, n) { const im = roomArt && roomArt[name][n]; return im && im.complete && im.naturalWidth ? im : null; }
  function drawRoom(li, ox, oy) {                                         // what moves, drawn over layer li at that layer's scroll offset
    if (!ROOM) return;
    const live = ambSet === 'cheese';                                     // sounds only while a round's ambience is running
    if (li === 0) {                                                       // the clock: the pendulum crosses once a second, a tick at each end
      const c = ROOM.clock, n = Math.floor(time), im = roomFrame('clock', Math.round((time % 2) * 4) % 8);
      if (im) cx.drawImage(im, ox + c.x, oy + c.y);
      if (n !== roomWas.tick) { if (live && roomWas.tick >= 0) snd('clock'); roomWas.tick = n; }
    } else {                                                              // granny: a breath to each snore, and the Zs drift off
      const g = ROOM.gran, P = 4.4, n = Math.floor(time / P), p = time / P - n, im = roomFrame('granny', p < 0.15 ? 1 : p < 0.42 ? 2 : p < 0.58 ? 3 : 0);
      if (n !== roomWas.snore) { if (live && roomWas.snore >= 0) snd('snore'); roomWas.snore = n; }
      const X = ox + g.x, Y = oy + g.y;
      if (im) cx.drawImage(im, X, Y);
      for (let i = 0; i < 3; i++) {
        const q = (p + i * 0.3) % 1, zx = Math.round(X + 108 + q * 40 + Math.sin(q * 7 + i) * 3), zy = Math.round(Y + 52 - q * 50), z = 4 + Math.round(q * 5);
        if (q > 0.9) continue;
        cx.fillStyle = q > 0.7 ? '#b8c8c0' : '#f4f0e0'; cx.fillRect(zx, zy, z, 1); cx.fillRect(zx, zy + z - 1, z, 1); for (let d = 0; d < z; d++) cx.fillRect(zx + z - 1 - d, zy + d, 1, 1);
      }
    }
  }
  function drawMouse() {                                                  // on the table behind the plate: he edges out past the end of the cheese, has a look, squeaks and goes
    const T = 17, t = time % T, out = t < 1 ? t : t < 6.5 ? 1 : t < 7.5 ? 7.5 - t : 0, n = Math.floor(time / T) * 2 + (t > 4.2 ? 1 : 0);
    if (t > 2 && n !== roomWas.squeak) { if (ambSet === 'cheese' && roomWas.squeak >= 0) snd('squeak'); roomWas.squeak = n; roomWas.sqT = time; }
    if (!out) return;
    const tw = time - (roomWas.sqT || -9) < 0.5 ? Math.round(Math.sin(time * 40)) : 0;        // ears and whiskers quiver when he squeaks
    const x = Math.round(-30 + out * out * (3 - 2 * out) * 52) - camXi, y = H - FLOOR - 76 - camYi, k = cx;
    const dk = '#6e6e7c', md = '#9a9aa8', lt = '#b8b8c4', pk = '#f0a8b0';
    pxEll(k, x - 30, y + 40, 30, 44, md); pxEll(k, x - 36, y + 22, 18, 16, lt); pxEll(k, x - 8, y + 44, 12, 22, lt);   // up on his hind legs, mostly out of sight
    pxEll(k, x - 9, y - 13 + tw, 10, 11, dk); pxEll(k, x - 9, y - 13 + tw, 6, 7, pk);                       // far ear
    pxEll(k, x, y, 16, 13, md); pxEll(k, x - 2, y - 5, 10, 5, lt);                                          // head
    pxEll(k, x + 14, y + 4, 9, 7, md); pxEll(k, x + 13, y + 1, 5, 3, lt); pxEll(k, x + 23, y + 4, 2, 2, pk); // snout and nose
    pxEll(k, x - 16, y - 9 - tw, 11, 12, md); pxEll(k, x - 16, y - 9 - tw, 7, 8, pk);                       // near ear
    pxEll(k, x + 6, y - 3, 3, 3, '#141226'); k.fillStyle = '#ffffff'; k.fillRect(x + 6, y - 5, 1, 1);
    pxLine(k, x + 18, y + 6, x + 32, y + 3 + tw, 1, '#e8e8f0'); pxLine(k, x + 18, y + 7, x + 31, y + 9 - tw, 1, '#e8e8f0'); pxLine(k, x + 17, y + 8, x + 27, y + 14, 1, '#e8e8f0');
    pxLine(k, x - 4, y + 22, x + 8, y + 26, 4, md); pxEll(k, x + 10, y + 26, 4, 3, pk);                       // a paw, held up
  }
  const SCENES = {
    room: function (k, hw, li, r) {
      if (li === 0) {                                                     // the far wall: striped paper, a picture rail, panelling, a window, a picture and the clock
        ROOM = { clock: null, gran: null }; roomLoad();
        k.fillStyle = 'rgba(255,255,255,0.07)'; for (let x = 4; x < hw; x += 18) k.fillRect(x, 0, 7, VH);
        k.fillStyle = 'rgba(40,60,50,0.25)'; for (let x = 13; x < hw; x += 18) for (let y = 6 + (x % 36 ? 0 : 9); y < VH; y += 18) k.fillRect(x, y, 2, 2);
        const rail = Math.round(VH * 0.1), dado = Math.round(VH * 0.66);
        k.fillStyle = '#e8dcc0'; k.fillRect(0, rail, hw, 3); k.fillStyle = '#b8a888'; k.fillRect(0, rail + 3, hw, 1);
        k.fillStyle = '#6b4a32'; k.fillRect(0, dado, hw, VH - dado); k.fillStyle = '#8a6444'; k.fillRect(0, dado, hw, 3); k.fillStyle = '#4e3422'; k.fillRect(0, dado + 3, hw, 1);
        for (let x = 10; x < hw; x += 46) { k.fillStyle = '#5a3c28'; k.fillRect(x, dado + 10, 34, VH); k.fillStyle = '#7a5638'; k.fillRect(x, dado + 10, 34, 1); k.fillRect(x, dado + 10, 1, VH); }
        const wx = Math.round(40 + VW * 0.1), wy = Math.round(VH * 0.2), ww = 78, wh = Math.round(VH * 0.36);   // a window, afternoon outside
        k.fillStyle = '#e8dcc0'; k.fillRect(wx - 4, wy - 4, ww + 8, wh + 8); k.fillStyle = '#a8d4f0'; k.fillRect(wx, wy, ww, wh); k.fillStyle = '#d0ecfa'; k.fillRect(wx, wy + (wh >> 1), ww, wh >> 1);
        k.fillStyle = '#8ac070'; k.fillRect(wx, wy + wh - 14, ww, 14); pxEll(k, wx + 22, wy + wh - 16, 16, 12, '#6aa858'); pxEll(k, wx + 58, wy + wh - 13, 12, 8, '#7ab464');
        k.fillStyle = '#e8dcc0'; k.fillRect(wx + (ww >> 1) - 1, wy, 3, wh); k.fillRect(wx, wy + (wh >> 1) - 1, ww, 3); k.fillRect(wx - 8, wy + wh + 4, ww + 16, 4);
        for (let i = 0; i < 2; i++) { const cxn = i ? wx + ww + 2 : wx - 16; k.fillStyle = '#c85a5e'; k.fillRect(cxn, wy - 10, 14, wh + 22); k.fillStyle = '#a8484e'; for (let q = 3; q < 14; q += 5) k.fillRect(cxn + q, wy - 10, 1, wh + 22); }
        k.fillStyle = '#5a3c28'; k.fillRect(wx - 22, wy - 14, ww + 44, 4);
        const px0 = Math.round(40 + VW * 0.46), py0 = Math.round(VH * 0.24);                                // a framed cat, a little crooked
        k.fillStyle = '#c8a040'; k.fillRect(px0, py0, 44, 52); k.fillStyle = '#f4ead0'; k.fillRect(px0 + 4, py0 + 4, 36, 44);
        pxEll(k, px0 + 22, py0 + 34, 11, 11, '#e89a4a'); pxEll(k, px0 + 22, py0 + 19, 8, 7, '#e89a4a'); k.fillStyle = '#e89a4a'; k.fillRect(px0 + 14, py0 + 9, 4, 5); k.fillRect(px0 + 26, py0 + 9, 4, 5);
        k.fillStyle = '#3a2a1e'; k.fillRect(px0 + 18, py0 + 18, 2, 2); k.fillRect(px0 + 24, py0 + 18, 2, 2);
        ROOM.clock = { x: Math.round(40 + VW * 0.78) - 50, y: clamp(VH - 352, 16, 70) };                     // the grandfather clock stands here (drawRoom)
      } else {                                                            // nearer: a standard lamp, and where granny's recliner goes (drawRoom)
        const gx = Math.round(86 + VW * 0.07), gy = Math.max(24, VH - 264), lx = gx - 18, ly = gy + 70;
        k.fillStyle = '#3a2a1e'; k.fillRect(lx, ly, 3, VH); k.fillStyle = '#c8a040'; k.fillRect(lx - 3, ly - 3, 9, 3);
        for (let q = 0; q < 30; q++) { k.fillStyle = '#f4dc98'; k.fillRect(lx - 7 - (q >> 1), ly - 33 + q, 17 + (q & ~1), 1); }
        for (let q = -18; q <= 20; q += 5) pxLine(k, lx + 1 + q * 0.4, ly - 33, lx + 1 + q, ly - 4, 1, '#e0c070');
        k.fillStyle = '#c85a5e'; k.fillRect(lx - 22, ly - 3, 47, 2); for (let q = -21; q < 24; q += 3) k.fillRect(lx + q, ly - 1, 1, 3);
        k.fillStyle = '#c8a040'; k.fillRect(lx + 10, ly - 1, 1, 14); k.fillRect(lx + 9, ly + 13, 3, 3);
        ROOM.gran = { x: gx, y: gy };
      }
    },
    fridge: function (k, hw, li) {                                        // the jello is setting in the fridge: a lit back wall and a glass shelf of odds and ends, with the tall things crowding round the bowl
      const R = function (x, y, w, h, c) { k.fillStyle = c; k.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h)); };
      const word = function (t, x, y, z, c) {                             // a label, in 5 by 7 capitals
        const F = { M: '1000111011101011010110001100011000', I: '11111001000010000100001000010011111', L: '10000100001000010000100001000011111', K: '10001100101010011000101001001010001', B: '11110100011000111110100011000111110', E: '11111100001000011110100001000011111', R: '11110100011000111110101001001010001' };
        F.M = '10001110111010110101100011000110001';
        for (let n = 0; n < t.length; n++) { const g = F[t[n]]; for (let q = 0; q < 35; q++) if (g[q] === '1') R(x + n * 6 * z + (q % 5) * z, y + ((q / 5) | 0) * z, z, z, c); }
      };
      const X = function (f) { return Math.round(40 + VW * f); };
      if (li === 0) {
        for (let x = 10; x < hw; x += 26) { R(x, 0, 1, VH, 'rgba(110,145,168,0.22)'); R(x + 1, 0, 1, VH, 'rgba(255,255,255,0.4)'); }   // the ribbed back wall
        const lx = X(0.5), ly = Math.round(VH * 0.11);                                                      // the light
        pxEll(k, lx, ly + 4, 170, 46, 'rgba(255,255,236,0.20)'); pxEll(k, lx, ly + 4, 110, 26, 'rgba(255,255,236,0.28)');
        R(lx - 62, ly - 2, 124, 13, '#aebdc8'); R(lx - 60, ly, 120, 9, '#fffbe2'); R(lx - 60, ly, 120, 2, '#ffffff'); for (let q = -48; q < 60; q += 12) R(lx + q, ly, 1, 9, '#e8e0b8');
        [0.1, 0.9].forEach(function (f) { const x = Math.round(hw * f); R(x, 0, 7, VH, '#b4c4ce'); R(x, 0, 1, VH, '#d8e2e8'); for (let y = 6; y < VH; y += 10) R(x + 2, y, 3, 5, '#7e909c'); });   // shelf rails
        const ys = Math.round(VH * 0.42);
        R(0, ys + 6, hw, 8, 'rgba(80,115,140,0.16)');
        // --- on the glass shelf ---
        let x = X(0.02);                                                                                    // eggs
        R(x, ys - 15, 66, 15, '#c9b89a'); R(x, ys - 15, 66, 2, '#dccdb0'); R(x, ys - 6, 66, 1, '#a89878'); for (let n = 0; n < 6; n++) { pxEll(k, x + 7 + n * 10.4, ys - 17, 5, 5, '#f4ead8'); R(x + 5 + n * 10.4, ys - 20, 2, 2, '#ffffff'); } R(x + 20, ys - 11, 26, 4, '#e8e0d0');
        x = X(0.15);                                                                                        // pickles
        R(x, ys - 46, 32, 46, '#7aa860'); R(x + 3, ys - 42, 4, 38, '#b0d890'); [[9, 34, 4, 9], [18, 26, 4, 11], [24, 38, 3, 7], [13, 14, 4, 10], [23, 12, 3, 8]].forEach(function (g) { pxEll(k, x + g[0], ys - g[1], g[2], g[3], '#4e7a34'); R(x + g[0] - 1, ys - g[1] - 3, 1, 3, '#86b060'); });
        R(x + 5, ys - 30, 22, 13, '#f4f0e0'); pxEll(k, x + 16, ys - 24, 6, 3, '#5a8a3a'); R(x - 1, ys - 53, 34, 8, '#d8b040'); R(x - 1, ys - 53, 34, 2, '#f0d070'); R(x - 1, ys - 47, 34, 2, '#a88020');
        x = X(0.235);                                                                                       // ketchup, mustard
        R(x, ys - 38, 18, 38, '#d83a2e'); pxEll(k, x + 9, ys - 38, 9, 6, '#d83a2e'); R(x + 5, ys - 54, 8, 14, '#d83a2e'); R(x + 4, ys - 60, 10, 7, '#f4f0e0'); R(x + 2, ys - 6, 2, 0, '#000'); R(x + 2, ys - 34, 3, 28, '#f06a5a'); R(x + 3, ys - 30, 12, 15, '#f4f0e0'); pxEll(k, x + 9, ys - 22, 4, 4, '#d83a2e'); R(x + 8, ys - 27, 2, 2, '#4e9a3a');
        x += 24; R(x, ys - 32, 16, 32, '#f0c828'); R(x + 2, ys - 30, 3, 26, '#f8e070'); for (let q = 0; q < 8; q++) R(x + q * 0.8, ys - 33 - q, 16 - q * 1.6, 1, '#f0c828'); R(x + 6, ys - 46, 4, 6, '#d83a2e'); R(x + 3, ys - 24, 10, 10, '#f4f0e0'); R(x + 5, ys - 21, 6, 4, '#d8a020');
        let c = X(0.385);                                                                                   // a bowl of fruit
        pxLine(k, c - 24, ys - 34, c - 8, ys - 46, 6, '#f4d848'); pxLine(k, c - 8, ys - 46, c + 12, ys - 45, 6, '#f4d848'); pxLine(k, c - 22, ys - 30, c - 6, ys - 40, 5, '#e8c030'); pxLine(k, c - 6, ys - 40, c + 14, ys - 40, 5, '#e8c030'); R(c + 14, ys - 47, 4, 4, '#6a4a22'); R(c - 27, ys - 36, 3, 4, '#6a4a22');
        pxEll(k, c - 17, ys - 26, 11, 11, '#d83a3a'); pxEll(k, c - 20, ys - 30, 4, 4, '#f07a6a'); R(c - 17, ys - 40, 2, 5, '#6a4a22');
        pxEll(k, c + 5, ys - 28, 11, 11, '#f09a2a'); pxEll(k, c + 2, ys - 32, 4, 4, '#f8c060'); R(c + 5, ys - 38, 2, 2, '#4e9a3a');
        pxEll(k, c + 24, ys - 25, 10, 10, '#8ac848'); pxEll(k, c + 21, ys - 29, 3, 3, '#c0e888'); R(c + 24, ys - 37, 2, 4, '#6a4a22');
        [[34, 26], [39, 21], [30, 20], [35, 15], [41, 14], [38, 9]].forEach(function (g) { pxEll(k, c + g[0], ys - g[1], 4, 4, '#7a4aa8'); R(c + g[0] - 2, ys - g[1] - 2, 2, 2, '#b08ad8'); });
        pxEll(k, c + 4, ys - 13, 38, 13, '#4a78b8'); R(c - 34, ys - 26, 76, 13, 'rgba(0,0,0,0)'); pxEll(k, c + 4, ys - 15, 38, 11, '#5a8ac8'); R(c - 30, ys - 22, 68, 2, '#8ab8f0'); R(c - 10, ys - 3, 28, 3, '#3a66a0');
        x = X(0.5);                                                                                         // orange juice
        R(x, ys - 60, 32, 60, '#f8f6ee'); for (let q = 0; q < 11; q++) R(x + q, ys - 61 - q, 32 - q * 2, 1, '#e8e6de'); R(x + 9, ys - 76, 14, 5, '#f8f6ee'); R(x + 9, ys - 72, 14, 1, '#c8c6be');
        R(x, ys - 46, 32, 26, '#f09a2a'); pxEll(k, x + 16, ys - 33, 9, 9, '#f8c040'); pxEll(k, x + 13, ys - 36, 3, 3, '#fce088'); R(x + 16, ys - 44, 5, 3, '#4e9a3a'); R(x + 26, ys - 60, 6, 60, 'rgba(0,0,0,0.12)'); R(x + 4, ys - 14, 20, 2, '#f09a2a'); R(x + 4, ys - 9, 14, 2, '#c8c6be');
        x = X(0.61);                                                                                        // yoghurts
        [[0, 0, '#e06aa0'], [0, 22, '#6a8ae0'], [22, 0, '#8ac848']].forEach(function (g) { const yx = x + g[0], yy = ys - g[1]; for (let q = 0; q < 19; q++) R(yx + 1 + (q > 12 ? (q - 12) * 0.3 : 0), yy - 19 + q, 18 - (q > 12 ? (q - 12) * 0.6 : 0), 1, '#f6f4f8'); R(yx, yy - 22, 20, 3, g[2]); R(yx + 3, yy - 14, 14, 8, g[2]); pxEll(k, yx + 10, yy - 10, 3, 3, '#f6f4f8'); R(yx + 2, yy - 18, 2, 14, '#ffffff'); });
        x = X(0.71);                                                                                        // butter
        R(x, ys - 4, 48, 4, '#e8eef2'); R(x, ys - 4, 48, 1, '#ffffff'); R(x + 9, ys - 13, 30, 9, '#f4d860'); R(x + 9, ys - 13, 30, 2, '#fcec98'); R(x + 4, ys - 19, 40, 15, 'rgba(225,240,250,0.55)'); R(x + 4, ys - 19, 40, 1, '#ffffff'); R(x + 4, ys - 19, 1, 15, '#ffffff'); R(x + 20, ys - 23, 8, 4, '#d8e4ec');
        x = X(0.81);                                                                                        // jam
        [['#b8243a', '#e06a6a'], ['#5a2a7a', '#9a6ac0']].forEach(function (g, n) { const jx = x + n * 26; R(jx, ys - 28, 22, 28, g[0]); R(jx + 2, ys - 25, 3, 22, g[1]); R(jx + 5, ys - 19, 12, 10, '#f4f0e0'); pxEll(k, jx + 11, ys - 14, 3, 3, g[0]); R(jx - 1, ys - 34, 24, 7, '#f4f0e0'); for (let q = 0; q < 24; q += 4) { R(jx - 1 + q, ys - 34, 2, 3, '#d83a3a'); R(jx + 1 + q, ys - 31, 2, 4, '#d83a3a'); } });
        x = X(0.93);                                                                                        // cans
        ['#d83a2e', '#3a9a5a', '#3a6ad0', '#d83a2e'].forEach(function (cc, n) { const jx = x + n * 17; R(jx, ys - 27, 15, 27, cc); R(jx + 2, ys - 25, 2, 22, 'rgba(255,255,255,0.45)'); R(jx, ys - 29, 15, 3, '#c8d0d8'); R(jx, ys - 2, 15, 2, '#a8b0b8'); R(jx + 4, ys - 18, 8, 6, '#f4f0e0'); });
        x = X(1.07); R(x, ys - 9, 84, 9, '#c8a070'); R(x, ys - 9, 84, 1, '#e0bc8c'); R(x + 4, ys - 19, 84, 9, '#c8a070'); R(x + 4, ys - 19, 84, 1, '#e0bc8c'); pxEll(k, x + 46, ys - 14, 8, 3, '#d83a2e');   // pizza boxes
        R(0, ys, hw, 4, 'rgba(190,232,240,0.92)'); R(0, ys, hw, 1, '#ffffff'); R(0, ys + 4, hw, 2, '#86a8b6');                    // the shelf itself, its glass edge toward us
      } else {
        const B = VH;
        let x = X(0.0);                                                                                     // a carton of milk
        R(x, B - 178, 74, 178, '#f8f8f4'); R(x + 58, B - 178, 16, 178, '#d6dce2'); for (let q = 0; q < 26; q++) { R(x + q * 0.5, B - 179 - q, 58 - q * 0.5, 1, '#eeeeea'); R(x + 58 - q * 0.0, B - 179 - q, 16 - q * 0.5, 1, '#c6ccd4'); }
        R(x + 12, B - 214, 50, 10, '#f8f8f4'); R(x + 12, B - 205, 50, 1, '#c6ccd4'); R(x, B - 178, 74, 1, '#c6ccd4');
        word('MILK', x + 6, B - 172, 2, '#3a7ad0'); R(x, B - 152, 58, 12, '#3a7ad0'); R(x + 58, B - 152, 16, 12, '#2e62a8'); [[14, 96, 9, 7], [38, 104, 12, 8], [24, 78, 7, 5], [46, 84, 6, 6], [12, 62, 8, 6], [40, 60, 10, 6]].forEach(function (g) { pxEll(k, x + g[0], B - g[1], g[2], g[3], '#2a2a34'); });
        x = X(0.17);                                                                                        // leftovers, stacked, and last night's takeaway on top
        [['#e8862e', '#d83a3a', 0], ['#6aa84a', '#3a7ad0', 8], ['#8a5a34', '#3a9a5a', -4]].forEach(function (g, n) { const yy = B - 4 - n * 54, xx = x + g[2]; R(xx, yy - 46, 104, 46, 'rgba(226,238,244,0.9)'); R(xx + 4, yy - 30, 96, 28, g[0]); for (let q = 6; q < 98; q += 9) pxEll(k, xx + q + (n * 3) % 5, yy - 30, 5, 3, g[0]); R(xx + 4, yy - 44, 3, 40, 'rgba(255,255,255,0.7)'); R(xx, yy - 46, 104, 1, '#ffffff'); R(xx - 3, yy - 54, 110, 9, g[1]); R(xx - 3, yy - 54, 110, 2, 'rgba(255,255,255,0.4)'); R(xx - 3, yy - 47, 110, 2, 'rgba(0,0,0,0.2)'); });
        { const tx = x + 26, ty = B - 170; for (let q = 0; q < 40; q++) R(tx + 6 - q * 0.15, ty - 40 + q, 44 + q * 0.3, 1, '#f8f6ee'); R(tx + 40, ty - 40, 10, 40, 'rgba(0,0,0,0.10)'); for (let q = 0; q < 3; q++) { R(tx + 14 + q * 3, ty - 30 + q * 7, 24 - q * 6, 3, '#d83a2e'); R(tx + 12 + q * 3, ty - 28 + q * 7, 3, 3, '#d83a2e'); R(tx + 37 - q * 3, ty - 28 + q * 7, 3, 3, '#d83a2e'); } R(tx + 24, ty - 12, 5, 6, '#d83a2e'); R(tx + 4, ty - 44, 48, 5, '#e8e6de'); pxLine(k, tx + 8, ty - 44, tx + 28, ty - 62, 1, '#8a909c'); pxLine(k, tx + 28, ty - 62, tx + 48, ty - 44, 1, '#8a909c'); }
        x = X(0.4);                                                                                         // a pineapple
        pxEll(k, x + 32, B - 70, 34, 70, '#d89a2a'); pxEll(k, x + 26, B - 80, 24, 56, '#e8b23a'); for (let q = -70; q < 80; q += 14) for (let i = 0; i <= 60; i++) { const yy = q - 30 + i, dx = i - 30; if (dx * dx / (33 * 33) + yy * yy / (69 * 69) < 1) { R(x + 2 + i, B - 70 + yy, 1, 1, '#9a6a1a'); R(x + 62 - i, B - 70 + yy, 1, 1, '#9a6a1a'); } }   // the criss-cross, kept inside the fruit
        R(x - 6, B, 80, 4, 'rgba(0,0,0,0)'); [[-22, 46, '#3a8a3a'], [22, 46, '#3a8a3a'], [-12, 62, '#4ea04a'], [12, 62, '#4ea04a'], [-30, 26, '#2e7230'], [30, 26, '#2e7230'], [0, 74, '#5ab456'], [-6, 50, '#5ab456'], [7, 54, '#4ea04a']].forEach(function (g) { for (let q = 0; q < 40; q++) { const t = q / 40; R(x + 32 + g[0] * t - 5 * (1 - t), B - 138 - g[1] * t - (g[0] ? 0 : 0), 10 * (1 - t) + 1, 2, g[2]); } });
        x = X(0.55);                                                                                        // a big bottle of cola
        R(x, B - 160, 50, 160, '#3a1e14'); pxEll(k, x + 25, B - 160, 25, 26, '#3a1e14'); R(x + 16, B - 208, 18, 30, '#4a2a1c'); R(x + 14, B - 218, 22, 11, '#d83a2e'); R(x + 14, B - 218, 22, 2, '#f06a5a'); R(x + 14, B - 205, 22, 2, '#c8d0d8');
        R(x + 5, B - 176, 5, 170, 'rgba(255,255,255,0.22)'); R(x + 13, B - 150, 2, 140, 'rgba(255,255,255,0.12)'); R(x, B - 132, 50, 44, '#d83a2e'); R(x, B - 132, 50, 2, '#f4f0e0'); R(x, B - 90, 50, 2, '#f4f0e0'); pxEll(k, x + 25, B - 110, 16, 12, '#f4f0e0'); pxEll(k, x + 25, B - 110, 11, 7, '#d83a2e');
        x = X(0.69);                                                                                        // beer, by the six
        for (let n = 0; n < 3; n++) { const bx = x + 6 + n * 38; R(bx, B - 150, 32, 150, '#6a3e18'); pxEll(k, bx + 16, B - 150, 16, 22, '#6a3e18'); R(bx + 10, B - 212, 12, 46, '#6a3e18'); R(bx + 9, B - 218, 14, 7, '#e8c060'); R(bx + 9, B - 218, 14, 2, '#fff0b0'); R(bx + 4, B - 168, 4, 150, '#a06a2e'); R(bx + 11, B - 206, 2, 36, '#a06a2e'); R(bx + 10, B - 200, 12, 16, '#f4f0e0'); R(bx + 10, B - 196, 12, 3, '#d8a020'); }
        R(x, B - 118, 126, 118, '#c88a3a'); R(x, B - 118, 126, 3, '#e0a858'); R(x + 122, B - 118, 4, 118, '#a06a2a'); R(x + 40, B - 118, 1, 118, '#a8722e'); R(x + 80, B - 118, 1, 118, '#a8722e');
        pxEll(k, x + 63, B - 76, 40, 26, '#f4f0e0'); pxEll(k, x + 63, B - 76, 36, 22, '#2e6a3a'); word('BEER', x + 41, B - 83, 2, '#f4e8b0');
        x = X(0.95);                                                                                        // a jug of juice
        R(x, B - 150, 64, 150, 'rgba(226,238,244,0.85)'); R(x + 3, B - 118, 58, 118, '#f09a2a'); R(x + 3, B - 118, 58, 3, '#f8c060'); R(x + 6, B - 146, 5, 140, 'rgba(255,255,255,0.6)'); R(x - 2, B - 160, 68, 11, '#3a7ad0'); R(x - 2, B - 160, 68, 2, '#6aa0e8'); R(x + 62, B - 124, 16, 6, 'rgba(226,238,244,0.9)'); R(x + 74, B - 124, 6, 70, 'rgba(226,238,244,0.9)'); R(x + 62, B - 58, 16, 6, 'rgba(226,238,244,0.9)');
        x = X(1.12); R(x, B - 190, 60, 190, '#f8f8f4'); R(x, B - 170, 60, 22, '#d83a2e');                   // and whatever is past the end of the shelf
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

