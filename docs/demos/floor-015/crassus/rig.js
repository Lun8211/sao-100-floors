// ai_assisted: true · human_reviewed: true
// Moves the joints of Crassus: poses from poses.js, claws that reach for a place, eight feet that stay where they are planted.
import * as THREE from 'three';
import { BUILD } from './body.js';
import { CH, HOLD, TRACKS, pose, sample } from './poses.js';

const V3 = THREE.Vector3, TAU = Math.PI * 2, UP = new V3(0, 1, 0);
const clamp = THREE.MathUtils.clamp, smooth = (k) => k * k * (3 - 2 * k);
const X = new V3(), Y = new V3(), Z = new V3(), M = new THREE.Matrix4();
/** Turns a joint so that its bone (+Z) points along `dir` with its back towards `up`. */
function point(o, dir, up) {
  Z.copy(dir).normalize(); X.crossVectors(up, Z); if (X.lengthSq() < 1e-6) X.set(1, 0, 0); X.normalize(); Y.crossVectors(Z, X);
  o.quaternion.setFromRotationMatrix(M.makeBasis(X, Y, Z));
}
/** The middle joint of a two-bone limb. Returns false when the target was out of reach (`to` is pulled in). */
function bend(from, to, a, b, pole, out) {
  const d = X.subVectors(to, from); let l = d.length(); const far = a + b - 0.02, near = Math.abs(a - b) + 0.05, ok = l <= far && l >= near;
  if (!ok) { const w = clamp(l, near, far); d.multiplyScalar(w / Math.max(l, 1e-5)); l = w; to.copy(from).add(d); }
  d.divideScalar(l); const k = (a * a - b * b + l * l) / (2 * l), h = Math.sqrt(Math.max(0, a * a - k * k));
  Y.copy(pole).addScaledVector(d, -pole.dot(d)); if (Y.lengthSq() < 1e-6) Y.set(0, 1, 0); Y.normalize();
  out.copy(from).addScaledVector(d, k).addScaledVector(Y, h); return ok;
}

/** `grow`: how much larger than drawn he stands in the hall. In here everything is in his own metres; the group around `root` carries the scale. */
export function createRig(crab, { still = false, grow = 1 } = {}) {
  const { root, body, arms, legs, eyes, jaws } = crab;
  const cur = pose(), goal = pose(), start = pose(), slip = new Float32Array(CH.SIZE);
  const hit = { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0 };
  const e = new THREE.Euler(0, 0, 0, 'YXZ'), q = new THREE.Quaternion(), a = new V3(), b = new V3(), c = new V3(), d = new V3(), f = new V3(), pole = new V3();
  const st = arms.map((arm) => ({ wrist: new V3(), dir: new V3(0, 0, 1), roll: 0, tip: new V3(), elbow: new V3(), was: new V3(), vel: new V3(), kick: 0 }));
  const inner = new THREE.Group(); // turns for the whirl without turning the fight's own idea of ahead
  for (const o of [...root.children]) inner.add(o); root.add(inner);
  let key = '', slipT = 0, clock = 0, holdT = 0, lastYaw = null, turn = 0, speed = 0, lx = 0, lz = 0, stepping = -1, placed = false, blink = 0;
  const feet = legs.map((l) => ({ at: new V3(), from: new V3(), to: new V3(), t: 1, l }));
  const events = [], own = new THREE.Matrix4(), toRig = new THREE.Matrix4();

  /** `s`: {state, move, k, x, y, z, yaw, ground, height, target {x,z}, wade}. y is how far he is off the ground. */
  function update(dt, world) {
    const s = { ...world, x: world.x / grow, y: (world.y || 0) / grow, z: world.z / grow, ground: world.ground / grow, height: world.height && ((x, z) => world.height(x * grow, z * grow) / grow), target: world.target && { x: world.target.x / grow, z: world.target.z / grow } };
    clock += dt; events.length = 0;
    const phase = s.state === 'windup' || s.state === 'strike' || s.state === 'recover' ? s.state : null, moves = phase && TRACKS[s.move];
    const id = moves ? `${s.move}:${phase}:${s.count || 0}` : s.state;
    if (id !== key) {
      const from = phase === 'strike' ? moves.windup.at(-1).p : phase === 'recover' ? moves.strike.at(-1).p : cur;
      if (phase !== 'recover') cur[CH.SPIN] -= Math.round(cur[CH.SPIN] / TAU) * TAU;
      for (let i = 0; i < CH.SIZE; i++) slip[i] = from === cur ? 0 : cur[i] - from[i];
      slip[CH.SPIN] -= Math.round(slip[CH.SPIN] / TAU) * TAU; start.set(from); slipT = from === cur ? 0 : 1; key = id; holdT = 0;
    }
    holdT += dt;
    if (moves) sample(moves[phase], s.k, start, goal);
    else {
      const h = HOLD[s.state] || HOLD.stalk;
      if (h.loop) { const t = holdT / h.loop; sample(h.keys, t < 1 ? t : t % 1, t < 1 ? start : h.keys.at(-1).p, goal); }
      else if (s.k !== undefined && s.state !== 'stalk') sample(h.keys, s.k, start, goal);
      else sample(h.keys, Math.min(1, holdT / 0.55), start, goal);
    }
    slipT = Math.max(0, slipT - dt / 0.16); const w = smooth(slipT);
    for (let i = 0; i < CH.SIZE; i++) cur[i] = goal[i] + slip[i] * w;

    // Weight: breath, the last hit, the turn he is making
    if (lastYaw === null) { lastYaw = s.yaw; lx = s.x; lz = s.z; }
    const inv = dt > 1e-5 ? 1 / dt : 0, dYaw = Math.atan2(Math.sin(s.yaw - lastYaw), Math.cos(s.yaw - lastYaw)), vx = (s.x - lx) * inv, vz = (s.z - lz) * inv;
    lastYaw = s.yaw; lx = s.x; lz = s.z;
    const ease = 1 - Math.exp(-dt * 7), calm = s.state === 'stalk' ? 1 : 0.3, asleep = s.state === 'sleep';
    turn += (clamp(dYaw * inv, -2.5, 2.5) - turn) * ease; speed += (Math.min(16, Math.hypot(vx, vz)) - speed) * ease;
    for (let left = dt; left > 1e-6; left -= 1 / 120) { const h = Math.min(left, 1 / 120); for (const n of ['x', 'y', 'z']) { hit['v' + n] += (-120 * hit[n] - 11 * hit['v' + n]) * h; hit[n] += hit['v' + n] * h; } }
    const breath = Math.sin(clock * (asleep ? 0.9 : 1.7)), shake = still ? 0 : cur[CH.SHAKE] * 0.06;
    const jx = Math.sin(clock * 57) * shake, jz = Math.cos(clock * 49) * shake;
    const gait = Math.sin(clock * 5.2) * Math.min(1, speed / 5) * calm;

    root.position.set(s.x, s.ground + (s.y || 0), s.z); root.rotation.y = s.yaw; inner.rotation.y = cur[CH.SPIN];
    body.position.set(cur[0] + hit.x + jx + gait * 0.12, BUILD.stand + cur[1] + hit.y + breath * (asleep ? 0.05 : 0.07) * (asleep ? 1 : calm), cur[2] + hit.z + jz);
    e.set(cur[3] + hit.z * 0.1 + breath * 0.012, cur[4], cur[5] - hit.x * 0.12 - turn * 0.06 + gait * 0.025 + Math.sin(clock * 43) * shake * 0.3);
    body.quaternion.setFromEuler(e);

    // Arms: the wrist goes to its place, the elbow finds its own
    let aimYaw = 0, aimFar = 0;
    if (s.target && cur[CH.AIM] > 0.001) {
      const dx = s.target.x - s.x, dz = s.target.z - s.z, sn = Math.sin(s.yaw), cs = Math.cos(s.yaw), side = dx * cs - dz * sn, ahead = dx * sn + dz * cs;
      aimYaw = clamp(Math.atan2(side, Math.max(1, ahead)), -0.6, 0.6) * cur[CH.AIM]; aimFar = clamp(Math.hypot(side, ahead) - 9.2, -3.2, 2.6) * cur[CH.AIM];
      body.position.z += aimFar * 0.55; body.position.x += Math.sin(aimYaw) * 1.6;
    }
    arms.forEach((arm, n) => {
      const at = arm.side < 0 ? CH.R : CH.L, S = st[n], sd = arm.side, idle = Math.sin(clock * 1.7 + n * 1.9) * calm * (asleep ? 0 : 1);
      a.copy(arm.shoulder).applyQuaternion(body.quaternion).add(body.position);
      b.set(sd * (cur[at] + idle * 0.12), cur[at + 1] + idle * 0.16 + hit.y * 0.5, cur[at + 2] + idle * 0.1);
      if (aimYaw || aimFar) { const strikes = goal[at + 1] < 5.2 && goal[at] < 3; if (strikes) { b.x += Math.sin(aimYaw) * 7; b.z += aimFar * 0.85; } }
      if (s.lowest !== undefined) b.y = Math.max(b.y, s.lowest);
      S.kick *= Math.exp(-dt * 9);
      const pitch = cur[at + 3] + idle * 0.05 - S.kick, yaw = cur[at + 4];
      c.set(sd * Math.sin(yaw) * Math.cos(pitch), -Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch));
      if (aimYaw) c.applyAxisAngle(UP, aimYaw * 0.8);
      pole.set(sd * 0.9, 0.55, -0.35);
      bend(a, b, BUILD.arm[0], BUILD.arm[1], pole, d);
      arm.upper.position.copy(a); point(arm.upper, f.subVectors(d, a), UP);
      arm.fore.position.copy(d); point(arm.fore, f.subVectors(b, d), UP);
      arm.hand.position.copy(b); Y.copy(UP); if (Math.abs(c.y) > 0.96) Y.set(0, 0, c.y > 0 ? -1 : 1); f.copy(Y); point(arm.hand, c, f);
      q.setFromAxisAngle(f.set(0, 0, 1), sd * cur[at + 5]); arm.hand.quaternion.multiply(q);
      const snap = asleep ? 0 : Math.max(0, Math.sin(clock * 0.9 + n * 2.4)) ** 14 * 0.3 * calm;
      arm.thumb.rotation.x = -(cur[at + 6] * 0.95 - snap + 0.02);
      S.tip.set(0, 0, arm.len * 0.8).applyQuaternion(arm.hand.quaternion).add(b); inner.updateWorldMatrix(true, false); S.tip.applyMatrix4(inner.matrixWorld);
      S.vel.subVectors(S.tip, S.was).multiplyScalar(inv); S.was.copy(S.tip); S.wrist.copy(b).applyMatrix4(inner.matrixWorld); S.elbow.copy(d).applyMatrix4(inner.matrixWorld);
    });

    moveLegs(dt, s, vx, vz);
    blink -= dt; if (blink < -3 - Math.sin(clock) * 1.5) blink = 0.16;
    for (const E of eyes) { E.joint.rotation.set(Math.sin(clock * 0.7 + E.i) * 0.08, Math.sin(clock * 0.53 + E.side + E.i * 2) * 0.16, 0); E.joint.children[1].visible = !(asleep || blink > 0 && s.state === 'stalk') || s.state === 'dead'; }
    for (const J of jaws) { const open = cur[CH.JAW]; J.joint.rotation.set(-0.25 * open + Math.sin(clock * 3.1 + J.i * 1.3 + J.side) * 0.07 * (1 + open), 0, J.side * (0.05 + open * (0.42 + J.i * 0.25)) + Math.sin(clock * 11) * 0.03 * open); }
    return events;
  }

  /** Feet stay planted in the world; the two alternating groups step when the body has gone too far. */
  function moveLegs(dt, s, vx, vz) {
    const heading = s.yaw + cur[CH.SPIN], sn = Math.sin(heading), cs = Math.cos(heading), tuck = cur[CH.TUCK], air = (s.y || 0) > 0.25 || tuck > 0.3, spread = 1 + cur[CH.SPLAY] * 0.16;
    root.updateMatrix(); inner.updateMatrix(); own.multiplyMatrices(root.matrix, inner.matrix); toRig.copy(own).invert();
    const want = (l, out, lead) => { const x = l.home.x * spread, z = l.home.z * spread; out.set(s.x + x * cs + z * sn + vx * lead, 0, s.z - x * sn + z * cs + vz * lead); out.y = s.height ? s.height(out.x, out.z) : s.ground; return out; };
    if (!placed) { for (const F of feet) { want(F.l, F.at, 0); F.t = 1; } placed = true; }
    if (air) { for (const F of feet) F.t = 1; stepping = -1; } else {
      const busy = feet.some((F) => F.t < 1);
      if (!busy) {
        let worst = 0, g = -1;
        for (const F of feet) { const far = want(F.l, a, 0.1).distanceTo(F.at); if (far > worst) { worst = far; g = F.l.group; } }
        if (worst > 0.85 + 0.03 * speed) { if (worst < 3 && stepping === g) g = 1 - g; stepping = g; for (const F of feet) if (F.l.group === g) { F.from.copy(F.at); F.t = 0; } }
      }
    }
    const rate = 1 / clamp(0.4 - speed * 0.016 - (s.fast ? 0.08 : 0), 0.16, 0.4);
    for (const F of feet) {
      const l = F.l, lift = l.i === 0 ? cur[CH.LIFT] : l.i === 1 ? Math.max(0, cur[CH.LIFT] - 0.55) * 0.7 : 0;
      if (air) { // hanging: they follow the body, feet trailing
        b.copy(l.hip).applyQuaternion(body.quaternion).add(body.position);
        c.set(l.home.x * (0.86 - tuck * 0.22), b.y - 2.9 + tuck * 0.9 + Math.sin(clock * 9 + l.i) * 0.12, l.home.z * 0.82 - 0.7).applyMatrix4(own);
        if ((s.y || 0) < 0.25 && c.y < s.ground && s.state !== 'windup' && s.state !== 'strike') c.y = s.ground; F.at.lerp(c, 1 - Math.exp(-dt * 16));
      } else if (F.t < 1) {
        F.t = Math.min(1, F.t + dt * rate); want(l, F.to, 0.16); F.at.lerpVectors(F.from, F.to, smooth(F.t)); F.at.y = THREE.MathUtils.lerp(F.from.y, F.to.y, F.t) + Math.sin(F.t * Math.PI) * (0.75 + speed * 0.06);
        if (F.t === 1) { F.at.copy(F.to); events.push({ step: true, x: F.at.x * grow, z: F.at.z * grow, speed: speed * grow }); }
      }
      f.copy(F.at); if (lift > 0) { f.y += lift * 3.4; f.x += sn * lift * 1.2; f.z += cs * lift * 1.2; }
      f.applyMatrix4(toRig); a.copy(l.hip).applyQuaternion(body.quaternion).add(body.position);
      // the last segment stands almost upright, leaning in; the other two bridge the rest
      pole.set(f.x - a.x, 0, f.z - a.z).normalize(); c.copy(f).addScaledVector(UP, BUILD.leg[2] * 0.955).addScaledVector(pole, -BUILD.leg[2] * 0.295 * (lift > 0.2 ? -1 : 1));
      d.copy(UP).addScaledVector(pole, 0.25); bend(a, c, BUILD.leg[0], BUILD.leg[1], d, b);
      l.a.position.copy(a); point(l.a, d.subVectors(b, a), UP); l.b.position.copy(b); point(l.b, d.subVectors(c, b), Z.copy(pole).multiplyScalar(0.6).add(UP).clone());
      l.c.position.copy(c); point(l.c, d.subVectors(f, c), pole);
    }
  }

  return {
    update, claws: st,
    /** Distance on the floor from a place in the hall to the nearest foot that stands. */
    footGap(x, z) { let best = 99; for (const F of feet) best = Math.min(best, Math.hypot(F.at.x * grow - x, F.at.z * grow - z)); return best; },
    /** Push from a blow coming from (x, z); `power` 1 is a normal cut. */
    hit(x, z, power = 1) { const dx = root.position.x - x / grow, dz = root.position.z - z / grow, l = Math.hypot(dx, dz) || 1, cs = Math.cos(root.rotation.y), sn = Math.sin(root.rotation.y); hit.vx += (dx * cs - dz * sn) / l * power * 1.1; hit.vz += (dx * sn + dz * cs) / l * power * 1.1; hit.vy -= power * 0.4; },
    drop(v) { hit.vy -= v; }, kick(n, v) { st[n].kick += v; },
    reset() { key = ''; cur.set(pose()); lastYaw = null; placed = false; speed = turn = 0; for (const n of Object.keys(hit)) hit[n] = 0; }
  };
}
