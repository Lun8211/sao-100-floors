// ai_assisted: true · human_reviewed: true
// Hundreds of stones in one draw call. A building made of pieces at rest looks whole; a blow only has to let some of them go.
// Each piece owns three texels: place, turn, and where its middle was cut.
import * as THREE from 'three';
import { facing, middle } from './mason.js';

const W = 384, V3 = THREE.Vector3;
const HEAD = `attribute float aPiece; uniform highp sampler2D uPieces;
  vec3 turnBy(vec4 q, vec3 v){ return v + 2. * cross(q.xyz, cross(q.xyz, v) + q.w * v); }
  vec4 piece(int k){ int i = int(aPiece + .5) * 3 + k; return texelFetch(uPieces, ivec2(i % ${W}, i / ${W}), 0); }\n`;
/** Teaches a material to read the pieces; the stone keeps its grain because it is looked up where it was cut. */
export function withPieces(shader, tex) {
  shader.uniforms.uPieces = { value: tex };
  shader.vertexShader = HEAD + shader.vertexShader
    .replace('void main() {', 'void main() { vec4 pAt = piece(0), pTurn = piece(1), pMid = piece(2);')
    .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = turnBy(pTurn, normal);')
    .replace('#include <begin_vertex>', 'vec3 transformed = turnBy(pTurn, (position - pMid.xyz) * pAt.w) + pAt.xyz;');
}

export const REST = 0, FREE = 1, SPRING = 2, TOPPLE = 3, GONE = 4;
const q1 = new THREE.Quaternion(), q2 = new THREE.Quaternion(), v1 = new V3(), v2 = new V3();

export class Pieces {
  /** bag: a mason's Bag whose ids are the piece numbers; solids: what each number is made of. */
  constructor(bag, solids, material, { ground = () => 0, wall = 42 } = {}) {
    this.ground = ground; this.wall = wall; this.count = solids.length;
    this.data = new Float32Array(W * Math.ceil(this.count * 3 / W) * 4);
    this.tex = new THREE.DataTexture(this.data, W, this.data.length / 4 / W, THREE.RGBAFormat, THREE.FloatType);
    this.list = solids.map((s, i) => {
      const m = middle(s); let r = 0, flat = 1e9; for (const f of s.faces) for (const q of f.pts) r = Math.max(r, Math.hypot(q[0] - m[0], q[1] - m[1], q[2] - m[2]));
      const sides = s.faces.map((f) => { const n = facing(f.pts), a = f.pts[0]; const far = Math.abs(n[0] * (a[0] - m[0]) + n[1] * (a[1] - m[1]) + n[2] * (a[2] - m[2])); flat = Math.min(flat, far); return { n: new V3(...n), far }; });
      return { i, mode: REST, home: new V3(...m), at: new V3(...m), q: new THREE.Quaternion(), v: new V3(), w: new V3(), r, flat: Math.max(0.04, flat), size: 1, aim: 0, tilt: new V3(), vy: 0, bend: new V3(), info: s.info || {}, sides, lie: null, flush: null };
    });
    this.group = null; this.live = new Set(); this.topples = []; this.impacts = [];
    material.userData.pieces = this.tex;
    this.mesh = new THREE.Mesh(bag.geometry(true), material); this.mesh.frustumCulled = false; this.mesh.castShadow = this.mesh.receiveShadow = true;
    const depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }); depth.onBeforeCompile = (s) => withPieces(s, this.tex); depth.customProgramCacheKey = () => 'pieces-depth'; this.mesh.customDepthMaterial = depth;
    this.reset();
  }
  write(p) { const o = p.i * 12, d = this.data; d[o] = p.at.x; d[o + 1] = p.at.y; d[o + 2] = p.at.z; d[o + 3] = p.mode === GONE ? 0 : p.size; d[o + 4] = p.q.x; d[o + 5] = p.q.y; d[o + 6] = p.q.z; d[o + 7] = p.q.w; d[o + 8] = p.home.x; d[o + 9] = p.home.y; d[o + 10] = p.home.z; this.dirty = true; }
  reset() { this.live.clear(); this.topples.length = 0; for (const p of this.list) { p.mode = p.info.spare ? GONE : REST; p.at.copy(p.home); p.q.identity(); p.v.set(0, 0, 0); p.w.set(0, 0, 0); p.aim = 0; p.vy = 0; p.tilt.set(0, 0, 0); p.bend.set(0, 0, 0); p.flush = null; p.lie = null; p.size = 1; this.write(p); } }
  /** Lets a piece go with a speed (m/s) and a tumble (rad/s). */
  free(p, vx, vy, vz, spin = 3) { p.mode = FREE; p.v.set(vx, vy, vz); p.w.set((Math.random() - 0.5) * spin, (Math.random() - 0.5) * spin, (Math.random() - 0.5) * spin); p.still = 0; p.hits = 0; p.lie = null; this.live.add(p); }
  /** Presses a stone that stays part of the floor: how deep, and how it leans. */
  press(p, depth, tx, tz, kick = 0) { p.mode = p.mode === FREE ? FREE : SPRING; p.aim = depth; p.tilt.set(tx, 0, tz); p.vy += kick; p.still = 0; this.live.add(p); }
  kick(p, v) { if (p.mode > SPRING || p.mode === FREE) return; p.mode = SPRING; p.vy += v; p.still = 0; this.live.add(p); }
  /** Pushes a whole tower over: it turns about its foot as one body, and each stone breaks away when it meets the floor. */
  topple(list, pivot, dx, dz, { push = 0.25, high = 20, onLand } = {}) {
    const t = { axis: new V3(dz, 0, -dx).normalize(), pivot: new V3(...pivot), a: 0.001, w: push, high, onLand, left: list.filter((p) => p.mode === REST || p.mode === SPRING) };
    for (const p of t.left) { p.mode = TOPPLE; p.from = p.at.clone(); p.q0 = p.q.clone(); } this.topples.push(t); return t;
  }
  step(dt) {
    if (dt <= 0) return; this.impacts.length = 0;
    for (let k = this.topples.length - 1; k >= 0; k--) {
      const t = this.topples[k]; t.w += 9.8 * 1.5 / t.high * Math.sin(Math.min(1.5, t.a + 0.04)) * 1.6 * dt; t.a += t.w * dt; q1.setFromAxisAngle(t.axis, t.a); let n = 0;
      for (const p of t.left) {
        if (p.mode !== TOPPLE) continue; n++;
        p.at.copy(p.from).sub(t.pivot).applyQuaternion(q1).add(t.pivot); p.q.copy(q1).multiply(p.q0); this.write(p);
        const g = this.ground(p.at.x, p.at.z);
        if (p.at.y < g + p.flat || Math.hypot(p.at.x, p.at.z) > this.wall - p.r * 0.5 || t.a > 1.7) {
          v1.copy(p.at).sub(t.pivot); v2.copy(t.axis).cross(v1).multiplyScalar(t.w); const hard = v2.length();
          if (p.r > 0.7) this.impacts.push({ x: p.at.x, y: g, z: p.at.z, r: p.r, v: hard });
          p.at.y = Math.max(p.at.y, g + p.flat); this.free(p, v2.x * (0.3 + Math.random() * 0.4) + (Math.random() - 0.5) * 3, hard * (0.08 + Math.random() * 0.16), v2.z * (0.3 + Math.random() * 0.4) + (Math.random() - 0.5) * 3, 5);
          if (!t.landed && p.r > 0.7) { t.landed = true; t.onLand?.(p.at); }
        }
      }
      if (!n) this.topples.splice(k, 1);
    }
    for (const p of this.live) {
      if (p.mode === FREE) {
        p.v.y -= 19 * dt; const drag = Math.exp(-dt * 0.12); p.v.x *= drag; p.v.z *= drag; p.at.addScaledVector(p.v, dt);
        const spin = p.w.length(); if (spin > 1e-3) p.q.premultiply(q2.setFromAxisAngle(v1.copy(p.w).divideScalar(spin), spin * dt)).normalize();
        const far = Math.hypot(p.at.x, p.at.z), lim = this.wall - p.r * 0.6; if (far > lim && p.at.y > this.ground(0, 0) - 1) { const nx = p.at.x / far, nz = p.at.z / far, out = p.v.x * nx + p.v.z * nz; if (out > 0) { p.v.x -= nx * out * 1.35; p.v.z -= nz * out * 1.35; } p.at.x = nx * lim; p.at.z = nz * lim; }
        const g = this.ground(p.at.x, p.at.z) - (p.flush === null ? 0 : (p.lie ? p.lie.far : p.flat) * 2 * p.size - p.flush), low = g + (p.lie ? p.lie.far : p.flat * 1.4) * p.size;
        if (p.at.y < low) {
          if (!p.lie || p.v.lengthSq() > 30) { // which side is it coming down on? it will lie on that one
            let best = -9; for (const f of p.sides) { const d = -v1.copy(f.n).applyQuaternion(p.q).y + f.far * -0.9; if (d > best) { best = d; p.lie = f; } }
          }
          v1.copy(p.lie.n).applyQuaternion(p.q); q2.setFromUnitVectors(v1, v2.set(0, -1, 0)); q1.identity().slerp(q2, 1 - Math.exp(-dt * 9)); p.q.premultiply(q1).normalize(); const off = 1 + v1.y;
          const hard = -p.v.y; if (hard > 3 && p.r > 0.55 && p.hits < 2) this.impacts.push({ x: p.at.x, y: g, z: p.at.z, r: p.r, v: hard }); p.hits++;
          p.at.y = low; p.v.y = hard > 1.4 ? hard * (p.r > 1 ? 0.12 : 0.28) : 0; const grip = Math.exp(-dt * 7) * (hard > 1.4 ? 0.72 : 1); p.v.x *= grip; p.v.z *= grip; p.w.multiplyScalar(hard > 1.4 ? 0.6 : Math.exp(-dt * 6));
          if (p.v.lengthSq() + p.w.lengthSq() * 0.2 < 0.12 && off < 0.002) { p.still += dt; if (p.still > 0.15) { p.mode = GONE + 1; this.live.delete(p); } }
        }
        if (p.at.y < -60) { p.mode = GONE; this.live.delete(p); }
      } else if (p.mode === SPRING) {
        const y = p.at.y - p.home.y; p.vy += ((p.aim - y) * 190 - p.vy * 15) * dt; p.at.y += p.vy * dt; p.bend.lerp(p.tilt, 1 - Math.exp(-dt * 13)); p.q.set(p.bend.x / 2, 0, p.bend.z / 2, 1).normalize();
        if (Math.abs(p.vy) < 0.02 && Math.abs(p.aim - y) < 0.004) { p.still += dt; if (p.still > 0.1) { p.mode = REST; this.live.delete(p); } }
      } else this.live.delete(p);
      this.write(p);
    }
    if (this.dirty) { this.tex.needsUpdate = true; this.dirty = false; }
  }
  dispose() { this.mesh.geometry.dispose(); this.mesh.material.dispose(); this.mesh.customDepthMaterial.dispose(); this.tex.dispose(); }
}
