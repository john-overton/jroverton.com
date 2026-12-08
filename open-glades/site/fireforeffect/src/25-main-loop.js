  // ---------- main loop ----------
  let last = 0, acc = 0, testHold = false;                                // testHold: a test driving step() itself
  function frame(now) {
    requestAnimationFrame(frame);
    layoutCheck();
    if (AU && AU.music) AU.music(state === 'menu' ? 'menu' : state === 'shop' ? 'shop' : null);
    const dt = Math.min(0.1, (now - last) / 1000 || 0); last = now;
    const w = watching(); if (w !== watch) { watch = w; hudDirty = true; }
    const sp = watch ? fast : flySpeed(paused || testHold ? 0 : dt);
    if (!paused && !testHold) { acc += dt * sp; let n = 0; const t0 = performance.now(); while (acc >= DT && n < 3 * sp && (n < 3 || performance.now() - t0 < (sp > 1 ? 30 : 14))) { step(); acc -= DT; n++; } if (acc > DT) acc = 0; }
    draw(); drawHud(); drawSays(paused || state === 'menu' || state === 'shop' || state === 'over' ? 0 : dt * sp);
  }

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
    get state() { return state; }, get tanks() { return tanks; }, get cur() { return cur; }, get wind() { return wind; }, set wind(v) { wind = v; },
    get moves() { return moves; }, get fireN() { return fireN; }, get bullets() { return bullets; }, get mines() { return mines; }, get strikes() { return strikes; }, get planes() { return planes; }, get balls() { return balls; }, get grains() { return grains; }, get shots() { return shots; }, get W() { return W; }, H: H, get G() { return G; },
    get view() { return { S: S, VW: VW, VH: VH, camX: camX, camY: camY, zoom: zEff, want: zoom, k: pxK(), vx: vx, vy: vy, hold: camHold }; }, camMove: camMove, stepOnce: step, drawOnce: draw,
    get art() { return ART; }, get net() { return NET; }, get seats() { return seats; }, get kinds() { return kinds; }, KINDS: KINDS, netOpen: netOpen, hostStart: hostStart, get shopPl() { return shopPl; },
    get says() { return says; }, get pot() { return pot; }, get vol() { return vol; }, get paused() { return paused; }, get tickN() { return tickN; }, set hold(v) { testHold = !!v; }, redraw: function () { hudDirty = true; drawHud(); }, get salvos() { return salvos; }, get digs() { return digs; }, get sfw() { return sfw; }, get storms() { return storms; },
    start: start, startGame: startGame, shopNext: shopNext, nextRound: nextRound, get players() { return players; }, get round() { return round; }, get sides() { return sides; }, get setup() { return setup; }, useItem: useItem, item: item, moveTank: moveTank, plan: plan, simShot: simShot, step: step, WEAPONS: WEAPONS, ITEMS: ITEMS, get final() { return final; },
    fire: fire, burst: burst, get env() { return ENV; }, get opts() { return opts; }, get wall() { return WALL; }, get grav() { return GRAV; }, lightning: lightning, get meteors() { return meteors; }, get ufos() { return ufos; }, get lum() { return lum; }, get lights() { return lights; }, get fx() { return { sparks: sparks.length, smokes: smokes.length, lights: lights.length, show: fsN, racks: fsRacks.length, showOn: !!fsShow }; }, tick: tick, step: step, WEAPONS: WEAPONS, simShot: simShot,
    count: function () { const n = [0, 0, 0, 0, 0, 0, 0, 0]; for (let i = 0; i < G.length; i++) n[G[i] & 7]++; return n; }
  };
})();
