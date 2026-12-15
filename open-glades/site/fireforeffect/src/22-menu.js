  // ---------- menu ----------
  // each setup option: label, the values in order, display names, and (only where the name does not say it) a line about each value
  const OPTS = {
    teams: { label: 'TEAMS', vals: ['off', 'on'], names: { off: 'FREE FOR ALL', on: 'TEAM GAME' }, desc: {} },
    fire: { label: 'FIRING', vals: ['seq', 'team', 'sync'], names: { seq: 'SEQUENTIAL', team: 'BY TEAM', sync: 'SYNCHRONOUS' },
      desc: { seq: 'One tank aims and fires at a time.', team: 'Each team takes its turn together: everyone on it aims, then they all fire at once. Needs TEAM GAME.', sync: 'Everyone aims at the same time. When the fire clock runs out, or everyone is ready, all guns fire at once.' } },
    order: { label: 'PLAYER ORDER', vals: ['random', 'score', 'kills', 'losers'], names: { random: 'RANDOM', score: 'TOP SCORE', kills: 'MOST KILLS', losers: 'LOSERS FIRST' },   // who goes first, set each round (08d-turn-order.js); greyed in SYNCHRONOUS, where everyone aims at once (drawSetup)
      desc: { random: 'A new random order every round.', score: 'Highest score goes first. Round 1 is random.', kills: 'Most kills goes first. Round 1 is random.', losers: 'Whoever is losing the war goes first. Round 1 is random.' } },
    clock: { label: 'FIRE CLOCK', vals: ['off', '5', '10', '15', '20', '30'], names: { off: 'UNLIMITED', '5': '5 S', '10': '10 S', '15': '15 S', '20': '20 S', '30': '30 S' }, desc: { off: 'No time limit to aim.' } },
    walls: { label: 'WALLS', vals: ['random', 'out', 'solid', 'rubber', 'spring', 'wrap'], names: { out: 'OPEN', solid: 'SOLID', rubber: 'RUBBER', spring: 'SPRING', wrap: 'WRAP', random: 'RANDOM' },
      desc: { out: 'Shells that leave the field are gone.', solid: 'Shells go off when they hit the sides.', rubber: 'Shells bounce off the sides and lose a little speed.', spring: 'Shells bounce off the sides faster than they arrived.', wrap: 'Shells leave one side and come back in on the other.', random: 'A different wall every round.' } },
    grav: { label: 'GRAVITY', vals: ['auto', '0.1', '0.25', '0.5', '0.75', '1', '1.25', '1.5', '2'], names: { auto: 'AUTO' }, desc: {} },
    biome: { label: 'BIOME', vals: ['random', 'grass', 'snow', 'jungle', 'mountain', 'mars', 'moon', 'beach', 'desert', 'cheese', 'jello', 'yard', 'station', 'city'], names: { random: 'RANDOM' }, desc: {} },   // rain and thunderstorms are each biome's own weather, not biomes
    win: { label: 'WAR WON ON', vals: ['score', 'wins', 'kills'], names: { score: 'SCORE', wins: 'ROUNDS WON', kills: 'KILLS' },
      desc: { score: 'Most earned over the war wins it.', wins: 'Most rounds won wins the war. Score breaks a tie.', kills: 'Most kills wins the war. Score breaks a tie.' } },
    rounds: { label: 'ROUNDS', vals: ['1', '3', '5', '10', '15', '20'], names: {}, desc: {} },
    bounty: { label: 'BOUNTY RATE', vals: ['0.5', '1', '1.5', '2', '3'], names: { '0.5': '50%', '1': '100%', '1.5': '150%', '2': '200%', '3': '300%' }, desc: {} },
    cash: { label: 'START CASH', vals: ['0', '5000', '10000', '25000', '50000', '100000'], names: {}, desc: {} },
    stipend: { label: 'ROUND STIPEND', vals: ['1000', '2000', '5000', '10000', '50000', '100000'], names: {}, desc: {} },
    hp: { label: 'TANK HEALTH', vals: ['0.25', '0.5', '0.75', '1', '1.5', '2', '5'], names: { '0.25': '0.25\u00D7', '0.5': '0.5\u00D7', '0.75': '0.75\u00D7', '1': '1\u00D7', '1.5': '1.5\u00D7', '2': '2\u00D7', '5': '5\u00D7' }, desc: {} },
    scale: { label: 'WEAPON SCALE', vals: ['0.5', '1', '2', '5'], names: { '0.5': '0.5\u00D7', '1': '1\u00D7', '2': '2\u00D7', '5': '5\u00D7' }, desc: {} },   // desc is filled in below from DMG_SCALE
    fly: { label: 'FLIGHT SPEED', vals: ['1', '2', '3'], names: { '1': '1\u00D7', '2': '2\u00D7', '3': '3\u00D7' },
      desc: { '1': 'Shells fly at normal speed.', '2': 'A moment after firing, shells fly twice as fast until they burst.', '3': 'A moment after firing, shells fly three times as fast until they burst.' } },   // also on the pause card (24-fast-forward.js)
    // two-way options flip on a tap instead of opening a list; their line shows as the button's tooltip
    arms: { label: 'ARSENAL', vals: ['buy', 'all'], names: { buy: 'BUY IN SHOP', all: 'FULL EVERY ROUND' },
      desc: { buy: 'Spend what you earn on weapons in the shop.', all: 'Every weapon is restocked each round. The shop is for shields and kit.' } },
  };
  OPTS.clock.vals.forEach(function (v) { if (v !== 'off') OPTS.clock.desc[v] = 'Each player has ' + v + ' seconds to aim. When time is up, the shot goes as it is set.'; });
  OPTS.scale.vals.forEach(function (v) { OPTS.scale.desc[v] = 'Explosion scale ' + v + '\u00D7, damage scale ' + DMG_SCALE[v] + '\u00D7'; });
  // how each computer driver plays, by MODES name
  const DRIVERS = { nub: 'Wild shots, and rarely anything but the basic shell.', lobber: 'Modest aim, lobs shells in high arcs.', tosser: 'Modest aim, fires flat and fast.', trained: 'Modest aim, goes for the nearest tank.', vet: 'Decent aim, goes for the biggest threat.', expert: 'Good aim, goes for the biggest threat.', cyborg: 'Near-perfect aim and fond of the biggest weapons.' };
  // RANDOM BIOME's pick list: which biomes a random roll may choose (the roll is bioRoll, 08-game-state.js). A tile beside BIOME while it is
  // RANDOM, whose list ticks several and stays open. Kept per edition as the ones left out, so a biome added later starts ticked; at least
  // one this edition offers stays ticked. Online the host's list is the one that counts: it travels in the lobby message, and joiners can
  // open it to look (bioHost) but not change it.
  const BIO_ALL = OPTS.biome.vals.filter(function (v) { return v !== 'random'; }), KEY_BIO = FREE ? 'ffe-bio-off-free' : 'ffe-bio-off';
  let bioOff = [], bioHost = null;
  try { const bo = JSON.parse(store(KEY_BIO) || 'null'); if (Array.isArray(bo)) bioOff = bo.filter(function (k) { return BIO_ALL.indexOf(k) >= 0; }); } catch (e) { /* all of them, then */ }
  function bioOn(k, off) { return optOk('biome', k) && (off || bioOff).indexOf(k) < 0; }
  if (!BIO_ALL.some(function (k) { return bioOn(k); })) bioOff = [];
  function bioSeen() { return NET.on && !NET.host ? bioHost || [] : bioOff; }       // the list this screen shows: a joiner's is the host's
  function bioTile() {
    const off = bioSeen(), n = BIO_ALL.filter(function (k) { return bioOn(k, off); }).length, m = BIO_ALL.filter(function (k) { return optOk('biome', k); }).length;
    return '<button class="slot opt" data-bpick aria-haspopup="listbox" aria-expanded="' + (!!ddOpen && ddOpen.sel === '[data-bpick]') + '"><span>RANDOM BIOMES</span><b>' + n + ' OF ' + m + '</b></button>';
  }
  function bioShow() {
    const ro = NET.on && !NET.host;
    ddShow('[data-bpick]', ro ? 'RANDOM BIOMES \u00B7 HOST\'S' : 'RANDOM BIOMES', (ro ? [] : [{ v: 'all', name: 'ALL', act: true }, { v: 'none', name: 'NONE', act: true }]).concat(BIO_ALL.map(function (k) { return { v: k, name: BIOMES[k].name, off: !optOk('biome', k) }; })),
      null, bioPick, { on: function (k) { return bioOn(k, bioSeen()); }, ro: ro });
  }
  function bioPick(v) {                                                   // a biome in or out (the last one ticked cannot go); ALL; NONE leaves the first still ticked
    const ok = BIO_ALL.filter(function (k) { return optOk('biome', k); });
    if (v === 'all') bioOff = [];
    else if (v === 'none') { const keep = ok.filter(function (k) { return bioOn(k); })[0] || ok[0]; bioOff = BIO_ALL.filter(function (k) { return k !== keep; }); }
    else { const i = bioOff.indexOf(v); if (i >= 0) bioOff.splice(i, 1); else if (ok.some(function (k) { return k !== v && bioOn(k); })) bioOff.push(v); else return; }
    store(KEY_BIO, JSON.stringify(bioOff)); drawSetup(); netLobby(); snd('ui');
  }
  function optName(k, v) { const o = OPTS[k]; if (v === undefined) v = opts[k]; return o.names[v] || (k === 'grav' ? Math.round(v * 100) + '%' : k === 'biome' ? BIOMES[v].name : k === 'cash' || k === 'stipend' ? '$' + fmt(+v) : v); }
  function drawSetup() {
    for (const k in OPTS) if (OPTS[k].vals.indexOf(opts[k]) < 0) opts[k] = DEF[k];
    optFix(); if (typeof drawFly === 'function') drawFly();
    const tm = opts.teams === 'on';
    const optX = el('opts').scrollLeft;                                    // the row stays where it was scrolled to when it is redrawn
    el('opts').innerHTML = Object.keys(OPTS).filter(function (k) { return !(FREE && FREE_HIDE[k]); }).map(function (k) { const two = OPTS[k].vals.length < 3, tip = OPTS[k].desc[opts[k]], fixed = two && FREE && FREE_OPT[k] && FREE_OPT[k].length < 2, allAt = k === 'order' && opts.fire === 'sync'; return '<button class="slot opt' + (two ? ' tog' : '') + '" data-opt="' + k + '"' + (fixed ? ' disabled title="Not in this edition"' : allAt ? ' disabled title="Everyone aims at once in SYNCHRONOUS."' : two ? (tip ? ' title="' + tip + '"' : '') : ' aria-haspopup="listbox" aria-expanded="' + (!!ddOpen && ddOpen.sel === '[data-opt="' + k + '"]') + '"') + '><span>' + OPTS[k].label + '</span><b>' + optName(k) + '</b></button>' + (k === 'biome' && opts.biome === 'random' ? bioTile() : ''); }).join('');
    el('opts').scrollLeft = optX; el('optbox').classList.toggle('fits', el('opts').clientWidth > 0 && el('opts').scrollWidth <= el('opts').clientWidth + 2);
    if (ddOpen) { if (!document.querySelector(ddOpen.sel)) ddClose(); else { if (ddOpen.multi) ddMark(); ddPlace(); } }   // a list left open (a lobby message redraws the row under it) stays put, scrolled where it was
    el('slots').innerHTML = TEAMS.map(function (t, i) { const m = setup[i]; return '<div class="slotw' + (m ? '' : ' m0') + '"><button class="slot" data-slot="' + i + '" aria-haspopup="listbox"' + (i >= SLOTS ? ' disabled title="Not in this edition"' : '') + '><i style="background:' + t.main + '"></i><span>' + esc(slotName(i) || t.name) + '</span><b>' + (m === 0 ? 'OFF' : m === 1 ? 'HUMAN' : AIS[MODES[m]].name).replace('HUMAN', NET.on ? (seats[i] === NET.me ? 'YOU' : 'ONLINE') : 'HUMAN') + '</b></button>' + (m ? '<button class="slot kind" data-kind="' + i + '" aria-haspopup="listbox" aria-label="Vehicle: ' + (kinds[i] ? KINDS[kinds[i] - 1].name : 'random') + '">' + (kinds[i] ? '<img alt="" src="' + (tm ? tankIcon(SIDE_COL[sides[i]], kinds[i] - 1, t) : tankIcon(t, kinds[i] - 1)) + '">' : '?') + '</button>' : '') + (tm && m ? '<button class="slot side" data-side="' + i + '" aria-haspopup="listbox" aria-label="Team ' + 'ABCD'[sides[i]] + ', ' + SIDE_NAME[sides[i]].toLowerCase() + '" style="color:' + SIDE_COL[sides[i]].main + ';border-color:' + SIDE_COL[sides[i]].main + '">' + 'ABCD'[sides[i]] + '</button>' : '') + '</div>'; }).join('');
    const on = []; for (let i = 0; i < 8; i++) if (setup[i]) on.push(i);
    const split = on.some(function (i) { return sides[i] !== sides[on[0]]; }), bad = on.length < 2 ? 'Pick at least two tanks.' : tm && !split ? 'Put the tanks on at least two teams.' : '';
    el('btn-start').disabled = !!bad || (NET.on && !NET.host); el('btn-start').hidden = NET.on && !NET.host;
    { const nb = el('my-name'), box = el(NET.on ? 'net-on' : 'net-off'); if (nb.parentNode !== box) box.insertBefore(nb, box.firstChild); if (document.activeElement !== nb) nb.value = myName; }   // the name box sits with whichever online row is showing
    el('net-off').hidden = NET.on; el('net-on').hidden = !NET.on; el('net-code').textContent = NET.code; el('card-menu').classList.toggle('guest', NET.on && !NET.host);
    el('setup-note').textContent = NET.note && !NET.on ? NET.note : NET.on ? (NET.host ? (NET.peers.length ? NET.peers.length + (NET.peers.length > 1 ? ' players have' : ' player has') + ' joined. ' + (bad || 'Start when everyone is in.') : 'Share the code or the link. Waiting for players\u2026') : 'You are in. Waiting for the host to start.') : bad || (on.filter(function (i) { return setup[i] === 1; }).length > 1 ? 'Hot-seat: pass the device between shots.' : '');
  }
  // ---- dropdowns: one shared list (#dd) that opens beside whichever setup button asked for it ----
  let ddOpen = null;                 // { sel: selector of the button that opened it, items, pick(value) }
  function ddClose(refocus) {
    if (!ddOpen) return;
    const a = document.querySelector(ddOpen.sel); ddOpen = null; el('dd').hidden = true;
    if (a) { a.setAttribute('aria-expanded', 'false'); if (refocus) a.focus(); }
  }
  function ddPlace() {               // under the button if there is room, above it if not, and always inside the window
    const a = ddOpen && document.querySelector(ddOpen.sel), d = el('dd'); if (!a) { ddClose(); return; }
    const r = a.getBoundingClientRect(), vw = window.innerWidth, vh = window.innerHeight, m = 8, wide = ddOpen.items.some(function (it) { return it.desc; });
    d.style.maxHeight = (vh - 2 * m) + 'px'; d.style.width = Math.min(vw - 2 * m, Math.max(r.width, wide ? 440 : 210)) + 'px';
    const w = d.offsetWidth, h = d.offsetHeight;
    let y = r.bottom + 4; if (y + h > vh - m) y = r.top - 4 - h >= m ? r.top - 4 - h : Math.max(m, vh - m - h);
    d.style.left = Math.min(Math.max(m, r.left), vw - m - w) + 'px'; d.style.top = y + 'px';
  }
  // items: [{ v: value, name, desc, img, sw }]; desc, img (a picture) and sw (a colour swatch) are optional. pick(value) runs when one is chosen. Asking again for the open list closes it.
  // multi { on(value), ro }: a list of tick boxes that stays open while several are ticked (on says which are); items with act (ALL, NONE) sit
  // side by side at the top. ro: shown, not changed.
  function ddShow(sel, title, items, cur, pick, multi) {
    if (ddOpen && ddOpen.sel === sel) { ddClose(true); return; }
    ddClose();
    const a = document.querySelector(sel), d = el('dd'); if (!a) return;
    const one = function (it, i) {
      if (it.act) return '<button class="dd-o" role="button" data-i="' + i + '"><b>' + it.name + '</b></button>';
      return '<button class="dd-o' + (multi ? ' tick' + (multi.ro ? ' ro' : '') : '') + '" role="option" data-i="' + i + '" aria-selected="' + (multi ? multi.on(it.v) : it.v === cur) + '"' + (it.off ? ' disabled aria-disabled="true" title="Not in this edition"' : multi && multi.ro ? ' aria-disabled="true"' : '') + '>' + (it.img ? '<img alt="" src="' + it.img + '">' : '') + (it.sw ? '<i style="background:' + it.sw + '"></i>' : multi ? '<i></i>' : '') + '<b>' + it.name + '</b>' + (it.desc ? '<span>' + it.desc + '</span>' : '') + '</button>';
    }, acts = items.map(function (it, i) { return it.act ? one(it, i) : ''; }).join('');
    d.innerHTML = '<p class="dd-h">' + title + '</p>' + (acts ? '<div class="dd-acts">' + acts + '</div>' : '') + items.map(function (it, i) { return it.act ? '' : one(it, i); }).join('');
    d.setAttribute('aria-label', title); d.setAttribute('aria-multiselectable', multi ? 'true' : 'false'); d.hidden = false; d.scrollTop = 0; a.setAttribute('aria-expanded', 'true');
    ddOpen = { sel: sel, items: items, pick: pick, multi: multi || null }; ddPlace();
    const on = !multi && d.querySelector('[aria-selected="true"]:not(:disabled)') || d.querySelector('.dd-o:not(:disabled)');
    if (on) { on.focus({ preventScroll: true }); if (on.offsetTop + on.offsetHeight > d.clientHeight) d.scrollTop = on.offsetTop - d.clientHeight / 2; }
  }
  function ddMark() { Array.prototype.forEach.call(el('dd').querySelectorAll('.dd-o.tick'), function (b) { b.setAttribute('aria-selected', ddOpen.multi.on(ddOpen.items[+b.getAttribute('data-i')].v) ? 'true' : 'false'); }); }   // a tick list, after a change
  function show(id) { ddClose(); ['load', 'menu', 'over', 'pause', 'shop', 'util', 'score', 'wait'].forEach(function (k) { el('card-' + k).hidden = k !== id; }); }
  function toMenu() { rollTagline(); says = []; netCalm(); NET.kits = {}; NET.kitsDone = []; netUtilReset(); phaseEnd(); amb(true); state = 'menu'; paused = false; cur = -1; tanks = []; vol = null; shots = []; hudDirty = true; drawSetup(); show('menu'); netWaitDraw(); camReset(); }
  function start() { kindsNow = kinds.map(function (v) { return v || 1 + ((rnd() * kindCount()) | 0); }); startGame(); for (let n = 0; n < 99 && (state === 'shop' || state === 'util'); n++) if (state === 'shop') shopNext(); else utilNext(); }   // straight to the field, for tests (nothing deployed)
  function setPause(on) { if (state === 'menu' || state === 'over' || state === 'shop' || state === 'util') return; paused = on; if (on) drawFly(); closePicker(); if (on && AU) { AU.whistle(null); AU.burn(0); } amb(on); hudDirty = true; show(on ? 'pause' : null); }

