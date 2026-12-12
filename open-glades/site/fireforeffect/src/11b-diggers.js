  // ---------- digging tools ----------
  // Earth movers that do their work over a few ticks rather than in one bang: the MK2/MK3 excavator's shaft, the tunneler's drill,
  // the G-NULL's plasma column, the groundhog and the earthquake's burrowers. Each lives in digs[] while it works, and the flight is
  // not over while one is still busy (see step). They take dirt, loose and mud only (the plasma boils water off too): rock, and the
  // FLOOR rows at the bottom, hold. Nothing here hurts a tank except the groundhog's and the burrowers' charges at the end; a tank
  // left with nothing under it falls, and takes the usual fall damage. digs[] only lives through one flight, never across turns.
  let digs = [];
  const DIG_PURPLE = ['#5a2a9a', '#8a4fd8', '#b06bff', '#e0b0ff', '#ffffff'];
  function digHash(x, y, seed) {                                          // the same answer every time a cell is passed over, so "half the cells" stays half
    let h = (Math.imul(x >> 1, 374761393) + Math.imul(y >> 1, 668265263) + seed) | 0;   // in 2 x 2 lumps: a ragged bore, not salt and pepper
    h = Math.imul(h ^ (h >>> 13), 1274126177); return (h ^ (h >>> 16)) & 255;
  }
  function digCell(px, py, wet) {                                         // takes one cell if it is earth (or water, when wet); returns what was there
    if (px < 0 || px >= W || py < 0 || py >= H - FLOOR) return 0;
    const i = py * W + px, c = G[i], m = c & 7;
    if (m === DIRT || m === LOOSE || m === MUD || (wet && m === WATER)) { G[i] = 0; return c; }
    return 0;
  }
  function digOpen(x, y) { x = Math.round(x); y = Math.round(y); return (cell(x, y) & 7) === AIR && (cell(x, y - 3) & 7) === AIR && (cell(x, y - 6) & 7) === AIR; }   // open air, not just a bore or a crack
  function grit(x, y, vx, vy, col) { if (sparks.length < 700) sparks.push({ x: x, y: y, vx: vx, vy: vy, life: 0.25 + vrnd() * 0.35, col: col, g: 1 }); }
  function digHit(x, y) { if (state === 'flight' && hits.length < 80) hits.push(Math.round(x), Math.round(y)); }   // keep it in the camera's view
  function digMeets(x, y, under) {                                        // a tank the burrower has reached: in its body, or passing within `under` px beneath its tracks
    for (let i = 0; i < tanks.length; i++) { const t = tanks[i]; if (t.alive && Math.abs(x - t.x) <= 14 && y >= t.y - KINDS[t.kind || 0].hh * 2 && y <= t.y + under) return t; }
    return null;
  }
  // a digging weapon has come down at x, y (from burst; w is already scaled)
  function digLand(x, y, w, s) {
    const k = w.dk;
    if (k === 'shaft') { blast(x, y, w); shaftStart(x, y, w); return; }   // the dust charge, then the shaft up out of it
    if (k === 'gnull') {
      const top = Math.max(0, y - 30), bot = Math.min(y + w.deep, H - FLOOR - 1);   // starts a little above the impact so a slope is taken too
      for (let q = 0; q < tanks.length; q++) if (Math.abs(tanks[q].x - x) <= (w.wide >> 1) + 16) tanks[q].soft = tickN + 900;   // G-NULL must not injure: whoever drops into its pit lands unhurt
      digs.push({ kind: 'gnull', x: x, top: top, f: top, bot: bot, hw: w.wide >> 1, sp: Math.max(1.5, (bot - top) / 70), stop: new Uint8Array((w.wide >> 1) * 2 + 1), t: 0, end: 0, own: cred(s) });
      digHit(x, bot); light(x, y, 70, 0.5); snd('gnull');                // SOUND: a G-NULL capsule opening: a deep electric hum
      for (let k2 = 0; k2 < 18; k2++) sparks.push({ x: x, y: y - 2, vx: (vrnd() - 0.5) * 120, vy: -30 - vrnd() * 70, life: 0.4 + vrnd() * 0.4, col: DIG_PURPLE[1 + (k2 % 4)], g: 0.3 });
      return;
    }
    const v = s ? Math.sqrt(s.vx * s.vx + s.vy * s.vy) || 1 : 1, ux = s ? s.vx / v : 0, uy = s ? s.vy / v : 1;
    if (k === 'hog') {
      const H0 = { kind: 'hog', x: x, y: y, sx: x, sy: y, ux: ux, uy: uy, left: w.burrow, n: 0, air: 0, acc: 0, w: w, seed: (rnd() * 1e9) | 0, own: cred(s) };
      if (digMeets(x, y, w.r) || (cell(x, y) & 7) === ROCK) { hogBoom(H0); return; }   // straight onto a tank, or onto rock: it goes off there and then
      digs.push(H0); snd('thud'); for (let q = 0; q < 8; q++) grit(x, y, -ux * 40 + (vrnd() - 0.5) * 50, -30 - vrnd() * 50, q & 1 ? ENV.b.top : ENV.b.dirt);   // SOUND: a groundhog biting in
      return;
    }
    if (k === 'quake') {
      let gy = y; for (let d = 0; d < 40 && gy < H - FLOOR - 1 && !solid(cell(x, gy + 1)); d++) gy++;   // from the ground under it, even if it came down on a tank
      const n = w.hogs, B = [];
      for (let q = 0; q < n; q++) {                                       // spread over the lower half: more of them sideways than straight down
        const u = (q + 0.15 + rnd() * 0.7) / n * 2 - 1, a = Math.PI / 2 + Math.sign(u) * DM.pow(Math.abs(u), 0.75) * 1.13;   // 25 degrees below level at the flattest
        B.push({ x: x, y: gy + 2, sx: x, sy: gy + 2, a: a, zig: rnd() < 0.5 ? 1 : -1, seg: 4 + rnd() * 10, len: w.burrow * (0.7 + rnd() * 0.3), n: 0, air: 0, live: true });
      }
      digs.push({ kind: 'quake', b: B, live: n, w: w, seed: (rnd() * 1e9) | 0, t: 0, early: 0, lastSnd: -9, own: cred(s) });
      booms.push({ x: x, y: gy, r: 14, t: 0, kind: 'dirt' }); snd('thud'); snd('rumble'); shake = Math.max(shake, 5);   // SOUND: a deep ground rumble starting
      if (navigator.vibrate) try { navigator.vibrate([40, 30, 60, 30, 80]); } catch (e) { /* not allowed */ }
      return;
    }
    blast(x, y, w);
  }
  // MK2 / MK3: a cone with its point at the charge, opening straight up, cleared from the bottom up to the top of the ground over it.
  // A column that meets rock is shut off from there up.
  function shaftStart(x, y, w) {
    const tn = DM.tan(w.shaft / 2 * Math.PI / 180), hm = Math.ceil(y * tn) + 1;
    let top = y;
    for (let dx = -hm; dx <= hm; dx++) {                                  // the highest earth inside the cone: where the work ends
      const px = x + dx, yb = y - Math.ceil(Math.abs(dx) / tn); if (px < 0 || px >= W || yb < 0) continue;
      for (let py = 0; py < Math.min(top, yb); py++) if (G[py * W + px] !== 0) { top = py; break; }
    }
    if (top >= y) return;
    digs.push({ kind: 'shaft', x: x, y: y, tn: tn, h: 0, hEnd: y - top + 1, hm: hm, stop: new Uint8Array(hm * 2 + 1) });
  }
  function stepShaft(D) {
    const h1 = Math.min(D.hEnd, D.h + 5);
    for (let hh = D.h + 1; hh <= h1; hh++) {
      const py = D.y - hh; if (py < 0) return true;
      const hw = Math.floor(hh * D.tn + 0.5);
      for (let dx = -hw; dx <= hw; dx++) {
        const px = D.x + dx, k = dx + D.hm; if (px < 0 || px >= W || k < 0 || k >= D.stop.length || D.stop[k]) continue;
        if ((G[py * W + px] & 7) === ROCK) { D.stop[k] = 1; continue; }
        if (digCell(px, py) && vrnd() < 0.04) grit(px, py, (vrnd() - 0.5) * 40, -60 - vrnd() * 80, ENV.b.dirt);
      }
      if (hh % 6 === 0) { const hw2 = Math.max(2, hw); puff(D.x + (vrnd() - 0.5) * hw2 * 2, py, 2 + vrnd() * 3, 0.7 + vrnd() * 0.7, (vrnd() - 0.5) * 12, -22 - vrnd() * 22, 0, vrnd() < 0.5 ? '#b89a78' : '#8a7460'); }
    }
    D.h = h1;
    return D.h >= D.hEnd;
  }
  // the TUNNELER: a bore 14 px across, drilled out from the muzzle along the barrel over half a second
  function boreStart(t, w, m) {
    const D = { kind: 'bore', x: m.x, y: m.y, c: m.c, s: m.s, d: 0, L: w.bore, hw: 7, n: 0, own: t };
    digs.push(D); digHit(m.x + m.c * w.bore, m.y - m.s * w.bore); digHit(m.x, m.y);
    for (let i = 0; i < 6; i++) smoke(m.x, m.y, 2 + vrnd() * 2, 0.5 + vrnd() * 0.4, m.c * 16, -m.s * 16 - 4, i * 0.03);
    light(m.x, m.y, 22, 0.15); snd('drillbit');                              // SOUND: a drill spinning up
  }
  function stepBore(D) {
    const d1 = Math.min(D.L, D.d + 6); D.n++;
    let took = 0, jam = false;
    for (let dd = D.d + 0.5; dd <= d1; dd += 0.5) {
      const cxp = D.x + D.c * dd, cyp = D.y - D.s * dd, ix = Math.round(cxp), iy = Math.round(cyp);
      if (ix < 0 || ix >= W || iy >= H - FLOOR) { D.d = D.L; return true; }   // out of the field, or down to the floor
      if (iy >= 0 && (G[iy * W + ix] & 7) === ROCK) { jam = true; D.d = dd; break; }   // the bit will not go through rock
      for (let q = -D.hw; q <= D.hw; q += 0.5) if (digCell(Math.round(cxp + D.s * q), Math.round(cyp + D.c * q))) took++;
    }
    const hx = D.x + D.c * (jam ? D.d : d1), hy = D.y - D.s * (jam ? D.d : d1);
    if (took) for (let k = 0; k < Math.min(6, 1 + (took >> 4)); k++) grit(hx, hy, -D.c * (40 + vrnd() * 70) + (vrnd() - 0.5) * 50, D.s * (40 + vrnd() * 70) - 20 - vrnd() * 40, k & 1 ? ENV.b.dirt : '#fff3c4');   // grit thrown back out of the bore
    if (D.n % 3 === 0) snd('drill'); if (D.n % 4 === 0) light(hx, hy, 14, 0.1);
    if (jam) { for (let k = 0; k < 10; k++) sparks.push({ x: hx, y: hy, vx: (vrnd() - 0.5) * 90, vy: -20 - vrnd() * 60, life: 0.3 + vrnd() * 0.3, col: k & 1 ? '#fff3c4' : '#ffe27a', g: 0.8 }); snd('clink'); return true; }
    D.d = d1;
    if (D.d >= D.L) { for (let k = 0; k < 4; k++) smoke(hx, hy, 2 + vrnd() * 2, 0.6 + vrnd() * 0.5, (vrnd() - 0.5) * 10, -8); return true; }
    return false;
  }
  // G-NULL: a column three tanks wide eaten straight down, about five and a half tanks deep, in a second and a bit. Whatever falls
  // into it while it burns is eaten too. A column that meets rock is shut off from there down.
  function stepGnull(D) {
    D.t += DT;
    if (D.f < D.bot) {
      const f1 = Math.min(D.bot, D.f + D.sp);
      for (let py = Math.floor(D.f); py <= Math.floor(f1); py++) for (let dx = -D.hw; dx <= D.hw; dx++) {
        const k = dx + D.hw, px = D.x + dx; if (D.stop[k] || px < 0 || px >= W) continue;
        const m = G[py * W + px] & 7; if (m === ROCK) { D.stop[k] = 1; continue; }
        if (Math.abs(dx) > D.hw - 3 && rnd() < 0.4) continue;            // a ragged edge
        if (digCell(px, py, true) && m === WATER && vrnd() < 0.05) steam(px, py);
      }
      D.f = f1;
      for (let k = 0; k < 3; k++) sparks.push({ x: D.x + (vrnd() - 0.5) * D.hw * 2, y: D.f, vx: (vrnd() - 0.5) * 30, vy: -20 - vrnd() * 60, life: 0.4 + vrnd() * 0.5, col: DIG_PURPLE[1 + ((vrnd() * 4) | 0)], g: -0.15 });
      if ((tickN % 6) === 0) light(D.x, D.f, 55, 0.2); if ((tickN % 14) === 0) snd('crackle');   // SOUND: plasma eating earth, a sizzling roar
    } else D.end += DT;
    if ((tickN & 1) === 0) {                                              // debris that falls into the column is eaten before it lands
      for (let py = Math.max(D.top, Math.floor(D.f) - 50), y1 = Math.floor(D.f); py <= y1; py++) for (let dx = -D.hw + 2; dx <= D.hw - 2; dx++) {
        const px = D.x + dx; if (px < 0 || px >= W || D.stop[dx + D.hw]) continue; const i = py * W + px;
        if ((G[i] & 7) === LOOSE) G[i] = 0;
      }
    }
    return D.end > 0.3;
  }
  // GROUNDHOG: burrows on the way it was going, taking half the earth in a ragged bore about 8 px wide, and goes off at the end, or
  // sooner if it breaks out into the open, strikes rock or the floor, or reaches a tank
  function stepHog(D) {
    D.acc += 150 * DT;
    while (D.acc >= 1) {
      D.acc--; D.x += D.ux; D.y += D.uy; D.left--; D.n++;
      const ix = Math.round(D.x), iy = Math.round(D.y);
      if (ix < 2 || ix >= W - 2 || iy >= H - FLOOR - 2 || iy < 2) { hogBoom(D); return true; }
      const here = G[iy * W + ix] & 7;
      if (here === ROCK || D.left <= 0 || digMeets(D.x, D.y, D.w.r)) { hogBoom(D); return true; }
      if (digOpen(D.x + D.ux * 5, D.y + D.uy * 5)) { if (++D.air > 8 && D.n > 8) { D.x = D.sx; D.y = D.sy; hogBoom(D); return true; } } else { D.air = 0; D.sx = D.x; D.sy = D.y; }   // looks past what its own bore has taken
      for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) {
        if (dx * dx + dy * dy > 17 || digHash(ix + dx, iy + dy, D.seed) >= 128) continue;
        if (digCell(ix + dx, iy + dy) && vrnd() < 0.05) grit(ix + dx, iy + dy, -D.ux * 50 + (vrnd() - 0.5) * 30, -D.uy * 50 - 30 - vrnd() * 30, ENV.b.dirt);
      }
      if (D.n % 8 === 0) snd('burrow');                                    // SOUND: a groundhog grinding through earth
    }
    return false;
  }
  function hogBoom(D) { digHit(D.x, D.y); blast(Math.round(D.x), Math.round(D.y), D.w); }
  // EARTHQUAKE: two dozen burrowers zigzag out through the ground, each taking half the earth on its way and ending in a small charge
  // that takes three quarters of what it reaches. Three steps a tick each, so the work is spread over about a second.
  function stepQuake(D) {
    D.t += DT; shake = Math.max(shake, 2.2);
    if ((tickN % 12) === 0) snd('rumble');                                  // SOUND: a long low rumble while the burrowers run
    for (let j = 0; j < D.b.length; j++) {
      const b = D.b[j]; if (!b.live) continue;
      for (let st = 0; st < 3 && b.live; st++) {
        if ((b.seg -= 1) <= 0) { b.zig = -b.zig; b.seg = 8 + rnd() * 12; }
        const h = b.a + b.zig * 0.38; b.x += DM.cos(h); b.y += DM.sin(h); b.n++;
        const ix = Math.round(b.x), iy = Math.round(b.y);
        let end = ix < 2 || ix >= W - 2 || iy >= H - FLOOR - 2 || iy < 2 || b.n >= b.len;
        if (!end) {
          const m = G[iy * W + ix] & 7;
          if (m === ROCK || (b.n > 10 && digMeets(b.x, b.y, 6))) end = true;
          else if (digOpen(b.x + DM.cos(h) * 3, b.y + DM.sin(h) * 3)) { if (++b.air > 14) { end = true; b.x = b.sx; b.y = b.sy; } }   // out in the open (not just across a crater or another's bore): goes off where it broke out
          else { b.air = 0; b.sx = b.x; b.sy = b.y; }
        }
        if (end) { b.live = false; D.live--; quakeCharge(D, b); break; }
        for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) if (dx * dx + dy * dy <= 6 && digHash(ix + dx, iy + dy, D.seed + j * 7919) < 128) digCell(ix + dx, iy + dy);
      }
    }
    return D.live <= 0;
  }
  function quakeCharge(D, b) {
    if (b.n < 6 && D.early++ > 0) { puff(b.x, b.y - 2, 2 + vrnd() * 2, 0.6, 0, -8, 0, '#8a7460'); return; }   // rock all round (a station): only the first one goes off where it stands
    const w = D.w, r = w.r, x = Math.round(b.x), y = Math.round(b.y);
    for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) if (dx * dx + dy * dy <= r * r && rnd() < 0.75) { const c = digCell(x + dx, y + dy); if (c && rnd() < 0.04) throwGrain(x + dx, y + dy, LOOSE | (c & 0x38), x, y, 30 + r * 4); }
    booms.push({ x: x, y: y, r: r, t: 0, kind: 'fire' });
    for (let k = 0; k < r * 2; k++) { const a = vrnd() * 6.283, v = 30 + vrnd() * r * 7; ember(x, y, DM.cos(a) * v, DM.sin(a) * v - 30, 0.3 + vrnd() * 0.5); }
    smoke(x, y, r * 0.4, 0.9 + vrnd() * 0.6, (vrnd() - 0.5) * 10, -10, 0, true);
    if (D.t - D.lastSnd > 0.07) { D.lastSnd = D.t; snd('boom', r); }      // two dozen at once would only be noise
    light(x, y, r * 5, 0.3); digHit(x, y); hurt(x, y, r, w.dmg); shake = Math.max(shake, 4);
  }
  function updateDigs() {
    for (let i = digs.length - 1; i >= 0; i--) {
      const D = digs[i]; if (!D.g) D.g = G;
      if (D.g !== G) { digs.splice(i, 1); continue; }
      if (vol) blame = D.own || null;                                    // a volley: the charges at the end are this dig's firer's                     // left over from a match that was quit mid-flight: a new field means it is gone
      const done = D.kind === 'shaft' ? stepShaft(D) : D.kind === 'bore' ? stepBore(D) : D.kind === 'gnull' ? stepGnull(D) : D.kind === 'hog' ? stepHog(D) : stepQuake(D);
      if (done) digs.splice(i, 1);
    }
  }
  function drawDigs() {
    const R = Math.random;                                                // looks only: off the shared dice
    for (let i = 0; i < digs.length; i++) {
      const D = digs[i];
      if (D.kind === 'gnull') {                                           // the plasma column: a violet glow down to a white-hot front
        const x0 = D.x - camXi, top = D.top - camYi, f = Math.round(D.f) - camYi, fade = D.end > 0 ? 1 - D.end / 0.3 : 1;
        cx.globalAlpha = 0.22 * fade; cx.fillStyle = '#8a4fd8'; cx.fillRect(x0 - D.hw, top - 30, D.hw * 2 + 1, f - top + 30);
        cx.globalAlpha = 0.5 * fade;
        for (let k = 0; k < 7; k++) { const sx = x0 - D.hw + (((k * 13 + (tickN >> 1) * 5) % (D.hw * 2 + 1)) | 0); cx.fillStyle = DIG_PURPLE[2 + (k % 2)]; cx.fillRect(sx, top - 30, 1, f - top + 30); }   // streaks running down it
        cx.fillStyle = '#b06bff'; cx.fillRect(x0 - D.hw, top, 2, f - top); cx.fillRect(x0 + D.hw - 1, top, 2, f - top);
        cx.globalAlpha = fade;
        for (let dx = -D.hw; dx <= D.hw; dx++) { const fl = (dx + tickN) & 3; cx.fillStyle = fl === 0 ? '#ffffff' : fl === 1 ? '#e0b0ff' : '#b06bff'; cx.fillRect(x0 + dx, f - 1 - ((dx * 7 + tickN) % 3), 1, 2 + (fl & 1)); }
        cx.globalAlpha = 1;
      } else if (D.kind === 'bore') {                                     // the drill head, its bit flickering as it spins
        const hx = Math.round(D.x + D.c * D.d) - camXi, hy = Math.round(D.y - D.s * D.d) - camYi;
        cx.fillStyle = '#141226'; cx.fillRect(hx - 2, hy - 2, 5, 5); cx.fillStyle = '#8a88a0'; cx.fillRect(hx - 1, hy - 1, 3, 3);
        cx.fillStyle = (tickN & 2) ? '#fff3c4' : '#ffe27a'; cx.fillRect(Math.round(hx + D.c * 3), Math.round(hy - D.s * 3), 2, 2);
      } else if (D.kind === 'hog') {
        const x = Math.round(D.x) - camXi, y = Math.round(D.y) - camYi;
        cx.fillStyle = '#141226'; cx.fillRect(x - 2, y - 2, 5, 5); cx.fillStyle = '#8a7a5a'; cx.fillRect(x - 1, y - 1, 3, 3);
        cx.fillStyle = (tickN & 4) ? '#ff4f4f' : '#fff3c4'; cx.fillRect(Math.round(x + D.ux * 2), Math.round(y + D.uy * 2), 1, 1);
      } else if (D.kind === 'quake') {
        for (let j = 0; j < D.b.length; j++) { const b = D.b[j]; if (!b.live) continue; const x = Math.round(b.x) - camXi, y = Math.round(b.y) - camYi; cx.fillStyle = '#141226'; cx.fillRect(x - 1, y - 1, 3, 3); cx.fillStyle = R() < 0.5 ? '#ffce5c' : '#ff9a3c'; cx.fillRect(x, y, 1, 1); }
      }
    }
  }
