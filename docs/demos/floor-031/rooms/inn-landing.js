/**
 * The first floor of the Greystone Inn: a corridor with five doors, between the hall (house-rooms.js) and the player's room (guest-room.js).
 * One comes up by walking on the stairs of the hall and goes down by walking on the stairs here (`autos`). No windows, so it is right by day and by night.
 * Room space as in interiors.js: metres, floor at y = 0, the stairs beyond the +z wall. What the doors say is in quests/night-visit.js. ai_assisted: true
 */
import * as THREE from 'three';
import { SERIF } from '../assets/architecture/building-kit.js';
import { move } from '../assets/architecture/stonework.js';
import { makeCanvas, makeTexture } from '../assets/vegetation/forest.js';
import { candle, drape, inside, pegs, rug, shell } from './house-rooms.js';

const SIZE = { w: 3.8,   // wide enough for the camera behind somebody at a door
   d: 13.4, h: 2.9 };
const FRONT = SIZE.d / 2;
const STAIRS = { x: 0, w: 1.6, y0: 0, y1: 2.35 };
/** Number, wall, and how far down the corridor: in the middle between two posts. */
const DOORS = [[1, 'left', 3.35], [2, 'right', 3.35], [3, 'left', -3.35], [4, 'right', -3.35], [5, 'back', 0]];
const along = (side, z) => (side === 'left' ? -z : z);   // on a wall frame of inside()
const facing = { left: Math.PI / 2, right: -Math.PI / 2, back: 0 };
const before = (side, z, gap) => (side === 'back' ? { x: 0, z: -FRONT + gap } : { x: (side === 'left' ? -1 : 1) * (SIZE.w / 2 - gap), z });

function draw(kit) {
  const { w, d, h } = SIZE; shell(kit, SIZE, { frame: false, beams: 2.23, holes: { front: STAIRS } });
  for (const [, side, z] of DOORS) inside(kit, SIZE, side, (on) => {
    const x = along(side, z); on.box('soot', [0.98, 2.1, 0.02], x, 1.05, 0.012);
    for (let i = 0; i < 4; i++) on.box('plank', [0.235, 2.08, 0.06], x + (i - 1.5) * 0.24, 1.05, 0.05);
    for (const y of [0.42, 1.68]) on.box('iron', [0.86, 0.06, 0.018], x, y, 0.09);
    for (const s of [-1, 1]) on.box('timber', [0.15, 2.24, 0.15], x + s * 0.56, 1.12, 0.075); on.box('timber', [1.42, 0.17, 0.18], x, 2.24, 0.09); on.box('timber', [1.0, 0.03, 0.14], x, 0.015, 0.07);
    on.box('iron', [0.09, 0.2, 0.02], x + 0.37, 1.06, 0.09); kit.push('brass', new THREE.TorusGeometry(0.04, 0.009, 6, 14), [x + 0.37, 1.03, 0.115]);
  });
  for (const side of ['left', 'right']) inside(kit, SIZE, side, (on) => {
    for (let i = 0; i <= 6; i++) on.box('timber', [0.17, h, 0.1], Math.min(d / 2 - 0.09, Math.max(0.09 - d / 2, -d / 2 + (i * d) / 6)), h / 2, 0.05);
    on.box('timber', [d, 0.18, 0.1], 0, h - 0.09, 0.05);
    for (const [a, b] of [[-6.7, -4.05], [-2.65, 2.65], [4.05, 6.7]]) on.box('timber', [b - a, 0.07, 0.05], side === 'left' ? -(a + b) / 2 : (a + b) / 2, 0.98, 0.03);
  });
  // lanterns close under the ceiling, or they get between the camera and whoever stands at a door; a long runner, a stand with a candle, somebody's coats
  for (const z of [5.1, 0.5, -4.2]) kit.lantern(0, 2.46, z);
  for (const z of [3.7, -0.6, -4.6]) rug(kit, 5, 0, z, 1.3, 4.1);
  kit.within(move(w / 2 - 0.24, 0, 0.5), () => { kit.box('crate', [0.36, 0.04, 0.72], [0, 0.8, 0]); for (const x of [-0.13, 0.13]) for (const z of [-0.3, 0.3]) kit.box('timber', [0.05, 0.78, 0.05], [x, 0.39, z]); candle(kit, 0, 0.82, -0.18); kit.push('barrel', new THREE.LatheGeometry([[0, 0], [0.05, 0], [0.08, 0.09], [0.04, 0.18], [0.055, 0.22]].map((p) => new THREE.Vector2(...p)), 12), [0, 0.82, 0.16]); for (let i = 0; i < 7; i++) { const a = i * 0.9; kit.beam([0, 1.0, 0.16], [Math.cos(a) * 0.07, 1.24 + (i % 3) * 0.05, 0.16 + Math.sin(a) * 0.09], 0.006, 0.006, 'rope'); kit.push(i % 2 ? 'canvas' : 'flame', new THREE.IcosahedronGeometry(0.018, 0), [Math.cos(a) * 0.07, 1.25 + (i % 3) * 0.05, 0.16 + Math.sin(a) * 0.09]); } });
  inside(kit, SIZE, 'left', (on) => pegs(kit, on, -0.35, [4, 11]));
  // the stairs, down to the hall
  const top = FRONT + 0.3; kit.box('plank', [STAIRS.w, 0.08, 0.34], [0, -0.04, FRONT + 0.15]);
  for (const s of [-1, 1]) { kit.box('timber', [0.16, 2.4, 0.42], [s * (STAIRS.w / 2 + 0.03), 1.2, FRONT + 0.13]); kit.box('plaster', [0.2, h + 2.4, 2.7], [s * (STAIRS.w / 2 + 0.1), h / 2 - 1.2, top + 1.3]); kit.beam([s * (STAIRS.w / 2 - 0.06), 0.95, top], [s * (STAIRS.w / 2 - 0.06), -1.1, top + 2.4], 0.06, 0.08); }
  kit.box('timber', [STAIRS.w + 0.4, 0.2, 0.42], [0, STAIRS.y1 + 0.05, FRONT + 0.13]);
  for (let i = 0; i < 8; i++) { kit.box('plank', [STAIRS.w, 0.05, 0.34], [0, -0.25 * (i + 1) - 0.025, top + 0.15 + i * 0.3]); kit.box('timber', [STAIRS.w, 0.22, 0.03], [0, -0.25 * i - 0.17, top + 0.005 + i * 0.3]); }
  kit.box('plaster', [STAIRS.w + 0.4, h + 2.4, 0.2], [0, h / 2 - 1.2, top + 2.6]); kit.box('plank', [STAIRS.w + 0.4, 0.08, 2.8], [0, h + 0.02, top + 1.3]);
}

/** Brass numbers beside the doors, and Lin Mo's name on his. */
function start(scene) {
  const canvas = makeCanvas(1024); canvas.height = 192; const c = canvas.getContext('2d'); c.textAlign = 'center';
  DOORS.forEach(([n], i) => {
    const shine = c.createLinearGradient(i * 192, 0, i * 192 + 192, 192); shine.addColorStop(0, '#a98a4c'); shine.addColorStop(0.5, '#7d5d2b'); shine.addColorStop(1, '#957540'); c.fillStyle = shine; c.fillRect(i * 192, 0, 192, 192); c.strokeStyle = '#5e4520'; c.lineWidth = 8; c.strokeRect(i * 192 + 12, 12, 168, 168);
    c.fillStyle = '#1d1306'; c.font = `700 130px ${SERIF}`; c.fillText(n, i * 192 + 96, 142);
  });
  const print = makeTexture(canvas, THREE.SRGBColorSpace); const metal = new THREE.MeshStandardMaterial({ map: print, roughness: 0.42, metalness: 0.45 });
  const tag = makeCanvas(256); tag.height = 96; const t = tag.getContext('2d'); t.fillStyle = '#e8dab6'; t.fillRect(0, 0, 256, 96); t.fillStyle = '#33261a'; t.font = `700 60px ${SERIF}`; t.textAlign = 'center'; t.fillText('林默', 128, 70);
  const name = makeTexture(tag, THREE.SRGBColorSpace); const paper = new THREE.MeshStandardMaterial({ map: name, roughness: 0.95 });
  const made = []; const hang = (material, wide, high, side, z, dx, y, off) => {
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(wide, high), material); const spot = before(side, z, off); const a = facing[side];
    mesh.position.set(spot.x + Math.cos(a) * dx, y, spot.z - Math.sin(a) * dx); mesh.rotation.y = a; scene.add(mesh); made.push(mesh.geometry); return mesh;
  };
  DOORS.forEach(([, side, z], i) => { const { uv } = hang(metal, 0.2, 0.2, side, z, 0, 1.86, 0.086).geometry.attributes; for (let k = 0; k < uv.count; k++) uv.setX(k, ((i + uv.getX(k)) * 192) / 1024); });
  hang(paper, 0.3, 0.11, 'left', DOORS[0][2], 0, 1.52, 0.086);
  return { things: [], setIntel() {}, track: () => null, update() {}, dispose() { for (const one of [...made, metal, paper, print, name]) one.dispose(); } };
}

export const INN_LANDING = {
  door: { x: 0, z: FRONT - 0.9 }, closed: true, draw, start, seed: 31154, stone: 0xb7b2a9, fog: [0x17130f, 0.012], sky: [0xc7cdd2, 0x5a4a3a, 1.05], environment: 0.1,
  ways: [{ x: 0, y: 0, z: FRONT - 0.75, yaw: Math.PI, to: 'greystone-inn', hidden: true }, { ...before('left', DOORS[2][2], 1.1), y: 0, yaw: 0, to: 'guest-room', hidden: true }],
  steps: DOORS.map(([n, side, z]) => ({ step: `room-${n}`, ...before(side, z, 0.6), reach: 1.15 })),
  autos: [{ x: 0, z: FRONT + 1.3, r: 0.75, to: 'greystone-inn' }],
  view: { position: [0.7, 1.9, FRONT - 0.6], target: [0, 1.2, -2] },
  clamp(p) { p.set(Math.min(SIZE.w / 2 - 0.3, Math.max(0.3 - SIZE.w / 2, p.x)), Math.min(SIZE.h - 0.4, Math.max(0.4, p.y)), Math.min(FRONT - 0.3, Math.max(0.3 - FRONT, p.z))); },
  lamps: () => [{ at: [0, 2.1, 5.1], intensity: 13, distance: 8, colour: 0xffb977 }, { at: [0, 2.1, 0.5], intensity: 14, distance: 8, colour: 0xffb977 }, { at: [0, 2.1, -4.2], intensity: 13, distance: 8, colour: 0xffb977 }, { at: [0, -0.2, FRONT + 1.7], intensity: 9, distance: 5, colour: 0xffa860 }],
};
