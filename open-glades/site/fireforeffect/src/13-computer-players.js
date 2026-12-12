  // ---------- computer players ----------
  function simShot(t, a, p, top, vk) {                                    // top: a MIRV, whose warheads come down under the top of the arc; vk: a faster round (the sabot)
    const save = { a: t.a }; t.a = a; const m = muzzle(t), v = speedOf(p) * (vk || 1); t.a = save.a;
    const s = { x: m.x, y: m.y, vx: m.c * v, vy: -m.s * v, own: t, t: 0 };
    for (let k = 0; k < 900; k++) { const vy0 = s.vy, r = stepShot(s, false); if (top && !r && vy0 <= 0 && s.vy > 0 && s.t > 0.25) { if (s.x < 0 || s.x >= W) return null; s.y = groundAt(s.x, Math.max(0, s.y)); return s; } if (r) return r === 1 ? s : null; }
    return null;
  }
  function plan(t) {
    const dug = digOut(t); if (dug) return dug;                           // buried: clear the dirt first (12b-buried.js)
    const A = AIS[t.ai] || AIS.trained, far = function (o) { return Math.abs(o.x - t.x); };
    const foes = tanks.filter(function (o) { return o.alive && o.side !== t.side; }); if (!foes.length) return { a: 90, p: 40, w: 0 };
    let foe = foes[(rnd() * foes.length) | 0];
    if (A.pick === 'near') foes.forEach(function (o) { if (far(o) < far(foe)) foe = o; });                 // walks its fire in on whoever is closest
    else if (A.pick === 'threat') foes.forEach(function (o) { if (o.threat > foe.threat) foe = o; });      // whoever has fired the most, the biggest and the straightest
    else if (A.pick === 'mass') { let bs = -1; foes.forEach(function (o) { let sc = o.threat * 0.02; foes.forEach(function (q) { if (q !== o && Math.abs(q.x - o.x) < 70) sc += 1; }); if (sc > bs) { bs = sc; foe = o; } }); }   // the thickest clump
    let w = 0; const own = [], dist = far(foe), aim = scrAim(foe);       // aim: where it thinks foe is (somewhere across a smoke screen it is in: 12d-smoke.js)
    for (let i = 1; i < WEAPONS.length; i++) { const wp = WEAPONS[i]; if (!(t.ammo[i] > 0) || !(wp.ai || (A.mass && wp.mass))) continue; if (wp.emp && !empWorth(t, foe, wp)) continue; if (wp.tracer && (t.beacon || !WEAPONS.some(function (g, gi) { return (g.guided || g.toma) && t.ammo[gi] > 0; }))) continue;   // a tracer only to light the way for something guided
      if (wp.minD && dist < wp.minD) continue; if (dist < (wp.nuke ? 60 + wp.r * 1.6 * (+opts.scale || 1) : wp.call === 'broken' ? 170 : wp.call === 'ac130' ? 110 : wp.mass ? 60 : 30)) continue; own.push(i); if (!wp.util) own.push(i, i); }   // every weapon is fair game; the ones that do no harm (dirt, water, diggers) come up a third as often
    if (own.length && rnd() < A.use) { const big = A.mass ? own.filter(function (i) { return WEAPONS[i].mass; }) : []; const pool = big.length ? big : own; w = pool[(rnd() * pool.length) | 0]; }
    if (w && t.beacon && !WEAPONS[w].guided && !WEAPONS[w].toma) { const gw = WEAPONS.findIndex(function (g, gi) { return (g.guided || g.toma) && t.ammo[gi] > 0; }); if (gw > 0) w = gw; }   // a beacon is lit: send the guided round after it
    if (w && (WEAPONS[w].beam || WEAPONS[w].gun || WEAPONS[w].cone || WEAPONS[w].bore)) { const d = beamAim(t, w, aim, A); if (d) return d; w = 0; }   // beams, the minigun, the cutter and the drill are pointed, not lobbed
    if (w && (WEAPONS[w].pellets || WEAPONS[w].bolt)) { const d = dfAim(t, w, aim, A); if (d) return d; w = 0; }   // flat fire: laid straight on, or a shell if nothing would reach (09b-direct-fire)
    let best = null, bd = 1e9; const ok = [];
    for (let a = 8; a <= 172; a += 3) for (let p = 20; p <= 100; p += 4) {
      const s = simShot(t, a, p, w && (WEAPONS[w].mirv || WEAPONS[w].storm || WEAPONS[w].elec === 'net' || WEAPONS[w].fwb), w && WEAPONS[w].vk); if (!s) continue;
      const mine = Math.abs(s.x - t.x) < 24 && Math.abs(s.y - t.y) < 24;
      const d = Math.abs(s.x - aim.x) + Math.abs(s.y - (foe.y - 6)) + (mine ? 500 : 0);
      if (d < bd) { bd = d; best = { a: a, p: p }; }
      if (d < 14) ok.push({ a: a, p: p });
    }
    if (A.style && ok.length) { const elev = function (c) { return Math.min(c.a, 180 - c.a); }; ok.sort(function (x, y) { return A.style === 'lob' ? elev(y) - elev(x) : elev(x) - elev(y); }); best = ok[0]; }   // the high road or the low road
    if (!best) best = { a: t.x < foe.x ? 60 : 120, p: 70 };
    const g = function () { return (rnd() + rnd() + rnd() - 1.5) * 1.6; };
    if (!t.aiMem || t.aiMem.foe !== foe) t.aiMem = { foe: foe, n: 0 };
    const k = rnd() < A.acc ? 0.2 : A.pick === 'near' ? 1 / (1 + t.aiMem.n * 0.7) : 1; t.aiMem.n++;
    return digCheck(t, { a: clamp(Math.round(best.a + g() * k * 7), 0, 180), p: clamp(Math.round(best.p + g() * k * 9), 5, 100), w: w });   // half buried: a shot into its own dirt digs instead
  }
  // a straight-line weapon laid on the foe: null if the foe is below the barrel's reach, too far for a short one, or (for what earth stops) behind a hill
  function beamAim(t, w, foe, A) {
    const wp = WEAPONS[w], K = KINDS[t.kind || 0], x0 = t.x, y0 = t.y - K.py * 2, dx = foe.x - x0, dy = (foe.y - 6) - y0, d = Math.sqrt(dx * dx + dy * dy);
    if (wp.elec === 'prod') return prodAim(t, w, A, x0, y0, dx, dy, d);   // the cattle prod: short, flat at a foe on its own level, stopped by earth (11d-electric.js)
    let a = DM.atan2(-dy, dx) * 180 / Math.PI; if (a < 0 || a > 180 || d < 24) return null;
    if (wp.cone && d > 66) return null; if (wp.beam && !wp.ray && d > 310) return null; if (wp.bore && d > wp.bore + 30) return null;   // the cutter reaches 48 past the muzzle; the lance, at full power, 330 and burns through earth on the way; the drill, its own length
    if (wp.gun) { let blocked = 0; for (let q = 22; q < d - 12; q += 3) if (solid(cell(Math.round(x0 + dx * q / d), Math.round(y0 + dy * q / d))) && ++blocked > (wp.gun ? 14 : 4)) return null; }   // bullets want a fairly clear line; the beams burn through earth, the drill is for the hill in the way
    const err = rnd() < A.acc ? 1 : 5; a += (rnd() + rnd() - 1) * err;
    return { a: clamp(Math.round(a), 0, 180), p: wp.beam ? 100 : 70, w: w };
  }
  function aiKit(t) {                                                     // patch up, and raise the best shield it owns
    if (t.hp <= 50) useItem(t, item('health'));
    if (t.hp < 60 && !scrIn(t)) useItem(t, item('smoke'));               // hurt and out in the open: pop smoke if it has some (12d-smoke.js)
    aiDeploy(t, useItem);
    showAi(t);                                                            // a fireworks show after a kill, or rarely for fun (09e-fireworks-show.js)
  }
  function aiDeploy(t, use) {                                             // the best shield it owns, and point defence; also in the utility phase before a round (use: deploy)
    if (!t.sh) ['sh_heavy', 'sh_med', 'sh_spring', 'canopy', 'sh_light'].some(function (id) { return use(t, item(id)); });
    if (!t.pd) use(t, item('pdef'));                                      // and point defence for the round, if it has one
  }
  function aiShop(p) {
    const A = AIS[p.mode] || AIS.trained, buy = function (id) { const it = item(id); if (barred(it) || p.money < it.cost) return false; p.money -= it.cost; p.items[id] = (p.items[id] || 0) + 1; return true; };
    if (p.mode !== 'nub') {
      if (!(p.items.chute > 0) && p.money > 5000) buy('chute');
      if (p.money > 8000 && rnd() < 0.7) ['sh_heavy', 'sh_spring', 'sh_med', 'canopy', 'sh_light'].some(function (id) { return !(p.items[id] > 0) && item(id).cost <= p.money * 0.4 && buy(id); });
      if (p.money > 12000 && !(p.items.health > 0)) buy('health');
      if (p.money > 10000 && !(p.items.pdef > 0) && rnd() < 0.35) buy('pdef');
    }
    if (opts.arms === 'all') return;
    for (let n = 0; n < 40 && p.money >= 1200; n++) {
      let pool = []; const add = function (mass) { WEAPONS.forEach(function (w, i) { if (w.cost > 0 && !barred(w) && w.cost <= p.money && (mass ? w.mass : w.ai) && p.ammo[i] < 4 && (!w.util || rnd() < 0.3)) pool.push(i); }); };
      if (A.mass) add(true); if (!pool.length) add(false); if (!pool.length) break;
      const i = pool[(rnd() * pool.length) | 0]; p.money -= WEAPONS[i].cost; p.ammo[i]++;
      if (rnd() < 0.12) break;
    }
  }
  function useItem(t, it, sd) {                                           // sd: a fireworks show's seed (the host's word on it, online)
    const p = t.pl; if (!it || !(p.items[it.id] > 0)) return false;
    if (NET.on && !NET.host && vol && !NET.ghost && netOwn(t)) { if (state !== 'aim' || vol.ph !== 'plan') return false; netAsk(t, it); return true; }   // a volley online: the host uses it, if it is in time (netItem)
    if (sd === undefined) sd = (vrnd() * 4294967296) | 0;
    if (it.shield) { if (t.sh) return false; t.sh = { kind: it.shield, hp: it.hp, max: it.hp, col: it.col, flash: 0.4 }; shRaise(t); }
    else if (it.pd) { if (!pdArm(t, it)) return false; }                  // point defence, carried beside any shield (12c-shields.js)
    else if (it.smoke) { if (!scrPop(t)) return false; }                  // a smoke screen where it stands, for the rest of the round (12d-smoke.js)
    else if (it.show) { if (!showStart(t, sd)) return false; }                // a fireworks show, just for show (09e-fireworks-show.js)
    else if (it.heal) { if (t.hp >= 100) return false; t.hp = Math.min(100, t.hp + it.heal); snd('start'); for (let k = 0; k < 10; k++) sparks.push({ x: t.x + (vrnd() - 0.5) * 24, y: t.y - 8, vx: (vrnd() - 0.5) * 10, vy: -20 - vrnd() * 30, life: 0.5 + vrnd() * 0.4, col: '#7dff5a', g: -0.1 }); }
    else return false;
    p.items[it.id]--; hudDirty = true; if (NET.on && !NET.ghost && state === 'aim' && (vol ? netOwn(t) : netAuth(cur))) netSend({ k: 'item', tank: t.id, id: it.id, sd: sd }); return true;
  }
  // driving: a pixel at a time, a pixel of fuel each, up anything short of a wall
  function moveTank(t, dir) {
    if (t.pl.fuel <= 0 || t.vy || tickN - (t.mvT || 0) < 3) return;
    const nx = t.x + dir; if (nx < 16 || nx > W - 17) return;
    let ny = t.y, up = 0;
    while (up <= 3 && (solid(cell(nx + dir * 9, ny - 1)) || solid(cell(nx, ny - 1)))) { ny--; up++; }
    if (up > 3) return;
    t.x = nx; t.y = ny; t.pl.fuel--; t.mvT = tickN; hudDirty = true; if (tickN % 9 < 3) snd('roll');
  }
  function updateAI() {
    const t = tanks[cur]; ai.t += DT;
    if (ai.t < 0.7) return;
    if (!ai.plan) { aiKit(t); ai.plan = airPlan(t, plan(t)); t.w = ai.plan.w; hudDirty = true; return; }
    if ((tickN & 3) === 0 && (ai.plan.a !== t.a || ai.plan.p !== t.p)) snd('tick');
    const da = ai.plan.a - t.a, dp = ai.plan.p - t.p;
    if (da) { t.a += Math.sign(da) * Math.min(Math.abs(da), 1); hudDirty = true; ai.hold = 0; return; }
    if (dp) { t.p += Math.sign(dp) * Math.min(Math.abs(dp), 1); hudDirty = true; ai.hold = 0; return; }
    ai.hold = (ai.hold || 0) + DT; if (ai.hold > 0.35) fire(true);
  }

