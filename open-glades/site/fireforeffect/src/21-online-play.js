  // ---------- online play ----------
  // A relay passes messages between the people in a room; it knows nothing about the game. Whoever controls
  // the tank whose turn it is (the host, for computer tanks) decides how that turn comes out and sends everyone
  // the result: terrain changes, tanks, money. The others play the shot back themselves for the show and are
  // then corrected. Shops run on each player's own device.
  const NET = { on: false, ws: null, me: 0, host: false, code: '', peers: [], kits: {}, queue: [], ready: false, ghost: false, fresh: false, base: null, lastPay: null, lastAim: '', note: '', ping: 0, http: false };
  let seats = [null, null, null, null, null, null, null, null];           // per colour: the peer who drives it
  function locked(t) { return t.cpu || (NET.on && t.pl.seat !== NET.me) || (vol !== null && volLocked(t)); }   // a volley: only whoever is setting a shot here (08b-volley.js)
  function netAuth(i) { const t = tanks[i]; if (!t) return NET.host; return t.cpu ? NET.host : t.pl.seat === NET.me; }
  function netSend(d, to) { if (NET.ws && NET.ws.readyState === 1) NET.ws.send(JSON.stringify(to ? { t: 'msg', d: d, to: to } : { t: 'msg', d: d })); }
  function netRaw(o) { if (NET.ws && NET.ws.readyState === 1) NET.ws.send(JSON.stringify(o)); }
  // The same messages over plain HTTP, for gateways that will not pass a WebSocket: one request held open
  // for whatever arrives, and what we have to say posted in order a few times a second.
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
      if (busy || !out.length || me.readyState !== 1) return; busy = true; const batch = out; out = [];
      fetch(base + 'send?sid=' + sid, { method: 'POST', body: '[' + batch.join(',') + ']' }).then(function (r) { busy = false; if (!r.ok) fail(); }).catch(function () { busy = false; out = batch.concat(out); if (++fails > 3) fail(); });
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
  function netReset() { names = [null, null, null, null, null, null, null, null]; clearInterval(NET.ping); NET.on = false; NET.ws = null; NET.me = 0; NET.host = false; NET.code = ''; NET.peers = []; NET.kits = {}; NET.queue = []; NET.base = null; seats = [null, null, null, null, null, null, null, null]; }
  function netClose() { const ws = NET.ws; netReset(); if (ws) try { ws.close(); } catch (e) { /* already gone */ } }
  function netLobby(to) { if (NET.on && NET.host) netSend({ k: 'lobby', ed: EDITION, kinds: kinds, setup: setup, sides: sides, opts: opts, seats: seats, names: names }, to); }
  function netIn(m) {
    if (m.t === 'room') {
      NET.on = true; NET.me = m.you; NET.host = !!m.host; NET.code = m.code; NET.peers = m.peers || []; NET.note = '';
      names = [null, null, null, null, null, null, null, null];
      if (NET.host) { let mine = setup.indexOf(1); if (mine < 0) mine = 0; for (let i = 0; i < 8; i++) { if (setup[i] === 1) setup[i] = 0; seats[i] = null; } setup[mine] = 1; seats[mine] = NET.me; names[mine] = myName || null; }
      else if (myName) netSend({ k: 'name', name: myName }, 1);         // the host keeps everyone's name
      drawSetup(); snd('start');
    } else if (m.t === 'err') { NET.note = m.why || 'Could not join.'; const ws = NET.ws; NET.ws = null; if (ws) try { ws.close(); } catch (e) { /* gone */ } netReset(); drawSetup(); }
    else if (m.t === 'closed') { netClose(); NET.note = 'The host closed the game.'; toMenu(); }
    else if (m.t === 'peer') {
      if (m.on) { NET.peers.push(m.id); if (NET.host) { let i = setup.indexOf(0); if (i >= SLOTS) i = -1; if (i < 0) for (let k = 0; k < SLOTS; k++) if (setup[k] > 1) { i = k; break; } if (i >= 0) { setup[i] = 1; seats[i] = m.id; } netLobby(); } drawSetup(); snd('ui'); }
      else {
        NET.peers = NET.peers.filter(function (p) { return p !== m.id; });
        const i = seats.indexOf(m.id);
        if (state === 'menu') { if (NET.host && i >= 0) { setup[i] = 0; seats[i] = null; names[i] = null; netLobby(); } drawSetup(); }
        else if (i >= 0) {                                              // mid-game: the computer takes the tank over
          seats[i] = null; const p = players.filter(function (q) { return q.id === i; })[0], t = tanks.filter(function (q) { return q.id === i; })[0];
          const was = t ? tName(t) : ''; names[i] = null;
          if (p) { p.cpu = true; p.mode = 'trained'; p.seat = 0; p.name = null; }   // back to its colour's name
          if (t) { t.cpu = true; t.ai = 'trained'; buildTankHud(); if (t.alive) banner(was + ' LEFT · CPU TAKES OVER', t.team.lite); if (NET.host && tanks[cur] === t && state === 'aim' && !vol) ai = { t: 0, plan: null }; }   // in a volley the host plans for it (volStep)
          if (NET.host && state === 'shop') netCheckKits();
          hudDirty = true;
        }
      }
    } else if (m.t === 'msg' && m.d) netMsg(m.from, m.d);
  }
  function netMsg(from, d) {
    if (d.k === 'lobby' || d.k === 'start') {
      if (from !== 1 || !Array.isArray(d.setup) || !Array.isArray(d.sides) || !Array.isArray(d.seats) || !d.opts) return;
      if ((d.ed || 'full') !== EDITION) { netClose(); NET.note = 'That game is running a different edition of Fire for Effect.'; toMenu(); return; }   // the editions have different arsenals: they cannot share a battle
      setup = d.setup; sides = d.sides; seats = d.seats; names = namesIn(d.names); if (Array.isArray(d.kinds)) { if (d.k === 'start') kindsNow = d.kinds; else kinds = d.kinds; } for (const k in DEF) if (typeof d.opts[k] === 'string') opts[k] = d.opts[k];
      if (d.k === 'start') startGame(); else if (state === 'menu') drawSetup();
    } else if (d.k === 'name') { if (!NET.host) return; const i = seats.indexOf(from); if (i >= 0) { names[i] = cleanName(d.name) || null; netLobby(); drawSetup(); } }   // a player in the lobby says what to call them
    else if (d.k === 'next') { if (from === 1) nextRound(); }
    else if (d.k === 'lobby0') { if (from === 1) toMenu(); }
    else if (d.k === 'kit') {
      if (!NET.host) return; const p = players.filter(function (q) { return q.id === d.id && q.seat === from; })[0]; if (!p) return;
      p.money = +d.money || 0; p.fuel = +d.fuel || 0; p.items = d.items || {}; p.ammo = d.ammo.map(function (a) { return a < 0 ? Infinity : a; });
      NET.kits[p.id] = true; netCheckKits();
    } else if (d.k === 'sync') { d.at = Date.now(); NET.queue.push(d); netPump(false); }
    else if (d.k === 'plan') volPlanIn(from, d);                          // a player's shot in a volley being planned (08b-volley.js)
    else if (d.k === 'volley') { netPump(true); if (from !== 1 || !vol || vol.ph !== 'plan' || !Array.isArray(d.plans)) return; volFire(d.plans, true); }   // the host fires the volley: play it back
    else if (d.k === 'aim' || d.k === 'fire') {
      if (vol) return;
      if (d.k === 'fire') netPump(true);
      const t = tanks[cur]; if (!t || state !== 'aim' || netAuth(cur) || (t.cpu ? from !== 1 : t.pl.seat !== from)) return;
      t.a = d.a; t.p = d.p; t.w = d.w; t.x = d.x; t.y = d.y; hudDirty = true;
      if (d.k === 'fire') { if (!(t.ammo[t.w] > 0)) t.ammo[t.w] = 1; NET.ready = false; NET.ghost = true; fire(); NET.ghost = false; }
    } else if (d.k === 'item') {
      const t = tanks.filter(function (q) { return q.id === d.tank; })[0], it = item(d.id); if (!t || !it || (vol ? netOwn(t) : netAuth(cur))) return;
      t.pl.items[it.id] = Math.max(1, t.pl.items[it.id] || 0); if (it.shield) t.sh = null; NET.ghost = true; useItem(t, it); NET.ghost = false;
    }
  }
  function netTick() {
    netPump(false);
    if (vol) volTick();                                                   // a volley: this device's own plan goes out instead
    else if (state === 'aim' && (tickN & 7) === 0 && netAuth(cur)) { const t = tanks[cur], sig = t.a + '|' + t.p + '|' + t.w + '|' + t.x + '|' + t.y + '|' + cur; if (sig !== NET.lastAim) { NET.lastAim = sig; netSend({ k: 'aim', a: t.a, p: t.p, w: t.w, x: t.x, y: t.y }); } }
  }
  // results wait for the local replay of the shot to finish, within reason
  function netPump(force) {
    while (NET.queue.length) {
      const d = NET.queue[0], age = Date.now() - d.at;
      if (!force && (state === 'flight' ? age < 15000 : state === 'settle' ? !NET.ready && age < 6000 : false)) return;
      NET.queue.shift(); netApply(d);
    }
  }
  function netApply(d) {
    if (d.env) applyEnv(d.env);
    snapLoad(d.snap); NET.ready = false; cooks = []; shots = []; bullets = []; strikes = []; planes = []; balls = []; salvos = []; sfw.length = 0; dfRays.length = 0; digs.length = 0; portals.length = 0; if (AU) AU.whistle(null);
    (d.pays || (d.pay ? [d.pay] : [])).forEach(function (p) { const t = tanks.filter(function (q) { return q.id === p.id; })[0]; if (t) say(t, p.text, 'pay'); });   // a volley pays several
    if (d.over) { showOver(); return; }
    if (d.env) { show(null); snd('start'); amb(); el('env').textContent = envLabel(); }
    if (d.snap.vol) volStart(d.snap.vol); else { vol = null; beginTurn(d.snap.cur, true); }   // a volley's planning, or one tank's turn
  }
  function netSync(over) {
    const d = { k: 'sync', over: !!over, pay: NET.lastPay, snap: snapMake(NET.fresh) }; NET.lastPay = null;
    if (vol) { d.pays = NET.pays || []; NET.pays = []; if (!over) d.snap.vol = volSnap(); }   // a volley: everyone it paid, and the next one's planning
    if (NET.fresh) { const b = ENV.b; d.env = { key: ENV.key, time: ENV.time, weather: ENV.weather, sky: ENV.sky, g: ENV.g, wall: WALL, cs: cityStreet ? Array.from(cityStreet) : null, cb: cityBld ? Array.from(cityBld) : null, fl: b.flavors ? [b.dirt, b.top, b.mud] : null }; NET.fresh = false; }
    netSend(d);
  }
  function applyEnv(e) {
    const b = BIOMES[e.key] || BIOMES.grass; if (e.fl) { b.dirt = e.fl[0]; b.top = e.fl[1]; b.mud = e.fl[2]; }
    ENV = { key: e.key, b: b, time: e.time, weather: e.weather, sky: e.sky, g: e.g }; WALL = e.wall; GRAV = 120 * e.g; SOFT = b.soft || 0; FIRM = !!b.firm; JELLO = !!b.jello;
    buildPal(b); inBg(buildBackdrop); wxT = 4 + rnd() * 6; bolts = []; meteors = []; skyFlash = 0; ufos = []; ufoT = 20 + rnd() * 80; metT = 8 + rnd() * 12;
    cityStreet = e.cs ? Int16Array.from(e.cs) : null; cityBld = e.cb ? Int16Array.from(e.cb) : null; shocks = []; cityOut = 0;   // the host's street plan, so towers stand and fall the same here
  }
  function b64(u8) { let o = ''; for (let i = 0; i < u8.length; i += 0x8000) o += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000)); return btoa(o); }
  function unb64(str) { const b = atob(str), u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return u; }
  // the terrain travels as what changed since the last time everyone agreed: mostly long runs of nothing
  function packG(full) {
    if (full || !NET.base || NET.base.length !== G.length) NET.base = new Uint8Array(G.length);
    const base = NET.base, n = G.length, out = []; let i = 0;
    while (i < n) { const v = G[i] ^ base[i]; let j = i + 1; while (j < n && (G[j] ^ base[j]) === v) j++; let run = j - i; out.push(v); while (run > 127) { out.push((run & 127) | 128); run >>>= 7; } out.push(run); i = j; }
    base.set(G); return b64(Uint8Array.from(out));
  }
  function unpackG(str) {
    const d = unb64(str), base = NET.base, n = base.length; let i = 0, k = 0;
    while (k < d.length && i < n) { const v = d[k++]; let run = 0, sh = 0, b; do { b = d[k++]; run |= (b & 127) << sh; sh += 7; } while (b & 128); const e = Math.min(n, i + run); if (v) for (; i < e; i++) base[i] ^= v; else i = e; }
    G.set(base);
  }
  function snapMake(full) {
    return { full: !!full, W: W, g: packG(full), wind: wind, cur: cur, round: round,
      tanks: tanks.map(function (t) { return { id: t.id, x: t.x, y: t.y, a: t.a, p: t.p, w: t.w, hp: t.hp, alive: t.alive, cpu: t.cpu, ai: t.ai, sh: t.sh ? { kind: t.sh.kind, hp: t.sh.hp, max: t.sh.max, col: t.sh.col, flash: 0 } : null, pd: t.pd ? { left: t.pd.left } : null, beacon: t.beacon, emp: t.emp || 0 }; }),
      players: players.map(function (p) { return { id: p.id, name: p.name || null, money: p.money, earned: p.earned, got: p.got, kills: p.kills, wins: p.wins, fuel: p.fuel, items: p.items, cpu: p.cpu, mode: p.mode, ammo: p.ammo.map(function (a) { return a === Infinity ? -1 : a; }) }; }),
      mines: mines.map(function (m) { return { x: m.x, y: m.y, t: m.t, fuse: m.fuse, own: m.own ? m.own.id : -1 }; }), screens: scrSnap() };   // screens: smoke screens (12d-smoke.js)
  }
  function snapLoad(sn) {
    const byId = function (list, id) { for (let i = 0; i < list.length; i++) if (list[i].id === id) return list[i]; return null; };
    if (sn.full) { W = sn.W; G = new Uint8Array(W * H); NET.base = new Uint8Array(W * H); }
    if (!NET.base || NET.base.length !== G.length) return;               // never saw this round begin
    unpackG(sn.g); wind = sn.wind; round = sn.round;
    sn.players.forEach(function (d) { const p = byId(players, d.id); if (!p) return; if ('name' in d) p.name = cleanName(d.name) || null; p.money = d.money; p.earned = d.earned; p.got = d.got; p.kills = d.kills; p.wins = d.wins; p.fuel = d.fuel; p.items = d.items || {}; p.cpu = d.cpu; p.mode = d.mode; p.ammo = d.ammo.map(function (a) { return a < 0 ? Infinity : a; }); });
    if (sn.full) {
      tanks = sn.tanks.map(function (d) { const pl = byId(players, d.id); return { id: d.id, pl: pl, kind: pl.kind, team: pl.col, side: pl.side, cpu: d.cpu, ai: d.ai, sh: null, chute: false, threat: 0, lastHit: null, x: d.x, y: d.y, a: d.a, p: d.p, hp: d.hp, alive: d.alive, w: d.w, vy: 0, fall: 0, burn: 0, trace: null, beacon: null, ammo: pl.ammo }; });
      says = []; pot = null; grains = []; sparks = []; booms = []; floats = []; smokes = []; lights = []; beams = []; cones = []; paused = false; buildTankHud();
    }
    sn.tanks.forEach(function (d) {
      const t = byId(tanks, d.id); if (!t) return;
      if (t.alive && !d.alive) { booms.push({ x: t.x, y: t.y - 6, r: 18, t: 0, kind: 'fire' }); snd('death', 13); say(t, pick(SAY_DIE), 'die'); }
      t.x = d.x; t.y = d.y; t.a = d.a; t.p = d.p; t.w = d.w; t.hp = d.hp; t.alive = d.alive; t.cpu = d.cpu; t.ai = d.ai; t.sh = d.sh; t.pd = d.pd || null; t.beacon = d.beacon; t.emp = d.emp || 0; t.ammo = t.pl.ammo; t.vy = 0; t.fy = 0; t.fall = 0; t.chute = false;
    });
    mines = sn.mines.map(function (m) { return { x: m.x, y: m.y, t: m.t, fuse: m.fuse, own: byId(tanks, m.own) }; }); scrLoad(sn.screens);   // smoke screens (12d-smoke.js)
    hudDirty = true; if (sn.full) snapCam();
  }
  function netKitDone() {
    const p = players.filter(function (q) { return q.seat === NET.me && !q.cpu; })[0];
    el('wait-text').textContent = 'Waiting for the other players to finish in the shop…'; show('wait');
    if (NET.host) { if (p) NET.kits[p.id] = true; netCheckKits(); }
    else if (p) netSend({ k: 'kit', id: p.id, money: p.money, fuel: p.fuel, items: p.items, ammo: p.ammo.map(function (a) { return a === Infinity ? -1 : a; }) }, 1);
  }
  function netCheckKits() {
    if (!NET.host || state !== 'shop' || shopPl) return;
    if (!players.every(function (p) { return p.cpu || NET.kits[p.id]; })) return;
    NET.kits = {}; NET.fresh = true; show(null); newMatch();
  }
  function netLink() { return location.origin + location.pathname + '?join=' + NET.code; }
  function quitMatch() { if (NET.on) { if (NET.host) { netSend({ k: 'lobby0' }); netRaw({ t: 'lock', on: false }); } else netClose(); } toMenu(); }

