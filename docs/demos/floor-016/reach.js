// 讓共用主角的手真的碰到東西：動作更新之後，再用二骨 IK 把手腕移到指定位置與方向，手裡的東西也跟著走。
// 只改骨頭的旋轉，不動共用模型。1 為左手、-1 為右手。ai_assisted: true，human_reviewed: false。
import * as THREE from 'three';
import { elbow } from './folk.js';

const v3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), S = v3(), E = v3(), H = v3(), J = v3(), A = v3(), B = v3(), F = v3(), T = v3(), X = v3(), Q = new THREE.Quaternion(), Q2 = new THREE.Quaternion(), PQ = new THREE.Quaternion(), M = new THREE.Matrix4();
/** 由手指方向 f 與拇指方向 t 組成手掌座標：+Y 拇指、+Z 手指 */
function frame(out, f, t) { F.copy(f).normalize(); T.copy(t).addScaledVector(F, -t.dot(F)).normalize(); X.crossVectors(T, F); return out.setFromRotationMatrix(M.makeBasis(X, T, F)); }
function turn(bone, q) { bone.getWorldQuaternion(Q2); bone.parent.getWorldQuaternion(PQ); bone.quaternion.copy(PQ.invert().multiply(q.multiply(Q2))); bone.updateWorldMatrix(false, true); }

export function createReach(avatar, scene) {
  const find = n => { let b = null; avatar.group.traverse(o => { if (o.isBone && o.name === n) b = o; }); return b; };
  const arm = k => { const s = k > 0 ? 'L' : 'R', a = { k, up: find('Arm' + s), fore: find('Forearm' + s), hand: find('Hand' + s), fing: find('Fingers' + s), thumb: find('Thumb' + s), w: 0, to: 0, curl: 0, pos: v3(), finger: v3(0, 0, 1), up3: v3(0, 1, 0), pole: v3(k * .5, -.7, -.4), hold: new THREE.Group(), was: null }; a.hold.matrixAutoUpdate = true; scene.add(a.hold); return a; };
  const arms = { 1: arm(1), '-1': arm(-1) }, head = find('Head'), chest = find('Chest') || find('Spine'), ok = !!(arms[1].hand && arms[-1].hand && arms[1].fing && arms[1].thumb), L = { pitch: 0, yaw: 0, to: 0, w: 0, lean: 0 }; let saved = [];
  const api = {
    ok, arms, hand: k => arms[k].hold,
    /** 手要去的地方：pos 為掌心位置，finger 手指方向，thumb 拇指方向，皆為世界座標；pole 為手肘朝向（角色座標），curl 為握拳的程度 */
    to(k, pos, finger, thumb, pole, curl = 0) { const a = arms[k]; a.to = 1; a.pos.copy(pos); a.finger.copy(finger); a.up3.copy(thumb); if (pole) a.pole.copy(pole); a.curl = curl; },
    free(k) { if (k) arms[k].to = 0; else { arms[1].to = arms[-1].to = 0; L.to = 0; } },
    /** 頭與上身：pitch 為抬頭（負）或低頭（正），yaw 為轉頭 */
    look(pitch, yaw = 0, lean = 0) { L.to = 1; L.pitch = pitch; L.yaw = yaw; L.lean = lean; },
    /** 在主角動作更新之前呼叫：先還原上一格的修改，免得越疊越歪 */
    before() { for (const [b, q] of saved) b.quaternion.copy(q); saved = []; },
    after(dt, snap = false) {
      if (!ok) return; const keep = b => saved.push([b, b.quaternion.clone()]), G = avatar.group; G.updateWorldMatrix(true, true);
      L.w += ((L.to ? 1 : 0) - L.w) * (snap ? 1 : 1 - Math.exp(-dt * 8)); if (L.w > .004) { G.getWorldQuaternion(Q2); X.set(1, 0, 0).applyQuaternion(Q2); if (chest && L.lean) { keep(chest); turn(chest, Q.setFromAxisAngle(X, L.lean * L.w)); } if (head) { keep(head); G.getWorldQuaternion(Q2); X.set(1, 0, 0).applyQuaternion(Q2); turn(head, Q.setFromAxisAngle(X, L.pitch * L.w)); if (L.yaw) turn(head, Q.setFromAxisAngle(X.set(0, 1, 0), L.yaw * L.w)); } }
      for (const k of [1, -1]) { const a = arms[k]; a.w += (a.to - a.w) * (snap ? 1 : 1 - Math.exp(-dt * 11)); a.hand.getWorldPosition(H); if (a.w > .004) {
        keep(a.up); keep(a.fore); keep(a.hand); a.up.getWorldPosition(S); a.fore.getWorldPosition(E); const l1 = S.distanceTo(E), l2 = E.distanceTo(H); J.copy(a.finger).normalize().multiplyScalar(-.075).add(a.pos); J.lerpVectors(H, J, a.w); G.getWorldQuaternion(Q2); A.copy(a.pole).applyQuaternion(Q2); elbow(B, S, J, l1, l2, A); const b2 = B.clone();
        turn(a.up, Q.setFromUnitVectors(A.subVectors(E, S).normalize(), X.subVectors(b2, S).normalize())); a.fore.getWorldPosition(E); a.hand.getWorldPosition(H); turn(a.fore, Q.setFromUnitVectors(A.subVectors(H, E).normalize(), X.subVectors(J, E).normalize()));
        a.hand.getWorldPosition(H); A.copy(a.fing.getWorldPosition(A)).sub(H); B.copy(a.thumb.getWorldPosition(B)).sub(H); const q0 = frame(new THREE.Quaternion(), A, B), q1 = frame(new THREE.Quaternion(), a.finger, a.up3); q0.slerp(q1, a.w).multiply(frame(Q2, A, B).invert()); turn(a.hand, q0); if (a.curl) { keep(a.fing); turn(a.fing, Q.setFromAxisAngle(X.copy(a.up3).normalize(), -a.k * a.curl * a.w)); } }
      a.hand.getWorldPosition(H); A.copy(a.fing.getWorldPosition(A)).sub(H); B.copy(a.thumb.getWorldPosition(B)).sub(H); frame(a.hold.quaternion, A, B); a.hold.position.copy(H).addScaledVector(F, .075); a.hold.updateMatrixWorld(true); }
    },
    dispose() { api.before(); for (const k of [1, -1]) scene.remove(arms[k].hold); },
  };
  return api;
}
