// bugbody.js — 湖面掠翅蟲（Lakeglide Skimmer，Lv.78）的身体：翅膀张开约两米半的大蜻蜓，全部用程式捏，没有模型档（2026-12-25）
//   样子照 floors/floor-061/boss.md 的守层 Boss「漣漪蜻王」缩小（掠翅蟲就是它孵出来的）：深青色甲壳、白花岗岩一样的斑纹、翅脉泛湖水的青光、占去大半个头的复眼、钳子一样的嘴、尾巴末端一根刺
//   · 身体一整块网格＋21 根骨头，只画一次；甲壳的颜色、斑纹、细坑都在显卡里照「没动作时的位置」算，贴多近都不会糊
//   · 翅膀另外一块：翅脉也是算的；拍得快的时候画几片淡淡的残影（跟相机拍快动作一样），不会一格一格跳
//   · 座标：头朝 +Z、左边是 +X、上面是 +Y；原点在胸口正中间；单位是米（头到尾约 1.75）
import * as THREE from 'three';

const { PI, sin, cos, abs, min, max, sign, floor, sqrt, exp } = Math, TAU = PI * 2, NL = String.fromCharCode(10), V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const clamp = (x, a = 0, b = 1) => min(b, max(a, x)), mix = (a, b, t) => a + (b - a) * t, ss = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); }, spow = (v, e) => sign(v) * abs(v) ** e, hump = (x, c, w) => exp(-(((x - c) / w) ** 2));
// 一排数字当曲线（间隔一样，平滑地穿过每一个）
export const curve = (a) => (t) => { const x = clamp(t) * (a.length - 1), i = min(a.length - 2, floor(x)), f = x - i, p = a[max(0, i - 1)], q = a[i], r = a[i + 1], s = a[min(a.length - 1, i + 2)]; return q + 0.5 * f * (r - p + f * (2 * p - 5 * q + 4 * r - s + f * (3 * (q - r) + s - p))); };

// ───────── 骨头：名字、接在谁身上、在哪 ─────────
const AB = [-0.205, -0.345, -0.605, -0.865, -1.075];   // 肚子五节骨头从哪里开始
const LEG = [   // 左边三条腿：胯、膝、踝、脚尖（飞着的时候收在身体底下，像一只篮子）
  [[0.052, -0.145, 0.178], [0.150, -0.205, 0.275], [0.088, -0.335, 0.262], [0.060, -0.395, 0.290]],
  [[0.068, -0.160, 0.108], [0.208, -0.222, 0.135], [0.118, -0.398, 0.105], [0.084, -0.470, 0.128]],
  [[0.074, -0.152, 0.036], [0.232, -0.220, -0.075], [0.128, -0.420, -0.160], [0.090, -0.498, -0.158]],
];
const HB = -0.034, BONES = [['胸', -1, [0, 0, 0]], ['头', 0, [0, 0, 0.285 + HB]], ['左颚', 1, [0.060, -0.100, 0.440 + HB]], ['右颚', 1, [-0.060, -0.100, 0.440 + HB]], ...AB.map((z, i) => ['腹' + i, i ? 3 + i : 0, [0, 0, z]])];
for (const sd of [1, -1]) for (let k = 0; k < 3; k++) { const n = (sd > 0 ? '左' : '右') + (k + 1), i = BONES.length; BONES.push([n + '胯', 0, [LEG[k][0][0] * sd, LEG[k][0][1], LEG[k][0][2]]], [n + '膝', i, [LEG[k][1][0] * sd, LEG[k][1][1], LEG[k][1][2]]]); }
export const BONE = Object.fromEntries(BONES.map((b, i) => [b[0], i]));

// ───────── 身体的网格 ─────────
// 每一点带四个数字：哪一种（0 胸甲 1 肚子 2 头壳 3 腿 4 眼睛 5 角、颚、爪 6 关节 7 花岗岩甲片）、s、t、凹下去的地方多暗
export const FORMS = {
  cute: { ec: [0.096, 0.030, 0.392], er: [0.102, 0.110, 0.116], ez: -0.24, brow: [0.05, 0.86, 1.05], cheek: 0, jaw: 1, thick: 1, horn: 0, thorn: 1, face: 0, leg: 1 },
  fierce: { ec: [0.082, 0.038, 0.376], er: [0.088, 0.082, 0.132], ez: 0.10, brow: [-0.26, 0.60, 0.62], cheek: 1, jaw: 1.42, thick: 1.22, horn: 1, thorn: 1.45, face: 0.030, leg: 1.18 },
};
// 捏模型的工具：管子、刺、圆球、甲片、左右各一次；done()＝算好法线变成网格
export function sculptor(lo = false) {
  const P = [], A = [], SI = [], SW = [], G = [], I = []; let grp = 0, M = 1, OZ = 0; const Q = (n) => max(5, Math.round(lo ? n * 0.62 : n));   // M＝-1：右半边（左右相反）；Q＝手机上切少一点
  const v = (p, part, s, t, ao, b) => { const [i, j, w] = Array.isArray(b) ? b : [b, b, 0]; P.push(p[0] * M, p[1], p[2] + OZ); A.push(part, s, t, ao); SI.push(i, j, 0, 0); SW.push(1 - w, w, 0, 0); G.push(grp); return G.length - 1; };
  // 一片格子变成三角形；ref(i)＝第 i 排的中心：离中心远的那一面朝外（flip＝反过来，朝里）
  const skin = (g, ref, flip = false) => {
    const T = []; let sum = 0; const q = (i, k) => P[i * 3 + k];
    for (let i = 0; i + 1 < g.length; i++) for (let j = 0; j + 1 < g[i].length; j++) {
      const a = g[i][j], b = g[i][j + 1], c = g[i + 1][j + 1], d = g[i + 1][j], o = ref(i); T.push(a, b, c, a, c, d);
      const u = [0, 1, 2].map((k) => q(c, k) - q(a, k)), w = [0, 1, 2].map((k) => q(d, k) - q(b, k)), m = [0, 1, 2].map((k) => (q(a, k) + q(b, k) + q(c, k) + q(d, k)) / 4 - o[k]);
      sum += (u[1] * w[2] - u[2] * w[1]) * m[0] + (u[2] * w[0] - u[0] * w[2]) * m[1] + (u[0] * w[1] - u[1] * w[0]) * m[2];
    }
    if (sum < 0 !== flip) for (let k = 0; k < T.length; k += 3) { const h = T[k + 1]; T[k + 1] = T[k + 2]; T[k + 2] = h; } for (const i of T) I.push(i);
  };
  // 弯弯的管子：pts＝中间走过的点；r(t)＝多粗；flat＝上下压扁；wave(θ, t)＝一圈里哪里鼓起来
  const tube = (pts, r, nr, seg, part, o = {}) => {
    grp++; nr = Q(nr); seg = Q(seg); const c = new THREE.CatmullRomCurve3(pts.map((p) => V(...p)), false, 'centripetal'), up = V(...(o.up || [0, 1, 0])), T = V(), X = V(), Y = V(), C = V(), g = [], cs = [];
    for (let i = 0; i <= nr; i++) {
      const t = i / nr; c.getPoint(t, C); c.getTangent(t, T); X.crossVectors(up, T).normalize(); Y.crossVectors(T, X); const R = r(t), F = o.flat || 1, n = 2 / (o.n || 2), row = [];
      for (let j = 0; j <= seg; j++) { const th = (j / seg) * TAU, w = o.wave ? o.wave(th, t) : 1, x = spow(cos(th), n) * R * w, y = spow(sin(th), n) * R * F * w; row.push(v([C.x + X.x * x + Y.x * y, C.y + X.y * x + Y.y * y, C.z + X.z * x + Y.z * y], part, o.s ? o.s(t) : t, j / seg, o.ao ? o.ao(t) : 1, typeof o.b === 'function' ? o.b(t, C) : o.b || 0)); }
      g.push(row); cs.push([C.x * M, C.y, C.z + OZ]);
    }
    skin(g, (i) => cs[i]);
  };
  const spike = (p, d, len, r, part, b, bend = [0, 0, 0], seg = 7) => { const q = V(...d).normalize().multiplyScalar(len); tube([[p[0] - q.x * 0.12, p[1] - q.y * 0.12, p[2] - q.z * 0.12], [p[0] + q.x * 0.45 + bend[0] * 0.3, p[1] + q.y * 0.45 + bend[1] * 0.3, p[2] + q.z * 0.45 + bend[2] * 0.3], [p[0] + q.x + bend[0], p[1] + q.y + bend[1], p[2] + q.z + bend[2]]], (t) => r * (1 - t) ** 0.8 + 0.0004, 5, seg, part, { b, up: abs(d[1]) > 0.8 ? [0, 0, 1] : [0, 1, 0], ao: (t) => 0.55 + 0.45 * ss(0, 0.35, t) }); };
  // 圆球压扁拉长：st(方向)＝那一点的 s、t
  const blob = (C, R, part, o = {}) => {
    grp++; const nu = Q(o.nu || 16), nv = Q(o.nv || 24), e = new THREE.Euler(...(o.rot || [0, 0, 0])), d = V(), g = [];
    for (let i = 0; i <= nu; i++) { const row = [], a = (i / nu) * PI; for (let j = 0; j <= nv; j++) { const b = (j / nv) * TAU; d.set(sin(a) * cos(b), sin(a) * sin(b), cos(a)); const k = o.wave ? o.wave(d) : 1, st = o.st ? o.st(d) : [i / nu, j / nv], ao = o.ao ? o.ao(d) : 1; d.set(d.x * R[0] * k, d.y * R[1] * k, d.z * R[2] * k).applyEuler(e); row.push(v([C[0] + d.x, C[1] + d.y, C[2] + d.z], part, st[0], st[1], ao, o.b || 0)); } g.push(row); }
    skin(g, () => [C[0] * M, C[1], C[2] + OZ]);
  };
  // 一片有厚度的甲片：f(u, v)＝表面上的点；ref＝身体里面的一点（背着它的那面朝外）
  const plate = (f, nu, nv, th, part, o = {}) => {
    nu = Q(nu); nv = Q(nv); const b = o.b || 0, ref = o.ref || [0, 0, 0], e = 1e-3, top = [], bot = [], N = V(), U = V(), W = V(), pt = [];
    for (let i = 0; i <= nu; i++) { pt.push([]); for (let j = 0; j <= nv; j++) { const u = i / nu, w = j / nv, p = f(u, w), a = f(min(1, u + e), w), c = f(max(0, u - e), w), d = f(u, min(1, w + e)), h = f(u, max(0, w - e)); U.set(a[0] - c[0], a[1] - c[1], a[2] - c[2]); W.set(d[0] - h[0], d[1] - h[1], d[2] - h[2]); N.crossVectors(U, W).normalize(); if (N.x * (p[0] - ref[0]) + N.y * (p[1] - ref[1]) + N.z * (p[2] - ref[2]) < 0) N.negate(); const k = typeof th === 'function' ? th(u, w) : th; pt[i].push([p, [p[0] - N.x * k, p[1] - N.y * k, p[2] - N.z * k], u, w]); } }
    const R = [ref[0] * M, ref[1], ref[2] + OZ], ao = (u, w) => (o.ao ? o.ao(u, w) : 1); grp++; for (const r of pt) top.push(r.map(([p, , u, w]) => v(p, part, u, w, ao(u, w), b))); skin(top, () => R); grp++; for (const r of pt) bot.push(r.map(([, p, u, w]) => v(p, part, u, w, o.in || 0.35, b))); skin(bot, () => R, true);
    const mid = pt[nu >> 1][nv >> 1][0], mc = [mid[0] * M, mid[1], mid[2] + OZ], rim = (L) => { grp++; skin([L.map(([p, , u, w]) => v(p, part, u, w, 0.9, b)), L.map(([, p, u, w]) => v(p, part, u, w, 0.5, b))], () => mc); }; rim(pt[0]); rim(pt[nu]); rim(pt.map((r) => r[0])); rim(pt.map((r) => r[nv]));
  };
  const both = (fn) => { M = 1; fn(1, (b) => b); M = -1; fn(-1, (b) => b); M = 1; };   // 左右各做一次
  // 法线：同一块里位置一样的点共用（接缝看不出来）
  const done = () => {
    const n = G.length, ids = new Int32Array(n), map = new Map(), N = new Float32Array(n * 3); for (let i = 0; i < n; i++) { const k = G[i] + ',' + Math.round(P[i * 3] * 2e4) + ',' + Math.round(P[i * 3 + 1] * 2e4) + ',' + Math.round(P[i * 3 + 2] * 2e4); let q = map.get(k); if (q === undefined) map.set(k, (q = map.size)); ids[i] = q; }
    const S = new Float64Array(map.size * 3); for (let t = 0; t < I.length; t += 3) { const [a, b, c] = [I[t] * 3, I[t + 1] * 3, I[t + 2] * 3], ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], wx = P[c] - P[a], wy = P[c + 1] - P[a + 1], wz = P[c + 2] - P[a + 2], x = uy * wz - uz * wy, y = uz * wx - ux * wz, z = ux * wy - uy * wx; for (const i of [I[t], I[t + 1], I[t + 2]]) { const q = ids[i] * 3; S[q] += x; S[q + 1] += y; S[q + 2] += z; } }
    for (let i = 0; i < n; i++) { const q = ids[i] * 3, l = Math.hypot(S[q], S[q + 1], S[q + 2]) || 1; N[i * 3] = S[q] / l; N[i * 3 + 1] = S[q + 1] / l; N[i * 3 + 2] = S[q + 2] / l; }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); geo.setAttribute('normal', new THREE.BufferAttribute(N, 3)); geo.setAttribute('aBug', new THREE.Float32BufferAttribute(A, 4)); geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(SI, 4)); geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(SW, 4)); geo.setIndex(I); geo.userData.G = G; return geo;
  };
  return { P, A, G, I, Q, v, skin, tube, spike, blob, plate, both, done, next: () => ++grp, shift: (z) => { OZ = z; } };
}
export function bugGeometry(lo = false, form = 'cute') { const F0 = FORMS[form] || FORMS.cute, { Q, v, skin, tube, spike, blob, plate, both, done, next, shift } = sculptor(lo);

  // ── 胸：一颗往后斜的蛋，外面叠甲片（蜻蜓的胸就是斜的：翅膀长在后上方、腿长在前下方）
  const RX = curve([0.058, 0.106, 0.146, 0.168, 0.174, 0.166, 0.145, 0.114, 0.084]), UP = curve([0.050, 0.100, 0.145, 0.171, 0.178, 0.169, 0.145, 0.112, 0.086]), DN = curve([0.055, 0.110, 0.154, 0.176, 0.170, 0.150, 0.122, 0.098, 0.082]);
  const thx = (w, th, off = 0) => { const n = 2 / 2.3, y = spow(sin(th), n) * ((sin(th) > 0 ? UP(w) : DN(w)) + off); return [spow(cos(th), n) * (RX(w) + off), y, mix(0.225, -0.225, w) - 0.32 * y]; };
  { next(); const nr = Q(26), sg = Q(44), g = []; for (let i = 0; i <= nr; i++) { const w = i / nr, row = []; for (let j = 0; j <= sg; j++) row.push(v(thx(w, (j / sg) * TAU, 0.006 * hump(j / sg, 0.25, 0.02)), 0, w, j / sg, 0.55 + 0.45 * ss(0, 0.14, w) * ss(1, 0.88, w), 0)); g.push(row); } skin(g, (i) => [0, 0, mix(0.225, -0.225, i / nr)]); }
  const D = PI / 180;
  both(() => {   // 两侧各三片斜斜的甲片，一片压着一片，后缘翘起来
    for (let k = 0; k < 3; k++) { const a = [0.13, 0.35, 0.58][k], len = [0.30, 0.31, 0.27][k]; plate((u, w) => { const th = mix(-56, [50, 47, 40][k], u) * D, q = 1 - (2 * u - 1) ** 2; return thx(a + 0.07 * sin(th) + w * (len + 0.06 * q), th, 0.003 + (0.030 * w ** 1.5 + 0.004) * (0.25 + 0.75 * q ** 0.6) + 0.008 * hump(u, 0.46, 0.10) * (1 - w * 0.4)); }, 20, 12, 0.009, 8, { ao: (u, w) => 0.62 + 0.38 * ss(0, 0.3, w) }); }
  });
  // 背上的盾：中间一道脊，后面收尖，白花岗岩斑最多的地方
  const back = (u, w) => { const x = 2 * u - 1, th = (90 - 62 * x * (1 - 0.40 * w * w)) * D; return thx(0.08 + w * (0.46 + 0.17 * (1 - abs(x) ** 1.3)), th, 0.013 + 0.024 * w ** 1.4 + 0.024 * hump(x, 0, 0.13) + 0.011 * hump(abs(x), 0.60, 0.15)); };
  plate(back, 34, 16, (u, w) => 0.008, 7, { ao: (u, w) => 0.72 + 0.28 * ss(0, 0.2, w) });
  // 脖子后面的领子：往外翻开，像一圈护颈，边缘一齿一齿
  plate((u, w) => { const x = 2 * u - 1, th = (90 + 124 * x) * D, k = 1 - abs(x) ** 3, p = thx(0.07, th, 0.004), e = w * (0.056 + 0.022 * abs(cos(th * 4)) * w + 0.040 * hump(x, 0, 0.42)) * (0.30 + 0.70 * k); return [p[0] + cos(th) * e, p[1] + sin(th) * e, p[2] + 0.004 - 0.034 * w + 0.040 * w ** 3]; }, 60, 8, (u, w) => 0.010 - 0.005 * w, 7, { ref: [0, 0, -0.8], in: 0.7, ao: (u, w) => 0.35 + 0.65 * ss(0.05, 0.7, w) });
  both(() => {   // 肩上的刺、翅膀根部的软肉
    for (const [u, w, l, r, d, bd] of [[0.84, 0.26, 0.130, 0.0210, [0.80, 0.62, 0.40], [0.004, 0.012, 0.050]], [0.81, 0.58, 0.088, 0.0165, [0.80, 0.80, -0.15], [0.004, 0.006, -0.034]], [0.64, 0.14, 0.060, 0.0120, [0.30, 0.95, 0.40], [0, 0, 0.024]]]) { const o = back(u, w), k = 0.030 * (F0.thorn - 1) / 0.45 / Math.hypot(...d); spike([o[0] - d[0] * k, o[1] - d[1] * k, o[2] - d[2] * k], d, l * F0.thorn, r * F0.thick, 5, 0, bd.map((x) => x * F0.thorn)); }   // 刺变粗的时候根部埋深一点，不然会露出底
    blob([0.082, 0.140, -0.022], [0.046, 0.030, 0.060], 6, { nu: 9, nv: 14 }); blob([0.068, 0.118, -0.128], [0.044, 0.028, 0.064], 6, { nu: 9, nv: 14 });
    blob([0.050, -0.140, 0.170], [0.034, 0.030, 0.036], 6, { nu: 8, nv: 12 }); blob([0.062, -0.150, 0.104], [0.038, 0.030, 0.038], 6, { nu: 8, nv: 12 }); blob([0.066, -0.142, 0.036], [0.040, 0.030, 0.040], 6, { nu: 8, nv: 12 });
  });

  // ── 脖子、头
  tube([[0, 0, 0.17], [0, 0, 0.22], [0, -0.002, 0.30]], (t) => 0.060 - 0.008 * sin(t * PI) + 0.003 * cos(t * 40), 14, 18, 6, { b: (t) => [0, 1, ss(0.3, 0.85, t)] });
  shift(HB); blob([0, -0.006, 0.372], [0.116, 0.102, 0.092], 2, { b: 1, nu: 14, nv: 28 });
  const EC = F0.ec, ER = F0.er, EZ = F0.ez, eye = (el, az, k) => { const c = cos(el), x = c * sin(az) * ER[0] * k, y = sin(el) * ER[1] * k, z = c * cos(az) * ER[2] * k; return [EC[0] + x * cos(EZ) - y * sin(EZ), EC[1] + x * sin(EZ) + y * cos(EZ), EC[2] + z]; };   // el＝仰角、az＝从正前方往外转多少
  both(() => {
    // 复眼：s、t＝从正外侧往外摊平的位置（每一颗小眼睛一样大）
    const O = V(0.80, 0.20, 0.57).normalize(), E = V().crossVectors(V(0, 1, 0), O).normalize(), F = V().crossVectors(O, E);
    blob(EC, ER, 4, { b: 1, nu: 26, nv: 36, rot: [0, 0, EZ], st: (d) => { const c = clamp(d.dot(O), -1, 1), x = d.dot(E), y = d.dot(F), l = sqrt(x * x + y * y) || 1, r = sqrt(max(0, 2 - 2 * c)); return [(x / l) * r, (y / l) * r]; }, ao: (d) => 0.40 + 0.60 * ss(-0.75, -0.2, d.dot(O)) });
    // 眉甲：盖住眼睛上面后面，前面压低、往中间收成尖（凶的样子就靠它），后面拖成一根往后翘的角
    plate((u, w) => { const az = mix(-1.15, 2.60, u), lo2 = mix(F0.brow[0], F0.brow[1], ss(-0.95, 1.05, az)) - F0.brow[2] * ss(1.35, 2.60, az), hi = 1.53, el = mix(hi, lo2, w ** 0.9); return eye(el, az, 1.045 + 0.060 * w ** 2 + 0.050 * hump(az, 0.25, 0.75) * w ** 2); }, 34, 12, (u, w) => 0.012, 9, { b: 1, ref: EC, in: 0.4, ao: (u, w) => 0.6 + 0.4 * ss(0, 0.4, w) });
    if (F0.cheek) plate((u, w) => { const az = mix(-1.05, 2.40, u), hi2 = mix(-0.86, -0.10, ss(-0.95, 1.05, az)) + 0.42 * ss(1.35, 2.40, az), el = mix(-1.50, hi2, w ** 0.9); return eye(el, az, 1.045 + 0.055 * w ** 2 + 0.045 * hump(az, 0.35, 0.7) * w ** 2); }, 30, 10, (u, w) => 0.011, 9, { b: 1, ref: EC, in: 0.4, ao: (u, w) => 0.55 + 0.45 * ss(0, 0.4, w) });   // 眼睛下面也夹一片
    const bd = eye(0.80, 1.45, 1.10); spike(bd, [0.46, 0.50, -0.74], 0.150 * F0.thorn, 0.0200 * F0.thick, 5, 1, [0.004, 0.036 * F0.thorn, -0.020 * F0.thorn], 9); const b2 = eye(0.18, 1.95, 1.08); spike(b2, [0.74, 0.08, -0.67], 0.085, 0.0140, 5, 1, [0, 0.016, -0.010], 8);
  });
  // 面甲：两眼中间一条往下的盾，中间一道脊，横着两道沟分成额、唇基、上唇三段
  plate((u, w) => { const x = 2 * u - 1, hw = curve([0.026, 0.042, 0.060, 0.074, 0.078, 0.070, 0.050])(w), g = hump(w, 0.40, 0.035) + hump(w, 0.70, 0.030); return [x * hw * (1 + 0.05 * g), mix(0.078, -0.118, w) - 0.012 * (1 - x * x) * w, curve([0.462, 0.500, 0.532, 0.528, 0.524, 0.512, 0.482])(w) + F0.face * sin(w * PI) ** 0.8 - 0.052 * abs(x) ** 2.4 + 0.013 * hump(x, 0, 0.16) * ss(1, 0.75, w) - 0.011 * g]; }, 20, 40, 0.030, 7, { b: 1, ref: [0, -0.02, 0.38], ao: (u, w) => (1 - 0.55 * (hump(w, 0.40, 0.030) + hump(w, 0.70, 0.026))) * (0.65 + 0.35 * ss(1, 0.82, abs(2 * u - 1))) });
  if (F0.horn) { tube([[0, 0.060, 0.455], [0, 0.098, 0.520], [0, 0.128, 0.600], [0, 0.190, 0.668]], (t) => 0.0300 * (1 - t) ** 0.70 + 0.0006, 14, 12, 5, { b: 1, flat: 1.25, ao: (t) => 0.5 + 0.5 * ss(0, 0.3, t) }); both(() => spike([0.030, 0.060, 0.470], [0.55, 0.70, 0.45], 0.060, 0.0120, 5, 1, [0, 0.010, 0.006], 7)); }
  for (const [x, y, z] of [[0, 0.083, 0.468], [0.017, 0.092, 0.450], [-0.017, 0.092, 0.450]]) blob([x, y, z], [0.0095, 0.0095, 0.0095], 6, { b: 1, nu: 7, nv: 10 });   // 三只小单眼
  blob([0, -0.100, 0.420], [0.080, 0.036, 0.074], 6, { b: 1, nu: 10, nv: 20 });   // 嘴里面
  both((sd) => {   // 钳子一样的颚：往外鼓再往里收，内侧一排牙；触角
    const b = sd > 0 ? 2 : 3, jw = (x, y, z) => [0.052 + (x - 0.052) * (0.35 + 0.65 * F0.jaw), -0.100 + (y + 0.100) * F0.jaw, 0.420 + (z - 0.420) * F0.jaw], J = [jw(0.052, -0.100, 0.420), jw(0.112, -0.120, 0.490), jw(0.112, -0.138, 0.590), jw(0.030, -0.146, 0.672)]; tube(J, (t) => 0.0310 * F0.thick * (1 - t) ** 0.62 * (1 + 0.16 * sin(t * PI)) + 0.0006, 20, 14, 5, { b, flat: 0.74, ao: (t) => 0.45 + 0.55 * ss(0, 0.25, t), wave: (th, t) => 1 + 0.10 * hump(cos(th), -1, 0.35) * abs(sin(t * 26)) });
    const c = new THREE.CatmullRomCurve3(J.map((p) => V(...p)), false, 'centripetal'); for (const [t, l] of [[0.44, 0.030], [0.58, 0.046], [0.73, 0.034], [0.85, 0.020]]) { const p = c.getPoint(t); spike([p.x - 0.010 * (1 - t), p.y - 0.002, p.z], [-1, 0.02, 0.30], l * F0.thick, l * 0.24 * F0.thick, 5, b, [0, 0, 0.004]); }
    tube([[0.021, 0.066, 0.486], [0.030, 0.110, 0.560], [0.056, 0.128, 0.690]], (t) => 0.0056 * (1 - t) + 0.0008, 9, 6, 3, { b: 1, s: () => 0.2 }); blob([0.021, 0.066, 0.486], [0.010, 0.010, 0.010], 6, { b: 1, nu: 6, nv: 8 });
  });
  shift(0);

  // ── 肚子：十节，一节套着一节（每一节后缘有一圈往外翻的边）
  const LEN = [0.050, 0.090, 0.130, 0.130, 0.130, 0.130, 0.120, 0.090, 0.070, 0.045], RW = [0.082, 0.102, 0.078, 0.070, 0.071, 0.073, 0.077, 0.092, 0.084, 0.056, 0.042], RH = [0.086, 0.104, 0.080, 0.071, 0.071, 0.072, 0.074, 0.078, 0.068, 0.050, 0.038];
  const abB = (z) => { for (let i = 0; i < 5; i++) { const j = AB[i]; if (z > j + 0.035) return i ? 3 + i : 0; if (z > j - 0.035) return [i ? 3 + i : 0, 4 + i, ss(j + 0.035, j - 0.035, z)]; } return 8; }, droop = (z) => -0.055 * max(0, (-z - 0.25) / 0.95) ** 1.6, Z = [AB[0]]; for (const l of LEN) Z.push(Z[Z.length - 1] - l);
  const PRO = [[0, 0.84, 0.25], [0.03, 0.925, 0.5], [0.075, 0.965, 0.85], [0.16, 0.99, 1], [0.30, 1, 1], [0.45, 1, 1], [0.60, 1, 1], [0.74, 1.008, 1], [0.84, 1.022, 1], [0.91, 1.045, 1], [0.955, 1.072, 1], [0.982, 1.068, 0.95], [1, 1.03, 0.8], [1.0001, 0.90, 0.2]];
  const abAt = (k, f, th) => { const z = mix(Z[k], Z[k + 1], f), n = 2 / 2.15, w = mix(RW[k], RW[k + 1], f), h = mix(RH[k], RH[k + 1], f); return [z, spow(cos(th), n) * w, spow(sin(th), n) * h]; };
  for (let k = 0; k < 10; k++) {
    next(); const sg = Q(34), g = [], L = lo ? PRO.filter((_, i) => i !== 4 && i !== 6 && i !== 8) : PRO;
    for (const [f, m, ao] of L) { const row = []; for (let j = 0; j <= sg; j++) { const th = (j / sg) * TAU, a = th / D, rg = 1 + 0.065 * hump(a, 90, 7) * (k > 0 ? 1 : 0) + 0.045 * (hump(a, 338, 6) + hump(a, 202, 6)), [z, x, y] = abAt(k, min(f, 1), th); row.push(v([x * m * rg, y * m * rg + droop(z), z], 1, k + min(f, 0.9999), j / sg, ao, abB(z))); } g.push(row); }
    skin(g, (i) => [0, droop(Z[k]), mix(Z[k], Z[k + 1], min(1, L[i][0]))]);
  }
  both(() => {   // 尾巴前面两片锯齿的小翼、夹子一样的尾须
    for (const [k, w0] of [[7, 0.050], [8, 0.036]]) plate((u, w) => { const f = mix(0.10, 0.93, u), [z, x] = abAt(k, f, 0); return [x * 0.96 + w * w0 * sin(u * PI) ** 0.6 * (0.86 + 0.14 * abs(sin(u * PI * 4))), droop(z) - 0.010 - 0.010 * w, z - 0.024 * w]; }, 20, 4, (u, w) => 0.006 - 0.004 * w, 7, { b: 8, ref: [0, -1, -1.0] });
    const z = Z[10]; tube([[0.022, droop(z) + 0.008, z + 0.012], [0.052, droop(z) + 0.016, z - 0.050], [0.060, droop(z) + 0.012, z - 0.112], [0.030, droop(z) + 0.002, z - 0.170]], (t) => 0.0155 * (1 - t) ** 0.55 * (0.72 + 0.62 * sin(t * PI)) + 0.0005, 14, 10, 5, { b: 8, flat: 0.45 });
    spike([0.056, droop(z) + 0.013, z - 0.095], [-1, 0, -0.35], 0.022, 0.006, 5, 8);
  });
  { const z = Z[10], y = droop(z); blob([0, y, z + 0.004], [0.040, 0.036, 0.018], 6, { b: 8, nu: 8, nv: 16 }); tube([[0, y - 0.016, z + 0.012], [0, y - 0.026, z - 0.055], [0, y - 0.052, z - 0.120], [0, y - 0.100, z - 0.172]], (t) => 0.0170 * (1 - t) ** 0.75 + 0.0005, 14, 10, 5, { b: 8 }); }   // 尾刺

  // ── 腿：大腿、小腿（里侧一排长刺，抓东西用）、脚、两只爪
  both((sd) => {
    LEG.forEach(([h, k, a, t], i) => {
      const bh = (sd > 0 ? 9 : 15) + i * 2, bk = bh + 1, r = [0.0225, 0.0235, 0.0250][i] * F0.leg, m = (p, q, f) => p.map((x, n) => mix(x, q[n], f)), cu = [0, 0.012, 0];
      tube([h, m(h, k, 0.35).map((x, n) => x + cu[n]), m(h, k, 0.7).map((x, n) => x + cu[n] * 0.8), k], (q) => r * mix(1.05, 0.62, q) * (1 + 0.22 * hump(q, 0.28, 0.24)), 12, 12, 3, { b: bh, s: (q) => q * 0.45, up: [0.3, 1, 0.2], ao: (q) => 0.6 + 0.4 * ss(0, 0.2, q) });
      blob(k, [r * 0.80, r * 0.80, r * 0.80], 6, { b: [bh, bk, 0.5], nu: 8, nv: 12 });
      tube([k, m(k, a, 0.5).map((x, n) => x + [0.010, 0, 0][n]), a], (q) => r * mix(0.60, 0.40, q), 10, 10, 3, { b: bk, s: (q) => 0.45 + q * 0.3, up: [1, 0.2, 0.3] });
      const nS = lo ? 4 : 7; for (let j = 0; j < nS; j++) { const p = m(k, a, 0.14 + (0.78 * j) / (nS - 1)); spike(p, [-0.95, 0.10, i === 2 ? 0.75 : -0.35], 0.036 * (1 - 0.35 * (j / nS)), 0.0042, 5, bk, [0, -0.006, 0], 5); }
      if (!lo) for (let j = 0; j < 4; j++) spike(m(h, k, 0.35 + 0.17 * j), [0.1, -1, -0.2], 0.016, 0.0040, 5, bh, [0, 0, 0], 5);
      tube([a, m(a, t, 0.5), t], (q) => r * mix(0.36, 0.22, q) * (1 + 0.16 * cos(q * 22)), 12, 8, 3, { b: bk, s: (q) => 0.75 + q * 0.15, up: [1, 0.2, 0.3] });
      for (const w of [-0.5, 0.5]) spike(t, [w, -0.75, 0.55], 0.026, 0.0042, 5, bk, [0, -0.004, 0.010], 5);
    });
  });

  return done();
}

// ───────── 翅膀的网格：四片，每片 GH 张残影 ─────────
const HINGE = [[0.092, 0.152, -0.024], [0.076, 0.126, -0.130]], SPAN = [1.12, 1.08];
const CH = [curve([0.050, 0.078, 0.120, 0.160, 0.186, 0.202, 0.208, 0.206, 0.196, 0.178, 0.150, 0.120]), curve([0.070, 0.190, 0.272, 0.304, 0.306, 0.294, 0.272, 0.248, 0.222, 0.192, 0.158, 0.124])];
export function wingGeometry(lo = false, GH = 5) {
  const nu = lo ? 18 : 34, nv = lo ? 5 : 9, n = 4 * GH * (nu + 1) * (nv + 1), P = new Float32Array(n * 3), W = new Float32Array(n * 4), K = new Float32Array(n * 3), H = new Float32Array(n * 3), I = []; let q = 0;
  for (let g = 0; g < GH; g++) for (const hd of [1, 0]) for (const sd of [1, -1]) {
    const base = q; for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++, q++) {
      const u = i / nu, w = j / nv, tip = u > 0.84 ? sqrt(max(0, 1 - ((u - 0.84) / 0.16) ** 2)) : 1, C0 = CH[hd](u), C = C0 * tip, zL = 0.026 + 0.014 * sin(PI * min(1, u * 1.15)) - 0.012 * hump(u, 0.5, 0.05) * 0.5 - 0.42 * C0 * (1 - tip) - 0.05 * u * u, s = u * SPAN[hd], c = w * C;
      P[q * 3] = s * sd; P[q * 3 + 1] = 0.011 * sin(PI * w) * (1 - 0.5 * u) + 0.0035 * cos(w * 30) * (1 - u) * (1 - w); P[q * 3 + 2] = zL - c; W.set([u, w, s, C], q * 4); K.set([hd, sd, GH > 1 ? g / (GH - 1) - 0.5 : 0], q * 3); H.set([HINGE[hd][0] * sd, HINGE[hd][1], HINGE[hd][2]], q * 3);
    }
    for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) { const a = base + i * (nv + 1) + j, b = a + 1, c = b + nv + 1, d = a + nv + 1; if (sd > 0) I.push(a, d, c, a, c, b); else I.push(a, b, c, a, c, d); }
  }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(P, 3)); geo.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(n * 3).map((_, i) => (i % 3 === 1 ? 1 : 0)), 3)); geo.setAttribute('aWing', new THREE.BufferAttribute(W, 4)); geo.setAttribute('aW2', new THREE.BufferAttribute(K, 3)); geo.setAttribute('aHinge', new THREE.BufferAttribute(H, 3)); geo.setIndex(I); return geo;
}

// ───────── 配色 ─────────
//   深青、亮青、花岗岩白、关节黑、角（象牙）、眼睛上半、眼睛下半、发光
export const PALS = {
  lake: ['#0A2A33', '#1C7480', '#E6E3D8', '#0B1013', '#E9DCB8', '#0B3B44', '#4FE0C4', '#7CF4FF'],       // 照设定：深青甲壳、白花岗岩斑
  dusk: ['#160E22', '#5A2F8C', '#D9C9A0', '#0A080E', '#F0C667', '#3A0D2E', '#FF6A3D', '#FFB45C'],       // 紫黑甲、金斑、橘眼
  moss: ['#10231A', '#3C7A3A', '#E4E0C4', '#0B100B', '#E8D9AE', '#3A2208', '#F2B530', '#C8FF7A'],       // 墨绿甲、米白斑、琥珀眼
};

export const BODY_GLSL = /* glsl */`
varying vec4 vBug; varying vec3 vBP; uniform vec3 uBc[8]; uniform vec4 uBe;
float bgH(vec3 p) { p = fract(p * 0.3183099 + vec3(0.11, 0.17, 0.13)); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float bgN(vec3 x) { vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);   /* 八个角的乱数（跟 bgH 一样的算法）一次算四个：王的身体用了五十几次，一个一个写，显卡要编十几秒（2026-12-26） */
  vec4 a = fract(vec4(i.x, i.x + 1.0, i.y, i.y + 1.0) * 0.3183099 + vec4(0.11, 0.11, 0.17, 0.17)) * 17.0; vec2 c = fract(vec2(i.z, i.z + 1.0) * 0.3183099 + 0.13) * 17.0; vec4 s = a.xyxy + a.zzww, p = a.xyxy * a.zzww, q = mix(fract(p * c.x * (s + c.x)), fract(p * c.y * (s + c.y)), f.z); vec2 r = mix(q.xz, q.yw, f.x); return mix(r.x, r.y, f.y); }
float bgF(vec3 p) { return 0.52 * bgN(p) + 0.27 * bgN(p * 2.03 + 7.1) + 0.14 * bgN(p * 4.1 + 3.3) + 0.07 * bgN(p * 8.3 + 1.7); }
float bgS(float a, float b, float x) { return smoothstep(a, b, x); }
float bgG(float x, float c, float w) { x = (x - c) / w; return exp(-x * x); }
vec4 bgHex(vec2 p) { const vec2 s = vec2(1.0, 1.7320508); vec4 h = floor(vec4(p, p - vec2(0.5, 1.0)) / s.xyxy) + 0.5; vec4 r = vec4(p - h.xy * s, p - (h.zw + 0.5) * s); return dot(r.xy, r.xy) < dot(r.zw, r.zw) ? vec4(r.xy, h.xy) : vec4(r.zw, h.zw + 0.5); }
vec3 bgBump(vec3 N, vec3 P, float h, float f) { vec3 a = dFdx(P), b = dFdy(P), R1 = cross(b, N), R2 = cross(N, a); float d = dot(a, R1) * f; return normalize(abs(d) * N - sign(d) * (dFdx(h) * R1 + dFdy(h) * R2)); }
`;
export const BODY_COLOR = /* glsl */`
int bk = int(floor(vBug.x + 0.5)); vec3 bp = vBP, bC = uBc[0]; float bs = vBug.y, bt = vBug.z, bao = vBug.w, bR = 0.32, bCc = 0.85, bIr = 0.9, bHt = 0.0, bGr = 0.0, bEm = 0.0;
float bpx = length(fwidth(bp)), bfine = 1.0 - smoothstep(0.0012, 0.0050, bpx);   // 一个画素盖多大：远了就不算细纹，不会闪
{ float n1 = bgF(bp * vec3(13.0, 11.0, 12.0) + 2.3), n2 = bgN(bp * 60.0);
  vec3 shell = mix(uBc[0], uBc[1], clamp(0.10 + 0.95 * bgS(0.36, 0.72, n1) * (0.55 + 0.45 * n2), 0.0, 1.0));
  // 花岗岩：白底、灰晶粒、黑云母点、细裂缝
  vec3 gr = uBc[2] * (0.72 + 0.34 * bgN(bp * 70.0 + 5.0)); float mica = bgS(0.66, 0.74, bgN(bp * 190.0 + 9.0)) * bfine + 0.16 * (1.0 - bfine); gr = mix(gr, uBc[3] * 2.4, mica * 0.80); gr = mix(gr, uBc[1] * 0.9, 0.22 * bgN(bp * 26.0 + 4.0));
  float ds = 0.62 * (bgN(bp * 34.0 + 1.7) - 0.5) + 0.40 * (bgN(bp * 92.0 + 6.1) - 0.5) * (0.4 + 0.6 * bfine);   // 边界散开：一粒一粒的
  if (bk == 0 || bk == 2) bC = shell * 0.72;
  else if (bk == 8) { bC = shell; bGr = bgS(0.50, 0.56, bgS(0.72, 1.04, bt + 0.16 * (n1 - 0.5)) + 0.62 * ds); bC *= 1.0 + 0.35 * bgS(0.55, 0.15, bt); }   // 侧面的甲片：后缘
  else if (bk == 9) { bC = shell; bGr = bgS(0.50, 0.56, bgS(0.80, 1.06, bt) * bgS(1.0, 0.80, bs) + 0.42 * ds - 0.02); }                  // 眉甲：压在眼睛上的那条边
  else if (bk == 7) { float e = max(bgS(0.78, 1.04, bt), bgS(0.72, 1.06, abs(2.0 * bs - 1.0))); e = max(e, 0.62 * bgG(bs, 0.5, 0.045)); bC = shell; bGr = bgS(0.50, 0.56, e * 0.95 + 0.58 * ds + 0.16 * (n1 - 0.5)); }   // 盾、领子、面甲：脊和边
  else if (bk == 1) {     // 肚子：背中间一道黑、两边一对往后收尖的亮青斑、每节后缘一圈白
    float f = fract(bs), a = abs(bt - 0.25), w = 0.10 * (n1 - 0.5); bC = mix(uBc[0], uBc[1], 0.16 + 0.26 * n2);
    float tp = bgS(0.05, 0.22, f + w) * bgS(0.80, 0.30, f + w), wd = mix(0.150, 0.060, bgS(0.10, 0.80, f)), spot = tp * bgS(0.022, 0.050, a + 0.02 * w) * bgS(wd, wd - 0.045, a + 0.25 * w); bC = mix(bC, mix(uBc[1], uBc[6], 0.42) * 1.30, spot);
    bC = mix(bC, uBc[3] * 1.5, bgS(0.026, 0.010, a)); bC = mix(bC, mix(uBc[1], uBc[2], 0.35) * 0.50, bgS(0.60, 0.68, bt) * bgS(0.90, 0.82, bt));   // 肚皮淡一点
    bGr = bgS(0.50, 0.56, max(bgS(0.80, 0.97, f), 0.72 * bgS(6.3, 8.6, bs)) + 0.42 * ds);
  } else if (bk == 3) { bC = mix(uBc[3], uBc[0], 0.55 + 0.45 * n2); bC = mix(bC, uBc[1] * 0.9, 0.6 * bgS(0.36, 0.44, bs) * bgS(0.54, 0.46, bs)); bR = 0.42; bIr = 0.4; bCc = 0.5; }
  else if (bk == 5) { bC = mix(uBc[3] * 1.4, uBc[0] * 1.3, bgS(0.0, 0.25, bs)); bC = mix(bC, uBc[4], bgS(0.34, 0.80, bs + 0.10 * (bgN(vec3(bt * 9.0, bs * 3.0, 4.0)) - 0.5))); bC = mix(bC, uBc[3], bgS(0.88, 1.0, bs) * 0.70); bC *= 0.84 + 0.24 * bgN(vec3(bt * 40.0, bs * 6.0, 1.0)); bR = 0.36; bIr = 0.0; bCc = 0.45; }
  else if (bk == 6) { bC = uBc[3] * (0.8 + 0.7 * n2); bR = 0.60; bIr = 0.0; bCc = 0.15; }
  bC = mix(bC, gr, bGr); bR = mix(bR, 0.74, bGr); bCc *= 1.0 - bGr; bIr *= 1.0 - bGr;
  // 高低：甲壳上的小坑、花岗岩一粒一粒、肚子一圈一圈的细纹
  if (bk != 4) bHt = bfine * (0.00060 * bgN(bp * 190.0) + mix(0.0, 0.00110 * bgN(bp * 120.0 + 3.0), bGr) + (bk == 1 ? 0.00035 * sin(bs * 6.2832 * 14.0) : 0.0)) + 0.0012 * bGr;
  bC *= 0.35 + 0.65 * bao; }
if (bk != 4) diffuseColor.rgb = bC;
`;
// 复眼：一颗一颗六角形的小眼睛；对着你的那几颗看起来是黑的（真的蜻蜓就是这样，看起来像眼珠跟着你转）
export const BODY_NORMAL = /* glsl */`
{ vec3 bV = normalize(vViewPosition);
  if (bk == 4) {
    vec2 e = vBug.yz * 21.0; float ew = length(fwidth(e)), ek = 1.0 - smoothstep(0.35, 1.1, ew); vec4 hx = bgHex(e); vec3 N0 = normal, dx = dFdx(-vViewPosition), dy = dFdy(-vViewPosition); vec2 ex = dFdx(vBug.yz), ey = dFdy(vBug.yz); float dt = ex.x * ey.y - ex.y * ey.x; vec3 T = normalize((dx * ey.y - dy * ex.y) * sign(dt) + 1e-9), B = normalize((dy * ex.x - dx * ey.x) * sign(dt) + 1e-9);
    vec3 Nc = normalize(N0 - (T * hx.x + B * hx.y) / 21.0); normal = normalize(N0 + (T * hx.x + B * hx.y) * 0.62 * ek);
    float edge = max(abs(hx.x), dot(abs(hx.xy), vec2(0.5, 0.8660254))), c = dot(Nc, bV); vec2 to = vec2(dot(bV, T), dot(bV, B)) - vec2(dot(Nc, T), dot(Nc, B));
    float up = bgS(-0.95, 0.35, vBug.z + 0.30 * vBug.y); vec3 ec = mix(uBc[6], uBc[5], up); ec = mix(ec, uBc[1] * 1.3, 0.35 * bgS(0.25, 0.0, abs(vBug.z + 0.18 + 0.10 * sin(vBug.y * 5.0)))); ec *= 0.80 + 0.40 * bgH(vec3(hx.zw, 3.0)) * ek + 0.20 * (1.0 - ek);
    float pu = 0.62 * bgS(0.40, 0.02, length(to * vec2(1.10, 0.80))) + 0.30 * bgS(0.11, 0.06, length(to)); for (int i = 0; i < 6; i++) { float a = 0.5236 + float(i) * 1.0472; pu = max(pu, 0.22 * bgS(0.085, 0.030, length(to - 0.46 * vec2(cos(a), sin(a))))); } pu *= step(0.0, c);
    ec *= mix(0.22, 1.0, bgS(0.0, 0.85, c)); ec = mix(ec, uBc[5] * 0.35, 0.92 * pu); ec *= 1.0 - 0.55 * bgS(0.40, 0.50, edge) * ek; ec *= 0.4 + 0.6 * bao; diffuseColor.rgb = ec; bEm = (1.0 - 0.95 * pu) * (1.0 - 0.7 * bgS(0.36, 0.50, edge) * ek) * mix(1.25, 0.30, up) * bgS(-0.05, 0.75, c); bR = 0.10; bCc = 1.0; bIr = 1.0; roughnessFactor = bR;
  } else normal = bgBump(normal, -vViewPosition, bHt, faceDirection);
}
`;

// ───────── 身体的材质：night＝夜里的灯照得到（map.js 的 addNightGround），moon＝月亮在哪 ─────────
export function bodyMaterial({ pal = PALS.lake, night = null, moon = [-0.78, 0.6, -0.2], key = 'bug-1' } = {}) {
  const U = { uBc: { value: pal.map((c) => new THREE.Color(c)) }, uBe: { value: new THREE.Vector4(0, 0, 0, 0) }, uHMoon: { value: new THREE.Vector3(...moon).normalize() } };   // uBe.x＝眼睛自己亮多少、y＝生气（眼睛更亮）
  const m = new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.35, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.16, iridescence: 1, iridescenceIOR: 1.55, iridescenceThicknessMinimum: 180, iridescenceThicknessMaximum: 420 }); m.name = '掠翅蟲'; m.customProgramCacheKey = () => key + (night ? 'n' : '');
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', ['#include <common>', 'attribute vec4 aBug; varying vec4 vBug; varying vec3 vBP, vHW;'].join(NL)).replace('#include <begin_vertex>', ['#include <begin_vertex>', 'vBug = aBug; vBP = position;'].join(NL)).replace('#include <project_vertex>', ['#include <project_vertex>', 'vHW = (modelMatrix * vec4(transformed, 1.0)).xyz;'].join(NL));
    let f = sh.fragmentShader.replace('#include <common>', ['#include <common>', 'varying vec3 vHW; uniform vec3 uHMoon;', BODY_GLSL].join(NL)); sh.fragmentShader = f;
    if (night) night(sh, 'vHW', '1.0', 'diffuseColor.rgb', 0.35); f = sh.fragmentShader;
    f = f.replace('#include <color_fragment>', ['#include <color_fragment>', BODY_COLOR].join(NL)).replace('#include <roughnessmap_fragment>', 'float roughnessFactor = bR;').replace('#include <normal_fragment_maps>', ['#include <normal_fragment_maps>', BODY_NORMAL].join(NL));
    f = f.replace('#include <lights_physical_fragment>', ['#include <lights_physical_fragment>', 'material.clearcoat *= bCc; material.iridescence *= bIr;'].join(NL)).replace('#include <aomap_fragment>', ['#include <aomap_fragment>', 'reflectedLight.indirectDiffuse *= bao; reflectedLight.indirectSpecular *= bao * bao;'].join(NL));
    f = f.replace('#include <opaque_fragment>', [night ? 'if (uNGOn > 0.001) { vec3 hN = inverseTransformDirection(normal, viewMatrix), hV = normalize(vViewPosition); float hF = pow(1.0 - saturate(dot(normal, hV)), 3.0), hM = smoothstep(-0.35, 0.75, dot(hN, uHMoon)); outgoingLight += uNGOn * (vec3(0.17, 0.26, 0.52) * hF * (0.25 + 0.75 * hM) * 0.42 + diffuseColor.rgb * vec3(0.20, 0.27, 0.46) * 0.4 * (0.35 + 0.65 * (0.5 + 0.5 * hN.y))); }' : '',
      'outgoingLight += mix(uBc[6], uBc[7], 0.35) * bEm * uBe.x * (1.0 + 1.4 * uBe.y);', '#include <opaque_fragment>'].join(NL)); sh.fragmentShader = f;
  };
  return { m, U };
}

// ───────── 翅膀的材质 ─────────
const WING_V = /* glsl */`
attribute vec4 aWing; attribute vec3 aW2, aHinge; uniform vec4 uFl, uWg; varying vec4 vWing; varying vec3 vWk;
void wingAt(inout vec3 p, inout vec3 n) {   // uFl＝拍到哪、前翅拍多大、后翅拍多大、一格里拍过多少；uWg＝前翅平常举多高、后翅、扭多少、往后收多少
  float hd = aW2.x, sd = aW2.y, u = aWing.x, ph = uFl.x + aW2.z * uFl.w - hd * 2.2, f = mix(uWg.x, uWg.y, hd) + mix(uFl.y, uFl.z, hd) * sin(ph - 0.55 * u * u), t = -uWg.z * cos(ph - 0.35 * u) * (0.25 + 0.75 * u), c = cos(t), s = sin(t);
  p.z -= 0.03; p = vec3(p.x, p.y * c - p.z * s, p.y * s + p.z * c); n = vec3(n.x, n.y * c - n.z * s, n.y * s + n.z * c); p.z += 0.03;   // 扭：绕着前缘转
  c = cos(uWg.w * sd); s = sin(uWg.w * sd); p = vec3(p.x * c + p.z * s, p.y, -p.x * s + p.z * c); n = vec3(n.x * c + n.z * s, n.y, -n.x * s + n.z * c);   // 往后收
  c = cos(f * sd); s = sin(f * sd); p = vec3(p.x * c - p.y * s, p.x * s + p.y * c, p.z); n = vec3(n.x * c - n.y * s, n.x * s + n.y * c, n.z);   // 上下拍
  p.z -= 0.34 * p.y; p += aHinge;
}
`;
const WING_F = /* glsl */`
varying vec4 vWing; varying vec3 vWk; uniform vec3 uWc[4]; uniform vec4 uWe, uFl;
float wgH(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float wgL(float d, float w) { float a = max(fwidth(d), 1e-6); return clamp((w - abs(d)) / a + 0.5, 0.0, 1.0) * min(1.0, 2.4 * w / a); }
float wgR(float x, float n, float k) { float i = floor(x * n), j = 0.22 * (wgH(vec2(i, k)) - 0.5), j2 = 0.22 * (wgH(vec2(i + 1.0, k)) - 0.5), a = fract(x * n); return min(abs(a - j), abs(a - 1.0 - j2)) / n; }
float wgE(vec2 p) { vec2 i = floor(p), f = fract(p), mr = vec2(0.0); float md = 9.0; for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 g = vec2(x, y), h = vec2(wgH(i + g), wgH(i + g + 57.3)), r = g + 0.5 + 0.55 * (h - 0.5) + vec2(0.25 * (mod(i.y + g.y, 2.0) * 2.0 - 1.0), 0.0) - f; float d = dot(r, r); if (d < md) { md = d; mr = r; } }
  md = 9.0; for (int y = -2; y <= 2; y++) for (int x = -2; x <= 2; x++) { vec2 g = vec2(x, y), h = vec2(wgH(i + g), wgH(i + g + 57.3)), r = g + 0.5 + 0.55 * (h - 0.5) + vec2(0.25 * (mod(i.y + g.y, 2.0) * 2.0 - 1.0), 0.0) - f, q = r - mr; if (dot(q, q) > 1e-4) md = min(md, dot(0.5 * (mr + r), normalize(q))); } return md; }
`;
const WING_COLOR = /* glsl */`
float wu = vWing.x, wv = vWing.y, ws = vWing.z, wC = max(vWing.w, 1e-4), wc = wv * wC, whd = vWk.x, wVe = 0.0, wK = 0.0;
{ float nod = 0.5, r1 = 0.030 + 0.006 * wu - 0.014 * smoothstep(0.85, 1.0, wu), sc = mix(0.017, 0.0, smoothstep(0.40, nod, wu));
  // 主脉：前缘最粗，往后一条条散开
  wVe = max(wVe, wgL(wc, 0.0062 - 0.0030 * wu)); wVe = max(wVe, wgL(wc - sc, 0.0030) * step(wu, nod)); wVe = max(wVe, wgL(wc - r1, 0.0040 - 0.0018 * wu)); wVe = max(wVe, wgL(wC - wc, 0.0016));
  float a1 = (wv - mix(0.24, 0.33, smoothstep(0.16, 1.0, wu))) * wC, a2 = (wv - mix(0.27, 0.56, smoothstep(0.18, 0.95, wu))) * wC, a3 = (wv - mix(0.34, 0.78, smoothstep(0.05, 0.86, wu))) * wC, a4 = (wv - mix(0.42, 1.02, smoothstep(0.0, mix(0.66, 0.52, whd), wu))) * wC, a5 = (wv - mix(0.55, 1.05, smoothstep(0.0, mix(0.34, 0.30, whd), wu))) * wC;
  wVe = max(wVe, wgL(a1, 0.0030 - 0.0014 * wu) * smoothstep(0.10, 0.16, wu)); wVe = max(wVe, wgL(a2, 0.0026 - 0.0012 * wu) * smoothstep(0.12, 0.18, wu)); wVe = max(wVe, wgL(a3, 0.0028 - 0.0012 * wu)); wVe = max(wVe, wgL(a4, 0.0028 - 0.0010 * wu) * step(wv, 1.0)); wVe = max(wVe, wgL(a5, 0.0026 - 0.0010 * wu) * step(wv, 1.0));
  // 小横脉：前面像梯子，后面像蜂窝
  float inA = step(wc, r1), lad = wgR(ws, 21.0, 1.0), lad2 = wgR(ws, 27.0, 5.0), mid = step(r1, wc) * step(a1, 0.0); wVe = max(wVe, wgL(lad, 0.0017) * inA * step(0.03, wu)); wVe = max(wVe, wgL(lad2, 0.0013) * mid);
  vec2 cell = vec2(ws, wc) * mix(vec2(34.0, 40.0), vec2(42.0, 52.0), smoothstep(0.35, 1.0, wv)), cw = fwidth(cell); float px = max(cw.x, cw.y), e = wgE(cell); wVe = max(wVe, step(0.0, a1) * mix(clamp((0.036 - e) / max(px, 1e-4) + 0.5, 0.0, 1.0), 0.15, smoothstep(0.25, 0.8, px)));
  float blur = smoothstep(0.10, 0.62, uFl.w * mix(uFl.y, uFl.z, whd) * (0.35 + wu)); wVe *= 1.0 - 0.45 * blur;   // 拍得快：翅脉糊开
  // 翅痣（前缘靠近翅尖那一小块深色）、翅节、翅根的色块
  float st = smoothstep(0.835, 0.842, wu) * smoothstep(0.902, 0.895, wu) * smoothstep(r1 - 0.001, r1 - 0.003, wc) * smoothstep(0.002, 0.005, wc); wK = st * (1.0 - 0.72 * blur); wVe = max(wVe, smoothstep(0.012, 0.007, abs(wu - nod) * 1.1) * step(wc, r1 + 0.002) * (1.0 - 0.7 * blur));
  float basePatch = smoothstep(mix(0.13, 0.24, whd), 0.03, wu + 0.10 * wv + 0.03 * sin(wv * 9.0));
  float fr = pow(1.0 - abs(dot(normalize(vViewPosition), normalize(cross(dFdx(vViewPosition), dFdy(vViewPosition))))), 2.5); vec3 film = 0.5 + 0.5 * cos(6.2832 * (vec3(0.0, 0.36, 0.70) + 1.15 * wu + 0.9 * wv + 1.3 * fr));   // 薄膜的彩光：斜着看、不同厚薄颜色不一样
  vec3 mem = mix(uWc[1], film, 0.45); float am = 0.13 + 0.34 * fr + 0.08 * smoothstep(0.6, 1.0, wu); mem = mix(mem, uWc[2], basePatch * 0.85); am = mix(am, 0.62, basePatch); am += 0.13 * blur;
  diffuseColor.rgb = mix(mem, uWc[0], wVe); diffuseColor.rgb = mix(diffuseColor.rgb, uWc[3], wK); diffuseColor.a = mix(mix(am, 0.93, wVe), 0.94, wK); }
`;
export const WING_SHADOW_V = '#include <common>' + NL + WING_V + NL + 'void main() { vec3 p = position, n = normal; wingAt(p, n); vWing = aWing; vWk = aW2; gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0); }';
export function wingMaterial({ pal = PALS.lake, night = null, GH = 5, key = 'bugw-1' } = {}) {
  const U = { uFl: { value: new THREE.Vector4(0, 0, 0, 0) }, uWg: { value: new THREE.Vector4(0.12, 0.04, 0.5, 0) }, uWc: { value: [new THREE.Color(pal[0]).lerp(new THREE.Color(pal[1]), 0.45), new THREE.Color(pal[6]).lerp(new THREE.Color('#EAF6F4'), 0.72), new THREE.Color(pal[1]), new THREE.Color(pal[4]).lerp(new THREE.Color(pal[1]), 0.15)] }, uWe: { value: new THREE.Vector4(0, 1, 0, 0) }, uWgl: { value: new THREE.Color(pal[7]) } };   // uWe.x＝翅脉自己亮多少、y＝整片淡不淡
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.22, metalness: 0, transparent: true, side: THREE.DoubleSide, depthWrite: false }); m.forceSinglePass = true; m.name = '掠翅蟲的翅膀'; m.customProgramCacheKey = () => key + GH + (night ? 'n' : '');
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U); sh.vertexShader = sh.vertexShader.replace('#include <common>', ['#include <common>', 'varying vec3 vHW;', WING_V].join(NL)).replace('#include <beginnormal_vertex>', 'vec3 objectNormal = normal, wP = position; wingAt(wP, objectNormal); vWing = aWing; vWk = aW2;').replace('#include <begin_vertex>', 'vec3 transformed = wP;').replace('#include <project_vertex>', ['#include <project_vertex>', 'vHW = (modelMatrix * vec4(transformed, 1.0)).xyz;'].join(NL));
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', ['#include <common>', 'varying vec3 vHW; uniform vec3 uWgl;', WING_F].join(NL)); if (night) night(sh, 'vHW', '1.0', 'diffuseColor.rgb', 0.35);
    // 亮的反光要看得到（薄膜很透明，不加的话太阳照到也不会闪）；最后把一张分给几片残影：叠在一起刚好是一张
    sh.fragmentShader = sh.fragmentShader.replace('#include <color_fragment>', ['#include <color_fragment>', WING_COLOR].join(NL)).replace('#include <opaque_fragment>', ['outgoingLight += uWgl * uWe.x * wVe * 0.9;', '{ float hi = dot(reflectedLight.directSpecular + reflectedLight.indirectSpecular, vec3(0.333)); diffuseColor.a = clamp(diffuseColor.a + 0.5 * min(hi, 1.1), 0.0, 0.97) * uWe.y; diffuseColor.a = 1.0 - pow(1.0 - diffuseColor.a, 1.0 / ' + GH.toFixed(1) + '); }', '#include <opaque_fragment>'].join(NL));
  };
  return { m, U };
}

// ───────── 拼起来 ─────────
export function buildBody({ lo = false, night = null, moon, pal = PALS.lake, form = 'cute' } = {}) {
  const GH = lo ? 4 : 6, geo = bugGeometry(lo, form), B = BONES.map(([n]) => { const b = new THREE.Bone(); b.name = n; return b; }); BONES.forEach(([, p, at], i) => { const q = p < 0 ? [0, 0, 0] : BONES[p][2]; B[i].position.set(at[0] - q[0], at[1] - q[1], at[2] - q[2]); if (p >= 0) B[p].add(B[i]); });
  const bm = bodyMaterial({ pal, night, moon }), wm = wingMaterial({ pal, night, GH }), body = new THREE.SkinnedMesh(geo, bm.m), wing = new THREE.Mesh(wingGeometry(lo, GH), wm.m), root = new THREE.Group(); root.name = '掠翅蟲'; body.add(B[0]); root.add(body, wing); root.updateMatrixWorld(true); body.bind(new THREE.Skeleton(B)); body.frustumCulled = wing.frustumCulled = false; wing.renderOrder = 3;
  const qx = new THREE.Quaternion(), eu = new THREE.Euler(), rot = (i, x, y, z) => B[i].quaternion.setFromEuler(eu.set(x, y, z, 'YXZ'));
  // 姿势：t＝时间；curl＝尾巴翘多高（-1～1）；swing＝尾巴往哪边甩；jaw＝嘴张多大；reach＝腿往前伸多少；look＝[头左右, 上下, 歪]
  const pose = ({ t = 0, curl = 0, swing = 0, jaw = 0, reach = 0, look = [0, 0, 0], calm = 1 } = {}) => {
    for (let i = 0; i < 5; i++) rot(4 + i, 0.030 * sin(t * 1.7 - i * 0.7) * calm - 0.012 + curl * [0.10, 0.20, 0.30, 0.34, 0.30][i], 0.022 * sin(t * 1.1 - i * 0.6) * calm + swing * [0.05, 0.10, 0.14, 0.16, 0.16][i], 0);
    rot(1, look[1], look[0], look[2]); const j = 0.06 + 0.05 * sin(t * 2.3) * calm; rot(2, 0, j + 0.62 * jaw, 0); rot(3, 0, -j - 0.62 * jaw, 0);
    for (let s = 0; s < 2; s++) for (let k = 0; k < 3; k++) { const i = 9 + s * 6 + k * 2, sd = s ? -1 : 1, w = 0.035 * sin(t * (1.3 + 0.2 * k) + k * 1.9 + s * 2.6) * calm; rot(i, w - reach * [1.05, 0.85, 0.45][k], 0, sd * (w * 0.8 + reach * [0.30, 0.42, 0.35][k])); rot(i + 1, -w * 1.2 - reach * [0.35, 0.45, 0.75][k], 0, sd * reach * [0.25, 0.35, 0.30][k]); }
  };
  pose({}); return { root, body, wing, B, U: bm.U, W: wm.U, mats: [bm.m, wm.m], pose, GH, shadowU: { uFl: wm.U.uFl, uWg: wm.U.uWg }, shadowV: WING_SHADOW_V, tris: geo.index.count / 3 + wing.geometry.index.count / 3, setPal(p) { p.forEach((c, i) => bm.U.uBc.value[i].set(c)); wm.U.uWc.value[0].set(p[0]).lerp(new THREE.Color(p[1]), 0.45); wm.U.uWc.value[1].set(p[6]).lerp(new THREE.Color('#EAF6F4'), 0.72); wm.U.uWc.value[2].set(p[1]); wm.U.uWc.value[3].set(p[4]).lerp(new THREE.Color(p[1]), 0.15); wm.U.uWgl.value.set(p[7]); } };
}
