// 人形角色：動作捕捉片段＋平順銜接＋腳步鎖地。所有角色共用 motion.glb，各自有站姿與走法
import { swordMesh, scabbardMesh } from './weapons.js';
import { heroFace } from './hero.js';
import { setupFace } from './face.js';
import { figureFace } from './dust.js';
import { fuse } from '../../floor-029/vendor/smooth/still.js';
export { swordMesh };
import * as THREE from 'three';
import { clamp, lerp, damp, smooth, wrapA, dampA, TAU } from './util.js';
import { lib, mix, mixq, N } from './motion.js';
import { Body } from './body.js';
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), Q = () => new THREE.Quaternion(), eul = new THREE.Euler();
const v0 = V(), v1 = V(), v2 = V(), v3 = V(), q0 = Q(), q1 = Q(), PA = () => new Float32Array(N), T0 = PA(), T1 = PA(), T2 = PA(), R0 = [0, 0], R1 = [0, 0];
// 動作：c 片段、m [遊戲時間, 片段時間] 對照、hit 判定、can 可接下一招、in 銜接秒數、up 只動上半身、loco 腿跟著移動走
export const ACT = {
  a1: { c: 'swA', d: 1.16, hit: [.17, .31], can: .36, in: .10, m: [[0, .02], [.34, .35], [1.16, 1.32]] },
  a2: { c: 'swB', d: 1.10, hit: [.15, .28], can: .37, in: .10, m: [[0, .04], [.20, .30], [.36, .45], [1.10, 1.45]] },
  a3: { c: 'swC', d: 1.25, hit: [.34, .50], can: .66, in: .10, m: [[0, .02], [.42, .68], [.58, .84], [1.25, 1.60]] },
  s1: { c: 'slam', d: 1.42, hit: [.48, .62], can: 1.05, glow: [.06, .72], in: .14, m: [[0, 0], [.34, .33], [.45, .38], [.56, .52], [.98, .76], [1.42, 1.40]] },
  s2: { c: 'dash', d: 1.30, hit: [.28, .56], can: .86, glow: [.05, .60], in: .12, m: [[0, .02], [.26, .20], [.54, .46], [.84, .86], [1.30, 1.45]], thrust: [.20, .30, .72, .98] },
  guard: { c: 'block', d: 9, hold: true, in: .10, m: [[0, .06], [.12, .22], [9, .5]], up: 1 },
  parry: { c: 'block', d: .50, can: .2, in: .05, m: [[0, .30], [.50, 1.1]], up: 1 },
  hit: { c: 'hit', d: .46, gz: .15, in: .05, m: [[0, 0], [.46, .33]], up: 1 },
  drink: { c: 'drink', d: 1.20, gz: .35, can: .7, in: .16, m: [[0, .06], [1.20, 1.30]], up: 1, left: 1 },
  plant: { c: 'chop', d: 2.50, gz: .25, in: .22, m: [[0, .38], [.45, .97], [.61, 1.14], [1.16, 1.94], [1.31, 2.11], [1.86, 2.91], [2.01, 3.08], [2.50, 3.45]], prop: 'mallet', strike: [0, -.02, 1] },
  forge: { c: 'chop', d: 3.10, gz: 0, in: .25, m: [[0, .42], [.48, .97], [.64, 1.14], [1.34, 1.94], [1.50, 2.11], [2.20, 2.91], [2.36, 3.08], [3.10, 3.62]], strike: [0, -.42, 1] },
  // 扛糧袋：蹲下抱住、甩上肩；放下就倒過來。拉棘爪桿：雙手由高往下壓
  heave: { c: 'cidle', d: 1.25, gz: .1, in: .16, m: [[0, 0], [1.25, 1.25]], sack: 1 }, lay: { c: 'cidle', d: 1.05, gz: .1, in: .16, m: [[0, 0], [1.05, 1.05]], sack: -1 }, pour: { c: 'cidle', d: 1.0, gz: .1, in: .16, m: [[0, 0], [1, 1]], sack: 2 },
  pull: { c: 'cidle', d: 1.7, gz: .5, in: .2, m: [[0, 0], [1.7, 1.7]], pull: 1 }, stir: { c: 'cidle', d: 5.2, gz: .2, in: .4, m: [[0, 0], [5.2, 5.2]], up: 1, stir: 1 },
  winch: { c: 'cidle', d: 2.4, in: .25, m: [[0, 0], [2.4, 2.4]], crank: 1, gz: .6 },
  wave: { c: 'wave', d: 2.9, gz: .7, in: .3, m: [[0, .45], [2.9, 3.35]], up: 1 },
  yes: { c: 'yes', d: 2.4, in: .3, m: [[0, 0], [2.4, 2.4]], up: 1 }, no: { c: 'no', d: 2.4, in: .3, m: [[0, 0], [2.4, 2.4]], up: 1 }, give: { c: 'act', d: 1.9, in: .25, m: [[0, 0], [1.9, 1.95]], up: 1 },
  death: { c: 'death', d: 2.3, hold: true, in: .12, m: [[0, .10], [.9, 1.40], [2.3, 2.4]], free: 1 }, getup: { c: 'getup', d: 1.45, in: .01, m: [[0, 0], [1.45, 1.5]], free: 1 },
};
// 各角色的站姿與走法。post：脊椎前傾、wide：兩腳距離、tempo：呼吸與晃動快慢
const EY = { x: 0, y: 0 };
const STYLE = {
  hero: { idle: 'idle', walk: 'walk', run: 'run', sprint: 'sprint', post: 0, tempo: 1 }, yandi: { idle: 'staff', walk: 'walkF', run: 'jog', sprint: 'run', post: -.02, tempo: .9 },
  osla: { idle: 'fold', walk: 'walk', run: 'jog', sprint: 'run', post: .03, tempo: .72, wide: 1.1 }, sig: { idle: 'stand', walk: 'walk', run: 'jog', sprint: 'run', post: .02, tempo: .95, wide: 1.12 },
  marta: { idle: 'stand', walk: 'walk', run: 'jog', sprint: 'run', post: .06, tempo: .8, wide: 1.08 }, nilo: { idle: 'idle', walk: 'walkF', run: 'jog', sprint: 'run', post: .05, tempo: 1.25, wide: .95 },
};
export function poleMesh() { const g = new THREE.Group(), w = new THREE.MeshStandardMaterial({ color: '#8a6a4c', roughness: .7 }), m = new THREE.MeshStandardMaterial({ color: '#b9c4d0', metalness: .9, roughness: .28 }); const s = new THREE.Mesh(new THREE.CylinderGeometry(.018, .02, 1.7, 8), w); s.position.y = .1; const t = new THREE.Mesh(new THREE.ConeGeometry(.045, .34, 4), m); t.position.y = 1.12; const h = new THREE.Mesh(new THREE.TorusGeometry(.09, .015, 6, 10, Math.PI * 1.1), m); h.position.set(.06, .92, 0); h.rotation.z = -1; for (let i = 0; i < 7; i++) { const r = new THREE.Mesh(new THREE.CylinderGeometry(.023, .023, .018, 8), i % 2 ? new THREE.MeshStandardMaterial({ color: '#b3232b' }) : m); r.position.y = -.6 + i * .2; g.add(r); } g.add(s, t, h); g.traverse(o => { if (o.isMesh) o.castShadow = true; }); g.userData.L = 1.25; return g; }
export function malletMesh() { const g = new THREE.Group(), w = new THREE.MeshStandardMaterial({ color: '#8a6a4c', roughness: .75 }), i = new THREE.MeshStandardMaterial({ color: '#7d838d', metalness: .85, roughness: .4 }); const h = new THREE.Mesh(new THREE.CylinderGeometry(.017, .02, .78, 8), w); h.position.y = .16; const m = new THREE.Mesh(new THREE.CylinderGeometry(.075, .075, .26, 12).rotateX(Math.PI / 2), w); m.position.y = .52; g.add(h, m); for (const z of [-.1, .1]) { const r = new THREE.Mesh(new THREE.TorusGeometry(.076, .011, 6, 14), i); r.position.set(0, .52, z); g.add(r); } g.traverse(o => { if (o.isMesh) o.castShadow = true; }); return g; }
export function hammerMesh() { const g = new THREE.Group(), w = new THREE.MeshStandardMaterial({ color: '#7a5a3e', roughness: .75 }), i = new THREE.MeshStandardMaterial({ color: '#8f959f', metalness: .9, roughness: .35 }); const h = new THREE.Mesh(new THREE.CylinderGeometry(.013, .016, .40, 8), w); h.position.y = .10; const m = new THREE.Mesh(new THREE.BoxGeometry(.055, .06, .17), i); m.position.y = .30; g.add(h, m); g.traverse(o => { if (o.isMesh) o.castShadow = true; }); return g; }
export function ladleMesh() { const g = new THREE.Group(), w = new THREE.MeshStandardMaterial({ color: '#8a6a4c', roughness: .75 }), i = new THREE.MeshStandardMaterial({ color: '#8f959f', metalness: .9, roughness: .35 }); const h = new THREE.Mesh(new THREE.CylinderGeometry(.012, .015, .95, 8), w); h.position.y = .34; const m = new THREE.Mesh(new THREE.SphereGeometry(.07, 10, 6, 0, TAU, 0, Math.PI / 2), i); m.position.set(0, .82, .03); g.add(h, m); g.traverse(o => { if (o.isMesh) o.castShadow = true; }); return g; }
const warp = (m, t) => { let i = 0; while (i < m.length - 2 && m[i + 1][0] <= t) i++; const a = m[i], b = m[i + 1]; return lerp(a[1], b[1], clamp((t - a[0]) / (b[0] - a[0]))); };
const euq = (x, y, z, o) => o.setFromEuler(eul.set(x, y, z, 'YXZ'));
export class Human {
  constructor(glb, { weapon = null, scale = 1, style = 'hero', prop = null } = {}) {
    this.root = new THREE.Group(); this.tilt = new THREE.Group(); this.root.add(this.tilt); const y = this.y = new Body(glb, scale); this.model = y.model; this.mesh = y.mesh; this.visage = y.faceMesh ? setupFace(y.faceMesh) : y.avatar?.shared ? heroFace(this.model) : null; if (y.faceMesh) figureFace(y.faceMesh.material, .8); if (y.avatar) for (const o of y.skins) if (o !== y.faceMesh) figureFace(o.material, .9); this.b = y.b; this.tilt.add(this.model); this.scale = scale; this.hipY = this.b.Hips.position.y; this.sty = STYLE[style] || STYLE.hero; y.wide = this.sty.wide || 1; this.pole = !!weapon && weapon.userData.L > 1.1;
    this.P = PA(); this.X = PA(); this.D = PA(); this.D.fill(0); this.bt = 1; this.bT = .2; this.fresh = true; // P 目標、X 上一幀輸出、D 銜接差
    this.t = Math.random() * 9; this.ph = 0; this.spd = 0; this.mv = 0; this.dir = 0; this.combat = 0; this.talk = 0; this.tw = 0; this.act = null; this.roll = 0; this.armed = false; this.look = 0; this.lookX = 0; this.lean = 0; this.stepSign = 1; this.st = { hy: 0 };
    this.ft = [0, 1].map(() => ({ on: false, x: 0, z: 0, a: 0, ox: 0, oz: 0, oa: 0, st: -1, sx: 0, sz: 0, sa: 0 })); this.pv = V(); this.vel = V(); this.ac = V(); this.pa = 0; this.lx = 0; this.lz = 0; this.kk = V(); this.kv = V(); this.gz = [0, 0, 0, 0, 1]; this.up = 0; this.wa = 0; this.sw = null; this.load = null; this.cw = 0; this.sk0 = [V(), Q()]; this.wl = V();
    const hold = () => { const g = new THREE.Group(); this.b.HandR.add(g); y.gripTo(g, 'R'); return g; };
    if (weapon) { this.wp = fuse(weapon, [weapon.userData.blade]); this.wpHolder = hold(); this.wpBack = new THREE.Group(); if (y.avatar && !this.pole) y.avatar.sheath(this.wpBack); this.b.Chest.add(this.wpBack); if (y.avatar?.cape) { this.wpBack.position.set(.17, .26, -.215); this.wpBack.rotation.set(.12, 0, Math.PI - .62); } else { this.wpBack.position.set(-.122, .226, -.123); this.wpBack.rotation.set(.006, 0, -Math.PI + .33); } (this.pole ? this.wpHolder : this.wpBack).add(weapon); if (this.pole) this.armed = false; else this.wpBack.add(fuse(scabbardMesh(weapon.userData.L))); }
    if (prop) { this.prop = prop; this.propH = hold(); this.propH.add(fuse(prop)); }
  }
  setArmed(v) { if (!this.wp || v === this.armed) return; this.armed = v; if (this.pole) return; if (v || !this.root.visible) { this.sw = null; (v ? this.wpHolder : this.wpBack).add(this.wp); } else this.sw = 0; }
  // 糧袋跟著肩膀走。mode 1 從地上扛起、0 已經在肩上
  carryAt(mesh, lift = false) { this.load = mesh; this.model.add(mesh); mesh.scale.setScalar(1 / this.scale); mesh.visible = true; if (lift) this.play('heave'); else { this.cw = 1; } this.ls = lift ? 0 : 1; }
  // 放手：把糧袋交還給場景
  letGo() { const m = this.load; this.load = null; return m; }
  play(n, sp = 1, o = {}) { const def = ACT[n]; if (this.act && this.act.n === n && def.hold) return this.act; this.act = { n, def, t: 0, sp }; this.blend(def.in ?? .15); if (def.prop === 'mallet' && !this.mal) { this.mal = malletMesh(); this.malH = new THREE.Group(); this.b.HandR.add(this.malH); this.y.gripTo(this.malH, 'R'); this.malH.add(this.mal); } if (n === 'hit' || n === 'parry') this.kick(o.amp ?? 1, n === 'parry' ? 1 : 0); return this.act; }
  stop() { if (this.act) this.blend(this.act.def.free ? .3 : .24); this.act = null; }
  // 銜接：記住目前畫面與新動作的差，慢慢歸零
  blend(T) { this.want = T; }
  // 受力晃動：往後仰再彈回
  kick(k, par) { this.kv.x -= (par ? 2.2 : 5.2) * k; this.kv.y += (Math.random() < .5 ? -1 : 1) * 3.2 * k; this.kv.z += (Math.random() - .5) * 3 * k; }
  // 這一步動作本身要帶動多少位移（公尺，角色朝向座標）
  advance(dt, o = { x: 0, z: 0 }) { o.x = o.z = 0; const a = this.act; if (!a || a.def.up) return o; const c = a.def.c; if (lib.m.c[c].loop) return o; const k = this.y.H * this.scale; lib.m.root(c, warp(a.def.m, a.t), R0); lib.m.root(c, warp(a.def.m, a.t + dt * a.sp), R1); o.x = (R1[0] - R0[0]) * k; o.z = (R1[1] - R0[1]) * k; return o; }
  bladeWorld(base, tip) { this.wp.updateWorldMatrix(true, false); base.set(0, .12, 0).applyMatrix4(this.wp.matrixWorld); tip.set(0, this.wp.userData.L + .06, 0).applyMatrix4(this.wp.matrixWorld); }
  // 走、跑、衝刺與側走：各片段左腳著地對齊同一相位，步幅跟速度走
  loco(v, dt, o) {
    const M = lib.m, S = this.sty, k = this.y.H * this.scale, c = Math.cos(this.dir), s = Math.sin(this.dir), L = this._l || (this._l = []); L.length = 0; const f = Math.max(0, c) ** 2, bk = Math.max(0, -c) ** 2, sd = s * s; const sp = n => M.c[n].sl * k / M.c[n].dur, vw = sp(S.walk), vr = sp(S.run), vs = Math.max(sp(S.sprint), vr + 1.5);
    if (f > .02) { const r = clamp((v - vw * 1.12) / (vr * .92 - vw * 1.12)) * (1 - .65 * this.cw), p = clamp((v - vr * 1.06) / (vs * .93 - vr * 1.06)); if (r < 1) L.push([S.walk, f * (1 - r)]); if (r > 0 && p < 1) L.push([S.run, f * r * (1 - p)]); if (p > 0) L.push([S.sprint, f * p]); } if (bk > .02) L.push(['back', bk]); if (sd > .02) L.push([s > 0 ? 'left' : 'right', sd]);
    let W = 0, sl = 0, du = 0; for (const e of L) { W += e[1]; sl += e[1] * M.c[e[0]].sl; du += e[1] * M.c[e[0]].dur; } sl = sl / W * k; du /= W; const q = v * du / sl, kk = clamp(Math.sqrt(q), .5, f > .5 ? 1.32 : 1.45); this.ph = (this.ph + dt * v / (sl * kk)) % 1; let acc = 0, bits = 0, best = 0, ro = .5;
    for (const e of L) { const w = e[1] / W, m = M.c[e[0]]; const b = M.sample(e[0], this.ph * m.dur, acc ? T1 : o); if (acc) mix(o, T1, w / (acc + w), o); acc += w; if (w > best) { best = w; bits = b; ro = m.ro; } } this.stepSign = this.ph < ro ? 1 : -1;
    for (let j = 0; j < 2; j++) { const p = 71 + j * 3; o[p + 2] = o[70] + (o[p + 2] - o[70]) * lerp(1, kk, Math.max(f, bk)); if (sd > .05) o[p] = o[68] + (o[p] - o[68]) * lerp(1, kk, sd); } o[69] -= Math.max(0, kk - 1) * .035; return bits;
  }
  update(dt, speed = 0, dir = 0) {
    const M = lib.m, y = this.y, P = this.P, a = this.act, S = this.sty; dt = Math.min(dt, .05); this.t += dt; const rolling = this.roll > 0; this.combat = damp(this.combat, this.armed ? 1 : 0, 5, dt); this.tw = damp(this.tw, this.talk ? 1 : 0, 5, dt);
    // 速度與加速度（世界座標），用來算起步、煞車、轉彎的重心
    const rp = this.root.position; if (this.fresh) this.pv.copy(rp); const iv = 1 / Math.max(dt, 1e-3); v0.copy(rp).sub(this.pv).multiplyScalar(iv).setY(0); this.pv.copy(rp); if (v0.lengthSq() > 900) { v0.copy(this.vel); this.unplant(); } v1.copy(v0).sub(this.vel).multiplyScalar(iv); this.vel.lerp(v0, 1 - Math.exp(-18 * dt)); this.ac.lerp(v1.clampLength(0, 24), 1 - Math.exp(-9 * dt));
    const ya = this.root.rotation.y, sy = Math.sin(ya), cy = Math.cos(ya); const was = this.spd; this.spd = damp(this.spd, speed, speed > this.spd ? 15 : 19, dt); const v = this.spd; if (rolling !== this.wasR) { this.wasR = rolling; this.blend(rolling ? .09 : .30); } if (was < .15 && v >= .15) this.ph = this.ft[0].on && this.vel.lengthSq() > .01 ? .14 : .64; if (speed > .3) this.dir = was < .15 ? dir : dampA(this.dir, dir, 17, dt); const mv = smooth(.10, 1.05, v);
    // 底層：站立 ↔ 移動
    let bits = 3; const cb = this.combat; const it = this.t * S.tempo; if (mv < 1) { M.sample(S.idle, it, P); if (cb > .01) { M.sample('cidle', this.t, T1); mix(P, T1, cb * (this.pole ? .8 : .68), P); } } if (mv > 0) { const b = this.loco(Math.max(v, .25), dt, T2); if (mv > .5) bits = b; mix(P, T2, mv, P); }
    if (this.tw > .01 && mv < .9) { M.sample('talk', this.t * lerp(.9, 1.1, S.tempo - .5), T1); this.upper(P, T1, this.tw * (1 - mv), 2); }
    // 動作層
    let air = false; if (rolling) { bits = M.sample('roll', Math.min(1, this.roll) * .98, P); air = this.roll < .72; } else if (a) { a.t += dt * a.sp; const D = a.def, ct = warp(D.m, a.t); const b = M.sample(D.c, ct, T1); if (D.up || (v > .8 && !D.free && !D.hit)) this.upper(P, T1, D.left ? 1 : 1, D.left ? 1 : 2, D.n === 'guard' ? .5 : 0); else { P.set(T1); bits = b; } if (D.free) air = ct > .6 && D.c === 'death' || D.c === 'getup' && ct < 1.0; if (a.t >= D.d && !D.hold) { this.act = null; this.blend(.3); } }
    // 銜接
    if (this.want != null) { if (this.fresh) this.bt = 1; else { const X = this.X, D = this.D; for (let p = 0; p < 68; p += 4) { q0.fromArray(P, p).invert(); q1.fromArray(X, p).premultiply(q0); if (q1.w < 0) q1.set(-q1.x, -q1.y, -q1.z, -q1.w); q1.toArray(D, p); } for (let i = 68; i < N; i++) D[i] = X[i] - P[i]; this.bT = this.want; this.bt = 0; } this.want = null; }
    if (this.bt < 1) { this.bt = Math.min(1, this.bt + dt / this.bT); const u = this.bt, w = 1 - u * u * u * (u * (u * 6 - 15) + 10), D = this.D; for (let p = 0; p < 68; p += 4) { q0.fromArray(P, p); q1.set(D[p] * w, D[p + 1] * w, D[p + 2] * w, 1 - w + D[p + 3] * w).normalize(); q0.multiply(q1).toArray(P, p); } for (let i = 68; i < N; i++) P[i] += D[i] * w; }
    this.X.set(P); this.fresh = false;
    // 疊加：呼吸、姿態、看向目標、受力
    const br = Math.sin(this.t * 1.75 * S.tempo), kx = this.kk, kvv = this.kv; kvv.addScaledVector(kx, -190 * dt).multiplyScalar(Math.exp(-11 * dt)); kx.addScaledVector(kvv, dt); const free = a && a.def.free; const calm = 1 - Math.min(1, v / 3);
    const g = this.gz; if (!a && calm > .5 && !this.armed) { g[4] -= dt; if (g[4] < 0) { g[4] = 1.4 + Math.random() * 3.6; g[2] = Math.random() < .35 ? 0 : (Math.random() - .5) * .9; g[3] = (Math.random() - .5) * .22; } } else g[2] = g[3] = 0; g[0] = damp(g[0], g[2], 5, dt); g[1] = damp(g[1], g[3], 5, dt); const near = Math.min(1, Math.abs(this.look) * 4 + this.tw), ly = clamp(this.look + g[0] * (1 - near), -1.25, 1.25), lxx = this.lookX + g[1] * (1 - near) + (a && a.n === 'drink' ? -.18 * Math.sin(clamp(a.t / 1.1) * Math.PI) : 0);
    if (this.visage) { this.visage.shut = a && (a.n === 'dead' || a.n === 'down') && a.t > .9 ? 1 : a && a.def.hit && a.t < .22 ? .9 : 0; EY.x = g[2] * .9 + this.look * .30; EY.y = g[3] * -1.2 - this.lookX * .3; this.visage.update(dt, EY); }
    if (!rolling && !free) { this.add(P, 1, S.post * calm - .13 * cb * calm * (a && !(a.def.crank || a.n === 'guard') ? 0 : 1) + br * .008 + kx.x * .5, ly * .10 + kx.y * .4, kx.z * .5); this.add(P, 2, br * .012 + kx.x * .5, ly * .16 + kx.y * .6, kx.z * .5); this.add(P, 3, -kx.x * .5 - br * .006, -kx.y * .3, 0); this.add(P, 4, -kx.x * .7, -kx.y * .4, 0); }
    // 重心：加速往前、煞車往後、轉彎往內
    const az = this.ac.x * sy + this.ac.z * cy, ax = this.ac.x * cy - this.ac.z * sy, lk = rolling || free ? 0 : a && !a.def.up ? .25 : 1; const w = wrapA(ya - this.pa) * iv; this.pa = ya; this.lx = damp(this.lx, clamp(az * .0125, -.24, .20) * lk + this.lean, 9, dt); this.lz = damp(this.lz, clamp(-ax * .010 - clamp(w, -5, 5) * v * .0045, -.22, .22) * lk, 9, dt); this.cw = damp(this.cw, this.load && !(a && a.def.sack) ? 1 : 0, 6, dt); euq(this.lx + this.wl.x, 0, this.lz + this.wl.z + this.cw * .05, y.lean); this.dr = damp(this.dr || 0, lk * clamp(-az * .0045, 0, .10) + this.cw * .035, 9, dt); y.drop = this.dr;
    if (a && a.def.sack) { const k = this.stoop(a), up = a.def.sack === 2 ? .35 : 1; y.drop += k * y.H * .44 * up; this.add(P, 0, k * .42 * up, 0, 0); this.add(P, 1, k * .34 * up, 0, 0); this.add(P, 2, k * .20 * up, 0, 0); P[70] -= k * .13 * up; } else if (a && a.def.pull) { const k = smooth(.45, 1.0, a.t) * (1 - smooth(1.3, 1.65, a.t)); y.drop += k * y.H * .16; this.add(P, 1, k * .34 - .08, 0, 0); P[70] -= k * .08; } else if (this.cw > .01) { this.add(P, 1, .10 * this.cw, 0, .055 * this.cw); this.add(P, 2, .05 * this.cw, 0, .05 * this.cw); this.add(P, 4, -.10 * this.cw, 0, -.06 * this.cw); }
    // 腳：著地就鎖在世界座標，差太多就補一小步
    this.plant(dt, P, bits, air || rolling, v, ya, sy, cy, mv); y.pose(P); if (!rolling && !free) { this.gw = damp(this.gw ?? .7, a ? (a.def.gz ?? .45) : .72, 8, dt); const pt = lxx + .03; y.gaze(v0.set(Math.sin(ly) * Math.cos(pt), -Math.sin(pt), Math.cos(ly) * Math.cos(pt)), this.gw); } this.hands(dt, v, mv, a); if (y.x) this.digits(dt, v, a); y.write(); if (y.avatar) y.avatar.update(dt);
  }
  // 上半身改用 T 的姿勢；k 2＝軀幹加雙手，1＝左手與部分軀幹
  upper(P, T, w, k) { q0.fromArray(P, 0).invert(); q1.fromArray(T, 0).premultiply(q0); const s = T0; s.set(T); q0.fromArray(T, 4).premultiply(q1).toArray(s, 4); const tr = k === 2 ? w : w * .5; for (let j = 1; j < 5; j++) mixq(P, s, tr, P, j * 4); for (let j = 5; j < 8; j++) mixq(P, s, w, P, j * 4); if (k === 2) for (let j = 8; j < 11; j++) mixq(P, s, w, P, j * 4); for (let i = 77; i < 83; i++) P[i] = lerp(P[i], s[i], i > 79 && k !== 2 ? 0 : w); }
  add(P, j, x, yy, z) { const p = j * 4; q0.fromArray(P, p).premultiply(euq(x, yy, z, q1)).toArray(P, p); }
  // 換座標原點：腳印和上一步的位置一起移，不會滑步
  shift(dx, dy, dz) { this.pv.x += dx; this.pv.y += dy; this.pv.z += dz; for (const f of this.ft) { f.x += dx; f.z += dz; f.ox += dx; f.oz += dz; } this.y.avatar?.reset(); }
  // 瞬移、重生或讀檔不沿用上個場景的腳印與煞車慣性。
  resetStride() {
    this.y.avatar?.reset();
    this.unplant();
    this.pv.copy(this.root.position);
    this.pa = this.root.rotation.y;
    this.vel.set(0, 0, 0);
    this.ac.set(0, 0, 0);
    this.spd = this.dir = this.lx = this.lz = this.dr = this.look = 0;
    this.fresh = true;
  }
  unplant() { for (const f of this.ft) { f.on = false; f.st = -1; f.ox = f.oz = f.oa = 0; } }
  plant(dt, P, bits, air, v, ya, sy, cy, mv) {
    const y = this.y, rp = this.root.position, sc = this.scale; for (let s = 0; s < 2; s++) {
      const f = this.ft[s], o = this.ft[1 - s], t = y.foot(P, s, v0), wx = rp.x + (t.x * cy + t.z * sy) * sc, wz = rp.z + (t.z * cy - t.x * sy) * sc, on = !air && (bits >> s & 1); let lift = 0;
      if (air) f.st = -1;
      if (f.st >= 0) { f.st += dt / lerp(.25, .12, mv); const u = Math.min(1, f.st), w = 1 - smooth(0, 1, u); f.ox = f.sx * w; f.oz = f.sz * w; f.oa = f.sa * w; lift = Math.sin(u * Math.PI) * clamp(Math.hypot(f.sx, f.sz) * .28 + Math.abs(f.sa) * .05, .02, .11); if (u >= 1) f.st = -1; }
      else if (on) { if (!f.on) { f.on = true; f.x = wx + f.ox; f.z = wz + f.oz; f.a = ya + f.oa; } f.ox = f.x - wx; f.oz = f.z - wz; f.oa = wrapA(f.a - ya); const d = Math.hypot(f.ox, f.oz), lim = lerp(.10, .27, mv); if (d > 1.2) { f.on = false; f.ox = f.oz = f.oa = 0; } else if ((d > lim || Math.abs(f.oa) > .42) && (o.st < 0 || d > lim * 2.4)) { f.on = false; f.st = 0; f.sx = f.ox; f.sz = f.oz; f.sa = f.oa; } }
      else { f.on = false; const k = Math.exp(-(air ? 22 : 11) * dt); f.ox *= k; f.oz *= k; f.oa *= k; }
      y.off[s].set((f.ox * cy - f.oz * sy) / sc, lift, (f.ox * sy + f.oz * cy) / sc); y.fy[s] = f.oa;
    }
  }
  // 蹲低的程度：扛起是「下去再起來」，放下是反過來
  stoop(a) { const t = a.t; return a.def.sack === 1 ? smooth(0, .42, t) * (1 - smooth(.56, 1.12, t)) : a.def.sack === 2 ? smooth(.1, .5, t) * (1 - smooth(.6, .95, t)) : smooth(.08, .58, t) * (1 - smooth(.70, 1.0, t)); }
  sackHold(a) {
    const y = this.y, m = this.load, W = y.W[2], k = 1 / this.scale; const S = y.sh.R; v0.set(S.x - .13 * k, S.y + .20 * k, -.08 * k).applyQuaternion(W).add(v1.copy(y.rest.Chest).applyQuaternion(y.W[1])).add(v1.copy(y.rest.Spine).applyQuaternion(y.W[0])).add(y.b.Hips.position); q0.copy(W).multiply(q1.setFromEuler(eul.set(-.12, .06, .26, 'YXZ'))); let u = 1;
    if (a && a.def.sack) { const t = a.t; u = a.def.sack === 1 ? smooth(.44, 1.05, t) : a.def.sack === 2 ? 1 - smooth(.18, .62, t) : 1 - smooth(.10, .62, t); const gy = a.def.sack === 2 ? .92 * k : (a.gy ?? .19) * k; v2.set(0, gy, .52 * k); q1.setFromEuler(eul.set(0, Math.PI / 2, 0)); const e = u * u * (3 - 2 * u); v0.lerpVectors(v2, v0, e); v0.z += Math.sin(u * Math.PI) * .10 * k; v0.y += Math.sin(u * Math.PI) * .05; q0.copy(q1).slerp(q1.setFromEuler(eul.set(-.12, .06, .26, 'YXZ')).premultiply(W), e); } m.position.copy(v0); m.quaternion.copy(q0); this.ls = u; return u;
  }
  // 手指握多緊：右手握兵器全握，扛袋攤平托住，跑步握拳，揮手張開，其餘自然微彎
  digits(dt, v, a) {
    const D = a && a.def, n = a && a.n, run = smooth(2.2, 4.4, v), calm = .30 + .05 * Math.sin(this.t * .9), sheath = this.sw != null ? smooth(.62, .74, this.sw) : 1, G = this.y.grip;
    const tool = this.malH?.visible || this.propH?.visible || this.wp && this.wp.parent === this.wpHolder && this.wpHolder.visible; let r = tool ? 1 : lerp(calm, .8, run), l = lerp(calm + .04 * Math.sin(this.t * .7 + 1), .8, run);
    if (this.sw != null) r = 1 - sheath * .7; if (this.pole && (this.combat > .5 || D && !D.up)) l = 1; if (D && (D.crank || D.pull || D.stir)) l = 1; if (this.vialH?.visible) l = .62; if (D && (D.crank || D.pull)) r = 1;
    if (this.load) { r = .22; l = D && D.sack ? .22 : l; } if (n === 'wave' || n === 'give') { if (!tool) r = .06; l = Math.min(l, .15); } if (D && D.hit || n === 'dead' || n === 'down') l = .12;
    const k = 1 - Math.exp(-14 * dt); G.R[0] += (r - G.R[0]) * k; G.L[0] += (l - G.L[0]) * k; for (const S of ['L', 'R']) G[S][1] += ((G[S][0] > .85 ? 1 : G[S][0] * .6) - G[S][1]) * k * .8; // 拇指慢一點跟上
  }
  // 手與武器：握法、雙手持、絞盤、收劍
  hands(dt, v, mv, a) {
    const y = this.y, n = a && a.n, D = a && a.def; if (this.load) { const u = this.sackHold(a), m = this.load, k = 1 / this.scale, two = D && D.sack ? (D.sack === 1 ? smooth(.12, .40, a.t) : 1) * (D.sack === 1 ? 1 - smooth(.92, 1.2, a.t) : 1 - smooth(D.d - .3, D.d, a.t)) : 0; const c = v2.copy(m.position); y.reach('R', v1.set(-.24, .06, .20).multiplyScalar(k).applyQuaternion(m.quaternion).add(c), D && D.sack ? Math.max(two, u) : Math.max(.2, this.cw), v3.set(-.7, -.55, .35)); if (two > .01) y.reach('L', v1.set(.24, -.02, -.10).multiplyScalar(k).applyQuaternion(q1.setFromAxisAngle(v3.set(0, 1, 0), -Math.PI / 2 * (1 - u)).premultiply(m.quaternion)).add(c), two, v3.set(.8, -.4, .1)); return; }
    if (D && D.pull) { const w = smooth(0, .35, a.t) * (1 - smooth(1.3, 1.65, a.t)), k = smooth(.45, 1.0, a.t); for (const [S, s] of [['R', -1], ['L', 1]]) y.reach(S, v1.set(s * .05, lerp(y.H * 1.52, y.H * 1.02, k), lerp(.52, .40, k)), w, v3.set(s * .8, -.6, 0)); }
    if (D && D.stir) { const w = smooth(0, .5, a.t) * (1 - smooth(D.d - .5, D.d, a.t)), q = a.t * 2.6; v1.set(-.14 + Math.cos(q) * .10, y.H * 1.20, .42 + Math.sin(q) * .10); y.reach('R', v1, w); y.aim(v3.set(-.05 - Math.cos(q) * .18, -1, .18 - Math.sin(q) * .16), w); } if (this.malH) { const m = D && D.prop === 'mallet'; this.malH.visible = !!m; if (this.wp && !this.pole) this.wpHolder.visible = !m; } if (this.propH) this.propH.visible = !this.tw || this.tw < .6;
    if (this.pole) { // 量冰桿：平時當杖、跑步平拿、戰鬥雙手
      const fight = Math.max(this.combat, a && !D.up ? 1 : 0), up = (1 - fight) * (1 - smooth(2.2, 3.4, v)), run = (1 - fight) * (1 - up); y.hand('R', v0); if (run > .02) { v1.set(-.27, y.H * .93 + Math.sin(this.ph * TAU * 2) * .02, .03 + Math.sin(this.ph * TAU) * .07); y.reach('R', v1, run * .8); } y.aim(v2.set(-.02, 1, .10), up * .92); y.aim(v2.set(-.10, .12, 1), run); const sl = lerp(lerp(.05, .28, run), .75 - v0.y / 1, up); this.wa = damp(this.wa, sl, 10, dt); this.wp.position.y = this.wa; if (fight > .02) { if (!a) { v1.set(-.24, y.H * .98, -.04); y.reach('R', v1, fight * (1 - mv) * .8); y.aim(v2.set(.42, .24, 1), fight * .85); } this.offhand(.40, fight * (a && D.up ? .3 : 1), this.wpHolder); }
    } else if (this.wp) {
      if (this.armed && !a) { y.aim(v2.set(-.16, .50, 1), .75 * this.combat * (1 - mv)); const run = smooth(2.4, 4.2, v) * this.combat; if (run > .02) { y.hand('R', v0); v1.set(-.33, y.H * .97, -.08 + Math.sin(this.ph * TAU) * .10); y.reach('R', v1, run * .62); y.aim(v2.set(-.45, -.18, -.8), run * .85); } }
      if (D && D.thrust) { const [p, q, r, e] = D.thrust, w = smooth(p, q, a.t) * (1 - smooth(r, e, a.t)); if (w > .01) { y.shoulder('R', v0); v1.set(v0.x + .10, v0.y - .10, v0.z + .62); y.reach('R', v1, w); y.aim(v2.set(.02, .02, 1), w); } }
      if (this.sw != null) { this.sw += dt; const t = this.sw, w = smooth(0, .26, t) * (1 - smooth(.36, .66, t)); y.shoulder('R', v0); v1.set(.06, .16, -.20).applyQuaternion(y.W[2]).add(v0); v1.x += .06; y.reach('R', v1, w, v2.set(-.6, .7, .2)); if (t > .30 && this.wp.parent !== this.wpBack) this.wpBack.add(this.wp); if (t > .68) this.sw = null; }
    }
    if (D && D.left) { if (!this.vial) { const g = this.vial = new THREE.Group(), c = new THREE.Mesh(new THREE.CylinderGeometry(.026, .032, .11, 10), new THREE.MeshStandardMaterial({ color: '#e2574a', emissive: '#7a1d18', roughness: .25 })), k = new THREE.Mesh(new THREE.CylinderGeometry(.012, .016, .04, 8), new THREE.MeshStandardMaterial({ color: '#c9b48a' })); k.position.y = .07; g.add(c, k); const H = this.vialH = new THREE.Group(); this.b.HandL.add(H); y.gripTo(H, 'L', .038); H.add(g); } const w = smooth(.10, .38, a.t) * (1 - smooth(.86, 1.12, a.t)); y.head(v0).add(v1.set(.07, .015, .19).applyQuaternion(y.W[4])); y.reach('L', v0, w, v2.set(.7, -.7, .15)); }
    if (this.vialH) this.vialH.visible = !!(D && D.left && a.t > .12 && a.t < 1.05);
    if (D && D.crank) { const w = Math.sin(a.t * .95 * TAU) * (a.cw || 1); this.kk.y += (w * .16 - this.kk.y) * .2; }
    if (D && D.strike) { const w = smooth(0, .3, a.t) * (1 - smooth(D.d - .3, D.d, a.t)), u = warp(D.m, a.t) % lib.m.c.chop.dur; y.aim(v2.set(...D.strike), w * smooth(.05, .16, u) * (1 - smooth(.30, .55, u))); }
    if (D && D.two != null) this.offhand(D.two, smooth(0, .25, a.t) * (1 - smooth(D.d - .3, D.d, a.t)), this.malH);
    if (D && D.crank) { const w = smooth(0, .3, a.t) * (1 - smooth(D.d - .35, D.d, a.t)), c = a.crank || (a.crank = { r: .56, y: 1.26, z: .60 }); for (const S of ['L', 'R']) { const s = S === 'L' ? 1 : -1, u = ((a.t * .95 + (s > 0 ? 0 : .5)) % 1), g = u < .68 ? u / .68 : 1 - (u - .68) / .32, an = lerp(-.65, .75, smooth(0, 1, g)) * 1.15; const off = u < .68 ? 0 : Math.sin((u - .68) / .32 * Math.PI) * .12; v1.set(s > 0 ? Math.cos(an) * c.r * .80 : -Math.cos(an) * c.r * .80, c.y + (s > 0 ? -1 : 1) * (a.cw || 1) * Math.sin(an) * c.r * .9, c.z - off); y.reach(S, v1, w); } }
  }
  // 左手去握武器上 y=d 的位置
  offhand(d, w, H) { const y = this.y; y.hand('R', v0); v1.set(0, 1, 0).applyQuaternion(H.quaternion).applyQuaternion(q0.copy(y.W[10]).multiply(y.C[10])); v2.copy(H.position).applyQuaternion(q0).add(v0).addScaledVector(v1, d); y.shoulder('L', v0); const r = v2.distanceTo(v0), mx = y.arm.L[0] + y.arm.L[1]; if (r > mx) w *= clamp(1 - (r - mx) * 3); v2.sub(v0).setLength(Math.min(mx * .98, v2.length() - .07)).add(v0); y.reach('L', v2, w); }
}
