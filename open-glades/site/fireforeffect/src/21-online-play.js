  // ---------- online play ----------
  // A relay passes messages between the people in a room; it knows nothing about the game. Whoever controls the tank whose turn
  // it is (the host, for computer tanks and for every volley) is the authority for that turn. When it fires it sends a start
  // snapshot with the shot: everything the battle will read (terrain, tanks, debris in the air, meteors, timers, the shared dice).
  // Every device loads it at the top of a step and plays the shot out with the same code from the same numbers, so what one
  // player sees is what everyone sees. The authority alone then decides what comes next (who is up, the pay, the wind) and
  // sends a sync with a hash of how the shot ended: a device whose own ending differs counts a desync, and is set straight.
  // Between shots the host alone rolls the weather (lightning, meteors, rain, mines going off) and tells the others as it
  // happens (k 'ev'; looks only, 'evc'). Shops run on each player's own device, over the new round's field, which the host rolls
  // and sends first (k 'next', with the round's PLAYER ORDER); then the utility phase, run by the host (k 'utils' to all, k 'dep'
  // from a player), and the host's first sync starts the round (first).
  const PV = 4;                                                           // protocol version: a device on another one cannot share a game (3: the field before the shop, the utility phase; 4: PLAYER ORDER, with the field)
  const NET = { on: false, ws: null, me: 0, host: false, code: '', peers: [], kits: {}, kitsDone: [], queue: [], ghost: false, fresh: false, base: null, lastPay: null, lastAim: '', note: '', ping: 0, http: false,
    pv: {}, seq: 0, bh: 0, bad: false, full: false, shotN: 0, inShot: false, rough: false, tk: 0, dp: null, dpH: null, dpAt: 0, took: -1, taking: false, ask: [], needs: [], ser: 0, seen: {}, utilNeed: [], utilDone: [], deps: [], depN: 0, first: false, desync: 0, late: 0, gaps: 0, big: 0, rs: 0, evs: 0, drop: 0, rain: [], weedT: 0, metId: 0, log: [] };
  // queue: what has come in for the battle (syncs, shot starts, items, weather), taken in order at the top of a step (netInbox).
  // seq/bh: the last terrain delta and a hash of the terrain everyone agreed on; bad: ours is known wrong (a full one is asked for).
  // shotN: shot starts so far; inShot: a shot under way here, its ending not yet settled; tk: its ticks; dp: where this device's
  // own playing of it settled ({ h, tk }), dpAt: when; dpH: the authority's, for its sync. took: the last shot whose ending the host
  // decided in its authority's place (netTake), taking: the host is about to. ask: items this device has asked the host for in a
  // volley, not yet heard back. ser: the number on this device's last message; seen: the last number had from each peer (netMsg).
  // needs: whose 'need' the host is to answer (netTerr). desync/late/gaps/big/drop: the counters (window.FFE.net); log: the last few things that went wrong.
  // utilNeed/utilDone: the utility phase's players with something to deploy, and those who are done (the host's word); deps: what has
  // gone up, [tank, item] in the host's order, and depN how many of them this device has shown. first: the sync being made starts a round.
  let seats = [null, null, null, null, null, null, null, null];           // per colour: the peer who drives it
  let goReq = null;                                                       // a shot this device has decided on, to start at the top of the next step (goRun)
  function locked(t) { return t.cpu || (NET.on && t.pl.seat !== NET.me) || (vol !== null && volLocked(t)); }   // a volley: only whoever is setting a shot here (08b-volley.js)
  function netAuth(i) { const t = tanks[i]; if (!t) return NET.host; if (NET.taking && NET.host && i === cur) return true; return t.cpu ? NET.host : t.pl.seat === NET.me; }
  function netOwner(t) { return !t || t.cpu ? 1 : t.pl.seat; }            // the peer who drives t (1: the host, for the computer)
  function netLog(s) { NET.log.push(s); if (NET.log.length > 40) NET.log.splice(0, NET.log.length - 40); }
  function num(v) { return typeof v === 'number' && isFinite(v); }        // a number from a peer that the game can use
  function netCalm() { NET.queue = []; NET.inShot = false; NET.dp = null; NET.dpH = null; NET.taking = false; NET.ask = []; NET.needs = []; NET.first = false; NET.keep = null; goReq = null; }   // nothing of a battle outlives it (toMenu, nextRound)
  function netUtilReset() { NET.utilNeed = []; NET.utilDone = []; NET.deps = []; NET.depN = 0; }   // nor of a utility phase (toMenu, nextRound, netReset)
  function netSend(d, to) { d.ser = ++NET.ser; if (NET.ws && NET.ws.readyState === 1) NET.ws.send(JSON.stringify(to ? { t: 'msg', d: d, to: to } : { t: 'msg', d: d })); }
  function netRaw(o) { if (NET.ws && NET.ws.readyState === 1) NET.ws.send(JSON.stringify(o)); }
  function byId(list, id) { for (let i = 0; i < list.length; i++) if (list[i].id === id) return list[i]; return null; }
  // The same messages over plain HTTP, for gateways that will not pass a WebSocket: one request held open
  // for whatever arrives, and what we have to say posted in order a few times a second (64 at most a time: the relay keeps no more).
  function HttpSock() {
    const me = this, base = '/fireforeffect/net/'; let busy = false, out = [], sid = '', fails = 0, timer = 0;
    me.readyState = 0;
    const fail = function () { if (me.readyState === 3) return; me.readyState = 3; clearInterval(timer); if (me.onclose) me.onclose(); };
    const poll = function () {
      if (me.readyState !== 1) return;
      fetch(base + 'poll?sid=' + sid, { cache: 'no-store' }).then(function (r) { if (!r.ok) throw new Error('gone'); return r.json(); }).then(function (list) {
        fails = 0; if (me.readyState !== 1) return;
        for (let i = 0; i < list.length; i++) if (me.onmessage) me.onmessage({ data: JSON.stringify(list[i]) });
        poll();
      }).catch(function (e) { if (me.readyState !== 1) return; if (e.message === 'gone' || ++fails > 3) fail(); else setTimeout(poll, 1000); });
    };
    const flush = function () {
      if (busy || !out.length || me.readyState !== 1) return; busy = true; const batch = out.splice(0, 64);
      fetch(base + 'send?sid=' + sid, { method: 'POST', body: '[' + batch.join(',') + ']' }).then(function (r) { busy = false; if (!r.ok) fail(); else if (out.length) flush(); }).catch(function () { busy = false; out = batch.concat(out); if (++fails > 3) fail(); });
    };
    me.send = function (str) { out.push(str); };
    me.close = function () { if (me.readyState === 3) return; me.readyState = 3; clearInterval(timer); if (sid) try { fetch(base + 'close?sid=' + sid, { method: 'POST', keepalive: true }); } catch (e) { /* leaving anyway */ } };
    fetch(base + 'open', { method: 'POST' }).then(function (r) { if (!r.ok) throw new Error('no'); return r.json(); }).then(function (j) {
      if (me.readyState === 3) return; sid = j.sid; me.readyState = 1; timer = setInterval(flush, 110); if (me.onopen) me.onopen(); flush(); poll();
    }).catch(fail);
  }
  function netOpen(first) {
    netClose(); NET.note = 'Connecting…'; drawSetup();
    const wire = function (ws, isWs) {
      NET.ws = ws; let opened = false;
      ws.onopen = function () { opened = true; ws.send(JSON.stringify(first)); };
      ws.onmessage = function (e) { if (NET.ws !== ws) return; let m; try { m = JSON.parse(e.data); } catch (err) { return; } netIn(m); };
      ws.onclose = function () {
        if (NET.ws !== ws) return;
        if (isWs && !opened) { NET.http = true; wire(new HttpSock(), false); return; }   // no WebSocket here: use plain requests
        const was = NET.on; netReset(); NET.note = was ? 'Lost the connection to the game.' : NET.note === 'Connecting…' ? 'Could not reach the game server.' : NET.note; if (was || state === 'menu') toMenu();
      };
    };
    let ws = null;
    if (!NET.http) try { ws = new WebSocket((location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host + '/fireforeffect/ws'); } catch (e) { ws = null; }
    if (ws) { wire(ws, true); setTimeout(function () { if (NET.ws === ws && ws.readyState === 0) try { ws.close(); } catch (e) { /* falls back on close */ } }, 4000); } else wire(new HttpSock(), false);
    clearInterval(NET.ping); NET.ping = setInterval(function () { netRaw({ t: 'ping' }); }, 25000);
  }
  function netReset() {
    names = [null, null, null, null, null, null, null, null]; clearInterval(NET.ping); NET.on = false; NET.ws = null; NET.me = 0; NET.host = false; NET.code = ''; NET.peers = []; NET.kits = {}; NET.kitsDone = []; NET.queue = []; NET.base = null; seats = [null, null, null, null, null, null, null, null];
    NET.pv = {}; NET.seq = 0; NET.bh = 0; NET.bad = false; NET.full = false; NET.rain = []; NET.took = -1; NET.seen = {}; netUtilReset(); netCalm();
  }
  function netClose() { const ws = NET.ws; netReset(); if (ws) try { ws.close(); } catch (e) { /* already gone */ } }
  function netLobby(to) { if (NET.on && NET.host) netSend({ k: 'lobby', pv: PV, ed: EDITION, kinds: kinds, setup: setup, sides: sides, opts: opts, seats: seats, names: names, bioff: bioOff }, to); }   // bioff: the biomes RANDOM leaves out (22-menu.js)
  // the host does not start while anyone in the room runs another version (an old page says nothing, so it counts as one)
  function netPvWait() {
    if (!NET.on || !NET.host) return '';
    const who = NET.peers.filter(function (p) { return NET.pv[p] !== PV; }).map(function (p) { const i = seats.indexOf(p); return i >= 0 ? (names[i] || TEAMS[i].name) : 'SOMEONE'; });
    return who.length ? who.join(', ') + (who.length > 1 ? ' are' : ' is') + ' on an older version of the game and must reload the page before you can start.' : '';
  }
  function netPvNote() { const w = netPvWait(); if (w && state === 'menu') el('setup-note').textContent = w; }
  { const stop = function (e) { const w = netPvWait(); if (!w || state !== 'menu') return; e.stopImmediatePropagation(); e.preventDefault(); el('setup-note').textContent = w; snd('ui'); };
    el('btn-start').addEventListener('click', stop, true);
    document.addEventListener('keydown', function (e) { if (e.key === 'Enter' && !(e.target && (e.target.tagName === 'INPUT' || (e.target.closest && e.target.closest('#slots, #opts'))))) stop(e); }, true); }
  function netIn(m) {
    if (m.t === 'room') {
      NET.on = true; NET.me = m.you; NET.host = !!m.host; NET.code = m.code; NET.peers = m.peers || []; NET.note = '';
      names = [null, null, null, null, null, null, null, null];
      if (NET.host) { let mine = setup.indexOf(1); if (mine < 0) mine = 0; for (let i = 0; i < 8; i++) { if (setup[i] === 1) setup[i] = 0; seats[i] = null; } setup[mine] = 1; seats[mine] = NET.me; names[mine] = myName || null; }
      else { netSend({ k: 'hello', pv: PV }, 1); if (myName) netSend({ k: 'name', name: myName }, 1); }   // the host keeps everyone's name, and checks everyone's version
      drawSetup(); snd('start');
    } else if (m.t === 'err') { NET.note = m.why || 'Could not join.'; const ws = NET.ws; NET.ws = null; if (ws) try { ws.close(); } catch (e) { /* gone */ } netReset(); drawSetup(); }
    else if (m.t === 'closed') { netClose(); NET.note = 'The host closed the game.'; toMenu(); }
    else if (m.t === 'peer') {
      if (m.on) { NET.peers.push(m.id); if (NET.host) { let i = setup.indexOf(0); if (i >= SLOTS) i = -1; if (i < 0) for (let k = 0; k < SLOTS; k++) if (setup[k] > 1) { i = k; break; } if (i >= 0) { setup[i] = 1; seats[i] = m.id; } netLobby(); } drawSetup(); netPvNote(); snd('ui'); }
      else {
        NET.peers = NET.peers.filter(function (p) { return p !== m.id; }); delete NET.pv[m.id];
        const i = seats.indexOf(m.id);
        if (state === 'menu') { if (NET.host && i >= 0) { setup[i] = 0; seats[i] = null; names[i] = null; netLobby(); } drawSetup(); netPvNote(); }
        else if (i >= 0) {                                              // mid-game: the computer takes the tank over
          seats[i] = null; const p = players.filter(function (q) { return q.id === i; })[0], t = tanks.filter(function (q) { return q.id === i; })[0];
          const was = t ? tName(t) : ''; names[i] = null;
          if (p) { p.cpu = true; p.mode = 'trained'; p.seat = 0; p.name = null; }   // back to its colour's name
          if (t) { t.cpu = true; t.ai = 'trained'; t.gone = m.id; buildTankHud(); if (t.alive) banner(was + ' LEFT · CPU TAKES OVER', t.team.lite); if (NET.host && tanks[cur] === t && state === 'aim' && !vol) ai = { t: 0, plan: null }; }   // in a volley the host plans for it (volStep)
          // gone: what it sent before it went is still its word (netFromOk). Mid-shot the host is the authority now: still playing the
          // shot out, it decides it at its decision point (netDP); already there, waiting for the sync that will not come, it decides now
          if (t && NET.host && tanks[cur] === t && !vol) netTake('left');
          if (NET.host && state === 'shop') netCheckKits();
          if (NET.host && state === 'util' && p) netUtilLeft(p);         // in the utility phase the computer deploys for it at once, and it is done
          if (state === 'shop' || state === 'util') netWaitDraw();       // gone from the waiting list on every device (the host's next list says so too)
          hudDirty = true;
        }
      }
    } else if (m.t === 'msg' && m.d) netMsg(m.from, m.d);
  }
  // what waits its turn in the queue. next: the host's NEXT ROUND with its new field, behind the sync that ended the round (its pay is in it)
  const NET_SIM = { sync: 1, fire: 1, volley: 1, mid: 1, item: 1, ev: 1, next: 1 };
  function ints8(a, lo, hi) { return Array.isArray(a) && a.length === 8 && a.every(function (v) { return v === null || (Number.isInteger(v) && v >= lo && v <= hi); }); }
  function netMsg(from, d) {
    if (!d || typeof d !== 'object') return;
    if (num(d.ser)) {                                                     // every message is numbered by its sender: one had already is a copy (the HTTP fallback can post a batch twice)
      if (d.ser <= (NET.seen[from] || 0)) { NET.drop++; netLog('dropped ' + d.k + ' from ' + from + ': seen'); return; }
      NET.seen[from] = d.ser;
    }
    if (d.k === 'lobby' || d.k === 'start') {
      if (from !== 1 || !ints8(d.setup, 0, MODES.length - 1) || !ints8(d.sides, 0, 3) || !ints8(d.seats, 0, 1e9) || !d.opts || typeof d.opts !== 'object') return;
      if (d.kinds !== undefined && !ints8(d.kinds, 0, KINDS.length)) return;
      if ((d.ed || 'full') !== EDITION) { netClose(); NET.note = 'That game is running a different edition of Fire for Effect.'; toMenu(); return; }   // the editions have different arsenals: they cannot share a battle
      if ((d.k === 'lobby' || d.pv !== undefined) && d.pv !== PV) { netClose();   // (the lobby says; an old host's says nothing)
        NET.note = (d.pv || 0) > PV ? 'That game is on a newer version of Fire for Effect: reload the page to update, then join again.' : 'That game is on an older version of Fire for Effect: the host must reload the page to update.'; toMenu(); return; }
      setup = d.setup; sides = d.sides; seats = d.seats; names = namesIn(d.names); if (Array.isArray(d.kinds)) { if (d.k === 'start') kindsNow = d.kinds; else kinds = d.kinds; } for (const k in DEF) if (typeof d.opts[k] === 'string') opts[k] = d.opts[k]; if (d.k === 'lobby') bioHost = Array.isArray(d.bioff) ? d.bioff.filter(function (k) { return typeof k === 'string'; }).slice(0, 64) : null;
      if (d.k === 'start') startGame(); else if (state === 'menu') drawSetup();
    } else if (d.k === 'hello') { if (NET.host) { NET.pv[from] = Number.isInteger(d.pv) ? d.pv : 0; if (state === 'menu') { drawSetup(); netPvNote(); } } }
    else if (d.k === 'name') { if (!NET.host) return; const i = seats.indexOf(from); if (i >= 0) { names[i] = cleanName(d.name) || null; netLobby(); drawSetup(); netPvNote(); } }   // a player in the lobby says what to call them
    else if (d.k === 'lobby0') { if (from === 1) toMenu(); }
    else if (d.k === 'fly') { if (from === 1 && !NET.host && OPTS.fly.vals.indexOf(d.v) >= 0) { opts.fly = d.v; drawFly(); } }   // the host changed the flight speed during the game (24-fast-forward.js)
    else if (d.k === 'kits') { if (from === 1 && Array.isArray(d.done) && d.done.length <= 8) { NET.kitsDone = d.done.filter(function (n) { return typeof n === 'number'; }); netWaitDraw(); } }   // who has finished shopping, from the host
    else if (d.k === 'utils') netUtilIn(from, d);                         // the utility phase, from the host: who must choose, who is done, what has gone up
    else if (d.k === 'dep') netDepIn(from, d);                            // a player's choice in the utility phase, to the host
    else if (d.k === 'kit') {
      if (!NET.host || state !== 'shop') return; const p = players.filter(function (q) { return q.id === d.id && q.seat === from; })[0]; if (!p) return;
      if (!Array.isArray(d.ammo) || d.ammo.length !== WEAPONS.length || !d.ammo.every(num) || !plainCounts(d.items)) return netLog('bad kit from ' + from);
      p.money = Math.max(0, +d.money || 0); p.fuel = Math.max(0, +d.fuel || 0); p.items = Object.assign({}, d.items); p.ammo = d.ammo.map(function (a) { return a < 0 ? Infinity : a; });
      NET.kits[p.id] = true; netCheckKits();
    } else if (NET_SIM[d.k]) { if (state !== 'menu') { d.from = from; d.at = Date.now(); NET.queue.push(d); } }   // played at the top of a step, in order (netInbox)
    else if (d.k === 'evc') { if (from === 1 && state !== 'menu' && lookOk(d)) envLook(d); }   // looks only: at once
    else if (d.k === 'need') { NET.full = true; if (NET.host && NET.needs.length < 8) NET.needs.push({ to: from, seq: num(d.seq) ? d.seq : 0 }); }   // someone's terrain is wrong: the next snapshot from here goes whole, and the host sends its own (netTick)
    else if (d.k === 'terr') { if (from === 1) terrIn(d); }
    else if (d.k === 'plan' || d.k === 'seen') volPlanIn(from, d);        // a player's shot in a volley being planned, or only where it is and whether it is READY (08b-volley.js)
    else if (d.k === 'aim') {
      if (vol) return;
      const t = tanks[cur]; if (!t || state !== 'aim' || netAuth(cur) || from !== netOwner(t) || !num(d.a) || !num(d.p) || !num(d.x) || !num(d.y) || !WEAPONS[d.w]) return;
      t.a = clamp(d.a, 0, 180); t.p = clamp(d.p, 5, 100); t.w = d.w; t.x = clamp(d.x, 0, W - 1); t.y = clamp(d.y, 0, H - 1); hudDirty = true;
    }
  }
  function plainCounts(o) { if (!o || typeof o !== 'object' || Array.isArray(o)) return false; for (const k in o) if (!num(o[k])) return false; return true; }   // an items list: { id: how many }
  function netTick() {                                                    // every tick, from step(): this device's aim, to the others
    if (vol) volTick();                                                   // a volley: this device's own plan goes out instead
    else if (state === 'aim' && (tickN & 7) === 0 && netAuth(cur)) { const t = tanks[cur], sig = t.a + '|' + t.p + '|' + t.w + '|' + t.x + '|' + t.y + '|' + cur; if (sig !== NET.lastAim) { NET.lastAim = sig; netSend({ k: 'aim', a: t.a, p: t.p, w: t.w, x: t.x, y: t.y }); } }
    if (NET.rain.length && ((tickN & 7) === 0 || NET.rain.length > 40)) netRain();
    if (NET.host && ENV.key === 'desert' && weeds.length && (state === 'aim' || state === 'flight' || state === 'settle') && (NET.weedT += DT) > 1) { NET.weedT = 0; netSend({ k: 'evc', e: 'weeds', d: weeds.map(function (w) { return [w.x, w.y, w.vx, w.vy, w.rot, w.wait, w.k]; }) }); }   // tumbleweeds: where the host's are, while there is a battle to see them in
    if (NET.needs.length) NET.needs = NET.needs.filter(function (n) { if (NET.seq < n.seq) return true; netTerr(n.to); return false; });   // once this device has had the snapshot that did not fit there
    if (NET.host && NET.inShot && NET.dp && Date.now() - NET.dpAt > NET_TAKE) netTake('no word for ' + (NET_TAKE / 1000) + ' s');   // the authority has gone quiet (a phone asleep): the host decides
  }
  // ---- the queue, at the top of every step ----
  // A sync waits until this device's own playing of the shot has settled (or 15 s in flight, 6 s in settle: then it is late).
  // A shot start never waits: whatever is before it is applied first. Weather from the host belongs to the time between two
  // shots: it waits for the sync before it, and one from before the latest shot start is dropped. Nothing of a battle is taken
  // while there is none (the lobby, the shop and utility phase, the scores; but they take the new round's first sync, which ends them).
  function netStart(d) { return d.k === 'fire' || d.k === 'volley' || d.k === 'mid'; }
  function netSyncDue(d) { return !NET.inShot || !!NET.dp || Date.now() - d.at > (state === 'flight' ? 15000 : 6000); }
  function netBehind() { return NET.inShot && !NET.dp && NET.queue.length > 0; }   // playing a shot out while the others have moved on: catch up (frame)
  function netInbox() {
    const Q = NET.queue; let ahead = false;
    for (let i = 0; i < Q.length; i++) if (netStart(Q[i])) { ahead = true; break; }
    while (Q.length) {
      const d = Q[0];
      if (d.k === 'next') { Q.shift(); if (d.from === 1) { nextRound(d); return; } continue; }   // the host's next round, with its field
      if (d.k === 'sync') { if (!ahead && !netSyncDue(d)) return; Q.shift(); if (netAccept(d, state === 'menu' || state === 'over' || ((state === 'shop' || state === 'util') && !d.first))) netApply(d); continue; }   // in the shop or the utility phase only the one that starts the round
      if (d.k === 'ev') {
        if (d.from !== 1 || !num(d.n) || d.n < NET.shotN || (ahead && (NET.inShot || d.n > NET.shotN))) { Q.shift(); continue; }   // stale: a shot started since
        if (NET.inShot || d.n > NET.shotN) { if (Q.some(function (q) { return q.k === 'sync'; })) { Q.shift(); continue; } return; }   // from before the sync behind it: the sync says what is true
        Q.shift(); if (state !== 'shop' && state !== 'util' && state !== 'over' && evOk(d)) { envIn(d); NET.evs++; } continue;
      }
      if (d.k === 'item') { Q.shift(); if (!NET.inShot && state === 'aim') netItem(d); continue; }   // one that crossed a shot start is dropped: the start says what is true
      Q.shift(); if (netAccept(d, state !== 'aim' && state !== 'flight' && state !== 'settle')) { netGo(d); return; }   // a shot starts: one a step
    }
  }
  // a shot start or a sync, taken or not: only from whoever runs the turn here, and not out of its time
  function netAccept(d, off) {
    let why = off ? 'no battle' : !netFromOk(d) ? 'not theirs' : '';
    if (!why && d.k === 'fire' && !(num(d.a) && num(d.p) && num(d.x) && num(d.y) && WEAPONS[d.w])) why = 'malformed';
    if (!why && d.k === 'volley' && !(Number.isInteger(d.n) && Array.isArray(d.plans) && d.plans.length <= 8 && d.plans.every(function (P) { return P && num(P.id) && num(P.a) && num(P.p) && num(P.w) && num(P.x) && num(P.y); }))) why = 'malformed';
    if (!why && netStart(d) && d.ss != null && !(d.V = snapCheck(d.ss, false, d.k === 'fire' && !vol))) why = 'malformed snapshot';   // (V: what it decodes, for netGo)
    if (!why) return true;
    NET.drop++; netLog('dropped ' + d.k + ' from ' + d.from + ': ' + why); return false;
  }
  // Who may start a shot or end one here: the driver of the tank whose turn it is here (t.gone: one who has left, for what it sent
  // before it went), the host for the computer and for every volley. A sync from the host is always taken: it sends one only when
  // it has the say (its turn, the computer's, a volley, a new round, a shot it decided itself: took), and so a device that has
  // somehow lost the thread is put back on it. After a took, a sync for that shot from the authority the host stood in for is stale.
  function netFromOk(d) {
    if (d.k === 'volley') return d.from === 1;
    if (d.k === 'sync') {
      if (d.from === 1) return true;
      if (d.h && num(d.h.n) && d.h.n <= NET.took) return false;
    }
    if (vol) return d.from === 1;
    const t = tanks[cur]; return !!t && (d.from === netOwner(t) || d.from === t.gone);
  }
  function netSyncQ() { return NET.queue.some(function (q) { return q.k === 'sync' && netFromOk(q); }); }   // the authority's word is already here
  // the host decides a shot it has played to its decision point in its authority's place: one who has left, or who has said
  // nothing for NET_TAKE ms since the host got there (a phone asleep, still connected). Its sync goes whole and says so (took).
  // A sync from the sleeper that comes after that is stale everywhere (netFromOk); the sleeper itself, if it hears the host before
  // it settles, never sends one (netDP).
  const NET_TAKE = 20000;
  function netTake(why) {
    if (!NET.host || !NET.inShot || !NET.dp || netSyncQ()) return;
    NET.dpH = { n: NET.shotN, h: NET.dp.h, tk: NET.dp.tk, r: NET.rough }; NET.inShot = false; NET.took = NET.shotN; NET.taking = true; NET.full = true;
    netLog('took shot ' + NET.shotN + ': ' + why); console.warn('FFE: the host decides shot ' + NET.shotN + ' (' + why + ')');
  }
  // items. Offline, and online on one's own turn, an item is used at once and the others are told (k 'item'). In a volley the host's
  // start snapshot says what everyone has, so a player asks the host instead (ask): the host uses it if the volley has not gone yet
  // and tells everyone, the asker included; one that comes too late is not used, and the asker is told so (netGo). So no device
  // ever sees an item used and then undone.
  function netItem(d) {
    const t = num(d.tank) ? byId(tanks, d.tank) : null, it = typeof d.id === 'string' ? item(d.id) : null, sd = num(d.sd) ? d.sd >>> 0 : undefined; if (!t || !it) return;
    if (d.ask) {
      if (!NET.host || !vol || vol.ph !== 'plan' || t.cpu || t.pl.seat !== d.from || vol.grp.indexOf(t) < 0 || (vol.plans[t.id] && vol.plans[t.id].ready)) return;
      const s = sd === undefined ? (vrnd() * 4294967296) >>> 0 : sd;
      if (useItem(t, it, s)) netSend({ k: 'item', tank: t.id, id: it.id, sd: s });
      return;
    }
    if (vol ? d.from !== 1 || NET.host : d.from !== netOwner(t) || netAuth(cur)) return;
    NET.ask = NET.ask.filter(function (a) { return a.tank !== t.id || a.id !== it.id; });   // the host's word on what this device asked for
    t.pl.items[it.id] = Math.max(1, t.pl.items[it.id] || 0); if (it.shield) t.sh = null; NET.ghost = true; useItem(t, it, sd); NET.ghost = false;
  }
  function netAsk(t, it) { NET.ask.push({ tank: t.id, id: it.id }); netSend({ k: 'item', ask: 1, tank: t.id, id: it.id, sd: (vrnd() * 4294967296) >>> 0 }, 1); snd('ui'); }
  // ---- shot starts ----
  // fire(), volGo() and a death in the middle of an aim only ask (goReq); here, at the top of the next step, the authority takes
  // the start snapshot, loads it itself (so whatever it does not carry is reset the same way here as everywhere), sends it, and
  // starts the shot. Every other device does the same with the message at the top of one of its own steps (netGo).
  function goRun() {
    const g = goReq; goReq = null;
    if (state !== 'aim') return;
    if (g.k === 'fire') { if (vol || !tanks[cur] || (NET.on && !netAuth(cur))) return; payPot(); }   // whatever the last shot earned is paid before the snapshot
    let d = { k: g.k };
    if (g.k === 'volley') { if (!vol || vol.ph !== 'plan') return; d.n = vol.n; d.plans = g.list; g.list.forEach(function (P) { const t = volById(P.id); if (t) { P.x = t.x; P.y = t.y; } }); }   // where they stand now, as the snapshot has them
    if (g.k === 'fire') { const t = tanks[cur]; d.a = t.a; d.p = t.p; d.w = t.w; d.x = t.x; d.y = t.y; }
    if (NET.on) {
      rngS = (Math.random() * 4294967296) | 0;                            // fresh dice for the shot
      const was = { base: NET.base ? NET.base.slice() : null, seq: NET.seq, bh: NET.bh, full: NET.full, bad: NET.bad };   // the terrain chain as it stands, in case this one is not sent
      d.ss = snapMake(false, true); let s = JSON.stringify(d);
      if (s.length > (NET.cap || 500000)) {                               // too big to send in good time: this shot is played back the old way, and the chain is left where everyone has it
        NET.big++; NET.base = was.base; NET.seq = was.seq; NET.bh = was.bh; NET.full = was.full; NET.bad = was.bad;
        console.warn('FFE: start snapshot of ' + s.length + ' bytes not sent'); delete d.ss; s = JSON.stringify(d);
      } else snapLoad(d.ss, true);
      if (NET.ws && NET.ws.readyState === 1) NET.ws.send('{"t":"msg","d":' + s.slice(0, -1) + ',"ser":' + (++NET.ser) + '}}');
    }
    shotBegin(!d.ss); if (testHold) NET.lastGo = d;                       // (lastGo: for the tests that drive step() themselves)
    goDo(d, true);
  }
  function netGo(d) {                                                     // a shot start from the authority
    if (d.ss && !snapLoad(d.ss, false, d.V)) d.ss = null;                // (it sets the dice too)
    if (NET.ask.length) { const t = byId(tanks, NET.ask[0].tank), it = item(NET.ask[0].id); if (t && it) say(t, 'TOO LATE: ' + it.name, 'pay'); NET.ask = []; }   // an item asked for that the host did not get in time: not used, still in the kit (said where pay is, so the guns' one-liners do not cover it)
    shotBegin(!d.ss || NET.bad);
    goDo(d, false);
  }
  function netRain() { if (NET.on && NET.host && NET.rain.length) netSend({ k: 'ev', e: 'rain', n: NET.shotN, xs: NET.rain }); NET.rain = []; }   // the host's rain, a few cells at a time
  function shotBegin(rough) { netRain(); NET.shotN++;                     // (rain from before the shot goes as from before it)
    NET.tk = 0; NET.dp = null; NET.dpH = null; NET.inShot = NET.on; NET.rough = rough; }
  function goDo(d, mine) {
    if (d.k === 'fire') {
      const t = tanks[cur]; if (!t) return;
      if (!mine) { if (!d.ss) { t.a = d.a; t.p = d.p; t.w = d.w; t.x = d.x; t.y = d.y; } if (!(t.ammo[t.w] > 0)) t.ammo[t.w] = 1; pot = null; }
      state = 'aim'; NET.ghost = !mine; blame = t; pot = { by: t, sum: 0, hit: [] }; shoot(t); NET.ghost = false;
    } else if (d.k === 'volley') { if (vol && Array.isArray(d.plans)) { state = 'aim'; vol.ph = 'plan'; volFire(d.plans, !mine); } }
    else if (d.k === 'mid') { state = 'settle'; stT = 0; quiet = 0; again = true; ai = null; closePicker(); }   // weather or a mine got someone mid-turn
  }
  // the decision point: a shot has settled (14-update.js). Its ending is hashed with the ticks it took; the authority sends that
  // with its sync, anyone else keeps it to compare when the sync comes. (An authority that finds a sync already waiting does not
  // decide: it is the host's, which decided in its place while this device slept, or the word of one who ran the shot and has left.)
  function netDP() {
    if (!NET.on || !NET.inShot || NET.dp) return;
    NET.dp = { h: simHash(), tk: NET.tk }; NET.dpAt = Date.now();
    if (netCur() && !netSyncQ()) { NET.dpH = { n: NET.shotN, h: NET.dp.h, tk: NET.tk, r: NET.rough }; NET.inShot = false; }
  }
  const HASH_F = new Float64Array(1), HASH_U = new Uint32Array(HASH_F.buffer);
  function simHash() {                                                    // terrain, tanks, mines, debris in the air, and where the shared dice are
    let h = 0x811c9dc5 | 0;
    for (let i = 0, n = G.length; i < n; i++) h = Math.imul(h ^ G[i], 16777619);
    const f = function (v) { HASH_F[0] = v; h = Math.imul(h ^ HASH_U[0], 16777619); h = Math.imul(h ^ HASH_U[1], 16777619); };
    for (let i = 0; i < tanks.length; i++) { const t = tanks[i]; f(t.x); f(t.y); f(t.hp); f(t.alive ? 1 : 0); f(t.burn); f(t.sh ? t.sh.hp : -1); }
    for (let i = 0; i < mines.length; i++) { f(mines[i].x); f(mines[i].y); f(mines[i].fuse); }
    f(grains.length); f(rngS); f(wind);
    return h >>> 0;
  }
  // ---- end of a turn ----
  function netApply(d) {
    const sn = d.snap, V = snapCheck(sn, false, !d.over && !(sn && sn.vol)), pays = d.pays || (d.pay ? [d.pay] : []);
    if (!V || (sn.vol && !volOk(sn.vol)) || (d.sn !== undefined && !Number.isInteger(d.sn)) || (d.r !== undefined && !Number.isInteger(d.r)) || !Array.isArray(pays) || pays.length > 8) {
      NET.drop++; netLog('dropped a malformed sync from ' + d.from); console.warn('FFE: a malformed sync from ' + d.from + ' was not taken'); return;
    }
    if (NET.inShot) {                                                     // how this device's playing of the shot compares with the authority's
      const H = d.h && typeof d.h === 'object' ? d.h : null;
      if (H && H.n === NET.shotN && !H.r && !NET.rough) {
        if (!NET.dp) { NET.late++; netLog('late shot ' + H.n + ' at tick ' + NET.tk + ' of ' + H.tk); }
        else if (NET.dp.h !== H.h || NET.dp.tk !== H.tk) { NET.desync++; netLog('desync shot ' + H.n + ': ' + NET.dp.h + '/' + NET.dp.tk + ' here, ' + H.h + '/' + H.tk + ' there'); console.warn('FFE desync on shot ' + H.n, NET.dp, H); }
      } else if (H && H.n === NET.shotN) NET.rs++;
    }
    NET.inShot = false; NET.dp = null; if (d.sn !== undefined) NET.shotN = d.sn;
    if (d.took && d.from === 1) NET.took = Math.max(NET.took, NET.shotN);  // the host decided this one: a sync for it from anyone else is stale
    if (!snapLoad(sn, false, V)) return;
    cooks = []; shots = []; bullets = []; strikes = []; planes = []; balls = []; salvos = []; sfw.length = 0; dfRays.length = 0; digs.length = 0; portals.length = 0; if (AU) AU.whistle(null);
    pays.forEach(function (p) { const t = p && num(p.id) ? byId(tanks, p.id) : null; if (t && typeof p.text === 'string') say(t, p.text.slice(0, 60), 'pay'); });   // a volley pays several
    if (d.over) { showOver(); return; }
    const first = d.first && d.from === 1 && (state === 'shop' || state === 'util');   // the round starts: shop and utility phase are over
    if (first) { phaseEnd(); if (d.r !== undefined) rngS = d.r | 0; }      // (the shared dice as the host has them at the start)
    if (sn.vol) volStart(sn.vol); else { vol = null; beginTurn(sn.cur, true); }   // a volley's planning, or one tank's turn
    if (first) { camReset(); snd('start'); amb(); el('env').textContent = envLabel(); }
  }
  function netSync(over) {
    const d = { k: 'sync', over: !!over, pay: NET.lastPay, snap: snapMake(false), h: NET.dpH, sn: NET.shotN }; NET.lastPay = null; NET.dpH = null; NET.inShot = false;
    if (NET.taking) { d.took = 1; NET.taking = false; }                   // the host's decision in place of a silent authority (netTake)
    if (vol) { d.pays = NET.pays || []; NET.pays = []; if (!over) d.snap.vol = volSnap(); }   // a volley: everyone it paid, and the next one's planning
    if (NET.first) { d.first = 1; d.r = rngS; NET.first = false; }       // the round's first turn: everyone leaves the utility phase (or the shop) with it
    netSend(d);
  }
  // ---- a new round's field: the host rolls it and sends it with the round (k 'next'), before anyone shops ----
  function envPack() { const b = ENV.b; return { key: ENV.key, time: ENV.time, weather: ENV.weather, sky: ENV.sky, g: ENV.g, wall: WALL, cs: cityStreet ? Array.from(cityStreet) : null, cb: cityBld ? Array.from(cityBld) : null, fl: b.flavors ? [b.dirt, b.top, b.mud] : null, wxT: wxT, metT: metT }; }
  function netField() { NET.fresh = true; const d = { k: 'next', env: envPack(), snap: snapMake(true), r: rngS, ord: ord }; NET.fresh = false; netSend(d); }   // whole, and new (nf): the others build their tanks from it; ord: the round's PLAYER ORDER (08d-turn-order.js)
  function fieldIn(d) {                                                   // a client: the host's field, checked whole before anything is changed by it
    const sn = d && d.snap, V = sn && sn.full && sn.nf ? snapCheck(sn, false, false) : null;
    if (!V || !envOk(d.env, sn.W) || !Number.isInteger(d.r) || !ordOk(d.ord, sn.tanks.map(function (t) { return t.id; }))) { NET.drop++; netLog('dropped a malformed field from ' + (d && d.from)); console.warn('FFE: a malformed field was not taken'); return false; }
    applyEnv(d.env); fieldClear(); cur = -1; paused = false;
    if (!snapLoad(sn, false, V)) return false;
    rngS = d.r | 0; ord = d.ord.slice(); el('env').textContent = envLabel(); return true;   // the host's order: whichever device ends a turn hands on the next in it
  }
  function strs(o, keys) { return keys.every(function (k) { return typeof o[k] === 'string' && o[k].length < 40; }); }
  function nums(a, max) { return Array.isArray(a) && a.length <= max && a.every(num); }
  function envOk(e, w) {                                                  // a new round's world, from the host
    return !!e && typeof e === 'object' && strs(e, ['key', 'time', 'weather', 'sky', 'wall']) && num(e.g) && e.g > 0 && e.g <= 10 &&
      (e.cs === null || (nums(e.cs, 4096) && e.cs.length === w)) && (e.cb === null || (nums(e.cb, 4096) && e.cb.length === w)) &&
      (e.fl === null || (Array.isArray(e.fl) && e.fl.length === 3 && e.fl.every(function (c) { return typeof c === 'string' && /^#[0-9a-f]{3,8}$/i.test(c); })));
  }
  function onField(x, y) { return num(x) && num(y) && x >= -100 && x <= W + 100 && y >= -2000 && y <= H; }
  function evOk(d) {                                                      // the host's weather between shots (envIn, 10-weather.js)
    const opt = function (v) { return v === undefined || num(v); };
    return d.e === 'bolt' ? onField(d.x, 0) && Number.isInteger(d.r) && opt(d.wxT) : d.e === 'met' ? nums(d.m, 4) && d.m.length === 4 && onField(d.m[0], d.m[1]) && num(d.id) && opt(d.metT) && opt(d.wxT) :
      d.e === 'mhit' ? onField(d.x, d.y) && num(d.id) && Number.isInteger(d.r) : d.e === 'rain' ? nums(d.xs, 4096) : d.e === 'mine' ? onField(d.x, d.y) && Number.isInteger(d.r) : false;
  }
  function lookOk(d) {                                                    // looks only, from the host (envLook, 10-weather.js)
    return d.e === 'ufo' ? num(d.dir) && num(d.sp) && num(d.a) && num(d.yf) : d.e === 'weeds' ? Array.isArray(d.d) && d.d.length <= 16 && d.d.every(function (a) { return nums(a, 7) && a.length === 7; }) : true;
  }
  function volOk(v) {                                                     // a volley's planning, from the host (volStart)
    const ids = function (a) { return Array.isArray(a) && a.length <= 8 && a.every(function (x) { return Number.isInteger(x); }); };
    return !!v && typeof v === 'object' && Number.isInteger(v.n) && (v.side === null || Number.isInteger(v.side)) && ids(v.grp) && ids(v.off) && (v.rdy === undefined || ids(v.rdy)) && num(v.clk);
  }
  function applyEnv(e) {
    const b = BIOMES[e.key] || BIOMES.grass; if (e.fl) { b.dirt = e.fl[0]; b.top = e.fl[1]; b.mud = e.fl[2]; }
    ENV = { key: e.key, b: b, time: e.time, weather: e.weather, sky: e.sky, g: e.g }; WALL = e.wall; GRAV = 120 * e.g; SOFT = b.soft || 0; FIRM = !!b.firm; JELLO = !!b.jello;
    buildPal(b); inBg(buildBackdrop); wxT = +e.wxT || 6; bolts = []; meteors = []; skyFlash = 0; ufos = []; ufoT = Infinity; metT = +e.metT || 10;   // the host's weather clocks; saucers are the host's to send
    cityStreet = e.cs ? Int16Array.from(e.cs) : null; cityBld = e.cb ? Int16Array.from(e.cb) : null; shocks = []; cityOut = 0;   // the host's street plan, so towers stand and fall the same here
  }
  function b64(u8) { let o = ''; for (let i = 0; i < u8.length; i += 0x8000) o += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000)); return btoa(o); }
  function unb64(str) { const b = atob(str), u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return u; }
  function bytesHash(u8) { let h = 0x811c9dc5 | 0; for (let i = 0, n = u8.length; i < n; i++) h = Math.imul(h ^ u8[i], 16777619); return h >>> 0; }
  // the terrain travels as what changed since the last time everyone agreed: mostly long runs of nothing. Only the authority of the
  // moment sends one, numbered, with a hash of the terrain it was made against; a device that sees a gap or a different base asks
  // for a whole one (k 'need') and leaves its terrain alone until then. rle: a XOR b (b null: nothing) as runs of one value.
  function rle(a, b) {
    const n = a.length, out = []; let i = 0;
    while (i < n) { const v = b ? a[i] ^ b[i] : a[i]; let j = i + 1; while (j < n && (b ? a[j] ^ b[j] : a[j]) === v) j++; let run = j - i; out.push(v); while (run > 127) { out.push((run & 127) | 128); run >>>= 7; } out.push(run); i = j; }
    return Uint8Array.from(out);
  }
  function rleLen(d) {                                                    // how many cells the runs cover (-1: not runs at all)
    let k = 0, n = 0;
    while (k < d.length) { k++; let run = 0, sh = 0, b = 128; while (b & 128) { if (k >= d.length || sh > 21) return -1; b = d[k++]; run += (b & 127) << sh; sh += 7; } n += run; }
    return n;
  }
  function unrle(d, into) {                                               // into ^= the runs (checked already: rleLen)
    const n = into.length; let i = 0, k = 0;
    while (k < d.length && i < n) { const v = d[k++]; let run = 0, sh = 0, b; do { b = d[k++]; run |= (b & 127) << sh; sh += 7; } while (b & 128); const e = Math.min(n, i + run); if (v) for (; i < e; i++) into[i] ^= v; else i = e; }
  }
  function packG(full) {
    if (full || !NET.base || NET.base.length !== G.length) NET.base = new Uint8Array(G.length);
    const out = rle(G, NET.base); NET.base.set(G); NET.bh = bytesHash(NET.base); return b64(out);
  }
  function unpackG(d) { unrle(d, NET.base); G.set(NET.base); NET.bh = bytesHash(NET.base); }
  // A device whose terrain is known wrong (NET.bad: it has sent 'need') may be the next to fire, and its start snapshot would then
  // give everyone its wrong terrain. So the host answers a 'need' at once with the terrain everyone last agreed on (its base, as of
  // NET.seq, once it has had the snapshot the device could not take) and its own as it is now against that; the device takes it if
  // it still stands where the host did, between shots. (Otherwise the next snapshot, made whole for it, puts it right as before.)
  function netTerr(to) {
    if (NET.bad || !NET.base || NET.base.length !== G.length || state === 'menu') return;
    netSend({ k: 'terr', W: W, seq: NET.seq, bh: NET.bh, b: b64(rle(NET.base, null)), g: b64(rle(G, NET.base)) }, to);
  }
  function terrIn(d) {
    if (!NET.bad || NET.inShot || d.seq !== NET.seq || d.W !== W || typeof d.b !== 'string' || typeof d.g !== 'string') return;
    let b, g; try { b = unb64(d.b); g = unb64(d.g); } catch (e) { return; }
    const n = W * H; if (rleLen(b) !== n || rleLen(g) !== n) return;
    const base = new Uint8Array(n); unrle(b, base); if (bytesHash(base) !== d.bh) return;
    NET.base = base; G.set(base); unrle(g, G); NET.bh = d.bh; NET.bad = false; netLog('terrain put right at ' + d.seq);
  }
  // a snapshot's numbers that must arrive exactly (positions, speeds, timers) go as one Float64Array in base64: JSON would lose -0,
  // Infinity and NaN (left out: NaN). Integers and names go as JSON.
  function fPack(a) { return b64(new Uint8Array(Float64Array.from(a).buffer)); }
  // start: a shot's start snapshot, which also carries what is in the air and the clocks (see snapLoad)
  function snapMake(full, start) {
    full = !!full || NET.full || NET.bad; NET.full = false;
    const F = [], f = function (v) { F.push(v === undefined || v === null ? NaN : +v); };
    const sn = { full: full, nf: !!NET.fresh, W: W, seq: ++NET.seq, bc: full ? 0 : NET.bh };
    sn.g = packG(full); if (full) NET.bad = false;
    f(wind); sn.cur = cur; sn.round = round;                              // (wind among the exact numbers: it can be -0)
    const hold = vol && vol.ph === 'plan' ? vol.hold : null;              // a volley being planned: every barrel as it stood when the planning began (08b-volley.js)
    sn.tanks = tanks.map(function (t) {
      const H = hold && hold[t.id];
      f(t.x); f(t.y); f(H ? H.a : t.a); f(H ? H.p : t.p); f(t.hp); f(t.burn); f(t.vy); f(t.fy); f(t.fall); f(t.soft); f(t.mvT); f(t.threat); f(t.hitN);
      f(t.sh ? t.sh.hp : NaN); f(t.sh ? t.sh.max : NaN); f(t.pd ? t.pd.left : NaN); f(t.pd ? t.pd.cd : NaN); f(t.pd ? t.pd.a : NaN); f(t.emp || 0);
      return { id: t.id, w: H ? H.w : t.w, alive: t.alive, cpu: t.cpu, ai: t.ai, chute: !!t.chute, dying: !!t.dying, sh: t.sh ? { kind: t.sh.kind, col: t.sh.col } : null, pp: !!(t.pd && t.pd.pre), beacon: t.beacon ? { x: t.beacon.x, y: t.beacon.y, spent: !!t.beacon.spent } : null, lh: t.lastHit ? t.lastHit.id : -1 };
    });
    sn.players = players.map(function (p) { return { id: p.id, name: p.name || null, money: p.money, earned: p.earned, got: p.got, kills: p.kills, wins: p.wins, fuel: p.fuel, items: Object.assign({}, p.items), cpu: p.cpu, mode: p.mode, ammo: p.ammo.map(function (a) { return a === Infinity ? -1 : a; }) }; });
    sn.mines = mines.map(function (m) { f(m.x); f(m.y); f(m.t); f(m.fuse); return m.own ? m.own.id : -1; });
    sn.screens = scrSnap();                                               // smoke screens (12d-smoke.js): looks and the computer's aim only
    if (start) {
      f(time); f(wxT); f(metT); f(outBack === null ? NaN : outBack - time);
      grains.forEach(function (g) { f(g.x); f(g.y); f(g.vx); f(g.vy); f(g.c); f(g.sz || 0); });
      meteors.forEach(function (m) { f(m.x); f(m.y); f(m.vx); f(m.vy); f(m.t); f(m.id || 0); f(m.hold ? 1 : 0); f(m.wet ? 1 : 0); });
      shocks.forEach(function (s) { f(s.x); f(s.r0); f(s.t); f(s.dur); f(s.last); });
      fires.forEach(function (o) { f(o.x); f(o.y); });
      sn.st = { r: rngS, tickN: tickN, co: cityOut, mi: NET.metId, ng: grains.length, nm: meteors.length, nk: shocks.length, fo: fires.map(function (o) { return o.own ? o.own.id : -1; }) };
    }
    sn.f = fPack(F);
    return sn;
  }
  // Everything a snapshot from a peer says is checked before anything is changed by it: a malformed one is refused whole (and
  // logged), never half taken. Returns what it decodes ({ F: the exact numbers, g: the terrain's runs }), or null.
  // needCur: the snapshot hands a turn to tanks[cur] (beginTurn), so that tank must be there.
  function snapCheck(sn, own, needCur) {
    try {
      if (!sn || typeof sn !== 'object' || typeof sn.f !== 'string' || !Array.isArray(sn.tanks) || !Array.isArray(sn.players) || !Array.isArray(sn.mines)) return null;
      if (sn.tanks.length > 8 || sn.players.length > 8 || sn.mines.length > 400 || (sn.screens != null && (!Array.isArray(sn.screens) || sn.screens.length > SCR_MAX))) return null;
      const fresh = !!sn.full && !!sn.nf && !own, id = function (v) { return Number.isInteger(v) && v >= -1 && v < 8; }, flag = function (v) { return v === undefined || typeof v === 'boolean'; };
      if (!Number.isInteger(sn.round) || sn.round < 0 || sn.round > 999) return null;
      const nT = fresh ? sn.tanks.length : tanks.length;
      if (!Number.isInteger(sn.cur) || sn.cur < -1 || sn.cur >= nT || (needCur && sn.cur < 0)) return null;
      if (!sn.tanks.every(function (d) { return d && id(d.id) && d.id >= 0 && WEAPONS[d.w] && (d.ai === undefined || d.ai === null || typeof d.ai === 'string') && flag(d.alive) && flag(d.cpu) && flag(d.chute) && flag(d.dying) && flag(d.pp) && id(d.lh) &&
        (d.sh === null || (d.sh && typeof d.sh.kind === 'string' && typeof d.sh.col === 'string')) && (d.beacon === null || (d.beacon && num(d.beacon.x) && num(d.beacon.y))) && (!fresh || byId(players, d.id)); })) return null;
      if (!sn.players.every(function (d) { return d && id(d.id) && (d.name === undefined || d.name === null || typeof d.name === 'string') && ['money', 'earned', 'got', 'kills', 'wins', 'fuel'].every(function (k) { return num(d[k]); }) &&
        plainCounts(d.items) && flag(d.cpu) && typeof d.mode === 'string' && Array.isArray(d.ammo) && d.ammo.length === WEAPONS.length && d.ammo.every(num); })) return null;
      if (!sn.mines.every(id)) return null;
      if (sn.screens && !sn.screens.every(function (c) { return c && num(c.x) && num(c.y) && num(c.t) && id(c.own) && nums(c.b, 200) && c.b.length > 0; })) return null;
      const st = sn.st, cnt = function (v, max) { return Number.isInteger(v) && v >= 0 && v <= max; };
      if (st !== undefined && !(st && Number.isInteger(st.r) && Number.isInteger(st.tickN) && num(st.co) && Number.isInteger(st.mi) && cnt(st.ng, 20000) && cnt(st.nm, 2000) && cnt(st.nk, 2000) && Array.isArray(st.fo) && st.fo.length <= 4000 && st.fo.every(id))) return null;
      const u = unb64(sn.f), want = 1 + 19 * sn.tanks.length + 4 * sn.mines.length + (st ? 4 + 6 * st.ng + 8 * st.nm + 5 * st.nk + 2 * st.fo.length : 0);
      if (u.length !== want * 8) return null;
      let g = null;
      if (!own) {
        if (!Number.isInteger(sn.W) || sn.W < 560 || sn.W > 1260 || !Number.isInteger(sn.seq) || sn.seq < 0 || !num(sn.bc) || typeof sn.g !== 'string') return null;
        g = unb64(sn.g); if ((sn.full || sn.W === W) && rleLen(g) !== sn.W * H) return null;
      }
      return { F: new Float64Array(u.buffer, 0, want), g: g };
    } catch (e) { return null; }                                          // (not base64)
  }
  // own: the authority loading the snapshot it has just made (its terrain is already the one sent). False: not taken (a malformed
  // one, or a delta for a field this device does not have). V: snapCheck's, if it has been checked already.
  function snapLoad(sn, own, V) {
    V = V || snapCheck(sn, own, false);
    if (!V) { if (sn) { NET.drop++; netLog('dropped a malformed snapshot'); console.warn('FFE: a malformed snapshot was not taken'); } return false; }
    if (!own) {
      if (sn.full) {
        if (sn.nf || sn.W !== W || !G || G.length !== sn.W * H) { W = sn.W; G = new Uint8Array(W * H); }   // a new field (a new round)
        NET.base = new Uint8Array(W * H); unpackG(V.g); NET.bad = false; NET.full = false;
      } else if (NET.bad || !NET.base || NET.base.length !== G.length || sn.W !== W || sn.seq !== NET.seq + 1 || sn.bc !== NET.bh) {   // a gap, or a base that is not ours: leave the terrain, ask for all of it
        if (!NET.bad) { NET.bad = true; NET.gaps++; netLog('terrain gap at ' + sn.seq + ' (had ' + NET.seq + ')'); console.warn('FFE: terrain delta ' + sn.seq + ' does not fit; asking for a whole one'); netSend({ k: 'need', seq: sn.seq }); }
        if (sn.W !== W) { NET.seq = sn.seq; return false; }               // another field altogether: nothing in it fits this one
      } else unpackG(V.g);
      NET.seq = sn.seq;
    }
    const F = V.F; let k = 0; const g = function () { return F[k++]; };
    if (vol && vol.ph === 'plan' && !(NET.keep && NET.keep.n === vol.n)) {   // a volley being planned (weather got someone): this device's own aims, put back when the planning goes on (volKeep)
      NET.keep = { n: vol.n, t: {} }; tanks.forEach(function (t) { if (t.alive && vol.grp.indexOf(t) >= 0 && ownSide(t)) NET.keep.t[t.id] = { a: t.a, p: t.p, w: t.w }; });
    }
    wind = g(); round = sn.round;
    sn.players.forEach(function (d) { const p = byId(players, d.id); if (!p) return; if (d.name !== undefined) p.name = cleanName(d.name) || null; p.money = d.money; p.earned = d.earned; p.got = d.got; p.kills = d.kills; p.wins = d.wins; p.fuel = d.fuel; p.items = Object.assign({}, d.items); p.cpu = d.cpu; p.mode = d.mode; p.ammo = d.ammo.map(function (a) { return a < 0 ? Infinity : a; }); });
    if (sn.full && sn.nf && !own) {
      tanks = sn.tanks.map(function (d) { const pl = byId(players, d.id); return { id: d.id, pl: pl, kind: pl.kind, team: pl.col, side: pl.side, cpu: d.cpu, ai: d.ai, sh: null, chute: false, threat: 0, lastHit: null, x: 0, y: 0, a: 0, p: 0, hp: 100, alive: d.alive, w: d.w, vy: 0, fall: 0, burn: 0, trace: null, beacon: null, ammo: pl.ammo }; });
      says = []; pot = null; grains = []; sparks = []; booms = []; floats = []; smokes = []; lights = []; beams = []; cones = []; paused = false; buildTankHud();
    }
    sn.tanks.forEach(function (d) {
      const t = byId(tanks, d.id), v = []; for (let q = 0; q < 19; q++) v.push(g()); if (!t) return;
      if (t.alive && !d.alive) { booms.push({ x: t.x, y: t.y - 6, r: 18, t: 0, kind: 'fire' }); snd('death', 13); say(t, pick(SAY_DIE), 'die'); }
      t.x = v[0]; t.y = v[1]; t.a = v[2]; t.p = v[3]; t.hp = v[4]; t.burn = v[5]; t.vy = v[6]; t.fy = v[7]; t.fall = v[8]; t.soft = v[9] !== v[9] ? undefined : v[9]; t.mvT = v[10] !== v[10] ? undefined : v[10]; t.threat = v[11]; t.hitN = v[12] !== v[12] ? undefined : v[12];
      if (d.sh) { if (!t.sh || t.sh.kind !== d.sh.kind) t.sh = { kind: d.sh.kind, col: d.sh.col, flash: 0 }; t.sh.hp = v[13]; t.sh.max = v[14]; } else t.sh = null;
      if (v[15] === v[15]) { if (!t.pd) t.pd = {}; t.pd.left = v[15]; t.pd.cd = v[16] !== v[16] ? undefined : v[16]; t.pd.a = v[17] !== v[17] ? undefined : v[17]; t.pd.pre = !!d.pp; } else t.pd = null;
      t.emp = v[18]; t.w = d.w; t.alive = d.alive; t.cpu = d.cpu; t.ai = d.ai; t.chute = d.chute; t.dying = d.dying; t.beacon = d.beacon; t.lastHit = byId(tanks, d.lh); t.ammo = t.pl.ammo; t.vpot = null;
    });
    mines = sn.mines.map(function (o) { return { x: g(), y: g(), t: g(), fuse: g(), own: byId(tanks, o) }; });
    if (!own) scrLoad(sn.screens);                                        // smoke screens (12d-smoke.js)
    if (sn.st) {                                                          // a shot's start: what is in the air, the clocks, the dice
      const st = sn.st; tickN = st.tickN; NET.metId = st.mi | 0; if (!vol) cur = sn.cur; cityOut = st.co; time = g(); wxT = g(); metT = g(); { const ob = g(); outBack = ob !== ob ? null : time + ob; }
      grains = []; for (let i = 0; i < st.ng; i++) grains.push({ x: g(), y: g(), vx: g(), vy: g(), c: g(), sz: g() });
      meteors = []; for (let i = 0; i < st.nm; i++) { const m = { x: g(), y: g(), vx: g(), vy: g(), t: g(), id: g(), hold: g() ? 1 : 0, wet: !!g(), w: METEOR, own: null, kid: true, calm: true, jet: true }; meteors.push(m); }
      shocks = []; for (let i = 0; i < st.nk; i++) shocks.push({ x: g(), r0: g(), t: g(), dur: g(), last: g() });
      fires = st.fo.map(function (o) { return { x: g(), y: g(), own: byId(tanks, o) }; });
      // nothing else outlives a shot's start: these are the same nothing on every device
      cooks = []; shots = []; bullets = []; strikes = []; planes = []; balls = []; salvos = []; sfw.length = 0; dfRays.length = 0; digs.length = 0; portals.length = 0; fws.length = 0;
      geysers = []; drops = []; storms = storms.filter(function (s) { return s.t >= STORM_T; }); eRods = []; eNets = eNets.filter(function (N) { return N.done; });
      SHC.k = -1; meltDone = false; again = false; blame = null; pot = null; stT = 0; quiet = 0; NET.ghost = false;
      if (!own) rngS = st.r;
    }
    hudDirty = true; if (sn.full && sn.nf && !own) snapCam();
    return true;
  }
  function netKitDone() {
    const p = players.filter(function (q) { return q.seat === NET.me && !q.cpu; })[0];
    el('wait-text').textContent = 'Waiting for the other players to finish in the shop\u2026'; phaseShow('wait'); netWaitDraw();
    if (NET.host) { if (p) NET.kits[p.id] = true; netCheckKits(); }
    else if (p) netSend({ k: 'kit', id: p.id, money: p.money, fuel: p.fuel, items: p.items, ammo: p.ammo.map(function (a) { return a === Infinity ? -1 : a; }) }, 1);
  }
  function netCheckKits() {
    if (NET.host) { NET.kitsDone = Object.keys(NET.kits).map(Number).sort(function (a, b) { return a - b; }); netSend({ k: 'kits', done: NET.kitsDone }); netWaitDraw(); }   // everyone hears who is done, every time it changes
    if (!NET.host || state !== 'shop' || shopPl) return;
    if (!players.every(function (p) { return p.cpu || NET.kits[p.id]; })) return;
    NET.kits = {}; utilBegin();                                           // every kit is in: the utility phase (or, if nobody has any, the round)
  }
  // ---- the utility phase online ----
  // The host is the one who knows (it has every kit): it says who has something to deploy (utilNeed) and, as each is done, who is
  // done and everything that has gone up so far in its order (deps), to everyone, every time it changes (k 'utils'). A player with
  // nothing counts as ready at once; the computer deploys at once; one who leaves is done (netUtilLeft). A player sends their choice
  // to the host (k 'dep'), which checks it, puts it up, and passes it on. Every device shows what has gone up as it hears of it, and
  // the host's first sync, when everyone is done, says exactly what every tank has (snapshot), so all start the round the same.
  function netUtils() { netSend({ k: 'utils', need: NET.utilNeed, done: NET.utilDone, dep: NET.deps }); }
  function idList(a) { return Array.isArray(a) && a.length <= 8 && a.every(function (v) { return Number.isInteger(v) && v >= 0 && v < 8; }); }
  function netUtilIn(from, d) {
    if (from !== 1 || NET.host || (state !== 'shop' && state !== 'util')) return;
    if (!idList(d.need) || !idList(d.done) || !Array.isArray(d.dep) || d.dep.length > 32 || !d.dep.every(function (x) { return Array.isArray(x) && x.length === 2 && Number.isInteger(x[0]) && typeof x[1] === 'string' && utilItem(item(x[1])); })) { NET.drop++; netLog('dropped malformed utils from ' + from); return; }
    const begin = state === 'shop'; NET.utilNeed = d.need; NET.utilDone = d.done;
    if (begin) { state = 'util'; shopPl = null; shopQ = []; }            // (anyone still in the shop is past it: the host has every kit)
    depIn(d.dep);
    if (begin) { utilQ = players.filter(function (p) { return !p.cpu && p.seat === NET.me && d.need.indexOf(p.id) >= 0 && d.done.indexOf(p.id) < 0; }); utilPl = null; utilNext(); }
    else netWaitDraw();
  }
  function depIn(list) {                                                  // what has gone up since this device last heard, shown here as the host did it
    for (let i = NET.depN; i < list.length; i++) {
      const t = byId(tanks, list[i][0]), it = item(list[i][1]); if (!t) continue;
      t.pl.items[it.id] = Math.max(1, t.pl.items[it.id] || 0); if (it.shield) t.sh = null;
      NET.ghost = true; useItem(t, it); NET.ghost = false;
    }
    NET.depN = Math.max(NET.depN, list.length);
  }
  function netDepIn(from, d) {                                            // the host: a player's choice
    if (!NET.host || state !== 'util') return;
    const p = players.filter(function (q) { return q.id === d.id && q.seat === from && !q.cpu; })[0], t = p ? byId(tanks, p.id) : null;
    if (!p || !t || NET.utilNeed.indexOf(p.id) < 0 || NET.utilDone.indexOf(p.id) >= 0 || !Array.isArray(d.use) || d.use.length > 4 || !d.use.every(function (id) { return typeof id === 'string' && utilItem(item(id)); })) { NET.drop++; netLog('dropped a bad dep from ' + from); return; }
    d.use.forEach(function (id) { deploy(t, item(id)); });               // each is checked again as it goes up (useItem: owned, one shield)
    NET.utilDone.push(p.id); netCheckUtil();
  }
  function netUtilDone() {                                                // this device's cards are all done
    el('wait-text').textContent = 'Waiting for the other players to ready their shields and kit\u2026'; phaseShow('wait'); netWaitDraw();
    if (!NET.host) return;
    players.forEach(function (p) { if (!p.cpu && p.seat === NET.me && NET.utilNeed.indexOf(p.id) >= 0 && NET.utilDone.indexOf(p.id) < 0) NET.utilDone.push(p.id); });
    netCheckUtil();
  }
  function netUtilLeft(p) {                                               // the host: a player left in the utility phase; the computer has their tank now
    if (NET.utilNeed.indexOf(p.id) < 0 || NET.utilDone.indexOf(p.id) >= 0) return;
    const t = byId(tanks, p.id); if (t) aiDeploy(t, deploy); NET.utilDone.push(p.id); netCheckUtil();
  }
  function netCheckUtil() {                                               // the host: everyone hears it, and once all are done the round starts
    if (!NET.host || state !== 'util') return;
    netUtils(); netWaitDraw();
    if (utilPl || !NET.utilNeed.every(function (id) { return NET.utilDone.indexOf(id) >= 0; })) return;
    roundGo();
  }
  // The waiting list (STAND BY card), in the shop and in the utility phase: every human player with their colour, READY or SHOPPING
  // (CHOOSING). The host is the one who knows (its NET.kits starts the utility phase, its utilDone the round), so it sends the whole
  // list to everyone whenever it changes, and each device draws the last one it heard, so a device that reaches this card late still
  // shows it right. This device's own player is READY as soon as it is done; one with nothing to deploy is READY from the start.
  function netWaitDraw() {
    let box = el('wait-list'); if (!box) { box = document.createElement('div'); box.id = 'wait-list'; el('wait-text').after(box); }
    if (!NET.on || fieldWait || el('card-wait').hidden) { box.innerHTML = ''; return; }
    const util = state === 'util', done = util ? NET.utilDone : NET.kitsDone, rows = players.filter(function (p) { return !p.cpu; }).map(function (p) {
      const me = p.seat === NET.me, ok = done.indexOf(p.id) >= 0 || (util ? NET.utilNeed.indexOf(p.id) < 0 || (me && !utilPl) : me && state === 'shop' && !shopPl);
      return '<tr><td><i style="background:' + p.col.main + '"></i>' + esc(pName(p)) + (me ? ' <em>YOU</em>' : '') + '</td><td' + (ok ? ' style="color:var(--gold)"' : '') + '>' + (ok ? 'READY' : '<em>' + (util ? 'CHOOSING' : 'SHOPPING') + '\u2026</em>') + '</td></tr>'; });
    box.innerHTML = rows.length ? '<table class="tbl" style="font-size:9px">' + rows.join('') + '</table>' : '';
  }
  function netLink() { return location.origin + location.pathname + '?join=' + NET.code; }
  function quitMatch() { if (NET.on) { if (NET.host) { netSend({ k: 'lobby0' }); netRaw({ t: 'lock', on: false }); } else netClose(); } toMenu(); }
