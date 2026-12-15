  // ---------- game state ----------
  let state = 'menu';              // menu | shop | util | aim | flight | settle | over  (shop, util: the new field waits under the cards)
  let hpShow = null, cooks = [];                                          // the tank whose health bar is up (tapped); what is still to go off in a dead tank
  let tanks = [], cur = 0, wind = 0, shots = [], grains = [], sparks = [], booms = [], floats = [];
  let again = false, ambSet = null;
  const AIRLESS = { moon: null, mars: 'drone', station: 'station' };   // next to no air: the fight is muffled (AU.thin), and this is all there is to hear besides
  function amb(off) { if (AU) AU.thin(!off && ENV.key in AIRLESS); const want = off ? null : ENV.key in AIRLESS ? AIRLESS[ENV.key] : (ENV.weather === 'rain' ? 'rain' : ENV.weather === 'storm' ? 'storm' : ENV.weather === 'snow' || (ENV.weather === 'dust' && ENV.key !== 'desert') ? 'wind' : ENV.key === 'grass' || ENV.key === 'jungle' || ENV.key === 'yard' || ENV.key === 'city' ? (ENV.key === 'yard' ? 'grass' : ENV.key) + (ENV.time === 'night' || ENV.time === 'dusk' ? '-night' : '-day') : ENV.key === 'cheese' ? 'cheese' : ENV.key === 'jello' ? 'fridge' : ENV.key === 'mountain' || ENV.key === 'beach' || ENV.key === 'desert' ? ENV.key : null); if (want !== ambSet && AU) { ambSet = want; AU.ambient(want); } }
  let quiet = 0, stT = 0, bannerT = 0, paused = false, ai = null, time = 0;
  const DEF = { walls: 'random', grav: 'auto', biome: 'random', rounds: '5', bounty: '1', cash: '10000', stipend: '1000', scale: '1', arms: 'buy', teams: 'off', win: 'score', hp: '1', fire: 'seq', clock: 'off', fly: '1', order: 'random' };   // order: PLAYER ORDER (08d-turn-order.js); a setup saved before it gets RANDOM
  // what wins the war: the option says which tally counts; score breaks a tie
  function warTally(p) { return opts.win === 'wins' ? p.wins : opts.win === 'kills' ? p.kills : p.earned; }
  function warOrder(a, b) { return warTally(b) - warTally(a) || b.earned - a.earned; }
  let opts = {}; for (const k in DEF) opts[k] = DEF[k];
  try { const so = JSON.parse(store(KEY_OPTS) || 'null'); if (so) for (const k in DEF) if (typeof so[k] === 'string') opts[k] = so[k]; } catch (e) { /* keep the defaults */ }
  let setup = [1, 6, 0, 0, 0, 0, 0, 0];   // per colour: an index into MODES
  let kinds = [0, 0, 0, 0, 0, 0, 0, 0], kindsNow = [0, 0, 0, 0, 0, 0, 0, 0];   // per colour: 0 picks one at random, n is KINDS[n - 1]
  let sides = [0, 1, 0, 1, 0, 1, 0, 1];   // per colour: team A-D, used in a team game
  try { const sv = JSON.parse(store(KEY_SETUP) || 'null'); if (sv && Array.isArray(sv.m) && sv.m.length === 8) { setup = sv.m.map(function (v) { return v >= 0 && v < MODES.length ? v | 0 : 0; }); sides = sv.s.map(function (v) { return v >= 0 && v < 4 ? v | 0 : 0; }); if (Array.isArray(sv.k) && sv.k.length === 8) kinds = sv.k.map(function (v) { return v >= 0 && v <= 9 ? v | 0 : 0; }); } } catch (e) { /* keep the default */ }
  // keeps the setup inside what this edition offers (the free edition has fewer choices and four colours)
  function optFix() { if (!FREE) return; for (const k in FREE_OPT) if (!optOk(k, opts[k])) opts[k] = optOk(k, DEF[k]) ? DEF[k] : FREE_OPT[k][0]; for (let i = SLOTS; i < 8; i++) setup[i] = 0; for (let i = 0; i < 8; i++) if (kinds[i] > FREE_KINDS) kinds[i] = 0; }
  optFix();
  // a game is several rounds; players carry money, weapons and kit from one to the next
  let players = [], round = 0, RATE = 1, blame = null, final = false, shopQ = [], shopPl = null, shopTab = 'w';
  // what tanks shout: when they fire, when they die, and when a shot pays out
  const COMBO = ['', '', 'DOUBLE TAP!', 'TRIPLE THREAT!', 'QUAD DAMAGE!', 'FIVE-FINGER DISCOUNT!', 'SIX PACK!', 'LUCKY SEVEN!'];
  let says = [], pot = null;
  function say(t, text, kind) { for (let i = says.length - 1; i >= 0; i--) if (says[i].tank === t && says[i].kind === kind) says.splice(i, 1); says.push({ tank: t, x: t.x, y: t.y, text: text, kind: kind || '', col: kind === 'pay' ? '' : t.team.lite, t: 0, dur: kind === 'pay' ? 3 : 2.4 }); }
  function pick(list) { return list[(vrnd() * list.length) | 0]; }   // sayings and scenery: looks only, so off the shared dice
  // a shot is paid when it has finished: damage and kills, times the number of enemy tanks it hurt
  function payPot() {
    const p = pot; pot = null; if (!p || !p.sum) return;
    const n = Math.max(1, p.hit.length), got = Math.round(p.sum * n * RATE); earn(p.by.pl, p.sum * n);
    const text = (n > 1 ? COMBO[Math.min(n, COMBO.length - 1)] + ' x' + n + ' BOUNTY ' : '') + '+$' + fmt(got); NET.lastPay = { id: p.by.id, text: text }; if (vol) (NET.pays = NET.pays || []).push(NET.lastPay);   // a volley pays several
    say(p.by, text, 'pay'); if (n > 1) snd('win'); hudDirty = true;
  }
  function fmt(n) { return Math.round(n).toLocaleString('en-US'); }
  function earn(p, base) { const v = Math.round(base * RATE); p.money += v; p.earned += v; p.got += v; }
  function sidesAlive() { const seen = []; for (let i = 0; i < tanks.length; i++) if (tanks[i].alive && seen.indexOf(tanks[i].side) < 0) seen.push(tanks[i].side); return seen.length; }

  function surfaceAt(x) { for (let y = 0; y < H; y++) if (solid(G[y * W + x])) return y; return H - 1; }
  // RANDOM BIOME in a game: the biomes of the rounds before, newest last, so that none comes back within four rounds. With five or
  // fewer ticked (22-menu.js, bioOn) the window is one less than there are, so the same one still never comes twice running.
  let bioHist = [];
  function bioRoll() {
    let pool = BIOME_ROLL.filter(function (k) { return bioOn(k); });   // the grassland is in BIOME_ROLL twice, and keeps that weight
    if (!pool.length) pool = BIOME_ROLL;
    const many = pool.filter(function (k, i) { return pool.indexOf(k) === i; }).length, n = Math.min(4, many - 1), recent = n > 0 ? bioHist.slice(-n) : [];
    let left = pool.filter(function (k) { return recent.indexOf(k) < 0; });
    if (!left.length) left = pool;
    const key = left[(rnd() * left.length) | 0];
    bioHist.push(key); if (bioHist.length > 8) bioHist.shift();
    return key;
  }
  function rollEnv() {
    if (round <= 1) bioHist = [];                                       // a new game (round 1) starts the history afresh; round 0 is the menu's own scene, which rolls freely
    const key = opts.biome !== 'random' ? opts.biome : round < 1 ? BIOME_ROLL[(rnd() * BIOME_ROLL.length) | 0] : bioRoll(), b = BIOMES[key];
    const weather = b.weather[(rnd() * b.weather.length) | 0], times = b.times || ['dawn', 'day', 'dusk', 'night'], time = times[(rnd() * times.length) | 0];
    const sky = b.sky === 'space' || b.sky === 'orbit' ? b.sky : (weather === 'rain' || weather === 'storm') ? 'storm' : weather === 'meteor' && !b.sky ? 'night' : b.sky && time !== 'night' ? b.sky : time === 'night' && b.nightSky ? b.nightSky : time;
    ENV = { key: key, b: b, time: sky === 'night' || sky === 'marsnight' ? 'night' : time, weather: weather, sky: sky };
    const walls = ['out', 'rubber', 'spring', 'wrap', 'solid']; WALL = opts.walls === 'random' ? walls[(rnd() * walls.length) | 0] : opts.walls;
    ENV.g = opts.grav === 'auto' ? (b.grav || 1) : +opts.grav; GRAV = 120 * ENV.g;
    if (b.flavors) { const f = b.flavors[(rnd() * b.flavors.length) | 0]; b.dirt = f[0]; b.top = f[1]; b.mud = shadeHex(f[0], 0.6); }
    buildPal(b); inBg(buildBackdrop); wxT = 4 + rnd() * 6; bolts = []; meteors = []; skyFlash = 0; ufos = []; ufoT = 20 + rnd() * 80; metT = 8 + rnd() * 12;
  }
  // the scene behind the loading screen and the first menu: a random biome every visit, with its noisy weather held off
  function menuScene() {
    const keep = opts.biome; opts.biome = 'random'; rollEnv(); opts.biome = keep;
    if (ENV.weather === 'storm') ENV.weather = 'rain'; else if (ENV.weather === 'meteor') ENV.weather = 'clear';
    wxT = ufoT = metT = Infinity;                                   // no lightning, meteors or visitors until a match rolls its own
    generate((Math.random() * 1e9) | 0);
  }
  function envLabel() { return ENV.b.name + (ENV.sky === 'night' || ENV.sky === 'marsnight' ? ' \u00B7 NIGHT' : ENV.time === 'dawn' && ENV.sky === 'dawn' ? ' \u00B7 DAWN' : '') + (WEATHER[ENV.weather] && !ENV.b.like ? ' \u00B7 ' + WEATHER[ENV.weather] : '') + (ENV.g !== 1 ? ' \u00B7 ' + Math.round(ENV.g * 100) + '% G' : '') + (WALL !== 'out' ? ' \u00B7 ' + WALL.toUpperCase() + ' WALLS' : ''); }
  // A new round's field, rolled before the shop opens over it (nextRound): the biome and weather, the ground, where every tank
  // stands, the wind. Nothing on it moves until the round starts (roundGo): step() holds still through the shop and the utility phase.
  function newField() {
    rollEnv();
    generate((Math.random() * 1e9) | 0);
    const order = players.slice(), slot = (W - 90) / order.length;
    for (let i = order.length - 1; i > 0; i--) { const j = (rnd() * (i + 1)) | 0, q = order[i]; order[i] = order[j]; order[j] = q; }   // shuffled where they stand: a fair shuffle that draws the same numbers in every browser (a random sort order does not)
    tanks = [];
    order.forEach(function (pl, k) {
      const id = pl.id; pl.fuel = Math.max(pl.fuel, 25);
      const x0 = Math.round(45 + slot * (k + 0.5) + (rnd() - 0.5) * slot * 0.45), half = 11;   // a tank's tracks are 30 across: it gets a level footing three quarters of that
      const drop = function (cx0) { let lo = 0, hi = H; for (let xx = Math.max(0, cx0 - half); xx <= Math.min(W - 1, cx0 + half); xx++) { const sy = surfaceAt(xx); if (sy > lo) lo = sy; if (sy < hi) hi = sy; } return lo - hi; };
      let x = x0, best = drop(x0);                                       // not astride a cliff or the edge of a tower, where levelling would mean a deep cut: the nearest gentler spot instead
      for (let d = 2; d <= 44 && best > 10; d += 2) for (let sg = -1; sg <= 1; sg += 2) { const cx0 = x0 + sg * d; if (cx0 < 20 || cx0 > W - 21) continue; const v = drop(cx0); if (v < best) { best = v; x = cx0; } }
      // Nothing is built for it. The ground under it is cut down level to its lowest point there, and that is all: on a slope it sits
      // in a notch, and in a pond it stands on the bed with the water round it.
      let y = 0; for (let xx = Math.max(0, x - half); xx <= Math.min(W - 1, x + half); xx++) y = Math.max(y, surfaceAt(xx));
      y = Math.min(y, H - FLOOR);
      for (let xx = Math.max(0, x - half); xx <= Math.min(W - 1, x + half); xx++) {
        for (let yy = 0; yy < y; yy++) if (solid(G[yy * W + xx])) G[yy * W + xx] = 0;
        for (let yy = y; yy < y + 2 && yy < H; yy++) if ((G[yy * W + xx] & 7) === DIRT) G[yy * W + xx] = DIRT | GRASS << 3;   // the cut ground gets the biome's top again
      }
      tanks.push({ id: id, pl: pl, kind: pl.kind, team: pl.col, side: pl.side, cpu: pl.cpu, ai: pl.mode, sh: null, chute: false, threat: 0, lastHit: null, x: x, y: y, a: x < W / 2 ? 60 : 120, p: 60, hp: 100, alive: true, w: 0, vy: 0, fall: 0,
        burn: 0, trace: null, beacon: null, ammo: pl.ammo });
    });
    tanks.sort(function (a, b) { return a.id - b.id; });
    fieldClear();
    wind =Math.round((rnd() - 0.5) * 12); cur = -1; paused = false;
    ordRoll();                                                            // PLAYER ORDER: who goes first this round (08d-turn-order.js)
    buildTankHud(); camReset(); el('env').textContent = envLabel();
  }
  // nothing of the last round's battle is left on a new field (a client does this too, when the host's field comes: fieldIn)
  function fieldClear() {
    says = []; pot = null; hpShow = null; cooks = []; shots = []; grains = []; sparks = []; booms = []; floats = []; smokes = []; lights = []; beams = []; bullets = []; mines = []; strikes = []; planes = []; cones = []; balls = []; salvos = []; vol = null; fires = []; screens.length = 0;   // screens: smoke lasts the round (12d-smoke.js)
    sfw.length = 0; dfRays.length = 0; digs.length = 0; portals.length = 0; fws.length = 0; fwStars.length = 0; geysers = []; drops = []; storms = []; eRods = []; eNets = []; pdFx = []; meltDone = false; fsStop();   // whatever was still going off over the scoreboard
  }
  function beginTurn(i, fromNet) {
    if (cityOut === 1 && outBack === null) outBack = time + 3;           // the city's power comes back three seconds into the turn after a nuclear burst
    el('dial-move').classList.add('shut'); hits = []; deathFocus = null; camHold = false;                                                      // a new turn: the camera goes to whoever is up, at whatever zoom is set
    const wasAuth = NET.on && !fromNet && netAuth(cur); turnClk = -1;                  // whoever ran the turn that just ended tells the others how it came out
    cur = i; state = 'aim'; blame = null; const t = tanks[cur];
    if (t.pd && !fromNet) { if (t.pd.pre) t.pd.pre = false; else { t.pd = null; hudDirty = true; } }   // point defence lasts a round: to the tank's own next turn (12c-shields.js); armed before the round (pre), to the one after (online the sync already says)
    if (empTurn(t, wasAuth)) return;                                      // knocked offline by an EMP: this turn passes (11c-emp-portal.js)
    if (t.beacon && t.beacon.spent) t.beacon = null;                     // a beacon lasts for the one shot after the tracer
    if (t.ammo[t.w] <= 0) t.w = 0;
    banner(tName(t) + (locked(t) ? ' IS AIMING' : ' — YOUR SHOT'), t.team.lite);
    ai = t.cpu && (!NET.on || NET.host) ? { t: 0, plan: null } : null; seqClock(t);   // FIRE CLOCK: a human's turn here may be timed (08b-volley.js)
    hudDirty = true; snd('turn');
    if (wasAuth) netSync(false);
  }
  function nextTurn() {
    if (vol) return volNext();                                            // a volley is over: pay them all, plan the next (08b-volley.js)
    payPot();
    if (sidesAlive() <= 1) return endRound();
    const L = ordTanks(); let k = L.indexOf(tanks[cur]);                 // the next living tank in this round's PLAYER ORDER (08d-turn-order.js)
    do { k = (k + 1) % L.length; if (k === 0) wind = clamp(wind + Math.round((rnd() - 0.5) * 8), -10, 10); } while (!L[k].alive);   // the wind changes when play comes back round to the first
    beginTurn(tanks.indexOf(L[k]));
  }
  function endRound() {
    const alive = tanks.filter(function (t) { return t.alive; }), side = alive.length ? alive[0].side : null, tm = opts.teams === 'on';
    alive.forEach(function (t) { earn(t.pl, t.hp * 20); });               // armour brought home is paid for
    { const st = +opts.stipend || 0; if (st) players.forEach(function (p) { p.money += st; p.got += st; }); }   // flat pay for everyone; not counted in the score
    if (side !== null) players.forEach(function (p) { if (p.side === side) p.wins++; });
    if (NET.on) netSync(true);
    showOver();
  }
  function showOver() {
    const alive = tanks.filter(function (t) { return t.alive; }), side = alive.length ? alive[0].side : null, tm = opts.teams === 'on';
    final = round >= +opts.rounds; state = 'over'; hudDirty = true; closePicker();
    let title = alive.length ? (tm ? 'TEAM ' + 'ABCD'[side - 10] : tName(alive[0])) + ' WINS ROUND ' + round : 'NOBODY WINS ROUND ' + round, col = alive.length ? alive[0].team.lite : '';
    if (final) {
      const top = players.slice().sort(warOrder)[0];                    // for a team, rounds won are its best member's (they win together); kills and score add up
      if (tm) { const sum = {}, cash = {}; players.forEach(function (p) { sum[p.side] = opts.win === 'wins' ? Math.max(sum[p.side] || 0, p.wins) : (sum[p.side] || 0) + warTally(p); cash[p.side] = (cash[p.side] || 0) + p.earned; }); let bs = null; for (const k in sum) if (bs === null || sum[k] > sum[bs] || (sum[k] === sum[bs] && cash[k] > cash[bs])) bs = k; const lead = players.slice().sort(warOrder).filter(function (p) { return String(p.side) === String(bs); })[0] || top; title = 'TEAM ' + 'ABCD'[bs - 10] + ' (' + pName(lead) + ') WINS THE WAR'; col = lead.col.lite; }   // named for its best player's colour, and shown in it
      else { title = pName(top) + ' WINS THE WAR'; col = top.col.lite; }
    }
    el('over-title').textContent = title; el('over-title').style.color = col;
    el('over-sub').textContent = final ? 'Final standings after ' + round + (round > 1 ? ' rounds.' : ' round.') : 'Round ' + round + ' of ' + opts.rounds + '. The shop opens next.';
    el('over-table').innerHTML = scoreTable(); el('btn-again').textContent = NET.on && !NET.host ? 'WAITING FOR HOST' : final ? (NET.on ? 'BACK TO LOBBY' : 'NEW GAME') : 'NEXT ROUND'; el('btn-again').disabled = NET.on && !NET.host;
    show('over'); snd('over', alive.length && !alive[0].cpu);      // the weather bed keeps playing under the scoreboard
  }

