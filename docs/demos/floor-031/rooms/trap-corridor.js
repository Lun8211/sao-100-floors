/**
 * Trap Corridor (雙徽要塞：機關走廊): the gate passage from the middle ward to the Twin-Crest Sanctum. A room of interiors.js.
 * Nine vaulted bays with winches in the niches and arrow slits in the walls. Few machines, each big and by itself, a safe bay after each: two
 * swinging axes; a cracked slab that lets a hanging stone go, which rolls across and breaks itself and the wall; a falling blade; a bay that looks
 * safe, where Nightcrow's assassin waits behind a false wall; a last blade. The slab waits for a mistake, the rest runs on a fixed clock.
 * Whoever is hit goes back to the last safe bay; there is no damage here, because the page has no hit points yet. The red marks on the floor are
 * Shen Shuang's intelligence: the walking player sees them only on the side of Order.
 * Units: metres. One walks from z = +28 to z = -34.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { mulberry32 } from '../assets/architecture/building-kit.js';
import { armourStand, hangBanner, sheet, shieldPart } from './interiors.js';
import { archDoor, archPanel, bars, brazier, chain, drum, move, torch, voussoirs, weaponRack } from '../assets/architecture/stonework.js';

const HALF = 3.9; const BAY = 7; const BAYS = 9; const FROM = 28; const TO = FROM - BAY * BAYS;
const PIER = 0.7; const SPRING = 4.3; const WALL = 6.6; const RISE = 2.2;       // depth of the pillars; feet of arches and vault
const SLIT = 2.15;                                                               // arrow slits (empty now), metres from the middle of a bay
const RAISED = 4.95;                                                             // point of a raised blade
const middle = (bay) => FROM - BAY * (bay + 0.5);

/** `at`: seconds this trap is ahead of the first of its kind. A stone has no clock: it answers to its slab. */
const TRAPS = [
  { kind: 'swing', z: middle(3) + 1.4, at: 0 }, { kind: 'swing', z: middle(3) - 1.4, at: 1.05 },
  { kind: 'stone', z: middle(5) }, { kind: 'blade', z: -14, at: 0 },
  { kind: 'blade', z: -21, at: 2.2 },
];
const CLOCK = { stone: { warn: 0.85, hit: 0.95 }, blade: { period: 5.2, warn: 1.1, hit: 1.5 }, swing: { period: 3.2 } };
const SLAM = 0.1;                                                                // share of `hit` in which a blade falls; afterwards it only bars the way
const BAND = 0.55; const PLATE = { x: 1.15, z: 0.85 };
const SWING = { pivot: 8.2, arm: 6.95, reach: 2.8, half: 0.85, thick: 0.42 };    // arm: from the axle to the middle of the blade
const STONE = { r: 1, hang: 4.9, from: -1.6, to: HALF - 1.3, fall: 0.35 };           // radius; height it hangs at; where it lands and where it meets the wall; share of `hit` in which it falls
/** Bays where nothing can hit; `z` of the spot to go back to. */
const SAFE = [0, 2, 4, 6, 8].map((bay) => ({ from: middle(bay) + 2.6 + (bay ? 0 : 9), to: middle(bay) - 2.6 - (bay === 8 ? 9 : 0), z: middle(bay) + (bay === 6 ? 1.9 : 0) }));   // bay 6: short of the false wall
const LEVER = { x: HALF - 1, z: middle(8) };
/** The assassin behind the walled-up niche on the right of bay 6. `line`: whoever goes past it wakes them. Seconds: the wall drops, they aim, thrust, stand open, go back. */
const AMBUSH = { x: 3.4, z: middle(6), line: middle(6) - 0.4, end: middle(6) - 3.4, reach: 4.2, half: 0.5, open: 0.45, warn: 0.85, hit: 0.16, stun: 1.7, back: 0.8 };
export function ambushPhase(since) {
  let left = since; for (const stage of ['open', 'warn', 'hit', 'stun', 'back']) { if (left < AMBUSH[stage]) return { stage, k: Math.max(0, left / AMBUSH[stage]) }; left -= AMBUSH[stage]; }
  return { stage: 'over', k: 1 };
}
/** Direction of the thrust at someone who stands at x, z. It is fixed when the warning starts, so that a step aside is enough. */
export function aimAt({ x, z }) { const [dx, dz] = [x - AMBUSH.x, z - AMBUSH.z]; const far = Math.hypot(dx, dz); return far < 0.4 ? { x: -0.8, z: -0.6, far: 1 } : { x: dx / far, z: dz / far, far }; }
export function speared(aim, { x, z }) { const [dx, dz] = [x - AMBUSH.x, z - AMBUSH.z]; const along = dx * aim.x + dz * aim.z; return along > 0 && along < AMBUSH.reach && Math.abs(dx * aim.z - dz * aim.x) < AMBUSH.half; }

/** What a trap does at time t: warn 0..1 before it goes off, hit 0..1 while it is dangerous (otherwise 0). `pressed`: when its plate went down. */
export function trapPhase({ kind, at }, t, pressed = -99) {
  if (kind === 'swing') return { warn: 1, hit: 1 };
  const { period, warn, hit } = CLOCK[kind];
  if (!period) { const since = t - pressed; return since < warn ? { warn: since / warn, hit: 0 } : since < warn + hit ? { warn: 1, hit: (since - warn) / hit || 1e-6 } : { warn: 0, hit: 0 }; }
  const left = period - ((t + at) % period);
  if (left <= hit) return { warn: 1, hit: 1 - left / hit || 1e-6 };
  return { warn: left <= hit + warn ? 1 - (left - hit) / warn : 0, hit: 0 };
}
/** Angle of a swinging axe; its blade is over x = arm * sin(angle). */
const swingAngle = ({ at }, t) => Math.asin(SWING.reach / SWING.arm) * Math.sin(((t + at) / CLOCK.swing.period) * Math.PI * 2);
const swingX = (trap, t) => SWING.arm * Math.sin(swingAngle(trap, t));
export const onPlate = (trap, { x, z }) => trap.kind === 'stone' && Math.abs(x) < PLATE.x && Math.abs(z - trap.z) < PLATE.z;
/** The stone while `hit` runs from 0 to 1: its middle, metres. */
export function stoneAt(hit) { const u = hit / STONE.fall; const v = Math.max(0, (hit - STONE.fall) / (1 - STONE.fall)); return { x: STONE.from + (STONE.to - STONE.from) * (0.35 * v + 0.65 * v * v), y: STONE.r + (u < 1 ? STONE.hang * (1 - u * u) : 0) }; }
export function caught(trap, { x, z }, t, pressed) {
  if (trap.kind === 'swing') return Math.abs(z - trap.z) < SWING.thick && Math.abs(x - swingX(trap, t)) < SWING.half;
  if (trap.kind === 'stone') { const at = stoneAt(trapPhase(trap, t, pressed).hit); return at.y < 2.6 && Math.abs(z - trap.z) < STONE.r && Math.abs(x - at.x) < STONE.r; }
  return Math.abs(z - trap.z) < BAND;
}
const plateIn = (bay) => TRAPS.some((trap) => trap.kind === 'stone' && trap.z === middle(bay));

function stakes(kit, x0, x1, z, seed) {   // cheval de frise with shields tied to it
  const y = 0; const rng = mulberry32(seed);
  kit.beam([x0, y + 0.75, z], [x1, y + 0.75, z], 0.2, 0.2);
  for (let x = x0 + 0.2; x < x1; x += 0.42) for (const s of [-1, 1]) kit.beam([x, y - 0.02, z - s * 0.55], [x + (rng() - 0.5) * 0.2, y + 1.55 + rng() * 0.25, z + s * 0.6], 0.09, 0.09);
  for (let x = x0 + 0.6; x < x1 - 0.3; x += 1.15) shieldPart(kit, [x, y + 0.75, z + 0.62], [-0.15, 0, (rng() - 0.5) * 0.3], 1.05);
}

/** Hand winch for a grille, in a niche: seen from +z, standing at y = 0. */
function winch(kit) {
  for (const s of [-1, 1]) { kit.box('iron', [0.1, 0.95, 0.5], [s * 0.56, 0.47, 0]); kit.push('iron', new THREE.CylinderGeometry(0.4, 0.4, 0.07, 16).rotateZ(Math.PI / 2), [s * 0.44, 0.62, 0.02]); }
  for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; kit.box('iron', [0.08, 0.1, 0.09], [0.44, 0.62 + Math.cos(a) * 0.43, 0.02 + Math.sin(a) * 0.43], [a, 0, 0]); }
  kit.push('timber', new THREE.CylinderGeometry(0.2, 0.2, 0.8, 12).rotateZ(Math.PI / 2), [0, 0.62, 0.02]);
  for (let i = 0; i < 5; i++) kit.push('iron', new THREE.TorusGeometry(0.215, 0.03, 4, 12).rotateY(Math.PI / 2), [-0.2 + i * 0.1, 0.62, 0.02]);
  chain(kit, [0.05, 0.8, 0.05], [0.05, 2.1, -0.12], 0.02, 0.12); chain(kit, [-0.42, 0.95, -0.2], [-0.42, 2.1, -0.2], 0.02, 0.1);
}

function draw(kit) {
  sheet(kit, 'paving', 1, 1, (u, v) => [(u - 0.5) * 2 * HALF, 0, FROM + (TO - FROM) * v], (u, v) => [(u * 2 * HALF) / 4, ((TO - FROM) * v) / 4]);
  sheet(kit, 'vault', 18, 1, (u, v) => { const x = u * 2 - 1; return [x * (HALF + 0.1), WALL - 0.05 + RISE * Math.sqrt(Math.max(0, 1 - x * x)), FROM + (TO - FROM) * v]; }, (u, v) => [((TO - FROM) * v) / 2.6, (u * 10.4) / 2.6]);
  const dark = (w, h, x, y, z) => kit.box('soot', [w, h, 0.06], [x, y, z]);
  for (let bay = 0; bay < BAYS; bay++) for (const side of [-1, 1]) kit.within(move(side * HALF, 0, middle(bay), (-side * Math.PI) / 2), () => {
    // the wall: a window high up, a niche with a winch, an arrow slit on either side of it
    kit.within(move(0, 0, -0.4), () => archPanel(kit, 'stone', BAY, WALL, 0.8, [{ x: 0, y: 4.45, w: 1.15, h: 1.95 }, { x: 0, y: 0.85, w: 1.7, h: 2.25 }, { x: -SLIT, y: 1.15, w: 0.34, h: 1.75 }, { x: SLIT, y: 1.15, w: 0.34, h: 1.75 }]));
    kit.box('daylight', [1.3, 2.1, 0.04], [0, 5.45, -0.42]); for (const x of [-0.19, 0.19]) kit.box('iron', [0.045, 1.9, 0.045], [x, 5.4, -0.3]);
    kit.box('stone', [1.75, 0.18, 0.34], [0, 4.4, 0.05]);
    // niche
    dark(2, 2.6, 0, 1.95, -1.3); for (const s of [-1, 1]) kit.box('stone', [0.2, 2.6, 0.6], [s * 0.95, 1.95, -1.05]); kit.box('stone', [2, 0.2, 1.3], [0, 0.76, -0.66]); kit.box('stone', [2, 0.2, 0.6], [0, 3.15, -1.05]);
    kit.box('stone', [2.15, 0.5, 0.14], [0, 3.22, 0.05]); kit.box('stone', [2.1, 0.22, 0.3], [0, 0.82, 0.1]); for (const s of [-1, 1]) for (let i = 0; i < 4; i++) kit.box('stone', [0.2 + (i % 2) * 0.1, 0.5, 0.1], [s * 0.98, 1.2 + i * 0.52, 0.03]);
    if (bay === 6 && side > 0) for (let i = 0; i < 7; i++) kit.box('soot', [0.013, 0.01, 0.25 + kit.rng() * 0.5], [-0.7 + i * 0.22 + kit.rng() * 0.1, 0.012, 1 + kit.rng() * 0.3], [0, (kit.rng() - 0.5) * 0.5, 0]);   // the false wall: scratches before it
    else if (bay !== 5 || side < 0) kit.within(move(0.05 * side, 0.86, -0.62), () => winch(kit));
    // slits between iron plates
    for (const s of [-1, 1]) {
      dark(0.5, 1.9, s * SLIT, 2, -0.55);
      for (const y of [1.0, 3.0]) { kit.box('copper', [0.92, 0.26, 0.07], [s * SLIT, y, 0.04]); for (const x of [-0.36, 0.36]) kit.push('iron', new THREE.IcosahedronGeometry(0.035, 0), [s * SLIT + x, y, 0.09]); }
      for (const x of [-0.32, 0.32]) kit.box('stone', [0.26, 1.75, 0.09], [s * SLIT + x, 2, 0.03]);
      kit.beam([s * 2.75, 4.55, 0], [s * 2.75, 4.6, 0.5], 0.07, 0.07, 'iron'); kit.beam([s * 2.75, 4.2, 0.02], [s * 2.75, 4.58, 0.42], 0.05, 0.05, 'iron'); kit.push('iron', new THREE.TorusGeometry(0.09, 0.02, 5, 10), [s * 2.75, 4.48, 0.48]);
    }
    // battered foot, mouldings
    for (let i = 0; i < 5; i++) kit.box('stone', [BAY / 5 - 0.015, 0.62, 0.42], [-BAY / 2 + ((i + 0.5) * BAY) / 5, 0.3, 0.13 + (kit.rng() - 0.5) * 0.03]);
    kit.box('stone', [BAY, 0.14, 0.26], [0, 0.66, 0.09], [0.25, 0, 0]);
    kit.box('stone', [BAY, 0.2, 0.24], [0, 3.98, 0.1]); kit.box('stone', [BAY, 0.1, 0.16], [0, 3.84, 0.06]); kit.box('stone', [BAY, 0.2, 0.3], [0, WALL - 0.05, 0.1]);
    // vent in the foot of the wall and the grate before it, under the slit further in
    const v = -side * -SLIT * (bay % 2 ? 1 : -1);
    dark(1.5, 0.46, v, 0.33, 0.335); for (const y of [0.09, 0.57]) kit.box('copper', [1.62, 0.08, 0.1], [v, y, 0.37]); for (const s of [-1, 1]) kit.box('copper', [0.08, 0.56, 0.1], [v + s * 0.78, 0.33, 0.37]);
    for (let i = 0; i < 11; i++) kit.box('iron', [0.035, 0.44, 0.04], [v - 0.68 + i * 0.136, 0.33, 0.37]);
    kit.box('soot', [1.5, 0.02, 0.7], [v, 0.012, 0.78]); for (let i = 0; i < 11; i++) kit.box('iron', [0.04, 0.04, 0.7], [v - 0.68 + i * 0.136, 0.025, 0.78]); for (const e of [0.43, 1.13]) kit.box('copper', [1.62, 0.045, 0.07], [v, 0.025, e]);
    if (bay % 2 || bay === 8) kit.within(move(-1.42 * side * -1, 3.0, 0), () => torch(kit));
  });
  // pillars and arches between the bays; the first and the last stand against the end walls
  for (let i = 0; i <= BAYS; i++) {
    const z = FROM - BAY * i; const r = HALF - PIER;
    for (const s of [-1, 1]) {
      kit.box('stone', [PIER + 0.2, 0.75, 1.5], [s * (HALF - PIER / 2 + 0.0), 0.37, z]); kit.box('stone', [PIER + 0.1, 0.18, 1.34], [s * (HALF - PIER / 2), 0.83, z]);
      kit.box('stone', [PIER, SPRING - 0.6, 1.1], [s * (HALF - PIER / 2), SPRING / 2 + 0.2, z]);
      kit.box('stone', [PIER + 0.12, 0.16, 1.24], [s * (HALF - PIER / 2), SPRING - 0.36, z]); kit.box('stone', [PIER + 0.26, 0.24, 1.42], [s * (HALF - PIER / 2), SPRING - 0.14, z]);
    }
    const shape = new THREE.Shape(); shape.moveTo(-r, SPRING); shape.absarc(0, SPRING, r, Math.PI, 0, true); for (const [x, y] of [[HALF + 0.2, SPRING], [HALF + 0.2, WALL], [HALF * 0.8, WALL + RISE * 0.75], [0, WALL + RISE + 0.1], [-HALF * 0.8, WALL + RISE * 0.75], [-HALF - 0.2, WALL], [-HALF - 0.2, SPRING]]) shape.lineTo(x, y);
    const g = new THREE.ExtrudeGeometry(shape, { depth: 0.9, bevelEnabled: false, curveSegments: 20 }).translate(0, 0, z - 0.45); const uv = g.attributes.uv; for (let k = 0; k < uv.count; k++) uv.setXY(k, uv.getX(k) / 2.6, uv.getY(k) / 2.6); kit.push('stone', g);
    voussoirs(kit, 0, SPRING, z, r - 0.02, { thick: 0.5, depth: 1.02, count: 19 });
    if (!TRAPS.some((trap) => trap.kind === 'blade' && trap.z === z)) continue;
    // guides of a falling blade, and the groove it has cut into the floor
    for (const s of [-1, 1]) for (const e of [-1, 1]) kit.box('iron', [0.14, SPRING - 0.3, 0.12], [s * (r - 0.03), SPRING / 2 - 0.1, z + e * 0.19]);
    kit.box('soot', [2 * r, 0.014, 0.24], [0, 0.012, z]); for (const e of [-1, 1]) kit.box('iron', [2 * r, 0.05, 0.12], [0, 0.015, z + e * 0.19]);
    for (const [x, y, k] of i % 3 === 1 ? [[2.05, 4.1, 1], [-1.7, 5, 0]] : i % 3 === 2 ? [[-2.2, 4.4, 0]] : [[1.4, 4.6, 1]]) { // chains of the blades
      chain(kit, [x, SPRING + Math.sqrt(r * r - x * x), z + 0.62], [x, y, z + 0.62], 0, 0.15); if (k) { kit.box('iron', [0.24, 0.3, 0.24], [x, y - 0.2, z + 0.62]); kit.box('iron', [0.14, 0.1, 0.14], [x, y - 0.02, z + 0.62]); }
    }
  }
  // floor: a gutter down the middle; the frame of the slab
  for (let bay = 0; bay < BAYS; bay++) {
    const z = middle(bay); const plate = plateIn(bay); const [x0, z0] = [PLATE.x, plate ? PLATE.z : 0];
    for (const s of [-1, 1]) { const at = z + s * (BAY / 4 + z0 / 2); const l = BAY / 2 - z0; kit.box('soot', [0.16, 0.012, l], [0, 0.008, at]); for (const e of [-1, 1]) kit.box('stone', [0.13, 0.04, l], [e * 0.16, 0.005, at]); }
    if (!plate) continue;
    kit.box('soot', [x0 * 2, 0.03, z0 * 2], [0, 0.002, z]);
    for (const s of [-1, 1]) { kit.box('iron', [x0 * 2 + 0.3, 0.07, 0.15], [0, 0.02, z + s * (z0 + 0.03)]); kit.box('iron', [0.15, 0.07, z0 * 2], [s * (x0 + 0.03), 0.02, z]); for (const e of [-1, 1]) kit.push('iron', new THREE.IcosahedronGeometry(0.05, 0), [s * (x0 + 0.04), 0.05, z + e * (z0 + 0.04)]); }
  }
  for (const trap of TRAPS) {
    if (trap.kind === 'swing') {   // axle and its bearings under the vault, scars where the axe has touched the floor
      const y = SWING.pivot; kit.push('iron', new THREE.CylinderGeometry(0.12, 0.12, 1, 10).rotateX(Math.PI / 2), [0, y, trap.z]);
      for (const s of [-1, 1]) { kit.box('iron', [0.42, 0.9, 0.12], [0, y + 0.2, trap.z + s * 0.42]); kit.box('timber', [2.6, 0.26, 0.28], [0, y + 0.42, trap.z + s * 0.42]); }
      for (let i = 0; i < 5; i++) kit.box('soot', [0.5 + kit.rng() * 0.9, 0.01, 0.035], [(kit.rng() - 0.5) * 1.6, 0.012, trap.z + (kit.rng() - 0.5) * 0.24], [0, (kit.rng() - 0.5) * 0.06, 0]);
    }
    if (trap.kind === 'stone') { kit.box('soot', [2.9, 0.05, 2.4], [STONE.from * 0.5, 8.62, trap.z]); for (const s of [-1, 1]) { kit.box('timber', [3.4, 0.26, 0.24], [0, 8.5, trap.z + s * 1.25]); kit.box('iron', [0.24, 0.24, 2.7], [s * 1.5, 8.4, trap.z]); } }
  }
  for (let i = 0; i < 26; i++) { const g = new THREE.IcosahedronGeometry(0.05 + kit.rng() ** 2 * 0.13, 0); g.scale(1.3, 0.6, 1); kit.push('stone', g, [(kit.rng() < 0.5 ? -1 : 1) * (2 + kit.rng() * 1.2), 0.03, FROM - 2 - kit.rng() * 60], [0, kit.rng() * 6, 0]); }
  for (const [x, z, a] of [[1.6, 20.2, 0.4], [-1.9, 14.8, 1.9], [2.1, 12.2, 2.6], [-1.2, -7.9, 0.9], [1.8, -15.2, 2.2]]) { kit.beam([x, 0.03, z], [x + Math.cos(a) * 0.7, 0.03, z + Math.sin(a) * 0.7], 0.025, 0.025); kit.box('cloth', [0.08, 0.05, 0.08], [x, 0.03, z]); }

  // entrance: the grille one came in under, gear of a patrol that did not make it
  kit.within(move(0, 0, FROM - 0.1, Math.PI), () => { archPanel(kit, 'stone', 2 * HALF + 0.4, WALL + RISE + 0.2, 0.5, [{ w: 3.6, h: 4.6 }]); dark(4.4, 5, 0, 2.4, -0.32); voussoirs(kit, 0, 2.8, 0.28, 1.8, { thick: 0.42, depth: 0.24, count: 13, jambs: 2.8 }); bars(kit, 3.6, 4.6, { y: 3.1, spikes: true }); });
  kit.within(move(-2.9, 0, 26.2, Math.PI / 2), () => weaponRack(kit, 'poles', 1.5)); kit.within(move(2.8, 0, 26.2, -Math.PI / 2), () => armourStand(kit));
  shieldPart(kit, [2.4, 0.12, 21.6], [-1.45, 0.5, 0], 1.1); shieldPart(kit, [-2.3, 0.12, 9.2], [-1.45, -0.8, 0], 1.1);
  // the guard's last line: a barricade one has to go round
  stakes(kit, -3.4, 0.5, -18.6, 5); kit.crate(-2.8, 0, -17.2, 0.8, 0.2); kit.crate(-1.9, 0, -17.3, 0.65, 0.5); kit.barrel(-2.9, -16.2, 0.95);
  // the doors of the sanctum, with their own grille
  kit.within(move(0, 0, TO + 0.1), () => {
    archPanel(kit, 'stone', 2 * HALF + 0.4, WALL + RISE + 0.2, 0.5, [{ w: 3.6, h: 5 }]); archDoor(kit, 3.6, 5); kit.box('plank', [3.9, 5.2, 0.06], [0, 2.55, -0.2]); voussoirs(kit, 0, 3.2, 0.3, 1.8, { thick: 0.5, depth: 0.3, count: 15 }); voussoirs(kit, 0, 3.2, 0.36, 2.35, { thick: 0.22, depth: 0.5, count: 17 });
    for (const s of [-1, 1]) { for (const [x, r] of [[2.05, 0.16], [2.5, 0.2]]) { drum(kit, r, r, 2.9, [s * x, 1.65, 0.42], { segments: 12, open: true }); kit.box('stone', [r * 2.8, 0.3, 0.5], [s * x, 0.15, 0.4]); kit.box('stone', [r * 2.9, 0.22, 0.5], [s * x, 3.15, 0.4]); } kit.within(move(s * 2.75, 5.9, 0.36), () => hangBanner(kit, 0.95, 2.3, s < 0 ? 0 : 1)); }
    kit.within(move(0, 0, 0.3), () => bars(kit, 3.4, 4.9, { y: 3.3, spikes: true }));
  });
  for (const s of [-1, 1]) brazier(kit, s * 2.75, 0, TO + 1.35, { size: 0.9 });
}

// ---------- the moving parts ----------

/** Daylight from the windows on the right: beams in the dusty air and bright patches on the floor. */
function daylight() {
  const beam = []; const at = []; const patch = []; const soft = []; const [dx, dz] = [-5.4, 1.5]; const drop = 5.4;
  const quad = (list, uv, a, b, c, d) => { list.push(...a, ...b, ...c, ...a, ...c, ...d); uv.push(0, 0, 1, 0, 1, 1, 0, 0, 1, 1, 0, 1); };
  const to = (y, z) => [HALF - 0.2 + (dx * y) / drop, 0, z + (dz * y) / drop];
  for (let bay = 0; bay < BAYS; bay++) {
    const z = middle(bay); const [low, high] = [4.55, 6.3];
    for (let i = 0; i < 6; i++) { const e = z - 0.5 + i * 0.2; quad(beam, at, [HALF - 0.2, low, e], [HALF - 0.2, high, e], to(high, e), to(low, e)); }
    for (let twice = 0; twice < 2; twice++) quad(patch, soft, ...[[low, z - 0.55], [high, z - 0.55], [high, z + 0.55], [low, z + 0.55]].map(([y, e]) => { const p = to(y, e); p[1] = 0.055 + twice * 0.002; return p; }));
  }
  const mesh = (name, list, uv, options, fragment) => {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(list, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    const made = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, vertexShader: `varying vec2 vAt; varying vec3 vPlace; void main() { vAt = uv; vPlace = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`, fragmentShader: `varying vec2 vAt; varying vec3 vPlace; void main() { ${fragment} }`, ...options }));
    made.name = name; made.renderOrder = 2; return made;
  };
  return [
    mesh('trap_beams', beam, at, { blending: THREE.AdditiveBlending }, 'float a = smoothstep(0.0, 0.3, vAt.x) * smoothstep(1.0, 0.7, vAt.x) * (1.0 - 0.75 * vAt.y); gl_FragColor = vec4(vec3(0.78, 0.88, 1.0) * a * 0.035, 1.0);'),
    mesh('trap_sun', patch, soft, { blending: THREE.CustomBlending, blendSrc: THREE.DstColorFactor, blendDst: THREE.OneFactor }, 'vec2 e = smoothstep(0.0, 0.12, vAt) * smoothstep(1.0, 0.88, vAt); float bar = 0.65 + 0.35 * smoothstep(0.03, 0.06, abs(abs(vAt.y - 0.5) - 0.17)); gl_FragColor = vec4(vec3(0.85, 0.93, 1.0) * e.x * e.y * bar, 1.0);'),
  ];
}

const STEEL = 0x6c7075; const EDGE = 0xd3d8dc; const RUST = 0x54402f; const BLACK = 0x1b1c1f; const PALE = 0xa9a59a;
/** Old iron: the colour of each part, darkened by pits and streaked with rust that runs down. With `rock` true rough stone, stained by damp. */
function wornMetal(rock = false) {
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: rock ? 0.95 : 0.5, metalness: rock ? 0 : 0.3 });
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vRaw;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvRaw = position;');
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vRaw; float wear;
      float bit(vec3 p) { p = fract(p * vec3(0.1031, 0.103, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
      float grain(vec3 p) { vec3 i = floor(p); vec3 f = fract(p); f = f * f * (3.0 - 2.0 * f); vec2 e = vec2(0.0, 1.0);
        return mix(mix(mix(bit(i), bit(i + e.yxx), f.x), mix(bit(i + e.xyx), bit(i + e.yyx), f.x), f.y), mix(mix(bit(i + e.xxy), bit(i + e.yxy), f.x), mix(bit(i + e.xyy), bit(i + 1.0), f.x), f.y), f.z); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
      vec3 raw = vRaw + 40.0; float blot = grain(raw * 2.3) * 0.6 + grain(raw * 6.1) * 0.4; float streak = grain(raw * vec3(9.0, 0.9, 9.0)); float pit = grain(raw * 27.0);
      wear = smoothstep(0.42, 0.72, blot * 0.65 + streak * 0.45);
      diffuseColor.rgb = mix(diffuseColor.rgb * (0.72 + 0.5 * pit), ${rock ? 'vec3(0.075, 0.08, 0.06)' : 'vec3(0.17, 0.075, 0.035)'} * (0.6 + 0.8 * pit), wear * ${rock ? '0.6' : '0.72'});
      diffuseColor.rgb *= 0.95 + 0.1 * step(0.62, grain(raw * vec3(2.0, 70.0, 2.0)));`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.92, wear);');
  };
  material.customProgramCacheKey = () => `floor31-worn-${rock ? 'rock' : 'iron'}`;
  return material;
}
function tint(g, hex) {   // one colour for a part, so that a whole machine is one mesh
  const made = g.index ? g.toNonIndexed() : g; if (made !== g) g.dispose(); made.deleteAttribute('uv');
  const c = new THREE.Color(hex); const n = made.attributes.position.count; made.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: n * 3 }, (_, i) => [c.r, c.g, c.b][i % 3]), 3)); return made;
}
const slab = (points, depth, hex) => tint(new THREE.ExtrudeGeometry(new THREE.Shape(points.map(([x, y]) => new THREE.Vector2(x, y))), { depth, bevelEnabled: false }).translate(0, 0, -depth / 2), hex);
/** Ground edge between two lines of points: `inner` as thick as the blade, `outer` sharp. */
function ground(inner, outer, depth, hex) {
  const list = [];
  for (let i = 1; i < inner.length; i++) for (const s of [1, -1]) {
    const a = [...inner[i - 1], (s * depth) / 2]; const b = [...inner[i], (s * depth) / 2]; const c = [...outer[i], 0]; const d = [...outer[i - 1], 0];
    list.push(...(s > 0 ? [a, d, c, a, c, b] : [a, c, d, a, b, c]).flat());
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(list, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Array((list.length / 3) * 2).fill(0), 2)); g.computeVertexNormals(); return tint(g, hex);
}
const joined = (parts) => { const g = mergeGeometries(parts); parts.forEach((part) => part.dispose()); return g; };
/** Swinging axe: a moon with both horns up, hanging from the axle at (0, 0). On its boss the black and the white half of the twin crest. */
function axeGeometry() {
  const y = -SWING.arm; const n = 28; const arc = (radius) => Array.from({ length: n + 1 }, (_, i) => { const a = Math.PI * (0.93 + (1.14 * i) / n); const k = radius * (1 + 0.1 * Math.abs((2 * i) / n - 1) ** 3) - (radius > 0.9 && [5, 9, 16].includes(i) ? 0.055 : 0); return [Math.cos(a) * k, y + Math.sin(a) * k]; });
  const inner = arc(0.72); const back = Array.from({ length: 9 }, (_, i) => { const u = 1 - (i + 1) / 5; return [u * 0.6, y + 0.12 - 0.3 * (1 - u * u) + 0.34 * Math.max(0, 1 - Math.abs(u) * 3)]; });
  const half = (s, hex) => tint(new THREE.CylinderGeometry(0.2, 0.2, 0.36, 12, 1, false, s > 0 ? 0 : Math.PI, Math.PI).rotateX(Math.PI / 2), hex).translate(0, y + 0.02, 0);
  const rod = SWING.arm - 0.1;
  return joined([slab([...inner, ...back], 0.13, STEEL), ground(inner, arc(0.95), 0.13, EDGE), tint(new THREE.BoxGeometry(0.15, rod, 0.13).translate(0, -rod / 2, 0), RUST),
    tint(new THREE.CylinderGeometry(0.3, 0.3, 0.26, 16).rotateX(Math.PI / 2).translate(0, y + 0.02, 0), RUST), half(1, BLACK), half(-1, PALE), tint(new THREE.CylinderGeometry(0.24, 0.24, 0.5, 12).rotateX(Math.PI / 2), RUST),
    ...[0.9, 1.9, 2.9].map((up) => tint(new THREE.BoxGeometry(0.24, 0.1, 0.2).translate(0, y + up, 0), BLACK))]);
}
/** Falling blade between two pillars: a heavy beam and a wide edge that comes to a point; the point is at y = 0 when it hangs, in the floor when it is down. */
function bladeGeometry() {
  const w = HALF - PIER - 0.05; const line = (rise) => [[-w, 0.34 + rise], [-w * 0.5, 0.17 + rise], [0, rise], [w * 0.5, 0.17 + rise], [w, 0.34 + rise]]; const inner = line(0.3);
  const cut = line(0).flatMap(([x, y], i, all) => (i ? [0.3, 0.36, 0.42, 1].map((u, k) => [all[i - 1][0] + (x - all[i - 1][0]) * u, all[i - 1][1] + (y - all[i - 1][1]) * u + (k === 1 ? 0.07 : 0)]) : [[x, y]])); const back = cut.map(([x, y], i) => [x, y + 0.3 - (i % 4 === 2 ? 0.07 : 0)]);   // the edge has nicks
  const parts = [slab([...inner, [w, 1.75], [-w, 1.75]], 0.12, STEEL), ground(back, cut, 0.12, EDGE), tint(new THREE.BoxGeometry(w * 2, 0.46, 0.34).translate(0, 1.95, 0), RUST)];
  for (const y of [1.76, 2.14]) parts.push(tint(new THREE.BoxGeometry(w * 2, 0.07, 0.4).translate(0, y, 0), BLACK));
  for (let i = -4; i <= 4; i++) parts.push(tint(new THREE.SphereGeometry(0.055, 7, 4).translate(i * 0.7, 1.95, 0.17), STEEL), tint(new THREE.SphereGeometry(0.055, 7, 4).translate(i * 0.7, 1.95, -0.17), STEEL));
  for (const s of [-1, 1]) for (const x of [0.55, 1.65, 2.75]) parts.push(tint(new THREE.BoxGeometry(0.2, 0.95, 0.17).translate(s * x, 1.4, 0), BLACK)); for (const s of [-1, 1]) parts.push(tint(new THREE.BoxGeometry(0.09, 5, 0.09).translate(s * 1.9, 4.6, 0), BLACK));
  return joined(parts);
}
/** Cracked flagstone that gives way: the trigger of the hanging stone. */
function flagGeometry() {
  const [w, d] = [PLATE.x - 0.04, PLATE.z - 0.04]; const parts = []; const rng = mulberry32(58);
  const cuts = [[-w, -d], [-0.35, -d], [0.3, -d], [w, -d], [w, 0.1], [w, d], [0.45, d], [-0.4, d], [-w, d], [-w, -0.15]]; const heart = [0.08, 0.05];
  cuts.forEach((a, i) => { const b = cuts[(i + 1) % cuts.length]; const middleOf = [(a[0] + b[0] + heart[0]) / 3, (a[1] + b[1] + heart[1]) / 3]; const g = slab([a, b, heart].map(([x, y]) => [middleOf[0] + (x - middleOf[0]) * 0.955, middleOf[1] + (y - middleOf[1]) * 0.955]), 0.12, [0x8a8578, 0x7b766b, 0x969082][i % 3]); parts.push(g.rotateX(Math.PI / 2).translate(0, (rng() - 0.5) * 0.035, 0)); });
  return joined(parts);
}
/** The hanging stone, its middle at 0: a rough boulder with hewn faces. */
function stoneGeometry() {
  const g = new THREE.IcosahedronGeometry(STONE.r, 5); const at = g.attributes.position; const v = new THREE.Vector3();
  const wave = (a, b, c) => Math.sin(a * 3.1 + b * 1.7) * Math.cos(c * 2.9 - a * 1.3) + 0.5 * Math.sin(b * 7.3 + c * 5.1 + a * 6.7);
  for (let i = 0; i < at.count; i++) { v.fromBufferAttribute(at, i); v.multiplyScalar(0.97 + 0.055 * wave(v.x, v.y, v.z) + 0.02 * Math.sin(v.x * 11 + v.y * 17 + v.z * 13)); at.setXYZ(i, v.x, v.y, v.z); }
  g.computeVertexNormals(); return tint(g, 0x8f897c);
}
/** What holds it: a chain and four claws, the middle of the stone at 0. */
function clawGeometry() {
  const parts = [tint(new THREE.TorusGeometry(0.2, 0.05, 6, 14).translate(0, 1.32, 0), BLACK), tint(new THREE.CylinderGeometry(0.3, 0.36, 0.16, 10).translate(0, 1.08, 0), RUST)];
  for (let k = 0; k < 4; k++) for (let i = 0; i < 6; i++) { const a = 0.32 + i * 0.27; const R = 1.09; parts.push(tint(new THREE.BoxGeometry(0.15 - i * 0.012, 0.32, 0.07).rotateX(Math.PI / 2 + a).translate(0, Math.cos(a) * R, Math.sin(a) * R).rotateY((k + 0.5) * Math.PI / 2), i === 5 ? STEEL : RUST)); }
  for (let i = 0; i < 12; i++) parts.push(tint(new THREE.TorusGeometry(0.085, 0.024, 4, 8).scale(0.72, 1.15, 1).rotateY(i % 2 ? Math.PI / 2 : 0).translate(0, 1.58 + i * 0.145, 0), BLACK));
  return joined(parts);
}
/** Pieces of the stone and of the wall: where each starts, flies and comes to rest. Those without `way` hang on at the edge of the hole. */
function fragments(z) {
  const rng = mulberry32(606); const list = [];
  for (let i = 0; i < 40; i++) {
    const brick = i % 2; const s = brick ? 0.13 + rng() * 0.09 : 0.1 + rng() ** 2 * 0.26; const from = [HALF - 0.4 - rng() * 0.7, 0.7 + rng() * 1.9, z + (rng() - 0.5) * 1.7]; const way = [-(0.4 + rng() ** 2 * 5), 0.5 + rng() * 2.6, (rng() - 0.5) * 3];
    const end = (way[1] + Math.sqrt(way[1] ** 2 + 19.6 * (from[1] - s * 0.6))) / 9.8; list.push({ size: brick ? [s * 1.5, s * 0.8, s] : [s, s * 0.85, s * 1.05], from, way, end, spin: [rng() * 9 - 4, rng() * 9 - 4, rng() * 6] });
  }
  for (let i = 0; i < 13; i++) { const a = Math.PI * (i / 6 - 0.0); const top = i < 7; const s = 0.15 + rng() * 0.13; list.push({ size: [s, s * 0.8, s * 1.2], from: [HALF + 0.12 + rng() * 0.2, top ? 2.3 + Math.sin(a) * 0.72 : 0.95 + rng() * 0.1, z + (top ? Math.cos(a) * 0.74 : (rng() - 0.5) * 1.5)], way: null, end: 0, spin: [rng() * 3, rng() * 3, rng() * 3] }); }
  return list;
}
const CLOAK = 0x3f3d43; const FEATHER = 0x2b2e3a; const BRONZE = 0x8a6d46; const LEATHER = 0x5a4431;
/** Nightcrow's assassin, facing +Z, feet at y = 0: torn cloak, mantle of crow feathers, bronze crow mask. */
function assassinGeometry() {
  const parts = []; const rng = mulberry32(3131);
  const rings = [[0.08, 0.4, 0.3], [0.4, 0.33, 0.27], [0.8, 0.26, 0.22], [1.05, 0.25, 0.19], [1.3, 0.29, 0.2], [1.44, 0.23, 0.17], [1.52, 0.1, 0.1]]; const n = 34;
  const g = new THREE.CylinderGeometry(1, 1, 1, n, rings.length - 1, true); const at = g.attributes.position;
  for (let i = 0; i < at.count; i++) {
    const ring = rings.length - 1 - Math.floor(i / (n + 1)); const a = ((i % (n + 1)) % n / n) * Math.PI * 2; const [y, w, d] = rings[ring]; const low = 1 - ring / (rings.length - 1);
    const fold = 1 + low * low * (0.13 * Math.sin(a * 9 + 0.6) + 0.06 * Math.sin(a * 17 + 2)); const gap = ring < 3 && Math.cos(a) > 0.86 ? 0.72 : 1;   // open in front
    at.setXYZ(i, Math.sin(a) * w * fold, y + (ring ? 0 : 0.09 * Math.sin(a * 7) + 0.05 * Math.sin(a * 19)), Math.cos(a) * d * fold * gap - low * 0.05);
  }
  g.computeVertexNormals(); parts.push(tint(g, CLOAK));
  for (const s of [-1, 1]) {
    parts.push(tint(new THREE.CylinderGeometry(0.075, 0.06, 0.5, 9).translate(s * 0.12, 0.27, s * 0.05), LEATHER), tint(new THREE.BoxGeometry(0.11, 0.09, 0.27).translate(s * 0.12, 0.045, 0.06 + s * 0.05), 0x1c1612));
    // sleeves to the hands on the shaft: the right one behind, the left one in front
    const shoulder = new THREE.Vector3(s * 0.25, 1.33, 0.02); const hand = new THREE.Vector3(s > 0 ? 0.1 : 0.2, s > 0 ? 1.12 : 1.0, s > 0 ? 0.5 : 0.08); if (s < 0) hand.x = -0.02; const elbow = shoulder.clone().lerp(hand, 0.5).add(new THREE.Vector3(s * 0.1, -0.13, -0.04));
    for (const [a, b, r0, r1, hex] of [[shoulder, elbow, 0.09, 0.075, CLOAK], [elbow, hand, 0.075, 0.05, LEATHER]]) { const way = b.clone().sub(a); parts.push(tint(new THREE.CylinderGeometry(r1, r0, way.length() + 0.04, 9).translate(0, way.length() / 2, 0).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), way.clone().normalize())).translate(a.x, a.y, a.z), hex)); }
    parts.push(tint(new THREE.SphereGeometry(0.06, 9, 7).translate(hand.x, hand.y, hand.z), 0x17120e));
  }
  for (let row = 0; row < 3; row++) for (let i = 0; i < 17; i++) {   // three rows of feathers on the shoulders
    const a = ((i + row * 0.5) / 17) * Math.PI * 2; const long = 0.3 - row * 0.05 + rng() * 0.05;
    parts.push(tint(new THREE.ConeGeometry(0.062, long, 4).scale(1, 1, 0.3).rotateX(Math.PI).translate(0, -long / 2, 0).rotateX(-0.62 + row * 0.1).rotateY(a).translate(Math.sin(a) * (0.2 - row * 0.045), 1.44 + row * 0.055, Math.cos(a) * (0.14 - row * 0.02)), row === 1 ? 0x3d4256 : FEATHER));
  }
  parts.push(tint(new THREE.SphereGeometry(0.155, 16, 12).scale(0.92, 1.14, 1.08).translate(0, 1.66, -0.015), CLOAK), tint(new THREE.ConeGeometry(0.1, 0.24, 9).rotateX(-1.9).translate(0, 1.72, -0.16), CLOAK));
  parts.push(tint(new THREE.TorusGeometry(0.118, 0.026, 7, 18).scale(0.95, 1.2, 1).translate(0, 1.655, 0.095), 0x131217));                                     // rim of the hood
  parts.push(tint(new THREE.SphereGeometry(0.108, 14, 10).scale(0.94, 1.2, 0.78).translate(0, 1.65, 0.08), BRONZE), tint(new THREE.ConeGeometry(0.055, 0.27, 7).scale(0.8, 1, 1.15).rotateX(Math.PI / 2 + 0.34).translate(0, 1.595, 0.255), BRONZE));
  for (const s of [-1, 1]) parts.push(tint(new THREE.BoxGeometry(0.075, 0.018, 0.05).rotateZ(s * 0.4).rotateY(s * 0.4).translate(s * 0.045, 1.712, 0.145), 0x4d3820), tint(new THREE.TorusGeometry(0.024, 0.008, 5, 10).rotateY(s * 0.45).translate(s * 0.046, 1.675, 0.153), 0x2c2014));
  return joined(parts);
}
/** Short spear along +Z, held at 0. */
function spearGeometry() {
  const head = slab([[0, 0.34], [0.052, 0.09], [0.03, 0], [-0.03, 0], [-0.052, 0.09]], 0.022, EDGE).rotateX(Math.PI / 2).translate(0, 0, 1.18);
  return joined([tint(new THREE.CylinderGeometry(0.019, 0.023, 1.95, 8).rotateX(Math.PI / 2).translate(0, 0, 0.22), 0x4b3623), head, tint(new THREE.CylinderGeometry(0.034, 0.028, 0.16, 8).rotateX(Math.PI / 2).translate(0, 0, 1.13), BLACK), tint(new THREE.ConeGeometry(0.03, 0.12, 6).rotateX(-Math.PI / 2).translate(0, 0, -0.8), BLACK),
    ...[0, 1, 2].map((i) => tint(new THREE.ConeGeometry(0.035, 0.22, 4).scale(1, 1, 0.3).rotateX(Math.PI).translate(Math.sin(i * 2.1) * 0.04, -0.12, 1.02 - i * 0.03), FEATHER))]);
}
/** Height of a falling blade above the floor: shudders, drops, stands, is wound up again. */
function bladeHeight(trap, { warn, hit }, t) {
  if (hit > 0) return hit < SLAM ? RAISED * (1 - (hit / SLAM) ** 2) : hit < 0.55 ? 0 : ((hit - 0.55) / 0.45) * 2;
  if (warn > 0) return RAISED - 0.07 * Math.abs(Math.sin(t * 38)) - 0.35 * warn;
  const { period } = CLOCK.blade; return Math.min(RAISED, 2 + ((t + trap.at) % period) * 2.3);
}
/** Sparks and dust where something heavy meets the floor. `sources`: { x, z, wide }; `age`: seconds since the last blow of each. */
function impacts(blades) {
  const rng = mulberry32(915); const home = []; const way = []; const kind = [];
  blades.forEach(({ x = 0, z, wide = 6 }, b) => { const small = wide < 6; for (let i = 0; i < (small ? 26 : 70); i++) { const spark = i < (small ? 9 : 38); home.push(x + (rng() - 0.5) * wide, 0.05, z); way.push((rng() - 0.5) * (spark ? 3 : 1), spark ? 1 + rng() * 3.4 : 0.3 + rng() * 0.6, (rng() < 0.5 ? -1 : 1) * (spark ? 0.6 + rng() * 3 : 0.5 + rng() * 1.3)); kind.push(b, spark ? 1 : 0, rng()); } });
  const g = new THREE.BufferGeometry(); for (const [name, list] of [['position', home], ['way', way], ['kind', kind]]) g.setAttribute(name, new THREE.Float32BufferAttribute(list, 3)); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 1, -10), 40);
  const mesh = new THREE.Points(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, uniforms: { age: { value: blades.map(() => 9) }, tall: { value: 800 } },
    vertexShader: `attribute vec3 way; attribute vec3 kind; uniform float age[${blades.length}]; uniform float tall; varying float vSpark; varying float vLeft;
      void main() { float t = age[int(kind.x + 0.5)]; float span = kind.y > 0.5 ? 0.35 + 0.4 * kind.z : 0.9 + 0.7 * kind.z; vLeft = 1.0 - t / span; vSpark = kind.y;
        vec3 p = position + way * (kind.y > 0.5 ? t : (1.0 - exp(-t * 2.2)) / 1.5); if (kind.y > 0.5) p.y = max(0.03, p.y - 4.9 * t * t);
        vec4 e = modelViewMatrix * vec4(p, 1.0); gl_Position = vLeft <= 0.0 ? vec4(2.0, 2.0, 2.0, 1.0) : projectionMatrix * e; gl_PointSize = tall * projectionMatrix[1][1] * 0.5 * (kind.y > 0.5 ? 0.05 : 0.5 + 0.9 * (1.0 - vLeft)) / max(0.3, -e.z); }`,
    fragmentShader: `varying float vSpark; varying float vLeft;
      void main() { float d = length(gl_PointCoord - 0.5) * 2.0; float a = smoothstep(1.0, 0.0, d) * vLeft;
        gl_FragColor = vec4(vSpark > 0.5 ? vec3(2.2, 1.05, 0.35) * a : vec3(0.17, 0.155, 0.13), 1.0);
        #include <colorspace_fragment>
        gl_FragColor = vSpark > 0.5 ? vec4(gl_FragColor.rgb, 0.0) : gl_FragColor * a * 0.32;   // thinned after the conversion, or dust would glow
      }` }));
  mesh.name = 'trap_impacts'; mesh.renderOrder = 3; return mesh;
}

/**
 * Red warning on the floor, one instance per trap in one draw call: the outline is the place that gets hit, and it fills up until the trap
 * goes off. `state`: how full 0..1, how strong 0..1. `shape`: 0 a band from its middle to both walls, 1 a band in which a patch follows the
 * swinging axe, `state.x` metres from its middle, 2 the way of the stone from left to right, 3 the slab, 4 no mark but the shadow under the
 * hanging stone, 5 the lane of the spear, from the wall outwards.
 */
const MARKS = TRAPS.flatMap((trap) => (trap.kind === 'stone' ? [{ trap, shape: 2 }, { trap, shape: 3, plate: true }] : [{ trap, shape: { blade: 0, swing: 1 }[trap.kind] }]));
const markArea = ({ trap, plate }) => (plate ? [0, trap.z, PLATE.x * 2, PLATE.z * 2] : trap.kind === 'stone' ? [(STONE.from + STONE.to) / 2, trap.z, STONE.to - STONE.from + 2 * STONE.r, 2 * STONE.r]
  : trap.kind === 'swing' ? [0, trap.z, 2 * (SWING.reach + SWING.half), SWING.thick * 2] : [0, trap.z, 2 * (HALF - PIER), BAND * 2]);
function warningMarks() {
  const g = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  g.setAttribute('shape', new THREE.InstancedBufferAttribute(new Float32Array([...MARKS.map(({ shape }) => shape), 4, 5]), 1));
  g.setAttribute('state', new THREE.InstancedBufferAttribute(new Float32Array((MARKS.length + 2) * 2), 2).setUsage(THREE.DynamicDrawUsage));
  const material = new THREE.ShaderMaterial({ transparent: true, depthWrite: false,
    vertexShader: `attribute float shape; attribute vec2 state; varying vec2 vAt; varying vec2 vHalf; varying float vShape; varying vec2 vState;
      void main() { vHalf = 0.5 * vec2(length(instanceMatrix[0].xyz), length(instanceMatrix[2].xyz)); vAt = position.xz * 2.0 * vHalf; vShape = shape; vState = state;
        gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0); }`,
    fragmentShader: `varying vec2 vAt; varying vec2 vHalf; varying float vShape; varying vec2 vState;
      void main() {
        if (vState.y <= 0.0) discard;
        if (vShape > 3.5 && vShape < 4.5) { gl_FragColor = vec4(0.0, 0.0, 0.0, smoothstep(1.0, 1.0 - vState.x, max(length(vAt / vHalf), 0.0)) * vState.y); return; }
        vec2 away = abs(vAt); vec2 gap = vHalf - away;                                          // metres to the outline
        float rim = min(gap.x, gap.y);
        if (rim < 0.0) discard;
        float run = vShape < 0.5 ? away.x / vHalf.x : vShape < 2.5 ? 0.5 + 0.5 * vAt.x / vHalf.x : vShape < 3.5 ? max(away.x / vHalf.x, away.y / vHalf.y) : 0.5 + 0.5 * vAt.y / vHalf.y;
        float soft = max(fwidth(rim), 0.004); float edge = 1.0 - smoothstep(0.05, 0.05 + soft, rim); float halo = exp(-rim * 7.0);
        float full = 1.0 - smoothstep(vState.x - 0.012, vState.x + 0.012, run); float front = full * smoothstep(vState.x - 0.16, vState.x, run) * step(vState.x, 0.999);
        if (vShape > 0.5 && vShape < 1.5) { float off = abs(vAt.x - vState.x); full = 1.0 - smoothstep(0.55, 0.9, off); front = 0.5 * full; }
        vec3 tone = mix(vec3(0.62, 0.015, 0.02), vec3(1.3, 0.3, 0.1), max(edge, front * 0.7));
        gl_FragColor = vec4(tone, min(1.0, 0.14 + 0.36 * full + 0.22 * halo + 0.2 * front + 0.75 * edge) * vState.y);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` });
  return [g, material];
}

/** Traps of one visit. `track(position)` returns null or { kind, spot } when the visitor is hit; `things` can be used with F. */
function start(scene) {
  const own = []; const keep = (thing) => { own.push(thing); return thing; };
  const of = (kind) => TRAPS.filter((t) => t.kind === kind); const swings = of('swing'); const blades = of('blade'); const stones = of('stone');
  const pool = (name, geometry, material, count) => { const mesh = new THREE.InstancedMesh(keep(geometry), keep(material), count); mesh.name = name; mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 3, 0), 40); scene.add(mesh); own.push(mesh); return mesh; };
  const metal = wornMetal(); const rough = wornMetal(true);
  const falling = pool('trap_blades', bladeGeometry(), metal, blades.length); const axes = pool('trap_axes', axeGeometry(), metal, swings.length);
  const flags = pool('trap_flags', flagGeometry(), rough, stones.length); const claws = pool('trap_claws', clawGeometry(), metal, stones.length);
  const masonry = scene.getObjectByName('room_trap-corridor_stone').material;   // the room's own stone; it frees that itself
  const single = (name, geometry, material) => { const mesh = new THREE.Mesh(keep(geometry), material); mesh.name = name; mesh.castShadow = mesh.receiveShadow = true; scene.add(mesh); return mesh; };
  const rocks = stones.map(({ z }) => { const mesh = single('trap_stone', stoneGeometry(), rough); mesh.position.z = z; return mesh; });
  const pieces = stones.map(({ z }) => fragments(z)); const rubble = pool('trap_rubble', tint(new THREE.IcosahedronGeometry(1, 0), 0x86807a), rough, pieces.flat().length); rubble.castShadow = rubble.receiveShadow = true;
  const brickedUp = (() => { const g = new THREE.BoxGeometry(0.16, 2.36, 1.74); const [at, uv] = [g.attributes.position, g.attributes.uv]; for (let i = 0; i < uv.count; i++) uv.setXY(i, at.getZ(i) / 2.6 + 0.31, at.getY(i) / 2.6 + 0.17); return g; })();
  const cover = single('trap_false_wall', brickedUp, masonry); const weak = stones.map(({ z }) => { const mesh = single('trap_weak_wall', brickedUp, masonry); mesh.position.set(HALF + 0.2, 2.02, z); return mesh; });
  const cloth = keep(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.88, metalness: 0.08, side: THREE.DoubleSide }));
  const killer = single('trap_assassin', assassinGeometry(), cloth); const spear = single('trap_spear', spearGeometry(), cloth); killer.rotation.order = spear.rotation.order = 'YXZ';
  for (const mesh of [falling, axes, claws]) mesh.castShadow = mesh.receiveShadow = true;
  const glow = (colour) => new THREE.MeshBasicMaterial({ color: colour, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
  const eyes = pool('trap_eyes', new THREE.BoxGeometry(1, 1, 1), glow(new THREE.Color(0.12, 0.9, 0.05)), 2);   // of the assassin's mask
  const marks = pool('trap_marks', ...warningMarks(), MARKS.length + 2); marks.renderOrder = 2;
  const signs = marks.geometry.attributes.state;
  const blows = impacts([...blades, ...stones.map(({ z }) => ({ x: STONE.to, z, wide: 2.2 })), { x: HALF - 0.6, z: AMBUSH.z, wide: 1.7 }]); own.push(blows.geometry, blows.material); scene.add(blows);
  for (const mesh of daylight()) { own.push(mesh.geometry, mesh.material); scene.add(mesh); }
  const handle = new THREE.Mesh(keep(new THREE.CylinderGeometry(0.035, 0.045, 1.05, 8).translate(0, 0.5, 0)), keep(new THREE.MeshStandardMaterial({ color: 0x4a4038, roughness: 0.55, metalness: 0.6 }))); handle.position.set(HALF + 0.35, 1.45, LEVER.z + 0.3); scene.add(handle);

  const m = new THREE.Matrix4(); const q = new THREE.Quaternion(); const p = new THREE.Vector3(); const size = new THREE.Vector3(); const spun = new THREE.Quaternion(); const turn = new THREE.Euler(); const size3 = new THREE.Vector3();
  const place = (mesh, i, x, y, z, sx = 1, sy = sx, sz = sx) => mesh.setMatrixAt(i, m.compose(p.set(x, y, z), q, size.set(sx, sy, sz)));
  const height = blades.map(() => RAISED); const age = [...blades, ...stones, 0].map(() => 9); const broken = stones.map(() => 99); const landed = stones.map(() => false); const tread = stones.map(() => 0); const pressed = new Map(stones.map((trap) => [trap, -99]));
  let clock = 0; let armed = true; let intel = true; let last = SAFE[0]; let swing = 0; let hoist = 0; let wake = 0; let visited = -99;
  // the assassin: `woken` seconds ago they noticed someone; `stage`: hidden, awake, waiting (wall open, seen before), down, gone
  const foe = { stage: 'hidden', woken: 0, aim: aimAt({ x: 1.8, z: AMBUSH.z - 2.1 }), wall: 0, down: 0, struck: false, x: 0, z: 0 }; let guest = false;
  const running = () => armed && wake <= 0;
  const phase = (trap) => (trap.kind === 'swing' ? (hoist < 0.05 ? trapPhase(trap, clock) : { warn: 0, hit: 0 }) : running() ? trapPhase(trap, clock, pressed.get(trap)) : { warn: 0, hit: 0 });
  function press(trap) { if (running() && pressed.get(trap) < 0) pressed.set(trap, clock); }   // once in a visit: afterwards the stone is in pieces
  function restore() { stones.forEach((trap, i) => { pressed.set(trap, -99); landed[i] = false; broken[i] = 99; }); }
  let here = null;                       // where the visitor stands

  function wakeFoe(at) { if (!running() || (foe.stage !== 'hidden' && foe.stage !== 'waiting')) return; if (foe.stage === 'hidden') { age[age.length - 1] = 0; machine.onSlam?.({ z: AMBUSH.z, light: true }); } Object.assign(foe, { stage: 'awake', woken: clock, aim: aimAt(at), struck: false }); }
  function poseFoe(dt) {
    let { stage, k } = foe.stage === 'awake' ? ambushPhase(clock - foe.woken) : { stage: foe.stage, k: 1 };
    if (stage === 'open' && here) foe.aim = aimAt(here);
    if (stage === 'over') { stage = foe.stage = foe.struck ? 'waiting' : 'gone'; k = 1; }
    const open = stage === 'hidden' || stage === 'gone' ? 0 : 1; foe.wall += Math.max(-dt * 1.3, Math.min(dt * 3.2, open - foe.wall));
    cover.position.set(HALF + 0.2, 2.02 - 2.42 * foe.wall, AMBUSH.z);
    killer.visible = spear.visible = foe.wall > 0.01;
    const leap = stage === 'hit' ? 1 - (1 - k) ** 2 : stage === 'stun' || stage === 'down' ? 1 : stage === 'back' ? 1 - k : 0;   // from the niche to the floor
    const far = Math.max(0.35, Math.min(2.4, foe.aim.far - 1.25)); const lip = [HALF + (stage === 'warn' ? 0.42 - 0.3 * k : stage === 'waiting' || stage === 'open' ? 0.42 : 0.12), AMBUSH.z];
    foe.x = lip[0] + (AMBUSH.x + foe.aim.x * far - lip[0]) * leap; foe.z = lip[1] + (foe.aim.z * far) * leap; foe.down += ((stage === 'down' ? 1 : 0) - foe.down) * Math.min(1, dt * 7);
    const y = 0.87 * (1 - leap) + Math.sin(leap * Math.PI) * (stage === 'back' ? 0.35 : 0.12); const yaw = Math.atan2(foe.aim.x, foe.aim.z);
    const lean = stage === 'warn' ? 0.12 + 0.2 * k : stage === 'hit' ? 0.32 + 0.12 * k : stage === 'stun' ? 0.44 - 0.2 * k + 0.03 * Math.sin(clock * 9) : 0.1;
    killer.position.set(foe.x, y - 0.5 * foe.down, foe.z); killer.rotation.set(lean + 0.2 * foe.down, yaw, 0.16 * foe.down);
    // the spear lies in both hands; pulled back while aiming, thrown forward with the leap
    const pull = stage === 'warn' ? -0.32 * k : stage === 'hit' ? -0.32 + 0.95 * k : stage === 'stun' ? 0.63 - 0.5 * k : 0;
    const grip = p.set(0.06, 1.07, 0.3 + pull).applyEuler(killer.rotation).add(killer.position); const side = foe.down;
    spear.position.set(grip.x + foe.aim.z * 0.75 * side, grip.y + (0.05 - grip.y) * side, grip.z - foe.aim.x * 0.75 * side); spear.rotation.set((stage === 'warn' || stage === 'waiting' || stage === 'open' ? 0.24 : 0.05) * (1 - side), yaw + 0.9 * side, 0);
    killer.updateMatrix(); [-1, 1].forEach((s, i) => { p.set(s * 0.047, 1.675, 0.158).applyMatrix4(killer.matrix); place(eyes, i, p.x, p.y, p.z, killer.visible && foe.down < 0.5 ? 0.017 : 0); });
    const mark = MARKS.length + 1; const early = stage === 'hidden' || stage === 'waiting';   /* only the intelligence shows it beforehand; while they aim everybody sees it */ const long = AMBUSH.reach;
    marks.setMatrixAt(mark, m.makeRotationY(yaw).scale(size.set(AMBUSH.half * 2, 1, long)).setPosition(AMBUSH.x + (foe.aim.x * long) / 2, 0.075, AMBUSH.z + (foe.aim.z * long) / 2)); marks.instanceMatrix.needsUpdate = true;
    signs.setXY(mark, stage === 'warn' ? k : stage === 'hit' ? 1 : 0, !running() ? 0 : early ? (intel ? 0.55 : 0) : stage === 'open' || stage === 'warn' ? 1 : stage === 'hit' ? 1 - k : 0);
  }

  function pose(dt) {
    hoist += Math.max(-dt * 0.9, Math.min(dt * 0.9, (armed ? 0 : 1) - hoist)); wake = Math.max(0, wake - dt);
    stones.forEach((trap, i) => {
      const since = clock - pressed.get(trap); const { warn, hit } = CLOCK.stone; const loose = pressed.get(trap) >= 0; const n = blades.length + i; age[n] += dt;
      tread[i] += ((loose || (here && onPlate(trap, here)) ? 1 : 0) - tread[i]) * Math.min(1, dt * 22); place(flags, i, 0, 0.05 - 0.06 * tread[i], trap.z);
      const shiver = loose && since < warn ? 0.05 * Math.sin(since * 41) : 0; const now = loose && since >= warn ? stoneAt(Math.min(1, (since - warn) / hit)) : { x: STONE.from + shiver, y: STONE.hang + STONE.r };
      if (loose && !landed[i] && now.y <= STONE.r + 0.01) { landed[i] = true; machine.onSlam?.(trap); }
      if (loose && broken[i] === 99 && since >= warn + hit) { broken[i] = 0; age[n] = 0; machine.onSlam?.(trap); }
      const whole = broken[i] === 99; rocks[i].visible = weak[i].visible = whole; rocks[i].position.set(now.x, now.y, trap.z); rocks[i].rotation.z = (STONE.from - now.x) / STONE.r;
      place(claws, i, STONE.from + shiver, STONE.hang + STONE.r + (loose && since > warn ? 0.35 : 0), trap.z);
      if (!whole) broken[i] += dt;
      if (whole || broken[i] < 3) pieces[i].forEach(({ size: [a, b, c], from, way, end, spin }, k) => {   // they fly, land and stay
        const t = Math.min(broken[i], end); p.set(...from); if (way) p.set(Math.max(-2.6, from[0] + way[0] * t), from[1] + way[1] * t - 4.9 * t * t, from[2] + way[2] * t);
        rubble.setMatrixAt(i * pieces[0].length + k, m.compose(p, spun.setFromEuler(turn.set(spin[0] * (way ? t : 1), spin[1] * (way ? t : 1), spin[2] * (way ? t : 1))), size3.set(a, b, c).multiplyScalar(whole ? 0 : 1)));
      });
      const high = whole && !landed[i] ? (now.y - STONE.r) / STONE.hang : 0; place(marks, MARKS.length + i, now.x, 0.066, trap.z, 2.7, 1, 2.7); signs.setXY(MARKS.length + i, 0.35 + 0.4 * high, whole ? 0.75 - 0.42 * high : 0);
    });
    age[age.length - 1] += dt; poseFoe(dt);
    swings.forEach((trap, i) => axes.setMatrixAt(i, m.makeRotationZ(swingAngle(trap, clock) * (1 - hoist)).setPosition(0, SWING.pivot + hoist * hoist * 7, trap.z)));
    blades.forEach((trap, i) => {
      const now = phase(trap); const aim = running() ? bladeHeight(trap, now, clock) : RAISED; const before = height[i]; age[i] += dt;
      height[i] = aim > before ? Math.min(aim, before + dt * 6) : aim; if (now.hit >= SLAM && before > 0.05 && height[i] === 0) { age[i] = 0; machine.onSlam?.(trap); }
      place(falling, i, 0, height[i] - 0.3 * (1 - height[i] / RAISED), trap.z);
    });
    MARKS.forEach(({ trap, plate }, i) => {
      const { warn, hit } = phase(trap); const fade = Math.min(1, warn * 8) * Math.min(1, hit > 0 ? (1 - hit) * 6 : 1);
      if (trap.kind === 'swing') signs.setXY(i, swingX(trap, clock), intel && hit > 0 ? 0.7 : 0);
      else if (plate) signs.setXY(i, warn, intel && running() && pressed.get(trap) < 0 ? 0.6 : 0);
      else signs.setXY(i, warn, intel ? fade : 0);
    });
    blows.material.uniforms.age.value = age;
    swing += ((armed ? -0.6 : 0.6) - swing) * Math.min(1, dt * 9); handle.rotation.x = swing;
    for (const mesh of [eyes, falling, axes, flags, claws, rubble]) mesh.instanceMatrix.needsUpdate = true;
    signs.needsUpdate = true;
  }
  MARKS.forEach((mark, t) => { const [x, z, w, d] = markArea(mark); place(marks, t, x, 0.07, z, w, 1, d); }); marks.instanceMatrix.needsUpdate = true;
  blows.onBeforeRender = (renderer) => { blows.material.uniforms.tall.value = renderer.domElement.height; };
  const machine = {
    /** Called with the trap when a blade hits the floor. */
    onSlam: null,
    update(dt) {
      clock += dt;
      if (clock - visited > 1) { here = null; if (!guest && clock % 9 < dt) restore(); if (!guest && (clock + 6.5) % 9 < dt) stones.forEach(press); if (!guest && clock % 9 < dt) { if (foe.stage === 'gone') foe.stage = 'hidden'; wakeFoe({ x: 1.8, z: AMBUSH.z - 2.1 }); } }   // nobody walks here: show in the map view what the slab does
      pose(dt);
    },
    track(position) {
      if (!guest) { guest = true; Object.assign(foe, { stage: 'hidden', wall: 0 }); restore(); }
      visited = clock; here = position; if (position.z < AMBUSH.line && position.z > AMBUSH.end) wakeFoe(position);
      if (foe.stage === 'awake' && !foe.struck && ambushPhase(clock - foe.woken).stage === 'hit' && position.z > AMBUSH.end && speared(foe.aim, position)) return { kind: 'spear', spot: { x: 1.8, y: 0, z: SAFE[3].z } };
      for (const trap of stones) if (onPlate(trap, position)) press(trap);
      const zone = SAFE.find(({ from, to }) => position.z <= from && position.z >= to);
      if (zone) { last = zone; return null; }
      const trap = TRAPS.find((t) => { const { hit } = phase(t); return hit > 0 && (t.kind !== 'blade' || hit < SLAM * 1.6) && caught(t, position, clock, pressed.get(t)); });
      return trap ? { kind: trap.kind, spot: { x: 1.8, y: 0, z: last.z } } : null;
    },
    /** Is the way from z to `next` barred by a blade that is down? */
    barred(z, next) { return blades.some((trap, i) => height[i] < 1.8 && Math.abs(next - trap.z) < 0.4 && Math.abs(next - trap.z) < Math.abs(z - trap.z)); },
    /** The spear hit: they stay where they are and wait, seen from now on. */
    speared() { foe.struck = true; },
    /** A parry throws the assassin down for good. */
    parried() { foe.stage = 'down'; foe.woken = clock; age[age.length - 1] = 0; machine.onSlam?.({ z: AMBUSH.z, light: true }); },
    /** A blow at someone who faces `heading`: true if it fells the assassin, who can be hit only while they stand open. */
    strike({ x, z }, heading) {
      if (foe.stage !== 'awake' || ambushPhase(clock - foe.woken).stage !== 'stun') return false;
      const [dx, dz] = [foe.x - x, foe.z - z]; const far = Math.hypot(dx, dz); if (far > 2.6 || (far > 0.6 && (dx * Math.sin(heading) + dz * Math.cos(heading)) / far < 0.2)) return false;
      foe.stage = 'down'; return true;
    },
    /** Shen Shuang's marks on the floor. */
    setIntel(on) { intel = on; pose(0); },
    things: [{ ...LEVER, use: () => { armed = !armed; if (armed) wake = 1.2; }, label: () => (armed ? { zh: '拉下拉桿：停止機關', en: 'Pull the lever: stop the traps' } : { zh: '推回拉桿：啟動機關', en: 'Push the lever back: start the traps' }) }],
    dispose() { for (const thing of own) thing.dispose(); },
  };
  pose(1);
  return machine;
}

const between = (v, a, b) => Math.min(b, Math.max(a, v));
export const TRAP_CORRIDOR = {
  door: { x: 0, y: 0, z: 25.9 },
  ways: [{ x: 0, y: 0, z: TO + 1.7, yaw: 0, to: 'boss-sanctum' }],   // yaw: the way one faces on arriving here
  seed: 31134, draw, start, stone: 0x9b9fa3, fog: [0x1a2026, 0.015], sky: [0xb4c6d6, 0x57544f, 2.9], environment: 0.1,
  view: { position: [0.6, 2.3, 25], target: [0, 2.7, 8] },
  clamp(p) { p.set(between(p.x, -3, 3), between(p.y, 0.5, 6.8), between(p.z, TO + 1.2, 26.5)); },
  lamps: () => [1, 3, 5, 7, 8].flatMap((bay) => (bay === 8 ? [[0, 3.2, middle(8), 26]] : [[-2.7, 3.2, middle(bay) - 1.4, 12], [2.7, 3.2, middle(bay) + 1.4, 12]])).map(([x, y, z, k]) => ({ at: [x, y, z], intensity: k, distance: 13, colour: 0xffbd86 })),
};
export { AMBUSH, SAFE, TRAPS };
