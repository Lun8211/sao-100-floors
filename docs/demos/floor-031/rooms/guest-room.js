/**
 * The player's room at the Greystone Inn at night, behind door 3 of inn-landing.js: here the sides of the main story come to see the winner of the trial (quests/night-visit.js).
 * There is no picture of it; it follows the hall below. A room of interiors.js: metres, floor at y = 0, the door in the +z wall, the window in the -z wall.
 * Door and window really open, onto a landing and onto the roofs of the town. ai_assisted: true
 */
import * as THREE from 'three';
import { createBuilder, mulberry32 } from '../assets/architecture/building-kit.js';
import { chest, move } from '../assets/architecture/stonework.js';
import { makeCanvas, makeTexture } from '../assets/vegetation/forest.js';
import { bed, books, candle, drape, inside, mug, pegs, rug, shell, stool, table } from './house-rooms.js';

const SIZE = { w: 5.8, d: 6.2, h: 2.9 };
const DOOR = { x: -1.35, w: 1.1, y0: 0, y1: 2.15 };
const WINDOW = { x: -0.75, w: 1.24, y0: 0.72, y1: 2.12 };
const FRONT = SIZE.d / 2; const BACK = -SIZE.d / 2;
/** Where everybody stands: the player when somebody comes in, and the way of the visitor from outside to the place where they talk. */
export const PLACES = {
  door: { player: { x: 0.05, z: -0.75 }, way: [{ x: DOOR.x, z: FRONT + 1.25 }, { x: DOOR.x, z: FRONT - 0.6 }, { x: -0.95, z: 1.05 }] },
  window: { player: { x: -0.35, z: 0.55 }, way: [{ x: WINDOW.x, z: BACK + 0.95 }] },
};

function draw(kit) {
  const { w, d, h } = SIZE; shell(kit, SIZE, { holes: { front: DOOR, back: WINDOW } });
  // door frame on both sides of the wall, then the landing
  for (const z of [FRONT - 0.04, FRONT + 0.34]) { for (const s of [-1, 1]) kit.box('timber', [0.16, 2.3, 0.12], [DOOR.x + s * (DOOR.w / 2 + 0.06), 1.15, z]); kit.box('timber', [DOOR.w + 0.44, 0.18, 0.14], [DOOR.x, 2.24, z]); }
  const end = FRONT + 0.3; for (let i = 0; i < 5; i++) kit.box('plank', [3.4, 0.08, 0.39], [DOOR.x, -0.04, end - 0.1 + i * 0.4]);
  kit.box('plaster', [3.6, h, 0.2], [DOOR.x, h / 2, end + 1.9]); for (const s of [-1, 1]) kit.box('plaster', [0.2, h, 2], [DOOR.x + s * 1.8, h / 2, end + 0.9]); kit.box('plank', [3.6, 0.08, 2], [DOOR.x, h + 0.04, end + 0.9]);
  kit.box('timber', [3.4, 0.2, 0.06], [DOOR.x, 0.1, end + 1.78]); kit.box('timber', [3.4, 0.12, 0.06], [DOOR.x, 1.1, end + 1.78]);
  // window frame and sill
  for (const s of [-1, 1]) { kit.box('timber', [0.12, WINDOW.y1 - WINDOW.y0 + 0.24, 0.4], [WINDOW.x + s * (WINDOW.w / 2 + 0.05), (WINDOW.y0 + WINDOW.y1) / 2, BACK - 0.13]); kit.box('timber', [WINDOW.w + 0.34, 0.12, 0.42], [WINDOW.x, s < 0 ? WINDOW.y0 - 0.05 : WINDOW.y1 + 0.05, BACK - 0.13]); }
  kit.box('timber', [WINDOW.w + 0.5, 0.06, 0.26], [WINDOW.x, WINDOW.y0 - 0.02, BACK + 0.1]);
  // bed in the back corner, chest at its foot, a small stand beside it
  kit.within(move(w / 2 - 0.72, 0, BACK + 1.2), () => bed(kit, 9, 1.15, 2.1)); kit.within(move(w / 2 - 0.72, 0, BACK + 2.75, Math.PI), () => chest(kit));
  kit.box('crate', [0.44, 0.05, 0.4], [1.28, 0.56, BACK + 0.36]); for (const x of [-1, 1]) for (const z of [-1, 1]) kit.box('timber', [0.05, 0.54, 0.05], [1.28 + x * 0.17, 0.27, BACK + 0.36 + z * 0.15]); candle(kit, 1.3, 0.585, BACK + 0.34);
  // writing table on the left wall with what a traveller needs
  kit.within(move(-w / 2 + 0.5, 0, -0.85), () => { table(kit, 0.72, 1.35); candle(kit, -0.1, 0.76, -0.42); mug(kit, 0.12, 0.76, 0.42); drape(kit, 14, (u, v) => [-0.12 + u * 0.32, 0.766, -0.12 + v * 0.36], 3, 3); }); stool(kit, -w / 2 + 1.12, -0.75);
  inside(kit, SIZE, 'left', (on) => { on.box('plank', [1.2, 0.04, 0.22], 0.85, 1.55, 0.11); books(kit, 0.32, 1.1, 1.57, 0.11); for (const x of [0.4, 1.3]) on.box('timber', [0.05, 0.16, 0.18], x, 1.46, 0.09); });
  inside(kit, SIZE, 'right', (on) => pegs(kit, on, 1.55, [4, 11]));
  // wash stand by the door
  kit.within(move(w / 2 - 0.42, 0, FRONT - 0.55), () => { kit.box('crate', [0.6, 0.05, 0.5], [0, 0.78, 0]); for (const x of [-1, 1]) for (const z of [-1, 1]) kit.box('timber', [0.06, 0.76, 0.06], [x * 0.24, 0.38, z * 0.19]); kit.push('steel', new THREE.LatheGeometry([[0, 0], [0.12, 0.01], [0.2, 0.1], [0.21, 0.1], [0.13, 0]].map((p) => new THREE.Vector2(...p)), 18), [0, 0.81, 0]); });
  rug(kit, 5, 0.1, 0.35, 1.9, 2.5);
}

/** The town at night from the first floor: roofs, a few windows still lit, the citadel on its rock. */
function nightView() {
  const canvas = makeCanvas(1024); canvas.height = 768; const c = canvas.getContext('2d'); const rng = mulberry32(31151);
  const sky = c.createLinearGradient(0, 0, 0, 560); sky.addColorStop(0, '#0c1629'); sky.addColorStop(0.6, '#1d2f4e'); sky.addColorStop(1, '#3a4f6f'); c.fillStyle = sky; c.fillRect(0, 0, 1024, 768);
  for (let i = 0; i < 130; i++) { c.fillStyle = `rgba(225,235,250,${0.2 + rng() * 0.6})`; const r = 0.6 + rng() * 1.1; c.fillRect(rng() * 1024, rng() * 380, r, r); }
  const moon = c.createRadialGradient(330, 170, 20, 330, 170, 190); moon.addColorStop(0, 'rgba(226,236,250,.95)'); moon.addColorStop(0.13, 'rgba(200,216,240,.4)'); moon.addColorStop(1, 'rgba(120,150,200,0)'); c.fillStyle = moon; c.fillRect(100, 0, 470, 400);
  c.fillStyle = '#f0f3f8'; c.beginPath(); c.arc(330, 170, 27, 0, 7); c.fill();
  const lit = (x, y, w, h) => { c.fillStyle = rng() < 0.5 ? '#e7a552' : '#c98a40'; c.fillRect(x, y, w, h); };
  c.fillStyle = '#16233a'; c.beginPath(); c.moveTo(560, 768);   // the rock and the towers of the citadel
  for (const [x, y] of [[560, 520], [612, 450], [640, 442], [640, 330], [652, 330], [652, 316], [690, 316], [690, 372], [742, 372], [742, 268], [766, 226], [790, 268], [790, 350], [858, 350], [858, 300], [900, 300], [900, 420], [948, 450], [1024, 540], [1024, 768]]) c.lineTo(x, y); c.fill();
  for (const [x, y] of [[664, 350], [762, 300], [764, 392], [820, 384], [874, 334]]) lit(x, y, 5, 9);
  for (const [base, tone, size] of [[560, '#111b2c', 120], [660, '#0a111d', 190]]) for (let x = -60; x < 1024;) {   // two rows of roofs
    const w = size * (0.8 + rng() * 0.6); const top = base - size * (0.42 + rng() * 0.3); const y = base + rng() * 24; c.fillStyle = tone;
    c.beginPath(); c.moveTo(x - 12, y); c.lineTo(x + w / 2, top); c.lineTo(x + w + 12, y); c.lineTo(x + w, 768); c.lineTo(x, 768); c.fill(); c.fillRect(x + w * 0.68, top - 10, size * 0.11, size * 0.4);
    if (rng() < 0.55) lit(x + w * (0.25 + rng() * 0.4), y + 14, size * 0.09, size * 0.13); x += w * 0.94;
  }
  return makeTexture(canvas, THREE.SRGBColorSpace);
}

const ease = (now, to, step) => now + Math.max(-step, Math.min(step, to - now));
/** What moves: the door, both wings of the window, the light. */
function start(scene) {
  const room = scene.children.find((child) => child.name.startsWith('room_')); const part = (name) => room.children.find((mesh) => mesh.name.endsWith(`_${name}`));
  const own = []; const keep = (thing) => { own.push(thing); return thing; };
  const wood = (name) => part(name).material; const add = (group, x, y, z) => { group.position.set(x, y, z); group.traverse((o) => { if (o.isMesh) { keep(o.geometry); o.castShadow = o.receiveShadow = true; } }); scene.add(group); return group; };
  const make = (seed, drawPart) => { const kit = createBuilder(seed); drawPart(kit); return kit.build('guest', wood); };
  const leaf = add(make(31152, (kit) => { for (let i = 0; i < 4; i++) kit.box('plank', [DOOR.w / 4 - 0.008, DOOR.y1 - 0.03, 0.06], [((i + 0.5) * DOOR.w) / 4, DOOR.y1 / 2, 0]); for (const y of [0.4, 1.7]) for (const z of [-1, 1]) kit.box('iron', [DOOR.w - 0.12, 0.07, 0.015], [DOOR.w / 2, y, z * 0.037]); for (const z of [-1, 1]) kit.box('iron', [0.05, 0.18, 0.06], [DOOR.w - 0.12, 1.05, z * 0.05]); }), DOOR.x - DOOR.w / 2, 0, FRONT + 0.1);
  const glass = keep(new THREE.MeshStandardMaterial({ color: 0x9fb8d8, roughness: 0.15, transparent: true, opacity: 0.14, depthWrite: false }));
  const tall = WINDOW.y1 - WINDOW.y0; const half = WINDOW.w / 2;
  const wings = [-1, 1].map((s) => {   // hinged at the outer edge
    const group = make(31153, (kit) => { for (const x of [0.03, half - 0.03]) kit.box('timber', [0.06, tall, 0.05], [-s * x, tall / 2, 0]); for (const y of [0.03, tall / 3, (tall * 2) / 3, tall - 0.03]) kit.box('timber', [half, y > 0.1 && y < tall - 0.1 ? 0.03 : 0.06, 0.045], [(-s * half) / 2, y, 0]); });
    const pane = new THREE.Mesh(new THREE.PlaneGeometry(half - 0.08, tall - 0.08), glass); pane.position.set((-s * half) / 2, tall / 2, 0); group.add(pane); add(group, WINDOW.x + s * half, WINDOW.y0, BACK - 0.16); pane.castShadow = false; return group;
  });
  const picture = keep(nightView()); const outside = new THREE.Mesh(keep(new THREE.PlaneGeometry(9.6, 7.2)), keep(new THREE.MeshBasicMaterial({ map: picture, fog: false }))); outside.position.set(WINDOW.x + 0.3, 1.2, BACK - 4.2); scene.add(outside);
  const candles = []; scene.traverse((o) => { if (o.isPointLight) candles.push(o); }); const landing = candles.find((light) => light.position.z > FRONT); const flame = part('flame');
  let door = 0; let window = 0; let light = 1; let wanted = { door: 0, window: 0, light: 1 };
  const pose = () => { leaf.rotation.y = door * door * (3 - 2 * door) * 1.75; const w = window * window * (3 - 2 * window) * 1.9; wings[0].rotation.y = w; wings[1].rotation.y = -w; flame.visible = light > 0.3; }; pose();
  return {
    things: [], setIntel() {}, track: () => null,
    /** Door and window are holes in the wall: the camera stays on this side of them. */
    keepIn: (p) => GUEST_ROOM.clamp(p),
    /** Nobody walks out by the door: that is a step of the quest. */
    blockers: () => [{ x: DOOR.x, y: 0, z: FRONT + 0.25, radius: 0.5 }],
    /** `at`: 'door' or 'window'. */
    open(at, on) { wanted[at] = on ? 1 : 0; },
    /** Whoever comes in by the window puts the candles out. */
    dark(on) { wanted.light = on ? 0 : 1; },
    update(dt) {
      door = ease(door, wanted.door, dt * 1.5); window = ease(window, wanted.window, dt * 2.2); light = ease(light, wanted.light, dt * 3.2); pose();
      for (const lamp of candles) lamp.intensity *= lamp === landing ? Math.min(1, door * 2) : light;   // interiors.js has just made them flicker
    },
    dispose() { for (const thing of own) thing.dispose(); },
  };
}

export const GUEST_ROOM = {
  door: { x: DOOR.x, z: FRONT - 1.2 }, closed: true, ways: [{ x: 0.1, y: 0, z: 0.3, yaw: Math.PI, to: 'inn-upstairs', hidden: true }],
  steps: [{ step: 'door', x: DOOR.x, z: FRONT - 0.5 }, { step: 'window', x: WINDOW.x, z: BACK + 0.6 }, { step: 'bed', x: SIZE.w / 2 - 1.5, z: BACK + 1.5 }],
  seed: 31150, draw, start, stone: 0xb7b2a9, fog: [0x0b1018, 0.012], sky: [0x8a9fc0, 0x4a3d33, 2.5], environment: 0.05,
  view: { position: [1.6, 1.8, 2.6], target: [-0.6, 1.1, -1.2] },
  clamp(p) { p.set(Math.min(SIZE.w / 2 - 0.35, Math.max(0.35 - SIZE.w / 2, p.x)), Math.min(SIZE.h - 0.45, Math.max(0.4, p.y)), Math.min(FRONT - 0.35, Math.max(BACK + 0.35, p.z))); },
  light(scene) {
    const moon = new THREE.SpotLight(0x9dbbe8, 420, 26, 0.24, 0.5, 1.1); moon.position.set(-2.6, 6.6, BACK - 6.6); moon.target.position.set(0.1, 0, 0.2);
    moon.castShadow = true; moon.shadow.mapSize.set(1024, 1024); moon.shadow.bias = -0.0008; moon.shadow.normalBias = 0.03; moon.shadow.camera.near = 2; scene.add(moon, moon.target);
  },
  lamps: () => [{ at: [-SIZE.w / 2 + 0.5, 1.15, -1.25], intensity: 20, distance: 9, colour: 0xffb066 }, { at: [1.25, 1, BACK + 0.45], intensity: 14, distance: 8, colour: 0xffb066 }, { at: [DOOR.x, 2.1, FRONT + 1.3], intensity: 12, distance: 5, colour: 0xffb977 }],
};
