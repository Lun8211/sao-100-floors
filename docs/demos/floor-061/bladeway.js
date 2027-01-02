// bladeway.js — 星刃怎么飞（2026-12-26）：画出来的、打人的、打石头的都用这一份，看到哪里就打到哪里
//   前 0.75 秒照原来的快慢，之后越飞越快，一路飞到墙上；一边飞一边慢慢长大、升高，几乎是一条直线
import { L, BW, END, TX, GZ, AD, PIERS, PIER } from './hallplan.js';
const { sin, cos, sqrt, max, min, abs, hypot } = Math, FACE = 5;   // FACE＝石头面在墙线前面几米
// 离地 y 米高，这一点是不是空的：十字形的中间、柱子之间的大拱、拱后面的侧廊
const free = (x, z, y) => {
  const a = abs(x), b = abs(z), arch = (s) => y < 88 && abs((((s - L) / BW) % 1) - 0.5) * BW < 18; for (const [px, pz] of PIERS) if (hypot(x - px, z - pz) < PIER.r) return false;
  if ((a < L - FACE && z > END + FACE && z < GZ - FACE) || (b < L - FACE && a < TX - FACE && !(z > GZ - FACE && a < L + 4))) return true;
  if (z < -L && z > END + FACE && a < L + AD - 3) return a > L + FACE ? y < 100 : arch(-z);   // 中殿两边
  return a > L && a < TX - FACE && b < L + AD - 3 && (b > L + FACE ? y < 100 : arch(a) && a < L + BW * 2);   // 横厅两边
};
// 从 (x, z) 往 (fx, fz) 直直飞，几米会撞到墙或柱子（一开始就在墙里＝0）
export const reach = (x, z, fx, fz, y = 34) => { if (!free(x, z, y)) return 0; let a = 0, b = 2; while (b < 760 && free(x + fx * b, z + fz * b, y)) { a = b; b += 2; } for (let i = 0; i < 6; i++) { const m = (a + b) / 2; if (free(x + fx * m, z + fz * m, y)) a = m; else b = m; } return a; };
export const T1 = 0.75, ACC = 70, BIG = 2.35, LONG = BIG * 0.9246, BOW = 0.34, EDGE = 0.6194, GROW = 1.15;   // BIG＝飞到墙的时候长大到几倍；LONG＝刀疤半边长 ÷ R（刀弯 1.18 弧度，半边长＝半径×sin）；BOW＝刀往上弯多少（两头比中间高几成半径，爪子划的就是弯的）；EDGE＝1−cos(1.18)
export const go = (v, t) => v * t + (t > T1 ? 0.5 * ACC * (t - T1) ** 2 : 0);   // t 秒飞了几米
export const when = (v, s) => (s <= v * T1 ? s / v : T1 + (sqrt(v * v + 2 * ACC * (s - v * T1)) - v) / ACC);   // 飞 s 米要几秒
// 抬高、长大照「飞了几成路」算，几乎是一条直线（2026-12-27：以前贴着水飞一段、快到墙才突然往上拐）
export const lift = (t, th, v) => min(1, max(0, go(v, t) / (go(v, th) || 1))) ** GROW;
export const yAt = (q, t) => q.y + (q.th ? q.up * lift(t, q.th, q.v) : 0);
export const wide = (q, t) => (q.th ? 1 + ((q.big || BIG) - 1) * lift(t, q.th, q.v) : 1);   // 这时候长大到几倍
export const lag = (q, l, t) => { const R = q.R * wide(q, t), k = min(1, abs(l) / R); return 0.95 * R * (1 - sqrt(1 - k * k)); };   // 刀是弯的：离中间 l 米的地方，比中间晚几米到
export const rise = (q, l, t) => { const R = q.R * wide(q, t), k = min(1, abs(l) / R); return (q.bow === undefined ? BOW : q.bow) * R * (1 - sqrt(1 - k * k)) / EDGE; };   // 也往上弯：离中间 l 米的地方，比中间高几米（垂直于刀）
export const sAt = (q, t) => (q.th ? go(q.v, t) : q.v * t);
export const tAt = (q, s) => (q.th ? when(q.v, s) : s / q.v);
// 从 (x, y, z) 往 yaw 飞、歪 roll、半径 R、一秒 v 米：几秒撞墙（th）、撞在哪（C）、抬高几米（up）、撞到时多快（vh）。um＝要打的人在前面几米：到他那里最多抬半米，不然人背靠着墙，刀会从头上飞过去
export function aim(x, y, z, yaw, roll, R, v, um = 0) {
  const fx = sin(yaw), fz = cos(yaw), D = reach(x, z, fx, fz); if (D < 12) return null; const far = max(1, D / 150), big = BIG * min(1.85, 1 + (far - 1) * 0.70);   // far＝比旧房间的墙远几倍；big＝远的墙刀要长大多一点，看起来才一样大
  const th = when(v, D); let up = max(0, max(19 * far ** 0.6, 4 + 0.86 * R * (big / BIG) * LONG * abs(sin(roll))) - y); if (um > 0 && um < D) { const l = lift(when(v, um), th, v); if (l * up > 0.5) up = 0.5 / l; }
  return { th, up, D, big, C: [x + fx * D, y + up, z + fz * D], vh: v + ACC * max(0, th - T1) };
}
