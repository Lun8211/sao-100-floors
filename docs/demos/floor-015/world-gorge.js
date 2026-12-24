/**
 * SAO 100 Floors — Floor 015 gorge layout (pure math, no three.js import).
 *
 * One source of truth for the salt fjord: cliff edge curves, tidal channel, causeway, decks and
 * stairs. The game uses it for terrain, collision and water depth; the Blender build samples the
 * very same functions (see scene_layout.json), so the cliff meshes always match what players walk on.
 *
 * Axes: +X east, -Z north, +Y up, 1 unit = 1 m.
 */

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
    const res = await fetch(new URL(`./models/scene/${file}`, import.meta.url));
    if (!res.ok) return null;
    const raw = new Uint8Array(await new Response(res.body.pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer());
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
 * True where drawn geometry (rock bulges, posts, rails, piles, props) fills the space a standing body
 * needs. Two bit planes on a 0.25 m grid: 0 = ground, 1 = walkers on a deck. Measured from the models,
 * already widened by a shoulder width.
 */
export function maskedSolid(plane, x, z) {
  if (!solidMask) return false;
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

/** > 0 inside the band that the cliff and seabed meshes cover (used to sink the disc terrain below them). */
export const GORGE_MESH_Z = [-332, 332];
export const CLIFF_CAP_DEPTH = 9;

/* ----------------------------------------------------------------------------
 * DECKS: boardwalks, trestle, jetties, ferry platforms
 * -------------------------------------------------------------------------- */

/**
 * The two great cliff stairs. Each falls from (ax, az) along (bx, bz) in two flights with a level stone landing
 * between them: `upper` / `flat` / `lower` are plan lengths in metres, `landingY` the height of the landing.
 * The boardwalks leave through a quay on the side of that landing, never from the sloping treads.
 */
function cliffStair(id, ax, az, dx, dz, startY, landingY, endY, upper, flat, lower, foot = 0) {
  const k = Math.hypot(dx, dz), run = upper + flat + lower;
  return {
    id, ax, az, bx: ax + (dx / k) * run, bz: az + (dz / k) * run, startY, endY, landingY, halfW: 3.8, run, foot,
    t0: upper / run, t1: (upper + flat) / run
  };
}
export const CLIFF_STAIRS = [
  cliffStair('ramp_west', -66, -34, 34, 10, 32.0, 16.6, 0.35, 16.2, 4.8, 17.1),
  cliffStair('ramp_east', 58, 32, -26, 10, 28.0, 15.6, 0.35, 12.5, 4.7, 15.4, 2.6) // ends on a stone apron at the water's edge
];
/** Tread height at the fraction `t` of a cliff stair. */
export function stairY(r, t) {
  if (t <= r.t0) return mix(r.startY, r.landingY, t / r.t0);
  if (t >= r.t1) return mix(r.landingY, r.endY, Math.min(1, (t - r.t1) / (1 - r.t1)));
  return r.landingY;
}
/** Tread height at (x, z), or NaN beside the stairs. */
export function cliffStairHeight(x, z) {
  for (const r of CLIFF_STAIRS) {
    const dx = r.bx - r.ax, dz = r.bz - r.az;
    const t = ((x - r.ax) * dx + (z - r.az) * dz) / (r.run * r.run);
    if (t < 0 || t > 1 + r.foot / r.run) continue;
    if (Math.abs((x - r.ax) * dz - (z - r.az) * dx) <= r.halfW * r.run) return stairY(r, t);
  }
  return NaN;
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
  // Stone quays from the landings of the cliff stairs to the boardwalks (part of the stair models).
  { id: 'west_stair_quay', kind: 'stone', half: 1.5, pts: [[-46.31, 16.6, -31.2], [-47.91, 16.6, -34.2]] },
  { id: 'east_stair_quay', kind: 'stone', half: 1.5, pts: [[42.07, 15.6, 35.05], [43.41, 15.6, 31.93]] },
  { id: 'west_landing', kind: 'plank', half: 1.3, rails: 0, pts: [[-37.0, 5.3, -101.5], [-36.4, 5.02, -103.9]] },
  { id: 'west_house_steps', kind: 'plank', half: 1.0, rails: 0, pts: [[-35.9, 5.18, -102.0], [-30.2, 0.75, -98.5]] },
  { id: 'north_jetty_ramp', kind: 'plank', half: 1.3, pts: [[-18.6, 1.5, -99.6], [-15.4, 0.5, -98.4]] },
  // Slipway out of the channel to the foot of the east stairs (it starts on the stone apron).
  { id: 'east_slipway', kind: 'plank', half: 1.6, rails: 0, pts: [[25.7, 0.36, 44.42], [19.3, -1.12, 46.88]] },
  { id: 'east_landing', kind: 'plank', half: 1.3, rails: 0, pts: [[39.8, 5.3, -10.4], [39.5, 5.05, -12.2]] },
  { id: 'east_house_steps', kind: 'plank', half: 1.0, rails: 0, pts: [[38.6, 5.12, -11.6], [34.8, 1.5, -6.6]] },
  { id: 'east_jetty_ramp', kind: 'plank', half: 1.3, rails: 1, pts: [[34.4, 1.5, -5.0], [37.6, 0.44, -5.9]] },
  { id: 'west_jetty_ramp', kind: 'plank', half: 1.3, pts: [[-11.4, 1.5, -14.5], [-14.6, 0.52, -15.4]] },
  { id: 'fore_jetty_steps', kind: 'plank', half: 1.3, pts: [[-32.9, 3.0, 53.4], [-37.9, 0.24, 56.0]] },
  { id: 'fore_jetty_ramp', kind: 'plank', half: 1.3, pts: [[-14.6, 2.1, 43.6], [-10.6, 0.54, 41.5]] },
  { id: 'fen_steps', kind: 'plank', half: 1.4, pts: [[-46.0, 3.96, 104.0], [-40.6, 1.66, 104.0]] }, // salt flat -> brine-mist fen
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
  [[-136, 0], [-135, 10], [-143, 17], [-150, 14], [-158, 7], [-174, 1]], // Brinehold -> West Bazaar
  [[-221, -6], [-233, -8], [-246, -3], [-262, 3], [-273, 5], [-286, -5], [-301, -23], [-319, -33], [-345, -37], [-372, -40]], // West Bazaar -> rim
  [[-199, -25], [-189, -28], [-182, -41], [-159, -65]], // West Bazaar -> upper pasture
  [[-159, -65], [-166, -72], [-171, -85], [-171, -111]], // upper pasture -> Timber Ridge
  [[-203, 27], [-198, 39], [-193, 47], [-190, 60], [-187, 76], [-192, 92], [-196, 108], [-198, 124], [-189, 143]], // West Bazaar -> Reef Cove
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
