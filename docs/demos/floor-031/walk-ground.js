/**
 * Where a walking player can stand on Floor 31, and what is in the way.
 * The ground is a grid of small cells. Each cell holds the height of the floor there (none = solid or out of reach) and
 * how high the solid thing is, or how low the ceiling hangs, so that the camera stays out of walls.
 * It is measured from the models themselves: measureGround() cuts their triangles into the grid and then walks outwards
 * from a starting point with the step height and head room of a person. The town is measured once, by
 * floors/floor-031/tools/build_walk_ground.html, into walk-ground.bin; rooms are measured when they are opened.
 * No DOM and no three.js here. Units: metres.
 */
export const BODY = { radius: 0.24, height: 1.75, step: 0.42 };   // slim, for the alleys of the slum: cells already round walls outwards
const NONE = -32768;
const OPEN = 32767;          // no ceiling, or nothing the camera cares about
const MAGIC = 0x31F10002;
const REACH = 0.56;          // height difference between two neighbouring spots that still counts as one floor (steep stairs)
const BUMP = 0.22;           // lower than this is no obstacle
const FLAT = 0.7;            // least normal.y of ground a person can stand on, about 45 degrees

/**
 * `each(add)` calls add(ax, ay, az, bx, by, bz, cx, cy, cz, deep) for every triangle; `deep` = the skin of a hill, solid down to the bottom.
 * area: [x0, z0, x1, z1]; seeds: [[x, y, z]]; open: [[x, z, radius]] = spots to keep passable: nothing above kerb height counts there. Returns { x0, z0, nx, nz, cell, floor, cap, reached, stacked }.
 */
export function measureGround({ area: [x0, z0, x1, z1], cell = 0.25, seeds, each, open = [], low = -30, high = 60 }) {
  const nx = Math.ceil((x1 - x0) / cell); const nz = Math.ceil((z1 - z0) / cell);
  const head = new Int32Array(nx * nz).fill(-1);
  let room = nx * nz * 2 + 4096; let used = 0; let spare = -1;
  let bottom = new Float32Array(room); let top = new Float32Array(room); let next = new Int32Array(room); let flat = new Uint8Array(room);
  const grow = () => { room = Math.ceil(room * 1.5); const copy = (from, to) => { to.set(from); return to; }; bottom = copy(bottom, new Float32Array(room)); top = copy(top, new Float32Array(room)); next = copy(next, new Int32Array(room)); flat = copy(flat, new Uint8Array(room)); };

  const kept = new Uint8Array(open.length ? nx * nz : 0);
  for (const [x, z, r] of open) for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) if (Math.hypot(x0 + (i + 0.5) * cell - x, z0 + (j + 0.5) * cell - z) < r) kept[j * nx + i] = 1;

  // Add the solid stretch lo..hi to a column and join it with what it touches.
  function fill(c, lo, hi, level) {
    if (kept[c] && hi > BUMP) return;
    let before = -1; let i = head[c];
    while (i >= 0 && top[i] < lo - 0.02) { before = i; i = next[i]; }
    while (i >= 0 && bottom[i] <= hi + 0.02) {
      if (top[i] > hi + 0.03) level = flat[i]; else if (top[i] > hi - 0.03) level |= flat[i];
      lo = Math.min(lo, bottom[i]); hi = Math.max(hi, top[i]);
      const after = next[i]; next[i] = spare; spare = i; i = after;
    }
    let n = spare;
    if (n >= 0) spare = next[n]; else { if (used === room) grow(); n = used++; }
    bottom[n] = lo; top[n] = hi; flat[n] = level; next[n] = i;
    if (before < 0) head[c] = n; else next[before] = n;
  }

  // Cut a polygon at one grid line: returns the part with coordinate <= at (keep < 0) or >= at.
  const cut = (poly, axis, at, keep) => {
    const out = [];
    for (let i = 0; i < poly.length; i += 3) {
      const j = (i + 3) % poly.length; const a = (poly[i + axis] - at) * keep; const b = (poly[j + axis] - at) * keep;
      if (a >= 0) out.push(poly[i], poly[i + 1], poly[i + 2]);
      if ((a > 0 && b < 0) || (a < 0 && b > 0)) { const t = a / (a - b); for (let k = 0; k < 3; k++) out.push(poly[i + k] + (poly[j + k] - poly[i + k]) * t); }
    }
    return out;
  };
  const column = (v, from, n) => Math.min(n - 1, Math.max(0, Math.floor((v - from) / cell)));
  each((ax, ay, az, bx, by, bz, cx, cy, cz, deep) => {
    const minX = Math.min(ax, bx, cx); const maxX = Math.max(ax, bx, cx); const minZ = Math.min(az, bz, cz); const maxZ = Math.max(az, bz, cz);
    const minY = Math.min(ay, by, cy); const maxY = Math.max(ay, by, cy);
    if (maxX < x0 || minX >= x1 || maxZ < z0 || minZ >= z1 || maxY < low || minY > high) return;
    const ux = bx - ax; const uy = by - ay; const uz = bz - az; const vx = cx - ax; const vy = cy - ay; const vz = cz - az;
    const px = uy * vz - uz * vy; const py = uz * vx - ux * vz; const pz = ux * vy - uy * vx;
    const level = Math.abs(py) > FLAT * Math.hypot(px, py, pz) ? 1 : 0;
    const i0 = column(minX, x0, nx); const i1 = column(maxX, x0, nx); const j0 = column(minZ, z0, nz); const j1 = column(maxZ, z0, nz);
    if (i0 === i1 && j0 === j1) { fill(j0 * nx + i0, deep ? low : minY, maxY, level); return; }
    let rest = [ax, ay, az, bx, by, bz, cx, cy, cz];
    for (let j = j0; j <= j1 && rest.length; j++) {
      const line = z0 + (j + 1) * cell; let row = j === j1 ? rest : cut(rest, 2, line, -1); if (j < j1) rest = cut(rest, 2, line, 1);
      for (let i = i0; i <= i1 && row.length; i++) {
        const edge = x0 + (i + 1) * cell; const piece = i === i1 ? row : cut(row, 0, edge, -1); if (i < i1) row = cut(row, 0, edge, 1);
        if (piece.length < 6) continue;
        let lo = Infinity; let hi = -Infinity;
        for (let k = 1; k < piece.length; k += 3) { lo = Math.min(lo, piece[k]); hi = Math.max(hi, piece[k]); }
        fill(j * nx + i, deep ? low : lo, hi, level);
      }
    }
  });

  // Walk outwards from the seeds.
  const floor = new Int16Array(nx * nz).fill(NONE); const cap = new Int16Array(nx * nz).fill(OPEN);
  const chosen = new Int32Array(nx * nz).fill(-1);
  const stand = (c, y, reach) => { // the surface in this column that a person at height y can step on
    let best = -1; let least = reach;
    for (let i = head[c]; i >= 0; i = next[i]) {
      const above = next[i] >= 0 ? bottom[next[i]] : Infinity;
      if (!flat[i] || above - top[i] < BODY.height) continue;
      const gap = Math.abs(top[i] - y);
      if (gap <= least) { least = gap; best = i; }
    }
    return best;
  };
  let queue = []; let reached = 0; let stacked = 0;
  for (const [x, y, z] of seeds) { const c = column(z, z0, nz) * nx + column(x, x0, nx); const s = stand(c, y, 1.2); if (s >= 0 && chosen[c] < 0) { chosen[c] = s; queue.push(c); } }
  while (queue.length) {
    const later = [];
    for (const c of queue) {
      reached += 1; const y = top[chosen[c]]; const i = c % nx; const j = (c - i) / nx;
      for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        if (i + di < 0 || i + di >= nx || j + dj < 0 || j + dj >= nz) continue;
        const d = c + di + dj * nx; const s = stand(d, y, BODY.step);
        if (s < 0) continue;
        if (chosen[d] < 0) { chosen[d] = s; later.push(d); } else if (chosen[d] !== s) stacked += 1;
      }
    }
    queue = later;
  }

  // A bevelled edge or a stone no higher than a kerb must not leave a hole to get caught in: close it if floor of the same height lies around it.
  const ring = [-nx - 1, -nx, -nx + 1, -1, 1, nx - 1, nx, nx + 1];
  for (let round = 0; round < 2; round++) {
    const closed = [];
    for (let j = 1; j < nz - 1; j++) for (let i = 1; i < nx - 1; i++) {
      const c = j * nx + i; if (chosen[c] >= 0 || head[c] < 0) continue;
      for (let s = head[c]; s >= 0; s = next[s]) {
        if ((next[s] >= 0 ? bottom[next[s]] : Infinity) - top[s] < BODY.height) continue;
        let n = 0; for (const d of ring) if (chosen[c + d] >= 0 && Math.abs(top[chosen[c + d]] - top[s]) < BUMP) n += 1;
        if (n >= 5) { closed.push(c, s); break; }
      }
    }
    for (let k = 0; k < closed.length; k += 2) { chosen[closed[k]] = closed[k + 1]; reached += 1; }
  }

  // The camera ignores posts and other thin things, so it does not jump about.
  const solid = new Uint8Array(nx * nz); const roof = new Uint8Array(nx * nz);
  for (let c = 0; c < nx * nz; c++) {
    if (chosen[c] < 0) solid[c] = head[c] >= 0 ? 1 : 0; else roof[c] = next[chosen[c]] >= 0 ? 1 : 0;
  }
  const around = (c, what) => { let n = 0; const i = c % nx; for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) { const d = c + di + dj * nx; if (d >= 0 && d < nx * nz && i + di >= 0 && i + di < nx) n += what[d]; } return n; };
  // Height of the nearest floor, up to 6 m around it: the camera never gets further from the player.
  const beside = new Float32Array(nx * nz).fill(NaN); let rim = [];
  for (let c = 0; c < nx * nz; c++) if (chosen[c] >= 0) { beside[c] = top[chosen[c]]; rim.push(c); }
  for (let k = 0; k < 6 / cell && rim.length; k++) {
    const later = [];
    for (const c of rim) { const i = c % nx; for (const [di, d] of [[1, 1], [-1, -1], [0, nx], [0, -nx]]) if (i + di >= 0 && i + di < nx && c + d >= 0 && c + d < nx * nz && Number.isNaN(beside[c + d])) { beside[c + d] = beside[c]; later.push(c + d); } }
    rim = later;
  }
  const HIGH = 7;              // above the camera: the exact height does not matter
  for (let c = 0; c < nx * nz; c++) {
    if (chosen[c] >= 0) {
      floor[c] = Math.round(top[chosen[c]] * 100);
      if (roof[c] && around(c, roof) + around(c, solid) >= 6) cap[c] = Math.floor(bottom[next[chosen[c]]] * 4) * 25;
    } else if (solid[c] && !Number.isNaN(beside[c]) && around(c, solid) >= 5) {
      let i = head[c]; while (next[i] >= 0 && bottom[next[i]] - top[i] < 1.2) i = next[i];
      const up = top[i] - beside[c];   // knee-high things do not hide anybody; the taller, the coarser
      cap[c] = up < 0.75 ? NONE : (up > HIGH ? Math.ceil((beside[c] + HIGH) / 10) * 10 : up > 2.5 ? Math.ceil(top[i] / 2) * 2 : Math.ceil(top[i] * 2) / 2) * 100;
    } else cap[c] = NONE;
  }

  // Second look: the true height in the middle of each cell, so that slopes and stairs are not a cell too high.
  const middle = new Float32Array(nx * nz).fill(-Infinity);
  each((ax, ay, az, bx, by, bz, cx, cy, cz) => {
    const area = (bz - cz) * (ax - cx) + (cx - bx) * (az - cz);
    if (Math.abs(area) < 1e-9) return;
    const i0 = Math.max(0, Math.ceil((Math.min(ax, bx, cx) - x0) / cell - 0.5)); const i1 = Math.min(nx - 1, Math.floor((Math.max(ax, bx, cx) - x0) / cell - 0.5));
    const j0 = Math.max(0, Math.ceil((Math.min(az, bz, cz) - z0) / cell - 0.5)); const j1 = Math.min(nz - 1, Math.floor((Math.max(az, bz, cz) - z0) / cell - 0.5));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const c = j * nx + i; if (floor[c] === NONE) continue;
      const x = x0 + (i + 0.5) * cell; const z = z0 + (j + 0.5) * cell;
      const p = ((bz - cz) * (x - cx) + (cx - bx) * (z - cz)) / area; const q = ((cz - az) * (x - cx) + (ax - cx) * (z - cz)) / area;
      if (p < -1e-4 || q < -1e-4 || p + q > 1.0001) continue;
      const y = p * ay + q * by + (1 - p - q) * cy;
      if (y * 100 <= floor[c] + 1 && y * 100 > floor[c] - 45 && y > middle[c]) middle[c] = y;
    }
  });
  for (let c = 0; c < nx * nz; c++) if (floor[c] !== NONE) floor[c] = Math.round((middle[c] > -1e6 ? middle[c] * 100 : floor[c]) / 5) * 5;   // steps of 5 cm keep the file small; height() smooths them
  return { x0, z0, nx, nz, cell, floor, cap, reached, stacked };
}

// ---------- file ----------

const HEAD = 8;   // int32: magic, nx, nz, cell mm, x0 cm, z0 cm, 0, 0
/** Neighbouring cells are alike, so the differences pack well with gzip. */
export function packGround({ x0, z0, nx, nz, cell, floor, cap }) {
  const head = Int32Array.of(MAGIC, nx, nz, Math.round(cell * 1000), Math.round(x0 * 100), Math.round(z0 * 100), 0, 0);
  const body = new Int16Array(nx * nz * 2);
  [floor, cap].forEach((plane, k) => { for (let c = 0, last = 0; c < plane.length; c++) { body[k * plane.length + c] = plane[c] - last; last = plane[c]; } });
  // low bytes first, then high bytes
  const raw = new Uint8Array(body.buffer); const bytes = new Uint8Array(HEAD * 4 + raw.length); bytes.set(new Uint8Array(head.buffer));
  for (let i = 0; i < body.length; i++) { bytes[HEAD * 4 + i] = raw[i * 2]; bytes[HEAD * 4 + body.length + i] = raw[i * 2 + 1]; }
  return bytes;
}
export function unpackGround(buffer) {
  const [magic, nx, nz, cell, x0, z0] = new Int32Array(buffer.slice(0, HEAD * 4)); const bytes = new Uint8Array(buffer, HEAD * 4); const n = nx * nz;
  if (magic !== MAGIC || bytes.length !== n * 4) throw new Error('walk-ground.bin does not match walk-ground.js; build it again.');
  const plane = (k) => { const out = new Int16Array(n); let last = 0; for (let c = 0; c < n; c++) { const i = k * n + c; last = ((last + (bytes[i] | (bytes[n * 2 + i] << 8))) << 16) >> 16; out[c] = last; } return out; };
  return { x0: x0 / 100, z0: z0 / 100, nx, nz, cell: cell / 1000, floor: plane(0), cap: plane(1) };
}
export async function loadGround(url) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${url} answered ${response.status}`);
  const packed = await response.arrayBuffer();
  const zipped = new Uint8Array(packed, 0, 2);   // some servers unpack .gz files on the way
  if (zipped[0] !== 0x1f || zipped[1] !== 0x8b) return createGround(unpackGround(packed));
  return createGround(unpackGround(await new Response(new Blob([packed]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()));
}

// ---------- rain ----------

/**
 * Where water can stand, two bytes per cell: R = 0 no (roof, wall, slope or step) or 1 to 255, higher in hollows and along walls;
 * G = height of the solid thing there, 0.4 m a step from -30 m up, 0 = nothing. pools.js draws with it.
 * Takes about 0.2 s for the whole floor, so it stops for `rest()` now and then.
 */
export async function waterBeds({ x0, z0, nx, nz, cell, floor, cap }, rest = null) {
  const data = new Uint8Array(nx * nz * 2); const far = Math.round(1 / cell);
  const beside = [1, -1, nx, -nx]; const around = beside.map((d) => d * far);
  for (let j = 0; j < nz; j++) { if (rest && j % 80 === 79) await rest(); for (let i = 0; i < nx; i++) {
    const c = j * nx + i; const top = cap[c];
    if (floor[c] === NONE) { if (top !== NONE && top !== OPEN) data[c * 2 + 1] = Math.min(255, Math.max(1, Math.round((top / 100 + 30) / 0.4))); continue; }
    if (top !== NONE && top !== OPEN) continue;                                        // under a roof
    if (i < far || j < far || i >= nx - far || j >= nz - far) continue;
    let low = 0; let level = true;
    for (const d of beside) if (floor[c + d] !== NONE && Math.abs(floor[c + d] - floor[c]) > 10) level = false;   // a band of paving is no step, a stair is
    if (Math.abs(floor[c + 1] - floor[c - 1]) > 10 && floor[c + 1] !== NONE && floor[c - 1] !== NONE) level = false;
    if (Math.abs(floor[c + nx] - floor[c - nx]) > 10 && floor[c + nx] !== NONE && floor[c - nx] !== NONE) level = false;
    if (!level) continue;
    for (const d of around) low += floor[c + d] === NONE ? 4 : Math.max(-12, Math.min(12, floor[c + d] - floor[c]));   // cm; walls keep water in
    data[c * 2] = Math.min(255, Math.max(1, Math.round(128 + low * 3)));
  } }
  return { x0, z0, nx, nz, cell, data };
}

// ---------- walking ----------

/** Questions a walking player asks. `people`: round things that are not in the grid, [{ x, y, z, radius }]. */
export function createGround(grid, people = []) {
  const { x0, z0, nx, nz, cell, floor, cap } = grid; const { radius: R } = BODY;
  const at = (x, z) => { const i = Math.floor((x - x0) / cell); const j = Math.floor((z - z0) / cell); return i < 0 || j < 0 || i >= nx || j >= nz ? -1 : j * nx + i; };
  const bins = new Map(); const bin = (x, z) => `${Math.floor(x / 4)},${Math.floor(z / 4)}`;
  function setPeople(list) { bins.clear(); for (const p of list) { const key = bin(p.x, p.z); if (!bins.has(key)) bins.set(key, []); bins.get(key).push(p); } }
  setPeople(people);

  /** Floor height at a point for somebody at height y, smoothed over the neighbouring cells; null = no floor. */
  function height(x, z, y) {
    const u = (x - x0) / cell - 0.5; const v = (z - z0) / cell - 0.5; const i = Math.floor(u); const j = Math.floor(v); let sum = 0; let weight = 0;
    for (const [di, dj] of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
      const a = i + di; const b = j + dj; if (a < 0 || b < 0 || a >= nx || b >= nz) continue;
      const h = floor[b * nx + a]; if (h === NONE || Math.abs(h / 100 - y) > REACH) continue;
      const w = (di ? u - i : 1 - u + i) * (dj ? v - j : 1 - v + j) + 1e-4; sum += (w * h) / 100; weight += w;
    }
    return weight ? sum / weight : null;
  }
  // A piece of ground that is there at times: { x0, x1, z0, z1, wall: [z0, z1] }, or null when it can be walked on.
  let gap = null;
  const inGap = (c) => { const x = x0 + ((c % nx) + 0.5) * cell; const z = z0 + (Math.floor(c / nx) + 0.5) * cell; return x > gap.x0 && x < gap.x1 && z > gap.z0 && z < gap.z1; };
  /** Can nobody step onto cell `c` from height y? */
  const closed = (c, y) => c < 0 || (gap !== null && inGap(c)) || floor[c] === NONE || Math.abs(floor[c] / 100 - y) > REACH;

  // Push a circle out of closed cells and people. Returns false if it still does not fit.
  function settle(p, y) {
    for (let round = 0; round < 5; round++) {
      let moved = false; const i0 = Math.floor((p.x - R - x0) / cell); const i1 = Math.floor((p.x + R - x0) / cell); const j0 = Math.floor((p.z - R - z0) / cell); const j1 = Math.floor((p.z + R - z0) / cell);
      let deepest = 1e-4; let push = null;
      const against = (nearX, nearZ, reach) => { const dx = p.x - nearX; const dz = p.z - nearZ; const d = Math.hypot(dx, dz); if (reach - d > deepest && d > 1e-6) { deepest = reach - d; push = [(dx / d) * (reach - d), (dz / d) * (reach - d)]; } };
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
        const c = i < 0 || j < 0 || i >= nx || j >= nz ? -1 : j * nx + i;
        if (closed(c, y)) against(Math.min(Math.max(p.x, x0 + i * cell), x0 + (i + 1) * cell), Math.min(Math.max(p.z, z0 + j * cell), z0 + (j + 1) * cell), R);
      }
      for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const q of bins.get(bin(p.x + a * 4, p.z + b * 4)) ?? []) if (Math.abs(q.y - y) < 1.6) against(q.x, q.z, q.radius + R);
      if (push) { p.x += push[0]; p.z += push[1]; moved = true; }
      if (!moved) return !closed(at(p.x, p.z), y);
    }
    return false;
  }

  /** Move `position` ({ x, y, z }) by (dx, dz) along the ground, sliding past what is in the way. */
  function move(position, dx, dz) {
    const parts = Math.max(1, Math.ceil(Math.hypot(dx, dz) / 0.12));
    for (let k = 0; k < parts; k++) {
      let done = false;
      for (const [mx, mz] of [[dx, dz], [dx, 0], [0, dz]]) {
        const p = { x: position.x + mx / parts, z: position.z + mz / parts };
        if ((mx || mz) && settle(p, position.y)) { const h = height(p.x, p.z, position.y); if (h !== null) { position.x = p.x; position.z = p.z; position.y = h; done = true; break; } }
      }
      if (!done) return position;
    }
    return position;
  }
  /** Can somebody stand here without being pushed? */
  function fits(x, z, y) { const p = { x, z }; return !closed(at(x, z), y) && settle(p, y) && Math.hypot(p.x - x, p.z - z) < 0.02; }
  /** The nearest free spot around a point, or null. */
  function near(x, z, y, reach = 2) {
    for (let r = 0; r <= reach; r += 0.2) for (let k = 0, n = r ? 16 : 1; k < n; k++) {
      const p = { x: x + Math.cos((k / n) * 6.2832) * r, z: z + Math.sin((k / n) * 6.2832) * r }; const h = height(p.x, p.z, y);
      if (h !== null && fits(p.x, p.z, h)) return { ...p, y: h };
    }
    return null;
  }
  /** How far (0 to 1) one can look from a to b before a wall or ceiling is in the way. */
  function sight(a, b) {
    const dx = b.x - a.x; const dy = b.y - a.y; const dz = b.z - a.z; const n = Math.max(1, Math.ceil(Math.hypot(dx, dy, dz) / 0.12));
    for (let k = 1; k <= n; k++) {
      const t = k / n; const deep = a.z + dz * t;
      if (gap && deep > gap.wall[0] && deep < gap.wall[1] && a.x + dx * t > gap.x0 && a.x + dx * t < gap.x1) return (k - 1) / n;
      const c = at(a.x + dx * t, a.z + dz * t); const y = (a.y + dy * t) * 100;
      if (c < 0) return (k - 1) / n;
      if (cap[c] === NONE || cap[c] === OPEN) { if (floor[c] !== NONE && y < floor[c] + 12) return (k - 1) / n; continue; }
      if (floor[c] === NONE ? y < cap[c] + 15 : y > cap[c] - 15 || y < floor[c] + 12) return (k - 1) / n;
    }
    return 1;
  }
  /** Is there a roof over this point? */
  function covered({ x, y, z }) { const c = at(x, z); return c >= 0 && cap[c] !== NONE && cap[c] !== OPEN && y * 100 < cap[c]; }
  /** Where something falling from the sky ends: { y, splash }; splash = on ground one can walk on. null = not measured here. */
  function lands(x, z) {
    const c = at(x, z); if (c < 0) return null;
    const roofed = cap[c] !== NONE && cap[c] !== OPEN;
    if (roofed) return { y: cap[c] / 100, splash: false };
    return floor[c] === NONE ? null : { y: floor[c] / 100, splash: true };
  }
  return { grid, height, move, fits, near, sight, covered, lands, closed, setPeople, setGap(zone) { gap = zone; } };
}
