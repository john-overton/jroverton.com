  // ---------- volleys: BY TEAM and SYNCHRONOUS firing ----------
  // opts.fire 'seq' is the old game, one tank at a time: vol stays null all match and nothing here runs. 'team' (with TEAMS on) and
  // 'sync' play in volleys. A group plans (state 'aim', vol.ph 'plan'): BY TEAM the living tanks of one side, the sides taking turns
  // in order; SYNCHRONOUS every living tank. Then every planned tank fires a few ticks after the one before (vol.ph 'fire': one
  // 'flight' and one 'settle' for the lot), the shooters are paid, and the next volley's planning begins. BY TEAM takes the sides,
  // and each side's players, in the round's PLAYER ORDER (08d-turn-order.js); SYNCHRONOUS does not use it.
  // On one device the humans plan one after another: cur is whoever is setting a shot, and FIRE locks it in (READY). SYNCHRONOUS
  // gives each of them the fire clock. Computer tanks plan with plan()/aiKit, one a tick. Online the host runs the volley: each
  // device plans its own tank at the same time and sends {k:'plan'} (an item is asked of the host: netItem, 21-online-play.js); the
  // host (one shared clock) sends {k:'volley'} with its start snapshot, every device plays the volley out from that, and the host's
  // sync then says how it ended and who plans next, as after any turn.
  // Nobody sees another side's aim until the volley goes (volSees): online a plan goes whole only to the host and to the planner's own
  // team (k 'plan'), the rest hear only where the tank is and whether it is READY (k 'seen'); the host keeps the others' plans out of
  // sight (vol.live, vol.plans) and its snapshots show the barrels as they stood when the planning began (vol.hold). On one device a
  // human's READY shot is put back out of sight while a human of another side is still to aim, and a computer's barrel swings round
  // only once none is. The volley's start sets every gun the same on every device (volFire).
  // Credit: with several shooters at once, `blame` (and with it kills and the bounty pot) is set wherever damage is done, from
  // whatever did it (cred: a shot's by or own, a strike's, a dig's, a storm's...); each shooter keeps its own pot (t.vpot) until
  // the volley is paid.
  const VOL_GAP = 4;                                                      // ticks between one gun and the next: a ripple down the line, not one bang
  let vol = null, fires = [];                                             // the volley under way (null in SEQUENTIAL); where napalm came down, and whose it was
  function clockSecs() { return opts.clock === 'off' ? -1 : +opts.clock || -1; }   // FIRE CLOCK: seconds a human has to aim, -1 for no limit
  let turnClk = -1;                                                       // SEQUENTIAL: what is left of a human's turn on this device (-1: not timed)
  // a SEQUENTIAL turn has begun (beginTurn): a human's on this device is timed, if the clock is on
  function seqClock(t) { turnClk = !t.cpu && !locked(t) ? clockSecs() : -1; }
  function seqClockStep() {                                               // every tick of an aim; at zero the tank fires as it is set, as if FIRE was pressed
    const was = Math.ceil(turnClk); turnClk = Math.max(0, turnClk - DT); const now = Math.ceil(turnClk);
    if (now !== was) { hudDirty = true; if (now <= 3 && now > 0) snd('clock'); }
    if (turnClk <= 0) { turnClk = -1; closePicker(); fire(true); }
  }
  function volMode() { return opts.fire === 'sync' || (opts.fire === 'team' && opts.teams === 'on'); }   // BY TEAM without teams is SEQUENTIAL
  function netCur() { return vol ? NET.host : netAuth(cur); }            // who runs what is happening now: the host, for the whole of a volley
  function netOwn(t) { return t.cpu ? NET.host : t.pl.seat === NET.me; } // this device drives t
  function cred(s) { return s ? (s.by !== undefined ? s.by : s.own || null) : null; }   // who is credited with what s does (s.by: a cook-off's shells are the killer's, a helicopter's rounds its caller's)
  function volBusy() { return vol !== null && vol.fq.length > 0; }       // guns still to go off: the flight is not over
  function volLocked(t) { if (vol.ph !== 'plan' || tanks[cur] !== t) return true; const P = vol.plans[t.id]; return !!(P && P.ready); }   // only the tank setting its shot here, until it is READY
  function volById(id) { for (let i = 0; i < tanks.length; i++) if (tanks[i].id === id) return tanks[i]; return null; }
  function fireOwner(t) {                                                 // the napalm a tank is burning in: the nearest that came down, latest first
    let best = null, bd = 150;
    for (let i = fires.length - 1; i >= 0; i--) { const f = fires[i], d = Math.abs(f.x - t.x) + Math.abs(f.y - t.y) * 0.5; if (d < bd) { bd = d; best = f; } }
    return best ? best.own : null;
  }
  // a volley's planning begins. nv: the host's word on it (a client, from the snapshot), else this device decides
  function volStart(nv) {
    if (cityOut === 1 && outBack === null) outBack = time + 3;           // the city's power comes back three seconds into the volley after a nuclear burst
    el('dial-move').classList.add('shut'); hits = []; deathFocus = null; camHold = false; portals.length = 0;
    state = 'aim'; blame = null; ai = null; pot = null; closePicker();
    for (let i = 0; i < tanks.length; i++) tanks[i].vpot = null;
    const first = !vol, prev = vol ? vol.side : null, off = []; let grp, side = null, n = vol ? vol.n + 1 : 1;
    if (nv) {
      grp = nv.grp.map(volById).filter(function (t) { return t && t.alive; }); side = nv.side; n = nv.n;
      nv.off.forEach(function (id) { const t = volById(id); if (t) off.push(t); });
    } else {
      const live = tanks.filter(function (t) { return t.alive; });
      if (opts.fire === 'team') {                                         // the next side round, skipping any that is wiped out; the wind changes when it comes back round
        const L = ordTanks(), so = []; L.forEach(function (t) { if (so.indexOf(t.side) < 0) so.push(t.side); });   // PLAYER ORDER: the sides in the order their players first come in it (08d-turn-order.js)
        const ss = so.filter(function (s) { return live.some(function (t) { return t.side === s; }); });
        side = prev === null ? ss[0] : ss.filter(function (s) { return so.indexOf(s) > so.indexOf(prev); })[0];
        if (side === undefined) { side = ss[0]; if (!first) wind = clamp(wind + Math.round((rnd() - 0.5) * 8), -10, 10); }
        grp = L.filter(function (t) { return t.alive && t.side === side; });   // (its humans on one device set their shots in the order)
      } else { grp = live; if (!first) wind = clamp(wind + Math.round((rnd() - 0.5) * 8), -10, 10); }   // once a volley: everyone has had a shot
      grp = grp.filter(function (t) {
        if (t.pd) { if (t.pd.pre) t.pd.pre = false; else { t.pd = null; hudDirty = true; } }   // point defence lasts to the tank's own next shot (12c-shields.js); armed before the round (pre), to the one after
        if (!t.emp) return true;
        t.emp = 0; off.push(t); return false;                             // knocked offline by an EMP: it sits this volley out (11c-emp-portal.js)
      });
    }
    off.forEach(function (t) { for (let k = 0; k < 14; k++) sparks.push({ x: t.x + (vrnd() - 0.5) * 26, y: t.y - 4 - vrnd() * 12, vx: (vrnd() - 0.5) * 60, vy: -20 - vrnd() * 40, life: 0.3 + vrnd() * 0.3, col: EMP_COL[k & 3], g: 0.5 }); });
    grp.forEach(function (t) { if (t.beacon && t.beacon.spent) t.beacon = null; if (t.ammo[t.w] <= 0) t.w = 0; });   // a beacon lasts for the one shot after the tracer
    vol = { ph: 'plan', n: n, side: side, grp: grp, off: off.map(function (t) { return t.id; }), plans: {}, live: {}, hold: {}, q: [], fq: [], clk: -1, cpuT: 0.3, gap: 0, t: 0, ghost: false, sig: '' };
    grp.forEach(function (t) { vol.hold[t.id] = { a: t.a, p: t.p, w: t.w }; });   // the barrels as everyone sees them until the volley goes
    if (nv) { (nv.rdy || []).forEach(function (id) { const t = volById(id); if (t) vol.plans[id] = { a: t.a, p: t.p, w: t.w, ready: true }; }); volKeep(); }
    vol.q = grp.filter(function (t) { return !t.cpu && (!NET.on || t.pl.seat === NET.me) && !vol.plans[t.id]; });   // the humans who set their shots on this device
    if (NET.on) vol.clk = nv ? nv.clk : clockSecs();                     // online: one clock for everyone in the group, the host's
    hudDirty = true;
    if (!grp.length) {                                                    // nobody able to fire (all offline): on to the next once the banner is read
      vol.ph = 'fire'; state = 'settle'; stT = -0.7; quiet = 0; again = false; cur = Math.max(0, tanks.findIndex(function (t) { return t.alive; }));
    } else if (vol.q.length) volTurn(vol.q[0], !!off.length);
    else { cur = tanks.indexOf(grp[0]); if (!off.length) banner(opts.fire === 'team' ? 'TEAM ' + 'ABCD'[side - 10] + ' IS AIMING' : 'ALL GUNS AIMING', grp[0].team.lite); snd('turn'); }
    if (off.length) { banner(off.map(function (t) { return tName(t); }).join(', ') + (off.length > 1 ? ' ARE' : ' IS') + ' OFFLINE', '#8ad4ff'); snd('crackle'); }
    if (NET.on && NET.host && !nv) netSync(false);                        // the host tells everyone how the last volley came out, and who aims now
  }
  function volTurn(t, quiet0) {                                           // a human on this device sets their shot now
    cur = tanks.indexOf(t); hits = []; camHold = false; el('dial-move').classList.add('shut'); closePicker();
    if (!NET.on) vol.clk = clockSecs();                                   // on one device each human gets the fire clock in turn
    if (!quiet0) banner(tName(t) + ' — SET YOUR SHOT', t.team.lite);
    hudDirty = true; snd('turn');
  }
  // FIRE in a volley's planning: the shot is locked in (and the next human on this device has the controls)
  function volReady() {
    if (!vol || vol.ph !== 'plan' || state !== 'aim' || paused || goReq) return;
    const t = tanks[cur]; if (!t || locked(t)) return;
    vol.plans[t.id] = { a: t.a, p: t.p, w: t.w, ready: true }; closePicker(); snd('arm'); say(t, 'READY', ''); hudDirty = true;
    if (NET.on) volSend(t, true);
    const i = vol.q.indexOf(t); if (i >= 0) vol.q.splice(i, 1);
    if (!NET.on && !volSees(t)) { const H = vol.hold[t.id]; if (H) { t.a = H.a; t.p = H.p; t.w = H.w; } }   // one device: out of sight of the next human to aim, if they are on another side
    if (vol.q.length) volTurn(vol.q[0]);
  }
  // every tick of a volley (from step): planning while state is 'aim', the guns going off while it is 'flight'
  function volStep() {
    if (vol.ph === 'fire') {
      if (vol.fq.length && --vol.gap <= 0) { const t = vol.fq.shift(); vol.gap = VOL_GAP; if (t.alive) volShoot(t); }
      return;
    }
    let swung = true; vol.t += DT;
    for (let i = 0; i < vol.grp.length; i++) {                            // the computer's barrels swing round to what it has planned
      const t = vol.grp[i], P = vol.plans[t.id]; if (!P || !t.cpu || !volSees(t)) continue;   // (not where its aim is not to be seen: it is set when the volley goes)
      t.w = P.w; if (P.a === t.a && P.p === t.p) continue;
      t.a += Math.sign(P.a - t.a); t.p += Math.sign(P.p - t.p); swung = false; if ((tickN & 3) === 0) snd('tick');
    }
    const run = !NET.on || NET.host;
    if (run) {                                                            // the computer plans, one tank a tick after a moment's thought
      vol.cpuT -= DT;
      if (vol.cpuT <= 0) { const t = vol.grp.filter(function (q) { return q.alive && q.cpu && !vol.plans[q.id]; })[0]; if (t) { volPlanCpu(t); vol.cpuT = 0.05; } }
    }
    if (vol.clk >= 0 && (vol.q.length || NET.on)) {                       // the fire clock: the last three seconds tick
      const was = Math.ceil(vol.clk); vol.clk = Math.max(0, vol.clk - DT); const now = Math.ceil(vol.clk);
      if (now !== was) { hudDirty = true; if (now <= 3 && now > 0) snd('clock'); }
      if (vol.clk <= 0) { if (!NET.on) { if (vol.q.length) { volReady(); } } else if (NET.host) { volGo(); return; } }   // time: whatever is dialled in goes
    }
    if (run && vol.ph === 'plan' && (swung || vol.t > 2) && vol.grp.every(function (t) { const P = vol.plans[t.id]; return !t.alive || (P && P.ready); })) volGo();
  }
  function volPlanCpu(t) { aiKit(t); const P = airPlan(t, plan(t)); vol.plans[t.id] = { a: P.a, p: P.p, w: P.w, ready: true }; hudDirty = true; }   // (its weapon shows with its barrel: volStep)
  // may this device show t's aim while the volley is planned? Online: its own tank's and its team's. On one device: unless a human
  // of another side is still to set a shot here
  function volSees(t) {
    if (NET.on) return ownSide(t);
    for (let i = 0; i < vol.q.length; i++) if (vol.q[i] !== t && vol.q[i].side !== t.side) return false;
    return true;
  }
  // the host (or the one device) has every plan it is going to get: fire the volley, and tell the others to
  // (it goes at the top of the next step, with the start snapshot: goRun, 21-online-play.js). A gun out of the planned shell fires
  // its plain shell, settled here so that the list everyone fires says so
  function volGo() {
    if (goReq) return;
    vol.grp.forEach(function (t) { if (t.alive && t.cpu && !vol.plans[t.id] && (!NET.on || NET.host)) volPlanCpu(t); });
    const list = vol.grp.filter(function (t) { return t.alive; }).map(function (t) { const P = vol.plans[t.id] || vol.live[t.id] || t, w = clamp(P.w | 0, 0, WEAPONS.length - 1); return { id: t.id, a: P.a, p: P.p, w: t.ammo[w] > 0 ? w : 0, x: t.x, y: t.y }; });
    goReq = { k: 'volley', list: list };
  }
  // every gun in the list goes, left to right, VOL_GAP ticks apart; ghost: a client playing back the host's volley
  function volFire(list, ghost) {
    vol.ph = 'fire'; vol.ghost = !!ghost; vol.fq = []; vol.gap = 0; closePicker();
    list.forEach(function (d) {
      const t = volById(d.id); if (!t || !t.alive) return;
      t.a = clamp(+d.a || 0, 0, 180); t.p = clamp(+d.p || 5, 5, 100); t.w = clamp(d.w | 0, 0, WEAPONS.length - 1);
      if (ghost) { t.x = +d.x || t.x; t.y = +d.y || t.y; if (!(t.ammo[t.w] > 0)) t.ammo[t.w] = 1; } else if (!(t.ammo[t.w] > 0)) t.w = 0;   // ammo goes as the gun fires, not at READY
      vol.fq.push(t);
    });
    vol.fq.sort(function (a, b) { return a.x - b.x; });
    if (vol.fq.length) state = 'flight'; else { state = 'settle'; stT = 0; quiet = 0; }
    hudDirty = true; bannerT = 0; el('banner').classList.remove('on');
  }
  function volShoot(t) {                                                  // one gun of the volley: its own pot, its own credit
    const g = NET.ghost; NET.ghost = vol.ghost;
    blame = t; t.vpot = { by: t, sum: 0, hit: [] }; shoot(t);
    NET.ghost = g;
  }
  // the volley has settled (nextTurn): every shooter is paid, then the round ends or the next volley plans
  function volNext() {
    for (let i = 0; i < tanks.length; i++) { const t = tanks[i]; if (t.vpot) { pot = t.vpot; t.vpot = null; payPot(); } }
    pot = null;
    if (sidesAlive() <= 1) return endRound();
    volStart();
  }
  // weather or a mine got someone while the volley was being planned (step's settle, `again`): planning carries on without them
  function volResume() {
    state = 'aim'; hits = []; deathFocus = null; ai = null;
    vol.grp = vol.grp.filter(function (t) { return t.alive; }); vol.q = vol.q.filter(function (t) { return t.alive; });
    if (!vol.grp.length) { nextTurn(); return; }
    volKeep();
    if (vol.q.length) { if (tanks[cur] !== vol.q[0]) volTurn(vol.q[0]); }
    else if (!tanks[cur] || !tanks[cur].alive) cur = tanks.indexOf(vol.grp[0]);
    hudDirty = true;
    if (NET.on && NET.host) netSync(false);
  }
  // online: weather got someone while the volley was planned, and the snapshots of it (snapLoad) set every barrel as it was when the
  // planning began, the same everywhere; as the planning goes on, this device's own aims (and its team's) are put back as they were
  function volKeep() {
    const K = NET.keep; NET.keep = null; if (!K || !NET.on || K.n !== vol.n) return;
    for (const id in K.t) { const t = volById(+id); if (t && t.alive) { t.a = K.t[id].a; t.p = K.t[id].p; t.w = K.t[id].w; } }
  }
  function volSnap() {                                                    // what the clients need to know of the volley (in the snapshot)
    const rdy = []; for (const k in vol.plans) if (vol.plans[k].ready) rdy.push(+k);
    return { n: vol.n, side: vol.side, grp: vol.grp.map(function (t) { return t.id; }), off: vol.off, rdy: rdy, clk: vol.clk };
  }
  // online: this device's plan for t, as it is set and when it is READY: whole to the host and to t's team, to anyone else only
  // where the tank is (it may drive) and whether it is READY. One message to each peer (the relay passes one to one peer, or to all)
  function volSend(t, ready) {
    for (let i = 0; i < NET.peers.length; i++) {
      const to = NET.peers[i], whole = to === 1 || players.some(function (q) { return !q.cpu && q.seat === to && q.side === t.side; });
      netSend(whole ? { k: 'plan', id: t.id, a: t.a, p: t.p, w: t.w, x: t.x, y: t.y, f: t.pl.fuel, ready: ready } : { k: 'seen', id: t.id, x: t.x, y: t.y, ready: ready }, to);
    }
  }
  // online: a player's plan as it is being set, and when it is READY (k 'plan': whole; 'seen': where it is and whether it is READY).
  // Its barrel, power and weapon show only where they may be seen (volSees); the host keeps every plan, out of sight (vol.live)
  function volPlanIn(from, d) {
    const t = volById(d.id); if (!t || !vol || vol.ph !== 'plan' || state !== 'aim' || t.cpu || t.pl.seat !== from || vol.grp.indexOf(t) < 0) return;
    const whole = d.k === 'plan'; if (!whole && NET.host) return;       // the host hears every plan whole
    if (typeof d.x === 'number' && typeof d.y === 'number') { t.x = clamp(Math.round(d.x), 16, W - 17); t.y = clamp(Math.round(d.y), 0, H - 1); }
    if (whole && NET.host && typeof d.f === 'number') t.pl.fuel = Math.max(0, d.f | 0);   // driving is paid for on the driver's device
    if (whole) {
      const a = clamp(+d.a || 0, 0, 180), p = clamp(+d.p || 5, 5, 100), w = WEAPONS[d.w | 0] ? d.w | 0 : t.w;
      if (NET.host) vol.live[t.id] = { a: a, p: p, w: w };              // what goes if the clock runs out first (volGo)
      if (volSees(t)) { t.a = a; t.p = p; t.w = w; }
      if (d.ready) vol.plans[t.id] = { a: a, p: p, w: w, ready: true };
    } else if (d.ready && !vol.plans[t.id]) vol.plans[t.id] = { a: t.a, p: t.p, w: t.w, ready: true };   // a client: only that it is READY (its tick)
    hudDirty = true;
  }
  function volTick() {                                                    // netTick: this device's own tank, while it sets its shot
    if (vol.ph !== 'plan' || state !== 'aim' || (tickN & 7) !== 0) return;
    const t = tanks[cur]; if (!t || t.cpu || t.pl.seat !== NET.me || vol.grp.indexOf(t) < 0 || (vol.plans[t.id] && vol.plans[t.id].ready)) return;
    const sig = t.a + '|' + t.p + '|' + t.w + '|' + t.x + '|' + t.y; if (sig === vol.sig) return; vol.sig = sig;
    volSend(t, false);
  }
  // the strip over the field while a volley is planned: whose shot it is, the clock, who is READY
  function volBar() {
    const b = el('vbar'); if (!b) return;
    if (!vol && state === 'aim' && turnClk >= 0 && tanks[cur]) {          // SEQUENTIAL with the clock on: the time left for this shot
      const t = tanks[cur]; b.textContent = tName(t) + ' \u2014 YOUR SHOT \u00B7 ' + Math.ceil(turnClk); b.style.color = t.team.lite; b.classList.toggle('hot', turnClk <= 3); b.classList.toggle('under', bannerT > 0); b.hidden = false; return;
    }
    if (!vol || vol.ph !== 'plan' || state !== 'aim') { if (!b.hidden) b.hidden = true; el('fire').classList.remove('rdy'); return; }
    const t = tanks[cur], mine = t && !locked(t), clk = vol.clk >= 0 && (vol.q.length || NET.on) ? ' · ' + Math.ceil(vol.clk) : '';
    let text, col;
    if (mine) { text = (NET.on ? '' : tName(t) + ' — ') + 'SET YOUR SHOT' + clk; col = t.team.lite; }
    else {
      const wait = vol.grp.filter(function (q) { return q.alive && !q.cpu && !(vol.plans[q.id] && vol.plans[q.id].ready); }).map(function (q) { return tName(q); });
      text = (wait.length ? 'WAITING FOR ' + wait.join(', ') : opts.fire === 'team' ? 'TEAM ' + 'ABCD'[vol.side - 10] + ' AIMING' : 'ALL GUNS AIMING') + clk; col = vol.grp[0] ? vol.grp[0].team.lite : '';
    }
    b.textContent = text; b.style.color = col || ''; b.classList.toggle('hot', vol.clk >= 0 && vol.clk <= 3 && clk !== ''); b.classList.toggle('under', bannerT > 0); b.hidden = false;   // not under the banner while it says the same
    el('fire').classList.toggle('rdy', !!mine);
  }
  // drawn over the field (16-drawing.js): a tick over every tank whose shot is locked in; true if cur gets the usual marker
  function volMarks() {
    for (let i = 0; i < vol.grp.length; i++) {
      const t = vol.grp[i], P = vol.plans[t.id]; if (!t.alive || !P || !P.ready || scrHid(t)) continue;   // scrHid: in smoke, no tick to give it away (12d-smoke.js)
      const x = t.x - camXi, y = t.y - camYi - KINDS[t.kind || 0].hh * 2 - 22;
      cx.fillStyle = '#141226'; cx.fillRect(x - 6, y - 1, 13, 10);
      cx.fillStyle = '#7dff5a'; cx.fillRect(x - 4, y + 4, 2, 2); cx.fillRect(x - 2, y + 5, 2, 2); cx.fillRect(x, y + 3, 2, 2); cx.fillRect(x + 2, y + 1, 2, 2); cx.fillRect(x + 4, y, 1, 2);   // a little green tick
    }
    const t = tanks[cur]; return vol.ph === 'plan' && !!t && !locked(t);
  }
