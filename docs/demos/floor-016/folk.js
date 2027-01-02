// 居民的動作：走、坐、喝、歡呼、彈琴、擦吧台。先決定骨盆、手腕、腳踝要到哪裡，再用二骨關節解出手肘與膝蓋，寫進 cast.js 的骨頭貼圖。
// 第 16、33 層共用同一份。+Z 為正前方，+X 為角色左手邊。ai_assisted: true，human_reviewed: false。
import * as THREE from 'three';

const v3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), qt = () => new THREE.Quaternion(), lerp = THREE.MathUtils.lerp, clamp = THREE.MathUtils.clamp, smooth = THREE.MathUtils.smoothstep, TAU = Math.PI * 2;
export const CALM = 0, BLINK = 1, TALK = 2, JOY = 3;

// ── 骨架 ──
const ex = v3(), ey = v3(), ez = v3(), mm = new THREE.Matrix4();
/** 二骨關節：由根、末端與外開方向求中間關節；末端太遠時拉回可及範圍 */
export function elbow(out, s, h, l1, l2, pole) { ey.subVectors(h, s); const d = clamp(ey.length(), .02, (l1 + l2) * .999); ey.normalize(); const a = (l1 * l1 - l2 * l2 + d * d) / (2 * d); ez.copy(pole).addScaledVector(ey, -pole.dot(ey)).normalize(); out.copy(s).addScaledVector(ey, a).addScaledVector(ez, Math.sqrt(Math.max(0, l1 * l1 - a * a))); h.copy(s).addScaledVector(ey, d); return out; }
/** 方向 y 為主、z 為輔的座標系 */
const frame = (out, y, z) => { ey.copy(y).normalize(); ez.copy(z).addScaledVector(ey, -z.dot(ey)).normalize(); ex.crossVectors(ey, ez); return out.setFromRotationMatrix(mm.makeBasis(ex, ey, ez)); };
/** 肢段彎曲面的法線：由根、末端與關節外開方向決定，伸直時也不會翻轉 */
const hinge = (out, s, h, pole) => { ey.subVectors(h, s).normalize(); ez.copy(pole).addScaledVector(ey, -pole.dot(ey)).normalize(); return out.crossVectors(ez, ey); };

const STAND = .928, eul = new THREE.Euler(), X = v3(1, 0, 0), HAND = v3(.376, -.9, .215), SIDE = v3(.087, .266, .96), KNEE = v3(.15, 0, 1);
/** 每個人的靜止姿勢換算成各肢段的參考座標，動起來時只要乘上差值 */
function reference(b, I) {
  const R = n => b.rest[I[n]], d = (a, c) => v3().subVectors(R(c), R(a)), o = {};
  for (const [k, s] of [[1, 'L'], [-1, 'R']]) {
    const u = d('Arm' + s, 'Forearm' + s), f = d('Forearm' + s, 'Hand' + s), n = v3().crossVectors(u, f).normalize(), t = d('Thigh' + s, 'Calf' + s), c = d('Calf' + s, 'Foot' + s), kn = v3(KNEE.x * k, 0, 1), m = hinge(v3(), R('Thigh' + s), R('Foot' + s), kn), side = v3(SIDE.x * k, SIDE.y, SIDE.z), hd = v3(HAND.x * k, HAND.y, HAND.z).normalize(), inv = (y, z) => frame(qt(), y, z).invert();
    o[k] = { s, l1: u.length(), l2: f.length(), t1: t.length(), t2: c.length(), u: inv(u, n), f: inv(f, n), h: inv(hd, side), t: inv(t, m), c: inv(c, m), side, hd, id: Object.fromEntries(['Clavicle', 'Arm', 'Forearm', 'Twist', 'Hand', 'Fingers', 'Tips', 'Thumb', 'Thigh', 'Calf', 'Foot', 'Toe', 'Front1', 'Front2', 'Front3', 'Side1', 'Side2', 'Side3', 'Back1', 'Back2', 'Back3'].map(q => [q, I[q + s]])) };
  } return o;
}
/** 一位居民。base：stand walk run sit；arms 見 ARMS；o：{ seat 座面高, top 桌面高, … }；scale 為身高比例；cape 為披斗篷的人，手肘往外開而不往後頂 */
export function createPerson({ cast, id, scale = 1, seed = 1, cape = false }) {
  const g = new THREE.Group(), body = cast.add(id, g), I = cast.bones, J = body.rest, F = reference(body, I), headNode = new THREE.Object3D(), wide = body.w - 1; g.scale.setScalar(scale); g.add(headNode);
  const arms = [-1, 1].map(k => ({ k, r: F[k], hold: g.add(new THREE.Object3D()).children.at(-1), h: v3(k * .2, .9, .06), z: v3(0, 0, 1), c: 0 })), legs = [-1, 1].map(k => ({ k, r: F[k], p: v3(k * .1, .08, 0), pitch: 0, yaw: k * .14, q: qt(), hip: v3(), knee: v3(), th: 0, qc: qt() }));
  const s = v3(), e = v3(), h = v3(), pole = v3(), z = v3(), n = v3(), d = v3(), t = v3(), c0 = v3(), B = [0, STAND, 0, 0, 0, 0], HD = [0, 0, 0], A = { b: [0, STAND, 0, 0, 0, 0], hd: [0, 0, 0], h: { 1: v3(), '-1': v3() }, z: { 1: v3(), '-1': v3() }, grip: { 1: 0, '-1': 0 }, f: { 1: [0, 0, 0, 0, 0], '-1': [0, 0, 0, 0, 0] } }, m4 = new THREE.Matrix4(), qP = qt(), qS = qt(), qC = qt(), qN = qt(), qH = qt(), q1 = qt(), q2 = qt(), q3 = qt(), pP = v3(), pS = v3(), pC = v3(), pN = v3(), pH = v3(), turn = (o, x, y, zz) => o.setFromEuler(eul.set(x, y, zz, 'YXZ'));
  /** 沿著父骨頭找到子關節的位置 */
  const at = (out, p, q, a, b) => out.subVectors(J[b], J[a]).applyQuaternion(q).add(p); let gait = 0, sat = 0;
  const p = { group: g, id, base: 'stand', arms: 'relax', o: {}, look: null, talk: 0, joy: 0, speed: 0, phase: seed * .37, hands: { 1: arms[1].hold, '-1': arms[0].hold }, headNode, rate: 7, seed: seed * 3.71, time: 0, height: 1.72 * scale,
    /** 立刻擺好，不做過渡 */
    snap(t) { p.update(t, 0, true); }, remove() { body.remove(); g.removeFromParent(); },
    update(time, dt, now = false) {
      const T = time + p.seed, k = now ? 1 : 1 - Math.exp(-dt * p.rate), b = A.b, c = p.time += dt; b[0] = b[2] = b[3] = b[4] = b[5] = 0; b[1] = STAND; A.hd[0] = Math.sin(T * 1.6) * .008; A.hd[1] = Math.sin(T * .31) * .22 + Math.sin(T * .83) * .07; A.hd[2] = Math.sin(T * .5) * .03; A.grip[1] = A.grip[-1] = 0;
      BASE[p.base](p, A, T, dt); ARMS[p.arms](p, A, T, c, now ? b[1] : B[1]); gait += ((GOES[p.base] || 0) - gait) * k; sat += ((p.base === 'sit' ? 1 : 0) - sat) * k;
      if (p.talk && !p.o.keep) { const q = Math.sin(T * 2.3) * .05; A.h[-1].lerp(z.set(-.2 - q * .5, B[1] + .19 + q, .3 + q * .4), .8); A.z[-1].lerp(z.set(.3, .9, .3), .8); A.hd[0] += Math.sin(T * 3.1) * .04; A.hd[2] += Math.sin(T * 1.7) * .03; }
      if (p.look) { g.updateMatrixWorld(); h.copy(p.look).applyMatrix4(m4.copy(g.matrixWorld).invert()); const yaw = Math.atan2(h.x - B[0], h.z - B[2]) - B[4], y = clamp(Math.atan2(Math.sin(yaw), Math.cos(yaw)), -1.15, 1.15); if (Math.abs(yaw) < 2.4) { A.hd[1] = y; A.hd[0] += clamp(-Math.atan2(h.y - (B[1] + .66), Math.hypot(h.x, h.z)), -.5, .55); } }
      for (let i = 0; i < 6; i++) B[i] += (b[i] - B[i]) * k; for (let i = 0; i < 3; i++) HD[i] += (A.hd[i] - HD[i]) * (now ? 1 : 1 - Math.exp(-dt * 6));
      // 軀幹：彎腰與轉身由骨盆、腰、胸逐節分擔；走路時骨盆跟著前腳轉，胸口反向
      const br = Math.sin(T * 1.6); turn(qP, B[3] * .35, B[4] * lerp(.55, -.8, gait), B[5] * lerp(.7, 1, gait)); turn(qS, B[3] * .7, B[4] * lerp(.8, .1, gait), B[5] * lerp(.85, .3, gait)); turn(qC, B[3] + br * .008, B[4], B[5] * lerp(1, -.5, gait)); pP.set(B[0], B[1] - .013, B[2]);
      at(pS, pP, qP, I.Pelvis, I.Spine); at(pC, pS, qS, I.Spine, I.Chest); at(pN, pC, qC, I.Chest, I.Neck); qN.copy(qC).multiply(turn(q1, HD[0] * .4, HD[1] * .4, HD[2] * .4)); at(pH, pN, qN, I.Neck, I.Head); qH.copy(qC).multiply(turn(q1, HD[0], HD[1], HD[2]));
      body.put(I.Pelvis, qP, pP); body.put(I.Spine, qS, pS); body.put(I.Chest, qC, pC); body.put(I.Neck, qN, pN); body.put(I.Head, qH, pH); headNode.position.copy(pH); headNode.quaternion.copy(qH);
      for (const a of arms) {
        const { r } = a, i = r.id, K = a.k; a.h.lerp(A.h[K], k); a.z.lerp(A.z[K], k); h.copy(a.h); if (wide > 0) { h.x += K * wide * .1; if (h.y < pC.y + .1) h.z += wide * .3 * smooth(h.z, 0, .12); }
        // 鎖骨：手舉高時聳起，往前伸時跟著送出去
        at(s, pC, qC, I.Chest, i.Arm); d.subVectors(h, s); const far = d.length(); d.applyQuaternion(q1.copy(qC).invert()).divideScalar(far || 1); const up = smooth(d.y, -.2, 1) * .46, out = smooth(far, .34, .52) * Math.max(0, d.z) * .24; at(t, pC, qC, I.Chest, i.Clavicle); t.y += br * .002; q2.copy(qC).multiply(turn(q1, 0, -K * out, K * up)); body.put(i.Clavicle, q2, t); at(s, t, q2, i.Clavicle, i.Arm);
        pole.set(K * (p.o.out ?? (cape ? .95 : .5)), -.6, cape ? -.3 : -.72); if (cape && GOES[p.base]) h.z = Math.max(h.z, -.02); elbow(e, s, h, r.l1, r.l2, pole); hinge(n, s, h, pole); d.subVectors(e, s); body.put(i.Arm, frame(q1, d, n).multiply(r.u), s); d.subVectors(h, e).normalize(); frame(q1, d, n).multiply(r.f); body.put(i.Forearm, q1, e);
        // 前臂的扭轉一半在中段、一半在手腕，袖口才不會絞成一團
        t.copy(r.side).applyQuaternion(q1).addScaledVector(d, -t.dot(d)); t.addScaledVector(d, -t.dot(d)).normalize(); z.copy(a.z).addScaledVector(d, -a.z.dot(d)).normalize(); const roll = Math.atan2(c0.crossVectors(t, z).dot(d), t.dot(z)); q2.setFromAxisAngle(d, roll * .5).multiply(q1); at(t, e, q1, i.Forearm, i.Twist); body.put(i.Twist, q2, t); frame(q3, d, z); a.hold.quaternion.copy(q3).multiply(TURN[K]); c0.set(K * .036, .086, 0).applyQuaternion(q3); a.hold.position.copy(h).add(c0); q3.multiply(r.h); body.put(i.Hand, q3, h);
        // 握拳：四指分兩節捲起，拇指扣過來
        const fist = A.grip[K] || a.hold.children.length ? 1 : .06; a.c += (fist - a.c) * k; at(t, h, q3, i.Hand, i.Fingers); q1.copy(q3).multiply(q2.setFromAxisAngle(r.side, -K * a.c * 1.2)); body.put(i.Fingers, q1, t); at(e, t, q1, i.Fingers, i.Tips); body.put(i.Tips, q1.multiply(q2.setFromAxisAngle(r.side, -K * a.c * 1.35)), e); at(t, h, q3, i.Hand, i.Thumb); body.put(i.Thumb, q1.copy(q3).multiply(q2.setFromAxisAngle(r.hd, K * a.c * .55)), t);
      }
      for (const l of legs) {
        const { r } = l, i = r.id, f = A.f[l.k], q = GOES[p.base] ? Math.max(k, gait) : k; l.p.x += (f[0] - l.p.x) * q; l.p.y += (f[1] - l.p.y) * q; l.p.z += (f[2] - l.p.z) * q; l.pitch += (f[3] - l.pitch) * q; l.yaw += (f[4] - l.yaw) * q;
        at(l.hip, pP, qP, I.Pelvis, i.Thigh); h.copy(l.p); h.y += .015; h.x += l.k * wide * .07; pole.set(l.k * .16 + Math.sin(l.yaw) * .6, .1, 1); elbow(l.knee, l.hip, h, r.t1, r.t2, pole); hinge(n, l.hip, h, pole); d.subVectors(l.knee, l.hip); l.th = Math.atan2(d.z, -d.y); body.put(i.Thigh, frame(l.q, d, n).multiply(r.t), l.hip); d.subVectors(h, l.knee); body.put(i.Calf, frame(l.qc, d, n).multiply(r.c), l.knee);
        turn(q1, l.pitch, l.yaw, 0).multiply(q2.setFromAxisAngle(ey.set(0, 1, 0), -l.k * .15)); body.put(i.Foot, q1, h); at(t, h, q1, i.Foot, i.Toe); body.put(i.Toe, turn(q1, l.pitch > 0 ? l.pitch * .1 : l.pitch, l.yaw, 0).multiply(q2), t);
      }
      // 衣襬：繞著髖關節跟大腿走。站著與走路只被往前（後）推的那條腿帶動；坐下時整片貼著大腿，過了膝蓋垂下來
      for (const l of legs) { const o = legs[l.k > 0 ? 0 : 1], i = l.r.id, sit = sat * smooth(Math.min(l.th, o.th), .5, 1.1), v = p.speed * gait, lag = Math.sin(p.phase * TAU * 2 + 1) * .03 * v;
        for (const [c1, c2, c3, a] of [['Front1', 'Front2', 'Front3', Math.max(l.th, o.th * .5, 0) * .92 - v * .02], ['Side1', 'Side2', 'Side3', l.th * .3 - v * .05 + lag], ['Back1', 'Back2', 'Back3', Math.min(l.th, o.th * .5, 0) * .92 - v * .08 + lag - .012 * br]]) {
          const w1 = lerp(.62, 1, sit); q1.copy(qP).multiply(q2.setFromAxisAngle(X, -a * w1)).slerp(l.q, sit); at(t, l.hip, q1, i.Thigh, i[c1]); body.put(i[c1], q1, t); q3.copy(qP).multiply(q2.setFromAxisAngle(X, -a)).slerp(l.q, sit); at(d, t, q1, i[c1], i[c2]); at(e, l.hip, q3, i.Thigh, i[c2]); d.lerp(e, sit); body.put(i[c2], q3, d); at(t, d, q3, i[c2], i[c3]); at(e, l.knee, l.qc, i.Calf, i[c3]); t.lerp(e, sit); body.put(i[c3], q1.copy(qP).multiply(q2.setFromAxisAngle(X, -a * .55 + v * .05)).slerp(l.qc, sit), t);
        } }
      if ((p.wink = (p.wink ?? 2) - dt) < -.13) p.wink = 1.6 + Math.abs(Math.sin(T * 7.3)) * 3.2; body.face(p.joy > .3 ? JOY : p.talk && Math.sin(T * 13) + Math.sin(T * 7.7) > .1 ? TALK : p.wink < 0 ? BLINK : CALM); body.done();
    } };
  return p;
}
const TURN = { 1: qt().setFromRotationMatrix(new THREE.Matrix4().makeBasis(v3(1, 0, 0), v3(0, 0, 1), v3(0, -1, 0))), '-1': qt().setFromRotationMatrix(new THREE.Matrix4().makeBasis(v3(-1, 0, 0), v3(0, 0, 1), v3(0, 1, 0))) };

const set = (a, x, y, z) => a.set(x, y, z), foot = (A, k, x, y, z, pitch = 0, yaw = k * .14) => { const f = A.f[k]; f[0] = x; f[1] = y; f[2] = z; f[3] = pitch; f[4] = yaw; };
/** 腳掌抬起 a（正為抬腳跟、負為抬腳尖）時，腳踝相對於平踩位置的前後與高低 */
const sole = a => { const c = Math.cos(a), s = Math.sin(a); return a > 0 ? [.13 - .13 * c + .095 * s, .13 * s + .095 * c - .095] : [-.05 + .05 * c + .095 * s, .095 * c - .05 * s - .095]; };
const GOES = { walk: 1, run: 1 };
const BASE = {
  stand(p, A, T) { const q = Math.sin(T * .46); A.b[0] = q * .022; A.b[1] = STAND - .006 * Math.abs(q); A.b[4] = q * .05; A.b[5] = q * .014; for (const k of [-1, 1]) foot(A, k, k * .1, .08, k * .022); p.speed = 0; },
  /** 腳踩地的六成時間以身體速度往後走，所以不會滑步：腳跟先著地，離地時以前掌為支點抬起腳跟。p.speed 為公尺／秒 */
  walk(p, A, T, dt) {
    const v = Math.max(.05, p.speed), L = .74 + v * .4, reach = L * .3, hit = -.26, off = .6; p.phase += v * dt / L;
    for (const k of [-1, 1]) {
      const u = (p.phase + (k > 0 ? 0 : .5)) % 1; let y, z, a;
      if (u < .6) { const s = u / .6; a = s < .14 ? hit * (1 - s / .14) : off * smooth(s, .58, 1); [z, y] = sole(a); z += lerp(reach, -reach, s); }
      else { const s = (u - .6) / .4, m = -reach * 1.33, [za, ya] = sole(off), [zb, yb] = sole(hit), s2 = s * s, s3 = s2 * s; z = (2 * s3 - 3 * s2 + 1) * (za - reach) + (s3 - 2 * s2 + s) * m + (3 * s2 - 2 * s3) * (zb + reach) + (s3 - s2) * m; y = lerp(ya, yb, s) + Math.sin(s * Math.PI) * (.035 + v * .02); a = lerp(off, hit, s2 * (3 - 2 * s)); }
      foot(A, k, k * .078, .08 + y, z, a, k * .1);
    }
    const a = p.phase * TAU; A.b[1] = STAND - .022 - v * .018 - Math.cos(a * 2) * (.01 + v * .012); A.b[0] = Math.sin(a + .3) * .014; A.b[3] = .03 + v * .012; A.b[4] = Math.cos(a) * .07; A.b[5] = Math.sin(a) * .02; A.hd[1] *= .5; },
  /** 跑：踩地只佔三成半，中間兩腳都離地；離地後腳跟往後甩再帶到前面，身體前傾 */
  run(p, A, T, dt) {
    const v = Math.max(1.6, p.speed), L = 1.2 + v * .34, on = .35, reach = L * on * .5, hit = -.06, off = .8; p.phase += v * dt / L;
    for (const k of [-1, 1]) {
      const u = (p.phase + (k > 0 ? 0 : .5)) % 1; let y, z, a;
      if (u < on) { const s = u / on; a = s < .2 ? hit * (1 - s / .2) : off * smooth(s, .45, 1); [z, y] = sole(a); z += lerp(reach, -reach, s); }
      else { const s = (u - on) / (1 - on), m = -reach * 2 * (1 - on) / on, [za, ya] = sole(off), [zb, yb] = sole(hit), s2 = s * s, s3 = s2 * s; z = (2 * s3 - 3 * s2 + 1) * (za - reach) + (s3 - 2 * s2 + s) * m + (3 * s2 - 2 * s3) * (zb + reach) + (s3 - s2) * m * .5; y = lerp(ya, yb, s) + Math.sin(s ** .8 * Math.PI) * (.17 + v * .035); a = lerp(off, hit, s2 * (3 - 2 * s)) + Math.sin(s ** .7 * Math.PI) * .55; }
      foot(A, k, k * .07, .08 + y, z + .05, a, k * .06);
    }
    const a = p.phase * TAU; A.b[1] = STAND - .07 - Math.cos((a - 1.1) * 2) * .06; A.b[0] = Math.sin(a + .3) * .012; A.b[3] = .1 + v * .022; A.b[4] = Math.cos(a) * .14; A.b[5] = Math.sin(a) * .02; A.hd[0] -= .1; A.hd[1] *= .3; },
  sit(p, A, T) { const h = p.o.seat ?? .46, q = Math.sin(T * .4), f = p.o.feet ?? .08; A.b[1] = h + .115; A.b[2] = 0; A.b[3] = (p.o.lean ?? .04) + q * .012; A.b[4] = q * .05; A.b[5] = q * .012; for (const k of [-1, 1]) foot(A, k, k * (p.o.spread ?? .13), f, (p.o.reach ?? .37) + (k > 0 ? .03 : -.02), 0, k * .2); p.speed = 0; },
};
const ARMS = {
  relax(p, A, T, c, y) { const w = p.base === 'walk', a = p.phase * TAU; for (const k of [-1, 1]) if (p.base === 'run') { const s = Math.cos(a) * -k; set(A.h[k], k * (.25 - Math.max(0, s) * .13), y + .17 + Math.max(0, s) * .16, .1 + s * .36); set(A.z[k], -k * .35, .6, .7); } else if (p.base === 'sit') { set(A.h[k], k * .15, y + .1, .27); set(A.z[k], -k * .8, .3, .5); } else { const s = w ? Math.cos(a) * -k * (.1 + p.speed * .07) : 0; set(A.h[k], k * (.215 - Math.abs(s) * .1), y - .035 + Math.abs(s) * .2, .05 + s); set(A.z[k], -k * .15, .1, 1); } },
  belt(p, A, T, c, y) { set(A.h[1], .2, y + .07, .12); set(A.z[1], -.5, .5, .6); set(A.h[-1], -.2, y + .07, .12); set(A.z[-1], .5, .5, .6); },
  hip(p, A, T, c, y) { ARMS.relax(p, A, T, c, y); set(A.h[1], .19, y + .06, .03); set(A.z[1], -.3, .2, -1); },
  cross(p, A, T, c, y) { set(A.h[1], -.075, y + .225, .2); set(A.z[1], .1, 1, .2); set(A.h[-1], .085, y + .175, .225); set(A.z[-1], -.1, 1, .2); },
  /** 桌面或吧台：手擱在 top 上 */
  rest(p, A, T, c, y) { const h = p.o.top ?? .8, z = p.o.far ?? .36; for (const k of [-1, 1]) { set(A.h[k], k * .16, h + .035, z); set(A.z[k], -k, .2, .1); } },
  cards(p, A, T, c, y) { const h = p.o.top ?? .8, z = p.o.far ?? .3, q = Math.max(0, Math.sin(T * .7)) ** 12; set(A.h[1], .08, h + .15, z); set(A.z[1], .1, 1, -.25); set(A.h[-1], lerp(-.05, -.12, q), h + .16 - q * .1, z + q * .16); set(A.z[-1], .4, .9, .1); A.grip[1] = A.grip[-1] = 1; A.hd[0] = .3 - q * .1; },
  /** 舉杯喝：c 為累計時間，每 cycle 秒喝一次；o.sip 直接指定 0–1 的舉杯程度 */
  drink(p, A, T, c, y) { const n = p.o.cycle ?? 8.5, u = (c + p.seed) % n, q = p.o.sip ?? smooth(u, .2, .9) * (1 - smooth(u, 2.3, 3)), h = p.o.top ?? .8, z = p.o.far ?? .38; set(A.h[-1], lerp(-.2, -.13, q), lerp(h + .075, y + .565, q), lerp(z, .235, q)); set(A.z[-1], lerp(.1, .35, q), lerp(1, .42, q), lerp(.05, -.9, q)); if (p.o.free) { set(A.h[1], .19, y + .05, .1); set(A.z[1], -.4, .5, .7); } else { set(A.h[1], .17, h + .035, z - .02); set(A.z[1], -1, .25, .1); } A.b[3] -= q * .1; A.hd[0] -= q * .34; A.hd[1] *= 1 - q; A.grip[-1] = 1; },
  cheer(p, A, T, c, y) { const a = Math.abs(Math.sin(T * 5.2)), b = Math.abs(Math.sin(T * 5.2 + .9)); set(A.h[-1], -.27, y + .72 + a * .1, .1); set(A.z[-1], .3, .1, -1); if (p.o.one) ARMS.rest(p, { ...A, h: { 1: A.h[1], '-1': z0 }, z: { 1: A.z[1], '-1': z0 } }, T, c, y); else { set(A.h[1], .27, y + .68 + b * .1, .1); set(A.z[1], -.3, .1, -1); } A.grip[1] = A.grip[-1] = 1; A.hd[0] -= .1 + a * .06; if (p.base === 'stand') A.b[1] -= .02 * (1 - a); },
  clap(p, A, T, c, y) { const a = Math.abs(Math.sin(T * 8)) * .09; for (const k of [-1, 1]) { set(A.h[k], k * (.045 + a), y + .3, .24); set(A.z[k], -k * .1, 1, -.2); } A.hd[0] += Math.sin(T * 4) * .03; },
  wipe(p, A, T, c, y) { const h = p.o.top ?? 1.12, a = T * 2.6; set(A.h[-1], -.1 + Math.cos(a) * .13, h + .035, .37 + Math.sin(a) * .06); set(A.z[-1], 1, .15, .2); set(A.h[1], .24, h + .035, .3); set(A.z[1], -1, .2, .2); A.b[3] = .16; A.hd[0] = .26; A.b[5] += Math.cos(a) * .02; },
  polish(p, A, T, c, y) { const a = Math.sin(T * 5) * .4; set(A.h[1], .1, y + .3, .27); set(A.z[1], .1, 1, -.1); set(A.h[-1], -.05, y + .32 + a * .02, .29); set(A.z[-1], .5 + a, .7, .2); A.grip[1] = A.grip[-1] = 1; A.hd[0] = .22; },
  pour(p, A, T, c, y) { const q = p.o.pour ?? 1; set(A.h[1], .08, y + .16, .34); set(A.z[1], .1, 1, .1); set(A.h[-1], -.12, lerp(y + .2, y + .36, q), .4); set(A.z[-1], .2, 1, lerp(.1, -.4, q)); A.grip[1] = A.grip[-1] = 1; A.hd[0] = .3; },
  /** 彈琴：手在琴鍵上游走，拍子落在 o.beat（每秒幾拍） */
  piano(p, A, T, c, y) { const h = p.o.top ?? .78, b = (p.o.beat ?? 2.4) * Math.PI, hop = i => Math.abs(Math.sin(c * b + i)) * .03; for (const k of [-1, 1]) { set(A.h[k], k * .2 + Math.sin(c * (1.1 + k * .23)) * .13, h + .045 + hop(k > 0 ? 0 : 1.57), (p.o.far ?? .4) + hop(1) * .4); set(A.z[k], -k, .1, .15); } A.b[4] = Math.sin(c * .9) * .09; A.b[3] = .1 + Math.sin(c * b) * .012; A.b[5] = Math.sin(c * 1.3) * .03; A.hd[0] = .16 + Math.abs(Math.sin(c * b * .5)) * .09; },
  /** 投擲：o.k 0 預備 → 1 出手 → 2 收勢 */
  throw(p, A, T, c, y) { const k = p.o.k ?? 0, a = clamp(k, 0, 1), b = clamp(k - 1, 0, 1); set(A.h[-1], lerp(-.2, -.3, a) + b * .22, lerp(y + .22, y + .62, a) - b * .28, lerp(.2, -.12, a) + b * .62); set(A.z[-1], .2, lerp(1, .4, a), lerp(.2, -1, a) + b * 1.2); set(A.h[1], .2, y + .12, .24); set(A.z[1], -.4, .8, .3); A.b[4] = lerp(0, .5, a) - b * .9; A.b[3] = b * .12; A.grip[-1] = b > .35 ? 0 : 1; },
  shade(p, A, T, c, y) { set(A.h[-1], -.1, y + .66, .17); set(A.z[-1], .1, .2, 1); set(A.h[1], .2, y + .07, .12); set(A.z[1], -.5, .5, .6); A.hd[0] -= .1; },
  wave(p, A, T, c, y) { ARMS.relax(p, A, T, c, y); set(A.h[-1], -.3 + Math.sin(T * 7) * .06, y + .64, .12); set(A.z[-1], 1, .1, .1); },
  /** 角色自己的習慣動作：o.habit(A, T, q, y)，q 為 0–1 的動作程度 */
  habit(p, A, T, c, y) { ARMS.relax(p, A, T, c, y); p.o.habit(A, T, p.talk ? 0 : smooth(Math.sin(T * .37), .35, .75), y); },
  /** 攪鍋：長勺從右手伸到 o.pot（人物座標），順著鍋邊畫圈 */
  stir(p, A, T, c, y) { ARMS.relax(p, A, T, c, y); const q = p.o.pot, a = c * 1.9, x = q[0] + Math.cos(a) * .09, z = q[2] + Math.sin(a) * .09, f = p.o.far ?? .42; set(A.h[-1], -.1 + Math.cos(a) * .035, y + (p.o.up ?? .33) + Math.sin(a) * .015, f + Math.sin(a) * .035); set(A.z[-1], A.h[-1].x - x, A.h[-1].y - q[1], A.h[-1].z - z); A.z[-1].normalize(); set(A.h[1], .22, y + .06, .1); set(A.z[1], -.4, .5, .7); A.grip[-1] = 1; A.hd[0] = .3; A.hd[1] *= .5; A.b[3] = .06; },
  /** 持竿等魚：偶爾輕輕提一下 */
  fish(p, A, T, c, y) { const q = Math.max(0, Math.sin(T * .43)) ** 14; set(A.h[-1], -.1, y + .2 + q * .05, .36); set(A.z[-1], .05, .5 + q * .16, .86); set(A.h[1], .04, y + .1, .2); set(A.z[1], -.2, .5, .84); A.grip[-1] = A.grip[1] = 1; A.hd[0] = .16; A.hd[1] *= .7; },
  /** 補網：左手撐著網眼，右手拿梭子穿過去、拉緊 */
  mend(p, A, T, c, y) { const u = (c * .55) % 1, a = Math.sin(u * Math.PI * 2), b = smooth(u, .55, .8) * (1 - smooth(u, .86, 1)); set(A.h[1], .1, y + .2, .3); set(A.z[1], -.6, .7, .2); set(A.h[-1], -.03 - b * .22 + a * .04, y + .2 + b * .16 - a * .05, .33 - b * .06); set(A.z[-1], .5, .8, .3); A.grip[1] = 1; A.grip[-1] = 1; A.hd[0] = .42 - b * .12; A.hd[1] *= .3; },
  /** 拄著東西或扶欄杆：o.at 為左右手的位置 */
  hold(p, A, T, c, y) { ARMS.relax(p, A, T, c, y); for (const k of [-1, 1]) { const q = p.o.at?.[k]; if (q) { set(A.h[k], q[0], q[1], q[2]); set(A.z[k], q[3] ?? 0, q[4] ?? 1, q[5] ?? 0); A.grip[k] = 1; } } },
}, z0 = v3();
export const POSES = { BASE, ARMS };
