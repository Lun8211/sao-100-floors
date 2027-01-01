// estates.js — 沃爾普塔東郊兩家族莊園（那庫特伊、柯爾羅伊）與可進入的地下酒窖。
// 莊園在商隊大道南側的河谷平地：柏樹甬道 → 門柱 → 前庭噴泉 → 主屋與兩翼 → 屋後葡萄園。整地見 map-sites.js 的 ESTATE_PADS。
// 酒窖是獨立室內場景（同賭場大廳做法），入口在那庫特伊莊園西翼。
import { ESTATE_PADS } from './map-sites.js';
import { createStyleKit } from './style-kit.js';
import { mergeSiblings } from './perf-batch.js';
import { VOLUPTA } from './volupta-piazza.js';
import { putPalazzo, FAMILY } from './volupta-palazzi.js';

const TAU = Math.PI * 2;
export const ESTATES = [{ id: 'nachtoy', ...FAMILY.nachtoy, x: ESTATE_PADS[0][0], z: ESTATE_PADS[0][1], y: ESTATE_PADS[0][6] }, { id: 'corloy', ...FAMILY.corloy, x: ESTATE_PADS[1][0], z: ESTATE_PADS[1][1], y: ESTATE_PADS[1][6] }];
const PARTS = [ // 本地座標：北（-z）為正面
  { k: 'main', x: 0, z: 5, w: 13, d: 7, h: 9.4, rot: Math.PI }, { k: 'west', x: -5.9, z: -4.4, w: 9, d: 4.2, h: 6.2, rot: Math.PI / 2 }, { k: 'east', x: 5.9, z: -4.4, w: 9, d: 4.2, h: 6.2, rot: -Math.PI / 2 },
];
const VINES = Array.from({ length: 7 }, (_, i) => ({ x: 0, z: 13.4 + i * 2.5, hw: 6.4 }));
export const ESTATE_COLLIDERS = ESTATES.flatMap((e) => [
  ...PARTS.map((p) => ({ x: e.x + p.x, z: e.z + p.z, hw: p.w / 2 + .25, hd: p.d / 2 + .25, ry: p.rot })), ...VINES.map((v) => ({ x: e.x, z: e.z + v.z, hw: v.hw, hd: .42, ry: 0 })),
  { x: e.x, z: e.z - 5.2, hw: 1.7, hd: 1.7, ry: 0 }, ...[-1, 1].flatMap((s) => [{ x: e.x + s * 2.6, z: e.z - 13.4, hw: .6, hd: .6, ry: 0 }, { x: e.x + s * 5.6, z: e.z - 13.4, hw: 2.4, hd: .25, ry: 0 }])]);

const A = ESTATES[0];
export const CELLAR = { x: A.x, y: -64, z: A.z, halfW: 4.7, halfL: 16.6, spawnZ: 12.6, exitZ: 15.2, door: [A.x - 2.3, A.z - 4.4], doorYaw: -Math.PI / 2,
  notes: [{ x: -2.2, z: 3, label: '查看酒桶封籤', text: '封籤寫著「今晚開桶：紅籠先出」。家族請客的酒，總比賽程牌早半天知道結果。' }, { x: 2.2, z: -4, label: '查看舊帳酒架', text: '架上每格都標著年份與押注金額。空格最多的那一年，正好是舊場停賽那年。' }, { x: 0, z: -11.6, label: '查看品酒桌', text: '兩只酒杯，一只綠寶石、一只深紅。兩家在地面上不說話，在地下倒是同桌。' }] };
const CASKS = [-1, 1].flatMap((s) => Array.from({ length: 9 }, (_, i) => ({ s, z: 9.6 - i * 2.5 }))).filter((c) => !(c.s > 0 && c.z < -1 && c.z > -8));
/** 酒窖碰撞（本地座標）：兩側酒桶與酒架成排，中央走道淨寬約 4 公尺。 */
export function cellarBlocked(lx, lz, pad = 0) {
  if (Math.abs(lz) > CELLAR.halfL - pad || Math.abs(lx) > CELLAR.halfW - pad) return true;
  if (Math.abs(lx) > 2.75 - pad && lz < 11.2 + pad && lz > -11.8 - pad) return true; // 酒桶列
  return Math.abs(lx) < 1.1 + pad && lz < -12.6 + pad && lz > -15 - pad; // 品酒桌
}

export function buildEstates(THREE, scene, M, world, { eco = false } = {}) {
  const group = new THREE.Group(); group.name = 'estates'; scene.add(group);
  const K = createStyleKit(THREE, group, M, { eco }), V = VOLUPTA;
  for (const e of ESTATES) { const b = { x: e.x, y: e.y, z: e.z, ry: 0 }, P = (sh, m, off, size, c, ...r) => K.put(sh, m, b, off, size, c, ...r);
    for (const p of PARTS) putPalazzo(K, { x: e.x + p.x, y: e.y, z: e.z + p.z, w: p.w, d: p.d, h: p.h, rot: p.rot }, { eco, sicilian: p.k === 'main', dome: false, wing: p.k !== 'main', wall: e.id === 'nachtoy' ? 0xf2eee4 : 0xf0e4d2, seed: 3 });
    P('drum', 'marble', [0, 12.2, 5.4], [2.3, 1.6, 2.3], V.marble); P('dome', 'stucco', [0, 13.8, 5.4], [2.2, 2.1, 2.2], e.light); P('ribs', 'gold', [0, 13.8, 5.4], [2.2, 2.1, 2.2], V.gold); P('finial', 'gold', [0, 15.8, 5.4], [.9, 1.5, .9], V.gold); // 望樓圓頂用家族色
    // 前庭：鋪石、噴泉、旗
    P('box', 'marble', [0, .03, -5], [7.2, .1, 15.5], V.ivory); P('box', 'gold', [0, .085, -5], [6.6, .02, .1], V.gold); P('box', 'marble', [0, .05, -15.4], [4.4, .1, 5], V.ivory);
    P('drum', 'marble', [0, 0, -5.2], [1.75, .62, 1.75], V.marble); P('drum', 'glass', [0, .5, -5.2], [1.5, .14, 1.5], 0x8fc7d4); P('taper', 'marble', [0, .5, -5.2], [.42, 1.1, .42], V.marble); P('cone', 'marble', [0, 2, -5.2], [1, -.45, 1], V.marble); P('statue', 'marble', [0, 1.95, -5.2], [1.7, 1.8, 1.7], 0xffffff);
    for (const s of [-1, 1]) { // 門柱、鐵柵、家族旗
      P('box', 'marble', [s * 2.6, 1.7, -13.4], [1.1, 3.4, 1.1], V.marble); P('box', 'gold', [s * 2.6, 3.1, -13.4], [1.2, .12, 1.2], V.gold); P('box', 'marble', [s * 2.6, 3.5, -13.4], [1.4, .24, 1.4], 0xffffff); P('urn', 'marble', [s * 2.6, 3.6, -13.4], [1.2, 1.5, 1.2], 0xffffff); P('rocaille', 'gold', [s * 2.6, 2.1, -14], [.42, .6, .3], V.gold);
      K.balustrade('marble', [b.x + s * 3.2, b.y, b.z - 13.4], [b.x + s * 8, b.y, b.z - 13.4], { h: 1.1, gap: .6, lo: true, pier: 2.4, color: V.marble, urn: 1, urnColor: V.marble });
      P('cyl', 'iron', [s * 3, 0, -10.6], [.07, 7, .07], V.goldDeep); P('drape', 'cloth', [s * 3, 6.7, -9.9], [1.3, 3.2, .6], e.dark, Math.PI / 2); P('box', 'gold', [s * 3, 6.75, -9.9], [.08, .1, 1.5], V.gold); P('shell', 'gold', [s * 3 + .06, 5.2, -9.9], [.34, .34, .3], V.gold, Math.PI / 2);
      for (let i = 0; i < 6; i++) { const z = -16.4 - i * 3.1, wy = world.surfaceAt(b.x + s * 3.4, b.z + z) - e.y; if (z + e.z < 1.5) continue; P('cypress', 'leaf', [s * 3.4, wy, z], [.85, 5.2 + (i % 2) * .7, .85], 0x3c5a38); } }
    // 屋後葡萄園：棚架、藤葉、果串
    for (const [i, v] of VINES.entries()) { const y = (x) => world.surfaceAt(b.x + x, b.z + v.z) - e.y; for (let k = 0; k <= 6; k++) { const x = -6.2 + k * 2.07; P('box', 'stucco', [x, y(x) + .8, v.z], [.09, 1.7, .09], 0x7a6248); } P('box', 'stucco', [0, y(0) + 1.5, v.z], [12.6, .05, .05], 0x7a6248); for (let k = 0; k < (eco ? 12 : 20); k++) { const x = -6.1 + 12.2 * (k + .5) / (eco ? 12 : 20), h = .95 + ((k * 7 + i * 3) % 5) * .1; P('leaf', 'leaf', [x, y(x) + h, v.z], [.52, .46, .34], [0x5c7a3a, 0x6b8a42, 0x4f6d36][(k + i) % 3]); if (k % 3 === 0) P('ball', 'stucco', [x + .2, y(x) + .66, v.z + .3], [.13, .22, .13], e.id === 'nachtoy' ? 0x5a2a5e : 0x8a2438); } } }
  // 那庫特伊西翼：酒窖門。拱門、斜坡木門板、酒桶與掛牌
  { const b = { x: A.x - 3.7, y: A.y, z: A.z - 4.4, ry: Math.PI / 2 }, P = (sh, m, off, size, c, ...r) => K.put(sh, m, b, off, size, c, ...r); P('box', 'stucco', [0, 1.05, .32], [1.5, 2.1, .12], 0x4a2f1e); for (const y of [.5, 1.1, 1.7]) P('box', 'iron', [0, y, .4], [1.5, .1, .06], 0x2f2a28); P('box', 'gold', [0, 2.55, .75], [1.7, .5, .1], V.gold); P('leaf', 'stucco', [0, 2.55, .82], [.16, .2, .06], 0x5a2a5e);
    for (const [x, y, z] of [[1.9, .42, .75], [2.8, .42, .75], [2.35, 1.16, .75]]) { P('cyl', 'stucco', [x, y, z - .45], [.42, .9, .42], 0x8a5c36, 0, Math.PI / 2); for (const q of [.1, .8]) P('cyl', 'iron', [x, y, z - .45 + q], [.44, .06, .44], 0x2f2a28, 0, Math.PI / 2); } }
  K.flush({ reach: 60, bake: true }); return group;
}

export function buildCellar(THREE, G, { eco = false } = {}) {
  const group = new THREE.Group(); group.name = 'wine-cellar'; group.position.set(CELLAR.x, CELLAR.y, CELLAR.z);
  const tex = (() => { if (typeof document === 'undefined') return null; const c = document.createElement('canvas'); c.width = c.height = 512; const x = c.getContext('2d'); let s = 5; const R = () => (s = (s * 16807) % 2147483647) / 2147483647; x.fillStyle = '#4a3a30'; x.fillRect(0, 0, 512, 512); for (let j = 0; j < 12; j++) for (let i = 0; i < 6; i++) { const w = 512 / 6, h = 512 / 12, px = i * w + (j % 2) * w / 2, v = 92 + R() * 50; for (const q of [0, -512]) { x.fillStyle = `rgb(${v + 22},${v},${v - 24})`; x.fillRect(px + q + 2.5, j * h + 2.5, w - 5, h - 5); x.fillStyle = `rgba(20,10,8,${R() * .25})`; x.fillRect(px + q + 2.5, j * h + h * .6, w - 5, h * .34); } } const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; })();
  const S = (o) => new THREE.MeshStandardMaterial(o), mats = { ...G.all, brick: S({ map: tex, color: 0xffffff, roughness: .95, side: THREE.DoubleSide }), stone: S({ color: 0xffffff, roughness: .8 }), wood: S({ color: 0xffffff, roughness: .62 }), iron: S({ color: 0x2a2422, roughness: .4, metalness: .7 }) };
  const K = createStyleKit(THREE, group, mats, { eco }), O = { x: 0, y: 0, z: 0, ry: 0 }, W = 5, L = 34;
  const solid = (g, m, u, v, y = 0, z = 0) => { const a = g.attributes.uv; for (let i = 0; i < a.count; i++) a.setXY(i, a.getX(i) * u, a.getY(i) * v); const o = new THREE.Mesh(g, m); o.position.set(0, y, z); o.receiveShadow = true; group.add(o); return o; };
  solid(new THREE.PlaneGeometry(W * 2, L).rotateX(-Math.PI / 2), mats.brick, 3, 10).material = S({ map: tex, color: 0x8f8278, roughness: .55 });
  solid(new THREE.CylinderGeometry(W, W, L, 24, 1, true, -Math.PI / 2, Math.PI).rotateX(-Math.PI / 2), mats.brick, 5, 10, 2.1); for (const s of [-1, 1]) { const w = solid(new THREE.PlaneGeometry(L, 2.2), mats.brick, 10, .7, 1.1); w.position.x = s * W; w.rotation.y = -s * Math.PI / 2; const e = solid(new THREE.CircleGeometry(W, 24, 0, Math.PI), mats.brick, 3, 3, 2.1, s * L / 2); e.rotation.y = s > 0 ? Math.PI : 0; K.put('box', 'stone', O, [0, 1.05, s * L / 2], [W * 2, 2.1, .1], 0x8a7a6a); }
  for (let i = 0; i < 9; i++) { const z = -15.4 + i * 3.85; K.put('arch', 'stone', O, [0, 2.1, z], [W, W, .5], 0xb8ab98); for (const s of [-1, 1]) { K.put('column', 'stone', O, [s * (W - .3), 0, z], [.62, 2.15, .62], 0xc9bda8); K.put('ball', 'glow', O, [s * (W - .62), 2.5, z], [.09, .17, .09]); K.put('finial', 'gold', O, [s * (W - .62), 2.35, z], [.26, -.4, .26]); } }
  for (const c of CASKS) { const b = { x: c.s * 3.85, y: 0, z: c.z, ry: -c.s * Math.PI / 2 }, wood = [0x7a4a2a, 0x6b3f22, 0x85552f][Math.round(Math.abs(c.z)) % 3]; // 臥桶：桶身朝走道
    for (const x of [-.6, .6]) K.put('box', 'wood', b, [x, .14, .1], [.2, .28, 1.9], 0x3f2a1c);
    for (const [y, r] of eco ? [[1.16, 1.05]] : [[1.16, 1.05], [3, .78]]) { for (const [z, k, len] of [[-.95, .9, .5], [-.45, 1, 1.1], [.65, .9, .4]]) K.put('cyl', 'wood', b, [0, y, z], [r * k, len, r * k], wood, 0, Math.PI / 2); for (const z of [-.8, -.4, .45, .9]) K.put('cyl', 'iron', b, [0, y, z], [r * (Math.abs(z) > .7 ? .93 : 1.02), .09, r * (Math.abs(z) > .7 ? .93 : 1.02)], 0xffffff, 0, Math.PI / 2); K.put('cyl', 'wood', b, [0, y, 1.0], [r * .82, .06, r * .82], 0xa06a3c, 0, Math.PI / 2); K.put('ball', 'gold', b, [0, y - r * .5, 1.1], [.08, .08, .14]); K.put('shell', 'goldSoft', b, [0, y + r * .1, 1.06], [r * .3, r * .3, .2]); } }
  // 東側中段：蜂巢酒架
  { const b = { x: 4.4, y: 0, z: -4.5, ry: -Math.PI / 2 }; K.put('box', 'wood', b, [0, 1.7, -.35], [5.6, 3.4, .12], 0x2f1f15); for (let j = 0; j < 6; j++) { K.put('box', 'wood', b, [0, .1 + j * .62, 0], [5.6, .07, .8], 0x5a3a24); for (let i = 0; i < 9; i++) { if (!j) K.put('box', 'wood', b, [-2.8 + i * .7, 1.65, 0], [.07, 3.2, .8], 0x5a3a24); if (i < 8 && j < 5 && (i * 5 + j * 3) % 7) for (const q of [-.16, .16]) { K.put('cyl', 'glow', b, [-2.45 + i * .7 + q, .3 + j * .62, -.2], [.075, .5, .075], (i + j) % 2 ? 0x1f4a34 : 0x4a1420, 0, Math.PI / 2); } } } }
  // 盡頭：品酒桌、兩家族旗、貝殼壁龕
  K.put('box', 'cinnabar', O, [0, .92, -13.8], [2, .14, 2.2]); K.put('box', 'gold', O, [0, .84, -13.8], [2.08, .06, 2.28]); for (const s of [-1, 1]) { K.put('column', 'lacquer', O, [s * .7, 0, -13.8], [.36, .86, .36]); K.put('urn', s < 0 ? 'glow' : 'glow', O, [s * .45, 1, -13.7], [.2, .34, .2], s < 0 ? 0x2f8a66 : 0xb02a3a); K.put('drape', 'wine', O, [s * 2.9, 4.6, -16.7], [1.8, 3.2, 1.2], s < 0 ? 0x3f8a6a : 0xffffff); K.put('box', 'gold', O, [s * 2.9, 4.65, -16.7], [2, .12, .14]); K.put('box', 'velvet', O, [s * 1.7, .45, -13.8], [.7, .9, .7]); }
  K.put('ball', 'glow', O, [0, 1.35, -13.8], [.07, .16, .07]); K.put('cyl', 'goldSoft', O, [0, .98, -13.8], [.05, .26, .05]); K.put('box', 'lacquer', O, [0, 3.1, -16.8], [3.2, 4, .2]); K.put('arch', 'gold', O, [0, 3.9, -16.7], [1.5, 1.5, .3]); K.put('shell', 'nacre', O, [0, 3.4, -16.5], [1, 1.1, 1]); K.put('broken', 'gold', O, [0, 5.4, -16.6], [1.8, 1.3, .4]);
  // 南端樓梯與門
  for (let i = 0; i < 6; i++) K.put('box', 'stone', O, [0, .12 + i * .2, 16.2 + i * .18], [3, .24 + i * .01, .24], 0xb8ab98); K.put('box', 'wood', O, [0, 2.4, 16.9], [1.9, 2.6, .12], 0x5a3a24); K.put('arch', 'stone', O, [0, 3.3, 16.8], [1.3, 1.3, .3], 0xd2c6b2); K.put('ball', 'glow', O, [0, 4.1, 16.5], [.14, .2, .14]);
  K.flush({ cast: false }); mergeSiblings(THREE, group);
  const lights = [[0, 3.6, 9, 46], [0, 3.6, -2, 40], [0, 3.2, -13, 52]].map(([x, y, z, i]) => { const l = new THREE.PointLight(0xffa552, i, 17, 1.6); l.position.set(x, y, z); group.add(l); return [l, i]; });
  group.add(new THREE.HemisphereLight(0x7a5238, 0x2a1810, .5));
  return { group, update(t) { lights.forEach(([l, i], k) => { l.intensity = i * (1 + .06 * Math.sin(t * 9 + k * 2) + .04 * Math.sin(t * 21 + k)); }); } };
}
void TAU;
