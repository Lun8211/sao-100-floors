/**
 * Washing for the slum of Floor 31: garments cut from two layers of cloth that hang from wooden pegs, laundry thrown over walls
 * and laid out on roofs. ai_assisted: true
 * Everything is drawn in code. All of it shares one material (`clothwash`), so the washing costs one draw call.
 * Units: metres. A garment hangs down from y = 0 with its front to +z.
 */
import * as THREE from 'three';
import { mulberry32, SWATCHES } from './building-kit.js';

const SPAN = 1.4;            // metres of cloth across one swatch, so that the weave has the same size on every garment
const WEAVE = 0.5;           // metres across one tile of the weave
const TAU = Math.PI * 2;
const mix = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

// ---------- how cloth hangs ----------

/** Cloth of length h held at `pegs` (x of each). Returns drop(x, t), how far it sags, and fold(x, t), its z; t = 0 at the top, 1 at the hem. */
function hanging({ h, pegs, wave, phase, flat = false }) {
  const count = TAU / (0.25 + 0.05 * Math.sin(phase * 3));
  const slack = (x) => { // 0 at a peg, 1 half way between two
    if (x <= pegs[0]) return Math.min(1, (pegs[0] - x) * 2.2);
    for (let i = 1; i < pegs.length; i++) if (x <= pegs[i]) { const r = (x - pegs[i - 1]) / (pegs[i] - pegs[i - 1]); return 4 * r * (1 - r); }
    return Math.min(1, (x - pegs.at(-1)) * 2.2);
  };
  const deep = pegs.length > 1 ? Math.min(0.05, (pegs[1] - pegs[0]) * 0.1) : 0.03;
  if (flat) return { drop: () => 0, fold: (x, t) => wave * (0.5 + 0.5 * Math.sin(x * 13 + phase + t * 5)) * (0.6 + 0.4 * Math.sin(t * h * 11 + phase * 2)) };
  return {
    drop: (x, t) => slack(x) * deep * (0.3 + 0.7 * Math.exp(-3 * t)),
    fold(x, t) {
      const flutes = Math.sin(x * count + phase + t * 0.9) + 0.28 * Math.sin(x * count * 1.83 + phase * 2.1 - t * 1.4);
      const swags = slack(x) * Math.cos((t * h + slack(x) * 0.07) * 38) * Math.exp(-5 * t);   // creases that run from peg to peg
      return wave * ((0.18 + 0.82 * Math.sqrt(t)) * flutes + swags * 0.3) + 0.02 * Math.sin(t * Math.PI) * Math.sin(phase);
    },
  };
}

/** One piece of cloth. `cut(u, v)` gives [x, y] of the pattern, `lift(u, v)` how far this layer stands off the middle. */
function piece(kit, swatch, [nx, ny], cut, h, shape, lift, top = 0) {
  const g = new THREE.PlaneGeometry(1, 1, nx, ny); const p = g.attributes.position; const uv = g.attributes.uv;
  const [cx, cy] = [swatch % SWATCHES, Math.floor(swatch / SWATCHES)];
  for (let i = 0; i < p.count; i++) {
    const u = uv.getX(i); const v = 1 - uv.getY(i); const [x, y] = cut(u, v); const t = Math.min(1, Math.max(0, -y / h));
    p.setXYZ(i, x, y - shape.drop(x, t), shape.fold(x, t) + lift(u, v) + top);
    uv.setXY(i, (cx + THREE.MathUtils.clamp(0.5 + x / SPAN, 0.02, 0.98)) / SWATCHES, (cy + THREE.MathUtils.clamp(0.97 + y / SPAN, 0.02, 0.98)) / SWATCHES);
  }
  g.computeVertexNormals();
  kit.push('clothwash', g);
}

// A piece with a front and a back that meet at the sides and stand open at the hem. The hem is turned up once.
function sewn(kit, swatch, grid, cut, h, shape, { puff = 0.022, back = cut, hem = true, top = 0, join = () => 1 } = {}) {
  if (!kit.detail) { piece(kit, swatch, grid.map((n) => Math.max(1, Math.round(n / 4))), cut, h, shape, () => 0, top); return; }
  const stand = (u, v) => puff * Math.sqrt(Math.max(0, Math.sin(u * Math.PI))) * (0.35 + 0.65 * v) * join(v);
  piece(kit, swatch, grid, cut, h, shape, stand, top);
  if (back) piece(kit, swatch, grid, back, h, shape, (u, v) => -stand(u, v), top);
  if (hem) piece(kit, swatch, [grid[0], 1], (u, v) => cut(u, 0.955 + v * 0.047), h, shape, (u) => stand(u, 1) + 0.004, top);
}

// ---------- garments ----------

// Shoulders that slope, with a neckline `dip` deep.
const neck = (x, half, dip) => -0.055 * (Math.abs(x) / half) - dip * (1 - smooth(0.05, 0.1, Math.abs(x)));
// A sleeve between the shoulder and the armpit at one end, and the two sides of the cuff at the other.
function sleeve(kit, swatch, s, [shoulder, armpit, outer, inner], h, shape, top) {
  const cut = (u, v) => { const w = v * v * 0.35 + v * 0.65; return [s * mix(mix(shoulder[0], outer[0], v), mix(armpit[0], inner[0], v), u), mix(mix(shoulder[1], outer[1], w), mix(armpit[1], inner[1], w), u)]; };
  sewn(kit, swatch, [5, 6], cut, h, shape, { puff: 0.026, join: (v) => smooth(0, 0.3, v), top });
}

/** name: [width it takes up on the line, draw(kit, swatch, roll, options) -> x of its pegs] */
const GARMENTS = {
  sheet: [1.1, (kit, c, roll, { wave = 0.055, flat = false, top = 0 }) => {
    const h = 0.95 + roll() * 0.25; const pegs = [-0.48, 0, 0.48]; const shape = hanging({ h, pegs, wave, phase: roll() * 6, flat });
    const cut = (long) => (u, v) => [(u - 0.5) * 1.05 * (1 - 0.04 * v), -v * long];
    folded(kit, c, [20, 12], cut, h, shape, top, flat); return pegs;
  }],
  towel: [0.5, (kit, c, roll, { wave = 0.03, flat = false, top = 0 }) => {
    const h = 0.6 + roll() * 0.2; const pegs = [-0.19, 0.19]; const shape = hanging({ h, pegs, wave: wave * 0.7, phase: roll() * 6, flat });
    folded(kit, c, [10, 9], (long) => (u, v) => [(u - 0.5) * 0.46, -v * long], h, shape, top, flat);
    if (kit.detail) for (let i = 0; i < 15; i++) { const x = (i / 14 - 0.5) * 0.44; piece(kit, c, [1, 1], (u, v) => [x + (u - 0.5) * 0.013, -h - v * 0.045], h, shape, () => 0.002, top); }   // fringe
    return pegs;
  }],
  shirt: [0.95, (kit, c, roll, { wave = 0.042, flat = false, top = 0 }) => {
    const h = 0.74; const pegs = [-0.14, 0.14]; const shape = hanging({ h, pegs, wave: wave * 0.75, phase: roll() * 6, flat }); roll(); roll();
    const half = (y) => mix(0.215, 0.25, smooth(-0.05, -0.7, y)); const armpit = -0.25;
    const cut = (dip) => (u, v) => { const s = u * 2 - 1; const y0 = neck(s * 0.215, 0.215, dip); const y = mix(y0, -h, v); return [s * half(y), y]; };
    sewn(kit, c, [14, 11], cut(0.085), h, shape, { back: cut(0.025), top });
    const cuff = c % 2 ? [[0.40, -0.58], [0.29, -0.61]] : [[0.39, -0.29], [0.30, -0.37]];   // long or short sleeves
    for (const s of [-1, 1]) sleeve(kit, c, s, [[0.213, -0.055], [half(armpit), armpit], ...cuff], h, shape, top);
    return pegs;
  }],
  trousers: [0.5, (kit, c, roll, { wave = 0.03, flat = false, top = 0 }) => {
    const h = 0.97; const pegs = [-0.15, 0.15]; const shape = hanging({ h, pegs, wave: wave * 0.6, phase: roll() * 6, flat }); roll(); roll(); const crotch = 0.29;
    sewn(kit, c, [10, 4], (u, v) => [(u * 2 - 1) * mix(0.19, 0.215, v), -v * crotch], h, shape, { hem: false, top });
    if (kit.detail) sewn(kit, c, [10, 1], (u, v) => [(u * 2 - 1) * 0.192, -v * 0.04], h, shape, { puff: 0.028, hem: false, top });   // waistband
    for (const s of [-1, 1]) sewn(kit, c, [6, 9], (u, v) => [s * mix(mix(0, 0.215, u), mix(0.055, 0.205, u), v), -crotch - v * (h - crotch)], h, shape, { puff: 0.03, top });
    return pegs;
  }],
  dress: [0.75, (kit, c, roll, { wave = 0.04, flat = false, top = 0 }) => {
    const h = 1.05; const pegs = [-0.11, 0.11]; const shape = hanging({ h, pegs, wave: wave * 0.95, phase: roll() * 6, flat }); roll(); roll();
    const half = (y) => (y > -0.4 ? mix(0.18, 0.155, smooth(0, -0.38, y)) : mix(0.155, 0.35, ((-0.4 - y) / (h - 0.4)) ** 0.85));
    const cut = (dip) => (u, v) => { const s = u * 2 - 1; const y = mix(neck(s * 0.18, 0.18, dip), -h, v); return [s * half(y), y]; };
    sewn(kit, c, [14, 13], cut(0.1), h, shape, { back: cut(0.03), top });
    for (const s of [-1, 1]) sleeve(kit, c, s, [[0.178, -0.055], [half(-0.22), -0.22], [0.31, -0.27], [0.235, -0.33]], h, shape, top);
    return pegs;
  }],
};
// Bed linen is folded over the line: a long side in front and a short one behind it.
function folded(kit, swatch, grid, cut, h, shape, top, flat) {
  sewn(kit, swatch, grid, cut(h), h, shape, { puff: 0.008, back: flat ? null : (u, v) => cut(h * 0.42)(u, v), top });
}
const WARDROBE = ['shirt', 'trousers', 'sheet', 'dress', 'towel', 'shirt', 'sheet', 'trousers'];
const swatch = (roll) => Math.floor(roll() * SWATCHES ** 2);

/** Garments side by side along x from -length/2, as many as fit, pegged to a line of height sag(x). */
export function hang(kit, roll, length, sag = () => 0, options = {}, first = Math.floor(roll() * 8)) {
  for (let x = -length / 2 + 0.05, i = first; ; i++) {
    const [w, draw] = GARMENTS[WARDROBE[i % WARDROBE.length]];
    if (x + w > length / 2) break;
    const middle = x + w / 2; const tilt = Math.atan(sag(middle + 0.05) * 10 - sag(middle - 0.05) * 10) + (roll() - 0.5) * 0.03;
    kit.within(new THREE.Matrix4().makeRotationZ(tilt).setPosition(middle, sag(middle) + 0.012, 0), () => {
      const pegs = draw(kit, swatch(roll), roll, options);
      if (kit.detail) for (const at of pegs) for (const s of [-1, 1]) kit.beam([at, 0.032, s * 0.007], [at, -0.058, s * 0.017], 0.014, 0.01, 'rope');   // split wooden pegs
    });
    x += w + 0.04 + roll() * 0.12;
  }
}

/** One garment laid out on a slope: x along it, y up it, z off it. */
export function layOut(kit, roll, kind) { GARMENTS[kind][1](kit, swatch(roll), roll, { wave: 0.02, flat: true, top: 0.015 }); }

/** A small cloth w x h that hangs from y = 0 or lies flat. */
export function rag(kit, roll, colour, w, h) {
  piece(kit, colour, kit.detail ? [7, 7] : [1, 1], (u, v) => [(u - 0.5) * w, -v * h], h, hanging({ h, pegs: [0], wave: 0.02, phase: roll() * 6, flat: true }), () => 0);
}

/** A cloth thrown over a wall along x, whose top is at y and `half` deep to each side of z. */
export function throwOver(kit, roll, width, [x0, y0, z0], half = 0.2) {
  const c = swatch(roll); const front = 0.4 + roll() * 0.35; const back = 0.3 + roll() * 0.35; const phase = roll() * 6; const all = front + half * 2 + back;
  const g = new THREE.PlaneGeometry(1, 1, kit.detail ? 9 : 1, kit.detail ? 20 : 5); const p = g.attributes.position; const uv = g.attributes.uv; const round = 0.05;
  for (let i = 0; i < p.count; i++) {
    const u = uv.getX(i); const q = (1 - uv.getY(i)) * all; const x = (u - 0.5) * width; const over = q - front;   // q runs up the front, across, and down the back
    const low = over < 0 ? -over : Math.max(0, over - half * 2); const bulge = 0.02 * (0.5 + 0.5 * Math.sin(x * 22 + phase + low * 3)) * smooth(0, 0.3, low);
    const edge = (over < 0 ? 0 : Math.min(over, half * 2 - over)); const z = half - Math.min(Math.max(over, 0), half * 2);
    const y = low > 0 ? -low : 0.012 + 0.012 * Math.sin(x * 17 + phase) * smooth(0, round, edge) - round * 0.4 * (1 - smooth(0, round, edge));
    p.setXYZ(i, x0 + x * (1 + low * 0.1), y0 + y, z0 + z + Math.sign(z || 1) * bulge);
    uv.setXY(i, (c % SWATCHES + 0.5 + x / SPAN) / SWATCHES, (Math.floor(c / SWATCHES) + 0.97 - (0.94 * q) / Math.max(all, SPAN)) / SWATCHES);
  }
  g.computeVertexNormals();
  kit.push('clothwash', g);
}

// ---------- material ----------

const DYES = ['#e2dccd', '#d3cdbf', '#bfb092', '#dbd5c7', '#8a9cab', '#5c7088', '#9c5847', '#b48c52', '#7c815f', '#7d654f', '#a8a196', '#cbbba1', '#dfd9ca', '#8f9da4', '#a86f58', '#cbc2af'];
function canvas(size) { const c = document.createElement('canvas'); c.width = c.height = size; return c; }

// Worn, uneven dye; soft marks where the cloth was folded; woven stripes and checks; grime towards the hem; a stitched patch.
function dyeTexture(rng) {
  const image = canvas(1024); const c = image.getContext('2d'); const q = 1024 / SWATCHES;
  const blot = (x, y, r, colour, a) => { const g = c.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, `rgba(${colour},${a})`); g.addColorStop(1, `rgba(${colour},0)`); c.fillStyle = g; c.fillRect(x - r, y - r, r * 2, r * 2); };
  DYES.forEach((dye, i) => {
    const x = (i % SWATCHES) * q; const y = Math.floor(i / SWATCHES) * q;
    c.save(); c.beginPath(); c.rect(x, y, q, q); c.clip(); c.fillStyle = dye; c.fillRect(x, y, q, q);
    if (i % 4 === 3) for (let k = 6; k < q; k += 15) { c.fillStyle = 'rgba(66,82,112,.42)'; c.fillRect(x + k, y, 3, q); c.fillStyle = 'rgba(66,82,112,.2)'; c.fillRect(x + k + 5, y, 1, q); }
    if (i === 6 || i === 13) for (let k = 5; k < q; k += 16) { c.fillStyle = 'rgba(238,228,206,.2)'; c.fillRect(x + k, y, 5, q); c.fillRect(x, y + k, q, 5); }
    for (let k = 0; k < 16; k++) blot(x + rng() * q, y + rng() * q, 22 + rng() * 46, k % 2 ? '255,250,236' : '58,48,38', 0.13);
    for (let k = 0; k < 300; k++) { c.fillStyle = k % 2 ? 'rgba(255,252,240,.07)' : 'rgba(50,42,34,.07)'; if (k % 3) c.fillRect(x + rng() * q, y + rng() * q, 1, 14 + rng() * 60); else c.fillRect(x + rng() * q, y + rng() * q, 14 + rng() * 60, 1); }   // uneven yarn
    for (const f of [0.34, 0.66]) { c.fillStyle = 'rgba(48,40,32,.07)'; c.fillRect(x, y + q * f, q, 2); c.fillStyle = 'rgba(255,252,240,.09)'; c.fillRect(x, y + q * f + 2, q, 2); }
    const dirt = c.createLinearGradient(0, y + q * 0.35, 0, y + q); dirt.addColorStop(0, 'rgba(84,68,46,0)'); dirt.addColorStop(1, 'rgba(84,68,46,.26)'); c.fillStyle = dirt; c.fillRect(x, y, q, q);
    blot(x + q * (0.35 + rng() * 0.3), y + q * (0.3 + rng() * 0.4), 9 + rng() * 14, '92,70,44', 0.3);
    if (i % 5 === 2) { const [a, b, w, h] = [x + q * 0.54, y + q * 0.33, 19, 17]; c.fillStyle = 'rgba(74,64,54,.5)'; c.fillRect(a, b, w, h); c.strokeStyle = 'rgba(236,226,204,.75)'; c.setLineDash([2, 2]); c.strokeRect(a + 1.5, b + 1.5, w - 3, h - 3); c.setLineDash([]); }
    c.restore();
  });
  const texture = new THREE.CanvasTexture(image); texture.colorSpace = THREE.SRGBColorSpace; texture.anisotropy = 8;
  return texture;
}

// Plain weave of hand-spun yarn, 4 mm from thread to thread, over the crumples of cloth that was wrung out by hand.
function weaveTexture(rng) {
  const size = 512; const threads = 128; const height = new Float32Array(size * size);
  const thick = Array.from({ length: threads * 2 }, () => 0.7 + rng() * 0.6);
  const creases = Array.from({ length: 9 }, () => ({ a: Math.round((rng() - 0.5) * 12), b: Math.round((rng() - 0.5) * 12), p: rng() * TAU, bend: Math.round(1 + rng() * 2), q: rng() * TAU }));
  for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) {
    const u = i / size; const v = j / size; const m = Math.floor(u * threads); const n = Math.floor(v * threads); const over = (m + n) % 2;
    const yarn = over ? Math.sin(((u * threads) % 1) * Math.PI) * thick[m] : Math.sin(((v * threads) % 1) * Math.PI) * thick[threads + n];
    let crumple = 0; for (const { a, b, p, bend, q } of creases) crumple += 1 - Math.abs(Math.sin((a * u + b * v) * Math.PI + p + 0.7 * Math.sin(v * TAU * bend + q)));
    height[j * size + i] = yarn * 0.6 + crumple * 0.8;
  }
  const image = canvas(size); const c = image.getContext('2d'); const data = c.createImageData(size, size); const at = (i, j) => height[((j + size) % size) * size + ((i + size) % size)];
  for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) {
    const x = at(i - 1, j) - at(i + 1, j); const y = at(i, j + 1) - at(i, j - 1); const l = 127 / Math.hypot(x, y, 2); const k = (j * size + i) * 4;   // canvas y runs down
    data.data[k] = 128 + x * l; data.data[k + 1] = 128 + y * l; data.data[k + 2] = 128 + 2 * l; data.data[k + 3] = 255;
  }
  c.putImageData(data, 0, 0);
  const texture = new THREE.CanvasTexture(image); texture.wrapS = texture.wrapT = THREE.RepeatWrapping; texture.repeat.setScalar((SPAN * SWATCHES) / WEAVE); texture.anisotropy = 8;
  return texture;
}

const breeze = { value: 0 };
/** Moves the washing on; call once per frame. */
export function blow(dt) { breeze.value += dt; }

export function washingMaterial() {
  const material = new THREE.MeshStandardMaterial({ map: dyeTexture(mulberry32(31221)), normalMap: weaveTexture(mulberry32(31222)), normalScale: new THREE.Vector2(0.5, 0.5), color: 0xcfc6b6, roughness: 0.95, side: THREE.DoubleSide });
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uBreeze = breeze;
    // The breeze: nothing at the pegs, most at the hem. What lies on a roof has its normal upwards and stays put.
    shader.vertexShader = `uniform float uBreeze;\n${shader.vertexShader}`.replace('#include <begin_vertex>', `#include <begin_vertex>
      {
        float low = 1.0 - fract(uv.y * ${SWATCHES.toFixed(1)}); vec3 stands = normal; vec2 place = position.xz;
        #ifdef USE_BATCHING
          stands = mat3(batchingMatrix) * normal; place = (batchingMatrix * vec4(position, 1.0)).xz;
        #endif
        float sway = low * low * (1.0 - smoothstep(0.4, 0.7, abs(stands.y)));
        float gust = 0.55 + 0.45 * sin(uBreeze * 0.37 + place.x * 0.11 + place.y * 0.07);
        transformed.z += sway * gust * (0.055 * sin(uBreeze * 1.5 + place.x * 0.9 + place.y * 0.8) + 0.016 * sin(uBreeze * 3.7 + position.x * 9.0 - low * 4.0));
      }`);
    // Thin cloth: some of the sun on the far side comes through.
    shader.fragmentShader = shader.fragmentShader.replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
      #if NUM_DIR_LIGHTS > 0
        reflectedLight.directDiffuse += directLight.color * diffuseColor.rgb * vec3(1.12, 1.0, 0.82) * saturate(-dot(normal, directLight.direction)) * 0.45 * RECIPROCAL_PI;
      #endif`);
  };
  material.customProgramCacheKey = () => 'floor31-washing';
  return material;
}
