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

