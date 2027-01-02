// 獨木舟：船身物理、握槳划水的動作，以及從碼頭借船出去的自由划船。競舟在 regatta.js，共用同一套船。
// 座標：yaw = 0 時船頭朝 +z，左舷為 +x。side：1 為左舷、-1 為右舷。
// ai_assisted: true，human_reviewed: false。
import * as THREE from 'three';
import { height, overhead } from './terrain.js';
import { inTown } from './data.js';

const v3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), clamp = THREE.MathUtils.clamp, lerp = THREE.MathUtils.lerp, ease = k => k * k * (3 - 2 * k), wrap = a => Math.atan2(Math.sin(a), Math.cos(a)), rnd = (a, b) => a + Math.random() * (b - a);
/** 四種船的長度與半寬，和 kit.js 的船身一致 */
export const HULLS = [[4.7, .47], [4.3, .44], [4.9, .47], [3.9, .42]];
export const FLOOR = .055, SEAT = .27, STERN = -.52, DRAFT = -.26, HEAD = 1.5;
/** 船過不去的地方：太淺，或頭上的橋與甲板太低 */
export const aground = (x, z) => height(x, z) > DRAFT || overhead(x, z, .05) < HEAD;

// 划水循環的關鍵姿勢：k、握把位置（x 朝槳的對側為負）、槳身方向（握把 → 槳葉）
const KEYS = [
  [0, -.1, .99, .27, .5, -.68, .54], [.12, -.08, .93, .3, .36, -.83, .43], [.34, -.05, .88, .2, .36, -.92, .1], [.56, -.02, .84, .08, .42, -.86, -.3],
  [.68, .02, .72, .1, .78, -.44, -.42], [.84, -.04, .76, .18, .88, -.3, .22], [1, -.1, .99, .27, .5, -.68, .54]];
const LAID = [-.4, .43, .3, .985, -.09, .06]; // 沒在划的時候，槳橫擱在船舷上
const DRIVE = [.12, .56];

/** 握把、槳身與兩隻手在船上的位置；k 為循環、s 為左右（-1–1，換邊時會經過 0）、rest 為擱槳的程度 */
export function strokePose(out, k, s, rest) {
  let i = 0; while (i < KEYS.length - 2 && k > KEYS[i + 1][0]) i++; const a = KEYS[i], b = KEYS[i + 1], t = ease(clamp((k - a[0]) / (b[0] - a[0]), 0, 1)), g = n => lerp(lerp(a[n], b[n], t), LAID[n - 1], rest), over = 1 - Math.abs(s), q = s < 0 ? -1 : 1;
  out.top.set(g(1) * s, g(2) + over * .12, g(3)); out.dir.set(g(4) * s, g(5) + over * .75, g(6) + over * .5).normalize(); out.low.copy(out.dir).multiplyScalar(.62).add(out.top); out.side = q; return out;
}

const Yv = v3(), Zv = v3(), Xv = v3(), M = new THREE.Matrix4(), W = v3(), FD = v3(), TD = v3(), PD = v3(), NQ = new THREE.Quaternion();
/** 一艘船。C 為活動共用的把手（scene、world、vfx、sound） */
export function createHull(C, kind, { paddle = true } = {}) {
  const [len, beam] = HULLS[kind], node = new THREE.Object3D(), pad = new THREE.Object3D(), { world, vfx, sound } = C; node.rotation.order = 'YXZ'; C.scene.add(node); node.add(pad);
  const off = [world.attach(world.kit['boat' + kind], node, { near: 24, max: 170 })]; if (paddle) off.push(world.attach(world.kit.oar, pad, { near: 14, max: 80 }));
  const hands = { top: v3(), low: v3(), dir: v3(0, -1, 0), side: 1 }, seatZ = STERN * len / 2, seed = Math.random() * 9, last = [0, 0];
  const h = { kind, len, beam, node, pad, seatZ, hands, x: 0, z: 0, yaw: 0, vx: 0, vz: 0, w: 0, u: 0, roll: 0, rv: 0, pitch: 0, k: 1, T: .8, pow: 0, side: 1, sv: 1, rest: 1, idle: 9, count: 0, steer: 0, dir: 1, sway: 1, hit: 0, quiet: false, dip: 0, foam: 0,
    set(x, z, yaw) { h.x = last[0] = x; h.z = last[1] = z; h.yaw = yaw; h.vx = h.vz = h.w = h.u = h.roll = h.rv = h.pitch = 0; h.k = 1; h.rest = 1; h.idle = 9; h.place(0); },
    /** 下一槳：pow 為推力，side 為哪一舷，dir = -1 為倒划 */
    stroke(pow, side = h.side, dir = 1, T = .8) { if (h.k < .82) return false; h.k = 0; h.pow = pow; h.dir = dir; h.T = T; if (side !== h.side) { h.side = side; h.count = 0; } h.count++; h.idle = 0; h.dip = 0; return true; },
    knock(n) { h.rv += n; },
    step(dt, t) {
      const f = Math.sin(h.yaw), g = Math.cos(h.yaw); let u = h.vx * f + h.vz * g, v = h.vx * g - h.vz * f, d = 0; const was = u;
      if (h.k < 1) {
        const k0 = h.k; h.k = Math.min(1, h.k + dt / h.T); d = Math.max(0, Math.min(h.k, DRIVE[1]) - Math.max(k0, DRIVE[0])) / (DRIVE[1] - DRIVE[0]); u += h.pow * d * h.dir; h.w += (-h.side * .2 * h.pow * h.dir + h.steer * (.95 + .4 * h.pow)) * d; h.rv += h.side * h.pow * d * .34;
        if (!h.dip && h.k >= DRIVE[0]) { h.dip = 1; h.blade(W); vfx.splash(W.x, W.z, .16 + h.pow * .12, .03, .55); world.water.drop(W.x, W.z, .26, -.06); if (!h.quiet) sound.play('paddle', h.pow); }
        if (h.dip === 1 && h.k >= DRIVE[1]) { h.dip = 2; h.blade(W); vfx.ripple(W.x, W.z, .5, .55); world.water.drop(W.x, W.z, .3, .05); }
      } else h.idle += dt;
      h.w += h.steer * Math.min(1.6, Math.abs(u)) * .34 * dt; u -= (.05 * u * Math.abs(u) + .1 * u) * dt; v *= Math.exp(-dt * 3); h.w *= Math.exp(-dt * 1.9);
      h.vx = u * f + v * g; h.vz = u * g - v * f; h.yaw = wrap(h.yaw + h.w * dt); h.x += h.vx * dt; h.z += h.vz * dt; h.u = u; h.hit = 0; h.collide(dt); h.sv += clamp(h.side - h.sv, -dt * 7, dt * 7); h.rest += ((h.idle > 1.1 ? 1 : 0) - h.rest) * Math.min(1, dt * 5);
      h.rv += (-h.roll * 30 - h.rv * 2.6 - h.w * u * 1.1 + Math.sin(t * 1.7 + seed) * .22 * h.sway) * dt; h.roll += h.rv * dt; h.pitch += (clamp((was - u) * 1.4 - d * .5, -.05, .05) + Math.sin(t * 1.1 + seed) * .007 - h.pitch) * Math.min(1, dt * 6); h.place(t);
      // 船頭推開的水與船尾的渦
      if ((h.foam -= dt) < 0 && Math.abs(u) > .5) { h.foam = .13; const k = Math.min(1, Math.abs(u) / 5); for (const s of [-1, 1]) world.water.drop(h.x + f * len * .4 + g * s * .3, h.z + g * len * .4 - f * s * .3, .3, .022 * k); world.water.drop(h.x - f * len * .46, h.z - g * len * .46, .34, -.03 * k); if (u > 2.6 && Math.random() < k) vfx.ripple(h.x + f * len * .3 + g * rnd(-.5, .5), h.z + g * len * .3, .7, .3 * k); }
    },
    place(t) { const y = .035 + Math.sin(t * 1.25 + seed) * .012; node.position.set(h.x, y, h.z); node.rotation.set(h.pitch, h.yaw, h.roll); node.updateMatrixWorld(true); h.paddle(); },
    /** 槳葉中心的世界座標 */
    blade(o) { return o.copy(h.hands.dir).multiplyScalar(1.4).add(h.hands.top).setY(0).add(W2.set(0, 0, seatZ)).applyMatrix4(node.matrixWorld); },
    paddle() { strokePose(hands, h.k, h.sv, h.rest); hands.top.y += FLOOR; hands.low.y += FLOOR; Yv.copy(hands.dir).negate(); Zv.set(0, 0, 1).addScaledVector(Yv, -Yv.z).normalize(); Xv.crossVectors(Yv, Zv); pad.quaternion.setFromRotationMatrix(M.makeBasis(Xv, Yv, Zv)); pad.position.copy(hands.dir).multiplyScalar(.7).add(hands.top); pad.position.z += seatZ; },
    /** 沿著船身取幾個點檢查：碰到樹、樁、別的船、淺灘與低矮的甲板就推開 */
    collide(dt) {
      const f = Math.sin(h.yaw), g = Math.cos(h.yaw); let px = 0, pz = 0, tq = 0, n = 0;
      for (const a of [-.45, -.24, 0, .24, .45]) {
        const rx = f * len * a, rz = g * len * a, r = beam * (1 - Math.abs(a) * 1.1) + .05, q = W3.set(h.x + rx, .03, h.z + rz); let dx = 0, dz = 0; if (world.collide(q, r, 1.1)) { dx = q.x - h.x - rx; dz = q.z - h.z - rz; }
        if (aground(h.x + rx, h.z + rz)) { let sx = 0, sz = 0; for (let i = 0; i < 8; i++) { const b = i * Math.PI / 4, c = Math.sin(b), e = Math.cos(b); if (!aground(h.x + rx + c * .7, h.z + rz + e * .7)) { sx += c; sz += e; } } const l = Math.hypot(sx, sz); if (l > .01) { dx += sx / l * .09; dz += sz / l * .09; } else { dx += (last[0] - h.x) * .5; dz += (last[1] - h.z) * .5; } }
        if (dx || dz) { px += dx; pz += dz; tq += dx * rz - dz * rx; n++; }
      }
      if (!n) { last[0] = h.x; last[1] = h.z; return; }
      const l = Math.hypot(px, pz); if (l < 1e-5) return; h.x += px / n; h.z += pz / n; h.yaw += clamp(tq / n / (len * len * .1), -.05, .05); h.bump(px / l, pz / l, tq / n);
    },
    /** 沿法線 (nx, nz) 撞了一下：擋住往前的速度，船身跟著晃 */
    bump(nx, nz, tq = 0) { const s = h.vx * nx + h.vz * nz; if (s >= 0) return; h.vx -= s * nx * 1.2; h.vz -= s * nz * 1.2; h.w += clamp(tq * 2.4, -.7, .7) * Math.min(1, -s); if (-s > .7) { h.hit = -s; h.rv += (nx * Math.cos(h.yaw) - nz * Math.sin(h.yaw)) * -s * .5; } },
    /** 被別的船頂了一下：只看兩船的相對速度，並排輕擦不會煞停 */
    shove(nx, nz, j, tq = 0) { h.vx += nx * j; h.vz += nz * j; h.w += clamp(tq * .6, -.4, .4) * Math.min(1, j); if (j > .5) { h.hit = Math.max(h.hit, j); h.rv += (nx * Math.cos(h.yaw) - nz * Math.sin(h.yaw)) * j * .5; } },
    /** 船上的人：座位在 z（公尺）；at 為人物座標裡兩手的位置，folk.js 的 hold 手勢直接拿去用 */
    seatFolk(q, o = {}) { node.add(q.group); q.pos.set(0, FLOOR, seatZ); q.yaw = 0; q.group.rotation.set(0, 0, 0); q.base = 'sit'; q.arms = 'hold'; q.o = { seat: SEAT - FLOOR, feet: .05, reach: .56, spread: .1, lean: .1, keep: true, at: { 1: [0, 0, 0, 0, 1, 0], '-1': [0, 0, 0, 0, 1, 0] }, ...o }; h.rider = q; h.holdFolk(); },
    holdFolk() { const q = h.rider; if (!q) return; const s = hands.side, a = q.o.at, p = a[-s], b = a[s]; p[0] = hands.top.x; p[1] = hands.top.y - FLOOR; p[2] = hands.top.z; p[3] = s; p[4] = .15; p[5] = 0; b[0] = hands.low.x; b[1] = hands.low.y - FLOOR; b[2] = hands.low.z; b[3] = -hands.dir.x; b[4] = -hands.dir.y; b[5] = -hands.dir.z; q.o.lean = .06 + (h.k < .4 ? .2 * (1 - h.k / .4) : h.k > .8 ? (h.k - .8) : 0) * (1 - h.rest); },
    /** 玩家坐在船尾：位置寫進 P，手交給 reach */
    seatPlayer(P, reach, dt = 1) {
      W.set(0, FLOOR, seatZ + .14).applyMatrix4(node.matrixWorld); P.pos.copy(W); P.yaw = h.yaw; P.tilt = h.pitch; P.heel = h.roll; P.sink = 0; if (!reach) return; node.getWorldQuaternion(NQ); const s = hands.side, put = (k, p, finger, thumb, pole) => { const g = h.grip[k]; W.copy(p); W.z += seatZ; if (!h.gripOn) g.copy(W); else g.lerp(W, 1 - Math.exp(-dt * 26)); reach.to(k, W.copy(g).applyMatrix4(node.matrixWorld), FD.copy(finger).applyQuaternion(NQ), TD.copy(thumb).applyQuaternion(NQ), pole, .5); };
      put(-s, hands.top, PD.set(0, -.55, .85), Xv.set(s, .1, 0), v3(-s * .9, -.35, -.35)); put(s, hands.low, PD.set(-s * .35, 0, 1), Xv.copy(hands.dir).negate(), v3(s * .9, -.5, -.2)); h.gripOn = true; const c = (1 - h.rest); reach.look(-.02, 0, .1 + c * (h.k < .5 ? .2 * (1 - h.k * 2) : h.k > .8 ? (h.k - .8) : 0));
    },
    grip: { 1: v3(), '-1': v3() }, gripOn: false,
    dispose() { off.forEach(f => f()); node.removeFromParent(); },
  };
  return h;
}
const W2 = v3(), W3 = v3();
/** 兩艘船互相推開 */
export function apart(a, b) {
  if ((a.x - b.x) ** 2 + (a.z - b.z) ** 2 > 28) return 0; let hit = 0;
  for (const s of [-.33, 0, .33]) for (const t of [-.33, 0, .33]) { const ax = Math.sin(a.yaw) * a.len * s, az = Math.cos(a.yaw) * a.len * s, bx = Math.sin(b.yaw) * b.len * t, bz = Math.cos(b.yaw) * b.len * t, dx = a.x + ax - b.x - bx, dz = a.z + az - b.z - bz, d = Math.hypot(dx, dz) || .01, m = (a.beam + b.beam) * .96; if (d >= m) continue; const o = (m - d) / 2, nx = dx / d, nz = dz / d; a.x += nx * o; a.z += nz * o; b.x -= nx * o; b.z -= nz * o; const v = -((a.vx - b.vx) * nx + (a.vz - b.vz) * nz); if (v <= 0) continue; a.shove(nx, nz, v * .58, nx * az - nz * ax); b.shove(-nx, -nz, v * .58, nz * bx - nx * bz); hit = Math.max(hit, v); }
  return hit;
}

// ── 借船 ──
export const HELP = (L, touch) => touch ? L('左側划槳與轉向，按攻擊拍水趕鱷魚', 'Left side to paddle and turn. Attack slaps the water to scare crocs') : L('W 划槳　A／D 轉向　S 倒划　Shift 快槳　左鍵 拍水趕鱷魚', 'W paddle　A/D turn　S back　Shift sprint　Click slaps the water');
export function createBoats(C) {
  const { L, world, P, vfx, sound, toast } = C, D = world.spots.dock, wb = world.spots.watch.boat, list = [];
  for (const [kind, s] of [[0, D[0]], [1, D[1]], [2, D[2]], [2, wb]]) { const h = createHull(C, kind), solid = { x: s.x, z: s.z, hx: .5, hz: h.len / 2 - .1, ry: s.yaw, top: .5, boat: true }; h.set(s.x, s.z, s.yaw); world.solids.push(solid); list.push({ h, home: { ...s, yaw: h.yaw }, solid, tip: 0, gone: 0 }); }
  let cur = null, stamina = 1, firm = 3, calm = 0, slapT = 0, hop = 0, T = 0, told = false; const from = v3(), near = v3();
  /** 靠得到的岸、甲板或倒木：先找船身兩側，再找船頭前面；及踝的淺水也算 */
  const dryland = b => {
    const h = b.h, f = Math.sin(h.yaw), g = Math.cos(h.yaw); let best = null, d0 = 99;
    const test = (along, side, cost) => { const x = h.x + f * along + g * side, z = h.z + g * along - f * side, y = C.floorAt(x, z, .7); if (y < -.34 || y > 1.45 || cost >= d0) return; near.set(x, y, z); if (world.collide(near, .34) && Math.hypot(near.x - x, near.z - z) > .3) return; const y1 = C.floorAt(near.x, near.z, .7); if (y1 < -.34) return; const d = cost + (y1 < -.12 ? 1.5 : 0); if (d < d0) { d0 = d; best = v3(near.x, y1, near.z); } };
    for (const a of [-.35, -.1, .15, .4]) for (const s of [-1, 1]) for (const r of [.95, 1.35, 1.75]) test(h.len * a, s * r, r + Math.abs(a - .1));
    for (const r of [.35, .8, 1.25]) for (const s of [0, -.6, .6]) test(h.len * .5 + r, s, 2.4 + r + Math.abs(s) * .3); return best;
  };
  const berth = b => Math.hypot(b.h.x - b.home.x, b.h.z - b.home.z) < 3.4, free = () => list.filter(b => b !== cur && !b.gone);
  const api = {
    list, get cur() { return cur; }, get stamina() { return stamina; }, get firm() { return firm; },
    /** 碼頭邊或水裡，搆得到的空船 */
    reachable() { let r = null, d0 = 2.1; for (const b of free()) { const f = Math.sin(b.h.yaw), g = Math.cos(b.h.yaw), dx = P.pos.x - b.h.x, dz = P.pos.z - b.h.z, a = clamp(dx * f + dz * g, -b.h.len * .42, b.h.len * .42), d = Math.hypot(dx - f * a, dz - g * a); if (d < d0 && P.pos.y < 1.4) { d0 = d; r = b; } } return r; },
    board(b) { cur = b; b.solid.off = true; firm = 3; stamina = 1; from.copy(P.pos); hop = .001; P.boat = b.h; P.swim = false; P.wade = 0; P.air = 0; P.speed = 0; P.act = 0; b.h.gripOn = false; C.avatar.setForm?.('relaxed', { animate: false }); C.avatar.setEmote?.('SitGround', { fadeIn: .2 }); sound.play('wood'); b.h.knock(.5); if (!told) { told = true; toast(HELP(L, C.touch), 7); } },
    /** 上岸；沒有地方可站就回傳 false */
    leave(force) { if (!cur) return false; const p = dryland(cur); if (!p && !force) return false; const b = cur; cur = null; P.boat = null; b.solid.off = false; b.h.steer = 0; P.tilt = P.heel = P.sink = 0; C.avatar.setEmote?.(null, { fadeIn: .15 }); C.reach.free(); if (p) { P.pos.copy(p); P.base = p.y; P.yaw = Math.atan2(p.x - b.h.x, p.z - b.h.z); sound.play('wood'); vfx.dust(p.x, p.y, p.z, .25, 0x8f8468); } b.h.knock(.4); return true; },
    /** 目前按 E 會做什麼 */
    prompt() { if (!cur || hop) return null; const slow = Math.abs(cur.h.u) < 1.7; if (slow && dryland(cur)) return { id: 'land', text: berth(cur) ? L('靠岸', 'Moor') : L('上岸', 'Step ashore') }; if (Math.abs(cur.h.u) < .9 && height(cur.h.x, cur.h.z) < -1.4) return { id: 'fish', text: L('拋竿', 'Cast a line') }; return null; },
    /** 每格呼叫：i 為 { f, b, l, r, sprint } */
    ride(dt, i, reach) {
      const h = cur.h, st = i.l - i.r, go = i.f - i.b; slapT = Math.max(0, slapT - dt); calm = Math.max(0, calm - dt); const fast = i.sprint && go > 0 && stamina > .02; stamina = clamp(stamina + (fast ? -.13 : .1) * dt, 0, 1); h.steer = st;
      if (!hop && !slapT && h.k >= .98 && (go || st)) { const side = st ? -st * (go < 0 ? -1 : 1) : h.count >= 3 ? -h.side : h.side; h.stroke(go ? (fast ? 1.22 : .98) : .22, side, go < 0 ? -1 : 1, fast ? .6 : .82); }
      api.noise = fast ? 17 : Math.abs(h.u) > .8 ? 12 : 8; if (h.hit > 1.4) { sound.play('thud'); C.shake(.12); toast(L('船身撞了一下', 'The hull knocks against something')); }
      h.seatPlayer(P, hop ? null : reach, dt); if (hop) { hop = Math.min(1, hop + dt * 2.6); const k = ease(hop); near.copy(P.pos); P.pos.lerpVectors(from, near, k); P.pos.y += Math.sin(k * Math.PI) * .45; if (hop >= 1) { hop = 0; h.knock(rnd(-.7, .7)); vfx.ripple(h.x, h.z, 1.6, .5); world.water.drop(h.x, h.z, .6, -.05); } }
      if (slapT > .32) { const k = 1 - (slapT - .32) / .28; reach.look(.1, 0, .2 * k); } if (firm < 3 && !calm) firm = Math.min(3, firm + dt * .08);
    },
    /** 用槳拍水：附近的鱷魚會退開 */
    slap() { if (!cur || slapT || hop) return false; const h = cur.h; slapT = .6; h.k = .8; let s = h.side, d0 = 9; for (const m of C.mobs) { if (m.dead) continue; const dx = m.pos.x - h.x, dz = m.pos.z - h.z, d = Math.hypot(dx, dz); if (d < d0) { d0 = d; s = dx * Math.cos(h.yaw) - dz * Math.sin(h.yaw) > 0 ? 1 : -1; } } h.side = s; h.stroke(.1, s, 1, .5); C.after(.12, () => { const x = h.x + Math.cos(h.yaw) * s * 1.3, z = h.z - Math.sin(h.yaw) * s * 1.3; vfx.splash(x, z, .95, .03, 1.1); world.water.drop(x, z, .7, -.16); sound.play('slap'); h.knock(-s * .5); let n = 0; for (const m of C.mobs) { if (m.dead) continue; const dx = m.pos.x - h.x, dz = m.pos.z - h.z, d = Math.hypot(dx, dz) || 1; if (d < 7.5) { C.scare(m, dx / d, dz / d); n++; } } if (n) toast(L('鱷魚被水聲嚇退了', 'The slap drives them back')); }); return true; },
    /** 被撞：第三下翻船 */
    struck(by) { if (!cur || calm > 1.2) return 'dodge'; const h = cur.h; calm = 2; firm -= 1; const s = by ? ((by.pos.x - h.x) * Math.cos(h.yaw) - (by.pos.z - h.z) * Math.sin(h.yaw) > 0 ? -1 : 1) : 1; h.knock(s * 2.4); h.vx *= .4; h.vz *= .4; sound.play('thud'); sound.play('splash'); C.shake(.35); vfx.splash(h.x - Math.cos(h.yaw) * s * .8, h.z + Math.sin(h.yaw) * s * .8, 1.1); if (firm < .5) api.flip(s); else toast(firm > 1.5 ? L('船身猛晃，抓穩！', 'The boat lurches. Hold on!') : L(C.touch ? '再一下就要翻了！按攻擊拍水趕走牠' : '再一下就要翻了！左鍵拍水趕走牠', 'One more and you go over. Slap the water!')); return 'hit'; },
    flip(s = 1) { const b = cur, h = b.h; api.leave(true); b.gone = 6; b.flip = s; b.solid.off = true; P.pos.set(h.x + Math.cos(h.yaw) * s * 1.5, 0, h.z - Math.sin(h.yaw) * s * 1.5); world.collide(P.pos, .42); P.base = -1.2; P.pos.y = P.base; P.inv = 1.2; vfx.splash(P.pos.x, P.pos.z, 1.8, .03, 1.2); sound.play('splash'); toast(L('翻船了，往最近的倒木游！船會被拖回碼頭', 'You capsize. Swim for the nearest log! The boat gets towed home'), 5); },
    /** 傳送、倒下或開始比賽時把船收回碼頭 */
    drop() { if (cur) { const b = cur; api.leave(true); b.h.set(b.home.x, b.home.z, b.home.yaw); } }, hide(v) { for (const b of list) b.h.node.visible = !v; },
    update(dt, t) {
      T = t; for (const b of list) { const h = b.h, d = Math.hypot(h.x - P.pos.x, h.z - P.pos.z); if (b.gone > 0) { b.gone -= dt; h.roll += (b.flip * Math.PI - h.roll) * Math.min(1, dt * 4); h.node.position.y = -.12; h.node.rotation.z = h.roll; h.node.updateMatrixWorld(true); if (b.gone <= 0) { b.gone = 0; h.set(b.home.x, b.home.z, b.home.yaw); b.solid.off = false; } continue; }
        if (b === cur || d < 90) { if (b !== cur) { h.steer = 0; b.solid.off = true; if (berth(b)) { const q = Math.min(1, dt * 1.2); h.x += (b.home.x - h.x) * q; h.z += (b.home.z - h.z) * q; h.yaw += wrap(b.home.yaw - h.yaw) * q; } } h.step(dt, t); if (b !== cur) b.solid.off = false; } if (b !== cur) { b.solid.x = h.x; b.solid.z = h.z; b.solid.ry = h.yaw; if (d > 70 && !berth(b)) h.set(b.home.x, b.home.z, b.home.yaw); } } // 沒綁好的船，走遠之後有人拖回去
    },
    get zone() { return inTown(P.pos.x, P.pos.z); },
  };
  return api;
}
