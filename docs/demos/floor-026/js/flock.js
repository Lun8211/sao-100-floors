// The animals of the flock. Each one has its own bones, moved by Floor 1's code for four-legged
// animals (wilds/beasts/quadruped.js); all of them are drawn together in one go.
import * as THREE from 'three';
import { Quadruped } from '../../floor-001/wilds/beasts/quadruped.js';
import { shapes as grazers, BONES } from './flock-shape.js';
import { dog } from './dog-shape.js';
import { animalMaterial, COATS, WIDE } from './flock-look.js';
import { groundAt, clamp, mix, smooth, hash } from './land.js';

const { sin, cos, atan, atan2, hypot, exp, PI, min, max, abs } = Math;
const shapes = { ...grazers, dog }, MOST = 48; // 46 in the flock, the dog, and the lamb
const ease = (dt, rate) => 1 - exp(-dt * rate), turnTo = a => atan2(sin(a), cos(a));

// neck: how far the neck comes down; head: how far the nose tips. Both in radians.
const POSES = {
  goat: { stand: { neck: .10, head: .06 }, look: { neck: -.16, head: .10, ear: .3 }, walk: { neck: .30, head: -.10 }, graze: { neck: 1.90, head: -.92, dip: .035, reach: .10 }, lie: { neck: .06, head: .05 }, reachUp: { neck: -.42, head: -.30, reach: .05 } },
  sheep: { stand: { neck: .16, head: .04 }, look: { neck: -.20, head: .12, ear: .25 }, walk: { neck: .42, head: -.18 }, graze: { neck: 1.66, head: -.70, dip: .045, reach: .10 }, lie: { neck: .16, head: .02 } },
  lamb: { stand: { neck: .04, head: .06 }, drink: { neck: .18, head: -.66, reach: .05 }, look: { neck: -.18, head: .12, ear: .3 }, walk: { neck: .10, head: .02 }, graze: { neck: 1.78, head: -.72, dip: .085, reach: .10 }, lie: { neck: .34, head: .10 } },
};
// Lying down: knees fold under in front, feet tuck forward behind.
const DOWN = {
  goat: { drop: .355, Front: { ahead: .15, up: -.195, toe: 1.50 }, Hind: { ahead: .10, up: -.235, toe: -1.42 } },
  sheep: { drop: .245, Front: { ahead: .13, up: -.155, toe: 1.50 }, Hind: { ahead: .08, up: -.180, toe: -1.40 } },
  lamb: { drop: .385, Front: { ahead: .11, up: -.177, toe: 1.50 }, Hind: { ahead: .07, up: -.205, toe: -1.40 } },
};
const COLOURS = {
  sheep: [
    { coat: '#ebdfc8', points: '#e0d2be', pale: '#e0d2be' }, { coat: '#f1e8d6', points: '#e7dbc8', pale: '#e7dbc8' }, { coat: '#ddd0b6', points: '#cfc2ab', pale: '#cfc2ab' }, { coat: '#e6dcc8', points: '#3a312b', pale: '#3a312b' },
  ],
  goat: [
    { coat: '#94765a', points: '#40322a', pale: '#e2d4b8' }, { coat: '#e4d8bf', points: '#c9b48e', pale: '#f0e8d8' }, { coat: '#4a4540', points: '#1f1c1a', pale: '#e6dece', pied: 1 }, { coat: '#9c8468', points: '#54432f', pale: '#efe4cf', pied: 1 }, { coat: '#6e6a66', points: '#2c2927', pale: '#cfc9bf' }, { coat: '#513b2e', points: '#1d1714', pale: '#b59a7a' },
  ],
  lamb: [{ coat: '#f6eedf', points: '#f0e5d5', pale: '#5e4230' }],
  dog: [{ coat: '#1d1a19', points: '#f3ecdf', pale: '#a58a80' }],
};
const nothing = new THREE.BufferGeometry(), noPaint = new THREE.MeshBasicMaterial();

export class Beast extends Quadruped {
  constructor(kind, { size = 1, seed = 0, look = 0, horns = 1 }) {
    const { joints, legs } = shapes[kind], now = {}, tuck = { Front: { ahead: 0, up: 0, toe: 0 }, Hind: { ahead: 0, up: 0, toe: 0 } };
    super({ geometry: nothing, material: noPaint, design: { joints, legs, poses: { stand: now }, moves: kind === 'dog' ? 'wolf' : 'cow', supple: .6, tuck }, size, seed, name: kind });
    Object.assign(this, { kind, now, tuck, look, horns, x: 0, z: 0, facing: 0, pace: 0, wants: 'stand', lying: 0, liesDown: false, r: .40, reach: 0, up: { p: 0, r: 0 }, watching: null, turn: 0, tip: 0, chews: 0, swing: { x: 0, vx: 0, z: 0, vz: 0 } });
    this.bind = this.mesh.skeleton.boneInverses; this.list = this.mesh.skeleton.bones; this.place = new THREE.Matrix4();
    this.rest = { head: this.bones.head.position.clone(), nape: this.bones.nape.position.clone() };
  }
  smallMotions() { return { breath: sin(this.time * (this.lying > .5 ? 1.3 : 1.7)) * .004 }; }

  placeHead(gait) {
    const { bones, now, time, seed, kind } = this, moving = gait.moving, share = kind === 'goat' ? .52 : .60, nod = gait.nod * 1.2, graze = this.reach / .1;
    const idle = (1 - moving) * (1 - min(1, graze)), glance = idle * (sin(time * .31 + seed * 9) * .22 + sin(time * .13 + seed * 5) * .30), yaw = this.turn + glance * (this.watching ? 0 : 1);
    const nibble = min(1, graze) * (sin(time * 5.1 + seed * 4) * .035 + sin(time * .8 + seed) * .06);
    bones.neck.rotation.set(this.pose.neck * share + nod * .6, yaw * .30, 0);
    bones.nape.rotation.set(this.pose.neck * (1 - share) + nod * .4 + this.tip * .4, yaw * .35 + min(1, graze) * sin(time * .55 + seed * 7) * .16, 0);
    bones.head.rotation.set(this.pose.head - nod + nibble + this.tip * .6, yaw * .35, yaw * .12);
    bones.nape.position.copy(this.rest.nape).multiplyScalar(1 + this.reach); bones.head.position.copy(this.rest.head).multiplyScalar(1 + this.reach);
    // Chewing goes round, side to side.
    const chew = this.chews * (graze > .5 ? 1.3 : 1);
    bones.jaw.rotation.set(chew * (.055 + .055 * sin(time * 8.2 + seed)), chew * .06 * cos(time * 8.2 + seed), 0);
    const flick = k => max(0, sin(time * .7 + seed * k) - .94) * 9 * sin(time * 26), listen = this.pose.ear;
    bones.earL.rotation.set(0, -listen * .8 - .12 * sin(time * .4 + seed), -.15 * graze + flick(11)); bones.earR.rotation.set(0, listen * .8 + .12 * sin(time * .37 + seed * 3), .15 * graze - flick(4));
    const wag = max(0, sin(time * .43 + seed * 6) - .55) * 1.6;
    bones.tail.rotation.set(kind === 'goat' ? .1 * sin(time * .6 + seed) : -.14 * moving, 0, wag * sin(time * (kind === 'goat' ? 17 : 13)) * .5 + .1 * sin(gait.angle) * moving);
    bones.horns.scale.setScalar(this.horns);
  }
  // The bell hangs straight down whatever the neck does, and swings when the animal moves.
  hang(dt, gaitPush) {
    if (this.kind !== 'goat') return;
    const { bones, swing } = this, pitch = bones.hips.rotation.x + bones.chest.rotation.x + bones.neck.rotation.x + this.up.p, was = this.pitchWas ?? pitch, pushed = clamp((pitch - was) / max(dt, .001), -3, 3); this.pitchWas = pitch;
    for (const [a, v, push] of [['x', 'vx', -pushed * 1.6 + gaitPush * 2.2], ['z', 'vz', gaitPush * 3.4]]) for (let left = dt; left > 1e-4; left -= .025) { const h = min(.025, left); swing[v] += (-95 * swing[a] - 2.6 * swing[v] + push * 9) * h; swing[a] = clamp(swing[a] + swing[v] * h, -.7, .7); }
    if (this.wants === 'graze' && !this.pace && Math.random() < dt * .13) swing.vx += 2.2 + 1.6 * Math.random(); // tugging at the grass
    const side = swing.x > 0; this.quiet = max(0, (this.quiet ?? 0) - dt); // the clapper hits as the bell swings through the middle
    if (side !== this.side && abs(swing.vx) + abs(swing.vz) * .5 > 1.25 && !this.quiet && !this.mute) { this.rang = min(1, (abs(swing.vx) + abs(swing.vz) * .5) / 3.6); this.quiet = this.pace > .3 ? .8 + .8 * Math.random() : .3 + .5 * Math.random(); } this.side = side;
    bones.bell.rotation.set(-pitch + swing.x, 0, swing.z);
    bones.beard.rotation.set(-.85 * (pitch + bones.nape.rotation.x + bones.head.rotation.x + bones.jaw.rotation.x) + swing.x * .4, 0, swing.z * .4);
  }

  step(dt, near) {
    const poses = POSES[this.kind], down = DOWN[this.kind], { now, tuck } = this;
    this.lying = clamp(this.lying + (this.liesDown ? dt / 2.6 : -dt / 1.9)); const L = this.lying;
    const target = L > .05 && this.wants !== 'graze' && this.wants !== 'drink' ? { ...poses.lie, ...(this.wants === 'look' ? { neck: -.06, ear: .3 } : 0) } : poses[this.wants === 'stand' && this.pace > .25 ? 'walk' : this.wants] ?? poses.stand;
    const k = ease(dt, this.wants === 'look' ? 5 : 2.1);
    for (const key of ['neck', 'head', 'ear', 'dip']) now[key] = (now[key] ?? 0) + ((target[key] ?? 0) - (now[key] ?? 0)) * k;
    this.reach += ((target.reach ?? 0) - this.reach) * k;
    // Down on the knees first, then the back legs. Up again the other way round.
    const front = smooth(L, 0, .58), back = smooth(L, .36, 1), fold = max(front, back, .0001);
    now.fold = max(front, back); now.drop = down.drop * back; now.lean = down.drop * (front - back) / (shapes[this.kind].legs.Front.hip[2] - shapes[this.kind].spine.hips[2]); now.roll = .13 * back * (this.seed * 10 % 2 > 1 ? 1 : -1);
    for (const [leg, part] of [['Front', front], ['Hind', back]]) for (const key of ['ahead', 'up', 'toe']) tuck[leg][key] = down[leg][key] * part / fold;
    const wantChew = this.wants === 'graze' || (this.liesDown && this.wants !== 'look') ? 1 : .0; this.chews += (wantChew - this.chews) * ease(dt, 2);
    // Turning the head to watch something.
    let yaw = 0, tip = 0;
    if (this.watching && this.y !== undefined) { const dx = this.watching.x - this.x, dz = this.watching.z - this.z, far = hypot(dx, dz); yaw = clamp(turnTo(atan2(dx, dz) - this.facing), -(this.twist || 1.25), this.twist || 1.25); tip = clamp(-atan2((this.watching.y ?? this.y + 1.5) - this.y - (L > .5 ? .5 : .9), far), -.5, .3); }
    this.turn += (yaw - this.turn) * ease(dt, 3.2); this.tip += (tip - this.tip) * ease(dt, 3.2);
    this.settle(dt, near, L);
  }
  /** Stand on the slope, leaning with it only part of the way. L: how much of the body is down on the ground. */
  settle(dt, near, L) {
    const s = sin(this.facing), c = cos(this.facing), size = this.size, floor = this.floor ?? groundAt, g = (a, f) => floor(this.x + (c * a + s * f) * size, this.z + (-s * a + c * f) * size), F = .26, W = .10;
    const h0 = g(0, 0), f = g(0, F), b = g(0, -.38), l = g(W, 0), r = g(-W, 0), slope = atan((b - f) / ((F + .38) * size)), side = atan((l - r) / (2 * W * size)), much = mix(.82, 1, L), rolls = mix(.35, 1, L), lift = (f * .38 + b * F) / (F + .38);
    const e = this.y === undefined ? 1 : ease(dt, 9); this.up.p += (slope * much - this.up.p) * e; this.up.r += (side * rolls - this.up.r) * e; this.y = this.y === undefined ? lift : this.y + (lift - this.y) * ease(dt, 14);
    const under = near ? (x, z) => (g(x, z) - this.y) / size + z * Math.tan(this.up.p) - x * Math.tan(this.up.r) : null;
    this.update(dt, this.pace, 'stand', under);
    this.hang(dt, this.pace > .05 ? sin(this.stride * 4 * PI) * min(1, this.pace) : 0);
    turning.set(this.up.p, this.facing, this.up.r, 'YXZ'); this.place.compose(spot.set(this.x, this.y, this.z), way.setFromEuler(turning), scale.setScalar(size * (1 + .9 * smooth(this.far ?? 0, 260, 1100)))); // far away they are drawn a little bigger, or they would vanish
  }
  // Where a part of the body is in the world.
  where(bone, out) { return out.setFromMatrixPosition(this.bones[bone].matrixWorld).applyMatrix4(this.place); }
}
const turning = new THREE.Euler(), spot = new THREE.Vector3(), way = new THREE.Quaternion(), scale = new THREE.Vector3(), M = new THREE.Matrix4(), colour = new THREE.Color();

export function createFlock(scene) {
  const data = new Float32Array(WIDE * MOST * 4), herd = new THREE.DataTexture(data, WIDE, MOST, THREE.RGBAFormat, THREE.FloatType), { material, shadow } = animalMaterial(herd);
  const kinds = ['sheep', 'goat', 'lamb', 'dog'], made = kinds.flatMap(kind => [0, 1, 2].map(detail => ({ kind, detail, geometry: shapes[kind].make(detail) })));
  const sum = f => made.reduce((s, m) => s + f(m.geometry), 0), mesh = new THREE.BatchedMesh(MOST, sum(g => g.attributes.position.count), sum(g => g.index.count), material), ids = { sheep: [], goat: [], lamb: [], dog: [] }, triangles = { sheep: [], goat: [], lamb: [], dog: [] };
  for (const { kind, detail, geometry } of made) {
    geometry.boundingSphere.radius += .35; // room for a lowered head
    ids[kind][detail] = mesh.addGeometry(geometry); triangles[kind][detail] = geometry.index.count / 3; geometry.dispose();
  }
  mesh.name = 'Flock'; mesh.castShadow = mesh.receiveShadow = true; mesh.customDepthMaterial = shadow; mesh.frustumCulled = false; scene.add(mesh);
  const beasts = [], order = []; let turn = 0;
  // Close animals are drawn finely. Their shadows never need to be.
  const show = which => { for (const b of beasts) mesh.setGeometryIdAt(b.id, ids[b.kind][which === 'shadow' ? max(1, b.detail) : b.detail]); };
  const drawn = THREE.BatchedMesh.prototype;
  mesh.onBeforeShadow = function (...a) { show('shadow'); drawn.onBeforeShadow.apply(this, a); };
  mesh.onBeforeRender = function (...a) { if (a[2]?.isPerspectiveCamera) show('view'); drawn.onBeforeRender.apply(this, a); };

  /** Kind: a class of its own, for an animal that moves in other ways (dog.js). */
  function add(kind, options = {}, Kind = Beast) {
    const b = new Kind(kind, options), list = COLOURS[kind], coat = list[(options.look ?? 0) % list.length], row = beasts.length * WIDE * 4 + COATS * 4, tone = .93 + .12 * hash(beasts.length, 77);
    b.id = mesh.addInstance(ids[kind][2]); b.detail = 2; beasts.push(b); order.push(b);
    [[coat.coat, hash(beasts.length, 5)], [coat.points, coat.pied ?? 0], [coat.pale, kind === 'goat' ? 1 : 0]].forEach(([hex, w], i) => { colour.set(hex).multiplyScalar(tone); data.set([colour.r, colour.g, colour.b, w], row + i * 4); });
    Object.assign(b, { x: options.x ?? 0, z: options.z ?? 0, facing: options.facing ?? 0 });
    return b;
  }
  /** folded: the sheep and goats are asleep in the fold, too far off to see, so only the dog is drawn, and a lamb that is out alone. unseen: it is on your shoulders, and the view is so close that you aren't drawn either. */
  function update(dt, camera, folded = false, drawsYou = true) { // drawsYou: you are in the picture yourself
    const eye = camera.position;
    for (const b of beasts) { const hides = b.kind !== 'dog' && ((folded && !b.alone) || !!b.unseen); if (!!b.hides !== hides) { b.hides = hides; mesh.setVisibleAt(b.id, !hides); } }
    for (const b of beasts) b.far = hypot(b.x - eye.x, b.z - eye.z, (b.y ?? 0) - eye.y);
    order.sort((a, b) => a.far - b.far);
    // By the tree there is so much to draw already that only the very nearest are drawn finely, unless you sit and aren't drawn yourself.
    const crowded = drawsYou && hypot(eye.x, eye.z) < 80; let fine = crowded ? 2 : 3;
    order.forEach((b, i) => { if (b.kind === 'dog') { b.detail = b.far < 16 ? 0 : b.far < 60 ? 1 : 2; return; } const close = fine > 0 && b.far < (b.riding ? 16 : crowded ? 5.5 : 11); if (close && !b.hides) fine--; b.detail = close ? 0 : i < (crowded ? 9 : 14) && b.far < 48 || b.kind === 'lamb' && b.far < 60 ? 1 : 2; });
    turn++;
    for (const b of beasts) {
      if (b.hides) continue;
      // Far off, nobody can tell if one moves only every few frames.
      b.debt = (b.debt ?? 0) + dt; const every = b.far < 130 || b.y === undefined ? 1 : b.far < 500 ? 3 : 8; if ((turn + b.id) % every) continue;
      b.step(min(b.debt, .2), b.far < 60 || !!b.floor); b.debt = 0; b.bones.hips.updateMatrixWorld(true); mesh.setMatrixAt(b.id, b.place);
      let at = b.id * WIDE * 4;
      for (let i = 0; i < BONES.length; i++) {
        const e = M.multiplyMatrices(b.list[i].matrixWorld, b.bind[i]).elements;
        for (let r = 0; r < 3; r++) { data[at++] = e[r]; data[at++] = e[r + 4]; data[at++] = e[r + 8]; data[at++] = e[r + 12]; }
      }
    }
    herd.needsUpdate = true;
  }
  /** One animal may be somewhere it can't be seen, such as at home. */
  const appear = (b, on) => { if (b.shown !== on) { b.shown = on; mesh.setVisibleAt(b.id, on); } };
  return { mesh, beasts, add, update, appear, triangles };
}
