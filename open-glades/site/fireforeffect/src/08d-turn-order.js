  // ---------- PLAYER ORDER: the order the tanks take their turns in, set as each round begins ----------
  // The owner, 14 December 2026: "It should be random, highest score, highest kills, or losers first. The order is set by round,
  // and in the first round it is always random." So round 1 is random whatever the setting. From round 2: RANDOM is a new random
  // order; TOP SCORE the war's score so far (p.earned) highest first; MOST KILLS the war's kills so far highest first; LOSERS FIRST
  // whatever wins the war (warTally: score, rounds won or kills, as WAR WON ON says) lowest first, then score lowest first. Ties go
  // at random. BY TEAM in a team game orders the sides first, by the same measure over the side (score and kills added up, rounds
  // won as the side's best, as the war's end counts a team: showOver), then each side's players by their own.
  // SEQUENTIAL takes the turns in the order, the wind gusting when play comes back round to the first in it (nextTurn); BY TEAM
  // takes the sides in the order their players first come in it, each side's humans setting their shots in it (volStart).
  // SYNCHRONOUS has everyone aim at once: the option is greyed there (22-menu.js) and its volleys go as they always did.
  // Before PLAYER ORDER every round went in slot order. The shop and the utility phase still do.
  // The host (or the one device) rolls the order with the field (newField), on the shared dice, and sends it with the field (k 'next',
  // ord: 21-online-play.js), so every device has the same one: whichever device ran the turn that just ended hands on the next.
  let ord = [];                                                           // this round's order: tank ids, first to go first
  function ordRoll() {
    const r = rngOf((rnd() * 4294967296) >>> 0);                         // one throw of the shared dice, whatever the setting, and the round's own dice from it
    const dice = players.map(function () { return r(); }), ss = [];       // one for each player, then one for each side (by the sides' numbers)
    players.forEach(function (p) { if (ss.indexOf(p.side) < 0) ss.push(p.side); }); ss.sort(function (a, b) { return a - b; });
    const sideDice = ss.map(function () { return r(); });
    const how = round <= 1 ? 'random' : opts.order, cmp = function (a, b) { return a[0] - b[0] || a[1] - b[1]; };
    const key = function (p) { return how === 'score' ? [-p.earned, 0] : how === 'kills' ? [-p.kills, 0] : how === 'losers' ? [warTally(p), p.earned] : [0, 0]; };   // smaller goes first
    const byPl = function (a, b) { return cmp(key(players[a]), key(players[b])) || dice[a] - dice[b] || a - b; };   // (a whole order: every browser's sort gives the same)
    let idx = players.map(function (p, i) { return i; });
    if (opts.fire === 'team' && opts.teams === 'on') {
      const sideKey = function (s) {
        const m = players.filter(function (p) { return p.side === s; }), sum = function (f) { return m.reduce(function (a, p) { return a + f(p); }, 0); }, cash = sum(function (p) { return p.earned; });
        return how === 'score' ? [-cash, 0] : how === 'kills' ? [-sum(function (p) { return p.kills; }), 0] : how === 'losers' ? [opts.win === 'wins' ? Math.max.apply(null, m.map(function (p) { return p.wins; })) : sum(warTally), cash] : [0, 0];
      };
      const rank = ss.map(function (s, i) { return i; }).sort(function (a, b) { return cmp(sideKey(ss[a]), sideKey(ss[b])) || sideDice[a] - sideDice[b] || a - b; });
      idx = []; rank.forEach(function (k) { idx = idx.concat(players.map(function (p, i) { return i; }).filter(function (i) { return players[i].side === ss[k]; }).sort(byPl)); });
    } else idx.sort(byPl);
    ord = idx.map(function (i) { return players[i].id; });
  }
  // this round's tanks in its order (any it leaves out come after, in slot order: with no order at all, slot order as before)
  function ordTanks() {
    const out = []; ord.forEach(function (id) { const t = byId(tanks, id); if (t && out.indexOf(t) < 0) out.push(t); });
    tanks.forEach(function (t) { if (out.indexOf(t) < 0) out.push(t); });
    return out;
  }
  function ordFirst() { const L = ordTanks(); for (let k = 0; k < L.length; k++) if (L[k].alive) return tanks.indexOf(L[k]); return 0; }   // who goes first in a SEQUENTIAL round (roundGo)
  // the host's order, with its field (fieldIn): every tank once
  function ordOk(a, ids) { return Array.isArray(a) && a.length === ids.length && a.every(function (id, i) { return Number.isInteger(id) && ids.indexOf(id) >= 0 && a.indexOf(id) === i; }); }
