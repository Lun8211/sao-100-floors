// 濕木雨林的植物：板根巨木、榕樹、紅樹、水椰，以及蕨、芋、蘆葦、睡蓮與垂苔。
// 樹幹走樹皮材質，所有葉片共用一張圖集（assets/flora.webp，2048×1024，4×2 格）與一個 Batch，整片林子只多兩次繪製。
// 每種植物都有四級精細度與陰影代身；葉片法線朝外圓整，遠看是一團有體積的樹冠，不是一疊紙片。
// ai_assisted: true，human_reviewed: false。
import * as THREE from 'three';

const TAU = Math.PI * 2, V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v)), mixv = (a, b, t) => a + (b - a) * t;
export function dice(seed) { return () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

/** 圖集裡的位置，單位為像素 [x0, y0, x1, y1]，左上角為原點 */
const R4 = i => [(i % 4) * 512 + 6, (i >> 2) * 512 + 6, (i % 4) * 512 + 506, (i >> 2) * 512 + 506];
export const ART = { big: R4(0), small: R4(1), frond: [1144, 6, 1452, 508], moss: [1540, 2, 2044, 500], mossA: [1540, 2, 1790, 500], mossB: [1790, 2, 2044, 500], vines: [[1536, 4, 1594, 378], [1630, 4, 1688, 472], [1724, 4, 1778, 398], [1784, 4, 1838, 482], [1850, 4, 1902, 446], [1912, 4, 1976, 464]], pads: R4(4), pad: [10, 528, 304, 826], padS: [296, 540, 492, 728], padR: [258, 722, 500, 966], lotus: [186, 678, 352, 848], taro: R4(5), heart: [694, 518, 888, 746], reed: [1030, 520, 1526, 1022], fringe: [1530, 512, 1796, 990], fringeS: [1546, 512, 1760, 800], net: [1802, 514, 2036, 1022] };

/** 葉片幾何的收集桶：格式與 batch.js 的靜物一致，多一個 aFree（離固定端的程度） */
export class Leaves {
  constructor() { this.p = []; this.n = []; this.u = []; this.c = []; this.f = []; this.i = []; }
  get tris() { return this.i.length / 3; }
  vert(x, y, z, nx, ny, nz, u, v, r, g, b, f) { const l = Math.hypot(nx, ny, nz) || 1; this.p.push(x, y, z); this.n.push(nx / l * 127, ny / l * 127, nz / l * 127, 0); this.u.push(u, v); this.c.push(Math.min(255, r * 255), Math.min(255, g * 255), Math.min(255, b * 255), 255); this.f.push(f); return this.f.length - 1; }
  /** 一塊 a×b 格的葉片。at(s, t) 回傳位置，s 為橫向 0–1、t 為由根部到尖端 0–1；nor 為法線函式或固定向量；tint(s, t) 為明暗 */
  sheet(rect, a, b, at, { nor = null, color = [1, 1, 1], tint = () => 1, free = (s, t) => t, flip = false } = {}) {
    const [x0, y0, x1, y1] = rect, o = this.f.length, P = [], e = V3(), g = V3(), N = V3();
    for (let j = 0; j <= b; j++) for (let i = 0; i <= a; i++) P.push(V3(...at(i / a, j / b)));
    for (let j = 0; j <= b; j++) for (let i = 0; i <= a; i++) {
      const s = i / a, t = j / b, q = P[j * (a + 1) + i]; if (typeof nor === 'function') N.set(...nor(q, s, t)); else if (nor) N.set(...nor); else { const l = P[j * (a + 1) + Math.max(0, i - 1)], r = P[j * (a + 1) + Math.min(a, i + 1)], d = P[Math.max(0, j - 1) * (a + 1) + i], w = P[Math.min(b, j + 1) * (a + 1) + i]; N.crossVectors(e.subVectors(r, l), g.subVectors(w, d)).normalize(); if (N.y < 0) N.negate(); }
      const k = tint(s, t), u = (flip ? mixv(x1, x0, s) : mixv(x0, x1, s)) / 2048, v = 1 - mixv(y1, y0, t) / 1024; this.vert(q.x, q.y, q.z, N.x, N.y, N.z, u, v, color[0] * k, color[1] * k, color[2] * k, free(s, t));
      if (i < a && j < b) { const m = o + j * (a + 1) + i, w = m + a + 1; this.i.push(m, m + 1, w, m + 1, w + 1, w); }
    } return this;
  }
  geometry() { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(this.p), 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(this.n), 4, true)); g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(this.u), 2)); g.setAttribute('color', new THREE.BufferAttribute(new Uint8Array(this.c), 4, true)); g.setAttribute('aFree', new THREE.BufferAttribute(new Float32Array(this.f), 1)); g.setIndex(new THREE.BufferAttribute(new Uint32Array(this.i), 1)); g.computeBoundingSphere(); return g; }
}

/** 樹皮幾何的收集桶：管狀枝幹，uv 以公尺計（樹皮貼圖 2 公尺一循環） */
class Wood {
  constructor() { this.p = []; this.n = []; this.u = []; this.c = []; this.i = []; }
  /** 沿 path(t) 掃出 rad 邊形；radius(t, a) 為半徑，shade(t, a) 為明暗 */
  tube(path, radius, rad, seg, { shade = () => 1, color = [1, 1, 1], cap = false, t0 = 0, t1 = 1 } = {}) {
    const o = this.p.length / 3, C = [], T = V3(), S = V3(), B = V3(), up = V3(), q = V3(); for (let j = 0; j <= seg; j++) C.push(V3(...path(mixv(t0, t1, j / seg)))); let len = 0; const wrap = Math.max(1, Math.round(TAU * radius((t0 + t1) / 2, 0) / 2)); T.subVectors(C[1], C[0]).normalize(); up.set(Math.abs(T.y) > .9 ? 1 : 0, Math.abs(T.y) > .9 ? 0 : 1, 0);
    for (let j = 0; j <= seg; j++) {
      T.subVectors(C[Math.min(seg, j + 1)], C[Math.max(0, j - 1)]).normalize(); S.crossVectors(T, up).normalize(); B.crossVectors(S, T).normalize(); up.copy(B); if (j) len += C[j].distanceTo(C[j - 1]); const t = mixv(t0, t1, j / seg);
      for (let i = 0; i <= rad; i++) { const a = i / rad * TAU, r = radius(t, a), x = Math.cos(a), y = Math.sin(a), e = .03, dr = (radius(t, a + e) - radius(t, a - e)) / (2 * e); q.copy(C[j]).addScaledVector(S, x * r).addScaledVector(B, y * r); this.p.push(q.x, q.y, q.z); const nx = r * x + dr * y, ny = r * y - dr * x, d2 = .02, slope = (radius(Math.min(1, t + d2), a) - radius(Math.max(0, t - d2), a)) / (2 * d2 * Math.max(.1, C[0].distanceTo(C[seg]))) * (t1 - t0); const l = Math.hypot(nx, ny) || 1; q.set(0, 0, 0).addScaledVector(S, nx / l).addScaledVector(B, ny / l).addScaledVector(T, -slope).normalize(); this.n.push(q.x * 127, q.y * 127, q.z * 127, 0); this.u.push(i / rad * wrap, len / 2); const k = shade(t, a) * 255; this.c.push(Math.min(255, color[0] * k), Math.min(255, color[1] * k), Math.min(255, color[2] * k), 255); }
      if (j < seg) for (let i = 0; i < rad; i++) { const a = o + j * (rad + 1) + i, b = a + rad + 1; this.i.push(a, a + 1, b, a + 1, b + 1, b); }
    }
    if (cap) { const c = this.p.length / 3, e = C[seg]; this.p.push(e.x, e.y, e.z); T.subVectors(e, C[seg - 1]).normalize(); this.n.push(T.x * 127, T.y * 127, T.z * 127, 0); this.u.push(.5, len / 2); this.c.push(color[0] * 200, color[1] * 200, color[2] * 200, 255); for (let i = 0; i < rad; i++) this.i.push(o + seg * (rad + 1) + i, o + seg * (rad + 1) + i + 1, c); } return this;
  }
  geometry() { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(this.p), 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(this.n), 4, true)); g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(this.u), 2)); g.setAttribute('color', new THREE.BufferAttribute(new Uint8Array(this.c), 4, true)); g.setIndex(new THREE.BufferAttribute(new Uint32Array(this.i), 1)); g.computeBoundingSphere(); return g; }
}
export const wood = () => new Wood();
const spline = pts => { const c = new THREE.CatmullRomCurve3(pts.map(p => V3(...p))), v = V3(); return t => { c.getPoint(clamp(t), v); return [v.x, v.y, v.z]; }; };
export { spline };

/** 一團樹冠：在橢球面上鋪葉叢卡片。q 為精細度 0 近、1 遠、2 天邊、3 陰影 */
function puff(L, r, c, R, H, core, q, art, tone) {
  const n = [30, 13, 5, 7][q], size = R * [.78, 1.08, 1.62, 1.5][q], cells = q === 0 ? 2 : 1, N = V3(), S = V3(), U = V3(), O = V3();
  for (let i = 0; i < n; i++) {
    const y = 1 - (i + .5) / n * 1.62, a = i * 2.39996 + r() * .5, k = Math.sqrt(Math.max(0, 1 - y * y)), rr = .74 + r() * .22; N.set(Math.cos(a) * k, y * .9 + .16, Math.sin(a) * k).normalize(); O.set(c[0] + Math.cos(a) * k * R * rr, c[1] + y * H * rr, c[2] + Math.sin(a) * k * R * rr);
    U.set(r() - .5, r() - .5, r() - .5).addScaledVector(N, -U.dot(N)).normalize(); S.crossVectors(U, N); U.crossVectors(N, S); const sz = size * (.78 + r() * .44) * .5, dome = sz * .34, dark = clamp(.5 + .5 * y + .1) * .62 + .38, side = clamp((O.y - core[1]) / core[2] * .5 + .5) * .34 + .66, v = tone * dark * side * (.88 + r() * .24), warm = r() * .12, col = [v * (1 + warm), v, v * (1 - warm * 1.4)], fx = r() > .5;
    L.sheet(ART[art], cells, cells, (s, t) => { const x = (s - .5) * 2, z = (t - .5) * 2, h = -(x * x + z * z) * dome * .5 + dome * .3; return [O.x + (S.x * x + U.x * z) * sz + N.x * h, O.y + (S.y * x + U.y * z) * sz + N.y * h, O.z + (S.z * x + U.z * z) * sz + N.z * h]; }, { flip: fx, color: col, free: () => .5 + (1 - k) * .1 + rr * .2, nor: p => { const nx = (p.x - c[0]) / R, ny = (p.y - c[1]) / H, nz = (p.z - c[2]) / R; return [nx * .8 + N.x * .5 + (p.x - core[0]) * .02, ny * .8 + N.y * .5 + .42, nz * .8 + N.z * .5 + (p.z - core[3]) * .02]; } });
  }
}
/** 垂苔與藤：由枝條掛下來的一片，a 為朝向 */
function drape(L, x, y, z, w, h, a, art, tone, q, flip) { const c = Math.cos(a), s = Math.sin(a); L.sheet(ART[art], 1, q ? 1 : 3, (u, t) => { const k = 1 - t, b = Math.sin(k * 2.2) * .12 * w; return [x + c * (u - .5) * w - s * b, y - k * h, z + s * (u - .5) * w + c * b]; }, { flip, color: [tone, tone * 1.02, tone * .9], nor: [-s * .5, .8, c * .5], tint: (u, t) => .72 + .34 * (1 - t), free: (u, t) => (1 - t) * h * .42 }); }
/** 一片彎曲的羽葉：由 o 往 a 方向伸出，先上揚再下垂 */
export function frond(L, o, a, len, w, rise, droop, tone, seg = 6, fold = .25, col = null) { const c = Math.cos(a), s = Math.sin(a); L.sheet(ART.frond, seg > 2 ? 2 : 1, seg, (u, t) => { const x = (u - .5) * 2, r = len * (t - droop * .22 * t * t), y = len * (rise * t - droop * t * t) + Math.abs(x) * w * fold; return [o[0] + c * r - s * x * w, o[1] + y, o[2] + s * r + c * x * w]; }, { color: col || [tone, tone, tone * .92], nor: (p, u) => [c * .25 - s * (u - .5) * .5, 1, s * .25 + c * (u - .5) * .5], tint: (u, t) => .62 + .42 * t, free: (u, t) => t * t * len * .3 }); }

// ── 樹：build(q) 產生一級精細度。四級共用同一組亂數，換級時輪廓才不會跳 ──
const LOD = [{ rad: 18, seg: 24, br: 6, bs: 6 }, { rad: 8, seg: 9, br: 4, bs: 3 }, { rad: 5, seg: 4, br: 3, bs: 2 }, { rad: 6, seg: 5, br: 3, bs: 2 }];
const BARKS = [[.92, .84, .74], [.78, .74, .64], [1.02, .9, .76], [.7, .66, .6]];

/** 板根巨木：根部像翅膀一樣張開，樹身在高處才分枝；枝上掛滿垂苔 */
function giant(seed, { H = 22, r0 = .72, spread = 7.5, lobes = 6, flare = 2.4, puffs = 9, art = 'small', moss = 9, flat = .55, R = 3.4 } = {}) {
  return q => { const r = dice(seed), W = new Wood(), L = new Leaves(), D = LOD[q], bx = (r() - .5) * 2.6, bz = (r() - .5) * 2.6, ph = r() * 6, tone = BARKS[seed % 4], ridge = Array.from({ length: lobes }, (_, i) => [i / lobes * TAU + (r() - .5) * .5 + ph, .65 + r() * .7, .8 + r() * .5]);
    const path = t => { const y = -1 + (H + 1) * t, k = clamp(y / H); return [bx * k ** 1.7 + Math.sin(k * 5 + ph) * .22 * k, y, bz * k ** 1.7 + Math.cos(k * 4.3 + ph) * .2 * k]; };
    const lobe = a => { let m = 0; for (const [c, w] of ridge) { const d = Math.abs(((a - c + Math.PI * 9) % TAU) - Math.PI); m = Math.max(m, w * Math.max(0, 1 - (d * 1.55) ** 1.3)); } return m; };
    const rad = (t, a) => { const y = -1 + (H + 1) * t, base = r0 * (1 - .52 * clamp(y / H)) , f = Math.exp(-Math.max(0, y + .4) / 1.45); return base * (1 + f * .5 + f * f * lobe(a) * flare * 1.15 + Math.exp(-Math.max(0, y) / 4) * lobe(a) * .26 + Math.sin(a * 3 + y * .8 + ph) * .035); };
    W.tube(path, rad, D.rad, D.seg, { color: tone, shade: (t, a) => { const y = -1 + (H + 1) * t, f = Math.exp(-Math.max(0, y) / 1.8); return (.72 + .28 * clamp(y / 3)) * (1 - f * .34 * (1 - Math.min(1, lobe(a) * 1.5))) * (1 - .22 * clamp((y - H * .6) / (H * .4))); } });
    const crowns = [], top = path(1); for (let i = 0; i < puffs; i++) { const u = i / puffs, a = u * TAU * 1.618 * 2 + r() * .5, y = H * (.6 + .38 * r()), l = i === 0 ? 0 : spread * (.46 + .54 * r()), at = path(clamp((y + 1) / (H + 1))), e = i === 0 ? [top[0], H + 1.1, top[2]] : [at[0] + Math.cos(a) * l, y + 1 + l * .26 + r() * 1.3, at[2] + Math.sin(a) * l]; if (i) W.tube(spline([[at[0], y - 1.1, at[2]], [at[0] + Math.cos(a) * l * .42, y + .25, at[2] + Math.sin(a) * l * .42], [e[0], e[1] - .5, e[2]]]), t => r0 * .36 * (1 - t * .76), D.br, D.bs, { color: tone, shade: t => .72 - t * .2 }); crowns.push([e, R * (.8 + r() * .5)]); }
    const lo = Math.min(...crowns.map(c => c[0][1])), hi = Math.max(...crowns.map(c => c[0][1])), core = [top[0], (lo + hi) / 2, (hi - lo) / 2 + 2, top[2]]; for (const [e, s] of crowns) puff(L, dice(seed * 31 + Math.round(e[0] * 97)), e, s, s * flat, core, q, art, .96);
    if (q < 2) for (let i = 0; i < moss; i++) { const c = crowns[i % crowns.length], a = r() * TAU, d = c[1] * (.3 + r() * .55), h = 2.4 + r() * 3.8; drape(L, c[0][0] + Math.cos(a) * d, c[0][1] - c[1] * flat * .5, c[0][2] + Math.sin(a) * d, 1.5 + r() * 1.5, h, r() * 3.14, r() > .5 ? 'mossA' : 'mossB', .8 + r() * .3, q, r() > .5); }
    if (q < 1) for (let i = 0; i < 2; i++) { const y = 3.4 + r() * H * .34, at = path((y + 1) / (H + 1)), a0 = r() * 6; for (let k = 0; k < 7; k++) frond(L, [at[0] + Math.cos(a0) * r0 * .7, y, at[2] + Math.sin(a0) * r0 * .7], a0 + (k - 3) * .5, .9 + r() * .4, .17, .7, .9, .92, 3); } // 樹身上的鳥巢蕨
    return [W, L]; };
}
/** 榕樹：矮而寬，主幹由好幾股絞在一起，橫枝垂下的氣根落地又成了新的支柱 */
function banyan(seed, { H = 11, r0 = .62, spread = 7.6, puffs = 11, R = 3.3, drops = 13 } = {}) {
  return q => { const r = dice(seed), W = new Wood(), L = new Leaves(), D = LOD[q], tone = BARKS[(seed + 1) % 4], strands = q === 0 ? 6 : q === 1 ? 4 : 2, crowns = [], r2 = dice(seed + 500); // 各級股數不同，另用一組亂數，樹冠位置才不會跟著變
    for (let i = 0; i < strands; i++) { const a = i / strands * TAU + r2(), o = .52 + r2() * .25, tw = 1.1 + r2() * .7, ph = r2() * 6; W.tube(t => { const y = -1 + (H * .52 + 1) * t, k = clamp(y / (H * .52)), aa = a + k * tw, d = o * (1.65 - k * 1.1) + .9 * Math.exp(-Math.max(0, y + .2) / .8); return [Math.cos(aa) * d, y, Math.sin(aa) * d]; }, (t, b) => r0 * (.8 - t * .3) * (1 + .1 * Math.sin(b * 3 + ph + t * 9)), Math.max(4, D.rad >> 1), Math.max(3, D.seg >> 1), { color: tone, shade: t => .66 + .34 * t }); }
    for (let i = 0; i < puffs; i++) { const a = i / puffs * TAU * 1.618 * 3 + r() * .4, l = i < 2 ? i * 1.4 : spread * (.42 + .58 * r()), y = H * (.72 + .28 * r()) - l * .12, e = [Math.cos(a) * l, y, Math.sin(a) * l], b = [Math.cos(a) * .4, H * .46, Math.sin(a) * .4]; W.tube(spline([b, [Math.cos(a) * l * .5, H * .62, Math.sin(a) * l * .5], [e[0], e[1] - .4, e[2]]]), t => r0 * .5 * (1 - t * .72), D.br, D.bs, { color: tone, shade: t => .7 - t * .15 }); crowns.push([e, R * (.78 + r() * .46)]); }
    const core = [0, H * .84, H * .2 + 1.4, 0]; for (const [e, s] of crowns) puff(L, dice(seed * 17 + Math.round(e[2] * 89)), e, s, s * .58, core, q, 'big', .92);
    if (q !== 2) for (let i = 0; i < drops; i++) { const c = crowns[2 + i % (puffs - 2)], x = c[0][0] * (.45 + r() * .6), z = c[0][2] * (.45 + r() * .6), y = c[0][1] - 1, th = .03 + r() ** 3 * .13, g = th > .06 || r() > .55 ? -1 : 1.2 + r() * 2.4, s1 = (r() - .5) * .5, s2 = (r() - .5) * .5; if (q && th < .055) continue; W.tube(spline([[x, y, z], [x + s1, y * .6, z + s2], [x + s1 * .4, g, z + s2 * .4]]), t => th * (1 + (g < 0 ? Math.max(0, t - .8) * 6 : -t * .6)), q ? 3 : 5, q ? 2 : 7, { color: [.86, .78, .66], shade: t => .85 - t * .2 }); }
    if (q < 2) for (let i = 0; i < 6; i++) { const c = crowns[(i * 3 + 1) % puffs], a = r() * TAU, d = c[1] * .7; drape(L, c[0][0] + Math.cos(a) * d, c[0][1] - c[1] * .24, c[0][2] + Math.sin(a) * d, 1.4 + r(), 1.8 + r() * 2.2, r() * 3.14, r() > .5 ? 'mossA' : 'mossB', .9, q, r() > .5); }
    return [W, L]; };
}
/** 紅樹：小樹，一圈拱起的支柱根踩在淺水裡 */
function mangrove(seed, { H = 6.4, r0 = .2, spread = 2.6, puffs = 7, R = 1.75, legs = 11 } = {}) {
  return q => { const r = dice(seed), W = new Wood(), L = new Leaves(), D = LOD[q], tone = BARKS[(seed + 2) % 4], bx = (r() - .5) * 1.6, bz = (r() - .5) * 1.6, crowns = [], Y0 = 1.7, r2 = dice(seed + 500);
    W.tube(t => { const y = Y0 - .6 + (H - Y0 + .6) * t; return [bx * t * t + Math.sin(t * 5) * .1, y, bz * t * t]; }, t => r0 * (1.15 - t * .7), Math.max(4, D.br), Math.max(3, D.seg >> 2), { color: tone });
    if (q !== 2) for (let i = 0; i < (q ? 7 : legs); i++) { const a = i * 2.4 + r2() * .5, l = 1 + r2() * 1.5, y = Y0 + (r2() - .45) * 1.5, x = Math.cos(a), z = Math.sin(a), fork = r2() > .55 && !q; W.tube(spline([[x * .05, y, z * .05], [x * l * .55, y + .14, z * l * .55], [x * l * .94, y * .35, z * l * .94], [x * l * 1.05, -1.2, z * l * 1.05]]), t => r0 * (.42 - t * .16), q ? 3 : 5, q ? 3 : 8, { color: tone, shade: t => .9 - t * .3 }); if (fork) W.tube(spline([[x * l * .7, y * .8, z * l * .7], [x * l * 1.2, y * .6, z * l * 1.2 + .2], [x * l * 1.45, -1.1, z * l * 1.4 + .3]]), t => r0 * .24, 4, 6, { color: tone, shade: () => .7 }); }
    for (let i = 0; i < puffs; i++) { const a = i * 2.4 + r(), l = i ? spread * (.35 + r() * .6) : 0, y = H * (.74 + r() * .3), k = clamp((y - Y0) / (H - Y0)), at = [bx * k * k, bz * k * k], e = [at[0] + Math.cos(a) * l, y + .35, at[1] + Math.sin(a) * l]; if (i && q < 2) W.tube(spline([[at[0], y - 1, at[1]], [at[0] + Math.cos(a) * l * .5, y - .3, at[1] + Math.sin(a) * l * .5], e]), t => r0 * .4 * (1 - t * .7), 4, q ? 2 : 4, { color: tone, shade: () => .7 }); crowns.push([e, R * (.75 + r() * .5)]); }
    const core = [bx * .7, H * .9, H * .2 + .8, bz * .7]; for (const [e, s] of crowns) puff(L, dice(seed * 13 + Math.round(e[0] * 113)), e, s, s * .74, core, q, 'big', 1); return [W, L]; };
}
/** 水椰：斜著長的棕櫚，樹頂一圈長羽葉 */
function palm(seed, { H = 7.5, n = 15, len = 3.3 } = {}) {
  return q => { const r = dice(seed), W = new Wood(), L = new Leaves(), a0 = r() * TAU, lean = 1 + r() * 1.8, path = t => { const y = -1 + (H + 1) * t, k = clamp(y / H); return [Math.cos(a0) * lean * k ** 1.5, y, Math.sin(a0) * lean * k ** 1.5]; }, top = path(1);
    W.tube(path, (t, a) => { const y = -1 + (H + 1) * t; return (.17 + .16 * Math.exp(-Math.max(0, y) / .7) + (q ? 0 : .012 * (((y * 5.5) % 1 + 1) % 1)) + .08 * Math.exp(-(((t - .97) / .05) ** 2))) * (1 - t * .2); }, q ? 5 : 10, q ? 5 : 26, { color: [.94, .86, .74], shade: t => .8 + .2 * t });
    const m = [n, n - 2, 9, 8][q]; for (let i = 0; i < m; i++) { const a = i * 2.39996 + r() * .3, k = i / m, l = len * (.8 + r() * .34); frond(L, [top[0], top[1] + .1, top[2]], a, l, l * [.18, .2, .26, .24][q], 1.02 - k * 1.05, .62 + k * .42, .86 + r() * .24 - k * .2, [6, 3, 2, 2][q], .3, k > .86 ? [1.15, .92, .5] : null); } return [W, L]; };
}

/** 一種樹 → 可交給 B.place（樹皮）與 F.put（葉）的四級幾何 */
function species(build, o = {}) {
  const g = [0, 1, 2, 3].map(build), bark = g.map(([w]) => w.geometry()), leaf = g.map(([, l]) => l.geometry()), s = bark[3]; return { bark: { parts: [{ key: 'bark', hi: bark[0], mid: null, lo: bark[1], far: bark[2] }], shade: { p: Array.from(s.attributes.position.array), i: Array.from(s.index.array) } }, leaf: { hi: leaf[0], lo: leaf[1], far: leaf[2], shade: leaf[3] }, r: 1, ...o };
}

/** 地被與水生植物：回傳 {hi, lo, far, shade} */
function clump(build, { shade = true } = {}) { const g = [0, 1, 2].map(q => { const L = new Leaves(); build(L, dice(9), q); return L.geometry(); }); return { hi: g[0], lo: g[1], far: g[2], shade: shade ? g[1] : null }; }

export function createFlora() {
  const T = {
    cypress: [11, 24, 37].map((s, i) => species(giant(s, { H: [19, 24, 15][i], r0: [.62, .82, .5][i], spread: [6.4, 7.8, 5][i], puffs: [9, 11, 7][i], R: [3.1, 3.7, 2.6][i], flare: [2.3, 2.7, 2.1][i], moss: 11 }), { r: [1.25, 1.7, 1][i] })),
    giant: [52, 65].map((s, i) => species(giant(s, { H: [30, 34][i], r0: [1.05, 1.25][i], spread: [10, 11.5][i], puffs: 13, R: [4.6, 5.2][i], flare: 2.9, lobes: 7, art: 'big', moss: 12, flat: .46 }), { r: [2.1, 2.5][i] })),
    banyan: [73, 88].map((s, i) => species(banyan(s, { H: [11, 13.5][i], spread: [7.4, 9][i], puffs: [11, 13][i] }), { r: 1.5 })),
    mangrove: [91, 104, 117].map((s, i) => species(mangrove(s, { H: [6.2, 7.6, 5][i], R: [1.8, 2.1, 1.5][i] }), { r: .9 })),
    palm: [121, 134, 147].map((s, i) => species(palm(s, { H: [7.4, 9.6, 5.2][i], len: [3.3, 3.7, 2.9][i] }), { r: .35 })),
  };
  const P = {
    fern: clump((L, r, q) => { const n = [11, 7, 5][q]; for (let i = 0; i < n; i++) { const a = i * 2.4 + r() * .4; frond(L, [Math.cos(a) * .05, .02, Math.sin(a) * .05], a, .95 + r() * .5, .19, 1.02 - r() * .3, .95, .9 + r() * .2, [5, 2, 1][q], .3); } }, { shade: false }),
    /** 姑婆芋：葉柄撐起心形大葉，葉尖下垂 */
    taro: clump((L, r, q) => { const n = [9, 7, 4][q]; for (let i = 0; i < n; i++) { const a = i * 2.4 + r() * .6, h = .55 + r() * .75, d = .18 + r() * .5, x = Math.cos(a) * d, z = Math.sin(a) * d, c = Math.cos(a), s = Math.sin(a), l = .5 + r() * .34, w = l * .42, tone = .84 + r() * .3, dip = .35 + r() * .5; // 葉：由柄端往外垂
        L.sheet(ART.heart, q ? 1 : 2, q > 1 ? 1 : 3, (u, t) => { const k = t - .22, e = (u - .5) * 2, y = h - k * l * dip * (1 + k) + Math.abs(e) * .05; return [x + c * k * l - s * e * w, y, z + s * k * l + c * e * w]; }, { color: [tone, tone, tone * .9], nor: (p, u) => [c * .35 - s * (u - .5) * .6, 1, s * .35 + c * (u - .5) * .6], tint: (u, t) => .8 + .24 * t, free: (u, t) => .25 + t * .3 });
        if (q < 2) L.sheet([768, 840, 776, 1016], 1, q ? 1 : 3, (u, t) => { const e = (u - .5) * .035, b = Math.sin(t * 1.5) * .1; return [x * t ** 1.5 - s * e, h * t + .01, z * t ** 1.5 + c * e + b * 0]; }, { color: [.95, .95, .8], nor: [c, .5, s], free: (u, t) => t * .22 }); } }),
    /** 蘆葦與香蒲：三片交叉 */
    reed: clump((L, r, q) => { const n = [4, 2, 1][q]; for (let i = 0; i < n; i++) { const a = i / n * Math.PI + .3, c = Math.cos(a), s = Math.sin(a), h = 1.7 + r() * .5, o = (r() - .5) * .3; L.sheet(ART.reed, 1, q ? 1 : 2, (u, t) => { const e = (u - .5) * 1.5; return [c * e - s * o, t * h, s * e + c * o]; }, { flip: i % 2 === 1, nor: [-s * .4, .85, c * .4], tint: (u, t) => .5 + .55 * t, free: (u, t) => t * t * .8 }); } }, { shade: false }),
    /** 睡蓮：每片葉子各自浮在水上，偶有一朵花 */
    pads: [0, 1, 2].map(k => clump((L, r, q) => { for (let i = 0; i < 8 + k * 2; i++) { const a = i * 2.4 + k * 1.3 + r() * .5, d = .24 + .34 * Math.sqrt(i) * (1 + r() * .25), w = .2 + r() * .24, x = Math.cos(a) * d, z = Math.sin(a) * d, y = .012 + i * .0026, art = ['pad', 'padS', 'padR'][Math.floor(r() * 3)], ro = r() * TAU, c = Math.cos(ro) * w, s = Math.sin(ro) * w, tone = .84 + r() * .3; if (q === 2 && i % 2) continue; L.sheet(ART[art], q ? 1 : 2, q ? 1 : 2, (u, t) => { const e = (u - .5) * 2, f = (t - .5) * 2; return [x + c * e - s * f, y + (e * e + f * f) * .012, z + s * e + c * f]; }, { color: [tone, tone, tone * .92], nor: [0, 1, 0], free: () => .02 }); } }, { shade: false })),
  };
  return { trees: T, plants: P };
}
