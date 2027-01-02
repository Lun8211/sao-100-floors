// 《階硯鎮楔》的路線和數值：三層採石場、配重吊橋、九根制震楔、流沙、塔爾貢，以及暖橙花海的白瓷獵犬和王庭槍騎。
// 不碰畫面，Node 可以直接測。
import { gate, step } from './layout.js';
import { local, region, worldPoint } from './realm-plan.js';
import { height } from './relief.js';

const { sin, cos, abs, min, max, hypot, PI } = Math;
const f = (n) => n / 60;
const clamp = (v, a = 0, b = 1) => min(b, max(a, v)),
  smooth = (t) => ((t = clamp(t)), t * t * (3 - 2 * t)),
  mix = (a, b, t) => a + (b - a) * t;
export const spotOf = (x, r) => worldPoint(4, x, r);
// 天然的地勢。網格搭好以後改按網格的三角面算，崖邊才接得齊。
let nat = (x, r) => height(4, false, x, r);
export const survey = (fn) => (nat = fn);

// ---- 採石場 ----
// 匠人順著岩層往下切，留下三級石台。台與台之間是採空的深坑，靠吊橋過。
// half 是半寬。峽谷裡一階一階的斷崖走不上去，進出都靠匠人鑿平的運石道，中間才是石台。
export const HALF = 20;
const pit = { half: HALF, from: 1200, to: 1424 };
export const roads = [
  { half: 4.6, from: 908, to: 1200, bend: 5 },
  { half: 5.4, from: 1424, to: 1476, bend: 0 },
];
const midOf = (o, r) => o.bend * sin((2 * PI * (r - o.from)) / (o.to - o.from));
// 風把沙吹過路面的兩段，踩上去一樣陷腳。
export const drifts = [[1034, 1062], [1112, 1140]];
// 每一級石台：lower 到 upper 之間有一道高差四公尺的採石面，ramp 是上去的坡道。
export const decks = [
  { from: 1200, to: 1238, low: 26, high: 26, brink: 1238, ramp: null },
  { from: 1250, to: 1300, low: 26, high: 30, brink: 1276, ramp: [-19, -13] },
  { from: 1312, to: 1362, low: 30, high: 34, brink: 1338, ramp: [13, 19] },
  { from: 1374, to: 1424, low: 34, high: 38, brink: 1400, ramp: [-19, -13] },
];
const RAMP = 14;
// 採空的深坑。x 是吊橋的位置，need 是要壓多重，stairs 是掉下去以後爬回來的石階，由低到高。
export const WIDE = 2.3;
export const cuts = [
  { id: 'bridge1', from: 1238, to: 1250, floor: 17, top: 26, x: -6, need: 3, stairs: [2, 18] },
  { id: 'bridge2', from: 1300, to: 1312, floor: 21, top: 30, x: 9, need: 5, stairs: [-2, -18] },
  { id: 'bridge3', from: 1362, to: 1374, floor: 25, top: 34, x: -8, need: 7, stairs: [2, 18] },
];
const STEP = 3;
function deckAt(x, r) {
  for (const c of cuts)
    if (r >= c.from && r < c.to) {
      const [a, b] = c.stairs,
        k = (x - a) / (b - a);
      return r < c.from + STEP && k > 0 && abs(x) < 19.4 ? mix(c.floor, c.top, min(1, k)) : c.floor;
    }
  const d = decks.find((o) => r >= o.from && r < o.to) ?? decks.at(-1);
  if (r >= d.brink) return d.high;
  if (d.ramp && x > d.ramp[0] && x < d.ramp[1] && r > d.brink - RAMP) return mix(d.low, d.high, (r - d.brink + RAMP) / RAMP);
  return d.low;
}
// 兩旁石壁要高過隔壁的石台，才不會從側面走出去。
function besideAt(r) {
  const c = cuts.find((o) => r >= o.from - 0.01 && r < o.to);
  if (c) return c.top;
  const d = decks.find((o) => r >= o.from && r < o.to) ?? (r < 1300 ? decks[0] : decks.at(-1));
  return r >= d.brink ? d.high : d.low;
}
const inside = (o, x, r) => r >= o.from && r < o.to && abs(x) < o.half;
// 路面的高度：沿路把天然的起伏抹平，兩頭接上原來的地面，靠採石場的那一頭接上石台。
for (const o of roads) {
  o.line = [];
  for (let r = o.from; r <= o.to; r++) {
    let sum = 0;
    for (let k = -16; k <= 16; k += 2) sum += nat(midOf(o, r), r + k);
    const start = o.to === pit.from,
      join = start ? smooth((r - pit.from + 34) / 32) : 1 - smooth((r - pit.to - 2) / 30),
      out = start ? 1 - smooth((r - o.from) / 18) : smooth((r - o.to + 18) / 18);
    o.line.push({ y: mix(sum / 17, start ? decks[0].low : decks.at(-1).high, join), out });
  }
}
const roadAt = (x, r, pad = 0) => roads.find((o) => r >= o.from && r < o.to && abs(x - midOf(o, r)) < o.half + pad);
export const roadMid = (r) => {
  const o = roads.find((q) => r >= q.from && r < q.to);
  return o ? midOf(o, r) : 0;
};
function lane(o, x, r) {
  const k = Math.floor(r - o.from),
    a = o.line[k],
    b = o.line[min(o.line.length - 1, k + 1)],
    t = r - o.from - k,
    y = mix(a.y, b.y, t),
    out = mix(a.out, b.out, t);
  return out > 0 ? mix(y, nat(x, r), out) : y;
}
// 石壁的厚度。天然地形的網格在這個範圍裡讓開，由採石場自己的地面蓋住。
export const RIM = { x: 9.5, r: 11 };
export const SPAN = [roads[0].from - RIM.r, roads[1].to + RIM.r];
// 採石場裡的地面。範圍外傳回 null。
export function quarryAt(x, r) {
  if (r < SPAN[0] || r > SPAN[1] || abs(x) > HALF + RIM.x) return null;
  if (inside(pit, x, r)) return deckAt(x, r);
  const o = roadAt(x, r);
  if (o) return lane(o, x, r);
  if (r >= pit.from - RIM.r && r < pit.to + RIM.r) return max(nat(x, r) + 0.18, besideAt(clamp(r, pit.from, pit.to - 0.1)) + 1.9);
  if (roadAt(x, clamp(r, roads[0].from, roads[1].to - 0.1), RIM.x)) return nat(x, r) + 0.18;
  return null;
}
// 天然地形的網格頂點要不要往下讓。grid 是網格一格的大小。
export function hollow(x, r, grid = [4.2, 5.6]) {
  if (r > pit.from - grid[1] && r < pit.to + grid[1] && abs(x) < pit.half + grid[0]) return 11;
  const o = roads.find((q) => r > q.from + 6 && r < q.to - 6 && abs(x - midOf(q, r)) < q.half + grid[0] + 0.6);
  return o ? lane(o, midOf(o, r), r) - 7 : null;
}
// 踩得到的石頭地面：石台、坡道和石階。坑底是流沙。
export function paved(x, r) {
  if (inside(pit, x, r)) {
    const c = cuts.find((o) => r >= o.from && r < o.to);
    return !c || deckAt(x, r) > c.floor + 0.05;
  }
  return !!roadAt(x, r) && !drifts.some(([a, b]) => r > a && r < b);
}
// 刑場上還沒震碎的岩臺，比沙地高一階。站上去，貼著地面的沙浪就從腳邊過去。
const core = { x: -2, r: 1512 };
export const court = { ...spotOf(core.x, core.r), radius: 24, lx: core.x, lr: core.r };
export const LEDGE = 0.28;
export const ledges = [
  { x: -15, r: 1503, hw: 3.4, hd: 2.5, turn: 0.35 },
  { x: 11, r: 1500, hw: 3.1, hd: 2.7, turn: -0.5 },
  { x: -13, r: 1525, hw: 2.8, hd: 3.2, turn: -0.2 },
  { x: 13, r: 1522, hw: 3.5, hd: 2.3, turn: 0.6 },
];
export function ledgeAt(x, r) {
  return ledges.find((o) => {
    const u = x - o.x,
      v = r - o.r;
    return abs(u * cos(o.turn) + v * sin(o.turn)) < o.hw && abs(v * cos(o.turn) - u * sin(o.turn)) < o.hd;
  });
}
// 境裡任何一處的地面。natural 傳回天然的高度，用得到才算。
export function floorOf(x, r, natural) {
  const y = abs(x) < 30 && r > SPAN[0] && r < SPAN[1] ? quarryAt(x, r) : null;
  if (y !== null) return y;
  return natural() + (r > 1490 && r < 1536 && abs(x) < 20 && ledgeAt(x, r) ? LEDGE : 0);
}
// 吊橋放平的時候走得過去。
export const spanned = new Set();
export function bridgeAt(x, r) {
  const c = r > 1230 && r < 1380 && cuts.find((o) => r >= o.from - 0.05 && r <= o.to + 0.05);
  return c && spanned.has(c.id) && abs(x - c.x) < WIDE ? c.top : null;
}

// 原本散在這裡的岩塊要讓開。
export function clearing(x, r, pad = 0) {
  if (r > pit.from - 14 - pad && r < pit.to + 12 + pad && abs(x) < HALF + RIM.x + pad * 0.8) return true;
  if (r > SPAN[0] - pad && r < SPAN[1] + pad && abs(x - roadMid(r)) < 9 + pad) return true;
  return hypot(x - core.x, r - core.r) < 25 + pad;
}
// 人走慣的石面上花長得少，邊角的縫裡還是有。坑底和坡道不長。
export function sparse(x, r, luck) {
  if (abs(x) < HALF && r > pit.from && r < pit.to) {
    if (cuts.some((c) => r >= c.from && r < c.to)) return true;
    const edge = min(HALF - abs(x), ...decks.map((d) => (r >= d.from && r < d.to ? min(r - d.from, d.to - r, r < d.brink ? d.brink - r : 99) : 99)));
    return luck > 0.05 + 0.5 * smooth(1 - edge / 2.6);
  }
  const road = roadAt(x, r);
  if (road) return luck > 0.06 + 0.8 * smooth((abs(x - midOf(road, r)) - 1.8) / 3);
  const d = hypot(x - core.x, r - core.r);
  if (ledgeAt(x, r)) return luck > 0.12;
  return d < 24 && luck > 0.16 + 0.84 * smooth((d - 7) / 16);
}

// ---- 流沙 ----
// 峽谷裡的細沙會陷腳。沒有踏沙靴就走得慢，翻滾也只剩一半遠。
export const sand = { from: gate + 40, pace: 0.6, dodge: 0.5 };
export function inSand(p) {
  const [x, r] = local(4, p);
  return r > sand.from && region(4, x, r) && !paved(x, r) && !(r > 1490 && r < 1536 && ledgeAt(x, r));
}
// 履帶靴重一些，衝刺多費一成二的體力，拉扯只剩一半。木屐板不陷腳，但走得慢，也擋不住拉扯。
export const treads = { sprint: 1.12, pull: 0.5 };
export const pattens = { seconds: 120, pace: 0.9 };

// ---- 吊橋 ----
const put = (o) => ({ ...o, ...spotOf(o.x, o.r), lx: o.x, lr: o.r });
// 籃子在橋頭右側，定位銷在對岸橋尾。
export const baskets = cuts.map((c) => put({ id: c.id, x: c.x + (c.x > 0 ? -4.6 : 4.6), r: c.from - 2.6 }));
export const pins = cuts.map((c) => put({ id: c.id, x: c.x + (c.x > 0 ? -3.5 : 3.5), r: c.to + 1.5 }));
// 石製配重。上面刻幾個圓點就是幾份重。
export const stones = [
  { id: 'stone1', weight: 1, x: 12.5, r: 1209 },
  { id: 'stone2', weight: 2, x: -14.5, r: 1219 },
  { id: 'stone3', weight: 3, x: 15, r: 1228 },
  { id: 'stone4', weight: 4, x: 1, r: 1290 },
  { id: 'stone5', weight: 2, x: -14, r: 1321 },
].map(put);
export const carry = { pace: 0.62, reach: 1.9 };
// 橋面的傾角。零是放平，負的是垂在坑邊，正的是翹起來。
export const tilt = (need, load) => (load === need ? 0 : load < need ? -0.28 - 0.95 * (1 - load / need) : min(0.95, 0.3 * (load - need) + 0.12));
// 三座橋的狀態。畫面和存檔都聽 events。
export function createQuarry() {
  const s = {
    bridges: cuts.map((c) => ({ ...c, load: 0, pinned: false })),
    stones: stones.map((o) => ({ id: o.id, weight: o.weight, where: 'ground', x: o.x, z: o.z })),
    // 手上抱著哪一塊。
    held: null,
    loose: true,
  };
  let turn = 0;
  const bridge = (id) => s.bridges.find((b) => b.id === id),
    stone = (id) => s.stones.find((o) => o.id === id),
    // 依放進去的先後排，最後放的在最上面。
    within = (id) => s.stones.filter((o) => o.where === id).sort((a, b) => a.turn - b.turn);
  function weigh() {
    for (const b of s.bridges) {
      b.load = within(b.id).reduce((n, o) => n + o.weight, 0);
      b.level = b.pinned || b.load === b.need;
      if (b.level) spanned.add(b.id);
      else spanned.delete(b.id);
    }
  }
  weigh();
  const home = (o) => Object.assign(o, { where: 'ground', x: stones.find((q) => q.id === o.id).x, z: stones.find((q) => q.id === o.id).z });
  return Object.defineProperties(
    s,
    Object.getOwnPropertyDescriptors({
    bridge,
    get open() {
      return s.bridges.every((b) => b.pinned);
    },
    get carrying() {
      return s.held ? stone(s.held) : null;
    },
    within,
    lift(id) {
      const o = stone(id);
      if (s.held || !o || o.where !== 'ground') return null;
      o.where = 'hand';
      s.held = id;
      return o;
    },
    // 放在腳前。掉進坑裡或沙裡的，匠人留下的滑道會把它送回原處。
    drop(p) {
      const o = s.carrying;
      if (!o) return null;
      s.held = null;
      Object.assign(o, { where: 'ground', x: p.x, z: p.z });
      const [x, r] = local(4, p),
        lost = !paved(x, r) || (cuts.some((c) => r >= c.from - 0.4 && r <= c.to + 0.4));
      if (lost) home(o);
      return { stone: o, lost };
    },
    load(id) {
      const o = s.carrying,
        b = bridge(id);
      if (!o || !b) return null;
      s.held = null;
      o.where = id;
      o.turn = ++turn;
      weigh();
      return { stone: o, bridge: b };
    },
    // 取出最後放進去的一塊。
    unload(id) {
      const o = within(id).at(-1);
      if (s.held || !o) return null;
      o.where = 'hand';
      s.held = o.id;
      weigh();
      return { stone: o, bridge: bridge(id) };
    },
    pin(id) {
      const b = bridge(id);
      if (!b || b.pinned || !b.level) return null;
      b.pinned = true;
      weigh();
      return b;
    },
    // 讀存檔：前 n 座已經插好定位銷。
    recall(n = 0) {
      s.bridges.forEach((b, i) => (b.pinned ||= i < n));
      weigh();
    },
    // 倒下或離開以後，手上的和沒插銷的都回原處。
    reset() {
      s.held = null;
      for (const o of s.stones) if (o.where === 'hand') home(o);
      weigh();
    },
    }),
  );
}

// ---- 沿途的東西 ----
// 一號和二號楔已經崩裂傾斜，只能看。三號還撐著，被三座橋的鏈子一起拉住。
export const wedges = [put({ id: 'wedge1', x: 13.5, r: 1291 }), put({ id: 'wedge2', x: -13, r: 1351 })];
export const wedge = put({ id: 'wedge3', x: -2, r: 1517 });
// 撬楔：三次使勁，指針走到亮處的時候用力。
export const heave = { times: 3, speed: 0.72, zone: 0.17 };
// 塔爾貢倒下的地方留下刻了編號的楔子。
export const marks = put({ id: 'marks', x: 3.5, r: 1521 });
// 崖邊的鬆石，推下去砸中底下睡著的殘兵。
export const boulder = { ...put({ id: 'boulder', x: 10.5, r: 1277.6 }), fall: put({ x: 10.5, r: 1270.6 }), reach: 3.4, share: 0.62 };
export const rests = [put({ id: 'rest-quarry', x: 5.6, r: 1206 }), put({ id: 'rest-brink', x: 11, r: 1414 })];
export const caches = [
  put({ id: 'earth1', x: -14, r: 1246, gift: { id: 'cons_f043_potion_high', qty: 2 } }),
  put({ id: 'earth2', x: 15.5, r: 1318, gift: { id: 'cons_f043_heal_crystal', qty: 1 } }),
];
// 陪葬的石磬、起重架和石料堆，擋路但不擋橋頭。x、r、半徑、高度。
export const props = [
  { kind: 'crane', x: -14, r: 1231, size: 0.8, tall: 8 },
  { kind: 'pile', x: 15.6, r: 1216, size: 1.9, tall: 1.6 },
  { kind: 'pile', x: -16.4, r: 1255, size: 1.8, tall: 1.6 },
  { kind: 'crane', x: 15, r: 1283, size: 0.8, tall: 8 },
  { kind: 'pile', x: -9, r: 1295, size: 1.7, tall: 1.4 },
  { kind: 'cart', x: 3, r: 1328, size: 1.4, tall: 1.5 },
  { kind: 'crane', x: -14.6, r: 1344, size: 0.8, tall: 8 },
  { kind: 'pile', x: 4, r: 1356, size: 1.8, tall: 1.6 },
  { kind: 'pile', x: 16, r: 1380, size: 1.9, tall: 1.6 },
  { kind: 'crane', x: 14.8, r: 1407, size: 0.8, tall: 8 },
];
export function solids() {
  const disc = (o, r, more) => ({ x: o.x, z: o.z, r, top: 0, base: 0, reach: r, ...more }),
    at = (x, r) => spotOf(x, r);
  return [
    ...props.map((o) => disc(at(o.x, o.r), o.size, { tall: o.tall })),
    ...baskets.map((o) => disc(o, 0.75)),
    // 橋頭的兩根吊柱。
    ...cuts.flatMap((c) => [-1, 1].map((k) => disc(at(c.x + k * (WIDE + 0.55), c.from - 0.9), 0.34))),
    ...pins.map((o) => disc(o, 0.3)),
    ...wedges.map((o) => disc(o, 0.55)),
    disc(wedge, 0.5, { who: 'wedge3' }),
    disc(boulder, 0.9, { who: 'boulder' }),
    ...stones.map((o) => disc(o, 0.42, { who: o.id })),
    ...rests.map((o) => disc(o, 0.62)),
    ...caches.map((o) => disc(o, 0.5)),
  ];
}

// ---- 暖橙花海 ----
const orange = (x, r) => {
  const a = 3.5 * step;
  return { x: r * sin(a) + x * cos(a), z: x * sin(a) - r * cos(a) };
};
export const ORANGE = 'F08';
// 獵犬在花裡各巡各的，槍騎在坡的另一側。
export const patrol = [
  { id: 'hound1', kind: 'hound', level: 58, ...orange(-12, 1194) },
  { id: 'hound2', kind: 'hound', level: 58, ...orange(18, 1210) },
  { id: 'hound3', kind: 'hound', level: 59, ...orange(-23, 1231) },
  { id: 'lancer', kind: 'lancer', level: 60, ...orange(5, 1253) },
].map((q) => ({ ...q, zone: 'orange' }));
export const hoard = { id: 'orange1', ...orange(30, 1249), gift: { id: 'mat_f043_ball_joint', qty: 1 } };
// 採石場裡的殘兵。pen 是牠們守著的那一層，追不上高台。nap 是還沒被吵醒，走到跟前才會動。
const pen = (x0, x1, r0, r1) => ({ x0, x1, r0, r1 });
export const remnants = [
  { id: 'relic1', kind: 'hound', level: 59, ...spotOf(8.6, 1270), pen: pen(-12, 19, 1251, 1275), nap: true },
  { id: 'relic2', kind: 'hound', level: 59, ...spotOf(13, 1268), pen: pen(-12, 19, 1251, 1275), nap: true },
  { id: 'relic3', kind: 'hound', level: 60, ...spotOf(5, 1390), pen: pen(-12, 19, 1375, 1399), nap: true },
].map((q) => ({ ...q, zone: 'quarry' }));
// 王冠威儀：附近的獵犬立刻撲上來。補過釉的那隻不聽。修好的獵犬等槍騎刺出貫星突刺，咬住槍桿絆倒牠一次。
export const guarded = ({ pen: o }, p) => {
  if (!o) return true;
  const [x, r] = local(4, p);
  return r > o.r0 - 0.8 && r < o.r1 + 0.8 && x > o.x0 - 1 && x < HALF;
};
// 牠們走不出那一層。
export function confine(q) {
  const [x, r] = local(4, q),
    u = clamp(x, q.pen.x0, q.pen.x1),
    v = clamp(r, q.pen.r0, q.pen.r1);
  if (u !== x || v !== r) Object.assign(q, spotOf(u, v));
}
export const crown = { reach: 34, haste: 6, every: 16 };
export const trip = { reach: 40, near: 6, hold: 2.5 };

// ---- 怪物和首領 ----
const strip = (length, width, more) => ({ length, width, ...more }),
  round = (radius, ahead = 0) => ({ radius, halfAngle: PI, ahead }),
  fan = (radius, halfAngle) => ({ radius, halfAngle });
export const quarries = {
  hound: {
    name: ['白瓷獵犬', 'Porcelain Hound'],
    model: 'models/monsters/orange-porcelain-hound.glb',
    rig: 'hound',
    tall: 1.02,
    body: 0.5,
    bars: 1,
    toughness: 6.6,
    poise: 3,
    pace: 4.6,
    sight: 12,
    near: 2,
    exp: 78,
    col: [160, 220],
    drops: [{ id: 'mat_f043_ball_joint', odds: 1 }],
    moves: [
      { id: 'claws', name: ['鋼爪連撓', 'Steel Claw Flurry'], clip: 'claws', wind: 0.5, area: fan(2.4, 0.9), hits: [{ at: 0, dmg: 0.034 }, { at: 0.2, dmg: 0.034 }, { at: 0.42, dmg: 0.045 }], rest: 0.75, from: 0, to: 2.4, odds: 5 },
      { id: 'pounce', name: ['蓄力撲咬', 'Coiled Pounce'], clip: 'pounce', wind: 0.82, area: strip(6.6, 1.3), hits: [{ at: 0.16, dmg: 0.095, gives: 'lamed' }], dash: 5.4, over: 0.32, rest: 1, from: 2.4, to: 6.8, odds: 5, jam: 1.6 },
    ],
  },
  lancer: {
    name: ['白瓷王庭槍騎', 'Porcelain Royal Lancer'],
    model: 'models/monsters/orange-porcelain-lancer.glb',
    rig: 'lancer',
    tall: 2.45,
    body: 0.55,
    bars: 2,
    named: true,
    scored: true,
    toughness: 98,
    poise: 11,
    pace: 3.9,
    sight: 13,
    near: 3.3,
    exp: 11,
    col: [1000, 1350],
    just: 0.13,
    drops: [{ id: 'mat_f043_ball_joint', odds: 1, qty: 2 }],
    moves: [
      {
        id: 'court', name: ['王庭槍術', 'Royal Court Spearplay'], turn: f(28), total: f(140), open: [f(102), f(138)], from: 0, to: 5.4, odds: 6,
        lunge: { from: f(26), to: f(34), far: 1.3 },
        beats: [
          { at: 0, do: 'warn', key: 'thrust', area: strip(5.2, 1.1), time: f(34) },
          { at: f(26), do: 'glint' },
          { at: f(34), do: 'blow', key: 'thrust', dmg: 0.06, blade: true, firm: true, graze: true, tone: 0 },
          { at: f(36), do: 'warn', key: 'sweep', area: fan(4.4, 1.35), time: f(28), face: true },
          { at: f(64), do: 'blow', key: 'sweep', dmg: 0.07, blade: true, firm: true, graze: true, tone: 1 },
          { at: f(66), do: 'warn', key: 'butt', area: round(2.3, 1.9), time: f(30), face: true, crush: true },
          { at: f(88), do: 'glint' },
          { at: f(96), do: 'blow', key: 'butt', dmg: 0.11, crush: true, big: true, fling: true, tone: 2 },
        ],
      },
      {
        // 直線又快又長，拔槍時還會再撕一次。往旁邊閃。
        id: 'star', name: ['貫星突刺', 'Star-Piercer'], turn: f(46), total: f(142), open: [f(88), f(140)], from: 2.4, to: 10, odds: 6,
        lunge: { from: f(50), to: f(58), far: 5 },
        beats: [
          { at: 0, do: 'warn', key: 'line', area: strip(9.4, 1.3), time: f(58), crush: true },
          { at: f(10), do: 'charge' },
          { at: f(46), do: 'glint' },
          { at: f(58), do: 'blow', key: 'line', dmg: 0.12, crush: true, blade: true, gives: 'sundered', tone: 0 },
          { at: f(60), do: 'warn', key: 'tear', area: strip(5.4, 2.2), time: f(20) },
          { at: f(80), do: 'blow', key: 'tear', dmg: 0.08, blade: true, gives: 'bleed', fling: true, tone: 1 },
        ],
      },
      // 橫槍護胸。正面砍上去，牠立刻把人頂開。
      { id: 'ribs', name: ['肋甲格擋', 'Rib-Plate Guard'], turn: f(100), total: f(100), from: 0, to: 4.4, odds: 3, riposte: { from: f(12), to: f(94), into: 'repel', skip: f(14) }, beats: [{ at: 0, do: 'brace' }] },
      {
        id: 'repel', name: ['頂撞反擊', 'Repelling Counter'], turn: f(18), total: f(84), open: [f(40), f(82)], from: 0, to: 0, odds: 0,
        beats: [
          { at: f(14), do: 'warn', key: 'push', area: fan(3.4, 1), time: f(16), crush: true },
          { at: f(30), do: 'blow', key: 'push', dmg: 0.07, crush: true, fling: true, big: true },
        ],
      },
      {
        id: 'crown', name: ['王冠威儀', 'Majesty of the Crown'], turn: f(20), total: f(92), open: [f(44), f(90)], from: 0, to: 30, odds: 7, rally: true,
        beats: [
          { at: f(14), do: 'charge' },
          { at: f(38), do: 'rally' },
        ],
      },
    ],
  },
  targon: {
    name: ['縛岩重刑官・塔爾貢', 'Targon, the Bound Earth Executioner'],
    model: 'models/boss/realm-earth-targon.glb',
    rig: 'targon',
    tall: 7,
    body: 1.9,
    bars: 4,
    named: true,
    boss: true,
    scored: true,
    once: true,
    arena: court.radius,
    wakes: 'wedge',
    entry: 4.6,
    toughness: 455,
    // 出招到收勢之前都削不動。收勢的時候一下抵兩下。
    poise: 26,
    soft: 2,
    pace: 2.5,
    swing: 2,
    sight: 0,
    near: 4.8,
    exp: 2.75,
    col: [3000, 3600],
    drops: [{ id: 'mat_f043_rock_wool', odds: 1 }, { id: 'mat_f043_nitrate_salt', odds: 1 }],
    just: f(7),
    pause: 0.35,
    moves: [
      {
        id: 'cleave', name: ['裂地重劈', 'Earthsplitter'], turn: f(54), total: f(156), open: [f(83), f(122)], solid: [0, f(82)], from: 0, to: 10.5, odds: 6,
        lunge: { from: f(46), to: f(63), far: 1.8 },
        beats: [
          { at: 0, do: 'warn', key: 'axe', area: round(4.2, 6.4), time: f(65), crush: true },
          { at: f(4), do: 'charge' },
          { at: f(38), do: 'warn', key: 'spikes', area: strip(20, 4), time: f(33) },
          { at: f(54), do: 'glint' },
          { at: f(65), do: 'blow', key: 'axe', dmg: 0.21, crush: true, gives: 'sundered', fling: true, big: true, just: f(7), stamp: true },
          { at: f(70), do: 'ore', key: 'spikes', near: 8.4, far: 11.2, dmg: 0.11, tone: 0, look: 'rock' },
          { at: f(74), do: 'ore', key: 'spikes', near: 11.2, far: 14, dmg: 0.1, tone: 1, look: 'rock' },
          { at: f(78), do: 'ore', key: 'spikes', near: 14, far: 17, dmg: 0.09, tone: 2, look: 'rock' },
          { at: f(82), do: 'ore', key: 'spikes', near: 17, far: 20, dmg: 0.08, tone: 3, look: 'rock', end: true },
        ],
      },
      {
        // 斧刃一路刮著地面過來，掄出去就是大半圈。外圈跟著推出一道沙浪，站在岩臺上就掃不到腳。
        id: 'drag', name: ['斷岳拖行斬', 'Mountain-Dragging Reave'], turn: f(70), total: f(168), open: [f(101), f(140)], solid: [0, f(100)], from: 0, to: 12, odds: 6,
        lunge: { from: f(10), to: f(78), far: 6.4 },
        beats: [
          { at: 0, do: 'scrape', time: f(78) },
          { at: 0, do: 'warn', key: 'reave', area: fan(8.2, (2 * PI) / 3), time: f(82), crush: true },
          { at: f(70), do: 'glint' },
          { at: f(82), do: 'blow', key: 'reave', dmg: 0.2, crush: true, fling: true, big: true, just: f(7) },
          { at: f(85), do: 'wave', from: 8.2, to: 18, time: f(22), dmg: 0.11, own: true, look: 'sand', low: true },
        ],
      },
      {
        // 不轉身，專治繞背和貪刀。背上的楔子先響，聽見就退。
        id: 'butt', name: ['鎮魂柄刺', 'Soul-Pinning Butt'], turn: 0, total: f(108), open: [f(53), f(84)], solid: [0, f(52)], from: 0, to: 6.4, odds: 4, behind: 3,
        beats: [
          { at: 0, do: 'warn', key: 'ring', area: round(7.2), time: f(43), crush: true },
          { at: f(25), do: 'resound' },
          { at: f(43), do: 'blow', key: 'ring', dmg: 0.13, crush: true, big: true, just: -1, quake: 1.5 },
        ],
      },
      {
        // 先用反鉤把人連沙帶地扯過來，再騰空劈下。一離地就要往外滾，斧頭落下來才走就遲了。
        id: 'tomb', name: ['荒冢勾魂・崩山絕刑', 'Barrow Hook, Mountainfall Verdict'], turn: f(64), total: f(270), open: [f(175), f(234)], solid: [0, f(174)], immune: f(60), aloft: [f(100), f(148)], from: 0, to: 60, odds: 0, crush: true, last: true, every: 32, weary: 1.3,
        pull: { from: f(73), to: f(96), reach: 19, speed: 24, sand: true },
        beats: [
          { at: 0, do: 'cry' },
          { at: f(4), do: 'warn', key: 'sink', area: fan(18, 0.72), time: f(68) },
          { at: f(72), do: 'sink', key: 'sink', time: f(24) },
          { at: f(97), do: 'warn', key: 'grave', area: round(6.4, 3.8), time: f(52), crush: true },
          { at: f(100), do: 'soar' },
          { at: f(115), do: 'hush' },
          { at: f(130), do: 'glint' },
          { at: f(140), do: 'dive', key: 'grave', over: f(9) },
          { at: f(149), do: 'blow', key: 'grave', dmg: 0.31, crush: true, just: -1, final: true, big: true, fling: true, stamp: true },
          { at: f(157), do: 'wave', from: 6.4, to: 20, time: f(20), dmg: 0.12, own: true, look: 'sand' },
          { at: f(175), do: 'steam', time: 1 },
        ],
      },
    ],
  },
};
export const homeward = -4 * step;
export const executioner = [{ id: 'targon', kind: 'targon', level: 61, look: homeward, x: court.x, z: court.z, zone: 'quarry' }];
