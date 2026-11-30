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

