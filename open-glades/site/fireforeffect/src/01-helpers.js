  // ---------- helpers ----------
  function rngOf(seed) { let a = seed >>> 0; return function () { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  // Two dice. rnd is the shared one: every number the battle itself draws (terrain, tanks, shells, debris, water, mines, timers)
  // comes from it, and its whole state is one 32-bit number (rngS) that a shot's start snapshot carries, so every device plays a
  // shot out alike. vrnd is this device's own, for looks only (sparks, smoke, sayings, the camera's shake): how many of those
  // a device makes may depend on its screen and frame rate, so they must never take numbers from rnd.
  let rngS = (Math.random() * 4294967296) | 0;                          // offline: seeded here, once
  function rnd() { const a = rngS = (rngS + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }
  const vrnd = Math.random;
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function abgr(hex, a) { const n = parseInt(hex.slice(1), 16); return (((a === undefined ? 255 : a) << 24) | ((n & 255) << 16) | (n & 0xff00) | (n >> 16)) >>> 0; }
  function store(k, v) { try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch (e) { /* private mode */ } return null; }
  function solid(c) { const m = c & 7; return m === DIRT || m === LOOSE || m === MUD || m === ROCK; }
  function cell(x, y) { return (x < 0 || x >= W || y >= H) ? ROCK : y < 0 ? AIR : G[y * W + x]; }
  // A picture that asks again when it does not arrive (a dropped connection, or a server that says "too many requests"):
  // after a second, then two, four... up to seven times. ART counts them, so the loading card can wait for all of them.
  const ART = { asked: 0, got: 0, lost: 0 };
  function artImg(src) {
    const im = new Image(); let n = 0; ART.asked++;
    im.onload = function () { ART.got++; im.onload = im.onerror = null; };
    im.onerror = function () {
      if (n >= 7) { im.gaveUp = true; ART.lost++; im.onload = im.onerror = null; return; }
      n++; setTimeout(function () { im.src = src + '?r=' + n; }, Math.min(20000, 500 * Math.pow(2, n)) + Math.random() * 400);
    };
    im.src = src; return im;
  }
  function artIn(im) { return im.complete && (im.naturalWidth > 0 || !!im.gaveUp || !im.onerror); }   // arrived, or given up on: not merely "between tries"
