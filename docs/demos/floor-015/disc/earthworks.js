// 地形整理：在高度場解碼之後挖步道、墊平建築地基、柔化離線切地形留下的方形坑。
// 只改 field.H／field.C，之後的地形網格、碰撞、植被與水深都讀同一份結果。無 THREE 依賴，可在 Node 測試。
// ai_assisted: true · human_reviewed: true
import { FIELD_N as N, CELL, DISC_R } from './field.js';

const ss = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const at = (i) => (i + 0.5) * CELL - DISC_R, idx = (v) => Math.max(0, Math.min(N - 1, Math.round((v + DISC_R) / CELL - 0.5)));
const hash = (i, j) => { const s = Math.sin(i * 127.1 + j * 311.7) * 43758.5453; return s - Math.floor(s); };
function noise(x, z) { const i = Math.floor(x), j = Math.floor(z), u = ss(0, 1, x - i), v = ss(0, 1, z - j); return (hash(i, j) * (1 - u) + hash(i + 1, j) * u) * (1 - v) + (hash(i, j + 1) * (1 - u) + hash(i + 1, j + 1) * u) * v; }

/** 折線上最近的一點：回傳 [距離, 該處高度] */
export function onTrail(pts, x, z) {
  let bd = 1e18, by = 0;
  for (let k = 1; k < pts.length; k++) {
    const [ax, az, ay] = pts[k - 1], [bx, bz, y] = pts[k], dx = bx - ax, dz = bz - az;
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1))), d = (x - ax - dx * t) ** 2 + (z - az - dz * t) ** 2;
    if (d < bd) { bd = d; by = ay + (y - ay) * t; }
  }
  return [Math.sqrt(bd), by];
}
/** 轉角磨圓，避免折線在坡上留下生硬的尖角 */
export function roundTrail(pts, times = 2) {
  for (let n = 0; n < times; n++) { const o = [pts[0]]; for (let k = 1; k < pts.length; k++) { const a = pts[k - 1], b = pts[k], m = (t) => a.map((v, i) => v + (b[i] - v) * t); if (k > 1) o.push(m(0.25)); if (k < pts.length - 1) o.push(m(0.75)); } o.push(pts[pts.length - 1]); pts = o; }
  return pts;
}

/** 路面平、兩側以崖坡收回原地形；切面坡度帶雜訊，不會變成刀切的直壁 */
function cutTrail({ H, C }, { p, w = 4.5, cut = 2.1, fill = 1.1, road = 1, clear = 0 }) {
  const pts = roundTrail(p), reach = 62, xs = pts.map((q) => q[0]), zs = pts.map((q) => q[1]);
  for (let j = idx(Math.min(...zs) - reach); j <= idx(Math.max(...zs) + reach); j++) for (let i = idx(Math.min(...xs) - reach); i <= idx(Math.max(...xs) + reach); i++) {
    const x = at(i), z = at(j), [d, y] = onTrail(pts, x, z); if (d > reach) continue;
    const k = j * N + i, n = noise(x / 17, z / 17), out = Math.max(0, d - w - n * 3.2), s = 0.72 + 0.56 * noise(x / 9 + 40, z / 9);
    H[k] = Math.min(y + out * cut * s, Math.max(y - out * fill * s, H[k]));
    if (d > w && d < clear && Math.abs(H[k] - y) > 1.5) C[k * 4] = 0;
    if (d < w + 3) { const c = k * 4; C[c + 1] = C[c + 2] = 0; if (road) C[c] = Math.max(C[c], 255 * road * Math.max(0, Math.min(1, 1.5 - d / (w * 0.72)))); }
  }
}
/** 建築地基：r 為 [半寬, 半深] 的轉向矩形；外擴一格，雙線性取樣後角落才會真的平 */
function levelPad({ H, C }, { x, z, y, r: [a, b], ry = 0, cut = 1.6, fill = 0.9 }) {
  const c = Math.cos(ry), s = Math.sin(ry), R = Math.hypot(a, b) + 34;
  for (let j = idx(z - R); j <= idx(z + R); j++) for (let i = idx(x - R); i <= idx(x + R); i++) {
    const dx = at(i) - x, dz = at(j) - z, u = Math.max(0, Math.abs(dx * c - dz * s) - a - CELL * 0.8), v = Math.max(0, Math.abs(dx * s + dz * c) - b - CELL * 0.8), d = Math.hypot(u, v), k = j * N + i;
    H[k] = Math.min(y + d * cut, Math.max(y - d * fill, H[k])); if (d <= 0) C[k * 4 + 2] = 0;
  }
}
/** 範圍內多次平均，邊緣漸入；keep 為不可動的矩形（場景模型的地盤） */
function soften({ H }, { box: [x0, z0, x1, z1], pass = 24, edge = 18, keep, below }) {
  const i0 = idx(x0), i1 = idx(x1), j0 = idx(z0), j1 = idx(z1), W = i1 - i0 + 1, src = new Float32Array(W * (j1 - j0 + 1)), g = (i, j) => (j - j0) * W + i - i0;
  for (let n = 0; n < pass; n++) {
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const k = j * N + i; src[g(i, j)] = (H[k] * 2 + H[k - 1] + H[k + 1] + H[k - N] + H[k + N]) / 6; }
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const x = at(i), z = at(j), k = j * N + i; if (below !== undefined && H[k] > below) continue;
      let m = ss(0, edge, Math.min(x - x0, x1 - x, z - z0, z1 - z)); if (keep) { const d = Math.max(keep[0] - x, x - keep[2], keep[1] - z, z - keep[3]); m *= ss(0, 14, d); }
      H[k] += (src[g(i, j)] - H[k]) * m;
    }
  }
}
/** 田塊：轉向矩形內寫入作物種類（1、2 麥，3 菜），太陡或壓到道路的格子略過，田界自然參差 */
function sow({ H, C }, { x, z, r: [a, b], ry = 0, crop = 1 }) {
  const c = Math.cos(ry), s = Math.sin(ry), R = Math.hypot(a, b);
  for (let j = idx(z - R); j <= idx(z + R); j++) for (let i = idx(x - R); i <= idx(x + R); i++) {
    const dx = at(i) - x, dz = at(j) - z, k = j * N + i; if (Math.abs(dx * c - dz * s) > a || Math.abs(dx * s + dz * c) > b || (C[k * 4] > 30 && crop < 4)) continue;
    if (Math.hypot(H[k + 1] - H[k - 1], H[k + N] - H[k - N]) / (2 * CELL) > 0.34 || H[k] < 22) continue; C[k * 4 + 1] = crop * 51; C[k * 4 + 2] = C[k * 4 + 3] = 0;
  }
}
/** 樹叢：只調高森林密度，樹的位置仍由雜湊決定 */
function grove({ C }, { x, z, r, k: dens = 0.5 }) { for (let j = idx(z - r); j <= idx(z + r); j++) for (let i = idx(x - r); i <= idx(x + r); i++) { const d = Math.hypot(at(i) - x, at(j) - z) / r, c = (j * N + i) * 4; if (d < 1 && C[c] < 30 && C[c + 1] === 0) C[c + 2] = Math.max(C[c + 2], 255 * dens * (1 - d * d)); } }
export function shapeLand(field, plan) {
  for (const s of plan.soften || []) soften(field, s);
  for (const t of plan.trails || []) cutTrail(field, t);
  for (const p of plan.pads || []) levelPad(field, p);
  for (const f of plan.fields || []) sow(field, f);
  for (const g of plan.groves || []) grove(field, g);
  return field;
}
