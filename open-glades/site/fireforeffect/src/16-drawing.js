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
  // band: the sprite row that takes the player's own colour in a team game (above the tracks; on the dome, under the white).
  // len, py: the gun's length and the height of its pivot. px: how far the pivot sits ahead of centre (negative is toward the rear).
  const KINDS = [
    { name: "CLASSIC", band: 5, len: 9, py: 6, hh: 7, gat: false, rows: [".....ooooo.....", "....oLMMMdo....", "...oMMMMMMdo...", ".oooooooooooooo", "oLMMMMMMMMMMMdo", "oddddddddddddd.", "okwkkwkkwkkwkko", ".okkkkkkkkkko.."] },
    { name: "ABRAMS", band: 4, len: 10, py: 6, hh: 7, gat: false, rows: ["..ooooo........", ".oLMMMMoooo....", ".oMMMMMMMMdoo..", "ooooooooooooooo", "oLMMMMMMMMMMMdo", "oddkdkdkdkdkddo", ".owkwkwkwkwkwo.", "..ooooooooooo.."] },      // a low wedge turret: tall at the back, sloping to the gun
    { name: "FIELD GUN", band: 3, len: 10, py: 6, hh: 7, gat: false, rows: [".....ooooo.....", "....oMdMdMo....", "...oMdMLMdMo...", "...oMMLWLMMo...", "...oMdMLMdMo...", ".dd.oMdMdMo....", "dd...ooooo....."] },
    { name: "MARK I", band: 5, len: 7, py: 6, hh: 7, gat: false, rows: ["..ooooooooooo..", ".okkkkkkkkkkko.", "okMMMMMMMMMMMko", "okMLMMoooMMMdko", "okMMMMoWodMMdko", "okdMMMoooMMddko", ".okkkkkkkkkkko.", "..ooooooooooo.."] },
    { name: "LEOPARD", band: 5, len: 10, py: 6, hh: 7, gat: false, rows: ["......oooo.....", "....ooLMMdoo...", "...oLMMMMMMdo..", "ooooooooooooooo", "oLMdMdMdMdMdMdo", "oddddddddddddd.", "owkwkwkwkwkwkwo", ".ooooooooooooo."] },
    { name: "HOWITZER", band: 5, len: 12, py: 7, hh: 7, gat: false, rows: ["..ooooooooo....", ".oLMMMMMMMdo...", ".oMMMMMMMMdo...", ".oMMdMMMMMdo...", "ooooooooooooooo", "oLMMMMMMMMMMMdo", "okwkkwkkwkkwkko", ".okkkkkkkkkko.."] },
    { name: "MECH", band: 4, len: 9, py: 8, hh: 10, gat: false, rows: ["....ooooooo....", "...oLMMMMMdo...", "...oMCCMMMdo...", "...oMMMMMMdo...", "...oddddddo....", "....oo..oo.....", "...oMo..oMo....", "...oMo..oMo....", "..oMo....oMo...", "..odo....odo...", ".oooo....oooo.."] },
    { name: "GATLING DOME", band: 4, len: 7, py: 6, hh: 9, gat: true, rows: [".....ooooo.....", "....oWWWWWo....", "....oWWWWgo....", "....oWWWgGo....", "....oMMMMdo....", "...ooMMMMdoo...", "..oLMMMMMMMdo..", ".oooooooooooo..", ".okwkwkwkwkko..", "..oooooooooo..."] },
    { name: "HIMARS", band: 4, len: 8, py: 5, px: -4, hh: 7, gat: false, pod: true, rows: ["...............", "..........oooo.", ".........oLCCdo", "oooooooooMMMMdo", "oLMMMMMMMMMMMdo", "oooooooooooooo.", ".okwo.okwo.okwo", "..oo...oo...oo."] }
  ];
  // In a team game the four teams are red, blue, green and yellow, and every tank is painted in its team's colour
  // with one band in its player's own colour. In a free-for-all the two are the same colour, so no band shows.
  const SIDE_COL = [TEAMS[0], TEAMS[1], TEAMS[2], TEAMS[3]], SIDE_NAME = ['RED', 'BLUE', 'GREEN', 'YELLOW'];
  function bodyCol(t) { return t.side >= 10 ? SIDE_COL[t.side - 10] : t.team; }
  const tankSpr = {};
  function tankSprite(team, kind, flip, accent) {       // team: the body colour. accent: the band colour, if different
    if (accent === team) accent = null;
    const key = team.name + kind + (flip ? 'f' : '') + (accent ? accent.name : ''); if (tankSpr[key]) return tankSpr[key];
    const rows = KINDS[kind].rows, c = document.createElement('canvas'); c.width = 15; c.height = rows.length; const k = c.getContext('2d');
    const col = { o: '#141226', L: team.lite, M: team.main, d: team.dark, k: '#2a2838', w: '#8a88a0', W: '#f7eedd', g: '#b4bcd2', G: '#6c7494', C: '#4ff0ff' };
    const band = accent ? KINDS[kind].band : -1;
    rows.forEach(function (r, y) { for (let x = 0; x < r.length; x++) if (r[x] !== '.') { k.fillStyle = y === band && 'LMd'.indexOf(r[x]) >= 0 ? accent.main : col[r[x]]; k.fillRect(flip ? 14 - x : x, y, 1, 1); } });
    return (tankSpr[key] = c);
  }
  function line(x0, y0, x1, y1, col, wide, g) {            // g: another canvas context to draw on instead of the field
    x0 = Math.round(x0); y0 = Math.round(y0); x1 = Math.round(x1); y1 = Math.round(y1);
    const dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0), sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1; let e = dx + dy;
    g = g || cx; g.fillStyle = col;
    for (;;) { g.fillRect(x0 - (wide ? 1 : 0), y0 - (wide ? 1 : 0), wide ? 3 : 1, wide ? 3 : 1); if (x0 === x1 && y0 === y1) break; const e2 = 2 * e; if (e2 >= dy) { e += dy; x0 += sx; } if (e2 <= dx) { e += dx; y0 += sy; } }
  }
  function disc(x, y, r, col, dither) {
    cx.fillStyle = col; r = Math.round(r); if (r < 1) { cx.fillRect(x, y, 1, 1); return; }
    for (let dy = -r; dy <= r; dy++) {
      const hw = Math.floor(Math.sqrt(r * r - dy * dy));
      if (!dither) cx.fillRect(x - hw, y + dy, hw * 2 + 1, 1);
      else for (let dx = -hw; dx <= hw; dx++) if (((x + dx + y + dy) & 1) === (dither & 1) && (dither < 3 || ((x + dx) & 1))) cx.fillRect(x + dx, y + dy, 1, 1);
    }
  }
  const FONT = { 0: '111101101101111', 1: '010110010010111', 2: '111001111100111', 3: '111001111001111', 4: '101101111001001', 5: '111100111001111', 6: '111100111101111', 7: '111001010010010', 8: '111101111101111', 9: '111101111001111', '-': '000000111000000' };
  function digits(str, x, y, col) {
    x = Math.round(x - str.length * 2); y = Math.round(y);
    for (let pass = 0; pass < 2; pass++) for (let i = 0; i < str.length; i++) {
      const g = FONT[str[i]]; if (!g) continue;
      for (let k = 0; k < 15; k++) if (g[k] === '1') {
        const px = x + i * 4 + (k % 3), py = y + ((k / 3) | 0);
        if (pass === 0) { cx.fillStyle = '#141226'; cx.fillRect(px - 1, py - 1, 3, 3); } else { cx.fillStyle = col; cx.fillRect(px, py, 1, 1); }
      }
    }
  }
  // the gun of vehicle K (or its rocket pod, or gatling tip) raised to `deg`, from the vehicle's ground point x, y, on context g
  function drawBarrel(g, x, y, K, deg, team, flash) {
    if (K.px) x += deg > 90 ? -K.px : K.px;                       // the vehicle turns round to aim left, and the pivot goes with it
    const a = deg * Math.PI / 180, ca = Math.cos(a), sa = Math.sin(a), bx = x + ca * K.len, by = y - K.py - sa * K.len;
    line(x, y - K.py, bx, by, '#141226', true, g);
    line(x, y - K.py, bx, by, flash ? '#ffffff' : K.gat ? '#b4bcd2' : team.dark, false, g);
    if (K.pod) { for (let q = -2; q <= 2; q++) line(x - sa * q - ca * 2, y - K.py - ca * q + sa * 2, bx - sa * q, by - ca * q, Math.abs(q) === 2 ? '#141226' : flash ? '#ffffff' : q ? team.main : team.dark, false, g); g.fillStyle = '#141226'; g.fillRect(Math.round(bx) - 1, Math.round(by) - 1, 2, 2); }   // a rocket pod, not a barrel
    if (K.gat) { g.fillStyle = '#141226'; g.fillRect(Math.round(bx) - 1, Math.round(by) - 1, 3, 3); g.fillStyle = '#f7eedd'; g.fillRect(Math.round(bx) - ((time * 30 | 0) & 1), Math.round(by), 1, 1); }
  }
  // a vehicle for the setup menu: facing right with its gun raised 35 degrees, as an image URL
  const tankIco = {};
  function tankIcon(team, kind, accent) {
    const key = team.name + kind + (accent && accent !== team ? accent.name : ''); if (tankIco[key]) return tankIco[key];
    const spr = tankSprite(team, kind, false, accent), c = document.createElement('canvas'); c.width = 20; c.height = 16;
    const g = c.getContext('2d'); drawBarrel(g, 7, 16, KINDS[kind], 35, team, false); g.drawImage(spr, 0, 16 - spr.height);
    return (tankIco[key] = c.toDataURL());
  }
  function drawTank(t) {
    const x = t.x - camXi, y = t.y - camYi, a = t.a * Math.PI / 180, K = KINDS[t.kind || 0], ca = Math.cos(a), sa = Math.sin(a), body = bodyCol(t), spr = tankSprite(body, t.kind || 0, t.a > 90, t.team);
    const bx = x + ca * K.len, by = y - K.py - sa * K.len;
    drawBarrel(cx, x, y, K, t.a, body, t.flash > 0);
    cx.drawImage(spr, x - 7, y - spr.height);
    if (t.flash > 0 && ((t.flash * 20) | 0) & 1) { cx.fillStyle = 'rgba(255,255,255,.75)'; cx.fillRect(x - 6, y - spr.height + 1, 13, spr.height - 2); }
    if (t.chute) {
      line(x - 8, y - 21, x - 3, y - 8, '#b9aecf'); line(x + 8, y - 21, x + 3, y - 8, '#b9aecf');
      for (let dx = -9; dx <= 9; dx++) { const hy = Math.round(Math.sqrt(81 - dx * dx) * 0.7); cx.fillStyle = ((dx + 9) / 3 | 0) & 1 ? '#e0524a' : '#f7eedd'; cx.fillRect(x + dx, y - 22 - hy, 1, hy + 1); }
    }
    if (t.sh) {
      const s = t.sh, q = s.hp / s.max; cx.fillStyle = s.flash > 0 ? '#ffffff' : s.col;
      if (s.kind === 'canopy') { cx.fillRect(x - 11, y - 18, 23, 2); cx.fillStyle = '#565c78'; cx.fillRect(x - 11, y - 16, 1, 16); cx.fillRect(x + 11, y - 16, 1, 16); cx.fillRect(x - 11, y - 16, 23 * q | 0, 1); }
      else for (let i = 0; i <= 44; i++) { if (((i * 7) % 10) / 10 > q + 0.12) continue; const a = i / 44 * Math.PI, c = Math.cos(a), sn = Math.sin(a); cx.fillRect(Math.round(x + c * 12), Math.round(y - 4 - sn * 12), 1, 1); if (s.kind === 'heavy' || (s.kind === 'spring' && (i & 1))) cx.fillRect(Math.round(x + c * 13.5), Math.round(y - 4 - sn * 13.5), 1, 1); }
    }
    if (t.flash > 0 && ((t.flash * 20) | 0) & 1) { cx.fillStyle = 'rgba(255,255,255,.75)'; cx.fillRect(x - 6, y - 7, 13, 6); }
  }
  // Flash lighting. Each light casts rays outward through the air; a ray lights the first few pixels of
  // whatever ground it strikes and stops there, so only surfaces facing the blast light up and anything
  // behind a ridge stays in shadow. Water lets light through and glints a little.
  const DEPTH = [1, 1, 0.92, 0.82, 0.7, 0.58, 0.46, 0.34, 0.22, 0.12];
  function castLights() {
    if (!lights.length) { if (lumUsed) { lum.fill(0); lumUsed = false; } return; }
    lum.fill(0); lumUsed = true;
    for (let i = 0; i < lights.length; i++) {
      const L = lights[i], f = 1 - L.t / L.dur, a = f * Math.sqrt(f) * 255 * L.k, R = L.r, pen = L.pen || 10, n = Math.ceil(6.283 * R * (R > 160 ? 0.9 : 1.2));
      for (let k = 0; k < n; k++) {
        const ang = k / n * 6.283, dx = Math.cos(ang), dy = Math.sin(ang); let x = L.x + 0.5, y = L.y + 0.5, depth = 0;
        for (let d = 1; d < R; d++) {
          x += dx; y += dy; const ix = Math.floor(x), iy = Math.floor(y);
          if (ix < 0 || ix >= W || iy >= H) break; if (iy < 0) continue;
          const m = G[iy * W + ix] & 7;
          if (m === AIR) { if (depth) break; continue; }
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
    castLights();
    let p = 0; const x0 = Math.max(0, -camXi), x1 = Math.min(VW, W - camXi);
    for (let vy = 0; vy < VH; vy++) {
      const wy = vy + camYi;
      if (wy < 0 || wy >= H || x1 <= x0) { buf.fill(0, p, p + VW); p += VW; continue; }
      const row = wy * W + camXi;
      if (x0 > 0) buf.fill(0, p, p + x0);
      for (let vx = x0; vx < x1; vx++) {
        const c = G[row + vx];
        let col = c === 0 ? 0 : ((c & 7) === WATER && (wy === 0 || G[row + vx - W] === 0)) ? WSURF : (c & 7) === FIRE ? PAL[FIRE | Math.min(7, (c >> 3) + (((vx * 7 + wy * 3 + (tickN >> 1)) & 3) === 0 ? 2 : 0)) << 3] : PAL[c];
        if (lumUsed && col !== 0) {
          const l = lum[p + vx] & 0xf0;                                  // stepped, to keep the pixel look
          if (l) { const r = col & 255, g = col >> 8 & 255, b = col >> 16 & 255; col = ((col & 0xff000000) | (b + ((Math.max(b, 170) - b) * l >> 8)) << 16 | (g + ((235 - g) * l >> 8)) << 8 | (r + ((255 - r) * l >> 8))) >>> 0; }
        }
        buf[p + vx] = col;
      }
      if (x1 < VW) buf.fill(0, p + x1, p + VW);
      p += VW;
    }
    tctx.putImageData(img, 0, 0); cx.drawImage(tcv, 0, 0);
  }
  function draw() {
    camXi = Math.round(camX + (shake ? (rnd() - 0.5) * shake : 0)); camYi = Math.round(camY + (shake ? (rnd() - 0.5) * shake : 0));
    cx.drawImage(sky, 0, 0);
    if (skyFlash > 0) { cx.fillStyle = 'rgba(220,230,255,' + (skyFlash * 0.55).toFixed(3) + ')'; cx.fillRect(0, 0, VW, VH); }
    for (let i = 0; i < clouds.length; i++) cx.drawImage(clouds[i].c, Math.round(clouds[i].x), clouds[i].y - Math.round((camY - (H - VH)) * 0.15));
    if (ENV.sky === 'jello') fridgeBuild(); else if (ENV.sky === 'yard') yardBuild();
    for (let i = 0; i < hills.length; i++) { const h = hills[i]; const ox = -Math.round(clamp(camX * h.par + 40, 0, 260)), oy = -Math.round((camY - (H - VH)) * h.par); cx.drawImage(h.c, ox, oy); if (ENV.sky === 'cheese') drawRoom(i, ox, oy); else if (ENV.sky === 'yard') drawYard(i, ox, oy); }
    if (ENV.sky === 'cheese') drawMouse();
    for (let i = 0; i < ufos.length; i++) {                               // in the sky, behind the ground
      const u = ufos[i], x = Math.round(u.x), y = Math.round(u.y), w = u.big ? 9 : 6, bl = (tickN >> 3);
      cx.fillStyle = '#141226'; cx.fillRect(x - w - 1, y - 1, w * 2 + 3, 4); cx.fillRect(x - 3, y - 5, 7, 5);
      cx.fillStyle = '#4ff0ff'; cx.fillRect(x - 2, y - 4, 5, 3); cx.fillStyle = '#c8fbff'; cx.fillRect(x - 2, y - 4, 2, 1);
      cx.fillStyle = '#9aa3b4'; cx.fillRect(x - w, y, w * 2 + 1, 2); cx.fillStyle = '#d8dce8'; cx.fillRect(x - w + 1, y, w * 2 - 1, 1);
      for (let k = -w + 1; k < w; k += 3) { cx.fillStyle = ((k + bl) % 3 + 3) % 3 === 0 ? '#ffe14f' : ((k + bl) % 3 + 3) % 3 === 1 ? '#ff4fd8' : '#7dff5a'; cx.fillRect(x + k, y + 1, 1, 1); }
      if ((bl & 3) === 0) { cx.fillStyle = 'rgba(79,240,255,.35)'; cx.fillRect(x - 1, y + 3, 3, 2); }
    }
    for (let i = 0; i < tanks.length; i++) if (tanks[i].alive) drawTank(tanks[i]);
    drawTerrain();
    if (VW > W) { cx.fillStyle = 'rgba(12,10,30,.55)'; cx.fillRect(0, 0, -camXi, VH); cx.fillRect(W - camXi, 0, VW - (W - camXi), VH); }
    for (let i = 0; i < smokes.length; i++) {
      const m = smokes[i]; if (m.wait > 0) continue;
      const p = 1 - m.life / m.max, x = Math.round(m.x) - camXi, y = Math.round(m.y) - camYi;
      disc(x, y, m.r * (0.55 + p * 0.9), m.col ? m.col : m.hot && p < 0.12 ? '#ff9a3c' : m.hot && p < 0.22 ? '#8a4a50' : p < 0.55 ? '#4e4660' : '#6a6480', p < 0.3 ? 0 : p < 0.65 ? 1 + ((x + y) & 1) : 3);
    }
    for (let i = 0; i < grains.length; i++) { const g = grains[i], c = PAL[g.c & 63]; cx.fillStyle = 'rgb(' + (c & 255) + ',' + (c >> 8 & 255) + ',' + (c >> 16 & 255) + ')'; cx.fillRect((g.x | 0) - camXi - (g.sz >> 1), (g.y | 0) - camYi - (g.sz ? g.sz - 1 : 0), g.sz || 1, g.sz || 1); }
    for (let i = 0; i < sparks.length; i++) { const p = sparks[i]; cx.fillStyle = p.hot ? HEAT[Math.min(4, (p.life / p.max * 5) | 0)] : p.col; cx.fillRect((p.x | 0) - camXi, (p.y | 0) - camYi, 1, 1); }
    for (let i = 0; i < shots.length; i++) {
      const s = shots[i], x = Math.round(s.x) - camXi, y = Math.round(s.y) - camYi, big = s.w.r > 18 || s.roll;
      if (s.w.drone && y >= 2) {
        cx.fillStyle = '#141226'; cx.fillRect(x - 3, y - 2, 7, 4); cx.fillStyle = '#8a88a0'; cx.fillRect(x - 2, y - 1, 5, 2);
        cx.fillStyle = (tickN >> 2) & 1 ? '#ff4f4f' : (s.own ? s.own.team.lite : '#fff3c4'); cx.fillRect(x + (s.vx < 0 ? -2 : 2), y - 1, 1, 1);
        cx.fillStyle = '#d8d2e8'; cx.fillRect(x - ((tickN & 1) ? 4 : 2), y - 3, (tickN & 1) ? 9 : 5, 1); continue;
      }
      if (s.w.disco && y >= 2) { cx.fillStyle = '#141226'; cx.fillRect(x - 1, y - 1, 3, 3); cx.fillStyle = NEON[((s.hue || 0) + (tickN >> 2)) % NEON.length]; cx.fillRect(x, y, 1, 1); if (tickN % 3 === 0) sparks.push({ x: s.x, y: s.y, vx: 0, vy: 0, life: 0.3, col: NEON[((s.hue || 0) + (tickN >> 2)) % NEON.length], g: 0.1 }); continue; }
      if (s.roll) { cx.fillStyle = '#141226'; cx.fillRect(x - 2, y - 3, 5, 5); cx.fillStyle = '#8a88a0'; cx.fillRect(x - 1, y - 2, 3, 3); const q = (s.roll.dist >> 1) & 3; cx.fillStyle = '#fff3c4'; cx.fillRect(x - 1 + (q === 1 || q === 2 ? 2 : 0), y - 2 + (q > 1 ? 2 : 0), 1, 1); continue; }
      if (y < 2) { cx.fillStyle = '#fff3c4'; const ax = clamp(x, 4, VW - 5); cx.fillRect(ax, 3, 1, 1); cx.fillRect(ax - 1, 4, 3, 1); cx.fillRect(ax - 2, 5, 5, 1); digits(String(Math.min(999, Math.round(-(s.y - camYi)))), ax, 9, '#fff3c4'); continue; }
      cx.fillStyle = '#141226'; cx.fillRect(x - 1 - (big ? 1 : 0), y - 1 - (big ? 1 : 0), big ? 4 : 3, big ? 4 : 3);
      cx.fillStyle = s.w.fill === WATER ? '#bfe6ff' : s.w.fill ? '#c98a4a' : s.w.mud ? '#8a7a5a' : '#fff3c4'; cx.fillRect(x - (big ? 1 : 0), y - (big ? 1 : 0), big ? 2 : 1, big ? 2 : 1);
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
          for (let k = 0; k < n; k++) { if (q > 0.5 && (k & 1)) continue; if (q > 0.8 && (k & 2)) continue; const a = k / n * 6.283, px = Math.round(x + Math.cos(a) * ring), py = Math.round(y + Math.sin(a) * ring); cx.fillRect(px, py, q < 0.3 ? 2 : 1, q < 0.3 ? 2 : 1); }
        }
      } else if (b.kind === 'disco') {
        if (p < 0.75) disc(x, y, r, ((b.t * 24) | 0) & 1 ? b.col2 : b.col, p < 0.4 ? 0 : 1 + ((b.t * 30) & 1));
        if (p < 0.35) disc(x, y, r * 0.5, '#ffffff');
      } else if (p < 0.5) disc(x, y, r, b.kind === 'water' ? '#bfe6ff' : b.kind === 'mud' ? '#8a7a5a' : '#d0a070', 1 + ((b.t * 30) & 1));
    }
    for (let i = 0; i < bullets.length; i++) { const b = bullets[i], x = Math.round(b.x) - camXi, y = Math.round(b.y) - camYi; cx.fillStyle = '#ffe27a'; cx.fillRect(x, y, 1, 1); cx.fillStyle = '#ff9a3c'; cx.fillRect(Math.round(b.x - b.vx * 0.006) - camXi, Math.round(b.y - b.vy * 0.006) - camYi, 1, 1); }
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
    for (let i = 0; i < planes.length; i++) { const P = planes[i], px = Math.round(P.x) - 12 - camXi, py = Math.round(P.y) - 4 - camYi; cx.drawImage(P.heli ? heliSprite(P.dir) : planeSprite(P.dir), px, py); if (P.heli) { const rw = (tickN >> 1) & 1 ? 22 : 8; cx.fillStyle = '#141226'; cx.fillRect(px + (P.dir > 0 ? 13 : 11) - (rw >> 1), py, rw, 1); cx.fillRect(px + (P.dir > 0 ? 0 : 23), py + 1 + ((tickN >> 1) & 1), 1, 2); } }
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
        for (let d = 8; d < 46; d += 3) if ((d + sp) & 1) cx.fillRect(Math.round(x + Math.cos(a) * d), Math.round(y + Math.sin(a) * d), 1, 1);
      }
      disc(x, y, 5, '#141226'); disc(x, y, 4, '#8a94a6');
      for (let dy = -3; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++) { if (dx * dx + dy * dy > 10) continue; const q = (dx + dy * 2 + sp) % 5; if (((dx + sp) & 1) === (dy & 1)) { cx.fillStyle = q === 0 ? '#ffffff' : q === 2 ? NEON[(dx + dy + sp + 12) % NEON.length] : '#c8d0e0'; cx.fillRect(x + dx, y + dy, 1, 1); } }
      cx.fillStyle = '#ffffff'; cx.fillRect(x - 2, y - 2, 1, 1);
    }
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
    if (state === 'aim' && cur >= 0) {
      const t = tanks[cur], x = t.x - camXi, y = t.y - camYi, bob = Math.round(Math.sin(time * 6));
      cx.fillStyle = '#141226'; cx.fillRect(x - 3, y - 21 + bob, 7, 3); cx.fillRect(x - 2, y - 18 + bob, 5, 2); cx.fillRect(x - 1, y - 16 + bob, 3, 2);
      cx.fillStyle = t.team.lite; cx.fillRect(x - 2, y - 20 + bob, 5, 1); cx.fillRect(x - 1, y - 19 + bob, 3, 2); cx.fillRect(x, y - 17 + bob, 1, 2);
      if (!t.cpu) {
        const m = muzzle(t), v = speedOf(t.p); let px = m.x, py = m.y, vx = m.c * v, vy = -m.s * v;
        const beam = WEAPONS[t.w].beam || WEAPONS[t.w].cone; if (WEAPONS[t.w].gun) { const v2 = speedOf(100); vx = m.c * v2; vy = -m.s * v2; }
        for (let k = 1; k <= 30; k++) { if (beam) { vx = m.c * 110; vy = -m.s * 110; } else { vy += GRAV * DT; vx += wind * WIND_K * DT; } px += vx * DT; py += vy * DT; if (k % 5 === 0) { const dx = Math.round(px) - camXi, dy = Math.round(py) - camYi; cx.fillStyle = '#141226'; cx.fillRect(dx - 1, dy - 1, 3, 3); cx.fillStyle = k % 10 ? '#e0d4a8' : '#fff3c4'; cx.fillRect(dx, dy, 1, 1); } }   // each dot ringed dark, so it shows on pale ground and sky alike
      }
    }
    drawWeather();
    for (let i = 0; i < floats.length; i++) { const f = floats[i]; digits('-' + f.n, f.x - camXi, f.y - camYi - f.t * 14, f.t > 1 && ((f.t * 20) | 0) & 1 ? '#141226' : f.col); }
  }

