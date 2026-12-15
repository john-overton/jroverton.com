  // ---------- the game: players, rounds, the shop, the scoreboard ----------
  function startGame() {
    store(KEY_SETUP, JSON.stringify({ m: setup, s: sides, k: kinds })); RATE = +opts.bounty; players = [];
    for (let i = 0; i < 8; i++) if (setup[i]) players.push({ id: i, col: TEAMS[i], mode: MODES[setup[i]], cpu: setup[i] > 1, side: opts.teams === 'on' ? 10 + sides[i] : i, kind: kindsNow[i] > 0 && kindsNow[i] <= KINDS.length ? kindsNow[i] - 1 : 0, seat: NET.on ? seats[i] : 0, name: NET.on ? names[i] || null : setup[i] === 1 && soloHuman() ? myName || null : null, money: +opts.cash, earned: 0, got: 0, kills: 0, wins: 0, ammo: WEAPONS.map(function (w) { return w.id === 'shell' ? Infinity : 0; }), items: {}, fuel: 0 });
    round = 0;
    if (NET.on && !NET.host) { state = 'shop'; shopPl = null; shopQ = []; fieldWait = true; el('wait-text').textContent = 'The host is setting out the field\u2026'; phaseShow('wait'); netWaitDraw(); hudDirty = true; return; }   // a client: the host's field comes next (nextRound, from its queue)
    nextRound();
  }
  // A round: its field is rolled and shown first (newField), the shop opens over it, then the utility phase (shields up, point
  // defence armed, smoke popped) for whoever has any, then the first turn (roundGo). Online the host rolls the field and sends it
  // with the round (k 'next', behind the sync that ended the last one), so every device shops over the same field; the host starts
  // the utility phase once every kit is in (netCheckKits) and the round once every deployment is (netCheckUtil).
  // f: the host's new field (a client, from its queue: netInbox)
  function nextRound(f) {
    NET.kits = {}; NET.kitsDone = []; netUtilReset(); netCalm(); utilPl = null; utilQ = [];
    if (NET.on && !NET.host) { if (!fieldIn(f)) return; }                 // the host's field, its round and everyone's money with it
    else {
      round++; players.forEach(function (p) { p.got = 0; if (opts.arms === 'all') p.ammo = WEAPONS.map(function (w) { return barred(w) ? 0 : w.ammo; }); });
      players.forEach(function (p) { if (p.cpu) aiShop(p); });
      newField(); if (NET.on) netField();
    }
    fieldWait = false; shopQ = players.filter(function (p) { return !p.cpu && (!NET.on || p.seat === NET.me); }); shopTab = opts.arms === 'all' ? 'i' : 'w'; shopNext();
  }
  function shopNext() {
    shopPl = shopQ.shift() || null;
    if (!shopPl) { if (NET.on) netKitDone(); else utilBegin(); return; }
    state = 'shop'; hudDirty = true; drawShop(); phaseShow('shop', true); snd('ui'); amb(true);      // the shop has its own music
  }
  // ---- the cards over the field: shop, utility, and the waiting list, any of them tucked away (mini) to look at the field ----
  let mini = false, phaseId = null, fieldWait = false;                    // phaseId: the card the phase has up ('shop', 'util', 'wait'); fieldWait: a client waiting for the host's field
  function phaseShow(id, pop) { phaseId = id; if (pop) mini = false; show(mini ? null : id); el('btn-mini').textContent = '\u25B2 ' + (id === 'shop' ? 'SHOP' : id === 'util' ? 'UTILITY' : 'STAND BY'); hudDirty = true; }   // pop: a card for a decision of one's own comes back up
  function setMini(on) { if ((state !== 'shop' && state !== 'util') || !phaseId) return; mini = !!on; show(mini ? null : phaseId); if (!mini && phaseId === 'wait') netWaitDraw(); hudDirty = true; snd('ui'); }
  function phaseEnd() { mini = false; phaseId = null; fieldWait = false; shopPl = null; shopQ = []; utilPl = null; utilQ = []; show(null); hudDirty = true; }
  // ---- the utility phase: what can go on a tank before the first shot ----
  // Shields (one at a time), point defence and smoke. Not the fireworks show (just for show), the health pack (every tank starts
  // whole), nor the parachute and fuel (they work by themselves).
  let utilQ = [], utilPl = null, utilSel = {};                            // who on this device still has a card; whose card is up; what it has ticked
  function utilItem(it) { return !!it && !!(it.shield || it.pd || it.smoke); }
  function utilHas(p) { return ITEMS.some(function (it) { return utilItem(it) && p.items[it.id] > 0; }); }
  function tankOf(p) { return byId(tanks, p.id); }
  function deploy(t, it) { if (!useItem(t, it)) return false; if (NET.on && NET.host) NET.deps.push([t.id, it.id]); return true; }   // the host keeps the order things went up in, for the others to see (netUtils)
  // everyone has shopped (offline, or the host): the computer decides at once, and each human with something to deploy gets a card
  function utilBegin() {
    state = 'util'; NET.deps = []; NET.utilDone = [];
    players.forEach(function (p) { const t = tankOf(p); if (p.cpu && t) aiDeploy(t, deploy); });
    const need = players.filter(function (p) { return !p.cpu && tankOf(p) && utilHas(p); });
    if (!need.length) { roundGo(); return; }                              // nobody has any: no utility phase at all (online the first sync shows what the computer raised)
    if (NET.on) { NET.utilNeed = need.map(function (p) { return p.id; }); netUtils(); }
    utilQ = need.filter(function (p) { return !NET.on || p.seat === NET.me; }); utilNext();
  }
  // READY on a card (or the first card): what it ticked goes up (a client asks the host: k 'dep'), and the next card, if any
  function utilNext() {
    const p = utilPl; utilPl = null;
    if (p) { const use = ITEMS.filter(function (it) { return utilSel[it.id]; }).map(function (it) { return it.id; });
      if (NET.on && !NET.host) netSend({ k: 'dep', id: p.id, use: use }, 1);
      else { const t = tankOf(p); if (t) use.forEach(function (id) { deploy(t, item(id)); }); } }
    utilPl = utilQ.shift() || null; utilSel = {};
    if (!utilPl) { if (NET.on) netUtilDone(); else roundGo(); return; }
    state = 'util'; hudDirty = true; drawUtil(); phaseShow('util', true); snd('ui');
  }
  function utilCan(p, it) { const t = tankOf(p); return utilItem(it) && p.items[it.id] > 0 && !!t && (it.shield ? !t.sh : it.pd ? !t.pd : scrCan(t)); }
  function drawUtil() {
    const p = utilPl, list = el('util-list'), top = list.scrollTop;
    el('util-title').innerHTML = '<i style="background:' + p.col.main + '"></i>' + esc(pName(p)) + ' \u2014 UTILITY'; el('util-title').style.color = p.col.lite;
    el('util-round').textContent = 'ROUND ' + round + ' OF ' + opts.rounds;
    list.innerHTML = grouped(ITEMS, function (it) { if (!utilItem(it) || !(p.items[it.id] > 0)) return ''; const on = !!utilSel[it.id], can = utilCan(p, it);
      return '<button class="wp buy' + (on ? ' sel' : '') + '" data-dep="' + it.id + '" aria-pressed="' + on + '"' + (can ? '' : ' disabled') + '>' + iconTag(it) + '<span>' + it.name + '</span><em>x' + p.items[it.id] + '</em><b>' + (on ? '\u25A0 ON' : '\u25A1 OFF') + '</b></button>'; });
    list.scrollTop = top; el('btn-util-done').textContent = utilQ.length ? 'NEXT: ' + pName(utilQ[0]) : 'READY';
  }
  function utilPick(id) {                                                 // tick or untick; one shield at a time
    const it = item(id); if (!utilPl || !utilCan(utilPl, it)) return;
    const on = !utilSel[id]; if (it.shield && on) ITEMS.forEach(function (o) { if (o.shield) utilSel[o.id] = false; });
    utilSel[id] = on; snd(on ? 'arm' : 'ui'); drawUtil();
  }
  // the first turn: the round is under way (offline, or the host; a client starts when the host's first sync comes: netApply)
  function roundGo() {
    phaseEnd(); tanks.forEach(function (t) { t.ammo = t.pl.ammo; });   // a kit that came in from the shop online is a new list
    NET.first = NET.on; buildTankHud(); if (volMode()) volStart(); else beginTurn(ordFirst()); NET.first = false;   // BY TEAM / SYNCHRONOUS play in volleys (08b-volley.js); SEQUENTIAL starts with the first in PLAYER ORDER
    camReset(); snd('start'); amb(); el('env').textContent = envLabel();
  }
  function drawShop() {
    const p = shopPl, all = opts.arms === 'all', list = el('shop-list'), top = list.scrollTop;
    el('shop-title').innerHTML = '<i style="background:' + p.col.main + '"></i>' + esc(pName(p)) + ' \u2014 SHOP'; el('shop-title').style.color = p.col.lite;
    el('shop-cash').textContent = '$' + fmt(p.money); el('shop-round').textContent = 'ROUND ' + round + ' OF ' + opts.rounds;
    el('tab-w').hidden = all; el('tab-w').setAttribute('aria-pressed', shopTab === 'w' ? 'true' : 'false'); el('tab-i').setAttribute('aria-pressed', shopTab === 'i' ? 'true' : 'false');
    const row = function (key, o, have) { return '<button class="wp buy' + (barred(o) ? ' lock' : '') + '" data-buy="' + key + '"' + (barred(o) ? ' disabled title="Not in this edition"' : o.cost <= p.money ? '' : ' disabled') + '>' + iconTag(o) + '<span>' + wName(o) + '</span><em>' + have + '</em><b>$' + fmt(o.cost) + '</b></button>'; };
    list.innerHTML = shopTab === 'w' ? grouped(WEAPONS, function (w, i) { return w.cost > 0 ? row('w' + i, w, 'x' + p.ammo[i]) : ''; }) : grouped(ITEMS, function (it) { return row('i' + it.id, it, it.fuel ? String(p.fuel) : 'x' + (p.items[it.id] || 0)); });
    list.scrollTop = top; el('btn-shop-done').textContent = shopQ.length ? 'NEXT: ' + pName(shopQ[0]) : 'READY';
  }
  function scoreTable() {
    const tm = opts.teams === 'on', rows = players.slice().sort(warOrder), hi = function (k) { return opts.win === k ? ' class="win"' : ''; };
    return '<table class="tbl"><tr><th>PLAYER</th>' + (tm ? '<th>TEAM</th>' : '') + '<th' + hi('kills') + '>KILLS</th><th' + hi('wins') + '>WINS</th><th>THIS ROUND</th><th>CASH</th><th' + hi('score') + '>SCORE</th></tr>' + rows.map(function (p) {
      return '<tr><td><i style="background:' + p.col.main + '"></i>' + esc(pName(p)) + ' <em>' + (p.cpu ? AIS[p.mode].name : 'HUMAN') + '</em></td>' + (tm ? '<td>' + 'ABCD'[p.side - 10] + '</td>' : '') + '<td>' + p.kills + '</td><td>' + p.wins + '</td><td>+$' + fmt(p.got) + '</td><td>$' + fmt(p.money) + '</td><td>' + fmt(p.earned) + '</td></tr>'; }).join('') + '</table>';
  }
  function openScore() { if (state === 'menu' || state === 'over' || state === 'shop' || state === 'util') return; paused = true; closePicker(); if (AU) { AU.whistle(null); AU.burn(0); } hudDirty = true; el('score-sub').textContent = 'Round ' + round + ' of ' + opts.rounds + ' \u00B7 bounty ' + Math.round(RATE * 100) + '%'; el('score-table').innerHTML = scoreTable(); show('score'); snd('ui'); }

