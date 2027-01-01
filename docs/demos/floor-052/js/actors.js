// 玩家、怪物、同伴。畫面座標：角色面向 +z，yaw = atan2(x, z)
import { stride } from './temper.js';
import * as THREE from 'three';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import { clamp, lerp, damp, dampA, wrapA, smooth, TAU } from './util.js';
import { Human, swordMesh, poleMesh } from './rig.js';
import { gorge } from './world.js';
import { FOE, hpMax } from './data.js';
import { figure } from './dust.js';
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), A0 = V(), B0 = V(), D0 = V();
export const yawTo = (a, b) => Math.atan2(b.x - a.x, b.z - a.z);
const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const MOVES = { a1: { m: 1, r: 2.5, a: 1.25, st: 0 }, a2: { m: 1.05, r: 2.5, a: 1.35, st: 0 }, a3: { m: 1.7, r: 2.8, a: 1.15, st: 0, heavy: 1 }, s1: { m: 3.4, r: 3.0, a: 1.15, push: .9, st: 26, heavy: 2, cd: 3, name: '斷秤斬', col: '#ffc36a' }, s2: { m: 2.7, r: 2.6, a: .8, st: 22, heavy: 1, cd: 2.5, name: '落斗突刺', col: '#ff8a6a' } };
// 地面摩擦，數值照 floors/floor-052/environment.yaml。石板最穩，鐵地板最滑：起步慢一點，放開方向後會多滑一小段
export const MU = { stone: .64, soil: .58, rye: .58, wood: .52, iron: .48 };
export const grip = (E, W, x, z, y) => { const m = MU[E.surf(x, z, y)] ?? .64; return Math.pow(m * (E.wind && W.night > .5 ? .9 : 1) / .64, 1.6); }; // 夜裡外面結霜
const ROLL = .62, ADV = { x: 0, z: 0 };
export { MOVES };
export class Player {
  constructor(G) {
    this.G = G; this.sword = swordMesh(null, { col: '#c9d6e6' }); this.h = new Human(G.A.glb.hero, { weapon: this.sword, style: 'hero' }); G.scene.add(this.h.root); this.p = this.h.root.position; this.v = V(); this.yaw = Math.PI; this.y = 0; this.vy = 0; this.r = .38;
    this.lv = 68; this.exp = 0; this.col = 1800; this.pot = 3; this.mat = { tooth: 0, shell: 0, iron: 0, awn: 0, gum: 0, ore: 0 }; this.wlv = 0; this.cloak = false; this.rack = false; this.crown = false; this.warm = false; this.hp = this.max = hpMax(68); this.st = 100; this.stWait = 0; this.sack = null; this.wind = 0; this.state = 'free'; this.t = 0; this.inv = 0; this.cd = { s1: 0, s2: 0 }; this.combo = 0; this.comboT = 0; this.combat = 0; this.lock = null; this.safe = V(); this.safeT = 0; this.walk = false; this.boost = 0; this.stepT = 0; this.guardT = 9; this.dmgT = 0; this.fell = 0;
  }
  get atk() { return 620 * (1 + (this.lv - 68) * .045) * (1 + this.wlv * .14) * (this.crown ? 1.18 : 1); }
  full() { return Math.round(hpMax(this.lv) * (this.warm ? 1.12 : 1)); }
  gain(exp, col) { this.exp += exp; this.col += col; this.G.ui.gain(exp, col); let up = false; while (this.exp >= this.G.expNext(this.lv)) { this.exp -= this.G.expNext(this.lv); this.lv++; up = true; } if (up) { this.max = this.full(); this.hp = this.max; this.G.snd.play('level'); this.G.ui.level(this.lv); this.G.fx.ring(this.p, 4, '#ffe0a0', .8); } }
  place(x, z, yaw) { this.p.set(x, 0, z); this.y = this.p.y = this.G.env.floorY(x, z); this.v.set(0, 0, 0); if (yaw != null) this.yaw = yaw; this.h.root.rotation.y = this.yaw; this.safe.copy(this.p); this.h.resetStride(); this.vy = 0; this.state = 'free'; this.h.stop(); this.h.roll = 0; }
  setState(s) { this.state = s; this.t = 0; }
  front(p) { return Math.abs(wrapA(yawTo(this.p, p) - this.yaw)); }
  aim(range = 6.5) { const G = this.G; if (this.lock && this.lock.alive) return this.lock; let b = null, bs = 1e9; const want = this.wish > .2 ? this.wishYaw : this.yaw; for (const f of G.foes) { if (!f.alive || f.down) continue; const d = dist(f.p, this.p) - f.r; if (d > range) continue; const a = Math.abs(wrapA(yawTo(this.p, f.p) - want)); const s = d + a * 2.2; if (a < 2.1 && s < bs) { bs = s; b = f; } } return b; }
  attack(n) {
    const m = MOVES[n]; if (this.sack) this.dropSack(); if (m.cd) { if (this.cd[n] > 0) return this.G.ui.deny(n); if (this.st < m.st) return this.G.ui.deny('st'); this.st -= m.st; this.stWait = .7; this.cd[n] = m.cd; this.G.snd.play('skill', this.p); this.G.ui.skill(m.name); } this.combat = 6; this.h.setArmed(true); const t = this.aim(n === 's2' ? 10 : 6.5); if (t) this.yaw = yawTo(this.p, t.p); else if (this.wish > .2) this.yaw = this.wishYaw; this.tgt = t; this.mv = n; this.hits = new Set(); this.h.play(n, n[0] === 'a' ? 1.12 : 1.08); this.setState('act'); this.swung = false; this.bladeT = -1; if (n[0] === 'a') { this.combo = { a1: 1, a2: 2, a3: 0 }[n]; this.comboT = 2.5; } this.G.did('atk');
  }
  hurt(frac, src, { unblock = false, knock = 5 } = {}) { // 回傳 'dodge' | 'parry' | 'block' | 'hit'
    const G = this.G; if (this.dead || this.state === 'fell' || G.mode !== 'play' || this.state === 'lift') return 'dodge'; if (this.inv > 0) { if (this.state === 'roll' && !this.perfect) { this.perfect = true; this.st = Math.min(100, this.st + 12); G.ui.num(this.p, '閃避', 'good', 2); } return 'dodge'; } const face = src ? this.front(src) < 1.25 : false;
    if (this.state === 'guard' && face && !unblock) { if (this.guardT < .42) { G.snd.play('clang', this.p); A0.copy(this.p).y += 1.3; A0.x += Math.sin(this.yaw) * .7; A0.z += Math.cos(this.yaw) * .7; G.fx.clang(A0); G.stop(.13, .05); G.shake(.25); this.h.play('parry'); this.st = Math.min(100, this.st + 18); this.guardT = 0; G.ui.num(this.p, '彈反', 'crit', 2.1); G.did('parry'); this.boost = 3; return 'parry'; } const c = 14 + frac * 90; if (this.st >= c * .5) { this.st = Math.max(0, this.st - c); this.stWait = .9; G.snd.play('clang', this.p, .6); A0.copy(this.p).y += 1.2; G.fx.hit(A0, V(), false); this.lose(frac * .22); this.v.set(-Math.sin(this.yaw) * knock * .7, 0, -Math.cos(this.yaw) * knock * .7); this.h.kick(.45 + frac); return 'block'; } }
    if (this.sack) this.dropSack(); this.lose(frac*(1-.05*(G.book?.vest||0))); G.snd.play('hurt', this.p); G.shake(.3 + frac * 1.6); G.stop(.05, .1); G.ui.hurt(frac); if (src) { const a = yawTo(src, this.p); this.v.set(Math.sin(a) * knock, 0, Math.cos(a) * knock); if (!this.dead) this.yaw = a + Math.PI; } A0.copy(this.p).y += 1.1; G.fx.burst(2, A0, 12, 3, .6, .10, ['#ff5a4a', '#ff9a8a'], { grav: -5, drag: 2 }); if (!this.dead) { this.h.play('hit', 1, { amp: clamp(.7 + frac * 3, .7, 1.7) }); this.setState('hit'); this.inv = .75; } return 'hit';
  }
  lose(frac) { this.hp -= Math.round(this.max * frac * this.G.diff); this.dmgT = 6; this.combat = Math.max(this.combat, 5); if (this.hp <= 0) { this.hp = 0; if (!this.dead) { this.dead = true; this.setState('dead'); this.h.roll = 0; this.h.play('death', 2.3); this.G.onDeath(); } } }
  heal(f) { this.hp = Math.min(this.max, this.hp + this.max * f); }
  // ── 糧袋 ──
  lift(k) { const G = this.G; this.combat = 0; this.h.setArmed(false); this.yaw = yawTo(this.p, k); const a = yawTo(k, this.p); k.st = 'carry'; k.by = this; this.sack = k; G.snd.play('sack', this.p); this.busy('heave', 1.12, () => { this.G.did('lift'); }, { x: k.x + Math.sin(a) * .52, z: k.z + Math.cos(a) * .52 }); const d = k.y - this.p.y; this.h.act.gy = .19 + d; k.m.removeFromParent(); this.h.carryAt(k.m, true); this.h.act.gy = .19 + d; }
  dropSack() { const k = this.sack; if (!k) return; this.sack = null; this.h.letGo(); k.by = null; const a = this.yaw - .5, x = this.p.x + Math.sin(a) * .7, z = this.p.z + Math.cos(a) * .7, E = this.G.env, ok = Math.abs(E.floorY(x, z) - this.p.y) < .6 && E.ok(x, z); this.G.sacks.drop(k, ok ? { x, z } : this.p, this.yaw + .8); this.G.snd.play('sack', this.p); if (!ok && E.floorY(this.p.x, this.p.z) < this.p.y - 1) this.G.sacks.home(k); }
  // 好好放下，或倒進糧斗（f 在放手那一刻執行）
  lay(f, at = null, pour = false) { const k = this.sack; if (!k) return; this.busy(pour ? 'pour' : 'lay', pour ? .95 : 1.0, null, at); this.G.after(pour ? .62 : .66, () => { if (this.sack !== k) return; this.sack = null; this.h.letGo(); k.by = null; this.G.snd.play('sack', this.p); f ? f(k) : this.G.sacks.drop(k, { x: this.p.x + Math.sin(this.yaw) * .52, z: this.p.z + Math.cos(this.yaw) * .52 }, this.yaw + Math.PI / 2); }); }
  // 掉進峽谷：城底的麥網會接住，回到上一個站穩的地方
  netted() { const G = this.G; if (this.state === 'fell' || this.dead) return; const k = this.sack; if (k) { this.sack = null; this.h.letGo(); k.by = null; G.sacks.home(k); } this.setState('fell'); this.h.stop(); this.h.roll = 0; G.ui.fall(); G.did('fall'); G.snd.play('net', this.p); }
  update(dt, I) {
    const G = this.G, E = G.env, h = this.h; this.t += dt; for (const k in this.cd) this.cd[k] = Math.max(0, this.cd[k] - dt); this.inv = Math.max(0, this.inv - dt); this.boost = Math.max(0, this.boost - dt); this.combat -= dt; this.dmgT -= dt; this.comboT -= dt; if (this.comboT < 0) this.combo = 0; this.guardT += dt;
    if (this.combat < 0 && this.dmgT < 0 && !this.dead && this.hp < this.max) this.hp = Math.min(this.max, this.hp + this.max * .02 * dt); if (this.lock && (!this.lock.alive || dist(this.lock.p, this.p) > 32)) this.lock = null;
    // 移動意圖
    const mag = Math.min(1, Math.hypot(I.mx, I.my)); this.wish = mag; if (mag > .1) this.wishYaw = G.cam.yaw - Math.atan2(I.mx, I.my); const S = this.state, free = S === 'free' || S === 'guard';
    let sp = 0, wantYaw = this.yaw; const canRun = this.st > 1 && !this.tired; if (this.st <= 0) this.tired = true; if (this.st > 25) this.tired = false; const spr = I.run && mag > .5 && canRun && S === 'free' && !this.sack; this.sprint = spr;
    if (free && mag > .12) { sp = spr ? 7.4 : (this.walk || mag < .55) ? 1.75 : 4.6; if (S === 'guard') sp = 1.5; if (this.sack) sp = Math.min(sp, this.rack ? 3.9 : 3.0); wantYaw = this.wishYaw; }
    // 動作輸入
    if (!this.dead && G.mode === 'play') {
      const act = h.act, can = S === 'free' || S === 'guard' || (S === 'act' && act && act.t >= act.def.can) || (S === 'act' && !act);
      if (I.take('roll', S === 'act' ? (act && act.t > act.def.hit[1]) || !act : free)) { if (this.st < 14) G.ui.deny('st'); else { if (this.sack) this.dropSack(); this.st -= 20; this.stWait = .5; if (mag > .15) this.yaw = this.wishYaw; this.setState('roll'); this.inv = .44; this.perfect = false; h.stop(); G.snd.play('roll', this.p); G.did('roll'); } }
      else if (I.take('s1', can)) this.attack('s1'); else if (I.take('s2', can)) this.attack('s2');
      else if (I.take('atk', can || (S === 'act' && this.mv[0] === 'a' && act && act.t >= act.def.can))) this.attack(['a1', 'a2', 'a3'][this.combo]);
      else if (I.take('potion', free && !this.sack)) { if (this.pot > 0 && this.hp < this.max) { this.pot--; h.play('drink'); this.heal(.42); G.snd.play('heal'); A0.copy(this.p).y += 1; G.fx.burst(1, A0, 14, 1.2, .8, .12, ['#8affc0', '#d0ffe8'], { up: 1 }); } else G.ui.toast(this.pot ? '體力還是滿的' : '藥水用完了，可以找尼洛買'); }
      if (I.held.guard && !this.sack && (S === 'free' || S === 'act' && (!act || act.t > act.def.hit[1] || act.t < act.def.hit[0] - .10))) { if (S === 'act') { this.slammed = false; h.stop(); } this.setState('guard'); this.guardT = 0; h.setArmed(true); h.play('guard'); this.combat = Math.max(this.combat, 4); const t = this.aim(7); if (t) this.yaw = yawTo(this.p, t.p); G.did('guard'); } else if (S === 'guard' && !I.held.guard && this.t > .18) { this.setState('free'); h.stop(); }
    }
    // 狀態
    if (S === 'act' && this.state === 'act') { const a = h.act, m = MOVES[this.mv]; const T = a ? a.t : 9; const H0 = a ? a.def.hit[0] : 0; if (this.tgt && this.tgt.alive && T < H0 - .04) this.yaw = dampA(this.yaw, yawTo(this.p, this.tgt.p), 14, dt); // 位移照動作本身的重心走，腳才不會滑
      if (a) { h.advance(dt, ADV); let L = 1; if (this.tgt && this.tgt.alive) { const pt = this.tgt.near ? this.tgt.near(this.p) : this.tgt.p, d = Math.hypot(pt.x - this.p.x, pt.z - this.p.z) - (this.tgt.near ? 0 : this.tgt.r); if (d < .9 && ADV.z > 0) L = .06; else if (d < 1.7 && ADV.z > 0) L = clamp((d - .9) / .8, .06, 1); } const iv = L / Math.max(dt, 1e-3), sn = Math.sin(this.yaw), cs = Math.cos(this.yaw); let z = ADV.z * iv; if (m.push && T > H0 - .14 && T < H0 + .04) z += m.push / .18 * L; this.v.set(sn * z + cs * ADV.x * iv, 0, cs * z - sn * ADV.x * iv); } else this.v.multiplyScalar(Math.exp(-11 * dt)); if (T > H0 - .08 && !this.swung) { this.swung = true; G.snd.play(m.cd ? 'swing2' : 'swing', this.p); }
      if (a && T >= a.def.hit[0] - .03 && T <= a.def.hit[1] + .06) { h.bladeWorld(A0, B0); G.fx.trail(0, A0, B0, m.col || '#a9cfff', m.cd ? 1.5 : 1); } if (a && T >= a.def.hit[0] - .03 && T <= a.def.hit[1] + .05) this.swing(m); else this.bladeT = -1; if (a && a.def.glow && T < a.def.glow[1]) { h.bladeWorld(A0, B0); D0.lerpVectors(A0, B0, Math.random()); G.fx.add(1, D0.x, D0.y, D0.z, 0, .5, 0, .25, .16, m.col, .8); }
      if (this.mv === 's1' && T >= .54 && !this.slammed) { this.slammed = true; this.breaker(); } if (T < .1) this.slammed = false; if (!a) { this.setState('free'); this.comboT = .5; } else if (T >= a.def.can && mag > .3) { h.stop(); this.setState('free'); this.comboT = .45; } }
    else if (S === 'roll') { const k = this.t / ROLL; h.roll = clamp(k, .001, 1); const L = 7.1 * (1 - k * .58); G.smash?.ram(this.p, this.r, this.yaw, true); this.v.set(Math.sin(this.yaw) * L, 0, Math.cos(this.yaw) * L); if (k >= 1) { h.roll = 0; this.setState('free'); } }
    else if (S === 'hit') { this.v.multiplyScalar(Math.exp(-6 * dt)); if (this.t > .36) this.setState('free'); }
    else if (S === 'busy') { const q = this.busyAt; if (q) { const dx = q.x - this.p.x, dz = q.z - this.p.z, d = Math.hypot(dx, dz), k = Math.min(2.2, d * 7) / (d || 1); this.v.set(dx * k, 0, dz * k); if (d < .03 || this.t > .8) this.busyAt = null; } else this.v.set(0, 0, 0); if (this.t > this.busyT) { this.setState('free'); const f = this.busyF; this.busyF = null; f && f(); } }
    else if (S === 'fell') { this.v.set(0, 0, 0); if (this.t > .55) { this.setState('free'); const q = this.safe.clone(); this.place(q.x, q.z); this.lose(.12); this.inv = 1.8; G.camSnap = true; if (!this.dead) this.busy('getup', 1.2, null); } }
    else if (S === 'dead') { this.v.multiplyScalar(Math.exp(-5 * dt)); }
    else { const g = this.grip = grip(E, G.W, this.p.x, this.p.z, this.y), K = (this.sack ? 7 : 13) * g * (sp ? 1 : .35 + .65 * g), tx = Math.sin(wantYaw) * sp, tz = Math.cos(wantYaw) * sp, q = 1 - Math.exp(-K * dt); this.v.x += (tx - this.v.x) * q; this.v.z += (tz - this.v.z) * q; if (S === 'guard') { const t = this.lock || this.aim(8); if (t) this.yaw = dampA(this.yaw, yawTo(this.p, t.p), 10, dt); else if (sp) this.yaw = dampA(this.yaw, wantYaw, 6, dt); } else if (sp) this.yaw = dampA(this.yaw, wantYaw, spr ? 9 : this.sack ? 7 : 13, dt); }
    if (spr) { this.st -= 8.5 * dt*stride(this.G.book?.boots||0); this.stWait = .35; } this.stWait -= dt; if (this.stWait < 0 && S !== 'guard') this.st = Math.min(100, this.st + (this.sack ? 18+3*Math.min(3,this.G.book?.band||0) : 30) * (1+.10*(this.G.book?.band||0)) * dt); if (this.st < 0) this.st = 0;
    if (this.state !== 'roll') h.roll = 0; // 翻滾途中被打斷也要回到站姿
    // 位移與碰撞
    const fromX = this.p.x, fromZ = this.p.z;
    this.windy(dt, S, E); if (S !== 'fell' && S !== 'lift') { if (E.slip && S !== 'busy') E.slip(this.p, dt); const wx = this.wx, wz = this.wz, n = Math.ceil(Math.hypot(this.v.x + wx, this.v.z + wz) * dt / .22) || 1; for (let i = 0; i < n; i++) { const ox = this.p.x, oz = this.p.z; this.p.x += (this.v.x + wx) * dt / n; this.p.z += (this.v.z + wz) * dt / n; E.col.resolve(this.p, this.r, this.p.y); for (const f of G.foes) if (f.alive && !f.ghost && (S !== 'roll' || f.big)) f.push(this.p, this.r); E.bound(this.p, ox, oz); const y0 = this.y + .72; if (E.floorY(this.p.x, this.p.z) > y0) { const nx = this.p.x, nz = this.p.z; if (E.floorY(nx, oz) <= y0) this.p.z = oz; else if (E.floorY(ox, nz) <= y0) this.p.x = ox; else { this.p.x = ox; this.p.z = oz; } } }
      const gy = E.floorY(this.p.x, this.p.z); if (gy < this.y - .35) { this.vy -= 20 * dt; this.y = Math.max(gy, this.y + this.vy * dt); if (this.y === gy) { if (this.vy < -7) G.shake(.2); this.vy = 0; } if (this.y < E.net) this.netted(); } else { this.y = damp(this.y, gy, 18, dt); this.vy = 0; this.safeT -= dt; if (this.safeT < 0 && E.safe(this.p.x, this.p.z)) { this.safeT = .3; this.safe.copy(this.p); } } }
    this.p.y = this.y; h.root.rotation.y = dampA(h.root.rotation.y, this.yaw, this.sack ? 12 : 22, dt);
    h.setArmed((this.combat > 0 && S !== 'busy') || S === 'guard' || S === 'act');
    // 以碰撞後的步幅驅動走跑。推牆、擦過欄杆與被風吹動時，腳步跟著地面走。
    const dx = this.p.x - fromX, dz = this.p.z - fromZ, os = h.stepSign;
    const walking = free || S === 'hit' || S === 'busy';
    const v = walking ? Math.min(Math.hypot(dx, dz) / Math.max(.001, dt),
      Math.hypot(this.v.x + this.wx, this.v.z + this.wz)) : 0;
    const heading = h.root.rotation.y;
    const turn = this.lock ? wrapA(yawTo(this.p, this.lock.p) - heading)
      : free && sp ? .6 * wrapA(wantYaw - heading) : 0;
    h.look = damp(h.look, clamp(turn, -1, 1), this.lock ? 8 : 13, dt);
    h.update(dt, v, v > .2 ? wrapA(Math.atan2(dx, dz) - heading) : 0);
    if (v > .8 && h.stepSign !== os && free) this.foot(v);
    if (this.wlv && this.sword.userData.blade) this.sword.userData.blade.material.emissive?.set?.('#5a3208');
  }
  // 陣風：看得到麥田先倒，再推人。扛著糧袋站得最穩
  windy(dt, S, E) { const W = this.G.W, h = this.h; let k = E.wind && this.G.mode === 'play' ? W.gust * E.wind(this.p.x, this.p.z) : 0; if (S === 'busy' || S === 'dead' || S === 'hit') k = 0; k *= (this.cloak ? .4 : 1) * (this.sack ? .18 : 1) * (S === 'guard' ? .4 : 1); this.wind = damp(this.wind, k, 5, dt); const f = 3.1 * this.wind; this.wx = W.windDir.x * f; this.wz = W.windDir.y * f; const c = Math.cos(h.root.rotation.y), s = Math.sin(h.root.rotation.y), lx = -W.windDir.x * this.wind, lz = -W.windDir.y * this.wind; h.wl.set((lx * s + lz * c) * .20, 0, -(lx * c - lz * s) * .20); }
  foot(v) { const E = this.G.env, m = E.surf(this.p.x, this.p.z, this.y); this.G.snd.play(m, this.p, (.5 + v * .1) * (this.sack ? 1.5 : 1)); if (m === 'soil' || m === 'rye') { A0.copy(this.p); this.G.fx.dust(A0, v > 6 ? 4 : 2, .5, .26, .1); } }
  // 這一格劍刃掃過的面：上一格和這一格之間補 8 段，每段沿刃取點。劍光比劍身長一點，所以刃尖往外延伸
  swing(m) {
    const G = this.G, h = this.h; h.bladeWorld(A0, B0); B0.addScaledVector(D0.subVectors(B0, A0).normalize(), m.cd ? .85 : .40); const E = this.edge ??= { a: V(), b: V(), p: V() }; if (this.bladeT !== this.mv) { E.a.copy(A0); E.b.copy(B0); this.bladeT = this.mv; } E.a1 = A0.clone(); E.b1 = B0.clone();
    G.smash?.swing(this, m); for (const f of G.foes) { if (!f.alive || this.hits.has(f)) continue; const L = f.volumes(); let at = null; for (let i = 0; i < L.length && !at; i++) { at = this.cuts(L[i]); if (at) f.lastPart = i; } if (!at) continue; this.hits.add(f); const crit = this.boost > 0 || Math.random() < .12; const n = this.atk * m.m * (.94 + Math.random() * .12) * (crit ? 1.55 : 1); D0.set(Math.sin(this.yaw), .15, Math.cos(this.yaw)); const hp = at.clone(); if (f.hurt(n, D0, { heavy: m.heavy || 0, crit, at: hp.clone(), from: this.p })) { G.fx.hit(hp, D0.clone().multiplyScalar(1.2), crit); G.landed({ heavy: !!m.heavy || !!m.cd, crit, last: !!m.cd, skill: !!m.cd }); if (crit) this.boost = 0; G.did('hit'); } }
    E.a.copy(E.a1); E.b.copy(E.b1);
  }
  // 劍刃碰到直立圓柱 { x, z, r, y0, y1 } 的第一點，沒碰到回傳 null
  cuts(c) { const E = this.edge, p = E.p; if (Math.hypot(c.x - this.p.x, c.z - this.p.z) > c.r + 3.6) return null; for (let i = 0; i <= 8; i++) for (let j = 0; j <= 7; j++) { const k = i / 8, t = j / 7, x0 = lerp(E.a.x, E.a1.x, k), y0 = lerp(E.a.y, E.a1.y, k), z0 = lerp(E.a.z, E.a1.z, k); p.set(lerp(x0, lerp(E.b.x, E.b1.x, k), t), lerp(y0, lerp(E.b.y, E.b1.y, k), t), lerp(z0, lerp(E.b.z, E.b1.z, k), t)); if (p.y > c.y0 - .15 && p.y < c.y1 + .2 && Math.hypot(p.x - c.x, p.z - c.z) < c.r + .15) return p; } return null; }
  breaker() { // 斷秤斬：把重量砸進地面，硬殼的穀象會被震翻
    const G = this.G, E = G.env, x = this.p.x + Math.sin(this.yaw) * 1.7, z = this.p.z + Math.cos(this.yaw) * 1.7, y = this.p.y; A0.set(x, y + .1, z); G.fx.ring(A0, 3.6, '#ffd08a', .45); G.snd.play('slam', this.p, .7); G.shake(.35); G.fx.chunk({ x, y, z, fy: y }, 8, 3, .3, 4); G.fx.dust(A0, 12, 2.4, .7); for (const f of G.foes) if (f.alive && f.base === 'weevil' && Math.hypot(f.p.x - x, f.p.z - z) < 3.2 + f.r * .5) { f.stagger(f.big ? 2.2 : 2.8); G.ui.num(f.p, '震翻', 'good', 1.6); G.did('flip'); } }
  busy(n, t, f, at = null, o = {}) { this.combat = 0; this.h.setArmed(false); const a = this.h.play(n); Object.assign(a, o); this.setState('busy'); this.busyT = t; this.busyF = f; this.busyAt = at; this.v.set(0, 0, 0); }
}
// ── 怪物 ──
const ANIM = { rat: { walk: 1.4, run: 6.0 }, weevil: { walk: 1.0, run: 1.2 }, weevilX: { walk: 1.0, run: 1.2 }, guard: { walk: 1.1, run: 1.1 } };
// 各片段支撐腳的實際速度（模型單位／秒）：播放速度跟著真正的移動速度走，腳才不會滑
const NAT = { rat: { walk: .86, run: 3.9, cap: 2.1 }, weevil: { walk: .34, side: .30, cap: 3.2 }, guard: { walk: .46, cap: 2.3 } };
export class Foe {
  constructor(G, type, x, z, { quest = null, home = null, noexp = false } = {}) {
    const D = this.D = FOE[type]; this.G = G; this.type = type; this.base = type.replace('X', ''); this.quest = quest; const glb = G.A.glb[this.base]; this.root = new THREE.Group(); this.m = clone(glb.scene); this.m.scale.setScalar(D.sc); this.root.add(this.m); this.mats = []; this.m.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; o.frustumCulled = false; o.material = o.material.clone(); figure(o.material, .9); this.mats.push(o.material); } }); if (!G.q.low) G.W.gi?.attach(this.root); G.scene.add(this.root); this.p = this.root.position; this.p.set(x, G.env.floorY(x, z), z); this.home = home || { x, z }; this.yaw = Math.random() * TAU; this.v = V();
    this.mix = new THREE.AnimationMixer(this.m); this.ac = {}; for (const c of glb.animations) { const a = this.mix.clipAction(c); this.ac[c.name] = a; if (!['idle', 'walk', 'run', 'side', 'feed', 'growl', 'threat', 'alert', 'block'].includes(c.name)) { a.setLoop(THREE.LoopOnce); a.clampWhenFinished = true; } }
    this.max = this.hp = D.hp; this.r = D.r; this.hy = D.h * .55; this.big = type === 'guard' || type === 'weevilX'; this.k = this.kv = this.bank = 0; this.alive = true; this.st = 'idle'; this.t = 0; this.cd = 1 + Math.random() * 1.6; this.cur = null; this.an('idle'); this.flash = 0; this.side = Math.random() < .5 ? 1 : -1; this.poise = 0; this.aware = false; this.noexp = noexp; this.name = D.name; this.wander = Math.random() * 4; this.mix.update(Math.random() * 3);
  }
  an(n, fade = .18, ts = 1) { const a = this.ac[n]; if (!a) return null; a.timeScale = ts; if (this.cur === a && a.loop !== THREE.LoopOnce) return a; a.reset(); a.timeScale = ts; a.setEffectiveWeight(1); a.play(); if (this.cur && this.cur !== a) fade ? this.cur.crossFadeTo(a, fade, false) : this.cur.stop(); this.cur = a; return a; }
  set(s) { this.st = s; this.t = 0; }
  // 受擊範圍：身體一根圓柱，長身的再加頭那一節
  volumes() { const y0 = this.p.y, y1 = y0 + this.D.h, s = Math.sin(this.yaw), c = Math.cos(this.yaw), k = this.base === 'guard' ? 0 : this.r * .75; return k ? [{ x: this.p.x + s * k, z: this.p.z + c * k, r: this.r * .75, y0, y1 }, { x: this.p.x - s * k * .5, z: this.p.z - c * k * .5, r: this.r * .9, y0, y1 }] : [{ x: this.p.x, z: this.p.z, r: this.r, y0, y1 }]; }
  push(p, r) { const dx = p.x - this.p.x, dz = p.z - this.p.z, d = Math.hypot(dx, dz), R = this.r * .8 + r; if (d < R && d > 1e-3) { p.x = this.p.x + dx / d * R; p.z = this.p.z + dz / d * R; } }
  hurt(n, dir, { heavy = 0, crit = false, at, from, ally = false } = {}) {
    if (!this.alive || this.down) return false; const G = this.G; this.wake(); if (this.base === 'weevil' && this.st !== 'stag' && from && Math.abs(wrapA(yawTo(this.p, from) - this.yaw)) < .9) { n *= heavy ? .85 : .5; if (!heavy) G.ui.num(at || this.p, '殼', 'soft', .4); } if (this.st === 'stag') n *= 1.5; n = Math.round(n); this.hp -= n; this.flash = 1; this.seen = 8; this.kv += (from ? Math.cos(wrapA(yawTo(from, this.p) - this.yaw)) : -1) * (this.big ? .9 : 2.4) * (1 + heavy * .7); G.ui.num(at || this.p, n, crit || this.st === 'stag' ? 'crit' : ally ? 'ally' : '', .35); G.snd.play(crit ? 'crit' : 'hit', this.p, ally ? .5 : 1); this.poise += 1 + heavy * 2; if (this.hp <= 0) { this.die(); return true; }
    const need = { rat: 2, weevil: 5, weevilX: 12, guard: 9 }[this.type]; if (this.poise >= need && !['stag', 'leap'].includes(this.st)) { this.poise = 0; this.cancel(); this.set('hurt'); this.an('hit', .06); if (!this.big) this.v.set(dir.x * (3 + heavy * 3), 0, dir.z * (3 + heavy * 3)); if (this.base === 'rat') G.snd.play('yelp', this.p); } else if (!this.big) this.v.addScaledVector(dir, 1.5); return true;
  }
  cancel() { this.tele && this.tele.end(); this.tele = null; this.G.release(this); }
  stagger(t = 2.6) { this.cancel(); this.set('stag'); this.stT = t; this.an('hit', .05, .7); }
  die() { const G = this.G; this.cancel(); this.alive = false; this.hp = 0; this.set('dead'); this.an('death', .08) || this.an('hit', .08); if (G.p.lock === this) G.p.lock = null; G.onKill(this); }
  wake() { if (!this.aware) { this.aware = true; if (this.st === 'idle') { this.set('alert'); this.an({ rat: 'growl', weevil: 'threat', guard: 'alert' }[this.base]); this.G.snd.play({ rat: 'chitter', weevil: 'click', guard: 'chain' }[this.base], this.p); } for (const f of this.G.foes) if (f !== this && f.alive && !f.aware && f.type === this.type && dist(f.p, this.p) < 14) f.delayWake = .3 + Math.random() * .6; } }
  dispose() { this.cancel(); this.G.scene.remove(this.root); this.mix.stopAllAction(); this.mats.forEach(m => m.dispose()); this.gone = true; }
  go(a, sp, dt, face = null, k = 7) { const E = this.G.env; this.v.x = damp(this.v.x, Math.sin(a) * sp, k, dt); this.v.z = damp(this.v.z, Math.cos(a) * sp, k, dt); this.yaw = dampA(this.yaw, face == null ? a : face, this.big ? 2.6 : 7, dt); }
  steer(a) { const E = this.G.env; for (const o of [0, .5, -.5, 1, -1, 1.6, -1.6]) if (E.ok(this.p.x + Math.sin(a + o) * 2.4, this.p.z + Math.cos(a + o) * 2.4)) return a + o; return a; }
  strike(o) { // 判定一次攻擊
    const G = this.G, P = G.p, D = this.D; const a = this.yaw, x = this.p.x + Math.sin(a) * (o.off || 0), z = this.p.z + Math.cos(a) * (o.off || 0), d = Math.hypot(P.p.x - x, P.p.z - z) - P.r; const ok = d < o.r && (!o.ang || Math.abs(wrapA(yawTo({ x, z }, P.p) - a)) < o.ang); if (ok) { const r = P.hurt(D.dmg * (o.k || 1), this.p, { knock: o.knock || 5, unblock: o.unblock }); if (r === 'parry') this.stagger(this.big ? 3.0 : 2.4); } const al = G.ally; if (al && al.on && dist(al.p, { x, z }) < o.r + .4) al.hit(); }
  tel(o) { this.tele = this.G.fx.telegraph({ x: this.p.x + Math.sin(this.yaw) * (o.off || 0), y: Math.max(this.p.y, 0), z: this.p.z + Math.cos(this.yaw) * (o.off || 0), a: this.yaw, ...o }); }
  update(dt) {
    const G = this.G, P = G.p, D = this.D; this.t += dt; const nt = NAT[this.base], nm = this.cur && this.cur.getClip().name; if (nt[nm]) this.cur.timeScale = clamp(Math.hypot(this.v.x, this.v.z) / (nt[nm] * D.sc), .45, nt.cap); this.mix.update(dt); this.kv += (-this.k * 260 - this.kv * 16) * dt; this.k += this.kv * dt; this.m.rotation.x = clamp(this.k, -.35, .35); this.flash = Math.max(0, this.flash - dt * 6); for (const m of this.mats) if (m.emissive) { m.emissive.setRGB(1, .55, .4); m.emissiveIntensity = this.flash * .30; } this.poise = Math.max(0, this.poise - dt * .8); this.seen = Math.max(0, (this.seen || 0) - dt);
    if (this.delayWake) { this.delayWake -= dt; if (this.delayWake <= 0) { this.delayWake = 0; this.wake(); } }
    if (this.st === 'dead') { if (this.t > .75 && !this.pop) { this.pop = true; G.fx.shatter(this.p, D.h, this.big ? 90 : 46); G.snd.play('shatter', this.p); this.root.visible = false; } if (this.t > 1.6) this.dispose(); return; }
    const dx = P.p.x - this.p.x, dz = P.p.z - this.p.z, d = Math.hypot(dx, dz), a = Math.atan2(dx, dz), can = !P.dead && P.state !== 'fell' && G.mode === 'play' && Math.abs(P.p.y - this.p.y) < 3.2; const hd = Math.hypot(this.p.x - this.home.x, this.p.z - this.home.z); this.cd -= dt * (this.G.diff < 1 ? .8 : 1); let sp = 0;
    if (this.aware && (hd > 46 || !can || d > 42) && !this.quest) { this.aware = false; this.cancel(); this.set('back'); }
    const AN = ANIM[this.type];
    switch (this.st) {
      case 'idle': this.v.multiplyScalar(Math.exp(-6 * dt)); this.wander -= dt; if (this.wander < 0) { this.wander = 3 + Math.random() * 5; this.wa = Math.random() * TAU; this.wm = Math.random() < .55; } if (this.wm && hd < 7) { this.go(this.wa, AN.walk * .8, dt); this.an('walk'); sp = 1; } else { if (hd >= 7) this.wa = Math.atan2(this.home.x - this.p.x, this.home.z - this.p.z); this.an(this.base === 'weevil' && this.wander > 2 ? 'feed' : 'idle'); } if (can && d < ((this.base === 'rat' ? 15 : 11) + (P.sprint ? 4 : 0)) * (G.env.wind ? (1 - .4 * G.W.wx.haze) * (G.loud ? 1.25 : 1) : 1)) this.wake(); break;
      case 'back': { const b = Math.atan2(this.home.x - this.p.x, this.home.z - this.p.z); this.go(b, AN.run * .7, dt); this.an(this.base === 'rat' ? 'run' : 'walk'); this.hp = Math.min(this.max, this.hp + this.max * .15 * dt); if (hd < 2) this.set('idle'); break; }
      case 'alert': this.v.multiplyScalar(Math.exp(-6 * dt)); this.yaw = dampA(this.yaw, a, 6, dt); if (this.t > (this.base === 'rat' ? .8 : 1.1)) this.set('chase'); break;
      case 'chase': this[this.base](dt, d, a, can); break;
      case 'hurt': this.v.multiplyScalar(Math.exp(-5 * dt)); if (this.t > .5) this.set('chase'); break;
      case 'stag': this.v.multiplyScalar(Math.exp(-7 * dt)); if (((this.t * 5) | 0) !== this.stk) { this.stk = (this.t * 5) | 0; A0.copy(this.p); A0.y += D.h + .3; G.fx.burst(1, A0, 2, .8, .4, .13, '#ffe08a', {}); } if (this.t > this.stT) { this.set('chase'); this.cd = .4; this.an('idle'); } break;
      default: this.act(dt, d, a);
    }
    { const ox = this.p.x, oz = this.p.z; let kw = 0; if (this.base === 'rat' && G.env.wind) kw = G.W.gust * G.env.wind(ox, oz) * 1.1; this.p.x += (this.v.x + G.W.windDir.x * kw) * dt; this.p.z += (this.v.z + G.W.windDir.y * kw) * dt; G.env.col.resolve(this.p, this.r * .8, this.p.y); for (const f of G.foes) if (f !== this && f.alive && !f.near) { const ex = this.p.x - f.p.x, ez = this.p.z - f.p.z, e = Math.hypot(ex, ez), R = (this.r + f.r) * .85; if (e < R && e > 1e-3) { const k = (R - e) * (this.big ? .1 : .5) / e; this.p.x += ex * k; this.p.z += ez * k; } } G.env.bound(this.p, ox, oz); if (!G.env.ok(this.p.x, this.p.z) || G.env.floorY(this.p.x, this.p.z) > this.p.y + 1.2) { this.p.x = ox; this.p.z = oz; } }
    this.p.y = damp(this.p.y, G.env.floorY(this.p.x, this.p.z), 14, dt); const wy = wrapA(this.yaw - this.root.rotation.y) / Math.max(dt, 1e-3); this.bank = damp(this.bank, this.base === 'rat' ? clamp(-wy * Math.hypot(this.v.x, this.v.z) * .010, -.24, .24) : 0, 7, dt); this.m.rotation.z = this.bank; this.root.rotation.y = this.yaw;
  }
  rat(dt, d, a, can) {
    if (d > 9) { this.go(this.steer(a), 6.4, dt); this.an('run', .2, 1.05); return; } // 繞側：把距離保持在 4.5–6 公尺
    if (this.cd <= 0 && can && d < 7 && this.G.take(this, 2)) { this.yaw = a; if (d < 2.9) { this.set('bite'); this.an('bite', .1, .90); this.tel({ r: 2.2, ang: .8, d: .70, off: .2 }); } else { this.set('leapw'); this.an('growl', .1, 1.5); this.tel({ r: Math.min(d + .6, 6), w: .8, d: .85, off: .3 }); this.G.snd.play('chitter', this.p, .8); } this.v.set(0, 0, 0); return; }
    if (Math.random() < dt * .25) this.side *= -1; const want = 5.2, b = a + this.side * lerp(1.35, 1.75, clamp((want - d) / 2 * .5 + .5)); this.go(this.steer(d < 3 ? a + Math.PI * .8 * this.side : b), d < 3.4 ? 4.4 : 2.6, dt, a + this.side * .75); this.an(d < 3.4 ? 'run' : 'walk', .2, d < 3.4 ? .8 : 1.5);
  }
  weevil(dt, d, a, can) {
    const R = this.r; if (this.cd <= 0 && can && d < 9 && this.G.take(this, 2)) { if (d < R + 1.7) { this.set('pinch'); this.an('pinch', .12); this.tel({ r: R + 1.5, ang: .75, d: .82 }); } else { this.set('charge'); this.an('charge', .12); this.yaw = a; this.tel({ r: 7.5 * (this.big ? 1.3 : 1), w: R * .9, d: .85, off: R * .6 }); } this.v.multiplyScalar(.1); return; }
    if (d > R + 2.4) { this.go(this.steer(a), 1.9, dt); this.an('walk', .2, 1.6); } else { this.go(a + 1.5 * this.side, .9, dt, a); this.an('side', .2, 1.2); }
  }
  guard(dt, d, a, can) {
    if (this.cd <= 0 && can && d < 4.9 && this.G.take(this, 2) && Math.abs(wrapA(a - this.yaw)) < .7) { const s = Math.random() < .6; this.set(s ? 'slam' : 'punch'); this.hitn = 0; this.an(s ? 'slam' : 'punch', .15, s ? 1.15 : 1.35); this.v.set(0, 0, 0); if (s) this.tel({ r: 3.0, ang: 0, d: 1.02, off: 2.1 }); else this.tel({ r: 4.0, ang: .95, d: .95 }); return; } if (d > 3.2) { this.go(a, 1.75, dt); this.an('walk', .2, 1.45); } else { this.v.multiplyScalar(Math.exp(-6 * dt)); this.yaw = dampA(this.yaw, a, 2.4, dt); this.an('idle'); }
  }
  end(cd) { this.cancel(); this.set('chase'); this.cd = cd; }
  act(dt, d, a) {
    const G = this.G, t = this.t, f = V(Math.sin(this.yaw), 0, Math.cos(this.yaw)); const once = k => { if (this.once !== k + this.st && t >= k) { this.once = k + this.st; return true; } return false; }; if (t < dt * 1.5) { this.once = null; this.cu = false; } const hitAt = { bite: .72, leapw: .92, pinch: .84, charge: .98, slam: 1.02, punch: this.cu === 1 ? 1.75 : .95 }[this.st]; if (hitAt && this.cu !== 2 && t >= hitAt - .38 && !(this.cu === 1 && this.st !== 'punch')) { this.cu = this.cu === 1 ? 2 : 1; if (dist(this.p, G.p.p) < 9) { A0.copy(this.p).addScaledVector(f, this.r); A0.y += this.D.h * .75; G.cue(A0.clone()); } }
    switch (this.st) {
      case 'bite': if (t < .48) this.yaw = dampA(this.yaw, a, 4, dt); this.v.copy(f).multiplyScalar(t > .52 && t < .76 ? 4 : 0); if (once(.72)) { this.strike({ r: 1.5, off: .9 }); } if (t > 1.25) this.end(1.6 + Math.random() * 1.5); break;
      case 'leapw': this.v.set(0, 0, 0); if (t < .45) { this.yaw = dampA(this.yaw, a, 5, dt); if (this.tele && this.tele.m) { this.tele.m.rotation.y = this.yaw; } } if (t > .72) { this.cancel(); G.take(this, 2); this.set('leap'); this.lp = Math.min(6.5, Math.max(3.4, d + .4)); this.an('leap', .05, 1.45); G.snd.play('swing', this.p); this.hitn = 0; } break;
      case 'leap': this.v.copy(f).multiplyScalar(t > .10 && t < .56 ? this.lp / .46 : 0); if (t > .2 && t < .58 && !this.hitn && dist(this.p, G.p.p) < 1.6) { this.hitn = 1; this.strike({ r: 1.7, off: .3, k: 1.2, knock: 7 }); if (this.st !== 'leap') break; } if (t > .95) this.end(2.0 + Math.random() * 1.5); break;
      case 'pinch': this.v.set(0, 0, 0); if (t < .5) this.yaw = dampA(this.yaw, a, 3, dt); if (once(.84)) { this.strike({ r: this.r + 1.3, ang: .9 }); G.snd.play('click', this.p); } if (t > 1.6) this.end(1.5 + Math.random()); break;
      case 'charge': if (t < .5) { this.yaw = dampA(this.yaw, a, 5, dt); if (this.tele && this.tele.m) this.tele.m.rotation.y = this.yaw; } if (t > .85 && t < 1.45) { G.smash?.ram(this.p, this.r, this.yaw); this.v.copy(f).multiplyScalar(12 * (this.big ? 1.25 : 1)); if (!this.hitn && dist(this.p, G.p.p) < this.r + 1.0) { this.hitn = 1; this.strike({ r: this.r + 1.1, k: 1.25, knock: 9 }); } if (Math.random() < .5) G.fx.dust(this.p, 3, 1.5, .5); } else this.v.multiplyScalar(Math.exp(-8 * dt)); if (t > 1.9) { this.hitn = 0; this.end(2 + Math.random()); } break;
      case 'slam': if (t < .6) { this.yaw = dampA(this.yaw, a, 2.2, dt); if (this.tele && this.tele.m) this.tele.m.position.set(this.p.x + Math.sin(this.yaw) * 2.1, this.p.y + .07, this.p.z + Math.cos(this.yaw) * 2.1); } if (once(1.02)) { A0.copy(this.p).addScaledVector(f, 2.1); this.strike({ r: 2.8, off: 2.1, k: 1.15, knock: 8, unblock: false }); G.fx.ring(A0, 4, '#ffb070', .5); G.fx.chunk(A0.clone(), 7, 3, .3, 4); G.snd.play('slam', this.p); G.shake(.45); } if (t > 2.2) this.end(1.5 + Math.random()); break;
      case 'punch': if (t < .5) this.yaw = dampA(this.yaw, a, 2.6, dt); if (once(.95)) { this.strike({ r: 3.8, ang: 1.0 }); G.snd.play('swing2', this.p); } if (once(1.75)) { this.yaw = dampA(this.yaw, a, 30, dt); this.strike({ r: 3.8, ang: 1.0 }); G.snd.play('swing2', this.p); } if (t > .98 && t < 1.05 && !this.hitn) { this.hitn = 1; this.tele && this.tele.end(); this.tel({ r: 4.0, ang: .95, d: .75 }); } if (t > 2.7) this.end(1.6 + Math.random()); break;
      default: this.set('chase');
    }
  }
}
// ── 同伴 雁荻：沿著玩家走過的路走，會幫忙扛一袋 ──
export class Ally {
  constructor(G) { this.G = G; this.h = new Human(G.A.glb.yandi, { weapon: poleMesh(), style: 'yandi' }); G.scene.add(this.h.root); this.p = this.h.root.position; this.yaw = 0; this.v = V(); this.on = false; this.trail = []; this.cd = 0; this.atk = 2; this.h.root.visible = false; this.st = 'follow'; this.t = 0; this.r = .36; this.sack = null; }
  show(x, z, yaw = 0) { this.p.set(x, this.G.env.floorY(x, z), z); this.yaw = yaw; this.h.root.rotation.y = yaw; this.h.root.visible = true; this.trail.length = 0; }
  hit() { if (this.st !== 'hit' && this.st !== 'switch') { this.drop(); this.st = 'hit'; this.t = 0; this.h.play('hit'); } }
  warp() { const P = this.G.p, E = this.G.env; for (const o of [.7, -.7, 0, 1.4, -1.4]) { const x = P.p.x - Math.sin(P.yaw + o) * 1.7, z = P.p.z - Math.cos(P.yaw + o) * 1.7; if (E.ok(x, z) && Math.abs(E.floorY(x, z) - P.p.y) < .7) return this.show(x, z, P.yaw); } this.show(P.p.x + .1, P.p.z + .1, P.yaw); }
  // 糧袋
  lift(k) { k.st = 'carry'; k.by = this; this.sack = k; this.want = null; this.st = 'lift'; this.t = 0; this.yaw = yawTo(this.p, k); k.m.removeFromParent(); this.h.wp.visible = false; this.h.carryAt(k.m, true); this.h.act.gy = .19 + k.y - this.p.y; this.G.snd.play('sack', this.p); }
  drop() { const k = this.sack; if (!k) return null; this.sack = null; this.h.letGo(); this.h.wp.visible = true; k.by = null; this.G.sacks.drop(k, { x: this.p.x + Math.sin(this.yaw) * .6, z: this.p.z + Math.cos(this.yaw) * .6 }, this.yaw); return k; }
  switch() { // 換手：替玩家擋開一擊，讓目標失去平衡
    const G = this.G; if (!this.on || this.cd > 0) return false; const t = G.p.aim(12); if (!t) return false; this.drop(); this.cd = 24; this.st = 'switch'; this.t = 0; this.tgt = t; const a = yawTo(t.p, G.p.p) + .9, R = (t.near ? 3.6 : t.r + 1.2); const n = t.near ? t.near(G.p.p) : t.p; this.p.set(n.x + Math.sin(a) * R * (t.near ? .5 : 1), 0, n.z + Math.cos(a) * R * (t.near ? .5 : 1)); G.env.col.resolve(this.p, .4); if (!G.env.ok(this.p.x, this.p.z)) this.p.copy(G.p.p); this.p.y = G.env.floorY(this.p.x, this.p.z); this.yaw = yawTo(this.p, n); this.h.root.rotation.y = this.yaw; this.h.setArmed(true); this.h.play('a3', 1.5); G.ui.skill('換手！'); G.fx.dust(this.p, 10, 3, .6); this.done = false; return true; }
  update(dt) {
    if (!this.h.root.visible) return; const G = this.G, P = G.p, E = G.env, h = this.h; this.t += dt; this.cd = Math.max(0, this.cd - dt); let sp = 0;
    if (!this.on) { h.setArmed(false); if (dist(this.p, P.p) < 7) { const a = wrapA(yawTo(this.p, P.p) - this.yaw); h.look = damp(h.look, clamp(a, -1, 1), 4, dt); } h.update(dt, 0); return; }
    if (this.st === 'ride') { h.update(dt, 0); return; }
    const L = this.trail, lp = L[L.length - 1]; if (P.state !== 'fell' && P.vy === 0 && (!lp || Math.hypot(lp.x - P.p.x, lp.z - P.p.z) > 1.1)) { L.push({ x: P.p.x, z: P.p.z }); if (L.length > 60) L.shift(); } const f = G.fight(); if (f && this.sack && dist(f.p, this.p) < 9) this.drop();
    if (this.st === 'switch') { if (this.t > .22 && !this.done) { this.done = true; const t = this.tgt; if (t.alive) { A0.copy(t.near ? t.near(this.p) : t.p); A0.y += 1.1; G.snd.play('clang', this.p); G.fx.clang(A0); G.stop(.14, .05); G.shake(.4); t.stagger(t.near ? 3.2 : 3); t.hurt(P.atk * 2, V(), { ally: true, at: A0.clone() }); P.st = Math.min(100, P.st + 45); P.boost = 4; P.heal(.08); G.did('switch'); } } if (this.t > .8) this.st = 'follow'; }
    else if (this.st === 'hit') { if (this.t > .8) this.st = 'follow'; }
    else if (this.st === 'lift') { if (this.t > 1.15) this.st = 'follow'; }
    else {
      this.atk -= dt; h.setArmed(!!f && !this.sack); const d = dist(this.p, P.p); if (P.state !== 'fell' && P.vy === 0 && (d > 26 || Math.abs(this.p.y - P.p.y) > 2.6 && !G.riding && (this.off = (this.off || 0) + dt) > 1.2)) { this.off = 0; this.warp(); } else if (Math.abs(this.p.y - P.p.y) < 2.6) this.off = 0;
      if (f && this.atk < 2.2 && !this.sack) { const n = f.near ? f.near(this.p) : f.p, R = f.near ? 1.4 : f.r + 1.5, e = dist(this.p, n), a = yawTo(this.p, n); if (e > R) { sp = Math.min(6, e * 2 + 1); this.yaw = dampA(this.yaw, a, 10, dt); if (!E.ok(this.p.x + Math.sin(a) * 1.4, this.p.z + Math.cos(a) * 1.4)) sp = 0; } else { this.yaw = dampA(this.yaw, a, 12, dt); if (this.atk < 0) { this.atk = 3.4 + Math.random() * 2; h.play(Math.random() < .5 ? 'a1' : 'a2'); this.pend = .24; this.pt = f; } } }
      else if (f && !this.sack) { const a = yawTo(f.p, this.p), w = V(f.p.x + Math.sin(a) * (f.near ? 10 : 5), 0, f.p.z + Math.cos(a) * (f.near ? 10 : 5)); const e = dist(this.p, w); if (e > 1 && E.ok(w.x, w.z)) { sp = Math.min(4, e); this.yaw = dampA(this.yaw, yawTo(this.p, w), 8, dt); } else this.yaw = dampA(this.yaw, yawTo(this.p, f.p), 8, dt); }
      else if (this.want && this.want.st === 'ground' && dist(this.p, this.want) < 34) { const k = this.want, e = dist(this.p, k); this.yaw = dampA(this.yaw, yawTo(this.p, k), 9, dt); if (e > .62) sp = clamp(e * 2, .8, 4.6); else this.lift(k); }
      else if (this.goal && this.sack) { const e = dist(this.p, this.goal); this.yaw = dampA(this.yaw, yawTo(this.p, this.goal), 8, dt); if (e > .9) sp = clamp(e * 2, .8, 2.9); else this.goal.f(this); }
      else if (d > 2.6) { while (L.length > 2 && dist(this.p, L[0]) < .9) L.shift(); let q = L[0] || P.p; if (d < 5 && L.length > 2) q = L[Math.max(0, L.length - 3)]; this.yaw = dampA(this.yaw, yawTo(this.p, q), 10, dt); sp = clamp((d - 1.6) * 1.7, 1.2, this.sack ? 4.6 : 8.6); }
      if (this.pend != null) { this.pend -= dt; if (this.pend < 0) { this.pend = null; const t = this.pt; if (t && t.alive) { const n = t.near ? t.near(this.p) : t.p; if (dist(this.p, n) < (t.near ? 3 : t.r + 2.6)) { A0.set(n.x, (t.p.y || 0) + (t.hy || 1), n.z); t.hurt(P.atk * .55, V(Math.sin(this.yaw) * .3, 0, Math.cos(this.yaw) * .3), { ally: true, at: A0.clone() }); G.fx.hit(A0, V(), false); } } } }
    }
    const ox = this.p.x, oz = this.p.z; this.v.x = damp(this.v.x, Math.sin(this.yaw) * sp, 9, dt); this.v.z = damp(this.v.z, Math.cos(this.yaw) * sp, 9, dt); if (h.act && this.st !== 'switch') { h.advance(dt, ADV); this.p.x += (Math.sin(this.yaw) * ADV.z + Math.cos(this.yaw) * ADV.x) * .5; this.p.z += (Math.cos(this.yaw) * ADV.z - Math.sin(this.yaw) * ADV.x) * .5; } this.p.x += this.v.x * dt; this.p.z += this.v.z * dt; E.col.resolve(this.p, this.r, this.p.y); if (dist(this.p, P.p) < .8) { const a = yawTo(P.p, this.p); this.p.x = P.p.x + Math.sin(a) * .8; this.p.z = P.p.z + Math.cos(a) * .8; } for (const f of G.foes) if (f.alive && f.near) f.push(this.p, .4); E.bound(this.p, ox, oz); { const y = E.floorY(this.p.x, this.p.z); if (y > this.p.y + .75 || y < this.p.y - 2.2) { this.p.x = ox; this.p.z = oz; } } this.p.y = damp(this.p.y, E.floorY(this.p.x, this.p.z), 14, dt); h.root.rotation.y = dampA(h.root.rotation.y, this.yaw, 14, dt); h.look = damp(h.look, 0, 4, dt); h.update(dt, h.act && !h.act.def.up ? 0 : Math.hypot(this.v.x, this.v.z)); }
}
