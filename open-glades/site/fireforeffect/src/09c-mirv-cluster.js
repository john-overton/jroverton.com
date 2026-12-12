  // ---------- MIRV and the cluster bomb (a sensor-fuzed weapon) ----------
  // MIRV: the bus climbs to the top of its arc and lets its warheads go there; they drop in a 10 degree fan straight down.
  // CLUSTER: the shell lands, a canister pops up spinning, throws out a ring of skeets, and each skeet fires one copper slug
  // at a tank within reach of where the shell came down (or straight down when there is none).
  let sfw = [];                                                           // the cluster bomb's canister, skeets and slugs this turn: { k: 'can' | 'skeet' | 'slug', ... }
  const SFW_POP = { id: 'sfwpop', r: 3, dmg: 6 }, SFW_CAN = { id: 'sfwcan', r: 14 }, SFW_SKEET = { id: 'bomblet' }, SFW_P = { w: null, vx: 0, vy: 0 };   // SFW_P: one scratch shell for drawProjectile, no allocation per frame
  const SFW_REACH = 120, SFW_RISE = 100, SFW_SLUG = 720;                  // 4 tank lengths either side; half the disco ball's climb; slug speed
  function mirvSplit(s) {                                                 // called by updateShots at the top of the bus's arc
    const n = s.w.mirv;
    for (let k = 0; k < n; k++) {
      const a = (k / (n - 1) - 0.5) * 20 * Math.PI / 180, v = 210 + ((k * 3) % n) * 10;   // evenly over 5 degrees either side of straight down, driven down hard so the wind only nudges them; a little apart in speed so they do not all land on one tick
      shots.push({ x: s.x, y: s.y + 2, vx: DM.sin(a) * v, vy: DM.cos(a) * v, w: s.w, own: s.own, t: 1, kid: true, wet: false });   // none of the bus's sideways speed: they fall under the split
    }
    for (let k = 0; k < 16; k++) ember(s.x, s.y, (vrnd() - 0.5) * 110, (vrnd() - 0.5) * 80 - 10, 0.25 + vrnd() * 0.25, 0.3);
    for (let k = 0; k < 8; k++) sparks.push({ x: s.x, y: s.y, vx: (vrnd() - 0.5) * 140, vy: -vrnd() * 60, life: 0.3 + vrnd() * 0.2, col: k & 1 ? '#ffffff' : '#d8dce8', g: 0.4 });   // the shroud and the bus kicked apart
    smoke(s.x, s.y, 3, 0.7, s.vx * 0.2, -4); smoke(s.x - 3, s.y, 2, 0.5, s.vx * 0.15 - 8, -2); smoke(s.x + 3, s.y, 2, 0.5, s.vx * 0.15 + 8, -2);
    booms.push({ x: s.x, y: s.y, r: 5, t: 0, kind: 'fire', dur: 0.3 }); light(s.x, s.y, 40, 0.2);
    if (state === 'flight' && hits.length < 80) hits.push(Math.round(s.x), Math.round(s.y));   // keep the split in view while the warheads come down
    snd('pop'); shake = Math.max(shake, 1.5);                           // SOUND: MIRV separation pop (a sharp pyro bang with a metallic clank)
  }
  function sfwLand(x, y, w, s) {                                          // called by burst instead of a blast: the shell only pops, and the canister goes up
    blast(x, y, SFW_POP);                                                 // a light pop and a small hole
    let y0 = y - 4; for (let k = 0; k < 24 && y0 > 6 && solid(cell(x, y0)); k++) y0--;   // up out of whatever it sank into (jello)
    const k = w.dmg / (Object.getPrototypeOf(w).dmg || w.dmg);           // WEAPON SCALE: scaleW hands over a child of the weapon with its damage scaled
    sfw.push({ k: 'can', x: x, y: y0, y0: y0, t: 0, top: SFW_RISE, x0: x, n: w.skeet, dmg: (w.slug || 12) * k, spin: 0, own: cred(s) });
    for (let q = 0; q < 6; q++) smoke(x + (vrnd() - 0.5) * 6, y0, 2 + vrnd() * 2, 0.6 + vrnd() * 0.4, (vrnd() - 0.5) * 14, -14 - vrnd() * 8);
    light(x, y0, 24, 0.15); snd('pop');                              // SOUND: canister pop (a dull kick-charge thump as the canister is thrown up)
  }
  function sfwTargets(x0) {                                               // living tanks within reach of the impact, nearest first
    const T = [];
    for (let i = 0; i < tanks.length; i++) { const t = tanks[i]; if (t.alive && Math.abs(t.x - x0) <= SFW_REACH) T.push(t); }
    T.sort(function (a, b) { return Math.abs(a.x - x0) - Math.abs(b.x - x0); });
    return T;
  }
  function sfwPock(x, y) {                                                // a slug in the dirt: a tiny pock and a scorch round it
    for (let dy = -3; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++) {
      const px = x + dx, py = y + dy, d2 = dx * dx + dy * dy; if (d2 > 9 || px < 0 || px >= W || py < 0 || py >= H - FLOOR) continue;
      const i = py * W + px, m = G[i] & 7; if (m !== DIRT && m !== LOOSE && m !== MUD) continue;
      if (d2 <= 4) G[i] = 0; else if (m !== MUD && rnd() < 0.7) G[i] = m | SCORCH << 3;
    }
    for (let q = 0; q < 5; q++) sparks.push({ x: x, y: y - 1, vx: (vrnd() - 0.5) * 60, vy: -20 - vrnd() * 50, life: 0.3 + vrnd() * 0.2, col: q & 1 ? '#c9a070' : '#e08a4a', g: 1 });
  }
  function sfwHit(x, y) {                                                 // a slug strikes: a small burst of copper sparks
    for (let q = 0; q < 8; q++) sparks.push({ x: x, y: y, vx: (vrnd() - 0.5) * 110, vy: -15 - vrnd() * 70, life: 0.25 + vrnd() * 0.25, col: q % 3 ? '#ff9a3c' : '#ffe2b0', g: 0.8 });
    light(x, y, 16, 0.12); if (state === 'flight' && hits.length < 80) hits.push(Math.round(x), Math.round(y));
  }
  function updateSfw() {
    for (let i = sfw.length - 1; i >= 0; i--) {
      const o = sfw[i]; o.t += DT;
      if (o.k === 'can') {                                                // up it goes, spinning faster and faster
        o.spin += DT * (6 + o.t * 40);
        if (o.t < 0.7) {
          const e = 1 - DM.pow(1 - o.t / 0.7, 2.2), ny = o.y0 - o.top * e;
          if (ny < 6 || solid(cell(Math.round(o.x), Math.round(ny) - 4))) o.top = o.y0 - o.y; else o.y = ny;   // stops under an overhang
          if (tickN % 2 === 0) sparks.push({ x: o.x + (vrnd() - 0.5) * 2, y: o.y + 4, vx: (vrnd() - 0.5) * 10, vy: 20 + vrnd() * 20, life: 0.3, col: '#d8d2e8', g: 0 });
          continue;
        }
        if (o.t < 0.9) { if (tickN % 4 === 0) snd('whirr'); continue; }   // SOUND: spin whirr (a rising rotor whine as the canister spins up at the top)
        sfw.splice(i, 1);                                                 // spin-deploy: the skeets fly off in a ring
        const T = sfwTargets(o.x0);
        for (let k = 0; k < o.n; k++) {
          const a = (k + 0.5) / o.n * 6.283, v = 62 + rnd() * 24;
          sfw.push({ k: 'skeet', x: o.x, y: o.y, vx: DM.cos(a) * v, vy: DM.sin(a) * v * 0.4 - 28, t: 0, fire: 0.38 + k * 0.07, tgt: T.length ? T[k % T.length] : null, x0: o.x0, dmg: o.dmg, spin: a, own: o.own });   // round-robin from the nearest tank out
        }
        for (let k = 0; k < 10; k++) sparks.push({ x: o.x, y: o.y, vx: (vrnd() - 0.5) * 120, vy: (vrnd() - 0.5) * 60, life: 0.3, col: '#d8dce8', g: 0.3 });
        smoke(o.x, o.y, 3, 0.6, 0, -4); light(o.x, o.y, 22, 0.12);
        if (state === 'flight' && hits.length < 80) hits.push(Math.round(o.x), Math.round(o.y));
        snd('whirr');                                                     // SOUND: spin whirr (the skeets whirring off the canister in a ring)
        continue;
      }
      if (o.k === 'skeet') {                                              // each skeet spins out, looks down, and fires once
        o.vy += GRAV * 0.3 * DT; o.vx *= 0.985; o.spin += DT * 30;
        const nx = o.x + o.vx * DT, ny = o.y + o.vy * DT;
        if (solid(cell(Math.round(nx), Math.round(ny)))) { o.vx = 0; o.vy = 0; } else { o.x = nx; o.y = ny; }
        if (o.t < o.fire) continue;
        sfw.splice(i, 1);
        let t = o.tgt; if (t && !t.alive) { const T = sfwTargets(o.x0); t = T.length ? T[0] : null; }   // its tank is already gone: the next nearest, if any
        const tx = t ? t.x : o.x, ty = t ? t.y - 6 : o.y + 200, dx = tx - o.x, dy = ty - o.y, d = Math.sqrt(dx * dx + dy * dy) || 1;
        sfw.push({ k: 'slug', x: o.x, y: o.y, vx: dx / d * SFW_SLUG, vy: dy / d * SFW_SLUG, t: 0, dmg: o.dmg, own: o.own });
        for (let q = 0; q < 4; q++) sparks.push({ x: o.x, y: o.y, vx: -dx / d * 40 + (vrnd() - 0.5) * 40, vy: -dy / d * 40 + (vrnd() - 0.5) * 40, life: 0.2, col: '#ffe2b0', g: 0 });
        smoke(o.x, o.y, 1.5, 0.4, -dx / d * 10, -dy / d * 10 - 4); light(o.x, o.y, 14, 0.08);
        snd('slug');                                                      // SOUND: slug crack (an explosively formed penetrator: a sharp supersonic crack)
        continue;
      }
      // a slug: dead straight, a pixel at a time so it cannot skip a tank
      const n = Math.max(1, Math.ceil(Math.max(Math.abs(o.vx), Math.abs(o.vy)) * DT)), dx = o.vx * DT / n, dy = o.vy * DT / n;
      let end = o.t > 0.8;
      for (let q = 0; q < n && !end; q++) {
        o.x += dx; o.y += dy; const ix = Math.floor(o.x), iy = Math.floor(o.y);
        if (ix < 0 || ix >= W || iy >= H) { end = true; break; }
        if (iy < 0) continue;
        const tt = hitsTank(o.x, o.y, null);                              // anyone's tank, the firer's too
        if (tt) { if (vol) blame = o.own || null; damage(tt, o.dmg, o.y); sfwHit(o.x, o.y); end = true; break; }   // damage(): shields, score and kill credit as for any hit
        if (solid(G[iy * W + ix])) { sfwPock(ix, iy); sfwHit(o.x, o.y); end = true; }
      }
      if (!end && (tickN & 1)) sparks.push({ x: o.x, y: o.y, vx: 0, vy: 0, life: 0.1, col: '#e08a4a', g: 0 });   // a short copper wake
      if (end) sfw.splice(i, 1);
    }
  }
  function drawSfw() {
    for (let i = 0; i < sfw.length; i++) {
      const o = sfw[i], x = Math.round(o.x) - camXi, y = Math.round(o.y) - camYi;
      if (o.k === 'slug') {                                               // a bright copper streak
        const ux = o.vx / SFW_SLUG, uy = o.vy / SFW_SLUG;
        line(x - ux * 22, y - uy * 22, x - ux * 9, y - uy * 9, '#c8682c'); line(x - ux * 9, y - uy * 9, x, y, '#ff9a4a', 2); line(x - ux * 4, y - uy * 4, x, y, '#ffd8a8', 2);
        cx.fillStyle = '#ffffff'; cx.fillRect(x, y, 1, 1); continue;
      }
      SFW_P.w = o.k === 'can' ? SFW_CAN : SFW_SKEET; SFW_P.vx = Math.cos(o.spin); SFW_P.vy = Math.sin(o.spin);   // turned round and round: the spin
      drawProjectile(cx, SFW_P, x, y);
    }
  }
