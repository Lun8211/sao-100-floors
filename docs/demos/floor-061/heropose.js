// heropose.js — 拍照模式的人物姿势（2026-12-25）
//   人物模型只有骨架、没有动作，走路站立都是 hero.js 用程式摆的。这里多摆几种拍照用的姿势：
//   · 手和脚用「要放到哪里」来写（手腕放在腰上、脚踩在地上），手肘、膝盖怎么弯是算出来的，所以三个高矮不同的人都对得上
//   · 座标是角色自己的：脚底正中间＝(0, 0, 0)、+Z＝正面、+X＝他的左手边、单位米；换姿势 0.35 秒内慢慢变过去
//   · 头会看着镜头（转不过去的角度就停在最边上）、会眨眼、会微笑（模型自带的两种表情）
import * as THREE from 'three';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), Qn = () => new THREE.Quaternion(), clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const AX = V(1, 0, 0), AY = V(0, 1, 0), AZ = V(0, 0, 1);
const rot = (x, y, z) => Qn().setFromAxisAngle(AY, y).multiply(Qn().setFromAxisAngle(AX, x)).multiply(Qn().setFromAxisAngle(AZ, z));   // 先歪（Z）、再低头（X）、再转身（Y）

export function buildRig(H) {
  const B = H.B, p0 = {}, par = {}, ri = {}, off = V(), pel = B.Pelvis && B.Pelvis.bone, pel0 = pel && pel.position.clone(), k0 = H.holder.children[0].scale.y || 1;
  for (const n in B) { p0[n] = V().setFromMatrixPosition(B[n].m0); ri[n] = B[n].rest.clone().invert(); const q = B[n].bone.parent; par[n] = q && B[q.name] ? q.name : null; }
  if (pel0) pel0.y = H.pelvisY;
  const R = (n) => Qn().copy(B[n].w).multiply(ri[n]).multiply(B[n].bone.quaternion).multiply(B[n].wInv);   // 这根骨头自己转了多少（站直＝没转）
  const set = (n, q) => { const b = B[n]; if (b) b.bone.quaternion.copy(b.rest).multiply(b.wInv).multiply(q).multiply(b.w); };
  const D = (n) => (n && B[n] ? D(par[n]).multiply(R(n)) : Qn());   // 从根一路转下来一共转了多少
  const P = (n) => { const a = par[n]; if (!a) return p0[n].clone(); const v = p0[n].clone().sub(p0[a]).applyQuaternion(D(a)).add(P(a)); return n === 'Pelvis' ? v.add(off) : v; };   // 现在在哪里
  // 让 n 指到 to 的那一节朝 dir
  const aim = (n, to, dir) => set(n, Qn().setFromUnitVectors(p0[to].clone().sub(p0[n]).normalize(), dir.clone().normalize().applyQuaternion(D(par[n]).invert())));
  // 坐在地上时的衣摆：k 那一片（Back／Side／Front）每一节先从腰往下落、碰到地就贴着地往 (x, z) 那边铺开。h＝骨头离地多高（布有厚度）、h1＝第一节的末端（底下压着脚就要高一点）
  function drape(k, s, x, z, h = 0.03, h1 = h, lo = 0) {   // lo＜0：第一节可以往上翘（被大腿顶起来）
    const L = [1, 2, 3].map((i) => k + i + s).filter((n) => B[n]), u = V(x, 0, z).normalize(); let rest = AY;
    L.forEach((n, i) => { const to = L[i + 1], len = to ? p0[to].distanceTo(p0[n]) : 0.26, q = clamp((P(n).y - (i ? h : h1)) / len, i ? 0 : lo, 0.94); if (to) rest = p0[to].clone().sub(p0[n]).normalize(); set(n, Qn().setFromUnitVectors(rest, V(u.x * Math.sqrt(1 - q * q), -q, u.z * Math.sqrt(1 - q * q)).applyQuaternion(D(par[n]).invert()))); });
  }
  // 两节的手（脚）：末端放到 T，中间那个关节往 pole 那边弯
  function reach(up, lo, end, T, pole) {
    const S = P(up), l1 = p0[lo].distanceTo(p0[up]), l2 = p0[end].distanceTo(p0[lo]), d = T.clone().sub(S), L = clamp(d.length(), Math.abs(l1 - l2) + 0.01, (l1 + l2) * 0.998), u = d.normalize();
    const a = (l1 * l1 + L * L - l2 * l2) / (2 * L), h = Math.sqrt(Math.max(0, l1 * l1 - a * a)), k = pole.clone().addScaledVector(u, -pole.dot(u)).normalize(), E = S.clone().addScaledVector(u, a).addScaledVector(k, h);
    aim(up, lo, E.clone().sub(S)); aim(lo, end, S.addScaledVector(u, L).sub(E));
  }
  const basis = (f, n) => { const a = f.clone().normalize(), b = n.clone().addScaledVector(a, -n.dot(a)).normalize(); return Qn().setFromRotationMatrix(new THREE.Matrix4().makeBasis(a, b, V().crossVectors(a, b))); };
  const HD = {}; for (const s of ['L', 'R']) if (B['Hand' + s]) { const f = p0['Fingers' + s].clone().sub(p0['Hand' + s]).normalize(), t = p0['Thumb' + s].clone().sub(p0['Hand' + s]), n = s === 'L' ? V().crossVectors(f, t) : V().crossVectors(t, f); HD[s] = { f, n: n.normalize(), inv: basis(f, n).invert() }; HD[s].c = V().crossVectors(HD[s].f, HD[s].n).normalize(); }
  // 手掌：手指朝 F、手心朝 N；手腕要扭的那一份分六成给前臂（不然袖口会拧成麻花）。curl＝手指弯几成
  function hand(s, F, N, curl = 0.2, thumb = 0.2) {
    const h = 'Hand' + s, lo = 'Forearm' + s, I = HD[s]; if (!I) return; const want = basis(F, N).multiply(I.inv), ax = p0[h].clone().sub(p0[lo]).normalize();
    const loc = D(lo).invert().multiply(want), tw = 2 * Math.atan2(V(loc.x, loc.y, loc.z).dot(ax), loc.w), t = Math.atan2(Math.sin(tw), Math.cos(tw)) * 0.6;
    set(lo, R(lo).multiply(Qn().setFromAxisAngle(ax, t))); set(h, D(lo).invert().multiply(want)); fingersFine(s, curl, thumb);
  }
  function fingers(s, curl, thumb = curl) { const I = HD[s]; if (!I) return; set('Fingers' + s, Qn().setFromAxisAngle(I.c, curl * 1.45)); set('Tips' + s, Qn().setFromAxisAngle(I.c, curl * 1.6)); set('Thumb' + s, Qn().setFromAxisAngle(I.f, (s === 'L' ? 1 : -1) * thumb * 0.7).multiply(Qn().setFromAxisAngle(I.c, thumb * 0.5))); }
  const FN = ['Index', 'Middle', 'Ring', 'Pinky'], fine = !!B.IndexL1, base = fingers; let spread = 0.5;
  function fingersFine(s, curl, thumb = curl, each = null) {   // each＝四根各自弯几成（不给就自动错开一点）
    if (!fine) return base(s, curl, thumb); const I = HD[s], g = s === 'L' ? 1 : -1; if (!I) return; H.fingers = true; set('Fingers' + s, Qn()); set('Tips' + s, Qn());
    FN.forEach((f, i) => { const k = each ? each[i] : curl * (0.86 + 0.09 * i), open = (1.5 - i) * 0.075 * spread * (1 - Math.min(1, k * 1.3)); set(f + s + '1', Qn().setFromAxisAngle(I.n, g * open).multiply(Qn().setFromAxisAngle(I.c, k * 1.42))); set(f + s + '2', Qn().setFromAxisAngle(I.c, k * 1.62)); set(f + s + '3', Qn().setFromAxisAngle(I.c, k * 1.02)); });
    set('Thumb' + s, Qn().setFromAxisAngle(I.f, g * thumb * 0.7).multiply(Qn().setFromAxisAngle(I.c, thumb * 0.5))); set('Thumb2' + s, Qn().setFromAxisAngle(I.c, thumb * 0.7));
  }
  const arm = (s, T, pole) => reach('Arm' + s, 'Forearm' + s, 'Hand' + s, T, pole);
  // 脚：踩在 T（脚踝的位置）、脚尖往外 yaw、脚跟抬起 pit
  const leg = (s, T, yaw = 0, pit = 0, pole = V(s === 'L' ? 0.12 : -0.12, 0, 1)) => { reach('Thigh' + s, 'Calf' + s, 'Foot' + s, T, pole); set('Foot' + s, D('Calf' + s).invert().multiply(rot(pit, yaw, 0))); };
  const bend = (n, x, y, z) => { if (B[n]) set(n, rot(x, y, z)); }, add = (n, x, y, z) => { if (B[n]) set(n, rot(x, y, z).multiply(R(n))); };
  const names = Object.keys(B);
  let face = null; const faces = []; H.holder.traverse((n) => { if (n.isMesh && n.morphTargetDictionary && n.morphTargetDictionary.Smile !== undefined) { faces.push(n); if (!face || /^(body|base)$/.test(n.userData.kind || '')) face = n; } });
  let cloth = face; H.holder.traverse((n) => { if (n.isSkinnedMesh && n.userData.kind === 'body') cloth = n; });   // 外套在哪一块
  const mood = (k, v) => { for (const f of faces) { const i = f.morphTargetDictionary[k]; if (i !== undefined) f.morphTargetInfluences[i] = v; } }, MOODS = faces.length ? Object.keys(faces[0].morphTargetDictionary).filter((k) => k !== 'Smile' && k !== 'Blink') : [];
  // 外套的里布画不画：抱膝时外套摊平压在地上，里外两层布只隔几毫米，里布会从面布底下一格一格冒出来（像小黑点）；那层里布本来就压在下面看不到，所以那个姿势不画它
  let ixAll = null, ixOut = null;
  function lining(on) {
    const g = cloth && cloth.isSkinnedMesh && cloth.geometry; if (!g || !g.index || (!ixAll && on)) return;
    if (!ixAll) {
      const I = g.index, p = g.attributes.position, nm = g.attributes.normal, si = g.attributes.skinIndex, sw = g.attributes.skinWeight, bs = cloth.skeleton.bones, v = V(), n = V(), keep = [], coat = [];
      for (let i = 0; i < p.count; i++) { let b = 0, w = -1; for (let j = 0; j < 4; j++) { const x = sw.getComponent(i, j); if (x > w) { w = x; b = si.getComponent(i, j); } } coat.push(/^(Front|Side|Back|Skirt)[0-9]/.test(bs[b].name)); }
      for (let t = 0; t < I.count; t += 3) {   // 里布＝衣摆上、站直时朝着身体的面
        let cx = 0, cz = 0, d = 0, c = true; for (let j = 0; j < 3; j++) { const k = I.getX(t + j); v.fromBufferAttribute(p, k); n.fromBufferAttribute(nm, k); cx += v.x; cz += v.z; d += n.x * v.x + n.z * v.z; c = c && coat[k]; }
        if (!(c && d < -0.05 * Math.hypot(cx, cz))) keep.push(I.getX(t), I.getX(t + 1), I.getX(t + 2));
      }
      ixAll = I; ixOut = new THREE.BufferAttribute(new I.array.constructor(keep), 1);
    }
    const w = on ? ixAll : ixOut; if (g.index !== w) g.setIndex(w);
  }
  return {
    H, B, p0, off, D, P, R, set, aim, drape, reach, hand, fingers: fingersFine, fine, mood, MOODS, arm, leg, bend, add, lining, face, names,
    zero() { off.set(0, 0, 0); for (const n of names) B[n].bone.quaternion.copy(B[n].rest); },
    seat() { if (pel) pel.position.set(pel0.x + off.x / k0, pel0.y + off.y / k0, pel0.z + off.z / k0); },   // 骨盆挪过去（模型缩放过，要除回来）
    snap: () => ({ q: names.map((n) => B[n].bone.quaternion.clone()), o: off.clone() }),
    mix(a, e) { names.forEach((n, i) => { const q = B[n].bone.quaternion, t = q.clone(); q.copy(a.q[i]).slerp(t, e); }); off.lerpVectors(a.o, off.clone(), e); },
    smile(v) { mood('Smile', v); }, blink(v) { mood('Blink', v); },
  };
}

// ───────── 姿势 ─────────
//   r＝上面那副骨架；o＝{ t: 秒, cam: 镜头在哪（角色座标）, run: 走路跑步那两种用 hero.js 的 animate }
const S1 = { L: 1, R: -1 };
// 站着：重心放在他的左脚，右脚放松往外踩；肩膀跟屁股反着歪一点，看起来才不像木头人
function stand(r, o, k = 1, foot = 1) {
  const p = r.p0, br = Math.sin(o.t * 1.6), sw = Math.sin(o.t * 0.7); r.off.set(0.026 * k + 0.004 * sw, -0.008 * k, 0);
  r.bend('Pelvis', 0, 0.06 * k, 0.05 * k); r.bend('Spine', 0.015, -0.05 * k, -0.075 * k + 0.004 * sw); r.bend('Chest', -0.01 + 0.012 * br, -0.03 * k, -0.018 * k); r.bend('Neck', 0.03, 0.02 * k, 0.03 * k);
  if (foot) { r.leg('L', p.FootL.clone().add(V(0.0, 0, -0.01)), 0.12); r.leg('R', p.FootR.clone().add(V(-0.045 * k, 0, 0.075 * k)), -0.38 * k - 0.08); }
  for (const s of ['L', 'R']) rest(r, o, s);
}
// 手自然垂着
function rest(r, o, s) { const g = S1[s], sh = r.P('Arm' + s), L = r.p0['Arm' + s].y - r.p0['Hand' + s].y; r.arm(s, V(sh.x + g * 0.085, sh.y - L * 1.045, sh.z + 0.05 + 0.006 * Math.sin(o.t * 1.6)), V(g * 0.35, 0, -1)); r.hand(s, V(-g * 0.02, -1, 0.16), V(-g, 0, -0.12), 0.24, 0.2); }
// 手叉腰
function onHip(r, s) {
  if (r.fine && s === 'L') return onHilt(r);
  if (r.fine) { const c = r.P('Pelvis'), D = r.D('Pelvis'), at = (x, y, z) => V(x, y, z).applyQuaternion(D).add(c); r.arm('R', at(-0.150, 0.105, 0.012), V(-1, -0.05, -0.42)); r.hand('R', V(0.42, -0.50, 0.75).applyQuaternion(D), V(0.86, 0.05, -0.42).applyQuaternion(D), 0.30, 0.05); return; }
  const g = S1[s], hip = r.P('Side1' + s), w = Math.abs(r.p0.ThighL.x); r.arm(s, V(hip.x + g * (w * 0.55 + 0.025), hip.y + 0.045, hip.z + 0.045), V(g, -0.05, -0.45)); r.hand(s, V(-g * 0.55, -0.55, 0.6), V(-g * 0.75, 0.05, -0.65), 0.35, 0.1); }

// 左手搭在剑柄上（剑挂在左腰，位置照 hero.js 的 ARMS.yuuki）
const HILT = V(0.122, 0.953, 0.166);
function onHilt(r) {
  const b = r.p0.Pelvis, D = r.D('Pelvis'), at = HILT.clone().sub(b).applyQuaternion(D).add(r.P('Pelvis')), T = (x, y, z) => V(x, y, z).applyQuaternion(D);
  r.arm('L', at.clone().add(T(0.056, 0.012, -0.050)), V(1, 0.0, -0.7)); r.hand('L', T(-0.66, -0.10, 0.74), T(-0.42, -0.90, 0.02), 0.62, 0.30);
}
// 头转好以后才摆的：手要碰到脸
const POST = {
  think(r) {   // 食指和拇指托着下巴，左手托着右手肘
    if (!r.fine) return; const q = r.D('Head'), T = (x, y, z) => V(x, y, z).applyQuaternion(q), chin = T(0, 0.006, 0.082).add(r.P('Head')), w = chin.clone().add(V(-0.030, -0.088, 0.012));
    r.arm('R', w, V(-0.42, -1, 0.25)); r.hand('R', chin.clone().sub(w).add(V(0.012, 0.012, 0.006)), V(0.35, 0.12, -1), 0.60, 0.05); r.fingers('R', 0.6, 0.1, [0.42, 0.72, 0.80, 0.86]);
    const e = r.P('ForearmR'); r.arm('L', e.clone().add(V(0.085, -0.040, 0.004)), V(0.9, -0.75, -0.1)); r.hand('L', V(-1, 0.10, 0.02), V(-0.1, 0.92, -0.35), 0.28, 0.15);
  },
  far(r) {   // 手掌平平地遮在眉毛上面
    if (!r.fine) return; const q = r.D('Head'), T = (x, y, z) => V(x, y, z).applyQuaternion(q), at = T(-0.118, 0.142, 0.108).add(r.P('Head')); r.arm('R', at, V(-1, -0.30, 0.05)); r.hand('R', T(0.93, 0.06, 0.20), T(0.05, -0.93, -0.32), 0.05, 0.10);
  },
};
// 跪坐：两腿并拢折在身下、手放在腿上、裙摆往四周铺开盖好（女生坐下用这个：屈膝正对镜头会走光）
function kneel(r, o) {
  const p = r.p0, br = Math.sin(o.t * 1.6), k = r.H.who.h / 1.6; r.off.set(0, 0.205 * k - p.ThighL.y, -0.15); r.bend('Pelvis', 0.03, 0, 0); r.bend('Spine', 0.05, 0, 0); r.bend('Chest', 0.02 + 0.012 * br, 0, 0); r.bend('Neck', 0.03, 0, 0);
  // 膝盖刚好碰地（离地＝小腿的粗细），脚踝往后折；大腿小腿多长各人不同，所以是量出来的
  for (const s of ['L', 'R']) { const g = S1[s], hip = r.P('Thigh' + s), l1 = p['Thigh' + s].distanceTo(p['Calf' + s]), l2 = p['Calf' + s].distanceTo(p['Foot' + s]), kn = V(g * 0.0225 * r.H.who.h, 0.06 * k, 0); kn.z = hip.z + Math.sqrt(l1 * l1 - (hip.y - kn.y) ** 2 - (hip.x - kn.x) ** 2); r.leg(s, V(g * 0.025 * r.H.who.h, 0.075 * k, kn.z - Math.sqrt(l2 * l2 - (0.015 * k) ** 2)), g * 0.06, 3.0, kn.sub(hip)); }
  for (const s of ['L', 'R']) { const g = S1[s], a = r.P('Thigh' + s), b = r.P('Calf' + s), d = b.clone().sub(a).normalize(), w = a.clone().lerp(b, 0.42).add(V(g * 0.012, 0.1 * k, 0)); r.arm(s, w, V(g, -0.35, -0.5)); r.hand(s, d.clone().add(V(-g * 0.42, 0, 0)), V(0, -1, -0.3), 0.14, 0.12); }
  for (const s of ['L', 'R']) { const g = S1[s]; r.drape('Back', s, g * 0.2, -1, 0.03, 0.135 * k); r.drape('Side', s, g, -0.25, 0.03, 0.05); r.drape('Front', s, g * 0.75, 1); }
}

// 桐人的「坐下」：左脚踩地、手搭在膝盖上，右腿往前伸，右手往后撑着地，上身往后靠一点
function lounge(r, o) {
  const p = r.p0, br = Math.sin(o.t * 1.6); r.off.set(0, -(p.Pelvis.y - 0.115), -0.06); r.bend('Pelvis', -0.26, 0, 0); r.bend('Spine', -0.1, 0.04, 0.02); r.bend('Chest', 0.02 + 0.012 * br, 0.06, 0.02); r.bend('Neck', 0.2, -0.04, 0);
  const l1 = p.ThighL.distanceTo(p.CalfL), l2 = p.CalfL.distanceTo(p.FootL), hl = r.P('ThighL'), hr = r.P('ThighR'), y = 0.1, len = (l1 + l2) * 0.955;
  r.leg('L', V(0.115, p.FootL.y, hl.z + 0.4), 0.14, 0, V(0.14, 1, 0.3)); r.leg('R', V(-0.2, y, hr.z + Math.sqrt(len * len - (hr.y - y) ** 2 - 0.01)), -0.3, -1.05, V(-0.35, 1, 0));
  const kn = r.P('CalfL'); r.arm('L', kn.clone().add(V(-0.015, 0.0, 0.15)), V(1, 0.1, -0.2)); r.hand('L', V(-0.12, -0.8, 0.5), V(-0.1, -0.5, -0.85), 0.3, 0.15);
  const sh = r.P('ArmR'); r.arm('R', V(sh.x - 0.1, 0.075, sh.z - 0.16), V(-0.5, 0, -1)); r.hand('R', V(-0.5, -0.12, -0.85), V(0.05, -1, 0.1), 0.06, 0.3);
  for (const s of ['L', 'R']) { const g = S1[s]; r.drape('Back', s, g * 0.2, -1); r.drape('Side', s, g, -0.6); r.drape('Front', s, g, 0.5); }
}

const DO = {
  stand: (r, o) => stand(r, o),
  hips(r, o) { stand(r, o, 1.25); onHip(r, 'R'); r.add('Chest', 0, 0.04, 0); },
  both(r, o) { stand(r, o, 0.35); const p = r.p0; r.leg('L', p.FootL.clone().add(V(0.05, 0, 0.0)), 0.3); r.leg('R', p.FootR.clone().add(V(-0.05, 0, 0.0)), -0.3); onHip(r, 'L'); onHip(r, 'R'); r.add('Chest', -0.06, 0, 0); },
  back(r, o) {   // 背着手，身体往前探一点
    stand(r, o, 0.7); r.add('Spine', 0.11, 0, 0.02); r.add('Neck', -0.05, 0, 0.07); const c = r.P('Pelvis'), z = r.p0.Back1L.z - 0.075;
    for (const s of ['L', 'R']) { const g = S1[s]; r.arm(s, V(g * 0.045, c.y + 0.045 + (g > 0 ? 0.03 : 0), z - (g > 0 ? 0.03 : 0)), V(g, -0.1, -0.55)); r.hand(s, V(-g * 0.9, -0.35, 0), V(0, 0.1, g > 0 ? 1 : -1), 0.35, 0.1); }
  },
  cross(r, o) {   // 抱胸
    stand(r, o, 1.1); const c = r.P('Chest'), q = Math.abs(r.p0.ArmL.x), f = r.p0.Chest.z + 0.17;
    if (r.fine) {   // 右手塞在左手臂下面，左手搭在右手臂上
      const y = c.y - 0.004; r.arm('R', V(q * 0.50, y - 0.016, f - 0.030), V(-0.75, -0.95, 0.12)); r.hand('R', V(0.92, 0.30, -0.42), V(-0.30, 0.10, -1), 0.16, 0.05);
      const a = r.P('ArmR'), b = r.P('ForearmR'), on = a.clone().lerp(b, 0.70).add(V(0.004, 0.004, 0.046)); r.arm('L', on.clone().add(V(0.074, 0.000, 0.022)), V(0.78, -0.95, 0.15)); r.hand('L', V(-0.96, 0.20, -0.26), V(0.28, 0.12, -1), 0.24, 0.05); return;
    }
    r.arm('R', V(q * 0.72, c.y - 0.005, f), V(-0.8, -0.75, 0.25)); r.hand('R', V(0.85, 0.25, -0.35), V(-0.25, 0.1, -1), 0.25, 0.1);
    r.arm('L', V(-q * 0.66, c.y + 0.035, f + 0.05), V(0.8, -0.75, 0.25)); r.hand('L', V(-0.85, 0.28, -0.4), V(0.3, 0.1, -1), 0.3, 0.1);
  },
  think(r, o) {   // 托着下巴想事情
    stand(r, o, 1.1); const c = r.P('Chest'), hd = r.P('Head'), q = Math.abs(r.p0.ArmL.x), f = r.p0.Chest.z + 0.165;
    r.arm('L', V(-q * 0.35, c.y - 0.075, f), V(0.8, -0.8, 0.1)); r.hand('L', V(-0.95, 0.1, -0.15), V(0.1, 0.2, -1), 0.4, 0.1);
    r.arm('R', V(-0.045, hd.y - 0.055, hd.z + 0.15), V(-0.35, -1, 0.35)); r.hand('R', V(0.35, 0.75, -0.35), V(0.2, 0.25, -1), 0.75, 0.1); r.add('Neck', 0.05, 0, 0.05);
  },
  wave(r, o) {   // 挥手
    stand(r, o); const hd = r.P('Head'), q = Math.abs(r.p0.ArmR.x), w = Math.sin(o.t * 7.5), a = w * 0.05; r.add('Chest', 0, 0, 0.05);
    r.arm('R', V(-q - 0.17 + a, hd.y + 0.1 - Math.abs(w) * 0.008, 0.13), V(-0.75, -1, -0.1)); r.hand('R', V(0.12 + w * 0.42, 1, 0.05), V(0.05, 0, 1), 0.06, 0.02);
  },
  far(r, o) {   // 手遮着眉毛看远方，另一只手叉腰
    stand(r, o, 1.1); const hd = r.P('Head'), y = hd.y + 0.155 * (r.H.who.h / 1.72); r.arm('R', V(-0.135, y, hd.z + 0.13), V(-1, -0.25, 0.1)); r.hand('R', V(0.97, 0.16, 0.1), V(0.12, -0.85, -0.5), 0.1, 0.1); onHip(r, 'L'); r.add('Neck', -0.05, 0, 0);
  },
  sky(r, o) { stand(r, o, 0.8); r.add('Spine', -0.07, 0, 0); r.add('Chest', -0.08, 0, 0); r.add('Neck', -0.22, 0, 0); r.bend('Head', -0.32, 0.05, 0.03); },   // 抬头看天
  give(r, o) {   // 把手伸给你（朝镜头的方向）
    stand(r, o, 0.9); const sh = r.P('ArmR'), c = o.cam ? o.cam.clone() : V(0, 1.4, 3), d = c.sub(sh); d.y = clamp(d.y / (d.length() || 1), -0.35, 0.3); const yaw = clamp(Math.atan2(d.x, d.z), -1.25, 0.75), L = r.p0.HandR.distanceTo(r.p0.ForearmR) + r.p0.ForearmR.distanceTo(r.p0.ArmR);
    const u = V(Math.sin(yaw), clamp(d.y - 0.12, -0.45, 0.2), Math.cos(yaw)).normalize(); r.add('Chest', 0.03, 0.1, 0); r.add('Spine', 0.05, 0.05, 0); r.arm('R', r.P('ArmR').addScaledVector(u, L * 0.9), V(-0.5, -1, 0)); r.hand('R', u.clone().add(V(0.05, 0.06, 0)), V(0.25, 1, 0).addScaledVector(u, -0.1), 0.12, 0.02);
  },
  cheer(r, o) {   // 举手欢呼
    stand(r, o, 0.5); const hd = r.P('Head'), q = Math.abs(r.p0.ArmR.x), b = Math.abs(Math.sin(o.t * 3.2)) * 0.02; r.add('Chest', -0.09, 0, 0.06); r.add('Neck', -0.08, 0, 0);
    r.arm('R', V(-q - 0.075, hd.y + 0.34 + b, 0.04), V(-1, -0.2, 0.25)); r.hand('R', V(0.02, 1, 0.05), V(0.1, 0, 1), 0.95, 0.8); const c = r.P('Chest'); r.arm('L', r.fine ? V(q + 0.085, c.y + 0.045, 0.19) : V(q + 0.06, c.y - 0.02, 0.2), V(0.8, -0.8, -0.5)); r.hand('L', V(-0.2, 0.85, 0.4), V(-0.7, 0.1, -0.6), 0.95, 0.8);
  },
  sit: (r, o) => (r.H.who.id === 'kirito' ? lounge(r, o) : kneel(r, o)),   // 坐在地上：两位女生跪坐，桐人一腿立起来、往后撑着（抱着膝盖的是下面的 hug）
  hug(r, o) {
    if (r.fine && r.H.flow) { SITHUG.hug(r, o); const z = r.P('ThighL').z, G = [], W = HUGLAY; for (let s = 0; s < 10; s++) { const g = s < 5 ? -1 : 1; G.push(W[s < 5 ? s : 9 - s].map(([x, y, f]) => V(g * x, y, z + f))); } r.H.flow.lay = G; return; }
    SITHUG.hug(r, o);
  },
};
// 抱膝时每一条裙子的四个关节：[离中线, 离地, 比大腿根往前]（米）。第一条是前面的花边：先绕到大腿外面，再从膝盖底下收到中间
const HUGLAY = [
  [[0.163, 0.15, 0.045], [0.12, 0.112, 0.065], [0.052, 0.118, 0.09], [0.002, 0.112, 0.105]],
  [[0.178, 0.098, 0.012], [0.196, 0.048, 0.095], [0.2, 0.022, 0.175], [0.215, 0.015, 0.245]],
  [[0.165, 0.078, -0.03], [0.209, 0.024, -0.001], [0.275, 0.015, 0.009], [0.347, 0.015, 0.019]],
  [[0.13, 0.078, -0.125], [0.167, 0.024, -0.134], [0.22, 0.015, -0.167], [0.277, 0.015, -0.203]],
  [[0.05, 0.078, -0.17], [0.067, 0.024, -0.235], [0.088, 0.015, -0.3], [0.11, 0.015, -0.37]],
];
const SITHUG = {
  hug(r, o) {   // 坐在地上抱着膝盖（层主 12-25「加多一个之前的抱膝」）。女生两腿并拢，外套的前摆从腿下面往前盖住
    const p = r.p0, girl = r.H.who.id !== 'kirito', br = Math.sin(o.t * 1.6), hy = p.ThighL.y; r.off.set(0, -(p.Pelvis.y - 0.115), -0.1); r.bend('Pelvis', -0.16, 0, 0); r.bend('Spine', 0.3, 0, 0); r.bend('Chest', 0.2 + 0.012 * br, 0, 0); r.bend('Neck', -0.12, 0, 0);
    const th = hy - p.CalfL.y, ca = p.CalfL.y - p.FootL.y, z = r.P('ThighL').z + Math.sqrt(Math.max(0.01, (th + ca) ** 2 * 0.4)); for (const s of ['L', 'R']) r.leg(s, V(S1[s] * (girl ? 0.043 : 0.075), p.FootL.y, z), S1[s] * (girl ? 0.03 : 0.1), 0, V(S1[s] * (girl ? -0.13 : 0.12), 1, 0.4));
    const kn = r.P('CalfL'); for (const s of ['L', 'R']) { const g = S1[s]; r.arm(s, V(-g * 0.02, kn.y - 0.13 + (g > 0 ? 0.025 : 0), kn.z + 0.105 + (g > 0 ? 0.03 : 0)), V(g, -0.35, 0)); r.hand(s, V(-g * 0.9, -0.15, 0.1), V(0, 0, -1), 0.3, 0.1); }
    for (const s of ['L', 'R']) { const g = S1[s]; if (girl) r.drape('Back', s, g * 0.12, -1, -0.055, -0.02); else r.drape('Back', s, g * 0.2, -1); r.drape('Side', s, g, girl ? 0.5 : -0.6); if (girl) r.drape('Front', s, -g * 0.4, 1, 0.03, 0.128 * r.H.who.h); else r.drape('Front', s, g, 0.5); }
  },
};
export const POSES = [   // [代号, 中文, 英文]
  ['stand', '自然', 'Relaxed'], ['hips', '叉腰', 'Hand on hip'], ['back', '背手', 'Hands behind'], ['cross', '抱胸', 'Arms crossed'],
  ['think', '沉思', 'Thinking'], ['wave', '揮手', 'Wave'], ['give', '伸手', 'Reach out'], ['far', '遠望', 'Look afar'],
  ['sky', '仰望', 'Look up'], ['cheer', '歡呼', 'Cheer'], ['sit', '坐下', 'Sit'], ['hug', '抱膝', 'Hug knees'], ['walk', '走路', 'Walk'], ['run', '奔跑', 'Run'],
];
// 镜头靠近两位女生时最低能到哪（比脚底高几米；L＝水平离人几米）：不能从裙底往上看。桐人不限
//   数字是 tools/posesafe.cjs 算出来的（FLOOR=1 列出每个距离「最后一个还看得到的高度」），这里每个距离都再高一点；四十米外才放开（长镜头从坡下、楼梯下拍也管得到）
//   改了姿势、衣摆或这里，都要再跑一次 posesafe.cjs，末行要是 POSESAFE_OK
export const SEATED = new Set(['sit', 'hug']);
export const camFloor = (who, pose, L) => {
  if (who.id === 'kirito') return -1e9; const k = who.h / 1.6, r = (a, b) => clamp((L - a) / (b - a), 0, 1), far = Math.max(0, L - 40) * 2;
  if (who.id === 'asuna' && (pose === 'walk' || pose === 'run')) return k * 0.95 - far;   // 她的裙子短、腿往前跨：镜头不低过腰
  return (SEATED.has(pose) ? k * (0.55 - 0.23 * r(1, 2) + (pose === 'hug' ? 0.32 * (1 - r(0.8, 1.1)) : 0)) : k * (0.78 - 0.3 * r(1, 3.5)) - Math.max(0, L - 3.5) * 0.08) - far;
};
// 精细版的表情：每个姿势配一点（数字＝几成）
const FACE = { hips: { Smirk: 0.8, BrowUp: 0.3 }, both: { BrowDown: 0.4, Smirk: 0.5 }, cross: { Smirk: 0.6, BrowDown: 0.35 }, think: { Pout: 0.8, BrowUp: 0.5 }, wave: { HappyEyes: 1 }, cheer: { HappyEyes: 1, BrowUp: 0.6 }, far: { Wide: 0.5, BrowUp: 0.4 }, sky: { BrowUp: 0.5 }, sit: { BrowUp: 0.2 }, back: { BrowUp: 0.3 } };
const FREE = new Set(['sky']);   // 这几个自己决定头朝哪，不看镜头

// 每一帧叫一次：摆成 name，慢慢从上一个姿势变过来，再加上看镜头、风、表情
export function buildPoser(H, animate) {
  const r = buildRig(H); let cur = '', from = null, e = 1, ly = 0, lp = 0, nextBlink = 2, bt = -1, smile = 0; const md = {}; let own = null;
  return {
    r, get moving() { return e < 1; },
    apply(name, o) {   // o＝{ t, dt, cam: 镜头（角色座标）或 null, look: 看不看镜头, wind: 0～1, smile: 0～1, eyes: 'auto' 会眨 | 'open' 张着 | 'shut' }；回 true＝还在变
      if (name !== cur) { if (cur) { from = r.snap(); e = 0; } cur = name; r.lining(name !== 'hug'); }
      const was = from; r.zero();
      if (name === 'walk' || name === 'run') { const run = name === 'run'; animate(H, 1, run ? 0.95 : 0.8, o.t, run); r.off.set(0, run ? 0.03 : 0.005, 0); for (const s of ['L', 'R']) r.fingers(s, run ? 0.7 : 0.25); } else (DO[name] || DO.stand)(r, o);
      // 看镜头：脖子、头、胸口各分一份；镜头跑到背后就慢慢转回来
      let wy = 0, wp = 0; if (o.look && o.cam && !FREE.has(name)) { const h = r.P('Head'), d = o.cam.clone().sub(h); d.y -= 0.1; const a = Math.atan2(d.x, d.z), k = 1 - Math.min(1, Math.max(0, (Math.abs(a) - 1.9) / 0.6)); wy = clamp(a, -1.25, 1.25) * k; wp = clamp(Math.atan2(d.y, Math.hypot(d.x, d.z)), -0.55, 0.6) * k; }
      const q = 1 - Math.exp(-(o.dt || 0) * 7); if (o.snap) { ly = wy; lp = wp; } else { ly += (wy - ly) * q; lp += (wp - lp) * q; }
      if (o.look && !FREE.has(name)) { r.add('Chest', 0, ly * 0.12, 0); const g = Qn().copy(r.D('Neck')), f = V(0, 0, 1).applyQuaternion(g), y1 = Math.atan2(f.x, f.z), p1 = Math.asin(clamp(f.y, -1, 1)), dy = ly - y1, dp = lp - p1; r.add('Neck', -dp * 0.35, dy * 0.35, 0); r.add('Head', -dp * 0.6, dy * 0.6, dy * 0.05); }
      if (POST[name]) POST[name](r, o);
      // 风：头发、衣摆往后（顺便往一边）飘
      const w = o.wind || 0, sit = SEATED.has(name) ? 0 : H.who.id === 'kirito' ? 1 : 0.35;   /* 衣摆吹多高：坐着贴地；两位女生只轻轻飘，不会掀开（头发照样飘） */ if (w > 0) { const g = w * (0.8 + 0.2 * Math.sin(o.t * 5.1)), f = Math.sin(o.t * 7.3) * 0.06 * w; for (const s of ['L', 'R']) { r.add('Back1' + s, 0.5 * g * sit, 0, 0.1 * g); r.add('Back2' + s, (0.36 * g + f) * sit, 0, 0.12 * g); r.add('Back3' + s, 0.25 * g * sit, 0, 0); r.add('Side1' + s, 0.24 * g * sit, 0, 0.12 * g); r.add('Side2' + s, 0.2 * g * sit, 0, 0); r.add('Front1' + s, 0.1 * g * sit, 0, 0.06 * g); }
        for (const n of ['ManeC1', 'ManeL1', 'ManeR1']) r.add(n, 0.24 * g, 0, 0.1 * g); for (const n of ['ManeC2', 'ManeL2', 'ManeR2', 'LockL2', 'LockR2']) r.add(n, 0.28 * g + f, 0, 0.14 * g); for (const n of ['ManeC3', 'ManeL3', 'ManeR3', 'LockL3', 'LockR3']) r.add(n, 0.24 * g - f, 0, 0.1 * g); }
      if (was) { if (o.snap) { from = null; e = 1; } else { e = Math.min(1, e + (o.dt || 0) / 0.35); r.mix(was, e * e * (3 - 2 * e)); if (e >= 1) from = null; } }
      r.seat(); if (H.flow) { H.flow.laid = name === 'hug'; H.flow.seated = SEATED.has(name); H.flow.dip = name === 'think' ? 0.24 : name === 'cross' ? 0.08 : 0; H.flow.step(o.dt ?? 0.016, o.snap === true, (o.wind || 0) * (SEATED.has(name) ? 0.35 : 1)); }
      // 表情：微笑慢慢上来；每三四秒眨一次眼
      smile += ((o.smile || 0) - smile) * (o.snap ? 1 : q); r.smile(smile); if (r.MOODS.length) { const F = FACE[name] || {}, k = Math.min(1, (o.smile || 0) * 1.25); for (const m of r.MOODS) { const to = (F[m] || 0) * k; md[m] = o.snap ? to : (md[m] || 0) + (to - (md[m] || 0)) * q; r.mood(m, md[m]); } own = F.HappyEyes; } if (own && (o.smile || 0) > 0.5 && o.eyes === 'auto') { bt = -1; r.blink(0); } else if (o.eyes === 'shut') r.blink(1); else if (o.eyes === 'open') { bt = -1; r.blink(0); } else { nextBlink -= o.dt || 0; if (nextBlink < 0) { nextBlink = 2.4 + ((o.t * 7.7) % 3); bt = 0; } if (bt >= 0) { bt += o.dt || 0; r.blink(Math.max(0, 1 - Math.abs(bt - 0.07) / 0.07)); if (bt > 0.14) { bt = -1; r.blink(0); } } else r.blink(0); }
      return e < 1 || Math.abs(wy - ly) + Math.abs(wp - lp) > 0.004 || Math.abs((o.smile || 0) - smile) > 0.01;
    },
    noBlink() { bt = -1; nextBlink = 3; r.blink(0); },   // 按快门那一下眼睛要开着
    end() { r.lining(true); r.zero(); r.seat(); r.smile(0); r.blink(0); for (const m of r.MOODS) r.mood(m, 0); H.fingers = false; if (H.flow) { H.flow.laid = false; H.flow.seated = false; H.flow.dip = 0; H.flow.reset(); } cur = ''; from = null; e = 1; },
  };
}
