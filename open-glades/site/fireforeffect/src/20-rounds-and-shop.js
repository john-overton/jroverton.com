  // ---------- the game: players, rounds, the shop, the scoreboard ----------
  function startGame() {
    store(KEY_SETUP, JSON.stringify({ m: setup, s: sides, k: kinds })); RATE = +opts.bounty; players = [];
    for (let i = 0; i < 8; i++) if (setup[i]) players.push({ id: i, col: TEAMS[i], mode: MODES[setup[i]], cpu: setup[i] > 1, side: opts.teams === 'on' ? 10 + sides[i] : i, kind: kindsNow[i] > 0 && kindsNow[i] <= KINDS.length ? kindsNow[i] - 1 : 0, seat: NET.on ? seats[i] : 0, name: NET.on ? names[i] || null : setup[i] === 1 && soloHuman() ? myName || null : null, money: +opts.cash, earned: 0, got: 0, kills: 0, wins: 0, ammo: WEAPONS.map(function (w) { return w.id === 'shell' ? Infinity : 0; }), items: {}, fuel: 0 });
    round = 0; nextRound();
  }
  function nextRound() {
    if (NET.on && NET.host && round >= 1) netSend({ k: 'next' });
    NET.kits = {}; NET.queue = [];
    round++; players.forEach(function (p) { p.got = 0; if (opts.arms === 'all') p.ammo = WEAPONS.map(function (w) { return barred(w) ? 0 : w.ammo; }); });
    if (!NET.on || NET.host) players.forEach(function (p) { if (p.cpu) aiShop(p); });
    shopQ = players.filter(function (p) { return !p.cpu && (!NET.on || p.seat === NET.me); }); shopTab = opts.arms === 'all' ? 'i' : 'w'; shopNext();
  }
  function shopNext() {
    shopPl = shopQ.shift() || null;
    if (!shopPl) { if (NET.on) netKitDone(); else { show(null); newMatch(); } return; }
    state = 'shop'; hudDirty = true; drawShop(); show('shop'); snd('ui'); amb(true);      // the shop has its own music
  }
  function drawShop() {
    const p = shopPl, all = opts.arms === 'all', list = el('shop-list'), top = list.scrollTop;
    el('shop-title').innerHTML = '<i style="background:' + p.col.main + '"></i>' + esc(pName(p)) + ' \u2014 SHOP'; el('shop-title').style.color = p.col.lite;
    el('shop-cash').textContent = '$' + fmt(p.money); el('shop-round').textContent = 'ROUND ' + round + ' OF ' + opts.rounds;
    el('tab-w').hidden = all; el('tab-w').setAttribute('aria-pressed', shopTab === 'w' ? 'true' : 'false'); el('tab-i').setAttribute('aria-pressed', shopTab === 'i' ? 'true' : 'false');
    const row = function (key, o, have) { return '<button class="wp buy' + (barred(o) ? ' lock' : '') + '" data-buy="' + key + '"' + (barred(o) ? ' disabled title="Not in this edition"' : o.cost <= p.money ? '' : ' disabled') + '>' + iconTag(o) + '<span>' + wName(o) + '</span><em>' + have + '</em><b>$' + fmt(o.cost) + '</b></button>'; };
    list.innerHTML = shopTab === 'w' ? grouped(WEAPONS, function (w, i) { return w.cost > 0 ? row('w' + i, w, 'x' + p.ammo[i]) : ''; }) : grouped(ITEMS, function (it) { return row('i' + it.id, it, it.fuel ? String(p.fuel) : 'x' + (p.items[it.id] || 0)); });
    list.scrollTop = top; el('btn-shop-done').textContent = shopQ.length ? 'NEXT: ' + pName(shopQ[0]) : 'START ROUND';
  }
  function scoreTable() {
    const tm = opts.teams === 'on', rows = players.slice().sort(warOrder), hi = function (k) { return opts.win === k ? ' class="win"' : ''; };
    return '<table class="tbl"><tr><th>PLAYER</th>' + (tm ? '<th>TEAM</th>' : '') + '<th' + hi('kills') + '>KILLS</th><th' + hi('wins') + '>WINS</th><th>THIS ROUND</th><th>CASH</th><th' + hi('score') + '>SCORE</th></tr>' + rows.map(function (p) {
      return '<tr><td><i style="background:' + p.col.main + '"></i>' + esc(pName(p)) + ' <em>' + (p.cpu ? AIS[p.mode].name : 'HUMAN') + '</em></td>' + (tm ? '<td>' + 'ABCD'[p.side - 10] + '</td>' : '') + '<td>' + p.kills + '</td><td>' + p.wins + '</td><td>+$' + fmt(p.got) + '</td><td>$' + fmt(p.money) + '</td><td>' + fmt(p.earned) + '</td></tr>'; }).join('') + '</table>';
  }
  function openScore() { if (state === 'menu' || state === 'over' || state === 'shop') return; paused = true; closePicker(); if (AU) { AU.whistle(null); AU.burn(0); } hudDirty = true; el('score-sub').textContent = 'Round ' + round + ' of ' + opts.rounds + ' \u00B7 bounty ' + Math.round(RATE * 100) + '%'; el('score-table').innerHTML = scoreTable(); show('score'); snd('ui'); }

