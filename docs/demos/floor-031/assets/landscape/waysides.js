/**
 * Working places along the roads outside the wall: caravan yard, walled fields and hedges, charcoal kilns and gardens of the
 * slum, the quarry yard with its winch, rockfall fences at the foot of the mine, clearings in the wood, jetty and boathouse on
 * the lake, the lookout where the forest road ends, and the mist at the edge of the floor. Where they lie is in mud-ground.js (YARDS, GLADES, FIELDS, HEDGES).
 * Every draw function takes a builder from building-kit.js. Units: metres; the grass is at y = -0.1.
 */
import * as THREE from 'three';
import { shore } from './citadel-island.js';
import { foot, MINE, MOUTH } from './mithril-mine.js';
import { cairn, charcoal, clamp, cordwood, dryWall, hedge, rick, rock, sack, wagon, WALL } from './farm-models.js';
import { BOUNDARY, FIELDS, GLADES, HEDGES, lumps, YARDS } from '../materials/mud-ground.js';
import { boat, cargo, log, logPile, stake } from './outskirts.js';
import { ruin, RUIN } from '../architecture/slum-ruin.js';
import { steelRail } from '../architecture/steel-rim.js';
import { balustrade, bars, brazier, cart, drum, move } from '../architecture/stonework.js';

const GRASS = -0.1;
const V = (...p) => new THREE.Vector3(...p);
const keg = (kit, x, y, z, size = 0.9) => kit.within(move(0, y, 0), () => kit.barrel(x, z, size));


// ---------- caravan yard ----------

/** Rail for the horses, with a trough. x along it. */
function hitching(kit) {
  for (const x of [-2.4, 0, 2.4]) kit.push('timber', stake(0.09, 0.11, 1.5, 6), [x, 0.6, 0]); for (const y of [0.75, 1.2]) kit.beam([-2.7, y, 0], [2.7, y + 0.03, 0], 0.1, 0.1);
  if (kit.detail) for (const x of [-1.5, 0.9]) kit.push('rope', new THREE.TorusGeometry(0.17, 0.025, 4, 9), [x, 1.05, 0.08]);
  for (const s of [-1, 1]) { kit.box('plank', [2, 0.5, 0.08], [1.2, 0.32, 0.8 + s * 0.3]); kit.box('plank', [0.08, 0.5, 0.6], [1.2 + s, 0.32, 0.8]); } kit.box('glass', [1.9, 0.03, 0.54], [1.2, 0.47, 0.8]);
}
function milestone(kit) {
  kit.box('stone', [0.62, 1.05, 0.3], [0, 0.42, 0], [0, 0, 0.05]); kit.push('stone', new THREE.CylinderGeometry(0.31, 0.31, 0.3, 12).rotateX(Math.PI / 2), [-0.05, 0.94, 0], [0, 0, 0.05]);
  kit.box('soot', [0.36, 0.05, 0.02], [-0.02, 0.8, 0.16], [0, 0, 0.05]); kit.box('soot', [0.05, 0.36, 0.02], [-0.01, 0.62, 0.16], [0, 0, 0.05]); for (const s of [-1, 1]) rock(kit, 0.2, [s * 0.5, 0, 0.15]);
}
function caravanYard(kit) {
  kit.within(move(-5.2, 0, -2.4, 0.5), () => wagon(kit, true)); kit.within(move(-1.2, 0, 4.6, 1.85), () => wagon(kit, true)); kit.within(move(-7.4, 0, 3.8, -0.4), () => wagon(kit, false));
  kit.within(move(4.2, 0, -5, 0.15), () => hitching(kit)); rick(kit, 7.6, -3.4, 0.8); kit.within(move(5.6, 0, 5, 0.8), () => cargo(kit));
  for (let i = 0; i < 9; i++) { const a = (i / 9) * Math.PI * 2; rock(kit, 0.17, [0.6 + Math.cos(a) * 0.62, 0.05, -0.6 + Math.sin(a) * 0.62]); } brazier(kit, 0.6, -0.12, -0.6, { size: 0.7 });
  for (const [x, z, turn] of [[2.3, 0.2, 0.4], [-0.9, 0.9, 2.2]]) log(kit, 0.21, 1.7, [x, 0.2, z], turn);
  kit.box('timber', [0.14, 2.6, 0.14], [1.6, 1.2, -5.2]); kit.lantern(1.6, 2.35, -4.95);
}

// ---------- fields ----------

/** Rows of cabbages and turnips, x along them. */
function crops(kit, rows, long) { for (let r = 0; r < rows; r++) { kit.box('soot', [long, 0.1, 0.42], [0, 0, (r - (rows - 1) / 2) * 0.95]); const n = kit.detail ? Math.round(long / 0.62) : 3; for (let i = 0; i < n; i++) { const g = new THREE.IcosahedronGeometry(kit.detail ? 0.2 + kit.rng() * 0.09 : 0.3, 0); if (!kit.detail) g.scale(long / n / 0.62, 0.7, 0.8); kit.push('leaf', g, [-long / 2 + (i + 0.5) * (long / n), 0.12, (r - (rows - 1) / 2) * 0.95], [0, kit.rng() * 3, 0]); } } }
function fieldGate(kit) { for (const s of [-1, 1]) { kit.push('timber', stake(0.13, 0.15, 1.8, 6), [s * 2, 0.7, 0]); } kit.within(move(-1.9, 0, 0, 0.7), () => { for (const y of [0.35, 0.7, 1.05]) kit.box('plank', [3.5, 0.12, 0.05], [1.8, y, 0]); kit.beam([0.1, 0.3, 0.04], [3.5, 1.05, 0.04], 0.1, 0.05); for (const x of [0.1, 3.5]) kit.box('plank', [0.12, 1, 0.07], [x, 0.7, 0]); }); }
function hayfield(kit) { for (const [x, z, s] of [[-9, -5, 1], [-3.5, 3.5, 1.1], [4, -4, 0.9], [9.5, 4, 1.05], [1.5, 9, 0.95]]) rick(kit, x, z, s); kit.within(move(5, 0, 1.4, 0.7), () => cart(kit)); }
function scarecrow(kit) { kit.box('timber', [0.09, 2.1, 0.09], [0, 0.95, 0]); kit.box('timber', [1.5, 0.08, 0.08], [0, 1.45, 0]); kit.box('canvas', [0.75, 0.9, 0.24], [0, 1.15, 0], [0, 0, 0.04]); for (const s of [-1, 1]) kit.box('canvas', [0.5, 0.26, 0.18], [s * 0.55, 1.42, 0], [0, 0, -s * 0.15]); kit.push('rope', new THREE.IcosahedronGeometry(0.2, 1), [0, 1.85, 0]); kit.push('timber', new THREE.ConeGeometry(0.36, 0.34, 9), [0, 2.08, 0]); }
function cropField(kit) { crops(kit, 9, 22); kit.within(move(3, 0, 0.5), () => scarecrow(kit)); }

// ---------- the slum's own ground ----------

/** Two charcoal clamps with the wood, the heaps and the sacks of the burners. */
function kilnYard(kit) {
  kit.within(move(-3.6, 0, -2.6, 0.5), () => clamp(kit)); kit.within(move(2.6, 0, -4.2, -0.1), () => clamp(kit, 2.1)); kit.within(move(5.6, 0, 2.2, 0.25), () => logPile(kit, 3.6, 4)); kit.within(move(-2.8, 0, 4.6, 1.3), () => cart(kit));
  for (const [x, z, r] of [[-0.6, 1.8, 1.05], [1, 2.9, 0.8]]) kit.within(move(x, 0, z), () => charcoal(kit, r));
  kit.within(move(-6.6, 0, 2.4, 1.2), () => cordwood(kit)); kit.within(move(2.6, 0, 5.8, 0.25), () => cordwood(kit, 1.9, 0.8));
  for (const [x, y, z, turn] of [[-1.2, 0.14, 3.6, 0.3], [-0.5, 0.14, 3.9, 1.5], [-0.9, 0.42, 3.7, 0.8]]) sack(kit, x, y, z, turn);
}
/** Shaft down to the drains and the market below, under an iron grate. */
function grate(kit) {
  for (const s of [-1, 1]) { kit.box('stone', [2.1, 0.5, 0.35], [0, 0.12, s * 0.88]); kit.box('stone', [0.35, 0.5, 1.45], [s * 0.88, 0.12, 0]); } kit.box('soot', [1.45, 0.04, 1.45], [0, 0.06, 0]); kit.box('ember', [0.3, 0.02, 0.3], [0.25, 0.09, -0.2]);
  for (let i = 0; i < 6; i++) kit.box('iron', [0.06, 0.06, 1.6], [-0.62 + i * 0.25, 0.34, 0]); for (const z of [-0.35, 0.35]) kit.box('iron', [1.6, 0.05, 0.08], [0, 0.32, z]);
}
/** The grate that somebody still uses: its cover thrown back, the top of a ladder in the hole. +z = the side one climbs in from. */
export const OPEN_GRATE = { x: -116, z: 5, yaw: 0.6 };
function openGrate(kit) {
  for (const s of [-1, 1]) { kit.box('stone', [2.1, 0.5, 0.35], [0, 0.12, s * 0.88]); kit.box('stone', [0.35, 0.5, 1.45], [s * 0.88, 0.12, 0]); } kit.box('soot', [1.45, 0.04, 1.45], [0, 0.1, 0]);
  for (const s of [-0.24, 0.24]) kit.beam([s, 0.1, 0.35], [s, 1.25, 0.78], 0.07); for (const [y, z] of [[0.45, 0.48], [0.8, 0.61], [1.13, 0.735]]) kit.beam([-0.27, y, z], [0.27, y, z], 0.05);
  kit.within(new THREE.Matrix4().makeRotationX(-0.28).setPosition(0, 0.36, -0.72), () => { for (let i = 0; i < 6; i++) kit.box('iron', [0.06, 1.5, 0.06], [-0.62 + i * 0.25, 0.75, 0]); for (const y of [0.05, 0.75, 1.45]) kit.box('iron', [1.5, 0.08, 0.05], [0, y, 0.02]); });
}
/** Arch in the bank where the drains run into the lake. -z = over the water. */
function outfall(kit) {
  kit.box('stone', [4.6, 0.45, 0.9], [0, -0.02, 0]); for (const s of [-1, 1]) kit.box('stone', [1.35, 3, 0.8], [s * 1.6, -1.6, 0]); kit.box('soot', [1.9, 2.4, 0.3], [0, -1.4, 0.25]);
  kit.within(move(0, -3, -0.3), () => bars(kit, 1.85, 2.7)); if (kit.detail) for (const s of [-1, 0, 1]) kit.box('leaf', [0.3, 1.2, 0.05], [s * 1.2, -1.2, -0.43], [0, 0, s * 0.1]);
}
/** Patch of vegetables behind uneven pickets. */
function garden(kit) {
  const [w, d] = [3.6, 2.6]; const side = (ax, az, bx, bz, skip) => { const l = Math.hypot(bx - ax, bz - az); const n = kit.detail ? Math.round(l / 0.26) : 3; for (let i = 0; i <= n; i++) { const t = i / n; if (skip && t > 0.4 && t < 0.6) continue; const h = 0.95 + kit.rng() * 0.35; kit.box('plank', kit.detail ? [0.12, h, 0.04] : [0.4, h, 0.05], [ax + (bx - ax) * t, h / 2 - 0.1, az + (bz - az) * t], [0, ax === bx ? Math.PI / 2 : 0, (kit.rng() - 0.5) * 0.14]); } for (const y of [0.35, 0.75]) for (const [p, q] of skip ? [[0, 0.38], [0.62, 1]] : [[0, 1]]) kit.beam([ax + (bx - ax) * p, y, az + (bz - az) * p], [ax + (bx - ax) * q, y, az + (bz - az) * q], 0.06, 0.05); };
  side(-w, -d, w, -d); side(-w, -d, -w, d); side(w, -d, w, d); side(-w, d, w, d, true); kit.within(move(0, 0, -0.4), () => crops(kit, 4, 5.8)); kit.barrel(3, 1.9, 0.9); kit.within(move(-2.2, 0, 1.6, 0.3), () => scarecrow(kit));
}

// ---------- quarry road and wood ----------

/** Winch under a roof, hauling a sledge of logs; ore carts and timber for the pits. */
function quarryYard(kit) {
  kit.within(move(-1.6, 0, -2.6, 0.5), () => {
    for (const x of [-1.9, 1.9]) for (const z of [-1.4, 1.4]) kit.box('timber', [0.24, 2.9, 0.24], [x, 1.35, z]); for (const s of [-1, 1]) { kit.box('timber', [4.3, 0.2, 0.2], [0, 2.85, s * 1.4]); kit.beam([s * 1.9, 1.9, 1.4], [s * 1.1, 2.8, 1.4], 0.12); }
    kit.slates([-2.5, 4, 0], [2.5, 4, 0], [-2.5, 2.75, 2.1], [2.5, 2.75, 2.1], 0.5); kit.slates([2.5, 4, 0], [-2.5, 4, 0], [2.5, 2.75, -2.1], [-2.5, 2.75, -2.1], 0.5);
    for (const s of [-1, 1]) { kit.beam([s * 1.2, 0, -0.7], [s * 1.2, 1.3, 0], 0.18); kit.beam([s * 1.2, 0, 0.7], [s * 1.2, 1.3, 0], 0.18); kit.push('iron', new THREE.TorusGeometry(0.62, 0.05, 4, kit.detail ? 16 : 8), [s * 1.5, 1.25, 0], [0, Math.PI / 2, 0]); for (let i = 0; i < 3; i++) kit.box('timber', [0.05, 1.2, 0.06], [s * 1.5, 1.25, 0], [(i * Math.PI) / 3, 0, 0]); }
    kit.push('timber', new THREE.CylinderGeometry(0.3, 0.3, 2.3, 10).rotateZ(Math.PI / 2), [0, 1.25, 0]); kit.push('rope', new THREE.CylinderGeometry(0.37, 0.37, 1.1, 10).rotateZ(Math.PI / 2), [0, 1.25, 0]);
    kit.beam([0.2, 1.05, 0.34], [0.3, 0.35, 4.6], 0.05, 0.05, 'rope'); kit.lantern(-1.7, 2.3, 1.65);
    kit.within(move(0.3, 0, 6.1), () => { for (const s of [-1, 1]) kit.beam([s * 0.5, 0.1, -1.5], [s * 0.5, 0.1, 1.5], 0.16, 0.16); for (const x of [-0.45, 0, 0.45]) log(kit, 0.22, 3.2, [x, 0.38, 0]); log(kit, 0.2, 3, [-0.2, 0.75, 0]); log(kit, 0.2, 3, [0.22, 0.75, 0]); });
  });
  kit.within(move(4.6, 0, -3.8, 0.3), () => logPile(kit, 4.6, 4)); kit.within(move(4.4, 0, 1.9, 1), () => cart(kit, { ore: true })); kit.within(move(-5.6, 0, 0.6, -0.6), () => cart(kit, { ore: true }));
  for (let i = 0; i < (kit.detail ? 34 : 6); i++) { const r = kit.rng() * 1.4; const a = kit.rng() * 6.3; const g = new THREE.IcosahedronGeometry(0.2 + kit.rng() * 0.2, 0); kit.push(i % 5 ? 'plaster' : 'mithril', g, [-5.6 + Math.cos(a) * r, (1.4 - r) * 0.55, -3.4 + Math.sin(a) * r], [a, r, 0]); }
}
/** Crib of logs that holds back fallen rock, x along it; the cliff is at -z. */
function rockFence(kit) {
  for (let i = 0; i < 4; i++) { const x = -3.6 + i * 2.4; kit.push('timber', stake(0.15, 0.18, 2.7, 6), [x, 1, 0.2], [-0.08, 0, 0]); kit.beam([x, 0, 1.6], [x, 1.7, 0.25], 0.14); } for (let r = 0; r < 5; r++) kit.within(move(0, 0.2 + r * 0.42, -0.04 - r * 0.03, Math.PI / 2), () => log(kit, 0.19, 7.9 - (r % 2) * 0.4, [0, 0, 0]));
  for (let i = 0; i < (kit.detail ? 26 : 7); i++) { const s = 0.3 + kit.rng() ** 2 * 0.75; rock(kit, s, [(kit.rng() - 0.5) * 7.4, s * 0.3 + kit.rng() * 0.7, -0.75 - kit.rng() * 1.4], 0.85); } for (let i = 0; i < 4; i++) rock(kit, 0.18 + kit.rng() * 0.2, [(kit.rng() - 0.5) * 7, 0, 1.4 + kit.rng() * 2]);
}
/** Stumps, a windfall and brushwood in a clearing. */
function glade(kit) {
  for (const [x, z, r] of [[-3, -1.4, 0.42], [-1.2, 2.8, 0.36], [2.6, -3, 0.48], [3.8, 1.6, 0.33], [-4.6, 2.6, 0.3]]) { kit.push('timber', stake(r, r * 1.25, 0.6, 9), [x, 0.2, z]); kit.push('plank', new THREE.CircleGeometry(r * 0.98, 9).rotateX(-Math.PI / 2), [x, 0.505, z]); if (kit.detail) for (let i = 0; i < 4; i++) { const a = i * 1.6 + x; kit.beam([x + Math.cos(a) * r, 0.16, z + Math.sin(a) * r], [x + Math.cos(a) * r * 2.3, -0.06, z + Math.sin(a) * r * 2.3], 0.14, 0.12); } }
  log(kit, 0.38, 7, [0.6, 0.3, -0.2], 1.1); log(kit, 0.24, 4.4, [1.7, 0.75, 0.3], 0.35); kit.push('leaf', new THREE.IcosahedronGeometry(0.5, 1).scale(1.5, 0.22, 0.7), [-0.8, 0.62, -0.9], [0, 0.5, 0]);
  for (let i = 0; i < (kit.detail ? 12 : 3); i++) { const g = new THREE.IcosahedronGeometry(0.28 + kit.rng() * 0.22, kit.detail ? 1 : 0); g.scale(1.2, 0.6, 1); const a = kit.rng() * 6.3; const r = 3.5 + kit.rng() * 3; kit.push('leaf', g, [Math.cos(a) * r, 0.1, Math.sin(a) * r], [0, a, 0]); }
}

// ---------- on the lake: -z points out over the water, 0 = the edge of the grass ----------

/** Wall that holds the bank, 7 m long. */
function quay(kit) {
  kit.box('stone', [7.2, 3.4, 0.9], [0, -1.62, -0.35]); kit.box('stone', [7.3, 0.22, 1.2], [0, 0.03, -0.3]);
  for (const x of [-2.4, 2.4]) { kit.push('iron', new THREE.TorusGeometry(0.17, 0.03, 4, 9), [x, -0.75, -0.84]); kit.push('timber', stake(0.16, 0.18, 4.2, 6), [x + 0.9, -1.5, -1.05]); }
}
/** Stone pier of the garrison with a supply barge and a skiff. */
function jetty(kit) {
  kit.box('stone', [3.2, 3.5, 8.9], [0, -1.72, -3.9]); kit.box('stone', [3.5, 0.2, 9.2], [0, 0.02, -3.9]);
  for (const z of [-1.6, -4.2, -7.2]) for (const s of [-1, 1]) { drum(kit, 0.16, 0.2, 0.5, [s * 1.4, 0.3, z], { segments: 8, material: 'iron' }); kit.push('timber', stake(0.17, 0.2, 4.6, 7), [s * 1.95, -1.6, z - 1]); }
  brazier(kit, 1, 0.12, -7.6, { stone: true, size: 0.9 }); kit.within(move(-0.7, 0.12, -5.6, 0.3), () => { kit.crate(0, 0, 0, 0.8, 0.2); kit.crate(0.1, 0.78, 0, 0.6, 0.5); kit.barrel(0.1, 1.2, 0.95); });
  kit.box('timber', [0.16, 2.7, 0.16], [-1.3, 1.3, 0.4]); kit.lantern(-1.3, 2.45, 0.15);
  kit.within(move(-3.6, -2, -4.9, 0.05), () => { boat(kit, 7.6); kit.crate(-0.2, 0.3, 0.6, 0.8, 0.2); kit.crate(0.25, 0.3, -0.7, 0.7, -0.3); keg(kit, 0.1, 0.25, -1.7); keg(kit, -0.2, 0.25, 1.7); }); kit.within(move(3.2, -2, -5, Math.PI + 0.12), () => boat(kit, 4.6));
}
/** Shed on piles over the water, open at the lake end, a boat inside. */
function boathouse(kit) {
  const [w, to] = [2.9, -9]; for (const s of [-1, 1]) {
    for (let z = 0.6; z >= to; z -= 2.4) kit.push('timber', stake(0.15, 0.18, 5.4, 7), [s * w, -0.1, z]); const n = kit.detail ? 26 : 5; for (let i = 0; i < n; i++) kit.box('plank', [0.07, 2.35 + (kit.detail ? lumps(i * 1.9, s, 161) * 0.12 : 0), 9.2 / n - 0.02], [s * (w + 0.06), 1.15, 0.4 - ((i + 0.5) * 9.2) / n]);
    kit.box('plank', [1, 0.1, 9.6], [s * (w - 0.5), -0.02, -4.2]); kit.box('timber', [0.2, 0.22, 10], [s * w, 2.55, -4.2]);
  }
  for (let z = 0.6; z >= to; z -= 4.8) { kit.beam([-w, 2.6, z], [w, 2.6, z], 0.2); for (const s of [-1, 1]) kit.beam([s * w, 2.6, z], [0, 4.6, z], 0.18); kit.beam([0, 2.6, z], [0, 4.6, z], 0.14); }
  kit.slates([0, 4.75, 1.2], [0, 4.75, to - 0.8], [3.6, 2.3, 1.2], [3.6, 2.3, to - 0.8], 0.55); kit.slates([0, 4.75, to - 0.8], [0, 4.75, 1.2], [-3.6, 2.3, to - 0.8], [-3.6, 2.3, 1.2], 0.55);
  for (const s of [-1, 1]) kit.box('plank', [1.9, 2.5, 0.08], [s * 2, 1.2, 0.62]); kit.box('plank', [2.2, 0.1, 2.4], [0, -0.03, 1.2]); kit.box('plank', [2.3, 0.7, 0.08], [0, 2.95, 0.62]);
  kit.within(move(0, -2, -5, 0.03), () => boat(kit, 5.6)); kit.lantern(1.3, 2.2, 0.9); kit.within(move(4.9, GRASS, 1.9, 0.5), () => cargo(kit)); // a hull drying on trestles beside it
  kit.within(move(-5.6, 1.1, 2.4, 0.3), () => { kit.within(new THREE.Matrix4().makeRotationZ(Math.PI), () => boat(kit, 4.6)); for (const z of [-1.2, 1.2]) for (const s of [-1, 1]) kit.beam([s * 0.9, -1.2, z], [s * 0.45, -0.45, z], 0.1); });
}

// ---------- lookout at the edge of the floor: +z points out over the clouds, the road arrives from -z ----------

/** Watchtower that has mostly fallen: rings of blocks, high at the back, open towards `door` (radians, 0 = +z). */
function brokenTower(kit, r, door) {
  const [n, course] = kit.detail ? [20, 0.55] : [12, 1.1]; const off = (a) => Math.abs(Math.atan2(Math.sin(a - door), Math.cos(a - door)));
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2; const top = 1.7 + 4.9 * Math.min(1, off(a) / 2.5) ** 1.5 + (lumps(i * 1.7 * (20 / n), 3, 181) - 0.5) * 1.3;
    for (let k = 0; (k + 0.6) * course < top; k++) {
      if (off(a) < 0.36) continue;
      const b = a + (k % 2 ? Math.PI / n : 0); if (off(b) < 0.3) continue;
      kit.box('stone', [((Math.PI * 2 * r) / n) * 1.07, course + 0.02, 0.72 + (kit.detail ? kit.rng() * 0.1 : 0)], [Math.sin(b) * r, (k + 0.5) * course, Math.cos(b) * r], [0, b, 0]);
    }
  }
  for (const s of [-1, 1]) kit.box('stone', [0.5, 2.5, 0.95], [Math.sin(door + s * 0.38) * r, 1.2, Math.cos(door + s * 0.38) * r], [0, door + s * 0.38, 0]);
  const back = door + Math.PI; const at = (a, q, y) => [Math.sin(a) * q, y, Math.cos(a) * q];
  for (const [o, long] of [[-0.95, 1.2], [-0.62, 2.6], [-0.3, 3.3], [0.05, 2.1], [0.4, 0.9]]) kit.beam(at(back + o, r + 0.55, 3.4), at(back + o, r - long, 3.4 - long * 0.03), 0.2);   // what is left of the upper floor
  for (let i = 0; i < 5; i++) { const q = r - 0.65 - i * 0.36; kit.beam(at(back - 1.02, q, 3.52), at(back - 0.26 - i * 0.03, q, 3.52), 0.07, 0.32, 'plank'); }
  kit.beam(at(back + 0.5, r - 0.5, 0), at(back - 0.2, r - 0.9, 3.3), 0.2);   // one came down
}
/** Small roofed shrine for travellers, open towards +z. */
function shrine(kit) {
  kit.box('stone', [3, 0.3, 2.8], [0, 0.1, 0]); kit.box('stone', [2.4, 0.25, 2.1], [0, 0.36, -0.2]); kit.box('stone', [2.2, 2, 0.35], [0, 1.45, -1]);
  for (const s of [-1, 1]) { kit.box('stone', [0.3, 1.9, 0.9], [s * 0.98, 1.4, -0.55]); kit.box('timber', [0.17, 2.2, 0.17], [s * 1.05, 1.5, 0.75]); kit.beam([s * 1.05, 2.55, -1.2], [s * 1.05, 2.55, 1.05], 0.16); }
  kit.beam([-1.3, 2.62, 0.75], [1.3, 2.62, 0.75], 0.17); kit.beam([0, 3.45, -1.3], [0, 3.45, 1.15], 0.14);
  kit.slates([0, 3.6, 1.3], [0, 3.6, -1.45], [1.65, 2.45, 1.3], [1.65, 2.45, -1.45], 0.4); kit.slates([0, 3.6, -1.45], [0, 3.6, 1.3], [-1.65, 2.45, -1.45], [-1.65, 2.45, 1.3], 0.4);
  drum(kit, 0.2, 0.36, 1.15, [0, 1.05, -0.45], { segments: 9 }); kit.push('stone', new THREE.IcosahedronGeometry(0.24, 1).scale(0.9, 1.1, 0.9), [0, 1.78, -0.42]); kit.box('soot', [0.2, 0.2, 0.05], [0, 1.76, -0.22]);   // a hooded traveller in stone
  kit.box('steel', [0.05, 1.05, 0.05], [0, 1.05, -0.08], [0.08, 0, 0]); kit.box('steel', [0.34, 0.05, 0.05], [0, 1.42, -0.05], [0.08, 0, 0]);
  for (const [x, z, h] of [[-0.75, 0.2, 0.22], [-0.55, 0.42, 0.14], [0.6, 0.35, 0.18], [0.78, 0.12, 0.27]]) { kit.push('canvas', new THREE.CylinderGeometry(0.05, 0.06, h, 6), [x, 0.48 + h / 2, z]); kit.push('lamp', new THREE.ConeGeometry(0.035, 0.11, 5), [x, 0.54 + h, z]); }
  drum(kit, 0.22, 0.13, 0.13, [0.1, 0.55, 0.45], { segments: 9, material: 'brass' }); kit.push('leaf', new THREE.IcosahedronGeometry(0.17, 0).scale(1.5, 0.5, 1), [-0.2, 0.55, 0.62]); kit.lantern(0, 2.5, 0.85);
}
function lookout(kit) {
  const [w, from, to, y] = [5, 0, 10, 0.16];
  kit.box('stone', [w * 2, 0.5, to - from], [0, y - 0.25, (from + to) / 2]); kit.box('stone', [w * 2 + 0.5, 0.3, 0.6], [0, y - 0.2, to]);   // terrace, on piers against the cliff
  for (const x of [-4.2, 0, 4.2]) { kit.box('stone', [1.5, 5.5, 2.4], [x, -2.9, 8.3]); kit.box('stone', [1.1, 3, 2.6], [x, -6.4, 7.2]); }
  if (kit.detail) for (let i = 0; i < 9; i++) for (let k = 0; k < 9; k++) if (lumps(i * 3.1, k * 2.7, 182) > 0.3) kit.box('stone', [1.02 - kit.rng() * 0.05, 0.06, 1.02 - kit.rng() * 0.05], [(i - 4) * 1.08, y + 0.01 + kit.rng() * 0.025, 0.65 + k * 1.08], [0, (kit.rng() - 0.5) * 0.05, 0]);
  balustrade(kit, [-w + 0.2, y, 0.5], [-w + 0.2, y, to - 2.4]); balustrade(kit, [w - 0.2, y, to - 2.4], [w - 0.2, y, 0.5]);   // stone on the land side, the steel of the castle over the drop
  steelRail(kit, [-w + 0.2, y, to - 2.1], [-w + 0.2, y, to - 0.2]); steelRail(kit, [-w + 0.2, y, to - 0.2], [w - 0.2, y, to - 0.2]); steelRail(kit, [w - 0.2, y, to - 0.2], [w - 0.2, y, to - 2.1]);
  for (const s of [-1, 1]) brazier(kit, s * 3.9, y, 8.9, { stone: true, size: 0.9 });
  for (const s of [-1, 1]) kit.box('stone', [0.4, 0.45, 0.5], [-1.9 + s * 0.9, y + 0.2, 6.6]); kit.box('plank', [2.5, 0.1, 0.55], [-1.9, y + 0.48, 6.6]);
  kit.within(move(1.7, y, 8.7), () => { for (let i = 0; i < 3; i++) { const a = i * 2.1 + 0.4; kit.beam([Math.sin(a) * 0.45, 0, Math.cos(a) * 0.45], [0, 1.2, 0], 0.07); } kit.beam([0, 1.18, -0.6], [0, 1.42, 0.45], 0.12, 0.12, 'barrel'); kit.beam([0, 1.4, 0.4], [0, 1.54, 1], 0.16, 0.16, 'barrel'); kit.beam([0, 1.53, 0.95], [0, 1.55, 1.04], 0.19, 0.19, 'iron'); });   // spyglass
  kit.within(move(-8.2, 0, -1.2, 1.25), () => shrine(kit)); kit.within(move(8.6, 0, -0.6), () => brokenTower(kit, 3.1, -2.1));
  for (let i = 0; i < (kit.detail ? 30 : 8); i++) { const a = -2.1 + (kit.rng() - 0.5) * 2.6; const r = 3.9 + kit.rng() * 2.6; if (Math.abs(a + 2.1) < 0.3) continue; const s = 0.2 + kit.rng() * 0.35; if (i % 3) rock(kit, s, [8.6 + Math.sin(a) * r, s * 0.25, -0.6 + Math.cos(a) * r]); else kit.box('stone', [0.9, 0.5, 0.65], [8.6 + Math.sin(a) * r, 0.15, -0.6 + Math.cos(a) * r], [kit.rng() * 0.6, kit.rng() * 3, kit.rng() * 0.4]); }
  kit.within(move(8.9, 0, 0.6, 0.5), () => { kit.box('canvas', [0.8, 0.12, 1.9], [0, 0.08, 0]); kit.push('rope', new THREE.CylinderGeometry(0.15, 0.15, 0.7, 8).rotateZ(Math.PI / 2), [0, 0.22, -0.8]); kit.crate(-1.2, 0, 0.5, 0.6, 0.4); });   // somebody camps in the tower
  for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; rock(kit, 0.16, [2.8 + Math.cos(a) * 0.55, 0.05, -4 + Math.sin(a) * 0.55]); } brazier(kit, 2.8, -0.12, -4, { size: 0.65 }); log(kit, 0.21, 1.8, [1, 0.2, -4.4], 0.25); log(kit, 0.21, 1.6, [3.6, 0.2, -5.7], 1.9);
  kit.within(move(-2.9, -0.14, -6.6, 2.9), () => milestone(kit)); kit.within(move(-6.8, 0, 3.6), () => cairn(kit)); kit.within(move(-9, 0, 4.4), () => cairn(kit));
}

// ---------- the whole ----------

const pieces = (points) => points.slice(1).flatMap(([bx, bz], i) => { const [ax, az] = points[i]; const l = Math.hypot(bx - ax, bz - az); const n = Math.round(l / WALL); return Array.from({ length: n }, (_, k) => { const t = (k + 0.5) / n; return [ax + (bx - ax) * t, az + (bz - az) * t, -Math.atan2(bz - az, bx - ax), i, k, n]; }); });

/** [name, draw(kit), matrix, centre, distance of the detailed version], as outskirtWorks(). */
export function waysideWorks({ citadel: { lake } }) {
  const works = []; const add = (name, draw, x, z, yaw = 0, near = 36, y = GRASS) => works.push([name, draw, move(x, y, z, yaw), V(x, 1, z), near, /^(dry-wall|cairn|milestone|caravan)/.test(name) ? 'field' : /^charcoal/.test(name) ? 'burnt' : 'earth']);
  add('caravan-yard', caravanYard, YARDS.caravan.x, YARDS.caravan.z, 0.2, 42); add('milestone', milestone, 9.4, 101, 0.5); add('milestone', milestone, -89, 6.4, 0.9); add('milestone', milestone, 110.2, -17, -1.2);
  FIELDS.forEach(({ wall, kind, at, yaw }) => {
    pieces(wall).forEach(([x, z, turn, side, k, n], i) => { if (side === 0 && k === (n >> 1)) return add('field-gate', fieldGate, x, z, turn); const low = lumps(i * 1.7, side * 3 + 2, 171) > 0.66; add(low ? 'dry-wall-low' : 'dry-wall', (kit) => dryWall(kit, low), x, z, turn + (i % 2 ? Math.PI : 0), 34); });
    add(`field-${kind}`, kind === 'hay' ? hayfield : cropField, at[0], at[1], yaw, 40);
  });
  HEDGES.forEach((line) => pieces(line).forEach(([x, z, turn], i) => { if (lumps(i * 2.3, line[0][0], 172) > 0.16) add('hedge', hedge, x, z, turn + (i % 2 ? Math.PI : 0), 34); }));
  // The boundary: dry walls without a gap, in the meadow with a stretch of hedge now and then, and a boundary stone every 50 m.
  BOUNDARY.forEach((line, n) => pieces(line).forEach(([x, z, turn], i) => {
    const green = n === 0 && i % 7 > 4; add(green ? 'hedge' : 'dry-wall', green ? hedge : (kit) => dryWall(kit, false), x, z, turn + (i % 2 ? Math.PI : 0), 34);
    if (i % 8 === 2) { const inward = 1.3 / Math.hypot(x, z); add('milestone', milestone, x * (1 - inward), z * (1 - inward), Math.atan2(-x, -z)); }
  }));
  add('charcoal-kilns', kilnYard, YARDS.kilns.x, YARDS.kilns.z, 0.4, 42);
  for (const [x, z, yaw] of [[-97.5, 22.5, 0.1], [-108.5, 20, -0.2], [-121.5, 12, -0.45]]) add('slum-garden', garden, x, z, yaw);
  for (const [x, z] of [[-90, 15.5], [-66, -100.5]]) add('drain-grate', grate, x, z, x * 0.3, 30);
  add('slum-ruin', ruin, RUIN.x, RUIN.z, RUIN.yaw, 36);
  add('drain-grate-open', openGrate, OPEN_GRATE.x, OPEN_GRATE.z, OPEN_GRATE.yaw, 34);
  for (const [x, z] of [[-128, 15], [-114, 30], [-151.5, -42], [-96.5, -118], [-60, 88], [63, -99]]) add('cairn', cairn, x, z, x, 30);
  add('quarry-yard', quarryYard, YARDS.quarry.x, YARDS.quarry.z, 0.9, 45);
  for (const o of [-0.5, -0.3, 0.3, 0.5]) { const a = MOUTH + o; const r = foot(a) + 2.2; add('rockfall-fence', rockFence, MINE.x + Math.cos(a) * r, MINE.z + Math.sin(a) * r, Math.atan2(Math.cos(a), Math.sin(a)), 38); }
  add('edge-lookout', lookout, YARDS.lookout.x, YARDS.lookout.z, Math.atan2(YARDS.lookout.x, YARDS.lookout.z), 46);
  GLADES.forEach(({ x, z }, i) => add('glade', glade, x, z, i * 1.9, 32));
  const bank = (name, draw, a, near) => { const [x, z] = shore(lake, a); add(name, draw, x, z, Math.atan2(x - lake.center[0], z - lake.center[1]), near, 0); };
  bank('garrison-jetty', jetty, JETTY, 50); bank('boathouse', boathouse, BOATHOUSE, 50); bank('drain-outfall', outfall, Math.atan2(0.9, -0.44), 36);
  for (const o of [-0.17, -0.1, 0.052, 0.12]) bank('quay-wall', quay, JETTY + o + 0.002, 40);
  return works;
}
const JETTY = Math.atan2(0.83, 0.56); const BOATHOUSE = Math.atan2(0.3, -0.954);

/** Where smoke rises: the vents of the two kilns. */
export const kilnSmoke = () => [[-3.6, 2.15, -2.6], [2.6, 1.9, -4.2]].map((p) => V(...p).applyMatrix4(move(YARDS.kilns.x, GRASS, YARDS.kilns.z, 0.4)));

/** Works that nobody sees from within the town wall, as long as the camera stays below its top. */
export const BEHIND_WALL = /^(milestone|charcoal|slum-(garden|ruin|palisade|post|cargo)|drain-|cairn|quarry|rockfall|glade|edge-|garrison-jetty|boathouse|quay|lake-landing|woodcutters)/;

/** Mist that clings to the cliff below the edge of the floor. `colour` is shared with the fog, so that it follows the weather. */
export function createMist(colour) {
  const n = 96; const position = []; const uv = []; const index = []; const rows = [[343, -9, 0], [349, -22, 1], [352, -42, 1], [352, -78, 1.35], [352, -130, 0]];
  rows.forEach(([r, y, thick], k) => { for (let i = 0; i <= n; i++) { const a = (i / n) * Math.PI * 2; position.push(Math.cos(a) * r, y, Math.sin(a) * r); uv.push((i / n) * 60, thick); if (k && i) { const c = k * (n + 1) + i; const b = c - n - 1; index.push(b - 1, b, c, b - 1, c, c - 1); } } });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(index);
  const material = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { tone: { value: colour } },
    vertexShader: 'varying vec2 vAt; varying float vY; void main() { vAt = uv; vY = position.y; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform vec3 tone; varying vec2 vAt; varying float vY;
      float puff(vec2 p) { vec2 i = floor(p); vec2 f = fract(p); f = f * f * (3.0 - 2.0 * f); vec2 e = vec2(1.0, 0.0);
        #define H(q) fract(sin(dot(vec2(mod(q.x, 60.0), q.y), vec2(127.1, 311.7))) * 43758.5453)
        return mix(mix(H(i), H((i + e)), f.x), mix(H((i + e.yx)), H((i + 1.0)), f.x), f.y); }
      void main() { float wisp = puff(vec2(vAt.x, vY * 0.11)) * 0.65 + puff(vec2(vAt.x * 2.0, vY * 0.25 + 4.0)) * 0.35;
        gl_FragColor = vec4(tone * vec3(1.1, 1.2, 1.3) + vec3(0.03, 0.05, 0.08), smoothstep(0.25, 0.75, wisp + smoothstep(-14.0, -60.0, vY) * 0.45) * vAt.y * 0.7);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` });
  const mesh = new THREE.Mesh(g, material); mesh.name = 'edge_mist'; mesh.renderOrder = 2; return mesh;
}
