// 第 61 层修道院的山脚（照圣米歇尔山南坡的航拍和照片）：三层挡土墙花园、东边一路往上的大台阶（Grand Degré）、正中间的门楼、岩石坡、树
// 位置用游戏里的米：x＝往东、f＝往主街下坡（南）、Y＝高度；画的时候换成修道院的真实米（abbeykit.js 一起放大）
import { M, RAMP, rampAt } from './abbeykit.js';
import * as LAY from './layout.js';
import { growCastle, climb, hang, sowFace } from './castlegreen.js';   // 叶子、藤、草（2026-12-24）
import { ABBEY, AB_OUT, abbeyDistFS, castleLocal, CASTLE, PHI_A, islandH0, islandH } from './layout.js';

const { K: S, Y: Y0, e0, z0 } = ABBEY, cl = (v, a, b) => Math.min(b, Math.max(a, v)), sm = (a, b, x) => { const t = cl((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const P = (x, f) => [x / S + e0, (f - z0) / S], H = (y) => (y - Y0) / S;
const h2 = (a, b) => { const x = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return x - Math.floor(x); };
const vn = (x, y) => { const i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v); return (h2(i, j) * (1 - a) + h2(i + 1, j) * a) * (1 - b) + (h2(i, j + 1) * (1 - a) + h2(i + 1, j + 1) * a) * b; };
const fb = (x, y) => 0.55 * vn(x, y) + 0.3 * vn(x * 2.1 + 5, y * 2.1) + 0.15 * vn(x * 4.3, y * 4.3 + 9);
const PATCH = (x, z) => { const v = cl(fb(x * 0.21 + 7, z * 0.21 + 3) * 3.1 - 1.05, 0, 1); return 0.08 + 1.5 * v * v; };   // 草丛的疏密
const ax = Math.cos(PHI_A), az = Math.sin(PHI_A);
export const toWorld = (x, f) => [CASTLE.x + az * x + ax * f, CASTLE.z - ax * x + az * f];
const ground = (x, f) => { const [wx, wz] = toWorld(x, f); return islandH0(wx, wz); };

// 三层挡土墙：每个节点 [x, 下墙 f, 下墙顶, 中墙 f, 中墙顶, 上墙 f, 上墙顶]
export const EAST = [[13, 60, 84, 56.4, 95, 52.6, 105], [30, 60, 88.5, 55, 97, 51.4, 105.6], [46, 60, 93, 52, 100, 47, 106], [62, 58, 98, 48, 103, 41, 107], [75, 51, 102, 40, 105.4, 32, 107.6]];
export const WEST = [[-76, 48, 84, 43, 90, 38, 96], [-60, 56, 84.5, 51, 92, 46.5, 100], [-44, 60, 85, 53.5, 94, 48, 102.5], [-28, 60, 85, 55.6, 95, 51.6, 104], [-13, 60, 84, 56.4, 95, 52.6, 105]];

// 一棵树：树干、几根粗枝 + 好几团叶子（近看）／几颗凹凸的球（远看）。t＝颜色（0 深绿、0.5 橄榄绿、1 红叶）；kind：oak 阔叶、pine 尖的、bush 灌木（没有树干）
export function tree(K, x, f, y, r, tall = 1, t = 0.3, seed = 1, kind = 'oak') {
  const c = P(x, f), h = H(y), R = r / S, rn = (k) => h2(seed * 3.17 + k * 1.37, k * 0.73 + seed), L = [], lean = (rn(3) - 0.5) * 0.35 * R;   // L＝一团团：[x, y, z, 半径, 竖向拉长]
  if (kind === 'pine') { /* 尖树一层一层的枝在 castlegreen.js 里长 */ }
  else if (kind === 'bush') { const n = 3; for (let i = 0; i < n; i++) { const a = rn(i) * 6.28; L.push([c[0] + Math.cos(a) * R * 0.45 * (n > 1), h + R * (0.38 + 0.2 * rn(i + 5)), c[1] + Math.sin(a) * R * 0.45 * (n > 1), R * (n > 1 ? 0.62 + 0.2 * rn(i + 9) : 1), 0.8]); } }
  else { const n = 6, y0 = h + R * 1.05 * tall; L.push([c[0] + lean, y0 + R * 0.5 * tall, c[1], R * 0.72, 0.95]); for (let i = 1; i < n; i++) { const a = i * (6.283 / (n - 1)) + rn(i) * 1.1; L.push([c[0] + lean * 0.5 + Math.cos(a) * R * 0.62, y0 + R * (rn(i + 5) - 0.42) * 0.75 * tall, c[1] + Math.sin(a) * R * 0.62, R * (0.46 + 0.2 * rn(i + 9)), 0.85]); } }
  growCastle(K, { c, h, R, L, kind, t, seed, far: K.FAR, S, tall });   // L＝树冠的几团，远看近看同一份，换级时轮廓不会跳
}
// 山上的树：给世界座标
export function treeAt(K, wx, wz, y, r, t, seed, kind) { const [f, s] = castleLocal(wx, wz); tree(K, -s, f, y, r, 1, t, seed, kind); }
// 爬墙的常春藤：从墙脚往上铺开、越高越少（F＝哪道墙，u 往右几米，y0 墙脚高度，w 多宽，hh 多高）
export function ivy(K, F, u, y0, w, hh, seed = 1, t = 0.1) {
  climb(K, F, u, y0, w, hh, seed, t, vn);
}
// 一块岩石：压扁的多面体，表面起伏
function rock(K, x, f, y, r, seed) {
  if (K.FAR && r < 2.2) return;
  const c = P(x, f), h = H(y), R = r / S, nu = K.FAR ? 6 : 12, nv = K.FAR ? 3 : 6, p = (i, j) => { const a = i / nu * 6.2832 + seed, b = (j / nv) * Math.PI * 0.62, k = Math.min(1, j * 1.6), q = 0.72 + 0.6 * vn(Math.cos(a) * 1.7 * k + seed * 3, Math.sin(a) * 1.7 * k + b * 2.1 + seed), z = Math.sin(b), e = 0.25 * k + 0.95 * z; return [c[0] + Math.cos(a) * R * q * e * 1.15, h - R * 0.35 + Math.cos(b) * R * q * 0.95, c[1] + Math.sin(a) * R * q * e]; };   // k：最上面那圈缩成一个点（2026-12-23：以前没缩，顶上露出星星形的洞）
  const nm = (i, j) => { const e = 0.5, a = p(i - e, Math.max(0.02, j - e)), b = p(i + e, Math.max(0.02, j - e)), d = p(i - e, j + e), g = p(i + e, j + e), n = K.norm(K.cross(K.sub(g, a), K.sub(d, b))), q = p(i, j); return n[0] * (q[0] - c[0]) + n[1] * (q[1] - h + R * 0.6) + n[2] * (q[2] - c[1]) < 0 ? n.map((v) => -v) : n; };
  K.withSt({ m: M.ROCK, t: 0.1 + 0.4 * h2(seed, 4), seed: 0, foot: -1e4, top: 1e4 }, () => { for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const V = [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]]; for (const T of j ? [[0, 1, 2], [0, 2, 3]] : [[0, 2, 3]]) K.face(T.map((k) => p(...V[k])), { ns: T.map((k) => nm(...V[k])), ao: T.map((k) => (V[k][1] >= nv - 1 ? 0.6 : 1)) }); } });
}
// 墙顶：矮墙 + 压顶石；cren＝城齿
function topWall(K, F, y0, y1, th = 0.55, cren = false, noBack = false) {
  const h = (u) => y0 + ((y1 - y0) * u) / F.L, q = (u, y, o) => F.at(u, y, o);
  if (!noBack) K.withSt({ m: M.RUB, foot: -1e4 }, () => K.quad(q(F.L, h(F.L) - 0.9, -th), q(0, h(0) - 0.9, -th), q(0, h(0), -th), q(F.L, h(F.L), -th)));
  K.withSt({ m: M.CARVE, foot: -1e4 }, () => { K.quad(q(0, h(0), 0.12), q(F.L, h(F.L), 0.12), q(F.L, h(F.L), -th - 0.1), q(0, h(0), -th - 0.1)); K.quad(q(0, h(0) - 0.2, 0.12), q(F.L, h(F.L) - 0.2, 0.12), q(F.L, h(F.L), 0.12), q(0, h(0), 0.12));
    if (K.FAR) return; const b = -th - 0.1, a0 = h(0), a1 = h(F.L);   // 背面那条边、前后挑出来的底、两头的端面（以前没有，从下面和旁边看是穿的）
    K.quad(q(F.L, a1 - 0.2, b), q(0, a0 - 0.2, b), q(0, a0, b), q(F.L, a1, b)); K.quad(q(0, a0 - 0.2, b), q(F.L, a1 - 0.2, b), q(F.L, a1 - 0.2, 0.12), q(0, a0 - 0.2, 0.12), { ao: 0.5 });
    K.quad(q(0, a0 - 0.2, b), q(0, a0 - 0.2, 0.12), q(0, a0, 0.12), q(0, a0, b)); K.quad(q(F.L, a1 - 0.2, 0.12), q(F.L, a1 - 0.2, b), q(F.L, a1, b), q(F.L, a1, 0.12)); });
  if (cren) { const n = Math.max(2, Math.round(F.L / 2.6)), w = F.L / n; for (let i = 0; i < n; i++) { const u = w * (i + 0.18), y = h(u + w * 0.32); K.withSt({ m: M.RUB }, () => K.box2(F, u, u + w * 0.64, y - 0.25, y + 1.0, -th, 0.02)); if (!K.FAR) K.withSt({ m: M.CARVE }, () => K.box6(F, u - 0.05, u + w * 0.64 + 0.05, y + 1.0, y + 1.13, -th - 0.06, 0.1)); } }
}

const NEAR_T = (x, f, r) => Math.hypot(x + 81, f - 43) < 3.9 + r * 0.95 || Math.hypot(x - 80, f - 44) < 7.5 + r * 0.95;   // 树冠会碰到两头的圆塔（以前叶子插进尖顶里）
// 离运货滑道太近（x, f 城堡座标，r 树冠几米）
const NEAR_R = (x, f, r) => { const p = P(x, f), q = rampAt(p[0], p[1]); return q.t > -1 && q.t < q.L + 2 && Math.abs(q.o) < RAMP.hw + RAMP.cu + (r / S) * 0.85; };
// 一道墙被滑道穿过的那一截：[从 u 几, 到 u 几, 中间, 那里的石面多高]；没穿过回 null
function rampCut(F) {
  const A = F.at(0, 0), B = F.at(F.L, 0), o0 = rampAt(A[0], A[2]).o, o1 = rampAt(B[0], B[2]).o; if (o0 * o1 > 0) return null;
  const u = (F.L * o0) / (o0 - o1), w = ((RAMP.hw + RAMP.cu - 0.12) * F.L) / Math.abs(o1 - o0), c = F.at(u, 0), q = rampAt(c[0], c[2]); return q.t < 0 || q.t > q.L ? null : [u - w, u + w, u, q.h];
}
// 城里原来就有的树（buildAbbey 填：[x, f, 树冠半径]）：城堡这边的树和灌木别种进它里面
export const AVOID = [];
export const FOOT = { h: islandH };   // 塔脚的石头坐在多高的地上（另外一条线算的时候没有挖平的路，geow.js 换成存好的答案）
const IN_TREE = (x, f, r) => AVOID.some(([a, b, q]) => Math.hypot(x - a, f - b) < q * 0.9 + r);
const NOBUTT = (east, i) => !east && i === 2;   // 下层挡土墙：西边 [-44, -28] 那一段紧贴着街，扶壁会踩到石板路上 → 不做
// 上层草坡往里伸多深、升多高（两头和西边凹进去的地方要伸深一点才碰得到修道院的墙，不然后面是一道悬空的边）
const DEP = (N) => ({ 46: 17, 62: 18, 75: 27, '-44': 18.5, '-60': 19.5 })[N[0]] ?? 11, RIS = (N) => (N[0] === 75 ? 0.9 : 3.2);
// 草坡最里面那条边 [x, f]：沿着修道院南面的墙、往墙里伸 0.8 米（转折的地方放在房子里面）
//   2026-12-23：以前两头拉直线，墙凹进去的地方空了 4～10 米，从上面看下去是一条深二十几米的坑
const BACK = [[-76, 27], [-63, 27], [-61.7, 22], [-57, 22.3], [-38, 23.1], [-36.6, 30], [-19.5, 33.6], [-18, 41.6], [-13, 41.6], [13, 40.4], [18, 39.6], [30, 39.6], [35.5, 34.5], [37, 31.5], [39, 31.4], [42, 29.1], [45, 26.8], [48, 24.4], [50.6, 22.2], [54, 21], [58.5, 19.5], [60.5, 17.6], [62.4, 17.6], [65, 11.4], [67.6, 5.2], [68.8, 4.4], [75, 4.4]];
const backF = (x) => { let i = 0; while (i < BACK.length - 2 && x > BACK[i + 1][0]) i++; const [a, b] = [BACK[i], BACK[i + 1]]; return a[1] + (b[1] - a[1]) * cl((x - a[0]) / (b[0] - a[0]), 0, 1); };
// 上层草坡的一列（t＝从 A 到 B 走了几成）：f0 起点、y0 起点多高、d0 走多深升完 r0、d1 一共多深
const slopeCol = (A, B, t) => { const mx = (a, b) => a + (b - a) * t, x = mx(A[0], B[0]), f0 = mx(A[5], B[5]) - 0.5; return { x, f0, y0: mx(A[6], B[6]), d0: mx(DEP(A), DEP(B)) - 0.5, r0: mx(RIS(A), RIS(B)), d1: f0 - backF(x) }; };
// (x, f) 那里的草坡多高；门楼后面（|x| < 13）是门楼顶的石板平台
const PLAT = 99.24, upY = (x, f) => { if (Math.abs(x) < 13) return PLAT; const L = x > 0 ? EAST : WEST; for (let i = 0; i + 1 < L.length; i++) { const A = L[i], B = L[i + 1]; if (x < A[0] || x > B[0]) continue; const c = slopeCol(A, B, (x - A[0]) / (B[0] - A[0])); return c.y0 + c.r0 * cl((c.f0 - f) / c.d0, 0, 1); } return 106; };
// 台地东西两头的封墙、跟圆堡和小圆塔接起来的那一小段（2026-12-23）
const PIER = [-75.7, 47.9, 1.2, 0.749, 88.1];   // 西头三道墙的墙头碰在一起的地方立一根方墩包住：[x, f, 半边长, 转多少, 顶多高]
function terraceEnds(K) {
  // o：cren 城齿、back 背面也要整面墙（看得到背面的）、nb 不做扶壁
  const w = (a, b, y0, y1, o = {}) => {
    let lo = 1e9, gm = -1e9; for (let i = 0; i <= 8; i++) { const t = i / 8, x = a[0] + (b[0] - a[0]) * t, f = a[1] + (b[1] - a[1]) * t; lo = Math.min(lo, lowG(x, f)); gm = Math.max(gm, ringH(false, x, f)); }
    const A = P(...a), B = P(...b), h0 = H(lo - 3.4), F = K.wall(A, B, h0, H(Math.max(y0, y1)), { m: M.RUB, t: 0.45, foot: H(gm), top: H(Math.max(y0, y1)), prof: [[0, H(y0)], [Math.hypot(B[0] - A[0], B[1] - A[1]), H(y1)]] }), q = (u, y, d) => F.at(u, y, d); topWall(K, F, H(y0), H(y1), 0.6, o.cren, o.back);
    if (o.back) K.wall([B[0] - F.n[0] * 0.6, B[1] - F.n[1] * 0.6], [A[0] - F.n[0] * 0.6, A[1] - F.n[1] * 0.6], h0, H(Math.max(y0, y1)), { m: M.RUB, foot: H(gm), prof: [[0, H(y1)], [F.L, H(y0)]] });
    K.withSt({ m: M.RUB, t: 0.45, foot: H(gm), top: H(Math.max(y0, y1)) }, () => { K.quad(q(0, h0, -0.6), q(0, h0, 0), q(0, H(y0), 0), q(0, H(y0), -0.6)); K.quad(q(F.L, h0, 0), q(F.L, h0, -0.6), q(F.L, H(y1), -0.6), q(F.L, H(y1), 0)); });   // 两头的端面（以前没有，墙头看进去是空心的）
    if (!o.nb) { const n = Math.floor(F.L * S / 7); for (let i = 0; i < n; i++) { const t = (i + 0.5) / n, yt = y0 + (y1 - y0) * t; K.withSt({ m: M.RUB }, () => K.butt(F, F.L * t, 1.1, [[h0, 1.5], [H(gm + (yt - gm) * 0.5), 0.9]], H(yt) - 1.5, { foot: H(gm), k: 1.8 })); } }
    return F;
  };
  // 东头（墙朝东，左＝南）；最北那道的墙头再拐进修道院的墙里（以前停在半空，离修道院的墙还差 0.85 米）
  w([75, 51.4], [75, 39.8], 102.9, 102.9); w([75, 40.4], [75, 31.8], 106.2, 108.7); w([75, 32.4], [75, 4], 108.9, 109.4, { back: true }); w([75, 4], [68.2, 4], 109.4, 109.4, { back: true, nb: true }); w([74.4, 51], [75.9, 49.2], 102.9, 102.9, { cren: true, back: true, nb: true });   // 只到圆堡的墙面里 20 厘米：以前一路伸到圆堡中心，墙垛的盖石从平台上冒出来
  // 西头（墙朝西，左＝北）
  w([-76, 29], [-76, 38.4], 100.2, 97.2); w([-76, 37.8], [-76, 43.4], 93.4, 91.2); w([-76, 42.8], [-76, 48], 85.6, 85.6); w([-81, 43], [-75.7, 47.9], 87.4, 86.2, { cren: true, back: true, nb: true });
  // 西头：三个墙头（短墙、封墙、挡土墙）高低错开碰在一起，中间有缝 → 方墩从地里一直到顶，包住三个墙头；短墙和封墙中间那个三角形的坑铺上石板
  { const [x, f, r, a, y] = PIER, c = P(x, f), t = H(y), R = r / S; let lo = 1e9; for (const [u, v] of [[0, 0], [r, 0], [-r, 0], [0, r], [0, -r]]) lo = Math.min(lo, lowG(x + u * 1.4, f + v * 1.4));
    K.withSt({ m: M.RUB, t: 0.45, foot: H(ringH(false, x, f)), top: t }, () => K.obox(c, a, R, R, H(lo - 3.2), t, { cap: false }));
    K.withSt({ m: M.CARVE, foot: -1e4 }, () => { K.obox(c, a, R + 0.12, R + 0.12, t - 0.02, t + 0.2, { bot: true }); K.obox(c, a, R + 0.03, R + 0.03, t + 0.2, t + 0.8, { taper: 0.12 }); });
    K.capPoly([P(-81, 43.2), P(-75.7, 47.9), P(-75.7, 42.6), P(-79, 41.2)], H(85.5), M.PAVE); }
}

// 塔顶的旗：[东, 南, 旗子挂多高, 旗杆脚踩的那块地多高, 是不是插在尖屋顶上]。旗布在 abbey.js
export const FLAGS = [[8.4, 53, 103.4, 100.89], [-8.4, 53, 103.4, 100.89], [80, 44, 107.6, 103.96], [-81, 43, 97.8, 97.55, true]];
function flagPoles(K) {
  for (const [x, f, y, g, roof] of FLAGS) {
    const c = P(x, f), b = H(g), t = H(y + 3.5), m = (v) => v / S;
    K.withSt({ foot: -1e4, top: 1e4, seed: 0, t: 0.35, ao: 1 }, () => {
      if (K.FAR) { K.withSt({ m: M.WOOD }, () => K.ring(c, m(0.085), m(0.06), b - m(0.05), t, { seg: 5 })); if (!roof) K.withSt({ m: M.CARVE }, () => { K.ring(c, m(0.42), m(0.3), b, b + m(0.5), { seg: 6 }); K.disc(c, m(0.3), b + m(0.5), { seg: 6 }); }); return; }
      if (!roof) {
        K.withSt({ m: M.CARVE }, () => { for (const [r0, r1, h0, h1] of [[0.44, 0.44, -0.04, 0.15], [0.44, 0.36, 0.15, 0.2], [0.33, 0.29, 0.2, 0.5], [0.29, 0.25, 0.5, 0.55], [0.25, 0.06, 0.55, 0.57]]) K.ring(c, m(r0), m(r1), b + m(h0), b + m(h1), { seg: 8, ao: h0 < 0 ? 0.8 : 1 }); });   // 石座
        for (let i = 0; i < 4; i++) { const a = (i + 0.5) * 1.5708, p = (r, h) => [c[0] + Math.cos(a) * m(r), b + m(h), c[1] + Math.sin(a) * m(r)]; K.rod(p(0.34, 0.2), p(0.07, 1.15), m(0.017), M.LEAD, 5); }   // 四根斜撑
      }
      K.withSt({ m: M.LEAD }, () => { for (const h of roof ? [0.12] : [0.56, 1.1]) { K.ring(c, m(0.1), m(0.1), b + m(h), b + m(h + 0.13), { seg: 8 }); K.ring(c, m(0.1), m(0.05), b + m(h + 0.13), b + m(h + 0.135), { seg: 8 }); K.ring(c, m(0.05), m(0.1), b + m(h - 0.005), b + m(h), { seg: 8, ao: 0.6 }); } });   // 铁箍
      K.withSt({ m: M.WOOD }, () => K.ring(c, m(0.072), m(0.05), b - m(0.05), t, { seg: 10 }));   // 木杆
      { const q = (h, o) => [c[0] - m(o), b + m(h), c[1] + m(0.02)], top = (t - b) * S - 0.1; K.rod(q(top, 0.075), q(roof ? 0.4 : 1.35, 0.1), m(0.008), M.CARVE, 3); K.rod(q(roof ? 0.42 : 1.42, 0.06), q(roof ? 0.42 : 1.42, 0.14), m(0.014), M.LEAD, 4); }   // 升旗的绳子、绑绳子的铁钩
    });
  }
}
export function base(K) {
  K.set({ m: M.RUB, foot: H(78), top: 1e4, t: 0.45, seed: 0, ao: 1 });
  const wild = (a, b, c, d, o = {}) => K.withSt({ m: M.ROCK, foot: -1e4, top: 1e4, seed: 0 }, () => {   // 野坡：细网格、起伏、石头和草一块块混着
    const len = Math.hypot(b[0] - a[0], b[2] - a[2]), nu = K.FAR ? (o.ts ? o.ts.length - 1 : Math.max(2, Math.round(len / 5))) : Math.max(3, Math.round(len / 1.3)), nv = K.FAR ? 1 : o.nv ?? 5, L = (p, q, t) => p.map((v, i) => v + (q[i] - v) * t), at = (i, j) => { const p = o.at ? o.at(K.FAR ? o.ts[i] : i / nu, j / nv) : L(L(a, b, i / nu), L(d, c, i / nu), j / nv), e = Math.min(1, j * 1.2, (nv - j) * 1.2) * (o.calm ? o.calm(p[0]) : 1); p[1] += e * ((fb(p[0] * 0.42, p[2] * 0.42) - 0.42) * (o.k ?? 2.4) + (vn(p[0] * 1.7, p[2] * 1.7) - 0.5) * 0.45); const r = rampAt(p[0], p[2]); if (Math.abs(r.o) < 5 && r.t > -1.5 && r.t < r.L + 1.5) { const lim = r.h - 0.9 + Math.max(0, Math.abs(r.o) - 1.8) * 1.15; if (p[1] > lim) p[1] = lim; } return p; };
    const TM = new Map(), tv = (i, j) => { const k = i * 100 + j; let v = TM.get(k); if (v !== undefined) return v; const p = at(i, j), n = K.norm(K.cross(K.sub(at(i, Math.min(nv, j + 1)), at(i, Math.max(0, j - 1))), K.sub(at(Math.min(nu, i + 1), j), at(Math.max(0, i - 1), j)))); v = cl(0.3 + 0.75 * fb(p[0] * 0.2 + 3, p[2] * 0.2) + 0.35 * (Math.abs(n[1]) - 0.75), 0, 1); TM.set(k, v); return v; };
    const NM = new Map(), nv2 = (i, j) => { const k = i * 100 + j; let v = NM.get(k); if (v) return v; v = K.norm(K.cross(K.sub(at(i, Math.min(nv, j + 1)), at(i, Math.max(0, j - 1))), K.sub(at(Math.min(nu, i + 1), j), at(Math.max(0, i - 1), j)))); if (v[1] < 0) v = v.map((e) => -e); NM.set(k, v); return v; };   // 每个点圆滑的朝向
    for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) { const I = [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]], q = I.map((e) => at(...e)), t = I.map((e) => tv(...e)); for (const T of [[0, 1, 2], [0, 2, 3]]) { const V = T.map((e) => q[e]), g = T.map((e) => t[e]); K.face(V, K.FAR ? { ts: g } : { ts: g, ns: T.map((e) => nv2(...I[e])) }); sowFace(K, V, g, 3.6, i * 41 + j * 7 + T[1] + Math.round(a[0] * 13), PATCH); } }
  });
  const strip = (a, b, c, d, m, o = {}) => K.withSt({ m, t: o.t ?? 0.7, foot: -1e4 }, () => {   // 两道墙中间那条地：细分一点、有起伏
    const nu = K.FAR ? 2 : Math.max(2, Math.round(Math.hypot(b[0] - a[0], b[2] - a[2]) / 2.2)), nv = K.FAR ? 1 : 3, L = (p, q, t) => p.map((v, i) => v + (q[i] - v) * t), at = (i, j) => { const p = L(L(a, b, i / nu), L(d, c, i / nu), j / nv); if (i > 0 && j > 0 && i < nu && j < nv) p[1] += (vn(p[0] * 0.35, p[2] * 0.35) - 0.4) * (o.k ?? 0.8); return p; };
    for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) { const q = [at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1)]; K.face([q[0], q[1], q[2]]); K.face([q[0], q[2], q[3]]); if (m === M.ROCK) { sowFace(K, [q[0], q[1], q[2]], [0.7, 0.7, 0.7], 3.6, i * 53 + j * 11 + Math.round(a[0] * 17), PATCH); sowFace(K, [q[0], q[2], q[3]], [0.7, 0.7, 0.7], 3.6, i * 59 + j * 13 + Math.round(a[0] * 19), PATCH); } }
  });
  let sd = 7; const BT = [];   // BT：种好的大树 [x, f, 树冠半径]，新的一棵别种进它中间
  const side = (L, east) => {
    for (let i = 0; i + 1 < L.length; i++) {
      const A = L[i], B = L[i + 1], len = Math.hypot(B[0] - A[0], B[1] - A[1]);
      const mk = (k, foot0, foot1, m, cren, bt) => {   // 一道墙：底埋进地里、顶是斜的、隔几米一道小扶壁
        const a = P(A[0], A[k]), b = P(B[0], B[k]), y0 = H(A[k + 1]) + 0.75, y1 = H(B[k + 1]) + 0.75, h0 = Math.min(H(foot0), H(foot1)) - 2.5, F0 = K.frame(a, b), ops = [];
        if (k === 1 && !K.FAR) for (let u = 6; u < F0.L - 4; u += 8.5) ops.push({ k: 'rect', u, h: H(foot0 + (foot1 - foot0) * (u / F0.L)) + 3.2, w: 0.22, H: 1.3, glass: false, dep: 0.5 });
        const cut = k > 1 ? rampCut(F0) : null, hU = (u) => y0 + ((y1 - y0) * u) / F0.L, wo = { m, foot: Math.min(H(foot0), H(foot1)), top: Math.max(y0, y1) };   // cut＝运货滑道从这里穿过去
        const part = (u0, u1) => { const p = F0.at(u0, 0), q = F0.at(u1, 0), G = K.wall([p[0], p[2]], [q[0], q[2]], h0, Math.max(hU(u0), hU(u1)), { ...wo, prof: [[0, hU(u0)], [u1 - u0, hU(u1)]], ops }); topWall(K, G, hU(u0), hU(u1), 0.6, cren); return G; };
        const F = cut ? Object.assign(F0, { h0, h1: Math.max(y0, y1) }) : part(0, F0.L);
        if (cut) { part(0, cut[0]); part(cut[1], F0.L); K.withSt(wo, () => { for (const [u, d] of [[cut[0], -2], [cut[1], 2]]) K.faceO([F.at(u, cut[3] - 2.5, 0.1), F.at(u, cut[3] - 2.5, -0.68), F.at(u, hU(u), -0.68), F.at(u, hU(u), 0.1)], F.at(u + d, cut[3], -0.3)); }); }   // 断口两边的端面
        const inCut = (u, w) => cut && Math.abs(u - cut[2]) < cut[1] - cut[2] + w;
        { const s0 = sd++, nI = Math.floor(F.L / 9 + h2(s0, 9)); for (let j = 0; j < nI; j++) { const s = sd++, u = F.L * h2(s, 1), y = Math.max(H(foot0 + (foot1 - foot0) * (u / F.L)), h0 + 1), top = y0 + ((y1 - y0) * u) / F.L; if (inCut(u, 0.8 + 1.7 * h2(s, 2))) continue; ivy(K, F, u, y, 1.6 + 3.4 * h2(s, 2), Math.min((top - y) * (0.45 + 0.6 * h2(s, 3)), 9), s, h2(s, 4) > 0.9 ? 0.95 : 0.35 * h2(s, 5)); } }
        if (k > 1 || !east) for (let j = 0, m2 = Math.max(1, Math.round(F.L / 6.5)); j < m2; j++) { const s = 5200 + i * 97 + k * 31 + j * 7 + (east ? 0 : 500), u = F.L * ((j + 0.15 + 0.7 * h2(s, 1)) / m2); if (h2(s, 2) < 0.3 || inCut(u, 3)) continue; hang(K, F, u, hU, 1.6 + 4.2 * h2(s, 3), 1.3 + 2.6 * h2(s, 4) ** 1.4, s); }
        const n = k === 1 && NOBUTT(east, i) ? 0 : Math.max(1, Math.round(F.L / bt)); K.withSt({ m }, () => { for (let j = 0; j < n; j++) { const u = (F.L * (j + 0.5)) / n, yt = y0 + ((y1 - y0) * u) / F.L; if (inCut(u, 1)) continue; K.butt(F, u, 1.0 + 0.5 * h2(j, i), [[h0, 1.5], [h0 + (yt - h0) * 0.55, 0.9]], yt - 1.6, { foot: H(foot0), k: 1.8 }); } });
        return F;
      };
      const g0 = ground(A[0], A[1] + 1), g1 = ground(B[0], B[1] + 1);
      mk(1, g0, g1, M.RUB, east, 9); mk(3, A[2], B[2], M.RUB, false, 7.5); mk(5, A[4], B[4], M.ASH, false, 8);
      if (!K.FAR && i > 0) for (const [k, m2] of [[3, M.CARVE], [5, M.CARVE]]) { const L0 = L[i - 1], a = P(L0[0], L0[k]), b = P(A[0], A[k]), c = P(B[0], B[k]), F1 = K.frame(a, b), F2 = K.frame(b, c), q1 = F1.at(F1.L, 0, -0.29), q2 = F2.at(0, 0, -0.29), y = H(A[k + 1]) + 0.75; if (rampAt(b[0], b[1]).t > -1 && Math.abs(rampAt(b[0], b[1]).o) < RAMP.hw + RAMP.cu + 0.5) continue; K.withSt({ m: m2, foot: -1e4 }, () => K.obox([(q1[0] + q2[0]) / 2, (q1[2] + q2[2]) / 2], Math.atan2(c[1] - a[1], c[0] - a[0]), 0.5, 0.47, y - 0.23, y + 0.05, { bot: true })); }   // 转角的压顶石
      const q = (N, k, dy = 0, df = 0) => { const p = P(N[0], N[k] - df); return [p[0], H(N[k + 1] + dy), p[1]]; }, q2 = (N, k, y) => { const p = P(N[0], N[k]); return [p[0], H(y), p[1]]; };
      // 下层：东边是一路往上的石阶，西边是草地；中层、上层草坡
      if (east && !K.FAR) { const a = q(A, 1, 0, 0.5), b = q(B, 1, 0, 0.5), c = q2(B, 3, B[2] + 0.1), d = q2(A, 3, A[2] + 0.1), n = Math.round((B[2] - A[2]) / 0.2), mx = (p, r, t) => p.map((v, j) => v + (r[j] - v) * t); K.withSt({ m: M.PAVE, t: 0.6, foot: -1e4 }, () => { for (let s = 0; s < n; s++) { const t0 = s / n, t1 = (s + 1) / n, y = (p, h) => [p[0], h, p[2]], hy = a[1] + ((b[1] - a[1]) * (s + 1)) / n, a0 = mx(a, b, t0), a1 = mx(a, b, t1), d0 = mx(d, c, t0), d1 = mx(d, c, t1); K.face([y(a0, hy), y(a1, hy), y(d1, hy), y(d0, hy)]); K.face([y(d0, hy - 0.16), y(a0, hy - 0.16), y(a0, hy), y(d0, hy)], { ao: 0.7 }); } }); } else strip(q(A, 1, 0, 0.5), q(B, 1, 0, 0.5), q2(B, 3, B[2] + 0.3), q2(A, 3, A[2] + 0.3), east ? M.PAVE : M.ROCK);
      wild(q(A, 3, 0, 0.5), q(B, 3, 0, 0.5), q2(B, 5, B[4] + 2.4), q2(A, 5, A[4] + 2.4), { k: 2.2 });
      {   // 上层草坡：先照原来的斜度往上，升完以后平平地接到修道院的墙里
        const at = (t, s) => { const c = slopeCol(A, B, t), dd = c.d1 * s, p = P(c.x, c.f0 - dd); return [p[0], H(c.y0 + c.r0 * Math.min(1, dd / c.d0)), p[1]]; };
        const ts = [0, ...BACK.map(([x]) => (x - A[0]) / (B[0] - A[0])).filter((t) => t > 0.02 && t < 0.98), 1]; if (ts.length < 4) ts.splice(1, ts.length - 2, 1 / 3, 2 / 3);
        wild(at(0, 0), at(1, 0), at(1, 1), at(0, 1), { k: 3, nv: 12, at, ts, calm: (e) => cl((Math.abs((e - e0) * S) - 13) / 3, 0, 1) });   // calm：靠门楼那两头别起伏，才不会从侧墙顶冒出来
      }
      // 树、灌木、露出来的岩石
      const N = (u, k, df) => [A[0] + (B[0] - A[0]) * u, A[k] + (B[k] - A[k]) * u - df, A[k + 1] + (B[k + 1] - A[k + 1]) * u];
      // 照真照片：上层坡脚是一丛丛灌木和几棵大树，中层密密一排大树（深绿、橄榄、几棵尖的），乱石夹在中间
      for (let j = 0; j < len / 1.05; j++) {
        const s = sd++, u0 = (j + h2(s, 1)) / (len / 1.05), z = h2(s, 2), lay = z < 0.3 && !east ? 1 : z < 0.62 ? 3 : 5, dp = lay === 5 ? 8.5 : 3.4, df = 1.2 + dp * h2(s, 3), rq = h2(s, 4) > (lay === 5 ? 0.8 : 0.5) ? (2.4 + 2.2 * h2(s, 5)) * 1.12 : (0.7 + 1.25 * h2(s, 5) ** 1.5) * 1.05, xm = Math.sign(A[0] + B[0]) * (13.75 + rq), x0 = A[0] + (B[0] - A[0]) * u0, u = Math.abs(x0) < Math.abs(xm) ? (xm - A[0]) / (B[0] - A[0]) : u0; if (u < 0 || u > 1) continue;   // 树冠碰到大门侧墙：往旁边挪
        const p = N(u, lay, df), y = p[2] + (lay === 5 ? (df * (RIS(A) + (RIS(B) - RIS(A)) * u)) / (DEP(A) + (DEP(B) - DEP(A)) * u) : df * 0.2), big = h2(s, 4) > (lay === 5 ? 0.8 : 0.5), k = h2(s, 8), t = h2(s, 6) > 0.955 ? 1 : h2(s, 6) * 0.62;
        { const cr = big ? 2.4 + 2.2 * h2(s, 5) : 0.7 + 1.25 * h2(s, 5) ** 1.5; if (NEAR_T(p[0], p[1], cr) || NEAR_R(p[0], p[1], cr) || (!big && (p[0] + cr > 74.6 || p[0] - cr < -75.6))) continue; if (big && (lay !== 5 || df > 3)) { if (BT.some(([a, c, q]) => Math.hypot(p[0] - a, p[1] - c) < (q + cr) * 0.28)) continue; BT.push([p[0], p[1], cr]); } }
        if (big && (lay !== 5 || df > 3)) tree(K, p[0], p[1], y - 0.2, 2.4 + 2.2 * h2(s, 5), 0.95 + 0.4 * h2(s, 7), t, s, k > 0.84 ? 'pine' : 'oak'); else if (!K.FAR || h2(s, 5) > 0.45) tree(K, p[0], p[1], y - 0.15, 0.7 + 1.25 * h2(s, 5) ** 1.5, 1, t * 0.9, s, 'bush');
      }
      for (let j = 0; j < len / 2.4; j++) { const s = sd++, lay = h2(s, 2) < 0.35 ? 3 : 5, rr = 0.5 + (lay === 5 ? 2.0 : 1.1) * h2(s, 5) ** 2.2, df = rr * 1.5 + 0.8 + (lay === 5 ? 7 : 1.6) * h2(s, 3), u = h2(s, 1), p = N(u, lay, df); if (NEAR_R(p[0], p[1], rr) || Math.abs(p[0]) < 13.8 + rr * 1.25 || p[0] + rr * 1.6 > 74.6 || p[0] - rr * 1.6 < -75.6) continue; rock(K, p[0], p[1], p[2] + (lay === 5 ? (df * (RIS(A) + (RIS(B) - RIS(A)) * u)) / (DEP(A) + (DEP(B) - DEP(A)) * u) : df * 0.28) + 0.1, rr, s); }
    }
  };
  side(EAST, true); side(WEST, false); terraceEnds(K);
  // 修道院墙脚往上爬的藤（照正南面照片：三个大拱的右边一大片、住所楼脚几丛、倒掉的客栈下面）：[墙左端, 墙右端, 往右几米, 墙脚高, 宽, 高]
  let iv = 0; for (const [a, b, u, y, w, h] of [[[-28.4, 23.4], [-14.2, 26.2], 11.9, -28.5, 5.2, 15], [[-28.4, 23.4], [-14.2, 26.2], 7.4, -28.5, 4, 8], [[-14.2, 33.2], [-3.9, 34], 4.4, -29, 5, 6.5], [[-3.9, 34], [6.2, 32.9], 4.2, -33.6, 4.4, 14], [[6.2, 32.9], [15.9, 31.2], 2.1, -33.6, 4.2, 12.5], [[6.2, 32.9], [15.9, 31.2], 7, -28.5, 3.6, 5], [[15.9, 34.9], [31.3, 29.6], 4.6, -28.5, 4.4, 5.5], [[15.9, 34.9], [31.3, 29.6], 12.2, -28.5, 4, 8.5], [[-58, 21.6], [-43.4, 28.4], 2.9, -38, 3, 9], [[-58, 21.6], [-43.4, 28.4], 11.6, -36, 3.6, 12], [[-44.4, 17.4], [-28.4, 18.6], 13.4, -28, 5, 9]]) ivy(K, K.frame(a, b), u, y, w, h, 700 + iv++ * 3, iv === 5 ? 0.9 : 0.15);
  // 墙脚一丛丛的灌木（真的是一整片绿，墙从绿里长出来）
  for (let i = 0; i < 74; i++) { const s = 640 + i, x = -48 + 96 * ((i + h2(s, 1)) / 74), f = 46 - Math.abs(x + 4) * 0.02 + 3.4 * h2(s, 2) - (x < -20 ? 9 * sm(-20, -34, x) : 0) - (x > 24 ? 7 * sm(24, 44, x) : 0); if (Math.abs(x) < 14 || NEAR_R(x, f, 1.0 + 1.7 * h2(s, 5) ** 1.4)) continue; if (K.FAR && h2(s, 3) < 0.4) continue; tree(K, x, f, upY(x, f) - 0.15, 1.0 + 1.7 * h2(s, 5) ** 1.4, 1, 0.55 * h2(s, 6), s, 'bush'); }
  if (!K.FAR) for (const [x0, x1, n] of [[-56, -41, 9], [-34.5, -22.5, 7], [42, 50, 5], [61.5, 73, 8]]) for (let i = 0; i < n; i++) { const s = 760 + i + Math.round(x0 * 3), x = x0 + ((x1 - x0) * (i + 0.2 + 0.6 * h2(s, 1))) / n, r = 0.7 + 1.1 * h2(s, 5), f = backF(x) + 1.0 + r * 0.9 + 2.6 * h2(s, 2) ** 2; if (NEAR_R(x, f, r)) continue; tree(K, x, f, upY(x, f) - 0.15, r, 1, 0.5 * h2(s, 6), s, 'bush'); }
  gate(K); lamps(K); flagPoles(K);
  // 东头转角的圆堡（顶上城齿），西头的小圆塔（照片里挑出来那种）
  { const c = P(80, 44), y = H(103.5); K.set({ m: M.RUB, foot: H(82), top: y, t: 0.4 }); K.ring(c, 6.6, 5.4, H(68), H(84), { seg: 26 }); K.ring(c, 5.4, 5.2, H(84), y, { seg: 26 }); K.ringCorb(c, 5.2, y, { d: 0.5, hh: 0.9 }); K.ring(c, 5.75, 5.75, y + 0.25, y + 1.2, { seg: 26 }); K.ring(c, 5.2, 5.2, y + 0.3, y + 1.2, { seg: 26, inn: 1, ao: 0.7 }); K.ring(c, 5.75, 5.2, y + 1.2, y + 1.2, { seg: 26 }); K.disc(c, 5.3, y + 0.35, { m: M.PAVE, seg: 26 }); for (let i = 0; i < 11; i++) K.obox([c[0] + Math.cos((i / 11) * 6.2832) * 5.45, c[1] + Math.sin((i / 11) * 6.2832) * 5.45], (i / 11) * 6.2832, 0.32, 0.95, y + 1.1, y + 2.1, { bot: !K.FAR }); for (let i = 0; i < 9; i++) { const yy = 90 + (i % 3) * 3.4; slitR(K, c, 5.4 - (0.2 * (yy - 84)) / 19.5, 0.4 + i * 0.7, H(yy)); } }
  ringWall(K);   // 外围城墙一整圈（以前只有东西两小段）
  { const c = P(-81, 43), y = H(93); K.set({ m: M.RUB, foot: H(82), top: y, t: 0.5 }); K.ring(c, 2.5, 2.4, H(72), H(87), { seg: 18 }); K.ring(c, 2.4, 2.9, H(87), H(88.6), { seg: 18, ao: 0.7 }); K.ring(c, 2.9, 2.9, H(88.6), y, { seg: 18 }); K.coneRoof(c, 3.3, y + 0.1, 3.6, { seg: 18, ri: 2.8 }); slitR(K, c, 2.9, 1.4, H(90)); slitR(K, c, 2.9, 0.2, H(90)); }
  rockRing(K);
}
function slitR(K, c, r, t, h) {
  const L = K.local([c[0] + Math.cos(t) * r, c[1] + Math.sin(t) * r], t), q = (u, y, o) => { const p = L(o, -u); return [p[0], y, p[1]]; };
  K.withSt({ m: M.DARK, seed: 0 }, () => K.quad(q(-0.13, h, 0.025), q(0.13, h, 0.025), q(0.13, h + 1.3, 0.025), q(-0.13, h + 1.3, 0.025)));
}

// 铁灯笼：底盘、四根角柱、玻璃（金色料的 seed 252：夜里会亮，见 abbeymat.js）、小尖顶。c＝中心、y＝玻璃中间多高、a＝转多少、s＝大小
function lantern(K, c, y, a = 0, s = 1) {
  const r = 0.13 * s, h = 0.19 * s, L = K.local(c, a);
  K.withSt({ m: M.DARK, t: 0, ao: 1, seed: 0, foot: -1e4, top: 1e4 }, () => {
    K.obox(c, a, r * 1.15, r * 1.15, y - h - 0.05 * s, y - h, { bot: true }); K.obox(c, a, r * 1.32, r * 1.32, y + h, y + h + 0.035 * s, { bot: true }); K.obox(c, a, r * 1.32, r * 1.32, y + h + 0.035 * s, y + h + 0.2 * s, { taper: 0.14 });
    for (const [i, j] of [[1, 1], [1, -1], [-1, -1], [-1, 1]]) K.obox(L(i * r * 0.9, j * r * 0.9), a, 0.016 * s, 0.016 * s, y - h, y + h, { cap: false });
  });
}
// 灯挂在哪：[x, f, 高, 光晕半径, 怎么挂]（abbey.js 夜里的光晕用同一份）；墙头的站在城齿顶上
// 每一种挂法的灯笼转几度、放大几倍（本地座标；abbey.js 摆玻璃用）
export const lampPose = (x, f, how) => { if (how === 'post') return [0.15, 1.15]; if (how === 'wall') { const T = [Math.sign(x) * 8.4, 53]; return [Math.atan2(f - T[1], x - T[0]), 1.2]; } return [Math.PI / 4, 1.7]; };
export function abbeyLamps() {
  const L = [[0, 47.6, 82.6, 3.4, 'hang']]; for (const s of [1, -1]) L.push([s * 5.84, 56.9, 79.7, 1.9, 'wall']);
  for (let i = 0; i < 6; i++) { const x = 18 + i * 10, k = EAST.findIndex((n, j) => j + 1 < EAST.length && x < EAST[j + 1][0]), A = EAST[k], B = EAST[k + 1], n = Math.max(2, Math.round(Math.hypot(B[0] - A[0], B[1] - A[1]) / S / 2.6)), t = (cl(Math.floor((x - A[0]) / (B[0] - A[0]) * n), 0, n - 1) + 0.5) / n, q = (j) => A[j] + (B[j] - A[j]) * t; L.push([q(0), q(1) - 0.34, q(2) + 2.42 + 0.66, 1.8, 'post']); }
  return L;
}
function lamps(K) {
  if (K.FAR) return;
  for (const [x, f, y, , how] of abbeyLamps()) {
    const c = P(x, f), h = H(y);
    if (how === 'post') { lantern(K, c, h, 0.15, 1.15); K.withSt({ m: M.CARVE, foot: -1e4 }, () => K.obox(c, 0.15, 0.2, 0.2, H(y - 0.66) - 0.08, H(y - 0.66) + 0.1)); K.rod([c[0], H(y - 0.6), c[1]], [c[0], h - 0.25, c[1]], 0.035, M.DARK, 6); }
    else if (how === 'wall') {   // 从圆塔墙上伸出来一根铁臂，灯笼吊在下面
      const T = P(Math.sign(x) * 8.4, 53), l = Math.hypot(c[0] - T[0], c[1] - T[1]), e = [(c[0] - T[0]) / l, (c[1] - T[1]) / l], at = (d, u) => [T[0] + e[0] * d, h + u, T[1] + e[1] * d];
      lantern(K, c, h, Math.atan2(e[1], e[0]), 1.2); K.rod(at(2.95, 0.66), at(l + 0.12, 0.66), 0.032, M.DARK, 6); K.rod(at(2.95, 0.12), at(l - 0.16, 0.64), 0.024, M.DARK, 6); K.rod(at(l, 0.66), at(l, 0.44), 0.02, M.DARK, 5); K.withSt({ m: M.DARK, seed: 0, ao: 1 }, () => K.obox([T[0] + e[0] * 3.09, T[1] + e[1] * 3.09], Math.atan2(e[1], e[0]), 0.05, 0.1, h + 0.02, h + 0.78, { bot: true }));
    } else { lantern(K, c, h, Math.PI / 4, 1.7); K.rod([c[0], h + 0.6, c[1]], [c[0], H(86.3), c[1]], 0.022, M.DARK, 5); }
  }
}

// ---------- 门楼（照修道院真正的入口 Châtelet）：两座圆塔夹一道拱门，天阶从拱门底下穿过去，一路上到门洞里的大木门 ----------
//   2026-12-23：塔和墙的脚全部伸进地里（到 66 米）；门槛＝天阶那块平台的高度 GATE.y（terrace.js 的 stats.gateY）
export const GATE = { y: 75.05, top: 77.35 };   // y＝门前平台多高；top＝门洞里最上面那级多高（城堡前庭 77 + 路面 0.35）
const GF = 52.5, GB = 45.1, GW = 3.2, TW = [[-8.4, 53], [8.4, 53]];   // 门楼正面、门洞尽头离城堡中心几米；门洞半宽；两座圆塔的中心
function gate(K) {
  const yb = H(66), ys = H(GATE.y), yd = H(GATE.top), yg = H(77), yt = H(99.5), w = GW / S, dp = (GF - GB) / S;
  K.set({ m: M.ASH, foot: ys, top: yt, t: 0.42, seed: 0 });
  const F = K.wall(P(-6, GF), P(6, GF), yb, yt, { foot: ys, ops: [{ k: 'lan', u: 12 / S / 2, h: ys - 0.4, w: 2 * w, H: 10.4 / S + 0.4, r: 0.8, sp: 0.55, dep: 1.4, see: true, cut: true, hood: 0.24 }, { k: 'lan', u: 12 / S / 2, h: yg + 9.4, w: 1.2, H: 2.6, fill: 'g2', sp: 0.2, dep: 0.35, hood: 0.12 }] }), L = F.L, mid = L / 2, q = (u, y, o) => F.at(mid + u, y, o);
  // 门洞里面：两边墙 + 尖拱的顶（一段一段）+ 两道石肋 + 尽头的墙和大木门
  const hs = ys + 5.3, vt = [[1, 0], [0.93, 0.95], [0.76, 1.85], [0.5, 2.6], [0.22, 3.1], [0, 3.3]], V = [...vt.map(([a, b]) => [-a * w, hs + b]), ...vt.slice(0, -1).reverse().map(([a, b]) => [a * w, hs + b])];
  const DG = -1.95;   // 门框的侧壁做到这么深（sp 0.55 + dep 1.4），通道从这里接着做：叠着的话两层墙抢着显示，走动时墙角一条竖线会闪
  K.withSt({ ao: 0.62 }, () => { for (const s of [1, -1]) K.faceO([q(s * w, ys - 1.5, DG), q(s * w, ys - 1.5, -dp), q(s * w, hs, -dp), q(s * w, hs, DG)], q(s * 9, ys + 3, -3)); });
  K.withSt({ ao: 0.42 }, () => { for (let i = 0; i + 1 < V.length; i++) K.faceO([q(V[i][0], V[i][1], DG), q(V[i + 1][0], V[i + 1][1], DG), q(V[i + 1][0], V[i + 1][1], -dp), q(V[i][0], V[i][1], -dp)], q((V[i][0] + V[i + 1][0]) * 2, hs + 20, -3)); });
  K.withSt({ ao: 0.6 }, () => K.faceO([q(-w, ys - 1.5, -dp), q(w, ys - 1.5, -dp), ...V.slice().reverse().map(([a, b]) => q(a, b, -dp))], q(0, ys + 3, -30)));
  const D = [[-1.45, 0], [-1.45, 2.75], [-1.32, 3.35], [-1.0, 3.95], [-0.52, 4.42], [0, 4.7], [0.52, 4.42], [1.0, 3.95], [1.32, 3.35], [1.45, 2.75], [1.45, 0]], dY = yd - 0.05, dk = 0.86;   // 大木门（尖拱）
  K.withSt({ m: M.WOOD, t: 0, ao: 0.95 }, () => K.flat(D.map(([a, b]) => [mid + a * dk, dY + b * dk]), [], (a, b) => F.at(a, b, -dp + 0.1)));
  if (!K.FAR) {
    K.withSt({ m: M.PAVE, ao: 1, foot: -1e4 }, () => K.box2(F, mid - w, mid + w, yd - 0.5, yd + 0.003, -dp, -dp + (46.01 - GB) / S));   // 门槛石板：从木门铺到最上面那一级（路铺到离城堡中心 46 米为止；以前中间露出一条黑泥地）
    K.withSt({ ao: 0.4 }, () => K.flat([[mid - w - 0.4, ys - 1.4], [mid + w + 0.4, ys - 1.4], [mid + w + 0.4, hs + 3.8], [mid - w - 0.4, hs + 3.8]], [K.contour('lan', mid, ys - 0.4, 2 * w, 10.4 / S + 0.4, 0.8)], (a, b) => F.at(a, b, DG)));   // 门框的背板
    K.withSt({ m: M.CARVE, ao: 0.8 }, () => { for (const [k, d, o] of [[0.17, 0.3, 0.02], [0.02, 0.16, 0.1]]) K.bar(F, D.map(([a, b]) => [mid + a * (dk + k), dY + b * (dk + k * 0.8)]), d, -dp + o, -dp + o + 0.2, false); });
    K.withSt({ m: M.DARK, ao: 1 }, () => { K.box2(F, mid - 0.025, mid + 0.025, dY, dY + 3.95, -dp + 0.1, -dp + 0.14); for (const s of [1, -1]) { for (const y of [0.55, 1.5, 2.5]) K.box2(F, mid + Math.min(s * 0.16, s * 1.18), mid + Math.max(s * 0.16, s * 1.18), dY + y, dY + y + 0.09, -dp + 0.1, -dp + 0.17); K.ring([q(s * 0.2, 0, -dp + 0.22)[0], q(s * 0.2, 0, -dp + 0.22)[2]], 0.05, 0.05, dY + 1.02, dY + 1.2, { seg: 6 }); } });
    K.withSt({ m: M.CARVE, ao: 0.62 }, () => { for (const o of [-1.75, -dp + 0.75]) { for (let i = 0; i + 1 < V.length; i++) { const [a0, b0] = V[i], [a1, b1] = V[i + 1], n = (a, b) => [a * 0.86, b - 0.3 * (0.4 + 0.6 * (1 - Math.abs(a) / w))]; const A = n(a0, b0), C = n(a1, b1); K.faceO([q(A[0], A[1], o), q(C[0], C[1], o), q(C[0], C[1], o - 0.45), q(A[0], A[1], o - 0.45)], q((A[0] + C[0]) * 2, hs + 20, o)); K.faceO([q(a0, b0, o), q(a1, b1, o), q(C[0], C[1], o), q(A[0], A[1], o)], q(0, hs, o - 9)); } for (const s of [1, -1]) K.box2(F, mid + Math.min(s * w, s * w * 0.86), mid + Math.max(s * w, s * w * 0.86), ys - 1.2, hs, o - 0.45, o); } });
    // 铁闸门（吊起来一半）、开着的两扇木门
    K.withSt({ m: M.DARK, ao: 1 }, () => { const g0 = ys + 4.5; for (let i = 0; i < 9; i++) { const u = -w * 0.9 + (i * w * 1.8) / 8; K.box2(F, mid + u - 0.045, mid + u + 0.045, g0, g0 + 3.4, -1.56, -1.47); K.ring([q(u, 0, -1.51)[0], q(u, 0, -1.51)[2]], 0.01, 0.07, g0 - 0.26, g0, { seg: 4 }); } for (let j = 0; j < 5; j++) K.box2(F, mid - w, mid + w, g0 + 0.2 + j * 0.62, g0 + 0.29 + j * 0.62, -1.58, -1.45); });
    K.withSt({ m: M.WOOD, t: 0 }, () => { for (const s of [1, -1]) { const u0 = s * (w - 0.05), u1 = s * (w - 0.2); K.box2(F, mid + Math.min(u0, u1), mid + Math.max(u0, u1), ys + 0.02, ys + 4.5, -4.0, -2.3); } });
    K.withSt({ m: M.DARK, ao: 1 }, () => { for (const s of [1, -1]) for (const y of [0.8, 2.2, 3.6]) { const u0 = s * (w - 0.2), u1 = s * (w - 0.24); K.box2(F, mid + Math.min(u0, u1), mid + Math.max(u0, u1), ys + y, ys + y + 0.1, -3.9, -2.35); } });
    // 门上石雕：盾徽 + 小天使龛
    K.withSt({ m: M.CARVE }, () => { const sx = mid, y = yg + 7.9; K.flat([[sx - 0.6, y + 1.2], [sx - 0.6, y + 0.45], [sx - 0.35, y + 0.1], [sx, y - 0.1], [sx + 0.35, y + 0.1], [sx + 0.6, y + 0.45], [sx + 0.6, y + 1.2]], [], (a, b) => F.at(a, b, 0.16)); K.bar(F, [[sx - 0.6, y + 1.2], [sx - 0.6, y + 0.45], [sx, y - 0.1], [sx + 0.6, y + 0.45], [sx + 0.6, y + 1.2]], 0.12, 0, 0.24, true); });
  }
  if (K.FAR) K.withSt({ m: M.DARK, ao: 1 }, () => { const g0 = ys + 4.3, o = -1.5; for (let i = 0; i < 5; i++) { const u = -w * 0.8 + i * w * 0.4; K.quad(q(u - 0.06, g0, o), q(u + 0.06, g0, o), q(u + 0.06, g0 + 3.6, o), q(u - 0.06, g0 + 3.6, o)); } for (let j = 0; j < 3; j++) { const y = g0 + 0.5 + j * 1.1; K.quad(q(-w, y, o), q(w, y, o), q(w, y + 0.12, o), q(-w, y + 0.12, o)); } });   // 远看的铁闸门：几条就好
  K.band(F, 0, L, yg + 9.0, 0.24, 0.2); K.corb(F, 0, L, yt - 0.7, { sp: 0.75, d: 0.75, hh: 1.0, w: 0.34 }); K.crenel(F, 0, L, yt - 0.25, { mw: 1.2, gap: 0.75, hh: 1.0, low: 0.85 });
  for (const [x, f] of TW) {
    const c = P(x, f), top = H(100.5);
    K.withSt({ top, foot: H(73.5) }, () => { K.ring(c, 4.33, 3.6, yb, H(74.5), { seg: 26 }); K.ring(c, 3.6, 3.05, H(74.5), yg + 3, { seg: 26 }); K.ring(c, 3.05, 3.0, yg + 3, top, { seg: 26 }); K.withSt({ m: M.CARVE }, () => { for (const y of [yg + 3, yg + 8.6, yg + 13.4]) { K.ring(c, 3.0, 3.22, y - 0.1, y + 0.05, { seg: 26, ao: 0.6 }); K.ring(c, 3.22, 3.22, y + 0.05, y + 0.25, { seg: 26 }); K.ring(c, 3.22, 3.0, y + 0.25, y + 0.42, { seg: 26 }); } }); });
    K.ringCorb(c, 3.0, top, { d: 0.45, hh: 0.85 }); K.ring(c, 3.5, 3.5, top + 0.25, top + 1.1, { seg: 26 }); K.ring(c, 3.05, 3.05, top + 0.25, top + 1.1, { seg: 26, ao: 0.7, inn: 1 }); K.ring(c, 3.5, 3.05, top + 1.1, top + 1.1, { seg: 26 }); K.disc(c, 3.1, top + 0.3, { m: M.PAVE });
    for (let i = 0; i < 8; i++) { const t = (i / 8) * 6.2832; K.obox([c[0] + Math.cos(t) * 3.27, c[1] + Math.sin(t) * 3.27], t, 0.26, 0.82, top + 1.05, top + 2.15, { bot: !K.FAR }); if (!K.FAR) K.withSt({ m: M.CARVE }, () => K.obox([c[0] + Math.cos(t) * 3.27, c[1] + Math.sin(t) * 3.27], t, 0.34, 0.9, top + 2.15, top + 2.3, { bot: true })); }
    for (const [a, y] of [[1.57, yg + 5], [1.57, yg + 10.4], [1.1, yg + 14.6], [2.1, yg + 14.6], [0.4, yg + 6.4], [2.7, yg + 6.4], [0.2, yg + 11.6], [2.9, yg + 11.6]]) slitR(K, c, 3.03, a, y);
  }
  // 两边接挡土墙的侧墙，门前两道矮墙（脚也伸进地里）
  for (const s of [1, -1]) {   // 侧墙：挡住台地的侧面，从正面挡土墙一直接到住所的墙里（2026-12-23 以前面朝台地那边，从大门看过去是穿的；后面也差住所 1～4 米）
    const R = [[40.5, 109.2], [42, 109], [52.9, 106.2], [56.8, 96.6], [59.97, 86]], fa = 40.5, fb2 = 59.97, pr = s > 0 ? R.map(([f, y]) => [(f - fa) / S, H(y)]) : R.map(([f, y]) => [(fb2 - f) / S, H(y)]).reverse(), c0 = P(s * 13, fa), c1 = P(s * 13, fb2), y0 = H(60), th = 0.5;
    const G = s > 0 ? K.wall(c0, c1, y0, H(109.2), { m: M.RUB, foot: H(73), prof: pr }) : K.wall(c1, c0, y0, H(109.2), { m: M.RUB, foot: H(73), prof: pr }), q = (u, h, o) => G.at(u, h, o);
    for (let i = 0; i + 1 < pr.length; i++) {   // 斜着下来的压顶石 + 靠台地那面露出来的一小截
      const [u0, h0] = pr[i], [u1, h1] = pr[i + 1], z = -th - 0.1, k = 0.14;
      K.withSt({ m: Math.abs(h1 - h0) > Math.abs(u1 - u0) ? M.RUB : M.CARVE, foot: -1e4 }, () => { K.quad(q(u0, h0 + k, 0.12), q(u1, h1 + k, 0.12), q(u1, h1 + k, z), q(u0, h0 + k, z)); if (K.FAR) return; K.quad(q(u0, h0 - k, 0.12), q(u1, h1 - k, 0.12), q(u1, h1 + k, 0.12), q(u0, h0 + k, 0.12)); K.quad(q(u1, h1 - k, z), q(u0, h0 - k, z), q(u0, h0 + k, z), q(u1, h1 + k, z)); K.quad(q(u0, h0 - k, z), q(u1, h1 - k, z), q(u1, h1 - k, 0.12), q(u0, h0 - k, 0.12), { ao: 0.5 }); });
      if (!K.FAR) K.withSt({ m: M.RUB, foot: H(73), top: H(110) }, () => K.quad(q(u1, H(80), -th), q(u0, H(80), -th), q(u0, h0, -th), q(u1, h1, -th)));
    }
    { const u = s > 0 ? G.L : 0, d = s > 0 ? 1 : -1, y = H(86); K.withSt({ m: M.RUB, foot: H(73) }, () => K.faceO([q(u, y0, 0), q(u, y0, -th), q(u, y, -th), q(u, y, 0)], q(u - d * 3, y - 2, -th / 2))); if (!K.FAR) K.withSt({ m: M.CARVE }, () => K.faceO([q(u, y - 0.14, 0.12), q(u, y - 0.14, -th - 0.1), q(u, y + 0.14, -th - 0.1), q(u, y + 0.14, 0.12)], q(u - d * 3, y, -th / 2))); }   // 南头的端面
  }
  K.capPoly([P(-13, 51.2), P(-6, 51.2), P(-6, 52.3), P(6, 52.3), P(6, 51.2), P(13, 51.2), P(13, 40.5), P(-13, 40.5)], yt - 0.2, M.PAVE);   // 门楼顶的平台：往后一直铺到住所的墙里（以前停在 44，后面一条 1～2 米宽、22 米深的沟）
  for (const s of [1, -1]) { const G = K.wall(P(s > 0 ? 6 : -13, 51), P(s > 0 ? 13 : -6, 51), yb, yt - 0.25, {}); K.crenel(G, 0, G.L, yt - 0.25, { mw: 1.3, gap: 0.8, hh: 0.9, low: 0.85 }); }
  // 塔脚：一圈石头和灌木接住地面（台阶两边的草坡上）
  const gy = (x, f) => { const [wx, wz] = toWorld(x, f); return FOOT.h(wx, wz); };
  for (const s of [1, -1]) for (let i = 0; i < 9; i++) { const k = 3100 + i + (s > 0 ? 40 : 0), a = 0.18 + (i / 8) * 1.5, r = 5.0 + 0.7 * h2(k, 1), x = s * (8.4 + Math.cos(a) * r * (i % 9 < 5 ? 0.92 : 0.8) - (i > 5 ? 1.2 : 0)), f = 53 + Math.sin(a) * r; if (Math.abs(x) < 6.5 || Math.abs(x) > 12.6) continue; const y = gy(x, f); if (i % 3 === 1) tree(K, x, f + 0.3, y - 0.15, 0.55 + 0.45 * h2(k, 2), 1, 0.3 + 0.3 * h2(k, 3), k, 'bush'); else rock(K, x, f, y + 0.05, 0.5 + 0.55 * h2(k, 4), k); }
}
// 走路挡住人的墙（map.js 的步行用，世界座标）：[1, x0, z0, x1, z1, 半厚] 线段、[2, x, z, 半径] 圆
export function abbeySolids() {
  const O = [], seg = (x0, f0, x1, f1, r) => O.push([1, ...toWorld(x0, f0), ...toWorld(x1, f1), r]), ring = (x, f, r) => O.push([2, ...toWorld(x, f), r]);
  for (const [x, f] of TW) ring(x, f, 4.75);
  for (const s of [1, -1]) { seg(s * (GW + 0.35), GF - 0.2, s * (GW + 0.35), GB, 0.3); seg(s * 13.1, 60, s * 13.1, 45, 0.6); }
  seg(-GW, GB - 0.1, GW, GB - 0.1, 0.25);
  for (const [L, east] of [[EAST, true], [WEST, false]]) for (let i = 0; i + 1 < L.length; i++) {
    const A = L[i], B = L[i + 1], len = Math.hypot(B[0] - A[0], B[1] - A[1]), d = [(B[0] - A[0]) / len, (B[1] - A[1]) / len], m = NOBUTT(east, i) ? 0 : Math.max(1, Math.round(len / S / 9)); seg(A[0], A[1] - 0.3, B[0], B[1] - 0.3, 0.75);
    for (let j = 0; j < m; j++) { const u = (len * (j + 0.5)) / m, x = A[0] + d[0] * u, f = A[1] + d[1] * u; seg(x, f, x - d[1] * 1.3, f + d[0] * 1.3, (1.0 + 0.5 * h2(j, i)) * S * 0.5 + 0.1); }   // 扶壁（摆法跟 side() 的 mk(1, …) 同一条公式，要改两边一起改）
  }
  ring(80, 44, 8.6); ring(-81, 43, 3.6); seg(-81, 43, -75.4, 48.2, 0.75); ring(PIER[0], PIER[1], PIER[2] * 1.35);   // 西头：小圆塔到挡土墙中间那段短墙（以前漏了，人会从这里钻到城堡底下）
  for (const s of [1, -1]) seg(s * 8.4, 57.6, s * 13.1, 59.4, 0.5);   // 大门圆塔跟侧墙中间的窄夹角：走进去会被夹住，镜头贴到脸上
  for (const b of ringButts()) seg(b.x, b.f, b.x + b.n[0] * 1.2, b.f + b.n[1] * 1.2, b.w * S * 0.5 + 0.1);   // 外围城墙的小扶壁
  for (const c of ringPath()) for (const g of c.seg) seg(g.a[0], g.a[1], g.b[0], g.b[1], HW + 0.25);   // 外围城墙一整圈 + 塔
  for (const t of ringTowers()) if (t.r > 0 && t.k !== 'end') ring(t.x, t.f, t.k === 'bou' ? t.r * 1.25 : t.r + 0.5);
  // 城堡外框。横穿大门门洞的那一截要切掉（以前没切：人走进门洞，离木门还有 3.5 米就撞上一道看不见的墙）
  const cw = GW + 0.62, segOut = (x0, f0, x1, f1) => {
    const at = (x) => f0 + ((f1 - f0) * (x - x0)) / (x1 - x0), lo = Math.min(x0, x1), hi = Math.max(x0, x1);
    if (hi < -cw || lo > cw || hi - lo < 0.01 || at(0) < GB || at(0) > GF) return seg(x0, f0, x1, f1, 0.5);
    if (lo < -cw) seg(lo, at(lo), -cw, at(-cw), 0.5); if (hi > cw) seg(cw, at(cw), hi, at(hi), 0.5);
  };
  for (let i = 0, j = AB_OUT.length - 1; i < AB_OUT.length; j = i++) { const a = AB_OUT[j], b = AB_OUT[i]; segOut((a[0] - e0) * S, a[1] * S + z0, (b[0] - e0) * S, b[1] * S + z0); }
  return O;
}

// 下层挡土墙的扶壁（世界座标）：x, z 墙面上的中心、d 沿墙方向、n 往外的方向、w 半宽、o 往外多深。terrace.js 的街边矮墙碰到它就在里面收头
export function frontButts() {
  const out = [];
  for (const [L, east] of [[EAST, true], [WEST, false]]) for (let i = 0; i + 1 < L.length; i++) {
    const A = L[i], B = L[i + 1], len = Math.hypot(B[0] - A[0], B[1] - A[1]), d = [(B[0] - A[0]) / len, (B[1] - A[1]) / len], m = NOBUTT(east, i) ? 0 : Math.max(1, Math.round(len / S / 9));
    for (let j = 0; j < m; j++) { const u = (len * (j + 0.5)) / m, x = A[0] + d[0] * u, f = A[1] + d[1] * u, c = toWorld(x, f), e = toWorld(x + d[0], f + d[1]), n = toWorld(x - d[1], f + d[0]); out.push({ x: c[0], z: c[1], d: [e[0] - c[0], e[1] - c[1]], n: [n[0] - c[0], n[1] - c[1]], w: (1.0 + 0.5 * h2(j, i)) * S * 0.5, o: 1.5 * S }); }
  }
  return out;
}

// ---------- 外围城墙：完整的一圈（2026-12-23）----------
//   从东头圆堡沿东面往北 → 绕过后面跟岩壁之间的窄山沟 → 沿西面往南接回西头小圆塔。墙顶照外面的地自动升降，每个转角都有塔盖住接头，脚全部伸进地里 3 米以上
//   节点 [x, f, 塔的样子, 半径]；样子：end 现成的塔、tur 小圆塔、big 北塔、bou 多边形棱堡（Tour Boucle）、cone 尖顶圆塔、sq 方塔、gab 矮胖圆塔（Tour Gabriel）、ab 直接顶到修道院的墙
//   🔴 西边有三栋房子（约 (-87,-1)、(-93,-7)、(-96,4)）紧贴着修道院的外墙，中间塞不下城墙。layout.js 拿掉它们、并写 export const ABBEY_WEST_CLEAR = true 之后，西墙自动走外面那条完整的线；
//   没拿掉时：墙在房子北边、南边各自顶到修道院的外墙，那 25 米由修道院自己的高墙接着围
const WCLR = LAY.ABBEY_WEST_CLEAR === true;
const RN0 = [[80, 44, 'end', 6.6], [85.4, 25, 'tur', 2.7], [86, -9, 'big', 4.6], [76.5, -29, 'tur', 2.6], [70.5, -52.5, 'bou', 5.2], [41, -57.6, 'cone', 3.5], [2, -64, 'sq', 3.3], [-36.6, -70, 'cone', 3.6], [-37.8, -49.5, 'tur', 2.5], [-51, -40.5, 'tur', 2.6], [-69, -37, 'bou', 4.8], [-88.5, -22, 'gab', 6.0]];
const RN1 = [[-95.3, 17, 'cone', 3.5], [-90.5, 32, 'tur', 2.5], [-81, 43, 'end', 3.0]];
const CHN = WCLR ? [[...RN0, [-97.4, -1.5, 'tur', 2.5], ...RN1]] : [[...RN0, [-79.2, -14.8, 'ab', 0]], [[-87.2, 12.6, 'ab', 0], ...RN1]];
const HW = 1.2, OV = 0.42, PT = 0.55, YE = { 80: 98.5, '-81': 91.6 };   // 墙半厚、矮墙往外挑多少、矮墙厚；两头接现成的塔时墙顶多高
let RINGC = null;
// 每一条链每 1.5 米取一点：位置、朝外方向、走道高 y、墙内那条平地高 b、外面的地 g
function ringPath() {
  if (RINGC) return RINGC;
  const blur = (v, sg) => v.map((_, i) => { let a = 0, w = 0; for (let k = Math.max(0, i - 14); k <= Math.min(v.length - 1, i + 14); k++) { const e = Math.exp(-(((k - i) * 1.5) ** 2) / (2 * sg * sg)); a += v[k] * e; w += e; } return a / w; });
  RINGC = CHN.map((N) => {
    const seg = [], pt = []; let s = 0;
    for (let i = 0; i + 1 < N.length; i++) {
      const a = N[i], b = N[i + 1], L = Math.hypot(b[0] - a[0], b[1] - a[1]), d = [(b[0] - a[0]) / L, (b[1] - a[1]) / L], n = [-d[1], d[0]], m = Math.round(L / 1.5); seg.push({ a, b, L, d, n, s0: s });
      for (let k = i ? 1 : 0; k <= m; k++) { const u = (L * k) / m; pt.push({ x: a[0] + d[0] * u, f: a[1] + d[1] * u, n, s: s + u }); } s += L;
    }
    const G = (p, o) => ground(p.x + p.n[0] * o, p.f + p.n[1] * o), b = blur(pt.map((p) => G(p, -3.6)), 5), og = pt.map((p) => Math.max(G(p, 1.3), G(p, 2.6)));
    const need = pt.map((p, i) => Math.max(b[i] + 3.2, Math.min(og[i] + 8.6, b[i] + 9.6), G(p, 2.6) + 2.6)); let y = blur(need, 8); y = blur(y.map((v, i) => Math.max(v, need[i] - 0.9)), 5);
    for (const [e, i0] of [[N[0], 0], [N[N.length - 1], pt.length - 1]]) if (e[2] === 'end') { const t = YE[e[0]], d0 = t - y[i0]; pt.forEach((p, i) => { y[i] += d0 * sm(26, 0, Math.abs(p.s - pt[i0].s)); }); }
    for (let i = 1; i < pt.length; i++) y[i] = Math.max(y[i], y[i - 1] - 0.62 * (pt[i].s - pt[i - 1].s)); for (let i = pt.length - 2; i >= 0; i--) y[i] = Math.max(y[i], y[i + 1] - 0.62 * (pt[i + 1].s - pt[i].s)); y = blur(y, 3);   // 走道最陡 32 度
    pt.forEach((p, i) => { p.y = Math.max(y[i], b[i] + 2.4); p.b = b[i]; p.g = og[i]; });
    const atS = (q, k) => { const i = cl(Math.round(q / (s / (pt.length - 1))), 1, pt.length - 1); let j = i; while (j > 1 && pt[j - 1].s > q) j--; while (j < pt.length - 1 && pt[j].s < q) j++; const A = pt[j - 1], B = pt[j], t = cl((q - A.s) / (B.s - A.s), 0, 1); return A[k] + (B[k] - A[k]) * t; };
    return { N, seg, pt, L: s, at: atS };
  });
  return RINGC;
}
// 外围城墙的小扶壁站在哪（走路挡人用；跟 ringWall 里「隔 8~9 米一道」那段近看版同一条公式，要改两边一起改）
let RBT = null;
function ringButts() {
  if (RBT) return RBT; RBT = [];
  for (const c of ringPath()) c.seg.forEach((g, gi) => {
    const W = (u, o) => [g.a[0] + g.d[0] * u + g.n[0] * o, g.a[1] + g.d[1] * u + g.n[1] * o], r0 = g.a[3] * 0.8, r1 = g.b[3] * 0.8, nb = Math.max(1, Math.round(g.L / 8.6));
    for (let i = 0; i < nb; i++) { const u = (g.L * (i + 0.5)) / nb + (h2(gi, i) - 0.5) * 1.2, [wx, wf] = W(u, 0), gy = Math.max(...[HW, HW + 1, HW + 2].map((e) => ringH(false, ...W(u, e)))); if (u - 0.9 <= r0 || u + 0.9 >= g.L - r1 || (wx > 80 && wf > 3 && wf < 24) || c.at(g.s0 + u, 'y') - gy < 4.5) continue; const [x, f] = W(u, HW); RBT.push({ x, f, n: g.n, w: 1.25 + 0.4 * h2(i, gi) }); }
  });
  return RBT;
}
// 离城墙中线多远：o 正＝外面、负＝里面；太远回 null
function ringAt(x, f) {
  let r = null, best = 14;
  for (const c of ringPath()) for (const g of c.seg) { const dx = x - g.a[0], df = f - g.a[1], u = cl(dx * g.d[0] + df * g.d[1], 0, g.L), px = dx - g.d[0] * u, pf = df - g.d[1] * u, h = Math.hypot(px, pf); if (h < best) { best = h; r = { c, s: g.s0 + u, o: (px * g.n[0] + pf * g.n[1] >= 0 ? 1 : -1) * h }; } }
  return r;
}
const ringTowers = () => ringPath().flatMap((c) => c.N.map((n, i) => ({ x: n[0], f: n[1], k: n[2], r: n[3], y: Math.max(...[-1, 0, 1].map((e) => c.at(cl((i < c.seg.length ? c.seg[i].s0 : c.L) + e * (n[3] + 0.4), 0, c.L), 'y'))), s: i < c.seg.length ? c.seg[i].s0 : c.L, c, i })));   // y＝两边走道接进来时高的那一头
const ringClear = (x, f, r) => { for (const t of ringTowers()) if (Math.hypot(x - t.x, f - t.f) < t.r + r + 0.5) return false; const q = ringAt(x, f); return !q || q.o > HW + r + 0.4 || q.o < -4.1 - r; };   // 种树放石头：别压到墙、塔、小路
// 岩坡在这一点多高（世界座标；map.js 走路用：岩坡比地形高半米到一米多，不踩在它上面的话脚会埋进草里）；不在岩坡上回 -1e9
export function ringTopW(wx, wz) { const [f, s] = castleLocal(wx, wz), x = -s; return x < -112 || x > 112 || f < -96 || f > 57 ? -1e9 : ringH(false, x, f, true); }
// 这一点画出来的地有多高（墙脚岩坡的三角面和地形网格取高的 / 低的）
function lowG(x, f) { const g = ground(x, f); return Math.min(g - meshDrop(x, f, g), ringH(false, x, f)); }
// 地形网格在城堡脚下要压低几米（map.js 的 castleMeshH 用同一个）：平常 2.4；城墙里面那条小路两旁压到路面以下一米多
function meshDrop(x, f, g) { const R = ringAt(x, f); if (!R) return 2.4; const w = R.o < 0 ? sm(-14, -10.5, R.o) : sm(11, 6, R.o); return 2.4 + w * cl(g - 2.4 - (R.c.at(R.s, 'b') - 1.3), 0, 6); }
export function meshDropW(wx, wz, g) { const [f, s] = castleLocal(wx, wz); return meshDrop(-s, f, g); }

function ringWall(K) {
  let sd = 5200; const M2 = (v) => v / S;
  const paveStep = (q, u0, u1, y0, y1, oi, oo) => {   // 走道：平的就一片石板，陡的一级一级
    const dy = y1 - y0, n = K.FAR || Math.abs(dy / (u1 - u0)) < 0.09 ? 0 : Math.max(1, Math.round(Math.abs(dy) / 0.24));
    if (!n) { K.quad(q(u0, y0, oo), q(u1, y1, oo), q(u1, y1, oi), q(u0, y0, oi)); return; }
    const up = dy > 0; for (let k = 0; k < n; k++) { const a = u0 + ((u1 - u0) * k) / n, b = u0 + ((u1 - u0) * (k + 1)) / n, h = y0 + (dy * (up ? k + 1 : k)) / n, r = Math.abs(dy) / n, e = up ? a : b; K.quad(q(a, h, oo), q(b, h, oo), q(b, h, oi), q(a, h, oi)); K.withSt({ ao: 0.66 }, () => (up ? K.quad(q(e, h - r, oi), q(e, h - r, oo), q(e, h, oo), q(e, h, oi)) : K.quad(q(e, h - r, oo), q(e, h - r, oi), q(e, h, oi), q(e, h, oo)))); }
  };
  for (const c of ringPath()) c.seg.forEach((g, gi) => {
    const F = K.frame(P(g.a[0], g.a[1]), P(g.b[0], g.b[1])), q = (u, y, o) => F.at(u / S, H(y), o / S), Y = (u) => c.at(g.s0 + u, 'y'), W = (u, o) => [g.a[0] + g.d[0] * u + g.n[0] * o, g.a[1] + g.d[1] * u + g.n[1] * o];
    const n = Math.max(2, Math.round(g.L / (K.FAR ? 13 : 3.1))), col = Array.from({ length: n + 1 }, (_, i) => { const u = (g.L * i) / n, o = [HW, HW + 1, HW + 2].map((e) => ringH(false, ...W(u, e))); let lo = 1e9; for (let v = -g.L / n; v <= g.L / n; v += 0.8) for (const e of [-HW, HW, HW + 1.6]) lo = Math.min(lo, lowG(...W(cl(u + v, 0, g.L), e))); return { u, y: Y(u), g: Math.max(...o), lo: lo - 3.2, bi: c.at(g.s0 + u, 'b') }; });
    const r0 = g.a[3] * 0.8, r1 = g.b[3] * 0.8, clear = (u, w) => u - w > r0 && u + w < g.L - r1;
    for (let i = 0; i < n; i++) {
      const A = col[i], B = col[i + 1], lo = Math.min(A.lo, B.lo), tA = Math.min(A.g + 3, A.y - 2.6), tB = Math.min(B.g + 3, B.y - 2.6), m = (A.u + B.u) / 2, my = (A.y + B.y) / 2;
      K.set({ m: M.RUB, foot: H(Math.min(A.g, B.g)), top: H(my + 1.0), t: 0.42 + 0.14 * h2(gi, 3), seed: 0, ao: 1 });
      K.quad(q(A.u, lo, HW + 1.05), q(B.u, lo, HW + 1.05), q(B.u, tB, HW), q(A.u, tA, HW));   // 墙脚往外斜出去的石脚
      const slit = !K.FAR && i % 4 === 1 && my - Math.max(tA, tB) > 3.4 && clear(m, 1.2);
      if (slit) { const a = W(A.u, HW), b = W(B.u, HW), w = B.u - A.u; K.wall(P(...a), P(...b), H(Math.min(tA, tB)), H(A.y), { prof: [[0, H(A.y)], [w / S, H(B.y)]], foot: K.st.foot, top: K.st.top, ops: [{ k: 'rect', u: w / S / 2, h: H(my - 3.1), w: 0.17, H: 1.25, glass: false, dep: 0.5, sp: 0.16 }] }); }
      else K.quad(q(A.u, tA - 0.05, HW), q(B.u, tB - 0.05, HW), q(B.u, B.y, HW), q(A.u, A.y, HW));
      // 里面那面墙、走道、挑出去的矮墙
      K.set({ foot: H(Math.min(A.bi, B.bi)), top: H(my) }); K.quad(q(B.u, lo, -HW), q(A.u, lo, -HW), q(A.u, A.y, -HW), q(B.u, B.y, -HW));
      K.withSt({ m: M.PAVE, t: 0.55, foot: -1e4, top: 1e4 }, () => paveStep(q, A.u, B.u, A.y, B.y, -HW, HW + OV - PT));
      K.set({ foot: H(Math.min(A.g, B.g)), top: H(my + 1.0) }); const oo = HW + OV, oi = oo - PT;
      K.quad(q(A.u, A.y - 0.12, oo), q(B.u, B.y - 0.12, oo), q(B.u, B.y + 1.0, oo), q(A.u, A.y + 1.0, oo)); K.quad(q(A.u, A.y - 0.12, HW), q(B.u, B.y - 0.12, HW), q(B.u, B.y - 0.12, oo), q(A.u, A.y - 0.12, oo), { ao: 0.42 });
      K.quad(q(B.u, B.y - 0.25, oi), q(A.u, A.y - 0.25, oi), q(A.u, A.y + 1.0, oi), q(B.u, B.y + 1.0, oi)); K.withSt({ m: M.CARVE }, () => K.quad(q(A.u, A.y + 1.0, oo), q(B.u, B.y + 1.0, oo), q(B.u, B.y + 1.0, oi), q(A.u, A.y + 1.0, oi)));
      if (!K.FAR) K.withSt({ m: M.CARVE }, () => {   // 里边一道矮石沿、外面一条线脚
        const e = -HW + 0.34, k = -HW - 0.08; K.quad(q(A.u, A.y - 0.2, e), q(B.u, B.y - 0.2, e), q(B.u, B.y + 0.42, e), q(A.u, A.y + 0.42, e)); K.quad(q(B.u, B.y - 0.24, k), q(A.u, A.y - 0.24, k), q(A.u, A.y + 0.42, k), q(B.u, B.y + 0.42, k)); K.quad(q(A.u, A.y + 0.42, e), q(B.u, B.y + 0.42, e), q(B.u, B.y + 0.42, k), q(A.u, A.y + 0.42, k));
        const z = oo + 0.07; K.quad(q(A.u, A.y - 0.14, z), q(B.u, B.y - 0.14, z), q(B.u, B.y + 0.1, z), q(A.u, A.y + 0.1, z)); K.quad(q(A.u, A.y + 0.1, z), q(B.u, B.y + 0.1, z), q(B.u, B.y + 0.2, oo), q(A.u, A.y + 0.2, oo)); K.quad(q(A.u, A.y - 0.14, HW), q(B.u, B.y - 0.14, HW), q(B.u, B.y - 0.14, z), q(A.u, A.y - 0.14, z), { ao: 0.42 });
      });
    }
    const fy = (u) => { const i = cl((u / g.L) * n, 0, n - 1e-6), k = Math.floor(i), t = i - k; return { y: col[k].y + (col[k + 1].y - col[k].y) * t, g: col[k].g + (col[k + 1].g - col[k].g) * t, lo: Math.min(col[k].lo, col[k + 1].lo) }; };
    const FO = K.frame(P(...W(0, HW)), P(...W(g.L, HW)));
    // 城齿（跟着墙顶一起斜）
    { const pit = K.FAR ? 5 : 2.4, nm = Math.max(1, Math.round(g.L / pit)), pw = g.L / nm, w = pw * 0.62, oo = HW + OV, oi = oo - PT; for (let i = 0; i < nm; i++) { const u0 = pw * (i + 0.19), u1 = u0 + w; if (!clear((u0 + u1) / 2, w / 2 - 0.4)) continue; const a = fy(u0).y, b = fy(u1).y, h0 = 0.98, h1 = 2.0; K.set({ m: M.RUB, foot: H(a - 9), top: H(a + h1) });
      K.quad(q(u0, a + h0, oo), q(u1, b + h0, oo), q(u1, b + h1, oo), q(u0, a + h1, oo)); K.quad(q(u1, b + h0, oi), q(u0, a + h0, oi), q(u0, a + h1, oi), q(u1, b + h1, oi)); const hc = h1 + (K.FAR ? 0 : 0.14); K.quad(q(u0, a + h0, oi), q(u0, a + h0, oo), q(u0, a + hc, oo), q(u0, a + hc, oi)); K.quad(q(u1, b + h0, oo), q(u1, b + h0, oi), q(u1, b + hc, oi), q(u1, b + hc, oo));   // hc：两侧连盖石的两头一起封
      const e = 0, t = K.FAR ? 0 : 0.14; K.withSt({ m: M.CARVE }, () => { const v0 = u0 - e, v1 = u1 + e, p0 = oi - e, p1 = oo + e, a1 = a + h1, b1 = b + h1; K.quad(q(v0, a1 + t, p1), q(v1, b1 + t, p1), q(v1, b1 + t, p0), q(v0, a1 + t, p0)); if (K.FAR) return; K.quad(q(v0, a1, p1), q(v1, b1, p1), q(v1, b1 + t, p1), q(v0, a1 + t, p1)); K.quad(q(v1, b1, p0), q(v0, a1, p0), q(v0, a1 + t, p0), q(v1, b1 + t, p0)); });
      if (!K.FAR && i % 2) K.withSt({ m: M.DARK, seed: 0 }, () => { const um = (u0 + u1) / 2, y = (a + b) / 2, z = oo + 0.02; K.quad(q(um - 0.07, y + 1.05, z), q(um + 0.07, y + 1.05, z), q(um + 0.07, y + 1.8, z), q(um - 0.07, y + 1.8, z)); }); } }
    // 矮墙底下一排托石
    if (!K.FAR) K.withSt({ m: M.CARVE }, () => { const nc = Math.round(g.L / 1.7), w = 0.27; for (let i = 0; i < nc; i++) { const u = (g.L * (i + 0.5)) / nc; if (!clear(u, 0.2)) continue; const y = fy(u).y - 0.12, a = u - w, b = u + w, z = HW + OV - 0.03; K.quad(q(a, y - 0.85, HW), q(b, y - 0.85, HW), q(b, y - 0.3, z), q(a, y - 0.3, z), { ao: 0.62 }); K.quad(q(a, y - 0.3, z), q(b, y - 0.3, z), q(b, y, z), q(a, y, z), { ao: 0.85 }); K.face([q(a, y - 0.85, HW), q(a, y - 0.3, z), q(a, y, z), q(a, y, HW)], { ao: 0.7 }); K.face([q(b, y - 0.3, z), q(b, y - 0.85, HW), q(b, y, HW), q(b, y, z)], { ao: 0.7 }); } });
    // 小扶壁：隔 8~9 米一道（旁边就是房子的那段不做）
    { const nb = Math.max(1, Math.round(g.L / (K.FAR ? 17 : 8.6))); for (let i = 0; i < nb; i++) { const u = (g.L * (i + 0.5)) / nb + (h2(gi, i) - 0.5) * 1.2, e = fy(u), [wx, wf] = W(u, 0); if (!clear(u, 0.9) || (wx > 80 && wf > 3 && wf < 24) || e.y - e.g < 4.5) continue; const ty = e.y - 1.5; K.withSt({ m: h2(gi, i + 7) > 0.6 ? M.ASH : M.RUB, t: 0.45 }, () => K.butt(FO, u / S, M2(1.25 + 0.4 * h2(i, gi)), [[H(e.lo), M2(1.75)], [H(e.g + (ty - e.g) * 0.5), M2(0.95)]], H(ty), { foot: H(e.g), top: H(ty + 3), k: 1.9, drip: false })); } }
    // 爬藤
    { const ni = Math.max(1, Math.round(g.L / 27)); for (let i = 0; i < ni; i++) { const s = sd++, u = g.L * (0.12 + 0.76 * h2(s, 1)), e = fy(u); if (!clear(u, 1.5) || e.y - e.g < 4) continue; ivy(K, FO, u / S, H(e.g - 0.3), 1.8 + 3 * h2(s, 2), Math.min(H(e.y) - H(e.g), 6.5) * (0.5 + 0.55 * h2(s, 3)), s, h2(s, 4) > 0.86 ? 0.95 : 0.35 * h2(s, 5)); } }
  });
  ringTowers().forEach((t, i) => { if (t.k !== 'end' && t.k !== 'ab') ringTower(K, t, i); });
  ringInside(K);
}
// 圆塔顶：托石、矮墙、城齿、石板地（c、r、y 都是真实米）
function crown(K, c, r, y, o = {}) {
  const sg = o.seg ?? 24, d = o.d ?? 0.42, R = r + d + 0.02; if (K.FAR) K.ring(c, r, R, y - 0.1, y + 0.26, { seg: sg, ao: 0.6 }); else K.ringCorb(c, r, y, { d, hh: 0.75, n: Math.round(r * 3.2) });
  K.ring(c, R, R, y + 0.25, y + 1.05, { seg: sg }); K.ring(c, R, R - 0.44, y + 1.05, y + 1.06, { seg: sg }); K.disc(c, R - 0.4, y + 0.3, { m: M.PAVE, seg: K.FAR ? 10 : sg });
  if (!K.FAR) K.withSt({ ao: 0.7 }, () => { const m = K.FAR ? Math.max(6, Math.round(sg * 0.5)) : sg, z = R - 0.42; for (let i = 0; i < m; i++) { const a = (i / m) * 6.2832, b = ((i + 1) / m) * 6.2832, p = (t, h) => [c[0] + Math.cos(t) * z, h, c[1] + Math.sin(t) * z]; K.quad(p(a, y + 0.2), p(b, y + 0.2), p(b, y + 1.06), p(a, y + 1.06)); } });
  if (o.cren !== false) { const n = Math.max(7, Math.round((R * 6.2832) / (K.FAR ? 3.4 : 2.0))), lb = ((R * 6.2832) / n) * 0.31; for (let i = 0; i < n; i++) { const t = ((i + 0.5) / n) * 6.2832, q = [c[0] + Math.cos(t) * (R - 0.23), c[1] + Math.sin(t) * (R - 0.23)]; K.obox(q, t, 0.22, lb, y + 1.0, y + 1.85, { bot: !K.FAR }); if (!K.FAR) K.withSt({ m: M.CARVE }, () => K.obox(q, t, 0.29, lb + 0.06, y + 1.85, y + 1.97, { bot: true })); } }
}
function ringTower(K, T, id) {
  const { x, f, k } = T, c = P(x, f), r = T.r / S, sN = T.c.seg[Math.min(T.i, T.c.seg.length - 1)].n, sP = T.c.seg[Math.max(0, T.i - 1)].n, out = Math.atan2(sN[1] + sP[1], sN[0] + sP[0]);   // out＝朝外的方向
  let lo = 1e9, hi = -1e9; for (let i = 0; i < 16; i++) { const a = (i / 16) * 6.2832; for (const e of [T.r * 0.6, T.r + 0.9]) { const px = x + Math.cos(a) * e, pf = f + Math.sin(a) * e; lo = Math.min(lo, lowG(px, pf)); hi = Math.max(hi, ringH(false, px, pf)); } }
  const yb = H(lo - 3.2), g = H(ground(x + Math.cos(out) * T.r, f + Math.sin(out) * T.r)), w = H(T.y), tal = Math.min(g + 2.6, w - 1.5), dirs = [T.i > 0 ? [Math.atan2(-T.c.seg[T.i - 1].d[1], -T.c.seg[T.i - 1].d[0]), H(T.c.at(T.s - T.r, 'y'))] : null, T.i < T.c.seg.length ? [Math.atan2(T.c.seg[T.i].d[1], T.c.seg[T.i].d[0]), H(T.c.at(T.s + T.r, 'y'))] : null].filter((a) => a !== null);
  const BY = [], band = (y, rr, sg) => BY.push(y) && K.withSt({ m: M.CARVE }, () => { if (K.FAR) { K.ring(c, rr + 0.16, rr + 0.16, y, y + 0.3, { seg: sg }); return; } K.ring(c, rr, rr + 0.18, y - 0.12, y + 0.04, { seg: sg, ao: 0.62 }); K.ring(c, rr + 0.18, rr + 0.02, y + 0.04, y + 0.34, { seg: sg }); });
  const door = (rr) => { if (K.FAR) return; for (const [a, w0] of dirs) { const F = K.local([c[0] + Math.cos(a) * (rr + 0.12), c[1] + Math.sin(a) * (rr + 0.12)], a), q = (u, y) => { const p = F(0, -u); return [p[0], w0 + y, p[1]]; }, D = (e) => [[-0.42 - e, 0], [0.42 + e, 0], [0.42 + e, 1.35], [0.3 + e, 1.7 + e * 0.6], [0, 1.88 + e], [-0.3 - e, 1.7 + e * 0.6], [-0.42 - e, 1.35]]; K.withSt({ m: M.CARVE, seed: 0 }, () => K.face(D(0.16).map((p) => q(...p)))); const F2 = K.local([c[0] + Math.cos(a) * (rr + 0.15), c[1] + Math.sin(a) * (rr + 0.15)], a); K.withSt({ m: M.WOOD, t: 0, seed: 0 }, () => K.face(D(0).map(([u, y]) => { const p = F2(0, -u); return [p[0], w0 + y, p[1]]; }))); } };   // 从走道进塔的小木门
  const slits = (rr, ys, n) => { if (K.FAR) return; for (let i = 0; i < n; i++) { const a = out + ((i + 0.5) / n - 0.5) * 2.5; ys.forEach((y, j) => { if (y > g + 1.6 && BY.every((e) => y > e + 0.45 || y + 1.4 < e)) slitR(K, c, rr, a + (j % 2 ? 0.22 : -0.1), y); }); } };
  K.set({ m: k === 'gab' || k === 'sq' ? M.ASH : M.RUB, foot: g, top: w + 2, t: 0.36 + 0.2 * h2(id, 31), seed: 0, ao: 1 });
  if (k === 'tur') {   // 小圆塔：有的平顶带城齿、有的盖尖顶
    const y = w + 1.5, sg = 16; K.ring(c, r + 0.7, r, yb, tal, { seg: sg }); K.ring(c, r, r, tal, y, { seg: sg }); band(w - 0.35, r, sg); slits(r, [w - 2.6], 3); door(r);
    if (id % 2) { crown(K, c, r, y, { seg: sg, cren: false }); K.coneRoof(c, r + 0.75, y + 1.06, 3.1 + r * 0.5, { seg: sg, ri: r + 0.2 }); K.epi(c, y + 4.0 + r * 0.5, 0.42); } else crown(K, c, r, y, { seg: sg });
  } else if (k === 'big') {   // 北塔：高大的圆塔，顶上再一座小楼梯塔
    const y = w + 4.2, sg = 20; K.set({ top: y }); K.ring(c, r + 1.1, r + 0.12, yb, tal + 0.6, { seg: sg }); K.ring(c, r + 0.12, r, tal + 0.6, y, { seg: sg }); band(tal + 0.6, r + 0.1, sg); band(w - 0.3, r + 0.03, sg); slits(r + 0.05, [w - 3.4, w + 1.7], 4); door(r + 0.05); crown(K, c, r, y, { seg: sg, d: 0.5 });
    const e = [c[0] - Math.cos(out) * r * 0.42, c[1] - Math.sin(out) * r * 0.42]; K.set({ foot: y - 3, top: y + 3.4 }); K.ring(e, 1.15, 1.15, y + 0.2, y + 3.3, { seg: 12 }); K.coneRoof(e, 1.5, y + 3.3, 2.6, { seg: 12, ri: 1.12 }); K.epi(e, y + 5.7, 0.36); slitR(K, e, 1.15, out, y + 1.6);
  } else if (k === 'cone') {   // 尖顶圆塔：上面一层挑出去、有窗
    const y = w + 1.1, y2 = y + 2.5, sg = 18, R = r + 0.45; K.set({ top: y2 }); K.ring(c, r + 0.9, r + 0.08, yb, tal, { seg: sg }); K.ring(c, r + 0.08, r, tal, y, { seg: sg }); band(tal + (w - tal) * 0.45, r + 0.04, sg); if (K.FAR) K.ring(c, r, R, y - 0.1, y + 0.3, { seg: sg, ao: 0.6 }); else K.ringCorb(c, r, y, { d: 0.4, hh: 0.8, n: Math.round(r * 3.2) }); K.ring(c, R, R, y + 0.28, y2, { seg: sg }); slits(r + 0.03, [w - 2.4], 3); door(r);
    if (!K.FAR) for (let i = 0; i < 7; i++) slitR(K, c, R, out + (i / 7) * 6.2832, y + 0.75); K.coneRoof(c, R + 0.5, y2, 5.2, { seg: sg, ri: R - 0.05 }); K.epi(c, y2 + 4.9, 0.5);
  } else if (k === 'gab') {   // Tour Gabriel：矮胖、墙脚斜得厉害、低处一圈炮眼
    const y = w + 1.0, sg = 22; K.set({ top: y }); K.ring(c, r + 1.0, r + 0.25, yb, g + 1.2, { seg: sg }); K.ring(c, r + 0.25, r, g + 1.2, g + 4, { seg: sg }); K.ring(c, r, r, g + 4, y, { seg: sg }); band(g + 4, r, sg); band(w - 0.5, r, sg);
    for (let i = 0; i < 6; i++) { const a = out + (i / 5 - 0.5) * 2.7, L = K.local([c[0] + Math.cos(a) * r, c[1] + Math.sin(a) * r], a), q = (u, v, o) => { const p = L(o, -u); return [p[0], v, p[1]]; }, v0 = g + 4.75; if (v0 + 0.8 > w - 0.6) continue; K.withSt({ m: M.CARVE, seed: 0 }, () => K.quad(q(-0.62, v0 - 0.16, 0.05), q(0.62, v0 - 0.16, 0.05), q(0.62, v0 + 0.7, 0.05), q(-0.62, v0 + 0.7, 0.05))); K.withSt({ m: M.DARK, seed: 0 }, () => K.quad(q(-0.42, v0, 0.08), q(0.42, v0, 0.08), q(0.42, v0 + 0.52, 0.08), q(-0.42, v0 + 0.52, 0.08))); }
    door(r); crown(K, c, r, y, { seg: sg, d: 0.55 });
  } else {   // 多边形棱堡（尖头朝外）、方塔
    const L = K.local(c, out), sq = k === 'sq', y = w + (sq ? 2.6 : 0.9), pts = (sq ? [[r, r], [r, -r], [-r, -r], [-r, r]] : [[r * 0.45, r * 0.98], [r * 1.28, 0], [r * 0.45, -r * 0.98], [-r * 0.85, -r * 0.72], [-r * 0.85, r * 0.72]]), at = (e) => pts.map(([a, b]) => { const h = Math.hypot(a, b); return L(a * (1 + e / h), b * (1 + e / h)); }), Q = at(0), B = at(0.95); K.set({ top: y });
    for (let i = 0; i < Q.length; i++) { const j = (i + 1) % Q.length, p = (v, h) => [v[0], h, v[1]]; K.quad(p(B[i], yb), p(B[j], yb), p(Q[j], tal), p(Q[i], tal)); }
    const Fs = K.prism(Q, tal - 0.05, y + 0.05, { foot: g, capM: M.PAVE }), O = at(0.4), Fo = O.map((p, i) => K.frame(p, O[(i + 1) % O.length]));
    Fs.forEach((F, i) => { K.band(F, 0, F.L, tal + 0.1, 0.26, 0.16); K.band(F, 0, F.L, w - 0.4, 0.26, 0.16); K.corb(F, 0, F.L, y - 0.05, { sp: 0.75, d: 0.32, hh: 0.6, lip: 0.28 }); K.crenel(Fo[i], 0, Fo[i].L, y - 0.02, { mw: K.FAR ? 1.7 : 1.05, gap: K.FAR ? 1.15 : 0.7, hh: 0.8, low: 0.97, d: 0.42 }); if (!K.FAR && (sq ? i === 3 : i < 2)) for (const t of [0.3, 0.7]) for (const h of [y - 2.6, y - 6]) if (h > tal + 0.6 && Math.abs(h + 0.5 - w) > 1.0) { const u = F.L * t; K.withSt({ m: M.DARK, seed: 0 }, () => K.quad(F.at(u - 0.11, h, 0.03), F.at(u + 0.11, h, 0.03), F.at(u + 0.11, h + 1.2, 0.03), F.at(u - 0.11, h + 1.2, 0.03))); } });
    if (sq) { const e = r * 0.72, k4 = [L(e, e), L(e, -e), L(-e, -e), L(-e, e)]; K.set({ foot: y - 3, top: y + 2.4 }); for (let i = 0; i < 4; i++) K.wall(k4[i], k4[(i + 1) % 4], y, y + 1.7, {}); K.withSt({ m: M.SLATE, seed: 0 }, () => { const e2 = e + 0.4, z = [L(-e2, e2), L(e2, e2), L(e2, -e2), L(-e2, -e2)], ap = [c[0], y + 5.0, c[1]]; for (let i = 0; i < 4; i++) K.faceO([[z[i][0], y + 1.6, z[i][1]], [z[(i + 1) % 4][0], y + 1.6, z[(i + 1) % 4][1]], ap], [c[0], y, c[1]]); }); K.epi(c, y + 4.8, 0.46); }
  }
}
// 墙里面那条地：贴着墙的石板小路、灌木、小树、石头
function ringInside(K) {
  let s = 7300; const nr = (c, q) => c.seg.find((g) => q <= g.s0 + g.L) || c.seg[c.seg.length - 1], W = (c, q, o) => { const g = nr(c, q), u = q - g.s0; return [g.a[0] + g.d[0] * u + g.n[0] * o, g.a[1] + g.d[1] * u + g.n[1] * o]; };
  for (const c of ringPath()) {
    const n = Math.round(c.L / (K.FAR ? 9 : 1.35)), nv = K.FAR ? 1 : 2, up = K.FAR ? 0.4 : 0.13;
    K.withSt({ m: M.PAVE, t: 0.42, foot: -1e4, top: 1e4, seed: 0 }, () => { for (let i = 0; i < n; i++) { const q0 = (c.L * i) / n, q1 = (c.L * (i + 1)) / n; if (nr(c, q0) !== nr(c, q1 - 1e-6)) continue; const p = (q, k) => { const o = -1.9 - (2.0 * k) / nv - (K.FAR ? 0 : 0.18 * Math.sin(q * 0.7 + k)), [x, f] = W(c, q, o), v = P(x, f); return { d: abbeyDistFS(f, -x), v: [v[0], H(ringH(K.FAR, x, f) + up), v[1]] }; }; for (let k = 0; k < nv; k++) { const V = [p(q0, k), p(q1, k), p(q1, k + 1), p(q0, k + 1)]; if (V.some((e) => e.d < 0.2)) continue; K.face([V[0].v, V[1].v, V[2].v]); K.face([V[0].v, V[2].v, V[3].v]); } } });
    for (let q = 3; q < c.L - 3; q += K.FAR ? 9 : 5.6) {
      const id = s++, o = -4.7 - 4.2 * h2(id, 1), [x, f] = W(c, q + h2(id, 2), o), d = abbeyDistFS(f, -x), z = h2(id, 3); if (d < 1.4 || !ringClear(x, f, 0.5)) continue; const y = ringH(K.FAR, x, f);
      if (d > 3.4 && z > 0.86) tree(K, x, f, y - 0.35, 1.5 + 1.1 * h2(id, 4), 1 + 0.4 * h2(id, 5), h2(id, 6) > 0.93 ? 1 : 0.55 * h2(id, 6), id, h2(id, 7) > 0.7 ? 'pine' : 'oak'); else if (z < 0.6) tree(K, x, f, y - 0.2, 0.6 + 0.9 * h2(id, 4), 1, 0.6 * h2(id, 6), id, 'bush'); else rock(K, x, f, y + 0.1, 0.5 + 0.9 * h2(id, 4), id);
    }
    // 墙外脚下几丛灌木
    for (let q = 5; q < c.L - 5; q += K.FAR ? 1e9 : 9) { const id = s++, [x, f] = W(c, q + 3 * h2(id, 1), HW + 1.5 + 0.5 * h2(id, 2)); if (h2(id, 3) < 0.35 || (x > 80 && f > 0 && f < 24) || IN_TREE(x, f, 1)) continue; const y = ringH(K.FAR, x, f); if (y > c.at(q, 'y') - 3) continue; tree(K, x, f, y - 0.25, 0.6 + 0.6 * h2(id, 4), 1, 0.6 * h2(id, 6), id, 'bush'); }
  }
}

// ---------- 石坡：外墙脚一圈往下斜的岩石（东、西、北），比地形网格细，一块块岩阶 ----------
const RGC = {};
function ringGrid(far) {   // 岩坡的格子点（近 / 远各一份）；城墙里面 5 米那条地修平（走得过去的小路）
  if (RGC[far]) return RGC[far];
  const st = far ? 7 : 2.4, x0 = -112, x1 = 112, f0 = -96, f1 = 57, nx = Math.round((x1 - x0) / st), nf = Math.round((f1 - f0) / st), V = new Map();
  const yAt = (x, f, d) => {   // 这一点的岩坡多高（格子点和城墙底下切细的小格子共用）
    let y = ground(x, f);
    const edgeK = Math.max(sm(9, 18, d), Math.abs(x) > 60 ? sm(26, 38, f) : 0), w = sm(-4, 3, d) * (1 - 0.82 * edgeK), g = fb(x * 0.09, f * 0.09), L = 3.4, q = (y + g * 6) / L, r = q - Math.floor(q); y += w * ((sm(0.35, 1, r) - r) * L * 0.8 + (fb(x * 0.21 + 9, f * 0.21) - 0.5) * 2.6);
    // 外缘：地形网格在这里压低了 2.4 米（map.js 的 castleMeshH），岩坡从 10 米开始慢慢贴着它往下走、只高 25 公分，19 米外再往下插 5 米。两层几乎一样高，交界才不会是一道直直的坎（2026-12-23）
    { const q = sm(10.5, 15.5, d); y += 0.5 * (1 - q) + (0.25 - 2.4 * sm(24, 17, d)) * q - 5 * sm(19.5, 25.5, d); } if (Math.abs(x) > 60) y -= 2.4 * sm(27, 42, f) + 5 * sm(45, 55, f);
    const R = d > 0 && d < 24 ? ringAt(x, f) : null; if (R && R.o > -8.2 && R.o < 0.9) { const m = sm(-8.2, -4.7, R.o); y += (R.c.at(R.s, 'b') + (fb(x * 0.3, f * 0.3) - 0.5) * 0.5 - y) * m; }
    return y;
  };
  const at = (i, j) => {
    const k = i * 1000 + j; let v = V.get(k); if (v) return v;
    const jx = far ? 0 : (h2(i, j) - 0.5) * st * 0.6, jf = far ? 0 : (h2(j, i + 7) - 0.5) * st * 0.6, x = x0 + i * st + jx, f = f0 + j * st + jf, d = abbeyDistFS(f, -x);
    v = { x, f, y: yAt(x, f, d), d }; V.set(k, v); return v;
  };
  return (RGC[far] = { st, x0, f0, nx, nf, at, yAt });
}
// 🔴 中间（|x| < 60）只铺到 f = 44：再往南就是挡土墙花园、门洞和天阶。2026-12-23 为了西南角把格子往南加了 13 米，结果门洞里冒出一大坨草，盖住平台和台阶
const ringSkip = (G, i, j) => Math.abs(G.x0 + (i + 0.5) * G.st) < 60 && G.f0 + (j + 1) * G.st > 44.3;
// 岩坡（真的三角面）在这一点多高；格子外面用天然地形（none＝true：格子外面回 -1e9）
function ringH(far, x, f, none = false) {
  const G = ringGrid(far), ci = Math.floor((x - G.x0) / G.st), cj = Math.floor((f - G.f0) / G.st), g0 = none ? -1e9 : ground(x, f); if (ci < 1 || cj < 1 || ci >= G.nx - 1 || cj >= G.nf - 1) return g0;
  for (const [di, dj] of [[0, 0], [-1, 0], [1, 0], [0, -1], [0, 1], [-1, -1], [1, 1], [-1, 1], [1, -1]]) {
    const i = ci + di, j = cj + dj; if (ringSkip(G, i, j)) continue; const Q = [G.at(i, j + 1), G.at(i + 1, j + 1), G.at(i + 1, j), G.at(i, j)]; if (Math.max(...Q.map((q) => q.d)) < -2 || Math.min(...Q.map((q) => q.d)) > 26) continue;
    for (const [a, b, c] of [[Q[0], Q[1], Q[2]], [Q[0], Q[2], Q[3]]]) { const D = (b.x - a.x) * (c.f - a.f) - (c.x - a.x) * (b.f - a.f), u = ((x - a.x) * (c.f - a.f) - (c.x - a.x) * (f - a.f)) / D, v = ((b.x - a.x) * (f - a.f) - (x - a.x) * (b.f - a.f)) / D; if (u >= -1e-3 && v >= -1e-3 && u + v <= 1.001) return Math.max(a.y + (b.y - a.y) * u + (c.y - a.y) * v, none ? -1e9 : g0 - meshDrop(x, f, g0)); }
  }
  return g0;
}
function rockRing(K) {
  const G0 = ringGrid(!!K.FAR), { nx, nf, at } = G0;
  const GT = new Map(), grassT = (i, j) => { const k = i * 1000 + j; let v = GT.get(k); if (v !== undefined) return v; const c = at(i, j), dx = at(i + 1, j).y - at(i - 1, j).y, df = at(i, j + 1).y - at(i, j - 1).y, w = 2 * G0.st; v = cl(sm(0.6, 0.9, w / Math.hypot(dx, w, df)) * (0.3 + 1.1 * fb(c.x * 0.07 + 3, c.f * 0.07)), 0, 1); GT.set(k, v); return v; };   // 这一点几成草：越平越多
  const N = new Map(), nrm = (i, j) => {   // 每个点的朝向、凹进去还是凸出来（凹的暗）
    const k = i * 1000 + j; let v = N.get(k); if (v) return v; const c = at(i, j), g = [at(i - 1, j), at(i + 1, j), at(i, j - 1), at(i, j + 1)], p = (q) => [q.x, q.y, q.f];
    const n = K.norm(K.cross(K.sub(p(g[3]), p(g[2])), K.sub(p(g[1]), p(g[0])))), m = (g[0].y + g[1].y + g[2].y + g[3].y) / 4; let tg = 0; for (let a = -1; a <= 1; a++) for (let q = -1; q <= 1; q++) tg += grassT(i + a, j + q) * (a && q ? 1 : a || q ? 2 : 4) / 16; v = { n: n[1] < 0 ? n.map((t) => -t) : n, ao: cl(0.72 + (c.y - m) * 0.32, 0.36, 1) }; v.t = tg; { const g = ground(c.x, c.f), dh = c.y - (g - meshDrop(c.x, c.f, g)); v.w = Math.round(250 * Math.max(sm(8, 17, c.d), sm(2.6, 0.9, dh) * sm(1.5, 5, c.d) * sm(0.5, 0.9, 1 - v.t)) * sm(26, 6, c.f)); v.ao += (1 - v.ao) * sm(120, 235, v.w); } N.set(k, v); return v;   // t 草多还是石头多；w 离城堡越远，石头颜色越像大山（abbeymat.js 的 nf；只有靠山的北半边，南边外面是草地，白石头一块块像雪）
  };
  // 城墙从这一格穿过去吗（四个角有的在墙里面那条小路上、有的在墙外面）
  const OC = new Map(), oAt = (i, j) => { const k = i * 1000 + j; let v = OC.get(k); if (v !== undefined) return v; const c = at(i, j), R = c.d > 0 && c.d < 24 ? ringAt(c.x, c.f) : null; v = R ? R.o : 99; OC.set(k, v); return v; };
  const split = (i, j) => { if (K.FAR || i < 0 || j < 0 || i >= nx || j >= nf || ringSkip(G0, i, j)) return false; const o = [oAt(i, j), oAt(i + 1, j), oAt(i, j + 1), oAt(i + 1, j + 1)]; return Math.min(...o) < 0.9 && Math.max(...o) >= 0.9 && Math.min(...o.map(Math.abs)) < 3.6; };
  const fine = (i, j, p) => {
    const N3 = 3, C = [[i, j], [i + 1, j], [i, j + 1], [i + 1, j + 1]].map((q) => ({ ...at(...q), k: nrm(...q) })), mix = (u, v, g) => (g(C[0]) * (1 - u) + g(C[1]) * u) * (1 - v) + (g(C[2]) * (1 - u) + g(C[3]) * u) * v;
    const sL = split(i - 1, j), sR = split(i + 1, j), sB = split(i, j - 1), sT = split(i, j + 1), e = 0.35;
    const V = (a, b) => {
      const u = a / N3, v = b / N3, x = mix(u, v, (c) => c.x), f = mix(u, v, (c) => c.f), y0 = mix(u, v, (c) => c.y), h = (dx, df) => G0.yAt(x + dx, f + df, abbeyDistFS(f + df, -x - dx));
      const edge = (a === 0 && !sL) || (a === N3 && !sR) || (b === 0 && !sB) || (b === N3 && !sT), y = edge || (a % N3 === 0 && b % N3 === 0) ? y0 : h(0, 0);   // 旁边那格没切细：这条边照大格子的直线，才不会裂开
      const gx = cl((h(e, 0) - h(-e, 0)) / (2 * e), -2.5, 2.5), gf = cl((h(0, e) - h(0, -e)) / (2 * e), -2.5, 2.5), l = Math.hypot(gx, 1, gf);
      return { x, f, y, n: [-gx / l, 1 / l, -gf / l], ao: mix(u, v, (c) => c.k.ao), t: mix(u, v, (c) => c.k.t), w: mix(u, v, (c) => c.k.w) };
    }, W = Array.from({ length: (N3 + 1) ** 2 }, (_, q) => V(q % (N3 + 1), Math.floor(q / (N3 + 1)))), at3 = (a, b) => W[b * (N3 + 1) + a];
    for (let a = 0; a < N3; a++) for (let b = 0; b < N3; b++) for (const T of [[[a, b + 1], [a + 1, b + 1], [a + 1, b]], [[a, b + 1], [a + 1, b], [a, b]]]) { const q = T.map((r) => at3(...r)); K.face(q.map(p), { ns: q.map((r) => r.n), ao: q.map((r) => r.ao), ts: q.map((r) => r.t), ss: q.map((r) => r.w) }); sowFace(K, q.map(p), q.map((r) => r.t), 0.9, i * 131 + j * 17 + a * 5 + b * 3 + T[1][0], PATCH); }
  };
  K.withSt({ m: M.ROCK, foot: -1e4, top: 1e4, seed: 0 }, () => {
    for (let i = 0; i < nx; i++) for (let j = 0; j < nf; j++) {
      if (ringSkip(G0, i, j)) continue;
      const I = [[i, j + 1], [i + 1, j + 1], [i + 1, j], [i, j]], Q = I.map((q) => at(...q)); if (Math.max(...Q.map((q) => q.d)) < -2 || Math.min(...Q.map((q) => q.d)) > 26) continue;
      const p = (v) => { const q = P(v.x, v.f); return [q[0], H(v.y), q[1]]; };
      if (split(i, j)) { fine(i, j, p); continue; }
      for (const T of [[0, 1, 2], [0, 2, 3]]) { const ns = T.map((t) => nrm(...I[t])); K.face(T.map((t) => p(Q[t])), { ns: ns.map((q) => q.n), ao: ns.map((q) => q.ao), ts: ns.map((q) => q.t), ss: ns.map((q) => q.w) }); if (Q[0].d < 17) sowFace(K, T.map((t) => p(Q[t])), ns.map((q) => q.t), 0.7, i * 137 + j * 19 + T[1], PATCH); }
    }
  });
  let s = 900; const n = 84;   // 坡上的树、灌木、大石头
  for (let k = 0; k < n; k++) { s++; const x = -100 + 200 * h2(s, 1), f = -78 + 116 * h2(s, 2), d = abbeyDistFS(f, -x); if (d < 3.5 || d > 24 || (Math.abs(x) < 86 && f > 40) || !ringClear(x, f, 2.4) || IN_TREE(x, f, 1.6)) continue; const y = ringH(!!K.FAR, x, f), sl = Math.hypot(ground(x + 2, f) - ground(x - 2, f), ground(x, f + 2) - ground(x, f - 2)) / 4; if (sl > 1.15) continue; if (h2(s, 3) < 0.74) { const g = h2(s, 4); tree(K, x, f, y - 0.4, g > 0.55 ? 2 + 1.6 * h2(s, 9) : 0.9 + 1.1 * h2(s, 9), 0.9 + 0.5 * h2(s, 5), h2(s, 6) * 0.6, s, g > 0.9 ? 'pine' : g > 0.55 ? 'oak' : 'bush'); } else rock(K, x, f, y + 0.4, 1.6 + 2.6 * h2(s, 7), s); }
}
