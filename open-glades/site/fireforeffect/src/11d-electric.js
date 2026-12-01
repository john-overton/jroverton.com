  // ---------- electric weapons ----------
  // Shock damage is ENERGY damage that conducts through WATER. An ENERGY SHIELD soaks it; no other shield does (eZap). A tank standing
  // in water is reached from farther off and takes more (shockAt). All four are flagged in WEAPONS by w.elec:
  //   'prod'  CATTLE PROD: a short crackling bolt along the barrel (PROD_L past the muzzle, whatever the power). It stops at the first
  //           ground or tank; the first tank within 8 px of it takes w.dmg; water it runs through shocks whoever stands in that water.
  //   'rod'   LIGHTNING ROD: a lobbed canister; a pole with a pennant shoots up out of it to the top of the view and lightning strikes
  //           it ROD_N times. Stuck on a tank, that tank takes w.dmg a strike; in the ground, the ground carries it (shockAt).
  //   'net'   SHOCK NET: a lobbed canister that opens at the top of its arc (or where it strikes something first, narrower) into a
  //           net NET_HALF * 2 wide that drifts down, draping over whatever it meets: each tank it touches takes w.dmg once.
  //   'bomb'  SHOCK BOMB: a shell that bursts as ever, then lets a shock loose (shockAt) with arcs to every tank it reaches.
  // eRods and eNets live through one flight (the flight is not over while one is still at work); a spent pole stays drawn until the
  // next turn's aim. eFx is looks only, by the clock. Nothing here outlives the turn.
  const PROD_L = 110, ROD_UP = 0.4, ROD_N = 5, ROD_T0 = 0.65, ROD_GAP = 0.47, NET_N = 31, NET_HALF = 60, NET_OPEN = 0.5;
  let eRods = [], eNets = [], eFx = [], shockHit = [];                    // poles, nets, bolts and rings on screen; the tanks the last shockAt reached
  function eDmgK() { const k = +opts.scale || 1; return k === 1 ? 1 : DMG_SCALE[k] || (k < 1 ? 0.75 : Math.min(1.5, k)); }   // WEAPON SCALE, as scaleW does it, for what has no blast to scale
  function eZap(t, n, fx, fy) {                                           // n shock damage to t: an energy dome soaks it whole, any other shield lets it through
    if (!t.alive) return; const en = t.sh && t.sh.kind === 'energy';
    if (en && fx !== undefined) t.sh.ha = Math.atan2(fy - (t.y - 8), fx - t.x);   // the dome flares where the current came from
    damage(t, n, undefined, !!t.sh && !en, 6);                            // 6: energy, and no shell struck it, so reactive bricks and the forcefield stay out of it
    for (let k = 0; k < 8 && sparks.length < 900; k++) sparks.push({ x: t.x + (Math.random() - 0.5) * 24, y: t.y - 4 - Math.random() * 14, vx: (Math.random() - 0.5) * 70, vy: -20 - Math.random() * 50, life: 0.25 + Math.random() * 0.3, col: k & 1 ? '#ffffff' : '#8ad4ff', g: 0.3 });
    eFx.push({ kind: 'jolt', t: t, t0: time, dur: 0.45 });
  }
  function eWet(t) { return (cell(Math.round(t.x), Math.round(t.y) - 2) & 7) === WATER || (cell(Math.round(t.x), Math.round(t.y) + 1) & 7) === WATER; }   // standing in water, or on the bed under it
  // shockAt: electricity let loose at x, y. Every living tank within r takes up to dmg (full at the middle, half at the edge) as shock
  // damage (eZap); a tank standing in water is reached from 1.6 times as far and takes a quarter more. s: the shot or thing whose shock
  // it is (its own/by gets the credit in a volley). wet: only tanks standing in water (current let into water from outside it).
  // Returns how many tanks it reached; shockHit lists them.
  function shockAt(x, y, r, dmg, s, wet) {
    if (vol && s) blame = cred(s);
    shockHit.length = 0;
    for (let i = 0; i < tanks.length; i++) {
      const t = tanks[i]; if (!t.alive) continue;
      const wt = eWet(t); if (wet && !wt) continue; const reach = wt ? r * 1.6 : r, dx = t.x - x, dy = t.y - 8 - y, d = Math.sqrt(dx * dx + dy * dy); if (d > reach) continue;
      shockHit.push(t); eZap(t, dmg * (1 - 0.5 * d / reach) * (wt ? 1.25 : 1), x, y);
      if (wt) for (let k = 0; k < 6 && sparks.length < 900; k++) sparks.push({ x: t.x + (Math.random() - 0.5) * 30, y: t.y - 1, vx: (Math.random() - 0.5) * 40, vy: -30 - Math.random() * 40, life: 0.3, col: '#c8fbff', g: 0.6 });   // the water fizzes round it
    }
    if (shockHit.length) eFx.push({ kind: 'arcs', x: x, y: y, to: shockHit.slice(), t0: time, dur: 0.35 });   // a bolt jumps to each one
    return shockHit.length;
  }

  // ---- cattle prod ----
  function prodFire(t, w, m) {
    if (vol) blame = t;
    let x = m.x, y = m.y, wx = -1, wy = 0, end = 'air'; const dmg = w.dmg * eDmgK();
    for (let d = 0; d < PROD_L; d++) {
      const nx = x + m.c, ny = y - m.s, ix = Math.round(nx), iy = Math.round(ny);
      if (ix < 0 || ix >= W || iy >= H - FLOOR) break;
      const sd = shDomeAt(nx, ny, t); if (sd) { shBeam(sd, dmg, nx, ny); x = nx; y = ny; end = 'dome'; break; }   // an energy dome stops it dead (12c-shields.js)
      const c = cell(ix, iy);
      if (solid(c)) { end = 'ground'; break; }
      x = nx; y = ny;
      if ((c & 7) === WATER && wx < 0) { wx = ix; wy = iy; }              // where it first ran into water
      let hit = null; for (let i = 0; i < tanks.length && !hit; i++) { const o = tanks[i]; if (o !== t && o.alive && epInBody(o, x, y, 8)) hit = o; }
      if (hit) { eZap(hit, dmg, x, y); end = 'tank'; break; }
    }
    if (end === 'ground') {                                               // a scorch mark where it grounded, and nothing more
      const ix = Math.round(x + m.c), iy = Math.round(y - m.s);
      for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) { const px = ix + dx, py = iy + dy; if (dx * dx + dy * dy > 5 || px < 0 || px >= W || py < 0 || py >= H - FLOOR) continue; const i = py * W + px, mm = G[i] & 7; if (mm === DIRT || mm === LOOSE || mm === ROCK) G[i] = mm | SCORCH << 3; }
    }
    if (wx >= 0) shockAt(wx, wy, 30, 24, { own: t }, true);               // the water carries it to whoever is standing in it
    eFx.push({ kind: 'prod', x0: m.x, y0: m.y, x1: x, y1: y, t0: time, dur: 0.25 });
    for (let k = 0; k < 10 && sparks.length < 900; k++) sparks.push({ x: x, y: y, vx: (Math.random() - 0.5) * 90, vy: (Math.random() - 0.5) * 90 - 20, life: 0.2 + Math.random() * 0.25, col: EMP_COL[k & 3], g: 0.4 });
    light(m.x, m.y, 30, 0.2, 0.8); light(x, y, 50, 0.3, 0.9); shake = Math.max(shake, 1.5); snd('crackle'); snd('prodzap');   // SOUND: cattle prod: a short fat electric ZAP with a buzzing tail
  }
  // the computer's aim with it (13-computer-players.js beamAim; x0, y0 the barrel's pivot, dx, dy, d to the foe's middle): null when
  // the foe is out of reach, behind earth, or well below the barrel; a foe a little below it is laid on flat (the bolt grazes its hull)
  function prodAim(t, w, A, x0, y0, dx, dy, d) {
    if (d > PROD_L + 12 || d < 20) return null;
    let a = Math.atan2(-dy, dx) * 180 / Math.PI;
    if (a < 0) { if (a > -20) a = 0; else if (a < -160) a = 180; else return null; }
    for (let q = 20; q < d - 10; q += 2) if (solid(cell(Math.round(x0 + dx * q / d), Math.round(y0 + dy * q / d)))) return null;
    a += (rnd() + rnd() - 1) * (rnd() < A.acc ? 1 : 4);
    return { a: clamp(Math.round(a), 0, 180), p: t.p, w: w };
  }

  // ---- what an electric shell does when it comes down (from burst; w is already scaled) ----
  function elecBurst(x, y, w, s) {
    if (w.elec === 'rod') rodLand(x, y, w, s);
    else if (w.elec === 'net') snetOpen(x, y - 3, s, 0.5);                 // struck something before the top of its arc: it opens there, half as wide
    else if (w.elec === 'bomb') {                                         // a shell's blast, then the shock
      blast(x, y, w); const k = w.r / 15;
      shockAt(x, y - 2, 46 * k, 30 * eDmgK(), s);
      eFx.push({ kind: 'ring', x: x, y: y - 2, r: 46 * k, t0: time, dur: 0.6 });
      for (let q = 0; q < 24 && sparks.length < 900; q++) { const a = Math.random() * 6.283, v = 60 + Math.random() * 160; sparks.push({ x: x, y: y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 0.2 + Math.random() * 0.3, col: EMP_COL[q & 3], g: 0.2 }); }
      light(x, y, 90, 0.4, 0.8); snd('empsnap'); snd('shockblast');          // SOUND: shock bomb: a blast with a sharp electric crack and a sizzling discharge after it
    }
  }

  // ---- lightning rod ----
  function rodLand(x, y, w, s) {
    const tk = s ? (s.shHit && s.shHit.alive ? s.shHit : hitsTank(s.x, s.y, s)) : null;   // stuck on a tank (or on its dome), or in the ground
    const base = tk ? Math.min(y, tk.y - KINDS[tk.kind || 0].hh * 2) : y;
    const top = Math.min(base - 70, Math.max(vy, -240) + VH / zEff * 0.2);   // up to the top of the view as it is now, the pennant just below the HUD (vy: the window's top, 15-camera.js)
    eRods.push({ x: x, base: base, top: top, tk: tk, ox: tk ? x - tk.x : 0, oy: tk ? base - tk.y : 0, t: 0, n: 0, own: s ? cred(s) : blame, dmg: w.dmg * eDmgK(), g: G, done: false, hitT: -9 });
    if (state === 'flight' && hits.length < 78) hits.push(x, top + 30);   // the camera takes in the pole
    for (let k = 0; k < 10 && sparks.length < 900; k++) sparks.push({ x: x, y: base, vx: (Math.random() - 0.5) * 60, vy: -30 - Math.random() * 60, life: 0.3, col: k & 1 ? '#c8ccd8' : '#fff3c4', g: 1 });
    snd('clink'); snd('rodclang');                                        // SOUND: lightning rod: a metal clang, then a ratcheting telescopic pole shooting up
  }
  function rodStep(R) {
    R.t += DT;
    if (R.tk && !R.tk.alive) R.tk = null;                                 // its tank is gone: the pole stands in the ground where it was
    if (R.tk) { R.x = R.tk.x + R.ox; R.base = R.tk.y + R.oy; }
    else { let n = 0; while (n++ < 3 && R.base < H - FLOOR - 1 && !solid(cell(Math.round(R.x), Math.round(R.base) + 1))) R.base++; }   // settles with the ground under it
    if (R.n >= ROD_N) { if (R.t > ROD_T0 + ROD_N * ROD_GAP) R.done = true; return; }   // the last strike's flash fades, then the flight can end
    if (R.t < ROD_T0 + R.n * ROD_GAP) return;
    R.n++; R.hitT = time;                                                 // a strike
    const x = Math.round(R.x), pts = []; let px = x + (Math.random() - 0.5) * 50;
    for (let yy = Math.min(-20, camY - 10, R.top - 30); yy < R.top; yy += 7) { px += (x - px) * 0.2 + (Math.random() - 0.5) * 12; pts.push(Math.round(px), yy); }
    pts.push(x, Math.round(R.top)); eFx.push({ kind: 'bolt', pts: pts, t0: time, dur: 0.3 });
    skyFlash = 1; light(x, R.top + 10, 120, 0.5, 1.2); light(x, R.base - 20, 150, 0.6, 1.4); shake = Math.max(shake, 5); snd('rodstrike');   // SOUND: lightning rod strike: a close, sharp thunderclap with a ringing metallic buzz down the pole
    if (R.tk) { if (vol) blame = R.own; eZap(R.tk, R.dmg, x, R.base); }
    else shockAt(x, R.base, 34, R.dmg, R);
    for (let k = 0; k < 12 && sparks.length < 900; k++) sparks.push({ x: x, y: R.base, vx: (Math.random() - 0.5) * 120, vy: -20 - Math.random() * 60, life: 0.2 + Math.random() * 0.3, col: EMP_COL[k & 3], g: 0.6 });
  }

  // ---- shock net ----
  function snetOpen(x, y, s, frac) {                                       // the canister bursts open: nodes spread from the middle to full width
    const N = { x: x, y: y, vx: (s ? s.vx : 0) * 0.3, vy: 0, t: 0, half: NET_HALF * frac, nx: [], ny: [], st: [], hit: [], wx: [], own: s ? cred(s) : blame, dmg: s ? s.w.dmg * eDmgK() : 30, g: G, done: false, endT: 0 };
    for (let i = 0; i < NET_N; i++) { N.nx.push(x); N.ny.push(y); N.st.push(0); }   // st: 0 falling, 1 come to rest, 2 gone off the field
    eNets.push(N); if (state === 'flight' && hits.length < 76) hits.push(Math.round(x), Math.round(y), Math.round(x), groundAt(x));
    for (let k = 0; k < 18 && sparks.length < 900; k++) { const a = Math.random() * 6.283, v = 30 + Math.random() * 80; sparks.push({ x: x, y: y, vx: Math.cos(a) * v, vy: Math.sin(a) * v * 0.5, life: 0.3 + Math.random() * 0.2, col: EMP_COL[k & 3], g: 0.2 }); }
    light(x, y, 60, 0.35, 0.8); snd('split'); snd('netopen');            // SOUND: shock net opening: a pop and a spreading electric crackle
  }
  function netStep(N) {
    N.t += DT;
    N.vy += GRAV * 0.6 * DT; N.vy -= N.vy * 0.6 * DT; N.vx += (wind * 1.5 - N.vx) * DT * 0.8;   // slower than a shell: drag, and it drifts with the wind a little
    N.x += N.vx * DT; N.y += N.vy * DT;
    const g = Math.min(1, N.t / NET_OPEN), half = 6 + (N.half - 6) * (1 - (1 - g) * (1 - g));
    let left = 0;
    for (let i = 0; i < NET_N; i++) {
      if (N.st[i]) continue;
      const f = i / (NET_N - 1) * 2 - 1, ty = N.y + 7 * g * (1 - f * f); let tx = N.x + f * half;   // it sags in the middle as it opens, so the middle comes down first
      if (WALL === 'wrap') tx = (tx % W + W) % W;
      const x0 = N.nx[i], y0 = N.ny[i], dx = tx - x0, dy = ty - y0, n = Math.max(1, Math.ceil(Math.max(Math.abs(WALL === 'wrap' && Math.abs(dx) > W / 2 ? 0 : dx), Math.abs(dy))));
      for (let k = 1; k <= n && !N.st[i]; k++) {
        const x = WALL === 'wrap' && Math.abs(dx) > W / 2 ? tx : x0 + dx * k / n, y = y0 + dy * k / n, ix = Math.round(x), iy = Math.round(y);
        if (ix < 0 || ix >= W) { N.st[i] = 2; break; }                    // off the side of the field
        if (iy >= H - FLOOR - 1) { N.nx[i] = x; N.ny[i] = H - FLOOR - 1; N.st[i] = 1; break; }
        const sd = shDomeAt(x, y, null); if (sd) { N.nx[i] = x; N.ny[i] = y; N.st[i] = 1; netShock(N, sd, x, y); break; }   // comes down on an energy dome: the dome takes it
        const tk = iy >= 0 ? hitsTank(x, y, null) : null; if (tk) { N.nx[i] = x; N.ny[i] = y; N.st[i] = 1; netShock(N, tk, x, y); break; }
        const c = cell(ix, iy);
        if (solid(c)) { N.nx[i] = x; N.ny[i] = y - 1; N.st[i] = 1; break; }
        if ((c & 7) === WATER && iy >= 0) {                               // into water: the water carries it to whoever stands in it
          N.nx[i] = x; N.ny[i] = y; N.st[i] = 1; let near = false;
          for (let q = 0; q < N.wx.length; q++) if (Math.abs(N.wx[q] - x) < 44) near = true;
          if (!near) { N.wx.push(x); shockAt(x, y, 22, 18 * eDmgK(), N, true); snd('shockfizz'); }   // SOUND: shock net in water: a hissing electric fizz
          break;
        }
        N.nx[i] = x; N.ny[i] = y;
      }
      if (!N.st[i]) left++;
    }
    if (!left || N.t > 14) { N.done = true; N.endT = time; for (let i = 0; i < NET_N; i++) if (!N.st[i]) N.st[i] = 2; }   // spent: its whole width has come to rest (or it fell out of the world)
  }
  function netShock(N, t, x, y) {                                         // a tank under the net: once
    if (N.hit.indexOf(t) >= 0) return; N.hit.push(t);
    if (vol) blame = N.own; eZap(t, N.dmg, x, y);
    light(x, y, 50, 0.3, 0.9); snd('netshock');                            // SOUND: shock net shocking a tank: a hard buzzing zap
  }

  // ---- every tick (14-update.js) ----
  function elecBusy() { for (let i = 0; i < eRods.length; i++) if (!eRods[i].done) return true; for (let i = 0; i < eNets.length; i++) if (!eNets[i].done) return true; return false; }
  function elecStep() {
    const live = state === 'flight' || state === 'settle';
    for (let i = eRods.length - 1; i >= 0; i--) { const R = eRods[i]; if (R.g !== G || !live) { eRods.splice(i, 1); continue; } if (state === 'flight') rodStep(R); }   // a spent pole goes when the next turn's aim begins (or a new field)
    for (let i = eNets.length - 1; i >= 0; i--) { const N = eNets[i]; if (N.g !== G || (N.done && time - N.endT > 0.8)) { eNets.splice(i, 1); continue; } if (!N.done && state === 'flight') netStep(N); }
    if (state === 'flight') for (let i = 0; i < shots.length; i++) { const s = shots[i]; if (s.w.elec && (tickN & 3) === 0 && sparks.length < 900) sparks.push({ x: s.x + (Math.random() - 0.5) * 4, y: s.y + (Math.random() - 0.5) * 4, vx: (Math.random() - 0.5) * 30, vy: (Math.random() - 0.5) * 30, life: 0.15, col: EMP_COL[(tickN >> 2) & 3], g: 0 }); }   // the canisters crackle as they fly
  }

  // ---- drawing (16-drawing.js, with the shells) ----
  function eJag(x0, y0, x1, y1, amp, col, wide) {                         // a jagged bolt from one point to another, new every frame
    const dx = x1 - x0, dy = y1 - y0, L = Math.sqrt(dx * dx + dy * dy) || 1, n = Math.max(2, Math.round(L / 6)), ux = -dy / L, uy = dx / L, R = Math.random;
    let px = x0, py = y0;
    for (let k = 1; k <= n; k++) { const f = k / n, o = k === n ? 0 : (R() - 0.5) * 2 * amp * Math.sin(f * Math.PI), qx = x0 + dx * f + ux * o, qy = y0 + dy * f + uy * o; line(px, py, qx, qy, col, wide); px = qx; py = qy; }
  }
  function drawElec() {
    const R = Math.random;
    if (state === 'aim') for (let i = eRods.length - 1; i >= 0; i--) if (eRods[i].done) eRods.splice(i, 1);
    for (let i = 0; i < eRods.length; i++) drawRod(eRods[i]);
    for (let i = 0; i < eNets.length; i++) drawNet(eNets[i]);
    for (let i = eFx.length - 1; i >= 0; i--) {
      const f = eFx[i], p = (time - f.t0) / f.dur; if (p >= 1 || p < 0) { eFx.splice(i, 1); continue; }
      if (f.kind === 'prod') {                                            // the bolt: a fat crackling glow round a white core, with forks off it
        const x0 = f.x0 - camXi, y0 = f.y0 - camYi, x1 = f.x1 - camXi, y1 = f.y1 - camYi;
        if (p > 0.6 && (tickN & 1)) continue;
        eJag(x0, y0, x1, y1, 4, p < 0.4 ? '#8ad4ff' : '#4a8fe0', p < 0.5); eJag(x0, y0, x1, y1, 3, '#ffffff', false);
        for (let k = 0; k < 2; k++) { const q = R(); empArc(x0 + (x1 - x0) * q, y0 + (y1 - y0) * q, Math.atan2(y1 - y0, x1 - x0) + (R() - 0.5) * 2.4, 5 + R() * 9, k ? '#c8fbff' : '#ffffff'); }
        if (p < 0.5) disc(Math.round(x1), Math.round(y1), 3 - Math.round(p * 4), '#ffffff', 0);
      } else if (f.kind === 'bolt') {                                     // a strike on the pole, drawn as the storm's lightning is
        if (p > 0.4 && ((time * 60) | 0) & 1) continue; const P = f.pts;
        for (let k = 2; k < P.length; k += 2) { line(P[k - 2] - camXi, P[k - 1] - camYi, P[k] - camXi, P[k + 1] - camYi, '#c8d8ff', p < 0.3); line(P[k - 2] - camXi, P[k - 1] - camYi, P[k] - camXi, P[k + 1] - camYi, '#ffffff', false); }
      } else if (f.kind === 'arcs') {                                     // a bolt from where the shock was let loose to each tank it reached
        if (p > 0.5 && (tickN & 1)) continue;
        for (let k = 0; k < f.to.length; k++) { const t = f.to[k]; eJag(f.x - camXi, f.y - camYi, t.x - camXi, t.y - 8 - camYi, 5, k & 1 ? '#8ad4ff' : '#c8fbff', p < 0.3); eJag(f.x - camXi, f.y - camYi, t.x - camXi, t.y - 8 - camYi, 3, '#ffffff', false); }
      } else if (f.kind === 'ring') {                                     // the shock bomb's ring of crackle running out
        const x = f.x - camXi, y = f.y - camYi, rr = f.r * Math.min(1, p / 0.35), n = Math.ceil(rr * 3);
        for (let k = 0; k < n; k++) { if (p > 0.5 && (k & 1)) continue; const a = k / n * 6.283, j = R() < 0.3 ? (R() - 0.5) * 4 : 0; cx.fillStyle = EMP_COL[(k + tickN) & 3]; cx.fillRect(Math.round(x + Math.cos(a) * (rr + j)), Math.round(y + Math.sin(a) * (rr + j)), 2, 2); }
        if (p < 0.7) for (let k = 0; k < 5; k++) empArc(x, y, R() * 6.283, rr * (0.4 + R() * 0.6), k & 1 ? '#ffffff' : '#8ad4ff');
      } else if (f.kind === 'jolt' && f.t.alive) {                        // current crawling over a tank that took a shock
        const t = f.t, x = Math.round(t.x) - camXi, y = Math.round(t.y) - camYi, hh = KINDS[t.kind || 0].hh * 2;
        for (let k = 0; k < 3; k++) if (R() < 0.8) empArc(x - 13 + R() * 26, y - 1 - R() * hh, R() * 6.283, 4 + R() * 7, k & 1 ? '#8ad4ff' : '#ffffff');
      }
    }
  }
  function drawRod(Rd) {                                                  // the pole: up out of its canister to the top of the view, a pennant at the tip
    const R = Math.random, x = Math.round(Rd.x) - camXi, by = Math.round(Rd.base) - camYi, full = Rd.base - Rd.top, e = Math.min(1, Rd.t / ROD_UP), h = Math.round(full * (1 - (1 - e) * (1 - e) * (1 - e))), ty = by - h;
    const hot = time - Rd.hitT < 0.3, fl = hot && ((tickN >> 1) & 1);
    if (hot && time - Rd.hitT < 0.18) { cx.fillStyle = '#4a8fe0'; cx.fillRect(x - 3, ty, 7, h); cx.fillStyle = '#c8fbff'; cx.fillRect(x - 2, ty, 5, h); }   // the strike running down it: a glow round the mast
    cx.fillStyle = fl ? '#ffffff' : '#5c6278'; cx.fillRect(x - 1, ty, 1, h);
    cx.fillStyle = fl ? '#c8fbff' : '#c8ccd8'; cx.fillRect(x, ty, 1, h);
    cx.fillStyle = '#3a3e50'; for (let y = by - 24; y > ty; y -= 24) cx.fillRect(x - 1, y, 3, 1);   // the joints of a telescopic mast
    cx.fillStyle = '#141226'; cx.fillRect(x - 3, by - 5, 7, 5); cx.fillStyle = '#6c7494'; cx.fillRect(x - 2, by - 4, 5, 3); cx.fillStyle = (tickN >> 4) & 1 ? '#8ad4ff' : '#2a4a80'; cx.fillRect(x, by - 3, 1, 1);   // the canister at its foot, a blue light blinking
    cx.fillStyle = '#ffffff'; cx.fillRect(x - 1, ty - 2, 2, 2);         // the tip
    if (e > 0.6) {                                                        // the pennant, streaming downwind and flapping
      const d = wind < 0 ? -1 : 1, fl2 = Math.round(Math.sin(time * 9) * 1.2);
      for (let k = 0; k < 10; k++) { const hgt = Math.max(1, Math.round(6 * (1 - k / 10))), yo = k > 4 ? fl2 * (k - 4) / 3 : 0; cx.fillStyle = k < 2 ? '#ffffff' : '#e0524a'; cx.fillRect(x + d * (k + 1), Math.round(ty + 1 + yo), 1, hgt); }
    }
    if (hot) {                                                            // the strike running down the pole and out along the ground
      for (let k = 0; k < 4; k++) { const y = ty + R() * h; empArc(x, y, (R() < 0.5 ? 0 : Math.PI) + (R() - 0.5) * 1.6, 3 + R() * 6, k & 1 ? '#8ad4ff' : '#ffffff'); }
      if (!Rd.tk) for (let k = 0; k < 6; k++) empArc(x, by - 1, (k & 1 ? 0 : Math.PI) + (R() - 0.5) * 0.4, 14 + R() * 24, k & 2 ? '#8ad4ff' : '#ffffff');
      disc(x, by - 2, 4, '#c8fbff', 1);
    }
  }
  function drawNet(N) {                                                   // a strip of mesh: nodes up and down by turns, every one joined to the next two
    const R = Math.random, fade = N.done ? 1 - (time - N.endT) / 0.8 : 1; if (fade <= 0) return;
    cx.globalAlpha = Math.max(0, fade);
    const sx = function (i) { return N.nx[i] - camXi; }, sy = function (i) { return N.ny[i] - camYi + (N.st[i] === 1 ? 0 : (i & 1 ? 3 : -2)); };
    for (let i = 0; i < NET_N; i++) {
      if (N.st[i] === 2) continue;
      for (let j = i + 1; j <= i + 2 && j < NET_N; j++) {
        if (N.st[j] === 2 || Math.abs(N.nx[j] - N.nx[i]) > 20) continue; // gone, or wrapped round the field
        const col = ((i + j + (tickN >> 2)) % 5) === 0 ? '#ffffff' : j === i + 1 ? '#8ad4ff' : '#4a8fe0';
        if (j === i + 1 && R() < 0.08) eJag(sx(i), sy(i), sx(j), sy(j), 2, '#ffffff', false); else line(sx(i), sy(i), sx(j), sy(j), col, false);
      }
    }
    for (let i = 0; i < NET_N; i += 2) { if (N.st[i] === 2) continue; cx.fillStyle = ((i >> 1) + (tickN >> 3)) & 1 ? '#ffffff' : '#c8fbff'; cx.fillRect(Math.round(sx(i)) - 1, Math.round(sy(i)) - 1, 2, 2); }   // the knots
    if (!N.done) for (let k = 0; k < 3; k++) { const i = (R() * NET_N) | 0; if (N.st[i] !== 2 && R() < 0.7) empArc(sx(i), sy(i), R() * 6.283, 4 + R() * 7, k & 1 ? '#ffffff' : '#8ad4ff'); }   // crackling
    cx.globalAlpha = 1;
  }
