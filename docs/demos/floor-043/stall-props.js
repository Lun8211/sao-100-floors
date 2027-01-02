// 廣場拱廊底下的寄售台和三座公益攤。貨擺多少看補了多少。
import { Batch, ball, group, iron, matte, metal, post, round, wood, sin, cos, pi } from './kit.js';
import { brass } from './artisan.js';
import { booths, desk } from './stall-plan.js';

const OAK = 0x9a6b3f,
  DARK = 0x5d3f26,
  LINEN = 0xece0c6;
// 每一攤的布色，跟著各自的街：火、木、水。
const cloths = [0xa8402c, 0x5f8a4e, 0x3d6f96];

// 廊柱間的木台：四腳、檯面、前擋板，垂一條布。
function counter(b, w, cloth) {
  for (const x of [-1, 1]) for (const z of [-1, 1]) b.b(wood, DARK, x * (w / 2 - 0.06), 0.42, z * 0.2, 0.07, 0.84, 0.07);
  for (let k = 0; k < 3; k++) b.b(wood, k % 2 ? OAK : 0x8c5f36, 0, 0.86, -0.18 + k * 0.18, w, 0.05, 0.17);
  for (let k = 0; k < 6; k++) b.b(wood, k % 2 ? 0x855a33 : 0x7b522d, -w / 2 + (k + 0.5) * (w / 6), 0.5, 0.2, w / 6 - 0.012, 0.6, 0.03);
  b.b(matte, cloth, 0, 0.888, 0.02, w * 0.72, 0.008, 0.5);
  // 垂在前面的布，下緣剪成一排尖角。
  b.b(matte, cloth, 0, 0.78, 0.262, w * 0.72, 0.22, 0.012);
  for (let k = 0; k < 6; k++) b.b(matte, cloth, (k - 2.5) * w * 0.12, 0.665, 0.262, w * 0.085, w * 0.085, 0.011, 0, 0, pi / 4);
}
// 立在台上的小木牌。
function board(b, x, z, turn = 0) {
  b.b(wood, DARK, x, 1.05, z, 0.34, 0.26, 0.03, turn, -0.16);
  b.b(matte, 0xf1e6cd, x + 0.018 * sin(turn), 1.052, z + 0.018 * cos(turn), 0.29, 0.21, 0.012, turn, -0.16);
  for (let k = 0; k < 4; k++) b.b(matte, k ? 0x4a3a2c : 0xa33a2a, x + 0.026 * sin(turn), 1.115 - k * 0.042, z + 0.027 * cos(turn) - 0.006 * k + 0.004, k ? 0.21 - 0.03 * (k % 2) : 0.16, 0.011, 0.008, turn, -0.16);
}
// 砥石、藥瓶、乾糧。n 是第幾批。
const wares = [
  (b, n) => {
    for (let k = 0; k < 4; k++) for (let j = 0; j <= n % 2; j++) b.b(matte, [0x8b8f93, 0x74797d, 0x9b958a][(k + n) % 3], -0.42 + n * 0.29 + (k % 2) * 0.12, 0.925 + j * 0.055, -0.12 + (k >> 1) * 0.19, 0.1, 0.05, 0.16, 0.12 * (k - 1.5));
  },
  (b, n) => {
    for (let k = 0; k < 5; k++) {
      const x = -0.44 + n * 0.29 + (k % 3) * 0.085,
        z = -0.13 + (k > 2 ? 0.15 : 0);
      b.add(round, metal, [0x6fb58a, 0x7fc4c0, 0xd88aa0][(k + n) % 3], x, 0.95, z, 0.03, 0.115, 0.03);
      b.add(round, matte, 0x9a7146, x, 1.022, z, 0.016, 0.035, 0.016);
    }
  },
  (b, n) => {
    const x = -0.36 + n * 0.32;
    b.add(round, wood, 0xb58a52, x, 0.93, 0, 0.135, 0.09, 0.135);
    for (let k = 0; k < 6; k++) b.b(matte, k % 2 ? 0xe2cda2 : 0xd2b988, x + 0.075 * cos(k * 1.05), 0.985 + 0.02 * (k % 2), 0.075 * sin(k * 1.05), 0.085, 0.06, 0.07, k * 0.9);
    b.b(matte, 0xa33a2a, x, 1.02, 0, 0.12, 0.012, 0.02, 0.6);
  },
];
function booth(scene, o, y, k) {
  const root = group(scene, o.yaw, o.x, y, o.z),
    b = new Batch(),
    w = 1.26;
  counter(b, w, cloths[k]);
  board(b, 0.46, -0.05, -0.2);
  b.finish(root, true);
  // 開張以後，台後兩支細桿拉一條三角旗。
  const gala = group(root),
    f = new Batch();
  for (const x of [-1, 1]) f.add(post, wood, DARK, x * (w / 2 - 0.05), 1.3, -0.2, 0.018, 0.88, 0.018);
  f.beam(matte, LINEN, [-w / 2 + 0.05, 1.72, -0.2], [w / 2 - 0.05, 1.72, -0.2], 0.012);
  for (let j = 0; j < 7; j++) f.b(matte, j % 2 ? LINEN : cloths[k], (j - 3) * 0.165, 1.66, -0.2, 0.09, 0.09, 0.008, 0, 0, pi / 4);
  f.finish(gala, false);
  // 還沒開張：一塊麻布罩著，兩道繩子。
  const shut = group(root),
    s = new Batch();
  s.b(matte, 0xcfc0a0, 0, 1.0, 0, w + 0.06, 0.32, 0.6);
  s.b(matte, 0xc6b694, 0, 0.72, 0.3, w + 0.07, 0.5, 0.03);
  for (const x of [-1, 1]) s.b(matte, 0xc2b18e, x * (w / 2 + 0.03), 0.74, 0, 0.03, 0.46, 0.6);
  for (const x of [-0.3, 0.3]) (s.b(matte, 0x7d5c3a, x, 1.165, 0, 0.022, 0.02, 0.64), s.b(matte, 0x7d5c3a, x, 0.82, 0.32, 0.022, 0.7, 0.02));
  s.finish(shut, false);
  const lots = [0, 1, 2].map((n) => {
    const at = group(root),
      g = new Batch();
    wares[k](g, n);
    g.finish(at, false);
    at.visible = false;
    return at;
  });
  return {
    root,
    tune(n) {
      shut.visible = n < 0;
      gala.visible = n >= 0;
      lots.forEach((q, i) => (q.visible = i < n));
    },
  };
}
// 寄售台：攤開的大帳本、天平、按鈴，和一疊捆好的包裹。
function office(scene, y) {
  const root = group(scene, desk.yaw, desk.x, y, desk.z),
    b = new Batch(),
    w = 1.3;
  counter(b, w, 0x6a4a78);
  for (const s of [-1, 1]) {
    b.b(matte, 0xf4ead2, -0.12 + s * 0.115, 0.915, 0.06, 0.225, 0.03, 0.3, 0, 0, -s * 0.09);
    for (let k = 0; k < 6; k++) b.b(matte, k === 2 ? 0xa33a2a : 0x54473a, -0.12 + s * 0.115, 0.934 + 0.001 * k, -0.05 + k * 0.042, 0.17 - 0.02 * (k % 3), 0.003, 0.007, 0, 0, -s * 0.09);
  }
  b.b(matte, 0x5a2f28, -0.12, 0.897, 0.06, 0.5, 0.012, 0.34);
  // 天平。
  b.add(round, metal, brass, 0.4, 0.905, -0.04, 0.07, 0.025, 0.07);
  b.add(post, metal, brass, 0.4, 1.08, -0.04, 0.011, 0.34, 0.011);
  b.beam(metal, brass, [0.25, 1.24, -0.04], [0.55, 1.25, -0.04], 0.014);
  for (const s of [-1, 1]) {
    b.add(round, metal, brass, 0.4 + s * 0.145, 1.08 + 0.006 * s, -0.04, 0.055, 0.012, 0.055);
    for (const q of [-1, 1]) b.beam(metal, iron, [0.4 + s * 0.145, 1.245, -0.04], [0.4 + s * 0.145 + q * 0.045, 1.09, -0.04], 0.004);
  }
  // 按鈴和筆。
  b.add(ball, metal, brass, 0.2, 0.905, 0.17, 0.045, 0.034, 0.045);
  b.add(ball, metal, iron, 0.2, 0.944, 0.17, 0.01, 0.01, 0.01);
  b.beam(matte, 0xf3efe6, [-0.42, 0.9, 0.16], [-0.34, 1.05, 0.06], 0.012);
  b.add(round, matte, 0x24201e, -0.44, 0.92, 0.14, 0.028, 0.05, 0.028);
  // 台後的招牌：一對相扣的圓環，是玩家市集的記號。
  for (const x of [-0.36, 0.36]) b.add(post, wood, DARK, x, 1.28, -0.21, 0.02, 0.86, 0.02);
  b.b(wood, DARK, 0, 1.7, -0.21, 0.92, 0.38, 0.045);
  for (const s of [1, -1]) {
    b.b(matte, 0xe9dcc0, 0, 1.7, -0.21 + s * 0.026, 0.84, 0.3, 0.008);
    for (const q of [-1, 1]) for (let k = 0; k < 16; k++) b.b(metal, brass, q * 0.06 + 0.095 * cos((k * pi) / 8), 1.7 + 0.095 * sin((k * pi) / 8), -0.21 + s * 0.034, 0.04, 0.018, 0.008, 0, 0, (k * pi) / 8 + pi / 2);
  }
  b.finish(root, true);
  // 交出去的貨先堆在台子旁邊，一批三包。
  const lots = [0, 1, 2, 3, 4].map((n) => {
    const at = group(root),
      g = new Batch();
    for (let k = 0; k < 3; k++) {
      const x = 0.98 + (n % 2) * 0.38 + (k - 1) * 0.02,
        z = n > 3 ? 0.02 : n > 1 ? -0.14 : 0.13,
        h = 0.07 + (n > 3 ? 0.42 : 0) + k * 0.14;
      g.b(matte, [0xb98f5c, 0xa87c4a, 0xc9a673][(k + n) % 3], x, h, z, 0.32 - k * 0.04, 0.135, 0.25, 0.1 * (k - 1));
      g.b(matte, 0x7a2f28, x, h, z, 0.33 - k * 0.04, 0.14, 0.022, 0.1 * (k - 1));
    }
    g.finish(at, false);
    at.visible = false;
    return at;
  });
  return { root, tune: (n) => lots.forEach((q, i) => (q.visible = i < n)) };
}
// 交給 side-props.js 的清單。view() 是目前的進度。
export const stallList = (scene, ground, { shelf, sent }) => {
  const y = (o) => ground.heightAt({ x: o.x + 1.2 * sin(o.yaw), z: o.z + 1.2 * cos(o.yaw) }) ?? 0;
  return [
    { id: desk.id, at: desk, near: 80, on: () => true, make: () => office(scene, y(desk)), flag: sent },
    ...booths.map((o, k) => ({ id: o.id, at: o, near: 80, on: () => true, make: () => booth(scene, o, y(o), k), flag: () => shelf(o.craft) })),
  ];
};
