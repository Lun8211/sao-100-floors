// volupta-piazza.js — 沃爾普塔地面廣場：鬥技場移入地下後騰出的圓場，改成白大理石＋香檳金的貴族廣場。
// 構圖：南北中軸淨空直望賭場；東西各一座巴洛克噴泉；四段弧形柱廊把市集圍在外圈。柱廊之間可自由穿越。
import { createStyleKit, marbleMaterial } from './style-kit.js';

export const VOLUPTA = { marble: 0xf4f1ea, ivory: 0xe9e3d6, vein: 0xa39c8c, gold: 0xd9bd84, goldDeep: 0xb8955a, bronze: 0x6e7f6c, cobalt: 0x23509c, terracotta: 0xb9694a, green: 0x4f6b41 };
const TAU = Math.PI * 2;
export const FOUNTAINS = [{ x: -19, z: 0 }, { x: 19, z: 0 }];
const COLONNADE = { r0: 30.6, r1: 34.2, from: 25, to: 65, n: 8 }; // 角度：各象限 25°–65°，軸線與放射道留空
export const COLONNADE_COLUMNS = [0, 1, 2, 3].flatMap((q) => Array.from({ length: COLONNADE.n }, (_, i) => { const a = (q * 90 + COLONNADE.from + (COLONNADE.to - COLONNADE.from) * i / (COLONNADE.n - 1)) * Math.PI / 180; return [COLONNADE.r0, COLONNADE.r1].map((r) => ({ x: Math.cos(a) * r, z: Math.sin(a) * r, a, r })); }).flat());
const PLANTERS = [[-9, 24], [9, 24], [-9, -24], [9, -24], [-9, 12], [9, 12], [-9, -12], [9, -12]];
export const PIAZZA_COLLIDERS = [...FOUNTAINS.map((f) => ({ ...f, r: 5.5 })), ...COLONNADE_COLUMNS.map((c) => ({ x: c.x, z: c.z, r: .5 })), ...PLANTERS.map(([x, z]) => ({ x, z, r: 1 }))];

/** 沃爾普塔戶外共用材質（府邸、賭場外觀、海岸都用同一組，避免各做各的白）。 */
export function voluptaMaterials(THREE) {
  const S = (o) => new THREE.MeshStandardMaterial(o);
  return { marble: marbleMaterial(THREE, { color: 0xffffff, vein: VOLUPTA.vein, amount: .42, roughness: .5 }), stucco: S({ color: 0xffffff, roughness: .86 }), gold: S({ color: 0xffffff, roughness: .3, metalness: .55 }), glass: S({ color: 0xffffff, roughness: .16, metalness: .25 }), iron: S({ color: 0xffffff, roughness: .4, metalness: .5, side: THREE.DoubleSide }), leaf: S({ color: 0xffffff, roughness: .95, flatShading: true }), cloth: S({ color: 0xffffff, roughness: .85, side: THREE.DoubleSide }) };
}

export function buildPiazza(THREE, scene, M, { eco = false, groundAt = () => .1 } = {}) {
  const group = new THREE.Group(); group.name = 'volupta-piazza'; scene.add(group);
  const K = createStyleKit(THREE, group, M, { eco }), col = new THREE.Color(), O = { x: 0, y: .1, z: 0, ry: 0 };
  void groundAt;
  // ── 鋪面：頂點色分區＋shader 磚縫 ──
  { const P = [], C = [], I = [];
    const ring = (r0, r1, a0, a1, y, hex, n) => { const o = P.length / 3; col.set(hex); for (let i = 0; i <= n; i++) { const a = a0 + (a1 - a0) * i / n; for (const r of [r0, r1]) { P.push(Math.cos(a) * r, y, Math.sin(a) * r); C.push(col.r, col.g, col.b); } } for (let i = 0; i < n; i++) { const q = o + i * 2; I.push(q, q + 2, q + 1, q + 1, q + 2, q + 3); } };
    const tri = (a, b, c, y, hex) => { const o = P.length / 3; col.set(hex); for (const [x, z] of [a, b, c]) { P.push(x, y, z); C.push(col.r, col.g, col.b); } I.push(o, o + 2, o + 1); };
    ring(0, 44.6, 0, TAU, .1, 0xe4ded0, 120);
    for (const [a, b, h] of [[35.8, 36.5, 0xc2a368], [28.6, 29, 0xc2a368], [22, 28.6, 0xf1ede4], [21.3, 22, 0x8f8778], [12.2, 12.6, 0xc2a368], [0, 12.2, 0xf3efe7]]) ring(a, b, 0, TAU, .112, h, 96);
    for (let i = 0; i < 32; i++) { const a = i / 32 * TAU; ring(12.6, 21.3, a, a + TAU / 64, .112, i % 2 ? 0xd4c8b2 : 0xcfd3d4, 4); ring(29, 35.8, a + .02, a + TAU / 64, .112, 0xf0ebe0, 4); }
    for (let i = 0; i < 16; i++) { const a = i / 16 * TAU, L = i % 4 ? (i % 2 ? 6 : 8.6) : 11.8, w = i % 4 ? .1 : .17, p = (r, t) => [Math.cos(t) * r, Math.sin(t) * r]; tri(p(L, a), p(3.1, a - w * 1.7), [0, 0], .124, i % 2 ? 0xc9b48a : 0xc2a368); tri(p(L, a), [0, 0], p(3.1, a + w * 1.7), .124, i % 2 ? 0x8f8778 : 0x9d7f48); }
    ring(0, 2.2, 0, TAU, .13, 0xf4f1ea, 32); ring(1.5, 1.75, 0, TAU, .136, 0xc2a368, 32);
    for (const s of [-1, 1]) for (const x of [-2.3, 2.3]) { const o = P.length / 3; col.set(0xc2a368); for (const [px, z] of [[x - .1, s * 12.6], [x + .1, s * 12.6], [x + .1, s * 44.5], [x - .1, s * 44.5]]) { P.push(px, .122, z); C.push(col.r, col.g, col.b); } I.push(o, o + 1, o + 2, o, o + 2, o + 3); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setIndex(I); g.setAttribute('normal', new THREE.Float32BufferAttribute(P.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
    const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .38, side: THREE.DoubleSide });
    m.onBeforeCompile = (s) => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vPz;').replace('#include <project_vertex>', '#include <project_vertex>\nvPz = transformed;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vPz; float pzH(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }\nfloat pzN(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(pzH(i), pzH(i + vec2(1, 0)), f.x), mix(pzH(i + vec2(0, 1)), pzH(i + 1.0), f.x), f.y); }').replace('#include <color_fragment>', `#include <color_fragment>
        { vec2 q = vPz.xz; float r = length(q), row = floor(r / 1.1), cells = max(8.0, floor(row * 1.1 * 6.2832 / 1.7)), u = (atan(q.y, q.x) / 6.2832 + .5) * cells + mod(row, 2.0) * .5; vec2 f = vec2(fract(u), fract(r / 1.1));
          float tone = pzH(vec2(floor(u), row)), jt = min(min(f.x, 1.0 - f.x) * 1.7, min(f.y, 1.0 - f.y) * 1.1), fd = 1.0 - smoothstep(16.0, 62.0, distance(cameraPosition, vPz));
          float vn = pow(1.0 - abs(sin((q.x * .7 + q.y * .4 + pzN(q * .6 + tone * 9.0) * 3.4) * 1.7)), 12.0); diffuseColor.rgb *= 1.0 + ((tone - .5) * .09 - .2 * (1.0 - smoothstep(.01, .035, jt)) - .13 * vn) * fd; }`); };
    const mesh = new THREE.Mesh(g, m); mesh.receiveShadow = true; mesh.name = 'piazza-paving'; group.add(mesh); }

  // ── 雙噴泉：四葉池、海豚托盤、頂上立像；水面與水簾會動 ──
  const uT = { value: 0 }, water = new THREE.MeshStandardMaterial({ color: 0x9fd6e0, roughness: .08, metalness: .1, transparent: true, opacity: .82, depthWrite: false, side: THREE.DoubleSide });
  water.onBeforeCompile = (s) => { s.uniforms.uT = uT; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vW; varying float vWy;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvW = uv; vWy = normal.y;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uT; varying vec2 vW; varying float vWy;').replace('#include <color_fragment>', '#include <color_fragment>\n{ float fall = 1.0 - abs(vWy); float st = .5 + .5 * sin(vW.x * 190.0 + sin(vW.y * 9.0 - uT * 7.0) * 1.6); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.93, .98, 1.0), fall * st * .8 + (1.0 - fall) * .16 * (.5 + .5 * sin(length(vW - .5) * 70.0 - uT * 4.0))); diffuseColor.a *= mix(1.0, .35 + .5 * st, fall); }'); };
  const W = (geo, f, y) => { const m = new THREE.Mesh(geo, water); m.position.set(f.x, y, f.z); m.renderOrder = 2; m.name = 'piazza-water'; group.add(m); };
  for (const f of FOUNTAINS) { const b = { x: f.x, y: .1, z: f.z, ry: f.x > 0 ? -Math.PI / 2 : Math.PI / 2 };
    K.put('drum', 'marble', b, [0, 0, 0], [5.6, .22, 5.6], VOLUPTA.ivory); for (let i = 0; i < 16; i++) { const a = i / 16 * TAU, p = { x: f.x + Math.cos(a) * 4.7, y: .3, z: f.z + Math.sin(a) * 4.7, ry: -a + Math.PI / 2 }; K.put('box', 'marble', p, [0, .4, 0], [1.9, .8, .5], VOLUPTA.marble); K.put('box', 'marble', p, [0, .84, 0], [2.05, .16, .74], 0xffffff); K.put('box', 'gold', p, [0, .42, .27], [1.1, .34, .06], VOLUPTA.gold); if (i % 4 === 2) { K.put('box', 'marble', p, [0, .6, .1], [1, 1.2, .9], VOLUPTA.marble); K.put('urn', 'marble', p, [0, 1.2, .1], [1, 1.3, 1], 0xffffff); } }
    K.put('taper', 'marble', b, [0, .2, 0], [1.5, 1.7, 1.5], VOLUPTA.marble); for (let i = 0; i < 4; i++) { const a = i / 4 * TAU + .785, p = { x: f.x + Math.cos(a) * 1.7, y: .5, z: f.z + Math.sin(a) * 1.7, ry: -a + Math.PI / 2 }; K.put('volute', 'marble', { ...p, ry: -a }, [0, 0, 0], [1.6, 1.6, .5], 0xffffff); K.put('shell', 'gold', p, [0, 1.1, .2], [.5, .5, .6], VOLUPTA.gold); }
    K.put('cone', 'marble', b, [0, 2.65, 0], [2.7, -.85, 2.7], VOLUPTA.marble); K.put('ring', 'gold', b, [0, 2.6, 0], [2.7, 1.5, 2.7], VOLUPTA.gold); K.put('taper', 'marble', b, [0, 2.5, 0], [.5, 1.2, .5], VOLUPTA.marble); K.put('cone', 'marble', b, [0, 4.2, 0], [1.4, -.6, 1.4], VOLUPTA.marble); K.put('ring', 'gold', b, [0, 4.16, 0], [1.4, 1, 1.4], VOLUPTA.gold); K.put('statue', 'marble', b, [0, 4.15, 0], [2.5, 2.6, 2.5], 0xffffff);
    W(new THREE.CircleGeometry(4.6, 32).rotateX(-Math.PI / 2), f, .82); W(new THREE.CircleGeometry(2.6, 24).rotateX(-Math.PI / 2), f, 2.68); W(new THREE.CylinderGeometry(2.66, 3, 1.85, 32, 1, true), f, 1.74); W(new THREE.CylinderGeometry(1.38, 1.6, 1.5, 24, 1, true), f, 3.42); }

  // ── 四段弧形柱廊：雙排柱、簷部、欄杆與立像 ──
  const C = COLONNADE, H = 6.2;
  for (const c of COLONNADE_COLUMNS) { const b = { x: c.x, y: .1, z: c.z, ry: -c.a + Math.PI / 2 }; K.put('box', 'marble', b, [0, .18, 0], [1.05, .36, 1.05], VOLUPTA.ivory); K.put('column', 'marble', b, [0, .36, 0], [.94, H - .36, .94], VOLUPTA.marble); }
  for (let q = 0; q < 4; q++) for (let i = 0; i < C.n - 1; i++) { const a = (q * 90 + C.from + (C.to - C.from) * (i + .5) / (C.n - 1)) * Math.PI / 180, rm = (C.r0 + C.r1) / 2, w = 2 * C.r1 * Math.tan((C.to - C.from) / (C.n - 1) * Math.PI / 360) + .5, b = { x: Math.cos(a) * rm, y: .1 + H, z: Math.sin(a) * rm, ry: -a - Math.PI / 2 };
    K.put('box', 'marble', b, [0, .36, 0], [w, .72, 4.7], VOLUPTA.marble); K.put('box', 'marble', b, [0, .84, 0], [w + .1, .24, 5.3], 0xffffff); for (const s of [-1, 1]) { K.put('box', 'gold', b, [0, .36, s * 2.37], [w - .9, .2, .06], VOLUPTA.gold); K.put('arch', 'marble', b, [0, -1.35, s * 1.8], [w * .48, 1.3, .5], VOLUPTA.ivory); K.put('box', 'marble', b, [0, -.1, s * 1.8], [w * .4, .3, .5], VOLUPTA.ivory); }
    for (const s of [-1, 1]) { const e = (d) => K.at(b, d * w / 2, .96, s * 2.2); K.balustrade('marble', e(-1), e(1), { h: .85, gap: eco ? .8 : .55, lo: true, pier: 9, color: VOLUPTA.marble, r: .24 }); }
    if (i % 2 === 0) { K.put('box', 'marble', b, [0, 1.6, 2.2], [.9, 1.3, .8], VOLUPTA.ivory); K.put(i % 4 ? 'urn' : 'statue', 'marble', b, [0, 2.25, 2.2], i % 4 ? [1.2, 1.5, 1.2] : [2.2, 2.3, 2.2], 0xffffff); } }

  // ── 中軸兩側：香檳金鑲邊花槽與修剪柑橘樹 ──
  for (const [x, z] of PLANTERS) { const b = { x, y: .1, z, ry: 0 }; K.put('box', 'marble', b, [0, .42, 0], [1.5, .84, 1.5], VOLUPTA.marble); K.put('box', 'gold', b, [0, .8, 0], [1.6, .1, 1.6], VOLUPTA.gold); for (const s of [-1, 1]) K.put('shell', 'gold', b, [0, .4, s * .77], [.3, .3, s * .3], VOLUPTA.gold); K.put('cyl', 'stucco', b, [0, .8, 0], [.08, 1.5, .08], 0x7a6248); K.put('leaf', 'leaf', b, [0, 2.7, 0], [.95, .95, .95], VOLUPTA.green); for (let i = 0; i < 6; i++) { const a = i * 2.4; K.put('ball', 'stucco', b, [Math.cos(a) * .86, 2.4 + (i % 3) * .3, Math.sin(a) * .86], [.1, .1, .1], 0xe8963a); } }
  K.flush({ reach: 80, bake: true }); group.traverse((o) => { o.matrixAutoUpdate = false; o.updateMatrix(); });
  return { group, update(t) { uT.value = t; } };
}
