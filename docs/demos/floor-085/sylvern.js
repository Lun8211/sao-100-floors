// 名號飛龍希爾文（原創補完）：非敵對環境事件
// 石脊開通後首次走近石脊 → 不傷人的低空俯衝掠過 → 停棲岩台 → 一次對話 → 回高洞口；之後偶爾巡飛。
// 不進 foes 清單：打不到、鎖不到、不擋路。模型延後載入（開石脊且在機關房 80 m 內）。
import * as T from '../floor-041/three.module.min.js';
import { glb } from './glb.js';
import { heightAt, NODES } from './data.js';
import { SLUICE, SYLVERN_LINES } from './quest.js';
import { blobShadow } from './kit.js';
import { AGAIN } from './files.js';

const FACE = 0; // 模型正面朝 +Z；行進方向轉 yaw 時加上此偏移
const at = (a, b) => ({ x: SLUICE.c.x + SLUICE.u.x * a + SLUICE.p.x * b, y: SLUICE.c.y + SLUICE.u.y * a + SLUICE.p.y * b });
const bez = (a, b, c, t) => { const s = 1 - t; return a.clone().multiplyScalar(s * s).add(b.clone().multiplyScalar(2 * s * t)).add(c.clone().multiplyScalar(t * t)); };

const free = (o) => { if (o.isMesh) { o.geometry.dispose(); o.skeleton?.dispose(); [].concat(o.material).forEach((m) => { m.map?.dispose(); m.dispose(); }); } };
/** 模型下載不到時的簡單外型：身體、脖子、頭、尾巴與一對張開的翅膀，正面朝 +Z */
function standIn() {
  const scene = new T.Group(), skin = '#5f8f86', pale = '#a9c8b8', put = (geo, color, x, y, z, rx = 0, rz = 0) => { const m = new T.Mesh(geo, new T.MeshLambertMaterial({ color, side: T.DoubleSide })); m.position.set(x, y, z); m.rotation.set(rx, 0, rz); scene.add(m); };
  put(new T.SphereGeometry(0.9, 12, 8).scale(0.8, 0.75, 1.7), skin, 0, 1.3, 0); put(new T.CylinderGeometry(0.2, 0.42, 1.9, 8), skin, 0, 2.2, 1.6, 0.8); put(new T.ConeGeometry(0.34, 1.1, 8), pale, 0, 2.9, 2.6, 1.7); put(new T.ConeGeometry(0.4, 3.4, 8), skin, 0, 1.1, -2.8, -1.65);
  for (const s of [-1, 1]) { const wing = new T.BufferGeometry(); wing.setAttribute('position', new T.Float32BufferAttribute([s * 0.4, 1.8, 0.9, s * 5, 2.7, 0.3, s * 3.4, 2, -1.5, s * 0.4, 1.6, -1], 3)); wing.setIndex([0, 1, 2, 0, 2, 3]); wing.computeVertexNormals(); put(wing, pale, 0, 0, 0); put(new T.CylinderGeometry(0.12, 0.16, 1.2, 6), skin, s * 0.45, 0.6, 0.2); }
  return { scene, animations: [] };
}

export class Sylvern {
  constructor({ scene, quest, hud, state, lowSpec, sfx, music }) {
    Object.assign(this, { scene, quest, hud, state, lowSpec, sfx, music });
    const h = heightAt(SLUICE.c.x, SLUICE.c.y), w = (p, y) => new T.Vector3(p.x, h + y, -p.y);
    this.P = { mouth: w(at(0, 20), 14), low: w(at(0, 0), 3), perch: (() => { const q = at(-2, -15); return new T.Vector3(q.x, Math.max(heightAt(q.x, q.y) + 0.2, h + 3.5), -q.y); })(), c: w(at(0, 0), 0) };
    this.mode = 'off'; this.t = 0; this.nextPatrol = 120;
    this.look = { yaw: 0, pitch: 0 };
  }
  get seen() { return this.quest.flag('flag_f085_sylvern_seen'); }
  get met() { return this.quest.flag('flag_f085_sylvern_met'); }
  async load() {
    if (this.loading) return; this.loading = true;
    const gl = await this.fetch();
    this.g = new T.Group(); this.g.name = 'sylvern'; this.scene.add(this.g); this.wear(gl ?? standIn());
    this.shadow = blobShadow(7); this.shadow.material = this.shadow.material.clone(); this.shadow.material.opacity = 0.55; this.scene.add(this.shadow); // 翼影貼花（手機代替陰影）
    this.place(this.seen ? (this.met ? this.P.mouth : this.P.perch) : this.P.mouth, 0);
    this.g.visible = this.seen && !this.met; this.shadow.visible = this.g.visible;
    this.mode = this.seen ? (this.met ? 'home' : 'perch') : 'wait';
    this.quest.sylvernAway = this.mode !== 'perch';
    this.play(this.mode === 'perch' ? 'Perch' : 'Glide');
  }
  /** 下載模型；失敗回傳 null，30 秒內不再向伺服器要 */
  async fetch() {
    if (performance.now() < (this.askAt ?? 0)) return null;
    try { const gl = await glb.once(`./models/sylvern${this.lowSpec ? '_low' : ''}.glb`); this.askAt = 0; return gl; } catch (err) { this.askAt = performance.now() + AGAIN; console.warn(`希爾文的模型下載失敗，${AGAIN / 1000} 秒後再試，先用簡單的外型`, err); return null; }
  }
  /** 換上模型；飛行路線、位置與進行到哪裡都不變 */
  wear(gl) {
    this.mixer?.stopAllAction(); this.mixer?.uncacheRoot(this.g); this.g.traverse(free); this.g.clear(); this.g.add(gl.scene);
    gl.scene.traverse((o) => { if (o.isMesh) { o.castShadow = !this.lowSpec; o.frustumCulled = false; } });
    this.plain = !gl.animations.length; this.mixer = new T.AnimationMixer(this.g); this.clips = {};
    for (const c of gl.animations) this.clips[c.name] = this.mixer.clipAction(c);
    for (const n of ['Land', 'Look', 'Takeoff']) if (this.clips[n]) { this.clips[n].setLoop(T.LoopOnce, 1); this.clips[n].clampWhenFinished = true; }
    this.bones = ['Neck4', 'Neck5', 'Head'].map((n) => gl.scene.getObjectByName(n)).filter(Boolean);
    this.cur = null; const name = this.name; this.name = null; if (name) this.play(name);
  }
  /** 還是簡單的外型時，時間到了再試 */
  async better() {
    if (this.asking || performance.now() < this.askAt) return; this.asking = true;
    const g = this.g, gl = await this.fetch(); this.asking = false;
    if (gl && this.g === g) this.wear(gl);
  }
  unload() {
    if (!this.g) return;
    this.scene.remove(this.g, this.shadow); this.g.traverse(free);
    clearTimeout(this.callT); clearTimeout(this.perchT); this.callT = this.perchT = 0;
    this.mixer?.stopAllAction(); this.mixer?.uncacheRoot(this.g); this.mixer = null; this.cur = this.name = null;
    this.shadow.geometry.dispose(); this.shadow.material.dispose(); this.g = null; this.loading = false; this.mode = 'off';
  }
  play(name, fade = 0.3) {
    this.name = name;
    const a = this.clips?.[name]; if (!a || this.cur === a) return;
    a.reset().fadeIn(fade).play(); this.cur?.fadeOut(fade); this.cur = a;
  }
  place(p, yaw) { this.g.position.copy(p); this.g.rotation.set(0, yaw + FACE, 0); }
  fly(path, dur, after) { this.path = path; this.dur = dur; this.t = 0; this.after = after; this.mode = 'fly'; this.g.visible = true; this.shadow.visible = true; }
  swoop() {
    const { mouth, low, perch } = this.P;
    const mid = low.clone().lerp(mouth, 0.45).setY(low.y + 2.5); // 目標卡 R10：俯衝壓低、放慢，讓牠在鏡頭中段掠過
    // 前 1 秒洞口回聲（不現身），再俯衝 → 石脊上方 3 m 拉起 → 滑上岩台
    this.mode = 'echo'; this.t = 0; this.hud.flash('高處的洞口傳來振翅的回聲……'); this.sfx?.play('syl-flap'); this.music?.duck?.(8);
    this.afterEcho = () => { this.sfx?.play('syl-whoosh'); this.hud.flash(SYLVERN_LINES.swoop); this.fly([[mouth, mid, low, 3.4, 'Glide'], [low, low.clone().lerp(perch, 0.5).setY(low.y + 4), perch, 3.0, 'Flap']], 6.4, () => {
      this.quest.set('flag_f085_sylvern_seen'); this.quest.unlock('monsters', 'sylvern'); this.quest.save();
      this.land(); this.hud.flash(SYLVERN_LINES.perch);
    }); };
  }
  land() { this.mode = 'perch'; this.quest.sylvernAway = false; this.play('Land', 0.2); clearTimeout(this.callT); clearTimeout(this.perchT); this.callT = setTimeout(() => this.sfx?.play('syl-call'), 700); this.perchT = setTimeout(() => { if (this.mode === 'perch') this.play('Perch', 0.4); }, 900); }
  leave() {
    if (!this.g) return;
    const { perch, mouth, c } = this.P; this.quest.sylvernAway = true;
    this.play('Takeoff', 0.2); this.sfx?.play('syl-flap');
    this.mode = 'takeoff'; this.t = 0;
    this.afterTakeoff = () => this.fly([[perch, perch.clone().lerp(c, 0.4).setY(perch.y + 6), mouth, 3.2, 'Flap']], 3.2, () => this.home());
  }
  home() { this.mode = 'home'; this.g.visible = false; this.shadow.visible = false; this.nextPatrol = 90 + Math.random() * 60; }
  patrol() {
    // 巡飛：洞口滑出、繞主槽一圈，約一半再低掠石脊，回洞口（對話前則停回岩台）
    const { mouth, c, low, perch } = this.P, R = 14, pts = [];
    for (let i = 0; i <= 8; i++) { const a = (i / 8) * Math.PI * 2; pts.push(new T.Vector3(c.x + Math.cos(a) * R, c.y + 8 + 3 * Math.sin(a * 2), c.z + Math.sin(a) * R)); }
    const segs = [[mouth, pts[0].clone().lerp(mouth, 0.5), pts[0], 2, 'Glide']];
    for (let i = 0; i < 8; i += 2) segs.push([pts[i], pts[i + 1], pts[i + 2], 2.6, 'Bank']);
    if (Math.random() < 0.5) segs.push([pts[8], low, pts[2].clone().setY(c.y + 10), 2.4, 'Glide']);
    const end = this.met ? mouth : perch; segs.push([segs[segs.length - 1][2], end.clone().setY(end.y + 4), end, 2.4, 'Flap']);
    this.fly(segs, 0, () => (this.met ? this.home() : this.land()));
  }
  update(dt) {
    const { x, y } = this.state, s8 = NODES[7], h9 = NODES[8];
    const near = Math.hypot(x - s8.x, y - s8.y) < 80 && Math.hypot(x - h9.x, y - h9.y) > 40;
    if (!this.quest.ridgeOpen || !near) { if (this.g && Math.hypot(x - s8.x, y - s8.y) > 80) this.unload(); else if (this.g) { this.g.visible = false; this.shadow.visible = false; } return; }
    if (!this.g) { this.load(); return; }
    this.mixer.update(dt); if (this.plain) this.better();
    if (this.mode === 'wait') { if (Math.hypot(x - SLUICE.c.x, y - SLUICE.c.y) < 10) this.swoop(); }
    else if (this.mode === 'echo') { this.t += dt; if (this.t > 1) this.afterEcho(); }
    else if (this.mode === 'takeoff') { this.t += dt; if (this.t > 0.8) this.afterTakeoff(); }
    else if (this.mode === 'fly') this.stepFly(dt);
    else if (this.mode === 'home' || this.mode === 'perch') { this.nextPatrol -= dt; if (this.nextPatrol < 0 && this.mode === 'home') this.patrol(); }
    if (this.mode === 'perch') this.g.visible = this.shadow.visible = true, this.lookAtPlayer(dt);
    if (this.g.visible) { const p = this.g.position; this.shadow.position.set(p.x, heightAt(p.x, -p.z) + 0.45, p.z); const k = Math.max(0.3, 1 - (p.y - heightAt(p.x, -p.z)) / 18); this.shadow.scale.setScalar(k); this.shadow.material.opacity = 0.55 * k; }
  }
  stepFly(dt) {
    this.t += dt; let t = this.t;
    for (const [a, b, c, d, anim] of this.path) {
      if (t > d) { t -= d; continue; }
      const u = t / d, p = bez(a, b, c, u), q = bez(a, b, c, Math.min(1, u + 0.02));
      this.play(anim); const dir = q.sub(p);
      this.place(p, Math.atan2(dir.x, dir.z));
      if (anim === 'Bank') this.g.rotation.z = -0.35;
      return;
    }
    const last = this.path[this.path.length - 1]; this.place(last[2], this.g.rotation.y - FACE); this.g.rotation.z = 0;
    const f = this.after; this.after = null; f?.();
  }
  // 停棲轉頭：頸 4、頸 5、頭三節分攤，左右 ≤ 70°、上下 ≤ 30°
  lookAtPlayer(dt) {
    const { x, y } = this.state, p = this.g.position;
    const want = Math.atan2(x - p.x, -y - p.z) - this.g.rotation.y;
    const yaw = Math.max(-1.22, Math.min(1.22, Math.atan2(Math.sin(want), Math.cos(want))));
    const pitch = Math.max(-0.52, Math.min(0.52, Math.atan2(heightAt(x, y) + 1.5 - p.y, Math.hypot(x - p.x, -y - p.z))));
    this.look.yaw += (yaw - this.look.yaw) * Math.min(1, dt * 2); this.look.pitch += (pitch - this.look.pitch) * Math.min(1, dt * 2);
    for (const b of this.bones) { b.rotateY(this.look.yaw / this.bones.length); b.rotateX(-this.look.pitch / this.bones.length); }
  }
}
