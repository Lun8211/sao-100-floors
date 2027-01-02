// dmath.js — 到处算出来都一样的数学函式、乱数、噪音（2026-12-26 从 layout.js 拆出来：迷宮島的图纸 labplan.js 也要用，又不能回头引用 layout.js——两支互相引用，另外那条线载程式会一直等）
const DM_F64 = new Float64Array(1), DM_U32 = new Uint32Array(DM_F64.buffer);
const DM_HI = new Uint8Array(new Uint16Array([1]).buffer)[0] === 1 ? 1 : 0;   // 高 32 位在哪一格（几乎都是小端 → 1）
const pow2i = (k) => { DM_F64[0] = 0; DM_U32[DM_HI] = (k + 1023) << 20; return DM_F64[0]; };   // 2^k（k 在 -1022..1023）
const PIO2_1 = 1.57079632673412561417e+00, PIO2_1T = 6.07710050650619224932e-11, INV_PIO2 = 6.36619772367581382433e-01;
const kSin = (x) => { const z = x * x; return x + x * z * (-1.66666666666666324348e-01 + z * (8.33333333332248946124e-03 + z * (-1.98412698298579493134e-04 + z * (2.75573137070700676789e-06 + z * (-2.50507602534068634195e-08 + z * 1.58969099521155010221e-10))))); };
const kCos = (x) => { const z = x * x; return 1 - 0.5 * z + z * z * (4.16666666666666019037e-02 + z * (-1.38888888888741095749e-03 + z * (2.48015872894767294178e-05 + z * (-2.75573143513906633035e-07 + z * (2.08757232129817482790e-09 + z * -1.13596475577881948265e-11))))); };
let RY = 0; const reduce = (x) => { const n = Math.round(x * INV_PIO2); RY = (x - n * PIO2_1) - n * PIO2_1T; return ((n % 4) + 4) % 4; };   // 回第几象限，剩下的角度放 RY（一天要叫几百万次，不要每次造一个阵列）   // |x| < 1e5 够准
export const dsin = (x) => { const q = reduce(x), y = RY; return q === 0 ? kSin(y) : q === 1 ? kCos(y) : q === 2 ? -kSin(y) : -kCos(y); };
export const dcos = (x) => { const q = reduce(x), y = RY; return q === 0 ? kCos(y) : q === 1 ? -kSin(y) : q === 2 ? -kCos(y) : kSin(y); };
const AT_HI = [4.63647609000806093515e-01, 7.85398163397448278999e-01, 9.82793723247329054082e-01, 1.57079632679489655800e+00];
const AT_LO = [2.26987774529616870924e-17, 3.06161699786838301793e-17, 1.39033110312309984516e-17, 6.12323399573676603587e-17];
const AT = [3.33333333333329318027e-01, -1.99999999998764832476e-01, 1.42857142725034663711e-01, -1.11111104054623557880e-01, 9.09088713343650656196e-02,
  -7.69187620504482999495e-02, 6.66107313738753120669e-02, -5.83357013379057348645e-02, 4.97687799461593236017e-02, -3.65315727442169155270e-02, 1.62858201153657823623e-02];
function datan(v) {
  const sg = v < 0 ? -1 : 1; let x = Math.abs(v), id;
  if (x > 7.37869762948382064640e+19) return sg * (AT_HI[3] + AT_LO[3]);
  if (x < 0.4375) { if (x < 7.450580596923828e-9) return v; id = -1; }
  else if (x < 0.6875) { id = 0; x = (2 * x - 1) / (2 + x); }
  else if (x < 1.1875) { id = 1; x = (x - 1) / (x + 1); }
  else if (x < 2.4375) { id = 2; x = (x - 1.5) / (1 + 1.5 * x); }
  else { id = 3; x = -1 / x; }
  const z = x * x, w = z * z;
  const s1 = z * (AT[0] + w * (AT[2] + w * (AT[4] + w * (AT[6] + w * (AT[8] + w * AT[10])))));
  const s2 = w * (AT[1] + w * (AT[3] + w * (AT[5] + w * (AT[7] + w * AT[9]))));
  if (id < 0) return sg * (x - x * (s1 + s2));
  return sg * (AT_HI[id] - ((x * (s1 + s2) - AT_LO[id]) - x));
}
const DM_PI = 3.1415926535897931160e+00, DM_PI_LO = 1.2246467991473531772e-16;
export function datan2(y, x) {
  if (x === 0) return y > 0 ? DM_PI / 2 : y < 0 ? -DM_PI / 2 : 0;
  if (y === 0) return x > 0 ? 0 : DM_PI;
  const a = datan(Math.abs(y / x));
  if (x > 0) return y > 0 ? a : -a;
  return y > 0 ? DM_PI - (a - DM_PI_LO) : -(DM_PI - (a - DM_PI_LO));
}
export const dhypot = (x, y) => Math.sqrt(x * x + y * y);
const LN2_HI = 6.93147180369123816490e-01, LN2_LO = 1.90821492927058770002e-10;
export function dlog(x) {   // x > 0
  DM_F64[0] = x; let k = (DM_U32[DM_HI] >>> 20) - 1023;
  let m = x / pow2i(k);                              // 1 ≤ m < 2（不处理次正规数）
  if (m > 1.4142135623730951) { m *= 0.5; k++; }      // m 落在 [√2/2, √2)
  const f = m - 1, s = f / (2 + f), z = s * s, w = z * z, hfsq = 0.5 * f * f;
  const R = z * (6.666666666666735130e-01 + w * (2.857142874366239149e-01 + w * (1.818357216161805012e-01 + w * 1.479819860511658591e-01)))
    + w * (3.999999999940941908e-01 + w * (2.222219843214978396e-01 + w * 1.531383769920937332e-01));
  return k * LN2_HI - ((hfsq - (s * (hfsq + R) + k * LN2_LO)) - f);
}
export function dexp(x) {
  if (x > 709) return Infinity;
  if (x < -745) return 0;
  const k = Math.round(x / 6.93147180559945286227e-01), hi = x - k * LN2_HI, lo = k * LN2_LO, r = hi - lo, t = r * r;
  const c = r - t * (1.66666666666666019037e-01 + t * (-2.77777777770155933842e-03 + t * (6.61375632143793436117e-05 + t * (-1.65339022054652515390e-06 + t * 4.13813679705723846039e-08))));
  const y = 1 - ((lo - (r * c) / (2 - c)) - hi);
  return k < -1021 ? y * pow2i(k + 1000) * pow2i(-1000) : y * pow2i(k);
}
export const dpow = (x, p) => (x <= 0 ? (x === 0 && p > 0 ? 0 : x === 0 ? 1 : NaN) : dexp(p * dlog(x)));

// ---------- 随机数与噪声 ----------
export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function hash2(ix, iz, seed) {
  let h = (Math.imul(ix, 374761393) + Math.imul(iz, 668265263) + Math.imul(seed, 982451653)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}
const fade = (t) => t * t * (3 - 2 * t);
export function noise2(x, z, seed = 1) {
  const ix = Math.floor(x), iz = Math.floor(z);
  const fx = x - ix, fz = z - iz;
  const a = hash2(ix, iz, seed), b = hash2(ix + 1, iz, seed);
  const c = hash2(ix, iz + 1, seed), d = hash2(ix + 1, iz + 1, seed);
  const u = fade(fx), v = fade(fz);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
export function fbm(x, z, seed = 1, oct = 4) {
  let s = 0, amp = 0.5, f = 1, norm = 0;
  for (let i = 0; i < oct; i++) { s += amp * noise2(x * f, z * f, seed + i * 17); norm += amp; f *= 2; amp *= 0.5; }
  return s / norm; // 0..1
}
// 山脊噪声：一条条尖尖的岩脊（0..1）
export function ridged(x, z, seed = 1, oct = 4) {
  let s = 0, amp = 0.5, f = 1, norm = 0;
  for (let i = 0; i < oct; i++) { const n = 1 - Math.abs(2 * noise2(x * f, z * f, seed + i * 31) - 1); s += amp * n * n; norm += amp; f *= 2.1; amp *= 0.5; }
  return s / norm;
}
export const smoothstep = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
