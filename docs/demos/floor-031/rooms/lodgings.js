/**
 * Two of the four places to sleep on Floor 31 (quests/lodging.js): the common bunk room in the slum and the guest room by the north
 * gate that looks at the citadel. Strangers do not sleep in the citadel itself: its gate opens on the word of Shen Shuang (README of the floor). The inn is in guest-room.js, the camp outside the south gate in assets/landscape/night-camp.js.
 * Drawn from the words of quest-main-twin-crest.md; there are no pictures. Room space as in house-rooms.js. ai_assisted: true
 */
import * as THREE from 'three';
import { bed, books, candle, chest, drape, hearth, inside, lathe, mug, pegs, person, plate, pot, room, rug, sack, shell, stool, table, window, day, fire, lampLight, lamp, move } from './house-rooms.js';

// ---------- the bunk room ----------

const BUNK = { w: 8.2, d: 6.6, h: 2.6 };
const ROWS = [-2.15, -0.55, 1.05];

/** A straw mattress on boards, head at -x; `sleeper`: somebody lies under the cover. */
function pallet(kit, cover, sleeper) {
  for (const z of [-0.36, 0, 0.36]) kit.box('plank', [1.95, 0.05, 0.3], [0, 0.12, z], [0, (kit.rng() - 0.5) * 0.02, 0]); for (const x of [-0.75, 0.75]) kit.box('timber', [0.09, 0.1, 1.05], [x, 0.05, 0]);
  const straw = new THREE.SphereGeometry(0.5, 14, 6); straw.scale(1.92, 0.24, 0.98); kit.push('rope', straw, [0, 0.2, 0]);
  const pillow = new THREE.SphereGeometry(0.2, 10, 6); pillow.scale(0.75, 0.42, 1.35); kit.push('canvas', pillow, [-0.72, 0.33, 0]);
  if (!sleeper) { drape(kit, cover, (u, v) => { const z = (v - 0.5) * 1.06; return [-0.32 + u * 1.25, 0.335 - z * z * 0.5 - Math.max(0, u - 0.8) * 0.5 + Math.sin(u * 13 + v * 5) * 0.012, z]; }, 12, 8); return; }
  // shoulders, hips and feet under one blanket, a head on the pillow turned to the wall
  const body = (x) => 0.2 * Math.exp(-(((x + 0.32) / 0.24) ** 2)) + 0.17 * Math.exp(-(((x - 0.12) / 0.3) ** 2)) + 0.12 * Math.exp(-(((x - 0.72) / 0.16) ** 2)) + 0.06;
  drape(kit, cover, (u, v) => { const x = -0.55 + u * 1.5; const z = (v - 0.5) * 1.0; return [x, 0.3 + body(x) * Math.max(0, 1 - (z / 0.36) ** 2) - Math.max(0, Math.abs(z) - 0.3) * 0.7 + Math.sin(u * 17 + v * 7) * 0.008, z]; }, 22, 12);
  const head = new THREE.SphereGeometry(0.115, 12, 9); kit.push('timber', head, [-0.72, 0.45, 0.02]);
}

function drawBunk(kit) {
  const { w, d, h } = BUNK; shell(kit, BUNK, { wall: 'crate', frame: false, floor: 'plank', beams: 1.3 });
  for (const side of ['back', 'left', 'right']) inside(kit, BUNK, side, (on, length) => {
    const n = Math.round(length / 0.27); for (let i = 0; i < n; i++) on.box(i % 5 === 2 ? 'timber' : 'plank', [0.245, h - kit.rng() * 0.07, 0.035], -length / 2 + ((i + 0.5) * length) / n, h / 2, 0.02 + kit.rng() * 0.012, (kit.rng() - 0.5) * 0.012);
    on.box('timber', [length, 0.1, 0.07], 0, 1.3, 0.06);
  });
  for (const s of [-1, 1]) ROWS.forEach((z, i) => {
    const taken = (s < 0 && i !== 1) || (s > 0 && i === 0);
    kit.within(move(s * (w / 2 - 1.12), 0, z, s < 0 ? 0 : Math.PI), () => pallet(kit, [5, 9, 12, 7, 14, 10][i + (s > 0 ? 3 : 0)], taken));
    // a peg and what its owner has left there
    if (taken) kit.within(move(s * (w / 2 - 0.35), 0, z + s * 0.62), () => sack(kit, 0, 0, 0, 0.2));
  });
  // sheets on ropes between the places; they stop short of the aisle
  for (const s of [-1, 1]) for (const [i, z] of [[0, -1.35], [1, 0.25]]) {
    kit.beam([s * w / 2, 1.95, z], [s * 1.5, 1.92, z], 0.012, 0.012, 'rope'); kit.box('timber', [0.07, h, 0.07], [s * 1.5, h / 2, z]);
    const long = i === 0 ? 2.1 : 1.35; drape(kit, (i * 5 + (s > 0 ? 3 : 8)) % 12 + 4, (u, v) => [s * (w / 2 - 0.12 - u * long), 1.93 - v * (1.3 + (i ? 0.2 : 0)) - Math.sin(u * Math.PI) * 0.03, z + Math.sin(u * 15 + i) * 0.05 * (0.3 + v)], 22, 8);
  }
  // stove in the middle of the back wall, washing over it
  kit.within(move(0, 0, -d / 2 + 0.65), () => {
    kit.push('iron', new THREE.CylinderGeometry(0.3, 0.34, 0.85, 14), [0, 0.56, 0]); kit.box('ember', [0.26, 0.15, 0.03], [0, 0.46, 0.33]); kit.push('iron', new THREE.CylinderGeometry(0.08, 0.08, h - 0.9, 8), [0, 0.95 + (h - 0.9) / 2, 0]); pot(kit, 0.02, 0.98, 0.04, 0.9);
    for (const a of [0.5, 2.6, 4.7]) kit.box('iron', [0.06, 0.16, 0.06], [Math.cos(a) * 0.24, 0.08, Math.sin(a) * 0.24]); kit.box('stone', [1.1, 0.05, 1], [0, 0.02, 0.05]);
    for (let i = 0; i < 6; i++) kit.push('timber', new THREE.CylinderGeometry(0.05, 0.06, 0.42, 7).rotateX(Math.PI / 2), [0.75 + (i % 3) * 0.13, 0.07 + Math.floor(i / 3) * 0.12, -0.2]);
  });
  // the drain runs under this house: an iron grate in the floor, cold light from below
  kit.within(move(-0.95, 0, d / 2 - 0.75), () => { for (const s of [-1, 1]) { kit.box('stone', [1.1, 0.07, 0.14], [0, 0.03, s * 0.44]); kit.box('stone', [0.14, 0.07, 1], [s * 0.5, 0.03, 0]); } kit.box('soot', [0.9, 0.02, 0.8], [0, 0.012, 0]); for (let i = 0; i < 6; i++) kit.box('iron', [0.045, 0.045, 0.8], [-0.36 + i * 0.145, 0.045, 0]); kit.box('iron', [0.9, 0.03, 0.06], [0, 0.055, 0]); });
  // the keeper's corner by the door: a crate for a desk, the cash box, blankets for hire
  kit.within(move(2.75, 0, d / 2 - 0.8, -0.12), () => { kit.crate(0, 0, 0, 0.72, 0.05); candle(kit, -0.2, 0.72, 0.1); kit.box('iron', [0.26, 0.14, 0.18], [0.14, 0.79, -0.08]); kit.box('canvas', [0.24, 0.015, 0.3], [-0.12, 0.73, -0.18], [0, 0.3, 0]); });
  inside(kit, BUNK, 'right', (on) => { on.box('plank', [1.1, 0.05, 0.34], -2.45, 1.5, 0.19); for (let i = 0; i < 4; i++) drape(kit, [6, 11, 8, 13][i], (u, v) => [-2.75 + (i % 2) * 0.5 + u * 0.44, 1.6 + Math.floor(i / 2) * 0.13 + Math.sin(v * Math.PI) * 0.045, 0.06 + v * 0.3], 4, 6); });
  inside(kit, BUNK, 'front', (on) => { window(kit, on, 3.2, 1.55, 0.6, 0.55); });
  inside(kit, BUNK, 'back', (on) => { for (const x of [-2.6, 2.6]) { window(kit, on, x, 1.75, 0.7, 0.5); on.box('plank', [1.05, 0.13, 0.03], x, 1.8, 0.2, 0.22); } });
  basin(kit, 1.35, -d / 2 + 0.6); rug(kit, 10, 0, 0.5, 1.1, 2.4); kit.barrel(3.75, 2.05, 0.7); lamp(kit, 0, -1.1, h, 0.12);
}

// ---------- the guest room with a view ----------

const SUITE = { w: 9, d: 7.2, h: 3.7 };

/** What the great window shows: the citadel over the town wall, a picture taken in this very world from (24, 14, -66). */
const VIEW_PICTURE = new URL('../castle-view.webp', import.meta.url);
export function vistaTexture() {
  const texture = new THREE.TextureLoader().load(VIEW_PICTURE.href, undefined, undefined, () => console.warn('Floor 31: the view from the guest room did not load.'));
  texture.colorSpace = THREE.SRGBColorSpace; texture.anisotropy = 8; return texture;
}

/** Bed with posts, a canopy and curtains; along z, head at -z. */
function greatBed(kit, wool) {
  const w = 1.7; const l = 2.15; bed(kit, wool, w, l);
  for (const x of [-1, 1]) for (const z of [-1, 1]) { const at = [x * (w / 2 + 0.03), 0, z * (l / 2 + 0.02)]; lathe(kit, 'timber', [[0.07, 0], [0.07, 0.7], [0.045, 0.78], [0.055, 1.4], [0.04, 2.2], [0.07, 2.28], [0, 2.4]], at, 10); }
  for (const z of [-1, 1]) kit.box('timber', [w + 0.24, 0.12, 0.08], [0, 2.3, z * (l / 2 + 0.02)]); for (const x of [-1, 1]) kit.box('timber', [0.08, 0.12, l + 0.2], [x * (w / 2 + 0.03), 2.3, 0]);
  drape(kit, wool, (u, v) => [(u - 0.5) * (w + 0.1), 2.36 + Math.sin(u * Math.PI) * 0.05 + Math.sin(v * 9) * 0.008, (v - 0.5) * (l + 0.1)], 8, 10);
  for (const x of [-1, 1]) for (const [z0, z1] of [[-l / 2, -l / 2 + 0.42], [l / 2 - 0.36, l / 2]]) drape(kit, wool, (u, v) => [x * (w / 2 + 0.07) + Math.sin(u * 19) * 0.045, 2.26 - v * 1.98, z0 + (z1 - z0) * u], 14, 6);
  drape(kit, wool, (u, v) => [(u - 0.5) * w, 2.26 - v * 1.6, -l / 2 - 0.02 + Math.sin(u * 30) * 0.03], 24, 5);   // behind the head
  for (const x of [-0.42, 0.42]) { const pillow = new THREE.SphereGeometry(0.22, 12, 7); pillow.scale(1.5, 0.5, 0.95); kit.push('canvas', pillow, [x, 0.68, -l / 2 + 0.36], [0.15, 0, 0]); }
}

function drawSuite(kit) {
  const { w, d, h } = SUITE; shell(kit, SUITE, { wall: 'stone', frame: false, beams: 1.45 });
  // panelling up to the chest
  for (const side of ['back', 'left', 'right', 'front']) inside(kit, SUITE, side, (on, length) => {
    const n = Math.round(length / 0.62); for (let i = 0; i < n; i++) { const x = -length / 2 + ((i + 0.5) * length) / n; if (side === 'front' && Math.abs(x) < 1.05) continue; if (side === 'back' && x > -0.4 && x < 3.9) continue; on.box('plank', [length / n - 0.09, 0.95, 0.03], x, 0.62, 0.03); on.box('timber', [0.08, 1.05, 0.06], x + length / n / 2, 0.6, 0.04); }
    if (side !== 'front' && side !== 'back') on.box('timber', [length, 0.09, 0.1], 0, 1.16, 0.05);
  });
  // the great window: three lights with a pointed head, a seat under it
  inside(kit, SUITE, 'back', (on) => {
    const at = 1.75; const wide = 1.12; const low = 0.72; const tall = 2.15;
    for (const i of [-1, 0, 1]) {
      const x = at + i * (wide + 0.16); const top = tall + (i ? 0 : 0.22); const g = new THREE.PlaneGeometry(wide, top); const uv = g.attributes.uv; for (let k = 0; k < uv.count; k++) uv.setXY(k, (i + 1 + uv.getX(k)) / 3, 0.02 + uv.getY(k) * (top / 2.42));
      kit.push('vista', g, [x, low + top / 2, 0.035]);
      for (const s of [-1, 1]) on.box('stone', [0.14, top + 0.12, 0.3], x + s * (wide / 2 + 0.07), low + top / 2, 0.15);
      on.box('stone', [wide + 0.28, 0.22, 0.3], x, low + top + 0.11, 0.15);
      for (const s of [-1, 1]) on.box('stone', [0.5, 0.16, 0.22], x + s * 0.36, low + top - 0.09, 0.13, s * -0.62);   // the pointed head
      for (const y of [0.55, 1.1, 1.65]) on.box('iron', [wide, 0.022, 0.03], x, low + y, 0.06); for (const dx of [-0.28, 0, 0.28]) on.box('iron', [0.02, top, 0.03], x + dx, low + top / 2, 0.06);
    }
    on.box('stone', [4.3, 0.12, 0.42], at, low - 0.06, 0.21); on.box('timber', [3.9, 0.42, 0.55], at, 0.21, 0.28); on.box('plank', [3.95, 0.05, 0.62], at, 0.45, 0.31);
    for (const [x, k] of [[0.75, 6], [1.75, 11], [2.75, 6]]) drape(kit, k, (u, v) => [x + (u - 0.5) * 0.92, 0.56 - (2 * u - 1) ** 6 * 0.05 - (2 * v - 1) ** 6 * 0.05, 0.06 + v * 0.52], 10, 8);
    for (const s of [-1, 1]) drape(kit, 4, (u, v) => [at + s * (2.02 + u * 0.42) + Math.sin(v * 2) * 0.03, 3.2 - v * 2.95, 0.22 + Math.sin(u * 20) * 0.055], 16, 6); on.box('iron', [5.2, 0.04, 0.04], at, 3.24, 0.24);
  });
  kit.within(move(-w / 2 + 1.35, 0, -d / 2 + 1.35), () => greatBed(kit, 4));
  kit.within(move(-w / 2 + 1.35, 0, 0.42, 0), () => chest(kit));
  inside(kit, SUITE, 'right', (on) => { hearth(kit, on, -0.4, h, { w: 2.1 }); for (const s of [-1, 1]) kit.within(move(-0.4 + s * 0.75, 1.67, 0.42), () => candle(kit, 0, 0, 0)); kit.within(move(-0.4, 3.05, 0.5), () => { drape(kit, 13, (u, v) => [(u - 0.5) * 0.85, 0.25 - v * 0.95 - Math.abs(u - 0.5) * 0.0, 0.02 + Math.sin(u * 8) * 0.01], 6, 6); kit.box('brass', [1, 0.04, 0.04], [0, 0.27, 0.02]); }); });
  // two chairs and a small table before the fire
  kit.within(move(2.05, 0, 0.45), () => { kit.push('crate', new THREE.CylinderGeometry(0.42, 0.42, 0.05, 20), [0, 0.68, 0]); lathe(kit, 'timber', [[0.24, 0], [0.2, 0.05], [0.06, 0.12], [0.07, 0.6], [0.14, 0.66]], [0, 0, 0], 12); kit.bottle(0.12, 0.705, -0.1, 1.25, 2); mug(kit, -0.14, 0.705, 0.1); mug(kit, 0.08, 0.705, 0.2); plate(kit, -0.17, 0.705, -0.14); });
  for (const [x, z, yaw] of [[2.2, 1.5, 2.75], [1.15, -0.35, 0.95]]) kit.within(move(x, 0, z, yaw), () => armchair(kit, 11));
  // writing desk under the left wall, with the map of the floor
  kit.within(move(-w / 2 + 0.55, 0, 2.1), () => { table(kit, 0.75, 1.55); kit.push('chart', new THREE.PlaneGeometry(0.95, 0.54).rotateX(-Math.PI / 2).rotateY(Math.PI / 2), [0.02, 0.772, 0.12]); candle(kit, -0.18, 0.76, -0.55); books(kit, -0.22, 0.12, 0.76, 0.66); stool(kit, 0.66, 0); });
  armourTree(kit, w / 2 - 0.65, 2.75); inside(kit, SUITE, 'front', (on) => { pegs(kit, on, -2.6, [8, 13, 5]); });
  kit.within(move(2.6, 0, d / 2 - 0.42, Math.PI), () => { kit.box('timber', [1.1, 1.95, 0.5], [0, 0.98, 0]); for (const s of [-1, 1]) { kit.box('plank', [0.5, 1.72, 0.04], [s * 0.265, 0.98, 0.26]); kit.box('brass', [0.03, 0.1, 0.03], [s * 0.05, 1.0, 0.29]); } kit.box('timber', [1.24, 0.1, 0.6], [0, 1.98, 0]); });   // wardrobe
  kit.push('rug', new THREE.PlaneGeometry(3.4, 2.5).rotateX(-Math.PI / 2), [1.1, 0.014, 0.55]); rug(kit, 4, -w / 2 + 2.75, -d / 2 + 1.5, 0.9, 2);
  kit.within(move(0, h - 0.95, 0.3), () => { kit.beam([0, 0.75, 0], [0, 0.1, 0], 0.025, 0.025, 'iron'); kit.push('iron', new THREE.TorusGeometry(0.5, 0.025, 6, 24).rotateX(Math.PI / 2), [0, 0, 0]); for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; kit.beam([0, 0.12, 0], [Math.cos(a) * 0.5, 0, Math.sin(a) * 0.5], 0.018, 0.018, 'iron'); candle(kit, Math.cos(a) * 0.5, 0.02, Math.sin(a) * 0.5); } });
}

/** Mail and helmet on a stand; plate armour is not for guests. */
function armourTree(kit, x, z) {
  kit.within(move(x, 0, z, -2.2), () => { for (const a of [0, 1.57]) kit.box('timber', [0.56, 0.07, 0.12], [0, 0.035, 0], [0, a, 0]); kit.box('timber', [0.07, 1.6, 0.07], [0, 0.8, 0]); kit.box('timber', [0.5, 0.06, 0.06], [0, 1.36, 0]);
    lathe(kit, 'steel', [[0.25, 0], [0.21, 0.2], [0.24, 0.5], [0.2, 0.62], [0.08, 0.68]], [0, 0.74, 0], 14); lathe(kit, 'steel', [[0.13, 0], [0.145, 0.14], [0.12, 0.25], [0, 0.31]], [0, 1.52, 0], 14); });
}
/** Wash bowl on a stool, with a bucket. */
function basin(kit, x, z) { stool(kit, x, z); lathe(kit, 'iron', [[0, 0.02], [0.13, 0.02], [0.2, 0.12], [0.21, 0.12], [0.14, 0], [0, 0]], [x, 0.49, z], 14); lathe(kit, 'barrel', [[0, 0], [0.12, 0], [0.16, 0.28], [0.15, 0.28], [0, 0.03]], [x + 0.42, 0, z + 0.1], 12); }

/** A padded chair, back at -z. */
function armchair(kit, cloth) {
  for (const x of [-1, 1]) { kit.box('timber', [0.07, 0.62, 0.07], [x * 0.31, 0.31, 0.27]); kit.box('timber', [0.07, 1.12, 0.07], [x * 0.31, 0.56, -0.29], [-0.08, 0, 0]); kit.box('timber', [0.08, 0.05, 0.62], [x * 0.31, 0.64, 0]); }
  kit.box('crate', [0.6, 0.1, 0.58], [0, 0.36, 0]);
  drape(kit, cloth, (u, v) => [(u - 0.5) * 0.58, 0.5 - (2 * u - 1) ** 6 * 0.07 - (2 * v - 1) ** 6 * 0.07, (v - 0.5) * 0.56], 10, 10);
  kit.box('crate', [0.58, 0.66, 0.05], [0, 0.78, -0.31], [-0.08, 0, 0]);
  drape(kit, cloth, (u, v) => [(u - 0.5) * 0.54, 1.08 - v * 0.6, -0.28 + v * 0.03 + 0.07 * (1 - (2 * u - 1) ** 6) * (1 - (2 * v - 1) ** 6)], 10, 10);
}

/** For interiors.js. The steps are those of quests/night-visit.js. */
export const LODGING_ROOMS = {
  'slum-bunk': room(BUNK, drawBunk, { seed: 31149, fog: [0x12100d, 0.02], sky: [0xb4bcc2, 0x4a3d30, 0.85], steps: [{ step: 'bed', x: 1.7, z: 1.15 }, { step: 'door', x: 0, z: BUNK.d / 2 - 1.5 }],
    lamps: () => [fire(0, -2.2, 14, 0.7), lampLight(0, 2, -0.7, 13), lampLight(2.6, 1.15, 2.4, 8), day(-2.6, -2.6, 1.7, 5), day(2.6, -2.6, 1.7, 5), { at: [-0.95, 0.35, 2.55], intensity: 2.6, distance: 3, colour: 0x8fd0c4 }],
    people: () => [person('townswoman', 3.25, 1.95, -1.1), person('ranger', -0.55, -1.75, 2.7)] }),
  'castle-view-room': room(SUITE, drawSuite, { seed: 31150, stone: 0xb9b3a8, steps: [{ step: 'bed', x: -2.05, z: -1.7 }, { step: 'door', x: 0, z: SUITE.d / 2 - 1.5 }],
    lamps: () => [fire(3.6, -0.4, 34), lampLight(0, 2.6, 0.3, 24), lampLight(-3.9, 1.3, 1.5, 7), { at: [1.75, 1.9, -2.7], intensity: 26, distance: 9, colour: 0xffdfb4 }] }),
};
