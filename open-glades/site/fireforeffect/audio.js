/*
 * Fire for Effect — sound effects. Most are synthesised with Web Audio; the ones listed in SAMPLES
 * are recordings in sfx/, with the synthesised version as the fallback until they have loaded.
 * window.FFEAudio = { preload(onStep), unlock, sfx(name, arg), whistle(vy | null), burn(n), ambient(kind), music(name | null), set(on), get(),
 *   setVol(group, 0..100), getVol(group), preview(group) }, the groups being 'music', 'ambient' and 'game'
 */
(function () {
  'use strict';
  const AC = window.AudioContext || window.webkitAudioContext;
  const KEY = 'ffe-sfx';
  let meter = null, ctx = null, out = null, master = null, noiseBuf = null, on = true, wh = null, fr = null, am = null, amKind = null, lastTick = 0, lastSteam = 0, lastHit = 0, lastClink = 0, fxIn = null, fxLp = null, thin = false, rotor = null;
  try { on = localStorage.getItem(KEY) !== '0'; } catch (e) { /* private mode */ }
  // three levels, 0 to 100, each on its own gain (a bus): MUSIC (menu and shop), AMBIENT (weather and biome beds, and the calls heard over them)
  // and GAME (everything the fight makes). 100 is the level the game always had; the curve is squared so the slider feels even to the ear.
  // SOUND ON/OFF stays the master switch over all three. Kept on this device only.
  const VKEY = 'ffe-vol', vols = { music: 100, ambient: 100, game: 100 };
  let gameBus = null, ambBus = null, musBus = null, amIn = null, amLp = null, dest = null;   // dest: where tone(), noise() and sample() go while an AMBIENT sound is being made (null: fxIn)
  try { const v = JSON.parse(localStorage.getItem(VKEY) || 'null'); if (v) for (const g in vols) if (typeof v[g] === 'number' && v[g] >= 0 && v[g] <= 100) vols[g] = Math.round(v[g]); } catch (e) { /* private mode, or nothing kept */ }
  function curve(v) { return (v / 100) * (v / 100); }

  function boot() {
    if (ctx || !AC) return;
    ctx = new AC();
    const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 6; comp.attack.value = 0.003; comp.release.value = 0.2;
    out = ctx.createGain(); out.gain.value = on ? 0.9 : 0; out.connect(comp); comp.connect(ctx.destination); master = comp;
    // the three buses (see vols). Music goes to the compressor past out, as it always did: SOUND OFF stops it in music() instead
    gameBus = ctx.createGain(); ambBus = ctx.createGain(); musBus = ctx.createGain(); gameBus.gain.value = curve(vols.game); ambBus.gain.value = curve(vols.ambient); musBus.gain.value = curve(vols.music);
    gameBus.connect(out); ambBus.connect(out); musBus.connect(comp);
    // every sound effect goes in at fxIn, so that where there is next to no air (see thin) the whole battle can be muffled at once; beds go straight to their bus.
    // The calls heard over the beds (birds, the cheese room, a saucer) have their own pair, amIn and amLp, muffled the same way but on the AMBIENT bus
    fxIn = ctx.createGain(); fxLp = ctx.createBiquadFilter(); fxLp.type = 'lowpass'; fxLp.frequency.value = thin ? THIN_HZ : 20000; fxIn.gain.value = thin ? THIN_VOL : 1; fxIn.connect(fxLp); fxLp.connect(gameBus);
    amIn = ctx.createGain(); amLp = ctx.createBiquadFilter(); amLp.type = 'lowpass'; amLp.frequency.value = thin ? THIN_HZ : 20000; amIn.gain.value = thin ? THIN_VOL : 1; amIn.connect(amLp); amLp.connect(ambBus);
    const an = ctx.createAnalyser(); an.fftSize = 2048; comp.connect(an); const md = new Float32Array(2048);
    meter = function () { an.getFloatTimeDomainData(md); let m = 0; for (let i = 0; i < md.length; i++) m = Math.max(m, Math.abs(md[i])); return m; };
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    loadSamples();
  }
  // iPhone and iPad mute Web Audio when the ring/silent switch is on silent, because the page counts as
  // "ambient" sound. Media playback is not muted, so two things move the page into that category:
  // the Audio Session API where Safari has it, and otherwise a silent <audio> loop kept playing
  // alongside the game. Both have to start from a tap.
  const IOS = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  let keep = null;
  function silentWav() {
    const n = 4000, b = new Uint8Array(44 + n), v = new DataView(b.buffer), put = function (o, t) { for (let i = 0; i < t.length; i++) b[o + i] = t.charCodeAt(i); };
    put(0, 'RIFF'); v.setUint32(4, 36 + n, true); put(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
    v.setUint32(24, 8000, true); v.setUint32(28, 8000, true); v.setUint16(32, 1, true); v.setUint16(34, 8, true); put(36, 'data'); v.setUint32(40, n, true);
    b.fill(128, 44); return URL.createObjectURL(new Blob([b], { type: 'audio/wav' }));
  }
  function playback(want) {
    try { if (navigator.audioSession) navigator.audioSession.type = want ? 'playback' : 'auto'; } catch (e) { /* older Safari */ }
    if (!IOS) return;
    if (want) {
      if (!keep) { keep = document.createElement('audio'); keep.src = silentWav(); keep.loop = true; keep.preload = 'auto'; keep.setAttribute('playsinline', ''); keep.setAttribute('x-webkit-airplay', 'deny'); keep.disableRemotePlayback = true; }
      if (keep.paused) { const pr = keep.play(); if (pr && pr.catch) pr.catch(function () { /* needs a tap */ }); }
    } else if (keep && !keep.paused) keep.pause();
  }
  // iOS can leave a context 'interrupted' or silently dead after a call, the app switcher or a screen lock.
  // If it did not come back after the last attempt to resume it, throw it away and build a fresh one on this tap.
  let lastTry = 0;
  function unlock() {
    const now = Date.now();
    if (ctx && ctx.state !== 'running' && lastTry && now - lastTry > 400) {
      try { ctx.close(); } catch (e) { /* already closed */ }
      ctx = null; out = null; master = null; gameBus = ambBus = musBus = amIn = amLp = null; wh = null; fr = null; am = null; meter = null; rotor = null; Object.keys(tracks).forEach(function (k) { clearTimeout(tracks[k].stop); tracks[k].a.pause(); delete tracks[k]; }); mus = null;
    }
    boot();
    if (on && !document.hidden) playback(true);
    if (ctx && ctx.state !== 'running') { lastTry = now; ctx.resume().catch(function () { /* needs a gesture */ }); } else lastTry = 0;
    Object.keys(tracks).forEach(function (k) { tracks[k].blocked = false; });
    music(musWant);                // a track that was refused outside a tap gets its chance here
  }
  document.addEventListener('visibilitychange', function () { if (document.hidden) { if (keep && !keep.paused) keep.pause(); if (mus && mus.playing) mus.a.pause(); } else { if (ctx && ctx.state !== 'running') ctx.resume().catch(function () { /* next tap */ }); if (mus && mus.playing) { const p = mus.a.play(); if (p && p.catch) p.catch(function () { /* next tap */ }); } } });

  // recorded sounds: effect name -> files in sfx/ (one is picked at random each time)
  const SAMPLES = { fire: ['fire-1', 'fire-2', 'fire-3', 'fire-4', 'fire-5'], thunder: ['thunder-1', 'thunder-2'], far: ['thunder-far-1', 'thunder-far-2', 'thunder-2'], over: ['round-end'],
    clock: ['tick-1', 'tick-2'], snore: ['snore-1', 'snore-2', 'snore-3', 'snore-4'], squeak: ['squeak-1', 'squeak-2', 'squeak-3'], eagle: ['eagle-1', 'eagle-2', 'eagle-3'], gull: ['gull-1', 'gull-2', 'gull-3', 'gull-4', 'gull-5'], cicada: ['cicada-1', 'cicada-2', 'cicada-3', 'cicada-4'], horn: ['horn-1', 'horn-2', 'horn-3', 'horn-4', 'horn-5', 'horn-5'],   // the cheese board's room
    boomS: ['boom-s-1', 'boom-s-2', 'boom-s-3'], boomM: ['boom-m-1', 'boom-m-2', 'boom-m-3'], boomL: ['boom-l-1', 'boom-l-2', 'boom-l-3'], nuke: ['nuke-1', 'nuke-2'],   // weapons
    gun: ['mg-1', 'mg-2', 'mg-3', 'mg-4'], lance: ['laser-1', 'laser-2'], plasma: ['plasma-1', 'plasma-2'], ion: ['ion-1', 'ion-2'], ioncharge: ['ioncharge-1'], plane: ['plane-1', 'plane-2'], heli: ['heli-1'],
    // the newer weapons: recordings only; WPN gives each its shortest gap (s), level, and the older effect that stands in until it loads
    rocket: ['w-rocket-s-1', 'w-rocket-s-2', 'w-rocket-s-3'], shotgun: ['w-shotgun-1', 'w-shotgun-2', 'w-shotgun-3'], flechette: ['w-flechette-1', 'w-flechette-2'], blaster: ['w-blaster'], pball: ['w-plasma-ball-1', 'w-plasma-ball-2'], pop: ['w-pop-1', 'w-pop-2'], whirr: ['w-whirr-1', 'w-whirr-2', 'w-whirr-3'], slug: ['w-slug-1', 'w-slug-2', 'w-slug-3'], geyser: ['w-geyser-soda-1', 'w-geyser-soda-2', 'w-geyser-soda-3'], sizzle: ['w-sizzle-1', 'w-sizzle-2'], dronebuzz: ['w-drone-buzz-1', 'w-drone-buzz-2'], whistle: ['w-bomb-whistle-1', 'w-bomb-whistle-2', 'w-bomb-whistle-3'], acdrone: ['w-ac130-drone-1'], ac25: ['w-ac130-25-1', 'w-ac130-25-2', 'w-ac130-25-3'], ac40: ['w-ac130-40-1', 'w-ac130-40-3'], ac105: ['w-ac130-105-1', 'w-ac130-105-2', 'w-ac130-105-3'], cruise: ['w-cruise-1', 'w-cruise-2', 'w-cruise-3'], forcefield: ['w-forcefield-1', 'w-forcefield-2'], armor: ['w-armor-1', 'w-armor-2', 'w-armor-3'], shieldzap: ['w-energy-shield-hit-1', 'w-energy-shield-hit-2'], empcharge: ['w-emp-charge-1', 'w-emp-charge-2', 'w-emp-charge-3'], empsnap: ['w-emp-snap-1', 'w-emp-snap-2'], portalopen: ['w-portal-open-1', 'w-portal-open-2'], portalpop: ['w-portal-pop-1', 'w-portal-pop-2'], gnull: ['w-gnull-thwomp-boom'], pboom: ['w-plasma-boom-2'], acin: ['w-ac130-drone-2'], boil: ['w-boil-1', 'w-boil-2'], discoriff: ['w-disco-riff-1', 'w-disco-riff-2'],
    prodzap: ['w-prod-zap-2', 'w-prod-zap-4', 'w-prod-zap-3'], rodclang: ['w-rod-clang-1', 'w-rod-clang-2'], rodstrike: ['w-rod-strike-1', 'w-rod-strike-2', 'w-rod-strike-3'], netopen: ['w-net-open-4', 'w-net-open-1'], netshock: ['w-net-shock-1', 'w-net-shock-2', 'w-net-shock-3', 'w-net-shock-4'], shockblast: ['w-shock-blast-1', 'w-shock-blast-2', 'w-shock-blast-3'], shockfizz: ['w-shock-fizz-2', 'w-shock-fizz-3'], fragburst: ['w-frag-burst-1', 'w-frag-burst-2', 'w-frag-burst-3'], shrapnel: ['w-shrapnel-1', 'w-shrapnel-2', 'w-shrapnel-3'], sabotfire: ['w-sabot-fire-1', 'w-sabot-fire-2'], sabothit: ['w-sabot-hit-1', 'w-sabot-hit-2', 'w-sabot-hit-3'], smokepop: ['w-smoke-pop-1', 'w-smoke-pop-2', 'w-smoke-pop-3'], fwthoomp: ['w-fw-thoomp-1', 'w-fw-thoomp-2', 'w-fw-thoomp-4'], fwwhistle: ['w-fw-whistle-1', 'w-fw-whistle-2', 'w-fw-whistle-3'], fwbreak: ['w-fw-break-1', 'w-fw-break-3'], fwcrackle: ['w-fw-crackle-1', 'w-fw-crackle-2', 'w-fw-crackle-3'], fwfinale: ['w-fw-finale-1', 'w-fw-finale-2', 'w-fw-finale-3', 'w-fw-finale-4'], candlepop: ['w-candle-pop-1', 'w-candle-pop-2', 'w-candle-pop-3', 'w-candle-pop-4'], burrow: ['w-burrow-1', 'w-burrow-2'], drillbit: ['w-drill-1', 'w-drill-2', 'w-drill-3'], rumble: ['w-rumble-1', 'w-rumble-2'], rodhit: ['w-rod-1', 'w-rod-2', 'w-rod-3'] };
  const WPN = { rocket: [0.05, 0.7, 'jet'], shotgun: [0.05, 0.9, 'fire'], flechette: [0.05, 0.85, 'fire'], blaster: [0.04, 0.7, 'pew'], pball: [0.05, 0.85, 'plasma'], pop: [0.05, 0.9, 'split'], whirr: [0.5, 0.6, 'drill'], slug: [0.03, 0.7, 'ping'], geyser: [1.5, 0.9, 'water'], sizzle: [1.9, 0.5, 'steam'], dronebuzz: [2.9, 0.5, 'buzz'], whistle: [0.35, 0.5, 'drop'], acdrone: [6.8, 0.85, 'buzz'], ac25: [0.6, 0.7, 'gun'], ac40: [0.1, 0.85, 'fire'], ac105: [0.1, 1, 'fire'], cruise: [1.8, 0.6, 'jet'], forcefield: [0.15, 0.7, 'bounce'], armor: [0.08, 0.85, 'boom'], shieldzap: [0.08, 0.7, 'pew'], empcharge: [0.3, 0.8, 'ioncharge'], empsnap: [0.1, 0.9, 'ion'], portalopen: [0.5, 0.8, 'ufo'], portalpop: [0.1, 0.9, 'chime'], gnull: [1.2, 1, 'plasma'], pboom: [0.06, 0.9, 'ion'], acin: [3, 1, 'buzz'], boil: [0.3, 1, 'steam'], discoriff: [2.5, 0.8, 'chime'],
    prodzap: [0.08, 0.9, 'empsnap'], rodclang: [0.2, 0.8, 'canister'], rodstrike: [0.15, 1, 'thunder'], netopen: [0.2, 0.85, 'crackle'], netshock: [0.25, 0.8, 'crackle'], shockblast: [0.08, 1, 'empsnap'], shockfizz: [0.06, 0.7, 'pboom'], fragburst: [0.08, 0.95, 'pop'], shrapnel: [0.15, 0.7, 'flechette'], sabotfire: [0.08, 0.95, 'fire'], sabothit: [0.08, 0.95, 'armor'], smokepop: [0.3, 0.85, 'canister'], fwthoomp: [0.05, 0.8, 'pop'], fwwhistle: [0.25, 0.6, 'rocket'], fwbreak: [0.08, 0.95, 'boom'], fwcrackle: [0.6, 0.7, 'crackle'], fwfinale: [2, 1, 'boom'], candlepop: [0.05, 0.8, 'pop'], burrow: [0.9, 0.7, 'drill'], drillbit: [0.95, 0.6, 'drill'], rumble: [3.5, 0.9, 'dust'], rodhit: [0.2, 1, 'nuke'] };
  const HELI_LEN = 3.5492;                                          // heli-1 is a seamless rotor loop of this length, wrap-padded by LOOP_PAD on both ends like the beds
  const bufs = {}, lastPick = {}, lastAt = {}; let loading = false;
  function has(name) { return (bufs[name] || []).some(Boolean); }
  // sample(), but no sooner than `gap` s after the last one through here: some effects fire every few frames, and fast forward
  // makes that ten times as often. True once the set has loaded, so the synth stays quiet while a call is being skipped.
  function every(name, gap, vol, rate) {
    if (!has(name)) return false;
    const n = ctx.currentTime, t = lastAt[name];
    if (t === undefined || n - t >= gap || n < t) { lastAt[name] = n; sample(name, vol, rate); }
    return true;
  }
  // ---- fetching recordings ----
  // Every recording ships twice: on its own in sfx/, and in sfx.pack, one file holding them all (made by build.sh:
  // four bytes for the length of a JSON index, the index { name: [offset, length] }, then the MP3s end to end).
  // The pack is one request where there were two hundred, which matters behind a server that counts requests.
  // Anything not in it is fetched singly. Both ask again when refused or dropped: after a second, two, four...
  const wait = function (ms) { return new Promise(function (ok) { setTimeout(ok, ms); }); };
  function fetchAgain(url, onPart) {                                  // resolves to an ArrayBuffer, or rejects after seven tries
    let n = 0;
    const go = function () {
      return fetch(url).then(function (r) {
        if (!r.ok) { const e = new Error(r.status); e.after = +r.headers.get('retry-after') || 0; throw e; }
        const size = +r.headers.get('content-length') || 0;
        if (!onPart || !size || !r.body || !r.body.getReader) return r.arrayBuffer();
        const rd = r.body.getReader(), out = new Uint8Array(size); let at = 0;
        const more = function () { return rd.read().then(function (x) { if (x.done) return at === size ? out.buffer : out.buffer.slice(0, at); if (at + x.value.length > size) throw new Error('longer than it said'); out.set(x.value, at); at += x.value.length; onPart(at / size); return more(); }); };
        return more();
      }).catch(function (e) {
        if (++n > 7) throw e;
        return wait(Math.min(30000, Math.max((e.after || 0) * 1000, 500 * Math.pow(2, n))) + Math.random() * 400).then(go);
      });
    };
    return go();
  }
  let packWait = null, packData = null, packAt = {}, packPart = null;
  function pack() {                                                   // resolves true once the pack is in memory, false if it cannot be had
    if (!packWait) packWait = !window.fetch ? Promise.resolve(false) : fetchAgain('sfx.pack', function (f) { if (packPart) packPart(f); }).then(function (ab) {
      const n = new DataView(ab).getUint32(0, true), idx = JSON.parse(new TextDecoder().decode(new Uint8Array(ab, 4, n)));
      packData = ab; for (const k in idx) packAt[k] = [4 + n + idx[k][0], idx[k][1]];
      return true;
    }).catch(function () { return false; });
    return packWait;
  }
  const queue = []; let busy = 0;                                     // single files go four at a time
  function single(file) { return new Promise(function (ok, no) { queue.push(function () { busy++; fetchAgain('sfx/' + file + '.mp3').then(ok, no).then(function () { busy--; pump(); }); }); pump(); }); }
  function pump() { while (busy < 4 && queue.length) queue.shift()(); }
  // one recording's MP3, as its own ArrayBuffer (decoding empties the buffer it is given, so each caller gets a copy)
  function grab(file) { return pack().then(function () { const a = packAt[file]; return a ? packData.slice(a[0], a[0] + a[1]) : single(file); }); }

  function loadSamples() {
    if (loading || !ctx || !window.fetch) return;
    loading = true;
    Object.keys(SAMPLES).forEach(function (name) {
      bufs[name] = [];
      SAMPLES[name].forEach(function (file, i) {
        grab(file)
          .then(function (ab) { ctx.decodeAudioData(ab, function (b) { bufs[name][i] = b; }, function () { /* keep the synth */ }); })
          .catch(function () { /* offline or missing: keep the synth */ });
      });
    });
  }
  // play one recording of `name`, never the same one twice in a row; false if none has loaded yet.
  // The pitch wanders a little each time unless `steady` is set (for anything musical).
  function sample(name, vol, rate, at, lowpass, steady, raw) {
    const have = []; (bufs[name] || []).forEach(function (b, i) { if (b) have.push(i); });
    if (!have.length) return false;
    let pick = have[(Math.random() * have.length) | 0];
    if (have.length > 1 && pick === lastPick[name]) pick = have[(have.indexOf(pick) + 1) % have.length];
    lastPick[name] = pick;
    const s = ctx.createBufferSource(), g = ctx.createGain();
    s.buffer = bufs[name][pick]; s.playbackRate.value = (rate || 1) * (steady ? 1 : 0.95 + Math.random() * 0.1); g.gain.value = vol;
    if (lowpass) { const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = lowpass; s.connect(f); f.connect(g); } else s.connect(g);
    g.connect(raw ? gameBus : dest || fxIn); s.start(ctx.currentTime + (at || 0));
    return true;
  }
  // recorded weather beds: kind -> layers of [file, level]. Each file is a 20 s seamless loop with LOOP_PAD
  // seconds of its own wrap-around on both ends, so the loop points sit clear of any MP3 padding.
  const LOOPS = { rain: [['rain', 0.7]], storm: [['storm-rain', 0.8]], 'grass-day': [['grass-day', 0.7]], 'grass-night': [['grass-night', 1]], fridge: [['fridge', 1]], 'jungle-day': [['jungle-day', 0.7]], 'jungle-night': [['jungle-night', 0.8]], mountain: [['mountain', 0.7]], station: [['station', 1, 15]], beach: [['beach', 0.8]],
    'city-day': [['city', 0.7], ['city-traffic', 0.7], ['city-people', 0.6], ['city-birds', 0.6]], 'city-night': [['city', 0.7], ['city-traffic', 0.7], ['city-people', 0.6]] };   // a third entry is the loop's length, where it is not LOOP_LEN
  const SYNTH_BED = { rain: 1, storm: 1, wind: 1, drone: 1, desert: 1 }, THIN_HZ = 380, THIN_VOL = 0.665;   // where there is next to no air: the same cutoff, and a third louder than it was (0.5)
                     // beds with a synthesised stand-in; biome beds stay silent until their recording loads
  const LOOP_PAD = 0.25, LOOP_LEN = 20, loopBufs = {};
  // true once every layer of `kind` is decoded; otherwise starts fetching them and restarts the bed when they arrive
  function loopsReady(kind) {
    let ready = true;
    LOOPS[kind].forEach(function (l) {
      const file = l[0];
      if (loopBufs[file] && loopBufs[file] !== 1) return;
      ready = false;
      if (loopBufs[file] || !window.fetch) return;
      loopBufs[file] = 1;
      grab(file)
        .then(function (ab) { ctx.decodeAudioData(ab, function (b) { loopBufs[file] = b; if (amKind === kind && loopsReady(kind)) window.FFEAudio.ambient(kind); }, function () { /* keep the synth */ }); })
        .catch(function () { loopBufs[file] = 0; /* offline or missing: keep the synth, try again next time */ });
    });
    return ready;
  }

  // music: name -> file in sfx/. Each track streams through its own <audio> element (decoded, two minutes would
  // hold about 40 MB), kept for reuse because iOS only lets an element play again once a tap has started it.
  const MUSIC = { menu: 'theme', shop: 'shop' }, MUSIC_VOL = 0.5, tracks = {};
  let mus = null, musWant = null;            // mus: the track that is playing, or the last one that was
  function music(name) {
    musWant = name && MUSIC[name] ? name : null;
    if (!ctx) return;
    const want = on && vols.music ? musWant : null, t = ctx.currentTime;   // at MUSIC 0 the track is not even started
    if (mus && mus.playing && mus.name !== want) { const o = mus; o.playing = false; o.g.gain.cancelScheduledValues(t); o.g.gain.setTargetAtTime(0, t, 0.25); o.stop = setTimeout(function () { o.a.pause(); }, 1200); }
    if (!want) return;
    let m = tracks[want];
    if (!m) {
      const a = new Audio(musicUrl[MUSIC[want]] || 'sfx/' + MUSIC[want] + '.mp3'), g = ctx.createGain();
      a.loop = true; a.preload = 'auto'; a.setAttribute('playsinline', '');
      ctx.createMediaElementSource(a).connect(g); g.connect(musBus);
      m = tracks[want] = { name: want, a: a, g: g, playing: false, blocked: false, stop: 0 };
    }
    if (m.playing || m.blocked) return;
    clearTimeout(m.stop);
    if (m.a.paused) { try { m.a.currentTime = 0; } catch (e) { /* not loaded yet */ } }
    mus = m; m.playing = true; m.g.gain.cancelScheduledValues(t); m.g.gain.setValueAtTime(0, t); m.g.gain.setTargetAtTime(MUSIC_VOL, t + 0.02, 0.4);
    const p = m.a.play();
    if (p && p.catch) p.catch(function () { m.playing = false; m.blocked = true; });      // needs a tap: unlock() tries again
  }

  // ---- preloading: fetch and decode every recording before the menu appears, so the first tap already has sound ----
  // Decoding does not need the live context (which has to wait for a tap): an offline one decodes, and its buffers
  // play on any context. Music is kept as a blob so its <audio> element starts without a download.
  // Returns how many files it will load; onStep(done) is called as each one finishes. Anything that fails is
  // simply left for the load-on-demand paths above.
  const OffCtx = window.OfflineAudioContext || window.webkitOfflineAudioContext, musicUrl = {};
  let preloading = false;
  function preload(onStep) {
    const jobs = []; let done = 0, missed = false;
    const step = function () { done++; if (done === jobs.length && missed) loading = false; if (onStep) onStep(done); };
    if (preloading || !window.fetch) return 0;
    preloading = true; loading = true;                              // boot() need not fetch the samples again
    let dc = null; try { dc = OffCtx ? new OffCtx(2, 1, 44100) : null; } catch (e) { /* decode later instead */ }
    const get = function (file, blob, keep, fail) {
      jobs.push(function () {
        grab(file)
          .then(function (d) {
            if (blob) { keep(URL.createObjectURL(new Blob([d], { type: 'audio/mpeg' }))); step(); return; }
            if (!dc) throw new Error('no decoder');
            dc.decodeAudioData(d, function (b) { keep(b); step(); }, function () { fail(); step(); });
          }).catch(function () { fail(); step(); });
      });
    };
    Object.keys(SAMPLES).forEach(function (name) { bufs[name] = bufs[name] || []; SAMPLES[name].forEach(function (file, i) { get(file, false, function (b) { bufs[name][i] = b; }, function () { missed = true; }); }); });
    Object.keys(LOOPS).forEach(function (kind) { LOOPS[kind].forEach(function (l) { const file = l[0]; if (loopBufs[file]) return; loopBufs[file] = 1; get(file, false, function (b) { loopBufs[file] = b; if (amKind === kind && loopsReady(kind)) window.FFEAudio.ambient(kind); }, function () { loopBufs[file] = 0; }); }); });
    Object.keys(MUSIC).forEach(function (name) { get(MUSIC[name], true, function (u) { musicUrl[MUSIC[name]] = u; }, function () { /* streams from the network instead */ }); });
    // the bar's first half is the pack coming down, its second half the recordings being decoded
    const half = jobs.length; let fed = 0;
    const feed = function (f) { const want = Math.floor(f * half); while (fed < want) { fed++; if (onStep) onStep(fed); } };
    packPart = feed;
    pack().then(function () { packPart = null; feed(1); jobs.forEach(function (j) { j(); }); });
    return jobs.length * 2;
  }

  // a pitched voice: type, start/end frequency, length, level
  function tone(type, f0, f1, dur, vol, at, attack) {
    const t = ctx.currentTime + (at || 0), o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + (attack || 0.004)); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(dest || fxIn); o.start(t); o.stop(t + dur + 0.02);
  }
  // filtered noise: filter type, start/end cutoff, length, level
  function noise(ftype, f0, f1, dur, vol, at, q, attack) {
    const t = ctx.currentTime + (at || 0), s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    s.buffer = noiseBuf; s.loop = true; f.type = ftype; f.Q.value = q || 0.7;
    f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + (attack || 0.004)); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f); f.connect(g); g.connect(dest || fxIn); s.start(t, Math.random()); s.stop(t + dur + 0.02);
  }

  const FX = {
    fire: function (heavy) { if (sample('fire', heavy ? 1 : 0.8, heavy ? 0.8 : 1)) return; const k = heavy ? 1.5 : 1; noise('lowpass', 2600, 240, 0.22 * k, 0.7); tone('sine', 150 / k, 38, 0.24 * k, 0.9); tone('square', 90, 40, 0.07, 0.25); },
    boom: function (r) {          // r = blast radius, 7 to 21 (more with WEAPON SCALE)
      r = r || 10;
      // recorded in three sizes, a little deeper as the blast grows within each; bombs landing together (cluster, airstrike) share one bang
      const set = r <= 9 ? 'boomS' : r <= 17 ? 'boomM' : 'boomL', mid = r <= 9 ? 8 : r <= 17 ? 13 : 22;
      if (every(set, 0.04, r <= 9 ? 0.75 : r <= 17 ? 0.9 : 1, Math.max(0.8, Math.min(1.12, Math.pow(mid / r, 0.3))))) return;
      const k = Math.min(1.6, r / 12), d = 0.45 + r * 0.035;
      noise('lowpass', 3200, 70, d, 0.9 * Math.min(1, 0.55 + k * 0.4));
      tone('sine', 110 / k, 26, d * 0.9, 1);
      tone('triangle', 220 / k, 40, 0.12, 0.5);
      noise('bandpass', 900, 300, d * 1.6, 0.16, 0.08, 0.5);                                       // rumble tail
      for (let i = 0; i < 5; i++) noise('highpass', 2500, 5000, 0.04, 0.12, 0.15 + Math.random() * d, 1);   // falling grit
    },
    dirt: function () { noise('lowpass', 700, 120, 0.3, 0.8); tone('sine', 90, 40, 0.2, 0.6); for (let i = 0; i < 9; i++) noise('bandpass', 500 + Math.random() * 900, 400, 0.05, 0.25, 0.08 + i * 0.05 + Math.random() * 0.03, 2); },
    mud: function () { noise('bandpass', 900, 160, 0.35, 0.7, 0, 3); tone('sawtooth', 130, 45, 0.3, 0.3); noise('bandpass', 300, 700, 0.12, 0.4, 0.22, 5); tone('sine', 240, 90, 0.1, 0.3, 0.28); },
    water: function () { noise('bandpass', 700, 2600, 0.5, 0.6, 0, 0.8, 0.03); noise('highpass', 3000, 6000, 0.6, 0.22, 0.05); for (let i = 0; i < 6; i++) tone('sine', 500 + Math.random() * 700, 1400, 0.06, 0.14, 0.1 + i * 0.07 + Math.random() * 0.04); },
    splash: function () { noise('bandpass', 1200, 3000, 0.22, 0.4, 0, 1, 0.01); tone('sine', 420, 900, 0.07, 0.18, 0.03); },
    split: function () { for (let i = 0; i < 5; i++) { noise('highpass', 1800, 3500, 0.05, 0.4, i * 0.035); tone('square', 700 + i * 90, 300, 0.05, 0.12, i * 0.035); } },
    hit: function (n) { const now = ctx.currentTime; if (now - lastHit < 0.07) return; lastHit = now; const v = Math.min(0.5, 0.2 + (n || 10) / 120); tone('square', 520, 500, 0.16, v * 0.5); tone('triangle', 787, 760, 0.22, v); tone('sine', 1310, 1290, 0.3, v * 0.5); },
    death: function () { if (sample('boomL', 1, 0.85)) return; FX.boom(18); tone('sawtooth', 420, 50, 0.7, 0.3, 0.05); noise('lowpass', 500, 60, 1.2, 0.5, 0.2); },   // a tank going up: the biggest conventional bang, a little lower
    thud: function () { tone('sine', 100, 35, 0.16, 0.7); noise('lowpass', 500, 100, 0.12, 0.4); },
    skip: function () { tone('sine', 220, 620, 0.14, 0.4); tone('triangle', 330, 930, 0.1, 0.2, 0.02); },
    roll: function () { noise('lowpass', 260, 120, 0.07, 0.35); tone('sine', 70, 50, 0.06, 0.25); },
    drill: function () { tone('sawtooth', 95 + Math.random() * 30, 70, 0.07, 0.22); noise('bandpass', 1400, 700, 0.06, 0.2, 0, 4); },
    lance: function () { if (sample('lance', 0.8)) return; tone('sawtooth', 2400, 180, 0.32, 0.4); tone('square', 1200, 90, 0.36, 0.22); noise('highpass', 5000, 1500, 0.3, 0.4); tone('sine', 90, 40, 0.3, 0.6, 0.04); },
    ignite: function () { noise('bandpass', 300, 2200, 0.5, 0.7, 0, 0.7, 0.05); noise('lowpass', 900, 200, 0.7, 0.4, 0.1); tone('sine', 120, 60, 0.4, 0.4); },
    crackle: function () { noise('highpass', 2000 + Math.random() * 3000, 6000, 0.02 + Math.random() * 0.03, 0.12 + Math.random() * 0.14); },
    steam: function () { const n = ctx.currentTime; if (n - lastSteam < 0.12) return; lastSteam = n; noise('highpass', 3500, 7000, 0.3, 0.14, 0, 0.7, 0.03); },
    dust: function () { noise('lowpass', 600, 60, 0.9, 0.9, 0, 0.7, 0.03); tone('sine', 60, 30, 0.7, 0.7); for (let i = 0; i < 12; i++) noise('bandpass', 400 + Math.random() * 800, 300, 0.05, 0.2, 0.1 + i * 0.06 + Math.random() * 0.03, 2); },
    clink: function () { const n = ctx.currentTime; if (n - lastClink < 0.06) return; lastClink = n; const f = 1700 + Math.random() * 700; tone('triangle', f, f * 0.96, 0.16, 0.26); tone('sine', f * 2.76, f * 2.7, 0.22, 0.12, 0.005); tone('square', f * 0.5, f * 0.42, 0.04, 0.1); noise('highpass', 5000, 3000, 0.03, 0.2); },
    ping: function () { tone('sine', 1400, 1800, 0.09, 0.2); tone('sine', 2100, 2100, 0.14, 0.08, 0.03); },
    nuke: function (size) {       // size: 0.5 a MIRV warhead, 1 the baby nuke (and the rod's impact), 2 the nuke
      // its own recording, slower and deeper the bigger it is. A MIRV's five warheads go off close together: the first gets the long roll, the rest land as big bangs
      const n = ctx.currentTime;
      if (size < 1 && n >= lastAt.nukeRoll && n - lastAt.nukeRoll < 1.5 && sample('boomL', 0.8, 0.8)) return;
      if (has('nuke')) { lastAt.nukeRoll = n; sample('nuke', size >= 2 ? 1 : size >= 1 ? 0.9 : 0.7, size >= 2 ? 0.82 : size >= 1 ? 0.95 : 1.1); return; }
      const k = size >= 2 ? 1.4 : size >= 1 ? 1 : 0.7;
      noise('lowpass', 500, 40, 2.6 * k, 1, 0, 0.7, 0.02); tone('sine', 62, 20, 2.4 * k, 1); tone('sine', 41, 18, 3 * k, 0.8, 0.1);
      noise('bandpass', 1200, 200, 1.6 * k, 0.3, 0.15, 0.4); for (let i = 0; i < 14; i++) noise('lowpass', 300 + Math.random() * 300, 80, 0.25, 0.3, 0.4 + i * 0.16 * k + Math.random() * 0.1);
    },
    disco: function (n) { const f = [392, 494, 587, 659, 784, 988][(n || 0) % 6] * (1 + ((n / 6) | 0) % 2); if (!sample('boomS', 0.5, 1.1)) { noise('lowpass', 2400, 120, 0.3, 0.6); tone('sine', 120, 40, 0.22, 0.7); } tone('square', f, f, 0.16, 0.2, 0.02); tone('square', f * 1.5, f * 1.5, 0.2, 0.14, 0.1); tone('triangle', f * 2, f * 2, 0.22, 0.14, 0.18); },
    gun: function () { if (every('gun', 0.045, 0.4)) return; noise('highpass', 1500, 600, 0.035, 0.3); tone('square', 210, 90, 0.04, 0.18); },
    buzz: function () {          // the gunship's rotor (and the drone's): called every few frames while it flies, so a recorded loop runs until the calls stop
      const b = bufs.heli && bufs.heli[0];
      if (b) {
        if (!rotor) { const t = ctx.currentTime, s = ctx.createBufferSource(), g = ctx.createGain(); s.buffer = b; s.loop = true; s.loopStart = LOOP_PAD; s.loopEnd = LOOP_PAD + HELI_LEN; g.gain.setValueAtTime(0, t); g.gain.setTargetAtTime(0.35, t, 0.12); s.connect(g); g.connect(fxIn); s.start(t, LOOP_PAD + Math.random() * HELI_LEN); rotor = { s: s, g: g, stop: 0 }; }
        const r = rotor; clearTimeout(r.stop);
        r.stop = setTimeout(function () { if (rotor === r) rotor = null; try { r.g.gain.setTargetAtTime(0, r.g.context.currentTime, 0.2); setTimeout(function () { try { r.s.stop(); } catch (e) { /* already stopped */ } }, 1200); } catch (e) { /* context gone */ } }, 400);
        return;
      }
      tone('sawtooth', 150, 138, 0.12, 0.07); tone('square', 301, 280, 0.12, 0.03);
    },
    jet: function () { noise('bandpass', 500, 3000, 0.7, 0.7, 0, 0.6, 0.04); noise('highpass', 2500, 5000, 0.8, 0.3, 0.05); tone('sawtooth', 180, 620, 0.6, 0.2); },
    arm: function () { tone('square', 1500, 1500, 0.04, 0.14); tone('square', 2000, 2000, 0.05, 0.14, 0.07); noise('highpass', 3000, 2000, 0.02, 0.2); },
    plasma: function () { if (sample('plasma', 0.8)) return; noise('bandpass', 2600, 500, 0.4, 0.7, 0, 1.5); tone('sawtooth', 900, 120, 0.4, 0.3); tone('square', 1800, 240, 0.35, 0.14); tone('sine', 80, 45, 0.3, 0.6); },
    canister: function () { noise('lowpass', 1800, 300, 0.1, 0.5); tone('square', 300, 120, 0.08, 0.2); noise('highpass', 4000, 2500, 1.4, 0.12, 0.08, 0.7, 0.1); },
    flyby: function () { if (sample('plane', 0.7)) return; noise('bandpass', 300, 1600, 1.3, 0.5, 0, 0.6, 0.6); noise('bandpass', 1600, 250, 1.8, 0.5, 1.25, 0.6, 0.05); tone('sawtooth', 240, 420, 1.3, 0.12, 0, 0.6); tone('sawtooth', 420, 150, 1.8, 0.12, 1.25, 0.05); },   // one pass across the screen, about as long as the clip
    drop: function () { tone('sine', 1300, 500, 0.5, 0.06); },
    lock: function () { tone('square', 1760, 1760, 0.05, 0.14); },
    rod: function () { noise('highpass', 800, 6000, 0.6, 0.5, 0, 0.7, 0.3); tone('sawtooth', 3000, 200, 0.62, 0.2, 0, 0.3); },
    ioncharge: function () { if (sample('ioncharge', 0.55)) return; tone('sine', 160, 2600, 0.9, 0.22, 0, 0.5); tone('square', 80, 1300, 0.9, 0.08, 0, 0.5); },
    ion: function () { if (sample('ion', 0.9, 0.95)) return; tone('sawtooth', 92, 86, 1.7, 0.4, 0, 0.02); tone('square', 1840, 1700, 1.7, 0.08, 0, 0.02); tone('sawtooth', 184, 176, 1.7, 0.2, 0, 0.02); noise('highpass', 4000, 3000, 1.7, 0.35, 0, 0.7, 0.02); noise('lowpass', 300, 80, 2, 0.6, 0, 0.7, 0.02); },
    chime: function () {         // a quick disco run while the ball goes up
      [523, 659, 784, 1047, 1319, 1568, 2093].forEach(function (f, i) { tone('square', f, f, 0.09, 0.13, i * 0.085); tone('triangle', f * 2, f * 2, 0.12, 0.08, i * 0.085); });
      [131, 262, 131, 262].forEach(function (f, i) { tone('sawtooth', f, f, 0.12, 0.16, i * 0.17); }); noise('highpass', 6000, 9000, 0.05, 0.12, 0.17); noise('highpass', 6000, 9000, 0.05, 0.12, 0.51);
    },
    pew: function (n) { const f = [784, 988, 1175, 1319, 1568][(n || 0) % 5]; tone('square', f * 2, f, 0.09, 0.14); noise('highpass', 4000, 2000, 0.04, 0.12); },
    thunder: function (far) { if (far ? sample('far', 0.4, 0.9, 0.3, 900) : sample('thunder', 1, 1, 0, 0)) return; const v = far ? 0.45 : 1; if (!far) { noise('highpass', 1500, 5000, 0.12, 0.8); noise('bandpass', 2500, 400, 0.3, 0.6, 0.02, 0.6); } noise('lowpass', 260, 40, 3.2, 0.9 * v, far ? 0.3 : 0.05, 0.7, 0.05); tone('sine', 58, 24, 2.6, 0.8 * v, far ? 0.3 : 0.05); for (let i = 0; i < 7; i++) noise('lowpass', 180 + Math.random() * 200, 60, 0.3, 0.4 * v, 0.4 + i * 0.3 + Math.random() * 0.2); },
    bounce: function () { tone('sine', 300, 140, 0.16, 0.5); tone('triangle', 600, 240, 0.1, 0.2); },
    spring: function () { tone('sine', 180, 720, 0.22, 0.4); tone('square', 360, 1440, 0.2, 0.1); tone('sine', 900, 500, 0.3, 0.12, 0.05); },
    ufo: function () { for (let i = 0; i < 6; i++) tone('sine', 620 + (i & 1) * 240, 760 - (i & 1) * 200, 0.16, 0.05, i * 0.15); tone('triangle', 1240, 1500, 0.9, 0.025); },
    turn: function () { tone('square', 523, 523, 0.07, 0.16); tone('square', 784, 784, 0.1, 0.16, 0.08); },
    weapon: function () { tone('square', 330, 330, 0.04, 0.14); tone('square', 494, 494, 0.06, 0.14, 0.045); },
    ui: function () { tone('square', 440, 660, 0.06, 0.14); },
    start: function () { [262, 330, 392, 523].forEach(function (f, i) { tone('square', f, f, 0.1, 0.16, i * 0.08); }); },
    win: function () { [392, 523, 659, 784, 659, 784, 1047].forEach(function (f, i) { tone('square', f, f, i === 6 ? 0.5 : 0.12, 0.17, i * 0.12); tone('triangle', f / 2, f / 2, 0.14, 0.2, i * 0.12); }); },
    // the room around the cheese: the clock (two ticks, taken in turn), granny, and the mouse
    clock: function () { sample('clock', 0.4, 1, 0, 0, true); },
    snore: function () { sample('snore', 1, 1, 0, 0); },
    squeak: function () { sample('squeak', 0.45, 1, 0, 0); },
    eagle: function () { sample('eagle', 0.2 + Math.random() * 0.15, 1, 0, 2600); },                          // somewhere up the valley
    horn: function () { sample('horn', 0.1 + Math.random() * 0.16, 0.94 + Math.random() * 0.12, 0, 3200); },      // a car horn somewhere in the streets below, dulled by distance
    gull: function () { sample('gull', 0.12 + Math.random() * 0.2, 1, 0, 0); },                                  // gulls wheeling somewhere down the beach
    cicada: function () { sample('cicada', 0.08 + Math.random() * 0.1, 1, 0, 0); },                              // one starting up in the heat, then thinking better of it
    // the same sounds as clock, thunder far off and ufo, but heard as the world around the fight (AMBIENT) rather than part of it (GAME):
    // the cheese room's clock, sheet lightning and weather thunder, the sightseers' saucers. 'clock' alone is the FIRE CLOCK's countdown
    roomclock: function () { FX.clock(); }, farthunder: function () { FX.thunder(1); }, saucer: function () { FX.ufo(); },
    over: function (won) { if (sample('over', 0.8, 1, 0, 0, true, true)) return; FX[won ? 'win' : 'lose'](); },      // the end-of-round sting
    lose: function () { [392, 330, 262, 196].forEach(function (f, i) { tone('triangle', f, f * 0.97, 0.28, 0.25, i * 0.2); }); },
    tick: function () { const n = ctx.currentTime; if (n - lastTick < 0.04) return; lastTick = n; tone('square', 1200, 1100, 0.012, 0.05); }
  };

  const AMB = { eagle: 1, gull: 1, cicada: 1, horn: 1, snore: 1, squeak: 1, roomclock: 1, farthunder: 1, saucer: 1 };   // the effects that belong to AMBIENT; every other one is GAME
  function bus(g) { return g === 'music' ? musBus : g === 'ambient' ? ambBus : gameBus; }
  window.FFEAudio = {
    preload: preload, unlock: unlock, state: function () { return ctx ? ctx.state : 'none'; }, level: function () { return meter ? meter() : -1; },
    sfx: function (name, arg) { if (!on || !ctx || ctx.state !== 'running') return; const wp = WPN[name]; if (wp) { try { if (every(name, wp[0], wp[1])) return; } catch (e) { return; } if (wp[2] !== 'buzz' && lastAt[name + '!'] > ctx.currentTime - wp[0]) return; lastAt[name + '!'] = ctx.currentTime; name = wp[2]; } if (!FX[name] || !vols[AMB[name] ? 'ambient' : 'game']) return; dest = AMB[name] ? amIn : null; try { FX[name](arg); } catch (e) { /* never break the game for a sound */ } dest = null; },
    // the falling-shell whistle: pass the shell's vertical speed each frame, or null to stop
    whistle: function (vy) {
      if (!ctx || ctx.state !== 'running') return;
      const t = ctx.currentTime;
      if (vy === null || !on) { if (wh) { wh.g.gain.setTargetAtTime(0, t, 0.02); const w = wh; wh = null; setTimeout(function () { try { w.o.stop(); } catch (e) { /* already stopped */ } }, 200); } return; }
      if (!wh) { const o = ctx.createOscillator(), g = ctx.createGain(); o.type = 'sine'; g.gain.value = 0; o.connect(g); g.connect(fxIn); o.start(); wh = { o: o, g: g }; }
      wh.o.frequency.setTargetAtTime(Math.max(300, 1500 - vy * 3.2), t, 0.05);
      wh.g.gain.setTargetAtTime(vy > 0 ? Math.min(0.07, vy / 2500) : 0, t, 0.08);
    },
    // the fire bed: pass the number of burning cells each frame (0 stops it)
    burn: function (n) {
      if (!ctx || ctx.state !== 'running') return;
      const t = ctx.currentTime;
      if (!n || !on) { if (fr) { fr.g.gain.setTargetAtTime(0, t, 0.1); const f = fr; fr = null; setTimeout(function () { try { f.s.stop(); } catch (e) { /* already stopped */ } }, 600); } return; }
      if (!fr) { const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(); s.buffer = noiseBuf; s.loop = true; f.type = 'bandpass'; f.frequency.value = 700; f.Q.value = 0.5; g.gain.value = 0; s.connect(f); f.connect(g); g.connect(fxIn); s.start(); fr = { s: s, g: g }; }
      fr.g.gain.setTargetAtTime(Math.min(0.22, 0.04 + n / 900), t, 0.15);
      if (Math.random() < 0.1 * Math.min(1, n / 80)) FX.crackle();
    },
    // the ambient bed: 'rain', 'storm', 'wind', a biome bed from LOOPS ('grass-day', 'grass-night') or null
    ambient: function (kind) {
      amKind = kind || null;
      if (!ctx || ctx.state !== 'running') return;
      const t = ctx.currentTime;
      if (am) { am.g.gain.setTargetAtTime(0, t, 0.2); const o = am; am = null; setTimeout(function () { o.srcs.forEach(function (x) { try { x.stop(); } catch (e) { /* already stopped */ } }); }, 900); }
      if (!kind || !on || !vols.ambient) return;                    // at AMBIENT 0 no bed is started at all
      if (LOOPS[kind] && loopsReady(kind)) {
        const bus = ctx.createGain(), srcs = []; bus.gain.value = 0; bus.gain.setTargetAtTime(1, t, 0.6); bus.connect(ambBus);
        LOOPS[kind].forEach(function (l) {
          const b = ctx.createBufferSource(), lg = ctx.createGain(); b.buffer = loopBufs[l[0]]; b.loop = true; b.loopStart = LOOP_PAD; b.loopEnd = LOOP_PAD + (l[2] || LOOP_LEN);
          lg.gain.value = l[1]; b.connect(lg); lg.connect(bus); b.start(0, LOOP_PAD + Math.random() * (l[2] || LOOP_LEN)); srcs.push(b);
        });
        am = { g: bus, srcs: srcs }; return;
      }
      if (!SYNTH_BED[kind]) return;
      const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(); s.buffer = noiseBuf; s.loop = true;
      if (kind === 'drone') { f.type = 'bandpass'; f.frequency.value = 140; f.Q.value = 0.8; }            // Mars: what little wind there is, heard through the hull
      else if (kind === 'wind' || kind === 'desert') { f.type = 'bandpass'; f.frequency.value = kind === 'desert' ? 210 : 420; f.Q.value = 0.5; } else   // the desert's wind is the snow's, an octave down { f.type = 'highpass'; f.frequency.value = kind === 'storm' ? 1400 : 2200; }
      g.gain.value = 0; g.gain.setTargetAtTime(kind === 'storm' ? 0.13 : kind === 'rain' ? 0.09 : kind === 'drone' ? 0.3 : kind === 'desert' ? 0.11 : 0.07, t, 0.6);
      s.connect(f); f.connect(g); g.connect(ambBus); s.start(); am = { g: g, srcs: [s] };
    },
    // thin air (the Moon, Mars, the station's hull): the fight comes through faint and muffled. Beds and music are not touched
    thin: function (v) { thin = !!v; if (!ctx) return; const t = ctx.currentTime; [fxLp, amLp].forEach(function (f) { f.frequency.setTargetAtTime(thin ? THIN_HZ : 20000, t, 0.15); }); [fxIn, amIn].forEach(function (g) { g.gain.setTargetAtTime(thin ? THIN_VOL : 1, t, 0.15); }); },
    // music: pass a name from MUSIC ('menu', 'shop'), or null to fade out. Safe to call every frame.
    music: music,
    set: function (v) { on = !!v; try { localStorage.setItem(KEY, on ? '1' : '0'); } catch (e) { /* private mode */ } if (out) out.gain.value = on ? 0.9 : 0; if (!on) { this.whistle(null); this.burn(0); const k = amKind; this.ambient(null); amKind = k; playback(false); } else if (ctx) { playback(true); this.ambient(amKind); } music(musWant); },
    get: function () { return on; },
    // a group's level, 0 to 100: heard at once (music and beds move as the slider does), kept for next time. Music and beds stop at 0 and start again above it
    setVol: function (g, v) {
      if (!(g in vols)) return; v = Math.max(0, Math.min(100, Math.round(+v || 0))); const was = vols[g]; vols[g] = v;
      try { localStorage.setItem(VKEY, JSON.stringify(vols)); } catch (e) { /* private mode */ }
      if (!ctx) return; const b = bus(g), t = ctx.currentTime; b.gain.cancelScheduledValues(t); b.gain.setTargetAtTime(curve(v), t, 0.03);
      if (!was !== !v) { if (g === 'music') music(musWant); else if (g === 'ambient') window.FFEAudio.ambient(amKind); }
    },
    getVol: function (g) { return vols[g]; },
    // a short sound in a group, to hear where its slider was let go: a gull for AMBIENT (no bed plays in the menu or the pause card), a small bang for GAME
    preview: function (g) {
      if (!on || !ctx || ctx.state !== 'running' || !vols[g]) return;
      dest = g === 'ambient' ? amIn : null;
      try { if (g === 'ambient') { if (!sample('gull', 0.3, 1, 0, 0)) noise('bandpass', 400, 1200, 0.8, 0.3, 0, 0.8, 0.25); } else if (g === 'game') FX.boom(8); } catch (e) { /* never break the game for a sound */ }
      dest = null;
    },
    // for tests: each bus's gain as it stands now, the master switch's, and what the sliders say
    levels: function () { return ctx ? { music: musBus.gain.value, ambient: ambBus.gain.value, game: gameBus.gain.value, out: out.gain.value, vols: JSON.parse(JSON.stringify(vols)), bed: !!am, track: !!(mus && mus.playing) } : null; }
  };
})();
