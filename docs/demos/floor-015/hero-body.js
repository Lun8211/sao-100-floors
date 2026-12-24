// ai_assisted: true · human_reviewed: false
// Footwork and weight on top of the shared clips: hips that drop, feet that step into a blow and stay on the ground,
// a chest that winds up and follows through, eyes on the target, and a coat that lags behind the body.
// Runs after the mixer each frame and only turns bones, so it works on any clip.
import * as THREE from 'three';
import { bodyAt } from './hero-moves.js';

const TAU = Math.PI * 2;
const LIMP = -0.14; // steepest a panel may be lifted (sine below level)
const clamp = THREE.MathUtils.clamp;
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const NAMES = ['lunge', 'drop', 'lean', 'twist', 'tilt', 'spin', 'hop'];
const zero = () => Object.fromEntries(NAMES.map((n) => [n, 0]));

export function createHeroBody({ pivot, model, bone, build = 1, still = false }) {
  const pelvis = bone('Pelvis'), spine = bone('Spine'), chest = bone('Chest'), neck = bone('Neck'), head = bone('Head');
  const legs = [['R', 1], ['L', -1]].map(([s, lead]) => ({ lead, thigh: bone('Thigh' + s), calf: bone('Calf' + s), foot: bone('Foot' + s), ankle: new THREE.Vector3(), turn: new THREE.Quaternion() }));
  const ok = pelvis && spine && chest && head && legs.every((l) => l.thigh && l.calf && l.foot);
  const coat = [], strands = [], handR = bone('HandR');
  for (const [kind, gain] of [['Back', 1], ['Side', 0.7], ['Front', 0.45]]) for (const s of ['L', 'R']) for (const i of [1, 2, 3]) {
    const b = bone(kind + i + s);
    if (b) coat.push({ b, front: kind === 'Front', gain: gain * [0.3, 0.32, 0.38][i - 1] });
  }

  for (const [kind, x, z] of [['Back', 1, -0.55], ['Front', 1, 0.45], ['Side', 1, 0]]) for (const [s, side] of [['L', 1], ['R', -1]]) {
    const links = [1, 2, 3].map((i) => bone(kind + i + s));
    if (links.every(Boolean)) strands.push({ links, side, outer: kind === 'Side', tip: links[2].position.clone().multiplyScalar(1.08), out: new THREE.Vector3(x * side, 0, z).normalize(), dir: new THREE.Vector3(), wide: kind === 'Side' ? 0.1 : 0.085 });
  }
  // The coat is open in front and slit behind, so a leg goes out through the opening and the panels part sideways
  const cloth = strands.map(() => [0, 1, 2].map(() => ({ a: new THREE.Vector3(), b: new THREE.Vector3(), r: 0.1 })));
  const toes = legs.map((l, i) => bone(i ? 'ToeL' : 'ToeR'));
  const blade = { len: 1.15, dir: new THREE.Vector3(0, Math.cos(Math.PI * 0.44), Math.sin(Math.PI * 0.44)), drawn: true };
  // What cloth and steel must stay out of: [from, to, radius]
  const caps = [];
  const cap = (r) => { const c = { a: new THREE.Vector3(), b: new THREE.Vector3(), r }; caps.push(c); return c; };
  const none = [];
  const legCaps = legs.map(() => [cap(0.088 * build), cap(0.066 * build), cap(0.055 * build)]), trunk = cap(0.15 * build), skull = cap(0.13);
  const solid = [...caps, ...cloth.flat()];

  const now = zero(), carry = zero(), want = zero();
  let keys = null, lead = 1, k = 0, held = null, carryLeft = 0;
  const chestUp = chest ? pivot.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(chest.getWorldQuaternion(new THREE.Quaternion())) : null;
  const side = new THREE.Vector3(), reach = new Float32Array(6);
  const vel = new THREE.Vector3(), last = new THREE.Vector3(), here = new THREE.Vector3(), push = new THREE.Vector3();
  let lastYaw = 0, yawRate = 0, seen = false, bank = 0, lookYaw = 0, lookPitch = 0;
  const sway = { x: 0, vx: 0, z: 0, vz: 0 };
  const q = new THREE.Quaternion(), qp = new THREE.Quaternion(), d = new THREE.Quaternion(), qw = new THREE.Quaternion(), e = new THREE.Euler(0, 0, 0, 'YXZ');
  const H = new THREE.Vector3(), K = new THREE.Vector3(), A = new THREE.Vector3(), T = new THREE.Vector3(), K2 = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3(), fwd = new THREE.Vector3(), pole = new THREE.Vector3(), look = new THREE.Vector3();

  /** Turns a bone by `delta`, given in world axes. */
  const turnWorld = (node, delta) => {
    node.parent.getWorldQuaternion(qp);
    node.quaternion.premultiply(q.copy(qp).invert().multiply(delta).multiply(qp));
  };
  /** Same, given in the hero's own axes: x to the left hand, y up, z ahead. */
  const turnOwn = (node, x, y, z) => { e.set(x, y, z); d.setFromEuler(e); turnWorld(node, d.premultiply(qw).multiply(q.copy(qw).invert())); };

  function begin(move) {
    for (const n of NAMES) carry[n] = now[n];
    carry.spin = wrap(now.spin * TAU) / TAU;
    carryLeft = 1;
    keys = move?.body || null; lead = move?.lead || 1; k = 0; held = null;
  }

  function step(dt, { grounded = true, target = null, busy = false } = {}) {
    if (!ok) return;
    bodyAt(keys, k, want);
    if (held) for (const n of NAMES) want[n] = held[n] || 0;
    carryLeft = Math.max(0, carryLeft - dt / 0.11);
    const c = carryLeft * carryLeft * (3 - 2 * carryLeft);
    for (const n of NAMES) now[n] = want[n] + carry[n] * c;

    // How the whole body moves through the world
    pivot.parent.getWorldPosition(here);
    pivot.parent.getWorldQuaternion(qw);
    fwd.set(0, 0, 1).applyQuaternion(qw);
    const yaw = Math.atan2(fwd.x, fwd.z);
    if (!seen || here.distanceToSquared(last) > 9) { seen = true; last.copy(here); lastYaw = yaw; vel.set(0, 0, 0); }
    if (dt > 1e-5) {
      push.subVectors(here, last).divideScalar(dt).sub(vel);
      const g = 1 - Math.exp(-dt * 14);
      vel.addScaledVector(push, g);
      yawRate += (clamp(wrap(yaw - lastYaw) / dt, -12, 12) - yawRate) * g;
      last.copy(here); lastYaw = yaw;
    }
    const ahead = vel.x * fwd.x + vel.z * fwd.z, across = vel.x * fwd.z - vel.z * fwd.x;
    bank += (clamp(-yawRate * Math.min(1, Math.abs(ahead) / 6) * 0.035, -0.2, 0.2) - bank) * (1 - Math.exp(-dt * 9));

    pivot.rotation.y = now.spin * TAU;
    pivot.position.y = now.hop;
    pivot.updateMatrixWorld(true);
    pivot.getWorldQuaternion(qw);
    fwd.set(0, 0, 1).applyQuaternion(qw);

    const floor = here.y, feet = grounded;
    if (feet) for (const l of legs) { l.foot.getWorldPosition(l.ankle); l.foot.getWorldQuaternion(l.turn); }

    // Hips. A clip that already crouches or turns its hips aside gets less of the move's own drop and stride
    pelvis.getWorldPosition(a);
    now.drop = Math.min(now.drop, Math.max(0, a.y - here.y - now.hop - 0.72));
    a.set(0, 0, 1).applyQuaternion(pelvis.getWorldQuaternion(q)).setY(0).normalize();
    now.lunge *= clamp(a.dot(fwd) * 1.25, 0.2, 1);
    if (now.drop || now.lunge) {
      a.set(0, -now.drop, 0).addScaledVector(fwd, now.lunge * 0.12);
      pelvis.parent.getWorldQuaternion(qp);
      pelvis.position.add(a.applyQuaternion(qp.invert()).divideScalar(pelvis.parent.getWorldScale(b).y));
    }
    const tw = -now.twist * 0.72, lean = now.lean * 0.72, tilt = -now.tilt;
    if (tw || lean || tilt || bank) {
      turnOwn(pelvis, lean * 0.3, tw * 0.35, tilt * 0.4 + bank * 0.6);
      pelvis.updateMatrixWorld(true);
      turnOwn(spine, lean * 0.4, tw * 0.4, tilt * 0.35 + bank * 0.4);
      spine.updateMatrixWorld(true);
      turnOwn(chest, lean * 0.3, tw * 0.35, tilt * 0.25);
      chest.updateMatrixWorld(true);
    } else pelvis.updateMatrixWorld(true);

    if (keys) { // a clip that already bows must not fold in half once the move leans too
      a.set(0, 1, 0).applyQuaternion(chest.getWorldQuaternion(q).multiply(d.copy(chestUp).invert()));
      const bow = Math.acos(clamp(a.y, -1, 1)) - 0.8;
      if (bow > 0) {
        turnWorld(spine, d.setFromAxisAngle(b.crossVectors(a, look.set(0, 1, 0)).normalize(), bow));
        spine.updateMatrixWorld(true);
      }
    }
    if (feet) {
      for (const l of legs) l.ankle.addScaledVector(fwd, now.lunge * (l.lead === lead ? 0.56 : -0.44));
      // Feet never cross: seen from the hips, the left one stays left of the right one
      look.set(1, 0, 0).applyQuaternion(pelvis.getWorldQuaternion(q)).setY(0).normalize();
      const apart = a.subVectors(legs[1].ankle, legs[0].ankle).dot(look), miss = 0.17 - apart;
      if (miss > 0) { legs[1].ankle.addScaledVector(look, miss / 2); legs[0].ankle.addScaledVector(look, -miss / 2); }
      for (const l of legs) plant(l);
    }

    // Eyes: on the target when there is one, otherwise level while the body leans
    let ly = tw * -0.75, lp = lean * -0.6;
    if (target && !busy) {
      head.getWorldPosition(A);
      look.copy(target).sub(A);
      const flat = Math.hypot(look.x, look.z), y = wrap(Math.atan2(look.x, look.z) - yaw);
      if (Math.abs(y) < 1.9) { ly = clamp(y, -0.95, 0.95); lp = clamp(-Math.atan2(look.y, flat), -0.5, 0.4); }
    }
    const s = 1 - Math.exp(-dt * 10);
    lookYaw += (ly - lookYaw) * s; lookPitch += (lp - lookPitch) * s;
    if (Math.abs(lookYaw) + Math.abs(lookPitch) > 0.005) {
      if (neck) { turnOwn(neck, lookPitch * 0.4, lookYaw * 0.4, 0); neck.updateMatrixWorld(true); }
      turnOwn(head, lookPitch * (neck ? 0.6 : 1), lookYaw * (neck ? 0.6 : 1), 0);
    }

    // Coat: a damped spring pulled by changes of speed, by turning and by falling
    if (!still) {
      const ax = push.x * fwd.x + push.z * fwd.z, az = push.x * fwd.z - push.z * fwd.x, spinRate = dt > 1e-5 ? clamp(yawRate, -9, 9) : 0;
      const goalX = clamp(ax * 0.05 + ahead * 0.012 - Math.min(0, vel.y) * 0.05 + Math.abs(spinRate) * 0.02 + (keys && now.spin % 1 ? 0.2 : 0), -0.25, 0.5), goalZ = clamp(-az * 0.04 - across * 0.012 + spinRate * 0.02, -0.25, 0.25);
      for (let t = Math.min(dt, 0.05); t > 1e-6; t -= 1 / 120) {
        const h = Math.min(t, 1 / 120);
        sway.vx += ((goalX - sway.x) * 95 - sway.vx * 9) * h; sway.x += sway.vx * h;
        sway.vz += ((goalZ - sway.z) * 95 - sway.vz * 9) * h; sway.z += sway.vz * h;
      }
      for (const c of coat) {
        const x = c.front ? Math.min(0, -sway.x * 0.4) : Math.max(-0.08, sway.x);
        turnOwn(c.b, x * c.gain, 0, sway.z * c.gain);
      }
    }
    pivot.updateMatrixWorld(true);
    measureLegs();
    drape();
    if (handR && blade.drawn) clearBlade(grounded ? floor + 0.03 : -Infinity);
  }

  function measureLegs() {
    legs.forEach((l, i) => {
      const [th, ca, fo] = legCaps[i];
      l.thigh.getWorldPosition(th.a); l.calf.getWorldPosition(th.b); ca.a.copy(th.b); l.foot.getWorldPosition(ca.b);
      fo.a.copy(ca.b); if (toes[i]) toes[i].getWorldPosition(fo.b); else fo.b.copy(fo.a);
    });
  }

  /** Lifts the coat off the legs: every joint of every strand is moved out past the leg that would come through it.
   *  With `fit` it only notes how closely this coat hangs when the hero stands still, which is never too close. */
  function drape(fit = false) {
    pelvis.getWorldQuaternion(q);
    pelvis.getWorldPosition(H);
    side.set(1, 0, 0).applyQuaternion(q).setY(0).normalize();
    reach.fill(-9);
    strands.forEach((st, n) => {
      const row = st.side > 0 ? 0 : 3;
      const o = st.dir.copy(st.out).applyQuaternion(q);
      o.y = 0; o.normalize();
      for (let i = 0; i < 3; i++) {
        const node = st.links[i];
        node.getWorldPosition(K);
        if (i < 2) st.links[i + 1].getWorldPosition(A);
        else A.copy(st.tip).applyMatrix4(node.matrixWorld);
        const len = A.distanceTo(K);
        T.copy(A);
        for (let pass = 0; pass < 2; pass++) {
          let need = 0;
          for (const pair of legCaps) for (const c of pair) {
            // Checked along the whole link, not only at its end
            for (const t of [0.5, 1]) {
              look.lerpVectors(K, T, t);
              nearest(look, c, b);
              a.subVectors(look, b);
              const out = a.dot(o), r = c.r + st.wide * 0.45;
              const flat = a.addScaledVector(o, -out).length();
              if (flat >= c.r + st.wide || out < -0.4) continue;
              const over = Math.max(0, flat - st.wide * 0.55) / r;
              if (over < 1) need = Math.max(need, (r * Math.sqrt(1 - over * over) - out - (st.slack?.[i] || 0)) / t);
            }
          }
          if (fit) { (fits[n] ??= [])[i] = Math.max(0, need); break; }
          // The side panel lies outside the front and the back one, or they would cut through it
          if (st.outer) need = Math.max(need, reach[row + i] + 0.035 - look.subVectors(T, H).dot(side) * st.side);
          if (need <= 1e-4) break;
          T.addScaledVector(o, need);
          T.sub(K).normalize();
          if (T.y > LIMP) { T.y = 0; T.setLength(Math.sqrt(1 - LIMP * LIMP)); T.y = LIMP; } // cloth never stands straight out
          T.setLength(len).add(K);
        }
        if (T.distanceToSquared(A) > 1e-7) {
          turnWorld(node, d.setFromUnitVectors(a.subVectors(A, K).normalize(), b.subVectors(T, K).normalize()));
          node.updateMatrixWorld(true);
        }
        cloth[n][i].a.copy(K); cloth[n][i].b.copy(T);
        if (!st.outer) reach[row + i] = Math.max(reach[row + i], look.subVectors(T, H).dot(side) * st.side);
      }
    });
  }

  function nearest(p, c, out) {
    out.subVectors(c.b, c.a);
    const l2 = out.lengthSq(), t = l2 > 1e-8 ? clamp(((p.x - c.a.x) * out.x + (p.y - c.a.y) * out.y + (p.z - c.a.z) * out.z) / l2, 0, 1) : 0;
    return out.multiplyScalar(t).add(c.a);
  }

  /** Turns the wrist just enough that the blade misses the ground, the legs, the trunk and the head. */
  function clearBlade(floor) {
    pelvis.getWorldPosition(trunk.a); chest.getWorldPosition(trunk.b);
    head.getWorldPosition(skull.a); skull.b.copy(skull.a).y += 0.16;
    skull.a.y += 0.03;
    for (let n = 0; n < 10; n++) {
      handR.getWorldPosition(K);
      A.copy(blade.dir).applyQuaternion(handR.getWorldQuaternion(qp));
      let deep = 0.004, at = 1;
      for (let i = 2; i <= 9; i++) {
        const l = blade.len * i / 9;
        T.copy(A).multiplyScalar(l).add(K);
        if ((floor - T.y) / l > deep / at) { deep = floor - T.y; at = l; b.set(0, 1, 0); }
        for (const c of n < 5 ? solid : n < 8 ? caps : none) { // out of room: give up the cloth first, the ground last
          nearest(T, c, H);
          a.subVectors(T, H);
          const gap = a.length(), over = c.r - gap;
          if (over > 0.004 && over / l > deep / at) { deep = over; at = l; b.copy(gap > 1e-3 ? a.divideScalar(gap) : fwd); }
        }
      }
      if (deep <= 0.004) return;
      a.crossVectors(A, b);
      if (a.lengthSq() < 1e-5) a.crossVectors(A, fwd);
      turnWorld(handR, d.setFromAxisAngle(a.normalize(), Math.min(0.5, Math.asin(Math.min(1, deep / at)) * 1.08 + 0.004)));
      handR.updateMatrixWorld(true);
    }
  }

  /** Two-bone leg: puts the ankle where the step wants it and keeps the sole as the clip had it. */
  function plant(l) {
    l.thigh.getWorldPosition(H); l.calf.getWorldPosition(K); l.foot.getWorldPosition(A);
    T.copy(l.ankle);
    T.y = Math.max(T.y, here.y + 0.088); // the ankle's own height above the sole
    const up = H.distanceTo(K), low = K.distanceTo(A);
    b.subVectors(T, H);
    const len = clamp(b.length(), Math.abs(up - low) + 0.02, (up + low) * 0.998);
    b.normalize();
    T.copy(H).addScaledVector(b, len);
    pole.subVectors(K, H).addScaledVector(fwd, 0.25);
    pole.addScaledVector(b, -pole.dot(b)).normalize();
    const along = (up * up + len * len - low * low) / (2 * len);
    K2.copy(H).addScaledVector(b, along).addScaledVector(pole, Math.sqrt(Math.max(0, up * up - along * along)));
    turnWorld(l.thigh, d.setFromUnitVectors(a.subVectors(K, H).normalize(), b.subVectors(K2, H).normalize()));
    l.thigh.updateMatrixWorld(true);
    l.calf.getWorldPosition(K); l.foot.getWorldPosition(A);
    turnWorld(l.calf, d.setFromUnitVectors(a.subVectors(A, K).normalize(), b.subVectors(T, K).normalize()));
    l.calf.updateMatrixWorld(true);
    l.calf.getWorldQuaternion(qp);
    l.foot.quaternion.copy(qp.invert().multiply(l.turn));
    l.foot.updateMatrixWorld(true);
    const toe = toes[l.lead > 0 ? 0 : 1];
    if (!toe) return;
    toe.getWorldPosition(K); l.foot.getWorldPosition(A);
    if (K.y < here.y + 0.03) { // toes up, until the sole lies on the ground
      T.copy(K); T.y = here.y + 0.03;
      turnWorld(l.foot, d.setFromUnitVectors(a.subVectors(K, A).normalize(), b.subVectors(T, A).normalize()));
      l.foot.updateMatrixWorld(true);
    }
  }

  const fits = [];
  if (ok && strands.length) {
    pivot.updateMatrixWorld(true);
    measureLegs();
    drape(true);
    strands.forEach((st, n) => { st.slack = fits[n].map((x) => x * 0.55); });
  }

  return {
    begin,
    at(progress) { k = progress; },
    /** Holds one body pose (a charge) until the next move begins. */
    hold(pose) { begin(null); held = pose; },
    /** Length of the drawn blade in metres from the hand; 0 when nothing is held. */
    setBlade(len) { blade.len = len; blade.drawn = len > 0.1; },
    /** Takes length and direction from the weapon really held; `tip` is an object at its point, under the right hand. */
    fitBlade(tip) {
      if (!handR || !tip) return;
      handR.updateWorldMatrix(true, true);
      tip.getWorldPosition(a); handR.getWorldPosition(b);
      a.sub(b);
      blade.len = a.length(); blade.drawn = blade.len > 0.1;
      if (blade.drawn) blade.dir.copy(a.divideScalar(blade.len).applyQuaternion(handR.getWorldQuaternion(q).invert()));
    },
    end() { if (keys || held) begin(null); },
    step
  };
}
