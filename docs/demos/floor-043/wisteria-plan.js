// 紫藤五梭城的平面：一棵樹蓋住原本五邊形的整座城。只有數字，不碰畫面，Node 可以直接測。
// 花冠有多高、哪裡漏光、燈掛在哪裡，都由這裡的公式決定；wisteria.js 的著色器照同一條公式算，遠近才接得起來。
import { gate, half, step } from './layout.js';
import { canopy, cover } from './wisteria-crown.js';

export { canopy, cover };

const { sin, cos, abs, min, max, hypot, floor, round, exp, atan2, PI } = Math;
export const FLOORS = 43;
// 四十三圈年輪，一圈一層。最外圈就是城牆。
export const RING = gate / FLOORS;
// 只留下任務、店鋪、跑酷、敲門和小屋用得到的樓。其餘門牌的資料還在，但不蓋房子。
export const CORE = new Set(['A35', 'A36', 'A37', 'A38', 'H1L11-07', 'H1L11-08', 'H1R11-06', 'H1R11-08', 'H2L11-08', 'H2L12-07', 'H2L28-01', 'H2R05-03', 'H2R06-02', 'H2R11-08', 'H3L12-09', 'H3L13-07', 'H3R11-02', 'H3R12-03', 'H4L11-06', 'H4R05-02', 'H4R11-09', 'H5L04-02', 'H5L05-02', 'H5R04-03', 'H5R05-02', 'S1R01', 'S1R02', 'S1R03', 'S1R04', 'S1R05', 'S2R04', 'S2R11', 'S2R13', 'S2R29', 'S2R30', 'S2R31', 'S2R32', 'S3L05', 'S3L06', 'S3L07', 'S3R02', 'S3R03', 'S3R04', 'S3R05', 'S4R01', 'S4R02', 'S4R03', 'S4R04', 'S4R05', 'S5L01', 'S5R01', 'S5R02', 'S5R03', 'S5R04', 'S5R05']);
export const smooth = (a, b, x) => ((x = min(1, max(0, (x - a) / (b - a)))), x * x * (3 - 2 * x));
// 由中心的圓慢慢變成城牆的五邊形。回傳「離中心多遠」，城牆上處處等於 gate。
export function span(x, z) {
  const r = hypot(x, z);
  let d = 0;
  for (let i = 0; i < 5; i++) d = max(d, x * sin(i * step) - z * cos(i * step));
  return r + (d - r) * smooth(160, gate, r);
}
export const floorAt = (x, z) => min(FLOORS, floor(span(x, z) / RING) + 1);
// 望塔街的上空：花冠一團一團低下去，走到 700 公尺外就是天，孤塔站在灣口。half 是街上空要留清楚的半寬。
export const NAVE = { near: 34, spread: 0.055 };
export const nave = (x, z) => {
  const u = x * sin(step) - z * cos(step),
    v = abs(x * cos(step) + z * sin(step));
  return { u, v, half: NAVE.near + NAVE.spread * max(0, u) };
};
// 樹心的天井。
export const OCULUS = 24;
const part = (x) => x - floor(x);
// 不用 sin 取亂數：顯示卡的單精度和這裡的雙精度才會算出一樣的花冠。
const hash = (i, j) => {
  const a = part(i * 0.7548777 + j * 0.5698403 + 0.137);
  return part(a * (a + 7.31) * 13.7);
};
// 五股主幹的樹腳，離每個任務點、街道和走道約三十八公尺。位置由 probe 的程式解出來。
export const feet = [[45.6, -59.5], [84.7, 36.0], [-9.8, 86.4], [-83.8, 19.3], [-42.9, -75.7]].map(([x, z]) => ({ x, z, r: 11 }));
const along = (i, r, x = 0) => ({ x: r * sin(i * step) + x * cos(i * step), z: -r * cos(i * step) + x * sin(i * step) });
// 氣根柱：往外每隔幾圈一圈，立在年輪上。街道兩側留空，城門內側的任務區也不放。
export const pillars = [];
for (const [ring, n] of [[13, 5], [19, 10], [26, 15], [33, 20], [39, 20]])
  for (let k = 0; k < n; k++) {
    const m = (ring - 0.5) * RING,
      // 一面牆平均分幾根，避開正中央的街。
      side = floor((k * 5) / n),
      each = n / 5,
      t = ((k % each) + 0.5) / each - 0.5,
      a = (side + 0.5 + t * 0.74) * step;
    let r = m;
    for (let q = 0; q < 24; q++) r += m - span(r * sin(a), -r * cos(a));
    const x = r * sin(a),
      z = -r * cos(a),
      street = min(...[0, 1, 2, 3, 4].map((i) => (x * sin(i * step) - z * cos(i * step) > 0 ? abs(x * cos(i * step) + z * sin(i * step)) : 999)));
    if (street < 46 || cover(x, z) < 0.12) continue;
    pillars.push({ x, z, r: 3.4 + 1.8 * hash(ring, k), turn: hash(k, ring) * 6.283, h: canopy(x, z) });
  }
// 掛燈：每一圈的中線上，隔二十四公尺一盞。
export const APART = 24;
export const lampsIn = (n) => max(5, floor(((n - 0.5) * RING * 2 * PI) / APART));
export const lanterns = [];
for (let n = 1; n <= FLOORS; n++) {
  const c = lampsIn(n),
    m = (n - 0.5) * RING;
  for (let k = 0; k < c; k++) {
    const a = ((k + 0.5) / c) * 2 * PI;
    let r = m;
    for (let q = 0; q < 24; q++) r += m - span(r * sin(a), -r * cos(a));
    const x = r * sin(a),
      z = -r * cos(a);
    // 燈要有花枝可以掛。
    if (cover(x, z) < 0.07) continue;
    lanterns.push({ x, z, n, k, y: 6.2 + 4.5 * hash(n, k), top: canopy(x, z) });
  }
}
// 望塔花廊：七道花拱，正中間和視線都留空。
export const arches = Array.from({ length: 7 }, (_, j) => ({ ...along(1, 98 + j * 17), r: 98 + j * 17, half: 7.4, high: 10.5 }));
// 守夜人：五股主幹和每根氣根柱底下各站一個，拉著通到花裡的主繩。站在樹腳邊上，不佔路，也不擋人。
export const keepers = [...feet.map((o) => ({ ...o, off: 11.2 })), ...pillars.map((o) => ({ ...o, off: o.r * 1.25 - 0.1 }))].map((o) => {
  const l = hypot(o.x, o.z),
    x = o.x - (o.x / l) * o.off,
    z = o.z - (o.z / l) * o.off;
  return { x, z, yaw: atan2(-o.x, -o.z), n: max(1, floorAt(o.x, o.z)) };
});
// 花河：從望塔街旁的樹根流出來，一路流到水門。u 是沿街離中心多遠，x 是街的左邊幾公尺。
export const STREAM = { from: 79, to: 889, pool: 5.4 };
export const streamAt = (u) => -25 - 15 * (1 - smooth(79, 128, u)) + 3.2 * sin(u / 33) * smooth(120, 190, u) + 1.6 * sin(u / 12.7) * smooth(120, 190, u) - 8 * smooth(780, 865, u);
export const streamWide = (u) => 2.7 + 0.8 * sin(u / 21 + 1);
// 樹下和河邊的長椅。樹根旁的朝著梭門，河邊的朝著水。
export const benches = [
  ...feet.flatMap((o, i) => [-1, 1].map((s) => {
    const a = atan2(-o.x, o.z) + s * 0.93,
      x = o.x + 15.4 * sin(a),
      z = o.z - 15.4 * cos(a);
    return { id: `root${i}${s > 0 ? 'b' : 'a'}`, x, z, yaw: atan2(-x, -z), sit: s > 0 };
  })),
  ...[112, 146, 232, 330, 455, 600, 745].map((u, k) => {
    const s = k % 2 || !k ? -1 : 1,
      w = along(1, u, streamAt(u) + s * (streamWide(u) + 2)),
      q = along(1, u, streamAt(u));
    return { id: 'stream' + k, x: w.x, z: w.z, yaw: atan2(q.x - w.x, q.z - w.z), sit: k < 3 };
  }),
  // 日晷旁和水門邊本來就能坐的兩處，椅子擺在站的位置後面。
  ((p) => ({ id: 'plaza', x: p.x, z: p.z, yaw: atan2(-p.x, -p.z), sit: false }))(along(2.5, 22.05, 3)),
  ((p) => ({ id: 'pier', x: p.x, z: p.z, yaw: atan2(cos(step), sin(step)), sit: false }))(along(1, gate - 13, -9.05)),
];
// 走不過去的東西。
export const rooted = () => [...feet.map((o) => ({ x: o.x, z: o.z, r: o.r + 0.6, top: 40 })), ...pillars.map((o) => ({ x: o.x, z: o.z, r: o.r * 1.25, top: 40 })), ...arches.flatMap((o) => [-1, 1].map((s) => ({ x: o.x + s * o.half * cos(step), z: o.z + s * o.half * sin(step), r: 0.3, top: 6 }))), ...benches.flatMap((o) => [-0.55, 0.55].map((s) => ({ x: o.x + s * cos(o.yaw), z: o.z - s * sin(o.yaw), r: 0.42, top: 0.5 })))];
