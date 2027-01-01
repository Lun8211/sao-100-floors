/**
 * How the walkers of walker.js move: a walk whose feet stay where they are set down, sitting on a bench or a stool, a hand that reaches for something. ai_assisted: true
 * All of it turns the eleven bones of shared/models/rig-loader.js after its own updatePose(). Metres, seconds, radians; front of a body = +Z, its left = +X.
 */
import * as THREE from 'three';

const LEG = 0.48; const SHIN = 0.26; const THIGH = LEG - SHIN; const FLESH = 0.09;   // of the height, as the skeleton has them; metres from the seat up to the hip joint
const TALL = 1.72;
const smooth = (p) => { const k = Math.min(1, Math.max(0, p)); return k * k * (3 - 2 * k); };

/** Length of one step at this pace, metres. */
export const stepLength = (pace) => Math.min(0.86, 0.34 + 0.27 * pace);
/** How far the walk goes on for a metre: add `metres * strideOf(pace)` to `phase`. */
export const strideOf = (pace) => Math.PI / stepLength(pace);
const REST = 0.4;                // radians the lower arm of these models points forward when no bone is turned
const RUNS = 2.6;                // from this pace on the run of the shared skeleton is the better one

/** `phase`: see strideOf(); `run`: what updatePose() of the shared skeleton gets for a fast pace. */
export function walkPose(rig, { pace, phase, time, run = 0 }) {
  if (pace > RUNS) { rig.updatePose({ speed: run, walkPhase: phase, time }); return; }
  rig.updatePose({ speed: 0, walkPhase: 0, time });
  const w = smooth(pace / 0.45); if (w <= 0) return;
  const { hips, spine, head, leftArm, leftForeArm, rightArm, rightForeArm, leftUpperLeg, leftLowerLeg, rightUpperLeg, rightLowerLeg } = rig.bones;
  const s = Math.sin(phase); const c = Math.cos(phase); const leg = LEG * TALL; const swing = Math.asin(Math.min(0.6, stepLength(pace) / 2 / leg)) * w;
  hips.position.y -= leg * (1 - Math.cos(swing * s)); hips.position.x = -c * 0.012 * w; hips.rotation.y = -s * 0.1 * w; hips.rotation.z = c * 0.02 * w;
  spine.rotation.x += 0.035 * w; spine.rotation.y = s * 0.15 * w; head.rotation.y -= s * 0.05 * w;
  for (const [upper, lower, side] of [[leftUpperLeg, leftLowerLeg, 1], [rightUpperLeg, rightLowerLeg, -1]]) {
    const lift = Math.max(0, side * c) ** 1.4 * w;    // this leg swings forward, with a bent knee
    upper.rotation.x = -side * s * swing - lift * 0.3; lower.rotation.x = lift * 0.82 + 0.05 * w;
  }
  for (const [arm, fore, side, name] of [[leftArm, leftForeArm, 1, 'left'], [rightArm, rightForeArm, -1, 'right']]) {
    const front = (1 - side * s) / 2;                 // 0 = this arm is behind, 1 = in front, always against the leg of its side
    if (rig.still?.includes(name)) { arm.rotation.x += side * s * 0.14 * w; fore.rotation.x -= (0.04 + front * 0.09) * w; continue; }   // arms.js
    // it hangs down and swings from the shoulder, further at a faster pace; the elbow hardly bends
    arm.rotation.x += side * s * (0.24 + 0.1 * Math.min(2, pace)) * w; fore.rotation.x += (REST - 0.1 - front * 0.26 - fore.rotation.x) * w;
  }
}

/** `k`: 0 = stands, 1 = sits; `high`: of the seat; `feet`: height of what the feet rest on. Call it after the pose of standing. */
export function sitPose(rig, k, { high = 0.475, feet = 0, spread = 0.1 } = {}) {
  if (k <= 0) return; const { hips, spine, head, leftUpperLeg, leftLowerLeg, rightUpperLeg, rightLowerLeg } = rig.bones; const p = smooth(k);
  const joint = high + FLESH; const slope = Math.asin(Math.min(0.9, Math.max(-0.4, (joint - feet - SHIN * TALL) / (THIGH * TALL)))); const bend = Math.PI / 2 - slope;
  hips.position.y += (joint + 0.02 * TALL - hips.position.y) * p; const lean = Math.sin(p * Math.PI) * 0.42; spine.rotation.x += lean + 0.05 * p; head.rotation.x -= lean * 0.6;
  for (const [upper, lower, side] of [[leftUpperLeg, leftLowerLeg, 1], [rightUpperLeg, rightLowerLeg, -1]]) { upper.rotation.x = -bend * p; upper.rotation.z += side * spread * p; lower.rotation.x = (bend - 0.06 * side) * p; }
}

const a = new THREE.Vector3(); const b = new THREE.Vector3(); const c = new THREE.Vector3(); const was = new THREE.Quaternion(); const turn = new THREE.Quaternion(); const up = new THREE.Quaternion();
/** Turn `bone` so that the point `end` that it carries lies in the direction of `goal`. */
function aim(bone, end, goal, share) {
  bone.getWorldPosition(a); b.copy(end()).sub(a).normalize(); c.copy(goal).sub(a).normalize(); turn.setFromUnitVectors(b, c);
  bone.getWorldQuaternion(was); bone.parent.getWorldQuaternion(up).invert(); bone.quaternion.slerp(up.multiply(turn.multiply(was)), share); bone.updateMatrixWorld(true);
}
const elbow = new THREE.Vector3(); const way = new THREE.Vector3(); const pole = new THREE.Vector3(); const from = new THREE.Vector3(); const hold = new THREE.Vector3(); const at = new THREE.Vector3();
/** Shoulder and elbow so that the hand comes to `goal` (world); the elbow goes toward `out`. `share`: 0 = as the movement has it, 1 = there. */
export function reach({ upper, fore, hand }, goal, out, share = 1) {
  if (share <= 0) return;
  const palm = () => hand.getWorldPosition(at); upper.updateWorldMatrix(true, true); upper.getWorldPosition(from); fore.getWorldPosition(elbow); const l1 = from.distanceTo(elbow); const l2 = elbow.distanceTo(palm());
  way.copy(goal).sub(from); const far = Math.min(way.length(), (l1 + l2) * 0.995); way.normalize(); const k = Math.max(-1, Math.min(1, (l1 * l1 + far * far - l2 * l2) / (2 * l1 * far)));
  pole.copy(out).addScaledVector(way, -out.dot(way)).normalize(); elbow.copy(from).addScaledVector(way, l1 * k).addScaledVector(pole, l1 * Math.sqrt(1 - k * k));
  hold.copy(goal); aim(upper, () => fore.getWorldPosition(at), elbow, share); aim(fore, palm, hold, share);
}
export const armsOf = (rig) => ({ left: { upper: rig.bones.leftArm, fore: rig.bones.leftForeArm, hand: rig.leftHandSocket }, right: { upper: rig.bones.rightArm, fore: rig.bones.rightForeArm, hand: rig.rightHandSocket } });
