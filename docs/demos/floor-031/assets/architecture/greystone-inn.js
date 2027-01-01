/**
 * Greystone Inn (灰石旅宿), built in code from floors/floor-031/assets/teleport-gate-inn.jpeg.
 *
 * Local frame: metres, +Y up, ground at y = 0. +Z is the long eave side with the tables (faces the plaza);
 * +X is the gable end with the hanging sign (faces the teleport-gate street).
 * Visible in the picture: the +Z and +X sides. The -Z and -X sides are inferred, and kept plain.
 * Everything is merged per material, so the whole inn costs about a dozen draw calls.
 */
import * as THREE from 'three';
import { createBuilder, signMaterial, warmLight, SERIF } from './building-kit.js';

const W = 8.6;            // eave side length (x)
const D = 6.8;            // gable end width (z)
const GROUND_H = 3.45;    // ground storey
const EAVE_Y = 6.25;      // top of the upper walls
const RISE = 4.1;         // ridge height above the eaves
const OVERHANG = 0.6;
const PORCH = { front: 1.75, side: 1.3, topY: 3.95, edgeY: 3.0 };
const SEED = 31031;

export function createGreystoneInn(material) {
  const kit = createBuilder(SEED);
  const { rng, push, box, beam, cylinder, casement, doubleDoor, slates, post, lantern, barrel, gable, gableRoof, build } = kit;
  const body = { w: W, d: D };
  const onWall = (side, draw) => kit.onWall(body, side, draw);

  // --- masses ---
  box('stone', [W + 0.24, 0.36, D + 0.24], [0, 0.18, 0]);
  box('stone', [W, GROUND_H, D], [0, GROUND_H / 2, 0]);
  box('plaster', [W + 0.06, EAVE_Y - GROUND_H, D + 0.06], [0, (EAVE_Y + GROUND_H) / 2, 0]);

  for (const side of [-1, 1]) gable(side * (W / 2 + 0.03), EAVE_Y, 0, D, RISE - 0.1, side); // flush with the upper walls

  // --- timber frame, all four sides ---
  const UP0 = GROUND_H + 0.42;       // the porch roof hides the storey line on the two public sides
  const midRail = (UP0 + EAVE_Y) / 2 - 0.55;
  function frame(wall, length, posts, { braces = [] } = {}) {
    for (const x of posts) wall.box('timber', [0.22, EAVE_Y - GROUND_H, 0.13], x, (EAVE_Y + GROUND_H) / 2, 0.07);
    wall.box('timber', [length + 0.2, 0.28, 0.17], 0, EAVE_Y - 0.14, 0.09);
    wall.box('timber', [length + 0.2, 0.26, 0.19], 0, UP0 - 0.12, 0.09);
    wall.box('timber', [length, 0.13, 0.12], 0, midRail, 0.065);
    for (const b of braces) wall.brace(...b);
  }

  onWall('front', (wall) => {
    frame(wall, W, [-4.2, -3.55, -2.55, -1.95, -0.95, -0.1, 2.05, 3.0, 4.2], {
      braces: [[2.12, EAVE_Y - 0.25, 4.1, UP0 + 0.1], [-4.15, UP0 + 0.1, -3.62, EAVE_Y - 0.3]],
    });
    const y = midRail + 0.8;
    casement(wall, -3.05, y, 0.72, 1.2);
    casement(wall, -1.45, y, 0.72, 1.2);
    casement(wall, 0.5, y, 0.76, 1.24);
    casement(wall, 1.48, y, 0.76, 1.24);
    // ground storey, under the porch
    for (const x of [-4.2, -1.75, 0.2, 2.9, 4.2]) wall.box('timber', [0.24, GROUND_H, 0.16], x, GROUND_H / 2, 0.08);
    wall.box('timber', [W, 0.24, 0.18], 0, 2.72, 0.09);
    casement(wall, -3.0, 1.72, 1.5, 1.4, 4, 4);
    casement(wall, -0.78, 1.72, 1.25, 1.4, 4, 4);
    wall.box('plank', [2.2, 0.9, 0.08], -3.0, 0.5, 0.04);
    wall.box('plank', [1.7, 0.9, 0.08], -0.78, 0.5, 0.04);
    doubleDoor(wall, 1.5);
  });

  onWall('right', (wall) => { // x runs from the front corner (-D/2) to the back
    frame(wall, D, [-3.3, -2.35, -1.05, 1.05, 2.3, 3.3], { braces: [[2.35, UP0, 3.25, EAVE_Y - 0.25]] });
    const y = midRail + 0.8;
    casement(wall, -0.5, y, 0.82, 1.3);
    casement(wall, 0.5, y, 0.82, 1.3);
    // gable: collar, king post, struts and the small attic window
    wall.box('timber', [D * 0.62, 0.2, 0.15], 0, EAVE_Y + 1.42, 0.08);
    wall.box('timber', [0.2, 1.1, 0.14], 0, EAVE_Y + RISE - 0.85, 0.07);
    casement(wall, 0, EAVE_Y + 2.1, 0.62, 1.0, 2, 3);
    for (const s of [-1, 1]) {
      wall.box('timber', [0.19, 1.4, 0.13], s * 1.1, EAVE_Y + 0.7, 0.07);
      wall.box('timber', [0.19, 1.45, 0.13], s * 0.5, EAVE_Y + 2.15, 0.07);
      wall.brace(s * 2.75, EAVE_Y + 0.1, s * 1.15, EAVE_Y + 1.35);
      wall.brace(s * 1.45, EAVE_Y + 1.5, s * 0.55, EAVE_Y + 2.5);
    }
    for (const x of [-3.3, -0.35, 3.3]) wall.box('timber', [0.24, GROUND_H, 0.16], x, GROUND_H / 2, 0.08);
    wall.box('timber', [D, 0.24, 0.18], 0, 2.72, 0.09);
    doubleDoor(wall, -1.75);
    casement(wall, 1.5, 1.75, 1.35, 1.3, 4, 4);
  });

  // Inferred sides: same frame, few openings.
  onWall('back', (wall) => {
    frame(wall, W, [-4.2, -2.1, 0, 2.1, 4.2], { braces: [[-4.1, UP0, -2.2, EAVE_Y - 0.25], [4.1, UP0, 2.2, EAVE_Y - 0.25]] });
    casement(wall, -1.05, midRail + 0.8, 0.76, 1.2);
    casement(wall, 1.05, midRail + 0.8, 0.76, 1.2);
    casement(wall, -2.4, 1.75, 1.0, 1.1);
  });
  onWall('left', (wall) => {
    frame(wall, D, [-3.3, -1.1, 1.1, 3.3], { braces: [[-3.2, UP0, -1.2, EAVE_Y - 0.25], [3.2, UP0, 1.2, EAVE_Y - 0.25]] });
    wall.box('timber', [D * 0.62, 0.2, 0.15], 0, EAVE_Y + 1.42, 0.08);
    wall.box('timber', [0.2, RISE - 0.5, 0.13], 0, EAVE_Y + (RISE - 0.5) / 2, 0.07);
    casement(wall, 0, midRail + 0.8, 0.76, 1.2);
  });

  gableRoof({ w: W, d: D, eaveY: EAVE_Y, rise: RISE, overhang: OVERHANG });

  // --- chimney ---
  box('stone', [0.95, 3.6, 0.85], [-2.55, EAVE_Y + RISE - 0.7, 0.45]);
  box('stone', [1.15, 0.2, 1.05], [-2.55, EAVE_Y + RISE + 1.12, 0.45]);
  box('iron', [0.6, 0.06, 0.5], [-2.55, EAVE_Y + RISE + 1.24, 0.45]);

  // --- wrap-around porch: hipped where the two roofs meet at the front corner ---
  const wx = W / 2 + 0.05; const wz = D / 2 + 0.05;
  const px = wx + PORCH.side; const pz = wz + PORCH.front;
  const back = -D / 2 - 0.1; const left = -W / 2 - 0.3;
  slates([left, PORCH.topY, wz], [wx, PORCH.topY, wz], [left, PORCH.edgeY, pz], [px, PORCH.edgeY, pz], 0.29);
  slates([wx, PORCH.topY, wz], [wx, PORCH.topY, back], [px, PORCH.edgeY, pz], [px, PORCH.edgeY, back], 0.29);
  beam([wx, PORCH.topY + 0.06, wz], [px, PORCH.edgeY + 0.07, pz], 0.14, 0.2);
  beam([left, PORCH.edgeY - 0.1, pz - 0.12], [px, PORCH.edgeY - 0.1, pz - 0.12], 0.22, 0.2);
  beam([px - 0.12, PORCH.edgeY - 0.1, pz], [px - 0.12, PORCH.edgeY - 0.1, back], 0.22, 0.2);
  for (let x = left + 0.2; x < wx; x += 0.72) beam([x, PORCH.topY - 0.1, wz], [x, PORCH.edgeY - 0.06, pz], 0.1, 0.09);
  for (let z = back + 0.2; z < wz; z += 0.72) beam([wx, PORCH.topY - 0.1, z], [px, PORCH.edgeY - 0.06, z], 0.1, 0.09);

  const postZ = pz - 0.14; const postX = px - 0.14;
  post(-4.35, postZ, [[1, 0]], PORCH.edgeY);
  post(-1.8, postZ, [[1, 0], [-1, 0]], PORCH.edgeY);
  post(2.7, postZ, [[-1, 0]], PORCH.edgeY);
  post(postX, postZ, [[-1, 0], [0, -1]], PORCH.edgeY);
  post(postX, -0.6, [[0, 1], [0, -1]], PORCH.edgeY);
  post(postX, back + 0.2, [[0, 1]], PORCH.edgeY);

  // --- lanterns: iron cage around a warm core ---
  for (const [x, z] of [[-3.1, postZ], [2.7, postZ + 0.25], [postX, 0.9]]) lantern(x, PORCH.edgeY - 0.62, z);

  // --- hanging sign on the front corner, reading toward the street ---
  const signY = 3.25; const signZ = postZ + 0.62;
  box('timber', [0.24, 1.15, 0.24], [postX, PORCH.edgeY + 0.45, postZ]);
  beam([postX, signY + 0.62, postZ - 0.1], [postX, signY + 0.62, postZ + 1.35], 0.1, 0.1);
  beam([postX, signY + 0.05, postZ + 0.1], [postX, signY + 0.6, postZ + 0.62], 0.07, 0.07);
  for (const z of [signZ - 0.45, signZ + 0.45]) box('iron', [0.025, 0.32, 0.025], [postX, signY + 0.43, z]);
  box('plank', [0.09, 0.62, 1.24], [postX, signY, signZ]);
  for (const s of [-1, 1]) push('sign', new THREE.PlaneGeometry(1.16, 0.56), [postX + s * 0.048, signY, signZ], [0, (s * Math.PI) / 2, 0]);

  // --- yard furniture ---
  function table(x, z, yaw) {
    const c = Math.cos(yaw); const s = Math.sin(yaw);
    const at = (lx, ly, lz) => [x + lx * c + lz * s, ly, z - lx * s + lz * c];
    for (let i = -2; i <= 2; i++) box('plank', [2.1, 0.06, 0.155], at(0, 0.76, i * 0.165), [0, yaw, 0]);
    for (const e of [-0.78, 0.78]) {
      box('timber', [0.1, 0.72, 0.12], at(e, 0.37, 0), [0, yaw, 0]);
      box('timber', [0.12, 0.08, 0.72], at(e, 0.69, 0), [0, yaw, 0]);
      box('timber', [0.12, 0.08, 0.66], at(e, 0.05, 0), [0, yaw, 0]);
    }
    box('timber', [1.56, 0.09, 0.06], at(0, 0.36, 0), [0, yaw, 0]);
    for (const b of [-0.78, 0.78]) {
      box('plank', [1.9, 0.06, 0.28], at(0, 0.46, b), [0, yaw, 0]);
      for (const e of [-0.72, 0.72]) box('timber', [0.09, 0.44, 0.24], at(e, 0.22, b), [0, yaw, 0]);
    }
    cylinder('lamp', 0.035, 0.04, 0.12, at(0.3, 0.85, 0.05), 8);
    cylinder('plank', 0.055, 0.05, 0.13, at(-0.4, 0.855, 0.14), 8);
  }
  table(-2.75, pz + 0.95, 0.05);
  table(1.0, pz + 1.15, -0.04);

  barrel(px + 0.1, -1.75); barrel(px + 0.15, -2.6, 0.95);
  barrel(-4.75, D / 2 + 0.55, 0.95);

  // planter beside the barrels
  cylinder('stone', 0.36, 0.3, 0.5, [px + 0.05, 0.25, -3.35], 12);
  for (let i = 0; i < 16; i++) {
    const a = rng() * Math.PI * 2; const r = rng() * 0.28;
    push('leaf', new THREE.IcosahedronGeometry(0.1 + rng() * 0.09, 0), [px + 0.05 + Math.cos(a) * r, 0.55 + rng() * 0.26, -3.35 + Math.sin(a) * r], [rng() * 3, rng() * 3, 0]);
  }

  // two steps at the gable door, and the chalkboard by the corner
  box('stone', [0.95, 0.14, 2.3], [W / 2 + 0.55, 0.07, 1.75]);
  box('stone', [0.55, 0.28, 2.1], [W / 2 + 0.35, 0.14, 1.75]);
  const board = { x: px + 0.35, z: pz - 0.55, yaw: 0.72 };
  for (const s of [-1, 1]) {
    const e = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), board.yaw)
      .multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -s * 0.2)));
    const ox = Math.sin(board.yaw) * s * 0.13; const oz = Math.cos(board.yaw) * s * 0.13;
    box('timber', [0.8, 1.2, 0.05], [board.x + ox, 0.6, board.z + oz], [e.x, e.y, e.z]);
    if (s > 0) push('chalk', new THREE.PlaneGeometry(0.66, 1.0), [board.x + ox * 1.28, 0.62, board.z + oz * 1.28], [e.x, e.y, e.z]);
  }

  // --- low iron railing at the far end of the yard ---
  const railX = left - 0.05;
  for (let z = pz - 0.1; z <= pz + 1.75; z += 0.16) box('iron', [0.022, 0.86, 0.022], [railX, 0.45, z]);
  for (const y of [0.18, 0.82]) box('iron', [0.035, 0.035, 1.9], [railX, y, pz + 0.82]);

  const sign = signMaterial([['灰石旅宿', `700 104px ${SERIF}`, 104], ['GREYSTONE INN', `600 42px ${SERIF}`, 194]], { background: '#4a3524', ink: '#e6cf9c', border: '#a88652' });
  const chalk = signMaterial(
    [['本日', `600 60px ${SERIF}`, 90], ['招牌燉肉餐', `500 52px ${SERIF}`, 200], ['安神花草茶', `500 52px ${SERIF}`, 285], ['住宿 600 Col', `500 46px ${SERIF}`, 400]],
    { background: '#1d2321', ink: '#d9ddd6', border: '#2c3431', width: 340, height: 512 });
  const root = build('greystone_inn', material, { sign, chalk });
  root.add(warmLight([2.7, 2.35, pz + 0.1])); // the warm pool under the porch corner
  return root;
}
