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
  let yardArt = null, yardDone = true, yardSpots = [], yardLeaf = null;
  const LEAF = [[122, 128], [130, 126], [140, 125], [150, 125], [158, 130], [165, 136]];   // the top edge of grass-near-2's arching blade, in that sprite's own pixels
  function yardLoad() {
    yardDone = false; if (yardArt) return;
    yardArt = {}; const add = function (n) { const im = new Image(); im.src = 'art/yard/parts/' + n + '.png'; yardArt[n] = im; };
    YARD.far.concat(YARD.near, YARD.tuft, YARD.tall, YARD.low, YARD.things, YARD.one).forEach(add); for (const n in YARD.anim) for (let f = 0; f < YARD.anim[n]; f++) add(n + '-' + f);
  }
  function yardBase() { return Math.max(VH - 118, Math.min(VH - 40, 240)); }   // where the lawn starts. On a short screen it sits lower, so the fence's top stays in view
  function yardBuild() {                                                  // once the parts are in: paint both layers
    if (yardDone || !yardArt || hills.length < 2) return;
    for (const n in yardArt) if (!yardArt[n].complete) return;
    yardDone = true; yardSpots = [];
    const A = yardArt, far = hills[0].c.getContext('2d'), near = hills[1].c.getContext('2d'), hw = hills[0].c.width, r = rngOf(4177), base = yardBase();
    const put = function (k, n, x, y) { const im = A[n]; if (im && im.naturalWidth) k.drawImage(im, Math.round(x - im.width / 2), Math.round(y - im.height)); return im; }, pick = function (a) { return a[(r() * a.length) | 0]; };
    if (A.fence.naturalWidth) for (let x = -20; x < hw; x += A.fence.width) far.drawImage(A.fence, x, base - A.fence.height + 8);
    const th = YARD.things.slice().sort(function () { return r() - 0.5; });
    for (let x = 90 + r() * 80, n = 0; x < hw - 60; x += 250 + r() * 170, n++) put(far, th[n % th.length], x, base + 4);          // garden things, well spaced
    for (let x = 30 + r() * 60; x < hw; x += 120 + r() * 140) { const n = pick(YARD.tall), im = put(far, n, x, base + 6); if (im && n !== 'tulip-red') yardSpots.push([x, base + 6 - im.height + 18]); }   // tall flowers; bees call at their heads
    for (let x = -20 + r() * 40; x < hw + 40; x += 62 + r() * 58) put(far, pick(YARD.far), x, base + 10);
    near.fillStyle = '#2a7a22'; near.fillRect(0, base + 34, hw, VH);
    for (let x = 20 + r() * 80; x < hw; x += 110 + r() * 150) put(near, pick(YARD.low), x, base + 12);
    { const lx = Math.round(VW * 0.6) + 40, im = put(near, 'grass-near-2', lx, base + 22); yardLeaf = im ? [Math.round(lx - im.width / 2), base + 22 - im.height] : null; }   // one tuft with a big arching blade always stands here: the ladybird lives on it
    for (let x = -30 + r() * 60; x < hw + 60; x += 230 + r() * 170) { if (Math.abs(x - VW * 0.6 - 40) < 150) continue; put(near, pick(YARD.near), x, base + 22); }   // well apart, so the fight is not lost in the lawn
    for (let x = -10 + r() * 30; x < hw + 40; x += 58 + r() * 50) put(near, pick(YARD.tuft), x, base + 26);
    for (let y = base + 26; y < VH + 40; y += 26) for (let x = -20 + r() * 40; x < hw + 40; x += 50 + r() * 40) put(near, pick(YARD.tuft), x, y + 30);   // undergrowth, down to the bottom of the layer
    far.fillStyle = '#3f8a4a'; far.fillRect(0, base + 4, hw, VH); for (let y = base + 30; y < VH + 60; y += 34) for (let x = -20 + r() * 40; x < hw + 40; x += 70 + r() * 50) put(far, pick(YARD.far), x, y + 40);
    far.globalCompositeOperation = 'source-atop'; far.fillStyle = 'rgba(160,205,240,0.30)'; far.fillRect(0, 0, hw, VH); far.globalCompositeOperation = 'source-over';   // a little haze pushes the far layer back
  }
  function yardFrame(n, f) { const im = yardArt && yardArt[n + '-' + f]; return im && im.complete && im.naturalWidth ? im : null; }
  function flip(im, x, y, left) { if (!left) cx.drawImage(im, Math.round(x), Math.round(y)); else { cx.save(); cx.translate(Math.round(x) + im.width, Math.round(y)); cx.scale(-1, 1); cx.drawImage(im, 0, 0); cx.restore(); } }   // sprites face right
  function drawYard(li, ox, oy) {                                         // what moves, drawn after layer li
    if (!yardArt || !yardDone) return;
    const base = yardBase();
    if (li === 0) {
      const walk = time * 9 + VW * 0.45 + 280, aspan = VW + 620, ax = aspan - (walk % aspan) - 300, am = yardFrame('ant', ((walk * 0.42) | 0) % 8);   // the ant, strolling left between the far grass and the near
      if (am) cx.drawImage(am, Math.round(ax - clamp(camX * 0.2 + 40, 0, 260)), Math.round(base + 8 - am.height - (camY - (H - VH)) * 0.2));
    } else {
      if (yardLeaf) {                                                      // the ladybird, pottering to and fro along its blade, tilted to the slope under it
        const u = 0.5 - 0.5 * Math.cos(time * 0.22), going = Math.sin(time * 0.22) > 0, f = u * (LEAF.length - 1), k = Math.min(LEAF.length - 2, f | 0), q = f - k, A0 = LEAF[k], A1 = LEAF[k + 1];
        const moving = Math.abs(Math.sin(time * 0.22)) > 0.25, lb = yardFrame('ladybird', moving ? (time * 5 | 0) & 1 : 0);
        if (lb) { cx.save(); cx.translate(Math.round(ox + yardLeaf[0] + A0[0] + (A1[0] - A0[0]) * q), Math.round(oy + yardLeaf[1] + A0[1] + (A1[1] - A0[1]) * q) + 1); cx.rotate(Math.atan2(A1[1] - A0[1], A1[0] - A0[0])); if (!going) cx.scale(-1, 1); cx.drawImage(lb, -13, -lb.height); cx.restore(); }
      }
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
    if (ok('shelf')) for (let sx = 0; sx < hw; sx += 64) near.drawImage(A.shelf, sx, floor - 2);                         // and the shelf the bowl and the big things stand on
    const room = floor - y1 - 12, side = (R - L) * 0.38;                 // what fits under the bottom shelf, and how far in from each wall the big things may come
    [[FRIDGE_LEFT, 1], [FRIDGE_RIGHT, -1]].forEach(function (S) {
      let x = S[1] > 0 ? L + 14 : R - 14, used = 0;
      S[0].forEach(function (n) {
        const im = A[n]; if (!ok(n) || im.height > room + 4 || used + im.width > side) return;
        near.drawImage(im, Math.round(S[1] > 0 ? x : x - im.width), floor - im.height); x += S[1] * (im.width + 8); used += im.width + 8;
      });
    });
  }
  // ---------- backdrop kits: the land behind the fight, painted as three distant ranges (art/<biome>/parts/far, mid, near .png: strips that
  // tile to any width), with a few tiny landmarks stood on them and some sky traffic. Biomes with strips: false keep their drawn skyline
  // rules: [layer (0 far, 1 mid, 2 near), names, shortest gap, spread, sink below the skyline, options]. options: f = frames (name-0..), fps; flat = only on level ground;
  // on = 'land' or 'water': on a panorama, stand it only where the painting is that (a lighthouse on the shore, a boat on the sea).
  // A 'visit' mover is something close to the camera that drifts through a top corner of the screen every so often (every, dur in seconds), left and right by turns.
  // movers: { n, f, fps, k: 'fly' | 'ground' | 'drift' | 'cable' | 'visit', c: how many, s: speed, y: [from, to] share of the sky, l: layer, night / day, wind, left }
  const KITS = {
    grass: { rules: [[2, ['landmark-farm', 'landmark-church'], 330, 340, 7], [2, ['landmark-windmill'], 460, 420, 6, { f: 4, fps: 5 }]],
      movers: [{ n: 'bird', f: 4, fps: 9, k: 'fly', c: 4, s: 26, y: [0.08, 0.3], day: 1 }] },
    beach: { rules: [[1, ['landmark-sailboat'], 280, 320, 18, { f: 2, fps: 1.2, on: 'water' }], [2, ['landmark-lighthouse'], 640, 420, 4, { f: 2, fps: 0.7, on: 'land' }], [2, ['landmark-huts'], 520, 420, 5, { on: 'land' }]],
      movers: [{ n: 'gull', f: 4, fps: 8, k: 'fly', c: 4, s: 22, y: [0.08, 0.32] }] },
    jungle: { rules: [[2, ['landmark-temple'], 560, 460, 8]],
      movers: [{ n: 'parrot', f: 4, fps: 9, k: 'fly', c: 3, s: 30, y: [0.1, 0.34], day: 1 }, { n: 'firefly', k: 'drift', c: 14, s: 5, y: [0.4, 0.7], night: 1 }] },
    desert: { rules: [[2, ['landmark-wagon', 'landmark-ranch'], 440, 420, 4], [2, ['landmark-windpump'], 620, 500, 4, { f: 4, fps: 6 }]],
      movers: [{ n: 'vulture', f: 4, fps: 5, k: 'fly', c: 2, s: 14, y: [0.06, 0.22], day: 1 }] },   // the tumbleweeds blow along the battlefield itself now (16c-tumbleweeds.js)
    snow: { rules: [[2, ['landmark-church-snow', 'landmark-igloo'], 460, 420, 5], [2, ['landmark-cabin'], 540, 420, 5, { f: 3, fps: 3 }]],
      movers: [{ n: 'snow-bird', f: 4, fps: 9, k: 'fly', c: 3, s: 24, y: [0.1, 0.32], day: 1 }] },
    mountain: { rules: [[2, ['landmark-chalet'], 520, 420, 5], [1, ['landmark-summit-cross'], 700, 500, 1]],
      movers: [{ n: 'eagle', f: 4, fps: 5, k: 'fly', c: 2, s: 18, y: [0.06, 0.24], day: 1 }, { n: 'landmark-gondola', k: 'cable', c: 2, s: 7, l: 2 }] },
    mars: { rules: [[2, ['landmark-outpost'], 560, 420, 4, { f: 2, fps: 1 }], [2, ['landmark-rover', 'landmark-dish'], 440, 420, 3]],
      movers: [{ n: 'dust-devil', f: 4, fps: 8, k: 'ground', c: 1, s: 10, l: 2, wind: 1 }, { n: 'satellite', k: 'fly', c: 1, s: 16, y: [0.06, 0.1] }] },
    moon: { rules: [[2, ['landmark-lander', 'landmark-flag'], 500, 420, 3], [2, ['landmark-buggy'], 620, 500, 3]],
      movers: [{ n: 'astronaut', f: 4, fps: 3, k: 'ground', c: 1, s: 4, l: 2 }, { n: 'satellite-moon', k: 'fly', c: 1, s: 14, y: [0.08, 0.14] }, { n: 'comet', v: 4, k: 'fly', c: 1, s: 130, y: [0.04, 0.3] }] },
    city: { strips: false, movers: [{ n: 'blimp', k: 'fly', c: 1, s: 6, y: [0.1, 0.16] }, { n: 'helicopter', f: 2, fps: 14, k: 'fly', c: 1, s: 34, y: [0.14, 0.3] }, { n: 'pigeon', f: 4, fps: 10, k: 'fly', c: 4, s: 28, y: [0.2, 0.42], day: 1 }, { n: 'plane', k: 'fly', c: 1, s: 50, y: [0.05, 0.1] }] },
    station: { strips: false, movers: [{ n: 'shuttle-fly', k: 'fly', c: 1, s: 30, y: [0.12, 0.3] }, { n: 'astronaut-eva', f: 2, fps: 1, k: 'fly', c: 1, s: 4, y: [0.3, 0.4] }, { n: 'cargo-drone', f: 2, fps: 6, k: 'fly', c: 2, s: 18, y: [0.2, 0.44] }, { n: 'comet', v: 4, k: 'fly', c: 1, s: 120, y: [0.03, 0.2] }, { n: 'astronaut-close-0', k: 'visit', every: 58, dur: 30 }] }
  };
  const STRIPS = ['far', 'mid', 'near'], STRIP_PAR = [0.07, 0.15, 0.25];
  // Better than the strips, where a biome has them: two wide panoramas (art/<biome>/pano/far.png and near.png, see
  // art/_kits/BRIEF-panoramas.md), neither tiled. A screen's width of each is shown, from a place picked afresh each round, the near
  // one in front and painted right down to the bottom of the screen; they slide apart a little as the view moves.
  const PANOS = ['far', 'near'], PANO_PAR = [0.07, 0.2], PANO_LIFT = [40, 0];
  const kitArt = {}; let kit = null, kitDone = true, kitAnims = [];
  function kitKey() { return ENV.b.like || ENV.key; }
  function kitLoad() {                                                    // called whenever the backdrop is rebuilt
    kit = KITS[kitKey()] || null; kitDone = !kit; kitAnims = []; if (!kit) return;
    const key = kitKey(); if (kitArt[key]) return;
    const A = kitArt[key] = {}, add = function (n) { if (A[n]) return; const im = new Image(); im.src = 'art/' + key + '/parts/' + n + '.png'; A[n] = im; };
    if (kit.strips !== false) { PANOS.forEach(function (n) { const im = new Image(); im.src = 'art/' + key + '/pano/' + n + '.png'; A['pano-' + n] = im; }); }   // ground: the land carrying on below the near range, down the screen (optional)
    (kit.rules || []).forEach(function (R) { const o = R[5] || {}; R[1].forEach(function (n) { if (o.f) for (let f = 0; f < o.f; f++) add(n + '-' + f); else add(n); }); });
    (kit.movers || []).forEach(function (m) { if (m.f || m.v) for (let f = 0; f < (m.f || m.v); f++) add(m.n + '-' + f); else add(m.n); });   // f: frames of one animation; v: variants, one picked for each pass
  }
  function kitTint() {                                                    // the kits are painted for daylight: this is what the hour and the weather do to them
    const sk = ENV.sky; return sk === 'night' || sk === 'marsnight' ? 'rgba(10,14,44,0.62)' : sk === 'storm' ? 'rgba(34,40,54,0.5)' : sk === 'dusk' ? 'rgba(74,40,92,0.36)' : sk === 'dawn' ? 'rgba(150,90,96,0.2)' : null;
  }
  function kitWash(g, w, h, tint) { if (!tint) return; g.globalCompositeOperation = 'source-atop'; g.fillStyle = tint; g.fillRect(0, 0, w, h); g.globalCompositeOperation = 'source-over'; }
  function kitBuild() {                                                   // once the parts are in: lay the ranges out, lowest and nearest last, and stand the landmarks on them
    if (kitDone || !kit || hills.length < 2) return;
    const A = kitArt[kitKey()]; for (const n in A) if (!A[n].complete) return;
    kitDone = true; kitAnims = [];
    const r = rngOf(9001 + kitKey().length * 37), tint = kitTint(), hw = VW + 260;
    if (kit.strips !== false && PANOS.every(function (n) { return A['pano-' + n].naturalWidth > 0; })) {
      if (!ENV.pano) ENV.pano = [Math.random(), Math.random()];           // where along each panorama this round looks: kept for the round, so a resize does not jump it
      hills = PANOS.map(function (n, li) {
        const im = A['pano-' + n], c = document.createElement('canvas'), k = c.getContext('2d'), top = VH - PANO_LIFT[li] - im.height; c.width = hw; c.height = VH; k.imageSmoothingEnabled = false;
        const wide = im.width >= hw, off = wide ? Math.floor(ENV.pano[li] * (im.width - hw)) : 0, sc = wide ? 1 : hw / im.width;   // a screen wider than the painting (not expected) stretches it
        if (wide) k.drawImage(im, off, 0, hw, im.height, 0, top, hw, im.height); else k.drawImage(im, 0, top, hw, im.height);
        const probe = document.createElement('canvas'); probe.width = im.width; probe.height = im.height; const pk = probe.getContext('2d'); pk.drawImage(im, 0, 0);
        const px = pk.getImageData(0, 0, im.width, im.height).data, b = ((im.height - 1) * im.width + (im.width >> 1)) * 4;
        k.fillStyle = 'rgb(' + px[b] + ',' + px[b + 1] + ',' + px[b + 2] + ')'; k.fillRect(0, top + im.height, hw, VH);   // under the far one, where the near one covers it anyway
        const tops = new Int16Array(hw); for (let x = 0; x < hw; x++) { const sx = Math.min(im.width - 1, off + Math.floor(x / sc)); let y = 0; while (y < im.height && px[(y * im.width + sx) * 4 + 3] < 128) y++; tops[x] = top + y; }
        return { c: c, par: PANO_PAR[li], top: tops };
      });
    } else if (kit.strips !== false && STRIPS.every(function (n) { return A[n] && A[n].naturalWidth > 0; })) {   // the older tiled strips: no biome ships them now
      // the nearest ridge shows a little above the battlefield; the others step up behind it. On a tall screen they stay low and the rest is sky
      const step = clamp(Math.round(VH * 0.16), 36, 70), nearTop = Math.round(Math.max(VH * 0.56, VH - 215));
      hills = STRIPS.map(function (n, li) {
        const im = A[n], c = document.createElement('canvas'), k = c.getContext('2d'), top = nearTop - (2 - li) * step; c.width = hw; c.height = VH;
        const probe = document.createElement('canvas'); probe.width = im.width; probe.height = im.height; const pk = probe.getContext('2d'); pk.drawImage(im, 0, 0);
        const px = pk.getImageData(0, 0, im.width, im.height).data, sky = new Int16Array(im.width), b = (im.height - 1) * im.width * 4;
        for (let x = 0; x < im.width; x++) { let y = 0; while (y < im.height && px[(y * im.width + x) * 4 + 3] < 128) y++; sky[x] = y; }
        for (let x = -((li * 211) % im.width); x < hw; x += im.width) k.drawImage(im, x, top);                 // each range starts its repeat somewhere different
        k.fillStyle = 'rgb(' + px[b] + ',' + px[b + 1] + ',' + px[b + 2] + ')'; k.fillRect(0, top + im.height, hw, VH);   // and its ground carries on down, for when the view climbs
        const gr = A.ground;                                             // under the nearest range, the painted ground between it and the fight, so a crater shows land and not a blank
        if (li === 2 && gr && gr.naturalWidth) {
          const flat = function (d, w, y, c) { for (let x = 0; x < w; x += 6) { const q = (y * w + x) * 4; if (Math.abs(d[q] - c[0]) + Math.abs(d[q + 1] - c[1]) + Math.abs(d[q + 2] - c[2]) > 9) return false; } return true; };
          const gp = document.createElement('canvas'); gp.width = gr.width; gp.height = gr.height; const gk = gp.getContext('2d'); gk.drawImage(gr, 0, 0); const gd = gk.getImageData(0, 0, gr.width, gr.height).data, gb = (gr.height - 1) * gr.width * 4;
          let nf = im.height; while (nf > 20 && flat(px, im.width, nf - 1, [px[b], px[b + 1], px[b + 2]])) nf--;        // where the range's own painting stops and its flat footing begins
          let gf = 0; while (gf < gr.height - 20 && flat(gd, gr.width, gf, [gd[0], gd[1], gd[2]])) gf++;                // and how much flat lead-in the ground strip has
          const gy = top + nf - gf;                                        // so the two paintings meet, with no blank band between
          for (let x = -((5 * 97) % gr.width); x < hw; x += gr.width) k.drawImage(gr, x, gy, gr.width, gr.height);
          for (let x = -((li * 211) % im.width); x < hw; x += im.width) k.drawImage(im, 0, 0, im.width, nf, x, top, im.width, nf);   // the range again over the join, down to where it stops
          k.fillStyle = 'rgb(' + gd[gb] + ',' + gd[gb + 1] + ',' + gd[gb + 2] + ')'; k.fillRect(0, gy + gr.height, hw, VH);
        }
        const tops = new Int16Array(hw); for (let x = 0; x < hw; x++) tops[x] = top + sky[(((x + (li * 211) % im.width) % im.width) + im.width) % im.width];
        return { c: c, par: STRIP_PAR[li], top: tops };
      });
    }
    // Landmarks. On the strips they stand on a range's skyline. On the panoramas they stand down in the nearer country instead (how far
    // down, and how small, by how near the rule says they are), and are washed with the colour of the land they stand on, so they sit
    // in the haze with it and do not look pasted on.
    const pano = hills.length === 2 && A['pano-far'] && A['pano-far'].naturalWidth > 0;
    (kit.rules || []).forEach(function (R) {
      const li = pano ? (R[0] === 0 ? 0 : 1) : Math.min(R[0], hills.length - 1), h = hills[li], k = h.c.getContext('2d'), o = R[5] || {};
      for (let x = 40 + r() * (R[2] + R[3]) * 0.6, q = (r() * 9) | 0; x < hw - 20; x += R[2] + r() * R[3], q++) {
        const n = R[1][q % R[1].length], im = A[o.f ? n + '-0' : n]; if (!im || !im.naturalWidth) continue;
        const xi = clamp(Math.round(x), 0, hw - 1); let y0 = Math.max(h.top[clamp(xi - (im.width >> 2), 0, hw - 1)], h.top[clamp(xi + (im.width >> 2), 0, hw - 1)]);
        if (!pano && o.flat && Math.abs(h.top[clamp(xi - (im.width >> 1), 0, hw - 1)] - h.top[clamp(xi + (im.width >> 1), 0, hw - 1)]) > 6) continue;
        let drop = pano ? (R[0] === 2 ? 66 + r() * 44 : R[0] === 1 ? 36 + r() * 22 : 14 + r() * 8) : R[4];
        if (pano && o.on) {                                                // look down this column, and those nearby, for a stretch of the right kind to stand on
          if (!h.px) h.px = k.getImageData(0, 0, hw, VH).data;
          const wet = function (cx2, cy2) { const q = (cy2 * hw + cx2) * 4, rr = h.px[q], gg = h.px[q + 1], bb = h.px[q + 2]; return bb > rr + 18 && gg > rr; };
          let found = null;
          for (let t = 0; t < 13 && !found; t++) {
            const cx2 = clamp(xi + (t ? (t & 1 ? 1 : -1) * ((t + 1) >> 1) * 22 : 0), 4, hw - 5); let run = 0;
            for (let cy2 = Math.min(VH - 2, h.top[cx2] + 6), end = Math.min(VH - 8, h.top[cx2] + 150); cy2 < end; cy2++) {
              const ok = (wet(cx2, cy2) && wet(cx2 - 4, cy2) && wet(cx2 + 4, cy2)) === (o.on === 'water') && (o.on === 'water' || (!wet(cx2 - 4, cy2) && !wet(cx2 + 4, cy2)));
              run = ok ? run + 1 : 0; if (run >= (o.on === 'water' ? 10 : 7)) { found = [cx2, cy2 - (o.on === 'water' ? 3 : 2)]; break; }
            }
          }
          if (!found) continue;                                            // nowhere suitable near here: leave it out
          x = found[0]; y0 = h.top[found[0]]; drop = found[1] - y0;
        }
        const z = pano ? (o.z ? o.z * 0.8 : 1) * (R[0] === 2 ? 0.68 : R[0] === 1 ? 0.48 : 0.34) : o.z || (li < 2 ? 0.7 : 0.85), w = Math.max(3, Math.round(im.width * z)), hh = Math.max(3, Math.round(im.height * z)), px = Math.round(x - w / 2), py = Math.round(y0 + drop - hh);   // the farther off, the smaller
        let hz = null; if (pano) { const sp = k.getImageData(clamp(px + (w >> 1), 0, hw - 1), clamp(py + hh + 2, 0, VH - 1), 1, 1).data; if (sp[3] > 0) hz = 'rgba(' + sp[0] + ',' + sp[1] + ',' + sp[2] + ',' + (R[0] === 2 ? 0.32 : R[0] === 1 ? 0.45 : 0.58) + ')'; }
        k.imageSmoothingEnabled = false;
        const paint = function (src, wash) { const c = document.createElement('canvas'), g = c.getContext('2d'); c.width = w; c.height = hh; g.imageSmoothingEnabled = false; if (src && src.naturalWidth) g.drawImage(src, 0, 0, w, hh); kitWash(g, w, hh, hz); if (wash) kitWash(g, w, hh, tint); return c; };
        if (o.f) { const fr = []; for (let f = 0; f < o.f; f++) fr.push(paint(A[n + '-' + f], true)); kitAnims.push({ fr: fr, fps: o.fps || 6, x: px, y: py, l: li, ph: r() * 9 }); }
        else if (pano) { k.fillStyle = 'rgba(20,24,30,0.22)'; k.fillRect(px + 1, py + hh - 1, w - 2, 2); k.drawImage(paint(im, false), px, py); }   // a little shadow where it meets the ground
        else k.drawImage(im, px, py, w, hh);
      }
    });
    if (kit.movers) kit.movers.forEach(function (m) { if (m.k === 'cable') { const h = hills[Math.min(m.l, hills.length - 1)], k = h.c.getContext('2d'); let y = VH, xp = 0; for (let x = 0; x < hw; x += 8) if (h.top[x] < y) { y = h.top[x]; xp = x; }
      const span = Math.round(hw * 0.42), side = xp - span < 8 ? 1 : xp + span > hw - 8 ? -1 : Math.random() < 0.5 ? 1 : -1, xv = clamp(xp + side * span, 4, hw - 5);   // from a station down in the valley, to one side or the other, up to the highest summit
      m.x0 = Math.min(xp, xv); m.x1 = Math.max(xp, xv); m.y0 = (m.x0 === xp ? y : Math.max(y + 64, h.top[xv])) - 10; m.y1 = (m.x1 === xp ? y : Math.max(y + 64, h.top[xv])) - 10; m.sag = (m.x1 - m.x0) * 0.035;
      k.fillStyle = '#3a3e4c'; for (let x = m.x0; x <= m.x1; x++) k.fillRect(x, Math.round(cableY(m, x)), 1, 1);
      k.fillRect(m.x0 - 1, Math.round(m.y0), 2, 12); k.fillRect(m.x1 - 1, Math.round(m.y1), 2, 12); } });   // the cable the gondolas ride: it climbs to the summit and hangs in a shallow curve, with a mast at each end
    if (kit.strips !== false) hills.forEach(function (h) { kitWash(h.c.getContext('2d'), hw, VH, tint); });
  }
  function cableY(m, x) { const u = (x - m.x0) / Math.max(1, m.x1 - m.x0); return m.y0 + (m.y1 - m.y0) * u + m.sag * 4 * u * (1 - u); }   // a straight run from station to station, plus the sag of its own weight
  function drawKit(li, ox, oy) {                                          // what moves, drawn after layer li
    if (!kit || !kitDone) return;
    const A = kitArt[kitKey()], dark = ENV.time === 'night', last = hills.length - 1, frame = function (m, t) { const im = A[m.f ? m.n + '-' + (((t * (m.fps || 6)) | 0) % m.f) : m.n]; return im && im.naturalWidth ? im : null; };
    for (let i = 0; i < kitAnims.length; i++) { const a = kitAnims[i]; if (a.l === li) cx.drawImage(a.fr[(((time + a.ph) * a.fps) | 0) % a.fr.length], ox + a.x, oy + a.y); }
    if (!kit.movers) return;
    const tint = kitTint(), shade = function (im, m) {                   // by night or in a storm a mover is darkened like the ranges, not faded: a see-through helicopter looks like a ghost
      if (!tint || m.night) return im; const c = im._sh || (im._sh = {}); if (!c[tint]) { const k = document.createElement('canvas'); k.width = im.width; k.height = im.height; const g = k.getContext('2d'); g.drawImage(im, 0, 0); kitWash(g, k.width, k.height, tint); c[tint] = k; } return c[tint]; };
    kit.movers.forEach(function (m, mi) {
      if ((m.night && !dark) || (m.day && dark)) return;
      const ml = m.k === 'ground' || m.k === 'cable' ? Math.min(m.l || 0, last) : last; if (ml !== li) return;
      for (let q = 0; q < (m.c || 1); q++) {
        const seed = mi * 7.31 + q * 3.17, pass = m.v ? Math.floor((time * m.s * (0.8 + (q % 3) * 0.2) + seed * 97) / (VW + 240 + (m.s > 60 ? 1400 : 0))) : 0, vi = m.v ? A[m.n + '-' + ((pass * 7 + mi) % m.v)] : null, im0 = m.v ? (vi && vi.naturalWidth ? vi : null) : frame(m, time + seed); if (!im0) continue; const im = shade(im0, m);   // a mover with variants (the comets) is a different one each time it crosses
        if (m.k === 'visit') {                                              // in at the side, across the corner and out over the top, turning slowly as it goes
          const cyc = m.every || 60, tt = time + 20 + seed * 9, p = (tt % cyc) / (m.dur || 28); if (p >= 1) continue;
          const pass = Math.floor(tt / cyc), left = pass & 1, w = im.width, hh = im.height, e = p * p * (3 - 2 * p), xin = -w * 0.5 + (VW * 0.17 + w) * Math.sin(p * Math.PI * 0.62), yy = VH * 0.22 - (VH * 0.22 + hh) * e;
          const h1 = Math.sin(pass * 127.1 + 3.3) * 43758.5453, h2 = Math.sin(pass * 311.7 + 1.7) * 43758.5453, r1 = h1 - Math.floor(h1), r2 = h2 - Math.floor(h2);   // each pass tumbles its own way: either direction, a third of a turn to a full turn, from any angle
          cx.save(); cx.translate(left ? xin : VW - xin, yy + hh / 2); cx.rotate(r1 * 6.283 + (r2 < 0.5 ? -1 : 1) * (0.33 + r2 * 1.3) * 6.283 * p); cx.imageSmoothingEnabled = true; cx.drawImage(im, -w / 2, -hh / 2); cx.restore(); cx.imageSmoothingEnabled = false;   // smoothed for this one drawing: turned pixel by pixel it shimmers
          continue;
        }
        if (m.k === 'fly') {
          const left = (q + mi + pass) & 1, span = VW + 240 + (m.s > 60 ? 1400 : 0), t = (time * m.s * (0.8 + (q % 3) * 0.2) + seed * 97) % span, x = (left ? span - t : t) - 120, yb = hills[0].top[0] * (m.y[0] + (m.y[1] - m.y[0]) * ((seed * 0.37) % 1)) / 0.44;
          flip(im, x, Math.min(yb, VH * 0.6) + Math.sin(time * 0.7 + seed) * 8 + (m.s > 60 ? t * 0.12 : 0) + oy * 0.5, left);
        } else if (m.k === 'ground' || m.k === 'cable') {
          const h = hills[ml], hw = h.c.width, dir = m.wind ? (wind < 0 ? -1 : 1) : (q & 1 ? -1 : 1), sp = m.s * (m.wind ? 0.5 + Math.abs(wind) * 0.06 : 1), cs = m.k === 'cable' ? m.x1 - m.x0 : hw, xx = (m.k === 'cable' ? m.x0 : 0) + (((seed * 211 + time * sp * dir) % cs) + cs) % cs, gy = m.k === 'cable' ? cableY(m, xx) + im.height - 2 : h.top[xx | 0] + 3;
          flip(im, ox + xx - im.width / 2, oy + gy - im.height, m.left ? dir > 0 : dir < 0);
        } else {
          const x = (((seed * 173 + time * m.s * (q & 1 ? 1 : -0.6)) % (VW + 40)) + VW + 40) % (VW + 40) - 20, y = hills[last].top[0] - 80 + ((seed * 0.61) % 1) * 120 + Math.sin(time * 0.8 + seed) * 10;   // low, among the nearer ranges
          if (Math.sin(time * 1.3 + seed * 2) > -0.3) cx.drawImage(im, Math.round(x), Math.round(y + oy));
        }
      }
    });
    cx.globalAlpha = 1;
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
        ROOM.clock = { x: Math.round(40 + VW * 0.78) - 50, y: Math.max(16, VH - 352) };                     // the grandfather clock stands here (drawRoom)
      } else {                                                            // nearer: a standard lamp, and where granny's recliner goes (drawRoom)
        const gx = Math.round(86 + VW * 0.07), gy = Math.max(18, VH - 276), lx = gx - 18, ly = gy + 80;
        k.fillStyle = '#3a2a1e'; k.fillRect(lx, ly, 3, VH); k.fillStyle = '#c8a040'; k.fillRect(lx - 3, ly - 3, 9, 3);
        for (let q = 0; q < 30; q++) { k.fillStyle = '#f4dc98'; k.fillRect(lx - 7 - (q >> 1), ly - 33 + q, 17 + (q & ~1), 1); }
        for (let q = -18; q <= 20; q += 5) pxLine(k, lx + 1 + q * 0.4, ly - 33, lx + 1 + q, ly - 4, 1, '#e0c070');
        k.fillStyle = '#c85a5e'; k.fillRect(lx - 22, ly - 3, 47, 2); for (let q = -21; q < 24; q += 3) k.fillRect(lx + q, ly - 1, 1, 3);
        k.fillStyle = '#c8a040'; k.fillRect(lx + 10, ly - 1, 1, 14); k.fillRect(lx + 9, ly + 13, 3, 3);
        { const fy = gy + 220; k.fillStyle = '#7a5334'; k.fillRect(0, fy, hw, VH); k.fillStyle = '#9a6c44'; k.fillRect(0, fy, hw, 2); k.fillStyle = '#5e3e26'; for (let y = fy + 9; y < VH + 20; y += 9) k.fillRect(0, y, hw, 1); for (let x = 20; x < hw; x += 46) for (let y = fy + ((x / 46) & 1 ? 2 : 11); y < VH; y += 18) k.fillRect(x, y, 1, 8);   // the floor she and the clock stand on, seen when the view climbs
          k.fillStyle = '#7c3238'; k.fillRect(gx - 30, fy + 3, 270, 7); k.fillStyle = '#c8a040'; k.fillRect(gx - 30, fy + 3, 270, 1); k.fillRect(gx - 30, fy + 9, 270, 1); }                                   // and the edge of her rug
        ROOM.gran = { x: gx, y: gy };
      }
    },
    yard: function () { yardLoad(); },                                      // painted by yardBuild, as soon as its parts have loaded
    fridge: function () { fridgeLoad(); },                                  // painted by fridgeBuild, as soon as its parts have loaded
    city: function (k, hw, li, r, L, tops) {                                    // a skyline: towers with setbacks, masts, water tanks and lit windows
      const night = ENV.time === 'night' ? 0.45 : ENV.time === 'dusk' || ENV.sky === 'storm' ? 0.28 : ENV.time === 'dawn' ? 0.1 : 0, lit = '#ffd97a', dark = shadeHex(L[0], 0.8);
      let x = -4;
      while (x < hw) {
        const w = (li ? 22 : 14) + (r() * (li ? 40 : 30) | 0), tall = r() < 0.22, t = Math.round(VH * ((li ? 0.62 : 0.48) - r() * (tall ? 0.34 : 0.16)));
        k.fillStyle = L[0]; k.fillRect(x, t, w, VH - t); k.fillStyle = L[1]; k.fillRect(x, t, w, 1); k.fillRect(x, t, 1, VH - t);
        for (let q = Math.max(0, x); q < Math.min(hw, x + w); q++) tops[q] = t;
        const kind = r();
        if (kind < 0.25 && w > 16) { const sw = w - 8 - (r() * 6 | 0), sh = 6 + (r() * 16 | 0); k.fillStyle = L[0]; k.fillRect(x + ((w - sw) >> 1), t - sh, sw, sh); k.fillStyle = L[1]; k.fillRect(x + ((w - sw) >> 1), t - sh, sw, 1); if (tall) { k.fillRect(x + (w >> 1), t - sh - 14, 1, 14); k.fillStyle = '#e0524a'; k.fillRect(x + (w >> 1), t - sh - 14, 1, 1); } }
        else if (kind < 0.4) { k.fillStyle = L[1]; k.fillRect(x + 3 + (r() * (w - 6) | 0), t - 9 - (r() * 10 | 0), 1, 20); }
        else if (kind < 0.52 && w > 14) { const tx = x + 3 + (r() * (w - 12) | 0); k.fillStyle = dark; k.fillRect(tx, t - 7, 7, 5); k.fillRect(tx + 1, t - 2, 1, 2); k.fillRect(tx + 5, t - 2, 1, 2); k.fillStyle = L[1]; k.fillRect(tx, t - 8, 7, 1); }
        const gx = li ? 5 : 4, gy = li ? 6 : 5;
        for (let wy = t + 4; wy < VH; wy += gy) for (let wx = x + 3; wx < x + w - 3; wx += gx) { k.fillStyle = r() < night ? lit : dark; k.fillRect(wx, wy, li ? 3 : 2, li ? 3 : 2); }
        x += w + (r() < 0.2 ? 2 + (r() * 8 | 0) : 0);
      }
    },
    orbit: function (k, hw, li, r, L, tops) {                                   // the rest of the station: towers, masts and lit ports against the Earth
      let x = 0, top = Math.round(VH * (li ? 0.84 : 0.72));
      while (x < hw) {
        const w = 12 + (r() * (li ? 46 : 30) | 0), t = Math.round(top + (r() - 0.5) * VH * (li ? 0.12 : 0.16));
        k.fillStyle = L[0]; k.fillRect(x, t, w, VH - t); k.fillStyle = L[1]; k.fillRect(x, t, w, 1); k.fillRect(x, t, 1, VH - t);
        for (let q = Math.max(0, x); q < Math.min(hw, x + w); q++) tops[q] = t;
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
    if (K.limb) {                                                         // low orbit: the Earth fills the lower sky. Painted straight into the sky's pixels, shaded smoothly and dithered down
      const R = VW * 0.95, ex = VW * 0.5, ey = VH * 0.4 + R, y0 = Math.max(0, Math.floor(VH * 0.4) - 12), ib = new Uint32Array(c.getImageData(0, 0, VW, VH).data.buffer), im2 = c.getImageData(0, 0, VW, VH), ob = new Uint32Array(im2.data.buffer);
      const mix = function (A, B2, t) { t = clamp(t, 0, 1); return [A[0] + (B2[0] - A[0]) * t, A[1] + (B2[1] - A[1]) * t, A[2] + (B2[2] - A[2]) * t]; };
      const fb = function (x, y) { return vnoise(x, y) * 0.5 + vnoise(x * 2.03 + 7, y * 2.03 + 3) * 0.25 + vnoise(x * 4.1 + 13, y * 4.1 + 9) * 0.13 + vnoise(x * 8.3 + 5, y * 8.3 + 21) * 0.08 + vnoise(x * 16.7 + 31, y * 16.7 + 2) * 0.04; };
      const DEEP = [8, 32, 96], SEA = [22, 84, 170], SHAL = [70, 168, 214], GRN = [52, 118, 60], FOR = [30, 84, 52], SAND = [196, 168, 104], ROCKC = [128, 104, 80], SNOW = [240, 246, 255], HAZE = [130, 200, 255], NIGHT = [5, 9, 24];
      for (let y = y0; y < VH; y++) for (let x = 0; x < VW; x++) {
        const dx = x - ex, dy = y - ey, d = Math.sqrt(dx * dx + dy * dy), o = y * VW + x, bay = (BAYER[(x & 3) + (y & 3) * 4] + 0.5) / 16;
        if (d > R) {                                                      // the glow of the air above the limb, thinning into space
          const g = 1 - (d - R) / 11, lt = clamp(0.95 - dx / VW * 1.1, 0.12, 1); if (g <= 0) continue;
          if (g * g * lt > bay * 0.9) ob[o] = abgr(g > 0.8 ? '#bfe6ff' : g > 0.5 ? '#5aa8ff' : '#2456c8'); continue;
        }
        const e = 1 - d / R, v = Math.sqrt(2 * e + e * e), u = Math.atan2(dx, -dy);   // v: how far round the globe from the horizon, so the land bunches up toward the limb as it should
        const tx = u * 9 + 3.7, ty = v * 13 + 1.3, wx = tx + (fb(tx * 0.7 + 9, ty * 0.7) - 0.5) * 1.6, wy = ty + (fb(tx * 0.7, ty * 0.7 + 4) - 0.5) * 1.6;
        const land = fb(wx * 0.55, wy * 0.55), rough = fb(wx * 2.2 + 40, wy * 2.2), dry = fb(wx * 0.4 + 17, wy * 0.4 + 8);
        let col;
        if (land > 0.53) {                                                // land: forest and grass, desert where it is dry, rock and snow on the heights
          const h = (land - 0.53) / 0.2; col = mix(GRN, FOR, rough * 1.6 - 0.3);
          col = mix(col, SAND, (dry - 0.5) * 7); col = mix(col, ROCKC, (h - 0.45) * 3 + (rough - 0.5) * 1.5); col = mix(col, SNOW, (h - 0.85) * 6 + (rough - 0.5));
          col = mix(col, [0, 0, 0], (fb(wx * 3 + 0.25, wy * 3 + 0.25) - rough) * 1.8);          // relief: slopes facing away from the sun
        } else { const dp = (0.53 - land) / 0.2; col = mix(SHAL, SEA, dp * 3.2); col = mix(col, DEEP, dp * 1.4 - 0.5 + (rough - 0.5) * 0.3); }
        const cl = fb(wx * 0.9 + 60 + fb(wy * 0.5, wx * 0.5) * 2.2, wy * 1.5 + 20), cs = fb((wx + 0.22) * 0.9 + 60 + fb((wy + 0.14) * 0.5, (wx + 0.22) * 0.5) * 2.2, (wy + 0.14) * 1.5 + 20);
        col = mix(col, [0, 0, 0], (cs - 0.55) * 4 * 0.45);                   // cloud shadow, thrown down-sun
        col = mix(col, [255, 255, 255], (cl - 0.54) * 7);
        const lt = clamp(0.95 - dx / VW * 1.1 + (v - 0.3) * 0.15, 0, 1);  // the sun is off to the upper left; night comes on at the far right
        const city = land > 0.53 && lt < 0.22 && vnoise(x * 0.9, y * 0.9) > 0.8 && rough > 0.5;
        col = mix(NIGHT, col, (lt - 0.12) * 2.6); col = mix(col, [255, 250, 235], Math.pow(clamp(1 - Math.hypot(dx / VW + 0.22, v - 0.42) * 2.6, 0, 1), 3) * (land > 0.53 ? 0.1 : 0.4));   // and glints off the sea
        col = mix(col, HAZE, Math.pow(1 - clamp(v / 0.5, 0, 1), 2.4) * 0.85 * clamp(lt * 1.6, 0.15, 1));          // air piles up toward the horizon
        if (city) col = [255, 210, 122];
        const q = function (n) { const s = 20, f = n / s, k = Math.floor(f); return Math.min(255, (f - k > bay ? k + 1 : k) * s); };
        ob[o] = 0xff000000 | q(col[2]) << 16 | q(col[1]) << 8 | q(col[0]);
      }
      c.putImageData(im2, 0, 0);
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
      const tops = new Int16Array(hw).fill(Math.round(VH * (li ? 0.66 : 0.52)));   // where the ground of this layer is, column by column: kit sprites stand on it
      if (K.scene || B.scene) { SCENES[K.scene || B.scene](hc.getContext('2d'), hw, li, r, L, tops); hills.push({ c: hc, par: L[4], top: tops, col: L[0] }); return; }
      const k = hc.getContext('2d'), ph = [r() * 9, r() * 9, r() * 9], amp = B.peaks ? 1.7 : B.soft === 2 ? 0.35 : B.sea ? 0.3 : 1;
      if (B.sea && li === 1) { k.fillStyle = shadeHex(B.water, 0.8); k.fillRect(0, Math.round(VH * 0.6), hw, VH); k.fillStyle = B.foam; for (let x = 0; x < hw; x += 9) k.fillRect(x + (x * 7) % 5, Math.round(VH * 0.6) + (x * 3) % 14, 4, 1); }
      for (let x = 0; x < hw; x++) {
        let n = Math.sin(x * L[3] + ph[0]) * 0.5 + Math.sin(x * L[3] * 2.7 + ph[1]) * 0.28 + Math.sin(x * L[3] * 6.1 + ph[2]) * 0.12;
        if (B.peaks) n = n * 0.6 + Math.abs(Math.sin(x * L[3] * 3.3 + ph[1])) * 0.55 - 0.45;   // sharp summits
        if (B.mesa) n = Math.round((Math.sin(x * L[3] + ph[0]) * 0.5 + Math.sin(x * L[3] * 2.7 + ph[1]) * 0.28) * 2.5) / 2.5;   // flat-topped mesas
        if (B.bumpy) n -= Math.abs(Math.sin(x * 0.35 + li)) * 0.06 + Math.abs(Math.sin(x * 0.13 + ph[2])) * 0.05;
        const jag = B.soft === 2 || B.mesa || B.smooth ? 0 : ((x * 7 + li * 13) % 11 < 3 ? 1 : 0) + ((x >> 2) % 3 === 0 ? 1 : 0);
        const top = Math.round(VH * (L[2] + (B.sea ? 0.12 : 0)) + n * VH * 0.13 * amp + jag);
        if (B.sea && li === 1) { tops[x] = Math.round(VH * 0.6); continue; }
        tops[x] = top;
        k.fillStyle = L[0]; k.fillRect(x, top, 1, VH - top);
        k.fillStyle = B.rim || L[1]; k.fillRect(x, top, 1, 2 + ((x * 5) % 7 < 2 ? 3 : 0));   // rim light, or snow on the tops
      }
      if (K.fade && li === 1) { k.globalCompositeOperation = 'source-atop'; const y0 = Math.round(VH * 0.5), n = 10, sh = Math.ceil((VH - y0) / n); for (let q = 1; q <= n; q++) { k.fillStyle = 'rgba(0,0,0,' + (K.fade * q / n).toFixed(3) + ')'; k.fillRect(0, y0 + (q - 1) * sh, hw, sh); } }   // darkens toward the bottom, so a hole reads as depth
      hills.push({ c: hc, par: L[4], top: tops, col: L[0] });
    });
    kitLoad();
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

