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
