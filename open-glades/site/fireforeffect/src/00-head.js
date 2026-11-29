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

