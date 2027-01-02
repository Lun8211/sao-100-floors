import {
  T,
  pi,
  random,
  canvas,
  wood,
  stone,
  metal,
  matte,
  iron,
  post,
  ring,
  ball,
  tile,
} from './kit.js';
import { limestone, bronze, brass } from './artisan.js';
import { glass } from './joinery.js';
import { spray, green } from './grove.js';
// 柔邊接觸陰影只落在鋪地上，不參與日光投影。
const plane = new T.PlaneGeometry(1, 1);
const mask = canvas(128, (g, n) => {
  const v = g.createRadialGradient(64, 64, 4, 64, 64, 64);
  v.addColorStop(0, '#fff9');
  v.addColorStop(0.61, '#fff5');
  v.addColorStop(1, '#fff0');
  g.fillStyle = v;
  g.fillRect(0, 0, n, n);
});
export const occlusion = new T.MeshBasicMaterial({
  map: mask,
  transparent: true,
  opacity: 0.61,
  depthWrite: false,
});
export function shadowFoot(b, x, z, w, d, y = 0.081) {
  b.add(plane, occlusion, 0x2d2016, x, y, z, w, d, 1, 0, -pi / 2);
}
// 每段牆腳獨立配石，舊屋在濕角長苔，讓出門檻和通道。
export function wear(b, q, w, slot, bay, near) {
  const R = random((q.seed + Math.round(100 * w)) >>> 0);
  const age = q.age / 162;
  for (let row = 0; row < (near ? 2 : 1); row++) {
    let left = -w * 0.5;
    while (left < w * 0.5 - 0.05) {
      const width = Math.min(0.61 + R() * 0.97, w * 0.5 - left),
        x = left + width * 0.5;
      left += width;
      if (slot !== -1 && Math.abs(x - ((slot + 0.5) * bay - w * 0.5)) < 1.7 + width / 2) continue;
      const color = new T.Color(row ? 0xe0d2b6 : 0xcabb9f).multiplyScalar(1 - age * R() * 0.41);
      b.b(
        limestone,
        color,
        x,
        0.22 + row * 0.37,
        0.135,
        Math.max(0.04, width - 0.027),
        0.344,
        0.125 + R() * 0.043,
        0,
        0,
        (R() - 0.5) * age * 0.052,
      );
      if (!row && near && R() < age * 0.52) {
        for (let j = 0; j < 4; j++)
          b.add(
            spray,
            green,
            j % 2 ? 0x91a052 : 0xb1b864,
            x + (R() - 0.5) * width,
            0.16,
            0.277,
            0.27 + R() * 0.33,
            0.21 + R() * 0.41,
            0.34,
            R() * pi,
            0.44,
          );
      }
    }
  }
  if (!near) return;
  for (const sign of [-1, 1]) {
    const edge = sign * (w * 0.5 - 0.25);
    for (let j = 0; j < 4; j++) {
      b.b(
        stone,
        j % 2 ? 0xd2c4a8 : 0xe0d2b6,
        edge,
        0.94 + j * 0.29,
        0.062,
        j % 2 ? 0.43 : 0.54,
        0.269,
        0.203,
      );
      if (R() < age)
        b.b(
          limestone,
          0xb3a486,
          edge + sign * (R() - 0.5) * 0.22,
          0.87 + j * 0.29,
          0.174,
          0.11 + R() * 0.16,
          0.046,
          0.04,
          0,
          0,
          R() * 0.43,
        );
    }
  }
}
// 出挑窗在支架上落座，正面和側面都設玻璃與木格。
export function oriel(b, q, x, y, w, near) {
  const c = q.wood;
  b.b(wood, c, x, y, 0.57, w, 2.34, 1.16);
  b.b(wood, 0xb98a5a, x, y - 1.23, 0.64, w + 0.26, 0.21, 1.41);
  for (const s of [-1, 1]) {
    b.b(glass, 0xc3d4ca, x + s * w * 0.5, y, 0.59, 0.083, 1.94, 0.81);
    b.beam(wood, c, [x + s * w * 0.38, y - 1.95, 0.1], [x + s * w * 0.38, y - 1.23, 1.02], 0.177);
  }
  for (let j = -1; j <= 1; j++) {
    const u = x + j * w * 0.302;
    b.b(glass, 0xa3b7bb, u, y, 1.166, w * 0.267, 1.96, 0.105);
    if (near) {
      b.b(wood, c, u, y, 1.24, 0.05, 2, 0.06);
      for (let i = -1; i <= 1; i++) b.b(wood, c, u, y + i * 0.535, 1.247, w * 0.277, 0.064, 0.052);
    }
  }
  b.b(tile, q.roof, x, y + 1.27, 0.73, w + 0.23, 0.159, 1.51, 0, 0.167);
  if (!near) return;
  for (let j = -3; j <= 3; j++) {
    b.add(ball, bronze, brass, x + (j * w) / 7, y - 1.23, 1.366, 0.041, 0.041, 0.035);
    b.b(wood, c, x + (j * w) / 7, y + 1.067, 1.24, 0.083, 0.137, 0.36);
  }
}
const cluster = new T.SphereGeometry(1, 6, 4);
const roses = [0xff8a77, 0xffdcb8, 0xe2a9d8, 0xffbf52, 0xf9bfb2];
export function garland(b, q, x, y, z, w, key) {
  const R = random(q.seed + key);
  for (let j = 0; j < 11; j++) {
    const u = x + w * ((j + 0.5) / 11 - 0.5),
      v = z + 0.16 * R(),
      rise = 0.08 + 0.26 * R();
    const shade = new T.Color(0xa8be64).multiplyScalar(0.69 + 0.54 * R());
    b.add(spray, green, shade, u, y + rise * 0.44, v, 0.56, 0.53 + rise, 0.5, R() * pi, 0.5);
    if (j % 3 === 0)
      b.add(spray, green, 0x92b65a, u, y - 0.18, v + 0.23, 0.52, 0.92, 0.42, R() - 0.5, 0.15, pi);
    const col = roses[(q.seed + (j % 5 === 0 ? 1 : 0)) % 5];
    for (let k = 0; k < 5; k++) {
      const a = k * pi * 0.4;
      b.add(
        cluster,
        matte,
        col,
        u + 0.071 * Math.cos(a),
        y + rise + 0.063 * Math.sin(a),
        v + 0.12,
        0.068,
        0.059,
        0.044,
        a,
        0.36,
      );
    }
    b.add(cluster, matte, 0xf8cd63, u, y + rise, v + 0.158, 0.039, 0.042, 0.028);
  }
}
export function doorCraft(b, q, x) {
  const c = q.wood;
  for (const s of [-1, 1]) {
    const u = x + s * 0.64;
    if (q.type === 3 || q.gear === 'lantern') {
      b.b(wood, c, u, 2.19, 0.215, 0.91, 0.86, 0.087);
      b.b(glass, 0xdaa981, u, 2.19, 0.264, 0.77, 0.71, 0.057);
      for (let i = -1; i <= 1; i++) b.b(wood, c, u + i * 0.219, 2.19, 0.298, 0.039, 0.74, 0.053);
      b.b(wood, c, u, 2.19, 0.31, 0.83, 0.053, 0.066);
    } else if (q.type === 1) {
      for (const dy of [0.96, 2.15]) b.b(wood, c, u, dy, 0.219, 1.21, 0.091, 0.086, 0, 0, s * 0.67);
    } else {
      for (let j = 0; j < 6; j++)
        b.add(ball, bronze, brass, u + s * 0.425, 0.43 + j * 0.457, 0.262, 0.039, 0.045, 0.032);
    }
    for (let j = 0; j < 3; j++)
      b.add(ball, bronze, brass, x + s * 1.18, 0.5 + j * 1.12, 0.29, 0.044, 0.041, 0.041);
  }
  const depth = 1.16 + 0.16 * q.trim;
  for (let j = -5; j <= 5; j++) {
    const u = x + j * 0.33;
    b.add(post, tile, q.roof, u, 4.108, depth * 0.424, 0.071, depth + 0.05, 0.071, 0, pi * 0.5 + 0.33);
  }
  for (let j = 0; j < 4; j++) {
    const a = j * pi * 0.5;
    b.add(
      post,
      metal,
      iron,
      x - 1.65 + Math.cos(a) * 0.163,
      2.66,
      0.69 + Math.sin(a) * 0.163,
      0.019,
      0.48,
      0.019,
    );
  }
}
