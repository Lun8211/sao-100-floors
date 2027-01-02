// 醉狂猿人外形與動作。身體用距離場捏出來再轉成網格，自動綁 18 根骨頭；毛皮用多層短毛疊出來。
import * as THREE from 'three';

const TAU = Math.PI * 2,
  V = (x, y, z) => new THREE.Vector3(x, y, z),
  mix = (a, b, t) => a + (b - a) * t,
  clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
// 站姿骨架（公尺，面向 +Z，右手在 -X）
const J = {
  hips: [null, 0, 1.12, -0.1],
  spine: ['hips', 0, 1.42, -0.08],
  chest: ['spine', 0, 1.8, 0],
  neck: ['chest', 0, 2.12, 0.2],
  head: ['neck', 0, 2.28, 0.34],
  jaw: ['head', 0, 2.24, 0.42],
};
for (const [s, k] of [
  ['R', -1],
  ['L', 1],
])
  Object.assign(J, {
    ['arm' + s]: ['chest', k * 0.5, 2.0, 0.05],
    ['fore' + s]: ['arm' + s, k * 0.98, 1.5, 0.05],
    ['hand' + s]: ['fore' + s, k * 1.36, 1.0, 0.13],
    ['thigh' + s]: ['hips', k * 0.25, 1.08, -0.08],
    ['shin' + s]: ['thigh' + s, k * 0.4, 0.62, 0.08],
    ['foot' + s]: ['shin' + s, k * 0.42, 0.13, -0.04],
  });
const NAMES = Object.keys(J);
const FUR = 0,
  SKIN = 1,
  FACE = 2,
  NAIL = 3;

// 基本形：[骨頭, 起點, 終點, 起半徑, 終半徑, 融合量, 材質]
function shapes() {
  const s = [],
    add = (b, a, c, r, q = r, k = 0.1, m = FUR) => s.push({ b: NAMES.indexOf(b), a, c, r, q, k, m });
  add('hips', [-0.12, 1.12, -0.12], [0.12, 1.12, -0.12], 0.29);
  add('spine', [0, 1.38, 0.02], [0, 1.5, 0.02], 0.4, 0.38, 0.14);
  add('chest', [-0.24, 1.82, -0.02], [0.24, 1.82, -0.02], 0.36, 0.36, 0.14);
  add('chest', [0, 2.06, -0.14], [0, 1.7, -0.2], 0.27, 0.26, 0.16);
  for (const k of [-1, 1]) add('chest', [k * 0.12, 1.84, 0.24], [k * 0.3, 1.88, 0.2], 0.19, 0.17, 0.05, SKIN);
  add('spine', [0, 1.42, 0.27], [0, 1.58, 0.27], 0.17, 0.15, 0.09, SKIN);
  add('neck', [0, 2.02, 0.02], [0, 2.26, 0.26], 0.27, 0.2, 0.1);
  add('head', [0, 2.42, 0.32], [0, 2.38, 0.36], 0.2, 0.19, 0.05);
  add('head', [0, 2.6, 0.22], [0, 2.52, 0.36], 0.09, 0.1, 0.09);
  add('head', [-0.14, 2.455, 0.5], [0, 2.43, 0.55], 0.055, 0.062, 0.035, FACE);
  add('head', [0.14, 2.455, 0.5], [0, 2.43, 0.55], 0.055, 0.062, 0.035, FACE);
  add('head', [0, 2.37, 0.5], [0, 2.3, 0.57], 0.115, 0.125, 0.05, FACE);
  add('head', [-0.07, 2.27, 0.61], [0.07, 2.27, 0.61], 0.082, 0.082, 0.04, FACE);
  for (const k of [-1, 1]) {
    add('head', [k * 0.035, 2.345, 0.655], [k * 0.06, 2.34, 0.63], 0.036, 0.03, 0.02, FACE);
    add('head', [k * 0.12, 2.37, 0.46], [k * 0.14, 2.32, 0.42], 0.07, 0.07, 0.04, FACE);
    add('head', [k * 0.22, 2.44, 0.3], [k * 0.25, 2.4, 0.29], 0.055, 0.045, 0.02, FACE);
  }
  add('jaw', [-0.06, 2.165, 0.56], [0.06, 2.165, 0.56], 0.078, 0.078, 0.022, FACE);
  add('jaw', [0, 2.16, 0.46], [0, 2.18, 0.36], 0.1, 0.12, 0.04);
  for (const [S, k] of [
    ['R', -1],
    ['L', 1],
  ]) {
    const p = (n) => J[n + S].slice(1),
      [sh, el, wr] = [p('arm'), p('fore'), p('hand')];
    add('arm' + S, sh, mix3(sh, el, 0.35), 0.25, 0.2, 0.13);
    add('arm' + S, mix3(sh, el, 0.3), el, 0.205, 0.145, 0.06);
    add('fore' + S, el, mix3(el, wr, 0.45), 0.155, 0.185, 0.07);
    add('fore' + S, mix3(el, wr, 0.45), wr, 0.18, 0.1, 0.06);
    const h = 'hand' + S,
      d = [k * 0.6, -0.8, 0.06],
      o = (t, z, n = 0) => [wr[0] + d[0] * t + k * -0.8 * n, wr[1] + d[1] * t - 0.6 * n, wr[2] + z];
    add(h, o(0.02, -0.03), o(0.17, -0.03), 0.09, 0.1, 0.05, SKIN);
    add(h, o(0.03, 0.06), o(0.17, 0.06), 0.085, 0.09, 0.04, SKIN);
    for (let f = 0; f < 4; f++) {
      const z = -0.095 + f * 0.068,
        l = [0.22, 0.25, 0.25, 0.23][f];
      add(h, o(l, z), o(l + 0.055, z, 0.075), 0.041, 0.037, 0.016, SKIN);
      add(h, o(l + 0.055, z, 0.075), o(l - 0.02, z, 0.15), 0.037, 0.032, 0.012, SKIN);
    }
    add(h, o(0.07, 0.13, 0.03), o(0.15, 0.13, 0.13), 0.046, 0.038, 0.02, SKIN);
    const [th, kn, an] = [p('thigh'), p('shin'), p('foot')];
    add('thigh' + S, th, kn, 0.245, 0.165, 0.09);
    add('shin' + S, kn, an, 0.16, 0.098, 0.06);
    add('foot' + S, [an[0], 0.1, an[2] - 0.05], [an[0] + k * 0.03, 0.075, an[2] + 0.26], 0.1, 0.085, 0.04, SKIN);
    for (let f = 0; f < 4; f++)
      add(
        'foot' + S,
        [an[0] + k * (0.085 - f * 0.055), 0.055, an[2] + 0.28],
        [an[0] + k * (0.095 - f * 0.055), 0.045, an[2] + 0.36],
        0.036,
        0.032,
        0.012,
        SKIN,
      );
    add(
      'foot' + S,
      [an[0] - k * 0.09, 0.06, an[2] + 0.1],
      [an[0] - k * 0.17, 0.05, an[2] + 0.2],
      0.045,
      0.04,
      0.03,
      SKIN,
    );
  }
  return s;
}
function mix3(a, b, t) {
  return [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];
}
function capsule(s, x, y, z) {
  const bx = s.c[0] - s.a[0],
    by = s.c[1] - s.a[1],
    bz = s.c[2] - s.a[2],
    px = x - s.a[0],
    py = y - s.a[1],
    pz = z - s.a[2],
    t = clamp((px * bx + py * by + pz * bz) / (bx * bx + by * by + bz * bz || 1));
  return Math.hypot(px - bx * t, py - by * t, pz - bz * t) - mix(s.r, s.q, t);
}
// 眼窩、鼻孔、嘴縫用挖的
const CUTS = [
  [-0.085, 2.392, 0.545, 0.036],
  [0.085, 2.392, 0.545, 0.036],
  [-0.034, 2.335, 0.695, 0.017],
  [0.034, 2.335, 0.695, 0.017],
];

let shared = null;
function buildBody() {
  // naive surface nets
  const S = shapes(),
    cell = 0.034,
    lo = [-1.75, -0.04, -0.64],
    n = [104, 84, 44],
    [nx, ny, nz] = n,
    field = new Float32Array(nx * ny * nz),
    id = (i, j, k) => i + nx * (j + ny * k);
  for (const s of S) {
    const m = Math.max(s.r, s.q) + 0.34;
    s.lo = [0, 1, 2].map((k) => Math.min(s.a[k], s.c[k]) - m);
    s.hi = [0, 1, 2].map((k) => Math.max(s.a[k], s.c[k]) + m);
  }
  const at = (x, y, z) => {
    let d = 0.3;
    for (const s of S) {
      if (x < s.lo[0] || y < s.lo[1] || z < s.lo[2] || x > s.hi[0] || y > s.hi[1] || z > s.hi[2]) continue;
      const e = capsule(s, x, y, z),
        h = Math.max(s.k - Math.abs(d - e), 0) / s.k;
      d = Math.min(d, e) - h * h * s.k * 0.25;
    }
    for (const c of CUTS) d = Math.max(d, c[3] - Math.hypot(x - c[0], y - c[1], z - c[2]));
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
    si = new Uint16Array(N * 4),
    sw = new Float32Array(N * 4),
    fur = new Float32Array(N),
    c = new THREE.Color(),
    e = 0.012;
  const noise = (x, y, z) => Math.sin(x * 9.1 + y * 5.3) * Math.sin(y * 8.7 - z * 6.1) * Math.sin(z * 9.9 + x * 4.2);
  for (let v = 0; v < N; v++) {
    const x = pos[v * 3],
      y = pos[v * 3 + 1],
      z = pos[v * 3 + 2],
      g = [at(x + e, y, z) - at(x - e, y, z), at(x, y + e, z) - at(x, y - e, z), at(x, y, z + e) - at(x, y, z - e)],
      l = Math.hypot(...g) || 1;
    nor.set([g[0] / l, g[1] / l, g[2] / l], v * 3);
    const w = new Float32Array(NAMES.length),
      m = [0, 0, 0, 0];
    for (const s of S) {
      const d = capsule(s, x, y, z);
      w[s.b] = Math.max(w[s.b], Math.exp(-Math.max(d, 0) / 0.038));
      m[s.m] = Math.max(m[s.m], Math.exp(-Math.max(d + (s.m ? 0 : 0.012), 0) / 0.016));
    }
    const top = [...w.keys()].sort((a, b) => w[b] - w[a]).slice(0, 4),
      sum = top.reduce((q, b) => q + w[b], 0);
    top.forEach((b, q) => {
      si[v * 4 + q] = b;
      sw[v * 4 + q] = w[b] / sum;
    });
    const total = m[0] + m[1] + m[2] + 1e-6,
      hair = m[0] / total,
      face = m[2] / total,
      shade = 0.86 + noise(x * 2, y * 2, z * 2) * 0.3;
    fur[v] = clamp((hair - 0.35) * 1.8);
    c.set('#611a16')
      .lerp(new THREE.Color('#351010'), clamp(0.5 - (g[2] / l) * 0.3 + (y > 2 ? 0.15 : 0)))
      .multiplyScalar(shade);
    const skin = new THREE.Color(face > 0.5 ? '#6d4a40' : '#4a3630').multiplyScalar(
      0.9 + noise(x * 5, y * 5, z * 5) * 0.35,
    );
    if (Math.abs(z - 0.6) < 0.1 && y > 2.2 && y < 2.25) skin.multiplyScalar(0.4); // 嘴縫
    if (face > 0.5 && z > 0.6) skin.lerp(new THREE.Color('#7d3f38'), 0.35); // 酒醉泛紅的口鼻
    c.lerp(skin, 1 - fur[v]);
    col.set([c.r, c.g, c.b], v * 3);
  }
  const body = new THREE.BufferGeometry();
  body.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  body.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  body.setAttribute('color', new THREE.BufferAttribute(col, 3));
  body.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4));
  body.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4));
  body.setIndex(index);
  // 短毛：把毛皮區往外疊 LAYERS 層，越外層越稀、越往下垂。
  const LAYERS = 7,
    len = 0.085,
    pick = [];
  for (let q = 0; q < index.length; q += 3)
    if (fur[index[q]] > 0.15 && fur[index[q + 1]] > 0.15 && fur[index[q + 2]] > 0.15)
      pick.push(index[q], index[q + 1], index[q + 2]);
  const used = new Map(),
    order = [];
  for (const v of pick)
    if (!used.has(v)) {
      used.set(v, order.length);
      order.push(v);
    }
  const M = order.length,
    P = new Float32Array(M * LAYERS * 3),
    B = new Float32Array(M * LAYERS * 4),
    NN = new Float32Array(M * LAYERS * 3),
    C = new Float32Array(M * LAYERS * 3),
    SI = new Uint16Array(M * LAYERS * 4),
    SW = new Float32Array(M * LAYERS * 4),
    I = new Uint32Array(pick.length * LAYERS);
  for (let L = 0; L < LAYERS; L++) {
    const h = (L + 1) / LAYERS;
    order.forEach((v, q) => {
      const o = L * M + q,
        x = pos[v * 3],
        y = pos[v * 3 + 1],
        z = pos[v * 3 + 2],
        a = nor[v * 3],
        b = nor[v * 3 + 1],
        d = nor[v * 3 + 2],
        long = len * fur[v] * (y > 1.6 && Math.abs(x) > 0.3 ? 1.25 : 1) * h,
        drop = long * h * 0.75;
      P.set([x + a * long, y + b * long - drop, z + d * long], o * 3);
      B.set([x, y, z, h], o * 4);
      NN.set([a, b, d], o * 3);
      const k = mix(0.45, 1.5, h);
      C.set([col[v * 3] * k, col[v * 3 + 1] * k, col[v * 3 + 2] * k], o * 3);
      for (let u = 0; u < 4; u++) {
        SI[o * 4 + u] = si[v * 4 + u];
        SW[o * 4 + u] = sw[v * 4 + u];
      }
    });
    pick.forEach((v, q) => {
      I[L * pick.length + q] = L * M + used.get(v);
    });
  }
  const coat = new THREE.BufferGeometry();
  coat.setAttribute('position', new THREE.BufferAttribute(P, 3));
  coat.setAttribute('strand', new THREE.BufferAttribute(B, 4));
  coat.setAttribute('normal', new THREE.BufferAttribute(NN, 3));
  coat.setAttribute('color', new THREE.BufferAttribute(C, 3));
  coat.setAttribute('skinIndex', new THREE.BufferAttribute(SI, 4));
  coat.setAttribute('skinWeight', new THREE.BufferAttribute(SW, 4));
  coat.setIndex(new THREE.BufferAttribute(I, 1));
  return { body, coat };
}
function clubGeometry() {
  const pts = [],
    uv = [],
    idx = [],
    rings = 26,
    seg = 14;
  for (let i = 0; i <= rings; i++) {
    const t = i / rings,
      z = -0.32 + t * 1.75,
      r = mix(0.05, 0.135, Math.pow(t, 1.3)) * (t > 0.96 ? 0.7 : 1);
    for (let j = 0; j <= seg; j++) {
      const a = (j / seg) * TAU,
        k = 1 + Math.sin(a * 3 + z * 6) * 0.08 + Math.max(0, Math.sin(z * 13 + a * 2)) ** 6 * 0.42 * t;
      pts.push(Math.cos(a) * r * k + Math.sin(z * 2.2) * 0.04, Math.sin(a) * r * k + Math.sin(z * 3) * 0.02, z);
      uv.push(j / seg, z * 0.6);
    }
  }
  for (let i = 0; i < rings; i++)
    for (let j = 0; j < seg; j++) {
      const a = i * (seg + 1) + j,
        b = a + seg + 1;
      idx.push(a, a + 1, b, b, a + 1, b + 1);
    }
  const end = pts.length / 3;
  pts.push(Math.sin(1.43 * 2.2) * 0.04, 0, 1.44);
  uv.push(0.5, 0.9);
  for (let j = 0; j < seg; j++) idx.push(rings * (seg + 1) + j, rings * (seg + 1) + j + 1, end);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('color', new THREE.Float32BufferAttribute(new Array(pts.length).fill(1), 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}
function gourdGeometry() {
  const p = [
    [0, -0.5],
    [0.09, -0.49],
    [0.155, -0.42],
    [0.165, -0.34],
    [0.12, -0.25],
    [0.07, -0.205],
    [0.085, -0.16],
    [0.1, -0.12],
    [0.075, -0.06],
    [0.035, -0.03],
    [0.03, 0.0],
    [0.042, 0.005],
    [0.0, 0.01],
  ];
  return new THREE.LatheGeometry(new THREE.SplineCurve(p.map((q) => new THREE.Vector2(...q))).getPoints(40), 22);
}

// 姿勢：骨頭 → 相對站姿的轉角（X 負＝往前抬）
const rest = {
  armR: [-0.12, 0, 0.62],
  armL: [-0.25, 0, -0.62],
  foreR: [-0.45, 0, 0.1],
  foreL: [-0.95, 0, -0.1],
  handR: [0.55, 0, 0],
  spine: [0.1, 0, 0],
  chest: [0.14, 0, 0],
  neck: [-0.16, 0, 0],
  thighR: [-0.22, 0, 0],
  thighL: [-0.22, 0, 0],
  shinR: [0.4, 0, 0],
  shinL: [0.4, 0, 0],
  footR: [-0.18, 0, 0],
  footL: [-0.18, 0, 0],
};
const POSE = {
  lift: {
    armR: [-2.75, 0, 0.35],
    foreR: [-0.85, 0, 0],
    handR: [0.1, 0, 0],
    armL: [-0.7, 0, -0.75],
    spine: [-0.2, 0.18, 0],
    chest: [-0.24, 0.12, 0],
    neck: [0.2, 0, 0],
    jaw: [0.4, 0, 0],
  },
  smash: {
    armR: [-0.75, 0, 0.5],
    foreR: [-0.12, 0, 0],
    handR: [1.05, 0, 0],
    armL: [0.5, 0, -0.9],
    spine: [0.55, -0.12, 0],
    chest: [0.42, -0.1, 0],
    neck: [-0.55, 0, 0],
    thighR: [-0.75, 0, 0],
    shinR: [0.95, 0, 0],
    thighL: [0.15, 0, 0],
    jaw: [0.45, 0, 0],
  },
  coil: {
    armR: [-1.0, -1.15, 0.05],
    foreR: [-0.35, 0, 0],
    handR: [1.1, 0, 0],
    armL: [-0.9, 0, -0.35],
    spine: [0.22, -0.65, 0],
    chest: [0.12, -0.6, 0],
    neck: [0, 0.85, 0],
    thighL: [-0.6, 0, 0],
    shinL: [0.6, 0, 0],
    jaw: [0.2, 0, 0],
  },
  swing: {
    armR: [-1.15, 0.95, 0.25],
    foreR: [-0.12, 0, 0],
    handR: [1.1, 0, 0],
    armL: [0.3, 0, -1.0],
    spine: [0.25, 0.6, 0],
    chest: [0.15, 0.6, 0],
    neck: [0, -0.7, 0],
    thighR: [-0.6, 0, 0],
    shinR: [0.6, 0, 0],
    jaw: [0.4, 0, 0],
  },
  drink: {
    armL: [-2.92, 1.3, -1.24],
    foreL: [0.09, 1.38, 1.67],
    armR: [0.1, 0, 0.7],
    spine: [-0.16, 0, 0],
    chest: [-0.22, 0, 0],
    neck: [-0.4, 0, 0],
    head: [-0.22, 0, 0],
    jaw: [0.45, 0, 0],
  },
  beatA: {
    armR: [-1.05, 0.9, 0.35],
    foreR: [-1.75, 0, 0],
    armL: [-0.6, -0.4, -0.9],
    foreL: [-1.1, 0, 0],
    spine: [-0.12, 0, 0],
    chest: [-0.28, 0, 0],
    neck: [-0.3, 0, 0],
    jaw: [0.65, 0, 0],
  },
  hurt: {
    armR: [0.4, 0, 0.9],
    armL: [0.4, 0, -0.9],
    spine: [-0.3, 0.2, 0.1],
    chest: [-0.3, 0.2, 0],
    neck: [0.35, 0.3, 0.1],
    thighR: [-0.5, 0, 0],
    shinR: [0.9, 0, 0],
    jaw: [0.35, 0, 0],
  },
  fall: {
    armR: [-0.4, 0, -0.3],
    armL: [-0.4, 0, 0.3],
    foreR: [-0.3, 0, 0],
    spine: [0.15, 0, 0],
    neck: [0.3, 0.6, 0],
    thighR: [-0.25, 0, 0],
    thighL: [0.1, 0, 0],
    shinR: [0.5, 0, 0],
    shinL: [0.25, 0, 0],
    jaw: [0.3, 0, 0],
  },
};
POSE.beatB = {
  ...POSE.beatA,
  armL: [-1.05, -0.9, -0.35],
  foreL: [-1.75, 0, 0],
  armR: [-0.6, 0.4, 0.9],
  foreR: [-1.1, 0, 0],
};

export function createApe({ bark, patch }) {
  shared ||= buildBody();
  const flash = { value: 0 },
    group = new THREE.Group(),
    bones = {},
    list = NAMES.map((n) => {
      const b = new THREE.Bone();
      b.name = n;
      bones[n] = b;
      const [p, x, y, z] = J[n];
      if (p) {
        const q = J[p];
        b.position.set(x - q[1], y - q[2], z - q[3]);
        bones[p].add(b);
      } else b.position.set(x, y, z);
      return b;
    });
  const glow = (m) => {
    const before = m.onBeforeCompile,
      key = m.customProgramCacheKey;
    m.onBeforeCompile = (s, r) => {
      before.call(m, s, r);
      s.uniforms.uFlash = flash;
      s.fragmentShader =
        'uniform float uFlash;\n' +
        s.fragmentShader.replace(
          '#include <opaque_fragment>',
          'outgoingLight = mix(outgoingLight, vec3(1.,.72,.55), uFlash * .55);\n#include <opaque_fragment>',
        );
    };
    m.customProgramCacheKey = () => key.call(m) + 'ape';
    return m;
  };
  const skin = glow(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.78 })),
    hair = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, side: THREE.DoubleSide });
  hair.onBeforeCompile = (s) => {
    s.vertexShader =
      'attribute vec4 strand; varying vec4 vStrand;\n' +
      s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvStrand = strand;');
    s.fragmentShader =
      'varying vec4 vStrand;\nfloat hash3(vec3 p){ p = fract(p * .3183 + .1); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }\n' +
      s.fragmentShader.replace(
        '#include <clipping_planes_fragment>',
        '#include <clipping_planes_fragment>\n{ vec3 q = vStrand.xyz * vec3(78., 46., 78.), c = floor(q); float keep = hash3(c); float r = length((fract(q) - .5) * vec3(1., .45, 1.)); if (keep < vStrand.w * .92 || r > mix(.78, .3, vStrand.w)) discard; }',
      );
  };
  hair.customProgramCacheKey = () => 'ape-hair';
  glow(hair);
  if (patch) {
    patch(skin);
    patch(hair);
  }
  const skeleton = new THREE.Skeleton(list),
    body = new THREE.SkinnedMesh(shared.body, skin),
    coat = new THREE.SkinnedMesh(shared.coat, hair);
  group.add(list[0], body, coat);
  group.updateMatrixWorld(true);
  skeleton.calculateInverses();
  body.bind(skeleton);
  coat.bind(skeleton);
  body.castShadow = body.receiveShadow = coat.receiveShadow = true;
  body.frustumCulled = coat.frustumCulled = false;
  const own = [skin, hair],
    mat = (o) => {
      const m = new THREE.MeshStandardMaterial(o);
      own.push(m);
      return m;
    },
    geo = [],
    hang = (bone, g, m, x, y, z) => {
      geo.push(g);
      const o = new THREE.Mesh(g, m);
      o.position.set(x, y, z);
      o.castShadow = true;
      bones[bone].add(o);
      return o;
    };
  const eye = mat({ color: '#e9b43c', emissive: '#c96f16', emissiveIntensity: 0.55, roughness: 0.25 }),
    pupil = mat({ color: '#0d0604', roughness: 0.2 }),
    ivory = mat({ color: '#d8c79c', roughness: 0.5 });
  for (const k of [-1, 1]) {
    hang('head', new THREE.SphereGeometry(0.026, 14, 10), eye, k * 0.088, 0.112, 0.2);
    hang('head', new THREE.SphereGeometry(0.011, 10, 8), pupil, k * 0.086, 0.11, 0.2185);
    hang('jaw', new THREE.ConeGeometry(0.017, 0.08, 8), ivory, k * 0.07, 0.012, 0.25);
    const f = hang('head', new THREE.ConeGeometry(0.016, 0.075, 8), ivory, k * 0.042, -0.075, 0.33);
    f.rotation.x = Math.PI;
  }
  hang(
    'handR',
    clubGeometry(),
    mat({ map: bark.map, normalMap: bark.normalMap, roughness: 0.9, color: '#c2a27c' }),
    -0.1,
    -0.2,
    0,
  );
  const jug = new THREE.Group();
  jug.position.set(0.09, -0.2, 0);
  bones.handL.add(jug);
  const jugMat = mat({ color: '#a8662c', roughness: 0.38 }),
    ropeMat = mat({ color: '#b79a62', roughness: 1 });
  const drop = 0.17;
  for (const [g, m, y] of [
    [gourdGeometry(), jugMat, -drop],
    [new THREE.CylinderGeometry(0.011, 0.011, drop, 6), ropeMat, -drop / 2],
    [new THREE.TorusGeometry(0.075, 0.017, 7, 18).rotateX(Math.PI / 2), ropeMat, -drop - 0.2],
    [new THREE.CylinderGeometry(0.026, 0.022, 0.05, 9), mat({ color: '#5b3a1e' }), -drop + 0.02],
  ]) {
    geo.push(g);
    const o = new THREE.Mesh(g, m);
    o.position.y = y;
    o.castShadow = true;
    jug.add(o);
  }

  const goal = new THREE.Euler(0, 0, 0, 'XYZ'),
    q = new THREE.Quaternion(),
    pq = new THREE.Quaternion(),
    tilt = new THREE.Quaternion();
  let walk = Math.random() * 6,
    swing = 0,
    swingV = 0,
    clock = Math.random() * 9,
    down = 0;
  function animate(dt, a) {
    clock += dt;
    flash.value = Math.max(0, flash.value - dt * 7);
    const run = clamp(a.speed / 7),
      going = clamp(a.speed / 1.2);
    walk += dt * (2.2 + a.speed * 1.05) * going;
    const rate = a.gourd ? 1 : 1.15,
      t = a.t * rate;
    let pose = null,
      blend = 1,
      snap = 9,
      sipping = 0;
    if (a.state === 'slam') {
      pose = t < 0.86 ? POSE.lift : POSE.smash;
      snap = t < 0.86 ? 8 : 30;
      if (t > 1.2) snap = 7;
    } else if (a.state === 'sweep') {
      pose = t < 0.94 ? POSE.coil : POSE.swing;
      snap = t < 0.94 ? 7 : 26;
    } else if (a.state === 'sip') {
      pose = POSE.drink;
      snap = 6;
      sipping = clamp((a.t - 0.35) * 2.2);
    } else if (a.state === 'roar') {
      pose = Math.floor(a.t * 7) % 2 ? POSE.beatA : POSE.beatB;
      snap = 16;
    } else if (a.state === 'stagger') {
      pose = POSE.hurt;
      snap = a.t < 0.3 ? 20 : 5;
      blend = 1;
    } else if (a.state === 'dead') {
      pose = POSE.fall;
      snap = 5;
    }
    const s = Math.sin(walk),
      c = Math.cos(walk),
      drunk = Math.sin(clock * 1.25),
      k = 1 - Math.exp(-snap * dt);
    for (const n of NAMES) {
      const r = rest[n] || [0, 0, 0],
        p = pose?.[n];
      let x = p ? mix(r[0], p[0], blend) : r[0],
        y = p ? p[1] : r[1],
        z = p ? p[2] : r[2];
      if (a.state !== 'dead') {
        if (!pose || !p) {
          const side = n.endsWith('R') ? 1 : -1;
          if (n.startsWith('thigh')) x -= s * side * (0.45 + run * 0.4) * going;
          if (n.startsWith('shin')) x += Math.max(0, c * side) * (0.6 + run * 0.6) * going;
          if (n.startsWith('arm')) x += s * side * (0.35 + run * 0.35) * going;
        }
        if (n === 'spine') {
          z += drunk * 0.055;
          x += run * 0.42 + Math.sin(clock * 1.9) * 0.02;
        }
        if (n === 'chest') {
          z -= drunk * 0.03;
          y += s * 0.09 * going;
        }
        if (n === 'neck') {
          x -= run * 0.4;
          z += Math.sin(clock * 0.9 + 1) * 0.07;
        }
        if (n === 'jaw') x += 0.16 + Math.max(0, Math.sin(clock * 2.1)) * 0.06;
      }
      goal.set(x, y, z);
      bones[n].quaternion.slerp(q.setFromEuler(goal), k);
    }
    down += ((a.state === 'dead' ? 1 : 0) - down) * Math.min(1, dt * (a.state === 'dead' ? 3.4 : 9));
    const root = bones.hips;
    root.position.y = mix(
      1.12 - 0.05 + Math.abs(c) * 0.07 * going - (a.state === 'slam' && t > 0.86 ? 0.14 : 0),
      0.36,
      down,
    );
    root.position.z = mix(-0.1, 0.55, down);
    root.quaternion.premultiply(tilt.setFromAxisAngle(V(1, 0, 0), 0));
    if (down > 0.01) root.quaternion.setFromAxisAngle(V(1, 0, 0), down * 1.45);
    // 葫蘆壺靠重力垂著擺；喝的時候轉到嘴邊。
    jug.visible = a.gourd;
    swingV += (-swing * 42 - swingV * 2.2 + s * a.speed * 2.4 + drunk * 1.2) * dt;
    swing = clamp(swing + swingV * dt, -0.8, 0.8);
    group.updateMatrixWorld(true);
    bones.handL.getWorldQuaternion(pq).invert();
    goal.set(swing * (1 - sipping) + sipping * 2.5, 0, swing * 0.5 * (1 - sipping));
    group.getWorldQuaternion(q);
    jug.quaternion.copy(pq).multiply(q).multiply(tilt.setFromEuler(goal));
  }
  return {
    group,
    bones,
    jug,
    animate,
    hit() {
      flash.value = 1;
    },
    far(on) {
      coat.visible = !on;
    },
    mouth: (out) => bones.jaw.getWorldPosition(out),
    dispose() {
      group.removeFromParent();
      skeleton.dispose();
      own.forEach((m) => m.dispose());
      geo.forEach((g) => g.dispose());
    },
  };
}
export const apeStats = () => ({ body: shared.body.index.count / 3, coat: shared.coat.index.count / 3 });
