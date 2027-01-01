// 聚落裡的庭樹與果樹：花台沿用零件庫的模型，樹幹、枝條與葉子在載入時長出來——樹冠是一團團重疊的葉簇，主枝伸進每團中心，葉枝貼圖鋪在葉簇表面。
// 葉枝貼圖（顏色、法線、遮蔽）由 Blender 逐片葉子建模後正面拍下，原始腳本見素材清單。
// ai_assisted: true · human_reviewed: true
import * as THREE from 'three';
import { KIT_INDEX as K } from './kit-layers.js';
import { readBitmap } from './files.js';
import { LITE, shrinkBitmap } from '../phone-lite.js';
const BLOCK = 130, FAR = 42;
/** 樹形：rings 由下而上排葉簇 [高度, 離樹幹距離, 個數, 半徑]；leaf 為葉枝長度（公尺），dense 為每平方公尺葉枝數 */
const HABIT = {
  s_plaza_tree: { trunk: [[0, 0.45, 0], [0.05, 1.5, 0.03], [-0.05, 2.7, 0.04], [0.09, 4.3, -0.05], [0.02, 6.1, 0.06], [0.1, 7.2, 0]], r: [0.27, 0.05], from: 0.24, mid: [0.05, 5.2, 0], rad: [3.05, 3.1, 3.05], rings: [[3.75, 2.05, 5, 0.98], [5.05, 2.0, 5, 1.04], [6.25, 1.3, 4, 0.98], [7.0, 0.35, 1, 0.95]], leaf: 0.60, dense: 10.5, cells: [0, 1, 3] },
  s_appletree: { trunk: [[0, -0.2, 0], [0.1, 0.7, 0.05], [0.35, 1.35, 0], [0.7, 1.95, -0.05], [0.95, 2.7, 0.05], [0.9, 3.3, 0]], r: [0.27, 0.06], from: 0.36, mid: [0.9, 2.95, 0], rad: [2.4, 1.5, 2.3], rings: [[2.45, 1.6, 5, 0.72], [3.2, 1.0, 4, 0.74], [3.7, 0.25, 1, 0.68]], leaf: 0.47, dense: 11.5, cells: [2, 2, 3], fruit: 46 },
  s_appletree_b: { trunk: [[0, -0.2, 0], [-0.1, 0.7, 0.1], [-0.2, 1.3, -0.1], [-0.35, 1.95, -0.35], [-0.4, 2.6, -0.5], [-0.35, 3.1, -0.45]], r: [0.28, 0.06], from: 0.36, mid: [-0.35, 2.8, -0.45], rad: [2.25, 1.4, 2.25], rings: [[2.35, 1.5, 5, 0.70], [3.05, 1.0, 4, 0.70], [3.5, 0.25, 1, 0.64]], leaf: 0.47, dense: 11.5, cells: [2, 2, 3] },
};
/** 拿掉零件庫裡整片不透明的樹冠和細直的樹幹，只留花台 */
export function stripCrown(m, crowns, P, layers, I, from, to) {
  if (!HABIT[m.label] || m.cls !== 'kit') return;
  for (let k = from; k < to; k += 3) { const l = layers[I[k] * 4]; if (l === K.moss || l === K.bark || l === K.plain) I[k + 1] = I[k + 2] = I[k]; }
  crowns.set(m.label, HABIT[m.label]);
}
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
function grow(h, seed, far) {
  let sd = seed; const R = () => (sd = (sd * 48271) % 2147483647) / 2147483647, J = (k) => (R() - 0.5) * 2 * k;
  const pos = [], nor = [], uv = [], av = [], idx = [], mid = V(...h.mid), rad = V(...h.rad);
  const step = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  const deep = (p) => p.clone().sub(mid).divide(rad).length();
  // 圓管枝幹；樹幹基部外擴並帶縱向稜起
  const tube = (pts, r0, r1, seg, flare = 0, sway = 0) => {
    const n = pts.length; let ax = V(1, 0, 0), run = 0; const b = pos.length / 3;
    for (let i = 0; i < n; i++) {
      const t = pts[Math.min(n - 1, i + 1)].clone().sub(pts[Math.max(0, i - 1)]).normalize(); ax = ax.addScaledVector(t, -ax.dot(t)).normalize(); const bi = V().crossVectors(t, ax), f = i / (n - 1), r = r0 + (r1 - r0) * f ** 0.8; if (i) run += pts[i].distanceTo(pts[i - 1]);
      for (let k = 0; k <= seg; k++) { const a = k / seg * Math.PI * 2, rib = flare ? 1 + 0.10 * Math.sin(a * 5 + f * 3) + 0.05 * Math.sin(a * 9 + f * 14) + flare * Math.exp(-run * 3.2) * (1 + 0.55 * Math.sin(a * 5 + 1)) : 1, d = ax.clone().multiplyScalar(Math.cos(a)).addScaledVector(bi, Math.sin(a)), p = pts[i].clone().addScaledVector(d, r * rib); pos.push(p.x, p.y, p.z); nor.push(d.x, d.y, d.z); uv.push(Math.round(Math.max(1, r0 * 6.28 / 0.8)) * k / seg, run / 0.8); av.push(-1, Math.min(1, 0.42 + 0.6 * Math.max(flare ? 0.8 - 0.45 * step(-0.95, -0.45, (p.y - mid.y) / rad.y) : 0, deep(p) - 0.35)), sway * f); }
    }
    for (let i = 0; i < n - 1; i++) for (let k = 0; k < seg; k++) { const a = b + i * (seg + 1) + k, c = a + seg + 1; idx.push(a, c, a + 1, a + 1, c, c + 1); }
  };
  // 葉簇：一團團互相重疊的圓頂，決定輪廓、明暗與枝條去向；遠近兩種版本用同一組
  const lobes = h.rings.flatMap(([y, d, n, r], k) => { const a0 = R() * 6.28; return Array.from({ length: n }, (_, i) => { const a = a0 + (i + J(0.24)) / n * 6.283, q = d * (0.86 + 0.28 * R()); return { c: V(mid.x + Math.cos(a) * q, y + J(0.42), mid.z + Math.sin(a) * q), r: r * (0.74 + 0.40 * R()) }; }); });
  // 外緣再長出較小的葉簇，打破圓球輪廓
  for (const l of lobes.slice()) { const o = l.c.clone().sub(mid).setY(0), k = h.leaf * (0.75 + 0.45 * R()); if (o.length() > 0.8 && R() < 0.85) { const d = o.normalize().multiplyScalar(0.9).add(V(J(0.8), 0.15 + J(0.65), J(0.8))).normalize(); lobes.push({ c: l.c.clone().addScaledVector(d, l.r * 0.98), r: k }); } }
  const gap = (p, own) => { let g = 9; for (const l of lobes) if (l !== own) g = Math.min(g, p.distanceTo(l.c) / l.r); return g; };
  const spray = (l, d, q, s, along, nrm) => {
    const o = l.c.clone().addScaledVector(d, l.r * q), g = gap(o, l), side = V().crossVectors(along, nrm).normalize(), n = V().crossVectors(side, along), b = pos.length / 3, cell = h.cells[Math.floor(R() * h.cells.length)], hue = J(0.42), rows = far ? 1 : 2, droop = 0.10 + 0.22 * R(), flip = R() < 0.5 ? -1 : 1, whole = o.clone().sub(mid).divide(rad);
    const ao = (0.42 + 0.58 * step(0.45, 1.0, q)) * (0.44 + 0.56 * step(0.74, 1.30, g)) * (0.74 + 0.26 * step(-0.9, 0.35, d.y)) * (0.80 + 0.20 * step(-0.8, 0.5, whole.y));
    const lit = far ? 0.45 + 0.62 * ao : ao, face = d.clone().multiplyScalar(0.80).addScaledVector(whole, 0.42); face.y += 0.10; o.addScaledVector(along, -s * 0.5);
    for (let j = 0; j <= rows; j++) for (const i of [-0.5, 0.5]) {
      const t = j / rows, p = o.clone().addScaledVector(along, s * t * 0.95).addScaledVector(side, i * s * 0.78).addScaledVector(n, -s * 0.10 * Math.abs(i) * 2); p.y -= droop * s * t * t; const o2 = face.clone().addScaledVector(p.clone().sub(l.c).divideScalar(l.r), 0.35).normalize();
      pos.push(p.x, p.y, p.z); nor.push(o2.x, o2.y, o2.z); uv.push((0.5 + i * 0.78 * flip) * (far ? 2 : 1), (0.965 - 0.95 * t) * (far ? 2 : 1)); av.push(cell + (far ? hue * 0.5 : hue), lit * (0.88 + 0.12 * t), 0.30 + 0.45 * t);
    }
    for (let j = 0; j < rows; j++) { const a = b + j * 2; idx.push(a, a + 1, a + 3, a, a + 3, a + 2); }
  };
  const trunk = new THREE.CatmullRomCurve3(h.trunk.map((p) => V(...p))), T = trunk.getPoints(far ? 6 : 16); tube(T, h.r[0], h.r[1], far ? 6 : 12, 0.55);
  { const f = T[0], k = trunk.getPoint(0.13); tube([f, f.clone().lerp(k, 0.35), f.clone().lerp(k, 0.65), k], h.r[0] * 1.75, h.r[0] * 0.9, far ? 6 : 12, 0.5); } // the foot of the trunk spreads into its roots
 
  const ends = [];
  for (const l of lobes) {
    // 主枝從樹幹斜上伸進葉簇中心，再分叉到葉簇表面
    const out = Math.hypot(l.c.x - mid.x, l.c.z - mid.z); let f = h.from; while (f < 0.94 && trunk.getPointAt(f).y < l.c.y - (0.35 + 0.25 * R()) * out - 0.35 * l.r) f += 0.02;
    const o = trunk.getPointAt(f), e = l.c.clone().add(V(0, l.r * 0.15, 0)), bend = o.clone().lerp(e, 0.5).add(V(J(0.14), -0.10 * out + J(0.1), J(0.14))), P = new THREE.QuadraticBezierCurve3(o, bend, e).getPoints(far ? 3 : 7), r = Math.max(0.03, h.r[0] * (0.46 - 0.26 * f) * (l.r < h.leaf * 1.21 ? 0.6 : 1)); tube(P, r, r * 0.24, far ? 3 : 7, 0, 0.2);
    if (!far) for (let k = 0; k < 7; k++) { const a = k * 2.399 + R(), y = -0.35 + 1.25 * k / 6, w = Math.sqrt(Math.max(0, 1 - y * y)), i = 3 + k % 4, at = P[i], to = l.c.clone().add(V(Math.cos(a) * w, y, Math.sin(a) * w).multiplyScalar(l.r * 0.86)), Q = new THREE.QuadraticBezierCurve3(at, at.clone().lerp(to, 0.5).add(V(J(0.1), -0.06, J(0.1))), to).getPoints(4); tube(Q, r * 0.36, r * 0.10, 4, 0, 0.4); ends.push(to); }
    // 葉枝像鱗片般鋪在葉簇表面，內層較疏較暗；被鄰簇蓋住的不畫
    const N = Math.round(h.dense * 12.57 * l.r * l.r * (far ? 0.21 : 1));
    for (const deepLayer of far ? [false] : [false, true]) for (let k = 0; k < N; k++) { // 外層先畫，內層被擋住的像素就不必再算
      if (!far && (k % 4 === 0) !== deepLayer) continue;
      const y = 1 - 2 * (k + 0.5) / N, w = Math.sqrt(1 - y * y), a = k * 2.39996 + J(0.25), d = V(Math.cos(a) * w, y, Math.sin(a) * w), inner = deepLayer, tip = !far && k % 13 === 5; if (y < -0.45 && R() < 0.45) continue;
      const q = (inner ? 0.50 + 0.25 * R() : 0.84 + 0.16 * R()) * (1 + 0.10 * Math.sin(d.x * 5.3 + l.c.y * 7) * Math.cos(d.z * 4.7 + l.c.x * 5) + 0.06 * Math.sin(d.y * 9 + d.x * 7)) + (tip ? 0.14 : 0); if (gap(l.c.clone().addScaledVector(d, l.r * q), l) < (inner ? 0.55 : 0.74)) continue;
      const t = V(J(1), J(0.7) + 0.30, J(1)); t.addScaledVector(d, -t.dot(d)).normalize(); const along = t.addScaledVector(d, tip ? 1.8 : 0.45 + 0.60 * R()).normalize(), nrm = d.clone().add(V(J(0.45), 0.2 + J(0.45), J(0.45))).normalize();
      spray(l, d, q, h.leaf * (0.78 + 0.5 * R()) * (far ? 1.95 : inner ? 1.25 : 1), along, nrm);
    }
  }
  if (h.under !== 0 && h.mid[1] > 5) for (let k = 0; k < (far ? 26 : 90); k++) { // low planting in the stone planter
    const a = R() * 6.28, q = Math.sqrt(R()) * 0.98, s = (far ? 0.6 : 0.34) * (0.8 + 0.5 * R()), o = V(Math.cos(a) * q, 0.60, Math.sin(a) * q), al = V(J(0.7), 0.75, J(0.7)).normalize(), side = V().crossVectors(al, V(J(1), 0.1, J(1))).normalize(), b = pos.length / 3, hue = J(0.4);
    for (let j = 0; j < 2; j++) for (const i of [-0.5, 0.5]) { const p = o.clone().addScaledVector(al, s * j).addScaledVector(side, i * s * 0.78); pos.push(p.x, p.y, p.z); nor.push(al.x * 0.5, 0.85, al.z * 0.5); uv.push(0.5 + i * 0.78, 0.90 - 0.88 * j); av.push(3 + hue, 0.42 + 0.5 * j, 0.06); }
    idx.push(b, b + 1, b + 3, b, b + 3, b + 2);
  }
  if (h.fruit && !far) for (let k = 0; k < h.fruit; k++) { const e = ends[Math.floor(k / 3) * 7 % ends.length].clone().add(V(J(0.09), J(0.05), J(0.09))); if (deep(e) < 0.45) continue; e.addScaledVector(e.clone().sub(mid).normalize(), 0.13); const s = 0.034 + 0.008 * R(), hue = R(), g = new THREE.IcosahedronGeometry(s, 1), p = g.attributes.position, b = pos.length / 3; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i); pos.push(e.x + x, e.y - 0.07 + y, e.z + z); nor.push(x / s, y / s, z / s); uv.push(hue, 0.5); av.push(-2, 0.6 + 0.4 * (0.5 - y / s / 2), 0.3); idx.push(b + i); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('aV', new THREE.Float32BufferAttribute(av, 3)); g.setIndex(idx); return g;
}
const tex = async (name, srgb, r) => { const t = new THREE.Texture(await shrinkBitmap(await readBitmap(new URL(`../textures/disc/${name}.webp`, import.meta.url), { premultiplyAlpha: 'none', colorSpaceConversion: 'none', imageOrientation: 'none' }), 1024)); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.flipY = false; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.anisotropy = 8; t.needsUpdate = true; return t; };
/** 葉枝材質：葉片各自的法線混入樹冠的圓弧法線，背光偏黃綠，蠟質微光，內層較暗 */
export function crownMaterial(shared, { air, light, depth = false }) {
  const m = depth ? new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide }) : new THREE.MeshLambertMaterial({ side: THREE.DoubleSide }); m.name = depth ? 'town-tree-depth' : 'town-tree';
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, shared); if (!depth) { air(s, 'vP'); light(s, 3.9, 0.36); s.fragmentShader = s.fragmentShader.replace('( 0.14 + 0.62 * th * th * th )', '( 0.10 + 1.25 * th * th ) * ( vV.x < -.5 ? 0. : smoothstep( .30, .92, vV.y ) )'); s.fragmentShader = s.fragmentShader.replace('irradiance += uFolAmb *', 'irradiance += uFolAmb * (vV.x > -.5 ? vec3(5.0, 4.9, 3.2) : vec3(3.9, 3.5, 2.9)) *'); }
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 aV; attribute vec4 iT; varying vec3 vP, vV; varying vec2 vU, vT;')
      .replace('#include <begin_vertex>', 'vec3 transformed = position; vU = uv; vV = aV; vT = iT.xy; vP = (instanceMatrix * vec4(transformed, 1.0)).xyz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      precision highp sampler2DArray; uniform sampler2DArray uKitA, uKitN; uniform sampler2D uTwA, uTwN; varying vec3 vP, vV; varying vec2 vU, vT; vec3 twN = vec3(0., 0., 1.); float twAo = 1.;
      vec2 twUv() { float c = floor(vV.x + .5); vec2 w = floor(vU); c = mod(c + w.x + 2. * w.y, 4.); return (vec2(mod(c, 2.), floor(c * .5)) + clamp(vU - w, .004, .996)) * .5; } // 遠景的一片含二乘二枝，葉子才不會變大
      vec4 twig(sampler2D t) { return textureGrad(t, twUv(), dFdx(vU) * .5, dFdy(vU) * .5); }
      float twCut(float a) { vec2 d = fwidth(vU) * 512.; return a * (1. + .035 * max(0., log2(max(d.x, d.y)))); }`)
      .replace('#include <map_fragment>', `{
        if (vV.x < -1.5) diffuseColor.rgb = mix(vec3(.36, .035, .025), vec3(.27, .30, .05), smoothstep(.35, .95, vU.x + .25 * vV.y - .2)) * vV.y;
        else if (vV.x < -.5) { vec3 b = texture(uKitA, vec3(vU, ${K.bark}.0)).rgb * (.45 + 5.5 * texture(uKitA, vec3(vU.x * .5 + vU.y * .11 + .3, vU.y * .29, ${K.bark}.0)).g); diffuseColor.rgb = b * mix(.45, 1.12, smoothstep(.03, .16, dot(b, vec3(.3, .59, .11)))) * mix(vec3(.86, .80, .72), vec3(.52, .66, .34), smoothstep(.2, .9, sin(vP.x * 2.3 + vP.y * 1.1) * .5 + .5) * .5) * vV.y; }
        else { vec4 a = twig(uTwA); ${depth ? 'if (twCut(a.a) < .50) discard;' : `float edge = 1.; { vec3 fx = dFdx(vP), fy = dFdy(vP), fn = cross(fx, fy); edge = abs(dot(fn, normalize(cameraPosition - vP))) / max(1e-9, length(fn)); } if (twCut(a.a) < mix(1.02, .50, smoothstep(.10, .38, edge))) discard;`} vec3 n = twig(uTwN).xyz; twN = vec3(n.xy * 2. - 1., 0.); twN.z = sqrt(max(.05, 1. - dot(twN.xy, twN.xy))); twAo = n.z;
          float age = (vV.x - floor(vV.x + .5)) * 1.1 + .5 + (vT.x - .5) * .5, l = dot(a.rgb, vec3(.3, .59, .11));
          diffuseColor.rgb = mix(vec3(l), a.rgb, .76) * mix(vec3(.60, .80, .72), vec3(1.0, .93, .66), smoothstep(.1, 1., age)) * vT.y * 1.16 * vV.y * (.58 + .42 * twAo) * (.80 + .42 * smoothstep(.03, .22, l)) * mix(vec3(.88, .98, 1.04), vec3(1.10, 1.02, .82), fract(vV.x * 7.13 + vV.y * 3.1)); }
      }`);
    if (!depth) s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', `
        vec3 normal = normalize(vNormal), nonPerturbedNormal = normal;
        { vec3 px = dFdx(vViewPosition), py = dFdy(vViewPosition); vec2 ux = dFdx(vU), uy = dFdy(vU); float det = ux.x * uy.y - ux.y * uy.x;
          if (abs(det) > 1e-12) { vec3 T = -normalize((px * uy.y - py * ux.y) * sign(det)), B = -normalize((py * ux.x - px * uy.x) * sign(det)), F = normalize(cross(px, py)); if (dot(F, vViewPosition) < 0.) F = -F;
            if (vV.x > -.5) { float up = dot(cross(T, -B), F) < 0. ? -1. : 1.; vec3 leaf = normalize(T * twN.x * up - B * twN.y * up + F * twN.z); normal = normalize(normal * .72 + leaf * 1.05); }
            else if (vV.x > -1.5) { vec3 b = texture(uKitN, vec3(vU, ${K.bark}.0)).xyz * 2. - 1.; float k = 3.4 * (1. - smoothstep(14., 60., length(vViewPosition))); normal = normalize(normal + k * (b.x * T + b.y * B)); } } }`)
      .replace('vec3 irradiance = ( saturate( fr', `if (vV.x > -.5 || vV.x < -1.5) { vec3 hv = normalize(directLight.direction + geometryViewDir); reflectedLight.directDiffuse += directLight.color * saturate(fr) * (.030 * pow(saturate(dot(geometryNormal, hv)), 22.) + .034 * pow(1. - saturate(dot(geometryNormal, geometryViewDir)), 3.)) * vV.y; }
        vec3 irradiance = ( saturate( fr`);
  };
  m.customProgramCacheKey = () => `f015-town-tree-${depth ? 1 : 0}-17`; m.visible = false; return m;
}
export async function loadTwigs(renderer, shared, mats) { const [a, n] = await Promise.all([tex('twigs_a', true, renderer), tex('twigs_n', false, renderer)]); shared.uTwA.value = a; shared.uTwN.value = n; for (const m of mats) m.visible = true; }
/** 依區塊分組，畫面外的整塊略過；遠處的樹換成片數較少的版本 */
export function plantCrowns(crowns, items, material, depth, group) {
  const made = [], by = new Map(); for (const i of items) if (crowns.has(i.n)) { const v = Math.abs(Math.sin(i.m[12] * 12.99 + i.m[14] * 78.2) * 437.5) % 1, kind = Math.floor(v * 3), k = `${i.n}|${kind}|${Math.floor(i.m[12] / BLOCK)}|${Math.floor(i.m[14] / BLOCK)}`; (by.get(k) ?? by.set(k, []).get(k)).push({ i, v }); }
  const shapes = new Map(), M = new THREE.Matrix4(), S = new THREE.Matrix4(), shape = (n, kind, far) => { const k = `${n}|${kind}|${far}`; if (!shapes.has(k)) shapes.set(k, grow(crowns.get(n), 4177 + 911 * kind + n.length * 37, far)); return shapes.get(k); };
  for (const [k, list] of by) {
    const [n, kind] = k.split('|'), N = list.length, pair = [0, 1].map((far) => {
      const base = shape(n, +kind, far), g = new THREE.BufferGeometry(); g.index = base.index; for (const a in base.attributes) g.setAttribute(a, base.attributes[a]);
      const tint = new Float32Array(N * 4), me = new THREE.InstancedMesh(g, material, N);
      list.forEach(({ i, v }, q) => { me.setMatrixAt(q, M.fromArray(i.m).multiply(S.makeScale(0.93 + 0.15 * (v * 5.7 % 1), 0.92 + 0.18 * (v * 9.1 % 1), 0.93 + 0.15 * (v * 5.7 % 1)))); tint.set([v * 7.3 % 1, 0.86 + 0.24 * (v * 3.1 % 1), i.m[12], i.m[14]], q * 4); });
      g.setAttribute('iT', new THREE.InstancedBufferAttribute(tint, 4)); me.name = `disc-crown-${n}-${far}`; me.customDepthMaterial = depth; me.castShadow = me.receiveShadow = true; me.computeBoundingSphere(); return me;
    }), lod = new THREE.Group(); lod.name = `disc-crowns-${n}`; lod.add(...pair); pair[0].visible = !LITE; pair[1].visible = LITE;
    // 每棵樹各自依距離換版本：同一區塊裡只有走近的那幾棵用細緻的樹冠
    const mats = pair[0].instanceMatrix.array.slice(), tints = pair[0].geometry.attributes.iT.array.slice(), fine = new Uint8Array(N).fill(2), at = V(1e9);
    if (!LITE) lod.choose = (camera) => {
      const e = camera.matrixWorld.elements; if ((e[12] - at.x) ** 2 + (e[13] - at.y) ** 2 + (e[14] - at.z) ** 2 < 2.25) return; at.set(e[12], e[13], e[14]);
      let changed = false; for (let q = 0; q < N; q++) { const o = q * 16, f = Math.hypot(e[12] - mats[o + 12], e[13] - mats[o + 13] - 3, e[14] - mats[o + 14]) < FAR + (fine[q] === 1 ? 5 : 0) ? 1 : 0; if (f !== fine[q]) { fine[q] = f; changed = true; } }
      if (!changed) return; const c = [0, 0];
      for (let q = 0; q < N; q++) { const w = fine[q] ? 0 : 1, p = pair[w], t = c[w]++; p.instanceMatrix.array.set(mats.subarray(q * 16, q * 16 + 16), t * 16); p.geometry.attributes.iT.array.set(tints.subarray(q * 4, q * 4 + 4), t * 4); }
      pair.forEach((p, w) => { p.count = c[w]; p.visible = c[w] > 0; p.instanceMatrix.needsUpdate = p.geometry.attributes.iT.needsUpdate = true; });
    };
    group.add(lod); made.push(lod);
  }
  return () => { for (const l of made.splice(0)) { l.removeFromParent(); for (const p of l.children) { p.geometry.dispose(); p.dispose(); } } };
}
