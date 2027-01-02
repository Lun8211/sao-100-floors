// 步行的規則：哪裡站得住、哪裡會撞到、鏡頭會被什麼擋住。不碰畫面，Node 可以直接測。
import { R, gate, step, span, point } from './layout.js';
import { town, volumes } from './town-plan.js';
import { plazaTrees, plazaBeds, avenueTrees } from './plaza-trees.js';
import { fields, inside } from './field-plan.js';
import { worlds, region } from './realm-plan.js';
import { people, things } from './story.js';
import { shedSolids } from './shed-plan.js';
import { solidAt } from './crater-plan.js';
import { TOP, foot, spireAt, inHall, inKeep, inward, lane, state as spire, tread } from './spire-plan.js';
import { LOFT, PILLAR, glance, hollows, pillars, rest as restIn, rooms, stroll as strollIn, within as roomAt } from './rooms-plan.js';
import { tiles, under } from './roof-plan.js';
import { ARBOR, BASIN } from './bower-plan.js';
import { hullCross, hullGap } from './footprint.js';
import { lavaGap } from './lava-plan.js';
import { LEVEL, deckAt, inSea, keep, solids as tideSolids } from './tide-plan.js';

const { sin, cos, abs, min, max, hypot, floor, round, sign, PI } = Math;
export const BODY = 0.34;
export const PACE = { walk: 1.7, run: 4.6, sprint: 8.6 };
// 一步能跨多高、山坡能爬多陡。
const RISE = 0.3;
export const STEEP = 1.15;
const across = (p, i) => p.x * cos(i * step) + p.z * sin(i * step),
  outward = (p, i) => p.x * sin(i * step) - p.z * cos(i * step);

// 所在的地區。鏡堤的海面也算一區，下得去，能不能站住由 tide-plan.js 決定。層緣以外傳回 null。
export function zoneOf(p) {
  if (hypot(p.x, p.z) > R - 4) return null;
  const turn = (Math.atan2(p.x, -p.z) / step + 5) % 5,
    i = round(turn) % 5;
  if (outward(p, i) < gate) return 'city';
  if (inSea(p)) return worlds[1];
  if (region(i, across(p, i), outward(p, i))) return worlds[i];
  return fields[floor(turn) % 5];
}

// 往花海和四境走四座旱門，往鏡堤只有水門。人和目標隔著城牆時，先走到總路程最短的那座城門。
const [water, ...exits] = [1, 0, 2, 3, 4].map((i) => point(i * step, gate + 4)).map(([x, , z]) => ({ x, z }));
export function lead(at, goal) {
  const within = (p) => zoneOf(p) === 'city',
    far = (a, b) => hypot(a.x - b.x, a.z - b.z);
  const wet = [at, goal].map((p) => zoneOf(p) === worlds[1]);
  if (within(at) === within(goal) && wet[0] === wet[1]) return goal;
  // 岸上的花海和海面不相通，要先回城再出水門。
  const by = (wet[0] || (wet[1] && within(at))) ? water : exits.reduce((a, b) => (far(at, a) + far(a, goal) <= far(at, b) + far(b, goal) ? a : b));
  // 門口到了就指向真正的目標。
  return far(at, by) < 9 ? goal : by;
}

// 城裡的路面。傳送門的三級台階走得上去，台面到 4.51 公尺為止。
export function pavementAt(x, z) {
  const d = hypot(x, z);
  if (d < 5.4) return d < 4.51 ? 0.642 : d < 4.78 ? 0.437 : d < 5.09 ? 0.32 : 0.203;
  if (abs(x) <= 21.5 && abs(z) <= 21.5) return 0.092;
  return d <= 130 ? 0.07 : 0.05;
}

// ---- 障礙 ----
// 方塊以中心、半寬、半深和轉角表示，與場景的 rotation.y 同向。base 以上、top 以下是實心。
const slab = (x, z, angle, hw, hd, top, base = 0) => ({ x, z, c: cos(angle), s: sin(angle), hw, hd, top, base, reach: hypot(hw, hd) });
const disc = (x, z, r, top = 0) => ({ x, z, r, top, base: 0, reach: r });
// 群組局部座標裡的一塊：u、v 為中心。
function inset([a, x, z], u, v, hw, hd, top, base = 0) {
  return slab(x + u * cos(a) + v * sin(a), z - u * sin(a) + v * cos(a), a, hw, hd, top, base);
}

// 廣場北側的樓房與拱廊，數字與 plaza.js 的 workshops() 相同。改動那邊時這裡要一起改。
function plazaHalls() {
  const list = [],
    home = [0, 0, 0],
    // 樓房向後深十公尺，門前的花盆和木桶再往前佔一公尺多。
    hall = (g, x, z, w, h) => list.push(inset(g, x, z - 4.2, w / 2 + 0.2, 5.9, h)),
    arcade = (g, w) => list.push(inset(g, 0, -1.6, w * 0.41 + 0.35, 2.3, 5.8));
  hall([0.68, -16.85, -31.84], 0, 0, 23, 11.45);
  hall([-0.52, 13.7, -39.4], 0, 0, 12.16, 11.96);
  arcade([0.86, -17.08, -10.8], 13.5);
  arcade([-0.81, 18.35, -10.72], 13.6);
  arcade([-0.68, 11.68, -26.54], 9.52);
  for (const [x, w, h] of [[0, 21, 10.7], [-20, 18.7, 9.54], [-39, 18.7, 11.32]]) hall([-2.025, 24.7, -27], x, 0, w, h);
  for (let j = 0; j < 3; j++) hall([1.093, 26.54, -51], j * 14.6, 0, 14.3, 9.76 + (j % 2) * 2.9);
  for (const s of [-1, 1]) {
    hall(home, s * 14, -59, 14, 12.6);
    hall(home, s * 13.7, -80, 15, 12.9);
    const side = [-s * 1.43, s * 9.25, -46.31],
      row = [-s * 1.492, 6.7 * s, -93];
    hall(side, 0, 0, 17, 8.84);
    hall(side, -s * 17, 0, 16.5, 11.6);
    hall(row, 0, 0, 19, 9.72);
    hall(row, -s * 18.35, 0, 17.34, 11.3);
    hall(row, -s * 30.24, 0.83, 6.48, 8.7);
    for (let i = 0; i < 5; i++) {
      const g = [-s * (1.17 + 0.24 * cos(i)), s * (8.2 - 0.811 * i + 0.39 * sin(4 * i)), -56 - 14.19 * i];
      for (let k = -1; k <= 1; k++) list.push(inset(g, k * 3.81, 0.12, 0.4, 0.4, 4.2));
    }
    // 望塔街口的轉角店和蜜餅、布料攤。
    const a = -step,
      local = (x, z) => [x * cos(a) + z * sin(a), -x * sin(a) + z * cos(a)];
    const corner = [a - (s * PI) / 2, ...local(s * (s < 0 ? 8.29 : 8.48), -125.3)];
    hall(corner, 0, 0, 8.88, 8.3);
    hall([a - (s * PI) / 2, ...local(24 * s, 0)], -s * 134.51, 0.37, 8.84, 15);
    list.push(slab(...local(s * 4.1, -121.35), a, 2.1, 1.1, 3.4));
  }
  return list;
}
// 朝街敞開的店：後牆、兩側、天花板、門前的柱子和店裡的東西。
function shopfloor(q, g) {
  const { room, high } = hollows.get(q.id),
    r = rooms[room],
    far = q.width / 2 + 0.1,
    wall = r.w / 2,
    face = q.depth / 2,
    back = face - r.d,
    list = [inset(g, 0, (back - face - 0.3) / 2, far, (back + face + 0.3) / 2, q.h), inset(g, 0, face - r.d / 2, wall, r.d / 2, q.h, high)];
  for (const s of [-1, 1]) {
    list.push(inset(g, (s * (wall + far)) / 2, face - r.d / 2 + 0.15, (far - wall) / 2, r.d / 2 + 0.15, q.h));
    // 兩頭的開間還是原來的店面和貨台。
    list.push(inset(g, (s * (6.1 + far)) / 2, 10.9, (far - 6.1) / 2, 1.9, 4.6));
  }
  for (const u of pillars(q)) list.push(inset(g, u, face - 0.1, PILLAR, 0.3, high));
  for (const o of r.solids) list.push(inset([r.a, r.base.x, r.base.z], o.u, o.v, o.hw, o.hd, o.top));
  return list;
}
// 街坊的樓房。二樓挑出的部分底下走得過去。
function houses(q) {
  const g = [q.angle, q.east, q.south],
    back = q.depth / 2 + 0.75;
  if (hollows.has(q.id)) return shopfloor(q, g);
  // 臨街店鋪的貨台和雨棚伸到街邊。
  if (q.type === 0)
    return [inset(g, 0, 0, q.width / 2 + 0.1, q.depth / 2 + 0.3, q.h), inset(g, 0, 10.9, q.width / 2 + 0.1, 1.9, 4.6)];
  const parts = volumes(q),
    split = [3, 4, 6].includes(q.model),
    list = [];
  parts.forEach((v, k) => {
    // 窗台、門階和雨遮離牆不到一公尺。
    const front = v.front + 0.75;
    list.push(inset(g, v.x, (front - back) / 2, v.width / 2 + 0.2, (front + back) / 2, v.top, v.base));
    // 門前有一個開間擺著工作台、柴堆或曬架，算法和 town-mesh.js 的 panelRow() 相同。
    if (v.base || k !== +split) return;
    const n = max(1, min(q.bays, floor(v.width / 3.83))),
      bay = v.width / n,
      door = k ? -1 : min(n - 1, floor(((q.door + 0.5) * n) / q.bays)),
      kit = door < n * 0.5 ? n - 1 : 0,
      fit = min(1, (bay - 0.64) / 5.06);
    if (kit !== door) list.push(inset(g, v.x + (kit + 0.5 - n / 2) * bay, v.front + 0.16 + 1.35 * fit, 2.1 * fit, 0.16 + 1.35 * fit, 3.2 * fit));
  });
  // 騎樓底下走得進去，只有柱子擋路。
  if (q.model < 2) for (let k = 0; k <= q.bays; k++) list.push(inset(g, (k / q.bays - 0.5) * (q.width - 0.58), q.depth / 2 - 0.29, 0.4, 0.4, 4.7));
  return list;
}
// 街景擺設的佔地。樹冠和街旗都在頭頂，只算樹池和燈柱。
const kinds = {
  bed: (p) => disc(p.x, p.z, 1.34 * p.size),
  bench: (p) => slab(p.x, p.z, p.yaw, 1, 0.45, 1),
  lamp: (p) => disc(p.x, p.z, 0.4),
  cafe: (p) => disc(p.x, p.z, 1.25),
  trade: (p) => disc(p.x, p.z, 1.35),
  tub: (p) => slab(p.x, p.z, p.yaw, 0.5, 1.65, 1),
  median: (p) => slab(p.x, p.z, p.yaw, 1.8, 5.1, 1),
  landmark: (p) => disc(p.x, p.z, 5.65, 4),
  basin: (p) => disc(p.x, p.z, BASIN + 0.3, 1.3),
};
export function furnitureSolids(furniture) {
  const list = [];
  for (const p of furniture) {
    const make = kinds[p.kind.replace(/\d$/, '')];
    if (make) list.push(make(p));
    // 花廊只有柱子擋路，中間走得過去。
    if (p.kind === 'arbor')
      for (const u of [-1, 1])
        for (let k = 0; k < 4; k++) list.push(inset([p.yaw, p.x, p.z], (u * ARBOR.wide) / 2, (k / 3 - 0.5) * (ARBOR.long - 0.6), 0.25, 0.25, 3.4));
    if (p.kind === 'festoon')
      for (const s of [-15.4, 15.4]) list.push(disc(p.x + s * cos(p.yaw), p.z - s * sin(p.yaw), 0.3));
  }
  return list;
}
export function townSolids(furniture = []) {
  // 傳送門的兩根柱腳，中間走得過去。
  const list = [disc(-1.4, 0, 0.5), disc(1.4, 0, 0.5), ...plazaHalls()];
  // 城裡的人、望遠鏡和工作桌。
  for (const p of people) if (!p.y) list.push(Object.assign(disc(p.x, p.z, 0.36), { who: p.id }));
  list.push(...shedSolids());
  list.push(...tideSolids());
  for (const p of things) list.push(p.r ? disc(p.x, p.z, p.r) : slab(p.x, p.z, p.yaw, p.hw, p.hd, 1));
  for (const q of town) {
    if (q.type !== 4) list.push(...houses(q));
    else if (q.id[0] === 'T') {
      list.push(disc(q.east, q.south, 1.1), inset([q.angle, q.east, q.south], 0, -3.47, 2.75, 0.5, 1));
      if (q.bed === 1) for (const s of [-1, 1]) list.push(inset([q.angle, q.east, q.south], s * 2.82, 0, 0.4, 1.8, 0.7));
    }
  }
  list.push(...furnitureSolids(furniture));
  for (const [x, z] of avenueTrees) {
    const [e, , s] = point(step, -z, x);
    list.push(disc(e, s, 0.55));
  }
  for (const [x, z] of plazaTrees) list.push(disc(x, z, 0.75));
  for (const [x, z] of plazaBeds) list.push(disc(x, z, 1.75));
  for (let i = 0; i < 5; i++) {
    const g = [-i * step, 0, 0];
    for (const s of [-1, 1]) {
      // 城牆與城門兩側的塔樓。塔樓之間四十四公尺寬是通道。
      list.push(inset(g, (s * (span + 36)) / 2, -gate, (span - 36) / 2 + 3, 6, 18), inset(g, s * 30, 4 - gate, 8.5, 10, 40));
      for (let j = 0; j < 6; j++) list.push(inset(g, s * 25, 30 + j * 3 - gate, 1.6, 1.1, 2));
    }
    if (i === 1 || i === 2)
      for (let j = 0; j < 4; j++) list.push(inset(g, i === 2 ? 21 : -21, 25 + j * 4 - gate, 1.6, i === 1 ? 0.9 : 0.4, 3));
  }
  return list;
}
// ---- 場地 ----
const CELL = 24;
// footing(zone, p) 傳回山地和花海的高度。
export function createGround({ footing, solids = [] }) {
  const cells = new Map(),
    key = (u, v) => u * 4096 + v;
  function add(list) {
    for (const o of list) {
      const a = o.reach + 0.5;
      for (let u = floor((o.x - a) / CELL); u <= floor((o.x + a) / CELL); u++)
        for (let v = floor((o.z - a) / CELL); v <= floor((o.z + a) / CELL); v++) {
          const k = key(u, v);
          if (!cells.has(k)) cells.set(k, []);
          cells.get(k).push(o);
        }
    }
  }
  add(solids);
  // 人換了地方，原來那裡就走得過去。
  function shift(who, p) {
    let own = null;
    for (const list of cells.values()) for (let i = list.length - 1; i >= 0; i--) if (list[i].who === who) own = list.splice(i, 1)[0];
    if (own) add([{ ...own, x: p.x, z: p.z }]);
  }
  const none = [];
  // 砍得碎的石堆會變，不進格子，每次去問。
  let loose = null;
  // 塔裡一層疊一層，沒說高度的就照主角站的那一層算。
  let level = 0;
  const stand = (y) => (level = y),
    inside = (p) => spire.open && inKeep(p);
  const near = (x, z) => {
    const fixed = cells.get(key(floor(x / CELL), floor(z / CELL))) ?? none,
      piles = loose?.(x, z);
    return piles?.length ? fixed.concat(piles) : fixed;
  };
  function heightAt(p) {
    if (roomAt(p)) return LOFT;
    if (inside(p)) return tread({ x: p.x, z: p.z, y: p.y ?? level }, 0.8)?.y ?? null;
    const zone = zoneOf(p);
    if (!zone) return null;
    // 兩區的交界高度為零，剛好落在線上時查不到。
    if (zone === worlds[1]) return deckAt(p);
    return zone === 'city' ? pavementAt(p.x, p.z) : (footing(zone, p) ?? 0);
  }
  // 物體底部離腳下的地面夠高就從底下走過去。
  const overhead = (o, x, z) => o.base > 1.9 || o.gone?.() || (o.keep && x !== undefined && lane({ x, z }));
  // 離障礙表面多遠，負數表示已經在裡面。n 為往外推的方向。
  function gap(o, x, z, n) {
    const dx = x - o.x,
      dz = z - o.z;
    if (o.hull) return hypot(dx, dz) > o.reach + 2 ? hypot(dx, dz) - o.reach : hullGap(o.hull, x, z, n);
    if (o.r !== undefined) {
      const d = hypot(dx, dz) || 1e-6;
      n.x = dx / d;
      n.z = dz / d;
      return d - o.r;
    }
    const u = dx * o.c - dz * o.s,
      v = dx * o.s + dz * o.c,
      a = abs(u) - o.hw,
      b = abs(v) - o.hd;
    let nu = 0,
      nv = 0,
      d;
    if (a > 0 && b > 0) {
      d = hypot(a, b);
      nu = (sign(u) * a) / d;
      nv = (sign(v) * b) / d;
    } else if (a > b) {
      d = a;
      nu = sign(u) || 1;
    } else {
      d = b;
      nv = sign(v) || 1;
    }
    n.x = nu * o.c + nv * o.s;
    n.z = -nu * o.s + nv * o.c;
    return d;
  }
  // 小地圖用：附近的障礙，每個只列一次。
  function within(x, z, far) {
    const found = new Set();
    for (let u = floor((x - far) / CELL); u <= floor((x + far) / CELL); u++)
      for (let v = floor((z - far) / CELL); v <= floor((z + far) / CELL); v++) for (const o of cells.get(key(u, v)) ?? none) found.add(o);
    return found;
  }
  const n = { x: 0, z: 0 };
  // 熔岩踏不進去，停在岸邊。只有火境有。
  const molten = (x, z) => outward({ x, z }, 3) > gate && zoneOf({ x, z }) === worlds[3];
  const free = (x, z, pad = BODY) => zoneOf({ x, z }) !== null && !near(x, z).some((o) => !overhead(o, x, z) && gap(o, x, z, n) < pad - 0.01) && !(molten(x, z) && lavaGap({ x, z }, n) < pad - 0.01);
  // 撞到就沿表面滑開。擠不出去時留在原地。
  function push(x, z) {
    for (let k = 0; k < 4; k++) {
      let moved = false;
      for (const o of near(x, z)) {
        if (overhead(o, x, z)) continue;
        const d = gap(o, x, z, n);
        if (d >= BODY - 1e-4) continue;
        x += n.x * (BODY - d);
        z += n.z * (BODY - d);
        moved = true;
      }
      if (molten(x, z)) {
        const d = lavaGap({ x, z }, n);
        if (d < BODY - 1e-4) {
          x += n.x * (BODY - d);
          z += n.z * (BODY - d);
          moved = true;
        }
      }
      if (!moved) return { x, z };
    }
    return free(x, z) ? { x, z } : null;
  }
  function climbs(from, to) {
    const y = heightAt(to);
    if (y === null) return null;
    const up = y - from.y,
      run = hypot(to.x - from.x, to.z - from.z);
    // 由高處往下不攔，避免站在坡底出不來。
    // 在水裡從踩得到底走到踩不到底，身子是浮著過去的。
    if (y === LEVEL && from.y < LEVEL && from.y > LEVEL - 1.6) return y;
    return up <= RISE || up <= run * STEEP ? y : null;
  }
  // 從 p 走 (dx, dz)。傳回新的位置，走不過去時為原位。
  function move(p, dx, dz) {
    const room = roomAt(p);
    if (room) return strollIn(room, p, dx, dz);
    const count = Math.ceil(hypot(dx, dz) / 0.2);
    let at = { x: p.x, y: p.y, z: p.z };
    for (let k = 0; k < count; k++) {
      const ux = dx / count,
        uz = dz / count;
      // 樓梯、橋和圓廳不靠障礙物擋人，每一步都落在最近的踏面上。
      if (spire.open && (inKeep(at) || inKeep({ x: at.x + ux, z: at.z + uz }))) {
        const goal = { x: at.x + ux, z: at.z + uz };
        if (inKeep(goal)) {
          const o = tread({ ...goal, y: at.y }, 1.4);
          if (!o) break;
          at = footAt(o);
          continue;
        }
      }
      let next = null;
      // 正面走不通時試著只走一個方向，沿著坡或海岸滑過去。
      for (const [a, b] of [[ux, uz], [ux, 0], [0, uz]]) {
        const q = push(at.x + a, at.z + b);
        if (!q || hypot(q.x - at.x, q.z - at.z) > 0.6) continue;
        const y = climbs(at, q);
        if (y === null) continue;
        next = { x: q.x, y, z: q.z };
        break;
      }
      if (!next) break;
      at = next;
    }
    return at;
  }
  const footAt = (o) => {
    const p = spireAt(o.u, o.v, o.y);
    return { x: p.x, y: p.y, z: p.z };
  };
  // 在水裡朝 way 的方向，手搆不搆得到岸。搆得到就傳回爬上去以後站的地方。
  function ledge(p, way) {
    if (zoneOf(p) !== worlds[1] || p.y > LEVEL + 0.02) return null;
    for (const d of [0.55, 0.9, 1.25, 1.6]) {
      const x = p.x + sin(way) * d,
        z = p.z + cos(way) * d,
        y = heightAt({ x, z });
      if (y !== null && y - LEVEL > RISE && y - LEVEL < 2.7 && free(x, z, BODY + 0.05)) return { x, y, z };
    }
    return null;
  }
  // 離 p 最近、站得住的地方。
  function settle(p, far = 60) {
    const room = roomAt(p);
    if (room) return (level = LOFT), restIn(room, p);
    if (inside(p)) {
      const o = tread({ x: p.x, z: p.z, y: p.y ?? 0 }, 6);
      if (o) return (level = o.y), footAt(o);
    }
    for (let r = 0; r <= far; r += r < 4 ? 0.5 : 2)
      for (let k = 0, m = max(1, round(r * 4)); k < m; k++) {
        const a = (k * 2 * PI) / m,
          x = p.x + r * sin(a),
          z = p.z + r * cos(a);
        if (free(x, z, BODY + 0.1)) return { x, y: heightAt({ x, z }), z };
      }
    return null;
  }
  // 塔裡的鏡頭：外牆、天坑的坑壁和柱林、踏面和橋面會擋住，扶手不會。
  function within2(origin, dir, far) {
    const hall = inHall({ x: origin.x, y: origin.y, z: origin.z }),
      [u0, v0] = inward(origin),
      home = hypot(u0, v0);
    for (let t = 0.2; t <= far; t += 0.2) {
      const p = { x: origin.x + dir.x * t, y: origin.y + dir.y * t, z: origin.z + dir.z * t },
        [u, v] = inward(p),
        r = hypot(u, v);
      if (hall && r < spire.shell && p.y < TOP + 6.6 && home >= spire.shell) return max(0, t - 0.2);
      if (hall && solidAt(u, v, p.y - TOP)) return max(0, t - 0.2);
      if (hall ? r > 45.6 : home < 58 && r > 55.8 && !(abs(u) < 12.4 && v > 0 && p.y < 34)) return max(0, t - 0.2);
      if (home > 64 && r < 69 && !(abs(u) < 12.4 && v > 0 && p.y < 34)) return max(0, t - 0.2);
      const y = tread({ ...p, y: p.y - 0.7 }, 0.05)?.y;
      if (y !== undefined && p.y < y + 0.25 && p.y > y - 0.8) return max(0, t - 0.2);
    }
    return Infinity;
  }
  // 鏡頭的視線。origin 往 dir 走多遠碰到牆或地面。細長的燈柱和樹幹不算。
  function cast(origin, dir, far) {
    const room = roomAt(origin);
    if (room) return glance(room, origin, dir, far);
    if (inside(origin)) return within2(origin, dir, far);
    let best = Infinity;
    const seen = new Set(),
      flat = hypot(dir.x, dir.z);
    for (let t = 0; t <= far + CELL; t += CELL / 2)
      for (const o of near(origin.x + dir.x * min(t, far), origin.z + dir.z * min(t, far))) {
        if (seen.has(o)) continue;
        seen.add(o);
        if (o.top - o.base < 2.5) continue;
        let t0 = -Infinity,
          t1 = Infinity;
        const clip = (p, d, lo, hi) => {
          if (abs(d) < 1e-9) {
            if (p < lo || p > hi) t0 = Infinity;
            return;
          }
          const a = (lo - p) / d,
            b = (hi - p) / d;
          t0 = max(t0, min(a, b));
          t1 = min(t1, max(a, b));
        };
        const dx = origin.x - o.x,
          dz = origin.z - o.z;
        clip(origin.y, dir.y, o.base, o.top);
        if (o.hull) {
          const t = hullCross(o.hull, origin.x, origin.z, dir.x, dir.z);
          if (!t) continue;
          t0 = max(t0, t[0]);
          t1 = min(t1, t[1]);
        } else if (o.r !== undefined) {
          const b = dx * dir.x + dz * dir.z,
            c = dx * dx + dz * dz - o.r * o.r,
            f = b * b - flat * flat * c;
          if (f < 0 || flat < 1e-6) continue;
          t0 = max(t0, (-b - Math.sqrt(f)) / flat ** 2);
          t1 = min(t1, (-b + Math.sqrt(f)) / flat ** 2);
        } else {
          clip(dx * o.c - dz * o.s, dir.x * o.c - dir.z * o.s, -o.hw, o.hw);
          clip(dx * o.s + dz * o.c, dir.x * o.s + dir.z * o.c, -o.hd, o.hd);
        }
        if (t0 <= t1 && t1 > 0 && t0 <= far) best = min(best, max(0, t0));
      }
    // 人在屋頂上時，瓦面和木板道也擋鏡頭，下坡才不會看到板子底下。
    if (origin.y > 9)
      for (let t = 0.2; t <= min(far, best); t += 0.2) {
        const p = { x: origin.x + dir.x * t, z: origin.z + dir.z * t },
          y = origin.y + dir.y * t,
          top = max(tiles(p) ?? 0, under(p, y + 1.4) ?? 0);
        if (top && y < top + 0.3) {
          best = min(best, max(0, t - 0.2));
          break;
        }
      }
    for (let t = 0.4; t <= far; t += 0.4) {
      const y = heightAt({ x: origin.x + dir.x * t, z: origin.z + dir.z * t });
      if (y !== null && origin.y + dir.y * t < y + 0.25) {
        best = min(best, t - 0.4);
        break;
      }
    }
    return best;
  }
  return { add, shift, piles: (f) => (loose = f), stand, heightAt, free: (x, z, pad) => (roomAt({ y: level }) ? true : inside({ x, z }) ? !!tread({ x, z, y: level }, 0.05) : free(x, z, pad)), move, settle, ledge, cast, within };
}

// ---- 起步 ----
// 開始步行時該換到哪個機位、站在哪裡。spot 為空時從該機位的鏡頭位置走起。
// 塔內和俯瞰沒有可走的地面，海面上的機位離岸太遠，都改從最近的入口出發。afar 表示離原本看的地方很遠，要告訴玩家。
function avenue(i, r) {
  const [x, y, z] = point(i * step, r, 0, 0);
  return { id: 'A0' + (i + 1), spot: { x, y, z } };
}
const pier = { ...avenue(1, gate - 14), afar: true };
const places = {
  M01: { id: 'C01' },
  M02: { id: 'C01' },
  C02: avenue(2, gate - 40),
  S02: { ...pier, afar: false },
  S06: { ...pier, afar: false },
  F02: { id: 'W01' },
  F03: { id: 'W03' },
  F04: { id: 'W04' },
  F05: { id: 'W05' },
  E01: { id: 'F09' },
};
for (const id of ['M03', 'W02', 'S03', 'S04', 'S05', 'T01', 'T02', 'T03']) places[id] = pier;
// eye 是走開過的鏡頭、指定的門牌或存檔裡的位置，就在那裡站定，朝向不變。
export function setOut(id, eye = null) {
  // 塔門開了以後，塔的機位就從塔底起步。
  if (!eye && spire.open && ['S03', 'S05', 'T01', 'T02', 'T03'].includes(id)) return { id: 'S05', spot: foot, look: foot.look };
  if (!eye) return { spot: null, ...(places[id] ?? { id }) };
  if (spire.open && inKeep(eye) && tread(eye, 3)) return { id: 'S05', spot: { x: eye.x, y: eye.y, z: eye.z }, here: true };
  const zone = zoneOf(eye),
    spot = { x: eye.x, y: 0, z: eye.z };
  if (!zone || (zone === worlds[1] && keep.some((o) => hypot(across(eye, 1) - o.x, outward(eye, 1) - o.r) < o.size + 2))) return pier;
  if (zone !== 'city') return { id: zone, spot, here: true };
  const turn = (Math.atan2(eye.x, -eye.z) / step + 5) % 5;
  return { id: hypot(eye.x, eye.z) < 126 ? 'C01' : 'A0' + ((round(turn) % 5) + 1), spot, here: true };
}
// 按住的方向換成世界座標。yaw 為鏡頭朝向，0 表示望向 -Z。
export function heading(keys, yaw) {
  const x = keys.has('d') - keys.has('a'),
    z = keys.has('s') - keys.has('w'),
    d = hypot(x, z);
  if (!d) return null;
  return { x: (x * cos(yaw) + z * sin(yaw)) / d, z: (-x * sin(yaw) + z * cos(yaw)) / d };
}
// 共用角色用 0.35 走、0.72 跑、1.15 衝刺表示速度。
export const gaitOf = (v) => (v < 0.15 ? 0 : v < 3 ? 0.2 + v * 0.07 : v < 6 ? 0.52 + (v - 3) * 0.125 : min(1.4, 0.98 + (v - 6) * 0.1));
