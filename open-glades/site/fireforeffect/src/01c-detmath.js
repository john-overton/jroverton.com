  // ---------- the same sums on every browser ----------
  // Math.sin, cos, atan2, exp, pow and the rest may differ in their last bits from one browser to the next (Chrome, Firefox and
  // Safari each have their own, and every browser on an iPhone is Safari underneath), and a shot played out on two devices has to
  // land on the same pixel on both. DM gives the same answers everywhere because it is made only of + - * / and Math.sqrt, floor,
  // round and abs, which every browser must work out exactly alike (doubles, rounded to nearest): the angle is brought into a
  // small range in fixed steps, then fixed polynomials (fdlibm's, the library most browsers' own Math began from) do the rest.
  // Error about one part in 1e16, far finer than the game can see. Everything the battle itself works out uses DM: where shells
  // fly, what they hit, how tanks, debris, aircraft and shields move. Pictures, the backdrop, sound and the menus keep Math.
  const DM = (function () {
    const abs = Math.abs, sqrt = Math.sqrt, floor = Math.floor, round = Math.round, PI = Math.PI;
    // every power of two a double can hold, 2^-1074 to 2^1023, each made exactly by doubling or halving: P2[k + 1074] = 2^k
    const P2 = new Array(2098); P2[1074] = 1; for (let k = 1075; k < 2098; k++) P2[k] = P2[k - 1] * 2; for (let k = 1073; k >= 0; k--) P2[k] = P2[k + 1] * 0.5;
    // sin and cos: x = n * pi/2 + r, |r| <= pi/4, pi/2 split in three parts of 33 bits so that n * part is exact (for |n| < 2^20,
    // that is |x| up to about 1.6 million; past that the answer is still the same everywhere, only less exact)
    const IPIO2 = 6.36619772367581382433e-01, PIO2_1 = 1.57079632673412561417e+00, PIO2_2 = 6.07710050630396597660e-11, PIO2_3 = 2.02226624871116645580e-21, PIO2_3T = 8.47842766036889956997e-32;
    const S1 = -1.66666666666666324348e-01, S2 = 8.33333333332248946124e-03, S3 = -1.98412698298579493134e-04, S4 = 2.75573137070700676789e-06, S5 = -2.50507602534068634195e-08, S6 = 1.58969099521155010221e-10;
    const C1 = 4.16666666666666019037e-02, C2 = -1.38888888888741095749e-03, C3 = 2.48015872894767294178e-05, C4 = -2.75573143513906633035e-07, C5 = 2.08757232129817482790e-09, C6 = -1.13596475577881948265e-11;
    let rr = 0, rq = 0;                                                    // the last reduction: the small angle and its quarter turn (0..3)
    function reduce(x) {
      if (abs(x) <= 0.7853981633974483) { rr = x; rq = 0; return; }
      const n = round(x * IPIO2); rr = (((x - n * PIO2_1) - n * PIO2_2) - n * PIO2_3) - n * PIO2_3T; rq = n - 4 * floor(n / 4);
    }
    function ksin(x) { const z = x * x, w = z * z, r = S2 + z * (S3 + z * S4) + z * w * (S5 + z * S6); return x + z * x * (S1 + z * r); }
    function kcos(x) { const z = x * x, w = z * z, r = z * (C1 + z * (C2 + z * C3)) + w * w * (C4 + z * (C5 + z * C6)), hz = 0.5 * z, v = 1 - hz; return v + (((1 - v) - hz) + z * r); }
    function sin(x) { if (x !== x || abs(x) === Infinity) return NaN; if (x === 0) return x; reduce(x); return rq === 0 ? ksin(rr) : rq === 1 ? kcos(rr) : rq === 2 ? -ksin(rr) : -kcos(rr); }
    function cos(x) { if (x !== x || abs(x) === Infinity) return NaN; reduce(x); return rq === 0 ? kcos(rr) : rq === 1 ? -ksin(rr) : rq === 2 ? -kcos(rr) : ksin(rr); }
    function tan(x) { if (x !== x || abs(x) === Infinity) return NaN; if (x === 0) return x; reduce(x); const s = ksin(rr), c = kcos(rr); return rq & 1 ? -c / s : s / c; }
    // atan: four fixed points (atan 0.5, 1, 1.5, infinity) and a polynomial for the rest
    const AH = [4.63647609000806093515e-01, 7.85398163397448278999e-01, 9.82793723247329054082e-01, 1.57079632679489655800e+00];
    const AL = [2.26987774529616870924e-17, 3.06161699786838301793e-17, 1.39033110312309984516e-17, 6.12323399573676603587e-17];
    const T0 = 3.33333333333329318027e-01, T1 = -1.99999999998764832476e-01, T2 = 1.42857142725034663711e-01, T3 = -1.11111104054623557880e-01, T4 = 9.09088713343650656196e-02, T5 = -7.69187620504482999495e-02,
      T6 = 6.66107313738753120669e-02, T7 = -5.83357013379057348645e-02, T8 = 4.97687799461593236017e-02, T9 = -3.65315727442169155270e-02, T10 = 1.62858201153657823623e-02;
    function atan(x) {
      if (x !== x) return x;
      const neg = x < 0; let a = abs(x), id = -1;
      if (a >= 7.378697629483821e19) return neg ? -(AH[3] + AL[3]) : AH[3] + AL[3];   // 2^66 and beyond: a quarter turn
      if (a < 0.4375) { if (a < 7.450580596923828e-9) return x; a = x; }
      else if (a < 1.1875) { if (a < 0.6875) { id = 0; a = (2 * a - 1) / (2 + a); } else { id = 1; a = (a - 1) / (a + 1); } }
      else if (a < 2.4375) { id = 2; a = (a - 1.5) / (1 + 1.5 * a); }
      else { id = 3; a = -1 / a; }
      const z = a * a, w = z * z, s1 = z * (T0 + w * (T2 + w * (T4 + w * (T6 + w * (T8 + w * T10))))), s2 = w * (T1 + w * (T3 + w * (T5 + w * (T7 + w * T9))));
      if (id < 0) return a - a * (s1 + s2);
      const r = AH[id] - ((a * (s1 + s2) - AL[id]) - a); return neg ? -r : r;
    }
    const PI_LO = 1.2246467991473531772e-16, PIO2 = PI / 2, PIO4 = PI / 4;
    function atan2(y, x) {
      if (x !== x || y !== y) return NaN;
      if (y === 0) return x > 0 || (x === 0 && 1 / x > 0) ? y : 1 / y > 0 ? PI : -PI;   // the signs of zero, as Math.atan2 has them
      if (x === 0) return y > 0 ? PIO2 : -PIO2;
      if (abs(x) === Infinity) { if (abs(y) === Infinity) return x > 0 ? (y > 0 ? PIO4 : -PIO4) : (y > 0 ? 3 * PIO4 : -3 * PIO4); return x > 0 ? (y > 0 ? 0 : -0) : (y > 0 ? PI : -PI); }
      if (abs(y) === Infinity) return y > 0 ? PIO2 : -PIO2;
      const z = atan(abs(y / x));
      if (x > 0) return y > 0 ? z : -z;
      return y > 0 ? PI - (z - PI_LO) : (z - PI_LO) - PI;
    }
    function asin(x) { return x === 0 ? x : atan2(x, sqrt((1 - x) * (1 + x))); }   // |x| > 1 gives NaN through the square root
    function acos(x) { return atan2(sqrt((1 - x) * (1 + x)), x); }
    // exp: x = k ln2 + r, |r| <= ln2 / 2, a rational function for e^r, then times 2^k from the table
    const LN2HI = 6.93147180369123816490e-01, LN2LO = 1.90821492927058770002e-10, ILN2 = 1.44269504088896338700e+00;
    const P1 = 1.66666666666666019037e-01, P2a = -2.77777777770155933842e-03, P3 = 6.61375632143793436117e-05, P4 = -1.65339022054652515390e-06, P5 = 4.13813679705723846039e-08;
    function exp(x) {
      if (x !== x) return x; if (x > 709.782712893384) return Infinity; if (x < -745.1332191019412) return 0;
      if (abs(x) < 3.725290298461914e-9) return 1 + x;
      const k = round(x * ILN2), hi = x - k * LN2HI, lo = k * LN2LO, r = hi - lo, t = r * r, c = r - t * (P1 + t * (P2a + t * (P3 + t * (P4 + t * P5)))), y = 1 - ((lo - (r * c) / (2 - c)) - hi);
      return k > 1023 ? (y * 2) * P2[2097] : k < -1074 ? (y * P2[0]) * 0.5 : y * P2[k + 1074];
    }
    // log: x = 2^k * m, sqrt(1/2) < m <= sqrt(2) (k found in the table), then a polynomial in s = (m - 1) / (m + 1)
    const L1 = 6.666666666666735130e-01, L2 = 3.999999999940941908e-01, L3 = 2.857142874366239149e-01, L4 = 2.222219843214978396e-01, L5 = 1.818357216161805012e-01, L6 = 1.531383769920937332e-01, L7 = 1.479819860511658591e-01;
    function log(x) {
      if (!(x > 0)) return x === 0 ? -Infinity : NaN;
      if (x === Infinity) return x;
      let lo = 0, hi = 2097; if (x >= 1 && x < 2) lo = hi = 1074; else if (x >= 2.3283064365386963e-10 && x < 4294967296) { lo = 1042; hi = 1105; }   // 2^-32 to 2^32: six steps, not eleven
      while (lo < hi) { const m = (lo + hi + 1) >> 1; if (P2[m] <= x) lo = m; else hi = m - 1; }
      let k = lo - 1074, f = x / P2[lo]; if (f > 1.4142135623730951) { f *= 0.5; k++; } f -= 1;   // all exact
      if (f === 0) return k * LN2HI + k * LN2LO;
      const s = f / (2 + f), z = s * s, w = z * z, R = z * (L1 + w * (L3 + w * (L5 + w * L7))) + w * (L2 + w * (L4 + w * L6)), hf = 0.5 * f * f;
      return k * LN2HI - ((hf - (s * (hf + R) + k * LN2LO)) - f);
    }
    function whole(b, e) { let r = 1; for (;;) { if (e % 2 === 1) r *= b; e = floor(e / 2); if (e === 0) return r; b *= b; } }   // b^e, e a whole number > 0
    // pow: whole exponents by repeated squaring (exact where the answer fits), a half by the square root, the rest as exp(y log x)
    function pow(x, y) {
      if (y === 0) return 1;
      if (x !== x || y !== y) return NaN;
      if (y === 1) return x;
      if (floor(y) === y && abs(y) < 9007199254740992) {
        const r = whole(x, abs(y)); if (y > 0) return r;
        return r !== 0 && abs(r) !== Infinity ? 1 / r : whole(1 / x, -y);  // a negative power: one over the positive one, unless that one is out of range
      }
      if (abs(y) === Infinity) { const a = abs(x); return a === 1 ? NaN : (a > 1) === (y > 0) ? Infinity : 0; }
      if (x === 0 || x === -Infinity) return y > 0 ? (x === 0 ? 0 : Infinity) : (x === 0 ? Infinity : 0);   // (odd whole powers of -0 and -Infinity were above)
      if (x === Infinity) return y > 0 ? Infinity : 0;
      if (x < 0) return NaN;
      if (y === 0.5) return sqrt(x);
      return exp(y * log(x));
    }
    function hypot(a, b) {
      a = abs(a); b = abs(b); if (a === Infinity || b === Infinity) return Infinity; if (a !== a || b !== b) return NaN;
      const m = a > b ? a : b; if (m === 0) return 0;
      if (m > 1e150 || m < 1e-150) { const p = a / m, q = b / m; return m * sqrt(p * p + q * q); }   // far out: scaled, so the squares neither overflow nor vanish
      return sqrt(a * a + b * b);
    }
    return { sin: sin, cos: cos, tan: tan, atan: atan, atan2: atan2, asin: asin, acos: acos, exp: exp, log: log, pow: pow, hypot: hypot };
  })();
