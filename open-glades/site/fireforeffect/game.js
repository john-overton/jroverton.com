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
    { id: 'bnuke', name: 'BABY NUKE', ammo: 1, r: 32, dmg: 88, nuke: 1, ai: true },
    { id: 'nuke', name: 'NUKE', ammo: 1, r: 50, dmg: 125, nuke: 2 },
    { id: 'cluster', name: 'CLUSTER', ammo: 2, r: 7, dmg: 20, split: 5, ai: true },
    { id: 'mirv', name: 'MIRV', ammo: 1, r: 21, dmg: 52, split: 5, nuke: 0.5, ai: true },
    { id: 'area', name: 'AREA DENIAL', ammo: 1, r: 8, dmg: 20, split: 5, mines: 3, ai: true },
    { id: 'layer', name: 'MINE LAYER', ammo: 1, r: 11, dmg: 34, split: 3, kidMine: true },
    { id: 'barrage', name: 'BARRAGE', ammo: 1, r: 10, dmg: 26, salvo: 8, ai: true },
    { id: 'scatter', name: 'SCATTER BOMB', ammo: 2, r: 9, dmg: 20, scatter: 6, ai: true },
    { id: 'disco', name: 'DISCO BOMB', ammo: 1, r: 8, dmg: 14, ball: 10, disco: true, ai: true },
    { id: 'skipper', name: 'SKIPPER', ammo: 2, r: 9, dmg: 24, hops: 2, ai: true },
    { id: 'roller', name: 'ROLLER', ammo: 2, r: 12, dmg: 40, roll: true },
    { id: 'digger', name: 'DIGGER', ammo: 2, r: 13, dmg: 42, dig: 48 },
    { id: 'buster', name: 'BUNKER BUSTER', ammo: 1, r: 21, dmg: 62, rock: true, dig: 54, ai: true },
    { id: 'drone', name: 'STRAFING DRONE', ammo: 1, r: 15, dmg: 46, drone: true, ai: true },
    { id: 'guided', name: 'GUIDED BOMB', ammo: 1, r: 21, dmg: 62, rock: true, guided: true },
    { id: 'air', name: 'AIRSTRIKE', ammo: 1, call: 'air' },
    { id: 'rod', name: 'RODS FROM GOD', ammo: 1, call: 'rod' },
    { id: 'ion', name: 'ION CANNON', ammo: 1, call: 'ion' },
    { id: 'broken', name: 'BROKEN ARROW', ammo: 1, call: 'broken' },
    { id: 'plasma', name: 'PLASMA CUTTER', ammo: 2, dmg: 34, cone: true },
    { id: 'minigun', name: 'MINIGUN', ammo: 1, gun: 3 },
    { id: 'lance', name: 'LANCE', ammo: 2, dmg: 45, beam: true },
    { id: 'inferno', name: 'INFERNO', ammo: 2, r: 6, dmg: 10, napalm: 9, ai: true },
    { id: 'excav', name: 'EXCAVATOR', ammo: 2, r: 24, dust: true },
    { id: 'dirt', name: 'DIRT CHARGE', ammo: 3, r: 15, fill: LOOSE },
    { id: 'mover', name: 'EARTH MOVER', ammo: 1, r: 26, fill: LOOSE },
    { id: 'mother', name: 'MOTHER OF DIRT', ammo: 1, r: 37, fill: LOOSE },
    { id: 'mud', name: 'MUD CHARGE', ammo: 2, r: 19, dmg: 8, mud: true },
    { id: 'rain', name: 'RAIN MAKER', ammo: 2, r: 14, fill: WATER },
    { id: 'tracer', name: 'TRACER', ammo: 5, tracer: true }
  ];
  const COST = { heavy: 1500, bnuke: 5000, nuke: 12000, cluster: 1500, mirv: 9000, area: 3000, layer: 2000, barrage: 6000, scatter: 2000, disco: 3500, skipper: 1200, roller: 1500, digger: 1500, buster: 4000, drone: 3500, guided: 3000, air: 5000, rod: 9000, ion: 8000, broken: 14000, plasma: 2000, minigun: 4000, lance: 2500, inferno: 2500, excav: 800, dirt: 500, mover: 1200, mother: 2500, mud: 600, rain: 600, tracer: 100 };
  WEAPONS.forEach(function (w) { w.cost = COST[w.id] || 0; w.mass = ['bnuke', 'nuke', 'mirv', 'barrage', 'cluster', 'scatter', 'disco', 'area', 'air'].indexOf(w.id) >= 0; });
  // things a tank carries besides shells. shield: soaks damage until it is spent (a canopy: one hit from above, then gone). passive: works by itself.
  const ITEMS = [
    { id: 'sh_light', name: 'LIGHT SHIELD', cost: 1500, shield: 'light', hp: 40, col: '#8ad4ff' },
    { id: 'sh_med', name: 'MEDIUM SHIELD', cost: 3000, shield: 'medium', hp: 80, col: '#4a8fe0' },
    { id: 'sh_spring', name: 'SPRINGY SHIELD', cost: 4000, shield: 'spring', hp: 60, col: '#7dff5a' },
    { id: 'sh_heavy', name: 'HEAVY SHIELD', cost: 6000, shield: 'heavy', hp: 160, col: '#ffce5c' },
    { id: 'canopy', name: 'CANOPY PLATFORM', cost: 600, shield: 'canopy', hp: 1, col: '#c8ccd8' },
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

  // ---------- helpers ----------
  function rngOf(seed) { let a = seed >>> 0; return function () { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const rnd = Math.random;
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function abgr(hex, a) { const n = parseInt(hex.slice(1), 16); return (((a === undefined ? 255 : a) << 24) | ((n & 255) << 16) | (n & 0xff00) | (n >> 16)) >>> 0; }
  function store(k, v) { try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch (e) { /* private mode */ } return null; }
  function solid(c) { const m = c & 7; return m === DIRT || m === LOOSE || m === MUD || m === ROCK; }
  function cell(x, y) { return (x < 0 || x >= W || y >= H) ? ROCK : y < 0 ? AIR : G[y * W + x]; }

  // ---------- biomes, skies and weather ----------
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
  const BIOME_ROLL = ['grass', 'grass', 'snow', 'jungle', 'mountain', 'mars', 'moon', 'beach', 'desert', 'cheese', 'jello', 'yard', 'station', 'city'];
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
      PAL[MUD | s << 3] = abgr(s === 7 ? shadeHex(B.mud, 0.45) : shadeHex(B.mud, 1 - (s % 4) * 0.07));
      PAL[ROCK | s << 3] = abgr(s === 7 ? shadeHex(B.rock, 0.42) : shadeHex(B.rock, 1 - (s % 5) * 0.09 + (s === 5 ? 0.12 : 0)));
      if (B.city) PAL[DIRT | s << 3] = PAL[LOOSE | s << 3] = abgr(['#9aa0ac', '#4a4e58', '#a8584a', '#8a4638', '#2c3850', '#ffd97a', '#c8ccd4', '#2a2a30'][s]);   // concrete, asphalt, brick, mortar, glass, a lit window, roof, char
      if (B.pile && s >= 2 && s <= 4) PAL[ROCK | s << 3] = abgr(['#8a5a34', '#6e4526', '#a8743f'][s - 2]);   // the table under the plate: wood, its grain, and the lit edge
      if (B.station && s === 6) PAL[ROCK | s << 3] = abgr('#ffe27a');   // a lit port
      PAL[WATER | s << 3] = abgr(s & 1 ? shadeHex(B.water, 0.94) : B.water, 190);
      PAL[FIRE | s << 3] = abgr(['#7a2430', '#a83232', '#d8483e', '#e8603a', '#ff9a3c', '#ffb04a', '#ffe27a', '#fff3c4'][s]);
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
    yardArt = {}; const add = function (n) { const im = new Image(); im.src = 'art/yard/parts/' + n + '.png'; yardArt[n] = im; };
    YARD.far.concat(YARD.near, YARD.tuft, YARD.tall, YARD.low, YARD.things, YARD.one).forEach(add); for (const n in YARD.anim) for (let f = 0; f < YARD.anim[n]; f++) add(n + '-' + f);
  }
  function yardBase() { return Math.max(VH - 118, Math.min(VH - 40, 240)); }   // where the lawn starts. On a short screen it sits lower, so the fence's top stays in view
  function yardBuild() {                                                  // once the parts are in: paint both layers
    if (yardDone || !yardArt || hills.length < 2) return;
    for (const n in yardArt) if (!yardArt[n].complete) return;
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
    [['granny', 4], ['clock', 8]].forEach(function (a) { roomArt[a[0]] = []; for (let n = 0; n < a[1]; n++) { const im = new Image(); im.src = 'art/cheese/' + a[0] + '-' + n + '.png'; roomArt[a[0]].push(im); } });
  }
  function roomFrame(name, n) { const im = roomArt && roomArt[name][n]; return im && im.complete && im.naturalWidth ? im : null; }
  function drawRoom(li, ox, oy) {                                         // what moves, drawn over layer li at that layer's scroll offset
    if (!ROOM) return;
    const live = ambSet === 'cheese';                                     // sounds only while a round's ambience is running
    if (li === 0) {                                                       // the clock: the pendulum crosses once a second, a tick at each end
      const c = ROOM.clock, n = Math.floor(time), im = roomFrame('clock', Math.round((time % 2) * 4) % 8);
      if (im) cx.drawImage(im, ox + c.x, oy + c.y);
      if (n !== roomWas.tick) { if (live && roomWas.tick >= 0) snd('clock'); roomWas.tick = n; }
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
    fridgeArt = {}; ['wall', 'shelf', 'rail', 'lamp', 'glow'].concat(FRIDGE_SMALL, FRIDGE_LEFT, FRIDGE_RIGHT).forEach(function (n) { const im = new Image(); im.src = 'art/jello/parts/' + n + '.png'; fridgeArt[n] = im; });
  }
  function fridgeBuild() {                                                // once the parts are in: paint both layers. Layer x = screen x + 40 when the camera is at rest
    if (fridgeDone || !fridgeArt || hills.length < 2) return;
    for (const n in fridgeArt) if (!fridgeArt[n].complete) return;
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
      movers: [{ n: 'vulture', f: 4, fps: 5, k: 'fly', c: 2, s: 14, y: [0.06, 0.22], day: 1 }, { n: 'tumbleweed', f: 4, fps: 8, k: 'ground', c: 2, s: 26, l: 2, wind: 1 }] },
    snow: { rules: [[2, ['landmark-church-snow', 'landmark-igloo'], 460, 420, 5], [2, ['landmark-cabin'], 540, 420, 5, { f: 3, fps: 3 }]],
      movers: [{ n: 'snow-bird', f: 4, fps: 9, k: 'fly', c: 3, s: 24, y: [0.1, 0.32], day: 1 }] },
    mountain: { rules: [[2, ['landmark-chalet'], 520, 420, 5], [1, ['landmark-summit-cross'], 700, 500, 1]],
      movers: [{ n: 'eagle', f: 4, fps: 5, k: 'fly', c: 2, s: 18, y: [0.06, 0.24], day: 1 }, { n: 'landmark-gondola', k: 'cable', c: 2, s: 7, l: 2 }] },
    mars: { rules: [[2, ['landmark-outpost'], 560, 420, 4, { f: 2, fps: 1 }], [2, ['landmark-rover', 'landmark-dish'], 440, 420, 3]],
      movers: [{ n: 'dust-devil', f: 4, fps: 8, k: 'ground', c: 1, s: 10, l: 2, wind: 1 }, { n: 'satellite', k: 'fly', c: 1, s: 16, y: [0.06, 0.1] }] },
    moon: { rules: [[2, ['landmark-lander', 'landmark-flag'], 500, 420, 3], [2, ['landmark-buggy'], 620, 500, 3]],
      movers: [{ n: 'astronaut', f: 4, fps: 3, k: 'ground', c: 1, s: 4, l: 2 }, { n: 'satellite-moon', k: 'fly', c: 1, s: 14, y: [0.08, 0.14] }, { n: 'shooting-star', k: 'fly', c: 1, s: 150, y: [0.04, 0.3] }] },
    city: { strips: false, movers: [{ n: 'blimp', k: 'fly', c: 1, s: 6, y: [0.1, 0.16] }, { n: 'helicopter', f: 2, fps: 14, k: 'fly', c: 1, s: 34, y: [0.14, 0.3] }, { n: 'pigeon', f: 4, fps: 10, k: 'fly', c: 4, s: 28, y: [0.2, 0.42], day: 1 }, { n: 'plane', k: 'fly', c: 1, s: 50, y: [0.05, 0.1] }] },
    station: { strips: false, movers: [{ n: 'shuttle-fly', k: 'fly', c: 1, s: 30, y: [0.12, 0.3] }, { n: 'astronaut-eva', f: 2, fps: 1, k: 'fly', c: 1, s: 4, y: [0.3, 0.4] }, { n: 'cargo-drone', f: 2, fps: 6, k: 'fly', c: 2, s: 18, y: [0.2, 0.44] }, { n: 'comet', k: 'fly', c: 1, s: 120, y: [0.03, 0.2] }, { n: 'astronaut-close-0', k: 'visit', every: 58, dur: 30 }] }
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
    const A = kitArt[key] = {}, add = function (n) { if (A[n]) return; const im = new Image(); im.src = 'art/' + key + '/parts/' + n + '.png'; A[n] = im; };
    if (kit.strips !== false) { PANOS.forEach(function (n) { const im = new Image(); im.src = 'art/' + key + '/pano/' + n + '.png'; A['pano-' + n] = im; }); }   // ground: the land carrying on below the near range, down the screen (optional)
    (kit.rules || []).forEach(function (R) { const o = R[5] || {}; R[1].forEach(function (n) { if (o.f) for (let f = 0; f < o.f; f++) add(n + '-' + f); else add(n); }); });
    (kit.movers || []).forEach(function (m) { if (m.f) for (let f = 0; f < m.f; f++) add(m.n + '-' + f); else add(m.n); });
  }
  function kitTint() {                                                    // the kits are painted for daylight: this is what the hour and the weather do to them
    const sk = ENV.sky; return sk === 'night' || sk === 'marsnight' ? 'rgba(10,14,44,0.62)' : sk === 'storm' ? 'rgba(34,40,54,0.5)' : sk === 'dusk' ? 'rgba(74,40,92,0.36)' : sk === 'dawn' ? 'rgba(150,90,96,0.2)' : null;
  }
  function kitWash(g, w, h, tint) { if (!tint) return; g.globalCompositeOperation = 'source-atop'; g.fillStyle = tint; g.fillRect(0, 0, w, h); g.globalCompositeOperation = 'source-over'; }
  function kitBuild() {                                                   // once the parts are in: lay the ranges out, lowest and nearest last, and stand the landmarks on them
    if (kitDone || !kit || hills.length < 2) return;
    const A = kitArt[kitKey()]; for (const n in A) if (!A[n].complete) return;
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
    if (kit.movers) kit.movers.forEach(function (m) { if (m.k === 'cable') { const h = hills[Math.min(m.l, hills.length - 1)], k = h.c.getContext('2d'); let y = VH; for (let x = 0; x < hw; x += 8) y = Math.min(y, h.top[x]); m.cy = y - 16; k.fillStyle = '#3a3e4c'; k.fillRect(0, m.cy, hw, 1); } });   // the cable the gondolas ride, strung above the range
    if (kit.strips !== false) hills.forEach(function (h) { kitWash(h.c.getContext('2d'), hw, VH, tint); });
  }
  function drawKit(li, ox, oy) {                                          // what moves, drawn after layer li
    if (!kit || !kitDone) return;
    const A = kitArt[kitKey()], dark = ENV.time === 'night', last = hills.length - 1, frame = function (m, t) { const im = A[m.f ? m.n + '-' + (((t * (m.fps || 6)) | 0) % m.f) : m.n]; return im && im.naturalWidth ? im : null; };
    for (let i = 0; i < kitAnims.length; i++) { const a = kitAnims[i]; if (a.l === li) cx.drawImage(a.fr[(((time + a.ph) * a.fps) | 0) % a.fr.length], ox + a.x, oy + a.y); }
    if (!kit.movers) return;
    if (kitTint()) cx.globalAlpha = dark ? 0.5 : 0.8;                      // movers are not re-tinted: by night they fade into it instead
    kit.movers.forEach(function (m, mi) {
      if ((m.night && !dark) || (m.day && dark)) return;
      const ml = m.k === 'ground' || m.k === 'cable' ? Math.min(m.l || 0, last) : last; if (ml !== li) return;
      for (let q = 0; q < (m.c || 1); q++) {
        const seed = mi * 7.31 + q * 3.17, im = frame(m, time + seed); if (!im) continue;
        if (m.k === 'visit') {                                              // in at the side, across the corner and out over the top, turning slowly as it goes
          const cyc = m.every || 60, tt = time + 20 + seed * 9, p = (tt % cyc) / (m.dur || 28); if (p >= 1) continue;
          const pass = Math.floor(tt / cyc), left = pass & 1, w = im.width, hh = im.height, e = p * p * (3 - 2 * p), xin = -w * 0.5 + (VW * 0.17 + w) * Math.sin(p * Math.PI * 0.62), yy = VH * 0.22 - (VH * 0.22 + hh) * e;
          const h1 = Math.sin(pass * 127.1 + 3.3) * 43758.5453, h2 = Math.sin(pass * 311.7 + 1.7) * 43758.5453, r1 = h1 - Math.floor(h1), r2 = h2 - Math.floor(h2);   // each pass tumbles its own way: either direction, a third of a turn to a full turn, from any angle
          cx.save(); cx.translate(left ? xin : VW - xin, yy + hh / 2); cx.rotate(r1 * 6.283 + (r2 < 0.5 ? -1 : 1) * (0.33 + r2 * 1.3) * 6.283 * p); cx.imageSmoothingEnabled = true; cx.drawImage(im, -w / 2, -hh / 2); cx.restore(); cx.imageSmoothingEnabled = false;   // smoothed for this one drawing: turned pixel by pixel it shimmers
          continue;
        }
        if (m.k === 'fly') {
          const left = (q + mi) & 1, span = VW + 240 + (m.s > 60 ? 1400 : 0), t = (time * m.s * (0.8 + (q % 3) * 0.2) + seed * 97) % span, x = (left ? span - t : t) - 120, yb = hills[0].top[0] * (m.y[0] + (m.y[1] - m.y[0]) * ((seed * 0.37) % 1)) / 0.44;
          flip(im, x, Math.min(yb, VH * 0.6) + Math.sin(time * 0.7 + seed) * 8 + (m.s > 60 ? t * 0.12 : 0) + oy * 0.5, left);
        } else if (m.k === 'ground' || m.k === 'cable') {
          const h = hills[ml], hw = h.c.width, dir = m.wind ? (wind < 0 ? -1 : 1) : (q & 1 ? -1 : 1), sp = m.s * (m.wind ? 0.5 + Math.abs(wind) * 0.06 : 1), xx = (((seed * 211 + time * sp * dir) % hw) + hw) % hw, gy = m.k === 'cable' ? m.cy + im.height - 2 : h.top[xx | 0] + 3;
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
    W = clamp(VW, 780, 1260); G = new Uint8Array(W * H);   // half as wide again as the screen: the tanks are big now, and the view can be moved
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
            G[i] = (c & 0x38) | (wet ? MUD : DIRT);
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
          for (let t = 0; t < 2 && !went; t++, d = -d) for (let n = 1; n <= 40; n++) {
            const nx = x + d * n; if (nx < 0 || nx >= W) break;
            if (G[i + d * n] !== 0) break;
            if (G[b + d * n] === 0) { if (n <= 5) G[b + d * n] = c; else G[i + d * 5] = c; G[i] = 0; mv++; went = true; break; }
          }
        } else if (m === FIRE) {
          fn++;
          if (mb === WATER || (x > 0 && (G[i - 1] & 7) === WATER) || (x < W - 1 && (G[i + 1] & 7) === WATER) || (y > 0 && (G[i - W] & 7) === WATER)) { G[i] = 0; if (rnd() < 0.3) steam(x, y); continue; }
          let f = c;
          if (rnd() < 0.034) { const left = (c >> 3) - 1; if (left < 0) { G[i] = 0; continue; } f = FIRE | left << 3; G[i] = f; }
          if (cb === 0) { G[b] = f; G[i] = 0; mv++; continue; }
          if (rnd() < 0.03) { if (mb === DIRT || mb === LOOSE) G[b] = mb | SCORCH << 3; else if (mb === MUD) G[b] = DIRT | SCORCH << 3; }   // scorches earth, bakes mud dry
          if (y > 0 && G[i - W] === 0 && rnd() < 0.02) flame(x, y);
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
      G[i] = 0; if (++n % 5 === 0 && smokes.length < 400) puff(px, py, 2 + rnd() * 3, 1.2 + rnd() * 1.6, dir * (20 + rnd() * 36), -3 - rnd() * 8, rnd() * 0.12, rnd() < 0.5 ? '#9a968c' : '#6e6a66');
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
    for (let n = 0; n < gone.length; n++) { G[gone[n]] = 0; if (n % 4 === 0 && smokes.length < 420) puff(px, (gone[n] / W) | 0, 2 + rnd() * 2.5, 1 + rnd() * 1.4, dir * (14 + rnd() * 26), -2 - rnd() * 7, rnd() * 0.2, '#8a867c'); }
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
  function flame(x, y) { if (rnd() < 0.7) ember(x + 0.5, y - 1, (rnd() - 0.5) * 12, -14 - rnd() * 22, 0.25 + rnd() * 0.45, -0.12); else smoke(x, y - 2, 1.5 + rnd() * 1.5, 0.8 + rnd() * 0.8, 0, -8); }
  function steam(x, y) { sparks.push({ x: x, y: y, vx: (rnd() - 0.5) * 14, vy: -18 - rnd() * 20, life: 0.5 + rnd() * 0.5, col: '#e8f4ff', g: -0.05 }); if (rnd() < 0.2) snd('steam'); }
  let beams = [], bullets = [], discoN = 0, mines = [], strikes = [], planes = [], cones = [], balls = [], salvo = null;
  function puff(x, y, r, life, vx, vy, wait, col) { smoke(x, y, r, life, vx, vy, wait); if (smokes.length) smokes[smokes.length - 1].col = col; }
  const HEAT = ['#5a4660', '#d8483e', '#ff9a3c', '#ffe27a', '#ffffff'];

  // ---------- game state ----------
  let state = 'menu';              // menu | aim | flight | settle | over
  let hpShow = null, cooks = [];                                          // the tank whose health bar is up (tapped); what is still to go off in a dead tank
  let tanks = [], cur = 0, wind = 0, shots = [], grains = [], sparks = [], booms = [], floats = [];
  let again = false, ambSet = null;
  const AIRLESS = { moon: null, mars: 'drone', station: 'station' };   // next to no air: the fight is muffled (AU.thin), and this is all there is to hear besides
  function amb(off) { if (AU) AU.thin(!off && ENV.key in AIRLESS); const want = off ? null : ENV.key in AIRLESS ? AIRLESS[ENV.key] : (ENV.weather === 'rain' ? 'rain' : ENV.weather === 'storm' ? 'storm' : ENV.weather === 'snow' || (ENV.weather === 'dust' && ENV.key !== 'desert') ? 'wind' : ENV.key === 'grass' || ENV.key === 'jungle' || ENV.key === 'yard' || ENV.key === 'city' ? (ENV.key === 'yard' ? 'grass' : ENV.key) + (ENV.time === 'night' || ENV.time === 'dusk' ? '-night' : '-day') : ENV.key === 'cheese' ? 'cheese' : ENV.key === 'jello' ? 'fridge' : ENV.key === 'mountain' || ENV.key === 'beach' || ENV.key === 'desert' ? ENV.key : null); if (want !== ambSet && AU) { ambSet = want; AU.ambient(want); } }
  let quiet = 0, stT = 0, bannerT = 0, paused = false, ai = null, time = 0;
  const DEF = { walls: 'random', grav: 'auto', biome: 'random', rounds: '5', bounty: '1', cash: '10000', stipend: '1000', scale: '1', arms: 'buy', teams: 'off', win: 'score' };
  // what wins the war: the option says which tally counts; score breaks a tie
  function warTally(p) { return opts.win === 'wins' ? p.wins : opts.win === 'kills' ? p.kills : p.earned; }
  function warOrder(a, b) { return warTally(b) - warTally(a) || b.earned - a.earned; }
  let opts = {}; for (const k in DEF) opts[k] = DEF[k];
  try { const so = JSON.parse(store('ffe-opts') || 'null'); if (so) for (const k in DEF) if (typeof so[k] === 'string') opts[k] = so[k]; } catch (e) { /* keep the defaults */ }
  let setup = [1, 6, 0, 0, 0, 0, 0, 0];   // per colour: an index into MODES
  let kinds = [0, 0, 0, 0, 0, 0, 0, 0], kindsNow = [0, 0, 0, 0, 0, 0, 0, 0];   // per colour: 0 picks one at random, n is KINDS[n - 1]
  let sides = [0, 1, 0, 1, 0, 1, 0, 1];   // per colour: team A-D, used in a team game
  try { const sv = JSON.parse(store('ffe-setup3') || 'null'); if (sv && Array.isArray(sv.m) && sv.m.length === 8) { setup = sv.m.map(function (v) { return v >= 0 && v < MODES.length ? v | 0 : 0; }); sides = sv.s.map(function (v) { return v >= 0 && v < 4 ? v | 0 : 0; }); if (Array.isArray(sv.k) && sv.k.length === 8) kinds = sv.k.map(function (v) { return v >= 0 && v <= 9 ? v | 0 : 0; }); } } catch (e) { /* keep the default */ }
  // a game is several rounds; players carry money, weapons and kit from one to the next
  let players = [], round = 0, RATE = 1, blame = null, final = false, shopQ = [], shopPl = null, shopTab = 'w';
  // what tanks shout: when they fire, when they die, and when a shot pays out
  const SAY_FIRE = ["FIRE IN THE HOLE!", "EAT THIS!", "SPECIAL DELIVERY!", "INCOMING!", "HOLD STILL!", "SAY CHEESE!", "KNOCK KNOCK!", "CATCH!", "THIS ONE HAS YOUR NAME ON IT", "RETURN TO SENDER", "DUCK!", "HEADS UP!", "WITH LOVE", "NOTHING PERSONAL", "SURPRISE!", "FORE!", "FETCH!", "RING RING. IT'S FOR YOU", "HOPE YOU PACKED A HELMET", "DINNER IS SERVED", "SIGNED, SEALED, DELIVERED", "YOU MIGHT FEEL A PINCH", "SMILE FOR THE CAMERA", "GOING UP!", "MAIL CALL!", "TRY DODGING THIS", "I NEVER MISS. MOSTLY", "WINDAGE? WHAT WINDAGE", "GRAVITY, DO YOUR THING", "LOOK OUT BELOW!", "BOMBS AWAY!", "HAVE A NICE DAY", "SORRY IN ADVANCE", "SORRY, NOT SORRY", "THIS WILL ONLY HURT A LOT", "OPEN WIDE!", "PULL!", "HERE COMES THE BOOM", "RANGE: PERFECT. PROBABLY", "ONE SHELL, EXTRA CRISPY", "TRUST THE MATH", "I DID THE MATH", "I DID NOT DO THE MATH", "CLOSE YOUR EYES", "YOU'LL LOVE THIS ONE", "TAG, YOU'RE IT", "STEADY... STEADY...", "ADJUST FIRE!", "FIRE FOR EFFECT!", "SPLASH, OVER", "DANGER CLOSE!", "ON THE WAY!", "SHOT, OVER", "SEND IT!", "FULL SEND!", "LET IT RIP!", "LIGHT 'EM UP!", "ROUNDS COMPLETE", "TIME ON TARGET", "GOOD NIGHT!", "LIGHTS OUT!", "SWEET DREAMS", "DON'T BLINK", "WATCH THE BIRDIE", "PARDON MY REACH", "LONG DISTANCE CALL", "THINKING OF YOU", "MISSED ME? I WON'T", "MY TURN", "PAYBACK TIME", "THAT'S FOR LAST ROUND", "NOW IT'S PERSONAL", "FOR SCIENCE!", "FOR GLORY!", "FOR THE HIGH GROUND!", "AIM IS A SUGGESTION", "HOPE THIS LANDS", "PLEASE HIT SOMETHING", "WHO NEEDS A RANGEFINDER", "HIGH AND MIGHTY", "LOW AND FAST", "OVER THE HILL IT GOES", "UP, UP AND AWAY", "WHAT GOES UP...", "SAY HELLO TO MY SHELL", "KEEP THE CHANGE", "PAID IN FULL", "NO REFUNDS", "ONE WAY TICKET", "EXPRESS SHIPPING", "HANDLE WITH CARE", "FRAGILE: THIS SIDE BOOM", "BATTERIES INCLUDED", "SOME ASSEMBLY REQUIRED", "YOU ORDERED THE BOOM?", "TASTE THE RAINBOW", "HOT POTATO!", "IT'S RAINING STEEL", "ARTILLERY SAYS HI", "THE KING OF BATTLE CALLS", "FEELING LUCKY?", "HERE GOES NOTHING", "WATCH THIS", "HOLD MY FUEL CAN", "BOOM TIME"];
  const SAY_DIE = ["TELL MY CREW I LOVE THEM", "I REGRET NOTHING", "I REGRET EVERYTHING", "WORTH IT", "NOT LIKE THIS", "OH NO", "WELL, THAT HAPPENED", "RUDE", "I JUST WASHED THIS TANK", "THAT'LL BUFF OUT", "TIS BUT A SCRATCH", "OUCH", "I'M OKAY! NO I'M NOT", "WHO PUT THAT THERE", "LUCKY SHOT", "I WAS LAGGING", "MY ARMOUR WAS A LIE", "SHOULD HAVE BOUGHT A SHIELD", "SHOULD HAVE MOVED", "I KNEW I SHOULD HAVE MOVED", "WHERE WAS MY PARACHUTE", "INSURANCE WON'T COVER THIS", "THE WARRANTY JUST EXPIRED", "I WANT A REFUND", "AVENGE ME!", "REMEMBER ME", "DELETE MY BROWSER HISTORY", "TELL MOM I TRIED", "SEE YOU NEXT ROUND", "I'LL BE BACK", "THIS ISN'T OVER", "GG", "GG, I GUESS", "NICE SHOT. I HATE IT", "GOOD SHOT, SADLY", "OKAY, THAT WAS GOOD", "I FELT THAT ONE", "IS IT HOT IN HERE?", "DO YOU SMELL SMOKE?", "THAT'S GOING TO LEAVE A MARK", "MAYDAY! MAYDAY!", "ABANDON TANK!", "EJECT! EJECT!", "THERE IS NO EJECT BUTTON", "MEDIC!", "MECHANIC!", "WHO'S DRIVING THIS THING", "I BLAME THE WIND", "I BLAME THE GUNNER", "I BLAME GRAVITY", "BLAME THE TERRAIN", "THE GROUND BETRAYED ME", "IT WAS THE MUD", "I SAW THAT COMING", "I DID NOT SEE THAT COMING", "FROM WHERE?!", "HOW?!", "WHY ME", "WHY IS IT ALWAYS ME", "EVERY TIME", "NOT AGAIN", "ONE MORE TURN, PLEASE", "I HAD A PLAN", "IT WAS A GOOD PLAN", "PLAN B, THEN", "SO CLOSE", "I WAS WINNING", "I HAD SO MUCH MONEY", "SPEND MY BOUNTY WISELY", "MY NUKE! I NEVER USED IT", "I WAS SAVING THAT SHELL", "TAKE CARE OF MY FUEL", "TELL THE SHOP I'M SORRY", "LIGHTS OUT FOR ME", "BEDTIME", "TIME FOR A NAP", "JUST RESTING", "I'LL WALK IT OFF", "I CAN'T FEEL MY TREADS", "THERE GO THE TREADS", "TURRET DOWN", "SCRAP METAL NOW", "RUST IN PEACE", "REST IN PIECES", "TANKS FOR NOTHING", "TANKS FOR THE MEMORIES", "TANK YOU VERY MUCH", "IT'S BEEN A BLAST", "GOING OUT WITH A BANG", "BOOM. THAT WAS ME", "WHAT A WAY TO GO", "AT LEAST IT WAS QUICK", "CURSE YOU!", "YOU'LL PAY FOR THAT", "I'LL HAUNT YOU", "MY GHOST WILL AIM BETTER", "SEE YOU IN THE SHOP", "CHEAP SHOT", "THAT'S CHEATING", "REPORTED", "UNINSTALLING", "NERF THAT WEAPON", "WORKING AS INTENDED", "I'M TOO OLD FOR THIS", "NOT THE FACE", "I LEFT THE OVEN ON", "WAS THAT YOUR BEST? ...YES"];
  const COMBO = ['', '', 'DOUBLE TAP!', 'TRIPLE THREAT!', 'QUAD DAMAGE!', 'FIVE-FINGER DISCOUNT!', 'SIX PACK!', 'LUCKY SEVEN!'];
  let says = [], pot = null;
  function say(t, text, kind) { for (let i = says.length - 1; i >= 0; i--) if (says[i].tank === t && says[i].kind === kind) says.splice(i, 1); says.push({ tank: t, x: t.x, y: t.y, text: text, kind: kind || '', col: kind === 'pay' ? '' : t.team.lite, t: 0, dur: kind === 'pay' ? 3 : 2.4 }); }
  function pick(list) { return list[(rnd() * list.length) | 0]; }
  // a shot is paid when it has finished: damage and kills, times the number of enemy tanks it hurt
  function payPot() {
    const p = pot; pot = null; if (!p || !p.sum) return;
    const n = Math.max(1, p.hit.length), got = Math.round(p.sum * n * RATE); earn(p.by.pl, p.sum * n);
    const text = (n > 1 ? COMBO[Math.min(n, COMBO.length - 1)] + ' x' + n + ' BOUNTY ' : '') + '+$' + fmt(got); NET.lastPay = { id: p.by.id, text: text };
    say(p.by, text, 'pay'); if (n > 1) snd('win'); hudDirty = true;
  }
  function fmt(n) { return Math.round(n).toLocaleString('en-US'); }
  function earn(p, base) { const v = Math.round(base * RATE); p.money += v; p.earned += v; p.got += v; }
  function sidesAlive() { const seen = []; for (let i = 0; i < tanks.length; i++) if (tanks[i].alive && seen.indexOf(tanks[i].side) < 0) seen.push(tanks[i].side); return seen.length; }

  function surfaceAt(x) { for (let y = 0; y < H; y++) if (solid(G[y * W + x])) return y; return H - 1; }
  function rollEnv() {
    const key = opts.biome === 'random' ? BIOME_ROLL[(rnd() * BIOME_ROLL.length) | 0] : opts.biome, b = BIOMES[key];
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
  function newMatch() {
    rollEnv();
    generate((Math.random() * 1e9) | 0);
    const order = players.slice().sort(function () { return rnd() - 0.5; }), slot = (W - 90) / order.length;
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
    says = []; pot = null; hpShow = null; cooks = []; shots = []; grains = []; sparks = []; booms = []; floats = []; smokes = []; lights = []; beams = []; bullets = []; mines = []; strikes = []; planes = []; cones = []; balls = []; salvo = null;
    wind = Math.round((rnd() - 0.5) * 12); cur = -1; paused = false;
    buildTankHud(); beginTurn(0); camReset(); snd('start'); amb();
    el('env').textContent = envLabel();
  }
  function beginTurn(i, fromNet) {
    if (cityOut === 1 && outBack === null) outBack = time + 3;           // the city's power comes back three seconds into the turn after a nuclear burst
    el('dial-move').classList.add('shut'); hits = []; deathFocus = null; camHold = false;                                                      // a new turn: the camera goes to whoever is up, at whatever zoom is set
    const wasAuth = NET.on && !fromNet && netAuth(cur);                  // whoever ran the turn that just ended tells the others how it came out
    cur = i; state = 'aim'; blame = null; const t = tanks[cur];
    if (t.beacon && t.beacon.spent) t.beacon = null;                     // a beacon lasts for the one shot after the tracer
    if (t.ammo[t.w] <= 0) t.w = 0;
    banner(t.team.name + (locked(t) ? ' IS AIMING' : ' — YOUR SHOT'), t.team.lite);
    ai = t.cpu && (!NET.on || NET.host) ? { t: 0, plan: null } : null;
    hudDirty = true; snd('turn');
    if (wasAuth) netSync(false);
  }
  function nextTurn() {
    payPot();
    if (sidesAlive() <= 1) return endRound();
    let i = cur;
    do { i = (i + 1) % tanks.length; if (i === 0) wind = clamp(wind + Math.round((rnd() - 0.5) * 8), -10, 10); } while (!tanks[i].alive);
    beginTurn(i);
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
    let title = alive.length ? (tm ? 'TEAM ' + 'ABCD'[side - 10] : alive[0].team.name) + ' WINS ROUND ' + round : 'NOBODY WINS ROUND ' + round, col = alive.length ? alive[0].team.lite : '';
    if (final) {
      const top = players.slice().sort(warOrder)[0];                    // for a team, rounds won are its best member's (they win together); kills and score add up
      if (tm) { const sum = {}, cash = {}; players.forEach(function (p) { sum[p.side] = opts.win === 'wins' ? Math.max(sum[p.side] || 0, p.wins) : (sum[p.side] || 0) + warTally(p); cash[p.side] = (cash[p.side] || 0) + p.earned; }); let bs = null; for (const k in sum) if (bs === null || sum[k] > sum[bs] || (sum[k] === sum[bs] && cash[k] > cash[bs])) bs = k; title = 'TEAM ' + 'ABCD'[bs - 10] + ' WINS THE WAR'; col = top.col.lite; }
      else { title = top.col.name + ' WINS THE WAR'; col = top.col.lite; }
    }
    el('over-title').textContent = title; el('over-title').style.color = col;
    el('over-sub').textContent = final ? 'Final standings after ' + round + (round > 1 ? ' rounds.' : ' round.') : 'Round ' + round + ' of ' + opts.rounds + '. The shop opens next.';
    el('over-table').innerHTML = scoreTable(); el('btn-again').textContent = NET.on && !NET.host ? 'WAITING FOR HOST' : final ? (NET.on ? 'BACK TO LOBBY' : 'NEW GAME') : 'NEXT ROUND'; el('btn-again').disabled = NET.on && !NET.host;
    show('over'); snd('over', alive.length && !alive[0].cpu);      // the weather bed keeps playing under the scoreboard
  }

  // ---------- shots ----------
  function muzzle(t) { const a = t.a * Math.PI / 180; return { x: t.x + Math.cos(a) * 18, y: t.y - 10 - Math.sin(a) * 18, c: Math.cos(a), s: Math.sin(a) }; }
  function speedOf(p) { return 60 + p * 2.7; }
  function fire() {
    if (state !== 'aim' || paused) return;
    const t = tanks[cur], w = WEAPONS[t.w], m = muzzle(t), v = speedOf(t.p);
    if (NET.on) { if (NET.ghost) pot = null; else if (!netAuth(cur)) return; else netSend({ k: 'fire', a: t.a, p: t.p, w: t.w, x: t.x, y: t.y }); }
    payPot(); blame = t; pot = { by: t, sum: 0, hit: [] }; t.threat += 1 + (w.cost || 0) / 1500; say(t, pick(SAY_FIRE), '');
    if (t.ammo[t.w] !== Infinity) t.ammo[t.w]--;
    closePicker();
    if (w.gun) { if (t.beacon) t.beacon.spent = true; salvo = { t: t, w: w, time: w.gun, acc: 0, n: 0 }; state = 'flight'; ai = null; hudDirty = true; bannerT = 0; el('banner').classList.remove('on'); return; }
    if (w.salvo) {                                                        // a barrage: shell after shell from the barrel
      if (t.beacon) t.beacon.spent = true;
      salvo = { t: t, w: w, left: w.salvo, next: 0 }; state = 'flight'; ai = null; hudDirty = true; bannerT = 0; el('banner').classList.remove('on'); return;
    }
    if (w.cone) { if (t.beacon) t.beacon.spent = true; plasma(t, w, m); state = 'flight'; ai = null; hudDirty = true; bannerT = 0; el('banner').classList.remove('on'); return; }
    if (w.beam) { lance(t, w, m); state = 'flight'; ai = null; hudDirty = true; bannerT = 0; el('banner').classList.remove('on'); return; }
    if (w.tracer) t.trace = []; else if (t.beacon) t.beacon.spent = true;
    shots.push({ x: m.x, y: m.y, vx: m.c * v, vy: -m.s * v, w: w, own: t, t: 0, wet: false });
    for (let i = 0; i < 12; i++) ember(m.x, m.y, m.c * (30 + rnd() * 70) + (rnd() - 0.5) * 36, -m.s * (30 + rnd() * 70) + (rnd() - 0.5) * 36, 0.2 + rnd() * 0.25, 0.2);
    for (let i = 0; i < 4; i++) smoke(m.x + m.c * i * 2, m.y - m.s * i * 2, 2 + rnd() * 2, 0.6 + rnd() * 0.5, m.c * (14 - i * 3), -m.s * (14 - i * 3) - 4, i * 0.03);
    light(m.x, m.y, 26, 0.14); snd(w.tracer ? 'ping' : 'fire', w.r > 18); if (AU) AU.whistle(0);
    state = 'flight'; ai = null; hudDirty = true; bannerT = 0; el('banner').classList.remove('on');
  }
  function hitsTank(x, y, s) {
    for (let i = 0; i < tanks.length; i++) { const t = tanks[i]; if (!t.alive || (s && t === s.own && s.t < 0.3)) continue; if (Math.abs(x - t.x) <= 14 && y >= t.y - KINDS[t.kind || 0].hh * 2 && y <= t.y) return t; }
    return null;
  }
  // moves a shot one step; returns 0 flying, 1 burst at (s.x, s.y), 2 left the field
  function stepShot(s, real) {
    s.t += DT;
    const ix0 = s.x | 0, iy0 = s.y | 0, inW = iy0 >= 0 && iy0 < H && ix0 >= 0 && ix0 < W && (G[iy0 * W + ix0] & 7) === WATER;
    if (!s.jet) s.vy += GRAV * DT;
    if (inW) { s.vx *= 0.9; s.vy *= 0.9; if (real && !s.wet) { s.wet = true; splash(s.x, s.y, 10); snd('splash'); } } else { if (!s.jet && !s.calm) s.vx += wind * WIND_K * DT; if (real) s.wet = false; }
    const n = Math.max(1, Math.ceil(Math.max(Math.abs(s.vx), Math.abs(s.vy)) * DT)), dy = s.vy * DT / n; let dx = s.vx * DT / n;
    for (let k = 0; k < n; k++) {
      let nx = s.x + dx; const ny = s.y + dy;
      if (WALL !== 'out' && (nx < 0 || nx >= W)) {                        // side walls: wrap round, or bounce (a spring wall adds speed)
        if (WALL === 'solid') { s.x = nx < 0 ? 0 : W - 1; s.y = ny; return 1; }   // a solid wall: whatever hits it goes off there
        if (WALL === 'wrap') nx += nx < 0 ? W : -W;
        else { const e = WALL === 'spring' ? 1.25 : 0.92; s.vx = -s.vx * e; dx = -dx * e; if (WALL === 'spring') s.vy *= 1.08; nx = nx < 0 ? 0.5 : W - 0.5; if (real) { snd(WALL === 'spring' ? 'spring' : 'bounce'); for (let q = 0; q < 6; q++) sparks.push({ x: nx, y: ny, vx: (nx < 5 ? 1 : -1) * rnd() * 50, vy: (rnd() - 0.5) * 60, life: 0.3, col: WALL === 'spring' ? '#7dff5a' : '#ff9a3c', g: 0.4 }); } }
      }
      if (real) for (let q = 0; q < tanks.length; q++) {                  // shields that meet a shell before the tank does
        const o = tanks[q]; if (!o.alive || !o.sh || (o === s.own && s.t < 0.5)) continue;
        if (o.sh.kind === 'spring') { const ex = nx - o.x, ey = ny - (o.y - 8), d2 = ex * ex + ey * ey; if (d2 < 676 && ex * s.vx + ey * s.vy < 0) { const d = Math.sqrt(d2) || 1, ux = ex / d, uy = ey / d, dot = s.vx * ux + s.vy * uy; s.vx = (s.vx - 2 * dot * ux) * 0.9; s.vy = (s.vy - 2 * dot * uy) * 0.9; o.sh.hp -= 12; o.sh.flash = 0.3; snd('spring'); for (let z = 0; z < 6; z++) sparks.push({ x: nx, y: ny, vx: ux * 60 + (rnd() - 0.5) * 50, vy: uy * 60 + (rnd() - 0.5) * 50, life: 0.3, col: '#7dff5a', g: 0.4 }); if (o.sh.hp <= 0) { o.sh = null; hudDirty = true; snd('steam'); } return 0; } }
        else if (o.sh.kind === 'canopy' && s.vy > 0 && Math.abs(nx - o.x) <= 21 && ny >= o.y - 36 && ny <= o.y - 30) return 1;   // bursts on the roof
      }
      const ix = Math.floor(nx), iy = Math.floor(ny);
      if (ix < -80 || ix >= W + 80 || iy >= H) return 2;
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
    if (s.pen > 0) { s.pen--; if (real) { G[iy * W + ix] = 0; if (rnd() < 0.3) sparks.push({ x: ix, y: iy, vx: -s.vx * 0.2 + (rnd() - 0.5) * 30, vy: -s.vy * 0.2 - 20, life: 0.4, col: ENV.b.top, g: 1 }); } return s.pen > 0 ? 2 : 0; }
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
    if (real) { snd('bounce'); for (let q = 0; q < 7; q++) sparks.push({ x: ix, y: iy - 1, vx: (rnd() - 0.5) * 60, vy: -20 - rnd() * 50, life: 0.35 + rnd() * 0.3, col: q & 1 ? ENV.b.top : ENV.b.dirt, g: 1 }); }
    return 1;
  }
  // a roller follows the ground, downhill for preference; it bursts when it meets a tank, a wall or a climb it has no momentum for
  function stepRoll(s) {
    const R = s.roll; s.t += DT; R.acc += 58 * DT;
    while (R.acc >= 1) {
      R.acc--; const nx = s.x + R.dir;
      if (nx < 1 || nx >= W - 1 || ++R.dist > 280) return 1;
      if (solid(cell(nx, s.y))) { if (!solid(cell(nx, s.y - 1)) && R.climb < 5) { s.y--; R.climb++; } else return 1; }
      s.x = nx; let d = 0;
      while (s.y < H - 1 && !solid(cell(s.x, s.y + 1))) { s.y++; d++; }
      if (d) R.climb = Math.max(0, R.climb - d);
      if (hitsTank(s.x, s.y, s)) return 1;
      if (R.dist % 7 === 0) { snd('roll'); if (rnd() < 0.5) sparks.push({ x: s.x, y: s.y, vx: -R.dir * 10, vy: -12, life: 0.3, col: '#c9a070', g: 1 }); }
    }
    return 0;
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
    if (AU) AU.whistle(shots.length && !shots[0].roll && !shots[0].dig ? shots[0].vy : null);
    for (let i = shots.length - 1; i >= 0; i--) {
      const s = shots[i];
      if (s.w.guided && s.own && s.own.beacon) {                          // once it is coming down it lights a jet and drives at the beacon
        const B = s.own.beacon, dx = B.x - s.x, dy = B.y - s.y, d = Math.sqrt(dx * dx + dy * dy) || 1;
        if (!s.jet && s.vy > 0 && s.t > 0.35) { s.jet = true; snd('jet'); light(s.x, s.y, 40, 0.3); }
        if (s.jet) {
          if (d < 5) { shots.splice(i, 1); s.dir = dx < 0 ? -1 : 1; burst(s.x, s.y, s.w, s); continue; }
          s.vx = dx / d * 400; s.vy = dy / d * 400;
          for (let k = 0; k < 3; k++) ember(s.x, s.y, -s.vx * 0.15 + (rnd() - 0.5) * 40, -s.vy * 0.15 + (rnd() - 0.5) * 40, 0.2 + rnd() * 0.3, 0.2);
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
          const a = Math.atan2(s.vy, s.vx) + (rnd() - 0.5) * 0.07;
          bullets.push({ x: s.x, y: s.y, vx: Math.cos(a) * 430, vy: Math.sin(a) * 430, own: s.own, life: 1.1 }); snd('gun');
        }
        if (tickN % 7 === 0) snd('buzz');
      }
      const vy0 = s.vy, vx0 = s.vx, r = s.roll ? stepRoll(s) : s.dig ? stepDig(s) : stepShot(s, true);
      if (r === 0 && s.w.split && !s.kid && vy0 <= 0 && s.vy > 0) {   // a cluster breaks up at the top of its arc
        shots.splice(i, 1); const n = s.w.split + (s.w.mines || 0);
        for (let k = 0; k < n; k++) shots.push({ x: s.x, y: s.y, vx: s.vx * (0.62 + k * 0.76 / (n - 1)), vy: -14 + k * 28 / (n - 1), w: s.w.kidMine || (s.w.mines && k % 3 === 1) ? MINE : s.w, own: s.own, t: 1, kid: true, wet: false });
        for (let k = 0; k < 14; k++) ember(s.x, s.y, (rnd() - 0.5) * 90, (rnd() - 0.5) * 90, 0.3 + rnd() * 0.2, 0.3);
        smoke(s.x, s.y, 3, 0.6, 0, -4); light(s.x, s.y, 22, 0.15); snd('split');
        continue;
      }
      if (r === 0) {
        if (s.roll || s.dig) continue;
        if (s.w.tracer) { if (tickN & 1) s.own.trace.push(Math.round(s.x), Math.round(s.y)); }
        else if ((tickN & 1) === 0) sparks.push({ x: s.x, y: s.y, vx: 0, vy: -4, life: 0.35, col: s.wet ? '#bfe6ff' : '#d8d2e8', g: 0 });
        continue;
      }
      if (r === 1 && !s.roll && !s.dig && !hitsTank(s.x, s.y, s)) {          // struck the ground: some shells are only getting started
        if (s.w.mine) { mines.push({ x: Math.round(s.x), y: Math.round(s.y), own: s.own, t: 0, fuse: -1 }); shots.splice(i, 1); snd('arm'); continue; }
        if (s.w.roll) { s.x = Math.round(s.x); s.y = Math.round(s.y); s.roll = { dir: vx0 < 0 ? -1 : 1, climb: 0, dist: 0, acc: 0 }; snd('thud'); continue; }
        if (s.w.dig) { const v = Math.sqrt(vx0 * vx0 + vy0 * vy0) || 1; s.dig = { ux: vx0 / v, uy: vy0 / v, left: s.w.dig, n: 0, air: 0, acc: 0 }; continue; }
      }
      shots.splice(i, 1); s.dir = vx0 < 0 ? -1 : 1;
      if (r === 1) burst(s.x, s.y, s.w, s);
    }
  }
  function updateSalvo() {
    if (!salvo) return;
    const t = salvo.t; salvo.next -= DT;
    if (!t.alive) { salvo = null; return; }
    if (salvo.w.gun) {                                                    // minigun: 48 rounds a second at full power, whatever the power dial says
      salvo.time -= DT; salvo.acc += 48 * DT;
      while (salvo.acc >= 1) {
        salvo.acc--; salvo.n++;
        const m = muzzle(t), a = Math.atan2(-m.s, m.c) + (rnd() - 0.5) * 0.035, v = speedOf(100) * (0.985 + rnd() * 0.03);
        bullets.push({ x: m.x, y: m.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, own: t, life: 7, age: 0, g: 1 });
        if (salvo.n % 3 === 0) { snd('gun'); ember(m.x, m.y, m.c * 60 + (rnd() - 0.5) * 50, -m.s * 60 + (rnd() - 0.5) * 50, 0.15 + rnd() * 0.15, 0.2); }
        if (salvo.n % 8 === 0) { light(m.x, m.y, 20, 0.08, 0.7); sparks.push({ x: t.x - m.c * 6, y: t.y - 14, vx: -m.c * 30 + (rnd() - 0.5) * 20, vy: -40 - rnd() * 30, life: 0.5, col: '#ffe27a', g: 1 }); }
      }
      shake = Math.max(shake, 0.8);
      if (salvo.time <= 0) salvo = null;
      return;
    }
    if (salvo.next > 0) return;
    const m = muzzle(t), v = speedOf(t.p) * (1 + (rnd() * 2 - 1) * 0.02);   // each shell within 2% of the set power
    shots.push({ x: m.x, y: m.y, vx: m.c * v, vy: -m.s * v, w: salvo.w, own: t, t: 0, wet: false, kid: true });
    for (let i = 0; i < 7; i++) ember(m.x, m.y, m.c * (30 + rnd() * 70) + (rnd() - 0.5) * 36, -m.s * (30 + rnd() * 70) + (rnd() - 0.5) * 36, 0.2 + rnd() * 0.25, 0.2);
    smoke(m.x, m.y, 2 + rnd() * 2, 0.6 + rnd() * 0.5, m.c * 12, -m.s * 12 - 4);
    light(m.x, m.y, 26, 0.12); snd('fire'); t.flash = 0; shake = Math.max(shake, 1.5);
    salvo.next = 0.13; if (--salvo.left <= 0) salvo = null;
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
        if (tt) { damage(tt, 2, b.vy > 150 ? tt.y - 40 : tt.y); ember(b.x, b.y, -b.vx * 0.1, -30, 0.25); dead = true; break; }
        const c = G[iy * W + ix], m = c & 7;
        if (solid(c)) { if (m === ROCK && ENV.b.station) snd('clink'); if (m !== ROCK && iy < H - FLOOR && rnd() < 0.6) G[iy * W + ix] = 0; sparks.push({ x: b.x, y: b.y, vx: -b.vx * 0.08 + (rnd() - 0.5) * 30, vy: -25 - rnd() * 25, life: 0.25, col: m === ROCK ? '#fff3c4' : '#c9a070', g: 1 }); dead = true; }
        else if (m === WATER) { b.life -= 0.05; if (rnd() < 0.1) sparks.push({ x: b.x, y: b.y, vx: 0, vy: -20, life: 0.2, col: '#bfe6ff', g: 1 }); }
      }
      if (dead) bullets.splice(i, 1);
    }
  }
  // ---------- weather ----------
  const BOLT = { id: 'bolt', r: 7, dmg: 18 }, METEOR = { id: 'meteor', r: 11, dmg: 28 };
  let wxT = 6, farT = 4, bolts = [], meteors = [], skyFlash = 0, ufos = [], ufoT = 5, metT = 10;
  function spawnMeteor() {                                                 // starts far above the top of the view and comes down steeply
    const tx = 20 + rnd() * (W - 40), vy = 260 + rnd() * 90, y0 = Math.min(camY, 0) - 620, t = (groundAt(tx) - y0) / vy; let vx = (rnd() < 0.5 ? 1 : -1) * (20 + rnd() * 40), x0 = tx - vx * t;
    if (x0 < 5 || x0 > W - 5) { vx = -vx; x0 = tx - vx * t; } if (x0 < 5 || x0 > W - 5) { vx *= 0.2; x0 = tx - vx * t; }
    meteors.push({ x: x0, y: y0, vx: vx, vy: vy, w: METEOR, own: null, t: 1, kid: true, wet: false, calm: true, jet: true }); snd('drop');
  }
  function lightning(x) {
    const gy = groundAt(x), pts = []; let px = x + (rnd() - 0.5) * 60;
    for (let y = Math.min(-20, camY - 10); y < gy; y += 7) { px += (x - px) * 0.18 + (rnd() - 0.5) * 12; pts.push(Math.round(px), y); }
    pts.push(x, gy); bolts.push({ pts: pts, t: 0 });
    blast(x, gy, BOLT); light(x, gy - 24, 230, 0.7, 1.5); lights[lights.length - 1].pen = 22; skyFlash = 1; shake = Math.max(shake, 6); snd('thunder');
  }
  function updateWeather() {
    const wx = ENV.weather;
    if (skyFlash > 0) skyFlash = Math.max(0, skyFlash - DT * 3.5);
    for (let i = bolts.length - 1; i >= 0; i--) { bolts[i].t += DT; if (bolts[i].t > 0.28) bolts.splice(i, 1); }
    for (let i = meteors.length - 1; i >= 0; i--) {
      const m = meteors[i], r = stepShot(m, true);
      for (let k = 0; k < 2; k++) ember(m.x, m.y, -m.vx * 0.1 + (rnd() - 0.5) * 20, -m.vy * 0.1 + (rnd() - 0.5) * 20, 0.3 + rnd() * 0.5, 0.1);
      if (r) { meteors.splice(i, 1); if (r === 1) { m.dir = m.vx < 0 ? -1 : 1; burst(m.x, m.y, METEOR, m); } }
    }
    for (let i = ufos.length - 1; i >= 0; i--) { const u = ufos[i]; u.t += DT; u.x += u.vx * DT; u.y += u.vy * DT + Math.sin(u.t * 5) * 0.15; if (u.x < -40 || u.x > SW + 40 || u.y < -30 || u.y > SH * 0.75) ufos.splice(i, 1); }
    if (state !== 'aim' && state !== 'flight' && state !== 'settle') return;
    if (ENV.b.ufos) {                                                     // sightseers: saucers crossing the sky at odd angles
      ufoT -= DT;
      if (ufoT <= 0) { ufoT = 50 + rnd() * 110; const dir = rnd() < 0.5 ? 1 : -1, sp = 35 + rnd() * 90, a = (rnd() - 0.5) * 0.9; ufos.push({ x: dir > 0 ? -20 : SW + 20, y: SH * (0.06 + rnd() * 0.4), vx: dir * sp * Math.cos(a), vy: sp * Math.sin(a) * 0.6, t: 0, big: rnd() < 0.3 }); snd('ufo'); }
    }
    if (ENV.b.meteors && wx !== 'meteor') { metT -= DT; if (metT <= 0) { metT = 12 + rnd() * 20; if (!NET.on || netAuth(cur)) spawnMeteor(); } }   // and the odd meteor, whoever's turn it is
    if (wx === 'rain' || wx === 'storm') {                                // rain really does fill the low ground, slowly
      if (rnd() < (wx === 'storm' ? 0.28 : 0.14)) {
        const x = (rnd() * W) | 0; let y = 0; while (y < H && G[y * W + x] === 0) y++;
        if (y > 2 && y < H) { if ((G[y * W + x] & 7) === FIRE) G[y * W + x] = 0; else G[(y - 1) * W + x] = WATER | (x & 1) << 3; }
      }
    }
    if (wx !== 'storm' && wx !== 'meteor') return;
    if (wx === 'storm') { farT -= DT; if (farT <= 0) { farT = 5 + Math.random() * 7; skyFlash = Math.max(skyFlash, 0.35); snd('thunder', 1); } }   // sheet lightning far off: looks and sound only, so it stays off the shared dice
    wxT -= DT; if (wxT > 0) return;
    if (wx === 'storm') { wxT = 9 + rnd() * 13; if (rnd() < 0.35) { skyFlash = 0.7; snd('thunder', 1); } else if (!NET.on || netAuth(cur)) lightning(20 + ((rnd() * (W - 40)) | 0)); }
    else { wxT = 7 + rnd() * 10; if (!NET.on || netAuth(cur)) spawnMeteor(); }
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
    for (let i = mines.length - 1; i >= 0; i--) {
      const m = mines[i]; m.t += DT;
      if (m.y < H - FLOOR - 1 && !solid(cell(m.x, m.y + 1))) m.y++;
      if (m.fuse < 0 && m.t > 1) for (let k = 0; k < tanks.length; k++) { const t = tanks[k]; if (t.alive && Math.abs(t.x - m.x) <= 16 && m.y >= t.y - 18 && m.y <= t.y + 3) { m.fuse = 0.05; snd('arm'); } }
      if (m.fuse >= 0) { m.fuse -= DT; if (m.fuse <= 0) { mines.splice(i, 1); blast(m.x, m.y, MINE); } }
    }
  }
  function groundAt(x, from) { x = clamp(Math.round(x), 0, W - 1); for (let y = Math.max(0, from || 0); y < H; y++) if (solid(G[y * W + x])) return y; return H - 1; }
  // called-in strikes: an aircraft's bomb run, a rod dropped from orbit, a beam from the sky
  // sends an aircraft across for a Broken Arrow: a bomber with a load for both sides of the smoke, or (no load) a gunship
  function flyIn(k, dir, w, offs) {
    let top = H; for (let x = 0; x < W; x += 4) top = Math.min(top, groundAt(x));
    const alt = Math.max(12, top - 55), x0 = dir > 0 ? -50 : W + 50;
    if (!w) { planes.push({ x: x0, y: alt + 24, dir: dir, drops: [], own: k.own, heli: true, cx: k.x, spd: 150 }); snd('buzz'); return; }
    const tf = Math.sqrt(2 * Math.max(10, groundAt(k.x) - alt) / GRAV), lead = 60 * tf, drops = [];
    offs.forEach(function (o) { drops.push(k.x - o, k.x + o); });
    drops.sort(function (a, b) { return (a - b) * dir; });
    planes.push({ x: x0, y: alt - (w === NAPALM ? 10 : 0), dir: dir, drops: drops.map(function (t) { return t - dir * lead; }), own: k.own, w: w, spd: 190 }); snd('flyby');
  }
  function updateStrikes() {
    for (let i = strikes.length - 1; i >= 0; i--) {
      const k = strikes[i]; k.t += DT;
      if (k.kind === 'air') {
        if (k.t > 0.7) {
          let top = H; for (let x = 0; x < W; x += 4) top = Math.min(top, groundAt(x));
          const alt = Math.max(12, top - 55), gy = groundAt(k.x), tf = Math.sqrt(2 * Math.max(10, gy - alt) / GRAV), lead = 60 * tf, drops = [];
          for (let n = -3; n <= 3; n++) drops.push(k.x + n * 15 * k.dir - k.dir * lead);
          planes.push({ x: k.dir > 0 ? -50 : W + 50, y: alt, dir: k.dir, drops: drops, own: k.own }); snd('flyby');
          strikes.splice(i, 1);
        }
      } else if (k.kind === 'broken') {                                  // everything in the air, all round the purple smoke and never on it
        if (tickN % 5 === 0) puff(k.x + (rnd() - 0.5) * 4, groundAt(k.x) - 2, 2 + rnd() * 2.5, 1.4 + rnd() * 1.2, (rnd() - 0.5) * 6, -12 - rnd() * 8, 0, '#b06bff');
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
          const gy = k.gy, x = Math.round(k.x);
          for (let d = -6; d < 84; d++) { const hw = Math.round(7 * (1 - Math.max(0, d) / 84 * 0.65)); for (let dx = -hw; dx <= hw; dx++) { const px = x + dx, py = gy + d; if (px < 0 || px >= W || py < 0 || py >= H - FLOOR) continue; const i2 = py * W + px; if (G[i2] !== 0) { if (rnd() < 0.12) throwGrain(px, py, LOOSE | SCORCH << 3, x, gy + 90, 150); G[i2] = 0; } } }
          blast(x, gy + 6, { id: 'rod1', r: 24, dmg: 95, rock: true }); blast(x, Math.min(H - FLOOR - 4, gy + 54), { id: 'rod2', r: 15, dmg: 50, rock: true });
          light(x, gy - 30, 220, 1.2, 1); shake = 16; snd('nuke', 1);
          for (let n = 0; n < 60; n++) ember(x + (rnd() - 0.5) * 8, gy, (rnd() - 0.5) * 90, -120 - rnd() * 220, 0.6 + rnd() * 1.2);
          for (let n = 0; n < 30; n++) smoke(x + (rnd() - 0.5) * 10, gy - n * 3, 3 + rnd() * 4, 2 + rnd() * 1.5, (rnd() - 0.5) * 8, -26 - rnd() * 18, n * 0.03, true);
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
          if (m === WATER) { if (rnd() < 0.3) steam(px, y); } else if (rnd() < 0.1) ember(px, y, (rnd() - 0.5) * 50, -40 - rnd() * 110, 0.3 + rnd() * 0.7, 0.6);
          if (y + 1 < H && ((G[(y + 1) * W + px] & 7) === DIRT)) G[(y + 1) * W + px] = DIRT | SCORCH << 3;
        }
        k.gy = gn ? gsum / gn : H / 2;
        if (tickN % 4 === 0) { light(x0, k.gy - 8, 120, 0.14, 1); if (rnd() < 0.6) smoke(x0 + (rnd() - 0.5) * 26, k.gy - 2, 2 + rnd() * 3, 0.8 + rnd(), (rnd() - 0.5) * 14, -20); }
        shake = Math.max(shake, 2.5);
        for (let n = 0; n < tanks.length; n++) { const t = tanks[n]; if (!t.alive || Math.abs(t.x - x0) > 20) continue; t.burn += 0.85 * (1 - Math.abs(t.x - x0) / 40); if (t.burn >= 3) { damage(t, t.burn | 0); t.burn -= t.burn | 0; } }
      }
    }
    for (let i = balls.length - 1; i >= 0; i--) {                         // the disco ball: up it goes, then it throws its bombs
      const B = balls[i]; B.t += DT;
      if (B.t < 0.8) {
        const e = 1 - Math.pow(1 - B.t / 0.8, 2.2), ny = B.y0 - B.top * e;
        if (ny < 6 || solid(cell(Math.round(B.x), Math.round(ny) - 4))) { B.top = B.y0 - B.y; } else B.y = ny;
        if (tickN % 2 === 0) sparks.push({ x: B.x + (rnd() - 0.5) * 4, y: B.y + 4, vx: (rnd() - 0.5) * 20, vy: 20 + rnd() * 30, life: 0.4, col: NEON[(tickN >> 1) % NEON.length], g: 0.3 });
        continue;
      }
      if (tickN % 6 === 0) light(B.x, B.y, 70, 0.16, 0.8);
      B.next -= DT;
      if (B.left > 0 && B.next <= 0) {
        const a = rnd() * 6.283, v = 70 + rnd() * 110; B.left--; B.next = 0.11;
        shots.push({ x: B.x, y: B.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 30, w: DISCO, own: B.own, t: 1, kid: true, wet: false, hue: B.left }); snd('pew', B.left);
      }
      if (B.left <= 0 && B.next < -0.25) {
        for (let k = 0; k < 40; k++) { const a = rnd() * 6.283, v = 30 + rnd() * 120; sparks.push({ x: B.x, y: B.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 0.4 + rnd() * 0.7, col: k % 3 ? NEON[k % NEON.length] : '#ffffff', g: 0.5 }); }
        light(B.x, B.y, 90, 0.3); snd('split'); balls.splice(i, 1);
      }
    }
    for (let i = planes.length - 1; i >= 0; i--) {
      const P = planes[i]; P.x += P.dir * (P.spd || 190) * DT;
      while (P.drops.length && (P.x - P.drops[0]) * P.dir >= 0) { P.drops.shift(); shots.push({ x: P.x, y: P.y + 4, vx: P.dir * 60, vy: 12, w: P.w || AIRBOMB, own: P.own, t: 1, kid: true, wet: false, calm: true }); snd('drop'); }
      if (P.heli) {                                                       // a gun run: rakes the ground ahead, and holds fire over the smoke
        const ax = P.x + P.dir * 34, off = Math.abs(ax - P.cx);
        if (tickN % 3 === 0 && off > 40 && off < 140 && ax > 1 && ax < W - 1) {
          const mx = P.x + P.dir * 10, my = P.y + 5, a = Math.atan2(groundAt(ax) - my, ax - mx) + (rnd() - 0.5) * 0.09;
          bullets.push({ x: mx, y: my, vx: Math.cos(a) * 430, vy: Math.sin(a) * 430, own: null, life: 1.2 }); snd('gun');
        }
        if (tickN % 8 === 0) snd('buzz');
      } else
      if (tickN % 3 === 0) sparks.push({ x: P.x - P.dir * 13, y: P.y + 1, vx: -P.dir * 20, vy: 0, life: 0.5, col: '#d8d2e8', g: 0 });
      if (P.x < -70 || P.x > W + 70) planes.splice(i, 1);
    }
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
      if (mm === WATER) { if (rnd() < 0.05) steam(px, py); } else if (rnd() < 0.03) sparks.push({ x: px, y: py, vx: m.c * 60 + (rnd() - 0.5) * 70, vy: -m.s * 60 - rnd() * 50, life: 0.3 + rnd() * 0.5, col: rnd() < 0.5 ? '#4ff0ff' : '#ffffff', g: 0.6 });
      G[i] = 0;
    }
    for (let i = 0; i < tanks.length; i++) {
      const o = tanks[i]; if (!o.alive || o === t) continue;
      const dx = o.x - m.x, dy = (o.y - 6) - m.y, d = dx * m.c - dy * m.s, side = Math.abs(dx * m.s + dy * m.c);
      if (d > -4 && d < L + 8 && side < 14 + Math.max(0, d) * 0.42) damage(o, w.dmg * (1 - Math.max(0, d) / L * 0.5));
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
      if ((G[iy * W + ix] & 7) === ROCK) { G[iy * W + ix] = ROCK | SCORCH << 3; break; }
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const i = (iy + dy) * W + ix + dx, mm = G[i] & 7; if (mm === ROCK || mm === AIR) continue; if (mm === WATER) { if (rnd() < 0.2) steam(ix, iy); } else if (rnd() < 0.08) ember(ix, iy, (rnd() - 0.5) * 60, -20 - rnd() * 50, 0.3 + rnd() * 0.5); G[i] = 0; }
      const tt = hitsTank(x, y, { own: t, t: d > 14 ? 1 : 0 });
      if (tt && hit.indexOf(tt) < 0) { hit.push(tt); damage(tt, w.dmg); for (let k = 0; k < 20; k++) ember(x, y, (rnd() - 0.5) * 120, (rnd() - 0.5) * 120 - 30, 0.3 + rnd() * 0.6); }
      if (d % 26 === 13) light(x, y, 44, 0.35, 0.9);
    }
    beams.push({ x0: m.x, y0: m.y, x1: x, y1: y, t: 0 });
    burst(x, y, { id: 'zap', r: 6, dmg: 12 }); shake = Math.max(shake, 3); snd('lance');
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
    x = Math.round(x); y = Math.round(y); w = scaleW(w);
    if (state === 'flight' && hits.length < 80) hits.push(x, y);          // the camera keeps every place a shell came down in view
    if (ENV.b.station && (solid(cell(x, y)) || solid(cell(x, y + 3)) || solid(cell(x - 3, y)) || solid(cell(x + 3, y)))) snd('clink');
    if (w.tracer) { for (let k = 0; k < 6; k++) sparks.push({ x: x, y: y, vx: (rnd() - 0.5) * 30, vy: -10 - rnd() * 30, life: 0.4, col: '#fff3c4', g: 0.6 }); snd('ping'); if (s && s.own) { s.own.beacon = { x: x, y: y, spent: false }; light(x, y, 30, 0.4); } return; }
    if (w.call) {                                                         // a marker: something much worse is on its way
      const col = w.call === 'broken' ? '#b06bff' : w.call === 'air' ? '#e0524a' : w.call === 'rod' ? '#ffe14f' : '#4ff0ff';
      strikes.push({ kind: w.call, x: clamp(x, 20, W - 20), y: y, dir: s && s.dir ? s.dir : 1, t: 0, own: s ? s.own : null });
      for (let k = 0; k < 16; k++) puff(x + (rnd() - 0.5) * 6, y - 2, 2 + rnd() * 2.5, 1.2 + rnd() * 1.6, (rnd() - 0.5) * 8, -12 - rnd() * 10, k * 0.07, col);
      snd('canister'); return;
    }
    blast(x, y, w);
    const own = s ? s.own : null, dir = s && s.dir ? s.dir : 1;
    if (w.scatter) { const sp = w.disco ? 1.5 : 1; for (let k = 0; k < w.scatter; k++) shots.push({ x: x, y: y - w.r - 2, vx: (rnd() - 0.5) * 170 * sp, vy: (-70 - rnd() * 95) * (w.disco ? 1.25 : 1), w: w.disco ? DISCO : BOMBLET, own: own, t: 1, kid: true, wet: false, hue: k }); if (!w.disco) snd('split'); }
    if (w.ball) { balls.push({ x: x, y: y - w.r, y0: y - w.r, t: 0, left: w.ball, next: 0, top: 200, own: own }); snd('chime'); }
    if (w.hops && s && (s.hop || 0) < w.hops) { shots.push({ x: x, y: y - w.r - 3, vx: dir * 54, vy: -102, w: w, own: own, t: 1, kid: true, wet: false, hop: (s.hop || 0) + 1 }); snd('skip'); }
    if (w.napalm) {
      const r = w.napalm;
      for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) { const px = x + dx, py = y + dy; if (dx * dx + dy * dy > r * r || px < 0 || px >= W || py < 0 || py >= H - FLOOR) continue; if (G[py * W + px] === 0) G[py * W + px] = FIRE | 7 << 3; }
      for (let k = 0; k < 70; k++) throwGrain(x + (rnd() - 0.5) * 6, y - 2 - rnd() * 4, FIRE | 7 << 3, x, y + 8, 75);
      snd('ignite');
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
    for (let k = 0; k < r * 4; k++) { const a = rnd() * 6.283, v = 30 + rnd() * r * 7; ember(x, y, Math.cos(a) * v, Math.sin(a) * v - 20, 0.5 + rnd() * rnd() * 2); }
    const stem = Math.max(8, gy - y);
    for (let k = 0; k < 40; k++) smoke(x + (rnd() - 0.5) * r * 0.3, gy - rnd() * stem, r * (0.12 + rnd() * 0.1), 2.4 + rnd() * 1.8, (rnd() - 0.5) * 4, -20 - rnd() * 14, 0.5 + rnd() * 0.9, true);
    for (let k = 0; k < 50; k++) { const a = rnd() * 6.283; smoke(x + Math.cos(a) * r * 0.8 * rnd(), y - r * 0.5 + Math.sin(a) * r * 0.35, r * (0.2 + rnd() * 0.18), 3 + rnd() * 2, Math.cos(a) * 14, -13 - rnd() * 7, 0.9 + rnd() * 0.7, true); }
    light(x, y, SW * (big >= 2 ? 0.33 : big >= 1 ? 0.25 : 0.17), 1.3 + big * 0.5, 1.5); lights[lights.length - 1].pen = 26;   // lights about a third of the screen at full strength, and soaks deep into the ground
    hurt(x, y, r + 22, w.dmg); shake = Math.max(shake, 8 + big * 4); snd('nuke', big);
    if (navigator.vibrate) try { navigator.vibrate(big >= 1 ? [60, 40, 120] : 40); } catch (e) { /* not allowed */ }
  }
  function blast(x, y, w) {
    const r = w.r;
    if (w.nuke) { nukeBlast(x, y, w); return; }
    if (w.fill) {   // dirt and water charges add material instead of taking it away
      for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
        const px = x + dx, py = y + dy; if (dx * dx + dy * dy > r * r || px < 0 || px >= W || py < 0 || py >= H - FLOOR) continue;
        if (G[py * W + px] === 0) G[py * W + px] = w.fill | (w.fill === WATER ? (px + py) & 1 : (rnd() * 5 | 0)) << 3;
      }
      booms.push({ x: x, y: y, r: r, t: 0, kind: w.fill === WATER ? 'water' : 'dirt' }); snd(w.fill === WATER ? 'water' : 'dirt');
      if (w.fill !== WATER) for (let k = 0; k < 8; k++) smoke(x + (rnd() - 0.5) * r * 2, y + (rnd() - 0.5) * r, 3 + rnd() * 3, 0.7 + rnd() * 0.6, (rnd() - 0.5) * 20, -6 - rnd() * 8, 0, false);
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
      if (d2 > r2) { if ((m === DIRT || m === LOOSE) && rnd() < 0.75) G[i] = m | SCORCH << 3; continue; }
      if (m === ROCK) { if (d2 < chip) { G[i] = 0; if (rnd() < 0.05) throwGrain(px, py, LOOSE | SCORCH << 3, x, y, r * 6); } else if (rnd() < 0.5) G[i] = ROCK | SCORCH << 3; continue; }
      G[i] = 0;
      if (FIRM && m !== WATER) {                                          // comes away in lumps, with a few crumbs
        const q = rnd();
        if (q < 0.05) throwGrain(px, py, DIRT | (c & 0x38), x, y, 34 + r * 5, 2 + (rnd() * 3 | 0)); else if (q < 0.1) throwGrain(px, py, LOOSE | (c & 0x38), x, y, 30 + r * 5);
      } else if (rnd() < (m === WATER ? 0.5 : SOFT ? 0.5 + SOFT * 0.1 : 0.14)) throwGrain(px, py, m === DIRT ? LOOSE | (c & 0x38) : c, x, y, (30 + r * 5) * (SOFT ? 0.75 : 1));   // sand and dust are thrown, not destroyed
    }
    if (w.dust) {                                                         // an excavator moves earth without a bang
      booms.push({ x: x, y: y, r: r, t: 0, kind: 'dirt' });
      for (let k = 0; k < 22; k++) { const a = rnd() * 6.283; smoke(x + Math.cos(a) * r * rnd(), y + Math.sin(a) * r * rnd(), 3 + rnd() * 4, 0.8 + rnd() * 0.9, Math.cos(a) * 22, Math.sin(a) * 12 - 8); }
      snd('dust'); shake = Math.max(shake, 4); return;
    }
    if (w.disco) {                                                        // all colour and noise, and a real blast underneath
      const col = NEON[discoN % NEON.length];
      booms.push({ x: x, y: y, r: r, t: 0, kind: 'disco', col: col, col2: NEON[(discoN + 2) % NEON.length] });
      for (let k = 0; k < 34; k++) { const a = rnd() * 6.283, v = 40 + rnd() * 110; sparks.push({ x: x, y: y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 40, life: 0.4 + rnd() * 0.8, col: NEON[(discoN + k) % NEON.length], g: 0.8 }); }
      for (let k = 0; k < 5; k++) smoke(x + (rnd() - 0.5) * r, y - rnd() * r * 0.5, 2 + rnd() * 3, 0.8 + rnd(), (rnd() - 0.5) * 16, -10);
      light(x, y - r, 70, 0.45); snd('disco', discoN++); hurt(x, y, r, w.dmg); shake = Math.max(shake, 3); return;
    }
    booms.push({ x: x, y: y, r: r, t: 0, kind: 'fire' });
    if (ENV.b.dust || SOFT === 2) for (let k = 0; k < 6 + r; k++) { puff(x + (rnd() - 0.5) * r * 2.4, y - rnd() * r, 3 + rnd() * r * 0.25, 4 + rnd() * 5, (rnd() - 0.5) * 30, -4 - rnd() * 8, rnd() * 0.3, shadeHex(ENV.b.top, 0.8 + rnd() * 0.2)); smokes[smokes.length - 1].hang = true; }   // dust that hangs about
    for (let k = 0; k < r * 5; k++) { const a = rnd() * 6.283, v = (30 + rnd() * r * 9) * (k % 4 ? 1 : 1.6); ember(x, y, Math.cos(a) * v, Math.sin(a) * v - 40, 0.35 + rnd() * rnd() * 1.4); }
    for (let k = 0; k < r * 1.2; k++) {                                   // a rolling cloud, then a plume from the crater
      const a = rnd() * 6.283, d = rnd() * r * 0.8;
      smoke(x + Math.cos(a) * d, y + Math.sin(a) * d * 0.7, r * (0.22 + rnd() * 0.28), 0.9 + rnd() * 1.3, Math.cos(a) * (10 + rnd() * 24), Math.sin(a) * 14 - 10 - rnd() * 14, rnd() * 0.12, true);
    }
    for (let k = 0; k < r * 0.6; k++) smoke(x + (rnd() - 0.5) * r, y + r * 0.3 * rnd(), 2 + rnd() * r * 0.16, 1.2 + rnd() * 1.4, (rnd() - 0.5) * 6, -10 - rnd() * 10, 0.35 + rnd() * 1.6);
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
      if (d < reach) damage(t, dmg * (1 - d / reach) * (d < 2 ? 1.15 : 1), y);
    }
  }
  // srcY: where it came from (a canopy only stops what comes from above). raw: nothing soaks it (a fall).
  function damage(t, n, srcY, raw) {
    n = Math.round(n); if (n <= 0 || !t.alive) return;
    if (!raw && t.sh && (t.sh.kind !== 'canopy' || (srcY !== undefined && srcY < t.y - 16))) {
      const a = t.sh.kind === 'canopy' ? n : Math.min(n, t.sh.hp); t.sh.hp -= t.sh.kind === 'canopy' ? 1 : a; n -= a;   // a canopy takes one hit from above whole, and is gone t.sh.flash = 0.3; hudDirty = true; snd('ping');
      if (t.sh.hp <= 0) { t.sh = null; snd('steam'); for (let k = 0; k < 14; k++) sparks.push({ x: t.x + (rnd() - 0.5) * 40, y: t.y - 12 - rnd() * 20, vx: (rnd() - 0.5) * 80, vy: -20 - rnd() * 60, life: 0.4 + rnd() * 0.4, col: '#bfe6ff', g: 0.8 }); }
      if (n <= 0) return;
    }
    const took = Math.min(n, t.hp);
    if (blame) { t.lastHit = blame; if (blame !== t && blame.side !== t.side) { if (pot && pot.by === blame) { pot.sum += took * 20; if (pot.hit.indexOf(t) < 0) pot.hit.push(t); } blame.threat += took / 10; } }
    t.hp = Math.max(0, t.hp - n); t.flash = 0.35; hudDirty = true; snd('hit', n);
    for (let i = 0; i < floats.length; i++) if (floats[i].tank === t && floats[i].t < 0.5) { floats[i].n += n; floats[i].t = Math.min(floats[i].t, 0.15); return; }
    floats.push({ x: t.x, y: t.y - 30, n: n, t: 0, col: t.team.lite, tank: t });
  }
  function splash(x, y, n) { for (let i = 0; i < n; i++) sparks.push({ x: x, y: y, vx: (rnd() - 0.5) * 70, vy: -30 - rnd() * 70, life: 0.4 + rnd() * 0.4, col: i & 1 ? '#bfe6ff' : '#5fa8ec', g: 1 }); }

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

  // ---------- tanks ----------
  function support(t) { let n = 0; for (let x = t.x - 8; x <= t.x + 8; x++) if (solid(cell(x, t.y))) n++; return n; }
  function updateTanks() {
    let falling = false;
    for (let i = 0; i < tanks.length; i++) {
      const t = tanks[i]; if (!t.alive) continue;
      if (t.hp < 70) {                                                    // damage shows on the tank itself: smoke, then sparks, then fire. Looks only, so off the shared dice
        const R = Math.random, bad = t.hp < 25, mid = t.hp < 45;
        if (R() < (bad ? 9 : mid ? 4 : 1.5) * DT) smoke(t.x + (R() - 0.5) * 16, t.y - 10 - R() * 8, 2 + R() * (bad ? 3.5 : 2.5), 0.8 + R() * 0.9, wind * 0.6 + (R() - 0.5) * 6, -12 - R() * 12, 0, bad && R() < 0.6);
        if (mid && R() < (bad ? 5 : 2) * DT && sparks.length < 900) sparks.push({ x: t.x + (R() - 0.5) * 20, y: t.y - 6 - R() * 10, vx: (R() - 0.5) * 70, vy: -30 - R() * 50, life: 0.25 + R() * 0.3, col: R() < 0.5 ? '#ffe27a' : '#ffffff', g: 1 });
      }
      if (t.flash > 0) t.flash -= DT; if (t.sh && t.sh.flash > 0) t.sh.flash -= DT;
      if (fireN) {
        let n = 0; for (let yy = t.y - 16; yy <= t.y + 1; yy++) for (let xx = t.x - 14; xx <= t.x + 14; xx++) if ((cell(xx, yy) & 7) === FIRE) n++;
        t.burn += n * 0.0006; if (t.burn >= 3) { damage(t, t.burn | 0); t.burn -= t.burn | 0; }
      }
      if (support(t) < 6 && t.y < H - FLOOR) {
        falling = true; if (!t.chute && t.fall > 7 && t.pl.items.chute > 0) { t.chute = true; t.pl.items.chute--; snd('weapon'); }
        t.vy = Math.min(t.vy + GRAV * DT, t.chute ? 26 : 200); t.fy = (t.fy || 0) + t.vy * DT;
        while (t.fy >= 1 && support(t) < 6 && t.y < H - FLOOR) { t.y++; t.fy--; t.fall++; }
      } else if (t.vy) {
        if (t.fall > 12 && !t.chute) damage(t, (t.fall - 12) * 1.4, undefined, true); if (t.fall > 3) snd('thud');
        t.vy = 0; t.fy = 0; t.fall = 0; t.chute = false;
      }
    }
    return falling;
  }
  // A tank's end is never the same twice: a blast of any size from a pop to a real bang, then perhaps more as it cooks off,
  // and one time in three some of what it was carrying goes up too, flung any which way. (That costs the owner nothing.)
  function cookOff(t) {
    const q = rnd(), r0 = 13 + (q * q * 17 | 0);
    burst(t.x, t.y - 6, { r: r0, dmg: 20 + r0 });
    if (NET.on && !netAuth(cur)) return;                                  // watching someone else's turn: their game says what happens next
    if (rnd() < 0.55) for (let i = 0, n = 1 + (rnd() * 3 | 0); i < n; i++) cooks.push({ x: t.x + (rnd() - 0.5) * 24, y: t.y - 3 - rnd() * 10, t: 0.3 + i * 0.32 + rnd() * 0.3, r: 6 + (rnd() * 13 | 0) });
    if (rnd() < 0.33) {
      const have = []; WEAPONS.forEach(function (w, i) { if (t.ammo[i] > 0 && t.ammo[i] !== Infinity && !w.call && !w.cone && !w.gun && !w.beam && !w.salvo && !w.tracer && !w.guided && !w.drone) have.push(w); });
      if (!have.length) have.push(WEAPONS[0]);
      for (let i = 0, n = 1 + (rnd() * 3 | 0); i < n; i++) cooks.push({ x: t.x, y: t.y - 10, t: 0.35 + i * 0.4 + rnd() * 0.5, w: have[(rnd() * have.length) | 0], a: (20 + rnd() * 140) * Math.PI / 180, v: speedOf(25 + rnd() * 65), own: t });
    }
    if (cooks.length) state = 'flight';
  }
  function updateCooks() {
    for (let i = cooks.length - 1; i >= 0; i--) {
      const c = cooks[i]; c.t -= DT; if (c.t > 0) continue;
      cooks.splice(i, 1);
      if (c.w) { shots.push({ x: c.x, y: c.y, vx: Math.cos(c.a) * c.v, vy: -Math.sin(c.a) * c.v, w: c.w, own: c.own, t: 1, wet: false }); for (let k = 0; k < 10; k++) ember(c.x, c.y, Math.cos(c.a) * (30 + rnd() * 60) + (rnd() - 0.5) * 40, -Math.sin(c.a) * (30 + rnd() * 60) + (rnd() - 0.5) * 40, 0.2 + rnd() * 0.3, 0.2); light(c.x, c.y, 26, 0.14); snd('fire', c.w.r > 18); }
      else burst(c.x, c.y, { r: c.r, dmg: 6 + c.r });
    }
  }
  // One tank at a time, so each gets its moment: the first call turns the camera to it (1), the next blows it (2). all: no ceremony
  function killDead(all) {
    let any = false;
    for (let i = 0; i < tanks.length; i++) { const t = tanks[i]; if (t.alive && t.hp <= 0) { if (!all && !t.dying) { t.dying = true; hits = []; deathFocus = { x: t.x, y: t.y - 8, t: 9 }; return 1; } deathFocus = all ? null : { x: t.x, y: t.y - 8, t: 1.1 }; t.alive = false; t.sh = null; any = true; hudDirty = true; const k = t.lastHit; let note = ''; if (k && k !== t && k.side !== t.side) { k.pl.kills++; if (pot && pot.by === k) pot.sum += 2500; else earn(k.pl, 2500); note = ' \u00B7 ' + k.team.name + ' KILL'; } say(t, pick(SAY_DIE), 'die'); if (hpShow === t) hpShow = null; cookOff(t); banner(t.team.name + ' IS OUT' + note, t.team.lite); if (!all) return 2; } }
    return any ? 2 : 0;
  }

  // ---------- computer players ----------
  function simShot(t, a, p) {
    const save = { a: t.a }; t.a = a; const m = muzzle(t), v = speedOf(p); t.a = save.a;
    const s = { x: m.x, y: m.y, vx: m.c * v, vy: -m.s * v, own: t, t: 0 };
    for (let k = 0; k < 900; k++) { const r = stepShot(s, false); if (r) return r === 1 ? s : null; }
    return null;
  }
  function plan(t) {
    const A = AIS[t.ai] || AIS.trained, far = function (o) { return Math.abs(o.x - t.x); };
    const foes = tanks.filter(function (o) { return o.alive && o.side !== t.side; }); if (!foes.length) return { a: 90, p: 40, w: 0 };
    let foe = foes[(rnd() * foes.length) | 0];
    if (A.pick === 'near') foes.forEach(function (o) { if (far(o) < far(foe)) foe = o; });                 // walks its fire in on whoever is closest
    else if (A.pick === 'threat') foes.forEach(function (o) { if (o.threat > foe.threat) foe = o; });      // whoever has fired the most, the biggest and the straightest
    else if (A.pick === 'mass') { let bs = -1; foes.forEach(function (o) { let sc = o.threat * 0.02; foes.forEach(function (q) { if (q !== o && Math.abs(q.x - o.x) < 70) sc += 1; }); if (sc > bs) { bs = sc; foe = o; } }); }   // the thickest clump
    let w = 0; const own = [], dist = far(foe);
    for (let i = 1; i < WEAPONS.length; i++) { const wp = WEAPONS[i]; if (!(t.ammo[i] > 0) || !(wp.ai || (A.mass && wp.mass))) continue; if (dist < (wp.nuke ? 60 + wp.r * 1.6 * (+opts.scale || 1) : wp.mass ? 60 : 30)) continue; own.push(i); }
    if (own.length && rnd() < A.use) { const big = A.mass ? own.filter(function (i) { return WEAPONS[i].mass; }) : []; const pool = big.length ? big : own; w = pool[(rnd() * pool.length) | 0]; }
    let best = null, bd = 1e9; const ok = [];
    for (let a = 8; a <= 172; a += 3) for (let p = 20; p <= 100; p += 4) {
      const s = simShot(t, a, p); if (!s) continue;
      const mine = Math.abs(s.x - t.x) < 24 && Math.abs(s.y - t.y) < 24;
      const d = Math.abs(s.x - foe.x) + Math.abs(s.y - (foe.y - 6)) + (mine ? 500 : 0);
      if (d < bd) { bd = d; best = { a: a, p: p }; }
      if (d < 14) ok.push({ a: a, p: p });
    }
    if (A.style && ok.length) { const elev = function (c) { return Math.min(c.a, 180 - c.a); }; ok.sort(function (x, y) { return A.style === 'lob' ? elev(y) - elev(x) : elev(x) - elev(y); }); best = ok[0]; }   // the high road or the low road
    if (!best) best = { a: t.x < foe.x ? 60 : 120, p: 70 };
    const g = function () { return (rnd() + rnd() + rnd() - 1.5) * 1.6; };
    if (!t.aiMem || t.aiMem.foe !== foe) t.aiMem = { foe: foe, n: 0 };
    const k = rnd() < A.acc ? 0.2 : A.pick === 'near' ? 1 / (1 + t.aiMem.n * 0.7) : 1; t.aiMem.n++;
    return { a: clamp(Math.round(best.a + g() * k * 7), 0, 180), p: clamp(Math.round(best.p + g() * k * 9), 5, 100), w: w };
  }
  function aiKit(t) {                                                     // patch up, and raise the best shield it owns
    if (t.hp <= 50) useItem(t, item('health'));
    if (!t.sh) ['sh_heavy', 'sh_med', 'sh_spring', 'canopy', 'sh_light'].some(function (id) { return useItem(t, item(id)); });
  }
  function aiShop(p) {
    const A = AIS[p.mode] || AIS.trained, buy = function (id) { const it = item(id); if (p.money < it.cost) return false; p.money -= it.cost; p.items[id] = (p.items[id] || 0) + 1; return true; };
    if (p.mode !== 'nub') {
      if (!(p.items.chute > 0) && p.money > 5000) buy('chute');
      if (p.money > 8000 && rnd() < 0.7) ['sh_heavy', 'sh_spring', 'sh_med', 'canopy', 'sh_light'].some(function (id) { return !(p.items[id] > 0) && item(id).cost <= p.money * 0.4 && buy(id); });
      if (p.money > 12000 && !(p.items.health > 0)) buy('health');
    }
    if (opts.arms === 'all') return;
    for (let n = 0; n < 40 && p.money >= 1200; n++) {
      let pool = []; const add = function (mass) { WEAPONS.forEach(function (w, i) { if (w.cost > 0 && w.cost <= p.money && (mass ? w.mass : w.ai) && p.ammo[i] < 4) pool.push(i); }); };
      if (A.mass) add(true); if (!pool.length) add(false); if (!pool.length) break;
      const i = pool[(rnd() * pool.length) | 0]; p.money -= WEAPONS[i].cost; p.ammo[i]++;
      if (rnd() < 0.12) break;
    }
  }
  function useItem(t, it) {
    const p = t.pl; if (!it || !(p.items[it.id] > 0)) return false;
    if (it.shield) { if (t.sh) return false; t.sh = { kind: it.shield, hp: it.hp, max: it.hp, col: it.col, flash: 0.4 }; snd('arm'); }
    else if (it.heal) { if (t.hp >= 100) return false; t.hp = Math.min(100, t.hp + it.heal); snd('start'); for (let k = 0; k < 10; k++) sparks.push({ x: t.x + (rnd() - 0.5) * 24, y: t.y - 8, vx: (rnd() - 0.5) * 10, vy: -20 - rnd() * 30, life: 0.5 + rnd() * 0.4, col: '#7dff5a', g: -0.1 }); }
    else return false;
    p.items[it.id]--; hudDirty = true; if (NET.on && !NET.ghost && state === 'aim' && netAuth(cur)) netSend({ k: 'item', tank: t.id, id: it.id }); return true;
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
    if (!ai.plan) { aiKit(t); ai.plan = plan(t); t.w = ai.plan.w; hudDirty = true; return; }
    if ((tickN & 3) === 0 && (ai.plan.a !== t.a || ai.plan.p !== t.p)) snd('tick');
    const da = ai.plan.a - t.a, dp = ai.plan.p - t.p;
    if (da) { t.a += Math.sign(da) * Math.min(Math.abs(da), 1); hudDirty = true; ai.hold = 0; return; }
    if (dp) { t.p += Math.sign(dp) * Math.min(Math.abs(dp), 1); hudDirty = true; ai.hold = 0; return; }
    ai.hold = (ai.hold || 0) + DT; if (ai.hold > 0.35) fire();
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
    time += DT;
    if (CALLS[ambSet]) { eagleT -= DT; if (eagleT <= 0) { const c = CALLS[ambSet]; eagleT = c[1] + Math.random() * c[2]; if (!c[3] || ENV.time !== 'night') snd(c[0]); } }   // sound only, so it stays off the shared dice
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
        puff(gx, gy - 2, 2 + rnd() * 3, 0.5 + rnd() * 0.6, sd * (30 + rnd() * 30), -6 - rnd() * 10, 0, rnd() < 0.5 ? '#b89a78' : '#8a7460');
        for (let k = 0; k < 2; k++) sparks.push({ x: gx, y: gy - 1, vx: sd * (40 + rnd() * 60), vy: -20 - rnd() * 50, life: 0.3 + rnd() * 0.4, col: '#c9a070', g: 1 });
      }
      shake = Math.max(shake, 3 * (1 - q));
    }
    for (let i = floats.length - 1; i >= 0; i--) { floats[i].t += DT; if (floats[i].t > 1.3) floats.splice(i, 1); }
    for (let i = 0; i < clouds.length; i++) { const c = clouds[i]; c.x += (wind * 0.5 + 0.6) * c.k * DT; if (c.x > SW + 10) c.x = -c.c.width; if (c.x < -c.c.width - 10) c.x = SW; }
    if (shake > 0) shake = Math.max(0, shake - DT * 22);
    if (bannerT > 0) { bannerT -= DT; if (bannerT <= 0) el('banner').classList.remove('on'); }
    updateWeather();
    if (NET.on) netTick();
    if (state === 'aim' && (!NET.on || netAuth(cur))) for (let i = 0; i < tanks.length; i++) if (tanks[i].alive && tanks[i].hp <= 0) { state = 'settle'; stT = 0; quiet = 0; again = true; ai = null; closePicker(); break; }   // weather or a mine got someone mid-turn
    if (state === 'aim' && ai) updateAI();
    updateMines();
    for (let i = cones.length - 1; i >= 0; i--) { cones[i].t += DT; if (cones[i].t > 0.32) cones.splice(i, 1); }
    if (shocks.length) updateShocks();
    if (state === 'flight') { updateCooks(); updateSalvo(); updateShots(); updateBullets(); updateStrikes(); if (!salvo && !cooks.length && !shocks.length && !shots.length && !bullets.length && !strikes.length && !planes.length && !balls.length) { state = 'settle'; stT = 0; quiet = 0; if (AU) AU.whistle(null); } }
    else if (state === 'settle') {
      stT += DT; quiet = moves < (ENV.weather === 'rain' || ENV.weather === 'storm' ? 110 : 24) ? quiet + 1 : 0;   // mud oozes for a long while; a trickle does not hold up the next shot
      let fused = false; for (let i = 0; i < mines.length; i++) if (mines[i].fuse >= 0) fused = true;
      const calm = !falling && !fused;   // only what decides the turn: tanks at rest and no mine about to go off. Debris, smoke, water and fire carry on into the next turn.
      if (calm && stT > 0.9 && NET.on && !netAuth(cur)) { killDead(true); NET.ready = true; }   // watching someone else's turn: wait to be told how it ended
      else if (calm && stT > 0.9) { const kd = killDead(); if (kd) { stT = kd === 1 ? 0.45 : 0.15; quiet = 0; } else if (again && tanks[cur].alive && sidesAlive() > 1) { again = false; payPot(); beginTurn(cur); } else { again = false; nextTurn(); } }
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
    }
    const one = n < 2;
    if (!n) { if (cur >= 0 && tanks[cur] && state !== 'menu') add(tanks[cur].x, zoom > ZB ? tanks[cur].y - 20 : H); else add(W / 2, H); }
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
    if (state === 'menu' || state === 'shop' || state === 'over') return;
    camHold = true; camManT = performance.now();
    if (f && f !== 1) { const k0 = pxK(), wx = vx + px / k0, wy = vy + py / k0; zoom = zEff = clamp(zEff * f, 1, ZOOM_MAX); const k1 = pxK(); vx = wx - px / k1; vy = wy - py / k1; }
    const k = pxK(); vx -= dx / k; vy -= dy / k; syncCam();
  }
  function camReset() { zoom = ZB; snapCam(); }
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
  function disc(x, y, r, col, dither) {
    cx.fillStyle = col; r = Math.round(r); if (r < 1) { cx.fillRect(x, y, 1, 1); return; }
    for (let dy = -r; dy <= r; dy++) {
      const hw = Math.floor(Math.sqrt(r * r - dy * dy));
      if (!dither) cx.fillRect(x - hw, y + dy, hw * 2 + 1, 1);
      else for (let dx = -hw; dx <= hw; dx++) if (((x + dx + y + dy) & 1) === (dither & 1) && (dither < 3 || ((x + dx) & 1))) cx.fillRect(x + dx, y + dy, 1, 1);
    }
  }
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
    if (t.hp < 25) for (let i = 0; i < 4; i++) { const fx = x - 9 + i * 6 + ((i * 7 + tanks.indexOf(t) * 3) % 4), fh = 3 + ((time * 14 + i * 2.3) % 4 | 0), fy = y - sh2 + 3 + (i & 1) * 3; cx.fillStyle = '#d8483e'; cx.fillRect(fx - 1, fy - fh, 3, fh + 1); cx.fillStyle = '#ff9a3c'; cx.fillRect(fx, fy - fh + 1, 2, fh); cx.fillStyle = '#ffe27a'; cx.fillRect(fx, fy - 1, 1, 2); }   // burning
    if (t.flash > 0 && ((t.flash * 20) | 0) & 1) { cx.fillStyle = 'rgba(255,255,255,.75)'; cx.fillRect(x - 12, y - sh2 + 2, 26, sh2 - 4); }
    if (t.chute) {
      line(x - 16, y - 42, x - 6, y - 16, '#b9aecf'); line(x + 16, y - 42, x + 6, y - 16, '#b9aecf');
      for (let dx = -18; dx <= 18; dx++) { const hy = Math.round(Math.sqrt(324 - dx * dx) * 0.7); cx.fillStyle = ((dx + 18) / 6 | 0) & 1 ? '#e0524a' : '#f7eedd'; cx.fillRect(x + dx, y - 44 - hy, 1, hy + 1); }
    }
    if (t.sh) {
      const s = t.sh, q = s.hp / s.max; cx.fillStyle = s.flash > 0 ? '#ffffff' : s.col;
      if (s.kind === 'canopy') { cx.fillRect(x - 22, y - 36, 45, 4); cx.fillStyle = '#565c78'; cx.fillRect(x - 22, y - 32, 2, 32); cx.fillRect(x + 21, y - 32, 2, 32); cx.fillRect(x - 22, y - 32, 45 * q | 0, 2); }
      else for (let i = 0; i <= 64; i++) { if (((i * 7) % 10) / 10 > q + 0.12) continue; const a = i / 64 * Math.PI, c = Math.cos(a), sn = Math.sin(a); cx.fillRect(Math.round(x + c * 24), Math.round(y - 8 - sn * 24), 2, 2); if (s.kind === 'heavy' || (s.kind === 'spring' && (i & 1))) cx.fillRect(Math.round(x + c * 27), Math.round(y - 8 - sn * 27), 2, 2); }
    }
    if (t.flash > 0 && ((t.flash * 20) | 0) & 1) { cx.fillStyle = 'rgba(255,255,255,.75)'; cx.fillRect(x - 12, y - 14, 26, 12); }
  }
  // Flash lighting. Each light casts rays outward through the air; a ray lights the first few pixels of
  // whatever ground it strikes and stops there, so only surfaces facing the blast light up and anything
  // behind a ridge stays in shadow. Water lets light through and glints a little.
  const DEPTH = [1, 1, 0.92, 0.82, 0.7, 0.58, 0.46, 0.34, 0.22, 0.12];
  function castLights() {
    if (!lights.length) { if (lumUsed) { lum.fill(0); lumUsed = false; } return; }
    lum.fill(0); lumUsed = true;
    for (let i = 0; i < lights.length; i++) {
      const L = lights[i], f = 1 - L.t / L.dur, a = f * Math.sqrt(f) * 255 * L.k, R = L.r, pen = L.pen || 10, n = Math.ceil(6.283 * R * (R > 160 ? 0.9 : 1.2));
      for (let k = 0; k < n; k++) {
        const ang = k / n * 6.283, dx = Math.cos(ang), dy = Math.sin(ang); let x = L.x + 0.5, y = L.y + 0.5, depth = 0;
        for (let d = 1; d < R; d++) {
          x += dx; y += dy; const ix = Math.floor(x), iy = Math.floor(y);
          if (ix < 0 || ix >= W || iy >= H) break; if (iy < 0) continue;
          const m = G[iy * W + ix] & 7;
          if (m === AIR) { if (depth) break; continue; }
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
    camXi = Math.round(camX + (shake ? (rnd() - 0.5) * shake : 0)); camYi = Math.round(camY + (shake ? (rnd() - 0.5) * shake : 0));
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
    for (let i = 0; i < tanks.length; i++) if (tanks[i].alive) drawTank(tanks[i]);
    drawTerrain();
    if (VW > W) { cx.fillStyle = 'rgba(12,10,30,.55)'; cx.fillRect(0, 0, -camXi, VH); cx.fillRect(W - camXi, 0, VW - (W - camXi), VH); }
    for (let i = 0; i < smokes.length; i++) {
      const m = smokes[i]; if (m.wait > 0) continue;
      const p = 1 - m.life / m.max, x = Math.round(m.x) - camXi, y = Math.round(m.y) - camYi;
      disc(x, y, m.r * (0.55 + p * 0.9), m.col ? m.col : m.hot && p < 0.12 ? '#ff9a3c' : m.hot && p < 0.22 ? '#8a4a50' : p < 0.55 ? '#4e4660' : '#6a6480', p < 0.3 ? 0 : p < 0.65 ? 1 + ((x + y) & 1) : 3);
    }
    for (let i = 0; i < grains.length; i++) { const g = grains[i], c = PAL[g.c & 63]; cx.fillStyle = 'rgb(' + (c & 255) + ',' + (c >> 8 & 255) + ',' + (c >> 16 & 255) + ')'; cx.fillRect((g.x | 0) - camXi - (g.sz >> 1), (g.y | 0) - camYi - (g.sz ? g.sz - 1 : 0), g.sz || 1, g.sz || 1); }
    for (let i = 0; i < sparks.length; i++) { const p = sparks[i]; cx.fillStyle = p.hot ? HEAT[Math.min(4, (p.life / p.max * 5) | 0)] : p.col; cx.fillRect((p.x | 0) - camXi, (p.y | 0) - camYi, 1, 1); }
    for (let i = 0; i < shots.length; i++) {
      const s = shots[i], x = Math.round(s.x) - camXi, y = Math.round(s.y) - camYi, big = s.w.r > 18 || s.roll;
      const yT = Math.ceil(camOY), dbl = y >= yT + 2 && (s.w.drone || s.w.disco || s.roll);          // these three are small drawings: scaled up two to one about the shell
      if (dbl) { cx.save(); cx.translate(x, y); cx.scale(2, 2); cx.translate(-x, -y); }
      if (s.w.drone && y >= yT + 2) {
        cx.fillStyle = '#141226'; cx.fillRect(x - 3, y - 2, 7, 4); cx.fillStyle = '#8a88a0'; cx.fillRect(x - 2, y - 1, 5, 2);
        cx.fillStyle = (tickN >> 2) & 1 ? '#ff4f4f' : (s.own ? s.own.team.lite : '#fff3c4'); cx.fillRect(x + (s.vx < 0 ? -2 : 2), y - 1, 1, 1);
        cx.fillStyle = '#d8d2e8'; cx.fillRect(x - ((tickN & 1) ? 4 : 2), y - 3, (tickN & 1) ? 9 : 5, 1); cx.restore(); continue;
      }
      if (s.w.disco && y >= yT + 2) { cx.fillStyle = '#141226'; cx.fillRect(x - 1, y - 1, 3, 3); cx.fillStyle = NEON[((s.hue || 0) + (tickN >> 2)) % NEON.length]; cx.fillRect(x, y, 1, 1); if (tickN % 3 === 0) sparks.push({ x: s.x, y: s.y, vx: 0, vy: 0, life: 0.3, col: NEON[((s.hue || 0) + (tickN >> 2)) % NEON.length], g: 0.1 }); cx.restore(); continue; }
      if (s.roll && y >= yT + 2) { cx.fillStyle = '#141226'; cx.fillRect(x - 2, y - 3, 5, 5); cx.fillStyle = '#8a88a0'; cx.fillRect(x - 1, y - 2, 3, 3); const q = (s.roll.dist >> 1) & 3; cx.fillStyle = '#fff3c4'; cx.fillRect(x - 1 + (q === 1 || q === 2 ? 2 : 0), y - 2 + (q > 1 ? 2 : 0), 1, 1); cx.restore(); continue; }
      if (y < yT + 2) { cx.fillStyle = '#fff3c4'; const ax = clamp(x, camOX + 6, camOX + VW / zEff - 8) | 0; cx.fillRect(ax, yT + 3, 2, 2); cx.fillRect(ax - 2, yT + 5, 6, 2); cx.fillRect(ax - 4, yT + 7, 10, 2); digits(String(Math.min(999, Math.round(yT + camYi - s.y))), ax + 1, yT + 13, '#fff3c4'); continue; }   // above the top of the view: an arrow, and how far up
      cx.fillStyle = '#141226'; cx.fillRect(x - 2 - (big ? 1 : 0), y - 2 - (big ? 1 : 0), big ? 7 : 5, big ? 7 : 5);
      cx.fillStyle = s.w.fill === WATER ? '#bfe6ff' : s.w.fill ? '#c98a4a' : s.w.mud ? '#8a7a5a' : '#fff3c4'; cx.fillRect(x - 1 - (big ? 1 : 0), y - 1 - (big ? 1 : 0), big ? 5 : 3, big ? 5 : 3);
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
          for (let k = 0; k < n; k++) { if (q > 0.5 && (k & 1)) continue; if (q > 0.8 && (k & 2)) continue; const a = k / n * 6.283, px = Math.round(x + Math.cos(a) * ring), py = Math.round(y + Math.sin(a) * ring); cx.fillRect(px, py, q < 0.3 ? 2 : 1, q < 0.3 ? 2 : 1); }
        }
      } else if (b.kind === 'disco') {
        if (p < 0.75) disc(x, y, r, ((b.t * 24) | 0) & 1 ? b.col2 : b.col, p < 0.4 ? 0 : 1 + ((b.t * 30) & 1));
        if (p < 0.35) disc(x, y, r * 0.5, '#ffffff');
      } else if (p < 0.5) disc(x, y, r, b.kind === 'water' ? '#bfe6ff' : b.kind === 'mud' ? '#8a7a5a' : '#d0a070', 1 + ((b.t * 30) & 1));
    }
    for (let i = 0; i < bullets.length; i++) { const b = bullets[i], x = Math.round(b.x) - camXi, y = Math.round(b.y) - camYi; cx.fillStyle = '#ff9a3c'; cx.fillRect(Math.round(b.x - b.vx * 0.008) - camXi, Math.round(b.y - b.vy * 0.008) - camYi, 2, 2); cx.fillStyle = '#ffe27a'; cx.fillRect(x, y, 2, 2); }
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
    for (let i = 0; i < planes.length; i++) { const P = planes[i], px = Math.round(P.x) - 12 - camXi, py = Math.round(P.y) - 4 - camYi; cx.drawImage(P.heli ? heliSprite(P.dir) : planeSprite(P.dir), px, py); if (P.heli) { const rw = (tickN >> 1) & 1 ? 22 : 8; cx.fillStyle = '#141226'; cx.fillRect(px + (P.dir > 0 ? 13 : 11) - (rw >> 1), py, rw, 1); cx.fillRect(px + (P.dir > 0 ? 0 : 23), py + 1 + ((tickN >> 1) & 1), 1, 2); } }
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
        for (let d = 8; d < 46; d += 3) if ((d + sp) & 1) cx.fillRect(Math.round(x + Math.cos(a) * d), Math.round(y + Math.sin(a) * d), 1, 1);
      }
      disc(x, y, 5, '#141226'); disc(x, y, 4, '#8a94a6');
      for (let dy = -3; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++) { if (dx * dx + dy * dy > 10) continue; const q = (dx + dy * 2 + sp) % 5; if (((dx + sp) & 1) === (dy & 1)) { cx.fillStyle = q === 0 ? '#ffffff' : q === 2 ? NEON[(dx + dy + sp + 12) % NEON.length] : '#c8d0e0'; cx.fillRect(x + dx, y + dy, 1, 1); } }
      cx.fillStyle = '#ffffff'; cx.fillRect(x - 2, y - 2, 1, 1);
    }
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
    if (state === 'aim' && cur >= 0) {
      const t = tanks[cur], x = t.x - camXi, y = t.y - camYi, bob = Math.round(Math.sin(time * 6));
      cx.save(); cx.translate(x - 6, y - 60 + bob * 2); cx.scale(2, 2);
      cx.fillStyle = '#141226'; cx.fillRect(0, 0, 7, 3); cx.fillRect(1, 3, 5, 2); cx.fillRect(2, 5, 3, 2);
      cx.fillStyle = t.team.lite; cx.fillRect(1, 1, 5, 1); cx.fillRect(2, 2, 3, 2); cx.fillRect(3, 4, 1, 2); cx.restore();
      if (!t.cpu) {
        const m = muzzle(t), v = speedOf(t.p); let px = m.x, py = m.y, vx = m.c * v, vy = -m.s * v;
        const beam = WEAPONS[t.w].beam || WEAPONS[t.w].cone; if (WEAPONS[t.w].gun) { const v2 = speedOf(100); vx = m.c * v2; vy = -m.s * v2; }
        for (let k = 1; k <= 30; k++) { if (beam) { vx = m.c * 110; vy = -m.s * 110; } else { vy += GRAV * DT; vx += wind * WIND_K * DT; } px += vx * DT; py += vy * DT; if (k % 5 === 0) { const dx = Math.round(px) - camXi, dy = Math.round(py) - camYi; cx.fillStyle = 'rgba(20,18,38,.5)'; cx.fillRect(dx - 2, dy - 1, 6, 4); cx.fillRect(dx - 1, dy - 2, 4, 6); cx.fillStyle = k % 10 ? '#f2e6bc' : '#ffffff'; cx.fillRect(dx, dy, 2, 2); } }   // four pixels, no outline: a soft shade under each darkens whatever is behind, so it shows on pale sky too
      }
    }
    if (hpShow && hpShow.alive) {                                         // the tapped tank's health (and shield), over its head
      const t = hpShow, x = t.x - camXi, y = t.y - camYi - Math.max(KINDS[t.kind || 0].hh * 2, 16) - 22;
      cx.fillStyle = '#141226'; cx.fillRect(x - 18, y - 1, 38, t.sh ? 11 : 8); cx.fillStyle = '#3a3850'; cx.fillRect(x - 16, y + 1, 34, 4);
      cx.fillStyle = t.hp > 50 ? '#5cd86a' : t.hp > 25 ? '#ffce5c' : '#e0524a'; cx.fillRect(x - 16, y + 1, Math.max(1, Math.round(34 * clamp(t.hp, 0, 100) / 100)), 4);
      if (t.sh) { cx.fillStyle = '#3a3850'; cx.fillRect(x - 16, y + 6, 34, 2); cx.fillStyle = t.sh.col; cx.fillRect(x - 16, y + 6, Math.round(34 * clamp(t.sh.hp / t.sh.max, 0, 1)), 2); }
      digits(String(Math.max(0, Math.ceil(t.hp))), x + 1, y - 13, t.team.lite);
    }
    drawWeather();
    for (let i = 0; i < floats.length; i++) { const f = floats[i]; digits('-' + f.n, f.x - camXi, f.y - camYi - f.t * 14, f.t > 1 && ((f.t * 20) | 0) & 1 ? '#141226' : f.col); }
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
      if (q.tank.alive) { q.x = q.tank.x; q.y = q.tank.y; }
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
      return '<div class="tk" id="tk' + i + '"><i style="background:' + t.team.main + '"></i><span>' + t.team.name + (opts.teams === 'on' ? '<em> ' + 'ABCD'[t.side - 10] + '</em>' : t.cpu ? '<em> CPU</em>' : '') + '</span></div>';
    }).join('');
  }
  function drawHud() {
    if (!hudDirty) return; hudDirty = false;
    document.body.className = 'mode-' + (state === 'shop' ? 'menu' : state === 'menu' || state === 'over' ? state : 'play') + (paused ? ' paused' : '') + (watch ? ' watch' : '');
    if (state === 'menu') return;
    tanks.forEach(function (t, i) { const e = el('tk' + i); if (!e) return; e.className = 'tk' + (t.alive ? '' : ' dead') + (i === cur && state !== 'over' ? ' cur' : ''); });
    const t = tanks[cur]; if (!t) return;
    const mine = state === 'aim' && !locked(t);
    el('ctl').classList.toggle('off', !mine);
    el('v-ang').textContent = (t.a > 90 ? '◄' : '') + String(t.a > 90 ? 180 - t.a : t.a) + (t.a < 90 ? '►' : '');
    el('v-pow').textContent = String(t.p);
    el('w-name').textContent = WEAPONS[t.w].name; el('w-icon').style.backgroundImage = 'url(' + ICON[WEAPONS[t.w].id] + ')'; el('w-ammo').innerHTML = t.ammo[t.w] === Infinity ? '<i class="inf">\u221E</i>' : 'x' + t.ammo[t.w];
    el('v-fuel').textContent = el('mv-fuel').textContent = String(t.pl.fuel); { let me = t.pl; if (NET.on) for (let i = 0; i < players.length; i++) if (players[i].seat === NET.me) me = players[i]; el('info').innerHTML = 'RD ' + round + '/' + opts.rounds + ' <b>$' + fmt(me.money) + '</b>'; }
    el('wind').innerHTML = 'WIND <b>' + (wind < 0 ? '◄ ' : '') + Math.abs(wind) + (wind > 0 ? ' ►' : '') + '</b>';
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
    excav: '.........kk.........kmmk.......kmmk.......kmmk.......kmmk.......kmmk.....kkkmmk.....kgggkk......kgwggk......kgggdk.......kgdk.........kk........',
    dirt: '.................................n..........nnn..........n.......mm.........mmmm.......mmtmmm.....mmmmmtmm...mmtmmmmmmm.mmmmmmtmmmmmkkkkkkkkkkkk',
    mover: '.................mm.........mmmm.......mmtmmm......mmmmmm.....mmmmtmmm....mtmmmmmm...mmmmmtmmmm..mmtmmmmmtm.mmmmmmmmmmmmmmmtmmmmtmmmkkkkkkkkkkkk',
    mother: '.....yy.........ymmy........mmmm.......mmtmmm.....mmmmmmmm....mtmmmtmm...mmmmmmmmmm..mmmtmmmmtm.mmmmmmmtmmmmmmtmmmmmmmmmmmmmmtmmmtmmkkkkkkkkkkkk',
    mud: '................tttt......tttttttt...ttmtttttmt..tttttttttt.tttttmtttttttttttttttttt.tt.ttt.ttt..tt..t..tt....t..t...t.......t..................',
    rain: '................www.......wwwwwww....wwwwwwwwww.wwwwwwwwwwww.gggggggggg..............b..b..b..b.b..b..b..b................b..b..b....b..b..b....',
    tracer: '................y.y.......y.....y....y.......y..y.........y...........y......................ryr..........r...........k..........kkk............',
    sh_light: '................cccc......cc....cc...c........c..c........c.c....kk....cc...kggk...cc..kkkkkk..cc..kggggk..cc..kkkkkk..c........................',
    sh_med: '................bbbb......bbbbbbbb...bb......bb..b........b.bb...kk...bbb...kggk...bb..kkkkkk..bb..kggggk..bb..kkkkkk..b........................',
    sh_spring: '................nnnn......nn....nn...n..w..w..n..n.w.ww.w.n.n....kk....nn...kggk...nn..kkkkkk..nn..kggggk..nn..kkkkkk..n........................',
    sh_heavy: '....yyyy......yyyyyyyy...yyy....yyy.yy........yyyy........yyyy...kk...yyyy..kggk..yyyy.kkkkkk.yyyy.kggggk.yyyy.kkkkkk.yy........................',
    canopy: '........................ggggggggggggwwwwwwwwwwww.d........d..d........d..d...kk...d..d..kggk..d..d.kkkkkk.d..d.kggggk.d..d.kkkkkk.d.mmmmmmmmmmmm',
    chute: '...wwwwww.....wrrwwrrw...wrrrwwrrrw.wrrrrwwrrrrww..w.ww.w..w.w..w..w..w...w.w..w.w.....ww..ww.......kkkk.......kggggk......kkkkkk...............',
    health: '.............kkkkkkkkkk..kwwwwwwwwk..kwwwrrwwwk..kwwwrrwwwk..kwrrrrrrwk..kwrrrrrrwk..kwwwrrwwwk..kwwwrrwwwk..kwwwwwwwwk..kkkkkkkkkk.............',
    fuel: '..............kkkk..kk....krrk.kk....kkkkkkkk....krrrrrrk....krwrrwrk....krrwwrrk....krrwwrrk....krwrrwrk....krrrrrrk....kkkkkkkk...............'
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
  function closePicker() { if (picking) { picking = false; el('picker').hidden = true; } }
  function openPicker(mode) {
    if (state !== 'aim' || paused || locked(tanks[cur])) return; const t = tanks[cur]; pickMode = mode || 'w';
    if (pickMode === 'w') el('picker').innerHTML = WEAPONS.map(function (w, i) { return t.ammo[i] > 0 || i === t.w ? '<button class="wp' + (i === t.w ? ' sel' : '') + '" data-w="' + i + '"' + (t.ammo[i] > 0 ? '' : ' disabled') + '>' + iconTag(w) + '<span>' + w.name + '</span><b>' + (t.ammo[i] === Infinity ? '<i class="inf">\u221E</i>' : t.ammo[i]) + '</b></button>' : ''; }).join('');
    else el('picker').innerHTML = ITEMS.filter(function (it) { return !it.fuel; }).map(function (it) { const n = t.pl.items[it.id] || 0, can = n > 0 && !it.passive && (it.shield ? !t.sh : t.hp < 100); return '<button class="wp" data-it="' + it.id + '"' + (can ? '' : ' disabled') + '>' + iconTag(it) + '<span>' + it.name + (it.passive ? ' (AUTO)' : '') + '</span><b>' + n + '</b></button>'; }).join('');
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
    store('ffe-setup3', JSON.stringify({ m: setup, s: sides, k: kinds })); RATE = +opts.bounty; players = [];
    for (let i = 0; i < 8; i++) if (setup[i]) players.push({ id: i, col: TEAMS[i], mode: MODES[setup[i]], cpu: setup[i] > 1, side: opts.teams === 'on' ? 10 + sides[i] : i, kind: kindsNow[i] > 0 && kindsNow[i] <= KINDS.length ? kindsNow[i] - 1 : 0, seat: NET.on ? seats[i] : 0, money: +opts.cash, earned: 0, got: 0, kills: 0, wins: 0, ammo: WEAPONS.map(function (w) { return w.id === 'shell' ? Infinity : 0; }), items: {}, fuel: 0 });
    round = 0; nextRound();
  }
  function nextRound() {
    if (NET.on && NET.host && round >= 1) netSend({ k: 'next' });
    NET.kits = {}; NET.queue = [];
    round++; players.forEach(function (p) { p.got = 0; if (opts.arms === 'all') p.ammo = WEAPONS.map(function (w) { return w.ammo; }); });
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
    el('shop-title').innerHTML = '<i style="background:' + p.col.main + '"></i>' + p.col.name + ' \u2014 SHOP'; el('shop-title').style.color = p.col.lite;
    el('shop-cash').textContent = '$' + fmt(p.money); el('shop-round').textContent = 'ROUND ' + round + ' OF ' + opts.rounds;
    el('tab-w').hidden = all; el('tab-w').setAttribute('aria-pressed', shopTab === 'w' ? 'true' : 'false'); el('tab-i').setAttribute('aria-pressed', shopTab === 'i' ? 'true' : 'false');
    const row = function (key, o, have) { return '<button class="wp buy" data-buy="' + key + '"' + (o.cost <= p.money ? '' : ' disabled') + '>' + iconTag(o) + '<span>' + o.name + '</span><em>' + have + '</em><b>$' + fmt(o.cost) + '</b></button>'; };
    list.innerHTML = shopTab === 'w' ? WEAPONS.map(function (w, i) { return w.cost > 0 ? row('w' + i, w, 'x' + p.ammo[i]) : ''; }).join('') : ITEMS.map(function (it) { return row('i' + it.id, it, it.fuel ? String(p.fuel) : 'x' + (p.items[it.id] || 0)); }).join('');
    list.scrollTop = top; el('btn-shop-done').textContent = shopQ.length ? 'NEXT: ' + shopQ[0].col.name : 'START ROUND';
  }
  function scoreTable() {
    const tm = opts.teams === 'on', rows = players.slice().sort(warOrder), hi = function (k) { return opts.win === k ? ' class="win"' : ''; };
    return '<table class="tbl"><tr><th>PLAYER</th>' + (tm ? '<th>TEAM</th>' : '') + '<th' + hi('kills') + '>KILLS</th><th' + hi('wins') + '>WINS</th><th>THIS ROUND</th><th>CASH</th><th' + hi('score') + '>SCORE</th></tr>' + rows.map(function (p) {
      return '<tr><td><i style="background:' + p.col.main + '"></i>' + p.col.name + ' <em>' + (p.cpu ? AIS[p.mode].name : 'HUMAN') + '</em></td>' + (tm ? '<td>' + 'ABCD'[p.side - 10] + '</td>' : '') + '<td>' + p.kills + '</td><td>' + p.wins + '</td><td>+$' + fmt(p.got) + '</td><td>$' + fmt(p.money) + '</td><td>' + fmt(p.earned) + '</td></tr>'; }).join('') + '</table>';
  }
  function openScore() { if (state === 'menu' || state === 'over' || state === 'shop') return; paused = true; closePicker(); if (AU) { AU.whistle(null); AU.burn(0); } hudDirty = true; el('score-sub').textContent = 'Round ' + round + ' of ' + opts.rounds + ' \u00B7 bounty ' + Math.round(RATE * 100) + '%'; el('score-table').innerHTML = scoreTable(); show('score'); snd('ui'); }

  // ---------- online play ----------
  // A relay passes messages between the people in a room; it knows nothing about the game. Whoever controls
  // the tank whose turn it is (the host, for computer tanks) decides how that turn comes out and sends everyone
  // the result: terrain changes, tanks, money. The others play the shot back themselves for the show and are
  // then corrected. Shops run on each player's own device.
  const NET = { on: false, ws: null, me: 0, host: false, code: '', peers: [], kits: {}, queue: [], ready: false, ghost: false, fresh: false, base: null, lastPay: null, lastAim: '', note: '', ping: 0, http: false };
  let seats = [null, null, null, null, null, null, null, null];           // per colour: the peer who drives it
  function locked(t) { return t.cpu || (NET.on && t.pl.seat !== NET.me); }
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
  function netReset() { clearInterval(NET.ping); NET.on = false; NET.ws = null; NET.me = 0; NET.host = false; NET.code = ''; NET.peers = []; NET.kits = {}; NET.queue = []; NET.base = null; seats = [null, null, null, null, null, null, null, null]; }
  function netClose() { const ws = NET.ws; netReset(); if (ws) try { ws.close(); } catch (e) { /* already gone */ } }
  function netLobby(to) { if (NET.on && NET.host) netSend({ k: 'lobby', kinds: kinds, setup: setup, sides: sides, opts: opts, seats: seats }, to); }
  function netIn(m) {
    if (m.t === 'room') {
      NET.on = true; NET.me = m.you; NET.host = !!m.host; NET.code = m.code; NET.peers = m.peers || []; NET.note = '';
      if (NET.host) { let mine = setup.indexOf(1); if (mine < 0) mine = 0; for (let i = 0; i < 8; i++) { if (setup[i] === 1) setup[i] = 0; seats[i] = null; } setup[mine] = 1; seats[mine] = NET.me; }
      drawSetup(); snd('start');
    } else if (m.t === 'err') { NET.note = m.why || 'Could not join.'; const ws = NET.ws; NET.ws = null; if (ws) try { ws.close(); } catch (e) { /* gone */ } netReset(); drawSetup(); }
    else if (m.t === 'closed') { netClose(); NET.note = 'The host closed the game.'; toMenu(); }
    else if (m.t === 'peer') {
      if (m.on) { NET.peers.push(m.id); if (NET.host) { let i = setup.indexOf(0); if (i < 0) for (let k = 0; k < 8; k++) if (setup[k] > 1) { i = k; break; } if (i >= 0) { setup[i] = 1; seats[i] = m.id; } netLobby(); } drawSetup(); snd('ui'); }
      else {
        NET.peers = NET.peers.filter(function (p) { return p !== m.id; });
        const i = seats.indexOf(m.id);
        if (state === 'menu') { if (NET.host && i >= 0) { setup[i] = 0; seats[i] = null; netLobby(); } drawSetup(); }
        else if (i >= 0) {                                              // mid-game: the computer takes the tank over
          seats[i] = null; const p = players.filter(function (q) { return q.id === i; })[0], t = tanks.filter(function (q) { return q.id === i; })[0];
          if (p) { p.cpu = true; p.mode = 'trained'; p.seat = 0; }
          if (t) { t.cpu = true; t.ai = 'trained'; if (t.alive) banner(t.team.name + ' LEFT · CPU TAKES OVER', t.team.lite); if (NET.host && tanks[cur] === t && state === 'aim') ai = { t: 0, plan: null }; }
          if (NET.host && state === 'shop') netCheckKits();
          hudDirty = true;
        }
      }
    } else if (m.t === 'msg' && m.d) netMsg(m.from, m.d);
  }
  function netMsg(from, d) {
    if (d.k === 'lobby' || d.k === 'start') {
      if (from !== 1 || !Array.isArray(d.setup) || !Array.isArray(d.sides) || !Array.isArray(d.seats) || !d.opts) return; setup = d.setup; sides = d.sides; seats = d.seats; if (Array.isArray(d.kinds)) { if (d.k === 'start') kindsNow = d.kinds; else kinds = d.kinds; } for (const k in DEF) if (typeof d.opts[k] === 'string') opts[k] = d.opts[k];
      if (d.k === 'start') startGame(); else if (state === 'menu') drawSetup();
    } else if (d.k === 'next') { if (from === 1) nextRound(); }
    else if (d.k === 'lobby0') { if (from === 1) toMenu(); }
    else if (d.k === 'kit') {
      if (!NET.host) return; const p = players.filter(function (q) { return q.id === d.id && q.seat === from; })[0]; if (!p) return;
      p.money = +d.money || 0; p.fuel = +d.fuel || 0; p.items = d.items || {}; p.ammo = d.ammo.map(function (a) { return a < 0 ? Infinity : a; });
      NET.kits[p.id] = true; netCheckKits();
    } else if (d.k === 'sync') { d.at = Date.now(); NET.queue.push(d); netPump(false); }
    else if (d.k === 'aim' || d.k === 'fire') {
      if (d.k === 'fire') netPump(true);
      const t = tanks[cur]; if (!t || state !== 'aim' || netAuth(cur) || (t.cpu ? from !== 1 : t.pl.seat !== from)) return;
      t.a = d.a; t.p = d.p; t.w = d.w; t.x = d.x; t.y = d.y; hudDirty = true;
      if (d.k === 'fire') { if (!(t.ammo[t.w] > 0)) t.ammo[t.w] = 1; NET.ready = false; NET.ghost = true; fire(); NET.ghost = false; }
    } else if (d.k === 'item') {
      const t = tanks.filter(function (q) { return q.id === d.tank; })[0], it = item(d.id); if (!t || !it || netAuth(cur)) return;
      t.pl.items[it.id] = Math.max(1, t.pl.items[it.id] || 0); if (it.shield) t.sh = null; NET.ghost = true; useItem(t, it); NET.ghost = false;
    }
  }
  function netTick() {
    netPump(false);
    if (state === 'aim' && (tickN & 7) === 0 && netAuth(cur)) { const t = tanks[cur], sig = t.a + '|' + t.p + '|' + t.w + '|' + t.x + '|' + t.y + '|' + cur; if (sig !== NET.lastAim) { NET.lastAim = sig; netSend({ k: 'aim', a: t.a, p: t.p, w: t.w, x: t.x, y: t.y }); } }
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
    snapLoad(d.snap); NET.ready = false; cooks = []; shots = []; bullets = []; strikes = []; planes = []; balls = []; salvo = null; if (AU) AU.whistle(null);
    if (d.pay) { const t = tanks.filter(function (q) { return q.id === d.pay.id; })[0]; if (t) say(t, d.pay.text, 'pay'); }
    if (d.over) { showOver(); return; }
    if (d.env) { show(null); snd('start'); amb(); el('env').textContent = envLabel(); }
    beginTurn(d.snap.cur, true);
  }
  function netSync(over) {
    const d = { k: 'sync', over: !!over, pay: NET.lastPay, snap: snapMake(NET.fresh) }; NET.lastPay = null;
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
      tanks: tanks.map(function (t) { return { id: t.id, x: t.x, y: t.y, a: t.a, p: t.p, w: t.w, hp: t.hp, alive: t.alive, cpu: t.cpu, ai: t.ai, sh: t.sh ? { kind: t.sh.kind, hp: t.sh.hp, max: t.sh.max, col: t.sh.col, flash: 0 } : null, beacon: t.beacon }; }),
      players: players.map(function (p) { return { id: p.id, money: p.money, earned: p.earned, got: p.got, kills: p.kills, wins: p.wins, fuel: p.fuel, items: p.items, cpu: p.cpu, mode: p.mode, ammo: p.ammo.map(function (a) { return a === Infinity ? -1 : a; }) }; }),
      mines: mines.map(function (m) { return { x: m.x, y: m.y, t: m.t, fuse: m.fuse, own: m.own ? m.own.id : -1 }; }) };
  }
  function snapLoad(sn) {
    const byId = function (list, id) { for (let i = 0; i < list.length; i++) if (list[i].id === id) return list[i]; return null; };
    if (sn.full) { W = sn.W; G = new Uint8Array(W * H); NET.base = new Uint8Array(W * H); }
    if (!NET.base || NET.base.length !== G.length) return;               // never saw this round begin
    unpackG(sn.g); wind = sn.wind; round = sn.round;
    sn.players.forEach(function (d) { const p = byId(players, d.id); if (!p) return; p.money = d.money; p.earned = d.earned; p.got = d.got; p.kills = d.kills; p.wins = d.wins; p.fuel = d.fuel; p.items = d.items || {}; p.cpu = d.cpu; p.mode = d.mode; p.ammo = d.ammo.map(function (a) { return a < 0 ? Infinity : a; }); });
    if (sn.full) {
      tanks = sn.tanks.map(function (d) { const pl = byId(players, d.id); return { id: d.id, pl: pl, kind: pl.kind, team: pl.col, side: pl.side, cpu: d.cpu, ai: d.ai, sh: null, chute: false, threat: 0, lastHit: null, x: d.x, y: d.y, a: d.a, p: d.p, hp: d.hp, alive: d.alive, w: d.w, vy: 0, fall: 0, burn: 0, trace: null, beacon: null, ammo: pl.ammo }; });
      says = []; pot = null; grains = []; sparks = []; booms = []; floats = []; smokes = []; lights = []; beams = []; cones = []; paused = false; buildTankHud();
    }
    sn.tanks.forEach(function (d) {
      const t = byId(tanks, d.id); if (!t) return;
      if (t.alive && !d.alive) { booms.push({ x: t.x, y: t.y - 6, r: 18, t: 0, kind: 'fire' }); snd('death', 13); say(t, pick(SAY_DIE), 'die'); }
      t.x = d.x; t.y = d.y; t.a = d.a; t.p = d.p; t.w = d.w; t.hp = d.hp; t.alive = d.alive; t.cpu = d.cpu; t.ai = d.ai; t.sh = d.sh; t.beacon = d.beacon; t.ammo = t.pl.ammo; t.vy = 0; t.fy = 0; t.fall = 0; t.chute = false;
    });
    mines = sn.mines.map(function (m) { return { x: m.x, y: m.y, t: m.t, fuse: m.fuse, own: byId(tanks, m.own) }; });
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

  // ---------- menu ----------
  // each setup option: label, the values in order, display names, and (only where the name does not say it) a line about each value
  const OPTS = {
    walls: { label: 'WALLS', vals: ['random', 'out', 'solid', 'rubber', 'spring', 'wrap'], names: { out: 'OPEN', solid: 'SOLID', rubber: 'RUBBER', spring: 'SPRING', wrap: 'WRAP', random: 'RANDOM' },
      desc: { out: 'Shells that leave the field are gone.', solid: 'Shells go off when they hit the sides.', rubber: 'Shells bounce off the sides and lose a little speed.', spring: 'Shells bounce off the sides faster than they arrived.', wrap: 'Shells leave one side and come back in on the other.', random: 'A different wall every round.' } },
    grav: { label: 'GRAVITY', vals: ['auto', '0.1', '0.25', '0.5', '0.75', '1', '1.25', '1.5', '2'], names: { auto: 'AUTO' }, desc: {} },
    biome: { label: 'BIOME', vals: ['random', 'grass', 'snow', 'jungle', 'mountain', 'mars', 'moon', 'beach', 'desert', 'cheese', 'jello', 'yard', 'station', 'city', 'rainy', 'thunder'], names: { random: 'RANDOM' }, desc: {} },
    win: { label: 'WAR WON ON', vals: ['score', 'wins', 'kills'], names: { score: 'SCORE', wins: 'ROUNDS WON', kills: 'KILLS' },
      desc: { score: 'Most earned over the war wins it.', wins: 'Most rounds won wins the war. Score breaks a tie.', kills: 'Most kills wins the war. Score breaks a tie.' } },
    rounds: { label: 'ROUNDS', vals: ['1', '3', '5', '10', '15', '20'], names: {}, desc: {} },
    bounty: { label: 'BOUNTY RATE', vals: ['0.5', '1', '1.5', '2', '3'], names: { '0.5': '50%', '1': '100%', '1.5': '150%', '2': '200%', '3': '300%' }, desc: {} },
    cash: { label: 'START CASH', vals: ['0', '5000', '10000', '25000', '50000', '100000'], names: {}, desc: {} },
    stipend: { label: 'ROUND STIPEND', vals: ['1000', '2000', '5000', '10000', '50000', '100000'], names: {}, desc: {} },
    scale: { label: 'WEAPON SCALE', vals: ['0.5', '1', '2', '5'], names: { '0.5': '0.5\u00D7', '1': '1\u00D7', '2': '2\u00D7', '5': '5\u00D7' }, desc: {} },   // desc is filled in below from DMG_SCALE
    // two-way options flip on a tap instead of opening a list; their line shows as the button's tooltip
    arms: { label: 'ARSENAL', vals: ['buy', 'all'], names: { buy: 'BUY IN SHOP', all: 'FULL EVERY ROUND' },
      desc: { buy: 'Spend what you earn on weapons in the shop.', all: 'Every weapon is restocked each round. The shop is for shields and kit.' } },
    teams: { label: 'TEAMS', vals: ['off', 'on'], names: { off: 'FREE FOR ALL', on: 'TEAM GAME' }, desc: {} }
  };
  OPTS.scale.vals.forEach(function (v) { OPTS.scale.desc[v] = 'Explosion scale ' + v + '\u00D7, damage scale ' + DMG_SCALE[v] + '\u00D7'; });
  // how each computer driver plays, by MODES name
  const DRIVERS = { nub: 'Wild shots, and rarely anything but the basic shell.', lobber: 'Modest aim, lobs shells in high arcs.', tosser: 'Modest aim, fires flat and fast.', trained: 'Modest aim, goes for the nearest tank.', vet: 'Decent aim, goes for the biggest threat.', expert: 'Good aim, goes for the biggest threat.', cyborg: 'Near-perfect aim and fond of the biggest weapons.' };
  function optName(k, v) { const o = OPTS[k]; if (v === undefined) v = opts[k]; return o.names[v] || (k === 'grav' ? Math.round(v * 100) + '%' : k === 'biome' ? BIOMES[v].name : k === 'cash' || k === 'stipend' ? '$' + fmt(+v) : v); }
  function drawSetup() {
    for (const k in OPTS) if (OPTS[k].vals.indexOf(opts[k]) < 0) opts[k] = DEF[k];
    const tm = opts.teams === 'on';
    const optX = el('opts').scrollLeft;                                    // the row stays where it was scrolled to when it is redrawn
    el('opts').innerHTML = Object.keys(OPTS).map(function (k) { const two = OPTS[k].vals.length < 3, tip = OPTS[k].desc[opts[k]]; return '<button class="slot opt' + (two ? ' tog' : '') + '" data-opt="' + k + '"' + (two ? (tip ? ' title="' + tip + '"' : '') : ' aria-haspopup="listbox" aria-expanded="' + (!!ddOpen && ddOpen.sel === '[data-opt="' + k + '"]') + '"') + '><span>' + OPTS[k].label + '</span><b>' + optName(k) + '</b></button>'; }).join('');
    el('opts').scrollLeft = optX; el('optbox').classList.toggle('fits', el('opts').clientWidth > 0 && el('opts').scrollWidth <= el('opts').clientWidth + 2);
    el('slots').innerHTML = TEAMS.map(function (t, i) { const m = setup[i]; return '<div class="slotw' + (m ? '' : ' m0') + '"><button class="slot" data-slot="' + i + '" aria-haspopup="listbox"><i style="background:' + t.main + '"></i><span>' + t.name + '</span><b>' + (m === 0 ? 'OFF' : m === 1 ? 'HUMAN' : AIS[MODES[m]].name).replace('HUMAN', NET.on ? (seats[i] === NET.me ? 'YOU' : 'ONLINE') : 'HUMAN') + '</b></button>' + (m ? '<button class="slot kind" data-kind="' + i + '" aria-haspopup="listbox" aria-label="Vehicle: ' + (kinds[i] ? KINDS[kinds[i] - 1].name : 'random') + '">' + (kinds[i] ? '<img alt="" src="' + (tm ? tankIcon(SIDE_COL[sides[i]], kinds[i] - 1, t) : tankIcon(t, kinds[i] - 1)) + '">' : '?') + '</button>' : '') + (tm && m ? '<button class="slot side" data-side="' + i + '" aria-haspopup="listbox" aria-label="Team ' + 'ABCD'[sides[i]] + ', ' + SIDE_NAME[sides[i]].toLowerCase() + '" style="color:' + SIDE_COL[sides[i]].main + ';border-color:' + SIDE_COL[sides[i]].main + '">' + 'ABCD'[sides[i]] + '</button>' : '') + '</div>'; }).join('');
    const on = []; for (let i = 0; i < 8; i++) if (setup[i]) on.push(i);
    const split = on.some(function (i) { return sides[i] !== sides[on[0]]; }), bad = on.length < 2 ? 'Pick at least two tanks.' : tm && !split ? 'Put the tanks on at least two teams.' : '';
    el('btn-start').disabled = !!bad || (NET.on && !NET.host); el('btn-start').hidden = NET.on && !NET.host;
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
  function ddShow(sel, title, items, cur, pick) {
    if (ddOpen && ddOpen.sel === sel) { ddClose(true); return; }
    ddClose();
    const a = document.querySelector(sel), d = el('dd'); if (!a) return;
    d.innerHTML = '<p class="dd-h">' + title + '</p>' + items.map(function (it, i) {
      return '<button class="dd-o" role="option" data-i="' + i + '" aria-selected="' + (it.v === cur) + '">' + (it.img ? '<img alt="" src="' + it.img + '">' : '') + (it.sw ? '<i style="background:' + it.sw + '"></i>' : '') + '<b>' + it.name + '</b>' + (it.desc ? '<span>' + it.desc + '</span>' : '') + '</button>';
    }).join('');
    d.setAttribute('aria-label', title); d.hidden = false; d.scrollTop = 0; a.setAttribute('aria-expanded', 'true');
    ddOpen = { sel: sel, items: items, pick: pick }; ddPlace();
    const on = d.querySelector('[aria-selected="true"]') || d.querySelector('.dd-o');
    if (on) { on.focus({ preventScroll: true }); if (on.offsetTop + on.offsetHeight > d.clientHeight) d.scrollTop = on.offsetTop - d.clientHeight / 2; }
  }
  function show(id) { ddClose(); ['load', 'menu', 'over', 'pause', 'shop', 'score', 'wait'].forEach(function (k) { el('card-' + k).hidden = k !== id; }); }
  function toMenu() { says = []; NET.queue = []; NET.kits = {}; shopPl = null; shopQ = []; amb(true); state = 'menu'; paused = false; cur = -1; tanks = []; shots = []; hudDirty = true; drawSetup(); show('menu'); camReset(); }
  function start() { kindsNow = kinds.map(function (v) { return v || 1 + ((rnd() * KINDS.length) | 0); }); startGame(); while (state === 'shop') shopNext(); }   // straight to the field, for tests
  function setPause(on) { if (state === 'menu' || state === 'over' || state === 'shop') return; paused = on; closePicker(); if (on && AU) { AU.whistle(null); AU.burn(0); } amb(on); hudDirty = true; show(on ? 'pause' : null); }

  // ---------- input ----------
  // the tank cards: driver, vehicle and (in a team game) team each open a dropdown
  el('slots').addEventListener('click', function (e) {
    const c = e.target.closest('[data-side]'), b = e.target.closest('[data-slot]'), kd = e.target.closest('[data-kind]');
    if (NET.on && !NET.host) return;
    const done = function () { drawSetup(); netLobby(); snd('ui'); };
    if (kd) {
      const i = +kd.getAttribute('data-kind');
      ddShow('[data-kind="' + i + '"]', TEAMS[i].name + ' VEHICLE',
        [{ v: 0, name: 'RANDOM' }].concat(KINDS.map(function (K, n) { return { v: n + 1, name: K.name, img: opts.teams === 'on' ? tankIcon(SIDE_COL[sides[i]], n, TEAMS[i]) : tankIcon(TEAMS[i], n) }; })),
        kinds[i], function (v) { kinds[i] = v; done(); });
    } else if (c) {
      const i = +c.getAttribute('data-side');
      ddShow('[data-side="' + i + '"]', TEAMS[i].name + ' TEAM',
        [0, 1, 2, 3].map(function (n) { return { v: n, name: 'TEAM ' + 'ABCD'[n] + ' \u00B7 ' + SIDE_NAME[n], sw: SIDE_COL[n].main }; }), sides[i], function (v) { sides[i] = v; done(); });
    } else if (b) {
      const i = +b.getAttribute('data-slot'); if (NET.on && seats[i]) return;       // a seat someone has taken online is theirs
      const items = []; MODES.forEach(function (m, n) { if (NET.on && n === 1) return; items.push({ v: n, name: n === 0 ? 'OFF' : n === 1 ? 'HUMAN' : AIS[m].name, desc: DRIVERS[m] }); });   // online, people join by code
      ddShow('[data-slot="' + i + '"]', TEAMS[i].name + ' TANK', items, setup[i], function (v) { setup[i] = v; done(); });
    }
  });
  function drawSound() { const b = document.querySelectorAll('[data-snd]'), on = !AU || AU.get(); for (let i = 0; i < b.length; i++) { b[i].textContent = 'SOUND ' + (on ? 'ON' : 'OFF'); b[i].setAttribute('aria-pressed', on ? 'true' : 'false'); } }
  function toggleSound() { if (!AU) return; AU.unlock(); AU.set(!AU.get()); drawSound(); snd('ui'); }
  Array.prototype.forEach.call(document.querySelectorAll('[data-snd]'), function (b) { b.addEventListener('click', toggleSound); });
  ['pointerdown', 'keydown', 'touchend'].forEach(function (ev) { document.addEventListener(ev, function () { if (AU) AU.unlock(); }, true); });
  drawSound();
  el('opts').addEventListener('click', function (e) {
    const b = e.target.closest('[data-opt]'); if (!b || (NET.on && !NET.host)) return;
    const k = b.getAttribute('data-opt'), o = OPTS[k], set = function (v) { opts[k] = v; store('ffe-opts', JSON.stringify(opts)); drawSetup(); netLobby(); snd('ui'); };
    if (o.vals.length < 3) { ddClose(); set(o.vals[(o.vals.indexOf(opts[k]) + 1) % o.vals.length]); const again = document.querySelector('[data-opt="' + k + '"]'); if (again) again.focus(); return; }   // two choices: just flip
    ddShow('[data-opt="' + k + '"]', o.label, o.vals.map(function (v) { return { v: v, name: optName(k, v), desc: o.desc[v] }; }), opts[k], set);
  });
  // the dropdown itself: click or Enter picks, arrows move, Escape or a click elsewhere closes
  el('dd').addEventListener('click', function (e) {
    const b = e.target.closest('.dd-o'); if (!b || !ddOpen) return;
    const o = ddOpen, it = o.items[+b.getAttribute('data-i')]; ddOpen = null; el('dd').hidden = true;
    o.pick(it.v);                                                   // redraws the setup buttons
    const a = document.querySelector(o.sel); if (a) a.focus();
  });
  el('dd').addEventListener('keydown', function (e) {
    const os = Array.prototype.slice.call(el('dd').querySelectorAll('.dd-o')), i = os.indexOf(document.activeElement); let n = -1;
    if (e.key === 'ArrowDown') n = Math.min(os.length - 1, i + 1); else if (e.key === 'ArrowUp') n = Math.max(0, i - 1); else if (e.key === 'Home') n = 0; else if (e.key === 'End') n = os.length - 1;
    else if (e.key === 'Escape' || e.key === 'Tab') { e.preventDefault(); ddClose(true); }
    else if (e.key !== 'Enter' && e.key !== ' ') return;
    if (n >= 0) { e.preventDefault(); os[n].focus(); }
    e.stopPropagation();                                            // keep Enter from also starting the game
  });
  document.addEventListener('pointerdown', function (e) { if (ddOpen && !e.target.closest('#dd') && !e.target.closest(ddOpen.sel)) ddClose(); }, true);
  window.addEventListener('resize', function () { if (ddOpen) ddPlace(); });     // phones fire this when the address bar slides
  el('card-menu').addEventListener('scroll', function () { ddClose(); });
  function hostStart() { if (booting) return; kindsNow = kinds.map(function (v) { return v || 1 + ((rnd() * KINDS.length) | 0); }); if (NET.on) { if (!NET.host) return; netRaw({ t: 'lock', on: true }); netSend({ k: 'start', kinds: kindsNow, setup: setup, sides: sides, opts: opts, seats: seats }); } startGame(); }
  el('btn-start').addEventListener('click', hostStart);
  el('btn-again').addEventListener('click', function () { if (NET.on && !NET.host) return; if (final) { if (NET.on) quitMatch(); else hostStart(); } else nextRound(); });
  el('btn-host').addEventListener('click', function () { netOpen({ t: 'host' }); });
  function joinNow() { const c = el('join-code').value.toUpperCase().replace(/[^0-9A-F]/g, ''); if (c.length !== 6) { NET.note = 'Type the six-character game code.'; drawSetup(); return; } el('join-code').blur(); netOpen({ t: 'join', code: c }); }
  el('btn-join').addEventListener('click', joinNow);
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
  el('tab-w').addEventListener('click', function () { shopTab = 'w'; el('shop-list').scrollTop = 0; drawShop(); snd('ui'); });
  el('tab-i').addEventListener('click', function () { shopTab = 'i'; el('shop-list').scrollTop = 0; drawShop(); snd('ui'); });
  el('shop-list').addEventListener('click', function (e) {
    const b = e.target.closest('[data-buy]'); if (!b || !shopPl) return; const key = b.getAttribute('data-buy'), p = shopPl;
    if (key[0] === 'w') { const i = +key.slice(1), w = WEAPONS[i]; if (p.money < w.cost) return; p.money -= w.cost; p.ammo[i]++; }
    else { const it = item(key.slice(1)); if (p.money < it.cost) return; p.money -= it.cost; if (it.fuel) p.fuel += it.fuel; else p.items[it.id] = (p.items[it.id] || 0) + 1; }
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
    if (e.target && e.target.tagName === 'INPUT') { if (e.key === 'Enter') joinNow(); return; }
    if (e.key === 'Escape' || e.key === 'p' || e.key === 'P') { if (state !== 'menu' && state !== 'over') setPause(!paused); return; }
    if (e.key === 'm' || e.key === 'M') { toggleSound(); return; }
    if (state === 'menu') { if (e.key === 'Enter' && !el('btn-start').disabled && !(e.target.closest && e.target.closest('#slots, #opts'))) hostStart(); return; }   // Enter on a setup button opens its list
    if (state === 'over') { if (e.key === 'Enter') el('btn-again').click(); return; }
    if (state === 'shop') { if (e.key === 'Enter' && shopPl) shopNext(); return; }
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
  document.addEventListener('visibilitychange', function () { if (document.hidden && state !== 'menu' && state !== 'over' && state !== 'shop' && !paused) setPause(true); });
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

  // ---------- main loop ----------
  let last = 0, acc = 0;
  function frame(now) {
    requestAnimationFrame(frame);
    layoutCheck();
    if (AU && AU.music) AU.music(state === 'menu' ? 'menu' : state === 'shop' ? 'shop' : null);
    const dt = Math.min(0.1, (now - last) / 1000 || 0); last = now;
    const w = watching(); if (w !== watch) { watch = w; hudDirty = true; }
    const sp = watch ? fast : 1;
    if (!paused) { acc += dt * sp; let n = 0; const t0 = performance.now(); while (acc >= DT && n < 3 * sp && (n < 3 || performance.now() - t0 < (sp > 1 ? 30 : 14))) { step(); acc -= DT; n++; } if (acc > DT) acc = 0; }
    draw(); drawHud(); drawSays(paused || state === 'menu' || state === 'shop' || state === 'over' ? 0 : dt * sp);
  }

  // start-up: the loading card shows over a freshly rolled scene while the sounds and fonts come in, then the menu takes over
  let booting = true;
  function booted() { if (!booting) return; booting = false; if (!el('card-load').hidden) show('menu'); }
  function bootBar(done, total) { const pc = Math.round(100 * done / total); el('load-fill').style.width = pc + '%'; el('load-text').textContent = 'LOADING ' + pc + '%'; el('load-bar').setAttribute('aria-valuenow', pc); }
  layout(); menuScene(); drawSetup(); show('load'); snapCam();
  {
    let done = 0, total = 1;                                        // one step for the fonts, then one per sound file
    const step = function () { done++; bootBar(done, total); if (done >= total) booted(); };
    if (AU && AU.preload) total += AU.preload(step);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(step, step); else step();
    setTimeout(booted, 12000);                                      // a slow connection gets the menu anyway; the rest keeps loading behind it
  }
  { const jm = /[?&]join=([0-9a-fA-F]{6})/.exec(location.search); if (jm) { el('join-code').value = jm[1].toUpperCase(); netOpen({ t: 'join', code: jm[1].toUpperCase() }); } }
  requestAnimationFrame(frame);
  if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(function () { /* offline play is optional */ });

  // test hook
  window.FFE = {
    get state() { return state; }, get tanks() { return tanks; }, get cur() { return cur; }, get wind() { return wind; }, set wind(v) { wind = v; },
    get moves() { return moves; }, get fireN() { return fireN; }, get bullets() { return bullets; }, get mines() { return mines; }, get strikes() { return strikes; }, get planes() { return planes; }, get balls() { return balls; }, get grains() { return grains; }, get shots() { return shots; }, get W() { return W; }, H: H, get G() { return G; },
    get view() { return { S: S, VW: VW, VH: VH, camX: camX, camY: camY, zoom: zEff, want: zoom, k: pxK(), vx: vx, vy: vy, hold: camHold }; }, camMove: camMove, stepOnce: step, drawOnce: draw,
    get net() { return NET; }, get seats() { return seats; }, get kinds() { return kinds; }, KINDS: KINDS, netOpen: netOpen, hostStart: hostStart, get shopPl() { return shopPl; },
    get says() { return says; }, get pot() { return pot; },
    start: start, startGame: startGame, shopNext: shopNext, nextRound: nextRound, get players() { return players; }, get round() { return round; }, get sides() { return sides; }, get setup() { return setup; }, useItem: useItem, item: item, moveTank: moveTank, plan: plan, simShot: simShot, step: step, WEAPONS: WEAPONS, ITEMS: ITEMS, get final() { return final; },
    fire: fire, burst: burst, get env() { return ENV; }, get opts() { return opts; }, get wall() { return WALL; }, get grav() { return GRAV; }, lightning: lightning, get meteors() { return meteors; }, get ufos() { return ufos; }, get lum() { return lum; }, get lights() { return lights; }, get fx() { return { sparks: sparks.length, smokes: smokes.length, lights: lights.length }; }, tick: tick, step: step, WEAPONS: WEAPONS, simShot: simShot,
    count: function () { const n = [0, 0, 0, 0, 0, 0, 0, 0]; for (let i = 0; i < G.length; i++) n[G[i] & 7]++; return n; }
  };
})();
