  // ---------- shields by type, and point defence ----------
  // t.sh = { kind, hp, max, col, flash } as before; each kind takes damage its own way (shSoak, called by damage()):
  //   force    (FORCEFIELD)      soaks blast; a shell that strikes the tank, or a beam, goes straight through. It bends incoming rounds away (shSteer).
  //   reactive (REACTIVE ARMOR)  soaks only what strikes the tank itself; blast from a near miss gets past it. Bricks on the hull.
  //   energy   (ENERGY SHIELD)   energy weapons are stopped at the dome and soaked at full strength; anything else at half (each point costs 2).
  //   spring, canopy             unchanged (springy: bounces shells in 09-shots; canopy: one hit from above).
  // How a hit came in (damage()'s `how`): 1 the shot itself struck this tank (or its dome), 2 an energy weapon, 4 a beam (no projectile).
  // A blast learns it from the burst that made it: burst()/blast() call shAt, hurt() asks shHowAt for each tank it reaches.
  // t.pd = { left, pre } : point defence (POINT DEFENSE item), armed until the tank's own next turn (pre: armed in the utility phase
  // before the round, until the turn after its first); shoots at shells coming in (pdStep).
  const SH_DOME = 24, SH_FR = 44, SH_FCAP = 0.2618, SH_FK = 4.5, SH_FCOST = 3;   // dome radius; forcefield reach, most it turns a round (15 degrees), turn rate rad/s, hp per round it turns
  const PD_R = 75, PD_MIN = 20, PD_P = 0.75;                            // point defence: reach, too close to stop, chance per try
  const SH_RND = Math.random;                                            // looks only (sparks, tracer scatter), so off the shared dice
  const SHC = { k: -1, x: 0, y: 0, hit: null, e: false };               // the burst being dealt out right now: where, which tank it struck, energy or not
  const RA_PLATES = [[-12, -6], [12, -6], [0, -6], [-6, -10], [6, -10], [-6, -6], [6, -6], [0, -10]];   // reactive bricks: x, y of each (5x3) off the tank's foot, in the order they come off last to first
  let pdFx = [], shHexC = null;                                          // point-defence tracers on screen; the energy dome's hex pattern

  // burst() and blast() say what is going off where; s: the shot (undefined from blast: keep what burst said if it is the same burst)
  function shAt(x, y, w, s) {
    if (s === undefined && SHC.k === tickN && SHC.x === x && SHC.y === y) { if (w && w.energy) SHC.e = true; return; }
    SHC.k = tickN; SHC.x = x; SHC.y = y; SHC.e = !!(w && w.energy);
    SHC.hit = s && typeof s === 'object' && s.x !== undefined ? (s.shHit && s.shHit.alive ? s.shHit : hitsTank(s.x, s.y, s)) : null;
  }
  function shHowAt(t, x, y) { return SHC.k === tickN && SHC.x === x && SHC.y === y ? (SHC.hit === t ? 1 : 0) | (SHC.e ? 2 : 0) : 0; }
  function shAng(t) { return SHC.k === tickN ? DM.atan2(SHC.y - (t.y - 8), SHC.x - t.x) : -Math.PI / 2; }   // where on the shield the blast came from

  // damage() hands over what reaches a shielded tank; returns what is left for the tank
  function shSoak(t, n, srcY, how) {
    const S = t.sh, k = S.kind; let a;
    if (k === 'canopy') { if (srcY === undefined || srcY >= t.y - 16) return n; a = n; S.hp = 0; }   // takes one hit from above whole, and is gone
    else if (k === 'force') { if (how & 5) return n; a = Math.min(n, S.hp); S.hp -= a; S.rt = time; S.ra = shAng(t); snd('forcefield'); }   // SOUND: forcefield soaking a blast (a soft wobbling whomp)
    else if (k === 'reactive') {                                         // plates blow off outward and take the hit with them
      if (!(how & 1)) return n;
      a = Math.min(n, S.hp); const before = Math.ceil(RA_PLATES.length * S.hp / S.max); S.hp -= a;
      const gone = before - Math.max(0, Math.ceil(RA_PLATES.length * S.hp / S.max)), ang = shAng(t);
      if (gone <= 0) { snd('clink'); S.flash = 0.3; hudDirty = true; return n - a; }   // a scratch: nothing came off (minigun rounds, say)
      for (let k2 = 0; k2 < gone * 4 && sparks.length < 900; k2++) { const sp = 50 + SH_RND() * 90, aa = ang + (SH_RND() - 0.5) * 1.6; sparks.push({ x: t.x + DM.cos(ang) * 10, y: t.y - 8 + DM.sin(ang) * 5, vx: DM.cos(aa) * sp, vy: DM.sin(aa) * sp - 40, life: 0.5 + SH_RND() * 0.4, col: k2 & 1 ? '#9a9670' : '#5c5a40', g: 1 }); }
      smoke(t.x + DM.cos(ang) * 10, t.y - 10, 3, 0.6, DM.cos(ang) * 10, -8); light(t.x, t.y - 10, 30, 0.12);
      snd('armor');                                                    // SOUND: reactive armour going off (a sharp metallic bang, smaller than a shell)
    } else if (k === 'energy') {
      if (how & 2) a = Math.min(n, S.hp); else a = Math.min(n, Math.ceil(S.hp / 2));
      S.hp -= how & 2 ? a : a * 2; S.ft = time; if (SHC.k === tickN && !(how & 4)) S.ha = shAng(t); else if (S.ha === undefined) S.ha = -Math.PI / 2;   // a beam or a bolt at the dome already said where
      snd('shieldzap');                                                     // SOUND: energy shield taking a hit (an electric crackle-zap on the dome)
    } else { a = Math.min(n, S.hp); S.hp -= a; snd('ping'); }           // springy, or an old kind from someone on an older copy
    S.flash = 0.3; hudDirty = true;
    if (S.hp <= 0) shBreak(t);
    return n - a;
  }
  function shBreak(t) {
    const S = t.sh; if (!S) return; t.sh = null; hudDirty = true; snd('steam');
    const col = S.kind === 'reactive' ? '#9a9670' : S.kind === 'energy' ? '#ffce5c' : '#bfe6ff';
    for (let k = 0; k < 14; k++) sparks.push({ x: t.x + (vrnd() - 0.5) * 40, y: t.y - 12 - vrnd() * 20, vx: (vrnd() - 0.5) * 80, vy: -20 - vrnd() * 60, life: 0.4 + vrnd() * 0.4, col: col, g: 0.8 });
  }
  function shRaise(t) { snd('arm'); if (t.sh && t.sh.kind === 'energy') snd('ioncharge'); }   // SOUND: energy shield coming up (a rising hum)

  // stepShot, once a tick before the shot moves: a forcefield pushes a round that comes near it off sideways, away from the tank, a
  // little at a time and never more than about 10 degrees in all. One aimed dead at the middle is not pushed at all, and still hits.
  function shSteer(s) {
    if ((s.ff || 0) >= SH_FCAP) return;
    for (let q = 0; q < tanks.length; q++) {
      const o = tanks[q]; if (!o.alive || !o.sh || o.sh.kind !== 'force' || o === s.own) continue;
      const rx = s.x - o.x, ry = s.y - (o.y - 8), d2 = rx * rx + ry * ry; if (d2 > SH_FR * SH_FR) continue;
      const v = Math.sqrt(s.vx * s.vx + s.vy * s.vy); if (v < 30) continue;
      const ux = s.vx / v, uy = s.vy / v, al = rx * ux + ry * uy, px = rx - al * ux, py = ry - al * uy, b = Math.sqrt(px * px + py * py);
      if (b < 1.5 || (al > 0 && d2 > SH_DOME * SH_DOME)) continue;      // dead on: nothing to push it by; already past and going away: let it go
      const turn = Math.min(SH_FK * Math.min(1, b / 6) * DT, SH_FCAP - (s.ff || 0));
      s.vx += px / b * v * turn; s.vy += py / b * v * turn;              // a nudge square to its path, away from the middle...
      const v2 = Math.sqrt(s.vx * s.vx + s.vy * s.vy); s.vx *= v / v2; s.vy *= v / v2;   // ...at the same speed
      s.ff = (s.ff || 0) + turn;
      if (s.ffo !== o) {                                                 // the first push: a ripple where it met the field, and it costs the field a little
        s.ffo = o; const S = o.sh; S.hp -= SH_FCOST; S.rt = time; S.ra = DM.atan2(ry, rx); S.flash = 0.15; hudDirty = true;
        snd('forcefield');                                                   // SOUND: forcefield deflection (a deep magnetic whomp)
        for (let k = 0; k < 4 && sparks.length < 900; k++) sparks.push({ x: s.x, y: s.y, vx: px / b * 40 + (SH_RND() - 0.5) * 30, vy: py / b * 40 + (SH_RND() - 0.5) * 30, life: 0.25, col: '#bfe6ff', g: 0 });
        if (S.hp <= 0) shBreak(o);
      }
      return;
    }
  }
  // stepShot, each sub-step: an energy weapon's shot stops at an energy dome (it then bursts there, and the burst knows it struck that tank)
  function shStop(o, s, nx, ny) {
    if (!s.w || !s.w.energy) return false;
    const ex = nx - o.x, ey = ny - (o.y - 8); if (ex * ex + ey * ey > SH_DOME * SH_DOME || ex * s.vx + ey * s.vy >= 0) return false;
    s.shHit = o; s.x = nx; s.y = ny; o.sh.ha = DM.atan2(ey, ex); o.sh.ft = time; return true;
  }
  // beams (the lance, the mini ion gun): the energy dome at (x, y) that stops them, if any
  function shDomeAt(x, y, own) {
    for (let q = 0; q < tanks.length; q++) {
      const o = tanks[q]; if (o === own || !o.alive || !o.sh || o.sh.kind !== 'energy') continue;
      const ex = x - o.x, ey = y - (o.y - 8); if (ey < 9 && ex * ex + ey * ey <= SH_DOME * SH_DOME) return o;
    }
    return null;
  }
  function shBeam(o, n, x, y) {                                          // a beam playing on a dome: n damage (fractions add up)
    if (!o.sh) return; o.sh.ha = DM.atan2(y - (o.y - 8), x - o.x); o.sh.ft = time;
    o.shAcc = (o.shAcc || 0) + n; if (o.shAcc >= 1) { const k = o.shAcc | 0; o.shAcc -= k; damage(o, k, undefined, false, 6); }
    if (sparks.length < 900 && SH_RND() < 0.5) sparks.push({ x: x, y: y, vx: (SH_RND() - 0.5) * 80, vy: -30 - SH_RND() * 40, life: 0.25, col: SH_RND() < 0.5 ? '#ffce5c' : '#ffffff', g: 0.5 });
  }

  // ---- point defence ----
  function pdArm(t, it) { if (t.pd && !NET.ghost) return false; t.pd = { left: it.pd, pre: state === 'util' }; snd('arm'); return true; }   // SOUND: point defence arming (a turret whirring up). pre: armed before the round, so it outlasts the tank's first turn (beginTurn)
  function pdSpot(o) { return { x: o.x + (o.a > 90 ? 7 : -7), y: o.y - KINDS[o.kind || 0].rows.length - 2 }; }
  // updateShots, each tick: every armed tank looks for the nearest shell coming at it and gives it one burst (a 75% chance)
  function pdStep() {
    if (pdFx.length > 24) pdFx.splice(0, pdFx.length - 24);
    for (let q = 0; q < tanks.length; q++) {
      const o = tanks[q]; if (!o.alive || !o.pd) continue;
      if (o.pd.cd > 0) { o.pd.cd -= DT; continue; }
      const cy = o.y - 8; let best = -1, bd = PD_R * PD_R;
      for (let i = 0; i < shots.length; i++) {
        const s = shots[i], w = s.w; if (s.pdTried || s.roll || s.dig || !w || w.bolt || w.pellets || w.tracer || w.call) continue;   // not bolts or pellets (too many, too quick), nor a tracer or a smoke marker (no harm in them)
        if (s.own && (s.own === o || s.own.side === o.side)) continue;   // never its own side's
        const dx = s.x - o.x, dy = s.y - cy, d2 = dx * dx + dy * dy;
        if (d2 >= bd || d2 < PD_MIN * PD_MIN || dx * s.vx + dy * s.vy >= 0) continue;   // out of reach, too close, or not coming this way
        best = i; bd = d2;
      }
      if (best < 0) continue;
      const s = shots[best], m = pdSpot(o), kill = rnd() < PD_P; s.pdTried = true; o.pd.left--; o.pd.cd = 0.05; o.pd.a = DM.atan2(s.y - m.y, s.x - m.x);
      pdFx.push({ o: o, x0: m.x, y0: m.y, x1: s.x + (kill ? 0 : (SH_RND() - 0.5) * 18), y1: s.y + (kill ? 0 : (SH_RND() - 0.5) * 18), t: time });
      snd('gun');                                                        // SOUND: point-defence burst (a short ripping minigun brrt)
      light(m.x, m.y, 14, 0.06);
      if (kill) {                                                        // gone in the air: a puff of flak and some bits, and no harm done
        shots.splice(best, 1); if (state === 'flight' && hits.length < 80) hits.push(Math.round(s.x), Math.round(s.y));
        puff(s.x, s.y, 3 + SH_RND() * 2, 0.7 + SH_RND() * 0.4, s.vx * 0.04, -6, 0, '#4e4660'); light(s.x, s.y, 20, 0.1);
        for (let k = 0; k < 8 && sparks.length < 900; k++) sparks.push({ x: s.x, y: s.y, vx: s.vx * 0.15 + (SH_RND() - 0.5) * 90, vy: s.vy * 0.15 + (SH_RND() - 0.5) * 90, life: 0.3 + SH_RND() * 0.3, col: k & 1 ? '#ffe27a' : '#8a88a0', g: 0.8 });
      }
      if (o.pd.left <= 0) { o.pd = null; hudDirty = true; }
    }
  }

  // ---- drawing (drawTank calls this; x, y: the tank's foot on screen, h: its sprite height) ----
  function shHex() {                                                     // the energy dome's honeycomb, cut to the dome, made once
    if (shHexC) return shHexC;
    const c = document.createElement('canvas'); c.width = 53; c.height = 35; const g = c.getContext('2d');
    for (let j = -1; j < 8; j++) for (let i = -1; i < 9; i++) {
      const hx = i * 7 + (j & 1 ? 3.5 : 0), hy = j * 6 + 1;
      for (let k = 0; k < 3; k++) { const a0 = (30 + k * 60) * Math.PI / 180, a1 = (90 + k * 60) * Math.PI / 180; line(hx + Math.cos(a0) * 4, hy + Math.sin(a0) * 4, hx + Math.cos(a1) * 4, hy + Math.sin(a1) * 4, '#ffce5c', false, g); }
    }
    g.globalCompositeOperation = 'destination-in'; g.beginPath(); g.arc(26, 26, 23, 0, 6.2832); g.fill();
    return (shHexC = c);
  }
  function shDraw(t, x, y, h) {
    const S = t.sh;
    if (S) {
      const q = clamp(S.hp / S.max, 0, 1), fl = S.flash > 0;
      if (S.kind === 'canopy') { cx.fillStyle = fl ? '#ffffff' : S.col; cx.fillRect(x - 22, y - 36, 45, 4); cx.fillStyle = '#565c78'; cx.fillRect(x - 22, y - 32, 2, 32); cx.fillRect(x + 21, y - 32, 2, 32); cx.fillRect(x - 22, y - 32, 45 * q | 0, 2); }
      else if (S.kind === 'force') {                                    // a faint shimmer of a bubble, rippling where something met it
        for (let i = 0; i <= 80; i++) {
          if (((i * 7) % 10) / 10 > q + 0.12) continue;
          const sh = Math.sin(time * 4 + i * 0.5) + Math.sin(time * 2.3 - i * 0.23); if (sh < -0.5 && !fl) continue;   // bands of shimmer running round it
          const a = -0.3 + i / 80 * (Math.PI + 0.6); cx.fillStyle = fl ? '#ffffff' : sh > 1.2 ? 'rgba(225,248,255,.85)' : sh > 0.3 ? 'rgba(138,212,255,.55)' : 'rgba(138,212,255,.28)';
          cx.fillRect(Math.round(x + Math.cos(a) * 26), Math.round(y - 8 - Math.sin(a) * 26), 1, 1);
          if (sh > 1.2 && (i & 1)) { cx.fillStyle = 'rgba(138,212,255,.2)'; cx.fillRect(Math.round(x + Math.cos(a) * 24), Math.round(y - 8 - Math.sin(a) * 24), 1, 1); }
        }
        const age = time - (S.rt || -9);
        if (age >= 0 && age < 0.45) { const r = 26 + age * 22, f = 1 - age / 0.45; cx.fillStyle = 'rgba(200,240,255,' + f.toFixed(2) + ')'; for (let k = -8; k <= 8; k++) { const a = S.ra + k * (0.05 + age * 0.12); cx.fillRect(Math.round(x + Math.cos(a) * r), Math.round(y - 8 + Math.sin(a) * r), 2, 1); } }
      } else if (S.kind === 'reactive') {                               // bricks bolted on the hull, fewer as they go off
        const n = Math.ceil(RA_PLATES.length * q);
        for (let i = 0; i < n; i++) { const p = RA_PLATES[i], bx = x + p[0] - 2, by = y + p[1] - 1; cx.fillStyle = '#26241a'; cx.fillRect(bx - 1, by - 1, 7, 5); cx.fillStyle = fl ? '#ffffff' : '#9a9670'; cx.fillRect(bx, by, 5, 3); cx.fillStyle = fl ? '#ffffff' : '#cdc9a0'; cx.fillRect(bx, by, 5, 1); cx.fillStyle = '#5c5a40'; cx.fillRect(bx + 4, by + 1, 1, 2); cx.fillStyle = '#26241a'; cx.fillRect(bx + 2, by + 1, 1, 1); }   // a bolt in each
      } else if (S.kind === 'energy') {                                 // a honeycomb dome that hums, and flares where it is struck
        cx.globalAlpha = (0.25 + 0.45 * q) * (0.8 + 0.2 * Math.sin(time * 4)); cx.drawImage(shHex(), x - 26, y - 34); cx.globalAlpha = 1;
        cx.fillStyle = fl ? '#ffffff' : S.col;
        for (let i = 0; i <= 64; i++) { if (((i * 7) % 10) / 10 > q + 0.12) continue; const a = -0.34 + i / 64 * (Math.PI + 0.68); cx.fillRect(Math.round(x + Math.cos(a) * 24), Math.round(y - 8 - Math.sin(a) * 24), 1, 1); }
        const age = time - (S.ft || -9);
        if (age >= 0 && age < 0.35 && S.ha !== undefined) { const f = 1 - age / 0.35; for (let k = -7; k <= 7; k++) { const a = S.ha + k * 0.07, r = 24 - (Math.abs(k) < 3 ? 1 : 0); cx.fillStyle = Math.abs(k) < 3 + f * 3 ? '#ffffff' : '#ffce5c'; if (Math.abs(k) < 2 + f * 6) cx.fillRect(Math.round(x + Math.cos(a) * r) - 1, Math.round(y - 8 + Math.sin(a) * r) - 1, 2, 2); } }
      } else { cx.fillStyle = fl ? '#ffffff' : S.col; for (let i = 0; i <= 64; i++) { if (((i * 7) % 10) / 10 > q + 0.12) continue; const a = i / 64 * Math.PI, c = Math.cos(a), sn = Math.sin(a); cx.fillRect(Math.round(x + c * 24), Math.round(y - 8 - sn * 24), 2, 2); if (S.kind === 'spring' && (i & 1)) cx.fillRect(Math.round(x + c * 27), Math.round(y - 8 - sn * 27), 2, 2); } }
    }
    if (t.pd) {                                                          // a little twin-gun turret on the hull, looking where it last fired
      const tx = x + (t.a > 90 ? 7 : -7), ty = y - h - 2, a = t.pd.a === undefined ? -Math.PI / 2 : t.pd.a;
      line(tx, ty, tx + Math.cos(a) * 5, ty + Math.sin(a) * 5, '#2a2838'); line(tx + 1, ty, tx + 1 + Math.cos(a) * 5, ty + Math.sin(a) * 5, '#2a2838');
      cx.fillStyle = '#141226'; cx.fillRect(tx - 3, ty - 1, 7, 4); cx.fillStyle = '#6c7494'; cx.fillRect(tx - 2, ty, 5, 2); cx.fillStyle = (tickN >> 4) & 1 ? '#ff9a3c' : '#7a3a20'; cx.fillRect(tx + 2, ty, 1, 1);
    }
    for (let i = 0; i < pdFx.length; i++) {                              // its tracers, for a moment
      const f = pdFx[i]; if (f.o !== t || time - f.t > 0.12 || time < f.t) continue;
      line(f.x0 - camXi, f.y0 - camYi, f.x1 - camXi, f.y1 - camYi, time - f.t < 0.06 ? '#fff3c4' : '#ff9a3c');
    }
  }
