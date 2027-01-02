// The shape of the land. Pure numbers, no drawing.
import { FLOOR_RADIUS, HILLTOP, PLACES, SOUTH_PATH, NORTH_PATH, FLOCK_TRAIL } from './map.js';

const { floor, hypot, min, max, sin, cos, sqrt, PI } = Math;
export const clamp = (v, a = 0, b = 1) => min(b, max(a, v));
export const mix = (a, b, t) => a + (b - a) * t;
export const smooth = (v, a, b) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };

export function hash(i, j) {
  let h = (Math.imul(i, 374761393) + Math.imul(j, 668265263)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
export function randomFrom(seed) {
  let n = 0;
  return () => hash(seed, n++);
}
// Smooth rolling noise, about -1 to 1.
export function roll(x, y) {
  const i = floor(x), j = floor(y), u = x - i, v = y - j;
  const corner = (a, b) => { const t = hash(i + a, j + b) * 2 * PI; return cos(t) * (u - a) + sin(t) * (v - b); };
  const s = u * u * u * (u * (u * 6 - 15) + 10), t = v * v * v * (v * (v * 6 - 15) + 10);
  return 1.5 * mix(mix(corner(0, 0), corner(1, 0), s), mix(corner(0, 1), corner(1, 1), s), t);
}

// Low rises that keep each village out of sight until you reach the top.
// Share of the way from the tree, half length, half width, height of the crest.
function rise(place, share, long, wide, high) {
  const [e, n] = PLACES[place].at, d = hypot(e, n);
  return { x: e * share, z: -n * share, along: [n / d, e / d], long, wide, high };
}
const RISES = [
  rise('longfold', .38, 560, 175, 63), rise('eastfallow', .38, 560, 175, 63), rise('beamwright', .60, 300, 165, 34),
];
const FLATS = Object.values(PLACES).filter(p => p !== PLACES.northRidge).map(p => ({ x: p.at[0], z: -p.at[1], r: p.radius, y: p.level, paved: p === PLACES.bellwether })); // paved: a level square in the middle

export function shape(x, z) {
  const r = hypot(x, z);
  // The great hill: level under the crown, steepest just below it so the view opens at once,
  // then easing out toward the town.
  const t = clamp((r - 44) / 960), eased = t * t * 1.035 / (t + .035);
  let h = HILLTOP * (1 - min(1, eased)) ** 2.05;
  // The top itself falls away a little from the trunk. Without this, someone sitting there sees
  // only grass: the edge of the hilltop hides the town.
  h -= 5.4 * smooth(r, 7, 54) * (1 - smooth(r, 84, 210));
  const away = smooth(r, 95, 420), plain = smooth(r, 620, 1250);
  h += away * (6.5 * roll(x / 290 + 4.2, z / 290 - 1.7) + 2.4 * roll(x / 118 - 8, z / 118 + 3));
  h += smooth(r, 40, 160) * (.55 * roll(x / 41, z / 41 + 9) + .1 * roll(x / 14 + 5, z / 14));
  // Farther out the land tilts up toward you on three sides, so villages and fields lie open to
  // the hilltop. To the south it keeps falling, past Beamwright and the tower.
  const north = -z / max(r, 1), bowl = smooth(r, 1500, 3100);
  h += plain * (12 + 40 * bowl * smooth(north, -.75, -.1) - 20 * smooth(r, 1100, 2000) * smooth(-north, .55, .9) + 17 * roll(x / 690 + 1.3, z / 690 + 7.1) + 8 * roll(x / 260, z / 260 - 4));
  for (const { x: cx, z: cz, along, long, wide, high } of RISES) {
    const dx = x - cx, dz = z - cz, a = dx * along[0] + dz * along[1], b = dx * along[1] - dz * along[0];
    const crest = high + 3.5 * roll(x / 150 + 6, z / 150 - 2);
    if (crest > h) h = mix(h, crest, Math.exp(-((a / long) ** 2) - (b / wide) ** 2));
  }
  for (const p of FLATS) {
    const d = hypot(x - p.x, z - p.z);
    if (d < p.r * 2.6 + 60) h = mix(p.y + .5 * roll(x / 40, z / 40) * (p.paved ? smooth(d, 12, 40) : 1), h, smooth(d, p.r * .95, p.r * 2.6 + 60));
  }
  // Bare rock along the northern rim.
  const [ne, nn] = PLACES.northRidge.at, dn = hypot((x - ne) / 520, (z + nn) / 170);
  if (dn < 1.6) h = mix(h, 40 + 16 * Math.abs(roll(x / 70, z / 70)) + 7 * roll(x / 23, z / 23), 1 - smooth(dn, .4, 1.6));
  return h;
}

// Curves through the map's points. A footpath wanders a little between them.
export function curve(points, { loop = false, step = 6, wander = 0 } = {}) {
  const n = points.length, out = [], at = i => points[loop ? (i + n) % n : clamp(i, 0, n - 1)];
  for (let i = 0; i < (loop ? n : n - 1); i++) {
    const [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)], count = max(1, floor(hypot(c[0] - b[0], c[1] - b[1]) / step));
    for (let k = 0; k < count; k++) {
      const t = k / count, f = j => .5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t * t + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t ** 3);
      const e = f(0), north = f(1), s = wander * sin(PI * t);
      out.push([e + s * (sin(north / 71) + .35 * sin(north / 29 + 2)), -north]);
    }
  }
  const last = at(loop ? 0 : n - 1);
  out.push([last[0], -last[1]]);
  return out; // [x, z]
}
export const southPath = curve(SOUTH_PATH, { wander: 7 });
export const northPath = curve(NORTH_PATH, { wander: 7 });
export const flockTrail = curve(FLOCK_TRAIL, { loop: true });

// The part you walk on is measured once on a grid. Feet, grass and ground all read this grid,
// so nothing floats or sinks.
export const CELL = 2.5;
export const NEAR = { left: -700, right: 700, front: -700, back: 1200 }; // x from left to right, z from north to south
const columns = (NEAR.right - NEAR.left) / CELL + 1, rows = (NEAR.back - NEAR.front) / CELL + 1;
export const grid = { columns, rows, height: new Float32Array(columns * rows), hollow: new Float32Array(columns * rows) };
export function measureLand() {
  const { height, hollow } = grid;
  for (let j = 0, k = 0; j < rows; j++) for (let i = 0; i < columns; i++, k++) height[k] = shape(NEAR.left + i * CELL, NEAR.front + j * CELL);
  // Positive in dips, negative on crests.
  const w = 8;
  for (let j = 0, k = 0; j < rows; j++) for (let i = 0; i < columns; i++, k++) {
    const h = (a, b) => height[clamp(j + b, 0, rows - 1) * columns + clamp(i + a, 0, columns - 1)];
    hollow[k] = clamp((h(-w, 0) + h(w, 0) + h(0, -w) + h(0, w) - 4 * height[k]) / 5, -1, 1);
  }
}
// Where the turf has sagged or fallen in (hollows.js). Each one says how high the ground is there now.
export const pits = [];
// Steps and floors you can walk up on (town.js): { x, z, reach, under(d, dx, dz) }: how far above the land you
// stand there, d metres from the middle.
export const raised = [];
export function groundAt(x, z) {
  const h = landAt(x, z);
  if (z > 860) for (const s of raised) { const dx = x - s.x, dz = z - s.z, d = hypot(dx, dz); if (d < s.reach) { const up = s.under(d, dx, dz); if (up > 0) return h + up; } }
  for (const p of pits) { const dx = x - p.x, dz = z - p.z, d = dx * dx + dz * dz; if (d < p.far) return p.under(x, z, h, sqrt(d), Math.atan2(dz, dx)); }
  return h;
}
/** The land as it was before anything fell in. */
export function landAt(x, z) {
  const u = (x - NEAR.left) / CELL, v = (z - NEAR.front) / CELL, i = floor(u), j = floor(v);
  if (i < 0 || j < 0 || i >= columns - 1 || j >= rows - 1) return shape(x, z);
  const f = u - i, g = v - j, k = j * columns + i, H = grid.height, b = H[k + 1], c = H[k + columns];
  if (f + g <= 1) return H[k] + (b - H[k]) * f + (c - H[k]) * g;
  const d = H[k + columns + 1];
  return d + (c - d) * (1 - f) + (b - d) * (1 - g);
}
export const inFloor = (x, z) => x * x + z * z < FLOOR_RADIUS * FLOOR_RADIUS;
export function distanceTo(line, x, z) {
  let best = Infinity;
  for (let i = 1; i < line.length; i++) {
    const [ax, az] = line[i - 1], [bx, bz] = line[i], dx = bx - ax, dz = bz - az;
    const t = clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1));
    best = min(best, hypot(x - ax - dx * t, z - az - dz * t));
  }
  return best;
}
