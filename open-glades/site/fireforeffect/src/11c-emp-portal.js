  // ---------- EMP cannon and portal shift ----------
  // EMP CANNON: a charged shell that bursts in a blue-white crackle, no crater and no damage. Every living tank with its body in the
  // ring is knocked offline (t.emp = 1) and sits out its next turn (empTurn, called from beginTurn). An energy shield soaks the pulse
  // and is gone; any other shield does not help. Armed point defence (t.pd) is always knocked out. t.emp is the only state that
  // lives across turns (it travels in the netplay snapshot).
  // PORTAL SHIFT: the first charge opens a portal where it lands. A second charge leaps out of it at a random power and a steep
  // random angle, and where that lands, everything that was in the portal (earth, water, goo, fire, tanks, mines; not rock, the
  // FLOOR rows or a city tower's fabric) is taken out of the circle and set down on top of what is there. A second charge that
  // leaves the field takes it all away: the earth is gone and any tank in it is destroyed. portals[] lives through one flight only.
  let portals = [], epFx = [];                                            // portals at work (the flight is not over while one is); rings and swirls still showing
  const PORTAL_OUT = { id: 'portal2', r: 15, portal: 2 };                 // the second charge
  const EMP_COL = ['#ffffff', '#c8fbff', '#8ad4ff', '#4a8fe0'], PORTAL_COL = ['#2a1050', '#8a4fd8', '#b06bff', '#4ff0ff', '#e0b0ff'];
  let portalBuf = new Uint8Array(0);                                       // one scratch buffer for what a portal carries
  function epInBody(t, x, y, r) {                                         // the tank's hull box comes within r of x, y
    const hh = KINDS[t.kind || 0].hh * 2, dx = Math.max(Math.abs(x - t.x) - 13, 0), cy = t.y - hh / 2, dy = Math.max(Math.abs(y - cy) - hh / 2, 0);
    return dx * dx + dy * dy <= r * r;
  }
  function epTower(px, py) { return cityBld && cityStreet && cityBld[px] && py < cityStreet[px] && (G[py * W + px] & 7) === DIRT; }   // a city tower's fabric stays put
  // a turn is about to begin for t (from beginTurn): a tank knocked offline passes. Returns true when the turn is skipped.
  function empTurn(t, wasAuth) {
    portals.length = 0;                                                   // nothing of a portal outlives the turn it was opened in
    if (!t.emp || !t.alive) return false;
    if (wasAuth) netSync(false);                                          // the others hear of the turn with the stun still on it, so they pass it by as well
    t.emp = 0; state = 'settle'; stT = -0.7; quiet = 0; again = false; ai = null; hudDirty = true;   // the settle hands on to the next tank (nextTurn) once the banner has been read
    banner(tName(t) + ' IS OFFLINE', '#8ad4ff'); snd('crackle');      // SOUND: a dead tank's systems failing to boot: a fizz and a click
    for (let k = 0; k < 14; k++) sparks.push({ x: t.x + (vrnd() - 0.5) * 26, y: t.y - 4 - vrnd() * 12, vx: (vrnd() - 0.5) * 60, vy: -20 - vrnd() * 40, life: 0.3 + vrnd() * 0.3, col: EMP_COL[k & 3], g: 0.5 });
    return true;
  }
  // the computer's choice (13-computer-players.js): an EMP only at a foe still online, far enough off that it will not knock itself out
  function empWorth(t, foe, w) { return !foe.emp && Math.abs(foe.x - t.x) > (w.r * (+opts.scale || 1)) + 40 && (foe.hp > 30 || !!foe.sh); }   // a foe nearly dead wants a real shell
  // a shell has come down (from burst; w is already scaled)
  function empBurst(x, y, w, s) {
    const r = w.r;
    epFx.push({ kind: 'emp', x: x, y: y, r: r, t0: time, dur: 0.7 });
    for (let k = 0; k < 34; k++) { const a = vrnd() * 6.283, v = 40 + vrnd() * r * 5; sparks.push({ x: x, y: y, vx: DM.cos(a) * v, vy: DM.sin(a) * v, life: 0.25 + vrnd() * 0.35, col: EMP_COL[k & 3], g: 0.2 }); }
    light(x, y, r * 4, 0.4, 0.8); shake = Math.max(shake, 3); snd('crackle'); snd('empsnap');   // SOUND: an EMP snap: a sharp electric crack with a falling whine
    for (let i = 0; i < tanks.length; i++) {
      const t = tanks[i]; if (!t.alive || !epInBody(t, x, y, r)) continue;
      if (t.pd) t.pd = null;                                              // armed point defence is fried whatever else happens
      if (t.sh && t.sh.kind === 'energy') {                               // an energy shield soaks the pulse, and is gone
        t.sh = null; snd('steam'); for (let k = 0; k < 14; k++) sparks.push({ x: t.x + (vrnd() - 0.5) * 40, y: t.y - 12 - vrnd() * 20, vx: (vrnd() - 0.5) * 80, vy: -20 - vrnd() * 60, life: 0.4 + vrnd() * 0.4, col: '#bfe6ff', g: 0.8 });
      } else { t.emp = 1; say(t, 'SYSTEMS OFFLINE', ''); }
      t.flash = 0.3; hudDirty = true;
    }
  }
  // the portal shift's charges: the first opens a portal, the second (w.portal 2) brings it out where it lands
  function portalBurst(x, y, w, s) {
    if (w.portal === 2) { const P = s && s.pp; if (P && portals.indexOf(P) >= 0) portalArrive(P, x, y); return; }
    portals.push({ x: x, y: y, r: w.r, own: s ? s.own : null, t: 0, shot: null, g: G });
    for (let k = 0; k < 18; k++) { const a = vrnd() * 6.283; sparks.push({ x: x + DM.cos(a) * w.r, y: y + DM.sin(a) * w.r, vx: -DM.sin(a) * 50, vy: DM.cos(a) * 50, life: 0.4 + vrnd() * 0.3, col: PORTAL_COL[1 + (k % 4)], g: 0 }); }
    light(x, y, 50, 0.5, 0.7); snd('portalopen');                                // SOUND: a portal opening: a rising, wobbling hum
  }
  function portalCells(P, keep) {                                         // takes what the portal carries out of its circle; keep: into portalBuf, by offset
    const r = P.r, n = r * 2 + 1; if (portalBuf.length < n * n) portalBuf = new Uint8Array(n * n); portalBuf.fill(0);
    for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
      const px = P.x + dx, py = P.y + dy; if (dx * dx + dy * dy > r * r || px < 0 || px >= W || py < 0 || py >= H - FLOOR) continue;
      const i = py * W + px, c = G[i]; if (!c || (c & 7) === ROCK || epTower(px, py)) continue;
      if (keep) portalBuf[(dy + r) * n + dx + r] = c; G[i] = 0;
    }
  }
  function portalAt(P) { const r = P.r, ins = []; for (let i = 0; i < tanks.length; i++) if (tanks[i].alive && epInBody(tanks[i], P.x, P.y, r)) ins.push(tanks[i]); return ins; }
  function portalArrive(P, X, Y) {
    portals.splice(portals.indexOf(P), 1); X = Math.round(X); Y = Math.round(Y);
    const r = P.r, n = r * 2 + 1, ins = portalAt(P), ox = X - P.x, oy = Y - P.y;
    portalCells(P, true);
    for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {   // set down on top of whatever is there
      const c = portalBuf[(dy + r) * n + dx + r]; if (!c) continue;
      let qx = X + dx; const qy = Y + dy; if (WALL === 'wrap') qx = (qx % W + W) % W;
      if (qx < 0 || qx >= W || qy < 0 || qy >= H - FLOOR || (G[qy * W + qx] & 7) === ROCK) continue;
      G[qy * W + qx] = c;
    }
    for (let i = 0; i < ins.length; i++) {                                // tanks keep their place in the circle; then they settle or fall as ever
      const t = ins[i]; let tx = t.x + ox; if (WALL === 'wrap') tx = (tx % W + W) % W;
      t.x = clamp(tx, 16, W - 17); t.y = clamp(t.y + oy, 2, H - FLOOR); t.vy = 0; t.fy = 0; t.fall = 0; t.chute = false; t.flash = 0.3;
      const hh = KINDS[t.kind || 0].hh * 2;                               // it shoulders aside the earth where its hull arrives, rather than coming out buried
      for (let py = Math.max(0, t.y - hh); py < t.y && py < H - FLOOR; py++) for (let px = Math.max(0, t.x - 13); px <= Math.min(W - 1, t.x + 13); px++) { const i = py * W + px; if (G[i] && (G[i] & 7) !== ROCK && !epTower(px, py)) G[i] = 0; }
    }
    for (let i = 0; i < mines.length; i++) { const m = mines[i], dx = m.x - P.x, dy = m.y - P.y; if (dx * dx + dy * dy <= r * r) { m.x = clamp(m.x + ox, 0, W - 1); m.y = clamp(m.y + oy, 0, H - FLOOR); } }
    epFx.push({ kind: 'pin', x: P.x, y: P.y, r: r, t0: time, dur: 0.5 }, { kind: 'pout', x: X, y: Y, r: r, t0: time, dur: 0.8 });
    for (let k = 0; k < 26; k++) { const a = vrnd() * 6.283, v = 30 + vrnd() * 90; sparks.push({ x: X, y: Y, vx: DM.cos(a) * v, vy: DM.sin(a) * v - 20, life: 0.3 + vrnd() * 0.4, col: PORTAL_COL[1 + (k % 4)], g: 0.3 }); }
    light(X, Y, 60, 0.45, 0.8); shake = Math.max(shake, 3); hudDirty = true; snd('portalpop');   // SOUND: a portal arrival: a deep wobbling pop
  }
  function portalLost(P, s) {                                             // the second charge left the field: the portal takes all it holds with it
    portals.splice(portals.indexOf(P), 1);
    const ins = portalAt(P), by = blame; portalCells(P, false);
    blame = P.own || (vol ? null : blame);                                               // the kill is the firer's (or nobody's, if it was their own tank)
    for (let i = 0; i < ins.length; i++) {
      const t = ins[i]; damage(t, t.hp * Math.max(1, +opts.hp || 1) + 1, undefined, true);
      t.x = s.x < 0 ? -40 : s.x >= W ? W + 40 : clamp(Math.round(s.x), 16, W - 17); t.y = s.x < 0 || s.x >= W ? clamp(Math.round(s.y), 20, H - FLOOR) : H + 30;   // off the field: it goes up out of sight
      t.vy = 0; t.fy = 0; t.fall = 0;
    }
    blame = by;
    for (let i = mines.length - 1; i >= 0; i--) { const m = mines[i], dx = m.x - P.x, dy = m.y - P.y; if (dx * dx + dy * dy <= P.r * P.r) mines.splice(i, 1); }
    epFx.push({ kind: 'pin', x: P.x, y: P.y, r: P.r, t0: time, dur: 0.5 });
    light(P.x, P.y, 40, 0.3, 0.6); hudDirty = true; snd('ufo');          // SOUND: a portal collapsing: the hum sucked away to nothing
  }
  // every tick of a flight (14-update.js), after the shots have moved
  function empPortalStep() {
    for (let i = 0; i < shots.length; i++) {                              // the EMP shell charges up as it leaves the barrel, and crackles as it flies
      const s = shots[i]; if (s.w.id !== 'emp') continue;
      if (!s.empOn) { s.empOn = true; snd('empcharge'); light(s.x, s.y, 24, 0.2, 0.7); }   // SOUND: an EMP charge-up: a rising electric whine at firing
      if ((tickN & 3) === 0 && sparks.length < 900) sparks.push({ x: s.x + (vrnd() - 0.5) * 4, y: s.y + (vrnd() - 0.5) * 4, vx: (vrnd() - 0.5) * 40, vy: (vrnd() - 0.5) * 40, life: 0.18, col: EMP_COL[(tickN >> 2) & 3], g: 0 });
    }
    for (let i = portals.length - 1; i >= 0; i--) {
      const P = portals[i]; if (P.g !== G) { portals.splice(i, 1); continue; }   // a new field: a match quit mid-flight
      P.t += DT;
      if (!P.shot && P.t >= 0.55) {                                       // the second charge leaps out, steeply, at a power of its own
        const a = (45 + rnd() * 90) * Math.PI / 180, v = speedOf(25 + rnd() * 75) * Math.sqrt(GRAV / 120),   // scaled to gravity, or on the Moon it would always sail off the map
           c = DM.cos(a), sn = DM.sin(a);
        let d0 = P.r + 3;
        for (let d = P.r + 3; d <= P.r + 24; d++) { const qx = P.x + c * d, qy = P.y - sn * d; if (!solid(cell(Math.floor(qx), Math.floor(qy))) && !hitsTank(qx, qy, null)) { d0 = d; break; } }   // clear of the ground and of the tanks it carries
        P.shot = { x: P.x + c * d0, y: P.y - sn * d0, vx: c * v, vy: -sn * v, w: PORTAL_OUT, own: P.own, t: 0, wet: false, kid: true, pp: P };
        shots.push(P.shot); snd('fire');
        for (let k = 0; k < 12; k++) sparks.push({ x: P.shot.x, y: P.shot.y, vx: c * (30 + vrnd() * 60) + (vrnd() - 0.5) * 40, vy: -sn * (30 + vrnd() * 60) + (vrnd() - 0.5) * 40, life: 0.3 + vrnd() * 0.2, col: PORTAL_COL[2 + (k % 3)], g: 0.2 });
      } else if (P.shot && shots.indexOf(P.shot) < 0) {                   // gone without coming down: off the field, or shot out of the air
        const s = P.shot; if (s.x < 0 || s.x >= W || s.y >= H || s.t > 70) portalLost(P, s); else portalArrive(P, s.x, s.y);
      } else if ((tickN % 40) === 0) snd('ufo');                           // SOUND: the portal's hum while it stays open
    }
  }
  // drawn with the shells (16-drawing.js)
  function drawEmpPortal() {
    const R = Math.random;                                                // looks only: off the shared dice
    for (let i = 0; i < portals.length; i++) { const P = portals[i]; portalRing(P.x - camXi, P.y - camYi, P.r * Math.min(1, P.t / 0.2), time * 5, 1); }
    for (let i = epFx.length - 1; i >= 0; i--) {
      const f = epFx[i], p = (time - f.t0) / f.dur; if (p >= 1 || p < 0) { epFx.splice(i, 1); continue; }
      const x = f.x - camXi, y = f.y - camYi;
      if (f.kind === 'pin') portalRing(x, y, f.r * (1 - p), time * 9, 1 - p);
      else if (f.kind === 'pout') { portalRing(x, y, f.r * Math.min(1, p / 0.15) * (p > 0.6 ? 1 - (p - 0.6) / 0.4 : 1), -time * 6, 1); if (p < 0.2) disc(x, y, f.r * 0.6 * (1 - p / 0.2), '#ffffff', 1); }
      else if (f.kind === 'pz') {                                         // a charged cloud off a plasma blast: a violet puff drifting out, current crawling over it
        const age = time - f.t0, X = x + f.vx * age, Y = y + f.vy * age, rr = f.r * (0.6 + p * 0.8);
        cx.globalAlpha = 0.42 * (1 - p); cx.fillStyle = '#7a5fe0';
        for (let k = 0; k < 5; k++) { const q = f.s + k * 1.9, d = rr * 0.5, w2 = Math.max(2, Math.round(rr * (0.7 + (k & 1) * 0.3))); cx.fillRect(Math.round(X + Math.cos(q) * d - w2 / 2), Math.round(Y + Math.sin(q) * d - w2 / 2), w2, w2); }
        cx.globalAlpha = 1;
        if (p < 0.85) for (let k = 0; k < 2; k++) if (R() < 0.7) empArc(X + (R() - 0.5) * rr, Y + (R() - 0.5) * rr, R() * 6.283, rr * (0.8 + R() * 1.2), k ? '#ffffff' : '#4ff0ff');
      }
      else {                                                              // the EMP: a ring snapping out, arcs crackling inside it
        const rr = f.r * Math.min(1, p / 0.12), n = Math.ceil(rr * 6.283);
        if (p < 0.12) disc(x, y, rr * 0.8, '#ffffff', 1); else if (p < 0.35) disc(x, y, rr, '#8ad4ff', 3);   // the flash, then a faint charged haze
        const th = p < 0.3 ? 2 : 1;
        for (let k = 0; k < n; k++) { if (p > 0.5 && (k & 1)) continue; const a = k / n * 6.283, j = R() < 0.3 ? 1 : 0; cx.fillStyle = EMP_COL[(k + tickN) & 3]; cx.fillRect(Math.round(x + Math.cos(a) * (rr + j)), Math.round(y + Math.sin(a) * (rr + j)), th, th); }
        if (p < 0.6) for (let k = 0; k < 4; k++) empArc(x, y, R() * 6.283, rr * (0.5 + R() * 0.5), k & 1 ? '#ffffff' : '#8ad4ff');
      }
    }
  }
  function portalRing(x, y, r, spin, a) {                                 // a swirl: a dark heart, two spiral arms and a bright rim
    if (r < 1) return; cx.globalAlpha = a;
    disc(x, y, r * 0.8, PORTAL_COL[0], 1);
    for (let arm = 0; arm < 2; arm++) for (let d = 2; d < r; d += 1.5) { const q = spin + arm * Math.PI + d * 0.35; cx.fillStyle = PORTAL_COL[d < r * 0.4 ? 4 : 2]; cx.fillRect(Math.round(x + Math.cos(q) * d), Math.round(y + Math.sin(q) * d), 1, 1); }
    const n = Math.ceil(r * 6.283); for (let k = 0; k < n; k++) { const q = k / n * 6.283; if (((k + (spin * 3 | 0)) & 3) === 0) continue; cx.fillStyle = PORTAL_COL[(k >> 2) & 1 ? 3 : 2]; cx.fillRect(Math.round(x + Math.cos(q) * r), Math.round(y + Math.sin(q) * r), 1, 1); }
    cx.globalAlpha = 1;
  }
  function empArc(x, y, a, len, col) {                                    // a jagged bolt from x, y outward
    let px = x, py = y; cx.fillStyle = col; const c = Math.cos(a), s = Math.sin(a), R = Math.random;
    for (let d = 0; d < len; d += 2) { px += c * 2 + (R() - 0.5) * 2.4; py += s * 2 + (R() - 0.5) * 2.4; cx.fillRect(Math.round(px), Math.round(py), 1, 1); }
  }
  function empMark(t, x, y) {                                             // a tank knocked offline: sparks crawling over its hull (x, y: on screen)
    if (!t.emp) return; const R = Math.random, hh = KINDS[t.kind || 0].hh * 2;
    for (let k = 0; k < 4; k++) if (R() < 0.75) empArc(x - 13 + R() * 26, y - 1 - R() * hh, R() * 6.283, 4 + R() * 6, k & 1 ? '#8ad4ff' : '#ffffff');
    const gy = y - hh - 14, on = ((time * 4) | 0) & 1;                    // a lightning glyph over it, blinking
    cx.fillStyle = '#141226'; cx.fillRect(x - 3, gy - 1, 7, 10);
    cx.fillStyle = on ? '#ffffff' : '#8ad4ff'; cx.fillRect(x, gy, 3, 1); cx.fillRect(x - 1, gy + 1, 3, 1); cx.fillRect(x - 2, gy + 2, 3, 1); cx.fillRect(x - 2, gy + 3, 5, 1); cx.fillRect(x, gy + 4, 2, 1); cx.fillRect(x - 1, gy + 5, 2, 1); cx.fillRect(x - 1, gy + 6, 1, 2);
  }
