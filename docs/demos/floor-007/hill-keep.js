// hill-keep.js — 山城主堡的登頂石階：從盤山路盡頭上石台，繞方塔外牆一圈到塔頂平台。
// 資料與造型同源：walk 層（world-height.js）與畫面讀同一份 RUNS，腳一定踩在石階上。
// 座標以主堡中心為原點，y 以基座 55 m 為 0；+z 朝城內（盤山路來的方向）。
export const KEEP = { hw: 2.8, wallH: 15.5, roof: 16.3, terraceR: 8.8, terrace: .35, inner: 2.8, outer: 5.8, turret: 1.02, turretY: 10.6, lantern: 1.15 };
const K = KEEP, MID = (K.inner + K.outer) / 2, W = K.outer - K.inner;
/** 盤山路盡頭到石台的入口階：沿路的方向放射，外端接路面、內端接石台。 */
export const KEEP_ENTRY = { a: [-2.86, 12.5], b: [-1.9, 8.3], ya: -1.86, yb: K.terrace, w: 3.4 };
const GRADE = (() => { const len = 8 + 5.6 + 5.6 + 2.4; return (K.roof - K.terrace) / len; })();
/** 四段石階：南→東→北→西，轉角各有 3 m 見方的平台。 */
export const KEEP_RUNS = (() => {
  const seg = [[[-5.2, MID], [2.8, MID]], [[MID, 2.8], [MID, -2.8]], [[2.8, -MID], [-2.8, -MID]], [[-MID, -2.8], [-MID, -.4]]]; let y = K.terrace;
  return seg.map(([a, b]) => { const len = Math.hypot(b[0] - a[0], b[1] - a[1]), r = { a, b, len, ya: y, yb: y + len * GRADE }; y = r.yb; return r; });
})();
const [R1, R2, R3] = KEEP_RUNS;
export const KEEP_LANDINGS = [
  { x0: K.inner, x1: K.outer, z0: K.inner, z1: K.outer, y: R1.yb },
  { x0: K.inner, x1: K.outer, z0: -K.outer, z1: -K.inner, y: R2.yb },
  { x0: -K.outer, x1: -K.inner, z0: -K.outer, z1: -K.inner, y: R3.yb },
  { x0: -K.outer, x1: -K.inner + .6, z0: -.4, z1: 1.7, y: K.roof },
];
const EDGE = .3; // 護牆厚度：可走寬度往內縮
/** 此點上方所有踏面（相對高度）。 */
export function keepDecks(x, z) {
  if (Math.abs(x) > 14 || Math.abs(z) > 14) return [];
  const out = [], r = Math.hypot(x, z), E = KEEP_ENTRY;
  if (r <= K.terraceR) out.push(K.terrace);
  { const dx = E.b[0] - E.a[0], dz = E.b[1] - E.a[1], L = Math.hypot(dx, dz), t = ((x - E.a[0]) * dx + (z - E.a[1]) * dz) / (L * L), n = Math.abs((x - E.a[0]) * dz - (z - E.a[1]) * dx) / L; if (t >= 0 && t <= 1 && n < E.w / 2) out.push(E.ya + (E.yb - E.ya) * t); }
  for (const s of KEEP_RUNS) { const ux = (s.b[0] - s.a[0]) / s.len, uz = (s.b[1] - s.a[1]) / s.len, t = (x - s.a[0]) * ux + (z - s.a[1]) * uz, n = Math.abs((x - s.a[0]) * uz - (z - s.a[1]) * ux); if (t >= 0 && t <= s.len && n <= W / 2) out.push(s.ya + (s.yb - s.ya) * t / s.len); }
  for (const l of KEEP_LANDINGS) if (x >= l.x0 && x <= l.x1 && z >= l.z0 && z <= l.z1) out.push(l.y);
  if (Math.abs(x) <= 3.1 && Math.abs(z) <= 3.1) out.push(K.roof);
  return out;
}
/** 塔身、角樓、護牆：依腳的高度判斷，石階上不會被塔身圓圈擋住，塔頂也不會走出邊緣。 */
export function keepBlocks(x, z, nx, nz, feet) {
  if (Math.hypot(nx, nz) > 14 && Math.hypot(x, z) > 14) return false;
  const ax = Math.abs(nx), az = Math.abs(nz), top = feet > K.roof - .9;
  if (!top && ax < K.hw + .35 && az < K.hw + .35 && Math.max(ax, az) < Math.max(Math.abs(x), Math.abs(z)) + 1e-6) return !(nx < 0 && nz > -.35 && nz < 1.65 && feet > K.roof - 1.6);
  if (feet > K.turretY - .6 && Math.hypot(ax - K.hw, az - K.hw) < K.turret + .3) return true;
  if (top && Math.hypot(nx, nz) < K.lantern + .3) return true;
  if (top && Math.max(ax, az) > 2.75 && !(nx < 0 && nz > -.35 && nz < 1.65) && ax < 3.6 && az < 3.6) return true; // 垛口
  const here = Math.max(-99, ...keepDecks(x, z).filter((y) => y <= feet + .7)), next = keepDecks(nx, nz);
  const under = next.some((y) => y > feet + .7 && y < feet + 6.6); // 石階實體：不能從側面走進去
  if (under) return true;
  if (here < K.terrace + .9 || feet > here + .9) return false;
  if (Math.max(ax, az) > K.outer - EDGE) return true; // 外側護牆
  return !next.some((y) => y <= feet + .7 && y > feet - .9);
}

/** 造型：石階塊、拱券、護牆、角墩與塔頂燈樓。P 為主堡本地放置函式。 */
export function buildKeepStair(P, F, { eco = false } = {}) {
  const wall = F.stone[2], base = F.base, trim = F.trim;
  P('drum', 'stone', [0, -4.2, 0], [K.terraceR, 4.55, K.terraceR], base); P('drum', 'marble', [0, K.terrace - .2, 0], [K.terraceR + .12, .2, K.terraceR + .12], trim);
  { const E = KEEP_ENTRY, n = 11, ry = Math.atan2(E.b[0] - E.a[0], E.b[1] - E.a[1]), L = Math.hypot(E.b[0] - E.a[0], E.b[1] - E.a[1]);
    for (let i = 0; i < n; i++) { const t = (i + .5) / n, y = E.ya + (E.yb - E.ya) * (i + 1) / n; P('box', 'stone', [E.a[0] + (E.b[0] - E.a[0]) * t, y - .8, E.a[1] + (E.b[1] - E.a[1]) * t], [E.w, 1.6, L / n + .02], i % 2 ? trim : wall, ry); }
    for (const s of [-1, 1]) for (const t of [0, 1]) { const x = E.a[0] + (E.b[0] - E.a[0]) * t + s * (E.w / 2 + .3) * Math.cos(ry), z = E.a[1] + (E.b[1] - E.a[1]) * t - s * (E.w / 2 + .3) * Math.sin(ry), y = t ? E.yb : E.ya; P('box', 'stone', [x, y + .2, z], [.7, 2.2, .7], wall); P('pyr', 'marble', [x, y + 1.3, z], [.8, .45, .8], trim); } }
  // 塔段底面：前兩段實心，後兩段以拱券跨在角墩之間
  const under = (k, u, len) => (k < 2 ? K.terrace - .1 : k === 2 ? (() => { const q = (u - len / 2) / (len / 2 - .12); return Math.abs(q) < 1 ? 5.6 + 3.6 * Math.sqrt(1 - q * q) : K.terrace - .1; })() : 11.6);
  KEEP_RUNS.forEach((s, k) => { const ux = (s.b[0] - s.a[0]) / s.len, uz = (s.b[1] - s.a[1]) / s.len, ry = Math.atan2(ux, uz), n = Math.round((s.yb - s.ya) / .235), d = s.len / n, side = [[0, 1], [1, 0], [0, -1], [-1, 0]][k];
    for (let i = 0; i < n; i++) { const u = (i + .5) * d, x = s.a[0] + ux * u, z = s.a[1] + uz * u, y = s.ya + (s.yb - s.ya) * (i + 1) / n - .06, lo = Math.min(y - .5, under(k, u, s.len));
      P('box', 'stone', [x, (y + lo) / 2, z], [W, y - lo, d + .015], wall, ry); P('box', 'marble', [x - ux * d * .42, y - .02, z - uz * d * .42], [W - .1, .06, .09], trim, ry);
      const ox = side[0] * (W / 2 - .14), oz = side[1] * (W / 2 - .14), mer = i % 3 !== 1; P('box', 'stone', [x + ox, y + (mer ? .52 : .3), z + oz], [.32, mer ? 1.24 : .8, d + .015], mer ? wall : base, ry); } });
  KEEP_LANDINGS.forEach((l, i) => { const cx = (l.x0 + l.x1) / 2, cz = (l.z0 + l.z1) / 2, w = l.x1 - l.x0, d = l.z1 - l.z0, lo = i === 3 ? 11.6 : K.terrace - .1;
    P('box', 'stone', [cx, (l.y + lo) / 2 - .03, cz], [w, l.y - lo - .06, d], wall); P('box', 'marble', [cx, l.y - .06, cz], [w + .12, .12, d + .12], trim);
    if (i < 3) { const sx = Math.sign(cx), sz = Math.sign(cz); // 角墩收分與外角護牆
      P('box', 'stone', [cx + sx * .15, (K.terrace + l.y * .42) / 2, cz + sz * .15], [w + .5, l.y * .42 - K.terrace, d + .5], base); P('box', 'marble', [cx + sx * .15, l.y * .42, cz + sz * .15], [w + .6, .2, d + .6], trim);
      P('box', 'stone', [sx * (K.outer - .16), l.y + .45, cz], [.32, 1.05, d], wall); P('box', 'stone', [cx, l.y + .45, sz * (K.outer - .16)], [w, 1.05, .32], wall);
      for (const [x, z] of [[sx * (K.outer - .16), sz * (K.outer - .16)]]) { P('box', 'stone', [x, l.y + .7, z], [.6, 1.6, .6], wall); P('pyr', 'marble', [x, l.y + 1.5, z], [.7, .5, .7], trim); P('ball', 'lamp', [x, l.y + 2.05, z], [.16, .22, .16]); } }
    else { P('box', 'stone', [-K.outer + .16, l.y + .45, cz], [.32, 1.05, d], wall); P('box', 'stone', [cx, l.y + .45, l.z1 - .16], [w - .7, 1.05, .32], wall); for (const z of [l.z0 + .3, l.z1 - .3]) P('cone', 'stone', [-K.inner - 1.2, 11.6, z], [.9, -2.4, .5], base); } });
  // 塔頂：燈樓居中，四周留 1.6 m 走道
  P('box', 'stone', [0, K.roof - .06, 0], [K.hw * 2 + .9, .14, K.hw * 2 + .9], 0xbdb7a8); P('drum', 'stone', [0, K.roof, 0], [K.lantern, 3.1, K.lantern], wall); P('drum', 'marble', [0, K.roof + 3.1, 0], [K.lantern + .22, .22, K.lantern + .22], trim); P('cone', 'slate', [0, K.roof + 3.3, 0], [K.lantern + .3, 4.2, K.lantern + .3], F.slate);
  P('lancet', 'wood', [0, K.roof, K.lantern + .02], [.9, 1.9, 1], F.oak); for (let i = 1; i < (eco ? 3 : 6); i++) { const a = i / (eco ? 3 : 6) * Math.PI * 2; P('lancet', 'lamp', [Math.sin(a) * (K.lantern + .02), K.roof + 1.1, Math.cos(a) * (K.lantern + .02)], [.4, 1.3, 1], undefined, a); }
  // 黃銅望遠鏡：對著港口
  P('cyl', 'iron', [1.5, K.roof, 2.1], [.05, 1.15, .05], F.iron); P('cyl', 'gold', [1.5, K.roof + 1.2, 1.75], [.1, .95, .1], 0xc9a05a, 0, Math.PI / 2 - .12, 0);
}
