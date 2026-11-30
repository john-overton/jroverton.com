  // ---------- weather ----------
  const BOLT = { id: 'bolt', r: 7, dmg: 18 }, METEOR = { id: 'meteor', r: 11, dmg: 28 };
  let wxT = 6, farT = 4, bolts = [], meteors = [], skyFlash = 0, ufos = [], ufoT = 5, metT = 10;
  function spawnMeteor() {                                                 // starts far above the top of the view and comes down steeply
    const tx = 20 + rnd() * (W - 40), vy = 260 + rnd() * 90, y0 = Math.min(camY, 0) - 620, t = (groundAt(tx) - y0) / vy; let vx = (rnd() < 0.5 ? 1 : -1) * (20 + rnd() * 40), x0 = tx - vx * t;
    if (x0 < 5 || x0 > W - 5) { vx = -vx; x0 = tx - vx * t; } if (x0 < 5 || x0 > W - 5) { vx *= 0.2; x0 = tx - vx * t; }
    meteors.push({ x: x0, y: y0, vx: vx, vy: vy, w: METEOR, own: null, t: 1, kid: true, wet: false, calm: true, jet: true }); snd('drop');
  }
  function lightning(x) {
    const gy = groundAt(x), pts = []; let px = x + (rnd() - 0.5) * 60;
    for (let y = Math.min(-20, camY - 10); y < gy; y += 7) { px += (x - px) * 0.18 + (rnd() - 0.5) * 12; pts.push(Math.round(px), y); }
    pts.push(x, gy); bolts.push({ pts: pts, t: 0 });
    blast(x, gy, BOLT); light(x, gy - 24, 230, 0.7, 1.5); lights[lights.length - 1].pen = 22; skyFlash = 1; shake = Math.max(shake, 6); snd('thunder');
  }
  function updateWeather() {
    const wx = ENV.weather;
    if (skyFlash > 0) skyFlash = Math.max(0, skyFlash - DT * 3.5);
    for (let i = bolts.length - 1; i >= 0; i--) { bolts[i].t += DT; if (bolts[i].t > 0.28) bolts.splice(i, 1); }
    for (let i = meteors.length - 1; i >= 0; i--) {
      const m = meteors[i], r = stepShot(m, true);
      for (let k = 0; k < 2; k++) ember(m.x, m.y, -m.vx * 0.1 + (rnd() - 0.5) * 20, -m.vy * 0.1 + (rnd() - 0.5) * 20, 0.3 + rnd() * 0.5, 0.1);
      if (r) { meteors.splice(i, 1); if (r === 1) { m.dir = m.vx < 0 ? -1 : 1; burst(m.x, m.y, METEOR, m); } }
    }
    for (let i = ufos.length - 1; i >= 0; i--) { const u = ufos[i]; u.t += DT; u.x += u.vx * DT; u.y += u.vy * DT + Math.sin(u.t * 5) * 0.15; if (u.x < -40 || u.x > SW + 40 || u.y < -30 || u.y > SH * 0.75) ufos.splice(i, 1); }
    if (state !== 'aim' && state !== 'flight' && state !== 'settle') return;
    if (ENV.b.ufos) {                                                     // sightseers: saucers crossing the sky at odd angles
      ufoT -= DT;
      if (ufoT <= 0) { ufoT = 50 + rnd() * 110; const dir = rnd() < 0.5 ? 1 : -1, sp = 35 + rnd() * 90, a = (rnd() - 0.5) * 0.9; ufos.push({ x: dir > 0 ? -20 : SW + 20, y: SH * (0.06 + rnd() * 0.4), vx: dir * sp * Math.cos(a), vy: sp * Math.sin(a) * 0.6, t: 0, big: rnd() < 0.3 }); snd('ufo'); }
    }
    if (ENV.b.meteors && wx !== 'meteor') { metT -= DT; if (metT <= 0) { metT = 12 + rnd() * 20; if (!NET.on || netAuth(cur)) spawnMeteor(); } }   // and the odd meteor, whoever's turn it is
    if (wx === 'rain' || wx === 'storm') {                                // rain really does fill the low ground, slowly
      if (rnd() < (wx === 'storm' ? 0.28 : 0.14)) {
        const x = (rnd() * W) | 0; let y = 0; while (y < H && G[y * W + x] === 0) y++;
        if (y > 2 && y < H) { if ((G[y * W + x] & 7) === FIRE) G[y * W + x] = 0; else G[(y - 1) * W + x] = WATER | (x & 1) << 3; }
      }
    }
    if (wx !== 'storm' && wx !== 'meteor') return;
    if (wx === 'storm') { farT -= DT; if (farT <= 0) { farT = 5 + Math.random() * 7; skyFlash = Math.max(skyFlash, 0.35); snd('thunder', 1); } }   // sheet lightning far off: looks and sound only, so it stays off the shared dice
    wxT -= DT; if (wxT > 0) return;
    if (wx === 'storm') { wxT = 9 + rnd() * 13; if (rnd() < 0.35) { skyFlash = 0.7; snd('thunder', 1); } else if (!NET.on || netAuth(cur)) lightning(20 + ((rnd() * (W - 40)) | 0)); }
    else { wxT = 7 + rnd() * 10; if (!NET.on || netAuth(cur)) spawnMeteor(); }
  }
  function drawWeather() {
    const wx = ENV.weather, mod = function (a, n) { return ((a % n) + n) % n; };
    if (wx === 'rain' || wx === 'storm') {
      cx.fillStyle = 'rgba(170,200,235,.55)';
      for (let i = 0, n = wx === 'storm' ? 190 : 120; i < n; i++) { const sp = 420 + (i % 7) * 34, x = mod(i * 53.7 + time * (wind * 9) - camX * 0.5, VW), y = mod(i * 91.3 + time * sp, VH); cx.fillRect(x | 0, y | 0, 1, 3 + (i % 3)); }
    } else if (wx === 'snow') {
      cx.fillStyle = '#ffffff';
      for (let i = 0; i < 110; i++) { const x = mod(i * 37.1 + Math.sin(time * 0.9 + i) * 7 + time * wind * 4 - camX * 0.5, VW), y = mod(i * 71.9 + time * (20 + (i % 5) * 7), VH); cx.fillRect(x | 0, y | 0, i % 4 ? 1 : 2, 1); }
    } else if (wx === 'dust') {
      cx.fillStyle = 'rgba(' + (ENV.key === 'mars' ? '230,150,100' : '236,200,130') + ',.4)';
      for (let i = 0; i < 70; i++) { const x = mod(i * 61.3 + time * ((wind || 2) * 16 + (wind < 0 ? -40 : 40)) * (0.6 + (i % 5) * 0.2), VW), y = mod(i * 43.7 + Math.sin(time * 0.6 + i) * 6, VH); cx.fillRect(x | 0, y | 0, 5 + (i % 4) * 3, 1); }
    } else if (wx === 'meteor') {
      for (let i = 0; i < 2; i++) { const per = 9 + i * 6.7, win = 0.5 / per, ph = mod(time / per + i * 0.37, 1); if (ph > win) continue; const x0 = mod(i * 197 + Math.floor(time / per) * 131, VW), y0 = (i * 23 + Math.floor(time / per) * 37) % 70, d = ph / win * 90; cx.fillStyle = '#fff3c4'; for (let k = 0; k < 14; k++) if (k < 4 || (k & 1)) cx.fillRect((x0 + d - k * 1.6) | 0, (y0 + d * 0.7 - k * 1.1) | 0, 1, 1); }
    }
    for (let i = 0; i < meteors.length; i++) { const m = meteors[i], x = Math.round(m.x) - camXi, y = Math.round(m.y) - camYi; cx.fillStyle = '#ff9a3c'; cx.fillRect(x - 2, y - 2, 5, 5); cx.fillStyle = '#ffffff'; cx.fillRect(x - 1, y - 1, 3, 3); }
    for (let i = 0; i < bolts.length; i++) {
      const b = bolts[i], p = b.pts; if (b.t > 0.12 && ((b.t * 60) | 0) & 1) continue;
      for (let k = 2; k < p.length; k += 2) { line(p[k - 2] - camXi, p[k - 1] - camYi, p[k] - camXi, p[k + 1] - camYi, '#c8d8ff', b.t < 0.08); line(p[k - 2] - camXi, p[k - 1] - camYi, p[k] - camXi, p[k + 1] - camYi, '#ffffff', false); }
    }
    if (WALL !== 'out') {                                                 // the side walls
      const col = WALL === 'wrap' ? '#4ff0ff' : WALL === 'spring' ? '#7dff5a' : WALL === 'solid' ? '#c8ccd8' : '#ff9a3c';
      for (let sd = 0; sd < 2; sd++) { const x = (sd ? W - 1 : 0) - camXi; if (x < -2 || x > VW + 2) continue; cx.fillStyle = col; for (let y = (tickN >> 3) % 8 - 8; y < VH; y += WALL === 'wrap' ? 4 : 8) cx.fillRect(x - (sd ? 1 : 0) + (WALL === 'spring' && (y >> 3) & 1 ? (sd ? -1 : 1) : 0), y, 2, WALL === 'wrap' ? 2 : WALL === 'solid' ? 8 : 5); }
    }
  }

  // mines sit where they land, drop with the ground, and go off under a tank or in another blast
  function updateMines() {
    for (let i = mines.length - 1; i >= 0; i--) {
      const m = mines[i]; m.t += DT;
      if (m.y < H - FLOOR - 1 && !solid(cell(m.x, m.y + 1))) m.y++;
      if (m.fuse < 0 && m.t > 1) for (let k = 0; k < tanks.length; k++) { const t = tanks[k]; if (t.alive && Math.abs(t.x - m.x) <= 16 && m.y >= t.y - 18 && m.y <= t.y + 3) { m.fuse = 0.05; snd('arm'); } }
      if (m.fuse >= 0) { m.fuse -= DT; if (m.fuse <= 0) { mines.splice(i, 1); blast(m.x, m.y, MINE); } }
    }
  }
  function groundAt(x, from) { x = clamp(Math.round(x), 0, W - 1); for (let y = Math.max(0, from || 0); y < H; y++) if (solid(G[y * W + x])) return y; return H - 1; }
  // called-in strikes: an aircraft's bomb run, a rod dropped from orbit, a beam from the sky
  // sends an aircraft across for a Broken Arrow: a bomber with a load for both sides of the smoke, or (no load) a gunship
  function flyIn(k, dir, w, offs) {
    let top = H; for (let x = 0; x < W; x += 4) top = Math.min(top, groundAt(x));
    const alt = Math.max(12, top - 55), x0 = dir > 0 ? -50 : W + 50;
    if (!w) { planes.push({ x: x0, y: alt + 24, dir: dir, drops: [], own: k.own, heli: true, cx: k.x, spd: 150 }); snd('buzz'); return; }
    const tf = Math.sqrt(2 * Math.max(10, groundAt(k.x) - alt) / GRAV), lead = 60 * tf, drops = [];
    offs.forEach(function (o) { drops.push(k.x - o, k.x + o); });
    drops.sort(function (a, b) { return (a - b) * dir; });
    planes.push({ x: x0, y: alt - (w === NAPALM ? 10 : 0), dir: dir, drops: drops.map(function (t) { return t - dir * lead; }), own: k.own, w: w, spd: 190 }); snd('flyby');
  }
  function updateStrikes() {
    for (let i = strikes.length - 1; i >= 0; i--) {
      const k = strikes[i]; k.t += DT;
      if (k.kind === 'air') {
        if (k.t > 0.7) {
          let top = H; for (let x = 0; x < W; x += 4) top = Math.min(top, groundAt(x));
          const alt = Math.max(12, top - 55), gy = groundAt(k.x), tf = Math.sqrt(2 * Math.max(10, gy - alt) / GRAV), lead = 60 * tf, drops = [];
          for (let n = -3; n <= 3; n++) drops.push(k.x + n * 15 * k.dir - k.dir * lead);
          planes.push({ x: k.dir > 0 ? -50 : W + 50, y: alt, dir: k.dir, drops: drops, own: k.own }); snd('flyby');
          strikes.splice(i, 1);
        }
      } else if (k.kind === 'broken') {                                  // everything in the air, all round the purple smoke and never on it
        if (tickN % 5 === 0) puff(k.x + (rnd() - 0.5) * 4, groundAt(k.x) - 2, 2 + rnd() * 2.5, 1.4 + rnd() * 1.2, (rnd() - 0.5) * 6, -12 - rnd() * 8, 0, '#b06bff');
        const st = k.st || 0;
        if (st < 5 && k.t > [0.8, 1.5, 2.6, 3.4, 4.1][st]) {
          k.st = st + 1; const d = st & 1 ? -k.dir : k.dir;
          if (st === 0 || st === 3) flyIn(k, d, AIRBOMB, [45, 60, 75, 90, 105, 120, 135]); else if (st === 2) flyIn(k, d, NAPALM, [58, 88, 118]); else flyIn(k, d, null);
        }
        if (k.st >= 5) strikes.splice(i, 1);
      } else if (k.kind === 'rod') {
        if (k.t < 0.9) { if (((k.t * 60) | 0) % 12 === 0) snd('lock'); continue; }
        if (!k.go) { k.go = true; k.gy = groundAt(k.x); k.ry = k.gy - 760; snd('rod'); }
        k.ry += 1250 * DT; k.gy = groundAt(k.x);
        if (k.ry >= k.gy) {                                               // a narrow shaft punched deep, bedrock and all
          const gy = k.gy, x = Math.round(k.x);
          for (let d = -6; d < 84; d++) { const hw = Math.round(7 * (1 - Math.max(0, d) / 84 * 0.65)); for (let dx = -hw; dx <= hw; dx++) { const px = x + dx, py = gy + d; if (px < 0 || px >= W || py < 0 || py >= H - FLOOR) continue; const i2 = py * W + px; if (G[i2] !== 0) { if (rnd() < 0.12) throwGrain(px, py, LOOSE | SCORCH << 3, x, gy + 90, 150); G[i2] = 0; } } }
          blast(x, gy + 6, { id: 'rod1', r: 24, dmg: 95, rock: true }); blast(x, Math.min(H - FLOOR - 4, gy + 54), { id: 'rod2', r: 15, dmg: 50, rock: true });
          light(x, gy - 30, 220, 1.2, 1); shake = 16; snd('nuke', 1);
          for (let n = 0; n < 60; n++) ember(x + (rnd() - 0.5) * 8, gy, (rnd() - 0.5) * 90, -120 - rnd() * 220, 0.6 + rnd() * 1.2);
          for (let n = 0; n < 30; n++) smoke(x + (rnd() - 0.5) * 10, gy - n * 3, 3 + rnd() * 4, 2 + rnd() * 1.5, (rnd() - 0.5) * 8, -26 - rnd() * 18, n * 0.03, true);
          strikes.splice(i, 1);
        }
      } else if (k.kind === 'ion') {
        if (k.t < 0.9) { if (!k.ch) { k.ch = true; snd('ioncharge'); } continue; }
        if (!k.go) { k.go = true; snd('ion'); }
        if (k.t > 2.5) { strikes.splice(i, 1); continue; }
        const x0 = Math.round(k.x); let gsum = 0, gn = 0;
        for (let dx = -15; dx <= 15; dx++) {                              // boil the ground away from the top, fastest in the middle
          const px = x0 + dx; if (px < 0 || px >= W) continue;
          let y = 0; while (y < H && (G[y * W + px] & 7) === AIR) y++;
          gsum += y; gn++;
          if (y >= H - FLOOR || rnd() > 0.62 * (1 - Math.abs(dx) / 22)) continue;
          const m = G[y * W + px] & 7;
          if (m === ROCK && rnd() > 0.12) { G[y * W + px] = ROCK | SCORCH << 3; continue; }
          G[y * W + px] = 0;
          if (m === WATER) { if (rnd() < 0.3) steam(px, y); } else if (rnd() < 0.1) ember(px, y, (rnd() - 0.5) * 50, -40 - rnd() * 110, 0.3 + rnd() * 0.7, 0.6);
          if (y + 1 < H && ((G[(y + 1) * W + px] & 7) === DIRT)) G[(y + 1) * W + px] = DIRT | SCORCH << 3;
        }
        k.gy = gn ? gsum / gn : H / 2;
        if (tickN % 4 === 0) { light(x0, k.gy - 8, 120, 0.14, 1); if (rnd() < 0.6) smoke(x0 + (rnd() - 0.5) * 26, k.gy - 2, 2 + rnd() * 3, 0.8 + rnd(), (rnd() - 0.5) * 14, -20); }
        shake = Math.max(shake, 2.5);
        for (let n = 0; n < tanks.length; n++) { const t = tanks[n]; if (!t.alive || Math.abs(t.x - x0) > 20) continue; t.burn += 0.85 * (1 - Math.abs(t.x - x0) / 40); if (t.burn >= 3) { damage(t, t.burn | 0); t.burn -= t.burn | 0; } }
      }
    }
    for (let i = balls.length - 1; i >= 0; i--) {                         // the disco ball: up it goes, then it throws its bombs
      const B = balls[i]; B.t += DT;
      if (B.t < 0.8) {
        const e = 1 - Math.pow(1 - B.t / 0.8, 2.2), ny = B.y0 - B.top * e;
        if (ny < 6 || solid(cell(Math.round(B.x), Math.round(ny) - 4))) { B.top = B.y0 - B.y; } else B.y = ny;
        if (tickN % 2 === 0) sparks.push({ x: B.x + (rnd() - 0.5) * 4, y: B.y + 4, vx: (rnd() - 0.5) * 20, vy: 20 + rnd() * 30, life: 0.4, col: NEON[(tickN >> 1) % NEON.length], g: 0.3 });
        continue;
      }
      if (tickN % 6 === 0) light(B.x, B.y, 70, 0.16, 0.8);
      B.next -= DT;
      if (B.left > 0 && B.next <= 0) {
        const a = rnd() * 6.283, v = 70 + rnd() * 110; B.left--; B.next = 0.11;
        shots.push({ x: B.x, y: B.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 30, w: DISCO, own: B.own, t: 1, kid: true, wet: false, hue: B.left }); snd('pew', B.left);
      }
      if (B.left <= 0 && B.next < -0.25) {
        for (let k = 0; k < 40; k++) { const a = rnd() * 6.283, v = 30 + rnd() * 120; sparks.push({ x: B.x, y: B.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 0.4 + rnd() * 0.7, col: k % 3 ? NEON[k % NEON.length] : '#ffffff', g: 0.5 }); }
        light(B.x, B.y, 90, 0.3); snd('split'); balls.splice(i, 1);
      }
    }
    for (let i = planes.length - 1; i >= 0; i--) {
      const P = planes[i]; P.x += P.dir * (P.spd || 190) * DT;
      while (P.drops.length && (P.x - P.drops[0]) * P.dir >= 0) { P.drops.shift(); shots.push({ x: P.x, y: P.y + 4, vx: P.dir * 60, vy: 12, w: P.w || AIRBOMB, own: P.own, t: 1, kid: true, wet: false, calm: true }); snd('drop'); }
      if (P.heli) {                                                       // a gun run: rakes the ground ahead, and holds fire over the smoke
        const ax = P.x + P.dir * 34, off = Math.abs(ax - P.cx);
        if (tickN % 3 === 0 && off > 40 && off < 140 && ax > 1 && ax < W - 1) {
          const mx = P.x + P.dir * 10, my = P.y + 5, a = Math.atan2(groundAt(ax) - my, ax - mx) + (rnd() - 0.5) * 0.09;
          bullets.push({ x: mx, y: my, vx: Math.cos(a) * 430, vy: Math.sin(a) * 430, own: null, life: 1.2 }); snd('gun');
        }
        if (tickN % 8 === 0) snd('buzz');
      } else
      if (tickN % 3 === 0) sparks.push({ x: P.x - P.dir * 13, y: P.y + 1, vx: -P.dir * 20, vy: 0, life: 0.5, col: '#d8d2e8', g: 0 });
      if (P.x < -70 || P.x > W + 70) planes.splice(i, 1);
    }
  }
  // the plasma cutter: a short cone from the muzzle that eats earth and scorches tanks
  function plasma(t, w, m) {
    const L = 48, x0 = Math.round(m.x), y0 = Math.round(m.y);
    for (let dy = -L; dy <= L; dy++) for (let dx = -L; dx <= L; dx++) {
      const d = dx * m.c - dy * m.s; if (d <= 0 || d > L) continue;
      const side = Math.abs(dx * m.s + dy * m.c); if (side > 3 + d * 0.42) continue;
      const px = x0 + dx, py = y0 + dy; if (px < 0 || px >= W || py < 0 || py >= H - FLOOR) continue;
      const i = py * W + px, mm = G[i] & 7; if (mm === AIR) continue;
      if (mm === ROCK) { if (rnd() < 0.4) G[i] = ROCK | SCORCH << 3; continue; }
      if (mm === WATER) { if (rnd() < 0.05) steam(px, py); } else if (rnd() < 0.03) sparks.push({ x: px, y: py, vx: m.c * 60 + (rnd() - 0.5) * 70, vy: -m.s * 60 - rnd() * 50, life: 0.3 + rnd() * 0.5, col: rnd() < 0.5 ? '#4ff0ff' : '#ffffff', g: 0.6 });
      G[i] = 0;
    }
    for (let i = 0; i < tanks.length; i++) {
      const o = tanks[i]; if (!o.alive || o === t) continue;
      const dx = o.x - m.x, dy = (o.y - 6) - m.y, d = dx * m.c - dy * m.s, side = Math.abs(dx * m.s + dy * m.c);
      if (d > -4 && d < L + 8 && side < 14 + Math.max(0, d) * 0.42) damage(o, w.dmg * (1 - Math.max(0, d) / L * 0.5));
    }
    cones.push({ x: m.x, y: m.y, c: m.c, s: m.s, L: L, t: 0 });
    light(m.x + m.c * 14, m.y - m.s * 14, 80, 0.4, 1); shake = Math.max(shake, 3); snd('plasma');
  }
  // the lance: an instant beam along the barrel that cuts through anything but bedrock
  function lance(t, w, m) {
    let x = m.x, y = m.y; const L = 110 + t.p * 2.2, hit = [];
    for (let d = 0; d < L; d++) {
      x += m.c; y -= m.s; const ix = Math.round(x), iy = Math.round(y);
      if (ix < 1 || ix >= W - 1 || iy >= H - FLOOR) break; if (iy < 1) continue;
      if ((G[iy * W + ix] & 7) === ROCK) { G[iy * W + ix] = ROCK | SCORCH << 3; break; }
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const i = (iy + dy) * W + ix + dx, mm = G[i] & 7; if (mm === ROCK || mm === AIR) continue; if (mm === WATER) { if (rnd() < 0.2) steam(ix, iy); } else if (rnd() < 0.08) ember(ix, iy, (rnd() - 0.5) * 60, -20 - rnd() * 50, 0.3 + rnd() * 0.5); G[i] = 0; }
      const tt = hitsTank(x, y, { own: t, t: d > 14 ? 1 : 0 });
      if (tt && hit.indexOf(tt) < 0) { hit.push(tt); damage(tt, w.dmg); for (let k = 0; k < 20; k++) ember(x, y, (rnd() - 0.5) * 120, (rnd() - 0.5) * 120 - 30, 0.3 + rnd() * 0.6); }
      if (d % 26 === 13) light(x, y, 44, 0.35, 0.9);
    }
    beams.push({ x0: m.x, y0: m.y, x1: x, y1: y, t: 0 });
    burst(x, y, { id: 'zap', r: 6, dmg: 12 }); shake = Math.max(shake, 3); snd('lance');
  }

