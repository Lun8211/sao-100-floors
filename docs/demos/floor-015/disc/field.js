// 8.6 km 圓盤的高度場：地形網格、水面、植被與角色站立共用同一份資料。無 THREE 依賴，可在 Node 測試。
// 核心峽谷（半徑 338 m 內）仍由 world-assets.js 的公式負責，這裡只回答外圈。
// ai_assisted: true
export const DISC_R = 4300, FIELD_N = 2048, CELL = (2 * DISC_R) / FIELD_N, CORE_R = 338;
const N = FIELD_N, CS = 4;
export const field = { ready: false, H: null, C: null, meta: null, tris: new Map(), cols: new Map(), triCount: 0, deck: null };
async function inflate(buf) { return new Uint8Array(await new Response(new Blob([buf]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()); }
export async function gunzip(url) { const r = await fetch(url); if (!r.ok) throw new Error(`${r.status} ${url}`); return inflate(await r.arrayBuffer()); }
/** 位元組平面＋二維差分還原 */
export function decodeHeight(b) {
  const n = N * N, H = new Float32Array(n), prev = new Uint16Array(N), cur = new Uint16Array(N);
  for (let j = 0, k = 0; j < N; j++) { let l = 0, pl = 0; for (let i = 0; i < N; i++, k++) { const v = ((b[k] | (b[k + n] << 8)) + l + prev[i] - pl) & 65535; pl = prev[i]; cur[i] = l = v; H[k] = v / 32 - 16; } prev.set(cur); }
  return H;
}
export function decodeControl(b) { const n = N * N, C = new Uint8Array(n * 4); for (let c = 0; c < 4; c++) { let k = c * n; for (let j = 0; j < N; j++) { let v = 0; for (let i = 0; i < N; i++, k++) { v = (v + b[k]) & 255; C[(j * N + i) * 4 + c] = v; } } } return C; }
/** 只載入資料；整個外圈備妥後才由 DiscWorld 把 field.ready 設為 true */
export async function loadField(base) {
  const get = async (f, t) => { const r = await fetch(new URL(f, base)); if (!r.ok) throw new Error(`${f} ${r.status}`); return r[t](); };
  const [h, c, meta] = await Promise.all([get('height.bin', 'arrayBuffer').then(inflate), get('control.bin', 'arrayBuffer').then(inflate), get('meta.json', 'json')]);
  field.H = decodeHeight(h); field.C = decodeControl(c); field.meta = meta; for (const r of RIM_ROADS) stampRoad(...r); return field;
}
/** 核心區聯外道路跨過接縫的兩小段（對應 world-gorge.js 的 TOWN_ROADS） */
const RIM_ROADS = [[-330, -36, -372, -40], [330, 46, 352, 56], [352, 56, 372, 60]];
function stampRoad(ax, az, bx, bz) {
  const g = (v) => (v + DISC_R) / CELL - 0.5, dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz;
  for (let j = Math.floor(g(Math.min(az, bz)) - 2); j <= g(Math.max(az, bz)) + 2; j++) for (let i = Math.floor(g(Math.min(ax, bx)) - 2); i <= g(Math.max(ax, bx)) + 2; i++) {
    const x = (i + 0.5) * CELL - DISC_R - ax, z = (j + 0.5) * CELL - DISC_R - az, t = Math.max(0, Math.min(1, (x * dx + z * dz) / l2)), k = (j * N + i) * 4;
    field.C[k] = Math.max(field.C[k], 255 * Math.max(0, Math.min(1, 1.45 - Math.hypot(x - dx * t, z - dz * t) / 3.4)));
  }
}
/** 地表高度（雙線性，與地形網格同源） */
export function fieldHeight(x, z) {
  const u = Math.min(N - 1.001, Math.max(0, (x + DISC_R) / CELL - 0.5)), v = Math.min(N - 1.001, Math.max(0, (z + DISC_R) / CELL - 0.5)), i = u | 0, j = v | 0, a = u - i, b = v - j, k = j * N + i, H = field.H;
  return (H[k] * (1 - a) + H[k + 1] * a) * (1 - b) + (H[k + N] * (1 - a) + H[k + N + 1] * a) * b;
}
/** 0 道路、1 田地、2 森林、3 石楠（0..1） */
export function fieldControl(x, z, c) { const i = Math.min(N - 1, Math.max(0, ((x + DISC_R) / CELL) | 0)), j = Math.min(N - 1, Math.max(0, ((z + DISC_R) / CELL) | 0)); return field.C[(j * N + i) * 4 + c] / 255; }
export function fieldSlope(x, z, e = 2) { return Math.hypot(fieldHeight(x + e, z) - fieldHeight(x - e, z), fieldHeight(x, z + e) - fieldHeight(x, z - e)) / (2 * e); }
export const outside = (x, z) => field.ready && x * x + z * z > CORE_R * CORE_R;
/** 可行走平台：三角形放進 4 m 網格 */
export function addWalkTriangle(a, b, c, kind = 0) {
  const ny = (b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2]); if (Math.abs(ny) < 1e-5) return;
  const t = [a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2], kind], x0 = Math.floor(Math.min(a[0], b[0], c[0]) / CS), x1 = Math.floor(Math.max(a[0], b[0], c[0]) / CS), z0 = Math.floor(Math.min(a[2], b[2], c[2]) / CS), z1 = Math.floor(Math.max(a[2], b[2], c[2]) / CS);
  for (let i = x0; i <= x1; i++) for (let j = z0; j <= z1; j++) { const k = i * 8192 + j; let l = field.tris.get(k); if (!l) field.tris.set(k, l = []); l.push(t); } field.triCount++;
}
export const hit = { y: -1e9, kind: 0 };
/** 腳下（不高於 y + step）最高的平台；沒有則回傳 -Infinity */
export function deckAt(x, z, y = 1e9, step = 0.62) {
  const l = field.tris.get(Math.floor(x / CS) * 8192 + Math.floor(z / CS)); hit.y = -Infinity; if (!l) return hit.y; const top = y + step;
  for (let n = 0; n < l.length; n++) {
    const t = l[n], x0 = t[0], z0 = t[2], ux = t[3] - x0, uz = t[5] - z0, vx = t[6] - x0, vz = t[8] - z0, d = ux * vz - uz * vx, px = x - x0, pz = z - z0, a = (px * vz - pz * vx) / d, b = (ux * pz - uz * px) / d;
    if (a < -0.002 || b < -0.002 || a + b > 1.002) continue; const h = t[1] + a * (t[4] - t[1]) + b * (t[7] - t[1]); if (h <= top && h > hit.y) { hit.y = h; hit.kind = t[9]; }
  }
  return hit.y;
}
export function walkHeight(x, z, y) { return Math.max(fieldHeight(x, z), deckAt(x, z, y === undefined ? 1e9 : y)); }
/** 圓柱或線段障礙，放進 4 m 網格 */
export function addCollider(c) { const p = c.r + 0.6, ax = Math.min(c.x, c.x2 ?? c.x) - p, bx = Math.max(c.x, c.x2 ?? c.x) + p, az = Math.min(c.z, c.z2 ?? c.z) - p, bz = Math.max(c.z, c.z2 ?? c.z) + p; for (let i = Math.floor(ax / CS); i <= Math.floor(bx / CS); i++) for (let j = Math.floor(az / CS); j <= Math.floor(bz / CS); j++) { const k = i * 8192 + j; let l = field.cols.get(k); if (!l) field.cols.set(k, l = []); l.push(c); } }
/** 將半徑 rad 的角色推出障礙；out＝[x, z]，回傳是否碰到 */
export function pushOut(x, z, y, rad, out, h = 1.6) {
  let hitAny = false; for (let pass = 0; pass < 2; pass++) { const l = field.cols.get(Math.floor(x / CS) * 8192 + Math.floor(z / CS)); if (!l) break; let moved = false;
    for (let n = 0; n < l.length; n++) { const c = l[n]; if (y + h < c.y0 || y + 0.45 > c.y1) continue; let px = c.x, pz = c.z; if (c.x2 !== undefined) { const ux = c.x2 - px, uz = c.z2 - pz, L = ux * ux + uz * uz, t = L ? Math.max(0, Math.min(1, ((x - px) * ux + (z - pz) * uz) / L)) : 0; px += ux * t; pz += uz * t; } const dx = x - px, dz = z - pz, r = c.r + rad, d2 = dx * dx + dz * dz; if (d2 >= r * r) continue; const d = Math.sqrt(d2) || 1e-4; x = px + (dx / d) * r; z = pz + (dz / d) * r; moved = hitAny = true; } if (!moved) break; }
  out[0] = x; out[1] = z; return hitAny;
}
/** 外圈的行進阻擋：平台邊緣不掉落、陡坡不攀爬 */
export function blocked(fx, fz, tx, tz, y, airborne) {
  if (tx * tx + tz * tz > (DISC_R - 26) ** 2) return true; const l = Math.hypot(tx - fx, tz - fz); if (l < 1e-4) return false; const g = fieldHeight(tx, tz), d = deckAt(tx, tz, y), to = Math.max(g, d), from = walkHeight(fx, fz, y);
  if (d > g - 0.25 && d > y - 1.2) return to - y > 0.95 && !airborne; if (to > y + 1.1) return true; if (airborne) return false; if (from - to > 2.2 && deckAt(fx, fz, y) > fieldHeight(fx, fz) + 0.4) return true;
  const s1 = fieldSlope(tx, tz, 1.1); return s1 > 1.05 && s1 >= fieldSlope(fx, fz, 1.1) - 0.04;
}
const near = (s, x, z) => (x - s.x) ** 2 + (z - s.z) ** 2;
/** 所在地點：場景優先，其次為 meta.sites */
export function siteAt(x, z, pad = 24) { let best = null, bd = 1e12; for (const k in field.meta.sites) { const s = field.meta.sites[k], d = near(s, x, z), r = s.r + pad; if (d < r * r && d < bd) { bd = d; best = k; } } return best; }
