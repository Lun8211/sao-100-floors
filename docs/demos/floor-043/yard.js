import { T, pi, cos, sin, tau, metal, wood, iron, ball, round, tile, ring, matte } from './kit.js';
import { brass, bronze, limestone, ebony } from './artisan.js';

import { oakBeam as chestnut } from './lane.js';

const oak = 0xbb7841,
  pale = 0xe0ae72;
const hoop = new T.TorusGeometry(1, 0.063, 8, 64);
const ironRim = new T.CylinderGeometry(1, 1, 1, 64, 1, true);
const woodRim = new T.CylinderGeometry(1, 1, 1, 48, 1, true);
// 輪輞分段，箍鐵環繞外緣；輪轂的軸孔朝向局部 +Z。
export function wheel(b, x, y, z, r, yaw, count = 14) {
  const P = (u, v, d = 0) => [x + u * cos(yaw) + d * sin(yaw), y + v, z - u * sin(yaw) + d * cos(yaw)];
  const shaft = (g, m, c, rad, thick, d = 0) =>
    b.add(g, m, c, ...P(0, 0, d), rad * r, thick * r, rad * r, yaw, pi / 2);
  shaft(ironRim, metal, iron, 1.018, 0.193);
  shaft(woodRim, chestnut, oak, 0.902, 0.186);
  shaft(round, chestnut, 0xb77443, 0.226, 0.332);
  shaft(round, chestnut, 0xd2995b, 0.161, 0.462);
  for (const s of [-1, 1]) {
    b.add(hoop, chestnut, oak, ...P(0, 0, s * 0.072 * r), 0.96 * r, 0.96 * r, 0.73 * r, yaw);
    shaft(round, metal, 0x483323, 0.188, 0.043, s * 0.182);
    shaft(round, bronze, 0x8f5429, 0.156, 0.036, s * 0.234);
    shaft(round, matte, 0x1d110d, 0.084, 0.017, s * 0.255);
  }
  for (let j = 0; j < count; j++) {
    const a = (tau * j) / count,
      f = (u, d = 0) => P(r * u * cos(a), r * u * sin(a), d * r);
    b.beam(chestnut, j % 2 ? oak : pale, f(0.15), f(0.953), 0.074 * r, 0.088 * r);
    b.add(ball, bronze, brass, ...f(0.965, 0.119), 0.018 * r, 0.018 * r, 0.018 * r);
    b.add(ball, metal, 0x694628, ...f(0.187, 0.172), 0.021 * r, 0.021 * r, 0.021 * r);
  }
}
// 木架以相同榫接語彙分別承載車輪和水門絞盤。
export function timberRoof(b, x, z, w, d, h, steep = 0.34) {
  for (const i of [-1, 1])
    for (const j of [-1, 1]) {
      const X = x + w * i * 0.5,
        Z = z + d * j * 0.5;
      b.b(chestnut, 0x92502d, X, h * 0.5, Z, 0.258, h, 0.258);
      b.b(limestone, 0xc9ac86, X, 0.207, Z, 0.386, 0.414, 0.39);
      for (const y of [0.46, h - 0.44, h - 0.27]) b.b(metal, iron, X, y, Z, 0.286, 0.075, 0.29);
      b.beam(chestnut, oak, [X, h - 0.87, Z], [X - i * 0.88, h - 0.1, Z], 0.154);
      b.beam(chestnut, 0x754021, [X, h - 0.87, Z], [X, h - 0.1, Z - j * 0.85], 0.143);
      for (const y of [h - 0.78, h - 0.32, h - 0.14])
        b.add(ball, bronze, brass, X, y, Z + j * 0.136, 0.045, 0.045, 0.034);
    }
  for (const s of [-1, 1]) {
    b.b(chestnut, 0x814524, x, h, z + d * s * 0.5, w + 0.65, 0.26, 0.256);
    b.b(chestnut, ebony, x + s * w * 0.5, h, z, 0.248, 0.26, d + 0.42);
    const rise = (w / 2 + 0.48) * steep;
    b.b(
      tile,
      s > 0 ? 0xb95a29 : 0xc8743b,
      x + s * (w / 4 + 0.24),
      h + 0.19 + rise * 0.5,
      z,
      (w / 2 + 0.56) * Math.sqrt(1 + steep * steep),
      0.127,
      d + 0.94,
      0,
      0,
      -s * Math.atan(steep),
    );
    for (let j = 0; j <= 14; j++) {
      const u = z + (d + 0.78) * (j / 14 - 0.5);
      b.beam(chestnut, oak, [x, h + 0.27 + rise, u], [x + s * (w / 2 + 0.5), h + 0.117, u], 0.133);
    }
    b.b(chestnut, 0x834b25, x + s * (w / 2 + 0.46), h + 0.092, z, 0.145, 0.22, d + 1.06);
    for (let k = -4; k <= 4; k++)
      b.add(
        ball,
        metal,
        0xc18a49,
        x + s * (w / 2 + 0.54),
        h + 0.08,
        z + k * d * 0.12,
        0.027,
        0.027,
        0.027,
      );
  }
  b.add(round, wood, 0x9f5832, x, h + 0.32 + (w / 2 + 0.48) * steep, z, 0.119, d + 1, 0.119, 0, pi / 2);
}
