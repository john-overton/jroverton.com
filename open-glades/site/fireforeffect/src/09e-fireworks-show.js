  // ---------- FIREWORKS SHOW: a kit item that is only for show ----------
  // useItem (13-computer-players.js) calls showStart: two launcher racks pop up either side of the tank (46 px out, on the ground there)
  // and put on 30 seconds of fireworks: a build-up, three waves with quiet beats between, shaped breaks (pictures in stars) through it,
  // and a finale with the flag. It harms nothing, changes no ground and blocks nothing: the racks are drawn only, and the show is looks
  // only (Math.random, never the shared dice). It runs in the background, through aim, flight and settle, and holds nothing up; pausing
  // pauses it (it is stepped from step()). The racks stay up until the round ends; everything goes at round end or back to the menu.
  // It is local eye-candy: online the item use is replayed on every device (useItem, as for any item), the show itself is not in the
  // snapshot, and a device that joins mid-show simply has none.
  // Its stars are its own (fsP, a fixed pool of FS_MAX, never the game's sparks); FS_RES of them are kept for the shaped breaks.
  const FS_MAX = 1400, FS_RES = 380, FS_TRAIL = 950, FS_LEN = 30, FS_G = 100, FSW_R = Math.random;   // pool; kept for shapes; no trail sparks above this many; seconds; the shells' own gravity
  const FS_TW = 1, FS_STROBE = 2, FS_CRACK = 4, FS_TRL = 8, FS_SPLIT = 16, FS_SHAPE = 32, FS_HEAD = 64;   // star flags: twinkles out, strobes, pops at the end, leaves a trail, splits (crossette), part of a picture, a rising shell
  const fsP = []; for (let i = 0; i < FS_MAX; i++) fsP.push({ x: 0, y: 0, vx: 0, vy: 0, life: 0, max: 1, k: 0, g: 0, c: '', p: null, f: 0, sz: 1, ph: 0, wv: 0, n: 0, ev: null });   // allocated once
  let fsN = 0, fsShow = null, fsRacks = [], fsSmoke = [], fsClock = 0, fsTick = 0, fsCrT = 0, fsArt = null;
  const FS_KEY = { R: '#ff3a3a', W: '#ffffff', B: '#3f6bff', Y: '#ffd84f', G: '#5cff5a', N: '#d08a44', C: '#4ff0ff', K: '#dde2ee', P: '#ff4fd8', O: '#ff8a3c', V: '#b06bff' };
  // the pictures: one star per letter (FS_KEY colours), '.' for none. sz: how wide it opens, in px. wave: it ripples like cloth.
  const FS_SHAPES = {
    flag: { sz: 124, wave: 1.6, rows: ['BWBWBWBWBWRRRRRRRRRRRRRRR', 'BBWBWBWBWBWWWWWWWWWWWWWWW', 'BWBWBWBWBWRRRRRRRRRRRRRRR', 'BBWBWBWBWBWWWWWWWWWWWWWWW', 'BWBWBWBWBWRRRRRRRRRRRRRRR', 'BBWBWBWBWBWWWWWWWWWWWWWWW', 'BWBWBWBWBWRRRRRRRRRRRRRRR',
      'WWWWWWWWWWWWWWWWWWWWWWWWW', 'RRRRRRRRRRRRRRRRRRRRRRRRR', 'WWWWWWWWWWWWWWWWWWWWWWWWW', 'RRRRRRRRRRRRRRRRRRRRRRRRR', 'WWWWWWWWWWWWWWWWWWWWWWWWW', 'RRRRRRRRRRRRRRRRRRRRRRRRR'] },
    ufo: { sz: 82, rows: ['......CCCCC......', '....CCWWWWWCC....', '...CWWWWWWWWWC...', '.KKKKKKKKKKKKKKK.', 'KKYKKKYKKKYKKKYKK', '.KKKKKKKKKKKKKKK.', '....GG.G.G.GG....', '...G..G.G.G..G...', '..G..G..G..G..G..', '.G..G...G...G..G.'] },
    tree: { sz: 70, rows: ['.......Y.......', '......YYY......', '.......G.......', '......GGG......', '.....GRGGG.....', '....GGGGGBG....', '.....GGGGG.....', '....GGYGGGG....', '...GGGGGGRGG...', '..GBGGGGGGGGG..', '....GGGGGGG....', '...GGRGGGGYGG..', '..GGGGGGGBGGGG.', '.GGYGGGGGGGGRGG', '......NNN......', '......NNN......'] },
    baseball: { sz: 62, rows: ['.....WWWWW.....', '...WWWWWWWWW...', '..WRWWWWWWWRW..', '.WWRWWWWWWWRWW.', '.WWWRWWWWWRWWW.', 'WWWWRWWWWWRWWWW', 'WWWWRWWWWWRWWWW', 'WWWWRWWWWWRWWWW', 'WWWWRWWWWWRWWWW', 'WWWWRWWWWWRWWWW', '.WWWRWWWWWRWWW.', '.WWRWWWWWWWRWW.', '..WRWWWWWWWRW..', '...WWWWWWWWW...', '.....WWWWW.....'] },
    football: { sz: 80, rows: ['.......NNNNNNN.......', '....NNNNWNWNWNNNN....', '..NNNNNWWWWWWWNNNNN..', '.NNWNNNNWNWNWNNNNWNN.', 'NNNWNNNNNNNNNNNNNWNNN', 'NNNWNNNNNNNNNNNNNWNNN', '.NNWNNNNNNNNNNNNNWNN.', '..NNNNNNNNNNNNNNNNN..', '....NNNNNNNNNNNNN....', '.......NNNNNNN.......'] },
    rifle: { sz: 100, rows: ['............KKKKKK................', '............K....K.......K.........', 'KKK.......KKKKKKKKKKKKKKKKK.........', 'KKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKYY', 'KKKK......KKKKKKKKKKKKKKKKK........', 'KKK........KK..KKK................', '...........KK...KKK...............', '..........KK.....KKK..............', '.................KK...............'] },
    eagle: { sz: 104, rows: ['NN.......................NN', 'NNN.........WW..........NNN', '.NNNN......WWWY.......NNNN.', '.NNNNNN....WWW......NNNNNN.', '..NNNNNNN..NNN....NNNNNNN..', '..NNNNNNNNNNNNNNNNNNNNNNN..', '...NNNNNNNNNNNNNNNNNNNNN...', '....NNNNN.NNNNNNN.NNNNN....', '.....NNN...NNNNN...NNN.....', '............NNN............', '...........YNWNY...........', '..........Y.WWW.Y..........', '...........WWWWW...........'] },
    dragon: { sz: 132, rows: ['..................................YY.Y.....', '..........YYY.....................GGGGGG...', '........GGGGGGG..................GGGGWGGG..', '......GGGGYYYGGGG...............GGGGGGGGGRO', '.....GGG.......GGG.............GGGG..GGGRROOY', '....GGG.........GGG...........GGG....RRROOOYY', '...GGG...........GGG.........GGG......RROOY', '..GGG.............GGGG.....GGGG', '.GGY...............GGGGGGGGGGG', 'GGY..................YYYYYYY', 'Y'] },
    heart: { sz: 62, rows: ['..PPP...PPP..', '.PPPPP.PPPPP.', 'PPPPPPPPPPPPP', 'PPPPPPPPPPPPP', '.PPPPPPPPPPP.', '..PPPPPPPPP..', '...PPPPPPP...', '....PPPPP....', '.....PPP.....', '......P......'] },
    star: { sz: 66, rows: ['.......Y.......', '.......Y.......', '......YYY......', '......YYY......', 'YYYYYYYYYYYYYYY', '.YYYYYYYYYYYYY.', '...YYYYYYYYY...', '....YYYYYYY....', '....YYYYYYY....', '...YYYY.YYYY...', '...YYY...YYY...', '..YY.......YY..', '..Y.........Y..'] },
    smiley: { sz: 66, rows: ['....YYYYYYY....', '..YY.......YY..', '.Y...........Y.', '.Y...C...C...Y.', 'Y....C...C....Y', 'Y.............Y', 'Y.............Y', 'Y..R.......R..Y', '.Y..R.....R..Y.', '.Y...RRRRR...Y.', '..YY.......YY..', '....YYYYYYY....'] },
    peace: { sz: 66, rows: ['....WWWWWWW....', '..WW...W...WW..', '.W.....W.....W.', '.W.....W.....W.', 'W......W......W', 'W......W......W', 'W.....WWW.....W', 'W....W.W.W....W', 'W...W..W..W...W', '.W.W...W...W.W.', '.WW....W....WW.', '..WW...W...WW..', '....WWWWWWW....'] },
    tank: { sz: 84, rows: ['..........KKKKKKKKKKK', '.......GGGGG.........', '.....GGGGGGGGG.......', '..GGGGGGGGGGGGGGGG...', '.KKKKKKKKKKKKKKKKKK..', 'KK.W..W..W..W..W..KK.', '.KKKKKKKKKKKKKKKKKK..'] },
    saturn: { sz: 92, rows: ['..........OOOOO..........', '........OOYYYYYOO........', '.......OYYYYYYYYYO.....CC', '......OYYYYYYYYYYYO.CCC..', '..CCCCCCCCCCCCCCCCCCC....', 'CCC...OYYYYYYYYYYYO......', 'C.....OYYYYYYYYYYYO......', '.......OYYYYYYYYYO.......', '........OOYYYYYOO........', '..........OOOOO..........'] }
  };
  const FS_PICS = Object.keys(FS_SHAPES).filter(function (k) { return k !== 'flag'; });   // the flag is kept for the finale
  const FS_SETS = [[NEON[0], NEON[1]], [NEON[2], NEON[3]], [NEON[4], NEON[1]], [NEON[5], NEON[3]], ['#ff3a3a', '#ffffff', '#3f6bff'], [NEON[0], '#ffffff'], [NEON[1], NEON[4]], ['#ffd84f', NEON[2]]];   // colour pairs a break may take
  function fsAdd(x, y, vx, vy, life, c, p, k, g, f, sz, res) {          // a star from the pool, or null when it is full (res: may use the part kept for pictures)
    if (fsN >= (res ? FS_MAX : FS_MAX - FS_RES)) return null;
    const s = fsP[fsN++]; s.x = x; s.y = y; s.vx = vx; s.vy = vy; s.life = life; s.max = life; s.c = c; s.p = p; s.k = k; s.g = g; s.f = f; s.sz = sz; s.ph = 0; s.wv = 0; s.n = (FSW_R() * 64) | 0; s.ev = null;
    return s;
  }
  function fsDim(c, far) { return far ? fwMix(c, '#101828', 0.4) : c; }   // a distant shell's colours, dulled
  // ---- the item ----
  function showCan(t) { return !fsShow; }                                 // the picker: one show at a time
  function showStart(t, sd) {                                             // sd: the seed of its running order and every choice in it, so the show is the same show on every device                                                 // useItem: false if a show is already on (a replay from another device starts it regardless)
    if (fsShow && !NET.ghost) return false;
    if (!fsArt) { fsArt = { f: [0, 1, 2, 3].map(function (n) { const im = artImg('art/fx/parts/show-rack-' + n + '.png'); return im; }), fire: artImg('art/fx/parts/show-rack-fire.png') }; }
    if (fsRacks.length > 4) fsRacks.splice(0, fsRacks.length - 4);      // racks from an earlier show this round stay; at most six standing
    const L = fsRack(t, -1), R = fsRack(t, 1);
    const rr = rngOf(sd >>> 0); fsShow = { t: 0, own: t, R: [L, R], ev: fsProgram(rr), q: 0, em: [], box: [], rr: rr };
    snd('fwthoomp');                                                      // SOUND: the racks thump down
    return true;
  }
  function fsRack(t, dir) {                                               // a rack stood on the ground dir * 46 px from the tank
    const x = clamp(Math.round(t.x + dir * 46), 12, W - 13); let y = groundAt(x, Math.max(0, Math.round(t.y) - 60));
    for (let k = 0; k < 60 && y > 1 && solid(cell(x, y - 1)); k++) y--;   // up to the surface if that was inside a bank
    const r = { x: x, y: y, dir: dir, t: 0, fire: 0, own: t }; fsRacks.push(r); return r;
  }
  function showAi(t) {                                                    // aiKit: a computer lets one off after a kill, or now and then for the fun of it (rare)
    const k = t.pl.kills || 0, had = t.fwK === undefined ? k : t.fwK; t.fwK = k;
    if (fsShow || !(t.pl.items.show > 0)) return;
    if (k > had || Math.random() < 0.03) useItem(t, item('show'));        // off the shared dice: it is only for show, and the use is sent as any item is
  }
  function fsStop() { fsShow = null; fsRacks.length = 0; fsN = 0; fsSmoke.length = 0; }
  // ---- the running order: a build-up, three waves with quiet beats, a picture every second and a half, the finale ----
  function fsProgram(R) {
    const E = [], ev = function (at, k, o) { o = o || {}; o.at = at; o.k = k; E.push(o); }, pick = function (a) { return a[(R() * a.length) | 0]; };
    const shell = function (at, b, s, far) { ev(at, 's', { b: b, s: s, far: !!far }); };
    const KINDS = ['peony', 'chrys', 'ring', 'dring', 'palm', 'cross', 'strobe', 'willow', 'crackle'];
    const wave = function (a, b, rate) { for (let t = a; t < b; t += (0.5 + R()) / rate) shell(t, pick(KINDS), 0.65 + R() * 0.5, R() < 0.4); };
    ev(0.8, 'fount', { r: 0, d: 2.2 }); ev(1.0, 'fount', { r: 1, d: 2.2 });   // the build-up: fountains, single shells, a roman candle each side
    for (let t = 1.2; t < 6; t += 0.75 + R() * 0.4) shell(t, pick(['peony', 'ring', 'chrys', 'willow']), 0.75 + R() * 0.2, R() < 0.25);
    ev(2.3, 'candle', { r: 0, n: 6 }); ev(4.0, 'candle', { r: 1, n: 6 });
    wave(6, 12, 2.4); ev(7.2, 'candle', { r: 1, n: 8 }); ev(10.1, 'candle', { r: 0, n: 8 });
    shell(12.3, 'chrys', 1.35); ev(13.6, 'salute');                       // a quiet beat: one big shell, one bang
    wave(14, 20, 3); ev(15, 'fount', { r: 0, d: 2 }); ev(15.2, 'fount', { r: 1, d: 2 }); ev(17, 'candle', { r: 0, n: 7 }); ev(18.4, 'candle', { r: 1, n: 7 });
    shell(20.3, 'willow', 1.45);                                          // another: a great gold willow
    wave(22, 25, 3.6); ev(23, 'candle', { r: 0, n: 6 }); ev(23.3, 'candle', { r: 1, n: 6 });
    const pics = FS_PICS.slice(); for (let i = pics.length - 1; i > 0; i--) { const j = (R() * (i + 1)) | 0, q = pics[i]; pics[i] = pics[j]; pics[j] = q; }
    [4.6, 6.6, 8.1, 9.6, 11.1, 13.0, 14.6, 16.1, 17.6, 19.1, 21.0, 22.4, 23.9].forEach(function (t, i) { ev(t, 'pic', { name: pics[i % pics.length] }); });   // every picture once
    ev(25, 'finale');                                                     // the finale: a barrage from both racks, a wall of gold willows, the flag, the salutes, then quiet
    for (let t = 25; t < 27.6; t += 0.09 + R() * 0.08) shell(t, pick(['peony', 'chrys', 'dring', 'palm', 'cross', 'ring', 'strobe']), 0.8 + R() * 0.5, R() < 0.3);
    ev(25.2, 'fount', { r: 0, d: 3 }); ev(25.3, 'fount', { r: 1, d: 3 }); ev(25.4, 'candle', { r: 0, n: 10 }); ev(25.6, 'candle', { r: 1, n: 10 });
    ev(25.9, 'pic', { name: 'flag', mid: true });
    for (let i = 0; i < 7; i++) ev(26.6 + i * 0.07, 'wall', { i: i });
    for (let i = 0; i < 4; i++) ev(27.9 + i * 0.25 + R() * 0.1, 'salute');
    E.sort(function (a, b) { return a.at - b.at; }); return E;
  }
  // ---- launching ----
  function fsView() { const w = VW / zEff, h = VH / zEff; return { x: vx, y: vy, w: w, h: h }; }   // the part of the world on screen
  function fsSky(V, x, lo, hi, R) { const g = groundAt(x, 0); return Math.min(V.y + V.h * (lo + R() * (hi - lo)), g - 90); }   // a height in the sky band, well clear of the ground under it
  function fsMouth(r) { const p = Math.min(1, r.t / 0.4); return { x: r.x + r.dir * 8, y: r.y - 50 * (p < 1 ? p : 1) }; }
  function fsShell(r, tx, ty, ev, far) {                                  // a shell to (tx, ty), from rack r, or (far) up from behind the hills; ev: what it does there
    let x0, y0, T; const R = fsShow.rr, q1 = R(), q2 = R(), q3 = R();     // the show's own dice: the same three numbers either way
    if (far || !r) { x0 = tx + (q1 - 0.5) * 30; y0 = Math.max(ty + 60, Math.min(groundAt(tx, 0), fsView().y + fsView().h)); T = 0.9 + q2 * 0.4; }
    else { const m = fsMouth(r); x0 = m.x; y0 = m.y; T = 1.0 + q2 * 0.5; r.fire = 3; if (q3 < 0.3) snd('fwwhistle'); snd('fwthoomp'); }   // SOUND: launch thump; a whistle now and then
    const s = fsAdd(x0, y0, (tx - x0) / T, (ty - y0) / T - 0.5 * FS_G * T, T, far ? '#a08050' : '#ffe27a', null, 0, FS_G, FS_HEAD, far ? 1 : 2, ev.b === 'pic');
    if (s) { s.ev = ev; ev.far = !!far; }
    return s;
  }
  function fsRun(e) {                                                     // the running order says: now this
    const S = fsShow, V = fsView(), R = S.rr;                             // the show's own dice: where on the screen, which colours, which rack
    const rack = function (i) { const r = S.R[i === undefined ? (R() * 2) | 0 : i]; return r; };
    if (e.k === 's') { const rk = rack(), tx = V.x + V.w * (0.06 + R() * 0.88), ty = fsSky(V, tx, e.far ? 0.08 : 0.12, e.far ? 0.3 : 0.42, R); fsShell(rk, tx, ty, { b: e.b, s: e.s, c: FS_SETS[(R() * FS_SETS.length) | 0] }, e.far); return; }
    if (e.k === 'wall') { const tx = V.x + V.w * (0.1 + e.i * 0.8 / 6), ty = fsSky(V, tx, 0.36, 0.42, R); fsShell(rack(e.i & 1), tx, ty, { b: 'willow', s: 1, c: ['#ffd84f'] }, false); return; }
    if (e.k === 'salute') { const rk = rack(), tx = V.x + V.w * (0.2 + R() * 0.6); fsShell(rk, tx, fsSky(V, tx, 0.15, 0.35, R), { b: 'salute', s: 1 }, false); return; }
    if (e.k === 'pic') {                                                  // a picture, somewhere no other picture is
      const P = FS_SHAPES[e.name], half = P.sz / 2 + 12; let best = null;
      const tries = []; for (let k = 0; k < 10; k++) tries.push(R(), R());   // all ten tries' numbers drawn first: how many are used depends on this screen
      for (let k = 0; k < 10 && !best; k++) {
        const tx = e.mid ? V.x + V.w * (0.42 + tries[k * 2] * 0.16) : V.x + V.w * (0.15 + tries[k * 2] * 0.7), q = tries[k * 2 + 1], ty = Math.max(V.y + half + 8, fsSky(V, tx, e.mid ? 0.16 : 0.14, e.mid ? 0.22 : 0.34, function () { return q; })), ok = S.box.every(function (b) { return b.until < S.t || Math.abs(b.x - tx) > b.h + half || Math.abs(b.y - ty) > b.h * 0.6 + half * 0.6; });
        if (ok || k === 9) best = { x: tx, y: ty };
      }
      S.box.push({ x: best.x, y: best.y, h: half, until: S.t + 4.2 });
      fsShell(rack(best.x < S.own.x ? 0 : 1), best.x, best.y, { b: 'pic', name: e.name }, false); return;
    }
    if (e.k === 'candle') { S.em.push({ k: 'c', r: rack(e.r), n: e.n, next: 0 }); return; }
    if (e.k === 'fount') { S.em.push({ k: 'f', r: rack(e.r), d: e.d }); return; }
    if (e.k === 'finale') { snd('fwfinale'); return; }                    // SOUND: the finale's opening roar
  }
  // ---- the breaks ----
  function fsBall(x, y, n, V, cols, life, k, g, f, sz, far, ring, tilt, rot) {   // n stars thrown out as from a sphere (ring: all at the rim, as a tilted circle)
    const ct = Math.cos(rot || 0), st = Math.sin(rot || 0);
    for (let i = 0; i < n; i++) {
      const a = (i + (ring ? 0 : FSW_R() * 0.8)) / n * 6.283, u = FSW_R() * 2 - 1, sp = ring ? V : V * Math.sqrt(1 - u * u) * (0.88 + FSW_R() * 0.12);
      let ux = Math.cos(a) * sp, uy = Math.sin(a) * sp * (tilt || 1); const rx = ux * ct - uy * st; uy = ux * st + uy * ct; ux = rx;
      const c = fsDim(cols[i % cols.length], far);
      fsAdd(x, y, ux, uy, life * (0.85 + FSW_R() * 0.3), c, fwPal(c), k, g, f, sz);
    }
  }
  function fsBreak(x, y, e) {
    const far = !!e.far, s = (e.s || 1) * (far ? 0.55 : 1), z = far ? 1 : 2, cols = e.c || FS_SETS[0], b = e.b;
    if (b === 'pic') { fsPic(x, y, e.name); return; }
    if (b === 'pop') { fsBall(x, y, 7, 45, [e.c[0], '#ffffff'], 0.5, 3, 30, 0, 1, false); return; }   // a candle ball's little pop at the end
    fsAdd(x, y, 0, 0, 0.07, '#ffffff', null, 0, 0, 0, far ? 2 : 4 + (s > 1.1 ? 2 : 0));   // the flash at the heart
    if (b === 'peony') { fsBall(x, y, Math.round(44 * s), 125 * s, cols, 1.5, 2, 28, FS_TW, z, far); }
    else if (b === 'chrys') { fsBall(x, y, Math.round(34 * s), 130 * s, cols, 1.7, 2, 30, FS_TW | FS_TRL, z, far); }
    else if (b === 'ring') { fsBall(x, y, Math.round(32 * s), 110 * s, cols.slice(0, 1), 1.4, 2, 18, FS_TW, z, far, true, 0.35 + FSW_R() * 0.65, FSW_R() * 3); }
    else if (b === 'dring') { const t = 0.4 + FSW_R() * 0.6, r = FSW_R() * 3; fsBall(x, y, Math.round(30 * s), 125 * s, [cols[0]], 1.4, 2, 18, FS_TW, z, far, true, t, r); fsBall(x, y, Math.round(20 * s), 70 * s, [cols[1] || '#ffffff'], 1.4, 2, 18, FS_TW, z, far, true, t, r); }
    else if (b === 'willow') { fsBall(x, y, Math.round(40 * s), 95 * s, ['#ffd84f', '#ffe9a0'], 3.0, 1.3, 55, FS_TRL | FS_TW, z, far); }
    else if (b === 'palm') {                                              // thick arms, each a line of stars, drooping like fronds
      const arms = 7 + ((FSW_R() * 3) | 0), c = fsDim(cols[0], far);
      for (let a = 0; a < arms; a++) { const an = a / arms * 6.283 + FSW_R() * 0.3; for (let q = 0; q < 5; q++) { const v = 130 * s * (0.55 + q * 0.11); fsAdd(x, y, Math.cos(an) * v, Math.sin(an) * v - 20, 2.0, q === 4 ? '#ffffff' : c, q === 4 ? null : FW_GOLD, 1.5, 45, FS_TRL, z); } }
    }
    else if (b === 'cross') { fsBall(x, y, Math.round(12 * s + 2), 95 * s, cols, 1.2, 1.8, 20, FS_SPLIT, z, far); }
    else if (b === 'strobe') { fsBall(x, y, Math.round(40 * s), 85 * s, ['#ffffff', '#e8f0ff'], 2.4, 1.8, 10, FS_STROBE, z, far); if (!far) snd('fwcrackle'); }   // SOUND: glitter crackle
    else if (b === 'crackle') { fsBall(x, y, Math.round(48 * s), 60 * s, ['#ffe9a0', '#ffffff'], 1.1, 2.2, 12, FS_CRACK, 1, far); }
    else if (b === 'salute') { for (let i = 0; i < 14; i++) { const a = FSW_R() * 6.283, v = 120 + FSW_R() * 60; fsAdd(x, y, Math.cos(a) * v, Math.sin(a) * v, 0.25, '#ffffff', null, 4, 0, 0, 1); } fsAdd(x, y, 0, 0, 0.12, '#ffffff', null, 0, 0, 0, 10); skyFlash = Math.max(skyFlash, 0.22); snd('fwbreak'); return; }   // SOUND: a salute's bang
    if (!far && s >= 0.8) snd('fwbreak');                                 // SOUND: a shell breaking (the audio keeps it to a few a second)
    if (!far && s >= 1.3) skyFlash = Math.max(skyFlash, 0.1);
    if (!far && fsSmoke.length < 40) fsSmoke.push({ x: x, y: y, r: 6 + s * 6, life: 4, max: 4 });
  }
  function fsPic(x, y, name) {                                            // a picture: each star flies straight to its place, hangs there twinkling, and fades
    const P = FS_SHAPES[name], rows = P.rows, h = rows.length; let w = 0; for (let r = 0; r < h; r++) w = Math.max(w, rows[r].length);
    const sp = P.sz / w, K = 3.6;                                         // spacing; drag: travel = v / K, so each is thrown at its offset times K
    for (let r = 0; r < h; r++) for (let c = 0; c < rows[r].length; c++) {
      const ch = rows[r][c]; if (ch === '.') continue; const col = FS_KEY[ch] || '#ffffff', dx = (c - (w - 1) / 2) * sp, dy = (r - (h - 1) / 2) * sp;
      const s = fsAdd(x, y, dx * K, dy * K, 2.9 + FSW_R() * 0.3, col, fwPal(col), K, 0, FS_SHAPE | FS_TW, 2, true); if (!s) return;
      s.ph = c * 0.42; s.wv = P.wave || 0;
    }
    fsAdd(x, y, 0, 0, 0.1, '#ffffff', null, 0, 0, 0, 8, true); snd('fwbreak');   // SOUND: a picture shell's break
    if (fsSmoke.length < 40) fsSmoke.push({ x: x, y: y, r: 10, life: 4, max: 4 });
  }
  // ---- every tick (from step(); pausing stops it) ----
  function showStep() {
    if (state === 'menu' || state === 'shop' || state === 'over' || (fsRacks.length && tanks.indexOf(fsRacks[0].own) < 0)) { fsStop(); return; }   // the round is over: the racks go
    fsClock += DT; fsTick++;
    const S = fsShow;
    if (S) {
      S.t += DT;
      while (S.q < S.ev.length && S.ev[S.q].at <= S.t) fsRun(S.ev[S.q++]);
      for (let i = S.em.length - 1; i >= 0; i--) {                        // roman candles and fountains at the racks
        const m = S.em[i], mo = fsMouth(m.r);
        if (m.k === 'c') {
          m.next -= DT; if (m.next > 0) continue;
          const col = NEON[(S.rr() * NEON.length) | 0], pop = S.rr() < 0.4, b = fsAdd(mo.x, mo.y, m.r.dir * (10 + FSW_R() * 35), -(200 + FSW_R() * 70), 1.1 + FSW_R() * 0.4, col, null, 0, FS_G * 1.2, FS_HEAD, 3);
          if (b && pop) b.ev = { b: 'pop', c: [col] };
          m.r.fire = 3; m.next = 0.15 + S.rr() * 0.08; snd('candlepop');   // SOUND: a roman candle ball
          if (--m.n <= 0) S.em.splice(i, 1);
        } else {
          for (let q = 0; q < 3; q++) fsAdd(mo.x + (FSW_R() - 0.5) * 4, mo.y, (FSW_R() - 0.5) * 70, -(110 + FSW_R() * 110), 0.7 + FSW_R() * 0.5, '#ffe27a', FW_GOLD, 0.6, 120, FS_TW, 1);
          if (fsTick % 15 === 0) { light(mo.x, mo.y, 26, 0.12, 0.7); snd('fwcrackle'); }   // SOUND: a fountain's fizz
          m.d -= DT; if (m.d <= 0) S.em.splice(i, 1);
        }
      }
      if (S.t >= FS_LEN) fsShow = null;                                   // over: the racks stay up till the round ends
    }
    for (let i = 0; i < fsRacks.length; i++) {                            // the racks: pop up, stand on whatever ground is there
      const r = fsRacks[i]; r.t += DT; if (r.fire > 0) r.fire--;
      if (r.y < H - FLOOR && !solid(cell(r.x, r.y))) r.y = Math.min(H - FLOOR, r.y + 2);
      else for (let k = 0; k < 3 && r.y > 1 && solid(cell(r.x, r.y - 1)); k++) r.y--;
    }
    let crack = false;
    for (let i = fsN - 1; i >= 0; i--) {                                  // the stars
      const s = fsP[i]; s.life -= DT;
      if (s.life <= 0) {
        if (s.ev) fsBreak(s.x, s.y, s.ev);
        else if (s.f & FS_CRACK) { crack = true; fsAdd(s.x, s.y, 0, 0, 0.06, '#ffffff', null, 0, 0, 0, 2); }
        const L = fsP[--fsN]; fsP[fsN] = fsP[i]; fsP[i] = L; continue;    // swap it out: the pool never allocates
      }
      if (s.k) { const d = 1 - s.k * DT; s.vx *= d; s.vy *= d; }
      s.vy += s.g * DT; s.x += s.vx * DT; s.y += s.vy * DT;
      if (s.f & FS_SHAPE) { if (s.life < s.max * 0.3) s.vy += 14 * DT; continue; }   // a picture droops a little as it fades
      if (s.f & FS_HEAD) {                                                // a rising shell wobbles and spits sparks
        s.x += Math.sin(fsClock * 31 + s.n) * 0.35;
        if ((fsTick + s.n) & 1 && fsN < FS_TRAIL) fsAdd(s.x, s.y, (FSW_R() - 0.5) * 14, 8 + FSW_R() * 12, 0.3 + FSW_R() * 0.25, s.c, s.sz > 2 ? fwPal(s.c) : FW_EMBER, 1.5, 30, 0, 1);
      } else if ((s.f & FS_TRL) && (fsTick + s.n) % 4 === 0 && fsN < FS_TRAIL) fsAdd(s.x, s.y, s.vx * 0.05, s.vy * 0.05, 0.5 + FSW_R() * 0.3, s.c, s.p, 1, 12, FS_TW, 1);
      else if ((s.f & FS_SPLIT) && s.life < s.max - 0.55) {               // a crossette: each star splits in four
        const v = Math.sqrt(s.vx * s.vx + s.vy * s.vy) * 0.8 + 40, a0 = Math.atan2(s.vy, s.vx) + 0.785, c = s.c === '#ffffff' ? NEON[s.n % NEON.length] : '#ffffff';
        for (let q = 0; q < 4; q++) { const a = a0 + q * 1.571; fsAdd(s.x, s.y, Math.cos(a) * v, Math.sin(a) * v, 0.8, c, fwPal(c), 2, 20, FS_TW, s.sz); }
        s.life = 0.001; s.f = 0;
      }
    }
    if (crack && fsClock - fsCrT > 0.25) { fsCrT = fsClock; snd('fwcrackle'); }   // SOUND: a crackle cloud popping
    for (let i = fsSmoke.length - 1; i >= 0; i--) { const m = fsSmoke[i]; m.life -= DT; if (m.life <= 0) { fsSmoke.splice(i, 1); continue; } m.x += wind * 1.8 * DT; m.y -= 2 * DT; m.r += 3 * DT; }
  }
  // ---- drawing ----
  function drawShow() {                                                   // the sky part: stars and smoke, before the tanks and the ground
    if (fsSmoke.length) {
      for (let i = 0; i < fsSmoke.length; i++) { const m = fsSmoke[i], x = Math.round(m.x) - camXi, y = Math.round(m.y) - camYi, r = m.r; cx.globalAlpha = 0.06 * m.life / m.max; disc(x, y, r, '#a8a4b8'); disc(x - r * 0.5, y + r * 0.2, r * 0.6, '#a8a4b8'); disc(x + r * 0.45, y - r * 0.15, r * 0.55, '#a8a4b8'); }   // three faint overlapping puffs: a soft, lumpy cloud
      cx.globalAlpha = 1;
    }
    let last = ''; const vw = VW + 4, vh = VH + 4;
    for (let i = 0; i < fsN; i++) {
      const s = fsP[i], q = s.life / s.max;
      if ((s.f & FS_TW) && q < 0.3 && ((fsTick + s.n) & 3) === 0) continue;   // twinkling out
      if ((s.f & FS_STROBE) && ((fsTick + s.n) & 6) !== 0) continue;     // strobing: lit one beat in four
      let x = (s.x | 0) - camXi, y = (s.y | 0) - camYi; if (s.wv) y += Math.round(Math.sin(fsClock * 5 + s.ph) * s.wv);
      if (x < -4 || y < -4 || x > vw || y > vh) continue;
      const col = s.p ? s.p[Math.min(s.p.length - 1, ((1 - q) * s.p.length) | 0)] : s.c, z = q > 0.5 || (s.f & (FS_SHAPE | FS_HEAD)) ? s.sz : 1;
      if (col !== last) { cx.fillStyle = col; last = col; }
      cx.fillRect(x - (z >> 1), y - (z >> 1), z, z);
    }
  }
  function drawRacks() {                                                  // the racks, over the ground they stand on
    for (let i = 0; i < fsRacks.length; i++) {
      const r = fsRacks[i], x = r.x - camXi, y = r.y - camYi; if (x < -60 || x > VW + 60) continue;
      const p = Math.min(1, r.t / 0.4), q = p - 1, sc = p < 1 ? Math.max(0.05, 1 + 2.7 * q * q * q + 1.7 * q * q) : 1;   // pops up with a little overshoot
      const im = r.fire > 0 ? fsArt.fire : fsArt.f[((fsClock * 8) | 0) & 3];
      cx.save(); cx.translate(x, y); cx.scale(r.dir < 0 ? -1 : 1, sc);   // drawn facing right; the left one mirrored, so they lean away from the tank
      if (im && im.complete && im.naturalWidth) cx.drawImage(im, -36, -60);
      else fsRackDraw(r);
      cx.restore();
    }
  }
  function fsRackDraw(r) {                                                // until the painted rack loads: a stand of five tubes and a little flag
    cx.fillStyle = '#3a3048'; cx.fillRect(-20, -4, 3, 4); cx.fillRect(17, -4, 3, 4); cx.fillRect(-22, -8, 44, 4);
    for (let k = 0; k < 5; k++) for (let yy = 0; yy < 30; yy++) { cx.fillStyle = yy < 2 ? '#141226' : yy === 12 ? NEON[k % NEON.length] : '#8a6a4a'; cx.fillRect(-17 + k * 7 + (yy >> 3), -9 - yy, 4, 1); }
    if (r.fire > 0) { cx.fillStyle = '#ffe27a'; cx.fillRect(-4, -46, 12, 6); cx.fillStyle = '#ffffff'; cx.fillRect(-1, -44, 6, 3); }
    cx.fillStyle = '#c8ccd8'; cx.fillRect(24, -40, 1, 32);              // the flag on its pole, rippling
    for (let c = 0; c < 9; c++) { const o = Math.round(Math.sin(fsClock * 8 + c * 0.8)); for (let rr = 0; rr < 6; rr++) { cx.fillStyle = c < 4 && rr < 3 ? '#3f6bff' : rr & 1 ? '#ffffff' : '#ff3a3a'; cx.fillRect(25 + c, -40 + rr + o, 1, 1); } }
  }
