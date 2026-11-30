  // ---------- buried tanks ----------
  // A tank under dirt is drawn again over the ground as a dimmed ghost with a team-coloured edge (only where it is covered),
  // and a computer player under dirt spends its turn digging out instead of blowing itself up at the muzzle.
  const BURY_PTS = [-5, -10, 0, -13, 5, -10, 0, -7];                        // sample cells (dx, dy from the ground point), high and central: a slope under the tracks is not burial
  function tankCovered(t) {                                               // a handful of cells, not a scan
    for (let i = 0; i < BURY_PTS.length; i += 2) if (solid(cell(t.x + BURY_PTS[i], t.y + BURY_PTS[i + 1]))) return true;
    const a = t.a * Math.PI / 180, ca = Math.cos(a), sa = Math.sin(a);
    for (let d = 8; d <= 18; d += 5) if (solid(cell(Math.round(t.x + ca * d), Math.round(t.y - 12 - sa * d)))) return true;   // along the barrel
    return false;
  }
  let buryCv = null, buryG = null;                                        // one small scratch canvas for the ghost
  const buryEdge = {};                                                    // per kind and facing: the cells just outside the sprite, as x, y pairs
  function buriedEdge(kind, flip) {
    const key = kind + (flip ? 'f' : ''); if (buryEdge[key]) return buryEdge[key];
    const rows = KINDS[kind].rows, h = rows.length, on = function (x, y) { if (y < 0 || y >= h || x < 0 || x >= 30) return false; const c = rows[y][flip ? 29 - x : x]; return !!c && c !== '.'; }, out = [];
    for (let y = -1; y <= h; y++) for (let x = -1; x <= 30; x++) if (!on(x, y) && (on(x - 1, y) || on(x + 1, y) || on(x, y - 1) || on(x, y + 1))) out.push(x, y);
    return (buryEdge[key] = out);
  }
  function drawBuried(t) {                                                // after the ground: where it hides the tank, show it through
    if (!tankCovered(t)) return;
    const x = t.x - camXi, y = t.y - camYi, K = KINDS[t.kind || 0], body = bodyCol(t), flip = t.a > 90, dents = Math.min(9, (100 - t.hp) / 10 | 0), spr0 = tankSprite(body, t.kind || 0, flip, t.team), spr = dents > 0 ? battered(spr0, tanks.indexOf(t) + 1, dents, flip) : spr0, sh2 = spr.height;
    if (!buryCv) { buryCv = document.createElement('canvas'); buryCv.width = buryCv.height = 72; buryG = buryCv.getContext('2d'); }
    buryG.clearRect(0, 0, 72, 72); drawBarrel(buryG, 36, 48, K, t.a, body, t.flash > 0, 2); buryG.drawImage(spr, 22, 48 - sh2);   // one flat layer first, so
    cx.globalAlpha = 0.6; cx.drawImage(buryCv, x - 36, y - 48);           // the same pixels over themselves change nothing: the open part of the tank looks as it did
    cx.globalAlpha = 1; cx.fillStyle = t.team.lite;
    const e = buriedEdge(t.kind || 0, flip), ox = t.x - 14, oy = t.y - sh2;
    for (let i = 0; i < e.length; i += 2) if (solid(cell(ox + e[i], oy + e[i + 1]))) cx.fillRect(x - 14 + e[i], y - sh2 + e[i + 1], 1, 1);
    const a = t.a * Math.PI / 180, ca = Math.cos(a), sa = Math.sin(a), px = x + (K.px ? (flip ? -K.px : K.px) * 2 : 0), py = y - K.py * 2, len = K.len * 2;
    for (let d = 3; d <= len + 3; d++) for (let q = -3; q <= 3; q++) {      // the barrel's two edges (3 off its line) and its end cap
      if (d <= len ? (q !== -3 && q !== 3) : (d !== len + 3 || q === -3 || q === 3)) continue;
      const ex = Math.round(ca * d + sa * q), ey = Math.round(-sa * d + ca * q);
      if (solid(cell(t.x + (px - x) + ex, t.y + (py - y) + ey))) cx.fillRect(px + ex, py + ey, 1, 1);
    }
  }
  // ---- computer players dig out ----
  function muzzleBlocked(t) {                                             // every upward aim meets ground within a short way of the muzzle
    for (let a = 45; a <= 135; a += 15) {
      const c = Math.cos(a * Math.PI / 180), s = Math.sin(a * Math.PI / 180); let hit = false;
      for (let d = 18; d <= 34 && !hit; d += 4) hit = solid(cell(Math.round(t.x + c * d), Math.round(t.y - 10 - s * d)));
      if (!hit) return false;
    }
    return true;
  }
  function isDigger(w) { return !!(w.dust || w.excav || w.tunnel || w.clears); }    // flags of the earth movers (EXCAVATOR has dust today; MK2/MK3/TUNNELER count once they carry one of these)
  function selfHurt(t, s, w) {                                            // what the burst at s would do to t, by the same sum as hurt(); s null: it left the field
    w = scaleW(w); if (!s || !w.dmg) return 0;
    const dx = Math.max(Math.abs(s.x - t.x) - 12, 0), dy = Math.max(Math.abs(s.y - (t.y - 6)) - 6, 0), d = Math.sqrt(dx * dx + dy * dy), reach = (w.nuke ? w.r + 22 : w.r) * 1.45;
    return d < reach ? w.dmg * (1 - d / reach) * (d < 2 ? 1.15 : 1) : 0;
  }
  function digCheck(t, r) {                                               // the planner's pick goes off in the dirt at its own feet: dig instead
    const s = simShot(t, r.a, r.p); if (!s || Math.abs(s.x - t.x) >= 30 || s.y > t.y + 4 || s.y < t.y - 50) return r;
    return digOut(t, true) || r;
  }
  function digOut(t, half) {                                              // a plan that clears the cover, or null when it is not covered (half: already known to be)
    if (!half && !muzzleBlocked(t)) return null;
    const pool = [];
    ['excav', 'excav3', 'excav2', 'tunnel'].forEach(function (id) { const i = WEAPONS.findIndex(function (w) { return w.id === id; }); if (i > 0 && t.ammo[i] > 0 && isDigger(WEAPONS[i])) pool.push(i); });
    pool.push(0);                                                         // the plain shell, last
    let best = null, bs = 1e9;
    for (let k = 0; k < pool.length; k++) {
      const w = WEAPONS[pool[k]];
      for (let j = 0; j < 7; j++) {
        const a = 90 + (j & 1 ? 1 : -1) * ((j + 1) >> 1) * 10;                        // 90, 100, 80, 110, 70, 120, 60
        for (let p = 15; p <= 35; p += 20) {
          const s = simShot(t, a, p), near = s ? Math.abs(s.x - t.x) + Math.abs(s.y - (t.y - 24)) : 999;
          const sc = selfHurt(t, s, w) * 10 + (near > 45 ? 60 : near * 0.2) + k * 4 + j;   // hurts least, then bursts in the cover, then the better tool and the straighter aim
          if (sc < bs) { bs = sc; best = { a: a, p: p, w: pool[k] }; }
        }
      }
    }
    return best && bs < 150 ? best : null;                                // nothing safe: let the usual planner choose
  }
