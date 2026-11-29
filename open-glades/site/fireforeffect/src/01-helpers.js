  // ---------- helpers ----------
  function rngOf(seed) { let a = seed >>> 0; return function () { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const rnd = Math.random;
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function abgr(hex, a) { const n = parseInt(hex.slice(1), 16); return (((a === undefined ? 255 : a) << 24) | ((n & 255) << 16) | (n & 0xff00) | (n >> 16)) >>> 0; }
  function store(k, v) { try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch (e) { /* private mode */ } return null; }
  function solid(c) { const m = c & 7; return m === DIRT || m === LOOSE || m === MUD || m === ROCK; }
  function cell(x, y) { return (x < 0 || x >= W || y >= H) ? ROCK : y < 0 ? AIR : G[y * W + x]; }

