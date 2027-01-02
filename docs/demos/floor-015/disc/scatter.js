// 野外樹木與石塊的位置：與 flora.js 著色器同一套整數雜湊，CPU 端只在需要碰撞時重算，不存清單。
// 無 THREE 依賴，可在 Node 測試。
// ai_assisted: true · human_reviewed: true
import { field, fieldHeight, fieldControl, FIELD_N as N, CELL, DISC_R, CORE_R } from './field.js';
export const TREE_CELL = 8;
const fr = (x) => x - Math.floor(x);
/** 與著色器一致的樹木判定；沒有樹時回傳 null */
export function treeCell(i, j, out) {
  let h = (Math.imul(i + 32768, 374761393) + Math.imul(j + 32768, 668265263)) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); h = (h ^ (h >>> 16)) >>> 0; const r0 = (h & 255) / 255, r1 = ((h >>> 8) & 255) / 255, r2 = ((h >>> 16) & 255) / 255, r3 = (h >>> 24) / 255, x = (i + 0.1 + 0.8 * r1) * TREE_CELL, z = (j + 0.1 + 0.8 * r2) * TREE_CELL, d2 = x * x + z * z; if (d2 > (DISC_R - 45) ** 2 || d2 < (CORE_R + 14) ** 2) return null;
  const tx = Math.floor((x + DISC_R) / CELL), tz = Math.floor((z + DISC_R) / CELL), k = tz * N + tx, C = field.C, H = field.H; if (C[k * 4] > 38 || C[k * 4 + 1] > 25 || r0 >= (C[k * 4 + 2] / 255) * 0.84 + 0.016) return null; const gx = (H[k + 1] - H[k - 1]) / (2 * CELL), gz = (H[k + N] - H[k - N]) / (2 * CELL), g2 = gx * gx + gz * gz; if (g2 / (1 + g2) > 0.36) return null; const y = fieldHeight(x, z); if (y < 24) return null; const s = fr(r3 * 13 + r2);
  out.x = x; out.y = y; out.z = z; out.yaw = r3 * Math.PI * 2; out.sc = 0.72 + 0.62 * fr(r3 * 7 + r1); out.sp = y > 88 ? (s < 0.72 ? 0 : 1) : s < 0.34 ? 0 : s < 0.56 ? 1 : s < 0.78 ? 2 : 3; return out;
}
const tmp = {}; const TR = [0.30, 0.28, 0.20, 0.36];
/** 樹幹碰撞 */
export function treeBlocks(x, z, r = 0.35) { const i = Math.floor(x / TREE_CELL), j = Math.floor(z / TREE_CELL); for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) { const t = treeCell(i + a, j + b, tmp); if (t && (t.x - x) ** 2 + (t.z - z) ** 2 < (r + TR[t.sp] * t.sc) ** 2) return true; } return false; }
const h2 = (x, y) => { let a = fr(x * 0.1031), b = fr(y * 0.1031), c = a; const d = a * (b + 33.33) + b * (c + 33.33) + c * (a + 33.33); a += d; b += d; c += d; return fr((a + b) * c); }, st = (a, b, v) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
const n2 = (x, y) => { const i = Math.floor(x), j = Math.floor(y), u = st(0, 1, x - i), v = st(0, 1, y - j); return (h2(i, j) * (1 - u) + h2(i + 1, j) * u) * (1 - v) + (h2(i, j + 1) * (1 - u) + h2(i + 1, j + 1) * u) * v; };
export const ROCK_CELL = 3.4, ROCK_SEED = 3 * 977;
/** 與 rocks 環的著色器一致的野外石塊；只回傳高過腳踝、會擋路的（半徑、頂部高度），否則 null */
export function rockCell(i, j, out) {
  let h = (Math.imul(i + ROCK_SEED + 65536, 374761393) + Math.imul(j + ROCK_SEED + 65536, 668265263)) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); h = (h ^ (h >>> 16)) >>> 0; const r0 = (h & 255) / 255, r1 = ((h >>> 8) & 255) / 255, r2 = ((h >>> 16) & 255) / 255, r3 = (h >>> 24) / 255, s = 0.16 + 1.15 * r2 ** 4; if (s < 0.4) return null;
  const x = (i + r0) * ROCK_CELL, z = (j + r1) * ROCK_CELL, d2 = x * x + z * z; if (d2 < (CORE_R + 3) ** 2 || d2 > (DISC_R - 12) ** 2) return null; const y = fieldHeight(x, z), gx = (fieldHeight(x + 2, z) - fieldHeight(x - 2, z)) / 4, gz = (fieldHeight(x, z + 2) - fieldHeight(x, z - 2)) / 4, sl = Math.hypot(gx, gz), land = st(19, 21, y);
  let dens = 0.035 + 0.2 * st(0.35, 0.8, sl) + (1 - land) * (0.1 + 0.5 * st(0.12, 0.4, sl)) + 0.1 * st(0.55, 0.8, n2(x / 38, z / 38)); const road = fieldControl(x, z, 0); if (fieldControl(x, z, 1) >= 0.1) return null; dens *= (1 - st(0.1, 0.25, road)) * st(-3.5, -1, y); if (r0 > dens) return null;
  out.x = x; out.z = z; out.y = y; out.r = 0.8 * s * (0.8 + 0.5 * r3) * (1 - st(1.5, 2.2, sl)); out.top = y + 0.5 * s; return out;
}
const rk = {};
/** 把角色推出野外石塊；out＝[x, z] */
export function rockPush(x, z, y, r, out) {
  const i = Math.floor(x / ROCK_CELL), j = Math.floor(z / ROCK_CELL); let hit = false;
  for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) { const t = rockCell(i + a, j + b, rk); if (!t || y > t.top - 0.06) continue; const dx = x - t.x, dz = z - t.z, d = Math.hypot(dx, dz) || 1e-4, R = t.r + r * 0.7; if (d < R) { x = t.x + dx / d * R; z = t.z + dz / d * R; hit = true; } }
  out[0] = x; out[1] = z; return hit;
}
