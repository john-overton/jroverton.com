  // ---------- tanks ----------
  function support(t) { let n = 0; for (let x = t.x - 8; x <= t.x + 8; x++) if (solid(cell(x, t.y))) n++; return n; }
  function updateTanks() {
    let falling = false;
    for (let i = 0; i < tanks.length; i++) {
      const t = tanks[i]; if (!t.alive) continue;
      if (t.hp < 70) {                                                    // damage shows on the tank itself: smoke, then sparks, then fire. Looks only, so off the shared dice
        const R = Math.random, bad = t.hp < 25, mid = t.hp < 45;
        if (R() < (bad ? 9 : mid ? 4 : 1.5) * DT) smoke(t.x + (R() - 0.5) * 16, t.y - 10 - R() * 8, 2 + R() * (bad ? 3.5 : 2.5), 0.8 + R() * 0.9, wind * 0.6 + (R() - 0.5) * 6, -12 - R() * 12, 0, bad && R() < 0.6);
        if (mid && R() < (bad ? 5 : 2) * DT && sparks.length < 900) sparks.push({ x: t.x + (R() - 0.5) * 20, y: t.y - 6 - R() * 10, vx: (R() - 0.5) * 70, vy: -30 - R() * 50, life: 0.25 + R() * 0.3, col: R() < 0.5 ? '#ffe27a' : '#ffffff', g: 1 });
      }
      if (t.flash > 0) t.flash -= DT; if (t.sh && t.sh.flash > 0) t.sh.flash -= DT;
      if (fireN) {
        let n = 0; for (let yy = t.y - 16; yy <= t.y + 1; yy++) for (let xx = t.x - 14; xx <= t.x + 14; xx++) if ((cell(xx, yy) & 7) === FIRE) n++;
        t.burn += n * 0.0006; if (t.burn >= 3) { if (vol) blame = fireOwner(t); damage(t, t.burn | 0); t.burn -= t.burn | 0; }
      }
      if (support(t) < 6 && t.y < H - FLOOR) {
        falling = true; if (!t.chute && t.hp > 0 && t.fall > 7 && t.pl.items.chute > 0) { t.chute = true; t.pl.items.chute--; snd('weapon'); }
        t.vy = Math.min(t.vy + GRAV * DT, t.chute ? 26 : 200); t.fy = (t.fy || 0) + t.vy * DT;
        while (t.fy >= 1 && support(t) < 6 && t.y < H - FLOOR) { t.y++; t.fy--; t.fall++; }
      } else if (t.vy) {
        if (vol) blame = t.hitN === vol.n ? t.lastHit : null; if (t.fall > 12 && !t.chute && !(t.soft > tickN)) damage(t, (t.fall - 12) * 1.4, undefined, true); if (t.fall > 3) snd('thud');
        t.vy = 0; t.fy = 0; t.fall = 0; t.chute = false;
      }
    }
    return falling;
  }
  // A tank's end is never the same twice: a blast of any size from a pop to a real bang, then perhaps more as it cooks off,
  // and one time in three some of what it was carrying goes up too, flung any which way. (That costs the owner nothing.)
  function cookOff(t) {
    const q = rnd(), r0 = 13 + (q * q * 17 | 0), by = t.lastHit && t.lastHit !== t ? t.lastHit : null;   // in a volley what it takes with it is its killer's (08b-volley.js)
    if (vol) blame = by; burst(t.x, t.y - 6, { r: r0, dmg: 20 + r0 });
    if (NET.on && !netCur()) return;                                  // watching someone else's turn: their game says what happens next
    if (rnd() < 0.55) for (let i = 0, n = 1 + (rnd() * 3 | 0); i < n; i++) cooks.push({ x: t.x + (rnd() - 0.5) * 24, y: t.y - 3 - rnd() * 10, t: 0.3 + i * 0.32 + rnd() * 0.3, r: 6 + (rnd() * 13 | 0), by: by });
    if (rnd() < 0.33) {
      const have = []; WEAPONS.forEach(function (w, i) { if (t.ammo[i] > 0 && t.ammo[i] !== Infinity && !w.call && !w.cone && !w.gun && !w.beam && !w.salvo && !w.tracer && !w.guided && !w.drone) have.push(w); });
      if (!have.length) have.push(WEAPONS[0]);
      for (let i = 0, n = 1 + (rnd() * 3 | 0); i < n; i++) cooks.push({ x: t.x, y: t.y - 10, t: 0.35 + i * 0.4 + rnd() * 0.5, w: have[(rnd() * have.length) | 0], a: (20 + rnd() * 140) * Math.PI / 180, v: speedOf(25 + rnd() * 65), own: t, by: by });
    }
    if (cooks.length) state = 'flight';
  }
  function updateCooks() {
    for (let i = cooks.length - 1; i >= 0; i--) {
      const c = cooks[i]; c.t -= DT; if (c.t > 0) continue;
      cooks.splice(i, 1); if (vol) blame = c.by || null;
      if (c.w) { shots.push({ x: c.x, y: c.y, vx: Math.cos(c.a) * c.v, vy: -Math.sin(c.a) * c.v, w: c.w, own: c.own, t: 1, wet: false, by: c.by || null }); for (let k = 0; k < 10; k++) ember(c.x, c.y, Math.cos(c.a) * (30 + rnd() * 60) + (rnd() - 0.5) * 40, -Math.sin(c.a) * (30 + rnd() * 60) + (rnd() - 0.5) * 40, 0.2 + rnd() * 0.3, 0.2); light(c.x, c.y, 26, 0.14); snd('fire', c.w.r > 18); }
      else burst(c.x, c.y, { r: c.r, dmg: 6 + c.r });
    }
  }
  // One tank at a time, so each gets its moment: the first call turns the camera to it (1), the next blows it (2). all: no ceremony
  function killDead(all) {
    let any = false;
    for (let i = 0; i < tanks.length; i++) { const t = tanks[i]; if (t.alive && t.hp <= 0) { if (!all && !t.dying) { t.dying = true; hits = []; deathFocus = { x: t.x, y: t.y - 8, t: 9 }; return 1; } deathFocus = all ? null : { x: t.x, y: t.y - 8, t: 1.1 }; t.alive = false; t.sh = null; any = true; hudDirty = true; const k = t.lastHit; let note = ''; if (k && k !== t && k.side !== t.side) { k.pl.kills++; const P = k.vpot || pot; if (P && P.by === k) P.sum += 2500; else earn(k.pl, 2500); note = ' \u00B7 ' + tName(k) + ' KILL'; } say(t, pick(SAY_DIE), 'die'); if (hpShow === t) hpShow = null; cookOff(t); banner(tName(t) + ' IS OUT' + note, t.team.lite); if (!all) return 2; } }
    return any ? 2 : 0;
  }

