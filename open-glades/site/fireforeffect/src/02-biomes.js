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

