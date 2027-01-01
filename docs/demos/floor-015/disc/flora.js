// 圓盤植被：草、石楠、蕨、蘆葦、麥田與石塊由 GPU 依高度場與分布圖就地生成；樹木近處用網格、遠處用執行期烘焙的影像板。
// 同一個整數雜湊同時決定畫面上的樹與碰撞，CPU 不需保存樹木清單。
// ai_assisted: true
import { FoliageWindow } from './foliage-window.js';
import { rockGrid, spacing, selectRocks } from './rock-cells.js';
import { span } from './ground-contact.js';
import { canopyCells, pickCanopy, canopyDither, farLeaves, treeRoots } from './canopy.js';
import * as THREE from 'three';
import { field, fieldHeight, FIELD_N as N, CELL, DISC_R, CORE_R } from './field.js';
import { TREE_CELL, treeCell } from './scatter.js';
export { TREE_CELL, treeCell, treeBlocks, rockCell, rockPush } from './scatter.js';
import { FIELD_GLSL } from './terrain.js';
import { KIT_INDEX as K } from './kit-layers.js';
import { applyAir } from './air.js';
import { plantCrowns, crownMaterial, loadTwigs } from './crowns.js';
import { trackAsset } from '../arrival.js'; // 樹葉貼圖到齊才算城鎮載入完
import { sight } from '../sight.js';
import { readBitmap } from './files.js';
import { treadUniforms, TREAD_GLSL } from './tread.js';
import { bladeClump, BLADE_GLSL, TURF_MARK } from './blades.js';
import { LITE, shrinkBitmap } from '../phone-lite.js';
export const NEAR = 118;
const LEAF_GLSL = /* glsl */`uniform sampler2D uLf0, uLf1; vec4 leafTex(vec2 uv, float cell) { float c = mod(cell, 8.0); vec2 q = (vec2(mod(c, 4.0), floor(c / 4.0)) + clamp(uv, 0.004, 0.996)) / vec2(4.0, 2.0); vec4 a = cell < 7.5 ? texture(uLf0, q) : texture(uLf1, q); vec2 d = fwidth(uv) * 512.0; a.a *= 1.0 + 0.28 * max(0.0, log2(max(d.x, d.y))); return a; }
`;
const TREE_GLSL = /* glsl */`uint th(ivec2 c) { uvec2 p = uvec2(c + 32768); uint h = p.x * 374761393u + p.y * 668265263u; h = (h ^ (h >> 13)) * 1274126177u; return h ^ (h >> 16); }
bool treeCell(ivec2 c, out vec3 pos, out float yaw, out float sc, out int sp) { uint h = th(c); vec4 r = vec4(float(h & 255u), float((h >> 8) & 255u), float((h >> 16) & 255u), float(h >> 24)) / 255.0; vec2 w = (vec2(c) + 0.1 + 0.8 * r.yz) * ${TREE_CELL.toFixed(1)}; float d2 = dot(w, w); if (d2 > ${((DISC_R - 45) ** 2).toFixed(1)} || d2 < ${((CORE_R + 14) ** 2).toFixed(1)}) return false; ivec2 t = ivec2(floor((w + ${DISC_R.toFixed(1)}) / ${CELL.toFixed(8)})); vec4 q = texelFetch(uCt, t, 0); if (q.r > 0.15 || q.g > 0.1) return false; float p = q.b * 0.84 + 0.016; if (r.x >= p) return false; vec2 g = texelFetch(uNt, t, 0).rg * 2.0 - 1.0; if (dot(g, g) > 0.36) return false; float y = discH(w); if (y < 24.0) return false; pos = vec3(w.x, y, w.y); yaw = r.w * 6.2831853; sc = 0.72 + 0.62 * fract(r.w * 7.0 + r.y); float s = fract(r.w * 13.0 + r.z); sp = y > 88.0 ? (s < 0.72 ? 0 : 1) : (s < 0.34 ? 0 : s < 0.56 ? 1 : s < 0.78 ? 2 : 3); return true; }
`;
const fr = (x) => x - Math.floor(x);
class Mesh0 { constructor() { this.p = []; this.n = []; this.u = []; this.v = []; this.i = []; }
  quad(P, Nn, cell, ao, sway) { const b = this.p.length / 3; P.forEach((p, k) => { this.p.push(...p); this.n.push(...(Nn[k] || Nn[0])); this.u.push(k === 0 || k === 3 ? 0 : 1, k < 2 ? 1 : 0); this.v.push(cell, Array.isArray(ao) ? ao[k] : ao, sway); }); this.i.push(b, b + 1, b + 2, b, b + 2, b + 3); }
  tube(pts, cell, seg = 7) { const b = this.p.length / 3; let L = 0; pts.forEach(([x, y, z, r], k) => { if (k) L += Math.hypot(x - pts[k - 1][0], y - pts[k - 1][1], z - pts[k - 1][2]); for (let s = 0; s <= seg; s++) { const a = s / seg * 6.2831853; this.p.push(x + Math.cos(a) * r, y, z + Math.sin(a) * r); this.n.push(Math.cos(a), 0.1, Math.sin(a)); this.u.push(s / seg * Math.max(1, Math.round(r * 5)), L / 1.4); this.v.push(cell, 0.62 + 0.38 * Math.min(1, k / 2), y * 0.02); } }); for (let k = 0; k < pts.length - 1; k++) for (let s = 0; s < seg; s++) { const q = b + k * (seg + 1) + s; this.i.push(q, q + seg + 1, q + 1, q + 1, q + seg + 1, q + seg + 2); } }
  geo() { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(this.u, 2)); g.setAttribute('aV', new THREE.Float32BufferAttribute(this.v, 3)); g.setIndex(this.i); return g; } }
const norm = (v) => { const l = Math.hypot(...v) || 1; return v.map((a) => a / l); };
export function buildTree(sp, lod = 0) {
  let sd = 77 + sp * 13; const R = () => (sd = (sd * 48271) % 2147483647) / 2147483647, m = new Mesh0(), cardN = (p, c) => norm([p[0] - c[0], (p[1] - c[1]) * 0.8 + 0.7, p[2] - c[2]]);
  const clump = (c, s, cell, n, cen, ao) => { for (let k = 0; k < n; k++) { const a = R() * 6.283, e = (k / n - 0.5) * 1.9 + (R() - 0.5) * 0.5, ux = [Math.cos(a), 0, Math.sin(a)], up = [-Math.sin(a) * Math.sin(e), Math.cos(e), Math.cos(a) * Math.sin(e)], q = (i, j) => [c[0] + (ux[0] * i + up[0] * j) * s, c[1] + (ux[1] * i + up[1] * j) * s, c[2] + (ux[2] * i + up[2] * j) * s], P = [q(-0.5, -0.5), q(0.5, -0.5), q(0.5, 0.5), q(-0.5, 0.5)]; m.quad(P, P.map((p) => cardN(p, cen)), cell, P.map((p) => ao * (0.72 + 0.28 * Math.min(1, Math.max(0, (p[1] - c[1]) / s + 0.5)))), 0.35 + c[1] * 0.05); } };
  if (sp === 0) { const H = 13.5; m.tube([[0, -0.6, 0, 0.36], [0, 0.4, 0, 0.27], [0.04, H * 0.5, 0, 0.15], [0, H, 0, 0.02]], -11, lod ? 4 : 8); const st = lod ? 1.05 : 0.5; for (let y = 1.1; y < H - 0.3; y += st * (0.75 + 0.5 * R())) { const t = y / H, L = 3.1 * (1 - t) ** 0.82 + 0.34, c = lod ? 4 : 6, a0 = R() * 6.283; for (let k = 0; k < c; k++) { const a = a0 + k / c * 6.283 + (R() - 0.5) * 0.5, l = L * (0.8 + 0.4 * R()) * (lod ? 1.15 : 1), w = l * (lod ? 0.55 : 0.42), ca = Math.cos(a), sa = Math.sin(a), dr = 0.22 + 0.34 * (1 - t), mid = [ca * l * 0.55, y + l * 0.10 * (1 - dr), sa * l * 0.55], tip = [ca * l, y - l * dr, sa * l], ti = (R() - 0.5) * 0.5, s = [-sa * w, ti * w, ca * w]; const A = [0, y + 0.1, 0], add = (p, k2) => [p[0] + s[0] * k2, p[1] + s[1] * k2, p[2] + s[2] * k2], nm = (p) => norm([p[0] * 0.8, 0.9 + (p[1] - y) * 0.1, p[2] * 0.8]), b = m.p.length / 3, V = [[add(A, -1), 0, 0, 0.38], [add(A, 1), 0, 1, 0.38], [add(mid, 1), 0.55, 1, 0.8], [add(mid, -1), 0.55, 0, 0.8], [add(tip, 1), 1, 1, 1], [add(tip, -1), 1, 0, 1]]; V.forEach(([p, u, v, ao]) => { m.p.push(...p); m.n.push(...nm(p)); m.u.push(u, v); m.v.push(4, ao * (0.62 + 0.38 * t), 0.2 + u * 0.5); }); m.i.push(b, b + 1, b + 2, b, b + 2, b + 3, b + 3, b + 2, b + 4, b + 3, b + 4, b + 5); } } }
  else if (sp === 1) { const H = 12; m.tube([[0, -0.6, 0, 0.36], [0.1, 0.5, 0, 0.26], [0.35, H * 0.45, 0.1, 0.20], [0.15, H * 0.75, 0.25, 0.13], [0.3, H, 0.1, 0.04]], -11, lod ? 4 : 8); const n = lod ? 13 : 24; for (let k = 0; k < n; k++) { const t = 0.44 + 0.58 * ((k + R()) / n), a = k * 2.4 + R(), r = (3.0 * Math.sin(Math.min(1, (1.12 - t) * 1.9) * 1.57)) * (0.45 + 0.6 * R()), c = [0.2 + Math.cos(a) * r, H * t + 0.4, 0.15 + Math.sin(a) * r]; if (!lod) m.tube([[0.25, H * t - 0.9, 0.15, 0.06], [c[0], c[1], c[2], 0.02]], -11, 3); clump(c, lod ? 3.1 : 2.5, 5, lod ? 3 : 5, [0.2, H * 0.66, 0.1], 0.72 + 0.28 * t); } }
  else { const b = sp === 2, H = b ? 10.5 : 8, tr = b ? 12 : -11; m.tube(b ? [[0, -0.6, 0, 0.21], [0.05, 0.5, 0, 0.16], [0.3, H * 0.5, 0.1, 0.11], [0.15, H * 0.95, 0.2, 0.03]] : [[0, -0.6, 0, 0.52], [0.05, 0.6, 0, 0.36], [0.3, H * 0.36, 0.1, 0.28], [0.1, H * 0.7, 0.3, 0.10]], tr, lod ? 4 : 8); const n = lod ? 15 : 34; for (let k = 0; k < n; k++) { const t = b ? 0.30 + 0.70 * ((k + R()) / n) : 0.36 + 0.60 * ((k + R()) / n), a = k * 2.4 + R(), r = (b ? 2.0 : 3.6) * Math.sqrt(Math.max(0.05, 1 - ((t - 0.62) / 0.44) ** 2)) * (0.5 + 0.55 * R()), c = [0.15 + Math.cos(a) * r, H * t, 0.15 + Math.sin(a) * r]; if (!lod && k % 2 === 0) m.tube([[0.2, H * (t - 0.12), 0.12, b ? 0.045 : 0.09], [c[0], c[1], c[2], 0.015]], tr, 3); clump(c, (b ? 1.7 : 2.3) * (lod ? 1.35 : 1), 6, lod ? 3 : 4, [0.15, H * 0.6, 0.15], 0.62 + 0.38 * t); } }
  if (!lod) treeRoots(m,sp);
  return m.geo();
}
const SPT = [[0.86, 0.92, 0.80], [1.0, 1.0, 0.92], [1.22, 1.14, 0.80], [0.92, 0.92, 0.74]];
/** 葉片受光：背光面透光、樹冠自影不全黑、補上 Lambert 沒有的天空環境光 */
const SHD = THREE.ShaderChunk;
function foliageLight(s, back = 1, leak = 0.24, sky = 1) {
  s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 uFolAmb;')
    .replace('#include <lights_lambert_pars_fragment>', SHD.lights_lambert_pars_fragment.replace('vec3 irradiance = dotNL * directLight.color;', `float fr = dot( geometryNormal, directLight.direction ), th = saturate( - dot( geometryViewDir, directLight.direction ) ); vec3 irradiance = ( saturate( fr * 0.86 + 0.14 ) + saturate( 0.35 - 0.65 * fr ) * ( 0.14 + 0.62 * th * th * th ) * ${back.toFixed(2)} * vec3( 1.15, 1.18, 0.50 ) ) * directLight.color;`))
    .replace('#include <lights_fragment_begin>', SHD.lights_fragment_begin.replaceAll('? getShadow(', `? ${leak.toFixed(2)} + ${(1 - leak).toFixed(2)} * getShadow(`))
    .replace('#include <lights_fragment_maps>', `#include <lights_fragment_maps>\nirradiance += uFolAmb * ${sky.toFixed(2)} * ( 0.64 + 0.36 * inverseTransformDirection( normal, viewMatrix ).y );`);
}
export class DiscFlora {
  constructor(renderer, kitU, tex, leaf) {
    this.r = renderer; this.U = { uFolAmb: { value: new THREE.Vector3(0.50, 0.68, 0.86) }, uLf0: { value: leaf[0] }, uLf1: { value: leaf[1] }, uH: { value: tex.ht }, uNt: { value: tex.nt }, uCt: { value: tex.ct }, uKitA: kitU.uKitA, uKitN: kitU.uKitN, uTime: kitU.uTime, uTide: kitU.uTide, uWet: kitU.uWet, uEye: { value: new THREE.Vector3() }, uSp: { value: SPT.map((c) => new THREE.Vector3(...c)) } };
    Object.assign(this.U, tex.footprints, treadUniforms);
    this.windows = [];
    this.group = new THREE.Group(); this.group.name = 'disc-flora'; this.rings = []; this.density = 1; this._cell = null; this._trees();
    // 三片一叢、向外傾倒的草片：俯視時看到葉面而不是十字線
    const tuft = (n, lean, off, seg) => { const p = [], N = [], uv = [], av = [], ix = []; for (let k = 0; k < n; k++) { const a = (k / n) * Math.PI * 2 + 0.4 * Math.sin(k * 5.1), c = Math.cos(a), s = Math.sin(a), w = 0.5 * (0.88 + 0.2 * Math.sin(k * 3.7)), b = p.length / 3; for (let j = 0; j <= seg; j++) { const t = j / seg, d = off + lean * Math.pow(t, 1.45), y = t * (1 - 0.10 * lean * t); for (const u of [-1, 1]) { p.push(c * d - s * w * u, y, s * d + c * w * u); N.push(0, 1, 0); uv.push(u * 0.5 + 0.5, 1 - t); av.push(0, 0.45 + 0.55 * t, 1); } if (j) { const q = b + j * 2; ix.push(q - 2, q - 1, q + 1, q - 2, q + 1, q); } } } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('aV', new THREE.Float32BufferAttribute(av, 3)); g.setIndex(ix); return g; };
    this.ring('grass', tuft(3, 0.42, 0.02, 2), 0.54, 164, 0); this.ring('blades', bladeClump(LITE ? 12 : 26, 0.40), 0.44, 96, 0, true); this.ring('grassFar', tuft(3, 0.30, 0.04, 1), 1.55, 148, 1); this.ring('plants', tuft(3, 0.26, -0.02, 2), 2.3, 116, 2);
    const rawIco = new THREE.IcosahedronGeometry(1, 1), rp = rawIco.attributes.position, ru = rawIco.attributes.uv;
    const vMap = new Map(), posArr = [], uvArr = [], idxArr = [];
    for (let i = 0; i < rp.count; i++) {
      const x = rp.getX(i), y = rp.getY(i), z = rp.getZ(i), key = `${Math.round(x * 1e4)},${Math.round(y * 1e4)},${Math.round(z * 1e4)}`;
      let id = vMap.get(key);
      if (id === undefined) {
        id = posArr.length / 3; vMap.set(key, id);
        const sc = 1 + Math.sin(x * 3.1 + 1) * Math.cos(z * 2.7) * 0.18 + Math.sin(y * 5.3 + x * 4.1) * 0.08;
        posArr.push(Math.max(-0.82, Math.min(0.86, x * sc)), Math.min(0.62, y * sc * 0.72), Math.max(-0.85, Math.min(0.80, z * sc)));
        uvArr.push(ru ? ru.getX(i) : 0, ru ? ru.getY(i) : 0);
      }
      idxArr.push(id);
    }
    rawIco.dispose();
    const ico = new THREE.BufferGeometry();
    ico.setAttribute('position', new THREE.Float32BufferAttribute(posArr, 3));
    ico.setAttribute('uv', new THREE.Float32BufferAttribute(uvArr, 2));
    ico.setIndex(idxArr); ico.computeVertexNormals();
    ico.setAttribute('aV', new THREE.Float32BufferAttribute(new Float32Array((posArr.length / 3) * 3).fill(1), 3));
    this.ring('rocks', ico, spacing, rockGrid, 3);
    this.rocks = this.rings.at(-1).geometry;
    this.rockWindow = new FoliageWindow(this.rocks,spacing,rockGrid);
    this.rockMask = new Uint8Array(rockGrid**2);
    this.rocks.attributes.iC.setUsage(THREE.DynamicDrawUsage);
  }
  ring(name, geo, sp, n, mode, blade = false) {
    const g = new THREE.InstancedBufferGeometry(); g.index = geo.index; for (const k in geo.attributes) g.setAttribute(k, geo.attributes[k]); const c = new Float32Array(n * n * 2), o = []; for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) o.push([i, j]); let sd = 9176; for (let k = o.length - 1; k > 0; k--) { sd = (sd * 48271) % 2147483647; const q = sd % (k + 1), t = o[k]; o[k] = o[q]; o[q] = t; } /* 打亂順序，降低密度時才會均勻變稀 */ o.forEach((q, k) => { c[k * 2] = q[0]; c[k * 2 + 1] = q[1]; }); g.setAttribute('iC', new THREE.InstancedBufferAttribute(c, 2)); g.instanceCount = n * n;
    if (mode !== 3) {
      g.attributes.iC.setUsage(THREE.DynamicDrawUsage);
      this.windows.push(new FoliageWindow(g,sp,n));
    }
    const rock = mode === 3, m = rock ? new THREE.MeshStandardMaterial({ roughness: 0.9 }) : new THREE.MeshLambertMaterial({ side: THREE.DoubleSide, alphaTest: 0.42 }); m.name = `disc-${name}`;
    m.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, this.U); applyAir(s, 'vP');
      s.vertexShader = s.vertexShader.replace('#include <common>', /* glsl */`#include <common>
        uniform sampler2D uContact; uniform vec2 uContactCentre;
        attribute vec2 iC; attribute vec3 aV; uniform vec3 uEye; uniform float uTide; varying vec3 vP, vT; varying vec2 vU; varying vec2 vC; ${rock ? 'varying vec3 vO, vON;' : `varying vec3 vG;${mode === 1 ? '' : TREAD_GLSL}${blade ? BLADE_GLSL : ''}`}
        ${FIELD_GLSL}
        uint fh(ivec2 c) { uvec2 p = uvec2(c + 65536); uint h = p.x * 374761393u + p.y * 668265263u; h = (h ^ (h >> 13)) * 1274126177u; return h ^ (h >> 16); }`)
        .replace('#include <beginnormal_vertex>', /* glsl */`
        vec2 cc = iC + ${n.toFixed(1)} * floor((floor(uEye.xz / ${sp.toFixed(3)}) - iC) / ${n.toFixed(1)} + 0.5); uint hh = fh(ivec2(cc) + ${mode * 977}); vec4 rn = vec4(float(hh & 255u), float((hh >> 8) & 255u), float((hh >> 16) & 255u), float(hh >> 24)) / 255.0; vec2 w = (cc + rn.xy) * ${sp.toFixed(3)}; float dist = distance(w, uEye.xz), RR = ${(sp * n * 0.5).toFixed(2)}, k = 1.0 - smoothstep(RR * 0.72, RR * 0.98, dist);
        ${mode === 1 ? 'k *= smoothstep(24.0, 42.0, dist);' : mode === 0 ? '' : ''} float rad2 = dot(w, w); if (rad2 < ${((CORE_R + 3) ** 2).toFixed(1)} || rad2 > ${((DISC_R - 12) ** 2).toFixed(1)}) k = 0.0;
        if (k > 0.0) { float _y0 = texelFetch(uH, ivec2(clamp((w + ${DISC_R.toFixed(1)}) / ${CELL.toFixed(8)}, 0.0, ${(N - 1).toFixed(1)})), 0).r; vec4 _fc = projectionMatrix * modelViewMatrix * vec4(w.x, _y0 + 1.0, w.y, 1.0); float _pad = ${rock ? '6.0' : '5.0'}; if (_fc.w < -_pad || abs(_fc.x) > max(_fc.w, 0.0) * 1.15 + _pad * (abs(projectionMatrix[0][0]) + 1.0) || abs(_fc.y) > max(_fc.w, 0.0) * 1.15 + _pad * (abs(projectionMatrix[1][1]) + 1.0)) k = 0.0; }
        vec3 objectNormal = vec3(0.0, 1.0, 0.0), dpos = vec3(0.0); vC = vec2(0.0); vT = vec3(1.0); ${rock ? '' : 'vG = vec3(0.0);'}
        if (k > 0.0) {
          float y = discH(w); vec2 g = textureLod(uNt, discUv(w), 0.0).rg * 2.0 - 1.0; vec3 tn = vec3(g.x, sqrt(max(0.02, 1.0 - dot(g, g))), g.y); float slope = length(g) / tn.y; vec4 q = textureLod(uCt, discUv(w), 0.0); float m0 = n2(w / 210.0), m1 = n2(w / 61.0), m2 = n2(w / 17.0); float land = smoothstep(19.0, 21.0, y), sx = 1.0, sy = 1.0; float cell = 0.0; ${rock ? '' : 'vG = groundTone(q, m0, m1, m2) * underGrass(dist);'}
          ${mode < 2 ? /* glsl */`float road = smoothstep(0.26, 0.60, q.r + (rn.z - 0.5) * 0.24), edge = 1.0 - smoothstep(0.03, 0.46, q.r); float dens = land * (1.0 - road) * (1.0 - smoothstep(0.55, 0.85, slope)); float dry = smoothstep(0.44, 0.84, m1 * 0.6 + m2 * 0.4 + (rn.w - 0.5) * 0.35); cell = dry > 0.5 ? 1.0 : (rn.w > 0.70 ? 14.0 : 0.0); float cl = n2(w * 0.55); sx = 0.78 + 0.55 * rn.z; sy = (0.26 + 0.46 * rn.w * (0.4 + m2) + 0.10 * dry) * (0.84 + 0.34 * cl); float worn = edge * (1.0 - 0.75 * road); sx *= 0.50 + 0.50 * worn; sy *= 0.26 + 0.74 * worn; dens *= 0.74 + 0.26 * edge; vT = grassTint(m0, m1, m2) * (0.9 + 0.3 * rn.z) * (cell == 1.0 ? 0.92 : ${blade ? '1.0' : '1.50'}); /* 綠草的貼圖比枯草暗得多，不提亮的話樹蔭下是一片黑 */
          float mar = (1.0 - land) * smoothstep(2.6, 3.8, y); if (mar > 0.3) { dens = 0.55 * mar * (1.0 - road) * (1.-smoothstep(.28,.58,slope)); cell = 1.0; sy *= 1.25; vT = vec3(0.86, 0.84, 0.66); }
          if (q.b > 0.25) { sy *= 0.72; vT *= 0.80; dens *= 1.0 - 0.45 * q.b; } if (q.a > 0.45) dens *= 0.6; if (q.g > 0.1) { float ty = floor(texelFetch(uCt, ivec2((w + ${DISC_R.toFixed(1)}) / ${CELL.toFixed(8)}), 0).g * 5.0 + 0.5); dens = ty > 0.5 && ty < 3.5 ? 0.96 : 0.0; cell = ty < 2.5 ? 9.0 : 10.0; sy = ty < 2.5 ? 0.92 + 0.24 * rn.w : 0.46 + 0.1 * rn.w; sx = ty < 2.5 ? 0.95 : 0.62; vT = ty < 2.5 ? vec3(0.80, 0.78, 0.66) * (0.86 + 0.28 * m2) : vec3(0.95, 1.10, 0.95); vG = vec3(0.060, 0.044, 0.024); }
          k *= step(rn.x * 0.98 + 0.01, dens) * (1.-smoothstep(.62,.84,slope)); ${mode ? '' : 'float turf = q.g > 0.1 || mar > 0.3 ? 0.0 : 1.0;'} ${mode ? '' : blade ? 'k *= turf; sx = (0.92 + 0.22 * rn.z) * (0.72 + 0.28 * worn); sy = (0.24 + 0.20 * m2 + 0.12 * rn.w + 0.06 * dry) * (0.30 + 0.70 * worn) * (q.b > 0.25 ? 0.8 : 1.0);' : 'k *= mix(1.0, smoothstep(13.0, 19.0, dist), turf);'} ${mode === 1 ? 'sx *= 2.0; sy *= 1.15;' : ''}` : mode === 2 ? /* glsl */`
          float dens = 0.0; float a = rn.z; vT = vec3(0.95 + 0.2 * rn.w); float free = (1.0 - smoothstep(0.1, 0.3, q.r)) * (1.0 - step(0.1, q.g)) * (1.0 - smoothstep(0.7, 1.0, slope));
          if (y > 20.0) { if (q.a > 0.30 && a < 0.85) { dens = 0.92 * smoothstep(0.25, 0.55, q.a); cell = a < 0.82 ? 2.0 : 15.0; vT *= a < 0.82 ? vec3(0.86, 0.90, 0.80) : vec3(0.72, 0.76, 0.66); sx = 1.5 + 0.8 * rn.w; sy = 0.55 + 0.45 * rn.w; if (cell > 10.0) { sy *= 1.9; sx *= 1.2; } } else if (q.b > 0.3) { dens = 0.55; cell = a < 0.75 ? 7.0 : 10.0; sx = 1.5; sy = 0.75 + 0.4 * rn.w; vT *= 0.85; } else { dens = 0.30 * smoothstep(0.35, 0.7, m2) + 0.05; cell = a < 0.80 ? 8.0 : a < 0.95 ? 7.0 : 10.0; sx = 1.1; sy = 0.55 + 0.3 * rn.w; if (cell > 10.0) { sx = 2.0; sy = 1.5; } } }
          else if (y > 2.6 && slope < 0.4) { dens = 0.75 * smoothstep(0.32, 0.55, m2); cell = 3.0; sx = 1.8; sy = 1.7 + 0.9 * rn.w; if (y > 9.0) { dens = 0.12; cell = 11.0; sx = 1.0; sy = 0.4; } } else if (y > 0.6 && slope < 0.3) { dens = 0.06; cell = 11.0; sx = 1.2; sy = 0.38; }
          k *= free * step(rn.x, dens);` : /* glsl */`
          float dens = 0.035 + 0.20 * smoothstep(0.35, 0.8, slope) + (1.0 - land) * (0.10 + 0.5 * smoothstep(0.12, 0.4, slope)) + 0.10 * smoothstep(0.55, 0.8, n2(w / 38.0)); dens *= (1.0 - smoothstep(0.1, 0.25, q.r)) * (1.0 - step(0.1, q.g)) * smoothstep(-3.5, -1.0, y); k *= step(rn.x, dens) * (1.0 - smoothstep(0.64, 0.85, slope)); float s3 = 0.16 + 1.15 * pow(rn.z, 4.0); sx = s3 * (0.8 + 0.5 * rn.w); sy = s3; cell = m0 > 0.52 ? ${K.cliff_dark}.0 : ${K.cliff_pale}.0;`}
          ${rock ? '' : `// Reuse the actual contact field; do not grow grass through props.
          vec2 footprint = (w-uContactCentre)/${span}.0+.5;
          if (k>0. && dist<49.) {
            float base = textureLod(uContact,footprint,0.).r;
            k *= 1.-smoothstep(.11,.32,base)*(1.-smoothstep(36.,49.,dist));
          }`}
          float an = rn.w * 6.2831853 + rn.y * 3.0, ca = cos(an), sa = sin(an); vec3 lp = position * vec3(sx, sy, sx) * k; ${blade ? 'lp.xz += bladeSide(aV, dist) * min(1.0, k * 3.0);' : ''} ${rock ? 'vO = position * vec3(sx, sy, sx); vON = normal;' : ''} lp.xz = mat2(ca, sa, -sa, ca) * lp.xz;
          ${rock ? 'objectNormal = normal; objectNormal.xz = mat2(ca, sa, -sa, ca) * objectNormal.xz; lp.y -= sy * 0.12;' : `${mode === 1 ? '' : `if (dist < 34.0) { vec2 root = ${blade ? 'mat2(ca, sa, -sa, ca) * (uv * sx)' : 'vec2(0.0)'}; vec3 td = treadAt(vec3(w.x + root.x, y, w.y + root.y)); float up = position.y; lp.xz += td.xy * up * sy * ${mode === 0 ? '0.95' : '0.45'} * k; lp.y *= 1.0 - ${mode === 0 ? '0.72' : '0.30'} * max(0.0, td.z); vT *= 1.0 - 0.14 * max(0.0, td.z); }`} objectNormal = normalize(tn + vec3(position.x, 0.0, position.z) * ${blade ? '0.18' : '0.35'}); lp.y -= 0.03 * sy;`}
          lp.y -= dot(lp.xz, tn.xz) / tn.y; dpos = vec3(w.x, y, w.y) + lp; vC = vec2(${blade ? 'bladeHue(aV.x)' : 'cell'}, aV.y);
        }`)
        .replace('#include <begin_vertex>', 'vec3 transformed = dpos; vP = dpos; vU = uv;')
        .replace('#include <project_vertex>', '#include <project_vertex>\nif (k <= 0.0) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', /* glsl */`#include <common>
        varying vec3 vP, vT; varying vec2 vU; varying vec2 vC; uniform float uTide, uWet; ${rock ? '' : 'varying vec3 vG;'} ${rock ? `precision highp sampler2DArray; uniform sampler2DArray uKitA, uKitN; varying vec3 vO, vON; float gRk;` : LEAF_GLSL}`)
        .replace('#include <map_fragment>', rock ? /* glsl */`{ vec3 b = pow(abs(normalize(vON)), vec3(3.0)); b /= b.x + b.y + b.z; vec4 a = texture(uKitA, vec3(vO.zy * 0.45, vC.x)) * b.x + texture(uKitA, vec3(vO.xz * 0.45, vC.x)) * b.y + texture(uKitA, vec3(vO.xy * 0.45, vC.x)) * b.z; float bedding = sin(vP.y*16.+a.g*9.+sin(vP.x*1.4+vP.z*.92));
          float moss = smoothstep(0.55, 0.9, normalize(vON).y+.13*bedding) * step(20.0, vP.y);
          a.rgb *= .87+.19*smoothstep(-.8,.52,bedding); vec3 c = mix(a.rgb * 0.95, a.rgb * vec3(0.62, 0.68, 0.40), moss * 0.7); float wt = 1.0 - smoothstep(uTide + 0.1, uTide + 0.9, vP.y); c *= mix(1.0, 0.58, wt); if (vP.y < 18.5) c *= vec3(0.78, 0.82, 0.70); diffuseColor.rgb = c; gRk = mix(0.9, 0.35, wt); }` : blade ? /* glsl */`{ float t = vC.y; vec3 body = mix(vG * 1.35, vec3(0.135, 0.150, 0.046), 0.55) * dot(vT, vec3(0.5)); body *= mix(vec3(0.84, 0.95, 0.86), vec3(1.16, 1.06, 0.86), vC.x);
          diffuseColor = vec4(mix(vG * 1.15, body * vec3(0.86, 1.0, 0.92) * mix(0.68, 0.94, t), smoothstep(0.0, 0.34, t + 0.06)), smoothstep(0.5, 1.6, distance(cameraPosition, vP))); }` : /* glsl */`{ vec4 a = leafTex(vU, floor(vC.x + 0.5)); vec3 lc = a.rgb * vT; float lg = dot(lc, vec3(0.30, 0.59, 0.11)); lc = mix(lc, lg * vec3(1.06, 1.0, 0.86), ${mode === 2 ? '0.42' : '0.34'}) * ${mode === 2 ? '1.22' : '0.98'}; float hh = clamp((vC.y - 0.45) / 0.55, 0.0, 1.0); ${mode === 2 ? '' : `{ float l0 = dot(lc, vec3(0.30, 0.59, 0.11)); vec3 body = mix(vG * 1.35, vec3(0.135, 0.150, 0.046), 0.55) * dot(vT, vec3(0.5)); lc = mix(lc, body * (0.62 + 0.38 * smoothstep(0.02, 0.16, l0)), 0.58); }`} lc *= mix(vec3(.74,.79,.70),vec3(1.06,1.12,.88),smoothstep(.02,.94,hh));
          float rag = fract(sin(floor(vU.x * 37.0) * 12.9898 + vC.x) * 43758.5453); lc = mix(vG, lc * mix(0.72, 1.10, hh), smoothstep(0.02, ${mode === 2 ? '0.30' : '0.52'}, hh + 0.05)); float nd = distance(cameraPosition, vP); diffuseColor = vec4(lc, a.a * smoothstep(0.0, 0.07, hh - rag * 0.13) * smoothstep(0.5, 1.6, nd)); }`);
      if (mode < 2) s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', TURF_MARK('1.0 - smoothstep(30.0, 44.0, distance(cameraPosition.xz, vP.xz))'));
      if (!rock) foliageLight(s, 1.15, 0.38, 1.9);
      if (rock) s.fragmentShader = s.fragmentShader.replace('#include <roughnessmap_fragment>', 'float roughnessFactor = gRk;');
      else s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', 'vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;');
    };
    m.customProgramCacheKey = () => `f015-disc-flora-${name}-17`; if (mode === 2) sight.patch(m); /* 蘆葦與灌木會擋住主角；腳邊的草不接，否則身前一直禿一塊 */ const me = new THREE.Mesh(g, m); me.name = `disc-${name}`; me.frustumCulled = false; me.receiveShadow = true; me.userData.full = n * n; this.group.add(me); this.rings.push(me); return me;
  }
  /** 聚落庭樹的樹冠；樹在哪裡由零件庫決定。傳回拆除函式，零件批次重建時一起拆 */
  crowns(shapes, items) {
    if (!this.crownMat) {
      const U = { ...this.U, uTwA: { value: null }, uTwN: { value: null } }, way = { air: applyAir, light: foliageLight };
      this.crownMat = [sight.patch(crownMaterial(U, way)), crownMaterial(U, { ...way, depth: true })];
      this.twigs = trackAsset(loadTwigs(this.r, U, this.crownMat)).catch((err) => console.warn('[Floor015] twig textures unavailable:', err?.message || err));
    }
    return plantCrowns(shapes, items, ...this.crownMat, this.group);
  }
  _treeMat(depth = false) {
    const m = depth ? new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, alphaTest: 0.4, side: THREE.DoubleSide }) : new THREE.MeshLambertMaterial({ side: THREE.DoubleSide, alphaTest: 0.4 }); m.name = depth ? 'disc-tree-depth' : 'disc-tree';
    m.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, this.U); if (!depth) { applyAir(s, 'vP'); foliageLight(s); }
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 aV; attribute vec4 iT; varying vec3 vP, vV, vT; varying vec2 vU; uniform vec3 uSp[4];').replace('#include <begin_vertex>', 'vec3 transformed = position; vU = uv; vV = aV; vT = uSp[int(iT.x + 0.5)] * iT.y; vP = (instanceMatrix * vec4(transformed, 1.0)).xyz;');
      if (!depth) {
        s.vertexShader = 'uniform vec3 uEye; varying float vTreeFade; varying vec2 vHue;\n' + s.vertexShader.replace('vU = uv; vV = aV;', `
          vTreeFade = smoothstep(94.,105.,distance(iT.zw,uEye.xz));
          vHue = vec2(fract(iT.y*19.6),(position.y+1.)/16.);
          vU = uv; vV = aV;`);
        s.fragmentShader = `varying float vTreeFade; varying vec2 vHue;
          uniform highp sampler2DArray uKitN;
          ${canopyDither}
        ` + s.fragmentShader;
      }
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nprecision highp sampler2DArray; uniform sampler2DArray uKitA; varying vec3 vP, vV, vT; varying vec2 vU; ${LEAF_GLSL}`).replace('#include <map_fragment>', `{ vec4 a = vV.x < -0.5 ? vec4(texture(uKitA, vec3(vU, ${K.bark}.0)).rgb * 0.9, 1.0) : vV.x > 11.5 ? vec4(leafTex(fract(vU), 12.0).rgb, 1.0) : leafTex(vU, floor(vV.x + 0.5)); diffuseColor = vec4(a.rgb * (vV.x < -0.5 || vV.x > 11.5 ? vec3(1.0) : vT * 1.3) * vV.y, a.a${depth ? '' : ' * (vV.x < -0.5 || vV.x > 11.5 ? 1.0 : smoothstep(1.6, 4.2, distance(cameraPosition, vP)))'}); }`);
      if (!depth) s.fragmentShader = s.fragmentShader
        .replace('#include <alphatest_fragment>', `
          if (canopyThreshold() < vTreeFade) discard;
          if (vV.x >= -.5 && vV.x < 11.5)
            { float lum = dot(diffuseColor.rgb, vec3(.3,.59,.11)); diffuseColor.rgb = mix(diffuseColor.rgb, vT * vec3(.088,.112,.040) * vV.y, .38 * smoothstep(.0, .05, lum)) * canopyTint(vHue.x,vHue.y) * mix(.84, 1.26, smoothstep(.30, 1., vV.y)); }
          #include <alphatest_fragment>`)
        .replace('#include <normal_fragment_begin>', `
          vec3 normal = normalize(vNormal);
          vec3 nonPerturbedNormal = normal;
          if (vV.x < -.5) {
            vec3 barkN = texture(uKitN,vec3(vU,${K.bark}.0)).xyz*2.-1.;
            vec3 up = mat3(viewMatrix)*vec3(0.,1.,0.);
            vec3 tangent = cross(normal,up);
            float closeUp = 1.-smoothstep(6.,27.,distance(vP,cameraPosition));
            normal = normalize(normal+.43*closeUp*(barkN.x*tangent-barkN.y*up));
          }`);
    };
    m.customProgramCacheKey = () => `f015-disc-tree-${depth ? 1 : 0}-9`; return m;
  }
  _trees() {
    this.tm = sight.patch(this._treeMat()); const dm = this._treeMat(true); this.near = []; for (let sp = 0; sp < 4; sp++) for (let l = 0; l < 2; l++) { const cap = l ? 260 : 60, g = buildTree(sp, l), im = new THREE.InstancedMesh(g, this.tm, cap); g.setAttribute('iT', new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4)); im.customDepthMaterial = dm; im.castShadow = true; im.receiveShadow = true; im.frustumCulled = false; im.count = 0; im.name = `disc-tree-${sp}-${l}`; this.group.add(im); this.near[sp * 2 + l] = im; }
    this._bake(); this.imp = [this._impostor(TREE_CELL, 212, 1), this._impostor(TREE_CELL * 3, 262, 3)]; this.group.add(...this.imp);
  }
  /** 四種樹 × 8 個方向，顏色與物件空間法線各一張 */
  _bake() {
    const S = LITE ? 128 : 256, W = S * 8, H = S * 4, r = this.r, mk = () => { const t = new THREE.WebGLRenderTarget(W, H, { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, samples: 0 }); t.texture.anisotropy = 4; return t; }; this.ic = mk(); this.in = mk(); const cam = new THREE.OrthographicCamera(-8, 8, 15, -1, -40, 40), sc = new THREE.Scene(), old = r.getRenderTarget(), cc = r.getClearColor(new THREE.Color()), ca = r.getClearAlpha(), ac = r.autoClear, tn = r.toneMapping, vp = r.getViewport(new THREE.Vector4()), sh = r.shadowMap.autoUpdate; r.toneMapping = THREE.NoToneMapping; r.autoClear = false; r.shadowMap.autoUpdate = false;
    for (const [rt, nm] of [[this.ic, 0], [this.in, 1]]) {
      const m = new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { ...this.U, uNm: { value: nm }, uSpI: { value: 0 } }, vertexShader: 'attribute vec3 aV; varying vec3 vV, vN0; varying vec2 vU; void main() { vV = aV; vN0 = normal; vU = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }', fragmentShader: `precision highp sampler2DArray; uniform sampler2DArray uKitA; uniform float uNm, uSpI; uniform vec3 uSp[4]; varying vec3 vV, vN0; varying vec2 vU; ${LEAF_GLSL} void main() { bool tk = vV.x < -0.5 || vV.x > 11.5; vec4 a = vV.x < -0.5 ? vec4(texture(uKitA, vec3(vU, ${K.bark}.0)).rgb * 0.9, 1.0) : vV.x > 11.5 ? vec4(leafTex(fract(vU), 12.0).rgb, 1.0) : leafTex(vU, floor(vV.x + 0.5)); if (a.a < 0.35) discard; vec3 c = a.rgb * vV.y * (tk ? vec3(1.0) : uSp[int(uSpI)] * 1.3); gl_FragColor = vec4(uNm > 0.5 ? normalize(vN0) * 0.5 + 0.5 : sqrt(c), 1.0); }` });
      r.setRenderTarget(rt); r.state.buffers.color.setClear(0, 0, 0, 0, false); r.getContext().clear(16640); // Premultiply coverage when generating atlas mip levels.
      for (let sp = 0; sp < 4; sp++) { const me = new THREE.Mesh(this.near[sp * 2].geometry, m); me.frustumCulled = false; sc.clear(); sc.add(me); m.uniforms.uSpI.value = sp; m.uniformsNeedUpdate = true; for (let a = 0; a < 8; a++) { const t = a / 8 * Math.PI * 2; cam.position.set(Math.sin(t) * 1, 0, Math.cos(t) * 1); cam.lookAt(0, 0, 0); cam.updateMatrixWorld(); rt.viewport.set(a * S, sp * S, S, S); rt.scissor.set(a * S, sp * S, S, S); rt.scissorTest = true; r.setRenderTarget(rt); r.render(sc, cam); } } rt.scissorTest = false; rt.viewport.set(0, 0, W, H); m.dispose();
    }
    r.setRenderTarget(old); r.setClearColor(cc, ca); r.autoClear = ac; r.toneMapping = tn; r.setViewport(vp); r.shadowMap.autoUpdate = sh; Object.assign(this.U, { uIc: { value: this.ic.texture }, uIn: { value: this.in.texture } });
  }
  _impostor(sp, n, step) {
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, 0, 0, 0.5, 0, 0, 0.5, 1, 0, -0.5, 1, 0], 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute([0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); const c = canopyCells(n,step!==1);
    g.setAttribute('iC',new THREE.InstancedBufferAttribute(c,3));
    g.instanceCount=c.length/3;
    g.attributes.iC.setUsage(THREE.DynamicDrawUsage);
    this.windows.push(new FoliageWindow(g, sp, n, step===3));
    const R = sp * n * 0.5, near = step === 1 ? NEAR - 10 : TREE_CELL * 212 * 0.5 - 110;
    const m = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide, alphaTest: 0.38 }); m.name = `disc-impostor-${step}`;
    m.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, this.U); applyAir(s, 'vP'); foliageLight(s);
      s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nattribute vec3 iC; uniform vec3 uEye; varying vec3 vP; varying vec2 vU; varying vec4 vI; varying vec2 vY; varying float vTn; ${FIELD_GLSL}\n${TREE_GLSL} ${pickCanopy}`)
        .replace('#include <begin_vertex>', /* glsl */`vec3 transformed = vec3(0.0); vU = vec2(0.0); vI = vec4(0.0); vY = vec2(0.0, 1.0); vTn = 1.0; { vec2 eyeCell=floor(uEye.xz/${sp.toFixed(1)});
          vec2 cc = ${step===1 ? `iC.xy + ${n.toFixed(1)}*floor((eyeCell-iC.xy)/${n.toFixed(1)}+.5)` : 'eyeCell+iC.xy'};
          vec2 tc = ${step===1 ? 'cc' : 'canopyCell(cc,iC.z)'};
          vec2 ap = (cc + 0.5) * ${sp.toFixed(1)}; float d = distance(ap, uEye.xz); if (d > ${(near - 14).toFixed(1)} && d < ${(R - sp).toFixed(1)}) { vec3 tp; float yaw, sc; int sk; if (treeCell(ivec2(tc), tp, yaw, sc, sk)) { vec3 to = uEye - tp; float dd = length(to.xz); vec2 f = to.xz / max(dd, 0.01); vec3 rt = vec3(f.y, 0.0, -f.x); float al = atan(f.x, f.y) - yaw, q = al / 6.2831853 * 8.0; q = mod(floor(q + 0.5), 8.0);
          // The same real tree must persist when switching representations.
          float centre = distance((tc+.5)*${TREE_CELL}.0,uEye.xz);
          vec2 group = floor(tc/3.);
          bool sharedCell = all(equal(tc,canopyCell(group,0.))) || all(equal(tc,canopyCell(group,1.)));
          float blend = smoothstep(94.,105.,centre);
          ${step===1 ? `
            if (sharedCell && centre>=838.) blend=0.;
            if (!sharedCell) {
              float end = 745.+93.*fract(sc*17.);
              blend*=1.-smoothstep(end-45.,end,centre);
            }
          ` : `
            float farLimit = iC.z>.5 ? 1510. : 3096.;
            blend=step(838.,centre)*(1.-smoothstep(.83*farLimit,farLimit,centre));
          `}
          float reach = sharedCell ? .64*smoothstep(740.,1060.,centre)+.36*smoothstep(1280.,1590.,centre) : 0.;
          float w = 16.*sc*(1.+.70*reach), hgt = 16.*sc*(1.+.12*reach);
          if (blend>0.) {
            transformed=tp+rt*position.x*w+vec3(0.,position.y*hgt-sc-.1,0.);
            vU=(vec2(q,float(sk))+vec2(position.x+.5,position.y))/vec2(8.,4.);
            vY=vec2(sin(yaw),cos(yaw));
            vTn=.86+.28*fract(sc*31.);
            vI=vec4(blend,position.y,fract(vTn*19.6),1.);
          } } } } vP = transformed;`)
        .replace('#include <project_vertex>', '#include <project_vertex>\nif (vI.w < 0.5) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
        varying vec3 vP; varying vec2 vU; varying vec4 vI; varying vec2 vY;
        varying float vTn; uniform sampler2D uIc, uIn;
        ${canopyDither}`)
        .replace('#include <map_fragment>',farLeaves)
        .replace('#include <normal_fragment_begin>', `
          vec3 nn = objectN/canopy.a*2.-1.;
          nn.y+=.12*(1.-edge);
          nn = vec3(nn.x*vY.y+nn.z*vY.x,nn.y,-nn.x*vY.x+nn.z*vY.y);
          vec3 normal = normalize(mat3(viewMatrix)*nn);
          vec3 nonPerturbedNormal = normal;`);
    };
    m.customProgramCacheKey = () => `f015-disc-imp-${step}-5`; const me = new THREE.Mesh(g, m); me.frustumCulled = false; me.name = `disc-trees-far-${step}`; return me;
  }
  update(camera, terrain) {
    for (const o of this.group.children) o.choose?.(camera); // town trees: only the player's camera decides, never the mirror of the water
    const e = camera.getWorldPosition(this.U.uEye.value);
    for (const batch of this.windows) {
      batch.update(e, terrain._f, terrain.levels, batch.size===3 ? 1 : this.density);
    }
    const x = Math.floor(Math.fround(e.x)/Math.fround(spacing));
    const z = Math.floor(Math.fround(e.z)/Math.fround(spacing));
    const limit = Math.floor(rockGrid**2*Math.min(1,this.density));
    if (x!==this.rockX || z!==this.rockZ || limit!==this.rockLimit) {
      selectRocks(this.rockWindow.source,limit,null,x,z,fieldHeight,this.rockMask);
      this.rockWindow.setMask(this.rockMask);
      this.rockX=x; this.rockZ=z; this.rockLimit=limit;
    }
    this.rockWindow.update(e,terrain._f,terrain.levels,this.density);
    const ci = Math.floor(e.x / TREE_CELL), cj = Math.floor(e.z / TREE_CELL), key = ci * 65536 + cj; if (key === this._cell) return; this._cell = key; const cnt = new Int32Array(8), M = this._M ??= new THREE.Matrix4(), q = this._q ??= new THREE.Quaternion(), up = this._up ??= new THREE.Vector3(0, 1, 0), p = this._p ??= new THREE.Vector3(), s = this._s ??= new THREE.Vector3(), t = {}, rr = Math.ceil(NEAR / TREE_CELL) + 1;
    for (let j = -rr; j <= rr; j++) for (let i = -rr; i <= rr; i++) { const d = Math.hypot((ci + i + 0.5) * TREE_CELL - e.x, (cj + j + 0.5) * TREE_CELL - e.z); if (d > NEAR || !treeCell(ci + i, cj + j, t)) continue; let k = t.sp * 2 + (d < 38 ? 0 : 1); if (cnt[k] >= this.near[k].instanceMatrix.count) { k |= 1; if (cnt[k] >= this.near[k].instanceMatrix.count) continue; } const im = this.near[k], n = cnt[k]++; M.compose(p.set(t.x, t.y - 0.1, t.z), q.setFromAxisAngle(up, t.yaw), s.setScalar(t.sc)); im.setMatrixAt(n, M); const a = im.geometry.attributes.iT; a.setXYZW(n, t.sp, 0.86 + 0.28 * fr(t.sc * 31), (ci+i+.5)*TREE_CELL, (cj+j+.5)*TREE_CELL); a.needsUpdate = true; }
    for (let k = 0; k < 8; k++) { this.near[k].count = cnt[k]; this.near[k].instanceMatrix.needsUpdate = true; }
  }
  setQuality(k) { this.density = k; }
}
export async function loadLeaves(base, renderer) { const O = { premultiplyAlpha: 'none', colorSpaceConversion: 'none', imageOrientation: 'none' }; return Promise.all([0, 1].map(async (i) => { const t = new THREE.Texture(await shrinkBitmap(await readBitmap(new URL(`leaf${i}.webp`, base), O), 1024)); t.colorSpace = THREE.SRGBColorSpace; t.flipY = false; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy()); t.needsUpdate = true; return t; })); }
