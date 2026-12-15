/*
 * Fire for Effect — a turn-based artillery game for openglades.com/fireforeffect.
 *
 * The battlefield is a grid of material cells, one per pixel, simulated as a cellular automaton:
 *   DIRT    packed earth. Holds any slope, but falls when there is nothing beneath it.
 *   LOOSE   dirt in motion. Slides into 45 degree piles, then packs back into DIRT (or MUD if wet).
 *   MUD     slumps slowly until its slope is gentle.
 *   WATER   falls, runs downhill and pools. Dirt and mud sink through it.
 *   ROCK    bedrock. Never moves; only the heaviest shells chip it.
 *   FIRE    burning fuel. Runs downhill like water, burns out (its shade bits hold the fuel left), and dies in water.
 * A cell is one byte: material in the low 3 bits, a colour shade in the next 3.
 * Everything is drawn in code; there are no image files. Recorded sounds and music live in sfx/ (see audio.js).
 *
 * game.js is built from the parts in src/ by ./build.sh. Edit the parts, not game.js.
 */
(function () {
  'use strict';

  const AIR = 0, DIRT = 1, LOOSE = 2, MUD = 3, WATER = 4, ROCK = 5, FIRE = 6;
  const H = 300, FLOOR = 8;                 // world height; the bottom rows can never be destroyed
  const WIND_K = 3, DT = 1 / 60;
  let GRAV = 120, WALL = 'out', SOFT = 0, FIRM = false, JELLO = false;   // set per match: gravity, what the side walls do, and whether the ground is loose sand or dust
  const GRASS = 6, SCORCH = 7;              // reserved shades
  let W = 640, G = new Uint8Array(W * H);

  const TEAMS = [
    { name: 'RED', main: '#e0524a', dark: '#8f2a2e', lite: '#ff9a8a' },
    { name: 'BLUE', main: '#4a8fe0', dark: '#27508f', lite: '#a8d0ff' },
    { name: 'GREEN', main: '#5cb850', dark: '#2f7036', lite: '#b4f0a0' },
    { name: 'GOLD', main: '#e8b83a', dark: '#9a7420', lite: '#fff0a0' },
    { name: 'PURPLE', main: '#a05ce0', dark: '#5a2f8f', lite: '#d8b4ff' },
    { name: 'ORANGE', main: '#f07a2c', dark: '#9a4416', lite: '#ffc08a' },
    { name: 'CYAN', main: '#3cc8d8', dark: '#1f7480', lite: '#b0f4ff' },
    { name: 'PINK', main: '#f070b8', dark: '#9a3a70', lite: '#ffc0e4' }
  ];
  // ai: the computer may choose it. Everything else about a weapon is read where it is used.
  const WEAPONS = [
    { id: 'shell', name: 'SHELL', ammo: Infinity, r: 10, dmg: 32, ai: true },
    { id: 'heavy', name: 'HEAVY SHELL', ammo: 2, r: 21, dmg: 62, rock: true, ai: true },
    { id: 'frag', name: 'FRAG SHELL', ammo: 2, r: 10, dmg: 32, frag: 20, ai: true },   // frag: pieces of shrapnel thrown out (11e-frag-sabot.js)
    { id: 'sabot', name: 'SABOT', ammo: 2, dmg: 90, kin: true, vk: 1.6, ai: true },   // kin: a dart, no blast; vk: launched 1.6x as fast as a shell (11e-frag-sabot.js)
    { id: 'bnuke', name: 'BABY NUKE', ammo: 1, r: 32, dmg: 88, nuke: 1, ai: true },
    { id: 'nuke', name: 'NUKE', ammo: 1, r: 50, dmg: 125, nuke: 2, ai: true },
    { id: 'cluster', name: 'CLUSTER', ammo: 2, r: 7, dmg: 20, skeet: 8, slug: 12, ai: true },
    { id: 'mirv', name: 'MIRV', ammo: 1, r: 21, dmg: 52, mirv: 5, nuke: 0.5, ai: true },
    { id: 'shmirv', name: 'SHOWER MIRV', ammo: 1, r: 10, dmg: 24, fwk: 'rocket', fwb: 'phos', minD: 150, ai: true },   // fwb: breaks at the top of its arc into a shower (09d-fireworks.js); minD: the AI keeps it for foes at least this far off
    { id: 'shnap', name: 'SHOWER NAPALM', ammo: 1, r: 6, dmg: 10, fwk: 'rocket', fwb: 'spray', minD: 150, ai: true },
    { id: 'shshock', name: 'SHOWER SHOCK', ammo: 1, r: 8, dmg: 16, energy: true, fwk: 'rocket', fwb: 'shock', minD: 150, ai: true },
    { id: 'finale', name: 'FINALE', ammo: 1, r: 8, fwk: 'can', minD: 150, ai: true },   // fwk: a firework, drawn and handled in 09d-fireworks.js
    { id: 'area', name: 'AREA DENIAL', ammo: 1, r: 8, dmg: 20, split: 5, mines: 3, ai: true },
    { id: 'layer', name: 'MINE LAYER', ammo: 1, r: 11, dmg: 34, split: 3, kidMine: true, ai: true },
    { id: 'barrage', name: 'BARRAGE', ammo: 1, r: 10, dmg: 26, salvo: 8, ai: true },
    { id: 'candle', name: 'ROMAN CANDLE', ammo: 1, r: 10, dmg: 22, salvo: 6, gap: 0.22, fwk: 'candle', ai: true },
    { id: 'rsalvo', name: 'ROCKET SALVO', ammo: 1, r: 5, dmg: 13, salvo: 20, rocket: true, fan: 15, gap: 0.06, ai: true },
    { id: 'rbarr', name: 'ROCKET BARRAGE', ammo: 1, r: 10, dmg: 26, salvo: 8, rocket: true, fan: 15, gap: 0.1, ai: true },
    { id: 'pcannon', name: 'PLASMA CANNON', ammo: 1, r: 15, dmg: 46, salvo: 4, pball: true, gap: 0.24, energy: true, ai: true },
    { id: 'buck', name: 'BUCKSHOT', ammo: 2, r: 3, dmg: 16, pellets: 9, spread: 10, speed: 560, drop: 0.3, range: 0.5, fall: 0.4, direct: true, ai: true },   // range: a fraction of the field's width
    { id: 'flech', name: 'FLECHETTE', ammo: 2, dmg: 3, pellets: 20, spread: 10, speed: 640, drop: 0.2, range: 1, direct: true, ai: true },
    { id: 'blaster', name: 'TROOPER BLASTER', ammo: 2, dmg: 14, salvo: 6, cad: [2.5, 4], bolt: true, spread: 10, speed: 700, range: 1.5, gap: 0.07, direct: true, energy: true, ai: true },
    { id: 'scatter', name: 'SCATTER BOMB', ammo: 2, r: 9, dmg: 20, scatter: 6, ai: true },
    { id: 'disco', name: 'DISCO BOMB', ammo: 1, r: 8, dmg: 14, ball: 10, disco: true, ai: true },
    { id: 'skipper', name: 'SKIPPER', ammo: 2, r: 9, dmg: 24, hops: 2, ai: true },
    { id: 'roller', name: 'ROLLER', ammo: 2, r: 12, dmg: 40, roll: true, ai: true },
    { id: 'digger', name: 'DIGGER', ammo: 2, r: 13, dmg: 42, dig: 48, ai: true },
    { id: 'buster', name: 'BUNKER BUSTER', ammo: 1, r: 21, dmg: 62, rock: true, dig: 54, ai: true },
    { id: 'hog', name: 'GROUNDHOG', ammo: 2, r: 15, dmg: 46, ai: true, dk: 'hog', burrow: 180 },   // dk: a digging tool (11b-diggers.js)
    { id: 'quake', name: 'EARTHQUAKE', ammo: 1, r: 9, dmg: 16, dk: 'quake', hogs: 24, burrow: 140, ai: true },
    { id: 'drone', name: 'STRAFING DRONE', ammo: 1, r: 15, dmg: 46, drone: true, ai: true },
    { id: 'guided', name: 'GUIDED MISSILE', ammo: 1, r: 21, dmg: 62, rock: true, guided: true, ai: true },
    { id: 'tomahawk', name: 'TOMAHAWK', ammo: 1, r: 21, dmg: 62, rock: true, ai: true, toma: true },   // toma: a cruise missile to the beacon, or to where a shell would land (10c-air.js)
    { id: 'lgb', name: 'LASER GUIDED BOMB', ammo: 1, r: 21, dmg: 62, rock: true, lgb: true, ai: true },        // lgb: fires a laser marker; a bomber drops this onto the spot (10c-air.js)
    { id: 'air', name: 'AIRSTRIKE', ammo: 1, call: 'air', ai: true },
    { id: 'ac130', name: 'AC-130 STRIKE', ammo: 1, call: 'ac130', ai: true },
    { id: 'rod', name: 'RODS FROM GOD', ammo: 1, call: 'rod', ai: true },
    { id: 'ion', name: 'ION CANNON', ammo: 1, call: 'ion', energy: true, ai: true },
    { id: 'mion', name: 'MINI ION GUN', ammo: 1, dmg: 61, push: 45, beam: true, ray: true, direct: true, energy: true, ai: true },   // dmg: over the whole burn, square in the beam (the ion cannon's ~82 x 0.75); push: px/s along the beam
    { id: 'broken', name: 'BROKEN ARROW', ammo: 1, call: 'broken', ai: true },
    { id: 'plasma', name: 'PLASMA CUTTER', ammo: 2, dmg: 34, cone: true, energy: true, ai: true },
    { id: 'minigun', name: 'MINIGUN', ammo: 1, gun: 3, ai: true },
    { id: 'lance', name: 'LANCE', ammo: 2, dmg: 45, beam: true, energy: true, ai: true },
    { id: 'emp', name: 'EMP CANNON', ammo: 1, r: 21, dmg: 0, ai: true, energy: true, emp: true },   // emp: no crater, no damage; tanks in the ring skip a turn (11c-emp-portal.js)
    { id: 'prod', name: 'CATTLE PROD', ammo: 2, dmg: 40, beam: true, elec: 'prod', energy: true, ai: true },   // beam: pointed, not lobbed (aim guide, AI, cook-offs); elec: what it does (11d-electric.js)
    { id: 'lrod', name: 'LIGHTNING ROD', ammo: 1, dmg: 14, elec: 'rod', energy: true, ai: true },   // dmg: per strike, five strikes
    { id: 'snet', name: 'SHOCK NET', ammo: 1, dmg: 34, elec: 'net', energy: true, ai: true },
    { id: 'sbomb', name: 'SHOCK BOMB', ammo: 2, r: 15, dmg: 40, elec: 'bomb', energy: true, ai: true },
    { id: 'inferno', name: 'INFERNO', ammo: 2, r: 6, dmg: 10, napalm: 9, ai: true },
    { id: 'excav', name: 'EXCAVATOR', ammo: 2, r: 24, dust: true, ai: true, util: true },
    { id: 'excav2', name: 'EXCAVATOR MK2', ammo: 2, r: 10, dust: true, dk: 'shaft', shaft: 15, ai: true, util: true },   // shaft: the cone's angle, opening straight up
    { id: 'excav3', name: 'EXCAVATOR MK3', ammo: 2, r: 21, dust: true, dk: 'shaft', shaft: 45, ai: true, util: true },
    { id: 'tunnel', name: 'TUNNELER', ammo: 2, dk: 'bore', bore: 180, clears: true, ai: true, util: true },   // drilled from the barrel, not fired. clears: an earth mover (isDigger)
    { id: 'gnull', name: 'G-NULL', ammo: 1, dk: 'gnull', wide: 90, deep: 165, ai: true, util: true },
    { id: 'dirt', name: 'DIRT CHARGE', ammo: 3, r: 15, fill: LOOSE, ai: true, util: true },
    { id: 'mover', name: 'EARTH MOVER', ammo: 1, r: 26, fill: LOOSE, ai: true, util: true },
    { id: 'mother', name: 'MOTHER OF DIRT', ammo: 1, r: 37, fill: LOOSE, ai: true, util: true },
    { id: 'mud', name: 'MUD CHARGE', ammo: 2, r: 19, dmg: 8, mud: true, ai: true, util: true },
    { id: 'rain', name: 'GEYSER', ammo: 2, r: 14, fill: WATER, geyser: true, ai: true, util: true },
    { id: 'evap', name: 'EVAPORATOR', ammo: 2, r: 21, evap: true, ai: true, util: true },   // boils away the water in a large-shell circle; harms nothing (10b-water.js)
    { id: 'tcloud', name: 'THUNDER CLOUD', ammo: 1, storm: true, ai: true },
    { id: 'portal', name: 'PORTAL SHIFT', ammo: 1, r: 15, portal: 1, ai: true, util: true },   // portal: opens where it lands; a second charge carries the circle's contents away (11c-emp-portal.js)
    { id: 'tracer', name: 'TRACER', ammo: 10, tracer: true, ai: true, util: true }
  ];
  const COST = { heavy: 1500, bnuke: 5000, nuke: 12000, cluster: 1500, mirv: 9000, area: 3000, layer: 2000, barrage: 6000, scatter: 2000, disco: 3500, skipper: 1200, roller: 1500, digger: 1500, buster: 4000, drone: 3500, guided: 3000, air: 5000, rod: 9000, ion: 8000, broken: 14000, plasma: 2000, minigun: 4000, lance: 2500, inferno: 2500, excav: 800, dirt: 500, mover: 1200, mother: 2500, mud: 600, rain: 600, tracer: 100,
    rsalvo: 4500, rbarr: 6000, pcannon: 5500, buck: 1800, flech: 1500, blaster: 2000, hog: 2500, quake: 8000, tomahawk: 4500, lgb: 3500, ac130: 9000, mion: 6000, emp: 3500, excav2: 600, excav3: 1500, tunnel: 800, gnull: 2500, tcloud: 6000, evap: 800, frag: 2000, sabot: 2500, candle: 3000, shmirv: 7000, shnap: 5000, shshock: 6000, finale: 15000, prod: 1200, lrod: 3500, snet: 4000, sbomb: 3000, portal: 7000 };
  WEAPONS.forEach(function (w) { w.cost = COST[w.id] || 0; w.mass = ['bnuke', 'nuke', 'mirv', 'barrage', 'cluster', 'scatter', 'disco', 'area', 'air'].indexOf(w.id) >= 0; });
  // in the Jello Bowl the earth weapons are dessert: same weapons, other names (the shop only knows if the biome is set to Jello, not when it is random)
  const JELLO_NAMES = { dirt: 'JELLO SHOT', mover: 'BOWL O JELLO', mother: 'JELLO EVERYWHERE', mud: 'COOKIES AND CREAM' };
  function wName(w) { return ((state === 'shop' ? opts.biome === 'jello' : JELLO) && JELLO_NAMES[w.id]) || w.name; }
  // things a tank carries besides shells. shield: soaks damage until it is spent (a canopy: one hit from above, then gone). passive: works by itself.
  // Each shield has its own job (12c-shields.js): a forcefield soaks blast and bends shells away, but a shell that strikes the tank gets through;
  // reactive armour stops only what strikes the tank itself; an energy shield stops energy weapons cold and anything else at half strength.
  // pd: point defence, carried beside a shield; for one round its miniguns try to shoot down what comes at the tank.
  const ITEMS = [
    { id: 'sh_light', name: 'FORCEFIELD', cost: 1500, shield: 'force', hp: 40, col: '#8ad4ff' },
    { id: 'sh_med', name: 'REACTIVE ARMOR', cost: 3000, shield: 'reactive', hp: 80, col: '#b8b48a' },
    { id: 'sh_spring', name: 'SPRINGY SHIELD', cost: 4000, shield: 'spring', hp: 60, col: '#7dff5a' },
    { id: 'sh_heavy', name: 'ENERGY SHIELD', cost: 6000, shield: 'energy', hp: 160, col: '#ffce5c' },
    { id: 'canopy', name: 'CANOPY PLATFORM', cost: 600, shield: 'canopy', hp: 1, col: '#c8ccd8' },
    { id: 'pdef', name: 'POINT DEFENSE', cost: 3000, pd: 5, col: '#ff9a3c' },
    { id: 'smoke', name: 'POP SMOKE', cost: 1200, smoke: true, col: '#9aa0a8' },
    { id: 'show', name: 'FIREWORKS SHOW', cost: 1000, show: true, col: '#ffe14f' },   // just for show: two racks and 30 s of fireworks, harming nothing (09e-fireworks-show.js)
    { id: 'chute', name: 'PARACHUTE', cost: 800, passive: true },
    { id: 'health', name: 'HEALTH PACK', cost: 2500, heal: 50 },
    { id: 'fuel', name: 'FUEL +50', cost: 500, fuel: 50 }
  ];
  function item(id) { for (let i = 0; i < ITEMS.length; i++) if (ITEMS[i].id === id) return ITEMS[i]; return null; }
  // computer players. acc: chance a shot is laid on target. use: how often it reaches for something special.
  const AIS = {
    nub: { name: 'NUB', acc: 0.1, use: 0.15 },
    lobber: { name: 'LOBBER', acc: 0.3, use: 0.3, style: 'lob' },
    tosser: { name: 'TOSSER', acc: 0.3, use: 0.3, style: 'flat' },
    trained: { name: 'TRAINED', acc: 0.3, use: 0.35, pick: 'near' },
    vet: { name: 'VETERAN', acc: 0.5, use: 0.45, pick: 'threat' },
    expert: { name: 'EXPERT', acc: 0.75, use: 0.55, pick: 'threat' },
    cyborg: { name: 'CYBORG', acc: 0.9, use: 0.85, pick: 'mass', mass: true }
  };
  const MODES = ['off', 'human', 'nub', 'lobber', 'tosser', 'trained', 'vet', 'expert', 'cyborg'];
  const BOMBLET = { id: 'bomblet', r: 8, dmg: 18 }, DISCO = { id: 'disco2', r: 10, dmg: 20, disco: true };
  const MINE = { id: 'mine', r: 11, dmg: 34, mine: true }, AIRBOMB = { id: 'airbomb', r: 12, dmg: 32 }, NAPALM = { id: 'napalm', r: 6, dmg: 10, napalm: 8 };
  const NEON = ['#ff4fd8', '#4ff0ff', '#7dff5a', '#ffe14f', '#b06bff', '#ff8a3c'];

  // ---------- editions ----------
  // The same files are served at more than one address. /fireforeffectlitefull/ is the whole game; anywhere else on the
  // web it is the free edition, which greys out most of the arsenal and some of the setup. On a developer's own machine
  // the whole game runs unless the address says ?edition=free (or is /fireforeffectlite/).
  const FREE = (function () {
    const p = location.pathname, local = /^(localhost|127\.|192\.168\.|10\.|\[::1\]|$)/.test(location.hostname), q = /[?&]edition=(free|full)\b/.exec(location.search);
    if (/\/fireforeffectlitefull(\/|$)/.test(p)) return false;
    if (local) return q ? q[1] === 'free' : /\/fireforeffectlite(\/|$)/.test(p);
    return true;
  })();
  const EDITION = FREE ? 'free' : 'full', SLOTS = FREE ? 4 : 8;       // SLOTS: how many of the eight colours can be played
  // what the free edition keeps: weapons and kit by id, and for each setup option listed, the values that stay
  const FREE_KIT = ('shell heavy sabot bnuke roller barrage rsalvo scatter disco minigun plasma lance prod sbomb candle tracer guided drone ion air digger hog excav dirt mover evap ' +
    'sh_light sh_med health chute').split(' ');
  const FREE_OPT = { teams: ['off'], fire: ['seq', 'sync'], biome: ['random', 'grass', 'snow', 'moon', 'cheese'], rounds: ['1', '3', '5', '10'], bounty: ['0.5', '1'], cash: ['0', '5000', '10000', '25000'], stipend: ['1000', '2000', '5000', '10000'] };
  const FREE_HIDE = {};
  const FREE_KINDS = 4;                                               // vehicles: the first four in KINDS (Classic, Abrams, Field Gun, Mark I)
  const FIELD_K = FREE ? 0.75 : 1;                                    // the battlefield's width, as a share of the full game's
  function kindCount() { return FREE ? FREE_KINDS : KINDS.length; }   // how many vehicles can be picked, or rolled when one is left to chance                                      // options the free edition does not show at all
  function barred(o) { return FREE && FREE_KIT.indexOf(o.id) < 0; }   // a weapon or piece of kit this edition does not sell
  function optOk(k, v) { return !FREE || !FREE_OPT[k] || FREE_OPT[k].indexOf(v) >= 0; }
  const KEY_OPTS = FREE ? 'ffe-opts-free' : 'ffe-opts', KEY_SETUP = FREE ? 'ffe-setup3-free' : 'ffe-setup3';   // each edition remembers its own setup
  // ---------- the same sums on every browser ----------
  // Math.sin, cos, atan2, exp, pow and the rest may differ in their last bits from one browser to the next (Chrome, Firefox and
  // Safari each have their own, and every browser on an iPhone is Safari underneath), and a shot played out on two devices has to
  // land on the same pixel on both. DM gives the same answers everywhere because it is made only of + - * / and Math.sqrt, floor,
  // round and abs, which every browser must work out exactly alike (doubles, rounded to nearest): the angle is brought into a
  // small range in fixed steps, then fixed polynomials (fdlibm's, the library most browsers' own Math began from) do the rest.
  // Error about one part in 1e16, far finer than the game can see. Everything the battle itself works out uses DM: where shells
  // fly, what they hit, how tanks, debris, aircraft and shields move. Pictures, the backdrop, sound and the menus keep Math.
  const DM = (function () {
    const abs = Math.abs, sqrt = Math.sqrt, floor = Math.floor, round = Math.round, PI = Math.PI;
    // every power of two a double can hold, 2^-1074 to 2^1023, each made exactly by doubling or halving: P2[k + 1074] = 2^k
    const P2 = new Array(2098); P2[1074] = 1; for (let k = 1075; k < 2098; k++) P2[k] = P2[k - 1] * 2; for (let k = 1073; k >= 0; k--) P2[k] = P2[k + 1] * 0.5;
    // sin and cos: x = n * pi/2 + r, |r| <= pi/4, pi/2 split in three parts of 33 bits so that n * part is exact (for |n| < 2^20,
    // that is |x| up to about 1.6 million; past that the answer is still the same everywhere, only less exact)
    const IPIO2 = 6.36619772367581382433e-01, PIO2_1 = 1.57079632673412561417e+00, PIO2_2 = 6.07710050630396597660e-11, PIO2_3 = 2.02226624871116645580e-21, PIO2_3T = 8.47842766036889956997e-32;
    const S1 = -1.66666666666666324348e-01, S2 = 8.33333333332248946124e-03, S3 = -1.98412698298579493134e-04, S4 = 2.75573137070700676789e-06, S5 = -2.50507602534068634195e-08, S6 = 1.58969099521155010221e-10;
    const C1 = 4.16666666666666019037e-02, C2 = -1.38888888888741095749e-03, C3 = 2.48015872894767294178e-05, C4 = -2.75573143513906633035e-07, C5 = 2.08757232129817482790e-09, C6 = -1.13596475577881948265e-11;
    let rr = 0, rq = 0;                                                    // the last reduction: the small angle and its quarter turn (0..3)
    function reduce(x) {
      if (abs(x) <= 0.7853981633974483) { rr = x; rq = 0; return; }
      const n = round(x * IPIO2); rr = (((x - n * PIO2_1) - n * PIO2_2) - n * PIO2_3) - n * PIO2_3T; rq = n - 4 * floor(n / 4);
    }
    function ksin(x) { const z = x * x, w = z * z, r = S2 + z * (S3 + z * S4) + z * w * (S5 + z * S6); return x + z * x * (S1 + z * r); }
    function kcos(x) { const z = x * x, w = z * z, r = z * (C1 + z * (C2 + z * C3)) + w * w * (C4 + z * (C5 + z * C6)), hz = 0.5 * z, v = 1 - hz; return v + (((1 - v) - hz) + z * r); }
    function sin(x) { if (x !== x || abs(x) === Infinity) return NaN; if (x === 0) return x; reduce(x); return rq === 0 ? ksin(rr) : rq === 1 ? kcos(rr) : rq === 2 ? -ksin(rr) : -kcos(rr); }
    function cos(x) { if (x !== x || abs(x) === Infinity) return NaN; reduce(x); return rq === 0 ? kcos(rr) : rq === 1 ? -ksin(rr) : rq === 2 ? -kcos(rr) : ksin(rr); }
    function tan(x) { if (x !== x || abs(x) === Infinity) return NaN; if (x === 0) return x; reduce(x); const s = ksin(rr), c = kcos(rr); return rq & 1 ? -c / s : s / c; }
    // atan: four fixed points (atan 0.5, 1, 1.5, infinity) and a polynomial for the rest
    const AH = [4.63647609000806093515e-01, 7.85398163397448278999e-01, 9.82793723247329054082e-01, 1.57079632679489655800e+00];
    const AL = [2.26987774529616870924e-17, 3.06161699786838301793e-17, 1.39033110312309984516e-17, 6.12323399573676603587e-17];
    const T0 = 3.33333333333329318027e-01, T1 = -1.99999999998764832476e-01, T2 = 1.42857142725034663711e-01, T3 = -1.11111104054623557880e-01, T4 = 9.09088713343650656196e-02, T5 = -7.69187620504482999495e-02,
      T6 = 6.66107313738753120669e-02, T7 = -5.83357013379057348645e-02, T8 = 4.97687799461593236017e-02, T9 = -3.65315727442169155270e-02, T10 = 1.62858201153657823623e-02;
    function atan(x) {
      if (x !== x) return x;
      const neg = x < 0; let a = abs(x), id = -1;
      if (a >= 7.378697629483821e19) return neg ? -(AH[3] + AL[3]) : AH[3] + AL[3];   // 2^66 and beyond: a quarter turn
      if (a < 0.4375) { if (a < 7.450580596923828e-9) return x; a = x; }
      else if (a < 1.1875) { if (a < 0.6875) { id = 0; a = (2 * a - 1) / (2 + a); } else { id = 1; a = (a - 1) / (a + 1); } }
      else if (a < 2.4375) { id = 2; a = (a - 1.5) / (1 + 1.5 * a); }
      else { id = 3; a = -1 / a; }
      const z = a * a, w = z * z, s1 = z * (T0 + w * (T2 + w * (T4 + w * (T6 + w * (T8 + w * T10))))), s2 = w * (T1 + w * (T3 + w * (T5 + w * (T7 + w * T9))));
      if (id < 0) return a - a * (s1 + s2);
      const r = AH[id] - ((a * (s1 + s2) - AL[id]) - a); return neg ? -r : r;
    }
    const PI_LO = 1.2246467991473531772e-16, PIO2 = PI / 2, PIO4 = PI / 4;
    function atan2(y, x) {
      if (x !== x || y !== y) return NaN;
      if (y === 0) return x > 0 || (x === 0 && 1 / x > 0) ? y : 1 / y > 0 ? PI : -PI;   // the signs of zero, as Math.atan2 has them
      if (x === 0) return y > 0 ? PIO2 : -PIO2;
      if (abs(x) === Infinity) { if (abs(y) === Infinity) return x > 0 ? (y > 0 ? PIO4 : -PIO4) : (y > 0 ? 3 * PIO4 : -3 * PIO4); return x > 0 ? (y > 0 ? 0 : -0) : (y > 0 ? PI : -PI); }
      if (abs(y) === Infinity) return y > 0 ? PIO2 : -PIO2;
      const z = atan(abs(y / x));
      if (x > 0) return y > 0 ? z : -z;
      return y > 0 ? PI - (z - PI_LO) : (z - PI_LO) - PI;
    }
    function asin(x) { return x === 0 ? x : atan2(x, sqrt((1 - x) * (1 + x))); }   // |x| > 1 gives NaN through the square root
    function acos(x) { return atan2(sqrt((1 - x) * (1 + x)), x); }
    // exp: x = k ln2 + r, |r| <= ln2 / 2, a rational function for e^r, then times 2^k from the table
    const LN2HI = 6.93147180369123816490e-01, LN2LO = 1.90821492927058770002e-10, ILN2 = 1.44269504088896338700e+00;
    const P1 = 1.66666666666666019037e-01, P2a = -2.77777777770155933842e-03, P3 = 6.61375632143793436117e-05, P4 = -1.65339022054652515390e-06, P5 = 4.13813679705723846039e-08;
    function exp(x) {
      if (x !== x) return x; if (x > 709.782712893384) return Infinity; if (x < -745.1332191019412) return 0;
      if (abs(x) < 3.725290298461914e-9) return 1 + x;
      const k = round(x * ILN2), hi = x - k * LN2HI, lo = k * LN2LO, r = hi - lo, t = r * r, c = r - t * (P1 + t * (P2a + t * (P3 + t * (P4 + t * P5)))), y = 1 - ((lo - (r * c) / (2 - c)) - hi);
      return k > 1023 ? (y * 2) * P2[2097] : k < -1074 ? (y * P2[0]) * 0.5 : y * P2[k + 1074];
    }
    // log: x = 2^k * m, sqrt(1/2) < m <= sqrt(2) (k found in the table), then a polynomial in s = (m - 1) / (m + 1)
    const L1 = 6.666666666666735130e-01, L2 = 3.999999999940941908e-01, L3 = 2.857142874366239149e-01, L4 = 2.222219843214978396e-01, L5 = 1.818357216161805012e-01, L6 = 1.531383769920937332e-01, L7 = 1.479819860511658591e-01;
    function log(x) {
      if (!(x > 0)) return x === 0 ? -Infinity : NaN;
      if (x === Infinity) return x;
      let lo = 0, hi = 2097; if (x >= 1 && x < 2) lo = hi = 1074; else if (x >= 2.3283064365386963e-10 && x < 4294967296) { lo = 1042; hi = 1105; }   // 2^-32 to 2^32: six steps, not eleven
      while (lo < hi) { const m = (lo + hi + 1) >> 1; if (P2[m] <= x) lo = m; else hi = m - 1; }
      let k = lo - 1074, f = x / P2[lo]; if (f > 1.4142135623730951) { f *= 0.5; k++; } f -= 1;   // all exact
      if (f === 0) return k * LN2HI + k * LN2LO;
      const s = f / (2 + f), z = s * s, w = z * z, R = z * (L1 + w * (L3 + w * (L5 + w * L7))) + w * (L2 + w * (L4 + w * L6)), hf = 0.5 * f * f;
      return k * LN2HI - ((hf - (s * (hf + R) + k * LN2LO)) - f);
    }
    function whole(b, e) { let r = 1; for (;;) { if (e % 2 === 1) r *= b; e = floor(e / 2); if (e === 0) return r; b *= b; } }   // b^e, e a whole number > 0
    // pow: whole exponents by repeated squaring (exact where the answer fits), a half by the square root, the rest as exp(y log x)
    function pow(x, y) {
      if (y === 0) return 1;
      if (x !== x || y !== y) return NaN;
      if (y === 1) return x;
      if (floor(y) === y && abs(y) < 9007199254740992) {
        const r = whole(x, abs(y)); if (y > 0) return r;
        return r !== 0 && abs(r) !== Infinity ? 1 / r : whole(1 / x, -y);  // a negative power: one over the positive one, unless that one is out of range
      }
      if (abs(y) === Infinity) { const a = abs(x); return a === 1 ? NaN : (a > 1) === (y > 0) ? Infinity : 0; }
      if (x === 0 || x === -Infinity) return y > 0 ? (x === 0 ? 0 : Infinity) : (x === 0 ? Infinity : 0);   // (odd whole powers of -0 and -Infinity were above)
      if (x === Infinity) return y > 0 ? Infinity : 0;
      if (x < 0) return NaN;
      if (y === 0.5) return sqrt(x);
      return exp(y * log(x));
    }
    function hypot(a, b) {
      a = abs(a); b = abs(b); if (a === Infinity || b === Infinity) return Infinity; if (a !== a || b !== b) return NaN;
      const m = a > b ? a : b; if (m === 0) return 0;
      if (m > 1e150 || m < 1e-150) { const p = a / m, q = b / m; return m * sqrt(p * p + q * q); }   // far out: scaled, so the squares neither overflow nor vanish
      return sqrt(a * a + b * b);
    }
    return { sin: sin, cos: cos, tan: tan, atan: atan, atan2: atan2, asin: asin, acos: acos, exp: exp, log: log, pow: pow, hypot: hypot };
  })();
  // ---------- helpers ----------
  function rngOf(seed) { let a = seed >>> 0; return function () { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  // Two dice. rnd is the shared one: every number the battle itself draws (terrain, tanks, shells, debris, water, mines, timers)
  // comes from it, and its whole state is one 32-bit number (rngS) that a shot's start snapshot carries, so every device plays a
  // shot out alike. vrnd is this device's own, for looks only (sparks, smoke, sayings, the camera's shake): how many of those
  // a device makes may depend on its screen and frame rate, so they must never take numbers from rnd.
  let rngS = (Math.random() * 4294967296) | 0;                          // offline: seeded here, once
  function rnd() { const a = rngS = (rngS + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }
  const vrnd = Math.random;
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function abgr(hex, a) { const n = parseInt(hex.slice(1), 16); return (((a === undefined ? 255 : a) << 24) | ((n & 255) << 16) | (n & 0xff00) | (n >> 16)) >>> 0; }
  function store(k, v) { try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch (e) { /* private mode */ } return null; }
  function solid(c) { const m = c & 7; return m === DIRT || m === LOOSE || m === MUD || m === ROCK; }
  function cell(x, y) { return (x < 0 || x >= W || y >= H) ? ROCK : y < 0 ? AIR : G[y * W + x]; }
  // A picture that asks again when it does not arrive (a dropped connection, or a server that says "too many requests"):
  // after a second, then two, four... up to seven times. ART counts them, so the loading card can wait for all of them.
  const ART = { asked: 0, got: 0, lost: 0 };
  function artImg(src) {
    const im = new Image(); let n = 0; ART.asked++;
    im.onload = function () { ART.got++; im.onload = im.onerror = null; };
    im.onerror = function () {
      if (n >= 7) { im.gaveUp = true; ART.lost++; im.onload = im.onerror = null; return; }
      n++; setTimeout(function () { im.src = src + '?r=' + n; }, Math.min(20000, 500 * Math.pow(2, n)) + Math.random() * 400);
    };
    im.src = src; return im;
  }
  function artIn(im) { return im.complete && (im.naturalWidth > 0 || !!im.gaveUp || !im.onerror); }   // arrived, or given up on: not merely "between tries"
  // ---------- biomes, skies and weather ----------
  // GOO, the one free material code: what the ground itself melts into. Liquid jello in the jello bowl, molten cheese (always hot) on the cheese board; see 10b-water.js
  const GOO = 7, MOLTEN = ['#ff8a18', '#ff9c22', '#ffae2e', '#ffbe3a', '#ffcc46', '#ffd854', '#ffe266', '#fff08a'];   // molten cheese, from its deepest orange to the white-hot shine
  // soft: the ground never packs (sand, moon dust). dust: blasts leave a haze. grav: what AUTO gravity means here.
  const BIOMES = {
    grass: { name: 'GRASSLAND', dirt: '#96633a', top: '#6cc04a', mud: '#5e4a3a', rock: '#6a7180', water: '#3f8fdc', foam: '#bfe6ff', topD: 2, amp: 1, waterP: 0.8, mudN: 4, weather: ['clear', 'clear', 'clear', 'rain', 'storm', 'meteor'] },
    snow: { name: 'SNOW', dirt: '#7d6a5c', top: '#f2f6fb', mud: '#5a5048', rock: '#7c8696', water: '#7fb8e8', foam: '#e8f6ff', topD: 6, amp: 1.05, waterP: 0.5, mudN: 1, rim: '#e8eef6', weather: ['snow', 'snow', 'clear'] },
    jungle: { name: 'JUNGLE', dirt: '#6e4a2a', top: '#2f9a3a', mud: '#4a3a2a', rock: '#56625c', water: '#3aa08a', foam: '#b0f0d8', topD: 4, amp: 0.9, waterP: 1, mudN: 9, bumpy: true, weather: ['clear', 'rain', 'rain', 'storm'] },
    mountain: { name: 'MOUNTAINS', dirt: '#857a6c', top: '#e8eef6', mud: '#5c544c', rock: '#7a8090', water: '#4f9fe0', foam: '#d8f0ff', topD: 3, amp: 1.5, waterP: 0.5, mudN: 1, rocky: true, peaks: true, rim: '#e8eef6', weather: ['clear', 'snow', 'storm'] },
    mars: { name: 'MARS', dirt: '#c8663a', top: '#e08a4a', mud: '#8a4a30', rock: '#7a3a2a', water: '#3f8fdc', foam: '#bfe6ff', topD: 2, amp: 0.9, waterP: 0, mudN: 0, noRock: true, craters: 5, grav: 0.4, sky: 'mars', nightSky: 'marsnight', meteors: true, ufos: true, dust: true, weather: ['clear', 'dust', 'meteor'] },
    moon: { name: 'THE MOON', dirt: '#9a9aa6', top: '#c8c8d2', mud: '#6a6a74', rock: '#52525e', water: '#3f8fdc', foam: '#bfe6ff', topD: 3, amp: 0.6, waterP: 0, mudN: 0, soft: 2, craters: 9, grav: 0.17, sky: 'space', weather: ['clear', 'clear', 'meteor'] },
    beach: { name: 'BEACH', dirt: '#e6cf8a', top: '#f6e8b0', mud: '#b8a070', rock: '#8a7f70', water: '#3fb8dc', foam: '#e8fbff', topD: 2, amp: 0.5, waterP: 1, sea: true, mudN: 0, soft: 1, times: ['day', 'day', 'dawn', 'dusk'], weather: ['clear', 'clear', 'rain'] },
    desert: { name: 'DESERT', dirt: '#d8a85a', top: '#ecc878', mud: '#a07a48', rock: '#a8643e', water: '#3f8fdc', foam: '#bfe6ff', topD: 3, amp: 0.7, waterP: 0, mudN: 0, dust: true, mesa: true, times: ['day', 'dusk', 'night', 'dawn'], weather: ['clear', 'dust', 'dust'] },
    // firm: the ground holds its shape (overhangs, holes) and comes away in lumps that stick where they land
    cheese: { name: 'SWISS CHEESE', dirt: '#f0c23c', top: '#f9e08a', mud: '#c89a30', rock: '#eef0f6', water: '#3f8fdc', foam: '#bfe6ff', topD: 2, amp: 0.8, waterP: 0, mudN: 0, firm: true, holes: true, smooth: true, plate: true, pile: true, sky: 'cheese', times: ['day'], weather: ['clear'] },
    jello: { name: 'JELLO BOWL', dirt: '#e0364a', top: '#ff8a96', mud: '#8a2230', rock: '#eef0f6', water: '#3f8fdc', foam: '#bfe6ff', topD: 3, amp: 0.4, waterP: 0, mudN: 0, firm: true, jello: true, bowl: true, smooth: true, alpha: 218, sky: 'jello', times: ['day'], weather: ['clear'],
      flavors: [['#e0364a', '#ff8a96'], ['#5ccc3a', '#b6f58a'], ['#f08a2a', '#ffc47a'], ['#8a4ad0', '#c8a0f8'], ['#2a9ae0', '#8ad4ff']] },
    // a back yard seen from tank height: ordinary dirt and turf, with lawn grass and an ant towering behind
    yard: { name: 'BACK YARD', dirt: '#8a5a34', top: '#7ad04e', mud: '#5e4a3a', rock: '#8a8478', water: '#3f8fdc', foam: '#bfe6ff', topD: 3, amp: 0.8, waterP: 0.5, mudN: 3, sky: 'yard', times: ['day'], weather: ['clear'] },
    // a station in low orbit: every panel is bedrock, laid in terraces and ramps
    station: { name: 'STATION', dirt: '#7a7f8a', top: '#b4bac6', mud: '#5a5e68', rock: '#8a909c', water: '#3f8fdc', foam: '#bfe6ff', topD: 0, amp: 0.8, waterP: 0, mudN: 0, station: true, grav: 0.6, sky: 'orbit', weather: ['clear', 'clear', 'meteor'] },
    // a city block: towers stand until something takes the floors out from under them, then they come down as rubble
    city: { name: 'CITY', dirt: '#8a8f9a', top: '#c8ccd4', mud: '#5a5e68', rock: '#5c606c', water: '#3f8fdc', foam: '#bfe6ff', topD: 2, amp: 0.25, waterP: 0, mudN: 0, city: true, smooth: true, scene: 'city', times: ['day', 'dusk', 'dusk', 'night', 'dawn'], weather: ['clear', 'clear', 'clear', 'rain', 'storm'] },
    rainy: { name: 'RAINY', like: 'grass', weather: ['rain'] },
    thunder: { name: 'THUNDERSTORM', like: 'grass', weather: ['storm'] }
  };
  ['rainy', 'thunder'].forEach(function (k) { const b = BIOMES[k], g = BIOMES[b.like]; for (const f in g) if (!(f in b)) b[f] = g[f]; });
  const BIOME_ROLL = ['grass', 'grass', 'snow', 'jungle', 'mountain', 'mars', 'moon', 'beach', 'desert', 'cheese', 'jello', 'yard', 'station', 'city'].filter(function (k) { return optOk('biome', k); });
  const WEATHER = { clear: '', rain: 'RAIN', storm: 'THUNDERSTORM', snow: 'SNOWFALL', dust: 'DUST STORM', meteor: 'METEOR STORM' };
  const SKY = {
    dusk: { bands: ['#171c40', '#232552', '#3a2c66', '#5b3674', '#86417a', '#b55372', '#de7062', '#f39a5c', '#fbc670', '#fde3a0'], hills: [['#6a3f78', '#7d4a80'], ['#3d2a5c', '#4a3168']], cloud: ['#f7c9b0', '#c98a9a', '#ffe9d0'], stars: 1, orb: { c: '#fff3c4', c2: '#ffd27a', halo: '#ffd9a0', x: 0.7, y: 0.5, r: 0.085 } },
    dawn: { bands: ['#2a3a6a', '#4a5a8e', '#8a7aa8', '#c890a8', '#f0a898', '#f8c090', '#fcd8a0', '#fdeab8'], hills: [['#7a6a98', '#9080a8'], ['#4a4a78', '#5a5a88']], cloud: ['#ffe0d0', '#e8a8b0', '#fff4e8'], stars: 0.3, orb: { c: '#fff8d8', c2: '#ffe0a0', halo: '#ffe8c0', x: 0.24, y: 0.6, r: 0.07 } },
    day: { bands: ['#2f6fd0', '#3f80dc', '#5494e6', '#6ea8ee', '#8cbef4', '#aad2f8', '#c6e2fa', '#dceefc'], hills: [['#7aa0c8', '#8cb0d4'], ['#4f7fa8', '#5f8fb8']], cloud: ['#ffffff', '#c8d8ec', '#ffffff'], stars: 0, orb: { c: '#fffbe0', c2: '#fff3a8', halo: '#fff7c8', x: 0.78, y: 0.16, r: 0.055 } },
    night: { bands: ['#04051a', '#070a24', '#0b102e', '#101838', '#162042', '#1c2a4c'], hills: [['#18223e', '#202c4a'], ['#0e1428', '#141c34']], cloud: ['#2a3450', '#1a2238', '#3a4664'], stars: 2.6, orb: { c: '#e8ecf4', c2: '#c8d0dc', halo: '#3a4a6a', x: 0.3, y: 0.2, r: 0.055, moon: true } },
    storm: { bands: ['#14161f', '#1e222e', '#2a303c', '#363e4a', '#444c58', '#525a66'], hills: [['#3a4250', '#444c5a'], ['#262c38', '#2e3442']], cloud: ['#4a5262', '#343a48', '#5a6272'], stars: 0, clouds: 11 },
    mars: { bands: ['#3a2030', '#5a3038', '#8a4a40', '#b06a4a', '#cc8656', '#e0a066', '#eeb87a', '#f4cc90'], hills: [['#a8603e', '#b87048'], ['#7a3e2c', '#8a4a34']], cloud: null, stars: 0.5, orb: { c: '#fff4e8', c2: '#ffe8d0', halo: '#f0c8a0', x: 0.66, y: 0.3, r: 0.032 } },
    marsnight: { bands: ['#07050c', '#0e0a14', '#170f1c', '#221524', '#2e1c2a', '#3a2430'], hills: [['#3a2028', '#462830'], ['#22121a', '#2c1820']], cloud: null, stars: 2.8, dots: [[0.3, 0.22, 2, '#d8c8b8'], [0.58, 0.13, 1, '#e8dcd0']] },   // no big moon: Phobos and Deimos are specks
    cheese: { bands: ['#5d7f72', '#668a7b', '#709585', '#7a9f8e', '#84a896', '#8eb09e'], hills: [['#6b4a32', '#8a6444'], ['#a8484e', '#c8686a']], scene: 'room', cloud: null, stars: 0 },   // indoors: wallpaper, not sky
    jello: { bands: ['#e6eff4', '#dde8ef', '#d3e1ea', '#c9dae5', '#bfd3df', '#b5ccd9'], hills: [['#a8e8c8', '#d0f8e4'], ['#f0b0d8', '#f8d0e8']], scene: 'fridge', cloud: null, stars: 0 },   // inside the fridge
    yard: { bands: ['#3f86dc', '#5a9ae6', '#78b0ee', '#98c6f4', '#b8daf8', '#d4eaf6', '#e4f2e0', '#eaf4c8'], hills: [['#8cc878', '#a8dc90'], ['#3f8a3a', '#5aae4c']], scene: 'yard', cloud: ['#ffffff', '#c8d8ec', '#ffffff'], stars: 0, orb: { c: '#fffbe0', c2: '#fff3a8', halo: '#fff7c8', x: 0.16, y: 0.14, r: 0.06 } },
    orbit: { bands: ['#000004', '#010108', '#03030c', '#05050f'], hills: [['#3c404a', '#5a606c'], ['#22252c', '#3c404a']], scene: 'orbit', limb: true, cloud: null, stars: 3.6 },
    space: { bands: ['#000004', '#010108', '#03030c', '#05050f'], hills: [['#5a5a66', '#6c6c78'], ['#3a3a44', '#4a4a54']], cloud: null, stars: 3.6, orb: { c: '#3f8fdc', c2: '#5cb850', halo: '#16284a', x: 0.72, y: 0.24, r: 0.08, earth: true } }
  };
  let ENV = { key: 'grass', b: BIOMES.grass, time: 'dusk', weather: 'clear', sky: 'dusk' };
  function shadeHex(hex, k) { const n = parseInt(hex.slice(1), 16), f = function (v) { return ('0' + Math.max(0, Math.min(255, Math.round(v * k))).toString(16)).slice(-2); }; return '#' + f(n >> 16) + f(n >> 8 & 255) + f(n & 255); }

  // palette: PAL[cell byte] -> ABGR, rebuilt for each biome
  const PAL = new Uint32Array(64); let WSURF = 0;
  function buildPal(B) {
    for (let s = 0; s < 8; s++) {
      PAL[DIRT | s << 3] = PAL[LOOSE | s << 3] = abgr(s === 6 ? B.top : s === 7 ? shadeHex(B.dirt, B.firm ? 0.45 : 0.3) : shadeHex(B.dirt, 1 - s * (B.holes ? 0.05 : 0.085)), B.alpha);
      PAL[MUD | s << 3] = B.jello ? abgr(s === 7 ? '#120c0a' : ['#2b1c18', '#1d1311', '#3a2822', '#f2ead8'][s % 4]) : abgr(s === 7 ? shadeHex(B.mud, 0.45) : shadeHex(B.mud, 1 - (s % 4) * 0.07));   // in the Jello Bowl mud is COOKIES AND CREAM: dark biscuit crumb, one grain in four a fleck of cream
      PAL[ROCK | s << 3] = abgr(s === 7 ? shadeHex(B.rock, 0.42) : shadeHex(B.rock, 1 - (s % 5) * 0.09 + (s === 5 ? 0.12 : 0)));
      if (B.city) PAL[DIRT | s << 3] = PAL[LOOSE | s << 3] = abgr(['#9aa0ac', '#4a4e58', '#a8584a', '#8a4638', '#2c3850', '#ffd97a', '#c8ccd4', '#2a2a30'][s]);   // concrete, asphalt, brick, mortar, glass, a lit window, roof, char
      if (B.pile && s >= 2 && s <= 4) PAL[ROCK | s << 3] = abgr(['#8a5a34', '#6e4526', '#a8743f'][s - 2]);   // the table under the plate: wood, its grain, and the lit edge
      if (B.station && s === 6) PAL[ROCK | s << 3] = abgr('#ffe27a');   // a lit port
      PAL[WATER | s << 3] = abgr(s & 1 ? shadeHex(B.water, 0.94) : B.water, 190);
      PAL[FIRE | s << 3] = abgr(['#7a2430', '#a83232', '#d8483e', '#e8603a', '#ff9a3c', '#ffb04a', '#ffe27a', '#fff3c4'][s]);
      PAL[GOO | s << 3] = B.jello ? abgr(shadeHex(B.top, 0.9 - (s % 4) * 0.06), 200) : B.holes ? abgr(MOLTEN[s]) : abgr(B.mud);   // runny jello, paler than the set kind; molten cheese (made to shimmer in gooFrame)
    }
    WSURF = abgr(B.foam, 235);
  }
  buildPal(BIOMES.grass);

  // ---------- canvas and layout ----------
  const cv = document.getElementById('ffe-canvas'), fgx = cv.getContext('2d'), bgc = document.getElementById('ffe-bg'), bgx = bgc.getContext('2d');
  let cx = fgx;                                                           // what is being drawn on: the field, or (inside inBg) the backdrop behind it
  const ZB = 1.5;                                                         // the frame the field is drawn in is this many screens each way; see the camera
  let SW = 0, SH = 0;                                                     // a screenful, in game pixels
  const tcv = document.createElement('canvas'), tctx = tcv.getContext('2d');
  let S = 1, VW = 0, VH = 0, DPR = 1, img = null, buf = null, lum = null, lumUsed = false;
  let sky = null, hills = [], clouds = [];
  let camX = 0, camY = 0, camXi = 0, camYi = 0, shake = 0;

  let laidW = 0, laidH = 0;                                               // the window as it was when last laid out
  // Phones do not always say when the window has changed (coming back from another app, the bars sliding, a turn of the screen that
  // reports its size late), and a layout made for the wrong size leaves everything drawn too small. So every frame checks.
  function layoutCheck() { if (window.innerWidth !== laidW || window.innerHeight !== laidH || (window.devicePixelRatio || 1) !== DPR) layout(); }
  function layout() {
    DPR = window.devicePixelRatio || 1; laidW = window.innerWidth; laidH = window.innerHeight;
    const devW = Math.max(1, Math.round(window.innerWidth * DPR)), devH = Math.max(1, Math.round(window.innerHeight * DPR));
    S = Math.max(1, Math.round(devW / 680));          // whole device pixels per game pixel, about 680 across
    SW = Math.ceil(devW / S); SH = Math.ceil(devH / S); VW = Math.ceil(SW * ZB); VH = Math.ceil(SH * ZB);
    cv.width = VW; cv.height = VH; cv.style.width = (VW * S / DPR) + 'px'; cv.style.height = (VH * S / DPR) + 'px';
    bgc.width = SW; bgc.height = SH; bgc.style.width = (SW * S / DPR) + 'px'; bgc.style.height = (SH * S / DPR) + 'px'; bgx.imageSmoothingEnabled = false;
    tcv.width = VW; tcv.height = VH; img = tctx.createImageData(VW, VH); buf = new Uint32Array(img.data.buffer); lum = new Uint8Array(VW * VH); lumUsed = false;
    cx.imageSmoothingEnabled = false;
    document.documentElement.style.setProperty('--hud', clamp(window.innerWidth / 640, 1, 2).toFixed(3));   // the HUD grows with the screen: up to double on a desktop, as much as fits on a phone
    inBg(buildBackdrop); snapCam();
  }
  // the backdrop is laid out for a screenful and drawn on its own canvas: for as long as fn runs, VW, VH, cx and the camera mean the backdrop's
  function inBg(fn) {
    const a = VW, b = VH, x0 = camX, y0 = camY; camX = vx + (a / zEff - SW) / 2; camY = vy + b / zEff - SH; VW = SW; VH = SH; cx = bgx;
    try { fn(); } finally { VW = a; VH = b; camX = x0; camY = y0; cx = fgx; }
  }

  // ---------- backdrop: a dithered sky for the time of day, sun or moon, two ranges of hills, drifting clouds ----------
  // the Earth, seen from the Moon: a lit sphere with oceans, continents, ice caps, cloud and a night side
  function vnoise(x, y) {
    const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi, h = function (a, b) { const n = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return n - Math.floor(n); };
    const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
    return (h(xi, yi) * (1 - sx) + h(xi + 1, yi) * sx) * (1 - sy) + (h(xi, yi + 1) * (1 - sx) + h(xi + 1, yi + 1) * sx) * sy;
  }
  function fbm(x, y) { return vnoise(x, y) * 0.55 + vnoise(x * 2.1 + 7, y * 2.1 + 3) * 0.3 + vnoise(x * 4.3 + 13, y * 4.3 + 9) * 0.15; }
  function earthPixel(nx, ny, px, py, zoom) {
    const z = Math.sqrt(Math.max(0, 1 - nx * nx - ny * ny)), lit = -nx * 0.55 - ny * 0.45 + z * 0.7;   // sun from the upper left
    const lon = (Math.atan2(nx, z) * 1.25 + 0.9) * (zoom || 1), lat = Math.asin(clamp(ny, -1, 1)) * (zoom || 1), dith = (px + py) & 1;
    const land = fbm(lon * 1.9 + 2.3, lat * 1.9 + 5.1), cloud = fbm(lon * 2.6 + 11, lat * 4.4 + 2), ice = Math.abs(ny) > 0.84 - vnoise(lon * 3, 1) * 0.1;
    if (lit < -0.04 || (lit < 0.06 && dith)) return land > 0.56 && !ice && vnoise(px * 0.9, py * 0.9) > 0.82 ? '#ffd27a' : '#070d20';   // night side, with a few city lights
    let col;
    if (ice) col = '#f4f8ff';
    else if (land > 0.56) col = Math.abs(lat) < 0.42 && fbm(lon * 3 + 1, lat * 3) > 0.52 ? (land > 0.66 ? '#b89a5a' : '#cdb26e') : land > 0.68 ? '#2f7a3c' : '#4a9a48';
    else col = land > 0.52 ? '#57b4e6' : lit > 0.62 ? '#3f8fdc' : '#2a6cc4';
    if (cloud > 0.6 && (cloud > 0.66 || dith)) col = lit > 0.3 ? '#ffffff' : '#c8d4e8';
    if (lit < 0.24 && !dith) col = shadeHex(col, 0.55);                   // dusk band toward the terminator
    return col;
  }
  // hand-drawn backdrop layers for biomes where rolling hills would be wrong
  function pxEll(k, x0, y0, rx, ry, col) { k.fillStyle = col; for (let y = -ry; y <= ry; y++) { const w = Math.round(rx * Math.sqrt(Math.max(0, 1 - y * y / (ry * ry)))); k.fillRect(Math.round(x0 - w), Math.round(y0 + y), w * 2 + 1, 1); } }
  function pxLine(k, x0, y0, x1, y1, w, col) { k.fillStyle = col; const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)) | 0; for (let i = 0; i <= n; i++) { const t = n ? i / n : 0; k.fillRect(Math.round(x0 + (x1 - x0) * t - w / 2), Math.round(y0 + (y1 - y0) * t - w / 2), w, w); } }
  // the back yard, from tank height: put together from parts in art/yard/parts/ (see art/yard/BRIEF.md), scattered to fill whatever width there is.
  // Far layer: the picket fence, garden things looming, hazy grass. Near layer: lush grass, flowers, tufts. Between and over them, what moves
  const YARD = { far: ['grass-far-1', 'grass-far-2', 'grass-far-3', 'grass-far-4'], near: ['grass-near-1', 'grass-near-2', 'grass-near-3', 'grass-near-4', 'grass-near-5'], tuft: ['grass-tuft-1', 'grass-tuft-2', 'grass-tuft-3'],
    tall: ['daisy', 'dandelion-clock', 'tulip-red', 'dandelion-yellow', 'buttercup'], low: ['clover', 'mushroom', 'snail', 'buttercup', 'dandelion-yellow'], things: ['gnome', 'watering-can', 'ball', 'flowerpot'],
    anim: { ant: 8, butterfly: 4, bee: 2, ladybird: 2 }, one: ['fence', 'seed'] };
  let yardArt = null, yardDone = true, yardSpots = [], yardLeaf = null;
  const LEAF = [[122, 128], [130, 126], [140, 125], [150, 125], [158, 130], [165, 136]];   // the top edge of grass-near-2's arching blade, in that sprite's own pixels
  function yardLoad() {
    yardDone = false; if (yardArt) return;
    yardArt = {}; const add = function (n) { const im = artImg('art/yard/parts/' + n + '.png'); yardArt[n] = im; };
    YARD.far.concat(YARD.near, YARD.tuft, YARD.tall, YARD.low, YARD.things, YARD.one).forEach(add); for (const n in YARD.anim) for (let f = 0; f < YARD.anim[n]; f++) add(n + '-' + f);
  }
  function yardBase() { return Math.max(VH - 118, Math.min(VH - 40, 240)); }   // where the lawn starts. On a short screen it sits lower, so the fence's top stays in view
  function yardBuild() {                                                  // once the parts are in: paint both layers
    if (yardDone || !yardArt || hills.length < 2) return;
    for (const n in yardArt) if (!artIn(yardArt[n])) return;
    yardDone = true; yardSpots = [];
    const A = yardArt, far = hills[0].c.getContext('2d'), near = hills[1].c.getContext('2d'), hw = hills[0].c.width, r = rngOf(4177), base = yardBase();
    const put = function (k, n, x, y) { const im = A[n]; if (im && im.naturalWidth) k.drawImage(im, Math.round(x - im.width / 2), Math.round(y - im.height)); return im; }, pick = function (a) { return a[(r() * a.length) | 0]; };
    if (A.fence.naturalWidth) for (let x = -20; x < hw; x += A.fence.width) far.drawImage(A.fence, x, base - A.fence.height + 8);
    const th = YARD.things.slice().sort(function () { return r() - 0.5; });
    for (let x = 90 + r() * 80, n = 0; x < hw - 60; x += 250 + r() * 170, n++) put(far, th[n % th.length], x, base + 4);          // garden things, well spaced
    for (let x = 30 + r() * 60; x < hw; x += 120 + r() * 140) { const n = pick(YARD.tall), im = put(far, n, x, base + 6); if (im && n !== 'tulip-red') yardSpots.push([x, base + 6 - im.height + 18]); }   // tall flowers; bees call at their heads
    for (let x = -20 + r() * 40; x < hw + 40; x += 62 + r() * 58) put(far, pick(YARD.far), x, base + 10);
    near.fillStyle = '#2a7a22'; near.fillRect(0, base + 34, hw, VH);
    for (let x = 20 + r() * 80; x < hw; x += 110 + r() * 150) put(near, pick(YARD.low), x, base + 12);
    { const lx = Math.round(VW * 0.6) + 40, im = put(near, 'grass-near-2', lx, base + 22); yardLeaf = im ? [Math.round(lx - im.width / 2), base + 22 - im.height] : null; }   // one tuft with a big arching blade always stands here: the ladybird lives on it
    for (let x = -30 + r() * 60; x < hw + 60; x += 230 + r() * 170) { if (Math.abs(x - VW * 0.6 - 40) < 150) continue; put(near, pick(YARD.near), x, base + 22); }   // well apart, so the fight is not lost in the lawn
    for (let x = -10 + r() * 30; x < hw + 40; x += 58 + r() * 50) put(near, pick(YARD.tuft), x, base + 26);
    for (let y = base + 26; y < VH + 40; y += 26) for (let x = -20 + r() * 40; x < hw + 40; x += 50 + r() * 40) put(near, pick(YARD.tuft), x, y + 30);   // undergrowth, down to the bottom of the layer
    far.fillStyle = '#3f8a4a'; far.fillRect(0, base + 4, hw, VH); for (let y = base + 30; y < VH + 60; y += 34) for (let x = -20 + r() * 40; x < hw + 40; x += 70 + r() * 50) put(far, pick(YARD.far), x, y + 40);
    far.globalCompositeOperation = 'source-atop'; far.fillStyle = 'rgba(160,205,240,0.30)'; far.fillRect(0, 0, hw, VH); far.globalCompositeOperation = 'source-over';   // a little haze pushes the far layer back
  }
  function yardFrame(n, f) { const im = yardArt && yardArt[n + '-' + f]; return im && im.complete && im.naturalWidth ? im : null; }
  function flip(im, x, y, left) { if (!left) cx.drawImage(im, Math.round(x), Math.round(y)); else { cx.save(); cx.translate(Math.round(x) + im.width, Math.round(y)); cx.scale(-1, 1); cx.drawImage(im, 0, 0); cx.restore(); } }   // sprites face right
  function drawYard(li, ox, oy) {                                         // what moves, drawn after layer li
    if (!yardArt || !yardDone) return;
    const base = yardBase();
    if (li === 0) {
      const walk = time * 9 + VW * 0.45 + 280, aspan = VW + 620, ax = aspan - (walk % aspan) - 300, am = yardFrame('ant', ((walk * 0.42) | 0) % 8);   // the ant, strolling left between the far grass and the near
      if (am) cx.drawImage(am, Math.round(ax - clamp(camX * 0.2 + 40, 0, 260)), Math.round(base + 8 - am.height - (camY - (H - VH)) * 0.2));
    } else {
      if (yardLeaf) {                                                      // the ladybird, pottering to and fro along its blade, tilted to the slope under it
        const u = 0.5 - 0.5 * Math.cos(time * 0.22), going = Math.sin(time * 0.22) > 0, f = u * (LEAF.length - 1), k = Math.min(LEAF.length - 2, f | 0), q = f - k, A0 = LEAF[k], A1 = LEAF[k + 1];
        const moving = Math.abs(Math.sin(time * 0.22)) > 0.25, lb = yardFrame('ladybird', moving ? (time * 5 | 0) & 1 : 0);
        if (lb) { cx.save(); cx.translate(Math.round(ox + yardLeaf[0] + A0[0] + (A1[0] - A0[0]) * q), Math.round(oy + yardLeaf[1] + A0[1] + (A1[1] - A0[1]) * q) + 1); cx.rotate(Math.atan2(A1[1] - A0[1], A1[0] - A0[0])); if (!going) cx.scale(-1, 1); cx.drawImage(lb, -13, -lb.height); cx.restore(); }
      }
      const bt = time * 0.11, bdir = Math.cos(bt * 2 * Math.PI) < 0, bx = (0.5 - 0.5 * Math.sin(bt * 2 * Math.PI)) * (VW + 120) - 60, by = base - 250 + Math.sin(time * 1.7) * 26 + Math.sin(time * 5.3) * 7, bf = yardFrame('butterfly', (time * 9 | 0) % 4);   // a butterfly, back and forth above the grass
      if (bf) flip(bf, bx, oy + by, bdir);
      for (let q = 0; q < 2 && yardSpots.length; q++) {                   // two bees, each working round a flower and moving on
        const sp = yardSpots[((time / 9 + q * 3.5) | 0) % yardSpots.length], ph = time * (1.9 + q * 0.4) + q * 2, x = hills[0] ? sp[0] - Math.round(clamp(camX * 0.12 + 40, 0, 260)) + Math.cos(ph) * 22 : 0, y = sp[1] + Math.sin(ph * 1.6) * 12, bee = yardFrame('bee', (time * 20 | 0) & 1);
        if (bee) flip(bee, x - 17, oy + y - 13, Math.sin(ph) > 0);
      }
      const sd = yardArt.seed;                                             // dandelion seeds on the wind
      if (sd && sd.naturalWidth) for (let q = 0; q < 6; q++) { const sp = (wind >= 0 ? 1 : -1) * (7 + Math.abs(wind) * 0.5 + q), sw = VW + 60, sx = (((q * 173 + time * sp) % sw) + sw) % sw - 30, sy = (q * 67 + time * (2 + q % 3)) % Math.max(60, base - 150) + 20 + Math.sin(time * 0.9 + q) * 8; cx.drawImage(sd, Math.round(sx), Math.round(sy)); }
    }
  }
  // the cheese board's room: a papered wall with a grandfather clock, and granny asleep in her recliner. The clock and granny
  // are sprite frames from art/cheese/ (see BRIEF.md there), loaded the first time the room is built; ROOM says where they go
  let ROOM = null, roomWas = { tick: -1, snore: -1, squeak: -1 }, roomArt = null;
  function roomLoad() {
    if (roomArt) return;
    roomArt = {};
    [['granny', 4], ['clock', 8]].forEach(function (a) { roomArt[a[0]] = []; for (let n = 0; n < a[1]; n++) { const im = artImg('art/cheese/' + a[0] + '-' + n + '.png'); roomArt[a[0]].push(im); } });
  }
  function roomFrame(name, n) { const im = roomArt && roomArt[name][n]; return im && im.complete && im.naturalWidth ? im : null; }
  function drawRoom(li, ox, oy) {                                         // what moves, drawn over layer li at that layer's scroll offset
    if (!ROOM) return;
    const live = ambSet === 'cheese';                                     // sounds only while a round's ambience is running
    if (li === 0) {                                                       // the clock: the pendulum crosses once a second, a tick at each end
      const c = ROOM.clock, n = Math.floor(time), im = roomFrame('clock', Math.round((time % 2) * 4) % 8);
      if (im) cx.drawImage(im, ox + c.x, oy + c.y);
      if (n !== roomWas.tick) { if (live && roomWas.tick >= 0) snd('roomclock'); roomWas.tick = n; }
    } else {                                                              // granny: a breath to each snore, and the Zs drift off
      const g = ROOM.gran, P = 4.4, n = Math.floor(time / P), p = time / P - n, im = roomFrame('granny', p < 0.15 ? 1 : p < 0.42 ? 2 : p < 0.58 ? 3 : 0);
      if (n !== roomWas.snore) { if (live && roomWas.snore >= 0) snd('snore'); roomWas.snore = n; }
      const X = ox + g.x, Y = oy + g.y;
      if (im) cx.drawImage(im, X, Y);
      for (let i = 0; i < 3; i++) {
        const q = (p + i * 0.3) % 1, zx = Math.round(X + 92 + q * 40 + Math.sin(q * 7 + i) * 3), zy = Math.round(Y + 36 - q * 50), z = 4 + Math.round(q * 5);
        if (q > 0.9) continue;
        cx.fillStyle = q > 0.7 ? '#b8c8c0' : '#f4f0e0'; cx.fillRect(zx, zy, z, 1); cx.fillRect(zx, zy + z - 1, z, 1); for (let d = 0; d < z; d++) cx.fillRect(zx + z - 1 - d, zy + d, 1, 1);
      }
    }
  }
  function drawMouse() {                                                  // on the table behind the plate: he edges out past the end of the cheese, has a look, squeaks and goes
    const T = 17, t = time % T, out = t < 1 ? t : t < 6.5 ? 1 : t < 7.5 ? 7.5 - t : 0, n = Math.floor(time / T) * 2 + (t > 4.2 ? 1 : 0);
    if (t > 2 && n !== roomWas.squeak) { if (ambSet === 'cheese' && roomWas.squeak >= 0) snd('squeak'); roomWas.squeak = n; roomWas.sqT = time; }
    if (!out) return;
    const tw = time - (roomWas.sqT || -9) < 0.5 ? Math.round(Math.sin(time * 40)) : 0;        // ears and whiskers quiver when he squeaks
    const x = Math.round(-30 + out * out * (3 - 2 * out) * 52) - camXi, y = H - FLOOR - 76 - camYi, k = cx;
    const dk = '#6e6e7c', md = '#9a9aa8', lt = '#b8b8c4', pk = '#f0a8b0';
    pxEll(k, x - 30, y + 40, 30, 44, md); pxEll(k, x - 36, y + 22, 18, 16, lt); pxEll(k, x - 8, y + 44, 12, 22, lt);   // up on his hind legs, mostly out of sight
    pxEll(k, x - 9, y - 13 + tw, 10, 11, dk); pxEll(k, x - 9, y - 13 + tw, 6, 7, pk);                       // far ear
    pxEll(k, x, y, 16, 13, md); pxEll(k, x - 2, y - 5, 10, 5, lt);                                          // head
    pxEll(k, x + 14, y + 4, 9, 7, md); pxEll(k, x + 13, y + 1, 5, 3, lt); pxEll(k, x + 23, y + 4, 2, 2, pk); // snout and nose
    pxEll(k, x - 16, y - 9 - tw, 11, 12, md); pxEll(k, x - 16, y - 9 - tw, 7, 8, pk);                       // near ear
    pxEll(k, x + 6, y - 3, 3, 3, '#141226'); k.fillStyle = '#ffffff'; k.fillRect(x + 6, y - 5, 1, 1);
    pxLine(k, x + 18, y + 6, x + 32, y + 3 + tw, 1, '#e8e8f0'); pxLine(k, x + 18, y + 7, x + 31, y + 9 - tw, 1, '#e8e8f0'); pxLine(k, x + 17, y + 8, x + 27, y + 14, 1, '#e8e8f0');
    pxLine(k, x - 4, y + 22, x + 8, y + 26, 4, md); pxEll(k, x + 10, y + 26, 4, 3, pk);                       // a paw, held up
  }
  // inside the fridge (the jello's backdrop), put together from parts in art/jello/parts/ to fit whatever shape the screen is: the wall tiles, rails and
  // shelves run to any size, and the groceries are dealt out along as many shelves as there is room for. The big things round the bowl go on the nearer layer
  const FRIDGE_SMALL = ['eggs', 'pickles', 'ketchup', 'mustard', 'fruit-bowl', 'oj-carton', 'yoghurts', 'butter-dish', 'jam-red', 'jam-purple', 'can-red', 'can-blue', 'can-green', 'cheese-wedge', 'lettuce', 'soda-bottle-small', 'mayo-jar', 'cake-slice'];
  const FRIDGE_LEFT = ['milk', 'leftovers', 'juice-jug', 'wine-bottle'], FRIDGE_RIGHT = ['pineapple', 'beer', 'cola', 'watermelon'];   // from the wall inward
  let fridgeArt = null, fridgeDone = true;
  function fridgeLoad() {
    fridgeDone = false; if (fridgeArt) return;
    fridgeArt = {}; ['wall', 'shelf', 'rail', 'lamp', 'glow'].concat(FRIDGE_SMALL, FRIDGE_LEFT, FRIDGE_RIGHT).forEach(function (n) { const im = artImg('art/jello/parts/' + n + '.png'); fridgeArt[n] = im; });
  }
  function fridgeBuild() {                                                // once the parts are in: paint both layers. Layer x = screen x + 40 when the camera is at rest
    if (fridgeDone || !fridgeArt || hills.length < 2) return;
    for (const n in fridgeArt) if (!artIn(fridgeArt[n])) return;
    fridgeDone = true;
    const A = fridgeArt, far = hills[0].c.getContext('2d'), near = hills[1].c.getContext('2d'), hw = hills[0].c.width, ok = function (n) { return A[n].naturalWidth > 0; };
    const L = 44, R = VW + 36, floor = VH - 30 - Math.round(clamp((VH - 290) * 0.6, 0, 54)), y1 = Math.max(96, floor - 162);   // the lit width; where the big things stand; the lowest glass shelf
    if (ok('wall')) for (let y = 0; y < VH; y += 64) for (let x = 0; x < hw; x += 64) far.drawImage(A.wall, x, y);
    if (ok('glow')) far.drawImage(A.glow, Math.round(40 + VW / 2 - A.glow.width / 2), 0);
    if (ok('lamp')) far.drawImage(A.lamp, Math.round(40 + VW / 2 - A.lamp.width / 2), 2);
    if (ok('rail')) for (let y = 0; y < VH; y += 32) { far.drawImage(A.rail, L, y); far.drawImage(A.rail, R - 12, y); }
    let next = 0;
    for (let ys = y1; ys >= 96; ys -= 104) {                               // shelves, from the one just above the bowl upward
      const row = []; let used = 0;
      for (let tries = 0; tries < FRIDGE_SMALL.length; tries++) {
        const n = FRIDGE_SMALL[next % FRIDGE_SMALL.length]; if (!ok(n)) { next++; continue; }
        if (used + A[n].width + 10 > R - L - 36) break;
        row.push(A[n]); used += A[n].width + 10; next++;
      }
      const gap = row.length > 1 ? (R - L - 36 - (used - row.length * 10)) / (row.length - 1) : 0; let x = L + 18;
      row.forEach(function (im) { far.drawImage(im, Math.round(x), ys - im.height); x += im.width + gap; });
      if (ok('shelf')) for (let sx = 0; sx < hw; sx += 64) far.drawImage(A.shelf, sx, ys - 2);
    }
    if (ok('shelf')) for (let sx = 0; sx < hw; sx += 64) near.drawImage(A.shelf, sx, floor - 2);                         // and the shelf the bowl and the big things stand on
    const room = floor - y1 - 12, side = (R - L) * 0.38;                 // what fits under the bottom shelf, and how far in from each wall the big things may come
    [[FRIDGE_LEFT, 1], [FRIDGE_RIGHT, -1]].forEach(function (S) {
      let x = S[1] > 0 ? L + 14 : R - 14, used = 0;
      S[0].forEach(function (n) {
        const im = A[n]; if (!ok(n) || im.height > room + 4 || used + im.width > side) return;
        near.drawImage(im, Math.round(S[1] > 0 ? x : x - im.width), floor - im.height); x += S[1] * (im.width + 8); used += im.width + 8;
      });
    });
  }
  // ---------- backdrop kits: the land behind the fight, painted as three distant ranges (art/<biome>/parts/far, mid, near .png: strips that
  // tile to any width), with a few tiny landmarks stood on them and some sky traffic. Biomes with strips: false keep their drawn skyline
  // rules: [layer (0 far, 1 mid, 2 near), names, shortest gap, spread, sink below the skyline, options]. options: f = frames (name-0..), fps; flat = only on level ground;
  // on = 'land' or 'water': on a panorama, stand it only where the painting is that (a lighthouse on the shore, a boat on the sea).
  // A 'visit' mover is something close to the camera that drifts through a top corner of the screen every so often (every, dur in seconds), left and right by turns.
  // movers: { n, f, fps, k: 'fly' | 'ground' | 'drift' | 'cable' | 'visit', c: how many, s: speed, y: [from, to] share of the sky, l: layer, night / day, wind, left }
  const KITS = {
    grass: { rules: [[2, ['landmark-farm', 'landmark-church'], 330, 340, 7], [2, ['landmark-windmill'], 460, 420, 6, { f: 4, fps: 5 }]],
      movers: [{ n: 'bird', f: 4, fps: 9, k: 'fly', c: 4, s: 26, y: [0.08, 0.3], day: 1 }] },
    beach: { rules: [[1, ['landmark-sailboat'], 280, 320, 18, { f: 2, fps: 1.2, on: 'water' }], [2, ['landmark-lighthouse'], 640, 420, 4, { f: 2, fps: 0.7, on: 'land' }], [2, ['landmark-huts'], 520, 420, 5, { on: 'land' }]],
      movers: [{ n: 'gull', f: 4, fps: 8, k: 'fly', c: 4, s: 22, y: [0.08, 0.32] }] },
    jungle: { rules: [[2, ['landmark-temple'], 560, 460, 8]],
      movers: [{ n: 'parrot', f: 4, fps: 9, k: 'fly', c: 3, s: 30, y: [0.1, 0.34], day: 1 }, { n: 'firefly', k: 'drift', c: 14, s: 5, y: [0.4, 0.7], night: 1 }] },
    desert: { rules: [[2, ['landmark-wagon', 'landmark-ranch'], 440, 420, 4], [2, ['landmark-windpump'], 620, 500, 4, { f: 4, fps: 6 }]],
      movers: [{ n: 'vulture', f: 4, fps: 5, k: 'fly', c: 2, s: 14, y: [0.06, 0.22], day: 1 }] },   // the tumbleweeds blow along the battlefield itself now (16c-tumbleweeds.js)
    snow: { rules: [[2, ['landmark-church-snow', 'landmark-igloo'], 460, 420, 5], [2, ['landmark-cabin'], 540, 420, 5, { f: 3, fps: 3 }]],
      movers: [{ n: 'snow-bird', f: 4, fps: 9, k: 'fly', c: 3, s: 24, y: [0.1, 0.32], day: 1 }] },
    mountain: { rules: [[2, ['landmark-chalet'], 520, 420, 5], [1, ['landmark-summit-cross'], 700, 500, 1]],
      movers: [{ n: 'eagle', f: 4, fps: 5, k: 'fly', c: 2, s: 18, y: [0.06, 0.24], day: 1 }, { n: 'landmark-gondola', k: 'cable', c: 2, s: 7, l: 2 }] },
    mars: { rules: [[2, ['landmark-outpost'], 560, 420, 4, { f: 2, fps: 1 }], [2, ['landmark-rover', 'landmark-dish'], 440, 420, 3]],
      movers: [{ n: 'dust-devil', f: 4, fps: 8, k: 'ground', c: 1, s: 10, l: 2, wind: 1 }, { n: 'satellite', k: 'fly', c: 1, s: 16, y: [0.06, 0.1] }] },
    moon: { rules: [[2, ['landmark-lander', 'landmark-flag'], 500, 420, 3], [2, ['landmark-buggy'], 620, 500, 3]],
      movers: [{ n: 'astronaut', f: 4, fps: 3, k: 'ground', c: 1, s: 4, l: 2 }, { n: 'satellite-moon', k: 'fly', c: 1, s: 14, y: [0.08, 0.14] }, { n: 'comet', v: 4, k: 'fly', c: 1, s: 130, y: [0.04, 0.3] }] },
    city: { strips: false, movers: [{ n: 'blimp', k: 'fly', c: 1, s: 6, y: [0.1, 0.16] }, { n: 'helicopter', f: 2, fps: 14, k: 'fly', c: 1, s: 34, y: [0.14, 0.3] }, { n: 'pigeon', f: 4, fps: 10, k: 'fly', c: 4, s: 28, y: [0.2, 0.42], day: 1 }, { n: 'plane', k: 'fly', c: 1, s: 50, y: [0.05, 0.1] }] },
    station: { strips: false, movers: [{ n: 'shuttle-fly', k: 'fly', c: 1, s: 30, y: [0.12, 0.3] }, { n: 'astronaut-eva', f: 2, fps: 1, k: 'fly', c: 1, s: 4, y: [0.3, 0.4] }, { n: 'cargo-drone', f: 2, fps: 6, k: 'fly', c: 2, s: 18, y: [0.2, 0.44] }, { n: 'comet', v: 4, k: 'fly', c: 1, s: 120, y: [0.03, 0.2] }, { n: 'astronaut-close-0', k: 'visit', every: 58, dur: 30 }] }
  };
  const STRIPS = ['far', 'mid', 'near'], STRIP_PAR = [0.07, 0.15, 0.25];
  // Better than the strips, where a biome has them: two wide panoramas (art/<biome>/pano/far.png and near.png, see
  // art/_kits/BRIEF-panoramas.md), neither tiled. A screen's width of each is shown, from a place picked afresh each round, the near
  // one in front and painted right down to the bottom of the screen; they slide apart a little as the view moves.
  const PANOS = ['far', 'near'], PANO_PAR = [0.07, 0.2], PANO_LIFT = [40, 0];
  const kitArt = {}; let kit = null, kitDone = true, kitAnims = [];
  function kitKey() { return ENV.b.like || ENV.key; }
  function kitLoad() {                                                    // called whenever the backdrop is rebuilt
    kit = KITS[kitKey()] || null; kitDone = !kit; kitAnims = []; if (!kit) return;
    const key = kitKey(); if (kitArt[key]) return;
    const A = kitArt[key] = {}, add = function (n) { if (A[n]) return; const im = artImg('art/' + key + '/parts/' + n + '.png'); A[n] = im; };
    if (kit.strips !== false) { PANOS.forEach(function (n) { const im = artImg('art/' + key + '/pano/' + n + '.png'); A['pano-' + n] = im; }); }   // ground: the land carrying on below the near range, down the screen (optional)
    (kit.rules || []).forEach(function (R) { const o = R[5] || {}; R[1].forEach(function (n) { if (o.f) for (let f = 0; f < o.f; f++) add(n + '-' + f); else add(n); }); });
    (kit.movers || []).forEach(function (m) { if (m.f || m.v) for (let f = 0; f < (m.f || m.v); f++) add(m.n + '-' + f); else add(m.n); });   // f: frames of one animation; v: variants, one picked for each pass
  }
  function kitTint() {                                                    // the kits are painted for daylight: this is what the hour and the weather do to them
    const sk = ENV.sky; return sk === 'night' || sk === 'marsnight' ? 'rgba(10,14,44,0.62)' : sk === 'storm' ? 'rgba(34,40,54,0.5)' : sk === 'dusk' ? 'rgba(74,40,92,0.36)' : sk === 'dawn' ? 'rgba(150,90,96,0.2)' : null;
  }
  function kitWash(g, w, h, tint) { if (!tint) return; g.globalCompositeOperation = 'source-atop'; g.fillStyle = tint; g.fillRect(0, 0, w, h); g.globalCompositeOperation = 'source-over'; }
  function kitBuild() {                                                   // once the parts are in: lay the ranges out, lowest and nearest last, and stand the landmarks on them
    if (kitDone || !kit || hills.length < 2) return;
    const A = kitArt[kitKey()]; for (const n in A) if (!artIn(A[n])) return;
    kitDone = true; kitAnims = [];
    const r = rngOf(9001 + kitKey().length * 37), tint = kitTint(), hw = VW + 260;
    if (kit.strips !== false && PANOS.every(function (n) { return A['pano-' + n].naturalWidth > 0; })) {
      if (!ENV.pano) ENV.pano = [Math.random(), Math.random()];           // where along each panorama this round looks: kept for the round, so a resize does not jump it
      hills = PANOS.map(function (n, li) {
        const im = A['pano-' + n], c = document.createElement('canvas'), k = c.getContext('2d'), top = VH - PANO_LIFT[li] - im.height; c.width = hw; c.height = VH; k.imageSmoothingEnabled = false;
        const wide = im.width >= hw, off = wide ? Math.floor(ENV.pano[li] * (im.width - hw)) : 0, sc = wide ? 1 : hw / im.width;   // a screen wider than the painting (not expected) stretches it
        if (wide) k.drawImage(im, off, 0, hw, im.height, 0, top, hw, im.height); else k.drawImage(im, 0, top, hw, im.height);
        const probe = document.createElement('canvas'); probe.width = im.width; probe.height = im.height; const pk = probe.getContext('2d'); pk.drawImage(im, 0, 0);
        const px = pk.getImageData(0, 0, im.width, im.height).data, b = ((im.height - 1) * im.width + (im.width >> 1)) * 4;
        k.fillStyle = 'rgb(' + px[b] + ',' + px[b + 1] + ',' + px[b + 2] + ')'; k.fillRect(0, top + im.height, hw, VH);   // under the far one, where the near one covers it anyway
        const tops = new Int16Array(hw); for (let x = 0; x < hw; x++) { const sx = Math.min(im.width - 1, off + Math.floor(x / sc)); let y = 0; while (y < im.height && px[(y * im.width + sx) * 4 + 3] < 128) y++; tops[x] = top + y; }
        return { c: c, par: PANO_PAR[li], top: tops };
      });
    } else if (kit.strips !== false && STRIPS.every(function (n) { return A[n] && A[n].naturalWidth > 0; })) {   // the older tiled strips: no biome ships them now
      // the nearest ridge shows a little above the battlefield; the others step up behind it. On a tall screen they stay low and the rest is sky
      const step = clamp(Math.round(VH * 0.16), 36, 70), nearTop = Math.round(Math.max(VH * 0.56, VH - 215));
      hills = STRIPS.map(function (n, li) {
        const im = A[n], c = document.createElement('canvas'), k = c.getContext('2d'), top = nearTop - (2 - li) * step; c.width = hw; c.height = VH;
        const probe = document.createElement('canvas'); probe.width = im.width; probe.height = im.height; const pk = probe.getContext('2d'); pk.drawImage(im, 0, 0);
        const px = pk.getImageData(0, 0, im.width, im.height).data, sky = new Int16Array(im.width), b = (im.height - 1) * im.width * 4;
        for (let x = 0; x < im.width; x++) { let y = 0; while (y < im.height && px[(y * im.width + x) * 4 + 3] < 128) y++; sky[x] = y; }
        for (let x = -((li * 211) % im.width); x < hw; x += im.width) k.drawImage(im, x, top);                 // each range starts its repeat somewhere different
        k.fillStyle = 'rgb(' + px[b] + ',' + px[b + 1] + ',' + px[b + 2] + ')'; k.fillRect(0, top + im.height, hw, VH);   // and its ground carries on down, for when the view climbs
        const gr = A.ground;                                             // under the nearest range, the painted ground between it and the fight, so a crater shows land and not a blank
        if (li === 2 && gr && gr.naturalWidth) {
          const flat = function (d, w, y, c) { for (let x = 0; x < w; x += 6) { const q = (y * w + x) * 4; if (Math.abs(d[q] - c[0]) + Math.abs(d[q + 1] - c[1]) + Math.abs(d[q + 2] - c[2]) > 9) return false; } return true; };
          const gp = document.createElement('canvas'); gp.width = gr.width; gp.height = gr.height; const gk = gp.getContext('2d'); gk.drawImage(gr, 0, 0); const gd = gk.getImageData(0, 0, gr.width, gr.height).data, gb = (gr.height - 1) * gr.width * 4;
          let nf = im.height; while (nf > 20 && flat(px, im.width, nf - 1, [px[b], px[b + 1], px[b + 2]])) nf--;        // where the range's own painting stops and its flat footing begins
          let gf = 0; while (gf < gr.height - 20 && flat(gd, gr.width, gf, [gd[0], gd[1], gd[2]])) gf++;                // and how much flat lead-in the ground strip has
          const gy = top + nf - gf;                                        // so the two paintings meet, with no blank band between
          for (let x = -((5 * 97) % gr.width); x < hw; x += gr.width) k.drawImage(gr, x, gy, gr.width, gr.height);
          for (let x = -((li * 211) % im.width); x < hw; x += im.width) k.drawImage(im, 0, 0, im.width, nf, x, top, im.width, nf);   // the range again over the join, down to where it stops
          k.fillStyle = 'rgb(' + gd[gb] + ',' + gd[gb + 1] + ',' + gd[gb + 2] + ')'; k.fillRect(0, gy + gr.height, hw, VH);
        }
        const tops = new Int16Array(hw); for (let x = 0; x < hw; x++) tops[x] = top + sky[(((x + (li * 211) % im.width) % im.width) + im.width) % im.width];
        return { c: c, par: STRIP_PAR[li], top: tops };
      });
    }
    // Landmarks. On the strips they stand on a range's skyline. On the panoramas they stand down in the nearer country instead (how far
    // down, and how small, by how near the rule says they are), and are washed with the colour of the land they stand on, so they sit
    // in the haze with it and do not look pasted on.
    const pano = hills.length === 2 && A['pano-far'] && A['pano-far'].naturalWidth > 0;
    (kit.rules || []).forEach(function (R) {
      const li = pano ? (R[0] === 0 ? 0 : 1) : Math.min(R[0], hills.length - 1), h = hills[li], k = h.c.getContext('2d'), o = R[5] || {};
      for (let x = 40 + r() * (R[2] + R[3]) * 0.6, q = (r() * 9) | 0; x < hw - 20; x += R[2] + r() * R[3], q++) {
        const n = R[1][q % R[1].length], im = A[o.f ? n + '-0' : n]; if (!im || !im.naturalWidth) continue;
        const xi = clamp(Math.round(x), 0, hw - 1); let y0 = Math.max(h.top[clamp(xi - (im.width >> 2), 0, hw - 1)], h.top[clamp(xi + (im.width >> 2), 0, hw - 1)]);
        if (!pano && o.flat && Math.abs(h.top[clamp(xi - (im.width >> 1), 0, hw - 1)] - h.top[clamp(xi + (im.width >> 1), 0, hw - 1)]) > 6) continue;
        let drop = pano ? (R[0] === 2 ? 66 + r() * 44 : R[0] === 1 ? 36 + r() * 22 : 14 + r() * 8) : R[4];
        if (pano && o.on) {                                                // look down this column, and those nearby, for a stretch of the right kind to stand on
          if (!h.px) h.px = k.getImageData(0, 0, hw, VH).data;
          const wet = function (cx2, cy2) { const q = (cy2 * hw + cx2) * 4, rr = h.px[q], gg = h.px[q + 1], bb = h.px[q + 2]; return bb > rr + 18 && gg > rr; };
          let found = null;
          for (let t = 0; t < 13 && !found; t++) {
            const cx2 = clamp(xi + (t ? (t & 1 ? 1 : -1) * ((t + 1) >> 1) * 22 : 0), 4, hw - 5); let run = 0;
            for (let cy2 = Math.min(VH - 2, h.top[cx2] + 6), end = Math.min(VH - 8, h.top[cx2] + 150); cy2 < end; cy2++) {
              const ok = (wet(cx2, cy2) && wet(cx2 - 4, cy2) && wet(cx2 + 4, cy2)) === (o.on === 'water') && (o.on === 'water' || (!wet(cx2 - 4, cy2) && !wet(cx2 + 4, cy2)));
              run = ok ? run + 1 : 0; if (run >= (o.on === 'water' ? 10 : 7)) { found = [cx2, cy2 - (o.on === 'water' ? 3 : 2)]; break; }
            }
          }
          if (!found) continue;                                            // nowhere suitable near here: leave it out
          x = found[0]; y0 = h.top[found[0]]; drop = found[1] - y0;
        }
        const z = pano ? (o.z ? o.z * 0.8 : 1) * (R[0] === 2 ? 0.68 : R[0] === 1 ? 0.48 : 0.34) : o.z || (li < 2 ? 0.7 : 0.85), w = Math.max(3, Math.round(im.width * z)), hh = Math.max(3, Math.round(im.height * z)), px = Math.round(x - w / 2), py = Math.round(y0 + drop - hh);   // the farther off, the smaller
        let hz = null; if (pano) { const sp = k.getImageData(clamp(px + (w >> 1), 0, hw - 1), clamp(py + hh + 2, 0, VH - 1), 1, 1).data; if (sp[3] > 0) hz = 'rgba(' + sp[0] + ',' + sp[1] + ',' + sp[2] + ',' + (R[0] === 2 ? 0.32 : R[0] === 1 ? 0.45 : 0.58) + ')'; }
        k.imageSmoothingEnabled = false;
        const paint = function (src, wash) { const c = document.createElement('canvas'), g = c.getContext('2d'); c.width = w; c.height = hh; g.imageSmoothingEnabled = false; if (src && src.naturalWidth) g.drawImage(src, 0, 0, w, hh); kitWash(g, w, hh, hz); if (wash) kitWash(g, w, hh, tint); return c; };
        if (o.f) { const fr = []; for (let f = 0; f < o.f; f++) fr.push(paint(A[n + '-' + f], true)); kitAnims.push({ fr: fr, fps: o.fps || 6, x: px, y: py, l: li, ph: r() * 9 }); }
        else if (pano) { k.fillStyle = 'rgba(20,24,30,0.22)'; k.fillRect(px + 1, py + hh - 1, w - 2, 2); k.drawImage(paint(im, false), px, py); }   // a little shadow where it meets the ground
        else k.drawImage(im, px, py, w, hh);
      }
    });
    if (kit.movers) kit.movers.forEach(function (m) { if (m.k === 'cable') { const h = hills[Math.min(m.l, hills.length - 1)], k = h.c.getContext('2d'); let y = VH, xp = 0; for (let x = 0; x < hw; x += 8) if (h.top[x] < y) { y = h.top[x]; xp = x; }
      const span = Math.round(hw * 0.42), side = xp - span < 8 ? 1 : xp + span > hw - 8 ? -1 : Math.random() < 0.5 ? 1 : -1, xv = clamp(xp + side * span, 4, hw - 5);   // from a station down in the valley, to one side or the other, up to the highest summit
      m.x0 = Math.min(xp, xv); m.x1 = Math.max(xp, xv); m.y0 = (m.x0 === xp ? y : Math.max(y + 64, h.top[xv])) - 10; m.y1 = (m.x1 === xp ? y : Math.max(y + 64, h.top[xv])) - 10; m.sag = (m.x1 - m.x0) * 0.035;
      k.fillStyle = '#3a3e4c'; for (let x = m.x0; x <= m.x1; x++) k.fillRect(x, Math.round(cableY(m, x)), 1, 1);
      k.fillRect(m.x0 - 1, Math.round(m.y0), 2, 12); k.fillRect(m.x1 - 1, Math.round(m.y1), 2, 12); } });   // the cable the gondolas ride: it climbs to the summit and hangs in a shallow curve, with a mast at each end
    if (kit.strips !== false) hills.forEach(function (h) { kitWash(h.c.getContext('2d'), hw, VH, tint); });
  }
  function cableY(m, x) { const u = (x - m.x0) / Math.max(1, m.x1 - m.x0); return m.y0 + (m.y1 - m.y0) * u + m.sag * 4 * u * (1 - u); }   // a straight run from station to station, plus the sag of its own weight
  function drawKit(li, ox, oy) {                                          // what moves, drawn after layer li
    if (!kit || !kitDone) return;
    const A = kitArt[kitKey()], dark = ENV.time === 'night', last = hills.length - 1, frame = function (m, t) { const im = A[m.f ? m.n + '-' + (((t * (m.fps || 6)) | 0) % m.f) : m.n]; return im && im.naturalWidth ? im : null; };
    for (let i = 0; i < kitAnims.length; i++) { const a = kitAnims[i]; if (a.l === li) cx.drawImage(a.fr[(((time + a.ph) * a.fps) | 0) % a.fr.length], ox + a.x, oy + a.y); }
    if (!kit.movers) return;
    const tint = kitTint(), shade = function (im, m) {                   // by night or in a storm a mover is darkened like the ranges, not faded: a see-through helicopter looks like a ghost
      if (!tint || m.night) return im; const c = im._sh || (im._sh = {}); if (!c[tint]) { const k = document.createElement('canvas'); k.width = im.width; k.height = im.height; const g = k.getContext('2d'); g.drawImage(im, 0, 0); kitWash(g, k.width, k.height, tint); c[tint] = k; } return c[tint]; };
    kit.movers.forEach(function (m, mi) {
      if ((m.night && !dark) || (m.day && dark)) return;
      const ml = m.k === 'ground' || m.k === 'cable' ? Math.min(m.l || 0, last) : last; if (ml !== li) return;
      for (let q = 0; q < (m.c || 1); q++) {
        const seed = mi * 7.31 + q * 3.17, pass = m.v ? Math.floor((time * m.s * (0.8 + (q % 3) * 0.2) + seed * 97) / (VW + 240 + (m.s > 60 ? 1400 : 0))) : 0, vi = m.v ? A[m.n + '-' + ((pass * 7 + mi) % m.v)] : null, im0 = m.v ? (vi && vi.naturalWidth ? vi : null) : frame(m, time + seed); if (!im0) continue; const im = shade(im0, m);   // a mover with variants (the comets) is a different one each time it crosses
        if (m.k === 'visit') {                                              // in at the side, across the corner and out over the top, turning slowly as it goes
          const cyc = m.every || 60, tt = time + 20 + seed * 9, p = (tt % cyc) / (m.dur || 28); if (p >= 1) continue;
          const pass = Math.floor(tt / cyc), left = pass & 1, w = im.width, hh = im.height, e = p * p * (3 - 2 * p), xin = -w * 0.5 + (VW * 0.17 + w) * Math.sin(p * Math.PI * 0.62), yy = VH * 0.22 - (VH * 0.22 + hh) * e;
          const h1 = Math.sin(pass * 127.1 + 3.3) * 43758.5453, h2 = Math.sin(pass * 311.7 + 1.7) * 43758.5453, r1 = h1 - Math.floor(h1), r2 = h2 - Math.floor(h2);   // each pass tumbles its own way: either direction, a third of a turn to a full turn, from any angle
          cx.save(); cx.translate(left ? xin : VW - xin, yy + hh / 2); cx.rotate(r1 * 6.283 + (r2 < 0.5 ? -1 : 1) * (0.33 + r2 * 1.3) * 6.283 * p); cx.imageSmoothingEnabled = true; cx.drawImage(im, -w / 2, -hh / 2); cx.restore(); cx.imageSmoothingEnabled = false;   // smoothed for this one drawing: turned pixel by pixel it shimmers
          continue;
        }
        if (m.k === 'fly') {
          const left = (q + mi + pass) & 1, span = VW + 240 + (m.s > 60 ? 1400 : 0), t = (time * m.s * (0.8 + (q % 3) * 0.2) + seed * 97) % span, x = (left ? span - t : t) - 120, yb = hills[0].top[0] * (m.y[0] + (m.y[1] - m.y[0]) * ((seed * 0.37) % 1)) / 0.44;
          flip(im, x, Math.min(yb, VH * 0.6) + Math.sin(time * 0.7 + seed) * 8 + (m.s > 60 ? t * 0.12 : 0) + oy * 0.5, left);
        } else if (m.k === 'ground' || m.k === 'cable') {
          const h = hills[ml], hw = h.c.width, dir = m.wind ? (wind < 0 ? -1 : 1) : (q & 1 ? -1 : 1), sp = m.s * (m.wind ? 0.5 + Math.abs(wind) * 0.06 : 1), cs = m.k === 'cable' ? m.x1 - m.x0 : hw, xx = (m.k === 'cable' ? m.x0 : 0) + (((seed * 211 + time * sp * dir) % cs) + cs) % cs, gy = m.k === 'cable' ? cableY(m, xx) + im.height - 2 : h.top[xx | 0] + 3;
          flip(im, ox + xx - im.width / 2, oy + gy - im.height, m.left ? dir > 0 : dir < 0);
        } else {
          const x = (((seed * 173 + time * m.s * (q & 1 ? 1 : -0.6)) % (VW + 40)) + VW + 40) % (VW + 40) - 20, y = hills[last].top[0] - 80 + ((seed * 0.61) % 1) * 120 + Math.sin(time * 0.8 + seed) * 10;   // low, among the nearer ranges
          if (Math.sin(time * 1.3 + seed * 2) > -0.3) cx.drawImage(im, Math.round(x), Math.round(y + oy));
        }
      }
    });
    cx.globalAlpha = 1;
  }
  const SCENES = {
    room: function (k, hw, li, r) {
      if (li === 0) {                                                     // the far wall: striped paper, a picture rail, panelling, a window, a picture and the clock
        ROOM = { clock: null, gran: null }; roomLoad();
        k.fillStyle = 'rgba(255,255,255,0.07)'; for (let x = 4; x < hw; x += 18) k.fillRect(x, 0, 7, VH);
        k.fillStyle = 'rgba(40,60,50,0.25)'; for (let x = 13; x < hw; x += 18) for (let y = 6 + (x % 36 ? 0 : 9); y < VH; y += 18) k.fillRect(x, y, 2, 2);
        const rail = Math.round(VH * 0.1), dado = Math.round(VH * 0.66);
        k.fillStyle = '#e8dcc0'; k.fillRect(0, rail, hw, 3); k.fillStyle = '#b8a888'; k.fillRect(0, rail + 3, hw, 1);
        k.fillStyle = '#6b4a32'; k.fillRect(0, dado, hw, VH - dado); k.fillStyle = '#8a6444'; k.fillRect(0, dado, hw, 3); k.fillStyle = '#4e3422'; k.fillRect(0, dado + 3, hw, 1);
        for (let x = 10; x < hw; x += 46) { k.fillStyle = '#5a3c28'; k.fillRect(x, dado + 10, 34, VH); k.fillStyle = '#7a5638'; k.fillRect(x, dado + 10, 34, 1); k.fillRect(x, dado + 10, 1, VH); }
        const wx = Math.round(40 + VW * 0.1), wy = Math.round(VH * 0.2), ww = 78, wh = Math.round(VH * 0.36);   // a window, afternoon outside
        k.fillStyle = '#e8dcc0'; k.fillRect(wx - 4, wy - 4, ww + 8, wh + 8); k.fillStyle = '#a8d4f0'; k.fillRect(wx, wy, ww, wh); k.fillStyle = '#d0ecfa'; k.fillRect(wx, wy + (wh >> 1), ww, wh >> 1);
        k.fillStyle = '#8ac070'; k.fillRect(wx, wy + wh - 14, ww, 14); pxEll(k, wx + 22, wy + wh - 16, 16, 12, '#6aa858'); pxEll(k, wx + 58, wy + wh - 13, 12, 8, '#7ab464');
        k.fillStyle = '#e8dcc0'; k.fillRect(wx + (ww >> 1) - 1, wy, 3, wh); k.fillRect(wx, wy + (wh >> 1) - 1, ww, 3); k.fillRect(wx - 8, wy + wh + 4, ww + 16, 4);
        for (let i = 0; i < 2; i++) { const cxn = i ? wx + ww + 2 : wx - 16; k.fillStyle = '#c85a5e'; k.fillRect(cxn, wy - 10, 14, wh + 22); k.fillStyle = '#a8484e'; for (let q = 3; q < 14; q += 5) k.fillRect(cxn + q, wy - 10, 1, wh + 22); }
        k.fillStyle = '#5a3c28'; k.fillRect(wx - 22, wy - 14, ww + 44, 4);
        const px0 = Math.round(40 + VW * 0.46), py0 = Math.round(VH * 0.24);                                // a framed cat, a little crooked
        k.fillStyle = '#c8a040'; k.fillRect(px0, py0, 44, 52); k.fillStyle = '#f4ead0'; k.fillRect(px0 + 4, py0 + 4, 36, 44);
        pxEll(k, px0 + 22, py0 + 34, 11, 11, '#e89a4a'); pxEll(k, px0 + 22, py0 + 19, 8, 7, '#e89a4a'); k.fillStyle = '#e89a4a'; k.fillRect(px0 + 14, py0 + 9, 4, 5); k.fillRect(px0 + 26, py0 + 9, 4, 5);
        k.fillStyle = '#3a2a1e'; k.fillRect(px0 + 18, py0 + 18, 2, 2); k.fillRect(px0 + 24, py0 + 18, 2, 2);
        ROOM.clock = { x: Math.round(40 + VW * 0.78) - 50, y: Math.max(16, VH - 352) };                     // the grandfather clock stands here (drawRoom)
      } else {                                                            // nearer: a standard lamp, and where granny's recliner goes (drawRoom)
        const gx = Math.round(86 + VW * 0.07), gy = Math.max(18, VH - 276), lx = gx - 18, ly = gy + 80;
        k.fillStyle = '#3a2a1e'; k.fillRect(lx, ly, 3, VH); k.fillStyle = '#c8a040'; k.fillRect(lx - 3, ly - 3, 9, 3);
        for (let q = 0; q < 30; q++) { k.fillStyle = '#f4dc98'; k.fillRect(lx - 7 - (q >> 1), ly - 33 + q, 17 + (q & ~1), 1); }
        for (let q = -18; q <= 20; q += 5) pxLine(k, lx + 1 + q * 0.4, ly - 33, lx + 1 + q, ly - 4, 1, '#e0c070');
        k.fillStyle = '#c85a5e'; k.fillRect(lx - 22, ly - 3, 47, 2); for (let q = -21; q < 24; q += 3) k.fillRect(lx + q, ly - 1, 1, 3);
        k.fillStyle = '#c8a040'; k.fillRect(lx + 10, ly - 1, 1, 14); k.fillRect(lx + 9, ly + 13, 3, 3);
        { const fy = gy + 220; k.fillStyle = '#7a5334'; k.fillRect(0, fy, hw, VH); k.fillStyle = '#9a6c44'; k.fillRect(0, fy, hw, 2); k.fillStyle = '#5e3e26'; for (let y = fy + 9; y < VH + 20; y += 9) k.fillRect(0, y, hw, 1); for (let x = 20; x < hw; x += 46) for (let y = fy + ((x / 46) & 1 ? 2 : 11); y < VH; y += 18) k.fillRect(x, y, 1, 8);   // the floor she and the clock stand on, seen when the view climbs
          k.fillStyle = '#7c3238'; k.fillRect(gx - 30, fy + 3, 270, 7); k.fillStyle = '#c8a040'; k.fillRect(gx - 30, fy + 3, 270, 1); k.fillRect(gx - 30, fy + 9, 270, 1); }                                   // and the edge of her rug
        ROOM.gran = { x: gx, y: gy };
      }
    },
    yard: function () { yardLoad(); },                                      // painted by yardBuild, as soon as its parts have loaded
    fridge: function () { fridgeLoad(); },                                  // painted by fridgeBuild, as soon as its parts have loaded
    city: function (k, hw, li, r, L, tops) {                                    // a skyline: towers with setbacks, masts, water tanks and lit windows
      const night = ENV.time === 'night' ? 0.45 : ENV.time === 'dusk' || ENV.sky === 'storm' ? 0.28 : ENV.time === 'dawn' ? 0.1 : 0, lit = '#ffd97a', dark = shadeHex(L[0], 0.8);
      let x = -4;
      while (x < hw) {
        const w = (li ? 22 : 14) + (r() * (li ? 40 : 30) | 0), tall = r() < 0.22, t = Math.round(VH * ((li ? 0.62 : 0.48) - r() * (tall ? 0.34 : 0.16)));
        k.fillStyle = L[0]; k.fillRect(x, t, w, VH - t); k.fillStyle = L[1]; k.fillRect(x, t, w, 1); k.fillRect(x, t, 1, VH - t);
        for (let q = Math.max(0, x); q < Math.min(hw, x + w); q++) tops[q] = t;
        const kind = r();
        if (kind < 0.25 && w > 16) { const sw = w - 8 - (r() * 6 | 0), sh = 6 + (r() * 16 | 0); k.fillStyle = L[0]; k.fillRect(x + ((w - sw) >> 1), t - sh, sw, sh); k.fillStyle = L[1]; k.fillRect(x + ((w - sw) >> 1), t - sh, sw, 1); if (tall) { k.fillRect(x + (w >> 1), t - sh - 14, 1, 14); k.fillStyle = '#e0524a'; k.fillRect(x + (w >> 1), t - sh - 14, 1, 1); } }
        else if (kind < 0.4) { k.fillStyle = L[1]; k.fillRect(x + 3 + (r() * (w - 6) | 0), t - 9 - (r() * 10 | 0), 1, 20); }
        else if (kind < 0.52 && w > 14) { const tx = x + 3 + (r() * (w - 12) | 0); k.fillStyle = dark; k.fillRect(tx, t - 7, 7, 5); k.fillRect(tx + 1, t - 2, 1, 2); k.fillRect(tx + 5, t - 2, 1, 2); k.fillStyle = L[1]; k.fillRect(tx, t - 8, 7, 1); }
        const gx = li ? 5 : 4, gy = li ? 6 : 5;
        for (let wy = t + 4; wy < VH; wy += gy) for (let wx = x + 3; wx < x + w - 3; wx += gx) { k.fillStyle = r() < night ? lit : dark; k.fillRect(wx, wy, li ? 3 : 2, li ? 3 : 2); }
        x += w + (r() < 0.2 ? 2 + (r() * 8 | 0) : 0);
      }
    },
    orbit: function (k, hw, li, r, L, tops) {                                   // the rest of the station: towers, masts and lit ports against the Earth
      let x = 0, top = Math.round(VH * (li ? 0.84 : 0.72));
      while (x < hw) {
        const w = 12 + (r() * (li ? 46 : 30) | 0), t = Math.round(top + (r() - 0.5) * VH * (li ? 0.12 : 0.16));
        k.fillStyle = L[0]; k.fillRect(x, t, w, VH - t); k.fillStyle = L[1]; k.fillRect(x, t, w, 1); k.fillRect(x, t, 1, VH - t);
        for (let q = Math.max(0, x); q < Math.min(hw, x + w); q++) tops[q] = t;
        k.fillStyle = shadeHex(L[0], 0.78); for (let y = t + 7; y < VH; y += 9) k.fillRect(x + 1, y, w - 1, 1);
        if (r() < 0.3) { const mx = x + 3 + (r() * (w - 6) | 0), mh = 8 + (r() * 22 | 0); k.fillStyle = L[1]; k.fillRect(mx, t - mh, 1, mh); if (r() < 0.5) { k.fillStyle = '#e0524a'; k.fillRect(mx, t - mh, 1, 1); } }
        for (let n = (r() * 4) | 0; n > 0; n--) { k.fillStyle = r() < 0.8 ? '#ffe27a' : '#7cc4ff'; k.fillRect(x + 2 + (r() * (w - 4) | 0), t + 3 + (r() * 30 | 0), 2, 1); }
        x += w;
      }
    }
  };
  const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
  function buildBackdrop() {
    const r = rngOf(7 + ENV.key.length * 13 + ENV.sky.length), K = SKY[ENV.sky], B = ENV.b;
    sky = document.createElement('canvas'); sky.width = VW; sky.height = VH;
    const c = sky.getContext('2d'), im = c.createImageData(VW, VH), b = new Uint32Array(im.data.buffer);
    const bands = K.bands.map(function (h) { return abgr(h); });
    const hz = VH * 0.82;
    for (let y = 0; y < VH; y++) {
      const t = clamp(y / hz, 0, 1) * (bands.length - 1), i = Math.min(bands.length - 2, t | 0), f = t - i;
      for (let x = 0; x < VW; x++) b[y * VW + x] = (f * 16 > BAYER[(x & 3) + (y & 3) * 4] + 0.5) ? bands[i + 1] : bands[i];
    }
    const star = abgr('#f4e9ff'), dim = abgr('#8a90b8');
    for (let k = 0; k < VW / 5 * K.stars; k++) { const x = (r() * VW) | 0, y = (r() * (K.stars > 2 ? r() * 0.5 + 0.5 : r()) * VH * (K.stars > 2 ? 0.8 : 0.4)) | 0; b[y * VW + x] = k % 3 ? star : dim; }
    c.putImageData(im, 0, 0);
    if (K.dots) K.dots.forEach(function (d) { c.fillStyle = d[3]; c.fillRect(Math.round(VW * d[0]), Math.round(VH * d[1]), d[2], d[2]); });
    if (K.limb) {                                                         // low orbit: the Earth fills the lower sky. Painted straight into the sky's pixels, shaded smoothly and dithered down
      const R = VW * 0.95, ex = VW * 0.5, ey = VH * 0.4 + R, y0 = Math.max(0, Math.floor(VH * 0.4) - 12), ib = new Uint32Array(c.getImageData(0, 0, VW, VH).data.buffer), im2 = c.getImageData(0, 0, VW, VH), ob = new Uint32Array(im2.data.buffer);
      const mix = function (A, B2, t) { t = clamp(t, 0, 1); return [A[0] + (B2[0] - A[0]) * t, A[1] + (B2[1] - A[1]) * t, A[2] + (B2[2] - A[2]) * t]; };
      const fb = function (x, y) { return vnoise(x, y) * 0.5 + vnoise(x * 2.03 + 7, y * 2.03 + 3) * 0.25 + vnoise(x * 4.1 + 13, y * 4.1 + 9) * 0.13 + vnoise(x * 8.3 + 5, y * 8.3 + 21) * 0.08 + vnoise(x * 16.7 + 31, y * 16.7 + 2) * 0.04; };
      const DEEP = [8, 32, 96], SEA = [22, 84, 170], SHAL = [70, 168, 214], GRN = [52, 118, 60], FOR = [30, 84, 52], SAND = [196, 168, 104], ROCKC = [128, 104, 80], SNOW = [240, 246, 255], HAZE = [130, 200, 255], NIGHT = [5, 9, 24];
      for (let y = y0; y < VH; y++) for (let x = 0; x < VW; x++) {
        const dx = x - ex, dy = y - ey, d = Math.sqrt(dx * dx + dy * dy), o = y * VW + x, bay = (BAYER[(x & 3) + (y & 3) * 4] + 0.5) / 16;
        if (d > R) {                                                      // the glow of the air above the limb, thinning into space
          const g = 1 - (d - R) / 11, lt = clamp(0.95 - dx / VW * 1.1, 0.12, 1); if (g <= 0) continue;
          if (g * g * lt > bay * 0.9) ob[o] = abgr(g > 0.8 ? '#bfe6ff' : g > 0.5 ? '#5aa8ff' : '#2456c8'); continue;
        }
        const e = 1 - d / R, v = Math.sqrt(2 * e + e * e), u = Math.atan2(dx, -dy);   // v: how far round the globe from the horizon, so the land bunches up toward the limb as it should
        const tx = u * 9 + 3.7, ty = v * 13 + 1.3, wx = tx + (fb(tx * 0.7 + 9, ty * 0.7) - 0.5) * 1.6, wy = ty + (fb(tx * 0.7, ty * 0.7 + 4) - 0.5) * 1.6;
        const land = fb(wx * 0.55, wy * 0.55), rough = fb(wx * 2.2 + 40, wy * 2.2), dry = fb(wx * 0.4 + 17, wy * 0.4 + 8);
        let col;
        if (land > 0.53) {                                                // land: forest and grass, desert where it is dry, rock and snow on the heights
          const h = (land - 0.53) / 0.2; col = mix(GRN, FOR, rough * 1.6 - 0.3);
          col = mix(col, SAND, (dry - 0.5) * 7); col = mix(col, ROCKC, (h - 0.45) * 3 + (rough - 0.5) * 1.5); col = mix(col, SNOW, (h - 0.85) * 6 + (rough - 0.5));
          col = mix(col, [0, 0, 0], (fb(wx * 3 + 0.25, wy * 3 + 0.25) - rough) * 1.8);          // relief: slopes facing away from the sun
        } else { const dp = (0.53 - land) / 0.2; col = mix(SHAL, SEA, dp * 3.2); col = mix(col, DEEP, dp * 1.4 - 0.5 + (rough - 0.5) * 0.3); }
        const cl = fb(wx * 0.9 + 60 + fb(wy * 0.5, wx * 0.5) * 2.2, wy * 1.5 + 20), cs = fb((wx + 0.22) * 0.9 + 60 + fb((wy + 0.14) * 0.5, (wx + 0.22) * 0.5) * 2.2, (wy + 0.14) * 1.5 + 20);
        col = mix(col, [0, 0, 0], (cs - 0.55) * 4 * 0.45);                   // cloud shadow, thrown down-sun
        col = mix(col, [255, 255, 255], (cl - 0.54) * 7);
        const lt = clamp(0.95 - dx / VW * 1.1 + (v - 0.3) * 0.15, 0, 1);  // the sun is off to the upper left; night comes on at the far right
        const city = land > 0.53 && lt < 0.22 && vnoise(x * 0.9, y * 0.9) > 0.8 && rough > 0.5;
        col = mix(NIGHT, col, (lt - 0.12) * 2.6); col = mix(col, [255, 250, 235], Math.pow(clamp(1 - Math.hypot(dx / VW + 0.22, v - 0.42) * 2.6, 0, 1), 3) * (land > 0.53 ? 0.1 : 0.4));   // and glints off the sea
        col = mix(col, HAZE, Math.pow(1 - clamp(v / 0.5, 0, 1), 2.4) * 0.85 * clamp(lt * 1.6, 0.15, 1));          // air piles up toward the horizon
        if (city) col = [255, 210, 122];
        const q = function (n) { const s = 20, f = n / s, k = Math.floor(f); return Math.min(255, (f - k > bay ? k + 1 : k) * s); };
        ob[o] = 0xff000000 | q(col[2]) << 16 | q(col[1]) << 8 | q(col[0]);
      }
      c.putImageData(im2, 0, 0);
    }
    if (K.orb) {                                                          // sun, moon or the Earth
      const O = K.orb, sx = Math.round(VW * O.x), sy = Math.round(VH * O.y), sr = Math.round(Math.min(VW, VH) * O.r);
      for (let y = -sr - 6; y <= sr + 6; y++) for (let x = -sr - 6; x <= sr + 6; x++) {
        const d = Math.sqrt(x * x + y * y);
        if (d <= sr) {
          let col = y > sr * 0.25 && ((y / 3) | 0) % 2 ? O.c2 : O.c;
          if (O.moon) col = ((x + 3) * (x + 3) + (y - 2) * (y - 2) < sr * sr * 0.1 || (x - sr * 0.4) * (x - sr * 0.4) + (y + sr * 0.4) * (y + sr * 0.4) < sr * sr * 0.05) ? O.c2 : x - y > sr * 0.9 ? O.c2 : O.c;
          if (O.earth) col = earthPixel(x / sr, y / sr, x, y);
          c.fillStyle = col; c.fillRect(sx + x, sy + y, 1, 1);
        } else if (O.earth) { if (d <= sr + 1.5 && x + y < sr * 0.5 && (d <= sr + 0.8 || ((x + y) & 1))) { c.fillStyle = '#7cc4ff'; c.fillRect(sx + x, sy + y, 1, 1); } }   // a thin rim of atmosphere on the sunlit side
        else if (d <= sr + 6 && ((x + y) & 1) && (d < sr + 3 || ((x - y) & 2))) { c.fillStyle = O.halo; c.fillRect(sx + x, sy + y, 1, 1); }
      }
    }
    hills = [];
    [[K.hills[0][0], K.hills[0][1], 0.44, 0.012, 0.12], [K.hills[1][0], K.hills[1][1], 0.6, 0.02, 0.25]].concat(K.more || []).forEach(function (L, li) {
      const hc = document.createElement('canvas'), hw = VW + 260; hc.width = hw; hc.height = VH;
      const tops = new Int16Array(hw).fill(Math.round(VH * (li ? 0.66 : 0.52)));   // where the ground of this layer is, column by column: kit sprites stand on it
      if (K.scene || B.scene) { SCENES[K.scene || B.scene](hc.getContext('2d'), hw, li, r, L, tops); hills.push({ c: hc, par: L[4], top: tops, col: L[0] }); return; }
      const k = hc.getContext('2d'), ph = [r() * 9, r() * 9, r() * 9], amp = B.peaks ? 1.7 : B.soft === 2 ? 0.35 : B.sea ? 0.3 : 1;
      if (B.sea && li === 1) { k.fillStyle = shadeHex(B.water, 0.8); k.fillRect(0, Math.round(VH * 0.6), hw, VH); k.fillStyle = B.foam; for (let x = 0; x < hw; x += 9) k.fillRect(x + (x * 7) % 5, Math.round(VH * 0.6) + (x * 3) % 14, 4, 1); }
      for (let x = 0; x < hw; x++) {
        let n = Math.sin(x * L[3] + ph[0]) * 0.5 + Math.sin(x * L[3] * 2.7 + ph[1]) * 0.28 + Math.sin(x * L[3] * 6.1 + ph[2]) * 0.12;
        if (B.peaks) n = n * 0.6 + Math.abs(Math.sin(x * L[3] * 3.3 + ph[1])) * 0.55 - 0.45;   // sharp summits
        if (B.mesa) n = Math.round((Math.sin(x * L[3] + ph[0]) * 0.5 + Math.sin(x * L[3] * 2.7 + ph[1]) * 0.28) * 2.5) / 2.5;   // flat-topped mesas
        if (B.bumpy) n -= Math.abs(Math.sin(x * 0.35 + li)) * 0.06 + Math.abs(Math.sin(x * 0.13 + ph[2])) * 0.05;
        const jag = B.soft === 2 || B.mesa || B.smooth ? 0 : ((x * 7 + li * 13) % 11 < 3 ? 1 : 0) + ((x >> 2) % 3 === 0 ? 1 : 0);
        const top = Math.round(VH * (L[2] + (B.sea ? 0.12 : 0)) + n * VH * 0.13 * amp + jag);
        if (B.sea && li === 1) { tops[x] = Math.round(VH * 0.6); continue; }
        tops[x] = top;
        k.fillStyle = L[0]; k.fillRect(x, top, 1, VH - top);
        k.fillStyle = B.rim || L[1]; k.fillRect(x, top, 1, 2 + ((x * 5) % 7 < 2 ? 3 : 0));   // rim light, or snow on the tops
      }
      if (K.fade && li === 1) { k.globalCompositeOperation = 'source-atop'; const y0 = Math.round(VH * 0.5), n = 10, sh = Math.ceil((VH - y0) / n); for (let q = 1; q <= n; q++) { k.fillStyle = 'rgba(0,0,0,' + (K.fade * q / n).toFixed(3) + ')'; k.fillRect(0, y0 + (q - 1) * sh, hw, sh); } }   // darkens toward the bottom, so a hole reads as depth
      hills.push({ c: hc, par: L[4], top: tops, col: L[0] });
    });
    kitLoad();
    clouds = [];
    if (K.cloud) for (let i = 0, nC = K.clouds || 5; i < nC; i++) {
      const w = 34 + (r() * 40 | 0) + (K.clouds ? 30 : 0), h = 9 + (r() * 6 | 0) + (K.clouds ? 5 : 0), cc = document.createElement('canvas'); cc.width = w; cc.height = h;
      const k = cc.getContext('2d');
      for (let n = 0; n < 6; n++) {
        const bx = 4 + r() * (w - 8), bw = 8 + r() * 14, by = 1 + r() * 4;
        k.fillStyle = K.cloud[0]; k.fillRect(Math.round(bx - bw / 2), Math.round(by), Math.round(bw), h - Math.round(by) - 2);
      }
      k.fillStyle = K.cloud[0]; k.fillRect(2, h - 5, w - 4, 3);
      k.globalCompositeOperation = 'source-atop'; k.fillStyle = K.cloud[1]; k.fillRect(0, h - 4, w, 4); k.fillStyle = K.cloud[2]; k.fillRect(0, 0, w, 2);
      clouds.push({ c: cc, x: r() * VW, y: Math.round(VH * (0.04 + r() * (K.clouds ? 0.22 : 0.3))), k: 0.4 + r() * 0.6 });
    }
  }

  // ---------- world generation ----------
  function noise1(r, n) { const a = []; for (let i = 0; i < n + 2; i++) a.push(r()); return function (x) { const i = Math.floor(x), f = x - i, s = f * f * (3 - 2 * f); return a[i % n] * (1 - s) + a[(i + 1) % n] * s; }; }
  function hash2(a, b) { const n = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return n - Math.floor(n); }
  function panelShade(x, y, d) {                                          // hull plating: staggered panels, seams, vents, greebles and the odd lit port
    if (d === 0) return 5; if (d === 1) return 4;
    const by = y >> 4, ox = (hash2(by, 7) * 28) | 0, bx = ((x + ox) / 28) | 0, lx = (x + ox) % 28, ly = y & 15, h = hash2(bx, by);
    if (lx === 0 || ly === 0) return 4;
    if (lx === 1 || ly === 1) return 5 - 5 * (h > 0.5);
    if (hash2(bx + 50, by) > 0.84 && ly === 8 && lx > 4 && lx < 24 && lx % 4 < 2) return 6;
    if (h > 0.66) return lx % 7 === 0 || ly % 5 === 0 ? 3 : 1 + (((lx / 7) | 0) + ((ly / 5) | 0)) % 2;
    if (h < 0.2) return ly > 3 && ly < 13 && lx > 3 && lx < 25 ? (ly & 1 ? 3 : 1) : 1;
    return (h * 5 | 0) % 3;
  }
  // swiss cheese: blocks and wedges stacked any old how into a mound, on a china plate, on a wooden table
  function cheesePile(r, surf, n6) {
    const TY = H - FLOOR - 2, PY = TY - 7;                                // table top; the flat of the plate
    for (let x = 0; x < W; x++) {
      const e = Math.abs(x - W / 2) / (W / 2), top = PY - Math.round(Math.pow(e, 6) * 12);   // the rim lifts toward both ends
      for (let y = top; y < H; y++) G[y * W + x] = ROCK | (y >= TY ? (y === TY ? 4 : (y * 5 + (x >> 2) + ((x >> 5) & 1) * 2) % 7 === 0 ? 3 : 2) : y - top < 2 ? 5 : y === TY - 1 ? 1 : 0) << 3;
      surf[x] = top;
    }
    // one block: w by h, turned by a, dropped at cx until it touches. wd: 0 a slab, 1 or -1 a wedge thinning to that side. ceil(x): how high the pile may reach there
    const put = function (cx, w, h, a, sh, wd, ceil) {
      const ca = Math.cos(a), sa = Math.sin(a), hw = w / 2, hh = h / 2, ex = Math.abs(ca) * hw + Math.abs(sa) * hh, ey = Math.abs(sa) * hw + Math.abs(ca) * hh;
      const x0 = Math.max(0, Math.ceil(cx - ex)), x1 = Math.min(W - 1, Math.floor(cx + ex));
      let cy = H;
      for (let x = x0; x <= x1; x++) {                                    // lowest point of the block over each column, to find where it comes to rest
        const dx = x - cx; let lo = -ey - 1;
        for (let dy = Math.ceil(ey); dy >= -ey; dy--) { if (Math.abs(dx * ca + dy * sa) <= hw && Math.abs(dy * ca - dx * sa) <= hh) { lo = dy; break; } }
        if (lo > -ey - 1) cy = Math.min(cy, surf[x] - lo);
      }
      cy = Math.round(cy + 3);                                            // bedded in a little, so it is not balanced on a point
      if (cy - ey < ceil) return false;
      for (let x = x0; x <= x1; x++) for (let dy = Math.ceil(ey), under = false; dy >= -ey; dy--) {
        const dx = x - cx, u = dx * ca + dy * sa, v = dy * ca - dx * sa, y = cy + dy;
        if (!under && Math.abs(u) <= hw && Math.abs(v) <= hh) { under = true; for (let yy = y + 1; yy < H && G[yy * W + x] === 0; yy++) G[yy * W + x] = DIRT | 5 << 3; }   // what it leans on, in its shadow
        if (Math.abs(u) > hw || Math.abs(v) > hh || y < 0 || y >= H) continue;
        const cut = wd ? -hh + (wd * u + hw) / w * h * 0.82 : -hh, dt = v - cut;   // a wedge's top slopes down to its thin end
        if (dt < 0 || (G[y * W + x] & 7) === ROCK) continue;
        const edge = Math.min(hw - Math.abs(u), hh - v);
        G[y * W + x] = DIRT | (dt < 1.6 ? GRASS : edge < 1.2 ? 5 : sh + (n6(x * 0.7 + y * 0.9) > 0.66 ? 1 : 0) + (dt < 4 ? 0 : hh - v < 3 ? 1 : 0)) << 3;
        if (y < surf[x]) surf[x] = y;
      }
      return true;
    };
    let x = Math.round(12 + r() * 12);
    while (x < W - 34) {                                                  // the bottom course, end to end and nearly level
      const w = Math.round(Math.min(34 + r() * 44, W - 14 - x)), e = Math.abs(x + w / 2 - W / 2) / (W / 2), wd = r() < 0.25 ? (x < W / 2 ? -1 : 1) : 0;
      put(x + w / 2, w, (34 + r() * 30) * (1 - e * e * 0.5), 0, (r() * 3) | 0, e > 0.6 ? wd : 0, 0);
      x += w + 1 + (r() < 0.3 ? 1 : 0);                                   // side by side: any overlap and each would climb onto the last
    }
    for (let k = 0, n = (W / 7) | 0; k < n; k++) {                       // then whatever was thrown on top, thickest in the middle
      const cx = W / 2 + (r() + r() - 1) * (W / 2 - 40), e = Math.abs(cx - W / 2) / (W / 2), wd = r() < 0.3 ? (r() < 0.5 ? 1 : -1) : 0;
      put(cx, 22 + r() * 46, 14 + r() * 30, (r() - 0.5) * (wd ? 0.3 : 0.6), (r() * 3) | 0, wd, 100 + e * 150 + (r() - 0.5) * 30);                       // a rough cone: nothing sheer for long
    }
  }
  function generate(seed) {
    const r = rngOf(seed), B = ENV.b;
    cityStreet = null; cityBld = null;                                    // last round's street plan must not hold this round's ground up
    SOFT = B.soft || 0; FIRM = !!B.firm; JELLO = !!B.jello;
    W = Math.round(clamp(VW, 780, 1260) * FIELD_K); G = new Uint8Array(W * H);   // half as wide again as the screen: the tanks are big now, and the view can be moved
    const n1 = noise1(r, 64), n2 = noise1(r, 64), n3 = noise1(r, 64), n4 = noise1(r, 64), n5 = noise1(r, 64), n6 = noise1(r, 256);
    const surf = new Int16Array(W), rock = new Int16Array(W), tilt = B.sea ? (r() < 0.5 ? 1 : -1) : 0;
    for (let x = 0; x < W; x++) {
      let s = H * 0.56 + ((n1(x / 170) - 0.5) * 120 + (n2(x / 62) - 0.5) * 46 + (n3(x / 21) - 0.5) * (B.peaks ? 34 : B.smooth ? 0 : 10)) * B.amp;
      if (B.peaks) s -= Math.pow(Math.abs(Math.sin(x / 47 + n1(x / 90) * 4)), 3) * 30;
      if (tilt) s += (x / W - 0.5) * 90 * tilt + 6;
      surf[x] = s;
    }
    for (let k = 0; k < (B.craters || 0); k++) {                          // old impact craters, with a raised rim
      const cxr = 30 + r() * (W - 60), cr = 10 + r() * r() * 30;
      for (let x = Math.max(0, cxr - cr - 6 | 0); x < Math.min(W, cxr + cr + 6); x++) { const d = Math.abs(x - cxr); surf[x] += d < cr ? Math.sqrt(cr * cr - d * d) * 0.45 - 2 : -2 * (1 - (d - cr) / 6); }
    }
    let street = null, bld = null;
    if (B.city) {                                                         // streets with towers standing on them
      street = new Int16Array(W); bld = new Int16Array(W); for (let x = 0; x < W; x++) street[x] = Math.round(H * 0.7 + (surf[x] - H * 0.56) * 0.6);
      let x = 6 + (r() * 16 | 0), id = 1;
      while (x < W - 30) { const w = 28 + (r() * 40 | 0), base = Math.max(street[x], street[Math.min(W - 1, x + w - 1)]), top = Math.max(92, base - 22 - (r() * r() * 150 | 0) - (r() * 30 | 0)); for (let i = x; i < Math.min(W, x + w); i++) { surf[i] = top; bld[i] = id; street[i] = base; } id++; x += w + (r() < 0.3 ? 0 : 12 + (r() * 26 | 0)); }
      for (let x = 0; x < W; x++) if (!bld[x]) surf[x] = street[x];
    }
    if (B.station) {                                                      // decks at set heights, joined by ramps or the odd sheer wall
      const wall = new Uint8Array(W + 1); let x = 0;
      while (x < W) { const w = 24 + (r() * 70 | 0), hh = clamp(Math.round(surf[Math.min(W - 1, x + (w >> 1))] / 12) * 12 + ((r() * 3 | 0) - 1) * 12, 96, H - 80); if (r() < 0.25) wall[x] = 1; for (let i = x; i < Math.min(W, x + w); i++) surf[i] = hh; x += w; }
      for (x = 1; x < W; x++) if (!wall[x] && surf[x] < surf[x - 1] - 2) surf[x] = surf[x - 1] - 2;
      for (x = W - 2; x >= 0; x--) if (!wall[x + 1] && surf[x] < surf[x + 1] - 2) surf[x] = surf[x + 1] - 2;
    }
    if (SOFT) for (let pass = 0; pass < 2; pass++) { for (let x = 1; x < W; x++) if (surf[x] < surf[x - 1] - 1) surf[x] = surf[x - 1] - 1; for (let x = W - 2; x >= 0; x--) if (surf[x] < surf[x + 1] - 1) surf[x] = surf[x + 1] - 1; }
    for (let x = 0; x < W; x++) {
      let s = clamp(Math.round(surf[x]), 84, H - 66);
      let k = H - 20 - n4(x / 80) * 30 - Math.max(0, n5(x / 60) - 0.74) * 240;   // bedrock, with the odd outcrop
      if (B.rocky) k = Math.min(k, s + 7 + n4(x / 26) * 24 - Math.max(0, n5(x / 40) - 0.6) * 60);
      if (B.noRock || B.plate) k = H;
      if (B.station) k = s;
      if (B.city) k = Math.max(k, street[x] + 8);
      if (B.bowl) { const e = Math.abs(x - W / 2) / (W / 2); k = H - 12 - e * e * 14 - Math.pow(e, 9) * H * 0.6; }   // a china bowl: thin floor, sides that rise past the jello
      k = Math.max(Math.round(k), B.bowl ? 0 : s - 12);
      if (k < s) s = k;
      surf[x] = s; rock[x] = k;
    }
    if (B.pile) cheesePile(r, surf, n6);
    else for (let x = 0; x < W; x++) for (let y = surf[x]; y < H; y++) {
      const d = y - surf[x]; let c;
      if (B.station) c = ROCK | panelShade(x, y, d) << 3;
      else if (B.city && y < rock[x] && y < H - FLOOR) {
        if (bld[x] && y < street[x]) {                                    // a tower: brick or concrete, with a window grid
          const id = bld[x], brick = hash2(id, 3) > 0.5, lx = x - (function () { let q = x; while (q > 0 && bld[q - 1] === id) q--; return q; })(), wy = d % 8, wx = lx % 7;
          if (d < 2) c = DIRT | 6 << 3;
          else if (lx > 1 && wx >= 2 && wx <= 4 && wy >= 3 && wy <= 6 && bld[Math.min(W - 1, x + 2)] === id) c = DIRT | (hash2(id * 31 + (lx / 7 | 0), d / 8 | 0) < (ENV.time === 'day' ? 0.08 : 0.4) ? 5 : 4) << 3;
          else c = DIRT | (brick ? (wy === 0 || (x + (d >> 2 & 1) * 3) % 6 === 0 && wy % 4 ? 3 : 2) : (wy === 0 ? 1 : 0)) << 3;
        } else { const g = y - street[x]; c = DIRT | (g < 2 ? 6 : g === 2 ? 4 : g > 5 && g % 9 === 0 ? 4 : 1) << 3; }   // the street and what is under it
      }
      else if ((B.bowl || B.plate) && (y >= rock[x] || y >= H - FLOOR)) c = ROCK | (y - Math.min(rock[x], H - FLOOR) < 2 ? 5 : (y + (x >> 1)) % 9 === 0 ? 1 : 0) << 3;   // glazed china
      else if (y >= rock[x] || y >= H - FLOOR) c = ROCK | (((n6(x * 0.31 + y * 0.17) * 6) | 0) + ((x * 3 + y * 5) % 17 === 0 ? 1 : 0)) % 6 << 3;
      else if (d < B.topD + (n6(x * 0.9) > 0.6 ? 1 : 0)) c = DIRT | GRASS << 3;
      else if (B.holes) c = DIRT | ((n6(x * 0.7 + y * 0.9) > 0.66 ? 1 : 0) + (n6(x * 0.05 + y * 0.04) > 0.55 ? 1 : 0)) << 3;
      else if (B.jello) c = DIRT | clamp((d / 20 | 0) + (n6(x * 0.21 + y * 0.33) > 0.8 ? 1 : 0), 0, 5) << 3;
      else c = DIRT | clamp(((d + n6(x * 0.13) * 22) / 13 | 0) % 4 + (n6(x * 0.7 + y * 0.9) > 0.62 ? 1 : 0) + (d > 60 ? 1 : 0), 0, 5) << 3;
      G[y * W + x] = c;
    }
    if (B.holes) for (let k = 0, n = W / 7 | 0; k < n; k++) {               // the holes
      const hx = 6 + (r() * (W - 12) | 0), hy = surf[hx] + 2 + (r() * (H - FLOOR - surf[hx]) | 0), hr = 3 + r() * r() * 11, sq = 0.8 + r() * 0.4;
      for (let y = -hr | 0; y <= hr; y++) for (let x = -hr - 2 | 0; x <= hr + 2; x++) {
        const px = hx + x, py = hy + y; if (px < 0 || px >= W || py < 0 || py >= H - FLOOR || (G[py * W + px] & 7) === ROCK) continue;
        const q = x * x * sq + y * y / sq, i = py * W + px;
        if (q < hr * hr) G[i] = 0; else if (q < (hr + 1.6) * (hr + 1.6) && (G[i] & 7) === DIRT && y > 0) G[i] = DIRT | 3 << 3;   // a shaded lower lip
      }
    }
    for (let k = 0, n = B.mudN ? B.mudN - 1 + (r() * 3 | 0) : 0; k < n; k++) {   // mud pockets
      const mx = 30 + (r() * (W - 60) | 0), my = surf[mx] + (r() * 26 | 0), mr = 10 + r() * 12;
      for (let y = -mr - 4 | 0; y <= mr + 4; y++) for (let x = -mr - 4 | 0; x <= mr + 4; x++) {
        const px = mx + x, py = my + y; if (px < 0 || px >= W || py < 0 || py >= H) continue;
        const i = py * W + px;
        if ((G[i] & 7) === DIRT && x * x + y * y * 1.6 < mr * mr * (0.6 + n6(px * 0.2 + py * 0.3) * 0.8)) G[i] = MUD | (G[i] & 0x38);
      }
    }
    if (r() < B.waterP) {                                                 // water in the low ground, with a muddy bed
      const sorted = Array.from(surf).sort(function (a, b) { return a - b; }), wl = sorted[Math.floor(W * (B.sea ? 0.55 : 0.8 + r() * 0.08))];
      for (let x = 0; x < W; x++) {
        if (surf[x] <= wl) continue;
        for (let y = wl; y < surf[x]; y++) G[y * W + x] = WATER | ((x + y) & 1) << 3;
        if (!SOFT) for (let y = surf[x]; y < surf[x] + 3 && y < H; y++) if ((G[y * W + x] & 7) === DIRT) G[y * W + x] = MUD | (r() * 4 | 0) << 3;
      }
    }
    for (let i = 0; i < (SOFT ? 320 : 160); i++) tick();   // let mud and sand find their slope before anyone sets up on them
    cityBld = B.city ? bld : null; cityStreet = B.city ? street : null; shocks = []; cityOut = 0; hillsDark = []; blinkT.fill(-99); if (B.city) cityLights(true);
  }

  // ---------- the material simulation ----------
  let tickN = 0, moves = 0, fireN = 0;
  function tick() {
    const dirx = (tickN++ & 1) ? 1 : -1; let mv = 0, fn = 0;
    let top = 0; const end = W * (H - 1); while (top < end && G[top] === 0) top++;   // nothing but air above the highest thing on the field: no need to walk it
    for (let y = H - 2, yTop = (top / W) | 0; y >= yTop; y--) {
      const row = y * W; let x = dirx > 0 ? 0 : W - 1;
      for (let k = 0; k < W; k++, x += dirx) {
        const i = row + x, c = G[i];
        if (c === 0) continue;
        const m = c & 7; if (m === ROCK) continue;
        const b = i + W, cb = G[b], mb = cb & 7;
        if (m === DIRT && FIRM) {                                        // cheese and jello hold; only a stray crumb drops
          if (cb === 0 && x > 0 && x < W - 1 && G[i - 1] === 0 && G[i + 1] === 0) { G[b] = (c & 0x38) | LOOSE; G[i] = 0; mv++; }
        } else if (m === DIRT && !SOFT) {
          if (cb === 0) { if (!cityStreet || y >= cityStreet[x]) { G[b] = (c & 0x38) | LOOSE; G[i] = 0; mv++; } }   // a tower's fabric hangs together: see cityStand
          else if (mb === WATER) { if (rnd() < 0.5) { G[b] = (c & 0x38) | LOOSE; G[i] = cb; } mv++; }
          else if (mb === FIRE) { G[b] = (c & 0x38) | LOOSE; G[i] = cb; mv++; }
        } else if (m === LOOSE || m === DIRT) {                            // on sand and dust everything is loose
          if (cb === 0) { G[b] = c; G[i] = 0; mv++; continue; }
          if (mb === WATER) { if (rnd() < 0.6) { G[b] = c; G[i] = cb; } mv++; continue; }
          if (mb === FIRE) { G[b] = c; G[i] = cb; mv++; continue; }
          let d = rnd() < 0.5 ? 1 : -1, went = false;
          for (let t = 0; t < 2 && !went; t++, d = -d) {
            const nx = x + d; if (nx < 0 || nx >= W) continue;
            const cj = G[b + d], cs = G[i + d];
            if ((cj === 0 || (cj & 7) === WATER) && (cs === 0 || (cs & 7) === WATER)) { G[b + d] = c; G[i] = cj; mv++; went = true; }
          }
          if (!went && !SOFT) {   // at rest: pack down, or turn to mud where it is wet
            const wet = (x > 0 && (G[i - 1] & 7) === WATER) || (x < W - 1 && (G[i + 1] & 7) === WATER) || (y > 0 && (G[i - W] & 7) === WATER);
            G[i] = (c & 0x38) | (wet ? MUD : JELLO && rnd() < 0.45 ? GOO : DIRT);   // a loosened crumb of jello as often as not runs
          }
        } else if (m === MUD) {
          if (cb === 0) { G[b] = c; G[i] = 0; mv++; continue; }
          if (mb === WATER) { if (rnd() < 0.35) { G[b] = c; G[i] = cb; } mv++; continue; }
          if (mb === FIRE) { G[b] = c; G[i] = cb; mv++; continue; }
          if (rnd() < 0.3) {
            let d = rnd() < 0.5 ? 1 : -1, went = false;
            for (let t = 0; t < 2 && !went; t++, d = -d) for (let n = 1; n <= 3; n++) {
              const nx = x + d * n; if (nx < 0 || nx >= W) break;
              const cs = G[i + d * n]; if (cs !== 0 && (cs & 7) !== WATER) break;
              const cj = G[b + d * n];
              if (cj === 0 || (cj & 7) === WATER) { const o = G[i + d]; G[i + d] = c; G[i] = o; mv++; went = true; break; }
            }
          }
        } else if (m === WATER) {
          if (cb === 0) { G[b] = c; G[i] = 0; mv++; continue; }
          let d = rnd() < 0.5 ? 1 : -1, went = false;
          for (let t = 0; t < 2 && !went; t++, d = -d) for (let n = 1; n <= 240; n++) {   // looks a long way along its own level for somewhere lower: a pond finds its level in a second or two
            const nx = x + d * n; if (nx < 0 || nx >= W) break;
            if (G[i + d * n] !== 0) break;
            if (G[b + d * n] === 0) { if (n <= 5) G[b + d * n] = c; else G[i + d * Math.min(n - 1, 36)] = c; G[i] = 0; mv++; went = true; break; }   // down a slope it still runs a few cells a tick; across open, level water it skims up to 36
          }
        } else if (m === GOO) {                                            // runny jello or molten cheese: water's ways, only thick and slow (10b-water.js)
          if (cb === 0) { if (rnd() < 0.75) { G[b] = c; G[i] = 0; } mv++; continue; }
          if (mb === WATER) { if (rnd() < 0.3) { G[b] = c; G[i] = cb; } mv++; continue; }   // heavier than water: sinks through it
          if (!JELLO && y > 0) { const up = G[i - W]; if ((up & 7) === WATER) { if (rnd() < 0.06) { G[i - W] = 0; if (vrnd() < 0.4) steam(x, y - 1); } } else if (up === 0 && vrnd() < 0.0012) gooWisp(x, y); }   // molten cheese boils off water and gives off a little heat
          if (rnd() < (JELLO ? 0.35 : 0.22)) {
            let d = rnd() < 0.5 ? 1 : -1, went = false;
            for (let t = 0; t < 2 && !went; t++, d = -d) for (let n = 1; n <= 3; n++) {
              const nx = x + d * n; if (nx < 0 || nx >= W) break;
              if (G[i + d * n] !== 0) break;
              if (G[b + d * n] === 0) { if (n === 1) G[b + d] = c; else G[i + d] = c; G[i] = 0; mv++; went = true; break; }
            }
          }
        } else if (m === FIRE) {
          fn++;
          if (mb === WATER || (x > 0 && (G[i - 1] & 7) === WATER) || (x < W - 1 && (G[i + 1] & 7) === WATER) || (y > 0 && (G[i - W] & 7) === WATER)) { G[i] = 0; if (vrnd() < 0.3) steam(x, y); continue; }
          let f = c;
          if (rnd() < 0.034) { const left = (c >> 3) - 1; if (left < 0) { G[i] = 0; continue; } f = FIRE | left << 3; G[i] = f; }
          if (cb === 0) { G[b] = f; G[i] = 0; mv++; continue; }
          if (FIRM && rnd() < (JELLO ? 0.12 : 0.05)) melt(i, x);              // napalm runs jello in a moment, and slowly melts cheese
          if (rnd() < 0.03) { if (mb === DIRT || mb === LOOSE) G[b] = mb | SCORCH << 3; else if (mb === MUD) G[b] = DIRT | SCORCH << 3; }   // scorches earth, bakes mud dry
          if (y > 0 && G[i - W] === 0 && vrnd() < 0.02) flame(x, y);
          let d = rnd() < 0.5 ? 1 : -1, went = false;
          for (let t = 0; t < 2 && !went; t++, d = -d) for (let n = 1; n <= 10; n++) {
            const nx = x + d * n; if (nx < 0 || nx >= W) break;
            if (G[i + d * n] !== 0) break;
            if (G[b + d * n] === 0) { if (n <= 3) G[b + d * n] = f; else G[i + d * 3] = f; G[i] = 0; mv++; went = true; break; }
          }
        }
      }
    }
    moves = mv; fireN = fn; return mv;
  }

  // ---------- city lights ----------
  // A lit window is a block of lit cells three wide and four tall. One that has lost any part of itself goes dark, and every other
  // light in that tower blinks out together a couple of times, as if a breaker had tripped. The blink is in the drawing only
  // (cityBld says which tower each column belongs to, blinkT when each tower was last hit, blinkDark which are dark this frame).
  const LIT = DIRT | 5 << 3, GLASS = DIRT | 4 << 3;
  let cityStreet = null, shocks = [], cityOut = 0, outBack = null, hillsDark = [];   // street level by column; nuclear shock fronts still spreading; the blackout (1 out, back on at outBack)
  let litSeen = null, cityBld = null, blinkT = new Float64Array(256).fill(-99), blinkDark = new Uint8Array(256), blinkAny = false;
  function blinkFrame() {                                                 // out for a moment, back, out again, and sometimes a third time
    blinkAny = false; if (!cityBld) return;
    if (cityDarkNow()) { blinkDark.fill(1); blinkAny = true; return; }
    for (let id = 1; id < 256; id++) { const t = time - blinkT[id]; blinkDark[id] = t >= 0 && (t < 0.11 || (t > 0.26 && t < 0.4) || (id % 3 === 0 && t > 0.95 && t < 1.03)) ? 1 : 0; if (blinkDark[id]) blinkAny = true; }
  }
  function cityLights(quiet) {                                            // quiet: at the start, when part-windows at the edges of towers are only tidied away
    if (!litSeen || litSeen.length !== G.length) litSeen = new Uint8Array(G.length); else litSeen.fill(0);
    const st = [];
    for (let i = 0, n = G.length; i < n; i++) {
      const c = G[i];
      if (c === (LOOSE | 5 << 3)) { G[i] = LOOSE | 4 << 3; continue; }      // rubble does not stay lit
      if (c !== LIT || litSeen[i]) continue;
      const cells = []; let x0 = 1e9, x1 = -1, y0 = 1e9, y1 = -1; st.length = 0; st.push(i); litSeen[i] = 1;
      while (st.length && cells.length < 40) {
        const j = st.pop(), x = j % W, y = (j / W) | 0; cells.push(j); if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
        if (x > 0 && G[j - 1] === LIT && !litSeen[j - 1]) { litSeen[j - 1] = 1; st.push(j - 1); } if (x < W - 1 && G[j + 1] === LIT && !litSeen[j + 1]) { litSeen[j + 1] = 1; st.push(j + 1); }
        if (y > 0 && G[j - W] === LIT && !litSeen[j - W]) { litSeen[j - W] = 1; st.push(j - W); } if (y < H - 1 && G[j + W] === LIT && !litSeen[j + W]) { litSeen[j + W] = 1; st.push(j + W); }
      }
      if (!(cells.length === 12 && x1 - x0 === 2 && y1 - y0 === 3)) { for (let k = 0; k < cells.length; k++) G[cells[k]] = GLASS; const id = cityBld ? cityBld[x0] & 255 : 0; if (!quiet && id && time - blinkT[id] > 2.5) blinkT[id] = time + 0.05; }
    }
  }
  // A nuclear burst over the city. Inside the fireball the towers are simply gone (the street stays). Further out the pressure
  // wave guts them as it passes: floors, glass and infill go to dust and only the upright walls are left standing, scorched.
  // And the power fails: every light in the city, near and far, is out until three seconds into the next turn, then stutters back.
  function cityNuke(x, y, r, dur) {
    if (!cityBld || !cityStreet) return;
    const R = Math.round(r * 1.15);
    for (let dx = -R; dx <= R; dx++) {
      const px = x + dx; if (px < 0 || px >= W) continue;
      const h = Math.sqrt(R * R - dx * dx) | 0, y1 = Math.min(cityStreet[px] - 1, y + h);
      for (let py = Math.max(0, y - h); py <= y1; py++) { const i = py * W + px, m = G[i] & 7; if (m === DIRT || m === LOOSE) G[i] = 0; }
    }
    for (let dx = -R; dx <= R; dx++) { const px = x + dx; if (px < 0 || px >= W) continue; blowColumn(px, dx < 0 ? -1 : 1); erodeColumn(px, dx < 0 ? -1 : 1, 1); }   // the wave goes every way, down as well: what is left of a tower under (or over) the fireball loses its glass and is chipped and charred at full strength
    shocks.push({ x: x, r0: r, t: 0, dur: dur * 0.6, last: R });
    cityOut = 1; outBack = null; darkHills();
  }
  // What the wave does to a tower it reaches. First the glass goes, every pane. Then, a few columns behind the front, the fabric
  // round each opening is chipped back and charred: more of it the nearer the burst, and more again each time the city is hit,
  // until walls and floors are eaten through. What then has no way down to the ground falls (cityStand).
  function blowColumn(px, dir) {
    if (!cityBld[px]) return;
    for (let py = 0, y1 = cityStreet[px], n = 0; py < y1; py++) {
      const i = py * W + px, c = G[i]; if (c !== LIT && c !== GLASS) continue;
      G[i] = 0; if (++n % 5 === 0 && smokes.length < 400) puff(px, py, 2 + vrnd() * 3, 1.2 + vrnd() * 1.6, dir * (20 + vrnd() * 36), -3 - vrnd() * 8, vrnd() * 0.12, vrnd() < 0.5 ? '#9a968c' : '#6e6a66');
    }
  }
  function erodeColumn(px, dir, k) {                                      // k: 1 at the fireball's edge, falling to 0 where the wave gives out
    if (px < 1 || px >= W - 1 || !cityBld[px]) return;
    const pGo = 0.1 + 0.3 * k, gone = [];
    for (let py = 1, y1 = cityStreet[px]; py < y1; py++) {
      const i = py * W + px; if ((G[i] & 7) !== DIRT) continue;
      if (G[i - 1] !== 0 && G[i + 1] !== 0 && G[i - W] !== 0 && G[i + W] !== 0) continue;   // only what faces an opening
      const q = rnd(); if (q < pGo) gone.push(i); else if (q < pGo + 0.5) G[i] = DIRT | 7 << 3;
    }
    for (let n = 0; n < gone.length; n++) { G[gone[n]] = 0; if (n % 4 === 0 && smokes.length < 420) puff(px, (gone[n] / W) | 0, 2 + vrnd() * 2.5, 1 + vrnd() * 1.4, dir * (14 + vrnd() * 26), -2 - vrnd() * 7, vrnd() * 0.2, '#8a867c'); }
  }
  function updateShocks() {
    for (let k = shocks.length - 1; k >= 0; k--) {
      const s = shocks[k]; s.t += DT; const q = Math.min(1, s.t / s.dur), ring = s.r0 * (0.6 + 2.8 * q), far = s.r0 * 3.4, lag = 5;
      for (let d = Math.floor(s.last) + 1; d <= ring + (q >= 1 ? lag : 0); d++) {
        if (d <= ring) { if (s.x - d >= 0) blowColumn(s.x - d, -1); if (s.x + d < W) blowColumn(s.x + d, 1); }
        const e = d - lag; if (e > s.r0) { const kk = clamp(1 - (e - s.r0) / (far - s.r0), 0, 1); erodeColumn(s.x - e, -1, kk); erodeColumn(s.x + e, 1, kk); }
      }
      if (ring > s.last) s.last = Math.floor(ring);
      if (q >= 1) shocks.splice(k, 1);
    }
  }
  // A tower stands as long as its walls and floors join up, square on (not corner to corner), all the way down to something solid:
  // the street, or rubble lying on it. Whatever has lost that falls as rubble. So a tower can be holed, hollowed and left as a frame,
  // and comes down a piece at a time as the pieces are cut loose.
  let standSeen = null, standStack = null;
  function cityStand() {
    if (!cityStreet || cityStreet.length !== W) return;
    if (!standSeen || standSeen.length !== G.length) { standSeen = new Uint8Array(G.length); standStack = new Int32Array(G.length); } else standSeen.fill(0);
    let sp = 0;
    for (let x = 0; x < W; x++) for (let y = cityStreet[x] - 1; y >= 0; y--) {   // footings: fabric with something solid under it that is not more fabric
      const i = y * W + x; if ((G[i] & 7) !== DIRT) continue;
      const below = G[i + W], mb = below & 7;
      if (below !== 0 && mb !== WATER && mb !== FIRE && (y + 1 >= cityStreet[x] || mb !== DIRT) && !standSeen[i]) { standSeen[i] = 1; standStack[sp++] = i; }
    }
    while (sp) {
      const j = standStack[--sp], x = j % W, y = (j / W) | 0;
      if (x > 0 && !standSeen[j - 1] && (G[j - 1] & 7) === DIRT && y < cityStreet[x - 1]) { standSeen[j - 1] = 1; standStack[sp++] = j - 1; }
      if (x < W - 1 && !standSeen[j + 1] && (G[j + 1] & 7) === DIRT && y < cityStreet[x + 1]) { standSeen[j + 1] = 1; standStack[sp++] = j + 1; }
      if (y > 0 && !standSeen[j - W] && (G[j - W] & 7) === DIRT) { standSeen[j - W] = 1; standStack[sp++] = j - W; }
      if (y + 1 < cityStreet[x] && !standSeen[j + W] && (G[j + W] & 7) === DIRT) { standSeen[j + W] = 1; standStack[sp++] = j + W; }
    }
    for (let x = 0; x < W; x++) for (let y = cityStreet[x] - 1; y >= 0; y--) { const i = y * W + x, c = G[i]; if ((c & 7) === DIRT && !standSeen[i]) G[i] = (c & 0x38) | LOOSE; }
  }
  function cityDarkNow() {                                                // out; then, coming back: on, off, on, off, on for good
    if (!cityOut) return false;
    if (outBack === null || time < outBack) return true;
    const t = time - outBack; if (t > 0.95) { cityOut = 0; return false; }
    return (t > 0.08 && t < 0.3) || (t > 0.4 && t < 0.62) || (t > 0.7 && t < 0.95);
  }
  function darkHills() {                                                  // the skyline behind with its windows out: a copy of each layer, made the first time it is wanted
    hillsDark = hills.map(function (h) {
      const c = document.createElement('canvas'); c.width = h.c.width; c.height = h.c.height; const g = c.getContext('2d'); g.drawImage(h.c, 0, 0);
      try {
        const im = g.getImageData(0, 0, c.width, c.height), d = new Uint32Array(im.data.buffer); let wall = abgr(shadeHex(h.col, 0.8));
        for (let i = 0; i < d.length; i++) {                              // a lit window is the one warm, bright thing on a cold wall, whatever the hour has tinted it: paint it the colour of the wall beside it
          const v = d[i], rr = v & 255, bb = v >> 16 & 255; if ((v >>> 24) < 200) continue;
          if (rr > 140 && rr - bb > 50) d[i] = wall; else wall = v;
        }
        g.putImageData(im, 0, 0);
      } catch (e) { /* leave the copy as it is */ }
      return { src: h.c, c: c };
    });
  }
  // ---------- sound and effects ----------
  const AU = window.FFEAudio || null;
  function snd(name, arg) { if (AU) AU.sfx(name, arg); }
  let smokes = [], lights = [];
  // an ember: cools from white through yellow and red, bounces once or twice off the ground
  function ember(x, y, vx, vy, life, g) { if (sparks.length < 900) sparks.push({ x: x, y: y, vx: vx, vy: vy, life: life, max: life, hot: true, g: g === undefined ? 1 : g }); }
  function smoke(x, y, r, life, vx, vy, wait, hot) { if (smokes.length < 440) smokes.push({ x: x, y: y, vx: vx || 0, vy: vy || 0, r: r, life: life, max: life, wait: wait || 0, hot: !!hot }); }
  function light(x, y, r, dur, k) { lights.push({ x: x, y: y, r: r, t: 0, dur: dur, k: k || 1 }); }
  function flame(x, y) { if (vrnd() < 0.7) ember(x + 0.5, y - 1, (vrnd() - 0.5) * 12, -14 - vrnd() * 22, 0.25 + vrnd() * 0.45, -0.12); else smoke(x, y - 2, 1.5 + vrnd() * 1.5, 0.8 + vrnd() * 0.8, 0, -8); }
  function steam(x, y) { sparks.push({ x: x, y: y, vx: (vrnd() - 0.5) * 14, vy: -18 - vrnd() * 20, life: 0.5 + vrnd() * 0.5, col: '#e8f4ff', g: -0.05 }); if (vrnd() < 0.2) snd('steam'); }
  let beams = [], bullets = [], discoN = 0, mines = [], strikes = [], planes = [], cones = [], balls = [], salvos = [];
  function puff(x, y, r, life, vx, vy, wait, col) { smoke(x, y, r, life, vx, vy, wait); if (smokes.length) smokes[smokes.length - 1].col = col; }
  const HEAT = ['#5a4660', '#d8483e', '#ff9a3c', '#ffe27a', '#ffffff'];

  // GENERATED by build.sh from lines-fire.txt and lines-death.txt: edit those, not this file
  const SAY_FIRE = ["FIRE IN THE HOLE!", "EAT THIS!", "SPECIAL DELIVERY!", "INCOMING!", "HOLD STILL!", "SAY CHEESE!", "KNOCK KNOCK!", "CATCH!", "THIS ONE HAS YOUR NAME ON IT", "RETURN TO SENDER", "DUCK!", "HEADS UP!", "WITH LOVE", "NOTHING PERSONAL", "SURPRISE!", "FORE!", "FETCH!", "RING RING. IT'S FOR YOU", "HOPE YOU PACKED A HELMET", "DINNER IS SERVED", "SIGNED, SEALED, DELIVERED", "YOU MIGHT FEEL A PINCH", "SMILE FOR THE CAMERA", "GOING UP!", "MAIL CALL!", "TRY DODGING THIS", "I NEVER MISS. MOSTLY", "WINDAGE? WHAT WINDAGE", "GRAVITY, DO YOUR THING", "LOOK OUT BELOW!", "BOMBS AWAY!", "HAVE A NICE DAY", "SORRY IN ADVANCE", "SORRY, NOT SORRY", "THIS WILL ONLY HURT A LOT", "OPEN WIDE!", "PULL!", "HERE COMES THE BOOM", "RANGE: PERFECT. PROBABLY", "ONE SHELL, EXTRA CRISPY", "TRUST THE MATH", "I DID THE MATH", "I DID NOT DO THE MATH", "CLOSE YOUR EYES", "YOU'LL LOVE THIS ONE", "TAG, YOU'RE IT", "STEADY... STEADY...", "ADJUST FIRE!", "FIRE FOR EFFECT!", "SPLASH, OVER", "DANGER CLOSE!", "ON THE WAY!", "SHOT, OVER", "SEND IT!", "FULL SEND!", "LET IT RIP!", "LIGHT 'EM UP!", "ROUNDS COMPLETE", "TIME ON TARGET", "GOOD NIGHT!", "LIGHTS OUT!", "SWEET DREAMS", "DON'T BLINK", "WATCH THE BIRDIE", "PARDON MY REACH", "LONG DISTANCE CALL", "THINKING OF YOU", "MISSED ME? I WON'T", "MY TURN", "PAYBACK TIME", "THAT'S FOR LAST ROUND", "NOW IT'S PERSONAL", "FOR SCIENCE!", "FOR GLORY!", "FOR THE HIGH GROUND!", "AIM IS A SUGGESTION", "HOPE THIS LANDS", "PLEASE HIT SOMETHING", "WHO NEEDS A RANGEFINDER", "HIGH AND MIGHTY", "LOW AND FAST", "OVER THE HILL IT GOES", "UP, UP AND AWAY", "WHAT GOES UP...", "SAY HELLO TO MY SHELL", "KEEP THE CHANGE", "PAID IN FULL", "NO REFUNDS", "ONE WAY TICKET", "EXPRESS SHIPPING", "HANDLE WITH CARE", "FRAGILE: THIS SIDE BOOM", "BATTERIES INCLUDED", "SOME ASSEMBLY REQUIRED", "YOU ORDERED THE BOOM?", "TASTE THE RAINBOW", "HOT POTATO!", "IT'S RAINING STEEL", "ARTILLERY SAYS HI", "THE KING OF BATTLE CALLS", "FEELING LUCKY?", "HERE GOES NOTHING", "WATCH THIS", "HOLD MY FUEL CAN", "BOOM TIME", "MAY THE SHELL BE WITH YOU", "USE THE FORCE? I BROUGHT ARTILLERY", "THAT'S NO MOON. THAT'S MY SHELL", "YOUR SHIELD CAN'T REPEL THIS PUN", "UNLIMITED FIREPOWER!", "DO OR DO NOT. THERE IS NO COVER", "HASTA LA VISTA, TANKY", "COME WITH ME IF YOU WANT TO MISS", "GET TO THE CRATER!", "IF IT HAS TREADS, WE CAN HIT IT", "I LOVE THE SMELL OF SHELLS AT DAWN", "YOU CAN'T HANDLE THE BOOM!", "GO AHEAD, MAKE MY CRATER", "THIS IS MY BOOM TUBE!", "WITNESS MY WINDAGE!", "WHAT A LOVELY DAY FOR ARTILLERY", "ROAD? I'LL MAKE YOU A ROAD", "WHERE WE'RE GOING, WE NEED SHELLS", "YOU SHALL NOT PARK!", "ONE SHELL TO RULE THEM ALL", "AND MY TANK!", "FLY, YOU LITTLE SHELL!", "MY NAME IS INIGO MONTANKA", "INCONCEIVABLE WINDAGE!", "AS YOU WISH. WITH ARTILLERY", "RELEASE THE KRA-TANK!", "TO INFINITY AND YOUR TANK!", "YOU'VE GOT A SHELL IN ME", "WITH GREAT POWER COMES BIG RECOIL", "I CAN DO THIS ALL ROUND", "TANK SMASH!", "I AM GROOT. THIS IS BOOM", "YOU WOULDN'T LIKE ME WHEN I AIM", "ENGAGE! THE OTHER KIND", "SET PHASERS TO CRATER", "RESISTANCE IS EXPENSIVE", "EXTERMI-TANK!", "WHO YA GONNA CALL? FIRE SUPPORT!", "YABBA DABBA BOOM!", "IT'S DANGEROUS TO GO ALONE. CATCH!", "FINISH HIM! AFTER THE RELOAD", "HADOUKEN! WITH A FUSE", "ALL YOUR HILL ARE BELONG TO US", "LEEROY TANKINS!", "THE FLOOR IS LAVA. SHORTLY", "PARRY THIS, TANK WIZARD!", "TEAM ROCKET'S BLASTING YOU OFF!", "BATTERY, FIRE AT WILL!", "GRID SQUARE REMOVAL SERVICE", "TO WHOM IT MAY CONCERN: BOOM", "DEAR GRID COORDINATES...", "REQUEST DENIED. SHELL APPROVED", "RECON BY EXPLOSION", "SUPPRESSING FIRE! PROBABLY!", "WARNING SHOT. CENTER MASS", "ACCURACY THROUGH VOLUME", "CORRECTION: ALL OF THAT HILL", "FIRE MISSION: RUIN YOUR AFTERNOON", "DELIVERING TACTICAL DISAGREEMENT", "WHO SIGNED FOR THIS AMMO?", "PER MY LAST BARRAGE", "YIPPEE-KI-YAY, TIN CAN!", "WELCOME TO THE PARTY, TANK!", "I FEEL THE NEED... FOR RECOIL", "TALK TO ME, GUNNER", "NEGATIVE, GHOST RIDER. HILL'S FULL", "SHAKEN, NOT ARMOURED", "THE NAME'S BOOM. BIG BOOM", "LICENSE TO SHELL", "I'M MAKING YOU AN OFFERING OF LEAD", "LEAVE THE TANK. TAKE THE CANNOLI", "KEEP YOUR FRIENDS CLOSE. AIM FAR", "THIS BELONGS IN A CRATER!", "YOU CALL THAT A CANNON?", "THAT'LL DO, TANK. THAT'LL DO", "I VOLUNTEER AS ARTILLERY!", "MAY THE ODDS IGNORE THE WIND", "WELCOME TO JURASSIC SPARK", "HOLD ON TO YOUR TURRETS", "WE CAME. WE SAW. WE RELOADED", "DON'T CROSS THE TRAJECTORIES", "GREAT SCOTT! THAT'S A BIG SHELL", "FLUX CAPACITOR? NAH, GUNPOWDER", "BY THE POWER OF GUNPOWDER!", "AUTOTANKS, ROLL OUT!", "MORE THAN MEETS THE RANGEFINDER", "TURTLE POWER? TURRET POWER!", "COWABUNGA, TIN CAN!", "GO GO GADGET ARTILLERY!", "THUNDER! THUNDER! THUNDER-TANKS!", "BEHOLD! MY CRATER-INATOR!", "HEY, FERB! I KNOW WHAT TO FIRE", "OH YEAH! THERE GOES YOUR COVER", "WAKA WAKA. BOOM BOOM", "POCKET MONSTER? POCKET MORTAR!", "I CHOOSE YOU, HIGH EXPLOSIVE!", "IT'S SUPER EFFECTIVE! I HOPE", "FUS RO BOOM!", "HEY! LISTEN! INCOMING!", "THE SHELL IS A TRIUMPH", "NOW YOU'RE THINKING WITH MORTARS", "WOULD YOU KINDLY HOLD STILL?", "ROLL FOR INITIATIVE. I'LL FIRE", "I CAST HIGH EXPLOSIVE", "NATURAL TWENTY! MAYBE!", "THAT'S A LOT OF DAMAGE! PENDING", "BUT WAIT, THERE'S MORTAR!", "YOUR FREE TRIAL OF COVER IS OVER", "ACCEPT ALL COOKIES AND ONE SHELL", "ARTILLERY HAS ENTERED THE CHAT", "UNSUBSCRIBE FROM THIS!", "TOUCH GRASS. I'LL REMOVE IT", "CHECK YOUR SIX. AND YOUR ROOF", "STEEL RAIN, CLEAR FORECAST", "FIRE MISSION RECEIVED. GRINNING", "GUNNER, RUIN THAT ZIP CODE", "RANGE CONFIRMED BY PURE OPTIMISM", "ROGER THAT. REMOVING THAT", "ONE LESS HILL TO MARCH OVER", "ENGINEERS REQUESTED A SHORTCUT", "SENDING A STRONGLY WORDED SHELL", "THIS BRIEFING HAS A FUSE", "PLEASE ACKNOWLEDGE WITH A CRATER", "ALL CALLSIGNS, WATCH THIS ONE", "AMMO BUDGET EXPIRES TODAY", "THIS COUNTS AS FIELD TRAINING"];
  const SAY_DIE = ["TELL MY CREW I LOVE THEM", "I REGRET NOTHING", "I REGRET EVERYTHING", "WORTH IT", "NOT LIKE THIS", "OH NO", "WELL, THAT HAPPENED", "RUDE", "I JUST WASHED THIS TANK", "THAT'LL BUFF OUT", "TIS BUT A SCRATCH", "OUCH", "I'M OKAY! NO I'M NOT", "WHO PUT THAT THERE", "LUCKY SHOT", "I WAS LAGGING", "MY ARMOUR WAS A LIE", "SHOULD HAVE BOUGHT A SHIELD", "SHOULD HAVE MOVED", "I KNEW I SHOULD HAVE MOVED", "WHERE WAS MY PARACHUTE", "INSURANCE WON'T COVER THIS", "THE WARRANTY JUST EXPIRED", "I WANT A REFUND", "AVENGE ME!", "REMEMBER ME", "DELETE MY BROWSER HISTORY", "TELL MOM I TRIED", "SEE YOU NEXT ROUND", "I'LL BE BACK", "THIS ISN'T OVER", "GG", "GG, I GUESS", "NICE SHOT. I HATE IT", "GOOD SHOT, SADLY", "OKAY, THAT WAS GOOD", "I FELT THAT ONE", "IS IT HOT IN HERE?", "DO YOU SMELL SMOKE?", "THAT'S GOING TO LEAVE A MARK", "MAYDAY! MAYDAY!", "ABANDON TANK!", "EJECT! EJECT!", "THERE IS NO EJECT BUTTON", "MEDIC!", "MECHANIC!", "WHO'S DRIVING THIS THING", "I BLAME THE WIND", "I BLAME THE GUNNER", "I BLAME GRAVITY", "BLAME THE TERRAIN", "THE GROUND BETRAYED ME", "IT WAS THE MUD", "I SAW THAT COMING", "I DID NOT SEE THAT COMING", "FROM WHERE?!", "HOW?!", "WHY ME", "WHY IS IT ALWAYS ME", "EVERY TIME", "NOT AGAIN", "ONE MORE TURN, PLEASE", "I HAD A PLAN", "IT WAS A GOOD PLAN", "PLAN B, THEN", "SO CLOSE", "I WAS WINNING", "I HAD SO MUCH MONEY", "SPEND MY BOUNTY WISELY", "MY NUKE! I NEVER USED IT", "I WAS SAVING THAT SHELL", "TAKE CARE OF MY FUEL", "TELL THE SHOP I'M SORRY", "LIGHTS OUT FOR ME", "BEDTIME", "TIME FOR A NAP", "JUST RESTING", "I'LL WALK IT OFF", "I CAN'T FEEL MY TREADS", "THERE GO THE TREADS", "TURRET DOWN", "SCRAP METAL NOW", "RUST IN PEACE", "REST IN PIECES", "TANKS FOR NOTHING", "TANKS FOR THE MEMORIES", "TANK YOU VERY MUCH", "IT'S BEEN A BLAST", "GOING OUT WITH A BANG", "BOOM. THAT WAS ME", "WHAT A WAY TO GO", "AT LEAST IT WAS QUICK", "CURSE YOU!", "YOU'LL PAY FOR THAT", "I'LL HAUNT YOU", "MY GHOST WILL AIM BETTER", "SEE YOU IN THE SHOP", "CHEAP SHOT", "THAT'S CHEATING", "REPORTED", "UNINSTALLING", "NERF THAT WEAPON", "WORKING AS INTENDED", "I'M TOO OLD FOR THIS", "NOT THE FACE", "I LEFT THE OVEN ON", "WAS THAT YOUR BEST? ...YES", "I HAVE A BAD FEELING ABOUT THIS", "SO MUCH FOR THE HIGH GROUND", "THE FORCE WAS ON COOLDOWN", "THESE WERE THE TREADS YOU WANTED", "I FIND MY LACK OF ARMOUR DISTURBING", "HASTA LA VISTA... ME?", "I NEED YOUR BOOTS. MINE MELTED", "GAME OVER, TANK! GAME OVER!", "IT'S ONLY A FLESH WOUND", "WE'LL CALL IT A DRAW", "NOBODY EXPECTS THE ARMOUR FAILURE", "YOU'RE GONNA NEED A SMALLER COFFIN", "CLEVER GUNNER", "LIFE FINDS A WAY. I DIDN'T", "SPARED EVERY EXPENSE", "I CHOSE... POORLY", "WHY DID IT HAVE TO BE SHELLS?", "THERE'S NO PLACE LIKE THE GARAGE", "PAY NO ATTENTION TO THE BURNING TANK", "IF ONLY I HAD A SHIELD", "I DON'T FEEL SO ARMOURED", "I AM INEVITABLY SCRAP", "SO LONG, AND TANKS FOR ALL THE FISH", "MOSTLY HARMED", "DON'T PANIC? BIT LATE", "THIS IS FINE. THIS IS FIRE", "MY PLOT ARMOUR EXPIRED", "WORST. PARKING SPOT. EVER.", "D'OH! MY TANK!", "JINKIES! MY TREADS!", "ZOINKS! DIRECT HIT!", "MY OTHER TANK IS A DELOREAN", "SHOULD HAVE SET IT TO WUMBO", "RESPAWN ME UP, SCOTTY", "RED SHIRT. GREEN TANK. SAME PROBLEM", "THE CAKE WAS A LIE. SO WAS COVER", "ACHIEVEMENT UNLOCKED: CRATER", "PRESS F TO PAY FOR REPAIRS", "YOU DIED. YES, I NOTICED", "TASK FAILED EXPLOSIVELY", "MY FINAL FORM IS A CRATER", "I USED TO BE A TANK LIKE YOU", "HQ, REQUESTING A NEW EVERYTHING", "COMMAND, WE HAVE BECOME TERRAIN", "TACTICAL NAP COMMENCING", "RETREATING IN SEVERAL DIRECTIONS", "ARMOUR TEST COMPLETE. FAILED", "THAT WAS NOT A SMOKE SCREEN", "REQUESTING IMMEDIATE SPARE PARTS", "CREW STATUS: EXTRA CRISPY", "THE BRIEFING LEFT THIS PART OUT", "PROMOTED TO LANDMARK", "SOMEONE CANCEL MY AIR SUPPORT", "DOES THIS COUNT AS DIGGING IN?", "OH SH-... THERE GOES THE RADIO", "SON OF A BISCUIT!", "ROSEBUD... WAS MY CALLSIGN", "I SEE SCRAP PEOPLE", "HOUSTON, WE HAVE A CRATER", "FAILURE WAS APPARENTLY AN OPTION", "YOU HAD ME AT DIRECT HIT", "I'M THE KING OF THE... RUBBLE", "THERE WAS ROOM ON THAT HILL!", "ET PHONE ROADSIDE ASSISTANCE", "YOU'RE TEARING ME APART, TURRET!", "MY PRECIOUS... PAINT JOB", "ONE DOES NOT SIMPLY TANK THAT", "SECOND BREAKFAST IS CANCELLED", "SO THIS IS HOW MY WARRANTY DIES", "HELP ME, ROADSIDE KENOBI", "I WAS TWO DAYS FROM RETIREMENT", "THE DUDE DOES NOT SURVIVE", "THAT REALLY TIED THE WRECK TOGETHER", "I PICKED THE WRONG WEEK TO ENLIST", "STOP CALLING ME SHIRLEY", "THAT'S ALL, TANKS!", "TH-TH-THAT'S ALL MY ARMOUR!", "I KNEW I TOOK A WRONG TURN", "ACME ARMOUR. OF COURSE", "WHERE'S A GIANT UMBRELLA?", "CURSE YOU, PERRY THE ARTILLERY!", "MY CABBAGES! AND MY TANK!", "NOT VERY SUPER OF ME", "GUESS I WAS THE WEAKEST LINK", "AND FOR THAT REASON, I'M OUT", "WE WERE ON A CEASEFIRE!", "COULD I BE ANY MORE ON FIRE?", "NO RESPAWNS? IN THIS ECONOMY?", "THE SAVE POINT WAS WHERE?", "I FORGOT TO EQUIP THE ARMOUR", "MY DODGE ROLL WAS ON COOLDOWN", "THAT WAS A LOAD-BEARING TURRET", "STEALTH CHECK: NATURAL ONE", "I FAILED THE VIBE CHECK", "EMOTIONAL AND STRUCTURAL DAMAGE", "UNEXPECTED ITEM IN BLAST AREA", "PLEASE RATE YOUR DESTRUCTION", "EXTENDED WARRANTY? YES, PLEASE", "HQ, DEFINE MINOR DAMAGE", "REQUESTING PERMISSION TO FALL APART", "MARK MY POSITION. IT'S SMOKING", "THE ENEMY FOUND OUR WEAK SPOT: ME", "SEND A WRECKER. AND A BROOM", "MY TRANSFER JUST GOT APPROVED", "MISSION STATUS: DECORATIVE", "COMBAT INEFFECTIVE. VERY INEFFECTIVE", "THIS WILL REQUIRE A LOT OF FORMS", "I BECAME THE AFTER-ACTION REPORT", "THE SAFETY BRIEF WAS ABOUT ME", "SARGE IS GOING TO NOTICE THIS", "THAT WAS GOVERNMENT PROPERTY!"];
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
  // ---------- player names ----------
  // A player may type a name (the menu, beside the online controls). It shows instead of the colour's name wherever that names a
  // player: banners, the scoreboard, the shop, the lobby. On one device it is the human's when there is exactly one human in the
  // setup; online each seat has its own (the joiner sends it to the host, the host keeps `names` per colour and sends them round
  // with the lobby, the start and every snapshot). Only A-Z 0-9 space - _ . ! and at most 10 of them, here and from the network.
  const NAME_MAX = 10;
  function cleanName(s) { return String(s == null ? '' : s).toUpperCase().replace(/[^A-Z0-9 \-_.!]/g, '').replace(/ +/g, ' ').trim().slice(0, NAME_MAX).trim(); }
  let myName = cleanName(store('ffe-name')), names = [null, null, null, null, null, null, null, null];   // this device's player's name; online, the name in each seat
  function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return '&#' + c.charCodeAt(0) + ';'; }); }   // names are clean already; this is belt and braces for innerHTML
  function pName(p) { return (p && p.name) || p.col.name; }               // a player as the game calls them
  function tName(t) { return t.pl && t.pl.name ? t.pl.name : t.team.name; }
  function soloHuman() { let n = 0; for (let i = 0; i < 8; i++) if (setup[i] === 1) n++; return n === 1; }   // one device, one human: the name is theirs
  function slotName(i) { return NET.on ? names[i] || null : setup[i] === 1 && soloHuman() ? myName || null : null; }   // who drives colour i, as the lobby shows it
  function namesIn(list) { const out = [null, null, null, null, null, null, null, null]; if (Array.isArray(list)) for (let i = 0; i < 8; i++) out[i] = cleanName(list[i]) || null; return out; }
  function setMyName(v) {                                                 // the name box has been changed
    myName = cleanName(v); store('ffe-name', myName);
    if (NET.on) { if (NET.host) { const i = seats.indexOf(NET.me); if (i >= 0) names[i] = myName || null; netLobby(); } else netSend({ k: 'name', name: myName }, 1); }
    drawSetup();
  }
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

  // ---------- direct fire: rocket salvos, the plasma cannon, buckshot, flechettes, the trooper blaster, the mini ion gun ----------
  // Rockets, plasma balls, pellets and bolts are ordinary shells in `shots`, so shields, jello, walls, the camera and the AI's simShot
  // treat them like any other; this file adds how they leave the barrel, what they do each tick and what they do when they strike.
  // Pellets and bolts (s.range) ignore wind (s.jet), drop at s.drop of gravity, and are spent after s.range of travel.
  let dfRays = [], dfSndT = -1;                                           // mini ion beams under way; the last tick a pellet made a sound
  const DF_ZAP = { id: 'zap', r: 6, dmg: 12 }, DF_CHARGE = 0.45, DF_BURN = 1.6, DF_FADE = 0.2;
  const DF_R = Math.random;                                               // looks only (trails, glints), so off the shared dice
  // one round of a rocket salvo, rocket barrage, plasma cannon or blaster burst; false if the salvo is not one of these
  function dfVolley(t, sv) {
    const w = sv.w; if (!w.rocket && !w.pball && !w.bolt) return false;
    const m = muzzle(t), n = w.salvo - sv.left, rad = Math.PI / 180; let a = t.a * rad, v;
    if (w.bolt) { a += (rnd() - 0.5) * w.spread * rad; v = w.speed; }    // famously inaccurate, and the trigger does not care about the power dial
    else { if (w.fan) a += (rnd() - 0.5) * w.fan * rad; v = speedOf(t.p) * (1 + (rnd() * 2 - 1) * (w.rocket ? 0.05 : 0.02)); }
    const c = DM.cos(a), s = DM.sin(a), sh = { x: m.x, y: m.y, vx: c * v, vy: -s * v, w: w, own: t, t: 0, wet: false, kid: true };
    if (w.bolt) { sh.jet = true; sh.range = W * w.range; sh.run = 0; }
    shots.push(sh);
    if (w.rocket) {                                                       // a back-blast out of the rear of the tube, a lick of flame out of the front
      for (let i = 0; i < 4; i++) smoke(m.x - c * (14 + i * 4), m.y + s * (14 + i * 4), 1.5 + DF_R() * 2, 0.5 + DF_R() * 0.4, -c * (30 + DF_R() * 20), s * 30 - 6, 0);
      for (let i = 0; i < 5; i++) ember(m.x, m.y, c * (40 + DF_R() * 60) + (DF_R() - 0.5) * 40, -s * (40 + DF_R() * 60) + (DF_R() - 0.5) * 40, 0.12 + DF_R() * 0.15, 0.2);
      light(m.x, m.y, 18, 0.08); shake = Math.max(shake, 1);
      if (n % (w.gap < 0.08 ? 3 : 1) === 0) snd('rocket');                  // SOUND: rocket launch whoosh (short, punchy; plays every round of the barrage, every third of the salvo)
    } else if (w.pball) {
      for (let i = 0; i < 12; i++) sparks.push({ x: m.x, y: m.y, vx: c * 50 + (DF_R() - 0.5) * 80, vy: -s * 50 + (DF_R() - 0.5) * 80, life: 0.25 + DF_R() * 0.2, col: i & 1 ? '#4ff0ff' : '#ffffff', g: 0 });
      light(m.x, m.y, 44, 0.2, 1); shake = Math.max(shake, 2.5); snd('pball');   // SOUND: plasma cannon shot (a heavy electric thump)
    } else {
      for (let i = 0; i < 4; i++) sparks.push({ x: m.x, y: m.y, vx: c * 40 + (DF_R() - 0.5) * 50, vy: -s * 40 + (DF_R() - 0.5) * 50, life: 0.15 + DF_R() * 0.1, col: i & 1 ? '#ff4f4f' : '#ffd0d0', g: 0 });
      light(m.x, m.y, 16, 0.06); snd('blaster');                          // SOUND: blaster bolt ("pew", a little different each shot)
    }
    t.flash = 0; sv.next = w.cad ? 1 / (w.cad[0] + rnd() * (w.cad[1] - w.cad[0])) : w.gap || 0.13; --sv.left;   // the salvo is done at 0 (salvoStep); cad: rounds a second, uneven, like a finger on a trigger
    return true;
  }
  // the shotguns fire all at once; the mini ion gun charges up a beam
  function dfFire(t, w, m) {
    if (w.ray) { dfRays.push({ own: t, w: w, x: m.x, y: m.y, c: m.c, s: m.s, t: 0, len: 0, go: false, acc: [] }); light(m.x, m.y, 30, DF_CHARGE, 0.8); snd('ioncharge'); return; }   // SOUND: mini ion charge (shorter and higher than the ion cannon's)
    const rad = Math.PI / 180;
    for (let i = 0; i < w.pellets; i++) {
      const a = (t.a + (rnd() - 0.5) * w.spread) * rad, v = w.speed * (0.95 + rnd() * 0.1);
      shots.push({ x: m.x, y: m.y, vx: DM.cos(a) * v, vy: -DM.sin(a) * v, w: w, own: t, t: 0, wet: false, kid: true, jet: true, drop: w.drop || 0, range: W * w.range, run: 0 });
    }
    for (let i = 0; i < 14; i++) ember(m.x, m.y, m.c * (60 + DF_R() * 110) + (DF_R() - 0.5) * 50, -m.s * (60 + DF_R() * 110) + (DF_R() - 0.5) * 50, 0.12 + DF_R() * 0.18, 0.2);
    for (let i = 0; i < 4; i++) smoke(m.x + m.c * i * 3, m.y - m.s * i * 3, 2 + DF_R() * 2, 0.5 + DF_R() * 0.4, m.c * (20 - i * 4), -m.s * (20 - i * 4) - 4, i * 0.03);
    light(m.x, m.y, 30, 0.12); shake = Math.max(shake, w.r ? 3 : 2); snd(w.r ? 'shotgun' : 'flechette');   // SOUND: buckshot: a shotgun blast; flechette: a sharper, hissing crack
  }
  // each tick in flight, before the shells move: pellet drop and range, rocket smoke, plasma glow, and the mini ion beams
  function dfStep() {
    for (let i = shots.length - 1; i >= 0; i--) {
      const s = shots[i], w = s.w;
      if (s.range) {
        if (s.drop) s.vy += GRAV * DT * s.drop;
        const v = Math.sqrt(s.vx * s.vx + s.vy * s.vy); s.run += v * DT;
        if (s.run >= s.range || s.t > 4 || v < 40) {                      // spent: it just drops out of the fight (water soaks it up fast)
          shots.splice(i, 1); sparks.push({ x: s.x, y: s.y, vx: s.vx * 0.05, vy: 10, life: 0.3, col: w.bolt ? '#ff4f4f' : '#8a88a0', g: 0.5 }); continue;
        }
        if (w.bolt && (tickN & 1)) sparks.push({ x: s.x, y: s.y, vx: 0, vy: 0, life: 0.12, col: '#ff4f4f', g: 0 });
      } else if (w.rocket && !s.wet) {                                    // a rocket's motor: a short smoky trail and a flicker of flame
        ember(s.x - s.vx * 0.012, s.y - s.vy * 0.012, -s.vx * 0.2 + (DF_R() - 0.5) * 30, -s.vy * 0.2 + (DF_R() - 0.5) * 30, 0.08 + DF_R() * 0.1, 0.1);
        if (DF_R() < 0.4) smoke(s.x - s.vx * 0.02, s.y - s.vy * 0.02, 0.8 + DF_R() * (w.r > 6 ? 1.8 : 1), 0.35 + DF_R() * 0.35, -s.vx * 0.05, -s.vy * 0.05 - 3, 0);
      } else if (w.pball) {                                               // a plasma ball glows, and sheds sparks
        if ((tickN & 1) === 0) light(s.x, s.y, 28, 0.05, 0.9);
        if (sparks.length < 900) sparks.push({ x: s.x + (DF_R() - 0.5) * 4, y: s.y + (DF_R() - 0.5) * 4, vx: (DF_R() - 0.5) * 24, vy: (DF_R() - 0.5) * 24, life: 0.2 + DF_R() * 0.15, col: DF_R() < 0.5 ? '#4ff0ff' : '#c8fbff', g: 0 });
      }
    }
    if (dfRays.length) dfStepRays();
  }
  // a direct-fire shell that struck something: called by updateShots instead of burst for pellets, bolts and plasma balls
  // water flashed to steam around x, y (r: how wide); and jello melted: the middle gone, the rim left runny
  function dfBoil(x, y, r) {
    for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) { if (dx * dx + dy * dy > r * r + 1) continue; const px = x + dx, py = y + dy; if (px < 0 || px >= W || py < 0 || py >= H) continue; const i = py * W + px; if ((G[i] & 7) === WATER) { G[i] = 0; if (DF_R() < 0.12 && sparks.length < 900) steam(px, py); } }
  }
  function dfMelt(x, y, r) {
    for (let dy = -r - 1; dy <= r + 1; dy++) for (let dx = -r - 1; dx <= r + 1; dx++) { const d2 = dx * dx + dy * dy; if (d2 > (r + 1) * (r + 1) + 1) continue; const px = x + dx, py = y + dy; if (px < 0 || px >= W || py < 0 || py >= H - FLOOR) continue; const i = py * W + px, m = G[i] & 7; if (m !== DIRT && m !== LOOSE && m !== GOO) continue; G[i] = d2 <= r * r ? 0 : GOO | (G[i] & 0x38); }
  }
  function dfWet(x, y, r) { for (let dy = -r; dy <= r; dy += 3) for (let dx = -r; dx <= r; dx += 3) if ((cell(Math.round(x) + dx, Math.round(y) + dy) & 7) === WATER) return true; return false; }
  function dfHit(s) {
    if (vol) blame = cred(s);                                             // a volley: this pellet's firer (08b-volley.js)
    const w = s.w, x = Math.round(s.x), y = Math.round(s.y);
    if (w.pball) {                                                        // a real blast, with a plasma flare on top
      const wet = dfWet(s.x, s.y, w.r + 4), sm0 = smokes.length;
      burst(s.x, s.y, w, s); smokes.length = Math.min(smokes.length, sm0);   // plasma burns clean: no smoke off it
      if (wet) { dfBoil(x, y, Math.round(w.r * 0.6)); for (let k = 0; k < 26; k++) steam(x + (DF_R() - 0.5) * w.r * 1.6, y - DF_R() * w.r * 0.6); }   // but water it touches goes up as steam
      for (let k = 0; k < 24; k++) { const a = DF_R() * 6.283, v = 40 + DF_R() * 110; sparks.push({ x: x, y: y, vx: DM.cos(a) * v, vy: DM.sin(a) * v - 20, life: 0.3 + DF_R() * 0.4, col: k % 3 ? '#4ff0ff' : '#ffffff', g: 0.4 }); }
      light(x, y, 60, 0.3, 1); snd('pboom');                              // the bang has a crackle of electric shock on top
      for (let k = 0; k < 7; k++) { const a = DF_R() * 6.283, v = 10 + DF_R() * 22; epFx.push({ kind: 'pz', x: x + DM.cos(a) * 4, y: y + DM.sin(a) * 4, vx: DM.cos(a) * v, vy: DM.sin(a) * v - 8, r: 4 + DF_R() * 4, s: DF_R() * 9, t0: time, dur: 0.8 + DF_R() * 0.7 }); }   // little charged clouds drift out of it, arcing (drawn in 11c-emp-portal.js)
      return;
    }
    if (w.ray) { burst(s.x, s.y, DF_ZAP, s); return; }                   // a mini ion gun thrown out of a burning tank just pops
    if (state === 'flight' && hits.length < 80) hits.push(x, y);
    let t = hitsTank(s.x, s.y, s) || (s.shHit && s.shHit.alive ? s.shHit : null);   // or the energy dome it stopped at (12c-shields.js)
    if (!t) for (let i = 0; i < tanks.length; i++) { const o = tanks[i]; if (o.alive && o.sh && o.sh.kind === 'canopy' && Math.abs(x - o.x) <= 21 && y >= o.y - 37 && y <= o.y - 29) t = o; }   // came down on a canopy
    const sw = scaleW(w);
    if (t) {
      const n = (sw.dmg || 0) * (1 - (w.fall || 0) * Math.min(1, (s.run || 0) / (s.range || 1)));   // buckshot loses bite the further it has gone
      damage(t, n, s.vy > 150 || y < t.y - 22 ? t.y - 40 : t.y, false, w.energy ? 3 : 1);   // struck by the shot itself (and a bolt is energy)
    }
    if (sw.r) {                                                           // buckshot: a little pock in the ground
      const r = sw.r, r2 = r * r;
      for (let dy = -r - 1; dy <= r + 1; dy++) for (let dx = -r - 1; dx <= r + 1; dx++) {
        const px = x + dx, py = y + dy, d2 = dx * dx + dy * dy; if (px < 0 || px >= W || py < 0 || py >= H - FLOOR || d2 > (r + 1) * (r + 1)) continue;
        const i = py * W + px, c = G[i], m = c & 7; if (m === AIR || m === WATER || m === FIRE) continue;
        if (m === ROCK || d2 > r2) { if (m !== MUD && rnd() < 0.6) G[i] = m | SCORCH << 3; continue; }
        G[i] = 0; if (rnd() < 0.15) throwGrain(px, py, LOOSE | (c & 0x38), x, y, 60);
      }
    }
    const col = w.bolt ? '#ff4f4f' : t ? '#ffe27a' : ENV.b.top;
    for (let k = 0; k < (w.bolt ? 6 : 3); k++) sparks.push({ x: x, y: y, vx: -s.vx * 0.06 + (DF_R() - 0.5) * 50, vy: -s.vy * 0.06 - 15 - DF_R() * 30, life: 0.2 + DF_R() * 0.2, col: k & 1 ? col : '#ffffff', g: 0.8 });
    if (w.bolt) { light(x, y, 14, 0.08); if (!t && solid(cell(x, y)) && (G[y * W + x] & 7) !== ROCK && y < H - FLOOR) G[y * W + x] = (G[y * W + x] & 7) | SCORCH << 3; }   // a scorch mark, no crater
    if (!t && tickN !== dfSndT) { dfSndT = tickN; snd(ENV.b.station ? 'clink' : w.bolt ? 'steam' : 'thud'); }   // SOUND: pellet/dart/bolt hitting the ground (one per tick at most)
  }
  // ---- the mini ion gun: an ion beam along the barrel, right across the field. It boils its way into the ground ahead of it
  // (a few pixels a tick, never through bedrock), burns whatever tank stands in it and carries it along the way the beam runs.
  function dfReach(R, eat) {                                              // how far the beam gets now; eats up to `eat` pixels of ground on the way
    let d = 0; R.dome = null;
    for (; d < 2600; d++) {
      const x = R.x + R.c * d, y = R.y - R.s * d, ix = Math.round(x), iy = Math.round(y);
      if (ix < 0 || ix >= W || iy >= H - FLOOR || iy < -300) break;
      if (d > 4 && (R.dome = shDomeAt(x, y, R.own))) break;               // an energy shield stops the beam at its dome (12c-shields.js)
      if (iy < 0) continue;
      const c = G[iy * W + ix];
      if (!solid(c)) { if ((c & 7) === WATER) { for (let q = -2; q <= 2; q++) { const px = Math.round(x + R.s * q), py = Math.round(y + R.c * q); if (px >= 0 && px < W && py >= 0 && py < H && (G[py * W + px] & 7) === WATER) G[py * W + px] = 0; } if (DF_R() < 0.08) steam(ix, iy); } continue; }   // water in the beam is gone: steam
      if (eat <= 0) break;
      eat--;
      for (let q = -2; q <= 2; q++) {                                     // a slice across the beam
        const px = Math.round(x + R.s * q), py = Math.round(y + R.c * q); if (px < 0 || px >= W || py < 0 || py >= H - FLOOR) continue;
        const i = py * W + px, m = G[i] & 7; if (m === AIR) continue;
        if (m === ROCK) { if (rnd() < 0.12) G[i] = 0; else G[i] = ROCK | SCORCH << 3; continue; }
        G[i] = 0; if (DF_R() < 0.06) ember(px, py, (DF_R() - 0.5) * 60 - R.c * 30, -30 - DF_R() * 70, 0.3 + DF_R() * 0.5, 0.6);
      }
      if (solid(G[iy * W + ix])) break;                                   // bedrock it could not shift this time
    }
    return d;
  }
  function dfShove(t, dir) {                                              // the beam carries a tank one pixel along: up small steps, not through walls
    const nx = t.x + dir; if (nx < 16 || nx > W - 17) return;
    let ny = t.y, up = 0;
    while (up <= 3 && (solid(cell(nx + dir * 9, ny - 1)) || solid(cell(nx, ny - 1)))) { ny--; up++; }
    if (up > 3) return;
    t.x = nx; t.y = ny;
  }
  function dfStepRays() {
    for (let i = dfRays.length - 1; i >= 0; i--) {
      const R = dfRays[i], w = R.w; R.t += DT; if (vol) blame = R.own;
      if (tanks.indexOf(R.own) < 0 || R.t > DF_CHARGE + DF_BURN + DF_FADE) { dfRays.splice(i, 1); continue; }   // done (or left over from a round that is gone)
      if (R.t < DF_CHARGE) { R.len = dfReach(R, 0); if (tickN % 3 === 0) sparks.push({ x: R.x + (DF_R() - 0.5) * 6, y: R.y + (DF_R() - 0.5) * 6, vx: 0, vy: -10, life: 0.2, col: '#4ff0ff', g: 0 }); continue; }
      if (!R.go) {
        R.go = true; snd('ion');                                          // SOUND: mini ion beam (a thinner, higher ion hum, about 1.6 s)
        R.len = dfReach(R, 0);
        if (hits.length < 78) hits.push(Math.round(R.x), Math.round(R.y), Math.round(clamp(R.x + R.c * R.len, 0, W)), Math.round(R.y - R.s * R.len));
      }
      if (R.t > DF_CHARGE + DF_BURN) continue;                            // fading out
      R.len = dfReach(R, 4);
      const ex = R.x + R.c * R.len, ey = R.y - R.s * R.len;
      if (R.dome) shBeam(R.dome, w.dmg / (DF_BURN * 60), ex, ey);         // playing on an energy dome: the shield takes the burn (12c-shields.js)
      if (ex > 0 && ex < W - 1 && ey < H - 2) {                           // where it is boiling into the ground
        if (tickN % 4 === 0) { light(ex, ey, 50, 0.12, 1); if (DF_R() < 0.6) smoke(ex, ey - 2, 2 + DF_R() * 2, 0.6 + DF_R() * 0.6, (DF_R() - 0.5) * 12, -18); }
        for (let k = 0; k < 2; k++) ember(ex, ey, -R.c * 40 + (DF_R() - 0.5) * 70, R.s * 40 - 20 - DF_R() * 50, 0.2 + DF_R() * 0.4, 0.6);
      }
      if (tickN % 6 === 0) light(R.x + R.c * R.len * 0.5, R.y - R.s * R.len * 0.5, 90, 0.12, 0.6);
      shake = Math.max(shake, 1.5);
      for (let n = 0; n < tanks.length; n++) {
        const o = tanks[n]; if (!o.alive || o === R.own || o === R.dome) continue;   // behind its own energy dome: the shield took it (above)
        const dx = o.x - R.x, dy = (o.y - 6) - R.y, d = dx * R.c - dy * R.s, side = Math.abs(dx * R.s + dy * R.c);
        if (d < -12 || d > R.len + 12 || side > 13) continue;
        o.burn += w.dmg / (DF_BURN * 60) * (1 - side / 26);              // about w.dmg over the whole burn for a tank square in the beam (the ion cannon's rate x 0.75)
        if (o.burn >= 3) { damage(o, o.burn | 0, o.y - 6, false, 6); o.burn -= o.burn | 0; }   // 6: an energy beam, for the shields
        R.acc[n] = (R.acc[n] || 0) + R.c * w.push * DT;                   // and carried along the way the beam runs
        while (Math.abs(R.acc[n]) >= 1) { const dir = R.acc[n] > 0 ? 1 : -1; R.acc[n] -= dir; dfShove(o, dir); }
        if (tickN & 1) sparks.push({ x: o.x + (DF_R() - 0.5) * 24, y: o.y - 4 - DF_R() * 12, vx: R.c * 60, vy: -R.s * 60 - 20, life: 0.25, col: DF_R() < 0.5 ? '#4ff0ff' : '#ffffff', g: 0.3 });
      }
    }
  }
  function dfBand(x0, y0, x1, y1, h, col, dith) {                         // a band h either side of a line, drawn a column (or a row) at a time, only where it is on screen
    cx.fillStyle = col; const dx = x1 - x0, dy = y1 - y0;
    if (Math.abs(dx) >= Math.abs(dy)) {
      const k = dx ? dy / dx : 0, hh = Math.round(h * Math.sqrt(1 + k * k)), a = Math.max(0, Math.ceil(Math.min(x0, x1))), b = Math.min(VW, Math.floor(Math.max(x0, x1)));
      for (let x = a; x <= b; x++) { if (dith && ((x + tickN) & 1)) continue; cx.fillRect(x, Math.round(y0 + (x - x0) * k) - hh, 1, hh * 2 + 1); }
    } else {
      const k = dx / dy, hh = Math.round(h * Math.sqrt(1 + k * k)), a = Math.max(0, Math.ceil(Math.min(y0, y1))), b = Math.min(VH, Math.floor(Math.max(y0, y1)));
      for (let y = a; y <= b; y++) { if (dith && ((y + tickN) & 1)) continue; cx.fillRect(Math.round(x0 + (y - y0) * k) - hh, y, hh * 2 + 1, 1); }
    }
  }
  function drawRays() {                                                   // the ion cannon's colours, on a beam a quarter of its width
    for (let i = 0; i < dfRays.length; i++) {
      const R = dfRays[i], x0 = R.x - camXi, y0 = R.y - camYi, fl = ((R.t * 30) | 0) & 1;
      if (R.t < DF_CHARGE) {                                              // charging: a flickering thread down the line it will take
        const L = R.len * Math.min(1, R.t / DF_CHARGE * 1.5); if (fl || R.t > DF_CHARGE * 0.6) dfBand(x0, y0, x0 + R.c * L, y0 - R.s * L, 0, fl ? '#4ff0ff' : '#ffffff', R.t < DF_CHARGE * 0.5);
        disc(Math.round(x0), Math.round(y0), 1 + Math.round(R.t / DF_CHARGE * 3), '#c8fbff'); continue;
      }
      const f = R.t > DF_CHARGE + DF_BURN ? 1 - (R.t - DF_CHARGE - DF_BURN) / DF_FADE : 1, x1 = x0 + R.c * R.len, y1 = y0 - R.s * R.len, hw = Math.max(0, Math.round((4 - fl) * f));
      dfBand(x0, y0, x1, y1, hw + 2, '#2a8fd8', true);
      if (f > 0.25) dfBand(x0, y0, x1, y1, hw, '#4ff0ff', false);
      if (f > 0.5) dfBand(x0, y0, x1, y1, Math.max(1, hw - 2), '#c8fbff', false);
      dfBand(x0, y0, x1, y1, 0, '#ffffff', f < 0.5);
      if (f > 0.4) { disc(Math.round(x0), Math.round(y0), 3 + fl, '#ffffff'); if (R.x + R.c * R.len > 0 && R.x + R.c * R.len < W - 1) { disc(Math.round(x1), Math.round(y1), 4 + fl, '#ffffff'); disc(Math.round(x1), Math.round(y1), 7, '#c8fbff', 1 + fl); } }
    }
  }
  // the computer with a shotgun or a blaster: lay it straight on the target if a pellet would get there; null if none would (out of range, or behind a hill)
  function dfAim(t, wi, foe, A) {
    const w = WEAPONS[wi]; if (!w.pellets && !w.bolt) return null;
    const keep = t.a, mz = muzzle(t), ok = [], range = W * w.range; let a0 = DM.atan2(-((foe.y - 6) - mz.y), foe.x - mz.x) * 180 / Math.PI;
    if (a0 < -90) a0 += 360; a0 = clamp(a0, 0, 180);                     // the barrel cannot dip below level: try the flattest it has
    for (let a = Math.round(a0) - 12; a <= Math.round(a0) + 12; a++) {
      if (a < 0 || a > 180) continue;
      t.a = a; const m = muzzle(t); t.a = keep;
      const r = a * Math.PI / 180, s = { x: m.x, y: m.y, vx: DM.cos(r) * w.speed, vy: -DM.sin(r) * w.speed, own: t, t: 0, jet: true }; let run = 0;
      for (let k = 0; k < 400; k++) {
        if (w.drop) s.vy += GRAV * DT * w.drop; run += Math.sqrt(s.vx * s.vx + s.vy * s.vy) * DT; if (run > range) break;
        const q = stepShot(s, false); if (q === 1 && hitsTank(s.x, s.y, s) === foe) ok.push(a); if (q) break;
      }
    }
    t.a = keep; if (!ok.length) return null;
    const k = rnd() < A.acc ? 0.2 : 1;
    return { a: clamp(Math.round(ok[ok.length >> 1] + (rnd() + rnd() + rnd() - 1.5) * k * 4), 0, 180), p: t.p, w: wi };   // the middle of the angles that hit, give or take
  }
  // ---------- MIRV and the cluster bomb (a sensor-fuzed weapon) ----------
  // MIRV: the bus climbs to the top of its arc and lets its warheads go there; they drop in a 10 degree fan straight down.
  // CLUSTER: the shell lands, a canister pops up spinning, throws out a ring of skeets, and each skeet fires one copper slug
  // at a tank within reach of where the shell came down (or straight down when there is none).
  let sfw = [];                                                           // the cluster bomb's canister, skeets and slugs this turn: { k: 'can' | 'skeet' | 'slug', ... }
  const SFW_POP = { id: 'sfwpop', r: 3, dmg: 6 }, SFW_CAN = { id: 'sfwcan', r: 14 }, SFW_SKEET = { id: 'bomblet' }, SFW_P = { w: null, vx: 0, vy: 0 };   // SFW_P: one scratch shell for drawProjectile, no allocation per frame
  const SFW_REACH = 120, SFW_RISE = 100, SFW_SLUG = 720;                  // 4 tank lengths either side; half the disco ball's climb; slug speed
  function mirvSplit(s) {                                                 // called by updateShots at the top of the bus's arc
    const n = s.w.mirv;
    for (let k = 0; k < n; k++) {
      const a = (k / (n - 1) - 0.5) * 20 * Math.PI / 180, v = 210 + ((k * 3) % n) * 10;   // evenly over 5 degrees either side of straight down, driven down hard so the wind only nudges them; a little apart in speed so they do not all land on one tick
      shots.push({ x: s.x, y: s.y + 2, vx: DM.sin(a) * v, vy: DM.cos(a) * v, w: s.w, own: s.own, t: 1, kid: true, wet: false });   // none of the bus's sideways speed: they fall under the split
    }
    for (let k = 0; k < 16; k++) ember(s.x, s.y, (vrnd() - 0.5) * 110, (vrnd() - 0.5) * 80 - 10, 0.25 + vrnd() * 0.25, 0.3);
    for (let k = 0; k < 8; k++) sparks.push({ x: s.x, y: s.y, vx: (vrnd() - 0.5) * 140, vy: -vrnd() * 60, life: 0.3 + vrnd() * 0.2, col: k & 1 ? '#ffffff' : '#d8dce8', g: 0.4 });   // the shroud and the bus kicked apart
    smoke(s.x, s.y, 3, 0.7, s.vx * 0.2, -4); smoke(s.x - 3, s.y, 2, 0.5, s.vx * 0.15 - 8, -2); smoke(s.x + 3, s.y, 2, 0.5, s.vx * 0.15 + 8, -2);
    booms.push({ x: s.x, y: s.y, r: 5, t: 0, kind: 'fire', dur: 0.3 }); light(s.x, s.y, 40, 0.2);
    if (state === 'flight' && hits.length < 80) hits.push(Math.round(s.x), Math.round(s.y));   // keep the split in view while the warheads come down
    snd('pop'); shake = Math.max(shake, 1.5);                           // SOUND: MIRV separation pop (a sharp pyro bang with a metallic clank)
  }
  function sfwLand(x, y, w, s) {                                          // called by burst instead of a blast: the shell only pops, and the canister goes up
    blast(x, y, SFW_POP);                                                 // a light pop and a small hole
    let y0 = y - 4; for (let k = 0; k < 24 && y0 > 6 && solid(cell(x, y0)); k++) y0--;   // up out of whatever it sank into (jello)
    const k = w.dmg / (Object.getPrototypeOf(w).dmg || w.dmg);           // WEAPON SCALE: scaleW hands over a child of the weapon with its damage scaled
    sfw.push({ k: 'can', x: x, y: y0, y0: y0, t: 0, top: SFW_RISE, x0: x, n: w.skeet, dmg: (w.slug || 12) * k, spin: 0, own: cred(s) });
    for (let q = 0; q < 6; q++) smoke(x + (vrnd() - 0.5) * 6, y0, 2 + vrnd() * 2, 0.6 + vrnd() * 0.4, (vrnd() - 0.5) * 14, -14 - vrnd() * 8);
    light(x, y0, 24, 0.15); snd('pop');                              // SOUND: canister pop (a dull kick-charge thump as the canister is thrown up)
  }
  function sfwTargets(x0) {                                               // living tanks within reach of the impact, nearest first
    const T = [];
    for (let i = 0; i < tanks.length; i++) { const t = tanks[i]; if (t.alive && Math.abs(t.x - x0) <= SFW_REACH) T.push(t); }
    T.sort(function (a, b) { return Math.abs(a.x - x0) - Math.abs(b.x - x0); });
    return T;
  }
  function sfwPock(x, y) {                                                // a slug in the dirt: a tiny pock and a scorch round it
    for (let dy = -3; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++) {
      const px = x + dx, py = y + dy, d2 = dx * dx + dy * dy; if (d2 > 9 || px < 0 || px >= W || py < 0 || py >= H - FLOOR) continue;
      const i = py * W + px, m = G[i] & 7; if (m !== DIRT && m !== LOOSE && m !== MUD) continue;
      if (d2 <= 4) G[i] = 0; else if (m !== MUD && rnd() < 0.7) G[i] = m | SCORCH << 3;
    }
    for (let q = 0; q < 5; q++) sparks.push({ x: x, y: y - 1, vx: (vrnd() - 0.5) * 60, vy: -20 - vrnd() * 50, life: 0.3 + vrnd() * 0.2, col: q & 1 ? '#c9a070' : '#e08a4a', g: 1 });
  }
  function sfwHit(x, y) {                                                 // a slug strikes: a small burst of copper sparks
    for (let q = 0; q < 8; q++) sparks.push({ x: x, y: y, vx: (vrnd() - 0.5) * 110, vy: -15 - vrnd() * 70, life: 0.25 + vrnd() * 0.25, col: q % 3 ? '#ff9a3c' : '#ffe2b0', g: 0.8 });
    light(x, y, 16, 0.12); if (state === 'flight' && hits.length < 80) hits.push(Math.round(x), Math.round(y));
  }
  function updateSfw() {
    for (let i = sfw.length - 1; i >= 0; i--) {
      const o = sfw[i]; o.t += DT;
      if (o.k === 'can') {                                                // up it goes, spinning faster and faster
        o.spin += DT * (6 + o.t * 40);
        if (o.t < 0.7) {
          const e = 1 - DM.pow(1 - o.t / 0.7, 2.2), ny = o.y0 - o.top * e;
          if (ny < 6 || solid(cell(Math.round(o.x), Math.round(ny) - 4))) o.top = o.y0 - o.y; else o.y = ny;   // stops under an overhang
          if (tickN % 2 === 0) sparks.push({ x: o.x + (vrnd() - 0.5) * 2, y: o.y + 4, vx: (vrnd() - 0.5) * 10, vy: 20 + vrnd() * 20, life: 0.3, col: '#d8d2e8', g: 0 });
          continue;
        }
        if (o.t < 0.9) { if (tickN % 4 === 0) snd('whirr'); continue; }   // SOUND: spin whirr (a rising rotor whine as the canister spins up at the top)
        sfw.splice(i, 1);                                                 // spin-deploy: the skeets fly off in a ring
        const T = sfwTargets(o.x0);
        for (let k = 0; k < o.n; k++) {
          const a = (k + 0.5) / o.n * 6.283, v = 62 + rnd() * 24;
          sfw.push({ k: 'skeet', x: o.x, y: o.y, vx: DM.cos(a) * v, vy: DM.sin(a) * v * 0.4 - 28, t: 0, fire: 0.38 + k * 0.07, tgt: T.length ? T[k % T.length] : null, x0: o.x0, dmg: o.dmg, spin: a, own: o.own });   // round-robin from the nearest tank out
        }
        for (let k = 0; k < 10; k++) sparks.push({ x: o.x, y: o.y, vx: (vrnd() - 0.5) * 120, vy: (vrnd() - 0.5) * 60, life: 0.3, col: '#d8dce8', g: 0.3 });
        smoke(o.x, o.y, 3, 0.6, 0, -4); light(o.x, o.y, 22, 0.12);
        if (state === 'flight' && hits.length < 80) hits.push(Math.round(o.x), Math.round(o.y));
        snd('whirr');                                                     // SOUND: spin whirr (the skeets whirring off the canister in a ring)
        continue;
      }
      if (o.k === 'skeet') {                                              // each skeet spins out, looks down, and fires once
        o.vy += GRAV * 0.3 * DT; o.vx *= 0.985; o.spin += DT * 30;
        const nx = o.x + o.vx * DT, ny = o.y + o.vy * DT;
        if (solid(cell(Math.round(nx), Math.round(ny)))) { o.vx = 0; o.vy = 0; } else { o.x = nx; o.y = ny; }
        if (o.t < o.fire) continue;
        sfw.splice(i, 1);
        let t = o.tgt; if (t && !t.alive) { const T = sfwTargets(o.x0); t = T.length ? T[0] : null; }   // its tank is already gone: the next nearest, if any
        const tx = t ? t.x : o.x, ty = t ? t.y - 6 : o.y + 200, dx = tx - o.x, dy = ty - o.y, d = Math.sqrt(dx * dx + dy * dy) || 1;
        sfw.push({ k: 'slug', x: o.x, y: o.y, vx: dx / d * SFW_SLUG, vy: dy / d * SFW_SLUG, t: 0, dmg: o.dmg, own: o.own });
        for (let q = 0; q < 4; q++) sparks.push({ x: o.x, y: o.y, vx: -dx / d * 40 + (vrnd() - 0.5) * 40, vy: -dy / d * 40 + (vrnd() - 0.5) * 40, life: 0.2, col: '#ffe2b0', g: 0 });
        smoke(o.x, o.y, 1.5, 0.4, -dx / d * 10, -dy / d * 10 - 4); light(o.x, o.y, 14, 0.08);
        snd('slug');                                                      // SOUND: slug crack (an explosively formed penetrator: a sharp supersonic crack)
        continue;
      }
      // a slug: dead straight, a pixel at a time so it cannot skip a tank
      const n = Math.max(1, Math.ceil(Math.max(Math.abs(o.vx), Math.abs(o.vy)) * DT)), dx = o.vx * DT / n, dy = o.vy * DT / n;
      let end = o.t > 0.8;
      for (let q = 0; q < n && !end; q++) {
        o.x += dx; o.y += dy; const ix = Math.floor(o.x), iy = Math.floor(o.y);
        if (ix < 0 || ix >= W || iy >= H) { end = true; break; }
        if (iy < 0) continue;
        const tt = hitsTank(o.x, o.y, null);                              // anyone's tank, the firer's too
        if (tt) { if (vol) blame = o.own || null; damage(tt, o.dmg, o.y); sfwHit(o.x, o.y); end = true; break; }   // damage(): shields, score and kill credit as for any hit
        if (solid(G[iy * W + ix])) { sfwPock(ix, iy); sfwHit(o.x, o.y); end = true; }
      }
      if (!end && (tickN & 1)) sparks.push({ x: o.x, y: o.y, vx: 0, vy: 0, life: 0.1, col: '#e08a4a', g: 0 });   // a short copper wake
      if (end) sfw.splice(i, 1);
    }
  }
  function drawSfw() {
    for (let i = 0; i < sfw.length; i++) {
      const o = sfw[i], x = Math.round(o.x) - camXi, y = Math.round(o.y) - camYi;
      if (o.k === 'slug') {                                               // a bright copper streak
        const ux = o.vx / SFW_SLUG, uy = o.vy / SFW_SLUG;
        line(x - ux * 22, y - uy * 22, x - ux * 9, y - uy * 9, '#c8682c'); line(x - ux * 9, y - uy * 9, x, y, '#ff9a4a', 2); line(x - ux * 4, y - uy * 4, x, y, '#ffd8a8', 2);
        cx.fillStyle = '#ffffff'; cx.fillRect(x, y, 1, 1); continue;
      }
      SFW_P.w = o.k === 'can' ? SFW_CAN : SFW_SKEET; SFW_P.vx = Math.cos(o.spin); SFW_P.vy = Math.sin(o.spin);   // turned round and round: the spin
      drawProjectile(cx, SFW_P, x, y);
    }
  }
  // ---------- fireworks: the ROMAN CANDLE, the SHOWER MIRV, SHOWER NAPALM and SHOWER SHOCK, and the FINALE ----------
  // ROMAN CANDLE (w.salvo + fwk 'candle'): six coloured balls out of the barrel one after another (fwVolley, from salvoStep); each lands as
  //   a small shell with a star-burst of its own colour on top.
  // The SHOWERS (w.fwb): a rocket that breaks at the top of its arc (updateShots calls fwBreak) into a big star-burst and a shower of
  //   little munitions fanned out to land spread under the break: white-hot phosphorus bomblets, molten napalm sprays, or shock balls.
  //   One that strikes something on the way up breaks there, tighter (fwBurst).
  // FINALE (fwk 'can'): a canister lands, throws a tube out to either side, and the three tubes fire a show over about five seconds
  //   (candle balls, a shower-MIRV break and a shower-napalm break each, smaller than the real ones), then one big break over the middle.
  // Everything that does harm is an ordinary shell in `shots` (shields, jello, walls, the camera, point defence all work), drawn here
  // (16-drawing skips any shell whose weapon has fwk). The stars of a break (fwStars) and their trails are looks only: they carry on into
  // the next turn like sparks and never hold the flight. fws (the finale's canister and tubes) does hold it. Nothing lives across turns.
  let fwStars = [], fwFl = [], fws = [], fwFade = 0, fwCrT = -1, fwBig = false;          // stars of the breaks; flashes (and crackle due); finales at work; how long fading trail sparks remain; the last crackle
  const FW_R = Math.random;                                               // looks only (stars, trails, glints), so off the shared dice
  const FW_CAP = 700, FW_MAXSTAR = 220;                                   // trail sparks stop at 700 of the 900, leaving room for the blasts; stars on screen at once
  const FW_GOLD = ['#ffffff', '#fff3c4', '#ffe27a', '#ffce5c', '#c8963c'], FW_ICE = ['#ffffff', '#c8fbff', '#8ad4ff', '#4ff0ff', '#4a8fe0'], FW_EMBER = ['#ffffff', '#ffe27a', '#ff9a3c', '#e0524a', '#a03a2a'];
  const FW_HOT = ['#ff4f4f', '#ff8a3c', '#ffb03c', '#ffe27a'], FW_SHOCKC = ['#ffffff', '#c8fbff', '#4ff0ff', '#8ad4ff', '#b06bff'];
  const FW_PHOS = []; for (let r = 5; r <= 10; r++) FW_PHOS.push({ id: 'phos', r: r, dmg: 12 + (r - 5) * 2.4, fwk: 'phos' });   // half-shell to shell: r 5..10, dmg 12..24
  const FW_SPRAY = { id: 'spray', r: 3, dmg: 3, fwk: 'spray' }, FW_SBALL = { id: 'sball', r: 3, fwk: 'sball', energy: true };   // a molten napalm drop (lays a patch of fire); a shock ball (no blast, a shock)
  const FW_FM = { id: 'fwrock', r: 4, fwk: 'rocket', fwb: 'phos', fin: true }, FW_FN = { id: 'fwrock', r: 4, fwk: 'rocket', fwb: 'spray', fin: true }, FW_BIG = { id: 'fwrock', r: 4, fwk: 'rocket', fwb: 'big', fin: true };   // the finale's own rockets: smaller showers; the last big break
  const FW_CW = WEAPONS.filter(function (w) { return w.id === 'candle'; })[0];   // the finale's tubes fire real candle balls
  const FW_PALS = new Map();
  function fwMix(a, b, k) { const x = parseInt(a.slice(1), 16), y = parseInt(b.slice(1), 16), f = function (s) { const u = x >> s & 255, v = y >> s & 255; return ('0' + Math.round(u + (v - u) * k).toString(16)).slice(-2); }; return '#' + f(16) + f(8) + f(0); }
  function fwPal(c) { let p = FW_PALS.get(c); if (!p) { p = [fwMix(c, '#ffffff', 0.3), c, c, c, fwMix(c, '#000000', 0.25), fwMix(c, '#000000', 0.45)]; FW_PALS.set(c, p); } return p; }   // a trail spark's colours as it ages: white-hot, its colour, dimming
  function fwSpark(x, y, vx, vy, life, pal, g, gl) {                    // a trail spark that fades through pal (fwTick recolours it); gl: glitters white now and then
    if (sparks.length >= FW_CAP) return;
    sparks.push({ x: x, y: y, vx: vx, vy: vy, life: life, max: life, col: pal[0], fc: pal, g: g, gl: gl ? 1 : 0 }); if (life > fwFade) fwFade = life;
  }
  function fwKid(s, o) { o.own = s ? s.own || null : null; if (s && s.by !== undefined) o.by = s.by; return o; }   // a sub-munition keeps its firer (and a cook-off's killer) for the credit
  // ---- launching ----
  function fwVolley(t, sv) {                                              // one ball of a roman candle (salvoStep); false if this salvo is not one
    const w = sv.w; if (w.fwk !== 'candle') return false;
    const m = muzzle(t), n = w.salvo - sv.left, a = (t.a + (rnd() * 2 - 1) * 2) * Math.PI / 180, v = speedOf(t.p) * (1 + (rnd() * 2 - 1) * 0.03);   // each ball within 3% of the power and 2 degrees of the aim
    const hue = n % NEON.length, c = DM.cos(a), s = DM.sin(a), col = NEON[hue];
    shots.push({ x: m.x, y: m.y, vx: c * v, vy: -s * v, w: w, own: t, t: 0, wet: false, kid: true, hue: hue });
    for (let i = 0; i < 9; i++) fwSpark(m.x, m.y, c * (30 + FW_R() * 60) + (FW_R() - 0.5) * 40, -s * (30 + FW_R() * 60) + (FW_R() - 0.5) * 40, 0.3 + FW_R() * 0.3, fwPal(col), 0.3, i & 1);
    smoke(m.x, m.y, 1.5 + FW_R() * 1.5, 0.5 + FW_R() * 0.4, c * 10, -s * 10 - 4);
    light(m.x, m.y, 22, 0.1); t.flash = 0; shake = Math.max(shake, 0.8);
    snd('fwthoomp');                                                           // SOUND: roman candle thoomp (a soft hollow "thoomp" with a short fizz)
    sv.next = w.gap || 0.22; --sv.left; return true;
  }
  function fwRise(x, y, vx, h, w, s, hue) {                               // a rocket (or candle ball) straight up out of a finale tube, to break (or turn over) about h above
    const v = Math.sqrt(2 * GRAV * h);
    shots.push(fwKid(s, { x: x, y: y, vx: vx, vy: -v, w: w, t: 1, wet: false, kid: true, hue: hue }));
  }
  // ---- what the shells do when they come down (burst hands them over) ----
  function fwBurst(x, y, w, s) {
    const k = w.fwk;
    if (w.fwb) { let y0 = y - 4; for (let q = 0; q < 24 && y0 > 2 && solid(cell(x, y0)); q++) y0--; fwBreak(x, y0, w, s, 0.5); return; }   // a shower rocket that struck something on the way up breaks there, tighter
    if (k === 'can') { fwCan(x, y, w, s); return; }
    if (k === 'sball') { fwZap(x, y, s); return; }
    blast(x, y, w);                                                       // candle balls, bomblets and sprays are real (small) shells
    if (k === 'candle') { const col = NEON[((s && s.hue) || 0) % NEON.length]; fwShow(x, y - w.r * 0.6, 'pop', 0.8, col); }
    else if (k === 'phos') fwShow(x, y - 3, 'gold', w.r / 10);
    else if (k === 'spray') fwFire(x, y, s);
  }
  function fwFire(x, y, s) {                                              // a molten drop lays a small patch of napalm (as w.napalm does, smaller)
    const r = 4;
    for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) { const px = x + dx, py = y + dy; if (dx * dx + dy * dy > r * r || px < 0 || px >= W || py < 0 || py >= H - FLOOR) continue; if (G[py * W + px] === 0) G[py * W + px] = FIRE | 7 << 3; }
    for (let k = 0; k < 10; k++) throwGrain(x + (rnd() - 0.5) * 4, y - 2 - rnd() * 3, FIRE | 7 << 3, x, y + 6, 55);
    fires.push({ x: x, y: y, own: s ? cred(s) : blame }); if (fires.length > 40) fires.shift();   // whose fire it is, for a volley's credit (fireOwner)
    if (tickN % 3 === 0) snd('ignite');
  }
  function fwZap(x, y, s) {                                               // a shock ball lands: a pop, a scorch, and a shock
    for (let dy = -3; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++) {
      const px = x + dx, py = y + dy; if (dx * dx + dy * dy > 9 || px < 0 || px >= W || py < 0 || py >= H - FLOOR) continue;
      const i = py * W + px, m = G[i] & 7; if ((m === DIRT || m === LOOSE) && rnd() < 0.8) G[i] = m | SCORCH << 3;
    }
    fwShow(x, y - 3, 'zap', 0.5); light(x, y - 4, 30, 0.14);
    shockAt(x, y, 22, 16, s);                                             // shock damage; water carries it (11d-electric.js)
    snd('shockfizz');                                                         // SOUND: shock ball pop (a small electric snap)
  }
  // the top of a shower rocket's arc: the break, and the shower. k: how widely they spread (1 at the top, less when it struck early)
  function fwBreak(x, y, w, s, k) {
    const b = w.fwb, fin = !!w.fin;
    if (state === 'flight' && hits.length < 80) hits.push(Math.round(x), Math.round(y));   // keep the break in view while the shower comes down
    if (b === 'big') { fwShow(x, y, 'big', 1); return; }
    const n = fin ? 8 + (rnd() * 5 | 0) : b === 'phos' ? 15 + (rnd() * 16 | 0) : b === 'spray' ? 20 + (rnd() * 11 | 0) : 14 + (rnd() * 7 | 0);
    const half = (fin ? 85 : b === 'phos' ? 180 : 150) * k, svx = s ? s.vx * 0.15 : 0;   // half the width they land over; a little of the rocket's own way
    for (let i = 0; i < n; i++) {
      const off = ((i + 0.5) / n - 0.5) * 2 * half + (rnd() - 0.5) * half / n * 1.6, vy = -15 - rnd() * 35 - (k < 1 ? 40 : 0);   // evenly over the width, each nudged a little; a pop upward first
      const gy = groundAt(x + off, Math.max(0, Math.round(y))), h = Math.max(4, gy - y), T = (-vy + Math.sqrt(vy * vy + 2 * GRAV * h)) / GRAV;   // how long it falls to the ground under its spot
      const ww = b === 'phos' ? FW_PHOS[(rnd() * FW_PHOS.length) | 0] : b === 'spray' ? FW_SPRAY : FW_SBALL;
      shots.push(fwKid(s, { x: x + (rnd() - 0.5) * 4, y: y + (rnd() - 0.5) * 4, vx: clamp(off / T, -320, 320) + svx, vy: vy, w: ww, t: 1, wet: false, kid: true, hue: i }));
    }
    fwShow(x, y, b, fin ? 0.6 : k < 1 ? 0.6 : 1);
    shake = Math.max(shake, fin ? 1.5 : 3);
  }
  // ---- the FINALE ----
  function fwCan(x, y, w, s) {                                            // the canister has landed: it sits up, and soon throws out its two partners
    let y0 = y; for (let q = 0; q < 30 && y0 > 6 && solid(cell(x, y0)); q++) y0--;   // up out of whatever it sank into
    for (let q = 0; q < 6; q++) smoke(x + (vrnd() - 0.5) * 8, y0, 2 + vrnd() * 2, 0.6 + vrnd() * 0.4, (vrnd() - 0.5) * 14, -8 - vrnd() * 8);
    for (let q = 0; q < 8; q++) fwSpark(x, y0 - 2, (FW_R() - 0.5) * 60, -20 - FW_R() * 40, 0.3 + FW_R() * 0.2, FW_EMBER, 0.6, 0);
    const own = s ? s.own || null : null, by = s && s.by !== undefined ? s.by : undefined;
    const ev = [], OFF = [0.9, 1.5, 2.0], ORD = [1, 0, 2];               // the middle tube opens the show, then the left, then the right
    for (let q = 0; q < 3; q++) { const i = ORD[q], o = OFF[q] + rnd() * 0.15; ev.push({ at: o, i: i, k: 'c' }, { at: o + 0.45, i: i, k: 'c' }, { at: o + 1.2, i: i, k: 'm' }, { at: o + 2.2, i: i, k: 'n' }); }
    ev.push({ at: 4.7, i: 1, k: 'B' }); ev.sort(function (a, b) { return a.at - b.at; });
    const c = { x: x, y: y0, vx: 0, vy: 0, set: true, fl: 0, col: NEON[0] }; fwClear(c);
    fws.push({ x: x, t: 0, own: own, by: by, ev: ev, q: 0, thrown: false, tb: [null, c, null] });
    light(x, y0 - 4, 24, 0.12); snd('thud');                              // SOUND: finale canister lands (a heavy cardboard thump)
  }
  function fwFinale(F) {                                                  // one tick of a finale; true when its show is over
    F.t += DT;
    if (!F.thrown && F.t >= 0.3) {                                        // two more tubes thrown out of it, one each way, a short hop
      F.thrown = true; const c = F.tb[1], v0 = Math.sqrt(2 * GRAV * 14), T = 2 * v0 / GRAV;
      for (let sd = -1; sd <= 1; sd += 2) F.tb[sd < 0 ? 0 : 2] = { x: c.x, y: c.y - 6, vx: sd * 70 / T, vy: -v0, set: false, fl: 0, col: NEON[sd < 0 ? 2 : 4], spin: 0 };
      for (let q = 0; q < 10; q++) fwSpark(c.x, c.y - 6, (FW_R() - 0.5) * 90, -20 - FW_R() * 50, 0.3 + FW_R() * 0.3, FW_EMBER, 0.6, 0);
      smoke(c.x, c.y - 4, 3, 0.6, 0, -6); light(c.x, c.y - 6, 22, 0.1); snd('candlepop');   // SOUND: finale canister kicks its partners out (a double pyro pop)
    }
    for (let i = 0; i < 3; i++) {
      const b = F.tb[i]; if (!b) continue; if (b.fl > 0) b.fl -= DT;
      if (b.set) { if (b.y < H - FLOOR && !solid(cell(Math.round(b.x), Math.round(b.y) + 1))) b.y += 1; continue; }   // sits on the ground, and goes down with it
      b.spin += DT * 9; b.vy += GRAV * DT;
      const nx = clamp(b.x + b.vx * DT, 4, W - 5), ny = b.y + b.vy * DT;
      if (solid(cell(Math.round(nx), Math.round(b.y)))) b.vx = 0; else b.x = nx;   // a bank in the way: it stops going sideways
      if (b.vy > 0 && (ny >= H - FLOOR || solid(cell(Math.round(b.x), Math.round(ny) + 1)))) {   // landed: stands up where it is
        let gy = Math.min(Math.round(ny), H - FLOOR); for (let q = 0; q < 30 && gy > 6 && solid(cell(Math.round(b.x), gy)); q++) gy--;
        b.y = gy; b.set = true; b.vx = 0; b.vy = 0; fwClear(b); smoke(b.x, b.y, 2, 0.5, 0, -6); snd('thud');   // SOUND: a tube lands (a dull thump)
        if (state === 'flight' && hits.length < 80) hits.push(Math.round(b.x), Math.round(b.y));
      } else if (b.vy < 0 && solid(cell(Math.round(b.x), Math.round(ny) - 4))) b.vy = 0; else b.y = ny;
      if (F.t > 6) b.set = true;                                          // never hold the show up
    }
    while (F.q < F.ev.length && F.ev[F.q].at <= F.t) {
      const e = F.ev[F.q], b = F.tb[e.i]; if (!b || !b.set) break;       // a tube still in the air fires when it is down
      F.q++; fwTube(F, b, e);
    }
    return F.q >= F.ev.length;
  }
  function fwClear(b) {                                                  // a tube that came down on a tank tips off it, to the side, onto the ground
    for (let i = 0; i < tanks.length; i++) {
      const t = tanks[i]; if (!t.alive || Math.abs(t.x - b.x) >= 16 || b.y < t.y - 40 || b.y > t.y + 6) continue;
      const nx = clamp(t.x + (b.x >= t.x ? 17 : -17), 4, W - 5); let gy = groundAt(nx, Math.max(0, Math.round(t.y) - 30)) - 1;
      if (gy < t.y - 30 || Math.abs(nx - t.x) < 16) continue; b.x = nx; b.y = gy;   // no room beside it (a wall): leave it, it fires from above the roof
    }
  }
  function fwTube(F, b, e) {                                              // a finale tube fires
    let y = b.y - 9; for (let i = 0; i < tanks.length; i++) { const t = tanks[i]; if (t.alive && Math.abs(t.x - b.x) < 15 && y > t.y - 40 && y < t.y + 4) y = Math.min(y, t.y - KINDS[t.kind || 0].hh * 2 - 3); }   // a tank over the tube: it fires from above the roof, not into the hull
    const x = b.x, s = { own: F.own, by: F.by, vx: 0 }, out = b === F.tb[0] ? -1 : b === F.tb[2] ? 1 : (rnd() < 0.5 ? -1 : 1);
    if (e.k === 'c') {                                                    // a candle ball arcs a little outward and lands near by
      const hue = (rnd() * NEON.length) | 0, h = 60 + rnd() * 40, v = Math.sqrt(2 * GRAV * h);
      shots.push(fwKid(s, { x: x, y: y, vx: out * (20 + rnd() * 25), vy: -v, w: FW_CW, t: 1, wet: false, kid: true, hue: hue })); b.col = NEON[hue];
      snd('fwthoomp');                                                         // SOUND: roman candle thoomp
    } else {                                                              // a rocket, straight up
      const w = e.k === 'm' ? FW_FM : e.k === 'n' ? FW_FN : FW_BIG, h = e.k === 'B' ? 180 + rnd() * 20 : 110 + rnd() * 50;
      fwRise(x, y, (rnd() - 0.5) * 8, h, w, s, 0); b.col = e.k === 'n' ? '#ff8a3c' : '#ffffff';
      snd('fwwhistle');                                                      // SOUND: firework launch whistle (a rising shriek)
    }
    b.fl = 0.25; light(x, y, 22, 0.1); smoke(x, y, 2, 0.5, 0, -10); shake = Math.max(shake, 0.8);
    for (let q = 0; q < 6; q++) fwSpark(x, y, (FW_R() - 0.5) * 30, -30 - FW_R() * 60, 0.25 + FW_R() * 0.2, b.col === '#ffffff' ? FW_GOLD : fwPal(b.col), 0.5, 0);
    snd('fwthoomp');                                                          // SOUND: finale mortar tube thump
  }
  // ---- the looks of a break ----
  function fwStar(x, y, vx, vy, life, col, pal, drag, g, tr, gl, cr, hot) {
    if (fwStars.length >= (fwBig ? FW_MAXSTAR + 120 : FW_MAXSTAR)) return;   // the grand finale's break always gets its stars
    fwStars.push({ x: x, y: y, vx: vx, vy: vy, life: life, max: life, col: col, pal: pal, k: drag, g: g, tr: tr, gl: gl, cr: cr, hot: hot, n: (FW_R() * 8) | 0 });
  }
  function fwRing(x, y, n, V, cols, life, drag, g, tr, gl, cr, hot, solidR) {   // n stars thrown out as from a sphere (thickest at the rim); solidR: all at the rim, a ring
    for (let i = 0; i < n; i++) {
      const a = (i + FW_R() * 0.7) / n * 6.283, u = FW_R() * 2 - 1, sp = V * (solidR ? 0.92 + FW_R() * 0.08 : Math.sqrt(1 - u * u) * (0.9 + FW_R() * 0.1)), col = cols[i % cols.length];
      fwStar(x, y, DM.cos(a) * sp, DM.sin(a) * sp, life * (0.8 + FW_R() * 0.4), col, gl ? FW_GOLD : fwPal(col), drag, g, tr, gl, cr, hot);
    }
  }
  function fwShow(x, y, kind, sz, col) {                                  // sz: 1 full size, less for the finale's and the impacts'
    if (kind === 'pop') {                                                 // a candle ball's star-burst on its blast
      fwRing(x, y, 14, 95, [col, col, '#ffffff'], 0.9, 2.6, 0.2, 3, false, false, false);
      fwFl.push({ x: x, y: y, r: 6, t: 0, dur: 0.12, col: col }); return;
    }
    if (kind === 'gold') { fwRing(x, y, Math.round(5 + sz * 4), 50, FW_GOLD, 0.5, 3, 0.2, 5, true, false, false); fwFl.push({ x: x, y: y, r: 3 + sz * 3, t: 0, dur: 0.1, col: '#fff3c4' }); return; }   // a bomblet's white-gold flash
    if (kind === 'zap') { fwRing(x, y, 6, 60, FW_ICE, 0.35, 3, 0.1, 6, false, false, false); fwFl.push({ x: x, y: y, r: 4, t: 0, dur: 0.18, col: '#c8fbff', zap: 3 }); return; }
    const big = kind === 'big', R = big ? 1 : sz;
    if (kind === 'phos') {                                                // multicoloured peony round a white-gold glitter heart that crackles as it dies
      const c0 = (vrnd() * NEON.length) | 0, cols = [NEON[c0], NEON[(c0 + 2) % NEON.length], NEON[(c0 + 4) % NEON.length], '#ffffff'];
      fwRing(x, y, Math.round(40 * R), 150 * Math.sqrt(R), cols, 1.4, 2.2, 0.16, 4, false, false, false);
      fwRing(x, y, Math.round(10 * R), 70 * Math.sqrt(R), FW_GOLD, 1.7, 2, 0.12, 3, true, true, false);
      fwFl.push({ x: x, y: y, r: 7 * R + 3, t: 0, dur: 0.14, col: '#ffffff', cr: 1.15 });
      light(x, y, Math.round(110 * R), 0.35); snd('fwbreak');       // SOUND: big firework break (a deep boom, then a crackle)
    } else if (kind === 'spray') {                                        // red-orange willow: heavy, drooping, trailing flame
      fwRing(x, y, Math.round(30 * R), 120 * Math.sqrt(R), FW_HOT, 1.5, 1.8, 0.3, 3, false, false, true);
      fwFl.push({ x: x, y: y, r: 6 * R + 3, t: 0, dur: 0.14, col: '#ffe27a' });
      light(x, y, Math.round(100 * R), 0.35); snd('fwbreak');       // SOUND: big firework break (a deep boom, a roar of flame)
    } else if (kind === 'shock') {                                        // electric blue-white: quick, strobing, arcs from the heart
      fwRing(x, y, Math.round(30 * R), 160 * Math.sqrt(R), FW_SHOCKC, 1.0, 2.6, 0.1, 3, false, true, false);
      fwFl.push({ x: x, y: y, r: 10 * R + 4, t: 0, dur: 0.35, col: '#c8fbff', zap: 7, cr: 0.6 });
      light(x, y, Math.round(100 * R), 0.4); snd('shockblast');                 // SOUND: electric firework break (a sharp crack and a buzz)
    } else if (big) {                                                     // the grand finale: rings in three colours and a golden willow, crackling
      const c0 = (vrnd() * NEON.length) | 0; fwBig = true;
      fwRing(x, y, 40, 190, [NEON[c0], NEON[(c0 + 3) % NEON.length]], 1.8, 1.9, 0.14, 3, false, false, false, true);
      fwRing(x, y, 28, 120, [NEON[(c0 + 1) % NEON.length], '#ffffff'], 1.6, 2, 0.14, 3, false, false, false, true);
      fwRing(x, y, 30, 90, FW_GOLD, 2.6, 1.4, 0.3, 2, true, true, false);
      fwFl.push({ x: x, y: y, r: 12, t: 0, dur: 0.2, col: '#ffffff', cr: 1.6 });
      fwBig = false; light(x, y, 160, 0.6, 1.2); shake = Math.max(shake, 4); snd('fwfinale');   // SOUND: grand finale break (a huge boom, then a long crackle)
    }
  }
  // ---- every tick ----
  function fwTick() {
    if (fwFade > 0) {                                                     // trail sparks fade through their colours, and glitter
      fwFade -= DT;
      for (let i = 0; i < sparks.length; i++) { const p = sparks[i]; if (!p.fc) continue; const L = p.fc.length; p.col = p.gl && ((tickN + i) & 3) === 0 ? '#ffffff' : p.fc[Math.min(L - 1, ((1 - p.life / p.max) * L) | 0)]; }
    }
    let crack = false;
    for (let i = fwStars.length - 1; i >= 0; i--) {
      const p = fwStars[i]; p.life -= DT;
      const f = 1 - p.k * DT; p.vx = p.vx * f + wind * 0.5 * DT; p.vy = p.vy * f + GRAV * p.g * DT; p.x += p.vx * DT; p.y += p.vy * DT;
      if (p.life <= 0 || p.x < -40 || p.x > W + 40 || p.y >= H || (p.y >= 0 && solid(cell(p.x | 0, p.y | 0)))) {
        if (p.cr && p.life <= 0) { crack = true; for (let q = 0; q < 3; q++) fwSpark(p.x, p.y, (FW_R() - 0.5) * 50, (FW_R() - 0.5) * 50, 0.12 + FW_R() * 0.1, FW_GOLD, 0, 1); }   // crackle: each pops in a little burst of white
        fwStars.splice(i, 1); continue;
      }
      if ((tickN + p.n) % p.tr === 0) {                                   // its trail: sparks left hanging in the air behind it
        if (p.hot) ember(p.x, p.y, p.vx * 0.05 + (FW_R() - 0.5) * 6, p.vy * 0.05, 0.35 + FW_R() * 0.35, 0.05);
        else fwSpark(p.x, p.y, p.vx * 0.06 + (FW_R() - 0.5) * 5, p.vy * 0.06 + (FW_R() - 0.5) * 5, 0.35 + FW_R() * 0.35, p.pal, 0.05, p.gl);
      }
    }
    if (crack && time - fwCrT > 0.12) { fwCrT = time; snd('fwcrackle'); }  // SOUND: glitter crackle (a fizzing patter of tiny pops)
    for (let i = fwFl.length - 1; i >= 0; i--) { const L = fwFl[i]; L.t += DT; if (L.cr && L.t >= L.cr) { L.cr = 0; snd('fwcrackle'); } if (L.t > Math.max(L.dur, L.cr || 0)) fwFl.splice(i, 1); }   // SOUND: glitter crackle, a beat after a big break
    if (state !== 'flight') return;
    for (let i = 0; i < shots.length; i++) {                              // the shells' own trails
      const s = shots[i], w = s.w; if (!w.fwk || s.wet) continue;
      const k = w.fwk, ph = tickN + i;
      if (k === 'candle') {
        const col = NEON[(s.hue || 0) % NEON.length];
        if (ph & 1) fwSpark(s.x, s.y, -s.vx * 0.05 + (FW_R() - 0.5) * 12, -s.vy * 0.05 + (FW_R() - 0.5) * 12, 0.5 + FW_R() * 0.35, fwPal(col), 0.1, ph % 5 === 0);
        if (ph % 6 === 0) light(s.x, s.y, 16, 0.08, 0.6);
      } else if (k === 'rocket') {
        if (sparks.length < FW_CAP) ember(s.x, s.y + 1, -s.vx * 0.15 + (FW_R() - 0.5) * 14, -s.vy * 0.15 + (FW_R() - 0.5) * 14, 0.2 + FW_R() * 0.2, 0.3);
        if (ph % 5 === 0) smoke(s.x, s.y, 1 + FW_R(), 0.4 + FW_R() * 0.3, 0, -3);
        if (s.t < 1.2 && !s.fwL) { s.fwL = 1; snd('fwwhistle'); }           // SOUND: firework launch whistle (a rising shriek)
      } else if (k === 'phos') { if (ph % 3 === 0) fwSpark(s.x, s.y, (FW_R() - 0.5) * 8, (FW_R() - 0.5) * 8, 0.45 + FW_R() * 0.3, FW_GOLD, 0.02, 1); }
      else if (k === 'spray') { if ((ph & 1) && sparks.length < FW_CAP) ember(s.x, s.y, (FW_R() - 0.5) * 10, -6 - FW_R() * 10, 0.25 + FW_R() * 0.2, -0.1); if (ph % 9 === 0) smoke(s.x, s.y, 1, 0.4, 0, -4); }
      else if (k === 'sball') { if (ph % 3 === 0) fwSpark(s.x, s.y, (FW_R() - 0.5) * 50, (FW_R() - 0.5) * 50, 0.15 + FW_R() * 0.1, FW_ICE, 0, 1); if (ph % 40 === 0) snd('shockfizz'); }   // SOUND: shock balls fizz
      else if (k === 'can' && (ph & 1)) fwSpark(s.x, s.y, (FW_R() - 0.5) * 10, (FW_R() - 0.5) * 10, 0.3, FW_EMBER, 0.1, 0);   // its fuse
    }
    for (let i = fws.length - 1; i >= 0; i--) if (fwFinale(fws[i])) fws.splice(i, 1);
  }
  function fwBusy() { return fws.length > 0; }                            // the finale's show holds the flight; the stars do not
  // ---- drawing ----
  function drawFw() {
    const yT = Math.ceil(camOY);
    for (let i = 0; i < shots.length; i++) {                              // the shells that 16-drawing leaves to us
      const s = shots[i], w = s.w; if (!w.fwk) continue;
      const x = Math.round(s.x) - camXi, y = Math.round(s.y) - camYi; if (y < yT + 2) continue;
      const k = w.fwk, fl = (tickN + i) & 1;
      if (k === 'candle') {                                               // a glowing coloured ball
        const c = NEON[(s.hue || 0) % NEON.length]; cx.fillStyle = c; cx.fillRect(x - 1, y - 2, 3, 5); cx.fillRect(x - 2, y - 1, 5, 3);
        cx.fillStyle = fl ? '#ffffff' : fwPal(c)[0]; cx.fillRect(x - 1, y - 1, 3, 3); cx.fillStyle = '#ffffff'; cx.fillRect(x, y, 1, 1);
      } else if (k === 'rocket') {                                        // a stick rocket, nose along its flight, a flame at its tail
        const v = Math.sqrt(s.vx * s.vx + s.vy * s.vy) || 1, ux = s.vx / v, uy = s.vy / v;
        line(x - ux * 7, y - uy * 7, x - ux * 2, y - uy * 2, '#8a6a4a'); line(x - ux * 4, y - uy * 4, x, y, w.fwb === 'spray' ? '#e0524a' : w.fwb === 'shock' ? '#4ff0ff' : '#ff4fd8', 2);
        cx.fillStyle = fl ? '#ffe27a' : '#ffffff'; cx.fillRect(Math.round(x - ux * 6) - 1, Math.round(y - uy * 6), 2, 2);
      } else if (k === 'phos') {                                          // white-hot phosphorus
        const z = w.r >= 8 ? 3 : 2; cx.fillStyle = fl ? '#fff3c4' : '#ffe27a'; cx.fillRect(x - 1, y - 1, z, z); cx.fillStyle = '#ffffff'; cx.fillRect(x - (z > 2 ? 0 : 1), y - (z > 2 ? 0 : 1), 1, 1);
      } else if (k === 'spray') {                                         // a molten droplet
        cx.fillStyle = '#e0524a'; cx.fillRect(x - 1, y - 1, 3, 3); cx.fillStyle = fl ? '#ffe27a' : '#ff9a3c'; cx.fillRect(x, y - 1, 1, 2);
      } else if (k === 'sball') {                                         // a crackling ball of charge
        cx.fillStyle = '#4ff0ff'; cx.fillRect(x - 1, y - 1, 3, 3); cx.fillStyle = '#ffffff'; cx.fillRect(x, y, 1, 1);
        for (let q = 0; q < 2; q++) { const a = FW_R() * 6.283, d = 3 + FW_R() * 3; cx.fillStyle = q ? '#c8fbff' : '#8ad4ff'; cx.fillRect(Math.round(x + Math.cos(a) * d), Math.round(y + Math.sin(a) * d), 1, 1); }
      } else if (k === 'can') fwCanDraw(x, y, ((s.t * 8) | 0) & 1, '#ff4fd8');
    }
    for (let i = 0; i < fws.length; i++) for (let j = 0; j < 3; j++) {   // the finale's tubes
      const b = fws[i].tb[j]; if (!b) continue; const x = Math.round(b.x) - camXi, y = Math.round(b.y) - camYi;
      fwCanDraw(x, y, b.set ? 0 : ((b.spin | 0) & 1), b.col);
      if (b.fl > 0) { cx.fillStyle = (tickN & 1) ? '#ffffff' : '#ffe27a'; cx.fillRect(x - 2, y - 11, 5, 2); cx.fillRect(x - 1, y - 13, 3, 2); }   // the muzzle flash
    }
    for (let i = 0; i < fwStars.length; i++) {                            // the stars: bright and fat while young, then twinkling out
      const p = fwStars[i], x = (p.x | 0) - camXi, y = (p.y | 0) - camYi, q = p.life / p.max;
      if (q < 0.3 && ((tickN + p.n) % (p.gl || p.cr ? 3 : 4)) === 0) continue;
      const tl = Math.min(1, 12 / (Math.abs(p.vx) + Math.abs(p.vy) + 1) / 0.07) * 0.07;   // a streak behind it, 0.07 s of its flight and at most 12 px: the radial lines of a break, shrinking as it slows
      if ((Math.abs(p.vx) + Math.abs(p.vy)) * tl >= 2) line(x, y, x - p.vx * tl, y - p.vy * tl, p.pal[p.pal.length - 2]);
      if (q > 0.4) { cx.fillStyle = p.col; cx.fillRect(x - 1, y, 3, 1); cx.fillRect(x, y - 1, 1, 3); cx.fillStyle = q > 0.85 ? '#ffffff' : p.pal[0]; cx.fillRect(x, y, 1, 1); }
      else { cx.fillStyle = p.gl && ((tickN + p.n) & 1) ? '#ffffff' : p.col; cx.fillRect(x, y, q > 0.15 ? 2 : 1, q > 0.15 ? 2 : 1); }
    }
    for (let i = 0; i < fwFl.length; i++) {                               // flashes at the heart of a break, and arcs out of the shock ones
      const L = fwFl[i]; if (L.t > L.dur) continue; const p = L.t / L.dur, x = Math.round(L.x) - camXi, y = Math.round(L.y) - camYi;
      disc(x, y, L.r * (1 - p * 0.6), p < 0.4 ? '#ffffff' : L.col, p < 0.5 ? 0 : 1 + (tickN & 1));
      if (L.zap) for (let q = 0; q < L.zap; q++) {                        // jagged arcs, new every frame
        let ax = x, ay = y; const a = FW_R() * 6.283, len = L.r * (2 + FW_R() * 3), st = 4;
        for (let d = 0; d < len; d += st) { const bx = x + Math.cos(a) * (d + st) + (FW_R() - 0.5) * 6, by = y + Math.sin(a) * (d + st) + (FW_R() - 0.5) * 6; line(ax, ay, bx, by, q & 1 ? '#ffffff' : '#8ad4ff'); ax = bx; ay = by; }
      }
    }
  }
  function fwCanDraw(x, y, tilt, col) {                                   // a mortar tube / the finale canister: dark outline, card body, a coloured band; y is its foot
    cx.fillStyle = '#141226'; cx.fillRect(x - 3 + tilt, y - 10, 7, 11);
    cx.fillStyle = '#b8a888'; cx.fillRect(x - 2 + tilt, y - 9, 5, 9);
    cx.fillStyle = col; cx.fillRect(x - 2 + tilt, y - 6, 5, 2); cx.fillStyle = '#5a4660'; cx.fillRect(x - 1 + tilt, y - 9, 3, 1);
  }
  // ---------- FIREWORKS SHOW: a kit item that is only for show ----------
  // useItem (13-computer-players.js) calls showStart: two launcher racks pop up either side of the tank (46 px out, on the ground there)
  // and put on 30 seconds of fireworks: a build-up, three waves with quiet beats between, shaped breaks (pictures in stars) through it,
  // and a finale with the flag. It harms nothing, changes no ground and blocks nothing: the racks are drawn only, and the show is looks
  // only (Math.random, never the shared dice). It runs in the background, through aim, flight and settle, and holds nothing up; pausing
  // pauses it (it is stepped from step()). The racks stay up until the round ends; everything goes at round end or back to the menu.
  // It is local eye-candy: online the item use is replayed on every device (useItem, as for any item), the show itself is not in the
  // snapshot, and a device that joins mid-show simply has none.
  // Its stars are its own (fsP, a fixed pool of FS_MAX, never the game's sparks); FS_RES of them are kept for the shaped breaks.
  const FS_MAX = 1400, FS_RES = 380, FS_TRAIL = 950, FS_LEN = 30, FS_G = 100, FSW_R = Math.random;   // pool; kept for shapes; no trail sparks above this many; seconds; the shells' own gravity
  const FS_TW = 1, FS_STROBE = 2, FS_CRACK = 4, FS_TRL = 8, FS_SPLIT = 16, FS_SHAPE = 32, FS_HEAD = 64;   // star flags: twinkles out, strobes, pops at the end, leaves a trail, splits (crossette), part of a picture, a rising shell
  const fsP = []; for (let i = 0; i < FS_MAX; i++) fsP.push({ x: 0, y: 0, vx: 0, vy: 0, life: 0, max: 1, k: 0, g: 0, c: '', p: null, f: 0, sz: 1, ph: 0, wv: 0, n: 0, ev: null });   // allocated once
  let fsN = 0, fsShow = null, fsRacks = [], fsSmoke = [], fsClock = 0, fsTick = 0, fsCrT = 0, fsArt = null;
  const FS_KEY = { R: '#ff3a3a', W: '#ffffff', B: '#3f6bff', Y: '#ffd84f', G: '#5cff5a', N: '#d08a44', C: '#4ff0ff', K: '#dde2ee', P: '#ff4fd8', O: '#ff8a3c', V: '#b06bff' };
  // the pictures: one star per letter (FS_KEY colours), '.' for none. sz: how wide it opens, in px. wave: it ripples like cloth.
  const FS_SHAPES = {
    flag: { sz: 124, wave: 1.6, rows: ['BWBWBWBWBWRRRRRRRRRRRRRRR', 'BBWBWBWBWBWWWWWWWWWWWWWWW', 'BWBWBWBWBWRRRRRRRRRRRRRRR', 'BBWBWBWBWBWWWWWWWWWWWWWWW', 'BWBWBWBWBWRRRRRRRRRRRRRRR', 'BBWBWBWBWBWWWWWWWWWWWWWWW', 'BWBWBWBWBWRRRRRRRRRRRRRRR',
      'WWWWWWWWWWWWWWWWWWWWWWWWW', 'RRRRRRRRRRRRRRRRRRRRRRRRR', 'WWWWWWWWWWWWWWWWWWWWWWWWW', 'RRRRRRRRRRRRRRRRRRRRRRRRR', 'WWWWWWWWWWWWWWWWWWWWWWWWW', 'RRRRRRRRRRRRRRRRRRRRRRRRR'] },
    ufo: { sz: 82, rows: ['......CCCCC......', '....CCWWWWWCC....', '...CWWWWWWWWWC...', '.KKKKKKKKKKKKKKK.', 'KKYKKKYKKKYKKKYKK', '.KKKKKKKKKKKKKKK.', '....GG.G.G.GG....', '...G..G.G.G..G...', '..G..G..G..G..G..', '.G..G...G...G..G.'] },
    tree: { sz: 70, rows: ['.......Y.......', '......YYY......', '.......G.......', '......GGG......', '.....GRGGG.....', '....GGGGGBG....', '.....GGGGG.....', '....GGYGGGG....', '...GGGGGGRGG...', '..GBGGGGGGGGG..', '....GGGGGGG....', '...GGRGGGGYGG..', '..GGGGGGGBGGGG.', '.GGYGGGGGGGGRGG', '......NNN......', '......NNN......'] },
    baseball: { sz: 62, rows: ['.....WWWWW.....', '...WWWWWWWWW...', '..WRWWWWWWWRW..', '.WWRWWWWWWWRWW.', '.WWWRWWWWWRWWW.', 'WWWWRWWWWWRWWWW', 'WWWWRWWWWWRWWWW', 'WWWWRWWWWWRWWWW', 'WWWWRWWWWWRWWWW', 'WWWWRWWWWWRWWWW', '.WWWRWWWWWRWWW.', '.WWRWWWWWWWRWW.', '..WRWWWWWWWRW..', '...WWWWWWWWW...', '.....WWWWW.....'] },
    football: { sz: 80, rows: ['.......NNNNNNN.......', '....NNNNWNWNWNNNN....', '..NNNNNWWWWWWWNNNNN..', '.NNWNNNNWNWNWNNNNWNN.', 'NNNWNNNNNNNNNNNNNWNNN', 'NNNWNNNNNNNNNNNNNWNNN', '.NNWNNNNNNNNNNNNNWNN.', '..NNNNNNNNNNNNNNNNN..', '....NNNNNNNNNNNNN....', '.......NNNNNNN.......'] },
    rifle: { sz: 100, rows: ['............KKKKKK................', '............K....K.......K.........', 'KKK.......KKKKKKKKKKKKKKKKK.........', 'KKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKYY', 'KKKK......KKKKKKKKKKKKKKKKK........', 'KKK........KK..KKK................', '...........KK...KKK...............', '..........KK.....KKK..............', '.................KK...............'] },
    eagle: { sz: 104, rows: ['NN.......................NN', 'NNN.........WW..........NNN', '.NNNN......WWWY.......NNNN.', '.NNNNNN....WWW......NNNNNN.', '..NNNNNNN..NNN....NNNNNNN..', '..NNNNNNNNNNNNNNNNNNNNNNN..', '...NNNNNNNNNNNNNNNNNNNNN...', '....NNNNN.NNNNNNN.NNNNN....', '.....NNN...NNNNN...NNN.....', '............NNN............', '...........YNWNY...........', '..........Y.WWW.Y..........', '...........WWWWW...........'] },
    dragon: { sz: 132, rows: ['..................................YY.Y.....', '..........YYY.....................GGGGGG...', '........GGGGGGG..................GGGGWGGG..', '......GGGGYYYGGGG...............GGGGGGGGGRO', '.....GGG.......GGG.............GGGG..GGGRROOY', '....GGG.........GGG...........GGG....RRROOOYY', '...GGG...........GGG.........GGG......RROOY', '..GGG.............GGGG.....GGGG', '.GGY...............GGGGGGGGGGG', 'GGY..................YYYYYYY', 'Y'] },
    heart: { sz: 62, rows: ['..PPP...PPP..', '.PPPPP.PPPPP.', 'PPPPPPPPPPPPP', 'PPPPPPPPPPPPP', '.PPPPPPPPPPP.', '..PPPPPPPPP..', '...PPPPPPP...', '....PPPPP....', '.....PPP.....', '......P......'] },
    star: { sz: 66, rows: ['.......Y.......', '.......Y.......', '......YYY......', '......YYY......', 'YYYYYYYYYYYYYYY', '.YYYYYYYYYYYYY.', '...YYYYYYYYY...', '....YYYYYYY....', '....YYYYYYY....', '...YYYY.YYYY...', '...YYY...YYY...', '..YY.......YY..', '..Y.........Y..'] },
    smiley: { sz: 66, rows: ['....YYYYYYY....', '..YY.......YY..', '.Y...........Y.', '.Y...C...C...Y.', 'Y....C...C....Y', 'Y.............Y', 'Y.............Y', 'Y..R.......R..Y', '.Y..R.....R..Y.', '.Y...RRRRR...Y.', '..YY.......YY..', '....YYYYYYY....'] },
    peace: { sz: 66, rows: ['....WWWWWWW....', '..WW...W...WW..', '.W.....W.....W.', '.W.....W.....W.', 'W......W......W', 'W......W......W', 'W.....WWW.....W', 'W....W.W.W....W', 'W...W..W..W...W', '.W.W...W...W.W.', '.WW....W....WW.', '..WW...W...WW..', '....WWWWWWW....'] },
    tank: { sz: 84, rows: ['..........KKKKKKKKKKK', '.......GGGGG.........', '.....GGGGGGGGG.......', '..GGGGGGGGGGGGGGGG...', '.KKKKKKKKKKKKKKKKKK..', 'KK.W..W..W..W..W..KK.', '.KKKKKKKKKKKKKKKKKK..'] },
    saturn: { sz: 92, rows: ['..........OOOOO..........', '........OOYYYYYOO........', '.......OYYYYYYYYYO.....CC', '......OYYYYYYYYYYYO.CCC..', '..CCCCCCCCCCCCCCCCCCC....', 'CCC...OYYYYYYYYYYYO......', 'C.....OYYYYYYYYYYYO......', '.......OYYYYYYYYYO.......', '........OOYYYYYOO........', '..........OOOOO..........'] }
  };
  const FS_PICS = Object.keys(FS_SHAPES).filter(function (k) { return k !== 'flag'; });   // the flag is kept for the finale
  const FS_SETS = [[NEON[0], NEON[1]], [NEON[2], NEON[3]], [NEON[4], NEON[1]], [NEON[5], NEON[3]], ['#ff3a3a', '#ffffff', '#3f6bff'], [NEON[0], '#ffffff'], [NEON[1], NEON[4]], ['#ffd84f', NEON[2]]];   // colour pairs a break may take
  function fsAdd(x, y, vx, vy, life, c, p, k, g, f, sz, res) {          // a star from the pool, or null when it is full (res: may use the part kept for pictures)
    if (fsN >= (res ? FS_MAX : FS_MAX - FS_RES)) return null;
    const s = fsP[fsN++]; s.x = x; s.y = y; s.vx = vx; s.vy = vy; s.life = life; s.max = life; s.c = c; s.p = p; s.k = k; s.g = g; s.f = f; s.sz = sz; s.ph = 0; s.wv = 0; s.n = (FSW_R() * 64) | 0; s.ev = null;
    return s;
  }
  function fsDim(c, far) { return far ? fwMix(c, '#101828', 0.4) : c; }   // a distant shell's colours, dulled
  // ---- the item ----
  function showCan(t) { return !fsShow; }                                 // the picker: one show at a time
  function showStart(t, sd) {                                             // sd: the seed of its running order and every choice in it, so the show is the same show on every device                                                 // useItem: false if a show is already on (a replay from another device starts it regardless)
    if (fsShow && !NET.ghost) return false;
    if (!fsArt) { fsArt = { f: [0, 1, 2, 3].map(function (n) { const im = artImg('art/fx/parts/show-rack-' + n + '.png'); return im; }), fire: artImg('art/fx/parts/show-rack-fire.png') }; }
    if (fsRacks.length > 4) fsRacks.splice(0, fsRacks.length - 4);      // racks from an earlier show this round stay; at most six standing
    const L = fsRack(t, -1), R = fsRack(t, 1);
    const rr = rngOf(sd >>> 0); fsShow = { t: 0, own: t, R: [L, R], ev: fsProgram(rr), q: 0, em: [], box: [], rr: rr };
    snd('fwthoomp');                                                      // SOUND: the racks thump down
    return true;
  }
  function fsRack(t, dir) {                                               // a rack stood on the ground dir * 46 px from the tank
    const x = clamp(Math.round(t.x + dir * 46), 12, W - 13); let y = groundAt(x, Math.max(0, Math.round(t.y) - 60));
    for (let k = 0; k < 60 && y > 1 && solid(cell(x, y - 1)); k++) y--;   // up to the surface if that was inside a bank
    const r = { x: x, y: y, dir: dir, t: 0, fire: 0, own: t }; fsRacks.push(r); return r;
  }
  function showAi(t) {                                                    // aiKit: a computer lets one off after a kill, or now and then for the fun of it (rare)
    const k = t.pl.kills || 0, had = t.fwK === undefined ? k : t.fwK; t.fwK = k;
    if (fsShow || !(t.pl.items.show > 0)) return;
    if (k > had || Math.random() < 0.03) useItem(t, item('show'));        // off the shared dice: it is only for show, and the use is sent as any item is
  }
  function fsStop() { fsShow = null; fsRacks.length = 0; fsN = 0; fsSmoke.length = 0; }
  // ---- the running order: a build-up, three waves with quiet beats, a picture every second and a half, the finale ----
  function fsProgram(R) {
    const E = [], ev = function (at, k, o) { o = o || {}; o.at = at; o.k = k; E.push(o); }, pick = function (a) { return a[(R() * a.length) | 0]; };
    const shell = function (at, b, s, far) { ev(at, 's', { b: b, s: s, far: !!far }); };
    const KINDS = ['peony', 'chrys', 'ring', 'dring', 'palm', 'cross', 'strobe', 'willow', 'crackle'];
    const wave = function (a, b, rate) { for (let t = a; t < b; t += (0.5 + R()) / rate) shell(t, pick(KINDS), 0.65 + R() * 0.5, R() < 0.4); };
    ev(0.8, 'fount', { r: 0, d: 2.2 }); ev(1.0, 'fount', { r: 1, d: 2.2 });   // the build-up: fountains, single shells, a roman candle each side
    for (let t = 1.2; t < 6; t += 0.75 + R() * 0.4) shell(t, pick(['peony', 'ring', 'chrys', 'willow']), 0.75 + R() * 0.2, R() < 0.25);
    ev(2.3, 'candle', { r: 0, n: 6 }); ev(4.0, 'candle', { r: 1, n: 6 });
    wave(6, 12, 2.4); ev(7.2, 'candle', { r: 1, n: 8 }); ev(10.1, 'candle', { r: 0, n: 8 });
    shell(12.3, 'chrys', 1.35); ev(13.6, 'salute');                       // a quiet beat: one big shell, one bang
    wave(14, 20, 3); ev(15, 'fount', { r: 0, d: 2 }); ev(15.2, 'fount', { r: 1, d: 2 }); ev(17, 'candle', { r: 0, n: 7 }); ev(18.4, 'candle', { r: 1, n: 7 });
    shell(20.3, 'willow', 1.45);                                          // another: a great gold willow
    wave(22, 25, 3.6); ev(23, 'candle', { r: 0, n: 6 }); ev(23.3, 'candle', { r: 1, n: 6 });
    const pics = FS_PICS.slice(); for (let i = pics.length - 1; i > 0; i--) { const j = (R() * (i + 1)) | 0, q = pics[i]; pics[i] = pics[j]; pics[j] = q; }
    [4.6, 6.6, 8.1, 9.6, 11.1, 13.0, 14.6, 16.1, 17.6, 19.1, 21.0, 22.4, 23.9].forEach(function (t, i) { ev(t, 'pic', { name: pics[i % pics.length] }); });   // every picture once
    ev(25, 'finale');                                                     // the finale: a barrage from both racks, a wall of gold willows, the flag, the salutes, then quiet
    for (let t = 25; t < 27.6; t += 0.09 + R() * 0.08) shell(t, pick(['peony', 'chrys', 'dring', 'palm', 'cross', 'ring', 'strobe']), 0.8 + R() * 0.5, R() < 0.3);
    ev(25.2, 'fount', { r: 0, d: 3 }); ev(25.3, 'fount', { r: 1, d: 3 }); ev(25.4, 'candle', { r: 0, n: 10 }); ev(25.6, 'candle', { r: 1, n: 10 });
    ev(25.9, 'pic', { name: 'flag', mid: true });
    for (let i = 0; i < 7; i++) ev(26.6 + i * 0.07, 'wall', { i: i });
    for (let i = 0; i < 4; i++) ev(27.9 + i * 0.25 + R() * 0.1, 'salute');
    E.sort(function (a, b) { return a.at - b.at; }); return E;
  }
  // ---- launching ----
  function fsView() { const w = VW / zEff, h = VH / zEff; return { x: vx, y: vy, w: w, h: h }; }   // the part of the world on screen
  function fsSky(V, x, lo, hi, R) { const g = groundAt(x, 0); return Math.min(V.y + V.h * (lo + R() * (hi - lo)), g - 90); }   // a height in the sky band, well clear of the ground under it
  function fsMouth(r) { const p = Math.min(1, r.t / 0.4); return { x: r.x + r.dir * 8, y: r.y - 50 * (p < 1 ? p : 1) }; }
  function fsShell(r, tx, ty, ev, far) {                                  // a shell to (tx, ty), from rack r, or (far) up from behind the hills; ev: what it does there
    let x0, y0, T; const R = fsShow.rr, q1 = R(), q2 = R(), q3 = R();     // the show's own dice: the same three numbers either way
    if (far || !r) { x0 = tx + (q1 - 0.5) * 30; y0 = Math.max(ty + 60, Math.min(groundAt(tx, 0), fsView().y + fsView().h)); T = 0.9 + q2 * 0.4; }
    else { const m = fsMouth(r); x0 = m.x; y0 = m.y; T = 1.0 + q2 * 0.5; r.fire = 3; if (q3 < 0.3) snd('fwwhistle'); snd('fwthoomp'); }   // SOUND: launch thump; a whistle now and then
    const s = fsAdd(x0, y0, (tx - x0) / T, (ty - y0) / T - 0.5 * FS_G * T, T, far ? '#a08050' : '#ffe27a', null, 0, FS_G, FS_HEAD, far ? 1 : 2, ev.b === 'pic');
    if (s) { s.ev = ev; ev.far = !!far; }
    return s;
  }
  function fsRun(e) {                                                     // the running order says: now this
    const S = fsShow, V = fsView(), R = S.rr;                             // the show's own dice: where on the screen, which colours, which rack
    const rack = function (i) { const r = S.R[i === undefined ? (R() * 2) | 0 : i]; return r; };
    if (e.k === 's') { const rk = rack(), tx = V.x + V.w * (0.06 + R() * 0.88), ty = fsSky(V, tx, e.far ? 0.08 : 0.12, e.far ? 0.3 : 0.42, R); fsShell(rk, tx, ty, { b: e.b, s: e.s, c: FS_SETS[(R() * FS_SETS.length) | 0] }, e.far); return; }
    if (e.k === 'wall') { const tx = V.x + V.w * (0.1 + e.i * 0.8 / 6), ty = fsSky(V, tx, 0.36, 0.42, R); fsShell(rack(e.i & 1), tx, ty, { b: 'willow', s: 1, c: ['#ffd84f'] }, false); return; }
    if (e.k === 'salute') { const rk = rack(), tx = V.x + V.w * (0.2 + R() * 0.6); fsShell(rk, tx, fsSky(V, tx, 0.15, 0.35, R), { b: 'salute', s: 1 }, false); return; }
    if (e.k === 'pic') {                                                  // a picture, somewhere no other picture is
      const P = FS_SHAPES[e.name], half = P.sz / 2 + 12; let best = null;
      const tries = []; for (let k = 0; k < 10; k++) tries.push(R(), R());   // all ten tries' numbers drawn first: how many are used depends on this screen
      for (let k = 0; k < 10 && !best; k++) {
        const tx = e.mid ? V.x + V.w * (0.42 + tries[k * 2] * 0.16) : V.x + V.w * (0.15 + tries[k * 2] * 0.7), q = tries[k * 2 + 1], ty = Math.max(V.y + half + 8, fsSky(V, tx, e.mid ? 0.16 : 0.14, e.mid ? 0.22 : 0.34, function () { return q; })), ok = S.box.every(function (b) { return b.until < S.t || Math.abs(b.x - tx) > b.h + half || Math.abs(b.y - ty) > b.h * 0.6 + half * 0.6; });
        if (ok || k === 9) best = { x: tx, y: ty };
      }
      S.box.push({ x: best.x, y: best.y, h: half, until: S.t + 4.2 });
      fsShell(rack(best.x < S.own.x ? 0 : 1), best.x, best.y, { b: 'pic', name: e.name }, false); return;
    }
    if (e.k === 'candle') { S.em.push({ k: 'c', r: rack(e.r), n: e.n, next: 0 }); return; }
    if (e.k === 'fount') { S.em.push({ k: 'f', r: rack(e.r), d: e.d }); return; }
    if (e.k === 'finale') { snd('fwfinale'); return; }                    // SOUND: the finale's opening roar
  }
  // ---- the breaks ----
  function fsBall(x, y, n, V, cols, life, k, g, f, sz, far, ring, tilt, rot) {   // n stars thrown out as from a sphere (ring: all at the rim, as a tilted circle)
    const ct = Math.cos(rot || 0), st = Math.sin(rot || 0);
    for (let i = 0; i < n; i++) {
      const a = (i + (ring ? 0 : FSW_R() * 0.8)) / n * 6.283, u = FSW_R() * 2 - 1, sp = ring ? V : V * Math.sqrt(1 - u * u) * (0.88 + FSW_R() * 0.12);
      let ux = Math.cos(a) * sp, uy = Math.sin(a) * sp * (tilt || 1); const rx = ux * ct - uy * st; uy = ux * st + uy * ct; ux = rx;
      const c = fsDim(cols[i % cols.length], far);
      fsAdd(x, y, ux, uy, life * (0.85 + FSW_R() * 0.3), c, fwPal(c), k, g, f, sz);
    }
  }
  function fsBreak(x, y, e) {
    const far = !!e.far, s = (e.s || 1) * (far ? 0.55 : 1), z = far ? 1 : 2, cols = e.c || FS_SETS[0], b = e.b;
    if (b === 'pic') { fsPic(x, y, e.name); return; }
    if (b === 'pop') { fsBall(x, y, 7, 45, [e.c[0], '#ffffff'], 0.5, 3, 30, 0, 1, false); return; }   // a candle ball's little pop at the end
    fsAdd(x, y, 0, 0, 0.07, '#ffffff', null, 0, 0, 0, far ? 2 : 4 + (s > 1.1 ? 2 : 0));   // the flash at the heart
    if (b === 'peony') { fsBall(x, y, Math.round(44 * s), 125 * s, cols, 1.5, 2, 28, FS_TW, z, far); }
    else if (b === 'chrys') { fsBall(x, y, Math.round(34 * s), 130 * s, cols, 1.7, 2, 30, FS_TW | FS_TRL, z, far); }
    else if (b === 'ring') { fsBall(x, y, Math.round(32 * s), 110 * s, cols.slice(0, 1), 1.4, 2, 18, FS_TW, z, far, true, 0.35 + FSW_R() * 0.65, FSW_R() * 3); }
    else if (b === 'dring') { const t = 0.4 + FSW_R() * 0.6, r = FSW_R() * 3; fsBall(x, y, Math.round(30 * s), 125 * s, [cols[0]], 1.4, 2, 18, FS_TW, z, far, true, t, r); fsBall(x, y, Math.round(20 * s), 70 * s, [cols[1] || '#ffffff'], 1.4, 2, 18, FS_TW, z, far, true, t, r); }
    else if (b === 'willow') { fsBall(x, y, Math.round(40 * s), 95 * s, ['#ffd84f', '#ffe9a0'], 3.0, 1.3, 55, FS_TRL | FS_TW, z, far); }
    else if (b === 'palm') {                                              // thick arms, each a line of stars, drooping like fronds
      const arms = 7 + ((FSW_R() * 3) | 0), c = fsDim(cols[0], far);
      for (let a = 0; a < arms; a++) { const an = a / arms * 6.283 + FSW_R() * 0.3; for (let q = 0; q < 5; q++) { const v = 130 * s * (0.55 + q * 0.11); fsAdd(x, y, Math.cos(an) * v, Math.sin(an) * v - 20, 2.0, q === 4 ? '#ffffff' : c, q === 4 ? null : FW_GOLD, 1.5, 45, FS_TRL, z); } }
    }
    else if (b === 'cross') { fsBall(x, y, Math.round(12 * s + 2), 95 * s, cols, 1.2, 1.8, 20, FS_SPLIT, z, far); }
    else if (b === 'strobe') { fsBall(x, y, Math.round(40 * s), 85 * s, ['#ffffff', '#e8f0ff'], 2.4, 1.8, 10, FS_STROBE, z, far); if (!far) snd('fwcrackle'); }   // SOUND: glitter crackle
    else if (b === 'crackle') { fsBall(x, y, Math.round(48 * s), 60 * s, ['#ffe9a0', '#ffffff'], 1.1, 2.2, 12, FS_CRACK, 1, far); }
    else if (b === 'salute') { for (let i = 0; i < 14; i++) { const a = FSW_R() * 6.283, v = 120 + FSW_R() * 60; fsAdd(x, y, Math.cos(a) * v, Math.sin(a) * v, 0.25, '#ffffff', null, 4, 0, 0, 1); } fsAdd(x, y, 0, 0, 0.12, '#ffffff', null, 0, 0, 0, 10); skyFlash = Math.max(skyFlash, 0.22); snd('fwbreak'); return; }   // SOUND: a salute's bang
    if (!far && s >= 0.8) snd('fwbreak');                                 // SOUND: a shell breaking (the audio keeps it to a few a second)
    if (!far && s >= 1.3) skyFlash = Math.max(skyFlash, 0.1);
    if (!far && fsSmoke.length < 40) fsSmoke.push({ x: x, y: y, r: 6 + s * 6, life: 4, max: 4 });
  }
  function fsPic(x, y, name) {                                            // a picture: each star flies straight to its place, hangs there twinkling, and fades
    const P = FS_SHAPES[name], rows = P.rows, h = rows.length; let w = 0; for (let r = 0; r < h; r++) w = Math.max(w, rows[r].length);
    const sp = P.sz / w, K = 3.6;                                         // spacing; drag: travel = v / K, so each is thrown at its offset times K
    for (let r = 0; r < h; r++) for (let c = 0; c < rows[r].length; c++) {
      const ch = rows[r][c]; if (ch === '.') continue; const col = FS_KEY[ch] || '#ffffff', dx = (c - (w - 1) / 2) * sp, dy = (r - (h - 1) / 2) * sp;
      const s = fsAdd(x, y, dx * K, dy * K, 2.9 + FSW_R() * 0.3, col, fwPal(col), K, 0, FS_SHAPE | FS_TW, 2, true); if (!s) return;
      s.ph = c * 0.42; s.wv = P.wave || 0;
    }
    fsAdd(x, y, 0, 0, 0.1, '#ffffff', null, 0, 0, 0, 8, true); snd('fwbreak');   // SOUND: a picture shell's break
    if (fsSmoke.length < 40) fsSmoke.push({ x: x, y: y, r: 10, life: 4, max: 4 });
  }
  // ---- every tick (from step(); pausing stops it) ----
  function showStep() {
    if (state === 'menu' || state === 'shop' || state === 'over' || (fsRacks.length && tanks.indexOf(fsRacks[0].own) < 0)) { fsStop(); return; }   // the round is over: the racks go
    fsClock += DT; fsTick++;
    const S = fsShow;
    if (S) {
      S.t += DT;
      while (S.q < S.ev.length && S.ev[S.q].at <= S.t) fsRun(S.ev[S.q++]);
      for (let i = S.em.length - 1; i >= 0; i--) {                        // roman candles and fountains at the racks
        const m = S.em[i], mo = fsMouth(m.r);
        if (m.k === 'c') {
          m.next -= DT; if (m.next > 0) continue;
          const col = NEON[(S.rr() * NEON.length) | 0], pop = S.rr() < 0.4, b = fsAdd(mo.x, mo.y, m.r.dir * (10 + FSW_R() * 35), -(200 + FSW_R() * 70), 1.1 + FSW_R() * 0.4, col, null, 0, FS_G * 1.2, FS_HEAD, 3);
          if (b && pop) b.ev = { b: 'pop', c: [col] };
          m.r.fire = 3; m.next = 0.15 + S.rr() * 0.08; snd('candlepop');   // SOUND: a roman candle ball
          if (--m.n <= 0) S.em.splice(i, 1);
        } else {
          for (let q = 0; q < 3; q++) fsAdd(mo.x + (FSW_R() - 0.5) * 4, mo.y, (FSW_R() - 0.5) * 70, -(110 + FSW_R() * 110), 0.7 + FSW_R() * 0.5, '#ffe27a', FW_GOLD, 0.6, 120, FS_TW, 1);
          if (fsTick % 15 === 0) { light(mo.x, mo.y, 26, 0.12, 0.7); snd('fwcrackle'); }   // SOUND: a fountain's fizz
          m.d -= DT; if (m.d <= 0) S.em.splice(i, 1);
        }
      }
      if (S.t >= FS_LEN) fsShow = null;                                   // over: the racks stay up till the round ends
    }
    for (let i = 0; i < fsRacks.length; i++) {                            // the racks: pop up, stand on whatever ground is there
      const r = fsRacks[i]; r.t += DT; if (r.fire > 0) r.fire--;
      if (r.y < H - FLOOR && !solid(cell(r.x, r.y))) r.y = Math.min(H - FLOOR, r.y + 2);
      else for (let k = 0; k < 3 && r.y > 1 && solid(cell(r.x, r.y - 1)); k++) r.y--;
    }
    let crack = false;
    for (let i = fsN - 1; i >= 0; i--) {                                  // the stars
      const s = fsP[i]; s.life -= DT;
      if (s.life <= 0) {
        if (s.ev) fsBreak(s.x, s.y, s.ev);
        else if (s.f & FS_CRACK) { crack = true; fsAdd(s.x, s.y, 0, 0, 0.06, '#ffffff', null, 0, 0, 0, 2); }
        const L = fsP[--fsN]; fsP[fsN] = fsP[i]; fsP[i] = L; continue;    // swap it out: the pool never allocates
      }
      if (s.k) { const d = 1 - s.k * DT; s.vx *= d; s.vy *= d; }
      s.vy += s.g * DT; s.x += s.vx * DT; s.y += s.vy * DT;
      if (s.f & FS_SHAPE) { if (s.life < s.max * 0.3) s.vy += 14 * DT; continue; }   // a picture droops a little as it fades
      if (s.f & FS_HEAD) {                                                // a rising shell wobbles and spits sparks
        s.x += Math.sin(fsClock * 31 + s.n) * 0.35;
        if ((fsTick + s.n) & 1 && fsN < FS_TRAIL) fsAdd(s.x, s.y, (FSW_R() - 0.5) * 14, 8 + FSW_R() * 12, 0.3 + FSW_R() * 0.25, s.c, s.sz > 2 ? fwPal(s.c) : FW_EMBER, 1.5, 30, 0, 1);
      } else if ((s.f & FS_TRL) && (fsTick + s.n) % 4 === 0 && fsN < FS_TRAIL) fsAdd(s.x, s.y, s.vx * 0.05, s.vy * 0.05, 0.5 + FSW_R() * 0.3, s.c, s.p, 1, 12, FS_TW, 1);
      else if ((s.f & FS_SPLIT) && s.life < s.max - 0.55) {               // a crossette: each star splits in four
        const v = Math.sqrt(s.vx * s.vx + s.vy * s.vy) * 0.8 + 40, a0 = Math.atan2(s.vy, s.vx) + 0.785, c = s.c === '#ffffff' ? NEON[s.n % NEON.length] : '#ffffff';
        for (let q = 0; q < 4; q++) { const a = a0 + q * 1.571; fsAdd(s.x, s.y, Math.cos(a) * v, Math.sin(a) * v, 0.8, c, fwPal(c), 2, 20, FS_TW, s.sz); }
        s.life = 0.001; s.f = 0;
      }
    }
    if (crack && fsClock - fsCrT > 0.25) { fsCrT = fsClock; snd('fwcrackle'); }   // SOUND: a crackle cloud popping
    for (let i = fsSmoke.length - 1; i >= 0; i--) { const m = fsSmoke[i]; m.life -= DT; if (m.life <= 0) { fsSmoke.splice(i, 1); continue; } m.x += wind * 1.8 * DT; m.y -= 2 * DT; m.r += 3 * DT; }
  }
  // ---- drawing ----
  function drawShow() {                                                   // the sky part: stars and smoke, before the tanks and the ground
    if (fsSmoke.length) {
      for (let i = 0; i < fsSmoke.length; i++) { const m = fsSmoke[i], x = Math.round(m.x) - camXi, y = Math.round(m.y) - camYi, r = m.r; cx.globalAlpha = 0.06 * m.life / m.max; disc(x, y, r, '#a8a4b8'); disc(x - r * 0.5, y + r * 0.2, r * 0.6, '#a8a4b8'); disc(x + r * 0.45, y - r * 0.15, r * 0.55, '#a8a4b8'); }   // three faint overlapping puffs: a soft, lumpy cloud
      cx.globalAlpha = 1;
    }
    let last = ''; const vw = VW + 4, vh = VH + 4;
    for (let i = 0; i < fsN; i++) {
      const s = fsP[i], q = s.life / s.max;
      if ((s.f & FS_TW) && q < 0.3 && ((fsTick + s.n) & 3) === 0) continue;   // twinkling out
      if ((s.f & FS_STROBE) && ((fsTick + s.n) & 6) !== 0) continue;     // strobing: lit one beat in four
      let x = (s.x | 0) - camXi, y = (s.y | 0) - camYi; if (s.wv) y += Math.round(Math.sin(fsClock * 5 + s.ph) * s.wv);
      if (x < -4 || y < -4 || x > vw || y > vh) continue;
      const col = s.p ? s.p[Math.min(s.p.length - 1, ((1 - q) * s.p.length) | 0)] : s.c, z = q > 0.5 || (s.f & (FS_SHAPE | FS_HEAD)) ? s.sz : 1;
      if (col !== last) { cx.fillStyle = col; last = col; }
      cx.fillRect(x - (z >> 1), y - (z >> 1), z, z);
    }
  }
  function drawRacks() {                                                  // the racks, over the ground they stand on
    for (let i = 0; i < fsRacks.length; i++) {
      const r = fsRacks[i], x = r.x - camXi, y = r.y - camYi; if (x < -60 || x > VW + 60) continue;
      const p = Math.min(1, r.t / 0.4), q = p - 1, sc = p < 1 ? Math.max(0.05, 1 + 2.7 * q * q * q + 1.7 * q * q) : 1;   // pops up with a little overshoot
      const im = r.fire > 0 ? fsArt.fire : fsArt.f[((fsClock * 8) | 0) & 3];
      cx.save(); cx.translate(x, y); cx.scale(r.dir < 0 ? -1 : 1, sc);   // drawn facing right; the left one mirrored, so they lean away from the tank
      if (im && im.complete && im.naturalWidth) cx.drawImage(im, -36, -60);
      else fsRackDraw(r);
      cx.restore();
    }
  }
  function fsRackDraw(r) {                                                // until the painted rack loads: a stand of five tubes and a little flag
    cx.fillStyle = '#3a3048'; cx.fillRect(-20, -4, 3, 4); cx.fillRect(17, -4, 3, 4); cx.fillRect(-22, -8, 44, 4);
    for (let k = 0; k < 5; k++) for (let yy = 0; yy < 30; yy++) { cx.fillStyle = yy < 2 ? '#141226' : yy === 12 ? NEON[k % NEON.length] : '#8a6a4a'; cx.fillRect(-17 + k * 7 + (yy >> 3), -9 - yy, 4, 1); }
    if (r.fire > 0) { cx.fillStyle = '#ffe27a'; cx.fillRect(-4, -46, 12, 6); cx.fillStyle = '#ffffff'; cx.fillRect(-1, -44, 6, 3); }
    cx.fillStyle = '#c8ccd8'; cx.fillRect(24, -40, 1, 32);              // the flag on its pole, rippling
    for (let c = 0; c < 9; c++) { const o = Math.round(Math.sin(fsClock * 8 + c * 0.8)); for (let rr = 0; rr < 6; rr++) { cx.fillStyle = c < 4 && rr < 3 ? '#3f6bff' : rr & 1 ? '#ffffff' : '#ff3a3a'; cx.fillRect(25 + c, -40 + rr + o, 1, 1); } }
  }
  // ---------- shots ----------
  function muzzle(t) {                                                    // the end of this vehicle's own barrel (or rocket pod), as drawBarrel draws it: pivot px ahead of centre and py up, len long, all doubled on the field
    const a = t.a * Math.PI / 180, K = KINDS[t.kind || 0], c = DM.cos(a), s = DM.sin(a), L = K.len * 2 + 1;
    return { x: t.x + (K.px ? (t.a > 90 ? -K.px : K.px) * 2 : 0) + c * L, y: t.y - K.py * 2 - s * L, c: c, s: s };
  }
  function speedOf(p) { return 60 + p * 2.7; }
  // FIRE: the shot goes at the top of the next step (goRun, 21-online-play.js), on this device and every other one alike.
  // auto: the computer or the fire clock, which a pause card on this device does not hold up online
  function fire(auto) {
    if (state !== 'aim' || (paused && !auto) || goReq) return;
    if (vol) { volReady(); return; }                                      // planning a volley: FIRE means READY (08b-volley.js)
    if (NET.on && !netAuth(cur)) return;
    goReq = { k: 'fire' };
  }
  function shoot(t) {                                                     // t's gun goes off, as it is aimed (fire, and each gun of a volley)
    const w = WEAPONS[t.w], m = muzzle(t), v = speedOf(t.p) * (w.vk || 1);   // vk: a faster round (the sabot), here, in the aim guide and in simShot
    t.threat += 1 + (w.cost || 0) / 1500; if (!vol || vrnd() * vol.grp.length < 2) say(t, pick(SAY_FIRE), '');   // a volley: a couple of them say something, not the whole line at once
    if (t.ammo[t.w] !== Infinity) t.ammo[t.w]--;
    closePicker();
    if (w.gun) { if (t.beacon) t.beacon.spent = true; salvos.push({ t: t, w: w, time: w.gun, acc: 0, n: 0 }); state = 'flight'; ai = null; hudDirty = true; bannerT = 0; el('banner').classList.remove('on'); return; }
    if (w.salvo) {                                                        // a barrage: shell after shell from the barrel
      if (t.beacon) t.beacon.spent = true;
      salvos.push({ t: t, w: w, left: w.salvo, next: 0 }); state = 'flight'; ai = null; hudDirty = true; bannerT = 0; el('banner').classList.remove('on'); return;
    }
    if (w.pellets || w.ray) { if (t.beacon) t.beacon.spent = true; dfFire(t, w, m); state = 'flight'; ai = null; hudDirty = true; bannerT = 0; el('banner').classList.remove('on'); return; }   // shotguns and the mini ion gun (09b-direct-fire)
    if (w.cone) { if (t.beacon) t.beacon.spent = true; plasma(t, w, m); state = 'flight'; ai = null; hudDirty = true; bannerT = 0; el('banner').classList.remove('on'); return; }
    if (w.bore) { if (t.beacon) t.beacon.spent = true; boreStart(t, w, m); state = 'flight'; ai = null; hudDirty = true; bannerT = 0; el('banner').classList.remove('on'); return; }   // the tunneler drills from the muzzle (11b-diggers.js)
    if (w.elec === 'prod') { prodFire(t, w, m); state = 'flight'; ai = null; hudDirty = true; bannerT = 0; el('banner').classList.remove('on'); return; }   // the cattle prod's short bolt (11d-electric.js)
    if (w.beam) { lance(t, w, m); state = 'flight'; ai = null; hudDirty = true; bannerT = 0; el('banner').classList.remove('on'); return; }
    if (w.toma || w.lgb) { airFire(t, w, m, v); state = 'flight'; ai = null; hudDirty = true; bannerT = 0; el('banner').classList.remove('on'); return; }   // the Tomahawk, and the laser guided bomb's marker (10c-air.js)
    if (w.tracer) t.trace = []; else if (t.beacon) t.beacon.spent = true;
    shots.push({ x: m.x, y: m.y, vx: m.c * v, vy: -m.s * v, w: w, own: t, t: 0, wet: false });
    for (let i = 0; i < 12; i++) ember(m.x, m.y, m.c * (30 + vrnd() * 70) + (vrnd() - 0.5) * 36, -m.s * (30 + vrnd() * 70) + (vrnd() - 0.5) * 36, 0.2 + vrnd() * 0.25, 0.2);
    for (let i = 0; i < 4; i++) smoke(m.x + m.c * i * 2, m.y - m.s * i * 2, 2 + vrnd() * 2, 0.6 + vrnd() * 0.5, m.c * (14 - i * 3), -m.s * (14 - i * 3) - 4, i * 0.03);
    light(m.x, m.y, 26, 0.14); snd(w.tracer ? 'ping' : w.kin ? 'sabotfire' : 'fire', w.r > 18); if (AU) AU.whistle(0);
    state = 'flight'; ai = null; hudDirty = true; bannerT = 0; el('banner').classList.remove('on');
  }
  function hitsTank(x, y, s) {
    for (let i = 0; i < tanks.length; i++) { const t = tanks[i]; if (!t.alive || (s && t === s.own && s.t < 0.3)) continue; if (Math.abs(x - t.x) <= 14 && y >= t.y - KINDS[t.kind || 0].hh * 2 && y <= t.y) return t; }
    return null;
  }
  // moves a shot one step; returns 0 flying, 1 burst at (s.x, s.y), 2 left the field
  const SPRING_TOP = 720;                                                 // spring walls: no faster than this (px a second, either way; full power is 330)
  function stepShot(s, real) {
    s.t += DT;
    const ix0 = s.x | 0, iy0 = s.y | 0, inW = iy0 >= 0 && iy0 < H && ix0 >= 0 && ix0 < W && (G[iy0 * W + ix0] & 7) === WATER;
    if (!s.jet) s.vy += GRAV * DT;
    const hot = s.w && (s.w.pball || s.w.bolt) ? (s.w.pball ? 4 : 1) : 0;   // plasma and blaster bolts boil their way through water and melt through jello (09b-direct-fire.js); the number is how wide
    if (inW && !hot) { s.vx *= 0.9; s.vy *= 0.9; if (real && !s.wet) { s.wet = true; splash(s.x, s.y, 10); snd('splash'); } } else { if (!s.jet && !s.calm) s.vx += wind * WIND_K * DT; if (real) s.wet = false; }
    if (real) shSteer(s);                                                 // a forcefield bends it away (12c-shields.js)
    const n = Math.max(1, Math.ceil(Math.max(Math.abs(s.vx), Math.abs(s.vy)) * DT)), dy = s.vy * DT / n; let dx = s.vx * DT / n;
    if (!(n < 20000)) return 2;                                           // (a speed no shell can have: gone, rather than a step that never ends)
    for (let k = 0; k < n; k++) {
      let nx = s.x + dx; const ny = s.y + dy;
      if (WALL !== 'out' && (nx < 0 || nx >= W)) {                        // side walls: wrap round, or bounce (a spring wall adds speed)
        if (WALL === 'solid') { s.x = nx < 0 ? 0 : W - 1; s.y = ny; return 1; }   // a solid wall: whatever hits it goes off there
        if (WALL === 'wrap') nx += nx < 0 ? W : -W;
        else { const e = WALL === 'spring' ? 1.25 : 0.92; s.vx = -s.vx * e; dx = -dx * e; nx = nx < 0 ? 0.5 : W - 0.5; if (s.ac) s.jet = false;   // a gunship round knocked off its line has no motor: from here gravity has it
          if (WALL === 'spring') { s.vy *= 1.08; const sp = Math.max(Math.abs(s.vx), Math.abs(s.vy)); if (sp > SPRING_TOP) { const q = SPRING_TOP / sp; s.vx *= q; s.vy *= q; dx *= q; } }
          if (real) { snd(WALL === 'spring' ? 'spring' : 'bounce'); for (let q = 0; q < 6; q++) sparks.push({ x: nx, y: ny, vx: (nx < 5 ? 1 : -1) * vrnd() * 50, vy: (vrnd() - 0.5) * 60, life: 0.3, col: WALL === 'spring' ? '#7dff5a' : '#ff9a3c', g: 0.4 }); } }   // spring: faster each time, up to a top speed (uncapped, a shell in low gravity gained without end, and so did the work of one step)
      }
      if (real) for (let q = 0; q < tanks.length; q++) {                  // shields that meet a shell before the tank does
        const o = tanks[q]; if (!o.alive || !o.sh || (o === s.own && s.t < 0.5)) continue;
        if (o.sh.kind === 'spring') { const ex = nx - o.x, ey = ny - (o.y - 8), d2 = ex * ex + ey * ey; if (d2 < 676 && ex * s.vx + ey * s.vy < 0) { const d = Math.sqrt(d2) || 1, ux = ex / d, uy = ey / d, dot = s.vx * ux + s.vy * uy; s.vx = (s.vx - 2 * dot * ux) * 0.9; s.vy = (s.vy - 2 * dot * uy) * 0.9; if (s.ac) s.jet = false; o.sh.hp -= 12; o.sh.flash = 0.3; snd('spring'); for (let z = 0; z < 6; z++) sparks.push({ x: nx, y: ny, vx: ux * 60 + (vrnd() - 0.5) * 50, vy: uy * 60 + (vrnd() - 0.5) * 50, life: 0.3, col: '#7dff5a', g: 0.4 }); if (o.sh.hp <= 0) { o.sh = null; hudDirty = true; snd('steam'); } return 0; } }
        else if (o.sh.kind === 'canopy' && s.vy > 0 && Math.abs(nx - o.x) <= 21 && ny >= o.y - 36 && ny <= o.y - 30) return 1;   // bursts on the roof
        else if (o.sh.kind === 'energy' && shStop(o, s, nx, ny)) return 1;   // an energy weapon stops at an energy dome (12c-shields.js)
      }
      const ix = Math.floor(nx), iy = Math.floor(ny);
      if (ix < -80 || ix >= W + 80 || iy >= H) return 2;
      if (hot && ix >= 0 && ix < W && iy >= 0 && iy < H) { const hm = G[iy * W + ix] & 7; if (hm === WATER) { if (real) dfBoil(ix, iy, hot); } else if (JELLO && (hm === DIRT || hm === LOOSE) && (s.melt = (s.melt || 0) + 1) <= (s.w.pball ? 130 : 26)) { if (real) dfMelt(ix, iy, hot); s.x = nx; s.y = ny; if (hitsTank(nx, ny, s)) return 1; continue; } }   // jello: straight through for a way, a tunnel of melt behind it
      if (ix >= 0 && ix < W && iy >= 0 && solid(G[iy * W + ix])) {
        if (JELLO && !s.jet && (G[iy * W + ix] & 7) !== ROCK) { const j = jelly(s, ix, iy, real); if (j === 1) return 0; if (j === 2) { s.x = nx; s.y = ny; if (hitsTank(nx, ny, s)) return 1; continue; } }
        return 1;
      }
      s.x = nx; s.y = ny;
      if (hitsTank(nx, ny, s)) return 1;
    }
    return s.t > 70 ? 2 : 0;
  }
  // Jello: a glancing shell skips off once; one that comes in square-on sinks in a little way before it goes off.
  // Returns 1 bounced, 2 still sinking, 0 time to burst.
  function jelly(s, ix, iy, real) {
    if (s.pen > 0) { s.pen--; if (real) { G[iy * W + ix] = 0; if (vrnd() < 0.3) sparks.push({ x: ix, y: iy, vx: -s.vx * 0.2 + (vrnd() - 0.5) * 30, vy: -s.vy * 0.2 - 20, life: 0.4, col: ENV.b.top, g: 1 }); } return s.pen > 0 ? 2 : 0; }
    if (s.jel) return 0;
    s.jel = 1;
    let sx = 0, sy = 0;
    for (let dy = -3; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++) if (solid(cell(ix + dx, iy + dy))) { sx += dx; sy += dy; }
    const l = Math.sqrt(sx * sx + sy * sy), v = Math.sqrt(s.vx * s.vx + s.vy * s.vy);
    if (l < 0.5 || v < 1) return 0;
    const nx = -sx / l, ny = -sy / l, dot = s.vx * nx + s.vy * ny, into = -dot / v;
    if (into <= 0.05) return 0;
    const w = s.w || {};
    if (into > 0.8) {                                                     // within about 35 degrees of square-on
      if (w.roll || w.dig || w.mine || w.tracer || w.call) return 0;
      s.pen = Math.round(clamp(7 + v / 30, 8, 16)); s.vx *= 0.5; s.vy *= 0.5; if (real) snd('mud');
      return 2;
    }
    if (v < 45) return 0;
    s.vx = (s.vx - 2 * dot * nx) * 0.55; s.vy = (s.vy - 2 * dot * ny) * 0.55;
    if (real) { snd('bounce'); for (let q = 0; q < 7; q++) sparks.push({ x: ix, y: iy - 1, vx: (vrnd() - 0.5) * 60, vy: -20 - vrnd() * 50, life: 0.35 + vrnd() * 0.3, col: q & 1 ? ENV.b.top : ENV.b.dirt, g: 1 }); }
    return 1;
  }
  // A roller rolls on from where it lands as a ball would (the same rules as the main game's roller.rs): it loses a little
  // speed on the flat and more on every step it climbs, gains it back going down, and turns round at a wall, the edge of the
  // field or a climb it has no speed for. It keeps going until it comes to rest (in a dip, on the flat once it has run out of
  // speed, or against a tank); then it beeps three times over half a second and bursts.
  const ROLL = { speed: 58, top: 110, slow: 10, drag: 0.4, climb: 6, drop: 5, rebound: 0.5, fuse: 30, beep: 10, longest: 12 };   // cells a second; fuse and beep in ticks; longest in seconds
  function rollDrops(s, dir) { const nx = s.x + dir; return nx >= 1 && nx < W - 1 && !solid(cell(nx, s.y)) && !solid(cell(nx, s.y + 1)); }   // the ground falls away on that side
  function stepRoll(s) {
    const R = s.roll; s.t += DT; R.run += DT;
    let fell = 0; while (s.y < H - 1 && !solid(cell(s.x, s.y + 1))) { s.y++; fell++; }       // the ground under it has gone (another blast): it drops
    if (fell && R.rest > 0 && !hitsTank(s.x, s.y, s)) { R.rest = 0; R.speed = ROLL.slow; }   // and rolls on from there
    if (R.rest > 0) { R.rest++; if (R.rest > ROLL.fuse) return 1; if ((R.rest - 1) % ROLL.beep === 0) snd('ping'); return 0; }
    let stop = R.run > ROLL.longest; R.acc += R.speed * DT;
    while (!stop && R.acc >= 1) {
      R.acc--; const nx = s.x + R.dir, edge = nx < 1 || nx >= W - 1;
      const step = !edge && solid(cell(nx, s.y)) && !solid(cell(nx, s.y - 1)) && !solid(cell(s.x, s.y - 1));
      if (edge || (solid(cell(nx, s.y)) && !(step && R.speed - ROLL.climb >= ROLL.slow))) { R.dir = -R.dir; R.speed *= ROLL.rebound; }   // it turns round
      else {
        if (step) { s.y--; R.speed -= ROLL.climb; }
        s.x = nx; R.dist += R.dir; let d = 0;
        while (s.y < H - 1 && !solid(cell(s.x, s.y + 1))) { s.y++; d++; }
        R.speed = d ? Math.min(ROLL.top, R.speed + ROLL.drop * d) : R.speed - ROLL.drag;
        if (hitsTank(s.x, s.y, s)) stop = true;
        else if (R.dist % 7 === 0) { snd('roll'); if (vrnd() < 0.5) sparks.push({ x: s.x, y: s.y, vx: -R.dir * 10, vy: -12, life: 0.3, col: '#c9a070', g: 1 }); }
      }
      if (!stop && R.speed < ROLL.slow) {                              // out of speed: it goes on only where the ground falls away, ahead first
        if (rollDrops(s, R.dir)) R.speed = ROLL.slow; else if (rollDrops(s, -R.dir)) { R.dir = -R.dir; R.speed = ROLL.slow; } else stop = true;
      }
    }
    if (!stop) return 0;
    R.speed = 0; R.acc = 0; R.rest = 1; snd('ping'); return 0;        // at rest: the fuse starts with the first beep
  }
  // a digger bores on in the direction it struck, then bursts underground
  function stepDig(s) {
    const D = s.dig; s.t += DT; D.acc += 62 * DT;
    while (D.acc >= 1) {
      D.acc--; s.x += D.ux; s.y += D.uy; D.left--; D.n++;
      const ix = Math.round(s.x), iy = Math.round(s.y);
      if (ix < 2 || ix >= W - 2 || iy >= H - FLOOR - 2 || iy < 2) return 1;
      const here = G[iy * W + ix] & 7;
      if (here === ROCK || D.left <= 0 || hitsTank(s.x, s.y, s)) return 1;
      if (here === AIR) { if (++D.air > 5 && D.n > 8) return 1; } else D.air = 0;
      for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
        if (dx * dx + dy * dy > 5) continue; const i = (iy + dy) * W + ix + dx, m = G[i] & 7;
        if (m === DIRT || m === LOOSE || m === MUD) { if (rnd() < 0.3 && grains.length < 700) grains.push({ x: ix + dx, y: iy + dy, vx: -D.ux * (30 + rnd() * 50) + (rnd() - 0.5) * 30, vy: -D.uy * (30 + rnd() * 50) - 30 - rnd() * 30, c: LOOSE | (G[i] & 0x38) }); G[i] = 0; }
      }
      if (D.n % 4 === 0) snd('drill');
    }
    return 0;
  }
  function updateShots() {
    pdStep();                                                             // point defence shoots at what is coming in (12c-shields.js)
    if (AU) AU.whistle(shots.length && !shots[0].roll && !shots[0].dig ? shots[0].vy : null);
    for (let i = shots.length - 1; i >= 0; i--) {
      const s = shots[i];
      if (s.w.guided && s.own && s.own.beacon) {                          // once it is coming down it lights a jet and drives at the beacon
        const B = s.own.beacon, dx = B.x - s.x, dy = B.y - s.y, d = Math.sqrt(dx * dx + dy * dy) || 1;
        if (!s.jet && s.vy > 0 && s.t > 0.35) { s.jet = true; snd('jet'); light(s.x, s.y, 40, 0.3); }
        if (s.jet) {
          if (d < 5) { shots.splice(i, 1); s.dir = dx < 0 ? -1 : 1; burst(s.x, s.y, s.w, s); continue; }
          s.vx = dx / d * 400; s.vy = dy / d * 400;
          for (let k = 0; k < 3; k++) ember(s.x, s.y, -s.vx * 0.15 + (vrnd() - 0.5) * 40, -s.vy * 0.15 + (vrnd() - 0.5) * 40, 0.2 + vrnd() * 0.3, 0.2);
          if (tickN % 3 === 0) smoke(s.x, s.y, 2, 0.7, 0, -4);
        }
      }
      if (s.w.nuke && s.vy > 0) {                                         // airburst: one tank length above whatever is below
        const ix = Math.round(s.x), iy = Math.round(s.y); let near = false;
        for (let d = 1; d <= 15 && !near; d++) if (solid(cell(ix, iy + d)) || hitsTank(ix, iy + d, s)) near = true;
        if (near) { shots.splice(i, 1); s.dir = s.vx < 0 ? -1 : 1; burst(s.x, s.y, s.w, s); continue; }
      }
      if (s.w.drone && !s.wet && s.t > 0.3) {                             // a drone guns whatever is ahead of its nose
        if (tickN % 5 === 0) {
          const a = DM.atan2(s.vy, s.vx) + (rnd() - 0.5) * 0.07;
          bullets.push({ x: s.x, y: s.y, vx: DM.cos(a) * 430, vy: DM.sin(a) * 430, own: s.own, life: 1.1 }); snd('gun');
        }
        if (tickN % 7 === 0) snd('dronebuzz');                                 // SOUND: small drone motor buzz (shares the helicopter's rotor loop for now)
      }
      const vy0 = s.vy, vx0 = s.vx, r = s.roll ? stepRoll(s) : s.dig ? stepDig(s) : stepShot(s, true);
      if (r === 0 && s.w.mirv && !s.kid && vy0 <= 0 && s.vy > 0 && s.t > 0.25) { shots.splice(i, 1); mirvSplit(s); continue; }   // MIRV: the warheads go at the top of the arc, not straight out of a flat barrel (09c-mirv-cluster)
      if (r === 0 && s.w.fwb && vy0 <= 0 && s.vy > 0 && s.t > 0.25) { shots.splice(i, 1); fwBreak(s.x, s.y, s.w, s, 1); continue; }   // a firework shower breaks at the top of its arc (09d-fireworks.js)
      if (r === 0 && s.w.elec === 'net' && vy0 <= 0 && s.vy > 0 && s.t > 0.25) { shots.splice(i, 1); snetOpen(s.x, s.y, s, 1); continue; }   // the shock net opens at the top of its arc (11d-electric.js)
      if (r === 0 && s.w.split && !s.kid && vy0 <= 0 && s.vy > 0) {   // a cluster breaks up at the top of its arc
        shots.splice(i, 1); const n = s.w.split + (s.w.mines || 0);
        for (let k = 0; k < n; k++) shots.push({ x: s.x, y: s.y, vx: s.vx * (0.62 + k * 0.76 / (n - 1)), vy: -14 + k * 28 / (n - 1), w: s.w.kidMine || (s.w.mines && k % 3 === 1) ? MINE : s.w, own: s.own, t: 1, kid: true, wet: false });
        for (let k = 0; k < 14; k++) ember(s.x, s.y, (vrnd() - 0.5) * 90, (vrnd() - 0.5) * 90, 0.3 + vrnd() * 0.2, 0.3);
        smoke(s.x, s.y, 3, 0.6, 0, -4); light(s.x, s.y, 22, 0.15); snd('split');
        continue;
      }
      if (r === 0) {
        if (s.roll || s.dig) continue;
        if (s.w.tracer) { if (tickN & 1) s.own.trace.push(Math.round(s.x), Math.round(s.y)); }
        else if ((tickN & 1) === 0 && !s.w.fwk) sparks.push({ x: s.x, y: s.y, vx: 0, vy: -4, life: 0.35, col: s.wet ? '#bfe6ff' : '#d8d2e8', g: 0 });
        continue;
      }
      if (r === 1 && !s.roll && !s.dig && !hitsTank(s.x, s.y, s)) {          // struck the ground: some shells are only getting started
        if (s.w.mine) { mines.push({ x: Math.round(s.x), y: Math.round(s.y), own: s.own, t: 0, fuse: -1 }); shots.splice(i, 1); snd('arm'); continue; }
        if (s.w.roll) { s.x = Math.round(s.x); s.y = Math.round(s.y); s.roll = { dir: vx0 < 0 ? -1 : 1, speed: ROLL.speed, dist: 0, acc: 0, run: 0, rest: 0 }; snd('thud'); continue; }
        if (s.w.dig) { const v = Math.sqrt(vx0 * vx0 + vy0 * vy0) || 1; s.dig = { ux: vx0 / v, uy: vy0 / v, left: s.w.dig, n: 0, air: 0, acc: 0 }; continue; }
      }
      shots.splice(i, 1); s.dir = vx0 < 0 ? -1 : 1;
      if (r === 1) { if (s.w.direct || s.w.pball) dfHit(s); else burst(s.x, s.y, s.w, s); }   // pellets, bolts and plasma balls strike in their own way
    }
  }
  function updateSalvo() {                                                // barrages, rocket salvos, the minigun: as many at once as were fired (a volley)
    for (let i = salvos.length - 1; i >= 0; i--) if (salvoStep(salvos[i])) salvos.splice(i, 1);
  }
  function salvoStep(salvo) {                                             // one tick of one; true when it is done
    const t = salvo.t; salvo.next -= DT;
    if (!t.alive) return true;
    if (salvo.w.gun) {                                                    // minigun: 48 rounds a second at full power, whatever the power dial says
      salvo.time -= DT; salvo.acc += 48 * DT;
      while (salvo.acc >= 1) {
        salvo.acc--; salvo.n++;
        const m = muzzle(t), a = DM.atan2(-m.s, m.c) + (rnd() - 0.5) * 0.105, v = speedOf(100) * (0.985 + rnd() * 0.03);
        bullets.push({ x: m.x, y: m.y, vx: DM.cos(a) * v, vy: DM.sin(a) * v, own: t, life: 7, age: 0, g: 1 });
        if (salvo.n % 3 === 0) { snd('gun'); ember(m.x, m.y, m.c * 60 + (vrnd() - 0.5) * 50, -m.s * 60 + (vrnd() - 0.5) * 50, 0.15 + vrnd() * 0.15, 0.2); }
        if (salvo.n % 8 === 0) { light(m.x, m.y, 20, 0.08, 0.7); sparks.push({ x: t.x - m.c * 6, y: t.y - 14, vx: -m.c * 30 + (vrnd() - 0.5) * 20, vy: -40 - vrnd() * 30, life: 0.5, col: '#ffe27a', g: 1 }); }
      }
      shake = Math.max(shake, 0.8);
      return salvo.time <= 0;
    }
    if (salvo.next > 0) return false;
    if (dfVolley(t, salvo)) return salvo.left <= 0;                                      // rockets, plasma balls and blaster bolts (09b-direct-fire)
    if (fwVolley(t, salvo)) return salvo.left <= 0;                       // roman candle balls (09d-fireworks.js)
    const m = muzzle(t), v = speedOf(t.p) * (1 + (rnd() * 2 - 1) * 0.02);   // each shell within 2% of the set power
    shots.push({ x: m.x, y: m.y, vx: m.c * v, vy: -m.s * v, w: salvo.w, own: t, t: 0, wet: false, kid: true });
    for (let i = 0; i < 7; i++) ember(m.x, m.y, m.c * (30 + vrnd() * 70) + (vrnd() - 0.5) * 36, -m.s * (30 + vrnd() * 70) + (vrnd() - 0.5) * 36, 0.2 + vrnd() * 0.25, 0.2);
    smoke(m.x, m.y, 2 + vrnd() * 2, 0.6 + vrnd() * 0.5, m.c * 12, -m.s * 12 - 4);
    light(m.x, m.y, 26, 0.12); snd('fire'); t.flash = 0; shake = Math.max(shake, 1.5);
    salvo.next = 0.13; return --salvo.left <= 0;
  }
  function updateBullets() {
    for (let i = bullets.length - 1; i >= 0; i--) {
      const b = bullets[i]; b.life -= DT; b.age = (b.age || 0) + DT; let dead = b.life <= 0;
      if (b.g) { b.vy += GRAV * DT; b.vx += wind * WIND_K * DT; }
      const n = Math.max(1, Math.ceil(Math.max(Math.abs(b.vx), Math.abs(b.vy)) * DT)), dx = b.vx * DT / n, dy = b.vy * DT / n;
      for (let k = 0; k < n && !dead; k++) {
        b.x += dx; b.y += dy; const ix = Math.floor(b.x), iy = Math.floor(b.y);
        if (WALL !== 'out' && (ix < 0 || ix >= W)) { if (WALL === 'solid') { dead = true; break; } if (WALL === 'wrap') b.x += ix < 0 ? W : -W; else { b.vx = -b.vx; b.x = ix < 0 ? 0.5 : W - 0.5; } continue; }
        if (ix < -60 || ix >= W + 60 || iy >= H) { dead = true; break; }
        if (iy < 0 || ix < 0 || ix >= W) continue;
        const tt = hitsTank(b.x, b.y, { own: b.own, t: b.age });
        if (tt) { if (vol) blame = cred(b); damage(tt, 2, b.vy > 150 ? tt.y - 40 : tt.y, false, 1); ember(b.x, b.y, -b.vx * 0.1, -30, 0.25); dead = true; break; }
        const c = G[iy * W + ix], m = c & 7;
        if (solid(c)) { if (m === ROCK && ENV.b.station) snd('clink'); if (m !== ROCK && iy < H - FLOOR && rnd() < 0.6) G[iy * W + ix] = 0; sparks.push({ x: b.x, y: b.y, vx: -b.vx * 0.08 + (vrnd() - 0.5) * 30, vy: -25 - vrnd() * 25, life: 0.25, col: m === ROCK ? '#fff3c4' : '#c9a070', g: 1 }); dead = true; }
        else if (m === WATER) { b.life -= 0.05; if (vrnd() < 0.1) sparks.push({ x: b.x, y: b.y, vx: 0, vy: -20, life: 0.2, col: '#bfe6ff', g: 1 }); }
      }
      if (dead) bullets.splice(i, 1);
    }
  }
  // ---------- water weapons, and ground that melts ----------
  // GEYSER: where it lands a jet of water spouts for two seconds and falls back as real water: in all, exactly what the old
  // RAIN MAKER put down at once (every open cell in its blast circle there).
  // THUNDER CLOUD: a canister that opens at the top of its arc into a storm over half the field, centred on it and wrapping
  // round at the side walls: a cloud bank, a dozen lightning strikes (the weather's own, so they hurt and sound the same) and a
  // downpour of real water, five geysers' worth. The turn waits for all of it.
  // GOO (02-biomes.js), the ground melted: jello runs where it is blasted loose or burnt; napalm melts cheese into molten cheese,
  // hot for the rest of the round, that burns any tank sitting in it at the end of each turn. It lives in G, so it syncs online.
  const GEY_T = 2, STORM_T = 5, STORM_B = 1.4, STORM_BOLTS = 12, DROP_MAX = 1400;   // STORM_B: seconds the cloud takes to build before it breaks (a storm's t runs from -STORM_B)
  const stormArt = { t: [0, 1, 2], b: [0, 1], w: [0, 1, 2] }; ['t', 'b', 'w'].forEach(function (k) { stormArt[k] = stormArt[k].map(function (n) { const im = artImg('art/fx/parts/cb-' + { t: 'tower', b: 'base', w: 'wisp' }[k] + '-' + n + '.png'); return im; }); });
  let geysers = [], storms = [], drops = [], meltDone = false, gooPh = 0;   // drops: water in the air that becomes a cell where it lands
  const GOO_GLOW = new Uint32Array(8);
  function waterBusy() { if (geysers.length || drops.length) return true; for (let i = 0; i < storms.length; i++) if (storms[i].t < STORM_T) return true; return false; }
  function wrapX(x) { x = Math.round(x) % W; return x < 0 ? x + W : x; }
  // burst() hands these over in place of a blast
  function waterBurst(x, y, w, s) {
    if (w.storm) { seedStorm(x, y, cred(s)); return; }
    const r = w.r; let n = 0;                                             // the old fill's measure: the open cells of its circle here
    for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) { const px = x + dx, py = y + dy; if (dx * dx + dy * dy > r * r || px < 0 || px >= W || py < 0 || py >= H - FLOOR) continue; if (G[py * W + px] === 0) n++; }
    geysers.push({ x: clamp(x, 1, W - 2), y: Math.min(y, H - FLOOR - 1), t: 0, n: n, left: n, acc: 0 });
    booms.push({ x: x, y: y, r: Math.max(6, r * 0.6), t: 0, kind: 'water' }); splash(x, y, 30); snd('geyser');   // SOUND: a geyser bursting out of the ground with a roar
    shake = Math.max(shake, 3);
  }
  function seedStorm(x, y, own) {                                         // own: whose storm it is, for a volley's credit
    const k = +opts.scale || 1, r = Math.max(2, Math.round(14 * k)), n = Math.round(5 * Math.PI * r * r * 0.5);   // five geysers, each the open half of the circle a GEYSER fills at this weapon scale
    const half = Math.round(W / 4), R = Math.random, pc = []; let top = H; for (let q = -half; q <= half; q += 12) top = Math.min(top, groundAt(wrapX(x + q) | 0));
    for (let dx = -half + 30; dx <= half - 30; dx += 62 + R() * 30) pc.push({ k: 't', v: (R() * 3) | 0, dx: dx, flip: R() < 0.5, sc: 0.8 + R() * 0.35, up: R() * 8 });   // the towers, along the span
    pc.sort(function (a, b) { return a.sc - b.sc; });                                                                    // little ones behind
    for (let dx = -half + 60; dx <= half - 40; dx += 110 + R() * 30) pc.push({ k: 'b', v: (R() * 2) | 0, dx: dx, flip: R() < 0.5, sc: 1, up: 0 });   // the dark shelf across their feet
    for (let q = 0; q < 7; q++) pc.push({ k: 'w', v: (R() * 3) | 0, dx: (R() * 2 - 1) * half, flip: R() < 0.5, sc: 1, up: -14 - R() * 16, dr: 6 + R() * 10 });   // scud underneath, drifting
    storms.push({ x: wrapX(x), half: half, t: -STORM_B, n: n, left: n, acc: 0, bolts: STORM_BOLTS, nextB: 0.3, cv: null, pc: pc, own: own || null, wy: Math.max(-240, Math.min(y - 24, top - 120)) });   // wy: where its flat base hangs, above the burst and well clear of the ground
    for (let i = 0; i < 18; i++) puff(x + (vrnd() - 0.5) * 10, y + (vrnd() - 0.5) * 6, 3 + vrnd() * 4, 1 + vrnd() * 1.2, (vrnd() - 0.5) * 40, -4 - vrnd() * 8, vrnd() * 0.1, vrnd() < 0.5 ? '#3a3f4c' : '#565c6a');
    light(x, y, 40, 0.3); skyFlash = Math.max(skyFlash, 0.4); snd('canister'); snd('thunder', 1);   // SOUND: the canister cracking open into a rolling rumble
    if (state === 'flight' && hits.length < 78) hits.push(wrapX(x), groundAt(wrapX(x)));
  }
  function stepGeysers() {
    const vk = Math.sqrt(GRAV / 120);                                     // the jet stands as high whatever the gravity
    for (let i = geysers.length - 1; i >= 0; i--) {
      const g = geysers[i]; g.t += DT; const k = g.t / GEY_T;
      let vy0 = g.y; while (vy0 > 1 && G[vy0 * W + g.x] !== 0 && g.y - vy0 < 60) vy0--;   // the vent: the first open cell above the burst, so the jet clears the pool it makes
      const amp = clamp(Math.min(1, k * 5) * (k > 0.8 ? Math.max(0.35, (1 - k) / 0.2) : 1), 0.25, 1);   // surges up, holds, sags at the end
      g.acc += g.n / GEY_T * DT;
      while (g.acc >= 1 && g.left > 0) {
        g.acc--; g.left--; if (drops.length >= DROP_MAX) continue;
        drops.push({ x: g.x + 0.5 + (rnd() - 0.5) * 3, y: vy0 - 0.5, vx: (rnd() - 0.5) * 36 + wind * 0.8, vy: -(95 + rnd() * 85) * amp * vk, rain: false });
      }
      if (k < 1) {
        const top = vy0 - 60 * amp;                                       // spray and mist about the column
        for (let q = 0; q < 3 && sparks.length < 900; q++) sparks.push({ x: g.x + (vrnd() - 0.5) * 5, y: vy0 - vrnd() * (vy0 - top), vx: (vrnd() - 0.5) * 40, vy: -20 - vrnd() * 60 * amp, life: 0.3 + vrnd() * 0.5, col: q ? '#ffffff' : '#bfe6ff', g: 0.5 });
        if (tickN % 3 === 0) puff(g.x + (vrnd() - 0.5) * 8, top + vrnd() * 20, 2 + vrnd() * 3, 0.8 + vrnd() * 0.8, wind * 2 + (vrnd() - 0.5) * 10, -4 - vrnd() * 6, 0, vrnd() < 0.5 ? '#e8f4ff' : '#cfe6f6');
        if (tickN % 6 === 0) { const sm = smokes[smokes.length - 1]; if (sm) sm.hang = true; }
        if (tickN % 24 === 0) snd('splash');                              // SOUND: a steady rushing hiss under the jet
      }
      if (g.left <= 0 && k >= 1) geysers.splice(i, 1);
    }
  }
  function stepStorms() {
    for (let i = storms.length - 1; i >= 0; i--) {
      const s = storms[i]; s.t += DT;
      if (s.t < 0) {                                                      // building: dark vapour boiling up and out from where the canister opened
        const g = 1 + s.t / STORM_B; if ((tickN & 1) === 0) { const q = (Math.random() * 2 - 1) * s.half * g; puff(wrapX(s.x + q), stormBase(s) - 6 - Math.random() * 30 * g, 3 + Math.random() * 5, 0.6 + Math.random() * 0.6, q * 0.3, -6 - Math.random() * 10, 0, Math.random() < 0.5 ? '#323745' : '#454b5a'); }
        if (s.t > -0.25 && !s.rumbled) { s.rumbled = 1; snd('thunder', 1); skyFlash = Math.max(skyFlash, 0.5); }   // and a first flicker inside it as it breaks
        continue;
      }
      if (s.t < STORM_T) {
        const top = s.wy - 4;                                             // the underside of the cloud where it formed (not where the camera shows it: that is this device's own)
        s.acc += s.n / STORM_T * DT;
        while (s.acc >= 1 && s.left > 0) {
          s.acc--; s.left--; if (drops.length >= DROP_MAX) continue;
          drops.push({ x: wrapX(s.x + (rnd() * 2 - 1) * s.half) + rnd(), y: top + rnd() * 6, vx: wind * 3 + (rnd() - 0.5) * 6, vy: 230 + rnd() * 70, rain: true });
        }
        if (s.bolts > 0 && s.t >= s.nextB) {                              // a dozen strikes, one in each twelfth of the storm
          s.bolts--; const lx = clamp(wrapX(s.x + (rnd() * 2 - 1) * s.half), 2, W - 3);
          if (vol) blame = s.own; lightning(lx, Math.round(stormBase(s)) + 6); if (state === 'flight' && hits.length < 78) hits.push(lx, groundAt(lx));
          s.nextB = (STORM_BOLTS - s.bolts + 0.15 + rnd() * 0.7) * STORM_T / STORM_BOLTS;
        }
        if (tickN % 30 === 0) snd('splash');                              // SOUND: a downpour drumming on the ground, five seconds long
      } else if (s.t > STORM_T + 0.8) storms.splice(i, 1);               // the cloud has thinned away
    }
  }
  function stepDrops() {
    for (let i = drops.length - 1; i >= 0; i--) {
      const d = drops[i]; d.vy += GRAV * DT;
      const n = Math.max(1, Math.ceil(Math.max(Math.abs(d.vx), Math.abs(d.vy)) * DT)); let done = false;
      for (let k = 0; k < n && !done; k++) {
        let nx = d.x + d.vx * DT / n; const ny = d.y + d.vy * DT / n;
        if (nx < 0 || nx >= W) { if (WALL === 'wrap') nx += nx < 0 ? W : -W; else if (WALL === 'out') { done = true; break; } else { d.vx = -d.vx * 0.5; nx = nx < 0 ? 0.5 : W - 0.5; } }
        const ix = Math.floor(nx), iy = Math.floor(ny);
        if (iy >= H) { done = true; break; }
        if (iy >= 0 && G[iy * W + ix] !== 0) {
          const hit = iy * W + ix;
          if ((G[hit] & 7) === FIRE) { G[hit] = 0; if (vrnd() < 0.3) steam(ix, iy); done = true; break; }   // puts out what it falls on
          let px = Math.floor(d.x), py = Math.floor(d.y);                 // lands in the last open cell (on top of standing water)
          for (let u = 0; u < 8 && py >= 0 && G[py * W + px] !== 0; u++) py--;
          if (py >= 0 && G[py * W + px] === 0) G[py * W + px] = WATER | ((px + py) & 1) << 3;
          if (d.rain && vrnd() < 0.04 && sparks.length < 900) sparks.push({ x: px, y: py, vx: (vrnd() - 0.5) * 30, vy: -15 - vrnd() * 25, life: 0.2, col: '#d8ecff', g: 1 });
          done = true; break;
        }
        d.x = nx; d.y = ny;
      }
      if (done) drops.splice(i, 1);
    }
  }
  // every tick, from step()
  function waterStep() {
    if (state === 'aim') meltDone = false;
    if (state === 'flight') for (let i = shots.length - 1; i >= 0; i--) { const s = shots[i]; if (s.w.storm && s.vy > 0) { shots.splice(i, 1); seedStorm(s.x, s.y, cred(s)); } }   // the thunder cloud opens at the top of its arc
    if (geysers.length) stepGeysers();
    if (storms.length) stepStorms();
    if (drops.length) stepDrops();
    if (FIRM && !JELLO && (tickN & 3) === 0) {                            // molten cheese shimmers: each shade walks up and down the glow
      if (!GOO_GLOW[0]) for (let s = 0; s < 8; s++) GOO_GLOW[s] = abgr(MOLTEN[s]);
      gooPh++; for (let s = 0; s < 8; s++) { const p = (s * 3 + gooPh) % 14; PAL[GOO | s << 3] = GOO_GLOW[p < 8 ? p : 14 - p]; }
    }
  }
  // a burning cell melts the cheese or jello it lies on or against, and works down through the shallow pool it has already made
  function melt(i, x) {
    const q = rnd(), d = q < 0.6 ? W : q < 0.8 ? -1 : 1;
    if ((d === -1 && x === 0) || (d === 1 && x === W - 1)) return;
    for (let j = i + d, n = 0; n < 6 && j < W * (H - FLOOR); n++, j += W) {
      const m = G[j] & 7;
      if (m === GOO) continue;
      if (m === DIRT || m === LOOSE) { G[j] = GOO | (rnd() * 8 | 0) << 3; if (!JELLO && vrnd() < 0.05) gooWisp(j % W, (j / W) | 0); }
      return;
    }
  }
  function gooWisp(x, y) { if (vrnd() < 0.6) ember(x + 0.5, y - 1, (vrnd() - 0.5) * 8, -10 - vrnd() * 16, 0.3 + vrnd() * 0.4, -0.1); else puff(x, y - 2, 1.5 + vrnd(), 0.9 + vrnd() * 0.6, 0, -6, 0, '#e8d8a0'); }
  // once a turn, as it ends (the settle in 14-update.js): every tank in molten cheese is burnt for it. Nobody's shot gets the credit.
  function meltTurn() {
    if (meltDone) return false; meltDone = true;
    if (!FIRM || JELLO) return false;
    let any = false; const by = blame; blame = null;
    for (let i = 0; i < tanks.length; i++) {
      const t = tanks[i]; if (!t.alive) continue; let n = 0;
      for (let yy = t.y - 16; yy <= t.y + 2 && n < 3; yy++) for (let xx = t.x - 14; xx <= t.x + 14; xx++) if ((cell(xx, yy) & 7) === GOO) n++;
      if (n < 3) continue;
      t.burn += 4; damage(t, t.burn | 0, undefined, true); t.burn -= t.burn | 0; any = true;
      for (let k = 0; k < 10; k++) ember(t.x + (vrnd() - 0.5) * 26, t.y - 2, (vrnd() - 0.5) * 30, -20 - vrnd() * 40, 0.3 + vrnd() * 0.4);
      for (let k = 0; k < 4; k++) puff(t.x + (vrnd() - 0.5) * 20, t.y - 4, 2 + vrnd() * 2, 0.8 + vrnd() * 0.6, (vrnd() - 0.5) * 8, -10 - vrnd() * 8, k * 0.08, '#d8c89a');
    }
    blame = by; if (any) snd('sizzle');                                    // SOUND: a sizzle, metal in hot cheese
    return any;
  }
  // the world height of a storm's flat base as drawn: where it formed, but never out of sight above the view. Looks only: its rain
  // falls from where it formed (s.wy) on every device, and is not drawn above the cloud as this device shows it.
  function stormBase(s) { return Math.max(s.wy, camY + camOY + 50); }
  // drawn after the sparks: the cloud bank and its rain, and every drop in the air
  function drawWater() {
    for (let i = 0; i < storms.length; i++) {
      const s = storms[i], tb = s.t + STORM_B, out = s.t > STORM_T ? Math.max(0, 1 - (s.t - STORM_T) / 0.8) : 1, a = Math.min(1, tb / 0.5) * out; if (a <= 0) continue;
      const art = stormArt.t[0].naturalWidth && stormArt.b[0].naturalWidth; if (!art && !s.cv) s.cv = cloudBank(s.half * 2 + 40);
      const yb = Math.round(stormBase(s)) - camYi, y = yb - 30, flash = skyFlash > 0.45, sw = s.half * 2 + 40;
      for (let c = -1; c <= 1; c++) {                                     // the span, and its copies at the far side where it wraps
        const x = s.x - s.half - 20 + c * W - camXi; if (x > VW || x + sw < 0) continue;
        cx.globalAlpha = a * Math.min(1, Math.max(0, tb / STORM_B));
        cx.fillStyle = 'rgba(16,20,32,.16)'; cx.fillRect(x + 12, y + 30, sw - 24, VH - y - 30);   // the storm's shadow on everything under it
        if (!art) { cx.globalAlpha = a; cx.drawImage(s.cv, x, y); }
        else for (let q = 0; q < s.pc.length; q++) {                      // towers boil up from the middle outward, the shelf closes in under them, scud drifts below
          const P = s.pc[q], im = stormArt[P.k][P.v]; if (!im.naturalWidth) continue;
          const g0 = Math.min(1, Math.max(0, (tb - Math.abs(P.dx) / s.half * 0.75 - (P.k === 'b' ? 0.25 : P.k === 'w' ? 0.6 : 0)) / 0.7)), g = g0 * g0 * (3 - 2 * g0); if (g <= 0) continue;
          const w2 = Math.round(im.width * P.sc * (0.7 + 0.3 * g)), h2 = Math.max(2, Math.round(im.height * P.sc * (P.k === 't' ? 0.25 + 0.75 * g : 1)));
          let px = x + 20 + s.half + P.dx + (P.k === 'w' ? ((time * P.dr * (wind < 0 ? -1 : 1)) % 40) : 0), py = yb + (P.k === 't' ? 6 - h2 - P.up : P.k === 'b' ? 14 - h2 : -P.up);
          cx.globalAlpha = a * g * (P.k === 'w' ? 0.85 : 1);
          if (P.flip) { cx.save(); cx.translate(Math.round(px), 0); cx.scale(-1, 1); cx.drawImage(im, -Math.round(w2 / 2), Math.round(py), w2, h2); cx.restore(); } else cx.drawImage(im, Math.round(px - w2 / 2), Math.round(py), w2, h2);
        }
        cx.globalAlpha = a;
        if (flash) { cx.fillStyle = 'rgba(220,230,255,.22)'; cx.fillRect(x + 20, yb - 70, sw - 40, 82); }   // lightning lights it from inside
        if (s.t < STORM_T) {                                              // a sheet of rain under it, besides the real drops
          cx.fillStyle = 'rgba(170,200,235,.5)';
          for (let k = 0, n = s.t < 0 ? 0 : (s.half / 3) | 0; k < n; k++) { const rx = x + 20 + ((k * 53.7 + time * wind * 9) % (s.half * 2) + s.half * 2) % (s.half * 2), ry = y + 30 + ((k * 91.3 + time * (420 + (k % 7) * 34)) % (VH - y)); cx.fillRect(rx | 0, ry | 0, 1, 3 + (k % 3)); }
        }
      }
      cx.globalAlpha = 1;
    }
    if (!drops.length) return;
    cx.fillStyle = '#9fd0f4';
    const cb = storms.length ? camY + camOY + 46 : -1e9;                  // rain still above the cloud as drawn here is not shown
    for (let i = 0; i < drops.length; i++) { const d = drops[i]; if (d.rain && d.y >= cb) cx.fillRect((d.x | 0) - camXi, (d.y | 0) - camYi - 2, 1, 3); }
    cx.fillStyle = '#e8f6ff';
    for (let i = 0; i < drops.length; i++) { const d = drops[i]; if (!d.rain) cx.fillRect((d.x | 0) - camXi, (d.y | 0) - camYi, (i & 3) ? 1 : 2, (i & 3) ? 1 : 2); }
  }
  function cloudBank(w) {                                                 // drawn once per storm: a long bank of dark billows, lit along the top, heavy and rounded underneath
    const c = document.createElement('canvas'), h = 46; c.width = w; c.height = h; const g = c.getContext('2d'), p1 = vrnd() * 6, p2 = vrnd() * 6, p3 = vrnd() * 6;
    const lump = function (x, a, b, p) { return Math.abs(Math.sin(x * a + p)) * b; };
    for (let x = 0; x < w; x++) {
      const edge = Math.min(1, x / 24, (w - 1 - x) / 24), e = Math.sqrt(edge);
      const top = Math.round(24 - e * (9 + lump(x, 0.045, 9, p1) + lump(x, 0.12, 4, p2))), bot = Math.round(22 + e * (8 + lump(x, 0.07, 6, p2) + lump(x, 0.16, 3, p3)));
      if (bot <= top) continue;
      g.fillStyle = '#323745'; g.fillRect(x, top, 1, bot - top);
      g.fillStyle = '#5a6172'; g.fillRect(x, top, 1, Math.min(2, bot - top));
      g.fillStyle = '#454b5a'; g.fillRect(x, top + 2, 1, Math.min(3, Math.max(0, bot - top - 2)));
      g.fillStyle = '#22262f'; g.fillRect(x, Math.max(top, bot - 4), 1, Math.min(4, bot - top));
    }
    return c;
  }

  // the EVAPORATOR: every cell of water within its circle flashes to steam. No blast: earth, tanks and shields are left alone.
  function evaporate(x, y, w) {
    const r = w.r, X = Math.round(x), Y = Math.round(y); let n = 0, top = Y;
    for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
      if (dx * dx + dy * dy > r * r) continue; const px = X + dx, py = Y + dy; if (px < 0 || px >= W || py < 0 || py >= H) continue;
      const i = py * W + px; if ((G[i] & 7) !== WATER) continue;
      G[i] = 0; n++; if (py < top) top = py;
      if (n % 5 === 0 && sparks.length < 900) sparks.push({ x: px, y: py, vx: (vrnd() - 0.5) * 26, vy: -30 - vrnd() * 70, life: 0.5 + vrnd() * 0.8, col: n % 10 ? '#e8f4ff' : '#ffffff', g: -0.08 });   // steam streaming up out of the hole
    }
    if (state === 'flight' && hits.length < 80) hits.push(X, Y);
    light(X, Y, r * 2.4, 0.35, 1); snd(n ? 'boil' : 'thud');
    if (!n) { for (let k = 0; k < 6; k++) puff(X + (vrnd() - 0.5) * 8, Y - 2, 2 + vrnd() * 2, 0.5 + vrnd() * 0.4, (vrnd() - 0.5) * 10, -10, 0, '#c8ccd8'); return; }   // nothing to boil: a dry pop
    for (let k = 0; k < 16; k++) { const a = vrnd() * 6.283, d = vrnd() * r * 0.8; puff(X + DM.cos(a) * d, Math.min(Y, top + 6) + DM.sin(a) * d * 0.4, 4 + vrnd() * 5, 1.2 + vrnd() * 1.4, (vrnd() - 0.5) * 14, -16 - vrnd() * 26, k * 0.04, k & 1 ? '#f4f8ff' : '#cfe0f0'); }   // and a great white cloud of it rising
    shake = Math.max(shake, 2);
  }

  // ---------- aircraft and air weapons: the strike sprites, swooping runs, the AC-130, the Tomahawk and the laser guided bomb ----------
  // Every aircraft lives in planes[] (cleared with it at a round's start and on a net snapshot) and every round or bomb in shots[],
  // so the turn waits for them, the camera follows them, and burst()/damage() credit the firing tank (blame) as for any shell.
  // Sprites (art/air/parts) all face right; leftward flight draws them mirrored. Until an image has loaded the old drawn ones stand in.
  const AIR_ART = {}, AIR_NAMES = ['jet-0', 'jet-1', 'jet-2', 'jet-3', 'jet-4', 'bomber-0', 'bomber-1', 'gunship-0', 'gunship-1', 'gunship-2', 'heli-0', 'heli-1', 'heli-2', 'heli-3', 'drone-0', 'drone-1', 'drone-2', 'tomahawk-0', 'tomahawk-1', 'tomahawk-2', 'lgb-0'];
  function airImg(n) {                                                    // fetched once, the first time anything asks
    if (!AIR_ART.ok) { AIR_ART.ok = true; AIR_NAMES.forEach(function (k) { const im = artImg('art/air/parts/' + k + '.png'); AIR_ART[k] = im; }); }
    const im = AIR_ART[n]; if (!im) return null; if (im.complete && im.naturalWidth) return im;
    if (im.complete && (im.tries || 0) < 6 && !(time - (im.at || -9) < 2.5)) { im.tries = (im.tries || 0) + 1; im.at = time; im.src = 'art/air/parts/' + n + '.png?r=' + im.tries; }   // it failed to load (a dropped connection, say): ask again every few seconds, or the old drawn fighter stands in for everything all session
    return null;
  }
  airImg('jet-0');                                                        // fetch them now, while the menu is up, not on the first strike
  // the gunship's three guns: tiny 25 mm pocks, 40 mm blasts, 105 mm shells as big as a heavy shell's
  const AC25 = { id: 'ac25', r: 2, dmg: 4 }, AC40 = { id: 'ac40', r: 7, dmg: 14 }, AC105 = { id: 'ac105', r: 21, dmg: 62, rock: true };
  const AC_PLAN = (function () {                                          // [seconds into the orbit, gun]: 25 mm in five bursts of six, 40 mm a steady eight, three 105s
    const p = []; for (let b = 0; b < 5; b++) for (let n = 0; n < 6; n++) p.push([0.4 + b * 1.1 + n * 0.07, 0]);
    for (let n = 0; n < 8; n++) p.push([0.9 + n * 0.62, 1]); [1.6, 3.3, 5.0].forEach(function (t) { p.push([t, 2]); });
    return p.sort(function (a, b) { return a[0] - b[0]; });
  })();
  const LGB_MARK = { id: 'lgbmark', tracer: true, air2: 'mark' };        // the laser marker flies (and leaves a trace) like a tracer, but lands in airBurst, not as a beacon
  function airAlt() { let top = H; for (let x = 0; x < W; x += 4) top = Math.min(top, groundAt(x)); return Math.max(12, top - 55); }   // the run height: clear of the highest ground
  // a strike jet: dives in from high at the edge, levels off for the bomb run, pulls up and banks away climbing.
  // tx: where each bomb is to land. Each is let go early by how far it carries in its fall from the height it is let go at.
  function jetRun(own, dir, w, tx, alt) {
    const drops = [];
    for (let i = 0; i < tx.length; i++) { const h = Math.max(10, groundAt(tx[i]) - (alt + 4)), tf = (Math.sqrt(144 + 2 * GRAV * h) - 12) / GRAV; drops.push(tx[i] - dir * 60 * tf); }   // a bomb leaves at vy 12, vx 60, no wind
    drops.sort(function (a, b) { return (a - b) * dir; });
    const x0 = dir > 0 ? -50 : W + 50, P = { kind: 'jet', x: x0, y: 0, py: 0, dir: dir, face: dir, drops: drops, own: own, w: w, spd: 190, alt: alt, a0: drops[0] * dir - 40, a1: drops[drops.length - 1] * dir + 24, fr: 2 };   // a0..a1: the level stretch, along the run
    P.y = P.py = jetY(P, x0); planes.push(P);
  }
  function swoop(u, tn, u0, M) { if (u <= 0) return 0; const D = u < u0 ? tn * u * u / (2 * u0) : tn * (u - u0 / 2); return M * (1 - DM.exp(-D / M)); }   // height gained u px from the level stretch: eases in, slope tn, levels out near M
  function jetY(P, x) { const a = x * P.dir; return P.alt - swoop(P.a0 - a, 0.47, 70, 130) - swoop(a - P.a1, 0.36, 50, 150); }   // a 25 degree dive in, a 20 degree climb out
  function jetStep(P) {
    P.x += P.dir * P.spd * DT; P.py = P.y; P.y = jetY(P, P.x);
    while (P.drops.length && (P.x - P.drops[0]) * P.dir >= 0) { const dx = P.drops.shift(); shots.push({ x: dx, y: jetY(P, dx) + 4, vx: P.dir * 60, vy: 12, w: P.w, own: P.own, t: 1, kid: true, wet: false, calm: true }); snd('whistle'); }   // SOUND: falling bomb whistle
    const climb = (P.py - P.y) / (P.spd * DT), out = P.x * P.dir - P.a1;
    P.fr = out > 130 ? 4 : climb < -0.3 ? 0 : climb < -0.08 ? 1 : climb < 0.12 ? 2 : 3;
    if (tickN % 3 === 0) sparks.push({ x: P.x - P.dir * 24, y: P.y + (P.fr === 0 ? -6 : P.fr === 3 ? 5 : 0), vx: -P.dir * 20, vy: 0, life: 0.5, col: '#d8d2e8', g: 0 });
    if (!P.drops.length && out > 10 && (P.fn || 0) < 7 && tickN % 7 === 0) {   // bombs gone: flares popped off either side as it pulls away, for show
      P.fn = (P.fn || 0) + 1; const R = Math.random;
      for (let q = -1; q <= 1; q += 2) { for (let k = 0; k < 3; k++) ember(P.x - P.dir * 10 + k, P.y + 4 + (k & 1), -P.dir * (30 + R() * 30) + q * 8, 26 + q * 22 + R() * 14, 2.2 + R() * 0.8, 0.2); puff(P.x - P.dir * 10, P.y + 6, 1.5 + R(), 0.7 + R() * 0.5, -P.dir * 20, 10 + q * 8, 0, '#f4f0e4'); }   // three sparks close together read as one bright flare, with a wisp of white smoke
      light(P.x - P.dir * 10, P.y + 6, 26, 0.12); if (P.fn % 2) snd('pop');
    }
    return P.x < -70 || P.x > W + 70;
  }
  // the helicopter: noses down on the way in, slows to a crawl over the gun run, and banks away climbing
  function heliRun(own, dir, cx0, alt) { planes.push({ kind: 'heli', x: dir > 0 ? -50 : W + 50, y: alt - 36, dir: dir, face: dir, drops: [], own: own, cx: cx0, hy: alt + 24, spd: 150, acc: 0, fl: 0, fr: 0 }); snd('buzz'); }
  function heliStep(P) {
    const s = (P.x + P.dir * 34 - P.cx) * P.dir;                         // where its gun looks, along the run, from the smoke
    P.spd += ((s < -200 ? 150 : s < 140 ? 75 : 170) - P.spd) * Math.min(1, DT * 2.5);
    const d = P.spd * DT; P.x += P.dir * d; P.fl -= DT;
    P.y = P.hy - clamp((-160 - s) * 0.3, 0, 60) - clamp((s - 150) * 0.3, 0, 80);
    const ax = P.x + P.dir * 34, off = Math.abs(ax - P.cx);
    if (off > 40 && off < 140 && ax > 1 && ax < W - 1) {                 // rakes the ground ahead, and holds fire over the smoke: a round every 7.5 px it moves, as many as it always fired
      P.acc += d;
      while (P.acc >= 7.5) {
        P.acc -= 7.5; const mx = P.x + P.dir * 25, my = P.y + 4, a = DM.atan2(groundAt(ax) - my, ax - mx) + (rnd() - 0.5) * 0.09;
        bullets.push({ x: mx, y: my, vx: DM.cos(a) * 430, vy: DM.sin(a) * 430, own: null, by: P.own, life: 1.2 }); snd('gun'); P.fl = 0.07;
      }
    }
    P.fr = s < -160 ? 0 : s > 150 ? 3 : P.fl > 0 ? 2 : 1;
    if (tickN % 8 === 0) snd('buzz');
    return P.x < -70 || P.x > W + 70;
  }
  // the AC-130: arrives high, flies a pylon turn over the smoke (in side view an oval, back and forth) with its guns on the zone, then leaves
  function gunRun(k) { const gy = Math.max(-150, airAlt() - 45); planes.push({ kind: 'gun', x: k.dir > 0 ? -60 : W + 60, y: gy, gy: gy, dir: k.dir, face: k.dir, drops: [], own: k.own, cx: k.x, ph: 0, spd: 250, phi: 0, ot: 0, si: 0, fl: 0, fr: 0 }); snd('acin'); }   // four turboprops coming in loud, no jet
  const AC_RX = 80, AC_RY = 14, AC_W = 1.5;                               // the orbit: half its width, its depth (the far side is higher), and how fast it goes round
  function gunStep(P) {
    if (tickN % 10 === 0) snd('acdrone');                                    // SOUND: gunship turboprop drone loop
    if (P.ph === 0) {
      const left = (P.cx - P.x) * P.dir; P.spd += ((left < 240 ? AC_RX * AC_W : 250) - P.spd) * Math.min(1, DT * 2); P.x += P.dir * P.spd * DT; P.fr = 0;
      if (left <= 0) { P.ph = 1; P.phi = 0; P.ot = 0; }
      return false;
    }
    if (P.ph === 1) {
      const s0 = DM.sin(P.phi); P.phi += AC_W * DT; P.ot += DT; P.fl -= DT;
      P.x = P.cx + P.dir * AC_RX * DM.sin(P.phi); P.y = P.gy - AC_RY * (1 - DM.cos(P.phi)); P.face = DM.cos(P.phi) >= 0 ? P.dir : -P.dir;
      while (P.si < AC_PLAN.length && AC_PLAN[P.si][0] <= P.ot) acFire(P, AC_PLAN[P.si++][1]);
      P.fr = P.fl > 0 ? 2 : 1;
      if (P.si >= AC_PLAN.length && P.ot > AC_PLAN[AC_PLAN.length - 1][0] + 0.4 && (s0 > 0) !== (DM.sin(P.phi) > 0)) { P.ph = 2; P.dir = P.face; P.spd = AC_RX * AC_W; }   // levels out the next time it is over the smoke, and goes on the way it faces
      return false;
    }
    P.spd = Math.min(270, P.spd + 110 * DT); P.x += P.dir * P.spd * DT; P.y -= 14 * DT; P.fr = 0; P.face = P.dir;
    return P.x < -80 || P.x > W + 80;
  }
  function acFire(P, g) {                                                 // one round from the guns under the wing, at a random spot in the 150 px zone
    const w = g === 0 ? AC25 : g === 1 ? AC40 : AC105, v = g === 0 ? 560 : g === 1 ? 330 : 230;
    const mx = P.x + P.face * 9, my = P.y + 13, tx = clamp(P.cx + (rnd() - 0.5) * 150, 1, W - 2), ty = groundAt(tx) - 1, dx = tx - mx, dy = ty - my, d = Math.sqrt(dx * dx + dy * dy) || 1;
    shots.push({ x: mx, y: my, vx: dx / d * v, vy: dy / d * v, w: w, own: P.own, t: 1, kid: true, wet: false, jet: true, calm: true, ac: g + 1 });
    P.fl = g === 0 ? 0.05 : 0.12; light(mx, my + 2, g === 2 ? 40 : g ? 24 : 14, 0.08);
    if (g === 0) snd('ac25');                                              // SOUND: 25 mm rotary cannon burst ("brrrt")
    else if (g === 1) snd('ac40');                                        // SOUND: 40 mm Bofors thump
    else { snd('ac105'); shake = Math.max(shake, 1.5); }             // SOUND: 105 mm howitzer shot from the air
  }
  // the bomber that answers a laser marker: high and level; bay open on the run in, one bomb that steers itself onto the spot
  let LGB_W = null;
  function lgbStep(k) {
    if (!k.go) {
      if (k.t < 0.6) return false;
      k.go = true; const by = Math.max(-170, airAlt() - 85), h = Math.max(20, k.y - by), tf = Math.sqrt(2 * h / GRAV);
      planes.push({ kind: 'bomb', x: k.dir > 0 ? -60 : W + 60, y: by, dir: k.dir, face: k.dir, drops: [], own: k.own, spd: 220, rx: k.x - k.dir * 20 * tf, k: k, fr: 0, cl: 0 }); snd('flyby');
    }
    return k.done && shots.indexOf(k.bomb) < 0;                           // the spot stays lit until the bomb has gone off
  }
  function bomberStep(P) {
    P.x += P.dir * P.spd * DT; const k = P.k;
    if (!k.done && (P.x - P.rx) * P.dir >= -110) P.fr = 1;
    if (!k.done && (P.x - P.rx) * P.dir >= 0) {
      if (!LGB_W) LGB_W = WEAPONS.filter(function (w) { return w.id === 'lgb'; })[0];
      k.bomb = { x: P.x, y: P.y + 6, vx: P.dir * 40, vy: 0, w: LGB_W, own: P.own, t: 1, kid: true, wet: false, calm: true, lgb: k };
      shots.push(k.bomb); k.done = true; P.cl = 0.6; snd('whistle');         // SOUND: falling bomb whistle
    }
    if (k.done) { P.cl -= DT; if (P.cl <= 0) P.fr = 0; }
    if (tickN % 3 === 0) sparks.push({ x: P.x - P.dir * 30, y: P.y - 2, vx: -P.dir * 15, vy: 0, life: 0.7, col: '#d8d2e8', g: 0 });
    return (P.x < -80 || P.x > W + 80);
  }
  function airStep(P) { return P.kind === 'gun' ? gunStep(P) : P.kind === 'bomb' ? bomberStep(P) : P.kind === 'heli' ? heliStep(P) : jetStep(P); }   // true when it has gone
  // fire(): the Tomahawk leaves the barrel; the laser guided bomb's marker goes up like a tracer
  function airFire(t, w, m, v) {
    if (w.lgb) {
      if (t.beacon) t.beacon.spent = true; t.trace = [];                  // a shot like any other spends the beacon; it does not set one
      shots.push({ x: m.x, y: m.y, vx: m.c * v, vy: -m.s * v, w: LGB_MARK, own: t, t: 0, wet: false });
      light(m.x, m.y, 20, 0.12); snd('ping'); return;
    }
    let g;                                                                // the target: the tracer's beacon, or where a plain shell would have come down
    if (t.beacon) { g = { x: t.beacon.x, y: t.beacon.y }; t.beacon.spent = true; }
    else { const s = simShot(t, t.a, t.p); g = s ? { x: s.x, y: s.y } : { x: m.c < 0 ? -500 : W + 500, y: m.y, off: true }; }
    shots.push({ x: m.x, y: m.y, vx: m.c * 110, vy: -m.s * 110, w: w, own: t, t: 0, wet: false, jet: true, toma: tomaPlan(m, g) });
    for (let i = 0; i < 10; i++) smoke(m.x - m.c * i * 2, m.y + m.s * i * 2, 2 + vrnd() * 3, 0.8 + vrnd() * 0.8, -m.c * 20 + (vrnd() - 0.5) * 16, m.s * 20 - 6, i * 0.02);
    light(m.x, m.y, 30, 0.2); snd('fire'); snd('cruise');                    // SOUND: cruise missile boost, then a jet whine while it flies
  }
  // the flight plan: cruise height clear of the ground between, and the dive angle (30 degrees, steeper if a ridge by the target needs it)
  function tomaPlan(m, g) {
    const x0 = clamp(Math.round(Math.min(m.x, g.x)), 0, W - 1), x1 = clamp(Math.round(Math.max(m.x, g.x)), 0, W - 1); let top = H, tn = 0.577;
    for (let x = x0; x <= x1; x += 3) { const gy = groundAt(x); top = Math.min(top, gy); if (!g.off && Math.abs(x - g.x) > 6) tn = Math.max(tn, (g.y - gy + 8) / Math.abs(x - g.x)); }
    return { gx: g.x, gy: g.y, cy: Math.max(-170, Math.min(top - 45, m.y - 35, g.y - 60)), ph: 0, h0: DM.atan2(-m.s, m.c), tn: g.off ? 1e9 : Math.min(tn, 2.7), fuse: g.off ? 12 : 25 };
  }
  // steers a Tomahawk one tick (after it has moved): boost along the barrel, level cruise, then the dive. Touches nothing but s.
  // Returns true when it should burst where it is (at the target, or out of time).
  function tomaSteer(s) {
    const T = s.toma; if (!s.jet) return false;                           // (a jet runs on through water, slowed by it)
    const dx = T.gx - s.x, dy = T.gy - s.y, d = Math.sqrt(dx * dx + dy * dy);
    if (d < 4 || s.t > T.fuse) return true;
    if (T.ph < 2 && s.t > 0.45 && dy > 0 && dy >= T.tn * Math.abs(dx)) T.ph = 2;
    if (T.ph === 0 && s.y <= T.cy) T.ph = 1;
    let want = T.h0, rate = 2.6;
    if (T.ph === 1) want = DM.atan2(clamp((T.cy - s.y) * 0.04, -0.6, 0.6), dx < 0 ? -1 : 1);   // level, holding the cruise height
    else if (T.ph === 2) { want = DM.atan2(dy, dx); rate = Math.max(2.6, 260 / (d + 1)); }   // straight at it, turning harder the closer it gets
    let h = DM.atan2(s.vy, s.vx), df = want - h; df -= Math.round(df / 6.283185) * 6.283185;
    h += clamp(df, -rate * DT, rate * DT); const sp = Math.min(240, 110 + s.t * 220);
    s.vx = DM.cos(h) * sp; s.vy = DM.sin(h) * sp;
    return false;
  }
  // per tick in flight, after the shots have moved: the Tomahawk and the bomb steer, the gunship's rounds give up their motor in water
  function airGuide() {
    for (let i = shots.length - 1; i >= 0; i--) {
      const s = shots[i];
      if (s.toma) {
        if (tomaSteer(s)) { shots.splice(i, 1); s.dir = s.vx < 0 ? -1 : 1; burst(s.x, s.y, s.w, s); continue; }
        if (s.jet && tickN % 2 === 0) { const sp = Math.sqrt(s.vx * s.vx + s.vy * s.vy) || 1; ember(s.x - s.vx / sp * 12, s.y - s.vy / sp * 12, -s.vx * 0.2 + (vrnd() - 0.5) * 20, -s.vy * 0.2 + (vrnd() - 0.5) * 20, 0.15 + vrnd() * 0.2, 0.1); if (s.t < 0.8 || tickN % 6 === 0) smoke(s.x - s.vx / sp * 14, s.y - s.vy / sp * 14, 1.5 + vrnd(), 0.6 + vrnd() * 0.5, 0, -4); }
      } else if (s.lgb) {
        if (s.wet) continue;                                              // steers on the fins: straight down onto the spot, whatever the wind
        const k = s.lgb, h = Math.max(1, k.y - s.y), tl = (Math.sqrt(s.vy * s.vy + 2 * GRAV * h) - s.vy) / GRAV, want = (k.x - s.x) / Math.max(0.12, tl);
        s.vx += clamp(want - s.vx, -300 * DT, 300 * DT);
      } else if (s.ac && s.wet) s.jet = false;
    }
  }
  // the AI's check that a dumb Tomahawk at angle a, power p reaches the shell's impact point (no ridge or wall in the way). Side-effect free.
  function tomaReach(t, a, p) {
    const s0 = simShot(t, a, p); if (!s0) return false;
    const sa = t.a; t.a = a; const m = muzzle(t); t.a = sa;
    const s = { x: m.x, y: m.y, vx: m.c * 110, vy: -m.s * 110, own: t, t: 0, jet: true, toma: tomaPlan(m, { x: s0.x, y: s0.y }) };
    for (let k = 0; k < 2400; k++) { const r = stepShot(s, false); if (r === 2) return false; if (r === 1 || tomaSteer(s)) return Math.abs(s.x - s0.x) + Math.abs(s.y - s0.y) < 12; }
    return false;
  }
  function airPlan(t, pl) { if (pl && WEAPONS[pl.w] && WEAPONS[pl.w].toma && !tomaReach(t, pl.a, pl.p)) pl.w = 0; return pl; }   // otherwise a plain shell on the same aim
  // burst(): what the air weapons' own rounds do where they land
  function airBurst(x, y, w, s) {
    if (w.air2 === 'mark') {                                              // the laser spot: a bomber is on its way
      strikes.push({ kind: 'lgb', x: x, y: y, dir: s && s.dir ? s.dir : 1, t: 0, own: s ? s.own : null });
      for (let k = 0; k < 8; k++) sparks.push({ x: x, y: y, vx: (vrnd() - 0.5) * 40, vy: -10 - vrnd() * 30, life: 0.4, col: k & 1 ? '#ff3a3a' : '#ffd6d6', g: 0.6 });
      light(x, y, 24, 0.4); snd('lock');
    }
  }
  // ---------- drawing (called where the planes are drawn, after the shots) ----------
  function airBlit(im, x, y, ax, ay, face, ang) {                         // pixel (ax, ay) of the sprite at world x, y; mirrored about it for face < 0; turned so its nose points along ang
    const px = Math.round(x) - camXi, py = Math.round(y) - camYi;
    if (!ang && face > 0) { cx.drawImage(im, px - ax, py - ay); return; }
    cx.save(); cx.translate(px, py); if (face < 0) cx.scale(-1, 1); if (ang) cx.rotate(face < 0 ? Math.PI - ang : ang); cx.drawImage(im, -ax, -ay); cx.restore();
  }
  function airOwns(s) { return s.ac ? s.ac < 3 : !!airImg(s.toma ? 'tomahawk-1' : s.lgb ? 'lgb-0' : s.w.drone ? 'drone-0' : ''); }   // shots drawn here and not in the shots loop
  const AIR_SPR = { jet: ['jet-', 32, 18], heli: ['heli-', 32, 18], gun: ['gunship-', 48, 20], bomb: ['bomber-', 36, 13] };   // frame name, and the pixel that sits on the aircraft's position
  function drawAir() {
    for (let i = 0; i < strikes.length; i++) {                            // the laser spot, blinking, with a glint
      const k = strikes[i]; if (k.kind !== 'lgb') continue;
      const x = Math.round(k.x) - camXi, y = Math.round(k.y) - camYi, on = ((time * 6) | 0) & 1;
      cx.fillStyle = '#ff3a3a'; cx.fillRect(x - 1, y - 1, 3, 3); cx.fillStyle = on ? '#ffffff' : '#ffd6d6'; cx.fillRect(x, y, 1, 1);
      if (on) { cx.fillStyle = '#ff7a6a'; cx.fillRect(x - 4, y, 2, 1); cx.fillRect(x + 3, y, 2, 1); cx.fillRect(x, y - 4, 1, 2); }
    }
    for (let i = 0; i < planes.length; i++) {
      const P = planes[i], S = AIR_SPR[P.kind] || AIR_SPR.jet, im = airImg(S[0] + P.fr) || airImg(S[0] + '0') || airImg(S[0] + '1');   // a frame that is missing borrows another of the same aircraft before falling back
      if (!im) {                                                          // not loaded yet: the old drawn aircraft
        const px = Math.round(P.x) - 12 - camXi, py = Math.round(P.y) - 4 - camYi; cx.drawImage(P.kind === 'heli' ? heliSprite(P.face) : planeSprite(P.face), px, py);
        if (P.kind === 'heli') { const rw = (tickN >> 1) & 1 ? 22 : 8; cx.fillStyle = '#141226'; cx.fillRect(px + (P.face > 0 ? 13 : 11) - (rw >> 1), py, rw, 1); cx.fillRect(px + (P.face > 0 ? 0 : 23), py + 1 + ((tickN >> 1) & 1), 1, 2); }
        continue;
      }
      airBlit(im, P.x, P.y, S[1], S[2], P.face, 0);
      if (P.kind === 'heli') {                                            // the main rotor on the hub (sprite pixel 37, 7), a long blade and a short one by turns; the tail rotor
        const hx = Math.round(P.x + P.face * 5) - camXi, hy = Math.round(P.y) - 11 - camYi, rw = (tickN >> 1) & 1 ? 44 : 14, tx = Math.round(P.x - P.face * 27) - camXi;
        cx.fillStyle = 'rgba(216,210,232,.5)'; cx.fillRect(hx - 22, hy, 45, 1); cx.fillStyle = '#141226'; cx.fillRect(hx - (rw >> 1), hy, rw, 1); cx.fillRect(tx, hy + 4 + ((tickN >> 1) & 1) * 2, 1, 4);
      }
    }
    for (let i = 0; i < shots.length; i++) {                              // the air weapons over their small in-flight shapes
      const s = shots[i], sp = s.vx * s.vx + s.vy * s.vy; let im = null, ax = 0, ay = 0, ang = Math.atan2(s.vy, s.vx), face = s.vx < 0 ? -1 : 1;
      if (s.ac) { const k = s.ac === 1 ? 0.022 : 0.014, x = Math.round(s.x) - camXi, y = Math.round(s.y) - camYi; line(x - Math.round(s.vx * k), y - Math.round(s.vy * k), x, y, s.ac === 1 ? '#ffe27a' : '#ff9a3c', s.ac > 1); continue; }   // tracer streaks
      if (s.toma) { im = airImg(s.t < 0.7 ? 'tomahawk-0' : 'tomahawk-' + (1 + ((tickN >> 2) & 1))); ax = 26; ay = 7; face = Math.cos(ang) < 0 ? -1 : 1; }
      else if (s.lgb) { im = airImg('lgb-0'); ax = 12; ay = 5; face = Math.cos(ang) < 0 ? -1 : 1; }
      else if (s.w.drone && sp > 1) {                                     // climbing out it banks round; coming down it guns, nose to the path
        const f = s.vy < 0 ? 2 : !s.wet && s.t > 0.3 && tickN % 5 < 2 ? 1 : 0; im = airImg('drone-' + f); ax = 24; ay = 12;
        const e = clamp(Math.atan2(s.vy, Math.abs(s.vx)), -0.6, 0.6) - (f === 0 ? 0.17 : 0); ang = face > 0 ? e : Math.PI - e;
      }
      if (im && sp > 0) airBlit(im, s.x, s.y, ax, ay, face, ang);
    }
  }
  // ---------- weather ----------
  const BOLT = { id: 'bolt', r: 7, dmg: 18, energy: true }, METEOR = { id: 'meteor', r: 11, dmg: 28 };
  let wxT = 6, farT = 4, bolts = [], meteors = [], skyFlash = 0, ufos = [], ufoT = 5, metT = 10;
  // Who rolls the weather (and sets off mines) on this device just now:
  //   0  offline, or a shot under way: every device plays the same shot, so the shared dice say it, alike everywhere
  //   1  the host between shots: it rolls, and tells the others as it happens (k 'ev', 21-online-play.js)
  //   2  anyone else between shots: nothing of its own, only what the host says (envIn)
  //   3  a shot over here whose ending is not yet heard: nothing new, for whatever comes would be wiped by the sync
  // Looks only (saucers, sheet lightning, a flash in the storm, tumbleweeds): the host's, always, sent as 'evc' (envLook).
  function envRole() { return !NET.on || (NET.inShot && !NET.dp) ? 0 : NET.inShot ? 3 : NET.host && state === 'aim' ? 1 : NET.host ? 3 : 2; }
  function envSend(d) { d.k = 'ev'; d.n = NET.shotN; netSend(d); }
  function spawnMeteor(role) {                                             // starts far above the field and comes down steeply (the same height whatever the camera)
    const tx = 20 + rnd() * (W - 40), vy = 260 + rnd() * 90, y0 = -900, t = (groundAt(tx) - y0) / vy; let vx = (rnd() < 0.5 ? 1 : -1) * (20 + rnd() * 40), x0 = tx - vx * t;
    if (x0 < 5 || x0 > W - 5) { vx = -vx; x0 = tx - vx * t; } if (x0 < 5 || x0 > W - 5) { vx *= 0.2; x0 = tx - vx * t; }
    const id = ++NET.metId; meteorAdd(x0, y0, vx, vy, id);
    if (role === 1) envSend({ e: 'met', m: [x0, y0, vx, vy], id: id, metT: metT, wxT: wxT });
  }
  function meteorAdd(x, y, vx, vy, id) { meteors.push({ x: x, y: y, vx: vx, vy: vy, w: METEOR, own: null, t: 1, kid: true, wet: false, calm: true, jet: true, id: id, hold: 0 }); snd('drop'); }
  function lightning(x, fromY) {                                          // fromY: where it starts (the underside of a thunder cloud); left out, it comes down from above the view
    const gy = groundAt(x), pts = []; let px = x + (vrnd() - 0.5) * (fromY === undefined ? 60 : 36);   // the zigzag is looks only, so the camera may say where it starts
    for (let y = fromY === undefined ? Math.min(-20, camY - 10) : Math.min(fromY, gy - 14); y < gy; y += 7) { px += (x - px) * 0.18 + (vrnd() - 0.5) * 12; pts.push(Math.round(px), y); }
    pts.push(x, gy); bolts.push({ pts: pts, t: 0 });
    blast(x, gy, BOLT); light(x, gy - 24, 230, 0.7, 1.5); lights[lights.length - 1].pen = 22; skyFlash = 1; shake = Math.max(shake, 6); snd('thunder');
  }
  function rainCell(x) {                                                  // a drop of the weather's rain lands at column x
    let y = 0; while (y < H && G[y * W + x] === 0) y++;
    if (y > 2 && y < H) { if ((G[y * W + x] & 7) === FIRE) G[y * W + x] = 0; else G[(y - 1) * W + x] = WATER | (x & 1) << 3; }
  }
  function meteorHit(m) { m.dir = m.vx < 0 ? -1 : 1; burst(m.x, m.y, METEOR, m); }
  function updateWeather() {
    const wx = ENV.weather, role = envRole(), mine = !NET.on || NET.host;
    if (skyFlash > 0) skyFlash = Math.max(0, skyFlash - DT * 3.5);
    for (let i = bolts.length - 1; i >= 0; i--) { bolts[i].t += DT; if (bolts[i].t > 0.28) bolts.splice(i, 1); }
    for (let i = meteors.length - 1; i >= 0; i--) {
      const m = meteors[i];
      if (m.hold) {                                                       // came down here between shots: it waits for the host to say where it struck
        if (role === 0) { meteors.splice(i, 1); meteorHit(m); } else if ((m.hold += DT) > 4) meteors.splice(i, 1);
        continue;
      }
      const r = stepShot(m, true);
      for (let k = 0; k < 2; k++) ember(m.x, m.y, -m.vx * 0.1 + (vrnd() - 0.5) * 20, -m.vy * 0.1 + (vrnd() - 0.5) * 20, 0.3 + vrnd() * 0.5, 0.1);
      if (!r) continue;
      if (r === 1 && role >= 2) { m.hold = DT; continue; }
      meteors.splice(i, 1);
      if (r === 1) { if (role === 1) envSend({ e: 'mhit', id: m.id, x: m.x, y: m.y, r: rngS }); meteorHit(m); }
    }
    for (let i = ufos.length - 1; i >= 0; i--) { const u = ufos[i]; u.t += DT; u.x += u.vx * DT; u.y += u.vy * DT + DM.sin(u.t * 5) * 0.15; if (u.x < -40 || u.x > SW + 40 || u.y < -30 || u.y > SH * 0.75) ufos.splice(i, 1); }
    if (state !== 'aim' && state !== 'flight' && state !== 'settle') return;
    if (role === 2) { wxT = Math.max(0.05, wxT - DT); metT = Math.max(0.05, metT - DT); }   // the clocks run here too, so a shot started here carries them about right; only the host's go off
    if (ENV.b.ufos && mine) {                                             // sightseers: saucers crossing the sky at odd angles (the host's, sent to all)
      ufoT -= DT;
      if (ufoT <= 0) { ufoT = 50 + vrnd() * 110; const d = { e: 'ufo', dir: vrnd() < 0.5 ? 1 : -1, sp: 35 + vrnd() * 90, a: (vrnd() - 0.5) * 0.9, yf: 0.06 + vrnd() * 0.4, big: vrnd() < 0.3 }; envLook(d); if (NET.on) { d.k = 'evc'; netSend(d); } }
    }
    if (ENV.b.meteors && wx !== 'meteor' && role < 2) { metT -= DT; if (metT <= 0) { metT = 12 + rnd() * 20; spawnMeteor(role); } }   // and the odd meteor, whoever's turn it is
    if ((wx === 'rain' || wx === 'storm') && role < 2) {                  // rain really does fill the low ground, slowly
      if (rnd() < (wx === 'storm' ? 0.28 : 0.14)) { const x = (rnd() * W) | 0; rainCell(x); if (role === 1) NET.rain.push(x); }
    }
    if (wx !== 'storm' && wx !== 'meteor') return;
    if (wx === 'storm' && mine) { farT -= DT; if (farT <= 0) { farT = 5 + vrnd() * 7; const d = { e: 'sheet' }; envLook(d); if (NET.on) { d.k = 'evc'; netSend(d); } } }   // sheet lightning far off: looks and sound only, so it stays off the shared dice
    if (role >= 2) return;
    wxT -= DT; if (wxT > 0) return;
    if (wx === 'storm') {
      wxT = 9 + rnd() * 13;
      if (rnd() < 0.35) { const d = { e: 'flash' }; envLook(d); if (role === 1) { d.k = 'evc'; netSend(d); } }
      else { if (vol) blame = null; const x = 20 + ((rnd() * (W - 40)) | 0); if (role === 1) envSend({ e: 'bolt', x: x, r: rngS, wxT: wxT }); lightning(x); }   // nobody's credit
    } else { wxT = 7 + rnd() * 10; spawnMeteor(role); }
  }
  // the host's weather between shots, played here (from the queue, at the top of a step): the same shared dice it used
  function envIn(d) {
    if (d.e === 'bolt') { if (typeof d.wxT === 'number') wxT = d.wxT; rngS = d.r | 0; if (vol) blame = null; lightning(d.x | 0); }
    else if (d.e === 'met' && Array.isArray(d.m)) { NET.metId = Math.max(NET.metId, d.id | 0); if (typeof d.metT === 'number') metT = d.metT; if (typeof d.wxT === 'number') wxT = d.wxT; meteorAdd(+d.m[0], +d.m[1], +d.m[2], +d.m[3], d.id); }
    else if (d.e === 'mhit') {
      let m = null; for (let i = 0; i < meteors.length; i++) if (meteors[i].id === d.id) { m = meteors.splice(i, 1)[0]; break; }
      if (!m) m = { vx: 0, w: METEOR, own: null }; m.x = +d.x; m.y = +d.y; rngS = d.r | 0; meteorHit(m);
    } else if (d.e === 'rain' && Array.isArray(d.xs)) { for (let i = 0; i < d.xs.length; i++) { const x = d.xs[i] | 0; if (x >= 0 && x < W) rainCell(x); } }
    else if (d.e === 'mine') {
      let best = -1, bd = 1e9; for (let i = 0; i < mines.length; i++) { const q = Math.abs(mines[i].x - d.x) + Math.abs(mines[i].y - d.y); if (q < bd) { bd = q; best = i; } }
      const m = best >= 0 && bd < 24 ? mines.splice(best, 1)[0] : { own: null }; rngS = d.r | 0; if (vol) blame = m.own || null; blast(d.x | 0, d.y | 0, MINE);
    }
  }
  // looks only, from the host (or made here offline): saucers, sheet lightning, the storm's harmless flash, where the tumbleweeds are
  function envLook(d) {
    if (d.e === 'ufo') { ufos.push({ x: d.dir > 0 ? -20 : SW + 20, y: SH * d.yf, vx: d.dir * d.sp * DM.cos(d.a), vy: d.sp * DM.sin(d.a) * 0.6, t: 0, big: !!d.big }); snd('saucer'); }
    else if (d.e === 'sheet') { skyFlash = Math.max(skyFlash, 0.35); snd('farthunder'); }
    else if (d.e === 'flash') { skyFlash = 0.7; snd('farthunder'); }
    else if (d.e === 'weeds' && Array.isArray(d.d) && ENV.key === 'desert') { weeds = d.d.map(function (a) { return { x: a[0], y: a[1], vx: a[2], vy: a[3], rot: a[4], wait: a[5], k: a[6] }; }); weedG = G; }
  }
  function drawWeather() {
    const wx = ENV.weather, mod = function (a, n) { return ((a % n) + n) % n; };
    if (wx === 'rain' || wx === 'storm') {
      cx.fillStyle = 'rgba(170,200,235,.55)';
      for (let i = 0, n = wx === 'storm' ? 190 : 120; i < n; i++) { const sp = 420 + (i % 7) * 34, x = mod(i * 53.7 + time * (wind * 9) - camX * 0.5, VW), y = mod(i * 91.3 + time * sp, VH); cx.fillRect(x | 0, y | 0, 1, 3 + (i % 3)); }
    } else if (wx === 'snow') {
      cx.fillStyle = '#ffffff';
      for (let i = 0; i < 110; i++) { const x = mod(i * 37.1 + Math.sin(time * 0.9 + i) * 7 + time * wind * 4 - camX * 0.5, VW), y = mod(i * 71.9 + time * (20 + (i % 5) * 7), VH); cx.fillRect(x | 0, y | 0, i % 4 ? 1 : 2, 1); }
    } else if (wx === 'dust') {
      cx.fillStyle = 'rgba(' + (ENV.key === 'mars' ? '230,150,100' : '236,200,130') + ',.4)';
      for (let i = 0; i < 70; i++) { const x = mod(i * 61.3 + time * ((wind || 2) * 16 + (wind < 0 ? -40 : 40)) * (0.6 + (i % 5) * 0.2), VW), y = mod(i * 43.7 + Math.sin(time * 0.6 + i) * 6, VH); cx.fillRect(x | 0, y | 0, 5 + (i % 4) * 3, 1); }
    } else if (wx === 'meteor') {
      for (let i = 0; i < 2; i++) { const per = 9 + i * 6.7, win = 0.5 / per, ph = mod(time / per + i * 0.37, 1); if (ph > win) continue; const x0 = mod(i * 197 + Math.floor(time / per) * 131, VW), y0 = (i * 23 + Math.floor(time / per) * 37) % 70, d = ph / win * 90; cx.fillStyle = '#fff3c4'; for (let k = 0; k < 14; k++) if (k < 4 || (k & 1)) cx.fillRect((x0 + d - k * 1.6) | 0, (y0 + d * 0.7 - k * 1.1) | 0, 1, 1); }
    }
    if (dfRays.length) drawRays();                                        // mini ion beams (09b-direct-fire), drawn here over the tanks
    for (let i = 0; i < meteors.length; i++) { const m = meteors[i], x = Math.round(m.x) - camXi, y = Math.round(m.y) - camYi; cx.fillStyle = '#ff9a3c'; cx.fillRect(x - 2, y - 2, 5, 5); cx.fillStyle = '#ffffff'; cx.fillRect(x - 1, y - 1, 3, 3); }
    for (let i = 0; i < bolts.length; i++) {
      const b = bolts[i], p = b.pts; if (b.t > 0.12 && ((b.t * 60) | 0) & 1) continue;
      for (let k = 2; k < p.length; k += 2) { line(p[k - 2] - camXi, p[k - 1] - camYi, p[k] - camXi, p[k + 1] - camYi, '#c8d8ff', b.t < 0.08); line(p[k - 2] - camXi, p[k - 1] - camYi, p[k] - camXi, p[k + 1] - camYi, '#ffffff', false); }
    }
    if (WALL !== 'out') {                                                 // the side walls
      const col = WALL === 'wrap' ? '#4ff0ff' : WALL === 'spring' ? '#7dff5a' : WALL === 'solid' ? '#c8ccd8' : '#ff9a3c';
      for (let sd = 0; sd < 2; sd++) { const x = (sd ? W - 1 : 0) - camXi; if (x < -2 || x > VW + 2) continue; cx.fillStyle = col; for (let y = (tickN >> 3) % 8 - 8; y < VH; y += WALL === 'wrap' ? 4 : 8) cx.fillRect(x - (sd ? 1 : 0) + (WALL === 'spring' && (y >> 3) & 1 ? (sd ? -1 : 1) : 0), y, 2, WALL === 'wrap' ? 2 : WALL === 'solid' ? 8 : 5); }
    }
  }

  // mines sit where they land, drop with the ground, and go off under a tank or in another blast
  function updateMines() {
    const role = envRole();
    for (let i = mines.length - 1; i >= 0; i--) {
      const m = mines[i]; m.t += DT;
      if (m.y < H - FLOOR - 1 && !solid(cell(m.x, m.y + 1))) m.y++;
      if (role >= 2) continue;                                            // between shots, only the host sets mines off (and says so: envIn)
      if (m.fuse < 0 && m.t > 1) for (let k = 0; k < tanks.length; k++) { const t = tanks[k]; if (t.alive && Math.abs(t.x - m.x) <= 16 && m.y >= t.y - 18 && m.y <= t.y + 3) { m.fuse = 0.05; snd('arm'); } }
      if (m.fuse >= 0) { m.fuse -= DT; if (m.fuse <= 0) { mines.splice(i, 1); if (role === 1) envSend({ e: 'mine', x: m.x, y: m.y, r: rngS }); if (vol) blame = m.own || null; blast(m.x, m.y, MINE); } }
    }
  }
  function groundAt(x, from) { x = clamp(Math.round(x), 0, W - 1); for (let y = Math.max(0, from || 0); y < H; y++) if (solid(G[y * W + x])) return y; return H - 1; }
  // called-in strikes: an aircraft's bomb run, a rod dropped from orbit, a beam from the sky
  // sends an aircraft across for a Broken Arrow: a bomber with a load for both sides of the smoke, or (no load) a gunship
  function flyIn(k, dir, w, offs) {                                       // the runs themselves: jetRun, heliRun (10c-air.js)
    const alt = airAlt();
    if (!w) { heliRun(k.own, dir, k.x, alt); return; }
    const tx = []; offs.forEach(function (o) { tx.push(k.x - o, k.x + o); });
    jetRun(k.own, dir, w, tx, alt - (w === NAPALM ? 10 : 0)); snd('flyby');
  }
  function updateStrikes() {
    for (let i = strikes.length - 1; i >= 0; i--) {
      const k = strikes[i]; k.t += DT;
      if (k.kind === 'air') {
        if (k.t > 0.7) {
          const tx = []; for (let n = -3; n <= 3; n++) tx.push(k.x + n * 15 * k.dir);
          jetRun(k.own, k.dir, AIRBOMB, tx, airAlt()); snd('flyby');
          strikes.splice(i, 1);
        }
      } else if (k.kind === 'ac130') { if (k.t > 0.7) { gunRun(k); strikes.splice(i, 1); } }   // the gunship (10c-air.js)
      else if (k.kind === 'lgb') { if (lgbStep(k)) strikes.splice(i, 1); }   // the laser spot, and the bomber it calls (10c-air.js)
      else if (k.kind === 'broken') {                                  // everything in the air, all round the purple smoke and never on it
        if (tickN % 5 === 0) puff(k.x + (vrnd() - 0.5) * 4, groundAt(k.x) - 2, 2 + vrnd() * 2.5, 1.4 + vrnd() * 1.2, (vrnd() - 0.5) * 6, -12 - vrnd() * 8, 0, '#b06bff');
        const st = k.st || 0;
        if (st < 5 && k.t > [0.8, 1.5, 2.6, 3.4, 4.1][st]) {
          k.st = st + 1; const d = st & 1 ? -k.dir : k.dir;
          if (st === 0 || st === 3) flyIn(k, d, AIRBOMB, [45, 60, 75, 90, 105, 120, 135]); else if (st === 2) flyIn(k, d, NAPALM, [58, 88, 118]); else flyIn(k, d, null);
        }
        if (k.st >= 5) strikes.splice(i, 1);
      } else if (k.kind === 'rod') {
        if (k.t < 0.9) { if (((k.t * 60) | 0) % 12 === 0) snd('lock'); continue; }
        if (!k.go) { k.go = true; k.gy = groundAt(k.x); k.ry = k.gy - 760; snd('rod'); }
        k.ry += 1250 * DT; k.gy = groundAt(k.x);
        if (k.ry >= k.gy) {                                               // a narrow shaft punched deep, bedrock and all
          const gy = k.gy, x = Math.round(k.x); if (vol) blame = k.own;
          for (let d = -6; d < 84; d++) { const hw = Math.round(7 * (1 - Math.max(0, d) / 84 * 0.65)); for (let dx = -hw; dx <= hw; dx++) { const px = x + dx, py = gy + d; if (px < 0 || px >= W || py < 0 || py >= H - FLOOR) continue; const i2 = py * W + px; if (G[i2] !== 0) { if (rnd() < 0.12) throwGrain(px, py, LOOSE | SCORCH << 3, x, gy + 90, 150); G[i2] = 0; } } }
          blast(x, gy + 6, { id: 'rod1', r: 24, dmg: 95, rock: true }); blast(x, Math.min(H - FLOOR - 4, gy + 54), { id: 'rod2', r: 15, dmg: 50, rock: true });
          light(x, gy - 30, 220, 1.2, 1); shake = 16; snd('rodhit');
          for (let n = 0; n < 60; n++) ember(x + (vrnd() - 0.5) * 8, gy, (vrnd() - 0.5) * 90, -120 - vrnd() * 220, 0.6 + vrnd() * 1.2);
          for (let n = 0; n < 30; n++) smoke(x + (vrnd() - 0.5) * 10, gy - n * 3, 3 + vrnd() * 4, 2 + vrnd() * 1.5, (vrnd() - 0.5) * 8, -26 - vrnd() * 18, n * 0.03, true);
          strikes.splice(i, 1);
        }
      } else if (k.kind === 'ion') {
        if (k.t < 0.9) { if (!k.ch) { k.ch = true; snd('ioncharge'); } continue; }
        if (!k.go) { k.go = true; snd('ion'); }
        if (k.t > 2.5) { strikes.splice(i, 1); continue; }
        const x0 = Math.round(k.x); let gsum = 0, gn = 0;
        for (let dx = -15; dx <= 15; dx++) {                              // boil the ground away from the top, fastest in the middle
          const px = x0 + dx; if (px < 0 || px >= W) continue;
          let y = 0; while (y < H && (G[y * W + px] & 7) === AIR) y++;
          gsum += y; gn++;
          if (y >= H - FLOOR || rnd() > 0.62 * (1 - Math.abs(dx) / 22)) continue;
          const m = G[y * W + px] & 7;
          if (m === ROCK && rnd() > 0.12) { G[y * W + px] = ROCK | SCORCH << 3; continue; }
          G[y * W + px] = 0;
          if (m === WATER) { if (vrnd() < 0.3) steam(px, y); } else if (vrnd() < 0.1) ember(px, y, (vrnd() - 0.5) * 50, -40 - vrnd() * 110, 0.3 + vrnd() * 0.7, 0.6);
          if (y + 1 < H && ((G[(y + 1) * W + px] & 7) === DIRT)) G[(y + 1) * W + px] = DIRT | SCORCH << 3;
        }
        k.gy = gn ? gsum / gn : H / 2;
        if (tickN % 4 === 0) { light(x0, k.gy - 8, 120, 0.14, 1); if (vrnd() < 0.6) smoke(x0 + (vrnd() - 0.5) * 26, k.gy - 2, 2 + vrnd() * 3, 0.8 + vrnd(), (vrnd() - 0.5) * 14, -20); }
        shake = Math.max(shake, 2.5); if (vol) blame = k.own;
        for (let n = 0; n < tanks.length; n++) { const t = tanks[n]; if (!t.alive || Math.abs(t.x - x0) > 20) continue; t.burn += 0.85 * (1 - Math.abs(t.x - x0) / 40); if (t.burn >= 3) { damage(t, t.burn | 0, undefined, false, 6); t.burn -= t.burn | 0; } }
      }
    }
    for (let i = balls.length - 1; i >= 0; i--) {                         // the disco ball: up it goes, then it throws its bombs
      const B = balls[i]; B.t += DT;
      if (B.t < 0.8) {
        const e = 1 - DM.pow(1 - B.t / 0.8, 2.2), ny = B.y0 - B.top * e;
        if (ny < 6 || solid(cell(Math.round(B.x), Math.round(ny) - 15))) { B.top = B.y0 - B.y; } else B.y = ny;
        if (tickN % 2 === 0) sparks.push({ x: B.x + (vrnd() - 0.5) * 4, y: B.y + 4, vx: (vrnd() - 0.5) * 20, vy: 20 + vrnd() * 30, life: 0.4, col: NEON[(tickN >> 1) % NEON.length], g: 0.3 });
        continue;
      }
      if (tickN % 6 === 0) light(B.x, B.y, 70, 0.16, 0.8);
      B.next -= DT;
      if (B.left > 0 && B.next <= 0) {
        const a = rnd() * 6.283, v = 70 + rnd() * 110; B.left--; B.next = 0.11;
        shots.push({ x: B.x, y: B.y, vx: DM.cos(a) * v, vy: DM.sin(a) * v - 30, w: DISCO, own: B.own, t: 1, kid: true, wet: false, hue: B.left }); snd('pew', B.left);
      }
      if (B.left <= 0 && B.next < -0.25) {
        for (let k = 0; k < 40; k++) { const a = vrnd() * 6.283, v = 30 + vrnd() * 120; sparks.push({ x: B.x, y: B.y, vx: DM.cos(a) * v, vy: DM.sin(a) * v, life: 0.4 + vrnd() * 0.7, col: k % 3 ? NEON[k % NEON.length] : '#ffffff', g: 0.5 }); }
        light(B.x, B.y, 90, 0.3); snd('split'); balls.splice(i, 1);
      }
    }
    airGuide();                                                           // the Tomahawk and the laser guided bomb steer (10c-air.js)
    for (let i = planes.length - 1; i >= 0; i--) if (airStep(planes[i])) planes.splice(i, 1);   // jets, helicopters, the gunship, the bomber (10c-air.js)
  }
  // the plasma cutter: a short cone from the muzzle that eats earth and scorches tanks
  function plasma(t, w, m) {
    const L = 48, x0 = Math.round(m.x), y0 = Math.round(m.y);
    for (let dy = -L; dy <= L; dy++) for (let dx = -L; dx <= L; dx++) {
      const d = dx * m.c - dy * m.s; if (d <= 0 || d > L) continue;
      const side = Math.abs(dx * m.s + dy * m.c); if (side > 3 + d * 0.42) continue;
      const px = x0 + dx, py = y0 + dy; if (px < 0 || px >= W || py < 0 || py >= H - FLOOR) continue;
      const i = py * W + px, mm = G[i] & 7; if (mm === AIR) continue;
      if (mm === ROCK) { if (rnd() < 0.4) G[i] = ROCK | SCORCH << 3; continue; }
      if (mm === WATER) { if (vrnd() < 0.05) steam(px, py); } else if (vrnd() < 0.03) sparks.push({ x: px, y: py, vx: m.c * 60 + (vrnd() - 0.5) * 70, vy: -m.s * 60 - vrnd() * 50, life: 0.3 + vrnd() * 0.5, col: vrnd() < 0.5 ? '#4ff0ff' : '#ffffff', g: 0.6 });
      G[i] = 0;
    }
    for (let i = 0; i < tanks.length; i++) {
      const o = tanks[i]; if (!o.alive || o === t) continue;
      const dx = o.x - m.x, dy = (o.y - 6) - m.y, d = dx * m.c - dy * m.s, side = Math.abs(dx * m.s + dy * m.c);
      if (d > -4 && d < L + 8 && side < 14 + Math.max(0, d) * 0.42) damage(o, w.dmg * (1 - Math.max(0, d) / L * 0.5), undefined, false, 6);   // 6: an energy beam, for the shields
    }
    cones.push({ x: m.x, y: m.y, c: m.c, s: m.s, L: L, t: 0 });
    light(m.x + m.c * 14, m.y - m.s * 14, 80, 0.4, 1); shake = Math.max(shake, 3); snd('plasma');
  }
  // the lance: an instant beam along the barrel that cuts through anything but bedrock
  function lance(t, w, m) {
    let x = m.x, y = m.y; const L = 110 + t.p * 2.2, hit = [];
    for (let d = 0; d < L; d++) {
      x += m.c; y -= m.s; const ix = Math.round(x), iy = Math.round(y);
      if (ix < 1 || ix >= W - 1 || iy >= H - FLOOR) break; if (iy < 1) continue;
      { const sd = shDomeAt(x, y, t); if (sd) { shBeam(sd, w.dmg, x, y); break; } }   // an energy shield stops it dead (12c-shields.js)
      if ((G[iy * W + ix] & 7) === ROCK) { G[iy * W + ix] = ROCK | SCORCH << 3; break; }
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const i = (iy + dy) * W + ix + dx, mm = G[i] & 7; if (mm === ROCK || mm === AIR) continue; if (mm === WATER) { if (vrnd() < 0.2) steam(ix, iy); } else if (vrnd() < 0.08) ember(ix, iy, (vrnd() - 0.5) * 60, -20 - vrnd() * 50, 0.3 + vrnd() * 0.5); G[i] = 0; }
      const tt = hitsTank(x, y, { own: t, t: d > 14 ? 1 : 0 });
      if (tt && hit.indexOf(tt) < 0) { hit.push(tt); damage(tt, w.dmg, undefined, false, 6); for (let k = 0; k < 20; k++) ember(x, y, (vrnd() - 0.5) * 120, (vrnd() - 0.5) * 120 - 30, 0.3 + vrnd() * 0.6); }
      if (d % 26 === 13) light(x, y, 44, 0.35, 0.9);
    }
    beams.push({ x0: m.x, y0: m.y, x1: x, y1: y, t: 0 });
    burst(x, y, { id: 'zap', r: 6, dmg: 12, energy: true }); shake = Math.max(shake, 3); snd('lance');
  }

  // ---------- digging tools ----------
  // Earth movers that do their work over a few ticks rather than in one bang: the MK2/MK3 excavator's shaft, the tunneler's drill,
  // the G-NULL's plasma column, the groundhog and the earthquake's burrowers. Each lives in digs[] while it works, and the flight is
  // not over while one is still busy (see step). They take dirt, loose and mud only (the plasma boils water off too): rock, and the
  // FLOOR rows at the bottom, hold. Nothing here hurts a tank except the groundhog's and the burrowers' charges at the end; a tank
  // left with nothing under it falls, and takes the usual fall damage. digs[] only lives through one flight, never across turns.
  let digs = [];
  const DIG_PURPLE = ['#5a2a9a', '#8a4fd8', '#b06bff', '#e0b0ff', '#ffffff'];
  function digHash(x, y, seed) {                                          // the same answer every time a cell is passed over, so "half the cells" stays half
    let h = (Math.imul(x >> 1, 374761393) + Math.imul(y >> 1, 668265263) + seed) | 0;   // in 2 x 2 lumps: a ragged bore, not salt and pepper
    h = Math.imul(h ^ (h >>> 13), 1274126177); return (h ^ (h >>> 16)) & 255;
  }
  function digCell(px, py, wet) {                                         // takes one cell if it is earth (or water, when wet); returns what was there
    if (px < 0 || px >= W || py < 0 || py >= H - FLOOR) return 0;
    const i = py * W + px, c = G[i], m = c & 7;
    if (m === DIRT || m === LOOSE || m === MUD || (wet && m === WATER)) { G[i] = 0; return c; }
    return 0;
  }
  function digOpen(x, y) { x = Math.round(x); y = Math.round(y); return (cell(x, y) & 7) === AIR && (cell(x, y - 3) & 7) === AIR && (cell(x, y - 6) & 7) === AIR; }   // open air, not just a bore or a crack
  function grit(x, y, vx, vy, col) { if (sparks.length < 700) sparks.push({ x: x, y: y, vx: vx, vy: vy, life: 0.25 + vrnd() * 0.35, col: col, g: 1 }); }
  function digHit(x, y) { if (state === 'flight' && hits.length < 80) hits.push(Math.round(x), Math.round(y)); }   // keep it in the camera's view
  function digMeets(x, y, under) {                                        // a tank the burrower has reached: in its body, or passing within `under` px beneath its tracks
    for (let i = 0; i < tanks.length; i++) { const t = tanks[i]; if (t.alive && Math.abs(x - t.x) <= 14 && y >= t.y - KINDS[t.kind || 0].hh * 2 && y <= t.y + under) return t; }
    return null;
  }
  // a digging weapon has come down at x, y (from burst; w is already scaled)
  function digLand(x, y, w, s) {
    const k = w.dk;
    if (k === 'shaft') { blast(x, y, w); shaftStart(x, y, w); return; }   // the dust charge, then the shaft up out of it
    if (k === 'gnull') {
      const top = Math.max(0, y - 30), bot = Math.min(y + w.deep, H - FLOOR - 1);   // starts a little above the impact so a slope is taken too
      for (let q = 0; q < tanks.length; q++) if (Math.abs(tanks[q].x - x) <= (w.wide >> 1) + 16) tanks[q].soft = tickN + 900;   // G-NULL must not injure: whoever drops into its pit lands unhurt
      digs.push({ kind: 'gnull', x: x, top: top, f: top, bot: bot, hw: w.wide >> 1, sp: Math.max(1.5, (bot - top) / 70), stop: new Uint8Array((w.wide >> 1) * 2 + 1), t: 0, end: 0, own: cred(s) });
      digHit(x, bot); light(x, y, 70, 0.5); snd('gnull');                // SOUND: a G-NULL capsule opening: a deep electric hum
      for (let k2 = 0; k2 < 18; k2++) sparks.push({ x: x, y: y - 2, vx: (vrnd() - 0.5) * 120, vy: -30 - vrnd() * 70, life: 0.4 + vrnd() * 0.4, col: DIG_PURPLE[1 + (k2 % 4)], g: 0.3 });
      return;
    }
    const v = s ? Math.sqrt(s.vx * s.vx + s.vy * s.vy) || 1 : 1, ux = s ? s.vx / v : 0, uy = s ? s.vy / v : 1;
    if (k === 'hog') {
      const H0 = { kind: 'hog', x: x, y: y, sx: x, sy: y, ux: ux, uy: uy, left: w.burrow, n: 0, air: 0, acc: 0, w: w, seed: (rnd() * 1e9) | 0, own: cred(s) };
      if (digMeets(x, y, w.r) || (cell(x, y) & 7) === ROCK) { hogBoom(H0); return; }   // straight onto a tank, or onto rock: it goes off there and then
      digs.push(H0); snd('thud'); for (let q = 0; q < 8; q++) grit(x, y, -ux * 40 + (vrnd() - 0.5) * 50, -30 - vrnd() * 50, q & 1 ? ENV.b.top : ENV.b.dirt);   // SOUND: a groundhog biting in
      return;
    }
    if (k === 'quake') {
      let gy = y; for (let d = 0; d < 40 && gy < H - FLOOR - 1 && !solid(cell(x, gy + 1)); d++) gy++;   // from the ground under it, even if it came down on a tank
      const n = w.hogs, B = [];
      for (let q = 0; q < n; q++) {                                       // spread over the lower half: more of them sideways than straight down
        const u = (q + 0.15 + rnd() * 0.7) / n * 2 - 1, a = Math.PI / 2 + Math.sign(u) * DM.pow(Math.abs(u), 0.75) * 1.13;   // 25 degrees below level at the flattest
        B.push({ x: x, y: gy + 2, sx: x, sy: gy + 2, a: a, zig: rnd() < 0.5 ? 1 : -1, seg: 4 + rnd() * 10, len: w.burrow * (0.7 + rnd() * 0.3), n: 0, air: 0, live: true });
      }
      digs.push({ kind: 'quake', b: B, live: n, w: w, seed: (rnd() * 1e9) | 0, t: 0, early: 0, lastSnd: -9, own: cred(s) });
      booms.push({ x: x, y: gy, r: 14, t: 0, kind: 'dirt' }); snd('thud'); snd('rumble'); shake = Math.max(shake, 5);   // SOUND: a deep ground rumble starting
      if (navigator.vibrate) try { navigator.vibrate([40, 30, 60, 30, 80]); } catch (e) { /* not allowed */ }
      return;
    }
    blast(x, y, w);
  }
  // MK2 / MK3: a cone with its point at the charge, opening straight up, cleared from the bottom up to the top of the ground over it.
  // A column that meets rock is shut off from there up.
  function shaftStart(x, y, w) {
    const tn = DM.tan(w.shaft / 2 * Math.PI / 180), hm = Math.ceil(y * tn) + 1;
    let top = y;
    for (let dx = -hm; dx <= hm; dx++) {                                  // the highest earth inside the cone: where the work ends
      const px = x + dx, yb = y - Math.ceil(Math.abs(dx) / tn); if (px < 0 || px >= W || yb < 0) continue;
      for (let py = 0; py < Math.min(top, yb); py++) if (G[py * W + px] !== 0) { top = py; break; }
    }
    if (top >= y) return;
    digs.push({ kind: 'shaft', x: x, y: y, tn: tn, h: 0, hEnd: y - top + 1, hm: hm, stop: new Uint8Array(hm * 2 + 1) });
  }
  function stepShaft(D) {
    const h1 = Math.min(D.hEnd, D.h + 5);
    for (let hh = D.h + 1; hh <= h1; hh++) {
      const py = D.y - hh; if (py < 0) return true;
      const hw = Math.floor(hh * D.tn + 0.5);
      for (let dx = -hw; dx <= hw; dx++) {
        const px = D.x + dx, k = dx + D.hm; if (px < 0 || px >= W || k < 0 || k >= D.stop.length || D.stop[k]) continue;
        if ((G[py * W + px] & 7) === ROCK) { D.stop[k] = 1; continue; }
        if (digCell(px, py) && vrnd() < 0.04) grit(px, py, (vrnd() - 0.5) * 40, -60 - vrnd() * 80, ENV.b.dirt);
      }
      if (hh % 6 === 0) { const hw2 = Math.max(2, hw); puff(D.x + (vrnd() - 0.5) * hw2 * 2, py, 2 + vrnd() * 3, 0.7 + vrnd() * 0.7, (vrnd() - 0.5) * 12, -22 - vrnd() * 22, 0, vrnd() < 0.5 ? '#b89a78' : '#8a7460'); }
    }
    D.h = h1;
    return D.h >= D.hEnd;
  }
  // the TUNNELER: a bore 14 px across, drilled out from the muzzle along the barrel over half a second
  function boreStart(t, w, m) {
    const D = { kind: 'bore', x: m.x, y: m.y, c: m.c, s: m.s, d: 0, L: w.bore, hw: 7, n: 0, own: t };
    digs.push(D); digHit(m.x + m.c * w.bore, m.y - m.s * w.bore); digHit(m.x, m.y);
    for (let i = 0; i < 6; i++) smoke(m.x, m.y, 2 + vrnd() * 2, 0.5 + vrnd() * 0.4, m.c * 16, -m.s * 16 - 4, i * 0.03);
    light(m.x, m.y, 22, 0.15); snd('drillbit');                              // SOUND: a drill spinning up
  }
  function stepBore(D) {
    const d1 = Math.min(D.L, D.d + 6); D.n++;
    let took = 0, jam = false;
    for (let dd = D.d + 0.5; dd <= d1; dd += 0.5) {
      const cxp = D.x + D.c * dd, cyp = D.y - D.s * dd, ix = Math.round(cxp), iy = Math.round(cyp);
      if (ix < 0 || ix >= W || iy >= H - FLOOR) { D.d = D.L; return true; }   // out of the field, or down to the floor
      if (iy >= 0 && (G[iy * W + ix] & 7) === ROCK) { jam = true; D.d = dd; break; }   // the bit will not go through rock
      for (let q = -D.hw; q <= D.hw; q += 0.5) if (digCell(Math.round(cxp + D.s * q), Math.round(cyp + D.c * q))) took++;
    }
    const hx = D.x + D.c * (jam ? D.d : d1), hy = D.y - D.s * (jam ? D.d : d1);
    if (took) for (let k = 0; k < Math.min(6, 1 + (took >> 4)); k++) grit(hx, hy, -D.c * (40 + vrnd() * 70) + (vrnd() - 0.5) * 50, D.s * (40 + vrnd() * 70) - 20 - vrnd() * 40, k & 1 ? ENV.b.dirt : '#fff3c4');   // grit thrown back out of the bore
    if (D.n % 3 === 0) snd('drill'); if (D.n % 4 === 0) light(hx, hy, 14, 0.1);
    if (jam) { for (let k = 0; k < 10; k++) sparks.push({ x: hx, y: hy, vx: (vrnd() - 0.5) * 90, vy: -20 - vrnd() * 60, life: 0.3 + vrnd() * 0.3, col: k & 1 ? '#fff3c4' : '#ffe27a', g: 0.8 }); snd('clink'); return true; }
    D.d = d1;
    if (D.d >= D.L) { for (let k = 0; k < 4; k++) smoke(hx, hy, 2 + vrnd() * 2, 0.6 + vrnd() * 0.5, (vrnd() - 0.5) * 10, -8); return true; }
    return false;
  }
  // G-NULL: a column three tanks wide eaten straight down, about five and a half tanks deep, in a second and a bit. Whatever falls
  // into it while it burns is eaten too. A column that meets rock is shut off from there down.
  function stepGnull(D) {
    D.t += DT;
    if (D.f < D.bot) {
      const f1 = Math.min(D.bot, D.f + D.sp);
      for (let py = Math.floor(D.f); py <= Math.floor(f1); py++) for (let dx = -D.hw; dx <= D.hw; dx++) {
        const k = dx + D.hw, px = D.x + dx; if (D.stop[k] || px < 0 || px >= W) continue;
        const m = G[py * W + px] & 7; if (m === ROCK) { D.stop[k] = 1; continue; }
        if (Math.abs(dx) > D.hw - 3 && rnd() < 0.4) continue;            // a ragged edge
        if (digCell(px, py, true) && m === WATER && vrnd() < 0.05) steam(px, py);
      }
      D.f = f1;
      for (let k = 0; k < 3; k++) sparks.push({ x: D.x + (vrnd() - 0.5) * D.hw * 2, y: D.f, vx: (vrnd() - 0.5) * 30, vy: -20 - vrnd() * 60, life: 0.4 + vrnd() * 0.5, col: DIG_PURPLE[1 + ((vrnd() * 4) | 0)], g: -0.15 });
      if ((tickN % 6) === 0) light(D.x, D.f, 55, 0.2); if ((tickN % 14) === 0) snd('crackle');   // SOUND: plasma eating earth, a sizzling roar
    } else D.end += DT;
    if ((tickN & 1) === 0) {                                              // debris that falls into the column is eaten before it lands
      for (let py = Math.max(D.top, Math.floor(D.f) - 50), y1 = Math.floor(D.f); py <= y1; py++) for (let dx = -D.hw + 2; dx <= D.hw - 2; dx++) {
        const px = D.x + dx; if (px < 0 || px >= W || D.stop[dx + D.hw]) continue; const i = py * W + px;
        if ((G[i] & 7) === LOOSE) G[i] = 0;
      }
    }
    return D.end > 0.3;
  }
  // GROUNDHOG: burrows on the way it was going, taking half the earth in a ragged bore about 8 px wide, and goes off at the end, or
  // sooner if it breaks out into the open, strikes rock or the floor, or reaches a tank
  function stepHog(D) {
    D.acc += 150 * DT;
    while (D.acc >= 1) {
      D.acc--; D.x += D.ux; D.y += D.uy; D.left--; D.n++;
      const ix = Math.round(D.x), iy = Math.round(D.y);
      if (ix < 2 || ix >= W - 2 || iy >= H - FLOOR - 2 || iy < 2) { hogBoom(D); return true; }
      const here = G[iy * W + ix] & 7;
      if (here === ROCK || D.left <= 0 || digMeets(D.x, D.y, D.w.r)) { hogBoom(D); return true; }
      if (digOpen(D.x + D.ux * 5, D.y + D.uy * 5)) { if (++D.air > 8 && D.n > 8) { D.x = D.sx; D.y = D.sy; hogBoom(D); return true; } } else { D.air = 0; D.sx = D.x; D.sy = D.y; }   // looks past what its own bore has taken
      for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) {
        if (dx * dx + dy * dy > 17 || digHash(ix + dx, iy + dy, D.seed) >= 128) continue;
        if (digCell(ix + dx, iy + dy) && vrnd() < 0.05) grit(ix + dx, iy + dy, -D.ux * 50 + (vrnd() - 0.5) * 30, -D.uy * 50 - 30 - vrnd() * 30, ENV.b.dirt);
      }
      if (D.n % 8 === 0) snd('burrow');                                    // SOUND: a groundhog grinding through earth
    }
    return false;
  }
  function hogBoom(D) { digHit(D.x, D.y); blast(Math.round(D.x), Math.round(D.y), D.w); }
  // EARTHQUAKE: two dozen burrowers zigzag out through the ground, each taking half the earth on its way and ending in a small charge
  // that takes three quarters of what it reaches. Three steps a tick each, so the work is spread over about a second.
  function stepQuake(D) {
    D.t += DT; shake = Math.max(shake, 2.2);
    if ((tickN % 12) === 0) snd('rumble');                                  // SOUND: a long low rumble while the burrowers run
    for (let j = 0; j < D.b.length; j++) {
      const b = D.b[j]; if (!b.live) continue;
      for (let st = 0; st < 3 && b.live; st++) {
        if ((b.seg -= 1) <= 0) { b.zig = -b.zig; b.seg = 8 + rnd() * 12; }
        const h = b.a + b.zig * 0.38; b.x += DM.cos(h); b.y += DM.sin(h); b.n++;
        const ix = Math.round(b.x), iy = Math.round(b.y);
        let end = ix < 2 || ix >= W - 2 || iy >= H - FLOOR - 2 || iy < 2 || b.n >= b.len;
        if (!end) {
          const m = G[iy * W + ix] & 7;
          if (m === ROCK || (b.n > 10 && digMeets(b.x, b.y, 6))) end = true;
          else if (digOpen(b.x + DM.cos(h) * 3, b.y + DM.sin(h) * 3)) { if (++b.air > 14) { end = true; b.x = b.sx; b.y = b.sy; } }   // out in the open (not just across a crater or another's bore): goes off where it broke out
          else { b.air = 0; b.sx = b.x; b.sy = b.y; }
        }
        if (end) { b.live = false; D.live--; quakeCharge(D, b); break; }
        for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) if (dx * dx + dy * dy <= 6 && digHash(ix + dx, iy + dy, D.seed + j * 7919) < 128) digCell(ix + dx, iy + dy);
      }
    }
    return D.live <= 0;
  }
  function quakeCharge(D, b) {
    if (b.n < 6 && D.early++ > 0) { puff(b.x, b.y - 2, 2 + vrnd() * 2, 0.6, 0, -8, 0, '#8a7460'); return; }   // rock all round (a station): only the first one goes off where it stands
    const w = D.w, r = w.r, x = Math.round(b.x), y = Math.round(b.y);
    for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) if (dx * dx + dy * dy <= r * r && rnd() < 0.75) { const c = digCell(x + dx, y + dy); if (c && rnd() < 0.04) throwGrain(x + dx, y + dy, LOOSE | (c & 0x38), x, y, 30 + r * 4); }
    booms.push({ x: x, y: y, r: r, t: 0, kind: 'fire' });
    for (let k = 0; k < r * 2; k++) { const a = vrnd() * 6.283, v = 30 + vrnd() * r * 7; ember(x, y, DM.cos(a) * v, DM.sin(a) * v - 30, 0.3 + vrnd() * 0.5); }
    smoke(x, y, r * 0.4, 0.9 + vrnd() * 0.6, (vrnd() - 0.5) * 10, -10, 0, true);
    if (D.t - D.lastSnd > 0.07) { D.lastSnd = D.t; snd('boom', r); }      // two dozen at once would only be noise
    light(x, y, r * 5, 0.3); digHit(x, y); hurt(x, y, r, w.dmg); shake = Math.max(shake, 4);
  }
  function updateDigs() {
    for (let i = digs.length - 1; i >= 0; i--) {
      const D = digs[i]; if (!D.g) D.g = G;
      if (D.g !== G) { digs.splice(i, 1); continue; }
      if (vol) blame = D.own || null;                                    // a volley: the charges at the end are this dig's firer's                     // left over from a match that was quit mid-flight: a new field means it is gone
      const done = D.kind === 'shaft' ? stepShaft(D) : D.kind === 'bore' ? stepBore(D) : D.kind === 'gnull' ? stepGnull(D) : D.kind === 'hog' ? stepHog(D) : stepQuake(D);
      if (done) digs.splice(i, 1);
    }
  }
  function drawDigs() {
    const R = Math.random;                                                // looks only: off the shared dice
    for (let i = 0; i < digs.length; i++) {
      const D = digs[i];
      if (D.kind === 'gnull') {                                           // the plasma column: a violet glow down to a white-hot front
        const x0 = D.x - camXi, top = D.top - camYi, f = Math.round(D.f) - camYi, fade = D.end > 0 ? 1 - D.end / 0.3 : 1;
        cx.globalAlpha = 0.22 * fade; cx.fillStyle = '#8a4fd8'; cx.fillRect(x0 - D.hw, top - 30, D.hw * 2 + 1, f - top + 30);
        cx.globalAlpha = 0.5 * fade;
        for (let k = 0; k < 7; k++) { const sx = x0 - D.hw + (((k * 13 + (tickN >> 1) * 5) % (D.hw * 2 + 1)) | 0); cx.fillStyle = DIG_PURPLE[2 + (k % 2)]; cx.fillRect(sx, top - 30, 1, f - top + 30); }   // streaks running down it
        cx.fillStyle = '#b06bff'; cx.fillRect(x0 - D.hw, top, 2, f - top); cx.fillRect(x0 + D.hw - 1, top, 2, f - top);
        cx.globalAlpha = fade;
        for (let dx = -D.hw; dx <= D.hw; dx++) { const fl = (dx + tickN) & 3; cx.fillStyle = fl === 0 ? '#ffffff' : fl === 1 ? '#e0b0ff' : '#b06bff'; cx.fillRect(x0 + dx, f - 1 - ((dx * 7 + tickN) % 3), 1, 2 + (fl & 1)); }
        cx.globalAlpha = 1;
      } else if (D.kind === 'bore') {                                     // the drill head, its bit flickering as it spins
        const hx = Math.round(D.x + D.c * D.d) - camXi, hy = Math.round(D.y - D.s * D.d) - camYi;
        cx.fillStyle = '#141226'; cx.fillRect(hx - 2, hy - 2, 5, 5); cx.fillStyle = '#8a88a0'; cx.fillRect(hx - 1, hy - 1, 3, 3);
        cx.fillStyle = (tickN & 2) ? '#fff3c4' : '#ffe27a'; cx.fillRect(Math.round(hx + D.c * 3), Math.round(hy - D.s * 3), 2, 2);
      } else if (D.kind === 'hog') {
        const x = Math.round(D.x) - camXi, y = Math.round(D.y) - camYi;
        cx.fillStyle = '#141226'; cx.fillRect(x - 2, y - 2, 5, 5); cx.fillStyle = '#8a7a5a'; cx.fillRect(x - 1, y - 1, 3, 3);
        cx.fillStyle = (tickN & 4) ? '#ff4f4f' : '#fff3c4'; cx.fillRect(Math.round(x + D.ux * 2), Math.round(y + D.uy * 2), 1, 1);
      } else if (D.kind === 'quake') {
        for (let j = 0; j < D.b.length; j++) { const b = D.b[j]; if (!b.live) continue; const x = Math.round(b.x) - camXi, y = Math.round(b.y) - camYi; cx.fillStyle = '#141226'; cx.fillRect(x - 1, y - 1, 3, 3); cx.fillStyle = R() < 0.5 ? '#ffce5c' : '#ff9a3c'; cx.fillRect(x, y, 1, 1); }
      }
    }
  }
  // ---------- EMP cannon and portal shift ----------
  // EMP CANNON: a charged shell that bursts in a blue-white crackle, no crater and no damage. Every living tank with its body in the
  // ring is knocked offline (t.emp = 1) and sits out its next turn (empTurn, called from beginTurn). An energy shield soaks the pulse
  // and is gone; any other shield does not help. Armed point defence (t.pd) is always knocked out. t.emp is the only state that
  // lives across turns (it travels in the netplay snapshot).
  // PORTAL SHIFT: the first charge opens a portal where it lands. A second charge leaps out of it at a random power and a steep
  // random angle, and where that lands, everything that was in the portal (earth, water, goo, fire, tanks, mines; not rock, the
  // FLOOR rows or a city tower's fabric) is taken out of the circle and set down on top of what is there. A second charge that
  // leaves the field takes it all away: the earth is gone and any tank in it is destroyed. portals[] lives through one flight only.
  let portals = [], epFx = [];                                            // portals at work (the flight is not over while one is); rings and swirls still showing
  const PORTAL_OUT = { id: 'portal2', r: 15, portal: 2 };                 // the second charge
  const EMP_COL = ['#ffffff', '#c8fbff', '#8ad4ff', '#4a8fe0'], PORTAL_COL = ['#2a1050', '#8a4fd8', '#b06bff', '#4ff0ff', '#e0b0ff'];
  let portalBuf = new Uint8Array(0);                                       // one scratch buffer for what a portal carries
  function epInBody(t, x, y, r) {                                         // the tank's hull box comes within r of x, y
    const hh = KINDS[t.kind || 0].hh * 2, dx = Math.max(Math.abs(x - t.x) - 13, 0), cy = t.y - hh / 2, dy = Math.max(Math.abs(y - cy) - hh / 2, 0);
    return dx * dx + dy * dy <= r * r;
  }
  function epTower(px, py) { return cityBld && cityStreet && cityBld[px] && py < cityStreet[px] && (G[py * W + px] & 7) === DIRT; }   // a city tower's fabric stays put
  // a turn is about to begin for t (from beginTurn): a tank knocked offline passes. Returns true when the turn is skipped.
  function empTurn(t, wasAuth) {
    portals.length = 0;                                                   // nothing of a portal outlives the turn it was opened in
    if (!t.emp || !t.alive) return false;
    if (wasAuth) netSync(false);                                          // the others hear of the turn with the stun still on it, so they pass it by as well
    t.emp = 0; state = 'settle'; stT = -0.7; quiet = 0; again = false; ai = null; hudDirty = true;   // the settle hands on to the next tank (nextTurn) once the banner has been read
    banner(tName(t) + ' IS OFFLINE', '#8ad4ff'); snd('crackle');      // SOUND: a dead tank's systems failing to boot: a fizz and a click
    for (let k = 0; k < 14; k++) sparks.push({ x: t.x + (vrnd() - 0.5) * 26, y: t.y - 4 - vrnd() * 12, vx: (vrnd() - 0.5) * 60, vy: -20 - vrnd() * 40, life: 0.3 + vrnd() * 0.3, col: EMP_COL[k & 3], g: 0.5 });
    return true;
  }
  // the computer's choice (13-computer-players.js): an EMP only at a foe still online, far enough off that it will not knock itself out
  function empWorth(t, foe, w) { return !foe.emp && Math.abs(foe.x - t.x) > (w.r * (+opts.scale || 1)) + 40 && (foe.hp > 30 || !!foe.sh); }   // a foe nearly dead wants a real shell
  // a shell has come down (from burst; w is already scaled)
  function empBurst(x, y, w, s) {
    const r = w.r;
    epFx.push({ kind: 'emp', x: x, y: y, r: r, t0: time, dur: 0.7 });
    for (let k = 0; k < 34; k++) { const a = vrnd() * 6.283, v = 40 + vrnd() * r * 5; sparks.push({ x: x, y: y, vx: DM.cos(a) * v, vy: DM.sin(a) * v, life: 0.25 + vrnd() * 0.35, col: EMP_COL[k & 3], g: 0.2 }); }
    light(x, y, r * 4, 0.4, 0.8); shake = Math.max(shake, 3); snd('crackle'); snd('empsnap');   // SOUND: an EMP snap: a sharp electric crack with a falling whine
    for (let i = 0; i < tanks.length; i++) {
      const t = tanks[i]; if (!t.alive || !epInBody(t, x, y, r)) continue;
      if (t.pd) t.pd = null;                                              // armed point defence is fried whatever else happens
      if (t.sh && t.sh.kind === 'energy') {                               // an energy shield soaks the pulse, and is gone
        t.sh = null; snd('steam'); for (let k = 0; k < 14; k++) sparks.push({ x: t.x + (vrnd() - 0.5) * 40, y: t.y - 12 - vrnd() * 20, vx: (vrnd() - 0.5) * 80, vy: -20 - vrnd() * 60, life: 0.4 + vrnd() * 0.4, col: '#bfe6ff', g: 0.8 });
      } else { t.emp = 1; say(t, 'SYSTEMS OFFLINE', ''); }
      t.flash = 0.3; hudDirty = true;
    }
  }
  // the portal shift's charges: the first opens a portal, the second (w.portal 2) brings it out where it lands
  function portalBurst(x, y, w, s) {
    if (w.portal === 2) { const P = s && s.pp; if (P && portals.indexOf(P) >= 0) portalArrive(P, x, y); return; }
    portals.push({ x: x, y: y, r: w.r, own: s ? s.own : null, t: 0, shot: null, g: G });
    for (let k = 0; k < 18; k++) { const a = vrnd() * 6.283; sparks.push({ x: x + DM.cos(a) * w.r, y: y + DM.sin(a) * w.r, vx: -DM.sin(a) * 50, vy: DM.cos(a) * 50, life: 0.4 + vrnd() * 0.3, col: PORTAL_COL[1 + (k % 4)], g: 0 }); }
    light(x, y, 50, 0.5, 0.7); snd('portalopen');                                // SOUND: a portal opening: a rising, wobbling hum
  }
  function portalCells(P, keep) {                                         // takes what the portal carries out of its circle; keep: into portalBuf, by offset
    const r = P.r, n = r * 2 + 1; if (portalBuf.length < n * n) portalBuf = new Uint8Array(n * n); portalBuf.fill(0);
    for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
      const px = P.x + dx, py = P.y + dy; if (dx * dx + dy * dy > r * r || px < 0 || px >= W || py < 0 || py >= H - FLOOR) continue;
      const i = py * W + px, c = G[i]; if (!c || (c & 7) === ROCK || epTower(px, py)) continue;
      if (keep) portalBuf[(dy + r) * n + dx + r] = c; G[i] = 0;
    }
  }
  function portalAt(P) { const r = P.r, ins = []; for (let i = 0; i < tanks.length; i++) if (tanks[i].alive && epInBody(tanks[i], P.x, P.y, r)) ins.push(tanks[i]); return ins; }
  function portalArrive(P, X, Y) {
    portals.splice(portals.indexOf(P), 1); X = Math.round(X); Y = Math.round(Y);
    const r = P.r, n = r * 2 + 1, ins = portalAt(P), ox = X - P.x, oy = Y - P.y;
    portalCells(P, true);
    for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {   // set down on top of whatever is there
      const c = portalBuf[(dy + r) * n + dx + r]; if (!c) continue;
      let qx = X + dx; const qy = Y + dy; if (WALL === 'wrap') qx = (qx % W + W) % W;
      if (qx < 0 || qx >= W || qy < 0 || qy >= H - FLOOR || (G[qy * W + qx] & 7) === ROCK) continue;
      G[qy * W + qx] = c;
    }
    for (let i = 0; i < ins.length; i++) {                                // tanks keep their place in the circle; then they settle or fall as ever
      const t = ins[i]; let tx = t.x + ox; if (WALL === 'wrap') tx = (tx % W + W) % W;
      t.x = clamp(tx, 16, W - 17); t.y = clamp(t.y + oy, 2, H - FLOOR); t.vy = 0; t.fy = 0; t.fall = 0; t.chute = false; t.flash = 0.3;
      const hh = KINDS[t.kind || 0].hh * 2;                               // it shoulders aside the earth where its hull arrives, rather than coming out buried
      for (let py = Math.max(0, t.y - hh); py < t.y && py < H - FLOOR; py++) for (let px = Math.max(0, t.x - 13); px <= Math.min(W - 1, t.x + 13); px++) { const i = py * W + px; if (G[i] && (G[i] & 7) !== ROCK && !epTower(px, py)) G[i] = 0; }
    }
    for (let i = 0; i < mines.length; i++) { const m = mines[i], dx = m.x - P.x, dy = m.y - P.y; if (dx * dx + dy * dy <= r * r) { m.x = clamp(m.x + ox, 0, W - 1); m.y = clamp(m.y + oy, 0, H - FLOOR); } }
    epFx.push({ kind: 'pin', x: P.x, y: P.y, r: r, t0: time, dur: 0.5 }, { kind: 'pout', x: X, y: Y, r: r, t0: time, dur: 0.8 });
    for (let k = 0; k < 26; k++) { const a = vrnd() * 6.283, v = 30 + vrnd() * 90; sparks.push({ x: X, y: Y, vx: DM.cos(a) * v, vy: DM.sin(a) * v - 20, life: 0.3 + vrnd() * 0.4, col: PORTAL_COL[1 + (k % 4)], g: 0.3 }); }
    light(X, Y, 60, 0.45, 0.8); shake = Math.max(shake, 3); hudDirty = true; snd('portalpop');   // SOUND: a portal arrival: a deep wobbling pop
  }
  function portalLost(P, s) {                                             // the second charge left the field: the portal takes all it holds with it
    portals.splice(portals.indexOf(P), 1);
    const ins = portalAt(P), by = blame; portalCells(P, false);
    blame = P.own || (vol ? null : blame);                                               // the kill is the firer's (or nobody's, if it was their own tank)
    for (let i = 0; i < ins.length; i++) {
      const t = ins[i]; damage(t, t.hp * Math.max(1, +opts.hp || 1) + 1, undefined, true);
      t.x = s.x < 0 ? -40 : s.x >= W ? W + 40 : clamp(Math.round(s.x), 16, W - 17); t.y = s.x < 0 || s.x >= W ? clamp(Math.round(s.y), 20, H - FLOOR) : H + 30;   // off the field: it goes up out of sight
      t.vy = 0; t.fy = 0; t.fall = 0;
    }
    blame = by;
    for (let i = mines.length - 1; i >= 0; i--) { const m = mines[i], dx = m.x - P.x, dy = m.y - P.y; if (dx * dx + dy * dy <= P.r * P.r) mines.splice(i, 1); }
    epFx.push({ kind: 'pin', x: P.x, y: P.y, r: P.r, t0: time, dur: 0.5 });
    light(P.x, P.y, 40, 0.3, 0.6); hudDirty = true; snd('ufo');          // SOUND: a portal collapsing: the hum sucked away to nothing
  }
  // every tick of a flight (14-update.js), after the shots have moved
  function empPortalStep() {
    for (let i = 0; i < shots.length; i++) {                              // the EMP shell charges up as it leaves the barrel, and crackles as it flies
      const s = shots[i]; if (s.w.id !== 'emp') continue;
      if (!s.empOn) { s.empOn = true; snd('empcharge'); light(s.x, s.y, 24, 0.2, 0.7); }   // SOUND: an EMP charge-up: a rising electric whine at firing
      if ((tickN & 3) === 0 && sparks.length < 900) sparks.push({ x: s.x + (vrnd() - 0.5) * 4, y: s.y + (vrnd() - 0.5) * 4, vx: (vrnd() - 0.5) * 40, vy: (vrnd() - 0.5) * 40, life: 0.18, col: EMP_COL[(tickN >> 2) & 3], g: 0 });
    }
    for (let i = portals.length - 1; i >= 0; i--) {
      const P = portals[i]; if (P.g !== G) { portals.splice(i, 1); continue; }   // a new field: a match quit mid-flight
      P.t += DT;
      if (!P.shot && P.t >= 0.55) {                                       // the second charge leaps out, steeply, at a power of its own
        const a = (45 + rnd() * 90) * Math.PI / 180, v = speedOf(25 + rnd() * 75) * Math.sqrt(GRAV / 120),   // scaled to gravity, or on the Moon it would always sail off the map
           c = DM.cos(a), sn = DM.sin(a);
        let d0 = P.r + 3;
        for (let d = P.r + 3; d <= P.r + 24; d++) { const qx = P.x + c * d, qy = P.y - sn * d; if (!solid(cell(Math.floor(qx), Math.floor(qy))) && !hitsTank(qx, qy, null)) { d0 = d; break; } }   // clear of the ground and of the tanks it carries
        P.shot = { x: P.x + c * d0, y: P.y - sn * d0, vx: c * v, vy: -sn * v, w: PORTAL_OUT, own: P.own, t: 0, wet: false, kid: true, pp: P };
        shots.push(P.shot); snd('fire');
        for (let k = 0; k < 12; k++) sparks.push({ x: P.shot.x, y: P.shot.y, vx: c * (30 + vrnd() * 60) + (vrnd() - 0.5) * 40, vy: -sn * (30 + vrnd() * 60) + (vrnd() - 0.5) * 40, life: 0.3 + vrnd() * 0.2, col: PORTAL_COL[2 + (k % 3)], g: 0.2 });
      } else if (P.shot && shots.indexOf(P.shot) < 0) {                   // gone without coming down: off the field, or shot out of the air
        const s = P.shot; if (s.x < 0 || s.x >= W || s.y >= H || s.t > 70) portalLost(P, s); else portalArrive(P, s.x, s.y);
      } else if ((tickN % 40) === 0) snd('ufo');                           // SOUND: the portal's hum while it stays open
    }
  }
  // drawn with the shells (16-drawing.js)
  function drawEmpPortal() {
    const R = Math.random;                                                // looks only: off the shared dice
    for (let i = 0; i < portals.length; i++) { const P = portals[i]; portalRing(P.x - camXi, P.y - camYi, P.r * Math.min(1, P.t / 0.2), time * 5, 1); }
    for (let i = epFx.length - 1; i >= 0; i--) {
      const f = epFx[i], p = (time - f.t0) / f.dur; if (p >= 1 || p < 0) { epFx.splice(i, 1); continue; }
      const x = f.x - camXi, y = f.y - camYi;
      if (f.kind === 'pin') portalRing(x, y, f.r * (1 - p), time * 9, 1 - p);
      else if (f.kind === 'pout') { portalRing(x, y, f.r * Math.min(1, p / 0.15) * (p > 0.6 ? 1 - (p - 0.6) / 0.4 : 1), -time * 6, 1); if (p < 0.2) disc(x, y, f.r * 0.6 * (1 - p / 0.2), '#ffffff', 1); }
      else if (f.kind === 'pz') {                                         // a charged cloud off a plasma blast: a violet puff drifting out, current crawling over it
        const age = time - f.t0, X = x + f.vx * age, Y = y + f.vy * age, rr = f.r * (0.6 + p * 0.8);
        cx.globalAlpha = 0.42 * (1 - p); cx.fillStyle = '#7a5fe0';
        for (let k = 0; k < 5; k++) { const q = f.s + k * 1.9, d = rr * 0.5, w2 = Math.max(2, Math.round(rr * (0.7 + (k & 1) * 0.3))); cx.fillRect(Math.round(X + Math.cos(q) * d - w2 / 2), Math.round(Y + Math.sin(q) * d - w2 / 2), w2, w2); }
        cx.globalAlpha = 1;
        if (p < 0.85) for (let k = 0; k < 2; k++) if (R() < 0.7) empArc(X + (R() - 0.5) * rr, Y + (R() - 0.5) * rr, R() * 6.283, rr * (0.8 + R() * 1.2), k ? '#ffffff' : '#4ff0ff');
      }
      else {                                                              // the EMP: a ring snapping out, arcs crackling inside it
        const rr = f.r * Math.min(1, p / 0.12), n = Math.ceil(rr * 6.283);
        if (p < 0.12) disc(x, y, rr * 0.8, '#ffffff', 1); else if (p < 0.35) disc(x, y, rr, '#8ad4ff', 3);   // the flash, then a faint charged haze
        const th = p < 0.3 ? 2 : 1;
        for (let k = 0; k < n; k++) { if (p > 0.5 && (k & 1)) continue; const a = k / n * 6.283, j = R() < 0.3 ? 1 : 0; cx.fillStyle = EMP_COL[(k + tickN) & 3]; cx.fillRect(Math.round(x + Math.cos(a) * (rr + j)), Math.round(y + Math.sin(a) * (rr + j)), th, th); }
        if (p < 0.6) for (let k = 0; k < 4; k++) empArc(x, y, R() * 6.283, rr * (0.5 + R() * 0.5), k & 1 ? '#ffffff' : '#8ad4ff');
      }
    }
  }
  function portalRing(x, y, r, spin, a) {                                 // a swirl: a dark heart, two spiral arms and a bright rim
    if (r < 1) return; cx.globalAlpha = a;
    disc(x, y, r * 0.8, PORTAL_COL[0], 1);
    for (let arm = 0; arm < 2; arm++) for (let d = 2; d < r; d += 1.5) { const q = spin + arm * Math.PI + d * 0.35; cx.fillStyle = PORTAL_COL[d < r * 0.4 ? 4 : 2]; cx.fillRect(Math.round(x + Math.cos(q) * d), Math.round(y + Math.sin(q) * d), 1, 1); }
    const n = Math.ceil(r * 6.283); for (let k = 0; k < n; k++) { const q = k / n * 6.283; if (((k + (spin * 3 | 0)) & 3) === 0) continue; cx.fillStyle = PORTAL_COL[(k >> 2) & 1 ? 3 : 2]; cx.fillRect(Math.round(x + Math.cos(q) * r), Math.round(y + Math.sin(q) * r), 1, 1); }
    cx.globalAlpha = 1;
  }
  function empArc(x, y, a, len, col) {                                    // a jagged bolt from x, y outward
    let px = x, py = y; cx.fillStyle = col; const c = Math.cos(a), s = Math.sin(a), R = Math.random;
    for (let d = 0; d < len; d += 2) { px += c * 2 + (R() - 0.5) * 2.4; py += s * 2 + (R() - 0.5) * 2.4; cx.fillRect(Math.round(px), Math.round(py), 1, 1); }
  }
  function empMark(t, x, y) {                                             // a tank knocked offline: sparks crawling over its hull (x, y: on screen)
    if (!t.emp) return; const R = Math.random, hh = KINDS[t.kind || 0].hh * 2;
    for (let k = 0; k < 4; k++) if (R() < 0.75) empArc(x - 13 + R() * 26, y - 1 - R() * hh, R() * 6.283, 4 + R() * 6, k & 1 ? '#8ad4ff' : '#ffffff');
    const gy = y - hh - 14, on = ((time * 4) | 0) & 1;                    // a lightning glyph over it, blinking
    cx.fillStyle = '#141226'; cx.fillRect(x - 3, gy - 1, 7, 10);
    cx.fillStyle = on ? '#ffffff' : '#8ad4ff'; cx.fillRect(x, gy, 3, 1); cx.fillRect(x - 1, gy + 1, 3, 1); cx.fillRect(x - 2, gy + 2, 3, 1); cx.fillRect(x - 2, gy + 3, 5, 1); cx.fillRect(x, gy + 4, 2, 1); cx.fillRect(x - 1, gy + 5, 2, 1); cx.fillRect(x - 1, gy + 6, 1, 2);
  }
  // ---------- electric weapons ----------
  // Shock damage is ENERGY damage that conducts through WATER. An ENERGY SHIELD soaks it; no other shield does (eZap). A tank standing
  // in water is reached from farther off and takes more (shockAt). All four are flagged in WEAPONS by w.elec:
  //   'prod'  CATTLE PROD: a short crackling bolt along the barrel (PROD_L past the muzzle, whatever the power). It stops at the first
  //           ground or tank; the first tank within 8 px of it takes w.dmg; water it runs through shocks whoever stands in that water.
  //   'rod'   LIGHTNING ROD: a lobbed canister; a pole with a pennant shoots up out of it to the top of the view and lightning strikes
  //           it ROD_N times. Stuck on a tank, that tank takes w.dmg a strike; in the ground, the ground carries it (shockAt).
  //   'net'   SHOCK NET: a lobbed canister that opens at the top of its arc (or where it strikes something first, narrower) into a
  //           net NET_HALF * 2 wide that drifts down, draping over whatever it meets: each tank it touches takes w.dmg once.
  //   'bomb'  SHOCK BOMB: a shell that bursts as ever, then lets a shock loose (shockAt) with arcs to every tank it reaches.
  // eRods and eNets live through one flight (the flight is not over while one is still at work); a spent pole stays drawn until the
  // next turn's aim. eFx is looks only, by the clock. Nothing here outlives the turn.
  const PROD_L = 110, ROD_UP = 0.4, ROD_N = 5, ROD_T0 = 0.65, ROD_GAP = 0.47, NET_N = 31, NET_HALF = 60, NET_OPEN = 0.5;
  let eRods = [], eNets = [], eFx = [], shockHit = [];                    // poles, nets, bolts and rings on screen; the tanks the last shockAt reached
  function eDmgK() { const k = +opts.scale || 1; return k === 1 ? 1 : DMG_SCALE[k] || (k < 1 ? 0.75 : Math.min(1.5, k)); }   // WEAPON SCALE, as scaleW does it, for what has no blast to scale
  function eZap(t, n, fx, fy) {                                           // n shock damage to t: an energy dome soaks it whole, any other shield lets it through
    if (!t.alive) return; const en = t.sh && t.sh.kind === 'energy';
    if (en && fx !== undefined) t.sh.ha = DM.atan2(fy - (t.y - 8), fx - t.x);   // the dome flares where the current came from
    damage(t, n, undefined, !!t.sh && !en, 6);                            // 6: energy, and no shell struck it, so reactive bricks and the forcefield stay out of it
    for (let k = 0; k < 8 && sparks.length < 900; k++) sparks.push({ x: t.x + (Math.random() - 0.5) * 24, y: t.y - 4 - Math.random() * 14, vx: (Math.random() - 0.5) * 70, vy: -20 - Math.random() * 50, life: 0.25 + Math.random() * 0.3, col: k & 1 ? '#ffffff' : '#8ad4ff', g: 0.3 });
    eFx.push({ kind: 'jolt', t: t, t0: time, dur: 0.45 });
  }
  function eWet(t) { return (cell(Math.round(t.x), Math.round(t.y) - 2) & 7) === WATER || (cell(Math.round(t.x), Math.round(t.y) + 1) & 7) === WATER; }   // standing in water, or on the bed under it
  // shockAt: electricity let loose at x, y. Every living tank within r takes up to dmg (full at the middle, half at the edge) as shock
  // damage (eZap); a tank standing in water is reached from 1.6 times as far and takes a quarter more. s: the shot or thing whose shock
  // it is (its own/by gets the credit in a volley). wet: only tanks standing in water (current let into water from outside it).
  // Returns how many tanks it reached; shockHit lists them.
  function shockAt(x, y, r, dmg, s, wet) {
    if (vol && s) blame = cred(s);
    shockHit.length = 0;
    for (let i = 0; i < tanks.length; i++) {
      const t = tanks[i]; if (!t.alive) continue;
      const wt = eWet(t); if (wet && !wt) continue; const reach = wt ? r * 1.6 : r, dx = t.x - x, dy = t.y - 8 - y, d = Math.sqrt(dx * dx + dy * dy); if (d > reach) continue;
      shockHit.push(t); eZap(t, dmg * (1 - 0.5 * d / reach) * (wt ? 1.25 : 1), x, y);
      if (wt) for (let k = 0; k < 6 && sparks.length < 900; k++) sparks.push({ x: t.x + (Math.random() - 0.5) * 30, y: t.y - 1, vx: (Math.random() - 0.5) * 40, vy: -30 - Math.random() * 40, life: 0.3, col: '#c8fbff', g: 0.6 });   // the water fizzes round it
    }
    if (shockHit.length) eFx.push({ kind: 'arcs', x: x, y: y, to: shockHit.slice(), t0: time, dur: 0.35 });   // a bolt jumps to each one
    return shockHit.length;
  }

  // ---- cattle prod ----
  function prodFire(t, w, m) {
    if (vol) blame = t;
    let x = m.x, y = m.y, wx = -1, wy = 0, end = 'air'; const dmg = w.dmg * eDmgK();
    for (let d = 0; d < PROD_L; d++) {
      const nx = x + m.c, ny = y - m.s, ix = Math.round(nx), iy = Math.round(ny);
      if (ix < 0 || ix >= W || iy >= H - FLOOR) break;
      const sd = shDomeAt(nx, ny, t); if (sd) { shBeam(sd, dmg, nx, ny); x = nx; y = ny; end = 'dome'; break; }   // an energy dome stops it dead (12c-shields.js)
      const c = cell(ix, iy);
      if (solid(c)) { end = 'ground'; break; }
      x = nx; y = ny;
      if ((c & 7) === WATER && wx < 0) { wx = ix; wy = iy; }              // where it first ran into water
      let hit = null; for (let i = 0; i < tanks.length && !hit; i++) { const o = tanks[i]; if (o !== t && o.alive && epInBody(o, x, y, 8)) hit = o; }
      if (hit) { eZap(hit, dmg, x, y); end = 'tank'; break; }
    }
    if (end === 'ground') {                                               // a scorch mark where it grounded, and nothing more
      const ix = Math.round(x + m.c), iy = Math.round(y - m.s);
      for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) { const px = ix + dx, py = iy + dy; if (dx * dx + dy * dy > 5 || px < 0 || px >= W || py < 0 || py >= H - FLOOR) continue; const i = py * W + px, mm = G[i] & 7; if (mm === DIRT || mm === LOOSE || mm === ROCK) G[i] = mm | SCORCH << 3; }
    }
    if (wx >= 0) shockAt(wx, wy, 30, 24, { own: t }, true);               // the water carries it to whoever is standing in it
    eFx.push({ kind: 'prod', x0: m.x, y0: m.y, x1: x, y1: y, t0: time, dur: 0.25 });
    for (let k = 0; k < 10 && sparks.length < 900; k++) sparks.push({ x: x, y: y, vx: (Math.random() - 0.5) * 90, vy: (Math.random() - 0.5) * 90 - 20, life: 0.2 + Math.random() * 0.25, col: EMP_COL[k & 3], g: 0.4 });
    light(m.x, m.y, 30, 0.2, 0.8); light(x, y, 50, 0.3, 0.9); shake = Math.max(shake, 1.5); snd('crackle'); snd('prodzap');   // SOUND: cattle prod: a short fat electric ZAP with a buzzing tail
  }
  // the computer's aim with it (13-computer-players.js beamAim; x0, y0 the barrel's pivot, dx, dy, d to the foe's middle): null when
  // the foe is out of reach, behind earth, or well below the barrel; a foe a little below it is laid on flat (the bolt grazes its hull)
  function prodAim(t, w, A, x0, y0, dx, dy, d) {
    if (d > PROD_L + 12 || d < 20) return null;
    let a = DM.atan2(-dy, dx) * 180 / Math.PI;
    if (a < 0) { if (a > -20) a = 0; else if (a < -160) a = 180; else return null; }
    for (let q = 20; q < d - 10; q += 2) if (solid(cell(Math.round(x0 + dx * q / d), Math.round(y0 + dy * q / d)))) return null;
    a += (rnd() + rnd() - 1) * (rnd() < A.acc ? 1 : 4);
    return { a: clamp(Math.round(a), 0, 180), p: t.p, w: w };
  }

  // ---- what an electric shell does when it comes down (from burst; w is already scaled) ----
  function elecBurst(x, y, w, s) {
    if (w.elec === 'rod') rodLand(x, y, w, s);
    else if (w.elec === 'net') snetOpen(x, y - 3, s, 0.5);                 // struck something before the top of its arc: it opens there, half as wide
    else if (w.elec === 'bomb') {                                         // a shell's blast, then the shock
      blast(x, y, w); const k = w.r / 15;
      shockAt(x, y - 2, 46 * k, 30 * eDmgK(), s);
      eFx.push({ kind: 'ring', x: x, y: y - 2, r: 46 * k, t0: time, dur: 0.6 });
      for (let q = 0; q < 24 && sparks.length < 900; q++) { const a = Math.random() * 6.283, v = 60 + Math.random() * 160; sparks.push({ x: x, y: y, vx: DM.cos(a) * v, vy: DM.sin(a) * v, life: 0.2 + Math.random() * 0.3, col: EMP_COL[q & 3], g: 0.2 }); }
      light(x, y, 90, 0.4, 0.8); snd('empsnap'); snd('shockblast');          // SOUND: shock bomb: a blast with a sharp electric crack and a sizzling discharge after it
    }
  }

  // ---- lightning rod ----
  function rodLand(x, y, w, s) {
    const tk = s ? (s.shHit && s.shHit.alive ? s.shHit : hitsTank(s.x, s.y, s)) : null;   // stuck on a tank (or on its dome), or in the ground
    const base = tk ? Math.min(y, tk.y - KINDS[tk.kind || 0].hh * 2) : y;
    const top = Math.min(base - 70, Math.max(vy, -240) + VH / zEff * 0.2);   // up to the top of the view as it is now, the pennant just below the HUD (vy: the window's top, 15-camera.js)
    eRods.push({ x: x, base: base, top: top, tk: tk, ox: tk ? x - tk.x : 0, oy: tk ? base - tk.y : 0, t: 0, n: 0, own: s ? cred(s) : blame, dmg: w.dmg * eDmgK(), g: G, done: false, hitT: -9 });
    if (state === 'flight' && hits.length < 78) hits.push(x, top + 30);   // the camera takes in the pole
    for (let k = 0; k < 10 && sparks.length < 900; k++) sparks.push({ x: x, y: base, vx: (Math.random() - 0.5) * 60, vy: -30 - Math.random() * 60, life: 0.3, col: k & 1 ? '#c8ccd8' : '#fff3c4', g: 1 });
    snd('clink'); snd('rodclang');                                        // SOUND: lightning rod: a metal clang, then a ratcheting telescopic pole shooting up
  }
  function rodStep(R) {
    R.t += DT;
    if (R.tk && !R.tk.alive) R.tk = null;                                 // its tank is gone: the pole stands in the ground where it was
    if (R.tk) { R.x = R.tk.x + R.ox; R.base = R.tk.y + R.oy; }
    else { let n = 0; while (n++ < 3 && R.base < H - FLOOR - 1 && !solid(cell(Math.round(R.x), Math.round(R.base) + 1))) R.base++; }   // settles with the ground under it
    if (R.n >= ROD_N) { if (R.t > ROD_T0 + ROD_N * ROD_GAP) R.done = true; return; }   // the last strike's flash fades, then the flight can end
    if (R.t < ROD_T0 + R.n * ROD_GAP) return;
    R.n++; R.hitT = time;                                                 // a strike
    const x = Math.round(R.x), pts = []; let px = x + (Math.random() - 0.5) * 50;
    for (let yy = Math.min(-20, camY - 10, R.top - 30); yy < R.top; yy += 7) { px += (x - px) * 0.2 + (Math.random() - 0.5) * 12; pts.push(Math.round(px), yy); }
    pts.push(x, Math.round(R.top)); eFx.push({ kind: 'bolt', pts: pts, t0: time, dur: 0.3 });
    skyFlash = 1; light(x, R.top + 10, 120, 0.5, 1.2); light(x, R.base - 20, 150, 0.6, 1.4); shake = Math.max(shake, 5); snd('rodstrike');   // SOUND: lightning rod strike: a close, sharp thunderclap with a ringing metallic buzz down the pole
    if (R.tk) { if (vol) blame = R.own; eZap(R.tk, R.dmg, x, R.base); }
    else shockAt(x, R.base, 34, R.dmg, R);
    for (let k = 0; k < 12 && sparks.length < 900; k++) sparks.push({ x: x, y: R.base, vx: (Math.random() - 0.5) * 120, vy: -20 - Math.random() * 60, life: 0.2 + Math.random() * 0.3, col: EMP_COL[k & 3], g: 0.6 });
  }

  // ---- shock net ----
  function snetOpen(x, y, s, frac) {                                       // the canister bursts open: nodes spread from the middle to full width
    const N = { x: x, y: y, vx: (s ? s.vx : 0) * 0.3, vy: 0, t: 0, half: NET_HALF * frac, nx: [], ny: [], st: [], hit: [], wx: [], own: s ? cred(s) : blame, dmg: s ? s.w.dmg * eDmgK() : 30, g: G, done: false, endT: 0 };
    for (let i = 0; i < NET_N; i++) { N.nx.push(x); N.ny.push(y); N.st.push(0); }   // st: 0 falling, 1 come to rest, 2 gone off the field
    eNets.push(N); if (state === 'flight' && hits.length < 76) hits.push(Math.round(x), Math.round(y), Math.round(x), groundAt(x));
    for (let k = 0; k < 18 && sparks.length < 900; k++) { const a = Math.random() * 6.283, v = 30 + Math.random() * 80; sparks.push({ x: x, y: y, vx: DM.cos(a) * v, vy: DM.sin(a) * v * 0.5, life: 0.3 + Math.random() * 0.2, col: EMP_COL[k & 3], g: 0.2 }); }
    light(x, y, 60, 0.35, 0.8); snd('split'); snd('netopen');            // SOUND: shock net opening: a pop and a spreading electric crackle
  }
  function netStep(N) {
    N.t += DT;
    N.vy += GRAV * 0.6 * DT; N.vy -= N.vy * 0.6 * DT; N.vx += (wind * 1.5 - N.vx) * DT * 0.8;   // slower than a shell: drag, and it drifts with the wind a little
    N.x += N.vx * DT; N.y += N.vy * DT;
    const g = Math.min(1, N.t / NET_OPEN), half = 6 + (N.half - 6) * (1 - (1 - g) * (1 - g));
    let left = 0;
    for (let i = 0; i < NET_N; i++) {
      if (N.st[i]) continue;
      const f = i / (NET_N - 1) * 2 - 1, ty = N.y + 7 * g * (1 - f * f); let tx = N.x + f * half;   // it sags in the middle as it opens, so the middle comes down first
      if (WALL === 'wrap') tx = (tx % W + W) % W;
      const x0 = N.nx[i], y0 = N.ny[i], dx = tx - x0, dy = ty - y0, n = Math.max(1, Math.ceil(Math.max(Math.abs(WALL === 'wrap' && Math.abs(dx) > W / 2 ? 0 : dx), Math.abs(dy))));
      for (let k = 1; k <= n && !N.st[i]; k++) {
        const x = WALL === 'wrap' && Math.abs(dx) > W / 2 ? tx : x0 + dx * k / n, y = y0 + dy * k / n, ix = Math.round(x), iy = Math.round(y);
        if (ix < 0 || ix >= W) { N.st[i] = 2; break; }                    // off the side of the field
        if (iy >= H - FLOOR - 1) { N.nx[i] = x; N.ny[i] = H - FLOOR - 1; N.st[i] = 1; break; }
        const sd = shDomeAt(x, y, null); if (sd) { N.nx[i] = x; N.ny[i] = y; N.st[i] = 1; netShock(N, sd, x, y); break; }   // comes down on an energy dome: the dome takes it
        const tk = iy >= 0 ? hitsTank(x, y, null) : null; if (tk) { N.nx[i] = x; N.ny[i] = y; N.st[i] = 1; netShock(N, tk, x, y); break; }
        const c = cell(ix, iy);
        if (solid(c)) { N.nx[i] = x; N.ny[i] = y - 1; N.st[i] = 1; break; }
        if ((c & 7) === WATER && iy >= 0) {                               // into water: the water carries it to whoever stands in it
          N.nx[i] = x; N.ny[i] = y; N.st[i] = 1; let near = false;
          for (let q = 0; q < N.wx.length; q++) if (Math.abs(N.wx[q] - x) < 44) near = true;
          if (!near) { N.wx.push(x); shockAt(x, y, 22, 18 * eDmgK(), N, true); snd('shockfizz'); }   // SOUND: shock net in water: a hissing electric fizz
          break;
        }
        N.nx[i] = x; N.ny[i] = y;
      }
      if (!N.st[i]) left++;
    }
    if (!left || N.t > 14) { N.done = true; N.endT = time; for (let i = 0; i < NET_N; i++) if (!N.st[i]) N.st[i] = 2; }   // spent: its whole width has come to rest (or it fell out of the world)
  }
  function netShock(N, t, x, y) {                                         // a tank under the net: once
    if (N.hit.indexOf(t) >= 0) return; N.hit.push(t);
    if (vol) blame = N.own; eZap(t, N.dmg, x, y);
    light(x, y, 50, 0.3, 0.9); snd('netshock');                            // SOUND: shock net shocking a tank: a hard buzzing zap
  }

  // ---- every tick (14-update.js) ----
  function elecBusy() { for (let i = 0; i < eRods.length; i++) if (!eRods[i].done) return true; for (let i = 0; i < eNets.length; i++) if (!eNets[i].done) return true; return false; }
  function elecStep() {
    const live = state === 'flight' || state === 'settle';
    for (let i = eRods.length - 1; i >= 0; i--) { const R = eRods[i]; if (R.g !== G || !live) { eRods.splice(i, 1); continue; } if (state === 'flight') rodStep(R); }   // a spent pole goes when the next turn's aim begins (or a new field)
    for (let i = eNets.length - 1; i >= 0; i--) { const N = eNets[i]; if (N.g !== G || (N.done && time - N.endT > 0.8)) { eNets.splice(i, 1); continue; } if (!N.done && state === 'flight') netStep(N); }
    if (state === 'flight') for (let i = 0; i < shots.length; i++) { const s = shots[i]; if (s.w.elec && (tickN & 3) === 0 && sparks.length < 900) sparks.push({ x: s.x + (Math.random() - 0.5) * 4, y: s.y + (Math.random() - 0.5) * 4, vx: (Math.random() - 0.5) * 30, vy: (Math.random() - 0.5) * 30, life: 0.15, col: EMP_COL[(tickN >> 2) & 3], g: 0 }); }   // the canisters crackle as they fly
  }

  // ---- drawing (16-drawing.js, with the shells) ----
  function eJag(x0, y0, x1, y1, amp, col, wide) {                         // a jagged bolt from one point to another, new every frame
    const dx = x1 - x0, dy = y1 - y0, L = Math.sqrt(dx * dx + dy * dy) || 1, n = Math.max(2, Math.round(L / 6)), ux = -dy / L, uy = dx / L, R = Math.random;
    let px = x0, py = y0;
    for (let k = 1; k <= n; k++) { const f = k / n, o = k === n ? 0 : (R() - 0.5) * 2 * amp * Math.sin(f * Math.PI), qx = x0 + dx * f + ux * o, qy = y0 + dy * f + uy * o; line(px, py, qx, qy, col, wide); px = qx; py = qy; }
  }
  function drawElec() {
    const R = Math.random;
    if (state === 'aim') for (let i = eRods.length - 1; i >= 0; i--) if (eRods[i].done) eRods.splice(i, 1);
    for (let i = 0; i < eRods.length; i++) drawRod(eRods[i]);
    for (let i = 0; i < eNets.length; i++) drawNet(eNets[i]);
    for (let i = eFx.length - 1; i >= 0; i--) {
      const f = eFx[i], p = (time - f.t0) / f.dur; if (p >= 1 || p < 0) { eFx.splice(i, 1); continue; }
      if (f.kind === 'prod') {                                            // the bolt: a fat crackling glow round a white core, with forks off it
        const x0 = f.x0 - camXi, y0 = f.y0 - camYi, x1 = f.x1 - camXi, y1 = f.y1 - camYi;
        if (p > 0.6 && (tickN & 1)) continue;
        eJag(x0, y0, x1, y1, 4, p < 0.4 ? '#8ad4ff' : '#4a8fe0', p < 0.5); eJag(x0, y0, x1, y1, 3, '#ffffff', false);
        for (let k = 0; k < 2; k++) { const q = R(); empArc(x0 + (x1 - x0) * q, y0 + (y1 - y0) * q, Math.atan2(y1 - y0, x1 - x0) + (R() - 0.5) * 2.4, 5 + R() * 9, k ? '#c8fbff' : '#ffffff'); }
        if (p < 0.5) disc(Math.round(x1), Math.round(y1), 3 - Math.round(p * 4), '#ffffff', 0);
      } else if (f.kind === 'bolt') {                                     // a strike on the pole, drawn as the storm's lightning is
        if (p > 0.4 && ((time * 60) | 0) & 1) continue; const P = f.pts;
        for (let k = 2; k < P.length; k += 2) { line(P[k - 2] - camXi, P[k - 1] - camYi, P[k] - camXi, P[k + 1] - camYi, '#c8d8ff', p < 0.3); line(P[k - 2] - camXi, P[k - 1] - camYi, P[k] - camXi, P[k + 1] - camYi, '#ffffff', false); }
      } else if (f.kind === 'arcs') {                                     // a bolt from where the shock was let loose to each tank it reached
        if (p > 0.5 && (tickN & 1)) continue;
        for (let k = 0; k < f.to.length; k++) { const t = f.to[k]; eJag(f.x - camXi, f.y - camYi, t.x - camXi, t.y - 8 - camYi, 5, k & 1 ? '#8ad4ff' : '#c8fbff', p < 0.3); eJag(f.x - camXi, f.y - camYi, t.x - camXi, t.y - 8 - camYi, 3, '#ffffff', false); }
      } else if (f.kind === 'ring') {                                     // the shock bomb's ring of crackle running out
        const x = f.x - camXi, y = f.y - camYi, rr = f.r * Math.min(1, p / 0.35), n = Math.ceil(rr * 3);
        for (let k = 0; k < n; k++) { if (p > 0.5 && (k & 1)) continue; const a = k / n * 6.283, j = R() < 0.3 ? (R() - 0.5) * 4 : 0; cx.fillStyle = EMP_COL[(k + tickN) & 3]; cx.fillRect(Math.round(x + Math.cos(a) * (rr + j)), Math.round(y + Math.sin(a) * (rr + j)), 2, 2); }
        if (p < 0.7) for (let k = 0; k < 5; k++) empArc(x, y, R() * 6.283, rr * (0.4 + R() * 0.6), k & 1 ? '#ffffff' : '#8ad4ff');
      } else if (f.kind === 'jolt' && f.t.alive) {                        // current crawling over a tank that took a shock
        const t = f.t, x = Math.round(t.x) - camXi, y = Math.round(t.y) - camYi, hh = KINDS[t.kind || 0].hh * 2;
        for (let k = 0; k < 3; k++) if (R() < 0.8) empArc(x - 13 + R() * 26, y - 1 - R() * hh, R() * 6.283, 4 + R() * 7, k & 1 ? '#8ad4ff' : '#ffffff');
      }
    }
  }
  function drawRod(Rd) {                                                  // the pole: up out of its canister to the top of the view, a pennant at the tip
    const R = Math.random, x = Math.round(Rd.x) - camXi, by = Math.round(Rd.base) - camYi, full = Rd.base - Rd.top, e = Math.min(1, Rd.t / ROD_UP), h = Math.round(full * (1 - (1 - e) * (1 - e) * (1 - e))), ty = by - h;
    const hot = time - Rd.hitT < 0.3, fl = hot && ((tickN >> 1) & 1);
    if (hot && time - Rd.hitT < 0.18) { cx.fillStyle = '#4a8fe0'; cx.fillRect(x - 3, ty, 7, h); cx.fillStyle = '#c8fbff'; cx.fillRect(x - 2, ty, 5, h); }   // the strike running down it: a glow round the mast
    cx.fillStyle = fl ? '#ffffff' : '#5c6278'; cx.fillRect(x - 1, ty, 1, h);
    cx.fillStyle = fl ? '#c8fbff' : '#c8ccd8'; cx.fillRect(x, ty, 1, h);
    cx.fillStyle = '#3a3e50'; for (let y = by - 24; y > ty; y -= 24) cx.fillRect(x - 1, y, 3, 1);   // the joints of a telescopic mast
    cx.fillStyle = '#141226'; cx.fillRect(x - 3, by - 5, 7, 5); cx.fillStyle = '#6c7494'; cx.fillRect(x - 2, by - 4, 5, 3); cx.fillStyle = (tickN >> 4) & 1 ? '#8ad4ff' : '#2a4a80'; cx.fillRect(x, by - 3, 1, 1);   // the canister at its foot, a blue light blinking
    cx.fillStyle = '#ffffff'; cx.fillRect(x - 1, ty - 2, 2, 2);         // the tip
    if (e > 0.6) {                                                        // the pennant, streaming downwind and flapping
      const d = wind < 0 ? -1 : 1, fl2 = Math.round(Math.sin(time * 9) * 1.2);
      for (let k = 0; k < 10; k++) { const hgt = Math.max(1, Math.round(6 * (1 - k / 10))), yo = k > 4 ? fl2 * (k - 4) / 3 : 0; cx.fillStyle = k < 2 ? '#ffffff' : '#e0524a'; cx.fillRect(x + d * (k + 1), Math.round(ty + 1 + yo), 1, hgt); }
    }
    if (hot) {                                                            // the strike running down the pole and out along the ground
      for (let k = 0; k < 4; k++) { const y = ty + R() * h; empArc(x, y, (R() < 0.5 ? 0 : Math.PI) + (R() - 0.5) * 1.6, 3 + R() * 6, k & 1 ? '#8ad4ff' : '#ffffff'); }
      if (!Rd.tk) for (let k = 0; k < 6; k++) empArc(x, by - 1, (k & 1 ? 0 : Math.PI) + (R() - 0.5) * 0.4, 14 + R() * 24, k & 2 ? '#8ad4ff' : '#ffffff');
      disc(x, by - 2, 4, '#c8fbff', 1);
    }
  }
  function drawNet(N) {                                                   // a strip of mesh: nodes up and down by turns, every one joined to the next two
    const R = Math.random, fade = N.done ? 1 - (time - N.endT) / 0.8 : 1; if (fade <= 0) return;
    cx.globalAlpha = Math.max(0, fade);
    const sx = function (i) { return N.nx[i] - camXi; }, sy = function (i) { return N.ny[i] - camYi + (N.st[i] === 1 ? 0 : (i & 1 ? 3 : -2)); };
    for (let i = 0; i < NET_N; i++) {
      if (N.st[i] === 2) continue;
      for (let j = i + 1; j <= i + 2 && j < NET_N; j++) {
        if (N.st[j] === 2 || Math.abs(N.nx[j] - N.nx[i]) > 20) continue; // gone, or wrapped round the field
        const col = ((i + j + (tickN >> 2)) % 5) === 0 ? '#ffffff' : j === i + 1 ? '#8ad4ff' : '#4a8fe0';
        if (j === i + 1 && R() < 0.08) eJag(sx(i), sy(i), sx(j), sy(j), 2, '#ffffff', false); else line(sx(i), sy(i), sx(j), sy(j), col, false);
      }
    }
    for (let i = 0; i < NET_N; i += 2) { if (N.st[i] === 2) continue; cx.fillStyle = ((i >> 1) + (tickN >> 3)) & 1 ? '#ffffff' : '#c8fbff'; cx.fillRect(Math.round(sx(i)) - 1, Math.round(sy(i)) - 1, 2, 2); }   // the knots
    if (!N.done) for (let k = 0; k < 3; k++) { const i = (R() * NET_N) | 0; if (N.st[i] !== 2 && R() < 0.7) empArc(sx(i), sy(i), R() * 6.283, 4 + R() * 7, k & 1 ? '#ffffff' : '#8ad4ff'); }   // crackling
    cx.globalAlpha = 1;
  }
  // ---------- the frag shell and the sabot ----------
  // FRAG SHELL (w.frag): bursts as a plain shell (burst -> blast), then throws w.frag pieces of shrapnel out over the upper 220 degrees.
  // Each piece is an ordinary shot in `shots` (weapon FR_BIT, drawn as a sliver by 16b-projectiles): it ignores wind, drops at half
  // gravity, is spent after FR_RANGE px (dfStep, 09b-direct-fire), and strikes through dfHit: 6 to a tank (how 1, so reactive armour
  // soaks it), a pock in the ground. A tank the shell itself struck is not hit again by its own shrapnel on the way out.
  // SABOT (w.kin): a dart, launched at w.vk times a shell's speed (shoot, the aim guide and simShot all use it). It does w.dmg to a
  // tank it strikes and nothing else: no blast. Into the ground it punches a narrow hole along its line of flight.
  const FR_BIT = { id: 'shrap', direct: true, pellets: 1, r: 1, dmg: 6 };   // pellets: point defence leaves them alone (12c-shields.js)
  const FR_RANGE = 150, FR_SPREAD = 30, FR_V = 400, FR_FAN = 220, SB_DEEP = 14;   // shrapnel reach (150-180 px), speed; how deep a sabot digs in
  const FS_R = Math.random;                                               // looks only (sparks), so off the shared dice
  // burst() (11-explosions.js), after the blast: the shrapnel goes out from just above where it went off
  function fragBurst(x, y, w, s) {
    const by = s ? cred(s) : blame, n = w.frag; let hit = null;
    for (let i = 0; i < tanks.length; i++) { const t = tanks[i]; if (t.alive && Math.abs(x - t.x) <= 16 && y >= t.y - KINDS[t.kind || 0].hh * 2 - 3 && y <= t.y + 3) hit = t; }   // the tank the shell went off on, if any
    for (let k = 0; k < n && shots.length < 300; k++) {
      const a = (-(FR_FAN - 180) / 2 + FR_FAN * (k + 0.5) / n + (rnd() - 0.5) * 9) * Math.PI / 180, v = FR_V + rnd() * 70;   // evenly round the fan, a little jitter: the lowest skim the ground
      shots.push({ x: x, y: y - 2, vx: DM.cos(a) * v, vy: -DM.sin(a) * v, w: FR_BIT, own: hit || by, by: by, t: hit ? 0 : 0.3, wet: false, kid: true, jet: true, drop: 0.5, range: FR_RANGE + rnd() * FR_SPREAD, run: 0 });   // own + t: the struck tank is left alone for a moment (hitsTank); by: who gets the credit (cred)
    }
    for (let k = 0; k < 10 && sparks.length < 900; k++) { const a = FS_R() * Math.PI, v = 120 + FS_R() * 120; sparks.push({ x: x, y: y - 2, vx: DM.cos(a) * v, vy: -DM.sin(a) * v, life: 0.15 + FS_R() * 0.15, col: k & 1 ? '#ffe27a' : '#ffffff', g: 0.3 }); }
    snd('shrapnel');                                                           // SOUND: frag burst: the bang has a ringing crack, then a spray of shrapnel whizzing off
    snd('flechette');                                                     // SOUND: shrapnel whizz (many small fragments tearing past)
  }
  // burst() (11-explosions.js) for a sabot: what it struck takes the dart; nothing round about is touched
  function sabotHit(x, y, w, s) {
    const vx = s ? s.vx : 0, vy = s ? s.vy : 1, v = Math.sqrt(vx * vx + vy * vy) || 1, ux = vx / v, uy = vy / v;
    let t = s ? hitsTank(s.x, s.y, s) || (s.shHit && s.shHit.alive ? s.shHit : null) : null;
    if (!t) for (let i = 0; i < tanks.length; i++) { const o = tanks[i]; if (o.alive && o.sh && o.sh.kind === 'canopy' && Math.abs(x - o.x) <= 21 && y >= o.y - 37 && y <= o.y - 29) t = o; }   // came down on a canopy
    if (t) {                                                              // metal on metal: a shower of bright sparks thrown back and out
      damage(t, w.dmg, vy > 150 || y < t.y - 22 ? t.y - 40 : t.y, false, 1);
      for (let k = 0; k < 28 && sparks.length < 900; k++) { const a = DM.atan2(-uy, -ux) + (FS_R() - 0.5) * 2.4, sp = 60 + FS_R() * 170; sparks.push({ x: x, y: y, vx: DM.cos(a) * sp, vy: DM.sin(a) * sp - 20, life: 0.2 + FS_R() * 0.35, col: k % 3 === 0 ? '#ffffff' : k % 3 === 1 ? '#ffe27a' : '#fff3c4', g: 0.7 }); }
      light(x, y, 30, 0.12); shake = Math.max(shake, 2.5);
      snd('sabothit');                                                       // SOUND: sabot strike: a sharp crack and a ringing clang of steel on armour
      return;
    }
    const px0 = -uy, py0 = ux;                                            // a narrow hole along the line of flight, two or three across
    for (let d = 0; d <= SB_DEEP; d++) {
      let rock = false;
      for (let q = -1; q <= 1; q++) {
        const px = Math.round(x + ux * d + px0 * q * 0.8), py = Math.round(y + uy * d + py0 * q * 0.8); if (px < 0 || px >= W || py < 0 || py >= H - FLOOR) { if (q === 0) rock = true; continue; }
        const i = py * W + px, c = G[i], m = c & 7; if (m === AIR || m === WATER || m === FIRE) continue;
        if (m === ROCK) { G[i] = ROCK | SCORCH << 3; if (q === 0) rock = true; continue; }   // bedrock stops it, scarred
        G[i] = 0; if (rnd() < 0.1) throwGrain(px, py, LOOSE | (c & 0x38), x + ux * 24, y + uy * 24, 55);   // thrown back out of the hole
      }
      if (rock) break;
    }
    for (let k = 0; k < 12 && sparks.length < 900; k++) sparks.push({ x: x, y: y, vx: -ux * 50 + (FS_R() - 0.5) * 90, vy: -uy * 50 - 20 - FS_R() * 50, life: 0.2 + FS_R() * 0.25, col: k % 3 ? ENV.b.top : '#ffffff', g: 0.9 });
    smoke(x, y - 2, 2, 0.5, -ux * 8, -6);
    snd('thud');                                                          // SOUND: sabot into earth: a hard supersonic crack and a deep thump
  }
  // ---------- explosions and terrain edits ----------
  function throwGrain(x, y, c, cx0, cy0, power, sz) {
    if (grains.length > (SOFT ? 1700 : 700)) return;
    const dx = x - cx0, dy = y - cy0, d = Math.sqrt(dx * dx + dy * dy) || 1, v = power * (0.5 + rnd() * 0.8);
    grains.push({ x: x, y: y, vx: dx / d * v + (rnd() - 0.5) * 30, vy: dy / d * v - 50 - rnd() * 50, c: c, sz: sz || 0 });
  }
  const scaledW = new Map(); let scaledK = 1;
  const DMG_SCALE = { '0.5': 0.75, '1': 1, '2': 1.25, '5': 1.5 };          // WEAPON SCALE setting -> damage multiplier (the menu shows these)
  function scaleW(w) {                                                    // WEAPON SCALE: blast size follows the setting, damage rises far more gently
    const k = +opts.scale || 1; if (k === 1 || !w.r) return w;
    if (k !== scaledK) { scaledW.clear(); scaledK = k; }
    let v = scaledW.get(w); if (!v) { v = Object.create(w); v.r = Math.max(2, Math.round(w.r * k)); if (w.dmg) v.dmg = w.dmg * (DMG_SCALE[k] || (k < 1 ? 0.75 : Math.min(1.5, k))); scaledW.set(w, v); }
    return v;
  }
  function burst(x, y, w, s) {
    x = Math.round(x); y = Math.round(y); w = scaleW(w); if (vol && s) blame = cred(s);   // a volley: whoever's shot this is gets the credit (08b-volley.js)
    shAt(x, y, w, s || null);   // which tank it struck, for the shields (12c-shields.js)
    if (state === 'flight' && hits.length < 80) hits.push(x, y);          // the camera keeps every place a shell came down in view
    if (ENV.b.station && (solid(cell(x, y)) || solid(cell(x, y + 3)) || solid(cell(x - 3, y)) || solid(cell(x + 3, y)))) snd('clink');
    if (w.air2) { airBurst(x, y, w, s); return; }                        // the laser guided bomb's marker (10c-air.js)
    if (w.tracer) { for (let k = 0; k < 6; k++) sparks.push({ x: x, y: y, vx: (vrnd() - 0.5) * 30, vy: -10 - vrnd() * 30, life: 0.4, col: '#fff3c4', g: 0.6 }); snd('ping'); if (s && s.own) { s.own.beacon = { x: x, y: y, spent: false }; light(x, y, 30, 0.4); } return; }
    if (w.call) {                                                         // a marker: something much worse is on its way
      const col = w.call === 'broken' ? '#b06bff' : w.call === 'air' || w.call === 'ac130' ? '#e0524a' : w.call === 'rod' ? '#ffe14f' : '#4ff0ff';
      strikes.push({ kind: w.call, x: clamp(x, 20, W - 20), y: y, dir: s && s.dir ? s.dir : 1, t: 0, own: s ? s.own : null });
      for (let k = 0; k < 16; k++) puff(x + (vrnd() - 0.5) * 6, y - 2, 2 + vrnd() * 2.5, 1.2 + vrnd() * 1.6, (vrnd() - 0.5) * 8, -12 - vrnd() * 10, k * 0.07, col);
      snd('canister'); return;
    }
    if (w.skeet) { sfwLand(x, y, w, s); return; }                        // the cluster bomb: a canister of skeets goes up from here (09c-mirv-cluster)
    if (w.fwk) { fwBurst(x, y, w, s); return; }                          // fireworks: candle balls, shower bomblets, sprays and shock balls, the finale's canister (09d-fireworks.js)
    if (w.dk) { digLand(x, y, w, s); return; }                          // a digging tool: it works on from here (11b-diggers.js)
    if (w.elec) { elecBurst(x, y, w, s); return; }                        // lightning rod, shock net, shock bomb (11d-electric.js)
    if (w.emp) { empBurst(x, y, w, s); return; }                          // a pulse, not a blast: knocks tanks offline (11c-emp-portal.js)
    if (w.portal) { portalBurst(x, y, w, s); return; }                    // opens a portal, or brings one out here (11c-emp-portal.js)
    if (w.evap) { evaporate(x, y, w); return; }                           // the evaporator: water to steam, nothing else touched (10b-water.js)
    if (w.geyser || w.storm) { waterBurst(x, y, w, s); return; }          // a geyser, or a storm opened early by striking something (10b-water.js)
    if (w.kin) { sabotHit(x, y, w, s); return; }                          // a sabot: the dart strikes, no blast (11e-frag-sabot.js)
    blast(x, y, w);
    if (w.frag) fragBurst(x, y, w, s);                                    // a frag shell: shrapnel out of the blast (11e-frag-sabot.js)
    const own = s ? s.own : null, dir = s && s.dir ? s.dir : 1;
    if (w.scatter) { const sp = w.disco ? 1.5 : 1; for (let k = 0; k < w.scatter; k++) shots.push({ x: x, y: y - w.r - 2, vx: (rnd() - 0.5) * 170 * sp, vy: (-70 - rnd() * 95) * (w.disco ? 1.25 : 1), w: w.disco ? DISCO : BOMBLET, own: own, t: 1, kid: true, wet: false, hue: k }); if (!w.disco) snd('split'); }
    if (w.ball) { balls.push({ x: x, y: y - w.r, y0: y - w.r, t: 0, left: w.ball, next: 0, top: 200, own: own }); snd('discoriff'); }
    if (w.hops && s && (s.hop || 0) < w.hops) { shots.push({ x: x, y: y - w.r - 3, vx: dir * 54, vy: -102, w: w, own: own, t: 1, kid: true, wet: false, hop: (s.hop || 0) + 1 }); snd('skip'); }
    if (w.napalm) {
      const r = w.napalm;
      for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) { const px = x + dx, py = y + dy; if (dx * dx + dy * dy > r * r || px < 0 || px >= W || py < 0 || py >= H - FLOOR) continue; if (G[py * W + px] === 0) G[py * W + px] = FIRE | 7 << 3; }
      for (let k = 0; k < 70; k++) throwGrain(x + (rnd() - 0.5) * 6, y - 2 - rnd() * 4, FIRE | 7 << 3, x, y + 8, 75);
      snd('ignite'); fires.push({ x: x, y: y, own: s ? cred(s) : blame }); if (fires.length > 40) fires.shift();   // whose fire it is, for a volley's credit (fireOwner)
    }
  }
  // Nuclear weapons burst in the air. They leave the ground where it is (scorched), and do their work with
  // heat and a pressure wave: a long, bright flash, a slow fireball, a shock ring racing outward, a mushroom cloud.
  function nukeBlast(x, y, w) {
    const r = w.r, big = w.nuke, R = Math.round(r * 1.6), gy = groundAt(x, y);
    for (let dy = -R; dy <= R; dy++) for (let dx = -R; dx <= R; dx++) {
      const px = x + dx, py = y + dy; if (dx * dx + dy * dy > R * R || px < 0 || px >= W || py < 3 || py >= H - FLOOR) continue;
      const i = py * W + px, m = G[i] & 7; if (m !== DIRT && m !== LOOSE && m !== MUD) continue;
      if ((G[i - W] === 0 || G[i - 2 * W] === 0 || G[i - 3 * W] === 0) && rnd() < 0.85) G[i] = (m === MUD ? DIRT : m) | SCORCH << 3;
    }
    booms.push({ x: x, y: y, r: r, t: 0, kind: 'nuke', dur: 1.5 + big * 0.5, big: big });
    if (ENV.b.city) cityNuke(x, y, r, 1.5 + big * 0.5);
    for (let k = 0; k < r * 4; k++) { const a = vrnd() * 6.283, v = 30 + vrnd() * r * 7; ember(x, y, DM.cos(a) * v, DM.sin(a) * v - 20, 0.5 + vrnd() * vrnd() * 2); }
    const stem = Math.max(8, gy - y);
    for (let k = 0; k < 40; k++) smoke(x + (vrnd() - 0.5) * r * 0.3, gy - vrnd() * stem, r * (0.12 + vrnd() * 0.1), 2.4 + vrnd() * 1.8, (vrnd() - 0.5) * 4, -20 - vrnd() * 14, 0.5 + vrnd() * 0.9, true);
    for (let k = 0; k < 50; k++) { const a = vrnd() * 6.283; smoke(x + DM.cos(a) * r * 0.8 * vrnd(), y - r * 0.5 + DM.sin(a) * r * 0.35, r * (0.2 + vrnd() * 0.18), 3 + vrnd() * 2, DM.cos(a) * 14, -13 - vrnd() * 7, 0.9 + vrnd() * 0.7, true); }
    light(x, y, SW * (big >= 2 ? 0.33 : big >= 1 ? 0.25 : 0.17), 1.3 + big * 0.5, 1.5); lights[lights.length - 1].pen = 26;   // lights about a third of the screen at full strength, and soaks deep into the ground
    hurt(x, y, r + 22, w.dmg); shake = Math.max(shake, 8 + big * 4); snd('nuke', big);
    if (navigator.vibrate) try { navigator.vibrate(big >= 1 ? [60, 40, 120] : 40); } catch (e) { /* not allowed */ }
  }
  function blast(x, y, w) {
    const r = w.r; shAt(x, y, w);                                         // a blast with no burst before it (lightning, a mine): energy or not, for the shields
    if (w.nuke) { nukeBlast(x, y, w); return; }
    if (w.fill) {   // dirt and water charges add material instead of taking it away
      for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
        const px = x + dx, py = y + dy; if (dx * dx + dy * dy > r * r || px < 0 || px >= W || py < 0 || py >= H - FLOOR) continue;
        if (G[py * W + px] === 0) G[py * W + px] = w.fill | (w.fill === WATER ? (px + py) & 1 : (rnd() * 5 | 0)) << 3;
      }
      booms.push({ x: x, y: y, r: r, t: 0, kind: w.fill === WATER ? 'water' : 'dirt' }); snd(w.fill === WATER ? 'water' : 'dirt');
      if (w.fill !== WATER) for (let k = 0; k < 8; k++) smoke(x + (vrnd() - 0.5) * r * 2, y + (vrnd() - 0.5) * r, 3 + vrnd() * 3, 0.7 + vrnd() * 0.6, (vrnd() - 0.5) * 20, -6 - vrnd() * 8, 0, false);
      if (w.fill === WATER) splash(x, y, 24);
      shake = Math.max(shake, 2); return;
    }
    if (w.mud) {
      for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
        const px = x + dx, py = y + dy; if (dx * dx + dy * dy > r * r || px < 0 || px >= W || py < 0 || py >= H) continue;
        const i = py * W + px, m = G[i] & 7; if (m === DIRT || m === LOOSE) G[i] = MUD | (rnd() * 4 | 0) << 3;
      }
      booms.push({ x: x, y: y, r: r, t: 0, kind: 'mud' }); snd('mud'); hurt(x, y, r, w.dmg); shake = Math.max(shake, 2); return;
    }
    const r2 = r * r, rr = r + 2, chip = w.rock ? r2 * 0.22 : -1;
    for (let dy = -rr; dy <= rr; dy++) for (let dx = -rr; dx <= rr; dx++) {
      const px = x + dx, py = y + dy, d2 = dx * dx + dy * dy; if (d2 > rr * rr || px < 0 || px >= W || py < 0 || py >= H - FLOOR) continue;
      const i = py * W + px, c = G[i], m = c & 7; if (m === AIR) continue;
      if (d2 > r2) { if ((m === DIRT || m === LOOSE) && rnd() < 0.75) G[i] = JELLO && rnd() < 0.25 ? GOO | (c & 0x38) : m | SCORCH << 3; continue; }   // jello at the crater's edge is marbled with syrup
      if (m === ROCK) { if (d2 < chip) { G[i] = 0; if (rnd() < 0.05) throwGrain(px, py, LOOSE | SCORCH << 3, x, y, r * 6); } else if (rnd() < 0.5) G[i] = ROCK | SCORCH << 3; continue; }
      G[i] = 0;
      if (JELLO && m === DIRT && d2 > r2 * 0.55 && rnd() < 0.4) { G[i] = GOO | (c & 0x38); continue; }   // the shaken jello round the hole runs down into it and pools (10b-water.js)
      if (FIRM && m !== WATER && m !== GOO) {                             // comes away in lumps, with a few crumbs
        const q = rnd();
        if (q < 0.05) throwGrain(px, py, DIRT | (c & 0x38), x, y, 34 + r * 5, 2 + (rnd() * 3 | 0)); else if (q < 0.1) throwGrain(px, py, LOOSE | (c & 0x38), x, y, 30 + r * 5);
        else if (JELLO && q < 0.2) throwGrain(px, py, GOO | (c & 0x38), x, y, 30 + r * 4);   // and jello splashes
      } else if (rnd() < (m === WATER ? 0.5 : SOFT ? 0.5 + SOFT * 0.1 : 0.14)) throwGrain(px, py, m === DIRT ? LOOSE | (c & 0x38) : c, x, y, (30 + r * 5) * (SOFT ? 0.75 : 1));   // sand and dust are thrown, not destroyed
    }
    if (w.dust) {                                                         // an excavator moves earth without a bang
      booms.push({ x: x, y: y, r: r, t: 0, kind: 'dirt' });
      for (let k = 0; k < 22; k++) { const a = vrnd() * 6.283; smoke(x + DM.cos(a) * r * vrnd(), y + DM.sin(a) * r * vrnd(), 3 + vrnd() * 4, 0.8 + vrnd() * 0.9, DM.cos(a) * 22, DM.sin(a) * 12 - 8); }
      snd('dust'); shake = Math.max(shake, 4); return;
    }
    if (w.disco) {                                                        // all colour and noise, and a real blast underneath
      const col = NEON[discoN % NEON.length];
      booms.push({ x: x, y: y, r: r, t: 0, kind: 'disco', col: col, col2: NEON[(discoN + 2) % NEON.length] });
      for (let k = 0; k < 34; k++) { const a = vrnd() * 6.283, v = 40 + vrnd() * 110; sparks.push({ x: x, y: y, vx: DM.cos(a) * v, vy: DM.sin(a) * v - 40, life: 0.4 + vrnd() * 0.8, col: NEON[(discoN + k) % NEON.length], g: 0.8 }); }
      for (let k = 0; k < 5; k++) smoke(x + (vrnd() - 0.5) * r, y - vrnd() * r * 0.5, 2 + vrnd() * 3, 0.8 + vrnd(), (vrnd() - 0.5) * 16, -10);
      light(x, y - r, 70, 0.45); snd('disco', discoN++); hurt(x, y, r, w.dmg); shake = Math.max(shake, 3); return;
    }
    booms.push({ x: x, y: y, r: r, t: 0, kind: 'fire' });
    if (ENV.b.dust || SOFT === 2) for (let k = 0; k < 6 + r; k++) { puff(x + (vrnd() - 0.5) * r * 2.4, y - vrnd() * r, 3 + vrnd() * r * 0.25, 4 + vrnd() * 5, (vrnd() - 0.5) * 30, -4 - vrnd() * 8, vrnd() * 0.3, shadeHex(ENV.b.top, 0.8 + vrnd() * 0.2)); smokes[smokes.length - 1].hang = true; }   // dust that hangs about
    for (let k = 0; k < r * 5; k++) { const a = vrnd() * 6.283, v = (30 + vrnd() * r * 9) * (k % 4 ? 1 : 1.6); ember(x, y, DM.cos(a) * v, DM.sin(a) * v - 40, 0.35 + vrnd() * vrnd() * 1.4); }
    for (let k = 0; k < r * 1.2; k++) {                                   // a rolling cloud, then a plume from the crater
      const a = vrnd() * 6.283, d = vrnd() * r * 0.8;
      smoke(x + DM.cos(a) * d, y + DM.sin(a) * d * 0.7, r * (0.22 + vrnd() * 0.28), 0.9 + vrnd() * 1.3, DM.cos(a) * (10 + vrnd() * 24), DM.sin(a) * 14 - 10 - vrnd() * 14, vrnd() * 0.12, true);
    }
    for (let k = 0; k < r * 0.6; k++) smoke(x + (vrnd() - 0.5) * r, y + r * 0.3 * vrnd(), 2 + vrnd() * r * 0.16, 1.2 + vrnd() * 1.4, (vrnd() - 0.5) * 6, -10 - vrnd() * 10, 0.35 + vrnd() * 1.6);
    { const ly = y - Math.round(r * 0.85) - 2; light(x, ly >= 0 && solid(cell(x, ly)) ? y : ly, Math.min(150, r * 6), 0.55 + r * 0.015);
      const hy = y - Math.round(r * 2.4); if (hy < 0 || !solid(cell(x, hy))) light(x, hy, Math.min(150, r * 6), 0.45 + r * 0.012, 0.8); }   // and from the rising glow above it   // lit from the top of the fireball, so it clears the crater lip
    snd(w.id ? 'boom' : 'death', r);
    hurt(x, y, r, w.dmg); shake = Math.max(shake, Math.min(9, r * 0.4));
    if (navigator.vibrate && r > 12) try { navigator.vibrate(30); } catch (e) { /* not allowed */ }
  }
  function hurt(x, y, r, dmg) {
    if (!dmg) return;
    for (let i = 0; i < mines.length; i++) { const m = mines[i], dx = m.x - x, dy = m.y - y; if (m.fuse < 0 && dx * dx + dy * dy < r * r * 1.7) m.fuse = 0.1 + rnd() * 0.2; }
    for (let i = 0; i < tanks.length; i++) {
      const t = tanks[i]; if (!t.alive) continue;
      const dx = Math.max(Math.abs(x - t.x) - 12, 0), dy = Math.max(Math.abs(y - (t.y - 6)) - 6, 0), d = Math.sqrt(dx * dx + dy * dy), reach = r * 1.45;
      if (d < reach) damage(t, dmg * (1 - d / reach) * (d < 2 ? 1.15 : 1), y, false, shHowAt(t, x, y));
    }
  }
  // srcY: where it came from (a canopy only stops what comes from above). raw: nothing soaks it (a fall).
  // how: 1 the shot itself struck this tank, 2 an energy weapon, 4 a beam; each kind of shield soaks only some of these (shSoak, 12c-shields.js)
  function damage(t, n, srcY, raw, how) {
    n = Math.round(n); if (n <= 0 || !t.alive) return;
    if (!raw && t.sh) { n = shSoak(t, n, srcY, how || 0); if (n <= 0) return; }
    { const k = +opts.hp || 1; if (k !== 1) { const q = n / k, f = Math.floor(q); n = f + (rnd() < q - f ? 1 : 0); if (n <= 0) { t.flash = 0.2; return; } } }   // TANK HEALTH: tougher or weaker tanks take a share of every hit; the odd point is a coin toss so small hits still add up
    const took = Math.min(n, t.hp);
    if (blame) { t.lastHit = blame; if (vol) t.hitN = vol.n; const P = blame.vpot || pot; if (blame !== t && blame.side !== t.side) { if (P && P.by === blame) { P.sum += took * 20; if (P.hit.indexOf(t) < 0) P.hit.push(t); } blame.threat += took / 10; } }   // vpot: the shooter's own pot in a volley
    t.hp = Math.max(0, t.hp - n); t.flash = 0.35; hudDirty = true; snd('hit', n);
    for (let i = 0; i < floats.length; i++) if (floats[i].tank === t && floats[i].t < 0.5) { floats[i].n += n; floats[i].t = Math.min(floats[i].t, 0.15); return; }
    floats.push({ x: t.x, y: t.y - 30, n: n, t: 0, col: t.team.lite, tank: t });
  }
  function splash(x, y, n) { for (let i = 0; i < n; i++) sparks.push({ x: x, y: y, vx: (vrnd() - 0.5) * 70, vy: -30 - vrnd() * 70, life: 0.4 + vrnd() * 0.4, col: i & 1 ? '#bfe6ff' : '#5fa8ec', g: 1 }); }

  function updateGrains() {
    for (let i = grains.length - 1; i >= 0; i--) {
      const g = grains[i]; g.vy += GRAV * DT;
      const n = Math.max(1, Math.ceil(Math.max(Math.abs(g.vx), Math.abs(g.vy)) * DT)); let done = false;
      for (let k = 0; k < n && !done; k++) {
        const nx = g.x + g.vx * DT / n, ny = g.y + g.vy * DT / n, ix = Math.floor(nx), iy = Math.floor(ny);
        if (ix < 0 || ix >= W || iy >= H) { done = true; break; }
        if (iy >= 0 && G[iy * W + ix] !== 0 && !((g.c & 7) !== WATER && (G[iy * W + ix] & 7) === WATER)) {
          let px = Math.floor(g.x), py = Math.floor(g.y);                // land in the last free cell
          for (let u = 0; u < 8 && py >= 0 && G[py * W + px] !== 0; u++) py--;
          if (g.sz) {                                                    // a lump sticks where it lands, corners knocked off
            const z = g.sz, x0 = px - (z >> 1);
            for (let b = 0; b < z; b++) for (let a = 0; a < z; a++) {
              if (z > 2 && (a === 0 || a === z - 1) && (b === 0 || b === z - 1) && ((px + py + a) & 1)) continue;
              const qx = x0 + a, qy = py - b; if (qx >= 0 && qx < W && qy >= 0 && G[qy * W + qx] === 0) G[qy * W + qx] = g.c;
            }
          } else
          if (py >= 0 && px >= 0 && px < W && G[py * W + px] === 0) G[py * W + px] = g.c;
          done = true; break;
        }
        g.x = nx; g.y = ny;
      }
      if (done) grains.splice(i, 1);
    }
  }

  // ---------- buried tanks, and tanks this device may see through cover ----------
  // A tank under dirt is drawn again over the ground as a dimmed ghost with a team-coloured edge (only where it is covered),
  // and a computer player under dirt spends its turn digging out instead of blowing itself up at the muzzle.
  // Only a tank this device may see through cover gets that ghost (seeThru): online its own and its team's; on one device the human
  // whose turn it is (aiming, and its shot under way), in a volley the human setting a shot. Any other tank under dirt is just under dirt,
  // in a smoke screen is not drawn at all (scrHid, 12d-smoke.js), behind a fireworks rack is behind it. A tank that may be seen gets
  // the same ghost and edge over a smoke screen or a rack too (drawSeen, after them). Looks only: nothing here touches the battle.
  function ownSide(t) {                                                   // online: t is this device's tank or on its team (teams off: a side is one tank)
    for (let i = 0; i < players.length; i++) { const p = players[i]; if (!p.cpu && p.seat === NET.me && p.side === t.side) return true; }
    return false;
  }
  function seeThru(t) {
    if (!t || !t.alive) return false;
    if (NET.on) return ownSide(t);
    if (t.cpu || cur < 0 || tanks[cur] !== t) return false;
    if (vol) return state === 'aim' && vol.ph === 'plan' && !volLocked(t);
    return state === 'aim' || state === 'flight' || state === 'settle';
  }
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
  function dirtAt(x, y) { return solid(cell(x, y)); }
  function allAt() { return true; }
  function drawBuried(t) {                                                // after the ground: where it hides the tank, show it through
    if (seeThru(t) && tankCovered(t)) ghost(t, dirtAt);
  }
  // the ghost: the tank at 0.6 over whatever is drawn on it, and its edge (the barrel's too) in its team colour wherever hid(x, y) says it is covered
  function ghost(t, hid) {
    const x = t.x - camXi, y = t.y - camYi, K = KINDS[t.kind || 0], body = bodyCol(t), flip = t.a > 90, dents = Math.min(9, (100 - t.hp) / 10 | 0), spr0 = tankSprite(body, t.kind || 0, flip, t.team), spr = dents > 0 ? battered(spr0, tanks.indexOf(t) + 1, dents, flip) : spr0, sh2 = spr.height;
    if (!buryCv) { buryCv = document.createElement('canvas'); buryCv.width = buryCv.height = 72; buryG = buryCv.getContext('2d'); }
    buryG.clearRect(0, 0, 72, 72); drawBarrel(buryG, 36, 48, K, t.a, body, t.flash > 0, 2); buryG.drawImage(spr, 22, 48 - sh2);   // one flat layer first, so
    cx.globalAlpha = 0.6; cx.drawImage(buryCv, x - 36, y - 48);           // the same pixels over themselves change nothing: the open part of the tank looks as it did
    cx.globalAlpha = 1; cx.fillStyle = t.team.lite;
    const e = buriedEdge(t.kind || 0, flip), ox = t.x - 14, oy = t.y - sh2;
    for (let i = 0; i < e.length; i += 2) if (hid(ox + e[i], oy + e[i + 1])) cx.fillRect(x - 14 + e[i], y - sh2 + e[i + 1], 1, 1);
    const a = t.a * Math.PI / 180, ca = Math.cos(a), sa = Math.sin(a), px = x + (K.px ? (flip ? -K.px : K.px) * 2 : 0), py = y - K.py * 2, len = K.len * 2;
    for (let d = 3; d <= len + 3; d++) for (let q = -3; q <= 3; q++) {      // the barrel's two edges (3 off its line) and its end cap
      if (d <= len ? (q !== -3 && q !== 3) : (d !== len + 3 || q === -3 || q === 3)) continue;
      const ex = Math.round(ca * d + sa * q), ey = Math.round(-sa * d + ca * q);
      if (hid(t.x + (px - x) + ex, t.y + (py - y) + ey)) cx.fillRect(px + ex, py + ey, 1, 1);
    }
  }
  // ---- through smoke and fireworks racks ----
  // drawn after the smoke screens and the racks (16-drawing.js): in smoke the whole edge (the cloud hides all of it), behind a rack
  // the edge wherever the rack's picture is opaque
  function drawSeen() {
    for (let i = 0; i < tanks.length; i++) {
      const t = tanks[i]; if (!t.alive || !seeThru(t)) continue;
      if (screens.length && scrIn(t)) ghost(t, allAt);
      else if (fsRacks.length && rackNear(t)) ghost(t, rackAt);
    }
  }
  function rackNear(t) { for (let i = 0; i < fsRacks.length; i++) { const r = fsRacks[i]; if (Math.abs(r.x - t.x) < 54 && t.y > r.y - 64 && t.y - 40 < r.y) return true; } return false; }
  const rackMask = new Map();                                             // per picture: its alpha, read once (null: not readable, the box is used)
  function rackAlpha(im) {
    if (!im || !im.complete || !im.naturalWidth) return null;
    if (rackMask.has(im)) return rackMask.get(im);
    let m = null;
    try { const c = document.createElement('canvas'); c.width = 72; c.height = 60; const g = c.getContext('2d'); g.drawImage(im, 0, 0); const d = g.getImageData(0, 0, 72, 60).data; m = new Uint8Array(72 * 60); for (let i = 0; i < m.length; i++) m[i] = d[i * 4 + 3] > 40 ? 1 : 0; } catch (e) { m = null; }
    rackMask.set(im, m); return m;
  }
  function rackAt(x, y) {                                                 // the world cell x, y is behind a rack, as drawRacks draws them (09e-fireworks-show.js)
    for (let i = 0; i < fsRacks.length; i++) {
      const r = fsRacks[i], p = Math.min(1, r.t / 0.4), q = p - 1, sc = p < 1 ? Math.max(0.05, 1 + 2.7 * q * q * q + 1.7 * q * q) : 1;
      const lx = Math.floor((x - r.x) * (r.dir < 0 ? -1 : 1)) + 36, ly = Math.floor((y - r.y) / sc) + 60; if (lx < 0 || lx >= 72 || ly < 0 || ly >= 60) continue;
      const im = fsArt ? (r.fire > 0 ? fsArt.fire : fsArt.f[((fsClock * 8) | 0) & 3]) : null, m = rackAlpha(im);
      if (m ? m[ly * 72 + lx] : lx >= 12 && lx <= 70 && ly >= 12) return true;   // no picture yet: the drawn stand's box
    }
    return false;
  }
  // ---- computer players dig out ----
  function muzzleBlocked(t) {                                             // every upward aim meets ground within a short way of the muzzle
    for (let a = 45; a <= 135; a += 15) {
      const c = DM.cos(a * Math.PI / 180), s = DM.sin(a * Math.PI / 180); let hit = false;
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
  // ---------- shields by type, and point defence ----------
  // t.sh = { kind, hp, max, col, flash } as before; each kind takes damage its own way (shSoak, called by damage()):
  //   force    (FORCEFIELD)      soaks blast; a shell that strikes the tank, or a beam, goes straight through. It bends incoming rounds away (shSteer).
  //   reactive (REACTIVE ARMOR)  soaks only what strikes the tank itself; blast from a near miss gets past it. Bricks on the hull.
  //   energy   (ENERGY SHIELD)   energy weapons are stopped at the dome and soaked at full strength; anything else at half (each point costs 2).
  //   spring, canopy             unchanged (springy: bounces shells in 09-shots; canopy: one hit from above).
  // How a hit came in (damage()'s `how`): 1 the shot itself struck this tank (or its dome), 2 an energy weapon, 4 a beam (no projectile).
  // A blast learns it from the burst that made it: burst()/blast() call shAt, hurt() asks shHowAt for each tank it reaches.
  // t.pd = { left, pre } : point defence (POINT DEFENSE item), armed until the tank's own next turn (pre: armed in the utility phase
  // before the round, until the turn after its first); shoots at shells coming in (pdStep).
  const SH_DOME = 24, SH_FR = 44, SH_FCAP = 0.2618, SH_FK = 4.5, SH_FCOST = 3;   // dome radius; forcefield reach, most it turns a round (15 degrees), turn rate rad/s, hp per round it turns
  const PD_R = 75, PD_MIN = 20, PD_P = 0.75;                            // point defence: reach, too close to stop, chance per try
  const SH_RND = Math.random;                                            // looks only (sparks, tracer scatter), so off the shared dice
  const SHC = { k: -1, x: 0, y: 0, hit: null, e: false };               // the burst being dealt out right now: where, which tank it struck, energy or not
  const RA_PLATES = [[-12, -6], [12, -6], [0, -6], [-6, -10], [6, -10], [-6, -6], [6, -6], [0, -10]];   // reactive bricks: x, y of each (5x3) off the tank's foot, in the order they come off last to first
  let pdFx = [], shHexC = null;                                          // point-defence tracers on screen; the energy dome's hex pattern

  // burst() and blast() say what is going off where; s: the shot (undefined from blast: keep what burst said if it is the same burst)
  function shAt(x, y, w, s) {
    if (s === undefined && SHC.k === tickN && SHC.x === x && SHC.y === y) { if (w && w.energy) SHC.e = true; return; }
    SHC.k = tickN; SHC.x = x; SHC.y = y; SHC.e = !!(w && w.energy);
    SHC.hit = s && typeof s === 'object' && s.x !== undefined ? (s.shHit && s.shHit.alive ? s.shHit : hitsTank(s.x, s.y, s)) : null;
  }
  function shHowAt(t, x, y) { return SHC.k === tickN && SHC.x === x && SHC.y === y ? (SHC.hit === t ? 1 : 0) | (SHC.e ? 2 : 0) : 0; }
  function shAng(t) { return SHC.k === tickN ? DM.atan2(SHC.y - (t.y - 8), SHC.x - t.x) : -Math.PI / 2; }   // where on the shield the blast came from

  // damage() hands over what reaches a shielded tank; returns what is left for the tank
  function shSoak(t, n, srcY, how) {
    const S = t.sh, k = S.kind; let a;
    if (k === 'canopy') { if (srcY === undefined || srcY >= t.y - 16) return n; a = n; S.hp = 0; }   // takes one hit from above whole, and is gone
    else if (k === 'force') { if (how & 5) return n; a = Math.min(n, S.hp); S.hp -= a; S.rt = time; S.ra = shAng(t); snd('forcefield'); }   // SOUND: forcefield soaking a blast (a soft wobbling whomp)
    else if (k === 'reactive') {                                         // plates blow off outward and take the hit with them
      if (!(how & 1)) return n;
      a = Math.min(n, S.hp); const before = Math.ceil(RA_PLATES.length * S.hp / S.max); S.hp -= a;
      const gone = before - Math.max(0, Math.ceil(RA_PLATES.length * S.hp / S.max)), ang = shAng(t);
      if (gone <= 0) { snd('clink'); S.flash = 0.3; hudDirty = true; return n - a; }   // a scratch: nothing came off (minigun rounds, say)
      for (let k2 = 0; k2 < gone * 4 && sparks.length < 900; k2++) { const sp = 50 + SH_RND() * 90, aa = ang + (SH_RND() - 0.5) * 1.6; sparks.push({ x: t.x + DM.cos(ang) * 10, y: t.y - 8 + DM.sin(ang) * 5, vx: DM.cos(aa) * sp, vy: DM.sin(aa) * sp - 40, life: 0.5 + SH_RND() * 0.4, col: k2 & 1 ? '#9a9670' : '#5c5a40', g: 1 }); }
      smoke(t.x + DM.cos(ang) * 10, t.y - 10, 3, 0.6, DM.cos(ang) * 10, -8); light(t.x, t.y - 10, 30, 0.12);
      snd('armor');                                                    // SOUND: reactive armour going off (a sharp metallic bang, smaller than a shell)
    } else if (k === 'energy') {
      if (how & 2) a = Math.min(n, S.hp); else a = Math.min(n, Math.ceil(S.hp / 2));
      S.hp -= how & 2 ? a : a * 2; S.ft = time; if (SHC.k === tickN && !(how & 4)) S.ha = shAng(t); else if (S.ha === undefined) S.ha = -Math.PI / 2;   // a beam or a bolt at the dome already said where
      snd('shieldzap');                                                     // SOUND: energy shield taking a hit (an electric crackle-zap on the dome)
    } else { a = Math.min(n, S.hp); S.hp -= a; snd('ping'); }           // springy, or an old kind from someone on an older copy
    S.flash = 0.3; hudDirty = true;
    if (S.hp <= 0) shBreak(t);
    return n - a;
  }
  function shBreak(t) {
    const S = t.sh; if (!S) return; t.sh = null; hudDirty = true; snd('steam');
    const col = S.kind === 'reactive' ? '#9a9670' : S.kind === 'energy' ? '#ffce5c' : '#bfe6ff';
    for (let k = 0; k < 14; k++) sparks.push({ x: t.x + (vrnd() - 0.5) * 40, y: t.y - 12 - vrnd() * 20, vx: (vrnd() - 0.5) * 80, vy: -20 - vrnd() * 60, life: 0.4 + vrnd() * 0.4, col: col, g: 0.8 });
  }
  function shRaise(t) { snd('arm'); if (t.sh && t.sh.kind === 'energy') snd('ioncharge'); }   // SOUND: energy shield coming up (a rising hum)

  // stepShot, once a tick before the shot moves: a forcefield pushes a round that comes near it off sideways, away from the tank, a
  // little at a time and never more than about 10 degrees in all. One aimed dead at the middle is not pushed at all, and still hits.
  function shSteer(s) {
    if ((s.ff || 0) >= SH_FCAP) return;
    for (let q = 0; q < tanks.length; q++) {
      const o = tanks[q]; if (!o.alive || !o.sh || o.sh.kind !== 'force' || o === s.own) continue;
      const rx = s.x - o.x, ry = s.y - (o.y - 8), d2 = rx * rx + ry * ry; if (d2 > SH_FR * SH_FR) continue;
      const v = Math.sqrt(s.vx * s.vx + s.vy * s.vy); if (v < 30) continue;
      const ux = s.vx / v, uy = s.vy / v, al = rx * ux + ry * uy, px = rx - al * ux, py = ry - al * uy, b = Math.sqrt(px * px + py * py);
      if (b < 1.5 || (al > 0 && d2 > SH_DOME * SH_DOME)) continue;      // dead on: nothing to push it by; already past and going away: let it go
      const turn = Math.min(SH_FK * Math.min(1, b / 6) * DT, SH_FCAP - (s.ff || 0));
      s.vx += px / b * v * turn; s.vy += py / b * v * turn;              // a nudge square to its path, away from the middle...
      const v2 = Math.sqrt(s.vx * s.vx + s.vy * s.vy); s.vx *= v / v2; s.vy *= v / v2;   // ...at the same speed
      s.ff = (s.ff || 0) + turn;
      if (s.ffo !== o) {                                                 // the first push: a ripple where it met the field, and it costs the field a little
        s.ffo = o; const S = o.sh; S.hp -= SH_FCOST; S.rt = time; S.ra = DM.atan2(ry, rx); S.flash = 0.15; hudDirty = true;
        snd('forcefield');                                                   // SOUND: forcefield deflection (a deep magnetic whomp)
        for (let k = 0; k < 4 && sparks.length < 900; k++) sparks.push({ x: s.x, y: s.y, vx: px / b * 40 + (SH_RND() - 0.5) * 30, vy: py / b * 40 + (SH_RND() - 0.5) * 30, life: 0.25, col: '#bfe6ff', g: 0 });
        if (S.hp <= 0) shBreak(o);
      }
      return;
    }
  }
  // stepShot, each sub-step: an energy weapon's shot stops at an energy dome (it then bursts there, and the burst knows it struck that tank)
  function shStop(o, s, nx, ny) {
    if (!s.w || !s.w.energy) return false;
    const ex = nx - o.x, ey = ny - (o.y - 8); if (ex * ex + ey * ey > SH_DOME * SH_DOME || ex * s.vx + ey * s.vy >= 0) return false;
    s.shHit = o; s.x = nx; s.y = ny; o.sh.ha = DM.atan2(ey, ex); o.sh.ft = time; return true;
  }
  // beams (the lance, the mini ion gun): the energy dome at (x, y) that stops them, if any
  function shDomeAt(x, y, own) {
    for (let q = 0; q < tanks.length; q++) {
      const o = tanks[q]; if (o === own || !o.alive || !o.sh || o.sh.kind !== 'energy') continue;
      const ex = x - o.x, ey = y - (o.y - 8); if (ey < 9 && ex * ex + ey * ey <= SH_DOME * SH_DOME) return o;
    }
    return null;
  }
  function shBeam(o, n, x, y) {                                          // a beam playing on a dome: n damage (fractions add up)
    if (!o.sh) return; o.sh.ha = DM.atan2(y - (o.y - 8), x - o.x); o.sh.ft = time;
    o.shAcc = (o.shAcc || 0) + n; if (o.shAcc >= 1) { const k = o.shAcc | 0; o.shAcc -= k; damage(o, k, undefined, false, 6); }
    if (sparks.length < 900 && SH_RND() < 0.5) sparks.push({ x: x, y: y, vx: (SH_RND() - 0.5) * 80, vy: -30 - SH_RND() * 40, life: 0.25, col: SH_RND() < 0.5 ? '#ffce5c' : '#ffffff', g: 0.5 });
  }

  // ---- point defence ----
  function pdArm(t, it) { if (t.pd && !NET.ghost) return false; t.pd = { left: it.pd, pre: state === 'util' }; snd('arm'); return true; }   // SOUND: point defence arming (a turret whirring up). pre: armed before the round, so it outlasts the tank's first turn (beginTurn)
  function pdSpot(o) { return { x: o.x + (o.a > 90 ? 7 : -7), y: o.y - KINDS[o.kind || 0].rows.length - 2 }; }
  // updateShots, each tick: every armed tank looks for the nearest shell coming at it and gives it one burst (a 75% chance)
  function pdStep() {
    if (pdFx.length > 24) pdFx.splice(0, pdFx.length - 24);
    for (let q = 0; q < tanks.length; q++) {
      const o = tanks[q]; if (!o.alive || !o.pd) continue;
      if (o.pd.cd > 0) { o.pd.cd -= DT; continue; }
      const cy = o.y - 8; let best = -1, bd = PD_R * PD_R;
      for (let i = 0; i < shots.length; i++) {
        const s = shots[i], w = s.w; if (s.pdTried || s.roll || s.dig || !w || w.bolt || w.pellets || w.tracer || w.call) continue;   // not bolts or pellets (too many, too quick), nor a tracer or a smoke marker (no harm in them)
        if (s.own && (s.own === o || s.own.side === o.side)) continue;   // never its own side's
        const dx = s.x - o.x, dy = s.y - cy, d2 = dx * dx + dy * dy;
        if (d2 >= bd || d2 < PD_MIN * PD_MIN || dx * s.vx + dy * s.vy >= 0) continue;   // out of reach, too close, or not coming this way
        best = i; bd = d2;
      }
      if (best < 0) continue;
      const s = shots[best], m = pdSpot(o), kill = rnd() < PD_P; s.pdTried = true; o.pd.left--; o.pd.cd = 0.05; o.pd.a = DM.atan2(s.y - m.y, s.x - m.x);
      pdFx.push({ o: o, x0: m.x, y0: m.y, x1: s.x + (kill ? 0 : (SH_RND() - 0.5) * 18), y1: s.y + (kill ? 0 : (SH_RND() - 0.5) * 18), t: time });
      snd('gun');                                                        // SOUND: point-defence burst (a short ripping minigun brrt)
      light(m.x, m.y, 14, 0.06);
      if (kill) {                                                        // gone in the air: a puff of flak and some bits, and no harm done
        shots.splice(best, 1); if (state === 'flight' && hits.length < 80) hits.push(Math.round(s.x), Math.round(s.y));
        puff(s.x, s.y, 3 + SH_RND() * 2, 0.7 + SH_RND() * 0.4, s.vx * 0.04, -6, 0, '#4e4660'); light(s.x, s.y, 20, 0.1);
        for (let k = 0; k < 8 && sparks.length < 900; k++) sparks.push({ x: s.x, y: s.y, vx: s.vx * 0.15 + (SH_RND() - 0.5) * 90, vy: s.vy * 0.15 + (SH_RND() - 0.5) * 90, life: 0.3 + SH_RND() * 0.3, col: k & 1 ? '#ffe27a' : '#8a88a0', g: 0.8 });
      }
      if (o.pd.left <= 0) { o.pd = null; hudDirty = true; }
    }
  }

  // ---- drawing (drawTank calls this; x, y: the tank's foot on screen, h: its sprite height) ----
  function shHex() {                                                     // the energy dome's honeycomb, cut to the dome, made once
    if (shHexC) return shHexC;
    const c = document.createElement('canvas'); c.width = 53; c.height = 35; const g = c.getContext('2d');
    for (let j = -1; j < 8; j++) for (let i = -1; i < 9; i++) {
      const hx = i * 7 + (j & 1 ? 3.5 : 0), hy = j * 6 + 1;
      for (let k = 0; k < 3; k++) { const a0 = (30 + k * 60) * Math.PI / 180, a1 = (90 + k * 60) * Math.PI / 180; line(hx + Math.cos(a0) * 4, hy + Math.sin(a0) * 4, hx + Math.cos(a1) * 4, hy + Math.sin(a1) * 4, '#ffce5c', false, g); }
    }
    g.globalCompositeOperation = 'destination-in'; g.beginPath(); g.arc(26, 26, 23, 0, 6.2832); g.fill();
    return (shHexC = c);
  }
  function shDraw(t, x, y, h) {
    const S = t.sh;
    if (S) {
      const q = clamp(S.hp / S.max, 0, 1), fl = S.flash > 0;
      if (S.kind === 'canopy') { cx.fillStyle = fl ? '#ffffff' : S.col; cx.fillRect(x - 22, y - 36, 45, 4); cx.fillStyle = '#565c78'; cx.fillRect(x - 22, y - 32, 2, 32); cx.fillRect(x + 21, y - 32, 2, 32); cx.fillRect(x - 22, y - 32, 45 * q | 0, 2); }
      else if (S.kind === 'force') {                                    // a faint shimmer of a bubble, rippling where something met it
        for (let i = 0; i <= 80; i++) {
          if (((i * 7) % 10) / 10 > q + 0.12) continue;
          const sh = Math.sin(time * 4 + i * 0.5) + Math.sin(time * 2.3 - i * 0.23); if (sh < -0.5 && !fl) continue;   // bands of shimmer running round it
          const a = -0.3 + i / 80 * (Math.PI + 0.6); cx.fillStyle = fl ? '#ffffff' : sh > 1.2 ? 'rgba(225,248,255,.85)' : sh > 0.3 ? 'rgba(138,212,255,.55)' : 'rgba(138,212,255,.28)';
          cx.fillRect(Math.round(x + Math.cos(a) * 26), Math.round(y - 8 - Math.sin(a) * 26), 1, 1);
          if (sh > 1.2 && (i & 1)) { cx.fillStyle = 'rgba(138,212,255,.2)'; cx.fillRect(Math.round(x + Math.cos(a) * 24), Math.round(y - 8 - Math.sin(a) * 24), 1, 1); }
        }
        const age = time - (S.rt || -9);
        if (age >= 0 && age < 0.45) { const r = 26 + age * 22, f = 1 - age / 0.45; cx.fillStyle = 'rgba(200,240,255,' + f.toFixed(2) + ')'; for (let k = -8; k <= 8; k++) { const a = S.ra + k * (0.05 + age * 0.12); cx.fillRect(Math.round(x + Math.cos(a) * r), Math.round(y - 8 + Math.sin(a) * r), 2, 1); } }
      } else if (S.kind === 'reactive') {                               // bricks bolted on the hull, fewer as they go off
        const n = Math.ceil(RA_PLATES.length * q);
        for (let i = 0; i < n; i++) { const p = RA_PLATES[i], bx = x + p[0] - 2, by = y + p[1] - 1; cx.fillStyle = '#26241a'; cx.fillRect(bx - 1, by - 1, 7, 5); cx.fillStyle = fl ? '#ffffff' : '#9a9670'; cx.fillRect(bx, by, 5, 3); cx.fillStyle = fl ? '#ffffff' : '#cdc9a0'; cx.fillRect(bx, by, 5, 1); cx.fillStyle = '#5c5a40'; cx.fillRect(bx + 4, by + 1, 1, 2); cx.fillStyle = '#26241a'; cx.fillRect(bx + 2, by + 1, 1, 1); }   // a bolt in each
      } else if (S.kind === 'energy') {                                 // a honeycomb dome that hums, and flares where it is struck
        cx.globalAlpha = (0.25 + 0.45 * q) * (0.8 + 0.2 * Math.sin(time * 4)); cx.drawImage(shHex(), x - 26, y - 34); cx.globalAlpha = 1;
        cx.fillStyle = fl ? '#ffffff' : S.col;
        for (let i = 0; i <= 64; i++) { if (((i * 7) % 10) / 10 > q + 0.12) continue; const a = -0.34 + i / 64 * (Math.PI + 0.68); cx.fillRect(Math.round(x + Math.cos(a) * 24), Math.round(y - 8 - Math.sin(a) * 24), 1, 1); }
        const age = time - (S.ft || -9);
        if (age >= 0 && age < 0.35 && S.ha !== undefined) { const f = 1 - age / 0.35; for (let k = -7; k <= 7; k++) { const a = S.ha + k * 0.07, r = 24 - (Math.abs(k) < 3 ? 1 : 0); cx.fillStyle = Math.abs(k) < 3 + f * 3 ? '#ffffff' : '#ffce5c'; if (Math.abs(k) < 2 + f * 6) cx.fillRect(Math.round(x + Math.cos(a) * r) - 1, Math.round(y - 8 + Math.sin(a) * r) - 1, 2, 2); } }
      } else { cx.fillStyle = fl ? '#ffffff' : S.col; for (let i = 0; i <= 64; i++) { if (((i * 7) % 10) / 10 > q + 0.12) continue; const a = i / 64 * Math.PI, c = Math.cos(a), sn = Math.sin(a); cx.fillRect(Math.round(x + c * 24), Math.round(y - 8 - sn * 24), 2, 2); if (S.kind === 'spring' && (i & 1)) cx.fillRect(Math.round(x + c * 27), Math.round(y - 8 - sn * 27), 2, 2); } }
    }
    if (t.pd) {                                                          // a little twin-gun turret on the hull, looking where it last fired
      const tx = x + (t.a > 90 ? 7 : -7), ty = y - h - 2, a = t.pd.a === undefined ? -Math.PI / 2 : t.pd.a;
      line(tx, ty, tx + Math.cos(a) * 5, ty + Math.sin(a) * 5, '#2a2838'); line(tx + 1, ty, tx + 1 + Math.cos(a) * 5, ty + Math.sin(a) * 5, '#2a2838');
      cx.fillStyle = '#141226'; cx.fillRect(tx - 3, ty - 1, 7, 4); cx.fillStyle = '#6c7494'; cx.fillRect(tx - 2, ty, 5, 2); cx.fillStyle = (tickN >> 4) & 1 ? '#ff9a3c' : '#7a3a20'; cx.fillRect(tx + 2, ty, 1, 1);
    }
    for (let i = 0; i < pdFx.length; i++) {                              // its tracers, for a moment
      const f = pdFx[i]; if (f.o !== t || time - f.t > 0.12 || time < f.t) continue;
      line(f.x0 - camXi, f.y0 - camYi, f.x1 - camXi, f.y1 - camYi, time - f.t < 0.06 ? '#fff3c4' : '#ff9a3c');
    }
  }
  // ---------- POP SMOKE: a smoke screen that hides whatever is in it, for the rest of the round ----------
  // useItem (13-computer-players.js) calls scrPop: a canister goes off where the tank stands and grey smoke rolls out over SCR_GROW s
  // to SCR_HW px each side, SCR_H tall, hugging the ground as it lay then (c.b: the ground every SCR_STEP px). It stays put till the
  // round ends: wind only makes it billow and lean, a blast in it does not clear it. Up to SCR_MAX at once.
  // A tank whose body is in one (scrIn) is not drawn at all, nor its barrel, shield, damage, health bar, ready tick or damage numbers
  // (scrHid, used by 16-drawing.js and volMarks); the turn marker sits over the middle of the cloud instead, and it has no aim guide
  // (another's guide shows only outside smoke). Except on a device that may see it through cover (seeThru, 12b-buried.js): there it
  // is drawn as usual, with a ghost and edge over the cloud (drawSeen), and its marker and aim guide are on the tank itself.
  // The computer aims at a random point across the cloud, rolled again each turn (scrAim, plan()).
  // Each cloud is painted once into four small canvases (four steps of billowing), and again only when the wind changes much.
  // screens: [{ x, y, t, own, b }] is kept in the online snapshot (scrSnap / scrLoad, 21-online-play.js).
  const SCR_HW = 60, SCR_H = 34, SCR_MAX = 8, SCR_GROW = 1, SCR_STEP = 4, SCR_N = SCR_HW * 2 / SCR_STEP + 1;   // half width, height, most at once, seconds to spread, ground sampled every 4 px
  const SCR_COL = [0xffd3cfca, 0xffa8a09a, 0xff857b73, 0xffbdb6b0];   // light, mid, shadow, the dithered rim (ABGR for the pixel buffer): #cacfd3 #9aa0a8 #737b85 #b0b6bd
  const SCR_R = Math.random;                                              // looks only (puffs, billow shapes), so off the shared dice
  const screens = [];
  function scrK(c) { const p = Math.min(1, c.t / SCR_GROW); return 1 - (1 - p) * (1 - p); }   // how far it has spread, 0..1 (fast at first, then easing out)
  function scrBase(c, x) { const f = clamp((x - c.x + SCR_HW) / SCR_STEP, 0, SCR_N - 1), i = Math.min(SCR_N - 2, f | 0), q = f - i; return c.b[i] * (1 - q) + c.b[i + 1] * q; }   // the cloud's foot at x
  // the cloud a tank's body is in (geometry only, the same on every screen), or null
  function scrIn(t) {
    for (let i = 0; i < screens.length; i++) {
      const c = screens[i], hw = SCR_HW * scrK(c); if (Math.abs(t.x - c.x) > hw - 12) continue;
      const b = scrBase(c, t.x), mid = t.y - 8; if (mid >= b - SCR_H + 6 && mid <= b + 6) return c;
    }
    return null;
  }
  function scrHid(t) { return screens.length > 0 && !!scrIn(t) && !seeThru(t); }   // not to be drawn, or shown in any way, here
  function scrAt(x, y) {                                                  // a point in a cloud, rim and all (aim guide dots)
    for (let i = 0; i < screens.length; i++) { const c = screens[i], hw = SCR_HW * scrK(c); if (Math.abs(x - c.x) > hw) continue; const b = scrBase(c, x); if (y >= b - SCR_H - 8 && y <= b + 6) return true; }
    return false;
  }
  function scrMarkX(t) { const c = screens.length && !seeThru(t) ? scrIn(t) : null; return c ? c.x : t.x; }   // the turn marker (and the camera, and speech): over the cloud, not over the tank in it
  function scrAim(foe) {                                                  // plan(): where a computer thinks foe is; a point somewhere across the cloud if it cannot be seen
    const c = screens.length ? scrIn(foe) : null; if (!c) return foe;
    const hw = SCR_HW * scrK(c) - 8; return { x: clamp(c.x + (rnd() * 2 - 1) * hw, 0, W - 1), y: foe.y, kind: foe.kind, side: foe.side, alive: true };
  }
  function scrCan(t) { return screens.length < SCR_MAX; }                // the picker: POP SMOKE can be used
  function scrPop(t) {                                                    // useItem: false if there are too many already
    if (screens.length >= SCR_MAX && !NET.ghost) return false;
    if (screens.length >= SCR_MAX) screens.shift();                       // played back from the tank that popped it: it did happen there
    const x = Math.round(t.x), y = Math.round(t.y), b = [];
    for (let i = 0; i < SCR_N; i++) { const sx = x - SCR_HW + i * SCR_STEP; b.push(sx < 0 || sx >= W ? y : clamp(groundAt(sx, y - 30), y - 24, y + 24)); }   // the ground under it as it lies now
    screens.push(scrMake(x, y, 0, t, b));
    snd('smokepop');                                                      // SOUND: smoke canister pop (a hollow thunk), then...
    snd('steam');                                                         // SOUND: ...a long hiss of smoke pouring out (about 1 s)
    for (let k = 0; k < 8 && sparks.length < 900; k++) sparks.push({ x: x, y: y - 12, vx: (SCR_R() - 0.5) * 60, vy: -40 - SCR_R() * 40, life: 0.3 + SCR_R() * 0.2, col: k & 1 ? '#ffe27a' : '#c8ccd8', g: 0.8 });
    for (let k = 0; k < 6; k++) puff(x + (SCR_R() - 0.5) * 8, y - 10, 3 + SCR_R() * 2, 0.8 + SCR_R() * 0.5, (SCR_R() - 0.5) * 20, -14 - SCR_R() * 10, k * 0.05, '#c4c8ce');
    hudDirty = true; return true;
  }
  function scrMake(x, y, t, own, b) {
    const c = { x: x, y: y, t: t, own: own, b: b, fr: [], wb: null, ph: (x * 7) & 3 };
    let lo = 1e9, hi = -1e9; for (let i = 0; i < b.length; i++) { lo = Math.min(lo, b[i]); hi = Math.max(hi, b[i]); }
    c.left = x - SCR_HW - 8; c.top = Math.round(lo) - SCR_H - 10; c.cw = SCR_HW * 2 + 17; c.ch = Math.round(hi) - c.top + 8;
    const r = rngOf(x * 131 + y * 7 + 1); c.bl = [];                      // the billows: three rows, smaller and fewer toward the ends
    for (let i = -SCR_HW; i <= SCR_HW; i += 5) {
      const e = Math.abs(i) / SCR_HW, thin = e > 0.72 ? (e - 0.72) / 0.28 : 0, gx = x + i, base = scrBase(c, gx);
      for (let j = 0; j < 3; j++) {
        if (j === 2 && (thin > 0.85 || r() < 0.2)) continue;               // the top row is broken: a lumpy skyline
        const rad = (j === 2 ? 6.5 + r() * 3.5 : 9) - thin * 4 + (r() - 0.5) * 2.4, yy = base - 6 - j * 10 - r() * (j === 2 ? 6 : 2.5);
        c.bl.push({ x: gx - c.left + (r() - 0.5) * 3, y: yy - c.top, r: Math.max(3, rad), j: j, s: r() * 6.283 });
      }
    }
    c.bl.sort(function (a, b) { return b.y - a.y; });                    // painted from the bottom up, so each billow's shadow falls on the ones below
    for (let k = 0; k < 4; k++) { const cv = document.createElement('canvas'); cv.width = c.cw; cv.height = c.ch; c.fr.push(cv); }
    c.im = c.fr[0].getContext('2d').createImageData(c.cw, c.ch); c.px = new Uint32Array(c.im.data.buffer);
    return c;
  }
  function scrPaint(c, wb) {                                              // the four frames, leaning with the wind (only when it changes)
    c.wb = wb; const w = c.cw, h = c.ch, px = c.px, lean = wb * 1.2;
    for (let k = 0; k < 4; k++) {
      px.fill(0); const ph = k * Math.PI / 2;
      for (let pass = 0; pass < 2; pass++) for (let n = 0; n < c.bl.length; n++) {   // pass 0: the billows, bottom row first so the upper ones shade the lower; pass 1: a dithered rim round the lot
        const B = c.bl[n], bx = B.x + Math.sin(ph + B.s) * 1.3 + lean * B.j, by = B.y + Math.cos(ph + B.s * 1.3) * 1.1, r = B.r, R = pass ? r + 3 : r;
        const x0 = Math.max(0, Math.floor(bx - R)), x1 = Math.min(w - 1, Math.ceil(bx + R)), y0 = Math.max(0, Math.floor(by - R)), y1 = Math.min(h - 1, Math.ceil(by + R));
        for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
          const dx = x - bx, dy = y - by, d2 = dx * dx + dy * dy, i = y * w + x;
          if (!pass) { if (d2 > r * r) continue; const lx = dx + r * 0.25, ly = dy + r * 0.3, sy = dy + r * 0.35; px[i] = SCR_COL[lx * lx + ly * ly < r * r * 0.38 ? 0 : dy > 0 && dx * dx + sy * sy > r * r ? 2 : 1]; continue; }   // a round highlight up and to the left, a crescent of shadow underneath
          if (px[i] || d2 > R * R || ((x + y) & 1)) continue;
          if (d2 > (r + 1.5) * (r + 1.5) && ((x + 2 * y) & 3) !== 0) continue;   // sparser toward the outside
          px[i] = SCR_COL[3];
        }
      }
      c.fr[k].getContext('2d').putImageData(c.im, 0, 0);
    }
  }
  // step(), every tick: the spread, and a little rolling smoke at its edges while it spreads
  function scrStep() {
    for (let i = 0; i < screens.length; i++) {
      const c = screens[i]; if (c.t >= SCR_GROW + 1) continue; c.t += DT;
      if (c.t < SCR_GROW && (tickN & 3) === 0) { const hw = SCR_HW * scrK(c); for (let sd = -1; sd <= 1; sd += 2) puff(c.x + sd * hw, scrBase(c, c.x + sd * hw) - 6 - SCR_R() * 16, 4 + SCR_R() * 3, 0.5 + SCR_R() * 0.4, sd * 18, -4, 0, '#b0b6bd'); }
    }
  }
  // draw(), over the shots and blasts: the clouds, as drawn
  function scrDraw() {
    const wb = Math.round(clamp(wind, -10, 10) / 3), f = (time * 4) | 0;
    for (let i = 0; i < screens.length; i++) {
      const c = screens[i]; if (c.wb !== wb) scrPaint(c, wb);
      const k = scrK(c); if (k <= 0.02) continue;
      const dw = Math.max(1, Math.round(c.cw * k)), dl = Math.round(c.x - (c.x - c.left) * k) - camXi;
      cx.drawImage(c.fr[(f + c.ph) & 3], 0, 0, c.cw, c.ch, dl, c.top - camYi, dw, c.ch);
    }
  }
  // the online snapshot (21-online-play.js)
  function scrSnap() { return screens.map(function (c) { return { x: c.x, y: c.y, t: Math.min(c.t, SCR_GROW + 1), own: c.own ? c.own.id : -1, b: c.b.map(Math.round) }; }); }
  function scrLoad(list) {
    const old = screens.splice(0, screens.length); if (!Array.isArray(list)) return;
    list.forEach(function (d) {
      let c = null; for (let i = 0; i < old.length; i++) if (old[i].x === d.x && old[i].y === d.y) { c = old[i]; old.splice(i, 1); break; }   // one already on this screen: keep its frames
      if (!c) c = scrMake(d.x, d.y, d.t, volById(d.own), d.b);
      c.t = Math.max(c.t, d.t); screens.push(c);
    });
  }
  // ---------- tanks ----------
  function support(t) { let n = 0; for (let x = t.x - 8; x <= t.x + 8; x++) if (solid(cell(x, t.y))) n++; return n; }
  function updateTanks() {
    let falling = false;
    for (let i = 0; i < tanks.length; i++) {
      const t = tanks[i]; if (!t.alive) continue;
      if (t.hp < 70) {                                                    // damage shows on the tank itself: smoke, then sparks, then fire. Looks only, so off the shared dice
        const R = vrnd, bad = t.hp < 25, mid = t.hp < 45;
        if (R() < (bad ? 9 : mid ? 4 : 1.5) * DT) smoke(t.x + (R() - 0.5) * 16, t.y - 10 - R() * 8, 2 + R() * (bad ? 3.5 : 2.5), 0.8 + R() * 0.9, wind * 0.6 + (R() - 0.5) * 6, -12 - R() * 12, 0, bad && R() < 0.6);
        if (mid && R() < (bad ? 5 : 2) * DT && sparks.length < 900) sparks.push({ x: t.x + (R() - 0.5) * 20, y: t.y - 6 - R() * 10, vx: (R() - 0.5) * 70, vy: -30 - R() * 50, life: 0.25 + R() * 0.3, col: R() < 0.5 ? '#ffe27a' : '#ffffff', g: 1 });
      }
      if (t.flash > 0) t.flash -= DT; if (t.sh && t.sh.flash > 0) t.sh.flash -= DT;
      if (fireN) {
        let n = 0; for (let yy = t.y - 16; yy <= t.y + 1; yy++) for (let xx = t.x - 14; xx <= t.x + 14; xx++) if ((cell(xx, yy) & 7) === FIRE) n++;
        t.burn += n * 0.0006; if (t.burn >= 3) { if (vol) blame = fireOwner(t); damage(t, t.burn | 0); t.burn -= t.burn | 0; }
      }
      if (support(t) < 6 && t.y < H - FLOOR) {
        falling = true; if (!t.chute && t.hp > 0 && t.fall > 7 && t.pl.items.chute > 0) { t.chute = true; t.pl.items.chute--; snd('weapon'); }
        t.vy = Math.min(t.vy + GRAV * DT, t.chute ? 26 : 200); t.fy = (t.fy || 0) + t.vy * DT;
        while (t.fy >= 1 && support(t) < 6 && t.y < H - FLOOR) { t.y++; t.fy--; t.fall++; }
      } else if (t.vy) {
        if (vol) blame = t.hitN === vol.n ? t.lastHit : null; if (t.fall > 12 && !t.chute && !(t.soft > tickN)) damage(t, (t.fall - 12) * 1.4, undefined, true); if (t.fall > 3) snd('thud');
        t.vy = 0; t.fy = 0; t.fall = 0; t.chute = false;
      }
    }
    return falling;
  }
  // A tank's end is never the same twice: a blast of any size from a pop to a real bang, then perhaps more as it cooks off,
  // and one time in three some of what it was carrying goes up too, flung any which way. (That costs the owner nothing.)
  function cookOff(t) {
    const q = rnd(), r0 = 13 + (q * q * 17 | 0), by = t.lastHit && t.lastHit !== t ? t.lastHit : null;   // in a volley what it takes with it is its killer's (08b-volley.js)
    if (vol) blame = by; burst(t.x, t.y - 6, { r: r0, dmg: 20 + r0 });   // on every device alike: the shared dice say how it goes
    if (rnd() < 0.55) for (let i = 0, n = 1 + (rnd() * 3 | 0); i < n; i++) cooks.push({ x: t.x + (rnd() - 0.5) * 24, y: t.y - 3 - rnd() * 10, t: 0.3 + i * 0.32 + rnd() * 0.3, r: 6 + (rnd() * 13 | 0), by: by });
    if (rnd() < 0.33) {
      const have = []; WEAPONS.forEach(function (w, i) { if (t.ammo[i] > 0 && t.ammo[i] !== Infinity && !w.call && !w.cone && !w.gun && !w.beam && !w.salvo && !w.tracer && !w.guided && !w.drone) have.push(w); });
      if (!have.length) have.push(WEAPONS[0]);
      for (let i = 0, n = 1 + (rnd() * 3 | 0); i < n; i++) cooks.push({ x: t.x, y: t.y - 10, t: 0.35 + i * 0.4 + rnd() * 0.5, w: have[(rnd() * have.length) | 0], a: (20 + rnd() * 140) * Math.PI / 180, v: speedOf(25 + rnd() * 65), own: t, by: by });
    }
    if (cooks.length) state = 'flight';
  }
  function updateCooks() {
    for (let i = cooks.length - 1; i >= 0; i--) {
      const c = cooks[i]; c.t -= DT; if (c.t > 0) continue;
      cooks.splice(i, 1); if (vol) blame = c.by || null;
      if (c.w) { shots.push({ x: c.x, y: c.y, vx: DM.cos(c.a) * c.v, vy: -DM.sin(c.a) * c.v, w: c.w, own: c.own, t: 1, wet: false, by: c.by || null }); for (let k = 0; k < 10; k++) ember(c.x, c.y, DM.cos(c.a) * (30 + vrnd() * 60) + (vrnd() - 0.5) * 40, -DM.sin(c.a) * (30 + vrnd() * 60) + (vrnd() - 0.5) * 40, 0.2 + vrnd() * 0.3, 0.2); light(c.x, c.y, 26, 0.14); snd('fire', c.w.r > 18); }
      else burst(c.x, c.y, { r: c.r, dmg: 6 + c.r });
    }
  }
  // One tank at a time, so each gets its moment: the first call turns the camera to it (1), the next blows it (2)
  function killDead() {
    for (let i = 0; i < tanks.length; i++) { const t = tanks[i]; if (t.alive && t.hp <= 0) { if (!t.dying) { t.dying = true; hits = []; deathFocus = { x: t.x, y: t.y - 8, t: 9 }; return 1; } deathFocus = { x: t.x, y: t.y - 8, t: 1.1 }; t.alive = false; t.sh = null; hudDirty = true; const k = t.lastHit; let note = ''; if (k && k !== t && k.side !== t.side) { k.pl.kills++; const P = k.vpot || pot; if (P && P.by === k) P.sum += 2500; else earn(k.pl, 2500); note = ' \u00B7 ' + tName(k) + ' KILL'; } say(t, pick(SAY_DIE), 'die'); if (hpShow === t) hpShow = null; cookOff(t); banner(tName(t) + ' IS OUT' + note, t.team.lite); return 2; } }
    return 0;
  }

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

  // ---------- update ----------
  const held = {};
  function nudge(k, n) {
    if (state !== 'aim' || paused) return; const t = tanks[cur]; if (locked(t)) return;
    if (k === 'ml' || k === 'mr') { moveTank(t, k === 'ml' ? -1 : 1); return; }
    if (k === 'al') t.a = clamp(t.a + n, 0, 180); else if (k === 'ar') t.a = clamp(t.a - n, 0, 180);
    else if (k === 'pu') t.p = clamp(t.p + n, 5, 100); else if (k === 'pd') t.p = clamp(t.p - n, 5, 100);
    hudDirty = true; snd('tick');
  }
  function cycleWeapon(d) {
    if (state !== 'aim' || paused) return; const t = tanks[cur]; if (locked(t)) return;
    for (let k = 0; k < WEAPONS.length; k++) { t.w = (t.w + d + WEAPONS.length) % WEAPONS.length; if (t.ammo[t.w] > 0) break; }
    hudDirty = true; snd('weapon');
  }
  let eagleT = 12;
  const CALLS = { mountain: ['eagle', 20, 25], beach: ['gull', 7, 18], desert: ['cicada', 12, 20, true], 'city-day': ['horn', 6, 16], 'city-night': ['horn', 9, 22] };   // bed -> a call heard over it now and then: [sound, shortest gap, spread, by day only]
  function step() {
    if (NET.on) netInbox();                                               // what has come in for the battle: syncs, shot starts, the host's weather (21-online-play.js)
    if (state === 'shop' || state === 'util') { if (NET.on) netTick(); return; }   // the new field waits under the shop and the utility phase: nothing on it moves, no weather, no clock, no dice
    if (goReq) goRun();                                                   // a shot decided here starts now, at the top of a step, as it does everywhere else
    if (NET.inShot && !NET.dp) NET.tk++;
    time += DT; if (vol) blame = null;                                    // a volley: each thing that does damage says whose it is (08b-volley.js)
    if (CALLS[ambSet]) { eagleT -= DT; if (eagleT <= 0) { const c = CALLS[ambSet]; eagleT = c[1] + vrnd() * c[2]; if (!c[3] || ENV.time !== 'night') snd(c[0]); } }   // sound only, so it stays off the shared dice
    for (const k in held) { const h = held[k]; h.t += DT; if (h.t > 0.28) { h.acc += DT * (h.t > 1.2 ? 60 : 28); while (h.acc >= 1) { h.acc--; nudge(k, 1); } } }
    tick();
    if (ENV.b.city) { if (tickN % 4 === 0) cityStand(); if (tickN % 12 === 0) cityLights(); }
    updateGrains();
    const falling = updateTanks();
    for (let i = sparks.length - 1; i >= 0; i--) {
      const p = sparks[i]; p.life -= DT; if (p.life <= 0) { sparks.splice(i, 1); continue; }
      p.vy += GRAV * p.g * DT; const nx = p.x + p.vx * DT, ny = p.y + p.vy * DT;
      if (p.hot && ny >= 0 && solid(cell(nx | 0, ny | 0))) { p.vy *= -0.35; p.vx *= 0.5; p.life *= 0.7; } else { p.x = nx; p.y = ny; }
    }
    for (let i = smokes.length - 1; i >= 0; i--) {
      const m = smokes[i]; if (m.wait > 0) { m.wait -= DT; continue; }
      m.life -= DT; if (m.life <= 0) { smokes.splice(i, 1); continue; }
      m.vx += (wind * 2.2 - m.vx) * DT * 1.2; m.vy += ((m.hang ? -1.5 : -13) - m.vy) * DT * 1.8; m.x += m.vx * DT; m.y += m.vy * DT;
    }
    for (let i = beams.length - 1; i >= 0; i--) { beams[i].t += DT; if (beams[i].t > 0.35) beams.splice(i, 1); }
    if (AU) AU.burn(fireN);
    for (let i = lights.length - 1; i >= 0; i--) { lights[i].t += DT; if (lights[i].t >= lights[i].dur) lights.splice(i, 1); }
    for (let i = booms.length - 1; i >= 0; i--) { booms[i].t += DT; if (booms[i].t > (booms[i].dur || 0.55)) { booms.splice(i, 1); continue; }
      const b = booms[i]; if (b.kind !== 'nuke') continue;
      const q = b.t / (b.dur * 0.6); if (q >= 1 || (tickN & 1)) continue;
      const ring = b.r * (0.6 + 2.8 * q);
      for (let sd = -1; sd <= 1; sd += 2) {
        const gx = Math.round(b.x + sd * ring); if (gx < 2 || gx >= W - 2) continue;
        const gy = groundAt(gx); if (Math.abs(gy - b.y) > ring * 0.9 + 30) continue;
        puff(gx, gy - 2, 2 + vrnd() * 3, 0.5 + vrnd() * 0.6, sd * (30 + vrnd() * 30), -6 - vrnd() * 10, 0, vrnd() < 0.5 ? '#b89a78' : '#8a7460');
        for (let k = 0; k < 2; k++) sparks.push({ x: gx, y: gy - 1, vx: sd * (40 + vrnd() * 60), vy: -20 - vrnd() * 50, life: 0.3 + vrnd() * 0.4, col: '#c9a070', g: 1 });
      }
      shake = Math.max(shake, 3 * (1 - q));
    }
    for (let i = floats.length - 1; i >= 0; i--) { floats[i].t += DT; if (floats[i].t > 1.3) floats.splice(i, 1); }
    for (let i = 0; i < clouds.length; i++) { const c = clouds[i]; c.x += (wind * 0.5 + 0.6) * c.k * DT; if (c.x > SW + 10) c.x = -c.c.width; if (c.x < -c.c.width - 10) c.x = SW; }
    if (shake > 0) shake = Math.max(0, shake - DT * 22);
    if (bannerT > 0) { bannerT -= DT; if (bannerT <= 0) { el('banner').classList.remove('on'); hudDirty = true; } }
    updateWeather();
    waterStep();                                                          // geysers, thunder clouds, drops of water in the air, molten cheese (10b-water.js)
    if (NET.on) netTick();
    if (state === 'aim' && !goReq && (!NET.on || netCur())) for (let i = 0; i < tanks.length; i++) if (tanks[i].alive && tanks[i].hp <= 0) { goReq = { k: 'mid' }; closePicker(); break; }   // weather or a mine got someone mid-turn: everyone plays out the settle from here (goRun)
    if (state === 'aim' && ai && !goReq) updateAI();
    if (state === 'aim' && vol) volStep();
    else if (state === 'aim' && turnClk >= 0 && (!paused || NET.on) && !goReq) seqClockStep();  // SEQUENTIAL with the FIRE CLOCK on                                // a volley being planned (08b-volley.js)
    updateMines();
    if (screens.length) scrStep();                                        // smoke screens spreading (12d-smoke.js)
    for (let i = cones.length - 1; i >= 0; i--) { cones[i].t += DT; if (cones[i].t > 0.32) cones.splice(i, 1); }
    if (shocks.length) updateShocks();
    if (fwStars.length || fwFl.length || fwFade > 0 || fws.length || state === 'flight') fwTick();   // fireworks: the stars of the breaks, trails, the finale's tubes (09d-fireworks.js)
    if (fsShow || fsN || fsRacks.length || fsSmoke.length) showStep();   // the FIREWORKS SHOW: in the background, holding nothing up (09e-fireworks-show.js)
    if (eRods.length || eNets.length || shots.length) elecStep();         // lightning rods and shock nets at work, the canisters crackling (11d-electric.js)
    if (state === 'flight') { if (vol && vol.ph === 'fire') volStep(); updateCooks(); updateSalvo(); dfStep(); updateShots(); updateBullets(); updateStrikes(); if (digs.length) updateDigs(); if (shots.length || portals.length) empPortalStep();if (sfw.length) updateSfw(); if (!salvos.length && !volBusy() && !cooks.length && !shocks.length && !shots.length && !bullets.length && !strikes.length && !planes.length && !balls.length && !digs.length && !portals.length &&!dfRays.length && !sfw.length && !elecBusy() && !fwBusy() &&!waterBusy()) { state = 'settle'; stT = 0; quiet = 0; if (AU) AU.whistle(null); } }
    else if (state === 'settle') {
      stT += DT; quiet = moves < (ENV.weather === 'rain' || ENV.weather === 'storm' ? 110 : 24) ? quiet + 1 : 0;   // mud oozes for a long while; a trickle does not hold up the next shot
      let fused = false; for (let i = 0; i < mines.length; i++) if (mines[i].fuse >= 0) fused = true;
      const calm = !falling && !fused;   // only what decides the turn: tanks at rest and no mine about to go off. Debris, smoke, water and fire carry on into the next turn.
      // Every device plays the settle the same way, cook-offs and all, up to the point where what comes next is decided (netDP). That is
      // the authority's alone: anyone watching someone else's turn waits there to be told how it ended (the sync).
      if (calm && stT > 0.9 && !(NET.on && NET.dp && NET.inShot)) {
        const kd = meltTurn() ? -1 : killDead();                          // molten cheese burns whoever sits in it first (meltTurn, 10b-water.js)
        if (kd === -1) stT = 0.4; else if (kd) { stT = kd === 1 ? 0.45 : 0.15; quiet = 0; }
        else { netDP(); if (NET.on && (NET.inShot || !netCur())) { /* the authority's word on what comes next is awaited (its sync) */ } else if (again && (vol || tanks[cur].alive) && sidesAlive() > 1) { again = false; payPot(); if (vol) volResume(); else beginTurn(cur); } else { again = false; nextTurn(); } }
      }
    }
    followCam();
  }

  // ---------- camera ----------
  // The field is drawn into a frame half as big again as the screen each way (VW by VH game pixels), which the page then scales: the
  // view proper is the window vx, vy of VW / zEff by VH / zEff. At zoom ZB the window is exactly a screenful, pixel for pixel; below
  // it the camera has pulled back, as far as the whole frame; above it the player has zoomed in. The backdrop is a separate canvas
  // behind, always a screenful, that slides with the window.
  // zoom is what the player has set (wheel, pinch); zEff is where the camera is now. It pulls back by itself to keep every shell in
  // the air and every place one came down in view, and goes to each tank that is destroyed while it blows.
  // The player can move the window too (right-drag, two fingers). While they do, and for half a second after, the camera leaves it
  // alone; once a shell is in the air it then goes back to following. A new turn hands the camera back as well.
  let zoom = ZB, zEff = ZB, vx = 0, vy = 0, camOX = 0, camOY = 0, camHold = false, camManT = -1e9, camBusy = false;
  let hits = [], deathFocus = null;                                       // where shells have come down this turn (x, y, x, y...); the tank being seen off
  const ZOOM_MAX = 6, CAM_WAIT = 500;
  function camLimits(z) { const xmin = VW >= W ? -((VW - W) >> 1) : 0; return { xmin: xmin, xmax: VW >= W ? xmin : W - VW, ymin: Math.min(-260, H - VH), vw: VW / z, vh: VH / z }; }
  function camTarget() {                                                  // where the window should be: its left, its top, and the zoom
    let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9, n = 0, z = zoom;
    const add = function (x, y) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; n++; };
    if (deathFocus && (deathFocus.t > 0 || cooks.length)) add(deathFocus.x, deathFocus.y);
    else if (state === 'flight' || state === 'settle') {
      for (let i = 0; i < balls.length; i++) add(balls[i].x, balls[i].y);
      for (let i = 0; i < shots.length; i++) add(clamp(shots[i].x, 0, W), Math.max(shots[i].y, -200));
      for (let i = 0; i < strikes.length; i++) add(strikes[i].x, groundAt(strikes[i].x));
      for (let i = 0; i < planes.length; i++) add(planes[i].x, planes[i].y);
      for (let i = 0; i < hits.length; i += 2) add(hits[i], hits[i + 1]);
      if (vol && state === 'flight') { add(20, H - 60); add(W - 20, H - 60); }   // a volley: the whole field, not one shell of many (08b-volley.js)
    }
    const one = n < 2;
    if (!n) { if (cur >= 0 && tanks[cur] && state !== 'menu') add(scrMarkX(tanks[cur]), zoom > ZB ? tanks[cur].y - 20 : H); else add(W / 2, H); }   // (scrMarkX: one in smoke that may not be seen here, its cloud)
    else if (!one) z = clamp(Math.min(VW / (x1 - x0 + 150), VH / ((y1 - y0) / 0.6 + 60)), 1, zoom);   // pull back until they all fit, with room to spare
    const L = camLimits(z), tx = clamp((x0 + x1) / 2 - L.vw / 2, L.xmin, L.xmax + VW - L.vw), base = H - L.vh;
    let ty = base; if (y0 < base + L.vh * 0.25) ty = Math.max(y0 - L.vh * (zoom > ZB && one ? 0.4 : 0.25), L.ymin);
    return [tx, Math.min(ty, base), z];
  }
  function syncCam() {                                                    // from the window to the frame that is drawn, and the scale and slide that show the window
    zoom = clamp(zoom, 1, ZOOM_MAX); zEff = clamp(zEff, 1, ZOOM_MAX); const L = camLimits(zEff);
    vx = clamp(vx, L.xmin, L.xmax + VW - L.vw); vy = clamp(vy, L.ymin, H - L.vh);
    camX = clamp(vx - (VW - L.vw) / 2, L.xmin, L.xmax); camY = clamp(vy - (VH - L.vh) / 2, L.ymin, H - VH);
    camOX = vx - camX; camOY = vy - camY;
    const k = pxK(), tf = 'translate(' + (-camOX * k).toFixed(2) + 'px,' + (-camOY * k).toFixed(2) + 'px) scale(' + (zEff / ZB).toFixed(4) + ')';
    if (tf !== syncCam.last) { cv.style.transform = tf; bgc.style.transform = zEff > ZB ? 'scale(' + (zEff / ZB).toFixed(4) + ')' : ''; syncCam.last = tf; }
  }
  function pxK() { return S / DPR * zEff / ZB; }                         // page pixels to one game pixel, as the field is shown now
  function snapCam() { camHold = false; const t = camTarget(); zEff = t[2]; vx = t[0]; vy = t[1]; syncCam(); }
  function followCam() {
    if (camBusy) camManT = performance.now();
    if (deathFocus && deathFocus.t > 0) deathFocus.t -= DT;
    if (camHold && (shots.length || balls.length) && performance.now() - camManT > CAM_WAIT) camHold = false;   // a shell is up and the player has let go: follow it again
    if (!camHold) {
      const t = camTarget(), k = state === 'flight' && !deathFocus ? 0.08 : 0.045;   // keeps up with a shell; takes its time going anywhere else
      const cx0 = vx + VW / zEff / 2, cy0 = vy + VH / zEff / 2, cx1 = t[0] + VW / t[2] / 2, cy1 = t[1] + VH / t[2] / 2;   // ease the middle of the view, not its corner, so a change of zoom does not swing it sideways
      zEff += (t[2] - zEff) * 0.05; const nx = cx0 + (cx1 - cx0) * k, ny = cy0 + (cy1 - cy0) * (cy1 < cy0 ? Math.max(k, 0.2) : k * 0.7);
      vx = nx - VW / zEff / 2; vy = ny - VH / zEff / 2;
    }
    syncCam();
  }
  // the player's hand on the camera. dx, dy: a drag in page pixels. f: zoom by this factor about the page point px, py
  function camMove(dx, dy, f, px, py) {
    if (state === 'menu' || state === 'over' || ((state === 'shop' || state === 'util') && !mini)) return;   // the shop tucked away (mini): look round the new field
    camHold = true; camManT = performance.now();
    if (f && f !== 1) { const k0 = pxK(), wx = vx + px / k0, wy = vy + py / k0; zoom = zEff = clamp(zEff * f, 1, ZOOM_MAX); const k1 = pxK(); vx = wx - px / k1; vy = wy - py / k1; }
    const k = pxK(); vx -= dx / k; vy -= dy / k; syncCam();
  }
  function camReset() { zoom = ZB; snapCam(); }
  // ---------- projectiles in flight: tiny pixel sprites pointed along the flight path ----------
  // Each shape is drawn nose to the right, one character per pixel; it is turned to 16 headings once, the first time it is needed,
  // and outlined in the dark shade after turning, so it reads on pale sky as the old dark-edged block did. No canvases per frame.
  const PJ_PAL = { o: '#141226', m: '#d8d2bc', w: '#fff3c4', b: '#6e5038', n: '#e0a040', f: '#5d6472', g: '#9aa3b4', G: '#d8dce8', y: '#ffce5c', r: '#e0524a', R: '#ff3a3a', P: '#ffd6d6', O: '#ff9a3c', Y: '#ffe27a', W: '#ffffff', s: '#8a94a6', p: '#ff4fd8', u: '#b06bff', c: '#4ff0ff', B: '#4a8fe0' };
  const PJ_ART = {                                                        // rows top to bottom, tail on the left, nose on the right
    shellS: ['bmmmn..', 'bmwwwnn', 'bmmmn..'],                         // a plain shell: base band, body, brass nose
    shellM: ['bmmmmn..', 'bmwwwwnn', 'bmmmmn..'],
    shellL: ['bbmmmmm...', 'bbmmmmmmn.', 'bbmwwwwwnn', 'bbmmmmmmn.', 'bbmmmmm...'],
    bomblet: ['s.ggg.', 'ssgGgg', 's.ggg.'],
    bomb: ['s...ggg...', '.s.ggggg..', '.ssgGGGggg', '.s.ggggg..', 's...ggg...'],     // a fin box on a short tail, a round body
    nuke1: ['ss..gyyg...', 'ss.ggyyggg.', 'sssggyyGggg', 'ss.ggyyggg.', 'ss..gyyg...'],
    nuke2: ['ss...gyyg....', 'ss.gggyyggg..', 'ss.gggyyGGgg.', 'sssgggyyGGggg', 'ss.gggyyGGgg.', 'ss.gggyyggg..', 'ss...gyyg....'],
    rocket: ['ff......', 'fGGGGGrr', 'ff......'],                           // slim: one pixel of body, fins at the tail, red nose
    rocketS: ['fGGr'],
    dart: ['ffGGGW'],                                                     // flechette: a thin steel dart
    tracer: ['OOYYW'],
    bolt: ['.RRRR.', 'RPPPPR', '.RRRR.'],                                 // blaster: no dark edge, it glows
    pellet: ['G'],
    mine: ['..r..', '.sss.', 'sGGGs'],
    sabot: ['ffGGGGGGWW', 'ffggggggGY'],                                 // the long-rod penetrator: a thin steel dart, a bright tip
    frag: ['bmfmfmfn..', 'bGfGfGfGnn', 'bmfmfmfn..'],                    // frag shell: a ribbed (notched) body that breaks into fragments
    shrap: ['fss'],                                                      // one fragment: a dark steel sliver
    sbomb: ['..ggg..', '.gBgGg.', 'ggBgGGg', '.gBggg.', '..ggg..'],      // shock bomb: a round shell with a blue band
    can: ['sgBgGs', 'sGBGGs', 'sgBggs']                                  // lightning rod / shock net: a short grey canister with a blue band
  };
  const PJ_GLOW = { bolt: 1 };                                            // drawn without the dark outline
  const PJ_TURN = { pellet: 0, mine: 0 };                                 // these do not turn with the flight path
  const PJ_LEN = { rocket: 8, rocketS: 4, 'rocket/nw': 8, 'rocket/no': 8, 'rocket/nb': 8, 'rocket/ny': 8 };   // where the flame sits behind the centre (the shape's length)
  const PJ_TINT = { water: { m: '#bfe6ff', n: '#8ac6ef', w: '#ffffff', b: '#4a8fe0' }, dirt: { m: '#c98a4a', n: '#a06a3a', w: '#e8b070', b: '#6e5038' }, mud: { m: '#8a7a5a', n: '#6e6046', w: '#b0a07a', b: '#4e4434' },
    fire: { m: '#ff9a3c', n: '#e0524a', w: '#ffe27a', b: '#8a3a2a', g: '#ff9a3c', G: '#ffe27a' }, emp: { m: '#8ad4ff', n: '#4a8fe0', w: '#c8fbff', b: '#3a5a90' }, laser: { G: '#ff7a6a' },   // lgb: a red seeker stripe
    nw: { r: '#ffffff' }, no: { r: '#ff9a3c' }, nb: { r: '#4a8fe0' }, ny: { r: '#ffce5c' } };   // shower rockets and the finale: the nose says what breaks out
  const PJ_SPR = {}, PJ_KIND = new WeakMap();
  // which sprite a weapon flies as: "shape" or "shape/tint"; any missing field falls back to a plain shell
  function projKind(w) {
    if (!w) return 'shellS';
    let k = PJ_KIND.get(w); if (k) return k;
    const id = w.id || '', r = w.r || 0;
    k = id === 'sabot' ? 'sabot' : id === 'frag' ? 'frag' : id === 'shrap' ? 'shrap' : id === 'sbomb' ? 'sbomb' : id === 'lrod' || id === 'snet' ? 'can'
      : id === 'shmirv' ? 'rocket/nw' : id === 'shnap' ? 'rocket/no' : id === 'shshock' ? 'rocket/nb' : id === 'finale' ? 'rocket/ny'
      : w.mine ? 'mine' : w.tracer ? 'tracer' : w.pball ? 'pball' : id === 'blaster' ? 'bolt' : id === 'buck' ? 'pellet' : id === 'flech' ? 'dart'
      : id === 'rsalvo' ? 'rocketS' : w.rocket || id === 'guided' || id === 'tomahawk' ? 'rocket'
      : id === 'nuke' ? 'nuke2' : id === 'bnuke' ? 'nuke1' : id === 'bomblet' ? 'bomblet' : id === 'napalm' ? 'bomb/fire' : id === 'lgb' ? 'bomb/laser' : id === 'mirv' || id === 'airbomb' || w.bomb ? 'bomb'
      : (r > 20 ? 'shellL' : r > 12 ? 'shellM' : 'shellS') + (w.fill === WATER ? '/water' : w.fill ? '/dirt' : w.mud ? '/mud' : w.napalm ? '/fire' : id === 'emp' ? '/emp' : '');
    PJ_KIND.set(w, k); return k;
  }
  // the pixels of one shape turned to heading d (0..15, 0 = right, clockwise as y runs down): { s: size, px: RGBA bytes }
  function projPixels(kind, d) {
    const sl = kind.indexOf('/'), shape = sl < 0 ? kind : kind.slice(0, sl), tint = sl < 0 ? null : PJ_TINT[kind.slice(sl + 1)];
    const art = PJ_ART[shape], th = art.length, tl = art[0].length, a = d * Math.PI / 8, ca = Math.cos(a), sa = Math.sin(a);
    const S = (Math.ceil(Math.sqrt(tl * tl + th * th)) + 4) & ~1, h = S / 2, col = new Array(S * S).fill(null);
    for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) {
      let hit = 0, best = null; const cnt = {};
      for (let sy = 0; sy < 3; sy++) for (let sx = 0; sx < 3; sx++) {      // 3x3 samples: a pixel is filled when about half of it is covered
        const dx = i + (sx + 0.5) / 3 - h - 0.5, dy = j + (sy + 0.5) / 3 - h - 0.5, u = dx * ca + dy * sa + tl / 2, v = -dx * sa + dy * ca + th / 2;
        const ui = Math.floor(u), vi = Math.floor(v); if (ui < 0 || vi < 0 || ui >= tl || vi >= th) continue;
        const ch = art[vi][ui]; if (ch === '.') continue;
        hit++; cnt[ch] = (cnt[ch] || 0) + (sx === 1 && sy === 1 ? 2.5 : 1); if (!best || cnt[ch] > cnt[best]) best = ch;   // the middle sample wins ties, so small details survive
      }
      if (hit >= 4) col[j * S + i] = best;
    }
    if (!PJ_GLOW[shape]) for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) {   // the dark edge, after turning, so it is always one clean pixel
      if (col[j * S + i]) continue;
      if ((i > 0 && col[j * S + i - 1] && col[j * S + i - 1] !== 'o') || (i < S - 1 && col[j * S + i + 1] && col[j * S + i + 1] !== 'o') || (j > 0 && col[j * S + i - S] && col[j * S + i - S] !== 'o') || (j < S - 1 && col[j * S + i + S] && col[j * S + i + S] !== 'o')) col[j * S + i] = 'o';
    }
    const px = new Uint8ClampedArray(S * S * 4);
    for (let q = 0; q < S * S; q++) { const ch = col[q]; if (!ch) continue; const hex = (tint && tint[ch]) || PJ_PAL[ch]; px[q * 4] = parseInt(hex.slice(1, 3), 16); px[q * 4 + 1] = parseInt(hex.slice(3, 5), 16); px[q * 4 + 2] = parseInt(hex.slice(5, 7), 16); px[q * 4 + 3] = 255; }
    return { s: S, px: px };
  }
  function projSprite(kind, d) {
    const set = PJ_SPR[kind] || (PJ_SPR[kind] = []); if (set[d]) return set[d];
    const P = projPixels(kind, d), c = document.createElement('canvas'); c.width = c.height = P.s;
    const k = c.getContext('2d'), im = k.createImageData(P.s, P.s); im.data.set(P.px); k.putImageData(im, 0, 0);
    c.h = P.s / 2; return (set[d] = c);                                 // the shape's middle is the middle of pixel (h, h)
  }
  // draws shot (or bullet) s, whose weapon is s.w, at view position px, py on context g
  function drawProjectile(g, s, px, py) {
    const kind = projKind(s.w), vx = s.vx || 0, vy = s.vy || 0;
    if (kind === 'pball') {                                               // a glowing ball that flickers: no heading
      const fl = ((tickN >> 1) + (px & 3)) & 1;
      g.fillStyle = fl ? 'rgba(255,79,216,.35)' : 'rgba(176,107,255,.3)'; g.fillRect(px - 2, py - 4, 5, 1); g.fillRect(px - 3, py - 3, 7, 1); g.fillRect(px - 4, py - 2, 9, 5); g.fillRect(px - 3, py + 3, 7, 1); g.fillRect(px - 2, py + 4, 5, 1);   // the halo, rows that do not overlap
      g.fillStyle = '#b06bff'; g.fillRect(px - 3, py - 1, 7, 3); g.fillRect(px - 1, py - 3, 3, 7); g.fillRect(px - 2, py - 2, 5, 5);
      g.fillStyle = '#ff4fd8'; g.fillRect(px - 2, py - 1, 5, 3); g.fillRect(px - 1, py - 2, 3, 5); g.fillStyle = '#ffd6f4'; g.fillRect(px - 1, py - 1, 3, 3); g.fillStyle = '#ffffff'; g.fillRect(px - (fl ? 1 : 0), py - 1, 1, 2);
      return;
    }
    const d = PJ_TURN[kind] === 0 ? 0 : (Math.round(Math.atan2(vy, vx) / (Math.PI / 8)) & 15) || 0;
    const L = PJ_LEN[kind];
    if (L) {                                                              // a rocket: a little flame behind the tail, a different length each frame
      const sp = Math.sqrt(vx * vx + vy * vy) || 1, ux = vx / sp, uy = vy / sp, fl = ((tickN + (px * 3 + py) ) & 3), n = (L > 5 ? 2 : 1) + (fl & 1) + (fl >> 1);
      for (let k = 0; k < n; k++) { const t = L / 2 + 1 + k; g.fillStyle = k === 0 ? '#ffffff' : k < 2 ? '#ffe27a' : '#ff9a3c'; g.fillRect(Math.round(px - ux * t), Math.round(py - uy * t), 1 + (L > 5 && k < 2 ? 1 : 0), 1 + (L > 5 && k < 2 ? 1 : 0)); }
    }
    const c = projSprite(kind, d); g.drawImage(c, px - c.h, py - c.h);
  }

  // ---------- tumbleweeds: the Desert's own, blown along the battlefield itself ----------
  // Looks only: they roll and hop over the ground the tanks stand on, the way the wind is going, and touch nothing. Not part of the
  // shared game (their dice are Math.random). Online the host sends where its own are about once a second during a battle (an 'evc',
  // 21-online-play.js), so everyone sees the same ones; in between each device rolls them on by itself.
  const weedArt = [0, 1, 2, 3].map(function (n) { const im = artImg('art/desert/parts/tumbleweed-' + n + '.png'); return im; });
  let weeds = [], weedG = null;
  function weedNew(w, anywhere) {
    const R = Math.random, dir = wind < 0 ? -1 : 1;
    w.x = anywhere ? R() * W : dir > 0 ? -12 : W + 12; w.y = groundAt(clamp(Math.round(w.x), 0, W - 1)) - 8; w.vx = 0; w.vy = 0; w.rot = R() * 4; w.wait = anywhere ? 0 : 2 + R() * 9; w.k = 0.7 + R() * 0.6;
    return w;
  }
  function stepWeeds() {
    if (!ENV || ENV.key !== 'desert') { weeds.length = 0; weedG = null; return; }
    if (weedG !== G) { weedG = G; weeds = []; for (let i = 0; i < 3; i++) weeds.push(weedNew({}, true)); }
    const R = Math.random;
    for (let i = 0; i < weeds.length; i++) {
      const w = weeds[i]; if (w.wait > 0) { w.wait -= DT; continue; }
      const want = wind * 8 * w.k; w.vx += (want - w.vx) * DT * 1.6; w.vy += GRAV * 0.45 * DT;   // light: it takes the wind's speed and falls slowly
      const nx = w.x + w.vx * DT; let ny = w.y + w.vy * DT;
      if (nx < -14 || nx > W + 14) { weedNew(w, false); continue; }                              // off the end: another comes in at the windward side in a while
      const ix = clamp(Math.round(nx), 0, W - 1), gy = groundAt(ix);
      if ((cell(ix, Math.round(ny) + 6) & 7) === WATER) { weedNew(w, false); continue; }         // into the water: gone
      if (gy - 8 < w.y - 9) { w.vx = -w.vx * 0.3; w.vy = -55 - R() * 30; w.y += w.vy * DT; continue; }   // a bank too tall to roll up: it bumps, hops and tries again
      if (ny >= gy - 8) { ny = gy - 8; const sp = Math.abs(w.vx); w.vy = sp > 6 ? -(14 + R() * 46) * Math.min(1, sp / 30) : 0; }   // touches down and bounces on, higher the faster it is going
      w.x = nx; w.y = ny; w.rot += w.vx * DT / 6;
    }
  }
  function drawWeeds() {
    for (let i = 0; i < weeds.length; i++) {
      const w = weeds[i]; if (w.wait > 0) continue; const im = weedArt[((Math.floor(w.rot) % 4) + 4) % 4]; if (!im.naturalWidth) continue;
      cx.drawImage(im, Math.round(w.x) - 9 - camXi, Math.round(w.y) - 9 - camYi);
    }
  }
  // ---------- drawing ----------
  const planeSpr = {};
  const heliSpr = {};
  function heliSprite(dir) {
    if (heliSpr[dir]) return heliSpr[dir];
    const rows = ['........................', '............oo..........', 'o.........ooMMooo.......', 'oo......ooMMMMCCCo......', 'oMoooooooMMMMMMCCCo.....', '.ooddddddMMMMMMMMMo.....', '.......ooMMMMMMMoo......', '.........oodddoo..o.....', '........oooooooooo......'];
    const c = document.createElement('canvas'); c.width = 24; c.height = 9; const k = c.getContext('2d'), col = { o: '#141226', M: '#6f8a5a', d: '#4a5c40', C: '#4ff0ff' };
    rows.forEach(function (r, y) { for (let x = 0; x < r.length; x++) if (r[x] !== '.') { k.fillStyle = col[r[x]]; k.fillRect(dir > 0 ? x : 23 - x, y, 1, 1); } });
    return (heliSpr[dir] = c);
  }
  function planeSprite(dir) {
    if (planeSpr[dir]) return planeSpr[dir];
    const rows = ['..o.....................', '.oMo.........oo.........', '.oMMo.......oMMoo.......', '.oMMMoooooooMMMCCooo....', 'oLMMMMMMMMMMMMMMMMMMoo..', '.ooMMMdddddMMMMMMMMMMMo.', '...oooooddddooooooooooo.', '........oooo............'];
    const c = document.createElement('canvas'); c.width = 24; c.height = 8; const k = c.getContext('2d'), col = { o: '#141226', M: '#9aa3b4', L: '#ff9a3c', d: '#5d6472', C: '#4ff0ff' };
    rows.forEach(function (r, y) { for (let x = 0; x < r.length; x++) if (r[x] !== '.') { k.fillStyle = col[r[x]]; k.fillRect(dir > 0 ? x : 23 - x, y, 1, 1); } });
    return (planeSpr[dir] = c);
  }
  // what a player drives. Looks only, bar the height that can be hit: every vehicle fires from the same place.
  // Sprites are 30 across, twice the size the game first had; hh, len, py and px are still in the old half-size units and are doubled where used.
  // band: the sprite rows that take the player's own colour in a team game (above the tracks; on the dome, under the white).
  // len, py: the gun's length and the height of its pivot. px: how far the pivot sits ahead of centre (negative is toward the rear).
  const KINDS = [
    { name: "CLASSIC", band: [9, 10], len: 9, py: 6, hh: 7, gat: false, rows: ["..........oooooooooo..........", ".........oLLLLLLLMMdo.........", "........oLMMMMMMMMMMdo........", ".......oLMMMMoMMMMMMMdo.......", "......oMMMMMoooMMMMMMMdo......", "......oddddddddddddddddo......", "..oooooooooooooooooooooooooo..", ".oLLLLLLLLLLLLLLLLLLLLLLLLMdo.", "oLMMMMMMMMMMMMMMMMMMMMMMMMMMdo", "oMMdMMMMdMMMMdMMMMdMMMMdMMMMdo", "oddddddddddddddddddddddddddddo", ".oooooooooooooooooooooooooooo.", "okwwkkwwkkwwkkwwkkwwkkwwkkwwko", "okwwkkwwkkwwkkwwkkwwkkwwkkwwko", ".okkkkkkkkkkkkkkkkkkkkkkkkkko.", "..oooooooooooooooooooooooooo.."] },
    { name: "ABRAMS", band: [8, 9], len: 10, py: 6, hh: 7, gat: false, rows: ["....oooooooooo................", "...oLLLLLLLLLLooo.............", "..oLMMMMMMMMMMMMMoooo.........", "..oLMMoMMMMMMMMMMMMMMoooo.....", "..oMMMoMMMMMMMMMMMMMMMMMdoo...", "..oddddddddddddddddddddddddo..", "oooooooooooooooooooooooooooooo", "oLLLLLLLLLLLLLLLLLLLLLLLLLLMdo", "oLMMMMMMMMMMMMMMMMMMMMMMMMMMdo", "oMMMMMMMMMMMMMMMMMMMMMMMMMMddo", "oddddkddkddkddkddkddkddkddkddo", "oddddkddkddkddkddkddkddkddkddo", ".okwwkwwkwwkwwkwwkwwkwwkwwkko.", ".okwwkwwkwwkwwkwwkwwkwwkwwkko.", "..okkkkkkkkkkkkkkkkkkkkkkkko..", "...oooooooooooooooooooooooo..."] },      // a low wedge turret: tall at the back, sloping to the gun
    { name: "FIELD GUN", band: [6], len: 10, py: 6, hh: 7, gat: false, rows: ["...........oooooooo...........", ".........ooMMMddMMMoo.........", "........oMMdMMddMMdMMo........", ".......oMMMMdMddMdMMMMo.......", ".......oMdMMMdLLdMMMdMo.......", "......oMMMddMLWWLMddMMMo......", "......oddddddLWWLddddddo......", "......oMMMddMLWWLMddMMMo......", "....ooooMdMMMdLLdMMMdMo.......", "...oddooMMMMdMddMdMMMMo.......", "..oddo..oMMdMMddMMdMMo........", ".oddo....ooMMMddMMMoo.........", "oddo.......oooooooo...........", "ooo..........................."] },
    { name: "MARK I", band: [10, 11], len: 7, py: 6, hh: 7, gat: false, rows: ["....oooooooooooooooooooooo....", "...okkwkkwkkwkkwkkwkkwkkwko...", "..okkkkkkkkkkkkkkkkkkkkkkkko..", ".okkMMMMMMMMMMMMMMMMMMMMMMkko.", "okkMLLLLLLLLLLLLLLLLLLLLLMMkko", "okMLMMMMMMMooooooMMMMMMMMMdkwo", "okMMMMdMMMoWWWWgoMMMdMMMMMdkko", "okMMMMMMMMoWWggGodMMMMMMMMdkko", "okMMMMdMMMoggGGGodMMdMMMMMdkwo", "okMMMMMMMMMoooooodMMMMMMMMdkko", "okMdMMMMMMMMdddddMMMMMMMMddkko", "okkddddddddddddddddddddddddkko", ".okkkkkkkkkkkkkkkkkkkkkkkkkko.", "..okwkkwkkwkkwkkwkkwkkwkkwko..", "...okkkkkkkkkkkkkkkkkkkkkko...", "....oooooooooooooooooooooo...."] },
    { name: "LEOPARD", band: [9, 10], len: 10, py: 6, hh: 7, gat: false, rows: ["............oooooooo..........", ".........oooLLLLLLLdooo.......", "........oLLMMMMMMMMMMMdoo.....", ".......oLMMMMoMMMMMMMMMMdo....", "......oLMMMMMoMMMMMMMMMMMdo...", "......oddddddddddddddddddo....", "oooooooooooooooooooooooooooooo", "oLLLLLLLLLLLLLLLLLLLLLLLLLLLdo", "oLMMdMMdMMdMMdMMdMMdMMdMMdMMdo", "oMMMdMMdMMdMMdMMdMMdMMdMMdMMdo", "oddddddddddddddddddddddddddddo", ".oooooooooooooooooooooooooooo.", "owwkwwkwwkwwkwwkwwkwwkwwkwwkwo", "owwkwwkwwkwwkwwkwwkwwkwwkwwkwo", ".okkkkkkkkkkkkkkkkkkkkkkkkkko.", "..oooooooooooooooooooooooooo.."] },
    { name: "HOWITZER", band: [10, 11], len: 12, py: 7, hh: 7, gat: false, rows: ["....oooooooooooooooooo........", "...oLLLLLLLLLLLLLLLLLdo.......", "..oLMMMMMMMMMMMMMMMMMMdo......", "..oLMMMMMMMMMMMMMMMMMMdo......", "..oMMMoooMMMMMMMMMMMMMdo......", "..oMMMoCoMMMMdMMMMMMMMdo......", "..oMMMoooMMMMdMMMMMMMMdo......", "..oMMddddMMMMMMMMMMMdddo......", "oooooooooooooooooooooooooooooo", "oLLLLLLLLLLLLLLLLLLLLLLLLLLLdo", "oLMMMMMMMMMMMMMMMMMMMMMMMMMMdo", "oddddddddddddddddddddddddddddo", "okwwkkwwkkwwkkwwkkwwkkwwkkwwko", "okwwkkwwkkwwkkwwkkwwkkwwkkwwko", ".okkkkkkkkkkkkkkkkkkkkkkkkkko.", "..oooooooooooooooooooooooooo.."] },
    { name: "MECH", band: [8], len: 9, py: 8, hh: 10, gat: false, rows: ["........oooooooooooooo........", ".......oLLLLLLLLLLLLLdo.......", "......oLMMMMMMMMMMMMMMdo......", "......oLMooooooooMMMMMdo......", "......oMMoCCCCCWoMMdMMdo......", "......oMMoCCCCCCoMMdMMdo......", "......oMMooooooooMMMMMdo......", "......oMMMMMMMMMMMMMMMdo......", "......oddddddddddddddddo......", ".......oooooooooooooooo.......", ".........oddo....oddo.........", "........oLMdo....oLMdo........", ".......oLMMo......oLMMo.......", ".......oMMdo......oMMdo.......", "......oLMdo........oLMdo......", "......oMMdo........oMMdo......", ".....oLMdo..........oLMdo.....", ".....oMMdo..........oMMdo.....", "....oMMdo............oMMdo....", "....oddo..............oddo....", "..ooooooo............ooooooo..", "..okkkkko............okkkkko.."] },
    { name: "GATLING DOME", band: [8, 9], len: 7, py: 6, hh: 9, gat: true, rows: ["...........oooooooo...........", ".........ooWWWWWWWWoo.........", "........oWWWWWWWWWWggo........", ".......oWWWWWWWWWWgggGo.......", ".......oWWWWWWWWWggggGo.......", ".......oWWWWWWWWgggGGGo.......", ".......oWWWWWWggggGGGGo.......", ".......oooooooooooooooo.......", ".......oLMMMMMMMMMMMMdo.......", ".......oMMMMMMMMMMMMMdo.......", "......ooMMMdMMMMdMMMMdoo......", ".....oLLMMMMMMMMMMMMMMMdo.....", "....oLMMMMMMMMMMMMMMMMMMdo....", "...oMMMMMMMMMMMMMMMMMMMMMdo...", "..oooooooooooooooooooooooooo..", "..okwwkwwkwwkwwkwwkwwkwwkwko..", "..okwwkwwkwwkwwkwwkwwkwwkwko..", "...okkkkkkkkkkkkkkkkkkkkkko...", "....oooooooooooooooooooooo...."] },
    { name: "HIMARS", band: [7, 8], len: 8, py: 5, px: -4, hh: 7, gat: false, pod: true, rows: ["..............................", "....................oooooooo..", "...................oLLLLLLLdo.", "..................oLMCCCCCCMdo", "..................oMMCCCCCWMdo", "oooooooooooooooooooMMMMMMMMMdo", "oLLLLLLLLLLLLLLLLLLMMMMMdMMMdo", "oLMMMMMMMMMMMMMMMMMMMMMMdMMMdo", "oMMdMMMMdMMMMdMMMMMMMMMMMMMMdo", "oddddddddddddddddddddddddddddo", "oooooooooooooooooooooooooooooo", "..okkkko....okkkko....okkkko..", ".okkwwkko..okkwwkko..okkwwkko.", ".okwwwwko..okwwwwko..okwwwwko.", ".okkwwkko..okkwwkko..okkwwkko.", "..oooooo....oooooo....oooooo.."] }
  ];
  // In a team game the four teams are red, blue, green and yellow, and every tank is painted in its team's colour
  // with one band in its player's own colour. In a free-for-all the two are the same colour, so no band shows.
  const SIDE_COL = [TEAMS[0], TEAMS[1], TEAMS[2], TEAMS[3]], SIDE_NAME = ['RED', 'BLUE', 'GREEN', 'YELLOW'];
  function bodyCol(t) { return t.side >= 10 ? SIDE_COL[t.side - 10] : t.team; }
  const tankSpr = {};
  function tankSprite(team, kind, flip, accent) {       // team: the body colour. accent: the band colour, if different
    if (accent === team) accent = null;
    const key = team.name + kind + (flip ? 'f' : '') + (accent ? accent.name : ''); if (tankSpr[key]) return tankSpr[key];
    const rows = KINDS[kind].rows, c = document.createElement('canvas'); c.width = 30; c.height = rows.length; const k = c.getContext('2d');
    const col = { o: '#141226', L: team.lite, M: team.main, d: team.dark, k: '#2a2838', w: '#8a88a0', W: '#f7eedd', g: '#b4bcd2', G: '#6c7494', C: '#4ff0ff' };
    const band = accent ? KINDS[kind].band : [];
    rows.forEach(function (r, y) { for (let x = 0; x < r.length; x++) if (r[x] !== '.') { k.fillStyle = band.indexOf(y) >= 0 && 'LMd'.indexOf(r[x]) >= 0 ? (r[x] === 'd' ? accent.dark : r[x] === 'L' ? accent.lite : accent.main) : col[r[x]]; k.fillRect(flip ? 29 - x : x, y, 1, 1); } });
    return (tankSpr[key] = c);
  }
  function line(x0, y0, x1, y1, col, wide, g) {            // g: another canvas context to draw on instead of the field
    x0 = Math.round(x0); y0 = Math.round(y0); x1 = Math.round(x1); y1 = Math.round(y1);
    const dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0), sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1; let e = dx + dy;
    g = g || cx; g.fillStyle = col;
    const lw = wide === true ? 3 : wide || 1, lo = lw >> 1;                 // wide: true for 3 across, or a width
    for (;;) { g.fillRect(x0 - lo, y0 - lo, lw, lw); if (x0 === x1 && y0 === y1) break; const e2 = 2 * e; if (e2 >= dy) { e += dy; x0 += sx; } if (e2 <= dx) { e += dx; y0 += sy; } }
  }
  // A disc, solid or dithered (dither 1: the pixels where x + y is odd, 2: where it is even, 3: odd and x odd too, one in four).
  // Smoke comes by the hundred at a large WEAPON SCALE, each puff a big disc, so the shape of a disc of each size is kept (rows of
  // whole pixels, as a Path2D) and filled in one go, and a dithered one is filled with a two-by-two pattern lined up on the canvas's
  // own pixels: the same pixels as setting them one by one, for a handful of calls a disc. Discs wholly out of the canvas are skipped.
  const DPATH = new Map(), DITH = new Map();
  function discPath(r) {
    let p = DPATH.get(r); if (p) return p;
    if (DPATH.size > 600) DPATH.clear();
    p = new Path2D(); for (let dy = -r; dy <= r; dy++) { const hw = Math.floor(Math.sqrt(r * r - dy * dy)); p.rect(-hw, dy, hw * 2 + 1, 1); }
    DPATH.set(r, p); return p;
  }
  function dithPat(col, q, o) {                                           // pixels where (x + y) & 1 is q, and (o >= 0) x & 1 is o, counted from where the disc is centred
    const k = col + q + o; let p = DITH.get(k); if (p) return p;
    if (DITH.size > 400) DITH.clear();                                    // (puffs of dust come in many shades)
    const c = document.createElement('canvas'); c.width = c.height = 2; const g = c.getContext('2d'); g.fillStyle = col;
    for (let y = 0; y < 2; y++) for (let x = 0; x < 2; x++) if (((x + y) & 1) === q && (o < 0 || (x & 1) === o)) g.fillRect(x, y, 1, 1);
    p = cx.createPattern(c, 'repeat'); DITH.set(k, p); return p;
  }
  function disc(x, y, r, col, dither) {
    r = Math.round(r); if (r < 1) { cx.fillStyle = col; cx.fillRect(x, y, 1, 1); return; }
    if (x + r < 0 || x - r >= VW || y + r < 0 || y - r >= VH) return;
    if (x !== (x | 0) || y !== (y | 0)) {                                 // off the pixel grid (nothing draws one so): the old way
      cx.fillStyle = col; for (let dy = -r; dy <= r; dy++) { const hw = Math.floor(Math.sqrt(r * r - dy * dy)); if (!dither) cx.fillRect(x - hw, y + dy, hw * 2 + 1, 1); else for (let dx = -hw; dx <= hw; dx++) if (((x + dx + y + dy) & 1) === (dither & 1) && (dither < 3 || ((x + dx) & 1))) cx.fillRect(x + dx, y + dy, 1, 1); }
      return;
    }
    cx.fillStyle = !dither ? col : dithPat(col, ((dither < 3 ? dither : 1) ^ x ^ y) & 1, dither < 3 ? -1 : (1 ^ x) & 1);
    cx.translate(x, y); cx.fill(discPath(r)); cx.translate(-x, -y);
  }
  const PAL_CSS = new Map();                                              // a palette colour as the canvas wants it, made once
  const FONT = { 0: '111101101101111', 1: '010110010010111', 2: '111001111100111', 3: '111001111001111', 4: '101101111001001', 5: '111100111001111', 6: '111100111101111', 7: '111001010010010', 8: '111101111101111', 9: '111101111001111', '-': '000000111000000' };
  function digits(str, x, y, col) {
    x = Math.round(x - str.length * 4); y = Math.round(y);                // drawn at double size, to be read on a phone
    for (let pass = 0; pass < 2; pass++) for (let i = 0; i < str.length; i++) {
      const g = FONT[str[i]]; if (!g) continue;
      for (let k = 0; k < 15; k++) if (g[k] === '1') {
        const px = x + (i * 4 + (k % 3)) * 2, py = y + ((k / 3) | 0) * 2;
        if (pass === 0) { cx.fillStyle = '#141226'; cx.fillRect(px - 1, py - 1, 4, 4); } else { cx.fillStyle = col; cx.fillRect(px, py, 2, 2); }
      }
    }
  }
  // the gun of vehicle K (or its rocket pod, or gatling tip) raised to `deg`, from the vehicle's ground point x, y, on context g
  const discoArt = [0, 1, 2, 3].map(function (n) { const im = artImg('art/fx/parts/disco-' + n + '.png'); return im; });
  function drawBarrel(g, x, y, K, deg, team, flash, sc) {              // sc: 2 on the field, where everything is drawn double; 1 for the menu icon
    sc = sc || 1; const len = K.len * sc, py = K.py * sc;
    if (K.px) x += (deg > 90 ? -K.px : K.px) * sc;                       // the vehicle turns round to aim left, and the pivot goes with it
    const a = deg * Math.PI / 180, ca = Math.cos(a), sa = Math.sin(a), bx = x + ca * len, by = y - py - sa * len;
    line(x, y - py, bx, by, '#141226', sc > 1 ? 5 : true, g);
    line(x, y - py, bx, by, flash ? '#ffffff' : K.gat ? '#b4bcd2' : team.dark, sc > 1 ? 3 : false, g);
    if (K.pod) { for (let q = -2 * sc; q <= 2 * sc; q++) line(x - sa * q - ca * 2 * sc, y - py - ca * q + sa * 2 * sc, bx - sa * q, by - ca * q, Math.abs(q) === 2 * sc ? '#141226' : flash ? '#ffffff' : Math.abs(q) >= sc ? team.main : team.dark, false, g); g.fillStyle = '#141226'; g.fillRect(Math.round(bx) - sc, Math.round(by) - sc, 2 * sc, 2 * sc); }   // a rocket pod, not a barrel
    if (K.gat) { g.fillStyle = '#141226'; g.fillRect(Math.round(bx) - sc - (sc >> 1), Math.round(by) - sc - (sc >> 1), 3 * sc, 3 * sc); g.fillStyle = '#f7eedd'; g.fillRect(Math.round(bx) - ((time * 30 | 0) & 1) * sc, Math.round(by), sc, sc); }
  }
  // a vehicle for the setup menu: facing right with its gun raised 35 degrees, as an image URL
  const tankIco = {};
  function tankIcon(team, kind, accent) {
    const key = team.name + kind + (accent && accent !== team ? accent.name : ''); if (tankIco[key]) return tankIco[key];
    const spr = tankSprite(team, kind, false, accent), c = document.createElement('canvas'); c.width = 40; c.height = 32;
    const g = c.getContext('2d'); drawBarrel(g, 14, 32, KINDS[kind], 35, team, false, 2); g.drawImage(spr, 0, 32 - spr.height);
    return (tankIco[key] = c.toDataURL());
  }
  // the same sprite, knocked about: n scorched dents (always the same ones for a given tank, so they build up as it is hit)
  function battered(spr, seed, n, flip) {
    const key = seed + '_' + n; spr.bat = spr.bat || {}; if (spr.bat[key]) return spr.bat[key];
    const c = document.createElement('canvas'); c.width = spr.width; c.height = spr.height; const g = c.getContext('2d'), r = rngOf(seed * 97 + 13);
    g.drawImage(spr, 0, 0); g.globalCompositeOperation = 'source-atop';
    for (let i = 0; i < n; i++) {
      const x0 = 2 + (r() * 25 | 0), x = flip ? 28 - x0 : x0, y = 1 + (r() * Math.max(1, spr.height - 6) | 0), big = r() < 0.4;
      g.fillStyle = 'rgba(70,40,34,.75)'; g.fillRect(x - 1, y - 1, big ? 5 : 4, big ? 4 : 3); g.fillRect(x, y - 2, big ? 3 : 2, big ? 6 : 5);
      g.fillStyle = '#1c1826'; g.fillRect(x, y, big ? 3 : 2, big ? 2 : 1); g.fillRect(x + 1, y - 1, 1, big ? 4 : 3);
      g.fillStyle = '#c8ccd8'; g.fillRect(x + (big ? 3 : 2), y - 1, 1, 1);
    }
    return (spr.bat[key] = c);
  }
  function drawTank(t) {
    const x = t.x - camXi, y = t.y - camYi, a = t.a * Math.PI / 180, K = KINDS[t.kind || 0], ca = Math.cos(a), sa = Math.sin(a), body = bodyCol(t), dents = Math.min(9, (100 - t.hp) / 10 | 0), spr0 = tankSprite(body, t.kind || 0, t.a > 90, t.team), spr = dents > 0 ? battered(spr0, tanks.indexOf(t) + 1, dents, t.a > 90) : spr0;
    const sh2 = spr.height;
    drawBarrel(cx, x, y, K, t.a, body, t.flash > 0, 2);
    cx.drawImage(spr, x - 14, y - sh2);
    if (t.emp) empMark(t, x, y);                                          // knocked offline by an EMP (11c-emp-portal.js)
    if (t.hp < 25) for (let i = 0; i < 4; i++) { const fx = x - 9 + i * 6 + ((i * 7 + tanks.indexOf(t) * 3) % 4), fh = 3 + ((time * 14 + i * 2.3) % 4 | 0), fy = y - sh2 + 3 + (i & 1) * 3; cx.fillStyle = '#d8483e'; cx.fillRect(fx - 1, fy - fh, 3, fh + 1); cx.fillStyle = '#ff9a3c'; cx.fillRect(fx, fy - fh + 1, 2, fh); cx.fillStyle = '#ffe27a'; cx.fillRect(fx, fy - 1, 1, 2); }   // burning
    if (t.flash > 0 && ((t.flash * 20) | 0) & 1) { cx.fillStyle = 'rgba(255,255,255,.75)'; cx.fillRect(x - 12, y - sh2 + 2, 26, sh2 - 4); }
    if (t.chute) {
      line(x - 16, y - 42, x - 6, y - 16, '#b9aecf'); line(x + 16, y - 42, x + 6, y - 16, '#b9aecf');
      for (let dx = -18; dx <= 18; dx++) { const hy = Math.round(Math.sqrt(324 - dx * dx) * 0.7); cx.fillStyle = ((dx + 18) / 6 | 0) & 1 ? '#e0524a' : '#f7eedd'; cx.fillRect(x + dx, y - 44 - hy, 1, hy + 1); }
    }
    shDraw(t, x, y, sh2);                                                 // its shield, point-defence turret and tracers (12c-shields.js)
    if (t.flash > 0 && ((t.flash * 20) | 0) & 1) { cx.fillStyle = 'rgba(255,255,255,.75)'; cx.fillRect(x - 12, y - 14, 26, 12); }
  }
  // Flash lighting. Each light casts rays outward through the air; a ray lights the first few pixels of
  // whatever ground it strikes and stops there, so only surfaces facing the blast light up and anything
  // behind a ridge stays in shadow. Water lets light through and glints a little.
  const DEPTH = [1, 1, 0.92, 0.82, 0.7, 0.58, 0.46, 0.34, 0.22, 0.12];
  // Most of a ray's way is through air, and a ray going up can only meet ground that stands higher than it is: hiR[x] is the top of the
  // highest ground from column x rightward, hiL[x] from x leftward, so a rising ray above that has nothing left to light and is let go.
  let hiR = null, hiL = null;
  function castLights() {
    if (!lights.length) { if (lumUsed) { lum.fill(0); lumUsed = false; } return; }
    lum.fill(0); lumUsed = true;
    if (!hiR || hiR.length !== W) { hiR = new Int32Array(W); hiL = new Int32Array(W); }
    for (let x = 0; x < W; x++) { let y = 0; while (y < H && (G[y * W + x] & 7) === AIR) y++; hiR[x] = hiL[x] = y; }
    for (let x = W - 2; x >= 0; x--) if (hiR[x + 1] < hiR[x]) hiR[x] = hiR[x + 1];
    for (let x = 1; x < W; x++) if (hiL[x - 1] < hiL[x]) hiL[x] = hiL[x - 1];
    for (let i = 0; i < lights.length; i++) {
      const L = lights[i], f = 1 - L.t / L.dur, a = f * Math.sqrt(f) * 255 * L.k, R = L.r, pen = L.pen || 10, n = Math.ceil(6.283 * R * (R > 160 ? 0.9 : 1.2));
      // Light is drawn in steps of 16 (drawTerrain), so a ray is followed only as far as it is still that bright, a light too faint to
      // show anywhere is passed over, and so is one whose reach is wholly out of view: the frame comes out the same, for less work.
      const top = a * 1.5; if (top < 16) continue;
      const reach = Math.min(R, R * (1 - 16 / top) + 1);
      if (L.x + reach + 2 < camXi || L.x - reach - 2 > camXi + VW || L.y + reach + 2 < camYi || L.y - reach - 2 > camYi + VH) continue;
      for (let k = 0; k < n; k++) {
        const ang = k / n * 6.283, dx = Math.cos(ang), dy = Math.sin(ang), up = dy <= 0, hi = dx >= 0 ? hiR : hiL; let x = L.x + 0.5, y = L.y + 0.5, depth = 0;
        for (let d = 1; d < reach; d++) {
          x += dx; y += dy; const ix = Math.floor(x), iy = Math.floor(y);
          if (ix < 0 || ix >= W || iy >= H) break; if (iy < 0) { if (up) break; continue; }
          const m = G[iy * W + ix] & 7;
          if (m === AIR) { if (depth || (up && iy < hi[ix])) break; continue; }
          let v = Math.min(255, a * 1.5 * (1 - d / R));
          if (m === WATER || m === FIRE) v *= 0.3; else v *= DEPTH[(depth++ * 10 / pen) | 0];
          const vx = ix - camXi, vy = iy - camYi;
          if (vx >= 0 && vx < VW && vy >= 0 && vy < VH) { const j = vy * VW + vx; if (lum[j] < v) lum[j] = v; }
          if (depth >= pen) break;
        }
      }
    }
  }
  function drawTerrain() {
    castLights(); blinkFrame();
    // only the part of the frame that is in view is worked out and copied across: at the usual zoom that is under half of it
    const wx0 = Math.max(0, Math.floor(camOX) - 4), wx1 = Math.min(VW, Math.ceil(camOX + VW / zEff) + 4), wy0 = Math.max(0, Math.floor(camOY) - 4), wy1 = Math.min(VH, Math.ceil(camOY + VH / zEff) + 4);
    const x0 = Math.max(wx0, -camXi), x1 = Math.min(wx1, W - camXi);
    for (let vy = wy0; vy < wy1; vy++) {
      const wy = vy + camYi, p = vy * VW;
      if (wy < 0 || wy >= H || x1 <= x0) { buf.fill(0, p + wx0, p + wx1); continue; }
      const row = wy * W + camXi;
      if (x0 > wx0) buf.fill(0, p + wx0, p + x0);
      for (let vx = x0; vx < x1; vx++) {
        const c = G[row + vx];
        let col = c === 0 ? 0 : ((c & 7) === WATER && (wy === 0 || G[row + vx - W] === 0)) ? WSURF : (c & 7) === FIRE ? PAL[FIRE | Math.min(7, (c >> 3) + (((vx * 7 + wy * 3 + (tickN >> 1)) & 3) === 0 ? 2 : 0)) << 3] : PAL[c];
        if (blinkAny && c === LIT && blinkDark[cityBld[row + vx - wy * W] & 255]) col = PAL[GLASS];   // this tower's lights are out for a moment
        if (lumUsed && col !== 0) {
          const l = lum[p + vx] & 0xf0;                                  // stepped, to keep the pixel look
          if (l) { const r = col & 255, g = col >> 8 & 255, b = col >> 16 & 255; col = ((col & 0xff000000) | (b + ((Math.max(b, 170) - b) * l >> 8)) << 16 | (g + ((235 - g) * l >> 8)) << 8 | (r + ((255 - r) * l >> 8))) >>> 0; }
        }
        buf[p + vx] = col;
      }
      if (x1 < wx1) buf.fill(0, p + x1, p + wx1);
    }
    const ww = wx1 - wx0, wh = wy1 - wy0; if (ww > 0 && wh > 0) { tctx.putImageData(img, 0, 0, wx0, wy0, ww, wh); cx.drawImage(tcv, wx0, wy0, ww, wh, wx0, wy0, ww, wh); }
  }
  function draw() {
    camXi = Math.round(camX + (shake ? (vrnd() - 0.5) * shake : 0)); camYi = Math.round(camY + (shake ? (vrnd() - 0.5) * shake : 0));
    fgx.clearRect(Math.floor(camOX) - 8, Math.floor(camOY) - 8, Math.ceil(VW / zEff) + 16, Math.ceil(VH / zEff) + 16);   // just the view, with a margin
    inBg(function () {
    cx.drawImage(sky, 0, 0);
    if (skyFlash > 0) { cx.fillStyle = 'rgba(220,230,255,' + (skyFlash * 0.55).toFixed(3) + ')'; cx.fillRect(0, 0, VW, VH); }
    for (let i = 0; i < clouds.length; i++) cx.drawImage(clouds[i].c, Math.round(clouds[i].x), clouds[i].y - Math.round((camY - (H - VH)) * 0.15));
    if (ENV.sky === 'jello') fridgeBuild(); else if (ENV.sky === 'yard') yardBuild(); else kitBuild();
    for (let i = 0; i < hills.length; i++) { const h = hills[i]; const ox = -Math.round(clamp(camX * h.par + 40, 0, 260)), oy = -Math.round((camY - (H - VH)) * h.par), hd = hillsDark[i]; cx.drawImage(hd && hd.src === h.c && cityDarkNow() ? hd.c : h.c, ox, oy); if (ENV.sky === 'cheese') drawRoom(i, ox, oy); else if (ENV.sky === 'yard') drawYard(i, ox, oy); else drawKit(i, ox, oy); }
    if (ENV.sky === 'cheese') drawMouse();
    for (let i = 0; i < ufos.length; i++) {                               // in the sky, behind the ground
      const u = ufos[i], x = Math.round(u.x), y = Math.round(u.y), w = u.big ? 9 : 6, bl = (tickN >> 3);
      cx.fillStyle = '#141226'; cx.fillRect(x - w - 1, y - 1, w * 2 + 3, 4); cx.fillRect(x - 3, y - 5, 7, 5);
      cx.fillStyle = '#4ff0ff'; cx.fillRect(x - 2, y - 4, 5, 3); cx.fillStyle = '#c8fbff'; cx.fillRect(x - 2, y - 4, 2, 1);
      cx.fillStyle = '#9aa3b4'; cx.fillRect(x - w, y, w * 2 + 1, 2); cx.fillStyle = '#d8dce8'; cx.fillRect(x - w + 1, y, w * 2 - 1, 1);
      for (let k = -w + 1; k < w; k += 3) { cx.fillStyle = ((k + bl) % 3 + 3) % 3 === 0 ? '#ffe14f' : ((k + bl) % 3 + 3) % 3 === 1 ? '#ff4fd8' : '#7dff5a'; cx.fillRect(x + k, y + 1, 1, 1); }
      if ((bl & 3) === 0) { cx.fillStyle = 'rgba(79,240,255,.35)'; cx.fillRect(x - 1, y + 3, 3, 2); }
    }
    });
    if (fsN || fsSmoke.length) drawShow();                                // the FIREWORKS SHOW's stars, behind the tanks and the ground (09e-fireworks-show.js)
    for (let i = 0; i < tanks.length; i++) if (tanks[i].alive && !scrHid(tanks[i])) drawTank(tanks[i]);   // one in a smoke screen is not drawn at all (12d-smoke.js)
    drawTerrain();
    if (!paused) stepWeeds(); if (weeds.length) drawWeeds();                  // the Desert's tumbleweeds, over the ground (16c-tumbleweeds.js)
    for (let i = 0; i < tanks.length; i++) if (tanks[i].alive && !scrHid(tanks[i])) drawBuried(tanks[i]);   // a tank under dirt shows through it, to whoever may see it (12b-buried.js)
    if (VW > W) { cx.fillStyle = 'rgba(12,10,30,.55)'; cx.fillRect(0, 0, -camXi, VH); cx.fillRect(W - camXi, 0, VW - (W - camXi), VH); }
    for (let i = 0; i < smokes.length; i++) {
      const m = smokes[i]; if (m.wait > 0) continue;
      const p = 1 - m.life / m.max, x = Math.round(m.x) - camXi, y = Math.round(m.y) - camYi;
      disc(x, y, m.r * (0.55 + p * 0.9), m.col ? m.col : m.hot && p < 0.12 ? '#ff9a3c' : m.hot && p < 0.22 ? '#8a4a50' : p < 0.55 ? '#4e4660' : '#6a6480', p < 0.3 ? 0 : p < 0.65 ? 1 + ((x + y) & 1) : 3);
    }
    for (let i = 0; i < grains.length; i++) { const g = grains[i], c = PAL[g.c & 63]; let k = PAL_CSS.get(c); if (!k) { if (PAL_CSS.size > 400) PAL_CSS.clear(); k = 'rgb(' + (c & 255) + ',' + (c >> 8 & 255) + ',' + (c >> 16 & 255) + ')'; PAL_CSS.set(c, k); } cx.fillStyle = k; cx.fillRect((g.x | 0) - camXi - (g.sz >> 1), (g.y | 0) - camYi - (g.sz ? g.sz - 1 : 0), g.sz || 1, g.sz || 1); }
    for (let i = 0; i < sparks.length; i++) { const p = sparks[i]; cx.fillStyle = p.hot ? HEAT[Math.min(4, (p.life / p.max * 5) | 0)] : p.col; cx.fillRect((p.x | 0) - camXi, (p.y | 0) - camYi, 1, 1); }
    drawWater();                                                          // storm clouds, rain and geyser spray (10b-water.js)
    for (let i = 0; i < shots.length; i++) {
      const s = shots[i], x = Math.round(s.x) - camXi, y = Math.round(s.y) - camYi;
      const yT = Math.ceil(camOY), dbl = y >= yT + 2 && (s.w.drone || s.w.disco || s.roll);          // these three are small drawings: scaled up two to one about the shell
      if (y >= yT + 2 && airOwns(s)) continue;                            // the drone, the Tomahawk, the guided bomb, the gunship's tracers: drawn by drawAir (10c-air.js)
      if (y >= yT + 2 && s.w.fwk) continue;                               // fireworks: drawn by drawFw (09d-fireworks.js)
      if (dbl) { cx.save(); cx.translate(x, y); cx.scale(2, 2); cx.translate(-x, -y); }
      if (s.w.drone && y >= yT + 2) {
        cx.fillStyle = '#141226'; cx.fillRect(x - 3, y - 2, 7, 4); cx.fillStyle = '#8a88a0'; cx.fillRect(x - 2, y - 1, 5, 2);
        cx.fillStyle = (tickN >> 2) & 1 ? '#ff4f4f' : (s.own ? s.own.team.lite : '#fff3c4'); cx.fillRect(x + (s.vx < 0 ? -2 : 2), y - 1, 1, 1);
        cx.fillStyle = '#d8d2e8'; cx.fillRect(x - ((tickN & 1) ? 4 : 2), y - 3, (tickN & 1) ? 9 : 5, 1); cx.restore(); continue;
      }
      if (s.w.disco && y >= yT + 2) { cx.fillStyle = '#141226'; cx.fillRect(x - 1, y - 1, 3, 3); cx.fillStyle = NEON[((s.hue || 0) + (tickN >> 2)) % NEON.length]; cx.fillRect(x, y, 1, 1); if (tickN % 3 === 0) sparks.push({ x: s.x, y: s.y, vx: 0, vy: 0, life: 0.3, col: NEON[((s.hue || 0) + (tickN >> 2)) % NEON.length], g: 0.1 }); cx.restore(); continue; }
      if (s.roll && y >= yT + 2) { cx.fillStyle = '#141226'; cx.fillRect(x - 2, y - 3, 5, 5); cx.fillStyle = '#8a88a0'; cx.fillRect(x - 1, y - 2, 3, 3); const q = (s.roll.dist >> 1) & 3; cx.fillStyle = '#fff3c4'; cx.fillRect(x - 1 + (q === 1 || q === 2 ? 2 : 0), y - 2 + (q > 1 ? 2 : 0), 1, 1); if (s.roll.rest && (s.roll.rest - 1) % ROLL.beep < 5) { cx.fillStyle = '#ff4a3c'; cx.fillRect(x, y - 1, 1, 1); } cx.restore(); continue; }   // at rest its light blinks with each beep
      if (y < yT + 2) { cx.fillStyle = '#fff3c4'; const ax = clamp(x, camOX + 6, camOX + VW / zEff - 8) | 0; cx.fillRect(ax, yT + 3, 2, 2); cx.fillRect(ax - 2, yT + 5, 6, 2); cx.fillRect(ax - 4, yT + 7, 10, 2); digits(String(Math.min(999, Math.round(yT + camYi - s.y))), ax + 1, yT + 13, '#fff3c4'); continue; }   // above the top of the view: an arrow, and how far up
      drawProjectile(cx, s, x, y);                                        // a shell, bomb, rocket... pointed along its flight (16b-projectiles.js)
    }
    for (let i = 0; i < booms.length; i++) {
      const b = booms[i], p = b.t / (b.dur || 0.55), x = Math.round(b.x) - camXi, y = Math.round(b.y) - camYi, r = b.r * Math.min(1, p / 0.22);
      if (b.kind === 'fire') {
        if (p < 0.7) disc(x, y, r, p < 0.45 ? '#d8483e' : '#5a4660', p < 0.45 ? 0 : 2);
        if (p < 0.5) disc(x, y, r * 0.78, '#ff9a3c', p > 0.38 ? 1 : 0);
        if (p < 0.34) disc(x, y, r * 0.52, '#ffe27a');
        if (p < 0.18) disc(x, y, r * 0.3, '#ffffff');
      } else if (b.kind === 'nuke') {
        const R0 = b.r, rr = R0 * (0.45 + 0.55 * Math.min(1, p / 0.45)), rise = p > 0.45 ? Math.round((p - 0.45) * R0 * 0.9) : 0, fl = ((b.t * 30) | 0) & 1;
        if (p < 0.07) disc(x, y, R0 * 1.7, '#ffffff', 1 + fl);
        if (p < 0.85) disc(x, y - rise, rr * (p > 0.6 ? 1 - (p - 0.6) * 1.2 : 1), p < 0.5 ? '#d8483e' : '#7a2430', p < 0.6 ? 0 : p < 0.74 ? 1 + fl : 3);
        if (p < 0.64) disc(x, y - rise, rr * 0.8, '#ff9a3c', p > 0.52 ? 1 + fl : 0);
        if (p < 0.48) disc(x, y - rise, rr * 0.6, '#ffe27a', p > 0.4 ? 1 + fl : 0);
        if (p < 0.34) disc(x, y, rr * (p < 0.1 ? 0.9 : 0.4), '#ffffff');
        const q = p / 0.6;
        if (q < 1) {                                                      // the shock ring
          const ring = R0 * (0.6 + 2.8 * q), n = Math.ceil(ring * 6.283); cx.fillStyle = q < 0.45 ? '#ffffff' : '#d8d2e8';
          for (let k = 0; k < n; k++) { if (q > 0.5 && (k & 1)) continue; if (q > 0.8 && (k & 2)) continue; const a = k / n * 6.283, px = Math.round(x + Math.cos(a) * ring), py = Math.round(y + Math.sin(a) * ring); if (px < -2 || px >= VW || py < -2 || py >= VH) continue; cx.fillRect(px, py, q < 0.3 ? 2 : 1, q < 0.3 ? 2 : 1); }
        }
      } else if (b.kind === 'disco') {
        if (p < 0.75) disc(x, y, r, ((b.t * 24) | 0) & 1 ? b.col2 : b.col, p < 0.4 ? 0 : 1 + ((b.t * 30) & 1));
        if (p < 0.35) disc(x, y, r * 0.5, '#ffffff');
      } else if (p < 0.5) disc(x, y, r, b.kind === 'water' ? '#bfe6ff' : b.kind === 'mud' ? '#8a7a5a' : '#d0a070', 1 + ((b.t * 30) & 1));
    }
    for (let i = 0; i < bullets.length; i++) { const b = bullets[i], x = Math.round(b.x) - camXi, y = Math.round(b.y) - camYi; if (b.w) { drawProjectile(cx, b, x, y); continue; } cx.fillStyle = '#ff9a3c'; cx.fillRect(Math.round(b.x - b.vx * 0.008) - camXi, Math.round(b.y - b.vy * 0.008) - camYi, 2, 2); cx.fillStyle = '#ffe27a'; cx.fillRect(x, y, 2, 2); }   // a weapon's pellets and bolts (b.w) have their own look
    if (screens.length) scrDraw();                                        // smoke screens, over every shot, blast and tank in them (12d-smoke.js)
    for (let i = 0; i < tanks.length; i++) {                              // tracer beacons: a blinking marker where the tracer came down
      const t = tanks[i], B = t.beacon; if (!B || !t.alive) continue;
      const x = B.x - camXi, y = B.y - camYi, on = ((time * 4) | 0) & 1;
      cx.fillStyle = '#141226'; cx.fillRect(x - 2, y - 6, 5, 5); cx.fillStyle = on ? '#ffffff' : t.team.lite; cx.fillRect(x - 1, y - 5, 3, 3); cx.fillStyle = t.team.main; cx.fillRect(x, y - 1, 1, 2);
      if (on) { cx.fillStyle = t.team.lite; for (let k = 9; k < 30; k += 4) cx.fillRect(x, y - k, 1, 2); }
    }
    for (let i = 0; i < mines.length; i++) {
      const m = mines[i], x = m.x - camXi, y = m.y - camYi;
      cx.fillStyle = '#141226'; cx.fillRect(x - 2, y - 2, 5, 3); cx.fillStyle = '#5d6472'; cx.fillRect(x - 1, y - 1, 3, 1);
      cx.fillStyle = m.fuse >= 0 || (m.t > 1 && ((time * 2.5) | 0) & 1) ? '#ff4f4f' : m.own ? m.own.team.main : '#8a88a0'; cx.fillRect(x, y - 2, 1, 1);
    }
    drawAir();                                                            // aircraft, the laser spot, and the air weapons' sprites over their shots (10c-air.js)
    for (let i = 0; i < strikes.length; i++) {
      const k = strikes[i], x = Math.round(k.x) - camXi, gy = Math.round(k.gy || groundAt(k.x)) - camYi, fl = ((k.t * 30) | 0) & 1;
      if (k.kind === 'rod') {
        if (!k.go) { cx.fillStyle = fl ? '#ffe14f' : '#fff3c4'; for (let y = (tickN & 3); y < gy; y += 6) cx.fillRect(x, y, 1, 2); }
        else { const ry = Math.round(k.ry) - camYi; cx.fillStyle = '#ff9a3c'; cx.fillRect(x - 2, ry - 110, 5, 110); cx.fillStyle = '#ffe27a'; cx.fillRect(x - 1, ry - 70, 3, 70); cx.fillStyle = '#141226'; cx.fillRect(x - 2, ry - 36, 5, 38); cx.fillStyle = '#ffffff'; cx.fillRect(x - 1, ry - 35, 3, 36); }
      } else if (k.kind === 'ion') {
        if (!k.go) { cx.fillStyle = fl ? '#4ff0ff' : '#ffffff'; cx.fillRect(x, 0, 1, gy); if (k.t > 0.5) { cx.fillRect(x - 6, 0, 1, gy); cx.fillRect(x + 6, 0, 1, gy); } }
        else {
          const w = 15 - (fl ? 1 : 0);
          for (let dx = -w - 3; dx <= w + 3; dx++) { const a = Math.abs(dx); if (a > w && ((dx + tickN) & 1)) continue; cx.fillStyle = a < 5 ? '#ffffff' : a < 10 ? '#c8fbff' : a <= w ? '#4ff0ff' : '#2a8fd8'; cx.fillRect(x + dx, 0, 1, gy + 3 - (a >> 2)); }
          disc(x, gy, 9 + (fl ? 2 : 0), '#ffffff'); disc(x, gy, 15, '#c8fbff', 1 + fl);
        }
      }
    }
    for (let i = 0; i < balls.length; i++) {
      const B = balls[i], x = Math.round(B.x) - camXi, y = Math.round(B.y) - camYi, sp = tickN >> 2;
      if (B.t >= 0.8) for (let k = 0; k < 6; k++) {                        // spinning rays
        const a = k * 1.047 + time * 2.4; cx.fillStyle = NEON[(k + sp) % NEON.length];
        for (let d = 18; d < 78; d += 3) if ((d + sp) & 1) cx.fillRect(Math.round(x + Math.cos(a) * d), Math.round(y + Math.sin(a) * d), 2, 2);
      }
      const dim = discoArt[(tickN >> 3) & 3]; if (dim.naturalWidth) {
        cx.drawImage(dim, x - 16, y - 16);
        for (let k = 0; k < 5; k++) {                                       // glints: four-point stars that flare up on a tile and die away, each on its own beat
          const ph = (tickN + k * 13) % 34, step = ((tickN + k * 13) / 34 | 0) * 7 + k * 3, h = Math.sin(step * 12.9898 + k * 78.233) * 43758.5453, r1 = h - Math.floor(h), r2 = (h * 13.7) - Math.floor(h * 13.7);
          if (ph > 16) continue; const gr = r1 * 12, ga = r2 * 6.283, gx = Math.round(x + Math.cos(ga) * gr), gy = Math.round(y + 1 + Math.sin(ga) * gr), L = ph < 8 ? 1 + (ph >> 1) : 1 + ((16 - ph) >> 1);
          cx.fillStyle = k & 1 ? NEON[(k + sp) % NEON.length] : '#ffffff'; cx.fillRect(gx - L, gy, L * 2 + 1, 1); cx.fillRect(gx, gy - L, 1, L * 2 + 1); cx.fillStyle = '#ffffff'; cx.fillRect(gx, gy, 1, 1);
        }
        for (let k = 0; k < 14; k++) {                                      // shimmer: flecks of coloured light drifting round it, winking
          const a2 = k * 0.449 + time * (0.5 + (k % 3) * 0.25) * (k & 1 ? 1 : -1), d2 = 20 + ((k * 7) % 5) * 5 + Math.sin(time * 2 + k) * 3;
          if (((tickN >> 2) + k * 5) % 7 < 3) continue; cx.fillStyle = k % 4 === 0 ? '#ffffff' : NEON[k % NEON.length]; cx.fillRect(Math.round(x + Math.cos(a2) * d2), Math.round(y + Math.sin(a2) * d2 * 0.8), 1, 1);
        }
        continue;
      }   // the painted mirror ball, four frames of spin; the old drawn one below until it has loaded
      disc(x, y, 5, '#141226'); disc(x, y, 4, '#8a94a6');
      for (let dy = -3; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++) { if (dx * dx + dy * dy > 10) continue; const q = (dx + dy * 2 + sp) % 5; if (((dx + sp) & 1) === (dy & 1)) { cx.fillStyle = q === 0 ? '#ffffff' : q === 2 ? NEON[(dx + dy + sp + 12) % NEON.length] : '#c8d0e0'; cx.fillRect(x + dx, y + dy, 1, 1); } }
      cx.fillStyle = '#ffffff'; cx.fillRect(x - 2, y - 2, 1, 1);
    }
    if (digs.length) drawDigs();                                          // the digging tools at work (11b-diggers.js)
    if (portals.length || epFx.length) drawEmpPortal();                   // EMP rings and portals (11c-emp-portal.js)
    if (eRods.length || eNets.length || eFx.length) drawElec();           // electric bolts, poles and nets (11d-electric.js)
    if (sfw.length) drawSfw();                                            // the cluster bomb's canister, skeets and slugs (09c-mirv-cluster.js)
    if (fsRacks.length) drawRacks();                                      // the FIREWORKS SHOW's launcher racks (09e-fireworks-show.js)
    if (fwStars.length || fwFl.length || fws.length || shots.length) drawFw();   // fireworks: their shells, the finale's tubes, the stars of the breaks (09d-fireworks.js)
    if (screens.length || fsRacks.length) drawSeen();                     // over smoke and racks: a tank this device may see through them (12b-buried.js)
    for (let i = 0; i < cones.length; i++) {
      const k = cones[i], p = k.t / 0.32, x0 = Math.round(k.x) - camXi, y0 = Math.round(k.y) - camYi, L = k.L * Math.min(1, p / 0.25 + 0.3);
      for (let d = 1; d <= L; d++) { const hw = 3 + d * 0.42; for (let q = -hw; q <= hw; q++) { const px = Math.round(x0 + k.c * d - k.s * q * -1 * 0 + q * k.s), py = Math.round(y0 - k.s * d + q * k.c); if (p > 0.45 && ((px + py + tickN) & 1)) continue; if (p > 0.75 && (px & 1)) continue; cx.fillStyle = Math.abs(q) < hw * 0.35 ? '#ffffff' : Math.abs(q) < hw * 0.7 ? '#c8fbff' : ((d + tickN) & 3) ? '#4ff0ff' : '#ff4fd8'; cx.fillRect(px, py, 1, 1); } }
    }
    for (let i = 0; i < beams.length; i++) {
      const b = beams[i], p = b.t / 0.35;
      if (p < 0.6) line(b.x0 - camXi, b.y0 - camYi, b.x1 - camXi, b.y1 - camYi, p < 0.3 ? '#ffe27a' : '#ff9a3c', p < 0.45);
      if (p < 0.4 || ((b.t * 60) | 0) & 1) line(b.x0 - camXi, b.y0 - camYi, b.x1 - camXi, b.y1 - camYi, p < 0.5 ? '#ffffff' : '#ffe27a', false);
    }
    if (cur >= 0 && tanks[cur] && tanks[cur].trace && (state === 'aim' || state === 'flight')) {   // the last tracer's path
      const tr = tanks[cur].trace; cx.fillStyle = tanks[cur].team.lite;
      for (let k = 0; k < tr.length; k += 2) if ((k & 2) === 0 || k > tr.length - 8) cx.fillRect(tr[k] - camXi, tr[k + 1] - camYi, 1, 1);
    }
    // aim guide and turn marker
    if (state === 'aim' && cur >= 0 && (!vol || volMarks())) {           // a volley: ticks over the tanks that are READY, the marker only over whoever is setting a shot here
      const t = tanks[cur], x = scrMarkX(t) - camXi, y = t.y - camYi, bob = Math.round(Math.sin(time * 6));   // scrMarkX: over the middle of a smoke screen it is in (12d-smoke.js)
      cx.save(); cx.translate(x - 6, y - 60 + bob * 2); cx.scale(2, 2);
      cx.fillStyle = '#141226'; cx.fillRect(0, 0, 7, 3); cx.fillRect(1, 3, 5, 2); cx.fillRect(2, 5, 3, 2);
      cx.fillStyle = t.team.lite; cx.fillRect(1, 1, 5, 1); cx.fillRect(2, 2, 3, 2); cx.fillRect(3, 4, 1, 2); cx.restore();
      if (!t.cpu && !scrHid(t)) {                                         // in smoke, and not to be seen here: no guide to give it away
        const m = muzzle(t), see = seeThru(t), v = speedOf(t.p) * (WEAPONS[t.w].vk || 1); let px = m.x, py = m.y, vx = m.c * v, vy = -m.s * v;
        const beam = WEAPONS[t.w].beam || WEAPONS[t.w].cone || WEAPONS[t.w].pellets || WEAPONS[t.w].bolt || WEAPONS[t.w].bore; if (WEAPONS[t.w].gun) { const v2 = speedOf(100); vx = m.c * v2; vy = -m.s * v2; }
        for (let k = 1; k <= 30; k++) { if (beam) { vx = m.c * 110; vy = -m.s * 110; } else { vy += GRAV * DT; vx += wind * WIND_K * DT; } px += vx * DT; py += vy * DT; if (k % 5 === 0 && (see || !(screens.length && scrAt(px, py)))) { const dx = Math.round(px) - camXi, dy = Math.round(py) - camYi; cx.fillStyle = 'rgba(20,18,38,.5)'; cx.fillRect(dx - 2, dy - 1, 6, 4); cx.fillRect(dx - 1, dy - 2, 4, 6); cx.fillStyle = k % 10 ? '#f2e6bc' : '#ffffff'; cx.fillRect(dx, dy, 2, 2); } }   // four pixels, no outline: a soft shade under each darkens whatever is behind, so it shows on pale sky too
      }
    }
    if (hpShow && hpShow.alive && !scrHid(hpShow)) {                                      // the tapped tank's health (and shield), over its head
      const t = hpShow, x = t.x - camXi, y = t.y - camYi - Math.max(KINDS[t.kind || 0].hh * 2, 16) - 22;
      cx.fillStyle = '#141226'; cx.fillRect(x - 18, y - 1, 38, t.sh ? 11 : 8); cx.fillStyle = '#3a3850'; cx.fillRect(x - 16, y + 1, 34, 4);
      cx.fillStyle = t.hp > 50 ? '#5cd86a' : t.hp > 25 ? '#ffce5c' : '#e0524a'; cx.fillRect(x - 16, y + 1, Math.max(1, Math.round(34 * clamp(t.hp, 0, 100) / 100)), 4);
      if (t.sh) { cx.fillStyle = '#3a3850'; cx.fillRect(x - 16, y + 6, 34, 2); cx.fillStyle = t.sh.col; cx.fillRect(x - 16, y + 6, Math.round(34 * clamp(t.sh.hp / t.sh.max, 0, 1)), 2); }
      digits(String(Math.max(0, Math.ceil(t.hp))), x + 1, y - 13, t.team.lite);
    }
    drawWeather();
    for (let i = 0; i < floats.length; i++) { const f = floats[i]; if (f.tank && scrHid(f.tank)) continue; digits('-' + f.n, f.x - camXi, f.y - camYi - f.t * 14, f.t > 1 && ((f.t * 20) | 0) & 1 ? '#141226' : f.col); }
  }

  // ---------- HUD ----------
  function el(id) { return document.getElementById(id); }
  let hudDirty = true;
  // speech: DOM labels pinned over the tanks, so the lettering stays sharp
  const sayBox = document.getElementById('says');
  function drawSays(dt) {
    const K = S / DPR, Z = pxK(); let h = '';
    for (let i = says.length - 1; i >= 0; i--) {
      const q = says[i]; q.t += dt; if (q.t > q.dur) { says.splice(i, 1); continue; }
      if (q.tank.alive) { q.x = scrHid(q.tank) ? scrMarkX(q.tank) : q.tank.x; q.y = q.tank.y; }   // a tank in smoke speaks from the middle of the cloud, not from where it really is
      const rise = q.kind === 'pay' ? 64 + q.t * 5 : q.kind === 'die' ? 40 + q.t * 7 : 62, op = q.t < 0.15 ? q.t / 0.15 : q.t > q.dur - 0.5 ? (q.dur - q.t) / 0.5 : 1;
      const sx = clamp((q.x - camXi - camOX) * Z, 150, window.innerWidth - 150), sy = Math.max(64, (q.y - camYi - camOY) * Z - rise * K);
      h += '<div class="say ' + q.kind + '" style="left:' + sx.toFixed(1) + 'px;top:' + sy.toFixed(1) + 'px;opacity:' + op.toFixed(2) + (q.col ? ';color:' + q.col : '') + '">' + q.text + '</div>';
    }
    if (h !== drawSays.last) { sayBox.innerHTML = h; drawSays.last = h; }
  }
  function banner(text, col) { const b = el('banner'); b.textContent = text; b.style.color = col || ''; b.classList.add('on'); bannerT = 1.6; }
  function buildTankHud() {
    el('tanks').className = tanks.length > 4 ? 'many' : '';
    el('tanks').innerHTML = tanks.map(function (t, i) {
      return '<div class="tk" id="tk' + i + '"><i style="background:' + t.team.main + '"></i><span>' + esc(tName(t)) + (opts.teams === 'on' ? '<em> ' + 'ABCD'[t.side - 10] + '</em>' : t.cpu ? '<em> CPU</em>' : '') + '</span></div>';
    }).join('');
  }
  function drawHud() {
    if (!hudDirty) return; hudDirty = false;
    const ph = state === 'shop' || state === 'util';                     // the cards over the new field (20-rounds-and-shop.js); mini: tucked away, the field's bar shown
    document.body.className = 'mode-' + (ph ? 'menu shop' + (mini ? ' mini' : '') : state === 'menu' || state === 'over' ? state : 'play') + (paused ? ' paused' : '') + (watch ? ' watch' : '');
    if (state === 'menu') return;
    tanks.forEach(function (t, i) { const e = el('tk' + i); if (!e) return; e.className = 'tk' + (t.alive ? '' : ' dead') + ((vol ? (vol.ph === 'plan' ? i === cur : vol.grp.indexOf(t) >= 0) : i === cur) && state !== 'over' ? ' cur' : ''); });   // a volley firing: all its guns
    volBar();                                                             // the volley strip and the READY button (08b-volley.js)
    const t = tanks[cur];
    { let me = t ? t.pl : shopPl || utilPl || players.filter(function (p) { return !p.cpu; })[0] || players[0]; if (NET.on) for (let i = 0; i < players.length; i++) if (players[i].seat === NET.me) me = players[i]; if (me) el('info').innerHTML = 'RD ' + round + '/' + opts.rounds + ' <b>$' + fmt(me.money) + '</b>'; }
    el('wind').innerHTML = 'WIND <b>' + (wind < 0 ? '◄ ' : '') + Math.abs(wind) + (wind > 0 ? ' ►' : '') + '</b>';
    if (!t) return;                                                       // (no turn yet: the shop and the utility phase)
    const mine = state === 'aim' && !locked(t);
    el('ctl').classList.toggle('off', !mine);
    el('v-ang').textContent = (t.a > 90 ? '◄' : '') + String(t.a > 90 ? 180 - t.a : t.a) + (t.a < 90 ? '►' : '');
    el('v-pow').textContent = String(t.p);
    el('w-name').textContent = wName(WEAPONS[t.w]); el('w-icon').style.backgroundImage = 'url(' + ICON[WEAPONS[t.w].id] + ')'; el('w-ammo').innerHTML = t.ammo[t.w] === Infinity ? '<i class="inf">\u221E</i>' : 'x' + t.ammo[t.w];
    el('v-fuel').textContent = el('mv-fuel').textContent = String(t.pl.fuel);
  }

  // ---------- weapon icons: 12 x 12 pixel art, one character per pixel ----------
  const ICON_PAL = { k: '#6c7494', w: '#f7eedd', g: '#b4bcd2', d: '#474d6c', r: '#e0524a', o: '#ff9a3c', y: '#ffe27a', b: '#4a8fe0', c: '#4ff0ff', n: '#5cb850', m: '#b0763f', t: '#6e5038', p: '#ff4fd8', u: '#b06bff' };
  const ICON_ART = {
    shell: '...................kkk........kwggk......kwgggk.....kwgggdk....kwgggdk....kogggdk....kyogddk.....kyyokk.......kkk...............................',
    heavy: '.....kk.........kwgk.......kwgggk......kwgggk.....kwggggdk....kwggggdk....kwggggdk....krrrrrrk....kwggggdk....kwggggdk....kddddddk.....kkkkkk...',
    bnuke: '............................kkkk.......koyyok.....koywwyok....kroyyork.....kkoykk.......koyk........koyk.......kroork.....kkkkkkkk..............',
    nuke: '...kkkkkk.....kooyyook...koyyyyyyok..koyywwyyok..kroyyyyork...krrookrk.....kkoykk.......koyk........koyk.......kroyrk.....kroooork...kkkkkkkkkk.',
    cluster: '................kk.........kggk..kk....kggk.kggk.kk.kk..kggkkggk.....kk.kggk.kk......kk.kggk.kk.....kggkkggk.....kk.kggk.........kk.............',
    mirv: '.k...kk...k.kgk.kggk.kgkkgk.kggk.kgkkgk.kggk.kgkkyk.kyyk.kyk.k..kyyk..k......kk...................o......o.......oo........oyyyyo.....kkkkkkkk..',
    area: '.kk......kk.kggk.kk.kggkkggkkggkkggk.kk.kggk.kk......kk......................r...........k..........kdk........kdddk....kkkkkkkkkkkkmmmmmmmmmmmm',
    layer: '.................................................r...r...r...k...k...k..kdk.kdk.kdk.dddkdddkdddkkkkkkkkkkkkkmmmmmmmmmmmmmmmmmmmmmmmm............',
    barrage: '.........kk.........kwgk.....kk.kgk.....kwgk.k...kk.kgk.....kwgk.k......kgk.....kk...k.....kwgk....kk..kgk....kwgk..k.....kgk..........k........',
    scatter: 'r..........r.o........o...y......y......kkkk.......kwgggk...roykggggkyorroykgggdkyor...kgggdk.......kkkk......y......y...o........o.r..........r',
    disco: '.....kk..........kk........kkkkkk.....kwcwpwck...kcwpwcwuwk..kwpwcwuwck..kpwcwuwcwk..kwcwuwcwpk...kwuwcwpk.....kkkkkk....y........p....c....y...',
    skipper: '.........................ww.........w..w..ww........ww..w.kk........wkwg.........kgg..........kkbbbbbbbbbbbbbcbbbcbbbcbbbbbbbbbbbbbb............',
    roller: '............................kkkk.......kggggk.....kgwkkggk....kgkggkgk....kgkggkgk....kggkkdgk.....kggdgk...m...kkkk....mmmm........mmmmmmmmmmmm',
    digger: '...kkkkkk......kggggk......kgwgdk......kkkkkk...mmkwgggdkmmmmmmkddddkmmmmmmkwggdkmmmmmmmkddkmmmmmmmmkwdkmmmmmmmmmkkmmmmmmmmmmmmmmmmmmmmmmmmmmmmm',
    buster: '...dk..kd......dkkkkd.......kggk........kwgk........kwgk....ggggkwgkgggggdggkwgkggdgggggkrrkgggggggdgkkgggggggggykkygggggggggyyggdgggggggggggggg',
    drone: '............kkkk....kkkk.kk......kk..kkkkkkkkkk...kdgggggk....kdgrrgdk.....kkkkkk.......k..k.......y....y.................y......y..............',
    guided: 'kk..........kdk..........kgk..........kgk..........kwk..........kwk..........krk.r........k..r.........rr.rr.........r...........r..............',
    air: '........................k...........kk......k...kgkkkkkkgkk.kggggggggwck.kkkkgggkkk.....kgk.........kk........r...r...r...r...r...r.............',
    rod: '.....ww..........gg..........gg.........kggk........kwgk........kwgk........kwgk........kwgk.......okwgko.....oykwgkyo...oyy.kk.yyo.oy........yo',
    ion: '....cwwc........cwwc........cwwc........cwwc........cwwc.......ccwwcc......ccwwcc.....cccwwccc...c.ccwwcc.c.c.cwwwwwwc.c.ccwwwwwwcc....cccccc...',
    broken: 'kkkkkkkk.......kk.....k..kkggkkkkkk..kgcgggk......kkkkk.................r.y..u..y.r.r.y.uuu.y.r...o.uuu.o...ooo..u..ooo.oyo..k..oyo.mmmmmmmmmmmm',
    plasma: '.........ppu.......ppwpu.....ppwwppukkk.ppwwwwpukgkppwwwwwpukgkppwwwwwpukkk.ppwwwwpu.....ppwwppu.......ppwpu.........ppu........................',
    minigun: '........................kkkkkkkkk..ykggggggggkyokkkkkkkkk.y.kddddddddkyykkkkkkkkk.y.kggggggggkyokkkkkkkkk..y.kdk.........kdk.........kkk........',
    lance: '..........rw.........rwr........rwr........rwr........rwr........rwr........rwr........rwr........rwr........kkr........kgkk........kkk.........',
    inferno: '.....r..........rr..........ror........roor..r.....royor.r....rroyorrr....royyyoor...rroywyyor...royywwyor...royywwyor....royyyor......rrrrr....',
    excav: '....................................nnnn....nnnnmmt......tmmmt........tmmt........tmmt........tmmmt......tmmmmmtt..ttmmmmmmmmttmmmmmkkkkkkkkkkkk',   // a plain round hole
    dirt: '.................................n..........nnn..........n.......mm.........mmmm.......mmtmmm.....mmmmmtmm...mmtmmmmmmm.mmmmmmtmmmmmkkkkkkkkkkkk',
    mover: '.................mm.........mmmm.......mmtmmm......mmmmmm.....mmmmtmmm....mtmmmmmm...mmmmmtmmmm..mmtmmmmmtm.mmmmmmmmmmmmmmmtmmmmtmmmkkkkkkkkkkkk',
    mother: '.....yy.........ymmy........mmmm.......mmtmmm.....mmmmmmmm....mtmmmtmm...mmmmmmmmmm..mmmtmmmmtm.mmmmmmmtmmmmmmtmmmmmmmmmmmmmmtmmmtmmkkkkkkkkkkkk',
    mud: '................tttt......tttttttt...ttmtttttmt..tttttttttt.tttttmtttttttttttttttttt.tt.ttt.ttt..tt..t..tt....t..t...t.......t..................',
    evap: '....w...w......w...w........w...w.....w..w...w.....w..w.w...............bbb......bbbbcbb....bbcbbbbbk..kbbbbbbbbbkkbbbbbbbcbbbbbbcbbbbbbbbbbbbbb',
    rain: '.b..w..w..b...b.bwwb.b..b...bwwb...b...bwccwb.......bwwb........bwwb........bcwb........bwcb......bbbwwbbb..mbbbbbbbbbbmmmmmmmmmmmmmkkkkkkkkkkkk',   // a geyser: a jet of water out of the ground
    tracer: '................y.y.......y.....y....y.......y..y.........y...........y......................ryr..........r...........k..........kkk............',
    sh_light: '................c.cc.c....c........c.c....................c.c................kk....cc...kggk......kkkkkk..c.c.kggggk......kkkkkk...cc.c.c..c.c..',   // forcefield: a dotted bubble
    sh_med: '.............................kk.........kggk......kkkkkkkk...kgdgdgdgdk..kdgdgdgdgk..kkkkkkkkkk..kggggggggk..kddddddddk...kkkkkkkk..............',   // reactive armour: tiles on the hull
    sh_spring: '................nnnn......nn....nn...n..w..w..n..n.w.ww.w.n.n....kk....nn...kggk...nn..kkkkkk..nn..kggggk..nn..kkkkkk..n........................',
    sh_heavy: '....yyyy......yywwwwyy...ywww..wwwy.yww......wwyyw........wyyw...kk...wyyw..kggk..wyyw.kkkkkk.wyyw.kggggk.wyyw.kkkkkk.wyyyyyyyyyyyyy............',   // energy shield: a glowing dome
    canopy: '........................ggggggggggggwwwwwwwwwwww.d........d..d........d..d...kk...d..d..kggk..d..d.kkkkkk.d..d.kggggk.d..d.kkkkkk.d.mmmmmmmmmmmm',
    chute: '...wwwwww.....wrrwwrrw...wrrrwwrrrw.wrrrrwwrrrrww..w.ww.w..w.w..w..w..w...w.w..w.w.....ww..ww.......kkkk.......kggggk......kkkkkk...............',
    health: '.............kkkkkkkkkk..kwwwwwwwwk..kwwwrrwwwk..kwwwrrwwwk..kwrrrrrrwk..kwrrrrrrwk..kwwwrrwwwk..kwwwrrwwwk..kwwwwwwwwk..kkkkkkkkkk.............',
    fuel: '..............kkkk..kk....krrk.kk....kkkkkkkk....krrrrrrk....krwrrwrk....krrwwrrk....krrwwrrk....krwrrwrk....krrrrrrk....kkkkkkkk...............',
    rsalvo: '..........r.......r..kwk..r..kwk.kgk.kwk.kgk.kgk.kgk.kgk.kdk.kgk.kdk..y..kdk..y...o...y...o.......o...................o.......o.......o.........',
    rbarr: '.........r..........krk....r....kwk...krk...kgk...kwk...kgk...kgk..kkgkk..kgk..k.y.k.kkgkk...o...k.y.k...y.....o...........y....................',
    pcannon: '.....................pp.........pwwp........pwwp....pp...pp....pwwp........pwwp.....kk..pp......kgkk........kggggk......kgggggk.....kkkkkkk.....',
    buck: '.g...g...g.....g...g...g.g..g.g..g......kkkk.......krrrrk......krwrrk......krwrrk......krrrrk......krrrrk......kyyyyk.....kyoyyyyk....kkkkkkkk..',
    flech: '.............d..........ddggggggw....d..............d..........ddggggggw....d........d..........ddggggggw....d..................................',
    blaster: '..........r..........rwr........rwr........rwr..........r...............kkkkkkkkkk..kdgdgdddddk.kkkkddkkkkk....kddk........kddk........kkkk.....',
    hog: '...............kk..kk.....kmmkkmmk....kmmmmmmk...kmkmmmmkmk..kmmmwwmmmk..kmmmdwmmmk.nnnmmwwmmnnnmmmmmmmmmmmmmmtmmmmmtmmmmmmmmtmmmmmtkkkkkkkkkkkk',
    quake: '.................y..........y.y.....yy.y...y.yy...y.....y..y............nnnnn.nnnnnnmmmmmk.mmmmmmmmmk.kmmmmmmtmmmk.kmmtmmmmmk.kmmmmmkkkkkkkkkkkk',
    tomahawk: '..........................k..........kgk.........kgkkkkkkk..okgwwwwwwgk.yogggggggggrokddddddddk....kkdk.........kdk..........k..................',
    lgb: '.kkk.......r.kdk......r.kgggk....r..kwggk...r...kwggk..r....kwggk.r......kgk.r........k.r..........rrr.........rrr......mmmmmmmmmmmmkkkkkkkkkkkk',
    ac130: '.k...........kk......k..kgkkkkkkkkk.kggggggggwgk.kkkkdgkkkk......kdk.........y..........o.y........y..o.......o..y.......y..o..........y........',
    mion: '..............................................c..kkk.....cwckgggkc.ccwwckgcgkwwwwwwwkgggkc.ccwwc.kkk.....cwc..dd......c..dddd...................',   // a small gun throwing a straight ion beam
    emp: '....cccc......cc....cc...c....yy..c..c...yy...c.c...yy.....cc..yyyyyy..cc.....yy...cc....yy....c.c..yy....c..c..y.....c...cc....cc......cccc....',
    excav2: 'nnnn....nnnnmmmmt..tmmmmmmmmt..tmmmmmtmmt..tmmmmmmmmt..tmmtmmmmmt..tmmmmmmmmt..tmmmmmmmmmkkmmmmmmmmmkrrkmmmmmmmmmkkmmmtmmtmmmmmmmmmmkkkkkkkkkkkk',   // a small charge, a narrow shaft cleared upward
    excav3: 'n..........nmt........tmmmt......tmmmmmt....tmmmmmmmt..tmmmmmmmkkkkkkmmmmmkrrrrrrkmmmmkrrwrrrkmmmmkrrrrrrkmmmmmkkkkkkmmmmtmmmmmmmmtmkkkkkkkkkkkk',   // a bigger charge, a wide cone cleared upward
    tunnel: 'nnnnnnnnnnnnmmmmmmmmmtmmmtmmmmmmmmmmtttttttkkmmm......kgdkkm......kdgwwk......kgdkkmtttttttkkmmmmmmmmmmmmmmmmmmtmmmmmmtmmmmmmmmmmmmmkkkkkkkkkkkk',
    gnull: '..y......y...yyy....yyy.y.y.y..y.y.y..y.uuuu.y....yuppppu......upwwppu.....uppwppu.....upppppu......uppuu........uu.......u.u..u.u.....u....u...',
    tcloud: '....gggg......ggwwwwgg...gwwwwwwwgg.gggwwwggggggkddddddddddk.kkkkkkkkkk...b..yy..b......yy....b..b.yyyy..........yy..b....b.yy..........y...b...',
    portal: '...w.w.w......w......w...w........w..bbb....ooo.bcccb..oyyyobc.cb..oy.yobc.cb..oy.yobc.cb..oy.yobc.cb..oy.yobcccb..oyyyo.bbb....ooo.............',
    pdef: '.........o..........oyo........y.o........y..........gd........kgd........kgggk......kgwggdk.....kgggggk......kdddk......kkkkkkk....kdddddddk...',   // point defence: a little turret shooting down a shell
    frag: 'd....k.....d.g..kg...gd..........g....kk.kk.kk....kgyoyykg..kg.yowwoy.gk.g.oywwyo.d...kgyooykg....kk.kk.kk....g..........dg...gk..d.d.....k....g',   // a shell bursting, fragments flying out
    sabot: '..........yw..........wy.........wg...kkk...wg....kggk.wg......kk.wg.........wg.kk......wg.kggk....wg...kkk..ddg.........ddd.........d..........',   // a long-rod dart shedding its petals
    candle: '.......pp..........pp.........y..........nn..........nn..........o..........kkkk........krrk........kwwk........krrk........kwwk........kkkk....',   // a tube throwing coloured balls
    shmirv: '..g..gg..g.....g.ww.g....ggwwwwwwgg....g.ww.g.....g..gg..g...............g.....g.....w.....w........g.....g.....w.....w...g.....g.....w.....w...',   // a firework break raining white bomblets
    shnap: '..o..oo..o.....o.yy.o....ooyywwyyoo....o.yy.o.....o..oo..o...............r.....r.....o.....o........r.....r.....o.....o...r.....r.....o.....o...',   // a break raining flame drops
    shshock: '..b..bb..b.....b.cc.b....bbccwwccbb....b.cc.b.....b..bb..b...............c.....c....c.....c......w..c..w..c....c.....c......w.c...w......c......',   // a break raining sparks
    finale: '.p.p....u.u...w..y.y.w...p.p..w..u.u.....y.y......o...........o...o..o........o..o....o.......o..kkk.kkk.kkk.krk.kbk.knk.kwk.kwk.kwk.kkk.kkk.kkk',   // three tubes, three bursts
    prod: '.....................y.....................kgggw.......k..c.kkkkk..k.w..ktttkddk..c.kkkkk..k.w.........k..c........kgggw.........y..............',   // a two-pronged prod, a spark between the prongs
    lrod: '....yy.........yy.........yyyyy..........yy.......y...w.y.........grrr........grr.........gr..........g...........g.........kkkkk...mmmmmmmmmmmm',   // a pole with a flag, struck by a bolt
    snet: '...y....c....c..........kgggwgggwggk.g..g..cg.g..g..g..g..g..wgggwgggggw..g..cw..g....g..g...g....wggggwggw....g..g..g.....kgggggk...y.......c..',   // a wide net with sparks
    sbomb: '.........yoy........kk......kkkk.......kddcck.....kgdccddk...kgdcwddddk..kdccwccddk..kddddcdddk..kdddccdddk...kdccdddk.....kcdddk.......kkkk....',   // a round bomb with a bolt on it
    smoke: '.....gggg......ggwwwgg....gwwwgwwgg..gwwggggwgd...ggggddgd.....gddd.......kkkk........kyyk........knnk........knnk........knnk........kkkk......',   // a smoke canister
    show: '..y..p..c...y..p.w.c..u..p..www..u....wwwywww....c..www..y..c..u.w.p..y...u..o..p........o.......rk.bk.rk.bk.mk.mk.mk.mk.mk.mk.mk.mkdddddddddddd'   // a rack of tubes, a burst over it
  };
  const ICON = {};
  (function () {
    const c = document.createElement('canvas'); c.width = c.height = 12; const k = c.getContext('2d');
    for (const id in ICON_ART) { k.clearRect(0, 0, 12, 12); const a = ICON_ART[id]; for (let i = 0; i < 144; i++) if (a[i] !== '.') { k.fillStyle = ICON_PAL[a[i]]; k.fillRect(i % 12, i / 12 | 0, 1, 1); } ICON[id] = c.toDataURL(); }
  })();
  document.getElementById('i-icon').style.backgroundImage = 'url(' + ICON.sh_med + ')';
  function iconTag(w) { return '<i class="wi" style="background-image:url(' + ICON[w.id] + ')"></i>'; }

  // ---------- weapon picker ----------
  let picking = false, pickMode = 'w';
  // the inventory and the shop list both show weapons and kit under these headings, in this order
  const GROUPS = [['SHELLS', 'shell heavy frag sabot bnuke nuke roller skipper'], ['SALVOS AND CLUSTERS', 'barrage rsalvo rbarr pcannon cluster mirv scatter disco'], ['GUNS AND ENERGY', 'minigun buck flech blaster plasma lance mion emp'], ['ELECTRIC', 'prod lrod snet sbomb'], ['FIREWORKS', 'candle shmirv shnap shshock finale'],
    ['AIR AND GUIDED', 'tracer guided tomahawk lgb drone air ac130 rod ion broken'], ['MINES AND FIRE', 'area layer inferno'], ['DIGGING', 'digger buster hog quake excav excav2 excav3 tunnel gnull'],
    ['EARTH AND WATER', 'dirt mover mother mud rain evap tcloud portal'], ['SHIELDS', 'sh_light sh_med sh_spring sh_heavy canopy'], ['KIT', 'pdef smoke show chute health fuel']].map(function (g) { return [g[0], g[1].split(' ')]; });
  // list: WEAPONS or ITEMS; cell(o, i) gives the html for one, or '' to leave it out. Anything not named in a group lands under OTHER.
  function grouped(list, cell) {
    const at = {}, done = {}; let out = '', h = '';
    list.forEach(function (o, i) { at[o.id] = i; });
    GROUPS.forEach(function (g) { h = ''; g[1].forEach(function (id) { const i = at[id]; if (i !== undefined) { done[id] = 1; h += cell(list[i], i); } }); if (h) out += '<h4 class="grp">' + g[0] + '</h4>' + h; });
    h = ''; list.forEach(function (o, i) { if (!done[o.id]) h += cell(o, i); });
    return h ? out + (out ? '<h4 class="grp">OTHER</h4>' : '') + h : out;
  }
  function closePicker() { if (picking) { picking = false; el('picker').hidden = true; } }
  function openPicker(mode) {
    if (state !== 'aim' || paused || locked(tanks[cur])) return; const t = tanks[cur]; pickMode = mode || 'w';
    if (pickMode === 'w') el('picker').innerHTML = grouped(WEAPONS, function (w, i) { return t.ammo[i] > 0 || i === t.w ? '<button class="wp' + (i === t.w ? ' sel' : '') + '" data-w="' + i + '"' + (t.ammo[i] > 0 ? '' : ' disabled') + '>' + iconTag(w) + '<span>' + wName(w) + '</span><b>' + (t.ammo[i] === Infinity ? '<i class="inf">\u221E</i>' : t.ammo[i]) + '</b></button>' : ''; });
    else el('picker').innerHTML = grouped(ITEMS, function (it) { if (it.fuel) return ''; const n = t.pl.items[it.id] || 0, can = n > 0 && !it.passive && (it.shield ? !t.sh : it.pd ? !t.pd : it.smoke ? scrCan(t) : it.show ? showCan(t) : t.hp < 100); return '<button class="wp" data-it="' + it.id + '"' + (can ? '' : ' disabled') + '>' + iconTag(it) + '<span>' + it.name + (it.passive ? ' (AUTO)' : '') + '</span><b>' + n + '</b></button>'; });
    picking = true; el('picker').hidden = false; snd('ui');
  }
  el('picker').addEventListener('click', function (e) {
    if (state !== 'aim' || locked(tanks[cur])) return; const t = tanks[cur], it = e.target.closest('[data-it]'), b = e.target.closest('[data-w]');
    if (it) { useItem(t, item(it.getAttribute('data-it'))); closePicker(); return; }
    if (!b) return; const i = +b.getAttribute('data-w');
    if (!(t.ammo[i] > 0)) return; t.w = i; hudDirty = true; snd('weapon'); closePicker();
  });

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
  // ---------- the line on the ribbon under the title: a different one each visit, and each time the menu comes back ----------
  const TAGLINES = ['BIG GUNS. BAD MATH.', 'ADJUST FIRE. LOWER EXPECTATIONS.', 'EVERY HILL IS TEMPORARY.', 'AIM HIGH. DUCK LOW.', 'POOR AIM. GREAT EXPLOSIONS.', 'MAKING MOUNTAINS INTO CRATERS.', 'TURN-BASED. TERRAIN-OPTIONAL.', 'A GAME OF ANGLES AND REGRETS.', 'DIPLOMACY HAS LEFT THE BATTLEFIELD.', 'CLOSE ENOUGH IS A BLAST RADIUS.',
    'YOUR TURN. THEIR PROBLEM.', 'WIND HAPPENS. ADJUST ACCORDINGLY.', 'SOME ASSEMBLY REQUIRED AFTER IMPACT.', 'FRIENDSHIP ENDS AT MAXIMUM ELEVATION.', 'ALL SALES FINAL. ALL HILLS NEGOTIABLE.', 'CALCULATE TWICE. EXPLODE ONCE.', 'THE FORECAST CALLS FOR SHELLS.', 'ONE SHELL CAN CHANGE THE LANDSCAPE.', 'GOOD FRIENDS. QUESTIONABLE COORDINATES.', 'MISS SMALL. EXPLODE BIG.'];
  let tagLast = -1;
  function rollTagline() {                                                // looks only: Math.random, not the game's dice
    let n = (Math.random() * TAGLINES.length) | 0; if (n === tagLast) n = (n + 1) % TAGLINES.length; tagLast = n;
    const s = TAGLINES[n], sp = s.length > 32 ? '.04em' : s.length > 26 ? '.12em' : '.28em';   // the long ones are set tighter so the ribbon still fits a phone held upright
    document.querySelectorAll('.tagline').forEach(function (d) {
      for (let i = 0; i < d.childNodes.length; i++) if (d.childNodes[i].nodeType === 3) { d.childNodes[i].nodeValue = s; break; }
      d.style.letterSpacing = sp; d.style.maxWidth = '100%'; d.style.boxSizing = 'border-box'; d.style.whiteSpace = 'nowrap';
    });
  }
  rollTagline();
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

  // ---------- input ----------
  // the tank cards: driver, vehicle and (in a team game) team each open a dropdown
  el('slots').addEventListener('click', function (e) {
    const c = e.target.closest('[data-side]'), b = e.target.closest('[data-slot]'), kd = e.target.closest('[data-kind]');
    if (NET.on && !NET.host) return;
    const done = function () { drawSetup(); netLobby(); snd('ui'); };
    if (kd) {
      const i = +kd.getAttribute('data-kind');
      ddShow('[data-kind="' + i + '"]', TEAMS[i].name + ' VEHICLE',
        [{ v: 0, name: 'RANDOM' }].concat(KINDS.map(function (K, n) { return { v: n + 1, name: K.name, off: n >= kindCount(), img: opts.teams === 'on' ? tankIcon(SIDE_COL[sides[i]], n, TEAMS[i]) : tankIcon(TEAMS[i], n) }; })),
        kinds[i], function (v) { if (v > kindCount()) return; kinds[i] = v; done(); });
    } else if (c) {
      const i = +c.getAttribute('data-side');
      ddShow('[data-side="' + i + '"]', TEAMS[i].name + ' TEAM',
        [0, 1, 2, 3].map(function (n) { return { v: n, name: 'TEAM ' + 'ABCD'[n] + ' \u00B7 ' + SIDE_NAME[n], sw: SIDE_COL[n].main }; }), sides[i], function (v) { sides[i] = v; done(); });
    } else if (b) {
      const i = +b.getAttribute('data-slot'); if (i >= SLOTS || (NET.on && seats[i])) return;       // a seat someone has taken online is theirs
      const items = []; MODES.forEach(function (m, n) { if (NET.on && n === 1) return; items.push({ v: n, name: n === 0 ? 'OFF' : n === 1 ? 'HUMAN' : AIS[m].name, desc: DRIVERS[m] }); });   // online, people join by code
      ddShow('[data-slot="' + i + '"]', TEAMS[i].name + ' TANK', items, setup[i], function (v) { setup[i] = v; done(); });
    }
  });
  function drawSound() { const b = document.querySelectorAll('[data-snd]'), on = !AU || AU.get(); for (let i = 0; i < b.length; i++) { b[i].textContent = 'SOUND ' + (on ? 'ON' : 'OFF'); b[i].setAttribute('aria-pressed', on ? 'true' : 'false'); } drawVols(); }
  // the three sound levels (AU.setVol): a slider each on the menu and on the pause card, the two sets kept in step. They live in their own
  // block, not in #opts, which is redrawn all the time. Moving one is heard at once; letting go of AMBIENT or GAME SOUNDS plays a short sample
  const VOLS = [['music', 'MUSIC'], ['ambient', 'AMBIENT'], ['game', 'GAME SOUNDS']], volHeard = {};
  Array.prototype.forEach.call(document.querySelectorAll('[data-vols]'), function (box, n) {
    box.innerHTML = VOLS.map(function (g) { const id = 'vol-' + g[0] + n; return '<label class="vol" for="' + id + '"><span>' + g[1] + '</span><input type="range" id="' + id + '" min="0" max="100" step="1" data-vol="' + g[0] + '" aria-label="' + g[1] + ' volume" /><b></b></label>'; }).join('');
  });
  function drawVols() {
    const on = !AU || AU.get();
    Array.prototype.forEach.call(document.querySelectorAll('[data-vol]'), function (r) { const v = AU && AU.getVol ? AU.getVol(r.getAttribute('data-vol')) : 100; if (+r.value !== v) r.value = v; r.style.setProperty('--p', v + '%'); r.nextSibling.textContent = v; });
    Array.prototype.forEach.call(document.querySelectorAll('[data-vols]'), function (box) { box.classList.toggle('muted', !on); });   // still set while the sound is off, for when it comes back on
  }
  Array.prototype.forEach.call(document.querySelectorAll('[data-vol]'), function (r) {
    const g = r.getAttribute('data-vol');
    r.addEventListener('input', function () { if (AU && AU.setVol) AU.setVol(g, +r.value); drawVols(); });
    r.addEventListener('change', function () { const now = performance.now(); if (AU && AU.preview && !(now - (volHeard[g] || 0) < 250)) { volHeard[g] = now; AU.preview(g); } });   // change comes on release (and on each key press: hence the gap)
  });
  function toggleSound() { if (!AU) return; AU.unlock(); AU.set(!AU.get()); drawSound(); snd('ui'); }
  Array.prototype.forEach.call(document.querySelectorAll('[data-snd]'), function (b) { b.addEventListener('click', toggleSound); });
  ['pointerdown', 'keydown', 'touchend'].forEach(function (ev) { document.addEventListener(ev, function () { if (AU) AU.unlock(); }, true); });
  drawSound();
  el('opts').addEventListener('click', function (e) {
    if (e.target.closest('[data-bpick]')) { bioShow(); return; }      // RANDOM BIOMES: its own list of tick boxes (22-menu.js); a joiner may look
    const b = e.target.closest('[data-opt]'); if (!b || (NET.on && !NET.host)) return;
    const k = b.getAttribute('data-opt'), o = OPTS[k], set = function (v) { if (!optOk(k, v)) return; opts[k] = v; store(KEY_OPTS, JSON.stringify(opts)); drawSetup(); netLobby(); snd('ui'); };
    if (o.vals.length < 3) { ddClose(); set(o.vals[(o.vals.indexOf(opts[k]) + 1) % o.vals.length]); const again = document.querySelector('[data-opt="' + k + '"]'); if (again) again.focus(); return; }   // two choices: just flip
    ddShow('[data-opt="' + k + '"]', o.label, o.vals.map(function (v) { return { v: v, name: optName(k, v), desc: o.desc[v], off: !optOk(k, v) }; }), opts[k], set);
  });
  // the dropdown itself: click or Enter picks, arrows move, Escape or a click elsewhere closes. A list of tick boxes stays open
  el('dd').addEventListener('click', function (e) {
    const b = e.target.closest('.dd-o'); if (!b || !ddOpen) return;
    const o = ddOpen, it = o.items[+b.getAttribute('data-i')]; if (it.off) return;
    if (o.multi) { if (!o.multi.ro) o.pick(it.v); return; }
    ddOpen = null; el('dd').hidden = true;
    o.pick(it.v);                                                   // redraws the setup buttons
    const a = document.querySelector(o.sel); if (a) a.focus();
  });
  el('dd').addEventListener('keydown', function (e) {
    const os = Array.prototype.slice.call(el('dd').querySelectorAll('.dd-o:not(:disabled)')), i = os.indexOf(document.activeElement); let n = -1;
    if (e.key === 'ArrowDown') n = Math.min(os.length - 1, i + 1); else if (e.key === 'ArrowUp') n = Math.max(0, i - 1); else if (e.key === 'Home') n = 0; else if (e.key === 'End') n = os.length - 1;
    else if (e.key === 'Escape' || e.key === 'Tab') { e.preventDefault(); ddClose(true); }
    else if (e.key !== 'Enter' && e.key !== ' ') return;
    if (n >= 0) { e.preventDefault(); os[n].focus(); }
    e.stopPropagation();                                            // keep Enter from also starting the game
  });
  document.addEventListener('pointerdown', function (e) { if (ddOpen && !e.target.closest('#dd') && !e.target.closest(ddOpen.sel)) ddClose(); }, true);
  window.addEventListener('resize', function () { if (ddOpen) ddPlace(); });     // phones fire this when the address bar slides
  el('card-menu').addEventListener('scroll', function () { ddClose(); });
  function hostStart() { if (booting) return; kindsNow = kinds.map(function (v) { return v || 1 + ((rnd() * kindCount()) | 0); }); if (NET.on) { if (!NET.host) return; netRaw({ t: 'lock', on: true }); netSend({ k: 'start', ed: EDITION, kinds: kindsNow, setup: setup, sides: sides, opts: opts, seats: seats, names: names }); } startGame(); }
  el('btn-start').addEventListener('click', hostStart);
  el('btn-again').addEventListener('click', function () { if (NET.on && !NET.host) return; if (final) { if (NET.on) quitMatch(); else hostStart(); } else nextRound(); });
  el('btn-host').addEventListener('click', function () { netOpen({ t: 'host' }); });
  function joinNow() { const c = el('join-code').value.toUpperCase().replace(/[^0-9A-F]/g, ''); if (c.length !== 6) { NET.note = 'Type the six-character game code.'; drawSetup(); return; } el('join-code').blur(); netOpen({ t: 'join', code: c }); }
  el('btn-join').addEventListener('click', joinNow);
  el('my-name').addEventListener('input', function () { const b = el('my-name'), v = b.value.toUpperCase().replace(/[^A-Z0-9 \-_.!]/g, '').replace(/^ +/, '').replace(/  +/g, ' ').slice(0, NAME_MAX); if (v !== b.value) b.value = v; myName = cleanName(v); store('ffe-name', myName); if (!NET.on) drawSetup(); });   // cleaned as it is typed (a space may still be wanted next)
  el('my-name').addEventListener('change', function () { setMyName(el('my-name').value); });
  el('btn-leave').addEventListener('click', function () { netClose(); toMenu(); });
  el('btn-wait-leave').addEventListener('click', quitMatch);
  el('btn-link').addEventListener('click', function () {
    const url = netLink(), b = el('btn-link'), done = function () { b.textContent = 'COPIED'; setTimeout(function () { b.textContent = 'COPY LINK'; }, 1500); };
    if (navigator.share && matchMedia('(pointer: coarse)').matches) navigator.share({ title: 'Fire for Effect', text: 'Join my game: ' + NET.code, url: url }).catch(function () { /* dismissed */ });
    else if (navigator.clipboard) navigator.clipboard.writeText(url).then(done, function () { prompt('Game link', url); }); else prompt('Game link', url);
  });
  el('btn-score').addEventListener('click', openScore);
  el('btn-score-close').addEventListener('click', function () { setPause(false); });
  el('btn-shop-done').addEventListener('click', shopNext);
  el('btn-shop-quit').addEventListener('click', quitMatch);
  el('btn-util-done').addEventListener('click', function () { if (state === 'util' && utilPl) utilNext(); });
  el('btn-util-quit').addEventListener('click', quitMatch);
  el('util-list').addEventListener('click', function (e) { const b = e.target.closest('[data-dep]'); if (b) utilPick(b.getAttribute('data-dep')); });
  Array.prototype.forEach.call(document.querySelectorAll('[data-mini]'), function (b) { b.addEventListener('click', function () { setMini(true); }); });   // the shop, the utility card or the waiting list tucked away, to look at the field
  el('btn-mini').addEventListener('click', function () { setMini(false); });
  el('tab-w').addEventListener('click', function () { shopTab = 'w'; el('shop-list').scrollTop = 0; drawShop(); snd('ui'); });
  el('tab-i').addEventListener('click', function () { shopTab = 'i'; el('shop-list').scrollTop = 0; drawShop(); snd('ui'); });
  el('shop-list').addEventListener('click', function (e) {
    const b = e.target.closest('[data-buy]'); if (!b || !shopPl) return; const key = b.getAttribute('data-buy'), p = shopPl;
    if (key[0] === 'w') { const i = +key.slice(1), w = WEAPONS[i]; if (barred(w) || p.money < w.cost) return; p.money -= w.cost; p.ammo[i]++; }
    else { const it = item(key.slice(1)); if (barred(it) || p.money < it.cost) return; p.money -= it.cost; if (it.fuel) p.fuel += it.fuel; else p.items[it.id] = (p.items[it.id] || 0) + 1; }
    snd('weapon'); drawShop();
  });
  el('mv-open').addEventListener('click', function () { el('dial-move').classList.remove('shut'); snd('ui'); });   // driving is tucked away on touch screens until asked for, and goes back each turn
  el('mv-shut').addEventListener('click', function () { el('dial-move').classList.add('shut'); });
  el('opts').addEventListener('wheel', function (e) { if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) { el('opts').scrollLeft += e.deltaY; e.preventDefault(); } }, { passive: false });   // a mouse wheel over the options row scrolls it sideways
  el('opts').addEventListener('scroll', function () { if (ddOpen) ddPlace(); el('optmore').style.visibility = el('opts').scrollLeft + el('opts').clientWidth >= el('opts').scrollWidth - 4 ? 'hidden' : ''; });
  el('itm').addEventListener('click', function () { if (picking && pickMode === 'i') closePicker(); else openPicker('i'); });
  el('btn-setup').addEventListener('click', quitMatch);
  el('btn-menu').addEventListener('click', function () { setPause(true); });
  el('btn-resume').addEventListener('click', function () { setPause(false); });
  el('btn-quit').addEventListener('click', quitMatch);
  el('fire').addEventListener('click', function () { if (state === 'aim' && !locked(tanks[cur])) fire(); });
  el('wpn').addEventListener('click', function () { if (picking && pickMode === 'w') closePicker(); else openPicker('w'); });
  Array.prototype.forEach.call(document.querySelectorAll('[data-k]'), function (b) {
    const k = b.getAttribute('data-k');
    b.addEventListener('pointerdown', function (e) { e.preventDefault(); b.classList.remove('lit'); b.classList.add('dn'); nudge(k, 1); held[k] = { t: 0, acc: 0 }; try { b.setPointerCapture(e.pointerId); } catch (err) { /* older browsers */ } });
    ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(function (ev) { b.addEventListener(ev, function () { delete held[k]; if (b.classList.contains('dn')) { b.classList.remove('dn'); b.classList.add('lit'); setTimeout(function () { b.classList.remove('lit'); }, 220); } }); });
    if (!b.pre) { b.pre = 1; ['arrow-1', 'arrow-2', 'plus-1', 'plus-2', 'minus-1', 'minus-2', 'fire-0', 'fire-1', 'fire-2', 'fire-4', 'fire-5', 'kit-1'].forEach(function (n) { if (!el('ctl')['p' + n]) { el('ctl')['p' + n] = new Image(); el('ctl')['p' + n].src = 'art/ui/' + n + '.png'; } }); }   // fetched ahead, so a first press does not blink
  });
  const KEYS = { ArrowLeft: 'al', ArrowRight: 'ar', ArrowUp: 'pu', ArrowDown: 'pd', a: 'ml', A: 'ml', d: 'mr', D: 'mr' };
  document.addEventListener('keydown', function (e) {
    if (e.target && e.target.tagName === 'INPUT') {
      if (e.target.type !== 'range') { if (e.key === 'Enter') { if (e.target.id === 'join-code') joinNow(); else e.target.blur(); } return; }
      if (e.key === 'Escape' || e.key === 'p' || e.key === 'P') e.target.blur(); else if (e.key !== 'm' && e.key !== 'M') return;   // a sound slider keeps the arrows, Home and End; pause and mute still work from it
    }
    if (e.key === 'Escape' && (state === 'shop' || state === 'util')) { setMini(!mini); return; }   // the cards over the field: Escape tucks them away and brings them back
    if (e.key === 'Escape' || e.key === 'p' || e.key === 'P') { if (state !== 'menu' && state !== 'over') setPause(!paused); return; }
    if (e.key === 'm' || e.key === 'M') { toggleSound(); return; }
    if (state === 'menu') { if (e.key === 'Enter' && !el('btn-start').disabled && !(e.target.closest && e.target.closest('#slots, #opts'))) hostStart(); return; }   // Enter on a setup button opens its list
    if (state === 'over') { if (e.key === 'Enter') el('btn-again').click(); return; }
    if (state === 'shop' || state === 'util') {                           // Enter: back from the field, else READY (a focused button takes Enter itself)
      if (e.key === 'Enter' && !(e.target && e.target.closest && e.target.closest('button'))) { if (mini) setMini(false); else if (state === 'shop' && shopPl) shopNext(); else if (state === 'util' && utilPl) utilNext(); }
      else if (mini && (e.key === 'Home' || e.key === '0')) camReset();
      return;
    }
    if (e.key === 'Tab' && e.shiftKey) { e.preventDefault(); openScore(); return; }
    if (e.key === 'Home' || e.key === '0') { camReset(); return; }
    const k = KEYS[e.key];
    if (k) { e.preventDefault(); if (!held[k]) { nudge(k, 1); held[k] = { t: 0, acc: 0 }; } }
    else if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); if (!e.repeat && state === 'aim' && !locked(tanks[cur])) fire(); }
    else if (e.key === 'q' || e.key === 'Q') cycleWeapon(-1);
    else if (e.key === 'e' || e.key === 'E' || e.key === 'Tab') { e.preventDefault(); cycleWeapon(1); }
  });
  document.addEventListener('keyup', function (e) { const k = KEYS[e.key]; if (k) delete held[k]; });
  // drag on the field: nothing jumps when the finger lands. Swinging the finger round the tank swings the barrel by the same angle,
  // and drawing it away from the tank adds power, toward the tank takes it off
  const AIM_REACH = 150;                                                  // game pixels of pull for the whole power range
  let drag = null;
  function polar(e) {                                                     // where the pointer is, as seen from the gun: bearing in degrees, distance in game pixels
    const t = tanks[cur], r = cv.getBoundingClientRect(), dx = (e.clientX - r.left) / r.width * VW + camXi - t.x, dy = (t.y - 10) - ((e.clientY - r.top) / r.height * VH + camYi);   // the canvas's box takes in any zoom
    return { a: Math.atan2(dy, dx) * 180 / Math.PI, d: Math.sqrt(dx * dx + dy * dy) };
  }
  // the camera: right-drag or two fingers to move it, the wheel or a pinch to zoom, Home or 0 to put it back
  const touches = {}; let pan = null, pinch = null, tap = null;
  function tapAt(px, py) {                                               // a tap on a tank puts its health bar up; a tap anywhere else takes it down
    const k = pxK(), wx = vx + px / k, wy = vy + py / k; let hit = null;
    for (let i = 0; i < tanks.length; i++) { const t = tanks[i]; if (t.alive && Math.abs(wx - t.x) <= 20 && wy >= t.y - KINDS[t.kind || 0].hh * 2 - 10 && wy <= t.y + 8) hit = t; }
    hpShow = hit && hit !== hpShow ? hit : null;
  }
  function pinchOf() { const k = Object.keys(touches); if (k.length < 2) return null; const a = touches[k[0]], b = touches[k[1]]; return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, d: Math.max(20, Math.hypot(a.x - b.x, a.y - b.y)) }; }
  cv.addEventListener('wheel', function (e) { e.preventDefault(); camMove(0, 0, Math.exp(-clamp(e.deltaY * (e.deltaMode ? 30 : 1), -240, 240) * 0.0016), e.clientX, e.clientY); }, { passive: false });
  cv.addEventListener('pointerdown', function (e) {
    tap = e.button > 0 ? null : { id: e.pointerId, x: e.clientX, y: e.clientY, t: performance.now() };
    if (e.pointerType === 'touch') { touches[e.pointerId] = { x: e.clientX, y: e.clientY }; pinch = pinchOf(); if (pinch) { drag = null; camBusy = true; } }
    else if (e.button === 2 || e.button === 1) { pan = { id: e.pointerId, x: e.clientX, y: e.clientY }; camBusy = true; try { cv.setPointerCapture(e.pointerId); } catch (err) { /* older browsers */ } }
  }, true);
  cv.addEventListener('pointermove', function (e) {
    if (pan && e.pointerId === pan.id) { camMove(e.clientX - pan.x, e.clientY - pan.y); pan.x = e.clientX; pan.y = e.clientY; }
    else if (touches[e.pointerId]) { touches[e.pointerId].x = e.clientX; touches[e.pointerId].y = e.clientY; if (pinch) { const q = pinchOf(); if (q) { camMove(q.x - pinch.x, q.y - pinch.y, q.d / pinch.d, q.x, q.y); pinch = q; } } }
  });
  ['pointerup', 'pointercancel'].forEach(function (ev) { cv.addEventListener(ev, function (e) { if (tap && ev === 'pointerup' && e.pointerId === tap.id && !pinch && Math.hypot(e.clientX - tap.x, e.clientY - tap.y) < 10 && performance.now() - tap.t < 450 && state !== 'menu') tapAt(e.clientX, e.clientY); tap = null; delete touches[e.pointerId]; if (pan && e.pointerId === pan.id) pan = null; pinch = pinchOf(); camBusy = !!(pan || pinch); }); });
  cv.addEventListener('pointerdown', function (e) { if (e.button > 0 || pinch) return; const was = picking; closePicker(); if (was || state !== 'aim' || paused || locked(tanks[cur])) return; const q = polar(e); drag = { id: e.pointerId, a: q.a, d: q.d, ra: 0, rp: 0, lin: e.pointerType !== 'mouse', x: e.clientX, y: e.clientY }; try { cv.setPointerCapture(e.pointerId); } catch (err) { /* older browsers */ } });
  cv.addEventListener('pointermove', function (e) {
    if (!drag || pinch || e.pointerId !== drag.id || state !== 'aim' || paused || !tanks[cur]) return;
    if (drag.lin) {                                                       // a finger: sideways swings the barrel, up and down sets the power, wherever on the field it is
      drag.ra += (e.clientX - drag.x) * 0.45; drag.rp += (drag.y - e.clientY) * 0.4; drag.x = e.clientX; drag.y = e.clientY;
      const sa = drag.ra | 0, sp = drag.rp | 0; drag.ra -= sa; drag.rp -= sp;
      if (sa) nudge(sa > 0 ? 'ar' : 'al', Math.abs(sa)); if (sp) nudge(sp > 0 ? 'pu' : 'pd', Math.abs(sp));
      return;
    }
    const q = polar(e); let da = q.a - drag.a; if (da > 180) da -= 360; else if (da < -180) da += 360;
    if (q.d > 10 && drag.d > 10) drag.ra += da;                           // right on top of the tank the bearing swings wildly: ignore it there
    drag.rp += (q.d - drag.d) / AIM_REACH * 95; drag.a = q.a; drag.d = q.d;
    const na = drag.ra | 0, np = drag.rp | 0; drag.ra -= na; drag.rp -= np;
    if (na) nudge(na > 0 ? 'al' : 'ar', Math.abs(na)); if (np) nudge(np > 0 ? 'pu' : 'pd', Math.abs(np));
  });
  ['pointerup', 'pointercancel'].forEach(function (ev) { cv.addEventListener(ev, function () { drag = null; }); });
  // no zooming or scrolling the page out from under the game
  ['gesturestart', 'gesturechange', 'gestureend'].forEach(function (ev) { document.addEventListener(ev, function (e) { e.preventDefault(); }, { passive: false }); });
  document.addEventListener('touchmove', function (e) { if (e.target && e.target.closest && e.target.closest('#picker, .card, #dd')) return; if (e.cancelable) e.preventDefault(); }, { passive: false });
  document.addEventListener('dblclick', function (e) { e.preventDefault(); });
  document.addEventListener('contextmenu', function (e) { e.preventDefault(); });
  document.addEventListener('visibilitychange', function () { if (document.hidden && !NET.on && state !== 'menu' && state !== 'over' && state !== 'shop' && state !== 'util' && !paused) setPause(true); });   // online the game goes on without us (25-main-loop.js)
  window.addEventListener('resize', layout);
  window.addEventListener('pagehide', function (e) { if (!e.persisted && NET.ws) try { NET.ws.close(); } catch (err) { /* going anyway */ } });

  // ---------- fast forward: only while no human tank is left alive ----------
  const FAST = [1, 2, 5, 10];
  let fast = FAST.indexOf(+store('ffe-fast')) > 0 ? +store('ffe-fast') : 1, watch = false;
  function watching() { return !NET.on && (state === 'aim' || state === 'flight' || state === 'settle') && tanks.length > 0 && !tanks.some(function (t) { return t.alive && !t.cpu; }); }
  function setFast(v) { fast = v; store('ffe-fast', String(v)); hudDirty = true; drawFast(); snd('ui'); }
  function drawFast() { el('btn-fast').textContent = fast > 1 ? '\u25BA\u25BA ' + fast + '\u00D7' : '\u25BA\u25BA SPEED UP 10\u00D7'; el('btn-fast2').textContent = 'WATCH SPEED ' + fast + '\u00D7'; }
  el('btn-fast').addEventListener('click', function () { setFast(FAST[(FAST.indexOf(fast) + 3) % FAST.length]); });
  el('btn-fast2').addEventListener('click', function () { setFast(FAST[(FAST.indexOf(fast) + 1) % FAST.length]); });
  drawFast();
  // ---------- flight speed: how fast shells fly once they are on their way ----------
  // A setup option (opts.fly, set in the menu's OPTIONS or on the pause card, and kept with the other options). A quarter
  // of a second after firing (so the shot is seen leaving), the game runs at this speed until the last shell has burst;
  // the settle afterwards and everything else are at 1x. Online it is the host's to set, before the game or on the pause card
  // during it ('fly' message): only the pace of playing a shot out changes, never what happens in it, so devices stay in step.
  const FLY_AFTER = 0.25;
  let flyT = 0;                                                         // seconds of this flight so far
  function flySpeed(dt) { if (state !== 'flight') { flyT = 0; return 1; } const k = flyT >= FLY_AFTER ? +opts.fly || 1 : 1; flyT += dt * k; return k; }
  function drawFly() { const guest = NET.on && !NET.host; el('btn-fly').textContent = 'FLIGHT SPEED ' + opts.fly + '\u00D7'; el('btn-fly').disabled = guest; el('btn-fly').title = guest ? 'The host sets this.' : 'How fast shells fly once fired.'; }
  el('btn-fly').addEventListener('click', function () { if (NET.on && !NET.host) return; const v = OPTS.fly.vals; opts.fly = v[(v.indexOf(opts.fly) + 1) % v.length]; store(KEY_OPTS, JSON.stringify(opts)); drawFly(); snd('ui'); if (NET.on) netSend({ k: 'fly', v: opts.fly }); });
  drawFly();
  // ---------- main loop ----------
  // Online the game never stops for one player: the pause card is this device's own and the battle carries on under it, and a
  // device that has fallen behind (a slow phone, a tab that was hidden) plays the shot out without drawing until it has caught up.
  let last = 0, acc = 0, testHold = false, bgLast = 0;                    // testHold: a test driving step() itself
  function frame(now) {
    requestAnimationFrame(frame);
    layoutCheck();
    if (AU && AU.music) AU.music(state === 'menu' ? 'menu' : state === 'shop' || state === 'util' ? 'shop' : null);
    const dt = Math.min(0.1, (now - last) / 1000 || 0); last = now; bgLast = performance.now();
    const w = watching(); if (w !== watch) { watch = w; hudDirty = true; }
    const run = (!paused || NET.on) && !testHold, sp = watch ? fast : flySpeed(run ? dt : 0);
    if (run) {
      acc += dt * sp; let n = 0; const t0 = performance.now(); while (acc >= DT && n < 3 * sp && (n < 3 || performance.now() - t0 < (sp > 1 ? 30 : 14))) { step(); acc -= DT; n++; } if (acc > DT) acc = 0;
      while (NET.on && netBehind() && performance.now() - t0 < 40) step();   // behind the others: catch up, drawing nothing in between
    }
    draw(); drawHud(); drawSays(paused || state === 'menu' || state === 'shop' || state === 'util' || state === 'over' ? 0 : dt * sp);
  }
  // a hidden tab gets no animation frames: online it keeps time on a timer instead (browsers slow timers down there, so it steps
  // as many ticks as the clock says it owes), and never draws
  setInterval(function () {
    const now = performance.now(), gap = (now - bgLast) / 1000; if (!document.hidden || !NET.on || testHold) { if (document.hidden) bgLast = now; return; }
    bgLast = now; let n = Math.min(3600, Math.round(gap / DT * flySpeed(gap))); while (n-- > 0 && performance.now() - now < 1000) step();   // (at the flight speed, as a tab in view would)
    while (netBehind() && performance.now() - now < 80) step();
  }, 250);

  // start-up: the loading card shows over a freshly rolled scene while the sounds and fonts come in, then the menu takes over
  let booting = true;
  function booted() { if (!booting) return; booting = false; if (!el('card-load').hidden) show('menu'); }
  function bootBar(done, total) { const pc = Math.round(100 * done / total); el('load-fill').style.width = pc + '%'; el('load-text').textContent = 'LOADING ' + pc + '%'; el('load-bar').setAttribute('aria-valuenow', pc); }
  layout(); menuScene(); drawSetup(); show('load'); snapCam();
  {
    let done = 0, total = 1;                                        // one step for the fonts, then one per sound file
    // everything is checked in before the menu shows: every sound, the fonts, and each picture asked for so far
    const artWait = function () { if (!booting) return; if (ART.got + ART.lost >= ART.asked) booted(); else { el('load-text').textContent = 'LOADING ART ' + ART.got + ' / ' + ART.asked; setTimeout(artWait, 150); } };
    const step = function () { done++; bootBar(done, total); if (done >= total) artWait(); };
    if (AU && AU.preload) total += AU.preload(step);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(step, step); else step();
    setTimeout(booted, 60000);                                      // a very slow connection gets the menu anyway; the rest keeps loading behind it
  }
  { const jm = /[?&]join=([0-9a-fA-F]{6})/.exec(location.search); if (jm) { el('join-code').value = jm[1].toUpperCase(); netOpen({ t: 'join', code: jm[1].toUpperCase() }); } }
  requestAnimationFrame(frame);
  if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(function () { /* offline play is optional */ });

  // test hook
  window.FFE = {
    get state() { return state; }, set state(v) { state = v; }, get busy() { return { shots: shots.length, cooks: cooks.length, salvos: salvos.length, bullets: bullets.length, strikes: strikes.length, planes: planes.length, balls: balls.length, digs: digs.length, portals: portals.length, dfRays: dfRays.length, sfw: sfw.length, elec: elecBusy(), fw: fwBusy(), water: waterBusy(), shocks: shocks.length, vol: volBusy() }; }, get tanks() { return tanks; }, get cur() { return cur; }, get wind() { return wind; }, set wind(v) { wind = v; },
    get moves() { return moves; }, get fireN() { return fireN; }, get bullets() { return bullets; }, get mines() { return mines; }, get strikes() { return strikes; }, get planes() { return planes; }, get balls() { return balls; }, get grains() { return grains; }, get shots() { return shots; }, get W() { return W; }, H: H, get G() { return G; },
    get view() { return { S: S, VW: VW, VH: VH, camX: camX, camY: camY, zoom: zEff, want: zoom, k: pxK(), vx: vx, vy: vy, hold: camHold }; }, camMove: camMove, stepOnce: step, drawOnce: draw,
    get art() { return ART; }, get net() { return NET; }, get rng() { return rngS; }, set rng(v) { rngS = v | 0; }, snapMake: snapMake, snapLoad: snapLoad, simHash: simHash, goRun: goRun, netGo: netGo, get goReq() { return goReq; }, set goReq(v) { goReq = v; }, get ai() { return ai; }, set ai(v) { ai = v; }, set cur(v) { cur = v; }, get stT() { return stT; }, netInbox: netInbox, envRole: envRole, get time() { return time; }, set tickN(v) { tickN = v; }, get sparks() { return sparks; }, get smokes() { return smokes; }, get drops() { return drops; }, get geysers() { return geysers; }, get fires() { return fires; }, get shocks() { return shocks; }, get cooks() { return cooks; }, get wxT() { return wxT; }, set wxT(v) { wxT = v; }, get metT() { return metT; }, set metT(v) { metT = v; }, setCam: function (x, y, z) { vx = x; vy = y; if (z) zoom = z; camHold = true; }, spawnMeteor: spawnMeteor, layout: layout, get seats() { return seats; }, get kinds() { return kinds; }, KINDS: KINDS, netOpen: netOpen, hostStart: hostStart, get shopPl() { return shopPl; }, get utilPl() { return utilPl; }, utilNext: utilNext, utilPick: utilPick, get mini() { return mini; }, setMini: setMini, PV: PV,
    get says() { return says; }, get pot() { return pot; }, get vol() { return vol; }, get paused() { return paused; }, get tickN() { return tickN; }, set hold(v) { testHold = !!v; }, redraw: function () { hudDirty = true; drawHud(); }, get salvos() { return salvos; }, get digs() { return digs; }, get sfw() { return sfw; }, get storms() { return storms; },
    start: start, startGame: startGame, shopNext: shopNext, nextRound: nextRound, get players() { return players; }, get round() { return round; }, get sides() { return sides; }, get setup() { return setup; }, useItem: useItem, item: item, moveTank: moveTank, plan: plan, simShot: simShot, step: step, WEAPONS: WEAPONS, ITEMS: ITEMS, get final() { return final; },
    fire: fire, burst: burst, get env() { return ENV; }, get opts() { return opts; }, get wall() { return WALL; }, get grav() { return GRAV; }, lightning: lightning, get meteors() { return meteors; }, get ufos() { return ufos; }, get lum() { return lum; }, get lights() { return lights; }, get fx() { return { sparks: sparks.length, smokes: smokes.length, lights: lights.length, show: fsN, racks: fsRacks.length, showOn: !!fsShow }; }, tick: tick, step: step, WEAPONS: WEAPONS, simShot: simShot,
    seeThru: seeThru, scrHid: scrHid, scrIn: scrIn, scrMarkX: scrMarkX, camTarget: camTarget, volSees: function (t) { return vol ? volSees(t) : null; }, get screens() { return screens; }, get racks() { return fsRacks; }, get camXi() { return camXi; }, get camYi() { return camYi; },
    count: function () { const n = [0, 0, 0, 0, 0, 0, 0, 0]; for (let i = 0; i < G.length; i++) n[G[i] & 7]++; return n; }
  };
})();
