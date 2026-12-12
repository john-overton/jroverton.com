  // ---------- camera ----------
  // The field is drawn into a frame half as big again as the screen each way (VW by VH game pixels), which the page then scales: the
  // view proper is the window vx, vy of VW / zEff by VH / zEff. At zoom ZB the window is exactly a screenful, pixel for pixel; below
  // it the camera has pulled back, as far as the whole frame; above it the player has zoomed in. The backdrop is a separate canvas
  // behind, always a screenful, that slides with the window.
  // zoom is what the player has set (wheel, pinch); zEff is where the camera is now. It pulls back by itself to keep every shell in
  // the air and every place one came down in view, and goes to each tank that is destroyed while it blows.
  // The player can move the window too (right-drag, two fingers). While they do, and for half a second after, the camera leaves it
  // alone; once a shell is in the air it then goes back to following. A new turn hands the camera back as well.
  let zoom = ZB, zEff = ZB, vx = 0, vy = 0, camOX = 0, camOY = 0, camHold = false, camManT = -1e9, camBusy = false;
  let hits = [], deathFocus = null;                                       // where shells have come down this turn (x, y, x, y...); the tank being seen off
  const ZOOM_MAX = 6, CAM_WAIT = 500;
  function camLimits(z) { const xmin = VW >= W ? -((VW - W) >> 1) : 0; return { xmin: xmin, xmax: VW >= W ? xmin : W - VW, ymin: Math.min(-260, H - VH), vw: VW / z, vh: VH / z }; }
  function camTarget() {                                                  // where the window should be: its left, its top, and the zoom
    let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9, n = 0, z = zoom;
    const add = function (x, y) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; n++; };
    if (deathFocus && (deathFocus.t > 0 || cooks.length)) add(deathFocus.x, deathFocus.y);
    else if (state === 'flight' || state === 'settle') {
      for (let i = 0; i < balls.length; i++) add(balls[i].x, balls[i].y);
      for (let i = 0; i < shots.length; i++) add(clamp(shots[i].x, 0, W), Math.max(shots[i].y, -200));
      for (let i = 0; i < strikes.length; i++) add(strikes[i].x, groundAt(strikes[i].x));
      for (let i = 0; i < planes.length; i++) add(planes[i].x, planes[i].y);
      for (let i = 0; i < hits.length; i += 2) add(hits[i], hits[i + 1]);
      if (vol && state === 'flight') { add(20, H - 60); add(W - 20, H - 60); }   // a volley: the whole field, not one shell of many (08b-volley.js)
    }
    const one = n < 2;
    if (!n) { if (cur >= 0 && tanks[cur] && state !== 'menu') add(scrMarkX(tanks[cur]), zoom > ZB ? tanks[cur].y - 20 : H); else add(W / 2, H); }   // (scrMarkX: one in smoke that may not be seen here, its cloud)
    else if (!one) z = clamp(Math.min(VW / (x1 - x0 + 150), VH / ((y1 - y0) / 0.6 + 60)), 1, zoom);   // pull back until they all fit, with room to spare
    const L = camLimits(z), tx = clamp((x0 + x1) / 2 - L.vw / 2, L.xmin, L.xmax + VW - L.vw), base = H - L.vh;
    let ty = base; if (y0 < base + L.vh * 0.25) ty = Math.max(y0 - L.vh * (zoom > ZB && one ? 0.4 : 0.25), L.ymin);
    return [tx, Math.min(ty, base), z];
  }
  function syncCam() {                                                    // from the window to the frame that is drawn, and the scale and slide that show the window
    zoom = clamp(zoom, 1, ZOOM_MAX); zEff = clamp(zEff, 1, ZOOM_MAX); const L = camLimits(zEff);
    vx = clamp(vx, L.xmin, L.xmax + VW - L.vw); vy = clamp(vy, L.ymin, H - L.vh);
    camX = clamp(vx - (VW - L.vw) / 2, L.xmin, L.xmax); camY = clamp(vy - (VH - L.vh) / 2, L.ymin, H - VH);
    camOX = vx - camX; camOY = vy - camY;
    const k = pxK(), tf = 'translate(' + (-camOX * k).toFixed(2) + 'px,' + (-camOY * k).toFixed(2) + 'px) scale(' + (zEff / ZB).toFixed(4) + ')';
    if (tf !== syncCam.last) { cv.style.transform = tf; bgc.style.transform = zEff > ZB ? 'scale(' + (zEff / ZB).toFixed(4) + ')' : ''; syncCam.last = tf; }
  }
  function pxK() { return S / DPR * zEff / ZB; }                         // page pixels to one game pixel, as the field is shown now
  function snapCam() { camHold = false; const t = camTarget(); zEff = t[2]; vx = t[0]; vy = t[1]; syncCam(); }
  function followCam() {
    if (camBusy) camManT = performance.now();
    if (deathFocus && deathFocus.t > 0) deathFocus.t -= DT;
    if (camHold && (shots.length || balls.length) && performance.now() - camManT > CAM_WAIT) camHold = false;   // a shell is up and the player has let go: follow it again
    if (!camHold) {
      const t = camTarget(), k = state === 'flight' && !deathFocus ? 0.08 : 0.045;   // keeps up with a shell; takes its time going anywhere else
      const cx0 = vx + VW / zEff / 2, cy0 = vy + VH / zEff / 2, cx1 = t[0] + VW / t[2] / 2, cy1 = t[1] + VH / t[2] / 2;   // ease the middle of the view, not its corner, so a change of zoom does not swing it sideways
      zEff += (t[2] - zEff) * 0.05; const nx = cx0 + (cx1 - cx0) * k, ny = cy0 + (cy1 - cy0) * (cy1 < cy0 ? Math.max(k, 0.2) : k * 0.7);
      vx = nx - VW / zEff / 2; vy = ny - VH / zEff / 2;
    }
    syncCam();
  }
  // the player's hand on the camera. dx, dy: a drag in page pixels. f: zoom by this factor about the page point px, py
  function camMove(dx, dy, f, px, py) {
    if (state === 'menu' || state === 'over' || ((state === 'shop' || state === 'util') && !mini)) return;   // the shop tucked away (mini): look round the new field
    camHold = true; camManT = performance.now();
    if (f && f !== 1) { const k0 = pxK(), wx = vx + px / k0, wy = vy + py / k0; zoom = zEff = clamp(zEff * f, 1, ZOOM_MAX); const k1 = pxK(); vx = wx - px / k1; vy = wy - py / k1; }
    const k = pxK(); vx -= dx / k; vy -= dy / k; syncCam();
  }
  function camReset() { zoom = ZB; snapCam(); }
