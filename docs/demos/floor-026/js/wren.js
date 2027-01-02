// Wren, the scout from Floor 25: how they stand, sit and walk, and what they carry. The body, the face and the
// walk come from Floor 1's people kit; clothes, sword, bowl and lantern are in wren-look.js; the day is in scout.js.
import * as THREE from 'three';
import { KitBody } from '../../floor-001/wilds/people/kit-body.js';
import { openPeople } from './people.js';
import { dressWren, wrenMaterial, createLantern } from './wren-look.js';
import { groundAt, clamp, mix, smooth } from './land.js';

const { sin, cos, atan2, hypot, min } = Math;
const SIZE = .955, DOWN = new THREE.Vector3(0, -1, 0), v = Array.from({ length: 5 }, () => new THREE.Vector3()), q = Array.from({ length: 3 }, () => new THREE.Quaternion());

export async function createWren({ fine = true } = {}) {
  const [wardrobe, motion] = await openPeople(fine), outfit = dressWren(wardrobe, fine), material = wrenMaterial(wardrobe.material), own = material.userData.own;
  const body = new KitBody({ outfit, motion, material, seed: .61, name: 'Wren', size: SIZE, stance: 'stand_easy' }), { mesh, list, worldQ, worldP, index, restWorld } = body, at = n => index.get('J_Bip_' + n), lantern = createLantern();
  mesh.castShadow = mesh.receiveShadow = true; const HIPS = at('C_Hips'), HAND = { R: at('R_Hand'), L: at('L_Hand') }, SWORD = index.get('Sword'), BOWL = index.get('Bowl');
  const FIST = { R: new THREE.Vector3(-.062, -.027, .004), L: new THREE.Vector3(.062, -.027, .004) }; // from the wrist to the middle of the closed hand, with the arms held out
  const turned = (i, to) => to.copy(restWorld[i]).invert().premultiply(worldQ[i]); // how far a bone is turned from where it rests
  const fist = (side, to) => to.copy(FIST[side]).applyQuaternion(turned(HAND[side], q[2])).add(worldP[HAND[side]]);

  // ---- Arms that rest somewhere: shoulder, elbow and wrist bent until the hand is where it should be ----
  const ARMS = { L: ['L_UpperArm', 'L_LowerArm', 'L_Hand'].map(at), R: ['R_UpperArm', 'R_LowerArm', 'R_Hand'].map(at) }, KNEES = { L: [at('L_UpperLeg'), at('L_LowerLeg')], R: [at('R_UpperLeg'), at('R_LowerLeg')] }, a = Array.from({ length: 7 }, () => new THREE.Vector3()), k4 = Array.from({ length: 3 }, () => new THREE.Quaternion()), Y = new THREE.Vector3(0, 1, 0), X = new THREE.Vector3(1, 0, 0);
  const carry = i => { const p = outfit.bones[i].p; worldQ[i].copy(worldQ[p]).multiply(list[i].quaternion); worldP[i].copy(list[i].position).applyQuaternion(worldQ[p]).add(worldP[p]); };
  const aim = (i, to) => { worldQ[i].copy(to); list[i].quaternion.copy(worldQ[outfit.bones[i].p]).invert().multiply(worldQ[i]); };
  /** much: 0 leaves the arm as it is, 1 puts the wrist at goal, turned by way (seen from the arms held out). */
  function rest(side, goal, way, much, sag = .35) { // sag: how far the elbow drops
    const [up, low, hand] = ARMS[side], S = a[0].copy(worldP[up]), E = a[1].copy(worldP[low]), W = a[2].copy(worldP[hand]), l1 = S.distanceTo(E), l2 = E.distanceTo(W), to = a[3].copy(W).lerp(goal, much), d = a[4].subVectors(to, S), far = clamp(d.length(), .12, l1 + l2 - .004); d.normalize(); to.copy(S).addScaledVector(d, far);
    const u = (l1 * l1 - l2 * l2 + far * far) / (2 * far), out = a[5].set(side === 'L' ? .62 : -.62, -sag, -.70); out.addScaledVector(d, -out.dot(d)).normalize(); const joint = a[6].copy(S).addScaledVector(d, u).addScaledVector(out, Math.sqrt(Math.max(0, l1 * l1 - u * u)));
    k4[0].setFromUnitVectors(v[3].subVectors(E, S).normalize(), v[4].subVectors(joint, S).normalize()).multiply(worldQ[up]); k4[1].copy(worldQ[up]).slerp(k4[0], much); aim(up, k4[1]); carry(low); carry(hand);
    k4[0].setFromUnitVectors(v[3].subVectors(worldP[hand], worldP[low]).normalize(), v[4].subVectors(to, worldP[low]).normalize()).multiply(worldQ[low]); k4[1].copy(worldQ[low]).slerp(k4[0], much); aim(low, k4[1]); carry(hand);
    k4[0].copy(way).multiply(restWorld[hand]); k4[1].copy(worldQ[hand]).slerp(k4[0], much); aim(hand, k4[1]);
  }
  // Two hands round a bowl, thumbs up. d: where the fingers point, p: where the palm faces, for the right hand; the left is its mirror image.
  const frame = (d, p) => new THREE.Matrix4().makeBasis(d, p, new THREE.Vector3().crossVectors(d, p)), ROUND = Object.fromEntries([['R', -1], ['L', 1]].map(([side, s]) => {
    const d = new THREE.Vector3(-s * .40, .06, .91).normalize(), p = new THREE.Vector3(-s, .16, 0); p.addScaledVector(d, -p.dot(d)).normalize(); const from = frame(new THREE.Vector3(s, 0, 0), new THREE.Vector3(0, -1, 0)); return [side, { d, p, way: new THREE.Quaternion().setFromRotationMatrix(frame(d, p).multiply(from.invert())) }];
  })), lap = new THREE.Vector3();
  function holdBowl() {
    const hip = worldP[HIPS], up = smooth(it.sip, 0, 1); lap.set(0, hip.y + mix(.235, .452, up), hip.z + mix(.345, .232, up)); list[BOWL].position.copy(lap); list[BOWL].quaternion.setFromAxisAngle(X, -.62 * up); lap.y += .028;
    for (const side of ['L', 'R']) { for (const i of ARMS[side]) carry(i); const { d, p, way } = ROUND[side]; rest(side, v[0].copy(lap).addScaledVector(p, -.074).addScaledVector(d, -.074), way, it.cup, 1.5); }
  }
  /** Sitting: one hand on each knee, or the right one on the bench beside them. */
  function restHands() {
    const much = it.seated * it.easy * (1 - it.cup); if (much < .01) return; const goal = v[0], way = q[1];
    for (const side of ['L', 'R']) {
      if (side === 'R' && it.pose === 'sitgreet') continue; const [hip, knee] = KNEES[side], s = side === 'L' ? 1 : -1; carry(ARMS[side][0]); carry(ARMS[side][1]); carry(ARMS[side][2]);
      goal.lerpVectors(worldP[hip], worldP[knee], side === 'L' ? .66 : .56); goal.y += .098; goal.x += .012 * s; way.setFromAxisAngle(Y, -s * (1.20 + .12 * s)).premultiply(q[2].setFromAxisAngle(X, .16)); rest(side, goal, way, much);
    }
  }

  const it = {
    // x, z: where the feet are. sits: 0 standing, 1 sitting. seat: { up: how high its top is }. pose: what the hands do while sitting.
    mesh, body, lantern, x: 0, z: 0, y: 0, facing: 0, r: .30, pace: 0, sits: 0, seated: 0, wantsSeat: null, seat: null, pose: 'sit', easy: 1, word: 0, grin: 0, carries: false, soup: false, sips: true, cup: 0, sip: 0, spoon: 0, mud: .3, fill: 0, gone: 0, smile: 0, speaks: false, watching: null, triangles: outfit.geometry.index.count / 3,
    /** Places on the body, on the map: 'belt' where the lantern hangs, 'hand' the fist that holds it. */
    spot(name) {
      const p = v[0]; if (name === 'hand') fist('R', p); else p.set(-.185, -.055, .045).applyQuaternion(turned(HIPS, q[2])).add(worldP[HIPS]); const s = sin(it.facing), c = cos(it.facing); return { x: mesh.position.x + (c * p.x + s * p.z) * SIZE, y: mesh.position.y + p.y * SIZE, z: mesh.position.z + (-s * p.x + c * p.z) * SIZE };
    },
    put(x, z, facing) { Object.assign(it, { x, z, facing, pace: 0, sits: 0, seated: 0, wantsSeat: null }); body.pace = 0; body.posed = 0; },
    update(dt, lamp, camera) {
      it.sits = clamp(it.sits + (it.wantsSeat ? dt / 1.5 : -dt / 1.2)); it.seated = smooth(it.sits, .04, .96); if (it.wantsSeat) it.seat = it.wantsSeat;
      const s = sin(it.facing), c = cos(it.facing), back = .40 * it.seated, ox = it.x - s * back, oz = it.z - c * back; it.y = groundAt(it.x, it.z); mesh.position.set(ox, it.y, oz); mesh.rotation.y = it.facing;
      const ground = (x, z) => (groundAt(ox + (c * x + s * z) * SIZE, oz + (-s * x + c * z) * SIZE) - it.y) / SIZE;
      if (it.watching) { const dx = it.watching.x - ox, dz = it.watching.z - oz, yaw = atan2(dx, dz) - it.facing; body.glance.yaw = clamp(atan2(sin(yaw), cos(yaw)), -1.15, 1.15) || 1e-4; body.glance.tilt = clamp(-atan2(it.watching.y - it.y - mix(1.55, 1.12, it.seated), hypot(dx, dz)), -.5, .4); } else { body.glance.yaw = 0; body.glance.tilt = 0; }
      const sitting = it.sits > 0 && it.seat, pose = sitting ? it.pose : it.carries ? 'lamp' : 'stand'; if (sitting && it.sits < 1) { const e = 1 - Math.exp(-dt * 6); body.poseName = it.pose; body.posed = (it.seated - e) / (1 - e); }
      if (it.speaks) { it.word += dt; body.glance.tilt += .055 * sin(it.word * 7.3) + .035 * sin(it.word * 11.9 + 1); } it.grin += clamp(it.smile - it.grin, -dt * 3.2, dt * 5.5); own.uSmile.value = it.grin;
      body.holds = it.carries || it.soup; if (it.sip > .02) body.glance.tilt -= .22 * it.sip; body.update(dt, it.pace, pose, { groundUnder: ground, seat: sitting ? { up: (it.seat.up - it.y) / SIZE } : null });
      { const goal = it.speaks ? .42 + .22 * sin(it.word * 2.3) : 1; it.easy += clamp(goal - it.easy, -dt * 2.2, dt * 1.7); } // while they talk, their hands lift from their knees
      it.cup = clamp(it.cup + (it.soup ? dt : -dt) * 2.2); it.spoon = it.soup && it.sips ? (it.spoon + dt) % 8 : 0; it.sip += ((it.spoon > 3.4 && it.spoon < 5.6 ? 1 : 0) - it.sip) * (1 - Math.exp(-dt * 4)); restHands(); if (it.cup > 0) holdBowl();
      // The sword hangs from the left of the belt. Sitting down, Wren swings it forward along the leg, out of the way of the bench.
      const hips = turned(HIPS, q[0]), S = it.seated, step = body.moving ?? 0, sway = .07 * step * sin(body.phase * 12.566); list[SWORD].position.copy(v[1].set(.158, -.030, .030).applyQuaternion(hips)).add(worldP[HIPS]);
      v[2].set(mix(.16, .20, S), mix(-.88, -.34, S), mix(-.42, .90, S) + sway).normalize(); list[SWORD].quaternion.setFromUnitVectors(DOWN, v[2]);
      list[BOWL].scale.setScalar(it.cup > .5 ? 1 : 1e-4);
      own.uMud.value = it.mud; own.uFill.value = it.fill; own.uGone.value = it.gone; const near = lamp.lit > .01 && hypot(lamp.x - it.x, lamp.z - it.z) < 3; if (near) { v[1].set(lamp.x, lamp.y - .17, lamp.z).applyMatrix4(camera.matrixWorldInverse); own.uLamp.value.set(v[1].x, v[1].y, v[1].z, .50 * min(1, lamp.lit)); } else own.uLamp.value.w = 0;
    },
    dispose() { for (const m of [mesh, lantern]) { m.removeFromParent(); m.geometry.dispose(); m.material.dispose(); } mesh.skeleton.dispose(); },
  };
  return it;
}
