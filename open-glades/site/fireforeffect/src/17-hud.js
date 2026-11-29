  // ---------- HUD ----------
  function el(id) { return document.getElementById(id); }
  let hudDirty = true;
  // speech: DOM labels pinned over the tanks, so the lettering stays sharp
  const sayBox = document.getElementById('says');
  function drawSays(dt) {
    const K = S / DPR; let h = '';
    for (let i = says.length - 1; i >= 0; i--) {
      const q = says[i]; q.t += dt; if (q.t > q.dur) { says.splice(i, 1); continue; }
      if (q.tank.alive) { q.x = q.tank.x; q.y = q.tank.y; }
      const rise = q.kind === 'pay' ? 34 + q.t * 5 : q.kind === 'die' ? 22 + q.t * 7 : 26, op = q.t < 0.15 ? q.t / 0.15 : q.t > q.dur - 0.5 ? (q.dur - q.t) / 0.5 : 1;
      const sx = clamp((q.x - camXi) * K, 90, window.innerWidth - 90), sy = Math.max(64, (q.y - camYi - rise) * K);
      h += '<div class="say ' + q.kind + '" style="left:' + sx.toFixed(1) + 'px;top:' + sy.toFixed(1) + 'px;opacity:' + op.toFixed(2) + (q.col ? ';color:' + q.col : '') + '">' + q.text + '</div>';
    }
    if (h !== drawSays.last) { sayBox.innerHTML = h; drawSays.last = h; }
  }
  function banner(text, col) { const b = el('banner'); b.textContent = text; b.style.color = col || ''; b.classList.add('on'); bannerT = 1.6; }
  function buildTankHud() {
    el('tanks').className = tanks.length > 4 ? 'many' : '';
    el('tanks').innerHTML = tanks.map(function (t, i) {
      return '<div class="tk" id="tk' + i + '"><i style="background:' + t.team.main + '"></i><span>' + t.team.name + (opts.teams === 'on' ? '<em> ' + 'ABCD'[t.side - 10] + '</em>' : t.cpu ? '<em> CPU</em>' : '') + '</span><div class="bars"><div class="hp"><b style="background:' + t.team.main + '"></b></div><div class="sp"><b></b></div></div></div>';
    }).join('');
  }
  function drawHud() {
    if (!hudDirty) return; hudDirty = false;
    document.body.className = 'mode-' + (state === 'shop' ? 'menu' : state === 'menu' || state === 'over' ? state : 'play') + (paused ? ' paused' : '') + (watch ? ' watch' : '');
    if (state === 'menu') return;
    tanks.forEach(function (t, i) { const e = el('tk' + i); if (!e) return; e.className = 'tk' + (t.alive ? '' : ' dead') + (i === cur && state !== 'over' ? ' cur' : ''); e.querySelector('.hp b').style.width = t.hp + '%'; const sp = e.querySelector('.sp b'); sp.style.width = (t.sh ? Math.max(0, t.sh.hp / t.sh.max * 100) : 0) + '%'; if (t.sh) sp.style.background = t.sh.col; });
    const t = tanks[cur]; if (!t) return;
    const mine = state === 'aim' && !locked(t);
    el('ctl').classList.toggle('off', !mine);
    el('v-ang').textContent = (t.a > 90 ? '◄' : '') + String(t.a > 90 ? 180 - t.a : t.a) + (t.a < 90 ? '►' : '');
    el('v-pow').textContent = String(t.p);
    el('w-name').textContent = WEAPONS[t.w].name; el('w-icon').style.backgroundImage = 'url(' + ICON[WEAPONS[t.w].id] + ')'; el('w-ammo').textContent = t.ammo[t.w] === Infinity ? '∞' : 'x' + t.ammo[t.w];
    el('v-fuel').textContent = String(t.pl.fuel); { let me = t.pl; if (NET.on) for (let i = 0; i < players.length; i++) if (players[i].seat === NET.me) me = players[i]; el('info').innerHTML = 'RD ' + round + '/' + opts.rounds + ' <b>$' + fmt(me.money) + '</b>'; }
    el('wind').innerHTML = 'WIND <b>' + (wind < 0 ? '◄ ' : '') + Math.abs(wind) + (wind > 0 ? ' ►' : '') + '</b>';
  }

