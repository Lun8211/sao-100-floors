// mega-data.js — 萊克西奧行政巨構的純資料：台面、階梯、坡道、實體、整地。無 Three 依賴。
// 畫面（megastructure.js）、走路（world-height.js）、整地（map-sites.js）讀同一份。
// 軸線由北往南：萊克西奧南門 → 基座廣場 → 集會台 → 行政台 → 觀景台 → 切崖石階 → 山城主堡。
const lerp = (a, b, t) => a + (b - a) * t, clamp01 = (v) => Math.min(1, Math.max(0, v));
const X = 282; // 中軸
export const MEGA = { x: X, y0: 8.2, yA: 15.4, yB: 29.4, yC: 43.4, yRim: 57, zFront: -73.5, z0: -94, z1: 6, name_zh: '萊克西奧行政巨構', name_en: 'Lectio Civic Terraces' };
const M = MEGA;
/** 台面 [x0, x1, z0, z1, y]，世界座標。 */
export const MEGA_DECKS = [
  { id: 'forecourt', x0: X - 18, x1: X + 18, z0: M.z0, z1: M.zFront, y: M.y0 },
  { id: 'assembly', x0: X - 20, x1: X + 20, z0: M.zFront, z1: -22, y: M.yA },
  { id: 'landW', x0: X - 24, x1: X - 20, z0: -71, z1: -66, y: M.yA }, { id: 'landE', x0: X + 20, x1: X + 24, z0: -71, z1: -66, y: M.yA },
  { id: 'bridgeW', x0: X - 24, x1: X - 15, z0: -44, z1: -39.6, y: M.yB, open: 1 }, { id: 'bridgeE', x0: X + 15, x1: X + 24, z0: -44, z1: -39.6, y: M.yB, open: 1 },
  { id: 'office', x0: X - 15, x1: X + 15, z0: -50, z1: -12, y: M.yB },
  { id: 'lookout', x0: X - 11, x1: X + 11, z0: -36, z1: -12, y: M.yC }, { id: 'gallery', x0: X - 15, x1: X + 15, z0: -18, z1: -12, y: M.yC },
];
/** 爬升段：沿 z 由 z0(ya) 到 z1(yb)。stair 為石階，ramp 為坡道；兩側各一種，哪條都走得到頂。 */
export const MEGA_FLIGHTS = [
  { id: 'grand', kind: 'stair', x0: X - 8, x1: X + 8, z0: -85, z1: M.zFront, ya: M.y0, yb: M.yA },
  { id: 'west1', kind: 'stair', x0: X - 24, x1: X - 20, z0: -66, z1: -44, ya: M.yA, yb: M.yB }, { id: 'east1', kind: 'ramp', x0: X + 20, x1: X + 24, z0: -66, z1: -44, ya: M.yA, yb: M.yB },
  { id: 'west2', kind: 'stair', x0: X - 15, x1: X - 11, z0: -38, z1: -18, ya: M.yB, yb: M.yC }, { id: 'east2', kind: 'ramp', x0: X + 11, x1: X + 15, z0: -38, z1: -18, ya: M.yB, yb: M.yC },
  { id: 'rim', kind: 'stair', x0: X - 3.5, x1: X + 3.5, z0: -12, z1: 5, ya: M.yC, yb: M.yRim },
];
export const MEGA_ROTUNDA = { x: X, z: -26.5, r: 5.6 };
export const MEGA_LIFTS = { low: { x: X + 14, z: -76, y: M.y0 }, high: { x: X + 8, z: -33.4, y: M.yC } }; // 斜行升降梯：基座廣場 ↔ 觀景台
const PYLONS = [[X - 12.6, -47.6, 2.1, M.yB], [X + 12.6, -47.6, 2.1, M.yB], [X - 10.6, -79.4, 1.5, M.y0], [X + 10.6, -79.4, 1.5, M.y0]]; // [x, z, 半寬, 底高]
const POSTS = [[MEGA_ROTUNDA.x, MEGA_ROTUNDA.z, MEGA_ROTUNDA.r + .3, M.yC], [X, -61.5, 2.6, M.yA], [MEGA_LIFTS.high.x, MEGA_LIFTS.high.z, 1.3, M.yC]]; // [x, z, 半徑, 底高]
export const MEGA_PYLONS = PYLONS;
const inR = (d, x, z, p = 0) => x > d.x0 - p && x < d.x1 + p && z > d.z0 - p && z < d.z1 + p;
export const inMega = (x, z, pad = 0) => x > X - 25 - pad && x < X + 25 + pad && z > M.z0 - pad && z < -10 + pad || Math.abs(x - X) < 7 + pad && z > -12 && z < M.z1 + 2 + pad;
/** 此點所有踏面的高度。 */
export function megaDecks(x, z) {
  if (!inMega(x, z)) return [];
  const out = []; for (const d of MEGA_DECKS) if (inR(d, x, z, .001)) out.push(d.y);
  for (const f of MEGA_FLIGHTS) if (inR(f, x, z, .001)) out.push(lerp(f.ya, f.yb, clamp01((z - f.z0) / (f.z1 - f.z0))));
  return out;
}
/** 實體阻擋：台體側面、塔柱、圓廳、欄杆。依腳的高度判斷，所以台上台下互不影響。 */
export function megaBlocks(x, z, nx, nz, feet) {
  if (!inMega(nx, nz, 1) && !inMega(x, z, 1)) return false;
  for (const [px, pz, h, y] of PYLONS) if (feet > y - 1 && Math.abs(nx - px) < h + .35 && Math.abs(nz - pz) < h + .35) return true;
  for (const [px, pz, r, y] of POSTS) if (feet > y - 1 && feet < y + 12 && Math.hypot(nx - px, nz - pz) < r + .3) return true;
  for (const d of MEGA_DECKS) if (inR(d, nx, nz, .3) && d.y > feet + .7 && (!d.open || d.y - feet < 2.6) && !walkUp(nx, nz, feet, d)) return true;
  for (const f of MEGA_FLIGHTS) if (inR(f, nx, nz)) { const y = lerp(f.ya, f.yb, (nz - f.z0) / (f.z1 - f.z0)); if (y > feet + .7) return true; }
  const here = Math.max(-99, ...megaDecks(x, z).filter((y) => y <= feet + .7)); if (here < M.y0 + 1.1 || feet > here + .9) return false;
  if (nz > M.z1 - 1.4) return false; // 崖頂出口不設欄
  const next = megaDecks(nx, nz); return !next.some((y) => y <= feet + .6 && y > feet - .9) && !(z > 2.5);
}
// 台緣往外 0.3 m 也擋（牆厚），但正在走上來的階梯頂端除外
const walkUp = (x, z, feet, d) => MEGA_FLIGHTS.some((f) => inR(f, x, z, .05) && Math.abs(lerp(f.ya, f.yb, clamp01((z - f.z0) / (f.z1 - f.z0))) - feet) < .7 && f.yb >= d.y - .01);
/** 整地：基座廣場壓平；切崖石階把北崖挖出一道 7 m 寬的缺口。 */
export function megaLand(x, z, h) {
  if (x < X - 40 || x > X + 40 || z < -110 || z > 14) return h;
  const dx = Math.max(0, Math.abs(x - X) - 26), dz = Math.max(0, -96 - z, z + 52), d = Math.hypot(dx, dz);
  if (d < 8) { const t = clamp01(d / 8), k = t * t * (3 - 2 * t); h = lerp(M.y0 - .2, h, k); }
  const f = MEGA_FLIGHTS[5]; if (Math.abs(x - X) < 6.4 && z > -16 && z < f.z1 + 5) { const y = z < f.z1 ? lerp(f.ya, f.yb, clamp01((z - f.z0) / (f.z1 - f.z0))) - .35 : lerp(f.yb - .1, h, clamp01((z - f.z1) / 5)); h = Math.min(h, y); }
  return h;
}
