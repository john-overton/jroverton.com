  // ---------- fast forward: only while no human tank is left alive ----------
  const FAST = [1, 2, 5, 10];
  let fast = FAST.indexOf(+store('ffe-fast')) > 0 ? +store('ffe-fast') : 1, watch = false;
  function watching() { return !NET.on && (state === 'aim' || state === 'flight' || state === 'settle') && tanks.length > 0 && !tanks.some(function (t) { return t.alive && !t.cpu; }); }
  function setFast(v) { fast = v; store('ffe-fast', String(v)); hudDirty = true; drawFast(); snd('ui'); }
  function drawFast() { el('btn-fast').textContent = fast > 1 ? '\u25BA\u25BA ' + fast + '\u00D7' : '\u25BA\u25BA SPEED UP 10\u00D7'; el('btn-fast2').textContent = 'WATCH SPEED ' + fast + '\u00D7'; }
  el('btn-fast').addEventListener('click', function () { setFast(FAST[(FAST.indexOf(fast) + 3) % FAST.length]); });
  el('btn-fast2').addEventListener('click', function () { setFast(FAST[(FAST.indexOf(fast) + 1) % FAST.length]); });
  drawFast();

