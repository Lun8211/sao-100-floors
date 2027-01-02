// volupta-coast.js — 沃爾普塔南灣海岸：大理石護岸、白沙灘、石拱橋、港口棧橋、岬角古堡、三座海防砲台。
// 岸線形狀、水深、可走踏面都在 map-sites.js；這裡只負責畫面與碰撞清單，兩邊讀同一組常數。
// 砲不用火藥：青銅水壓砲（後端壓力筒＋手輪），維持本作世界沒有火器的前提；這是本層設計自決。
import { SHORE_LINE, CASTLE, BASTIONS, BRIDGE, HARBOUR_PIER, coastDeckAt } from './map-sites.js';
import { createStyleKit, masonryMaterial, putCannon } from './style-kit.js';
import { VOLUPTA } from './volupta-piazza.js';

const TAU = Math.PI * 2, C = CASTLE, WALL = 5.4, X0 = C.x - C.hw, X1 = C.x + C.hw, Z0 = C.z - C.hd, Z1 = C.z + C.hd;
const TOWERS = [[X0, Z0, 2.3], [X1, Z0, 2.1], [X0, Z1, 2.3], [X1, Z1, 2.3]], KEEP = { x: C.x - 6.6, z: C.z + 2.6, r: 3.5, h: 13.5 }, GATE = 1.55;
const WALLS = [ // [ax, az, bx, bz]：北牆在橋軸留門洞
  [X0, Z0, C.gateX - GATE, Z0], [C.gateX + GATE, Z0, X1, Z0], [X0, Z1, X1, Z1], [X0, Z0, X0, Z1], [X1, Z0, X1, Z1]];
const MERLONS = 9, ARC = 1.9; // 砲台胸牆：朝海方向左右各 1.9 弧度
const arcSegs = (b) => Array.from({ length: MERLONS }, (_, i) => { const a = b.face - ARC + (i + .5) / MERLONS * ARC * 2; return { a, x: b.x + Math.cos(a) * (b.r - .45), z: b.z + Math.sin(a) * (b.r - .45), w: (b.r - .45) * ARC * 2 / MERLONS }; });
const GUNS = (b) => [-1.05, 0, 1.05].map((k) => { const a = b.face + k * (ARC / 1.9); return { a, x: b.x + Math.cos(a) * (b.r - 2.1), z: b.z + Math.sin(a) * (b.r - 2.1), y: b.y }; });
export const HARBOUR_LIGHT = { x: HARBOUR_PIER.x, z: HARBOUR_PIER.z1 - 1.6, r: .95 };
export const COAST_BOXES = [
  ...WALLS.map(([ax, az, bx, bz]) => ({ x: (ax + bx) / 2, z: (az + bz) / 2, hw: Math.abs(bx - ax) / 2 + .65, hd: Math.abs(bz - az) / 2 + .65, ry: 0 })),
  ...BASTIONS.flatMap((b) => arcSegs(b).map((s) => ({ x: s.x, z: s.z, hw: s.w / 2 + .05, hd: .45, ry: Math.PI / 2 - s.a }))),
  ...[-1, 1].map((s) => ({ x: BRIDGE.x + s * (BRIDGE.half + .12), z: (BRIDGE.z0 + BRIDGE.z1) / 2, hw: .12, hd: (BRIDGE.z1 - BRIDGE.z0) / 2 - .4, ry: 0 })),
];
export const COAST_CIRCLES = [...TOWERS.map(([x, z, r]) => ({ x, z, r: r + .1 })), { x: KEEP.x, z: KEEP.z, r: KEEP.r + .3 }, { ...HARBOUR_LIGHT }, { x: C.x + 4.6, z: C.z - .6, r: 1.15 },
  ...BASTIONS.flatMap((b) => GUNS(b).map((g) => ({ x: g.x, z: g.z, r: .8 })))];

const inBattery = (x, z) => BASTIONS.some((b) => Math.hypot(x - b.x, z - b.z) < b.r + .5); // 欄杆不伸進砲台

export function buildCoast(THREE, scene, M0, world, { eco = false } = {}) {
  const group = new THREE.Group(); group.name = 'volupta-coast'; scene.add(group);
  const S = (o) => new THREE.MeshStandardMaterial(o), M = { ...M0, stone: masonryMaterial(THREE, { course: .5, len: 1.05, contrast: .1, joint: .3 }), metal: S({ color: 0xffffff, roughness: .38, metalness: .55 }), dark: S({ color: 0xffffff, roughness: .9 }) };
  const K = createStyleKit(THREE, group, M, { eco }), V = VOLUPTA, O = { x: 0, y: 0, z: 0, ry: 0 }, CREAM = 0xe9dfca, WARM = 0xdccfb4;
  // ── 護岸：城區石地在此止步。中段是下沙灘的寬階，兩翼是臨水的石堤 ──
  for (let i = 1; i < SHORE_LINE.length; i++) { const [ax, az] = SHORE_LINE[i - 1], [bx, bz] = SHORE_LINE[i], L = Math.hypot(bx - ax, bz - az), ry = Math.atan2(-(bz - az), bx - ax), b = { x: (ax + bx) / 2, y: 0, z: (az + bz) / 2, ry }, mid = i === 4;
    K.put('box', 'stone', b, [0, -1.72, .3], [L + .5, 3.5, .9], CREAM); K.put('box', 'marble', b, [0, .1, .28], [L + .7, .2, 1.2], V.marble);
    if (mid) for (const [z, y] of [[.95, -.02], [1.65, -.12]]) K.put('box', 'marble', b, [0, y - .12, z], [L - 2, .24, .8], V.ivory);
    else { K.put('box', 'stone', b, [0, -1.1, .82], [L + .3, .5, .3], WARM); let ex = bx, ez = bz; while (inBattery(ex, ez)) { ex += (ax - bx) * .02; ez += (az - bz) * .02; } K.balustrade('marble', [ax, .18, az + .2], [ex, .18, ez + .2], { h: .92, gap: eco ? 1.25 : .56, lo: eco, pier: 3.8, urn: 2, urnColor: 0xffffff, color: V.marble }); } }
  for (const s of [-1, 1]) { const b = { x: s * 31.5, y: 0, z: 66.9, ry: 0 }; K.put('box', 'marble', b, [0, .8, 0], [1.5, 1.6, 1.5], V.marble); K.put('box', 'gold', b, [0, 1.45, 0], [1.6, .1, 1.6], V.gold); K.put('box', 'marble', b, [0, 1.7, 0], [1.8, .22, 1.8], 0xffffff); K.put('statue', 'marble', { ...b, ry: s > 0 ? -.5 : .5 }, [0, 1.8, 0], [2.5, 2.7, 2.5], 0xffffff); }
  { // 東側弧岸：石地外緣直接臨水，到中砲台為止
    const N = 12, p = (i) => { const a = (47.5 - 11 * i / N) * Math.PI / 180; return [Math.cos(a) * 98.6, Math.sin(a) * 98.6]; };
    for (let i = 0; i < N; i++) { const [ax, az] = p(i), [bx, bz] = p(i + 1), L = Math.hypot(bx - ax, bz - az), b = { x: (ax + bx) / 2, y: 0, z: (az + bz) / 2, ry: Math.atan2(-(bz - az), bx - ax) + Math.PI }; K.put('box', 'stone', b, [0, -1.72, .2], [L + .3, 3.6, .9], CREAM); K.put('box', 'marble', b, [0, .12, .2], [L + .3, .2, 1.1], V.marble); if (!inBattery((ax + bx) / 2, (az + bz) / 2)) K.balustrade('marble', [ax, .2, az], [bx, .2, bz], { h: .92, gap: .6, lo: true, pier: 9, urn: i % 3 ? null : 2, color: V.marble }); } }

  // ── 石拱橋：三孔，側面真的鏤空 ──
  { const { x, z0, z1, half } = BRIDGE, L = z1 - z0, s = new THREE.Shape(), dy = (z) => coastDeckAt(x, Math.min(z1 - .01, Math.max(z0 + .01, z))) - .1, N = 24;
    s.moveTo(0, -3.4); for (let i = 0; i <= N; i++) s.lineTo(L * i / N, dy(z0 + L * i / N)); s.lineTo(L, -3.4);
    const spans = [[3, 6.2, .75], [10.6, 7.6, 1.6], [19.6, 6, 1.3]]; // [起點, 跨距, 拱高]
    for (const [a, w, r] of [...spans].reverse()) { s.lineTo(a + w, -3.4); s.lineTo(a + w, -.5); for (let i = 0; i <= 12; i++) { const t = Math.PI * i / 12; s.lineTo(a + w / 2 + Math.cos(t) * w / 2, -.5 + Math.sin(t) * r * 1.35); } s.lineTo(a, -3.4); }
    const g = new THREE.ExtrudeGeometry(s, { depth: half * 2 + .3, bevelEnabled: false, curveSegments: 2 }).translate(0, 0, -half - .15).rotateY(-Math.PI / 2).translate(x, 0, z0), m = new THREE.Mesh(g, M.stone); m.castShadow = m.receiveShadow = true; m.name = 'coast-bridge'; m.material = M.stone.clone(); m.material.onBeforeCompile = M.stone.onBeforeCompile; m.material.customProgramCacheKey = M.stone.customProgramCacheKey; m.material.color.setHex(CREAM); group.add(m);
    for (let i = 0; i < N; i++) { const za = z0 + L * i / N, zb = z0 + L * (i + 1) / N, ya = coastDeckAt(x, za + .01), yb = coastDeckAt(x, zb - .01), tilt = -Math.atan2(yb - ya, zb - za); K.put('box', 'marble', O, [x, (ya + yb) / 2 - .06, (za + zb) / 2], [half * 2 + .5, .12, (zb - za) / Math.cos(tilt) + .02], i % 2 ? V.marble : V.ivory, 0, tilt); }
    for (const sx of [-1, 1]) { for (let i = 0; i < 6; i++) { const za = z0 + L * i / 6, zb = z0 + L * (i + 1) / 6; K.balustrade('marble', [x + sx * (half + .1), coastDeckAt(x, za + .01), za], [x + sx * (half + .1), coastDeckAt(x, zb - .01), zb], { h: .95, gap: eco ? 1.15 : .5, lo: true, pier: 9, r: .22, color: V.marble, urn: i % 5 ? null : 2 }); }
      for (const [a, w, r] of spans) K.put('arch', 'marble', { x: x + sx * (half + .2), y: -.5, z: z0 + a + w / 2, ry: Math.PI / 2 }, [0, 0, 0], [w / 2 * 1.14, r * 1.35 * 1.14, .14], V.marble); for (const z of [9.9, 18.9]) K.put('taper', 'stone', O, [x + sx * (half + .2), -3.4, z0 + z], [.75, 3.4, .75], WARM); } }

  // ── 港口棧橋：石造，拱腳入水，盡頭是小燈塔 ──
  { const { x, z0, z1, half, y } = HARBOUR_PIER, L = z1 - z0; K.put('box', 'marble', O, [x, y - .1, (z0 + z1) / 2], [half * 2 + .3, .2, L], V.marble); K.put('box', 'stone', O, [x, y - .42, (z0 + z1) / 2], [half * 2, .46, L], CREAM); K.put('box', 'marble', O, [x, .16, z0 - .5], [half * 2, .32, .9], V.ivory);
    for (let i = 0; i < 6; i++) { const z = z0 + 11.5 + i * 3.7; K.put('box', 'stone', O, [x, -1.5, z], [half * 2 - .2, 2.6, 1.05], WARM); if (i < 5) for (const s of [-1, 1]) K.put('arch', 'marble', { x: x + s * half, y: -.98, z: z + 1.85, ry: Math.PI / 2 }, [0, 0, 0], [1.5, 1.05, .2], V.marble); }
    for (let i = 0; i < 7; i++) for (const s of [-1, 1]) { const z = z0 + 3 + i * 4.2; if (z > z1 - 4) continue; K.put('taper', 'metal', O, [x + s * (half - .3), y, z], [.17, .5, .17], 0x55645c); K.put('ball', 'gold', O, [x + s * (half - .3), y + .52, z], [.21, .13, .21], V.gold); if (i % 2) { K.put('cyl', 'iron', O, [x + s * (half - .3), y, z + 1.4], [.05, 2.7, .05], V.goldDeep); K.put('ball', 'lamp', O, [x + s * (half - .3), y + 2.85, z + 1.4], [.2, .26, .2], 0xffe2ae); K.put('finial', 'gold', O, [x + s * (half - .3), y + 3.05, z + 1.4], [.3, .34, .3], V.gold); } }
    const b = { x: HARBOUR_LIGHT.x, y, z: HARBOUR_LIGHT.z, ry: 0 }; K.put('drum', 'marble', b, [0, 0, 0], [1.25, .5, 1.25], V.ivory); K.put('taper', 'marble', b, [0, .5, 0], [.82, 5.6, .82], V.marble); for (const q of [1.6, 3.6]) K.put('drum', 'gold', b, [0, q, 0], [.88 - q * .02, .12, .88 - q * .02], V.gold); K.put('drum', 'marble', b, [0, 6, 0], [1.15, .22, 1.15], 0xffffff); K.put('drum', 'lamp', b, [0, 6.2, 0], [.55, .95, .55], 0xffe2ae); for (let i = 0; i < 6; i++) K.put('cyl', 'gold', b, [Math.cos(i / 6 * TAU) * .66, 6.2, Math.sin(i / 6 * TAU) * .66], [.05, 1, .05], V.gold); K.put('dome', 'stucco', b, [0, 7.15, 0], [.85, .8, .85], V.cobalt); K.put('finial', 'gold', b, [0, 7.9, 0], [.5, .9, .5], V.gold); }

  // ── 岬角古堡：厚牆、圓塔、垛口、主堡；南牆的砲眼正對外海 ──
  { const y = C.y, crenel = (ax, az, bx, bz, top, out) => { const L = Math.hypot(bx - ax, bz - az), n = Math.max(2, Math.round(L / 1.5)), ry = Math.atan2(-(bz - az), bx - ax); for (let i = 0; i < n; i++) { const t = (i + .5) / n, x = ax + (bx - ax) * t, z = az + (bz - az) * t; K.put('box', 'stone', { x, y: top, z, ry }, [0, .5, 0], [.82, 1, .42], CREAM); K.put('pyr', 'marble', { x, y: top, z, ry }, [0, 1, 0], [.92, .2, .5], V.marble); } void out; };
    for (const [ax, az, bx, bz] of WALLS) { const L = Math.hypot(bx - ax, bz - az), b = { x: (ax + bx) / 2, y, z: (az + bz) / 2, ry: Math.atan2(-(bz - az), bx - ax) }, sg = b.z > C.z + 1 ? 1 : b.z < C.z - 1 ? -1 : (b.x > C.x ? 1 : 1); const face = Math.abs(bx - ax) > .1 ? sg : (b.x > C.x ? -1 : 1) * -1; void face;
      K.put('box', 'stone', b, [0, WALL / 2 - .6, 0], [L, WALL + 1.2, 1.1], CREAM); K.put('box', 'stone', b, [0, .1, 0], [L, 1.4, 1.5], WARM); K.put('box', 'marble', b, [0, WALL + .06, 0], [L + .2, .24, 1.6], V.marble);
      const nx = Math.abs(bx - ax) > .1 ? 0 : (b.x > C.x ? 1 : -1), nz = nx ? 0 : (b.z > C.z ? 1 : -1), cx = nx * .56, cz = nz * .56; crenel(ax + cx, az + cz, bx + cx, bz + cz, y + WALL + .16);
      const n = Math.floor(L / .85); for (let i = 0; i < n; i++) { const t = (i + .5) / n; K.put('box', 'marble', { x: ax + (bx - ax) * t + nx * .72, y: y + WALL - .3, z: az + (bz - az) * t + nz * .72, ry: b.ry }, [0, 0, 0], [.26, .5, .34], V.ivory); } // 挑檐托石
      for (let i = 0; i < Math.floor(L / 3.4); i++) { const t = (i + .5) / Math.floor(L / 3.4); K.put('box', 'dark', { x: ax + (bx - ax) * t + nx * .56, y: y + 2.6, z: az + (bz - az) * t + nz * .56, ry: b.ry }, [0, 0, 0], [.14, 1.2, .06], 0x2a2620); } }
    for (const [x, z, r] of TOWERS) { K.put('taper', 'stone', O, [x, y - 1.4, z], [r, 8.6, r], CREAM); K.put('drum', 'marble', O, [x, y + 7, z], [r * 1.08, .3, r * 1.08], V.marble); K.put('drum', 'stone', O, [x, y + 7.3, z], [r * 1.05, .7, r * 1.05], CREAM); const n = 9; for (let i = 0; i < n; i++) { const a = i / n * TAU; K.put('box', 'stone', { x: x + Math.cos(a) * r * .92, y: y + 8, z: z + Math.sin(a) * r * .92, ry: Math.PI / 2 - a }, [0, .42, 0], [r * .4, .85, .36], CREAM); } for (const a of [0, 2, 4]) K.put('box', 'dark', { x: x + Math.cos(a) * r * .97, y: y + 4, z: z + Math.sin(a) * r * .97, ry: Math.PI / 2 - a }, [0, 0, 0], [.16, 1.2, .1], 0x2a2620); }
    // 主堡：三段收分、拱窗帶、鈷藍圓頂，與賭場圓頂隔灣呼應
    const k = { x: KEEP.x, y, z: KEEP.z, ry: 0 }; K.put('taper', 'stone', k, [0, -.6, 0], [KEEP.r * 1.08, 3, KEEP.r * 1.08], WARM); K.put('taper', 'stone', k, [0, 1.6, 0], [KEEP.r, KEEP.h - 1.6, KEEP.r], CREAM); for (const q of [4.6, 8.8]) K.put('drum', 'marble', k, [0, q, 0], [KEEP.r * .99, .22, KEEP.r * .99], V.marble); K.put('drum', 'marble', k, [0, KEEP.h - .1, 0], [KEEP.r * 1.12, .4, KEEP.r * 1.12], V.marble);
    for (let i = 0; i < 12; i++) { const a = i / 12 * TAU, p = (r, yy) => ({ x: KEEP.x + Math.cos(a) * r, y: y + yy, z: KEEP.z + Math.sin(a) * r, ry: Math.PI / 2 - a }); K.put('box', 'stone', p(KEEP.r * 1.02, KEEP.h + .3), [0, .5, 0], [.95, 1, .4], CREAM); K.put('box', 'marble', p(KEEP.r * 1.0, KEEP.h - .5), [0, 0, 0], [.3, .6, .5], V.ivory); if (i % 2) { K.put('roundPane', 'dark', p(KEEP.r * .97, 9.6), [0, 0, 0], [.7, 1.7, 1], 0x2b3a44); K.put('arch', 'marble', p(KEEP.r * .96, 10.8), [0, 0, 0], [.52, .52, .24], V.marble); } else K.put('roundPane', 'dark', p(KEEP.r * 1.0, 5.6), [0, 0, 0], [.45, 1.3, 1], 0x2b3a44); }
    K.put('drum', 'marble', k, [0, KEEP.h + .3, 0], [2.1, 1.6, 2.1], V.marble); K.put('dome', 'stucco', k, [0, KEEP.h + 1.9, 0], [2.15, 2.1, 2.15], V.cobalt); K.put('ribs', 'gold', k, [0, KEEP.h + 1.9, 0], [2.15, 2.1, 2.15], V.gold); K.put('finial', 'gold', k, [0, KEEP.h + 3.9, 0], [.9, 1.5, .9], V.gold); K.put('cyl', 'iron', k, [0, KEEP.h + 5.2, 0], [.06, 3.2, .06], V.goldDeep); K.put('drape', 'cloth', k, [1.15, KEEP.h + 8.2, 0], [2.2, 1.3, 1], V.cobalt);
    // 主堡門面朝中庭
    { const f = { x: KEEP.x + KEEP.r * 1.0, y, z: KEEP.z - .2, ry: Math.PI / 2 }; K.put('box', 'marble', f, [0, 1.4, 0], [2, 2.8, .7], V.marble); K.put('roundPane', 'dark', f, [0, .1, .37], [1.2, 2.3, 1], 0x3b2c22); K.put('broken', 'gold', f, [0, 2.85, .25], [1.1, .8, .3], V.gold); }
    // 門樓：橋軸上的圓拱門、破山花、貝殼族徽、升起的鐵柵
    const g = { x: C.gateX, y, z: Z0, ry: Math.PI }; for (const s of [-1, 1]) { K.put('box', 'stone', g, [s * (GATE + .35), 2.6, .1], [.8, 6.4, 1.9], WARM); K.put('column', 'marble', g, [s * (GATE + .3), 0, 1.15], [.44, 4, .44], 0xffffff); } K.put('box', 'stone', g, [0, 5.1, 0], [GATE * 2 + 1.5, 2.1, 1.7], CREAM); K.put('arch', 'marble', g, [0, 2.7, .3], [GATE + .15, GATE + .1, 1.9], V.marble); K.put('box', 'marble', g, [0, 4.25, 1.05], [GATE * 2 + 1.7, .3, .8], V.marble); K.put('broken', 'gold', g, [0, 4.4, 1.2], [1.6, 1.2, .4], V.gold); K.put('shell', 'gold', g, [0, 4.55, 1.25], [.55, .6, .6], V.gold); K.put('box', 'marble', g, [0, 6.2, 0], [GATE * 2 + 1.9, .24, 2.1], V.marble);
    for (let i = 0; i < 5; i++) { K.put('box', 'iron', g, [-1.2 + i * .6, 3.5, -.2], [.07, 1.5, .07], 0x3a3630); K.put('pyr', 'iron', g, [-1.2 + i * .6, 2.75, -.2], [.12, -.22, .12], 0x3a3630); } K.put('box', 'iron', g, [0, 3.2, -.2], [2.7, .07, .06], 0x3a3630);
    for (let i = 0; i < 4; i++) K.put('drum', 'gold', { x: C.gateX, y: y - .02, z: Z0 + 2 + i * 2.4, ry: 0 }, [0, 0, 0], [.32, .03, .32], V.gold);
    // 中庭：鋪石、水井、南側砲位（砲口穿過南牆）
    K.put('box', 'marble', O, [C.x, y - .05, C.z], [C.hw * 2 - 1, .12, C.hd * 2 - 1], 0xe6ddcb); const w = { x: C.x + 4.6, y, z: C.z - .6, ry: 0 }; K.put('drum', 'stone', w, [0, 0, 0], [1, .85, 1], CREAM); K.put('drum', 'marble', w, [0, .85, 0], [1.1, .14, 1.1], V.marble); K.put('drum', 'dark', w, [0, 1, 0], [.76, .02, .76], 0x1f3d46); for (const s of [-1, 1]) K.put('cyl', 'iron', w, [s * .95, .9, 0], [.05, 1.7, .05], V.goldDeep); K.put('box', 'iron', w, [0, 2.6, 0], [2.1, .08, .08], V.goldDeep); K.put('rocaille', 'gold', w, [0, 2.65, 0], [.7, .6, .4], V.gold);
    for (const x of [-1.2, 3.4, 8]) { putCannon(K, { x: C.x + x, y, z: Z1 - 2.2, ry: 0 }, .95); K.put('box', 'dark', O, [C.x + x, y + 1.2, Z1], [1.1, .95, 1.16], 0x26221d); K.put('box', 'marble', O, [C.x + x, y + 1.85, Z1 + .5], [1.7, .3, .3], V.marble); }
    for (const [x, z, h] of [[-13.6, -3, 7], [13.2, 4, 6.2], [13.4, 1.2, 7.4]]) K.put('cypress', 'leaf', O, [C.x + x, y - .4, C.z + z], [.9, h, .9], 0x3c5a38); }

  // ── 海防砲台：半圓石堡直接插進水裡 ──
  for (const b of BASTIONS) { const base = { x: b.x, y: 0, z: b.z, ry: 0 }, T = b.y; K.put('taper', 'stone', base, [0, -4.2, 0], [b.r * .99, 4.2 + T - .2, b.r * .99], CREAM); K.put('drum', 'marble', base, [0, T - .24, 0], [b.r + .12, .24, b.r + .12], V.marble); K.put('ring', 'marble', base, [0, T - .62, 0], [b.r * .93, 2.4, b.r * .93], V.ivory); K.put('ring', 'gold', base, [0, T + .01, 0], [b.r * .55, .4, b.r * .55], V.gold);
    for (const s of arcSegs(b)) { const p = { x: s.x, y: T, z: s.z, ry: Math.PI / 2 - s.a }, gun = GUNS(b).some((g) => Math.abs(g.a - s.a) < ARC / MERLONS); K.put('box', 'stone', p, [0, gun ? .3 : .62, 0], [s.w + .06, gun ? .6 : 1.24, .82], CREAM); K.put('box', 'marble', p, [0, gun ? .65 : 1.32, 0], [s.w + .12, .16, 1], V.marble); if (!gun) K.put('shell', 'gold', p, [0, .5, .42], [.34, .34, .3], V.gold); }
    for (const g of GUNS(b)) putCannon(K, { x: g.x, y: g.y, z: g.z, ry: Math.PI / 2 - g.a });
    for (const s of [-1, 1]) { const a = b.face + s * (ARC + .22), p = { x: b.x + Math.cos(a) * (b.r - .7), y: T, z: b.z + Math.sin(a) * (b.r - .7), ry: -b.face - Math.PI / 2 }; K.put('box', 'marble', p, [0, .75, 0], [1, 1.5, 1], V.marble); K.put('box', 'gold', p, [0, 1.36, 0], [1.08, .1, 1.08], V.gold); K.put('urn', 'marble', p, [0, 1.5, 0], [1.1, 1.4, 1.1], 0xffffff); }
    const f = { x: b.x - Math.cos(b.face) * .4, y: T, z: b.z - Math.sin(b.face) * .4, ry: 0 }; K.put('cyl', 'iron', f, [0, 0, 0], [.09, 7.4, .09], V.goldDeep); K.put('drape', 'cloth', f, [1.2, 7.1, 0], [2.3, 1.45, 1], b.id === 'mid' ? 0x7a1f2b : 0xcfa75a); K.put('finial', 'gold', f, [0, 7.3, 0], [.5, .7, .5], V.gold); }

  // ── 水線礁石：岬角與砲台腳下，打散地形網格的直邊 ──
  { let s = 7; const R = () => (s = (s * 16807) % 2147483647) / 2147483647, spots = []; for (let i = 0; i < 1400 && spots.length < (eco ? 60 : 130); i++) { const near = i % 4 === 0 ? BASTIONS[i / 4 % 3] : null, a = R() * TAU, x = near ? near.x + Math.cos(a) * (near.r + .6 + R() * 2.4) : -62 + R() * 84, z = near ? near.z + Math.sin(a) * (near.r + .6 + R() * 2.4) : 99 + R() * 32, h = world.surfaceAt(x, z); if (h < -1.5 || h > .12 || Math.abs(x - BRIDGE.x) < 3.4 || z < 80) continue; spots.push([x, z, h]); }
    const g = new THREE.IcosahedronGeometry(1, 1), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const k = .8 + .34 * Math.sin(p.getX(i) * 5.1 + p.getY(i) * 7.3) * Math.cos(p.getZ(i) * 6.1); p.setXYZ(i, p.getX(i) * k, p.getY(i) * k, p.getZ(i) * k); } g.computeVertexNormals();
    const m = new THREE.InstancedMesh(g, S({ color: 0xffffff, roughness: .95, flatShading: true }), spots.length), d = new THREE.Object3D(), c = new THREE.Color(); spots.forEach(([x, z, h], i) => { const k = .5 + R() * R() * 1.7; d.position.set(x, h + k * .12, z); d.rotation.set(R() * .5, R() * TAU, R() * .5); d.scale.set(k * (1 + R() * .5), k * .72, k); d.updateMatrix(); m.setMatrixAt(i, d.matrix); m.setColorAt(i, c.setHex([0xcdc2ab, 0xb9ad96, 0xd9cfba][i % 3]).multiplyScalar(.86 + R() * .2)); }); m.castShadow = m.receiveShadow = true; m.name = 'coast-rocks'; m.userData.noMerge = true; group.add(m); }
  M.lamp ??= S({ color: 0xffffff, emissive: 0xffc27a, emissiveIntensity: .7, roughness: .5 });
  K.flush({ reach: 70, far: 90, bake: true, noShadow: ['pane', 'roundPane', 'baluster', 'balusterLo', 'shell', 'ribs', 'ring', 'rocaille', 'broken', 'urn', 'finial', 'pyr'] });
  return { group, setNight(k) { M.lamp.emissiveIntensity = .5 + k * 2; } };
}
/** 城區石地在南灣讓出缺口：三層鋪面共用的裁切（與 map-sites.js 的 inCove 同一條折線）。 */
export function cutCove(material) {
  const prev = material.onBeforeCompile, key = material.customProgramCacheKey?.() ?? '';
  material.onBeforeCompile = (s, r) => { prev?.call(material, s, r);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vCove;').replace('#include <project_vertex>', '#include <project_vertex>\nvCove = (modelMatrix * vec4(transformed, 1.0)).xz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vCove;').replace('#include <map_fragment>', `{ float a = abs(vCove.x), e = a < 31.5 ? 66.9 : a < 34.5 ? mix(66.9, 75.6, (a - 31.5) / 3.0) : a < 49.0 ? mix(75.6, 76.4, (a - 34.5) / 14.5) : a < 60.0 ? mix(76.4, 78.74, (a - 49.0) / 11.0) : 1e4; if (vCove.y > e) discard; }\n#include <map_fragment>`); };
  material.customProgramCacheKey = () => key + '-cove'; return material;
}
