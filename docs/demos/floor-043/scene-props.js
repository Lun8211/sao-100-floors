// 小劇場的道具：木箱、小瓦窯和茶壺、銅鍋、布堆、絞盤。開演前才搭，座標以主角色為準，右為 x、前為 z。
import { T, Batch, ball, cone, group, iron, matte, metal, post, ring, round, wood } from './kit.js';
import { brass, bronze } from './artisan.js';
import { createFigure } from './figure.js';

const { sin, cos, PI, min, hypot } = Math;
const INDIGO = [0x22386f, 0x2f5596, 0x17284f];
const make = {
  // 布料商的兩只木箱，上面搭一塊藍布。
  crates(b) {
    for (const [x, z, w, h, a] of [[0, 0, 0.92, 0.54, 0.15], [0.86, -0.28, 0.62, 0.42, -0.3]]) {
      b.b(wood, 0x9a6f43, x, h / 2, z, w, h, w * 0.72, a);
      for (const s of [-1, 1]) for (const y of [0.06, h - 0.05]) b.b(wood, 0x6e4a2b, x + s * sin(a) * w * 0.37, y, z + s * cos(a) * w * 0.37, w + 0.03, 0.07, 0.03, a);
    }
    b.b(matte, INDIGO[1], 0, 0.555, 0, 0.66, 0.03, 0.6, 0.2);
    b.b(matte, INDIGO[1], 0.06, 0.4, 0.35, 0.6, 0.3, 0.02, 0.17);
  },
  // 齊胸高的小瓦窯，屋脊上溫著一把茶壺。貓就睡在壺旁邊。
  kiln(b) {
    for (let k = 0; k < 5; k++) for (let i = 0; i < 4; i++) for (const s of [-1, 1]) {
      const u = -0.51 + i * 0.34 + (k % 2 ? 0.08 : 0);
      b.b(matte, [0xa35a3e, 0x8f4b35, 0xb0674a][(i + k) % 3], u, 0.09 + k * 0.17, s * 0.4, 0.32, 0.155, 0.16);
    }
    b.b(matte, 0x7a4231, 0, 0.44, 0, 1.36, 0.86, 0.7);
    b.b(matte, 0x1c1210, 0, 0.3, 0.485, 0.42, 0.4, 0.02);
    b.b(matte, 0xe2622a, 0, 0.17, 0.492, 0.34, 0.09, 0.02);
    for (const s of [-1, 1]) for (let i = 0; i < 6; i++) for (let k = 0; k < 3; k++)
      b.b(matte, [0x6f4038, 0x7d4a3e, 0x643830][(i + k) % 3], -0.65 + i * 0.26, 1 + k * 0.095, s * (0.42 - k * 0.135), 0.25, 0.035, 0.2, 0, s * 0.62);
    b.b(matte, 0x5a332c, 0, 1.31, 0, 1.6, 0.05, 0.32);
    b.add(ball, metal, 0x4b5a66, 0.5, 1.43, 0, 0.12, 0.095, 0.12);
    b.add(round, metal, 0x4b5a66, 0.5, 1.52, 0, 0.06, 0.02, 0.06);
    b.add(ball, bronze, brass, 0.5, 1.545, 0, 0.018, 0.018, 0.018);
    b.beam(metal, 0x4b5a66, [0.6, 1.42, 0], [0.72, 1.5, 0], 0.03);
    b.add(ring, metal, iron, 0.5, 1.55, 0, 0.1, 0.1, 0.4);
  },
  heap(b) {
    for (const [i, [x, y, z, w, a]] of [[-0.2, 0.09, 0, 0.36, 0.3], [0.18, 0.08, 0.08, 0.32, 1.1], [0, 0.2, 0, 0.28, 0.7], [0.05, 0.07, -0.24, 0.3, 2]].entries()) b.add(ball, matte, INDIGO[i % 3], x, y, z, w, 0.1, w * 0.75, a);
  },
  ball(b) {
    b.add(ball, matte, INDIGO[1], 0, 0, 0, 0.16, 0.16, 0.16);
    for (let k = 0; k < 3; k++) b.add(ring, matte, INDIGO[0], 0, 0, 0, 0.158, 0.158, 0.25, k, k * 0.9);
  },
  // 收纜用的小絞盤。頂上夠一隻貓坐。
  capstan(b) {
    b.add(round, wood, 0x6e4a2b, 0, 0.06, 0, 0.46, 0.12, 0.46);
    b.add(round, wood, 0x8a6038, 0, 0.42, 0, 0.27, 0.62, 0.27);
    for (let k = 0; k < 5; k++) b.add(ring, matte, 0xcbb07a, 0, 0.24 + k * 0.062, 0, 0.29, 0.29, 0.4, 0, PI / 2);
    b.add(round, wood, 0x7a5230, 0, 0.77, 0, 0.36, 0.12, 0.36);
    b.add(round, metal, iron, 0, 0.835, 0, 0.3, 0.02, 0.3);
    for (let k = 0; k < 4; k++) b.beam(wood, 0x9a6f43, [0.34 * cos(k * 1.571 + 0.4), 0.77, 0.34 * sin(k * 1.571 + 0.4)], [0.78 * cos(k * 1.571 + 0.4), 0.77, 0.78 * sin(k * 1.571 + 0.4)], 0.05);
  },
  // 榛婆敲凹的銅鍋，倒扣在矮凳上。
  pan(b) {
    for (const s of [-1, 1]) for (const d of [-1, 1]) b.add(post, wood, 0x7a5230, s * 0.15, 0.11, d * 0.15, 0.02, 0.22, 0.02);
    b.add(round, wood, 0x9a6f43, 0, 0.235, 0, 0.23, 0.03, 0.23);
    b.add(round, metal, 0xb56a3c, 0, 0.28, 0, 0.21, 0.06, 0.21);
    b.add(ring, metal, 0xc98a4e, 0, 0.31, 0, 0.21, 0.21, 0.35, 0, PI / 2);
    b.beam(metal, iron, [0.2, 0.28, 0], [0.52, 0.31, 0.05], 0.028);
  },
  crust(b) {
    b.add(cone, matte, 0xd59a45, 0, 0.02, 0, 0.055, 0.035, 0.05);
    b.add(ball, matte, 0xf0c46a, 0.01, 0.035, 0.005, 0.03, 0.012, 0.03);
  },
  shells(b) {
    b.add(ball, wood, 0x9b6236, 0, 0, 0, 0.022, 0.016, 0.02);
  },
  // 七盞燭火。
  candles(b) {
    b.b(matte, 0x8d8a84, 0, 0.2, 0, 1.3, 0.4, 0.36);
    for (let k = 0; k < 7; k++) {
      b.add(post, matte, 0xf3ead2, -0.51 + k * 0.17, 0.47 + 0.02 * (k % 3), 0, 0.026, 0.14 + 0.04 * (k % 3), 0.026);
      b.add(ball, flame, 0xffffff, -0.51 + k * 0.17, 0.57 + 0.04 * (k % 3), 0, 0.017, 0.035, 0.017);
    }
  },
};
const flame = new T.MeshBasicMaterial({ color: 0xffc46b });

// props 是 { 名字: [x, z] }。傳回可以交給 folk.prop() 的一組東西。
export function buildProps(scene, props) {
  const root = group(scene),
    parts = new Map();
  for (const [name, [x, z]] of Object.entries(props)) {
    const count = name === 'shells' ? 7 : 1,
      list = Array.from({ length: count }, () => {
        const at = group(root, 0, x, name === 'ball' ? 0.16 : 0, z),
          b = new Batch();
        make[name](b);
        b.finish(at, false);
        return at;
      });
    if (['crust', 'ball', 'shells'].includes(name)) for (const o of list) o.visible = false;
    parts.set(name, list);
  }
  const body = createFigure(root, { wide: 4.4, tall: 1.8 });
  body.dress();
  const moves = [];
  return Object.assign(body, {
    live: false,
    show(name, on = true) {
      for (const o of parts.get(name)) o.visible = on;
    },
    // 滾到 (x, z)，邊滾邊轉。
    roll(name, x, z, time = 2) {
      const [o] = parts.get(name),
        from = o.position.clone(),
        far = hypot(x - from.x, z - from.z);
      this.show(name);
      moves.push({ t: 0, time, step: (k) => {
        const s = 1 - (1 - k) ** 2;
        o.position.x = from.x + (x - from.x) * s;
        o.position.z = from.z + (z - from.z) * s;
        o.rotation.set((s * far) / 0.16, Math.atan2(x - from.x, z - from.z), 0, 'YXZ');
      } });
    },
    // 往上一拋，散落一地。
    toss(name) {
      this.show(name);
      parts.get(name).forEach((o, i) => {
        const a = i * 2.4,
          r = 0.25 + (i % 3) * 0.22,
          { x, z } = o.position;
        moves.push({ t: 0, time: 0.8 + (i % 3) * 0.12, step: (k) => o.position.set(x + r * k * cos(a), 0.012 + 0.25 * (1 - k) + 2.6 * k * (1 - k), z + 0.4 * k + r * k * sin(a)) });
      });
    },
    move(name, x, y, z) {
      parts.get(name)[0].position.set(x, y, z);
      this.live = true;
    },
    advance(dt) {
      this.live = moves.length > 0;
      for (const m of [...moves]) {
        m.t += dt;
        m.step(min(1, m.t / m.time));
        if (m.t >= m.time) moves.splice(moves.indexOf(m), 1);
      }
    },
    reset() {
      moves.length = 0;
      for (const [name, list] of parts) for (const o of list) {
        o.position.set(props[name][0], name === 'ball' ? 0.16 : 0, props[name][1]);
        if (['crust', 'ball', 'shells'].includes(name)) o.visible = false;
      }
    },
  });
}
