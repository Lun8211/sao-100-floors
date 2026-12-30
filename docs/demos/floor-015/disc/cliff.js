// 岩壁的實際外形：地形著色器會把陡坡沿法線推出或收進幾公尺，這裡用同一組公式算出同樣的面，
// 讓鏡頭與碰撞看得到玩家看到的那片岩石。改動 terrain.js 的推擠公式時，兩邊要一起改。
// ai_assisted: true · human_reviewed: false
import { field, fieldHeight, FIELD_N as N, CELL, DISC_R, CORE_R } from './field.js';

const STEP = CELL / 4, SIDE = 16, SPAN = STEP * SIDE; // 最近一級地形網格：每格約 1.05 公尺，16 格一塊
const fract = (v) => v - Math.floor(v), mix = (a, b, t) => a + (b - a) * t;
export const ramp = (a, b, v) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };

// 與 terrain.js 的 vh3、vn3 相同；顯示卡用單精度，這裡每一步也捨入成單精度。
const F = Math.fround, KX = F(0.1031), KY = F(0.1030), KZ = F(0.0973), K33 = F(33.33);
function vh3(x, y, z) {
  x = F(fract(F(x * KX))); y = F(fract(F(y * KY))); z = F(fract(F(z * KZ)));
  const d = F(F(F(x * F(y + K33)) + F(y * F(x + K33))) + F(z * F(z + K33)));
  const v = fract(F(F(F(x + d) + F(y + d)) * F(z + d))); return Math.min(v / 0.9, (1 - v) * 10);
}
export function vn3(x, y, z) {
  const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z); let a = x - i, b = y - j, c = z - k; a *= a * (3 - 2 * a); b *= b * (3 - 2 * b); c *= c * (3 - 2 * c);
  return mix(mix(mix(vh3(i, j, k), vh3(i + 1, j, k), a), mix(vh3(i, j + 1, k), vh3(i + 1, j + 1, k), a), b), mix(mix(vh3(i, j, k + 1), vh3(i + 1, j, k + 1), a), mix(vh3(i, j + 1, k + 1), vh3(i + 1, j + 1, k + 1), a), b), c);
}

/** 岩面起伏的份量（0..1，存在法線貼圖的第四個通道）。崖頂邊緣收掉，才不會伸出尖片；[x0, x1, z0, z1, 份量, 漸變] 可指定範圍。 */
export function reliefMask(H, d, spots = []) {
  const back = 2; // 往上坡看兩格，約 8.4 公尺
  for (let j = back; j < N - back; j++) for (let i = back; i < N - back; i++) {
    const k = j * N + i, gx = (H[k + 1] - H[k - 1]) / (2 * CELL), gz = (H[k + N] - H[k - N]) / (2 * CELL), g = Math.hypot(gx, gz); if (g < 0.6) continue;
    const up = H[k + Math.round(gz / g * back) * N + Math.round(gx / g * back)] - H[k];
    d[k * 4 + 3] = 255 * (0.06 + 0.94 * ramp(2.5, 13, up)) + 0.5;
  }
  for (const [x0, x1, z0, z1, amount, fade] of spots) {
    const g = (v) => Math.floor((v + DISC_R) / CELL);
    for (let j = g(z0 - fade); j <= g(z1 + fade); j++) for (let i = g(x0 - fade); i <= g(x1 + fade); i++) {
      const x = (i + 0.5) * CELL - DISC_R, z = (j + 0.5) * CELL - DISC_R, off = Math.hypot(Math.max(x0 - x, 0, x - x1), Math.max(z0 - z, 0, z - z1)), k = (j * N + i) * 4 + 3;
      d[k] = Math.min(d[k], 255 * mix(amount, 1, ramp(0, fade, off)) + 0.5);
    }
  }
}

/** 貼圖線性取樣（單一通道，0..1） */
function sample(D, x, z, c) {
  const u = Math.min(N - 1.001, Math.max(0, (x + DISC_R) / CELL - 0.5)), v = Math.min(N - 1.001, Math.max(0, (z + DISC_R) / CELL - 0.5)), i = u | 0, j = v | 0, a = u - i, b = v - j, k = (j * N + i) * 4 + c;
  return ((D[k] * (1 - a) + D[k + 4] * a) * (1 - b) + (D[k + N * 4] * (1 - a) + D[k + N * 4 + 4] * a) * b) / 255;
}

/** 地形網格點 (x, z) 畫出來的位置，寫入 out[at..at+2]；回傳推擠份量 */
export function shown(x, z, out, at = 0) {
  const D = field.relief, y = fieldHeight(x, z); out[at] = x; out[at + 1] = y; out[at + 2] = z; if (!D) return 0;
  let nx = sample(D, x, z, 0) * 2 - 1, nz = sample(D, x, z, 1) * 2 - 1, ny = Math.sqrt(Math.max(0.02, 1 - nx * nx - nz * nz)); let l = Math.hypot(nx, ny, nz); nx /= l; ny /= l; nz /= l;
  const st = ramp(0.85, 1.7, Math.hypot(nx, nz) / ny) * ramp(CORE_R + 2, CORE_R + 40, Math.hypot(x, z)) * (1 - ramp(0.35, 0.65, sample(field.C, x, z, 0))) * sample(D, x, z, 3); if (st <= 0) return 0;
  const a1 = Math.abs(vn3(x * 0.085, y * 0.012, z * 0.085) - 0.5) * 2, a2 = Math.abs(vn3(x * 0.23 + 9, y * 0.035 + 9, z * 0.23 + 9) - 0.5) * 2, s0 = y * 0.135 + vn3(x * 0.05, y * 0.05, z * 0.05) * 2, led = Math.floor(s0) + ramp(0.55, 0.95, fract(s0)) - s0;
  const r = (Math.sqrt(a1) * 8 + Math.sqrt(a2) * 3.2 + led * 1.7 + vn3(x * 0.6, y * 0.35, z * 0.6) * 1.5 - 7.6) * st; l = Math.hypot(nx, 0.12, nz);
  out[at] += nx / l * r; out[at + 1] += 0.12 / l * r; out[at + 2] += nz / l * r; return st;
}

const cache = new Map();
let cachedField;
/** 一塊 16×16 格的岩面；沒有陡坡時回傳 null */
function chunk(ci, cj) {
  const key = ci * 8192 + cj; let c = cache.get(key); if (c !== undefined) { cache.delete(key); cache.set(key, c); return c; }
  const W = SIDE + 1, p = new Float32Array(W * W * 3), lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; let steep = 0;
  for (let j = 0; j < W; j++) for (let i = 0; i < W; i++) { const k = (j * W + i) * 3; steep = Math.max(steep, shown(ci * SPAN + i * STEP - DISC_R, cj * SPAN + j * STEP - DISC_R, p, k)); for (let a = 0; a < 3; a++) { if (p[k + a] < lo[a]) lo[a] = p[k + a]; if (p[k + a] > hi[a]) hi[a] = p[k + a]; } }
  // A protected rim, road or cliff foot can have *zero displacement*
  // while remaining a steep wall. Keep its triangles for camera rays. Include
  // the one-texel border used by bilinear height sampling at patch edges.
  if (!steep && field.relief) {
    const d=field.relief, cells=SIDE/4;
    for(let j=Math.max(0,cj*cells-1);j<=Math.min(N-1,(cj+1)*cells) && !steep;j++) {
      for(let i=Math.max(0,ci*cells-1);i<=Math.min(N-1,(ci+1)*cells);i++){
        const k=4*(j*N+i);
        if((d[k]-127.5)**2+(d[k+1]-127.5)**2>78**2){steep=1;break;}
      }
    }
  }
  c = steep > 0 ? { p, lo, hi } : null; cache.set(key, c); if (cache.size > 96) cache.delete(cache.keys().next().value); return c;
}
function meets(c, o, d, far) {
  let t0 = 0, t1 = far; for (let a = 0; a < 3; a++) { if (Math.abs(d[a]) < 1e-9) { if (o[a] < c.lo[a] || o[a] > c.hi[a]) return false; continue; } let u = (c.lo[a] - o[a]) / d[a], v = (c.hi[a] - o[a]) / d[a]; if (u > v) [u, v] = [v, u]; t0 = Math.max(t0, u); t1 = Math.min(t1, v); if (t0 > t1) return false; } return true;
}
const O = [0, 0, 0], D3 = [0, 0, 0];
/** 射線碰到岩面正面的距離；沒有碰到則為 Infinity。只看外圈陡坡，平地由高度場處理。 */
export function castCliff(from, dir, far) {
  if (!field.ready && !field.relief) return Infinity;
  // A rebuilt height/normal atlas invalidates previously sampled triangles.
  if (cachedField !== field.relief) { cache.clear(); cachedField=field.relief; }
  O[0] = from.x; O[1] = from.y; O[2] = from.z; D3[0] = dir.x; D3[1] = dir.y; D3[2] = dir.z; const PAD = 9, g = (v) => Math.floor((v + DISC_R) / SPAN), ex = from.x + dir.x * far, ez = from.z + dir.z * far; let best = far, W = SIDE + 1, found = false;
  for (let cj = g(Math.min(from.z, ez) - PAD); cj <= g(Math.max(from.z, ez) + PAD); cj++) for (let ci = g(Math.min(from.x, ex) - PAD); ci <= g(Math.max(from.x, ex) + PAD); ci++) {
    const c = chunk(ci, cj); if (!c || !meets(c, O, D3, best)) continue; const p = c.p;
    for (let j = 0; j < SIDE; j++) for (let i = 0; i < SIDE; i++) {
      const a = (j * W + i) * 3, b = a + 3, e = a + W * 3, f = e + 3, odd = (i + j) & 1;
      for (let n = 0; n < 2; n++) {
        const u = n ? (odd ? b : a) : a, v = n ? (odd ? e : f) : e, w = n ? (odd ? f : b) : (odd ? b : f);
        const x1 = p[v] - p[u], y1 = p[v + 1] - p[u + 1], z1 = p[v + 2] - p[u + 2], x2 = p[w] - p[u], y2 = p[w + 1] - p[u + 1], z2 = p[w + 2] - p[u + 2];
        const hx = D3[1] * z2 - D3[2] * y2, hy = D3[2] * x2 - D3[0] * z2, hz = D3[0] * y2 - D3[1] * x2, det = x1 * hx + y1 * hy + z1 * hz; if (det < 1e-7) continue; // 只算正面
        const sx = O[0] - p[u], sy = O[1] - p[u + 1], sz = O[2] - p[u + 2], q = (sx * hx + sy * hy + sz * hz) / det; if (q < 0 || q > 1) continue;
        const cx = sy * z1 - sz * y1, cy = sz * x1 - sx * z1, cz = sx * y1 - sy * x1, r = (D3[0] * cx + D3[1] * cy + D3[2] * cz) / det; if (r < 0 || q + r > 1) continue;
        const t = (x2 * cx + y2 * cy + z2 * cz) / det; if (t > 0 && t < best) { best = t; found = true; }
      }
    }
  }
  return found ? best : Infinity;
}
