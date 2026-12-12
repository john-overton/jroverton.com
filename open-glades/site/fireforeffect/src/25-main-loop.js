  // ---------- main loop ----------
  // Online the game never stops for one player: the pause card is this device's own and the battle carries on under it, and a
  // device that has fallen behind (a slow phone, a tab that was hidden) plays the shot out without drawing until it has caught up.
  let last = 0, acc = 0, testHold = false, bgLast = 0;                    // testHold: a test driving step() itself
  function frame(now) {
    requestAnimationFrame(frame);
    layoutCheck();
    if (AU && AU.music) AU.music(state === 'menu' ? 'menu' : state === 'shop' || state === 'util' ? 'shop' : null);
    const dt = Math.min(0.1, (now - last) / 1000 || 0); last = now; bgLast = performance.now();
    const w = watching(); if (w !== watch) { watch = w; hudDirty = true; }
    const run = (!paused || NET.on) && !testHold, sp = watch ? fast : flySpeed(run ? dt : 0);
    if (run) {
      acc += dt * sp; let n = 0; const t0 = performance.now(); while (acc >= DT && n < 3 * sp && (n < 3 || performance.now() - t0 < (sp > 1 ? 30 : 14))) { step(); acc -= DT; n++; } if (acc > DT) acc = 0;
      while (NET.on && netBehind() && performance.now() - t0 < 40) step();   // behind the others: catch up, drawing nothing in between
    }
    draw(); drawHud(); drawSays(paused || state === 'menu' || state === 'shop' || state === 'util' || state === 'over' ? 0 : dt * sp);
  }
  // a hidden tab gets no animation frames: online it keeps time on a timer instead (browsers slow timers down there, so it steps
  // as many ticks as the clock says it owes), and never draws
  setInterval(function () {
    const now = performance.now(), gap = (now - bgLast) / 1000; if (!document.hidden || !NET.on || testHold) { if (document.hidden) bgLast = now; return; }
    bgLast = now; let n = Math.min(3600, Math.round(gap / DT * flySpeed(gap))); while (n-- > 0 && performance.now() - now < 1000) step();   // (at the flight speed, as a tab in view would)
    while (netBehind() && performance.now() - now < 80) step();
  }, 250);

  // start-up: the loading card shows over a freshly rolled scene while the sounds and fonts come in, then the menu takes over
  let booting = true;
  function booted() { if (!booting) return; booting = false; if (!el('card-load').hidden) show('menu'); }
  function bootBar(done, total) { const pc = Math.round(100 * done / total); el('load-fill').style.width = pc + '%'; el('load-text').textContent = 'LOADING ' + pc + '%'; el('load-bar').setAttribute('aria-valuenow', pc); }
  layout(); menuScene(); drawSetup(); show('load'); snapCam();
  {
    let done = 0, total = 1;                                        // one step for the fonts, then one per sound file
    // everything is checked in before the menu shows: every sound, the fonts, and each picture asked for so far
    const artWait = function () { if (!booting) return; if (ART.got + ART.lost >= ART.asked) booted(); else { el('load-text').textContent = 'LOADING ART ' + ART.got + ' / ' + ART.asked; setTimeout(artWait, 150); } };
    const step = function () { done++; bootBar(done, total); if (done >= total) artWait(); };
    if (AU && AU.preload) total += AU.preload(step);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(step, step); else step();
    setTimeout(booted, 60000);                                      // a very slow connection gets the menu anyway; the rest keeps loading behind it
  }
  { const jm = /[?&]join=([0-9a-fA-F]{6})/.exec(location.search); if (jm) { el('join-code').value = jm[1].toUpperCase(); netOpen({ t: 'join', code: jm[1].toUpperCase() }); } }
  requestAnimationFrame(frame);
  if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(function () { /* offline play is optional */ });

  // test hook
  window.FFE = {
    get state() { return state; }, set state(v) { state = v; }, get busy() { return { shots: shots.length, cooks: cooks.length, salvos: salvos.length, bullets: bullets.length, strikes: strikes.length, planes: planes.length, balls: balls.length, digs: digs.length, portals: portals.length, dfRays: dfRays.length, sfw: sfw.length, elec: elecBusy(), fw: fwBusy(), water: waterBusy(), shocks: shocks.length, vol: volBusy() }; }, get tanks() { return tanks; }, get cur() { return cur; }, get wind() { return wind; }, set wind(v) { wind = v; },
    get moves() { return moves; }, get fireN() { return fireN; }, get bullets() { return bullets; }, get mines() { return mines; }, get strikes() { return strikes; }, get planes() { return planes; }, get balls() { return balls; }, get grains() { return grains; }, get shots() { return shots; }, get W() { return W; }, H: H, get G() { return G; },
    get view() { return { S: S, VW: VW, VH: VH, camX: camX, camY: camY, zoom: zEff, want: zoom, k: pxK(), vx: vx, vy: vy, hold: camHold }; }, camMove: camMove, stepOnce: step, drawOnce: draw,
    get art() { return ART; }, get net() { return NET; }, get rng() { return rngS; }, set rng(v) { rngS = v | 0; }, snapMake: snapMake, snapLoad: snapLoad, simHash: simHash, goRun: goRun, netGo: netGo, get goReq() { return goReq; }, set goReq(v) { goReq = v; }, get ai() { return ai; }, set ai(v) { ai = v; }, set cur(v) { cur = v; }, get stT() { return stT; }, netInbox: netInbox, envRole: envRole, get time() { return time; }, set tickN(v) { tickN = v; }, get sparks() { return sparks; }, get smokes() { return smokes; }, get drops() { return drops; }, get geysers() { return geysers; }, get fires() { return fires; }, get shocks() { return shocks; }, get cooks() { return cooks; }, get wxT() { return wxT; }, set wxT(v) { wxT = v; }, get metT() { return metT; }, set metT(v) { metT = v; }, setCam: function (x, y, z) { vx = x; vy = y; if (z) zoom = z; camHold = true; }, spawnMeteor: spawnMeteor, layout: layout, get seats() { return seats; }, get kinds() { return kinds; }, KINDS: KINDS, netOpen: netOpen, hostStart: hostStart, get shopPl() { return shopPl; }, get utilPl() { return utilPl; }, utilNext: utilNext, utilPick: utilPick, get mini() { return mini; }, setMini: setMini, PV: PV,
    get says() { return says; }, get pot() { return pot; }, get vol() { return vol; }, get paused() { return paused; }, get tickN() { return tickN; }, set hold(v) { testHold = !!v; }, redraw: function () { hudDirty = true; drawHud(); }, get salvos() { return salvos; }, get digs() { return digs; }, get sfw() { return sfw; }, get storms() { return storms; },
    start: start, startGame: startGame, shopNext: shopNext, nextRound: nextRound, get players() { return players; }, get round() { return round; }, get sides() { return sides; }, get setup() { return setup; }, useItem: useItem, item: item, moveTank: moveTank, plan: plan, simShot: simShot, step: step, WEAPONS: WEAPONS, ITEMS: ITEMS, get final() { return final; },
    fire: fire, burst: burst, get env() { return ENV; }, get opts() { return opts; }, get wall() { return WALL; }, get grav() { return GRAV; }, lightning: lightning, get meteors() { return meteors; }, get ufos() { return ufos; }, get lum() { return lum; }, get lights() { return lights; }, get fx() { return { sparks: sparks.length, smokes: smokes.length, lights: lights.length, show: fsN, racks: fsRacks.length, showOn: !!fsShow }; }, tick: tick, step: step, WEAPONS: WEAPONS, simShot: simShot,
    seeThru: seeThru, scrHid: scrHid, scrIn: scrIn, scrMarkX: scrMarkX, camTarget: camTarget, volSees: function (t) { return vol ? volSees(t) : null; }, get screens() { return screens; }, get racks() { return fsRacks; }, get camXi() { return camXi; }, get camYi() { return camYi; },
    count: function () { const n = [0, 0, 0, 0, 0, 0, 0, 0]; for (let i = 0; i < G.length; i++) n[G[i] & 7]++; return n; }
  };
})();
