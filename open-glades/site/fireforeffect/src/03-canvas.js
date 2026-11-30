  // ---------- canvas and layout ----------
  const cv = document.getElementById('ffe-canvas'), fgx = cv.getContext('2d'), bgc = document.getElementById('ffe-bg'), bgx = bgc.getContext('2d');
  let cx = fgx;                                                           // what is being drawn on: the field, or (inside inBg) the backdrop behind it
  const ZB = 1.5;                                                         // the frame the field is drawn in is this many screens each way; see the camera
  let SW = 0, SH = 0;                                                     // a screenful, in game pixels
  const tcv = document.createElement('canvas'), tctx = tcv.getContext('2d');
  let S = 1, VW = 0, VH = 0, DPR = 1, img = null, buf = null, lum = null, lumUsed = false;
  let sky = null, hills = [], clouds = [];
  let camX = 0, camY = 0, camXi = 0, camYi = 0, shake = 0;

  let laidW = 0, laidH = 0;                                               // the window as it was when last laid out
  // Phones do not always say when the window has changed (coming back from another app, the bars sliding, a turn of the screen that
  // reports its size late), and a layout made for the wrong size leaves everything drawn too small. So every frame checks.
  function layoutCheck() { if (window.innerWidth !== laidW || window.innerHeight !== laidH || (window.devicePixelRatio || 1) !== DPR) layout(); }
  function layout() {
    DPR = window.devicePixelRatio || 1; laidW = window.innerWidth; laidH = window.innerHeight;
    const devW = Math.max(1, Math.round(window.innerWidth * DPR)), devH = Math.max(1, Math.round(window.innerHeight * DPR));
    S = Math.max(1, Math.round(devW / 680));          // whole device pixels per game pixel, about 680 across
    SW = Math.ceil(devW / S); SH = Math.ceil(devH / S); VW = Math.ceil(SW * ZB); VH = Math.ceil(SH * ZB);
    cv.width = VW; cv.height = VH; cv.style.width = (VW * S / DPR) + 'px'; cv.style.height = (VH * S / DPR) + 'px';
    bgc.width = SW; bgc.height = SH; bgc.style.width = (SW * S / DPR) + 'px'; bgc.style.height = (SH * S / DPR) + 'px'; bgx.imageSmoothingEnabled = false;
    tcv.width = VW; tcv.height = VH; img = tctx.createImageData(VW, VH); buf = new Uint32Array(img.data.buffer); lum = new Uint8Array(VW * VH); lumUsed = false;
    cx.imageSmoothingEnabled = false;
    document.documentElement.style.setProperty('--hud', clamp(window.innerWidth / 640, 1, 2).toFixed(3));   // the HUD grows with the screen: up to double on a desktop, as much as fits on a phone
    inBg(buildBackdrop); snapCam();
  }
  // the backdrop is laid out for a screenful and drawn on its own canvas: for as long as fn runs, VW, VH, cx and the camera mean the backdrop's
  function inBg(fn) {
    const a = VW, b = VH, x0 = camX, y0 = camY; camX = vx + (a / zEff - SW) / 2; camY = vy + b / zEff - SH; VW = SW; VH = SH; cx = bgx;
    try { fn(); } finally { VW = a; VH = b; camX = x0; camY = y0; cx = fgx; }
  }

