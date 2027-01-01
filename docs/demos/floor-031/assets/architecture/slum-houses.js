/**
 * The slum and back alleys (貧民窟與暗巷) west of the town wall, after floors/floor-031/assets/slums-back-alleys.jpeg and
 * two old photographs of back-to-back alleys: crooked plank shacks facing sooty brick terraces across alleys two or three
 * metres wide, walled yards behind them, and washing on every line, roof and wall.
 *
 * Seven designs, each also mirrored. blockout.json slum.houses gives how many there are and their widths; slumPlan() stands
 * them in crooked rows that follow the town wall. Local frame: metres, +Y up, front = +Z.
 * Walls are one letter per bay: w lit window, v dark window, D door, - plain. Door frames are 1.3 x 2.3 m.
 */
import * as THREE from 'three';
import { createBuilder, mulberry32 } from './building-kit.js';
import { archPanel, brazier, move, voussoirs } from './stonework.js';
import { awning } from './town-houses.js';
import { hang, layOut, rag, throwOver } from './washing.js';

const W = 5.2;
const D = 4.0;
const SIDES = ['front', 'right', 'back', 'left'];

function opening(kit, wall, kind, x, y0, size) {
  if (kind === 'D') {
    if (y0 < 1) wall.door(x);
    for (const s of [-1, 1]) wall.box('timber', [0.1, 2.3, 0.16], x + s * 0.6, y0 + 1.15, 0.06);
    wall.box('timber', [1.45, 0.14, 0.2], x, y0 + 2.3, 0.07);
    if (!kit.detail) { wall.box('timber', [1.1, 2.2, 0.06], x, y0 + 1.1, 0.05); return; }
    for (let i = 0; i < 4; i++) wall.box('timber', [0.26, 2.16 + kit.rng() * 0.06, 0.06], x + (i - 1.5) * 0.275, y0 + 1.1, 0.06);
    for (const y of [0.5, 1.7]) wall.box('plank', [1.0, 0.12, 0.04], x, y0 + y, 0.11);
    wall.box('plank', [1.25, 0.12, 0.04], x, y0 + 1.1, 0.11, 0.9);
    wall.box('iron', [0.05, 0.16, 0.05], x + 0.42, y0 + 1.05, 0.13);
  }
  if (kind === 'w' || kind === 'v') {
    const w = Math.min(0.8, size - 0.4);
    kit.casement(wall, x, y0 + 1.5, w, 0.85, 2, 2, kind === 'w' ? 'glow' : 'glass');
    if (kit.detail && kind === 'v') wall.box('plank', [w + 0.4, 0.15, 0.04], x, y0 + 1.5, 0.19, (kit.rng() - 0.5) * 0.7); // boarded up
  }
}

// One storey: a solid core, crooked boards on the plank sides, corner posts and openings.
function storey(kit, { w, d, y0, y1, face = 'plank', walls }) {
  kit.box(face, [w, y1 - y0, d], [0, (y0 + y1) / 2, 0]);
  for (const side of SIDES) kit.onWall({ w, d }, side, (wall) => {
    const length = side === 'front' || side === 'back' ? w : d;
    if (kit.detail && face === 'plank') {
      const count = Math.round(length / 0.36);
      for (let i = 0; i < count; i++) {
        const top = y1 - kit.rng() * 0.1; const bottom = y0 + 0.02 + kit.rng() * 0.12;
        wall.box('plank', [length / count - 0.025, top - bottom, 0.04], -length / 2 + ((i + 0.5) * length) / count, (top + bottom) / 2, kit.rng() * 0.012, (kit.rng() - 0.5) * 0.015);
      }
    }
    for (const s of kit.detail ? [-1, 1] : [1]) wall.box('timber', [0.17, y1 - y0, 0.12], s * (length / 2 - 0.05), (y0 + y1) / 2, 0.05);
    wall.box('timber', [length + 0.12, 0.17, 0.13], 0, y1 - 0.08, 0.06);
    if (kit.detail) wall.box('timber', [length, 0.13, 0.1], 0, y0 + 0.62, 0.05);
    const bays = walls[side] ?? '-';
    [...bays].forEach((kind, i) => opening(kit, wall, kind, -length / 2 + ((i + 0.5) * length) / bays.length, y0, length / bays.length));
    if (kit.detail && face !== 'stone') for (let i = 0; i < 2; i++) { // repairs
      const at = kit.rng() - 0.5;
      wall.box('timber', [0.7 + kit.rng() * 0.5, 0.16, 0.04], at * (length - 1.4), y0 + 0.35 + kit.rng() * 0.5, 0.075, (kit.rng() - 0.5) * 0.3);
    }
  });
}

// Boards and stones laid on a slope that falls from (y0, z0) to (y1, z1).
function roofRepairs(kit, w, y0, z0, y1, z1, count = 4) {
  if (!kit.detail) return;
  const pitch = Math.atan2(y0 - y1, Math.abs(z1 - z0)) * Math.sign(z1 - z0);
  for (let i = 0; i < count; i++) {
    const t = 0.25 + kit.rng() * 0.55; const x = (kit.rng() - 0.5) * (w - 1.2);
    const y = y0 + (y1 - y0) * t; const z = z0 + (z1 - z0) * t;
    if (i % 2) kit.box('stone', [0.24, 0.16, 0.2], [x, y + 0.14, z], [pitch, 0, 0]);
    else for (let k = 0; k < 3; k++) kit.box('plank', [0.21, 0.04, 0.85 + kit.rng() * 0.3], [x + k * 0.23, y + 0.1, z], [pitch, 0, (kit.rng() - 0.5) * 0.05]);
  }
}

// Where a broken roof is open, on the slope that faces z * side: which third of its length, and from which to which course.
// `ridge` has caved in on both sides, `hole` and `eave` on one.
function holeFor(kind, side) {
  if (kind === 'hole' && side > 0) return { third: 1, from: 0.14, to: 0.82 };
  if (kind === 'ridge') return { third: 1, from: 0, to: side > 0 ? 0.7 : 0.5 };
  if (kind === 'eave' && side > 0) return { third: 2, from: 0.22, to: 1 };
  if (kind === 'back' && side < 0) return { third: 1, from: 0.12, to: 0.82 };
  return null;
}

// One slope with a ragged hole: slates and boards stop at uneven edges, bare rafters and a few battens cross the gap, and what
// fell in lies below. `top` and `bottom` are [y, z]; `sunk` is how far the boards lie under the slates.
function brokenSlope(kit, xs, dip, top, bottom, sunk, { third, from, to }) {
  const length = Math.hypot(top[0] - bottom[0], top[1] - bottom[1]);
  const courses = Math.max(4, Math.round(length / (kit.detail ? 0.34 : 0.5)));
  const pitch = Math.atan2(top[0] - bottom[0], Math.abs(bottom[1] - top[1])) * Math.sign(bottom[1] - top[1]);
  const dice = mulberry32(31070 + third);      // the same hole near and far
  const dipAt = (x) => { let i = 0; while (i < xs.length - 2 && x > xs[i + 1]) i++; return dip[i] + ((dip[i + 1] - dip[i]) * (x - xs[i])) / (xs[i + 1] - xs[i]); };
  const on = (x, t, drop = 0) => [x, top[0] + (bottom[0] - top[0]) * t - dipAt(x) * (1 - 0.6 * t) - drop, top[1] + (bottom[1] - top[1]) * t];
  const cover = (xa, xb, ta, tb) => {
    if (tb - ta < 0.02) return;
    kit.slates(on(xa, ta), on(xb, ta), on(xa, tb), on(xb, tb), (length * (tb - ta)) / Math.max(1, Math.round((tb - ta) * courses)));
    const t = (ta + tb) / 2; const x = (xa + xb) / 2;
    kit.box('timber', [xb - xa, 0.05, length * (tb - ta) - 0.04], on(x, t, sunk * 0.4 + 0.05), [pitch, 0, 0]);
  };
  for (let i = 0; i < xs.length - 1; i++) if (i !== third) cover(xs[i], xs[i + 1], 0, 1);
  const xa = xs[third]; const xb = xs[third + 1]; const columns = 6; const step = (xb - xa) / columns;
  const snap = (t) => Math.round(t * courses) / courses;
  for (let k = 0; k < columns; k++) {
    const middle = 1 - Math.abs((k + 0.5) / columns - 0.5) * 2;      // widest in the middle, or at the open end
    const bite = third === 2 ? (k + 1) / columns : 0.62 + middle * 0.38;
    const half = ((to - from) / 2) * bite + (dice() - 0.5) * 0.12;
    const centre = from === 0 ? 0 : to === 1 ? 1 : (from + to) / 2;
    const t0 = from === 0 ? 0 : snap(Math.max(0.08, centre - half * (to === 1 ? 2 : 1)));
    const t1 = to === 1 ? 1 : snap(Math.min(0.92, centre + half * (from === 0 ? 2 : 1)));
    cover(xa + k * step, xa + (k + 1) * step, 0, t0);
    cover(xa + k * step, xa + (k + 1) * step, t1, 1);
    if (kit.detail && t0 > 0) kit.box('slate', [0.24, 0.03, 0.3], on(xa + (k + 0.4 + dice() * 0.3) * step, t0 + 0.03, 0.05), [pitch + 0.45, dice() - 0.5, (dice() - 0.5) * 0.6]); // slipping
  }
  // rafters: one snapped, its lower half hanging into the room
  const rafters = 4; const a = Math.max(0, from - 0.1); const b = Math.min(1, to + 0.12);
  for (let k = 0; k <= rafters; k++) {
    const x = xa + 0.06 + ((xb - xa - 0.12) * k) / rafters;
    if (k === 2) {
      kit.beam(on(x, a, 0.14), on(x + 0.04, a + (b - a) * 0.42, 0.18), 0.12, 0.09);
      const foot = on(x - 0.25, a + (b - a) * 0.5, 0.75);
      kit.beam(on(x, b, 0.14), foot, 0.12, 0.09);
    } else kit.beam(on(x, a, 0.14), on(x, b, 0.14), 0.12, 0.09);
  }
  if (!kit.detail) return;
  for (let k = 0; k < 4; k++) { // battens, broken off at different lengths
    const t = a + ((b - a) * (k + 0.8)) / 4.6; const left = k % 2 === 0; const reach = (0.35 + dice() * 0.45) * (xb - xa);
    const [p, q] = left ? [xa, xa + reach] : [xb - reach, xb];
    kit.beam(on(p, t, 0.06), on(q, t + (dice() - 0.5) * 0.05, 0.06 + dice() * 0.12), 0.04, 0.06);
  }
  // fallen boards and slates on the ceiling below
  const floorY = Math.min(bottom[0] + 0.25, top[0] - 0.9); const z = (top[1] + bottom[1]) / 2 * 0.75;
  for (let k = 0; k < 10; k++) {
    const at = [xa + dice() * (xb - xa), floorY + dice() * 0.1, z + (dice() - 0.5) * 0.9];
    if (k % 3) kit.box('slate', [0.26, 0.03, 0.3], at, [dice() * 0.6, dice() * 3, dice() * 0.5]);
    else kit.box('plank', [1.0 + dice() * 0.5, 0.04, 0.16], at, [dice() * 0.3, dice() * 3, dice() * 0.5]);
  }
}

// Old slate roof with a sagging ridge and hardly any verge, so it can stand against its neighbours.
function oldRoof(kit, w, d, eave, rise, { verge = 0.12, overhang = 0.34, sag = 0.16 } = {}) {
  const X = w / 2 + verge; const ze = d / 2 + overhang;
  const ridgeY = eave + rise + 0.12; const eaveY = eave - (overhang * rise) / (d / 2) + 0.12;
  const xs = [-X, -X * 0.35, X * 0.3, X];
  const dip = xs.map((_, i) => (i > 0 && i < xs.length - 1 ? sag * (0.8 + kit.rng() * 0.4) : 0));
  const wrecked = [];
  for (const s of [-1, 1]) {
    const hole = holeFor(kit.broken, s);
    if (hole) {
      brokenSlope(kit, xs, dip, [ridgeY, 0], [eaveY, s * ze], sag, hole);
      for (const e of [-1, 1]) kit.beam([e * X, ridgeY - 0.1, 0], [e * X, eaveY - 0.08, s * ze], 0.26, 0.1);
      wrecked.push(s);
      continue;
    }
    for (let i = 0; i < xs.length - 1; i++) {
      kit.slates([xs[i], ridgeY - dip[i], 0], [xs[i + 1], ridgeY - dip[i + 1], 0],
        [xs[i], eaveY - dip[i] * 0.4, s * ze], [xs[i + 1], eaveY - dip[i + 1] * 0.4, s * ze], kit.detail ? 0.34 : 0.5);
    }
    const pitch = Math.atan2(ridgeY - eaveY, ze);
    kit.box('timber', [X * 2 - 0.06, 0.08, Math.hypot(ridgeY - eaveY, ze) - 0.1], [0, (ridgeY + eaveY) / 2 - 0.08 - sag, (s * ze) / 2], [s * pitch, 0, 0]);
    for (const e of [-1, 1]) kit.beam([e * X, ridgeY - 0.1, 0], [e * X, eaveY - 0.08, s * ze], 0.26, 0.1);
    roofRepairs(kit, w, ridgeY - sag * 0.6, 0, eaveY - sag * 0.3, s * ze, 3);
  }
  if (wrecked.length) for (const s of [-1, 1]) kit.gable(s * (w / 2 - 0.02), eave, 0, d, rise, -s, 'plank'); // inside of the end walls
  for (let i = 0; i < xs.length - 1; i++) if (kit.broken !== 'ridge' || i !== 1) kit.beam([xs[i], ridgeY + 0.05 - dip[i], 0], [xs[i + 1], ridgeY + 0.05 - dip[i + 1], 0], 0.12, 0.3, 'slate');
  return { y0: ridgeY - sag * 0.8, z0: 0, y1: eaveY - sag * 0.3, z1: ze, wrecked };
}

function gableTop(kit, w, d, eave, rise, material = 'plank') {
  for (const s of [-1, 1]) {
    kit.gable(s * (w / 2 + 0.005), eave, 0, d, rise, s, material);
    if (material === 'plank') kit.onWall({ w, d }, s > 0 ? 'right' : 'left', (wall) => wall.box('timber', [0.14, rise * 0.9, 0.1], 0, eave + rise * 0.45, 0.04));
  }
  return oldRoof(kit, w, d, eave, rise);
}

// Single slope, high at the front.
function leanRoof(kit, w, d, low, high) {
  const zf = d / 2 + 0.45; const zb = -d / 2 - 0.35; const y = (z) => low + ((high - low) * (z + d / 2)) / d + 0.1;
  for (const s of [-1, 1]) {
    const g = new THREE.ShapeGeometry(new THREE.Shape([[-d / 2, low], [d / 2, low], [(-s * d) / 2, high]].map((p) => new THREE.Vector2(...p))));
    g.rotateY((s * Math.PI) / 2); // faces outwards, high end at the front
    kit.push('plank', g, [s * (w / 2 + 0.005), 0, 0]);
    kit.beam([s * (w / 2 + 0.12), y(zf) - 0.04, zf], [s * (w / 2 + 0.12), y(zb) - 0.04, zb], 0.2, 0.09);
  }
  kit.box('plank', [w, high - low, 0.08], [0, (high + low) / 2, d / 2 - 0.04]);
  if (kit.broken) {
    const X = w / 2 + 0.14;
    brokenSlope(kit, [-X, -X * 0.35, X * 0.3, X], [0, 0, 0, 0], [y(zf), zf], [y(zb), zb], 0, { third: 1, from: 0.18, to: 0.84 });
    kit.box('plank', [w, high - low, 0.04], [0, (high + low) / 2, d / 2 - 0.12]);
    return { y0: y(zf), z0: zf, y1: y(zb), z1: zb, wrecked: [1] };
  }
  kit.slates([-w / 2 - 0.14, y(zf), zf], [w / 2 + 0.14, y(zf), zf], [-w / 2 - 0.14, y(zb), zb], [w / 2 + 0.14, y(zb), zb], 0.4);
  kit.box('timber', [w + 0.22, 0.07, Math.hypot(zf - zb, y(zf) - y(zb))], [0, (y(zf) + y(zb)) / 2 - 0.05, (zf + zb) / 2], [-Math.atan2(y(zf) - y(zb), zf - zb), 0, 0]);
  roofRepairs(kit, w, y(zf), zf, y(zb), zb, 5);
  return { y0: y(zf), z0: zf, y1: y(zb), z1: zb };
}

function stovePipe(kit, x, z, from, top) {
  kit.cylinder('iron', 0.09, 0.09, top - from, [x, (top + from) / 2, z], kit.detail ? 8 : 4);
  if (kit.detail) kit.push('iron', new THREE.ConeGeometry(0.2, 0.16, 8), [x, top + 0.14, z]);
  return [x, top + 0.2, z];
}

function railing(kit, x0, x1, y, z) {
  for (let i = 0; i <= 4; i += kit.detail ? 1 : 2) kit.box('timber', [0.09, 0.95, 0.09], [x0 + ((x1 - x0) * i) / 4, y + 0.47, z], [0, 0, (kit.rng() - 0.5) * 0.06]);
  kit.beam([x0 - 0.1, y + 0.92, z], [x1 + 0.1, y + 0.96, z], 0.08, 0.1);
  kit.beam([x0 - 0.1, y + 0.5, z], [x1 + 0.1, y + 0.47, z], 0.06, 0.06);
}

const flip = (m, bays) => (m > 0 ? bays : [...bays].reverse().join(''));
const wallsFor = (m, { front, back, right = '-', left = '-' }) => (m > 0 ? { front, back, right, left }
  : { front: flip(-1, front), back: flip(-1, back), right: flip(-1, left), left: flip(-1, right) });

// Runs `draw` with z pointing out of the front or back wall.
function facing(kit, side, d, draw) {
  const matrix = new THREE.Matrix4().makeRotationY(side === 'front' ? 0 : Math.PI);
  kit.within(matrix.multiply(new THREE.Matrix4().makeTranslation(0, 0, d / 2)), draw);
}

// Ragged area of old limewash or bare render lying on a wall, w x h around (x, y).
function patch(kit, material, x, y, w, h, z = 0.025) {
  const edge = kit.detail ? 7 : 2; const points = [];
  const ragged = () => 0.1 + kit.rng() * 0.22;
  for (let i = 0; i < edge; i++) points.push([-w / 2 + (w * i) / edge, -h / 2]);
  for (let i = 0; i < 3; i++) points.push([w / 2 - ragged(), -h / 2 + (h * i) / 3]);
  for (let i = 0; i < edge; i++) points.push([w / 2 - (w * i) / edge, h / 2 - ragged() * 1.6]);
  for (let i = 0; i < 3; i++) points.push([-w / 2 + ragged(), h / 2 - (h * (i + 0.5)) / 3]);
  const g = new THREE.ShapeGeometry(new THREE.Shape(points.map((p) => new THREE.Vector2(...p))));
  const uv = g.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / 3.2 + x, uv.getY(i) / 3.2);
  kit.push(material, g, [x, y, z]);
}

// Old tarpaulin nailed under the eaves and hanging down over the wall, in front of z = 0.
function tarp(kit, x, top, w, h) {
  const g = new THREE.PlaneGeometry(w, h, kit.detail ? 7 : 1, kit.detail ? 5 : 1);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const t = 0.5 - p.getY(i) / h; const u = p.getX(i) / w;
    p.setXYZ(i, p.getX(i) * (1 + t * 0.14), p.getY(i) + Math.cos(u * 21) * 0.05 * t, 0.17 + t * 0.3 + Math.sin(u * 17 + t * 2) * 0.07 * (0.3 + t));
  }
  g.computeVertexNormals();
  kit.push('canvas', g, [x, top - h / 2, 0]);
}

function chimney(kit, x, z, from, top, pots = 2) {
  const w = 0.34 + pots * 0.26;
  kit.box('brick', [w, top - from, 0.6], [x, (top + from) / 2, z]);
  kit.box('brick', [w + 0.14, 0.16, 0.74], [x, top - 0.22, z]);
  for (let i = 0; i < pots; i++) kit.cylinder('brick', 0.1, 0.13, 0.5, [x + (i - (pots - 1) / 2) * 0.3, top + 0.24, z], kit.detail ? 8 : 5);
  return [x, top + 0.55, z];
}

// Brick storey: openings with stone sills and lintels, limewash low down.
function brickWalls(kit, h, rows, limewash) {
  kit.box('brick', [W, h, D], [0, h / 2, 0]);
  for (const side of ['front', 'back']) kit.onWall({ w: W, d: D }, side, (wall) => {
    rows.forEach(({ y, front, back }) => {
      const bays = side === 'front' ? front : back;
      [...bays].forEach((kind, i) => {
        const x = -W / 2 + ((i + 0.5) * W) / bays.length;
        opening(kit, wall, kind, x, y, W / bays.length);
        if (kind !== '-' && kit.detail) wall.box('stone', [1.35, 0.2, 0.1], x, y + (kind === 'D' ? 2.48 : 2.16), 0.03);
        if ((kind === 'w' || kind === 'v') && kit.detail) wall.box('stone', [1.3, 0.12, 0.26], x, y + 0.96, 0.1);
      });
    });
    if (kit.detail) wall.box('iron', [0.1, h - 0.1, 0.1], (side === 'front' ? 1 : -1) * (W / 2 - 0.28), h / 2, 0.08); // drainpipe
  });
  for (const [side, x, y, w, high] of limewash) facing(kit, side, D, () => patch(kit, 'plaster', x, y, w, high));
}

/**
 * A design draws itself and returns { mouth, eave, roofs, pegs }:
 * mouth = top of the pipe; eave = height a line can be tied to; roofs = slopes { y0, z0, y1, z1 } from top to bottom, for clothes
 * laid out to dry; pegs = [side, x, y] of clothes hung on a wall.
 */
const DESIGNS = {
  leanto(kit, m) {
    storey(kit, { w: W, d: D, y0: 0, y1: 2.5, walls: wallsFor(m, { front: 'Dw', back: '-' }) });
    const slope = leanRoof(kit, W, D, 2.5, 3.5);
    facing(kit, 'front', D, () => { // boards left leaning on the wall
      for (const [x, tilt] of [[0.15, 0.06], [0.38, -0.05], [2.35, 0.08]]) kit.box('plank', [0.22, 2.1, 0.04], [m * x, 1.03, 0.3], [-0.16, 0, tilt]);
    });
    return { mouth: stovePipe(kit, -m * 1.3, -0.9, 2.6, 4.1), eave: 3.2, roofs: [slope], pegs: [['front', m * 1.3, 2.75], ['back', 0, 2.1]] };
  },
  hut(kit, m) {
    kit.box('stone', [W + 0.04, 0.5, D + 0.16], [0, 0.25, 0]);
    storey(kit, { w: W, d: D, y0: 0, y1: 2.6, face: 'plaster', walls: wallsFor(m, { front: 'wD-', back: '-v' }) });
    const slope = gableTop(kit, W, D, 2.6, 1.5);
    facing(kit, 'front', D, () => { patch(kit, 'brick', m * 1.6, 1.1, 1.3, 1.5, 0.035); patch(kit, 'brick', -m * 0.95, 2.1, 0.8, 0.7, 0.035); });
    kit.crate(m * 1.9, 0, D / 2 + 0.4, 0.55, 0.12); kit.crate(m * 1.95, 0.55, D / 2 + 0.38, 0.4, -0.25);
    return { mouth: stovePipe(kit, m * 1.2, -0.7, 3.2, 5.0), eave: 2.55, roofs: [slope], pegs: [['front', m * 1.75, 2.3], ['back', m * 1.2, 2.2]] };
  },
  // Two storeys with a railed gallery.
  stack(kit, m) {
    const upperD = D - 0.85; const back = -0.425;
    storey(kit, { w: W, d: D, y0: 0, y1: 2.6, walls: wallsFor(m, { front: 'wD', back: '-v' }) });
    kit.box('timber', [W + 0.06, 0.12, D + 0.5], [0, 2.66, 0.12]);
    let slope;
    kit.within(new THREE.Matrix4().makeTranslation(0, 0, back), () => {
      storey(kit, { w: W, d: upperD, y0: 2.7, y1: 4.9, walls: wallsFor(m, { front: 'w-v', back: 'v-' }) });
      slope = gableTop(kit, W, upperD, 4.9, 1.3);
    });
    railing(kit, -W / 2 + 0.1, W / 2 - 0.1, 2.72, D / 2 + 0.28);
    for (const x of [-W / 2 + 0.1, W / 2 - 0.1]) kit.box('timber', [0.15, 2.6, 0.15], [x, 1.3, D / 2 + 0.28]);
    kit.barrel(-m * 2.1, D / 2 + 0.5, 0.8);
    return { mouth: stovePipe(kit, m * 1.4, -1.0, 5.3, 6.9), eave: 4.6, roofs: [{ ...slope, z0: slope.z0 + back, z1: slope.z1 + back }],
      pegs: [['rail', -m * 1.0, 3.7], ['rail', m * 1.35, 3.7], ['back', m * 0.9, 4.2]] };
  },
  // A drinking den or stall under a sagging canvas.
  den(kit, m) {
    storey(kit, { w: W, d: D, y0: 0, y1: 2.8, walls: wallsFor(m, { front: 'wwD', back: '-' }) });
    const slope = gableTop(kit, W, D, 2.8, 1.4);
    awning(kit, -m * 0.85, D / 2, 2.9, 2.75, 1.0, 0.5);
    kit.box('plank', [2.4, 0.07, 0.4], [-m * 0.9, 0.8, D / 2 + 0.4]);
    for (const s of [-1, 1]) kit.box('timber', [0.09, 0.78, 0.34], [-m * 0.9 + s * 0.95, 0.39, D / 2 + 0.4]);
    kit.crate(-m * 1.4, 0.84, D / 2 + 0.4, 0.3, 0.2);
    kit.lantern(m * 0.8, 2.2, D / 2 + 0.3);
    return { mouth: stovePipe(kit, m * 1.5, 0.6, 3.2, 4.8), eave: 2.75, roofs: [slope], pegs: [['back', 0.8, 2.3], ['back', -1.2, 2.3]] };
  },
  // Old stone ground floor with a plank loft built on top, half covered by a tarpaulin.
  loft(kit, m) {
    storey(kit, { w: W, d: D, y0: 0, y1: 2.6, face: 'stone', walls: wallsFor(m, { front: 'D-w', back: 'v-' }) });
    let slope;
    kit.within(new THREE.Matrix4().makeTranslation(0, 0, 0.12), () => {
      storey(kit, { w: W + 0.02, d: D + 0.1, y0: 2.6, y1: 4.4, walls: { front: '---', back: '-' } });
      kit.onWall({ w: W, d: D + 0.1 }, 'front', (wall) => { for (const [x, pane] of [[-1.5, 'glass'], [1.1, 'glow']]) kit.casement(wall, m * x, 3.6, 0.8, 0.8, 2, 2, pane); });
      slope = gableTop(kit, W, D + 0.1, 4.4, 1.4);
    });
    facing(kit, 'front', D + 0.34, () => tarp(kit, -m * 0.25, 4.2, 1.5, 3.1));
    for (const s of [-1, 1]) kit.beam([s * 2.3, 1.9, D / 2], [s * 2.3, 2.65, D / 2 + 0.25], 0.12, 0.12);
    return { mouth: stovePipe(kit, -m * 1.5, -0.8, 4.8, 6.6), eave: 4.2, roofs: [{ ...slope, z0: slope.z0 + 0.12, z1: slope.z1 + 0.12 }], pegs: [['front', m * 1.15, 3.1], ['back', 0.3, 4.1]] };
  },
  // Two-storey brick terrace: soot, peeling limewash, a big shared chimney.
  terrace(kit, m) {
    brickWalls(kit, 4.8, [{ y: 0, front: flip(m, 'Dv'), back: flip(m, 'wD') }, { y: 2.35, front: flip(m, 'wv'), back: flip(m, 'vw') }],
      [['front', m * 1.2, 0.75, 2.6, 1.5], ['back', m * 0.6, 1.35, 3.9, 2.5]]);
    for (const s of [-1, 1]) kit.gable(s * (W / 2 + 0.005), 4.8, 0, D, 1.35, s, 'brick');
    const slope = oldRoof(kit, W, D, 4.8, 1.35, { sag: 0.12 });
    kit.box('stone', [1.3, 0.14, 0.4], [-m * 1.3, 0.07, D / 2 + 0.2]);
    return { mouth: chimney(kit, m * (W / 2 - 0.55), -0.1, 5.3, 7.1, 3), eave: 4.6, roofs: [slope], pegs: [['front', m * 1.3, 3.25], ['back', m * 0.2, 3.2]] };
  },
  // Low brick cottage with a tarpaulin over the broken half of its front.
  cottage(kit, m) {
    brickWalls(kit, 2.75, [{ y: 0, front: flip(m, 'w-D'), back: flip(m, '-v') }], [['front', -m * 1.7, 0.6, 1.5, 1.2], ['back', 0.5, 1.2, 2.9, 1.9]]);
    for (const s of [-1, 1]) kit.gable(s * (W / 2 + 0.005), 2.75, 0, D, 1.6, s, 'brick');
    const slope = oldRoof(kit, W, D, 2.75, 1.6, { sag: 0.2 });
    facing(kit, 'front', D, () => tarp(kit, 0, 2.5, 1.35, 2.3));
    return { mouth: chimney(kit, -m * (W / 2 - 0.5), 0, 3.6, 5.3, 2), eave: 2.6, roofs: [slope], pegs: [['back', -m * 1.2, 2.35], ['front', -m * 1.75, 2.35]] };
  },
};

// ---------- washing ----------

// Washing has its own dice, so the near and far version of a model hang the same clothes.
let dice = Math.random;

const roll = () => dice();

function line(kit, length, sag, parts = kit.detail ? 6 : 2) {
  for (let i = 0; i < parts; i++) { const a = -length / 2 + (i * length) / parts; const b = a + length / parts; kit.beam([a, sag(a), 0], [b, sag(b), 0], 0.025, 0.025, 'rope'); }
}
const sagging = (length, depth) => (x) => -depth * (1 - ((2 * x) / length) ** 2);

const LINE = 3;     // length of the line models
const WASHING = {
  line(kit) { const sag = sagging(LINE, 0.16); line(kit, LINE, sag); hang(kit, roll, LINE - 0.3, sag); },
  // Hung on nails against a wall or over a railing.
  peg(kit) { const sag = sagging(1.7, 0.05); line(kit, 1.7, sag, 2); hang(kit, roll, 1.7, sag, { wave: 0.025 }); },
  // Laid out on a roof: x along the ridge, y up the slope, z off the slates. Held down with stones.
  roof(kit) {
    for (const [x, y] of [[-1.35 + dice() * 0.3, 0.55], [0.1, 0.75 - dice() * 0.3], [1.35, 0.6]]) {
      const kind = pickWith(dice, ['sheet', 'sheet', 'shirt', 'dress', 'trousers']);
      kit.within(new THREE.Matrix4().makeRotationZ((dice() - 0.5) * 0.5).setPosition(x, y, 0.02), () => layOut(kit, roll, kind));
      if (kit.detail) for (const s of [-1, 1]) kit.box('brick', [0.22, 0.1, 0.07], [x + s * 0.22, y - 0.1, 0.07], [0, 0, 0.4 * s]);
    }
  },
};
const pickWith = (rng, list) => list[Math.floor(rng() * list.length)];

// ---------- yards and alleys ----------

const YARD = 5.4;   // along the row
const YARD_WALK = 11;   // metres round the middle of the slum in which one can walk from yard to yard
// More yards to walk through, on both sides of their middle wall: from the lanes one sees into them. [x, z] of each.
const OPEN_YARDS = [[-92.3, 7.2], [-93.3, -15.2], [-91.9, -21.7], [-91.9, -27.1], [-83, -49], [-79.1, -52.7], [-73.4, -58.2], [-69.5, -61]];
const BOARDED = { x: -92.5, z: -59.43, yaw: Math.atan2(-0.8, 0.6) };   // a slit beside a privy, too tight for a person
// Yard between two rows that stand back to back: x along the rows, z across (depth 5 m). A brick wall with coping runs along the
// middle, another closes the yard; privies, felt-covered coal sheds, rubble and washing fill the rest.
// `open` (1 or -1): nothing stands in the way on that side of the middle wall: no closing wall, no coal shed.
// 2: both sides, and the privy stands back against the house.
function yard(kit, seed, open = 0) {
  const rng = kit.rng; const wallAt = (rng() - 0.5) * 0.5;
  const brickRun = (x0, x1, z0, z1, h) => {
    const along = x1 - x0 > z1 - z0; const length = along ? x1 - x0 : z1 - z0; const at = [(x0 + x1) / 2, h / 2, (z0 + z1) / 2];
    kit.box('brick', along ? [length, h, 0.24] : [0.24, h, length], at);
    if (!kit.detail) { kit.box('brick', along ? [length, 0.1, 0.34] : [0.34, 0.1, length], [at[0], h + 0.05, at[2]]); return; }
    const count = Math.round(length / 0.26);
    for (let i = 0; i < count; i++) { // coping, brick by brick, with some missing
      if (rng() < 0.08) continue;
      const t = -length / 2 + (i + 0.5) * (length / count);
      kit.box('brick', along ? [0.23, 0.1, 0.36] : [0.36, 0.1, 0.23], [at[0] + (along ? t : 0), h + 0.05, at[2] + (along ? 0 : t)], [(rng() - 0.5) * 0.06, (rng() - 0.5) * 0.12, 0]);
    }
  };
  brickRun(-YARD / 2, YARD / 2, wallAt - 0.12, wallAt + 0.12, 1.75);
  const side = seed % 2 ? 1 : -1;   // the privy stands on this side of the middle wall, the shed on the other
  const both = open === 2;
  if (!open) brickRun(YARD / 2 - 0.24, YARD / 2, -2.5, 2.5, 1.5);
  else if (!both) brickRun(YARD / 2 - 0.24, YARD / 2, ...(open < 0 ? [wallAt, 2.5] : [-2.5, wallAt]), 1.5);
  // door through the middle wall
  for (const s of [-1, 1]) kit.box('plank', [0.95, 1.6, 0.05], [-0.4, 0.8, wallAt + s * 0.13]);
  // privy with a slate roof on one side, felt-roofed shed on the other
  const px = -YARD / 2 + 1.0; const pz = side * (both ? 1.95 : 1.45); const deep = both ? 1.1 : 1.5;
  kit.box('brick', [1.5, 2.0, deep], [px, 1.0, pz]);
  kit.box('plank', [0.05, 1.7, 0.75], [px + 0.77, 0.9, pz]);
  kit.slates([px - 0.9, 2.5, pz + side * (deep / 2 + 0.2)], [px + 0.9, 2.5, pz + side * (deep / 2 + 0.2)], [px - 0.9, 2.0, pz - side * (deep / 2 + 0.2)], [px + 0.9, 2.0, pz - side * (deep / 2 + 0.2)], 0.32);
  kit.box('timber', [1.7, 0.42, deep - 0.1], [px, 2.03, pz + side * 0.2]);
  const sx = 1.4; const sz = -side * 1.65;
  const shed = !both && open !== -side;
  if (shed) {
    kit.box('plank', [1.9, 1.25, 1.3], [sx, 0.62, sz]);
    const felt = new THREE.PlaneGeometry(2.2, 1.6, kit.detail ? 6 : 1, kit.detail ? 4 : 1); const q = felt.attributes.position;
    if (kit.detail) for (let i = 0; i < q.count; i++) q.setZ(i, (rng() - 0.3) * 0.07);
    felt.computeVertexNormals();
    kit.push('canvas', felt, [sx, 1.33, sz], [-Math.PI / 2 + side * 0.08, 0, 0.05]);
  }
  if (kit.detail) {
    if (shed) for (let i = 0; i < 5; i++) kit.box('brick', [0.24, 0.1, 0.13], [sx + (rng() - 0.5) * 1.7, 1.42, sz + (rng() - 0.5)], [0, rng() * 3, 0]);
    for (let i = 0; i < 9; i++) kit.box(i % 3 ? 'brick' : 'stone', [0.24, 0.12, 0.13], [(rng() - 0.5) * 4.4, 0.05, (rng() - 0.5) * 4.4], [rng(), rng() * 3, 0]);
    kit.barrel(0.7, side * 0.75, 0.7);
  }
  // washing: a line of sheets, and clothes thrown over the wall
  const post = -side * 0.6;
  for (const x of [-YARD / 2 + 0.05, YARD / 2 - 0.35]) kit.box('timber', [0.1, 2.75, 0.1], [x, 1.37, post]);
  const sag = sagging(YARD - 0.4, 0.28);
  kit.within(new THREE.Matrix4().makeTranslation(-0.15, 2.65, post), () => { line(kit, YARD - 0.4, sag); hang(kit, roll, YARD - 0.8, sag, {}, seed % 2 ? 2 : 6); });
  for (const x of [0.75, 1.75]) throwOver(kit, roll, 0.6 + dice() * 0.3, [x, 1.87, wallAt]);
}

// Old boards nailed across a slit between two walls, 0.9 m along x.
function boards(kit) {
  for (let i = 0; i < 4; i++) { const h = 1.55 + kit.rng() * 0.3; kit.box('plank', [0.215, h, 0.045], [-0.34 + i * 0.226, h / 2, 0], [0, 0, (kit.rng() - 0.5) * 0.05]); }
  for (const [y, turn] of [[0.45, 0.06], [1.2, -0.09]]) kit.box('timber', [0.95, 0.12, 0.05], [0, y, 0.045], [0, 0, turn]);
}

// Uneven setts and puddles for one stretch of alley, 5 m along z.
function alleyFloor(kit, seed) {
  if (!kit.detail) return;   // flat on the ground: not drawn at all from far away
  const rng = mulberry32(seed);
  for (let i = 0; i < 20; i++) {
    const s = 0.35 + rng() * 0.45;
    kit.box('stone', [s, 0.06, s * (0.6 + rng() * 0.4)], [(rng() - 0.5) * 1.9, 0.012, (rng() - 0.5) * 5], [(rng() - 0.5) * 0.04, rng() * 3, 0]);
  }
  for (let i = 0; i < 2; i++) {
    const r = 0.35 + rng() * 0.35;
    const points = Array.from({ length: 11 }, (_, k) => { const a = (k / 11) * Math.PI * 2; const q = r * (0.7 + rng() * 0.5); return new THREE.Vector2(Math.cos(a) * q, Math.sin(a) * q * 1.6); });
    kit.push('glass', new THREE.ShapeGeometry(new THREE.Shape(points)), [(rng() - 0.5) * 0.9, 0.022, -1.3 + i * 2.6 + rng() * 0.4], [-Math.PI / 2, 0, 0]);
  }
}

// Things left in the alley, as in the photograph: a handcart, or a washtub on a stool beside a bench.
const CLUTTER = {
  handcart(kit) {
    kit.within(new THREE.Matrix4().makeRotationX(0.12), () => {
      kit.box('plank', [0.8, 0.07, 1.35], [0, 0.55, 0]);
      for (const s of [-1, 1]) { kit.box('plank', [0.05, 0.36, 1.35], [s * 0.4, 0.74, 0]); kit.beam([s * 0.36, 0.55, 0.6], [s * 0.3, 0.72, 1.35], 0.06, 0.06); }
      for (const s of [-1, 1]) kit.box('plank', [0.8, 0.36, 0.05], [0, 0.74, s * 0.67]);
    });
    for (const s of [-1, 1]) {
      kit.push('iron', new THREE.TorusGeometry(0.33, 0.03, 4, kit.detail ? 16 : 8), [s * 0.5, 0.35, 0], [0, Math.PI / 2, 0]);
      for (let i = 0; i < 3; i++) kit.box('timber', [0.04, 0.62, 0.05], [s * 0.5, 0.35, 0], [(i * Math.PI) / 3, 0, 0]);
    }
    if (kit.detail) for (let i = 0; i < 7; i++) kit.box('crate', [0.2, 0.08, 0.5 + kit.rng() * 0.3], [(kit.rng() - 0.5) * 0.5, 0.72 + i * 0.03, (kit.rng() - 0.5) * 0.5], [0, kit.rng() * 3, 0.1]);
  },
  washtub(kit) {
    kit.box('plank', [0.6, 0.06, 0.6], [0, 0.42, 0]);
    for (const a of [-1, 1]) for (const b of [-1, 1]) kit.box('timber', [0.07, 0.42, 0.07], [a * 0.22, 0.21, b * 0.22]);
    kit.push('barrel', new THREE.CylinderGeometry(0.34, 0.27, 0.36, kit.detail ? 14 : 7, 1, true), [0, 0.63, 0]);
    kit.push('glass', new THREE.CircleGeometry(0.33, kit.detail ? 14 : 7), [0, 0.74, 0], [-Math.PI / 2, 0, 0]);
    kit.within(new THREE.Matrix4().makeRotationX(-0.15).setPosition(0, 0.83, 0.31), () => rag(kit, roll, 0, 0.35, 0.4));
    kit.box('plank', [0.34, 0.05, 1.3], [0, 0.45, 1.25]);
    for (const z of [0.75, 1.75]) kit.box('timber', [0.3, 0.43, 0.06], [0, 0.21, z]);
    kit.within(new THREE.Matrix4().makeRotationX(-Math.PI / 2).setPosition(0, 0.5, 1.3), () => rag(kit, roll, 9, 0.3, 0.3));
  },
};

// Weathered: greyer and browner than the town. Multiplied with the shared textures.
const TINTS = {
  plank: [[0.95, 0.9, 0.85], [0.85, 0.87, 0.88], [1.15, 1.02, 0.88], [0.75, 0.72, 0.68], [1.3, 1.25, 1.18]],
  timber: [[0.9, 0.85, 0.8], [1.0, 0.97, 0.92], [0.75, 0.74, 0.73]],
  slate: [[0.95, 0.88, 0.8], [0.85, 0.85, 0.84], [1.1, 0.88, 0.72], [0.8, 0.86, 0.78]],
  plaster: [[0.72, 0.67, 0.58], [0.62, 0.6, 0.55], [0.8, 0.75, 0.66]],
  canvas: [[0.5, 0.45, 0.4], [0.38, 0.37, 0.36], [0.62, 0.52, 0.42]],
  stone: [[0.75, 0.73, 0.68], [0.68, 0.7, 0.68]],
  brick: [[1.0, 0.94, 0.9], [0.8, 0.77, 0.75], [1.12, 0.98, 0.88], [0.68, 0.66, 0.65]],
};
const SMOKING = 0.2;
const BROKEN = 0.4;         // share of the houses with a hole in the roof
const DAMAGE = ['hole', 'ridge', 'eave', 'hole', 'back', 'ridge', 'eave'];

// ---------- plan ----------

const ROCK = new THREE.Color(0.42, 0.41, 0.4);
const DEPTH = 4.2; const ALLEY = 2.7; const LANE = 2.6;
const SHACKS = ['leanto', 'stack', 'den', 'loft', 'hut'];
const BRICKS = ['terrace', 'terrace', 'cottage', 'terrace', 'loft', 'cottage'];
// The rows follow the town wall from the west side round the corner to the cliff. `d`: metres from the wall line to the middle of
// the houses; `from`, `to`: metres along the row, 0 = the middle of the west wall, positive = north; `out`: front away from the wall.
// Rows 1-2 and 3-4 face each other across an alley, 0-1 and 2-3 stand back to back with yards between, row 5 is loose huts.
const ROWS = [
  { d: 8.8, from: -14, to: 90, out: false, wave: 0, designs: [...SHACKS, 'cottage', 'terrace'] },
  { d: 17.8, from: -17, to: 92, out: true, wave: 1, designs: BRICKS },
  { d: 17.8 + DEPTH + ALLEY, from: -9, to: 95, out: false, wave: 1, designs: BRICKS },
  { d: 33.6, from: -2, to: 88, out: true, wave: 2, designs: SHACKS },
  { d: 33.6 + DEPTH + ALLEY, from: 9, to: 82, out: false, wave: 2, designs: SHACKS },
  { d: 48.5, from: 16, to: 74, out: false, wave: 3, loose: true, designs: ['leanto', 'hut', 'leanto', 'cottage'] },
];
const WALL = 79; const HALF = 32.723; const TURN = Math.PI / 4;

// Point on the line `d` metres outside the wall, `u` metres along it. n points away from the wall, t north along the row;
// c is a length that is the same for all rows, so that rows of one alley bend together.
function along(d, u) {
  if (u <= HALF) return { x: -WALL - d, z: -u, n: [-1, 0], t: [0, -1], c: u };
  const phi = Math.min((u - HALF) / d, TURN); const rest = Math.max(0, u - HALF - d * TURN);
  const n = [-Math.cos(phi), -Math.sin(phi)]; const t = [Math.sin(phi), -Math.cos(phi)];
  return { x: -WALL + n[0] * d + t[0] * rest, z: -HALF + n[1] * d + t[1] * rest, n, t, c: HALF + phi * 22 + rest };
}
/** Line `d` metres outside the wall round the slum, one point every `step` metres. */
export const outerLine = (d, from, to, step) => Array.from({ length: Math.floor((to - from) / step) + 1 }, (_, i) => along(d, from + i * step)).map(({ x, z }) => [x, z]);
// How far the rows swing off the line, so that no alley is straight.
const swing = (wave, c) => [Math.sin(c * 0.13) * 0.7, Math.sin(c * 0.105 + 1.2) * 1.7 + Math.sin(c * 0.27) * 0.5,
  Math.sin(c * 0.085 + 3.4) * 2.6 + Math.sin(c * 0.23 + 1) * 0.7, Math.sin(c * 0.16) * 3.5 + Math.sin(c * 0.41 + 2) * 1.6][wave];
function onRow(d, wave, u) {
  const p = along(d, u); const s = swing(wave, p.c); const slope = (swing(wave, p.c + 0.5) - swing(wave, p.c - 0.5));
  return { x: p.x + p.n[0] * s, z: p.z + p.n[1] * s, face: [p.n[0] - p.t[0] * slope, p.n[1] - p.t[1] * slope] };
}
// The cliff starts north of here. The street from the west gate stays free.
const STREET = 5.3;
const clear = (x, z) => !(z < -88 && x > -74) && z > -106 && !(x > -62 && z < -83) && !(Math.abs(z) < STREET && x > -110);

/**
 * Where every shack stands, one per plot of the contract. Returns { spots: [{ row, x, z, yaw, w, turned }], lanes: [[[x, z], ...], ...] };
 * the lanes are the middle lines of the alleys and of the way along the wall. The old drain house over the black market
 * (`marketEntrance`) and the small yard before its door take the place of the shacks there.
 */
export function slumPlan({ houses, marketEntrance: door }) {
  const taken = (x, z) => door && (Math.hypot(x - door.x, z - door.z) < 5.4 || Math.hypot(x - door.x - Math.sin(door.yaw) * 5, z - door.z - Math.cos(door.yaw) * 5) < 5.2);
  const widths = [...houses].sort((a, b) => a.x - b.x || a.z - b.z).map(({ w }) => THREE.MathUtils.clamp(w * 1.18, 4.7, 5.9));
  const lay = (reach) => {
    const rng = mulberry32(31093); const spots = [];
    ROWS.forEach(({ d, from, to, out, wave, loose }, row) => {
      let u = from + (rng() - 0.5) * 5; let run = 2 + Math.floor(rng() * 4);
      while (u < from + (to - from) * reach) {
        const w = widths[spots.length % widths.length];
        const { x, z, face } = onRow(d + (rng() - 0.5) * (loose ? 5 : 1.1), wave, u + w / 2);
        const side = out ? 1 : -1;
        const turned = !loose && run <= 1 && rng() < 0.55;       // the last house of a run may face the passage instead
        if (clear(x, z) && !taken(x, z) && !(loose && spots.some((s) => Math.hypot(s.x - x, s.z - z) < 7))) spots.push({ row, x, z, w, turned, yaw: (turned ? Math.atan2(face[1], -face[0]) : Math.atan2(face[0] * side, face[1] * side)) + (rng() - 0.5) * (loose ? 1.1 : 0.2) });
        u += w - 0.05;
        run -= 1;
        if (loose) u += 3 + rng() * 8;
        else if (run <= 0) { u += turned || rng() < 0.3 ? LANE + rng() * 3.5 : 0.9 + rng() * 1.9; run = 2 + Math.floor(rng() * 5); } // a passage, now and then a small yard
      }
    });
    return spots;
  };
  let spots = lay(1);
  for (let reach = 0.6; reach < 1.5; reach += 0.01) { spots = lay(reach); if (spots.length >= houses.length) break; }
  spots.length = Math.min(spots.length, houses.length);
  const lanes = [[4, 0, -14, 88], [(ROWS[1].d + ROWS[2].d) / 2, 1, -18, 92], [(ROWS[3].d + ROWS[4].d) / 2, 2, -4, 84]].map(([d, wave, from, to]) => {
    const points = [];
    for (let u = from; u <= to; u += 3.5) { const { x, z } = onRow(d, wave, u); if (clear(x, z)) points.push([x, z]); }
    return points;
  });
  return { spots, lanes };
}

// Rubbish lying about: stones, broken boards, a sack, straw. Not drawn from far away.
function litter(kit) {
  if (!kit.detail) return;
  const { rng } = kit; const at = (r) => [(rng() - 0.5) * r, (rng() - 0.5) * r];
  for (let i = 0; i < 9; i++) { const [x, z] = at(3.4); const s = 0.1 + rng() * 0.2; kit.push('plaster', new THREE.IcosahedronGeometry(s, 0), [x, s * 0.25, z], [rng() * 3, rng() * 3, 0]); }
  for (let i = 0; i < 4; i++) { const [x, z] = at(2.8); kit.box('plank', [0.6 + rng(), 0.04, 0.16], [x, 0.04 + i * 0.012, z], [0, rng() * 3, (rng() - 0.5) * 0.12]); }
  for (let i = 0; i < 14; i++) { const [x, z] = at(1.5); kit.box('rope', [0.4 + rng() * 0.4, 0.015, 0.02], [x + 0.6, 0.02 + rng() * 0.07, z - 0.5], [0, rng() * 3, (rng() - 0.5) * 0.3]); }
  const sack = new THREE.SphereGeometry(0.28, 8, 6); sack.scale(1, 0.75, 0.85); kit.push('canvas', sack, [-0.9, 0.17, 0.6], [0, rng() * 3, 0.1]);
}
// Crooked fence of a kitchen plot at the edge of the slum, 5 m along x.
function fence(kit) {
  const { rng } = kit;
  for (let i = 0; i <= 14; i++) {
    const x = -2.5 + i * 0.357; const post = i % 7 === 0; const h = post ? 1.35 : 0.8 + dice() * 0.35;
    if (!post && (dice() < 0.14 || (!kit.detail && i % 2))) continue;
    kit.box('plank', [post ? 0.12 : 0.15, h, post ? 0.12 : 0.035], [x, h / 2 - 0.05, 0], [0, 0, (dice() - 0.5) * 0.14]);
  }
  for (const y of [0.35, 0.8]) kit.beam([-2.5, y, -0.05], [2.5, y + (dice() - 0.5) * 0.1, -0.05], 0.06, 0.05);
  if (kit.detail) for (let i = 0; i < 12; i++) kit.push('leaf', new THREE.IcosahedronGeometry(0.1 + rng() * 0.12, 0), [-2 + (i % 6) * 0.75, 0.08, -0.8 - Math.floor(i / 6) * 0.7], [rng() * 3, rng() * 3, 0]);
}

/**
 * The way down to the black market: a brick drain house among the shacks. Its floor stands three steps above the yard, so that
 * the stair behind the arch can lead down without a hole in the ground. The iron grating hangs open. Front = +Z.
 */
const PORCH = 0.62;
function drainHouse(kit) {
  const w = 5; const d = 4.6; const h = 4.1; const arch = { w: 2.1, h: 2.55 }; const front = d / 2;
  kit.within(move(0, 0, front - 0.2), () => archPanel(kit, 'brick', w, h, 0.4, [{ w: arch.w, h: PORCH + arch.h }]));
  for (const s of [-1, 1]) { kit.box('brick', [0.35, h, d - 0.4], [s * (w / 2 - 0.175), h / 2, -0.2]); kit.box('brick', [0.7, h + 0.1, 0.62], [s * (w / 2 - 0.2), h / 2, front - 0.1]); }
  kit.box('brick', [w, h, 0.35], [0, h / 2, -front + 0.175]);
  kit.box('stone', [w + 0.3, 0.5, d + 0.2], [0, 0.0, -0.1]);
  // passage: brick cheeks, a stair going down into the dark
  for (const s of [-1, 1]) kit.box('brick', [0.2, 3.3, 2.5], [s * (arch.w / 2 + 0.1), 1.6, front - 1.6]);
  kit.box('brick', [arch.w, 3.4, 0.1], [0, 1.6, front - 2.85]); kit.box('timber', [arch.w + 0.3, 0.1, 2.8], [0, 2.75, front - 1.7], [-0.16, 0, 0]);
  kit.within(move(0, -0.2, front - 2.78), () => { kit.push('soot', new THREE.CircleGeometry(0.75, 12, 0, Math.PI), [0, 1.35, 0.02]); kit.box('soot', [1.5, 1.4, 0.02], [0, 0.65, 0.01]); voussoirs(kit, 0, 1.35, 0.05, 0.72, { thick: 0.24, depth: 0.14, count: 9, jambs: 1.35 }); });
  for (let i = 0; i < 4; i++) { const top = PORCH - i * 0.19; kit.box('stone', [arch.w, 0.7, i ? 0.52 : 0.8], [0, top - 0.35, front - 0.35 - i * 0.56]); }
  for (let i = 0; i < 3; i++) kit.box('stone', [arch.w + 1.1 - i * 0.12, (PORCH * (i + 1)) / 3 + 0.2, 0.36], [0, (PORCH * (i + 1)) / 6 - 0.1, front + 0.92 - i * 0.33]);
  voussoirs(kit, 0, PORCH + arch.h - arch.w / 2, front + 0.02, arch.w / 2 - 0.03, { thick: 0.34, depth: 0.24, count: 11, jambs: arch.h - arch.w / 2 });
  // the grating, swung open, and its rusty rails
  kit.within(move(-arch.w / 2 - 0.02, PORCH, front + 0.14, -1.95 + Math.PI), () => {
    for (let i = 0; i <= 6; i += kit.detail ? 1 : 2) kit.box('iron', [0.05, 2.1, 0.05], [-0.08 - i * 0.29, 1.08, 0]);
    for (const y of [0.12, 0.85, 1.6, 2.1]) kit.box('iron', [1.86, 0.07, 0.07], [-0.94, y, 0]);
  });
  // a lamp in the throat of the stair and one by the door
  kit.lantern(-0.62, PORCH + 1.42, front - 2.35); kit.box('iron', [0.025, 0.9, 0.025], [-0.62, PORCH + 2.2, front - 2.35]);
  kit.lantern(1.75, 2.75, front + 0.62); kit.beam([1.75, 3.2, front], [1.75, 3.2, front + 0.72], 0.05, 0.05, 'iron');
  // torn sacking over half the arch
  const rag = new THREE.PlaneGeometry(0.7, 1.35, 5, 4); const p = rag.attributes.position;
  for (let i = 0; i < p.count; i++) { const low = 0.675 - p.getY(i); p.setZ(i, Math.sin(p.getX(i) * 9) * 0.07 * low); if (low > 1.2) p.setY(i, p.getY(i) + (i % 3) * 0.14); }
  rag.computeVertexNormals(); kit.push('canvas', rag, [0.68, PORCH + arch.h - 0.98, front - 0.12]);
  // night raven on an iron bracket: the sign of the market
  const raven = new THREE.Shape([[-0.62, 0.02], [-0.3, 0.14], [-0.1, 0.3], [0.08, 0.36], [0.2, 0.52], [0.34, 0.55], [0.42, 0.46], [0.62, 0.4], [0.42, 0.36], [0.36, 0.18], [0.2, 0], [0.02, -0.1], [-0.2, -0.1], [-0.34, -0.02], [-0.66, -0.1]].map((q) => new THREE.Vector2(...q)));
  const bird = new THREE.ExtrudeGeometry(raven, { depth: 0.05, bevelEnabled: false }); bird.scale(0.72, 0.72, 1);
  kit.within(move(-1.86, 2.95, front + 0.22), () => {
    kit.push('plank', new THREE.CylinderGeometry(0.56, 0.56, 0.07, kit.detail ? 20 : 10).rotateX(Math.PI / 2), [0, 0.12, 0.03]); kit.push('iron', new THREE.TorusGeometry(0.56, 0.035, 5, kit.detail ? 22 : 10), [0, 0.12, 0.06]);
    kit.push('soot', bird, [0, 0, 0.07]);
  });
  // drain pipe, grating and trickle on the way out
  kit.push('iron', new THREE.CylinderGeometry(0.24, 0.24, 1, 10, 1, true).rotateX(Math.PI / 2), [-1.85, 0.62, front + 0.25]);
  kit.push('soot', new THREE.CircleGeometry(0.23, 10), [-1.85, 0.62, front + 0.4]);
  if (kit.detail) for (let i = 0; i < 6; i++) kit.box('iron', [0.05, 0.05, 0.8], [-2.15 + i * 0.12, 0.05, front + 0.95]);
  kit.barrel(2.3, front + 0.75, 0.95); kit.crate(2.5, 0, front + 1.65, 0.6, 0.4); kit.crate(-2.75, 0, front + 1.15, 0.55, -0.2);
  brazier(kit, -2.9, 0, front + 2.5, { size: 0.9 });
  gableTop(kit, w, d, h, 1.35, 'brick');
}

/** Same shape as createTownHouses(): { models, placements, smoke }, plus the plan. Everything is in zone 'slum'. */
export function createSlumHouses(slum) {
  const rng = mulberry32(31050);
  const pick = (list) => pickWith(rng, list);
  const models = new Map();
  const facts = new Map();   // what a design returned
  const model = (name, draw) => {
    if (!models.has(name)) {
      const seed = 31050 + models.size;
      const make = (detail) => { const kit = createBuilder(seed, { detail }); dice = mulberry32(seed); facts.set(name, draw(kit, seed)); return kit.collect(); };
      models.set(name, { far: make(false), near: make(true) });
    }
    return name;
  };
  const placements = [];
  const smoke = [];
  const doors = [];   // [position, outward direction, house number]
  const tints = () => Object.fromEntries(Object.entries(TINTS).map(([key, colours]) => [key, new THREE.Color(...pick(colours))]));
  const add = (name, matrix, tint = {}, nearDistance = 26) => {
    placements.push({ model: name, matrix, tint, centre: new THREE.Vector3().setFromMatrixPosition(matrix).setY(2), zone: 'slum', nearDistance });
    return matrix;
  };
  const at = (x, y, z, yaw = 0, scale = [1, 1, 1], tilt = [0, 0]) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(tilt[0], yaw, tilt[1], 'YXZ')), new THREE.Vector3(...scale));
  const washing = (kind, variants) => model(`${kind}${Math.floor(rng() * variants)}`, WASHING[kind]);
  const hangAt = (matrix, kind, variants) => add(washing(kind, variants), matrix, { clothwash: new THREE.Color().setScalar(0.8 + rng() * 0.3) }, 22);

  const { spots, lanes } = slumPlan(slum);
  if (slum.marketEntrance) { const { x, z, yaw } = slum.marketEntrance; add(model('drain-house', drainHouse), at(x, -0.06, z, yaw), { brick: new THREE.Color(0.86, 0.84, 0.82) }, 48); }
  const last = [];
  const wreck = mulberry32(31071);
  for (const spot of spots) {
    const { row, x, z, yaw, w } = spot;
    const name = pick(ROWS[row].designs.filter((n) => n !== last[row] || n === 'terrace'));
    last[row] = name;
    const m = rng() < 0.5 ? 1 : -1;
    // One kind of damage per design and side, so that broken roofs add few models.
    const broken = wreck() < BROKEN ? DAMAGE[(Object.keys(DESIGNS).indexOf(name) * 2 + (m > 0 ? 0 : 1)) % DAMAGE.length] : '';
    const id = model(`slum-${name}${m > 0 ? 'a' : 'b'}${broken && '-broken'}`, (kit) => { kit.broken = broken; return DESIGNS[name](kit, m); });
    const { mouth, eave, roofs, pegs } = facts.get(id);
    const lean = () => (rng() - 0.5) * (name === 'terrace' ? 0.012 : 0.04);
    const high = 0.92 + rng() * 0.13;
    const house = add(id, at(x, -0.06, z, yaw, [(w + 0.04) / W, high, DEPTH / D], [lean(), lean()]), tints());
    spot.eave = eave * high;
    for (const [place, out] of models.get(id).near.doors) doors.push([place.clone().applyMatrix4(house), out.clone().transformDirection(house), spots.indexOf(spot)]);
    if (rng() < SMOKING) smoke.push(new THREE.Vector3(...mouth).applyMatrix4(house));

    for (const { y0, z0, y1, z1, wrecked } of roofs) for (const s of [1, -1]) {
      if (z0 && s < 0) continue;                    // a lean-to has one slope
      if (rng() > 0.8 || wrecked?.includes(s)) continue;   // nothing dries on a broken slope
      const pitch = Math.atan2(y0 - y1, (z1 - z0) * s);   // laid on the slope, y pointing up it
      const spotOn = new THREE.Matrix4().makeRotationY(z1 * s > 0 ? 0 : Math.PI);
      const local = new THREE.Matrix4().makeTranslation((rng() - 0.5) * 0.7, (y0 + y1) / 2 + 0.17, ((z0 + z1) / 2) * s)
        .multiply(spotOn).multiply(new THREE.Matrix4().makeRotationX(-Math.PI / 2 + Math.abs(Math.atan(Math.tan(pitch)))));
      hangAt(house.clone().multiply(local), 'roof', 5);
    }
    for (const [side, px, py] of pegs) {
      if (rng() > 0.85) continue;
      const out = side === 'rail' ? D / 2 + 0.38 : D / 2 + 0.24;
      const local = new THREE.Matrix4().makeRotationY(side === 'back' ? Math.PI : 0).multiply(new THREE.Matrix4().makeTranslation(px, py, out));
      hangAt(house.clone().multiply(local), 'peg', 6);
    }
  }

  // Nearest house of one row, if there is one within `reach`.
  const nearest = (row, x, z, reach) => {
    let best = null; let least = reach;
    for (const s of spots) { const gap = s.row === row ? Math.hypot(s.x - x, s.z - z) : Infinity; if (gap < least) { least = gap; best = s; } }
    return best;
  };
  const across = (d, wave, u) => { const { x, z, face } = onRow(d, wave, u); return { x, z, yaw: Math.atan2(face[0], face[1]) }; };   // local +z points away from the wall

  // Alleys: lines from house to house at the height of the lower eaves, setts and puddles, and things left lying about.
  for (const [a, b] of [[1, 2], [3, 4]]) {
    const d = (ROWS[a].d + ROWS[b].d) / 2; const { wave } = ROWS[a]; const [from, to] = [Math.min(ROWS[a].from, ROWS[b].from) - 4, Math.max(ROWS[a].to, ROWS[b].to) + 14];
    const both = (p) => { const one = nearest(a, p.x, p.z, 4.5); const two = nearest(b, p.x, p.z, 4.5); return one && two ? [one, two] : null; };
    for (let u = from; u < to; u += 2.6 + rng() * 2.2) {
      const p = across(d, wave, u); const pair = both(p);
      if (!pair) continue;
      const y = Math.max(2.95, Math.min(pair[0].eave, pair[1].eave) - 0.2 - rng() * 0.25);
      hangAt(at(p.x, y, p.z, p.yaw + Math.PI / 2 + (rng() - 0.5) * 0.3, [(ALLEY + 0.1) / LINE, 1, 1]), 'line', 5);
    }
    for (let u = from; u < to; u += 4.8) {
      const p = across(d, wave, u);
      if (!nearest(a, p.x, p.z, 5) && !nearest(b, p.x, p.z, 5)) continue;
      add(model(`alley${Math.floor(rng() * 3)}`, alleyFloor), at(p.x, 0.0, p.z, p.yaw + Math.PI / 2 + (rng() < 0.5 ? 0 : Math.PI)), { stone: new THREE.Color(0.6, 0.58, 0.54), glass: new THREE.Color(1.5, 1.3, 1.05) }, 45);
    }
    for (let u = from + 6; u < to; u += 11 + rng() * 5) {
      const p = across(d + (rng() < 0.5 ? -1 : 1) * 0.75, wave, u);
      if (!both(p)) continue;
      const kind = pick(['handcart', 'washtub']);
      add(model(kind, CLUTTER[kind]), at(p.x, 0, p.z, p.yaw + Math.PI / 2 + (rng() < 0.5 ? 0 : Math.PI)), {}, 22);
    }
  }

  const openYards = new Map();   // they join `models` last: its size is the seed of the next model
  // Yards behind the rows that stand back to back, wherever both sides are built.
  for (const [a, b] of [[0, 1], [2, 3]]) for (const spot of spots) {
    if (spot.row !== b || spot.turned) continue;
    const back = [-Math.sin(spot.yaw), -Math.cos(spot.yaw)];
    const other = spots.filter((s) => s.row === a && !s.turned).map((s) => ({ s, side: Math.abs((s.x - spot.x) * back[1] - (s.z - spot.z) * back[0]), depth: (s.x - spot.x) * back[0] + (s.z - spot.z) * back[1] }))
      .filter(({ side, depth }) => side < 3.4 && depth > 6 && depth < 14).sort((p, q) => p.side - q.side)[0];
    if (!other) continue;
    const gap = other.depth - DEPTH;
    if (gap < 2.8) continue;
    const reach = Math.min(gap, 6.2); const middle = DEPTH / 2 + reach / 2;
    add(model(`yard${Math.floor(rng() * 4)}`, yard), at(spot.x + back[0] * middle, -0.02, spot.z + back[1] * middle, spot.yaw + (rng() < 0.5 ? 0 : Math.PI), [spot.w / YARD, 1, reach / 5]), tints(), 24);
  }

  // Round the `slum-alley` landmark one can walk through the yards, on the side of the town, from the passage south of them;
  // through those of OPEN_YARDS on both sides.
  const names = [...models.keys()];
  for (const place of placements) {
    const e = place.matrix.elements;
    if (!/^yard\d$/.test(place.model)) continue;
    const both = OPEN_YARDS.some(([x, z]) => Math.hypot(e[12] - x, e[14] - z) < 1);
    if (!both && Math.hypot(e[12] - slum.center[0], e[14] - slum.center[1]) > YARD_WALK) continue;
    const seed = 31050 + names.indexOf(place.model); const open = both ? 2 : e[8] > 0 ? 1 : -1;   // the seed model() gave it: the same yard, but open
    place.model += both ? '-open' : open > 0 ? '-open-a' : '-open-b';
    const make = (detail) => { const kit = createBuilder(seed, { detail }); dice = mulberry32(seed); yard(kit, seed, open); return kit.collect(); };
    if (!openYards.has(place.model)) openYards.set(place.model, { far: make(false), near: make(true) });
  }

  // Kitchen plots behind the outermost houses, and rubbish everywhere people walk.
  for (const spot of spots) {
    if (spot.row >= 4 && rng() < 0.7) {
      const reach = DEPTH / 2 + 2 + rng() * 1.2; const side = spot.row === 5 && rng() < 0.4 ? 1 : -1;
      add(model(`fence${Math.floor(rng() * 3)}`, fence), at(spot.x + Math.sin(spot.yaw) * reach * side, -0.04, spot.z + Math.cos(spot.yaw) * reach * side, spot.yaw + (side < 0 ? Math.PI : 0) + (rng() - 0.5) * 0.3), tints(), 30);
    }
    if (rng() < 0.55) {
      const reach = DEPTH / 2 + 0.9 + rng() * 0.5; const slip = (rng() - 0.5) * spot.w;
      add(model(`litter${Math.floor(rng() * 4)}`, litter), at(spot.x + Math.sin(spot.yaw) * reach + Math.cos(spot.yaw) * slip, 0.0, spot.z + Math.cos(spot.yaw) * reach - Math.sin(spot.yaw) * slip, rng() * 6.3, [0.7, 1, 0.7]), { ...tints(), plaster: ROCK }, 24);
    }
  }
  for (const [name, drawn] of openYards) models.set(name, drawn);
  add(model('boards', boards), at(BOARDED.x, 0, BOARDED.z, BOARDED.yaw), {}, 24);
  const entrance = slum.marketEntrance;
  return { models, placements, smoke, doors, plan: { spots: entrance ? [...spots, entrance] : spots, lanes } };
}
