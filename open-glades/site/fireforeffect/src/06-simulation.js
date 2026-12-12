  // ---------- the material simulation ----------
  let tickN = 0, moves = 0, fireN = 0;
  function tick() {
    const dirx = (tickN++ & 1) ? 1 : -1; let mv = 0, fn = 0;
    let top = 0; const end = W * (H - 1); while (top < end && G[top] === 0) top++;   // nothing but air above the highest thing on the field: no need to walk it
    for (let y = H - 2, yTop = (top / W) | 0; y >= yTop; y--) {
      const row = y * W; let x = dirx > 0 ? 0 : W - 1;
      for (let k = 0; k < W; k++, x += dirx) {
        const i = row + x, c = G[i];
        if (c === 0) continue;
        const m = c & 7; if (m === ROCK) continue;
        const b = i + W, cb = G[b], mb = cb & 7;
        if (m === DIRT && FIRM) {                                        // cheese and jello hold; only a stray crumb drops
          if (cb === 0 && x > 0 && x < W - 1 && G[i - 1] === 0 && G[i + 1] === 0) { G[b] = (c & 0x38) | LOOSE; G[i] = 0; mv++; }
        } else if (m === DIRT && !SOFT) {
          if (cb === 0) { if (!cityStreet || y >= cityStreet[x]) { G[b] = (c & 0x38) | LOOSE; G[i] = 0; mv++; } }   // a tower's fabric hangs together: see cityStand
          else if (mb === WATER) { if (rnd() < 0.5) { G[b] = (c & 0x38) | LOOSE; G[i] = cb; } mv++; }
          else if (mb === FIRE) { G[b] = (c & 0x38) | LOOSE; G[i] = cb; mv++; }
        } else if (m === LOOSE || m === DIRT) {                            // on sand and dust everything is loose
          if (cb === 0) { G[b] = c; G[i] = 0; mv++; continue; }
          if (mb === WATER) { if (rnd() < 0.6) { G[b] = c; G[i] = cb; } mv++; continue; }
          if (mb === FIRE) { G[b] = c; G[i] = cb; mv++; continue; }
          let d = rnd() < 0.5 ? 1 : -1, went = false;
          for (let t = 0; t < 2 && !went; t++, d = -d) {
            const nx = x + d; if (nx < 0 || nx >= W) continue;
            const cj = G[b + d], cs = G[i + d];
            if ((cj === 0 || (cj & 7) === WATER) && (cs === 0 || (cs & 7) === WATER)) { G[b + d] = c; G[i] = cj; mv++; went = true; }
          }
          if (!went && !SOFT) {   // at rest: pack down, or turn to mud where it is wet
            const wet = (x > 0 && (G[i - 1] & 7) === WATER) || (x < W - 1 && (G[i + 1] & 7) === WATER) || (y > 0 && (G[i - W] & 7) === WATER);
            G[i] = (c & 0x38) | (wet ? MUD : JELLO && rnd() < 0.45 ? GOO : DIRT);   // a loosened crumb of jello as often as not runs
          }
        } else if (m === MUD) {
          if (cb === 0) { G[b] = c; G[i] = 0; mv++; continue; }
          if (mb === WATER) { if (rnd() < 0.35) { G[b] = c; G[i] = cb; } mv++; continue; }
          if (mb === FIRE) { G[b] = c; G[i] = cb; mv++; continue; }
          if (rnd() < 0.3) {
            let d = rnd() < 0.5 ? 1 : -1, went = false;
            for (let t = 0; t < 2 && !went; t++, d = -d) for (let n = 1; n <= 3; n++) {
              const nx = x + d * n; if (nx < 0 || nx >= W) break;
              const cs = G[i + d * n]; if (cs !== 0 && (cs & 7) !== WATER) break;
              const cj = G[b + d * n];
              if (cj === 0 || (cj & 7) === WATER) { const o = G[i + d]; G[i + d] = c; G[i] = o; mv++; went = true; break; }
            }
          }
        } else if (m === WATER) {
          if (cb === 0) { G[b] = c; G[i] = 0; mv++; continue; }
          let d = rnd() < 0.5 ? 1 : -1, went = false;
          for (let t = 0; t < 2 && !went; t++, d = -d) for (let n = 1; n <= 240; n++) {   // looks a long way along its own level for somewhere lower: a pond finds its level in a second or two
            const nx = x + d * n; if (nx < 0 || nx >= W) break;
            if (G[i + d * n] !== 0) break;
            if (G[b + d * n] === 0) { if (n <= 5) G[b + d * n] = c; else G[i + d * Math.min(n - 1, 36)] = c; G[i] = 0; mv++; went = true; break; }   // down a slope it still runs a few cells a tick; across open, level water it skims up to 36
          }
        } else if (m === GOO) {                                            // runny jello or molten cheese: water's ways, only thick and slow (10b-water.js)
          if (cb === 0) { if (rnd() < 0.75) { G[b] = c; G[i] = 0; } mv++; continue; }
          if (mb === WATER) { if (rnd() < 0.3) { G[b] = c; G[i] = cb; } mv++; continue; }   // heavier than water: sinks through it
          if (!JELLO && y > 0) { const up = G[i - W]; if ((up & 7) === WATER) { if (rnd() < 0.06) { G[i - W] = 0; if (vrnd() < 0.4) steam(x, y - 1); } } else if (up === 0 && vrnd() < 0.0012) gooWisp(x, y); }   // molten cheese boils off water and gives off a little heat
          if (rnd() < (JELLO ? 0.35 : 0.22)) {
            let d = rnd() < 0.5 ? 1 : -1, went = false;
            for (let t = 0; t < 2 && !went; t++, d = -d) for (let n = 1; n <= 3; n++) {
              const nx = x + d * n; if (nx < 0 || nx >= W) break;
              if (G[i + d * n] !== 0) break;
              if (G[b + d * n] === 0) { if (n === 1) G[b + d] = c; else G[i + d] = c; G[i] = 0; mv++; went = true; break; }
            }
          }
        } else if (m === FIRE) {
          fn++;
          if (mb === WATER || (x > 0 && (G[i - 1] & 7) === WATER) || (x < W - 1 && (G[i + 1] & 7) === WATER) || (y > 0 && (G[i - W] & 7) === WATER)) { G[i] = 0; if (vrnd() < 0.3) steam(x, y); continue; }
          let f = c;
          if (rnd() < 0.034) { const left = (c >> 3) - 1; if (left < 0) { G[i] = 0; continue; } f = FIRE | left << 3; G[i] = f; }
          if (cb === 0) { G[b] = f; G[i] = 0; mv++; continue; }
          if (FIRM && rnd() < (JELLO ? 0.12 : 0.05)) melt(i, x);              // napalm runs jello in a moment, and slowly melts cheese
          if (rnd() < 0.03) { if (mb === DIRT || mb === LOOSE) G[b] = mb | SCORCH << 3; else if (mb === MUD) G[b] = DIRT | SCORCH << 3; }   // scorches earth, bakes mud dry
          if (y > 0 && G[i - W] === 0 && vrnd() < 0.02) flame(x, y);
          let d = rnd() < 0.5 ? 1 : -1, went = false;
          for (let t = 0; t < 2 && !went; t++, d = -d) for (let n = 1; n <= 10; n++) {
            const nx = x + d * n; if (nx < 0 || nx >= W) break;
            if (G[i + d * n] !== 0) break;
            if (G[b + d * n] === 0) { if (n <= 3) G[b + d * n] = f; else G[i + d * 3] = f; G[i] = 0; mv++; went = true; break; }
          }
        }
      }
    }
    moves = mv; fireN = fn; return mv;
  }

  // ---------- city lights ----------
  // A lit window is a block of lit cells three wide and four tall. One that has lost any part of itself goes dark, and every other
  // light in that tower blinks out together a couple of times, as if a breaker had tripped. The blink is in the drawing only
  // (cityBld says which tower each column belongs to, blinkT when each tower was last hit, blinkDark which are dark this frame).
  const LIT = DIRT | 5 << 3, GLASS = DIRT | 4 << 3;
  let cityStreet = null, shocks = [], cityOut = 0, outBack = null, hillsDark = [];   // street level by column; nuclear shock fronts still spreading; the blackout (1 out, back on at outBack)
  let litSeen = null, cityBld = null, blinkT = new Float64Array(256).fill(-99), blinkDark = new Uint8Array(256), blinkAny = false;
  function blinkFrame() {                                                 // out for a moment, back, out again, and sometimes a third time
    blinkAny = false; if (!cityBld) return;
    if (cityDarkNow()) { blinkDark.fill(1); blinkAny = true; return; }
    for (let id = 1; id < 256; id++) { const t = time - blinkT[id]; blinkDark[id] = t >= 0 && (t < 0.11 || (t > 0.26 && t < 0.4) || (id % 3 === 0 && t > 0.95 && t < 1.03)) ? 1 : 0; if (blinkDark[id]) blinkAny = true; }
  }
  function cityLights(quiet) {                                            // quiet: at the start, when part-windows at the edges of towers are only tidied away
    if (!litSeen || litSeen.length !== G.length) litSeen = new Uint8Array(G.length); else litSeen.fill(0);
    const st = [];
    for (let i = 0, n = G.length; i < n; i++) {
      const c = G[i];
      if (c === (LOOSE | 5 << 3)) { G[i] = LOOSE | 4 << 3; continue; }      // rubble does not stay lit
      if (c !== LIT || litSeen[i]) continue;
      const cells = []; let x0 = 1e9, x1 = -1, y0 = 1e9, y1 = -1; st.length = 0; st.push(i); litSeen[i] = 1;
      while (st.length && cells.length < 40) {
        const j = st.pop(), x = j % W, y = (j / W) | 0; cells.push(j); if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
        if (x > 0 && G[j - 1] === LIT && !litSeen[j - 1]) { litSeen[j - 1] = 1; st.push(j - 1); } if (x < W - 1 && G[j + 1] === LIT && !litSeen[j + 1]) { litSeen[j + 1] = 1; st.push(j + 1); }
        if (y > 0 && G[j - W] === LIT && !litSeen[j - W]) { litSeen[j - W] = 1; st.push(j - W); } if (y < H - 1 && G[j + W] === LIT && !litSeen[j + W]) { litSeen[j + W] = 1; st.push(j + W); }
      }
      if (!(cells.length === 12 && x1 - x0 === 2 && y1 - y0 === 3)) { for (let k = 0; k < cells.length; k++) G[cells[k]] = GLASS; const id = cityBld ? cityBld[x0] & 255 : 0; if (!quiet && id && time - blinkT[id] > 2.5) blinkT[id] = time + 0.05; }
    }
  }
  // A nuclear burst over the city. Inside the fireball the towers are simply gone (the street stays). Further out the pressure
  // wave guts them as it passes: floors, glass and infill go to dust and only the upright walls are left standing, scorched.
  // And the power fails: every light in the city, near and far, is out until three seconds into the next turn, then stutters back.
  function cityNuke(x, y, r, dur) {
    if (!cityBld || !cityStreet) return;
    const R = Math.round(r * 1.15);
    for (let dx = -R; dx <= R; dx++) {
      const px = x + dx; if (px < 0 || px >= W) continue;
      const h = Math.sqrt(R * R - dx * dx) | 0, y1 = Math.min(cityStreet[px] - 1, y + h);
      for (let py = Math.max(0, y - h); py <= y1; py++) { const i = py * W + px, m = G[i] & 7; if (m === DIRT || m === LOOSE) G[i] = 0; }
    }
    for (let dx = -R; dx <= R; dx++) { const px = x + dx; if (px < 0 || px >= W) continue; blowColumn(px, dx < 0 ? -1 : 1); erodeColumn(px, dx < 0 ? -1 : 1, 1); }   // the wave goes every way, down as well: what is left of a tower under (or over) the fireball loses its glass and is chipped and charred at full strength
    shocks.push({ x: x, r0: r, t: 0, dur: dur * 0.6, last: R });
    cityOut = 1; outBack = null; darkHills();
  }
  // What the wave does to a tower it reaches. First the glass goes, every pane. Then, a few columns behind the front, the fabric
  // round each opening is chipped back and charred: more of it the nearer the burst, and more again each time the city is hit,
  // until walls and floors are eaten through. What then has no way down to the ground falls (cityStand).
  function blowColumn(px, dir) {
    if (!cityBld[px]) return;
    for (let py = 0, y1 = cityStreet[px], n = 0; py < y1; py++) {
      const i = py * W + px, c = G[i]; if (c !== LIT && c !== GLASS) continue;
      G[i] = 0; if (++n % 5 === 0 && smokes.length < 400) puff(px, py, 2 + vrnd() * 3, 1.2 + vrnd() * 1.6, dir * (20 + vrnd() * 36), -3 - vrnd() * 8, vrnd() * 0.12, vrnd() < 0.5 ? '#9a968c' : '#6e6a66');
    }
  }
  function erodeColumn(px, dir, k) {                                      // k: 1 at the fireball's edge, falling to 0 where the wave gives out
    if (px < 1 || px >= W - 1 || !cityBld[px]) return;
    const pGo = 0.1 + 0.3 * k, gone = [];
    for (let py = 1, y1 = cityStreet[px]; py < y1; py++) {
      const i = py * W + px; if ((G[i] & 7) !== DIRT) continue;
      if (G[i - 1] !== 0 && G[i + 1] !== 0 && G[i - W] !== 0 && G[i + W] !== 0) continue;   // only what faces an opening
      const q = rnd(); if (q < pGo) gone.push(i); else if (q < pGo + 0.5) G[i] = DIRT | 7 << 3;
    }
    for (let n = 0; n < gone.length; n++) { G[gone[n]] = 0; if (n % 4 === 0 && smokes.length < 420) puff(px, (gone[n] / W) | 0, 2 + vrnd() * 2.5, 1 + vrnd() * 1.4, dir * (14 + vrnd() * 26), -2 - vrnd() * 7, vrnd() * 0.2, '#8a867c'); }
  }
  function updateShocks() {
    for (let k = shocks.length - 1; k >= 0; k--) {
      const s = shocks[k]; s.t += DT; const q = Math.min(1, s.t / s.dur), ring = s.r0 * (0.6 + 2.8 * q), far = s.r0 * 3.4, lag = 5;
      for (let d = Math.floor(s.last) + 1; d <= ring + (q >= 1 ? lag : 0); d++) {
        if (d <= ring) { if (s.x - d >= 0) blowColumn(s.x - d, -1); if (s.x + d < W) blowColumn(s.x + d, 1); }
        const e = d - lag; if (e > s.r0) { const kk = clamp(1 - (e - s.r0) / (far - s.r0), 0, 1); erodeColumn(s.x - e, -1, kk); erodeColumn(s.x + e, 1, kk); }
      }
      if (ring > s.last) s.last = Math.floor(ring);
      if (q >= 1) shocks.splice(k, 1);
    }
  }
  // A tower stands as long as its walls and floors join up, square on (not corner to corner), all the way down to something solid:
  // the street, or rubble lying on it. Whatever has lost that falls as rubble. So a tower can be holed, hollowed and left as a frame,
  // and comes down a piece at a time as the pieces are cut loose.
  let standSeen = null, standStack = null;
  function cityStand() {
    if (!cityStreet || cityStreet.length !== W) return;
    if (!standSeen || standSeen.length !== G.length) { standSeen = new Uint8Array(G.length); standStack = new Int32Array(G.length); } else standSeen.fill(0);
    let sp = 0;
    for (let x = 0; x < W; x++) for (let y = cityStreet[x] - 1; y >= 0; y--) {   // footings: fabric with something solid under it that is not more fabric
      const i = y * W + x; if ((G[i] & 7) !== DIRT) continue;
      const below = G[i + W], mb = below & 7;
      if (below !== 0 && mb !== WATER && mb !== FIRE && (y + 1 >= cityStreet[x] || mb !== DIRT) && !standSeen[i]) { standSeen[i] = 1; standStack[sp++] = i; }
    }
    while (sp) {
      const j = standStack[--sp], x = j % W, y = (j / W) | 0;
      if (x > 0 && !standSeen[j - 1] && (G[j - 1] & 7) === DIRT && y < cityStreet[x - 1]) { standSeen[j - 1] = 1; standStack[sp++] = j - 1; }
      if (x < W - 1 && !standSeen[j + 1] && (G[j + 1] & 7) === DIRT && y < cityStreet[x + 1]) { standSeen[j + 1] = 1; standStack[sp++] = j + 1; }
      if (y > 0 && !standSeen[j - W] && (G[j - W] & 7) === DIRT) { standSeen[j - W] = 1; standStack[sp++] = j - W; }
      if (y + 1 < cityStreet[x] && !standSeen[j + W] && (G[j + W] & 7) === DIRT) { standSeen[j + W] = 1; standStack[sp++] = j + W; }
    }
    for (let x = 0; x < W; x++) for (let y = cityStreet[x] - 1; y >= 0; y--) { const i = y * W + x, c = G[i]; if ((c & 7) === DIRT && !standSeen[i]) G[i] = (c & 0x38) | LOOSE; }
  }
  function cityDarkNow() {                                                // out; then, coming back: on, off, on, off, on for good
    if (!cityOut) return false;
    if (outBack === null || time < outBack) return true;
    const t = time - outBack; if (t > 0.95) { cityOut = 0; return false; }
    return (t > 0.08 && t < 0.3) || (t > 0.4 && t < 0.62) || (t > 0.7 && t < 0.95);
  }
  function darkHills() {                                                  // the skyline behind with its windows out: a copy of each layer, made the first time it is wanted
    hillsDark = hills.map(function (h) {
      const c = document.createElement('canvas'); c.width = h.c.width; c.height = h.c.height; const g = c.getContext('2d'); g.drawImage(h.c, 0, 0);
      try {
        const im = g.getImageData(0, 0, c.width, c.height), d = new Uint32Array(im.data.buffer); let wall = abgr(shadeHex(h.col, 0.8));
        for (let i = 0; i < d.length; i++) {                              // a lit window is the one warm, bright thing on a cold wall, whatever the hour has tinted it: paint it the colour of the wall beside it
          const v = d[i], rr = v & 255, bb = v >> 16 & 255; if ((v >>> 24) < 200) continue;
          if (rr > 140 && rr - bb > 50) d[i] = wall; else wall = v;
        }
        g.putImageData(im, 0, 0);
      } catch (e) { /* leave the copy as it is */ }
      return { src: h.c, c: c };
    });
  }
