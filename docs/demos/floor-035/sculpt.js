// 用距離場捏形狀再轉成網格（尼可拉斯的身體、臉、手、袋子共用）。
import * as THREE from 'three';
const mix = (a, b, t) => a + (b - a) * t,
  clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export function capsule(s, x, y, z) {
  const bx = s.c[0] - s.a[0],
    by = s.c[1] - s.a[1],
    bz = s.c[2] - s.a[2],
    px = x - s.a[0],
    py = y - s.a[1],
    pz = z - s.a[2],
    t = clamp((px * bx + py * by + pz * bz) / (bx * bx + by * by + bz * bz || 1));
  return Math.hypot(px - bx * t, py - by * t, pz - bz * t) - mix(s.r, s.q, t);
}
// shapes：[{ a, c 兩端, r, q 兩端半徑, k 融合量, b 骨頭編號, m 材質編號 }]；cuts：[x,y,z,r] 往內挖。
// paint(x, y, z, 法線, 材質編號) 回傳 THREE.Color。bones > 0 時一併算出骨頭權重。
export function sculpt({ shapes, cuts = [], cell, paint, bones = 0, soft = 0.05, uv = 1.4 }) {
  const lo = [1e9, 1e9, 1e9],
    hi = [-1e9, -1e9, -1e9];
  for (const s of shapes) {
    const R = Math.max(s.r, s.q);
    s.lo = [0, 1, 2].map((k) => Math.min(s.a[k], s.c[k]) - R - 0.34);
    s.hi = [0, 1, 2].map((k) => Math.max(s.a[k], s.c[k]) + R + 0.34);
    for (let k = 0; k < 3; k++) {
      lo[k] = Math.min(lo[k], s.lo[k] + 0.34 - cell * 3);
      hi[k] = Math.max(hi[k], s.hi[k] - 0.34 + cell * 3);
    }
  }
  const [nx, ny, nz] = [0, 1, 2].map((k) => Math.ceil((hi[k] - lo[k]) / cell) + 1),
    field = new Float32Array(nx * ny * nz),
    id = (i, j, k) => i + nx * (j + ny * k);
  const at = (x, y, z) => {
    let d = 0.3;
    for (const s of shapes) {
      if (x < s.lo[0] || y < s.lo[1] || z < s.lo[2] || x > s.hi[0] || y > s.hi[1] || z > s.hi[2]) continue;
      const e = capsule(s, x, y, z),
        h = Math.max(s.k - Math.abs(d - e), 0) / s.k;
      d = Math.min(d, e) - h * h * s.k * 0.25;
    }
    for (const c of cuts) d = Math.max(d, c[3] - Math.hypot(x - c[0], y - c[1], z - c[2]));
    return d;
  };
  for (let k = 0; k < nz; k++)
    for (let j = 0; j < ny; j++)
      for (let i = 0; i < nx; i++) field[id(i, j, k)] = at(lo[0] + i * cell, lo[1] + j * cell, lo[2] + k * cell);
  const pos = [],
    vert = new Int32Array(nx * ny * nz).fill(-1),
    index = [];
  for (let k = 0; k < nz - 1; k++)
    for (let j = 0; j < ny - 1; j++)
      for (let i = 0; i < nx - 1; i++) {
        let c = 0,
          x = 0,
          y = 0,
          z = 0;
        const f = (a, b, q) => field[id(i + a, j + b, k + q)];
        const edge = (a, b, q, a2, b2, q2) => {
          const p = f(a, b, q),
            r = f(a2, b2, q2);
          if (p < 0 === r < 0) return;
          const t = p / (p - r);
          x += a + (a2 - a) * t;
          y += b + (b2 - b) * t;
          z += q + (q2 - q) * t;
          c++;
        };
        for (let a = 0; a < 2; a++)
          for (let b = 0; b < 2; b++) {
            edge(0, a, b, 1, a, b);
            edge(a, 0, b, a, 1, b);
            edge(a, b, 0, a, b, 1);
          }
        if (c) {
          vert[id(i, j, k)] = pos.length / 3;
          pos.push(lo[0] + (i + x / c) * cell, lo[1] + (j + y / c) * cell, lo[2] + (k + z / c) * cell);
        }
      }
  const quad = (a, b, c, d, flip) => {
    if (Math.min(a, b, c, d) < 0) return;
    flip ? index.push(a, c, b, b, c, d) : index.push(a, b, c, b, d, c);
  };
  for (let k = 1; k < nz - 1; k++)
    for (let j = 1; j < ny - 1; j++)
      for (let i = 1; i < nx - 1; i++) {
        const s = field[id(i, j, k)] < 0;
        if (s !== field[id(i + 1, j, k)] < 0)
          quad(vert[id(i, j - 1, k - 1)], vert[id(i, j, k - 1)], vert[id(i, j - 1, k)], vert[id(i, j, k)], !s);
        if (s !== field[id(i, j + 1, k)] < 0)
          quad(vert[id(i - 1, j, k - 1)], vert[id(i, j, k - 1)], vert[id(i - 1, j, k)], vert[id(i, j, k)], s);
        if (s !== field[id(i, j, k + 1)] < 0)
          quad(vert[id(i - 1, j - 1, k)], vert[id(i, j - 1, k)], vert[id(i - 1, j, k)], vert[id(i, j, k)], !s);
      }
  const N = pos.length / 3,
    nor = new Float32Array(N * 3),
    col = new Float32Array(N * 3),
    tex = new Float32Array(N * 2),
    si = new Uint16Array(N * 4),
    sw = new Float32Array(N * 4),
    e = cell * 0.4;
  for (let v = 0; v < N; v++) {
    const x = pos[v * 3],
      y = pos[v * 3 + 1],
      z = pos[v * 3 + 2],
      g = [at(x + e, y, z) - at(x - e, y, z), at(x, y + e, z) - at(x, y - e, z), at(x, y, z + e) - at(x, y, z - e)],
      l = Math.hypot(...g) || 1,
      n = g.map((q) => q / l);
    nor.set(n, v * 3);
    tex.set([(x + z * 0.7) * uv, y * uv], v * 2);
    const w = new Float32Array(Math.max(1, bones));
    let near = 1e9,
      m = 0;
    for (const s of shapes) {
      const d = capsule(s, x, y, z);
      if (bones) w[s.b] = Math.max(w[s.b], Math.exp(-Math.max(d, 0) / soft));
      if (d < near) {
        near = d;
        m = s.m || 0;
      }
    }
    if (bones) {
      const top = [...w.keys()].sort((a, b) => w[b] - w[a]).slice(0, 4),
        sum = top.reduce((q, b) => q + w[b], 0) || 1;
      top.forEach((b, q) => {
        si[v * 4 + q] = b;
        sw[v * 4 + q] = w[b] / sum;
      });
    }
    const c = paint(x, y, z, n, m);
    col.set([c.r, c.g, c.b], v * 3);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(tex, 2));
  if (bones) {
    geo.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4));
    geo.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4));
  }
  geo.setIndex(index);
  return geo;
}
