  // ---------- shots ----------
  function muzzle(t) {                                                    // the end of this vehicle's own barrel (or rocket pod), as drawBarrel draws it: pivot px ahead of centre and py up, len long, all doubled on the field
    const a = t.a * Math.PI / 180, K = KINDS[t.kind || 0], c = DM.cos(a), s = DM.sin(a), L = K.len * 2 + 1;
    return { x: t.x + (K.px ? (t.a > 90 ? -K.px : K.px) * 2 : 0) + c * L, y: t.y - K.py * 2 - s * L, c: c, s: s };
  }
  function speedOf(p) { return 60 + p * 2.7; }
  // FIRE: the shot goes at the top of the next step (goRun, 21-online-play.js), on this device and every other one alike.
  // auto: the computer or the fire clock, which a pause card on this device does not hold up online
  function fire(auto) {
    if (state !== 'aim' || (paused && !auto) || goReq) return;
    if (vol) { volReady(); return; }                                      // planning a volley: FIRE means READY (08b-volley.js)
    if (NET.on && !netAuth(cur)) return;
    goReq = { k: 'fire' };
  }
  function shoot(t) {                                                     // t's gun goes off, as it is aimed (fire, and each gun of a volley)
    const w = WEAPONS[t.w], m = muzzle(t), v = speedOf(t.p) * (w.vk || 1);   // vk: a faster round (the sabot), here, in the aim guide and in simShot
    t.threat += 1 + (w.cost || 0) / 1500; if (!vol || vrnd() * vol.grp.length < 2) say(t, pick(SAY_FIRE), '');   // a volley: a couple of them say something, not the whole line at once
    if (t.ammo[t.w] !== Infinity) t.ammo[t.w]--;
    closePicker();
    if (w.gun) { if (t.beacon) t.beacon.spent = true; salvos.push({ t: t, w: w, time: w.gun, acc: 0, n: 0 }); state = 'flight'; ai = null; hudDirty = true; bannerT = 0; el('banner').classList.remove('on'); return; }
    if (w.salvo) {                                                        // a barrage: shell after shell from the barrel
      if (t.beacon) t.beacon.spent = true;
      salvos.push({ t: t, w: w, left: w.salvo, next: 0 }); state = 'flight'; ai = null; hudDirty = true; bannerT = 0; el('banner').classList.remove('on'); return;
    }
    if (w.pellets || w.ray) { if (t.beacon) t.beacon.spent = true; dfFire(t, w, m); state = 'flight'; ai = null; hudDirty = true; bannerT = 0; el('banner').classList.remove('on'); return; }   // shotguns and the mini ion gun (09b-direct-fire)
    if (w.cone) { if (t.beacon) t.beacon.spent = true; plasma(t, w, m); state = 'flight'; ai = null; hudDirty = true; bannerT = 0; el('banner').classList.remove('on'); return; }
    if (w.bore) { if (t.beacon) t.beacon.spent = true; boreStart(t, w, m); state = 'flight'; ai = null; hudDirty = true; bannerT = 0; el('banner').classList.remove('on'); return; }   // the tunneler drills from the muzzle (11b-diggers.js)
    if (w.elec === 'prod') { prodFire(t, w, m); state = 'flight'; ai = null; hudDirty = true; bannerT = 0; el('banner').classList.remove('on'); return; }   // the cattle prod's short bolt (11d-electric.js)
    if (w.beam) { lance(t, w, m); state = 'flight'; ai = null; hudDirty = true; bannerT = 0; el('banner').classList.remove('on'); return; }
    if (w.toma || w.lgb) { airFire(t, w, m, v); state = 'flight'; ai = null; hudDirty = true; bannerT = 0; el('banner').classList.remove('on'); return; }   // the Tomahawk, and the laser guided bomb's marker (10c-air.js)
    if (w.tracer) t.trace = []; else if (t.beacon) t.beacon.spent = true;
    shots.push({ x: m.x, y: m.y, vx: m.c * v, vy: -m.s * v, w: w, own: t, t: 0, wet: false });
    for (let i = 0; i < 12; i++) ember(m.x, m.y, m.c * (30 + vrnd() * 70) + (vrnd() - 0.5) * 36, -m.s * (30 + vrnd() * 70) + (vrnd() - 0.5) * 36, 0.2 + vrnd() * 0.25, 0.2);
    for (let i = 0; i < 4; i++) smoke(m.x + m.c * i * 2, m.y - m.s * i * 2, 2 + vrnd() * 2, 0.6 + vrnd() * 0.5, m.c * (14 - i * 3), -m.s * (14 - i * 3) - 4, i * 0.03);
    light(m.x, m.y, 26, 0.14); snd(w.tracer ? 'ping' : w.kin ? 'sabotfire' : 'fire', w.r > 18); if (AU) AU.whistle(0);
    state = 'flight'; ai = null; hudDirty = true; bannerT = 0; el('banner').classList.remove('on');
  }
  function hitsTank(x, y, s) {
    for (let i = 0; i < tanks.length; i++) { const t = tanks[i]; if (!t.alive || (s && t === s.own && s.t < 0.3)) continue; if (Math.abs(x - t.x) <= 14 && y >= t.y - KINDS[t.kind || 0].hh * 2 && y <= t.y) return t; }
    return null;
  }
  // moves a shot one step; returns 0 flying, 1 burst at (s.x, s.y), 2 left the field
  const SPRING_TOP = 720;                                                 // spring walls: no faster than this (px a second, either way; full power is 330)
  function stepShot(s, real) {
    s.t += DT;
    const ix0 = s.x | 0, iy0 = s.y | 0, inW = iy0 >= 0 && iy0 < H && ix0 >= 0 && ix0 < W && (G[iy0 * W + ix0] & 7) === WATER;
    if (!s.jet) s.vy += GRAV * DT;
    const hot = s.w && (s.w.pball || s.w.bolt) ? (s.w.pball ? 4 : 1) : 0;   // plasma and blaster bolts boil their way through water and melt through jello (09b-direct-fire.js); the number is how wide
    if (inW && !hot) { s.vx *= 0.9; s.vy *= 0.9; if (real && !s.wet) { s.wet = true; splash(s.x, s.y, 10); snd('splash'); } } else { if (!s.jet && !s.calm) s.vx += wind * WIND_K * DT; if (real) s.wet = false; }
    if (real) shSteer(s);                                                 // a forcefield bends it away (12c-shields.js)
    const n = Math.max(1, Math.ceil(Math.max(Math.abs(s.vx), Math.abs(s.vy)) * DT)), dy = s.vy * DT / n; let dx = s.vx * DT / n;
    if (!(n < 20000)) return 2;                                           // (a speed no shell can have: gone, rather than a step that never ends)
    for (let k = 0; k < n; k++) {
      let nx = s.x + dx; const ny = s.y + dy;
      if (WALL !== 'out' && (nx < 0 || nx >= W)) {                        // side walls: wrap round, or bounce (a spring wall adds speed)
        if (WALL === 'solid') { s.x = nx < 0 ? 0 : W - 1; s.y = ny; return 1; }   // a solid wall: whatever hits it goes off there
        if (WALL === 'wrap') nx += nx < 0 ? W : -W;
        else { const e = WALL === 'spring' ? 1.25 : 0.92; s.vx = -s.vx * e; dx = -dx * e; nx = nx < 0 ? 0.5 : W - 0.5; if (s.ac) s.jet = false;   // a gunship round knocked off its line has no motor: from here gravity has it
          if (WALL === 'spring') { s.vy *= 1.08; const sp = Math.max(Math.abs(s.vx), Math.abs(s.vy)); if (sp > SPRING_TOP) { const q = SPRING_TOP / sp; s.vx *= q; s.vy *= q; dx *= q; } }
          if (real) { snd(WALL === 'spring' ? 'spring' : 'bounce'); for (let q = 0; q < 6; q++) sparks.push({ x: nx, y: ny, vx: (nx < 5 ? 1 : -1) * vrnd() * 50, vy: (vrnd() - 0.5) * 60, life: 0.3, col: WALL === 'spring' ? '#7dff5a' : '#ff9a3c', g: 0.4 }); } }   // spring: faster each time, up to a top speed (uncapped, a shell in low gravity gained without end, and so did the work of one step)
      }
      if (real) for (let q = 0; q < tanks.length; q++) {                  // shields that meet a shell before the tank does
        const o = tanks[q]; if (!o.alive || !o.sh || (o === s.own && s.t < 0.5)) continue;
        if (o.sh.kind === 'spring') { const ex = nx - o.x, ey = ny - (o.y - 8), d2 = ex * ex + ey * ey; if (d2 < 676 && ex * s.vx + ey * s.vy < 0) { const d = Math.sqrt(d2) || 1, ux = ex / d, uy = ey / d, dot = s.vx * ux + s.vy * uy; s.vx = (s.vx - 2 * dot * ux) * 0.9; s.vy = (s.vy - 2 * dot * uy) * 0.9; if (s.ac) s.jet = false; o.sh.hp -= 12; o.sh.flash = 0.3; snd('spring'); for (let z = 0; z < 6; z++) sparks.push({ x: nx, y: ny, vx: ux * 60 + (vrnd() - 0.5) * 50, vy: uy * 60 + (vrnd() - 0.5) * 50, life: 0.3, col: '#7dff5a', g: 0.4 }); if (o.sh.hp <= 0) { o.sh = null; hudDirty = true; snd('steam'); } return 0; } }
        else if (o.sh.kind === 'canopy' && s.vy > 0 && Math.abs(nx - o.x) <= 21 && ny >= o.y - 36 && ny <= o.y - 30) return 1;   // bursts on the roof
        else if (o.sh.kind === 'energy' && shStop(o, s, nx, ny)) return 1;   // an energy weapon stops at an energy dome (12c-shields.js)
      }
      const ix = Math.floor(nx), iy = Math.floor(ny);
      if (ix < -80 || ix >= W + 80 || iy >= H) return 2;
      if (hot && ix >= 0 && ix < W && iy >= 0 && iy < H) { const hm = G[iy * W + ix] & 7; if (hm === WATER) { if (real) dfBoil(ix, iy, hot); } else if (JELLO && (hm === DIRT || hm === LOOSE) && (s.melt = (s.melt || 0) + 1) <= (s.w.pball ? 130 : 26)) { if (real) dfMelt(ix, iy, hot); s.x = nx; s.y = ny; if (hitsTank(nx, ny, s)) return 1; continue; } }   // jello: straight through for a way, a tunnel of melt behind it
      if (ix >= 0 && ix < W && iy >= 0 && solid(G[iy * W + ix])) {
        if (JELLO && !s.jet && (G[iy * W + ix] & 7) !== ROCK) { const j = jelly(s, ix, iy, real); if (j === 1) return 0; if (j === 2) { s.x = nx; s.y = ny; if (hitsTank(nx, ny, s)) return 1; continue; } }
        return 1;
      }
      s.x = nx; s.y = ny;
      if (hitsTank(nx, ny, s)) return 1;
    }
    return s.t > 70 ? 2 : 0;
  }
  // Jello: a glancing shell skips off once; one that comes in square-on sinks in a little way before it goes off.
  // Returns 1 bounced, 2 still sinking, 0 time to burst.
  function jelly(s, ix, iy, real) {
    if (s.pen > 0) { s.pen--; if (real) { G[iy * W + ix] = 0; if (vrnd() < 0.3) sparks.push({ x: ix, y: iy, vx: -s.vx * 0.2 + (vrnd() - 0.5) * 30, vy: -s.vy * 0.2 - 20, life: 0.4, col: ENV.b.top, g: 1 }); } return s.pen > 0 ? 2 : 0; }
    if (s.jel) return 0;
    s.jel = 1;
    let sx = 0, sy = 0;
    for (let dy = -3; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++) if (solid(cell(ix + dx, iy + dy))) { sx += dx; sy += dy; }
    const l = Math.sqrt(sx * sx + sy * sy), v = Math.sqrt(s.vx * s.vx + s.vy * s.vy);
    if (l < 0.5 || v < 1) return 0;
    const nx = -sx / l, ny = -sy / l, dot = s.vx * nx + s.vy * ny, into = -dot / v;
    if (into <= 0.05) return 0;
    const w = s.w || {};
    if (into > 0.8) {                                                     // within about 35 degrees of square-on
      if (w.roll || w.dig || w.mine || w.tracer || w.call) return 0;
      s.pen = Math.round(clamp(7 + v / 30, 8, 16)); s.vx *= 0.5; s.vy *= 0.5; if (real) snd('mud');
      return 2;
    }
    if (v < 45) return 0;
    s.vx = (s.vx - 2 * dot * nx) * 0.55; s.vy = (s.vy - 2 * dot * ny) * 0.55;
    if (real) { snd('bounce'); for (let q = 0; q < 7; q++) sparks.push({ x: ix, y: iy - 1, vx: (vrnd() - 0.5) * 60, vy: -20 - vrnd() * 50, life: 0.35 + vrnd() * 0.3, col: q & 1 ? ENV.b.top : ENV.b.dirt, g: 1 }); }
    return 1;
  }
  // A roller rolls on from where it lands as a ball would (the same rules as the main game's roller.rs): it loses a little
  // speed on the flat and more on every step it climbs, gains it back going down, and turns round at a wall, the edge of the
  // field or a climb it has no speed for. It keeps going until it comes to rest (in a dip, on the flat once it has run out of
  // speed, or against a tank); then it beeps three times over half a second and bursts.
  const ROLL = { speed: 58, top: 110, slow: 10, drag: 0.4, climb: 6, drop: 5, rebound: 0.5, fuse: 30, beep: 10, longest: 12 };   // cells a second; fuse and beep in ticks; longest in seconds
  function rollDrops(s, dir) { const nx = s.x + dir; return nx >= 1 && nx < W - 1 && !solid(cell(nx, s.y)) && !solid(cell(nx, s.y + 1)); }   // the ground falls away on that side
  function stepRoll(s) {
    const R = s.roll; s.t += DT; R.run += DT;
    let fell = 0; while (s.y < H - 1 && !solid(cell(s.x, s.y + 1))) { s.y++; fell++; }       // the ground under it has gone (another blast): it drops
    if (fell && R.rest > 0 && !hitsTank(s.x, s.y, s)) { R.rest = 0; R.speed = ROLL.slow; }   // and rolls on from there
    if (R.rest > 0) { R.rest++; if (R.rest > ROLL.fuse) return 1; if ((R.rest - 1) % ROLL.beep === 0) snd('ping'); return 0; }
    let stop = R.run > ROLL.longest; R.acc += R.speed * DT;
    while (!stop && R.acc >= 1) {
      R.acc--; const nx = s.x + R.dir, edge = nx < 1 || nx >= W - 1;
      const step = !edge && solid(cell(nx, s.y)) && !solid(cell(nx, s.y - 1)) && !solid(cell(s.x, s.y - 1));
      if (edge || (solid(cell(nx, s.y)) && !(step && R.speed - ROLL.climb >= ROLL.slow))) { R.dir = -R.dir; R.speed *= ROLL.rebound; }   // it turns round
      else {
        if (step) { s.y--; R.speed -= ROLL.climb; }
        s.x = nx; R.dist += R.dir; let d = 0;
        while (s.y < H - 1 && !solid(cell(s.x, s.y + 1))) { s.y++; d++; }
        R.speed = d ? Math.min(ROLL.top, R.speed + ROLL.drop * d) : R.speed - ROLL.drag;
        if (hitsTank(s.x, s.y, s)) stop = true;
        else if (R.dist % 7 === 0) { snd('roll'); if (vrnd() < 0.5) sparks.push({ x: s.x, y: s.y, vx: -R.dir * 10, vy: -12, life: 0.3, col: '#c9a070', g: 1 }); }
      }
      if (!stop && R.speed < ROLL.slow) {                              // out of speed: it goes on only where the ground falls away, ahead first
        if (rollDrops(s, R.dir)) R.speed = ROLL.slow; else if (rollDrops(s, -R.dir)) { R.dir = -R.dir; R.speed = ROLL.slow; } else stop = true;
      }
    }
    if (!stop) return 0;
    R.speed = 0; R.acc = 0; R.rest = 1; snd('ping'); return 0;        // at rest: the fuse starts with the first beep
  }
  // a digger bores on in the direction it struck, then bursts underground
  function stepDig(s) {
    const D = s.dig; s.t += DT; D.acc += 62 * DT;
    while (D.acc >= 1) {
      D.acc--; s.x += D.ux; s.y += D.uy; D.left--; D.n++;
      const ix = Math.round(s.x), iy = Math.round(s.y);
      if (ix < 2 || ix >= W - 2 || iy >= H - FLOOR - 2 || iy < 2) return 1;
      const here = G[iy * W + ix] & 7;
      if (here === ROCK || D.left <= 0 || hitsTank(s.x, s.y, s)) return 1;
      if (here === AIR) { if (++D.air > 5 && D.n > 8) return 1; } else D.air = 0;
      for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
        if (dx * dx + dy * dy > 5) continue; const i = (iy + dy) * W + ix + dx, m = G[i] & 7;
        if (m === DIRT || m === LOOSE || m === MUD) { if (rnd() < 0.3 && grains.length < 700) grains.push({ x: ix + dx, y: iy + dy, vx: -D.ux * (30 + rnd() * 50) + (rnd() - 0.5) * 30, vy: -D.uy * (30 + rnd() * 50) - 30 - rnd() * 30, c: LOOSE | (G[i] & 0x38) }); G[i] = 0; }
      }
      if (D.n % 4 === 0) snd('drill');
    }
    return 0;
  }
  function updateShots() {
    pdStep();                                                             // point defence shoots at what is coming in (12c-shields.js)
    if (AU) AU.whistle(shots.length && !shots[0].roll && !shots[0].dig ? shots[0].vy : null);
    for (let i = shots.length - 1; i >= 0; i--) {
      const s = shots[i];
      if (s.w.guided && s.own && s.own.beacon) {                          // once it is coming down it lights a jet and drives at the beacon
        const B = s.own.beacon, dx = B.x - s.x, dy = B.y - s.y, d = Math.sqrt(dx * dx + dy * dy) || 1;
        if (!s.jet && s.vy > 0 && s.t > 0.35) { s.jet = true; snd('jet'); light(s.x, s.y, 40, 0.3); }
        if (s.jet) {
          if (d < 5) { shots.splice(i, 1); s.dir = dx < 0 ? -1 : 1; burst(s.x, s.y, s.w, s); continue; }
          s.vx = dx / d * 400; s.vy = dy / d * 400;
          for (let k = 0; k < 3; k++) ember(s.x, s.y, -s.vx * 0.15 + (vrnd() - 0.5) * 40, -s.vy * 0.15 + (vrnd() - 0.5) * 40, 0.2 + vrnd() * 0.3, 0.2);
          if (tickN % 3 === 0) smoke(s.x, s.y, 2, 0.7, 0, -4);
        }
      }
      if (s.w.nuke && s.vy > 0) {                                         // airburst: one tank length above whatever is below
        const ix = Math.round(s.x), iy = Math.round(s.y); let near = false;
        for (let d = 1; d <= 15 && !near; d++) if (solid(cell(ix, iy + d)) || hitsTank(ix, iy + d, s)) near = true;
        if (near) { shots.splice(i, 1); s.dir = s.vx < 0 ? -1 : 1; burst(s.x, s.y, s.w, s); continue; }
      }
      if (s.w.drone && !s.wet && s.t > 0.3) {                             // a drone guns whatever is ahead of its nose
        if (tickN % 5 === 0) {
          const a = DM.atan2(s.vy, s.vx) + (rnd() - 0.5) * 0.07;
          bullets.push({ x: s.x, y: s.y, vx: DM.cos(a) * 430, vy: DM.sin(a) * 430, own: s.own, life: 1.1 }); snd('gun');
        }
        if (tickN % 7 === 0) snd('dronebuzz');                                 // SOUND: small drone motor buzz (shares the helicopter's rotor loop for now)
      }
      const vy0 = s.vy, vx0 = s.vx, r = s.roll ? stepRoll(s) : s.dig ? stepDig(s) : stepShot(s, true);
      if (r === 0 && s.w.mirv && !s.kid && vy0 <= 0 && s.vy > 0 && s.t > 0.25) { shots.splice(i, 1); mirvSplit(s); continue; }   // MIRV: the warheads go at the top of the arc, not straight out of a flat barrel (09c-mirv-cluster)
      if (r === 0 && s.w.fwb && vy0 <= 0 && s.vy > 0 && s.t > 0.25) { shots.splice(i, 1); fwBreak(s.x, s.y, s.w, s, 1); continue; }   // a firework shower breaks at the top of its arc (09d-fireworks.js)
      if (r === 0 && s.w.elec === 'net' && vy0 <= 0 && s.vy > 0 && s.t > 0.25) { shots.splice(i, 1); snetOpen(s.x, s.y, s, 1); continue; }   // the shock net opens at the top of its arc (11d-electric.js)
      if (r === 0 && s.w.split && !s.kid && vy0 <= 0 && s.vy > 0) {   // a cluster breaks up at the top of its arc
        shots.splice(i, 1); const n = s.w.split + (s.w.mines || 0);
        for (let k = 0; k < n; k++) shots.push({ x: s.x, y: s.y, vx: s.vx * (0.62 + k * 0.76 / (n - 1)), vy: -14 + k * 28 / (n - 1), w: s.w.kidMine || (s.w.mines && k % 3 === 1) ? MINE : s.w, own: s.own, t: 1, kid: true, wet: false });
        for (let k = 0; k < 14; k++) ember(s.x, s.y, (vrnd() - 0.5) * 90, (vrnd() - 0.5) * 90, 0.3 + vrnd() * 0.2, 0.3);
        smoke(s.x, s.y, 3, 0.6, 0, -4); light(s.x, s.y, 22, 0.15); snd('split');
        continue;
      }
      if (r === 0) {
        if (s.roll || s.dig) continue;
        if (s.w.tracer) { if (tickN & 1) s.own.trace.push(Math.round(s.x), Math.round(s.y)); }
        else if ((tickN & 1) === 0 && !s.w.fwk) sparks.push({ x: s.x, y: s.y, vx: 0, vy: -4, life: 0.35, col: s.wet ? '#bfe6ff' : '#d8d2e8', g: 0 });
        continue;
      }
      if (r === 1 && !s.roll && !s.dig && !hitsTank(s.x, s.y, s)) {          // struck the ground: some shells are only getting started
        if (s.w.mine) { mines.push({ x: Math.round(s.x), y: Math.round(s.y), own: s.own, t: 0, fuse: -1 }); shots.splice(i, 1); snd('arm'); continue; }
        if (s.w.roll) { s.x = Math.round(s.x); s.y = Math.round(s.y); s.roll = { dir: vx0 < 0 ? -1 : 1, speed: ROLL.speed, dist: 0, acc: 0, run: 0, rest: 0 }; snd('thud'); continue; }
        if (s.w.dig) { const v = Math.sqrt(vx0 * vx0 + vy0 * vy0) || 1; s.dig = { ux: vx0 / v, uy: vy0 / v, left: s.w.dig, n: 0, air: 0, acc: 0 }; continue; }
      }
      shots.splice(i, 1); s.dir = vx0 < 0 ? -1 : 1;
      if (r === 1) { if (s.w.direct || s.w.pball) dfHit(s); else burst(s.x, s.y, s.w, s); }   // pellets, bolts and plasma balls strike in their own way
    }
  }
  function updateSalvo() {                                                // barrages, rocket salvos, the minigun: as many at once as were fired (a volley)
    for (let i = salvos.length - 1; i >= 0; i--) if (salvoStep(salvos[i])) salvos.splice(i, 1);
  }
  function salvoStep(salvo) {                                             // one tick of one; true when it is done
    const t = salvo.t; salvo.next -= DT;
    if (!t.alive) return true;
    if (salvo.w.gun) {                                                    // minigun: 48 rounds a second at full power, whatever the power dial says
      salvo.time -= DT; salvo.acc += 48 * DT;
      while (salvo.acc >= 1) {
        salvo.acc--; salvo.n++;
        const m = muzzle(t), a = DM.atan2(-m.s, m.c) + (rnd() - 0.5) * 0.105, v = speedOf(100) * (0.985 + rnd() * 0.03);
        bullets.push({ x: m.x, y: m.y, vx: DM.cos(a) * v, vy: DM.sin(a) * v, own: t, life: 7, age: 0, g: 1 });
        if (salvo.n % 3 === 0) { snd('gun'); ember(m.x, m.y, m.c * 60 + (vrnd() - 0.5) * 50, -m.s * 60 + (vrnd() - 0.5) * 50, 0.15 + vrnd() * 0.15, 0.2); }
        if (salvo.n % 8 === 0) { light(m.x, m.y, 20, 0.08, 0.7); sparks.push({ x: t.x - m.c * 6, y: t.y - 14, vx: -m.c * 30 + (vrnd() - 0.5) * 20, vy: -40 - vrnd() * 30, life: 0.5, col: '#ffe27a', g: 1 }); }
      }
      shake = Math.max(shake, 0.8);
      return salvo.time <= 0;
    }
    if (salvo.next > 0) return false;
    if (dfVolley(t, salvo)) return salvo.left <= 0;                                      // rockets, plasma balls and blaster bolts (09b-direct-fire)
    if (fwVolley(t, salvo)) return salvo.left <= 0;                       // roman candle balls (09d-fireworks.js)
    const m = muzzle(t), v = speedOf(t.p) * (1 + (rnd() * 2 - 1) * 0.02);   // each shell within 2% of the set power
    shots.push({ x: m.x, y: m.y, vx: m.c * v, vy: -m.s * v, w: salvo.w, own: t, t: 0, wet: false, kid: true });
    for (let i = 0; i < 7; i++) ember(m.x, m.y, m.c * (30 + vrnd() * 70) + (vrnd() - 0.5) * 36, -m.s * (30 + vrnd() * 70) + (vrnd() - 0.5) * 36, 0.2 + vrnd() * 0.25, 0.2);
    smoke(m.x, m.y, 2 + vrnd() * 2, 0.6 + vrnd() * 0.5, m.c * 12, -m.s * 12 - 4);
    light(m.x, m.y, 26, 0.12); snd('fire'); t.flash = 0; shake = Math.max(shake, 1.5);
    salvo.next = 0.13; return --salvo.left <= 0;
  }
  function updateBullets() {
    for (let i = bullets.length - 1; i >= 0; i--) {
      const b = bullets[i]; b.life -= DT; b.age = (b.age || 0) + DT; let dead = b.life <= 0;
      if (b.g) { b.vy += GRAV * DT; b.vx += wind * WIND_K * DT; }
      const n = Math.max(1, Math.ceil(Math.max(Math.abs(b.vx), Math.abs(b.vy)) * DT)), dx = b.vx * DT / n, dy = b.vy * DT / n;
      for (let k = 0; k < n && !dead; k++) {
        b.x += dx; b.y += dy; const ix = Math.floor(b.x), iy = Math.floor(b.y);
        if (WALL !== 'out' && (ix < 0 || ix >= W)) { if (WALL === 'solid') { dead = true; break; } if (WALL === 'wrap') b.x += ix < 0 ? W : -W; else { b.vx = -b.vx; b.x = ix < 0 ? 0.5 : W - 0.5; } continue; }
        if (ix < -60 || ix >= W + 60 || iy >= H) { dead = true; break; }
        if (iy < 0 || ix < 0 || ix >= W) continue;
        const tt = hitsTank(b.x, b.y, { own: b.own, t: b.age });
        if (tt) { if (vol) blame = cred(b); damage(tt, 2, b.vy > 150 ? tt.y - 40 : tt.y, false, 1); ember(b.x, b.y, -b.vx * 0.1, -30, 0.25); dead = true; break; }
        const c = G[iy * W + ix], m = c & 7;
        if (solid(c)) { if (m === ROCK && ENV.b.station) snd('clink'); if (m !== ROCK && iy < H - FLOOR && rnd() < 0.6) G[iy * W + ix] = 0; sparks.push({ x: b.x, y: b.y, vx: -b.vx * 0.08 + (vrnd() - 0.5) * 30, vy: -25 - vrnd() * 25, life: 0.25, col: m === ROCK ? '#fff3c4' : '#c9a070', g: 1 }); dead = true; }
        else if (m === WATER) { b.life -= 0.05; if (vrnd() < 0.1) sparks.push({ x: b.x, y: b.y, vx: 0, vy: -20, life: 0.2, col: '#bfe6ff', g: 1 }); }
      }
      if (dead) bullets.splice(i, 1);
    }
  }
