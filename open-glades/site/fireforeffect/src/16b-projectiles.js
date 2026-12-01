  // ---------- projectiles in flight: tiny pixel sprites pointed along the flight path ----------
  // Each shape is drawn nose to the right, one character per pixel; it is turned to 16 headings once, the first time it is needed,
  // and outlined in the dark shade after turning, so it reads on pale sky as the old dark-edged block did. No canvases per frame.
  const PJ_PAL = { o: '#141226', m: '#d8d2bc', w: '#fff3c4', b: '#6e5038', n: '#e0a040', f: '#5d6472', g: '#9aa3b4', G: '#d8dce8', y: '#ffce5c', r: '#e0524a', R: '#ff3a3a', P: '#ffd6d6', O: '#ff9a3c', Y: '#ffe27a', W: '#ffffff', s: '#8a94a6', p: '#ff4fd8', u: '#b06bff', c: '#4ff0ff', B: '#4a8fe0' };
  const PJ_ART = {                                                        // rows top to bottom, tail on the left, nose on the right
    shellS: ['bmmmn..', 'bmwwwnn', 'bmmmn..'],                         // a plain shell: base band, body, brass nose
    shellM: ['bmmmmn..', 'bmwwwwnn', 'bmmmmn..'],
    shellL: ['bbmmmmm...', 'bbmmmmmmn.', 'bbmwwwwwnn', 'bbmmmmmmn.', 'bbmmmmm...'],
    bomblet: ['s.ggg.', 'ssgGgg', 's.ggg.'],
    bomb: ['s...ggg...', '.s.ggggg..', '.ssgGGGggg', '.s.ggggg..', 's...ggg...'],     // a fin box on a short tail, a round body
    nuke1: ['ss..gyyg...', 'ss.ggyyggg.', 'sssggyyGggg', 'ss.ggyyggg.', 'ss..gyyg...'],
    nuke2: ['ss...gyyg....', 'ss.gggyyggg..', 'ss.gggyyGGgg.', 'sssgggyyGGggg', 'ss.gggyyGGgg.', 'ss.gggyyggg..', 'ss...gyyg....'],
    rocket: ['ff......', 'fGGGGGrr', 'ff......'],                           // slim: one pixel of body, fins at the tail, red nose
    rocketS: ['fGGr'],
    dart: ['ffGGGW'],                                                     // flechette: a thin steel dart
    tracer: ['OOYYW'],
    bolt: ['.RRRR.', 'RPPPPR', '.RRRR.'],                                 // blaster: no dark edge, it glows
    pellet: ['G'],
    mine: ['..r..', '.sss.', 'sGGGs'],
    sabot: ['ffGGGGGGWW', 'ffggggggGY'],                                 // the long-rod penetrator: a thin steel dart, a bright tip
    frag: ['bmfmfmfn..', 'bGfGfGfGnn', 'bmfmfmfn..'],                    // frag shell: a ribbed (notched) body that breaks into fragments
    shrap: ['fss'],                                                      // one fragment: a dark steel sliver
    sbomb: ['..ggg..', '.gBgGg.', 'ggBgGGg', '.gBggg.', '..ggg..'],      // shock bomb: a round shell with a blue band
    can: ['sgBgGs', 'sGBGGs', 'sgBggs']                                  // lightning rod / shock net: a short grey canister with a blue band
  };
  const PJ_GLOW = { bolt: 1 };                                            // drawn without the dark outline
  const PJ_TURN = { pellet: 0, mine: 0 };                                 // these do not turn with the flight path
  const PJ_LEN = { rocket: 8, rocketS: 4, 'rocket/nw': 8, 'rocket/no': 8, 'rocket/nb': 8, 'rocket/ny': 8 };   // where the flame sits behind the centre (the shape's length)
  const PJ_TINT = { water: { m: '#bfe6ff', n: '#8ac6ef', w: '#ffffff', b: '#4a8fe0' }, dirt: { m: '#c98a4a', n: '#a06a3a', w: '#e8b070', b: '#6e5038' }, mud: { m: '#8a7a5a', n: '#6e6046', w: '#b0a07a', b: '#4e4434' },
    fire: { m: '#ff9a3c', n: '#e0524a', w: '#ffe27a', b: '#8a3a2a', g: '#ff9a3c', G: '#ffe27a' }, emp: { m: '#8ad4ff', n: '#4a8fe0', w: '#c8fbff', b: '#3a5a90' }, laser: { G: '#ff7a6a' },   // lgb: a red seeker stripe
    nw: { r: '#ffffff' }, no: { r: '#ff9a3c' }, nb: { r: '#4a8fe0' }, ny: { r: '#ffce5c' } };   // shower rockets and the finale: the nose says what breaks out
  const PJ_SPR = {}, PJ_KIND = new WeakMap();
  // which sprite a weapon flies as: "shape" or "shape/tint"; any missing field falls back to a plain shell
  function projKind(w) {
    if (!w) return 'shellS';
    let k = PJ_KIND.get(w); if (k) return k;
    const id = w.id || '', r = w.r || 0;
    k = id === 'sabot' ? 'sabot' : id === 'frag' ? 'frag' : id === 'shrap' ? 'shrap' : id === 'sbomb' ? 'sbomb' : id === 'lrod' || id === 'snet' ? 'can'
      : id === 'shmirv' ? 'rocket/nw' : id === 'shnap' ? 'rocket/no' : id === 'shshock' ? 'rocket/nb' : id === 'finale' ? 'rocket/ny'
      : w.mine ? 'mine' : w.tracer ? 'tracer' : w.pball ? 'pball' : id === 'blaster' ? 'bolt' : id === 'buck' ? 'pellet' : id === 'flech' ? 'dart'
      : id === 'rsalvo' ? 'rocketS' : w.rocket || id === 'guided' || id === 'tomahawk' ? 'rocket'
      : id === 'nuke' ? 'nuke2' : id === 'bnuke' ? 'nuke1' : id === 'bomblet' ? 'bomblet' : id === 'napalm' ? 'bomb/fire' : id === 'lgb' ? 'bomb/laser' : id === 'mirv' || id === 'airbomb' || w.bomb ? 'bomb'
      : (r > 20 ? 'shellL' : r > 12 ? 'shellM' : 'shellS') + (w.fill === WATER ? '/water' : w.fill ? '/dirt' : w.mud ? '/mud' : w.napalm ? '/fire' : id === 'emp' ? '/emp' : '');
    PJ_KIND.set(w, k); return k;
  }
  // the pixels of one shape turned to heading d (0..15, 0 = right, clockwise as y runs down): { s: size, px: RGBA bytes }
  function projPixels(kind, d) {
    const sl = kind.indexOf('/'), shape = sl < 0 ? kind : kind.slice(0, sl), tint = sl < 0 ? null : PJ_TINT[kind.slice(sl + 1)];
    const art = PJ_ART[shape], th = art.length, tl = art[0].length, a = d * Math.PI / 8, ca = Math.cos(a), sa = Math.sin(a);
    const S = (Math.ceil(Math.sqrt(tl * tl + th * th)) + 4) & ~1, h = S / 2, col = new Array(S * S).fill(null);
    for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) {
      let hit = 0, best = null; const cnt = {};
      for (let sy = 0; sy < 3; sy++) for (let sx = 0; sx < 3; sx++) {      // 3x3 samples: a pixel is filled when about half of it is covered
        const dx = i + (sx + 0.5) / 3 - h - 0.5, dy = j + (sy + 0.5) / 3 - h - 0.5, u = dx * ca + dy * sa + tl / 2, v = -dx * sa + dy * ca + th / 2;
        const ui = Math.floor(u), vi = Math.floor(v); if (ui < 0 || vi < 0 || ui >= tl || vi >= th) continue;
        const ch = art[vi][ui]; if (ch === '.') continue;
        hit++; cnt[ch] = (cnt[ch] || 0) + (sx === 1 && sy === 1 ? 2.5 : 1); if (!best || cnt[ch] > cnt[best]) best = ch;   // the middle sample wins ties, so small details survive
      }
      if (hit >= 4) col[j * S + i] = best;
    }
    if (!PJ_GLOW[shape]) for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) {   // the dark edge, after turning, so it is always one clean pixel
      if (col[j * S + i]) continue;
      if ((i > 0 && col[j * S + i - 1] && col[j * S + i - 1] !== 'o') || (i < S - 1 && col[j * S + i + 1] && col[j * S + i + 1] !== 'o') || (j > 0 && col[j * S + i - S] && col[j * S + i - S] !== 'o') || (j < S - 1 && col[j * S + i + S] && col[j * S + i + S] !== 'o')) col[j * S + i] = 'o';
    }
    const px = new Uint8ClampedArray(S * S * 4);
    for (let q = 0; q < S * S; q++) { const ch = col[q]; if (!ch) continue; const hex = (tint && tint[ch]) || PJ_PAL[ch]; px[q * 4] = parseInt(hex.slice(1, 3), 16); px[q * 4 + 1] = parseInt(hex.slice(3, 5), 16); px[q * 4 + 2] = parseInt(hex.slice(5, 7), 16); px[q * 4 + 3] = 255; }
    return { s: S, px: px };
  }
  function projSprite(kind, d) {
    const set = PJ_SPR[kind] || (PJ_SPR[kind] = []); if (set[d]) return set[d];
    const P = projPixels(kind, d), c = document.createElement('canvas'); c.width = c.height = P.s;
    const k = c.getContext('2d'), im = k.createImageData(P.s, P.s); im.data.set(P.px); k.putImageData(im, 0, 0);
    c.h = P.s / 2; return (set[d] = c);                                 // the shape's middle is the middle of pixel (h, h)
  }
  // draws shot (or bullet) s, whose weapon is s.w, at view position px, py on context g
  function drawProjectile(g, s, px, py) {
    const kind = projKind(s.w), vx = s.vx || 0, vy = s.vy || 0;
    if (kind === 'pball') {                                               // a glowing ball that flickers: no heading
      const fl = ((tickN >> 1) + (px & 3)) & 1;
      g.fillStyle = fl ? 'rgba(255,79,216,.35)' : 'rgba(176,107,255,.3)'; g.fillRect(px - 2, py - 4, 5, 1); g.fillRect(px - 3, py - 3, 7, 1); g.fillRect(px - 4, py - 2, 9, 5); g.fillRect(px - 3, py + 3, 7, 1); g.fillRect(px - 2, py + 4, 5, 1);   // the halo, rows that do not overlap
      g.fillStyle = '#b06bff'; g.fillRect(px - 3, py - 1, 7, 3); g.fillRect(px - 1, py - 3, 3, 7); g.fillRect(px - 2, py - 2, 5, 5);
      g.fillStyle = '#ff4fd8'; g.fillRect(px - 2, py - 1, 5, 3); g.fillRect(px - 1, py - 2, 3, 5); g.fillStyle = '#ffd6f4'; g.fillRect(px - 1, py - 1, 3, 3); g.fillStyle = '#ffffff'; g.fillRect(px - (fl ? 1 : 0), py - 1, 1, 2);
      return;
    }
    const d = PJ_TURN[kind] === 0 ? 0 : (Math.round(Math.atan2(vy, vx) / (Math.PI / 8)) & 15) || 0;
    const L = PJ_LEN[kind];
    if (L) {                                                              // a rocket: a little flame behind the tail, a different length each frame
      const sp = Math.sqrt(vx * vx + vy * vy) || 1, ux = vx / sp, uy = vy / sp, fl = ((tickN + (px * 3 + py) ) & 3), n = (L > 5 ? 2 : 1) + (fl & 1) + (fl >> 1);
      for (let k = 0; k < n; k++) { const t = L / 2 + 1 + k; g.fillStyle = k === 0 ? '#ffffff' : k < 2 ? '#ffe27a' : '#ff9a3c'; g.fillRect(Math.round(px - ux * t), Math.round(py - uy * t), 1 + (L > 5 && k < 2 ? 1 : 0), 1 + (L > 5 && k < 2 ? 1 : 0)); }
    }
    const c = projSprite(kind, d); g.drawImage(c, px - c.h, py - c.h);
  }

