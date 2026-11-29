  // ---------- camera ----------
  function camTarget() {
    let fx = W / 2, fy = null;
    if (balls.length) { fx = balls[0].x; fy = balls[0].y; } else if (shots.length) { fx = shots[0].x; fy = shots[0].y; } else if (strikes.length) fx = strikes[0].x; else if (planes.length) fx = planes[0].x; else if (cur >= 0 && tanks[cur] && state !== 'menu') fx = tanks[cur].x;
    const tx = VW >= W ? -((VW - W) >> 1) : clamp(fx - VW / 2, 0, W - VW);
    const base = H - VH; let ty = base;
    if (fy !== null && fy < base + VH * 0.25) ty = Math.max(fy - VH * 0.25, -260);
    return [tx, Math.min(ty, base)];
  }
  function snapCam() { const t = camTarget(); camX = t[0]; camY = t[1]; }
  function followCam() { const t = camTarget(); camX += (t[0] - camX) * 0.1; camY += (t[1] - camY) * (t[1] < camY ? 0.25 : 0.06); }

