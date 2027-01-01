// 櫻花山的平面：西側門 → 渣堆 → 山徑 → 礦口平台 → 主礦道 → 礦室。座標：東 +x、北 -z；山的中心 (-380, -180)、高 85 m（floors/floor-093/README.md §1）。
// 沒有依賴 three，Node 測試直接讀這一份。
import { createTrail } from '../field/trail.mjs';
import { hypot, clamp, mix, smooth, sin, cos, atan2, PI } from '../core/math.mjs';
export const PEAK = { x: -380, z: -180, y: 85, r: 340 };
const RAW = [
  [-203, 320, 0, 3.4],
  [-222, 316, 0, 4.5],
  [-246, 300, 0, 9],
  [-272, 276, 0.6, 12],
  [-300, 246, 1.6, 11],
  [-318, 208, 3, 5], // 西側門、渣堆
  [-322, 168, 6, 4.6],
  [-338, 130, 11, 4.6],
  [-372, 108, 16.5, 4.6],
  [-404, 92, 21.5, 5.5],
  [-420, 62, 25, 11],
  [-410, 30, 26.5, 10], // 山徑下段、狼群的林間平台
  [-380, 12, 32, 4.6],
  [-346, -2, 38, 4.6],
  [-330, -30, 43.5, 5.5],
  [-342, -60, 48.5, 5.5],
  [-354, -72, 50, 9],
  [-366, -84, 50, 16], // 山徑上段、礦口平台
  [-381.5, -99.5, 50, 3.6],
  [-396, -118, 49.4, 3.7],
  [-404, -142, 48, 3.8],
  [-400, -166, 46.6, 4.2],
  [-392, -180, 46, 11],
  [-384, -190, 46, 11],
  [-371, -206, 45.6, 4],
  [-362, -222, 45.4, 8.5], // 主礦道、礦室、礦脈
];
// 把折角磨圓（Chaikin），兩端不動；坑口是分界點，前後兩段分開磨
const round = (P, n = 2) => {
  for (; n > 0; n--) {
    const Q = [P[0]];
    for (let i = 0; i + 1 < P.length; i++) {
      const a = P[i],
        b = P[i + 1],
        m = k => a.map((v, j) => mix(v, b[j], k));
      if (i) Q.push(m(0.25));
      if (i + 2 < P.length) Q.push(m(0.75));
    }
    Q.push(P.at(-1));
    P = Q;
  }
  return P;
};
const split = RAW.findIndex(p => p[0] === -381.5),
  before = round(RAW.slice(0, split + 1)),
  after = round(RAW.slice(split));
export const POINTS = [...before, ...after.slice(1)];
export const PAD = { x: -366, z: -84, y: 50, r: 16 },
  MOUTH = { x: -381.5, z: -99.5 }; // 礦口平台與坑口
// 平台上的方向：w 朝坑口、u 沿著坑口左右（面向坑口時，右手邊是 +u）
const wl = hypot(MOUTH.x - PAD.x, MOUTH.z - PAD.z);
export const W = { x: (MOUTH.x - PAD.x) / wl, z: (MOUTH.z - PAD.z) / wl },
  U = { x: -W.z, z: W.x };
export const local = p => ({ u: (p.x - PAD.x) * U.x + (p.z - PAD.z) * U.z, w: (p.x - PAD.x) * W.x + (p.z - PAD.z) * W.z }),
  world = (u, w) => ({ x: PAD.x + U.x * u + W.x * w, z: PAD.z + U.z * u + W.z * w });
export const LINE = 9.5,
  SPAN = 6.5; // 人偶守的線（w）、左右能移動多遠（u）
export const CART = { ...world(-9.5, 3), r: 1 },
  POUR = { ...world(-5, LINE - 1), r: 3.4 },
  WIND = { from: 1.5, to: 8 }; // 渣車、倒渣的位置、寒風吹過的範圍（u）
export const ORE = { x: -358.6, z: -227.6, r: 1.6 };
export const trail = createTrail(POINTS, {
  blocks: [
    [CART.x, CART.z, CART.r],
    [ORE.x, ORE.z, ORE.r],
  ],
});
export const mouthS = trail.near(MOUTH.x, MOUTH.z).s,
  slagS = trail.near(-318, 208).s;
// 坑道用後半段的點另外算一條，室外的地形只照前半段整平
export const outdoor = createTrail(before),
  mine = createTrail(after);
const n1 = (x, z) => {
  const i = Math.floor(x),
    j = Math.floor(z),
    f = smooth(x - i),
    g = smooth(z - j),
    h = (a, b) => {
      const v = sin(a * 127.1 + b * 311.7) * 43758.5453;
      return v - Math.floor(v);
    };
  return mix(mix(h(i, j), h(i + 1, j), f), mix(h(i, j + 1), h(i + 1, j + 1), f), g);
};
export const rough = (x, z) => n1(x * 0.022, z * 0.022) * 0.55 + n1(x * 0.06, z * 0.06) * 0.3 + n1(x * 0.17, z * 0.17) * 0.15;
export function hill(x, z) {
  const r = hypot(x - PEAK.x, z - PEAK.z),
    a = atan2(z - PEAK.z, x - PEAK.x),
    k = clamp(1 - r / (PEAK.r * (1 + 0.06 * sin(a * 5 + 1) + 0.04 * sin(a * 11))));
  return PEAK.y * k + (rough(x, z) - 0.5) * 26 * smooth(k * 4) * (1 - 0.45 * smooth(k * 1.6 - 0.5));
}
// 地面高度：山坡，路的兩旁整平
export function ground(x, z) {
  const n = outdoor.near(x, z),
    w = smooth((n.out - 0.6) / 13),
    y = hill(x, z);
  return w >= 1 ? y : mix(outdoor.stand(x, z), y, w);
}
// 山路兩側的繩欄：立在走得到的邊界外 FENCE 公尺，沿著邊界一路走過去。side：1 是上山時的右手邊，-1 是左手邊
// 回傳一串 [x, z]，相鄰兩點約 step 公尺；離西側門太近、坑口的岩壁旁邊不立
export const FENCE = 0.28;
export function fenceLine(side, step = 3.1) {
  const pts = [],
    out = (x, z) => outdoor.near(x, z).out - FENCE,
    q = outdoor.at(9);
  let x = q.x - q.dz * side * (q.half + FENCE),
    z = q.z + q.dx * side * (q.half + FENCE),
    [tx, tz] = [q.dx, q.dz];
  for (let i = 0; i < 1600; i++) {
    // 每步 0.5 公尺：先沿著邊界的切線走，再修回邊界上
    const e = 0.05,
      grad = (a, b) => {
        const gx = out(a + e, b) - out(a - e, b),
          gz = out(a, b + e) - out(a, b - e),
          l = hypot(gx, gz) || 1;
        return [gx / l, gz / l];
      },
      [gx, gz] = grad(x, z);
    let [dx, dz] = [-gz, gx];
    if (dx * tx + dz * tz < 0) [dx, dz] = [-dx, -dz];
    x += dx * 0.5;
    z += dz * 0.5;
    for (let j = 0; j < 3; j++) {
      const o = out(x, z),
        [hx, hz] = grad(x, z);
      x -= hx * o;
      z -= hz * o;
    }
    [tx, tz] = [dx, dz];
    const s = outdoor.near(x, z).s;
    if (s > outdoor.length - 9) break;
    const last = pts.at(-1);
    if (!last || hypot(x - last[0], z - last[1]) >= step) pts.push([x, z]);
  }
  return pts;
}
// 洞頂離地多高：由可走的範圍長出來，靠岩壁處陡、中間高，所以岩壁不會切進走道。wall 是岩壁比可走範圍多退的距離
export const wall = 0.55,
  tall = half => (half > 6 ? 5.4 + (half - 6) * 0.75 : 5.4);
export function ceiling(x, z) {
  const n = mine.near(x, z),
    k = clamp((wall - n.out) / (n.half + wall));
  return k <= 0 ? -0.3 : tall(n.half) * Math.sqrt(1 - (1 - k) ** 2) - (rough(x * 6, z * 6) - 0.5) * 1.7 * smooth(k * 3);
}
export const PLACES = [
  [45, 'w.westGate'],
  [slagS, 'w.slag'],
  [slagS + 118, 'w.foot'],
  [slagS + 215, 'w.grove'],
  [trail.near(-354, -72).s, 'w.trailUp'],
  [mouthS - 0.5, 'w.pithead'],
  [mouthS + 78, 'w.gallery'],
  [1e9, 'w.oreRoom'],
];
export const BEASTS = [
  { kind: 'lizard', group: 'a', x: -270, z: 270 },
  { kind: 'lizard', group: 'b', x: -302, z: 236 },
  { kind: 'wolf', group: 'c', x: -422, z: 56, lead: true },
  { kind: 'wolf', group: 'c', x: -412, z: 60 },
  { kind: 'wolf', group: 'c', x: -424, z: 46 },
  { kind: 'eater', group: 'd', x: -386, z: -188 },
];
export const SPOTS = { south: { x: -209, z: 319, yaw: PI / 2 - 0.3 }, pithead: { x: -352, z: -70, yaw: PI * 0.25 } };
void cos;
