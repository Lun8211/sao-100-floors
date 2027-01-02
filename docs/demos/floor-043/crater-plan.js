// 塔頂的結晶天坑：六角柱怎麼排、哪裡是黑岩哪裡是白晶、每一根現在多高，還有柱林、金脈、冰崖的位置。
// 座標以廳心為原點：u 向右，v 朝塔門（南），北面是通往上一層的門。不碰畫面，Node 可以直接測。
const { sin, cos, hypot, atan2, abs, min, max, floor, round, sqrt, log, tanh, PI } = Math;
const clamp = (v, a = 0, b = 1) => min(b, max(a, v)),
  smooth = (t) => ((t = clamp(t)), t * t * (3 - 2 * t));

// ---- 尺寸 ----
// 坑底標高、走得到的半徑、細柱鋪到哪裡、坑沿。塔身外徑六十四公尺，坑壁不能超出去。
export const LEVEL = 284,
  WALK = 43,
  FIELD = 48.5,
  RIM = 57.5,
  EDGE = 63;
// 六角柱的外接半徑，以及兩排、兩列的間距。
export const SIZE = 0.93,
  DU = SIZE * sqrt(3),
  DV = SIZE * 1.5;

// ---- 雜訊 ----
const h3 = (x, y, z) => {
  const s = sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453;
  return s - floor(s);
};
export function noise(x, y, z = 0) {
  const i = floor(x),
    j = floor(y),
    f = (t) => t * t * (3 - 2 * t),
    mix = (a, b, t) => a + (b - a) * t,
    u = f(x - i);
  return mix(mix(h3(i, j, z), h3(i + 1, j, z), u), mix(h3(i, j + 1, z), h3(i + 1, j + 1, z), u), f(y - j));
}

// ---- 黑岩和白晶 ----
// 兩條旋臂互相捲入，正值是白晶。繞廳心轉半圈，黑白正好對調，所以一邊下沉、對面就隆起。
export const arm = (u, v) => sin(atan2(u, -v) + 2.35 * log(hypot(u, v) + 5) - 4.1) + 0.55 * (noise(u * 0.13, v * 0.13, 5) - 0.5) - 0.12;
// 沒動過的地面：黑岩略低，白晶略高，坑沿往上翹。廳心和兩扇門前是平的。
export function bedrock(u, v) {
  const r = hypot(u, v),
    calm = smooth((r - 4) / 6) * smooth((abs(u) - 3) / 5 + smooth((38 - abs(v)) / 6)),
    lift = 0.34 * (noise(u * 0.11, v * 0.11, 4) - 0.5) + 0.13 * tanh(2.4 * arm(u, v));
  // 坑沿往上翹，兩扇門前留一條平路。
  const rise = r > WALK ? (r - WALK) ** 1.35 * 0.42 * smooth((abs(u) - 4.4) / 1.8) : 0;
  return lift * calm + rise;
}

// ---- 五處奇觀 ----
// 四片玄武岩柱林，都長在黑岩那一側。
export const groves = [
  { id: 'grove1', u: 27, v: -14, r: 6.6 },
  { id: 'grove2', u: -28, v: -18, r: 6.4 },
  { id: 'grove3', u: 31, v: 8, r: 5.8 },
  { id: 'grove4', u: 15, v: -31, r: 5.4 },
];
// 東南坑壁的原生金脈和三根引雷碑。melt 是落雷以後熔化的半徑。
export const lode = { turn: 2.33, half: 0.44, u: 32, v: 30.4, melt: 22, spires: [[-0.2, 41.6, 19], [0.02, 44.4, 26], [0.23, 41.2, 15]].map(([a, r, h]) => ({ u: sin(2.33 + a) * r, v: -cos(2.33 + a) * r, h, r: 1.5 })) };
// 北面的冰崖。wide 是左右張開的角度，gate 是中間留給大門的半寬。
export const cliff = { wide: 0.72, from: 45.5, tall: 40, gate: 6.4 };
// 冰崖塌下來時洪水灌進去的窪地，和對面同時隆起的白晶台。
export const basin = { u: -9, v: -23, r: 10.5 };
// 凍在冰裡的神木倒下來以後橫在哪裡。最後一個數是樹幹頂面離坑底多高。
export const trunk = [[-24.5, -33.5, 0.35], [-18, -29, 1.15], [-9.5, -23.4, 1.35], [-1.5, -18, 1.2], [4.6, -13.6, 0.3]];
export const TRUNK = 0.95;
// 坑心的劍塚：石台上插著一圈斷劍。
export const cairn = { r: 2.7 };
// 北面大門前的王座台，擋著門。打贏以後沉進地裡，要幾秒。
export const plinth = { v: -39.6, r: 6.5, top: 11, sink: 4.1 };
export const ICE = -0.36;

// ---- 每一根柱子 ----
// 連續的陣列，一根一格。lift 是現在升降了多少，goal 是要升降到多少，stand 是柱林露出地面多高，stub 是砍斷以後剩多高。
const reach = Math.ceil(FIELD / DV) + 1,
  span = Math.ceil(FIELD / DU) + 1,
  wide = 2 * span + 1,
  book = new Int32Array(wide * (2 * reach + 1)).fill(-1);
const list = [];
for (let j = -reach; j <= reach; j++)
  for (let i = -span; i <= span; i++) {
    const u = (i + (j & 1) * 0.5) * DU,
      v = j * DV;
    if (hypot(u, v) > FIELD) continue;
    book[(j + reach) * wide + i + span] = list.length;
    list.push([u, v]);
  }
export const COUNT = list.length;
const floats = () => new Float32Array(COUNT);
export const field = {
  u: Float32Array.from(list, (p) => p[0]),
  v: Float32Array.from(list, (p) => p[1]),
  white: Uint8Array.from(list, ([u, v]) => +(arm(u, v) > 0)),
  base: Float32Array.from(list, ([u, v]) => bedrock(u, v)),
  // 看得到的參差。腳踩的高度不算這一點，走起來才平穩。
  rough: Float32Array.from(list, ([u, v]) => (noise(u * 1.7, v * 1.7, 1) - 0.62) * (0.16 + 0.9 * clamp((hypot(u, v) - WALK) / 5))),
  tall: floats(),
  lift: floats(),
  goal: floats(),
  stand: floats(),
  stub: floats(),
  // 一表示結了冰，走得上去。二表示冰碎了，下面是淺水。
  wet: new Uint8Array(COUNT),
  grove: new Int8Array(COUNT).fill(-1),
};
for (let k = 0; k < COUNT; k++) {
  if (field.white[k]) continue;
  groves.forEach((g, n) => {
    const d = hypot(field.u[k] - g.u, field.v[k] - g.v);
    if (d > g.r || field.grove[k] >= 0) return;
    const high = (1 - (d / g.r) ** 1.6) * 9.6 * (0.42 + noise(field.u[k] * 0.9, field.v[k] * 0.9, 7));
    if (high > 1.1) ((field.tall[k] = high), (field.grove[k] = n));
  });
}
// 場地現在的樣子。cairn 是劍塚還在不在，bar 是王座台還要幾秒才讓開，零就是門前空了，trunk 是樹幹倒下來了沒有，moved 是有沒有動過的柱子。
// flood 是水漲了幾成，frost 是冰面往上長了幾成。
// busy 是柱子正在升降。
export const crater = { cairn: true, bar: Infinity, trunk: false, moved: false, busy: false, flood: 0, frost: 0 };
export function restore() {
  field.lift.fill(0);
  field.goal.fill(0);
  field.stub.fill(0);
  field.wet.fill(0);
  field.stand.set(field.tall);
  Object.assign(crater, { cairn: true, bar: Infinity, trunk: false, moved: false, flood: 0, frost: 0 });
}
restore();

// (u, v) 落在哪一根柱子上。
export function columnAt(u, v) {
  const row = round(v / DV);
  let best = -1,
    least = 1e9;
  for (let j = row - 1; j <= row + 1; j++) {
    if (abs(j) > reach) continue;
    const i = round(u / DU - (j & 1) * 0.5);
    if (abs(i) > span) continue;
    const k = book[(j + reach) * wide + i + span];
    if (k < 0) continue;
    const d = (field.u[k] - u) ** 2 + (field.v[k] - v) ** 2;
    if (d < least) ((least = d), (best = k));
  }
  return best;
}
// 附近的柱子逐根交給 fn。
export function around(u, v, r, fn) {
  const lo = max(-reach, Math.ceil((v - r) / DV)),
    hi = min(reach, floor((v + r) / DV));
  for (let j = lo; j <= hi; j++) {
    const s = (j & 1) * 0.5,
      a = max(-span, Math.ceil((u - r) / DU - s)),
      b = min(span, floor((u + r) / DU - s));
    for (let i = a; i <= b; i++) {
      const k = book[(j + reach) * wide + i + span];
      if (k < 0) continue;
      const d = hypot(field.u[k] - u, field.v[k] - v);
      if (d <= r) fn(k, d);
    }
  }
}
// 樹幹上離 (u, v) 最近的一點。
export function alongTrunk(u, v) {
  let best = null;
  for (let i = 1; i < trunk.length; i++) {
    const [a, b, y] = trunk[i - 1],
      [c, d, h] = trunk[i],
      t = clamp(((u - a) * (c - a) + (v - b) * (d - b)) / ((c - a) ** 2 + (d - b) ** 2)),
      p = { u: a + (c - a) * t, v: b + (d - b) * t, y: y + (h - y) * t };
    p.far = hypot(u - p.u, v - p.v);
    if (!best || p.far < best.far) best = p;
  }
  return best;
}
// 腳下多高（以坑底為零）。升降和柱樁取附近幾根的平均，踏上去是一段斜坡，不會瞬間彈起來。
// from 是現在的高度，用來分辨人在樹幹上還是樹幹旁邊。
export function heightAt(u, v, from = null) {
  let y = bedrock(u, v);
  if (crater.moved) {
    let sum = 0,
      all = 0,
      ice = 0;
    around(u, v, 1.7, (k, d) => {
      const w = (1 - d / 1.7) ** 2;
      sum += w * (field.lift[k] + field.stub[k]);
      ice += w * (field.wet[k] === 1);
      all += w;
    });
    if (all) y += sum / all;
    if (all && ice / all > 0.5 && y < ICE) y += (ICE - y) * crater.frost;
  }
  if (crater.trunk) {
    const p = alongTrunk(u, v);
    if (p.far < TRUNK && (from === null ? p.far < 0.6 : from > p.y - 0.62)) y = max(y, p.y - 0.5 * (p.far / TRUNK) ** 4);
  }
  return y;
}
// 踩著淺水沒有。
export const wading = (u, v) => crater.flood > 0 && field.wet[columnAt(u, v)] === 2;

// ---- 擋路的東西 ----
// 還立著的柱林、劍塚、王座台、引雷碑和樹幹側面。撞上去就往外讓。
export function clear(u, v, pad = 0.34, from = null) {
  for (let n = 0; n < 4; n++) {
    let moved = false;
    const off = (cu, cv, r) => {
      const d = hypot(u - cu, v - cv);
      if (d >= r + pad) return;
      const x = d > 1e-3 ? (u - cu) / d : 1,
        z = d > 1e-3 ? (v - cv) / d : 0;
      u = cu + x * (r + pad + 0.002);
      v = cv + z * (r + pad + 0.002);
      moved = true;
    };
    if (crater.cairn) off(0, 0, cairn.r);
    const [a, b] = barred(u, v, pad);
    if (a !== u || b !== v) ((u = a), (v = b), (moved = true));
    for (const s of lode.spires) off(s.u, s.v, s.r);
    if (groves.some((g) => hypot(u - g.u, v - g.v) < g.r + pad + 1.2)) around(u, v, SIZE + pad, (k) => field.stand[k] > 0 && off(field.u[k], field.v[k], SIZE * 0.9));
    if (crater.trunk && from !== null) {
      const p = alongTrunk(u, v);
      if (p.far < TRUNK && from <= p.y - 0.62) off(p.u, p.v, TRUNK - pad);
    }
    const r = hypot(u, v);
    if (r > WALK) ((u *= WALK / r), (v *= WALK / r), (moved = true));
    if (!moved) break;
  }
  return { u, v };
}
// 王座台：正面是圓的，後面一直頂到大門，左右兩側繞不過去。
export function barred(u, v, pad) {
  if (crater.bar <= 0) return [u, v];
  const r = plinth.r + pad,
    w = v - plinth.v;
  if (w < 0) return abs(u) < r ? [u < 0 ? -r - 0.002 : r + 0.002, v] : [u, v];
  const d = hypot(u, w);
  return d < r ? [(u * (r + 0.002)) / (d || 1), plinth.v + (d ? (w * (r + 0.002)) / d : r)] : [u, v];
}
// 鏡頭會不會鑽進柱子、劍塚或王座台裡。
export function solidAt(u, v, y) {
  if (crater.cairn && hypot(u, v) < 1.9 && y < 3.2) return true;
  if (crater.bar > 0 && hypot(u, v - plinth.v) < plinth.r && y < plinth.top + 6) return true;
  if (lode.spires.some((s) => hypot(u - s.u, v - s.v) < s.r && y < s.h)) return true;
  const k = columnAt(u, v);
  return k >= 0 && field.stand[k] > 0 && y < field.base[k] + field.stand[k] + 0.3;
}

// 五條金屬線的插座、翼片座、碎渣堆和坑心的地不升降，打到一半才不會找不到。
const anchors = [...[0, 1, 2, 3, 4].map((k) => [k, 14]), ...[0.5, 1.9, 3.5].map((k) => [k, 9.6]), ...[2.5, 4.4, 0.9].map((k) => [k, 10.6])].map(([k, r]) => [sin((k * 2 * PI) / 5) * r, -cos((k * 2 * PI) / 5) * r]);
const fixed = Uint8Array.from(list, ([u, v]) => +(hypot(u, v) < 4.6 || hypot(u, v) > WALK - 1.5 || abs(u) + max(0, 34 - v) < 5 || anchors.some(([a, b]) => hypot(u - a, v - b) < 1.9)));

// ---- 高度守恆 ----
// 重擊把黑岩砸沉一級，對面的白晶就長高一級。三級到底：沉 1.4 公尺，升 1.2 公尺，兩邊體積相等。
export const shift = { sink: 1.4, rise: 1.2, steps: 3, warn: 1.5, over: 2 };
export function balance(u, v, r, steps = 1) {
  const down = [];
  around(u, v, r + 1.2, (k, d) => {
    const { goal, white, stand } = field,
      edge = r - 2.2 * (noise(field.u[k] * 0.3, field.v[k] * 0.3, 9) - 0.5);
    if (d > edge || white[k] || fixed[k] || stand[k] > 0 || field.stub[k] > 0 || goal[k] <= -shift.sink + 0.01) return;
    // 越靠邊沉得越淺，走得出來。
    const depth = min(steps, Math.ceil(((edge - d) / r) * shift.steps * 1.25)),
      next = max(-shift.sink, goal[k] - (shift.sink / shift.steps) * depth);
    down.push([k, next]);
  });
  // 太零碎就不算，地面只震一下。
  if (down.length < 7) return null;
  const freed = down.reduce((s, [k, y]) => s + field.goal[k] - y, 0),
    up = [];
  let left = freed;
  // 從正對面往外找白晶，直到長高的體積和沉下去的一樣多。
  const near = [];
  around(-u, -v, r * 2.4, (k, d) => field.white[k] && !fixed[k] && field.goal[k] < shift.rise - 0.01 && near.push([k, d]));
  near.sort((a, b) => a[1] - b[1]);
  const far = near.length ? near[min(near.length - 1, round(down.length * 1.17))][1] || 1 : 1;
  for (const [k, d] of near) {
    if (left <= 0) break;
    const depth = min(steps, max(1, Math.ceil((1.05 - d / far) * shift.steps * 1.25))),
      gain = min(left, shift.rise - field.goal[k], (shift.rise / shift.steps) * depth);
    up.push([k, field.goal[k] + gain]);
    left -= gain;
  }
  return { u, v, r, down, up };
}
// 砸在隆起的白晶上就反過來：白晶退回一級，沉下去的黑岩跟著浮回來。
export function redress(u, v, r) {
  const { goal, white } = field,
    down = [],
    low = [];
  around(u, v, r, (k) => white[k] && goal[k] > 0.05 && !field.wet[k] && down.push([k, max(0, goal[k] - shift.rise / shift.steps)]));
  if (down.length < 7) return null;
  let left = down.reduce((s, [k, y]) => s + goal[k] - y, 0);
  const up = [];
  around(-u, -v, 60, (k, d) => !white[k] && goal[k] < -0.05 && !field.wet[k] && low.push([k, d]));
  low.sort((a, b) => a[1] - b[1]);
  for (const [k] of low) {
    if (left <= 0) break;
    const gain = min(left, -goal[k], shift.sink / shift.steps);
    up.push([k, goal[k] + gain]);
    left -= gain;
  }
  return left > 1e-6 ? null : { u, v, r, down, up };
}
// 柱林裡被掃到的那幾根。test(k) 說那一根在不在範圍裡，一次最多砍 most 根。
export function felled(test, most = 20) {
  const out = [];
  for (let k = 0; k < COUNT && out.length < most; k++) if (field.stand[k] > 0 && test(k)) out.push(k);
  return out;
}
// 留下來的柱樁高低錯開。
export const stubOf = (k) => 0.6 + 0.5 * noise(field.u[k] * 2.3, field.v[k] * 2.3, 3);

// ---- 時間 ----
// 斜切口裂多久才滑落、碎塊幾秒散掉。金脈預警、熔區燒多久。洪水灌多久、幾秒結冰。
export const pace = { crack: 0.4, crumble: 1.5, omen: 2.5, molten: 8, split: 1.2, flood: 2.6, freeze: 4 };
// 奇觀的耐久。hit 是玩家普通一劍，skill 是劍技，slam 是首領的重擊。
export const wear = { full: 100, hit: 5, skill: 22, slam: 36 };
// 落雷劈中的地方和傷害，熔區每半秒燙一下，熔區裡的首領護甲變軟，撿到金渣以後破甲。
export const storm = { blast: 6.5, dmg: 0.34, burn: 0.022, every: 0.5, soft: 1.15, gilt: 1.12, last: 30, time: 0.7 };
// 石柱砸在首領身上，冰面在牠腳下碎開。
export const crush = { share: 0.012, poise: 6, reach: 3.2, sunk: 2.2 };
// 高差多少，貼地的震波從腳下過去；高差多少，平掃的重擊碰不到人。
export const above = { wave: 0.6, blow: 1.05 };
// 熔區裡哪幾塊地是燙的：沿著金脈的紋路，中間留得出落腳的地方。
export const molten = (u, v) => {
  const d = hypot(u - lode.u, v - lode.v);
  return d < lode.melt && abs(2 * noise(u * 0.23, v * 0.23, 13) - 1) < 0.34 * (1 - 0.55 * (d / lode.melt));
};
// 冷卻以後留下的三塊金渣。
export const nuggets = [[21.5, 19], [28, 24], [17.5, 26.5]].map(([u, v], i) => ({ id: 'nugget' + (i + 1), u, v }));
