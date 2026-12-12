  // ---------- POP SMOKE: a smoke screen that hides whatever is in it, for the rest of the round ----------
  // useItem (13-computer-players.js) calls scrPop: a canister goes off where the tank stands and grey smoke rolls out over SCR_GROW s
  // to SCR_HW px each side, SCR_H tall, hugging the ground as it lay then (c.b: the ground every SCR_STEP px). It stays put till the
  // round ends: wind only makes it billow and lean, a blast in it does not clear it. Up to SCR_MAX at once.
  // A tank whose body is in one (scrIn) is not drawn at all, nor its barrel, shield, damage, health bar, ready tick or damage numbers
  // (scrHid, used by 16-drawing.js and volMarks); the turn marker sits over the middle of the cloud instead, and it has no aim guide
  // (another's guide shows only outside smoke). Except on a device that may see it through cover (seeThru, 12b-buried.js): there it
  // is drawn as usual, with a ghost and edge over the cloud (drawSeen), and its marker and aim guide are on the tank itself.
  // The computer aims at a random point across the cloud, rolled again each turn (scrAim, plan()).
  // Each cloud is painted once into four small canvases (four steps of billowing), and again only when the wind changes much.
  // screens: [{ x, y, t, own, b }] is kept in the online snapshot (scrSnap / scrLoad, 21-online-play.js).
  const SCR_HW = 60, SCR_H = 34, SCR_MAX = 8, SCR_GROW = 1, SCR_STEP = 4, SCR_N = SCR_HW * 2 / SCR_STEP + 1;   // half width, height, most at once, seconds to spread, ground sampled every 4 px
  const SCR_COL = [0xffd3cfca, 0xffa8a09a, 0xff857b73, 0xffbdb6b0];   // light, mid, shadow, the dithered rim (ABGR for the pixel buffer): #cacfd3 #9aa0a8 #737b85 #b0b6bd
  const SCR_R = Math.random;                                              // looks only (puffs, billow shapes), so off the shared dice
  const screens = [];
  function scrK(c) { const p = Math.min(1, c.t / SCR_GROW); return 1 - (1 - p) * (1 - p); }   // how far it has spread, 0..1 (fast at first, then easing out)
  function scrBase(c, x) { const f = clamp((x - c.x + SCR_HW) / SCR_STEP, 0, SCR_N - 1), i = Math.min(SCR_N - 2, f | 0), q = f - i; return c.b[i] * (1 - q) + c.b[i + 1] * q; }   // the cloud's foot at x
  // the cloud a tank's body is in (geometry only, the same on every screen), or null
  function scrIn(t) {
    for (let i = 0; i < screens.length; i++) {
      const c = screens[i], hw = SCR_HW * scrK(c); if (Math.abs(t.x - c.x) > hw - 12) continue;
      const b = scrBase(c, t.x), mid = t.y - 8; if (mid >= b - SCR_H + 6 && mid <= b + 6) return c;
    }
    return null;
  }
  function scrHid(t) { return screens.length > 0 && !!scrIn(t) && !seeThru(t); }   // not to be drawn, or shown in any way, here
  function scrAt(x, y) {                                                  // a point in a cloud, rim and all (aim guide dots)
    for (let i = 0; i < screens.length; i++) { const c = screens[i], hw = SCR_HW * scrK(c); if (Math.abs(x - c.x) > hw) continue; const b = scrBase(c, x); if (y >= b - SCR_H - 8 && y <= b + 6) return true; }
    return false;
  }
  function scrMarkX(t) { const c = screens.length && !seeThru(t) ? scrIn(t) : null; return c ? c.x : t.x; }   // the turn marker (and the camera, and speech): over the cloud, not over the tank in it
  function scrAim(foe) {                                                  // plan(): where a computer thinks foe is; a point somewhere across the cloud if it cannot be seen
    const c = screens.length ? scrIn(foe) : null; if (!c) return foe;
    const hw = SCR_HW * scrK(c) - 8; return { x: clamp(c.x + (rnd() * 2 - 1) * hw, 0, W - 1), y: foe.y, kind: foe.kind, side: foe.side, alive: true };
  }
  function scrCan(t) { return screens.length < SCR_MAX; }                // the picker: POP SMOKE can be used
  function scrPop(t) {                                                    // useItem: false if there are too many already
    if (screens.length >= SCR_MAX && !NET.ghost) return false;
    if (screens.length >= SCR_MAX) screens.shift();                       // played back from the tank that popped it: it did happen there
    const x = Math.round(t.x), y = Math.round(t.y), b = [];
    for (let i = 0; i < SCR_N; i++) { const sx = x - SCR_HW + i * SCR_STEP; b.push(sx < 0 || sx >= W ? y : clamp(groundAt(sx, y - 30), y - 24, y + 24)); }   // the ground under it as it lies now
    screens.push(scrMake(x, y, 0, t, b));
    snd('smokepop');                                                      // SOUND: smoke canister pop (a hollow thunk), then...
    snd('steam');                                                         // SOUND: ...a long hiss of smoke pouring out (about 1 s)
    for (let k = 0; k < 8 && sparks.length < 900; k++) sparks.push({ x: x, y: y - 12, vx: (SCR_R() - 0.5) * 60, vy: -40 - SCR_R() * 40, life: 0.3 + SCR_R() * 0.2, col: k & 1 ? '#ffe27a' : '#c8ccd8', g: 0.8 });
    for (let k = 0; k < 6; k++) puff(x + (SCR_R() - 0.5) * 8, y - 10, 3 + SCR_R() * 2, 0.8 + SCR_R() * 0.5, (SCR_R() - 0.5) * 20, -14 - SCR_R() * 10, k * 0.05, '#c4c8ce');
    hudDirty = true; return true;
  }
  function scrMake(x, y, t, own, b) {
    const c = { x: x, y: y, t: t, own: own, b: b, fr: [], wb: null, ph: (x * 7) & 3 };
    let lo = 1e9, hi = -1e9; for (let i = 0; i < b.length; i++) { lo = Math.min(lo, b[i]); hi = Math.max(hi, b[i]); }
    c.left = x - SCR_HW - 8; c.top = Math.round(lo) - SCR_H - 10; c.cw = SCR_HW * 2 + 17; c.ch = Math.round(hi) - c.top + 8;
    const r = rngOf(x * 131 + y * 7 + 1); c.bl = [];                      // the billows: three rows, smaller and fewer toward the ends
    for (let i = -SCR_HW; i <= SCR_HW; i += 5) {
      const e = Math.abs(i) / SCR_HW, thin = e > 0.72 ? (e - 0.72) / 0.28 : 0, gx = x + i, base = scrBase(c, gx);
      for (let j = 0; j < 3; j++) {
        if (j === 2 && (thin > 0.85 || r() < 0.2)) continue;               // the top row is broken: a lumpy skyline
        const rad = (j === 2 ? 6.5 + r() * 3.5 : 9) - thin * 4 + (r() - 0.5) * 2.4, yy = base - 6 - j * 10 - r() * (j === 2 ? 6 : 2.5);
        c.bl.push({ x: gx - c.left + (r() - 0.5) * 3, y: yy - c.top, r: Math.max(3, rad), j: j, s: r() * 6.283 });
      }
    }
    c.bl.sort(function (a, b) { return b.y - a.y; });                    // painted from the bottom up, so each billow's shadow falls on the ones below
    for (let k = 0; k < 4; k++) { const cv = document.createElement('canvas'); cv.width = c.cw; cv.height = c.ch; c.fr.push(cv); }
    c.im = c.fr[0].getContext('2d').createImageData(c.cw, c.ch); c.px = new Uint32Array(c.im.data.buffer);
    return c;
  }
  function scrPaint(c, wb) {                                              // the four frames, leaning with the wind (only when it changes)
    c.wb = wb; const w = c.cw, h = c.ch, px = c.px, lean = wb * 1.2;
    for (let k = 0; k < 4; k++) {
      px.fill(0); const ph = k * Math.PI / 2;
      for (let pass = 0; pass < 2; pass++) for (let n = 0; n < c.bl.length; n++) {   // pass 0: the billows, bottom row first so the upper ones shade the lower; pass 1: a dithered rim round the lot
        const B = c.bl[n], bx = B.x + Math.sin(ph + B.s) * 1.3 + lean * B.j, by = B.y + Math.cos(ph + B.s * 1.3) * 1.1, r = B.r, R = pass ? r + 3 : r;
        const x0 = Math.max(0, Math.floor(bx - R)), x1 = Math.min(w - 1, Math.ceil(bx + R)), y0 = Math.max(0, Math.floor(by - R)), y1 = Math.min(h - 1, Math.ceil(by + R));
        for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
          const dx = x - bx, dy = y - by, d2 = dx * dx + dy * dy, i = y * w + x;
          if (!pass) { if (d2 > r * r) continue; const lx = dx + r * 0.25, ly = dy + r * 0.3, sy = dy + r * 0.35; px[i] = SCR_COL[lx * lx + ly * ly < r * r * 0.38 ? 0 : dy > 0 && dx * dx + sy * sy > r * r ? 2 : 1]; continue; }   // a round highlight up and to the left, a crescent of shadow underneath
          if (px[i] || d2 > R * R || ((x + y) & 1)) continue;
          if (d2 > (r + 1.5) * (r + 1.5) && ((x + 2 * y) & 3) !== 0) continue;   // sparser toward the outside
          px[i] = SCR_COL[3];
        }
      }
      c.fr[k].getContext('2d').putImageData(c.im, 0, 0);
    }
  }
  // step(), every tick: the spread, and a little rolling smoke at its edges while it spreads
  function scrStep() {
    for (let i = 0; i < screens.length; i++) {
      const c = screens[i]; if (c.t >= SCR_GROW + 1) continue; c.t += DT;
      if (c.t < SCR_GROW && (tickN & 3) === 0) { const hw = SCR_HW * scrK(c); for (let sd = -1; sd <= 1; sd += 2) puff(c.x + sd * hw, scrBase(c, c.x + sd * hw) - 6 - SCR_R() * 16, 4 + SCR_R() * 3, 0.5 + SCR_R() * 0.4, sd * 18, -4, 0, '#b0b6bd'); }
    }
  }
  // draw(), over the shots and blasts: the clouds, as drawn
  function scrDraw() {
    const wb = Math.round(clamp(wind, -10, 10) / 3), f = (time * 4) | 0;
    for (let i = 0; i < screens.length; i++) {
      const c = screens[i]; if (c.wb !== wb) scrPaint(c, wb);
      const k = scrK(c); if (k <= 0.02) continue;
      const dw = Math.max(1, Math.round(c.cw * k)), dl = Math.round(c.x - (c.x - c.left) * k) - camXi;
      cx.drawImage(c.fr[(f + c.ph) & 3], 0, 0, c.cw, c.ch, dl, c.top - camYi, dw, c.ch);
    }
  }
  // the online snapshot (21-online-play.js)
  function scrSnap() { return screens.map(function (c) { return { x: c.x, y: c.y, t: Math.min(c.t, SCR_GROW + 1), own: c.own ? c.own.id : -1, b: c.b.map(Math.round) }; }); }
  function scrLoad(list) {
    const old = screens.splice(0, screens.length); if (!Array.isArray(list)) return;
    list.forEach(function (d) {
      let c = null; for (let i = 0; i < old.length; i++) if (old[i].x === d.x && old[i].y === d.y) { c = old[i]; old.splice(i, 1); break; }   // one already on this screen: keep its frames
      if (!c) c = scrMake(d.x, d.y, d.t, volById(d.own), d.b);
      c.t = Math.max(c.t, d.t); screens.push(c);
    });
  }
