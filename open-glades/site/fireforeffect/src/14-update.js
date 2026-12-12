  // ---------- update ----------
  const held = {};
  function nudge(k, n) {
    if (state !== 'aim' || paused) return; const t = tanks[cur]; if (locked(t)) return;
    if (k === 'ml' || k === 'mr') { moveTank(t, k === 'ml' ? -1 : 1); return; }
    if (k === 'al') t.a = clamp(t.a + n, 0, 180); else if (k === 'ar') t.a = clamp(t.a - n, 0, 180);
    else if (k === 'pu') t.p = clamp(t.p + n, 5, 100); else if (k === 'pd') t.p = clamp(t.p - n, 5, 100);
    hudDirty = true; snd('tick');
  }
  function cycleWeapon(d) {
    if (state !== 'aim' || paused) return; const t = tanks[cur]; if (locked(t)) return;
    for (let k = 0; k < WEAPONS.length; k++) { t.w = (t.w + d + WEAPONS.length) % WEAPONS.length; if (t.ammo[t.w] > 0) break; }
    hudDirty = true; snd('weapon');
  }
  let eagleT = 12;
  const CALLS = { mountain: ['eagle', 20, 25], beach: ['gull', 7, 18], desert: ['cicada', 12, 20, true], 'city-day': ['horn', 6, 16], 'city-night': ['horn', 9, 22] };   // bed -> a call heard over it now and then: [sound, shortest gap, spread, by day only]
  function step() {
    if (NET.on) netInbox();                                               // what has come in for the battle: syncs, shot starts, the host's weather (21-online-play.js)
    if (state === 'shop' || state === 'util') { if (NET.on) netTick(); return; }   // the new field waits under the shop and the utility phase: nothing on it moves, no weather, no clock, no dice
    if (goReq) goRun();                                                   // a shot decided here starts now, at the top of a step, as it does everywhere else
    if (NET.inShot && !NET.dp) NET.tk++;
    time += DT; if (vol) blame = null;                                    // a volley: each thing that does damage says whose it is (08b-volley.js)
    if (CALLS[ambSet]) { eagleT -= DT; if (eagleT <= 0) { const c = CALLS[ambSet]; eagleT = c[1] + vrnd() * c[2]; if (!c[3] || ENV.time !== 'night') snd(c[0]); } }   // sound only, so it stays off the shared dice
    for (const k in held) { const h = held[k]; h.t += DT; if (h.t > 0.28) { h.acc += DT * (h.t > 1.2 ? 60 : 28); while (h.acc >= 1) { h.acc--; nudge(k, 1); } } }
    tick();
    if (ENV.b.city) { if (tickN % 4 === 0) cityStand(); if (tickN % 12 === 0) cityLights(); }
    updateGrains();
    const falling = updateTanks();
    for (let i = sparks.length - 1; i >= 0; i--) {
      const p = sparks[i]; p.life -= DT; if (p.life <= 0) { sparks.splice(i, 1); continue; }
      p.vy += GRAV * p.g * DT; const nx = p.x + p.vx * DT, ny = p.y + p.vy * DT;
      if (p.hot && ny >= 0 && solid(cell(nx | 0, ny | 0))) { p.vy *= -0.35; p.vx *= 0.5; p.life *= 0.7; } else { p.x = nx; p.y = ny; }
    }
    for (let i = smokes.length - 1; i >= 0; i--) {
      const m = smokes[i]; if (m.wait > 0) { m.wait -= DT; continue; }
      m.life -= DT; if (m.life <= 0) { smokes.splice(i, 1); continue; }
      m.vx += (wind * 2.2 - m.vx) * DT * 1.2; m.vy += ((m.hang ? -1.5 : -13) - m.vy) * DT * 1.8; m.x += m.vx * DT; m.y += m.vy * DT;
    }
    for (let i = beams.length - 1; i >= 0; i--) { beams[i].t += DT; if (beams[i].t > 0.35) beams.splice(i, 1); }
    if (AU) AU.burn(fireN);
    for (let i = lights.length - 1; i >= 0; i--) { lights[i].t += DT; if (lights[i].t >= lights[i].dur) lights.splice(i, 1); }
    for (let i = booms.length - 1; i >= 0; i--) { booms[i].t += DT; if (booms[i].t > (booms[i].dur || 0.55)) { booms.splice(i, 1); continue; }
      const b = booms[i]; if (b.kind !== 'nuke') continue;
      const q = b.t / (b.dur * 0.6); if (q >= 1 || (tickN & 1)) continue;
      const ring = b.r * (0.6 + 2.8 * q);
      for (let sd = -1; sd <= 1; sd += 2) {
        const gx = Math.round(b.x + sd * ring); if (gx < 2 || gx >= W - 2) continue;
        const gy = groundAt(gx); if (Math.abs(gy - b.y) > ring * 0.9 + 30) continue;
        puff(gx, gy - 2, 2 + vrnd() * 3, 0.5 + vrnd() * 0.6, sd * (30 + vrnd() * 30), -6 - vrnd() * 10, 0, vrnd() < 0.5 ? '#b89a78' : '#8a7460');
        for (let k = 0; k < 2; k++) sparks.push({ x: gx, y: gy - 1, vx: sd * (40 + vrnd() * 60), vy: -20 - vrnd() * 50, life: 0.3 + vrnd() * 0.4, col: '#c9a070', g: 1 });
      }
      shake = Math.max(shake, 3 * (1 - q));
    }
    for (let i = floats.length - 1; i >= 0; i--) { floats[i].t += DT; if (floats[i].t > 1.3) floats.splice(i, 1); }
    for (let i = 0; i < clouds.length; i++) { const c = clouds[i]; c.x += (wind * 0.5 + 0.6) * c.k * DT; if (c.x > SW + 10) c.x = -c.c.width; if (c.x < -c.c.width - 10) c.x = SW; }
    if (shake > 0) shake = Math.max(0, shake - DT * 22);
    if (bannerT > 0) { bannerT -= DT; if (bannerT <= 0) { el('banner').classList.remove('on'); hudDirty = true; } }
    updateWeather();
    waterStep();                                                          // geysers, thunder clouds, drops of water in the air, molten cheese (10b-water.js)
    if (NET.on) netTick();
    if (state === 'aim' && !goReq && (!NET.on || netCur())) for (let i = 0; i < tanks.length; i++) if (tanks[i].alive && tanks[i].hp <= 0) { goReq = { k: 'mid' }; closePicker(); break; }   // weather or a mine got someone mid-turn: everyone plays out the settle from here (goRun)
    if (state === 'aim' && ai && !goReq) updateAI();
    if (state === 'aim' && vol) volStep();
    else if (state === 'aim' && turnClk >= 0 && (!paused || NET.on) && !goReq) seqClockStep();  // SEQUENTIAL with the FIRE CLOCK on                                // a volley being planned (08b-volley.js)
    updateMines();
    if (screens.length) scrStep();                                        // smoke screens spreading (12d-smoke.js)
    for (let i = cones.length - 1; i >= 0; i--) { cones[i].t += DT; if (cones[i].t > 0.32) cones.splice(i, 1); }
    if (shocks.length) updateShocks();
    if (fwStars.length || fwFl.length || fwFade > 0 || fws.length || state === 'flight') fwTick();   // fireworks: the stars of the breaks, trails, the finale's tubes (09d-fireworks.js)
    if (fsShow || fsN || fsRacks.length || fsSmoke.length) showStep();   // the FIREWORKS SHOW: in the background, holding nothing up (09e-fireworks-show.js)
    if (eRods.length || eNets.length || shots.length) elecStep();         // lightning rods and shock nets at work, the canisters crackling (11d-electric.js)
    if (state === 'flight') { if (vol && vol.ph === 'fire') volStep(); updateCooks(); updateSalvo(); dfStep(); updateShots(); updateBullets(); updateStrikes(); if (digs.length) updateDigs(); if (shots.length || portals.length) empPortalStep();if (sfw.length) updateSfw(); if (!salvos.length && !volBusy() && !cooks.length && !shocks.length && !shots.length && !bullets.length && !strikes.length && !planes.length && !balls.length && !digs.length && !portals.length &&!dfRays.length && !sfw.length && !elecBusy() && !fwBusy() &&!waterBusy()) { state = 'settle'; stT = 0; quiet = 0; if (AU) AU.whistle(null); } }
    else if (state === 'settle') {
      stT += DT; quiet = moves < (ENV.weather === 'rain' || ENV.weather === 'storm' ? 110 : 24) ? quiet + 1 : 0;   // mud oozes for a long while; a trickle does not hold up the next shot
      let fused = false; for (let i = 0; i < mines.length; i++) if (mines[i].fuse >= 0) fused = true;
      const calm = !falling && !fused;   // only what decides the turn: tanks at rest and no mine about to go off. Debris, smoke, water and fire carry on into the next turn.
      // Every device plays the settle the same way, cook-offs and all, up to the point where what comes next is decided (netDP). That is
      // the authority's alone: anyone watching someone else's turn waits there to be told how it ended (the sync).
      if (calm && stT > 0.9 && !(NET.on && NET.dp && NET.inShot)) {
        const kd = meltTurn() ? -1 : killDead();                          // molten cheese burns whoever sits in it first (meltTurn, 10b-water.js)
        if (kd === -1) stT = 0.4; else if (kd) { stT = kd === 1 ? 0.45 : 0.15; quiet = 0; }
        else { netDP(); if (NET.on && (NET.inShot || !netCur())) { /* the authority's word on what comes next is awaited (its sync) */ } else if (again && (vol || tanks[cur].alive) && sidesAlive() > 1) { again = false; payPot(); if (vol) volResume(); else beginTurn(cur); } else { again = false; nextTurn(); } }
      }
    }
    followCam();
  }

