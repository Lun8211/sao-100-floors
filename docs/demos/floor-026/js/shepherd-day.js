// Halden's day by the floor's own clock, as numbers only; shepherd.js makes him walk it.
// Morning: out of Longfold behind the flock and round by the north. Burr won't set foot on the east slope,
// so where it begins the two of them turn off and walk round to the stone at the edge of the branches.
// Afternoon: he sits there and watches. Sunset: down the south path, then home behind the flock. Night: asleep.
import { southPath, clamp, mix } from './land.js';
import { EAST_SLOPE } from './map.js';

const { hypot, atan2, sin, cos, min, max, ceil, PI } = Math;
const BEHIND = 47, PACE = 1.15; // metres behind the lead goat, and metres a second on his own
const TURNS_OFF = 33.1, WAITS = .45, JOINS_FLOCK = 78, HOME = 97.1; // minutes
export const BRANCHES = 66; // he never comes closer to the trunk than this; the branches reach 60 m
const slope = { x: EAST_SLOPE.at[0], z: -EAST_SLOPE.at[1], r: EAST_SLOPE.radius };
/** Metres outside the east slope. Below 0 is on it. */
export const offSlope = (x, z) => hypot(x - slope.x, z - slope.z) - slope.r;
/** Which way it lies from here: a step of one metre. */
export const toSlope = (x, z) => { const d = hypot(slope.x - x, slope.z - z) || 1; return { x: (slope.x - x) / d, z: (slope.z - z) / d }; };
/** How far from the trunk he may be on this side of the hill, in the direction a (from south toward east). */
export function reach(a, most) { let r = most; while (r > BRANCHES + 6 && offSlope(r * sin(a), r * cos(a)) < 6) r -= 2; return r; }

/** A line to walk along: smooth, clear of stones and bushes, and never under the branches or on the east slope. */
export function createLine(points, solid = []) {
  const line = [points[0].slice()]; for (let i = 1; i < points.length; i++) { const [a, b] = [points[i - 1], points[i]], n = ceil(hypot(b[0] - a[0], b[1] - a[1]) / 3); for (let k = 1; k <= n; k++) line.push([mix(a[0], b[0], k / n), mix(a[1], b[1], k / n)]); }
  const near = solid.filter(s => !s.kind && line.some(p => hypot(s.x - p[0], s.z - p[1]) < s.r + 9)), out = (p, x, z, r) => { const dx = p[0] - x, dz = p[1] - z, d = hypot(dx, dz) || .01; if (d < r) { p[0] = x + dx / d * r; p[1] = z + dz / d * r; } };
  for (let k = 0; k < 50; k++) for (let i = 1; i < line.length - 1; i++) { const p = line[i], a = line[i - 1], b = line[i + 1]; for (const j of [0, 1]) p[j] += ((a[j] + b[j]) / 2 - p[j]) * .4; out(p, slope.x, slope.z, slope.r + 5); out(p, 0, 0, BRANCHES + 2); for (const s of near) out(p, s.x, s.z, s.r + .95); }
  const long = [0]; for (let i = 1; i < line.length; i++) long.push(long[i - 1] + hypot(line[i][0] - line[i - 1][0], line[i][1] - line[i - 1][1]));
  return {
    line, length: long.at(-1), end: { x: line.at(-1)[0], z: line.at(-1)[1] },
    at(s) { s = clamp(s, 0, long.at(-1)); let i = 1; while (i < line.length - 1 && long[i] < s) i++; const a = line[i - 1], b = line[i], l = long[i] - long[i - 1] || 1, t = (s - long[i - 1]) / l; return { x: mix(a[0], b[0], t), z: mix(a[1], b[1], t), tx: (b[0] - a[0]) / l, tz: (b[1] - a[1]) / l }; },
    /** How far along the line the point nearest to (x, z) is. */
    nearest(x, z) { let best = Infinity, s = 0; for (let i = 1; i < line.length; i++) { const [a, b] = [line[i - 1], line[i]], dx = b[0] - a[0], dz = b[1] - a[1], t = clamp(((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1)), d = hypot(x - a[0] - dx * t, z - a[1] - dz * t); if (d < best) { best = d; s = mix(long[i - 1], long[i], t); } } return s; },
  };
}
/** A way from one place to another, round the tree if it stands between them. */
export function wayRound(from, to, solid) {
  const straight = k => [mix(from.x, to.x, k), mix(from.z, to.z, k)]; let clear = true; for (let k = 0; k <= 1; k += .04) { const [x, z] = straight(k); if (hypot(x, z) < BRANCHES + 1 || offSlope(x, z) < 2) clear = false; }
  if (clear) return createLine([[from.x, from.z], [to.x, to.z]], solid);
  const a = atan2(from.x, from.z), turn = atan2(sin(atan2(to.x, to.z) - a), cos(atan2(to.x, to.z) - a)), r0 = hypot(from.x, from.z), r1 = hypot(to.x, to.z), n = max(2, ceil(Math.abs(turn) / .16)), points = [[from.x, from.z]];
  for (let i = 1; i < n; i++) { const t = i / n, b = a + turn * t, r = reach(b, max(BRANCHES + 5, min(mix(r0, r1, t), 150))); points.push([r * sin(b), r * cos(b)]); }
  return createLine([...points, [to.x, to.z]], solid);
}

export function createPlan({ route, solid, stone }) {
  const place = (minute, behind = BEHIND, aside = 2.2) => { const h = route.head(minute), p = route.at(max(0, h.s - behind)); return { x: p.x - p.tz * aside, z: p.z + p.tx * aside, tx: p.tx, tz: p.tz, speed: h.speed }; };
  const f = stone.facing, front = { x: stone.x + sin(f) * .53, z: stone.z + cos(f) * .53, facing: f }, turn = place(TURNS_OFF), onto = [stone.x + sin(f) * 3, stone.z + cos(f) * 3];
  const toStone = createLine([[turn.x, turn.z], [150, -275], [105, -195], [80, -110], [74, -40], [74, 15], [63, 40], onto, [front.x, front.z]], solid);
  const down = createLine([[front.x, front.z], onto, [44, 68], [30, 80], [14, 92], ...southPath.filter(p => p[1] > 104 && p[1] < 560).reverse()], solid);
  const sets = TURNS_OFF + WAITS, sits = sets + toStone.length / PACE / 60, rises = JOINS_FLOCK - down.length / PACE / 60 - .08;
  return {
    front, turn, toStone, down, place, sits, rises, PACE, times: { TURNS_OFF, sets, sits, rises, JOINS_FLOCK, HOME },
    /** What he should be doing at this minute, and where. how: flock, stand, line, sit or home. */
    at(minute) {
      if (minute < 1 || minute >= HOME) return { how: 'home' };
      if (minute < TURNS_OFF || minute >= JOINS_FLOCK) return { how: 'flock', ...place(minute) };
      if (minute < sets) return { how: 'stand', ...turn, facing: atan2(turn.tx, turn.tz) };
      if (minute < sits) { const s = (minute - sets) * 60 * PACE; return { how: 'line', line: toStone, s, ...toStone.at(s) }; }
      if (minute < rises) return { how: 'sit', ...front };
      const s = max(0, minute - rises - .05) * 60 * PACE; return { how: 'line', line: down, s, ...down.at(s) };
    },
  };
}
