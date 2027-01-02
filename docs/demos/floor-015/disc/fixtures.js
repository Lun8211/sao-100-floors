// 跟著零件走的小效果：水井的水面、營火與火籃的火焰。零件批次建立時登記位置，同一處只算一次。
// 原本模型裡的火焰是幾個發光錐體，由 snuffCones 收掉，改由這裡畫會跳動的火舌、火星與光暈。
// ai_assisted: true · human_reviewed: true
import * as THREE from 'three';
import { createPoolMaterial } from './fluids.js';
/** 零件名稱 → 火源（局部座標、寬、高） */
export const FIRES = { campfire: { y: 0.10, w: 0.60, h: 0.88 }, brazier: { y: 0.70, w: 0.44, h: 0.72 } };
const WELL = { y: 0.52, r: 0.69 };
/** 索引改寫：把自發光頂點組成的三角形收成一點。kit 的第 4 個分量為自發光。 */
export function snuffCones(label, index, from, to, kit) { if (!FIRES[label]) return 0; let n = 0; for (let i = from; i < to; i += 3) if (kit[index[i] * 4 + 3] > 100 && kit[index[i + 1] * 4 + 3] > 100 && kit[index[i + 2] * 4 + 3] > 100) { index[i + 1] = index[i + 2] = index[i]; n++; } return n; }
const key = (m) => `${Math.round(m[12] * 5)},${Math.round(m[13] * 2)},${Math.round(m[14] * 5)}`;

export class Fixtures {
  constructor(kitU) { this.kitU = kitU; this.wells = new Map(); this.fires = new Map(); this.group = new THREE.Group(); this.group.name = 'disc-fixtures'; this.dirty = false; }
  /** items 與 KitBatch 相同：{ n, cls, m:number[16] } */
  collect(items) { for (const it of items) { const to = it.n === 'well' ? this.wells : FIRES[it.n] ? this.fires : null; if (!to) continue; const m = it.m.elements || it.m, k = key(m); if (!to.has(k)) { to.set(k, { n: it.n, m: Array.from(m) }); this.dirty = true; } } }
  _build() {
    this.dirty = false; this._drop(); const M = new THREE.Matrix4(), T = new THREE.Matrix4();
    if (this.wells.size) {
      const g = new THREE.CircleGeometry(WELL.r, 28).rotateX(-Math.PI / 2), n = g.attributes.position.count, c = new Float32Array(n * 4).fill(1); for (let i = 0; i < n; i++) { c[i * 4] = 0.46; c[i * 4 + 1] = 0.56; c[i * 4 + 2] = 0.55; } g.setAttribute('aTint', new THREE.BufferAttribute(c, 4));
      this.mat ??= createPoolMaterial(this.kitU, { salt: 0 }); const im = this.water = new THREE.InstancedMesh(g, this.mat, this.wells.size); let i = 0; for (const { m } of this.wells.values()) im.setMatrixAt(i++, T.fromArray(m).multiply(M.makeTranslation(0, WELL.y, 0))); im.frustumCulled = false; im.renderOrder = 3; im.receiveShadow = true; im.name = 'disc-well-water'; this.group.add(im);
    }
    if (this.fires.size) {
      const list = [...this.fires.values()].map(({ n, m }) => { const F = FIRES[n], s = Math.hypot(m[0], m[1], m[2]); return [m[12] + m[4] * F.y, m[13] + m[5] * F.y, m[14] + m[6] * F.y, s, F.w * s, F.h * s]; }), KIND = [0, 2, ...Array(7).fill(1), 0, 0]; // 火舌、光暈、七顆火星，以及兩旁較矮的兩道火舌
      const g = new THREE.InstancedBufferGeometry(), A = new Float32Array(list.length * KIND.length * 4), B = new Float32Array(A.length); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); let i = 0;
      for (const [x, y, z, , w, h] of list) KIND.forEach((k, j) => { A.set([x, y, z, k], i * 4); B.set([w, h, (Math.abs(x * 0.371 + z * 0.713) % 1), j < 9 ? j / 7 : j - 7], i * 4); i++; }); g.setAttribute('iA', new THREE.InstancedBufferAttribute(A, 4)); g.setAttribute('iB', new THREE.InstancedBufferAttribute(B, 4)); g.instanceCount = i;
      this.fm ??= new THREE.ShaderMaterial({ uniforms: { uT: this.kitU.uTime }, transparent: true, depthWrite: false, premultipliedAlpha: true, side: THREE.DoubleSide,
        vertexShader: /* glsl */`attribute vec4 iA, iB; uniform float uT; varying vec2 q; varying vec3 k; varying float vF; float h1(float n) { return fract(sin(n * 91.7) * 4375.85); }
          void main() { q = position.xy; float sd = iB.z; k = vec3(iA.w, sd, 0.0); vec3 c = iA.xyz, toC = cameraPosition - c; vF = 1.0 - smoothstep(150.0, 230.0, length(toC)); if (vF <= 0.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; } vec2 s = normalize(vec2(toC.z, -toC.x) + 1e-5); vec3 p;
            if (iA.w < 0.5) { float side = iB.w > 1.5 ? iB.w * 2.0 - 5.0 : 0.0, z = side == 0.0 ? 1.0 : 0.62 + 0.10 * side; k.y += side * 0.31; c += vec3(s.x, 0.0, s.y) * side * iB.x * 0.42; p = c + vec3(s.x, 0.0, s.y) * q.x * iB.x * z + vec3(0.0, q.y * iB.y * 1.15 * z - 0.06, 0.0) + normalize(vec3(toC.x, 0.0, toC.z)) * (0.05 + 0.04 * side); }
            else if (iA.w > 1.5) { vec3 r = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]), u = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]); p = c + vec3(0.0, iB.y * 0.35, 0.0) + (r * q.x + u * (q.y * 2.0 - 1.0)) * iB.y * 1.7 + normalize(toC) * 0.12; }
            else { float n = iB.w * 7.0 + sd * 40.0, t = fract(uT * (0.32 + 0.3 * h1(n)) + h1(n + 3.0)); float a = h1(n + 5.0) * 6.28 + t * 2.2, R = iB.x * (0.15 + 0.6 * t); k.z = t; p = c + vec3(cos(a) * R, iB.y * (0.35 + 1.9 * t), sin(a) * R); vec3 r = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]), u = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]); p += (r * q.x + u * (q.y * 2.0 - 1.0)) * 0.013; }
            gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0); }`,
        fragmentShader: /* glsl */`uniform float uT; varying vec2 q; varying vec3 k; varying float vF;
          float h2(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); } float vn(vec2 p) { vec2 i = floor(p), f = fract(p); f *= f * (3.0 - 2.0 * f); return mix(mix(h2(i), h2(i + vec2(1.0, 0.0)), f.x), mix(h2(i + vec2(0.0, 1.0)), h2(i + 1.0), f.x), f.y); } float fbm(vec2 p) { return vn(p) * 0.6 + vn(p * 2.03 + 7.7) * 0.4; }
          void main() { vec3 c = vec3(0.0); float a = 0.0;
            if (k.x < 0.5) { float y = q.y, t = uT * 1.15 + k.y * 17.0; vec2 p = vec2(q.x * 1.5 + k.y * 9.0, y * 2.1 - t * 1.9);
              float big = fbm(p), fine = fbm(p * 2.3 + vec2(3.1, -t * 1.3)), n = big * 0.62 + fine * 0.38, x = q.x + (fbm(vec2(k.y * 5.0, y * 1.3 - t * 1.1)) - 0.5) * 1.1 * y;
              float body = 1.0 - abs(x) / (0.10 + 0.62 * pow(max(0.0, 1.0 - y), 0.75) * smoothstep(-0.10, 0.22, y)); // 下寬上尖，再由往上捲的雜訊咬出火舌與缺口
              float heat = body * 1.12 - (n - 0.26) * (1.05 + 2.3 * y) - 0.16 * y;
              c = mix(vec3(0.30, 0.030, 0.002), vec3(0.95, 0.170, 0.010), smoothstep(0.02, 0.28, heat)); c = mix(c, vec3(1.45, 0.52, 0.060), smoothstep(0.22, 0.52, heat)); c = mix(c, vec3(1.90, 1.15, 0.380), smoothstep(0.50, 0.92, heat)); a = smoothstep(0.0, 0.34, heat) * smoothstep(0.0, 0.12, y) * (1.0 - 0.35 * y); c *= a * 0.80; a *= 0.34; } // 火會發光、幾乎不遮後面：不透明度低，亮處偏黃白
            else if (k.x > 1.5) { float r = length(vec2(q.x, q.y * 2.0 - 1.0)), f = 0.85 + 0.15 * sin(uT * 9.0 + k.y * 30.0) * sin(uT * 5.3); c = vec3(1.0, 0.36, 0.09) * pow(max(0.0, 1.0 - r), 2.4) * 0.13 * f; }
            else { float r = length(vec2(q.x, q.y * 2.0 - 1.0)); c = vec3(1.0, 0.42, 0.08) * (1.0 - smoothstep(0.3, 1.0, r)) * (1.0 - k.z) * 2.4; }
            gl_FragColor = vec4(c * vF, a * vF);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n }` });
      const me = this.flame = new THREE.Mesh(g, this.fm); me.frustumCulled = false; me.renderOrder = 6; me.name = 'disc-fire'; this.group.add(me);
    }
  }
  tick() { if (this.dirty) this._build(); }
  _drop() { for (const m of [this.water, this.flame]) if (m) { m.removeFromParent(); m.geometry.dispose(); m.dispose?.(); } this.water = this.flame = null; }
  dispose() { this._drop(); this.mat?.dispose(); this.fm?.dispose(); }
}
