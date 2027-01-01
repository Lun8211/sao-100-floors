/**
 * Shared kit for the Floor 31 buildings (greystone-inn.js, black-iron-smithy.js, twin-scales.js, town-houses.js, slum-houses.js).
 * Units: metres, +Y up, ground at y = 0, front = +Z. Textures are drawn in code from fixed seeds.
 * A builder collects parts per material and merges them, so a building costs one draw call per material.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), a | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---------- textures (one tile = `metres` across) ----------

function canvasTexture(size, draw, { srgb = true, repeat = true } = {}) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  draw(canvas.getContext('2d'), size);
  const texture = new THREE.CanvasTexture(canvas);
  if (repeat) texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  texture.anisotropy = 8;
  return texture;
}

// Draws colour and height together so stains, joints and relief always line up.
function surface(size, paint) {
  const height = document.createElement('canvas');
  height.width = height.height = size;
  const h = height.getContext('2d');
  h.fillStyle = '#808080';
  h.fillRect(0, 0, size, size);
  const map = canvasTexture(size, (c) => paint(c, h, size));
  const bumpMap = canvasTexture(size, (c) => c.drawImage(height, 0, 0), { srgb: false });
  return { map, bumpMap };
}

function speckle(ctx, size, rng, count, colours, min, max, alpha) {
  for (let i = 0; i < count; i++) {
    const r = min + rng() * (max - min);
    const x = rng() * size;
    const y = rng() * size;
    ctx.globalAlpha = alpha * (0.4 + rng() * 0.6);
    ctx.fillStyle = colours[Math.floor(rng() * colours.length)];
    for (const dx of [0, -size, size]) for (const dy of [0, -size, size]) {
      if (x + dx < -r || x + dx > size + r || y + dy < -r || y + dy > size + r) continue;
      ctx.beginPath();
      ctx.ellipse(x + dx, y + dy, r, r * (0.45 + (i % 5) * 0.12), i, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.globalAlpha = 1;
}

function stoneSurface(rng) {
  return surface(512, (c, h, s) => {
    c.fillStyle = '#5d5a53'; c.fillRect(0, 0, s, s);
    h.fillStyle = '#303030'; h.fillRect(0, 0, s, s);
    const rows = 8;
    for (let row = 0; row < rows; row++) {
      const y = (row * s) / rows;
      const offset = rng() * 90;
      let x = 0;
      while (x < s - 1) {
        let w = 62 + rng() * 74;
        if (s - x - w < 55) w = s - x;
        const light = 122 + rng() * 52;
        for (const wrap of [0, -s]) {
          const px = x + offset + wrap;
          c.fillStyle = `rgb(${light + 5},${light},${light - 13})`;
          c.beginPath(); c.roundRect(px + 3, y + 3, w - 6, s / rows - 6, 7); c.fill();
          h.fillStyle = `rgb(${light + 40},${light + 40},${light + 40})`;
          h.beginPath(); h.roundRect(px + 4, y + 4, w - 8, s / rows - 8, 8); h.fill();
        }
        x += w;
      }
    }
    speckle(c, s, rng, 900, ['#3f3d38', '#c4beae', '#6f6d5e'], 1, 7, 0.24);
    speckle(h, s, rng, 700, ['#404040', '#d0d0d0'], 1, 6, 0.3);
  });
}

function plasterSurface(rng) {
  return surface(512, (c, h, s) => {
    c.fillStyle = '#c3bba9'; c.fillRect(0, 0, s, s);
    speckle(c, s, rng, 260, ['#a39b89', '#d8d0bf', '#8d8778'], 12, 60, 0.16);
    speckle(c, s, rng, 1300, ['#7d776a', '#e2dbcb'], 1, 4, 0.22);
    speckle(h, s, rng, 500, ['#686868', '#a4a4a4'], 3, 20, 0.35);
    // Missing plaster with the masonry showing, as on the picture's gable wall.
    for (let i = 0; i < 12; i++) {
      const x = 50 + rng() * (s - 100);
      const y = 40 + rng() * (s - 80);
      const r = 6 + rng() * 15;
      const points = Array.from({ length: 15 }, (_, k) => {
        const a = (k / 11) * Math.PI * 2;
        const q = r * (0.45 + rng() * 0.75);
        return [x + Math.cos(a) * q * 1.3, y + Math.sin(a) * q];
      });
      for (const [ctx, fill] of [[c, '#a29a8a'], [h, '#565656']]) {
        ctx.fillStyle = fill; ctx.beginPath();
        points.forEach(([px, py], k) => (k ? ctx.lineTo(px, py) : ctx.moveTo(px, py)));
        ctx.closePath(); ctx.fill();
      }
    }
    for (let i = 0; i < 16; i++) {
      let x = rng() * s; let y = rng() * s;
      c.strokeStyle = 'rgba(70,64,54,.42)'; c.lineWidth = 1.2; c.beginPath(); c.moveTo(x, y);
      for (let k = 0; k < 7; k++) { x += (rng() - 0.5) * 36; y += rng() * 24; c.lineTo(x, y); }
      c.stroke();
    }
  });
}

function timberSurface(rng) {
  return surface(256, (c, h, s) => { // grain runs along u
    c.fillStyle = '#524a42'; c.fillRect(0, 0, s, s);
    for (let i = 0; i < 190; i++) {
      const y = rng() * s;
      const dark = rng() < 0.55;
      const amp = rng() * 2.4;
      for (const [ctx, colour] of [[c, dark ? 'rgba(22,19,17,.42)' : 'rgba(140,128,114,.32)'], [h, dark ? 'rgba(30,30,30,.5)' : 'rgba(200,200,200,.35)']]) {
        ctx.strokeStyle = colour; ctx.lineWidth = 0.7 + (i % 4) * 0.5; ctx.beginPath();
        for (let x = 0; x <= s; x += 16) {
          const yy = y + Math.sin((x / s) * Math.PI * 2 + i) * amp;
          if (x) ctx.lineTo(x, yy); else ctx.moveTo(x, yy);
        }
        ctx.stroke();
      }
    }
  });
}

function slateSurface(rng) {
  return surface(512, (c, h, s) => { // u along the course; one course is one v tile
    const count = 9;
    c.fillStyle = '#14171b'; c.fillRect(0, 0, s, s);
    h.fillStyle = '#202020'; h.fillRect(0, 0, s, s);
    for (let i = 0; i < count; i++) {
      const w = s / count;
      const l = 62 + rng() * 36;
      const drop = rng() * 34;
      c.fillStyle = `rgb(${l},${l + 3},${l + 6})`; c.fillRect(i * w + 2, drop, w - 4, s);
      const g = 120 + rng() * 100;
      h.fillStyle = `rgb(${g},${g},${g})`; h.fillRect(i * w + 3, drop, w - 6, s);
    }
    speckle(c, s, rng, 420, ['#2c3238', '#7d8790', '#59604f'], 2, 15, 0.22);
    speckle(h, s, rng, 300, ['#505050', '#d0d0d0'], 2, 12, 0.22);
  });
}

function glowTexture(rng) {
  return canvasTexture(256, (c, s) => {
    const g = c.createRadialGradient(s * 0.5, s * 0.62, 8, s * 0.5, s * 0.55, s * 0.72);
    g.addColorStop(0, '#ffd890'); g.addColorStop(0.42, '#e8973c'); g.addColorStop(1, '#6d3512');
    c.fillStyle = g; c.fillRect(0, 0, s, s);
    speckle(c, s, rng, 60, ['#ffe9b8', '#7a3d14'], 8, 34, 0.2);
  }, { repeat: false });
}

export function signTexture(lines, { background, ink, border, width = 512, height = 256 }) {
  const canvas = document.createElement('canvas');
  canvas.width = width; canvas.height = height;
  const c = canvas.getContext('2d');
  c.fillStyle = background; c.fillRect(0, 0, width, height);
  c.strokeStyle = border; c.lineWidth = 9; c.strokeRect(14, 14, width - 28, height - 28);
  c.fillStyle = ink; c.textAlign = 'center'; c.textBaseline = 'middle';
  lines.forEach(([text, font, y]) => { c.font = font; c.fillText(text, width / 2, y, width - 60); });
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

// Colours for small glassware; a part picks one through its UVs, so every bottle shares a draw call.
const POTIONS = ['#8a3a34', '#3f6485', '#46786f', '#96713a', '#93a5ab'];

function paletteTexture() {
  return canvasTexture(POTIONS.length * 8, (c, s) => {
    POTIONS.forEach((colour, i) => { c.fillStyle = colour; c.fillRect(i * 8, 0, 8, s); });
  }, { repeat: false });
}

// Hay: strands along v.
function strawSurface(rng) {
  return surface(256, (c, h, s) => {
    c.fillStyle = '#7d6a45'; c.fillRect(0, 0, s, s); c.lineCap = h.lineCap = 'round';
    for (let i = 0; i < 1500; i++) {
      const x = rng() * s; const y = rng() * s; const l = 18 + rng() * 60; const lean = (rng() - 0.5) * 16; const k = 0.55 + (i / 1500) * 0.4 + rng() * 0.25;
      c.strokeStyle = `rgb(${Math.min(255, 196 * k) | 0},${Math.min(255, 168 * k) | 0},${Math.min(255, 112 * k) | 0})`; h.strokeStyle = `rgb(${200 * k | 0},${200 * k | 0},${200 * k | 0})`; c.lineWidth = h.lineWidth = 0.8 + rng() * 1.5;
      for (const ctx of [c, h]) for (const dx of [0, -s]) for (const dy of [0, -s]) { ctx.beginPath(); ctx.moveTo(x + dx, y + dy); ctx.quadraticCurveTo(x + dx + lean, y + dy + l / 2, x + dx + lean * 0.6, y + dy + l); ctx.stroke(); }
    }
  });
}

const leafAt = (c, x, y, r, turn, colour) => { c.fillStyle = colour; c.beginPath(); c.ellipse(x, y, r, r * 0.55, turn, 0, Math.PI * 2); c.fill(); };
const leafTone = (rng, k) => `rgb(${(74 + rng() * 34) * k | 0},${(94 + rng() * 34) * k | 0},${(48 + rng() * 20) * k | 0})`;
/** Dense small leaves, dark between them. */
function leafSurface(rng) {
  return surface(256, (c, h, s) => {
    c.fillStyle = '#20291a'; c.fillRect(0, 0, s, s);
    for (let i = 0; i < 1500; i++) {
      const x = rng() * s; const y = rng() * s; const r = 4 + rng() * 5; const turn = rng() * 6.3; const k = 0.6 + (i / 1500) * 0.4; const tone = leafTone(rng, k); const grey = `rgb(${190 * k | 0},${190 * k | 0},${190 * k | 0})`;
      for (const dx of [0, s, -s]) for (const dy of [0, s, -s]) if (x + dx > -10 && x + dx < s + 10 && y + dy > -10 && y + dy < s + 10) { leafAt(c, x + dx, y + dy, r, turn, tone); leafAt(h, x + dx, y + dy, r, turn, grey); }
    }
  });
}
/** One spray of leaves on a transparent ground, its foot at the bottom. */
function sprayTexture(rng) {
  return canvasTexture(128, (c, s) => {
    c.fillStyle = 'rgba(70,90,46,0.01)'; c.fillRect(0, 0, s, s);
    const twig = (x, y, turn, long, depth) => {
      const [ex, ey] = [x + Math.sin(turn) * long, y - Math.cos(turn) * long]; c.strokeStyle = '#4b3f2c'; c.lineWidth = 1.2 + depth; c.beginPath(); c.moveTo(x, y); c.lineTo(ex, ey); c.stroke();
      if (depth) for (const t of [0.35, 0.65, 0.95]) for (const f of [-1, 1]) twig(x + (ex - x) * t, y + (ey - y) * t, turn + f * (0.55 + rng() * 0.45), long * (0.42 + rng() * 0.12), depth - 1);
      for (let i = 0; i < 5; i++) { const t = 0.3 + i * 0.17; const f = i % 2 ? 1 : -1; leafAt(c, x + (ex - x) * t + Math.cos(turn) * f * 5, y + (ey - y) * t + Math.sin(turn) * f * 5, 5 + rng() * 2.5, turn + f * 0.8 - Math.PI / 2, leafTone(rng, 0.75 + rng() * 0.45)); }
    };
    twig(s / 2, s - 2, 0, s * 0.62, 2);
  }, { repeat: false });
}

function canvasSurface(rng) {
  return canvasTexture(256, (c, s) => {
    c.fillStyle = '#aaa395'; c.fillRect(0, 0, s, s);
    for (let i = 0; i < s; i += 3) { c.fillStyle = `rgba(60,54,46,${0.05 + rng() * 0.07})`; c.fillRect(i, 0, 1, s); c.fillRect(0, i, s, 1); }
    speckle(c, s, rng, 70, ['#7e776a', '#c6bfb0', '#6b6459'], 8, 40, 0.16);
  });
}

// Old sooty brick, 2 m across: 24 courses of 8 bricks, some burnt, some worn back.
function brickSurface(rng) {
  return surface(512, (c, h, s) => {
    c.fillStyle = '#5e5a54'; c.fillRect(0, 0, s, s);
    h.fillStyle = '#484848'; h.fillRect(0, 0, s, s);
    const rows = 24; const w = s / 8; const course = s / rows;
    for (let row = 0; row < rows; row++) for (let i = -1; i < 8; i++) {
      const x = i * w + (row % 2) * (w / 2); const y = row * course;
      const l = 0.72 + ((row * 7 + ((i + 8) % 8) * 13) % 11) * 0.045 + (rng() - 0.5) * 0.06;   // both halves of a wrapped brick match
      const burnt = (row * 5 + ((i + 8) % 8) * 3) % 13 === 0 ? 0.55 : 1;
      c.fillStyle = `rgb(${122 * l * burnt},${97 * l * burnt},${84 * l * burnt})`;
      c.beginPath(); c.roundRect(x + 1.5, y + 1.5, w - 3, course - 3.5, 3); c.fill();
      const g = 150 + rng() * 80;
      h.fillStyle = `rgb(${g},${g},${g})`;
      h.beginPath(); h.roundRect(x + 2, y + 2, w - 4, course - 4.5, 3); h.fill();
    }
    speckle(c, s, rng, 320, ['#1f1c19', '#8d867c', '#2f2b27'], 8, 52, 0.17);
    speckle(c, s, rng, 1400, ['#2e2925', '#b39c88'], 1, 3, 0.3);
    speckle(h, s, rng, 700, ['#404040', '#d0d0d0'], 1, 5, 0.3);
  });
}

// Faded cloth in 4 x 4 swatches; a garment picks one through its UVs, so all the washing shares a draw call.
export const SWATCHES = 4;
const DYES = ['#d9d3c4', '#c9c4b8', '#b9ad95', '#d2cbbd', '#8797a5', '#5f7186', '#9a5b4c', '#b08a56',
  '#7d8064', '#7b6554', '#a39d92', '#c7b7a0', '#d5cfc0', '#8e9aa0', '#a5705c', '#c4bba9'];
function clothTexture(rng) {
  return canvasTexture(256, (c, s) => {
    const q = s / SWATCHES;
    DYES.forEach((dye, i) => {
      const x = (i % SWATCHES) * q; const y = Math.floor(i / SWATCHES) * q;
      c.save(); c.beginPath(); c.rect(x, y, q, q); c.clip();
      c.fillStyle = dye; c.fillRect(x, y, q, q);
      if (i % 4 === 3) for (let k = 4; k < q; k += 9) { c.fillStyle = 'rgba(70,84,110,.4)'; c.fillRect(x + k, y, 3, q); }        // stripes
      if (i === 6 || i === 13) for (let k = 5; k < q; k += 12) { c.fillStyle = 'rgba(235,225,205,.22)'; c.fillRect(x + k, y, 4, q); c.fillRect(x, y + k, q, 4); }  // checks
      for (let k = 0; k < 9; k++) { // folds and stains
        c.fillStyle = k % 3 ? 'rgba(40,34,28,.1)' : 'rgba(255,250,235,.12)';
        c.fillRect(x + rng() * q, y, 1.5 + rng() * 5, q);
      }
      c.fillStyle = 'rgba(84,66,44,.2)'; c.beginPath(); c.ellipse(x + rng() * q, y + q * (0.5 + rng() * 0.5), 6 + rng() * 9, 4 + rng() * 6, 0, 0, 7); c.fill();
      if (i % 5 === 2) { c.fillStyle = 'rgba(66,58,50,.55)'; c.fillRect(x + q * 0.55, y + q * 0.6, 13, 12); }                     // a patch
      c.restore();
    });
  }, { repeat: false });
}

function bannerTexture() {
  const texture = signTexture([], { background: '#234a7a', ink: '#c9d6e4', border: '#7f9fc2', width: 256, height: 512 });
  const c = texture.image.getContext('2d');
  c.strokeStyle = c.fillStyle = '#c9d6e4'; c.lineWidth = 13; c.lineCap = 'round';
  c.beginPath(); c.moveTo(128, 110); c.lineTo(128, 350); c.stroke();
  for (const s of [-1, 1]) {
    c.beginPath(); c.moveTo(128 + s * 62, 135); c.lineTo(128 + s * 62, 210); c.quadraticCurveTo(128 + s * 58, 268, 128, 286); c.stroke();
    c.beginPath(); c.moveTo(128 + s * 31, 165); c.lineTo(128 + s * 31, 222); c.stroke();
  }
  c.beginPath(); c.moveTo(128, 74); c.lineTo(150, 122); c.lineTo(106, 122); c.fill();
  return texture;
}

/** One material set for all buildings. Materials are made on first use. `extra`: more of them, as functions by name. */
export function createTownMaterials(extra = {}) {
  const rng = mulberry32(31031);
  const std = (options) => new THREE.MeshStandardMaterial(options);
  const own = mulberry32;   // these draw from their own seeds, so that the older surfaces stay as they are
  let timber;
  const wood = () => (timber ??= timberSurface(rng));
  const make = {
    stone: () => std({ ...stoneSurface(rng), bumpScale: 3, roughness: 0.86 }),
    plaster: () => std({ ...plasterSurface(rng), bumpScale: 1.6, roughness: 0.93 }),
    timber: () => std({ ...wood(), bumpScale: 1.4, roughness: 0.8 }),
    plank: () => std({ ...wood(), bumpScale: 1.4, roughness: 0.76, color: 0xf3dcc2 }),
    barrel: () => std({ ...wood(), bumpScale: 1.4, roughness: 0.7, color: 0xf0cda6 }),
    crate: () => std({ ...wood(), bumpScale: 1, roughness: 0.82, color: new THREE.Color(1.9, 1.5, 1.12) }),
    slate: () => std({ ...slateSurface(rng), bumpScale: 2.4, roughness: 0.6, metalness: 0.06, side: THREE.DoubleSide }),
    iron: () => std({ color: 0x1b1d20, roughness: 0.5, metalness: 0.75, side: THREE.DoubleSide }),
    mithril: () => std({ color: 0x9fb6c8, roughness: 0.25, metalness: 0.6, emissive: 0x3c6a90, emissiveIntensity: 0.12, flatShading: true }),
    steel: () => std({ color: 0x9aa3ab, roughness: 0.34, metalness: 0.7 }),
    brass: () => std({ color: 0xa98a4e, roughness: 0.42, metalness: 0.65, side: THREE.DoubleSide }),
    soot: () => std({ color: 0x17130f, roughness: 1 }),
    glow: () => std({ color: 0x20140a, roughness: 0.6, emissive: 0xffffff, emissiveMap: glowTexture(rng), emissiveIntensity: 1.0 }),
    glass: () => std({ color: 0x1c252b, roughness: 0.22, metalness: 0.1 }),   // unlit window
    lamp: () => std({ color: 0x3a2210, emissive: 0xffb45a, emissiveIntensity: 2.4 }),
    ember: () => std({ color: 0x200a02, emissive: 0xff4a10, emissiveIntensity: 2.2, flatShading: true }),
    flame: () => std({ color: 0x3a1a0a, emissive: 0xff6a14, emissiveIntensity: 2, transparent: true, opacity: 0.72, depthWrite: false }),
    leaf: () => std({ ...leafSurface(own(31211)), color: 0xc4c8b4, bumpScale: 2, roughness: 0.95 }),
    leafspray: () => { // both sides take the light of the mass they grow from
      const spray = std({ map: sprayTexture(own(31212)), color: 0xc4c8b4, alphaTest: 0.45, roughness: 0.95, side: THREE.DoubleSide });
      spray.onBeforeCompile = (shader) => { shader.fragmentShader = shader.fragmentShader.replace('#include <normal_fragment_begin>', THREE.ShaderChunk.normal_fragment_begin.replace(/gl_FrontFacing \? 1\.0 : ?- ?1\.0/, '1.0')); };
      return spray;
    },
    rope: () => std({ color: 0x9c8258, roughness: 0.95 }),
    ropestraw: () => std({ ...strawSurface(own(31213)), bumpScale: 1.6, roughness: 0.95 }),   // hay
    canvas: () => std({ map: canvasSurface(rng), color: 0xb5aa98, roughness: 0.95, side: THREE.DoubleSide }),
    brick: () => std({ ...brickSurface(rng), bumpScale: 2.2, roughness: 0.92 }),
    cloth: () => std({ map: clothTexture(rng), color: 0xd8d2c8, roughness: 0.96, side: THREE.DoubleSide }),
    banner: () => std({ map: bannerTexture(), roughness: 0.9, side: THREE.DoubleSide }),
    ...extra,
    potion: () => { const map = paletteTexture(); return std({ map, color: 0x8c8c8c, emissive: 0xffffff, emissiveMap: map, emissiveIntensity: 0.16, roughness: 0.14 }); },
  };
  const made = new Map();
  return (name) => {
    if (!made.has(name)) made.set(name, make[name]());
    return made.get(name);
  };
}

const NO_SHADOW = new Set(['rope', 'glow', 'glass', 'lamp', 'ember', 'flame', 'potion', 'leafspray']);

/** `detail: false` builds the same shapes for distant viewing: no glazing bars, rafter ends, hoops or slate edges. */
export function createBuilder(seed, { detail = true } = {}) {
  const rng = mulberry32(seed);
  const parts = new Map();   // material name -> geometries
  const TILE = { stone: 2.6, brick: 2, plaster: 3.2, timber: 1.1, plank: 1.1, iron: 1, barrel: 1.1, crate: 1.5 };

  const _m = new THREE.Matrix4();
  const _q = new THREE.Quaternion();
  const _e = new THREE.Euler();
  const ONE = new THREE.Vector3(1, 1, 1);
  let frameMatrix = null;    // set by within()
  const doors = [];          // [position, outward direction] of every door at ground level, for walking players

  function push(material, geometry, position = [0, 0, 0], rotation = [0, 0, 0]) {
    const g = geometry.index ? geometry.toNonIndexed() : geometry;
    if (g !== geometry) geometry.dispose();
    for (const name of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(name)) g.deleteAttribute(name);
    _q.setFromEuler(_e.set(...rotation));
    g.applyMatrix4(_m.compose(new THREE.Vector3(...position), _q, ONE));
    if (frameMatrix) g.applyMatrix4(frameMatrix);
    if (!parts.has(material)) parts.set(material, []);
    parts.get(material).push(g);
  }

  // Everything `draw` builds is placed by `matrix` (rotation and position only). Can be nested.
  function within(matrix, draw) {
    const outer = frameMatrix;
    frameMatrix = outer ? outer.clone().multiply(matrix) : matrix;
    draw();
    frameMatrix = outer;
  }

  // A box whose texture is in metres, with the grain (u) along its longest side.
  // `onFace`: a distant part lying on a wall; its back and, for timber, its two ends are left out.
  function box(material, [w, h, d], position, rotation, onFace = false) {
    let g = new THREE.BoxGeometry(w, h, d);
    if (onFace) {
      const ends = material === 'timber' ? (w > h ? [0, 1] : [2, 3]) : [];   // face order: +x -x +y -y +z -z
      const index = [...g.index.array].filter((_, i) => { const face = Math.floor(i / 6); return face !== 5 && !ends.includes(face); });
      g.setIndex(index);
    }
    g = g.toNonIndexed();
    const p = g.attributes.position;
    const n = g.attributes.normal;
    const uv = g.attributes.uv;
    const tile = TILE[material] ?? 1;
    const size = [w, h, d];
    const grain = material === 'timber' || material === 'plank' || material === 'crate';
    const shift = [rng(), rng()];
    for (let i = 0; i < p.count; i++) {
      const axis = Math.abs(n.getX(i)) > 0.5 ? 0 : Math.abs(n.getY(i)) > 0.5 ? 1 : 2;
      let [a, b] = axis === 0 ? [2, 1] : axis === 1 ? [0, 2] : [0, 1];
      if (grain && size[b] > size[a]) [a, b] = [b, a];
      uv.setXY(i, p.getComponent(i, a) / tile + shift[0], p.getComponent(i, b) / tile + shift[1]);
    }
    push(material, g, position, rotation);
  }

  // Beam between two points, square section.
  function beam(from, to, width = 0.2, depth = width, material = 'timber') {
    const a = new THREE.Vector3(...from);
    const b = new THREE.Vector3(...to);
    const dir = b.clone().sub(a);
    const e = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(1, 0, 0), dir.clone().normalize()));
    const mid = a.add(b).multiplyScalar(0.5);
    box(material, [dir.length(), width, depth], mid.toArray(), [e.x, e.y, e.z]);
  }

  function cylinder(material, r0, r1, h, position, segments = 10) {
    push(material, new THREE.CylinderGeometry(r0, r1, h, segments), position);
  }

  // Runs `draw` in a wall frame: x along the wall, y up, z = outward from the wall face.
  // `body` is the walled volume: width w (x), depth d (z), centred on z = body.z.
  function onWall(body, side, draw) {
    const { w: W, d: D, z: Z = 0 } = body;
    const place = {
      front: (x, y, z) => [[x, y, Z + D / 2 + z], 0],
      right: (x, y, z) => [[W / 2 + z, y, Z - x], Math.PI / 2],
      back: (x, y, z) => [[-x, y, Z - D / 2 - z], Math.PI],
      left: (x, y, z) => [[-W / 2 - z, y, Z + x], -Math.PI / 2],
    }[side];
    draw({
      box(material, size, x, y, z, roll = 0) {
        const [p, yaw] = place(x, y, z);
        // Euler XYZ with x = 0: yaw about Y is applied after roll about Z in the wall plane.
        const e = new THREE.Euler().setFromQuaternion(
          new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw)
            .multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), roll)));
        box(material, size, p, [e.x, e.y, e.z], !detail);
      },
      pane(material, w, h, x, y, z) {
        const [p, yaw] = place(x, y, z);
        push(material, new THREE.PlaneGeometry(w, h), p, [0, yaw, 0]);
      },
      /** Note a door that people can use, x along this wall. */
      door(x) {
        const [p, yaw] = place(x, 0, 0);
        const spot = new THREE.Vector3(...p); const out = new THREE.Vector3(Math.sin(yaw), 0, Math.cos(yaw));
        if (frameMatrix) { spot.applyMatrix4(frameMatrix); out.transformDirection(frameMatrix); }
        doors.push([spot, out]);
      },
      brace(x0, y0, x1, y1, z = 0.07) {
        const length = Math.hypot(x1 - x0, y1 - y0);
        this.box('timber', [length, 0.17, 0.12], (x0 + x1) / 2, (y0 + y1) / 2, z, Math.atan2(y1 - y0, x1 - x0));
      },
    });
  }

  // Casement: proud timber frame, warm pane set back, thin glazing bars.
  function casement(wall, x, y, w, h, cols = 2, rows = 4, pane = 'glow') {
    if (!detail) {
      wall.box('timber', [w + 0.26, h + 0.26, 0.17], x, y, 0.01);
      wall.pane(pane, w, h, x, y, 0.14);
      wall.pane('timber', 0.08, h, x, y, 0.17);
      for (let i = 1; i < rows; i++) wall.pane('timber', w, 0.05, x, y - h / 2 + (h * i) / rows, 0.17);
      return;
    }
    wall.pane(pane, w, h, x, y, 0.045); // clear of the plaster face at 0.03
    for (const s of [-1, 1]) {
      wall.box('timber', [0.13, h + 0.26, 0.17], x + s * (w / 2 + 0.05), y, 0.08);
      wall.box('timber', [w + 0.36, s < 0 ? 0.16 : 0.13, s < 0 ? 0.26 : 0.18], x, y + s * (h / 2 + 0.06), 0.09);
    }
    for (let i = 1; i < cols; i++) wall.box('timber', [i * 2 === cols ? 0.075 : 0.035, h, 0.06], x - w / 2 + (w * i) / cols, y, 0.055);
    for (let i = 1; i < rows; i++) wall.box('timber', [w, 0.035, 0.05], x, y - h / 2 + (h * i) / rows, 0.055);
  }

  // Double door: planks below, glazing above.
  function doubleDoor(wall, x, w = 1.3, h = 2.3) {
    wall.door(x);
    wall.box('timber', [w + 0.4, 0.2, 0.24], x, h + 0.1, 0.1);
    for (const s of [-1, 1]) {
      wall.box('timber', [0.2, h, 0.22], x + s * (w / 2 + 0.1), h / 2, 0.09);
      const cx = x + (s * w) / 4;
      wall.box('plank', [w / 2 - 0.03, 0.98, 0.1], cx, 0.52, 0.06);
      wall.box('timber', [w / 2 - 0.2, 0.09, 0.05], cx, 0.52, 0.12);
      wall.pane('glow', w / 2 - 0.16, h - 1.16, cx, 1.02 + (h - 1.1) / 2, 0.04);
      for (const e of [-1, 1]) wall.box('timber', [0.1, h - 1, 0.1], cx + e * (w / 4 - 0.06), 1 + (h - 1) / 2, 0.07);
      wall.box('timber', [0.04, h - 1.1, 0.07], cx, 1 + (h - 1) / 2, 0.06);
      for (let i = 1; i < 4; i++) wall.box('timber', [w / 2 - 0.16, 0.04, 0.07], cx, 1 + ((h - 1) * i) / 4, 0.06);
      wall.box('iron', [0.04, 0.2, 0.07], x + s * 0.07, 1.12, 0.14);
    }
  }

  // `top`/`bottom` are the two ends of the first and last course, in local space.
  function slates(topA, topB, bottomA, bottomB, course = 0.31) {
    const A0 = new THREE.Vector3(...topA); const B0 = new THREE.Vector3(...topB);
    const A1 = new THREE.Vector3(...bottomA); const B1 = new THREE.Vector3(...bottomB);
    const normal = B0.clone().sub(A0).cross(A1.clone().sub(A0)).normalize();
    if (normal.y < 0) normal.negate();
    const count = Math.max(2, Math.round(A0.distanceTo(A1) / course));
    const along = B1.clone().sub(A1).normalize();
    for (let i = 0; i < count; i++) {
      const t0 = Math.max(0, (i - 0.25) / count);
      const t1 = (i + 1) / count;
      const lift = 0.055 + rng() * 0.012;
      const p = [A0.clone().lerp(A1, t0), B0.clone().lerp(B1, t0), B0.clone().lerp(B1, t1), A0.clone().lerp(A1, t1)];
      const hi = [p[0].clone().addScaledVector(normal, 0.012), p[1].clone().addScaledVector(normal, 0.012),
        p[2].clone().addScaledVector(normal, lift), p[3].clone().addScaledVector(normal, lift)];
      const shift = rng();
      const position = []; const uv = [];
      const u = (v) => v.clone().sub(A1).dot(along) / 2.4 + shift;
      const tri = (a, b, c, ua, ub, uc) => {
        const n = b.clone().sub(a).cross(c.clone().sub(a));
        const flip = n.dot(tri.out) < 0;
        for (const [v, w] of flip ? [[a, ua], [c, uc], [b, ub]] : [[a, ua], [b, ub], [c, uc]]) { position.push(...v); uv.push(...w); }
      };
      tri.out = normal;
      const U = hi.map((v, k) => [u(v), k < 2 ? 0.98 : 0.02]);
      tri(hi[3], hi[2], hi[1], U[3], U[2], U[1]);
      tri(hi[3], hi[1], hi[0], U[3], U[1], U[0]);
      if (detail) {
        tri.out = p[3].clone().sub(p[0]); // exposed lower edge of the course
        tri(p[3], p[2], hi[2], [u(p[3]), 0], [u(p[2]), 0], [u(p[2]), 0.05]);
        tri(p[3], hi[2], hi[3], [u(p[3]), 0], [u(p[2]), 0.05], [u(p[3]), 0.05]);
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      g.computeVertexNormals();
      push('slate', g);
    }
  }

  // Curved brace from a post up to the porch beam. `dir` is the horizontal direction of the beam.
  function kneeBrace(x, z, dir, topY) {
    const r = 0.78;
    const shape = new THREE.Shape();
    shape.absarc(r, 0, r, Math.PI, Math.PI / 2, true);
    shape.lineTo(r, r - 0.15);
    shape.absarc(r, 0, r - 0.15, Math.PI / 2, Math.PI, false);
    const g = new THREE.ExtrudeGeometry(shape, { depth: 0.12, bevelEnabled: false, curveSegments: 7 });
    g.translate(0, 0, -0.06);
    push('timber', g, [x, topY - 0.2 - r, z], [0, Math.atan2(-dir[1], dir[0]), 0]);
  }
  function post(x, z, dirs, topY) {
    box('stone', [0.42, 0.42, 0.42], [x, 0.21, z]);
    box('timber', [0.24, topY - 0.6, 0.24], [x, 0.42 + (topY - 0.6) / 2, z]);
    for (const d of dirs) kneeBrace(x + d[0] * 0.1, z + d[1] * 0.1, d, topY);
  }

  // Iron cage around a warm core.
  function lantern(x, y, z) {
    box('lamp', [0.17, 0.27, 0.17], [x, y, z]);
    if (!detail) return;
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) box('iron', [0.025, 0.33, 0.025], [x + sx * 0.1, y, z + sz * 0.1]);
    box('iron', [0.25, 0.035, 0.25], [x, y - 0.17, z]);
    push('iron', new THREE.ConeGeometry(0.2, 0.15, 4, 1), [x, y + 0.24, z], [0, Math.PI / 4, 0]);
    box('iron', [0.02, 0.24, 0.02], [x, y + 0.42, z]);
  }

  function barrel(x, z, scale = 1) {
    const profile = [[0.29, 0], [0.36, 0.25], [0.38, 0.45], [0.36, 0.65], [0.29, 0.9], [0.265, 0.9], [0.265, 0.85]]
      .map(([r, y]) => new THREE.Vector2(r * scale, y * scale));
    const g = new THREE.LatheGeometry(detail ? profile : [profile[0], profile[2], profile[4]], detail ? 14 : 7); const { uv } = g.attributes;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getY(i) * 0.9, uv.getX(i) * 3);   // staves: grain from bottom to top
    push('barrel', g, [x, 0, z]);
    push('barrel', new THREE.CircleGeometry((detail ? 0.27 : 0.29) * scale, detail ? 14 : 7).rotateX(-Math.PI / 2), [x, (detail ? 0.86 : 0.9) * scale, z]);
    if (!detail) return;
    for (const y of [0.14, 0.33, 0.6, 0.78]) {
      const r = (0.32 + 0.065 * Math.sin((y / 0.9) * Math.PI)) * scale;
      push('iron', new THREE.CylinderGeometry(r, r, 0.045 * scale, 14, 1, true), [x, y * scale, z]);
    }
  }

  function crate(x, y, z, size = 0.6, yaw = 0) {
    const at = (lx, lz) => [x + lx * Math.cos(yaw) + lz * Math.sin(yaw), z - lx * Math.sin(yaw) + lz * Math.cos(yaw)];
    box('crate', [size, size, size], [x, y + size / 2, z], [0, yaw, 0]);
    if (!detail) return;
    for (const h of [0.06, size - 0.06]) for (const s of [-1, 1]) {
      const [ax, az] = at(0, s * size * 0.5); const [bx, bz] = at(s * size * 0.5, 0);
      box('crate', [size + 0.05, 0.09, 0.04], [ax, y + h, az], [0, yaw, 0]);
      box('crate', [0.04, 0.09, size + 0.05], [bx, y + h, bz], [0, yaw, 0]);
    }
    for (const s of [-1, 1]) for (const e of [-1, 1]) { const [cx, cz] = at(s * size * 0.47, e * size * 0.47); box('crate', [0.1, size, 0.1], [cx, y + size / 2, cz], [0, yaw, 0]); }
  }

  // Round flask with a neck and cork. `colour` indexes POTIONS.
  function bottle(x, y, z, scale = 1, colour = 0) {
    const profile = [[0, 0], [0.055, 0], [0.085, 0.05], [0.08, 0.11], [0.03, 0.16], [0.026, 0.23], [0, 0.23]].map(([r, h]) => new THREE.Vector2(r * scale, h * scale));
    const g = new THREE.LatheGeometry(profile, 8);
    const uv = g.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, (colour + 0.5) / POTIONS.length, 0.5);
    push('potion', g, [x, y, z]);
    cylinder('rope', 0.024 * scale, 0.02 * scale, 0.05 * scale, [x, y + 0.245 * scale, z], 6);
  }

  // Pointed banner hanging in the YZ plane from a pole that sticks out along +Z.
  function banner(x, topY, z, w = 0.8, h = 1.6) {
    const shape = new THREE.Shape([[-w / 2, 0], [-w / 2, -h * 0.82], [0, -h], [w / 2, -h * 0.82], [w / 2, 0]].map((p) => new THREE.Vector2(...p)));
    const g = new THREE.ShapeGeometry(shape);
    const uv = g.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / w + 0.5, 1 + uv.getY(i) / h);
    push('banner', g, [x, topY, z], [0, Math.PI / 2, 0]);
    beam([x, topY + 0.04, z - w / 2 - 0.35], [x, topY + 0.04, z + w / 2 + 0.12], 0.05, 0.05, 'iron');
  }

  // Gable triangle closing a roof whose ridge runs along x.
  function gable(x, y, z, d, rise, side, material = 'plaster') {
    const g = new THREE.ShapeGeometry(new THREE.Shape([new THREE.Vector2(-d / 2, 0), new THREE.Vector2(d / 2, 0), new THREE.Vector2(0, rise)]));
    const uv = g.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / TILE[material], uv.getY(i) / TILE[material]);
    push(material, g, [x, y, z], [0, (side * Math.PI) / 2, 0]);
  }

  // Slate roof with its ridge along x, over a body of width w and depth d centred on z. `plain`: no rafter or purlin ends.
  function gableRoof({ w, d, z = 0, eaveY: wallTop, rise, overhang, plain = !detail }) {
    const eaveZ = d / 2 + overhang;
    const eaveY = wallTop - (overhang * rise) / (d / 2) + 0.12;
    const ridgeY = wallTop + rise + 0.12;
    const verge = w / 2 + overhang;
    for (const s of [-1, 1]) {
      slates([-verge, ridgeY, z], [verge, ridgeY, z], [-verge, eaveY, z + s * eaveZ], [verge, eaveY, z + s * eaveZ]);
      const pitch = Math.atan2(ridgeY - eaveY, eaveZ);
      box('timber', [verge * 2 - 0.06, 0.1, Math.hypot(ridgeY - eaveY, eaveZ)], [0, (ridgeY + eaveY) / 2 - 0.08, z + (s * eaveZ) / 2], [s * pitch, 0, 0]);
      for (const e of [-1, 1]) beam([e * verge, ridgeY - 0.1, z], [e * verge, eaveY - 0.08, z + s * eaveZ], 0.3, 0.13); // barge boards
      if (!plain) for (let x = -w / 2 - 0.1; x <= w / 2 + 0.11; x += 0.8) box('timber', [0.12, 0.14, 0.5], [x, eaveY + 0.02, z + s * (eaveZ - 0.28)], [s * pitch, 0, 0]);
    }
    box('slate', [verge * 2 + 0.04, 0.12, 0.34], [0, ridgeY + 0.06, z]);
    if (!plain) for (const e of [-1, 1]) { // purlin ends under the verges
      for (const [y, dz] of [[wallTop + rise - 0.35, 0], [wallTop - 0.05, d / 2 - 0.1], [wallTop - 0.05, -d / 2 + 0.1]]) box('timber', [0.7, 0.2, 0.2], [e * (w / 2 + 0.3), y, z + dz]);
    }
    return { ridgeY, eaveY };
  }

  // Posts, plates, mid rail and braces of one upper wall between y0 and y1.
  function frame(wall, length, y0, y1, posts, { braces = [], rail = (y0 + y1) / 2 - 0.55 } = {}) {
    for (const x of posts) wall.box('timber', [0.22, y1 - y0, 0.13], x, (y1 + y0) / 2, 0.07);
    wall.box('timber', [length + 0.2, 0.28, 0.17], 0, y1 - 0.14, 0.09);
    wall.box('timber', [length + 0.2, 0.26, 0.19], 0, y0 + 0.13, 0.09);
    wall.box('timber', [length, 0.13, 0.12], 0, rail, 0.065);
    for (const b of braces) wall.brace(...b);
  }

  /** Merge everything into one geometry per material name, for batchBuildings(). */
  function collect() {
    const merged = new Map();
    for (const [key, geometries] of parts) {
      merged.set(key, mergeGeometries(geometries));
      for (const g of geometries) g.dispose();
    }
    merged.doors = doors;
    return merged;
  }

  /** Merge everything into a group. `own` maps extra material names (signs) to their materials. */
  function build(name, material, own = {}) {
    const root = new THREE.Group();
    root.name = name;
    root.userData.doors = doors;
    for (const [key, geometries] of parts) {
      const mesh = new THREE.Mesh(mergeGeometries(geometries), own[key] ?? material(key));
      for (const g of geometries) g.dispose();
      mesh.name = `${name}_${key}`;
      mesh.castShadow = !NO_SHADOW.has(key) && !own[key];
      mesh.receiveShadow = true;
      root.add(mesh);
    }
    return root;
  }

  return {
    detail, rng, push, within, box, beam, cylinder, onWall, casement, doubleDoor, slates, post, lantern, barrel, crate, bottle,
    banner, gable, gableRoof, frame, collect, build,
  };
}

export const SERIF = '"Noto Serif TC","Songti TC","PMingLiU",serif';

/** A painted board material, not lit from inside. */
export function signMaterial(lines, options) {
  return new THREE.MeshStandardMaterial({ map: signTexture(lines, options), roughness: 0.8 });
}

/** Small warm light without a shadow map. */
export function warmLight(position, { intensity = 14, distance = 9, colour = 0xffa450 } = {}) {
  const light = new THREE.PointLight(colour, intensity, distance, 1.8);
  light.position.set(...position);
  return light;
}

/** Ground a hand-built landmark takes over around its house, in metres beyond the walls. */
const PLOT = { side: 0.9, back: 0.9, front: 4.4 };

/** Is a point given in house space (+Z = front) on the plot that a hand-built house takes over? */
export function onPlot(house, x, z, { side, back, front } = PLOT) {
  return Math.abs(x) < house.w / 2 + side && z > -house.d / 2 - back && z < house.d / 2 + front;
}

/**
 * Hide the generic houses baked into the town GLB, so the new ones can stand on their plots.
 * `plots`: [{ house, plot? }], house = an entry of blockout.json town.houses. Drops every triangle whose centre is
 * above the paving and inside a plot; the file itself is unchanged. `keep(materialName, point, house)` can spare neighbours'
 * things; `point` is in house space.
 */
export function clearBakedHouses(townRoot, plots, keep = () => false) {
  townRoot.updateMatrixWorld(true);
  const areas = plots.map(({ house, plot = PLOT }) => ({
    house, plot, reach: Math.hypot(house.w / 2 + plot.side, house.d / 2 + Math.max(plot.front, plot.back)),
    toHouse: new THREE.Matrix4().makeRotationY(house.yaw).setPosition(house.x, 0, house.z).invert(),
  }));
  const p = new THREE.Vector3(); const centre = new THREE.Vector3();
  let removed = 0;
  townRoot.traverse((mesh) => {
    if (!mesh.isMesh || !mesh.geometry.index) return;
    const { index, attributes: { position } } = mesh.geometry;
    const kept = [];
    for (let i = 0; i < index.count; i += 3) {
      const corners = [index.getX(i), index.getX(i + 1), index.getX(i + 2)];
      centre.set(0, 0, 0);
      for (const c of corners) centre.add(p.fromBufferAttribute(position, c));
      centre.divideScalar(3).applyMatrix4(mesh.matrixWorld);
      const inside = centre.y > 0.05 && areas.some(({ house, plot, reach, toHouse }) => {
        if (Math.abs(centre.x - house.x) > reach || Math.abs(centre.z - house.z) > reach) return false;
        p.copy(centre).applyMatrix4(toHouse);
        return onPlot(house, p.x, p.z, plot) && !keep(mesh.material.name, p, house);
      });
      if (!inside) kept.push(...corners);
    }
    if (kept.length === index.count) return;
    removed += (index.count - kept.length) / 3;
    mesh.geometry.setIndex(kept);
  });
  return removed;
}

/**
 * Hide upright things baked into the town model (old post figures, cone-tree trunks, the plaza fountain).
 * `columns`: [{ x, y, z, radius, height }]. Only the named material is searched.
 * A rebuilt model no longer has them; then nothing changes.
 */
export function clearBakedColumns(townRoot, materialName, columns) {
  townRoot.updateMatrixWorld(true);
  const cells = new Map();
  for (const column of columns) {
    const reach = Math.ceil(column.radius);
    for (let i = -reach; i <= reach; i++) for (let j = -reach; j <= reach; j++) {
      const key = `${Math.floor(column.x) + i},${Math.floor(column.z) + j}`;
      if (!cells.has(key)) cells.set(key, []);
      cells.get(key).push(column);
    }
  }
  const p = new THREE.Vector3();
  const centre = new THREE.Vector3();
  let removed = 0;
  townRoot.traverse((mesh) => {
    if (!mesh.isMesh || !mesh.geometry.index || mesh.material.name !== materialName) return;
    const { index, attributes: { position } } = mesh.geometry;
    const keep = [];
    for (let i = 0; i < index.count; i += 3) {
      const corners = [index.getX(i), index.getX(i + 1), index.getX(i + 2)];
      centre.set(0, 0, 0);
      for (const c of corners) centre.add(p.fromBufferAttribute(position, c));
      centre.divideScalar(3).applyMatrix4(mesh.matrixWorld);
      const inside = cells.get(`${Math.floor(centre.x)},${Math.floor(centre.z)}`)?.some((q) =>
        Math.hypot(centre.x - q.x, centre.z - q.z) < q.radius && centre.y > q.y - 0.05 && centre.y < q.y + q.height);
      if (!inside) keep.push(...corners);
    }
    removed += (index.count - keep.length) / 3;
    if (keep.length !== index.count) mesh.geometry.setIndex(keep);
  });
  return removed;
}

/** Hide everything in the town model whose triangles are centred inside `area` (THREE.Box3, world space); `only` = material names. */
export function clearBakedBox(townRoot, area, only = null) {
  townRoot.updateMatrixWorld(true);
  const p = new THREE.Vector3(); const centre = new THREE.Vector3();
  let removed = 0;
  townRoot.traverse((mesh) => {
    if (!mesh.isMesh || !mesh.geometry.index || (only && !only.includes(mesh.material.name))) return;
    const { index, attributes: { position } } = mesh.geometry;
    const keep = [];
    for (let i = 0; i < index.count; i += 3) {
      const corners = [index.getX(i), index.getX(i + 1), index.getX(i + 2)];
      centre.set(0, 0, 0);
      for (const c of corners) centre.add(p.fromBufferAttribute(position, c));
      if (!area.containsPoint(centre.divideScalar(3).applyMatrix4(mesh.matrixWorld))) keep.push(...corners);
    }
    removed += (index.count - keep.length) / 3;
    if (keep.length !== index.count) mesh.geometry.setIndex(keep);
  });
  return removed;
}

const NEAR_HOUSE = 42;       // metres; beyond this a house is drawn without its small parts
const LOD_STEP = 1;

/**
 * Draw all placed buildings with one THREE.BatchedMesh per material; each building is still culled on its own.
 * `buildings`: positioned groups from build(). Signs and materials used by one landmark only stay in their group.
 * `houses`: { models, placements } from createTownHouses() and createSlumHouses(), with near and far versions and a tint per house.
 * Returns { group, update(camera), setZoneVisible(zone, visible), moveModel(model, matrix), eachSolid(visit) }.
 */
export function batchBuildings(buildings, houses, material) {
  const batches = new Map();   // material -> { fixed: [geometry], models: Map geometry -> id, slots }
  const batchFor = (m) => {
    if (!batches.has(m)) batches.set(m, { fixed: [], models: new Map(), castShadow: false, name: '' });
    return batches.get(m);
  };
  for (const building of buildings) {
    building.updateMatrixWorld(true);
    building.traverse((mesh) => {
      if (!mesh.isMesh) return;
      const batch = batchFor(mesh.material);
      batch.fixed.push(mesh);
      batch.castShadow ||= mesh.castShadow;
      batch.name = mesh.name.split('_').at(-1);
    });
  }
  for (const { near, far } of houses.models.values()) for (const parts of [near, far]) for (const [name, geometry] of parts) {
    const batch = batchFor(material(name));
    batch.models.set(geometry, -1);
    batch.castShadow ||= !NO_SHADOW.has(name);
    batch.name = name;
  }

  const group = new THREE.Group();
  group.name = 'floor31_buildings';
  const meshes = new Map();    // material name -> BatchedMesh
  const drawn = [];
  const identity = new THREE.Matrix4();
  for (const [shared, { fixed, models, castShadow, name }] of batches) {
    if (!models.size && fixed.length < 2) continue;
    const geometries = [...fixed.map((mesh) => mesh.geometry.applyMatrix4(mesh.matrixWorld)), ...models.keys()];
    const vertices = geometries.reduce((sum, g) => sum + g.attributes.position.count, 0);
    const batched = new THREE.BatchedMesh(fixed.length + (models.size ? houses.placements.length : 0), vertices, 0, shared);
    batched.name = `buildings_${name}`;
    batched.castShadow = castShadow;
    batched.receiveShadow = true;
    batched.sortObjects = false;
    for (const geometry of geometries) {
      const id = batched.addGeometry(geometry);
      if (models.has(geometry)) models.set(geometry, id);
      else batched.setMatrixAt(batched.addInstance(id), identity);
      geometry.dispose();
    }
    for (const mesh of fixed) mesh.removeFromParent();
    if (models.size) meshes.set(name, { batched, models });
    drawn.push({ name, batched, fixedCount: fixed.length });
    group.add(batched);
  }

  // One slot per house in every batch that its model needs; the level of detail picks the geometry.
  const placed = houses.placements.map(({ model, matrix, tint, centre, zone, nearDistance = NEAR_HOUSE }) => {
    const { near, far } = houses.models.get(model);
    const slots = [];
    for (const [name, { batched, models }] of meshes) {
      const [nearId, farId] = [near, far].map((parts) => (parts.has(name) ? models.get(parts.get(name)) : -1));
      if (nearId < 0 && farId < 0) continue;
      const id = batched.addInstance(nearId < 0 ? farId : nearId);
      batched.setMatrixAt(id, matrix);
      if (tint[name]) batched.setColorAt(id, tint[name]);
      slots.push({ name, batched, id, nearId, farId });
    }
    return { model, centre, slots, zone, nearDistance, shown: true, near: null };
  });

  const last = new THREE.Vector3(Infinity, 0, 0);
  function update(camera) {
    if (camera.position.distanceTo(last) < LOD_STEP) return;
    last.copy(camera.position);
    for (const house of placed) {
      if (!house.shown) continue;
      const near = house.centre.distanceTo(camera.position) < house.nearDistance + (house.near ? 3 : 0);
      if (near === house.near) continue;
      house.near = near;
      for (const { batched, id, nearId, farId } of house.slots) {
        const wanted = near ? nearId : farId;
        batched.setVisibleAt(id, wanted >= 0);
        if (wanted >= 0) batched.setGeometryIdAt(id, wanted);
      }
    }
  }
  function setZoneVisible(zone, visible) {
    for (const house of placed) {
      if (house.zone !== zone) continue;
      house.shown = visible;
      house.near = null;
      if (!visible) for (const { batched, id } of house.slots) batched.setVisibleAt(id, false);
    }
    last.x = Infinity;
  }
  /** Put a model that moves somewhere else. eachSolid() still reports where it was built. */
  function moveModel(model, matrix) { for (const house of placed) if (house.model === model) for (const { batched, id } of house.slots) batched.setMatrixAt(id, matrix); }
  /** Every drawn part in its near version, for measuring the ground: visit(material name, position array, index array, start, count, matrix). */
  function eachSolid(visit) {
    const part = (name, batched, geometry, matrix) => {
      const { start, count } = batched.getGeometryRangeAt(geometry); const { attributes, index } = batched.geometry;
      visit(name, attributes.position.array, index?.array ?? null, start, count, matrix);
    };
    for (const { name, batched, fixedCount } of drawn) for (let i = 0; i < fixedCount; i++) part(name, batched, batched.getGeometryIdAt(i), identity);
    houses.placements.forEach(({ model, matrix }, i) => { if (/^litter/.test(model)) return; for (const { batched, name, nearId } of placed[i].slots) if (nearId >= 0) part(name, batched, nearId, matrix); });
  }
  return { group, update, setZoneVisible, moveModel, eachSolid };
}
