// 第 61 层：真的花、真的叶子（2026-12-25）
//   以前花盆、花槽、树脚花圈、吊花篮、窗台的花都是「一张弯弯的花照片」，走近一看就是贴纸。现在一朵朵、一片片都是各自独立的小形状：
//     red 天竺葵＝圆叶子、一球一球的小红花；pink 矮牵牛＝喇叭花；blue 绣球＝大花球；sun 万寿菊＝皱皱的毛球；daisy 雏菊＝白花瓣黄花心；ivy 常春藤＝一片片五裂叶
//     vines＝往下垂的藤；raceme＝紫藤的一串花
//   做法：先排好「哪里长一片叶子、哪里开一朵花」；叶子沿中脉对折、往下卷，花是小圆帽、小喇叭；每片每朵贴上 flora.js 拍的「单片、单朵」近照（灰白的，颜色靠顶点色，所以朵朵不同）
//   三级是同一丛：lv 0 近看、1 十几米外、2 四十米外。每一朵的位置、颜色都一样，远了少一些、大一点、面少一点
//   这个档不认识 three.js（家里那套事先算光的脚本也要用）：每个点只写「贴合图哪一格、格子里的哪里」，由用的人换成真的贴图座标

const { cos, sin, sqrt, abs, min, max, PI, hypot, floor } = Math, TAU = PI * 2, GA = 2.39996;
const clamp = (x, a, b) => min(b, max(a, x)), mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t], mul = (c, k) => [c[0] * k, c[1] * k, c[2] * k];
const unit = (a) => { const l = hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; }, cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const rng = (seed) => { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
const hex = (h) => [1, 3, 5].map((i) => { const c = parseInt(h.slice(i, i + 2), 16) / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; });   // 线性颜色

// ---- 颜色（跟以前的花照片同一套）；TL、TF＝叶子、花的近照本来就偏灰，乘回来 ----
const GR = ['#1d3d1c', '#2c5a26', '#41772f', '#5f9440', '#86b155'].map(hex), green = (j) => { const x = clamp(j, 0, 3.99), i = floor(x); return mix(GR[i], GR[i + 1], x - i); }, TL = 1.62, TF = 1.18;
const C = { redA: hex('#a80f16'), redB: hex('#e02a20'), redC: hex('#e2465a'), pinkA: hex('#d9568f'), pinkB: hex('#f095b9'), pinkD: hex('#c22a78'), white: [0.84, 0.82, 0.78], sunA: hex('#f0a014'), sunB: hex('#e8720c'), sunC: hex('#f8c63a') };
const HYD = [['#3f5fc4', '#9fb6ee'], ['#6d6fd0', '#c3a9ea'], ['#4a78d0', '#b9d2f6'], ['#8a6cc8', '#e0b6e0'], ['#5c86d8', '#c9dcf8'], ['#7a62c0', '#d9b0e6'], ['#8aa8e8', '#e6ecfb']].map((p) => p.map(hex)), WIS = ['#dcc9f4', '#a88be0', '#5c3fae'].map(hex);

// o＝{ v(x, y, z, 法线 x, y, z, 颜色 [r, g, b], 哪一格, u, v（格子里 0～1）, 摆多远, 相位, [离中脉多远 x, y, z]) → 号码, t(a, b, c) }；o.an＝这片叶子的叶柄在哪、o.fi＝第几朵花、o.st＝第几绺藤（窗台花箱共用一份形状，着色器要用；别的地方不理它）
const uvAt = (tile, x, y) => [tile, 0.5 + 0.5 * x, 0.5 + 0.5 * y];   // 近照上的位置：中心 (0, 0)、四边 ±1

// ---- 一片叶子：p 叶柄那头、d 往哪长、n 正面朝哪、L 长、W 半宽；fold＝沿中脉对折、curl＝往背面卷（弧度）；out＝整丛从中心往外的方向（法线带一点，整丛才圆）----
export function leaf(o, q, lv) {
  const t = unit(q.d), k0 = dot(q.n, t), m = unit([q.n[0] - t[0] * k0, q.n[1] - t[1] * k0, q.n[2] - t[2] * k0]), b = cross(t, m), { p, L, W, amp, ph, curl, fold } = q, rc = q.tile, c = mul(q.c, TL), N0 = unit([m[0] * 0.75 + q.out[0] * 0.55, m[1] * 0.75 + q.out[1] * 0.55 + 0.1, m[2] * 0.75 + q.out[2] * 0.55]); o.an = p;
  if (lv) {   // 远一点：四个点、两片，沿中脉折一下的菱形（近照也切成菱形，叶脉还在）
    const w = W * 1.02, e = 0.42, dz = L * curl * 0.4, at = (al, s, lift) => [p[0] + t[0] * al - m[0] * lift + b[0] * s, p[1] + t[1] * al - m[1] * lift + b[1] * s, p[2] + t[2] * al - m[2] * lift + b[2] * s], up = -w * fold, nx = (g) => unit([N0[0] + b[0] * g, N0[1] + b[1] * g, N0[2] + b[2] * g]);
    const A = o.v(...p, ...N0, mul(c, 0.82), ...uvAt(rc, 0, -0.96), amp * 0.6, ph), l = o.v(...at(L * e, -w, up + dz * 0.2), ...nx(-0.3), c, ...uvAt(rc, -0.94, -0.16), amp, ph, -b[0] * w, -b[1] * w, -b[2] * w), r = o.v(...at(L * e, w, up + dz * 0.2), ...nx(0.3), c, ...uvAt(rc, 0.94, -0.16), amp, ph, b[0] * w, b[1] * w, b[2] * w), z = o.v(...at(L * 0.97, 0, dz), ...N0, c, ...uvAt(rc, 0, 0.95), amp * 1.2, ph);
    o.t(A, r, z); o.t(A, z, l); return;
  }
  const nv = q.nv || 2, id = [];
  for (let j = 0; j <= nv; j++) {
    const v = j / nv, th = curl * v, al = abs(curl) < 1e-3 ? L * v : (L * sin(th)) / curl, dz = abs(curl) < 1e-3 ? 0 : (L * (1 - cos(th))) / curl, ct = cos(th), st = sin(th);
    for (let i = -1; i <= 1; i++) { const w = abs(i) * W * fold, s = i * W, g = -i * fold * 0.7; id.push(o.v(p[0] + t[0] * al - m[0] * (dz - w * ct) + b[0] * s, p[1] + t[1] * al - m[1] * (dz - w * ct) + b[1] * s, p[2] + t[2] * al - m[2] * (dz - w * ct) + b[2] * s, ...unit([N0[0] * ct + t[0] * st * 0.7 + b[0] * g, N0[1] * ct + t[1] * st * 0.7 + b[1] * g, N0[2] * ct + t[2] * st * 0.7 + b[2] * g]), j ? c : mul(c, 0.82), ...uvAt(rc, i, v * 2 - 1), amp * (0.6 + 0.6 * v), ph, b[0] * s, b[1] * s, b[2] * s)); }
  }
  for (let j = 0; j < nv; j++) for (let i = 0; i < 2; i++) { const a = j * 3 + i; o.t(id[a], id[a + 1], id[a + 4]); o.t(id[a], id[a + 4], id[a + 3]); }
}

// ---- 一顶小帽子（花球、喇叭、花盘都用它）：中心一点 + 几圈点。rings＝[[照片上离中心几成, 真的离中心几成, 高几成, 明暗], …]，第一个是中心 ----
function cap(o, { p, n, R, tile, c, ci, out, amp, ph, spin = 0, sides, rings, k = 0.5 }) {
  const N = unit(n), a0 = unit(cross(abs(N[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0], N)), b0 = cross(N, a0), rc = tile, S = [N[0] * 0.7 + out[0] * 0.35, N[1] * 0.7 + out[1] * 0.35 + 0.08, N[2] * 0.7 + out[2] * 0.35], id = [], tw = sides === 4 ? PI / 4 : 0;
  rings.forEach(([rt, r, h, g = 1], j) => { const nn = j ? sides : 1; for (let i = 0; i < nn; i++) { const a = (i / sides) * TAU + tw, x = cos(a + spin), y = sin(a + spin), d = [a0[0] * x + b0[0] * y, a0[1] * x + b0[1] * y, a0[2] * x + b0[2] * y], kk = j ? k * min(1, r * 1.2) : 0; id.push(o.v(p[0] + (d[0] * r + N[0] * h) * R, p[1] + (d[1] * r + N[1] * h) * R, p[2] + (d[2] * r + N[2] * h) * R, ...unit([S[0] + d[0] * kk, S[1] + d[1] * kk, S[2] + d[2] * kk]), mul(ci && j < rings.length - 1 ? ci : c, g), ...uvAt(rc, cos(a) * rt, sin(a) * rt), amp, ph)); } });
  for (let i = 0; i < sides; i++) o.t(id[0], id[1 + i], id[1 + ((i + 1) % sides)]);
  for (let j = 2; j < rings.length; j++) for (let i = 0; i < sides; i++) { const a = 1 + (j - 2) * sides + i, b = 1 + (j - 2) * sides + ((i + 1) % sides); o.t(id[a], id[a + sides], id[b + sides]); o.t(id[a], id[b + sides], id[b]); }
}
// 花球：扁的圆顶，这里鼓一块、那里凹一块（真的花球是一小把一小把挤成的，不是正圆的球）。v＝往哪边（x、y＝绕着花心，z＝朝外），回那个方向离花心几个半径
const lump = (sd, fl) => { const a = sd * 41, b = sd * 73, c = sd * 19; return (x, y, z) => { const k = 1 + 0.085 * sin(x * 3.9 + a) * cos(y * 3.3 + b) + 0.075 * sin(y * 4.7 + z * 3.1 + c) + 0.05 * sin((x + y) * 8.3 + z * 5.0 + b); return [x * k, y * k, z * k * fl]; }; };
function dome(o, { p, n, R, tile, c, ci, out, amp, ph, sd, sides, deg, fl, dk = 0.6, rt0 = 0.84 }) {   // 贴着花球近照的圆顶：里面垫底、远看用
  const N = unit(n), a0 = unit(cross(abs(N[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0], N)), b0 = cross(N, a0), L = lump(sd, fl), id = [], e = deg[deg.length - 1], at = (x, y, z) => [0, 1, 2].map((k) => a0[k] * x + b0[k] * y + N[k] * z);
  [0, ...deg].forEach((d, j) => { const nn = j ? sides : 1, r = sin((d * PI) / 180), z = cos((d * PI) / 180); for (let i = 0; i < nn; i++) {
    const a = ((i + (j % 2) * 0.5) / sides) * TAU + sd * 6, x = cos(a) * r, y = sin(a) * r, q = at(...L(x, y, z)), v = at(x, y, z / fl), g = (1 - (1 - dk) * clamp((d - 50) / 65, 0, 1)) * (0.9 + 0.2 * (((i * 0.618 + j * 0.37 + sd) % 1 + 1) % 1)), rt = (d / e) * rt0;
    id.push(o.v(p[0] + q[0] * R, p[1] + q[1] * R, p[2] + q[2] * R, ...unit([v[0] * 0.8 + out[0] * 0.3, v[1] * 0.8 + out[1] * 0.3 + 0.08, v[2] * 0.8 + out[2] * 0.3]), mul(j < 2 ? ci : c, g), ...uvAt(tile, cos(a - sd * 6) * rt, sin(a - sd * 6) * rt), amp, ph));
  } });
  for (let i = 0; i < sides; i++) o.t(id[0], id[1 + i], id[1 + ((i + 1) % sides)]);
  for (let j = 1; j < deg.length; j++) for (let i = 0; i < sides; i++) { const A = 1 + (j - 1) * sides, B = A + sides, i1 = (i + 1) % sides; if (j % 2) { o.t(id[A + i], id[B + i], id[A + i1]); o.t(id[A + i1], id[B + i], id[B + i1]); } else { o.t(id[A + i], id[B + i], id[B + i1]); o.t(id[A + i], id[B + i1], id[A + i1]); } }
}
// 近看的小花怎么排：一朵挤着一朵，中间凹下去、每片花瓣各翘各的；有的凸出来、有的陷进去，越陷进去、越靠底下越暗
//   全部用花球自己的座标（x、y＝绕着花心，z＝朝外；单位＝花球半径）。回 [{ p: 五个点, n: 五个朝向, uv: 五个近照位置, s: 五个深浅, m: 颜色挑哪一段 0～1 }]；窗台花箱（winflora.js）也用这一份
export function florets(sd, n, s0, end, fl) {
  const L = lump(sd, fl), Q = rng(Math.round(sd * 1e6) + 5), y1 = cos((end * PI) / 180), out = [], W = 0.85;
  for (let i = 0; i < n; i++) {
    const t = (i + 0.5 + (Q() - 0.5) * 0.9) / n, z = 1 - (1 - y1) * t, q = sqrt(max(0, 1 - z * z)), a = i * GA + sd * 9 + (Q() - 0.5) * 0.7, h = Q(), h2 = Q(), x = cos(a) * q, y = sin(a) * q, e = L(x, y, z), r = 0.9 + 0.17 * h, dn = clamp((z - y1) / 0.75, 0, 1), g = (0.62 + 0.38 * dn) * (0.72 + 0.4 * h), s = s0 * (0.78 + 0.42 * h2) * (0.84 + 0.16 * dn);
    const N = unit([x + (Q() - 0.5) * W, y + (Q() - 0.5) * W, z * 0.9 / fl + (Q() - 0.5) * 0.4]), a0 = unit(cross(abs(N[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0], N)), b0 = cross(N, a0), c = [e[0] * r, e[1] * r, e[2] * r], sp = Q() * 6, o = { p: [c], n: [N], uv: [[0, 0]], s: [g * 0.86], m: clamp(0.02 + 0.46 * h2 + 0.3 * z, 0, 1) };
    for (let j = 0; j < 4; j++) { const b = sp + (j * PI) / 2, w = 1.36 * (0.92 + 0.16 * Q()), u = cos(b) * w, v = sin(b) * w, up = 0.1 + 0.52 * Q() * Q() + (Q() < 0.22 ? -0.3 : 0), d = [0, 1, 2].map((k) => a0[k] * u + b0[k] * v); o.p.push([0, 1, 2].map((k) => c[k] + (d[k] + N[k] * up) * s)); o.n.push(unit([0, 1, 2].map((k) => N[k] - d[k] * up * 0.9))); o.uv.push([j === 0 || j === 3 ? 1 : -1, j < 2 ? 1 : -1]); o.s.push(g * (0.9 + 0.24 * Q())); }
    out.push(o);
  }
  return out;
}
// 一朵小花：一张小方片，两个角往上翘一点
function chip(o, p, n, s, spin, tile, c, out, amp, ph) {
  const N = unit(n), a0 = unit(cross(abs(N[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0], N)), b0 = cross(N, a0), rc = tile, id = [];
  for (let i = 0; i < 4; i++) { const a = spin + (i * PI) / 2, x = cos(a) * 1.414, y = sin(a) * 1.414, d = [a0[0] * x + b0[0] * y, a0[1] * x + b0[1] * y, a0[2] * x + b0[2] * y], u = i === 0 || i === 3 ? 1 : -1, w = i < 2 ? 1 : -1, h = i % 2 ? 0.22 : 0.02; id.push(o.v(p[0] + (d[0] + N[0] * h) * s, p[1] + (d[1] + N[1] * h) * s, p[2] + (d[2] + N[2] * h) * s, ...unit([N[0] * 0.7 + out[0] * 0.35 + d[0] * 0.2, N[1] * 0.7 + out[1] * 0.35 + d[1] * 0.2 + 0.08, N[2] * 0.7 + out[2] * 0.35 + d[2] * 0.2]), c, ...uvAt(rc, u, w), amp, ph)); }
  o.t(id[0], id[1], id[2]); o.t(id[0], id[2], id[3]);
}
// 一根细茎：三角柱
export function stem(o, a, b, r0, r1, c, amp, ph) { const d = unit([b[0] - a[0], b[1] - a[1], b[2] - a[2]]), s = unit(cross(d, abs(d[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0])), t = cross(d, s), id = []; o.an = a; for (const [p, r, k] of [[a, r0, 0.3], [b, r1, 1]]) for (let i = 0; i < 3; i++) { const x = cos((i * TAU) / 3), y = sin((i * TAU) / 3), n = [s[0] * x + t[0] * y, s[1] * x + t[1] * y, s[2] * x + t[2] * y]; id.push(o.v(p[0] + n[0] * r, p[1] + n[1] * r, p[2] + n[2] * r, ...n, c, 'white', 0.5, 0.5, amp * k, ph)); } for (let i = 0; i < 3; i++) { const j = (i + 1) % 3; o.t(id[i], id[j], id[3 + j]); o.t(id[i], id[3 + j], id[3 + i]); } }

// ---- 每一种花怎么开（照远近换三种画法）----
// 花球（绣球、天竺葵）。n0＝近看几朵小花、s0＝一朵多大（几个半径）、n1＝十几米外剩几朵、end＝包到离顶几度、fl＝压扁几成、gap＝缝里多暗
const headOf = (tile, chipTile, { n0, s0, n1, end, fl, gap }) => (o, f, lv) => {
  const { p, out, R, amp, ph, sd, col } = f, ax = f.n, base = { p, n: ax, out, amp, ph, sd, tile, fl };
  if (lv > 1) return dome(o, { ...base, R: R * 1.03, c: mul(col(0.2), TF), ci: mul(col(0.55), TF), sides: 6, deg: [46, 86, end + 6] });
  dome(o, { ...base, R: R * (lv ? 0.93 : 0.8), c: mul(col(0.25), TF * (lv ? 0.8 : gap)), ci: mul(col(0.55), TF * (lv ? 0.94 : gap * 1.15)), sides: lv ? 7 : 8, deg: lv ? [48, end] : [42, 84, end + 8], dk: 0.5 });
  const N = unit(ax), a0 = unit(cross(abs(N[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0], N)), b0 = cross(N, a0), at = (u) => [0, 1, 2].map((k) => a0[k] * u[0] + b0[k] * u[1] + N[k] * u[2]);
  if (!lv) { for (const q of florets(sd, n0, s0, end, fl)) { const cc = mul(col(q.m), TF), id = q.p.map((v, j) => { const g = at(v), m = at(q.n[j]); return o.v(p[0] + g[0] * R, p[1] + g[1] * R, p[2] + g[2] * R, ...unit([m[0] * 0.8 + out[0] * 0.24, m[1] * 0.8 + out[1] * 0.24 + 0.06, m[2] * 0.8 + out[2] * 0.24]), mul(cc, q.s[j]), ...uvAt(chipTile, ...q.uv[j]), amp, ph); }); for (let j = 0; j < 4; j++) o.t(id[0], id[1 + j], id[1 + ((j + 1) % 4)]); } return; }
  const L = lump(sd, fl), Q = rng(Math.round(sd * 1e6) + 5), y1 = cos((end * PI) / 180);
  for (let i = 0; i < n1; i++) {   // 十几米外：少几朵、大一点，一朵两片
    const t = (i + 0.5 + (Q() - 0.5) * 0.9) / n1, y = 1 - (1 - y1) * t, q = sqrt(max(0, 1 - y * y)), a = i * GA + sd * 9 + (Q() - 0.5) * 0.7, h = Q(), h2 = Q(), x = cos(a) * q, z = sin(a) * q, g = at(L(x, z, y)), r = 0.87 + 0.1 * h, dn = clamp((y - y1) / 0.75, 0, 1);
    chip(o, [p[0] + g[0] * R * r, p[1] + g[1] * R * r, p[2] + g[2] * R * r], at([x + (Q() - 0.5) * 0.45, z + (Q() - 0.5) * 0.45, y / fl * 0.9]), R * s0 * 1.38 * (0.78 + 0.42 * h2) * (0.84 + 0.16 * dn), Q() * 6, chipTile, mul(col(clamp(0.02 + 0.46 * h2 + 0.3 * y, 0, 1)), TF * 1.04 * (0.62 + 0.38 * dn) * (0.74 + 0.36 * h)), out, amp, ph);
  }
};
// 花盘（矮牵牛、万寿菊、雏菊）：r0 近、r1 中、r2 远
const faceOf = (tile, r0, s0, r1, s1, r2, s2 = 4, k = 0.4) => (o, f, lv) => cap(o, { p: f.p, n: f.n, R: f.R, tile, c: mul(f.c, TF), out: f.out, amp: f.amp, ph: f.ph, spin: f.sd * 6, sides: lv > 1 ? s2 : lv ? s1 : s0, rings: lv > 1 ? r2 : lv ? r1 : r0, k });
const BLOOM = {
  win: (o, f, lv) => o.head(f, lv),
  red: headOf('hRed', 'fRed', { n0: 42, s0: 0.33, n1: 14, end: 108, fl: 0.82, gap: 0.42 }), blue: headOf('hBlue', 'fBlue', { n0: 104, s0: 0.21, n1: 28, end: 116, fl: 0.76, gap: 0.4 }),
  pink: faceOf('hPink', [[0, 0, -0.62, 0.9], [0.4, 0.36, -0.2], [0.98, 1, 0.02]], 8, [[0, 0, -0.45], [1, 1.02, 0.02]], 6, [[0, 0, -0.3], [1.36, 1.36, 0.02]]),
  sun: faceOf('hSun', [[0, 0, 0.5], [0.55, 0.52, 0.42], [0.98, 1, 0]], 8, [[0, 0, 0.5], [1, 1.02, 0]], 6, [[0, 0, 0.45], [1.36, 1.36, 0]], 4, 0.7),
  daisy: faceOf('hDaisy', [[0, 0, 0.12], [0.3, 0.3, 0.05], [0.98, 1, -0.04]], 8, [[0, 0, 0.1], [1, 1.02, -0.02]], 6, [[0, 0, 0.08], [1.36, 1.36, 0]]),
};

// 每一种长什么样：叶子（哪一格、几片、多长、半宽几成、多绿）、花（几朵、多大、最低长在多高、往外探多少）；nv＝近看一片分几段
const KIND = {
  red: { tile: 'oneR', nl: 104, L: 0.09, w: 0.5, g: 1.7, top: 0.74, nf: 15, R: 0.054, lo: 0.2, stalk: 1.02, nv: 2, fold: 0.12, curl: 0.45, stem: 0.0042 },
  pink: { tile: 'oneO', nl: 150, L: 0.076, w: 0.36, g: 1.9, top: 0.88, nf: 44, R: 0.048, lo: 0.0, stalk: 1.06, nv: 1, fold: 0.22, curl: 0.5 },
  blue: { tile: 'oneH', nl: 66, L: 0.138, w: 0.4, g: 1.5, top: 0.84, nf: 11, R: 0.092, lo: 0.1, stalk: 0.93, nv: 2, fold: 0.22, curl: 0.6, vary: 0.62, collar: 4 },
  sun: { tile: 'oneO', nl: 180, L: 0.086, w: 0.21, g: 1.8, top: 0.86, nf: 30, R: 0.047, lo: 0.08, stalk: 1.04, nv: 1, fold: 0.3, curl: 0.7 },
  daisy: { tile: 'oneO', nl: 180, L: 0.09, w: 0.17, g: 2.0, top: 0.8, nf: 40, R: 0.041, lo: 0.1, stalk: 1.06, nv: 1, fold: 0.3, curl: 0.6, stem: 0.0022 },
  ivy: { tile: 'oneI', nl: 104, L: 0.092, w: 0.5, g: 1.5, top: 0.98, nf: 0, R: 0, lo: 0, stalk: 1, nv: 2, fold: 0.16, curl: 0.45 },
  wleaf: { tile: 'oneO', nl: 96, L: 0.1, w: 0.25, g: 1.9, top: 0.98, nf: 0, R: 0, lo: 0, stalk: 1, nv: 1, fold: 0.28, curl: 0.5 },   // 紫藤的叶子
  win: { tile: 'oneO', nl: 78, L: 0.1, w: 0.42, g: 1.8, top: 0.8, nf: 8, R: 0.046, lo: 0.06, stalk: 1.0, nv: 1, fold: 0.2, curl: 0.5, stem: 0.003 },   // 窗台花箱（winflora.js）：花头由那边画
  box: { tile: 'oneO', nl: 150, L: 0.05, w: 0.3, g: 1.2, top: 0.98, nf: 0, R: 0, lo: 0, stalk: 1, nv: 1, fold: 0.25, curl: 0.4 },
};
export const KINDS = Object.keys(KIND);

// 里面垫的一团：贴「叶子毯」的圆顶，暗的；外面的叶子中间露出来的就是它（不会一眼看穿，也不会看到黑疙瘩）
function core(o, { x, y, z, r, h, a0, lv, amp, ph, c, rz = r }) {
  const ns = lv > 1 ? 6 : 8, rc = 'carL', id = []; o.an = null; const RG = lv > 1 ? [[0.99, 0.0], [0.72, 0.68]] : [[0.96, -0.04], [0.98, 0.34], [0.68, 0.78]], top = o.v(x, y + h, z, 0, 1, 0, c, ...uvAt(rc, 0, RG.length % 2 ? 0.3 : -0.3), amp * 0.5, ph);
  RG.forEach(([q, e], j) => { for (let i = 0; i < ns; i++) { const a = (i / ns) * TAU + a0, w = 0.94 + 0.1 * sin(i * 2.7 + a0 * 5 + j); id.push(o.v(x + cos(a) * r * q * w, y + h * e, z + sin(a) * rz * q * w, cos(a), 0.25 + e, sin(a), mul(c, 0.45 + 0.6 * max(0, e)), ...uvAt(rc, i % 2 ? 0.95 : -0.95, j % 2 ? 0.95 : -0.95), amp * 0.4 * max(0, e), ph)); } });
  const L = RG.length - 1; for (let j = 0; j < L; j++) for (let i = 0; i < ns; i++) { const a = j * ns + i, b = j * ns + ((i + 1) % ns); o.t(id[a], id[a + ns], id[b + ns]); o.t(id[a], id[b + ns], id[b]); } for (let i = 0; i < ns; i++) o.t(id[L * ns + i], top, id[L * ns + ((i + 1) % ns)]);
}

// ================= 一丛 =================
// 脚下中心 (x, y, z)、半径 r（rz＝z 方向的半径，长条形的花槽用）、高 h（米）；seed 决定长相；lv 0/1/2；k＝疏密（1＝平常，照半径 0.26 高 0.42 的一丛算）；big＝叶子和花放大几倍；amp＝随风摆多远
export function bush(o, kind, { x, y, z, r, h, rz = r, seed = 1, lv = 0, k = 1, big = 1, amp = 0.012, flowers = 1, tint = null, fall = null }) {
  const K = KIND[kind], R = rng(Math.round(seed * 7919) + kind.charCodeAt(0) * 131 + kind.length * 17), ph0 = seed * 3.1, a0 = R() * TAU, tn = tint || [1, 1, 1], tm = (c) => [c[0] * tn[0], c[1] * tn[1], c[2] * tn[2]];
  core(o, { x, y, z, r: r * 0.8, rz: rz * 0.8, h: h * K.top * 0.84, a0, lv, amp, ph: ph0, c: tm(mul(green(K.g - 0.5), lv > 1 ? 1.9 : lv >= 1 ? 1.35 : 1.05)) });
  const nl = Math.round(K.nl * k), sk = lv > 1 ? 4 : lv >= 1 ? 2 : 1, gz = lv > 1 ? 1.75 : lv >= 1 ? 1.3 : lv ? 1.08 : 1;   // lv＝0.5：叶子一片不少，只是一片两面、没有细茎（窗台花箱十来米用）
  for (let i = 0; i < nl; i++) {   // 叶子：一圈圈往上叠，像瓦片一样往外往下搭
    const f = (i + 0.5) / nl, a = a0 + i * GA + (R() - 0.5) * 0.6, el = Math.asin(clamp(-0.04 + 1.02 * f, -0.04, 1)), ce = cos(el), se = sin(el), rr = 0.8 + 0.22 * R(), s = big * (0.72 + 0.5 * R()), tw = (R() - 0.5) * 2.2, up = R(), v = R(), cu = R(), v2 = R(); if (i % sk) continue;
    const ca = cos(a), sa = sin(a), out = unit([ca * ce, 0.12 + se, sa * ce]), dn = [ca * se, -ce, sa * se], sd = [-sa, 0, ca], L = K.L * s * gz, W = L * K.w * (0.88 + 0.24 * v2);
    const d = [0, 1, 2].map((j) => out[j] * (0.35 + 0.5 * up) + dn[j] * (0.62 - 0.5 * up) + sd[j] * tw * 0.75 + (fall ? fall[j] * (0.5 + 0.6 * v) : 0)), n = [out[0] * 0.8 + (v - 0.5) * 0.7, out[1] * 0.8 + 0.42 + (v2 - 0.5) * 0.3, out[2] * 0.8 + (cu - 0.5) * 0.7], e = unit(d), bk = L * 0.3;
    const p = [x + ca * ce * r * rr - e[0] * bk, y + h * K.top * max(0.02, se) * rr - e[1] * bk, z + sa * ce * rz * rr - e[2] * bk], ao = clamp(0.5 + 0.34 * se + 1.1 * (rr - 0.86) + 0.22 * (up - 0.4), 0.36, 1.12);
    leaf(o, { p, d, n, L, W, c: tm(mul(green(K.g + (v - 0.5) * 1.6 + 0.6 * se), ao)), tile: K.tile, curl: K.curl * (0.3 + 1.2 * cu), fold: K.fold * (0.5 + up), out, amp: amp * (0.5 + 0.7 * se), ph: ph0 + i * 0.7, nv: K.nv }, lv);
  }
  const nf = Math.round(K.nf * k * flowers), sf = lv > 1 && nf > 24 ? 2 : 1, gf = sf > 1 ? 1.36 : 1;
  for (let i = 0; i < nf; i++) {   // 花：在外皮上，脸往外、往上
    const f = (i + 0.5) / nf, a = a0 + 1.1 + i * GA + (R() - 0.5) * 0.5, el = Math.asin(clamp(K.lo + (0.99 - K.lo) * f, 0, 1)), ce = cos(el), se = sin(el), j1 = R(), j2 = R(), j3 = R(), sd = R(); if (i % sf) continue;
    const ca = cos(a), sa = sin(a), out = unit([ca * ce, 0.18 + se, sa * ce]), q = K.stalk * (0.95 + 0.13 * j1), p = [x + ca * ce * r * q, y + h * (0.07 + 0.93 * se) * q, z + sa * ce * rz * q], ao = 0.78 + 0.24 * se, B = { p, n: [out[0] + (j2 - 0.5) * 0.6, out[1] + 0.2, out[2] + (j3 - 0.5) * 0.6], out, R: K.R * big * gf * (K.vary ? 1.14 - K.vary * j2 * j2 : 0.84 + 0.32 * j2), amp: amp * (0.8 + 0.6 * se), ph: ph0 + i * 1.3, sd };
    if (kind === 'red') { const c = mul(i % 5 === 3 ? C.redC : mix(C.redA, C.redB, 0.25 + 0.75 * j3), ao), hi = [c[0] * 1.12, c[1] * 1.7 + 0.015, c[2] * 1.7 + 0.015]; B.col = (h2) => mix(c, hi, h2); } else if (kind === 'pink') B.c = mul(j3 < 0.24 ? C.white : i % 7 === 3 ? C.pinkD : mix(C.pinkA, C.pinkB, sd), ao); else if (kind === 'blue') { const [A, D] = HYD[(i + floor(seed * 3)) % 7]; B.col = (h2) => mul(mix(A, D, h2), ao); } else if (kind === 'sun') B.c = mul(mix(i % 3 ? C.sunA : C.sunB, C.sunC, j3 * 0.7), ao); else B.c = mul(C.white, ao * 1.04);
    o.fi = i; if (!lv && K.stem) stem(o, [x + ca * ce * r * 0.5, y + h * (0.1 + 0.5 * se), z + sa * ce * rz * 0.5], [p[0] - out[0] * B.R * 0.4, p[1] - out[1] * B.R * 0.4, p[2] - out[2] * B.R * 0.4], K.stem, K.stem * 0.75, mul(GR[2], 0.8), amp, ph0 + i * 1.3);
    BLOOM[kind](o, B, lv); o.fi = -1;
    if (K.collar && lv < 2) { const N = unit(B.n), a1 = unit(cross(abs(N[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0], N)), b1 = cross(N, a1); for (let q = 0; q < K.collar - lv; q++) { const t = sd * 9 + q * TAU / (K.collar - lv) + (j3 - 0.5), e = [0, 1, 2].map((k2) => a1[k2] * cos(t) + b1[k2] * sin(t)), g = ((q * 0.618 + sd) % 1 + 1) % 1; leaf(o, { p: [0, 1, 2].map((k2) => p[k2] - N[k2] * B.R * 0.62 + e[k2] * B.R * 0.3), d: [0, 1, 2].map((k2) => e[k2] + N[k2] * (0.05 + 0.3 * g)), n: [0, 1, 2].map((k2) => N[k2] + (k2 === 1 ? 0.35 : 0) - e[k2] * 0.2), L: B.R * (1.25 + 0.5 * g), W: B.R * (0.5 + 0.2 * g), c: tm(mul(green(K.g + 0.3 + 1.1 * (g - 0.5)), ao * 0.86)), tile: K.tile, curl: 0.5 + 0.5 * g, fold: 0.2, out, amp: amp * 0.8, ph: ph0 + i, nv: 2 }, lv); } }   // 花球底下托着的几片叶子
  }
}

// ================= 往下垂的藤 =================
// 从 (x, y, z) 往外 (ox, oz 方向) 翻过边沿往下垂；n 绺、总宽 w、最长 len；lip＝边沿往外多宽
export function vines(o, { x, y, z, ox, oz, w, len, n = 4, seed = 1, lv = 0, big = 1, amp = 0.02, lip = 0.05 }) {
  const R = rng(Math.round(seed * 6151) + 77), sx = -oz, sz = ox;
  for (let s = 0; s < n; s++) {
    const f = n > 1 ? s / (n - 1) - 0.5 : 0, u = f * w + (R() - 0.5) * 0.06, L = len * (0.5 + 0.55 * R()), sw = (R() - 0.5) * 0.4, m = max(3, Math.round(L / (0.036 * big))), ph = seed * 2.3 + s * 1.7; let prev = null; o.st = s;
    for (let i = 0; i <= m; i++) {
      const t = i / m, d = t * L, q = lip * min(1, d / 0.05) + 0.018 * sin(t * 5 + s), p = [x + sx * (u + sw * t * t * L) + ox * q, y - max(0, d - 0.04) + 0.012 * (1 - min(1, d / 0.04)), z + sz * (u + sw * t * t * L) + oz * q], a1 = R(), a2 = R(), a3 = R(), a4 = R();
      if (!lv && prev && i % 3 === 0) { stem(o, prev, p, 0.0026, 0.0021, [0.1, 0.13, 0.045], amp * t, ph); prev = p; } else if (!prev) prev = p; const sk = lv > 1 ? 3 : lv >= 1 ? 2 : 1; if (i % sk) continue;
      const sd = floor(i / sk) % 2 ? 1 : -1, sc = big * (1 - 0.42 * t) * (0.8 + 0.4 * a1) * (lv > 1 ? 1.65 : lv >= 1 ? 1.35 : lv ? 1.08 : 1), dr = [sx * sd * (0.5 + 0.6 * a2) + ox * 0.3, -0.8, sz * sd * (0.5 + 0.6 * a2) + oz * 0.3], nn = [ox * 0.95 + sx * (a3 - 0.5) * 1.0, 0.42 + 0.4 * (a4 - 0.5), oz * 0.95 + sz * (a3 - 0.5) * 1.0];
      leaf(o, { p, d: dr, n: nn, L: 0.07 * sc, W: 0.07 * sc * 0.5, c: mul(green(1.0 + 1.5 * t + 0.9 * a4), 0.7 + 0.36 * a3), tile: 'oneI', curl: 0.3 + 0.5 * a2, fold: 0.18 * a1, out: [ox, 0.2, oz], amp: amp * (0.2 + t), ph, nv: 1 }, lv);
    }
  }
}

// ================= 紫藤的一串 =================
// 从 (x, y, z) 往下垂 len 米；上面开了的浅、下面花苞深
export function raceme(o, { x, y, z, len, seed = 1, lv = 0, amp = 0.04, big = 1 }) {
  const R = rng(Math.round(seed * 4733) + 11), ph = seed * 2.7, bend = (R() - 0.5) * 0.12, bz = (R() - 0.5) * 0.12, n = Math.round(((lv > 1 ? 18 : lv ? 38 : 92) * len) / 0.6), at = (f) => [x + bend * f * f, y - len * f, z + bz * f * f], tint = 0.9 + 0.2 * R(), gz = lv > 1 ? 2.2 : lv ? 1.5 : 1;
  if (!lv) for (let i = 0; i < 4; i++) stem(o, at(i / 4), at((i + 1) / 4), 0.003, 0.002, [0.16, 0.2, 0.08], (amp * i) / 4, ph);
  for (let i = 0; i < n; i++) {
    const f = Math.pow((i + 0.5) / n, 0.86), a = i * GA + seed, h = (i * 0.618) % 1, rad = 0.066 * big * (1 - 0.84 * Math.pow(f, 1.35)), p0 = at(f), d = [cos(a), sin(a)], s = (0.021 - 0.0105 * f) * big * gz * (0.85 + 0.3 * h), c = mul(mix(mix(WIS[0], WIS[1], clamp(f * 1.5, 0, 1)), WIS[2], clamp(f * 1.8 - 0.8, 0, 1)), tint * TF * (0.8 + 0.32 * h));
    chip(o, [p0[0] + d[0] * rad, p0[1], p0[2] + d[1] * rad], [d[0] + (h - 0.5) * 0.5, 0.25 - 0.5 * f, d[1] + (0.5 - h) * 0.5], s, PI / 4 + (h - 0.5) * 0.7, 'fWist', c, [d[0], 0.2, d[1]], amp * f, ph);
  }
}
