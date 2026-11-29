  // ---------- sound and effects ----------
  const AU = window.FFEAudio || null;
  function snd(name, arg) { if (AU) AU.sfx(name, arg); }
  let smokes = [], lights = [];
  // an ember: cools from white through yellow and red, bounces once or twice off the ground
  function ember(x, y, vx, vy, life, g) { if (sparks.length < 900) sparks.push({ x: x, y: y, vx: vx, vy: vy, life: life, max: life, hot: true, g: g === undefined ? 1 : g }); }
  function smoke(x, y, r, life, vx, vy, wait, hot) { if (smokes.length < 440) smokes.push({ x: x, y: y, vx: vx || 0, vy: vy || 0, r: r, life: life, max: life, wait: wait || 0, hot: !!hot }); }
  function light(x, y, r, dur, k) { lights.push({ x: x, y: y, r: r, t: 0, dur: dur, k: k || 1 }); }
  function flame(x, y) { if (rnd() < 0.7) ember(x + 0.5, y - 1, (rnd() - 0.5) * 12, -14 - rnd() * 22, 0.25 + rnd() * 0.45, -0.12); else smoke(x, y - 2, 1.5 + rnd() * 1.5, 0.8 + rnd() * 0.8, 0, -8); }
  function steam(x, y) { sparks.push({ x: x, y: y, vx: (rnd() - 0.5) * 14, vy: -18 - rnd() * 20, life: 0.5 + rnd() * 0.5, col: '#e8f4ff', g: -0.05 }); if (rnd() < 0.2) snd('steam'); }
  let beams = [], bullets = [], discoN = 0, mines = [], strikes = [], planes = [], cones = [], balls = [], salvo = null;
  function puff(x, y, r, life, vx, vy, wait, col) { smoke(x, y, r, life, vx, vy, wait); if (smokes.length) smokes[smokes.length - 1].col = col; }
  const HEAT = ['#5a4660', '#d8483e', '#ff9a3c', '#ffe27a', '#ffffff'];

