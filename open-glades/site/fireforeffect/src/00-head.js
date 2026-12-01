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

