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

