/**
 * Rooms behind the ordinary doors of Floor 31: the inn, the smithy, the store, homes, slum houses, the
 * barracks and the fighters' rooms of the arena.
 * There are no pictures of these insides; they follow the materials and timber work of the fronts. interiors.js builds and lights them.
 * Room space: metres, floor at y = 0, the door in the +z wall. `variant` (the house number) picks the layout, side and colours.
 */
import * as THREE from 'three';
import { mulberry32 } from '../assets/architecture/building-kit.js';
import { chest, move, weaponRack } from '../assets/architecture/stonework.js';
import { drawBoard, startBoard } from './notice-board.js';
import { startGuests } from './inn-guests.js';
import { DOORWAY, STOOL, TABLES } from '../quests/seats.js';

const between = (v, a, b) => Math.min(b, Math.max(a, v));

// ---------- shell ----------

// Draw on the inner face of one wall: x along the wall, y up, +z into the room. Has the calls that casement() needs.
export function inside(kit, { w, d }, side, draw) {
  const place = { back: move(0, 0, -d / 2, 0), front: move(0, 0, d / 2, Math.PI), left: move(-w / 2, 0, 0, Math.PI / 2), right: move(w / 2, 0, 0, -Math.PI / 2) }[side];
  const length = side === 'back' || side === 'front' ? w : d;
  kit.within(place, () => draw({
    box: (material, size, x, y, z, roll = 0) => kit.box(material, size, [x, y, z], [0, 0, roll]),
    pane: (material, wide, high, x, y, z) => kit.push(material, new THREE.PlaneGeometry(wide, high), [x, y, z]),
    door() {},
  }, length));
}

/** `holes`: { front, back } openings right through a wall, { x, w, y0, y1 }; with one in front the room hangs its own door there. */
export function shell(kit, room, { wall = 'plaster', frame = true, floor = 'plank', beams = 1.5, doorX = 0, holes = {} } = {}) {
  const { w, d, h } = room;
  if (floor === 'plank') { const n = Math.round(w / 0.32); for (let i = 0; i < n; i++) kit.box('plank', [w / n - 0.012, 0.08, d], [-w / 2 + ((i + 0.5) * w) / n, -0.04 - kit.rng() * 0.006, 0]); kit.box('soot', [w, 0.04, d], [0, -0.09, 0]); }
  else kit.box(floor, [w, 0.1, d], [0, -0.05, 0]);
  for (const s of [-1, 1]) {
    const hole = s < 0 ? holes.back : holes.front; const z = s * (d / 2 + 0.15); const long = w + 0.6;
    if (!hole) kit.box(wall, [long, h, 0.3], [0, h / 2, z]);
    else {
      const from = hole.x - hole.w / 2; const to = hole.x + hole.w / 2;
      for (const [a, b] of [[-long / 2, from], [to, long / 2]]) kit.box(wall, [b - a, h, 0.3], [(a + b) / 2, h / 2, z]);
      for (const [a, b] of [[0, hole.y0], [hole.y1, h]]) if (b > a) kit.box(wall, [hole.w, b - a, 0.3], [hole.x, (a + b) / 2, z]);
    }
    kit.box(wall, [0.3, h, d], [s * (w / 2 + 0.15), h / 2, 0]);
  }
  kit.box('plank', [w + 0.4, 0.08, d + 0.4], [0, h + 0.04, 0]);
  for (let z = -d / 2 + beams / 2; z < d / 2; z += beams) kit.box('timber', [w, 0.24, 0.2], [0, h - 0.12, z]);
  if (frame) kit.box('timber', [0.24, 0.28, d], [0, h - 0.36, 0]);
  for (const side of ['back', 'front', 'left', 'right']) inside(kit, room, side, (on, length) => {
    const gap = side === 'front' ? holes.front : null;   // no skirting across a doorway; seen from inside, x runs the other way
    for (const [a, b] of gap ? [[-length / 2, -gap.x - gap.w / 2], [-gap.x + gap.w / 2, length / 2]] : [[-length / 2, length / 2]]) on.box('timber', [b - a, 0.18, 0.06], (a + b) / 2, 0.09, 0.03);
    if (!frame) return;
    on.box('timber', [length, 0.22, 0.12], 0, h - 0.11, 0.06);
    const n = Math.max(2, Math.round(length / 2.4)); for (let i = 0; i <= n; i++) {
      const x = between(-length / 2 + (i * length) / n, -length / 2 + 0.1, length / 2 - 0.1); const way = side !== 'front' ? null : gap ? { x: -gap.x, half: gap.w / 2 + 0.25, top: gap.y1 + 0.2 } : { x: -doorX, half: 0.92, top: 2.42 };
      const low = way && Math.abs(x - way.x) < way.half ? way.top : 0; if (low < h) on.box('timber', [0.2, h - low, 0.12], x, (h + low) / 2, 0.06);   // no post before a door, only over it
    }
  });
  if (!holes.front) inside(kit, room, 'front', (on) => { // the way out; the wall is seen from inside, so x runs the other way
    const x = -doorX;
    on.box('soot', [1.3, 2.15, 0.05], x, 1.08, 0.035);   // dark behind the gaps between the boards
    for (let i = 0; i < 5; i++) on.box('plank', [0.235, 2.15, 0.07], x + (i - 2) * 0.245, 1.08, 0.1);
    for (const s of [-1, 1]) on.box('timber', [0.18, 2.3, 0.2], x + s * 0.72, 1.15, 0.1);
    on.box('timber', [1.7, 0.22, 0.22], x, 2.32, 0.11);
    for (const y of [0.45, 1.7]) on.box('iron', [1.0, 0.07, 0.02], x, y, 0.145);
    on.box('iron', [0.05, 0.2, 0.06], x + 0.46, 1.1, 0.16);
  });
}

// ---------- furniture ----------

const lathe = (kit, material, points, at, n = 12) => kit.push(material, new THREE.LatheGeometry(points.map((p) => new THREE.Vector2(...p)), n), at);

/** Cloth from one swatch (0 to 15): at(u, v) -> [x, y, z]. */
export function drape(kit, swatch, at, nu = 8, nv = 8) {
  const position = []; const uv = []; const index = [];
  for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) { const [u, v] = [i / nu, j / nv]; position.push(...at(u, v)); uv.push(((swatch % 4) + 0.1 + u * 0.8) / 4, 1 - (Math.floor(swatch / 4) + 0.1 + v * 0.8) / 4); }
  for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) { const a = i * (nv + 1) + j; const b = a + nv + 1; index.push(a, a + 1, b, b, a + 1, b + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(index); g.computeVertexNormals();
  kit.push('cloth', g);
}
export const rug = (kit, swatch, x, z, w, l) => drape(kit, swatch, (u, v) => [x + (u - 0.5) * w, 0.012 + Math.sin(u * 9 + v * 5) * 0.004, z + (v - 0.5) * l], 6, 6);

export function table(kit, w, l, h = 0.76) {
  const n = Math.max(2, Math.round(w / 0.24)); for (let i = 0; i < n; i++) kit.box('crate', [w / n - 0.01, 0.06, l], [-w / 2 + ((i + 0.5) * w) / n, h - 0.03, 0]);
  for (const x of [-1, 1]) for (const z of [-1, 1]) kit.box('timber', [0.1, h - 0.06, 0.1], [x * (w / 2 - 0.1), (h - 0.06) / 2, z * (l / 2 - 0.12)]);
  for (const x of [-1, 1]) kit.box('timber', [0.06, 0.1, l - 0.24], [x * (w / 2 - 0.1), h - 0.14, 0]);
}
function bench(kit, l) { kit.box('crate', [0.3, 0.05, l], [0, 0.45, 0]); for (const z of [-1, 1]) kit.box('timber', [0.26, 0.43, 0.07], [0, 0.215, z * (l / 2 - 0.18)]); kit.box('timber', [0.05, 0.07, l - 0.4], [0, 0.2, 0]); }
export function stool(kit, x, z, high = 0.485, rung = 0) {
  kit.push('crate', new THREE.CylinderGeometry(0.18, 0.17, 0.05, 12), [x, high - 0.025, z]); for (let i = 0; i < 3; i++) { const a = i * 2.094 + x; kit.beam([x + Math.cos(a) * 0.1, high - 0.045, z + Math.sin(a) * 0.1], [x + Math.cos(a) * 0.18, 0, z + Math.sin(a) * 0.18], 0.04, 0.04); }
  if (rung) kit.push('iron', new THREE.TorusGeometry(0.17, 0.012, 5, 18).rotateX(Math.PI / 2), [x, rung - 0.015, z]);
}
export function candle(kit, x, y, z) { kit.push('brass', new THREE.CylinderGeometry(0.07, 0.08, 0.02, 10), [x, y + 0.01, z]); kit.push('canvas', new THREE.CylinderGeometry(0.022, 0.026, 0.15, 7), [x, y + 0.09, z]); kit.push('flame', new THREE.ConeGeometry(0.02, 0.08, 6), [x, y + 0.2, z]); }
export function mug(kit, x, y, z) { lathe(kit, 'barrel', [[0, 0], [0.05, 0], [0.055, 0.06], [0.05, 0.13], [0.04, 0.12], [0, 0.11]], [x, y, z], 9); kit.push('iron', new THREE.TorusGeometry(0.035, 0.008, 4, 8), [x + 0.065, y + 0.065, z]); }
function plate(kit, x, y, z) { lathe(kit, 'crate', [[0, 0.005], [0.07, 0.005], [0.12, 0.03], [0.125, 0.025], [0.07, 0]], [x, y, z], 12); if (kit.rng() < 0.7) { const g = new THREE.SphereGeometry(0.07, 8, 5); g.scale(1.25, 0.7, 0.8); kit.push('canvas', g, [x, y + 0.045, z], [0, kit.rng() * 3, 0]); } }
function pot(kit, x, y, z, size = 1) { lathe(kit, 'iron', [[0, 0], [0.11, 0.01], [0.17, 0.1], [0.16, 0.2], [0.12, 0.25], [0.14, 0.28], [0.12, 0.27], [0, 0.22]].map(([r, h]) => [r * size, h * size]), [x, y, z], 12); }
function sack(kit, x, y, z, size = 0.4) { lathe(kit, 'canvas', [[0, 0], [0.8, 0.02], [1, 0.4], [0.85, 0.95], [0.3, 1.3], [0.22, 1.42], [0.4, 1.62], [0, 1.6]].map(([a, b]) => [a * size, b * size]), [x, y, z], 9); }
export function books(kit, x0, x1, y, z) { for (let x = x0; x < x1 - 0.05;) { const t = 0.035 + kit.rng() * 0.035; const h = 0.2 + kit.rng() * 0.1; kit.box(['plank', 'timber', 'canvas', 'barrel'][Math.floor(kit.rng() * 4)], [t, h, 0.17], [x + t / 2, y + h / 2, z], [0, 0, kit.rng() < 0.12 ? 0.18 : 0]); x += t + 0.006; } }
function basket(kit, x, z, fill = 'plaster') { lathe(kit, 'rope', [[0, 0], [0.18, 0], [0.24, 0.24], [0.22, 0.24], [0, 0.18]], [x, 0, z], 12); for (let i = 0; i < 7; i++) kit.push(fill, new THREE.IcosahedronGeometry(0.07, 0), [x + (kit.rng() - 0.5) * 0.24, 0.21, z + (kit.rng() - 0.5) * 0.24]); }

/** Shelves on a wall frame, centred at x: `fill(x0, x1, y, z)` stocks each board. */
function shelves(kit, on, x, w, heights, fill, depth = 0.28) {
  for (const s of [-1, 1]) on.box('timber', [0.07, heights.at(-1) - heights[0] + 0.45, depth], x + (s * w) / 2, (heights[0] + heights.at(-1)) / 2 + 0.12, depth / 2);
  for (const y of heights) { on.box('plank', [w, 0.04, depth], x, y, depth / 2); fill(x - w / 2 + 0.08, x + w / 2 - 0.08, y + 0.02, depth / 2); }
}
const jars = (kit) => (x0, x1, y, z) => { for (let x = x0 + 0.06; x < x1; x += 0.17 + kit.rng() * 0.1) { if (kit.rng() < 0.65) kit.bottle(x, y, z, 0.8 + kit.rng() * 0.45, Math.floor(kit.rng() * 5)); else lathe(kit, 'barrel', [[0, 0], [0.06, 0], [0.075, 0.08], [0.05, 0.16], [0.055, 0.18], [0, 0.18]], [x, y, z], 9); } };

/** Bed along z, head at -z. */
export function bed(kit, swatch, w = 1.05, l = 2) {
  for (const [z, h] of [[-l / 2, 1.0], [l / 2, 0.62]]) { for (const s of [-1, 1]) kit.box('timber', [0.09, h, 0.09], [(s * w) / 2, h / 2, z]); kit.box('crate', [w - 0.06, h * 0.5, 0.05], [0, h * 0.66, z]); }
  for (const s of [-1, 1]) kit.box('timber', [0.06, 0.2, l], [(s * w) / 2, 0.34, 0]);
  kit.box('canvas', [w - 0.08, 0.2, l - 0.1], [0, 0.45, 0]); const pillow = new THREE.SphereGeometry(0.2, 10, 6); pillow.scale(1.6, 0.5, 0.9); kit.push('canvas', pillow, [0, 0.6, -l / 2 + 0.3]);
  drape(kit, swatch, (u, v) => { const x = (u - 0.5) * (w + 0.5); const over = Math.max(0, Math.abs(x) - w / 2); return [Math.sign(x) * Math.min(Math.abs(x), w / 2 + 0.05), 0.585 - over + Math.sin(v * 11 + u * 4) * 0.012, -l / 2 + 0.55 + v * (l - 0.6)]; }, 12, 8);
}

/** Open fireplace on a wall frame; the light belongs to the room. */
function hearth(kit, on, x, h, { w = 1.7, brick = false } = {}) {
  const stone = brick ? 'brick' : 'stone';
  for (const s of [-1, 1]) on.box(stone, [0.36, 1.25, 0.62], x + s * (w / 2 - 0.18), 0.62, 0.31);
  on.box(stone, [w + 0.1, 0.34, 0.66], x, 1.4, 0.33); on.box('timber', [w + 0.4, 0.1, 0.78], x, 1.62, 0.39); on.box(stone, [w * 0.72, h - 1.6, 0.42], x, 1.6 + (h - 1.6) / 2, 0.21);
  on.box('soot', [w - 0.6, 1.25, 0.05], x, 0.62, 0.04); on.box('stone', [w + 0.5, 0.07, 1.15], x, 0.035, 0.57);
  for (let i = 0; i < 5; i++) kit.push('timber', new THREE.CylinderGeometry(0.05, 0.06, 0.6, 7).rotateZ(Math.PI / 2), [x + (kit.rng() - 0.5) * 0.12, 0.13 + (i > 2 ? 0.1 : 0), 0.22 + (i % 3) * 0.13], [0, (kit.rng() - 0.5) * 0.7, 0]);
  for (let i = 0; i < 7; i++) kit.push('ember', new THREE.IcosahedronGeometry(0.06, 0), [x + (kit.rng() - 0.5) * 0.45, 0.12 + kit.rng() * 0.07, 0.2 + kit.rng() * 0.25]);
  for (const [dx, s] of [[0, 1], [0.14, 0.7], [-0.15, 0.75], [0.05, 0.85]]) lathe(kit, 'flame', [[0, 0], [0.08, 0.05], [0.1, 0.13], [0.05, 0.3], [0, 0.46]].map(([r, y]) => [r * s, y * s]), [x + dx, 0.18, 0.3 + dx * 0.4], 7);
  kit.beam([x, 1.2, 0.32], [x, 0.78, 0.32], 0.02, 0.02, 'iron'); pot(kit, x, 0.55, 0.32, 0.95);
}
function window(kit, on, x, y = 1.65, w = 1, h = 1.1) { kit.casement(on, x, y, w, h, 2, 3, 'daylight'); on.box('timber', [w + 0.5, 0.06, 0.3], x, y - h / 2 - 0.12, 0.15); }
export function pegs(kit, on, x, swatches) {
  on.box('timber', [swatches.length * 0.36 + 0.2, 0.1, 0.05], x, 1.78, 0.09);
  swatches.forEach((s, i) => { const px = x + (i - (swatches.length - 1) / 2) * 0.36; on.box('timber', [0.03, 0.03, 0.12], px, 1.77, 0.15); drape(kit, s, (u, v) => [px + (u - 0.5) * (0.16 + v * 0.24), 1.76 - v * 0.95, 0.17 + Math.sin(u * 12 + i) * 0.045 * v], 8, 5); });
}
function lamp(kit, x, z, h, drop = 0.75) { kit.beam([x, h - 0.2, z], [x, h - drop + 0.2, z], 0.02, 0.02, 'iron'); kit.lantern(x, h - drop - 0.2, z); }
function ladder(kit, x, z, h) { for (const s of [-1, 1]) kit.beam([x + s * 0.22, 0, z], [x + s * 0.22, h, z - 0.7], 0.06, 0.06); for (let i = 1; i < 9; i++) { const t = i / 9; kit.beam([x - 0.24, h * t, z - 0.7 * t], [x + 0.24, h * t, z - 0.7 * t], 0.04, 0.04); } kit.box('soot', [0.95, 0.03, 0.95], [x, h - 0.005, z - 0.75]); }

// ---------- rooms ----------

const INN = { w: 10.4, d: 9, h: 3.5 };
function drawInn(kit) {
  const { w, d, h } = INN; shell(kit, INN, { holes: { front: DOORWAY } });
  // the front door hangs in inn-guests.js; its frame, the step before it and a piece of the wall outside
  for (const z of [d / 2 - 0.06, d / 2 + 0.34]) { for (const s of [-1, 1]) kit.box('timber', [0.18, 2.3, 0.14], [s * (DOORWAY.w / 2 + 0.08), 1.15, z]); kit.box('timber', [DOORWAY.w + 0.5, 0.2, 0.16], [0, 2.25, z]); }
  kit.box('stone', [5, 0.1, 3.4], [0, -0.05, d / 2 + 1.9]);
  // bar on the left
  kit.within(move(-w / 2 + 1.7, 0, -1.2), () => {
    for (let i = 0; i < 13; i++) kit.box('plank', [0.07, 0.98, 0.33], [0.3, 0.5, -2.05 + i * 0.342]); kit.box('crate', [0.72, 0.08, 4.7], [0.08, 1.03, 0]); kit.box('timber', [0.07, 0.1, 4.6], [0.36, 0.12, 0]);
    for (const z of [-1.7, -1.35, 0.5, 1.5]) mug(kit, 0.1 + kit.rng() * 0.15, 1.07, z); candle(kit, 0, 1.07, 0.95); for (const z of [-0.6, -0.45, -0.3]) kit.bottle(0.05, 1.07, z, 1.1, Math.round(z * -5) % 5);
    for (const z of [-1.6, -0.5, 0.7, 1.7]) stool(kit, 0.85, z, STOOL.high, STOOL.rung);   // the bar is 1.07 m high
  });
  inside(kit, INN, 'left', (on) => {
    shelves(kit, on, 1.2, 2.9, [1.45, 1.9, 2.35], jars(kit));
    for (const x of [-1.05, -0.2]) { kit.box('timber', [0.75, 0.3, 0.1], [x + 0.0, 0.2, 0.2]); kit.push('barrel', new THREE.CylinderGeometry(0.36, 0.36, 0.72, 14).rotateX(Math.PI / 2), [x, 0.7, 0.42]); for (const z of [0.16, 0.42, 0.68]) kit.push('iron', new THREE.CylinderGeometry(0.37, 0.37, 0.05, 14, 1, true).rotateX(Math.PI / 2), [x, 0.7, z]); kit.box('brass', [0.05, 0.12, 0.12], [x, 0.52, 0.83]); }
    window(kit, on, -3, 1.75);
  });
  inside(kit, INN, 'back', (on) => {
    hearth(kit, on, 1.2, h, { w: 2.2 }); window(kit, on, -1.6, 1.75, 1.1, 1.2); window(kit, on, 3.6, 1.75, 1.1, 1.2);
    for (const [x, k] of [[0.8, 0], [1.6, 1]]) kit.within(move(x, 2.35, 0.48), () => { kit.push('plank', new THREE.CylinderGeometry(0.24, 0.24, 0.05, 16).rotateX(Math.PI / 2), [0, 0, 0]); kit.push(k ? 'brass' : 'steel', new THREE.TorusGeometry(0.22, 0.02, 5, 18), [0, 0, 0.03]); });
  });
  // stairs to the guest rooms, right wall
  const n = 13; for (let i = 0; i < n; i++) kit.box('plank', [1.15, 0.06, 0.34], [w / 2 - 0.62, ((i + 1) * h) / n - 0.03, 2.6 - i * 0.3]);
  kit.beam([w / 2 - 1.2, 0.0, 2.85], [w / 2 - 1.2, h - 0.1, 2.85 - n * 0.3], 0.07, 0.3); for (let i = 0; i < n; i += 2) kit.box('timber', [0.06, 0.95, 0.06], [w / 2 - 1.2, ((i + 1) * h) / n + 0.45, 2.6 - i * 0.3]); kit.beam([w / 2 - 1.2, 1.2, 2.7], [w / 2 - 1.2, h - 0.15, 0.55], 0.08, 0.08);
  kit.box('soot', [1.2, 0.03, 2], [w / 2 - 0.62, h - 0.01, -0.5]);
  for (const { x, z, long: l, turn } of TABLES) kit.within(move(x, 0, z, turn), () => {
    table(kit, 0.95, l); for (const s of [-1, 1]) kit.within(move(s * 0.78, 0, 0), () => bench(kit, l - 0.1));
    candle(kit, 0, 0.76, 0); for (const s of [-1, 1]) for (const e of [-0.5, 0.45]) { plate(kit, s * 0.24, 0.76, e); if (kit.rng() < 0.75) mug(kit, s * 0.3, 0.76, e + 0.2); }
  });
  rug(kit, 9, 0, 3, 1.6, 2.2);
  drawBoard(kit);
  inside(kit, INN, 'front', (on) => { window(kit, on, 3, 1.75, 1.2, 1.2); window(kit, on, -3, 1.75, 1.2, 1.2); pegs(kit, on, 1.5, [4, 11]); });
  lamp(kit, 0.6, 0.4, h); lamp(kit, -2.6, -1.2, h); kit.barrel(-4.6, 2.6, 1); kit.barrel(-4.7, 3.5, 0.9); kit.crate(-3.8, 0, 3.8, 0.6, 0.2);
}

const SMITHY = { w: 9, d: 7.8, h: 3.9 };
function drawSmithy(kit) {
  const { h } = SMITHY; shell(kit, SMITHY, { wall: 'stone', frame: false, floor: 'stone' });
  inside(kit, SMITHY, 'back', (on) => { // forge with a hood
    on.box('stone', [2.6, 0.85, 1.3], -0.8, 0.42, 0.65); on.box('soot', [1.9, 0.06, 0.85], -0.8, 0.87, 0.66);
    for (let i = 0; i < 26; i++) kit.push(i % 3 ? 'ember' : 'soot', new THREE.IcosahedronGeometry(0.06 + kit.rng() * 0.04, 0), [-0.8 + (kit.rng() - 0.5) * 1.2, 0.92, 0.66 + (kit.rng() - 0.5) * 0.55], [kit.rng() * 3, 0, 0]);
    for (const dx of [-0.25, 0.05, 0.3]) lathe(kit, 'flame', [[0, 0], [0.09, 0.05], [0.1, 0.14], [0.04, 0.3], [0, 0.42]], [-0.8 + dx, 0.92, 0.66], 7);
    kit.push('stone', new THREE.CylinderGeometry(0.42, 1.55, 1.5, 4, 1, true).rotateY(Math.PI / 4), [-0.8, 2.75, 0.5]); on.box('stone', [0.72, h - 3.3, 0.72], -0.8, 3.3 + (h - 3.3) / 2, 0.45); for (const s of [-1, 1]) on.box('iron', [0.07, 1.2, 0.07], -0.8 + s * 1.15, 1.45, 1.2);
    kit.within(move(1.35, 0.85, 0.75, Math.PI / 2), () => { kit.box('plank', [0.6, 0.06, 1.1], [0, 0.28, 0], [0.14, 0, 0]); kit.box('plank', [0.6, 0.06, 1.1], [0, -0.05, 0]); kit.box('barrel', [0.5, 0.26, 0.9], [0, 0.11, 0.02]); kit.box('timber', [0.06, 0.06, 0.6], [0, 0.4, 0.75], [0.14, 0, 0]); for (const z of [-0.4, 0.4]) kit.box('timber', [0.5, 0.8, 0.08], [0, -0.45, z]); });
    window(kit, on, 3, 2.1, 1, 1.2);
    on.box('timber', [2, 0.1, 0.06], -3.3, 2, 0.05); for (let i = 0; i < 7; i++) { on.box('timber', [0.035, 0.5, 0.035], -4.1 + i * 0.27, 1.7, 0.1); on.box('iron', [i % 2 ? 0.16 : 0.09, 0.1, 0.09], -4.1 + i * 0.27, 1.44, 0.1); }
  });
  // anvil on its stump, quench tub
  kit.within(move(-0.5, 0, -0.9, 0.35), () => { kit.push('barrel', new THREE.CylinderGeometry(0.3, 0.33, 0.52, 12), [0, 0.26, 0]); kit.box('iron', [0.42, 0.1, 0.28], [0, 0.57, 0]); kit.box('iron', [0.24, 0.16, 0.18], [0, 0.69, 0]); kit.box('steel', [0.62, 0.13, 0.22], [0, 0.83, 0]); kit.push('steel', new THREE.ConeGeometry(0.09, 0.34, 9).rotateZ(Math.PI / 2), [-0.46, 0.84, 0]); kit.box('ember', [0.5, 0.02, 0.05], [0.1, 0.91, 0.02]); kit.box('timber', [0.04, 0.04, 0.4], [0.2, 0.93, 0.25]); kit.box('iron', [0.16, 0.09, 0.09], [0.2, 0.95, 0.06]); });
  kit.barrel(1.1, -1.5, 0.95); kit.push('glass', new THREE.CircleGeometry(0.27, 14).rotateX(-Math.PI / 2), [1.1, 0.83, -1.5]);
  inside(kit, SMITHY, 'left', (on) => {
    kit.within(move(0.3, 0, 0.55, Math.PI / 2), () => table(kit, 0.9, 3.4, 0.86)); for (let i = 0; i < 6; i++) { kit.box('steel', [0.06, 0.015, 0.8], [-1 + i * 0.42, 0.88, 0.55], [0, 0.15 * (i % 3), 0]); kit.box('timber', [0.05, 0.04, 0.17], [-1 + i * 0.42, 0.89, 0.98], [0, 0.15 * (i % 3), 0]); }
    on.box('timber', [3.2, 0.1, 0.06], 0.3, 2.35, 0.05); for (let i = 0; i < 5; i++) { const x = -0.9 + i * 0.6; on.box('steel', [0.07, 0.95, 0.02], x, 1.8, 0.09); on.box('iron', [0.3, 0.05, 0.05], x, 2.27, 0.1); }
  });
  inside(kit, SMITHY, 'right', () => { for (const x of [-2.1, 0]) kit.within(move(x, 0, 0.5), () => weaponRack(kit, x ? 'swords' : 'poles', 1.8)); kit.within(move(2.2, 0, 0.6), () => chest(kit)); });
  inside(kit, SMITHY, 'front', (on) => { window(kit, on, 2.9, 1.9, 1.2, 1.2); window(kit, on, -2.9, 1.9, 1.2, 1.2); });
  for (const [x, z, s, a] of [[3.6, 2.9, 0.8, 0.1], [2.75, 3.2, 0.6, 0.4]]) { kit.crate(x, 0, z, s, a); for (let i = 0; i < 6; i++) kit.box(i % 2 ? 'iron' : 'steel', [0.3, 0.06, 0.1], [x + (kit.rng() - 0.5) * 0.3, s + 0.03 + (i > 3 ? 0.06 : 0), z + (kit.rng() - 0.5) * 0.3], [0, kit.rng() * 3, 0]); }
  kit.within(move(1.9, 0, 0.6, 0.5), () => { kit.push('plaster', new THREE.CylinderGeometry(0.36, 0.36, 0.11, 20).rotateZ(Math.PI / 2), [0, 0.62, 0]); for (const s of [-1, 1]) { kit.beam([s * 0.17, 0.62, 0], [s * 0.2, 0, 0.35], 0.07, 0.07); kit.beam([s * 0.17, 0.62, 0], [s * 0.2, 0, -0.35], 0.07, 0.07); } kit.box('iron', [0.5, 0.04, 0.04], [0, 0.62, 0]); });
  lamp(kit, 0, 1.4, h, 0.9);
}

const STORE = { w: 8.4, d: 7.2, h: 3.3 };
function drawStore(kit) {
  const { h } = STORE; shell(kit, STORE);
  kit.within(move(0.7, 0, -1), () => { // counter with the twin scales
    for (let i = 0; i < 15; i++) kit.box('plank', [0.33, 0.95, 0.07], [-2.35 + i * 0.336, 0.48, 0.3]); kit.box('crate', [5.2, 0.08, 0.78], [0, 1, 0]); kit.box('timber', [5.1, 0.1, 0.05], [0, 0.1, 0.35]);
    kit.within(move(0.2, 1.04, 0), () => { lathe(kit, 'brass', [[0, 0], [0.16, 0], [0.13, 0.04], [0.03, 0.07], [0.025, 0.55], [0.05, 0.58], [0, 0.62]], [0, 0, 0]); kit.beam([-0.36, 0.55, 0], [0.36, 0.5, 0], 0.025, 0.025, 'brass'); for (const [x, y] of [[-0.36, 0.27], [0.36, 0.22]]) { for (const a of [0, 2.1, 4.2]) kit.beam([x, y + 0.28, 0], [x + Math.cos(a) * 0.12, y, Math.sin(a) * 0.12], 0.006, 0.006, 'brass'); lathe(kit, 'brass', [[0, 0], [0.09, 0.01], [0.14, 0.04], [0.135, 0.035], [0, 0.015]], [x, y - 0.02, 0]); } });
    for (let i = 0; i < 7; i++) kit.bottle(-1.9 + i * 0.2, 1.04, 0.1 * (i % 2), 1.1, i % 5); books(kit, 1.3, 1.8, 1.04, -0.1); candle(kit, -0.6, 1.04, 0.05); basket(kit, -2.95, 0.6);
  });
  inside(kit, STORE, 'back', (on) => { shelves(kit, on, -0.2, 3.4, [0.5, 1, 1.5, 2, 2.45], jars(kit), 0.34); shelves(kit, on, 2.7, 1.9, [0.5, 1, 1.5, 2], (a, b, y, z) => { for (let x = a + 0.15; x < b; x += 0.38) sack(kit, x, y, z, 0.13 + kit.rng() * 0.03); }, 0.34); window(kit, on, -3.1, 1.8, 1, 1.2); });
  inside(kit, STORE, 'left', (on) => { shelves(kit, on, -0.8, 2.6, [0.55, 1.1, 1.65], (a, b, y, z) => { books(kit, a, a + 0.8, y, z); jars(kit)(a + 1, b, y, z); }); window(kit, on, 2.2, 1.8, 1, 1.2); });
  inside(kit, STORE, 'right', (on) => { pegs(kit, on, 1.2, [5, 8, 11, 6]); shelves(kit, on, -1.5, 1.7, [0.6, 1.2, 1.8], (a, b, y, z) => { for (let x = a + 0.12; x < b; x += 0.3) kit.push('rope', new THREE.TorusGeometry(0.1, 0.035, 6, 12).rotateX(Math.PI / 2), [x, y + 0.035, z]); }); });
  inside(kit, STORE, 'front', (on) => { window(kit, on, 2.6, 1.75, 1.3, 1.2); window(kit, on, -2.6, 1.75, 1.3, 1.2); });
  for (const [x, z, s] of [[-3.5, 2.7, 0.42], [-2.8, 2.9, 0.38], [-3.6, 1.9, 0.36]]) sack(kit, x, 0, z, s); kit.barrel(3.5, 2.8, 1); kit.barrel(2.75, 3, 0.85); kit.crate(3.4, 0, 1.75, 0.65, 0.15); kit.crate(3.42, 0.65, 1.75, 0.45, 0.5);
  rug(kit, 6, 0, 1.4, 2.2, 1.8); lamp(kit, 0.4, 0.5, h);
}

// Homes: three layouts, both ways round, in many colours. `m` = 1 or -1 swaps left and right.
const HOME = { w: 6.6, d: 5.8, h: 2.85 };
const homeStyle = (variant) => { const rng = mulberry32(31200 + variant * 17); return { layout: variant % 3, m: rng() < 0.5 ? 1 : -1, wool: Math.floor(rng() * 12) + 4, mat: Math.floor(rng() * 12) + 4, warm: rng(), rng }; };
function drawHome(kit, combat, variant) {
  const { w, d, h } = HOME; const { layout, m, wool, mat } = homeStyle(variant); const [L, R] = m > 0 ? ['left', 'right'] : ['right', 'left'];
  shell(kit, HOME, { wall: layout === 1 ? 'stone' : 'plaster', frame: layout !== 1 });
  inside(kit, HOME, 'back', (on) => { hearth(kit, on, m * 0.9, h, { brick: layout === 2 }); window(kit, on, -m * 1.5); for (let i = 0; i < 4; i++) kit.push('timber', new THREE.CylinderGeometry(0.07, 0.07, 0.45, 7).rotateX(Math.PI / 2), [m * 2.25 + (i % 2) * 0.16, 0.08 + Math.floor(i / 2) * 0.14, 0.3]); });
  inside(kit, HOME, 'front', (on) => { window(kit, on, 2.1); window(kit, on, -2.1); });
  kit.within(move(m * -(w / 2 - 0.75), 0, -d / 2 + 1.25), () => bed(kit, wool));
  inside(kit, HOME, L, (on) => pegs(kit, on, m * -1.5, [(wool + 3) % 12 + 4, (mat + 5) % 12 + 4]));
  kit.within(move(-m * 2.55, 0, 0.7, m * Math.PI / 2), () => chest(kit));
  rug(kit, mat, m * 0.3, 0.2, 2, 1.5);
  if (layout === 0) { // a family: table laid, cradle by the bed
    kit.within(move(m * 1.2, 0, 0.3, 0.06), () => { table(kit, 0.9, 1.5); for (const s of [-1, 1]) for (const z of [-0.4, 0.4]) { plate(kit, s * 0.22, 0.76, z); stool(kit, s * 0.72, z); } candle(kit, 0, 0.76, 0); mug(kit, 0.05, 0.76, 0.5); });
    kit.within(move(-m * 1.35, 0, -1.2, 0.2), () => { for (const s of [-1, 1]) { kit.box('crate', [0.04, 0.3, 0.8], [s * 0.23, 0.32, 0]); kit.box('crate', [0.46, s < 0 ? 0.5 : 0.34, 0.04], [0, 0.36, s * 0.4]); kit.push('timber', new THREE.TorusGeometry(0.4, 0.03, 5, 10, 1.5).rotateZ(-Math.PI / 2 - 0.75), [0, 0.42, s * 0.3]); } drape(kit, (wool + 6) % 12 + 4, (u, v) => [(u - 0.5) * 0.44, 0.4 + Math.sin(u * 3.1) * 0.05, (v - 0.4) * 0.7]); });
    inside(kit, HOME, R, (on) => { shelves(kit, on, m * 0.2, 1.9, [1.25, 1.7], jars(kit), 0.24); });
    basket(kit, m * 2.8, 2.3); kit.barrel(m * 2.85, -1.5, 0.75);
  } else if (layout === 1) { // a craftsman: carving bench and tools
    kit.within(move(m * 2.7, 0, 0.3), () => { table(kit, 0.8, 2.2, 0.84); for (let i = 0; i < 5; i++) kit.box(i % 2 ? 'steel' : 'timber', [0.05, 0.03, 0.3], [0, 0.86, -0.8 + i * 0.35], [0, i, 0]); kit.box('crate', [0.3, 0.16, 0.5], [-0.1, 0.92, 0.6], [0, 0.4, 0]); });
    inside(kit, HOME, R, (on) => { on.box('timber', [1.9, 0.08, 0.05], m * -0.3, 1.9, 0.05); for (let i = 0; i < 6; i++) { on.box('timber', [0.035, 0.32, 0.03], m * -0.3 - 0.75 + i * 0.3, 1.7, 0.08); on.box('steel', [0.05 + (i % 3) * 0.04, 0.12, 0.03], m * -0.3 - 0.75 + i * 0.3, 1.5, 0.08); } });
    for (let i = 0; i < 6; i++) kit.beam([m * (2.2 + i * 0.13), 0, 2.75], [m * (2.3 + i * 0.12), 1.9 + kit.rng() * 0.4, 2.82], 0.1, 0.04, 'plank'); stool(kit, m * 1.9, 0.3); kit.crate(m * 1.4, 0, 2.4, 0.5, 0.3);
    kit.within(move(-m * 0.7, 0, 0.5, 0.2), () => { table(kit, 0.7, 0.9); candle(kit, 0.1, 0.76, 0.1); plate(kit, -0.1, 0.76, -0.15); stool(kit, 0.6, 0); });
  } else { // a scholar: books, desk and the map of the floor
    inside(kit, HOME, R, (on) => { shelves(kit, on, m * -0.7, 1.7, [0.4, 0.85, 1.3, 1.75, 2.2], (a, b, y, z) => books(kit, a, b, y, z)); });
    kit.within(move(m * 2.75, 0, -0.55), () => { table(kit, 0.75, 1.5); kit.push('chart', new THREE.PlaneGeometry(1.0, 0.56).rotateX(-Math.PI / 2).rotateY(m * -Math.PI / 2), [0, 0.775, 0.1]); candle(kit, 0.2 * m, 0.76, -0.5); books(kit, -0.15, 0.2, 0.76, 0.62); stool(kit, -m * 0.65, 0.05); });
    kit.within(move(-m * 0.2, 0, 0.4), () => { kit.push('crate', new THREE.CylinderGeometry(0.5, 0.5, 0.05, 18), [0, 0.72, 0]); kit.box('timber', [0.12, 0.7, 0.12], [0, 0.35, 0]); kit.box('timber', [0.6, 0.06, 0.1], [0, 0.03, 0]); kit.box('timber', [0.1, 0.06, 0.6], [0, 0.03, 0]); mug(kit, 0.2, 0.745, 0.1); plate(kit, -0.15, 0.745, -0.1); stool(kit, 0.8, 0.1); stool(kit, -0.8, -0.1); });
  }
  if (layout !== 1) ladder(kit, m * 2.75, layout ? 2.3 : 2.0, h);
}

// Slum houses: boards, one stove, everything second hand.
const SHACK = { w: 5, d: 4.2, h: 2.5 };
function drawShack(kit, combat, variant) {
  const { w, d, h } = SHACK; const { m, wool, mat, layout } = homeStyle(variant + 500); const brick = layout === 1;
  shell(kit, SHACK, { wall: brick ? 'brick' : 'crate', frame: false, floor: 'plank', beams: 1.15 });
  for (const side of ['back', 'left', 'right']) inside(kit, SHACK, side, (on, length) => {
    if (brick) { for (let i = 0; i < 2; i++) on.box('plaster', [0.7 + kit.rng(), 0.6 + kit.rng() * 0.6, 0.02], (kit.rng() - 0.5) * (length - 2), 0.8 + kit.rng() * 0.9, 0.01, (kit.rng() - 0.5) * 0.1); return; }
    const n = Math.round(length / 0.26); for (let i = 0; i < n; i++) on.box(i % 4 === 1 ? 'timber' : 'plank', [0.235, h - kit.rng() * 0.08, 0.035], -length / 2 + ((i + 0.5) * length) / n, h / 2, 0.02 + kit.rng() * 0.012, (kit.rng() - 0.5) * 0.012);
    on.box('timber', [length, 0.1, 0.07], 0, 1.35, 0.06);
  });
  inside(kit, SHACK, 'back', (on) => { window(kit, on, m * 1.1, 1.5, 0.75, 0.7); on.box('plank', [1.15, 0.13, 0.03], m * 1.1, 1.6, 0.2, 0.25); });
  // straw bed on the boards, patched cover
  kit.within(move(-m * (w / 2 - 0.7), 0, -d / 2 + 1.1), () => { const g = new THREE.SphereGeometry(0.5, 12, 6); g.scale(1.05, 0.38, 1.85); kit.push('rope', g, [0, 0.08, 0]); drape(kit, wool, (u, v) => { const x = (u - 0.5) * 1.15; return [x, 0.3 - x * x * 0.62 + Math.sin(u * 8 + v * 9) * 0.015, -0.35 + v * 1.25]; }, 10, 8); sack(kit, 0, 0.12, -0.78, 0.2); });
  // iron stove
  kit.within(move(m * (w / 2 - 0.6), 0, -d / 2 + 0.6), () => { kit.push('iron', new THREE.CylinderGeometry(0.26, 0.3, 0.75, 12), [0, 0.5, 0]); kit.box('ember', [0.22, 0.13, 0.03], [-m * 0.2, 0.42, 0.2], [0, -m * 0.75, 0]); kit.push('iron', new THREE.CylinderGeometry(0.07, 0.07, h - 0.8, 8), [0, 0.85 + (h - 0.8) / 2, 0]); pot(kit, 0.02, 0.87, 0.02, 0.7); for (const a of [0, 2.1, 4.2]) kit.box('iron', [0.05, 0.16, 0.05], [Math.cos(a) * 0.2, 0.08, Math.sin(a) * 0.2]); });
  kit.crate(m * 0.5, 0, -0.35, 0.58, 0.2); candle(kit, m * 0.45, 0.58, -0.4); plate(kit, m * 0.62, 0.58, -0.25); stool(kit, m * 1.15, 0); kit.crate(-m * 0.35, 0, -0.55, 0.36, 0.5);
  const y = 2.1; kit.beam([-w / 2, y, -1.55], [w / 2, y, -1.75], 0.012, 0.012, 'rope'); for (let i = 0; i < 3; i++) { const x = -m * (0.25 + i * 0.62); drape(kit, (mat + i * 3) % 16, (u, v) => [x + (u - 0.5) * 0.46, y - v * (i % 2 ? 0.42 : 0.6), -1.65 - x * 0.04 + Math.sin(u * 7 + i) * 0.04 * v], 6, 4); }
  kit.barrel(m * 2.1, 1.5, 0.8); lathe(kit, 'iron', [[0, 0], [0.12, 0], [0.16, 0.26], [0.15, 0.26], [0, 0.03]], [m * 1.45, 0, 1.65], 12); for (const [x, z, s] of [[-2.1, 1.6, 0.3], [-1.6, 1.75, 0.24]]) sack(kit, m * x, 0, z, s); rug(kit, mat, -m * 0.3, 0.9, 1.3, 0.9);
}

const BARRACKS = { w: 9.6, d: 7, h: 3.6 };
function drawBarracks(kit) {
  const { w, h } = BARRACKS; shell(kit, BARRACKS, { wall: 'stone', frame: false });
  for (const s of [-1, 1]) for (const z of [-2.2, 0.2]) kit.within(move(s * (w / 2 - 0.65), 0, z), () => { // bunks
    bed(kit, 8); kit.within(move(0, 1.05, 0), () => bed(kit, 8)); for (const x of [-1, 1]) for (const e of [-1, 1]) kit.box('timber', [0.09, 1.9, 0.09], [x * 0.525, 0.95, e]);
    kit.within(move(-s * 1.0, 0, 0.5, (-s * Math.PI) / 2), () => chest(kit));
  });
  inside(kit, BARRACKS, 'back', (on) => { hearth(kit, on, 0, h, { w: 2 }); for (const x of [-2.4, 2.4]) window(kit, on, x, 1.95, 0.9, 1.3); });
  inside(kit, BARRACKS, 'front', (on) => { for (const x of [-2.5, 2.5]) kit.within(move(x, 0, 0.45), () => weaponRack(kit, x < 0 ? 'poles' : 'swords', 2)); for (const x of [-3.9, 3.9]) window(kit, on, x, 1.95, 0.8, 1.2); });
  kit.within(move(0, 0, 0.3), () => { table(kit, 1, 2.2); for (const s of [-1, 1]) kit.within(move(s * 0.8, 0, 0), () => bench(kit, 2)); candle(kit, 0, 0.76, 0); for (const z of [-0.7, 0.6]) { plate(kit, 0.22, 0.76, z); mug(kit, -0.25, 0.76, z + 0.1); } });
  lamp(kit, 0, 0.3, h);
}

// Under the seats of the arena: where fighters arm themselves.
const FIGHTERS = { w: 8.4, d: 6.4, h: 3.1 };
function drawFighters(kit, combat, variant) {
  const m = variant ? -1 : 1; const { d, h } = FIGHTERS; shell(kit, FIGHTERS, { wall: 'stone', frame: false, floor: 'stone' });
  inside(kit, FIGHTERS, 'back', (on) => {
    for (const x of [-2.6, 0.2]) kit.within(move(x, 0, 0.5), () => weaponRack(kit, x < 0 ? 'swords' : 'poles', 2.1)); window(kit, on, 2.9, 2.1, 1, 0.8);
    on.box('timber', [2.2, 0.1, 0.06], -2.6, 2.15, 0.05); for (let i = 0; i < 5; i++) { on.box('plank', [0.09, 0.95, 0.03], -3.4 + i * 0.4, 1.75, 0.09); on.box('timber', [0.3, 0.06, 0.05], -3.4 + i * 0.4, 1.95, 0.1); }
  });
  inside(kit, FIGHTERS, m > 0 ? 'left' : 'right', (on) => { for (const z of [-1.5, 0.6]) kit.within(move(z, 0, 0.55), () => chest(kit)); pegs(kit, on, 0.2, [4, 8, 5, 11]); });
  kit.within(move(m * 1.6, 0, 0.2), () => bench(kit, 2.4)); kit.within(move(-m * 1.2, 0, -0.2), () => { table(kit, 0.9, 1.7); mug(kit, 0.2, 0.76, 0.4); candle(kit, -0.1, 0.76, -0.3); drape(kit, 14, (u, v) => [-0.2 + u * 0.4, 0.768, 0.1 + v * 0.5], 4, 4); });
  for (const z of [-1.8, 1.2]) kit.within(move(m * 3.4, 0, z), () => { // straw dummies
    kit.box('timber', [0.6, 0.08, 0.14], [0, 0.04, 0]); kit.box('timber', [0.14, 0.08, 0.6], [0, 0.04, 0]); kit.box('timber', [0.09, 1.9, 0.09], [0, 0.95, 0]); kit.box('timber', [0.08, 0.08, 1.2], [0, 1.42, 0]);
    lathe(kit, 'rope', [[0, 0], [0.2, 0.05], [0.25, 0.4], [0.2, 0.75], [0, 0.82]], [0, 0.78, 0]); lathe(kit, 'canvas', [[0, 0], [0.13, 0.06], [0.14, 0.2], [0, 0.32]], [0, 1.62, 0]);
  });
  kit.barrel(m * 3.6, d / 2 - 0.7, 0.9); kit.crate(-m * 3.4, 0, d / 2 - 0.8, 0.7, 0.2); lamp(kit, 0, 0.2, h, 0.7);
}

// ---------- list for interiors.js ----------

const walls = ({ w, d, h }) => (p) => { p.set(between(p.x, -w / 2 + 0.35, w / 2 - 0.35), between(p.y, 0.4, h - 0.45), between(p.z, -d / 2 + 0.4, d / 2 - 0.35)); };
const room = (size, draw, options) => ({
  size, draw, stone: 0xb7b2a9, fog: [0x17130f, 0.012], sky: [0xc7cdd2, 0x5a4a3a, 1.25], environment: 0.12, clamp: walls(size),
  door: { x: 0, z: size.d / 2 - 1.5 }, view: { position: [size.w * 0.16, 1.95, size.d / 2 - 0.5], target: [0, 1.25, -size.d * 0.2] }, ...options,
});
const fire = (x, z, k = 26, y = 0.9) => ({ at: [x, y, z], intensity: k, distance: 9, colour: 0xff8a3c });
const lampLight = (x, y, z, k = 14) => ({ at: [x, y, z], intensity: k, distance: 8, colour: 0xffb977 });
const day = (x, z, y = 1.8, k = 8) => ({ at: [x, y, z], intensity: k, distance: 6, colour: 0xcfe0ee });
const person = (kind, x, z, yaw) => ({ kind, x, y: 0, z, yaw, zone: 'room' });

/** What lives in the hall: the notice board and the people. */
function startInn(scene) {
  const board = startBoard(scene); const guests = startGuests(scene, mug);
  return { ...board, guests, ready: guests.ready, visit: guests.visit, blockers: guests.blockers, update(dt, camera, focus) { board.update(dt); guests.update(dt, camera, focus); }, keepIn: (p) => { p.z = Math.min(p.z, INN.d / 2 - 0.25); }, dispose() { board.dispose(); guests.dispose(); } };
}

// For lodgings.js, which furnishes two more rooms with the same things.
export { chest, day, fire, hearth, lamp, lampLight, lathe, move, person, plate, pot, room, sack, window };

export const HOUSE_ROOMS = {
  // night-visit.js: the bar and the notices beside the stairs. Whoever walks up the stairs gets to inn-landing.js.
  'greystone-inn': room(INN, drawInn, { seed: 31141, ways: [{ x: 3.9, y: 0, z: 3.5, yaw: -Math.PI / 2, to: 'inn-upstairs', hidden: true }], autos: [{ x: 4.6, z: 1.35, r: 0.55, to: 'inn-upstairs' }], start: startInn, steps: [{ step: 'bar', x: -2.2, z: -0.9, face: { x: -4.35, z: -0.9 } }, { step: 'board', x: 4.3, z: 3.5, face: { x: 5.2, z: 3.4 } }], lamps: () => [fire(1.2, -3.5, 34), lampLight(0.6, 2.3, 0.4, 18), lampLight(-2.6, 2.3, -1.2, 16), day(-3, 3.8), day(3, 3.8), day(-1.6, -3.9), day(0.6, INN.d / 2 + 1.2, 2.1, 14)],
  }),
  'black-iron-smithy': room(SMITHY, drawSmithy, { seed: 31142, stone: 0xa39f98, lamps: () => [fire(-0.8, -2.9, 44, 1.5), lampLight(0, 2.7, 1.4, 20), day(2.9, 3.2), day(-2.9, 3.2), day(3, -3.2)], people: () => [person('smith', -1.35, -1.35, 0.9)] }),
  'twin-scales': room(STORE, drawStore, { seed: 31143, lamps: () => [lampLight(0.4, 2.1, 0.5, 26), lampLight(0.1, 1.6, -1, 8), day(2.6, 2.9), day(-2.6, 2.9), day(-3.1, -2.9), day(-3.6, -2.2)], people: () => [person('merchant', 0.5, -1.9, 0)] }),
  home: room(HOME, drawHome, { seed: 31144, lamps: (v) => { const { m, warm } = homeStyle(v); return [fire(m * 0.9, -2, 24 + warm * 8), lampLight(m * 0.6, 1.6, 0.4, 11), day(2.1, 2.3), day(-2.1, 2.3), day(-m * 1.5, -2.3)]; },
    people: (v) => { const { m, rng } = homeStyle(v); rng(); const who = ['townswoman', 'merchant', 'traveller', '', ''][Math.floor(rng() * 5)]; return who ? [person(who, m * 0.0, -1.35, 0.5 * m)] : []; } }),
  shack: room(SHACK, drawShack, { seed: 31145, fog: [0x12100d, 0.02], sky: [0xb4bcc2, 0x4a3d30, 0.95], lamps: (v) => { const { m } = homeStyle(v + 500); return [fire(m * 1.6, -1.2, 9, 0.7), lampLight(m * 0.45, 1.1, -0.35, 9), day(m * 1.1, -1.6, 1.5, 7)]; },
    people: (v) => { const { m, rng } = homeStyle(v + 500); rng(); return rng() < 0.35 ? [person(rng() < 0.5 ? 'traveller' : 'townswoman', -m * 0.7, 0.1, m * 0.6)] : []; } }),
  'fighters-room': room(FIGHTERS, drawFighters, { seed: 31147, stone: 0xaaa59c, lamps: () => [lampLight(0, 2, 0.2, 30), lampLight(-2.4, 1.9, -1.6, 10), day(2.9, -2.6, 2)], people: (v) => [person(v ? 'ranger' : 'guard', v ? 0.4 : -0.3, -1.3, v ? 0.5 : -0.4)] }),
  barracks: room(BARRACKS, drawBarracks, { seed: 31146, stone: 0xaaa7a1, lamps: () => [fire(0, -2.6, 30), lampLight(0, 2.4, 0.3, 22), day(-2.4, -2.9), day(2.4, -2.9), day(3.9, 2.9), day(-3.9, 2.9)], people: () => [person('guard', 1.7, 1.7, -2.4), person('guard', -1.6, -1.8, 0.8)] }),
};
