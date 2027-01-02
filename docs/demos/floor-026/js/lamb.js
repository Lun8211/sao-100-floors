// The lamb. How it hops, drinks, wags its tail and calls, how it spends the day beside its mother, and what it does
// while it is lost (quest.js). Once you have brought it back, it is the one that comes to lie beside you under the tree. Its shape is in
// flock-shape.js, and walking and running come from Floor 1's code for four-legged animals, like the rest of the flock's.
import * as THREE from 'three';
import { Beast } from './flock.js';
import { turnTo } from './flock-life.js';
import { groundAt, landAt, clamp, smooth } from './land.js';
import { besideYou } from './carry.js';

const { sin, cos, atan2, hypot, exp, sqrt, min, max, abs, PI } = Math;
const SIZE = .66, MOTHER = 21; // how big it is drawn, and which of the flock it belongs to
const BLEATS = [.46, .64, .98]; // how long each of its sounds lasts, in seconds
const CRIES = [[[0, .98]], [[0, .66], [1.05, 1.12]]]; // the same for its two worried ones: when it opens its mouth, and for how long
const KNEEL = .31; // how far into lying down it is when only the front legs have folded
const ease = (dt, rate) => 1 - exp(-dt * rate);
const lift = new THREE.Matrix4(), tip = new THREE.Matrix4();
// Across somebody's shoulders, as shepherds carry one: its head to their left, its body behind their neck with the belly
// toward it, and its legs over their shoulders and down into their hands. at: metres from the neck, toward their left, up
// and ahead. back: how far its back is turned from up to behind them. hips and chest bend it round the neck a little. The
// rest turns its bones, in radians; for the legs that is upper, lower and foot. feet: where they hold its legs. shins: which
// way the legs run there, upward.
export const RIDE = {
  at: [.01, .085, -.183], back: 1.55, pivot: [0, .57, -.03], hips: [-.2, 0, 0], chest: [.35, 0, 0], neck: [.1, 0, .2], nape: [.1, 0, .25], head: [.05, 0, .85],
  legs: {
    FrontL: [[-.67, .18, -.18], [.63, .36, .50], [-.11, .01, .90]], FrontR: [[-.65, -.25, .25], [.81, .01, .03], [.15, .11, .70]],
    HindL: [[.69, -.22, -.27], [-.95, -.65, .27], [.28, .36, 1.19]], HindR: [[.68, .26, .31], [-1.18, .13, -.03], [0, .11, .84]],
  },
  feet: { L: [.102, -.062, .077], R: [-.100, -.053, .087] }, shins: { L: [.035, .116, -.052], R: [-.050, .138, -.040] },
};
const A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3(), P = new THREE.Vector3(), Q = new THREE.Quaternion(), S = new THREE.Vector3(), yoke = new THREE.Matrix4(), spin = new THREE.Matrix4(), leans = new THREE.Euler();

export class Lamb extends Beast {
  constructor(kind, options) {
    super(kind, options);
    this.bones.head.scale.set(1.20, 1.18, .91); // a round head with a short nose
    Object.assign(this, { r: .20, leap: null, wag: 0, wags: 0, sweep: 0, mouth: 0, cries: 0, butts: 0, drinks: 0, kneels: false, drop: null, shivers: 0, shakes: 0 });
    this.legs = ['Front', 'Hind'].flatMap(f => ['Upper', 'Lower', 'Foot'].flatMap(p => ['L', 'R'].map(s => this.bones[f + p + s]))).map(bone => ({ bone, y: bone.rotation.y, z: bone.rotation.z }));
  }
  /** Walking only bends its legs forward and back. This takes back any other way they have been turned. */
  straighten() { for (const { bone, y, z } of this.legs) { bone.rotation.y = y; bone.rotation.z = z; } }
  /** All four feet off the ground at once, as lambs do for no reason. high: metres. */
  hop(high = .18) { if (!this.leap && this.lying < .02) this.leap = { t: 0, long: 2 * sqrt(2 * high / 9.81), high, turn: 0 }; }
  get feet() { return RIDE.feet; } get shins() { return RIDE.shins; }
  /** On somebody's shoulders. frame: their neck, with x to their left, y up and z ahead. on: 0 on the ground to 1 all the way up. null: it has only been taken hold of. */
  ride(frame, on) { this.riding ??= { from: this.place.clone(), frame: new THREE.Matrix4(), on: 0, to: null }; if (frame) this.riding.frame.copy(frame); this.riding.on = on; this.leap = this.drop = null; }
  /** It turns side-on to whoever kneels in front of it, before they lift it. */
  faceTo(angle) { if (this.riding) this.riding.to = angle; }
  /** Where to take hold of it: under the chest ('L') and under the back legs ('R'), in the world. */
  grip(k, out) { return out.set(.05, .38, k === 'L' ? .19 : -.24).applyMatrix4(this.place); }
  /** Somebody begins to put it down at (x, z): from now on `ride` takes it there as `on` goes to 0. */
  lower(x, z, facing) { if (this.riding) this.riding.from.compose(A.set(x, groundAt(x, z), z), Q.setFromAxisAngle(B.set(0, 1, 0), facing), S.setScalar(this.size)); this.riding.to = null; }
  /** Down again. */
  alight(x, z, facing) { this.riding = null; this.straighten(); Object.assign(this, { x, z, facing, y: undefined, pace: 0, lying: 0, liesDown: false }); }
  rides(dt) {
    const { riding: { from, frame, on, to }, bones } = this, less = exp(-dt * 7); let steps = 0;
    if (to !== null && on <= 0) { const off = turnTo(to - this.facing); steps = min(.9, abs(off) * 2); this.facing += clamp(off, -dt * 5, dt * 5); this.up.p *= less; this.up.r *= less; from.compose(A.set(this.x, this.y, this.z), Q.setFromEuler(leans.set(this.up.p, this.facing, this.up.r, 'YXZ')), S.setScalar(this.size)); }
    this.lying *= less; for (const key of ['fold', 'drop', 'lean', 'roll', 'dip']) this.now[key] = (this.now[key] ?? 0) * less; this.reach *= less; this.turn *= .9; this.tip *= .9; this.straighten(); this.update(dt, steps, 'stand', null);
    const set = (bone, [x, y, z]) => { bone.rotation.x += (x - bone.rotation.x) * on; bone.rotation.y += (y - bone.rotation.y) * on; bone.rotation.z += (z - bone.rotation.z) * on; }, sway = sin(this.time * 1.9) * .02;
    set(bones.hips, RIDE.hips); set(bones.chest, RIDE.chest);
    for (const leg in RIDE.legs) { const [upper, lower, foot] = RIDE.legs[leg], end = leg.slice(0, -1), s = leg.at(-1); set(bones[end + 'Upper' + s], [upper[0], upper[1], upper[2] + sway]); set(bones[end + 'Lower' + s], lower); set(bones[end + 'Foot' + s], foot); }
    const look = .16 * sin(this.time * .5 + 1), m = this.mouth; set(bones.neck, [RIDE.neck[0] + sway + .08 * m, RIDE.neck[1] + look, RIDE.neck[2]]); set(bones.nape, [RIDE.nape[0], RIDE.nape[1] + look, RIDE.nape[2]]); set(bones.head, [RIDE.head[0] - .25 * m, RIDE.head[1], RIDE.head[2]]);
    // Its own frame, as theirs sees it.
    A.set(1, 0, 0); B.set(0, cos(RIDE.back), -sin(RIDE.back)); C.crossVectors(B, A); yoke.makeBasis(C, B, A).setPosition(...RIDE.at).premultiply(frame); yoke.multiply(spin.makeScale(this.size, this.size, this.size)).multiply(spin.makeTranslation(-RIDE.pivot[0], -RIDE.pivot[1], -RIDE.pivot[2]));
    if (on >= 1) { this.place.copy(yoke); return; }
    // Up in front of them, over their head, and down behind their neck.
    from.decompose(A, Q, S); const q = Q.clone(), p = A.clone(), u = 1 - on; yoke.decompose(P, Q, S); q.slerp(Q, smooth(on, .15, .9));
    const hang = B.set(0, -RIDE.pivot[1] * this.size, 0).applyQuaternion(q), mid = C.set(0, -RIDE.pivot[1] * this.size, 0).applyQuaternion(Q); // the path is that of the middle of its body, not of its feet
    p.y += RIDE.pivot[1] * this.size; P.sub(mid); p.multiplyScalar(u * u * u).addScaledVector(mid.set(0, .05, .46).applyMatrix4(frame), 3 * u * u * on).addScaledVector(mid.set(0, .92, -.22).applyMatrix4(frame), 3 * u * on * on).addScaledVector(P, on * on * on); this.place.compose(p.add(hang), q, S);
  }
  /** Opens its mouth and stretches its neck for as long as the sound lasts. */
  call(seconds = .6) { this.cries = seconds; }

  placeHead(gait) {
    super.placeHead(gait);
    const { bones, mouth, drinks, time } = this, air = this.leap ? sin(PI * this.leap.t / this.leap.long) : 0;
    bones.neck.rotation.x += .10 * mouth - .10 * air; bones.nape.rotation.x += .16 * mouth; bones.head.rotation.x += -.34 * mouth + drinks * (-.10 + .05 * sin(time * 11)); bones.jaw.rotation.x += .34 * mouth + drinks * .06;
    bones.earL.rotation.z += .30 * air; bones.earR.rotation.z -= .30 * air; // the ears fly up
    bones.nape.rotation.x -= .5 * max(0, this.butts) * drinks; // a good push now and then, to get more milk
    bones.tail.rotation.set(-.14 * gait.moving - .55 * air - .25 * this.wag, 0, bones.tail.rotation.z * (1 - this.wag) + this.wag * .62 * sin(this.sweep));
  }
  step(dt, near) {
    if (this.leap && (this.leap.t += dt) >= this.leap.long) this.leap = null;
    this.cries = max(0, this.cries - dt); this.mouth += ((this.cries > .08 ? 1 : 0) - this.mouth) * ease(dt, 15);
    this.shakes += (this.shivers - this.shakes) * ease(dt, 3);
    this.wag += (this.wags - this.wag) * ease(dt, 5); this.sweep += dt * 27; this.drinks += ((this.wants === 'drink' ? 1 : 0) - this.drinks) * ease(dt, 4);
    if (this.kneels || this.lying > 0 && this.wants === 'drink') this.liesDown = this.kneels && this.lying < KNEEL; // down on its front knees, and no farther
    this.butts = this.drinks > .5 ? max(0, sin(this.time * 1.3 + 2) - .86) * 7 * abs(sin(this.time * 7)) : 0;
    if (this.riding) return this.rides(dt); super.step(dt, near); if (this.kneels) this.lying = min(this.lying, KNEEL);
  }
  settle(dt, near, L) {
    super.settle(dt, near, L);
    if (this.drop) { // the turf has gone from under it
      const d = this.drop, floor = groundAt(this.x, this.z); d.t += dt; d.v += 9.81 * dt; d.y -= d.v * dt; if (d.y <= floor && d.t > .1) { this.drop = null; this.y = floor; this.lying = .85; this.liesDown = true; } else this.y = d.y;
      this.place.elements[13] = this.y; this.place.multiply(lift.makeTranslation(0, .4, 0)).multiply(tip.makeRotationX(.30 * sin(d.t * 3.2))).multiply(lift.makeRotationZ(.34 * sin(d.t * 2.6))).multiply(lift.makeTranslation(0, -.4, 0));
    } else if (this.shakes > .02) this.place.multiply(tip.makeRotationZ(.011 * this.shakes * sin(this.time * 47))).multiply(tip.makeRotationY(.008 * this.shakes * sin(this.time * 39)));
    if (!this.leap) return;
    const p = this.leap.t / this.leap.long, up = 4 * p * (1 - p) * this.leap.high / this.size, nose = -.26 * cos(PI * p); // front feet up first, and down first
    this.place.multiply(lift.makeTranslation(0, .5 + up, 0)).multiply(tip.makeRotationX(nose)).multiply(lift.makeTranslation(0, -.5, 0));
  }
}

const COMES_AFTER = 45, LEAVES = 71.3; // seconds of sitting, from environment.yaml (tree_rest); and the minute the others go

/** herd: the flock it lives with. solid: what you can't walk through. */
export function createLamb({ flock, herd, solid, tree }) {
  const { life, beasts } = herd, ewe = beasts[MOTHER], L = flock.add('lamb', { size: SIZE, seed: .43 }, Lamb), heard = [];
  L.own = ewe; life.avoid(L); solid.push(L); // the others walk round it, and its mother lets it come as close as it likes
  const { between, chance } = life, you = { x: 0, y: 0, z: 0, speed: 0 };
  let side = 1, act = 'stands', left = 2, goals = [], quiet = 6, lost = null, calls = [], clock = 0, trouble = null, hole = null, kept = false, handed = null, thirsty = 0, out = false, answers = 0, comes = false; // kept: it has been carried, and lies down where you put it. handed: seconds since you set it down in front of Halden. out: you are out of the hole with it. answers: seconds until its mother answers. comes: she is on her way. lost: where, { x, z }. trouble: seconds to the fall, below 0. hole: the one it has fallen into

  /** A place beside its mother. ahead and out: metres from the middle of her. */
  const beside = (ahead, out) => { const s = sin(ewe.facing), c = cos(ewe.facing); return { x: ewe.x + s * ahead + c * out * side, z: ewe.z + c * ahead - s * out * side }; };
  const away = p => hypot(p.x - L.x, p.z - L.z), still = () => ewe.pace < .05 && !ewe.fright;
  const face = (dt, angle, rate = 2.6) => { const off = turnTo(angle - L.facing); L.facing += clamp(off, -1, 1) * min(1, dt * rate); return abs(off); };
  function begin(what, seconds) { act = what; left = seconds; L.wags = 0; L.kneels = false; L.liesDown = what === 'lies'; L.wants = what === 'nibbles' ? 'graze' : what === 'looks' ? 'look' : 'stand'; }
  function put() { const p = beside(-.1, .85); Object.assign(L, { x: p.x, z: p.z, y: undefined, pace: 0, facing: ewe.facing, leap: null, watching: null, lying: herd.asleep ? 1 : 0 }); begin(herd.asleep ? 'lies' : 'stands', between(1, 3)); }
  function cry(loud = 1) { if (quiet > 0) return; quiet = between(9, 26); const n = Math.floor(3 * chance()); L.call(BLEATS[n]); heard.push({ name: 'lamb-bleat-' + (n + 1), at: L, loud }); }

  // ---- Lost: it stays about one place, looks this way and that, and calls. At night it lies down and is quiet. ----
  function lose(place) { lost = place; hole = trouble = null; L.riding = null; L.straighten(); kept = out = comes = ewe.alone = false; handed = company = null; thirsty = answers = 0; herd.seek = null; herd.nearby = -1; herd.lambComes = false; calls = []; L.shivers = 0; L.alone = !!place; quiet = 3; if (place) { Object.assign(L, { x: place.x + 1.2, z: place.z + .6, y: undefined, pace: 0, facing: 4.2, leap: null, lying: 0 }); begin('stands', 2); } else put(); }
  function wail(n, soon = 0) { calls = CRIES[n].map(([at, long]) => [clock + soon + at, long]); heard.push({ name: 'lamb-lost-' + (n + 1), at: L, loud: 1, lost: true }); }
  // It doesn't know yet what it means when the birds go and the bells stop. It looks at the goats, runs the wrong way, and stands still.
  function uneasy(dt, goats) {
    L.liesDown = false; L.kneels = false; act = 'uneasy'; left = 0;
    if (trouble < -6) { L.wants = 'look'; L.watching = goats; return life.stir(L, dt, null); }
    if (trouble < -2.6) { if (quiet < 8) { quiet = 9; wail(0); } L.wants = 'stand'; L.watching = null; const a = clock * 1.55; return life.stir(L, dt, { x: lost.x + 1.9 * sin(a), z: lost.z + 1.9 * cos(a), speed: 2.3 }); }
    if (quiet > 5 && quiet < 8.9) { quiet = 4; wail(0); } L.wants = 'look'; L.watching = you; L.shivers = 1; life.stir(L, dt, null);
  }
  /** The ground has gone: down it falls. */
  function fall(spot) { hole = spot; trouble = null; L.drop = { y: landAt(L.x, L.z) - .04, v: 0, t: 0 }; /* the pieces start from where the turf lay before it sagged */ L.leap = null; begin('falls', 4.5); quiet = 3.2; }
  function below(dt, dark) { // at the bottom: shaking, and calling for somebody
    const dx = L.x - hole.x, dz = L.z - hole.z, d = hypot(dx, dz), most = hole.r * .42, near = hypot(you.x - L.x, you.z - L.z); if (d > most) { L.x = hole.x + dx / d * most; L.z = hole.z + dz / d * most; }
    L.shivers = 1; L.watching = near < 14 ? { ...you } : null; if (L.drop) return;
    if (dark && near > 14) { L.liesDown = true; L.wants = 'stand'; act = 'looks'; left = 1; return life.stir(L, dt, null); }
    if ((left -= dt) < 0) { if (act === 'falls' || act === 'looks') begin('stands', between(4, 8)); else begin('looks', between(3, 6)); } L.liesDown = act === 'falls' && left > 1.6;
    if (quiet < 0) { quiet = between(8, 13); wail(chance() < .5 ? 0 : 1); } life.stir(L, dt, null); if (near < 6 && act !== 'falls') face(dt, atan2(you.x - L.x, you.z - L.z), 1.4);
  }
  /** Somebody has it. It is quiet now, nearly. */
  function held(dt) {
    clock += dt; L.shivers = 0; L.wags = comes && away(ewe) < 6 ? .6 : 0; L.watching = null; while (calls.length && clock > calls[0][0]) L.call(calls.shift()[1]);
    if (quiet < 0) { quiet = between(14, 32); const n = Math.floor(3 * chance()); L.call(BLEATS[n]); heard.push({ name: 'lamb-bleat-' + (n + 1), at: L, loud: .55 }); if (out && !comes && !answers) answers = 1.5; }
  }
  // ---- Its mother knows that voice. She answers, and comes. ----
  const LONGFOLD = { x: -640, z: 160 }; // the way home
  const REACHES = 290, HILL = 620; // metres: how far off she still hears it, and how far from the tree she goes
  function ewecall(loud = 1) { heard.push({ name: 'ewe-call-' + (1 + Math.floor(2 * chance())), at: ewe, loud, far: true }); ewe.left = 1; }
  function mother(dt, dark) {
    const far = away(ewe), held = L.riding || kept, hers = !held && handed === null && !lost;
    if (answers > 0 && (answers -= dt) <= 0) { answers = 0; if (!comes && far < REACHES && (!herd.asleep || ewe.alone) && hypot(L.x, L.z) < HILL) { comes = true; ewecall(); heard.push({ answered: true }); eweQuiet = 5; } }
    if (comes && held && (hypot(L.x, L.z) > HILL || far > 420)) comes = false; // not into the town
    if (!comes) { // it is still out there, and she won't go home without it
      if (waits && master && hypot(ewe.x - waits.x, ewe.z - waits.z) > 60 && !master.seen(ewe.x, ewe.z) && !master.seen(waits.x, waits.z)) Object.assign(ewe, { x: waits.x, z: waits.z, y: undefined, pace: 0, floor: null }); // she went there while you weren't looking
      ewe.alone = !!waits; herd.seek = waits ? { i: MOTHER, ...waits, near: 1.5, grazes: !dark, lies: dark } : null; return;
    }
    ewe.alone = true; if ((eweQuiet -= dt) < 0) { eweQuiet = far > 8 ? between(5, 9) : between(13, 26); if (!hers || thirsty === 1) ewecall(far > 8 ? 1 : .6); }
    if (!hers) { herd.seek = { i: MOTHER, x: L.x, y: (L.y ?? 0) + .4, z: L.z, near: L.riding ? 2.7 : 1.7 }; return; }
    L.alone = true; if (thirsty || lingers) { herd.seek = { i: MOTHER, x: L.x, y: (L.y ?? 0) + .4, z: L.z, stays: true, grazes: act === 'drinks' || thirsty === 0 }; return; }
    // Back to the others, and it goes with her. If they have gone home already, the two of them go with Halden.
    const strayed = herd.strayed(MOTHER), H = master?.halden, led = H && !H.home && hypot(H.x - ewe.x, H.z - ewe.z) < 70; if (strayed < 320 && !herd.asleep) { comes = ewe.alone = L.alone = false; herd.seek = null; return; }
    if (!led && !(master?.seen(ewe.x, ewe.z) ?? hypot(you.x - ewe.x, you.z - ewe.z) < 200)) { comes = ewe.alone = L.alone = false; herd.send(MOTHER); return; } // out of sight, they are home
    herd.seek = led ? { i: MOTHER, x: H.x, y: H.y + 1, z: H.z, near: 3.2, most: 2.2 } : { i: MOTHER, ...LONGFOLD, near: 9, most: 1.3 };
  }
  let waits = null, lingers = false, master = null; // waits: where she stands while it is missing, when the others go home. lingers: you are about to name it. master: shepherd.js
  let eweQuiet = 0;
  /** In front of Halden: it stands still and is looked at, until it may go to her. */
  function shown(dt) {
    clock += dt; L.shivers = 0; const near = away(ewe), was = handed; handed += dt; if (handed === dt && !comes) { comes = true; eweQuiet = 2; } L.liesDown = false; L.wants = 'look'; L.wags = near < 7 ? 1 : 0; L.watching = handed % 5 < 2.4 ? you : ewe;
    for (const t of [.7, 3.6, 8]) if (was < t && handed >= t) { const n = Math.floor(3 * chance()); L.call(BLEATS[n]); heard.push({ name: 'lamb-bleat-' + (n + 1), at: L, loud: .8 }); }
    life.stir(L, dt, null); if (lets && near < 9 || handed > 240) { handed = null; lost = null; thirsty = 1; begin('follows', 0); if (near < 9) L.hop(.2); }
  }
  let lets = false;
  /** Beside you, where you put it down. It stays, and looks up at you now and then. */
  function stays(dt) { clock += dt; L.shivers = 0; L.liesDown = true; if ((left -= dt) < 0) begin(act === 'looks' ? 'lies' : 'looks', act === 'looks' ? between(9, 18) : between(3, 5)); L.liesDown = true; L.watching = act === 'looks' ? you : null; life.stir(L, dt, null); }
  function alone(dt, minute) {
    const close = hypot(you.x - L.x, you.z - L.z), dark = minute > 91 || minute < 9, out = hypot(L.x - lost.x, L.z - lost.z); clock += dt;
    L.watching = close < 16 && !dark ? you : null; if (ewe.act === 'look' && !herd.asleep) ewe.watching = { x: lost.x, y: (L.y ?? 0) + .5, z: lost.z }; // she knows
    while (calls.length && clock > calls[0][0]) L.call(calls.shift()[1]);
    if (hole) return below(dt, dark); if (trouble !== null && trouble > -12) return uneasy(dt, herd.among);
    if (dark) { if (act !== 'lies') begin('lies', 30); return life.stir(L, dt, null); }
    if (quiet < 0 && !L.leap) { const n = chance() < .5 ? 0 : 1; quiet = between(10, 15); wail(n); if (act === 'lies' || act === 'nibbles') begin('looks', 4); }
    if (close < 4.2 && out < 3.4 && act !== 'backs') begin('backs', 1.4); // not too near
    if ((left -= dt) < 0) { const n = chance(); if (n < .42) { const a = between(0, 2 * PI), r = between(.6, 2.6); begin('strays', 6); goals = [{ x: lost.x + r * sin(a), z: lost.z + r * cos(a) }]; } else if (n < .80) begin('looks', between(3, 6)); else if (close > 20) begin('lies', between(8, 16)); else begin('stands', between(2, 4)); }
    if (act === 'backs') { const dx = L.x - you.x, dz = L.z - you.z, d = hypot(dx, dz) || 1; return life.stir(L, dt, { x: L.x + dx / d * 2, z: L.z + dz / d * 2, speed: 1.1 }); }
    if (act === 'strays') { if (life.stir(L, dt, { ...goals[0], speed: .7 }) < .3) left = 0; return; }
    life.stir(L, dt, null); if (act === 'looks' && close < 16) face(dt, atan2(you.x - L.x, you.z - L.z), 1.6);
  }

  // ---- Somebody has sat still for a while. It comes up to them, has a good look, and lies down against their side. ----
  let friend = false, company = null; // friend: you have brought it back, now or on an earlier visit. company: { stage, t, bed, way }
  function keepsCompany(dt, seat, sat, minute) {
    const C = company ??= { stage: 'walks', t: 0, gone: 0, bed: besideYou(seat, tree), seat, looks: 0 }, { bed } = C; C.t += dt; L.kneels = false; L.latched = false; C.gone = sat ? 0 : C.gone + dt; const then = stage => { C.stage = stage; C.t = 0; C.way = null; };
    if (C.stage !== 'returns' && (minute > LEAVES || herd.asleep || (!sat && (C.stage === 'walks' || C.gone > 7)))) then('returns'); // it goes when you have gone, or when the others do
    act = 'visits'; L.wags = C.stage === 'greets' ? 1 : 0; L.wants = 'stand'; L.watching = null; L.liesDown = false;
    if (C.stage === 'walks') {
      const [ox, oz] = C.seat.out, s = .55 * bed.side; C.way ??= herd.wayTo(L, { x: C.seat.x + ox * 1.9 + oz * s, z: C.seat.z + oz * 1.9 - ox * s }); const last = C.way.length < 2, left = life.stir(L, dt, { ...C.way[0], speed: last ? 1.0 : 1.7 });
      if (left < (last ? .25 : 1.0)) { C.way.shift(); if (!C.way.length) then('greets'); } else if (!last) hopping(dt, .5); return;
    }
    if (C.stage === 'greets') {
      life.stir(L, dt, null); face(dt, atan2(you.x - L.x, you.z - L.z), 2.6); L.wants = 'look'; L.watching = you; if (C.t > 1.1 && !C.said) { C.said = true; L.call(BLEATS[0]); heard.push({ name: 'lamb-bleat-1', at: L, loud: .5 }); } if (C.t > 3.6) then('settles'); return;
    }
    if (C.stage === 'settles') { if (life.stir(L, dt, { x: bed.x, z: bed.z, speed: .6 }) < .12 || C.t > 7) then('lies'); return; }
    if (C.stage === 'lies') {
      life.stir(L, dt, null); const turned = L.lying > .01 || face(dt, bed.facing, 2) < .14; L.liesDown = turned && sat > 0; if (L.lying > .01 && !sat) L.liesDown = false;
      if ((C.looks -= dt) < -14 - 8 * L.seed) C.looks = 3.6; if (C.looks > 0 || C.gone > 1) { L.wants = 'look'; L.watching = you; } return; // now and then it looks up at you
    }
    if (away(ewe) < 4) { company = null; begin('follows', 0); return; } // back to its mother
    if (!C.way || C.t > 2) { C.t = 0; C.way = herd.wayTo(L, beside(-.35, .9)); } if (life.stir(L, dt, { ...C.way[0], speed: 2.9 }) < 1 && C.way.length > 1) C.way.shift(); hopping(dt, .6);
  }
  function next() {
    const n = chance(), near = hypot(you.x - L.x, you.z - L.z) < 3;
    if (act === 'plays' || act === 'lies') return begin('looks', between(1.5, 3));
    if (n < .24) begin('drinks', between(7, 13)); else if (n < .54 && !near) { begin('plays', 12); goals = Array.from({ length: 3 + Math.floor(3 * chance()) }, () => { const a = between(0, 2 * PI), r = between(1.5, 3.6); return { x: ewe.x + r * sin(a), z: ewe.z + r * cos(a) }; }).filter(p => life.open(p.x, p.z, .6)); }
    else if (n < .68) begin('lies', between(20, 45)); else if (n < .84) begin('nibbles', between(3, 7)); else begin('looks', between(2, 4));
  }
  const was = { x: ewe.x, z: ewe.z }; // where its mother was a moment ago
  const hopping = (dt, often) => { if (!L.leap && L.pace > 1 && chance() < dt * often) L.hop(between(.10, .20)); };

  function update(dt, { player, minute, rest }) {
    Object.assign(you, { x: player.at.x, y: player.at.y + 1.5, z: player.at.z, speed: player.speed }); quiet -= dt; L.unseen = !!L.riding && L.riding.on > .3 && !player.body.visible; const dark = minute > 91 || minute < 9; if (comes || waits || ewe.alone || handed !== null || L.riding) mother(dt, dark);
    if (L.riding) { kept = handed === null; hole = null; return held(dt); } if (handed !== null) return shown(dt); if (kept) return stays(dt); if (lost) return alone(dt, minute);
    const sat = rest?.seconds ?? 0, free = friend && !thirsty && !comes && !dark && !herd.asleep, met = hypot(you.x - L.x, you.z - L.z); herd.nearby = friend && !comes ? MOTHER : -1; herd.lambComes = !!company || (free && met < 70);
    if (company || (free && sat > COMES_AFTER && met < 70 && minute < LEAVES - .5 && player.seat && act !== 'drinks')) return keepsCompany(dt, player.seat, sat, minute);
    const gap = away(ewe), moved = hypot(ewe.x - was.x, ewe.z - was.z) > 4; was.x = ewe.x; was.z = ewe.z; // the whole flock has been put somewhere else
    if (moved || gap > 30 || L.x === 0 && L.z === 0) put();
    const close = hypot(you.x - L.x, you.z - L.z), shy = close < (you.speed > 3 ? 6 : 2.3); // it lets you look, but not touch
    L.watching = close < 7 && !herd.asleep && act !== 'drinks' && act !== 'plays' ? you : null;
    if (shy) { const s = sin(ewe.facing), c = cos(ewe.facing), k = (you.x - ewe.x) * c - (you.z - ewe.z) * s; if (abs(k) > .5 && (k > 0 ? 1 : -1) === side && act !== 'follows') { side = -side; begin('follows', 3); } } // behind its mother, where you can't reach it

    if (herd.asleep && (!ewe.alone || ewe.liesDown)) { if (act !== 'lies') begin('lies', 60); const p = beside(-.15, .82); if (away(p) > .5 && L.lying < .05 && !L.liesDown) life.stir(L, dt, { ...p, speed: 1 }); else life.stir(L, dt, null); return; }
    const playing = act === 'plays' && ewe.pace < .5 && !ewe.fright; // a step or two of hers doesn't end a game
    if ((!still() && gap > 1.1 && !playing) || gap > 5 || act === 'follows') { // keep up with her
      if (act !== 'follows') begin('follows', 0);
      const p = beside(-.35, .86), lead = .5 * ewe.pace, goal = { x: p.x + sin(ewe.facing) * lead, z: p.z + cos(ewe.facing) * lead }, far = away(goal);
      if (gap > 5) cry(); L.liesDown = false; hopping(dt, ewe.fright ? .2 : .45);
      // The quick way round is not through her.
      const through = gap < 1.5 && ((L.x - ewe.x) * (p.x - ewe.x) + (L.z - ewe.z) * (p.z - ewe.z)) < 0, round = through ? { x: ewe.x - sin(ewe.facing) * 1.25, z: ewe.z - cos(ewe.facing) * 1.25 } : goal;
      life.stir(L, dt, far > .25 || through ? { ...round, speed: clamp(ewe.pace + 1.1 * (far - .15), through ? 1.3 : .25, 4.9) } : null);
      if (far < .35 && still()) { if (thirsty === 1) { thirsty = 2; begin('drinks', 16); } else begin('stands', between(1, 3)); } return;
    }
    if (thirsty === 2 && act !== 'drinks') thirsty = 0; if ((left -= dt) < 0) next();
    if (act === 'drinks') { // head under her, tail going
      if (ewe.lying > .05 || ewe.act === 'aside') return next(); ewe.left = max(ewe.left ?? 0, 1.5); L.looks = 1; L.around = (L.around ?? []).filter(s => s !== ewe);
      const p = beside(.07, .52), there = away(p) < .10, aim = ewe.facing + PI + side * .74; if (!there && !L.latched) { life.stir(L, dt, { ...p, speed: clamp(away(p) * 1.6, .25, 1.4) }); left += dt; return; }
      L.latched = true; life.stir(L, dt, null); const off = face(dt, aim, 3.2); L.wants = off < .3 ? 'drink' : 'stand'; L.kneels = off < .3; L.wags = L.lying > .25 ? 1 : 0; return;
    } L.latched = false;
    if (act === 'plays') {
      const goal = goals[0]; if (!goal) { life.stir(L, dt, null); if (L.pace < .3 && !L.hopped) { L.hopped = true; L.hop(.24); left = min(left, 1.2); } return; }
      L.hopped = false; if (life.stir(L, dt, { ...goal, speed: 3.1 }) < .7) goals.shift(); hopping(dt, 1.3); return;
    }
    if (act === 'nibbles' && gap > 1.6) { const p = beside(.1, .9); life.stir(L, dt, { ...p, speed: .5 }); return; }
    if (act === 'stands' && quiet < 0 && chance() < dt * .1) cry(.7);
    life.stir(L, dt, null);
  }
  return { lamb: L, ewe, heard, update, put, lose, fall, get lost() { return !!lost; }, set friend(v) { friend = v; if (v && !comes && !lost) herd.nearby = MOTHER; }, /** What it does while you sit under the tree, or null. */ get company() { return company?.stage ?? null; },
    /** Has somebody picked it up? */ get kept() { return kept; }, /** You are out of the hole with it. */ set out(v) { if (v && !out) quiet = Math.min(quiet, 1.2); out = v; },
    /** You set it down in front of Halden; its mother may have it once `lets` is true. */ hand() { handed = 0; kept = false; }, set lets(v) { lets = v; }, set waits(v) { waits = v; }, set lingers(v) { lingers = v; }, set master(v) { master = v; }, get coming() { return comes; }, get handed() { return handed !== null; }, get down() { return !!hole && !L.riding; }, get landed() { return !!hole && !L.riding && !L.drop && act !== 'falls'; }, set trouble(t) { trouble = t; }, get doing() { return act; }, do(what, seconds = 20) { begin(what, seconds); if (what === 'plays') { act = 'looks'; for (let i = 0; i < 400 && act !== 'plays'; i++) { act = 'stands'; next(); } } },
    /** For checking: put you a few steps away, looking at it. */
    visit(player, far = lost ? 34 : 3.0) { if (!lost) put(); const a = lost ? 4.4 : ewe.facing + side * 1.35, x = L.x + sin(a) * far, z = L.z + cos(a) * far; player.place(x, z, a + PI); player.look(a + (lost ? .16 : .42), .16); begin('looks', 8); } };
}
