// 通往第 44 層的銅門：石拱、門框、兩扇包銅的門，和門後往上的石階。
import { T, Batch, ball, cos, group, iron, matte, metal, pi, round, sin } from './kit.js';
import { brass } from './artisan.js';
import { block, plain, rock } from './crater-rock.js';

// 門框用坑裡的黑岩鑿成，每塊都有倒角，縫裡積著霜。
const limestone = rock({ rough: 0.86, bump: 1.1, wear: 0.55, wearC: 0x9c9fa3, crack: 0.8, bevel: 0.09 }),
  // 門扇包著舊青銅，稜上磨亮，凹處發黑。
  bronze = rock({ rough: 0.52, metal: 0.72, bump: 0.8, scale: 1.6, wear: 0.6, wearC: 0x9a7a4c, wearR: -0.15, crack: 0.15, bevel: 0.012 }),
  brick = block(),
  stone = 0x4b4b4e;
export function doors(root, z = -23.47) {
  const g = group(root, 0, 0, 0, z),
    b = new Batch();
  const shape = new T.Shape();
  shape.moveTo(-6.65, 0);
  shape.lineTo(-4.18, 0);
  shape.lineTo(-4.18, 8.5);
  shape.absarc(0, 8.5, 4.18, pi, 0, true);
  shape.lineTo(4.18, 0);
  shape.lineTo(6.65, 0);
  shape.lineTo(6.65, 14.2);
  shape.lineTo(-6.65, 14.2);
  shape.closePath();
  b.add(
    plain(new T.ExtrudeGeometry(shape, { depth: 1, bevelEnabled: false }).toNonIndexed()),
    limestone,
    stone,
    0,
    0,
    -1,
    1,
    1,
    1,
  );
  for (let s of [-1, 1]) {
    // 左右兩根門柱，一塊塊疊起來，往上略收。
    for (let j = 0; j < 6; j++) b.add(brick, limestone, [0x55565a, 0x47484c, 0x616266][(j + (s > 0)) % 3], (5.66 - 0.05 * j) * s, 0.75 + 1.52 * j, 0.42 - 0.03 * j, 2.4 - 0.12 * j, 1.5, 1.9 - 0.08 * j, 0.03 * ((j % 3) - 1), 0, 0);
    b.b(bronze, brass, 4.22 * s, 4.25, 0.56, 0.09, 8.5, 0.123);
    b.add(brick, limestone, 0x3b3b3e, s * 4.62, 5, -7, 0.91, 12, 14);
  }
  for (let j = 0; j < 35; j++) {
    const a = (pi * (j + 0.5)) / 35;
    if (j % 2 === 0) b.add(brick, limestone, [0x606165, 0x4c4d51, 0x57585c][(j / 2) % 3], 5.32 * cos(a + 0.045), 8.5 + 5.32 * sin(a + 0.045), 0.4, 2.3, 0.94, 1.7 + 0.12 * sin(j * 5), 0, 0, a + 0.045);
    b.b(bronze, brass, 4.21 * cos(a), 8.5 + 4.21 * sin(a), 0.56, 0.099, 0.39, 0.129, 0, 0, a);
  }
  // 石階盡頭的暗處。冰崖塌了以後從側面看得到，不能比門框寬。
  b.b(matte, 0x181310, 0, 6, -14, 10.2, 15, 0.86);
  // 門後的石頂，抬頭才不會看到天。兩側的牆接到頂上。
  b.add(brick, limestone, 0x35363a, 0, 13.3, -7.4, 10.3, 0.9, 13.8);
  for (const s of [-1, 1]) b.add(brick, limestone, 0x3b3b3e, s * 4.62, 12.4, -7, 0.91, 1.6, 14);
  for (let j = 0; j < 41; j++) {
    const ang = Math.max(0, j - 13) * 0.046;
    let x = 4.6 * (1 - cos(ang)),
      z = -0.15 - 0.34 * j;
    b.add(brick, limestone, j % 2 ? 0x55565a : 0x66676b, x, 0.213 * j - 0.115, z, 8.36, 0.23, 0.51, -ang * 0.37);
    b.b(metal, iron, x, 0.213 * j - 0.037, z + 0.247, 8.16, 0.069, 0.066, -ang * 0.37);
  }
  // 門楣上壓著兩層大石，參差不齊。
  for (let j = 0; j < 9; j++) b.add(brick, limestone, [0x55565a, 0x47484c, 0x616266][j % 3], -6 + 1.5 * j, 14.9 + 0.22 * sin(j * 2.3), -0.3, 1.52, 1.5 + 0.3 * sin(j * 3.1), 2.1, 0.03 * sin(j * 5), 0, 0.02 * sin(j * 7));
  for (let j = 0; j < 4; j++) b.add(brick, limestone, 0x4b4c50, -3.3 + 2.15 * j, 16.3 + 0.2 * sin(j * 4), -0.5, 2.1, 1.4 + 0.3 * sin(j), 1.8, 0.05 * sin(j * 3), 0, 0.03 * sin(j * 9));
  b.finish(g);
  const leaves = [];
  for (let s of [-1, 1]) {
    const hinge = group(g, 0, s * 4.17, 0, 0.04);
    leaves.push(hinge);
    for (let k = 0; k < 17; k++) {
      const dx = (k + 0.5) * 0.245,
        h = 8.5 + Math.sqrt(4.18 ** 2 - (4.17 - dx) ** 2);
      b.b(bronze, k % 2 ? 0x4e4238 : 0x5c4e41, -s * dx, h * 0.5, 0, 0.251, h, 0.48);
      if (k % 2 === 0)
        for (let j = 0; j < 8; j++)
          b.add(ball, metal, brass, -s * dx, 0.63 + j, 0.26, 0.041, 0.042, 0.024);
    }
    for (let y of [0.49, 2.13, 4.94, 7.71, 9.44]) {
      b.b(metal, iron, -2.31 * s, y, 0.296, 3.56, 0.154, 0.11);
      b.add(round, bronze, brass, -0.19 * s, y, 0.32, 0.203, 0.68, 0.195);
      for (let k = 1; k <= 6; k++)
        b.add(ball, bronze, brass, -s * k * 0.601, y, 0.374, 0.056, 0.056, 0.037);
    }
    b.b(bronze, brass, -4.089 * s, 6.23, 0.26, 0.133, 12.42, 0.078);
    b.finish(hinge);
    // 門扇會轉，不能跟著場景一起凍住。
    hinge.traverse((o) => o.isMesh && (o.userData.live = true));
  }
  return (open) => {
    leaves.forEach((o, i) => (o.rotation.y = (i ? 1 : -1) * 1.833 * open));
  };
}
