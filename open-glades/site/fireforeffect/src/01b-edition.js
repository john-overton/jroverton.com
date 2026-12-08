  // ---------- editions ----------
  // The same files are served at more than one address. /fireforeffectlitefull/ is the whole game; anywhere else on the
  // web it is the free edition, which greys out most of the arsenal and some of the setup. On a developer's own machine
  // the whole game runs unless the address says ?edition=free (or is /fireforeffectlite/).
  const FREE = (function () {
    const p = location.pathname, local = /^(localhost|127\.|192\.168\.|10\.|\[::1\]|$)/.test(location.hostname), q = /[?&]edition=(free|full)\b/.exec(location.search);
    if (/\/fireforeffectlitefull(\/|$)/.test(p)) return false;
    if (local) return q ? q[1] === 'free' : /\/fireforeffectlite(\/|$)/.test(p);
    return true;
  })();
  const EDITION = FREE ? 'free' : 'full', SLOTS = FREE ? 4 : 8;       // SLOTS: how many of the eight colours can be played
  // what the free edition keeps: weapons and kit by id, and for each setup option listed, the values that stay
  const FREE_KIT = ('shell heavy sabot bnuke roller barrage rsalvo scatter disco minigun plasma lance prod sbomb candle tracer guided drone ion air digger hog excav dirt mover evap ' +
    'sh_light sh_med health chute').split(' ');
  const FREE_OPT = { teams: ['off'], fire: ['seq', 'sync'], biome: ['random', 'grass', 'snow', 'moon', 'cheese'], rounds: ['1', '3', '5', '10'], bounty: ['0.5', '1'], cash: ['0', '5000', '10000', '25000'], stipend: ['1000', '2000', '5000', '10000'] };
  const FREE_HIDE = {};
  const FREE_KINDS = 4;                                               // vehicles: the first four in KINDS (Classic, Abrams, Field Gun, Mark I)
  const FIELD_K = FREE ? 0.75 : 1;                                    // the battlefield's width, as a share of the full game's
  function kindCount() { return FREE ? FREE_KINDS : KINDS.length; }   // how many vehicles can be picked, or rolled when one is left to chance                                      // options the free edition does not show at all
  function barred(o) { return FREE && FREE_KIT.indexOf(o.id) < 0; }   // a weapon or piece of kit this edition does not sell
  function optOk(k, v) { return !FREE || !FREE_OPT[k] || FREE_OPT[k].indexOf(v) >= 0; }
  const KEY_OPTS = FREE ? 'ffe-opts-free' : 'ffe-opts', KEY_SETUP = FREE ? 'ffe-setup3-free' : 'ffe-setup3';   // each edition remembers its own setup
