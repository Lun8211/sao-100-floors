/**
 * Iron storeroom (黑市外圍鐵料庫房) of the smugglers, after act 2 of quests/quest-f031-sq-ironworks.md; there is no picture of it.
 * One climbs in through the old grate at the west edge of the slum. The strong door in the east wall is the one in the alcove of
 * the black market; what it asks of a visitor is in links.js. A room of interiors.js. Units: metres, floor at y = 0.
 * `variant` 1 = after the fire of the quest (iron-quest.js). The guards and their rounds are in store-guards.js; start() draws them.
 * South (+z): the shaft. Middle: racks, oil casks, the door. North-west corner: the barred pen with the old ledgers.
 */
import * as THREE from 'three';
import { mulberry32 } from '../assets/architecture/building-kit.js';
import { hoop, moss, tube } from './drain-tunnel.js';
import { lightShaft, sheet } from './interiors.js';
import { sack } from '../assets/landscape/farm-models.js';
import { guardAt, PATIENCE, reach, ROUNDS, sees, SIGHT, STACKS } from '../quests/store-guards.js';
import { archPanel, cart, chain, move, voussoirs } from '../assets/architecture/stonework.js';
import { loadFigure } from '../villagers.js';

const HALF = 4.5; const END = 7.5; const PART = { from: END, to: -END, half: HALF, spring: 2.5, rise: 2 };
const DOOR_Z = -1.2;                                           // the strong door
const PEN = { x: -0.7, z: -3.6 };                              // its corner; it takes up the north-west of the room

/** Plank door on iron, three straps, bolt and lock, in a stone arch. Both sides of the wall look alike. Faces +z. */
export function strongDoor(kit) {
  kit.box('iron', [1.9, 3.1, 0.12], [0, 1.55, -0.1]); kit.box('plank', [1.5, 2.75, 0.1], [0, 1.4, 0]);
  for (const y of [0.35, 1.4, 2.5]) { kit.box('iron', [1.6, 0.14, 0.05], [0, y, 0.08]); for (let i = 0; i < 6; i++) kit.push('steel', new THREE.IcosahedronGeometry(0.035, 0), [-0.65 + i * 0.26, y, 0.12]); }
  kit.box('iron', [0.62, 0.1, 0.1], [0.5, 1.15, 0.14]); kit.box('brass', [0.22, 0.26, 0.09], [0.5, 1.02, 0.16]);
  voussoirs(kit, 0, 3.05, -0.05, 1, { thick: 0.35, depth: 0.3, count: 9, jambs: 3.05 });
}
/** The crow feather that marks the smugglers' goods, burnt into wood. Faces +z. */
function feather(kit, x, y, z, size = 0.3) {
  kit.within(move(x, y, z), () => { kit.box('soot', [0.02, size, 0.012], [0, 0, 0], [0, 0, -0.5]); for (let i = 0; i < 5; i++) for (const s of [-1, 1]) kit.box('soot', [size * 0.26, 0.022, 0.012], [(i - 1.6) * size * 0.085 + s * size * 0.11, (i - 1.6) * size * 0.155 + size * 0.06, 0], [0, 0, s * 0.75]); });
}
/** Rack of bar iron, x along it, open to +z. */
function rack(kit, long, burnt = false) {
  if (burnt) {   // two posts stand, the iron lies in a heap
    for (const [x, h] of [[-long / 2, 1.5], [long / 2, 0.8]]) kit.box('soot', [0.13, h, 0.13], [x, h / 2, -0.35], [0, 0, 0.06]);
    for (let i = 0; i < 22; i++) kit.box('iron', [long * (0.7 + kit.rng() * 0.3), 0.055, 0.055], [(kit.rng() - 0.5) * 0.5, 0.05 + kit.rng() * 0.4, (kit.rng() - 0.5) * 0.6], [0, (kit.rng() - 0.5) * 0.5, (kit.rng() - 0.5) * 0.18]);
    for (let i = 0; i < 7; i++) kit.push('ember', new THREE.IcosahedronGeometry(0.03 + kit.rng() * 0.03, 0), [(kit.rng() - 0.5) * long, 0.05, 0.45 + kit.rng() * 0.2]);
    return;
  }
  for (const x of [-long / 2, 0, long / 2]) { for (const z of [-0.35, 0.35]) kit.box('timber', [0.13, 2.05, 0.13], [x, 1.02, z]); for (const y of [0.3, 0.95, 1.6]) kit.box('timber', [0.1, 0.1, 0.85], [x, y, 0]); }
  for (const [y, stuff] of [[0.36, 9], [1.01, 8], [1.66, 5]]) for (let row = 0; row < 2; row++) for (let i = 0; i < stuff - row * 2; i++) {
    const thick = 0.045 + kit.rng() * 0.03; kit.box(kit.rng() < 0.25 ? 'steel' : 'iron', [long * (0.86 + kit.rng() * 0.24), thick, thick], [(kit.rng() - 0.5) * 0.2, y + 0.03 + row * 0.07, -0.3 + i * 0.075 + row * 0.07], [0, (kit.rng() - 0.5) * 0.02, 0]);
  }
}
/** Pigs of black iron, stacked crosswise. */
function ingots(kit, rows) {
  for (let y = 0; y < rows; y++) for (let i = 0; i < 4; i++) kit.within(move(0, 0.13 + y * 0.115, 0, y % 2 ? Math.PI / 2 : 0), () => { const g = new THREE.CylinderGeometry(0.075, 0.115, 0.72, 4, 1).rotateY(Math.PI / 4).rotateZ(Math.PI / 2); g.scale(1, 0.75, 1); kit.push('iron', g, [0, 0, -0.29 + i * 0.193]); });
  for (const s of [-0.28, 0.28]) kit.box('timber', [0.1, 0.09, 0.85], [s, 0.03, 0]);
}

/** Number of a bay, as strokes on a board. Faces +z. */
function bay(kit, n, x, y, z) {
  kit.box('plank', [0.5, 0.26, 0.03], [x, y, z]); for (let i = 0; i < n; i++) kit.box('soot', [0.025, 0.16, 0.012], [x + (i - (n - 1) / 2) * 0.085, y, z + 0.018]);
}

function draw(kit, combat, variant) {
  const burnt = variant === 1;
  tube(kit, PART, 'brick'); for (const z of [5, 1.6, -4.4]) hoop(kit, PART, z, 0.45);
  sheet(kit, 'paving', 1, 1, (u, v) => [(u - 0.5) * 2 * (HALF + 0.2), 0, END - v * 2 * END], (u, v) => [u * 2.3, v * 3.75]);
  for (const s of [-1, 1]) kit.within(move(0, 0, s * (END + 0.2)), () => archPanel(kit, 'brick', 2 * HALF + 0.6, 4.8, 0.4));

  // ---- the shaft up to the slum
  kit.within(move(0, 0, END - 0.1), () => {
    for (const s of [-1, 1]) kit.box('stone', [0.35, 4.6, 0.75], [s * 0.95, 2.3, -0.3]); kit.box('stone', [2.25, 0.4, 0.75], [0, 3.6, -0.3]); kit.box('soot', [1.6, 1, 0.1], [0, 4.1, -0.1]);
    for (const s of [-0.24, 0.24]) kit.beam([s, 0, -0.62], [s, 4.3, -0.16], 0.07, 0.07); for (let i = 1; i < 12; i++) kit.beam([-0.26, i * 0.35, -0.62 + i * 0.0374], [0.26, i * 0.35, -0.62 + i * 0.0374], 0.045);
  });
  for (let i = 0; i <= 7; i++) kit.box('iron', [0.05, 0.05, 1.5], [-0.7 + i * 0.2, 0.02, 5.5]); for (const z of [4.8, 6.2]) kit.box('iron', [1.5, 0.05, 0.08], [0, 0.02, z]); kit.box('soot', [1.45, 0.012, 1.45], [0, 0.006, 5.5]);
  for (const [x, z, r] of [[-1.5, 6.9, 0.35], [1.6, 6.8, 0.42], [-4.2, 6.6, 0.4], [4.2, 5.8, 0.3], [-4.25, 1.9, 0.28], [4.2, -7, 0.35]]) moss(kit, x, z, r);

  // ---- stock: bar iron along the west wall, pigs and cart in the middle
  [4.1, 0.2].forEach((z, i) => kit.within(move(-3.7, 0, z, Math.PI / 2), () => { rack(kit, 3, burnt); if (!burnt) bay(kit, i + 1, 0, 1.92, 0.44); }));
  kit.within(move(3.6, 0, 3.2, 0.1), () => ingots(kit, 6)); kit.within(move(3.5, 0, 2.1, -0.15), () => ingots(kit, 4)); kit.within(move(1.75, 0, -5.9, -1.9), () => cart(kit));
  kit.crate(-1.95, 0, 6.6, 0.8, 0.15); kit.crate(-2.8, 0, 6.7, 0.9, -0.1); kit.crate(-2.3, 0.86, 6.7, 0.6, 0.35); feather(kit, -2.77, 0.45, 6.17, 0.42);
  // casks of lamp oil, the same batch that burned the shop of the Zhou family
  for (const [x, z] of [[3.75, 6.7], [2.95, 6.8], [3.8, 5.85]]) { kit.barrel(x, z, 1); kit.push('soot', new THREE.CircleGeometry(0.42, 11).rotateX(-Math.PI / 2), [x - 0.1, 0.012, z - 0.2]); }
  kit.within(move(0, 0.9, 0), () => kit.barrel(3.4, 6.65, 0.85)); kit.box('brass', [0.05, 0.05, 0.16], [3.75, 0.2, 5.42]);
  // stacks one can hide behind, no lower than a head; after the fire only charred boards
  for (const { x0, x1, z0, z1 } of STACKS) {
    const n = Math.round((x1 - x0) / 0.8); const z = (z0 + z1) / 2;
    if (burnt) { for (let i = 0; i < n * 7; i++) kit.box(i % 3 ? 'soot' : 'plank', [0.75, 0.04, 0.14], [x0 + kit.rng() * (x1 - x0), 0.04 + kit.rng() * 0.3, z0 + kit.rng() * (z1 - z0)], [(kit.rng() - 0.5) * 0.6, kit.rng() * 3, (kit.rng() - 0.5) * 0.7]); continue; }
    for (let i = 0; i < n; i++) for (let y = 0; y < 2; y++) kit.crate(x0 + (i + 0.5) * 0.8, y * 0.8, z, 0.78, 0);
    kit.crate(x0 + 0.5, 1.6, z, 0.55, 0.25); sack(kit, x0 + 1.25, 1.72, z, 1.6);
    // sacking thrown over one end
    const e = x1 - 0.42; sheet(kit, 'canvas', 8, 16, (u, v) => { const s = (v - 0.5) * 2.7; const down = Math.max(0, Math.abs(s) - 0.42); return [e + (u - 0.5) * 0.92 + Math.sin(v * 9) * 0.02, 1.63 - down * 0.98 - (u > 0.9 ? 0.1 : 0) + Math.sin(u * 11 + v * 5) * 0.012, z + Math.sign(s) * (Math.min(0.42, Math.abs(s)) + down * 0.06 + (down > 0 ? 0.02 + Math.sin(u * 13) * 0.02 : 0))]; }, (u, v) => [u * 0.9, v * 2.6]);
  }
  kit.beam([-0.4, 4.35, 1.6], [3.2, 4.2, 1.6], 0.24); chain(kit, [1.3, 4.2, 1.6], [1.3, 2.3, 1.6], 0, 0.13); kit.push('iron', new THREE.TorusGeometry(0.13, 0.028, 6, 12, 4.6), [1.3, 2.12, 1.6]);

  // ---- the way into the market
  kit.within(move(HALF - 0.32, 0, DOOR_Z, -Math.PI / 2), () => { kit.box('stone', [3.4, 4.2, 0.5], [0, 2.1, -0.38]); strongDoor(kit); kit.within(move(-1.5, 2.1, 0.2), () => kit.lantern(0, 0, 0)); kit.beam([-1.5, 2.55, -0.1], [-1.5, 2.55, 0.25], 0.05, 0.05, 'iron'); });
  sack(kit, 3.7, 0.14, -3.5, 1.4); sack(kit, 3.6, 0.14, -4.3, 1.7); sack(kit, 3.7, 0.42, -3.9, 1.5); kit.crate(3.7, 0, -5.3, 0.85, 0.1); kit.crate(3.7, 0, -6.4, 0.95, -0.15); kit.crate(3.65, 0.95, -6.35, 0.6, 0.3);

  // ---- the pen: bars, an open gate, shelves of old books and the ledger on its desk
  const wide = PEN.x + HALF; const deep = PEN.z + END;
  kit.within(move(PEN.x, 0, 0), () => { for (const z of [PEN.z, -END + 0.1]) kit.box('timber', [0.2, 3.2, 0.2], [0, 1.6, z]); kit.box('timber', [0.16, 0.18, deep], [0, 3.1, -END + deep / 2]); for (const y of [0.12, 1.5]) kit.box('iron', [0.05, 0.07, deep], [0, y, -END + deep / 2]); for (let i = 1; i < 24; i++) kit.box('iron', [0.035, 3, 0.035], [0, 1.55, -END + (i * deep) / 24]); });
  const gate = [PEN.x - 1.35, PEN.x - 0.1];
  if (!burnt) { kit.box('canvas', [0.03, 2.3, deep - 0.3], [PEN.x + 0.05, 1.75, -END + deep / 2]); kit.box('canvas', [gate[0] + HALF - 0.2, 2.3, 0.03], [(gate[0] - HALF) / 2, 1.75, PEN.z + 0.05]); }   // hung with sacking: nobody looks in
  kit.within(move(0, 0, PEN.z), () => {
    kit.box('timber', [wide, 0.18, 0.16], [PEN.x - wide / 2, 3.1, 0]); kit.box('timber', [0.16, 3.1, 0.16], [gate[0], 1.55, 0]);
    const to = gate[0] + HALF; for (const y of [0.12, 1.5]) kit.box('iron', [to, 0.07, 0.05], [-HALF + to / 2, y, 0]); for (let i = 1; i < 16; i++) kit.box('iron', [0.035, 3, 0.035], [-HALF + (i * to) / 16, 1.55, 0]);
    kit.within(move(gate[0] + 0.05, 0, 0.08, -1.75), () => { for (const y of [0.15, 1.1, 2.1]) kit.box('iron', [1.15, 0.06, 0.05], [0.58, y, 0]); for (let i = 0; i <= 7; i++) kit.box('iron', [0.035, 2.05, 0.035], [0.02 + i * 0.16, 1.12, 0]); kit.box('brass', [0.12, 0.2, 0.08], [1.08, 1.1, 0]); });
  });
  kit.within(move(-2.6, 0, -END + 0.28), () => { // shelves with ledgers and pay-books
    for (const x of [-1.5, 0, 1.5]) kit.box('timber', [0.08, 2.3, 0.36], [x, 1.15, 0]);
    for (const y of [0.25, 0.8, 1.35, 1.9]) { kit.box('plank', [3.1, 0.05, 0.38], [0, y, 0]); for (let x = -1.4; x < 1.4;) { const w = 0.04 + kit.rng() * 0.06; const h = 0.26 + kit.rng() * 0.12; if (!burnt && kit.rng() > 0.2 && Math.abs(x) > 0.08) kit.box(['plank', 'barrel', 'canvas', 'timber'][Math.floor(kit.rng() * 4)], [w, h, 0.24], [x, y + h / 2 + 0.03, 0.02], [0, 0, kit.rng() < 0.15 ? 0.16 : 0]); x += w + 0.012; } }
  });
  kit.within(move(-3.55, 0, -5.3, Math.PI / 2), () => { // desk against the wall; the two pages of the quest stick out of the book
    kit.box('plank', [1.5, 0.07, 0.8], [0, 0.8, 0]); for (const x of [-0.66, 0.66]) for (const z of [-0.32, 0.32]) kit.box('timber', [0.09, 0.78, 0.09], [x, 0.39, z]);
    if (!burnt) { kit.box('barrel', [0.62, 0.035, 0.44], [0, 0.852, 0.08]); for (const s of [-1, 1]) kit.box('canvas', [0.28, 0.05, 0.39], [s * 0.15, 0.885, 0.08], [0, 0, -s * 0.07]); kit.box('canvas', [0.2, 0.008, 0.28], [0.36, 0.875, 0.2], [0, 0.35, 0]);
    for (const s of [-1, 1]) for (let i = 0; i < 6; i++) kit.box('soot', [0.17 + kit.rng() * 0.04, 0.004, 0.009], [s * 0.15, 0.914, -0.05 + i * 0.05], [0, 0, -s * 0.07]); }
    kit.within(move(-0.55, 1.02, -0.12), () => kit.lantern(0, 0, 0)); kit.push('barrel', new THREE.CylinderGeometry(0.17, 0.15, 0.45, 9), [0, 0.225, 0.85]);
  });
}

const RAYS = 20; const SHAFT = { x: -1.9, z: 5, yaw: 2.7 };   // where Zhou Yi waits
/** Guards with the light they carry, Zhou Yi, the ledger and the fire of one visit. */
function start(scene) {
  const own = []; const keep = (thing) => { own.push(thing); return thing; };
  let duty = []; let zhou = null; let withZhou = false; let clock = 0; let alarm = 0; let noticed = false; let gone = false; let fire = 0;
  const lights = keep(new THREE.MeshBasicMaterial({ color: 0xffcf7a, transparent: true, opacity: 0.34, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true, fog: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8 }));
  const guards = ROUNDS.map((_, n) => {
    const g = keep(new THREE.BufferGeometry()); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array((RAYS + 2) * 3), 3)); g.setIndex(Array.from({ length: RAYS }, (__, i) => [0, i + 1, i + 2]).flat());
    const beam = new THREE.Mesh(g, lights); beam.name = `store_sight_${n}`; beam.frustumCulled = false; beam.renderOrder = 2; beam.visible = false; scene.add(beam);
    return { beam, body: null };
  });
  const add = (kind, then) => loadFigure(kind).then((figure) => { if (gone) { figure.dispose(); return; } own.push(figure); figure.visible = false; scene.add(figure); then(figure); pose(); }).catch((error) => console.warn('Floor 31 storeroom people did not load.', error));
  // fire: upright cards that turn to the camera, the flames drawn in the shader
  const card = keep(new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0)); const glow = keep(new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { clock: { value: 0 }, size: { value: 0 } },
    vertexShader: `uniform float size; varying vec2 vAt; varying float vSeed; void main() { vAt = uv; vSeed = modelMatrix[3].x * 3.1 + modelMatrix[3].z * 1.7; vec4 foot = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0);
      vec3 up = (viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz; float big = length(modelMatrix[0].xyz) * size; gl_Position = projectionMatrix * vec4(foot.xyz + vec3(position.x * big, 0.0, 0.0) + up * position.y * big * 1.7, 1.0); }`,
    fragmentShader: `uniform float clock; varying vec2 vAt; varying float vSeed;
      float hash(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); }
      float noise(vec2 p) { vec2 i = floor(p); vec2 f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
      void main() { vec2 p = vec2(vAt.x * 5.0 + vSeed, vAt.y * 4.0 - clock * 3.2); float n = noise(p) * 0.6 + noise(p * 2.1 + 5.0) * 0.4; float side = 1.0 - abs(vAt.x - 0.5) * 2.0;
        float heat = side * 1.5 * smoothstep(0.0, 0.08, vAt.y) - vAt.y * 1.15 + (n - 0.5) * 1.5 * (0.35 + vAt.y); float a = smoothstep(0.12, 0.6, heat);
        gl_FragColor = vec4(mix(vec3(0.75, 0.13, 0.02), vec3(1.0, 0.62, 0.16), smoothstep(0.3, 1.05, heat)) * a, a); }`,
  }));
  const flames = [[-3.3, 0.6, 1.7], [-3.4, 4, 1.8], [-2.8, 2.3, 1.3], [-0.6, 1.75, 1.4], [0.7, 1.75, 1.6], [3.4, 5.6, 1.7], [2.6, 6.2, 1.2], [-3, -4.9, 1.6], [1.4, -2.6, 1.5], [-3.5, -0.8, 1.4]].map(([x, z, size]) => {
    const mesh = new THREE.Mesh(card, glow); mesh.position.set(x, 0, z); mesh.scale.setScalar(size); mesh.visible = false; mesh.name = 'store_flame'; mesh.frustumCulled = false; mesh.renderOrder = 3; scene.add(mesh); return mesh;
  });
  // soot on the floor afterwards: soft patches
  const N = 64; const rng = mulberry32(31137); const spots = Array.from({ length: 26 }, () => { const a = rng() * 6.28; const r = rng() * 17; return [32 + Math.cos(a) * r, 32 + Math.sin(a) * r, 5 + rng() * 9]; }); const pixels = new Uint8Array(N * N * 4);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { let k = 0; for (const [cx, cy, s] of spots) k += Math.exp(-((x - cx) ** 2 + (y - cy) ** 2) / (s * s)) * 0.3; const edge = Math.min(1, Math.max(0, (31 - Math.hypot(x - 32, y - 32)) / 9)); pixels.set([8, 6, 5, 225 * Math.min(1, k) * edge], (y * N + x) * 4); }
  const smut = keep(new THREE.DataTexture(pixels, N, N)); smut.magFilter = THREE.LinearFilter; smut.colorSpace = THREE.SRGBColorSpace; smut.needsUpdate = true;
  const stain = keep(new THREE.MeshBasicMaterial({ map: smut, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8 })); const flat = keep(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2));
  const stains = [[-2.7, 0.4, 5], [-2.6, 3.8, 4.6], [2.8, 5.6, 4.6], [0.1, 1.2, 5], [-2.6, -5.2, 4], [1.4, -3, 3.6]].map(([x, z, size], i) => { const mesh = new THREE.Mesh(flat, stain); mesh.position.set(x, 0.03 + i * 0.002, z); mesh.rotation.y = i * 1.3; mesh.scale.setScalar(size); mesh.visible = false; mesh.renderOrder = 1; scene.add(mesh); return mesh; });
  const blaze = new THREE.PointLight(0xff7a2a, 0, 14, 1.6); blaze.position.set(-1, 2, 2); scene.add(blaze); own.push(blaze);
  function pose() {
    guards.forEach((guard, n) => {
      const on = duty.includes(n); guard.beam.visible = on; if (guard.body) guard.body.visible = on; if (!on) return;
      const { x, z, yaw, walking } = guardAt(n, clock); const step = clock * 7.2;
      if (guard.body) { guard.body.position.set(x, walking ? Math.abs(Math.sin(step)) * 0.035 : 0, z); guard.body.rotation.set(walking ? 0.05 : 0, yaw, walking ? Math.sin(step) * 0.03 : 0); }
      const p = guard.beam.geometry.attributes.position; p.setXYZ(0, x, 0.05, z);
      for (let i = 0; i <= RAYS; i++) { const a = yaw - SIGHT.half + (i / RAYS) * SIGHT.half * 2; const far = reach(x, z, a); p.setXYZ(i + 1, x + Math.sin(a) * far, 0.05, z + Math.cos(a) * far); }
      p.needsUpdate = true;
    });
    if (zhou) zhou.visible = withZhou;
  }
  return {
    things: [], setIntel() {},
    /** `quest`: the quest of iron-quest.js as it stands now. */
    setQuest(quest) {
      withZhou = quest.zhou === 'store'; duty = quest.guards;
      for (const mesh of stains) mesh.visible = quest.stage === 'avenged';
      if (withZhou && !zhou) add('traveller', (figure) => { zhou = figure; figure.position.set(SHAFT.x, 0, SHAFT.z); figure.rotation.y = SHAFT.yaw; });
      for (const n of duty) if (!guards[n].asked) { guards[n].asked = true; add('ranger', (figure) => { guards[n].body = figure; }); }
      pose();
    },
    blockers: () => (withZhou ? [{ x: SHAFT.x, y: 0, z: SHAFT.z, radius: 0.28 }] : []),
    /** Called every frame with the player's position: { kind: 'seen' } once a guard has had them in the light for too long. */
    track(position) {
      noticed = clock > 1.5 && duty.some((n) => sees(guardAt(n, clock), position));   // a moment to look round after coming in
      if (alarm < PATIENCE) return null;
      alarm = 0; noticed = false; return { kind: 'seen' };
    },
    /** Set the store on fire. */
    burn() { fire = 0.001; for (const flame of flames) flame.visible = true; },
    update(dt) {
      clock += dt; alarm = noticed ? alarm + dt : Math.max(0, alarm - dt * 2); lights.color.setHex(noticed ? 0xff3b1f : 0xffcf7a); lights.opacity = noticed ? 0.6 : 0.34; pose();
      if (fire) { fire = Math.min(1, fire + dt / 1.8); glow.uniforms.clock.value = clock; glow.uniforms.size.value = fire; blaze.intensity = fire * (90 + 25 * Math.sin(clock * 13)); }
    },
    dispose() { gone = true; for (const thing of own) { thing.removeFromParent?.(); thing.dispose(); } },
  };
}

const between = (v, a, b) => Math.min(b, Math.max(a, v));
export const IRON_STORE = {
  door: { x: 0, z: 5.6 }, ways: [{ x: 3.2, y: 0, z: DOOR_Z, yaw: -Math.PI / 2, to: 'black-market' }],
  steps: [{ step: 'partner', x: -1.7, z: 4.6 }, { step: 'burn', x: 2.7, z: 5.5 }, { step: 'shelf', x: -2.6, z: -6.6 }, { step: 'desk', x: -2.7, z: -5.3 }],
  seed: 31137, draw, start, stone: 0x8d8b84, wet: 0.45, fog: [0x0e1012, 0.02], sky: [0x8b98a4, 0x4a4036, 2.1], environment: 0.06,
  view: { position: [0.6, 1.9, 5], target: [-0.6, 1.4, -3] },
  clamp(p) { p.set(between(p.x, 0.5 - HALF, HALF - 0.6), between(p.y, 0.4, 3.6), between(p.z, 0.6 - END, END - 0.8)); },
  light(scene) { scene.add(lightShaft([0, 4.5, 7], [0, 0, 5.3], 0.35, 0.95, 0xcfdcea, 0.1)); },
  lamps: (variant) => [[3.3, 2.2, -2.5, 26, 0xffb870], [-3, 1.5, -5.2, 22, 0xffb870], [1, 2.6, 2.2, 24, 0xffc48a], [0, 3.2, 5.7, 20, 0xc6d8ea]].map(([x, y, z, k, colour]) => ({ at: [x, y, z], intensity: k * (variant === 1 ? 0.8 : 1.6), distance: 12, colour })),
};
