// 新五梭城的平面：街道、地塊、院子、城牆、接駁道和擋路的範圍。只有數字，不碰畫面，Node 可以直接測。
// 座標沿用本層：第 i 條街的局部座標，r 沿街向外，x 往右。單位公尺。
import { gate, half, point, step } from './layout.js';
import { CORE, rooted } from './wisteria-plan.js';

const { sin, cos, tan, abs, min, max, hypot, atan2, round, PI } = Math;

// ---- 尺寸規則 ----
export const WALL = 214; // 內城城牆離中心多遠。再往外到 gate（約 896）是接駁道。
export const CAMERA = { wide: 4.2, high: 3.8 }; // 街心淨空：這個範圍裡不放任何擋路或垂掛的東西。
export const BRASS = 3.1; // 貫通全城的黃銅線高度。
export const AWNING = 2.9; // 沿街棚布最高到這裡，永遠低於黃銅線。
export const JETTY = 0.35; // 二樓挑出多少。
export const LINTEL = 4.6; // 跨街連廊、牌坊的底高。
export const AVENUE = { near: 8.5, far: 6.8, from: 50, to: 200 }; // 望塔街由寬收窄。
export const LANE = 9; // 其餘四街的寬度。
export const ARCH = { r: WALL, half: 8, leg: 4, spring: 22, deep: 5 }; // 湖岸巨拱。
export const TERRACE = { from: WALL + 3, to: 252, half: 16 }; // 出拱以後的臨湖露台，寬 32。
export const BAY = { from: WALL + 5, to: 742, half: 75, deck: 5 }; // 鏡湖內灣和中間的睡蓮水渠橋。
export const ROUTE_MARK = 0xb5822f; // 只有可以爬的屋頂路線用這個顏色的帆布。

// ---- 街道中線 ----
// 望塔街在軸線上筆直。其餘四條先斜後直：外段靠右 11.1 公尺，右邊的店面剛好貼著劇情和柜台原本的座標。
export const OFFSET = 11.1;
const mouth = [-3, 0, -8, -6, -10];
const HEAD = 46,
  ELBOW = 94;
export const lines = [0, 1, 2, 3, 4].map((i) =>
  i === 1
    ? [[HEAD, 0], [WALL, 0], [gate, 0]]
    : [[HEAD, mouth[i]], [ELBOW, OFFSET], [WALL + 6, OFFSET], [330, 0], [gate, 0]],
);
export function lane(i, r) {
  const l = lines[i];
  for (let k = 1; k < l.length; k++)
    if (r <= l[k][0] || k === l.length - 1) return l[k - 1][1] + ((l[k][1] - l[k - 1][1]) * max(0, min(1, (r - l[k - 1][0]) / (l[k][0] - l[k - 1][0]))));
}
export const halfWidth = (i, r) =>
  i === 1 ? (AVENUE.near + (AVENUE.far - AVENUE.near) * max(0, min(1, (r - AVENUE.from) / (AVENUE.to - AVENUE.from)))) / 2 : LANE / 2;
export const world = (i, r, x) => {
  const [e, , s] = point(i * step, r, x, 0);
  return { x: e, z: s };
};
// 店面後面、住家前面的那條巷子，離街軸多遠。
export const alleyAt = (i, s) => (i === 1 ? s * 25.4 : s > 0 ? 36.6 : -14.4);
export const OUTER = { from: 106, to: 205 };

// ---- 環路 ----
// 和城牆平行的五邊形環路，把五條街串起來。右側從過街樓底下穿過，左側穿過地標院子。
export const RING = { r: 105.4, half: 3.2, gap: 2.9 };
// 第 i 條街到下一條街的那一段。火街到土街沿著廣場拱廊的弧線走，從土街的院子出來。
export const ring = [0, 1, 2, 3, 4].map((i) => {
  const n = (i + 1) % 5,
    from = world(i, RING.r, lane(i, RING.r)),
    to = world(n, RING.r, lane(n, RING.r));
  if (i !== 3) return [from, world(i, RING.r, RING.r * tan(half)), to];
  const arc = [0.42, 0.5, 0.58, 0.66, 0.74, 0.8].map((t) => ((q) => ({ x: q[0], z: q[2] }))(point((3 + t) * step, 120.5, 0, 0)));
  return [from, world(3, RING.r, 56), ...arc, world(4, 118.2, -8), world(4, 122, 1), world(4, 122, lane(4, 122))];
});

// ---- 方塊 ----
export const boxOf = (x, z, angle, hw, hd) => ({ x, z, angle, hw, hd });
const axes = (o) => [[cos(o.angle), -sin(o.angle)], [sin(o.angle), cos(o.angle)]];
// 兩個轉過角度的方塊隔多遠，重疊時是負數。
export function apart(a, b) {
  let best = -Infinity;
  const dx = b.x - a.x,
    dz = b.z - a.z,
    A = axes(a),
    B = axes(b);
  for (const [x, z] of [...A, ...B]) {
    const reach = (o, [u, v]) => o.hw * abs(u[0] * x + u[1] * z) + o.hd * abs(v[0] * x + v[1] * z);
    best = max(best, abs(dx * x + dz * z) - reach(a, A) - reach(b, B));
  }
  return best;
}

// ---- 臨街的樓房 ----
// 直段的五個鋪位和斜段的兩個。店鋪編號沿用原本的地籍，招牌、行業和屋頂路線才對得上。
const SLOTS = [105.4, 127.7, 150, 172.3, 194.6];
const COURT = [105.4, null, 105.4, 105.4, 127.7]; // 左側空出來擺地標的院子。
const rightOrder = [
  [4, 5, 1, 2, 3, 6, 7],
  null,
  [4, 5, 1, 2, 3, 6, 7],
  // 瑪拉的工坊在外段：離旅店和小禮拜堂都要超過一百公尺，兩邊的小劇場才不會互相擋住。
  [2, 3, 4, 5, 1, 7, 6],
  [1, 2, 3, 4, 5, 6, 7],
];
const leftOrder = [[1, 2, 3, 4, 5, 6, 7], null, [4, 5, 6, 7, 8, 1, 2], [1, 2, 3, 4, 5, 6, 7], [1, 2, 3, 4, 5, 6, 7]];
const name = (i, s, j) => 'S' + (i + 1) + (s > 0 ? 'R' : 'L') + String(j).padStart(2, '0');
const FRONT_DEPTH = 18,
  FRONT_WIDTH = 19.48;
export const fronts = [];
function front(i, s, j, r, x, turn, more = {}) {
  const angle = -(i * step + turn) - (s * PI) / 2;
  fronts.push({ id: name(i, s, j), i, side: s, r, x, angle, width: FRONT_WIDTH, depth: FRONT_DEPTH, ...more });
}
for (const i of [0, 2, 3, 4]) {
  for (const s of [-1, 1]) {
    const order = (s > 0 ? rightOrder : leftOrder)[i];
    SLOTS.forEach((r, k) => {
      if (s < 0 && r === COURT[i]) return;
      front(i, s, order[k], r, OFFSET + s * (LANE / 2 + FRONT_DEPTH / 2), 0, s > 0 && r === RING.r ? { passage: RING.gap } : {});
    });
    // 斜段不蓋房子，留給中間的大樹。
  }
}
// 望塔街：早市口的兩間底層退進去，讓出攤位和指揮所的門；染坊院子的兩間整棟退後。
for (const s of [-1, 1])
  for (const [j, r, kind] of [[3, 105, 'porch'], [4, 127.3, 'porch'], [s > 0 ? 11 : 5, 149.6], [s > 0 ? 13 : 12, 173.6, 'court'], [6, 196.2]]) {
    const wall = halfWidth(1, r);
    if (kind === 'court') front(1, s, j, r, s * (16.6 + 2.8), 0, { depth: 5.6, court: true });
    else front(1, s, j, r, s * (wall + FRONT_DEPTH / 2), 0, kind ? { recess: 7.5 - wall, ...(j === 3 ? { passage: RING.gap } : {}) } : {});
  }
// 渡口的四間屋頂路線留在原地。
export const wharf = [29, 30, 31, 32].map((j) => name(1, 1, j));
export const arcadeIds = ['A35', 'A36', 'A37', 'A38'];
// 有櫃檯的店：柜台排在店面偏外側的窗前，不擠到劇情用的貨台。
const COUNTER = 6;
export const storeR = (i, s, j) => {
  if (s < 0) return null;
  const id = name(i, s, j + 1);
  if (wharf.includes(id)) return 150 + j * 22.3 + COUNTER;
  const f = fronts.find((o) => o.id === id);
  if (!f || (i === 1 ? ![10, 12].includes(j) : j > 4)) return null;
  return f.court ? f.r : f.r + COUNTER;
};

// ---- 一定要留空的地方 ----
// 劇情人物、任務物件和門口。座標照 story.js、plot-plan.js、rooms-plan.js、life-plan.js，這裡只用來避開，實際位置由 city2-contract.js 核對。
const inn = { x: -16.85, z: -31.84, a: 0.68 },
  consign = { x: 11.68, z: -26.54, a: -0.68 };
export const plazaHalls = [
  // 星芒旅店、寄售拱廊沿用原位。廣場其餘的地方是花。
  { id: 'inn', ...inn, off: -4.2, hw: 11.7, hd: 5.9, h: 11.45, tint: 0xf3d9b0 },
];
export const hallBox = (o) => boxOf(o.x + o.off * sin(o.a), o.z + o.off * cos(o.a), o.a, o.hw, o.hd);
export const consignBox = boxOf(consign.x - 1.6 * sin(consign.a), consign.z - 1.6 * cos(consign.a), consign.a, 9.52 * 0.41 + 0.35, 2.3);
const frame = (i, r0, r1, x0, x1) => {
  const p = world(i, (r0 + r1) / 2, (x0 + x1) / 2);
  return boxOf(p.x, p.z, -i * step, (x1 - x0) / 2, (r1 - r0) / 2);
};
export const courts = [
  { i: 0, id: 'clock', ...frame(0, 95.5, 115.3, -11.4, 6.6), r: 105.4 },
  { i: 2, id: 'sakura', ...frame(2, 95.5, 115.3, -11.4, 6.6), r: 105.4 },
  { i: 3, id: 'stack', ...frame(3, 95.5, 115.3, -11.4, 6.6), r: 105.4 },
  { i: 4, id: 'stones', ...frame(4, 117.8, 137.6, -11.4, 6.6), r: 127.7 },
];
const open = [
  ...courts,
  // 五條街本身。
  ...[0, 2, 3, 4].flatMap((i) => {
    const turn = atan2(OFFSET - mouth[i], ELBOW - HEAD),
      mid = world(i, (HEAD + ELBOW) / 2, (mouth[i] + OFFSET) / 2);
    return [frame(i, ELBOW - 4, WALL, OFFSET - LANE / 2, OFFSET + LANE / 2), boxOf(mid.x, mid.z, -i * step - turn, LANE / 2, hypot(ELBOW - HEAD, OFFSET - mouth[i]) / 2)];
  }),
  frame(1, HEAD, WALL, -AVENUE.near / 2, AVENUE.near / 2),
  frame(1, 162.6, 184.6, -16.5, 16.5),
  // 土街院子通往廣場拱廊的過道，和拱廊前的弧形空地。
  frame(4, 117, 138, -24, 6.6),
  ...[3.4, 3.52, 3.64, 3.76, 3.88].map((t) => {
    const p = point(t * step, 122, 0, 0);
    return boxOf(p[0], p[2], -t * step, 9, 4.6);
  }),
  // 環路。
  ...ring.flatMap((pts) => pts.slice(1).map((b, k) => {
    const a = pts[k];
    return boxOf((a.x + b.x) / 2, (a.z + b.z) / 2, atan2(b.x - a.x, b.z - a.z), RING.half, hypot(b.x - a.x, b.z - a.z) / 2 + 1.5);
  })),
  // 店後的巷子整條留通。
  ...[0, 1, 2, 3, 4].flatMap((i) => [-1, 1].map((s) => frame(i, RING.r, WALL - 4, alleyAt(i, s) - 1.9, alleyAt(i, s) + 1.9))),
  // 五管銅鐘前面。
  boxOf(50, 11, 0, 7, 7),
];

// ---- 街坊 ----
export const yards = []; // 真的街坊：col 0 是工坊，col 1 是工坊和住家各半。
export const hulls = []; // 走不進去的連片屋頂。
const HOUSE = { width: 13.6, depth: 11, pitch: 16 };
const border = (i, r) => r * tan(half);
function settleBlocks() {
  const fixed = [...fronts.map((f) => ({ ...boxOf(world(f.i, f.r, f.x).x, world(f.i, f.r, f.x).z, f.angle, f.width / 2, f.depth / 2) })), ...plazaHalls.map(hallBox), consignBox];
  const hall = [35, 36, 37, 38].map((j) => {
    const a = (j * PI) / 25;
    return boxOf(132 * sin(a), -132 * cos(a), -a, 7.9, 5.4);
  });
  const clear = (b, list, pad) => list.every((o) => apart(b, o) >= pad);
  for (let i = 0; i < 5; i++)
    for (const s of [-1, 1])
      for (let col = 0; col < 3; col++)
        for (let row = 1; row < 7; row++) {
          // 第三排只做靠外的一半，其餘是連片屋頂。
          if (col === 2 && row < 4) continue;
          const r = 105 + row * HOUSE.pitch,
            x = alleyAt(i, s) + s * (3 + col * (HOUSE.depth + 5.4) + HOUSE.depth / 2);
          if (abs(x) + HOUSE.depth / 2 + 2 > border(i, r - HOUSE.width / 2)) continue;
          const p = world(i, r, x),
            b = boxOf(p.x, p.z, -i * step - (s * PI) / 2, HOUSE.width / 2, HOUSE.depth / 2);
          if (!clear(b, open, 0.8) || !clear(b, hall, 2.6) || !clear(b, fixed, 2.2)) continue;
          yards.push({ i, side: s, col, row, r, x, angle: b.angle, width: HOUSE.width, depth: HOUSE.depth, box: b });
        }
  // 其餘空地排成和最近那條街平行的長排：一排一排對齊街坊，兩條街的排在中間留一條斜巷。
  const solid = [
    ...fixed.map((o) => [o, 2.6]),
    ...hall.map((o) => [o, 2.8]),
    ...yards.map((o) => [o.box, 0.9]),
    // 屋門前留三公尺半。
    ...yards.map((o) => [boxOf(o.box.x + 7.3 * sin(o.angle), o.box.z + 7.3 * cos(o.angle), o.angle, 6.8, 1.8), 0.2]),
  ];
  const free = (b) => clear(b, open, 0.9) && solid.every(([o, pad]) => apart(b, o) >= pad) && hulls.every((o) => apart(b, o.box) >= 0.5);
  for (const [deep, rows, least] of [
    [7.4, [121, 137, 153, 169, 185, 201], 9],
    [3.5, [117, 125, 133, 141, 149, 157, 165, 173, 181, 189, 197, 205], 7],
  ])
    for (let i = 0; i < 5; i++)
      for (const s of [-1, 1])
        for (const r of rows) {
          const at = (x, hx) => {
            const p = world(i, r, x);
            return boxOf(p.x, p.z, -i * step, hx, deep);
          };
          const end = (r - deep) * tan(half) - 1.9;
          let from = null;
          for (let u = 4; u <= end + 1; u++) {
            const good = u + 0.5 <= end && free(at(s * u, 0.5));
            if (good) from ??= u - 0.5;
            else if (from !== null) {
              const to = u - 0.5,
                n = max(1, round((to - from) / 12.2)),
                w = (to - from) / n;
              if (to - from >= least)
                for (let k = 0; k < n; k++) {
                  const seed = hulls.length * 7919;
                  hulls.push({ i, box: at(s * (from + (k + 0.5) * w), w / 2 - 0.3), h: 6.2 + (seed % 23) / 11, seed });
                }
              from = null;
            }
          }
        }
}
settleBlocks();

// ---- 把原始地籍換成現在的街道 ----
// 名稱、行業、門窗沿用原來的紀錄，只換位置和尺寸。沒用到的門牌整筆拿掉。
const routed = new Set([...wharf, 'S3L05', 'S3L06', 'S3L07', 'S4R02', 'S4R03', 'S4R04', 'S4R05']);
export const isRouted = (id) => routed.has(id);
export function recast({ town, index, shops, garden, arcades, blocks }) {
  const keep = new Set();
  const move = (q, o) => {
    const p = world(o.i, o.r, o.x);
    Object.assign(q, { r: o.r, x: o.x, side: o.side, angle: o.angle, width: o.width, depth: o.depth, east: p.x, south: p.z });
    q.bays = min(q.bays, max(3, Math.floor(o.width / 3.87)));
    q.door = min(q.door, q.bays - 1);
    keep.add(q);
  };
  for (const f of fronts) {
    const q = index.get(f.id);
    move(q, f);
    Object.assign(q, { recess: f.recess ?? 0, court: !!f.court, passage: f.passage ?? 0 });
    if (!routed.has(f.id)) q.h = +(8.8 + (q.seed % 40) / 10).toFixed(2);
  }
  for (const id of wharf) keep.add(index.get(id));
  for (const id of arcadeIds) keep.add(index.get(id));
  // 水門暗巷的貨棧留在渡口。
  const depot = blocks.filter((q) => q.i === 1 && q.type === 1 && q.r > 760 && q.col <= 1).sort((m, n) => n.r - m.r)[0];
  keep.add(depot);
  for (const q of [...keep]) if (wharf.includes(q.id) || q === depot || q.type === 5) q.original = true;
  const plain = (q) => [2, 3, 5, 6].includes(q.model);
  for (const o of yards) {
    const type = o.col && o.row % 2 ? 3 : 1,
      q = blocks.find((b) => b.i === o.i && b.side === o.side && b.type === type && !keep.has(b) && plain(b) && (o.col ? b.col > 0 : b.col === 0));
    if (!q) throw Error(`city: no lot left for street ${o.i}, side ${o.side}, type ${type}`);
    move(q, o);
    q.row = o.row;
    q.h = +(type === 3 ? 7.4 + (q.seed % 24) / 10 : 6.6 + (q.seed % 24) / 10).toFixed(2);
  }
  const prune = (list) => {
    const left = list.filter((q) => keep.has(q));
    list.length = 0;
    list.push(...left);
  };
  [town, shops, garden, arcades, blocks].forEach(prune);
  for (const [id, q] of index) if (!keep.has(q)) index.delete(id);
  // 紫藤的城只蓋用得到的樓。其餘門牌留著資料，任務挑到的位置才不會變。
  for (const q of town) q.ghost = !CORE.has(q.id);
  for (const q of town) {
    if (q.owner && !index.has(q.owner)) delete q.owner;
    // 店後面最近的工坊就是它的配套。
    if (q.type === 0) q.rear = blocks.filter((o) => o.type === 1).reduce((a, b) => (hypot(a.east - q.east, a.south - q.south) < hypot(b.east - q.east, b.south - q.south) ? a : b)).id;
  }
}

// ---- 擋路的範圍 ----
const block = (o, top, base = 0) => ({ x: o.x, z: o.z, c: cos(o.angle), s: sin(o.angle), hw: o.hw, hd: o.hd, top, base, reach: hypot(o.hw, o.hd) });
const disc = (x, z, r, top = 0) => ({ x, z, r, top, base: 0, reach: r });
export const gateHalf = (i) => (i === 1 ? ARCH.half : 6.2);
// 地標：位置、佔地半徑和高度。
export const landmarks = [
  { id: 'clock', i: 0, r: 98.8, x: -4.2, size: 3.1, h: 23 },
  { id: 'fountain', i: 1, r: 181.2, x: 9.6, size: 2.1, h: 18 },
  { id: 'sakura', i: 2, r: 98.6, x: -3, size: 1.3, h: 19 },
  { id: 'stack', i: 3, r: 98.6, x: -5, size: 2.6, h: 25 },
  { id: 'stones', i: 4, r: 130.5, x: -3.5, size: 1.5, h: 17.5 },
].map((o) => ({ ...o, ...world(o.i, o.r, o.x), axis: o.x }));
// 跨街連廊和牌坊。底高固定，柱腳落在兩側牆裡。
export const bridges = [
  { i: 0, r: 138.9 }, { i: 2, r: 161.2 }, { i: 3, r: 183.5 }, { i: 4, r: 161.2 },
];
// 貼牆擺的貨：外段原料、中段工坊、內段精品。只放在牆根，離街心淨空還有距離。
export const goods = [];
let stand = 0;
const busy = [
  // 劇情用的貨台和人：[街, r, x]
  [0, 172.3, 14.8], [0, 194.6, 14.4], [2, 150, 14.4], [1, 173.6, -14.9], [1, 104, 5], [1, 113.6, -4.6], [1, 119, -3.7], [1, 126.6, 6.4], [4, 118, 3.4],
  [1, 121.35, 4.1], [1, 121.35, -4.1],
];
for (const f of fronts) {
  if (f.i === 1 || f.court) continue;
  const turn = -(f.angle + (f.side * PI) / 2) - f.i * step;
  for (const u of [-8.1, -2.6, 2.9, 8.1]) {
    const k = stand++,
      // 牆前 0.55 公尺。
      off = -f.side * (f.depth / 2 + 0.55),
      r = f.r + u * cos(turn) - off * sin(turn),
      x = f.x + u * sin(turn) + off * cos(turn);
    const store = f.side > 0 && storeR(f.i, 1, +f.id.slice(3) - 1);
    if (store && abs(r - store) < 2.6) continue;
    if (f.id === 'S4R01' && abs(u) < 6.5) continue;
    if (f.passage && abs(u) < 5) continue;
    if (busy.some(([i, br, bx]) => i === f.i && hypot(br - r, bx - x) < 2.6)) continue;
    if ((f.i * 3 + k) % 4 === 0) continue;
    goods.push({ ...world(f.i, r, x), i: f.i, r, axis: x, angle: f.angle, seed: k * 31 + 7, zone: r > 150 ? 'raw' : r > 84 ? 'work' : 'fine' });
  }
}
// 城牆、城門、巨拱、露台、內灣。
export function rampart() {
  const list = [],
    reach = WALL * tan(half);
  for (let i = 0; i < 5; i++) {
    const c = i === 1 ? 0 : OFFSET,
      g = gateHalf(i) + (i === 1 ? ARCH.leg : 0);
    list.push(block(frame(i, WALL - 1.6, WALL + 1.6, -reach - 1, c - g), 9), block(frame(i, WALL - 1.6, WALL + 1.6, c + g, reach + 1), 9));
    if (i === 1) for (const s of [-1, 1]) list.push(block(frame(1, WALL - ARCH.deep / 2, WALL + ARCH.deep / 2, min(s * ARCH.half, s * g), max(s * ARCH.half, s * g)), 34));
    else for (const s of [-1, 1]) list.push(block(frame(i, WALL - 3, WALL + 3, c + s * (g + 1.5) - 1.5, c + s * (g + 1.5) + 1.5), 15));
  }
  // 水面下不去：露台兩側、橋的兩側。欄杆很矮，不擋視線和鏡頭。
  for (const s of [-1, 1]) {
    const pair = (a, b) => [min(s * a, s * b), max(s * a, s * b)];
    list.push(block(frame(1, WALL + 1.6, TERRACE.to, ...pair(TERRACE.half, BAY.half)), 1), block(frame(1, TERRACE.to, BAY.to, ...pair(BAY.deck, BAY.half)), 1));
  }
  return list;
}
// 木街的輪匠工棚：四面敞開的大跨度拱頂，環路從底下穿過，外側架著一個大木輪。
export const shed = { r: 107.9, x: -4.6, wheel: 111.9, along: 7.2, across: 5.8, eave: 5.4, top: 10.4 };
export const shedPosts = [-1, 1].flatMap((a) => [-1, 0, 1].map((b) => ({ r: shed.r + a * (shed.along - 0.5), x: shed.x + b * (shed.across - 0.5) })));
// 照原本城裡的位置：廣場兩座噴泉（洗臉、銅鐘、台詞都認這兩處）和收發木箱旁的公告板。
export const springs = [[2.5, 38], [1.5, 48]].map(([k, r]) => ({ x: r * sin(k * step), z: -r * cos(k * step), size: 1.95 }));
export const notice = { x: 10.6, z: -2.2, yaw: atan2(-10.6, 7.2) };
export function citySolids() {
  return lateSolids();
}
// 從廣場走到五座外城門的中線，接駁道照它畫，檢查也照它走。
export const approach = (i) => lines[i].map(([r, x]) => ({ ...world(i, r, x), r, axis: x }));

// 紫藤的城：樹幹、氣根柱、花拱腳和廣場上原本就有的東西。沒有內城牆、連廊、貨堆和地標。
function lateSolids() {
  const at = (i, r, x, hw, hd, top) => {
    const p = world(i, r, x);
    return block(boxOf(p.x, p.z, -i * step, hw, hd), top);
  };
  return [
    ...plazaHalls.map((o) => block(hallBox(o), o.h)),
    block(consignBox, 5.8),
    ...rooted().map((o) => disc(o.x, o.z, o.r, o.top)),
    ...springs.map((o) => disc(o.x, o.z, o.size, 0.75)),
    block(boxOf(notice.x, notice.z, notice.yaw, 1, 0.16), 2.6),
    ...[-1, 1].map((s) => at(1, 122.4, s * 5.9, 1.3, 0.8, 1.1)),
    // 郵筒、測繪台和日晷。原本的城裡就擋路。
    disc(12.6, 0.9, 0.32, 1.7),
    disc(7.2, 8.2, 0.42, 1.2),
    disc(world(2.5, 21, 5.4).x, world(2.5, 21, 5.4).z, 0.34, 1.1),
  ];
}
