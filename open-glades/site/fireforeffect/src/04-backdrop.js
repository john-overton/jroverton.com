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
  // the back yard, from tank height: put together from parts in art/yard/parts/ (see art/yard/BRIEF.md), scattered to fill whatever width there is.
  // Far layer: the picket fence, garden things looming, hazy grass. Near layer: lush grass, flowers, tufts. Between and over them, what moves
  const YARD = { far: ['grass-far-1', 'grass-far-2', 'grass-far-3', 'grass-far-4'], near: ['grass-near-1', 'grass-near-2', 'grass-near-3', 'grass-near-4', 'grass-near-5'], tuft: ['grass-tuft-1', 'grass-tuft-2', 'grass-tuft-3'],
    tall: ['daisy', 'dandelion-clock', 'tulip-red', 'dandelion-yellow', 'buttercup'], low: ['clover', 'mushroom', 'snail', 'buttercup', 'dandelion-yellow'], things: ['gnome', 'watering-can', 'ball', 'flowerpot'],
    anim: { ant: 8, butterfly: 4, bee: 2, ladybird: 2 }, one: ['fence', 'seed'] };
  let yardArt = null, yardDone = true, yardSpots = [];
  function yardLoad() {
    yardDone = false; if (yardArt) return;
    yardArt = {}; const add = function (n) { const im = new Image(); im.src = 'art/yard/parts/' + n + '.png'; yardArt[n] = im; };
    YARD.far.concat(YARD.near, YARD.tuft, YARD.tall, YARD.low, YARD.things, YARD.one).forEach(add); for (const n in YARD.anim) for (let f = 0; f < YARD.anim[n]; f++) add(n + '-' + f);
  }
  function yardBuild() {                                                  // once the parts are in: paint both layers
    if (yardDone || !yardArt || hills.length < 2) return;
    for (const n in yardArt) if (!yardArt[n].complete) return;
    yardDone = true; yardSpots = [];
    const A = yardArt, far = hills[0].c.getContext('2d'), near = hills[1].c.getContext('2d'), hw = hills[0].c.width, r = rngOf(4177), base = VH - 118;
    const put = function (k, n, x, y) { const im = A[n]; if (im && im.naturalWidth) k.drawImage(im, Math.round(x - im.width / 2), Math.round(y - im.height)); return im; }, pick = function (a) { return a[(r() * a.length) | 0]; };
    if (A.fence.naturalWidth) for (let x = -20; x < hw; x += A.fence.width) far.drawImage(A.fence, x, base - A.fence.height + 8);
    const th = YARD.things.slice().sort(function () { return r() - 0.5; });
    for (let x = 90 + r() * 80, n = 0; x < hw - 60; x += 250 + r() * 170, n++) put(far, th[n % th.length], x, base + 4);          // garden things, well spaced
    for (let x = 30 + r() * 60; x < hw; x += 120 + r() * 140) { const n = pick(YARD.tall), im = put(far, n, x, base + 6); if (im && n !== 'tulip-red') yardSpots.push([x, base + 6 - im.height + 18]); }   // tall flowers; bees call at their heads
    for (let x = -20 + r() * 40; x < hw + 40; x += 62 + r() * 58) put(far, pick(YARD.far), x, base + 10);
    for (let x = 20 + r() * 80; x < hw; x += 110 + r() * 150) put(near, pick(YARD.low), x, base + 12);
    for (let x = -30 + r() * 60; x < hw + 60; x += 230 + r() * 170) put(near, pick(YARD.near), x, base + 22);   // well apart, so the fight is not lost in the lawn
    for (let x = -10 + r() * 30; x < hw + 40; x += 58 + r() * 50) put(near, pick(YARD.tuft), x, base + 26);
    far.globalCompositeOperation = 'source-atop'; far.fillStyle = 'rgba(160,205,240,0.30)'; far.fillRect(0, 0, hw, VH); far.globalCompositeOperation = 'source-over';   // a little haze pushes the far layer back
  }
  function yardFrame(n, f) { const im = yardArt && yardArt[n + '-' + f]; return im && im.complete && im.naturalWidth ? im : null; }
  function flip(im, x, y, left) { if (!left) cx.drawImage(im, Math.round(x), Math.round(y)); else { cx.save(); cx.translate(Math.round(x) + im.width, Math.round(y)); cx.scale(-1, 1); cx.drawImage(im, 0, 0); cx.restore(); } }   // sprites face right
  function drawYard(li, ox, oy) {                                         // what moves, drawn after layer li
    if (!yardArt || !yardDone) return;
    const base = VH - 118;
    if (li === 0) {
      const lb = yardFrame('ladybird', (time * 6 | 0) & 1), span = VW + 300, lx = (time * 5) % span - 30;                 // a ladybird, along the fence's top rail
      if (lb) flip(lb, ox + 40 + lx, oy + base - 220 + 8 + 46 - lb.height, false);
      const walk = time * 9 + VW * 0.45 + 280, aspan = VW + 620, ax = aspan - (walk % aspan) - 300, am = yardFrame('ant', ((walk * 0.42) | 0) % 8);   // the ant, strolling left between the far grass and the near
      if (am) cx.drawImage(am, Math.round(ax - clamp(camX * 0.2 + 40, 0, 260)), Math.round(base + 8 - am.height - (camY - (H - VH)) * 0.2));
    } else {
      const bt = time * 0.11, bdir = Math.cos(bt * 2 * Math.PI) < 0, bx = (0.5 - 0.5 * Math.sin(bt * 2 * Math.PI)) * (VW + 120) - 60, by = base - 250 + Math.sin(time * 1.7) * 26 + Math.sin(time * 5.3) * 7, bf = yardFrame('butterfly', (time * 9 | 0) % 4);   // a butterfly, back and forth above the grass
      if (bf) flip(bf, bx, oy + by, bdir);
      for (let q = 0; q < 2 && yardSpots.length; q++) {                   // two bees, each working round a flower and moving on
        const sp = yardSpots[((time / 9 + q * 3.5) | 0) % yardSpots.length], ph = time * (1.9 + q * 0.4) + q * 2, x = hills[0] ? sp[0] - Math.round(clamp(camX * 0.12 + 40, 0, 260)) + Math.cos(ph) * 22 : 0, y = sp[1] + Math.sin(ph * 1.6) * 12, bee = yardFrame('bee', (time * 20 | 0) & 1);
        if (bee) flip(bee, x - 17, oy + y - 13, Math.sin(ph) > 0);
      }
      const sd = yardArt.seed;                                             // dandelion seeds on the wind
      if (sd && sd.naturalWidth) for (let q = 0; q < 6; q++) { const sp = (wind >= 0 ? 1 : -1) * (7 + Math.abs(wind) * 0.5 + q), sw = VW + 60, sx = (((q * 173 + time * sp) % sw) + sw) % sw - 30, sy = (q * 67 + time * (2 + q % 3)) % Math.max(60, base - 150) + 20 + Math.sin(time * 0.9 + q) * 8; cx.drawImage(sd, Math.round(sx), Math.round(sy)); }
    }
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
        const q = (p + i * 0.3) % 1, zx = Math.round(X + 92 + q * 40 + Math.sin(q * 7 + i) * 3), zy = Math.round(Y + 36 - q * 50), z = 4 + Math.round(q * 5);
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
  // inside the fridge (the jello's backdrop), put together from parts in art/jello/parts/ to fit whatever shape the screen is: the wall tiles, rails and
  // shelves run to any size, and the groceries are dealt out along as many shelves as there is room for. The big things round the bowl go on the nearer layer
  const FRIDGE_SMALL = ['eggs', 'pickles', 'ketchup', 'mustard', 'fruit-bowl', 'oj-carton', 'yoghurts', 'butter-dish', 'jam-red', 'jam-purple', 'can-red', 'can-blue', 'can-green', 'cheese-wedge', 'lettuce', 'soda-bottle-small', 'mayo-jar', 'cake-slice'];
  const FRIDGE_LEFT = ['milk', 'leftovers', 'juice-jug', 'wine-bottle'], FRIDGE_RIGHT = ['pineapple', 'beer', 'cola', 'watermelon'];   // from the wall inward
  let fridgeArt = null, fridgeDone = true;
  function fridgeLoad() {
    fridgeDone = false; if (fridgeArt) return;
    fridgeArt = {}; ['wall', 'shelf', 'rail', 'lamp', 'glow'].concat(FRIDGE_SMALL, FRIDGE_LEFT, FRIDGE_RIGHT).forEach(function (n) { const im = new Image(); im.src = 'art/jello/parts/' + n + '.png'; fridgeArt[n] = im; });
  }
  function fridgeBuild() {                                                // once the parts are in: paint both layers. Layer x = screen x + 40 when the camera is at rest
    if (fridgeDone || !fridgeArt || hills.length < 2) return;
    for (const n in fridgeArt) if (!fridgeArt[n].complete) return;
    fridgeDone = true;
    const A = fridgeArt, far = hills[0].c.getContext('2d'), near = hills[1].c.getContext('2d'), hw = hills[0].c.width, ok = function (n) { return A[n].naturalWidth > 0; };
    const L = 44, R = VW + 36, floor = VH - 30 - Math.round(clamp((VH - 290) * 0.6, 0, 54)), y1 = Math.max(96, floor - 162);   // the lit width; where the big things stand; the lowest glass shelf
    if (ok('wall')) for (let y = 0; y < VH; y += 64) for (let x = 0; x < hw; x += 64) far.drawImage(A.wall, x, y);
    if (ok('glow')) far.drawImage(A.glow, Math.round(40 + VW / 2 - A.glow.width / 2), 0);
    if (ok('lamp')) far.drawImage(A.lamp, Math.round(40 + VW / 2 - A.lamp.width / 2), 2);
    if (ok('rail')) for (let y = 0; y < VH; y += 32) { far.drawImage(A.rail, L, y); far.drawImage(A.rail, R - 12, y); }
    let next = 0;
    for (let ys = y1; ys >= 96; ys -= 104) {                               // shelves, from the one just above the bowl upward
      const row = []; let used = 0;
      for (let tries = 0; tries < FRIDGE_SMALL.length; tries++) {
        const n = FRIDGE_SMALL[next % FRIDGE_SMALL.length]; if (!ok(n)) { next++; continue; }
        if (used + A[n].width + 10 > R - L - 36) break;
        row.push(A[n]); used += A[n].width + 10; next++;
      }
      const gap = row.length > 1 ? (R - L - 36 - (used - row.length * 10)) / (row.length - 1) : 0; let x = L + 18;
      row.forEach(function (im) { far.drawImage(im, Math.round(x), ys - im.height); x += im.width + gap; });
      if (ok('shelf')) for (let sx = 0; sx < hw; sx += 64) far.drawImage(A.shelf, sx, ys - 2);
    }
    const room = floor - y1 - 12, side = (R - L) * 0.38;                 // what fits under the bottom shelf, and how far in from each wall the big things may come
    [[FRIDGE_LEFT, 1], [FRIDGE_RIGHT, -1]].forEach(function (S) {
      let x = S[1] > 0 ? L + 14 : R - 14, used = 0;
      S[0].forEach(function (n) {
        const im = A[n]; if (!ok(n) || im.height > room + 4 || used + im.width > side) return;
        near.drawImage(im, Math.round(S[1] > 0 ? x : x - im.width), floor - im.height); x += S[1] * (im.width + 8); used += im.width + 8;
      });
    });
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
        const gx = Math.round(86 + VW * 0.07), gy = Math.max(18, VH - 276), lx = gx - 18, ly = gy + 80;
        k.fillStyle = '#3a2a1e'; k.fillRect(lx, ly, 3, VH); k.fillStyle = '#c8a040'; k.fillRect(lx - 3, ly - 3, 9, 3);
        for (let q = 0; q < 30; q++) { k.fillStyle = '#f4dc98'; k.fillRect(lx - 7 - (q >> 1), ly - 33 + q, 17 + (q & ~1), 1); }
        for (let q = -18; q <= 20; q += 5) pxLine(k, lx + 1 + q * 0.4, ly - 33, lx + 1 + q, ly - 4, 1, '#e0c070');
        k.fillStyle = '#c85a5e'; k.fillRect(lx - 22, ly - 3, 47, 2); for (let q = -21; q < 24; q += 3) k.fillRect(lx + q, ly - 1, 1, 3);
        k.fillStyle = '#c8a040'; k.fillRect(lx + 10, ly - 1, 1, 14); k.fillRect(lx + 9, ly + 13, 3, 3);
        ROOM.gran = { x: gx, y: gy };
      }
    },
    yard: function () { yardLoad(); },                                      // painted by yardBuild, as soon as its parts have loaded
    fridge: function () { fridgeLoad(); },                                  // painted by fridgeBuild, as soon as its parts have loaded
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

