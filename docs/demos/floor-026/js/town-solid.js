// What stops you in the town: houses, low walls, posts. Straight sides and corners, so you slide along a
// wall instead of bumping round it. It also keeps the camera out of houses and from under their roofs.
import { HOUSES, INN, WALLS, FORMS, GATE, LAMPS, BENCH, SEWING_BENCH, PORCH, DOOR, TOWN, footprint, onHouse } from './town-plan.js';
import { groundAt, clamp } from './land.js';

const { hypot, sin, cos, floor, min, max, abs } = Math;
export const THICK = .27, TALL = 1.02; // low walls: half their thickness where you would touch them, and their height
const CELL = 14;

export function createTownSolid() {
  const boxes = [], lines = [], posts = [], solids = [];
  const box = b => boxes.push({ ...b, c: cos(b.turn), s: sin(b.turn), r: hypot(b.w, b.d) });
  for (const h of [...HOUSES, INN]) {
    const y = groundAt(h.x, h.z), f = FORMS[h.form], k = h.size; footprint(h).forEach(b => box(b));
    // For the camera: the walls with the roof on them, a shape with five sides seen from the end, then the lean-to.
    const slope = f.roof / (f.d / 2), l = hypot(slope, 1);
    solids.push({ x: h.x, z: h.z, c: cos(h.turn), s: sin(h.turn), r: hypot(f.w / 2 + f.over, f.d / 2 + f.over) * k, faces: [
      [1, 0, 0, (f.w / 2 + .1) * k], [-1, 0, 0, (f.w / 2 + .1) * k], [0, 0, 1, (f.d / 2 + .1) * k], [0, 0, -1, (f.d / 2 + .1) * k],
      [0, 1 / l, slope / l, (y + (f.h + f.roof) * k) / l], [0, 1 / l, -slope / l, (y + (f.h + f.roof) * k) / l]] });
    { // the roof where it reaches out over the walls, closed underneath
      const e = f.d / 2 + f.over + (h.form > 1 ? .2 : 0), top = (y + (f.h + f.roof + .06) * k) / l; solids.push({ x: h.x, z: h.z, c: cos(h.turn), s: sin(h.turn), r: hypot(f.w / 2 + f.over + .2, e) * k, faces: [[1, 0, 0, (f.w / 2 + f.over + .2) * k], [-1, 0, 0, (f.w / 2 + f.over + .2) * k], [0, 1 / l, slope / l, top], [0, 1 / l, -slope / l, top], [0, -1, 0, -(y + (f.h + f.roof - slope * e - .14) * k)]] });
    }
    for (const b of footprint(h).slice(1)) solids.push(upright(b, y + b.high)); // the big chimney, the lean-to
    const p = PORCH[h.design]; if (!p) continue; // its posts and rails, and its roof for the camera
    const at = DOOR(h.form), a = at + (p.along ?? 0) - p.side + .12, b = at + (p.along ?? 0) + p.side - .12, z0 = f.d / 2, z1 = z0 + p.deep - .12, gap = p.floor ? .85 : .95;
    for (const u of [a, at - gap, at + gap, b]) { const [x, z] = onHouse(h, u, z1); posts.push({ x, z, r: .11 * k }); }
    if (p.floor) for (const [q, r] of [[[a, z1], [at - gap, z1]], [[at + gap, z1], [b, z1]], [[a, z0], [a, z1]], [[b, z0], [b, z1]]]) { const [ax, az] = onHouse(h, ...q), [bx, bz] = onHouse(h, ...r); lines.push({ ax, az, bx, bz, x: (ax + bx) / 2, z: (az + bz) / 2, thick: .06, r: hypot(bx - ax, bz - az) / 2 + .06 }); }
    const [x, z] = onHouse(h, (a + b) / 2, z0 + p.deep / 2 + .1), lean = p.floor ? .55 : .27, m = hypot(lean, 1), top = y + (p.floor ? 2.5 : 2.42) * k + lean * (p.deep / 2 + .1) * k; // how high it is above its middle, and how it slopes
    solids.push({ x, z, c: cos(h.turn), s: sin(h.turn), r: hypot(p.side, p.deep) * k, faces: [[1, 0, 0, (p.side + .3) * k], [-1, 0, 0, (p.side + .3) * k], [0, 0, 1, (p.deep / 2 + .35) * k], [0, 0, -1, p.deep / 2 * k], [0, 1 / m, lean / m, top / m], [0, -1 / m, -lean / m, -(top - .2 * k) / m]] });
  }
  function upright(b, top) { return { x: b.x, z: b.z, c: cos(b.turn), s: sin(b.turn), r: hypot(b.w, b.d), faces: [[1, 0, 0, b.w], [-1, 0, 0, b.w], [0, 0, 1, b.d], [0, 0, -1, b.d], [0, 1, 0, top]] }; }
  for (const w of WALLS) for (let i = 1; i < w.length; i++) {
    const [ax, az] = w[i - 1], [bx, bz] = w[i], x = (ax + bx) / 2, z = (az + bz) / 2, l = hypot(bx - ax, bz - az); lines.push({ ax, az, bx, bz, x, z, r: l / 2 + THICK });
    solids.push(upright({ x, z, turn: Math.atan2(-(bz - az), bx - ax), w: l / 2, d: THICK + .06 }, max(groundAt(ax, az), groundAt(bx, bz)) + TALL));
  }
  const base = groundAt(TOWN.x + 9, TOWN.z);
  for (const [x, z] of GATE.posts) { const b = { x: TOWN.x + x, z: TOWN.z + z, turn: 0, w: GATE.post[0] / 2 + .08, d: GATE.post[1] / 2 + .08 }; box(b); solids.push(upright(b, base + 9)); }
  box(BENCH); box(SEWING_BENCH); for (const p of LAMPS) posts.push({ ...p, r: .13 });

  // Everything is kept in squares of the map, so only what is close by is looked at.
  const cells = new Map(), key = (i, j) => i * 4096 + j;
  const put = (kind, o) => { for (let i = floor((o.x - o.r) / CELL); i <= floor((o.x + o.r) / CELL); i++) for (let j = floor((o.z - o.r) / CELL); j <= floor((o.z + o.r) / CELL); j++) { const k = key(i, j); if (!cells.has(k)) cells.set(k, { boxes: [], lines: [], posts: [] }); cells.get(k)[kind].push(o); } };
  for (const o of boxes) put('boxes', o); for (const o of lines) put('lines', o); for (const o of posts) put('posts', o);

  /** One push out of whatever a circle at (x, z) overlaps. Returns how deep it was. */
  function push(p, r) {
    const cell = cells.get(key(floor(p.x / CELL), floor(p.z / CELL))); let deep = 0; if (!cell) return 0;
    for (const b of cell.boxes) {
      const dx = p.x - b.x, dz = p.z - b.z, u = dx * b.c - dz * b.s, v = dx * b.s + dz * b.c, nu = clamp(u, -b.w, b.w), nv = clamp(v, -b.d, b.d); let ou = u - nu, ov = v - nv, d = hypot(ou, ov), far;
      if (d >= r) continue;
      if (d > 1e-6) { far = r - d; ou /= d; ov /= d; } else if (b.w - abs(u) < b.d - abs(v)) { far = b.w - abs(u) + r; ou = Math.sign(u) || 1; ov = 0; } else { far = b.d - abs(v) + r; ou = 0; ov = Math.sign(v) || 1; }
      p.x += (ou * b.c + ov * b.s) * far; p.z += (-ou * b.s + ov * b.c) * far; deep = max(deep, far);
    }
    const round = (x, z, gap) => { const dx = p.x - x, dz = p.z - z, d = hypot(dx, dz); if (d >= gap || d < 1e-6) return; p.x = x + dx / d * gap; p.z = z + dz / d * gap; deep = max(deep, gap - d); };
    for (const w of cell.lines) { const dx = w.bx - w.ax, dz = w.bz - w.az, t = clamp(((p.x - w.ax) * dx + (p.z - w.az) * dz) / (dx * dx + dz * dz)); round(w.ax + dx * t, w.az + dz * t, (w.thick ?? THICK) + r); }
    for (const o of cell.posts) round(o.x, o.z, o.r + r);
    return deep;
  }
  const spot = { x: 0, z: 0 }; let nearby = [], sx = Infinity, sz = Infinity;
  return {
    boxes, lines, posts, push,
    /** Where a step from (x, z) to (nx, nz) really ends. In a corner too tight to stand in, you stay where you were. */
    step(x, z, nx, nz, r = .3) {
      if (hypot(nx - TOWN.x, nz - TOWN.z) > 160) return [nx, nz];
      spot.x = nx; spot.z = nz; let deep = 0; for (let k = 0; k < 6; k++) if ((deep = push(spot, r)) < .002) break;
      return deep > .02 ? [x, z] : [spot.x, spot.z];
    },
    /** How far a ray gets before it enters a house or a wall. One that starts inside is left alone. */
    cast(o, d, far) {
      if (hypot(o.x - TOWN.x, o.z - TOWN.z) > 175) return Infinity;
      if (hypot(o.x - sx, o.z - sz) > 1.5) { sx = o.x; sz = o.z; nearby = solids.filter(b => hypot(b.x - sx, b.z - sz) < b.r + 13.5); }
      let best = Infinity;
      for (const b of nearby) {
        const dx = o.x - b.x, dz = o.z - b.z, u = dx * b.c - dz * b.s, v = dx * b.s + dz * b.c, du = d.x * b.c - d.z * b.s, dv = d.x * b.s + d.z * b.c; let t0 = -Infinity, t1 = far;
        for (const [a, e, f, off] of b.faces) { const side = a * u + e * o.y + f * v - off, along = a * du + e * d.y + f * dv; if (abs(along) < 1e-9) { if (side > 0) { t1 = -1; break; } } else if (along < 0) t0 = max(t0, -side / along); else t1 = min(t1, -side / along); if (t0 > t1) break; }
        if (t0 <= t1 && t0 >= 0 && t0 < best) best = t0;
      }
      return best;
    },
  };
}
