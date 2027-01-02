// 背教者尼可拉斯的外形與動作。形象與色號照 floors/floor-035/boss.md「外觀與登場」。面向 +Z，右手在 -X，身高約 4.2 公尺。
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { sculpt } from './sculpt.js';
import { tube } from './forest.js';
import { mulberry32 } from './warp.js';

const TAU = Math.PI * 2,
  V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z),
  mix = (a, b, t) => a + (b - a) * t,
  clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)),
  C = (h) => new THREE.Color(h);
const COL = {
  coat: C('#5C2635'),
  coatDark: C('#33161F'),
  fur: C('#D8D3A0'),
  furDark: C('#9A9A72'),
  skin: C('#a6b6bb'),
  skinDark: C('#71828b'),
  eye: '#E6B3C2',
  iron: C('#5A5E63'),
  edge: C('#A7ABAE'),
  haft: '#3B2E25',
  sack: C('#7A6B58'),
  rope: '#4A3F33',
  boot: C('#3a2f2c'),
  frost: C('#b9c6cc'),
};
const J = {
  hips: [null, 0, 1.75, -0.12],
  spine: ['hips', 0, 2.2, -0.16],
  chest: ['spine', 0, 2.75, -0.12],
  neck: ['chest', 0, 3.22, 0.14],
  head: ['neck', 0, 3.36, 0.42],
  beard: ['head', 0, 3.4, 0.58],
  sack: ['chest', 0.52, 3.55, -0.55],
};
for (const [s, k] of [
  ['R', -1],
  ['L', 1],
])
  Object.assign(J, {
    ['arm' + s]: ['chest', k * 0.84, 3.1, 0.04],
    ['fore' + s]: ['arm' + s, k * 1.08, 2.06, 0.02],
    ['hand' + s]: ['fore' + s, k * 1.16, 0.98, 0.16],
    ['thigh' + s]: ['hips', k * 0.27, 1.72, -0.1],
    ['shin' + s]: ['thigh' + s, k * 0.34, 0.96, 0.08],
    ['foot' + s]: ['shin' + s, k * 0.37, 0.16, -0.04],
  });
const NAMES = Object.keys(J),
  noise = (x, y, z) => Math.sin(x * 9.1 + y * 5.3) * Math.sin(y * 8.7 - z * 6.1) * Math.sin(z * 9.9 + x * 4.2);
const COAT = 0,
  SKIN = 1,
  BOOT = 2,
  FUR = 3;

function bodyGeometry() {
  const s = [],
    add = (b, a, c, r, q = r, k = 0.12, m = COAT) => s.push({ b: NAMES.indexOf(b), a, c, r, q, k, m });
  add('hips', [-0.15, 1.76, -0.1], [0.15, 1.76, -0.1], 0.27);
  add('spine', [0, 2.05, -0.1], [0, 2.45, -0.14], 0.28, 0.33, 0.16);
  add('chest', [-0.36, 2.85, -0.08], [0.36, 2.85, -0.08], 0.38, 0.38, 0.2);
  add('chest', [0, 3.12, -0.3], [0, 2.65, -0.34], 0.34, 0.3, 0.2);
  add('chest', [-0.45, 3.12, 0], [0.45, 3.12, 0], 0.3, 0.3, 0.15, FUR);
  add('neck', [0, 3.12, 0.04], [0, 3.42, 0.4], 0.17, 0.14, 0.08, SKIN);
  for (const [S, k] of [
    ['R', -1],
    ['L', 1],
  ]) {
    add('arm' + S, [k * 0.8, 3.08, 0.03], [k * 0.95, 2.7, 0.03], 0.19, 0.145, 0.1, SKIN);
    add('arm' + S, [k * 0.95, 2.7, 0.03], [k * 1.08, 2.06, 0.02], 0.135, 0.088, 0.05, SKIN);
    add('fore' + S, [k * 1.08, 2.08, -0.03], [k * 1.08, 2.04, -0.04], 0.095, 0.09, 0.04, SKIN);
    add('fore' + S, [k * 1.08, 2.04, 0.02], [k * 1.12, 1.62, 0.08], 0.09, 0.118, 0.05, SKIN);
    add('fore' + S, [k * 1.12, 1.62, 0.08], [k * 1.16, 1.0, 0.16], 0.112, 0.062, 0.05, SKIN);
    add('thigh' + S, [k * 0.25, 1.7, -0.1], [k * 0.34, 0.96, 0.08], 0.22, 0.14, 0.09);
    add('shin' + S, [k * 0.34, 0.96, 0.08], [k * 0.37, 0.5, 0.0], 0.14, 0.12, 0.06);
    add('shin' + S, [k * 0.37, 0.6, 0.0], [k * 0.37, 0.2, -0.03], 0.165, 0.13, 0.03, BOOT);
    add('foot' + S, [k * 0.37, 0.13, -0.08], [k * 0.4, 0.11, 0.34], 0.13, 0.12, 0.06, BOOT);
  }
  return sculpt({
    shapes: s,
    cell: 0.042,
    bones: NAMES.length,
    soft: 0.06,
    paint(x, y, z, n, m) {
      const k = 0.9 + noise(x * 1.8, y * 1.8, z * 1.8) * 0.35;
      if (m === SKIN)
        return COL.skin
          .clone()
          .lerp(COL.skinDark, clamp(0.45 - n[1] * 0.4 - n[2] * 0.25 + noise(x * 3, y * 1.2, z * 3) * 0.5))
          .multiplyScalar(k);
      if (m === FUR) return COL.furDark.clone().multiplyScalar(0.7);
      if (m === BOOT)
        return COL.boot
          .clone()
          .lerp(COL.frost, clamp(0.55 - y * 1.6 + noise(x * 4, y * 4, z * 4)))
          .multiplyScalar(k);
      return COL.coatDark
        .clone()
        .lerp(COL.coat, clamp(0.5 + n[2] * 0.4))
        .multiplyScalar(k);
    },
  });
}
// 臉：瘦長、顴骨高、鷹勾鼻、嘴角咧開但眼睛不笑。原點是頭骨下緣。
const MOUTH = Array.from({ length: 13 }, (_, i) => {
  const x = (i - 6) * 0.0235;
  return [x, 0.055 + x * x * 3.4, 0.3 - x * x * 3.6, 0.021];
});
function headGeometry() {
  const s = [],
    add = (a, c, r, q = r, k = 0.06) => s.push({ a, c, r, q, k, m: 0 });
  add([0, 0.44, -0.04], [0, 0.38, 0.03], 0.25, 0.24);
  add([0, 0.32, 0.08], [0, 0.0, 0.16], 0.2, 0.125, 0.12);
  add([-0.14, 0.415, 0.2], [0, 0.375, 0.255], 0.05, 0.045, 0.05);
  add([0.14, 0.415, 0.2], [0, 0.375, 0.255], 0.05, 0.045, 0.05);
  add([0, 0.38, 0.25], [0, 0.265, 0.385], 0.03, 0.046, 0.045);
  add([0, 0.265, 0.385], [0, 0.165, 0.385], 0.044, 0.024, 0.03);
  add([0, -0.08, 0.21], [0, -0.03, 0.2], 0.07, 0.07, 0.06);
  for (const k of [-1, 1]) {
    add([k * 0.165, 0.245, 0.15], [k * 0.105, 0.205, 0.235], 0.05, 0.042, 0.045);
    add([k * 0.04, 0.2, 0.33], [k * 0.032, 0.185, 0.35], 0.028, 0.022, 0.025);
    add([k * 0.25, 0.34, 0], [k * 0.27, 0.24, 0], 0.045, 0.03, 0.03);
  }
  const cuts = [
    [-0.092, 0.318, 0.288, 0.05],
    [0.092, 0.318, 0.288, 0.05],
    [-0.07, 0.31, 0.3, 0.042],
    [0.07, 0.31, 0.3, 0.042],
    ...MOUTH,
  ];
  return sculpt({
    shapes: s,
    cuts,
    cell: 0.0145,
    uv: 5,
    paint(x, y, z, n) {
      const c = COL.skin.clone().lerp(COL.skinDark, clamp(0.28 - n[1] * 0.4 + noise(x * 5, y * 3, z * 5) * 0.4)),
        eye = Math.min(Math.hypot(x - 0.09, y - 0.318, z - 0.26), Math.hypot(x + 0.09, y - 0.318, z - 0.26)),
        mouth = Math.min(...MOUTH.map((q) => Math.hypot(x - q[0], y - q[1], z - q[2])));
      c.lerp(C('#3d4650'), clamp(1.5 - eye / 0.05)).lerp(C('#8a6f7e'), clamp((z - 0.36) * 9) * 0.45);
      if (mouth < 0.0245) c.set('#1a1214');
      return c;
    },
  });
}
// 手：骨感的長手指，握成半拳。原點是手腕，side 為 -1 右手、1 左手。
function handGeometry(k) {
  const s = [],
    add = (a, c, r, q = r, e = 0.02) => s.push({ a, c, r, q, k: e, m: 0 });
  add([0, 0.04, 0], [0, -0.05, 0.01], 0.058, 0.06);
  for (let f = 0; f < 4; f++) {
    const z = -0.055 + f * 0.042,
      l = [0.2, 0.225, 0.22, 0.19][f];
    add([0, -0.05, z * 0.6], [k * 0.012, -l, z], 0.04, 0.034, 0.03);
    add([k * 0.012, -l, z], [-k * 0.055, -l - 0.1, z + 0.004], 0.031, 0.026, 0.01);
    add([-k * 0.055, -l - 0.1, z + 0.004], [-k * 0.125, -l - 0.05, z + 0.006], 0.027, 0.013, 0.008);
  }
  add([0, -0.07, 0.06], [-k * 0.05, -0.16, 0.125], 0.035, 0.029);
  add([-k * 0.05, -0.16, 0.125], [-k * 0.11, -0.24, 0.1], 0.028, 0.013, 0.01);
  return sculpt({
    shapes: s,
    cell: 0.0125,
    uv: 5,
    paint: (x, y, z, n) =>
      COL.skin.clone().lerp(COL.skinDark, clamp(0.35 - y * 1.6 - n[1] * 0.2 + noise(x * 9, y * 9, z * 9) * 0.5)),
  });
}
// 袋子：鼓脹的舊麻布袋，袋口朝外上方。原點在袋口束繩處。
function sackGeometry() {
  const r = mulberry32(8),
    s = [],
    add = (a, c, q, w = q, k = 0.16) => s.push({ a, c, r: q, q: w, k, m: 0 });
  add([0.06, 0.02, -0.04], [0.0, -0.3, -0.12], 0.13, 0.3);
  add([-0.02, -0.5, -0.2], [-0.12, -1.0, -0.2], 0.42, 0.5);
  add([-0.12, -1.08, -0.18], [-0.2, -1.25, -0.12], 0.46, 0.36);
  for (let k = 0; k < 9; k++) {
    const a = r() * TAU,
      y = -0.45 - r() * 0.8,
      d = 0.36 + r() * 0.12;
    add(
      [Math.cos(a) * d - 0.1, y, Math.sin(a) * d - 0.2],
      [Math.cos(a + 0.4) * d - 0.1, y - 0.1, Math.sin(a + 0.4) * d - 0.2],
      0.13 + r() * 0.06,
      0.12,
      0.12,
    );
  }
  return sculpt({
    shapes: s,
    cell: 0.05,
    uv: 2.2,
    paint: (x, y, z, n) =>
      COL.sack
        .clone()
        .multiplyScalar(0.95 + noise(x * 0.8, y * 0.8, z * 0.8) * 0.22 - Math.max(0, -n[1]) * 0.35)
        .lerp(COL.frost, clamp(n[1] - 0.45) * 0.7),
  });
}
// 一束束鋸齒狀的毛：從根往尖端收，會往下彎。
function tufts() {
  const pos = [],
    col = [],
    uv = [],
    idx = [],
    side = V(),
    up = V(),
    d = V(),
    p = V(),
    out = C('#fff');
  return {
    add(base, dir, len, wide, droop = 0.4, tone = 0.6, frost = 0) {
      d.set(...dir).normalize();
      side.set(0, 1, 0).cross(d);
      if (side.lengthSq() < 0.01) side.set(1, 0, 0);
      side.normalize();
      up.copy(d).cross(side);
      p.set(...base);
      const RINGS = 4,
        at = pos.length / 3;
      for (let i = 0; i <= RINGS; i++) {
        const t = i / RINGS,
          w = wide * (i === RINGS ? 0.02 : (0.75 + Math.sin(t * Math.PI) * 0.5) * (1 - t * 0.62));
        out
          .copy(COL.furDark)
          .multiplyScalar(0.62)
          .lerp(COL.fur, clamp(t * 1.15 + tone - 0.55));
        if (frost) out.lerp(COL.frost, clamp(t * 1.6 - 0.9) * frost);
        for (let q = 0; q < 4; q++) {
          const a = (q / 4) * TAU,
            x = Math.cos(a) * w,
            y = Math.sin(a) * w * 0.5;
          pos.push(p.x + side.x * x + up.x * y, p.y + side.y * x + up.y * y, p.z + side.z * x + up.z * y);
          col.push(out.r, out.g, out.b);
          uv.push((q / 4) * 1.5, t * len * 1.6);
          if (i) {
            const b = at + (i - 1) * 4,
              n = (q + 1) % 4;
            idx.push(b + q, b + 4 + q, b + n, b + n, b + 4 + q, b + 4 + n);
          }
        }
        d.y -= droop / RINGS;
        d.normalize();
        p.addScaledVector(d, len / RINGS);
        up.copy(d).cross(side);
      }
    },
    build() {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      g.setIndex(idx);
      g.computeVertexNormals();
      return g;
    },
  };
}
function furParts() {
  const r = mulberry32(1224),
    collar = tufts(),
    beard = tufts(),
    head = tufts(),
    cuff = tufts();
  // 毛領：從脖子往外往下疊五圈，把上半身撐成倒三角（相對 chest）
  for (let ring = 0; ring < 9; ring++) {
    const n = 58 + ring * 7;
    for (let k = 0; k < n; k++) {
      const a = ((k + r() * 0.8) / n) * TAU,
        x = Math.cos(a),
        z = Math.sin(a),
        t = ring / 8,
        rx = mix(0.3, 0.98, t),
        rz = mix(0.24, 0.5, t),
        front = z > 0.3 ? 0.8 : 1;
      collar.add(
        [x * rx, mix(0.66, 0.24, t * t) + (r() - 0.5) * 0.08, z * rz + 0.04 - (1 - t) * 0.02],
        [x * (1 + t * 0.35) + (r() - 0.5) * 0.7, 0.42 - t * 0.6 + (r() - 0.4) * 0.6, z * 0.85 + (r() - 0.5) * 0.7],
        (0.3 + r() * r() * 0.5) * front,
        0.022 + r() * 0.024,
        0.9,
        0.15 + r() * 0.65,
        r() < 0.2 ? 0.6 : 0,
      );
    }
  }
  // 鬍鬚：從臉頰與下巴垂到腹部（相對 beard）
  for (let k = 0; k < 260; k++) {
    const u = r() * 2 - 1,
      row = r(),
      w = 1 - Math.abs(u);
    beard.add(
      [u * 0.21, 0.13 * Math.abs(u) - 0.05 - row * 0.12, 0.13 - u * u * 0.22 - row * 0.1],
      [u * 0.55 + (r() - 0.5) * 0.25, -1, 0.3 - row * 0.35],
      0.42 + w * (0.55 + r() * 0.45),
      0.022 + r() * 0.03,
      0.35,
      0.15 + r() * 0.6,
      r() < 0.5 ? 1 : 0,
    );
  }
  for (let k = 0; k < 16; k++) {
    const s = k % 2 ? 1 : -1,
      t = r();
    beard.add(
      [s * (0.02 + t * 0.05), 0.112 + r() * 0.02, 0.19 - t * 0.03],
      [s * 0.9, -0.25 - r() * 0.5, 0.2],
      0.2 + r() * 0.16,
      0.026,
      0.9,
      0.6 + r() * 0.3,
    );
  }
  // 頭髮、眉毛與帽沿（相對 head）
  for (let k = 0; k < 150; k++) {
    const a = Math.PI * (0.98 + r() * 1.04),
      x = Math.cos(a),
      z = Math.sin(a);
    head.add(
      [x * 0.23, 0.4 - r() * 0.2, z * 0.22 + 0.02],
      [x * 0.7, -0.8, z * 0.6],
      0.38 + r() * 0.35,
      0.024 + r() * 0.022,
      0.5,
      0.2 + r() * 0.6,
    );
  }
  for (const s of [-1, 1])
    for (let k = 0; k < 9; k++)
      head.add(
        [s * (0.035 + k * 0.014), 0.405 + k * 0.004, 0.285 - k * 0.006],
        [s * 0.9, 0.28 + r() * 0.3, 0.35],
        0.1 + r() * 0.05,
        0.016,
        0.5,
        0.75,
      );
  for (let k = 0; k < 230; k++) {
    const a = ((k + r()) / 230) * TAU,
      x = Math.cos(a),
      z = Math.sin(a);
    head.add(
      [x * 0.265, 0.5 + z * 0.035 + (r() - 0.5) * 0.07, z * 0.265 - 0.02],
      [x, (r() - 0.45) * 1.3, z],
      0.1 + r() * 0.15,
      0.022 + r() * 0.018,
      0.6,
      0.3 + r() * 0.6,
    );
  }
  for (let k = 0; k < 110; k++) {
    const a = ((k + r()) / 110) * TAU,
      x = Math.cos(a),
      z = Math.sin(a);
    cuff.add(
      [x * 0.075, 0.1 + r() * 0.1, z * 0.075],
      [x, -0.5 + r() * 1.1, z],
      0.09 + r() * 0.13,
      0.017 + r() * 0.012,
      0.6,
      0.25 + r() * 0.6,
    );
  }
  return { collar: collar.build(), beard: beard.build(), head: head.build(), cuff: cuff.build() };
}
// 外衣下襬：前襟敞開，下緣破成鋸齒並結霜。跟著骨盆與大腿動。
function skirtGeometry() {
  const U = 72,
    W = 16,
    pos = [],
    col = [],
    uv = [],
    si = [],
    sw = [],
    idx = [],
    hips = NAMES.indexOf('hips'),
    tr = NAMES.indexOf('thighR'),
    tl = NAMES.indexOf('thighL'),
    sp = NAMES.indexOf('spine');
  for (let j = 0; j <= W; j++)
    for (let i = 0; i <= U; i++) {
      const u = i / U,
        a = Math.PI / 2 + 0.42 + u * (TAU - 0.84),
        jag = Math.abs(((u * 23) % 1) - 0.5) * 0.3 + Math.abs(((u * 9.3 + 0.2) % 1) - 0.5) * 0.24,
        v = j / W,
        y = 2.32 - v * (1.62 - jag),
        fold = Math.sin(a * 11 + v) * 0.035 * v + Math.sin(a * 5 + 1) * 0.04 * v,
        R = mix(0.31, 0.63, Math.pow(v, 0.8)) + fold;
      pos.push(Math.cos(a) * R * 1.05, y, Math.sin(a) * R * 0.95 - 0.12);
      const c = COL.coat
        .clone()
        .lerp(COL.coatDark, clamp(0.45 + Math.sin(a * 11 + v) * -0.4))
        .lerp(COL.frost, clamp((v - 0.8) * 3) * (0.35 + noise(u * 20, v * 3, 1) * 0.6));
      col.push(c.r, c.g, c.b);
      uv.push(u * 5, v * 2.6);
      const leg = clamp(v * 0.75) * clamp(Math.abs(Math.cos(a)) * 1.3),
        x = Math.cos(a);
      si.push(hips, x < 0 ? tr : tl, sp, 0);
      const top = clamp(1 - v * 4);
      sw.push((1 - leg) * (1 - top), leg * (1 - top), top, 0);
      if (i < U && j < W) {
        const q = j * (U + 1) + i;
        idx.push(q, q + U + 1, q + 1, q + 1, q + U + 1, q + U + 2);
      }
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4));
  g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw, 4));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}
// 斧刃：缺口、刃線磨亮。Y 是柄的方向，+X 是刃口。
function bladeGeometry() {
  const e = [],
    n = 34;
  for (let i = 0; i <= n; i++) {
    const t = i / n,
      y = 2.2 - t * 0.98,
      bow = Math.sin(t * Math.PI),
      chip = [0.18, 0.37, 0.71, 0.86].reduce(
        (s, q, k) => s + Math.max(0, 1 - Math.abs(t - q) / (0.022 + k * 0.006)) * (0.03 + (k % 2) * 0.03),
        0,
      );
    e.push([0.52 + bow * 0.16 - chip, y]);
  }
  const sh = new THREE.Shape();
  sh.moveTo(0.02, 1.9);
  sh.quadraticCurveTo(0.24, 1.92, ...e[0]);
  e.forEach((q) => sh.lineTo(...q));
  sh.quadraticCurveTo(0.3, 1.55, 0.02, 1.56);
  sh.lineTo(-0.13, 1.6);
  sh.lineTo(-0.15, 1.84);
  sh.closePath();
  const g = new THREE.ExtrudeGeometry(sh, { depth: 0.09, bevelEnabled: false, curveSegments: 12 }),
    p = g.attributes.position,
    col = [];
  g.translate(0, 0, -0.045);
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i),
      y = p.getY(i);
    p.setZ(i, p.getZ(i) * clamp(1.05 - Math.max(0, x) / 0.6, 0.03, 1));
    const c = COL.iron
      .clone()
      .lerp(COL.edge, clamp((x - 0.42) * 8))
      .multiplyScalar(0.85 + noise(x * 4, y * 4, 2) * 0.5);
    col.push(c.r, c.g, c.b);
  }
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.computeVertexNormals();
  return g;
}
const fibre = (draw) => {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  draw(c.getContext('2d'), mulberry32(3));
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
};

// 姿勢：R、L 是兩隻手的位置（以身體為準），axe 是斧頭朝哪邊（弧度：-90 度是右邊、0 是正前方）。drag＝刃尖貼地。
const P0 = {
  spine: [0.12, 0, 0],
  chest: [0.28, 0, 0],
  neck: [-0.18, 0, 0],
  head: [-0.12, 0, 0.05],
  R: [-1.18, 1.0, -0.12],
  L: [1.14, 1.02, 0.34],
  sink: 0.06,
  axe: -2.75,
  drag: 1,
};
const POSE = {
  coil: {
    spine: [0.2, -0.5, 0],
    chest: [0.34, -0.45, 0.06],
    neck: [-0.15, 0.55, 0],
    head: [-0.15, 0.3, 0.05],
    R: [-1.02, 1.08, -0.95],
    L: [0.75, 1.75, 0.95],
    sink: 0.24,
    axe: -2.62,
    drag: 1,
  },
  swing: {
    spine: [0.26, 0.45, 0],
    chest: [0.3, 0.45, -0.05],
    neck: [-0.2, -0.45, 0],
    head: [-0.15, -0.25, 0],
    R: [0.42, 1.35, 1.35],
    L: [1.5, 1.9, -0.5],
    sink: 0.2,
    axe: 1.25,
    drag: 0,
  },
  spent: {
    spine: [0.42, 0.25, 0],
    chest: [0.42, 0.2, 0],
    neck: [-0.05, 0, 0],
    head: [0.1, 0, 0.1],
    R: [-0.1, 0.95, 1.2],
    L: [1.2, 0.95, 0.5],
    sink: 0.32,
    axe: 0.95,
    drag: 1,
  },
  reach: {
    spine: [0.0, 0.25, 0],
    chest: [0.1, 0.3, -0.1],
    neck: [-0.05, -0.3, 0],
    head: [-0.05, -0.2, -0.12],
    R: [-1.15, 1.05, 0.05],
    L: [0.74, 3.86, -0.62],
    sink: 0.08,
    axe: -2.75,
    drag: 1,
  },
  throw: {
    spine: [0.3, -0.3, 0],
    chest: [0.35, -0.35, 0],
    neck: [-0.3, 0.3, 0],
    head: [-0.1, 0.1, 0],
    R: [-1.2, 1.1, -0.35],
    L: [0.5, 2.5, 1.95],
    sink: 0.14,
    axe: -2.75,
    drag: 1,
  },
  brace: {
    spine: [-0.1, -0.35, 0],
    chest: [0.05, -0.35, 0],
    neck: [-0.05, 0.3, 0],
    head: [-0.1, 0.2, 0],
    R: [-1.2, 1.15, -0.4],
    L: [0.75, 2.0, 0.7],
    sink: 0.12,
    axe: -2.75,
    drag: 1,
  },
  ram: {
    spine: [0.35, 0.55, 0.1],
    chest: [0.4, 0.5, 0.1],
    neck: [0.1, -0.3, 0],
    head: [0.1, -0.2, 0],
    R: [-1.1, 1.1, 0.1],
    L: [0.45, 2.35, 1.1],
    sink: 0.2,
    axe: -2.6,
    drag: 1,
  },
  fly: {
    spine: [-0.1, 0, 0],
    chest: [0.0, 0, 0],
    neck: [0.25, 0, 0],
    head: [0.25, 0, 0],
    R: [-1.55, 3.75, -0.2],
    L: [1.7, 3.6, 0.1],
    sink: 0,
    axe: -2.2,
    drag: 0,
    lift: 1.1,
  },
  land: {
    spine: [0.5, 0, 0],
    chest: [0.5, 0, 0],
    neck: [-0.35, 0, 0],
    head: [-0.3, 0, 0],
    R: [-0.95, 0.9, 0.75],
    L: [0.95, 0.55, 0.75],
    sink: 0.62,
    axe: -0.6,
    drag: 1,
  },
  dead: {
    spine: [0.35, 0, 0],
    chest: [0.4, 0, 0],
    neck: [0.3, 0, 0],
    head: [0.25, 0.3, 0.1],
    R: [-1.1, 0.9, 0.5],
    L: [0.95, 0.9, 0.6],
    sink: 0.8,
    axe: -1.2,
    drag: 1,
  },
};

export function createNicholasModel({ patch, oak }) {
  const group = new THREE.Group(),
    lean = new THREE.Group();
  group.add(lean);
  const bones = {},
    flash = { value: 0 };
  const list = NAMES.map((n) => {
    const b = new THREE.Bone();
    bones[n] = b;
    const [p, x, y, z] = J[n];
    if (p) {
      const q = J[p];
      b.position.set(x - q[1], y - q[2], z - q[3]);
      bones[p].add(b);
    } else b.position.set(x, y, z);
    return b;
  });
  lean.add(list[0]);
  const glow = (m) => {
    m.onBeforeCompile = (s) => {
      s.uniforms.uFlash = flash;
      s.fragmentShader =
        'uniform float uFlash;\n' +
        s.fragmentShader.replace(
          '#include <opaque_fragment>',
          'outgoingLight += diffuseColor.rgb * vec3(.1,.11,.13) * (.75 - .25 * normalize(vNormal).y);\noutgoingLight = mix(outgoingLight, vec3(1.,.72,.6), uFlash * .2);\n#include <opaque_fragment>',
        );
    };
    m.customProgramCacheKey = () => 'nicholas';
    patch?.(m);
    return m;
  };
  const mat = (o) => glow(new THREE.MeshStandardMaterial(o));
  const weave = fibre((g, r) => {
      g.fillStyle = '#e4e4e4';
      g.fillRect(0, 0, 256, 256);
      for (let y = 0; y < 64; y++)
        for (let x = 0; x < 64; x++) {
          const v = 170 + r() * 85;
          g.fillStyle = `rgb(${v},${v},${v})`;
          (x + y) % 2 ? g.fillRect(x * 4, y * 4 + 1, 4, 2) : g.fillRect(x * 4 + 1, y * 4, 2, 4);
        }
    }),
    hair = fibre((g, r) => {
      g.fillStyle = '#ddd';
      g.fillRect(0, 0, 256, 256);
      for (let k = 0; k < 420; k++) {
        const v = 120 + r() * 135;
        g.fillStyle = `rgba(${v},${v},${v},.7)`;
        g.fillRect(r() * 256, 0, 1 + r() * 2.5, 256);
      }
    });
  const cloth = mat({
      map: weave,
      bumpMap: weave,
      bumpScale: 1.2,
      vertexColors: true,
      roughness: 0.92,
      side: THREE.DoubleSide,
    }),
    skin = mat({ vertexColors: true, roughness: 0.62 }),
    fur = mat({ map: hair, bumpMap: hair, bumpScale: 2, vertexColors: true, roughness: 0.95, side: THREE.DoubleSide }),
    burlap = mat({ map: weave, bumpMap: weave, bumpScale: 3, vertexColors: true, roughness: 1 }),
    rope = mat({ map: hair, color: COL.rope, roughness: 1 }),
    metal = mat({ vertexColors: true, metalness: 0.75, roughness: 0.42 }),
    rust = mat({ color: '#6b4632', metalness: 0.5, roughness: 0.7 }),
    ice = mat({ color: '#a9c4d0', roughness: 0.12, transparent: true, opacity: 0.72 }),
    haft = mat({
      map: oak.map,
      normalMap: oak.normalMap,
      color: new THREE.Color(COL.haft).multiplyScalar(2.6),
      roughness: 0.75,
    }),
    eye = mat({ color: COL.eye, emissive: COL.eye, emissiveIntensity: 0.55, roughness: 0.25 }),
    black = mat({ color: '#170d12', roughness: 0.3 }),
    teeth = mat({ color: '#b9b59a', roughness: 0.5 });
  const hang = (at, g, m, x = 0, y = 0, z = 0) => {
    const o = new THREE.Mesh(g, m);
    o.position.set(x, y, z);
    o.castShadow = o.receiveShadow = true;
    o.frustumCulled = false;
    at.add(o);
    return o;
  };
  lean.updateMatrixWorld(true);
  const skeleton = new THREE.Skeleton(list);
  for (const g of [bodyGeometry(), skirtGeometry()]) {
    const o = new THREE.SkinnedMesh(g, cloth);
    lean.add(o);
    o.updateMatrixWorld(true);
    o.bind(skeleton);
    o.castShadow = o.receiveShadow = true;
    o.frustumCulled = false;
  }
  const furs = furParts();
  hang(bones.head, headGeometry(), skin, 0, 0, 0);
  hang(bones.chest, furs.collar, fur);
  hang(bones.beard, furs.beard, fur);
  hang(bones.head, furs.head, fur);
  for (const [S, k] of [
    ['R', -1],
    ['L', 1],
  ]) {
    hang(bones['hand' + S], handGeometry(k), skin);
    hang(bones['hand' + S], furs.cuff, fur);
  }
  for (const k of [-1, 1]) {
    const e = hang(bones.head, new THREE.SphereGeometry(0.036, 18, 12), eye, k * 0.082, 0.314, 0.243);
    e.scale.set(1.25, 0.3, 0.8);
    e.rotation.z = k * 0.3;
    hang(bones.head, new THREE.SphereGeometry(0.0075, 10, 8), black, k * 0.08, 0.313, 0.27);
  }
  for (let k = -5; k <= 5; k++)
    for (const up of [0, 1]) {
      const x = k * 0.0225,
        t = hang(
          bones.head,
          new RoundedBoxGeometry(0.019, 0.017, 0.012, 2, 0.004),
          teeth,
          x,
          0.055 + x * x * 3.4 + (up ? 0.0085 : -0.0085),
          0.283 - x * x * 3.6,
        );
      t.rotation.z = Math.atan(6.8 * x);
    }
  // 帽子：歪向一側，帽尖垂下
  const hat = hang(
      bones.head,
      tube(
        [
          [0, 0.44, -0.03],
          [-0.01, 0.62, -0.06],
          [-0.07, 0.8, -0.13],
          [-0.2, 0.92, -0.2],
          [-0.36, 0.86, -0.25],
          [-0.47, 0.68, -0.27],
        ],
        [0.285, 0.262, 0.205, 0.14, 0.09, 0.05],
        22,
        2.4,
      ),
      cloth,
    ),
    hp = hat.geometry.attributes.position,
    hc = [];
  for (let i = 0; i < hp.count; i++) {
    const n = noise(hp.getX(i) * 3, hp.getY(i) * 3, hp.getZ(i) * 3);
    hp.setXYZ(i, hp.getX(i) * (1 + n * 0.09), hp.getY(i) + n * 0.02, hp.getZ(i) * (1 + n * 0.09));
    const c = COL.coat.clone().lerp(COL.coatDark, clamp(0.35 + n));
    hc.push(c.r, c.g, c.b);
  }
  hat.geometry.setAttribute('color', new THREE.Float32BufferAttribute(hc, 3));
  hat.geometry.computeVertexNormals();
  const pom = tufts(),
    pr = mulberry32(2);
  for (let k = 0; k < 46; k++) {
    const a = pr() * TAU,
      h = pr() * 2 - 1,
      q = Math.sqrt(1 - h * h);
    pom.add([0, 0, 0], [Math.cos(a) * q, h, Math.sin(a) * q], 0.11 + pr() * 0.05, 0.03, 0.4, 0.6);
  }
  hang(bones.head, pom.build(), fur, -0.49, 0.63, -0.27);
  // 腰帶與生鏽鐵扣
  const belt = hang(
    bones.spine,
    new THREE.TorusGeometry(0.325, 0.045, 8, 40).rotateX(Math.PI / 2),
    rope,
    0,
    -0.03,
    0.04,
  );
  belt.scale.set(1.03, 1.7, 0.98);
  const buckle = hang(
    bones.spine,
    new THREE.TorusGeometry(0.085, 0.02, 6, 4).rotateZ(Math.PI / 4),
    rust,
    0,
    -0.03,
    0.4,
  );
  buckle.scale.set(1.25, 1, 1);
  // 袋子：束口、繩子、補丁
  hang(bones.sack, sackGeometry(), burlap);
  const mouth = tube(
      [
        [0.07, 0.0, -0.05],
        [0.1, 0.12, -0.06],
        [0.16, 0.26, -0.08],
      ],
      [0.13, 0.11, 0.25],
      20,
      2.2,
    ),
    mp = mouth.attributes.position,
    mc = [];
  for (let i = 0; i < mp.count; i++) {
    const a = Math.atan2(mp.getZ(i) + 0.07, mp.getX(i) - 0.12),
      k = clamp((mp.getY(i) - 0.05) * 5);
    mp.setX(i, mp.getX(i) + Math.cos(a) * Math.sin(a * 7) * 0.03 * k);
    mp.setY(i, mp.getY(i) + Math.sin(a * 5) * 0.035 * k);
    const c = COL.sack.clone().multiplyScalar(0.8 + Math.sin(a * 7) * 0.15);
    mc.push(c.r, c.g, c.b);
  }
  mouth.setAttribute('color', new THREE.Float32BufferAttribute(mc, 3));
  mouth.computeVertexNormals();
  const flap = hang(bones.sack, mouth, mat({ map: weave, vertexColors: true, roughness: 1, side: THREE.DoubleSide }));
  const knot = hang(
    bones.sack,
    new THREE.TorusGeometry(0.125, 0.026, 8, 24).rotateX(Math.PI / 2 - 0.1),
    rope,
    0.08,
    0.06,
    -0.055,
  );
  hang(bones.sack, new THREE.TorusGeometry(0.128, 0.02, 8, 24).rotateX(Math.PI / 2 + 0.12), rope, 0.08, 0.02, -0.05);
  hang(
    bones.chest,
    tube(
      [
        [0.58, 0.8, -0.44],
        [0.5, 0.78, 0.1],
        [0.36, 0.5, 0.42],
        [0.1, 0.05, 0.42],
        [-0.2, -0.3, 0.33],
        [-0.34, -0.42, 0.05],
      ],
      [0.03, 0.03, 0.03, 0.03, 0.03, 0.03],
      8,
      2,
    ),
    rope,
  );
  for (const [x, y, z, ry, s] of [
    [-0.1, -0.78, -0.725, 0.0, 1],
    [0.37, -0.95, -0.4, -1.05, 0.8],
  ]) {
    const g = new THREE.PlaneGeometry(0.34 * s, 0.3 * s, 6, 6),
      o = hang(bones.sack, g, mat({ map: weave, color: '#5d4c42', roughness: 1, side: THREE.DoubleSide }), x, y, z);
    o.rotation.set(0.1, Math.PI + ry, 0.12);
    for (let k = 0; k < 14; k++) {
      const t = (k / 14) * 4,
        e = Math.floor(t),
        f = t - e - 0.5,
        w = 0.17 * s,
        h = 0.15 * s,
        q = [
          [f * 2 * w, h],
          [w, -f * 2 * h],
          [-f * 2 * w, -h],
          [-w, f * 2 * h],
        ][e],
        st = hang(o, new THREE.CapsuleGeometry(0.006, 0.035, 2, 5), rope, q[0], q[1], 0.006);
      st.rotation.z = e % 2 ? Math.PI / 2 : 0;
    }
  }
  // 斧頭：自己一個群組，方向每幀算
  const axe = new THREE.Group(),
    pr2 = mulberry32(6);
  lean.add(axe);
  hang(
    axe,
    tube(
      [
        [0.02, -0.52, 0],
        [-0.015, 0.1, 0.01],
        [0.02, 0.9, -0.01],
        [0, 2.08, 0],
      ],
      [0.05, 0.043, 0.04, 0.046],
      10,
      1,
    ),
    haft,
  );
  hang(axe, bladeGeometry(), metal);
  for (const y of [1.52, 1.9])
    hang(axe, new THREE.TorusGeometry(0.056, 0.017, 7, 18).rotateX(Math.PI / 2), rust, 0, y, 0);
  hang(axe, new THREE.TorusGeometry(0.05, 0.02, 7, 16).rotateX(Math.PI / 2), rust, 0.02, -0.48, 0);
  const wrap = [];
  for (let k = 0; k <= 40; k++) wrap.push([Math.cos(k * 1.3) * 0.047, -0.22 + k * 0.011, Math.sin(k * 1.3) * 0.047]);
  hang(axe, tube(wrap, [0.011, 0.011], 5, 3), rope);
  const icicle = [];
  for (let k = 0; k < 9; k++) {
    const y = 1.56 + k * 0.036,
      o = hang(
        axe,
        new THREE.ConeGeometry(0.022, 0.12 + pr2() * 0.2, 7),
        ice,
        -0.13 - pr2() * 0.02,
        y,
        (pr2() - 0.5) * 0.05,
      );
    o.rotation.z = Math.PI / 2 + 0.2;
    icicle.push(o);
  }

  const cur = JSON.parse(JSON.stringify(P0));
  cur.lift = 0;
  const q1 = new THREE.Quaternion(),
    q2 = new THREE.Quaternion(),
    eul = new THREE.Euler(),
    S = V(),
    T = V(),
    E = V(),
    a = V(),
    b = V(),
    pole = V(),
    M = new THREE.Matrix4(),
    X = V(),
    Y = V(),
    Z = V(),
    handW = V(),
    tipW = V(),
    inv = new THREE.Matrix4();
  let walk = 0,
    clock = 0,
    down = 0,
    beardV = 0,
    beardA = 0,
    turnV = 0,
    lastH = 0;
  // 兩節骨頭的反算：讓手到指定的位置，手肘朝後外側
  function reachTo(side, target) {
    const k = side === 'R' ? -1 : 1,
      up = bones['arm' + side],
      fo = bones['fore' + side],
      A = J['arm' + side],
      F = J['fore' + side],
      H = J['hand' + side],
      l1 = Math.hypot(F[1] - A[1], F[2] - A[2], F[3] - A[3]),
      l2 = Math.hypot(H[1] - F[1], H[2] - F[2], H[3] - F[3]);
    up.quaternion.identity();
    fo.quaternion.identity();
    up.updateWorldMatrix(true, false);
    S.setFromMatrixPosition(up.matrixWorld);
    lean.worldToLocal(S);
    T.set(...target).sub(S);
    let d = T.length();
    const max = (l1 + l2) * 0.985;
    if (d > max) {
      T.multiplyScalar(max / d);
      d = max;
    }
    const along = (l1 * l1 - l2 * l2 + d * d) / (2 * d),
      off = Math.sqrt(Math.max(0, l1 * l1 - along * along));
    pole.set(k * 0.75, -0.15, -0.8);
    b.copy(T).normalize();
    pole.addScaledVector(b, -pole.dot(b)).normalize();
    E.copy(b).multiplyScalar(along).addScaledVector(pole, off);
    const aim = (bone, rest, want) => {
      bone.parent.getWorldQuaternion(q1);
      lean.getWorldQuaternion(q2);
      q1.premultiply(q2.invert()).invert();
      a.set(...rest).normalize();
      b.copy(want).normalize().applyQuaternion(q1);
      bone.quaternion.setFromUnitVectors(a, b);
      bone.updateWorldMatrix(false, true);
    };
    aim(up, [F[1] - A[1], F[2] - A[2], F[3] - A[3]], E);
    aim(fo, [H[1] - F[1], H[2] - F[2], H[3] - F[3]], T.sub(E));
  }
  // foe：nick-brain.js 的狀態。ground(x,z)＝地面高度，用來讓刃尖貼著地。
  function animate(dt, foe, ground) {
    clock += dt;
    flash.value = Math.max(0, flash.value - dt * 7);
    const going = clamp(foe.speed / 1.6),
      fast = clamp((foe.speed - 2) / 3);
    walk += dt * (1.5 + foe.speed * 0.85) * going;
    const s = Math.sin(walk),
      c = Math.cos(walk),
      t = foe.t;
    let pose = P0,
      snap = 5,
      spin = null;
    if (foe.state === 'fall') {
      pose = POSE.fly;
      snap = 12;
    } else if (foe.state === 'land') {
      pose = t < 0.75 ? POSE.land : P0;
      snap = t < 0.2 ? 30 : 3.2;
    } else if (foe.state === 'sweep') {
      pose = t < foe.windup ? POSE.coil : t < foe.windup + 0.42 ? POSE.swing : POSE.spent;
      snap = t < foe.windup ? 5.5 : t < foe.windup + 0.42 ? 13 : 4;
      if (t >= foe.windup && t < foe.windup + 0.42) spin = clamp((t - foe.windup) / 0.26);
    } else if (foe.state === 'bag') {
      pose = t < foe.windup - 0.12 ? POSE.reach : t < foe.windup + 0.35 ? POSE.throw : P0;
      snap = t < foe.windup - 0.12 ? 6 : 17;
      if (t > foe.windup + 0.35) snap = 4;
    } else if (foe.state === 'snow') {
      const hit = t % 0.75;
      pose = t < foe.windup ? (hit < 0.45 ? POSE.brace : POSE.ram) : POSE.spent;
      snap = hit < 0.45 ? 8 : 20;
      if (t >= foe.windup) snap = 4;
    } else if (foe.state === 'dead') {
      pose = POSE.dead;
      snap = 3;
    }
    const k = 1 - Math.exp(-snap * dt),
      to = (key) => {
        const p = pose[key] ?? P0[key],
          now = cur[key];
        if (Array.isArray(p)) for (let i = 0; i < 3; i++) now[i] += (p[i] - now[i]) * k;
        else cur[key] += ((p ?? 0) - now) * k;
      };
    for (const key of ['spine', 'chest', 'neck', 'head', 'R', 'L', 'sink', 'drag', 'lift']) to(key);
    if (spin !== null) {
      const e = spin * spin * (3 - 2 * spin);
      cur.axe = mix(POSE.coil.axe, POSE.swing.axe, e);
      const h = mix(-2.3, 0.35, e);
      cur.R[0] = mix(cur.R[0], Math.sin(h) * 1.25 - 0.12, 0.6);
      cur.R[2] = mix(cur.R[2], Math.cos(h) * 1.25 + 0.12, 0.6);
      cur.drag = 0;
    } else cur.axe += ((pose.axe ?? P0.axe) - cur.axe) * k;
    const breath = Math.sin(clock * 1.7) * 0.02,
      sway = Math.sin(clock * 0.8),
      run = fast * 0.16;
    const turn = (n, x, y, z) => bones[n].quaternion.setFromEuler(eul.set(x, y, z));
    turn('hips', 0, 0, s * 0.03 * going);
    turn('spine', cur.spine[0] + run + breath, cur.spine[1] + s * 0.05 * going, cur.spine[2] - s * 0.04 * going);
    turn('chest', cur.chest[0] + run - breath, cur.chest[1] + s * 0.06 * going, cur.chest[2]);
    turn('neck', cur.neck[0] - run, cur.neck[1], cur.neck[2] + sway * 0.03);
    turn('head', cur.head[0] - run, cur.head[1], cur.head[2] + sway * 0.05);
    const bend = cur.sink * 1.25;
    for (const [S1, g] of [
      ['R', 1],
      ['L', -1],
    ]) {
      turn(
        'thigh' + S1,
        -bend - s * g * (0.38 + fast * 0.25) * going + (S1 === 'L' ? -0.08 : 0.05),
        0,
        S1 === 'R' ? -0.07 : 0.07,
      );
      const fold = Math.max(0, c * g) * (0.5 + fast * 0.5) * going;
      turn('shin' + S1, bend * 1.9 + 0.05 + fold, 0, 0);
      turn('foot' + S1, -bend * 0.9 - 0.02, 0, 0);
    }
    bones.hips.position.set(0, 1.75 - cur.sink * 0.75 + Math.abs(c) * 0.05 * going, -0.12);
    down += ((foe.state === 'dead' && t > 0.9 ? 1 : 0) - down) * Math.min(1, dt * 3.2);
    lean.rotation.x = down * 1.32;
    lean.position.y = down * 0.32;
    group.updateMatrixWorld(true);
    reachTo('R', [cur.R[0], cur.R[1] + cur.lift * 0.2 - s * 0.05 * going, cur.R[2] - s * 0.1 * going]);
    reachTo('L', [
      cur.L[0],
      cur.L[1] + breath + (foe.state === 'bag' && t < foe.windup ? Math.sin(t * 22) * 0.05 : 0),
      cur.L[2] + s * 0.3 * going,
    ]);
    // 斧頭：握在右手，拖地時讓刃尖剛好碰到雪面
    bones.handR.updateWorldMatrix(true, false);
    handW.set(0.05, -0.17, 0.02).applyMatrix4(bones.handR.matrixWorld);
    tipW.copy(handW);
    lean.worldToLocal(tipW);
    const sx = Math.sin(cur.axe),
      sz = Math.cos(cur.axe);
    let rise = cur.lift || -0.12;
    if (cur.drag > 0.01) {
      E.set(tipW.x + sx * 1.7, 0, tipW.z + sz * 1.7).applyMatrix4(lean.matrixWorld);
      rise = mix(rise, -clamp((handW.y - ground(E.x, E.z) - 0.1) / 1.95, -0.6, 0.9), cur.drag);
    }
    const flat = Math.sqrt(Math.max(0.05, 1 - Math.min(0.95, rise * rise)));
    Y.set(sx * flat, rise, sz * flat).normalize();
    X.set(0, -1, 0)
      .multiplyScalar(cur.drag)
      .addScaledVector(Z.set(sz, 0, -sx), 1 - cur.drag);
    X.addScaledVector(Y, -X.dot(Y)).normalize();
    Z.copy(X).cross(Y);
    axe.position.copy(tipW);
    axe.quaternion.setFromRotationMatrix(M.makeBasis(X, Y, Z));
    // 鬍鬚與袋子跟著慣性晃
    turnV = Math.atan2(Math.sin(foe.heading - lastH), Math.cos(foe.heading - lastH)) / Math.max(dt, 1e-3);
    lastH = foe.heading;
    beardV += (-beardA * 30 - beardV * 3.5 - turnV * 1.6 + s * going * 2.5) * dt;
    beardA = clamp(beardA + beardV * dt, -0.45, 0.45);
    turn(
      'beard',
      -cur.head[0] - cur.neck[0] - cur.chest[0] - cur.spine[0] - run * 0.2 + going * 0.12 + 0.05,
      0,
      beardA,
    );
    const dig = foe.state === 'bag' && t < foe.windup ? Math.sin(t * 19) * 0.06 : 0;
    turn('sack', -cur.chest[0] * 0.55 + dig, 0, beardA * 0.5 + dig * 0.5);
    bones.sack.scale.set(1 + dig * 0.9, 1 - dig * 0.5, 1 + dig * 0.9);
    knot.scale.setScalar(mix(knot.scale.x, foe.state === 'bag' && t < foe.windup + 0.2 ? 1.7 : 1, k));
    flap.scale.set(knot.scale.x, 1, knot.scale.x);
  }
  return {
    group,
    bones,
    axe,
    animate,
    hit() {
      flash.value = 1;
    },
    tip(out, y = 2.05) {
      return axe.localToWorld(out.set(0.5, y, 0));
    },
    hand: (out, side) => bones['hand' + side].getWorldPosition(out),
    stats() {
      let n = 0;
      group.traverse((o) => {
        if (o.isMesh) n += (o.geometry.index?.count ?? o.geometry.attributes.position.count) / 3;
      });
      return Math.round(n);
    },
  };
}
