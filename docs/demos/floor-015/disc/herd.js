// 活的牛、綿羊、山羊：網格由 data/herd.bin 讀入，四肢、頸、尾的擺動在頂點著色器計算，同一種動物一次繪製。
// 綿羊與山羊沿用 place.json 原本的站位（改由這裡畫，不再是定格擺飾），牛與擠奶位置在 data/livestock.json。
// ai_assisted: true · human_reviewed: true
import * as THREE from 'three';
import { applyAir } from './air.js';
import { gunzip, fieldHeight, fieldSlope, walkHeight, pushOut } from './field.js';
import { treeBlocks } from './scatter.js';
const KINDS = { cow: { r: 0.62, h: 1.4, stride: 1.25, walk: 0.62, roam: 13, cap: 26, len: 0.9 }, sheep: { r: 0.36, h: 0.85, stride: 0.72, walk: 0.7, roam: 10, cap: 90, len: 0.45 }, goat: { r: 0.3, h: 0.9, stride: 0.74, walk: 0.85, roam: 12, cap: 70, len: 0.42 } };
export const LIVE = new Set(['sheep', 'goat', 'goat_dark']);
const NEAR = 120, DRAW = 300, T2 = Math.PI * 2, turn = (a) => Math.atan2(Math.sin(a), Math.cos(a)), hash = (x, z) => { const s = Math.sin(x * 12.9898 + z * 78.233) * 43758.5453; return s - Math.floor(s); };
const VERT = /* glsl */`
attribute vec4 aC, aR, iP, iA, iB; uniform vec4 uHip, uKN, uTail; uniform float uTime, uGraze; varying vec3 vPw; varying vec4 vCo;
vec2 rot(vec2 p, float a) { float c = cos(a), s = sin(a); return vec2(p.x * c - p.y * s, p.y * c + p.x * s); } // (y, z)：正角度讓前端朝下
void beast(inout vec3 p, inout vec3 n) {
  float part = floor(aR.x + 0.5), w = aR.y / 255.0, hind = step(0.5, aR.z), right = step(0.5, aR.w);
  if (part > 0.5 && part < 1.5) { // 慢步：左後、左前、右後、右前依序落地，離地時膝部彎曲
    float ph = iA.x * 6.2831853 + (hind > 0.5 ? (right > 0.5 ? 3.1416 : 0.0) : (right > 0.5 ? 4.7124 : 1.5708)), sw = sin(ph), lift = max(0.0, cos(ph)); vec2 hip = hind > 0.5 ? uHip.zw : uHip.xy, knee = hind > 0.5 ? uKN.zw : uKN.xy;
    float kw = 1.0 - smoothstep(knee.x - 0.03, knee.x + 0.05, p.y), bend = (hind > 0.5 ? 0.62 : 0.85) * lift * iA.y * kw; p.yz = rot(p.yz - knee, bend) + knee; n.yz = rot(n.yz, bend);
    float a = -sw * 0.36 * iA.y * w - (hind > 0.5 ? 0.0 : 0.16) * lift * iA.y * w; p.yz = rot(p.yz - hip, a) + hip; n.yz = rot(n.yz, a);
  } else if (part > 1.5 && part < 2.5) {
    vec2 nk = uTail.zw; float a = (uGraze * iA.z + 0.05 * sin(iA.x * 12.566) * iA.y + 0.035 * sin(uTime * 5.5 + iB.w * 40.0) * iA.z) * w, yw = iB.z * w * (1.0 - iA.z); p.z = nk.y + (p.z - nk.y) * (1.0 + 0.32 * iA.z * w); p.yz = rot(p.yz - nk, a) + nk; n.yz = rot(n.yz, a);
    float c = cos(yw), s = sin(yw); p.z -= nk.y; p.xz = vec2(p.x * c + p.z * s, p.z * c - p.x * s); p.z += nk.y; n.xz = vec2(n.x * c + n.z * s, n.z * c - n.x * s);
  } else if (part > 2.5) { vec2 tl = uTail.xy; float t = uTime * 1.9 + iB.w * 50.0, a = (0.42 * sin(t) * smoothstep(0.1, 0.8, sin(uTime * 0.31 + iB.w * 31.0)) + 0.05 * sin(t * 0.6)) * w; p.y -= tl.x; p.xy = rot(p.xy, a); p.y += tl.x; }
  p.y += 0.018 * abs(sin(iA.x * 6.2831853)) * iA.y; float brea = 1.0 + 0.008 * sin(uTime * 1.6 + iB.w * 20.0); if (part < 0.5) p.x *= brea;
  p *= iB.x; p.yz = rot(p.yz, -iA.w); n.yz = rot(n.yz, -iA.w); float c = cos(iP.w), s = sin(iP.w); p.xz = vec2(p.x * c + p.z * s, p.z * c - p.x * s); n.xz = vec2(n.x * c + n.z * s, n.z * c - n.x * s); p += iP.xyz; vPw = p;
  vec3 col = pow(aC.rgb, vec3(2.2)); vCo = vec4(iB.y < 0.0 ? mix(vec3(dot(col, vec3(0.3, 0.59, 0.11))), col, 0.7) * -iB.y : col * iB.y, aC.a);
}`;

export class DiscHerd {
  constructor(engine, base) { this.engine = engine; this.base = base; this.group = new THREE.Group(); this.group.name = 'disc-herd'; this.list = []; this.kinds = {}; this.u = { uTime: { value: 0 } }; this.ready = false; this.live = []; this._sel = -1; this._o = [0, 0]; this.scale = 1; }
  async load(place, farm) {
    const buf = (await gunzip(new URL('herd.bin', this.base))).buffer, n = new DataView(buf).getUint32(0, true), head = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, n)));
    for (const h of head) this.kinds[h.name] = this._kind(h, buf, 4 + n);
    const N = place.names; for (const [k, x, y, z, ry, s] of place.inst) if (LIVE.has(N[k])) this._add(N[k] === 'sheep' ? 'sheep' : 'goat', x, z, ry, s, N[k] === 'goat_dark' ? -0.3 : 0);
    for (const [x, z, ry, s, tint, milk] of farm.cows) this._add('cow', x, z, ry, s, tint, milk);
    this._flocks(); this.ready = true; return this;
  }
  _add(kind, x, z, yaw, s, tint, milk) { const r = hash(x, z), r2 = hash(z + 3, x); this.list.push({ kind, K: KINDS[kind], hx: x, hz: z, x, z, y: fieldHeight(x, z), yaw, s: s * (0.94 + 0.12 * r), tint: tint || (kind === 'goat' ? (r2 < 0.3 ? -0.34 : 0.75 + 0.5 * r) : 0.86 + 0.22 * r2), milk: !!milk, r, r2, mode: milk ? 'stand' : 'graze', t: 1 + 9 * r, ph: r, amp: 0, gz: milk ? 0 : 1, look: 0, pitch: 0, v: 0 }); }
  /** 同種且相距 18 公尺內的算一群，走動時一起往同一個方向移 */
  _flocks() { let id = 0; for (const a of this.list) { if (a.flock) continue; const f = a.flock = { id: id++, dx: 0, dz: 0, n: 0 }, q = [a]; for (let i = 0; i < q.length; i++) { f.n++; for (const b of this.list) if (!b.flock && b.kind === a.kind && (b.hx - q[i].hx) ** 2 + (b.hz - q[i].hz) ** 2 < 324) { b.flock = f; q.push(b); } } } this.flocks = id; }
  _kind(h, buf, B) {
    const K = KINDS[h.name], g0 = h.rig, u = { uTime: this.u.uTime, uHip: { value: new THREE.Vector4(...g0.front, ...g0.hind) }, uKN: { value: new THREE.Vector4(...g0.knee, g0.knee[0] * 1.05, g0.hind[1] - 0.08) }, uTail: { value: new THREE.Vector4(...g0.tail, ...g0.neck) }, uGraze: { value: g0.graze } };
    const mat = new THREE.MeshStandardMaterial({ roughness: 0.85, metalness: 0 }); mat.name = 'disc-herd'; mat.onBeforeCompile = (s) => { Object.assign(s.uniforms, u); applyAir(s, 'vPw'); s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${VERT}`).replace('#include <beginnormal_vertex>', 'vec3 objectNormal = normal, pp = position * 4.0958750; beast(pp, objectNormal);').replace('#include <begin_vertex>', 'vec3 transformed = pp;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vPw; varying vec4 vCo;').replace('#include <map_fragment>', 'diffuseColor.rgb = vCo.rgb;').replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vCo.a;'); }; mat.customProgramCacheKey = () => 'f015-disc-herd-1';
    const lods = h.lods.map((L, l) => { const A = (T, k, s, nm) => new THREE.BufferAttribute(new T(buf, B + L[k][0], L[k][1]), s, nm), g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', A(Int16Array, 'P', 4, true)); g.setAttribute('normal', A(Int8Array, 'N', 4, true)); g.setAttribute('aC', A(Uint8Array, 'C', 4, true)); g.setAttribute('aR', A(Uint8Array, 'R', 4, false)); g.setIndex(A(L.big ? Uint32Array : Uint16Array, 'I', 1)); const cap = l ? K.cap : 8, mk = (n) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4).setUsage(THREE.DynamicDrawUsage); g.setAttribute(n, a); return a; }; const o = { cap, n: 0, P: mk('iP'), A: mk('iA'), B: mk('iB') }; g.instanceCount = 0; const me = o.mesh = new THREE.Mesh(g, mat); me.frustumCulled = false; me.receiveShadow = true; me.visible = false; me.matrixAutoUpdate = false; me.name = `disc-${h.name}-${l}`; this.group.add(me); return o; });
    return { lods, mat, K };
  }
  _free(q, x, z) { const y = walkHeight(x, z, q.y + 0.6); if (Math.abs(y - q.y) > 0.55 || y < 19.5 || fieldSlope(x, z, 1.5) > 0.62) return false; return !pushOut(x, z, y, q.K.r * q.s, this._o) && !treeBlocks(x, z, q.K.r + 0.2); }
  /** 找下一個吃草的位置：在自己的活動範圍內，偏向鄰伴移動的方向 */
  _aim(q) { const f = q.flock; for (let i = 0; i < 7; i++) { const a = Math.random() * T2, d = q.K.roam * (0.3 + 0.7 * Math.random()), x = q.hx + f.dx + Math.cos(a) * d * 0.6, z = q.hz + f.dz + Math.sin(a) * d * 0.6; if (this._free(q, x, z)) { q.tx = x; q.tz = z; return true; } } return false; }
  _step(q, dt, p) {
    const K = q.K, dpx = q.x - p.x, dpz = q.z - p.z, pd = Math.hypot(dpx, dpz); let want = 0, gz = 0, look = 0; q.t -= dt;
    if (!q.milk && q.kind !== 'cow' && pd < 2.6 && Math.abs(p.y - q.y) < 2.5 && q.mode !== 'shy') { q.mode = 'shy'; q.t = 2.2 + q.r; q.tx = q.x + dpx / (pd || 1) * 7 + (q.r - 0.5) * 4; q.tz = q.z + dpz / (pd || 1) * 7 + (q.r2 - 0.5) * 4; }
    if (q.mode === 'graze') { gz = 1; if (q.t < 0) { if (q.r2 < 0.45 || Math.random() < 0.55) { if (this._aim(q)) { q.mode = 'walk'; q.t = 18; } else q.t = 6; } else { q.mode = 'stand'; q.t = 2 + 5 * Math.random(); } } }
    else if (q.mode === 'stand') { look = 0.6 * Math.sin(this.now * 0.4 + q.r * 30); if (pd < 7) look = Math.max(-0.75, Math.min(0.75, turn(Math.atan2(-dpx, -dpz) - q.yaw))); if (q.t < 0 && !q.milk) { q.mode = 'graze'; q.t = 6 + 16 * Math.random(); } }
    else { const dx = q.tx - q.x, dz = q.tz - q.z, d = Math.hypot(dx, dz), shy = q.mode === 'shy'; if (d < 0.5 || q.t < 0) { q.mode = shy ? 'stand' : 'graze'; q.t = shy ? 2 : 8 + 18 * Math.random(); } else { want = K.walk * (shy ? 2.6 : 1) * (0.85 + 0.3 * q.r); const e = turn(Math.atan2(dx, dz) - q.yaw), m = (shy ? 3.6 : 1.3) * dt; q.yaw += Math.max(-m, Math.min(m, e)); if (Math.abs(e) > 1) want *= 0.35; } }
    q.v += (want - q.v) * Math.min(1, dt * 3.5); if (q.v < 0.02) q.v = 0;
    if (q.v) { let nx = q.x + Math.sin(q.yaw) * q.v * dt, nz = q.z + Math.cos(q.yaw) * q.v * dt; for (const o of this.live) if (o !== q) { const ax = nx - o.x, az = nz - o.z, R = K.r * q.s + o.K.r * o.s + 0.08, d2 = ax * ax + az * az; if (d2 < R * R && d2 > 1e-6) { const d = Math.sqrt(d2); nx += ax / d * (R - d) * 0.5; nz += az / d * (R - d) * 0.5; } } if (this._free(q, nx, nz)) { q.x = nx; q.z = nz; q.ph = (q.ph + q.v * dt / (K.stride * q.s)) % 1; } else { q.v *= 0.3; q.t = Math.min(q.t, 0.4); if (q.mode === 'walk' && !this._aim(q)) q.mode = 'graze'; } }
    const L = K.len * q.s, s = Math.sin(q.yaw), c = Math.cos(q.yaw), a = walkHeight(q.x + s * L * 0.5, q.z + c * L * 0.5, q.y + 0.6), b = walkHeight(q.x - s * L * 0.5, q.z - c * L * 0.5, q.y + 0.6), k = Math.min(1, dt * 7); q.y += ((a + b) / 2 - q.y) * (Math.abs((a + b) / 2 - q.y) > 1.5 ? 1 : k); q.pitch += (Math.max(-0.5, Math.min(0.5, Math.atan2(a - b, L))) - q.pitch) * k;
    q.amp += (Math.min(1, q.v / K.walk) - q.amp) * Math.min(1, dt * 5); q.gz += (gz * (1 - Math.min(1, q.amp * 2)) - q.gz) * Math.min(1, dt * 1.6); q.look += (look - q.look) * Math.min(1, dt * 2);
  }
  update(dt, now, cam, p) {
    if (!this.ready) return; this.now = now; this.u.uTime.value = now; const e = cam.position; if (Math.abs(now - this._sel) > 0.4) { this._sel = now; this.live = []; this.drawn = []; for (const q of this.list) { const d = (q.x - e.x) ** 2 + (q.z - e.z) ** 2; if (d < DRAW * DRAW) { q.d = d; this.drawn.push(q); if (d < NEAR * NEAR) this.live.push(q); } } this.drawn.sort((a, b) => a.d - b.d); }
    for (const q of this.live) { const f = q.flock; if (f.at !== now) { f.at = now; const t = now * 0.018 + f.id * 2.4; f.dx = Math.cos(t) * 6 + Math.cos(t * 2.3) * 2; f.dz = Math.sin(t * 1.3) * 6; } this._step(q, dt, p); }
    for (const k in this.kinds) for (const l of this.kinds[k].lods) l.n = 0; const m = cam.matrixWorldInverse.elements;
    for (const q of this.drawn || []) { if (m[2] * q.x + m[6] * (q.y + 1) + m[10] * q.z + m[14] > 4) continue; const d = Math.sqrt(q.d) / this.scale, Ls = this.kinds[q.kind].lods; let l = d < 13 ? 0 : d < 48 ? 1 : 2; while (l < 3 && Ls[l].n >= Ls[l].cap) l++; if (l > 2) continue; const L = Ls[l], i = L.n++ * 4, P = L.P.array, A = L.A.array, B = L.B.array; P[i] = q.x; P[i + 1] = q.y - 0.015; P[i + 2] = q.z; P[i + 3] = q.yaw; A[i] = q.ph; A[i + 1] = q.amp; A[i + 2] = q.gz; A[i + 3] = q.pitch; B[i] = q.s; B[i + 1] = q.tint; B[i + 2] = q.look; B[i + 3] = q.r; }
    for (const k in this.kinds) for (const l of this.kinds[k].lods) { l.mesh.visible = l.n > 0; l.mesh.geometry.instanceCount = l.n; if (l.n) for (const a of [l.P, l.A, l.B]) { a.clearUpdateRanges(); a.addUpdateRange(0, l.n * 4); a.needsUpdate = true; } }
  }
  /** 玩家不會穿過牲畜：身體當成一段膠囊 */
  push(x, z, y, r, out) { let hit = false; for (const q of this.live) { if (Math.abs(y - q.y) > 1.6) continue; const s = Math.sin(q.yaw), c = Math.cos(q.yaw), L = q.K.len * 0.5 * q.s, t = Math.max(-L, Math.min(L, (x - q.x) * s + (z - q.z) * c)), px = q.x + s * t, pz = q.z + c * t, dx = x - px, dz = z - pz, d = Math.hypot(dx, dz) || 1e-4, R = r + q.K.r * 0.62 * q.s; if (d < R) { x = px + dx / d * R; z = pz + dz / d * R; hit = true; } } out[0] = x; out[1] = z; return hit; }
  setQuality(mode) { this.scale = mode === 'cinema' ? 1.3 : mode === 'fast' ? 0.5 : 1; }
  dispose() { this.group.removeFromParent(); for (const k in this.kinds) { for (const l of this.kinds[k].lods) l.mesh.geometry.dispose(); this.kinds[k].mat.dispose(); } }
}
