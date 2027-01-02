// The shapes of a sheep, a goat and a lamb, each in three sizes: close, middling and far away.
// Nobody had made either as an animal that moves, so they are built here with Floor 1's
// shaping code (wilds/beasts). Metres, facing +z, feet on y = 0.
import * as THREE from 'three';
import { sculpt, mergeSkinned, createSkeleton, expandMirrored, blendedDistance } from '../../floor-001/wilds/beasts/sculpt.js';
import { growCoat } from '../../floor-001/wilds/beasts/coat.js';
import { roll, clamp, mix, smooth, hash } from './land.js';

const { hypot, sin, cos, exp, PI, max, min } = Math;
// What a surface is made of. The material (flock-look.js) reads this.
export const HAIR = 0, WOOL = 1, HORN = 2, EYE = 3, BRASS = 4, SKIN = 5, COLLIE = 6;
const SIDES = [['L', 1], ['R', -1]];

// ---- Bones. Every animal uses the same names in the same order; the dog (dog-shape.js) hangs three of them elsewhere. ----
export function jointsOf({ spine, legs, on = {} }) {
  const joints = {}, add = (name, parent, at) => { joints[name] = { parent, at }; };
  add('hips', null, spine.hips); add('chest', 'hips', spine.chest); add('neck', 'chest', spine.neck); add('nape', 'neck', spine.nape); add('head', 'nape', spine.head); add('jaw', 'head', spine.jaw);
  for (const [s, k] of SIDES) add('ear' + s, 'head', [spine.ear[0] * k, spine.ear[1], spine.ear[2]]);
  add('horns', on.horns ?? 'head', spine.horns); add('tail', 'hips', spine.tail); add('bell', on.bell ?? 'neck', spine.bell); add('beard', 'jaw', spine.beard ?? [0, spine.jaw[1] - .070, spine.jaw[2] + .092]);
  for (const [leg, { hip, knee, hock, parent }] of Object.entries(legs)) for (const [s, k] of SIDES) {
    const at = ([x, y, z]) => [x * k, y, z];
    add(`${leg}Upper${s}`, parent, at(hip)); add(`${leg}Lower${s}`, `${leg}Upper${s}`, at(knee)); add(`${leg}Foot${s}`, `${leg}Lower${s}`, at(hock));
  }
  return joints;
}

const GOAT = {
  spine: { hips: [0, .64, -.34], chest: [0, .64, .02], neck: [0, .60, .20], nape: [0, .775, .345], head: [0, .955, .45], jaw: [0, .925, .49], ear: [.05, 1.0, .435], horns: [0, 1.03, .455], tail: [0, .70, -.485], bell: [0, .690, .428] },
  legs: {
    Front: { hip: [.088, .58, .26], knee: [.094, .43, .155], hock: [.094, .245, .215], toe: [.094, .03, .235], parent: 'chest', bend: -1 },
    Hind: { hip: [.085, .62, -.36], knee: [.100, .45, -.265], hock: [.100, .28, -.43], toe: [.100, .03, -.40], parent: 'hips', bend: 1 },
  },
};
const SHEEP = {
  spine: { hips: [0, .52, -.34], chest: [0, .52, .02], neck: [0, .50, .18], nape: [0, .635, .325], head: [0, .765, .43], jaw: [0, .73, .47], ear: [.05, .80, .425], horns: [0, .84, .43], tail: [0, .56, -.52], bell: [0, .56, .43] },
  legs: {
    Front: { hip: [.100, .50, .24], knee: [.105, .37, .14], hock: [.105, .205, .195], toe: [.105, .028, .212], parent: 'chest', bend: -1 },
    Hind: { hip: [.100, .53, -.34], knee: [.116, .38, -.245], hock: [.116, .225, -.40], toe: [.116, .028, -.372], parent: 'hips', bend: 1 },
  },
};
// A lamb of a few weeks. It is drawn at two thirds of these numbers (lamb.js), so that its head is a sheep's head
// with the same face, and everything else is what is small about a lamb: a short, slight body on long legs.
const LAMB = {
  young: true,
  spine: { hips: [0, .575, -.24], chest: [0, .575, .02], neck: [0, .565, .155], nape: [0, .672, .300], head: [0, .765, .43], jaw: [0, .73, .47], ear: [.05, .800, .425], horns: [0, .84, .43], tail: [0, .612, -.372], bell: [0, .56, .43] },
  legs: {
    Front: { hip: [.064, .535, .165], knee: [.070, .395, .080], hock: [.072, .222, .132], toe: [.074, .028, .146], parent: 'chest', bend: -1 },
    Hind: { hip: [.064, .565, -.245], knee: [.080, .420, -.160], hock: [.082, .250, -.302], toe: [.084, .028, -.276], parent: 'hips', bend: 1 },
  },
};
for (const animal of [GOAT, SHEEP, LAMB]) animal.joints = jointsOf(animal);
export const BONES = Object.keys(GOAT.joints), boneIndex = createSkeleton(GOAT.joints).boneIndex;

// ---- Flesh ----
export const pair = shape => ({ mirrored: true, ...shape });
export const both = ({ from: [x, y, z], to: [u, v, w], ...rest }) => [1, -1].map(k => ({ from: [x * k, y, z], to: [u * k, v, w], ...rest }));
GOAT.body = [
  { from: [0, .575, .235], to: [0, .565, -.02], radius: [.160, .176], flat: .72, bone: 'chest', blend: .09 },
  { from: [0, .560, -.02], to: [0, .590, -.35], radius: [.184, .145], flat: .86, bone: 'hips', blend: .10 },
  { from: [0, .682, .18], to: [0, .678, -.10], radius: [.070, .064], flat: .85, bone: 'chest', blend: .09 },
  { from: [0, .665, -.26], to: [0, .625, -.425], radius: [.082, .074], flat: 1.05, bone: 'hips', blend: .09 },
  { from: [0, .625, .245], to: [0, .925, .435], radius: [.122, .068], flat: .70, bone: 'neck', blend: .10 },
  pair({ from: [.072, .60, .235], to: [.094, .43, .165], radius: [.080, .040], flat: .78, bone: 'FrontUpper', blend: .06 }),
  pair({ from: [.064, .60, -.36], to: [.098, .45, -.285], radius: [.108, .052], flat: .72, bone: 'HindUpper', blend: .07 }),
];
SHEEP.body = [
  { from: [0, .500, .20], to: [0, .490, -.06], radius: [.205, .232], flat: .86, bone: 'chest', blend: .12 },
  { from: [0, .490, -.06], to: [0, .512, -.35], radius: [.236, .205], flat: .92, bone: 'hips', blend: .12 },
  { from: [0, .500, -.36], to: [0, .455, -.425], radius: [.178, .150], flat: 1, bone: 'hips', blend: .10 },
  { from: [0, .430, .20], to: [0, .500, .30], radius: [.150, .130], flat: .92, bone: 'chest', blend: .10 },
  { from: [0, .545, .235], to: [0, .735, .405], radius: [.165, .096], flat: .84, bone: 'neck', blend: .11 },
  pair({ from: [.098, .46, .215], to: [.108, .335, .165], radius: [.100, .050], flat: .85, bone: 'FrontUpper', blend: .07 }),
  pair({ from: [.092, .47, -.34], to: [.118, .335, -.275], radius: [.135, .058], flat: .80, bone: 'HindUpper', blend: .08 }),
];
LAMB.body = [
  { from: [0, .555, .125], to: [0, .548, -.04], radius: [.118, .126], flat: .80, bone: 'chest', blend: .08 },
  { from: [0, .548, -.04], to: [0, .566, -.235], radius: [.128, .116], flat: .86, bone: 'hips', blend: .08 },
  { from: [0, .566, -.240], to: [0, .530, -.300], radius: [.106, .088], flat: .98, bone: 'hips', blend: .07 },
  { from: [0, .505, .120], to: [0, .550, .200], radius: [.088, .080], flat: .88, bone: 'chest', blend: .07 },
  { from: [0, .585, .165], to: [0, .738, .395], radius: [.094, .068], flat: .84, bone: 'neck', blend: .08 },
  pair({ from: [.060, .505, .150], to: [.072, .375, .095], radius: [.064, .034], flat: .82, bone: 'FrontUpper', blend: .05 }),
  pair({ from: [.056, .520, -.240], to: [.080, .385, -.180], radius: [.088, .038], flat: .78, bone: 'HindUpper', blend: .06 }),
];
GOAT.head_ = [
  { from: [0, .990, .438], to: [0, .972, .492], radius: [.057, .052], flat: .95, bone: 'head', blend: .04 },
  { from: [0, 1.018, .455], to: [0, .998, .500], radius: [.030, .028], flat: 1.2, bone: 'head', blend: .04 },
  ...both({ from: [.030, .950, .470], to: [.018, .905, .565], radius: [.038, .025], bone: 'head', blend: .035 }),
  { from: [0, .958, .515], to: [0, .897, .612], radius: [.041, .033], flat: .92, bone: 'head', blend: .04 },
  { from: [0, .889, .614], to: [0, .876, .632], radius: [.036, .030], flat: 1.08, bone: 'head', blend: .02 },
  ...both({ from: [.040, .990, .488], to: [.044, .982, .512], radius: [.016, .013], bone: 'head', blend: .025 }), // brow over each eye
  { from: [0, .895, .405], to: [0, .955, .445], radius: [.066, .056], flat: .82, bone: 'head', blend: .05 },
];
GOAT.jaw_ = [{ from: [0, .908, .490], to: [0, .862, .606], radius: [.036, .024], flat: .92, bone: 'jaw', blend: .01 }];
GOAT.eye = { x: .0505, y: .972, z: .508 };
SHEEP.head_ = [
  { from: [0, .795, .425], to: [0, .782, .482], radius: [.057, .052], flat: .98, bone: 'head', blend: .04 },
  ...both({ from: [.030, .748, .458], to: [.018, .700, .545], radius: [.040, .026], bone: 'head', blend: .035 }),
  { from: [0, .775, .496], to: [0, .704, .576], radius: [.049, .037], flat: .92, bone: 'head', blend: .045 },
  { from: [0, .697, .578], to: [0, .684, .592], radius: [.038, .031], flat: 1.08, bone: 'head', blend: .02 },
  ...both({ from: [.040, .800, .474], to: [.044, .790, .496], radius: [.016, .013], bone: 'head', blend: .025 }),
  { from: [0, .700, .385], to: [0, .765, .430], radius: [.066, .058], flat: .9, bone: 'head', blend: .05 },
];
SHEEP.jaw_ = [{ from: [0, .716, .470], to: [0, .668, .566], radius: [.038, .025], flat: .92, bone: 'jaw', blend: .01 }];
SHEEP.eye = { x: .0505, y: .781, z: .492 };
Object.assign(LAMB, { head_: SHEEP.head_, jaw_: SHEEP.jaw_, eye: SHEEP.eye });

// ---- Which bones move a point ----
// The back and neck bend along their whole length, so their skin follows a line from tail to head.
const CHAIN = ['hips', 'chest', 'neck', 'nape', 'head'], SOFT = [0, .15, .11, .09, .035];
function along(animal, x, y, z) {
  const line = animal.line ??= (() => {
    const p = [[0, animal.spine.hips[1], animal.spine.hips[2] - .2], ...CHAIN.map(n => animal.spine[n]), [0, animal.eye.y - .09, animal.eye.z + .12]], at = [0];
    for (let i = 1; i < p.length; i++) at.push(at[i - 1] + hypot(p[i][1] - p[i - 1][1], p[i][2] - p[i - 1][2]));
    return { p, at };
  })();
  let sum = 0, all = 0; const { p, at } = line;
  for (let i = 1; i < p.length; i++) {
    const [, ay, az] = p[i - 1], dy = p[i][1] - ay, dz = p[i][2] - az, t = clamp(((y - ay) * dy + (z - az) * dz) / (dy * dy + dz * dz)), d = hypot(x, y - ay - dy * t, z - az - dz * t), w = exp(-d / .025);
    sum += w * mix(at[i - 1], at[i], t); all += w;
  }
  const s = sum / all, out = {}; let left = 1;
  for (let j = CHAIN.length - 1; j > 0; j--) { const soft = SOFT[j] * (animal.soft ?? 1), k = smooth(s, at[j + 1] - soft, at[j + 1] + soft), w = min(left, k * left); out[CHAIN[j]] = w; left -= w; }
  out.hips = left;
  return out;
}
function near(shape, x, y, z, side) {
  const [ax, ay, az] = shape.from, dx = shape.to[0] - ax, dy = shape.to[1] - ay, dz = shape.to[2] - az, u = x * side - ax, v = y - ay, w = z - az, t = clamp((u * dx + v * dy + w * dz) / (dx * dx + dy * dy + dz * dz));
  return { d: hypot(u - dx * t, v - dy * t, w - dz * t) - mix(shape.radius[0], shape.radius[1], t), t };
}
export function bindFlesh(geometry, animal) {
  const { position, skinIndex, skinWeight } = geometry.attributes, limbs = animal.body.filter(s => s.mirrored);
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i), y = position.getY(i), z = position.getZ(i), weights = along(animal, x, y, z);
    for (const limb of limbs) { // shoulders and thighs swing with the legs, more so further down
      const side = x < 0 ? -1 : 1, { d, t } = near(limb, x, y, z, side), k = smooth(d, .045, -.005) * smooth(t, -.05, .85) * .78;
      if (k < .01) continue;
      for (const n in weights) weights[n] *= 1 - k;
      weights[limb.bone + (side < 0 ? 'R' : 'L')] = k;
    }
    putWeights(skinIndex, skinWeight, i, weights);
  }
  return geometry;
}
export function putWeights(index, weight, i, weights) {
  const top = Object.entries(weights).filter(w => w[1] > .002).sort((a, b) => b[1] - a[1]).slice(0, 4), all = top.reduce((s, w) => s + w[1], 0);
  for (let k = 0; k < 4; k++) { index.setComponent(i, k, top[k] ? boneIndex[top[k][0]] : 0); weight.setComponent(i, k, top[k] ? top[k][1] / all : 0); }
}
// Locks of hair come with a front and a back. The material draws both sides, so one is enough.
export function oneSided(coat) {
  for (const name in coat.attributes) { const a = coat.attributes[name], n = a.itemSize, out = new a.array.constructor(a.array.length / 2); for (let i = 0; i < a.count; i += 12) out.set(a.array.subarray(i * n, (i + 6) * n), i / 2 * n); coat.setAttribute(name, new THREE.BufferAttribute(out, n)); }
  return coat;
}
export function madeOf(geometry, stuff) {
  geometry.setAttribute('stuff', new THREE.BufferAttribute(new Float32Array(geometry.attributes.position.count).fill(stuff), 1));
  return geometry;
}

// ---- Tubes: legs, horns, ears, tails, the bell ----
// rings: { p: middle, r: [across, along], bones } ; paint(t, angle, ring) gives the colour
export function loft(rings, sides, stuff, paint) {
  const n = rings.length, position = [], color = [], index = [], X = new THREE.Vector3(1, 0, 0), T = new THREE.Vector3(), A = new THREE.Vector3(), B = new THREE.Vector3(), g = new THREE.BufferGeometry();
  rings.forEach((ring, i) => {
    const a = rings[max(0, i - 1)].p, b = rings[min(n - 1, i + 1)].p;
    T.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize(); if (ring.way) T.set(...ring.way);
    A.copy(Math.abs(T.x) > .8 ? new THREE.Vector3(0, 0, 1) : X).addScaledVector(T, -T.dot(Math.abs(T.x) > .8 ? new THREE.Vector3(0, 0, 1) : X)).normalize(); B.crossVectors(T, A);
    for (let j = 0; j < sides; j++) {
      const w = j / sides * 2 * PI, u = cos(w) * ring.r[0], v = sin(w) * ring.r[1];
      position.push(ring.p[0] + A.x * u + B.x * v, ring.p[1] + A.y * u + B.y * v, ring.p[2] + A.z * u + B.z * v);
      color.push(...paint(i / (n - 1), w, ring));
      if (i) { const a = (i - 1) * sides + j, b = (i - 1) * sides + (j + 1) % sides; index.push(a, b, a + sides, b, b + sides, a + sides); }
    }
  });
  g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(color, 3));
  g.setAttribute('skinIndex', new THREE.BufferAttribute(new Uint16Array(position.length / 3 * 4), 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(new Float32Array(position.length / 3 * 4), 4));
  g.setIndex(index); g.computeVertexNormals();
  rings.forEach((ring, i) => { for (let j = 0; j < sides; j++) putWeights(g.attributes.skinIndex, g.attributes.skinWeight, i * sides + j, ring.bones); });
  return madeOf(g, stuff);
}
const fixed = hex => { const c = new THREE.Color(hex), out = [c.r, c.g, c.b]; return () => out; };
export const mirror = (g, on) => { // the other side of the body
  if (!on) return g; const p = g.attributes.position, m = g.attributes.normal, s = g.attributes.skinIndex, i = g.index.array;
  for (let k = 0; k < p.count; k++) { p.setX(k, -p.getX(k)); m.setX(k, -m.getX(k)); for (let j = 0; j < 4; j++) { const name = BONES[s.getComponent(k, j)]; if (name.endsWith('L')) s.setComponent(k, j, boneIndex[name.slice(0, -1) + 'R']); } }
  for (let k = 0; k < i.length; k += 3) [i[k], i[k + 1]] = [i[k + 1], i[k]];
  return g;
};
export const twice = make => [make(), mirror(make(), true)];

// A leg from inside the body down to the hoof. thick: how stout, 1 is a goat.
function leg(animal, which, detail, thick) {
  const { hip, knee, hock, toe } = animal.legs[which], knob = animal.young ? 1.16 : 1, front = which === 'Front', U = which + 'UpperL', L = which + 'LowerL', F = which + 'FootL', at = (a, b, t) => a.map((v, i) => mix(v, b[i], t)), rings = [];
  const put = (p, r, s, bones) => rings.push({ p, r: [r * thick, s * thick], bones });
  put(at(hip, knee, .62), .036, .046, { [U]: 1 });
  put(at(knee, hock, .02), .031, .040, { [U]: .5, [L]: .5 });
  if (detail < 2) put(at(knee, hock, .30), .025, .032, { [L]: 1 });
  if (detail < 1) put(at(knee, hock, .62), .019, .022, { [L]: 1 });
  put(at(knee, hock, .90), (front ? .0195 : .0175) * knob, (front ? .021 : .024) * knob, { [L]: .75, [F]: .25 }); // a lamb is all knees
  if (detail < 1) put(at(hock, toe, .06), (front ? .0195 : .0175) * knob, (front ? .0215 : .023) * knob, { [L]: .3, [F]: .7 });
  if (detail < 2) put(at(hock, toe, .30), .0140, .0155, { [F]: 1 });
  if (detail < 1) put(at(hock, toe, .58), .0135, .0150, { [F]: 1 });
  if (detail < 2) put(at(hock, toe, .76), .0175, .0195, { [F]: 1 }); // the joint above the hoof
  const [x, , z] = toe;
  put([x, .043, z + .002], .0165, .019, { [F]: 1 });
  const sides = [8, 4, 3][detail], coat = t => [mix(1, .78, t), smooth(t, .04, .26), animal.young && front ? smooth(t, .22, .36) : 0]; // brown stockings in front
  const parts = [loft(rings, sides, HAIR, coat)];
  // Two toes with a gap between them; one block when seen from further off.
  const hoof = (dx, w) => loft([{ p: [x + dx, .046, z + .001], r: [w * .92, .018], bones: { [F]: 1 } }, { p: [x + dx, .020, z + .008], r: [w * 1.02, .025], bones: { [F]: 1 } }, { p: [x + dx, .002, z + .012], r: [w * 1.08, .029], bones: { [F]: 1 } }, { p: [x + dx, 0, z + .012], r: [.0001, .0001], bones: { [F]: 1 } }], detail ? 4 : 7, HORN, fixed('#2b2520'));
  if (detail > 1) { const end = [x, 0, z]; rings.push({ p: end, r: [.02, .024], bones: { [F]: 1 } }); return [loft(rings, 3, HAIR, coat)]; }
  parts.push(...(detail ? [hoof(0, .019)] : [hoof(-.0098, .0092), hoof(.0098, .0092)]));
  return parts;
}

function ear(animal, detail, { long, wide, droop, ahead, brown = 0 }) {
  const [x, y, z] = animal.spine.ear, rings = [], n = detail ? 3 : 7;
  for (let i = 0; i <= n; i++) {
    const t = i / n, w = wide * sin(PI * mix(.16, 1, t) ** .85) + .0006;
    rings.push({ p: [x + long * t * .93, y - droop * long * t * t, z + ahead * long * t], r: [max(.0010, .0060 * (1 - t * .8)), w], bones: { earL: 1 } });
  }
  // The hollow of the ear is bare and pink.
  return loft(rings, detail ? 4 : 8, HAIR, (t, a) => { const inside = cos(a) > .5 && t > .1 && t < .86 ? 1 : 0; return [1 - .2 * inside, animal === GOAT ? smooth(t, .55, 1) * (1 - inside) : 1 - inside, inside ? 2 : brown]; });
}
function eye(animal, detail, brown = 0) {
  const { y, z } = animal.eye, goat = animal === GOAT, much = goat ? 1 : animal.young ? 1.12 : .88, skull = animal.skull ??= expandMirrored(animal.head_); let x = .09; while (x > .02 && blendedDistance(skull, x, y, z) > 0) x -= .0005;
  const ball = (r, dx, sx, sy, sz, hex, stuff, up = 0) => {
    const g = new THREE.SphereGeometry(r * much, detail ? 5 : 12, detail ? 4 : 9), rings = g.attributes.position.count; g.scale(sx, sy, sz); g.rotateY(-.32); g.translate(x + dx, y + up, z);
    g.deleteAttribute('uv'); const c = typeof hex === 'string' ? fixed(hex)() : hex; g.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: rings }, () => c).flat(), 3));
    g.setAttribute('skinIndex', new THREE.BufferAttribute(new Uint16Array(rings * 4).map((_, i) => i % 4 ? 0 : boneIndex.head), 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(new Float32Array(rings * 4).map((_, i) => i % 4 ? 0 : 1), 4));
    return madeOf(g, stuff);
  };
  if (detail) return [ball(.0150, -.004, .8, 1, 1.1, '#17110c', EYE)];
  return [ball(.0165, -.0062, .75, .98, 1.18, '#17110c', SKIN), ball(.0138, -.0022, .75, .90, 1.1, goat ? '#c08d2c' : '#80602a', EYE), ball(.01, -.0022, 1.13, .72, 1.55, '#060505', EYE), ball(.0172, -.0050, .80, .60, 1.16, [.86, goat ? 0 : 1, brown], HAIR, .0118 * much)]; // a flat pupil, as goats and sheep have, under a heavy lid
}

// ---- Paint. Coat colours differ between animals, so the skin only says how to mix them:
// red is light and shade, green the second colour (face, legs, stripe), blue the pale belly. ----
const speck = (x, y, z) => .93 + .14 * roll(x * 19 + y * 7, z * 17 - y * 11);
function paintGoat(color, { x, y, z }, [nx, ny]) {
  const under = smooth(ny, -.15, -.8), stripe = smooth(Math.abs(x), .030, .012) * smooth(ny, .5, .9) * smooth(y, .6, .7), knees = smooth(y, .50, .38);
  color.setRGB(speck(x, y, z) * (1 - .22 * under), clamp(stripe + knees * .9), under * smooth(y, .62, .5) * smooth(z, .35, .2));
}
function paintSheep(color, { x, y, z }, [, ny]) {
  color.setRGB((.96 + .10 * roll(x * 9, z * 9 + y * 6)) * (1 - .30 * smooth(ny, -.1, -.85)) * (1 - .12 * smooth(y, .40, .28)), 0, 0);
}
const paintGoatHead = (color, { x, y, z }, [, ny]) => {
  const side = Math.abs(x), blaze = smooth(side, .022, .012) * smooth(z, .47, .50) * smooth(ny, -.2, .2), nose = smooth(z, .632, .646);
  color.setRGB(speck(x, y, z) * (1 - .25 * smooth(ny, -.3, -.9)) * (1 - .35 * nose), clamp(smooth(z, .55, .61) * .9 + blaze), smooth(hypot((y - .985) * 1.4, z - .515), .022, .010) * .5);
};
const paintSheepHead = (color, { x, y, z }, [, ny]) => { const pink = smooth(z, .592, .606); color.setRGB(speck(x, y, z) * (1 - .25 * smooth(ny, -.3, -.9)) * (1 - .18 * pink), 1, 0); };

// The lamb has one brown eye patch, on its left.
const paintLambHead = (color, p, n) => { paintSheepHead(color, p, n); color.b = smooth(hypot(p.y - .784 + .010 * roll(p.z * 60, p.y * 60), (p.z - .478) * .82), .056, .038) * smooth(p.x, .006, .020); };

// ---- Hair and wool that stands out from the body ----
function goatHair(at, up, n) {
  const { x, y, z } = at; if (y < .42 && up.y > -.3) return null;
  const skirt = smooth(y, .60, .46) * smooth(z, .22, .10), chest = smooth(z, .20, .30) * smooth(y, .74, .62), hips = smooth(z, -.28, -.38) * smooth(y, .62, .50), spine = smooth(up.y, .75, .95) * smooth(z, .36, .26), neck = smooth(z, .28, .36);
  return { length: .034 + .050 * skirt + .050 * chest + .034 * hips - .006 * spine, width: .0085 + .004 * skirt, lift: .10 * (1 - spine) + .10 * skirt + .12 * chest, flow: [x * .8 + .5 * (hash(n, 8) - .5), -.55 - 1.1 * skirt - .9 * chest - .7 * hips - .5 * neck + .7 * (hash(n, 9) - .5), -1 + .8 * skirt + .8 * chest + .5 * hips], tint: .90 + .20 * hash(n, 7) };
}
const goatHairFar = (at, up, n) => { const h = goatHair(at, up, n); return h && at.y < .56 ? { ...h, width: h.width * 3.2, length: h.length * 1.15 } : null; };
const lumps = (x, y, z) => .011 * roll(x * 12 + z * 5, y * 12 - z * 4) + .006 * roll(z * 19 + y * 6, x * 19 - y * 9);

function beard(animal, detail) {
  const strand = (x, dz, l, r) => loft([0, .3, .7, 1].map(t => ({ p: [x * (1 + t), .848 - l * t, .584 + dz - .03 * t], r: [r * (1 - t * .85) * (t ? 1 : .7), r * .8 * (1 - t * .85)], bones: { beard: 1 } })), detail ? 3 : 5, HAIR, t => [1.1 - .2 * t, .22, .25]);
  return detail > 1 ? [] : detail ? [strand(0, 0, .11, .022)] : [strand(0, 0, .125, .013), strand(.009, .012, .095, .011), strand(-.009, .008, .10, .011), strand(.004, -.022, .10, .012), strand(-.005, -.018, .085, .012)];
}
function horn(detail) {
  const line = new THREE.CatmullRomCurve3([[.021, 1.012, .452], [.029, 1.085, .436], [.043, 1.150, .392], [.064, 1.188, .318], [.088, 1.188, .240], [.108, 1.158, .176]].map(p => new THREE.Vector3(...p))), n = [34, 6, 3][detail];
  const rings = Array.from({ length: n + 1 }, (_, i) => { const t = i / n, p = line.getPoint(t), ridge = detail ? 1 : 1 + .07 * sin(t * 74) * (1 - t); return { p: [p.x, p.y, p.z], r: [.0150 * ridge * (1 - t * .80), .0225 * ridge * (1 - t * .84)], bones: { horns: 1 } }; });
  rings.push({ p: rings[n].p.map((v, k) => v + (v - rings[n - 1].p[k]) * .5), r: [.0004, .0004], bones: { horns: 1 } });
  const dark = new THREE.Color('#5d4e3e'), pale = new THREE.Color('#a8957a'), c = new THREE.Color();
  return loft(rings, [9, 5, 3][detail], HORN, t => { c.copy(pale).lerp(dark, smooth(t, .1, .8)).multiplyScalar(detail ? 1 : .86 + .14 * sin(t * 74)); return [c.r, c.g, c.b]; });
}
// A leather collar round the middle of the neck, and the bell that hangs from it.
function collar(detail) {
  const way = [0, .845, .535], middle = [0, .749, .323], n = detail ? 10 : 26, rings = [], [X, V] = [[1, 0, 0], [0, -.535, .845]], leather = fixed('#7a3b24')();
  const g = new THREE.BufferGeometry(), position = [], color = [], index = [];
  for (let i = 0; i < n; i++) for (const [out, up] of [[.004, -.013], [.0085, -.012], [.0085, .012], [.004, .013]]) {
    const a = i / n * 2 * PI, u = cos(a) * (.0850 + out), v = sin(a) * (.1215 + out);
    position.push(X[0] * u + way[0] * up, middle[1] + V[1] * v + way[1] * up, middle[2] + V[2] * v + way[2] * up); color.push(...leather);
  }
  for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) { const a = i * 4 + k, b = (i + 1) % n * 4 + k; index.push(a, a + 1, b, b, a + 1, b + 1); }
  g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(color, 3));
  g.setAttribute('skinIndex', new THREE.BufferAttribute(new Uint16Array(n * 16), 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(new Float32Array(n * 16), 4)); g.setIndex(index); g.computeVertexNormals();
  for (let i = 0; i < n * 4; i++) putWeights(g.attributes.skinIndex, g.attributes.skinWeight, i, along(GOAT, 0, middle[1], middle[2]));
  rings.push(madeOf(g, SKIN));
  const [, y, z] = GOAT.spine.bell, at = (d, r) => ({ p: [0, y - d, z + .008], r: [r, r * .82], bones: { bell: 1 } });
  rings.push(loft([at(.000, .0005), at(.001, .013), at(.006, .021), at(.020, .0255), at(.046, .029), at(.060, .0335), at(.064, .0355), at(.063, .031), at(.040, .026), at(.010, .015)], detail ? 6 : 16, BRASS, fixed('#c79a4a')));
  if (!detail) rings.push(loft([at(.030, .004), at(.055, .005), at(.064, .009), at(.072, .009), at(.077, .0005)], 7, HORN, fixed('#2b2520')), loft([at(-.012, .009), at(.003, .009)], 6, SKIN, () => leather));
  return rings;
}
function tail(animal, detail) {
  const [x, y, z] = animal.spine.tail, goat = animal === GOAT, n = detail ? 2 : 5;
  const long = animal.young ? .30 : .20, thick = animal.young ? .86 : 1; // nobody has docked the lamb's tail
  const line = goat ? t => [x, y + .01 + .100 * t, z - .015 - .050 * t + .01 * t * t] : t => [x, y - .02 - long * t, z + .03 - .045 * sin(t * 2.2)];
  return loft(Array.from({ length: n + 1 }, (_, i) => { const t = i / n, r = goat ? .031 * (1 - t ** 2.4) ** .7 + .004 : .040 * thick * (1 - t * .55) * (t === 1 ? .3 : 1); return { p: line(t), r: [r * 1.15, r * .8], bones: { tail: 1 } }; }), detail ? 5 : 8, goat ? HAIR : WOOL, t => goat ? [1, 1 - smooth(t, .1, .5), 0] : [.92, 0, 0]);
}

// ---- Putting an animal together ----
function build(animal, detail) {
  const goat = animal === GOAT, { young = false } = animal, face = goat ? paintGoatHead : young ? paintLambHead : paintSheepHead, parts = [], swell = [0, .004, .010][detail];
  const body = bindFlesh(sculpt(animal.body, { cell: [goat ? .028 : young ? .020 : .026, goat ? .060 : young ? .050 : .068, young ? .100 : .130][detail], swell, boneIndex, paint: goat ? paintGoat : paintSheep }), animal);
  if (!goat && detail < 2) { // a fleece is lumpy
    const p = body.attributes.position, n = body.attributes.normal;
    for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), h = lumps(x, y, z) * (detail ? 1 : 1.3) * (young ? .42 : 1); p.setXYZ(i, x + n.getX(i) * h, y + n.getY(i) * h, z + n.getZ(i) * h); body.attributes.color.setX(i, body.attributes.color.getX(i) * (1 + h * 9)); }
    body.computeVertexNormals();
  }
  if (goat && detail < 2) {
    const locks = oneSided(growCoat(body, { spacing: detail ? .085 : .029, describe: detail ? goatHairFar : goatHair }));
    if (locks.attributes.position.count) parts.push(madeOf(locks, HAIR));
  }
  parts.push(madeOf(body, goat ? HAIR : WOOL));
  const head = sculpt(animal.head_, { cell: [.0135, .031, .058][detail], swell: [0, .001, .004][detail], boneIndex, paint: face });
  { // the back of the jaw belongs to the neck, or it bulges when the head tips up
    const { position: p, skinIndex, skinWeight } = head.attributes, [, hy, hz] = animal.spine.head;
    for (let i = 0; i < p.count; i++) { const k = smooth(p.getY(i), hy - .012, hy - .058) * smooth(p.getZ(i), hz + .040, hz - .015); putWeights(skinIndex, skinWeight, i, { head: 1 - k, nape: k }); }
  }
  parts.push(madeOf(head, HAIR));
  if (detail < 2) parts.push(madeOf(sculpt(animal.jaw_, { cell: detail ? .024 : .0115, boneIndex, paint: (c, p) => (goat ? paintGoatHead : paintSheepHead)(c, p, [0, -.4]) }), HAIR));
  for (const which of ['Front', 'Hind']) { const make = leg(animal, which, detail, goat ? 1 : 1.02); parts.push(...make, ...leg(animal, which, detail, goat ? 1 : 1.02).map(g => mirror(g, true))); }
  if (detail < 2 && young) for (const brown of [1, 0]) parts.push(mirror(ear(animal, detail, { long: .136, wide: .031, droop: .30, ahead: .12, brown }), !brown)); // and one brown ear
  else if (detail < 2) parts.push(...twice(() => ear(animal, detail, goat ? { long: .118, wide: .024, droop: .20, ahead: .16 } : { long: .108, wide: .025, droop: .34, ahead: .10 })));
  if (detail < 2) for (const e of [0, 1]) parts.push(...eye(animal, detail, young && !e ? 1 : 0).map(g => mirror(g, !!e)));
  parts.push(tail(animal, detail));
  if (goat) { parts.push(...twice(() => horn(detail)), ...beard(animal, detail)); if (detail < 2) parts.push(...collar(detail)); }
  else if (detail < 2) { // wool on the forehead
    const cap = sculpt([{ from: [0, .818, .388], to: [0, .830, young ? .436 : .452], radius: young ? [.050, .026] : [.056, .034], flat: 1.08, bone: 'head' }], { cell: detail ? .034 : .016, boneIndex, paint: c => c.setRGB(1, 0, 0) }), p = cap.attributes.position;
    for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = 1 + 3.2 * lumps(x * 1.6, y * 1.6 + 3, z * 1.6); p.setXYZ(i, x * k, .826 + (y - .826) * k, .428 + (z - .428) * k); }
    cap.computeVertexNormals();
    parts.push(madeOf(cap, WOOL));
  }
  const whole = mergeSkinned(parts); whole.computeBoundingSphere();
  return whole;
}
export const shapes = {
  goat: { ...GOAT, make: detail => build(GOAT, detail) },
  sheep: { ...SHEEP, make: detail => build(SHEEP, detail) },
  lamb: { ...LAMB, make: detail => build(LAMB, detail) },
};
