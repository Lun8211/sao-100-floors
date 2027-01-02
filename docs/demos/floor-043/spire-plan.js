// 孤塔裡面走得到的地方、三座配重過橋、駐守的怪物、營地和寶箱。不碰畫面，Node 可以直接測。
// 座標以塔心為原點：u 向右，v 朝塔門（也就是朝城），y 是高度。畫面的群組也是同一套，見 tower.js。
import { LEVEL, WALK, clear, heightAt } from './crater-plan.js';
import { apron, center, step } from './layout.js';

const { sin, cos, hypot, atan2, abs, min, max, floor, round: near, PI } = Math;
const TAU = 2 * PI,
  clamp = (v, a, b) => min(b, max(a, v)),
  wrap = (a) => a - TAU * floor((a + PI) / TAU);

// ---- 座標 ----
export function inward(p) {
  const x = p.x - center[0],
    z = p.z - center[2];
  return [x * cos(step) + z * sin(step), z * cos(step) - x * sin(step)];
}
export const spireAt = (u, v, y = 0) => ({ x: center[0] + u * cos(step) - v * sin(step), y, z: center[2] + u * sin(step) + v * cos(step) });
// 塔內的朝向換成世界的朝向。零是朝塔門。
export const facing = (a) => a - step;
export const put = (o) => ({ ...o, ...spireAt(o.u, o.v, o.y) });

// ---- 樓梯 ----
// 兩道樓梯一圈四百級，相隔半圈，半徑四十公尺。過了第三座橋再轉四分之一圈就到頂。橋頭和營地各有一段平的。
// TOP 是塔頂天坑的坑底，GATE 是大門外的平台，中間那十四公尺是塔壁裡的折返石階。LIFT 是一座橋的高度。
export const TOP = LEVEL,
  GATE = 270,
  LIFT = 84.75,
  END = 1300,
  COUNT = 1600,
  RADIUS = 40,
  HALF = 4.75;
const knots = [[0, 0], [391, LIFT], [409, LIFT], [791, LIFT * 2], [809, LIFT * 2], [833, 175], [877, 175], [1191, LIFT * 3], [1209, LIFT * 3], [1290, GATE], [END, GATE]];
// 第 j 級踏面的高度，j 可以帶小數。
export function riseAt(j) {
  let i = 0;
  while (i < knots.length - 2 && j > knots[i + 1][0]) i++;
  const [a, y] = knots[i],
    [b, h] = knots[i + 1];
  return y + (h - y) * clamp((j - a) / (b - a), 0, 1);
}
// 那一級陡不陡，扶手跟著斜。
export const slopeAt = (j) => (riseAt(j + 0.5) - riseAt(j - 0.5)) / ((4 * TAU * RADIUS) / COUNT);
// 第 j 級在哪裡。side 是哪一道樓梯，正一從塔門右手邊起步。
export function stairAt(side, j, r = RADIUS) {
  const a = (4 * TAU * j) / COUNT + PI / 2;
  return { u: sin(a) * side * r, v: cos(a) * side * r, y: riseAt(j), turn: a + (side < 0 ? PI : 0) };
}
// 樓梯斷在哪裡：石階塌了一段，只能從橋上換到另一道。
export const breaks = [
  { side: -1, from: 26, to: 382 },
  { side: 1, from: 416, to: 784 },
  { side: -1, from: 816, to: 1184 },
  { side: 1, from: 1216, to: END },
];
const runs = [[1, 0, 415], [-1, 0, 25], [-1, 383, 815], [1, 785, 1215], [-1, 1185, END]];

// ---- 三座橋 ----
// 橋全長七十公尺，配重機關只管中央那一段。run 是這一段的長度，heads 是從哪一頭上橋（正一是右手邊）。
// 橫桿離地多高、哪一秒到哪一秒掃過去。way 為一表示從對面掃過來，負一是再掃回去。
export const SPAN = 35.4,
  WIDE = 3.1,
  NOOK = 5.05;
export const beat = { drop: 2, sweep: 3.5, reset: 8 };
export const bridges = [
  { id: 'bridge1', y: LIFT, run: 18, head: 1, bars: [{ low: 1.1, from: 2, to: 3.5, way: 1 }], nooks: [{ u: 3.6, side: 1 }, { u: -3.6, side: -1 }] },
  { id: 'bridge2', y: LIFT * 2, run: 20, head: -1, bars: [{ low: 1.1, from: 2, to: 2.8, way: 1 }, { low: 2.6, from: 2.8, to: 3.5, way: -1 }], nooks: [{ u: -5, side: 1 }, { u: 5, side: 1 }], ledge: { u: 0, half: 2.7, side: -1, out: 2.5 } },
  { id: 'bridge3', y: LIFT * 3, run: 24, head: 1, bars: [{ low: 1.1, from: 2, to: 3.5, way: 1 }], nooks: [{ u: 8, side: 1 }], gate: 0, plank: { side: -1, from: 1, to: 12.4 } },
];
export const bridgeOf = (id) => bridges.find((b) => b.id === id);
// 踏板橫在機關段的兩頭。
export const plateAt = (b) => [1, -1].map((s) => s * (b.run / 2 + 1.5));
export const PLATE = 0.75;
// 橫桿在第 t 秒的位置。head 是從哪一頭踩下去的，桿子從另一頭過來。沒在掃就傳回 null。
export function barAt(b, bar, t, head) {
  if (t < bar.from || t > bar.to) return null;
  const k = (t - bar.from) / (bar.to - bar.from),
    half = b.run / 2 + 0.6;
  return head * bar.way * (-half + 2 * half * k);
}
// 站在橋面上才掃得到，躲進壁龕或懸台就沒事。
export const swept = (v) => abs(v) < WIDE + 0.25;

// ---- 哪裡站得住 ----
// 塔裡的門開了沒有、第三座橋的鐵閘開了沒有。walk.js 靠它決定走不走得過去，規則那邊改它。
// shell 是廳心的蛋殼現在有多寬，零表示沒有。
// captain 是柯林在不在營地，camp 是營地的路石點亮了沒有。
export const state = { open: false, gate: false, shell: 0, captain: false, camp: false };
const DOOR = { half: 13, from: 56, to: 70 };
// 每一塊地方傳回離 (u, v) 最近的一點和那裡的高度。
const box = (u0, u1, v0, v1, y) => (u, v) => {
  const a = clamp(u, u0, u1),
    b = clamp(v, v0, v1);
  return { u: a, v: b, y };
};
function flight([side, j0, j1]) {
  return (u, v, y) => {
    // 同一個方向上有四圈，挑高度最接近的那一圈。
    const r = hypot(u, v) || 1e-6,
      a = atan2(u * side, v * side) - PI / 2,
      first = ((a - TAU * floor(a / TAU)) / (4 * TAU)) * COUNT;
    let best = null;
    for (let k = -1; k <= 4; k++) {
      const j = clamp(first + k * 400, j0, j1),
        h = riseAt(j);
      if (!best || abs(h - y) + abs(j - first - k * 400) * 0.6 < best.w) best = { j, h, w: abs(h - y) + abs(j - first - k * 400) * 0.6 };
    }
    const s = stairAt(side, best.j, clamp(r, RADIUS - HALF, RADIUS + HALF));
    return { u: s.u, v: s.v, y: best.h, j: best.j };
  };
}
// 圓盤：塔底的石地。
const disc = (r, y) => (u, v) => {
  const d = hypot(u, v),
    k = d > r ? r / d : 1;
  return { u: u * k, v: v * k, y };
};
// 塔底：剛起步的樓梯底下鑽不過去，往裡或往外讓。
function hallway(u, v) {
  const o = disc(56.6, 0)(u, v),
    r = hypot(o.u, o.v);
  if (r < RADIUS - HALF - 0.9 || r > RADIUS + HALF + 0.9) return o;
  for (const side of [1, -1]) {
    const a = atan2(o.u * side, o.v * side) - PI / 2,
      j = ((a - TAU * floor(a / TAU)) / (4 * TAU)) * COUNT;
    if (j < 1.5 || j > 15) continue;
    const to = r < RADIUS ? RADIUS - HALF - 0.9 : RADIUS + HALF + 0.9;
    return { u: (o.u / r) * to, v: (o.v / r) * to, y: 0 };
  }
  return o;
}
// 前庭是半個橢圓的石台，正中有石階通到水面。
function court(u, v) {
  const k = hypot(u / (apron.radius - 0.7), (v - apron.center) / (apron.depth - 0.7));
  let p = k > 1 ? { u: u / k, v: apron.center + (v - apron.center) / k } : { u, v };
  const r = hypot(p.u, p.v),
    out = 69.4;
  // 塔壁在前庭裡面，外牆擋著。
  if (r < out && !(abs(p.u) < DOOR.half && p.v > 0)) p = { u: (p.u * out) / r, v: (p.v * out) / r };
  return { ...p, y: 0 };
}
export const jetty = { half: apron.stair - 0.5, from: 81, drop: 0.444, to: 86.2 };
function quayside(u, v) {
  const b = clamp(v, jetty.from - 1, jetty.to);
  return { u: clamp(u, -jetty.half, jetty.half), v: b, y: -max(0, b - jetty.from) * jetty.drop };
}
// 營地：一百七十五公尺高的壁龕，從樓梯平台往外凹進塔壁。
const niche = stairAt(1, 855, 51),
  NICHE = { turn: atan2(niche.u, niche.v), half: 12.4, from: 44, to: 56.4 };
function camping(u, v) {
  const c = cos(NICHE.turn),
    s = sin(NICHE.turn),
    x = clamp(u * c - v * s, -NICHE.half, NICHE.half),
    r = clamp(u * s + v * c, NICHE.from, NICHE.to);
  return { u: x * c + r * s, v: -x * s + r * c, y: 175 };
}
const campAt = (x, r, more) => {
  const c = cos(NICHE.turn),
    s = sin(NICHE.turn);
  return put({ ...more, u: x * c + r * s, v: -x * s + r * c, y: 175 });
};
// 塔頂的天坑。radius 是走得到的範圍。
export const HALL = { radius: WALK, y: TOP };
// 大門外的平台：樓梯盡頭往外接到南面的塔壁，門就開在壁上。
export const landing = { from: 35.6, to: 54.6, half: 4.2 };
let kept = null,
  mark = -1;
function regions() {
  // 門和鐵閘沒有變動時沿用同一份。
  const now = +state.open + 2 * +state.gate;
  if (mark === now) return kept;
  mark = now;
  const list = (kept = [court, quayside, hallway, camping, box(-landing.half, landing.half, landing.from, landing.to, GATE), ...runs.map(flight)]);
  if (state.open) list.push(box(-DOOR.half, DOOR.half, DOOR.from - 2, DOOR.to, 0));
  for (const b of bridges) {
    if (b.gate !== undefined && !state.gate) list.push(box(-SPAN, b.gate - 0.75, -WIDE, WIDE, b.y), box(b.gate + 0.75, SPAN, -WIDE, WIDE, b.y));
    else list.push(box(-SPAN, SPAN, -WIDE, WIDE, b.y));
    for (const o of b.nooks) list.push(box(o.u - 1.05, o.u + 1.05, ...(o.side > 0 ? [2, NOOK] : [-NOOK, -2]), b.y));
    const { ledge: l, plank: k } = b;
    if (l) list.push(box(l.u - l.half, l.u + l.half, ...(l.side > 0 ? [2, WIDE + l.out] : [-WIDE - l.out, -2]), b.y));
    if (k) list.push(box(k.from, k.to, ...(k.side > 0 ? [WIDE + 0.9, NOOK] : [-NOOK, -WIDE - 0.9]), b.y), box(k.to - 2, k.to, ...(k.side > 0 ? [2, NOOK] : [-NOOK, -2]), b.y));
  }
  return list;
}
// 營地裡的人和東西各佔一塊地方，撞上去就往旁邊讓。
function aside(o) {
  for (const [q, r] of [[camp.stone, 1], [camp.chest, 0.85], [camp.fire, 0.75], [camp.wren, 0.66], [camp.tank, 0.66], ...(state.captain ? [[camp.corin, 0.66]] : [])]) {
    const du = o.u - q.u,
      dv = o.v - q.v,
      d = hypot(du, dv);
    if (d < r) ((o.u = q.u + (d > 0.01 ? du / d : 1) * r), (o.v = q.v + (d > 0.01 ? dv / d : 0) * r));
  }
  // 桌子、帳篷和木箱是方的，從最近的一邊讓出去。x 沿著壁龕，r 往外。
  const c = cos(NICHE.turn),
    s = sin(NICHE.turn),
    x = o.u * c - o.v * s,
    r = o.u * s + o.v * c;
  for (const [cx, cr, hx, hr] of [[5.6, 48.6, 1.45, 0.9], [-9.4, 54.2, 2.4, 2.1], [8.8, 54.2, 2.4, 2.1], [-12, 49.2, 0.95, 1.5], [11.8, 49.8, 0.95, 1.5]]) {
    const dx = hx - abs(x - cx),
      dr = hr - abs(r - cr);
    if (dx <= 0 || dr <= 0) continue;
    const nx = dx < dr ? cx + Math.sign(x - cx || 1) * hx : x,
      nr = dx < dr ? r : cr + Math.sign(r - cr || -1) * hr;
    return void Object.assign(o, { u: nx * c + nr * s, v: -nx * s + nr * c });
  }
}
// 離 p 最近、站得住的一點。p.y 是現在的高度，差太多的樓層不算。塔門沒開以前，裡面和外面不相通。
const RISE = 1.1,
  BOWL = WALK + 4;
export function tread(p, reach = 1.4) {
  const [u, v] = inward(p),
    y = p.y ?? 0;
  if (y > TOP - 3 && hypot(u, v) < BOWL) {
    const o = clear(u, v, 0.34, y - TOP),
      r = hypot(o.u, o.v);
    if (r < state.shell) Object.assign(o, r > 0.01 ? { u: (o.u / r) * state.shell, v: (o.v / r) * state.shell } : { u: 0, v: state.shell });
    return { ...o, y: TOP + heightAt(o.u, o.v, y - TOP), far: hypot(o.u - u, o.v - v) };
  }
  let best = null;
  for (const at of regions()) {
    const o = at(u, v, y),
      gap = abs(o.y - y);
    if (gap > RISE) continue;
    const far = hypot(o.u - u, o.v - v);
    // 重疊的地方取高度最接近的。
    const w = far + gap * 0.05;
    if (far <= reach && (!best || w < best.w)) best = { ...o, far, w };
  }
  if (best && best.y === 175) aside(best);
  return best;
}
// 塔和前庭佔的範圍。
export function inKeep(p) {
  const [u, v] = inward(p);
  if (hypot(u, v) < 69.4) return true;
  return v > 0 && (hypot(u / apron.radius, (v - apron.center) / apron.depth) < 1 || (abs(u) < apron.stair && v < jetty.to && v > apron.center));
}
// 塔門開了以後，從水面到石階這一條走得進去，其餘仍由外圍擋著。
export function lane(p) {
  if (!state.open) return false;
  if (inKeep(p)) return true;
  const [u, v] = inward(p);
  return abs(u) < apron.stair + 0.6 && v > 60 && v < 112;
}
export const indoors = (p) => hypot(...inward(p)) < 62;
// 塔裡一層疊一層，高度差太多的不算在旁邊。沒標高度的東西就在地面上，山上也一樣。
export const apart = (o, at) => state.room && (at.y ?? 0) > 20 ? (Math.abs((o.y ?? 0) - at.y) < 2.5 ? hypot(o.x - at.x, o.z - at.z) : Infinity) : (o.y === undefined && !indoors(at)) || ((o.y ?? 0) < 20 && (at.y ?? 0) < 20) || Math.abs((o.y ?? 0) - (at.y ?? 0)) < 2.5 ? hypot(o.x - at.x, o.z - at.z) : Infinity;
export const inHall = (p) => p.y > TOP - 3 && hypot(...inward(p)) < BOWL;
// 走到哪一層：塔底、哪座橋、營地，或樓梯上。
export function storey(p) {
  if (!indoors(p)) return 'court';
  if (inHall(p)) return 'hall';
  const [u, v] = inward(p),
    b = bridges.find((o) => abs(p.y - o.y) < 2 && abs(u) < SPAN && abs(v) < NOOK + 1);
  if (b) return b.id;
  if (inCamp(p)) return 'camp';
  return p.y < 1 ? 'base' : 'stair';
}
export function inCamp(p) {
  if (abs((p.y ?? 0) - 175) > 1.5) return false;
  const [u, v] = inward(p);
  return u * sin(NICHE.turn) + v * cos(NICHE.turn) > 40 && abs(u * cos(NICHE.turn) - v * sin(NICHE.turn)) < NICHE.half + 1;
}

// ---- 地標 ----
export const door = { id: 'door', ...spireAt(0, 57) };
export const gateway = put({ id: 'hallgate', u: 0, v: 54.8, y: GATE });
// 推門、爬完牆裡的石階以後站的地方：坑沿的南面，面向坑心。
export const threshold = { ...spireAt(0, 40.4, TOP), look: facing(PI) + PI };
export const doorstep = { ...spireAt(0, 50, GATE), look: facing(0) + PI };
export const foot = { ...spireAt(6, 50, 0), look: facing(PI) + PI };
export const niches = NICHE;
export const camp = {
  center: campAt(0, 50, { id: 'camp' }),
  stone: campAt(-7.6, 53.4, { id: 'waystone' }),
  chest: campAt(3.6, 54.6, { id: 'aidbox' }),
  fire: campAt(0, 50.4, { id: 'campfire' }),
  corin: campAt(3.2, 48.4, { id: 'corin' }),
  wren: campAt(6.2, 51.6, { id: 'wren' }),
  tank: campAt(-3.4, 52.4, { id: 'barton' }),
  spot: { ...campAt(0, 46.6, {}), look: facing(NICHE.turn) + PI },
};
// 塔底的路石，和營地的路石互通。
export const waystone = put({ id: 'waystone-foot', u: 11, v: 44, y: 0 });
// 第三座橋的兩塊共振踏板，和獨自一人時用的手搖絞盤。
export const twins = [1.9, -1.9].map((v, i) => put({ id: 'twin' + (i + 1), u: 5.2, v, y: bridges[2].y }));
export const crank = put({ id: 'crank', u: 1.7, v: -4.5, y: bridges[2].y });
// 掛在橋下的金箱，震下來以後停在橋面上。
export const golden = put({ id: 'spire5', u: 3.4, v: 0.2, y: bridges[2].y, gift: [{ id: 'cons_f043_choke_wedge', qty: 2 }, { id: 'mat_f043_damascus_ingot', qty: 1 }] });
export const caches = [
  put({ id: 'spire1', u: -21, v: 2.3, y: bridges[0].y, gift: [{ id: 'cons_f043_potion_high', qty: 2 }] }),
  put({ id: 'spire2', u: -1.2, v: -5, y: bridges[1].y, gift: [{ id: 'mat_f043_damascus_ingot', qty: 1 }] }),
  put({ id: 'spire3', u: 1.2, v: -5, y: bridges[1].y, gift: [{ id: 'cons_f043_heal_crystal', qty: 1 }] }),
  put({ id: 'spire4', ...stairAt(-1, 1252, 44.1), gift: [{ id: 'cons_f043_potion_high', qty: 1 }, { id: 'mat_f043_ball_joint', qty: 2 }] }),
];
// 每個箱子另有柯爾。
export const purse = 3500;
// 橋頭被橫桿腰斬的骨架，看一眼就知道桿子掃多高。
export const relic = put({ id: 'relic', u: 11.9, v: -2.5, y: bridges[0].y });
// 塔內三次齊踩的誤差：多準算共振，多準只開一會兒。
export const sync = { count: [1, 2, 3], beat: 0.8, tight: 0.4, loose: 1.5, open: 4.5, hang: 12 };

// ---- 駐守的怪物 ----
const f = (n) => n / 60,
  strip = (length, width, more) => ({ length, width, ...more }),
  round = (radius, ahead = 0) => ({ radius, halfAngle: PI, ahead }),
  fan = (radius, halfAngle) => ({ radius, halfAngle });
export const wardens = {
  // 正面有塔盾，普通攻擊砍上去只剩兩成。橫桿掃得掉，彈反和背後也打得進去。
  bulwark: {
    name: ['迷宮重甲盾衛', 'Labyrinth Shieldguard'],
    model: '../../shared/models/monsters/monster_living_heavy_knight.glb',
    rig: 'bulwark',
    tall: 2.15,
    body: 0.55,
    bars: 1,
    toughness: 10.5,
    poise: 5,
    shield: 0.2,
    pace: 2.6,
    sight: 15,
    near: 2.2,
    exp: 62,
    col: [240, 320],
    drops: [{ id: 'mat_f043_ball_joint', odds: 0.35 }],
    moves: [
      { id: 'cleave', name: ['重劍直劈', 'Heavy Cleave'], clip: 'cleave', wind: 0.86, area: strip(3.4, 1.3), hits: [{ at: 0.02, dmg: 0.11 }], rest: 1.1, from: 0, to: 3.2, odds: 5 },
      { id: 'sweep', name: ['迴身橫斬', 'Turning Sweep'], clip: 'sweep', wind: 0.78, area: fan(3, 1.35), hits: [{ at: 0.04, dmg: 0.085 }], rest: 1, from: 0, to: 2.8, odds: 4 },
      { id: 'bash', name: ['舉盾衝撞', 'Shield Rush'], clip: 'bash', wind: 0.95, area: strip(6, 1.4), hits: [{ at: 0.14, dmg: 0.1, fling: true }], dash: 4.6, over: 0.34, rest: 1.25, from: 3, to: 6.4, odds: 4, armour: true, crush: true, needs: 'shield' },
    ],
  },
  bonesword: {
    name: ['迷宮骷髏劍士', 'Labyrinth Skeleton Swordsman'],
    model: '../../shared/models/monsters/monster_labyrinth_skeleton_swordsman.glb',
    rig: 'bonesword',
    tall: 1.82,
    body: 0.4,
    bars: 1,
    toughness: 6.4,
    poise: 3,
    pace: 3.9,
    sight: 15,
    near: 1.9,
    exp: 82,
    col: [170, 230],
    drops: [{ id: 'mat_f043_ball_joint', odds: 0.25 }],
    moves: [
      { id: 'twin', name: ['連環斬', 'Twin Cut'], clip: 'twin', wind: 0.52, area: fan(2.5, 0.95), hits: [{ at: 0, dmg: 0.045 }, { at: 0.3, dmg: 0.055 }], rest: 0.75, from: 0, to: 2.5, odds: 5 },
      { id: 'lunge', name: ['突進刺擊', 'Lunging Thrust'], clip: 'lunge', wind: 0.66, area: strip(5.2, 1), hits: [{ at: 0.1, dmg: 0.085, gives: 'bleed' }], dash: 3.4, over: 0.24, rest: 0.95, from: 2.2, to: 5.4, odds: 4 },
    ],
  },
  // 平時在橋邊盤旋，砍不到。撲下來以後要在地上喘一會兒才飛得回去。
  gargoyle: {
    name: ['古代石像鬼', 'Ancient Gargoyle'],
    model: '../../shared/models/monsters/monster_ancient_gargoyle.glb',
    rig: 'gargoyle',
    tall: 1.95,
    body: 0.55,
    bars: 1,
    toughness: 8.6,
    poise: 4,
    wings: { high: 4.6, orbit: 6.4, rest: 2.4, every: 3.2 },
    pace: 3.4,
    sight: 18,
    near: 2.1,
    exp: 66,
    col: [240, 330],
    drops: [{ id: 'mat_f043_ball_joint', odds: 0.3 }],
    moves: [
      { id: 'dive', name: ['俯衝撲擊', 'Diving Pounce'], clip: 'dive', wind: 0.95, area: round(1.9), prey: true, hits: [{ at: 0.3, dmg: 0.12, fling: true }], over: 0.3, rest: 0.6, from: 0, to: 30, odds: 0 },
      { id: 'rake', name: ['石爪撕抓', 'Stone Rake'], clip: 'rake', wind: 0.56, area: fan(2.4, 0.9), hits: [{ at: 0, dmg: 0.05 }, { at: 0.24, dmg: 0.055 }], rest: 0.85, from: 0, to: 2.4, odds: 5 },
    ],
  },
};
// 橫桿打到牠們的下場。hurt 是血量上限的比例。
export const lash = { hero: 0.26, bulwark: 0.16, bonesword: 0.5, gargoyle: 0.4, hold: 2.6, fall: 4 };
const post = (id, kind, level, b, u, v) => ({ id, kind, level, ...spireAt(u, v, bridges[b].y), deck: bridges[b].id, look: facing((bridges[b].head * PI) / 2), zone: bridges[b].id, once: true });
export const garrison = [
  post('guard1', 'bulwark', 61, 0, 2, 1.2),
  post('guard2', 'bulwark', 61, 0, -4.5, -1.3),
  post('guard3', 'bulwark', 62, 0, -12, 0.6),
  post('bones1', 'bonesword', 61, 0, -1.4, -1.6),
  post('bones2', 'bonesword', 61, 0, -8, 1.7),
  post('guard4', 'bulwark', 62, 1, 3, -0.8),
  post('guard5', 'bulwark', 62, 1, 9.6, 1),
  post('wing1', 'gargoyle', 62, 1, -2, 1.4),
  post('wing2', 'gargoyle', 63, 1, 7, -1.4),
  post('guard6', 'bulwark', 64, 2, 2.6, 1.35),
  post('guard7', 'bulwark', 64, 2, 2.6, -1.35),
  post('wing3', 'gargoyle', 64, 2, 7, 1.6),
  post('wing4', 'gargoyle', 64, 2, 6, -1.8),
];
// 牠們守在機關那一段，走不到樓梯上。盤旋的石像鬼會飛出橋邊。
export function hold(q) {
  const b = bridgeOf(q.deck),
    [u, v] = inward(q),
    out = q.up ? 9 : WIDE - 0.35,
    lim = b.run / 2 + 6,
    // 鐵閘沒開以前，兩邊的怪物過不去。
    wall = b.gate !== undefined && !state.gate && !q.up ? b.gate + 1 : -lim,
    a = clamp(u, wall, lim),
    c = clamp(v, -out, out);
  if (a !== u || c !== v) Object.assign(q, spireAt(a, c, q.y));
}
// 同一座橋上才打得到。
export function onDeck(q, p) {
  if (!q.deck) return !p.y || p.y < 40 || !indoors(p);
  if (q.deck === 'hall') return inHall(p);
  const b = bridgeOf(q.deck),
    [u, v] = inward(p);
  return abs((p.y ?? 0) - b.y) < 2.5 && abs(u) < b.run / 2 + 9 && abs(v) < NOOK + 1.5;
}
// 塔裡的物品，經濟和背包用的名字。
export const wedgeGift = { base: 5, bonus: 10 };

// ---- 指路 ----
// 離 at 最近的那一級樓梯。
function rung(u, v, y) {
  let best = null;
  for (const [side, from, to] of runs)
    for (let j = from; j <= to; j += 4) {
      const s = stairAt(side, j),
        d = hypot(s.u - u, s.v - v) + 3 * abs(s.y - y);
      if (!best || d < best.d) best = { side, j, d, from, to };
    }
  return best;
}
const PACE = TAU * RADIUS / LIFT;
// 要去塔裡的 goal，下一步往哪裡走。left 是大概還要走幾公尺。
export function wayTo(at, goal) {
  const [u, v] = inward(at),
    y = at.y ?? 0,
    rise = (goal.y ?? 0) - y,
    left = hypot(goal.x - at.x, goal.z - at.z) + abs(rise) * PACE,
    to = (a, b, h) => ({ ...spireAt(a, b, h), left });
  if (abs(rise) < 2.5) return { x: goal.x, y: goal.y ?? 0, z: goal.z };
  const up = rise > 0,
    b = bridges.find((o) => abs(y - o.y) < 1.5 && abs(u) < SPAN - 1 && abs(v) < NOOK + 1);
  // 橋上：往上走要到另一頭，往下走要回到上橋的那一頭。
  if (b) return to((up ? -1 : 1) * b.head * (SPAN + 2), 0, b.y);
  if (y < 1 && up && hypot(u, v) > 60) return to(0, 50, 0);
  // 塔底要從第一級前面上去，從旁邊跨不上來。
  if (y < 0.5 && up && (abs(hypot(u, v) - RADIUS) > 1.6 || v > 2 || v < -2.5)) return to(RADIUS, 1.4, 0);
  const s = rung(u, v, y);
  if (up ? s.j > s.to - 14 : s.j < s.from + 14) {
    const o = bridges.find((k) => abs(k.y - riseAt(s.j)) < 3);
    if (o) return to((up ? 1 : -1) * o.head * (SPAN - 6), 0, o.y);
    return to(...(up ? [0, landing.to - 4, GATE] : [0, 50, 0]));
  }
  const n = stairAt(s.side, clamp(s.j + (up ? 14 : -14), s.from, s.to));
  return to(n.u, n.v, n.y);
}
// 站到多高算過了第幾座橋。樓梯在橋頭斷開，到得了上面就表示走過去了。
export const passed = (y) => bridges.filter((b) => y > b.y + 1.8).length;
// 轉移門、塔底和營地的路石。座標多算高度，上下兩顆才分得開。
export const stops = [
  { id: 'plaza', name: ['五梭城轉移門', 'Teleport Gate, City of Five Shuttles'], x: 0, y: 0, z: 0, spot: { x: 0, y: 0, z: 11.51, look: 0 } },
  { id: 'base', name: ['孤塔底層', 'Foot of the Lone Tower'], x: waystone.x, y: 0, z: waystone.z, spot: { ...foot, y: 0 } },
  { id: 'camp', name: ['一百七十五公尺前線營地', 'Forward Camp, 175 m'], x: camp.stone.x, y: 175, z: camp.stone.z, spot: camp.spot },
];
export const charted = ({ x, y = 0, z }) => [x, z + 4 * y];
