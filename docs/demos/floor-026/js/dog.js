// How Burr moves: standing, sitting, lying down, digging his paws in, panting, listening. Walking and running come
// from Floor 1's code for four-legged animals, like the rest of the flock's. His shape is in dog-shape.js.
import { Beast } from './flock.js';
import { clamp, mix, smooth } from './land.js';

const { sin, cos, atan2, hypot, exp, min, max, PI } = Math;
const ease = (dt, rate) => 1 - exp(-dt * rate), turnTo = a => atan2(sin(a), cos(a));

// neck: how far the neck comes down; head: how far the nose tips; ear: how far back the good ear goes. Radians.
const HEAD = {
  stand: { neck: -.10, head: .22 }, walk: { neck: .16, head: .06 }, sit: { neck: .34, head: .52 }, lie: { neck: -.12, head: .20 }, sleep: { neck: 1.02, head: -.10, ear: .5 }, sniff: { neck: 1.42, head: -.62 }, dig: { neck: .44, head: -.10, ear: .8 },
};
// Where the paws and the body go. drop: how far the hips come down; lean: the body tips back (below 0) or forward.
const SIT = { drop: .272, lean: -.84, Front: { ahead: -.060, up: 0, toe: 0 }, Hind: { ahead: .112, up: -.104, toe: -1.24 } };
const LIE = { drop: .315, lean: .035, Front: { ahead: .100, up: -.100, toe: -1.36 }, Hind: { ahead: .046, up: -.102, toe: -1.30 } };
// Dug in: flat on the ground, front legs straight out, claws in the turf, back legs ready to push the other way.
const DIG = { drop: .292, lean: .085, Front: { ahead: .230, up: -.070, toe: -.86 }, Hind: { ahead: .085, up: -.092, toe: -1.18 } };
const PULLED = { on: -.012, drop: .012, lean: -.215, neck: .16, head: .08 }; // someone pulls with all their weight: his chest comes up, his front legs go straight, and he leans back against it. His paws don't move

export class Dog extends Beast {
  constructor(kind, options) {
    super(kind, options);
    Object.assign(this, { r: .30, sitting: 0, does: 'stand', tilt: 0, tilts: 0, panting: 0, pants: 0, wag: 0, wags: .25, droop: { a: 0, v: 0 }, sweep: 0, dug: 0, pulled: 0, strain: 0, claws: 0, kneads: 0 });
    this.bones.head.scale.setScalar(1.17); // a slightly big head reads better from a few steps away
    this.rest.tongue = this.bones.beard.position.clone(); this.rest.hips = this.bones.hips.position.z;
    for (const limb of this.limbs) { limb.joints = { ...limb.joints, toe: [...limb.joints.toe] }; limb.toe = [...limb.joints.toe]; } // so that each paw can move by itself
  }
  smallMotions() { return { breath: sin(this.time * mix(1.9, 8.4, this.panting)) * mix(.0030, .0045, this.panting) }; }

  placeHead(gait) {
    const { bones, now, time, seed } = this, nod = gait.nod, still = 1 - gait.moving, asleep = this.asleep ?? 0, D = this.dug;
    bones.hips.position.z = this.rest.hips + PULLED.on * this.strain + .004 * this.strain * sin(time * 31); // his body gives a little and shakes with the effort; his paws stay where they are
    const glance = still * (1 - asleep) * (1 - .8 * D) * (this.watching ? .12 : 1) * (sin(time * .37 + seed * 9) * .30 + sin(time * .17 + seed * 5) * .34), yaw = this.turn + glance;
    bones.neck.rotation.set(now.neck * .55 + nod * .5, yaw * .30, 0);
    bones.nape.rotation.set(now.neck * .45 + nod * .3 + this.tip * .35, yaw * .34, this.tilt * .30);
    bones.head.rotation.set(now.head - nod * .8 + this.tip * .65, yaw * .36, this.tilt * .70 + yaw * .06);
    // Mouth and tongue.
    const pant = this.panting, beat = sin(time * 8.4); bones.jaw.rotation.set(pant * (.30 + .05 * beat), 0, 0);
    bones.beard.rotation.set(pant * (.20 + .10 * beat), 0, .06 * pant * sin(time * 1.1)); bones.beard.position.copy(this.rest.tongue); bones.beard.position.z += pant * (.036 + .006 * beat); bones.beard.position.y -= pant * .004;
    // The good ear listens. The other one only flops about.
    const flick = max(0, sin(time * .61 + seed * 11) - .95) * 10 * sin(time * 27), listen = sin(time * .43 + seed * 3) * .12, back = now.ear ?? 0;
    bones.earL.rotation.set(-back * .7 - .12 * gait.gallop * 3, .25 * listen - back * .6, flick - .10 * listen); bones.earR.rotation.set(-back * .3, 0, -.05 * listen);
    bones.horns.rotation.set(this.droop.a * .9, 0, this.droop.a * .7);
    // The tail hangs, sweeps when he is pleased, streams out behind when he runs, and lies on the ground when he sits.
    const sweep = sin(this.sweep), late = sin(this.sweep - .9), much = .4 + .6 * this.wag, S = this.pose.lean / SIT.lean, L = this.lying;
    bones.tail.rotation.set(.14 * gait.moving + .72 * gait.gallop + 1.42 * S + (.84 - .42 * D) * L, sweep * (.16 + .34 * this.wag) * much, sweep * .30 * this.wag);
    bones.bell.rotation.set(.08 * gait.moving + .34 * gait.gallop + .34 * S + .42 * L, late * (.20 + .40 * this.wag) * much, 0);
  }

  /** does: 'stand', 'sniff', 'sit', 'lie', 'sleep' or 'dig'. pace: metres a second. pulled: how hard someone is pulling him, 0 to 1. */
  step(dt, near) {
    const { now, tuck, droop } = this, does = this.pace > .12 ? 'stand' : this.does, digs = does === 'dig', down = does === 'lie' || does === 'sleep' || digs;
    // He sits first and slides his paws out, and gets up the other way round.
    const sits = does === 'sit' || down ? 1 : 0; this.sitting = clamp(this.sitting + (sits ? dt / .75 : this.lying > .35 ? 0 : -dt / .60)); this.lying = clamp(this.lying + (down && this.sitting > .55 ? dt / .95 : -dt / .70));
    const S = smooth(this.sitting, 0, 1), L = smooth(this.lying, 0, 1), s = S * (1 - L), fold = max(S, L, .0001);
    this.asleep = (this.asleep ?? 0) + ((does === 'sleep' && this.lying > .9 ? 1 : 0) - (this.asleep ?? 0)) * ease(dt, 1.1);
    this.claws = clamp(this.claws + (digs && this.lying > .45 ? dt / .6 : -dt / .4)); this.dug = smooth(this.claws, 0, 1) * L; this.strain += ((digs ? this.pulled : 0) - this.strain) * ease(dt, 7); const D = this.dug, P = this.strain, low = (a, b) => mix(a, b, D);
    now.fold = max(S, L); now.drop = SIT.drop * s + (low(LIE.drop, DIG.drop) + PULLED.drop * P) * L; now.lean = SIT.lean * s + (low(LIE.lean, DIG.lean) + PULLED.lean * P) * L; now.roll = .10 * L * (1 - D);
    for (const leg of ['Front', 'Hind']) for (const key of ['ahead', 'up', 'toe']) tuck[leg][key] = (SIT[leg][key] * s + low(LIE[leg][key], DIG[leg][key]) * L) / fold;
    // One front paw after the other works its claws into the turf: when he has just lain down, and again when he is pulled.
    this.kneads = max(D > .5 ? P * .5 : 0, this.kneads - dt); const knead = D * min(1, this.kneads);
    for (const { leg, side, joints: { toe }, toe: home } of this.limbs) if (leg === 'Front') { const t = this.time * 7.5 + (side === 'L' ? 0 : PI); toe[2] = home[2] - .028 * knead * sin(t); toe[1] = home[1] + .022 * knead * max(0, cos(t)); toe[0] = home[0]; }
    // The body eases between poses by itself, so the head follows the same timing.
    const stand = HEAD[this.pace > .3 ? 'walk' : does === 'sniff' ? 'sniff' : 'stand'], k = ease(dt, does === 'sniff' ? 7 : 4.5), nose = does === 'sniff' ? .035 * sin(this.time * 9) : 0;
    for (const key of ['neck', 'head', 'ear']) { const v = o => o[key] ?? 0, goal = mix(mix(mix(v(stand), v(HEAD.sit), S), mix(v(HEAD.lie), v(HEAD.dig), D), L), v(HEAD.sleep), this.asleep) + (PULLED[key] ?? 0) * P; now[key] = (now[key] ?? goal) + (goal + (key === 'head' ? nose : 0) - (now[key] ?? goal)) * k; }

    let yaw = 0, tip = 0;
    if (this.watching && this.y !== undefined) { const dx = this.watching.x - this.x, dz = this.watching.z - this.z, far = hypot(dx, dz); yaw = clamp(turnTo(atan2(dx, dz) - this.facing), -1.5, 1.5); tip = clamp(-atan2(this.watching.y - this.y - (L > .5 ? .30 : .62), far), -.75, .45); }
    this.turn += (yaw - this.turn) * ease(dt, 4.2); this.tip += (tip - this.tip) * ease(dt, 4.2); this.tilt += (this.tilts - this.tilt) * ease(dt, 6.5);
    this.panting += (this.pants - this.panting) * ease(dt, 2.5); this.wag += (this.wags - this.wag) * ease(dt, 2.2); this.sweep += dt * mix(1.1, 10.5, this.wag);
    // The hanging ear has a little weight of its own.
    const jolt = clamp(((this.y ?? 0) + this.tilt * .12 + this.turn * .05 + this.bones.hips.position.y - (this.was ?? 0)) / max(dt, .001), -2, 2); this.was = (this.y ?? 0) + this.tilt * .12 + this.turn * .05 + this.bones.hips.position.y; const push = clamp((jolt - (this.jolt ?? jolt)) / max(dt, .001), -30, 30); this.jolt = jolt;
    for (let left = min(dt, .1); left > 1e-4; left -= .02) { const h = min(.02, left); droop.v += (-130 * droop.a - 7 * droop.v - push * .9) * h; droop.a = clamp(droop.a + droop.v * h, -.5, .6); }
    this.settle(dt, near, max(S * .7, L));
  }
}
