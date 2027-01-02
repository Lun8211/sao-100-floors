// Burr's shape: a black and white sheepdog, seven years old, one ear up and one ear down. Made the way
// the sheep and goats were (flock-shape.js), with the same bones, so the whole flock is still drawn in one go.
// Metres, facing +z, feet on y = 0. 'horns' is the tip of the ear that hangs, 'bell' the end of the tail, 'beard' the tongue.
import * as THREE from 'three';
import { sculpt, mergeSkinned, expandMirrored, blendedDistance } from '../../floor-001/wilds/beasts/sculpt.js';
import { growCoat } from '../../floor-001/wilds/beasts/coat.js';
import { jointsOf, boneIndex, pair, both, bindFlesh, putWeights, oneSided, madeOf, loft, mirror, twice, HORN, EYE, SKIN, COLLIE } from './flock-shape.js';
import { roll, mix, smooth, hash } from './land.js';

const { sin, cos, PI, max, min, abs } = Math;
export const DOG = {
  on: { horns: 'earR', bell: 'tail' }, soft: .72,
  spine: { hips: [0, .455, -.235], chest: [0, .465, .02], neck: [0, .470, .160], nape: [0, .572, .258], head: [0, .668, .332], jaw: [0, .640, .386], ear: [.041, .724, .334], horns: [-.064, .772, .346], tail: [0, .462, -.335], bell: [0, .330, -.430], beard: [0, .636, .430] },
  legs: {
    Front: { hip: [.066, .420, .150], knee: [.072, .288, .092], hock: [.070, .128, .116], toe: [.070, .024, .134], parent: 'chest', bend: -1 },
    Hind: { hip: [.062, .430, -.252], knee: [.078, .292, -.172], hock: [.076, .150, -.312], toe: [.076, .024, -.284], parent: 'hips', bend: 1 },
  },
  eye: { x: .0325, y: .7035, z: .420 },
};
DOG.joints = jointsOf(DOG);

// ---- Flesh ----
DOG.body = [
  { from: [0, .412, .135], to: [0, .400, -.035], radius: [.104, .108], flat: .80, bone: 'chest', blend: .07 }, // ribs
  { from: [0, .418, -.05], to: [0, .432, -.235], radius: [.096, .086], flat: .86, bone: 'hips', blend: .07 },
  { from: [0, .480, .120], to: [0, .474, -.06], radius: [.050, .044], flat: .92, bone: 'chest', blend: .06 }, // over the shoulders
  { from: [0, .446, -.20], to: [0, .420, -.305], radius: [.080, .058], flat: .98, bone: 'hips', blend: .06 },
  { from: [0, .455, .155], to: [0, .632, .312], radius: [.094, .058], flat: .84, bone: 'neck', blend: .07 },
  { from: [0, .385, .175], to: [0, .480, .240], radius: [.070, .066], flat: .92, bone: 'neck', blend: .06 },
  pair({ from: [.054, .440, .145], to: [.072, .295, .100], radius: [.054, .029], flat: .82, bone: 'FrontUpper', blend: .05 }),
  pair({ from: [.046, .425, -.240], to: [.077, .300, -.182], radius: [.080, .038], flat: .74, bone: 'HindUpper', blend: .05 }),
];
const HEAD = [
  { from: [0, .692, .350], to: [0, .697, .394], radius: [.056, .051], flat: 1.08, bone: 'head', blend: .035 }, // skull
  ...both({ from: [.034, .674, .360], to: [.024, .660, .414], radius: [.034, .027], bone: 'head', blend: .03 }), // cheeks
  { from: [0, .676, .418], to: [0, .666, .486], radius: [.0325, .0225], flat: .94, bone: 'head', blend: .026 }, // muzzle
  ...both({ from: [.0125, .654, .432], to: [.0090, .6525, .4865], radius: [.0195, .0150], bone: 'head', blend: .014 }), // lips
  { from: [0, .667, .488], to: [0, .667, .500], radius: [.0170, .0125], flat: 1.05, bone: 'head', blend: .010 }, // where the nose sits
  ...both({ from: [.016, .721, .408], to: [.036, .718, .400], radius: [.0135, .0120], bone: 'head', blend: .022 }), // brows
  { from: [0, .610, .292], to: [0, .668, .345], radius: [.062, .054], flat: .90, bone: 'head', blend: .045 }, // into the neck
];
const JAW = [{ from: [0, .642, .398], to: [0, .6385, .474], radius: [.0225, .0130], flat: 1.04, bone: 'jaw', blend: .01 }];

// ---- Black or white? Above one half is white. The material turns this into a ragged line between the two. ----
const NECK = [.455, .155, .177 / .2366, .157 / .2366, .2366]; // where the neck starts [y, z], which way it runs, how long
function whiteBody(x, y, z) {
  const u = y - NECK[0], v = z - NECK[1], s = (u * NECK[2] + v * NECK[3]) / NECK[4], ahead = v * NECK[2] - u * NECK[3], wander = .030 * roll(x * 14 + 3, y * 12 + z * 9);
  const collar = 1 - smooth(abs(s - .40 + wander), .15, .25), throat = smooth(ahead + wander, -.010, .034) * smooth(z, .10, .17), front = smooth(z + wander, .125, .185) * smooth(y - wander, .490, .420), under = smooth(y + .4 * wander, .350, .318), arm = smooth(y + .5 * wander, .395, .350) * smooth(z, .02, .07);
  return max(collar, throat, front, under, arm);
}
// A blaze between the eyes that opens out over the muzzle, and a white chin and throat.
const whiteHead = (x, y, z) => max(smooth(z, .420, .444) * smooth(abs(x) - .6 * (z - .43), .038, .018), smooth(abs(x + .002), .0140, .0050) * smooth(z, .335, .370), smooth(y - .25 * (z - .40), .652, .632), smooth(y + z * .75, .890, .858));
const speck = (x, y, z) => .94 + .12 * roll(x * 23 + y * 9, z * 21 - y * 13);

// A leg from inside the body to the paw. Fur is feathered down the back of it.
function leg(which, detail) {
  const { hip, knee, hock, toe } = DOG.legs[which], front = which === 'Front', U = which + 'UpperL', L = which + 'LowerL', F = which + 'FootL', at = (a, b, t) => a.map((v, i) => mix(v, b[i], t)), rings = [];
  const put = (p, r, s, bones) => rings.push({ p, r: [r, s], bones });
  put(at(hip, knee, .55), .032, .040, { [U]: 1 });
  put(at(knee, hock, .02), front ? .0255 : .0285, front ? .0300 : .0370, { [U]: .5, [L]: .5 });
  if (detail < 2) put(at(knee, hock, .34), front ? .0215 : .0235, front ? .0245 : .0300, { [L]: 1 });
  if (detail < 1) put(at(knee, hock, .68), front ? .0190 : .0178, front ? .0205 : .0225, { [L]: 1 });
  put(at(knee, hock, .93), front ? .0195 : .0160, front ? .0210 : .0215, { [L]: .7, [F]: .3 });
  if (detail < 1) put(at(hock, toe, .10), front ? .0190 : .0160, front ? .0205 : .0210, { [L]: .25, [F]: .75 });
  if (detail < 2) put(at(hock, toe, .48), .0170, .0185, { [F]: 1 });
  const [x, , z] = toe; put([x, .030, z + .004], .0195, .0230, { [F]: 1 });
  const white = y => front ? 1 : smooth(y + .012 * roll(y * 30, 5), .222, .184), coat = (t, a, { p }) => [mix(1, .86, t), white(p[1]), 0], parts = [loft(rings, [10, 6, 3][detail], COLLIE, coat)];
  const paw = (dx, dz, y, w, h, l, s) => loft([-1, -.72, -.25, .3, .75, 1].map(k => { const c = Math.sqrt(max(0, 1 - k * k)); return { p: [x + dx, y - .10 * h * k, z + dz + l * k], r: [max(.0004, w * c), max(.0004, h * c)], bones: { [F]: 1 } }; }), s, COLLIE, (t, a) => [sin(a) > .75 ? .55 : .94, 1, 0]);
  if (detail) { parts.push(paw(0, .010, .0195, .0235, .0195, .034, detail > 1 ? 3 : 6)); return parts; }
  parts.push(paw(0, .002, .0200, .0225, .0200, .028, 9)); // toes, and a claw in front of each
  for (const [dx, dz] of [[-.0165, .018], [-.0058, .027], [.0058, .027], [.0165, .018]]) parts.push(paw(dx, dz, .0128, .0078, .0126, .0150, 7), loft([{ p: [x + dx, .0110, z + dz + .012], r: [.0026, .0026], bones: { [F]: 1 } }, { p: [x + dx, .0065, z + dz + .0215], r: [.0004, .0004], bones: { [F]: 1 } }], 4, HORN, () => [.02, .018, .016]));
  return parts;
}
const legFur = which => ({ y }, up, n) => up.z < -.35 && y > .05 && y < (which === 'Front' ? .30 : .29) ? { length: which === 'Front' ? .040 * smooth(y, .03, .16) + .006 : .026 * smooth(y, .16, .26) + .010, width: .0060, lift: .34, flow: [.5 * (hash(n, 3) - .5), -1, -.55], tint: .92 + .16 * hash(n, 4) } : null;

// An ear is a leaf: a line up the middle, how wide it is, and which way its hollow faces.
function ear(points, detail) {
  const line = new THREE.CatmullRomCurve3(points.map(p => new THREE.Vector3(...p.at))), n = detail ? 4 : 10, m = detail ? 3 : 6, position = [], color = [], index = [], bones = [], a = new THREE.Vector3(), T = new THREE.Vector3(), O = new THREE.Vector3(), S = new THREE.Vector3(), pick = (key, t) => { const u = t * (points.length - 1), i = min(points.length - 2, Math.floor(u)), f = u - i, p = points[i][key], q = points[i + 1][key]; return Array.isArray(p) ? p.map((v, k) => mix(v, q[k], f)) : mix(p, q, f); };
  for (const face of [1, -1]) for (let i = 0; i <= n; i++) for (let j = 0; j <= m; j++) {
    const t = i / n, s = j / m * 2 - 1, wide = pick('wide', t); line.getPoint(t, a); line.getTangent(t, T); O.set(...pick('open', t)).addScaledVector(T, -O.dot(T)).normalize(); S.crossVectors(T, O);
    const cup = pick('cup', t) * wide * (s * s - .3) + face * .0016 * (1 - abs(s)); a.addScaledVector(S, s * wide).addScaledVector(O, cup);
    position.push(a.x, a.y, a.z); const inside = face > 0 ? smooth(abs(s), .95, .55) * smooth(t, .97, .70) : 0; color.push(1 - .30 * inside, 0, inside * .9); bones.push(pick('tip', t));
    if (i && j) { const w = m + 1, k = position.length / 3 - 1, q = [k - w - 1, k - w, k - 1, k - w, k, k - 1]; index.push(...(face > 0 ? q : [q[0], q[2], q[1], q[3], q[5], q[4]])); }
  }
  const g = new THREE.BufferGeometry(), count = position.length / 3; g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(color, 3)); g.setAttribute('skinIndex', new THREE.BufferAttribute(new Uint16Array(count * 4), 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(new Float32Array(count * 4), 4)); g.setIndex(index); g.computeVertexNormals();
  const [own, end] = points[0].at[0] > 0 ? ['earL', 'earL'] : ['earR', 'horns']; bones.forEach((k, i) => putWeights(g.attributes.skinIndex, g.attributes.skinWeight, i, own === end ? { [own]: 1 } : { [own]: 1 - k, [end]: k }));
  return madeOf(g, COLLIE);
}
// His left ear stands up, tipped over just at the end. His right one gives up halfway.
const UP = [{ at: [.040, .712, .330], wide: .0310, cup: 1.05, open: [.74, .10, .66], tip: 0 }, { at: [.050, .752, .326], wide: .0325, cup: .85, open: [.78, .05, .62], tip: 0 }, { at: [.058, .788, .328], wide: .0240, cup: .62, open: [.78, -.05, .62], tip: 0 }, { at: [.063, .816, .338], wide: .0125, cup: .40, open: [.72, -.30, .62], tip: 0 }, { at: [.069, .829, .351], wide: .0010, cup: .2, open: [.45, -.60, .60], tip: 0 }];
const HUNG = [{ at: [-.040, .712, .330], wide: .0310, cup: 1.00, open: [-.60, .10, .80], tip: 0 }, { at: [-.052, .748, .329], wide: .0320, cup: .72, open: [-.60, -.10, .78], tip: .05 }, { at: [-.062, .770, .343], wide: .0300, cup: .40, open: [-.46, -.80, .40], tip: .5 }, { at: [-.071, .762, .369], wide: .0250, cup: .30, open: [-.40, -.88, -.25], tip: 1 }, { at: [-.078, .735, .386], wide: .0165, cup: .25, open: [-.55, -.35, -.75], tip: 1 }, { at: [-.081, .710, .391], wide: .0010, cup: .1, open: [-.60, -.10, -.78], tip: 1 }];

// ---- Face ----
function ball(at, r, scale, hex, stuff, bone, detail, turn = 0, cap = null) { // cap: only the top of the ball, [how much, tipped forward, tipped to the side]
  const g = new THREE.SphereGeometry(r, detail ? 6 : 14, detail ? 4 : cap ? 6 : 10, 0, 2 * PI, 0, cap ? cap[0] : PI); g.scale(...scale); if (cap) g.rotateX(cap[1]).rotateZ(cap[2]); g.rotateY(turn); g.translate(...at); g.deleteAttribute('uv');
  const n = g.attributes.position.count, c = typeof hex === 'string' ? new THREE.Color(hex).toArray() : hex; g.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: n }, () => c).flat(), 3));
  g.setAttribute('skinIndex', new THREE.BufferAttribute(new Uint16Array(n * 4).map((_, i) => i % 4 ? 0 : boneIndex[bone]), 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(new Float32Array(n * 4).map((_, i) => i % 4 ? 0 : 1), 4));
  return madeOf(g, stuff);
}
function eye(detail) {
  const { x, y } = DOG.eye, skull = DOG.skull ??= expandMirrored(HEAD); let front = .52; while (front > .36 && blendedDistance(skull, x, y, front) > 0) front -= .0005;
  const look = .50, out = (d, up = 0, side = 0) => [x + sin(look) * d + cos(look) * side, y + up, front + cos(look) * d - sin(look) * side]; // d: how far it stands out of the skull
  if (detail) return [ball(out(-.003), .0125, [1.05, 1, .8], '#0c0a09', EYE, 'head', 1, look)];
  return [ball(out(-.0088), .0160, [1.12, .92, .80], '#0d0b0a', SKIN, 'head', 0, look), ball(out(-.0074), .0132, [1, 1, .92], '#5a3318', EYE, 'head', 0, look), ball(out(-.0014), .0084, [1, 1, .78], '#040303', EYE, 'head', 0, look), ball(out(.0034, .0048, .0036), .0020, [1, 1, .6], [3.2, 3.2, 3.2], SKIN, 'head', 0, look), ball(out(-.0072), .0147, [1.04, 1.02, .96], [.85, 0, 0], COLLIE, 'head', 0, look, [1.02, .16, -.30])]; // rim, iris, pupil, a glint, and the lid above
}
function nose(detail) { // broad on top, narrow below, two nostrils
  const g = ball([0, 0, 0], .0142, [1.06, .80, .66], '#141110', HORN, 'head', detail), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i) / .0114; p.setX(i, p.getX(i) * mix(.66, 1.04, smooth(y, -1, .4))); p.setXYZ(i, p.getX(i), p.getY(i) + .6705, p.getZ(i) + .5075); } g.computeVertexNormals();
  return detail ? [g] : [g, ...[1, -1].map(k => ball([k * .0072, .6675, .5152], .0031, [1, .8, .7], '#020202', SKIN, 'head', 1, k * .5))];
}
function tail(detail) {
  const line = new THREE.CatmullRomCurve3([[0, .470, -.318], [0, .418, -.392], [.004, .330, -.432], [.008, .250, -.452], [.010, .196, -.486], [.008, .176, -.536]].map(p => new THREE.Vector3(...p))), n = [12, 6, 3][detail];
  return loft(Array.from({ length: n + 1 }, (_, i) => { const t = i / n, p = line.getPoint(t), r = (.017 + .021 * sin(PI * min(1, t * 1.12)) ** .8) * (t > .9 ? 1 - (t - .9) * 8.5 : 1), k = smooth(t, .30, .62); return { p: [p.x, p.y, p.z], r: [r, r], bones: { tail: 1 - k, bell: k } }; }), [9, 6, 4][detail], COLLIE, t => [.96, smooth(t, .70, .86), 0]);
}

// ---- Long hair: a ruff, breeches, a plume of a tail, short on the face and lower legs ----
function bodyFur({ x, y, z }, up, n) {
  if (y < .34 && up.y > -.2 && abs(x) > .045) return null; // the legs have their own
  const s = ((y - NECK[0]) * NECK[2] + (z - NECK[1]) * NECK[3]) / NECK[4], ruff = smooth(z, .09, .19), throat = ruff * smooth(up.z, .1, .8), spine = smooth(up.y, .6, .95), belly = smooth(up.y, -.35, -.8), breech = smooth(z, -.24, -.31) * smooth(y, .47, .40), nape = smooth(s, .75, .98);
  return { length: (.036 + .040 * ruff + .030 * throat + .032 * breech + .014 * belly - .004 * spine) * (1 - .5 * nape), width: .0062 + .0030 * ruff, lift: .17 + .16 * ruff * (1 - spine) + .10 * breech - .06 * spine, flow: [x * 1.4 + .55 * (hash(n, 8) - .5), -.50 - .65 * ruff - .9 * breech - .5 * belly + .5 * (hash(n, 9) - .5), -1 + .55 * throat + .35 * breech], tint: .88 + .24 * hash(n, 7) };
}
const headFur = ({ x, y, z }, up, n) => { const cheek = smooth(abs(x), .030, .050) * smooth(y, .705, .670); return z > .405 || (y > .70 && z > .37) ? null : { length: .020 + .026 * cheek + .012 * smooth(y, .66, .62), width: .0050 + .002 * cheek, lift: .14 + .16 * cheek, flow: [x * 4, -.45 - .5 * cheek, -1], tint: .9 + .2 * hash(n, 6) }; };
const tailFur = ({ y, z }, up, n) => { const low = smooth(y, .44, .30); return { length: .034 + .040 * low, width: .0066, lift: .30, flow: [.5 * (hash(n, 3) - .5), -1 + .75 * smooth(z, -.46, -.53), -.35 - .8 * smooth(z, -.45, -.53)], tint: .9 + .22 * hash(n, 5) }; };
const thin = (describe, wide, long = 1.2) => (at, up, n) => { const h = describe(at, up, n); return h && { ...h, width: h.width * wide, length: h.length * long }; };
/** Grow hair on a piece. Every lock is one colour, the colour at its root. */
function furOn(piece, spacing, describe, white) {
  const locks = oneSided(growCoat(piece, { spacing, describe })), { position: p, color: c } = locks.attributes; if (!p.count) return [];
  for (let i = 0; i < p.count; i += 6) { const w = white(p.getX(i), p.getY(i), p.getZ(i)); for (let k = 0; k < 6; k++) c.setXYZ(i + k, c.getX(i + k), w, 0); }
  return [madeOf(locks, COLLIE)];
}

function build(detail) {
  const parts = [], swell = [0, .003, .008][detail];
  const paint = white => (c, { x, y, z }, [, ny]) => c.setRGB(speck(x, y, z) * (1 - .26 * smooth(ny, -.1, -.8)), white(x, y, z), 0);
  const body = bindFlesh(sculpt(DOG.body, { cell: [.0215, .040, .080][detail], swell, boneIndex, paint: paint(whiteBody) }), DOG); parts.push(madeOf(body, COLLIE));
  const head = sculpt(HEAD, { cell: [.0088, .020, .036][detail], swell: [0, .001, .003][detail], boneIndex, paint: paint(whiteHead) }), [, hy, hz] = DOG.spine.head, { position: p, skinIndex, skinWeight } = head.attributes;
  for (let i = 0; i < p.count; i++) { const k = smooth(p.getY(i), hy - .010, hy - .055) * smooth(p.getZ(i), hz + .030, hz - .015); putWeights(skinIndex, skinWeight, i, { head: 1 - k, nape: k }); }
  parts.push(madeOf(head, COLLIE)); const brush = tail(detail); parts.push(brush);
  if (detail < 2) {
    parts.push(...furOn(body, detail ? .060 : .0182, detail ? thin(bodyFur, 3) : bodyFur, whiteBody), ...furOn(head, detail ? .034 : .0118, detail ? thin(headFur, 2.4) : headFur, whiteHead), ...furOn(brush, detail ? .046 : .0165, detail ? thin(tailFur, 2.6) : tailFur, (x, y, z) => smooth(z + .5 * (y - .2), -.462, -.490)));
    parts.push(madeOf(sculpt(JAW, { cell: detail ? .016 : .0080, boneIndex, paint: (c, { x, y, z }, [, ny]) => c.setRGB(ny > .45 ? .25 : .92 * speck(x, y, z), 1, ny > .45 ? 1.4 : 0) }), COLLIE), ear(UP, detail), ear(HUNG, detail), ...nose(detail));
    for (const e of [0, 1]) parts.push(...eye(detail).map(g => mirror(g, !!e)));
    parts.push(ball([0, .6470, .440], .0150, [.92, .22, 2.7], '#b4555a', HORN, 'beard', detail));
  } else parts.push(ear(UP, 1), ear(HUNG, 1));
  for (const which of ['Front', 'Hind']) parts.push(...twice(() => { const made = leg(which, detail); return mergeSkinned([...made, ...(detail ? [] : furOn(made[0], .0135, legFur(which), (x, y) => which === 'Front' ? 1 : smooth(y, .222, .184)))]); }));
  const whole = mergeSkinned(parts); whole.computeBoundingSphere(); return whole;
}
export const dog = { ...DOG, make: build };
