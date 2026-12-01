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

