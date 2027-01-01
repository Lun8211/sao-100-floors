/**
 * Rooms of Floor 31 that are entered from the town. The three large ones are drawn here, after the pictures in floors/floor-031/assets:
 * black market tunnel (blackmarket.webp), garrison hall (garissonhall.webp) and the Twin-Crest Sanctum (bossroom.webp).
 * The inn, shops, homes and barracks are in house-rooms.js, the inn's upper corridor in inn-landing.js, its guest room in guest-room.js, the trap corridor in trap-corridor.js, the old drain in drain-tunnel.js.
 * Each room is a scene of its own, built when somebody goes in and thrown away when they leave, so it costs nothing outside.
 * Units: metres, floor at y = 0. The sanctum uses the combat frame of blockout.json: 48 m across, four pillars, boss at the centre.
 */
import * as THREE from 'three';
import { createBuilder, mulberry32, warmLight } from '../assets/architecture/building-kit.js';
import { makeCanvas, makeTexture, reliefMaps } from '../assets/vegetation/forest.js';
import { lumps } from '../assets/materials/mud-ground.js';
import { createRockMaterial } from '../assets/materials/rock.js';
import { archDoor, archPanel, balustrade, bars, brazier, chain, chest, drum, move, rib, torch, voussoirs, weaponRack } from '../assets/architecture/stonework.js';
import { createVillagers } from '../villagers.js';
import { HOUSE_ROOMS } from './house-rooms.js';
import { LODGING_ROOMS, vistaTexture } from './lodgings.js';
import { TRAP_CORRIDOR } from './trap-corridor.js';
import { DRAIN_TUNNEL } from './drain-tunnel.js';
import { IRON_STORE, strongDoor } from './iron-store.js';
import { GUEST_ROOM } from './guest-room.js';
import { INN_LANDING } from './inn-landing.js';
import { createGround, measureGround } from '../walk-ground.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const MAP_PICTURE = new URL('../floor-031.webp', import.meta.url);

// ---------- textures ----------

// Worn flagstones, 4 m across. `wet` 0 to 1: water in the joints and hollows.
function pavingMaps(seed, wet) {
  const rng = mulberry32(seed); const size = 1024; const colour = makeCanvas(size); const height = makeCanvas(size);
  const c = colour.getContext('2d'); const h = height.getContext('2d', { willReadFrequently: true });
  c.fillStyle = '#2f2c28'; c.fillRect(0, 0, size, size); h.fillStyle = '#1c1c1c'; h.fillRect(0, 0, size, size);
  const rows = 6;
  for (let row = 0; row < rows; row++) {
    const y = (row * size) / rows; const widths = Array.from({ length: 5 }, () => 0.7 + rng() * 0.7); const sum = widths.reduce((a, b) => a + b); let x = rng() * 160;
    for (const width of widths) {
      const w = (width / sum) * size; const l = 98 + rng() * 48; const tall = size / rows; const warm = rng() * 7;
      for (const wrap of [0, -size]) {
        c.fillStyle = `rgb(${l + warm},${l},${l - 6 - warm})`; c.beginPath(); c.roundRect(x + wrap + 4, y + 4, w - 8, tall - 8, 13); c.fill();
        const g = 142 + rng() * 60; h.fillStyle = `rgb(${g},${g},${g})`; h.beginPath(); h.roundRect(x + wrap + 5, y + 5, w - 10, tall - 10, 15); h.fill();
      }
      x += w;
    }
  }
  for (let i = 0; i < 1500; i++) {
    const x = rng() * size; const y = rng() * size; const r = 2 + rng() ** 3 * 46; const dark = rng() < 0.55;
    for (const [ctx, a] of [[c, 0.12], [h, 0.1]]) { ctx.globalAlpha = a; ctx.fillStyle = dark ? '#16130f' : '#d8d2c6'; ctx.beginPath(); ctx.ellipse(x, y, r, r * 0.6, rng() * 3, 0, 7); ctx.fill(); }
  }
  c.globalAlpha = h.globalAlpha = 0.6;
  for (let i = 0; i < 26; i++) { let x = rng() * size; let y = rng() * size; for (const ctx of [c, h]) { ctx.strokeStyle = '#1d1a17'; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.moveTo(x, y); } for (let k = 0; k < 6; k++) { x += (rng() - 0.5) * 60; y += (rng() - 0.3) * 44; c.lineTo(x, y); h.lineTo(x, y); } c.stroke(); h.stroke(); }
  c.globalAlpha = h.globalAlpha = 1;
  return { map: makeTexture(colour, THREE.SRGBColorSpace, true), ...reliefMaps(height, 512, 2.2, (u, v, k) => (wet ? 40 + Math.max(0, k - 90) * (1.5 - wet * 0.6) : 215 - k * 0.2), true) };
}

// A bird of the twin crest, facing left, about 2 x 1 units: beaked head, body and a fan of feathers.
function bird(c, ink, line) {
  c.fillStyle = ink; c.strokeStyle = line; c.lineWidth = 0.022; c.lineJoin = 'round';
  for (let i = 10; i >= 0; i--) { // feathers sweep back from the shoulder
    const a = -1.32 + i * 0.145; const l = 1.32 - Math.abs(i - 5) * 0.045;
    c.save(); c.translate(-0.12, 0.02); c.rotate(a); c.beginPath(); c.moveTo(0, -0.05); c.quadraticCurveTo(l * 0.55, -0.25, l, -0.13); c.quadraticCurveTo(l * 0.7, 0.05, 0, 0.09); c.closePath(); c.fill(); c.stroke(); c.restore();
  }
  c.beginPath(); c.moveTo(-1.02, -0.04); c.quadraticCurveTo(-0.86, -0.13, -0.78, -0.17); c.quadraticCurveTo(-0.6, -0.28, -0.42, -0.14); c.quadraticCurveTo(0.1, -0.16, 0.62, 0.16);
  c.quadraticCurveTo(0.2, 0.38, -0.2, 0.26); c.quadraticCurveTo(-0.5, 0.18, -0.64, 0.02); c.quadraticCurveTo(-0.8, 0.02, -1.02, -0.04); c.fill(); c.stroke();
  c.fillStyle = line; c.beginPath(); c.arc(-0.68, -0.12, 0.028, 0, 7); c.fill();
}

// Floor crest: a light and a dark bird chasing each other, laid in marble.
function crestTexture() {
  const size = 1024; const canvas = makeCanvas(size); const c = canvas.getContext('2d'); const rng = mulberry32(31121);
  c.translate(size / 2, size / 2); c.scale(size / 2, size / 2);
  const disc = (r, fill) => { c.fillStyle = fill; c.beginPath(); c.arc(0, 0, r, 0, 7); c.fill(); };
  disc(1.5, '#837f77'); disc(0.985, '#36373b'); disc(0.8, '#b9b6ae');
  const light = '#c6c3bb'; const dark = '#3b3c40';
  c.save(); c.beginPath(); c.arc(0, 0, 0.77, 0, 7); c.clip();
  disc(0.8, light);
  c.fillStyle = dark; c.beginPath(); c.arc(0, 0, 0.8, 0.12, Math.PI + 0.12); c.arc(-0.4 * Math.cos(0.12), -0.4 * Math.sin(0.12), 0.4, Math.PI + 0.12, 0.12, true); c.arc(0.4 * Math.cos(0.12), 0.4 * Math.sin(0.12), 0.4, Math.PI + 0.12, 0.12); c.fill();
  for (const turn of [0, Math.PI]) { c.save(); c.rotate(turn); c.translate(0.02, -0.36); c.scale(0.46, 0.46); bird(c, turn ? '#d8d5cd' : '#1d1e21', turn ? '#77746d' : '#74757a'); c.restore(); }
  c.restore();
  c.lineWidth = 0.004; c.strokeStyle = 'rgba(12,12,12,.55)'; // joints
  for (const r of [0.2, 0.4, 0.6, 0.8, 0.89, 0.985]) { c.beginPath(); c.arc(0, 0, r, 0, 7); c.stroke(); const n = Math.round(r * 52); for (let i = 0; i < n; i++) { const a = ((i + (r * 10) % 1) / n) * Math.PI * 2; c.beginPath(); c.moveTo(Math.cos(a) * (r - 0.19 * (r <= 0.8 ? 1 : 0.5)), Math.sin(a) * (r - 0.19 * (r <= 0.8 ? 1 : 0.5))); c.lineTo(Math.cos(a) * r, Math.sin(a) * r); c.stroke(); } }
  c.setTransform(1, 0, 0, 1, 0, 0);
  for (let i = 0; i < 1300; i++) { c.globalAlpha = 0.09; c.fillStyle = rng() < 0.6 ? '#14120f' : '#f0ece2'; const r = 1 + rng() ** 3 * 40; c.beginPath(); c.ellipse(rng() * size, rng() * size, r, r * 0.5, rng() * 3, 0, 7); c.fill(); }
  return makeTexture(canvas, THREE.SRGBColorSpace);
}

// Banner cloth: left half of the picture = split black and white, right half = black.
export function bannerCloth() {
  const size = 512; const canvas = makeCanvas(size); const c = canvas.getContext('2d'); const rng = mulberry32(31122);
  c.fillStyle = '#c4c0b6'; c.fillRect(0, 0, 128, size); c.fillStyle = '#222326'; c.fillRect(128, 0, 384, size);
  for (const [x, left, right] of [[128, '#232427', '#cfcbc1'], [384, '#c4c0b6', '#c4c0b6']]) {
    c.save(); c.translate(x, 205);
    const shield = () => { c.beginPath(); c.moveTo(-62, -78); c.quadraticCurveTo(0, -60, 62, -78); c.quadraticCurveTo(70, 34, 0, 88); c.quadraticCurveTo(-70, 34, -62, -78); c.closePath(); };
    for (const [s, ink] of [[-1, left], [1, right]]) {
      c.save(); c.beginPath(); c.rect(s < 0 ? -120 : 0, -160, 120, 320); c.clip();
      c.strokeStyle = c.fillStyle = ink; c.lineWidth = 6; shield(); c.stroke(); c.lineWidth = 2; c.save(); c.scale(0.86, 0.86); shield(); c.stroke(); c.restore();
      c.lineCap = 'round';
      for (let i = 0; i < 6; i++) { c.lineWidth = 7 - i * 0.6; c.beginPath(); c.moveTo(s * 9, 38 - i * 13); c.quadraticCurveTo(s * (26 + i * 3), 26 - i * 15, s * (40 - i * 1.5 + (i > 2 ? 4 : 0)), 2 - i * 11); c.stroke(); }
      c.fillRect(s < 0 ? -3 : 0, -50, 3, 112); c.fillRect(s < 0 ? -13 : 0, 40, 13, 5);
      c.lineWidth = 4; for (let i = 0; i < 4; i++) { c.beginPath(); c.arc(s * (80 + (i % 2) * 8), -58 + i * 38, 12, s < 0 ? 0.6 : 2.6, s < 0 ? 4.6 : 6.6); c.stroke(); }
      c.beginPath(); c.moveTo(0, -112); c.lineTo(s * 14, -96); c.lineTo(s * 30, -112); c.lineTo(s * 26, -88); c.lineTo(0, -88); c.fill();
      c.restore();
    }
    c.restore();
  }
  for (let i = 0; i < 90; i++) { c.fillStyle = i % 2 ? 'rgba(0,0,0,.1)' : 'rgba(255,255,255,.05)'; c.fillRect(rng() * size, 0, 2 + rng() * 9, size); }
  return makeTexture(canvas, THREE.SRGBColorSpace);
}

// The floor's own map, redrawn in brown ink on parchment.
function chartTexture() {
  const canvas = makeCanvas(1024); canvas.height = 576; const c = canvas.getContext('2d');
  c.fillStyle = '#b9a076'; c.fillRect(0, 0, 1024, 576);
  const texture = makeTexture(canvas, THREE.SRGBColorSpace);
  const picture = new Image();
  picture.onload = () => {
    c.filter = 'grayscale(1) contrast(1.5) brightness(1.25)'; c.globalAlpha = 0.75; c.globalCompositeOperation = 'multiply'; c.beginPath(); c.ellipse(512, 288, 300, 272, 0, 0, 7); c.save(); c.clip(); c.drawImage(picture, 0, 0, 1024, 576); c.restore();
    c.filter = 'none'; c.strokeStyle = '#4b3820'; c.lineWidth = 5; c.strokeRect(16, 16, 992, 544); c.lineWidth = 2; c.strokeRect(26, 26, 972, 524);
    texture.needsUpdate = true;
  };
  picture.src = MAP_PICTURE.href;
  return texture;
}

function rugTexture() {
  const canvas = makeCanvas(256); const c = canvas.getContext('2d'); const rng = mulberry32(31123);
  for (const [inset, fill] of [[0, '#4a3a2b'], [10, '#6b4a38'], [26, '#8a7758'], [34, '#4d2f28'], [60, '#6f5442'], [68, '#59372e']]) { c.fillStyle = fill; c.fillRect(inset, inset, 256 - inset * 2, 256 - inset * 2); }
  c.fillStyle = '#9b8763'; for (let i = 0; i < 9; i++) for (const y of [18, 238]) { c.save(); c.translate(24 + i * 26, y); c.rotate(0.785); c.fillRect(-4, -4, 8, 8); c.restore(); }
  c.strokeStyle = '#9b8763'; c.lineWidth = 3; for (let i = 0; i < 3; i++) { c.save(); c.translate(128, 90 + i * 38); c.rotate(0.785); c.strokeRect(-13, -13, 26, 26); c.restore(); }
  for (let i = 0; i < 2600; i++) { c.fillStyle = rng() < 0.6 ? 'rgba(20,14,10,.2)' : 'rgba(210,190,150,.14)'; c.fillRect(rng() * 256, rng() * 256, 1 + rng() * 7, 1); }
  return makeTexture(canvas, THREE.SRGBColorSpace);
}

// Leaded lancet window with daylight behind it.
function leadedTexture() {
  const canvas = makeCanvas(128); const c = canvas.getContext('2d');
  const g = c.createLinearGradient(0, 0, 0, 128); g.addColorStop(0, '#f4f8fa'); g.addColorStop(1, '#b9c8d0'); c.fillStyle = g; c.fillRect(0, 0, 128, 128);
  c.strokeStyle = '#3c4347'; c.lineWidth = 3; for (let i = -4; i < 9; i++) { c.beginPath(); c.moveTo(i * 32, 0); c.lineTo(i * 32 + 64, 128); c.moveTo(i * 32 + 64, 0); c.lineTo(i * 32, 128); c.stroke(); }
  return makeTexture(canvas, THREE.SRGBColorSpace, true);
}

// ---------- shared parts ----------

/** Curved sheet: at(u, v) -> [x, y, z], uv(u, v) in metres / tile. Seen from the side that `flip` picks. */
export function sheet(kit, material, nu, nv, at, uv, flip = false) {
  const position = []; const st = []; const index = [];
  for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) { position.push(...at(i / nu, j / nv)); st.push(...uv(i / nu, j / nv)); }
  for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) { const a = i * (nv + 1) + j; const b = a + nv + 1; index.push(...(flip ? [a, b, a + 1, b, b + 1, a + 1] : [a, a + 1, b, b, a + 1, b + 1])); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(st, 2)); g.setIndex(index); g.computeVertexNormals();
  kit.push(material, g);
}

/** Paved ring at height y, the slabs in real size. */
function ringFloor(kit, inner, outer, y) {
  sheet(kit, 'paving', 1, 96, (u, v) => { const r = inner + u * (outer - inner); return [Math.sin(v * Math.PI * 2) * r, y, Math.cos(v * Math.PI * 2) * r]; },
    (u, v) => { const r = inner + u * (outer - inner); return [(Math.sin(v * Math.PI * 2) * r) / 4, (Math.cos(v * Math.PI * 2) * r) / 4]; }, true);
}

/** Hanging banner w x h at (0, 0) = middle of its pole, facing +z. half: 0 split, 1 black. */
export function hangBanner(kit, w, h, half = 0) {
  const shape = new THREE.Shape([[-w / 2, 0], [-w / 2, -h + w * 0.55], [0, -h], [w / 2, -h + w * 0.55], [w / 2, 0]].map((p) => new THREE.Vector2(...p)));
  const g = new THREE.ShapeGeometry(shape); const uv = g.attributes.uv; const p = g.attributes.position;
  for (let i = 0; i < uv.count; i++) { uv.setXY(i, half * 0.5 + (p.getX(i) / w + 0.5) * 0.5, 1 + p.getY(i) / h); }
  kit.push('crestcloth', g, [0, -0.05, 0]);
  kit.box('timber', [w + 0.35, 0.07, 0.07], [0, 0, 0]);
  for (const s of [-1, 1]) kit.push('iron', new THREE.IcosahedronGeometry(0.07, 0), [s * (w / 2 + 0.2), 0, 0]);
}

/** Round column standing at (0, 0): base, drum, carved band, capital at `h`. */
function column(kit, r, h, band) {
  kit.box('stone', [r * 3, 0.7, r * 3], [0, 0.35, 0]);
  drum(kit, r * 1.22, r * 1.4, 0.7, [0, 1.05, 0], { segments: 20 }); drum(kit, r, r, h - 2.4, [0, 1.4 + (h - 2.4) / 2, 0], { segments: 24, open: true });
  for (const y of [h * 0.42, h * 0.42 + 1.5]) { kit.push('stone', new THREE.TorusGeometry(r * 1.03, 0.13, 6, 24).rotateX(Math.PI / 2), [0, y, 0]); }
  if (band) { // figures in relief
    drum(kit, r * 1.05, r * 1.05, 1.4, [0, h * 0.42 + 0.75, 0], { segments: 24, open: true });
    const n = Math.round(r * 13);
    for (let i = 0; i < n; i++) kit.within(move(0, h * 0.42 + 0.75, 0, (i / n) * Math.PI * 2), () => { const lean = (kit.rng() - 0.5) * 0.5; kit.box('stone', [0.17, 0.55, 0.1], [0, 0.02, r * 1.07], [0, 0, lean]); kit.push('stone', new THREE.IcosahedronGeometry(0.1, 0), [-lean * 0.35, 0.42, r * 1.08]); kit.box('stone', [0.09, 0.42, 0.08], [0.14, -0.4, r * 1.07], [0, 0, 0.3 + lean]); kit.box('stone', [0.42, 0.07, 0.07], [0.05, 0.18, r * 1.1], [0, 0, lean * 3]); });
  }
  drum(kit, r * 1.35, r, 0.7, [0, h - 0.7, 0], { segments: 20 }); kit.box('stone', [r * 2.9, 0.38, r * 2.9], [0, h - 0.18, 0]);
}

/** Pointed arch between two springers; `rise` above them. */
const arch = (a, b, rise, n = 12) => Array.from({ length: n + 1 }, (_, i) => { const t = i / n; const p = a.clone().lerp(b, t); const s = Math.abs(t * 2 - 1); p.y += rise * (0.12 * (1 - s) + 0.88 * Math.sqrt(1 - s * s)); return p; });

export function armourStand(kit) {
  kit.box('timber', [0.6, 0.08, 0.14], [0, 0.04, 0]); kit.box('timber', [0.14, 0.08, 0.6], [0, 0.04, 0]); kit.box('timber', [0.08, 1.7, 0.08], [0, 0.85, 0]);
  const lathe = (points, y) => { const g = new THREE.LatheGeometry(points.map((p) => new THREE.Vector2(...p)), 14); g.scale(1, 1, 0.72); kit.push('steel', g, [0, y, 0]); };
  lathe([[0.23, 0], [0.2, 0.12], [0.24, 0.36], [0.26, 0.5], [0.1, 0.62]], 0.92); lathe([[0.34, 0], [0.27, 0.16], [0.21, 0.26]], 0.7); lathe([[0.13, 0], [0.15, 0.12], [0.145, 0.24], [0.08, 0.34], [0, 0.37]], 1.56);
  kit.box('soot', [0.2, 0.025, 0.04], [0, 1.73, 0.1]);
  for (const s of [-1, 1]) { const g = new THREE.SphereGeometry(0.14, 10, 6); g.scale(1, 0.8, 1); kit.push('steel', g, [s * 0.3, 1.42, 0]); kit.beam([s * 0.33, 1.38, 0], [s * 0.37, 0.92, 0.05], 0.13, 0.13, 'steel'); kit.beam([s * 0.12, 0.78, 0], [s * 0.13, 0.1, 0.02], 0.15, 0.15, 'steel'); }
}

export function shieldPart(kit, position, rotation, size = 1) {
  const s = new THREE.Shape(); s.moveTo(-0.32 * size, 0.4 * size); s.quadraticCurveTo(0, 0.5 * size, 0.32 * size, 0.4 * size); s.quadraticCurveTo(0.36 * size, -0.12 * size, 0, -0.5 * size); s.quadraticCurveTo(-0.36 * size, -0.12 * size, -0.32 * size, 0.4 * size);
  kit.within(new THREE.Matrix4().compose(V(...position), new THREE.Quaternion().setFromEuler(new THREE.Euler(...rotation, 'YXZ')), V(1, 1, 1)), () => {
    kit.push('steel', new THREE.ExtrudeGeometry(s, { depth: 0.03, bevelEnabled: true, bevelSize: 0.02, bevelThickness: 0.02, bevelSegments: 1, curveSegments: 6 }));
    kit.push('iron', new THREE.ExtrudeGeometry(s, { depth: 0.01, bevelEnabled: false, curveSegments: 6 }).scale(0.72, 0.72, 1), [0, 0.01, 0.045]); kit.push('steel', new THREE.SphereGeometry(0.07 * size, 8, 6), [0, 0.03, 0.06]);
  });
}

function sack(kit, x, y, z, size = 0.4) { const g = new THREE.LatheGeometry([[0, 0], [0.8, 0.02], [1, 0.4], [0.85, 0.95], [0.3, 1.3], [0.22, 1.42], [0.4, 1.62], [0, 1.6]].map(([a, b]) => new THREE.Vector2(a * size, b * size)), 9); kit.push('canvas', g, [x, y, z], [(kit.rng() - 0.5) * 0.2, kit.rng() * 6, (kit.rng() - 0.5) * 0.2]); }

/** Shaft of light from `from` to `to`, wider at the end. */
export function lightShaft(from, to, r0, r1, colour, strength) {
  const A = V(...from); const B = V(...to); const length = A.distanceTo(B);
  const g = new THREE.CylinderGeometry(r0, r1, length, 20, 1, true); g.translate(0, -length / 2, 0);
  const mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    uniforms: { tone: { value: new THREE.Color(colour).multiplyScalar(strength) } },
    vertexShader: 'varying vec2 vAt; varying vec3 vN; varying vec3 vE; void main() { vAt = uv; vec4 e = modelViewMatrix * vec4(position, 1.0); vE = -normalize(e.xyz); vN = normalize(normalMatrix * normal); gl_Position = projectionMatrix * e; }',
    fragmentShader: 'uniform vec3 tone; varying vec2 vAt; varying vec3 vN; varying vec3 vE; void main() { float edge = pow(abs(dot(vN, vE)), 1.6); gl_FragColor = vec4(tone * edge * smoothstep(0.0, 0.55, vAt.y), 1.0); }' }));
  mesh.position.copy(A); mesh.quaternion.setFromUnitVectors(V(0, -1, 0), B.sub(A).normalize());
  return mesh;
}

function windowLight(position, target, { intensity, angle, colour = 0xdfe9f2, distance = 60 }) {
  const light = new THREE.SpotLight(colour, intensity, distance, angle, 0.45, 1.1);
  light.position.set(...position); light.target.position.set(...target);
  light.castShadow = true; light.shadow.mapSize.set(1024, 1024); light.shadow.bias = -0.0008; light.shadow.normalBias = 0.04; light.shadow.camera.near = 2;
  return light;
}

const addWindow = (scene, light) => scene.add(light, light.target);

// ---------- Twin-Crest Sanctum ----------

const HALL = { r: 24, gallery: 6.2, back: 28, spring: 14.5, rise: 9.5 };

function drawSanctum(kit, { pillars }) {
  const { r: R, gallery: G, back: B, spring, rise } = HALL; const SECTORS = 16;
  const facing = (a, r, draw, y = 0) => kit.within(move(Math.sin(a) * r, y, Math.cos(a) * r, a + Math.PI), draw);   // local +z = towards the centre
  // floor, crest, walkway
  ringFloor(kit, 8.9, R + 0.5, 0);
  kit.push('crest', new THREE.CircleGeometry(9, 64).rotateX(-Math.PI / 2).rotateY(0.1), [0, 0.03, 0]);
  kit.push('stone', new THREE.TorusGeometry(9, 0.09, 6, 72).rotateX(Math.PI / 2), [0, 0.0, 0]);
  ringFloor(kit, R - 0.1, B + 0.3, G);
  const north = Math.PI;
  for (let i = 0; i < SECTORS; i++) {
    const a = (i * Math.PI * 2) / SECTORS; const isNorth = i === 8; const w = 2 * R * Math.tan(Math.PI / SECTORS); const w2 = 2 * B * Math.tan(Math.PI / SECTORS);
    const nearStair = Math.abs(i - 8) === 1;
    // lower storey: gates and dark arches in turn
    const door = isNorth || nearStair ? [] : [{ w: 3, h: 4.2 }];
    facing(a, R + 0.5, () => {
      archPanel(kit, 'stone', w + 0.5, G - 0.1, 1, door);
      if (door.length) {
        voussoirs(kit, 0, 2.7, 0.42, 1.5, { thick: 0.42, depth: 0.4, count: 13, jambs: 2.7 }); kit.box('soot', [3.4, 4.4, 0.1], [0, 2.2, -2]);
        if (i % 2) kit.within(move(0, 0, -0.2), () => bars(kit, 3, 4.2)); else kit.box('paving', [3, 0.05, 2.2], [0, 0.02, -1]);
      } else if (nearStair) kit.box('soot', [0.3, 1.2, 0.06], [0, 3.8, 0.5]);
      kit.box('stone', [w + 0.4, 0.34, 0.7], [0, G - 0.15, 0.55]);
    });
    // upper storey: open arches below, windows above
    facing(a, B + 0.4, () => {
      kit.within(move(0, G, 0), () => archPanel(kit, 'stone', w2 + 0.4, spring + 5.2 - G, 0.8, [{ w: isNorth ? 4 : 3, h: isNorth ? 5 : 3.9 }, ...(isNorth ? [{ x: -1.3, y: 7.4, w: 0.6, h: 1.8 }, { x: 1.3, y: 7.4, w: 0.6, h: 1.8 }] : [{ y: 6.4, w: 1.5, h: 3.4 }, { x: -2.5, y: 6.4, w: 0.9, h: 2.2 }, { x: 2.5, y: 6.4, w: 0.9, h: 2.2 }])]));
      kit.box('soot', [w2, 5.4, 0.1], [0, G + 2.7, -1.2]); kit.box('daylight', [w2 - 1, 4, 0.05], [0, G + 8.2, -0.5]);
      const ar = isNorth ? 2 : 1.5; voussoirs(kit, 0, G + (isNorth ? 3 : 2.4), 0.36, ar, { thick: 0.4, depth: 0.35, count: 13, jambs: isNorth ? 3 : 2.4 });
      if (isNorth) kit.within(move(0, G, -0.2), () => bars(kit, 4, 5)); else voussoirs(kit, 0, G + 9.05, 0.36, 0.75, { thick: 0.25, depth: 0.2, count: 9 });
      kit.box('stone', [w2 + 0.2, 0.35, 0.6], [0, G + 5.6, 0.5]);
      if (isNorth) for (const s of [-1, 1]) kit.within(move(s * 3.6, G + 5.1, 0.95), () => hangBanner(kit, 1.2, 3.4, 0));
    });
    // piers between the bays
    const b = a + Math.PI / SECTORS;
    facing(b, B - 0.1, () => { kit.box('stone', [1, spring - G, 0.9], [0, (spring + G) / 2, 0]); kit.box('stone', [1.5, 0.4, 1.3], [0, spring - 0.1, 0]); if (i !== 7 && i !== 8) kit.within(move(0, G + 6.1, 0.65), () => hangBanner(kit, 1.5, 4.2, i % 2)); });
    facing(b, R - 0.15, () => { kit.box('stone', [0.95, G, 0.75], [0, G / 2, 0]); kit.box('stone', [1.15, 0.6, 1], [0, 0.3, 0]); if (Math.abs(i - 7.5) > 1) kit.within(move(0, 3.3, 0.38), () => torch(kit)); });
    facing(a, B - 0.05, () => { if (isNorth) for (const s of [-1, 1]) kit.within(move(s * 2.75, G + 3.2, 0.05), () => torch(kit)); });
  }
  // stairs: a wide flight to a landing, then two flights along the wall up to the gallery
  const land = 1.8; const count = 9;
  for (let i = 0; i < count; i++) kit.box('stone', [7, (land * (i + 1)) / count, 0.36], [0, (land * (i + 1)) / count / 2, -18.4 - i * 0.34]);
  kit.box('stone', [8.2, land, 3.4], [0, land / 2, -22.9]);
  for (const s of [-1, 1]) {
    const n = 22; const from = 4 / 22.7; const step = 0.31 / 22.7;
    for (let i = 0; i < n; i++) { const top = land + ((G - land) * (i + 1)) / n; facing(north + s * (from + (i + 0.5) * step), 22.75, () => kit.box('stone', [0.33, top, 2.3], [0, top / 2, 0])); }
    const end = from + n * step; const at = (a, y, r = 21.65) => [Math.sin(north + s * a) * r, y, Math.cos(north + s * a) * r];
    facing(north + s * (end + 0.045), 22.75, () => kit.box('stone', [2, G, 2.3], [0, G / 2, 0]));
    balustrade(kit, at(from + 0.01, land + 0.15), at(end, G + 0.05)); balustrade(kit, at(end, G), at(end + 0.088, G)); balustrade(kit, at(end + 0.088, G), at(end + 0.088, G, 23.9), { posts: false });
    balustrade(kit, [s * 3.7, 0.25, -18.3], [s * 3.7, land + 0.05, -21.5]);
    // gallery rail, open where the stairs arrive
    const free = end + 0.095; const span = Math.PI - free; const parts = 14;
    for (let i = 0; i < parts; i++) balustrade(kit, at(free + (i / parts) * span, G, R + 0.1), at(free + ((i + 1) / parts) * span, G, R + 0.1), { spacing: 0.6 });
    const inner = 3; for (let i = 0; i < inner; i++) balustrade(kit, at((i / inner) * end, G, R + 0.1), at(((i + 1) / inner) * end, G, R + 0.1), { spacing: 0.6 });
  }
  // ribbed vault: a dome cut by the window bays
  const half = Math.PI / SECTORS; const dome = (r) => rise * Math.sqrt(Math.max(0, 1 - (r / (B + 0.4)) ** 2));
  const vault = (r, a) => { const u = ((((a + half) % (2 * half)) + 2 * half) % (2 * half)) / half - 1; return spring + Math.max(dome(r), 4.6 * Math.sqrt(Math.max(0, 1 - u * u)) * Math.min(1, r / 14)); };
  sheet(kit, 'vault', 28, 192, (u, v) => { const r = (B + 0.4) * (0.02 + 0.98 * Math.sin((u * Math.PI) / 2)); const a = v * Math.PI * 2; return [Math.sin(a) * r, vault(r, a), Math.cos(a) * r]; }, (u, v) => [(v * 128) / 2.6, (u * 34) / 2.6]);
  for (let i = 0; i < SECTORS; i++) { const a = (i + 0.5) * 2 * half; rib(kit, Array.from({ length: 15 }, (_, k) => { const r = B * Math.sin(((15 - k) / 15) * (Math.PI / 2)); return V(Math.sin(a) * r, spring + dome(r) - 0.1, Math.cos(a) * r); }), 0.36, 0.42); }
  drum(kit, 1.2, 0.7, 0.7, [0, spring + rise - 0.35, 0]);
  // the four pillars of the contract, with arches between them and out to the wall
  const tops = pillars.map(({ pos: [x, z] }) => V(x, spring, z)).sort((p, q) => Math.atan2(p.x, p.z) - Math.atan2(q.x, q.z));
  tops.forEach((p, i) => {
    kit.within(move(p.x, 0, p.z, Math.atan2(p.x, p.z)), () => { column(kit, 1.2, spring, true); kit.within(move(0, 3.5, -1.2, Math.PI), () => torch(kit)); for (const s of [-1, 1]) kit.within(move(s * 1.2, 3.5, 0, (s * Math.PI) / 2), () => torch(kit)); });
    rib(kit, arch(p, tops[(i + 1) % 4], 8.6, 18), 0.7, 0.8);
    const out = p.clone().setY(0).normalize(); for (const da of [-half, half]) { const a = Math.atan2(out.x, out.z) + da; rib(kit, arch(p, V(Math.sin(a) * B, spring, Math.cos(a) * B), 3.2, 10), 0.42); }
    rib(kit, arch(p, V(-p.x, spring, -p.z), 9.2, 20).slice(0, 11), 0.5);
  });
  // furnishings, all outside the 18 m fighting circle
  for (const a of [north - 0.42, north + 0.42, 0.42, -0.42, 1.3, -1.3]) { const r = 19.3; brazier(kit, Math.sin(a) * r, 0, Math.cos(a) * r, { stone: true }); }
  for (const a of [0.95, -0.95, 1.95, -1.95, 2.45, -2.45]) facing(a, 20.6, () => weaponRack(kit, a > 0 ? 'swords' : 'poles', 2.2));
  tops.forEach((p) => { const q = p.clone().setY(0).multiplyScalar(0.93); const side = V(q.z, 0, -q.x).normalize(); const to = q.clone().addScaledVector(side, 3.2); chain(kit, [q.x, 3, q.z], [q.x + side.x * 1.3, 0.1, q.z + side.z * 1.3], 0.35, 0.2); chain(kit, [q.x + side.x * 1.3, 0.09, q.z + side.z * 1.3], [to.x, 0.09, to.z], 0, 0.2); });
}

// ---------- garrison hall ----------

const NAVE = { half: 7, bays: 5, bay: 8, spring: 8.2, rise: 5.6, aisle: 12.4 };

function drawGarrison(kit) {
  const { half, bays, bay, spring, rise, aisle } = NAVE; const length = bays * bay; const L = length / 2; const top = spring + rise + 0.4;
  sheet(kit, 'paving', 1, 1, (u, v) => [(u - 0.5) * 2 * aisle, 0, (v - 0.5) * length], (u, v) => [(u * 2 * aisle) / 4, (v * length) / 4]);
  const barrel = (t) => (Math.abs(t) >= 1 ? 0 : rise * (0.14 * (1 - Math.abs(t)) + 0.86 * Math.sqrt(1 - t * t)));
  for (let i = 0; i < bays; i++) {
    const z0 = -L + i * bay;
    sheet(kit, 'vault', 22, 22, (u, v) => { const x = (u * 2 - 1) * (half + 0.2); return [x, spring + Math.max(barrel(x / half), barrel(v * 2 - 1) * 0.97), z0 + v * bay]; }, (u, v) => [(v * bay) / 2.6, (u * 20) / 2.6]);
    for (const s of [-1, 1]) rib(kit, arch(V(-half * s, spring, z0), V(half * s, spring, z0 + bay), rise - 0.12, 18), 0.34, 0.38);
    kit.push('stone', new THREE.IcosahedronGeometry(0.42, 1), [0, spring + rise - 0.2, z0 + bay / 2]);
  }
  for (let i = 0; i <= bays; i++) rib(kit, arch(V(-half, spring, -L + i * bay), V(half, spring, -L + i * bay), rise - 0.1, 18), 0.6, 0.6);
  const centres = Array.from({ length: bays }, (_, i) => -L + (i + 0.5) * bay);
  for (const s of [-1, 1]) {
    // arcade wall with windows; local x runs along the hall, +z into the nave
    kit.within(move(s * (half + 0.5), 0, 0, (-s * Math.PI) / 2), () => {
      const along = centres.map((z) => s * z);
      archPanel(kit, 'stone', length, top, 1, along.flatMap((x) => [{ x, w: 5.6, h: 6.3 }, { x, y: 9.3, w: 1.5, h: 3.1 }]));
      for (const x of along) {
        voussoirs(kit, x, 3.5, 0.45, 2.8, { thick: 0.5, depth: 0.35, count: 17 }); kit.box('leaded', [1.7, 3.3, 0.05], [x, 10.9, -0.3]); voussoirs(kit, x, 11.65, 0.45, 0.75, { thick: 0.24, depth: 0.2, count: 9, jambs: 2.35 }); kit.box('stone', [2.2, 0.2, 0.5], [x, 9.2, 0.55]);
      }
      kit.box('stone', [length, 0.28, 0.4], [0, 7.2, 0.6]);
    });
    // aisle: outer wall, ceiling, cross arches
    kit.within(move(s * (aisle + 0.3), 0, 0, (-s * Math.PI) / 2), () => {
      kit.box('stone', [length, 7.4, 0.6], [0, 3.7, 0]);
      centres.forEach((z, i) => {
        const x = s * z;
        if (i % 2 === (s > 0 ? 1 : 0)) { kit.within(move(x, 0, 0.36), () => { archDoor(kit, 1.9, 3.1); voussoirs(kit, 0, 2.15, 0.02, 0.95, { thick: 0.36, depth: 0.3, count: 11, jambs: 2.15 }); }); } else { // swords and shields on the wall
          for (let k = 0; k < 6; k++) { kit.box('steel', [1.25, 0.06, 0.02], [x - 0.8, 1.7 + k * 0.32, 0.4]); kit.box('timber', [0.24, 0.05, 0.05], [x - 0.05, 1.7 + k * 0.32, 0.4]); kit.box('iron', [0.05, 0.24, 0.05], [x - 0.18, 1.7 + k * 0.32, 0.4]); }
          for (let k = 0; k < 3; k++) shieldPart(kit, [x + 0.7 + k * 0.72, 0.52, 0.55], [-0.22, 0, 0], 0.95);
        }
        for (const e of [-1, 1]) kit.within(move(x + e * 1.9, 2.8, 0.32), () => torch(kit));
      });
    });
    kit.box('stone', [aisle - half, 0.4, length], [s * (half + aisle) / 2, 7.3, 0]);
    for (let i = 0; i <= bays; i++) {
      const z = -L + i * bay; rib(kit, arch(V(s * (half + 0.8), 4.4, z), V(s * aisle, 4.4, z), 2.4, 10), 0.45);
      kit.box('stone', [0.7, 4.4, 0.8], [s * (aisle - 0.2), 2.2, z]);
      // pier with shafts up to the vault
      kit.box('stone', [1.9, 0.6, 2.5], [s * (half + 0.45), 0.3, z]); kit.box('stone', [1.35, 3.6, 1.95], [s * (half + 0.42), 1.8, z]); kit.box('stone', [1.75, 0.35, 2.55], [s * (half + 0.45), 3.6, z]);
      for (const [dz, r] of [[0, 0.26], [-0.42, 0.17], [0.42, 0.17]]) drum(kit, r, r, spring - 3.8, [s * (half - 0.12), 3.8 + (spring - 3.8) / 2, z + dz], { segments: 10, open: true });
      kit.box('stone', [0.8, 0.4, 1.5], [s * (half - 0.05), spring - 0.1, z]);
      if (i > 0 && i < bays) { kit.within(move(s * (half - 0.26), 3.0, z, (-s * Math.PI) / 2), () => torch(kit)); }
      if (i > 0 && i < bays + 1) for (const [dz, kind] of [[-0.95, 1], [0.95, 0]]) if (z + dz < L - 1) kit.within(move(s * (half - 1.05), 8.4, z + dz, (-s * Math.PI) / 2 + s * 0.5), () => { hangBanner(kit, 1.35, 3.7, kind); });
    }
    // arms along the piers
    for (let i = 1; i < bays; i++) {
      const z = -L + i * bay; if (z < -9) continue;
      kit.within(move(s * (half - 0.85), 0, z + 0.1, (-s * Math.PI) / 2), () => { weaponRack(kit, (i + (s > 0 ? 1 : 0)) % 2 ? 'poles' : 'swords', 2); shieldPart(kit, [1.35, 0.5, 0.35], [-0.25, 0.3, 0]); });
      kit.within(move(s * (half - 0.55), 0, z - 2.1, (-s * Math.PI) / 2), () => armourStand(kit));
      if (i % 2) kit.within(move(s * (half - 0.6), 0, z + 2.3, (-s * Math.PI) / 2), () => chest(kit));
    }
  }
  // far end: landing on an arch, a flight on each side, a door and a great window above
  const land = 4.4; const front = -L + 3.4;
  kit.within(move(0, 0, -L - 0.4), () => {
    archPanel(kit, 'stone', 2 * aisle + 1, top, 0.8, [{ y: land, w: 1.5, h: 2.7 }, ...[-1, 0, 1].map((k) => ({ x: k * 0.95, y: 8.6 - Math.abs(k) * 0.1, w: 0.8, h: k ? 2.7 : 3.4 }))]);
    kit.within(move(0, land, 0.1), () => archDoor(kit, 1.5, 2.7)); kit.box('leaded', [3.2, 4, 0.05], [0, 10.4, -0.2]); voussoirs(kit, 0, land + 1.95, 0.42, 0.75, { thick: 0.32, depth: 0.25, count: 9, jambs: 1.95 });
    voussoirs(kit, 0, 10.6, 0.42, 1.6, { thick: 0.3, depth: 0.25, count: 13, jambs: 2 });
    for (const s of [-1, 1]) { kit.within(move(s * 1.9, land + 2, 0.4), () => torch(kit)); kit.within(move(s * 4.6, land + 4.4, 0.55), () => hangBanner(kit, 1.2, 2.8, 0)); }
  });
  kit.within(move(0, 0, front - 0.3), () => { archPanel(kit, 'stone', 2 * half, land - 0.1, 0.6, [{ w: 3, h: 3.7 }]); voussoirs(kit, 0, 2.2, 0.3, 1.5, { thick: 0.45, depth: 0.3, count: 13, jambs: 2.2 }); for (const s of [-1, 1]) kit.within(move(s * 2.6, 2.6, 0.32), () => torch(kit)); });
  kit.within(move(0, 0, -L + 0.3), () => archDoor(kit, 2.8, 3.5)); kit.box('soot', [2, 3, 0.1], [0, land + 1.4, -L - 0.7]);
  kit.box('stone', [2 * half, 0.3, 3.5], [0, land - 0.12, front - 1.6]);
  for (const s of [-1, 1]) {
    const n = 22; const run = 0.32;
    for (let i = 0; i < n; i++) { const y = (land / n) * (n - i); kit.box('stone', [2.5, y, run], [s * (half - 1.25), y / 2, front + (i + 0.5) * run]); }
    balustrade(kit, [s * (half - 2.65), 0.15, front + n * run], [s * (half - 2.65), land + 0.05, front]); balustrade(kit, [s * (half - 2.65), land, front - 0.1], [0, land, front - 0.1], { posts: false });
    kit.barrel(s * 3, front + 1, 0.95);
  }
  // near end: the doors to the courtyard
  kit.within(move(0, 0, L + 0.4, Math.PI), () => { archPanel(kit, 'stone', 2 * aisle + 1, top, 0.8, [{ w: 4, h: 5 }]); archDoor(kit, 4, 5); kit.box('soot', [5, 5.4, 0.1], [0, 2.7, -0.3]); voussoirs(kit, 0, 3, 0.4, 2, { thick: 0.5, depth: 0.3, count: 15, jambs: 3 }); });
  // the map table
  kit.within(move(0, 0, 4.5), () => {
    for (let i = 0; i < 5; i++) kit.box('crate', [0.42, 0.1, 5.4], [-0.86 + i * 0.43, 0.94, 0]);
    for (const z of [-1.9, 1.9]) { kit.box('timber', [1.5, 0.14, 0.4], [0, 0.07, z]); kit.box('timber', [0.5, 0.78, 0.26], [0, 0.48, z]); kit.box('timber', [1.7, 0.12, 0.34], [0, 0.85, z]); }
    kit.box('timber', [0.16, 0.2, 3.8], [0, 0.38, 0]);
    kit.push('chart', new THREE.PlaneGeometry(3.3, 1.86).rotateX(-Math.PI / 2).rotateY(Math.PI / 2), [0, 1.0, -0.1]);
    for (let i = 0; i < 9; i++) { const [x, z] = [(kit.rng() - 0.5) * 1.4, (kit.rng() - 0.5) * 3]; kit.push(i % 2 ? 'soot' : 'brass', new THREE.LatheGeometry([[0.05, 0], [0.05, 0.02], [0.022, 0.05], [0.026, 0.1], [0, 0.15]].map((p) => new THREE.Vector2(...p)), 8), [x, 1.0, z]); }
    for (const [x, z, a] of [[0.6, 2.2, 0.4], [-0.55, 2.35, 1.4], [0.7, -2.2, 1.1], [-0.2, -2.4, 0.2]]) kit.push('canvas', new THREE.CylinderGeometry(0.05, 0.05, 0.6, 8).rotateZ(Math.PI / 2), [x, 1.05, z], [0, a, 0]);
    for (const z of [-2.0, 2.0]) { kit.push('canvas', new THREE.CylinderGeometry(0.03, 0.035, 0.2, 7), [0.1, 1.09, z]); kit.push('flame', new THREE.ConeGeometry(0.025, 0.09, 6), [0.1, 1.24, z]); }
    const chair = (x, z, yaw) => kit.within(move(x, 0, z, yaw), () => {
      kit.box('timber', [0.5, 0.06, 0.48], [0, 0.48, 0]);
      for (const a of [-1, 1]) { kit.box('timber', [0.06, 0.48, 0.06], [a * 0.21, 0.24, 0.2]); kit.box('timber', [0.06, 1.15, 0.06], [a * 0.21, 0.575, -0.21]); kit.box('timber', [0.04, 0.05, 0.4], [a * 0.21, 0.18, 0]); }
      for (let i = 0; i < 3; i++) kit.box('crate', [0.11, 0.42, 0.025], [-0.13 + i * 0.13, 0.84, -0.21]); for (const y of [0.62, 1.1]) kit.box('timber', [0.46, 0.08, 0.05], [0, y, -0.21]);
    });
    for (const s of [-1, 1]) for (const z of [-1.7, -0.5, 0.75, 1.9]) chair(s * (1.42 + kit.rng() * 0.25), z, (-s * Math.PI) / 2 + (kit.rng() - 0.5) * 0.35);
    chair(0, -3.2, 0.05); chair(0.1, 3.3, Math.PI - 0.1);
  });
  for (const [x, z, w, d] of [[0, -8.5, 2.4, 4.6], [3.9, 9, 2, 5], [-3.9, 12, 2, 5], [0, 14.5, 2.6, 4.4], [9.7, 0, 2, 6], [-9.7, -8, 2, 6]]) kit.push('rug', new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2), [x, 0.015, z]);
}

// ---------- black market ----------

const TUNNEL = { from: -36, to: 16 };
const alcove = (z) => { const t = Math.min(1, Math.max(0, 1.35 - Math.abs(z - 7) / 3.6)); return 4.7 * t * t * (3 - 2 * t); };

function marketRock() {
  const position = []; const rock = []; const index = []; const nz = 74; const na = 26;
  for (let i = 0; i <= nz; i++) for (let j = 0; j <= na; j++) {
    const z = TUNNEL.from + ((TUNNEL.to - TUNNEL.from) * i) / nz; const a = (j / na) * Math.PI; const c = Math.cos(a); const s = Math.sin(a);
    const rough = 1 + (lumps(j * 0.55, i * 0.5, 31) - 0.5) * 0.2 + (lumps(j * 0.2, i * 0.17, 32) - 0.5) * 0.16;
    let x = Math.sign(c) * Math.abs(c) ** 0.6 * 6.3 * rough; const y = s ** 0.62 * 6.6 * rough;
    if (c < 0) x -= alcove(z) * Math.min(1, Math.abs(c) * 1.7);
    position.push(x, y - 0.15, z); rock.push(0.2, 0.25, 0.25);
  }
  for (let i = 0; i < nz; i++) for (let j = 0; j < na; j++) { const a = i * (na + 1) + j; index.push(a, a + 1, a + na + 1, a + 1, a + na + 2, a + na + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3)); g.setAttribute('rock', new THREE.Float32BufferAttribute(rock, 3)); g.setIndex(index); g.computeVertexNormals();
  return g;
}

const STALLS = [ // side, z, goods
  [-1, -1.5, 'blades'], [-1, -9.5, 'potions'], [-1, -17, 'cloaks'], [-1, -25, 'potions'], [1, -4.5, 'tools'], [1, -13, 'blades'], [1, -21, 'cloaks']];

function drawMarket(kit) {
  const { from, to } = TUNNEL; const length = to - from; const mid = (from + to) / 2; const C = 0.95;
  for (const s of [-1, 1]) {
    const outer = s < 0 ? 11.5 : 7; sheet(kit, 'paving', 1, 1, (u, v) => { const x = C + u * (outer - C); return [s * x, 0, from + v * length]; }, (u, v) => [(u * (outer - C)) / 4, (v * length) / 4], s < 0);
    kit.box('stone', [0.3, 1.1, length], [s * (C + 0.12), -0.5, mid]);
    for (let i = 0; i < 58; i++) kit.box('stone', [0.42, 0.14, 0.84], [s * (C + 0.17), 0.05, from + (i + 0.5) * (length / 58)]);
  }
  kit.box('soot', [2.2, 0.1, length], [0, -0.95, mid]);
  // plank bridges and the iron grate
  for (const z of [3.2, -5.6, -14.5, -24]) { for (let i = 0; i < 5; i++) kit.box('crate', [3.2, 0.09, 0.28], [(kit.rng() - 0.5) * 0.12, 0.19, z - 0.62 + i * 0.31], [0, (kit.rng() - 0.5) * 0.03, 0]); for (const x of [-1.2, 1.2]) kit.box('timber', [0.16, 0.12, 1.6], [x, 0.11, z]); }
  for (const [z, d] of [[9, 3.4], [-19, 2.6]]) { for (let i = 0; i <= 9; i++) kit.box('iron', [0.05, 0.07, d], [-C + (i * 2 * C) / 9, 0.06, z]); for (let i = 0; i <= d * 4; i++) kit.box('iron', [2 * C, 0.05, 0.05], [0, 0.05, z - d / 2 + i * 0.25]); }
  // timber frames with braces and a log ceiling
  const frames = []; for (let z = 13.5; z > from + 2; z -= 5) frames.push(z);
  frames.forEach((z, i) => {
    for (const s of [-1, 1]) {
      kit.box('timber', [0.5, 4.9, 0.5], [s * 4.95, 2.45, z], [0, 0.04 * i, 0]); kit.box('stone', [0.8, 0.35, 0.8], [s * 4.95, 0.17, z]);
      kit.beam([s * 4.8, 3.4, z], [s * 3.2, 4.9, z], 0.32, 0.3);
      if (i) { kit.beam([s * 4.95, 4.72, z], [s * 4.95, 4.72, z + 5], 0.36, 0.34); kit.beam([s * 4.95, 3.6, z + 0.2], [s * 4.95, 4.6, z + 1.3], 0.24, 0.22); kit.beam([s * 4.95, 3.6, z + 4.8], [s * 4.95, 4.6, z + 3.7], 0.24, 0.22); }
    }
    kit.beam([-5.4, 5.05, z], [5.4, 5.05, z], 0.46, 0.44);
    if (i) for (const x of [-3.6, -2.4, -1.2, 0, 1.2, 2.4, 3.6]) kit.push('timber', new THREE.CylinderGeometry(0.13, 0.15, 5.3, 7).rotateX(Math.PI / 2), [x + (kit.rng() - 0.5) * 0.25, 5.4, z + 2.5], [0, (kit.rng() - 0.5) * 0.05, 0]);
  });
  for (const [x, y, r] of [[-4.15, 4.45, 0.2], [4.2, 4.5, 0.24]]) { kit.push('copper', new THREE.CylinderGeometry(r, r, length, 12, 1, true).rotateX(Math.PI / 2), [x, y, mid]); for (let z = to - 1; z > from; z -= 3.2) { kit.push('copper', new THREE.CylinderGeometry(r * 1.3, r * 1.3, 0.16, 12).rotateX(Math.PI / 2), [x, y, z]); kit.push('iron', new THREE.TorusGeometry(r * 1.32, 0.03, 5, 12), [x, y, z + 0.14]); } }
  // lanterns down the middle
  for (const z of [6, -4, -14, -24]) { kit.beam([0, 5, z], [0, 4.0, z], 0.025, 0.025, 'iron'); kit.within(move(0, 3.55, z), () => kit.lantern(0, 0, 0)); }
  // stalls
  for (const [s, z, goods] of STALLS) kit.within(move(s * 3.75, 0, z, (-s * Math.PI) / 2), () => {
    kit.box('crate', [3.4, 0.09, 1], [0, 0.98, 0.15]); for (let i = 0; i < 9; i++) kit.box('plank', [0.36, 0.88, 0.05], [-1.5 + i * 0.376, 0.5, 0.58]);
    for (const x of [-1.6, 1.6]) for (const zz of [-0.25, 0.55]) kit.box('timber', [0.12, 0.95, 0.12], [x, 0.48, zz]);
    const w = 4; sheet(kit, 'canvas', 10, 6, (u, v) => { const x = (u - 0.5) * w; return [x, 3.25 - v * 0.85 - Math.sin(v * Math.PI) * 0.16 - Math.sin(u * Math.PI) * 0.17 * (0.4 + v) - (v > 0.99 ? 0.2 + 0.07 * Math.sin(u * 31) : 0), -1.05 + Math.min(v, 0.85) * 2.4]; }, (u, v) => [u * 2, v * 1.2]);
    for (const e of [-1, 1]) { kit.beam([e * 1.9, 1.75, -0.95], [e * 1.95, 2.45, 1.0], 0.09); kit.beam([e * 1.95, 3.25, -1.0], [e * 1.95, 2.42, 1.0], 0.08); }
    kit.within(move(1.3, 2.05, 0.75), () => kit.lantern(0, 0, 0)); kit.beam([1.3, 2.45, 0.75], [1.3, 2.7, 0.75], 0.02, 0.02, 'iron');
    if (goods === 'blades') { for (let i = 0; i < 9; i++) { kit.box('steel', [0.05, 0.02, 0.42], [-1.3 + i * 0.2, 1.05, 0.15], [0, 0.25 + (kit.rng() - 0.5) * 0.3, 0]); kit.box('timber', [0.045, 0.04, 0.15], [-1.36 + i * 0.2, 1.05, -0.12], [0, 0.25, 0]); } for (let i = 0; i < 6; i++) { kit.box('steel', [0.05, 0.48, 0.015], [-1 + i * 0.32, 0.62, 0.64]); kit.box('iron', [0.05, 0.16, 0.04], [-1 + i * 0.32, 0.93, 0.64]); } }
    else if (goods === 'potions') { for (let i = 0; i < 16; i++) kit.bottle((i % 8) * 0.36 - 1.25, 1.03, Math.floor(i / 8) * 0.3, 0.8 + kit.rng() * 0.5, i % 5); for (const y of [1.5, 2.0]) { kit.box('plank', [2.6, 0.05, 0.28], [-0.4, y, -0.95]); for (let i = 0; i < 8; i++) kit.bottle(-1.55 + i * 0.32, y + 0.03, -0.95, 0.8 + kit.rng() * 0.4, (i * 3) % 5); } }
    else if (goods === 'cloaks') { kit.beam([-1.7, 2.35, -0.95], [1.7, 2.35, -0.95], 0.07); for (let i = 0; i < 5; i++) sheet(kit, 'cloth', 5, 4, (u, v) => { const x = -1.35 + i * 0.66 + (u - 0.5) * (0.36 + v * 0.26); return [x, 2.33 - v * 1.15, -0.92 + Math.sin(u * 9 + i) * 0.05 * v]; }, (u, v) => [(([9, 13, 7, 9, 13][i] % 4) + 0.1 + u * 0.8) / 4, 1 - (Math.floor([9, 13, 7, 9, 13][i] / 4) + 0.1 + v * 0.8) / 4]); for (let i = 0; i < 4; i++) sack(kit, -1.2 + i * 0.7, 1.02, 0.1, 0.2); }
    else { for (let i = 0; i < 12; i++) kit.box(i % 3 ? 'iron' : 'brass', [0.06, 0.04, 0.22 + kit.rng() * 0.2], [-1.4 + i * 0.24, 1.05, 0.1 + kit.rng() * 0.2], [0, kit.rng() * 3, 0]); for (const x of [0.9, 1.25]) kit.push('barrel', new THREE.LatheGeometry([[0, 0], [0.11, 0.01], [0.15, 0.14], [0.08, 0.27], [0.1, 0.32], [0, 0.32]].map((p) => new THREE.Vector2(...p)), 10), [x, 1.02, 0]); }
    kit.barrel(-2.2, 0.35, 0.8); kit.crate(2.25, 0, 0.3, 0.65, 0.2);
  });
  // chest of knives beside the first stall
  kit.crate(-3.6, 0, 1.5, 0.75, 0.2); kit.within(new THREE.Matrix4().makeRotationX(-1.05).setPosition(-3.55, 0.8, 1.3), () => { kit.box('crate', [1.05, 0.06, 0.7], [0, 0, 0]); for (let i = 0; i < 5; i++) { kit.box('steel', [0.05, 0.02, 0.42], [-0.36 + i * 0.18, 0.05, -0.05]); kit.box('iron', [0.05, 0.03, 0.12], [-0.36 + i * 0.18, 0.05, 0.22]); } });
  // alcove: strong door, nets, stores
  kit.within(move(-10.2, 0, 7.2, Math.PI / 2), () => {
    kit.box('stone', [5.4, 4.6, 0.7], [0, 2.3, -0.5]); strongDoor(kit);   // to the iron storeroom
    kit.barrel(1.8, 0.6, 1.05); kit.barrel(2.5, 1, 1); kit.crate(-1.9, 0, 0.6, 0.95, 0.1); kit.crate(-1.85, 0.95, 0.6, 0.75, 0.4); sack(kit, 1.75, 0.94, 0.6, 0.32); sack(kit, -2.7, 0, 1.2, 0.42); sack(kit, 2.9, 0, 1.9, 0.4);
  });
  for (const [a, b] of [[[-9.7, 4.6, 4.8], [-6.6, 4.7, 5.2]], [[-9.6, 4.4, 9.4], [-6.4, 4.6, 9]]]) for (let i = 0; i < 9; i++) for (const dir of [1, -1]) { const at = (t, d) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - Math.sin(t * Math.PI) * (0.5 + d) - d * 0.35, a[2] + (b[2] - a[2]) * t]; const t0 = i / 9; for (let k = 0; k < 4; k++) kit.beam(at(Math.min(1, Math.max(0, t0 + (dir * k) / 9)), k * 0.42), at(Math.min(1, Math.max(0, t0 + (dir * (k + 1)) / 9)), (k + 1) * 0.42), 0.018, 0.018, 'rope'); }
  // near end: stores on the left, writing table and shelf of bottles on the right, fire bowl
  for (const [x, y, z, size, yaw] of [[-4.1, 0, 11.6, 1.1, 0.1], [-3, 0, 11.9, 0.9, 0.3], [-3.9, 1.1, 11.7, 0.8, 0.5], [-3.1, 0, 10.6, 0.75, -0.1]]) kit.crate(x, y, z, size, yaw);
  sack(kit, -2.4, 0, 10.8, 0.42); sack(kit, -2.3, 0, 11.8, 0.36);
  kit.within(move(3.6, 0, 7, -Math.PI / 2), () => {
    kit.box('crate', [2.8, 0.1, 1.2], [0, 0.95, 0]); for (const x of [-1.25, 1.25]) for (const z of [-0.45, 0.45]) kit.box('timber', [0.14, 0.92, 0.14], [x, 0.46, z]); kit.crate(0.4, 0, 0, 0.7, 0.1);
    kit.push('chart', new THREE.PlaneGeometry(1.1, 0.62).rotateX(-Math.PI / 2), [0.5, 1.01, 0.12]); for (const [x, a] of [[-0.35, 0.5], [1.15, -0.4]]) kit.push('canvas', new THREE.CylinderGeometry(0.05, 0.05, 0.6, 8).rotateZ(Math.PI / 2), [x, 1.06, 0.2], [0, a, 0]);
    kit.box('plank', [1.3, 0.9, 0.05], [-0.7, 1.45, -0.55]); for (const y of [1.02, 1.42, 1.85]) { kit.box('plank', [1.3, 0.04, 0.3], [-0.7, y, -0.4]); if (y < 1.8) for (let i = 0; i < 6; i++) kit.bottle(-1.22 + i * 0.21, y + 0.02, -0.4, 0.95 + kit.rng() * 0.3, (i * 2 + (y > 1.2)) % 5); }
  });
  brazier(kit, 2.1, 0, 4.4, { size: 0.9 });
  // the way back up to the slum
  kit.within(move(2.75, 0, to - 0.62, Math.PI), () => { archDoor(kit, 1.5, 2.6); voussoirs(kit, 0, 1.85, 0.02, 0.75, { thick: 0.3, depth: 0.28, count: 9, jambs: 1.85 }); kit.within(move(1.45, 2.2, 0.05), () => torch(kit)); });
  // far end: stone wall with the drain, near end: rock face
  kit.within(move(0, 0, from + 0.6), () => { archPanel(kit, 'stone', 14, 7.5, 0.8, [{ w: 4.6, h: 4.1 }]); voussoirs(kit, 0, 1.8, 0.4, 2.3, { thick: 0.5, depth: 0.35, count: 15, jambs: 1.8 }); kit.box('soot', [6, 5, 0.1], [0, 2.4, -3]); for (const x of [-2.7, 2.7]) kit.within(move(x, 2.5, 0.42), () => torch(kit)); });
  kit.box('stone', [22, 8, 0.6], [-2, 3.8, to - 0.2]);
}

const MARKET_PEOPLE = () => {
  const people = []; const kinds = ['traveller', 'ranger', 'merchant'];
  STALLS.forEach(([s, z], i) => {
    people.push({ kind: kinds[(i + 2) % 3], x: s * 4.45, y: 0, z: z + 0.2, yaw: (-s * Math.PI) / 2, zone: 'market' });
    people.push({ kind: kinds[i % 2], x: s * 2.55, y: 0, z: z + 0.7, yaw: (s * Math.PI) / 2 - s * 0.2, zone: 'market' });
    if (i % 2 === 0) people.push({ kind: kinds[(i + 1) % 2], x: s * 2.1, y: 0, z: z - 0.5, yaw: (s * Math.PI) / 2 + s * 0.5, zone: 'market' });
  });
  people.push({ kind: 'ranger', x: 2.1, y: 0, z: 1.2, yaw: 2.6, zone: 'market' }, { kind: 'traveller', x: 2.7, y: 0, z: 0.4, yaw: -0.9, zone: 'market' }, { kind: 'traveller', x: -1.8, y: 0, z: -29, yaw: 0.2, zone: 'market' });
  return people;
};

// ---------- rooms ----------

const between = (v, a, b) => Math.min(b, Math.max(a, v));
// `door`: where a visitor stands on entering, facing -z; the way out is right behind (none if `closed`). `ways`: doors to other rooms,
// { x, y, z, yaw, to }, `hidden`: no prompt of its own, a quest leads through it. `steps`: places where a quest has something to do, { step, x, z, face: whom one speaks to there, reach: how near, else as for doors }. `autos`: stairs, whoever walks there goes on without a key, { x, z, r, to }. `water`: { x, y, half, from, to }.
const ROOMS = {
  ...HOUSE_ROOMS,
  ...LODGING_ROOMS,
  'guest-room': GUEST_ROOM,
  'inn-upstairs': INN_LANDING,
  'trap-corridor': TRAP_CORRIDOR,
  'sluice-tunnel': DRAIN_TUNNEL,
  'iron-store': IRON_STORE,
  'boss-sanctum': {
    door: { x: 0, z: 22.6 },
    ways: [{ x: 16.2, y: 0, z: 16.2, yaw: Math.PI / 4 + Math.PI, to: 'trap-corridor' }, { x: -16.2, y: 0, z: 16.2, yaw: (Math.PI * 3) / 4, to: 'sluice-tunnel' }],   // the open arches south-east and south-west
    seed: 31131, draw: drawSanctum, stone: 0xa8a7a5, fog: [0x4a5056, 0.007], sky: [0xaab6c0, 0x6d665b, 4.2],
    view: { position: [-4, 4.6, 21.5], target: [0.6, 5.2, 0] },
    clamp(p, { camera: { maxRadius, minY, maxY } }) { const k = Math.min(1, maxRadius / Math.max(0.01, Math.hypot(p.x, p.z))); p.set(p.x * k, between(p.y, minY, maxY), p.z * k); },
    light(scene) {
      addWindow(scene, windowLight([-42, 23, 10], [1, 0, -1], { intensity: 1000, angle: 0.3, distance: 90 }));
      for (const [x, y, z] of [[20.5, 4.4, 8], [-20.5, 4.4, 8], [20.5, 4.4, -8], [-20.5, 4.4, -8], [0, 9.6, -24.5], [0, 4.4, 21]]) scene.add(warmLight([x, y, z], { intensity: 60, distance: 26, colour: 0xffb877 }));
      scene.add(lightShaft([-23.5, 16.5, 8], [-2, 0, 1], 0.9, 4.2, 0xdfe9f2, 0.075), lightShaft([-26, 16.5, -5], [-9, 0, -2], 0.8, 3, 0xdfe9f2, 0.055), lightShaft([10, 16.5, -24.5], [4, 3, -10], 0.7, 2.4, 0xdfe9f2, 0.05));
    },
  },
  'garrison-hall': {
    door: { x: 0, z: 18.4 }, people: () => [{ kind: 'guard', x: -1.6, y: 0, z: 9.5, yaw: 0.25, zone: 'hall' }], steps: [{ step: 'officer', x: -1.3, z: 10.6, face: { x: -1.6, z: 9.5 } }],   // Lu Hengshan
    seed: 31132, draw: drawGarrison, stone: 0xb9b6b0, fog: [0x2a2c2e, 0.008], sky: [0xb4bdc4, 0x6a6256, 2.6],
    view: { position: [-2.6, 3.3, 17.5], target: [0.6, 3.6, -4] },
    clamp(p) { p.set(between(p.x, -11.6, 11.6), between(p.y, 0.6, 12.4), between(p.z, -19.2, 19.2)); if (Math.abs(p.x) > 6.2 && p.y > 5.6) p.x = Math.sign(p.x) * 6.2; },
    light(scene) {
      addWindow(scene, windowLight([16, 21, -9], [-1, 0, 5], { intensity: 420, angle: 0.5 }));
      for (const [x, z] of [[5.5, 4], [-5.5, 4], [5.5, -4], [-5.5, -4], [0, -13.5], [-9, 10], [9, 10]]) scene.add(warmLight([x, 3.6, z], { intensity: 22, distance: 16, colour: 0xffb877 }));
      scene.add(lightShaft([6.6, 11, -4], [-2.5, 0, 1], 0.7, 1.9, 0xeaf0f4, 0.075), lightShaft([6.6, 11, -12], [-2, 0, -8], 0.7, 1.9, 0xeaf0f4, 0.075), lightShaft([0, 10.6, -19.4], [0, 0.5, -3], 1.4, 2.6, 0xeaf0f4, 0.06));
    },
  },
  'black-market': {
    door: { x: 2.75, z: 13.4 }, wet: 0.9, environment: 0.05,
    ways: [{ x: 1.7, y: 0, z: -33.9, yaw: 0, to: 'sluice-tunnel' }, { x: -8.8, y: 0, z: 7.2, yaw: Math.PI / 2, to: 'iron-store' }], steps: [{ step: 'messenger', x: -1.8, z: -29, face: { x: -1.8, z: -29 } }], water: [{ x: 0, y: -0.32, half: 1, from: TUNNEL.to, to: TUNNEL.from }],
    seed: 31133, draw: drawMarket, stone: 0x77726a, fog: [0x0e1115, 0.02], sky: [0x6f7f92, 0x463d32, 1.8],
    view: { position: [0.9, 2.5, 13.6], target: [-0.5, 2.0, 2] },
    clamp(p) { const left = -4.2 - Math.max(0, alcove(p.z) - 0.4); p.set(between(p.x, left, 4.2), between(p.y, 0.5, 4.3), between(p.z, -33, 14.8)); },
    light(scene) {
      for (const [x, y, z, k] of [[0, 3.3, 6, 26], [0, 3.3, -4, 26], [0, 3.3, -14, 26], [0, 3.3, -24, 26], [-2.7, 2, -2.6, 13], [2.7, 2, -5, 13], [2.1, 1.3, 4.4, 16], [-7.6, 3, 7, 9]]) scene.add(warmLight([x, y, z], { intensity: k * 1.9, distance: 15, colour: 0xffb068 }));
    },
    people: MARKET_PEOPLE,
  },
};
const DAY_LAMP = 0xcfe0ee;       // the lamps that stand for daylight, see day() in house-rooms.js
const NIGHT_GLASS = new THREE.Color();
export const hasInterior = (id) => id in ROOMS;

/** Build a room. `material`: the town's material set; `combat`: blockout.json combat; `variant`: house number. Returns { scene, view, door, clamp, measure, update, dispose }. */
export function createInterior(id, material, combat, variant = 0) {
  const room = ROOMS[id]; const scene = new THREE.Scene(); const own = new Map(); const textures = [];
  scene.name = `interior_${id}`; scene.background = new THREE.Color(room.fog[0]); scene.fog = new THREE.FogExp2(...room.fog); scene.environmentIntensity = room.environment ?? 0.14;
  const wet = room.wet ?? 0;
  const keep = (texture) => { textures.push(texture); return texture; };
  const std = (options) => new THREE.MeshStandardMaterial(options);
  const make = {
    paving: () => { const { map, normalMap, orm } = pavingMaps(room.seed, wet); [map, normalMap, orm].forEach(keep); return std({ map, normalMap, roughnessMap: orm, roughness: 1, color: wet ? 0x8d8a84 : 0xc4c1ba, side: THREE.DoubleSide }); },
    crest: () => std({ map: keep(crestTexture()), roughness: 0.62 }),
    crestcloth: () => std({ map: keep(bannerCloth()), roughness: 0.95, side: THREE.DoubleSide }),
    rug: () => std({ map: keep(rugTexture()), roughness: 1 }),
    chart: () => std({ map: keep(chartTexture()), roughness: 0.95 }),
    daylight: () => new THREE.MeshBasicMaterial({ color: new THREE.Color(1.5, 1.62, 1.72), fog: false }),
    leaded: () => new THREE.MeshBasicMaterial({ map: keep(leadedTexture()), color: new THREE.Color(1.5, 1.55, 1.6), fog: false }),
    vista: () => new THREE.MeshBasicMaterial({ map: keep(vistaTexture()), color: new THREE.Color(1.25, 1.22, 1.18), fog: false }),
    copper: () => std({ color: 0x5d4434, roughness: 0.55, metalness: 0.35 }),
    stone: () => { const m = material('stone').clone(); m.color.setHex(room.stone); m.side = THREE.DoubleSide; return m; },
    vault: () => make.stone(),
  };
  const mats = (name) => { if (!make[name]) return material(name); if (!own.has(name)) own.set(name, make[name]()); return own.get(name); };
  const kit = createBuilder(room.seed + variant);
  room.draw(kit, combat, variant);
  const group = kit.build(`room_${id}`, mats);
  scene.add(group);
  for (const mesh of group.children) if (['daylight', 'leaded', 'vista', 'vault'].some((name) => mesh.name.endsWith(name))) mesh.castShadow = false;   // sunlight comes in from outside
  scene.add(new THREE.HemisphereLight(...room.sky));
  room.light?.(scene);
  for (const { at, ...options } of room.lamps?.(variant) ?? []) scene.add(warmLight(at, options));

  const machine = room.start?.(scene) ?? null;   // moving traps
  let crowd = null; let gone = false; let clock = 0;
  if (id === 'black-market') {
    own.set('rock', createRockMaterial({ ore: 0.4, colour: 0x8b8378 })); keep(own.get('rock').map);
    const walls = new THREE.Mesh(marketRock(), own.get('rock')); walls.receiveShadow = true; scene.add(walls);
  }
  if (room.water) {
    own.set('water', std({ color: 0x0c1214, roughness: 0.08, metalness: 0.1, normalMap: own.get('paving').normalMap, normalScale: new THREE.Vector2(0.12, 0.12) }));
    for (const { x, y, half, from, to } of room.water) {
      const water = new THREE.Mesh(new THREE.PlaneGeometry(half * 2, from - to).rotateX(-Math.PI / 2), own.get('water'));
      const uv = water.geometry.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * half * 0.7, (uv.getY(i) * (from - to)) / 2.9);
      water.position.set(x, y, (from + to) / 2);
      scene.add(water);
    }
  }
  const free = (root) => root.traverse((object) => { object.geometry?.dispose(); if (object.isLight) object.dispose(); if (object.material?.isShaderMaterial) object.material.dispose(); });
  const freeCrowd = () => { crowd.group.traverse((mesh) => { if (!mesh.isMesh) return; mesh.geometry.dispose(); for (const value of Object.values(mesh.material)) if (value?.isTexture) value.dispose(); mesh.material.dispose(); }); crowd.dispose(); };
  const people = room.people?.(variant) ?? [];
  if (people.length) createVillagers(people).then((made) => { crowd = made; if (gone) freeCrowd(); else scene.add(crowd.group); }).catch((error) => console.warn('Floor 31 market people did not load.', error));
  const flicker = []; scene.traverse((object) => { if (object.isPointLight) flicker.push({ light: object, base: object.intensity, phase: flicker.length * 2.1 }); });
  return {
    id, scene, view: room.view, door: room.door, closed: !!room.closed, ways: room.ways ?? [], steps: room.steps ?? [], autos: room.autos ?? [], machine,
    /** Night outside: the windows go dark, and so does the light that falls in by them. `dark`: 0 to 1. */
    setNight(dark) {
      for (const name of ['daylight', 'leaded', 'vista']) { const m = own.get(name); if (!m) continue; m.userData.day ??= m.color.clone(); m.color.copy(m.userData.day).multiply(NIGHT_GLASS.setRGB(1 - dark * 0.93, 1 - dark * 0.9, 1 - dark * 0.8)); }
      for (const one of flicker) if (one.light.color.getHex() === DAY_LAMP) one.dim = 1 - dark * 0.9;
      if (room.light) return;   // made for one hour only, as the guest room of the inn
      scene.traverse((object) => { if (object.isHemisphereLight) object.intensity = room.sky[2] * (1 - dark * 0.5); });
    },
    /** Round things that stand in the way, for the ground's setPeople(). */
    obstacles: () => [...people.map(({ x, y, z }) => ({ x, y, z, radius: 0.28 })), ...(machine?.blockers?.() ?? [])],
    /** The floor of this room for a walking player, see walk-ground.js. */
    measure() {
      const box = new THREE.Box3().setFromObject(group); const soft = /_(cloth|crestcloth|flame|rope|potion|rug|chart|soot|leaded|vista|daylight)$/;
      const each = (add) => group.traverse((mesh) => {
        if (!mesh.isMesh || soft.test(mesh.name)) return;
        const p = mesh.geometry.attributes.position.array; for (let i = 0; i < p.length; i += 9) add(p[i], p[i + 1], p[i + 2], p[i + 3], p[i + 4], p[i + 5], p[i + 6], p[i + 7], p[i + 8], false);
      });
      const cell = box.max.x - box.min.x > 16 ? 0.25 : 0.125;
      const area = [box.min.x, box.min.z, box.max.x, box.max.z];
      return createGround(measureGround({ area, cell, seeds: [[room.door.x, room.door.y ?? 0, room.door.z]], each, low: -3, high: 30 }), this.obstacles());
    },
    clamp: (point) => room.clamp(point, combat),
    /** `focus`: what the camera of a player looks at, or null; nobody stands in between. */
    update(camera, dt, focus = null) {
      clock += dt;
      for (const { light, base, phase, dim = 1 } of flicker) light.intensity = base * dim * (0.93 + 0.05 * Math.sin(clock * 9 + phase) + 0.04 * Math.sin(clock * 23 + phase * 3));
      crowd?.update(camera, dt, focus);
      machine?.update(dt, camera, focus);
    },
    dispose() {
      gone = true; machine?.dispose(); if (crowd) { scene.remove(crowd.group); freeCrowd(); }
      free(scene); for (const m of own.values()) m.dispose(); for (const t of textures) t.dispose(); scene.clear();
    },
  };
}
