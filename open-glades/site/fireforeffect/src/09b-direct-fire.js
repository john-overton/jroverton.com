  // ---------- direct fire: rocket salvos, the plasma cannon, buckshot, flechettes, the trooper blaster, the mini ion gun ----------
  // Rockets, plasma balls, pellets and bolts are ordinary shells in `shots`, so shields, jello, walls, the camera and the AI's simShot
  // treat them like any other; this file adds how they leave the barrel, what they do each tick and what they do when they strike.
  // Pellets and bolts (s.range) ignore wind (s.jet), drop at s.drop of gravity, and are spent after s.range of travel.
  let dfRays = [], dfSndT = -1;                                           // mini ion beams under way; the last tick a pellet made a sound
  const DF_ZAP = { id: 'zap', r: 6, dmg: 12 }, DF_CHARGE = 0.45, DF_BURN = 1.6, DF_FADE = 0.2;
  const DF_R = Math.random;                                               // looks only (trails, glints), so off the shared dice
  // one round of a rocket salvo, rocket barrage, plasma cannon or blaster burst; false if the salvo is not one of these
  function dfVolley(t, sv) {
    const w = sv.w; if (!w.rocket && !w.pball && !w.bolt) return false;
    const m = muzzle(t), n = w.salvo - sv.left, rad = Math.PI / 180; let a = t.a * rad, v;
    if (w.bolt) { a += (rnd() - 0.5) * w.spread * rad; v = w.speed; }    // famously inaccurate, and the trigger does not care about the power dial
    else { if (w.fan) a += (rnd() - 0.5) * w.fan * rad; v = speedOf(t.p) * (1 + (rnd() * 2 - 1) * (w.rocket ? 0.05 : 0.02)); }
    const c = Math.cos(a), s = Math.sin(a), sh = { x: m.x, y: m.y, vx: c * v, vy: -s * v, w: w, own: t, t: 0, wet: false, kid: true };
    if (w.bolt) { sh.jet = true; sh.range = W * w.range; sh.run = 0; }
    shots.push(sh);
    if (w.rocket) {                                                       // a back-blast out of the rear of the tube, a lick of flame out of the front
      for (let i = 0; i < 4; i++) smoke(m.x - c * (14 + i * 4), m.y + s * (14 + i * 4), 1.5 + DF_R() * 2, 0.5 + DF_R() * 0.4, -c * (30 + DF_R() * 20), s * 30 - 6, 0);
      for (let i = 0; i < 5; i++) ember(m.x, m.y, c * (40 + DF_R() * 60) + (DF_R() - 0.5) * 40, -s * (40 + DF_R() * 60) + (DF_R() - 0.5) * 40, 0.12 + DF_R() * 0.15, 0.2);
      light(m.x, m.y, 18, 0.08); shake = Math.max(shake, 1);
      if (n % (w.gap < 0.08 ? 3 : 1) === 0) snd('rocket');                  // SOUND: rocket launch whoosh (short, punchy; plays every round of the barrage, every third of the salvo)
    } else if (w.pball) {
      for (let i = 0; i < 12; i++) sparks.push({ x: m.x, y: m.y, vx: c * 50 + (DF_R() - 0.5) * 80, vy: -s * 50 + (DF_R() - 0.5) * 80, life: 0.25 + DF_R() * 0.2, col: i & 1 ? '#4ff0ff' : '#ffffff', g: 0 });
      light(m.x, m.y, 44, 0.2, 1); shake = Math.max(shake, 2.5); snd('pball');   // SOUND: plasma cannon shot (a heavy electric thump)
    } else {
      for (let i = 0; i < 4; i++) sparks.push({ x: m.x, y: m.y, vx: c * 40 + (DF_R() - 0.5) * 50, vy: -s * 40 + (DF_R() - 0.5) * 50, life: 0.15 + DF_R() * 0.1, col: i & 1 ? '#ff4f4f' : '#ffd0d0', g: 0 });
      light(m.x, m.y, 16, 0.06); snd('blaster');                          // SOUND: blaster bolt ("pew", a little different each shot)
    }
    t.flash = 0; sv.next = w.cad ? 1 / (w.cad[0] + rnd() * (w.cad[1] - w.cad[0])) : w.gap || 0.13; --sv.left;   // the salvo is done at 0 (salvoStep); cad: rounds a second, uneven, like a finger on a trigger
    return true;
  }
  // the shotguns fire all at once; the mini ion gun charges up a beam
  function dfFire(t, w, m) {
    if (w.ray) { dfRays.push({ own: t, w: w, x: m.x, y: m.y, c: m.c, s: m.s, t: 0, len: 0, go: false, acc: [] }); light(m.x, m.y, 30, DF_CHARGE, 0.8); snd('ioncharge'); return; }   // SOUND: mini ion charge (shorter and higher than the ion cannon's)
    const rad = Math.PI / 180;
    for (let i = 0; i < w.pellets; i++) {
      const a = (t.a + (rnd() - 0.5) * w.spread) * rad, v = w.speed * (0.95 + rnd() * 0.1);
      shots.push({ x: m.x, y: m.y, vx: Math.cos(a) * v, vy: -Math.sin(a) * v, w: w, own: t, t: 0, wet: false, kid: true, jet: true, drop: w.drop || 0, range: W * w.range, run: 0 });
    }
    for (let i = 0; i < 14; i++) ember(m.x, m.y, m.c * (60 + DF_R() * 110) + (DF_R() - 0.5) * 50, -m.s * (60 + DF_R() * 110) + (DF_R() - 0.5) * 50, 0.12 + DF_R() * 0.18, 0.2);
    for (let i = 0; i < 4; i++) smoke(m.x + m.c * i * 3, m.y - m.s * i * 3, 2 + DF_R() * 2, 0.5 + DF_R() * 0.4, m.c * (20 - i * 4), -m.s * (20 - i * 4) - 4, i * 0.03);
    light(m.x, m.y, 30, 0.12); shake = Math.max(shake, w.r ? 3 : 2); snd(w.r ? 'shotgun' : 'flechette');   // SOUND: buckshot: a shotgun blast; flechette: a sharper, hissing crack
  }
  // each tick in flight, before the shells move: pellet drop and range, rocket smoke, plasma glow, and the mini ion beams
  function dfStep() {
    for (let i = shots.length - 1; i >= 0; i--) {
      const s = shots[i], w = s.w;
      if (s.range) {
        if (s.drop) s.vy += GRAV * DT * s.drop;
        const v = Math.sqrt(s.vx * s.vx + s.vy * s.vy); s.run += v * DT;
        if (s.run >= s.range || s.t > 4 || v < 40) {                      // spent: it just drops out of the fight (water soaks it up fast)
          shots.splice(i, 1); sparks.push({ x: s.x, y: s.y, vx: s.vx * 0.05, vy: 10, life: 0.3, col: w.bolt ? '#ff4f4f' : '#8a88a0', g: 0.5 }); continue;
        }
        if (w.bolt && (tickN & 1)) sparks.push({ x: s.x, y: s.y, vx: 0, vy: 0, life: 0.12, col: '#ff4f4f', g: 0 });
      } else if (w.rocket && !s.wet) {                                    // a rocket's motor: a short smoky trail and a flicker of flame
        ember(s.x - s.vx * 0.012, s.y - s.vy * 0.012, -s.vx * 0.2 + (DF_R() - 0.5) * 30, -s.vy * 0.2 + (DF_R() - 0.5) * 30, 0.08 + DF_R() * 0.1, 0.1);
        if (DF_R() < 0.4) smoke(s.x - s.vx * 0.02, s.y - s.vy * 0.02, 0.8 + DF_R() * (w.r > 6 ? 1.8 : 1), 0.35 + DF_R() * 0.35, -s.vx * 0.05, -s.vy * 0.05 - 3, 0);
      } else if (w.pball) {                                               // a plasma ball glows, and sheds sparks
        if ((tickN & 1) === 0) light(s.x, s.y, 28, 0.05, 0.9);
        if (sparks.length < 900) sparks.push({ x: s.x + (DF_R() - 0.5) * 4, y: s.y + (DF_R() - 0.5) * 4, vx: (DF_R() - 0.5) * 24, vy: (DF_R() - 0.5) * 24, life: 0.2 + DF_R() * 0.15, col: DF_R() < 0.5 ? '#4ff0ff' : '#c8fbff', g: 0 });
      }
    }
    if (dfRays.length) dfStepRays();
  }
  // a direct-fire shell that struck something: called by updateShots instead of burst for pellets, bolts and plasma balls
  // water flashed to steam around x, y (r: how wide); and jello melted: the middle gone, the rim left runny
  function dfBoil(x, y, r) {
    for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) { if (dx * dx + dy * dy > r * r + 1) continue; const px = x + dx, py = y + dy; if (px < 0 || px >= W || py < 0 || py >= H) continue; const i = py * W + px; if ((G[i] & 7) === WATER) { G[i] = 0; if (DF_R() < 0.12 && sparks.length < 900) steam(px, py); } }
  }
  function dfMelt(x, y, r) {
    for (let dy = -r - 1; dy <= r + 1; dy++) for (let dx = -r - 1; dx <= r + 1; dx++) { const d2 = dx * dx + dy * dy; if (d2 > (r + 1) * (r + 1) + 1) continue; const px = x + dx, py = y + dy; if (px < 0 || px >= W || py < 0 || py >= H - FLOOR) continue; const i = py * W + px, m = G[i] & 7; if (m !== DIRT && m !== LOOSE && m !== GOO) continue; G[i] = d2 <= r * r ? 0 : GOO | (G[i] & 0x38); }
  }
  function dfWet(x, y, r) { for (let dy = -r; dy <= r; dy += 3) for (let dx = -r; dx <= r; dx += 3) if ((cell(Math.round(x) + dx, Math.round(y) + dy) & 7) === WATER) return true; return false; }
  function dfHit(s) {
    if (vol) blame = cred(s);                                             // a volley: this pellet's firer (08b-volley.js)
    const w = s.w, x = Math.round(s.x), y = Math.round(s.y);
    if (w.pball) {                                                        // a real blast, with a plasma flare on top
      const wet = dfWet(s.x, s.y, w.r + 4), sm0 = smokes.length;
      burst(s.x, s.y, w, s); smokes.length = Math.min(smokes.length, sm0);   // plasma burns clean: no smoke off it
      if (wet) { dfBoil(x, y, Math.round(w.r * 0.6)); for (let k = 0; k < 26; k++) steam(x + (DF_R() - 0.5) * w.r * 1.6, y - DF_R() * w.r * 0.6); }   // but water it touches goes up as steam
      for (let k = 0; k < 24; k++) { const a = DF_R() * 6.283, v = 40 + DF_R() * 110; sparks.push({ x: x, y: y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 20, life: 0.3 + DF_R() * 0.4, col: k % 3 ? '#4ff0ff' : '#ffffff', g: 0.4 }); }
      light(x, y, 60, 0.3, 1); snd('pboom');                              // the bang has a crackle of electric shock on top
      for (let k = 0; k < 7; k++) { const a = DF_R() * 6.283, v = 10 + DF_R() * 22; epFx.push({ kind: 'pz', x: x + Math.cos(a) * 4, y: y + Math.sin(a) * 4, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 8, r: 4 + DF_R() * 4, s: DF_R() * 9, t0: time, dur: 0.8 + DF_R() * 0.7 }); }   // little charged clouds drift out of it, arcing (drawn in 11c-emp-portal.js)
      return;
    }
    if (w.ray) { burst(s.x, s.y, DF_ZAP, s); return; }                   // a mini ion gun thrown out of a burning tank just pops
    if (state === 'flight' && hits.length < 80) hits.push(x, y);
    let t = hitsTank(s.x, s.y, s) || (s.shHit && s.shHit.alive ? s.shHit : null);   // or the energy dome it stopped at (12c-shields.js)
    if (!t) for (let i = 0; i < tanks.length; i++) { const o = tanks[i]; if (o.alive && o.sh && o.sh.kind === 'canopy' && Math.abs(x - o.x) <= 21 && y >= o.y - 37 && y <= o.y - 29) t = o; }   // came down on a canopy
    const sw = scaleW(w);
    if (t) {
      const n = (sw.dmg || 0) * (1 - (w.fall || 0) * Math.min(1, (s.run || 0) / (s.range || 1)));   // buckshot loses bite the further it has gone
      damage(t, n, s.vy > 150 || y < t.y - 22 ? t.y - 40 : t.y, false, w.energy ? 3 : 1);   // struck by the shot itself (and a bolt is energy)
    }
    if (sw.r) {                                                           // buckshot: a little pock in the ground
      const r = sw.r, r2 = r * r;
      for (let dy = -r - 1; dy <= r + 1; dy++) for (let dx = -r - 1; dx <= r + 1; dx++) {
        const px = x + dx, py = y + dy, d2 = dx * dx + dy * dy; if (px < 0 || px >= W || py < 0 || py >= H - FLOOR || d2 > (r + 1) * (r + 1)) continue;
        const i = py * W + px, c = G[i], m = c & 7; if (m === AIR || m === WATER || m === FIRE) continue;
        if (m === ROCK || d2 > r2) { if (m !== MUD && DF_R() < 0.6) G[i] = m | SCORCH << 3; continue; }
        G[i] = 0; if (rnd() < 0.15) throwGrain(px, py, LOOSE | (c & 0x38), x, y, 60);
      }
    }
    const col = w.bolt ? '#ff4f4f' : t ? '#ffe27a' : ENV.b.top;
    for (let k = 0; k < (w.bolt ? 6 : 3); k++) sparks.push({ x: x, y: y, vx: -s.vx * 0.06 + (DF_R() - 0.5) * 50, vy: -s.vy * 0.06 - 15 - DF_R() * 30, life: 0.2 + DF_R() * 0.2, col: k & 1 ? col : '#ffffff', g: 0.8 });
    if (w.bolt) { light(x, y, 14, 0.08); if (!t && solid(cell(x, y)) && (G[y * W + x] & 7) !== ROCK && y < H - FLOOR) G[y * W + x] = (G[y * W + x] & 7) | SCORCH << 3; }   // a scorch mark, no crater
    if (!t && tickN !== dfSndT) { dfSndT = tickN; snd(ENV.b.station ? 'clink' : w.bolt ? 'steam' : 'thud'); }   // SOUND: pellet/dart/bolt hitting the ground (one per tick at most)
  }
  // ---- the mini ion gun: an ion beam along the barrel, right across the field. It boils its way into the ground ahead of it
  // (a few pixels a tick, never through bedrock), burns whatever tank stands in it and carries it along the way the beam runs.
  function dfReach(R, eat) {                                              // how far the beam gets now; eats up to `eat` pixels of ground on the way
    let d = 0; R.dome = null;
    for (; d < 2600; d++) {
      const x = R.x + R.c * d, y = R.y - R.s * d, ix = Math.round(x), iy = Math.round(y);
      if (ix < 0 || ix >= W || iy >= H - FLOOR || iy < -300) break;
      if (d > 4 && (R.dome = shDomeAt(x, y, R.own))) break;               // an energy shield stops the beam at its dome (12c-shields.js)
      if (iy < 0) continue;
      const c = G[iy * W + ix];
      if (!solid(c)) { if ((c & 7) === WATER) { for (let q = -2; q <= 2; q++) { const px = Math.round(x + R.s * q), py = Math.round(y + R.c * q); if (px >= 0 && px < W && py >= 0 && py < H && (G[py * W + px] & 7) === WATER) G[py * W + px] = 0; } if (DF_R() < 0.08) steam(ix, iy); } continue; }   // water in the beam is gone: steam
      if (eat <= 0) break;
      eat--;
      for (let q = -2; q <= 2; q++) {                                     // a slice across the beam
        const px = Math.round(x + R.s * q), py = Math.round(y + R.c * q); if (px < 0 || px >= W || py < 0 || py >= H - FLOOR) continue;
        const i = py * W + px, m = G[i] & 7; if (m === AIR) continue;
        if (m === ROCK) { if (rnd() < 0.12) G[i] = 0; else G[i] = ROCK | SCORCH << 3; continue; }
        G[i] = 0; if (DF_R() < 0.06) ember(px, py, (DF_R() - 0.5) * 60 - R.c * 30, -30 - DF_R() * 70, 0.3 + DF_R() * 0.5, 0.6);
      }
      if (solid(G[iy * W + ix])) break;                                   // bedrock it could not shift this time
    }
    return d;
  }
  function dfShove(t, dir) {                                              // the beam carries a tank one pixel along: up small steps, not through walls
    const nx = t.x + dir; if (nx < 16 || nx > W - 17) return;
    let ny = t.y, up = 0;
    while (up <= 3 && (solid(cell(nx + dir * 9, ny - 1)) || solid(cell(nx, ny - 1)))) { ny--; up++; }
    if (up > 3) return;
    t.x = nx; t.y = ny;
  }
  function dfStepRays() {
    for (let i = dfRays.length - 1; i >= 0; i--) {
      const R = dfRays[i], w = R.w; R.t += DT; if (vol) blame = R.own;
      if (tanks.indexOf(R.own) < 0 || R.t > DF_CHARGE + DF_BURN + DF_FADE) { dfRays.splice(i, 1); continue; }   // done (or left over from a round that is gone)
      if (R.t < DF_CHARGE) { R.len = dfReach(R, 0); if (tickN % 3 === 0) sparks.push({ x: R.x + (DF_R() - 0.5) * 6, y: R.y + (DF_R() - 0.5) * 6, vx: 0, vy: -10, life: 0.2, col: '#4ff0ff', g: 0 }); continue; }
      if (!R.go) {
        R.go = true; snd('ion');                                          // SOUND: mini ion beam (a thinner, higher ion hum, about 1.6 s)
        R.len = dfReach(R, 0);
        if (hits.length < 78) hits.push(Math.round(R.x), Math.round(R.y), Math.round(clamp(R.x + R.c * R.len, 0, W)), Math.round(R.y - R.s * R.len));
      }
      if (R.t > DF_CHARGE + DF_BURN) continue;                            // fading out
      R.len = dfReach(R, 4);
      const ex = R.x + R.c * R.len, ey = R.y - R.s * R.len;
      if (R.dome) shBeam(R.dome, w.dmg / (DF_BURN * 60), ex, ey);         // playing on an energy dome: the shield takes the burn (12c-shields.js)
      if (ex > 0 && ex < W - 1 && ey < H - 2) {                           // where it is boiling into the ground
        if (tickN % 4 === 0) { light(ex, ey, 50, 0.12, 1); if (DF_R() < 0.6) smoke(ex, ey - 2, 2 + DF_R() * 2, 0.6 + DF_R() * 0.6, (DF_R() - 0.5) * 12, -18); }
        for (let k = 0; k < 2; k++) ember(ex, ey, -R.c * 40 + (DF_R() - 0.5) * 70, R.s * 40 - 20 - DF_R() * 50, 0.2 + DF_R() * 0.4, 0.6);
      }
      if (tickN % 6 === 0) light(R.x + R.c * R.len * 0.5, R.y - R.s * R.len * 0.5, 90, 0.12, 0.6);
      shake = Math.max(shake, 1.5);
      for (let n = 0; n < tanks.length; n++) {
        const o = tanks[n]; if (!o.alive || o === R.own || o === R.dome) continue;   // behind its own energy dome: the shield took it (above)
        const dx = o.x - R.x, dy = (o.y - 6) - R.y, d = dx * R.c - dy * R.s, side = Math.abs(dx * R.s + dy * R.c);
        if (d < -12 || d > R.len + 12 || side > 13) continue;
        o.burn += w.dmg / (DF_BURN * 60) * (1 - side / 26);              // about w.dmg over the whole burn for a tank square in the beam (the ion cannon's rate x 0.75)
        if (o.burn >= 3) { damage(o, o.burn | 0, o.y - 6, false, 6); o.burn -= o.burn | 0; }   // 6: an energy beam, for the shields
        R.acc[n] = (R.acc[n] || 0) + R.c * w.push * DT;                   // and carried along the way the beam runs
        while (Math.abs(R.acc[n]) >= 1) { const dir = R.acc[n] > 0 ? 1 : -1; R.acc[n] -= dir; dfShove(o, dir); }
        if (tickN & 1) sparks.push({ x: o.x + (DF_R() - 0.5) * 24, y: o.y - 4 - DF_R() * 12, vx: R.c * 60, vy: -R.s * 60 - 20, life: 0.25, col: DF_R() < 0.5 ? '#4ff0ff' : '#ffffff', g: 0.3 });
      }
    }
  }
  function dfBand(x0, y0, x1, y1, h, col, dith) {                         // a band h either side of a line, drawn a column (or a row) at a time, only where it is on screen
    cx.fillStyle = col; const dx = x1 - x0, dy = y1 - y0;
    if (Math.abs(dx) >= Math.abs(dy)) {
      const k = dx ? dy / dx : 0, hh = Math.round(h * Math.sqrt(1 + k * k)), a = Math.max(0, Math.ceil(Math.min(x0, x1))), b = Math.min(VW, Math.floor(Math.max(x0, x1)));
      for (let x = a; x <= b; x++) { if (dith && ((x + tickN) & 1)) continue; cx.fillRect(x, Math.round(y0 + (x - x0) * k) - hh, 1, hh * 2 + 1); }
    } else {
      const k = dx / dy, hh = Math.round(h * Math.sqrt(1 + k * k)), a = Math.max(0, Math.ceil(Math.min(y0, y1))), b = Math.min(VH, Math.floor(Math.max(y0, y1)));
      for (let y = a; y <= b; y++) { if (dith && ((y + tickN) & 1)) continue; cx.fillRect(Math.round(x0 + (y - y0) * k) - hh, y, hh * 2 + 1, 1); }
    }
  }
  function drawRays() {                                                   // the ion cannon's colours, on a beam a quarter of its width
    for (let i = 0; i < dfRays.length; i++) {
      const R = dfRays[i], x0 = R.x - camXi, y0 = R.y - camYi, fl = ((R.t * 30) | 0) & 1;
      if (R.t < DF_CHARGE) {                                              // charging: a flickering thread down the line it will take
        const L = R.len * Math.min(1, R.t / DF_CHARGE * 1.5); if (fl || R.t > DF_CHARGE * 0.6) dfBand(x0, y0, x0 + R.c * L, y0 - R.s * L, 0, fl ? '#4ff0ff' : '#ffffff', R.t < DF_CHARGE * 0.5);
        disc(Math.round(x0), Math.round(y0), 1 + Math.round(R.t / DF_CHARGE * 3), '#c8fbff'); continue;
      }
      const f = R.t > DF_CHARGE + DF_BURN ? 1 - (R.t - DF_CHARGE - DF_BURN) / DF_FADE : 1, x1 = x0 + R.c * R.len, y1 = y0 - R.s * R.len, hw = Math.max(0, Math.round((4 - fl) * f));
      dfBand(x0, y0, x1, y1, hw + 2, '#2a8fd8', true);
      if (f > 0.25) dfBand(x0, y0, x1, y1, hw, '#4ff0ff', false);
      if (f > 0.5) dfBand(x0, y0, x1, y1, Math.max(1, hw - 2), '#c8fbff', false);
      dfBand(x0, y0, x1, y1, 0, '#ffffff', f < 0.5);
      if (f > 0.4) { disc(Math.round(x0), Math.round(y0), 3 + fl, '#ffffff'); if (R.x + R.c * R.len > 0 && R.x + R.c * R.len < W - 1) { disc(Math.round(x1), Math.round(y1), 4 + fl, '#ffffff'); disc(Math.round(x1), Math.round(y1), 7, '#c8fbff', 1 + fl); } }
    }
  }
  // the computer with a shotgun or a blaster: lay it straight on the target if a pellet would get there; null if none would (out of range, or behind a hill)
  function dfAim(t, wi, foe, A) {
    const w = WEAPONS[wi]; if (!w.pellets && !w.bolt) return null;
    const keep = t.a, mz = muzzle(t), ok = [], range = W * w.range; let a0 = Math.atan2(-((foe.y - 6) - mz.y), foe.x - mz.x) * 180 / Math.PI;
    if (a0 < -90) a0 += 360; a0 = clamp(a0, 0, 180);                     // the barrel cannot dip below level: try the flattest it has
    for (let a = Math.round(a0) - 12; a <= Math.round(a0) + 12; a++) {
      if (a < 0 || a > 180) continue;
      t.a = a; const m = muzzle(t); t.a = keep;
      const r = a * Math.PI / 180, s = { x: m.x, y: m.y, vx: Math.cos(r) * w.speed, vy: -Math.sin(r) * w.speed, own: t, t: 0, jet: true }; let run = 0;
      for (let k = 0; k < 400; k++) {
        if (w.drop) s.vy += GRAV * DT * w.drop; run += Math.sqrt(s.vx * s.vx + s.vy * s.vy) * DT; if (run > range) break;
        const q = stepShot(s, false); if (q === 1 && hitsTank(s.x, s.y, s) === foe) ok.push(a); if (q) break;
      }
    }
    t.a = keep; if (!ok.length) return null;
    const k = rnd() < A.acc ? 0.2 : 1;
    return { a: clamp(Math.round(ok[ok.length >> 1] + (rnd() + rnd() + rnd() - 1.5) * k * 4), 0, 180), p: t.p, w: wi };   // the middle of the angles that hit, give or take
  }
