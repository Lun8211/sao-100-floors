// 山的岩脊、岩沟（2026-12-23）：照山形让雨水冲 150 万次算出来的，别手改
//   MT.add(x, z)＝这里要抬高 / 挖低几米（5 米一格，中间插值）；细的朝向、影子、草在 textures/mt_n.jpg、mt_s.jpg、mt_m.jpg
import { STONES } from './stonebin.js';   // STONES.mt＝起伏（281 × 141 格，一格 0.2 米一阶）
const W = 281, H = 141;
export const MT = { x0: -760, z0: -1270, w: 1400, h: 700, add(x, z) {
  const u = (x - -760) / 5, v = (z - -1270) / 5; if (u < 0 || v < 0 || u >= W - 1 || v >= H - 1) return 0;
  const D = STONES.mt, i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, k = j * W + i; return 0.2 * ((D[k] * (1 - a) + D[k + 1] * a) * (1 - b) + (D[k + W] * (1 - a) + D[k + W + 1] * a) * b);
} };
