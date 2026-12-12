  // ---------- explosions and terrain edits ----------
  function throwGrain(x, y, c, cx0, cy0, power, sz) {
    if (grains.length > (SOFT ? 1700 : 700)) return;
    const dx = x - cx0, dy = y - cy0, d = Math.sqrt(dx * dx + dy * dy) || 1, v = power * (0.5 + rnd() * 0.8);
    grains.push({ x: x, y: y, vx: dx / d * v + (rnd() - 0.5) * 30, vy: dy / d * v - 50 - rnd() * 50, c: c, sz: sz || 0 });
  }
  const scaledW = new Map(); let scaledK = 1;
  const DMG_SCALE = { '0.5': 0.75, '1': 1, '2': 1.25, '5': 1.5 };          // WEAPON SCALE setting -> damage multiplier (the menu shows these)
  function scaleW(w) {                                                    // WEAPON SCALE: blast size follows the setting, damage rises far more gently
    const k = +opts.scale || 1; if (k === 1 || !w.r) return w;
    if (k !== scaledK) { scaledW.clear(); scaledK = k; }
    let v = scaledW.get(w); if (!v) { v = Object.create(w); v.r = Math.max(2, Math.round(w.r * k)); if (w.dmg) v.dmg = w.dmg * (DMG_SCALE[k] || (k < 1 ? 0.75 : Math.min(1.5, k))); scaledW.set(w, v); }
    return v;
  }
  function burst(x, y, w, s) {
    x = Math.round(x); y = Math.round(y); w = scaleW(w); if (vol && s) blame = cred(s);   // a volley: whoever's shot this is gets the credit (08b-volley.js)
    shAt(x, y, w, s || null);   // which tank it struck, for the shields (12c-shields.js)
    if (state === 'flight' && hits.length < 80) hits.push(x, y);          // the camera keeps every place a shell came down in view
    if (ENV.b.station && (solid(cell(x, y)) || solid(cell(x, y + 3)) || solid(cell(x - 3, y)) || solid(cell(x + 3, y)))) snd('clink');
    if (w.air2) { airBurst(x, y, w, s); return; }                        // the laser guided bomb's marker (10c-air.js)
    if (w.tracer) { for (let k = 0; k < 6; k++) sparks.push({ x: x, y: y, vx: (vrnd() - 0.5) * 30, vy: -10 - vrnd() * 30, life: 0.4, col: '#fff3c4', g: 0.6 }); snd('ping'); if (s && s.own) { s.own.beacon = { x: x, y: y, spent: false }; light(x, y, 30, 0.4); } return; }
    if (w.call) {                                                         // a marker: something much worse is on its way
      const col = w.call === 'broken' ? '#b06bff' : w.call === 'air' || w.call === 'ac130' ? '#e0524a' : w.call === 'rod' ? '#ffe14f' : '#4ff0ff';
      strikes.push({ kind: w.call, x: clamp(x, 20, W - 20), y: y, dir: s && s.dir ? s.dir : 1, t: 0, own: s ? s.own : null });
      for (let k = 0; k < 16; k++) puff(x + (vrnd() - 0.5) * 6, y - 2, 2 + vrnd() * 2.5, 1.2 + vrnd() * 1.6, (vrnd() - 0.5) * 8, -12 - vrnd() * 10, k * 0.07, col);
      snd('canister'); return;
    }
    if (w.skeet) { sfwLand(x, y, w, s); return; }                        // the cluster bomb: a canister of skeets goes up from here (09c-mirv-cluster)
    if (w.fwk) { fwBurst(x, y, w, s); return; }                          // fireworks: candle balls, shower bomblets, sprays and shock balls, the finale's canister (09d-fireworks.js)
    if (w.dk) { digLand(x, y, w, s); return; }                          // a digging tool: it works on from here (11b-diggers.js)
    if (w.elec) { elecBurst(x, y, w, s); return; }                        // lightning rod, shock net, shock bomb (11d-electric.js)
    if (w.emp) { empBurst(x, y, w, s); return; }                          // a pulse, not a blast: knocks tanks offline (11c-emp-portal.js)
    if (w.portal) { portalBurst(x, y, w, s); return; }                    // opens a portal, or brings one out here (11c-emp-portal.js)
    if (w.evap) { evaporate(x, y, w); return; }                           // the evaporator: water to steam, nothing else touched (10b-water.js)
    if (w.geyser || w.storm) { waterBurst(x, y, w, s); return; }          // a geyser, or a storm opened early by striking something (10b-water.js)
    if (w.kin) { sabotHit(x, y, w, s); return; }                          // a sabot: the dart strikes, no blast (11e-frag-sabot.js)
    blast(x, y, w);
    if (w.frag) fragBurst(x, y, w, s);                                    // a frag shell: shrapnel out of the blast (11e-frag-sabot.js)
    const own = s ? s.own : null, dir = s && s.dir ? s.dir : 1;
    if (w.scatter) { const sp = w.disco ? 1.5 : 1; for (let k = 0; k < w.scatter; k++) shots.push({ x: x, y: y - w.r - 2, vx: (rnd() - 0.5) * 170 * sp, vy: (-70 - rnd() * 95) * (w.disco ? 1.25 : 1), w: w.disco ? DISCO : BOMBLET, own: own, t: 1, kid: true, wet: false, hue: k }); if (!w.disco) snd('split'); }
    if (w.ball) { balls.push({ x: x, y: y - w.r, y0: y - w.r, t: 0, left: w.ball, next: 0, top: 200, own: own }); snd('discoriff'); }
    if (w.hops && s && (s.hop || 0) < w.hops) { shots.push({ x: x, y: y - w.r - 3, vx: dir * 54, vy: -102, w: w, own: own, t: 1, kid: true, wet: false, hop: (s.hop || 0) + 1 }); snd('skip'); }
    if (w.napalm) {
      const r = w.napalm;
      for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) { const px = x + dx, py = y + dy; if (dx * dx + dy * dy > r * r || px < 0 || px >= W || py < 0 || py >= H - FLOOR) continue; if (G[py * W + px] === 0) G[py * W + px] = FIRE | 7 << 3; }
      for (let k = 0; k < 70; k++) throwGrain(x + (rnd() - 0.5) * 6, y - 2 - rnd() * 4, FIRE | 7 << 3, x, y + 8, 75);
      snd('ignite'); fires.push({ x: x, y: y, own: s ? cred(s) : blame }); if (fires.length > 40) fires.shift();   // whose fire it is, for a volley's credit (fireOwner)
    }
  }
  // Nuclear weapons burst in the air. They leave the ground where it is (scorched), and do their work with
  // heat and a pressure wave: a long, bright flash, a slow fireball, a shock ring racing outward, a mushroom cloud.
  function nukeBlast(x, y, w) {
    const r = w.r, big = w.nuke, R = Math.round(r * 1.6), gy = groundAt(x, y);
    for (let dy = -R; dy <= R; dy++) for (let dx = -R; dx <= R; dx++) {
      const px = x + dx, py = y + dy; if (dx * dx + dy * dy > R * R || px < 0 || px >= W || py < 3 || py >= H - FLOOR) continue;
      const i = py * W + px, m = G[i] & 7; if (m !== DIRT && m !== LOOSE && m !== MUD) continue;
      if ((G[i - W] === 0 || G[i - 2 * W] === 0 || G[i - 3 * W] === 0) && rnd() < 0.85) G[i] = (m === MUD ? DIRT : m) | SCORCH << 3;
    }
    booms.push({ x: x, y: y, r: r, t: 0, kind: 'nuke', dur: 1.5 + big * 0.5, big: big });
    if (ENV.b.city) cityNuke(x, y, r, 1.5 + big * 0.5);
    for (let k = 0; k < r * 4; k++) { const a = vrnd() * 6.283, v = 30 + vrnd() * r * 7; ember(x, y, DM.cos(a) * v, DM.sin(a) * v - 20, 0.5 + vrnd() * vrnd() * 2); }
    const stem = Math.max(8, gy - y);
    for (let k = 0; k < 40; k++) smoke(x + (vrnd() - 0.5) * r * 0.3, gy - vrnd() * stem, r * (0.12 + vrnd() * 0.1), 2.4 + vrnd() * 1.8, (vrnd() - 0.5) * 4, -20 - vrnd() * 14, 0.5 + vrnd() * 0.9, true);
    for (let k = 0; k < 50; k++) { const a = vrnd() * 6.283; smoke(x + DM.cos(a) * r * 0.8 * vrnd(), y - r * 0.5 + DM.sin(a) * r * 0.35, r * (0.2 + vrnd() * 0.18), 3 + vrnd() * 2, DM.cos(a) * 14, -13 - vrnd() * 7, 0.9 + vrnd() * 0.7, true); }
    light(x, y, SW * (big >= 2 ? 0.33 : big >= 1 ? 0.25 : 0.17), 1.3 + big * 0.5, 1.5); lights[lights.length - 1].pen = 26;   // lights about a third of the screen at full strength, and soaks deep into the ground
    hurt(x, y, r + 22, w.dmg); shake = Math.max(shake, 8 + big * 4); snd('nuke', big);
    if (navigator.vibrate) try { navigator.vibrate(big >= 1 ? [60, 40, 120] : 40); } catch (e) { /* not allowed */ }
  }
  function blast(x, y, w) {
    const r = w.r; shAt(x, y, w);                                         // a blast with no burst before it (lightning, a mine): energy or not, for the shields
    if (w.nuke) { nukeBlast(x, y, w); return; }
    if (w.fill) {   // dirt and water charges add material instead of taking it away
      for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
        const px = x + dx, py = y + dy; if (dx * dx + dy * dy > r * r || px < 0 || px >= W || py < 0 || py >= H - FLOOR) continue;
        if (G[py * W + px] === 0) G[py * W + px] = w.fill | (w.fill === WATER ? (px + py) & 1 : (rnd() * 5 | 0)) << 3;
      }
      booms.push({ x: x, y: y, r: r, t: 0, kind: w.fill === WATER ? 'water' : 'dirt' }); snd(w.fill === WATER ? 'water' : 'dirt');
      if (w.fill !== WATER) for (let k = 0; k < 8; k++) smoke(x + (vrnd() - 0.5) * r * 2, y + (vrnd() - 0.5) * r, 3 + vrnd() * 3, 0.7 + vrnd() * 0.6, (vrnd() - 0.5) * 20, -6 - vrnd() * 8, 0, false);
      if (w.fill === WATER) splash(x, y, 24);
      shake = Math.max(shake, 2); return;
    }
    if (w.mud) {
      for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
        const px = x + dx, py = y + dy; if (dx * dx + dy * dy > r * r || px < 0 || px >= W || py < 0 || py >= H) continue;
        const i = py * W + px, m = G[i] & 7; if (m === DIRT || m === LOOSE) G[i] = MUD | (rnd() * 4 | 0) << 3;
      }
      booms.push({ x: x, y: y, r: r, t: 0, kind: 'mud' }); snd('mud'); hurt(x, y, r, w.dmg); shake = Math.max(shake, 2); return;
    }
    const r2 = r * r, rr = r + 2, chip = w.rock ? r2 * 0.22 : -1;
    for (let dy = -rr; dy <= rr; dy++) for (let dx = -rr; dx <= rr; dx++) {
      const px = x + dx, py = y + dy, d2 = dx * dx + dy * dy; if (d2 > rr * rr || px < 0 || px >= W || py < 0 || py >= H - FLOOR) continue;
      const i = py * W + px, c = G[i], m = c & 7; if (m === AIR) continue;
      if (d2 > r2) { if ((m === DIRT || m === LOOSE) && rnd() < 0.75) G[i] = JELLO && rnd() < 0.25 ? GOO | (c & 0x38) : m | SCORCH << 3; continue; }   // jello at the crater's edge is marbled with syrup
      if (m === ROCK) { if (d2 < chip) { G[i] = 0; if (rnd() < 0.05) throwGrain(px, py, LOOSE | SCORCH << 3, x, y, r * 6); } else if (rnd() < 0.5) G[i] = ROCK | SCORCH << 3; continue; }
      G[i] = 0;
      if (JELLO && m === DIRT && d2 > r2 * 0.55 && rnd() < 0.4) { G[i] = GOO | (c & 0x38); continue; }   // the shaken jello round the hole runs down into it and pools (10b-water.js)
      if (FIRM && m !== WATER && m !== GOO) {                             // comes away in lumps, with a few crumbs
        const q = rnd();
        if (q < 0.05) throwGrain(px, py, DIRT | (c & 0x38), x, y, 34 + r * 5, 2 + (rnd() * 3 | 0)); else if (q < 0.1) throwGrain(px, py, LOOSE | (c & 0x38), x, y, 30 + r * 5);
        else if (JELLO && q < 0.2) throwGrain(px, py, GOO | (c & 0x38), x, y, 30 + r * 4);   // and jello splashes
      } else if (rnd() < (m === WATER ? 0.5 : SOFT ? 0.5 + SOFT * 0.1 : 0.14)) throwGrain(px, py, m === DIRT ? LOOSE | (c & 0x38) : c, x, y, (30 + r * 5) * (SOFT ? 0.75 : 1));   // sand and dust are thrown, not destroyed
    }
    if (w.dust) {                                                         // an excavator moves earth without a bang
      booms.push({ x: x, y: y, r: r, t: 0, kind: 'dirt' });
      for (let k = 0; k < 22; k++) { const a = vrnd() * 6.283; smoke(x + DM.cos(a) * r * vrnd(), y + DM.sin(a) * r * vrnd(), 3 + vrnd() * 4, 0.8 + vrnd() * 0.9, DM.cos(a) * 22, DM.sin(a) * 12 - 8); }
      snd('dust'); shake = Math.max(shake, 4); return;
    }
    if (w.disco) {                                                        // all colour and noise, and a real blast underneath
      const col = NEON[discoN % NEON.length];
      booms.push({ x: x, y: y, r: r, t: 0, kind: 'disco', col: col, col2: NEON[(discoN + 2) % NEON.length] });
      for (let k = 0; k < 34; k++) { const a = vrnd() * 6.283, v = 40 + vrnd() * 110; sparks.push({ x: x, y: y, vx: DM.cos(a) * v, vy: DM.sin(a) * v - 40, life: 0.4 + vrnd() * 0.8, col: NEON[(discoN + k) % NEON.length], g: 0.8 }); }
      for (let k = 0; k < 5; k++) smoke(x + (vrnd() - 0.5) * r, y - vrnd() * r * 0.5, 2 + vrnd() * 3, 0.8 + vrnd(), (vrnd() - 0.5) * 16, -10);
      light(x, y - r, 70, 0.45); snd('disco', discoN++); hurt(x, y, r, w.dmg); shake = Math.max(shake, 3); return;
    }
    booms.push({ x: x, y: y, r: r, t: 0, kind: 'fire' });
    if (ENV.b.dust || SOFT === 2) for (let k = 0; k < 6 + r; k++) { puff(x + (vrnd() - 0.5) * r * 2.4, y - vrnd() * r, 3 + vrnd() * r * 0.25, 4 + vrnd() * 5, (vrnd() - 0.5) * 30, -4 - vrnd() * 8, vrnd() * 0.3, shadeHex(ENV.b.top, 0.8 + vrnd() * 0.2)); smokes[smokes.length - 1].hang = true; }   // dust that hangs about
    for (let k = 0; k < r * 5; k++) { const a = vrnd() * 6.283, v = (30 + vrnd() * r * 9) * (k % 4 ? 1 : 1.6); ember(x, y, DM.cos(a) * v, DM.sin(a) * v - 40, 0.35 + vrnd() * vrnd() * 1.4); }
    for (let k = 0; k < r * 1.2; k++) {                                   // a rolling cloud, then a plume from the crater
      const a = vrnd() * 6.283, d = vrnd() * r * 0.8;
      smoke(x + DM.cos(a) * d, y + DM.sin(a) * d * 0.7, r * (0.22 + vrnd() * 0.28), 0.9 + vrnd() * 1.3, DM.cos(a) * (10 + vrnd() * 24), DM.sin(a) * 14 - 10 - vrnd() * 14, vrnd() * 0.12, true);
    }
    for (let k = 0; k < r * 0.6; k++) smoke(x + (vrnd() - 0.5) * r, y + r * 0.3 * vrnd(), 2 + vrnd() * r * 0.16, 1.2 + vrnd() * 1.4, (vrnd() - 0.5) * 6, -10 - vrnd() * 10, 0.35 + vrnd() * 1.6);
    { const ly = y - Math.round(r * 0.85) - 2; light(x, ly >= 0 && solid(cell(x, ly)) ? y : ly, Math.min(150, r * 6), 0.55 + r * 0.015);
      const hy = y - Math.round(r * 2.4); if (hy < 0 || !solid(cell(x, hy))) light(x, hy, Math.min(150, r * 6), 0.45 + r * 0.012, 0.8); }   // and from the rising glow above it   // lit from the top of the fireball, so it clears the crater lip
    snd(w.id ? 'boom' : 'death', r);
    hurt(x, y, r, w.dmg); shake = Math.max(shake, Math.min(9, r * 0.4));
    if (navigator.vibrate && r > 12) try { navigator.vibrate(30); } catch (e) { /* not allowed */ }
  }
  function hurt(x, y, r, dmg) {
    if (!dmg) return;
    for (let i = 0; i < mines.length; i++) { const m = mines[i], dx = m.x - x, dy = m.y - y; if (m.fuse < 0 && dx * dx + dy * dy < r * r * 1.7) m.fuse = 0.1 + rnd() * 0.2; }
    for (let i = 0; i < tanks.length; i++) {
      const t = tanks[i]; if (!t.alive) continue;
      const dx = Math.max(Math.abs(x - t.x) - 12, 0), dy = Math.max(Math.abs(y - (t.y - 6)) - 6, 0), d = Math.sqrt(dx * dx + dy * dy), reach = r * 1.45;
      if (d < reach) damage(t, dmg * (1 - d / reach) * (d < 2 ? 1.15 : 1), y, false, shHowAt(t, x, y));
    }
  }
  // srcY: where it came from (a canopy only stops what comes from above). raw: nothing soaks it (a fall).
  // how: 1 the shot itself struck this tank, 2 an energy weapon, 4 a beam; each kind of shield soaks only some of these (shSoak, 12c-shields.js)
  function damage(t, n, srcY, raw, how) {
    n = Math.round(n); if (n <= 0 || !t.alive) return;
    if (!raw && t.sh) { n = shSoak(t, n, srcY, how || 0); if (n <= 0) return; }
    { const k = +opts.hp || 1; if (k !== 1) { const q = n / k, f = Math.floor(q); n = f + (rnd() < q - f ? 1 : 0); if (n <= 0) { t.flash = 0.2; return; } } }   // TANK HEALTH: tougher or weaker tanks take a share of every hit; the odd point is a coin toss so small hits still add up
    const took = Math.min(n, t.hp);
    if (blame) { t.lastHit = blame; if (vol) t.hitN = vol.n; const P = blame.vpot || pot; if (blame !== t && blame.side !== t.side) { if (P && P.by === blame) { P.sum += took * 20; if (P.hit.indexOf(t) < 0) P.hit.push(t); } blame.threat += took / 10; } }   // vpot: the shooter's own pot in a volley
    t.hp = Math.max(0, t.hp - n); t.flash = 0.35; hudDirty = true; snd('hit', n);
    for (let i = 0; i < floats.length; i++) if (floats[i].tank === t && floats[i].t < 0.5) { floats[i].n += n; floats[i].t = Math.min(floats[i].t, 0.15); return; }
    floats.push({ x: t.x, y: t.y - 30, n: n, t: 0, col: t.team.lite, tank: t });
  }
  function splash(x, y, n) { for (let i = 0; i < n; i++) sparks.push({ x: x, y: y, vx: (vrnd() - 0.5) * 70, vy: -30 - vrnd() * 70, life: 0.4 + vrnd() * 0.4, col: i & 1 ? '#bfe6ff' : '#5fa8ec', g: 1 }); }

  function updateGrains() {
    for (let i = grains.length - 1; i >= 0; i--) {
      const g = grains[i]; g.vy += GRAV * DT;
      const n = Math.max(1, Math.ceil(Math.max(Math.abs(g.vx), Math.abs(g.vy)) * DT)); let done = false;
      for (let k = 0; k < n && !done; k++) {
        const nx = g.x + g.vx * DT / n, ny = g.y + g.vy * DT / n, ix = Math.floor(nx), iy = Math.floor(ny);
        if (ix < 0 || ix >= W || iy >= H) { done = true; break; }
        if (iy >= 0 && G[iy * W + ix] !== 0 && !((g.c & 7) !== WATER && (G[iy * W + ix] & 7) === WATER)) {
          let px = Math.floor(g.x), py = Math.floor(g.y);                // land in the last free cell
          for (let u = 0; u < 8 && py >= 0 && G[py * W + px] !== 0; u++) py--;
          if (g.sz) {                                                    // a lump sticks where it lands, corners knocked off
            const z = g.sz, x0 = px - (z >> 1);
            for (let b = 0; b < z; b++) for (let a = 0; a < z; a++) {
              if (z > 2 && (a === 0 || a === z - 1) && (b === 0 || b === z - 1) && ((px + py + a) & 1)) continue;
              const qx = x0 + a, qy = py - b; if (qx >= 0 && qx < W && qy >= 0 && G[qy * W + qx] === 0) G[qy * W + qx] = g.c;
            }
          } else
          if (py >= 0 && px >= 0 && px < W && G[py * W + px] === 0) G[py * W + px] = g.c;
          done = true; break;
        }
        g.x = nx; g.y = ny;
      }
      if (done) grains.splice(i, 1);
    }
  }

