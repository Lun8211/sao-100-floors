// kingbone.js — 王的骨头：站好时每一根在哪（一单位＝SIZE 米）。招式、外壳（kingskin.js）、旧的身体（kingbody.js）都照这一份
import { HEAD_BONES, hp, PALM } from './kinghead.js';
const { PI, sin, cos } = Math, mix = (a, b, t) => a + (b - a) * t, m3 = (p, q, f) => p.map((x, n) => mix(x, q[n], f));
export const SIZE = 3;
// ───────── 骨头 ─────────
export const BODY_Y = 2.30, TAIL = { y: 2.32, z: -1.10, L: 0.68, n: 20 }, S0 = -0.50, ORB_END = 10.4;   // 尾巴从哪里开始、一节多长、几节；卵从 z＝S0 排到 S0－ORB_END，再后面是毛刺
export const LEGS = [   // 左边三只脚：根、膝、踝、脚掌中心
  [[0.50, 2.48, 0.92], [2.70, 4.05, 1.75], [3.30, 0.60, 3.05], [3.50, 0, 3.70]],     // 前臂：最长最粗
  [[0.48, 2.14, 0.10], [2.05, 3.02, 0.25], [2.48, 0.42, 0.05], [2.66, 0, 0.32]],
  [[0.44, 2.12, -0.62], [1.78, 2.92, -1.45], [2.16, 0.42, -2.30], [2.38, 0, -2.30]],
];
export const BN = [['身', -1, [0, BODY_Y, 0]], ['頸', 0, [0, 2.28, 1.15]], ['頭', 1, [0, 2.06, 2.02]], ['左颚', 2, hp(PALM[0], PALM[1], PALM[2])], ['右颚', 2, hp(-PALM[0], PALM[1], PALM[2])]];
for (let i = 0; i < TAIL.n; i++) BN.push(['尾' + i, i ? 4 + i : 0, [0, TAIL.y, TAIL.z - i * TAIL.L]]);
export const LB = 5 + TAIL.n; for (const sd of [1, -1]) for (let k = 0; k < 3; k++) for (let j = 0; j < 4; j++) BN.push([(sd > 0 ? '左' : '右') + k + j, j ? BN.length - 1 : 0, [LEGS[k][j][0] * sd, LEGS[k][j][1], LEGS[k][j][2]]]);
export const HB = BN.length, FEEL0 = HB + 1, MASK = HB + 7; for (const [n, p, at] of HEAD_BONES) BN.push([n, typeof p === 'string' ? BN.findIndex((b) => b[0] === p) : p, at]);   // 头上另外加的骨头：下巴、左右触角
// 前爪的手指：四指＋拇指，每根两个关节（手背上的根、中间），才弯得出一根一根的样子。[往哪个方向（度）, 多长]
export const FINGER = [[-46, 0.86], [-17, 1], [11, 1.02], [38, 0.9], [150, 0.62]]; export const FGB = BN.length, FG = (() => { const [, , a, f] = LEGS[0], pal = m3(a, [f[0], 0.20, f[2]], 0.42), y0 = Math.atan2(f[0] - a[0], f[2] - a[2]); return FINGER.map(([da, l]) => { const q = y0 + da * PI / 180, x = sin(q), z = cos(q), L = 0.98 * l; return { x, z, p1: [pal[0] + x * L * 0.08, pal[1], pal[2] + z * L * 0.08], p2: [pal[0] + x * L * 0.52, pal[1] + L * 0.10, pal[2] + z * L * 0.52] }; }); })();
for (const sd of [1, -1]) FG.forEach((q, j) => { const n = (sd > 0 ? '左' : '右') + '指' + j, m = (p) => [p[0] * sd, p[1], p[2]]; BN.push([n + '根', LB + (sd > 0 ? 0 : 12) + 2, m(q.p1)]); BN.push([n + '中', BN.length - 1, m(q.p2)]); });
// 脖子长一点才转得开（2026-12-27）：头和头上的东西整组往上、往前搬
export const HEAD_UP = [0, 0.50, 0.90]; { const G = new Set(['頭', '左颚', '右颚', ...HEAD_BONES.map((q) => q[0])]); for (const q of BN) if (G.has(q[0])) q[2] = q[2].map((x, i) => x + HEAD_UP[i]); }
// 外壳要的：每根骨头叫什么、站好时在哪（米）
export const REST = { names: BN.map((b) => b[0]), at: BN.map((b) => b[2].map((q) => q * SIZE)), SC: SIZE };
