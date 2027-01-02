// 地形裡只有一格寬的尖塔與刀刃（離線切地形時留在洞窟、港口與步道旁的殘渣）收回到周圍的高度。
// 真正的岩脊至少有兩格（約 8.4 公尺）寬，不受影響；主場景挖空的地盤裡另外收掉不到三格寬的殘堆。無 THREE 依賴，可在 Node 測試。
// ai_assisted: true · human_reviewed: false
import { CELL, CORE_R, DISC_R, FIELD_N } from './field.js';

// 這幾處的殘脊上已經擺了吊籠屋、籬笆與船排，保留原地面
const HELD = [[-330, -837], [-421, -820], [-93, 3955]], held = (x, z) => HELD.some(([a, b]) => Math.max(Math.abs(x - a), Math.abs(z - b)) < 12);

/** 高出「2×2 格平台」超過 keep 公尺的部分削掉；回傳改動的格數 */
export function despike(H, keep = 2.5, N = FIELD_N) {
  const found = [], low = (k) => Math.min(H[k], H[k + 1], H[k + N], H[k + N + 1]);
  for (let j = 2; j < N - 2; j++) for (let i = 2; i < N - 2; i++) {
    const k = j * N + i, h = H[k];
    // 至少兩側（左右或上下）都低很多，才可能是一格寬
    if (h - Math.min(H[k - 1], H[k + 1]) <= keep && h - Math.min(H[k - N], H[k + N]) <= keep) continue;
    const base = Math.max(low(k), low(k - 1), low(k - N), low(k - N - 1)) + keep;
    if (h <= base) continue;
    const x = (i + 0.5) * CELL - DISC_R, z = (j + 0.5) * CELL - DISC_R;
    if (N === FIELD_N && (x * x + z * z < (CORE_R + 2 * CELL) ** 2 || held(x, z))) continue; // 核心接縫另有銜接
    found.push(k, base);
  }
  for (let q = 0; q < found.length; q += 2) H[found[q]] = found[q + 1];
  return found.length / 2;
}

/** 主場景周圍 reach 公尺內，不到三格寬、又比四周高出 keep 公尺的殘堆 */
export function clearRubble(H, scenes, keep = 2.5, reach = 95) {
  let n = 0; const at = (v) => Math.floor((v + DISC_R) / CELL), N = FIELD_N;
  for (const [cx, , cz] of scenes) {
    const i0 = at(cx - reach), j0 = at(cz - reach), W = at(cx + reach) - i0 + 1, low = new Float32Array(W * W), cut = [];
    for (let j = 1; j < W - 1; j++) for (let i = 1; i < W - 1; i++) { let v = Infinity; for (let b = -1; b < 2; b++) for (let a = -1; a < 2; a++) v = Math.min(v, H[(j0 + j + b) * N + i0 + i + a]); low[j * W + i] = v; }
    for (let j = 2; j < W - 2; j++) for (let i = 2; i < W - 2; i++) {
      const k = (j0 + j) * N + i0 + i;
      let v = -Infinity; for (let b = -1; b < 2; b++) for (let a = -1; a < 2; a++) v = Math.max(v, low[(j + b) * W + i + a]);
      if (H[k] > v + keep && !held((i0 + i + 0.5) * CELL - DISC_R, (j0 + j + 0.5) * CELL - DISC_R)) cut.push(k, v + keep);
    }
    for (let q = 0; q < cut.length; q += 2) { H[cut[q]] = cut[q + 1]; n++; }
  }
  return n;
}
