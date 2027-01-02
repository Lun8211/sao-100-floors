// Halden, the old shepherd: 67, thin, a little bent, in a wool coat with patches on its patches and boots
// with very thick soles. Floor 1's people kit (wilds/people) gives the body, the face and the walk; this
// file bends his back and puts his hand on the crook. Shape: halden-shape.js. Colours: halden-look.js.
import * as THREE from 'three';
import { dress } from '../../floor-001/wilds/people/wardrobe.js';
import { KitBody } from '../../floor-001/wilds/people/kit-body.js';
import { openPeople } from './people.js';
import { tailor, SOLE, CROOK } from './halden-shape.js';
import { haldenMaterial } from './halden-look.js';
import { groundAt, clamp, mix, smooth } from './land.js';

const { sin, cos, exp, atan2, hypot, min, max, abs, sqrt, PI } = Math;
const SIZE = .97, BEND = .19, OLD = .24; // how tall next to the kit's people, how far his back is bent (radians), and how much of the old man's walk he has
// Coat and skirt differ by a hair in colour: that is how halden-shape.js tells the two apart.
const LOOK = {
  face: { eyes: '#4c5654', age: 1 }, build: .86, stoop: BEND, skin: '#a9724e', hair: '#cbc6bb', hairStyle: 'short', beard: { color: '#c9c3b7', length: .03 },
  top: '#7f715b', legs: '#4d473c', boots: '#43332a', bootHeight: .32, hem: { color: '#7d6f59', length: .5, open: true }, belt: '#4a3524', scarf: '#65594a',
};
const X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0), Z = new THREE.Vector3(0, 0, 1), v = Array.from({ length: 9 }, () => new THREE.Vector3()), q = Array.from({ length: 4 }, () => new THREE.Quaternion()), basis = new THREE.Matrix4();

// His own walk: mostly the kit's ordinary one with some of its old man's in it, and the old man's left hand
// behind the back. Both begin as the left foot comes down, so they can be mixed frame by frame.
function ownWalk({ bones, clips: { walk, walk_old: old } }) {
  if (walk.frames !== old.frames) return walk; const n = bones.length, turns = new Int16Array(walk.turns.length), hips = walk.hips.map((v, i) => mix(v, old.hips[i], OLD)), left = bones.map(b => /_L_(Shoulder|UpperArm|LowerArm|Hand|Thumb|Index|Middle|Ring|Little)/.test(b));
  for (let i = 0; i < turns.length; i += 4) { const a = walk.turns, b = old.turns, t = left[i / 4 % n] ? 1 : OLD, sign = a[i] * b[i] + a[i + 1] * b[i + 1] + a[i + 2] * b[i + 2] + a[i + 3] * b[i + 3] < 0 ? -1 : 1, q = [0, 1, 2, 3].map(k => mix(a[i + k], sign * b[i + k], t)), long = 32767 / hypot(...q); for (let k = 0; k < 4; k++) turns[i + k] = q[k] * long; }
  return { frames: walk.frames, stride: mix(walk.stride, old.stride, OLD), turns, hips };
}

/** Downloads the kit and makes him. fine: false gives the lighter figure meant for phones. */
export async function createHalden({ fine = true } = {}) {
  const [wardrobe, motion] = await openPeople(fine);
  motion.clips.halden = ownWalk(motion);
  const outfit = tailor(dress(wardrobe, 'halden', LOOK), wardrobe, { fine }), body = new KitBody({ outfit, motion, material: haldenMaterial(wardrobe.material), seed: .37, name: 'Halden', size: SIZE, stoop: BEND, stance: 'stand_cane', gait: { walk: 'halden' } });
  const { mesh, list, worldQ, worldP, index } = body, bones = outfit.bones, at = name => index.get('J_Bip_' + name), crook = index.get('Crook');
  mesh.castShadow = mesh.receiveShadow = true; mesh.rotation.order = 'YXZ'; body.holds = true;
  const SPINE = ['C_Spine', 'C_Chest', 'C_UpperChest'].map(at), NECK = [['C_Neck', .38], ['C_Head', .34]].map(([n, k]) => [at(n), k]), ARM = ['R_Shoulder', 'R_UpperArm', 'R_LowerArm', 'R_Hand'].map(at), LEFT = ['L_Shoulder', 'L_UpperArm', 'L_LowerArm', 'L_Hand'].map(at);

  // Where a bone is now, worked out from the one it hangs on; and turning it, as seen from the body.
  const carry = i => { const p = bones[i].p; worldQ[i].copy(worldQ[p]).multiply(list[i].quaternion); worldP[i].copy(list[i].position).applyQuaternion(worldQ[p]).add(worldP[p]); };
  const turn = (i, by) => { worldQ[i].premultiply(by); list[i].quaternion.copy(worldQ[bones[i].p]).invert().multiply(worldQ[i]); };

  // His right hand stays closed: four fingers round the wood and the thumb over them. Worked out with his
  // arms held out to the sides, where that hand points along -x, its palm faces down and its thumb ahead.
  const fist = [];
  {
    const none = new THREE.Quaternion(), rest = n => body.restWorld[at(n)], place = n => body.restAt[at(n)];
    const set = (name, parent, now, before) => fist.push([at(name), rest(parent).clone().invert().multiply(before.clone().invert()).multiply(now).multiply(rest(name))]);
    for (const [finger, ...bends] of [['Index', 1.26, 1.36, .66], ['Middle', 1.38, 1.42, .74], ['Ring', 1.42, 1.46, .78], ['Little', 1.42, 1.44, .80]]) {
      let before = none, parent = 'R_Hand', all = 0; bends.forEach((by, k) => { all += by; const now = new THREE.Quaternion().setFromAxisAngle(Z, all), name = `R_${finger}${k + 1}`; set(name, parent, now, before); before = now; parent = name; });
    }
    let before = none, parent = 'R_Hand'; [[-.52, -.80, .30], [-.90, -.42, -.02], [-.90, .40, -.12]].forEach((to, k) => {
      const name = `R_Thumb${k + 1}`, from = place(k < 2 ? `R_Thumb${k + 2}` : 'R_Thumb3_end').clone().sub(place(name)).normalize(), now = new THREE.Quaternion().setFromUnitVectors(from, new THREE.Vector3(...to).normalize()); set(name, parent, now, before); before = now; parent = name;
    });
  }
  const FIST = new THREE.Vector3(-.058, -.027, .004); // from the wrist to the middle of that fist

  // The crook stands still on the ground while he walks past it, and swings forward in time for his left foot.
  // tip: where its foot is, in the body's own measure. at: where that is on the hill.
  const staff = { tip: new THREE.Vector3(-.36, 0, .46), up: new THREE.Vector3(.045, 1, -.075).normalize(), hook: .35, at: null, swing: 0, from: { x: 0, z: 0 }, late: 0 }, hand = new THREE.Vector3();
  const LIFTS = .58, AHEAD = .50; // when it leaves the ground (a share of two steps), and how far in front of him it comes down
  function moveCrook(dt, toHill, toBody) {
    const walking = body.pace > .35, S = him.seated, home = [mix(-.36, -.27, S), mix(.46, .64, S)], stride = motion.clips.halden.stride * .985;
    if (!staff.at) staff.at = toHill(...home);
    let goal = home, u = 0;
    if (walking) { const t = body.phase; if (t >= LIFTS) { if (staff.swing <= 0) staff.from = { ...staff.at }; staff.swing = u = (t - LIFTS) / (1 - LIFTS); goal = [-.35, AHEAD + stride * (1 - t)]; } else { if (staff.swing > 0) staff.at = toHill(-.35, AHEAD - stride * t); staff.swing = 0; } }
    else { // standing or sitting: only put it somewhere better if it is out of place
      const [x, z] = toBody(staff.at), off = hypot(x - home[0], z - home[1]); staff.late = off > .16 ? staff.late + dt : 0;
      if (staff.swing <= 0 && (staff.late > .35 || off > .42)) { staff.from = { ...staff.at }; staff.swing = 1e-3; } if (staff.swing > 0) { staff.swing += dt / .62; if (staff.swing >= 1) { staff.at = toHill(...home); staff.swing = 0; staff.late = 0; } } u = staff.swing;
    }
    if (u > 0) { const e = smooth(u, 0, 1), to = toHill(...goal); staff.at = { x: mix(staff.from.x, to.x, e), z: mix(staff.from.z, to.z, e) }; }
    const [x, z] = toBody(staff.at); staff.tip.set(x, 0, z); staff.high = .075 * sin(PI * min(1, u));
    const step = walking ? cos(2 * PI * body.phase) : 0, w = smooth(body.pace, .2, .8); hand.set(mix(mix(-.30, -.285, S), -.31, w), 0, mix(mix(.375, .43, S), .27 + .075 * step, w));
  }
  function bend() {
    const much = BEND + .42 * sin(PI * him.seated) * (him.seated < 1 ? 1 : 0) + (.20 + .50 * him.touches) * smooth(him.low, .3, 1); // leaning forward to sit down and to get up, and over what he kneels by
    for (const i of SPINE) { carry(i); turn(i, q[0].setFromAxisAngle(X, much / 3)); }
    for (const [i, k] of NECK) { carry(i); turn(i, q[0].setFromAxisAngle(X, -much * k)); }
    carry(LEFT[0]); carry(LEFT[1]); turn(LEFT[1], q[0].setFromAxisAngle(X, -BEND * .9 * (1 - him.seated))); // his other hand stays on the small of his back
  }
  /** His left hand goes down to what he is looking at. */
  const target = new THREE.Vector3(), felt = Array.from({ length: 6 }, () => new THREE.Vector3());
  function touch(floor, toBody) {
    if (him.touches <= 0) return; LEFT.forEach(carry); const [, upper, lower, palm] = LEFT, S = worldP[upper], E = worldP[lower], W = worldP[palm], [goal, along, bent, joint, a, b] = felt;
    const [x, z] = toBody(target); goal.copy(W).lerp(a.set(x, (target.y - floor) / SIZE, z), smooth(him.touches, 0, 1)); const l1 = S.distanceTo(E), l2 = E.distanceTo(W); along.subVectors(goal, S); const far = clamp(along.length() - .07, abs(l1 - l2) + .001, l1 + l2 - .004); along.normalize(); // the wrist stops a hand's length short
    const u = (l1 * l1 - l2 * l2 + far * far) / (2 * far); bent.set(.8, -.1, -.5); bent.addScaledVector(along, -bent.dot(along)).normalize(); joint.copy(S).addScaledVector(along, u).addScaledVector(bent, sqrt(max(0, l1 * l1 - u * u)));
    turn(upper, q[0].setFromUnitVectors(a.subVectors(E, S).normalize(), b.subVectors(joint, S).normalize())); carry(lower); carry(palm);
    turn(lower, q[0].setFromUnitVectors(a.subVectors(W, E).normalize(), b.copy(S).addScaledVector(along, far).sub(E).normalize())); carry(palm);
  }
  /** Close his right hand round the crook. */
  function hold() {
    ARM.forEach(carry); const [, upper, lower, palmBone] = ARM, reach = worldP[upper].distanceTo(worldP[lower]) + worldP[lower].distanceTo(worldP[palmBone]) - .012, [grip, palm, wrist, along, bent, joint, a, b] = v;
    for (let k = 0; k < 4; k++) { // lean the crook until the hollow is where his hand can reach it
    staff.up.set(hand.x - staff.tip.x, CROOK.grip / SIZE, hand.z - staff.tip.z).normalize(); grip.copy(staff.tip).addScaledVector(staff.up, CROOK.grip / SIZE);
    palm.set(1, 0, .12); palm.addScaledVector(staff.up, -palm.dot(staff.up)).normalize(); // palm against the wood, thumb side up
    basis.makeBasis(b.crossVectors(staff.up, palm), a.copy(palm).negate(), staff.up); q[1].setFromRotationMatrix(basis); const way = q[1];
    wrist.copy(FIST).applyQuaternion(way).negate().add(grip);
    const over = wrist.distanceTo(worldP[upper]) - reach; if (over <= 0) break; hand.addScaledVector(a.subVectors(worldP[upper], wrist).normalize(), over * 1.2);
    }
    const way = q[1];
    const S = worldP[upper], E = worldP[lower], W = worldP[palmBone], l1 = S.distanceTo(E), l2 = E.distanceTo(W); along.subVectors(wrist, S); const far = clamp(along.length(), abs(l1 - l2) + .001, l1 + l2 - .002); along.normalize(); wrist.copy(S).addScaledVector(along, far);
    const u = (l1 * l1 - l2 * l2 + far * far) / (2 * far); bent.set(-.75, -.55, -.75); bent.addScaledVector(along, -bent.dot(along)).normalize(); joint.copy(S).addScaledVector(along, u).addScaledVector(bent, sqrt(max(0, l1 * l1 - u * u)));
    turn(upper, q[0].setFromUnitVectors(a.subVectors(E, S).normalize(), b.subVectors(joint, S).normalize())); carry(lower); carry(palmBone);
    turn(lower, q[0].setFromUnitVectors(a.subVectors(W, E).normalize(), b.subVectors(wrist, E).normalize())); carry(palmBone);
    worldQ[palmBone].copy(way).multiply(body.restWorld[palmBone]); list[palmBone].quaternion.copy(worldQ[lower]).invert().multiply(worldQ[palmBone]);
    for (const [i, turned] of fist) list[i].quaternion.copy(turned);
  }
  function plantCrook() {
    list[crook].position.copy(staff.tip); list[crook].quaternion.setFromUnitVectors(Y, staff.up).multiply(q[0].setFromAxisAngle(Y, staff.hook)); list[crook].scale.setScalar(1 / SIZE);
  }

  const him = {
    // x, z: where his feet are. sits: 0 standing, 1 sitting. seat: the stone he sits on { up: how high its top is }.
    mesh, body, staff, x: 0, z: 0, y: 0, facing: 0, r: .34, pace: 0, lying: 0, kind: 'halden', triangles: outfit.geometry.index.count / 3, sits: 0, seated: 0, wantsSeat: null, speaks: 0, kneels: false, low: 0, touch: null, touches: 0, // kneels: he wants to. low: how far down he is. touch: { x, y, z }, where his left hand goes
    /** Look toward a point { x, y, z }, or null to look about by himself. */
    watching: null,
    put(x, z, facing) { Object.assign(him, { x, z, facing, pace: 0, sits: 0, seated: 0, wantsSeat: null, kneels: false, low: 0, touch: null, touches: 0 }); staff.at = null; staff.swing = 0; body.pace = 0; body.posed = 0; },
    update(dt) {
      him.sits = clamp(him.sits + (him.wantsSeat ? dt / 2.3 : -dt / 1.9)); him.seated = smooth(him.sits, .04, .96); if (him.wantsSeat) him.seat = him.wantsSeat; him.low = clamp(him.low + (him.kneels && him.sits <= 0 ? dt / 1.9 : -dt / 1.8));
      if (him.touch) { const e = him.touches > 0 ? 1 - exp(-dt * 7) : 1; target.x += (him.touch.x - target.x) * e; target.y += (him.touch.y - target.y) * e; target.z += (him.touch.z - target.z) * e; } him.touches = clamp(him.touches + (him.touch ? dt / .9 : -dt / .8));
      const s = sin(him.facing), c = cos(him.facing), back = .375 * him.seated, ox = him.x - s * back, oz = him.z - c * back; // he sits back; his feet stay where they were
      const toHill = (x, z) => ({ x: ox + (c * x + s * z) * SIZE, z: oz + (-s * x + c * z) * SIZE }), toBody = ({ x, z }) => [(c * (x - ox) - s * (z - oz)) / SIZE, (s * (x - ox) + c * (z - oz)) / SIZE], ground = (x, z) => { const p = toHill(x, z); return groundAt(p.x, p.z); };
      him.y = groundAt(him.x, him.z); const floor = him.y + SOLE * SIZE; mesh.position.set(ox, floor, oz); mesh.rotation.y = him.facing;
      if (him.watching) { const dx = him.watching.x - ox, dz = him.watching.z - oz, yaw = atan2(dx, dz) - him.facing; body.glance.yaw = clamp(atan2(sin(yaw), cos(yaw)), -1.1, 1.1) || 1e-4; body.glance.tilt = clamp(-atan2(him.watching.y - him.y - mix(mix(1.58, 1.15, him.seated), 1.05, him.low), hypot(dx, dz)), -.5, .5); } else { body.glance.yaw = 0; body.glance.tilt = 0; }
      if (him.speaks > 0) { him.speaks -= dt; body.glance.tilt += .15 * sin(him.speaks * 10.5) * min(1, him.speaks * 2); } // his head moves a little with the words
      const sitting = him.sits > 0 && him.seat; if (sitting) { const e = 1 - exp(-dt * 6); body.poseName = 'sit'; body.posed = (him.seated - e) / (1 - e); } // the kit sits down in half a second; he takes his time
      const knelt = !sitting && him.low > 0; if (knelt) { const e = 1 - exp(-dt * 6); body.poseName = 'tend'; body.posed = (smooth(him.low, .03, .97) - e) / (1 - e); }
      body.update(dt, him.pace, sitting ? 'sit' : knelt ? 'tend' : 'stand', { groundUnder: (x, z) => (ground(x, z) - him.y) / SIZE, seat: sitting ? { up: (him.seat.up - floor) / SIZE } : null });
      moveCrook(dt, toHill, toBody); bend(); touch(floor, toBody); staff.tip.y = (ground(staff.tip.x, staff.tip.z) - him.y) / SIZE - SOLE + staff.high; hold(); plantCrook();
    },
    dispose() { mesh.removeFromParent(); mesh.geometry.dispose(); mesh.material.dispose(); mesh.skeleton.dispose(); },
  };
  return him;
}
