  // ---------- tanks ----------
  function support(t) { let n = 0; for (let x = t.x - 4; x <= t.x + 4; x++) if (solid(cell(x, t.y))) n++; return n; }
  function updateTanks() {
    let falling = false;
    for (let i = 0; i < tanks.length; i++) {
      const t = tanks[i]; if (!t.alive) continue;
      if (t.flash > 0) t.flash -= DT; if (t.sh && t.sh.flash > 0) t.sh.flash -= DT;
      if (fireN) {
        let n = 0; for (let yy = t.y - 8; yy <= t.y + 1; yy++) for (let xx = t.x - 7; xx <= t.x + 7; xx++) if ((cell(xx, yy) & 7) === FIRE) n++;
        t.burn += n * 0.002; if (t.burn >= 3) { damage(t, t.burn | 0); t.burn -= t.burn | 0; }
      }
      if (support(t) < 3 && t.y < H - FLOOR) {
        falling = true; if (!t.chute && t.fall > 7 && t.pl.items.chute > 0) { t.chute = true; t.pl.items.chute--; snd('weapon'); }
        t.vy = Math.min(t.vy + GRAV * DT, t.chute ? 26 : 200); t.fy = (t.fy || 0) + t.vy * DT;
        while (t.fy >= 1 && support(t) < 3 && t.y < H - FLOOR) { t.y++; t.fy--; t.fall++; }
      } else if (t.vy) {
        if (t.fall > 12 && !t.chute) damage(t, (t.fall - 12) * 1.4, undefined, true); if (t.fall > 3) snd('thud');
        t.vy = 0; t.fy = 0; t.fall = 0; t.chute = false;
      }
    }
    return falling;
  }
  function killDead() {
    let any = false;
    for (let i = 0; i < tanks.length; i++) { const t = tanks[i]; if (t.alive && t.hp <= 0) { t.alive = false; t.sh = null; any = true; hudDirty = true; const k = t.lastHit; let note = ''; if (k && k !== t && k.side !== t.side) { k.pl.kills++; if (pot && pot.by === k) pot.sum += 2500; else earn(k.pl, 2500); note = ' \u00B7 ' + k.team.name + ' KILL'; } say(t, pick(SAY_DIE), 'die'); burst(t.x, t.y - 3, { r: 13, dmg: 30 }); banner(t.team.name + ' IS OUT' + note, t.team.lite); } }
    return any;
  }

