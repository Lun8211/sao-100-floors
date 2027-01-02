import { chasing, blossom, lintel } from './ornament.js';
import { oriel, planter, arch, guild } from './frontage.js';
import { lupins } from './grove.js';
import { cascade, tub, wrought } from './garden.js';
import { weather } from './maritime.js';
import { mirrorLayer } from './optics.js';
import {
  T,
  pi,
  tau,
  sin,
  cos,
  Batch,
  group,
  mesh,
  metal,
  matte,
  wood,
  iron,
  round,
  ball,
  post,
  ring,
} from './kit.js';
import { step, gate } from './layout.js';
import {
  brass,
  bronze,
  teal,
  azur,
  limestone,
  pavement,
  intarsia,
  disk,
  sphere,
  shade,
  pipe,
} from './artisan.js';
import { tree, hall, arcade, stalls } from './market.js';
import { plazaTrees, plazaBeds, avenueTrees } from './plaza-trees.js';

weather(azur, 'copper');
weather(bronze, 'copper');
weather(limestone, 'stone');
function portal(root) {
  const b = new Batch();
  for (let j = 0; j < 3; j++) {
    const r = 5.4 - j * 0.31;
    b.add(disk, limestone, 0xffe1b9, 0, 0.14 + j * 0.117, 0, r, 0.125, r);
    b.add(disk, bronze, brass, 0, 0.2 + j * 0.117, 0, r, 0.026, r);
  }
  // 台緣分割為楔形石階，接縫與黃銅飾線不共面。
  for (let j = 0; j < 3; j++) {
    const r = 5.4 - 0.31 * j,
      y = 0.14 + 0.117 * j;
    const sector = new T.CylinderGeometry(
      r + 0.011,
      r + 0.015,
      0.118,
      6,
      1,
      true,
      0.002,
      tau / 52 - 0.004,
    );
    for (let k = 0; k < 52; k++) {
      const a = (tau * (k + j * 0.5)) / 52;
      b.add(
        sector,
        limestone,
        [0xf6d6ad, 0xffecc8, 0xe4c5a3, 0xe0b994][(k * 7 + j) % 4],
        0,
        y,
        0,
        1,
        1,
        1,
        a,
      );
    }
    const nose = new T.TorusGeometry(r, 0.014, 6, 182);
    b.add(nose, bronze, brass, 0, y + 0.06, 0, 1, 1, 1, 0, pi / 2);
  }
  b.add(disk, azur, 0x9ac0ad, 0, 0.537, 0, 4.51, 0.21, 4.51);
  for (const r of [1.37, 1.51, 3.23, 3.3, 4.37, 4.48]) {
    const g = new T.TorusGeometry(r, 0.034, 8, 120);
    b.add(g, metal, brass, 0, 0.654, 0, 1, 1, 1, 0, pi / 2);
  }
  for (let j = 0; j < 14; j++) {
    const a = (tau * j) / 14;
    for (let s of [-1, 1]) {
      const curve = [];
      for (let k = 0; k <= 25; k++) {
        const t = k / 25,
          theta = 1.56 * pi * t;
        const x = s * (0.385 + 0.53 * (1 - 0.72 * t) * cos(theta)),
          z = 3.86 - 0.486 * (1 - 0.72 * t) * sin(theta);
        curve.push([sin(a) * z + cos(a) * x, 0.661, cos(a) * z - sin(a) * x]);
      }
      pipe(root, curve, 0.021, brass, metal, 24);
    }
    b.add(sphere, metal, brass, sin(a) * 4.365, 0.677, cos(a) * 4.365, 0.054, 0.054, 0.054);
    for (let k of [-1, 1]) {
      const curve = [];
      for (let m = 0; m <= 14; m++) {
        const t = m / 14,
          r = 1.51 + t * 1.75,
          u = a + k * 0.195 * sin(t * pi);
        curve.push([r * sin(u), 0.654, r * cos(u)]);
      }
      pipe(root, curve, 0.025, brass, metal, 16);
    }
  }
  b.finish(root);
  const archRoot = group(root);
  archRoot.scale.x = 0.882;
  chasing(b);
  for (const s of [-1, 1]) {
    const x = s * 1.7;
    b.add(round, bronze, brass, x, 0.7, 0, 0.525, 0.13, 0.525);
    b.add(round, azur, teal, x, 0.78, 0, 0.457, 0.11, 0.457);
    for (let j = 0; j < 12; j++)
      b.add(
        ball,
        metal,
        brass,
        x + sin((j * pi) / 6) * 0.42,
        0.817,
        cos((j * pi) / 6) * 0.42,
        0.038,
        0.038,
        0.038,
      );
    const pts = [
      [1.7, 0.8],
      [1.675, 2.52],
      [1.54, 3.2],
      [1.18, 3.85],
      [0.6, 4.36],
      [0, 4.78],
    ].map(([u, y]) => [s * u, y, 0]);
    pipe(archRoot, pts, 0.107, 0x598b78, azur);
    for (let u of [-1, 1])
      pipe(
        archRoot,
        pts.map(([x, y]) => [x + u * s * 0.128, y + u * (y - 0.8) * 0.032, 0.098]),
        0.031,
        brass,
      );
    for (let k of [-1, 1]) {
      const path = [
        [1.89, 0.76],
        [1.71, 1.23],
        [1.48, 2.53],
        [1.43, 3.2],
        [1.63, 3.83],
        [1.17, 4.18],
        [0, 4.49],
      ].map(([u, y], i) => [s * u, y, k * (0.21 + 0.04 * sin(i))]);
      pipe(archRoot, path, 0.043, brass);
      pipe(
        archRoot,
        path.map(([x, y, z]) => [x * 0.945, y - 0.06, z]),
        0.028,
        0xa16a31,
      );
    }
    for (let j = 0; j < 11; j++)
      b.add(ball, metal, brass, x, 0.96 + j * 0.15, 0.206, 0.022, 0.022, 0.022);
  }
  for (const s of [-1, 1]) {
    pipe(
      archRoot,
      [
        [s * 1.61, 0.79, 0.21],
        [s * 1.83, 1.97, 0.18],
        [s * 1.57, 3.19, 0.196],
        [s * 0.91, 4.16, 0.17],
        [0, 4.79, 0.19],
      ],
      0.036,
      brass,
    );
    for (let j = 0; j < 6; j++)
      b.add(sphere, metal, brass, s * (1.82 - j * 0.03), 1.16 + j * 0.28, 0.172, 0.029, 0.029, 0.03);
  }
  b.add(sphere, metal, brass, 0, 4.82, 0, 0.125, 0.13, 0.125);
  b.finish(archRoot);
  // 銅胎分段鑲嵌，兩側底座和冠頂加鉚釘。
  for (let j = 0; j < 70; j++) {
    const a = (tau * j) / 70;
    for (let r of [1.41, 3.27, 4.464])
      b.add(ball, bronze, 0xffda87, r * sin(a), 0.685, r * cos(a), 0.019, 0.013, 0.019);
  }
  for (const k of [-1, 1]) {
    for (let j = 0; j < 43; j++) {
      const a = (pi * j) / 84;
      const x = k * 1.687 * 0.882 * cos(a),
        y = 2.55 + 1.86 * sin(a);
      if (j % 3 === 0) b.add(sphere, bronze, brass, x, y, 0.198, 0.023, 0.023, 0.026);
    }
  }
  b.finish(root);
  shade(root, 0, 0.096, 0, 13, 13, 0.82);
  const shape = new T.Shape();
  shape.moveTo(-1.65, 0.7);
  shape.lineTo(-1.65, 2.5);
  shape.bezierCurveTo(-1.65, 3.6, -0.9, 4.1, 0, 4.61);
  shape.bezierCurveTo(0.9, 4.1, 1.65, 3.6, 1.65, 2.5);
  shape.lineTo(1.65, 0.7);
  mesh(
    archRoot,
    new T.ShapeGeometry(shape),
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: T.DoubleSide,
      vertexShader: `varying vec2 p;void main(){p=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader: `varying vec2 p;void main(){
    float f=sin(p.y*35.+sin(p.x*4.+p.y)*1.6+sin(p.x*11.-p.y)*.36);
    float ripples=sin(32.*p.y+sin(p.x*8.+p.y)+sin(p.x*3.-p.y)*2.);
    float a=.105+.31*pow(abs(p.x)/1.68,3.)+.12*smoothstep(.93,1.,f+ripples*.22);
    gl_FragColor=vec4(.21,.65,.81,a);
   }`,
    }),
  );
}
// 拱廊原高 7.1 公尺，旁邊的涼亭和路燈都只有 4.2 公尺。縮到 5.8 公尺才相稱，棚沿仍高過人頭。
const booth = 0.82;
export function workshops(scene) {
  const plaza = group(scene),
    street = group(scene, -step);
  const transfer = group(scene);
  portal(transfer);
  mirrorLayer(transfer);
  const b = new Batch();
  b.b(intarsia, 0xf0dbbb, 0, 0.079, 0, 43, 0.026, 43);
  for (const s of [-1, 1]) {
    // 廊頂與樓房分別偏轉，讓人在圓台就能看見沿街的縱深。
    const wing = group(plaza, s < 0 ? 0.68 : -0.52, s < 0 ? -16.85 : 13.7, 0, s < 0 ? -31.84 : -39.4);
    const facade = new Batch();
    hall(facade, 0, 0, s < 0 ? 23 : 12.16, s < 0 ? 11.45 : 11.96, s + 2);
    for (let j = 0; j < (s < 0 ? 4 : 3); j++)
      tub(facade, (s < 0 ? -8.64 : -5.43) + j * 5.56, 1.78, 1.12, j % 2 ? 0xffa5d9 : 0xffed9b);
    cascade(facade, s * 5.43, 8.96, 0.97, 1.95, 4.63, 5, 0xffccb0);
    if (s < 0) {
      arch(facade, 6.89, 0, 4.61);
      oriel(facade, 6.89, 8.26, 1.06, 1.53, true);
    } else oriel(facade, -2.94, 8.51, 0.48, 1.48, false);
    lintel(facade, s < 0 ? 6.89 : -2.94, s < 0 ? 5.9 : 6.23, 1.98, 4.32);
    facade.finish(wing);
    const gallery = group(
      plaza,
      s < 0 ? 0.86 : -0.81,
      s < 0 ? -17.08 : 18.35,
      0,
      s < 0 ? -10.8 : -10.72,
    );
    gallery.scale.setScalar(booth);
    const vault = new Batch();
    arcade(vault, 0, 0, s < 0 ? 13.5 : 13.6);
    vault.finish(gallery);
    if (s > 0) {
      const second = group(plaza, -0.68, 11.68, 0, -26.54);
      second.scale.setScalar(booth);
      const stalls = new Batch();
      arcade(stalls, 0, 0, 9.52);
      stalls.finish(second);
    }

    hall(b, s * 14, -59, 14, 12.6, 3 - s);
    if (s === 1) {
      const lane = group(plaza, -2.025, 24.7, 0, -27);
      const shop = new Batch();
      hall(shop, 0, 0, 21, 10.7, 5);
      hall(shop, -20, 0, 18.7, 9.54, 6, false);
      hall(shop, -39, 0, 18.7, 11.32, 7, false);
      shop.finish(lane);
      const far = group(plaza, 1.093, 26.54, 0, -51);
      const alley = new Batch();
      for (let j = 0; j < 3; j++) hall(alley, j * 14.6, 0, 14.3, 9.76 + (j % 2) * 2.9, j + 1, false);
      alley.finish(far);
    }
    const side = group(plaza, -s * 1.43, s * 9.25, 0, -46.31);
    const extra = new Batch();
    hall(extra, 0, 0, 17, 8.84, 2 - s);
    hall(extra, -s * 17, 0, 16.5, 11.6, 4 + s, false);
    extra.finish(side);
    hall(b, s * 13.7, -80, 15, 12.9, s + 2, false);
  }
  for (const [x, z, h, bloom = false] of plazaTrees) tree(b, x, z, h, bloom);
  for (const [x, z, h, bloom = false] of plazaBeds) {
    tree(b, x, z, h, bloom);
    planter(b, x, z, bloom);
  }
  // 廣場北側拱廊，鏡頭從透明門面望向街心。
  for (const s of [-1, 1]) {
    const row = group(plaza, -s * 1.492, 6.7 * s, 0, -93);
    const lane = new Batch();
    hall(lane, 0, 0, 19, 9.72, 3 + s, false);
    hall(lane, -s * 18.35, 0, 17.34, 11.3, 2 + s, false);
    // 只在北側廣場內側延伸轉移門後的視線，不改城區道路邊界。
    hall(lane, -s * 30.24, 0.83, 6.48, s < 0 ? 8.7 : 10.9, 3 + s, false);
    lane.finish(row);
    for (let i = 0; i < 5; i++) {
      const z = -56 - 14.19 * i,
        x = s * (8.2 - 0.811 * i + 0.39 * sin(4 * i));
      const inner = group(plaza, -s * (1.17 + 0.24 * cos(i)), x, 0, z);
      const detail = new Batch();
      for (let k = -1; k <= 1; k++) {
        const u = k * 3.81;
        detail.add(post, limestone, 0xeac18c, u, 2.06, 0.12, 0.243, 4.02, 0.243);
        for (const y of [0.29, 3.78, 4.06])
          detail.add(round, limestone, 0xffdbad, u, y, 0.12, 0.36, 0.24, 0.36);
      }
      detail.b(wood, 0x593319, 0, 4.28, 0, 8.21, 0.3, 2.3);
      detail.b(azur, 0x7aa497, 0, 4.7, 0, 8.26, 0.34, 2.62, 0, 0.22);
      for (const k of [-1, 1]) wrought(detail, k * 1.905, 2.49, 0.18, 3.76);
      detail.finish(inner);
    }
  }
  // 高處懸挑桁架，在市集上方留出天光。
  {
    const z = -134;
    for (let i = -4; i < 4; i++) {
      const x = i * 30 + 15;
      b.b(metal, iron, x, 48, z + 1, 1.7, 16, 2);
      for (let k = 0; k < 16; k++) {
        const a = (pi * (k + 0.5)) / 16;
        b.b(bronze, 0x9d8257, x + 15 + 15 * cos(a), 40 + 8 * sin(a), z + 1, 0.87, 3, 1, 0, 0, a);
        b.add(ball, metal, brass, x + 15 + 15 * cos(a), 40 + 8 * sin(a), z + 1.75, 0.24, 0.24, 0.24);
      }
    }
    for (let i = -3; i <= 3; i++) {
      const x = i * 30 + 15;
      for (const side of [-1, 1]) {
        b.beam(bronze, brass, [x, 40, z + 2], [x + side * 13, 48.2, z + 2], 0.29);
        b.add(ring, metal, brass, x + side * 2.6, 45.2, z + 1.8, 1.5, 1.5, 1.5);
      }
      b.add(post, bronze, brass, x, 40.6, z + 1.5, 1.27, 0.82, 1.27);
      b.add(ball, bronze, brass, x, 39.87, z + 1.56, 0.82, 0.95, 0.82);
    }
    for (let j = -32; j <= 32; j++) {
      b.b(bronze, 0x956d44, j * 3, 50.45, z + 2.38, 0.31, 3.18, 0.32);
      b.add(ball, metal, brass, j * 3, 52.1, z + 2.38, 0.28, 0.28, 0.28);
    }
    for (const h of [46.85, 48.98, 51.86]) b.b(bronze, brass, 0, h, z + 2.38, 203, 0.31, 0.56);
    b.b(metal, iron, 0, 48, z, 230, 2, 5);
    for (let i = -8; i < 8; i++) {
      b.beam(metal, iron, [i * 15, 46, z], [(i + 1) * 15, 54, z], 0.71);
      b.beam(metal, iron, [i * 15, 54, z], [(i + 1) * 15, 46, z], 0.71);
      b.b(metal, iron, i * 15, 54, z, 16, 0.89, 1);
    }
  }
  for (let k = 0; k < 196; k++) {
    const a = k * 2.41,
      r = 5.4 + (k % 13) * 0.341;
    b.add(
      ball,
      matte,
      k % 4 === 0 ? 0xc0713e : 0xffb1ac,
      r * cos(a),
      0.104,
      r * sin(a),
      0.021,
      0.006,
      0.041,
      a,
    );
  }
  b.finish(plaza);
  mirrorLayer(plaza);
  const streetGround = new Batch();
  streetGround.b(intarsia, 0xd9bfa5, 0, 0.079, -121, 40, 0.026, 10);
  streetGround.b(pavement, 0xccdadd, 0, 0.055, -(gate + 126) / 2, 40, 0.049, gate - 126);
  for (const s of [-1, 1])
    for (const x of [3.32, 3.53]) {
      streetGround.b(bronze, brass, x * s, 0.09, -(gate + 126) / 2, 0.117, 0.035, gate - 126);
    }
  streetGround.finish(street, false);
  stalls(street);
  for (const s of [-1, 1]) {
    // 廣場出口的轉角店，沿街端止於主路起點。
    const near = group(street, (-s * pi) / 2, s * (s < 0 ? 8.29 : 8.48), 0, -125.3);
    const shop = new Batch();
    hall(shop, 0, 0, 8.88, s < 0 ? 7.85 : 8.31, s < 0 ? 3 : 1, true);
    cascade(shop, s * 3.47, 6.58, 0.88, 1.43, 3.91, 6, 0xff9dbe);
    for (const j of [-1, 1]) {
      tub(shop, s * (j < 0 ? -3.63 : 1.26), 1.49, j < 0 ? 0.98 : 1.17, s < 0 ? 0xffedbf : 0xfffbdf);
    }
    lupins(shop, s * 1.22, 1.14, 1.7, 1.3);
    cascade(shop, -s * 3.89, 5.89, 0.746, 1.51, 4.31, 8, s < 0 ? 0xe3ed87 : 0xff9593);
    oriel(shop, -s * 2.24, 6.88, 0.66, 1.23, s > 0);
    if (s < 0) arch(shop, -s * 2.24, 0, 4.23);
    lintel(shop, -s * 2.24, 5.34, 1.81, 4.26);
    shop.finish(near);
  }
  const avenue = new Batch();
  for (const [x, z, h] of avenueTrees) tree(avenue, x, z, h);
  for (const s of [-1, 1]) {
    const row = group(street, (-s * pi) / 2, 24 * s, 0, 0);
    const shops = new Batch();
    for (let j = 0; j < 8; j++) {
      const d = 150 + j * 22.3;
      towerFront(shops, s, j, -s * d);
      if (j < 6) {
        for (let k = 0; k < 3; k++)
          tub(
            avenue,
            s * 21.61,
            -d + 7.3 - k * 6.4,
            1.7 + (j % 2) * 0.38,
            k === 0 ? 0xfeb2bd : 0xfff8d0,
          );
      }
    }
    hall(shops, -s * 134.51, 0.37, 8.84, s < 0 ? 13.56 : 15.84, 4 + s, true);
    shops.finish(row);
    guild(avenue, s);
    for (let j = 0; j < 14; j++) {
      const d = 126 + j * 0.59;
      avenue.b(metal, 0x69533c, s * 3.419, 0.091, -d, 0.16, 0.017, 0.078);
    }
  }
  for (let k = 0; k < 138; k++) {
    const x = sin(k * 23.2) * 4.4,
      z = -121.2 - (k % 14) * 0.78;
    avenue.add(ball, matte, k % 3 ? 0xd89672 : 0xffcbac, x, 0.098, z, 0.021, 0.004, 0.037, k);
  }
  avenue.finish(street);
  const beams = group(street);
  for (let j = 0; j < 12; j++) {
    const z = -420 - j * 104;
    avenue.b(metal, 0x191620, 0, 379, z, 1900, 1, 103);
    for (let k = -9; k <= 9; k++) {
      avenue.b(metal, 0x74543b, k * 100, 367, z, 15, 3, 104);
      avenue.b(metal, 0x363137, k * 100, 364, z, 6, 3.3, 104);
      // 街頂交叉工字梁、接頭與外露的銅栓。
      avenue.b(metal, 0x493933, k * 100, 364, z + 48, 96, 4.8, 4.4);
      avenue.b(metal, 0x936441, k * 100, 361.43, z + 48, 94, 0.62, 5.23);
      for (let r = -2; r <= 2; r++)
        avenue.add(ball, bronze, brass, k * 100 + 17 * r, 360.94, z + 48, 1.03, 0.81, 1.03);
      for (let l = 0; l < 4; l++) {
        avenue.b(metal, 0x302625, k * 100, 374, z + l * 26 - 50, 99, 2.6, 3);
        avenue.add(ball, metal, brass, k * 100, 362, z + l * 26 - 50, 1.25, 1, 1.25);
      }
    }
  }
  avenue.finish(beams, false);
  return (p, atlas, id, compressed) => {
    // 五街漫步在露天下行走，不搭街頂。
    beams.visible = !id.startsWith('A0') && p.x * sin(step) - p.z * cos(step) > 70;
    plaza.visible = !atlas && Math.hypot(p.x, p.z) < 195;
    transfer.visible = plaza.visible || id === 'S06' || id === 'M02';
    // 參考圖構圖只對遠端轉移台做透視壓縮。移近或切回實距時，使用廣場原點與原尺寸。

    const factor = id === 'S06' && compressed ? 1 : 0;
    const projection = (gate - 152.3) * factor;
    transfer.position.set(sin(step) * projection, 0.085 * factor, -cos(step) * projection);
    transfer.scale.setScalar(1 + 1.07 * factor);
    transfer.rotation.y = (pi - step - 0.17) * factor;
    street.visible =
      !atlas &&
      Math.abs(p.x * cos(step) + p.z * sin(step)) < 180 &&
      p.x * sin(step) - p.z * cos(step) < 690;
  };
}
export function towerFront(shops, s, j, x) {
  shops.b(wood, 0x693217, x, 1, -0.34, 20, 0.5, 0.4);
  hall(
    shops,
    x,
    0,
    19.48,
    [17.49, 22.56, 18.44, 14.73, 18.9, 14.64, 18.4, 19.21][s < 0 ? j : 7 - j],
    j + 2 + s,
    j < 5,
    { building: { bays: 4 } },
  );
  if (j < 4) {
    oriel(shops, x + 2.64, 10.78, 0.84, 1.86, j % 2 === 0);
    arch(shops, x + 2.64, 0, 5.25);
  }
}
