// megastructure.js — 萊克西奧行政巨構：連接傳送門城區與山城主堡的三級白石台地。
// 垂直分層：集會台（15 m）→ 行政台（29 m）→ 觀景台與圓廳（43 m）→ 切崖石階（57 m）。
// 單一白石骨架，量體靠柱列、巨拱與陰影分層；朝北掛萊克西奧玫瑰旗、朝南掛山城暗紅旗，兩城在此對望。
// 台面與階梯尺寸全部讀 mega-data.js；本檔只負責造型。形狀與比例為本層自訂。
import { createStyleKit, masonryMaterial, marbleMaterial } from './style-kit.js';
import { MEGA, MEGA_DECKS, MEGA_FLIGHTS, MEGA_ROTUNDA, MEGA_LIFTS, MEGA_PYLONS } from './mega-data.js';

export function buildMegastructure(THREE, scene, world, { eco = false } = {}) {
  const group = new THREE.Group(); group.name = 'lectio-megastructure'; scene.add(group);
  const S = (o) => new THREE.MeshStandardMaterial(o), TAU = Math.PI * 2, X = MEGA.x;
  const M = { stone: masonryMaterial(THREE, { course: 1.1, len: 2.4, contrast: .08, joint: .26, pit: .08 }), marble: marbleMaterial(THREE, { color: 0xffffff, vein: 0xb9b2a4, amount: .22, roughness: .55 }), dark: S({ color: 0xffffff, roughness: .75 }), glass: S({ color: 0xffffff, roughness: .2, metalness: .2 }), gold: S({ color: 0xffffff, roughness: .34, metalness: .5 }), cloth: S({ color: 0xffffff, roughness: .9, side: THREE.DoubleSide }), iron: S({ color: 0xffffff, roughness: .45, metalness: .55, side: THREE.DoubleSide }), leaf: S({ color: 0xffffff, roughness: .95, flatShading: true }), water: S({ color: 0x6fb9c4, roughness: .08, metalness: .1 }), lamp: S({ color: 0xffe9c4, emissive: 0xffc070, emissiveIntensity: 1.1 }) };
  const K = createStyleKit(THREE, group, M, { eco }), O = { x: 0, y: 0, z: 0, ry: 0 }, W = 0xf1ece0, W2 = 0xe4ddcc, BASE = 0xd2cab8, TRIM = 0xfaf7ef, GOLD = 0xd9bd84, SHADE = 0x5e6670, GLASS = 0x6f8c99, ROSE = 0xd98a98, CRIM = 0x7a1f2b;
  const box = (m, x, y, z, sx, sy, sz, c, ...r) => K.put('box', m, O, [x, y, z], [sx, sy, sz], c, ...r);
  const slab = (d, lo, c = W) => box('stone', (d.x0 + d.x1) / 2, (d.y + lo) / 2 - .05, (d.z0 + d.z1) / 2, d.x1 - d.x0, d.y - lo - .1, d.z1 - d.z0, c);
  const D = Object.fromEntries(MEGA_DECKS.map((d) => [d.id, d])), F = Object.fromEntries(MEGA_FLIGHTS.map((f) => [f.id, f]));

  // ── 量體：三級台體，越高越窄；每級有基座線腳、簷口與鋪面 ──
  slab(D.forecourt, 6.4, BASE); slab(D.assembly, 5, W); slab(D.office, MEGA.yA - .2, W); slab(D.lookout, MEGA.yB - .2, W); box('stone', X, MEGA.yB + 7, -15, 30, 13.9, 6, W);
  for (const id of ['landW', 'landE']) slab(D[id], 5, W);
  const course = (d, lo) => { const w = d.x1 - d.x0, l = d.z1 - d.z0, cx = (d.x0 + d.x1) / 2, cz = (d.z0 + d.z1) / 2; box('marble', cx, d.y - .28, cz, w + .9, .34, l + .9, TRIM); box('stone', cx, d.y - .66, cz, w + .5, .42, l + .5, W2); box('gold', cx, d.y - .47, cz, w + .62, .06, l + .62, GOLD); box('stone', cx, lo + .9, cz, w + .7, 1.8, l + .7, BASE); box('marble', cx, lo + 1.86, cz, w + .9, .16, l + .9, TRIM); };
  course({ ...D.assembly, z0: D.assembly.z0 + .4 }, MEGA.y0 - .4); course(D.office, MEGA.yA); course(D.lookout, MEGA.yB); course(D.gallery, MEGA.yB);
  const pave = (d, c1, c2, n) => { const w = d.x1 - d.x0, l = d.z1 - d.z0; box('marble', (d.x0 + d.x1) / 2, d.y - .06, (d.z0 + d.z1) / 2, w, .12, l, c1); for (let i = 1; i < n; i++) box('marble', d.x0 + w * i / n, d.y + .004, (d.z0 + d.z1) / 2, .22, .02, l - .8, c2); const m = Math.max(2, Math.round(l / (w / n))); for (let i = 1; i < m; i++) box('marble', (d.x0 + d.x1) / 2, d.y + .004, d.z0 + l * i / m, w - .8, .02, .22, c2); };
  pave(D.forecourt, 0xeae4d6, 0xc8b99a, 6); pave({ ...D.assembly, z1: -50 }, 0xf2ede2, 0xc8b99a, 7); pave({ ...D.office, z1: -36 }, 0xf2ede2, 0xc8b99a, 6); pave(D.lookout, 0xf2ede2, 0xc8b99a, 4); pave(D.gallery, 0xf2ede2, 0xc8b99a, 6); for (const q of [-1, 1]) box('marble', X + q * 22, MEGA.yA - .06, -68.5, 4, .12, 5, 0xeae4d6);

  // ── 爬升段：石階一階一塊；坡道為斜板加防滑橫條 ──
  for (const f of MEGA_FLIGHTS) { const w = f.x1 - f.x0, cx = (f.x0 + f.x1) / 2, L = f.z1 - f.z0, H = f.yb - f.ya, n = Math.round(H / (eco ? .3 : .24)), lo = f.id === 'grand' ? 6.4 : f.id.endsWith('1') ? 5 : f.ya - (f.id === 'rim' ? 2.4 : .2), ang = Math.atan2(H, L);
    if (f.kind === 'stair') for (let i = 0; i < n; i++) { const y = f.ya + H * (i + 1) / n - .05, z = f.z0 + (i + .5) * L / n, b = f.id === 'rim' ? y - 3 : lo; box('stone', cx, (y + b) / 2, z, w, y - b, L / n + .01, i % 2 ? W : W2); box('marble', cx, y - .02, z - L / n * .4, w - .1, .06, L / n * .24, TRIM); }
    else { const m = eco ? 10 : 18; for (let i = 0; i < m; i++) { const y = f.ya + H * i / m, z = f.z0 + (i + .5) * L / m; box('stone', cx, (y + lo) / 2, z, w, y - lo, L / m + .01, W); } box('marble', cx, (f.ya + f.yb) / 2 - .11, (f.z0 + f.z1) / 2, w, .16, Math.hypot(L, H), 0xeae4d6, 0, -ang); for (let i = 1; i < L / 1.1; i++) box('marble', cx, f.ya + H * i * 1.1 / L - .02, f.z0 + i * 1.1, w - .5, .05, .12, 0xc8b99a, 0, -ang); } }

  // ── 欄杆：台緣一圈，樓梯口留空 ──
  const rail = { h: 1.02, gap: eco ? 1.5 : .8, lo: true, pier: 4.6, color: TRIM, r: .3 }, R = (a, b, o = {}) => K.balustrade('marble', a, b, { ...rail, ...o });
  { const A = D.assembly, B = D.office, y = A.y; for (const q of [-1, 1]) { const xs = (v) => X + q * v;
      R([xs(8.4), y, A.z0 + .3], [xs(19.8), y, A.z0 + .3], { urn: 2, urnColor: TRIM }); R([xs(19.8), y, A.z0 + .3], [xs(19.8), y, -71.2]); R([xs(19.8), y, -71.2], [xs(23.8), y, -71.2]); R([xs(23.8), y, -71.2], [xs(23.8), y, -66]); R([xs(19.8), y, -44], [xs(19.8), y, -22.2]);
      R([xs(23.8), y, -66], [xs(23.8), MEGA.yB, -44]); R([xs(20.2), y + 1, -64.4], [xs(20.2), MEGA.yB, -44]); R([xs(23.8), MEGA.yB, -44], [xs(23.8), MEGA.yB, -39.8]); R([xs(23.8), MEGA.yB, -39.8], [xs(15), MEGA.yB, -39.8]); R([xs(20), MEGA.yB, -43.8], [xs(15), MEGA.yB, -43.8]);
      R([xs(14.8), B.y, -45.2], [xs(14.8), B.y, -44]); R([xs(14.8), B.y, -39.6], [xs(14.8), B.y, -38]); R([xs(14.8), B.y, -38], [xs(14.8), MEGA.yC, -18]); R([xs(11.2), B.y + 1.4, -36], [xs(11.2), MEGA.yC, -18]); R([xs(10.8), MEGA.yC, -35.8], [xs(10.8), MEGA.yC, -18.2]); R([xs(14.8), MEGA.yC, -18], [xs(14.8), MEGA.yC, -12.2]); R([xs(14.8), MEGA.yC, -12.2], [xs(3.8), MEGA.yC, -12.2]);
      R([xs(8.3), MEGA.y0, -85], [xs(8.3), y, A.z0], { pier: 3.6 }); R([xs(17.8), MEGA.y0, -93.8], [xs(17.8), MEGA.y0, -74.4]); R([xs(17.8), MEGA.y0, -93.8], [xs(12), MEGA.y0, -93.8]); }
    R([X - 10, B.y, B.z0 + .3], [X + 10, B.y, B.z0 + .3], { urn: 2, urnColor: TRIM }); R([X - 10.8, MEGA.yC, -35.8], [X + 10.8, MEGA.yC, -35.8], { urn: 2, urnColor: TRIM }); }

  // ── 立面：北面三級 ──
  // 基座：大階梯兩側各兩孔巨拱
  const bay = (x, y, z, w, h, ry = 0, c = SHADE) => { const b = { x, y, z, ry }; K.put('roundPane', 'dark', b, [0, 0, .06], [w * .74, h * .9, 1], c); K.put('arcade', 'stone', b, [0, 0, .22], [w, h, .5], W2); K.put('arch', 'marble', b, [0, h * .58, .5], [w * .42, h * .36, .2], TRIM); K.put('box', 'marble', b, [0, h * .98, .5], [.5, .9, .34], TRIM); };
  for (const q of [-1, 1]) for (const v of [10.9, 16.7]) bay(X + q * v, MEGA.y0 + 1.4, MEGA.zFront - .1, 5.4, 4.9, Math.PI);
  // 行政台正面：巨柱門廊、山花、三座門、旗
  { const z = D.office.z0, y = MEGA.yA, h = MEGA.yB - y; for (let i = 0; i < 8; i++) { const v = (i - 3.5) * 2.7; K.put('box', 'marble', O, [X + v, y + .55, z - 2.1], [1.7, 1.1, 1.7], W2); K.put('column', 'marble', O, [X + v, y + 1.1, z - 2.1], [1.55, 9.3, 1.55], TRIM); }
    box('stone', X, y + 11, z - 1.6, 21.6, 1.3, 3.6, W); box('marble', X, y + 11.8, z - 1.6, 22.4, .34, 4.2, TRIM); box('gold', X, y + 11.4, z - 3.44, 20.6, .3, .08, GOLD); K.put('gable', 'stone', O, [X, y + 11.95, z - 1.6], [22, 3.4, 3.4], W); K.put('gable', 'dark', O, [X, y + 12.35, z - 3.34], [17, 2.3, .1], 0xcfc6b2); K.put('ring', 'gold', O, [X, y + 13.3, z - 3.5], [.95, 1.4, .95], GOLD, 0, Math.PI / 2); K.put('ball', 'gold', O, [X, y + 13.3, z - 3.5], [.42, .42, .2], GOLD); for (let i = 0; i < 12; i++) { const a = i / 12 * TAU; box('gold', X + Math.cos(a) * 1.3, y + 13.3 + Math.sin(a) * 1.3, z - 3.48, .5, .08, .08, GOLD, 0, 0, a); } // 日輪：本層公務紋章
    for (const v of [-6.75, 0, 6.75]) { const big = v ? 0 : 1; K.put('roundPane', 'glass', O, [X + v, y + .1, z - .3], [big ? 3.6 : 2.6, big ? 8 : 6.4, 1], 0x4d6470, Math.PI); K.put('arch', 'marble', O, [X + v, y + (big ? 5.7 : 4.55), z - .34], [big ? 2.1 : 1.55, big ? 2.7 : 2.2, .3], TRIM); for (const s of [-1, 1]) box('marble', X + v + s * (big ? 1.95 : 1.44), y + (big ? 2.9 : 2.3), z - .34, .34, big ? 5.8 : 4.6, .3, TRIM); box('gold', X + v, y + (big ? 5.6 : 4.5), z - .36, big ? 3.5 : 2.5, .1, .1, GOLD); for (const s of [-.5, 0, .5]) box('gold', X + v + s, y + 2.4, z - .34, .06, 4.4, .06, GOLD); }
    for (const q of [-1, 1]) { K.put('drape', 'cloth', O, [X + q * 3.4, y + 10.2, z - .5], [1.5, 7, 1.2], ROSE, Math.PI); K.put('shell', 'gold', O, [X + q * 3.4, y + 7.2, z - .72], [.5, .55, .3], GOLD, Math.PI); } void h; }
  // 觀景台正面：兩層連拱
  for (let i = 0; i < 5; i++) for (const r of [0, 1]) { const v = (i - 2) * 4.1; if (i === 2 && !r) { bay(X, MEGA.yB + .2, -36, 4, 6.4, Math.PI, 0x3d4a52); continue; } bay(X + v, MEGA.yB + 1.9 + r * 6, -36, 3.9, r ? 5 : 5.4, Math.PI, r ? GLASS : SHADE); }
  // 側面：台基三孔巨拱（視覺上像高架橋的橋腳），上兩級柱列窗
  for (const q of [-1, 1]) { const ry = q * Math.PI / 2; for (const z of [-39, -28.4]) bay(X + q * 20.1, MEGA.y0 - .4, z, 9.4, 13.6, ry, 0x4d565e);
    for (let i = 0; i < 4; i++) bay(X + q * 15.1, MEGA.yA + 1.9, -36.4 + i * 6.2, 5, 9.6, ry, i % 2 ? GLASS : SHADE); for (let i = 0; i < 3; i++) bay(X + q * 11.1, MEGA.yB + 7.8, -33 + i * 5, 4, 5, ry, GLASS);
    for (let i = 0; i < 7; i++) { const z = -64 + i * 3.2, top = MEGA.yA + (z + 66) / 22 * 14 - 1.6; if (top > 11) bay(X + q * 24.05, MEGA.y0 - .3, z, 3, Math.min(9.5 + i * 1.6, top - MEGA.y0), ry, SHADE); } }
  // 橋形平台：拱托在集會台上方，人可以從底下穿過
  for (const id of ['bridgeW', 'bridgeE']) { const d = D[id], cx = (d.x0 + d.x1) / 2; box('stone', cx, d.y - .55, (d.z0 + d.z1) / 2, 9, 1.05, 4.4, W); box('marble', cx, d.y - .05, (d.z0 + d.z1) / 2, 9.3, .1, 4.6, TRIM); const q = Math.sign(cx - X); for (const z of [d.z0 + .3, d.z1 - .3]) K.put('arch', 'stone', O, [X + q * 17.6, d.y - 3.9, z], [2.9, 3.2, .6], W2); box('stone', X + q * 22, (MEGA.yA + d.y) / 2 - 5.4, -41.8, 4, 24.4, 4.4, W); }

  // ── 塔柱：行政台前角兩座方塔；基座兩座巨像 ──
  for (const [x, z, h, y] of MEGA_PYLONS.slice(0, 2)) { const q = Math.sign(x - X), H = 21; box('stone', x, y + H / 2, z, h * 2, H, h * 2, W); box('stone', x, y + .9, z, h * 2 + .5, 1.8, h * 2 + .5, BASE); for (const [v, e] of [[7, .3], [14, .3], [H, .9]]) box('marble', x, y + v, z, h * 2 + e, .34, h * 2 + e, TRIM); for (const a of [0, 1, 2, 3]) { const b = { x, y, z, ry: a * Math.PI / 2 }; for (const [v, k] of [[2.2, 3.4], [8, 4.4], [15, 4.6]]) { K.put('roundPane', v > 14 ? 'dark' : 'glass', b, [0, v, h + .04], [1.7, k, 1], v > 14 ? 0x39434a : GLASS); K.put('arch', 'marble', b, [0, v + k * .7, h + .08], [1.02, k * .34, .2], TRIM); } }
    box('stone', x, y + H + .9, z, h * 1.5, 1.7, h * 1.5, W2); K.put('pyr', 'marble', O, [x, y + H + 1.7, z], [h * 1.9, 5.2, h * 1.9], TRIM); K.put('ball', 'gold', O, [x, y + H + 7, z], [.4, .5, .4], GOLD); K.put('ball', 'lamp', O, [x, y + H + .9, z - h * .8], [.3, .4, .3]); void q; }
  for (const [x, z, h, y] of MEGA_PYLONS.slice(2)) { const q = Math.sign(x - X); box('stone', x, y + 1.3, z, h * 2, 2.6, h * 2, BASE); box('marble', x, y + 2.66, z, h * 2 + .3, .24, h * 2 + .3, TRIM); K.put('statue', 'marble', O, [x, y + 2.8, z], [6.4, 6.6, 6.4], TRIM, Math.PI - q * .3); K.put('ring', 'gold', O, [x, y + 9.1, z + .2], [.8, 1, .8], GOLD, 0, Math.PI / 2); }

  // ── 觀景台圓廳：全構最高點，十六柱、兩層鼓座、肋穹頂、天光亭 ──
  { const { x, z, r } = MEGA_ROTUNDA, b = { x, y: MEGA.yC, z, ry: 0 }, P = (sh, m, off, size, c, ...q) => K.put(sh, m, b, off, size, c, ...q), n = eco ? 12 : 16;
    P('drum', 'marble', [0, 0, 0], [r + .35, .7, r + .35], W2); P('drum', 'stone', [0, .7, 0], [r - 1.3, 8.4, r - 1.3], W); for (let i = 0; i < n; i++) { const a = (i + .5) / n * TAU; P('column', 'marble', [Math.sin(a) * (r - .35), .7, Math.cos(a) * (r - .35)], [.85, 7.4, .85], TRIM); if (i % 2) P('roundPane', 'glass', [Math.sin(a) * (r - 1.27), 1, Math.cos(a) * (r - 1.27)], [1.3, 5, 1], 0x4d6470, a); }
    P('drum', 'stone', [0, 8.1, 0], [r + .1, 1, r + .1], W); P('drum', 'marble', [0, 9.1, 0], [r + .5, .3, r + .5], TRIM); P('ring', 'gold', [0, 8.7, 0], [r + .14, 1.4, r + .14], GOLD);
    P('drum', 'stone', [0, 9.4, 0], [r - .9, 3.6, r - .9], W); for (let i = 0; i < 12; i++) { const a = i / 12 * TAU; P('roundPane', 'glass', [Math.sin(a) * (r - .87), 10.1, Math.cos(a) * (r - .87)], [1.1, 2.3, 1], GLASS, a); } P('drum', 'marble', [0, 13, 0], [r - .5, .34, r - .5], TRIM);
    P('dome', 'marble', [0, 13.3, 0], [r - .8, r - .2, r - .8], 0xf6f2e8); P('ribs', 'gold', [0, 13.3, 0], [r - .8, r - .2, r - .8], GOLD); P('drum', 'marble', [0, 18.4, 0], [1.1, .3, 1.1], TRIM); for (let i = 0; i < 6; i++) { const a = i / 6 * TAU; P('column', 'marble', [Math.sin(a) * .8, 18.7, Math.cos(a) * .8], [.26, 1.8, .26], TRIM); } P('ball', 'lamp', [0, 19.5, 0], [.45, .6, .45]); P('dome', 'gold', [0, 20.4, 0], [1.05, .9, 1.05], GOLD); P('finial', 'gold', [0, 21.2, 0], [.8, 1.6, .8], GOLD); }

  // ── 切崖石階：兩側擋土墩一級一級往上，頂端兩座旗墩 ──
  { const f = F.rim, L = f.z1 - f.z0, n = 6; for (let i = 0; i < n; i++) { const z = f.z0 + (i + .5) * L / n, y = f.ya + (f.yb - f.ya) * (i + 1) / n; for (const q of [-1, 1]) { const g = Math.max(world.surfaceAt(X + q * 7.4, z), world.surfaceAt(X + q * 7.4, z + 1.4)), top = Math.max(y + .95, Math.min(g + .4, y + 5)); box('stone', X + q * 5.1, top / 2 + y / 2 - 3, z, 3.2, top - y + 6, L / n + .02, i % 2 ? W : W2); box('marble', X + q * 5.1, top + .08, z, 3.5, .18, L / n + .1, TRIM); if (i % 2) K.put('ball', 'lamp', O, [X + q * 3.7, top + .42, z], [.18, .26, .18]); } }
    for (const q of [-1, 1]) { const x = X + q * 5, z = f.z1 + .6, y = f.yb; box('stone', x, y + .6, z, 1.7, 4.4, 1.7, W); box('marble', x, y + 2.9, z, 2, .26, 2, TRIM); K.put('cyl', 'iron', O, [x, y + 3, z], [.07, 4.4, .07], 0x3b3f44); K.put('drape', 'cloth', O, [x + .8, y + 7.2, z], [1.5, 2.4, .5], CRIM); }
    for (const q of [-1, 1]) { K.put('drape', 'cloth', O, [X + q * 9, MEGA.yC + .2, -11.7], [1.6, 6, 1], CRIM); K.put('box', 'marble', O, [X + q * 9, MEGA.yC - 2, -11.55], [.24, 2, .08], 0xe8e2d2); K.put('box', 'marble', O, [X + q * 9, MEGA.yC - 1.6, -11.55], [1.1, .24, .08], 0xe8e2d2); } }

  // ── 集會台：日晷噴泉、環形石凳、栽植；基座廣場：旗列與燈 ──
  { const b = { x: X, y: MEGA.yA, z: -61.5, ry: 0 }, P = (sh, m, off, size, c, ...q) => K.put(sh, m, b, off, size, c, ...q); P('drum', 'marble', [0, 0, 0], [2.6, .55, 2.6], W2); P('drum', 'water', [0, .5, 0], [2.2, .08, 2.2]); P('taper', 'marble', [0, .3, 0], [.6, 1.3, .6], TRIM); P('pyr', 'stone', [0, 1.5, 0], [.95, 7.4, .95], TRIM); P('ball', 'gold', [0, 9, 0], [.34, .34, .34], GOLD); P('ring', 'gold', [0, 9, 0], [.75, 1, .75], GOLD, 0, .6);
    for (let i = 0; i < 12; i++) { const a = i / 12 * TAU; P('box', 'gold', [Math.sin(a) * 4.4, .03, Math.cos(a) * 4.4], [.26, .03, 1.3], GOLD, a); if (i % 3 !== 0) P('box', 'marble', [Math.sin(a) * 6.6, .24, Math.cos(a) * 6.6], [2.4, .48, .6], W2, a); }
    for (const q of [-1, 1]) for (const z of [-70.4, -53.6]) { box('marble', X + q * 16.4, MEGA.yA + .4, z, 2.6, .8, 2.6, W2); K.put('cypress', 'leaf', O, [X + q * 16.4, MEGA.yA + .8, z], [1.7, 5.4, 1.7], 0x4d6a42); }
    for (const q of [-1, 1]) for (let i = 0; i < 4; i++) { const x = X + q * 15.6, z = -92 + i * 4.4; K.put('cyl', 'iron', O, [x, MEGA.y0, z], [.08, 7.2, .08], 0x4a4f54); K.put('drape', 'cloth', O, [x - q * .85, MEGA.y0 + 7, z], [1.5, 3.4, .6], i % 2 ? 0xf0e3c4 : ROSE); K.put('ball', 'gold', O, [x, MEGA.y0 + 7.3, z], [.16, .16, .16], GOLD); box('marble', x, MEGA.y0 + .3, z, .8, .6, .8, W2); } }
  // ── 斜行升降梯：上下兩座青銅籠亭 ──
  for (const k of ['low', 'high']) { const l = MEGA_LIFTS[k], b = { x: l.x, y: l.y, z: l.z, ry: 0 }, P = (sh, m, off, size, c, ...q) => K.put(sh, m, b, off, size, c, ...q); P('drum', 'marble', [0, 0, 0], [1.3, .16, 1.3], W2); for (let i = 0; i < 8; i++) { const a = (i + .5) / 8 * TAU; P('cyl', 'iron', [Math.sin(a) * 1.15, .1, Math.cos(a) * 1.15], [.05, 2.6, .05], 0x6e7f6c); } P('ring', 'gold', [0, 1.2, 0], [1.15, 1, 1.15], GOLD); P('drum', 'iron', [0, 2.7, 0], [1.3, .14, 1.3], 0x6e7f6c); P('dome', 'iron', [0, 2.84, 0], [1.2, .8, 1.2], 0x6e7f6c); P('ball', 'lamp', [0, 2.4, 0], [.18, .18, .18]); }
  // 往南門的石鋪引道
  for (let i = 0; i < 6; i++) box('marble', 258.6 + i * 1.8, 8.12, -92.2 + Math.sin(i) * .1, 1.7, .2, 5.4, i % 2 ? 0xeae4d6 : 0xe0d8c6);
  K.flush({ reach: 90, ecoReach: 100, bake: true, noShadow: ['pane', 'roundPane', 'arch', 'ring', 'ball', 'balusterLo', 'baluster', 'shell', 'drape', 'finial', 'ribs'] });
  return { group, materials: M };
}
