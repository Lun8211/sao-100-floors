// 小木桶與小木箱可以打壞：命中時收起模型與碰撞、噴出木片，離開後過一陣子復原。
// ai_assisted: true · human_reviewed: true
import { debris } from '../impact-sounds.js';
import { breakSound } from '../interaction-sounds.js';
import * as THREE from 'three';
import { field } from './field.js';
/** 名稱 → [半徑, 高]（未縮放） */
export const BREAKABLE = { barrel: [0.34, 0.9], barrel_side: [0.4, 0.6], barrel_water: [0.34, 0.9], barrel_salt: [0.34, 0.9], crate: [0.42, 0.7], crate_big: [0.62, 1.0], crate_flat: [0.45, 0.4], crate_stack: [0.75, 1.3], box_apple: [0.36, 0.35], box_cabbage: [0.36, 0.35], box_carrot: [0.36, 0.35], box_fish: [0.36, 0.35], box_green: [0.36, 0.35], box_onion: [0.36, 0.35], box_shell: [0.36, 0.35] };
const CS = 4, CHIPS = 180, BACK = 75, _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _e = new THREE.Euler();
/** 揮擊範圍內：前方扇形，貼身時不看方向 */
export function inSwing(dx, dz, dy, r, reach, fx, fz) { const d = Math.hypot(dx, dz); if (d - r > reach || dy < -1.2 || dy > 2.3) return false; return d < r + 0.55 || (dx * fx + dz * fz) / d > 0.35; }

export class Breakables {
  constructor(engine) {
    this.engine = engine; this.all = new Map(); this.grid = new Map(); this.down = []; this.chips = []; this.count = 0;
    const g = new THREE.BoxGeometry(1, 1, 1), im = this.mesh = new THREE.InstancedMesh(g, new THREE.MeshStandardMaterial({ roughness: 0.86 }), CHIPS); im.name = 'disc-splinters'; im.frustumCulled = false; im.count = 0; im.receiveShadow = true; const c = new THREE.Color(); for (let i = 0; i < CHIPS; i++) im.setColorAt(i, c.setHSL(0.075 + 0.02 * Math.random(), 0.34 + 0.1 * Math.random(), 0.16 + 0.17 * Math.random()));
  }
  /** 批次建立時登記；同一位置再次建立（核心區重建）只換批次，不會重複 */
  collect(items, batch) {
    items.forEach((it, i) => {
      const B = BREAKABLE[it.n]; if (!B) return; const m = it.m.elements || it.m, k = `${it.n}|${m[12].toFixed(2)}|${m[13].toFixed(2)}|${m[14].toFixed(2)}`; let o = this.all.get(k);
      if (!o) { const s = Math.hypot(m[0], m[1], m[2]); this.all.set(k, o = { n: it.n, x: m[12], y: m[13], z: m[14], r: B[0] * s, h: B[1] * s, parts: new Map(), off: false }); const g = Math.floor(o.x / CS) * 8192 + Math.floor(o.z / CS); let l = this.grid.get(g); if (!l) this.grid.set(g, l = []); l.push(o); }
      for (const [b, ids] of o.parts) if (b !== batch && !b.parent && ids) o.parts.delete(b); let ids = o.parts.get(batch); if (!ids) o.parts.set(batch, ids = []); ids.push(i); if (o.off) batch.hide(i, true);
    });
  }
  _near(x, z, R, fn) { const i0 = Math.floor((x - R) / CS), i1 = Math.floor((x + R) / CS), j0 = Math.floor((z - R) / CS), j1 = Math.floor((z + R) / CS); for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) { const l = this.grid.get(i * 8192 + j); if (l) for (const o of l) fn(o); } }
  /** 揮擊；回傳打壞的數量 */
  strike(p, yaw, reach) { const fx = Math.sin(yaw), fz = Math.cos(yaw), hit = []; this._near(p.x, p.z, reach + 1, (o) => { if (!o.off && inSwing(o.x - p.x, o.z - p.z, o.y - p.y, o.r, reach, fx, fz)) hit.push(o); }); for (const o of hit) this.smash(o, fx, fz); if (hit.length) { breakSound(this.engine,hit,p); this.count += hit.length; } return hit.length; }
  _colliders(o) {
    const out = [], mid = (a, b) => (b === undefined ? a : (a + b) / 2), l = field.cols.get(Math.floor(o.x / CS) * 8192 + Math.floor(o.z / CS)) || [];
    for (const c of l) if (c.y1 > o.y && c.y0 < o.y + o.h && c.y1 < o.y + o.h + 0.6 && Math.hypot(mid(c.x, c.x2) - o.x, mid(c.z, c.z2) - o.z) < o.r * 0.8 && c.r < 1.1) out.push(c);
    for (const c of this.engine.colliders || []) if ((c.type === 'circle' || c.r) && c.r < 1.1 && Math.hypot(c.x - o.x, c.z - o.z) < o.r * 0.7 && (c.maxY ?? 1e9) > o.y && (c.maxY ?? 1e9) < o.y + o.h + 0.8 && (c.minY ?? -1e9) < o.y + o.h) out.push(c); return out;
  }
  smash(o, fx, fz) {
    o.off = true; o.t = this.engine.elapsed; this.engine._shadowDirty = true; for (const [b, ids] of o.parts) for (const i of ids) b.hide(i, true);
    o.cols = this._colliders(o).map((c) => { const s = [c, c.y0, c.y1, c.minY, c.maxY]; if (c.y0 !== undefined) c.y0 = c.y1 = -1e9; if (c.type === 'circle' || c.maxY !== undefined) c.minY = c.maxY = -1e9; return s; }); this.down.push(o);
    const R = Math.random, n = Math.min(26, Math.round(12 + o.h * o.r * 24)); for (let i = 0; i < n; i++) { if (this.chips.length >= CHIPS) this.chips.shift(); const a = R() * 6.283, v = 0.8 + 2.4 * R(), plank = R() < 0.55; this.chips.push({ x: o.x + Math.cos(a) * o.r * 0.6, y: o.y + o.h * (0.15 + 0.8 * R()), z: o.z + Math.sin(a) * o.r * 0.6, vx: Math.cos(a) * v + fx * (1.4 + 2 * R()), vy: 1.4 + 3 * R(), vz: Math.sin(a) * v + fz * (1.4 + 2 * R()), rx: a, ry: R() * 6, wx: (R() - 0.5) * 16, wy: (R() - 0.5) * 12, s: plank ? [0.05 + 0.05 * R(), 0.016, 0.22 + 0.32 * R()] : [0.03 + 0.03 * R(), 0.02, 0.07 + 0.1 * R()], g: o.y, t: 0, life: 2.6 + 1.6 * R() }); }
    this.engine.worldAttackFx?.particles?.spawnDustPuff?.({ x: o.x, y: o.y + 0.2, z: o.z, count: 7, colorHex: 0xb59d7a, radius: o.r });
  }
  restore(o) { o.off = false; this.engine._shadowDirty = true; for (const [b, ids] of o.parts) for (const i of ids) b.hide(i, false); for (const [c, a, b, d, e] of o.cols || []) { if (a !== undefined) { c.y0 = a; c.y1 = b; } if (d !== undefined || c.minY !== undefined) { c.minY = d; c.maxY = e; } } o.cols = null; }
  update(dt, now, p) {
    for (let i = this.down.length - 1; i >= 0; i--) { const o = this.down[i], d = Math.hypot(o.x - p.x, o.z - p.z); if ((now - o.t > BACK && d > 14) || d > 260 || now < o.t) { this.restore(o); this.down.splice(i, 1); } }
    const C = this.chips; if (!C.length) { this.mesh.count = 0; return; } let n = 0;
    debris(this.engine,C,dt);
    for (let i = 0; i < C.length; i++) { const c = C[i]; c.t += dt; if (c.t > c.life) continue; c.vy -= 9.8 * dt; c.x += c.vx * dt; c.y += c.vy * dt; c.z += c.vz * dt; if (c.y < c.g + 0.02) { c.y = c.g + 0.02; if (c.vy < -1) c.vy *= -0.28; else c.vy = 0; const f = Math.exp(-7 * dt); c.vx *= f; c.vz *= f; c.wx *= f; c.wy *= f; if (Math.abs(c.wx) < 1) c.rx = Math.round(c.rx / Math.PI) * Math.PI; } c.rx += c.wx * dt; c.ry += c.wy * dt; const k = Math.min(1, (c.life - c.t) * 2.5); C[n++] = c; this.mesh.setMatrixAt(n - 1, _m.compose(_p.set(c.x, c.y, c.z), _q.setFromEuler(_e.set(c.rx, c.ry, 0)), _s.set(c.s[0] * k, c.s[1] * k, c.s[2] * k))); }
    C.length = n; this.mesh.count = n; this.mesh.instanceMatrix.needsUpdate = true;
  }
  dispose() { this.mesh.removeFromParent(); this.mesh.geometry.dispose(); this.mesh.material.dispose(); this.mesh.dispose(); }
}
