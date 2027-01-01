// volupta-palazzi.js — 沃爾普塔的貴族府邸與賭場外觀。沿用原本的房屋位置與占地（碰撞不變），只換立面。
// 語彙：粗石基座、山花窗、鵝胸陽台、角隅石、屋頂欄杆與石甕；約三分之一加西西里巴洛克的渦卷山牆與石雕托座。
// 與另外兩城分開：白大理石＋香檳金、平屋頂欄杆天際線；不用粉彩、不用曼薩爾屋頂、不用垛口。
import { createStyleKit } from './style-kit.js';
import { VOLUPTA } from './volupta-piazza.js';

const rngOf = (x, z) => { let s = Math.abs(Math.sin(x * 12.9898 + z * 78.233) * 43758.5453) % 1; return () => (s = (s * 9301 + .49297) % 1); };
const WALLS = [0xf4f0e6, 0xefe8d8, 0xf6f3ec, 0xeae2d0], AWN = [0x24232a, 0x7a1f2b, 0xc9a562]; // 雨棚：黑、酒紅、古金（點綴色，建物不動）
export const FAMILY = { nachtoy: { name_zh: '那庫特伊', dark: 0x1f3a34, light: 0x3f7a66 }, corloy: { name_zh: '柯爾羅伊', dark: 0x6a1620, light: 0xb0404a } }; // 旗色為本層設計，非原作設定

/** 一棟府邸。b：{x,y,z,w,d,h,rot}；grade 0–1 決定裝飾密度。 */
export function putPalazzo(K, b0, { eco = false, sicilian = false, dome = false, wall = null, seed = 0, wing = false } = {}) {
  const b = { x: b0.x, y: b0.y || 0, z: b0.z, ry: b0.rot ?? b0.ry ?? 0 }, R = rngOf(b0.x + seed, b0.z), { w, d } = b0, floors = b0.h > 9 ? 3 : 2, H = Math.max(b0.h, floors * 3) + .8, W = wall ?? WALLS[Math.floor(R() * WALLS.length)], base = Math.min(3, H * .42), fh = (H - base) / (floors - 1), V = VOLUPTA;
  const Q = (sh, m, off, size, c, ...r) => K.put(sh, m, b, off, size, c, ...r);
  Q('box', 'stucco', [0, H / 2 - .2, 0], [w, H + .4, d], W);
  for (let i = 0; i < 4; i++) Q('box', 'marble', [0, .36 + i * base / 4, 0], [w + .22, base / 4 - .1, d + .22], i ? V.ivory : 0xcfc8ba); // 粗石基座：橫縫
  Q('box', 'marble', [0, base + .06, 0], [w + .42, .26, d + .42], V.marble); Q('box', 'gold', [0, base - .14, 0], [w + .26, .08, d + .26], V.gold);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) for (let i = 0; i * .72 < H - base - .5; i++) Q('box', 'marble', [sx * (w / 2 - .22 + (i % 2) * .06), base + .5 + i * .72, sz * (d / 2 - .22 + (i % 2) * .06)], [.6, .56, .6], V.marble); // 角隅石
  Q('box', 'marble', [0, H - .06, 0], [w + .5, .36, d + .5], V.ivory); Q('box', 'marble', [0, H + .22, 0], [w + 1, .22, d + 1], V.marble); Q('box', 'gold', [0, H + .06, 0], [w + .56, .07, d + .56], V.gold);
  const n = Math.max(2, Math.min(4, Math.round(w / 2.2))), mid = n % 2 ? (n - 1) / 2 : -1;
  for (const side of eco ? [1] : [1, -1]) { const z = side * d / 2, r = side < 0 ? Math.PI : 0, F = { ...b, ...(() => { const p = K.at(b, 0, 0, z); return { x: p[0], y: p[1], z: p[2] }; })(), ry: b.ry + r }, P = (sh, m, off, size, c, ...q) => K.put(sh, m, F, off, size, c, ...q);
    for (let i = 0; i < n; i++) { const x = ((i + .5) / n - .5) * w * .94;
      if (!(side > 0 && Math.abs(x) < 1.2)) { P('roundPane', 'glass', [x, .9, .14], [.86, 1.5, 1], 0x3d5866); P('arch', 'marble', [x, 1.95, .16], [.6, .6, .2], V.marble); P('box', 'iron', [x, 1.5, .2], [.04, 1.2, .03], 0x3a3630); P('box', 'iron', [x, 1.5, .2], [.84, .04, .03], 0x3a3630); }
      for (let f = 1; f < floors; f++) { const y = base + (f - 1) * fh + fh * .5, hh = Math.min(1.9, fh * .56);
        P('box', 'marble', [x, y, .05], [1.24, hh + .3, .2], V.marble); P('pane', 'glass', [x, y, .165], [.86, hh, 1], R() < .25 ? 0xffdf9e : 0x52707e); P('box', 'stucco', [x, y, .18], [.05, hh, .04], 0xf4f0e6); P('box', 'stucco', [x, y + hh * .18, .18], [.86, .05, .04], 0xf4f0e6);
        P((i + f) % 2 ? 'gable' : 'segment', 'marble', [x, y + hh / 2 + .16, .16], (i + f) % 2 ? [1.5, .42, .34] : [.75, 1, .34], V.marble); P('box', 'marble', [x, y - hh / 2 - .18, .18], [1.4, .14, .4], V.marble);
        if (f === 1 && (i === mid || (mid < 0 && !eco && R() < .55) || R() < .3)) { P('box', 'marble', [x, y - hh / 2 - .3, .5], [1.7, .16, 1.1], V.marble); P('bombe', 'iron', [x, y - hh / 2 - .22, .82], [1.62, .95, 1], V.goldDeep); for (const s of [-.6, .6]) P('volute', 'marble', [x + s, y - hh / 2 - 1.05, .5], [.2, .75, .2], V.ivory); if (R() < .6) P('leaf', 'leaf', [x + .4, y - hh / 2 + .02, .95], [.34, .26, .24], [0xb83a5e, 0x6f8f4e, 0xd96a8a][Math.floor(R() * 3)]); } } }
    if (side > 0) { P('box', 'marble', [0, 1.35, .22], [2.1, 2.7, .3], V.marble); P('roundPane', 'stucco', [0, .1, .39], [1.24, 2.4, 1], 0x3b2c22); P('arch', 'gold', [0, 1.78, .4], [.76, .9, .14], V.gold); for (const s of [-1, 1]) P('column', 'marble', [s * 1.2, .1, .62], [.36, 2.75, .36], 0xffffff); P('box', 'marble', [0, 2.96, .55], [3, .26, 1], V.marble); P('broken', 'gold', [0, 3.05, .75], [1.1, .8, .3], V.gold); P('box', 'marble', [0, .08, 1.1], [2.8, .16, 1.2], V.ivory); }
    else P('box', 'stucco', [0, 1.1, .16], [1.1, 2.1, .12], 0x4a3a2c);
  }
  if (eco) for (let i = 0; i < n; i++) for (let f = 0; f < floors; f++) { const x = ((i + .5) / n - .5) * w * .94, y = f ? base + (f - 1) * fh + fh * .5 : base * .5, hh = Math.min(1.9, fh * .56) * (f ? 1 : .7); Q('box', 'marble', [x, y, -d / 2 - .06], [1.2, hh + .3, .24], V.marble); Q('pane', 'glass', [x, y, -d / 2 - .2], [.86, hh, 1], 0x52707e, Math.PI); } // 背面臨海或臨巷：省電檔只留窗與窗框
  // 屋頂：欄杆＋石甕；西西里款正面加渦卷山牆
  const top = H + .33, k = (x, z) => K.at(b, x * w / 2, top, z * d / 2), rail = { h: .8, gap: eco ? 2.2 : .7, lo: true, pier: 3.4, color: V.marble, r: .24, urn: eco ? null : 2, urnColor: V.marble };
  for (const [p, q] of [[[-1, 1], [1, 1]], [[1, -1], [-1, -1]], [[-1, -1], [-1, 1]], [[1, 1], [1, -1]]]) { if (eco && !(p[1] === 1 && q[1] === 1)) continue; if (sicilian && p[1] === 1 && q[1] === 1) continue; K.balustrade('marble', k(...p), k(...q), rail); } // eco 屋頂欄杆只留正面
  if (sicilian) { const z = d / 2 - .1; Q('box', 'stucco', [0, top + .9, z], [w * .5, 1.8, .5], W); for (const s of [-1, 1]) { Q('volute', 'marble', [s * (w * .25 + .75), top, z], [-s * 1.7, 1.7, .42], V.marble); Q('urn', 'marble', [s * (w / 2 - .3), top, z], [.8, 1.2, .8], 0xffffff); } Q('box', 'marble', [0, top + 1.86, z], [w * .54, .2, .7], V.marble); Q('segment', 'marble', [0, top + 1.94, z], [w * .27, 2, .5], V.marble); Q('rocaille', 'gold', [0, top + .75, z + .3], [w * .16, .9, .3], V.gold); if (!eco) Q('statue', 'marble', [0, top + 2.6, z], [1.9, 1.9, 1.9], 0xffffff); for (let i = 0; i < 3; i++) Q('shell', 'marble', [(i - 1) * w * .3, base - .5, d / 2 + .2], [.32, .32, .4], 0xffffff); }
  if (dome) { const r = Math.min(w, d) * .3; Q('drum', 'marble', [0, top - .1, -d * .08], [r * 1.06, 1.1, r * 1.06], V.marble); Q('dome', 'stucco', [0, top + 1, -d * .08], [r, r, r], V.marble); Q('ribs', 'gold', [0, top + 1, -d * .08], [r, r, r], V.gold); Q('finial', 'gold', [0, top + 1 + r * .96, -d * .08], [.8, 1.2, .8], V.gold); }
  else if (!wing) { Q('box', 'stucco', [w * .18, top + .55, -d * .16], [w * .42, 1.3, d * .4], W); Q('pyr', 'stucco', [w * .18, top + 1.2, -d * .16], [w * .5, .7, d * .5], V.terracotta); }
  if (!eco && R() < .45) K.put('drape', 'cloth', b, [w * .3, 3.0, d / 2 + 1.05], [1.5, .95, 1.4], AWN[Math.floor(R() * 3)], 0, -.55); // 偏移/傾角加大，棚面不切立面柱列
  return { H, top };
}

export function buildPalazzi(THREE, scene, M, houses, { eco = false } = {}) {
  const group = new THREE.Group(); group.name = 'volupta-palazzi'; scene.add(group);
  const K = createStyleKit(THREE, group, M, { eco });
  houses.forEach((h, i) => putPalazzo(K, h, { eco, sicilian: i % 3 === 1, dome: i % 7 === 3 }));
  K.flush({ reach: 80, far: 90, bake: true, noShadow: ['pane', 'roundPane', 'baluster', 'balusterLo', 'bombe', 'swag', 'drape', 'gable', 'segment', 'shell', 'urn', 'volute', 'arch', 'broken', 'rocaille', 'finial', 'leaf', 'ribs', 'column'] });
  return group;
}

/** 賭場外觀加裝：保留八角主體與白大理石圓頂地標，加金肋、巨柱門廊、破山花、立像。c 為賭場群組原點 (0,4,-78)。 */
export function dressCasino(THREE, scene, M, { eco = false } = {}) {
  const group = new THREE.Group(); group.name = 'casino-dress'; scene.add(group);
  const K = createStyleKit(THREE, group, M, { eco }), V = VOLUPTA, b = { x: 0, y: 4, z: -78, ry: 0 }, TAU = Math.PI * 2;
  K.put('ribs', 'gold', b, [0, 11.9, 0], [8.56, 8.56, 8.56], V.gold); K.put('ring', 'gold', b, [0, 12.1, 0], [8.7, 3, 8.7], V.gold); K.put('drum', 'marble', b, [0, 11.8, 0], [9.6, .5, 9.6], V.marble);
  for (let i = 0; i < 8; i++) { const a = i / 8 * TAU, p = { x: Math.sin(a) * 11.7, y: 4, z: -78 + Math.cos(a) * 11.7, ry: a }; if (i) { K.put('box', 'marble', p, [0, 1.6, 0], [1.5, 2.2, 1.2], V.ivory); K.put('column', 'marble', p, [0, 2.6, .1], [1.2, 8.4, 1.2], V.marble); K.put('column', 'gold', p, [0, 10.1, .1], [1.24, .9, 1.24], V.gold); } if (!eco) K.put('statue', 'marble', { ...p, y: 15.9 }, [0, 0, -.6], [2.6, 2.8, 2.6], 0xffffff);
    const q = (i + .5) / 8 * TAU, w = { x: Math.sin(q) * 10.7, y: 4, z: -78 + Math.cos(q) * 10.7, ry: q }; K.put('broken', 'gold', w, [0, 9.7, .5], [1.5, 1.2, .3], V.gold); K.put('box', 'marble', w, [0, 5.4, .5], [2.3, .24, .6], V.marble); K.put('bombe', 'iron', w, [0, 5.5, .8], [2.2, 1, 1], V.goldDeep); K.put('swag', 'gold', w, [0, 11.2, .7], [2.6, 1, .5], V.gold); }
  // 南面門廊：三角山花＋渦卷＋金貝
  K.put('box', 'marble', b, [0, 9.9, 12.2], [16.6, 1.2, 2.6], V.marble); K.put('box', 'gold', b, [0, 9.9, 13.52], [15.4, .34, .08], V.gold); K.put('box', 'marble', b, [0, 10.6, 12.2], [17.4, .3, 3.2], 0xffffff); K.put('gable', 'marble', b, [0, 10.7, 12.2], [17, 3.1, 2.4], V.marble); K.put('rocaille', 'gold', b, [0, 11.4, 13.6], [2.4, 1.6, .5], V.gold); for (const x of eco ? [0] : [-8.2, 0, 8.2]) K.put('statue', 'gold', b, [x, x ? 10.7 : 13.7, 12.4], [2.5, 2.7, 2.5], V.gold);
  for (const x of [-7.8, -5.2, -2.6, 2.6, 5.2, 7.8]) { K.put('column', 'marble', b, [x, 1.15, 12.6], [1.06, 8.2, 1.06], 0xffffff); K.put('column', 'gold', b, [x, 8.6, 12.6], [1.1, .76, 1.1], V.gold); }
  // 雙尖塔加金環；高台四緣大理石欄杆與石甕（南面樓梯口留空）
  for (const s of [-1, 1]) { for (const y of [3, 6.6, 9.9]) K.put('ring', 'gold', b, [s * 10.5, y, 0], [1.98, 1.8, 1.98], V.gold); K.put('volute', 'marble', b, [s * 6.4, 0, 13.4], [-s * 3, 3.4, .8], V.marble); }
  const y = 4.03, rail = { h: 1, gap: eco ? 2.2 : .52, pier: 4.6, color: V.marble, urn: eco ? null : 1, urnColor: 0xffffff }; for (const s of [-1, 1]) { K.balustrade('marble', [s * 14.8, y, -64.3], [s * 3.8, y, -64.3], rail); K.balustrade('marble', [s * 14.8, y, -91.6], [s * 14.8, y, -64.3], { ...rail, urn: 2, lo: true }); }
  for (let i = 0; i < 9; i++) for (const s of [-1, 1]) { const x = s * (5.6 + i * 1.05); if (i % 3 === 0) { K.put('roundPane', 'glass', b, [x + s * .3, -3.4, 14.04], [1.3, 2.6, 1], 0x33505c); K.put('arch', 'gold', b, [x + s * .3, -1.6, 14.1], [.85, .8, .16], V.gold); } }
  K.flush({ reach: 80, bake: true, noShadow: ['pane', 'roundPane', 'baluster', 'bombe', 'swag', 'shell', 'ribs', 'ring', 'rocaille', 'arch'] });
  return group;
}
