/**
 * Arms for the people of villagers.js whose hands hang close to the body. The skeleton of shared/models/rig-loader.js looks for an arm by its distance from the middle,
 * and gives everything below the hips to the legs: fingers of these two then stretch between arm, bag and apron. Here the arm is found along its real bones. ai_assisted: true
 * All numbers are parts of the height, measured on the models in their rest pose. `ranger` and `guard` hold their arms away from the body and need none of this;
 * the arms of `traveller` and `smith` are not whole under cape, bag and apron: those keep them down.
 */
import * as THREE from 'three';

// [x, y, z, half width to the side, half width to the front] from the shoulder over elbow, wrist and palm to the finger tips; x counts away from the middle
const WOMAN = [[0.11, 0.75, -0.03, 0.045, 0.05], [0.123, 0.615, -0.035, 0.036, 0.045], [0.142, 0.53, -0.005, 0.024, 0.03], [0.153, 0.47, 0.034, 0.022, 0.036], [0.158, 0.425, 0.046, 0.024, 0.038]];
const ARMS = {
  townswoman: { left: WOMAN, right: WOMAN },
  merchant: { right: [[0.11, 0.75, 0, 0.045, 0.045], [0.123, 0.62, 0.005, 0.034, 0.045], [0.142, 0.54, 0.035, 0.03, 0.04], [0.144, 0.485, 0.055, 0.028, 0.04], [0.13, 0.425, 0.07, 0.03, 0.04]] },   // the left hand is behind the big bag
};
/** Arms that keep down and swing little: they are not whole on the model. */
const STILL = { merchant: ['left'], traveller: ['left', 'right'], smith: ['left', 'right'] };
const HANG = 0.09;               // how far an arm turns to the body from the rest pose; the shared pose turns it much more
const smooth = (v, a, b) => { const k = Math.min(1, Math.max(0, (v - a) / (b - a))); return k * k * (3 - 2 * k); };

/** How far a point is from the middle line of the arm: 1 = on the skin. */
function away(line, x, y, z) {
  let best = 9;
  for (let i = 1; i < line.length; i++) {
    const a = line[i - 1]; const b = line[i]; const dx = b[0] - a[0]; const dy = b[1] - a[1]; const dz = b[2] - a[2]; const t = Math.min(1, Math.max(0, ((x - a[0]) * dx + (y - a[1]) * dy + (z - a[2]) * dz) / (dx * dx + dy * dy + dz * dz)));
    const rx = a[3] + (b[3] - a[3]) * t; const rz = a[4] + (b[4] - a[4]) * t; best = Math.min(best, Math.hypot((x - a[0] - dx * t) / rx, (y - a[1] - dy * t) / rz, (z - a[2] - dz * t) / rz));
  }
  return best;
}

/** Call it once for a new body. `rig.still`: the sides whose arm has to keep down. */
export function bindArms(rig, kind, tall) {
  const arms = ARMS[kind] ?? {}; const { bones } = rig; rig.still = STILL[kind] ?? []; if (!ARMS[kind] && !rig.still.length) return;
  for (const bone of Object.values(bones)) bone.rotation.set(0, 0, 0);   // back to the rest pose of the model; the builder has already moved it
  bones.hips.position.set(0, 0.5 * tall, 0);
  rig.group.traverse((mesh) => {
    if (!mesh.isSkinnedMesh) return; const { position, skinIndex, skinWeight } = mesh.geometry.attributes; const share = new Float32Array(position.count);
    for (let v = 0; v < position.count; v++) {
      const x = position.getX(v) / tall; const y = position.getY(v) / tall; const z = position.getZ(v) / tall; const side = x >= 0 ? 'left' : 'right'; if (!arms[side] || y > 0.72) continue;
      const old = [0, 1, 2, 3].map((k) => [skinIndex.getComponent(v, k), skinWeight.getComponent(v, k)]); const was = old.reduce((sum, [bone, w]) => sum + (bone >= 3 && bone <= 6 ? w : 0), 0);
      const d = away(arms[side], Math.abs(x), y, z); const mine = y < 0.6 ? Number(d < 1.1) : 1 - smooth(d, 0.95, 1.2);   /* below the elbow a point is of the arm or not: nothing in between that could stretch */ const upper = smooth(y, 0.64, 0.71); const arm = mine + (was - mine) * upper; const fore = 1 - smooth(y, 0.57, 0.66); share[v] = y < 0.66 ? arm : 0;
      // the rest of the point goes with the body as if there were no arm
      const chest = smooth(y, 0.49, 0.59); const leg = 1 - smooth(y, 0.36, 0.49); const low = y < 0.48; const first = side === 'left' ? 3 : 5; const body = 1 - arm;
      if (low && arm < 0.5) { const knee = 1 - smooth(y, 0.2, 0.3); const thigh = side === 'left' ? 7 : 9; if (arm > 0 || was > 0) { skinIndex.setXYZW(v, 0, thigh, thigh + 1, 0); skinWeight.setXYZW(v, 1 - leg, leg * (1 - knee), leg * knee, 0); } share[v] = 0; continue; }
      const put = low ? 1 : arm; skinIndex.setXYZW(v, first, first + 1, 1, 0); skinWeight.setXYZW(v, put * (1 - fore), put * fore, low ? 0 : body * chest, low ? 0 : body * (1 - chest)); share[v] = low ? 1 : share[v];
    }
    // where the hand grew together with bag or apron the surface is cut
    const { index } = mesh.geometry; if (!index) return; const keep = [];
    for (let i = 0; i < index.count; i += 3) { const t = [index.getX(i), index.getX(i + 1), index.getX(i + 2)]; const w = t.map((v) => share[v]); if (Math.max(...w) - Math.min(...w) < (Math.min(...t.map((v) => position.getY(v))) > 0.6 * tall ? 0.6 : 0.3)) keep.push(...t); }
    mesh.geometry.setIndex(keep);
  });
  // the bones go where the arms are
  for (const side of Object.keys(arms)) {
    const s = side === 'left' ? 1 : -1; const [shoulder, elbow, , palm] = arms[side].map(([x, y, z]) => new THREE.Vector3(x * s, y, z).multiplyScalar(tall)); const upper = bones[`${side}Arm`]; const fore = bones[`${side}ForeArm`];
    rig.group.updateMatrixWorld(true); upper.position.copy(upper.parent.worldToLocal(shoulder.clone())); fore.position.copy(elbow).sub(shoulder); (s > 0 ? rig.leftHandSocket : rig.rightHandSocket).position.copy(palm).sub(elbow);
  }
  rig.group.updateMatrixWorld(true); rig.skeleton.calculateInverses();
  const plain = rig.updatePose; rig.updatePose = (pose) => { plain(pose); bones.leftArm.rotation.z = -HANG; if (!['attack', 'skill'].includes(pose.attackType)) bones.rightArm.rotation.z = HANG; };
}
