/**
 * SAO 100 Floors — Floor 015 gorge layout (pure math, no three.js import).
 *
 * One source of truth for the salt fjord: cliff edge curves, tidal channel, causeway, decks and
 * stairs. The game uses it for terrain, collision and water depth; the Blender build samples the
 * very same functions (see scene_layout.json), so the cliff meshes always match what players walk on.
 *
 * Axes: +X east, -Z north, +Y up, 1 unit = 1 m.
 */
import { readBytesNow } from './disc/files.js';

/* ----------------------------------------------------------------------------
 * SMALL HELPERS
 * -------------------------------------------------------------------------- */

export function ss(a, b, v) {
  const t = Math.max(0, Math.min(1, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

const mix = (a, b, t) => a + (b - a) * t;
const len2 = (a, b) => Math.sqrt(a * a + b * b); // several times faster than Math.hypot

function hash2(ix, iz) {
  let h = Math.imul(ix | 0, 374761393) + Math.imul(iz | 0, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
}

/** Deterministic value noise in [0, 1]. */
export function noise2(x, z) {
  const ix = Math.floor(x), iz = Math.floor(z);
  const fx = x - ix, fz = z - iz;
  const ux = fx * fx * (3 - 2 * fx), uz = fz * fz * (3 - 2 * fz);
  return mix(
    mix(hash2(ix, iz), hash2(ix + 1, iz), ux),
    mix(hash2(ix, iz + 1), hash2(ix + 1, iz + 1), ux),
    uz
  );
}

/** Dense lookup table of a monotone-cubic curve through [key, value] control points. */
const TABLE_MIN = -346, TABLE_MAX = 346, TABLE_STEP = 0.5;
function curveTable(points, valueIndex = 1) {
  const n = points.length;
  const k = points.map((p) => p[0]), v = points.map((p) => p[valueIndex]);
  const d = new Array(n - 1), m = new Array(n).fill(0);
  for (let i = 0; i < n - 1; i++) d[i] = (v[i + 1] - v[i]) / (k[i + 1] - k[i]);
  m[0] = d[0]; m[n - 1] = d[n - 2];
  for (let i = 1; i < n - 1; i++) {
    m[i] = d[i - 1] * d[i] <= 0 ? 0 : (2 * d[i - 1] * d[i]) / (d[i - 1] + d[i]);
  }
  const count = Math.round((TABLE_MAX - TABLE_MIN) / TABLE_STEP) + 1;
  const out = new Float32Array(count);
  let s = 0;
  for (let i = 0; i < count; i++) {
    const x = TABLE_MIN + i * TABLE_STEP;
    while (s < n - 2 && x > k[s + 1]) s++;
    if (x <= k[0]) { out[i] = v[0]; continue; }
    if (x >= k[n - 1]) { out[i] = v[n - 1]; continue; }
    const w = k[s + 1] - k[s], t = (x - k[s]) / w, t2 = t * t, t3 = t2 * t;
    out[i] = (2 * t3 - 3 * t2 + 1) * v[s] + (t3 - 2 * t2 + t) * w * m[s] + (3 * t2 - 2 * t3) * v[s + 1] + (t3 - t2) * w * m[s + 1];
  }
  return out;
}
function sampleTable(table, x) {
  const f = Math.max(0, Math.min(table.length - 1.001, (x - TABLE_MIN) / TABLE_STEP));
  const i = Math.floor(f);
  return table[i] + (table[i + 1] - table[i]) * (f - i);
}

function segDist(x, z, ax, az, bx, bz) {
  const dx = bx - ax, dz = bz - az;
  const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)));
  return { dist: len2(x - ax - dx * t, z - az - dz * t), t };
}

/* ----------------------------------------------------------------------------
 * CLIFF EDGES
 * -------------------------------------------------------------------------- */

/** West rim [z, x]: tower headland at z = 0, shallow bay to the north, nose beside the sea gate. */
const WEST_RIM = [
  [-345, -118], [-300, -108], [-260, -98], [-225, -76], [-200, -69], [-170, -60], [-140, -50],
  [-118, -43], [-100, -45], [-82, -50.5], [-64, -54.5], [-48, -55.5], [-36, -54.5], [-22, -51.5],
  [-10, -48], [0, -47], [10, -47.5], [22, -50.5], [36, -53.5], [47, -53], [56, -54], [70, -54],
  [90, -52], [120, -49], [150, -50], [200, -52], [260, -56], [345, -62]
];

/** East rim [z, x]: Anchorpost promontory (z -121), sea cave under the trestle (z -50), tower headland. */
const EAST_RIM = [
  [-345, 112], [-300, 104], [-260, 96], [-225, 88], [-200, 84], [-175, 79], [-156, 74], [-146, 69],
  [-140.5, 60], [-136, 46], [-131, 36.5], [-125, 33], [-117, 33], [-111, 36.5], [-106.5, 44], [-103, 51], [-90, 53],
  [-75, 54], [-62, 54], [-58.8, 55], [-57.4, 62], [-55, 72], [-50, 77], [-45, 72], [-42.8, 62],
  [-41.4, 55.5], [-38, 53.5], [-25, 52], [-12, 49], [0, 47], [10, 47.5], [20, 50], [30, 53.5],
  [42, 56.5], [55, 57], [75, 55], [100, 53], [140, 52], [200, 54], [260, 58], [345, 64]
];

/** South faces of the high cliffs behind both ferry headlands [x, z]. */
const WEST_UPPER_FACE = [
  [-200, -120], [-165, -92], [-140, -66], [-120, -54], [-100, -50.5], [-80, -48.5], [-64, -46.5],
  [-54, -45], [-40, -44]
];
const EAST_UPPER_FACE = [
  [40, -58.5], [54, -58.5], [62, -57.6], [70, -56], [79, -51], [92, -47], [110, -47], [126, -52],
  [145, -62], [170, -80], [200, -96]
];

const T_WEST = curveTable(WEST_RIM), T_EAST = curveTable(EAST_RIM);
const T_WEST_UP = curveTable(WEST_UPPER_FACE), T_EAST_UP = curveTable(EAST_UPPER_FACE);

/** Blocky buttresses between vertical joints, 8-16 m wide. Always moves the rim seaward. */
function buttress(s, seed) {
  const w = s / 11.5 + noise2(s * 0.04, seed) * 1.7;
  const cell = Math.floor(w), f = w - cell;
  const depth = hash2(cell, seed * 7 + 3);
  const crown = Math.min(1, Math.min(f, 1 - f) * 6.5);
  return (0.25 + depth * 2.3) * crown;
}

export function gorgeWestX(z) { return sampleTable(T_WEST, z) + buttress(z, 11); }
export function gorgeEastX(z) { return sampleTable(T_EAST, z) - buttress(z, 29); }
export function westUpperZ(x) { return sampleTable(T_WEST_UP, x) + buttress(x, 47); }
export function eastUpperZ(x) { return sampleTable(T_EAST_UP, x) + buttress(x, 61); }

export const ANCHOR = { x: 50, z: -121, r: 15, y: 22.0 };
export const HIGH_CLIFF_WEST_Y = 46.0;
export const HIGH_CLIFF_EAST_Y = 48.0;

/**
 * Lower rock slabs that end in a ledge part-way up the face, as in the concept art.
 * @returns {number} extra seaward depth in metres; `shelfOut.y` receives the ledge height.
 */
export const shelfOut = { y: 0 };
export function rimShelf(z, side) {
  shelfOut.y = 0;
  const w = z / 12.5 + noise2(z * 0.05, side * 5 + 2) * 1.8 + side * 0.37;
  const cell = Math.floor(w), f = w - cell;
  if (hash2(cell, side * 13 + 5) > 0.72) return 0;
  let y = 7 + hash2(cell, side * 17 + 1) * 13;
  if (side < 0) {
    if (z < -28 && z > -106) y = Math.min(y, 11.6 - ss(-62, -96, z) * 9.5);     // under the west boardwalk
    if (z > 44) y = Math.min(y, 9);
  } else {
    if (z > -15 && z < 40) y = Math.min(y, 10.6 - ss(2, -10, z) * 8);           // under the east boardwalk
    if (z > -60 && z < -38) return 0;                                           // sea cave
    if (z < -103 && z > -141) return 0;                                         // Anchorpost promontory
  }
  if (y < 2.6) return 0;
  shelfOut.y = y;
  const open = side < 0 ? rampClear(z, -38, -20) * rampClear(z, 46, 66) : rampClear(z, 28, 44);
  return (1.1 + hash2(cell, side * 23 + 9) * 2.3) * Math.min(1, Math.min(f, 1 - f) * 6.5) * open;
}
function rampClear(z, a, b) { return 1 - ss(a - 5, a, z) * (1 - ss(b, b + 5, z)); }

/** Rock face profile over the inland distance `d`: talus foot at -5.5 m, vertical face, flat top at 0. */
function faceProfile(d) {
  if (d >= 0) return 1;
  if (d <= -5.5) return 0;
  return d > -2.5 ? mix(0.12, 1, ss(-2.5, 0, d)) : 0.12 * ss(-5.5, -2.5, d);
}

/* ----------------------------------------------------------------------------
 * TIDAL CHANNEL, FORESHORE, CAUSEWAY
 * -------------------------------------------------------------------------- */

/** [z, centre x, half width] of the S-shaped low-tide channel. */
const CHANNEL = [
  [-345, 0, 62], [-230, 0, 56], [-200, 0, 52], [-165, 0, 45], [-140, 0, 38], [-118, 1, 33],
  [-104, 2, 31], [-90, 4, 28], [-72, 9, 24.5], [-55, 13, 21], [-38, 13.5, 18.5], [-20, 11.5, 17.5],
  [0, 12, 19], [18, 16, 21], [35, 20, 22], [52, 22, 20], [70, 19, 17], [90, 13, 14.5],
  [115, 6, 14], [150, 2, 18], [200, 0, 26], [260, 0, 34], [345, 0, 42]
];
const T_CH_X = curveTable(CHANNEL, 1), T_CH_W = curveTable(CHANNEL, 2);
export const CHANNEL_FLOOR_Y = -1.1;

export function channelAt(z) {
  return { x: sampleTable(T_CH_X, z), half: sampleTable(T_CH_W, z) };
}

/** Old stone causeway along the west foreshore, through the sea-gate arch, up to the labyrinth. */
export const CAUSEWAY = [
  [0, 200], [0, 128], [-2, 108], [-6, 80], [-9, 60], [-8, 45], [-8, 30], [-11, 15], [-14, 0],
  [-17, -24], [-20, -45], [-19, -66], [-20, -84], [-14, -100], [-3.4, -112], [-3.4, -124],
  [0, -138], [0, -150]
];
const CAUSEWAY_HALF = 2.6;
const CAUSEWAY_Y = 0.52;

export function causewayDistance(x, z) {
  let best = 1e9;
  for (let i = 0; i < CAUSEWAY.length - 1; i++) {
    const a = CAUSEWAY[i], b = CAUSEWAY[i + 1];
    if (z > Math.max(a[1], b[1]) + 14 || z < Math.min(a[1], b[1]) - 14) continue;
    const d = segDist(x, z, a[0], a[1], b[0], b[1]).dist;
    if (d < best) best = d;
  }
  return best;
}

/** Sea stacks [x, z, radius, height]; steep enough that nobody can walk up. */
export const SEA_STACKS = [
  [30, -88, 3.4, 7.5], [24, -97, 2.4, 4.6], [35, -98, 2.0, 3.8], [-29, -92, 2.2, 3.2],
  [44, -168, 6.0, 15], [57, -196, 5.0, 11], [-46, -176, 4.6, 8.5], [-62, -214, 7.5, 17],
  [38, -232, 5.5, 12], [70, -250, 7.0, 20], [28, 78, 2.8, 4.2], [33, 96, 2.2, 3.2]
];

/** Salt columns ringing the approach behind the sluice gate [x, z, height]. Colliders and rock mesh share this list. */
export const SALT_PILLARS = Array.from({ length: 6 }, (_, i) => {
  const a = Math.PI * (0.14 + (i / 5) * 0.72);
  return [Math.cos(a) * 22, -148 - Math.sin(a) * 18, 9.1 + (i % 2) * 2.5];
});

/** Gorge floor without cliffs, stairs or decks: channel, stepped flat rock, tide pools, gravel. */
export function gorgeSeabed(x, z) {
  const c = sampleTable(T_CH_X, z), hw = sampleTable(T_CH_W, z);
  const wob = (noise2(x * 0.11, z * 0.11) - 0.5) * 5.0 + (noise2(x * 0.31 + 9, z * 0.31) - 0.5) * 1.8;
  const t = Math.abs(x - c) - hw + wob;          // > 0: dry foreshore at low tide
  let h;
  if (t < 0) {
    h = mix(CHANNEL_FLOOR_Y, 0.12, ss(-7.5, 0, t));
  } else {
    // Bedding-plane ledges: a gentle rise cut into 0.34 m plates with worn risers.
    const rise = 0.12 + ss(0, 5, t) * 0.36 + ss(4, 26, t) * 1.25 + (noise2(x * 0.085 + 31, z * 0.085) - 0.45) * 1.1 * ss(1, 8, t);
    const q = Math.max(0.12, rise) / 0.34, cell = Math.floor(q);
    h = (cell + ss(0.62, 0.98, q - cell)) * 0.34 + 0.06;
    // Tide pools stay below the lowest water line.
    const pool = noise2(x * 0.14 + 70, z * 0.14 + 13);
    h = mix(h, Math.min(h, 0.02), ss(0.76, 0.86, pool) * ss(2.5, 7, t));
  }
  // Sea cave under the trestle keeps water at every tide.
  if (x > 22 && x < 74 && z > -57 && z < -43) {
    const m = (1 - ss(3.0, 6.4, Math.abs(z + 50))) * (1 - ss(62, 72, x)) * ss(22, 32, x);
    h = mix(h, -0.75, m);
  }
  // Rivet-Pillar Hollow
  h -= (1 - ss(12, 30, len2(x, z - 54))) * 0.22;
  // Causeway
  const cd = causewayDistance(x, z);
  if (cd < 6.5) h = mix(CAUSEWAY_Y, h, ss(CAUSEWAY_HALF, 6.5, cd));
  // Sea stacks
  for (let i = 0; i < SEA_STACKS.length; i++) {
    const s = SEA_STACKS[i], dx = x - s[0], dz = z - s[1], lim = s[2] * 1.5;
    if (dx > lim || dx < -lim || dz > lim || dz < -lim) continue;
    const m = 1 - ss(s[2] * 0.35, s[2] * 1.4, len2(dx, dz));
    h = Math.max(h, mix(h, s[3], m));
  }
  return h;
}

/**
 * Raises plateau targets and the gorge floor into the final cliff profile.
 * @param westTarget / eastTarget plateau heights authored in world-assets.js
 */
export function gorgeProfile(x, z, westTarget, eastTarget) {
  // Inland the plateau hides the gorge floor, so the (costlier) seabed is only evaluated below the rim.
  const d = x < 0 ? gorgeWestX(z) - x : x - gorgeEastX(z);
  let h = d < 0 ? gorgeSeabed(x, z) : 0;
  if (x < 0) {
    if (d > -5.5) {
      const upF = (1 - ss(-95, -150, x)) * (1 - ss(-132, -190, z));
      let top = westTarget;
      if (upF > 0) {
        const up = Math.min((westUpperZ(x) - z) * 0.96, d);
        const highY = mix(westTarget, HIGH_CLIFF_WEST_Y + (noise2(x * 0.05, z * 0.05) - 0.5) * 1.8, upF);
        // North of the corner the gorge face rises straight to the high rim.
        top = mix(westTarget, highY, d < 0 ? ss(-1.5, 1.5, (westUpperZ(x) - z)) : faceProfile(up));
      }
      h = d >= 0 ? top : mix(h, Math.max(h, top), faceProfile(d));
    }
  } else {
    if (d > -5.5) {
      const upF = (1 - ss(98, 142, x)) * (1 - ss(-140, -190, z));
      let top = eastTarget;
      if (upF > 0) {
        const face = eastUpperZ(x) - z;
        const highY = mix(eastTarget, HIGH_CLIFF_EAST_Y + (noise2(x * 0.05 + 40, z * 0.05) - 0.5) * 1.8, upF);
        top = mix(eastTarget, highY, d < 0 ? ss(-1.5, 1.5, face) : faceProfile(Math.min(face * 0.96, d)));
      }
      const ad = len2(x - ANCHOR.x, z - ANCHOR.z);
      if (x < ANCHOR.x + 3 && Math.abs(z - ANCHOR.z) < ANCHOR.r + 2.5) top = ANCHOR.y;
      else if (ad < ANCHOR.r + 4) top = mix(ANCHOR.y, top, ss(ANCHOR.r - 1.2, ANCHOR.r + 2.2, ad));
      h = d >= 0 ? top : mix(h, Math.max(h, top), faceProfile(d));
    }
  }
  // Ledged slabs in front of the face
  const lower = d < 0 && d > -9.5 ? rimShelf(z, x < 0 ? -1 : 1) : 0;
  if (lower > 0.2) h = Math.max(h, shelfOut.y * faceProfile(d + lower));
  return h;
}

/* ----------------------------------------------------------------------------
 * MEASURED GROUND
 * The formulas above are what the cliff and shore meshes were modelled from, but a mesh of ~2.5 m
 * faces rounds off ledges and bulges out at the foot of the walls. `gorge_height.bin` is the top
 * surface of the shipped meshes on a 0.5 m grid, so feet touch the ground that is actually drawn and
 * nobody can walk into a rock bulge. Without the file everything falls back to the formulas.
 * -------------------------------------------------------------------------- */

const FIELD_GRID = { x0: -152, z0: -326, step: 0.5, w: 601, h: 1305 };
const FIELD_NONE = -32768;
const MASK_GRID = { x0: -150, z0: -205, step: 0.25, w: 1200, h: 1560 };

async function loadDeflated(file, bytes) {
  try {
    const packed = await readBytesNow(new URL(`./models/scene/${file}`, import.meta.url));
    const raw = new Uint8Array(await new Response(new Blob([packed]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer());
    return raw.length === bytes ? raw : null;
  } catch {
    return null;
  }
}

/** Centimetres, stored as zigzag deltas in two byte planes. */
function decodeHeights(raw) {
  if (!raw) return null;
  const { w, h } = FIELD_GRID, n = w * h;
  const out = new Int16Array(n);
  for (let j = 0, k = 0; j < h; j++) {
    for (let i = 0; i < w; i++, k++) {
      const zz = raw[k] | (raw[n + k] << 8);
      out[k] = (i ? out[k - 1] : j ? out[k - w] : 0) + ((zz >>> 1) ^ -(zz & 1));
    }
  }
  return out;
}

const [rawHeights, solidMask] = await Promise.all([
  loadDeflated('gorge_height.bin', FIELD_GRID.w * FIELD_GRID.h * 2),
  loadDeflated('walk_mask.bin', (MASK_GRID.w * MASK_GRID.h * 2) / 8)
]);
const heightField = decodeHeights(rawHeights);

/** Notches in the shore mesh that read as a broken triangle, not as a tide pool: [x, z, radius, level]. */
const SHORE_PITS = [[-21.6, 42.4, 5.2, 1.72]];

/** Lowest shore height at a place once the notches are filled; -Infinity where nothing was filled. */
export function filledShore(x, z) {
  for (const [px, pz, r, y] of SHORE_PITS) {
    const d = Math.hypot(x - px, z - pz);
    if (d < r) return y - 0.55 * ss(r * 0.35, r, d);
  }
  return -Infinity;
}
if (heightField) {
  const { x0, z0, step, w } = FIELD_GRID;
  for (const [px, pz, r] of SHORE_PITS) {
    for (let j = Math.ceil((pz - r - z0) / step); j <= (pz + r - z0) / step; j++) for (let i = Math.ceil((px - r - x0) / step); i <= (px + r - x0) / step; i++) {
      const k = j * w + i;
      if (heightField[k] !== FIELD_NONE) heightField[k] = Math.max(heightField[k], filledShore(x0 + i * step, z0 + j * step) * 100);
    }
  }
}

/**
 * The marsh was modelled right below Brinehold and now lies further south, so the west cliff has to be tall where it
 * was a low bank and the other way round. `was` / `now` give the plateau height at a place before and after. Points of
 * the rock face keep their share of the height, points on top keep their distance to the plateau.
 */
export const movedWest = (x, z) => x < -34 && x > -150 && z > 48 && z < 240;
export function restack(y, was, now) {
  if (y <= 0.4 || Math.abs(now - was) < 0.05) return y;
  const f = Math.min(1, (y - 0.4) / Math.max(1, was - 0.4));
  return y + (now - was) * f;
}
let restacked = null;
export function restackGround(was, now) {
  if (!heightField || restacked) return;
  restacked = { was, now };
  const { x0, z0, step, w, h } = FIELD_GRID;
  for (let j = Math.ceil((48 - z0) / step); j <= Math.min(h - 1, (240 - z0) / step); j++) for (let i = 0; i <= (-34 - x0) / step; i++) {
    const k = j * w + i, x = x0 + i * step, z = z0 + j * step;
    if (heightField[k] !== FIELD_NONE && movedWest(x, z)) heightField[k] = Math.round(restack(heightField[k] / 100, was(x, z), now(x, z)) * 100);
  }
}
/**
 * The first stairs ran straight out into the channel on a wedge of rock that is part of the cliff meshes. The wedge is
 * taken back: across its width the face now follows the natural cliff on both sides of it. [x, z, dir x, dir z, from, to]
 */
const WEDGES = [[-66, -34, 0.9594, 0.2822, 18.5, 46], [58, 32, -0.9333, 0.3590, 16.5, 40]], WEDGE_HALF = 9.5;
const wedgeField = heightField ? heightField.slice() : null;
function rawHeight(x, z) {
  const { x0, z0, step, w } = FIELD_GRID, u = (x - x0) / step, v = (z - z0) / step, i = Math.floor(u), j = Math.floor(v), k = j * w + i, fu = u - i, fv = v - j;
  const a = wedgeField[k], b = wedgeField[k + 1], c = wedgeField[k + w], d = wedgeField[k + w + 1];
  return Math.min(a, b, c, d) === FIELD_NONE ? NaN : ((a * (1 - fu) + b * fu) * (1 - fv) + (c * (1 - fu) + d * fu) * fv) * 0.01;
}
/** [height with the wedge, height without it] at (x, z), or null where nothing changes. */
function wedgeAt(x, z) {
  if (!wedgeField) return null;
  for (const [ax, az, ux, uz, from, to] of WEDGES) {
    const a = (x - ax) * ux + (z - az) * uz, s = (z - az) * ux - (x - ax) * uz;
    if (a <= from || a >= to || Math.abs(s) >= WEDGE_HALF) continue;
    const side = (q) => rawHeight(ax + ux * a - uz * q, az + uz * a + ux * q), l = side(-WEDGE_HALF), r = side(WEDGE_HALF), was = rawHeight(x, z);
    if (!(l === l && r === r && was === was)) return null;
    const own = mix(l, r, ss(-WEDGE_HALF, WEDGE_HALF, s)), k = ss(from, from + 3.5, a) * (1 - ss(to - 4, to, a));
    return own < was ? [was, mix(was, own, k)] : null;
  }
  return null;
}
if (heightField) for (const [ax, az, ux, uz, , to] of WEDGES) {
  const { x0, z0, step, w } = FIELD_GRID, R = to + 12;
  for (let j = Math.ceil((az - R - z0) / step); j <= (az + R - z0) / step; j++) for (let i = Math.ceil((ax - R - x0) / step); i <= (ax + R - x0) / step; i++) {
    const e = wedgeAt(x0 + i * step, z0 + j * step); if (e) heightField[j * w + i] = Math.round(e[1] * 100);
  }
}
/** The same change on one section of the cliff meshes. Rock that ends at beach level goes under the sand. */
export function trimWedge(geometry) {
  const p = geometry.attributes.position.array, moved = [];
  for (let i = 0; i < p.length; i += 3) {
    const e = wedgeAt(p[i], p[i + 2]); if (!e) continue;
    const [was, now] = e, y = p[i + 1], to = now - 1.4 * ss(5, 2.5, now), f = Math.max(0, Math.min(1, (y + 1) / Math.max(1, was + 1)));
    if (y > to) { p[i + 1] = y + (to - was) * f; moved.push(i); }
  }
  if (moved.length) {
    const own = geometry.attributes.normal.array.slice(); geometry.computeVertexNormals();
    const n = geometry.attributes.normal.array, hit = new Set(moved);
    for (let i = 0; i < n.length; i += 3) if (!hit.has(i)) { n[i] = own[i]; n[i + 1] = own[i + 1]; n[i + 2] = own[i + 2]; }
  }
  return geometry;
}
const fract = (v) => v - Math.floor(v);
/** Depth (m) of the bedding relief at a point of a steep face. `at` runs along the face. Same beds and joints as weatherRock() in disc/rock-surface.js. */
function bedDepth(at, y) {
  const mb = y * 0.27 + 0.20 * Math.sin(at * 0.071 + y * 0.05) + 0.09 * Math.sin(at * 0.23 + 1.7), row = Math.floor(mb), f = mb - row;
  const jt = at * (0.13 + 0.05 * Math.sin(row * 2.4)) + 3.7 * Math.sin(row * 5.1) + 0.07 * Math.sin(y * 1.3 + row), u = jt - Math.floor(jt);
  const block = Math.abs(fract(Math.sin(row * 17.3 + Math.floor(jt) * 41.7) * 437.5)), split = Math.min(u, 1 - u) / 0.15;
  const torn = 0.5 + 0.5 * Math.sin(at * 0.9 + 3 * Math.sin(at * 0.31 + row));
  const under = (1 - ss(0.30, 1.05, f / 0.27)) * (0.5 + 0.5 * torn), crack = (1 - ss(0.15, 0.85, split)) * ss(0.2, 0.55, block);
  return Math.min(1.15, 0.62 * under + 0.55 * crack + 0.50 * block);
}
/** 0 next to stairs, ledges and boardwalks, whose stones and beams rest against the rock; 1 a few metres away. */
function awayFromPaths(x, y, z) {
  let k = 1;
  const seg = (a, b, half, ya, yb) => {
    const dx = b[0] - a[0], dz = b[1] - a[1], t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1)));
    if (y > Math.max(ya, yb) + 3.5 || y < Math.min(ya, yb) - 5) return;
    k = Math.min(k, ss(half + 0.9, half + 3.2, Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t)));
  };
  for (const r of CLIFF_STAIRS) seg([r.ax, r.az], [r.bx, r.bz], r.halfW, r.startY, r.endY);
  for (const l of CLIFF_LEDGES) seg(l.a, l.b, l.half, l.y, l.y);
  for (const d of DECKS) for (let i = 1; i < d.pts.length; i++) { const a = d.pts[i - 1], b = d.pts[i]; seg([a[0], a[2]], [b[0], b[2]], d.half, a[1], b[1]); }
  return k;
}
/** Cuts beds, undercuts and joints into the steep faces of the cliff meshes. Rock is only taken away, so the measured solids stay valid. */
export function carveBeds(parts) {
  const total = parts.reduce((s, g) => s + g.attributes.position.count, 0); if (!total) return parts;
  // Vertices that share a place must move together, or the seams of the model open.
  let size = 1; while (size < total * 2) size *= 2;
  const table = new Int32Array(size).fill(-1), id = new Int32Array(total), place = new Float32Array(total * 3), dir = new Float32Array(total * 3); let n = 0, at0 = 0;
  for (const g of parts) {
    const p = g.attributes.position.array, q = g.attributes.normal.array, c = g.attributes.position.count;
    for (let i = 0; i < c; i++) {
      const x = p[i * 3], y = p[i * 3 + 1], z = p[i * 3 + 2]; let h = (Math.imul(Math.round(x * 500), 73856093) ^ Math.imul(Math.round(y * 500), 19349663) ^ Math.imul(Math.round(z * 500), 83492791)) & (size - 1), j;
      while ((j = table[h]) >= 0 && (Math.abs(place[j * 3] - x) > 0.003 || Math.abs(place[j * 3 + 1] - y) > 0.003 || Math.abs(place[j * 3 + 2] - z) > 0.003)) h = (h + 1) & (size - 1);
      if (j < 0) { j = table[h] = n++; place[j * 3] = x; place[j * 3 + 1] = y; place[j * 3 + 2] = z; }
      id[at0 + i] = j; dir[j * 3] += q[i * 3]; dir[j * 3 + 1] += q[i * 3 + 1]; dir[j * 3 + 2] += q[i * 3 + 2];
    }
    at0 += c;
  }
  const move = new Float32Array(n * 2), turn = new Float32Array(n * 3), before = new Float32Array(n * 3);
  for (let j = 0; j < n; j++) {
    const nx = dir[j * 3], ny = dir[j * 3 + 1], nz = dir[j * 3 + 2], l = Math.hypot(nx, ny, nz) || 1, flat = Math.hypot(nx, nz) / l, k = ss(0.62, 0.86, flat); if (!k) continue;
    const x = place[j * 3], y = place[j * 3 + 1], z = place[j * 3 + 2], d = k * bedDepth(Math.abs(nx) > Math.abs(nz) ? z : x, y) * ss(-0.5, 2, y); if (d < 0.02) continue;
    const e = d * awayFromPaths(x, y, z) / (flat * l); move[j * 2] = -nx * e; move[j * 2 + 1] = -nz * e;
  }
  at0 = 0;
  for (const g of parts) {
    const p = g.attributes.position.array, ix = g.index.array;
    const face = (sign) => { for (let t = 0; t < ix.length; t += 3) {
      const ia = id[at0 + ix[t]], ib = id[at0 + ix[t + 1]], ic = id[at0 + ix[t + 2]]; if (!move[ia * 2] && !move[ib * 2] && !move[ic * 2] && !move[ia * 2 + 1] && !move[ib * 2 + 1] && !move[ic * 2 + 1]) continue;
      const a = ix[t] * 3, b = ix[t + 1] * 3, c = ix[t + 2] * 3, ux = p[b] - p[a], uy = p[b + 1] - p[a + 1], uz = p[b + 2] - p[a + 2], vx = p[c] - p[a], vy = p[c + 1] - p[a + 1], vz = p[c + 2] - p[a + 2];
      const X = uy * vz - uz * vy, Y = uz * vx - ux * vz, Z = ux * vy - uy * vx, s = sign; for (const j of [ia, ib, ic]) { const o = j * 3; if (s > 0) { turn[o] += X; turn[o + 1] += Y; turn[o + 2] += Z; } else { before[o] += X; before[o + 1] += Y; before[o + 2] += Z; } }
    } };
    face(-1);
    for (let i = 0; i < p.length / 3; i++) { const j = id[at0 + i] * 2; p[i * 3] += move[j]; p[i * 3 + 2] += move[j + 1]; }
    face(1); at0 += p.length / 3;
  }
  at0 = 0;
  for (const g of parts) {
    const q = g.attributes.normal.array;
    for (let i = 0; i < q.length / 3; i++) {
      const o = id[at0 + i] * 3, A = Math.hypot(turn[o], turn[o + 1], turn[o + 2]), B = Math.hypot(before[o], before[o + 1], before[o + 2]); if (!A || !B) continue;
      const x = q[i * 3] + turn[o] / A - before[o] / B, y = q[i * 3 + 1] + turn[o + 1] / A - before[o + 1] / B, z = q[i * 3 + 2] + turn[o + 2] / A - before[o + 2] / B, l = Math.hypot(x, y, z) || 1;
      q[i * 3] = x / l; q[i * 3 + 1] = y / l; q[i * 3 + 2] = z / l;
    }
    at0 += q.length / 3; g.attributes.position.needsUpdate = g.attributes.normal.needsUpdate = true;
  }
  return parts;
}
/** One section of the cliff meshes, restacked. Rows of the old low bank are split first, so that the tall face keeps its detail. */
export function restackMesh(geometry) {
  if (!restacked) return geometry;
  const { was, now } = restacked, names = Object.keys(geometry.attributes), data = {}, size = {};
  for (const n of names) { data[n] = Array.from(geometry.attributes[n].array); size[n] = geometry.attributes[n].itemSize; }
  const p = data.position, height = (i) => { const x = p[i * 3], z = p[i * 3 + 2]; return movedWest(x, z) ? restack(p[i * 3 + 1], was(x, z), now(x, z)) : p[i * 3 + 1]; };
  let index = Array.from(geometry.index.array), touched = false;
  for (let i = 0; i < p.length / 3 && !touched; i++) touched = Math.abs(height(i) - p[i * 3 + 1]) > 0.02;
  if (!touched) return geometry;
  for (let pass = 0; pass < 5; pass++) {
    const mid = new Map(), next = [];
    const split = (a, b) => {
      if (Math.hypot(p[a * 3] - p[b * 3], height(a) - height(b), p[a * 3 + 2] - p[b * 3 + 2]) < 3.4 || Math.abs((height(a) - height(b)) - (p[a * 3 + 1] - p[b * 3 + 1])) < 0.6) return -1;
      const key = a < b ? `${a},${b}` : `${b},${a}`; let m = mid.get(key);
      if (m === undefined) { m = p.length / 3; for (const n of names) for (let c = 0; c < size[n]; c++) data[n].push((data[n][a * size[n] + c] + data[n][b * size[n] + c]) / 2); mid.set(key, m); }
      return m;
    };
    for (let t = 0; t < index.length; t += 3) {
      const [a, b, c] = [index[t], index[t + 1], index[t + 2]], ab = split(a, b), bc = split(b, c), ca = split(c, a), hit = (ab >= 0) + (bc >= 0) + (ca >= 0);
      if (!hit) next.push(a, b, c);
      else if (hit === 3) next.push(a, ab, ca, ab, b, bc, ca, bc, c, ab, bc, ca);
      else if (hit === 1) { if (ab >= 0) next.push(a, ab, c, ab, b, c); else if (bc >= 0) next.push(a, b, bc, a, bc, c); else next.push(a, b, ca, ca, b, c); }
      else if (ab < 0) next.push(c, ca, bc, a, b, bc, a, bc, ca);
      else if (bc < 0) next.push(a, ab, ca, ab, b, c, ab, c, ca);
      else next.push(b, bc, ab, a, ab, bc, a, bc, c);
    }
    if (!mid.size) break;
    index = next;
  }
  const n = p.length / 3, moved = new Float32Array(n);
  for (let i = 0; i < n; i++) moved[i] = height(i) - p[i * 3 + 1];
  for (let i = 0; i < n; i++) {
    const x = p[i * 3], z = p[i * 3 + 2], y = p[i * 3 + 1] + moved[i], k = movedWest(x, z) ? Math.min(1, Math.abs(moved[i]) / 6) * ss(1.5, 5, y) * ss(0, 2.5, now(x, z) - y) : 0;
    // beds and joints: ledges 3-4 m apart, blocks 5 m wide
    if (k > 0) { const bed = noise2(y * 0.33, Math.floor(z / 5.2) * 3.1), block = hash2(Math.floor(z / 5.2 + noise2(y * 0.2, 7)), Math.floor(y / 4.1)); p[i * 3] = x + k * ((bed - 0.5) * 1.5 + (block - 0.5) * 1.7); p[i * 3 + 2] = z + k * (noise2(y * 0.5, z * 0.4) - 0.5) * 1.1; }
    p[i * 3 + 1] = y;
  }
  for (const a of names) geometry.setAttribute(a, new geometry.attributes[a].constructor(new Float32Array(data[a]), size[a]));
  geometry.setIndex(index);
  const own = data.normal; geometry.computeVertexNormals(); const nor = geometry.attributes.normal.array;
  for (let i = 0; i < n; i++) if (Math.abs(moved[i]) < 0.3) for (let c = 0; c < 3; c++) nor[i * 3 + c] = own[i * 3 + c];
  return geometry;
}

/**
 * True where drawn geometry (rock bulges, posts, rails, piles, props) fills the space a standing body
 * needs. Two bit planes on a 0.25 m grid: 0 = ground, 1 = walkers on a deck. Measured from the models,
 * already widened by a shoulder width.
 */
export function maskedSolid(plane, x, z) {
  if (!solidMask || (restacked && movedWest(x, z) && Math.abs(restacked.now(x, z) - restacked.was(x, z)) > 2)) return false;
  const { x0, z0, step, w, h } = MASK_GRID;
  const i = Math.floor((x - x0) / step), j = Math.floor((z - z0) / step);
  if (i < 0 || j < 0 || i >= w || j >= h) return false;
  const k = (plane * h + j) * w + i;
  return (solidMask[k >> 3] >> (k & 7) & 1) === 1;
}

/** Ground height of the drawn cliff / shore meshes, or NaN outside the area they cover. */
export function measuredHeight(x, z) {
  if (!heightField) return NaN;
  const { x0, z0, step, w, h } = FIELD_GRID;
  const u = (x - x0) / step, v = (z - z0) / step;
  if (!(u >= 0 && v >= 0 && u < w - 1 && v < h - 1)) return NaN;
  const i = Math.floor(u), j = Math.floor(v), k = j * w + i;
  const a = heightField[k], b = heightField[k + 1], c = heightField[k + w], d = heightField[k + w + 1];
  if (a === FIELD_NONE || b === FIELD_NONE || c === FIELD_NONE || d === FIELD_NONE) return NaN;
  const fu = u - i, fv = v - j;
  return ((a * (1 - fu) + b * fu) * (1 - fv) + (c * (1 - fu) + d * fu) * fv) * 0.01;
}

let drawnGround = null;
/** The disc terrain mesh as it is drawn (after the gorge has been sunk): feet follow it where it bridges a hollow of the formula. */
export function setDrawnGround(array) { drawnGround = array ? { a: array, n: Math.round(Math.sqrt(array.length / 3)) } : null; }
/** Height of that mesh at (x, z), or NaN outside it. Inverse of the elliptical grid mapping in buildFloor15Terrain. */
export function drawnGroundHeight(x, z) {
  if (!drawnGround) return NaN;
  const { a, n } = drawnGround, u = x / 340, v = z / 340, q = 2 * Math.SQRT2, m = u * u - v * v, root = (t) => Math.sqrt(Math.max(0, t));
  if (u * u + v * v >= 1) return NaN;
  const gx = ((root(2 + m + q * u) - root(2 + m - q * u)) / 4 + 0.5) * (n - 1), gz = ((root(2 - m + q * v) - root(2 - m - q * v)) / 4 + 0.5) * (n - 1);
  const i = Math.min(n - 2, Math.floor(gx)), j = Math.min(n - 2, Math.floor(gz)), fx = gx - i, fz = gz - j, y = (k) => a[k * 3 + 1], k = j * n + i;
  // the same two triangles as THREE.PlaneGeometry
  return fx + fz <= 1 ? y(k) + (y(k + 1) - y(k)) * fx + (y(k + n) - y(k)) * fz : y(k + n + 1) + (y(k + n) - y(k + n + 1)) * (1 - fx) + (y(k + 1) - y(k + n + 1)) * (1 - fz);
}

/** Formula height h raised to the drawn mesh where that lies higher (0.9 m at most: more is a cliff edge, not a hollow). */
export function onDrawnGround(h, x, z) {
  const drawn = drawnGroundHeight(x, z);
  return drawn > h ? h + Math.min(0.9, drawn - h) : h;
}

/** > 0 inside the band that the cliff and seabed meshes cover (used to sink the disc terrain below them). */
export const GORGE_MESH_Z = [-332, 332];
export const CLIFF_CAP_DEPTH = 9;

/* ----------------------------------------------------------------------------
 * DECKS: boardwalks, trestle, jetties, ferry platforms
 * -------------------------------------------------------------------------- */

/**
 * The stairs down both cliffs, cut into the rock. On each shore one flight (`cut`) drops through the natural gully to a
 * rock ledge, where the boardwalk leaves; a second flight turns there and follows the cliff face down to the beach.
 * Every flight falls from (ax, az) along (dx, dz) with a short rest half way: `upper` / `flat` / `lower` are plan
 * lengths in metres, `landingY` the height of the rest.
 */
function cliffStair(id, ax, az, dx, dz, startY, landingY, endY, upper, flat, lower, halfW, cut = false, foot = 0) {
  const k = Math.hypot(dx, dz), run = upper + flat + lower;
  return {
    id, ax, az, bx: ax + (dx / k) * run, bz: az + (dz / k) * run, startY, endY, landingY, halfW, cut, run, foot,
    t0: upper / run, t1: (upper + flat) / run
  };
}
export const CLIFF_STAIRS = [
  cliffStair('ramp_west', -66, -34, 34, 10, 32.0, 24.3, 16.6, 8.1, 1.2, 8.1, 2.0, true),
  cliffStair('ramp_west_shore', -46.0, -27.3, 6.5, 23.8, 16.6, 9.2, 1.9, 11.7, 1.4, 11.6, 1.7),
  cliffStair('ramp_east', 58, 32, -26, 10, 28.0, 21.8, 15.6, 6.1, 1.2, 6.1, 2.0, true),
  cliffStair('ramp_east_shore', 48.3, 41.4, -2.3, 19, 15.6, 8.0, 0.4, 8.9, 1.4, 8.9, 1.7)
];
/** Level rock ledges between the flights and the boardwalks: centre line a-b [x, z], half width, height. */
export const CLIFF_LEDGES = [
  { id: 'west', a: [-48.1, -34.6], b: [-46.4, -27.2], half: 2.5, y: 16.6 },
  { id: 'east', a: [43.2, 31.7], b: [47.7, 41.5], half: 2.4, y: 15.6 }
];
/** Where the first, much wider stairs stood: the cliff meshes and the measured solids still carry their print. */
export const OLD_STAIR_PRINT = [
  { ax: -66, az: -34, bx: -29.44, bz: -23.25, t0: 0.425, t1: 0.551, y0: 32.0, y1: 16.6, y2: 0.35, reach: 5.2 },
  { ax: 58, az: 32, bx: 25.15, bz: 44.64, t0: 0.355, t1: 0.489, y0: 28.0, y1: 15.6, y2: 0.35, reach: 5.2 }
];
/** Tread height at the fraction `t` of a cliff stair. */
export function stairY(r, t) {
  if (t <= r.t0) return mix(r.startY, r.landingY, t / r.t0);
  if (t >= r.t1) return mix(r.landingY, r.endY, Math.min(1, (t - r.t1) / (1 - r.t1)));
  return r.landingY;
}
/** The modelled treads stand above the straight line of `stairY`; feet follow the treads. Landings and both ends are flush. */
const TREAD_LIFT = 0.25;
function treadLift(r, t) {
  const edge = (t < r.t0 ? Math.min(t, r.t0 - t) : t > r.t1 ? Math.min(t - r.t1, 1 - t) : 0) * r.run;
  return TREAD_LIFT * Math.max(0, Math.min(1, edge / 0.6));
}
/** Tread height at (x, z), or NaN beside the stairs. */
export function cliffStairHeight(x, z) {
  let best = NaN;
  for (const l of CLIFF_LEDGES) { // square ends: the next flight starts right there
    const dx = l.b[0] - l.a[0], dz = l.b[1] - l.a[1], n = Math.hypot(dx, dz), u = ((x - l.a[0]) * dx + (z - l.a[1]) * dz) / n;
    if (u >= -0.3 && u <= n + 0.1 && Math.abs((x - l.a[0]) * dz - (z - l.a[1]) * dx) <= l.half * n) best = l.y;
  }
  for (const r of CLIFF_STAIRS) {
    const dx = r.bx - r.ax, dz = r.bz - r.az;
    const t = ((x - r.ax) * dx + (z - r.az) * dz) / (r.run * r.run);
    if (t < -1e-6 || t > 1 + 1e-6 + r.foot / r.run) continue;
    if (Math.abs((x - r.ax) * dz - (z - r.az) * dx) <= r.halfW * r.run) { const y = stairY(r, t) + treadLift(r, t); if (!(best > y)) best = y; }
  }
  return best;
}

/** Deck centre lines [x, y, z]; `half` is the walkable half width. */
export const DECKS = [
  { id: 'west_boardwalk', kind: 'boardwalk', half: 1.35, pts: [
    [-47.91, 16.6, -34.2], [-49.4, 15.9, -37], [-49.8, 14.9, -46], [-48.8, 14.3, -58], [-46.2, 13.4, -70],
    [-43.0, 11.2, -81], [-39.8, 8.2, -92], [-37.0, 5.3, -101.5]] },
  { id: 'east_boardwalk', kind: 'boardwalk', half: 1.35, pts: [
    [43.41, 15.6, 31.93], [45.1, 14.6, 28], [45.4, 13.4, 20], [42.9, 12.6, 12], [41.4, 11.4, 4],
    [40.9, 9.6, -3], [39.8, 5.3, -10.5]] },
  { id: 'east_trestle', kind: 'trestle', half: 1.5, pts: [
    [57.0, 28.05, -36.5], [52.0, 27.95, -41], [49.0, 27.6, -48.5], [48.4, 27.0, -57], [48.6, 26.2, -66],
    [48.3, 25.2, -77], [47.0, 24.0, -88], [45.6, 22.9, -98], [44.6, 22.15, -107.5]] },
  { id: 'west_jetty', kind: 'jetty', half: 1.9, pts: [[-11.5, 1.5, -14.5], [1.5, 1.5, -11.0]] },
  { id: 'east_jetty', kind: 'jetty', half: 1.9, pts: [[34.5, 1.5, -5.0], [21.5, 1.5, -1.5]] },
  { id: 'fore_jetty', kind: 'jetty', half: 1.9, pts: [[-33.0, 3.0, 53.5], [-14.5, 2.1, 43.5]] },
  { id: 'north_jetty', kind: 'jetty', half: 1.7, pts: [[-30.0, 1.6, -103.5], [-18.5, 1.5, -99.5]] },
  { id: 'west_ferry_stage', kind: 'stage', half: 2.6, pts: [[-51.5, 32.12, 0], [-42.6, 32.12, 0]] },
  { id: 'east_ferry_stage', kind: 'stage', half: 2.6, pts: [[51.5, 28.12, 0], [42.6, 28.12, 0]] },
  { id: 'west_house_deck', kind: 'house', half: 3.4, pts: [[-36.2, 5.0, -104.6], [-33.4, 5.0, -108.0]] },
  { id: 'east_house_deck', kind: 'house', half: 3.4, pts: [[39.2, 5.0, -12.8], [38.4, 5.0, -17.4]] },
  { id: 'trestle_house_deck', kind: 'house', half: 2.9, pts: [[42.1, 24.0, -89.4], [42.1, 24.0, -92.6]] },
  // Plank ramps and steps that join a deck to the ground or to the next deck.
  // `rails`: 1 = one side, 2 = the other, 3 = both (default), 0 = none.
  { id: 'west_landing', kind: 'plank', half: 1.3, rails: 0, pts: [[-37.0, 5.3, -101.5], [-36.4, 5.02, -103.9]] },
  { id: 'west_house_steps', kind: 'plank', half: 1.0, rails: 0, pts: [[-35.9, 5.18, -102.0], [-30.2, 0.75, -98.5]] },
  { id: 'north_jetty_ramp', kind: 'plank', half: 1.3, pts: [[-18.6, 1.5, -99.6], [-15.4, 0.5, -98.4]] },
  { id: 'east_landing', kind: 'plank', half: 1.3, rails: 0, pts: [[39.8, 5.3, -10.4], [39.5, 5.05, -12.2]] },
  { id: 'east_house_steps', kind: 'plank', half: 1.0, rails: 0, pts: [[38.6, 5.12, -11.6], [34.8, 1.5, -6.6]] },
  { id: 'east_jetty_ramp', kind: 'plank', half: 1.3, rails: 1, pts: [[34.4, 1.5, -5.0], [37.6, 0.44, -5.9]] },
  { id: 'west_jetty_ramp', kind: 'plank', half: 1.3, pts: [[-11.4, 1.5, -14.5], [-14.6, 0.52, -15.4]] },
  { id: 'fore_jetty_steps', kind: 'plank', half: 1.3, pts: [[-32.9, 3.0, 53.4], [-37.9, 0.24, 56.0]] },
  { id: 'fore_jetty_ramp', kind: 'plank', half: 1.3, pts: [[-14.6, 2.1, 43.6], [-10.6, 0.54, 41.5]] },
  { id: 'fen_steps', kind: 'plank', half: 1.4, pts: [[-46.0, 3.96, 160.0], [-40.6, 1.66, 160.0]] }, // salt flat -> brine-mist fen
  { id: 'trestle_house_gang', kind: 'plank', half: 1.1, rails: 0, pts: [[45.5, 23.86, -89.8], [43.6, 24.0, -90.4]] },
  // Wall walk of the sea gate: level with the anchor platform, through both towers, to the portal in the west cliff.
  { id: 'gate_walk', kind: 'wall', half: 2.6, pts: [[35.4, 22.0, -118], [-40.1, 22.0, -118]] }
];

/** Stairs inside the sea gate: `y` null = ground height. Each end is a doorway drawn in the model. */
export const GATE_STAIRS = [
  {
    id: 'gate_tower',
    top: { x: -11, y: 22.0, z: -118.1, yaw: Math.PI / 2, label: '[E] 走塔內旋梯下到海門拱道（低潮堤道）' },
    foot: { x: -4.5, y: null, z: -118, yaw: Math.PI, label: '[E] 走塔內旋梯登上海門城牆步道（+22m）' }
  },
  {
    id: 'gate_portal',
    top: { x: -53.8, y: null, z: -118, yaw: -Math.PI / 2, label: '[E] 走岩中石階下到海門城牆步道（+22m）' },
    foot: { x: -38.6, y: 22.0, z: -118, yaw: Math.PI / 2, label: '[E] 走岩中石階登上西崖牧道（+46m）' }
  }
];
for (const d of DECKS) {
  d.minX = Math.min(...d.pts.map((p) => p[0])) - d.half - 0.5;
  d.maxX = Math.max(...d.pts.map((p) => p[0])) + d.half + 0.5;
  d.minZ = Math.min(...d.pts.map((p) => p[2])) - d.half - 0.5;
  d.maxZ = Math.max(...d.pts.map((p) => p[2])) + d.half + 0.5;
}

/** A walker this far below a deck stays on the ground under it. */
export const DECK_STEP_UP = 0.65;

/** Decks end square: true beyond the first or last plank (segDist alone would add a round, invisible end). */
function pastDeckEnd(d, k, x, z) {
  const last = d.pts.length - 2;
  if (k > 0 && k < last) return false;
  const a = d.pts[k], b = d.pts[k + 1];
  const dx = b[0] - a[0], dz = b[2] - a[2], len = Math.hypot(dx, dz);
  const u = ((x - a[0]) * dx + (z - a[2]) * dz) / len;
  return (k === 0 && u < -0.3) || (k === last && u > len + 0.3);
}
/** Room a walker needs below a deck; anything lower acts as a wall. */
const DECK_HEADROOM = 1.85;

/**
 * Height of the deck at (x, z), or -Infinity.
 * @param {number} [refY] feet height of the walker; omitted = the topmost deck counts.
 */
export function deckHeightAt(x, z, refY = Infinity) {
  let best = -Infinity;
  for (let i = 0; i < DECKS.length; i++) {
    const d = DECKS[i];
    if (x < d.minX || x > d.maxX || z < d.minZ || z > d.maxZ) continue;
    for (let k = 0; k < d.pts.length - 1; k++) {
      const a = d.pts[k], b = d.pts[k + 1];
      const s = segDist(x, z, a[0], a[2], b[0], b[2]);
      if (s.dist > d.half || pastDeckEnd(d, k, x, z)) continue;
      const y = mix(a[1], b[1], s.t);
      if (y > best && refY >= y - DECK_STEP_UP) best = y;
    }
  }
  return best;
}

/** True when a deck hangs over (x, z) too low to walk below and too high to step onto. */
export function deckBlocksAt(x, z, refY) {
  for (let i = 0; i < DECKS.length; i++) {
    const d = DECKS[i];
    if (x < d.minX || x > d.maxX || z < d.minZ || z > d.maxZ) continue;
    for (let k = 0; k < d.pts.length - 1; k++) {
      const a = d.pts[k], b = d.pts[k + 1];
      const s = segDist(x, z, a[0], a[2], b[0], b[2]);
      if (s.dist > d.half + 0.15 || pastDeckEnd(d, k, x, z)) continue;
      const above = mix(a[1], b[1], s.t) - refY;
      if (above > DECK_STEP_UP && above < DECK_HEADROOM) return true;
    }
  }
  return false;
}

/** True on or beside a deck where it meets the ground: loose rocks and shrubs would block the way there. */
export function nearDeckEnd(x, z, margin) {
  for (const d of DECKS) {
    if (x < d.minX - margin || x > d.maxX + margin || z < d.minZ - margin || z > d.maxZ + margin) continue;
    for (let k = 0; k < d.pts.length - 1; k++) {
      const a = d.pts[k], b = d.pts[k + 1];
      const s = segDist(x, z, a[0], a[2], b[0], b[2]);
      const y = mix(a[1], b[1], s.t);
      if (s.dist < d.half + margin && (y < 5.6 || Math.abs(y - measuredHeight(x, z)) < 1.8)) return true;
    }
  }
  return false;
}

/* ----------------------------------------------------------------------------
 * +20 m SHELTER NICHES
 * -------------------------------------------------------------------------- */

/**
 * Tide shelters bolted to the cliff faces. `dir` points from the rock to the gorge; the ladder hangs on
 * that side. The south one stands on its own stone pier because the fen has no cliff behind it.
 */
export const NICHES = [
  { id: 'north', x: -41.2, z: -128, dir: 1, name: '北避潮石龕（+20m）', label: '北避潮石龕' },
  { id: 'central', x: -43.4, z: 13, dir: 1, name: '中央避潮石龕（+20m）', label: '中避潮石龕' },
  { id: 'south', x: -44, z: 92, dir: 1, pier: true, name: '南避潮石龕（+20m）', label: '南避潮石龕' },
  { id: 'east4', x: 47.4, z: -28, dir: -1, name: '東4號避潮石龕（+20m）', label: '東4避潮石龕' }
];
export const NICHE_FLOOR_Y = 20.6;
export const nicheById = (id) => NICHES.find((n) => n.id === id);

/* ----------------------------------------------------------------------------
 * RIVET-PILLAR HOLLOW & WHITE WATER
 * -------------------------------------------------------------------------- */

/** The six acoustic pillars stand south of the ferry reach, so the gorge stays open from jetty to sea gate. */
export const HOLLOW = { x: 0, z: 88, r: 28 };
export const PILLARS = [
  [-16, 80, false], [0, 76, true], [16, 80, false],
  [-14, 96, false], [2, 100, true], [18, 94, false]
];

const GATE_BLOCKS = [[-13.5, 8.1, 3.6], [-11.2, 5.8, 6.3], [12.7, 8.4, 3.6], [9.9, 5.7, 6.3], [-30, 15, 3.9], [23, 9, 3.9]];

/**
 * Cart tracks across the cliff tops: [ax, az, bx, bz]. Shared by the terrain shader and the maps.
 * West: town gate -> ferry tower -> upper pasture. East: ferry tower -> village -> upper pasture.
 */
export const CART_TRACKS = [
  [-80, -4, -70, 5.5], [-70, 5.5, -63, 7.5], [-70, 5.5, -68, 24], [-68, 24, -76, 40],
  [-160, -66, -128, -86], [-128, -86, -100, -80], [-100, -80, -78, -96], [-78, -96, -68, -128], [-68, -128, -76, -176], [-53, -118, -69, -124],
  [76, 2, 67, -5.5], [67, -5.5, 60, -9], [60, -9, 57, -34],
  [150, -50, 122, -74], [122, -74, 98, -66], [98, -66, 80, -84], [80, -84, 74, -106], [74, -106, 88, -150], [88, -150, 116, -186]
];

/**
 * Roads between the settlements of the cliff tops, laid out over the real terrain so that they keep to gentle slopes and
 * clear of houses and trees. The two rim roads end where the roads of the outer disc begin.
 */
export const TOWN_ROADS = [
  [[-83, 44], [-84, 60], [-92, 74], [-98, 90], [-101, 103]], // harbour -> south farms and the fen lookout
  [[-279, 0], [-288, -5], [-301, -23], [-319, -33], [-345, -37], [-372, -40]], // west gate -> rim
  [[-160, -90], [-162, -96], [-168, -103], [-171, -111]], // north gate -> Timber Ridge
  [[-186, 92], [-187, 98], [-193, 108], [-198, 124], [-189, 143]], // south gate -> Reef Cove
  [[109, 5], [117, 16], [131, 22], [150, 14], [173, 4], [191, 9]], // Saltledge -> windmill village
  [[242, 13], [243, 1], [254, -6], [267, 1], [283, 11], [298, 22], [312, 37], [333, 48], [352, 56], [372, 60]], // windmill village -> rim
  [[193, 1], [178, 5], [165, 4], [156, -6], [157, -28], [150, -49]], // windmill village -> upper pasture
  [[151, -49], [158, -63], [166, -74], [169, -87], [174, -97], [174, -109], [171, -120]], // upper pasture -> north-east camp
  [[210, 39], [206, 55], [199, 75], [196, 92], [192, 104], [181, 121]] // windmill village -> south-east village
];

const TRACK_N = 1024, TRACK_HALF = 352, TRACK_REACH = 16;
let trackMap = null;

/** Distance to the nearest cart track or road, 0..16 m, one byte per cell: { data, size, half, reach }. */
export function trackDistanceMap() {
  if (trackMap) return trackMap;
  const data = new Uint8Array(TRACK_N * TRACK_N).fill(255), cell = 2 * TRACK_HALF / TRACK_N;
  const stamp = (ax, az, bx, bz, wide) => {
    const lo = (v) => Math.max(0, Math.floor((v - TRACK_REACH + TRACK_HALF) / cell)), hi = (v) => Math.min(TRACK_N - 1, Math.ceil((v + TRACK_REACH + TRACK_HALF) / cell));
    const dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz || 1;
    for (let j = lo(Math.min(az, bz)); j <= hi(Math.max(az, bz)); j++) for (let i = lo(Math.min(ax, bx)); i <= hi(Math.max(ax, bx)); i++) {
      const x = (i + 0.5) * cell - TRACK_HALF - ax, z = (j + 0.5) * cell - TRACK_HALF - az, t = Math.max(0, Math.min(1, (x * dx + z * dz) / l2));
      const d = Math.max(0, Math.hypot(x - dx * t, z - dz * t) - wide) / TRACK_REACH * 255, k = j * TRACK_N + i;
      if (d < data[k]) data[k] = d;
    }
  };
  for (const [ax, az, bx, bz] of CART_TRACKS) stamp(ax, az, bx, bz, 0);
  for (const pts of TOWN_ROADS) {
    let px = pts[0][0], pz = pts[0][1];
    for (let i = 0; i < pts.length - 1; i++) {
      const p = [pts[Math.max(0, i - 1)], pts[i], pts[i + 1], pts[Math.min(pts.length - 1, i + 2)]];
      for (let s = 1; s <= 5; s++) { // Catmull-Rom, so that bends are round
        const t = s / 5, q = (c) => 0.5 * (2 * p[1][c] + (p[2][c] - p[0][c]) * t + (2 * p[0][c] - 5 * p[1][c] + 4 * p[2][c] - p[3][c]) * t * t + (3 * p[1][c] - p[0][c] - 3 * p[2][c] + p[3][c]) * t * t * t);
        const x = q(0), z = q(1);
        stamp(px, pz, x, z, 0.5);
        px = x; pz = z;
      }
    }
  }
  return (trackMap = { data, size: TRACK_N, half: TRACK_HALF, reach: TRACK_REACH });
}

/** Metres to the nearest track, at most 16. */
export function trackDistance(x, z) {
  const m = trackDistanceMap(), i = Math.floor((x + m.half) * m.size / (2 * m.half)), j = Math.floor((z + m.half) * m.size / (2 * m.half));
  return i < 0 || j < 0 || i >= m.size || j >= m.size ? m.reach : m.data[j * m.size + i] / 255 * m.reach;
}

/** 0..1 strength of breaking water next to cliffs, sea stacks, the sea gate and the pillars. */
export function whiteWaterAt(x, z) {
  let near = Math.min(x - gorgeWestX(z), gorgeEastX(z) - x);
  if (near < -1.5) return 0;
  near = Math.max(0, near) + 0.6;
  for (const s of SEA_STACKS) near = Math.min(near, len2(x - s[0], z - s[1]) - s[2]);
  for (const [cx, hx, hz] of GATE_BLOCKS) {
    near = Math.min(near, len2(Math.max(0, Math.abs(x - cx) - hx), Math.max(0, Math.abs(z + 118) - hz)));
  }
  for (const p of PILLARS) near = Math.min(near, len2(x - p[0], z - p[1]) - 3.4);
  return 1 - ss(0.4, 6.5, near);
}

/** 1 on open water and its shore, 0 on the high flat rock where only tide pools remain at low water. */
export function openWaterAt(x, z) {
  if (x < gorgeWestX(z) - 6 || x > gorgeEastX(z) + 6 || z < -190 || z > 190) return 1;
  const ch = channelAt(z);
  return 1 - ss(3, 11, Math.abs(x - ch.x) - ch.half);
}
