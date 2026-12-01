  // ---------- aircraft and air weapons: the strike sprites, swooping runs, the AC-130, the Tomahawk and the laser guided bomb ----------
  // Every aircraft lives in planes[] (cleared with it at a round's start and on a net snapshot) and every round or bomb in shots[],
  // so the turn waits for them, the camera follows them, and burst()/damage() credit the firing tank (blame) as for any shell.
  // Sprites (art/air/parts) all face right; leftward flight draws them mirrored. Until an image has loaded the old drawn ones stand in.
  const AIR_ART = {}, AIR_NAMES = ['jet-0', 'jet-1', 'jet-2', 'jet-3', 'jet-4', 'bomber-0', 'bomber-1', 'gunship-0', 'gunship-1', 'gunship-2', 'heli-0', 'heli-1', 'heli-2', 'heli-3', 'drone-0', 'drone-1', 'drone-2', 'tomahawk-0', 'tomahawk-1', 'tomahawk-2', 'lgb-0'];
  function airImg(n) {                                                    // fetched once, the first time anything asks
    if (!AIR_ART.ok) { AIR_ART.ok = true; AIR_NAMES.forEach(function (k) { const im = new Image(); im.src = 'art/air/parts/' + k + '.png'; AIR_ART[k] = im; }); }
    const im = AIR_ART[n]; if (!im) return null; if (im.complete && im.naturalWidth) return im;
    if (im.complete && (im.tries || 0) < 6 && !(time - (im.at || -9) < 2.5)) { im.tries = (im.tries || 0) + 1; im.at = time; im.src = 'art/air/parts/' + n + '.png?r=' + im.tries; }   // it failed to load (a dropped connection, say): ask again every few seconds, or the old drawn fighter stands in for everything all session
    return null;
  }
  airImg('jet-0');                                                        // fetch them now, while the menu is up, not on the first strike
  // the gunship's three guns: tiny 25 mm pocks, 40 mm blasts, 105 mm shells as big as a heavy shell's
  const AC25 = { id: 'ac25', r: 2, dmg: 4 }, AC40 = { id: 'ac40', r: 7, dmg: 14 }, AC105 = { id: 'ac105', r: 21, dmg: 62, rock: true };
  const AC_PLAN = (function () {                                          // [seconds into the orbit, gun]: 25 mm in five bursts of six, 40 mm a steady eight, three 105s
    const p = []; for (let b = 0; b < 5; b++) for (let n = 0; n < 6; n++) p.push([0.4 + b * 1.1 + n * 0.07, 0]);
    for (let n = 0; n < 8; n++) p.push([0.9 + n * 0.62, 1]); [1.6, 3.3, 5.0].forEach(function (t) { p.push([t, 2]); });
    return p.sort(function (a, b) { return a[0] - b[0]; });
  })();
  const LGB_MARK = { id: 'lgbmark', tracer: true, air2: 'mark' };        // the laser marker flies (and leaves a trace) like a tracer, but lands in airBurst, not as a beacon
  function airAlt() { let top = H; for (let x = 0; x < W; x += 4) top = Math.min(top, groundAt(x)); return Math.max(12, top - 55); }   // the run height: clear of the highest ground
  // a strike jet: dives in from high at the edge, levels off for the bomb run, pulls up and banks away climbing.
  // tx: where each bomb is to land. Each is let go early by how far it carries in its fall from the height it is let go at.
  function jetRun(own, dir, w, tx, alt) {
    const drops = [];
    for (let i = 0; i < tx.length; i++) { const h = Math.max(10, groundAt(tx[i]) - (alt + 4)), tf = (Math.sqrt(144 + 2 * GRAV * h) - 12) / GRAV; drops.push(tx[i] - dir * 60 * tf); }   // a bomb leaves at vy 12, vx 60, no wind
    drops.sort(function (a, b) { return (a - b) * dir; });
    const x0 = dir > 0 ? -50 : W + 50, P = { kind: 'jet', x: x0, y: 0, py: 0, dir: dir, face: dir, drops: drops, own: own, w: w, spd: 190, alt: alt, a0: drops[0] * dir - 40, a1: drops[drops.length - 1] * dir + 24, fr: 2 };   // a0..a1: the level stretch, along the run
    P.y = P.py = jetY(P, x0); planes.push(P);
  }
  function swoop(u, tn, u0, M) { if (u <= 0) return 0; const D = u < u0 ? tn * u * u / (2 * u0) : tn * (u - u0 / 2); return M * (1 - Math.exp(-D / M)); }   // height gained u px from the level stretch: eases in, slope tn, levels out near M
  function jetY(P, x) { const a = x * P.dir; return P.alt - swoop(P.a0 - a, 0.47, 70, 130) - swoop(a - P.a1, 0.36, 50, 150); }   // a 25 degree dive in, a 20 degree climb out
  function jetStep(P) {
    P.x += P.dir * P.spd * DT; P.py = P.y; P.y = jetY(P, P.x);
    while (P.drops.length && (P.x - P.drops[0]) * P.dir >= 0) { const dx = P.drops.shift(); shots.push({ x: dx, y: jetY(P, dx) + 4, vx: P.dir * 60, vy: 12, w: P.w, own: P.own, t: 1, kid: true, wet: false, calm: true }); snd('whistle'); }   // SOUND: falling bomb whistle
    const climb = (P.py - P.y) / (P.spd * DT), out = P.x * P.dir - P.a1;
    P.fr = out > 130 ? 4 : climb < -0.3 ? 0 : climb < -0.08 ? 1 : climb < 0.12 ? 2 : 3;
    if (tickN % 3 === 0) sparks.push({ x: P.x - P.dir * 24, y: P.y + (P.fr === 0 ? -6 : P.fr === 3 ? 5 : 0), vx: -P.dir * 20, vy: 0, life: 0.5, col: '#d8d2e8', g: 0 });
    if (!P.drops.length && out > 10 && (P.fn || 0) < 7 && tickN % 7 === 0) {   // bombs gone: flares popped off either side as it pulls away, for show
      P.fn = (P.fn || 0) + 1; const R = Math.random;
      for (let q = -1; q <= 1; q += 2) { for (let k = 0; k < 3; k++) ember(P.x - P.dir * 10 + k, P.y + 4 + (k & 1), -P.dir * (30 + R() * 30) + q * 8, 26 + q * 22 + R() * 14, 2.2 + R() * 0.8, 0.2); puff(P.x - P.dir * 10, P.y + 6, 1.5 + R(), 0.7 + R() * 0.5, -P.dir * 20, 10 + q * 8, 0, '#f4f0e4'); }   // three sparks close together read as one bright flare, with a wisp of white smoke
      light(P.x - P.dir * 10, P.y + 6, 26, 0.12); if (P.fn % 2) snd('pop');
    }
    return P.x < -70 || P.x > W + 70;
  }
  // the helicopter: noses down on the way in, slows to a crawl over the gun run, and banks away climbing
  function heliRun(own, dir, cx0, alt) { planes.push({ kind: 'heli', x: dir > 0 ? -50 : W + 50, y: alt - 36, dir: dir, face: dir, drops: [], own: own, cx: cx0, hy: alt + 24, spd: 150, acc: 0, fl: 0, fr: 0 }); snd('buzz'); }
  function heliStep(P) {
    const s = (P.x + P.dir * 34 - P.cx) * P.dir;                         // where its gun looks, along the run, from the smoke
    P.spd += ((s < -200 ? 150 : s < 140 ? 75 : 170) - P.spd) * Math.min(1, DT * 2.5);
    const d = P.spd * DT; P.x += P.dir * d; P.fl -= DT;
    P.y = P.hy - clamp((-160 - s) * 0.3, 0, 60) - clamp((s - 150) * 0.3, 0, 80);
    const ax = P.x + P.dir * 34, off = Math.abs(ax - P.cx);
    if (off > 40 && off < 140 && ax > 1 && ax < W - 1) {                 // rakes the ground ahead, and holds fire over the smoke: a round every 7.5 px it moves, as many as it always fired
      P.acc += d;
      while (P.acc >= 7.5) {
        P.acc -= 7.5; const mx = P.x + P.dir * 25, my = P.y + 4, a = Math.atan2(groundAt(ax) - my, ax - mx) + (rnd() - 0.5) * 0.09;
        bullets.push({ x: mx, y: my, vx: Math.cos(a) * 430, vy: Math.sin(a) * 430, own: null, by: P.own, life: 1.2 }); snd('gun'); P.fl = 0.07;
      }
    }
    P.fr = s < -160 ? 0 : s > 150 ? 3 : P.fl > 0 ? 2 : 1;
    if (tickN % 8 === 0) snd('buzz');
    return P.x < -70 || P.x > W + 70;
  }
  // the AC-130: arrives high, flies a pylon turn over the smoke (in side view an oval, back and forth) with its guns on the zone, then leaves
  function gunRun(k) { const gy = Math.max(-150, airAlt() - 45); planes.push({ kind: 'gun', x: k.dir > 0 ? -60 : W + 60, y: gy, gy: gy, dir: k.dir, face: k.dir, drops: [], own: k.own, cx: k.x, ph: 0, spd: 250, phi: 0, ot: 0, si: 0, fl: 0, fr: 0 }); snd('acin'); }   // four turboprops coming in loud, no jet
  const AC_RX = 80, AC_RY = 14, AC_W = 1.5;                               // the orbit: half its width, its depth (the far side is higher), and how fast it goes round
  function gunStep(P) {
    if (tickN % 10 === 0) snd('acdrone');                                    // SOUND: gunship turboprop drone loop
    if (P.ph === 0) {
      const left = (P.cx - P.x) * P.dir; P.spd += ((left < 240 ? AC_RX * AC_W : 250) - P.spd) * Math.min(1, DT * 2); P.x += P.dir * P.spd * DT; P.fr = 0;
      if (left <= 0) { P.ph = 1; P.phi = 0; P.ot = 0; }
      return false;
    }
    if (P.ph === 1) {
      const s0 = Math.sin(P.phi); P.phi += AC_W * DT; P.ot += DT; P.fl -= DT;
      P.x = P.cx + P.dir * AC_RX * Math.sin(P.phi); P.y = P.gy - AC_RY * (1 - Math.cos(P.phi)); P.face = Math.cos(P.phi) >= 0 ? P.dir : -P.dir;
      while (P.si < AC_PLAN.length && AC_PLAN[P.si][0] <= P.ot) acFire(P, AC_PLAN[P.si++][1]);
      P.fr = P.fl > 0 ? 2 : 1;
      if (P.si >= AC_PLAN.length && P.ot > AC_PLAN[AC_PLAN.length - 1][0] + 0.4 && (s0 > 0) !== (Math.sin(P.phi) > 0)) { P.ph = 2; P.dir = P.face; P.spd = AC_RX * AC_W; }   // levels out the next time it is over the smoke, and goes on the way it faces
      return false;
    }
    P.spd = Math.min(270, P.spd + 110 * DT); P.x += P.dir * P.spd * DT; P.y -= 14 * DT; P.fr = 0; P.face = P.dir;
    return P.x < -80 || P.x > W + 80;
  }
  function acFire(P, g) {                                                 // one round from the guns under the wing, at a random spot in the 150 px zone
    const w = g === 0 ? AC25 : g === 1 ? AC40 : AC105, v = g === 0 ? 560 : g === 1 ? 330 : 230;
    const mx = P.x + P.face * 9, my = P.y + 13, tx = clamp(P.cx + (rnd() - 0.5) * 150, 1, W - 2), ty = groundAt(tx) - 1, dx = tx - mx, dy = ty - my, d = Math.sqrt(dx * dx + dy * dy) || 1;
    shots.push({ x: mx, y: my, vx: dx / d * v, vy: dy / d * v, w: w, own: P.own, t: 1, kid: true, wet: false, jet: true, calm: true, ac: g + 1 });
    P.fl = g === 0 ? 0.05 : 0.12; light(mx, my + 2, g === 2 ? 40 : g ? 24 : 14, 0.08);
    if (g === 0) snd('ac25');                                              // SOUND: 25 mm rotary cannon burst ("brrrt")
    else if (g === 1) snd('ac40');                                        // SOUND: 40 mm Bofors thump
    else { snd('ac105'); shake = Math.max(shake, 1.5); }             // SOUND: 105 mm howitzer shot from the air
  }
  // the bomber that answers a laser marker: high and level; bay open on the run in, one bomb that steers itself onto the spot
  let LGB_W = null;
  function lgbStep(k) {
    if (!k.go) {
      if (k.t < 0.6) return false;
      k.go = true; const by = Math.max(-170, airAlt() - 85), h = Math.max(20, k.y - by), tf = Math.sqrt(2 * h / GRAV);
      planes.push({ kind: 'bomb', x: k.dir > 0 ? -60 : W + 60, y: by, dir: k.dir, face: k.dir, drops: [], own: k.own, spd: 220, rx: k.x - k.dir * 20 * tf, k: k, fr: 0, cl: 0 }); snd('flyby');
    }
    return k.done && shots.indexOf(k.bomb) < 0;                           // the spot stays lit until the bomb has gone off
  }
  function bomberStep(P) {
    P.x += P.dir * P.spd * DT; const k = P.k;
    if (!k.done && (P.x - P.rx) * P.dir >= -110) P.fr = 1;
    if (!k.done && (P.x - P.rx) * P.dir >= 0) {
      if (!LGB_W) LGB_W = WEAPONS.filter(function (w) { return w.id === 'lgb'; })[0];
      k.bomb = { x: P.x, y: P.y + 6, vx: P.dir * 40, vy: 0, w: LGB_W, own: P.own, t: 1, kid: true, wet: false, calm: true, lgb: k };
      shots.push(k.bomb); k.done = true; P.cl = 0.6; snd('whistle');         // SOUND: falling bomb whistle
    }
    if (k.done) { P.cl -= DT; if (P.cl <= 0) P.fr = 0; }
    if (tickN % 3 === 0) sparks.push({ x: P.x - P.dir * 30, y: P.y - 2, vx: -P.dir * 15, vy: 0, life: 0.7, col: '#d8d2e8', g: 0 });
    return (P.x < -80 || P.x > W + 80);
  }
  function airStep(P) { return P.kind === 'gun' ? gunStep(P) : P.kind === 'bomb' ? bomberStep(P) : P.kind === 'heli' ? heliStep(P) : jetStep(P); }   // true when it has gone
  // fire(): the Tomahawk leaves the barrel; the laser guided bomb's marker goes up like a tracer
  function airFire(t, w, m, v) {
    if (w.lgb) {
      if (t.beacon) t.beacon.spent = true; t.trace = [];                  // a shot like any other spends the beacon; it does not set one
      shots.push({ x: m.x, y: m.y, vx: m.c * v, vy: -m.s * v, w: LGB_MARK, own: t, t: 0, wet: false });
      light(m.x, m.y, 20, 0.12); snd('ping'); return;
    }
    let g;                                                                // the target: the tracer's beacon, or where a plain shell would have come down
    if (t.beacon) { g = { x: t.beacon.x, y: t.beacon.y }; t.beacon.spent = true; }
    else { const s = simShot(t, t.a, t.p); g = s ? { x: s.x, y: s.y } : { x: m.c < 0 ? -500 : W + 500, y: m.y, off: true }; }
    shots.push({ x: m.x, y: m.y, vx: m.c * 110, vy: -m.s * 110, w: w, own: t, t: 0, wet: false, jet: true, toma: tomaPlan(m, g) });
    for (let i = 0; i < 10; i++) smoke(m.x - m.c * i * 2, m.y + m.s * i * 2, 2 + rnd() * 3, 0.8 + rnd() * 0.8, -m.c * 20 + (rnd() - 0.5) * 16, m.s * 20 - 6, i * 0.02);
    light(m.x, m.y, 30, 0.2); snd('fire'); snd('cruise');                    // SOUND: cruise missile boost, then a jet whine while it flies
  }
  // the flight plan: cruise height clear of the ground between, and the dive angle (30 degrees, steeper if a ridge by the target needs it)
  function tomaPlan(m, g) {
    const x0 = clamp(Math.round(Math.min(m.x, g.x)), 0, W - 1), x1 = clamp(Math.round(Math.max(m.x, g.x)), 0, W - 1); let top = H, tn = 0.577;
    for (let x = x0; x <= x1; x += 3) { const gy = groundAt(x); top = Math.min(top, gy); if (!g.off && Math.abs(x - g.x) > 6) tn = Math.max(tn, (g.y - gy + 8) / Math.abs(x - g.x)); }
    return { gx: g.x, gy: g.y, cy: Math.max(-170, Math.min(top - 45, m.y - 35, g.y - 60)), ph: 0, h0: Math.atan2(-m.s, m.c), tn: g.off ? 1e9 : Math.min(tn, 2.7), fuse: g.off ? 12 : 25 };
  }
  // steers a Tomahawk one tick (after it has moved): boost along the barrel, level cruise, then the dive. Touches nothing but s.
  // Returns true when it should burst where it is (at the target, or out of time).
  function tomaSteer(s) {
    const T = s.toma; if (!s.jet) return false;                           // (a jet runs on through water, slowed by it)
    const dx = T.gx - s.x, dy = T.gy - s.y, d = Math.sqrt(dx * dx + dy * dy);
    if (d < 4 || s.t > T.fuse) return true;
    if (T.ph < 2 && s.t > 0.45 && dy > 0 && dy >= T.tn * Math.abs(dx)) T.ph = 2;
    if (T.ph === 0 && s.y <= T.cy) T.ph = 1;
    let want = T.h0, rate = 2.6;
    if (T.ph === 1) want = Math.atan2(clamp((T.cy - s.y) * 0.04, -0.6, 0.6), dx < 0 ? -1 : 1);   // level, holding the cruise height
    else if (T.ph === 2) { want = Math.atan2(dy, dx); rate = Math.max(2.6, 260 / (d + 1)); }   // straight at it, turning harder the closer it gets
    let h = Math.atan2(s.vy, s.vx), df = want - h; df -= Math.round(df / 6.283185) * 6.283185;
    h += clamp(df, -rate * DT, rate * DT); const sp = Math.min(240, 110 + s.t * 220);
    s.vx = Math.cos(h) * sp; s.vy = Math.sin(h) * sp;
    return false;
  }
  // per tick in flight, after the shots have moved: the Tomahawk and the bomb steer, the gunship's rounds give up their motor in water
  function airGuide() {
    for (let i = shots.length - 1; i >= 0; i--) {
      const s = shots[i];
      if (s.toma) {
        if (tomaSteer(s)) { shots.splice(i, 1); s.dir = s.vx < 0 ? -1 : 1; burst(s.x, s.y, s.w, s); continue; }
        if (s.jet && tickN % 2 === 0) { const sp = Math.sqrt(s.vx * s.vx + s.vy * s.vy) || 1; ember(s.x - s.vx / sp * 12, s.y - s.vy / sp * 12, -s.vx * 0.2 + (rnd() - 0.5) * 20, -s.vy * 0.2 + (rnd() - 0.5) * 20, 0.15 + rnd() * 0.2, 0.1); if (s.t < 0.8 || tickN % 6 === 0) smoke(s.x - s.vx / sp * 14, s.y - s.vy / sp * 14, 1.5 + rnd(), 0.6 + rnd() * 0.5, 0, -4); }
      } else if (s.lgb) {
        if (s.wet) continue;                                              // steers on the fins: straight down onto the spot, whatever the wind
        const k = s.lgb, h = Math.max(1, k.y - s.y), tl = (Math.sqrt(s.vy * s.vy + 2 * GRAV * h) - s.vy) / GRAV, want = (k.x - s.x) / Math.max(0.12, tl);
        s.vx += clamp(want - s.vx, -300 * DT, 300 * DT);
      } else if (s.ac && s.wet) s.jet = false;
    }
  }
  // the AI's check that a dumb Tomahawk at angle a, power p reaches the shell's impact point (no ridge or wall in the way). Side-effect free.
  function tomaReach(t, a, p) {
    const s0 = simShot(t, a, p); if (!s0) return false;
    const sa = t.a; t.a = a; const m = muzzle(t); t.a = sa;
    const s = { x: m.x, y: m.y, vx: m.c * 110, vy: -m.s * 110, own: t, t: 0, jet: true, toma: tomaPlan(m, { x: s0.x, y: s0.y }) };
    for (let k = 0; k < 2400; k++) { const r = stepShot(s, false); if (r === 2) return false; if (r === 1 || tomaSteer(s)) return Math.abs(s.x - s0.x) + Math.abs(s.y - s0.y) < 12; }
    return false;
  }
  function airPlan(t, pl) { if (pl && WEAPONS[pl.w] && WEAPONS[pl.w].toma && !tomaReach(t, pl.a, pl.p)) pl.w = 0; return pl; }   // otherwise a plain shell on the same aim
  // burst(): what the air weapons' own rounds do where they land
  function airBurst(x, y, w, s) {
    if (w.air2 === 'mark') {                                              // the laser spot: a bomber is on its way
      strikes.push({ kind: 'lgb', x: x, y: y, dir: s && s.dir ? s.dir : 1, t: 0, own: s ? s.own : null });
      for (let k = 0; k < 8; k++) sparks.push({ x: x, y: y, vx: (rnd() - 0.5) * 40, vy: -10 - rnd() * 30, life: 0.4, col: k & 1 ? '#ff3a3a' : '#ffd6d6', g: 0.6 });
      light(x, y, 24, 0.4); snd('lock');
    }
  }
  // ---------- drawing (called where the planes are drawn, after the shots) ----------
  function airBlit(im, x, y, ax, ay, face, ang) {                         // pixel (ax, ay) of the sprite at world x, y; mirrored about it for face < 0; turned so its nose points along ang
    const px = Math.round(x) - camXi, py = Math.round(y) - camYi;
    if (!ang && face > 0) { cx.drawImage(im, px - ax, py - ay); return; }
    cx.save(); cx.translate(px, py); if (face < 0) cx.scale(-1, 1); if (ang) cx.rotate(face < 0 ? Math.PI - ang : ang); cx.drawImage(im, -ax, -ay); cx.restore();
  }
  function airOwns(s) { return s.ac ? s.ac < 3 : !!airImg(s.toma ? 'tomahawk-1' : s.lgb ? 'lgb-0' : s.w.drone ? 'drone-0' : ''); }   // shots drawn here and not in the shots loop
  const AIR_SPR = { jet: ['jet-', 32, 18], heli: ['heli-', 32, 18], gun: ['gunship-', 48, 20], bomb: ['bomber-', 36, 13] };   // frame name, and the pixel that sits on the aircraft's position
  function drawAir() {
    for (let i = 0; i < strikes.length; i++) {                            // the laser spot, blinking, with a glint
      const k = strikes[i]; if (k.kind !== 'lgb') continue;
      const x = Math.round(k.x) - camXi, y = Math.round(k.y) - camYi, on = ((time * 6) | 0) & 1;
      cx.fillStyle = '#ff3a3a'; cx.fillRect(x - 1, y - 1, 3, 3); cx.fillStyle = on ? '#ffffff' : '#ffd6d6'; cx.fillRect(x, y, 1, 1);
      if (on) { cx.fillStyle = '#ff7a6a'; cx.fillRect(x - 4, y, 2, 1); cx.fillRect(x + 3, y, 2, 1); cx.fillRect(x, y - 4, 1, 2); }
    }
    for (let i = 0; i < planes.length; i++) {
      const P = planes[i], S = AIR_SPR[P.kind] || AIR_SPR.jet, im = airImg(S[0] + P.fr) || airImg(S[0] + '0') || airImg(S[0] + '1');   // a frame that is missing borrows another of the same aircraft before falling back
      if (!im) {                                                          // not loaded yet: the old drawn aircraft
        const px = Math.round(P.x) - 12 - camXi, py = Math.round(P.y) - 4 - camYi; cx.drawImage(P.kind === 'heli' ? heliSprite(P.face) : planeSprite(P.face), px, py);
        if (P.kind === 'heli') { const rw = (tickN >> 1) & 1 ? 22 : 8; cx.fillStyle = '#141226'; cx.fillRect(px + (P.face > 0 ? 13 : 11) - (rw >> 1), py, rw, 1); cx.fillRect(px + (P.face > 0 ? 0 : 23), py + 1 + ((tickN >> 1) & 1), 1, 2); }
        continue;
      }
      airBlit(im, P.x, P.y, S[1], S[2], P.face, 0);
      if (P.kind === 'heli') {                                            // the main rotor on the hub (sprite pixel 37, 7), a long blade and a short one by turns; the tail rotor
        const hx = Math.round(P.x + P.face * 5) - camXi, hy = Math.round(P.y) - 11 - camYi, rw = (tickN >> 1) & 1 ? 44 : 14, tx = Math.round(P.x - P.face * 27) - camXi;
        cx.fillStyle = 'rgba(216,210,232,.5)'; cx.fillRect(hx - 22, hy, 45, 1); cx.fillStyle = '#141226'; cx.fillRect(hx - (rw >> 1), hy, rw, 1); cx.fillRect(tx, hy + 4 + ((tickN >> 1) & 1) * 2, 1, 4);
      }
    }
    for (let i = 0; i < shots.length; i++) {                              // the air weapons over their small in-flight shapes
      const s = shots[i], sp = s.vx * s.vx + s.vy * s.vy; let im = null, ax = 0, ay = 0, ang = Math.atan2(s.vy, s.vx), face = s.vx < 0 ? -1 : 1;
      if (s.ac) { const k = s.ac === 1 ? 0.022 : 0.014, x = Math.round(s.x) - camXi, y = Math.round(s.y) - camYi; line(x - Math.round(s.vx * k), y - Math.round(s.vy * k), x, y, s.ac === 1 ? '#ffe27a' : '#ff9a3c', s.ac > 1); continue; }   // tracer streaks
      if (s.toma) { im = airImg(s.t < 0.7 ? 'tomahawk-0' : 'tomahawk-' + (1 + ((tickN >> 2) & 1))); ax = 26; ay = 7; face = Math.cos(ang) < 0 ? -1 : 1; }
      else if (s.lgb) { im = airImg('lgb-0'); ax = 12; ay = 5; face = Math.cos(ang) < 0 ? -1 : 1; }
      else if (s.w.drone && sp > 1) {                                     // climbing out it banks round; coming down it guns, nose to the path
        const f = s.vy < 0 ? 2 : !s.wet && s.t > 0.3 && tickN % 5 < 2 ? 1 : 0; im = airImg('drone-' + f); ax = 24; ay = 12;
        const e = clamp(Math.atan2(s.vy, Math.abs(s.vx)), -0.6, 0.6) - (f === 0 ? 0.17 : 0); ang = face > 0 ? e : Math.PI - e;
      }
      if (im && sp > 0) airBlit(im, s.x, s.y, ax, ay, face, ang);
    }
  }
