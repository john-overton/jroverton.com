  // ---------- fireworks: the ROMAN CANDLE, the SHOWER MIRV, SHOWER NAPALM and SHOWER SHOCK, and the FINALE ----------
  // ROMAN CANDLE (w.salvo + fwk 'candle'): six coloured balls out of the barrel one after another (fwVolley, from salvoStep); each lands as
  //   a small shell with a star-burst of its own colour on top.
  // The SHOWERS (w.fwb): a rocket that breaks at the top of its arc (updateShots calls fwBreak) into a big star-burst and a shower of
  //   little munitions fanned out to land spread under the break: white-hot phosphorus bomblets, molten napalm sprays, or shock balls.
  //   One that strikes something on the way up breaks there, tighter (fwBurst).
  // FINALE (fwk 'can'): a canister lands, throws a tube out to either side, and the three tubes fire a show over about five seconds
  //   (candle balls, a shower-MIRV break and a shower-napalm break each, smaller than the real ones), then one big break over the middle.
  // Everything that does harm is an ordinary shell in `shots` (shields, jello, walls, the camera, point defence all work), drawn here
  // (16-drawing skips any shell whose weapon has fwk). The stars of a break (fwStars) and their trails are looks only: they carry on into
  // the next turn like sparks and never hold the flight. fws (the finale's canister and tubes) does hold it. Nothing lives across turns.
  let fwStars = [], fwFl = [], fws = [], fwFade = 0, fwCrT = -1, fwBig = false;          // stars of the breaks; flashes (and crackle due); finales at work; how long fading trail sparks remain; the last crackle
  const FW_R = Math.random;                                               // looks only (stars, trails, glints), so off the shared dice
  const FW_CAP = 700, FW_MAXSTAR = 220;                                   // trail sparks stop at 700 of the 900, leaving room for the blasts; stars on screen at once
  const FW_GOLD = ['#ffffff', '#fff3c4', '#ffe27a', '#ffce5c', '#c8963c'], FW_ICE = ['#ffffff', '#c8fbff', '#8ad4ff', '#4ff0ff', '#4a8fe0'], FW_EMBER = ['#ffffff', '#ffe27a', '#ff9a3c', '#e0524a', '#a03a2a'];
  const FW_HOT = ['#ff4f4f', '#ff8a3c', '#ffb03c', '#ffe27a'], FW_SHOCKC = ['#ffffff', '#c8fbff', '#4ff0ff', '#8ad4ff', '#b06bff'];
  const FW_PHOS = []; for (let r = 5; r <= 10; r++) FW_PHOS.push({ id: 'phos', r: r, dmg: 12 + (r - 5) * 2.4, fwk: 'phos' });   // half-shell to shell: r 5..10, dmg 12..24
  const FW_SPRAY = { id: 'spray', r: 3, dmg: 3, fwk: 'spray' }, FW_SBALL = { id: 'sball', r: 3, fwk: 'sball', energy: true };   // a molten napalm drop (lays a patch of fire); a shock ball (no blast, a shock)
  const FW_FM = { id: 'fwrock', r: 4, fwk: 'rocket', fwb: 'phos', fin: true }, FW_FN = { id: 'fwrock', r: 4, fwk: 'rocket', fwb: 'spray', fin: true }, FW_BIG = { id: 'fwrock', r: 4, fwk: 'rocket', fwb: 'big', fin: true };   // the finale's own rockets: smaller showers; the last big break
  const FW_CW = WEAPONS.filter(function (w) { return w.id === 'candle'; })[0];   // the finale's tubes fire real candle balls
  const FW_PALS = new Map();
  function fwMix(a, b, k) { const x = parseInt(a.slice(1), 16), y = parseInt(b.slice(1), 16), f = function (s) { const u = x >> s & 255, v = y >> s & 255; return ('0' + Math.round(u + (v - u) * k).toString(16)).slice(-2); }; return '#' + f(16) + f(8) + f(0); }
  function fwPal(c) { let p = FW_PALS.get(c); if (!p) { p = [fwMix(c, '#ffffff', 0.3), c, c, c, fwMix(c, '#000000', 0.25), fwMix(c, '#000000', 0.45)]; FW_PALS.set(c, p); } return p; }   // a trail spark's colours as it ages: white-hot, its colour, dimming
  function fwSpark(x, y, vx, vy, life, pal, g, gl) {                    // a trail spark that fades through pal (fwTick recolours it); gl: glitters white now and then
    if (sparks.length >= FW_CAP) return;
    sparks.push({ x: x, y: y, vx: vx, vy: vy, life: life, max: life, col: pal[0], fc: pal, g: g, gl: gl ? 1 : 0 }); if (life > fwFade) fwFade = life;
  }
  function fwKid(s, o) { o.own = s ? s.own || null : null; if (s && s.by !== undefined) o.by = s.by; return o; }   // a sub-munition keeps its firer (and a cook-off's killer) for the credit
  // ---- launching ----
  function fwVolley(t, sv) {                                              // one ball of a roman candle (salvoStep); false if this salvo is not one
    const w = sv.w; if (w.fwk !== 'candle') return false;
    const m = muzzle(t), n = w.salvo - sv.left, a = (t.a + (rnd() * 2 - 1) * 2) * Math.PI / 180, v = speedOf(t.p) * (1 + (rnd() * 2 - 1) * 0.03);   // each ball within 3% of the power and 2 degrees of the aim
    const hue = n % NEON.length, c = Math.cos(a), s = Math.sin(a), col = NEON[hue];
    shots.push({ x: m.x, y: m.y, vx: c * v, vy: -s * v, w: w, own: t, t: 0, wet: false, kid: true, hue: hue });
    for (let i = 0; i < 9; i++) fwSpark(m.x, m.y, c * (30 + FW_R() * 60) + (FW_R() - 0.5) * 40, -s * (30 + FW_R() * 60) + (FW_R() - 0.5) * 40, 0.3 + FW_R() * 0.3, fwPal(col), 0.3, i & 1);
    smoke(m.x, m.y, 1.5 + FW_R() * 1.5, 0.5 + FW_R() * 0.4, c * 10, -s * 10 - 4);
    light(m.x, m.y, 22, 0.1); t.flash = 0; shake = Math.max(shake, 0.8);
    snd('fwthoomp');                                                           // SOUND: roman candle thoomp (a soft hollow "thoomp" with a short fizz)
    sv.next = w.gap || 0.22; --sv.left; return true;
  }
  function fwRise(x, y, vx, h, w, s, hue) {                               // a rocket (or candle ball) straight up out of a finale tube, to break (or turn over) about h above
    const v = Math.sqrt(2 * GRAV * h);
    shots.push(fwKid(s, { x: x, y: y, vx: vx, vy: -v, w: w, t: 1, wet: false, kid: true, hue: hue }));
  }
  // ---- what the shells do when they come down (burst hands them over) ----
  function fwBurst(x, y, w, s) {
    const k = w.fwk;
    if (w.fwb) { let y0 = y - 4; for (let q = 0; q < 24 && y0 > 2 && solid(cell(x, y0)); q++) y0--; fwBreak(x, y0, w, s, 0.5); return; }   // a shower rocket that struck something on the way up breaks there, tighter
    if (k === 'can') { fwCan(x, y, w, s); return; }
    if (k === 'sball') { fwZap(x, y, s); return; }
    blast(x, y, w);                                                       // candle balls, bomblets and sprays are real (small) shells
    if (k === 'candle') { const col = NEON[((s && s.hue) || 0) % NEON.length]; fwShow(x, y - w.r * 0.6, 'pop', 0.8, col); }
    else if (k === 'phos') fwShow(x, y - 3, 'gold', w.r / 10);
    else if (k === 'spray') fwFire(x, y, s);
  }
  function fwFire(x, y, s) {                                              // a molten drop lays a small patch of napalm (as w.napalm does, smaller)
    const r = 4;
    for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) { const px = x + dx, py = y + dy; if (dx * dx + dy * dy > r * r || px < 0 || px >= W || py < 0 || py >= H - FLOOR) continue; if (G[py * W + px] === 0) G[py * W + px] = FIRE | 7 << 3; }
    for (let k = 0; k < 10; k++) throwGrain(x + (rnd() - 0.5) * 4, y - 2 - rnd() * 3, FIRE | 7 << 3, x, y + 6, 55);
    fires.push({ x: x, y: y, own: s ? cred(s) : blame }); if (fires.length > 40) fires.shift();   // whose fire it is, for a volley's credit (fireOwner)
    if (tickN % 3 === 0) snd('ignite');
  }
  function fwZap(x, y, s) {                                               // a shock ball lands: a pop, a scorch, and a shock
    for (let dy = -3; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++) {
      const px = x + dx, py = y + dy; if (dx * dx + dy * dy > 9 || px < 0 || px >= W || py < 0 || py >= H - FLOOR) continue;
      const i = py * W + px, m = G[i] & 7; if ((m === DIRT || m === LOOSE) && rnd() < 0.8) G[i] = m | SCORCH << 3;
    }
    fwShow(x, y - 3, 'zap', 0.5); light(x, y - 4, 30, 0.14);
    shockAt(x, y, 22, 16, s);                                             // shock damage; water carries it (11d-electric.js)
    snd('shockfizz');                                                         // SOUND: shock ball pop (a small electric snap)
  }
  // the top of a shower rocket's arc: the break, and the shower. k: how widely they spread (1 at the top, less when it struck early)
  function fwBreak(x, y, w, s, k) {
    const b = w.fwb, fin = !!w.fin;
    if (state === 'flight' && hits.length < 80) hits.push(Math.round(x), Math.round(y));   // keep the break in view while the shower comes down
    if (b === 'big') { fwShow(x, y, 'big', 1); return; }
    const n = fin ? 8 + (rnd() * 5 | 0) : b === 'phos' ? 15 + (rnd() * 16 | 0) : b === 'spray' ? 20 + (rnd() * 11 | 0) : 14 + (rnd() * 7 | 0);
    const half = (fin ? 85 : b === 'phos' ? 180 : 150) * k, svx = s ? s.vx * 0.15 : 0;   // half the width they land over; a little of the rocket's own way
    for (let i = 0; i < n; i++) {
      const off = ((i + 0.5) / n - 0.5) * 2 * half + (rnd() - 0.5) * half / n * 1.6, vy = -15 - rnd() * 35 - (k < 1 ? 40 : 0);   // evenly over the width, each nudged a little; a pop upward first
      const gy = groundAt(x + off, Math.max(0, Math.round(y))), h = Math.max(4, gy - y), T = (-vy + Math.sqrt(vy * vy + 2 * GRAV * h)) / GRAV;   // how long it falls to the ground under its spot
      const ww = b === 'phos' ? FW_PHOS[(rnd() * FW_PHOS.length) | 0] : b === 'spray' ? FW_SPRAY : FW_SBALL;
      shots.push(fwKid(s, { x: x + (rnd() - 0.5) * 4, y: y + (rnd() - 0.5) * 4, vx: clamp(off / T, -320, 320) + svx, vy: vy, w: ww, t: 1, wet: false, kid: true, hue: i }));
    }
    fwShow(x, y, b, fin ? 0.6 : k < 1 ? 0.6 : 1);
    shake = Math.max(shake, fin ? 1.5 : 3);
  }
  // ---- the FINALE ----
  function fwCan(x, y, w, s) {                                            // the canister has landed: it sits up, and soon throws out its two partners
    let y0 = y; for (let q = 0; q < 30 && y0 > 6 && solid(cell(x, y0)); q++) y0--;   // up out of whatever it sank into
    for (let q = 0; q < 6; q++) smoke(x + (rnd() - 0.5) * 8, y0, 2 + rnd() * 2, 0.6 + rnd() * 0.4, (rnd() - 0.5) * 14, -8 - rnd() * 8);
    for (let q = 0; q < 8; q++) fwSpark(x, y0 - 2, (FW_R() - 0.5) * 60, -20 - FW_R() * 40, 0.3 + FW_R() * 0.2, FW_EMBER, 0.6, 0);
    const own = s ? s.own || null : null, by = s && s.by !== undefined ? s.by : undefined;
    const ev = [], OFF = [0.9, 1.5, 2.0], ORD = [1, 0, 2];               // the middle tube opens the show, then the left, then the right
    for (let q = 0; q < 3; q++) { const i = ORD[q], o = OFF[q] + rnd() * 0.15; ev.push({ at: o, i: i, k: 'c' }, { at: o + 0.45, i: i, k: 'c' }, { at: o + 1.2, i: i, k: 'm' }, { at: o + 2.2, i: i, k: 'n' }); }
    ev.push({ at: 4.7, i: 1, k: 'B' }); ev.sort(function (a, b) { return a.at - b.at; });
    const c = { x: x, y: y0, vx: 0, vy: 0, set: true, fl: 0, col: NEON[0] }; fwClear(c);
    fws.push({ x: x, t: 0, own: own, by: by, ev: ev, q: 0, thrown: false, tb: [null, c, null] });
    light(x, y0 - 4, 24, 0.12); snd('thud');                              // SOUND: finale canister lands (a heavy cardboard thump)
  }
  function fwFinale(F) {                                                  // one tick of a finale; true when its show is over
    F.t += DT;
    if (!F.thrown && F.t >= 0.3) {                                        // two more tubes thrown out of it, one each way, a short hop
      F.thrown = true; const c = F.tb[1], v0 = Math.sqrt(2 * GRAV * 14), T = 2 * v0 / GRAV;
      for (let sd = -1; sd <= 1; sd += 2) F.tb[sd < 0 ? 0 : 2] = { x: c.x, y: c.y - 6, vx: sd * 70 / T, vy: -v0, set: false, fl: 0, col: NEON[sd < 0 ? 2 : 4], spin: 0 };
      for (let q = 0; q < 10; q++) fwSpark(c.x, c.y - 6, (FW_R() - 0.5) * 90, -20 - FW_R() * 50, 0.3 + FW_R() * 0.3, FW_EMBER, 0.6, 0);
      smoke(c.x, c.y - 4, 3, 0.6, 0, -6); light(c.x, c.y - 6, 22, 0.1); snd('candlepop');   // SOUND: finale canister kicks its partners out (a double pyro pop)
    }
    for (let i = 0; i < 3; i++) {
      const b = F.tb[i]; if (!b) continue; if (b.fl > 0) b.fl -= DT;
      if (b.set) { if (b.y < H - FLOOR && !solid(cell(Math.round(b.x), Math.round(b.y) + 1))) b.y += 1; continue; }   // sits on the ground, and goes down with it
      b.spin += DT * 9; b.vy += GRAV * DT;
      const nx = clamp(b.x + b.vx * DT, 4, W - 5), ny = b.y + b.vy * DT;
      if (solid(cell(Math.round(nx), Math.round(b.y)))) b.vx = 0; else b.x = nx;   // a bank in the way: it stops going sideways
      if (b.vy > 0 && (ny >= H - FLOOR || solid(cell(Math.round(b.x), Math.round(ny) + 1)))) {   // landed: stands up where it is
        let gy = Math.min(Math.round(ny), H - FLOOR); for (let q = 0; q < 30 && gy > 6 && solid(cell(Math.round(b.x), gy)); q++) gy--;
        b.y = gy; b.set = true; b.vx = 0; b.vy = 0; fwClear(b); smoke(b.x, b.y, 2, 0.5, 0, -6); snd('thud');   // SOUND: a tube lands (a dull thump)
        if (state === 'flight' && hits.length < 80) hits.push(Math.round(b.x), Math.round(b.y));
      } else if (b.vy < 0 && solid(cell(Math.round(b.x), Math.round(ny) - 4))) b.vy = 0; else b.y = ny;
      if (F.t > 6) b.set = true;                                          // never hold the show up
    }
    while (F.q < F.ev.length && F.ev[F.q].at <= F.t) {
      const e = F.ev[F.q], b = F.tb[e.i]; if (!b || !b.set) break;       // a tube still in the air fires when it is down
      F.q++; fwTube(F, b, e);
    }
    return F.q >= F.ev.length;
  }
  function fwClear(b) {                                                  // a tube that came down on a tank tips off it, to the side, onto the ground
    for (let i = 0; i < tanks.length; i++) {
      const t = tanks[i]; if (!t.alive || Math.abs(t.x - b.x) >= 16 || b.y < t.y - 40 || b.y > t.y + 6) continue;
      const nx = clamp(t.x + (b.x >= t.x ? 17 : -17), 4, W - 5); let gy = groundAt(nx, Math.max(0, Math.round(t.y) - 30)) - 1;
      if (gy < t.y - 30 || Math.abs(nx - t.x) < 16) continue; b.x = nx; b.y = gy;   // no room beside it (a wall): leave it, it fires from above the roof
    }
  }
  function fwTube(F, b, e) {                                              // a finale tube fires
    let y = b.y - 9; for (let i = 0; i < tanks.length; i++) { const t = tanks[i]; if (t.alive && Math.abs(t.x - b.x) < 15 && y > t.y - 40 && y < t.y + 4) y = Math.min(y, t.y - KINDS[t.kind || 0].hh * 2 - 3); }   // a tank over the tube: it fires from above the roof, not into the hull
    const x = b.x, s = { own: F.own, by: F.by, vx: 0 }, out = b === F.tb[0] ? -1 : b === F.tb[2] ? 1 : (rnd() < 0.5 ? -1 : 1);
    if (e.k === 'c') {                                                    // a candle ball arcs a little outward and lands near by
      const hue = (rnd() * NEON.length) | 0, h = 60 + rnd() * 40, v = Math.sqrt(2 * GRAV * h);
      shots.push(fwKid(s, { x: x, y: y, vx: out * (20 + rnd() * 25), vy: -v, w: FW_CW, t: 1, wet: false, kid: true, hue: hue })); b.col = NEON[hue];
      snd('fwthoomp');                                                         // SOUND: roman candle thoomp
    } else {                                                              // a rocket, straight up
      const w = e.k === 'm' ? FW_FM : e.k === 'n' ? FW_FN : FW_BIG, h = e.k === 'B' ? 180 + rnd() * 20 : 110 + rnd() * 50;
      fwRise(x, y, (rnd() - 0.5) * 8, h, w, s, 0); b.col = e.k === 'n' ? '#ff8a3c' : '#ffffff';
      snd('fwwhistle');                                                      // SOUND: firework launch whistle (a rising shriek)
    }
    b.fl = 0.25; light(x, y, 22, 0.1); smoke(x, y, 2, 0.5, 0, -10); shake = Math.max(shake, 0.8);
    for (let q = 0; q < 6; q++) fwSpark(x, y, (FW_R() - 0.5) * 30, -30 - FW_R() * 60, 0.25 + FW_R() * 0.2, b.col === '#ffffff' ? FW_GOLD : fwPal(b.col), 0.5, 0);
    snd('fwthoomp');                                                          // SOUND: finale mortar tube thump
  }
  // ---- the looks of a break ----
  function fwStar(x, y, vx, vy, life, col, pal, drag, g, tr, gl, cr, hot) {
    if (fwStars.length >= (fwBig ? FW_MAXSTAR + 120 : FW_MAXSTAR)) return;   // the grand finale's break always gets its stars
    fwStars.push({ x: x, y: y, vx: vx, vy: vy, life: life, max: life, col: col, pal: pal, k: drag, g: g, tr: tr, gl: gl, cr: cr, hot: hot, n: (FW_R() * 8) | 0 });
  }
  function fwRing(x, y, n, V, cols, life, drag, g, tr, gl, cr, hot, solidR) {   // n stars thrown out as from a sphere (thickest at the rim); solidR: all at the rim, a ring
    for (let i = 0; i < n; i++) {
      const a = (i + FW_R() * 0.7) / n * 6.283, u = FW_R() * 2 - 1, sp = V * (solidR ? 0.92 + FW_R() * 0.08 : Math.sqrt(1 - u * u) * (0.9 + FW_R() * 0.1)), col = cols[i % cols.length];
      fwStar(x, y, Math.cos(a) * sp, Math.sin(a) * sp, life * (0.8 + FW_R() * 0.4), col, gl ? FW_GOLD : fwPal(col), drag, g, tr, gl, cr, hot);
    }
  }
  function fwShow(x, y, kind, sz, col) {                                  // sz: 1 full size, less for the finale's and the impacts'
    if (kind === 'pop') {                                                 // a candle ball's star-burst on its blast
      fwRing(x, y, 14, 95, [col, col, '#ffffff'], 0.9, 2.6, 0.2, 3, false, false, false);
      fwFl.push({ x: x, y: y, r: 6, t: 0, dur: 0.12, col: col }); return;
    }
    if (kind === 'gold') { fwRing(x, y, Math.round(5 + sz * 4), 50, FW_GOLD, 0.5, 3, 0.2, 5, true, false, false); fwFl.push({ x: x, y: y, r: 3 + sz * 3, t: 0, dur: 0.1, col: '#fff3c4' }); return; }   // a bomblet's white-gold flash
    if (kind === 'zap') { fwRing(x, y, 6, 60, FW_ICE, 0.35, 3, 0.1, 6, false, false, false); fwFl.push({ x: x, y: y, r: 4, t: 0, dur: 0.18, col: '#c8fbff', zap: 3 }); return; }
    const big = kind === 'big', R = big ? 1 : sz;
    if (kind === 'phos') {                                                // multicoloured peony round a white-gold glitter heart that crackles as it dies
      const c0 = (rnd() * NEON.length) | 0, cols = [NEON[c0], NEON[(c0 + 2) % NEON.length], NEON[(c0 + 4) % NEON.length], '#ffffff'];
      fwRing(x, y, Math.round(40 * R), 150 * Math.sqrt(R), cols, 1.4, 2.2, 0.16, 4, false, false, false);
      fwRing(x, y, Math.round(10 * R), 70 * Math.sqrt(R), FW_GOLD, 1.7, 2, 0.12, 3, true, true, false);
      fwFl.push({ x: x, y: y, r: 7 * R + 3, t: 0, dur: 0.14, col: '#ffffff', cr: 1.15 });
      light(x, y, Math.round(110 * R), 0.35); snd('fwbreak');       // SOUND: big firework break (a deep boom, then a crackle)
    } else if (kind === 'spray') {                                        // red-orange willow: heavy, drooping, trailing flame
      fwRing(x, y, Math.round(30 * R), 120 * Math.sqrt(R), FW_HOT, 1.5, 1.8, 0.3, 3, false, false, true);
      fwFl.push({ x: x, y: y, r: 6 * R + 3, t: 0, dur: 0.14, col: '#ffe27a' });
      light(x, y, Math.round(100 * R), 0.35); snd('fwbreak');       // SOUND: big firework break (a deep boom, a roar of flame)
    } else if (kind === 'shock') {                                        // electric blue-white: quick, strobing, arcs from the heart
      fwRing(x, y, Math.round(30 * R), 160 * Math.sqrt(R), FW_SHOCKC, 1.0, 2.6, 0.1, 3, false, true, false);
      fwFl.push({ x: x, y: y, r: 10 * R + 4, t: 0, dur: 0.35, col: '#c8fbff', zap: 7, cr: 0.6 });
      light(x, y, Math.round(100 * R), 0.4); snd('shockblast');                 // SOUND: electric firework break (a sharp crack and a buzz)
    } else if (big) {                                                     // the grand finale: rings in three colours and a golden willow, crackling
      const c0 = (rnd() * NEON.length) | 0; fwBig = true;
      fwRing(x, y, 40, 190, [NEON[c0], NEON[(c0 + 3) % NEON.length]], 1.8, 1.9, 0.14, 3, false, false, false, true);
      fwRing(x, y, 28, 120, [NEON[(c0 + 1) % NEON.length], '#ffffff'], 1.6, 2, 0.14, 3, false, false, false, true);
      fwRing(x, y, 30, 90, FW_GOLD, 2.6, 1.4, 0.3, 2, true, true, false);
      fwFl.push({ x: x, y: y, r: 12, t: 0, dur: 0.2, col: '#ffffff', cr: 1.6 });
      fwBig = false; light(x, y, 160, 0.6, 1.2); shake = Math.max(shake, 4); snd('fwfinale');   // SOUND: grand finale break (a huge boom, then a long crackle)
    }
  }
  // ---- every tick ----
  function fwTick() {
    if (fwFade > 0) {                                                     // trail sparks fade through their colours, and glitter
      fwFade -= DT;
      for (let i = 0; i < sparks.length; i++) { const p = sparks[i]; if (!p.fc) continue; const L = p.fc.length; p.col = p.gl && ((tickN + i) & 3) === 0 ? '#ffffff' : p.fc[Math.min(L - 1, ((1 - p.life / p.max) * L) | 0)]; }
    }
    let crack = false;
    for (let i = fwStars.length - 1; i >= 0; i--) {
      const p = fwStars[i]; p.life -= DT;
      const f = 1 - p.k * DT; p.vx = p.vx * f + wind * 0.5 * DT; p.vy = p.vy * f + GRAV * p.g * DT; p.x += p.vx * DT; p.y += p.vy * DT;
      if (p.life <= 0 || p.x < -40 || p.x > W + 40 || p.y >= H || (p.y >= 0 && solid(cell(p.x | 0, p.y | 0)))) {
        if (p.cr && p.life <= 0) { crack = true; for (let q = 0; q < 3; q++) fwSpark(p.x, p.y, (FW_R() - 0.5) * 50, (FW_R() - 0.5) * 50, 0.12 + FW_R() * 0.1, FW_GOLD, 0, 1); }   // crackle: each pops in a little burst of white
        fwStars.splice(i, 1); continue;
      }
      if ((tickN + p.n) % p.tr === 0) {                                   // its trail: sparks left hanging in the air behind it
        if (p.hot) ember(p.x, p.y, p.vx * 0.05 + (FW_R() - 0.5) * 6, p.vy * 0.05, 0.35 + FW_R() * 0.35, 0.05);
        else fwSpark(p.x, p.y, p.vx * 0.06 + (FW_R() - 0.5) * 5, p.vy * 0.06 + (FW_R() - 0.5) * 5, 0.35 + FW_R() * 0.35, p.pal, 0.05, p.gl);
      }
    }
    if (crack && time - fwCrT > 0.12) { fwCrT = time; snd('fwcrackle'); }  // SOUND: glitter crackle (a fizzing patter of tiny pops)
    for (let i = fwFl.length - 1; i >= 0; i--) { const L = fwFl[i]; L.t += DT; if (L.cr && L.t >= L.cr) { L.cr = 0; snd('fwcrackle'); } if (L.t > Math.max(L.dur, L.cr || 0)) fwFl.splice(i, 1); }   // SOUND: glitter crackle, a beat after a big break
    if (state !== 'flight') return;
    for (let i = 0; i < shots.length; i++) {                              // the shells' own trails
      const s = shots[i], w = s.w; if (!w.fwk || s.wet) continue;
      const k = w.fwk, ph = tickN + i;
      if (k === 'candle') {
        const col = NEON[(s.hue || 0) % NEON.length];
        if (ph & 1) fwSpark(s.x, s.y, -s.vx * 0.05 + (FW_R() - 0.5) * 12, -s.vy * 0.05 + (FW_R() - 0.5) * 12, 0.5 + FW_R() * 0.35, fwPal(col), 0.1, ph % 5 === 0);
        if (ph % 6 === 0) light(s.x, s.y, 16, 0.08, 0.6);
      } else if (k === 'rocket') {
        if (sparks.length < FW_CAP) ember(s.x, s.y + 1, -s.vx * 0.15 + (FW_R() - 0.5) * 14, -s.vy * 0.15 + (FW_R() - 0.5) * 14, 0.2 + FW_R() * 0.2, 0.3);
        if (ph % 5 === 0) smoke(s.x, s.y, 1 + FW_R(), 0.4 + FW_R() * 0.3, 0, -3);
        if (s.t < 1.2 && !s.fwL) { s.fwL = 1; snd('fwwhistle'); }           // SOUND: firework launch whistle (a rising shriek)
      } else if (k === 'phos') { if (ph % 3 === 0) fwSpark(s.x, s.y, (FW_R() - 0.5) * 8, (FW_R() - 0.5) * 8, 0.45 + FW_R() * 0.3, FW_GOLD, 0.02, 1); }
      else if (k === 'spray') { if ((ph & 1) && sparks.length < FW_CAP) ember(s.x, s.y, (FW_R() - 0.5) * 10, -6 - FW_R() * 10, 0.25 + FW_R() * 0.2, -0.1); if (ph % 9 === 0) smoke(s.x, s.y, 1, 0.4, 0, -4); }
      else if (k === 'sball') { if (ph % 3 === 0) fwSpark(s.x, s.y, (FW_R() - 0.5) * 50, (FW_R() - 0.5) * 50, 0.15 + FW_R() * 0.1, FW_ICE, 0, 1); if (ph % 40 === 0) snd('shockfizz'); }   // SOUND: shock balls fizz
      else if (k === 'can' && (ph & 1)) fwSpark(s.x, s.y, (FW_R() - 0.5) * 10, (FW_R() - 0.5) * 10, 0.3, FW_EMBER, 0.1, 0);   // its fuse
    }
    for (let i = fws.length - 1; i >= 0; i--) if (fwFinale(fws[i])) fws.splice(i, 1);
  }
  function fwBusy() { return fws.length > 0; }                            // the finale's show holds the flight; the stars do not
  // ---- drawing ----
  function drawFw() {
    const yT = Math.ceil(camOY);
    for (let i = 0; i < shots.length; i++) {                              // the shells that 16-drawing leaves to us
      const s = shots[i], w = s.w; if (!w.fwk) continue;
      const x = Math.round(s.x) - camXi, y = Math.round(s.y) - camYi; if (y < yT + 2) continue;
      const k = w.fwk, fl = (tickN + i) & 1;
      if (k === 'candle') {                                               // a glowing coloured ball
        const c = NEON[(s.hue || 0) % NEON.length]; cx.fillStyle = c; cx.fillRect(x - 1, y - 2, 3, 5); cx.fillRect(x - 2, y - 1, 5, 3);
        cx.fillStyle = fl ? '#ffffff' : fwPal(c)[0]; cx.fillRect(x - 1, y - 1, 3, 3); cx.fillStyle = '#ffffff'; cx.fillRect(x, y, 1, 1);
      } else if (k === 'rocket') {                                        // a stick rocket, nose along its flight, a flame at its tail
        const v = Math.sqrt(s.vx * s.vx + s.vy * s.vy) || 1, ux = s.vx / v, uy = s.vy / v;
        line(x - ux * 7, y - uy * 7, x - ux * 2, y - uy * 2, '#8a6a4a'); line(x - ux * 4, y - uy * 4, x, y, w.fwb === 'spray' ? '#e0524a' : w.fwb === 'shock' ? '#4ff0ff' : '#ff4fd8', 2);
        cx.fillStyle = fl ? '#ffe27a' : '#ffffff'; cx.fillRect(Math.round(x - ux * 6) - 1, Math.round(y - uy * 6), 2, 2);
      } else if (k === 'phos') {                                          // white-hot phosphorus
        const z = w.r >= 8 ? 3 : 2; cx.fillStyle = fl ? '#fff3c4' : '#ffe27a'; cx.fillRect(x - 1, y - 1, z, z); cx.fillStyle = '#ffffff'; cx.fillRect(x - (z > 2 ? 0 : 1), y - (z > 2 ? 0 : 1), 1, 1);
      } else if (k === 'spray') {                                         // a molten droplet
        cx.fillStyle = '#e0524a'; cx.fillRect(x - 1, y - 1, 3, 3); cx.fillStyle = fl ? '#ffe27a' : '#ff9a3c'; cx.fillRect(x, y - 1, 1, 2);
      } else if (k === 'sball') {                                         // a crackling ball of charge
        cx.fillStyle = '#4ff0ff'; cx.fillRect(x - 1, y - 1, 3, 3); cx.fillStyle = '#ffffff'; cx.fillRect(x, y, 1, 1);
        for (let q = 0; q < 2; q++) { const a = FW_R() * 6.283, d = 3 + FW_R() * 3; cx.fillStyle = q ? '#c8fbff' : '#8ad4ff'; cx.fillRect(Math.round(x + Math.cos(a) * d), Math.round(y + Math.sin(a) * d), 1, 1); }
      } else if (k === 'can') fwCanDraw(x, y, ((s.t * 8) | 0) & 1, '#ff4fd8');
    }
    for (let i = 0; i < fws.length; i++) for (let j = 0; j < 3; j++) {   // the finale's tubes
      const b = fws[i].tb[j]; if (!b) continue; const x = Math.round(b.x) - camXi, y = Math.round(b.y) - camYi;
      fwCanDraw(x, y, b.set ? 0 : ((b.spin | 0) & 1), b.col);
      if (b.fl > 0) { cx.fillStyle = (tickN & 1) ? '#ffffff' : '#ffe27a'; cx.fillRect(x - 2, y - 11, 5, 2); cx.fillRect(x - 1, y - 13, 3, 2); }   // the muzzle flash
    }
    for (let i = 0; i < fwStars.length; i++) {                            // the stars: bright and fat while young, then twinkling out
      const p = fwStars[i], x = (p.x | 0) - camXi, y = (p.y | 0) - camYi, q = p.life / p.max;
      if (q < 0.3 && ((tickN + p.n) % (p.gl || p.cr ? 3 : 4)) === 0) continue;
      const tl = Math.min(1, 12 / (Math.abs(p.vx) + Math.abs(p.vy) + 1) / 0.07) * 0.07;   // a streak behind it, 0.07 s of its flight and at most 12 px: the radial lines of a break, shrinking as it slows
      if ((Math.abs(p.vx) + Math.abs(p.vy)) * tl >= 2) line(x, y, x - p.vx * tl, y - p.vy * tl, p.pal[p.pal.length - 2]);
      if (q > 0.4) { cx.fillStyle = p.col; cx.fillRect(x - 1, y, 3, 1); cx.fillRect(x, y - 1, 1, 3); cx.fillStyle = q > 0.85 ? '#ffffff' : p.pal[0]; cx.fillRect(x, y, 1, 1); }
      else { cx.fillStyle = p.gl && ((tickN + p.n) & 1) ? '#ffffff' : p.col; cx.fillRect(x, y, q > 0.15 ? 2 : 1, q > 0.15 ? 2 : 1); }
    }
    for (let i = 0; i < fwFl.length; i++) {                               // flashes at the heart of a break, and arcs out of the shock ones
      const L = fwFl[i]; if (L.t > L.dur) continue; const p = L.t / L.dur, x = Math.round(L.x) - camXi, y = Math.round(L.y) - camYi;
      disc(x, y, L.r * (1 - p * 0.6), p < 0.4 ? '#ffffff' : L.col, p < 0.5 ? 0 : 1 + (tickN & 1));
      if (L.zap) for (let q = 0; q < L.zap; q++) {                        // jagged arcs, new every frame
        let ax = x, ay = y; const a = FW_R() * 6.283, len = L.r * (2 + FW_R() * 3), st = 4;
        for (let d = 0; d < len; d += st) { const bx = x + Math.cos(a) * (d + st) + (FW_R() - 0.5) * 6, by = y + Math.sin(a) * (d + st) + (FW_R() - 0.5) * 6; line(ax, ay, bx, by, q & 1 ? '#ffffff' : '#8ad4ff'); ax = bx; ay = by; }
      }
    }
  }
  function fwCanDraw(x, y, tilt, col) {                                   // a mortar tube / the finale canister: dark outline, card body, a coloured band; y is its foot
    cx.fillStyle = '#141226'; cx.fillRect(x - 3 + tilt, y - 10, 7, 11);
    cx.fillStyle = '#b8a888'; cx.fillRect(x - 2 + tilt, y - 9, 5, 9);
    cx.fillStyle = col; cx.fillRect(x - 2 + tilt, y - 6, 5, 2); cx.fillStyle = '#5a4660'; cx.fillRect(x - 1 + tilt, y - 9, 3, 1);
  }
