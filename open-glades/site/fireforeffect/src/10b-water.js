  // ---------- water weapons, and ground that melts ----------
  // GEYSER: where it lands a jet of water spouts for two seconds and falls back as real water: in all, exactly what the old
  // RAIN MAKER put down at once (every open cell in its blast circle there).
  // THUNDER CLOUD: a canister that opens at the top of its arc into a storm over half the field, centred on it and wrapping
  // round at the side walls: a cloud bank, a dozen lightning strikes (the weather's own, so they hurt and sound the same) and a
  // downpour of real water, five geysers' worth. The turn waits for all of it.
  // GOO (02-biomes.js), the ground melted: jello runs where it is blasted loose or burnt; napalm melts cheese into molten cheese,
  // hot for the rest of the round, that burns any tank sitting in it at the end of each turn. It lives in G, so it syncs online.
  const GEY_T = 2, STORM_T = 5, STORM_B = 1.4, STORM_BOLTS = 12, DROP_MAX = 1400;   // STORM_B: seconds the cloud takes to build before it breaks (a storm's t runs from -STORM_B)
  const stormArt = { t: [0, 1, 2], b: [0, 1], w: [0, 1, 2] }; ['t', 'b', 'w'].forEach(function (k) { stormArt[k] = stormArt[k].map(function (n) { const im = artImg('art/fx/parts/cb-' + { t: 'tower', b: 'base', w: 'wisp' }[k] + '-' + n + '.png'); return im; }); });
  let geysers = [], storms = [], drops = [], meltDone = false, gooPh = 0;   // drops: water in the air that becomes a cell where it lands
  const GOO_GLOW = new Uint32Array(8);
  function waterBusy() { if (geysers.length || drops.length) return true; for (let i = 0; i < storms.length; i++) if (storms[i].t < STORM_T) return true; return false; }
  function wrapX(x) { x = Math.round(x) % W; return x < 0 ? x + W : x; }
  // burst() hands these over in place of a blast
  function waterBurst(x, y, w, s) {
    if (w.storm) { seedStorm(x, y, cred(s)); return; }
    const r = w.r; let n = 0;                                             // the old fill's measure: the open cells of its circle here
    for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) { const px = x + dx, py = y + dy; if (dx * dx + dy * dy > r * r || px < 0 || px >= W || py < 0 || py >= H - FLOOR) continue; if (G[py * W + px] === 0) n++; }
    geysers.push({ x: clamp(x, 1, W - 2), y: Math.min(y, H - FLOOR - 1), t: 0, n: n, left: n, acc: 0 });
    booms.push({ x: x, y: y, r: Math.max(6, r * 0.6), t: 0, kind: 'water' }); splash(x, y, 30); snd('geyser');   // SOUND: a geyser bursting out of the ground with a roar
    shake = Math.max(shake, 3);
  }
  function seedStorm(x, y, own) {                                         // own: whose storm it is, for a volley's credit
    const k = +opts.scale || 1, r = Math.max(2, Math.round(14 * k)), n = Math.round(5 * Math.PI * r * r * 0.5);   // five geysers, each the open half of the circle a GEYSER fills at this weapon scale
    const half = Math.round(W / 4), R = Math.random, pc = []; let top = H; for (let q = -half; q <= half; q += 12) top = Math.min(top, groundAt(wrapX(x + q) | 0));
    for (let dx = -half + 30; dx <= half - 30; dx += 62 + R() * 30) pc.push({ k: 't', v: (R() * 3) | 0, dx: dx, flip: R() < 0.5, sc: 0.8 + R() * 0.35, up: R() * 8 });   // the towers, along the span
    pc.sort(function (a, b) { return a.sc - b.sc; });                                                                    // little ones behind
    for (let dx = -half + 60; dx <= half - 40; dx += 110 + R() * 30) pc.push({ k: 'b', v: (R() * 2) | 0, dx: dx, flip: R() < 0.5, sc: 1, up: 0 });   // the dark shelf across their feet
    for (let q = 0; q < 7; q++) pc.push({ k: 'w', v: (R() * 3) | 0, dx: (R() * 2 - 1) * half, flip: R() < 0.5, sc: 1, up: -14 - R() * 16, dr: 6 + R() * 10 });   // scud underneath, drifting
    storms.push({ x: wrapX(x), half: half, t: -STORM_B, n: n, left: n, acc: 0, bolts: STORM_BOLTS, nextB: 0.3, cv: null, pc: pc, own: own || null, wy: Math.max(-240, Math.min(y - 24, top - 120)) });   // wy: where its flat base hangs, above the burst and well clear of the ground
    for (let i = 0; i < 18; i++) puff(x + (vrnd() - 0.5) * 10, y + (vrnd() - 0.5) * 6, 3 + vrnd() * 4, 1 + vrnd() * 1.2, (vrnd() - 0.5) * 40, -4 - vrnd() * 8, vrnd() * 0.1, vrnd() < 0.5 ? '#3a3f4c' : '#565c6a');
    light(x, y, 40, 0.3); skyFlash = Math.max(skyFlash, 0.4); snd('canister'); snd('thunder', 1);   // SOUND: the canister cracking open into a rolling rumble
    if (state === 'flight' && hits.length < 78) hits.push(wrapX(x), groundAt(wrapX(x)));
  }
  function stepGeysers() {
    const vk = Math.sqrt(GRAV / 120);                                     // the jet stands as high whatever the gravity
    for (let i = geysers.length - 1; i >= 0; i--) {
      const g = geysers[i]; g.t += DT; const k = g.t / GEY_T;
      let vy0 = g.y; while (vy0 > 1 && G[vy0 * W + g.x] !== 0 && g.y - vy0 < 60) vy0--;   // the vent: the first open cell above the burst, so the jet clears the pool it makes
      const amp = clamp(Math.min(1, k * 5) * (k > 0.8 ? Math.max(0.35, (1 - k) / 0.2) : 1), 0.25, 1);   // surges up, holds, sags at the end
      g.acc += g.n / GEY_T * DT;
      while (g.acc >= 1 && g.left > 0) {
        g.acc--; g.left--; if (drops.length >= DROP_MAX) continue;
        drops.push({ x: g.x + 0.5 + (rnd() - 0.5) * 3, y: vy0 - 0.5, vx: (rnd() - 0.5) * 36 + wind * 0.8, vy: -(95 + rnd() * 85) * amp * vk, rain: false });
      }
      if (k < 1) {
        const top = vy0 - 60 * amp;                                       // spray and mist about the column
        for (let q = 0; q < 3 && sparks.length < 900; q++) sparks.push({ x: g.x + (vrnd() - 0.5) * 5, y: vy0 - vrnd() * (vy0 - top), vx: (vrnd() - 0.5) * 40, vy: -20 - vrnd() * 60 * amp, life: 0.3 + vrnd() * 0.5, col: q ? '#ffffff' : '#bfe6ff', g: 0.5 });
        if (tickN % 3 === 0) puff(g.x + (vrnd() - 0.5) * 8, top + vrnd() * 20, 2 + vrnd() * 3, 0.8 + vrnd() * 0.8, wind * 2 + (vrnd() - 0.5) * 10, -4 - vrnd() * 6, 0, vrnd() < 0.5 ? '#e8f4ff' : '#cfe6f6');
        if (tickN % 6 === 0) { const sm = smokes[smokes.length - 1]; if (sm) sm.hang = true; }
        if (tickN % 24 === 0) snd('splash');                              // SOUND: a steady rushing hiss under the jet
      }
      if (g.left <= 0 && k >= 1) geysers.splice(i, 1);
    }
  }
  function stepStorms() {
    for (let i = storms.length - 1; i >= 0; i--) {
      const s = storms[i]; s.t += DT;
      if (s.t < 0) {                                                      // building: dark vapour boiling up and out from where the canister opened
        const g = 1 + s.t / STORM_B; if ((tickN & 1) === 0) { const q = (Math.random() * 2 - 1) * s.half * g; puff(wrapX(s.x + q), stormBase(s) - 6 - Math.random() * 30 * g, 3 + Math.random() * 5, 0.6 + Math.random() * 0.6, q * 0.3, -6 - Math.random() * 10, 0, Math.random() < 0.5 ? '#323745' : '#454b5a'); }
        if (s.t > -0.25 && !s.rumbled) { s.rumbled = 1; snd('thunder', 1); skyFlash = Math.max(skyFlash, 0.5); }   // and a first flicker inside it as it breaks
        continue;
      }
      if (s.t < STORM_T) {
        const top = s.wy - 4;                                             // the underside of the cloud where it formed (not where the camera shows it: that is this device's own)
        s.acc += s.n / STORM_T * DT;
        while (s.acc >= 1 && s.left > 0) {
          s.acc--; s.left--; if (drops.length >= DROP_MAX) continue;
          drops.push({ x: wrapX(s.x + (rnd() * 2 - 1) * s.half) + rnd(), y: top + rnd() * 6, vx: wind * 3 + (rnd() - 0.5) * 6, vy: 230 + rnd() * 70, rain: true });
        }
        if (s.bolts > 0 && s.t >= s.nextB) {                              // a dozen strikes, one in each twelfth of the storm
          s.bolts--; const lx = clamp(wrapX(s.x + (rnd() * 2 - 1) * s.half), 2, W - 3);
          if (vol) blame = s.own; lightning(lx, Math.round(stormBase(s)) + 6); if (state === 'flight' && hits.length < 78) hits.push(lx, groundAt(lx));
          s.nextB = (STORM_BOLTS - s.bolts + 0.15 + rnd() * 0.7) * STORM_T / STORM_BOLTS;
        }
        if (tickN % 30 === 0) snd('splash');                              // SOUND: a downpour drumming on the ground, five seconds long
      } else if (s.t > STORM_T + 0.8) storms.splice(i, 1);               // the cloud has thinned away
    }
  }
  function stepDrops() {
    for (let i = drops.length - 1; i >= 0; i--) {
      const d = drops[i]; d.vy += GRAV * DT;
      const n = Math.max(1, Math.ceil(Math.max(Math.abs(d.vx), Math.abs(d.vy)) * DT)); let done = false;
      for (let k = 0; k < n && !done; k++) {
        let nx = d.x + d.vx * DT / n; const ny = d.y + d.vy * DT / n;
        if (nx < 0 || nx >= W) { if (WALL === 'wrap') nx += nx < 0 ? W : -W; else if (WALL === 'out') { done = true; break; } else { d.vx = -d.vx * 0.5; nx = nx < 0 ? 0.5 : W - 0.5; } }
        const ix = Math.floor(nx), iy = Math.floor(ny);
        if (iy >= H) { done = true; break; }
        if (iy >= 0 && G[iy * W + ix] !== 0) {
          const hit = iy * W + ix;
          if ((G[hit] & 7) === FIRE) { G[hit] = 0; if (vrnd() < 0.3) steam(ix, iy); done = true; break; }   // puts out what it falls on
          let px = Math.floor(d.x), py = Math.floor(d.y);                 // lands in the last open cell (on top of standing water)
          for (let u = 0; u < 8 && py >= 0 && G[py * W + px] !== 0; u++) py--;
          if (py >= 0 && G[py * W + px] === 0) G[py * W + px] = WATER | ((px + py) & 1) << 3;
          if (d.rain && vrnd() < 0.04 && sparks.length < 900) sparks.push({ x: px, y: py, vx: (vrnd() - 0.5) * 30, vy: -15 - vrnd() * 25, life: 0.2, col: '#d8ecff', g: 1 });
          done = true; break;
        }
        d.x = nx; d.y = ny;
      }
      if (done) drops.splice(i, 1);
    }
  }
  // every tick, from step()
  function waterStep() {
    if (state === 'aim') meltDone = false;
    if (state === 'flight') for (let i = shots.length - 1; i >= 0; i--) { const s = shots[i]; if (s.w.storm && s.vy > 0) { shots.splice(i, 1); seedStorm(s.x, s.y, cred(s)); } }   // the thunder cloud opens at the top of its arc
    if (geysers.length) stepGeysers();
    if (storms.length) stepStorms();
    if (drops.length) stepDrops();
    if (FIRM && !JELLO && (tickN & 3) === 0) {                            // molten cheese shimmers: each shade walks up and down the glow
      if (!GOO_GLOW[0]) for (let s = 0; s < 8; s++) GOO_GLOW[s] = abgr(MOLTEN[s]);
      gooPh++; for (let s = 0; s < 8; s++) { const p = (s * 3 + gooPh) % 14; PAL[GOO | s << 3] = GOO_GLOW[p < 8 ? p : 14 - p]; }
    }
  }
  // a burning cell melts the cheese or jello it lies on or against, and works down through the shallow pool it has already made
  function melt(i, x) {
    const q = rnd(), d = q < 0.6 ? W : q < 0.8 ? -1 : 1;
    if ((d === -1 && x === 0) || (d === 1 && x === W - 1)) return;
    for (let j = i + d, n = 0; n < 6 && j < W * (H - FLOOR); n++, j += W) {
      const m = G[j] & 7;
      if (m === GOO) continue;
      if (m === DIRT || m === LOOSE) { G[j] = GOO | (rnd() * 8 | 0) << 3; if (!JELLO && vrnd() < 0.05) gooWisp(j % W, (j / W) | 0); }
      return;
    }
  }
  function gooWisp(x, y) { if (vrnd() < 0.6) ember(x + 0.5, y - 1, (vrnd() - 0.5) * 8, -10 - vrnd() * 16, 0.3 + vrnd() * 0.4, -0.1); else puff(x, y - 2, 1.5 + vrnd(), 0.9 + vrnd() * 0.6, 0, -6, 0, '#e8d8a0'); }
  // once a turn, as it ends (the settle in 14-update.js): every tank in molten cheese is burnt for it. Nobody's shot gets the credit.
  function meltTurn() {
    if (meltDone) return false; meltDone = true;
    if (!FIRM || JELLO) return false;
    let any = false; const by = blame; blame = null;
    for (let i = 0; i < tanks.length; i++) {
      const t = tanks[i]; if (!t.alive) continue; let n = 0;
      for (let yy = t.y - 16; yy <= t.y + 2 && n < 3; yy++) for (let xx = t.x - 14; xx <= t.x + 14; xx++) if ((cell(xx, yy) & 7) === GOO) n++;
      if (n < 3) continue;
      t.burn += 4; damage(t, t.burn | 0, undefined, true); t.burn -= t.burn | 0; any = true;
      for (let k = 0; k < 10; k++) ember(t.x + (vrnd() - 0.5) * 26, t.y - 2, (vrnd() - 0.5) * 30, -20 - vrnd() * 40, 0.3 + vrnd() * 0.4);
      for (let k = 0; k < 4; k++) puff(t.x + (vrnd() - 0.5) * 20, t.y - 4, 2 + vrnd() * 2, 0.8 + vrnd() * 0.6, (vrnd() - 0.5) * 8, -10 - vrnd() * 8, k * 0.08, '#d8c89a');
    }
    blame = by; if (any) snd('sizzle');                                    // SOUND: a sizzle, metal in hot cheese
    return any;
  }
  // the world height of a storm's flat base as drawn: where it formed, but never out of sight above the view. Looks only: its rain
  // falls from where it formed (s.wy) on every device, and is not drawn above the cloud as this device shows it.
  function stormBase(s) { return Math.max(s.wy, camY + camOY + 50); }
  // drawn after the sparks: the cloud bank and its rain, and every drop in the air
  function drawWater() {
    for (let i = 0; i < storms.length; i++) {
      const s = storms[i], tb = s.t + STORM_B, out = s.t > STORM_T ? Math.max(0, 1 - (s.t - STORM_T) / 0.8) : 1, a = Math.min(1, tb / 0.5) * out; if (a <= 0) continue;
      const art = stormArt.t[0].naturalWidth && stormArt.b[0].naturalWidth; if (!art && !s.cv) s.cv = cloudBank(s.half * 2 + 40);
      const yb = Math.round(stormBase(s)) - camYi, y = yb - 30, flash = skyFlash > 0.45, sw = s.half * 2 + 40;
      for (let c = -1; c <= 1; c++) {                                     // the span, and its copies at the far side where it wraps
        const x = s.x - s.half - 20 + c * W - camXi; if (x > VW || x + sw < 0) continue;
        cx.globalAlpha = a * Math.min(1, Math.max(0, tb / STORM_B));
        cx.fillStyle = 'rgba(16,20,32,.16)'; cx.fillRect(x + 12, y + 30, sw - 24, VH - y - 30);   // the storm's shadow on everything under it
        if (!art) { cx.globalAlpha = a; cx.drawImage(s.cv, x, y); }
        else for (let q = 0; q < s.pc.length; q++) {                      // towers boil up from the middle outward, the shelf closes in under them, scud drifts below
          const P = s.pc[q], im = stormArt[P.k][P.v]; if (!im.naturalWidth) continue;
          const g0 = Math.min(1, Math.max(0, (tb - Math.abs(P.dx) / s.half * 0.75 - (P.k === 'b' ? 0.25 : P.k === 'w' ? 0.6 : 0)) / 0.7)), g = g0 * g0 * (3 - 2 * g0); if (g <= 0) continue;
          const w2 = Math.round(im.width * P.sc * (0.7 + 0.3 * g)), h2 = Math.max(2, Math.round(im.height * P.sc * (P.k === 't' ? 0.25 + 0.75 * g : 1)));
          let px = x + 20 + s.half + P.dx + (P.k === 'w' ? ((time * P.dr * (wind < 0 ? -1 : 1)) % 40) : 0), py = yb + (P.k === 't' ? 6 - h2 - P.up : P.k === 'b' ? 14 - h2 : -P.up);
          cx.globalAlpha = a * g * (P.k === 'w' ? 0.85 : 1);
          if (P.flip) { cx.save(); cx.translate(Math.round(px), 0); cx.scale(-1, 1); cx.drawImage(im, -Math.round(w2 / 2), Math.round(py), w2, h2); cx.restore(); } else cx.drawImage(im, Math.round(px - w2 / 2), Math.round(py), w2, h2);
        }
        cx.globalAlpha = a;
        if (flash) { cx.fillStyle = 'rgba(220,230,255,.22)'; cx.fillRect(x + 20, yb - 70, sw - 40, 82); }   // lightning lights it from inside
        if (s.t < STORM_T) {                                              // a sheet of rain under it, besides the real drops
          cx.fillStyle = 'rgba(170,200,235,.5)';
          for (let k = 0, n = s.t < 0 ? 0 : (s.half / 3) | 0; k < n; k++) { const rx = x + 20 + ((k * 53.7 + time * wind * 9) % (s.half * 2) + s.half * 2) % (s.half * 2), ry = y + 30 + ((k * 91.3 + time * (420 + (k % 7) * 34)) % (VH - y)); cx.fillRect(rx | 0, ry | 0, 1, 3 + (k % 3)); }
        }
      }
      cx.globalAlpha = 1;
    }
    if (!drops.length) return;
    cx.fillStyle = '#9fd0f4';
    const cb = storms.length ? camY + camOY + 46 : -1e9;                  // rain still above the cloud as drawn here is not shown
    for (let i = 0; i < drops.length; i++) { const d = drops[i]; if (d.rain && d.y >= cb) cx.fillRect((d.x | 0) - camXi, (d.y | 0) - camYi - 2, 1, 3); }
    cx.fillStyle = '#e8f6ff';
    for (let i = 0; i < drops.length; i++) { const d = drops[i]; if (!d.rain) cx.fillRect((d.x | 0) - camXi, (d.y | 0) - camYi, (i & 3) ? 1 : 2, (i & 3) ? 1 : 2); }
  }
  function cloudBank(w) {                                                 // drawn once per storm: a long bank of dark billows, lit along the top, heavy and rounded underneath
    const c = document.createElement('canvas'), h = 46; c.width = w; c.height = h; const g = c.getContext('2d'), p1 = vrnd() * 6, p2 = vrnd() * 6, p3 = vrnd() * 6;
    const lump = function (x, a, b, p) { return Math.abs(Math.sin(x * a + p)) * b; };
    for (let x = 0; x < w; x++) {
      const edge = Math.min(1, x / 24, (w - 1 - x) / 24), e = Math.sqrt(edge);
      const top = Math.round(24 - e * (9 + lump(x, 0.045, 9, p1) + lump(x, 0.12, 4, p2))), bot = Math.round(22 + e * (8 + lump(x, 0.07, 6, p2) + lump(x, 0.16, 3, p3)));
      if (bot <= top) continue;
      g.fillStyle = '#323745'; g.fillRect(x, top, 1, bot - top);
      g.fillStyle = '#5a6172'; g.fillRect(x, top, 1, Math.min(2, bot - top));
      g.fillStyle = '#454b5a'; g.fillRect(x, top + 2, 1, Math.min(3, Math.max(0, bot - top - 2)));
      g.fillStyle = '#22262f'; g.fillRect(x, Math.max(top, bot - 4), 1, Math.min(4, bot - top));
    }
    return c;
  }

  // the EVAPORATOR: every cell of water within its circle flashes to steam. No blast: earth, tanks and shields are left alone.
  function evaporate(x, y, w) {
    const r = w.r, X = Math.round(x), Y = Math.round(y); let n = 0, top = Y;
    for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
      if (dx * dx + dy * dy > r * r) continue; const px = X + dx, py = Y + dy; if (px < 0 || px >= W || py < 0 || py >= H) continue;
      const i = py * W + px; if ((G[i] & 7) !== WATER) continue;
      G[i] = 0; n++; if (py < top) top = py;
      if (n % 5 === 0 && sparks.length < 900) sparks.push({ x: px, y: py, vx: (vrnd() - 0.5) * 26, vy: -30 - vrnd() * 70, life: 0.5 + vrnd() * 0.8, col: n % 10 ? '#e8f4ff' : '#ffffff', g: -0.08 });   // steam streaming up out of the hole
    }
    if (state === 'flight' && hits.length < 80) hits.push(X, Y);
    light(X, Y, r * 2.4, 0.35, 1); snd(n ? 'boil' : 'thud');
    if (!n) { for (let k = 0; k < 6; k++) puff(X + (vrnd() - 0.5) * 8, Y - 2, 2 + vrnd() * 2, 0.5 + vrnd() * 0.4, (vrnd() - 0.5) * 10, -10, 0, '#c8ccd8'); return; }   // nothing to boil: a dry pop
    for (let k = 0; k < 16; k++) { const a = vrnd() * 6.283, d = vrnd() * r * 0.8; puff(X + DM.cos(a) * d, Math.min(Y, top + 6) + DM.sin(a) * d * 0.4, 4 + vrnd() * 5, 1.2 + vrnd() * 1.4, (vrnd() - 0.5) * 14, -16 - vrnd() * 26, k * 0.04, k & 1 ? '#f4f8ff' : '#cfe0f0'); }   // and a great white cloud of it rising
    shake = Math.max(shake, 2);
  }

