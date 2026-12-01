  // ---------- the frag shell and the sabot ----------
  // FRAG SHELL (w.frag): bursts as a plain shell (burst -> blast), then throws w.frag pieces of shrapnel out over the upper 220 degrees.
  // Each piece is an ordinary shot in `shots` (weapon FR_BIT, drawn as a sliver by 16b-projectiles): it ignores wind, drops at half
  // gravity, is spent after FR_RANGE px (dfStep, 09b-direct-fire), and strikes through dfHit: 6 to a tank (how 1, so reactive armour
  // soaks it), a pock in the ground. A tank the shell itself struck is not hit again by its own shrapnel on the way out.
  // SABOT (w.kin): a dart, launched at w.vk times a shell's speed (shoot, the aim guide and simShot all use it). It does w.dmg to a
  // tank it strikes and nothing else: no blast. Into the ground it punches a narrow hole along its line of flight.
  const FR_BIT = { id: 'shrap', direct: true, pellets: 1, r: 1, dmg: 6 };   // pellets: point defence leaves them alone (12c-shields.js)
  const FR_RANGE = 150, FR_SPREAD = 30, FR_V = 400, FR_FAN = 220, SB_DEEP = 14;   // shrapnel reach (150-180 px), speed; how deep a sabot digs in
  const FS_R = Math.random;                                               // looks only (sparks), so off the shared dice
  // burst() (11-explosions.js), after the blast: the shrapnel goes out from just above where it went off
  function fragBurst(x, y, w, s) {
    const by = s ? cred(s) : blame, n = w.frag; let hit = null;
    for (let i = 0; i < tanks.length; i++) { const t = tanks[i]; if (t.alive && Math.abs(x - t.x) <= 16 && y >= t.y - KINDS[t.kind || 0].hh * 2 - 3 && y <= t.y + 3) hit = t; }   // the tank the shell went off on, if any
    for (let k = 0; k < n && shots.length < 300; k++) {
      const a = (-(FR_FAN - 180) / 2 + FR_FAN * (k + 0.5) / n + (rnd() - 0.5) * 9) * Math.PI / 180, v = FR_V + rnd() * 70;   // evenly round the fan, a little jitter: the lowest skim the ground
      shots.push({ x: x, y: y - 2, vx: Math.cos(a) * v, vy: -Math.sin(a) * v, w: FR_BIT, own: hit || by, by: by, t: hit ? 0 : 0.3, wet: false, kid: true, jet: true, drop: 0.5, range: FR_RANGE + rnd() * FR_SPREAD, run: 0 });   // own + t: the struck tank is left alone for a moment (hitsTank); by: who gets the credit (cred)
    }
    for (let k = 0; k < 10 && sparks.length < 900; k++) { const a = FS_R() * Math.PI, v = 120 + FS_R() * 120; sparks.push({ x: x, y: y - 2, vx: Math.cos(a) * v, vy: -Math.sin(a) * v, life: 0.15 + FS_R() * 0.15, col: k & 1 ? '#ffe27a' : '#ffffff', g: 0.3 }); }
    snd('shrapnel');                                                           // SOUND: frag burst: the bang has a ringing crack, then a spray of shrapnel whizzing off
    snd('flechette');                                                     // SOUND: shrapnel whizz (many small fragments tearing past)
  }
  // burst() (11-explosions.js) for a sabot: what it struck takes the dart; nothing round about is touched
  function sabotHit(x, y, w, s) {
    const vx = s ? s.vx : 0, vy = s ? s.vy : 1, v = Math.sqrt(vx * vx + vy * vy) || 1, ux = vx / v, uy = vy / v;
    let t = s ? hitsTank(s.x, s.y, s) || (s.shHit && s.shHit.alive ? s.shHit : null) : null;
    if (!t) for (let i = 0; i < tanks.length; i++) { const o = tanks[i]; if (o.alive && o.sh && o.sh.kind === 'canopy' && Math.abs(x - o.x) <= 21 && y >= o.y - 37 && y <= o.y - 29) t = o; }   // came down on a canopy
    if (t) {                                                              // metal on metal: a shower of bright sparks thrown back and out
      damage(t, w.dmg, vy > 150 || y < t.y - 22 ? t.y - 40 : t.y, false, 1);
      for (let k = 0; k < 28 && sparks.length < 900; k++) { const a = Math.atan2(-uy, -ux) + (FS_R() - 0.5) * 2.4, sp = 60 + FS_R() * 170; sparks.push({ x: x, y: y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 20, life: 0.2 + FS_R() * 0.35, col: k % 3 === 0 ? '#ffffff' : k % 3 === 1 ? '#ffe27a' : '#fff3c4', g: 0.7 }); }
      light(x, y, 30, 0.12); shake = Math.max(shake, 2.5);
      snd('sabothit');                                                       // SOUND: sabot strike: a sharp crack and a ringing clang of steel on armour
      return;
    }
    const px0 = -uy, py0 = ux;                                            // a narrow hole along the line of flight, two or three across
    for (let d = 0; d <= SB_DEEP; d++) {
      let rock = false;
      for (let q = -1; q <= 1; q++) {
        const px = Math.round(x + ux * d + px0 * q * 0.8), py = Math.round(y + uy * d + py0 * q * 0.8); if (px < 0 || px >= W || py < 0 || py >= H - FLOOR) { if (q === 0) rock = true; continue; }
        const i = py * W + px, c = G[i], m = c & 7; if (m === AIR || m === WATER || m === FIRE) continue;
        if (m === ROCK) { G[i] = ROCK | SCORCH << 3; if (q === 0) rock = true; continue; }   // bedrock stops it, scarred
        G[i] = 0; if (rnd() < 0.1) throwGrain(px, py, LOOSE | (c & 0x38), x + ux * 24, y + uy * 24, 55);   // thrown back out of the hole
      }
      if (rock) break;
    }
    for (let k = 0; k < 12 && sparks.length < 900; k++) sparks.push({ x: x, y: y, vx: -ux * 50 + (FS_R() - 0.5) * 90, vy: -uy * 50 - 20 - FS_R() * 50, life: 0.2 + FS_R() * 0.25, col: k % 3 ? ENV.b.top : '#ffffff', g: 0.9 });
    smoke(x, y - 2, 2, 0.5, -ux * 8, -6);
    snd('thud');                                                          // SOUND: sabot into earth: a hard supersonic crack and a deep thump
  }
