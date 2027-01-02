import { scenery } from './cull.js';
import { glass } from './joinery.js';
import { lampLit, shine, spill } from './glow.js';
import { wear, oriel, shadowFoot, occlusion, garland, doorCraft } from './town-life.js';
import { mass, joinery, volumes } from './town-structure.js';
import {
  T,
  pi,
  sin,
  cos,
  random,
  group,
  canvas,
  Batch,
  matte,
  box,
  post,
  ball,
  leaf,
  ring,
  wood,
  metal,
  iron,
  round,
  stone,
  tile,
  lit,
} from './kit.js';
import { limestone, bronze, brass, pavement } from './artisan.js';
import { green, spray, crown } from './grove.js';
import { fern } from './understory.js';
import { verdure, crownClump } from './verdure.js';
import { town, nearbyLots, streetsOfWard } from './town-plan.js';
import { board } from './plaque.js';
import { plain } from './stucco.js';

import { furnish } from './town-use.js';
import { shutPorches } from './porch.js';

// 在門面本地坐標中製作，隨後寫進街區共享的實例批次。
function frame(b, q, turn = 0) {
  const a = q.angle + turn,
    c = cos(a),
    s = sin(a);
  const pt = (x, y, z) => [q.east + c * x + s * z, y, q.south - s * x + c * z];
  const add = (g, m, t, x, y, z, w, h, d, ry = 0, rx = 0, rz = 0) =>
    b.add(g, m, t, ...pt(x, y, z), w, h, d, ry + a, rx, rz);
  return {
    add,
    b: (...args) => add(box, ...args),
    beam: (m, t, u, v, w, d) => b.beam(m, t, pt(...u), pt(...v), w, d),
  };
}
function wedge() {
  const geo = new T.BufferGeometry(),
    v = [];
  const p = [
    [-0.5, 0, 0.5],
    [0.5, 0, 0.5],
    [0, 1, 0.5],
    [-0.5, 0, -0.5],
    [0.5, 0, -0.5],
    [0, 1, -0.5],
  ];
  for (const k of [0, 1, 2, 5, 4, 3, 0, 2, 3, 3, 2, 5, 2, 1, 4, 4, 5, 2, 3, 4, 0, 0, 4, 1])
    v.push(...p[k]);
  geo.setAttribute('position', new T.Float32BufferAttribute(v, 3));
  geo.setAttribute('uv', new T.Float32BufferAttribute(pickUV(v), 2));
  geo.computeVertexNormals();
  return geo;
}
function pickUV(v) {
  const uv = [];
  for (let i = 0; i < v.length; i += 3) uv.push(v[i] + v[i + 2], v[i + 1]);
  return uv;
}
const gable = wedge();
// 中距離的窗是一塊平板，黃昏時和近處的玻璃一樣亮燈。著色器沿用木料的，圖換成淡淡的反光。
const dim = wood.clone();
dim.map = dim.bumpMap = canvas(64, (g, n) => {
  const sheen = g.createLinearGradient(0, 0, n, n);
  for (const [t, tone] of [[0, '#dfe6e8'], [0.35, '#f4f7f7'], [0.5, '#d2dbde'], [0.8, '#eef2f2'], [1, '#dfe6e8']]) sheen.addColorStop(t, tone);
  g.fillStyle = sheen;
  g.fillRect(0, 0, n, n);
});
dim.roughness = 0.42;
dim.onBeforeCompile = wood.onBeforeCompile;
dim.customProgramCacheKey = wood.customProgramCacheKey;
lampLit(dim, { strength: 3.4 });
function roof(b, q, x, y, z, w, d, pitch, side = false, split = false) {
  const run = side ? d : w,
    along = side ? w : d,
    ang = side ? pi * 0.5 : 0;
  const rise = run * 0.5 * pitch;
  b.add(gable, plain, q.wall, x, y - 0.05, z, run, rise, along, ang);
  for (const s of [-1, 1]) {
    const e = split && s * x < 0 ? 0 : 0.46;
    const delta = s * (run * 0.25 + e * 0.5);
    b.b(
      tile,
      q.roof,
      x + cos(ang) * delta,
      y + rise * 0.5 - pitch * e * 0.5,
      z - sin(ang) * delta,
      (run * 0.5 + e + 0.073) * Math.hypot(1, pitch),
      0.26,
      along + 0.88,
      ang,
      0,
      -s * Math.atan(pitch),
    );
  }
  b.b(wood, q.wood, x, y + rise + 0.125, z, 0.37, 0.34, along + 1.02, ang);
}
function shell(b, q) {
  mass(q.type === 0 ? reverse(b) : b, q, roof);
}
function reverse(b) {
  const add = (g, m, c, x, y, z, w, h, d, a = 0, rx = 0, rz = 0) =>
    b.add(g, m, c, -x, y, -z, w, h, d, a + pi, rx, rz);
  return { add, b: (...args) => add(box, ...args) };
}
const colors = [0x3b6b2a, 0x97a72a, 0x5b8134, 0xe8949f, 0xaa4527, 0xbebe82, 0x265344, 0x477329];
function gardenTree(b, q, fine) {
  const { h, width: w, kind, seed } = q,
    R = random(seed);
  if (!fine) {
    b.add(post, wood, 0x62412d, 0, h * 0.33, 0, h * 0.037, h * 0.66, h * 0.038, 0, 0, q.lean);
    for (let i = 0; i < 8; i++) {
      const a = i * 2.4 + R(),
        r = w * (i ? 0.33 : 0.04),
        k = kind === 6 ? 1.34 : kind === 2 ? 1.25 : 0.92;
      b.add(
        crownClump,
        verdure,
        new T.Color(colors[kind]).multiplyScalar(1.02 + 0.62 * R()),
        r * sin(a),
        h * (i ? 0.59 + R() * 0.23 : 0.87),
        r * cos(a),
        w * 0.32,
        h * 0.245 * k,
        w * 0.29,
        a,
        0.11,
        q.lean,
      );
    }
    return;
  }
  crown(b, 0, 0, h, kind === 3, q);
  shadowFoot(b, 0, 0, 5.2, 5.2, 0.103);
  if (q.type === 4 && q.id.startsWith('T')) {
    const side = q.lean > 0 ? 1 : -1;
    for (let j = -2; j <= 2; j++) {
      b.b(limestone, j % 2 ? 0xb6976b : 0xb5a478, j * 1.04, 0.32, -3.47, 1.034, 0.61, 0.73);
      b.b(stone, 0xd4bc8b, j * 1.04, 0.66, -3.47, 1.036, 0.12, 0.86);
      for (let k = 0; k < 4; k++) {
        const u = j * 1.04 + k * 0.21 - 0.34,
          y = 0.98 + R() * 0.56;
        b.add(spray, green, 0x83b359, u, y, -3.51, 1.3, 1.43, 1.1, k, 0.54);
        if (R() > 0.46) b.add(leaf, matte, 0xfcd683, u, y + 0.22, -3.39, 0.132, 0.114, 0.121);
      }
    }
    for (let j = 0; j < 12; j++) {
      const u = side * (3.68 + 0.35 * R()),
        v = -3.49 + 0.48 * j;
      b.add(spray, green, 0xa6bf61, u, 0.44, v, 1.23, 1.01, 1.04, j, 0.71);
      if (j % 3 === 0) b.add(ball, stone, 0x9e8c69, u, 0.27, v, 0.47, 0.38, 0.56, j);
    }
  }
  if (q.bed === 1)
    for (const s of [-1, 1]) {
      b.b(wood, 0x8a5630, s * 2.82, 0.61, 0, 0.71, 0.17, 3.5);
      for (const d of [-1, 1]) b.b(stone, 0xb29d7f, s * 2.82, 0.29, d * 1.31, 0.62, 0.62, 0.33);
    }
  for (let n = 0; n < 16; n++) {
    const a = n * 2.399 + R(),
      r = 0.55 + R() * 1.54;
    fern(b, sin(a) * r, 0.12, cos(a) * r, 0.34 + R() * 0.65, n);
    if (q.bed === 2)
      b.add(leaf, stone, 0x89816a, 2.51 * sin(a), 0.21, 2.51 * cos(a), 0.49, 0.29, 0.38, a);
  }
  for (let j = 0; j < 47; j++) {
    const a = j * 2.4,
      r = R() * 3.8;
    b.add(
      leaf,
      matte,
      j % 3 ? 0x9b672e : colors[kind],
      r * sin(a),
      0.105,
      r * cos(a),
      0.046,
      0.012,
      0.114,
      a,
    );
  }
}
const plaques = new Map(),
  panel = new T.PlaneGeometry(1, 1);
const boardMaterial = (map) => new T.MeshStandardMaterial({ map, roughness: 0.62 });
// 走近樓房才會做門牌。先給一件樣品，讓著色器提早編好。
export function sample() {
  const b = new Batch(),
    g = new T.Group();
  b.add(panel, boardMaterial(canvas(1, () => {})), 0xffffff, 0, 0, 0, 1, 1, 1);
  b.finish(g, true);
  return g.children;
}
function plaque(b, q, x, z) {
  if (!plaques.has(q.name)) {
    const map = board({ kind: 'door', text: q.name, i: q.i });
    plaques.set(q.name, boardMaterial(map));
  }
  b.b(wood, 0x4b2e20, x, 3.18, z + 0.346, 2.48, 0.68, 0.15);
  b.add(panel, plaques.get(q.name), 0xffffff, x, 3.18, z + 0.43, 2.36, 0.67, 1);
}
function doorway(b, q, x, z, h) {
  const { wood: c, gear: g } = q;
  b.b(wood, 0x36281e, x, 1.72, z, 2.97, 3.46, 0.23);
  for (let j = 0; j < 10; j++)
    b.b(
      wood,
      j % 4 === 0 ? 0x9a6238 : 0xb07a48,
      x + (j - 4.5) * 0.248,
      1.6,
      z + 0.135,
      0.231,
      3.09,
      0.13,
    );
  for (const s of [-1, 1]) {
    b.b(limestone, 0xc9b28d, x + s * 1.38, 1.77, z + 0.059, 0.32, 3.47, 0.38);
    for (let j = 0; j < 3; j++)
      b.b(metal, iron, x + s * 0.85, 0.5 + j * 1.12, z + 0.246, 0.82, 0.095, 0.066);
    b.add(ring, bronze, brass, x + s * 0.22, 1.43, z + 0.282, 0.117, 0.154, 0.13);
    b.add(ball, metal, brass, x + s * 0.22, 1.55, z + 0.263, 0.066, 0.069, 0.081);
  }
  b.b(wood, c, x, 3.6, z + 0.2, 3.47, 0.33, 0.68);
  b.b(limestone, 0xbdac8b, x, 0.12, z + 0.45, 3.39, 0.21, 0.97);
  plaque(b, q, x, z);
  const hood = 1.16 + 0.16 * q.trim;
  b.b(tile, q.roof, x, 4.01, z + hood * 0.42, 3.66, 0.17, hood, 0.0, 0.33);
  for (const s of [-1, 1])
    b.beam(wood, c, [x + s * 1.53, 3.01, z + 0.15], [x + s * 1.53, 3.81, z + hood * 0.79], 0.14);
  b.add(post, metal, iron, x - 1.65, 3.14, z + 0.69, 0.061, 0.98, 0.061);
  b.add(round, lit, 0xffd083, x - 1.65, 2.66, z + 0.69, 0.171, 0.47, 0.171);
  shine(b, x - 1.65, 2.66, z + 0.69, 1.35);
  spill(b, x - 1.65, 0.13, z + 1.4, 2.5);
  for (const y of [2.4, 2.92]) b.add(post, metal, iron, x - 1.65, y, z + 0.69, 0.214, 0.083, 0.214);
}
function windowBay(b, q, x, y, z, width, k, close) {
  const w = width,
    c = q.wood;
  b.b(wood, c, x, y, z, w + 0.27, 2.32, 0.15);
  for (let side of [-1, 1])
    for (let top of [-1, 1]) {
      const warm = (q.seed + k) % 7 === 0;

      b.b(
        glass,
        warm ? 0xf9c876 : top > 0 ? 0xb3cdd2 : 0x819091,
        x + side * w * 0.243,
        y + top * 0.489,
        z + 0.117,
        w * 0.47,
        0.949,
        0.071,
      );
    }
  for (const s of [-1, 1]) {
    b.b(wood, c, x + s * w * 0.25, y, z + 0.173, 0.051, 2.01, 0.058);
    b.b(wood, c, x, y + s * 0.58, z + 0.173, w, 0.052, 0.071);
  }
  b.b(wood, 0x997451, x, y, z + 0.16, 0.083, 2.01, 0.084);
  b.b(wood, 0xa67d4a, x, y + 0.16, z + 0.166, w, 0.084, 0.077);
  b.b(limestone, 0xd7bc98, x, y - 1.26, z + 0.14, w + 0.52, 0.19, 0.48);
  if (!close) return;
  for (const s of [-1, 1]) {
    if (q.trim !== 2) {
      const a = -s * (0.14 + 0.15 * (q.seed % 4));
      b.b(wood, c, x + s * (w * 0.5 + 0.34), y, z + 0.245, 0.49, 2.16, 0.12, a);
      for (let j = -3; j <= 3; j++)
        b.b(
          wood,
          0x533721,
          x + s * (w * 0.5 + 0.34),
          y + j * 0.23,
          z + 0.326,
          0.45,
          0.048,
          0.072,
          a,
          0.23,
        );
      for (const dy of [-0.76, 0.76])
        b.b(metal, iron, x + s * (w * 0.5 + 0.32), y + dy, z + 0.319, 0.51, 0.068, 0.064, a);
    }
  }
  if ((q.seed + k) % 3 === 0 || q.gear === 'balcony') {
    b.b(wood, 0x75462d, x, y - 1, z + 0.43, w + 0.12, 0.39, 0.45);
    garland(b, q, x, y - 0.79, z + 0.48, w, k);
  }
}
// 工棚挑梁、花窗陽台、斜撐與拱券分別改變立面厚度。
function position(b, x, z, scale = 1) {
  const p = ([u, v, r]) => [x + u * scale, v * scale, z + r * scale];
  const add = (g, m, c, u, y, v, w, h, d, ...rot) =>
    b.add(g, m, c, ...p([u, y, v]), scale * w, scale * h, scale * d, ...rot);
  return {
    add,
    b: (...args) => add(box, ...args),
    beam: (m, c, u, v, w, d = w) => b.beam(m, c, p(u), p(v), w * scale, d * scale),
  };
}
function panelRow(b, q, width, base, top, door, work, close, mid, side) {
  const n = Math.max(1, Math.min(q.bays, Math.floor(width / 3.83))),
    bay = width / n;
  const slot = door ? Math.min(n - 1, Math.floor(((q.door + 0.5) * n) / q.bays)) : -1;
  const kit = work ? (slot < 0 || slot < n * 0.5 ? n - 1 : 0) : -1;
  const c = q.wood;
  if (!mid) {
    if (!base) b.b(limestone, 0xd6c7ab, 0, 0.43, 0.029, width, 0.76, 0.18);
    for (let j = 0; j <= n; j++) {
      const x = (j / n - 0.5) * width;
      b.b(wood, c, x, (top + base) / 2, 0.084, 0.176, top - base, 0.183);
      if (close && !base) b.b(limestone, 0xcdb591, x, 0.38, 0.075, 0.35, 0.74, 0.31);
    }
  }
  const floors =
    base === 0 ? 1 + Math.floor((top - 4.52) / 3.55) : Math.max(1, Math.floor((top - base) / 3.52));
  for (let l = 0; l < floors; l++) {
    const y = base === 0 ? (l === 0 ? 2.34 : 6.39 + (l - 1) * 3.62) : base + 1.76 + l * 3.57;
    if (y + 1.09 > top) continue;
    if ((l || base) && !mid) b.b(wood, c, 0, y - 1.58, 0.088, width + 0.15, 0.205, 0.29);
    for (let j = 0; j < n; j++) {
      const x = (j + 0.5 - n * 0.5) * bay,
        ground = base === 0 && !l;
      if (mid) {
        b.b(
          ground && slot === j ? wood : dim,
          ground && slot === j ? 0x9a6a42 : 0x4d6877,
          x,
          ground && slot === j ? 1.69 : y,
          0.038,
          2.17,
          ground && slot === j ? 3.37 : 2.13,
          0.105,
        );
        if (!(ground && slot === j)) b.b(wood, c, x, y, 0.012, 2.56, 2.52, 0.09);
        b.b(wood, 0xe6d3b2, x, y, 0.112, 0.112, 2.22, 0.1);
        continue;
      }
      if (ground && slot === j) {
        doorway(b, q, x, 0, top);
        if (close) doorCraft(b, q, x);
        continue;
      }
      if (ground && kit === j) {
        const fit = Math.min(1, (bay - 0.64) / 5.06);
        shadowFoot(b, x, 1.44 * fit, 4.65 * fit, 2.22 * fit);
        furnish(position(b, x, 0.32, fit), q, 0, 1.34, false);
        if (close) {
          b.b(wood, c, x, 3.81, 0.24, Math.min(4.89, bay - 0.21), 0.24, 0.37);
          if ([3, 6, 7].includes(q.model)) {
            const length = Math.min(bay - 0.28, 4.72);
            for (let k = 0; k < 9; k++)
              b.b(
                matte,
                k % 2 ? q.wood : 0xe5c99c,
                x + ((k - 4) * length) / 9,
                4.04,
                1.17,
                length / 9,
                0.071,
                2.43,
                0,
                0.24,
              );
            for (const s of [-1, 1])
              b.beam(
                wood,
                c,
                [x + s * length * 0.42, 3.12, 0.19],
                [x + s * length * 0.42, 3.86, 1.89],
                0.116,
              );
          } else if ([0, 1, 5].includes(q.model)) {
            for (let t = 0; t < 4; t++)
              b.b(wood, 0x704626, x, 2.1 + t * 0.35, 0.113, bay - 0.48, 0.23, 0.135);
          }
        }
        continue;
      }
      const index = l * 7 + j;
      if (y > 5 && !side && q.model !== 2 && j === (q.seed + l) % n && y + 1.53 < top) {
        oriel(b, q, x, y, Math.min(3.1, bay - 0.62), close);
      } else windowBay(b, q, x, y, 0, Math.min(2.36, bay * 0.49), index, close);
      if (close && q.model % 2 === 1 && y > 5) {
        for (const sign of [-1, 1])
          b.beam(
            wood,
            c,
            [x + sign * (bay * 0.5 - 0.09), y - 1.52, 0.121],
            [x + sign * (bay * 0.32), y - 0.79, 0.121],
            0.127,
          );
      }
    }
  }
  if (!mid && !base) {
    wear(b, q, width, slot, bay, close && !side);
    if (!side) shadowFoot(b, 0, 0.32, width, 0.86);
  }
  if (!close || mid || side) return;
  const edge = (slot === n - 1 ? -1 : 1) * (width / 2 - 0.105);
  b.add(post, bronze, 0x80644b, edge, (base + top) * 0.5, 0.252, 0.077, top - base - 0.14, 0.077);
  for (let y = base + 0.7; y < top - 0.45; y += 2.16)
    b.add(post, metal, iron, edge, y, 0.252, 0.104, 0.097, 0.104);
  for (let j = 0; j < Math.floor(width / 0.78); j++)
    b.b(wood, c, j * 0.78 - width * 0.5 + 0.43, top - 0.38, 0.188, 0.14, 0.18, 0.56);
  if (top > 7.15 && q.age > 38) {
    const phase = q.seed % 31;
    for (let j = 0; j < 3; j++)
      for (let l = 0; l < 3 + q.age / 19 - j; l++) {
        const y = top - 0.7 - l * 0.31,
          u = edge * 0.87 - Math.sign(edge) * j * 0.19 + 0.17 * sin(phase + l);
        b.add(
          spray,
          green,
          0x8fac60,
          u,
          y,
          0.42 + 0.063 * sin(l),
          0.75,
          0.84,
          0.59,
          j * 0.66,
          0.31,
          2.86,
        );
        if ((j + l) % 5 === 1) b.add(leaf, matte, 0xf5bc9e, u, y, 0.59, 0.092, 0.078, 0.112);
      }
  }
}
function decorate(b, q, dist, individual = true) {
  if (q.type === 4) {
    gardenTree(frame(b, q), q, true);
    return;
  }
  const close = dist < 32,
    mid = dist >= 56,
    a = q.type === 0 ? pi : 0,
    front = frame(b, q, a),
    back = frame(b, q, a + pi);
  const parts = volumes(q);
  for (const [j, v] of parts.entries()) {
    const { x, width, base, top, front: z } = v;
    const split = [3, 4, 6].includes(q.model);
    const entry = !base && j === 0,
      work = !base && (split ? j === 1 : j === 0);
    panelRow(position(front, x, z), q, width, base, top, entry, work, close, mid, false);
    if (q.type !== 0 || (individual && q.store < 0))
      panelRow(position(back, -x, q.depth * 0.5), q, width, base, top, entry, false, close, mid, false);
    if (dist < 42)
      for (const s of [-1, 1]) {
        if (Math.abs(x + s * width * 0.5 - s * q.width * 0.5) > 0.05) continue;
        const rotated = frame(b, q, a + (s * pi) / 2);
        const depth = q.depth * 0.5 + z;
        panelRow(
          position(rotated, s * (q.depth * 0.5 - z) * 0.5, q.width * 0.5),
          q,
          depth,
          base,
          top,
          false,
          false,
          false,
          dist > 32,
          true,
        );
      }
  }
  if (!mid) joinery(front, q, close);
}
function clear(g) {
  for (const o of g.children) o.dispose();
  g.clear();
}
export function neighborhoods(scene) {
  const foliage = group(scene),
    active = group(scene),
    blocksBatch = new Batch(),
    roads = new Batch(),
    trees = new Batch();
  const treeRefs = [], closeTrees = new Set();
  for (const q of town) {
    const f = frame(blocksBatch, q);
    if (q.type === 4) {
      const offset = trees.data.get(crownClump.id + '-' + verdure.id)?.items.length || 0;
      treeRefs.push([q, offset]);
      gardenTree(frame(trees, q), q, false);
      f.add(round, stone, 0xa58e64, 0, 0.03, 0, 2.67, 0.124, 2.67);
      continue;
    }
    shell(f, q);
  }
  for (const road of streetsOfWard()) {
    const b = frame(roads, road),
      { width: w, depth: d, curb } = road;
    if (curb) {
      b.b(pavement, 0xe9dcc6, 0, 0.025, 0, w, 0.05, d);
      for (let edge of [-1, 1]) b.b(stone, 0xd2c4a8, edge * (w / 2 + 0.06), 0.061, 0, 0.28, 0.078, d);
    } else b.b(pavement, 0xdfceb4, 0, 0.018, 0, w, 0.045, d);
  }
  blocksBatch.finish(scene, true);
  shutPorches(scene);
  roads.finish(scene, false);
  trees.finish(foliage, false);
  // 走近時換成近景樹的那幾株。其餘照常挑選，原始資料留在 whole。
  for (const m of foliage.children) {
    m.computeBoundingSphere();
    m.userData.whole = { matrix: m.instanceMatrix.array.slice(), color: m.instanceColor.array.slice() };
    m.userData.absent = new Uint8Array(m.count);
  }
  const compact = (m) => {
    const { matrix, color } = m.userData.whole;
    let n = 0, first = 0;
    const absent = m.userData.absent;
    for (let i = 0; i <= absent.length; i++) {
      if (i < absent.length && !absent[i]) continue;
      if (first < i) {
        m.instanceMatrix.array.set(matrix.subarray(first * 16, i * 16), n * 16);
        m.instanceColor.array.set(color.subarray(first * 3, i * 3), n * 3);
        n += i - first;
      }
      first = i + 1;
    }
    m.count = n;
    m.instanceMatrix.clearUpdateRanges();
    m.instanceColor.clearUpdateRanges();
    m.instanceMatrix.needsUpdate = m.instanceColor.needsUpdate = m.userData.stale = true;
  };
  let lastX = Infinity,
    lastZ = 0,
    key = '',
    wanted = null,
    queue = [];
  // 每棟樓按遠近各建一次就留著，走回來直接用。
  const lots = new Map(), near = nearbyLots();
  function choose(p, individual) {
    wanted = new Set();
    closeTrees.clear();
    queue = [];
    near(p.x, p.z, (n, d) => {
      const q = town[n];
      if (q.type === 4) closeTrees.add(q);
      const level = q.type === 4 ? 0 : d < 32 ? 0 : d < 42 ? 1 : d < 56 ? 2 : 3,
        name = n + '/' + level + (individual ? 'i' : '');
      wanted.add(name);
      if (!lots.has(name)) queue.push([name, q, d, individual, n]);
    });
    // 由近到遠。從尾端取用。
    queue.sort((a, b) => b[2] - a[2] || a[4] - b[4]);
  }
  function build([name, q, d, individual]) {
    const b = new Batch(),
      lot = group(active);
    decorate(b, q, d, individual);
    b.finish(lot, true);
    for (const child of lot.children) if (child.material === occlusion) child.castShadow = false;
    lot.visible = false;
    // 備妥以後不再移動，不必逐幀更新位置。
    lot.updateMatrixWorld(true);
    lot.updateMatrixWorld = () => {};
    lots.set(name, lot);
  }
  return (p, atlas, id) => {
    const visible = !atlas && p.y < 94 && Math.hypot(p.x, p.z) < 1135;
    active.visible = visible;
    if (!visible) {
      if (key) {
        for (const m of foliage.children) {
          m.userData.absent.fill(0);
          compact(m);
        }
        scenery.revision++;
        key = '';
        lastX = Infinity;
        wanted = null;
        queue = [];
        scenery.busy = false;
      }
      return;
    }
    const fresh = key !== id;
    if (fresh || Math.hypot(p.x - lastX, p.z - lastZ) >= 8) {
      lastX = p.x;
      lastZ = p.z;
      key = id;
      choose(p, id === 'town' || id === 'shop');
    }
    if (!wanted) return;
    // 進場時一次備齊。走動途中每幀只做幾毫秒，這段時間沿用原來的擺設。
    const end = performance.now() + 2.5;
    while (queue.length && (fresh || performance.now() < end)) build(queue.pop());
    scenery.busy = queue.length > 0;
    if (scenery.busy) return;
    for (const [name, lot] of lots) lot.visible = wanted.has(name);
    wanted = null;
    if (lots.size > 260)
      for (const [name, lot] of lots) {
        if (lot.visible || lots.size <= 200) continue;
        clear(lot);
        active.remove(lot);
        lots.delete(name);
      }
    if (fresh) scenery.revision++;
    else scenery.detail++;
    for (const m of foliage.children) {
      const gone = m.userData.absent.fill(0);
      for (const [i, [q, start]] of treeRefs.entries()) {
        if (!closeTrees.has(q)) continue;
        // 每批有自己的外殼，認頂點資料才知道是不是葉簇。
        if (m.geometry.attributes.position === crownClump.attributes.position) gone.fill(1, start, start + 8);
        else gone[i] = 1;
      }
      compact(m);
    }
  };
}
