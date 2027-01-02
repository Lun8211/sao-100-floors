// Where the flock should be at each minute of this floor's day. Morning: out of Longfold along the
// worn trail. Afternoon: from one patch of grass to the next, round the east side of the hill.
// Sunset: home by the southern half of the trail. Night: asleep in the fold.
import { flockTrail, clamp, mix, smooth, hash } from './land.js';

const { hypot, sin, cos, sqrt, min, max, abs } = Math;
const FOLD = [-1960, 360]; // the sheepfold, [x, z]
// Patches of grass: [x, z], how far they spread, and the minute they move on.
const PATCHES = [
  { at: [300, -205], spread: 30, until: 39 }, { at: [235, -60], spread: 30, until: 47 }, { at: [120, -4], spread: 29, until: 53.5 },
  { at: [18, 31], spread: 17, until: 66 }, // up on the hilltop, where you can see them from the seat
  { at: [300, 215], spread: 27, until: 72 },
];
export const LEAVES_FOLD = 1, SHEEP = 40, GOATS = 6;

function join() { // one long line for the whole day, measured in metres
  const nearest = p => flockTrail.reduce((best, q, i) => hypot(q[0] - p[0], q[1] - p[1]) < hypot(flockTrail[best][0] - p[0], flockTrail[best][1] - p[1]) ? i : best, 0);
  const first = nearest(PATCHES[0].at), last = nearest([PATCHES.at(-1).at[0] - 20, PATCHES.at(-1).at[1] + 60]), knots = [flockTrail[first - 8], ...PATCHES.map(p => p.at), flockTrail[last + 8]];
  const middle = []; // a smooth line through the patches
  for (let i = 0; i < knots.length - 1; i++) {
    const at = k => knots[clamp(k, 0, knots.length - 1)], [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)], n = Math.ceil(hypot(c[0] - b[0], c[1] - b[1]) / 5);
    for (let k = 0; k < n; k++) { const t = k / n; middle.push([0, 1].map(j => .5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t * t + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t ** 3))); }
  }
  const line = [FOLD, ...flockTrail.slice(0, first - 8), ...middle, ...flockTrail.slice(last + 8), FOLD], long = [0];
  for (let i = 1; i < line.length; i++) long.push(long[i - 1] + hypot(line[i][0] - line[i - 1][0], line[i][1] - line[i - 1][1]));
  return { line, long, end: long.at(-1) };
}

export function createRoute({ open }) {
  const { line, long, end } = join();
  function at(s) { // a point on the line and the way it runs there
    s = clamp(s, 0, end - .01); let lo = 0, hi = line.length - 1; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (long[m] <= s) lo = m; else hi = m; }
    const a = line[lo], b = line[hi], l = long[hi] - long[lo] || 1, t = (s - long[lo]) / l, c = line[min(hi + 1, line.length - 1)], z = line[max(lo - 1, 0)], X = mix(b[0] - z[0], c[0] - a[0], t), Z = mix(b[1] - z[1], c[1] - a[1], t), m = hypot(X, Z) || 1;
    return { x: mix(a[0], b[0], t), z: mix(a[1], b[1], t), tx: X / m, tz: Z / m };
  }
  const nearestTo = p => { let best = 0; for (let i = 1; i < line.length; i++) if (hypot(line[i][0] - p[0], line[i][1] - p[1]) < hypot(line[best][0] - p[0], line[best][1] - p[1])) best = i; return long[best]; };
  const stops = [{ s: 0, spread: 9 }, ...PATCHES.map(p => ({ ...p, s: nearestTo(p.at) })), { s: end, spread: 9 }];

  // Each journey knows how long every stretch takes. Going home they hurry a little once they are far off.
  const legs = stops.slice(1).map((to, k) => {
    const from = stops[k], start = k ? from.until : LEAVES_FOLD, n = max(2, Math.ceil((to.s - from.s) / 10)), times = [0], speed = t => k === 0 ? 1.4 : k === stops.length - 2 ? mix(1.5, 2.3, smooth(t, .35, .6)) : 1.15;
    for (let i = 1; i <= n; i++) times.push(times[i - 1] + (to.s - from.s) / n / speed((i - .5) / n) / 60);
    return { k, from, to, start, times, n, end: start + times[n], speed };
  });
  /** The head of the flock: how far along it is, and whether it is on the move. */
  function head(minute) {
    for (const leg of legs) {
      if (minute < leg.start) return { s: leg.from.s, moving: false, stop: leg.k, since: 0, left: leg.to.s - leg.from.s, leg, speed: 0, leaves: leg.start - minute };
      if (minute < leg.end) { const m = minute - leg.start; let i = 0; while (i < leg.n - 1 && leg.times[i + 1] < m) i++; const t = (i + (m - leg.times[i]) / (leg.times[i + 1] - leg.times[i])) / leg.n, s = mix(leg.from.s, leg.to.s, t); return { s, moving: true, stop: leg.k, since: s - leg.from.s, left: leg.to.s - s, leg, speed: leg.speed(t), leaves: 0 }; }
    }
    return { s: end, moving: false, stop: stops.length - 1, since: 0, left: 0, leg: null, speed: 0, leaves: 999 };
  }

  // Everyone's place: behind the leader while walking, and scattered while grazing.
  // Both are [metres behind the head, metres to the side].
  const random = (i, k) => hash(i * 31 + 7, k * 17 + 3), all = SHEEP + GOATS;
  const walking = Array.from({ length: all }, (_, i) => {
    if (i === 0) return [0, 0]; if (i < GOATS) return [2.6 + (i - 1) * 1.7, (i % 2 ? 1 : -1) * (.8 + 1.1 * random(i, 1))];
    const n = i - GOATS, row = Math.floor(n / 4), col = n % 4; return [12.5 + row * 3.1 + 1.5 * (random(i, 2) - .5), (col - 1.5) * 1.75 + .8 * (random(i, 3) - .5) + (row % 2 ? .5 : -.5)];
  });
  const resting = stops.map(({ s, spread }, k) => walking.map((_, i) => {
    if (i === 0 && spread > 10) return [-spread * .82, 0];
    const n = i < GOATS ? i * 7.3 : i - GOATS + .5, r = spread * sqrt(n / all) * (.92 + .16 * random(i, 4 + k)), turn = i * 2.39996 + k * 1.9; let a = -r * cos(turn), c = r * sin(turn);
    for (let j = 0; j < 30; j++) { const p = at(s - a), x = p.x - p.tz * c, z = p.z + p.tx * c; if (open(x, z)) break; a += 1.3 * cos(j * 2.4) * (1 + j * .12); c += 1.3 * sin(j * 2.4) * (1 + j * .12); }
    return [a, c];
  }));
  const spots = { x: 0, z: 0, tx: 0, tz: 1 };
  /** The place animal i should be, given head(minute). Written into `out`. */
  function place(i, h, out = spots) {
    const [as, cs] = walking[i], [a0, c0] = resting[h.stop][i]; let a = a0, c = c0;
    if (h.moving) { // fall in behind the leader, and spread out again on arrival
      const [a1, c1] = resting[h.stop + 1][i], w0 = smooth(h.since, 0, 25 + 1.8 * abs(as - a0)), w1 = smooth(h.left, 0, 25 + 1.8 * abs(as - a1));
      a = mix(a1, mix(a0, as, w0), w1); c = mix(c1, mix(c0, cs, w0), w1);
    }
    const p = at(h.s - a); out.x = p.x - p.tz * c; out.z = p.z + p.tx * c; out.tx = p.tx; out.tz = p.tz; return out;
  }
  return { at, head, place, stops, legs, length: end };
}
