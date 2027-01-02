/**
 * The way on foot from one spot to another over the ground of walk-ground.js, for the small map that shows it (mini-map.js). ai_assisted: true
 * No DOM and no three.js. Units: metres.
 */
const SIDE = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, 1.415], [1, -1, 1.415], [-1, 1, 1.415], [-1, -1, 1.415]];
const TIGHT = 7;             // a cell beside a wall costs so many times more: people walk in the middle
const MARGIN = 60;           // metres round both ends that are searched
const EAGER = 1.2;           // above 1 it looks toward the goal first: much faster, and hardly longer

/** Points { x, y, z } every cell or so, or null if one cannot even start. `reach`: near enough to the goal; `most`: cells looked at before it gives up.
 * Where no way leads to the goal (a raised drawbridge) it ends as near as one can get. */
export function findPath(...asked) { const search = searchPath(...asked); for (;;) { const { done, value } = search.next(); if (done) return value; } }
/** The same in slices, so that a long way does not stop the picture: call next() until it is done. */
export function* searchPath(ground, from, to, { reach = 1.2, most = 150000 } = {}) {
  const { x0, z0, nx, nz, cell, floor } = ground.grid; const { closed } = ground;
  const column = (v, v0, n) => Math.min(n - 1, Math.max(0, Math.floor((v - v0) / cell)));
  const i0 = column(Math.min(from.x, to.x) - MARGIN, x0, nx); const i1 = column(Math.max(from.x, to.x) + MARGIN, x0, nx); const j0 = column(Math.min(from.z, to.z) - MARGIN, z0, nz); const j1 = column(Math.max(from.z, to.z) + MARGIN, z0, nz);
  const w = i1 - i0 + 1; const size = w * (j1 - j0 + 1); const cost = new Float32Array(size).fill(Infinity); const came = new Int32Array(size).fill(-1); const done = new Uint8Array(size);
  const si = column(from.x, x0, nx); const sj = column(from.z, z0, nz); const gi = (to.x - x0) / cell - 0.5; const gj = (to.z - z0) / cell - 0.5; const near = reach / cell;
  const gridAt = (i, j) => j * nx + i; const here = (i, j) => (j - j0) * w + i - i0;
  const left = (i, j) => { const a = Math.abs(i - gi); const b = Math.abs(j - gj); return (Math.max(a, b) + 0.415 * Math.min(a, b)) * EAGER; };
  // a heap of [value, cell]
  const value = []; const item = [];
  const push = (v, c) => { let k = value.length; value.push(v); item.push(c); while (k) { const up = (k - 1) >> 1; if (value[up] <= v) break; value[k] = value[up]; item[k] = item[up]; k = up; } value[k] = v; item[k] = c; };
  const pop = () => {
    const first = item[0]; const v = value.pop(); const c = item.pop(); const n = value.length; if (!n) return first;
    let k = 0; for (;;) { let kid = 2 * k + 1; if (kid >= n) break; if (kid + 1 < n && value[kid + 1] < value[kid]) kid += 1; if (value[kid] >= v) break; value[k] = value[kid]; item[k] = item[kid]; k = kid; }
    value[k] = v; item[k] = c; return first;
  };
  const inside = (i, j) => i >= i0 && i <= i1 && j >= j0 && j <= j1;
  const tight = (i, j, y) => { for (const [di, dj] of SIDE) if (!inside(i + di, j + dj) || closed(gridAt(i + di, j + dj), y)) return true; return false; };
  // whoever stands close to a wall may be over a closed cell: start from the nearest open one
  let start = null; for (let r = 0; r < 4 && !start; r++) for (let dj = -r; dj <= r && !start; dj++) for (let di = -r; di <= r; di++) if (inside(si + di, sj + dj) && !closed(gridAt(si + di, sj + dj), from.y)) { start = [si + di, sj + dj]; break; }
  if (!start) return null;
  cost[here(...start)] = 0; push(left(...start), here(...start)); let end = -1; let looked = 0; let best = start && here(...start); let least = left(...start);
  while (value.length && looked < most) {
    const c = pop(); if (done[c]) continue; done[c] = 1; looked += 1; if (looked % 1500 === 0) yield;
    const i = (c % w) + i0; const j = Math.floor(c / w) + j0; const y = floor[gridAt(i, j)] / 100;
    if (Math.hypot(i - gi, j - gj) < near && Math.abs(y - (to.y ?? y)) < 1.6) { end = c; break; }
    if (left(i, j) < least) { least = left(i, j); best = c; }
    for (const [di, dj, far] of SIDE) {
      const a = i + di; const b = j + dj; if (!inside(a, b)) continue; const d = here(a, b); if (done[d] || closed(gridAt(a, b), y)) continue;
      if (di && dj && (closed(gridAt(a, j), y) || closed(gridAt(i, b), y))) continue;   // not round the corner of a wall
      const sum = cost[c] + far * (tight(a, b, floor[gridAt(a, b)] / 100) ? TIGHT : 1); if (sum >= cost[d]) continue;
      cost[d] = sum; came[d] = c; push(sum + left(a, b), d);
    }
  }
  if (end < 0) end = best;
  const way = []; for (let c = end; c >= 0; c = came[c]) { const i = (c % w) + i0; const j = Math.floor(c / w) + j0; way.unshift({ x: x0 + (i + 0.5) * cell, y: floor[gridAt(i, j)] / 100, z: z0 + (j + 0.5) * cell }); }
  return way;
}

/** The first `long` metres of a way as points `step` apart, its corners rounded; `whole`: does it end at the goal? */
export function smoothPath(way, long = 45, step = 0.5) {
  const soft = way.map((p, i) => { const n = Math.min(4, i, way.length - 1 - i); let x = 0; let y = 0; let z = 0; for (let k = i - n; k <= i + n; k++) { x += way[k].x; y += way[k].y; z += way[k].z; } const m = 2 * n + 1; return { x: x / m, y: Math.max(y / m, p.y), z: z / m }; });
  const points = [soft[0]]; let run = 0; let gone = 0;
  for (let i = 1; i < soft.length; i++) {
    const a = soft[i - 1]; const b = soft[i]; const d = Math.hypot(b.x - a.x, b.z - a.z); if (d < 1e-6) continue;
    for (let t = step - run; t <= d; t += step) { const k = t / d; points.push({ x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k, z: a.z + (b.z - a.z) * k }); }
    run = (run + d) % step; gone += d; if (gone >= long) return { points, whole: false };
  }
  return { points, whole: true };
}
