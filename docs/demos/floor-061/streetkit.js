// 第 61 层：街上小东西的精细版（2026-12-23，他＝第 41 层）
//   dress.js 在镜头 26 m 内用这里的，再远用原来的省面版。全部自己写的；颜色＝赛尔姆堡的白石、王蓝、深蓝铁、金铜。
//   每个 draw 函数：k＝props.js 的 solidKit（只搭硬的部分；花、旗、伞布这些软的在 dress.js 里搭），座标＝脚下是原点、y 朝上
import { solidKit, MC, tint, shade, mixC, V, catenary, arcPts, matCodes } from './props.js';

const { sin, cos, pow, abs, min, max, PI } = Math, TAU = PI * 2, lerp = (a, b, t) => a + (b - a) * t;
export const S = {
  iron: tint('#22364F', MC.iron), ironD: tint('#1A283A', MC.iron), gold: tint('#D8A640', MC.gold), brass: tint('#B98A3A', MC.gold),
  stone: tint('#DDD8CC', MC.stone), stoneL: tint('#E9E4D8', MC.stone), stoneD: tint('#BDB7AA', MC.stone), marble: tint('#EFEBE2', MC.glaze), soil: tint('#4A3526'),
  oak: tint('#A9713F', MC.wood), oak2: tint('#96612F', MC.wood), oak3: tint('#BB8450', MC.wood), dark: tint('#6A432A', MC.wood), pine: tint('#C79B65', MC.wood), pine2: tint('#B78753', MC.wood),
  glaze: tint('#F0EDE4', MC.glaze), blue: tint('#24509A', MC.glaze), blueD: tint('#1B3C78', MC.glaze), blueL: tint('#6E9FD0', MC.glaze),
  rope: tint('#CDB184', MC.rope), cloth: tint('#2B4F96', MC.cloth), cream: tint('#EDE7DA', MC.cloth), goldC: tint('#D8A640', MC.cloth), glass: tint('#E8C078'),
  apple: tint('#B8322C', MC.glaze), apple2: tint('#D9A93C', MC.glaze), apple3: tint('#8DA83A', MC.glaze), leaf: tint('#4F7B3A', MC.paint), cake: tint('#E3B77A', MC.paint), icing: tint('#F7F0E4', MC.glaze), berry: tint('#A8283A', MC.glaze), tea: tint('#6B3A1E', MC.glaze),
};
const W0 = (x, y, z, ry) => { const c = cos(ry), n = sin(ry); return (a, h, b) => [x + a * c + b * n, y + h, z - a * n + b * c]; };   // 本地 → 样板座标
const pin = (k, col, p, r, n) => k.disc(col, p, r, n, 6);

// ---- 长椅：弧形椅背、圆角木条，两头铸铁卷花扶手，中间一只脚，每条木条都有铜螺丝（长 1.9、人朝 +z 坐）----
export function bench(k) {
  const W = [S.oak, S.oak3, S.oak2, S.oak, S.oak3], L = 1.9;
  const seat = [[-0.17, 0.452, -0.03], [-0.06, 0.447, 0], [0.05, 0.446, 0.02], [0.16, 0.45, 0.05], [0.262, 0.44, 0.26]], back = [[-0.235, 0.575, -0.1], [-0.262, 0.7, -0.17], [-0.296, 0.825, -0.24], [-0.34, 0.945, -0.33]];
  seat.forEach(([z, y, r], i) => k.rbox(W[i], 0, y, z, L, 0.034, 0.1, { b: 0.011, rx: r }));
  back.forEach(([z, y, r], i) => k.rbox(W[(i + 1) % 5], 0, y, z, L, 0.108, 0.03, { b: 0.011, rx: r }));
  for (const x of [-0.84, 0, 0.84]) {
    const T = (pts, r, sq = [1, 0.62]) => k.tube(S.iron, pts.map(([z, y]) => [x, y, z]), r, 6, { squash: null });
    T([[-0.36, -0.02], [-0.3, 0.12], [-0.245, 0.28], [-0.235, 0.43], [-0.255, 0.56], [-0.29, 0.72], [-0.33, 0.87], [-0.375, 1.0]], (t) => 0.026 - 0.006 * t);   // 后腿连椅背
    T([[-0.24, 0.425], [-0.1, 0.415], [0.08, 0.415], [0.22, 0.42], [0.285, 0.4], [0.3, 0.34], [0.265, 0.24], [0.25, 0.12], [0.3, -0.02]], () => 0.022);   // 座架连前腿
    T([[-0.2, 0.3], [-0.08, 0.21], [0.08, 0.21], [0.23, 0.3]], () => 0.013);
    T(arcPts(12, (f) => { const a = f * TAU * 1.1, r = 0.055 - 0.035 * f; return [0.02 + cos(a) * r, 0.3 + sin(a) * r]; }), () => 0.011);
    for (const z of [-0.36, 0.3]) k.turn(S.iron, [[0.05, 0], [0.052, 0.014], [0.034, 0.03], [0.026, 0.05]], 8, x, -0.035, z);
    if (x) {   // 扶手：往前伸、前端卷一圈，铜花
      T([[-0.29, 0.7], [-0.15, 0.705], [0.02, 0.7], [0.17, 0.688], [0.255, 0.65], [0.285, 0.585], [0.262, 0.53], [0.21, 0.52], [0.185, 0.56], [0.205, 0.595]], (t) => 0.021 - 0.008 * t);
      T([[0.262, 0.53], [0.29, 0.47], [0.285, 0.4]], () => 0.016); k.rbox(S.oak3, x, 0.732, -0.03, 0.07, 0.024, 0.34, { b: 0.01, rx: 0.03 }); k.ball(S.gold, x + Math.sign(x) * 0.018, 0.557, 0.222, 0.012, 0.022, 0.022, 6);
      k.turn(S.gold, [[0.016, 0], [0.03, 0.012], [0.03, 0.03], [0.012, 0.045], [0.022, 0.066], [0, 0.09]], 8, x, 0.99, -0.375);
    }
    for (const [z, y, r] of seat) pin(k, S.gold, [x, y + 0.018 * cos(r) + 0.001, z + 0.018 * sin(r)], 0.011, [0, cos(r), sin(r)]);
    for (const [z, y, r] of back) pin(k, S.gold, [x, y + 0.0165 * sin(-r), z + 0.0165 * cos(r)], 0.011, [0, sin(-r), cos(r)]);
  }
}

// ---- 木桶：一片片桶板（深浅不同、中间有缝）、四道铁箍带铆钉、桶盖凹下去、木塞 ----
const barrelR = (h) => 0.245 + 0.085 * sin(PI * (h * 0.92 + 0.04));
const STAVE = [tint('#9A5C2C', MC.wood), tint('#C48A4C', MC.wood), tint('#85491F', MC.wood), tint('#B27238', MC.wood), tint('#D09C5E', MC.wood)];
export function barrel(k, x, z, s = 1, seed = 0, y = -0.06, top = false) {
  const n = 16, H = 0.88, cs = STAVE;
  for (let i = 0; i < n; i++) {
    const a0 = (i / n) * TAU + seed, a1 = ((i + 1) / n) * TAU + seed, g = 0.012, c = cs[(i * 7 + (seed * 10 | 0)) % 5], P = (a, h, d) => { const r = (barrelR(h) - d) * s; return [x + cos(a) * r, y + h * H * s, z + sin(a) * r]; };
    k.surf((u, j) => shade(c, j === 0 || j === 3 ? 0.5 : 1), 8, 3, (u, j) => P([a0, a0 + g * 1.6, a1 - g * 1.6, a1][j], u / 8, j === 0 || j === 3 ? 0.007 : 0), (p) => [p[0] - x, 0, p[2] - z]);
    k.poly(shade(c, 1.08), [P(a0, 1, 0), P(a1, 1, 0), P(a1, 1, 0.03), P(a0, 1, 0.03)], [0, 1, 0]); k.poly(shade(c, 0.6), [P(a0, 1, 0.03), P(a1, 1, 0.03), P(a1, 0.955, 0.03), P(a0, 0.955, 0.03)], [-cos((a0 + a1) / 2), 0, -sin((a0 + a1) / 2)]);
  }
  for (const h of [0.07, 0.27, 0.73, 0.93]) { const w = 0.026, r = (d) => barrelR(h + d) + 0.006; k.turn(S.ironD, [[r(-w) - 0.004, (h - w) * H], [r(-w) + 0.004, (h - w) * H], [r(w) + 0.004, (h + w) * H], [r(w) - 0.004, (h + w) * H]], 28, x, y, z, s); for (let i = 0; i < 9; i++) { const a = (i / 9) * TAU + h * 9; k.ball(S.brass, x + cos(a) * r(0) * s, y + h * H * s, z + sin(a) * r(0) * s, 0.0145 * s, 0.0145 * s, 0.0145 * s, 6); } }
  k.ring(STAVE[2], [x, y + 0.998 * H * s, z], (barrelR(1) - 0.012) * s, 0.017 * s, [0, 1, 0], 24, 6);
  const R = (barrelR(0.955) - 0.028) * s, m = 5; for (let i = 0; i < m; i++) { const u0 = -R + (i * 2 * R) / m, u1 = u0 + (2 * R) / m - 0.004, q = (u) => Math.sqrt(max(0, R * R - u * u)), um = (u0 + u1) / 2; k.poly(cs[i % 5], [[x + u0, y + 0.955 * H * s, z - q(u0)], [x + um, y + 0.955 * H * s, z - q(um)], [x + u1, y + 0.955 * H * s, z - q(u1)], [x + u1, y + 0.955 * H * s, z + q(u1)], [x + um, y + 0.955 * H * s, z + q(um)], [x + u0, y + 0.955 * H * s, z + q(u0)]], [0, 1, 0]); }
  if (top) { const pts = []; for (let i = 0; i <= 64; i++) { const f = i / 64, a = f * TAU * 4 + seed, r = (0.185 - 0.014 * Math.floor(f * 3.999)) * s; pts.push([x + cos(a) * r, y + (0.98 * H + 0.02 + 0.105 * f) * s, z + sin(a) * r]); } k.tube(S.rope, pts, 0.026 * s, 7); k.tube(S.rope, [pts[0], [x + 0.25 * s, y + 0.93 * s, z + 0.09 * s], [x + 0.325 * s, y + 0.8 * s, z + 0.1 * s], [x + 0.345 * s, y + 0.62 * s, z + 0.09 * s]], 0.024 * s, 7); }
  else k.turn(S.dark, [[0.032, 0], [0.028, 0.02], [0, 0.022]], 8, x + 0.09 * s, y + 0.955 * H * s, z, s);
}
// ---- 木箱：四角立柱、四面横条留缝、斜撑、钉子；fill＝里面装的苹果 ----
export function crate(k, x, y, z, s, ry, fill = 0) {
  const w = W0(x, y, z, ry), box = (c, a, h, b, sx, sy, sz, o = {}) => { const p = w(a * s, h * s, b * s); k.rbox(c, p[0], p[1], p[2], sx * s, sy * s, sz * s, { b: 0.007, ry, ...o }); }, cs = [tint('#D0A469', MC.wood), tint('#A86E38', MC.wood), tint('#BE8A4E', MC.wood), tint('#94592A', MC.wood)], n = 4, hs = 0.94 / n;
  for (const a of [-1, 1]) for (const b of [-1, 1]) box(S.oak, a * 0.44, 0.48, b * 0.44, 0.07, 0.96, 0.07);
  box(S.oak2, 0, 0.04, 0, 0.9, 0.05, 0.9);
  for (let i = 0; i < n; i++) for (const sd of [-1, 1]) {
    const h = 0.05 + hs * (i + 0.5); const q = i * 2.7 + sd * 1.3 + s * 5; box(cs[(i * 3 + (sd > 0 ? 1 : 0)) % 4], 0.008 * sin(q), h, sd * 0.488, 1.0 + 0.018 * cos(q * 3), hs * (0.84 + 0.05 * sin(q * 2)), 0.036, { rz: 0.012 * sin(q * 5), b: 0.01 }); box(cs[(i * 3 + (sd > 0 ? 2 : 3)) % 4], sd * 0.488, h, 0.006 * cos(q), 0.036, hs * (0.84 + 0.05 * cos(q * 2)), 0.945, { b: 0.01 });
    for (const e of [-1, 1]) { const c = cos(ry), t = sin(ry); for (const v of [-0.055, 0.055]) { pin(k, S.ironD, w(e * 0.44 * s, (h + v) * s, sd * 0.508 * s), 0.012 * s, [t * sd, 0, c * sd]); pin(k, S.ironD, w(sd * 0.508 * s, (h + v) * s, e * 0.42 * s), 0.012 * s, [c * sd, 0, -t * sd]); } }
  }
  for (const sd of [-1, 1]) { const A = w(-0.42 * s, 0.12 * s, sd * 0.522 * s), B = w(0.42 * s, 0.88 * s, sd * 0.522 * s); k.sweep(tint('#DDB67E', MC.wood), [A, B], [sin(ry) * sd, 0, cos(ry) * sd], 0.026 * s, 0.085 * s); }
  for (const sd of [-1, 1]) k.tube(S.rope, arcPts(6, (f) => w(sd * (0.51 + 0.05 * sin(f * PI)) * s, (0.72 - 0.1 * sin(f * PI)) * s, (f - 0.5) * 0.34 * s)), 0.014 * s, 5);   // 绳把手
  if (fill) {
    const p0 = w(0, 0.7 * s, 0); k.surf(shade(S.dark, 0.6), 1, 1, (i, j) => w((i - 0.5) * 0.9 * s, 0.86 * s, (j - 0.5) * 0.9 * s), () => [0, 1, 0]);
    for (let i = 0; i < 27; i++) { if (k.lite && i < 19 && i % 2) continue; const up = i >= 19, a = (up ? i * 0.9 : i * 2.39996) + s, r = up ? (i === 26 ? 0 : 0.16) : 0.4 * Math.sqrt((i + 0.4) / 19), h = (up ? (i === 26 ? 1.16 : 1.1) : 0.96) + 0.015 * sin(i * 5), q = w(cos(a) * r * s, h * s, sin(a) * r * s), R = (0.098 + 0.007 * sin(i * 3)) * s; k.ball([S.apple, S.apple2, S.apple, S.apple3, S.apple][(i * fill) % 5], q[0], q[1], q[2], R, R * 0.92, R, 12); if (i % 3 !== 1) { k.rod(S.dark, [q[0], q[1] + R * 0.8, q[2]], [q[0] + 0.01, q[1] + R * 1.25, q[2]], 0.005 * s, 0.004 * s, 3); k.poly(S.leaf, [[q[0], q[1] + R * 1.05, q[2]], [q[0] + R * 0.5, q[1] + R * 1.2, q[2] + R * 0.25], [q[0] + R * 0.95, q[1] + R * 1.05, q[2]], [q[0] + R * 0.5, q[1] + R * 1.1, q[2] - R * 0.25]], [0, 1, 0]); } }
  } else for (let i = 0; i < 5; i++) box(cs[(i * 3) % 4], 0, 0.965, (i - 2) * 0.196, 1.0, 0.03, 0.184);
}

// 贴在车床曲面上的小花纹：a＝角度、h＝高；形状＝叶子 / 圆点
const onTurn = (R) => (a, h, d = 0.004) => { const r = R(h) + d; return [cos(a) * r, h, sin(a) * r]; };
function motifs(k, R, y0, h, n, col, col2) {
  const P = onTurn(R), petal = (a, w, h0, h1, c, d, nu = 5) => { const nn = [cos(a), 0, sin(a)]; k.surf(c, nu, 2, (u, j) => { const f = u / nu, ww = w * pow(sin(PI * min(1, 0.12 + 0.88 * f)), 0.8); return P(a + (j - 1) * ww, h0 + (h1 - h0) * f, d + (j === 1 ? 0.002 : 0)); }, () => nn); };
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU, st = TAU / n;
    petal(a, st * 0.44, y0 - 0.012, y0 + h * 0.36, col, 0.0025); petal(a, st * 0.3, y0 - 0.004, y0 + h * 0.29, S.glaze, 0.0045); petal(a, st * 0.15, y0 + 0.004, y0 + h * 0.21, col2, 0.0065, 4);   // 莲瓣：蓝、白、浅蓝三层
    for (const sd of [-1, 1]) { const nn = [cos(a), 0, sin(a)], a0 = a + st / 2; k.surf(col, 5, 2, (u, j) => { const f = u / 5, w = sin(f * PI) * 0.021; return P(a0 + sd * (0.03 + st * 0.42 * f) , y0 + h * (0.5 + 0.34 * pow(f, 0.8)) + (j - 1) * w, 0.003 + (j === 1 ? 0.003 : 0)); }, () => nn); }   // 缠枝：一对张开的叶子
    { const p = P(a + st / 2, y0 + h * 0.5, 0.003); k.ball(S.gold, p[0], p[1], p[2], 0.011, 0.011, 0.011, 6); const q = P(a + st / 2, y0 + h * 0.76, 0.002); k.ball(col2, q[0], q[1], q[2], 0.009, 0.014, 0.009, 6); }
    k.ball(col, ...P(a, y0 + h * 0.99, 0.001), 0.009, 0.009, 0.009, 6);
  }
}
const lerpProfile = (pts) => (h) => { for (let i = 1; i < pts.length; i++) if (h <= pts[i][1]) { const a = pts[i - 1], b = pts[i]; return lerp(a[0], b[0], (h - a[1]) / max(1e-6, b[1] - a[1])); } return pts[pts.length - 1][0]; };
// ---- 门口的白釉青花盆：圆鼓鼓的盆身、描蓝叶纹、三道金线、卷耳、底盘 ----
export function doorPot(k) {
  const pro = [[0.17, 0.02], [0.178, 0.04], [0.2, 0.08], [0.235, 0.16], [0.262, 0.25], [0.272, 0.33], [0.262, 0.4], [0.243, 0.44]], R = lerpProfile(pro), y = -0.05;
  k.turn((r, h) => (h < 0.045 ? S.blue : S.glaze), [[0.165, 0], [0.18, 0.004], [0.182, 0.03], [0.172, 0.045], ...pro.slice(2)], 30, 0, y, 0);
  k.turn(S.blue, [[0.243, 0.44], [0.25, 0.452], [0.282, 0.462], [0.29, 0.48], [0.29, 0.505], [0.278, 0.522], [0.24, 0.522], [0.232, 0.5]], 22, 0, y, 0); k.disc(S.soil, [0, 0.44, 0], 0.235, [0, 1, 0], 10);
  for (const h of [0.105, 0.385]) k.ring(S.gold, [0, y + h, 0], R(h) + 0.002, 0.0045, [0, 1, 0], 30, 4); k.ring(S.gold, [0, y + 0.493, 0], 0.291, 0.005, [0, 1, 0], 22, 4);
  const sh = (h) => R(h - y); motifs(k, sh, y + 0.125, 0.235, 9, S.blue, S.blueL);
  for (const sd of [-1, 1]) k.tube(S.blue, arcPts(8, (f) => { const a = lerp(-0.5, 0.5, f) * PI * 1.15; return [sd * (0.255 + 0.06 * cos(a)), y + 0.34 + 0.06 * sin(a), 0]; }), 0.013, 5);
  k.turn(S.glaze, [[0.2, -0.012], [0.25, -0.004], [0.285, 0.022], [0.278, 0.026], [0.24, 0.008], [0.15, 0.006]], 36, 0, y + 0.022, 0); k.ring(S.blue, [0, y + 0.047, 0], 0.282, 0.005, [0, 1, 0], 36, 4);
}
// ---- 白石大瓮：方底座、收腰、一瓣瓣凸棱的碗、蛋形饰边、卷花耳 ----
export function urn(k) {
  const y = -0.06, fl = (a, h) => (h > 0.27 && h < 0.56 ? 1 + 0.075 * abs(sin(a * 7)) * pow(sin(((h - 0.27) / 0.29) * PI), 0.6) : 1);
  k.rbox(S.stoneD, 0, y - 0.02, 0, 0.62, 0.18, 0.62, { b: 0.012 }); k.rbox(S.stone, 0, y + 0.095, 0, 0.52, 0.05, 0.52, { b: 0.012 });
  k.turn(S.stoneL, [[0.24, 0.12], [0.25, 0.135], [0.235, 0.155], [0.17, 0.18], [0.15, 0.205], [0.16, 0.225], [0.205, 0.24]], 20, 0, y, 0);
  k.turn(S.stone, [[0.205, 0.24], [0.27, 0.27], [0.33, 0.33], [0.385, 0.41], [0.42, 0.5], [0.44, 0.56]], 56, 0, y, 0, 1, { flute: fl });
  k.turn((r, h) => (h > 0.575 && h < 0.665 ? S.blue : S.stoneL), [[0.445, 0.56], [0.455, 0.57], [0.445, 0.58], [0.44, 0.62], [0.445, 0.66], [0.462, 0.672], [0.47, 0.69], [0.515, 0.705], [0.522, 0.73], [0.522, 0.755], [0.505, 0.775], [0.44, 0.775], [0.42, 0.73]], 28, 0, y, 0);
  k.disc(S.soil, [0, 0.67, 0], 0.43, [0, 1, 0], 12); for (const h of [0.578, 0.664]) k.ring(S.gold, [0, y + h, 0], 0.449, 0.006, [0, 1, 0], 28, 4);
  for (let i = 0; i < 18; i++) { const a = (i / 18) * TAU; k.ball(S.gold, cos(a) * 0.448, y + 0.621, sin(a) * 0.448, i % 2 ? 0.012 : 0.02, i % 2 ? 0.012 : 0.024, i % 2 ? 0.012 : 0.02, 6); }
  for (const sd of [-1, 1]) k.tube(S.stoneL, arcPts(16, (f) => { const a = lerp(-2.2, 2.9, f), r = 0.085 * (1 - 0.45 * f); return [sd * (0.485 + r * cos(a)), y + 0.5 + r * 1.5 * sin(a) * 0.9, 0]; }), (t) => 0.024 - 0.008 * t, 6);
}
// ---- 白石方花箱：线脚底座、四根角柱带金葫芦顶、四面凹进去的蓝珐琅板 + 金框 + 金菱花 ----
export function planter(k) {
  const y = -0.06; k.rbox(S.stoneD, 0, y - 0.03, 0, 0.98, 0.26, 0.98, { b: 0.014 }); k.rbox(S.stone, 0, y + 0.44, 0, 0.84, 0.74, 0.84, { b: 0.004 }); k.rbox(S.stoneL, 0, y + 0.13, 0, 0.92, 0.05, 0.92, { b: 0.014 });
  for (const a of [-1, 1]) for (const b of [-1, 1]) { k.rbox(S.stoneL, a * 0.42, y + 0.46, b * 0.42, 0.12, 0.72, 0.12, { b: 0.012 }); k.turn(S.gold, [[0.03, 0], [0.05, 0.012], [0.05, 0.022], [0.022, 0.035], [0.024, 0.045], [0.052, 0.08], [0.052, 0.1], [0.026, 0.135], [0.012, 0.155], [0, 0.175]], 10, a * 0.42, y + 0.865, b * 0.42); }
  for (const [n, u] of [[[0, 0, 1], [1, 0, 0]], [[0, 0, -1], [-1, 0, 0]], [[1, 0, 0], [0, 0, -1]], [[-1, 0, 0], [0, 0, 1]]]) {
    const P = (a, h, d) => [n[0] * (0.42 + d) + u[0] * a, y + 0.47 + h, n[2] * (0.42 + d) + u[2] * a], q = (a, h, d) => [P(-a, -h, d), P(a, -h, d), P(a, h, d), P(-a, h, d)];
    k.poly(S.blue, q(0.285, 0.25, 0.004), n); for (const [a, h, r] of [[0.3, 0.265, 0.013], [0.255, 0.22, 0.005]]) { const c = q(a, h, 0.008); k.tube(S.gold, [c[0], c[1], c[2], c[3], c[0]], r, 4, { caps: false }); }
    for (let i = 0; i < 8; i++) { const t = (i * PI) / 4, L = i % 2 ? 0.075 : 0.125, w = 0.024, c = cos(t), s = sin(t); k.poly(S.gold, [P(0, 0, 0.018), P(c * L * 0.5 - s * w, s * L * 0.5 + c * w, 0.01), P(c * L, s * L, 0.008), P(c * L * 0.5 + s * w, s * L * 0.5 - c * w, 0.01)], n); } k.ball(S.glaze, ...P(0, 0, 0.012), 0.022, 0.022, 0.022, 6);
  }
  k.rbox(S.stoneL, 0, y + 0.84, 0, 1.0, 0.055, 1.0, { b: 0.018 }); k.rbox(S.soil, 0, y + 0.855, 0, 0.78, 0.05, 0.78, { b: 0 });
}
// ---- 白石长花槽：石脚、上下线脚、三格蓝珐琅板带金框 ----
export function trough(k) {
  const L = 2.0; k.rbox(S.stone, 0, 0.29, 0, L - 0.04, 0.4, 0.42, { b: 0.006 }); k.rbox(S.stoneL, 0, 0.505, 0, L + 0.08, 0.055, 0.54, { b: 0.018 }); k.rbox(S.stoneL, 0, 0.11, 0, L + 0.03, 0.05, 0.48, { b: 0.016 }); k.rbox(S.soil, 0, 0.52, 0, L - 0.1, 0.03, 0.4, { b: 0 });
  k.rbox(S.stoneD, 0, -0.02, 0, L - 0.16, 0.24, 0.36, { b: 0.01 }); for (const sx of [-1, 0, 1]) k.rbox(S.stoneL, sx * (L / 2 - 0.17), 0.0, 0, 0.24, 0.2, 0.46, { b: 0.014 });
  for (const sz of [-1, 1]) for (let i = -1; i <= 1; i++) {
    const x = i * 0.62, P = (a, h, d) => [x + a, 0.305 + h, sz * (0.21 + d)], q = (a, h, d) => [P(-a, -h, d), P(a, -h, d), P(a, h, d), P(-a, h, d)], n = [0, 0, sz]; k.poly(S.blue, q(0.255, 0.115, 0.003), n); const c = q(0.265, 0.125, 0.006); k.tube(S.gold, [c[0], c[1], c[2], c[3], c[0]], 0.009, 4, { caps: false });
    k.tube(S.gold, arcPts(18, (f) => P((f - 0.5) * 0.42, 0.045 * sin(f * TAU * 1.5), 0.008)), 0.006, 4); for (const f of [1 / 6, 0.5, 5 / 6]) k.ball(S.glaze, ...P((f - 0.5) * 0.42, 0, 0.006), 0.017, 0.017, 0.012, 6);
  }
  for (const x of [-0.31, 0.31, -0.96, 0.96]) for (const sz of [-1, 1]) k.rbox(S.stoneL, x, 0.305, sz * 0.213, 0.05, 0.35, 0.03, { b: 0.008 });
}
// ---- 树池：一块块弧形石沿 ----
export function treeRing(k) {
  const n = 12; for (let i = 0; i < n; i++) { const a0 = (i / n) * TAU + 0.012, a1 = ((i + 1) / n) * TAU - 0.012, c = shade(i % 3 ? S.stone : S.stoneL, 0.94 + 0.06 * ((i * 5) % 3) / 2), pr = [[1.0, -0.25], [1.0, 0.13], [0.985, 0.155], [0.96, 0.165], [0.83, 0.165], [0.81, 0.15], [0.8, 0.03]]; k.surf(c, 3, pr.length - 1, (u, j) => { const a = lerp(a0, a1, u / 3); return [cos(a) * pr[j][0], pr[j][1], sin(a) * pr[j][0]]; }, (p, u, j) => { const r = Math.hypot(p[0], p[2]), o = j < 2 ? 1 : j > 4 ? -1 : 0; return [(p[0] / r) * o, j > 0 && j < 6 ? 1 : 0, (p[2] / r) * o]; }); }
  k.turn(shade(S.stone, 0.5), [[0.965, -0.25], [0.965, 0.13], [0.835, 0.13], [0.835, 0.02]], 12);   // 石缝后面垫一圈灰泥（以前从缝里看得穿）
  k.disc(S.soil, [0, 0.07, 0], 0.82, [0, 1, 0], 16);
}

// ---- 咖啡座：铸铁三脚圆桌（大理石面、铜边）、曲木椅（双圈椅背、蓝软垫）、桌上的茶具蛋糕；伞柄、伞骨 ----
function cup(k, x, y, z, col, a = 0) { if (k.lite) { k.disc(S.glaze, [x, y + 0.01, z], 0.068, [0, 1, 0], 9); k.turn(col, [[0.03, 0.01], [0.047, 0.06], [0, 0.05]], 14, x, y, z); return; } k.turn(S.glaze, [[0, 0], [0.058, 0.002], [0.07, 0.012], [0.068, 0.014], [0.03, 0.008]], 14, x, y, z); k.turn(col, [[0.022, 0.008], [0.026, 0.012], [0.042, 0.035], [0.047, 0.06], [0.043, 0.06], [0.038, 0.035], [0, 0.03]], 12, x, y, z); k.disc(S.tea, [x, y + 0.05, z], 0.041, [0, 1, 0], 10); k.ring(S.gold, [x, y + 0.06, z], 0.0455, 0.0022, [0, 1, 0], 12, 3); k.tube(col, arcPts(6, (f) => { const t = lerp(-1.2, 1.2, f), r = 0.045 + 0.022 * cos(t); return [x + cos(a) * r, y + 0.036 + 0.018 * sin(t), z + sin(a) * r]; }), 0.0045, 4); }
function teapot(k, x, y, z, a) { if (k.lite) { k.turn((r, h) => (h > 0.05 && h < 0.085 ? S.blue : S.glaze), [[0.045, 0], [0.082, 0.055], [0.078, 0.086], [0.03, 0.118], [0, 0.15]], 14, x, y, z); return; } const c = cos(a), s = sin(a); k.turn((r, h) => (h > 0.05 && h < 0.085 ? S.blue : S.glaze), [[0.04, 0], [0.045, 0.006], [0.07, 0.03], [0.082, 0.055], [0.08, 0.085], [0.058, 0.108], [0.034, 0.112], [0.034, 0.118], [0.02, 0.13], [0.008, 0.134], [0.012, 0.146], [0, 0.152]], 14, x, y, z); k.tube(S.glaze, [[x + c * 0.07, y + 0.045, z + s * 0.07], [x + c * 0.105, y + 0.06, z + s * 0.105], [x + c * 0.122, y + 0.092, z + s * 0.122], [x + c * 0.145, y + 0.106, z + s * 0.145]], (t) => 0.017 - 0.009 * t, 6); k.tube(S.blue, arcPts(8, (f) => { const t = lerp(-1.3, 1.3, f), r = 0.07 + 0.05 * cos(t); return [x - c * r, y + 0.066 + 0.036 * sin(t), z - s * r]; }), 0.007, 5); k.ring(S.gold, [x, y + 0.109, z], 0.05, 0.003, [0, 1, 0], 12, 3); }
function cakeOn(k, x, y, z) { if (k.lite) { k.disc(S.glaze, [x, y + 0.012, z], 0.115, [0, 1, 0], 14); k.turn((r, h) => (h > 0.06 ? S.icing : S.cake), [[0.084, 0.014], [0.086, 0.06], [0.086, 0.082], [0, 0.092]], 16, x, y, z); return; } k.turn(S.glaze, [[0.05, 0], [0.055, 0.004], [0.115, 0.014], [0.113, 0.018], [0, 0.01]], 16, x, y, z); k.turn((r, h) => (h > 0.066 ? S.icing : h > 0.034 && h < 0.046 ? S.icing : S.cake), [[0.082, 0.014], [0.084, 0.033], [0.086, 0.036], [0.086, 0.044], [0.084, 0.047], [0.083, 0.064], [0.088, 0.068], [0.088, 0.08], [0.08, 0.086], [0, 0.086]], 16, x, y, z); for (let i = 0; i < 7; i++) { const a = (i / 7) * TAU, r = i === 6 ? 0 : 0.062, b = (i / 6) * TAU; k.ball(S.icing, x + cos(b) * r, y + 0.089, z + sin(b) * r, 0.015, 0.011, 0.015, 6); k.ball(S.berry, x + cos(b) * r, y + 0.103, z + sin(b) * r, 0.0105, 0.0105, 0.0105, 6); } }
export function chair(k, x, z, ry) {
  const w = W0(x, 0, z, ry);   // 本地：人朝 +z 坐
  k.ring(S.oak2, w(0, 0.445, 0), 0.196, 0.024, [0, 1, 0], 22, 7); k.turn(S.cloth, [[0, 0.448], [0.175, 0.45], [0.19, 0.465], [0.19, 0.485], [0.172, 0.502], [0.1, 0.51], [0, 0.505]], 18, ...w(0, 0, 0)); k.ring(S.goldC, w(0, 0.476, 0), 0.192, 0.0045, [0, 1, 0], 18, 4);
  for (const a of [0.62, 2.52]) k.tube(S.oak, [w(cos(a) * 0.17, 0.45, sin(a) * 0.17), w(cos(a) * 0.185, 0.25, sin(a) * 0.185), w(cos(a) * 0.225, -0.03, sin(a) * 0.225)], (t) => 0.017 - 0.004 * t, 6);
  k.ring(S.oak, w(0, 0.2, 0), 0.165, 0.009, [0, 1, 0], 16, 5);
  const back = (hw, top, r, q) => k.tube(S.oak, arcPts(18, (f) => { const t = lerp(-1, 1, f), e = 1 - pow(abs(t), 3.2); const h = lerp(q, top, pow(max(0, e), 0.55)); return w(Math.sign(t) * hw * pow(abs(t), 0.42), h, -0.155 - 0.12 * max(0, (h - 0.45) / 0.55)); }), r, 6);
  back(0.175, 0.99, 0.0155, 0.4); back(0.1, 0.87, 0.011, 0.44); k.tube(S.oak3, [w(-0.165, 0.7, -0.21), w(0, 0.715, -0.235), w(0.165, 0.7, -0.21)], 0.009, 5);
  for (const x of [-0.052, 0, 0.052]) k.tube(S.oak3, [w(x, 0.5, -0.17), w(x * 1.1, 0.68, -0.222), w(x * 0.9, 0.855 - abs(x) * 0.4, -0.252)], 0.0065, 5);
  for (const sd of [-1, 1]) { k.tube(S.oak, [w(sd * 0.172, 0.72, -0.21), w(sd * 0.215, 0.725, -0.08), w(sd * 0.225, 0.71, 0.05), w(sd * 0.212, 0.67, 0.125), w(sd * 0.19, 0.58, 0.115), w(sd * 0.176, 0.46, 0.075)], 0.0135, 7); k.ball(S.gold, ...w(sd * 0.225, 0.71, 0.05), 0.016, 0.016, 0.016, 6); }
  for (const sd of [-1, 1]) k.tube(S.oak, [w(sd * 0.17, 0.42, -0.13), w(sd * 0.185, 0.22, -0.16), w(sd * 0.21, -0.03, -0.22)], (t) => 0.017 - 0.004 * t, 6);
}
export function cafe(k, seed = 0) {
  k.turn(S.marble, [[0, 0.722], [0.4, 0.722], [0.425, 0.73], [0.432, 0.745], [0.425, 0.758], [0.405, 0.764], [0, 0.764]], 28); k.ring(S.gold, [0, 0.744, 0], 0.433, 0.006, [0, 1, 0], 28, 4);
  k.turn(S.iron, [[0.18, 0.72], [0.16, 0.705], [0.05, 0.69], [0.034, 0.66], [0.03, 0.56], [0.045, 0.52], [0.03, 0.48], [0.032, 0.3], [0.055, 0.24], [0.06, 0.2], [0.03, 0.15]], 12); k.ring(S.gold, [0, 0.52, 0], 0.046, 0.006, [0, 1, 0], 12, 4);
  for (let i = 0; i < 3; i++) { const a = (i / 3) * TAU + 0.5, c = cos(a), s = sin(a); k.tube(S.iron, [[0.02, 0.3], [0.09, 0.29], [0.15, 0.2], [0.21, 0.08], [0.28, 0.02], [0.31, 0.035]].map(([r, h]) => [c * r, h, s * r]), (t) => 0.019 - 0.004 * t, 6); k.ball(S.iron, c * 0.29, -0.005, s * 0.29, 0.026, 0.026, 0.026, 6); k.tube(S.iron, arcPts(10, (f) => { const t = f * TAU * 0.9, r = 0.05 - 0.02 * f; return [c * (0.095 + r * cos(t)), 0.19 + r * sin(t), s * (0.095 + r * cos(t))]; }), 0.008, 4); }
  const y = 0.765; cup(k, -0.24, y, 0.1, S.blue, 2.6); cup(k, 0.25, y, 0.02, S.glaze, 0.4); teapot(k, 0.03, y, 0.24, 0.9 + seed); cakeOn(k, 0.02, y, -0.05);
  k.turn(S.blue, [[0.022, 0], [0.034, 0.02], [0.034, 0.05], [0.016, 0.085], [0.02, 0.1], [0.015, 0.1]], 10, -0.17, y, -0.2); for (let i = 0; i < 5; i++) { const a = i * 1.3, r = 0.03, p = [-0.17 + cos(a) * r, y + 0.17 + 0.02 * sin(i * 2), -0.2 + sin(a) * r]; k.rod(S.leaf, [-0.17, y + 0.09, -0.2], p, 0.0025, 0.002, 3); k.ball([S.berry, S.icing, S.apple2][i % 3], ...p, 0.015, 0.011, 0.015, 6); }
  chair(k, -0.78, -0.1, PI / 2); chair(k, 0.78, 0.1, -PI / 2);
}
export function parasolFrame(k, px, pz, top, rim, rr, n, seed) {
  k.turn(S.stone, [[0.26, -0.03], [0.27, 0], [0.265, 0.05], [0.2, 0.085], [0.07, 0.1], [0.06, 0.16], [0.045, 0.17]], 16, px, 0, pz); k.ring(S.gold, [px, 0.16, pz], 0.062, 0.007, [0, 1, 0], 12, 4); k.tube(S.oak, [[px, 0.1, pz], [px, 1.3, pz], [px, top + 0.02, pz]], (t) => 0.029 - 0.006 * t, 8); k.turn(S.gold, [[0.03, 0], [0.04, 0.01], [0.04, 0.06], [0.03, 0.07]], 10, px, 1.32, pz);
  k.turn(S.gold, [[0.05, -0.02], [0.055, 0], [0.03, 0.02], [0.05, 0.06], [0.05, 0.08], [0.025, 0.12], [0.01, 0.16], [0, 0.165]], 10, px, top, pz); k.turn(S.oak2, [[0.03, -0.03], [0.055, -0.02], [0.055, 0.02], [0.03, 0.03]], 10, px, rim - 0.12, pz);
  for (let i = 0; i < n; i++) { const a = (i / n) * TAU + seed, c = cos(a), s = sin(a); k.rod(S.oak3, [px + c * 0.03, top - 0.02, pz + s * 0.03], [px + c * rr * 0.985, rim - 0.012, pz + s * rr * 0.985], 0.0085, 0.0065, 4); k.rod(S.oak3, [px + c * 0.05, rim - 0.12, pz + s * 0.05], [px + c * rr * 0.52, lerp(top, rim, 0.52) - 0.02, pz + s * rr * 0.52], 0.0075, 0.0065, 4); k.ball(S.gold, px + c * rr * 1.0, rim - 0.005, pz + s * rr * 1.0, 0.014, 0.014, 0.014, 6); }
}
// ---- 路灯：八角座、叶饰、带凹槽的灯柱、梯子横杆、六根框条的灯笼、一圈小金冠、旋出来的灯顶（高度跟 dress.js 原来的一样：灯罩中心 3.34）----
export function lamp(k, glow) {
  k.turn(S.iron, [[0.235, 0], [0.235, 0.05], [0.215, 0.068], [0.2, 0.075], [0.2, 0.11], [0.176, 0.128]], 8); k.turn(S.iron, [[0.17, 0.128], [0.178, 0.15], [0.152, 0.38], [0.158, 0.4], [0.135, 0.425], [0.118, 0.49], [0.092, 0.56], [0.08, 0.64], [0.078, 0.67]], 16, 0, 0, 0, 1, { flute: (a, h) => (h > 0.15 && h < 0.39 ? 1 + 0.05 * cos(a * 8) : 1) });
  for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU, c = cos(a), s = sin(a); for (const bk of [0, 1]) k.surf(S.iron, 4, 2, (u, jj) => { const j = bk ? 2 - jj : jj, f = u / 4, w = 0.036 * sin((1 - f * 0.92) * PI * 0.55), r = 0.115 - 0.028 * f + (f > 0.7 ? (f - 0.7) * 0.1 : 0) + (j === 1 ? 0.008 : 0) - bk * 0.002; return [c * r - s * w * (j - 1), 0.47 + f * 0.17, s * r + c * w * (j - 1)]; }, () => (bk ? [-c, -0.2, -s] : [c, 0.2, s])); }   // 两面都做：从另一边看得到叶背
  k.turn(S.iron, [[0.076, 0.64], [0.073, 1.6], [0.066, 2.84]], 20, 0, 0, 0, 1, { flute: (a) => 1 - 0.07 * abs(sin(a * 5)) });
  for (const [h, r] of [[0.415, 0.158], [0.655, 0.098], [1.5, 0.082], [2.84, 0.09]]) k.turn(S.gold, [[r - 0.02, -0.02], [r, -0.014], [r + 0.006, 0], [r, 0.014], [r - 0.02, 0.02]], 14, 0, h, 0);
  k.rod(S.iron, [-0.27, 2.52, 0], [0.27, 2.52, 0], 0.015, 0.015, 8); for (const sd of [-1, 1]) { k.ball(S.gold, sd * 0.285, 2.52, 0, 0.026, 0.026, 0.026, 8); for (const [q, r] of [[0, 0]]) k.tube(S.iron, arcPts(12, (f) => { const a = lerp(-1.6, 3.4, f), rr = 0.062 - 0.03 * f; return [sd * (0.135 + rr * cos(a)), 2.6 + rr * sin(a), 0]; }), 0.0095, 5); }
  k.turn(S.iron, [[0.07, 2.85], [0.1, 2.93], [0.15, 2.975], [0.25, 3.0], [0.268, 3.02], [0.268, 3.05], [0.24, 3.066], [0, 3.066]], 18); k.ring(S.gold, [0, 3.036, 0], 0.27, 0.008, [0, 1, 0], 18, 4);
  for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU, c = cos(a), s = sin(a), P = ([r, h]) => [c * r, h, s * r]; k.tube(S.iron, [[0.182, 3.06], [0.212, 3.15], [0.229, 3.36], [0.233, 3.5], [0.222, 3.62]].map(P), 0.011, 5, { caps: false }); }
  for (const [h, r] of [[3.085, 0.186], [3.43, 0.234]]) k.ring(S.iron, [0, h, 0], r, 0.009, [0, 1, 0], 18, 4);
  k.turn(S.iron, [[0, 3.605], [0.35, 3.605], [0.372, 3.62], [0.36, 3.645], [0.29, 3.675], [0.215, 3.73], [0.14, 3.815], [0.085, 3.92], [0.068, 3.985]], 20); k.ring(S.gold, [0, 3.62, 0], 0.37, 0.009, [0, 1, 0], 20, 4);
  for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU, c = cos(a), s = sin(a); k.poly(S.gold, [[c * 0.352 - s * 0.028, 3.64, s * 0.352 + c * 0.028], [c * 0.352 + s * 0.028, 3.64, s * 0.352 - c * 0.028], [c * 0.366, 3.705, s * 0.366]], [c, 0.1, s]); }
  k.turn(S.gold, [[0.07, 3.95], [0.086, 3.98], [0.05, 4.012], [0.064, 4.05], [0.06, 4.085], [0.036, 4.12], [0.012, 4.17], [0, 4.2]], 12);
}
// 长旗横杆的卷花托、花篮的钩子（跟 dress.js 的旗、花篮位置配合）
export function lampBanner(k) { k.rod(S.iron, [0.05, 2.8, 0], [0.6, 2.8, 0], 0.018, 0.015, 7); k.tube(S.iron, arcPts(16, (f) => { const a = lerp(-1.4, 4.2, f), r = 0.1 - 0.065 * f; return [0.2 + r * cos(a), 2.68 + r * sin(a), 0]; }), (t) => 0.012 - 0.004 * t, 5); k.ball(S.gold, 0.62, 2.8, 0, 0.032, 0.032, 0.032, 8); k.turn(S.gold, [[0.026, -0.012], [0.03, 0], [0.026, 0.012]], 8, 0.09, 2.8, 0); }
export function lampHook(k, bx, by) {
  k.tube(S.iron, [[0, 2.62, 0], [bx * 0.45, 2.74, 0], [bx * 0.9, 2.76, 0], [bx * 1.08, 2.7, 0], [bx, 2.64, 0]], (t) => 0.016 - 0.005 * t, 6); k.tube(S.iron, arcPts(12, (f) => { const a = lerp(3.6, 9.2, f), r = 0.07 - 0.035 * f; return [bx * 0.42 + r * cos(a), 2.62 + r * sin(a), 0]; }), 0.009, 5);
  for (let q = 0; q < 3; q++) { const a = q * 2.094 + 0.5; k.tube(S.ironD, [[bx, 2.64, 0], [bx + cos(a) * 0.12, by + 0.4, sin(a) * 0.12], [bx + cos(a) * 0.21, by + 0.14, sin(a) * 0.21]], 0.0065, 4); }
  k.turn(tint('#8A6238', MC.wicker), [[0.02, -0.02], [0.12, 0.0], [0.19, 0.06], [0.22, 0.14]], 14, bx, by, 0); k.ring(S.ironD, [bx, by + 0.14, 0], 0.222, 0.009, [0, 1, 0], 14, 4);
}
// ---- 码头的系船铁柱：粗腰、蘑菇头、金箍，缠两圈缆绳 ----
export function bollard(k, rope = true) {
  k.rbox(S.stoneD, 0, 0.03, 0, 0.72, 0.1, 0.72, { b: 0.016 }); k.turn(S.iron, [[0.3, 0.08], [0.31, 0.11], [0.26, 0.15], [0.205, 0.2], [0.185, 0.36], [0.19, 0.5], [0.23, 0.58], [0.31, 0.63], [0.335, 0.68], [0.32, 0.73], [0.22, 0.785], [0, 0.8]], 20); k.turn(S.gold, [[0.2, 0.52], [0.215, 0.525], [0.215, 0.555], [0.2, 0.56]], 20);
  for (let i = 0; i < 4; i++) { const a = PI / 4 + (i * PI) / 2; k.ball(S.brass, cos(a) * 0.4, 0.085, sin(a) * 0.4, 0.028, 0.02, 0.028, 6); }
  if (rope) { k.tube(S.rope, arcPts(44, (f) => { const a = f * TAU * 3; return [cos(a) * 0.222, 0.25 + 0.17 * f, sin(a) * 0.222]; }), 0.027, 6); k.tube(S.rope, [[0.222, 0.26, 0], [0.28, 0.16, 0.14], [0.38, 0.11, 0.3], [0.42, 0.11, 0.5], [0.3, 0.11, 0.62], [0.14, 0.11, 0.55], [0.16, 0.11, 0.42], [0.3, 0.115, 0.4]], 0.026, 6); }
}

// 转台检查用
export function showcase(items, TK, THREE) {
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.78, side: THREE.DoubleSide }); mat.onBeforeCompile = (sh) => matCodes(sh, TK);
  const L = { bench: bench, barrel: (k) => barrel(k, 0, 0, 1, 0.3, -0.06, true), crate: (k) => crate(k, 0, 0, 0, 0.62, 0, 1), crateLid: (k) => crate(k, 0, 0, 0, 0.62, 0, 0), doorPot, urn, planter, trough, treeRing, cafe: (k) => { cafe(k); parasolFrame(k, 0, -0.62, 2.75, 2.32, 1.35, 8, 0.2); }, chair: (k) => chair(k, 0, 0, 0), lamp: (k) => { lamp(k, 0); lampBanner(k); lampHook(k, -0.5, 2.02); }, bollard };
  for (const n in L) items[n] = () => { const H = { p: [], n: [], c: [], t: [], i: [] }; L[n](solidKit(H)); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(H.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(H.n, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(H.c, 3)); g.setAttribute('aTk', new THREE.Float32BufferAttribute(H.t, 3)); g.setIndex(H.i); g.computeBoundingBox(); const o = new THREE.Mesh(g, mat); o.castShadow = o.receiveShadow = true; return { o, box: g.boundingBox.clone(), tris: H.i.length / 3 }; };
}
