  // ---------- drawing ----------
  const planeSpr = {};
  const heliSpr = {};
  function heliSprite(dir) {
    if (heliSpr[dir]) return heliSpr[dir];
    const rows = ['........................', '............oo..........', 'o.........ooMMooo.......', 'oo......ooMMMMCCCo......', 'oMoooooooMMMMMMCCCo.....', '.ooddddddMMMMMMMMMo.....', '.......ooMMMMMMMoo......', '.........oodddoo..o.....', '........oooooooooo......'];
    const c = document.createElement('canvas'); c.width = 24; c.height = 9; const k = c.getContext('2d'), col = { o: '#141226', M: '#6f8a5a', d: '#4a5c40', C: '#4ff0ff' };
    rows.forEach(function (r, y) { for (let x = 0; x < r.length; x++) if (r[x] !== '.') { k.fillStyle = col[r[x]]; k.fillRect(dir > 0 ? x : 23 - x, y, 1, 1); } });
    return (heliSpr[dir] = c);
  }
  function planeSprite(dir) {
    if (planeSpr[dir]) return planeSpr[dir];
    const rows = ['..o.....................', '.oMo.........oo.........', '.oMMo.......oMMoo.......', '.oMMMoooooooMMMCCooo....', 'oLMMMMMMMMMMMMMMMMMMoo..', '.ooMMMdddddMMMMMMMMMMMo.', '...oooooddddooooooooooo.', '........oooo............'];
    const c = document.createElement('canvas'); c.width = 24; c.height = 8; const k = c.getContext('2d'), col = { o: '#141226', M: '#9aa3b4', L: '#ff9a3c', d: '#5d6472', C: '#4ff0ff' };
    rows.forEach(function (r, y) { for (let x = 0; x < r.length; x++) if (r[x] !== '.') { k.fillStyle = col[r[x]]; k.fillRect(dir > 0 ? x : 23 - x, y, 1, 1); } });
    return (planeSpr[dir] = c);
  }
  // what a player drives. Looks only, bar the height that can be hit: every vehicle fires from the same place.
  // Sprites are 30 across, twice the size the game first had; hh, len, py and px are still in the old half-size units and are doubled where used.
  // band: the sprite rows that take the player's own colour in a team game (above the tracks; on the dome, under the white).
  // len, py: the gun's length and the height of its pivot. px: how far the pivot sits ahead of centre (negative is toward the rear).
  const KINDS = [
    { name: "CLASSIC", band: [9, 10], len: 9, py: 6, hh: 7, gat: false, rows: ["..........oooooooooo..........", ".........oLLLLLLLMMdo.........", "........oLMMMMMMMMMMdo........", ".......oLMMMMoMMMMMMMdo.......", "......oMMMMMoooMMMMMMMdo......", "......oddddddddddddddddo......", "..oooooooooooooooooooooooooo..", ".oLLLLLLLLLLLLLLLLLLLLLLLLMdo.", "oLMMMMMMMMMMMMMMMMMMMMMMMMMMdo", "oMMdMMMMdMMMMdMMMMdMMMMdMMMMdo", "oddddddddddddddddddddddddddddo", ".oooooooooooooooooooooooooooo.", "okwwkkwwkkwwkkwwkkwwkkwwkkwwko", "okwwkkwwkkwwkkwwkkwwkkwwkkwwko", ".okkkkkkkkkkkkkkkkkkkkkkkkkko.", "..oooooooooooooooooooooooooo.."] },
    { name: "ABRAMS", band: [8, 9], len: 10, py: 6, hh: 7, gat: false, rows: ["....oooooooooo................", "...oLLLLLLLLLLooo.............", "..oLMMMMMMMMMMMMMoooo.........", "..oLMMoMMMMMMMMMMMMMMoooo.....", "..oMMMoMMMMMMMMMMMMMMMMMdoo...", "..oddddddddddddddddddddddddo..", "oooooooooooooooooooooooooooooo", "oLLLLLLLLLLLLLLLLLLLLLLLLLLMdo", "oLMMMMMMMMMMMMMMMMMMMMMMMMMMdo", "oMMMMMMMMMMMMMMMMMMMMMMMMMMddo", "oddddkddkddkddkddkddkddkddkddo", "oddddkddkddkddkddkddkddkddkddo", ".okwwkwwkwwkwwkwwkwwkwwkwwkko.", ".okwwkwwkwwkwwkwwkwwkwwkwwkko.", "..okkkkkkkkkkkkkkkkkkkkkkkko..", "...oooooooooooooooooooooooo..."] },      // a low wedge turret: tall at the back, sloping to the gun
    { name: "FIELD GUN", band: [6], len: 10, py: 6, hh: 7, gat: false, rows: ["...........oooooooo...........", ".........ooMMMddMMMoo.........", "........oMMdMMddMMdMMo........", ".......oMMMMdMddMdMMMMo.......", ".......oMdMMMdLLdMMMdMo.......", "......oMMMddMLWWLMddMMMo......", "......oddddddLWWLddddddo......", "......oMMMddMLWWLMddMMMo......", "....ooooMdMMMdLLdMMMdMo.......", "...oddooMMMMdMddMdMMMMo.......", "..oddo..oMMdMMddMMdMMo........", ".oddo....ooMMMddMMMoo.........", "oddo.......oooooooo...........", "ooo..........................."] },
    { name: "MARK I", band: [10, 11], len: 7, py: 6, hh: 7, gat: false, rows: ["....oooooooooooooooooooooo....", "...okkwkkwkkwkkwkkwkkwkkwko...", "..okkkkkkkkkkkkkkkkkkkkkkkko..", ".okkMMMMMMMMMMMMMMMMMMMMMMkko.", "okkMLLLLLLLLLLLLLLLLLLLLLMMkko", "okMLMMMMMMMooooooMMMMMMMMMdkwo", "okMMMMdMMMoWWWWgoMMMdMMMMMdkko", "okMMMMMMMMoWWggGodMMMMMMMMdkko", "okMMMMdMMMoggGGGodMMdMMMMMdkwo", "okMMMMMMMMMoooooodMMMMMMMMdkko", "okMdMMMMMMMMdddddMMMMMMMMddkko", "okkddddddddddddddddddddddddkko", ".okkkkkkkkkkkkkkkkkkkkkkkkkko.", "..okwkkwkkwkkwkkwkkwkkwkkwko..", "...okkkkkkkkkkkkkkkkkkkkkko...", "....oooooooooooooooooooooo...."] },
    { name: "LEOPARD", band: [9, 10], len: 10, py: 6, hh: 7, gat: false, rows: ["............oooooooo..........", ".........oooLLLLLLLdooo.......", "........oLLMMMMMMMMMMMdoo.....", ".......oLMMMMoMMMMMMMMMMdo....", "......oLMMMMMoMMMMMMMMMMMdo...", "......oddddddddddddddddddo....", "oooooooooooooooooooooooooooooo", "oLLLLLLLLLLLLLLLLLLLLLLLLLLLdo", "oLMMdMMdMMdMMdMMdMMdMMdMMdMMdo", "oMMMdMMdMMdMMdMMdMMdMMdMMdMMdo", "oddddddddddddddddddddddddddddo", ".oooooooooooooooooooooooooooo.", "owwkwwkwwkwwkwwkwwkwwkwwkwwkwo", "owwkwwkwwkwwkwwkwwkwwkwwkwwkwo", ".okkkkkkkkkkkkkkkkkkkkkkkkkko.", "..oooooooooooooooooooooooooo.."] },
    { name: "HOWITZER", band: [10, 11], len: 12, py: 7, hh: 7, gat: false, rows: ["....oooooooooooooooooo........", "...oLLLLLLLLLLLLLLLLLdo.......", "..oLMMMMMMMMMMMMMMMMMMdo......", "..oLMMMMMMMMMMMMMMMMMMdo......", "..oMMMoooMMMMMMMMMMMMMdo......", "..oMMMoCoMMMMdMMMMMMMMdo......", "..oMMMoooMMMMdMMMMMMMMdo......", "..oMMddddMMMMMMMMMMMdddo......", "oooooooooooooooooooooooooooooo", "oLLLLLLLLLLLLLLLLLLLLLLLLLLLdo", "oLMMMMMMMMMMMMMMMMMMMMMMMMMMdo", "oddddddddddddddddddddddddddddo", "okwwkkwwkkwwkkwwkkwwkkwwkkwwko", "okwwkkwwkkwwkkwwkkwwkkwwkkwwko", ".okkkkkkkkkkkkkkkkkkkkkkkkkko.", "..oooooooooooooooooooooooooo.."] },
    { name: "MECH", band: [8], len: 9, py: 8, hh: 10, gat: false, rows: ["........oooooooooooooo........", ".......oLLLLLLLLLLLLLdo.......", "......oLMMMMMMMMMMMMMMdo......", "......oLMooooooooMMMMMdo......", "......oMMoCCCCCWoMMdMMdo......", "......oMMoCCCCCCoMMdMMdo......", "......oMMooooooooMMMMMdo......", "......oMMMMMMMMMMMMMMMdo......", "......oddddddddddddddddo......", ".......oooooooooooooooo.......", ".........oddo....oddo.........", "........oLMdo....oLMdo........", ".......oLMMo......oLMMo.......", ".......oMMdo......oMMdo.......", "......oLMdo........oLMdo......", "......oMMdo........oMMdo......", ".....oLMdo..........oLMdo.....", ".....oMMdo..........oMMdo.....", "....oMMdo............oMMdo....", "....oddo..............oddo....", "..ooooooo............ooooooo..", "..okkkkko............okkkkko.."] },
    { name: "GATLING DOME", band: [8, 9], len: 7, py: 6, hh: 9, gat: true, rows: ["...........oooooooo...........", ".........ooWWWWWWWWoo.........", "........oWWWWWWWWWWggo........", ".......oWWWWWWWWWWgggGo.......", ".......oWWWWWWWWWggggGo.......", ".......oWWWWWWWWgggGGGo.......", ".......oWWWWWWggggGGGGo.......", ".......oooooooooooooooo.......", ".......oLMMMMMMMMMMMMdo.......", ".......oMMMMMMMMMMMMMdo.......", "......ooMMMdMMMMdMMMMdoo......", ".....oLLMMMMMMMMMMMMMMMdo.....", "....oLMMMMMMMMMMMMMMMMMMdo....", "...oMMMMMMMMMMMMMMMMMMMMMdo...", "..oooooooooooooooooooooooooo..", "..okwwkwwkwwkwwkwwkwwkwwkwko..", "..okwwkwwkwwkwwkwwkwwkwwkwko..", "...okkkkkkkkkkkkkkkkkkkkkko...", "....oooooooooooooooooooooo...."] },
    { name: "HIMARS", band: [7, 8], len: 8, py: 5, px: -4, hh: 7, gat: false, pod: true, rows: ["..............................", "....................oooooooo..", "...................oLLLLLLLdo.", "..................oLMCCCCCCMdo", "..................oMMCCCCCWMdo", "oooooooooooooooooooMMMMMMMMMdo", "oLLLLLLLLLLLLLLLLLLMMMMMdMMMdo", "oLMMMMMMMMMMMMMMMMMMMMMMdMMMdo", "oMMdMMMMdMMMMdMMMMMMMMMMMMMMdo", "oddddddddddddddddddddddddddddo", "oooooooooooooooooooooooooooooo", "..okkkko....okkkko....okkkko..", ".okkwwkko..okkwwkko..okkwwkko.", ".okwwwwko..okwwwwko..okwwwwko.", ".okkwwkko..okkwwkko..okkwwkko.", "..oooooo....oooooo....oooooo.."] }
  ];
  // In a team game the four teams are red, blue, green and yellow, and every tank is painted in its team's colour
  // with one band in its player's own colour. In a free-for-all the two are the same colour, so no band shows.
  const SIDE_COL = [TEAMS[0], TEAMS[1], TEAMS[2], TEAMS[3]], SIDE_NAME = ['RED', 'BLUE', 'GREEN', 'YELLOW'];
  function bodyCol(t) { return t.side >= 10 ? SIDE_COL[t.side - 10] : t.team; }
  const tankSpr = {};
  function tankSprite(team, kind, flip, accent) {       // team: the body colour. accent: the band colour, if different
    if (accent === team) accent = null;
    const key = team.name + kind + (flip ? 'f' : '') + (accent ? accent.name : ''); if (tankSpr[key]) return tankSpr[key];
    const rows = KINDS[kind].rows, c = document.createElement('canvas'); c.width = 30; c.height = rows.length; const k = c.getContext('2d');
    const col = { o: '#141226', L: team.lite, M: team.main, d: team.dark, k: '#2a2838', w: '#8a88a0', W: '#f7eedd', g: '#b4bcd2', G: '#6c7494', C: '#4ff0ff' };
    const band = accent ? KINDS[kind].band : [];
    rows.forEach(function (r, y) { for (let x = 0; x < r.length; x++) if (r[x] !== '.') { k.fillStyle = band.indexOf(y) >= 0 && 'LMd'.indexOf(r[x]) >= 0 ? (r[x] === 'd' ? accent.dark : r[x] === 'L' ? accent.lite : accent.main) : col[r[x]]; k.fillRect(flip ? 29 - x : x, y, 1, 1); } });
    return (tankSpr[key] = c);
  }
  function line(x0, y0, x1, y1, col, wide, g) {            // g: another canvas context to draw on instead of the field
    x0 = Math.round(x0); y0 = Math.round(y0); x1 = Math.round(x1); y1 = Math.round(y1);
    const dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0), sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1; let e = dx + dy;
    g = g || cx; g.fillStyle = col;
    const lw = wide === true ? 3 : wide || 1, lo = lw >> 1;                 // wide: true for 3 across, or a width
    for (;;) { g.fillRect(x0 - lo, y0 - lo, lw, lw); if (x0 === x1 && y0 === y1) break; const e2 = 2 * e; if (e2 >= dy) { e += dy; x0 += sx; } if (e2 <= dx) { e += dx; y0 += sy; } }
  }
  // A disc, solid or dithered (dither 1: the pixels where x + y is odd, 2: where it is even, 3: odd and x odd too, one in four).
  // Smoke comes by the hundred at a large WEAPON SCALE, each puff a big disc, so the shape of a disc of each size is kept (rows of
  // whole pixels, as a Path2D) and filled in one go, and a dithered one is filled with a two-by-two pattern lined up on the canvas's
  // own pixels: the same pixels as setting them one by one, for a handful of calls a disc. Discs wholly out of the canvas are skipped.
  const DPATH = new Map(), DITH = new Map();
  function discPath(r) {
    let p = DPATH.get(r); if (p) return p;
    if (DPATH.size > 600) DPATH.clear();
    p = new Path2D(); for (let dy = -r; dy <= r; dy++) { const hw = Math.floor(Math.sqrt(r * r - dy * dy)); p.rect(-hw, dy, hw * 2 + 1, 1); }
    DPATH.set(r, p); return p;
  }
  function dithPat(col, q, o) {                                           // pixels where (x + y) & 1 is q, and (o >= 0) x & 1 is o, counted from where the disc is centred
    const k = col + q + o; let p = DITH.get(k); if (p) return p;
    if (DITH.size > 400) DITH.clear();                                    // (puffs of dust come in many shades)
    const c = document.createElement('canvas'); c.width = c.height = 2; const g = c.getContext('2d'); g.fillStyle = col;
    for (let y = 0; y < 2; y++) for (let x = 0; x < 2; x++) if (((x + y) & 1) === q && (o < 0 || (x & 1) === o)) g.fillRect(x, y, 1, 1);
    p = cx.createPattern(c, 'repeat'); DITH.set(k, p); return p;
  }
  function disc(x, y, r, col, dither) {
    r = Math.round(r); if (r < 1) { cx.fillStyle = col; cx.fillRect(x, y, 1, 1); return; }
    if (x + r < 0 || x - r >= VW || y + r < 0 || y - r >= VH) return;
    if (x !== (x | 0) || y !== (y | 0)) {                                 // off the pixel grid (nothing draws one so): the old way
      cx.fillStyle = col; for (let dy = -r; dy <= r; dy++) { const hw = Math.floor(Math.sqrt(r * r - dy * dy)); if (!dither) cx.fillRect(x - hw, y + dy, hw * 2 + 1, 1); else for (let dx = -hw; dx <= hw; dx++) if (((x + dx + y + dy) & 1) === (dither & 1) && (dither < 3 || ((x + dx) & 1))) cx.fillRect(x + dx, y + dy, 1, 1); }
      return;
    }
    cx.fillStyle = !dither ? col : dithPat(col, ((dither < 3 ? dither : 1) ^ x ^ y) & 1, dither < 3 ? -1 : (1 ^ x) & 1);
    cx.translate(x, y); cx.fill(discPath(r)); cx.translate(-x, -y);
  }
  const PAL_CSS = new Map();                                              // a palette colour as the canvas wants it, made once
  const FONT = { 0: '111101101101111', 1: '010110010010111', 2: '111001111100111', 3: '111001111001111', 4: '101101111001001', 5: '111100111001111', 6: '111100111101111', 7: '111001010010010', 8: '111101111101111', 9: '111101111001111', '-': '000000111000000' };
  function digits(str, x, y, col) {
    x = Math.round(x - str.length * 4); y = Math.round(y);                // drawn at double size, to be read on a phone
    for (let pass = 0; pass < 2; pass++) for (let i = 0; i < str.length; i++) {
      const g = FONT[str[i]]; if (!g) continue;
      for (let k = 0; k < 15; k++) if (g[k] === '1') {
        const px = x + (i * 4 + (k % 3)) * 2, py = y + ((k / 3) | 0) * 2;
        if (pass === 0) { cx.fillStyle = '#141226'; cx.fillRect(px - 1, py - 1, 4, 4); } else { cx.fillStyle = col; cx.fillRect(px, py, 2, 2); }
      }
    }
  }
  // the gun of vehicle K (or its rocket pod, or gatling tip) raised to `deg`, from the vehicle's ground point x, y, on context g
  const discoArt = [0, 1, 2, 3].map(function (n) { const im = artImg('art/fx/parts/disco-' + n + '.png'); return im; });
  function drawBarrel(g, x, y, K, deg, team, flash, sc) {              // sc: 2 on the field, where everything is drawn double; 1 for the menu icon
    sc = sc || 1; const len = K.len * sc, py = K.py * sc;
    if (K.px) x += (deg > 90 ? -K.px : K.px) * sc;                       // the vehicle turns round to aim left, and the pivot goes with it
    const a = deg * Math.PI / 180, ca = Math.cos(a), sa = Math.sin(a), bx = x + ca * len, by = y - py - sa * len;
    line(x, y - py, bx, by, '#141226', sc > 1 ? 5 : true, g);
    line(x, y - py, bx, by, flash ? '#ffffff' : K.gat ? '#b4bcd2' : team.dark, sc > 1 ? 3 : false, g);
    if (K.pod) { for (let q = -2 * sc; q <= 2 * sc; q++) line(x - sa * q - ca * 2 * sc, y - py - ca * q + sa * 2 * sc, bx - sa * q, by - ca * q, Math.abs(q) === 2 * sc ? '#141226' : flash ? '#ffffff' : Math.abs(q) >= sc ? team.main : team.dark, false, g); g.fillStyle = '#141226'; g.fillRect(Math.round(bx) - sc, Math.round(by) - sc, 2 * sc, 2 * sc); }   // a rocket pod, not a barrel
    if (K.gat) { g.fillStyle = '#141226'; g.fillRect(Math.round(bx) - sc - (sc >> 1), Math.round(by) - sc - (sc >> 1), 3 * sc, 3 * sc); g.fillStyle = '#f7eedd'; g.fillRect(Math.round(bx) - ((time * 30 | 0) & 1) * sc, Math.round(by), sc, sc); }
  }
  // a vehicle for the setup menu: facing right with its gun raised 35 degrees, as an image URL
  const tankIco = {};
  function tankIcon(team, kind, accent) {
    const key = team.name + kind + (accent && accent !== team ? accent.name : ''); if (tankIco[key]) return tankIco[key];
    const spr = tankSprite(team, kind, false, accent), c = document.createElement('canvas'); c.width = 40; c.height = 32;
    const g = c.getContext('2d'); drawBarrel(g, 14, 32, KINDS[kind], 35, team, false, 2); g.drawImage(spr, 0, 32 - spr.height);
    return (tankIco[key] = c.toDataURL());
  }
  // the same sprite, knocked about: n scorched dents (always the same ones for a given tank, so they build up as it is hit)
  function battered(spr, seed, n, flip) {
    const key = seed + '_' + n; spr.bat = spr.bat || {}; if (spr.bat[key]) return spr.bat[key];
    const c = document.createElement('canvas'); c.width = spr.width; c.height = spr.height; const g = c.getContext('2d'), r = rngOf(seed * 97 + 13);
    g.drawImage(spr, 0, 0); g.globalCompositeOperation = 'source-atop';
    for (let i = 0; i < n; i++) {
      const x0 = 2 + (r() * 25 | 0), x = flip ? 28 - x0 : x0, y = 1 + (r() * Math.max(1, spr.height - 6) | 0), big = r() < 0.4;
      g.fillStyle = 'rgba(70,40,34,.75)'; g.fillRect(x - 1, y - 1, big ? 5 : 4, big ? 4 : 3); g.fillRect(x, y - 2, big ? 3 : 2, big ? 6 : 5);
      g.fillStyle = '#1c1826'; g.fillRect(x, y, big ? 3 : 2, big ? 2 : 1); g.fillRect(x + 1, y - 1, 1, big ? 4 : 3);
      g.fillStyle = '#c8ccd8'; g.fillRect(x + (big ? 3 : 2), y - 1, 1, 1);
    }
    return (spr.bat[key] = c);
  }
  function drawTank(t) {
    const x = t.x - camXi, y = t.y - camYi, a = t.a * Math.PI / 180, K = KINDS[t.kind || 0], ca = Math.cos(a), sa = Math.sin(a), body = bodyCol(t), dents = Math.min(9, (100 - t.hp) / 10 | 0), spr0 = tankSprite(body, t.kind || 0, t.a > 90, t.team), spr = dents > 0 ? battered(spr0, tanks.indexOf(t) + 1, dents, t.a > 90) : spr0;
    const sh2 = spr.height;
    drawBarrel(cx, x, y, K, t.a, body, t.flash > 0, 2);
    cx.drawImage(spr, x - 14, y - sh2);
    if (t.emp) empMark(t, x, y);                                          // knocked offline by an EMP (11c-emp-portal.js)
    if (t.hp < 25) for (let i = 0; i < 4; i++) { const fx = x - 9 + i * 6 + ((i * 7 + tanks.indexOf(t) * 3) % 4), fh = 3 + ((time * 14 + i * 2.3) % 4 | 0), fy = y - sh2 + 3 + (i & 1) * 3; cx.fillStyle = '#d8483e'; cx.fillRect(fx - 1, fy - fh, 3, fh + 1); cx.fillStyle = '#ff9a3c'; cx.fillRect(fx, fy - fh + 1, 2, fh); cx.fillStyle = '#ffe27a'; cx.fillRect(fx, fy - 1, 1, 2); }   // burning
    if (t.flash > 0 && ((t.flash * 20) | 0) & 1) { cx.fillStyle = 'rgba(255,255,255,.75)'; cx.fillRect(x - 12, y - sh2 + 2, 26, sh2 - 4); }
    if (t.chute) {
      line(x - 16, y - 42, x - 6, y - 16, '#b9aecf'); line(x + 16, y - 42, x + 6, y - 16, '#b9aecf');
      for (let dx = -18; dx <= 18; dx++) { const hy = Math.round(Math.sqrt(324 - dx * dx) * 0.7); cx.fillStyle = ((dx + 18) / 6 | 0) & 1 ? '#e0524a' : '#f7eedd'; cx.fillRect(x + dx, y - 44 - hy, 1, hy + 1); }
    }
    shDraw(t, x, y, sh2);                                                 // its shield, point-defence turret and tracers (12c-shields.js)
    if (t.flash > 0 && ((t.flash * 20) | 0) & 1) { cx.fillStyle = 'rgba(255,255,255,.75)'; cx.fillRect(x - 12, y - 14, 26, 12); }
  }
  // Flash lighting. Each light casts rays outward through the air; a ray lights the first few pixels of
  // whatever ground it strikes and stops there, so only surfaces facing the blast light up and anything
  // behind a ridge stays in shadow. Water lets light through and glints a little.
  const DEPTH = [1, 1, 0.92, 0.82, 0.7, 0.58, 0.46, 0.34, 0.22, 0.12];
  // Most of a ray's way is through air, and a ray going up can only meet ground that stands higher than it is: hiR[x] is the top of the
  // highest ground from column x rightward, hiL[x] from x leftward, so a rising ray above that has nothing left to light and is let go.
  let hiR = null, hiL = null;
  function castLights() {
    if (!lights.length) { if (lumUsed) { lum.fill(0); lumUsed = false; } return; }
    lum.fill(0); lumUsed = true;
    if (!hiR || hiR.length !== W) { hiR = new Int32Array(W); hiL = new Int32Array(W); }
    for (let x = 0; x < W; x++) { let y = 0; while (y < H && (G[y * W + x] & 7) === AIR) y++; hiR[x] = hiL[x] = y; }
    for (let x = W - 2; x >= 0; x--) if (hiR[x + 1] < hiR[x]) hiR[x] = hiR[x + 1];
    for (let x = 1; x < W; x++) if (hiL[x - 1] < hiL[x]) hiL[x] = hiL[x - 1];
    for (let i = 0; i < lights.length; i++) {
      const L = lights[i], f = 1 - L.t / L.dur, a = f * Math.sqrt(f) * 255 * L.k, R = L.r, pen = L.pen || 10, n = Math.ceil(6.283 * R * (R > 160 ? 0.9 : 1.2));
      // Light is drawn in steps of 16 (drawTerrain), so a ray is followed only as far as it is still that bright, a light too faint to
      // show anywhere is passed over, and so is one whose reach is wholly out of view: the frame comes out the same, for less work.
      const top = a * 1.5; if (top < 16) continue;
      const reach = Math.min(R, R * (1 - 16 / top) + 1);
      if (L.x + reach + 2 < camXi || L.x - reach - 2 > camXi + VW || L.y + reach + 2 < camYi || L.y - reach - 2 > camYi + VH) continue;
      for (let k = 0; k < n; k++) {
        const ang = k / n * 6.283, dx = Math.cos(ang), dy = Math.sin(ang), up = dy <= 0, hi = dx >= 0 ? hiR : hiL; let x = L.x + 0.5, y = L.y + 0.5, depth = 0;
        for (let d = 1; d < reach; d++) {
          x += dx; y += dy; const ix = Math.floor(x), iy = Math.floor(y);
          if (ix < 0 || ix >= W || iy >= H) break; if (iy < 0) { if (up) break; continue; }
          const m = G[iy * W + ix] & 7;
          if (m === AIR) { if (depth || (up && iy < hi[ix])) break; continue; }
          let v = Math.min(255, a * 1.5 * (1 - d / R));
          if (m === WATER || m === FIRE) v *= 0.3; else v *= DEPTH[(depth++ * 10 / pen) | 0];
          const vx = ix - camXi, vy = iy - camYi;
          if (vx >= 0 && vx < VW && vy >= 0 && vy < VH) { const j = vy * VW + vx; if (lum[j] < v) lum[j] = v; }
          if (depth >= pen) break;
        }
      }
    }
  }
  function drawTerrain() {
    castLights(); blinkFrame();
    // only the part of the frame that is in view is worked out and copied across: at the usual zoom that is under half of it
    const wx0 = Math.max(0, Math.floor(camOX) - 4), wx1 = Math.min(VW, Math.ceil(camOX + VW / zEff) + 4), wy0 = Math.max(0, Math.floor(camOY) - 4), wy1 = Math.min(VH, Math.ceil(camOY + VH / zEff) + 4);
    const x0 = Math.max(wx0, -camXi), x1 = Math.min(wx1, W - camXi);
    for (let vy = wy0; vy < wy1; vy++) {
      const wy = vy + camYi, p = vy * VW;
      if (wy < 0 || wy >= H || x1 <= x0) { buf.fill(0, p + wx0, p + wx1); continue; }
      const row = wy * W + camXi;
      if (x0 > wx0) buf.fill(0, p + wx0, p + x0);
      for (let vx = x0; vx < x1; vx++) {
        const c = G[row + vx];
        let col = c === 0 ? 0 : ((c & 7) === WATER && (wy === 0 || G[row + vx - W] === 0)) ? WSURF : (c & 7) === FIRE ? PAL[FIRE | Math.min(7, (c >> 3) + (((vx * 7 + wy * 3 + (tickN >> 1)) & 3) === 0 ? 2 : 0)) << 3] : PAL[c];
        if (blinkAny && c === LIT && blinkDark[cityBld[row + vx - wy * W] & 255]) col = PAL[GLASS];   // this tower's lights are out for a moment
        if (lumUsed && col !== 0) {
          const l = lum[p + vx] & 0xf0;                                  // stepped, to keep the pixel look
          if (l) { const r = col & 255, g = col >> 8 & 255, b = col >> 16 & 255; col = ((col & 0xff000000) | (b + ((Math.max(b, 170) - b) * l >> 8)) << 16 | (g + ((235 - g) * l >> 8)) << 8 | (r + ((255 - r) * l >> 8))) >>> 0; }
        }
        buf[p + vx] = col;
      }
      if (x1 < wx1) buf.fill(0, p + x1, p + wx1);
    }
    const ww = wx1 - wx0, wh = wy1 - wy0; if (ww > 0 && wh > 0) { tctx.putImageData(img, 0, 0, wx0, wy0, ww, wh); cx.drawImage(tcv, wx0, wy0, ww, wh, wx0, wy0, ww, wh); }
  }
  function draw() {
    camXi = Math.round(camX + (shake ? (vrnd() - 0.5) * shake : 0)); camYi = Math.round(camY + (shake ? (vrnd() - 0.5) * shake : 0));
    fgx.clearRect(Math.floor(camOX) - 8, Math.floor(camOY) - 8, Math.ceil(VW / zEff) + 16, Math.ceil(VH / zEff) + 16);   // just the view, with a margin
    inBg(function () {
    cx.drawImage(sky, 0, 0);
    if (skyFlash > 0) { cx.fillStyle = 'rgba(220,230,255,' + (skyFlash * 0.55).toFixed(3) + ')'; cx.fillRect(0, 0, VW, VH); }
    for (let i = 0; i < clouds.length; i++) cx.drawImage(clouds[i].c, Math.round(clouds[i].x), clouds[i].y - Math.round((camY - (H - VH)) * 0.15));
    if (ENV.sky === 'jello') fridgeBuild(); else if (ENV.sky === 'yard') yardBuild(); else kitBuild();
    for (let i = 0; i < hills.length; i++) { const h = hills[i]; const ox = -Math.round(clamp(camX * h.par + 40, 0, 260)), oy = -Math.round((camY - (H - VH)) * h.par), hd = hillsDark[i]; cx.drawImage(hd && hd.src === h.c && cityDarkNow() ? hd.c : h.c, ox, oy); if (ENV.sky === 'cheese') drawRoom(i, ox, oy); else if (ENV.sky === 'yard') drawYard(i, ox, oy); else drawKit(i, ox, oy); }
    if (ENV.sky === 'cheese') drawMouse();
    for (let i = 0; i < ufos.length; i++) {                               // in the sky, behind the ground
      const u = ufos[i], x = Math.round(u.x), y = Math.round(u.y), w = u.big ? 9 : 6, bl = (tickN >> 3);
      cx.fillStyle = '#141226'; cx.fillRect(x - w - 1, y - 1, w * 2 + 3, 4); cx.fillRect(x - 3, y - 5, 7, 5);
      cx.fillStyle = '#4ff0ff'; cx.fillRect(x - 2, y - 4, 5, 3); cx.fillStyle = '#c8fbff'; cx.fillRect(x - 2, y - 4, 2, 1);
      cx.fillStyle = '#9aa3b4'; cx.fillRect(x - w, y, w * 2 + 1, 2); cx.fillStyle = '#d8dce8'; cx.fillRect(x - w + 1, y, w * 2 - 1, 1);
      for (let k = -w + 1; k < w; k += 3) { cx.fillStyle = ((k + bl) % 3 + 3) % 3 === 0 ? '#ffe14f' : ((k + bl) % 3 + 3) % 3 === 1 ? '#ff4fd8' : '#7dff5a'; cx.fillRect(x + k, y + 1, 1, 1); }
      if ((bl & 3) === 0) { cx.fillStyle = 'rgba(79,240,255,.35)'; cx.fillRect(x - 1, y + 3, 3, 2); }
    }
    });
    if (fsN || fsSmoke.length) drawShow();                                // the FIREWORKS SHOW's stars, behind the tanks and the ground (09e-fireworks-show.js)
    for (let i = 0; i < tanks.length; i++) if (tanks[i].alive && !scrHid(tanks[i])) drawTank(tanks[i]);   // one in a smoke screen is not drawn at all (12d-smoke.js)
    drawTerrain();
    if (!paused) stepWeeds(); if (weeds.length) drawWeeds();                  // the Desert's tumbleweeds, over the ground (16c-tumbleweeds.js)
    for (let i = 0; i < tanks.length; i++) if (tanks[i].alive && !scrHid(tanks[i])) drawBuried(tanks[i]);   // a tank under dirt shows through it, to whoever may see it (12b-buried.js)
    if (VW > W) { cx.fillStyle = 'rgba(12,10,30,.55)'; cx.fillRect(0, 0, -camXi, VH); cx.fillRect(W - camXi, 0, VW - (W - camXi), VH); }
    for (let i = 0; i < smokes.length; i++) {
      const m = smokes[i]; if (m.wait > 0) continue;
      const p = 1 - m.life / m.max, x = Math.round(m.x) - camXi, y = Math.round(m.y) - camYi;
      disc(x, y, m.r * (0.55 + p * 0.9), m.col ? m.col : m.hot && p < 0.12 ? '#ff9a3c' : m.hot && p < 0.22 ? '#8a4a50' : p < 0.55 ? '#4e4660' : '#6a6480', p < 0.3 ? 0 : p < 0.65 ? 1 + ((x + y) & 1) : 3);
    }
    for (let i = 0; i < grains.length; i++) { const g = grains[i], c = PAL[g.c & 63]; let k = PAL_CSS.get(c); if (!k) { if (PAL_CSS.size > 400) PAL_CSS.clear(); k = 'rgb(' + (c & 255) + ',' + (c >> 8 & 255) + ',' + (c >> 16 & 255) + ')'; PAL_CSS.set(c, k); } cx.fillStyle = k; cx.fillRect((g.x | 0) - camXi - (g.sz >> 1), (g.y | 0) - camYi - (g.sz ? g.sz - 1 : 0), g.sz || 1, g.sz || 1); }
    for (let i = 0; i < sparks.length; i++) { const p = sparks[i]; cx.fillStyle = p.hot ? HEAT[Math.min(4, (p.life / p.max * 5) | 0)] : p.col; cx.fillRect((p.x | 0) - camXi, (p.y | 0) - camYi, 1, 1); }
    drawWater();                                                          // storm clouds, rain and geyser spray (10b-water.js)
    for (let i = 0; i < shots.length; i++) {
      const s = shots[i], x = Math.round(s.x) - camXi, y = Math.round(s.y) - camYi;
      const yT = Math.ceil(camOY), dbl = y >= yT + 2 && (s.w.drone || s.w.disco || s.roll);          // these three are small drawings: scaled up two to one about the shell
      if (y >= yT + 2 && airOwns(s)) continue;                            // the drone, the Tomahawk, the guided bomb, the gunship's tracers: drawn by drawAir (10c-air.js)
      if (y >= yT + 2 && s.w.fwk) continue;                               // fireworks: drawn by drawFw (09d-fireworks.js)
      if (dbl) { cx.save(); cx.translate(x, y); cx.scale(2, 2); cx.translate(-x, -y); }
      if (s.w.drone && y >= yT + 2) {
        cx.fillStyle = '#141226'; cx.fillRect(x - 3, y - 2, 7, 4); cx.fillStyle = '#8a88a0'; cx.fillRect(x - 2, y - 1, 5, 2);
        cx.fillStyle = (tickN >> 2) & 1 ? '#ff4f4f' : (s.own ? s.own.team.lite : '#fff3c4'); cx.fillRect(x + (s.vx < 0 ? -2 : 2), y - 1, 1, 1);
        cx.fillStyle = '#d8d2e8'; cx.fillRect(x - ((tickN & 1) ? 4 : 2), y - 3, (tickN & 1) ? 9 : 5, 1); cx.restore(); continue;
      }
      if (s.w.disco && y >= yT + 2) { cx.fillStyle = '#141226'; cx.fillRect(x - 1, y - 1, 3, 3); cx.fillStyle = NEON[((s.hue || 0) + (tickN >> 2)) % NEON.length]; cx.fillRect(x, y, 1, 1); if (tickN % 3 === 0) sparks.push({ x: s.x, y: s.y, vx: 0, vy: 0, life: 0.3, col: NEON[((s.hue || 0) + (tickN >> 2)) % NEON.length], g: 0.1 }); cx.restore(); continue; }
      if (s.roll && y >= yT + 2) { cx.fillStyle = '#141226'; cx.fillRect(x - 2, y - 3, 5, 5); cx.fillStyle = '#8a88a0'; cx.fillRect(x - 1, y - 2, 3, 3); const q = (s.roll.dist >> 1) & 3; cx.fillStyle = '#fff3c4'; cx.fillRect(x - 1 + (q === 1 || q === 2 ? 2 : 0), y - 2 + (q > 1 ? 2 : 0), 1, 1); if (s.roll.rest && (s.roll.rest - 1) % ROLL.beep < 5) { cx.fillStyle = '#ff4a3c'; cx.fillRect(x, y - 1, 1, 1); } cx.restore(); continue; }   // at rest its light blinks with each beep
      if (y < yT + 2) { cx.fillStyle = '#fff3c4'; const ax = clamp(x, camOX + 6, camOX + VW / zEff - 8) | 0; cx.fillRect(ax, yT + 3, 2, 2); cx.fillRect(ax - 2, yT + 5, 6, 2); cx.fillRect(ax - 4, yT + 7, 10, 2); digits(String(Math.min(999, Math.round(yT + camYi - s.y))), ax + 1, yT + 13, '#fff3c4'); continue; }   // above the top of the view: an arrow, and how far up
      drawProjectile(cx, s, x, y);                                        // a shell, bomb, rocket... pointed along its flight (16b-projectiles.js)
    }
    for (let i = 0; i < booms.length; i++) {
      const b = booms[i], p = b.t / (b.dur || 0.55), x = Math.round(b.x) - camXi, y = Math.round(b.y) - camYi, r = b.r * Math.min(1, p / 0.22);
      if (b.kind === 'fire') {
        if (p < 0.7) disc(x, y, r, p < 0.45 ? '#d8483e' : '#5a4660', p < 0.45 ? 0 : 2);
        if (p < 0.5) disc(x, y, r * 0.78, '#ff9a3c', p > 0.38 ? 1 : 0);
        if (p < 0.34) disc(x, y, r * 0.52, '#ffe27a');
        if (p < 0.18) disc(x, y, r * 0.3, '#ffffff');
      } else if (b.kind === 'nuke') {
        const R0 = b.r, rr = R0 * (0.45 + 0.55 * Math.min(1, p / 0.45)), rise = p > 0.45 ? Math.round((p - 0.45) * R0 * 0.9) : 0, fl = ((b.t * 30) | 0) & 1;
        if (p < 0.07) disc(x, y, R0 * 1.7, '#ffffff', 1 + fl);
        if (p < 0.85) disc(x, y - rise, rr * (p > 0.6 ? 1 - (p - 0.6) * 1.2 : 1), p < 0.5 ? '#d8483e' : '#7a2430', p < 0.6 ? 0 : p < 0.74 ? 1 + fl : 3);
        if (p < 0.64) disc(x, y - rise, rr * 0.8, '#ff9a3c', p > 0.52 ? 1 + fl : 0);
        if (p < 0.48) disc(x, y - rise, rr * 0.6, '#ffe27a', p > 0.4 ? 1 + fl : 0);
        if (p < 0.34) disc(x, y, rr * (p < 0.1 ? 0.9 : 0.4), '#ffffff');
        const q = p / 0.6;
        if (q < 1) {                                                      // the shock ring
          const ring = R0 * (0.6 + 2.8 * q), n = Math.ceil(ring * 6.283); cx.fillStyle = q < 0.45 ? '#ffffff' : '#d8d2e8';
          for (let k = 0; k < n; k++) { if (q > 0.5 && (k & 1)) continue; if (q > 0.8 && (k & 2)) continue; const a = k / n * 6.283, px = Math.round(x + Math.cos(a) * ring), py = Math.round(y + Math.sin(a) * ring); if (px < -2 || px >= VW || py < -2 || py >= VH) continue; cx.fillRect(px, py, q < 0.3 ? 2 : 1, q < 0.3 ? 2 : 1); }
        }
      } else if (b.kind === 'disco') {
        if (p < 0.75) disc(x, y, r, ((b.t * 24) | 0) & 1 ? b.col2 : b.col, p < 0.4 ? 0 : 1 + ((b.t * 30) & 1));
        if (p < 0.35) disc(x, y, r * 0.5, '#ffffff');
      } else if (p < 0.5) disc(x, y, r, b.kind === 'water' ? '#bfe6ff' : b.kind === 'mud' ? '#8a7a5a' : '#d0a070', 1 + ((b.t * 30) & 1));
    }
    for (let i = 0; i < bullets.length; i++) { const b = bullets[i], x = Math.round(b.x) - camXi, y = Math.round(b.y) - camYi; if (b.w) { drawProjectile(cx, b, x, y); continue; } cx.fillStyle = '#ff9a3c'; cx.fillRect(Math.round(b.x - b.vx * 0.008) - camXi, Math.round(b.y - b.vy * 0.008) - camYi, 2, 2); cx.fillStyle = '#ffe27a'; cx.fillRect(x, y, 2, 2); }   // a weapon's pellets and bolts (b.w) have their own look
    if (screens.length) scrDraw();                                        // smoke screens, over every shot, blast and tank in them (12d-smoke.js)
    for (let i = 0; i < tanks.length; i++) {                              // tracer beacons: a blinking marker where the tracer came down
      const t = tanks[i], B = t.beacon; if (!B || !t.alive) continue;
      const x = B.x - camXi, y = B.y - camYi, on = ((time * 4) | 0) & 1;
      cx.fillStyle = '#141226'; cx.fillRect(x - 2, y - 6, 5, 5); cx.fillStyle = on ? '#ffffff' : t.team.lite; cx.fillRect(x - 1, y - 5, 3, 3); cx.fillStyle = t.team.main; cx.fillRect(x, y - 1, 1, 2);
      if (on) { cx.fillStyle = t.team.lite; for (let k = 9; k < 30; k += 4) cx.fillRect(x, y - k, 1, 2); }
    }
    for (let i = 0; i < mines.length; i++) {
      const m = mines[i], x = m.x - camXi, y = m.y - camYi;
      cx.fillStyle = '#141226'; cx.fillRect(x - 2, y - 2, 5, 3); cx.fillStyle = '#5d6472'; cx.fillRect(x - 1, y - 1, 3, 1);
      cx.fillStyle = m.fuse >= 0 || (m.t > 1 && ((time * 2.5) | 0) & 1) ? '#ff4f4f' : m.own ? m.own.team.main : '#8a88a0'; cx.fillRect(x, y - 2, 1, 1);
    }
    drawAir();                                                            // aircraft, the laser spot, and the air weapons' sprites over their shots (10c-air.js)
    for (let i = 0; i < strikes.length; i++) {
      const k = strikes[i], x = Math.round(k.x) - camXi, gy = Math.round(k.gy || groundAt(k.x)) - camYi, fl = ((k.t * 30) | 0) & 1;
      if (k.kind === 'rod') {
        if (!k.go) { cx.fillStyle = fl ? '#ffe14f' : '#fff3c4'; for (let y = (tickN & 3); y < gy; y += 6) cx.fillRect(x, y, 1, 2); }
        else { const ry = Math.round(k.ry) - camYi; cx.fillStyle = '#ff9a3c'; cx.fillRect(x - 2, ry - 110, 5, 110); cx.fillStyle = '#ffe27a'; cx.fillRect(x - 1, ry - 70, 3, 70); cx.fillStyle = '#141226'; cx.fillRect(x - 2, ry - 36, 5, 38); cx.fillStyle = '#ffffff'; cx.fillRect(x - 1, ry - 35, 3, 36); }
      } else if (k.kind === 'ion') {
        if (!k.go) { cx.fillStyle = fl ? '#4ff0ff' : '#ffffff'; cx.fillRect(x, 0, 1, gy); if (k.t > 0.5) { cx.fillRect(x - 6, 0, 1, gy); cx.fillRect(x + 6, 0, 1, gy); } }
        else {
          const w = 15 - (fl ? 1 : 0);
          for (let dx = -w - 3; dx <= w + 3; dx++) { const a = Math.abs(dx); if (a > w && ((dx + tickN) & 1)) continue; cx.fillStyle = a < 5 ? '#ffffff' : a < 10 ? '#c8fbff' : a <= w ? '#4ff0ff' : '#2a8fd8'; cx.fillRect(x + dx, 0, 1, gy + 3 - (a >> 2)); }
          disc(x, gy, 9 + (fl ? 2 : 0), '#ffffff'); disc(x, gy, 15, '#c8fbff', 1 + fl);
        }
      }
    }
    for (let i = 0; i < balls.length; i++) {
      const B = balls[i], x = Math.round(B.x) - camXi, y = Math.round(B.y) - camYi, sp = tickN >> 2;
      if (B.t >= 0.8) for (let k = 0; k < 6; k++) {                        // spinning rays
        const a = k * 1.047 + time * 2.4; cx.fillStyle = NEON[(k + sp) % NEON.length];
        for (let d = 18; d < 78; d += 3) if ((d + sp) & 1) cx.fillRect(Math.round(x + Math.cos(a) * d), Math.round(y + Math.sin(a) * d), 2, 2);
      }
      const dim = discoArt[(tickN >> 3) & 3]; if (dim.naturalWidth) {
        cx.drawImage(dim, x - 16, y - 16);
        for (let k = 0; k < 5; k++) {                                       // glints: four-point stars that flare up on a tile and die away, each on its own beat
          const ph = (tickN + k * 13) % 34, step = ((tickN + k * 13) / 34 | 0) * 7 + k * 3, h = Math.sin(step * 12.9898 + k * 78.233) * 43758.5453, r1 = h - Math.floor(h), r2 = (h * 13.7) - Math.floor(h * 13.7);
          if (ph > 16) continue; const gr = r1 * 12, ga = r2 * 6.283, gx = Math.round(x + Math.cos(ga) * gr), gy = Math.round(y + 1 + Math.sin(ga) * gr), L = ph < 8 ? 1 + (ph >> 1) : 1 + ((16 - ph) >> 1);
          cx.fillStyle = k & 1 ? NEON[(k + sp) % NEON.length] : '#ffffff'; cx.fillRect(gx - L, gy, L * 2 + 1, 1); cx.fillRect(gx, gy - L, 1, L * 2 + 1); cx.fillStyle = '#ffffff'; cx.fillRect(gx, gy, 1, 1);
        }
        for (let k = 0; k < 14; k++) {                                      // shimmer: flecks of coloured light drifting round it, winking
          const a2 = k * 0.449 + time * (0.5 + (k % 3) * 0.25) * (k & 1 ? 1 : -1), d2 = 20 + ((k * 7) % 5) * 5 + Math.sin(time * 2 + k) * 3;
          if (((tickN >> 2) + k * 5) % 7 < 3) continue; cx.fillStyle = k % 4 === 0 ? '#ffffff' : NEON[k % NEON.length]; cx.fillRect(Math.round(x + Math.cos(a2) * d2), Math.round(y + Math.sin(a2) * d2 * 0.8), 1, 1);
        }
        continue;
      }   // the painted mirror ball, four frames of spin; the old drawn one below until it has loaded
      disc(x, y, 5, '#141226'); disc(x, y, 4, '#8a94a6');
      for (let dy = -3; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++) { if (dx * dx + dy * dy > 10) continue; const q = (dx + dy * 2 + sp) % 5; if (((dx + sp) & 1) === (dy & 1)) { cx.fillStyle = q === 0 ? '#ffffff' : q === 2 ? NEON[(dx + dy + sp + 12) % NEON.length] : '#c8d0e0'; cx.fillRect(x + dx, y + dy, 1, 1); } }
      cx.fillStyle = '#ffffff'; cx.fillRect(x - 2, y - 2, 1, 1);
    }
    if (digs.length) drawDigs();                                          // the digging tools at work (11b-diggers.js)
    if (portals.length || epFx.length) drawEmpPortal();                   // EMP rings and portals (11c-emp-portal.js)
    if (eRods.length || eNets.length || eFx.length) drawElec();           // electric bolts, poles and nets (11d-electric.js)
    if (sfw.length) drawSfw();                                            // the cluster bomb's canister, skeets and slugs (09c-mirv-cluster.js)
    if (fsRacks.length) drawRacks();                                      // the FIREWORKS SHOW's launcher racks (09e-fireworks-show.js)
    if (fwStars.length || fwFl.length || fws.length || shots.length) drawFw();   // fireworks: their shells, the finale's tubes, the stars of the breaks (09d-fireworks.js)
    if (screens.length || fsRacks.length) drawSeen();                     // over smoke and racks: a tank this device may see through them (12b-buried.js)
    for (let i = 0; i < cones.length; i++) {
      const k = cones[i], p = k.t / 0.32, x0 = Math.round(k.x) - camXi, y0 = Math.round(k.y) - camYi, L = k.L * Math.min(1, p / 0.25 + 0.3);
      for (let d = 1; d <= L; d++) { const hw = 3 + d * 0.42; for (let q = -hw; q <= hw; q++) { const px = Math.round(x0 + k.c * d - k.s * q * -1 * 0 + q * k.s), py = Math.round(y0 - k.s * d + q * k.c); if (p > 0.45 && ((px + py + tickN) & 1)) continue; if (p > 0.75 && (px & 1)) continue; cx.fillStyle = Math.abs(q) < hw * 0.35 ? '#ffffff' : Math.abs(q) < hw * 0.7 ? '#c8fbff' : ((d + tickN) & 3) ? '#4ff0ff' : '#ff4fd8'; cx.fillRect(px, py, 1, 1); } }
    }
    for (let i = 0; i < beams.length; i++) {
      const b = beams[i], p = b.t / 0.35;
      if (p < 0.6) line(b.x0 - camXi, b.y0 - camYi, b.x1 - camXi, b.y1 - camYi, p < 0.3 ? '#ffe27a' : '#ff9a3c', p < 0.45);
      if (p < 0.4 || ((b.t * 60) | 0) & 1) line(b.x0 - camXi, b.y0 - camYi, b.x1 - camXi, b.y1 - camYi, p < 0.5 ? '#ffffff' : '#ffe27a', false);
    }
    if (cur >= 0 && tanks[cur] && tanks[cur].trace && (state === 'aim' || state === 'flight')) {   // the last tracer's path
      const tr = tanks[cur].trace; cx.fillStyle = tanks[cur].team.lite;
      for (let k = 0; k < tr.length; k += 2) if ((k & 2) === 0 || k > tr.length - 8) cx.fillRect(tr[k] - camXi, tr[k + 1] - camYi, 1, 1);
    }
    // aim guide and turn marker
    if (state === 'aim' && cur >= 0 && (!vol || volMarks())) {           // a volley: ticks over the tanks that are READY, the marker only over whoever is setting a shot here
      const t = tanks[cur], x = scrMarkX(t) - camXi, y = t.y - camYi, bob = Math.round(Math.sin(time * 6));   // scrMarkX: over the middle of a smoke screen it is in (12d-smoke.js)
      cx.save(); cx.translate(x - 6, y - 60 + bob * 2); cx.scale(2, 2);
      cx.fillStyle = '#141226'; cx.fillRect(0, 0, 7, 3); cx.fillRect(1, 3, 5, 2); cx.fillRect(2, 5, 3, 2);
      cx.fillStyle = t.team.lite; cx.fillRect(1, 1, 5, 1); cx.fillRect(2, 2, 3, 2); cx.fillRect(3, 4, 1, 2); cx.restore();
      if (!t.cpu && !scrHid(t)) {                                         // in smoke, and not to be seen here: no guide to give it away
        const m = muzzle(t), see = seeThru(t), v = speedOf(t.p) * (WEAPONS[t.w].vk || 1); let px = m.x, py = m.y, vx = m.c * v, vy = -m.s * v;
        const beam = WEAPONS[t.w].beam || WEAPONS[t.w].cone || WEAPONS[t.w].pellets || WEAPONS[t.w].bolt || WEAPONS[t.w].bore; if (WEAPONS[t.w].gun) { const v2 = speedOf(100); vx = m.c * v2; vy = -m.s * v2; }
        for (let k = 1; k <= 30; k++) { if (beam) { vx = m.c * 110; vy = -m.s * 110; } else { vy += GRAV * DT; vx += wind * WIND_K * DT; } px += vx * DT; py += vy * DT; if (k % 5 === 0 && (see || !(screens.length && scrAt(px, py)))) { const dx = Math.round(px) - camXi, dy = Math.round(py) - camYi; cx.fillStyle = 'rgba(20,18,38,.5)'; cx.fillRect(dx - 2, dy - 1, 6, 4); cx.fillRect(dx - 1, dy - 2, 4, 6); cx.fillStyle = k % 10 ? '#f2e6bc' : '#ffffff'; cx.fillRect(dx, dy, 2, 2); } }   // four pixels, no outline: a soft shade under each darkens whatever is behind, so it shows on pale sky too
      }
    }
    if (hpShow && hpShow.alive && !scrHid(hpShow)) {                                      // the tapped tank's health (and shield), over its head
      const t = hpShow, x = t.x - camXi, y = t.y - camYi - Math.max(KINDS[t.kind || 0].hh * 2, 16) - 22;
      cx.fillStyle = '#141226'; cx.fillRect(x - 18, y - 1, 38, t.sh ? 11 : 8); cx.fillStyle = '#3a3850'; cx.fillRect(x - 16, y + 1, 34, 4);
      cx.fillStyle = t.hp > 50 ? '#5cd86a' : t.hp > 25 ? '#ffce5c' : '#e0524a'; cx.fillRect(x - 16, y + 1, Math.max(1, Math.round(34 * clamp(t.hp, 0, 100) / 100)), 4);
      if (t.sh) { cx.fillStyle = '#3a3850'; cx.fillRect(x - 16, y + 6, 34, 2); cx.fillStyle = t.sh.col; cx.fillRect(x - 16, y + 6, Math.round(34 * clamp(t.sh.hp / t.sh.max, 0, 1)), 2); }
      digits(String(Math.max(0, Math.ceil(t.hp))), x + 1, y - 13, t.team.lite);
    }
    drawWeather();
    for (let i = 0; i < floats.length; i++) { const f = floats[i]; if (f.tank && scrHid(f.tank)) continue; digits('-' + f.n, f.x - camXi, f.y - camYi - f.t * 14, f.t > 1 && ((f.t * 20) | 0) & 1 ? '#141226' : f.col); }
  }

