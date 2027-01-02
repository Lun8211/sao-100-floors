// ai_assisted: true · human_reviewed: true
// Running and jumping, built from how people run rather than from a clip: a short push under the hips, the heel folding up
// behind, the knee driving forward, both feet off the ground between steps, and arms that answer the opposite leg.
// Steps follow the distance really covered, so a planted foot stays where it was put.
import * as THREE from 'three';

const { clamp, lerp, smoothstep } = THREE.MathUtils;
const RAD = Math.PI / 180, TAU = Math.PI * 2;
export const JUMP_V = 7.4; // m/s a jump leaves the ground with

/** Steps per second, share of the cycle one foot is down, and reach of that contact for a speed in m/s. */
export function cadence(v) {
  const steps = clamp(2.65 + (v - 4) * 0.21, 2.4, 4.5), reach = clamp(0.5 + v * 0.042, 0.6, 0.95);
  return { steps, reach, stance: clamp(reach / Math.max(v, 1) * steps / 2, 0.14, 0.42) };
}

/** Smooth curve through [t, value] keys, flat at local peaks. */
export function through(keys, t) {
  let i = 0; while (i < keys.length - 2 && t > keys[i + 1][0]) i++;
  const [t0, a] = keys[i], [t1, b] = keys[i + 1], h = t1 - t0, u = clamp((t - t0) / h, 0, 1);
  const slope = (n) => {
    if (n <= 0 || n >= keys.length - 1) return n <= 0 ? (keys[1][1] - keys[0][1]) / (keys[1][0] - keys[0][0]) : (keys[n][1] - keys[n - 1][1]) / (keys[n][0] - keys[n - 1][0]);
    const l = (keys[n][1] - keys[n - 1][1]) / (keys[n][0] - keys[n - 1][0]), r = (keys[n + 1][1] - keys[n][1]) / (keys[n + 1][0] - keys[n][0]);
    return l * r <= 0 ? 0 : 2 * l * r / (l + r);
  };
  const m0 = slope(i) * h, m1 = slope(i + 1) * h, u2 = u * u, u3 = u2 * u;
  return a * (2 * u3 - 3 * u2 + 1) + m0 * (u3 - 2 * u2 + u) + b * (3 * u2 - 2 * u3) + m1 * (u3 - u2);
}

/** Hip and knee angles (radians, flexion positive) that put the ankle `z` ahead of and `y` below the hip. */
export function reachLeg(up, low, z, y) {
  const d = clamp(Math.hypot(z, y), Math.abs(up - low) + 0.02, (up + low) * 0.997);
  const knee = Math.PI - Math.acos(clamp((up * up + low * low - d * d) / (2 * up * low), -1, 1));
  return [Math.atan2(z, y) + Math.acos(clamp((up * up + d * d - low * low) / (2 * up * d), -1, 1)), knee];
}

/**
 * One leg at `p` of its own cycle (0 = the foot comes down). Returns [hip, knee, sole], radians; `sole` is toes-down.
 * leg: { up, low, fore, drop, toe } in metres; hipY: height of the hip joint over the ground.
 */
export function legAt(p, v, leg, hipY) {
  const { stance, reach } = cadence(v), fast = smoothstep(v, 5, 12);
  const down = (q) => {
    const sole = through([[0, 2], [0.45, 0], [0.72, 20], [1, 56]], q) * RAD, toeZ = reach * (0.5 - q) + leg.fore * 0.35;
    const c = Math.cos(sole), s = Math.sin(sole); // the toes are the fixed point; the heel lifts around them
    const [hip, knee] = reachLeg(leg.up, leg.low, toeZ - (leg.fore * c - leg.drop * s), hipY - leg.toe - (leg.drop * c + leg.fore * s));
    return [hip, knee, sole];
  };
  if (p < stance) return down(p / stance);
  const s = (p - stance) / (1 - stance), a = down(1), b = down(0);
  return [
    through([[0, a[0]], [0.12, a[0] - 3 * RAD], [0.38, lerp(16, 24, fast) * RAD], [0.66, lerp(58, 74, fast) * RAD], [0.82, lerp(52, 62, fast) * RAD], [1, b[0]]], s),
    through([[0, a[1]], [0.36, lerp(92, 122, fast) * RAD], [0.6, lerp(84, 104, fast) * RAD], [0.86, 34 * RAD], [1, b[1]]], s),
    through([[0, a[2]], [0.2, 48 * RAD], [0.55, 14 * RAD], [0.8, -6 * RAD], [1, b[2]]], s)
  ];
}

// Air, by how much of the rise and fall is behind (0 leaves the ground, 0.5 the top, 1 back down): [hip, knee, sole]
const AIR = {
  lead: [[[0, 62], [0.22, 84], [0.5, 72], [0.78, 44], [1, 30]], [[0, 78], [0.22, 96], [0.5, 84], [0.78, 38], [1, 20]], [[0, 10], [0.4, 18], [0.8, 4], [1, 4]]],
  push: [[[0, -24], [0.2, -16], [0.5, 22], [0.78, 24], [1, 4]], [[0, 10], [0.2, 46], [0.5, 88], [0.78, 58], [1, 38]], [[0, 58], [0.3, 46], [0.7, 24], [1, 12]]],
  still: [[[0, 2], [0.2, 14], [0.5, 46], [0.78, 34], [1, 20]], [[0, 6], [0.2, 32], [0.5, 78], [0.78, 48], [1, 26]], [[0, 54], [0.3, 42], [0.7, 14], [1, 2]]]
};
/** One leg in the air. `run` 0 = straight up from standing, 1 = out of a run. */
export function airAt(p, lead, run) {
  const from = AIR[lead ? 'lead' : 'push'];
  return AIR.still.map((k, i) => lerp(through(k, p) + (i < 2 && !lead ? 5 : 0), through(from[i], p), run) * RAD);
}

export function createHeroGait({ pivot, bone, still = false }) {
  const pelvis = bone('Pelvis'), chest = bone('Chest'), spine = bone('Spine');
  const at = (b, out = new THREE.Vector3()) => out.setFromMatrixPosition(b.matrixWorld);
  pivot.updateMatrixWorld(true);
  const home = new THREE.Matrix4().copy(pivot.matrixWorld).invert(), here0 = (b) => at(b).applyMatrix4(home);
  const sides = [['R', -1, 0], ['L', 1, 0.5]].map(([s, side, shift]) => {
    const b = { thigh: bone('Thigh' + s), calf: bone('Calf' + s), foot: bone('Foot' + s), toe: bone('Toe' + s), arm: bone('Arm' + s), fore: bone('Forearm' + s), hand: bone('Hand' + s) };
    if (!b.thigh || !b.calf || !b.foot || !b.toe) return null;
    const [h, k, a, t] = [b.thigh, b.calf, b.foot, b.toe].map(here0);
    return { ...b, side, shift, leg: { up: h.distanceTo(k), low: k.distanceTo(a), fore: Math.max(0.06, t.z - a.z), drop: Math.max(0, a.y - t.y), toe: Math.max(0.02, t.y) } };
  });
  const ok = pelvis && sides.every(Boolean);
  const pos = new THREE.Vector3(), last = new THREE.Vector3(), qw = new THREE.Quaternion(), qp = new THREE.Quaternion(), q = new THREE.Quaternion(), d = new THREE.Quaternion();
  const H = new THREE.Vector3(), K = new THREE.Vector3(), T = new THREE.Vector3(), e = new THREE.Euler();
  let phase = 0, v = 0, rise = 0, seen = false, run = 0, air = 0, airRun = 0, leadL = false, wasUp = false, dip = 0, dipV = 0;

  const turnWorld = (node, delta) => { node.parent.matrixWorld.decompose(T, qp, K); node.quaternion.premultiply(q.copy(qp).invert().multiply(delta).multiply(qp)); node.updateMatrixWorld(true); };
  const turnOwn = (node, x, y, z) => { if (node) turnWorld(node, d.setFromEuler(e.set(x, y, z)).premultiply(qw).multiply(q.copy(qw).invert())); };
  const from = new THREE.Vector3(), to = new THREE.Vector3(), swing = new THREE.Quaternion(), none = new THREE.Quaternion();
  /** Points `node` (whose far end is `end`) along (x, y, z) of the hero's own axes, by `w`. */
  function aim(node, end, x, y, z, w) {
    at(node, H); at(end, from).sub(H).normalize(); to.set(x, y, z).normalize().applyQuaternion(qw);
    swing.setFromUnitVectors(from, to); if (w < 1) swing.slerp(none, 1 - w);
    turnWorld(node, swing);
  }
  function poseLeg(s, [hip, knee, sole], w) {
    const shin = hip - knee, { fore, drop } = s.leg;
    aim(s.thigh, s.calf, -s.side * 0.035, -Math.cos(hip), Math.sin(hip), w);
    aim(s.calf, s.foot, -s.side * 0.05, -Math.cos(shin), Math.sin(shin), w);
    const tilt = sole + Math.atan2(drop, fore); // sole angle is given against the ground
    aim(s.foot, s.toe, s.side * 0.1, -Math.sin(tilt), Math.cos(tilt), w);
  }
  function poseArm(s, shoulder, elbow, w) {
    if (!s.arm || !s.fore || !s.hand) return;
    const f = shoulder + elbow, front = clamp(Math.sin(f), 0, 1);
    aim(s.arm, s.fore, s.side * 0.26, -Math.cos(shoulder), Math.sin(shoulder), w);
    aim(s.fore, s.hand, s.side * (0.1 - 0.4 * front), -Math.cos(f), Math.sin(f), w);
  }

  return {
    get phase() { return phase; },
    get weight() { return Math.max(run, air); },
    /** Before the clips play: how far this frame's steps have come. `free` = no move is being performed. */
    advance(dt, { grounded, free, wade = 0 }) {
      if (!ok || dt <= 0) return;
      pivot.parent.getWorldPosition(pos);
      if (!seen || pos.distanceToSquared(last) > 9) { seen = true; last.copy(pos); v = rise = 0; }
      const far = Math.hypot(pos.x - last.x, pos.z - last.z);
      v += (far / dt - v) * (1 - Math.exp(-dt * 12)); rise = (pos.y - last.y) / dt; last.copy(pos);
      if (grounded) { if (v > 0.3) phase = (phase + far / v * cadence(v).steps / 2) % 1; }
      const go = free && grounded && wade <= 0.18 ? smoothstep(v, 3.9, 5.2) : 0, up = !grounded && free ? 1 : 0;
      if (up && !wasUp) { airRun = smoothstep(v, 1.5, 6); leadL = phase > 0.2 && phase < 0.7 ? true : false; air = Math.max(air, 0.35); }
      if (grounded && wasUp) { // comes down on the leading foot and gives at the knees
        phase = leadL ? 0.5 : 0; dipV = -lerp(1.5, 0.9, airRun); run = Math.max(run, Math.min(go, air));
      }
      wasUp = !!up;
      run += (go - run) * (1 - Math.exp(-dt * 16)); if (go === 0 && run < 0.01) run = 0;
      air = up ? Math.min(1, air + dt / 0.07) : Math.max(0, air - dt / 0.1);
      dipV += (-dip * 190 - dipV * 22) * dt; dip += dipV * dt;
    },
    /** After the clips: turns the body into the run or the jump. `armed` keeps the weapon arm calmer. */
    pose({ armed = false } = {}) {
      if (!ok || (run <= 0 && air <= 0)) return;
      pivot.updateMatrixWorld(true); pivot.getWorldQuaternion(qw);
      const floor = pivot.parent.matrixWorld.elements[13], leg = sides[0].leg, tall = leg.up + leg.low, ground = leg.drop + leg.toe, fast = smoothstep(v, 5, 12);
      const { stance } = cadence(v), half = (phase * 2) % 1;
      if (run > 0) {
        // Lowest as the body passes over the foot, highest between steps
        const hipY = ground + tall * lerp(0.925, 0.905, fast) - Math.cos(TAU * (half - stance)) * lerp(0.03, 0.036, fast) + dip * 0.8;
        const w = run * (1 - air), lead = Math.cos(TAU * (phase + 0.07));
        if (!still) { turnOwn(pelvis, 0, 0.1 * lead * w, 0); turnOwn(spine, lerp(0.07, 0.03, fast) * w, -0.07 * lead * w, 0); turnOwn(chest, 0, -0.13 * lead * w, 0); }
        at(sides[0].thigh, H).add(at(sides[1].thigh, K)).multiplyScalar(0.5);
        lift(floor + hipY - H.y, w);
        for (const s of sides) {
          poseLeg(s, legAt((phase + s.shift) % 1, v, s.leg, hipY), w);
          const c = Math.cos(TAU * ((phase + s.shift) - 0.7)), calm = armed && s.side < 0 ? 0.55 : 1; // back as its own leg comes forward
          poseArm(s, (-12 - c * lerp(30, 44, fast) * calm) * RAD, (92 - c * 16 * calm) * RAD, w * 0.92);
        }
      }
      if (air > 0) {
        const p = clamp(0.5 - rise / (2 * JUMP_V), 0, 1), w = air;
        turnOwn(spine, through([[0, -0.02], [0.45, 0.16], [1, 0.06]], p) * w, 0, 0);
        for (const s of sides) {
          const lead = (s.side > 0) === leadL;
          poseLeg(s, airAt(p, lead, airRun), w);
          const calm = armed && s.side < 0 ? 0.5 : 1; // arms go up with the push, spread at the top, and come down to land
          const shoulder = lerp(through([[0, 70], [0.25, 96], [0.6, 48], [1, 8]], p), lead ? through([[0, -46], [0.4, -34], [1, 6]], p) : through([[0, 58], [0.3, 78], [0.7, 34], [1, -8]], p), airRun);
          poseArm(s, shoulder * calm * RAD, lerp(through([[0, 36], [0.5, 48], [1, 62]], p), 84, airRun) * RAD, w * 0.9);
        }
      }
    }
  };
  function lift(dy, w) {
    pelvis.parent.getWorldQuaternion(qp); const k = pelvis.parent.getWorldScale(K).y;
    pelvis.position.add(to.set(0, dy * w, 0).applyQuaternion(qp.invert()).divideScalar(k)); pelvis.updateMatrixWorld(true);
  }
}
