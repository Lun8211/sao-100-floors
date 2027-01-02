// Your hands: in Burr's ruff, and round the feet of a lamb across your shoulders. The shared character has no movement for pulling a dog, so this starts from
// its crouch and moves the hips, the back, the arms and the legs from there. The feet stay where they are.
import * as THREE from 'three';
import { groundAt, clamp, mix } from './land.js';

const { sqrt, max, abs } = Math, SIDES = [['L', 1], ['R', -1]];
const NAMES = ['Pelvis', 'Spine', 'Chest', 'Neck', 'Head', ...SIDES.flatMap(([s]) => ['Arm', 'Forearm', 'Hand', 'Fingers', 'Thumb', 'Thigh', 'Calf', 'Foot', 'Toe'].map(n => n + s)), 'Side1L', 'Side2L', 'Front1L', 'Front2L', 'Back1L', 'Back2L', 'Back1R', 'Back2R'];
// In the crouch the coat stands out like boards. Here it hangs down over the knee and lies on the leg behind. Which way each part goes: out, up, ahead.
const COAT = [['Side1L', 'Side2L', .34, -.90, .22], ['Side2L', 'Side3L', .10, -.98, .12], ['Front1L', 'Front2L', 0, -.72, .60], ['Front2L', 'Front3L', .05, -.98, .10], ['Back1L', 'Back2L', .12, -.84, -.52], ['Back2L', 'Back3L', .10, -.70, -.70], ['Back1R', 'Back2R', -.16, -.70, -.68], ['Back2R', 'Back3R', -.10, -.52, -.84]];
const FIST = { in: .9, up: .30, ahead: .05, palm: .07, thick: .022, curl: 1.7, out: .2 }, UP = new THREE.Vector3(0, 1, 0); // a hand closed round something: which way its fingers go, how far the middle of the palm is from the wrist, how thick it is, how far it closes, and how far out the elbow is
const BACK = ['Spine', 'Chest', 'Neck'], ARMS = SIDES.flatMap(([s]) => ['Arm', 'Forearm', 'Hand', 'Fingers'].map(n => n + s)), ENDS = ['Side3L', 'Front3L', 'Back3L', 'Back3R'];

/** Returns null for the plain stand-in figure, which has too few bones. */
export function createHold(avatar) {
  const find = avatar?.bones?.byName, bone = find instanceof Map ? Object.fromEntries(NAMES.map(n => [n, find.get(n)])) : {};
  if (avatar?.isProceduralRig || NAMES.some(n => !bone[n])) return null; for (const n of ENDS) bone[n] = find.get(n);
  const vector = () => new THREE.Vector3(), two = () => ({ L: vector(), R: vector() }), was = new Map(), q = Array.from({ length: 4 }, () => new THREE.Quaternion()), m = [new THREE.Matrix4(), new THREE.Matrix4()];
  const [a, b, c, to, bent, joint, x, y, z, spot, across, ahead, knees, elbows, thumbs, base] = Array.from({ length: 16 }, vector), palms = two(), fingers = two(), feet = two(), soles = { L: new THREE.Quaternion(), R: new THREE.Quaternion() };
  const at = (n, out) => out.setFromMatrixPosition(bone[n].matrixWorld);
  /** Turn a bone, as seen in the world. */
  function turn(n, by) { const b = bone[n]; b.getWorldQuaternion(q[1]).premultiply(by); b.parent.getWorldQuaternion(q[2]).invert(); b.quaternion.copy(q[2]).multiply(q[1]); b.updateWorldMatrix(false, true); }
  const nod = (n, angle) => turn(n, q[0].setFromAxisAngle(across, angle));
  /** Bend an arm or a leg so that its end comes to `goal`, as near as it can reach. side: where the elbow or knee points. */
  function reach(upper, lower, end, goal, side) {
    at(upper, a); at(lower, b); at(end, c); const l1 = a.distanceTo(b), l2 = b.distanceTo(c); to.subVectors(goal, a); const far = clamp(to.length(), abs(l1 - l2) + .001, l1 + l2 - .003); to.normalize();
    const u = (l1 * l1 - l2 * l2 + far * far) / (2 * far); bent.copy(side).addScaledVector(to, -side.dot(to)).normalize(); joint.copy(a).addScaledVector(to, u).addScaledVector(bent, sqrt(max(0, l1 * l1 - u * u)));
    turn(upper, q[0].setFromUnitVectors(x.subVectors(b, a).normalize(), y.subVectors(joint, a).normalize()));
    at(lower, b); at(end, c); turn(lower, q[0].setFromUnitVectors(x.subVectors(c, b).normalize(), y.copy(a).addScaledVector(to, far).sub(b).normalize()));
  }
  const frame = (out, one, other) => { x.copy(one).normalize(); y.copy(other).addScaledVector(x, -other.dot(x)).normalize(); return out.makeBasis(x, y, z.crossVectors(x, y)); };
  return {
    /** Give the bones back to the ready-made movement. Call this before the character moves on: it doesn't put back a bone it hasn't moved itself. */
    free() { for (const [b, { turned, place }] of was) { b.quaternion.copy(turned); if (place) b.position.copy(place); } was.clear(); },
    /**
     * much: 0 to 1, how far into this pose. pull: how hard you lean back, 0 to 1. grips: { L, R }, where in the world your hands hold on.
     * `body` faces +z, with your left on the +x side.
     */
    take(body, much, pull, grips) {
      if (much <= 0) return; body.updateMatrixWorld(true); base.setFromMatrixPosition(body.matrixWorld);
      for (const n of NAMES) was.set(bone[n], { turned: bone[n].quaternion.clone(), place: n === 'Pelvis' ? bone[n].position.clone() : null });
      across.setFromMatrixColumn(body.matrixWorld, 0).normalize(); ahead.setFromMatrixColumn(body.matrixWorld, 2).normalize();
      // One foot flat in front, the other behind on its toes, both on the slope as it is there.
      const put = (out, side, up, on) => { out.copy(base).addScaledVector(across, side).addScaledVector(ahead, on); out.y = groundAt(out.x, out.z) + up; };
      at('FootL', a); bone.FootL.getWorldQuaternion(soles.L); put(feet.L, .165, a.y - base.y, .325); put(feet.R, -.130, .118, -.50);
      // Hips: down, and back as you pull. Then the back bends forward until your arms are as straight as they should be.
      const hips = bone.Pelvis; at('Pelvis', spot).addScaledVector(ahead, mix(.060, -.200, pull)); spot.y += mix(-.030, -.105, pull); hips.position.copy(hips.parent.worldToLocal(spot)); hips.updateWorldMatrix(false, true);
      for (const [s, k] of SIDES) { fingers[s].copy(ahead).multiplyScalar(.80).addScaledVector(across, -.12 * k); fingers[s].y -= .55; fingers[s].normalize(); palms[s].copy(grips[s]).addScaledVector(fingers[s], -.075); } // the wrist stops a little short of the place you hold, so the fingers are in his hair
      let bow = 0; for (let i = 0; i < 5; i++) {
        let short = 0; for (const [s] of SIDES) { at('Arm' + s, a); at('Forearm' + s, b); at('Hand' + s, c); short += (a.distanceTo(palms[s]) - (a.distanceTo(b) + b.distanceTo(c)) * mix(.90, .985, pull)) / 2; }
        const more = clamp(short * 2, -.3 - bow, mix(.80, .74, pull) - bow); bow += more; nod('Spine', more * .55); nod('Chest', more * .45);
      }
      nod('Neck', -bow * .30); nod('Head', -bow * .28 - .12 * pull);
      knees.copy(ahead).addScaledVector(across, .25); knees.y += .55; reach('ThighL', 'CalfL', 'FootL', feet.L, knees);
      knees.copy(ahead).multiplyScalar(.6).addScaledVector(across, -.18); knees.y -= .8; reach('ThighR', 'CalfR', 'FootR', feet.R, knees);
      for (const [n, end, out, up, on] of COAT) { at(n, a); at(end, b).sub(a).normalize(); turn(n, q[0].setFromUnitVectors(b, c.copy(across).multiplyScalar(out).addScaledVector(ahead, on).setY(up).normalize())); }
      bone.FootL.quaternion.copy(bone.FootL.parent.getWorldQuaternion(q[2]).invert()).multiply(soles.L); bone.FootL.updateWorldMatrix(false, true);
      at('FootR', a); at('ToeR', b).sub(a).normalize(); turn('FootR', q[0].setFromUnitVectors(b, c.copy(ahead).multiplyScalar(.62).setY(-.80).normalize()));
      for (const [s, k] of SIDES) {
        elbows.copy(across).multiplyScalar(.75 * k); elbows.y -= .5; reach('Arm' + s, 'Forearm' + s, 'Hand' + s, palms[s], elbows);
        thumbs.set(0, 1, 0).addScaledVector(ahead, .4).addScaledVector(across, -.25 * k); at('Hand' + s, a); at('Fingers' + s, b).sub(a); at('Thumb' + s, spot).sub(a); frame(m[0], b, spot); frame(m[1], fingers[s], thumbs); turn('Hand' + s, q[0].setFromRotationMatrix(m[1].multiply(m[0].transpose())));
        at('Hand' + s, a); at('Thumb' + s, spot).sub(a).normalize(); turn('Fingers' + s, q[0].setFromAxisAngle(spot, -.95 * k)); // they close on it
      }
      ready(much);
    },
    /** Both hands hold what lies across your shoulders, or what you are lifting. much: 0 to 1. grips: { L, R }, where in the world. bends: you may bend down to reach it.
     *  firm: 0 to 1, how far your hands have closed round its legs, which run through them from `up` down. */
    shoulder(body, much, grips, bends = false, firm = 0, up = null) {
      if (much <= 0) return; for (const n of [...BACK, ...ARMS]) was.set(bone[n], { turned: bone[n].quaternion.clone(), place: null });
      across.setFromMatrixColumn(body.matrixWorld, 0).normalize(); ahead.setFromMatrixColumn(body.matrixWorld, 2).normalize();
      if (bends) { let bow = 0; for (let i = 0; i < 5; i++) { let short = 0; for (const [s] of SIDES) { at('Arm' + s, a); at('Forearm' + s, b); at('Hand' + s, c); short += (a.distanceTo(grips[s]) - (a.distanceTo(b) + b.distanceTo(c)) * .94) / 2; } const more = clamp(short * 2, -bow, .48 - bow); bow += more; nod('Spine', more * .55); nod('Chest', more * .45); } nod('Neck', -bow * .25); }
      for (const [s, k] of SIDES) {
        fingers[s].copy(ahead).multiplyScalar(.30).addScaledVector(across, -.55 * k); fingers[s].y += .62; thumbs.copy(ahead).multiplyScalar(-.3).addScaledVector(across, -.5 * k); thumbs.y += .5; palms[s].copy(grips[s]);
        if (firm > 0) { // the back of the hand to the front, the legs across the palm, and the fingers round behind them
          thumbs.lerp(up[s], firm); fingers[s].lerp(c.copy(across).multiplyScalar(-FIST.in * k).addScaledVector(ahead, FIST.ahead).addScaledVector(UP, FIST.up), firm); fingers[s].addScaledVector(thumbs, -fingers[s].dot(thumbs) / thumbs.lengthSq()); fingers[s].normalize();
          palms[s].addScaledVector(fingers[s], -FIST.palm * firm).addScaledVector(c.crossVectors(fingers[s], thumbs).normalize(), -FIST.thick * k * firm);
        } fingers[s].normalize();
        elbows.copy(across).multiplyScalar(mix(.62, FIST.out, firm) * k).addScaledVector(ahead, -.12); elbows.y -= .8; reach('Arm' + s, 'Forearm' + s, 'Hand' + s, palms[s], elbows);
        at('Hand' + s, a); at('Fingers' + s, b).sub(a); at('Thumb' + s, spot).sub(a); frame(m[0], b, spot); frame(m[1], fingers[s], thumbs); turn('Hand' + s, q[0].setFromRotationMatrix(m[1].multiply(m[0].transpose())));
        at('Hand' + s, a); at('Thumb' + s, spot).sub(a).normalize(); turn('Fingers' + s, q[0].setFromAxisAngle(spot, -mix(1.15, FIST.curl, firm) * k));
      }
      ready(much);
    },
  };
  function ready(much) { // part of the way from the ready-made movement to this one
      if (much < 1) for (const [b, { turned, place }] of was) { b.quaternion.copy(q[3].copy(turned).slerp(b.quaternion, much)); if (place) b.position.lerpVectors(place, spot.copy(b.position), much); }
  }
}
