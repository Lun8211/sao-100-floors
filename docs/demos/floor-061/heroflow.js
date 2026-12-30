// heroflow.js — 有纪精细版的裙子和头发：慢半拍地飘、碰到腿和身体就让开（2026-12-30）
//   · 旧骨头（Front／Side／Back／Mane／Lock）照旧由走路、拍照、打架的程式摆；这里每一条新骨头的「想去的地方」＝旧骨头带它去的地方，再加上惯性、碰撞
//   · 每一节最多偏离想去的地方几公分（LIM），裙子不会掀起来；坐下铺开的样子也照旧
//   · 站着不动＝跟没有这支程式一模一样（碰撞的粗细量过站直时的距离，不会平白推开）
import * as THREE from 'three';
import { CHAINS } from './heroflowdata.js';

const V = () => new THREE.Vector3(), Q = () => new THREE.Quaternion();
const LIM = { skirt: [0, 0.012, 0.030, 0.046, 0.060], hair: [0, 0.018, 0.045, 0.075, 0.105], lock: [0, 0.008, 0.020, 0.032, 0.044] };
const PULL = { skirt: 95, hair: 42, lock: 60 }, DRAG = { skirt: 9, hair: 5.5, lock: 7 }, HANG = { skirt: 0, hair: 0.62, lock: 0.5 };   // 拉回去的力气、停下来多快、多想往下垂
// 会碰到的：[从哪根骨头, 到哪根, 起点多粗, 终点多粗]（米，角色 1.65 米高时）
const LEG = ['L', 'R'].flatMap((s) => [['Thigh' + s, 'Calf' + s, 0.080, 0.058], ['Calf' + s, 'Foot' + s, 0.060, 0.050], ['Foot' + s, 'Toe' + s, 0.050, 0.042]]);
const BODY = [['Pelvis', 'Chest', 0.100, 0.100], ['Chest', 'Neck', 0.100, 0.070], ...['L', 'R'].flatMap((s) => [['Arm' + s, 'Forearm' + s, 0.046, 0.040], ['Forearm' + s, 'Hand' + s, 0.040, 0.034]])];
const TOUCH = { skirt: LEG, hair: BODY, lock: BODY };

export function buildFlow(H) {
  const B = H.B, h = H.holder, K = h.children[0].scale.y || 1; if (!B[CHAINS[0].bones[0]]) return null;
  const m0inv = {}, need = new Set(); for (const c of CHAINS) for (const w of c.w) for (const b in w) { need.add(b); need.add(b.replace('Side', 'Front')); }
  for (const c of [...LEG, ...BODY]) { need.add(c[0]); need.add(c[1]); }
  for (const b of need) if (B[b]) m0inv[b] = B[b].m0.clone().invert();
  const pos0 = (n) => V().setFromMatrixPosition(B[n].m0), segDist = (p, a, b, o) => { const d = b.clone().sub(a), t = THREE.MathUtils.clamp(p.clone().sub(a).dot(d) / Math.max(d.lengthSq(), 1e-9), 0, 1); if (o) o.t = t; return a.clone().addScaledVector(d, t).distanceTo(p); };
  // 每条：站直时关节在哪（角色座标）、跟哪几根旧骨头
  const C = CHAINS.map((c) => {
    const p0 = c.bones.map(pos0), n = p0.length, last = B[c.bones[n - 1]].m0, model = h.children[0]; const e = V().fromArray(c.p[n]).multiplyScalar(K).add(model.position); p0.push(e);
    const caps = TOUCH[c.kind].filter((q) => B[q[0]] && B[q[1]]);
    return { ...c, n, p0, len: p0.slice(1).map((p, i) => p.distanceTo(p0[i])), dir0: p0.slice(1).map((p, i) => p.clone().sub(p0[i]).normalize()), w: c.w.map((w) => Object.entries(w).filter(([b]) => B[b])), caps, bp: c.bones.map((b) => B[b].bone.position.clone()), sc: V().setFromMatrixScale(B[c.bones[0]].m0),
      room: p0.map((p) => caps.map((q) => segDist(p, pos0(q[0]), pos0(q[1])) * 0.985)), tar: p0.map(V), p: p0.map(V), v: p0.map(V), rot: p0.map(Q), lim: LIM[c.kind].map((x) => x * K) };
  });
  // 裙子相邻两条中间也量一下，腿才不会从两条的中间穿出来
  const skirt = C.filter((c) => c.kind === 'skirt'), mids = []; for (let s = 0; s + 1 < skirt.length; s++) for (let j = 1; j <= 4; j++) { const a = skirt[s], b = skirt[s + 1], m = a.p0[j].clone().add(b.p0[j]).multiplyScalar(0.5); mids.push({ a, b, j, d: a.p0[j].distanceTo(b.p0[j]), room: a.caps.map((q) => segDist(m, pos0(q[0]), pos0(q[1])) * 0.985) }); }
  const M = {}, cq = {}, inv = new THREE.Matrix4(), m = new THREE.Matrix4(), t = V(), u = V(), q = Q(), q2 = Q(), last = new THREE.Matrix4(), step = new THREE.Matrix4(), cur = V(), A = {}; const PM = new THREE.Matrix4(); let fresh = true, clock = 0, laid = false, lay = null, lk = 0, seated = false;
  const capPos = (n) => A[n] || (A[n] = V()), dq = Q(), sc = V();
  function push(p, caps, room, floor) {   // 从腿、身体里推出来
    let hit = 0; for (let i = 0; i < caps.length; i++) { const [a, b, r0, r1] = caps[i], x = A[a], y = A[b]; u.copy(y).sub(x); const k = THREE.MathUtils.clamp(t.copy(p).sub(x).dot(u) / Math.max(u.lengthSq(), 1e-9), 0, 1); t.copy(x).addScaledVector(u, k); const R = Math.min((r0 + (r1 - r0) * k) * K, room[i]), d = p.distanceTo(t); if (d < R && d > 1e-5) { p.addScaledVector(u.copy(p).sub(t).multiplyScalar(1 / d), R - d); hit = 1; } }
    if (p.y < floor) { p.y = floor; hit = 1; } return hit;
  }
  function solve(dt, still, wind) {
    for (const c of C) {
      const pl = PULL[c.kind], dg = Math.exp(-DRAG[c.kind] * dt); c.p[0].copy(c.tar[0]);
      for (let j = 1; j <= c.n; j++) {
        const p = c.p[j], v = c.v[j], g = c.tar[j]; if (still) { if (still === 1) p.copy(g); v.set(0, 0, 0); }
        else { const soft = pl / (0.6 + 0.4 * j); v.addScaledVector(u.copy(g).sub(p), soft * dt).multiplyScalar(dg); if (wind) { const w = wind * (c.kind === 'skirt' ? 0.16 : 0.7) * j * dt; v.x += Math.sin(clock * 2.3 + j * 0.8 + c.p0[1].x * 14) * w; v.z += Math.sin(clock * 1.7 + j * 0.6 + c.p0[1].x * 9) * w * 0.7; } p.addScaledVector(v, dt); }
        const d = u.copy(p).sub(g).length(), L = c.lim[j]; if (d > L) { p.copy(g).addScaledVector(u, L / d); v.multiplyScalar(0.6); }
      }
    }
    for (let it = 0; it < (still ? 7 : 4); it++) {
      for (const c of C) for (let j = 1; j <= c.n; j++) {
        u.copy(c.p[j]).sub(c.p[j - 1]); const L = u.length() || 1; c.p[j].copy(c.p[j - 1]).addScaledVector(u, c.len[j - 1] / L);
        if (j > 1 || c.kind !== 'skirt') { sc.copy(c.p[j]); if (push(c.p[j], c.caps, c.room[j], 0.012 * K)) { sc.subVectors(c.p[j], sc); if (j === 2 && c.kind === 'skirt') c.p[1].addScaledVector(sc, 0.55); /* 上面一节也跟着让，才不会在大腿那里折一个角 */ for (let k = j + 1; k <= c.n; k++) c.p[k].addScaledVector(sc, 0.9); } }
      }
      for (const o of mids) {
        const a = o.a.p[o.j], b = o.b.p[o.j]; cur.copy(a).add(b).multiplyScalar(0.5); sc.copy(cur);
        if (o.j > 1 && push(cur, o.a.caps, o.room, 0.012 * K, o.a.front && o.b.front)) { cur.sub(sc); for (let k = o.j; k <= 4; k++) { o.a.p[k].addScaledVector(cur, k === o.j ? 1 : 0.8); o.b.p[k].addScaledVector(cur, k === o.j ? 1 : 0.8); } }
        u.copy(b).sub(a); const L = u.length(), mx = o.d * 1.15, mn = o.d * 0.6; if (L > mx || (L < mn && L > 1e-5)) { u.multiplyScalar((L - (L > mx ? mx : mn)) / L / 2); a.add(u); b.sub(u); }      // 相邻两条：不会扯开，也不会叠在一起
      }
    }
    for (const c of skirt) for (let j = 2; j <= c.n; j++) push(c.p[j], c.caps, c.room[j], 0.012 * K);
  }
  // 剑鞘：挂在骨盆上，被裙子轻轻顶开、鞘尖不插进地板
  const aM = new THREE.Matrix4(), aI = new THREE.Matrix4(), aP = V(), aQ = Q(), aS = V(), aT = V(), aU = V(), left = skirt.filter((c) => c.p0[2].x > 0.02), aB = new THREE.Matrix4(); let out = 0, slide = 0, dip = 0, wantDip = 0, SP = null, SW = null;
  function hangSword(dt, still) {
    const S = H.arms, LEN = 0.947; if (!S || !H.armsD) return; aM.multiplyMatrices(M.Pelvis, H.armsD); aI.copy(aM).invert(); let need = 0;
    if (!seated) for (const c of left) for (let j = 1; j < c.n; j++) for (let k = 0; k < 4; k++) { aT.copy(c.p[j]).lerp(c.p[j + 1], k / 4).applyMatrix4(aI); const s = -aT.y; if (s < 0.10 || s > LEN || Math.abs(aT.x) > 0.075) continue; need = Math.max(need, Math.atan2(aT.z + 0.026, s)); }
    need = Math.min(need, 0.6); out = still ? need : out + (need - out) * (1 - Math.exp(-dt * (need > out ? 22 : 6)));
    aM.decompose(aP, aQ, aS); aQ.multiply(q.setFromAxisAngle(aT.set(1, 0, 0), -out)); aU.set(0, -1, 0).applyQuaternion(aQ);      // aU＝鞘尖指哪
    const low = seated ? 0.075 : 0.03, e = Math.asin(THREE.MathUtils.clamp(-aU.y, -1, 1)), top = Math.asin(THREE.MathUtils.clamp((aP.y - low) / LEN, -0.2, 1)); if (e > top) { aT.set(0, 1, 0).cross(aU).normalize(); aQ.premultiply(q.setFromAxisAngle(aT, -(e - top))); }
    const ease = still ? 1 : 1 - Math.exp(-dt * 7); slide += ((seated ? 0.17 : 0) - slide) * ease; dip += (wantDip - dip) * ease; if (slide > 0.001) { aU.set(0, -1, 0).applyQuaternion(aQ); aP.addScaledVector(aU, slide); aP.x += slide * 0.10; }      // 坐下：剑往后滑，护手才不会顶到手腕和大腿
    if (dip > 0.001) { aU.set(0, -1, 0).applyQuaternion(aQ); aT.set(0, 1, 0).cross(aU).normalize(); aQ.premultiply(q.setFromAxisAngle(aT, -dip)); }      // 手臂横过来的姿势：剑柄让低一点
    aM.compose(aP, aQ, aS); aI.multiplyMatrices(inv, B.Pelvis.bone.matrixWorld).invert().multiply(aM).decompose(S.position, S.quaternion, S.scale);
    // 皮带：每个点在「腰带上的位置」和「剑鞘上的位置」之间，照它跟着剑鞘几成来放
    const st = H.strap; if (st) { const g = st.geometry, a = g.attributes.position, w = g.attributes.uv; if (!SP) { SP = new Float32Array(a.count * 3); SW = new Float32Array(a.count).fill(1); if (w) { let mx = 1e-6; for (let i = 0; i < a.count; i++) mx = Math.max(mx, w.getX(i)); for (let i = 0; i < a.count; i++) SW[i] = w.getX(i) / mx; } /* 压缩时比例被缩小过 */ for (let i = 0; i < a.count; i++) { SP[i * 3] = a.getX(i); SP[i * 3 + 1] = a.getY(i); SP[i * 3 + 2] = a.getZ(i); } if (!(a.array instanceof Float32Array)) g.setAttribute('position', new THREE.BufferAttribute(SP.slice(), 3)); }
      aB.copy(aM).invert().multiply(M.Pelvis).multiply(H.armsD); const p = g.attributes.position; for (let i = 0; i < p.count; i++) { aT.set(SP[i * 3], SP[i * 3 + 1], SP[i * 3 + 2]); aU.copy(aT).applyMatrix4(aB).lerp(aT, SW[i]); p.setXYZ(i, aU.x, aU.y, aU.z); } p.needsUpdate = true; }
  }
  return {
    // dt＝这一格几秒；still＝直接摆到定位（切换姿势、检查用）；wind＝0～1
    step(dt = 1 / 60, still = false, wind = 0) {
      h.updateMatrixWorld(true); inv.copy(h.matrixWorld).invert(); clock += dt;
      for (const b in m0inv) { const w = m.multiplyMatrices(inv, B[b].bone.matrixWorld); capPos(b).setFromMatrixPosition(w); (M[b] = M[b] || new THREE.Matrix4()).multiplyMatrices(w, m0inv[b]); (cq[b] = cq[b] || Q()).setFromRotationMatrix(M[b]); }
      // 人自己移动、转身：上一格的位置换到现在的角色座标里，才会往后飘
      if (!fresh && !still) { step.multiplyMatrices(inv, last); const e = step.elements; if (Math.hypot(e[12], e[13], e[14]) > 0.6) fresh = true; else for (const c of C) for (let j = 1; j <= c.n; j++) { c.p[j].applyMatrix4(step); } } last.copy(h.matrixWorld);
      for (const c of C) {
        const hang = HANG[c.kind]; for (let j = 0; j <= c.n; j++) {
          const T = c.tar[j].set(0, 0, 0), W = c.w[j]; for (const [b, w] of W) T.addScaledVector(t.copy(c.p0[j]).applyMatrix4(M[b]), w);
          q.set(0, 0, 0, 0); for (const [b, w] of W) { const z = cq[b], s = q.x * z.x + q.y * z.y + q.z * z.z + q.w * z.w < 0 ? -w : w; q.x += z.x * s; q.y += z.y * s; q.z += z.z * s; q.w += z.w * s; } c.rot[j].copy(q).normalize();
        }
        // 头低下来，头发还是往地上垂
        if (hang) { const raw = c.raw || (c.raw = c.p0.map(V)); for (let j = 0; j <= c.n; j++) raw[j].copy(c.tar[j]); for (let j = 1; j <= c.n; j++) { u.copy(raw[j]).sub(raw[j - 1]).normalize().lerp(c.dir0[j - 1], hang).normalize(); c.tar[j].copy(c.tar[j - 1]).addScaledVector(u, c.len[j - 1]); } }
      }
      if (still || fresh) { solve(0.016, 1, 0); for (let i = 0; i < 10; i++) solve(0.016, 2, 0); fresh = false; }
      else if (dt > 0) { const n = Math.min(3, Math.max(1, Math.round(dt * 60))); for (let i = 0; i < n; i++) solve(Math.min(dt, 0.05) / n, 0, wind); }
      lk = laid ? (still ? 1 : Math.min(1, lk + dt * 3.2)) : 0; const le = lk * lk * (3 - 2 * lk); if (H.fold) H.fold.value = 0.30 + 0.70 * le;   // 褶子：站着浅、铺在地上深
      if (laid) for (const [i, c] of skirt.entries()) for (let j = 0; j <= c.n; j++) { c.p[j].copy(c.tar[j]); if (lay && j) c.p[j].lerp(lay[i][j - 1], le); if (c.p[j].y < 0.012 * K) c.p[j].y = 0.012 * K; c.v[j].set(0, 0, 0); }      // 已经铺好的：照旧骨头的位置放，不躲腿、不管长短
      // 换成骨头的转法
      for (const c of C) { const free = laid && c.kind === 'skirt'; m.multiplyMatrices(inv, B[c.root].bone.matrixWorld); q2.setFromRotationMatrix(PM.extractRotation(m)); /* 人是缩小过的，要先拿掉大小再算转法，不然每一节都会短一点 */ for (let i = 0; i < c.n; i++) {
        const b = B[c.bones[i]]; u.copy(c.dir0[i]).applyQuaternion(c.rot[i]); t.copy(c.p[i + 1]).sub(c.p[i]).normalize(); dq.setFromUnitVectors(u, t).multiply(c.rot[i]).multiply(b.w); b.bone.quaternion.copy(q2.invert()).multiply(dq); if (free) b.bone.position.copy(t.copy(c.p[i]).applyMatrix4(PM.copy(m).invert())); else if (c.free) b.bone.position.copy(c.bp[i]); if (free) m.compose(c.p[i], dq, c.sc); q2.copy(dq); } c.free = free; }
      hangSword(dt, still || fresh);
      // 手指第二、三节跟着旧的 Tips；前臂扭转跟着手
      for (const s of ['L', 'R']) { const T = B['Tips' + s]; if (!T || !B['Index' + s + '1']) continue;
        const F = B['ForeTwist' + s], hd = B['Hand' + s], fo = B['Forearm' + s]; if (F) { q.copy(hd.w).multiply(hd.rest.clone().invert()).multiply(hd.bone.quaternion).multiply(hd.wInv); const ax = hd.ax || (hd.ax = pos0('Hand' + s).sub(pos0('Forearm' + s)).normalize()), tw = 2 * Math.atan2(q.x * ax.x + q.y * ax.y + q.z * ax.z, q.w), a = Math.atan2(Math.sin(tw), Math.cos(tw)) * 0.55; F.bone.quaternion.copy(F.rest).multiply(F.wInv).multiply(q2.setFromAxisAngle(ax, a)).multiply(F.w); }
        if (!H.fingers) for (const f of ['Index', 'Middle', 'Ring', 'Pinky']) { const R = q.copy(T.w).multiply(T.rest.clone().invert()).multiply(T.bone.quaternion).multiply(T.wInv); for (const j of [2, 3]) { const b = B[f + s + j]; b.bone.quaternion.copy(b.rest).multiply(b.wInv).multiply(j === 2 ? R : q2.identity().slerp(R, 0.55)).multiply(b.w); } } }
    },
    reset() { fresh = true; }, chains: C, get now() { return { last, clock, out, slide, dip }; },
    // 换成另一份模型时接着飘：每一节现在在哪、多快，整份抄过来（两份用的是同一套骨链）
    take(o) { o.chains.forEach((c, i) => { for (let j = 0; j <= c.n; j++) { C[i].p[j].copy(c.p[j]); C[i].v[j].copy(c.v[j]); } }); const n = o.now; last.copy(n.last); clock = n.clock; out = n.out; slide = n.slide; dip = n.dip; fresh = false; }, set laid(v) { laid = v; }, set lay(v) { lay = v; }, set seated(v) { seated = v; }, set dip(v) { wantDip = v; }, get out() { return out; },   // lay＝十条裙子每一节直接指定放哪（左前 → 后面 → 右前）
      // laid＝裙摆已经由姿势铺好（抱膝），不要再躲腿
    // 检查用：现在有几个关节还在腿里（毫米）
    poke() { let w = 0; for (const c of skirt) for (let j = 2; j <= c.n; j++) c.caps.forEach(([a, b, r0, r1], i) => { const o = {}, d = segDist(c.p[j], A[a], A[b], o); w = Math.max(w, Math.min((r0 + (r1 - r0) * o.t) * K, c.room[j][i]) - d); }); return w * 1000; },
  };
}
