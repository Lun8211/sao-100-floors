import { T, pi, sin, cos, group, Batch, metal, iron, ball, round, matte, wood } from './kit.js';
import { step, gate } from './layout.js';
import { bronze, brass, intarsia, limestone, pavement, azur } from './artisan.js';
import { stucco } from './stucco.js';
import { hall, lamp, canopy } from './market.js';
import { spill, shine } from './glow.js';
import { crown } from './grove.js';
import { tub, cascade } from './garden.js';
import { oriel, arch } from './frontage.js';

// 街樹立在人行道內側，樹冠避開店面的雨棚：[x, z, 高]。
const trees = [
  [-18.48, 29.57, 9.03],
  [-17.28, 57.27, 11.27],
  [-19.08, 71.12, 9.03],
  [-18.48, 112.67, 9.03],
  [19.12, 30.01, 9.03],
  [18.51, 57.72, 11.27],
  [17.91, 71.57, 9.03],
  [19.44, 113.93, 9.03],
];
export function duskStreet(scene) {
  const pivot = group(scene, -step),
    stage = group(pivot, 0, 0, 0, -gate + 7.3);
  const b = new Batch();
  b.b(pavement, 0xf1ceb5, 0, 0.058, 369, 40, 0.089, 755);
  b.b(intarsia, 0xffe6c8, 0, 0.088, 18, 40, 0.054, 16.3);
  for (const side of [-1, 1]) {
    for (const off of [0, 0.53]) {
      b.b(bronze, brass, side * (6.42 + off), 0.111, 404, 0.174, 0.025, 757);
      b.b(metal, iron, side * (6.64 + off), 0.106, 404, 0.029, 0.022, 757);
    }
    for (let i = 0; i < 164; i++) {
      b.b(limestone, 0xdebd91, side * 19.94, 0.146, 18 + i * 1.37, 0.311, 0.18, 1.344);
    }
  }
  b.finish(stage, false);
  const lamps = new T.MeshStandardMaterial({ color: 0xf7ad59, roughness: 0.31, emissive: 0xff9620 });
  const glass = lamps.clone();
  const copper = 0x587771;
  for (const [x, z, h] of trees) crown(b, x, z, h);
  for (const side of [-1, 1]) {
    const block = group(stage, (-side * pi) / 2, side * 22.65, 0, 0);
    const face = new Batch();
    for (let j = 0; j < 16; j++) {
      const dist = 23.9 + j * 13.85;
      const x = dist * side;
      const h = [12.43, 13.16, 12.32, 14.53, 11.93, 13.18, 11.61][(j + (side === 1 ? 2 : 0)) % 7];
      const z = 0.32 * sin(j * 2.17 + side);
      const id = 3 + j + side;
      hall(face, x, z, 13.76, h, id, j < 6);
      if (j < 9) {
        const u = x + (j % 2 ? 3.36 : -3.36);
        oriel(face, u, 7.02, z + 0.46, 1.43, j % 2 === 1);
        if (j % 3 === 2) arch(face, x - 1.8, z + 0.04, 4.84);
        if (j % 2 === 0) canopy(face, x - 3.16, 4.12, z + 0.37, 4.24, 2.16, 0xb46837);
        for (let k = 0; k < 3; k++) {
          tub(
            face,
            x - 4.43 + 4.62 * k,
            z + 2.32,
            1.22 + sin(k + j) * 0.24,
            [0xf36180, 0xfef5df, 0xd381fe][(j + k) % 3],
          );
        }
        cascade(face, x + 3.15, 5.77, z + 1.06, 2.18, 1.85, 6, j % 2 ? 0xff8faa : 0xfdcb53);
      }
      for (let k of [-1, 1]) {
        const a = x + 6.28 * k;
        lamp(face, a, 3.09, z + 1.47, 1.29);
        spill(face, a, 0.14, z + 2.5, 3.6);
        face.b(bronze, brass, a, 4.51, z + 0.75, 0.095, 0.108, 1.41);
        face.add(round, lamps, 0xffbf5a, a, 3.1, z + 1.47, 0.243, 0.685, 0.243);
        for (let n = -1; n <= 1; n++)
          face.b(glass, 0xffbd7f, x + 3.24 * k + n * 0.68, 7.1, z + 0.498, 0.54, 1.91, 0.039);
      }
      if (j % 3 !== 0) {
        const u = x + 3.17;
        for (let i = 0; i < 10; i++) {
          const a = ((i + 0.5) * pi) / 20;
          face.b(
            azur,
            copper,
            u,
            3.91 + 1.32 * cos(a),
            z + 0.43 + 1.66 * sin(a),
            5.01,
            0.132,
            0.282,
            0,
            a,
          );
          for (const dx of [-2.48, -1.25, 0, 1.25, 2.48])
            face.b(
              bronze,
              brass,
              u + dx,
              3.94 + 1.39 * cos(a),
              z + 0.43 + 1.74 * sin(a),
              0.064,
              0.092,
              0.293,
              0,
              a,
            );
        }
      }
    }
    for (let j = 0; j < 26; j++) {
      const z = 251 + j * 17.82;
      if (Math.abs(z - 549) < 17) continue;
      const x = z * side;
      const h = 10.6 + (j % 4) * 1.17;
      face.b(stucco, [0xf6d4a4, 0xf8ecd5, 0xecba86, 0xf5dfa9][j % 4], x, h * 0.5, -3.29, 17.76, h, 6.72);
      face.b(wood, 0xc27a4c, x, h + 0.68, -2.52, 17.84, 0.48, 9.17, 0, 0.37);
      for (let a = -1; a < 2; a++) {
        face.b(wood, 0x582d1e, x + a * 5.84, 6, 0.22, 0.283, 12, 0.44);
        face.b(matte, 0x493929, x + a * 5.84 + 2, 2, 0.22, 2.9, 4, 0.38);
        face.b(matte, j % 3 === 0 ? 0x90634f : 0x563423, x + a * 5.84 + 2, 7.14, 0.22, 2.16, 2.5, 0.31);
        if (j % 2 === 0) {
          face.b(glass, 0xe9b55f, x + a * 5.84, 3, 0.77, 0.34, 0.61, 0.43);
          shine(face, x + a * 5.84, 3, 0.9, 1.6);
        }
      }
    }
    face.finish(block);
  }
  // 側樓下沿石欄及上方檐梁，街心保持淨空。
  const rail = group(stage, -0.531, 1.92, -0.789, 3.54);
  const trim = new Batch();
  for (let j = -8; j <= 7; j++) {
    const u = j * 0.72;
    trim.b(limestone, 0x957f6e, u, 8.27, 0, 0.711, 1.32, 0.46);
    trim.b(limestone, 0xd1b89f, u, 8.99, 0, 0.713, 0.174, 0.57);
  }
  trim.b(limestone, 0xbda283, -0.08, 8.72, 0, 0.74, 1.67, 0.726);
  trim.b(limestone, 0xd8bea1, -0.08, 9.56, 0, 0.81, 0.13, 0.824);
  cascade(trim, -0.11, 9.25, -0.256, 1.61, 1.41, 7, 0xff9fb8);
  trim.finish(rail);
  b.b(wood, 0x56321f, 0, 10.045, 3.53, 22, 0.17, 1.5);
  b.b(metal, iron, 0, 9.955, 4.13, 22, 0.182, 0.216);
  for (let j = -18; j <= 18; j++) {
    b.b(wood, 0x875332, j * 0.51, 9.983, 3.62, 0.116, 0.154, 1.75);
    b.add(ball, bronze, brass, j * 0.51, 9.915, 4.002, 0.034, 0.035, 0.033);
  }
  b.finish(stage);
  return (visible, warm) => {
    pivot.visible = visible;
    lamps.emissiveIntensity = warm ? 2.46 : 0.038;
    glass.emissiveIntensity = warm ? 0.38 : 0.038;
  };
}
