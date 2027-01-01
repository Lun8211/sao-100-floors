// Bellwether, close enough to walk through: low walls, the square and its gate, and the houses (houses.js).
// The streets are part of the ground (ground.js); the map of them is painted here.
import * as THREE from 'three';
import { shape, raised, clamp, mix, smooth, hash } from './land.js';
import { TOWN, TOWN_MAP, FORMS, HOUSES, INN, STREETS, WALLS, GATE, LAMPS, BENCH, SEWING_BENCH, PLOT, CRACK, DOOR, footprint, deck, toBox } from './town-plan.js';
import { TALL } from './town-solid.js';
import { Maker } from './house-shape.js';
import { WINDOWS } from './windows.js';
import { createHouses } from './houses.js';
import { houseMaterial, PLAIN, STONE, TRIM, BLOCKS, RINGS } from './house-look.js';

const { sin, cos, hypot, floor, ceil, min, max } = Math;
const WOOD = 0x8a6440, DARK = 0x2b241d;

// Dry stone: wider at the foot, flat stones along the top, both ends closed.
function lowWall(m, line, i0) {
  const n = line.length, side = line.map(([x, z], i) => { const a = line[max(0, i - 1)], c = line[min(n - 1, i + 1)], l = hypot(c[0] - a[0], c[1] - a[1]) || 1; return [(a[1] - c[1]) / l, (c[0] - a[0]) / l]; }), long = [i0 * 3.7];
  for (let i = 1; i < n; i++) long.push(long[i - 1] + hypot(line[i][0] - line[i - 1][0], line[i][1] - line[i - 1][1]));
  const p = (i, s, h) => { const [x, z] = line[i], o = s * (h > 0 ? .22 : .33); return [x + side[i][0] * o, shape(x, z) + (h > 0 ? TALL + .05 * sin(i * 1.9 + i0) : -.5), z + side[i][1] * o]; }, high = TALL + .5;
  for (let i = 1; i < n; i++) {
    const a = long[i - 1], b = long[i], own = i0 % 7, put = (s, from, to, u, v) => m.face([p(from, s, 0), p(to, s, 0), p(to, s, 1), p(from, s, 1)], 0x969085, STONE, { own: own + s, spots: [[u, 0], [v, 0], [v, high], [u, high]] });
    put(1, i - 1, i, a, b); put(-1, i, i - 1, -b, -a); m.face([p(i - 1, 1, 1), p(i, 1, 1), p(i, -1, 1), p(i - 1, -1, 1)], 0xb0a99c, STONE, { own: own + 3, spots: [[a, 0], [b, 0], [b, .44], [a, .44]].map(([u, v]) => [u * .8, v * .55]) });
  }
  for (const [i, s] of [[0, -1], [n - 1, 1]]) m.face([p(i, s, 0), p(i, -s, 0), p(i, -s, 1), p(i, s, 1)], 0x969085, STONE, { own: i0 % 5 });
}

// The first crack: the wall has come apart along its joints, one side has sunk a little, and a few stones lie at its foot.
const ROWS = [[-.5, .05, .03], [.12, .07, -.07], [.32, .10, .07], [.51, .14, -.06], [.69, .19, .08], [.86, .26, -.03]]; // each row of stones: how high it starts, how wide the gap is there, and how far it steps aside
function crackedWall(m, line, at, i0) {
  const P = line[at];
  for (const way of [-1, 1]) {
    const part = way < 0 ? line.slice(0, at + 1).reverse() : line.slice(at), [a, b] = part, l = hypot(b[0] - a[0], b[1] - a[1]), t = [(b[0] - a[0]) / l, (b[1] - a[1]) / l], n = [-t[1], t[0]], c = part[2], l2 = hypot(c[0] - b[0], c[1] - b[1]), n2 = [-(c[1] - b[1]) / l2, (c[0] - b[0]) / l2], end = .05 * sin(way > 0 ? i0 + 2 : (at - 1) * 1.9 + i0); // t: along the wall, away from the crack. n2 and end: how the plain wall begins, so that the two meet
    lowWall(m, way < 0 ? line.slice(0, at) : line.slice(at + 1), i0 + (way > 0 ? 2 : 0));
    const spot = (d, s, h) => { const k = d / l, up = clamp((h + .5) / (TALL + .5)), o = s * (.33 - .11 * up), x = a[0] + t[0] * d + mix(n[0], n2[0], k) * o, z = a[1] + t[1] * d + mix(n[1], n2[1], k) * o, y = mix(shape(...a), shape(...b), k); // straight lines all along, so the rows never part
      return [x, y + h + (h > 0 ? h / TALL * (end * k - (way > 0 ? .15 * (1 - k) : 0)) : 0), z]; };
    ROWS.forEach(([low, gap, aside], j) => {
      const high = ROWS[j + 1]?.[0] ?? TALL, from = gap / 2 + way * aside, put = (q, u, hex = 0x969085) => m.face(q, hex, STONE, { own: i0 % 7 + 1, spots: u });
      const u0 = from * way + i0, u1 = l * way + i0, side = [[u0, low], [u1, low], [u1, high], [u0, high]], q = s => [spot(from, s, low), spot(l, s, low), spot(l, s, high), spot(from, s, high)];
      put(q(-1).reverse(), side.slice().reverse()); put(q(1), side);
      m.face([spot(from, -1, low), spot(from, 1, low), spot(from, 1, high), spot(from, -1, high)], 0x4a453d, STONE, { own: 3 }); // the inside of the wall
      const last = j === ROWS.length - 1, back = last ? l : from + .3; m.face([spot(from, -1, high), spot(from, 1, high), spot(back, 1, high), spot(back, -1, high)], last ? 0xb0a99c : 0x5d574d, STONE, { own: 4 });
      m.face([spot(from, 1, low), spot(from, -1, low), spot(from + .3, -1, low), spot(from + .3, 1, low)], 0x2c2823);
    });
  }
  const out = Math.atan2(P[0] - TOWN.x, P[1] - TOWN.z);
  for (const [d, u, w, h, turn, lean] of [[.62, .1, .34, .19, .5, .2], [.88, -.42, .26, .16, 1.9, -.3], [.70, .58, .22, .15, 2.6, .5], [1.25, .22, .20, .13, .2, -.2], [-.66, -.2, .28, .17, 1.2, .25]]) { // fallen stones, most of them outside
    const x = P[0] + sin(out) * d + cos(out) * u, z = P[1] + cos(out) * d - sin(out) * u; m.at(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(lean, turn, lean * .6)).setPosition(x, shape(x, z) + h * .2, z)); cut(m, 0, -h / 2, 0, w, h, w * .72, h * .3, 0x969085, STONE, d);
  }
  m.at(null);
}

/** A cut stone: a box with its upright edges and its top edge taken off. */
function cut(m, x, y, z, w, h, d, c, hex, kind = BLOCKS, own = 0) {
  const ring = (k, Y) => { const a = w / 2 - k, b = d / 2 - k; return [[a - c, b], [a, b - c], [a, -b + c], [a - c, -b], [-a + c, -b], [-a, -b + c], [-a, b - c], [-a + c, b]].map(([u, v]) => [x + u, Y, z + v]); };
  const low = ring(0, y), mid = ring(0, y + h - c * .7), top = ring(c * .7, y + h); for (let i = 0; i < 8; i++) { const j = (i + 1) % 8; m.face([low[j], low[i], mid[i], mid[j]].reverse(), hex, kind, { own }).face([mid[j], mid[i], top[i], top[j]].reverse(), hex, kind, { own }); }
  return m.face(top, hex, kind, { own }).face(low.slice().reverse(), hex, kind, { own });
}
// A cabbage: a round pale head, and seven looser, darker leaves lying open around it.
function cabbage(m, size, own) {
  const R = size * .36, SIDES = 7, head = new THREE.Color(0xa3a668), leaf = new THREE.Color(0x5f7440).lerp(new THREE.Color(0x7d8a4a), hash(own, 61)), first = m.position.length / 3;
  for (let j = 0; j < 4; j++) for (let i = 0; i <= SIDES; i++) { const up = j / 3 * PI2 / 4, a = (i + j * .5) / SIDES * PI2, n = [cos(up) * sin(a), sin(up), cos(up) * cos(a)]; m.colour.copy(leaf).lerp(head, .35 + .65 * sin(up)); m.vertex([n[0] * R, R * .55 + n[1] * R * .82, n[2] * R], n, [0, 0], PLAIN, own); if (j && i) { const k = first + j * (SIDES + 1) + i; m.index.push(k - SIDES - 2, k - SIDES - 1, k, k - SIDES - 2, k, k - 1); } }
  for (let i = 0; i < 7; i++) {
    const a = (i + .35 * hash(own, i)) / 7 * PI2, l = size * (.78 + .3 * hash(i, own)), lift = size * (.18 + .22 * hash(own + 3, i)), k = m.position.length / 3;
    for (const [out, side, y] of [[.22, 0, .02], [.55, .36, .20], [.95, .24, .62], [1.0, 0, .46], [.95, -.24, .62], [.55, -.36, .20]]) { const x = sin(a) * out * l + cos(a) * side * l, z = cos(a) * out * l - sin(a) * side * l, n = [-sin(a) * .35 * out - cos(a) * side * .9, .85, -cos(a) * .35 * out + sin(a) * side * .9], w = hypot(...n); m.colour.copy(leaf).multiplyScalar(.72 + .34 * out); m.vertex([x, .05 + y * lift, z], n.map(v => v / w), [0, 0], PLAIN, own); }
    for (let j = 1; j < 5; j++) m.index.push(k, k + j + 1, k + j);
  }
}
// The square's middle: three round steps, and the gate of cut stone on them, facing the tree.
function square(m) {
  const place = (x, z, turn = 0) => m.at(new THREE.Matrix4().makeRotationY(turn).setPosition(x, shape(x, z), z)), SIDES = 48;
  place(TOWN.x, TOWN.z); let low = -.5; const ring = (r, y) => Array.from({ length: SIDES }, (_, i) => { const a = i * PI2 / SIDES; return [r * sin(a), y, r * cos(a)]; });
  for (const [r, h] of GATE.steps) { const a = ring(r, low), k = ring(r, h - .03), b = ring(r - .03, h), w = PI2 * r / SIDES; a.forEach((p, i) => { const j = (i + 1) % SIDES; m.face([p, a[j], k[j], k[i]], 0xa39d90, BLOCKS, { own: r, spots: [[i * w, low], [i * w + w, low], [i * w + w, h], [i * w, h]] }).face([k[i], k[j], b[j], b[i]], 0xc0baad); }); m.face(b, 0xb9b3a6, RINGS, { own: r, spots: b.map(p => [p[0], p[2]]) }); low = h; }
  const [w, d] = GATE.post;
  for (const [x, z] of GATE.posts) { cut(m, x, .4, z, w + .42, .62, d + .42, .10, 0xaaa496, BLOCKS, 1); cut(m, x, 1.0, z, w, 5.75, d, .13, 0xbab3a5, BLOCKS, x); cut(m, x, 6.72, z, w + .2, .2, d + .2, .06, 0xc4beb0, PLAIN); cut(m, x, 6.9, z, 1.7, .5, 1.9, .09, 0xcac4b6, BLOCKS, 2); }
  cut(m, 0, 7.4, 0, 8.6, 1, 1.5, .10, 0xbab3a5, BLOCKS, 3); cut(m, 0, 8.4, 0, 5.4, .7, 1.3, .10, 0xcac4b6, BLOCKS, 4); cut(m, 0, 7.28, 0, .92, 1.36, 1.72, .10, 0xcfc9bb, PLAIN); // the last is the stone in the middle that locks the others
  LAMPS.forEach((p, i) => { place(p.x, p.z); m.box(0, -.3, 0, .34, .55, .34, 0x99938a, PLAIN).box(0, .2, 0, .13, 2.75, .13, WOOD, TRIM, { long: 1, own: i }).box(0, 2.95, 0, .34, .06, .34, DARK).box(0, 3.42, 0, .4, .1, .4, DARK); for (const [u, v] of [[-.14, -.14], [.14, -.14], [-.14, .14], [.14, .14]]) m.box(u, 3, v, .035, .43, .035, DARK); });
  for (const B of [BENCH, SEWING_BENCH]) { place(B.x, B.z, B.turn); m.box(0, B.high - .06, 0, B.w * 2, .07, B.d * 2, 0xa57a4c, TRIM, { own: 2 }); for (const x of [-1, 1]) m.box(x * (B.w - .25), -.2, 0, .12, B.high + .14, B.d * 1.55, WOOD, TRIM, { long: 1, own: x }); }
  // Cabbages in the dug garden, in three rows, with the end of one row still to be planted.
  for (let r = 0; r < 3; r++) for (let i = 0; i < 8 - (r === 1 ? 3 : 0); i++) { const u = (i - 3.5) * .66, v = (r - 1) * 1.05, c = cos(PLOT.turn), s = sin(PLOT.turn), x = PLOT.x + u * c + v * s, z = PLOT.z - u * s + v * c, big = .3 + .1 * hash(i, r + 40); m.at(new THREE.Matrix4().makeRotationY(i * 2.1 + r).setPosition(x, shape(x, z) - .04, z)); cabbage(m, big, i + r * 9); }
  // Stones waiting beside the wall that is being mended.
  for (const [x, z, w, h, t] of [[-.35, .9, .34, .20, .4], [.02, 1.05, .28, .17, 1.7], [-.18, .97, .24, .15, 2.4]]) { const [ax, az] = WALLS[0][14]; m.at(new THREE.Matrix4().makeRotationY(t).setPosition(ax + z, shape(ax + z, az + x) + (h < .16 ? .19 : -.03), az + x)); cut(m, 0, 0, 0, w, h, w * .75, h * .3, 0x969085, STONE, t); }
  m.at(null);
}
const PI2 = 2 * Math.PI;

const STEP = .5, SIDE = TOWN_MAP.size / STEP;
/** The map of the streets. Red: metres inside the paving. Green: shade at the foot of houses and walls. Blue: trodden ground where no grass grows. Alpha: where light from a window falls after dark. */
function paint() {
  const data = new Uint8Array(SIDE * SIDE * 4), inside = new Float32Array(SIDE * SIDE).fill(-9), { left, top } = TOWN_MAP;
  const over = (x0, x1, z0, z1, run) => { for (let j = max(0, floor((z0 - top) / STEP)); j <= min(SIDE - 1, ceil((z1 - top) / STEP)); j++) for (let i = max(0, floor((x0 - left) / STEP)); i <= min(SIDE - 1, ceil((x1 - left) / STEP)); i++) run(left + (i + .5) * STEP, top + (j + .5) * STEP, j * SIDE + i); };
  const least = (k, c, v) => { v = clamp(v) * 255; if (v > data[k * 4 + c]) data[k * 4 + c] = v; };
  const along = (a, b, reach, run) => over(min(a[0], b[0]) - reach, max(a[0], b[0]) + reach, min(a[1], b[1]) - reach, max(a[1], b[1]) + reach, (x, z, k) => { const dx = b[0] - a[0], dz = b[1] - a[1], t = clamp(((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1)); run(hypot(x - a[0] - dx * t, z - a[1] - dz * t), k, x, z); });
  over(TOWN.x - 30, TOWN.x + 30, TOWN.z - 30, TOWN.z + 30, (x, z, k) => { const d = TOWN.square - hypot(x - TOWN.x, z - TOWN.z); inside[k] = max(inside[k], d); });
  for (const w of WINDOWS) if (w.low && w.lamp < 1) { const [X, Z] = w.front; over(X - 4, X + 4, Z - 4, Z + 4, (x, z, k) => least(k, 3, (1 - smooth(hypot(x - X, z - Z), .2, 3.4)) * .9)); }
  for (const s of STREETS) for (let i = 1; i < s.line.length; i++) along(s.line[i - 1], s.line[i], s.half + 3, (d, k, x, z) => { inside[k] = max(inside[k], s.half - d - 5 * smooth(hypot(x - TOWN.x, z - TOWN.z), TOWN.wall + 1, TOWN.wall + 13)); }); // outside the wall the stones thin out into the earth road
  for (const h of [...HOUSES, INN]) {
    for (const b of [...footprint(h), deck(h)].filter(Boolean)) over(b.x - b.w - b.d - 2.5, b.x + b.w + b.d + 2.5, b.z - b.w - b.d - 2.5, b.z + b.w + b.d + 2.5, (x, z, k) => { const d = toBox(b, x, z); least(k, 1, 1 - smooth(d, -.2, 1.5)); least(k, 2, 1 - smooth(d, .15, 1.1)); });
    // From the door to the street the ground is worn bare.
    const f = FORMS[h.form], c = cos(h.turn), s = sin(h.turn), u = DOOR(h.form) * h.size, v = f.d / 2 * h.size, a = [h.x + u * c + v * s, h.z - u * s + v * c]; along(a, [a[0] + s * 4.5, a[1] + c * 4.5], 2, (d, k) => least(k, 2, 1 - smooth(d, .45, 1.35)));
  }
  { const c = cos(PLOT.turn), s = sin(PLOT.turn); over(PLOT.x - 4, PLOT.x + 4, PLOT.z - 4, PLOT.z + 4, (x, z, k) => { const dx = x - PLOT.x, dz = z - PLOT.z, u = Math.abs(dx * c - dz * s) - PLOT.w, v = Math.abs(dx * s + dz * c) - PLOT.d; least(k, 2, 1 - smooth(max(u, v), -.15, .35)); }); } // the dug garden
  { const { x: X, z: Z, turn } = SEWING_BENCH, a = [X + sin(turn) * .3, Z + cos(turn) * .3]; along(a, [a[0] + sin(turn) * .7, a[1] + cos(turn) * .7], 2, (d, k) => least(k, 2, 1 - smooth(d, .8, 1.5))); } // feet have worn the grass away here
  for (const w of WALLS) for (let i = 1; i < w.length; i++) along(w[i - 1], w[i], 1.4, (d, k) => { least(k, 1, .85 * (1 - smooth(d, .2, 1))); least(k, 2, 1 - smooth(d, .25, .5)); });
  for (let k = 0; k < inside.length; k++) data[k * 4] = clamp(128 + inside[k] * 48, 0, 255);
  const map = new THREE.DataTexture(data, SIDE, SIDE, THREE.RGBAFormat); map.magFilter = THREE.LinearFilter; map.minFilter = THREE.LinearMipmapLinearFilter; map.generateMipmaps = true; map.anisotropy = 8; map.needsUpdate = true;
  return map;
}

/** fine: with houses drawn finely close by. */
export function createTown(scene, fine = true) {
  const m = new Maker(), reach = GATE.steps[0][0] + .15, material = houseMaterial();
  raised.push({ x: TOWN.x, z: TOWN.z, reach, under: d => GATE.steps.reduce((y, [r, h], i) => y + (h - (i ? GATE.steps[i - 1][1] : 0)) * (1 - smooth(d, r - .15, r + .15)), 0) });
  // The floors of the porches, with one step up in front.
  for (const h of HOUSES) { const b = deck(h); if (!b?.floor) continue; const c = cos(b.turn), s = sin(b.turn), edge = b.d + .05, k = b.size; raised.push({ x: b.x, z: b.z, reach: hypot(b.w, b.d + 1), under(_, dx, dz) { const u = Math.abs(dx * c - dz * s), v = dx * s + dz * c; if (u > b.w + .05 || v < -b.d - .3) return 0; return b.floor * (.5 * (1 - smooth(v, edge + .34 * k, edge + .5 * k)) + .5 * (1 - smooth(v, edge - .06, edge + .1))); } }); }
  square(m); WALLS.forEach((w, i) => i === CRACK.wall ? crackedWall(m, w, CRACK.at, i) : lowWall(m, w, i));
  const mesh = new THREE.Mesh(m.geometry(), material); mesh.name = 'Bellwether'; mesh.castShadow = mesh.receiveShadow = true; scene.add(mesh);
  const houses = createHouses(scene, material, fine);
  return { mesh, houses, map: paint(), update: (camera, lit, minute) => houses.update(camera, lit, minute) };
}
