// Turns the shape of the Great Tree into triangles: one smooth skin over trunk, roots and big
// limbs, round tubes for the branches, sticks for the nests, and sprays of leaves.
import * as THREE from 'three';
import { hash, randomFrom, roll, clamp, mix, smooth } from './land.js';
import { alive, gnawed, barkScale } from './tree-shape.js';

const { hypot, sin, cos, sqrt, min, max, exp, log, PI, floor, ceil } = Math;

// How thick the leaves are in each 4 m cube. It tells every leaf and branch how much sky it sees
// and which way is out.
function leafCloud(sprays) {
  const S = 4, nx = 40, ny = 28, nz = 40, x0 = -80, y0 = -8, z0 = -80, much = new Float32Array(nx * ny * nz);
  for (const s of sprays) if (!s.bare) {
    const u = (s.x + s.d[0] * s.size * .5 - x0) / S - .5, v = (s.y + s.d[1] * s.size * .5 - y0) / S - .5, w = (s.z + s.d[2] * s.size * .5 - z0) / S - .5, i = floor(u), j = floor(v), k = floor(w);
    for (let c = 0; c < 8; c++) {
      const a = i + (c & 1), b = j + (c >> 1 & 1), d = k + (c >> 2); if (a < 0 || b < 0 || d < 0 || a >= nx || b >= ny || d >= nz) continue;
      much[(d * ny + b) * nx + a] += (c & 1 ? u - i : 1 - u + i) * (c >> 1 & 1 ? v - j : 1 - v + j) * (c >> 2 ? w - k : 1 - w + k) * (s.size / 4) ** 2;
    }
  }
  const at = (x, y, z) => {
    const u = (x - x0) / S - .5, v = (y - y0) / S - .5, w = (z - z0) / S - .5, i = floor(u), j = floor(v), k = floor(w);
    if (i < 0 || j < 0 || k < 0 || i >= nx - 1 || j >= ny - 1 || k >= nz - 1) return 0;
    const n = (k * ny + j) * nx + i, f = u - i, g = v - j, h = w - k, X = (q) => much[q] + (much[q + 1] - much[q]) * f;
    return mix(mix(X(n), X(n + nx), g), mix(X(n + nx * ny), X(n + nx * ny + nx), g), h);
  };
  const ways = Array.from({ length: 12 }, (_, i) => { const y = 1 - (i + .5) / 13, r = sqrt(1 - y * y), a = i * 2.39996; return [r * cos(a), y, r * sin(a)]; });
  return {
    at,
    sky(x, y, z) { // 0 to 1
      let sum = 0, all = 0;
      for (const [a, b, c] of ways) { let t = 0; for (let k = 1; k <= 6; k++) t += at(x + a * k * 4.2, y + b * k * 4.2, z + c * k * 4.2); const w = .35 + b; sum += w * exp(-t * .30); all += w; }
      return sum / all;
    },
    out(x, y, z) { const e = 5; return [at(x - e, y, z) - at(x + e, y, z), at(x, y - e, z) - at(x, y + e, z), at(x, y, z - e) - at(x, y, z + e)]; },
  };
}

// Where sprays of leaves grow, and bare twigs on the dead side.
function sprayList({ nodes, children, trunk }) {
  const random = randomFrom(404), out = [];
  for (let i = trunk; i < nodes.length; i++) {
    const n = nodes[i]; if (n.kind === 'root' || n.kind === 'trunk' || n.r > .24) continue;
    const p = nodes[n.parent], tip = !children[i].length, life = n.low ? .30 : alive(n.x, n.y, n.z), l = hypot(n.x - p.x, n.y - p.y, n.z - p.z) || 1, dir = [(n.x - p.x) / l, (n.y - p.y) / l, (n.z - p.z) / l];
    const count = tip ? 9 : 8;
    for (let k = 0; k < count; k++) {
      const leafed = random() < life ** 1.3, bare = !leafed;
      if (bare && !(tip ? k < 2 : random() < .08)) continue;
      const a = random() * 2 * PI, u = random() * 2 - 1, q = sqrt(1 - u * u), loose = tip ? .75 : 1.25, d = [dir[0] + loose * q * cos(a), dir[1] + loose * u * .7 + (bare ? .1 : .16), dir[2] + loose * q * sin(a)], m = hypot(...d) || 1;
      const t = random();
      out.push({ x: mix(p.x, n.x, t), y: mix(p.y, n.y, t), z: mix(p.z, n.z, t), d: d.map(v => v / m), size: (bare ? 2.1 + 1.5 * random() : 1.7 + 1.2 * random()) * (n.low ? .8 : 1), bare, life, flex: min(1, n.flex + .05), kind: bare ? 3 : random() < .10 ? 2 : floor(random() * 2), pick: clamp(.5 + .75 * roll(n.x / 8, n.y / 7 + n.z / 9) + .26 * (random() - .5)) });
    }
  }
  return out;
}

export function leafGeometry(tree) {
  const list = sprayList(tree), cloud = leafCloud(list);
  // One spray, folded along its stem.
  const g = new THREE.InstancedBufferGeometry(), position = [], uv = [], index = [];
  for (let j = 0; j < 2; j++) for (let i = -1; i <= 1; i++) { position.push(i * .5, j, -.16 * i * i - .16 * j); uv.push(i * .5 + .5, j); }
  for (let j = 0; j < 1; j++) for (let i = 0; i < 2; i++) { const a = j * 3 + i; index.push(a, a + 1, a + 4, a, a + 4, a + 3); }
  g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(index);
  const n = list.length, seat = new Float32Array(n * 4), turn = new Float32Array(n * 4), look = new Float32Array(n * 4), out = new Float32Array(n * 4);
  const q = new THREE.Quaternion(), m = new THREE.Matrix4(), X = new THREE.Vector3(), Y = new THREE.Vector3(), Z = new THREE.Vector3();
  // Outer leaves come first, so the ones behind them are often skipped.
  for (const s of list) s.sky = cloud.sky(s.x + s.d[0] * 2, s.y + s.d[1] * 2, s.z + s.d[2] * 2);
  list.sort((a, b) => b.sky - a.sky);
  list.forEach((s, i) => {
    const o = cloud.out(s.x, s.y, s.z), l = hypot(...o), c = hypot(s.x, (s.y - 34) * 1.2, s.z) || 1, w = min(1, l * .5);
    const N = [0, 1, 2].map(k => (l ? o[k] / l : 0) * w + [s.x, (s.y - 34) * 1.2, s.z][k] / c * (1 - w * .65));
    // Sprays lie flat to the light, more or less.
    Y.set(...s.d); Z.set(N[0] * .55 + 1.5 * (hash(i, 1) - .5), N[1] * .5 + .55 + 1.1 * (hash(i, 2) - .5), N[2] * .55 + 1.5 * (hash(i, 3) - .5));
    X.crossVectors(Y, Z).normalize(); if (!X.lengthSq()) X.set(1, 0, 0); Z.crossVectors(X, Y).normalize();
    q.setFromRotationMatrix(m.makeBasis(X, Y, Z));
    seat.set([s.x, s.y, s.z, s.size], i * 4); turn.set([q.x, q.y, q.z, q.w], i * 4); look.set([s.kind, s.pick, s.sky, s.flex], i * 4);
    const nl = hypot(...N) || 1; out.set([N[0] / nl, N[1] / nl, N[2] / nl, s.life], i * 4);
  });
  for (const [name, a] of [['seat', seat], ['turn', turn], ['look', look], ['away', out]]) g.setAttribute(name, new THREE.InstancedBufferAttribute(a, 4));
  g.instanceCount = n; g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 46, 0), 80);
  // From the town, a kilometre away: the same sprays in the same places, each one flat square instead of a folded one.
  const flat = new THREE.InstancedBufferGeometry(), corners = [0, 2, 3, 5]; flat.setAttribute('position', new THREE.Float32BufferAttribute(corners.flatMap(i => position.slice(i * 3, i * 3 + 3)), 3)); flat.setAttribute('uv', new THREE.Float32BufferAttribute(corners.flatMap(i => uv.slice(i * 2, i * 2 + 2)), 2)); flat.setIndex([0, 1, 3, 0, 3, 2]);
  for (const name of ['seat', 'turn', 'look', 'away']) flat.setAttribute(name, g.attributes[name]); flat.instanceCount = n; flat.boundingSphere = g.boundingSphere;
  return { geometry: g, far: flat, cloud, count: n };
}

// ---- Wood ----
class Skin {
  constructor() { this.position = []; this.normal = []; this.grain = []; this.side = []; this.about = []; this.index = []; }
  get count() { return this.position.length / 3; }
  // grain: across, across, along, thickness. side: how the surface faces the two across ways, and life. about: joint (-1 on tubes), sway, sky, bite marks
  put(p, n, grain, side, about) { this.position.push(...p); this.normal.push(...n); this.grain.push(...grain); this.side.push(...side); this.about.push(...about); return this.count - 1; }
}

const BOX = { x: -18, y: -3.4, z: -18, nx: 92, ny: 90, nz: 90, h: .42 };
const inSkin = (n, box = BOX) => n.x > box.x + 3 && n.x < box.x + box.nx * box.h - 3 && n.z > box.z + 3 && n.z < box.z + box.nz * box.h - 3 && n.y < box.y + box.ny * box.h - 3;

// One skin over everything thick near the trunk. Each chain is a row of round-ended pieces; where
// two chains meet, their distances melt together like wax.
function smoothSkin(skin, tree, cloud) {
  const { nodes, chains, under } = tree, { x: x0, y: y0, z: z0, nx, ny, nz, h } = BOX, K = 1.75, size = nx * ny * nz, sum = new Float32Array(size), mine = new Float32Array(size).fill(Infinity), nearest = new Float32Array(size).fill(Infinity), thick = new Float32Array(size), rows = [];
  for (const c of chains) {
    if (c.kind === 'branch' && c.points[0].r < .8) continue;
    const part = []; // the stretch of this chain that belongs to the skin
    for (let k = 1; k < c.points.length; k++) { const p = c.points[k]; if (p.r < (c.kind === 'root' ? .50 : .78) || !inSkin(p)) break; part.push([c.points[k - 1], p]); }
    if (!part.length) continue;
    c.cut = part.length; const end = part.length - 1, touched = [], row = [];
    part.forEach(([a, b], n) => {
      // The last pieces sink into the tube that carries on from here.
      const ra = a.r * (end > 2 && n > end - 1 ? .93 : 1), rb = b.r * (end > 2 && n > end - 2 ? n === end ? .70 : .93 : 1), R = max(ra, rb) + 2.2;
      const box = [[a.x, b.x, x0, nx], [a.y, b.y, y0, ny], [a.z, b.z, z0, nz]].map(([u, v, o, m]) => [clamp(floor((min(u, v) - R - o) / h), 0, m - 1), clamp(ceil((max(u, v) + R - o) / h), 0, m - 1)]);
      const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z, l2 = dx * dx + dy * dy + dz * dz;
      const piece = { a, b, ra, rb, dx, dy, dz, l2, c, row, n }; rows.push(piece); row.push(piece);
      for (let k = box[2][0]; k <= box[2][1]; k++) for (let j = box[1][0]; j <= box[1][1]; j++) for (let i = box[0][0], q = (k * ny + j) * nx + i; i <= box[0][1]; i++, q++) {
        const px = x0 + i * h - a.x, py = y0 + j * h - a.y, pz = z0 + k * h - a.z, t = clamp((px * dx + py * dy + pz * dz) / l2), d = hypot(px - dx * t, py - dy * t, pz - dz * t) - ra - (rb - ra) * t;
        if (mine[q] === Infinity) touched.push(q);
        if (d < mine[q]) mine[q] = d;
        if (d < nearest[q]) { nearest[q] = d; thick[q] = ra + (rb - ra) * t; }
      }
    });
    for (const q of touched) { sum[q] += exp(-K * mine[q]); mine[q] = Infinity; }
  }
  const field = new Float32Array(size);
  for (let k = 0, q = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++, q++) {
    if (!sum[q]) { field[q] = 2.2; continue; }
    const x = x0 + i * h, y = y0 + j * h, z = z0 + k * h; let d = -log(sum[q]) / K;
    // Long folds in the wood, and knots. Deep on the trunk, slight on a root.
    if (d < 1.6 && d > -1.6) d += clamp(thick[q] / 4, .10, 1) * (.42 * roll(x * .52 + y * .05, z * .52 + 9) * (1 - .4 * smooth(y, 6, 20)) + .17 * roll(x * 1.15 - 4, z * 1.15 + y * .11) + .12 * roll(x * .6 + y * .55, z * .6 - y * .4));
    field[q] = min(d, 2.2);
  }
  // Soften once, so two folds never come closer together than the grid can show.
  const sharp = field.slice(), row = nx, sheet = nx * ny;
  for (let q = sheet; q < size - sheet; q++) if (sharp[q] < 1.2 && sharp[q] > -1.2) field[q] = .4 * sharp[q] + .1 * (sharp[q - 1] + sharp[q + 1] + sharp[q - row] + sharp[q + row] + sharp[q - sheet] + sharp[q + sheet]);
  // Surface nets: one point in each cube the surface passes through.
  const seat = new Int32Array(size).fill(-1), id = (i, j, k) => (k * ny + j) * nx + i, corner = [[0, 0, 0], [1, 0, 0], [0, 1, 0], [1, 1, 0], [0, 0, 1], [1, 0, 1], [0, 1, 1], [1, 1, 1]], edges = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];
  const value = (x, y, z) => { const u = clamp((x - x0) / h, 0, nx - 1.01), v = clamp((y - y0) / h, 0, ny - 1.01), w = clamp((z - z0) / h, 0, nz - 1.01), i = floor(u), j = floor(v), k = floor(w), f = u - i, g = v - j, e = w - k, F = (b, c) => mix(field[id(i, j + b, k + c)], field[id(i + 1, j + b, k + c)], f); return mix(mix(F(0, 0), F(1, 0), g), mix(F(0, 1), F(1, 1), g), e); };
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    const v = corner.map(([a, b, c]) => field[id(i + a, j + b, k + c)]); let bits = 0; v.forEach((d, n) => { if (d < 0) bits |= 1 << n; });
    if (!bits || bits === 255) continue;
    let X = 0, Y = 0, Z = 0, n = 0;
    for (const [a, b] of edges) if ((v[a] < 0) !== (v[b] < 0)) { const t = v[a] / (v[a] - v[b]), A = corner[a], B = corner[b]; X += mix(A[0], B[0], t); Y += mix(A[1], B[1], t); Z += mix(A[2], B[2], t); n++; }
    const x = x0 + (i + X / n) * h, y = y0 + (j + Y / n) * h, z = z0 + (k + Z / n) * h;
    if (y < under(x, z) - .8) continue;
    const e = .30, N = [value(x + e, y, z) - value(x - e, y, z), value(x, y + e, z) - value(x, y - e, z), value(x, y, z + e) - value(x, y, z - e)], l = hypot(...N) || 1; N.forEach((_, m) => N[m] /= l);
    // Which piece of wood is this, and where on it?
    let best = null, near = Infinity, total = 0; const each = new Map();
    for (const s of rows) {
      const px = x - s.a.x, py = y - s.a.y, pz = z - s.a.z, t = clamp((px * s.dx + py * s.dy + pz * s.dz) / s.l2), d = hypot(px - s.dx * t, py - s.dy * t, pz - s.dz * t) - s.ra - (s.rb - s.ra) * t;
      if (d > 3) continue;
      if (d < (each.get(s.c) ?? Infinity)) each.set(s.c, d);
      if (d < near) { near = d; best = [s, t]; }
    }
    for (const d of each.values()) total += exp(-K * d);
    const joint = clamp((near + log(total) / K) * K / .69), [s, t] = best, A = [0, 0, 0], B = [0, 0, 0], o = [0, 0, 0]; let along = 0, share = 0;
    // Average over a few pieces, so the grain runs on without a step from one piece to the next.
    for (let m = max(0, s.n - 3); m <= min(s.row.length - 1, s.n + 3); m++) {
      const q = s.row[m], px = x - q.a.x, py = y - q.a.y, pz = z - q.a.z, u = clamp((px * q.dx + py * q.dy + pz * q.dz) / q.l2, -2, 3), w = exp(-1.6 * (u - .5) ** 2); if (w < 1e-4) continue;
      share += w; along += w * mix(q.a.s, q.b.s, u);
      for (let e = 0; e < 3; e++) { A[e] += w * mix(q.a.A[e], q.b.A[e], clamp(u)); B[e] += w * mix(q.a.B[e], q.b.B[e], clamp(u)); }
      o[0] += w * (px - q.dx * u); o[1] += w * (py - q.dy * u); o[2] += w * (pz - q.dz * u);
    }
    if (!share) { share = 1; along = mix(s.a.s, s.b.s, t); A.splice(0, 3, ...s.a.A); B.splice(0, 3, ...s.a.B); o.splice(0, 3, x - s.a.x - s.dx * t, y - s.a.y - s.dy * t, z - s.a.z - s.dz * t); }
    for (let e = 0; e < 3; e++) { A[e] /= share; B[e] /= share; o[e] /= share; } along /= share;
    const r = mix(s.a.r, s.b.r, t), scale = barkScale(r), dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
    const ground = under(x, z), far = hypot(x, z), low = 1 - smooth(y - ground, 0, 1.5), kind = s.c.kind;
    seat[id(i, j, k)] = skin.put([x, y, z], N, [dot(o, A) * scale, dot(o, B) * scale, along, r], [dot(N, A), dot(N, B), mix(1 - .75 * smooth(x / max(far, 1), .1, .8), alive(x * 1.6, y, z * 1.2), kind === 'root' ? 0 : smooth(y, 9, 19))],
      [joint, mix(nodes[s.a.i].flex, nodes[s.b.i].flex, t), .38 + .62 * cloud.sky(x + N[0] * 2, y + N[1] * 2, z + N[2] * 2) * (1 - .35 * low), gnawed(x, y, z, ground)]);
  }
  const quad = (a, b, c, d, turn) => { if (a < 0 || b < 0 || c < 0 || d < 0) return; if (turn) skin.index.push(a, c, b, b, c, d); else skin.index.push(a, b, c, b, d, c); };
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
    const d = field[id(i, j, k)] < 0, s = (a, b, c) => seat[id(i - a, j - b, k - c)];
    if (d !== field[id(i + 1, j, k)] < 0) quad(s(0, 1, 1), s(0, 0, 1), s(0, 1, 0), s(0, 0, 0), !d);
    if (d !== field[id(i, j + 1, k)] < 0) quad(s(1, 0, 1), s(1, 0, 0), s(0, 0, 1), s(0, 0, 0), !d);
    if (d !== field[id(i, j, k + 1)] < 0) quad(s(1, 1, 0), s(0, 1, 0), s(1, 0, 0), s(0, 0, 0), !d);
  }
}

function tube(skin, chain, tree, cloud) {
  const { nodes, under } = tree; let list = chain.points; const cut = chain.cut ?? 0;
  if (cut >= list.length - 1 && cut) return;
  if (cut) list = list.slice(max(0, cut - 2));
  if (list.length < 2) return;
  const thick = max(...list.slice(cut ? 0 : 1).map(p => p.r)), sides = thick > 1 ? 11 : thick > .55 ? 9 : thick > .26 ? 7 : thick > .13 ? 5 : 3;
  if (thick < .11) list = list.filter((_, k) => k === 0 || k === list.length - 1 || k % 2 === 0); // thin twigs need fewer rings
  let before = -1;
  list.forEach((p, k) => {
    const n = nodes[p.i], last = k === list.length - 1, r = (last ? .35 : 1) * p.r * (cut && k === 0 ? .8 : 1), scale = barkScale(p.r), ground = under(p.x, p.z), start = skin.count;
    const sky = .30 + .70 * cloud.sky(p.x, p.y + .8, p.z), life = chain.kind === 'root' ? 1 - .75 * smooth(p.x, 0, 12) : n.low ? .25 : alive(p.x, p.y, p.z);
    for (let j = 0; j < sides; j++) {
      const a = j * 2 * PI / sides + k * .13, c = cos(a), s = sin(a), lump = sides > 6 ? 1 + .10 * roll(p.s * 5 + c, s * 2 + chain.id) : 1, N = [0, 1, 2].map(m => p.A[m] * c + p.B[m] * s), x = p.x + N[0] * r * lump, y = p.y + N[1] * r * lump, z = p.z + N[2] * r * lump;
      const g = n.low ? .75 * smooth(N[1], -.2, .5) * smooth(roll(p.x * .5, z * 1.3 + 4), -.25, .15) * (1 - smooth(p.x, 33, 40)) * smooth(p.x, 9, 14) : chain.kind === 'root' ? gnawed(x, y, z, ground) * smooth(N[1] + .5 * N[2], -.6, .35) : 0;
      skin.put([x, y, z], N, [c * r * scale, s * r * scale, p.s, p.r], [c, s, life], [-1, n.flex, sky * (chain.kind === 'root' ? .55 + .45 * smooth(y - ground, -.1, .7) : .75 + .25 * N[1]), g]);
    }
    if (before >= 0) for (let j = 0; j < sides; j++) { const e = (j + 1) % sides, a = before + j, b = before + e, c = start + j, d = start + e; skin.index.push(a, b, c, b, d, c); }
    before = start;
  });
}

// Nests, only on the living side to the west. Rough rings of sticks, each a good two metres across.
function nests(skin, tree, cloud) {
  const random = randomFrom(33), spots = [];
  // In forks you can see from the grass below. Leaves thin the view, big limbs block it.
  const limbs = tree.nodes.filter(n => n.kind === 'limb' && n.r > .3), choice = [];
  for (let i = tree.trunk; i < tree.nodes.length; i++) {
    const p = tree.nodes[i]; if (p.kind === 'root' || p.low || p.r < .14 || p.r > .9 || p.x > -15 || p.x < -46 || p.y > 38 || Math.abs(p.z + 4) > 17) continue;
    let seen = 0;
    for (let k = 0; k < 8; k++) {
      const a = k * PI / 4, ex = p.x + 17 * cos(a), ez = p.z + 17 * sin(a), ty = p.y + p.r + .5; let leaves = 0, clear = 1;
      for (let t = .08; t < .95; t += .08) leaves += cloud.at(mix(p.x, ex, t), mix(ty, 1.6, t), mix(p.z, ez, t));
      for (const l of limbs) { const dx = ex - p.x, dy = 1.6 - ty, dz = ez - p.z, t = ((l.x - p.x) * dx + (l.y - ty) * dy + (l.z - p.z) * dz) / (dx * dx + dy * dy + dz * dz); if (t > .02 && t < 1 && hypot(p.x + dx * t - l.x, ty + dy * t - l.y, p.z + dz * t - l.z) < l.r + .5) { clear = 0; break; } }
      seen += clear * exp(-leaves * .5);
    }
    choice.push([seen - .02 * hypot(p.x + 30, p.z + 5), p]);
  }
  for (const [, p] of choice.sort((a, b) => b[0] - a[0])) { if (spots.length < 7 && spots.every(q => hypot(q.x - p.x, q.y - p.y, q.z - p.z) > 6)) spots.push(p); }
  const at = [];
  for (const p of spots) {
    const size = .98 + .3 * random(), cx = p.x, cy = p.y + p.r * .8 + size * .22, cz = p.z; at.push([cx, cy, cz]);
    for (let i = 0; i < 100; i++) {
      const a = random() * 2 * PI, layer = i / 100, r = size * (.55 + .5 * layer) * (.9 + .2 * random()), y = cy + size * (-.30 + .72 * layer) + .05 * random(), long = size * (.7 + .7 * random()), way = a + PI / 2 + (random() - .5) * .9, tilt = (random() - .5) * .35;
      const x = cx + r * cos(a), z = cz + r * sin(a), d = [cos(way) * cos(tilt), sin(tilt), sin(way) * cos(tilt)], w = .026 + .022 * random(), start = skin.count;
      for (const e of [-.5, .5]) for (let j = 0; j < 3; j++) {
        const q = j * 2.0944, N = [-sin(way) * cos(q), sin(q), cos(way) * cos(q)];
        skin.put([x + d[0] * long * e - cos(a) * e * e * .3 * size + N[0] * w, y + d[1] * long * e + N[1] * w, z + d[2] * long * e - sin(a) * e * e * .3 * size + N[2] * w], N, [N[0] * .02, N[1] * .02, e * long * .5 + random(), .05], [cos(q), sin(q), .55 + .2 * random()], [0, p.flex, 1.15, .34 + .55 * random()]);
      }
      for (let j = 0; j < 3; j++) { const e = (j + 1) % 3; skin.index.push(start + j, start + 3 + j, start + e, start + e, start + 3 + j, start + 3 + e); }
    }
  }
  return at;
}

export function woodGeometry(tree, cloud) {
  const skin = new Skin();
  smoothSkin(skin, tree, cloud); const thick = skin.index.length / 3;
  for (const c of tree.chains) tube(skin, c, tree, cloud);
  const tubes = skin.index.length / 3 - thick, spots = nests(skin, tree, cloud), g = new THREE.BufferGeometry();
  for (const [name, a, n] of [['position', skin.position, 3], ['normal', skin.normal, 3], ['grain', skin.grain, 4], ['side', skin.side, 3], ['about', skin.about, 4]]) g.setAttribute(name, new THREE.BufferAttribute(new Float32Array(a), n));
  g.setIndex(new THREE.BufferAttribute(new Uint32Array(skin.index), 1)); g.computeBoundingSphere(); g.computeBoundingBox();
  const far = new THREE.BufferGeometry(); for (const name in g.attributes) far.setAttribute(name, g.attributes[name]); far.setIndex(g.index); far.setDrawRange(0, (thick + tubes) * 3); far.boundingSphere = g.boundingSphere; far.boundingBox = g.boundingBox; // without the nests, which nobody can see from there
  return { geometry: g, far, nests: spots, triangles: { thick, tubes, nests: skin.index.length / 3 - thick - tubes } };
}
