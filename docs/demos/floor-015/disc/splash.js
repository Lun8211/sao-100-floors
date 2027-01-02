// 入水水花與漣漪：腳底穿過水面時噴起水冠與水滴，水面留下向外擴散的漣漪；涉水走動時每步也有小漣漪。
// 水滴與漣漪都只記出生時間，運動由頂點著色器推算，CPU 不逐顆更新。
// ai_assisted: true · human_reviewed: true
import * as THREE from 'three';
const DROPS = 420, RINGS = 28;
/** 本格是否剛落入水中；回傳入水強度 0～1，沒有入水回傳 0 */
export function entrySplash(prevY, y, waterY, vy, depth) { if (!(prevY > waterY && y <= waterY) || vy > -1.2 || depth < 0.12) return 0; return Math.min(1, 0.28 + (-vy - 1.2) / 12) * Math.min(1, 0.45 + depth); }

export class WaterSplash {
  constructor(scene) {
    this.t = 0; this.di = this.ri = 0; this.prev = null; this.step = 0; this.u = { uT: { value: 0 }, uSun: { value: new THREE.Color(0.9, 0.95, 1) } }; this.group = new THREE.Group(); this.group.name = 'f015_water_splash';
    const inst = (P, I, n, names) => { const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); g.instanceCount = n; const A = {}; for (const k of names) { const a = A[k] = new THREE.InstancedBufferAttribute(new Float32Array(n * 4).fill(-99), 4); g.setAttribute(k, a); } return [g, A]; };
    const quad = [-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], qi = [0, 1, 2, 0, 2, 3];
    const [dg, D] = inst(quad, qi, DROPS, ['iP', 'iV']); this.D = D;
    const dm = new THREE.ShaderMaterial({ uniforms: this.u, transparent: true, depthWrite: false,
      vertexShader: /* glsl */`attribute vec4 iP, iV; uniform float uT; varying vec2 q; varying float a;
        void main() { float t = uT - iP.w, life = abs(iV.w); q = position.xy; a = 0.0; if (t < 0.0 || t > life) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
          vec3 v = iV.xyz - vec3(0.0, 9.8 * t, 0.0), p = iP.xyz + iV.xyz * t - vec3(0.0, 4.9 * t * t, 0.0); if (p.y < iP.y - 0.04) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
          vec3 vv = mat3(viewMatrix) * v; vec4 c = viewMatrix * vec4(p, 1.0); vec2 d = normalize(vv.xy + vec2(0.0, 1e-4)); bool mist = iV.w < 0.0; float r = mist ? 0.10 + 0.34 * t / life : 0.007 + 0.013 * fract(iV.x * 7.13 + iV.z * 3.7), e = mist ? r : r * (1.0 + min(4.0, length(v) * 0.55));
          c.xy += d * position.y * e + vec2(-d.y, d.x) * position.x * r; a = (1.0 - smoothstep(0.55, 1.0, t / life)) * (mist ? 0.22 * smoothstep(0.0, 0.12, t) : 0.72); gl_Position = projectionMatrix * c; }`,
      fragmentShader: /* glsl */`varying vec2 q; varying float a; uniform vec3 uSun; void main() { float r = dot(q, q); if (r > 1.0) discard; float k = 1.0 - r; gl_FragColor = vec4(mix(vec3(0.42, 0.58, 0.64), vec3(1.0), smoothstep(0.2, 1.0, k)) * uSun, a * smoothstep(0.0, 0.5, k));\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n }` });
    const [rg, R] = inst(quad, qi, RINGS, ['iP', 'iV']); this.R = R;
    const rm = new THREE.ShaderMaterial({ uniforms: this.u, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2,
      vertexShader: /* glsl */`attribute vec4 iP, iV; uniform float uT; varying vec2 q; varying vec3 k; void main() { float t = uT - iP.w; if (t < 0.0 || t > iV.y) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; } q = position.xy; k = vec3(t, iV.x, iV.y); vec3 p = iP.xyz + vec3(position.x, 0.03, position.y) * vec3(iV.x, 1.0, iV.x); gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0); }`,
      fragmentShader: /* glsl */`varying vec2 q; varying vec3 k; uniform vec3 uSun; float h2(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); } float vn(vec2 p) { vec2 i = floor(p), f = fract(p); f *= f * (3.0 - 2.0 * f); return mix(mix(h2(i), h2(i + vec2(1.0, 0.0)), f.x), mix(h2(i + vec2(0.0, 1.0)), h2(i + 1.0), f.x), f.y); }
        void main() { float d = length(q), u = k.x / k.z, f = sqrt(u); if (d > 1.0) discard;
          float w = d * k.y, front = f * k.y, env = smoothstep(front - 1.1, front - 0.12, w) * (1.0 - smoothstep(front - 0.05, front + 0.10, w)); float wave = sin((w - front) * 15.0); float foam = (1.0 - smoothstep(0.0, 0.55, u)) * (1.0 - smoothstep(0.10, 0.55, abs(w - front * 0.62))) * smoothstep(0.30 + 0.45 * u, 0.72 + 0.25 * u, 0.6 * vn(q * k.y * 5.5 + k.x) + 0.4 * vn(q * k.y * 13.0));
          float a = env * (0.10 + 0.55 * max(0.0, wave)) + foam * 0.5, dk = env * max(0.0, -wave) * 0.35; float s = a + dk; gl_FragColor = vec4(mix(vec3(0.05, 0.12, 0.15), vec3(0.88, 0.95, 0.97) * uSun, a / max(s, 1e-3)), s * (1.0 - u) * (1.0 - smoothstep(0.86, 1.0, d)));\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n }` });
    this.drops = new THREE.Mesh(dg, dm); this.rings = new THREE.Mesh(rg, rm); this.rings.material.side = this.drops.material.side = THREE.DoubleSide; // 水滴朝速度方向翻轉，繞向不固定
     for (const m of [this.drops, this.rings]) { m.frustumCulled = false; m.visible = false; this.group.add(m); } this.rings.renderOrder = 4; this.drops.renderOrder = 5; scene.add(this.group); this.until = 0;
  }
  _drop(x, y, z, vx, vy, vz, life) { const i = this.di++ % DROPS * 4; this.D.iP.array.set([x, y, z, this.t], i); this.D.iV.array.set([vx, vy, vz, life], i); this.dirtyD = true; this.until = Math.max(this.until, this.t + 3); }
  ring(x, y, z, size, life, delay = 0) { const i = this.ri++ % RINGS * 4; this.R.iP.array.set([x, y, z, this.t + delay], i); this.R.iV.array.set([size, life, 0, 0], i); this.dirtyR = true; this.until = Math.max(this.until, this.t + delay + life); }
  /** 跳入水中：k 為強度 0～1 */
  land(x, y, z, k, vx = 0, vz = 0) {
    const R = Math.random, n = Math.round(90 + 190 * k); for (let i = 0; i < n; i++) { const a = R() * 6.283, in_ = i % 4 === 0, r = in_ ? 0.08 : 0.28 + 0.1 * R(), out = in_ ? 0.35 * R() : (0.7 + 1.5 * R()) * (0.6 + k), up = (in_ ? 2.6 + 3.2 * R() : 1.6 + 2.8 * R()) * (0.5 + 0.75 * k); this._drop(x + Math.cos(a) * r, y, z + Math.sin(a) * r, Math.cos(a) * out + vx * 0.18, up, Math.sin(a) * out + vz * 0.18, 1.5); }
    for (let i = 0; i < 16; i++) { const a = i / 16 * 6.283; this._drop(x + Math.cos(a) * 0.3, y + 0.05, z + Math.sin(a) * 0.3, Math.cos(a) * 0.9, 1.7 + 1.4 * k * R(), Math.sin(a) * 0.9, -0.62); }
    this.ring(x, y, z, 2.2 + 2.6 * k, 1.5 + k); this.ring(x, y, z, 1.8 + 2.2 * k, 1.7 + k, 0.2); this.ring(x, y, z, 1.4 + 1.8 * k, 1.8 + k, 0.45);
  }
  /** 每格呼叫；回傳本格的入水強度，供音效使用 */
  update(dt, p, vel, waterY, sun) {
    this.t += dt; this.u.uT.value = this.t; if (sun) this.u.uSun.value.setRGB(0.25 + 0.75 * sun, 0.28 + 0.72 * sun, 0.34 + 0.66 * sun); const y0 = this.prev; this.prev = p.y; let hit = 0; const depth = waterY - p.y;
    if (y0 !== null && Math.abs(p.y - y0) < 3 && this.air > 0) hit = entrySplash(y0, p.y, waterY, vel.y || this.vy, this.ground === undefined ? 1 : waterY - this.ground); this.vy = vel.y; this.air = Math.abs(vel.y) > 0.5 ? 1 : Math.max(0, (this.air || 0) - dt * 6);
    if (hit) this.land(p.x, waterY, p.z, hit, vel.x, vel.z);
    const s = Math.hypot(vel.x, vel.z); if (depth > 0.06 && depth < 1.9 && s > 0.6) { this.step -= dt * s; if (this.step <= 0) { this.step = 1.15; this.ring(p.x, waterY, p.z, 0.8 + 0.12 * s, 1.3); if (s > 3) for (let i = 0; i < 9; i++) { const a = Math.random() * 6.283; this._drop(p.x + Math.cos(a) * 0.22, waterY, p.z + Math.sin(a) * 0.22, Math.cos(a) * 0.8 + vel.x * 0.3, 0.9 + 1.5 * Math.random(), Math.sin(a) * 0.8 + vel.z * 0.3, 0.9); } } }
    if (this.dirtyD) { this.D.iP.needsUpdate = this.D.iV.needsUpdate = true; this.dirtyD = false; } if (this.dirtyR) { this.R.iP.needsUpdate = this.R.iV.needsUpdate = true; this.dirtyR = false; }
    this.drops.visible = this.rings.visible = this.t < this.until; return hit;
  }
  dispose() { this.group.removeFromParent(); for (const m of [this.drops, this.rings]) { m.geometry.dispose(); m.material.dispose(); } }
}
