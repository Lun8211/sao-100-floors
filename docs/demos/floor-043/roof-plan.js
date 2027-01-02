// 屋頂的四條路線：木板道鋪在哪些屋頂、梯子靠在哪裡、鐵箱和老工匠的暗記在哪一處屋脊上。不碰畫面，Node 可以直接測。
import { index } from './town-plan.js';

const { sin, cos, abs, max, min, hypot, atan2 } = Math;
// 店鋪的本地座標：u 沿著門面，v 朝街。
const place = (q, u, v) => ({ x: q.east + u * cos(q.angle) + v * sin(q.angle), z: q.south - u * sin(q.angle) + v * cos(q.angle) });
export const locate = (q, p) => {
  const dx = p.x - q.east,
    dz = p.z - q.south;
  return [dx * cos(q.angle) - dz * sin(q.angle), dx * sin(q.angle) + dz * cos(q.angle)];
};
function lerp(nodes, t) {
  for (let k = 1; k < nodes.length; k++) {
    const [a, m] = nodes[k - 1],
      [b, n] = nodes[k];
    if (t <= b || k === nodes.length - 1) return m + (n - m) * max(0, min(1, (t - a) / (b - a)));
  }
}
const sorted = (nodes) => [...nodes].sort((a, b) => a[0] - b[0]);

// 每棟屋子一段。skin 是瓦面的高低：山牆朝街的沿 u 起伏，屋脊和街道平行的沿 v 起伏。
// line 是木板道，從這棟的一頭到另一頭 [u, 高度]。spur 是往屋脊上去的岔路 [v, 高度]。pad 是多出來的平台 [u, v, 半寬, 半深, 高度]。
const plans = [
  {
    id: 'roof-sea',
    name: ['水街屋頂', 'Tower Avenue Roofs'],
    from: 1,
    lots: [
      { lot: 'S2R29', v: 7, skin: { u: [[-9.9, 13.4], [0, 18.6], [9.9, 13.4]] }, line: [[10.1, 13.65], [0, 18.75], [-10.1, 13.65]] },
      { lot: 'S2R30', v: 7, skin: { u: [[-9.9, 13.5], [0, 19.3], [9.9, 13.5]] }, line: [[10.1, 13.75], [0, 19.45], [-10.1, 13.75]], pads: [[0, 5, 1.4, 1.35, 19.47]] },
      { lot: 'S2R31', v: 7, skin: { u: [[-9.9, 13.2], [-5.6, 16.6], [-1.5, 13.4], [4.1, 16.8], [9.9, 13.2]] }, line: [[10.1, 13.5], [4.1, 17.05], [-5.6, 16.95], [-10.1, 16.6]], pads: [[-1, 5.4, 1.3, 1.05, 17]] },
      // 水門那一側最高的屋簷，正對著先遣船下水的濕階。
      { lot: 'S2R32', v: 7, rung: 6, skin: { u: [[-9.9, 16.2], [0, 22.3], [9.9, 16.2]] }, line: [[10.1, 16.5], [0, 22.5], [-10.1, 16.5]], pads: [[0, 9.1, 1.7, 1.45, 22.52]] },
    ],
    boxes: [{ id: 'roof-sea', lot: 'S2R30', u: 0, v: 4.35 }, { id: 'roof-hide', lot: 'S2R32', u: 0.95, v: 9.9 }],
    mark: { lot: 'S2R31', u: -1, v: 4.85 },
    glass: { lot: 'S2R32', u: -1.1, v: 10.1 },
  },
  {
    id: 'roof-grove',
    name: ['木街屋頂', 'Wood Avenue Roofs'],
    from: -1,
    lots: [
      { lot: 'S3L05', v: 9.3, skin: { v: [[0, 21.6], [9.4, 16.3], [9.9, 16]] }, line: [[-10.1, 16.95], [10.1, 16.95]] },
      { lot: 'S3L06', v: 8, skin: { u: [[-9.9, 15.7], [-5.6, 19.2], [-1.5, 16], [4.1, 19.5], [9.9, 15.8]] }, line: [[-10.1, 16.1], [-5.6, 19.5], [4.1, 19.8], [10.1, 16.1]], pads: [[-1, 6.2, 1.3, 1.2, 19.65]] },
      { lot: 'S3L07', v: 8, skin: { v: [[0, 19.2], [9.4, 13.6]] }, line: [[-10.1, 15.3], [10.1, 15.3]], spur: { u: 3, nodes: [[7.4, 15.3], [0.7, 19.4]] }, pads: [[3, -0.2, 1.6, 1.2, 19.42]] },
    ],
    boxes: [{ id: 'roof-grove', lot: 'S3L07', u: 3.9, v: -0.8 }],
    mark: { lot: 'S3L06', u: -1, v: 5.5 },
  },
  {
    id: 'roof-forge',
    name: ['火街屋頂', 'Fire Avenue Roofs'],
    from: 1,
    lots: [
      // 圓拱和鋸齒天窗上不去，木板道掛在屋簷外面。
      { lot: 'S4R02', v: 10.1, wide: 0.65, skin: { v: [[0, 15], [9.3, 15], [9.31, 10.8], [9.7, 10.8]] }, line: [[10.1, 11.15], [-10.1, 11.15]] },
      { lot: 'S4R03', v: 10.1, wide: 0.65, skin: { v: [[0, 13.6], [9.3, 13.6], [9.31, 10.5], [9.7, 10.5]] }, line: [[10.1, 10.85], [-10.1, 10.85]] },
      { lot: 'S4R04', v: 9.1, skin: { u: [[-9.9, 10.6], [0, 15.1], [9.9, 10.6]] }, line: [[10.1, 10.95], [0, 15.35], [-10.1, 10.95]], pads: [[0, 7.1, 1.4, 1.35, 15.37]] },
      { lot: 'S4R05', v: 9.1, skin: { u: [[-9.9, 10.3], [-5.6, 12.8], [-1.5, 10.5], [4.1, 12.9], [9.9, 10.3]] }, line: [[10.1, 10.75], [4.1, 13.25], [-5.6, 13.15], [-10.1, 10.75]], pads: [[-1, 7.4, 1.3, 1.1, 13.2]] },
    ],
    boxes: [{ id: 'roof-forge', lot: 'S4R04', u: 0, v: 6.45 }],
    mark: { lot: 'S4R05', u: -1, v: 6.8 },
  },
  {
    id: 'roof-plaza',
    name: ['廣場拱廊', 'Plaza Arcades'],
    from: -1,
    lots: [
      { lot: 'A35', v: 3.2, reach: 7.2, skin: { u: [[-6.4, 9.9], [0, 14], [6.4, 9.9]] }, line: [[-7.2, 10.1], [0, 14.3], [3.2, 12.6], [7.2, 12.2]], pads: [[0, 1.3, 1.3, 1.3, 14.32]] },
      { lot: 'A36', v: 4.4, reach: 7.2, skin: { v: [[0, 14], [5, 10.7]] }, line: [[-7.2, 11.9], [7.2, 11.9]] },
      { lot: 'A37', v: 4.4, reach: 7.2, skin: { v: [[0, 13], [5, 9.9]] }, line: [[-7.2, 11.25], [7.2, 11.25]] },
      { lot: 'A38', v: 4.4, reach: 7.2, skin: { v: [[0, 12.9], [5, 11]] }, line: [[-7.2, 11.85], [7.2, 11.85]], spur: { u: 1, nodes: [[3.8, 11.85], [0.6, 13.2]] }, pads: [[1, -0.4, 1.6, 1.2, 13.22]] },
    ],
    boxes: [{ id: 'roof-plaza', lot: 'A38', u: 1.9, v: -1 }],
    mark: { lot: 'A35', u: 0, v: 0.6 },
  },
];

const WIDE = 0.75;
export const decks = [];
// 一塊斜的或平的板道：沿 axis 從 a 到 b，高度從 y0 到 y1，cross 是另一軸的中心和半寬。
function lay(route, q, axis, a, b, y0, y1, mid, half) {
  if (a > b) [a, b, y0, y1] = [b, a, y1, y0];
  const [u, v] = axis === 'u' ? [(a + b) / 2, mid] : [mid, (a + b) / 2],
    o = { route: route.id, q, axis, a, b, y0, y1, mid, half, ...place(q, u, v), reach: hypot((b - a) / 2, half) };
  decks.push(o);
  return o;
}
// 梯子：站在地上的位置、上去以後踩的位置，和面向牆的方向。
function ladder(route, l, end) {
  const q = l.q,
    [u, y] = l.line.at(end === 'start' ? 0 : -1),
    s = Math.sign(u),
    // 水門邊的木箱堆在巷口，梯子往裡挪一公尺。
    v = l.rung ?? l.v,
    toe = place(q, u + s * 0.95, v),
    top = place(q, u - s * 0.45, l.v),
    way = atan2(top.x - toe.x, top.z - toe.z);
  return { id: `ladder-${route.id}-${end}`, route: route.id, end, q, u: u + s * 0.22, v, foot: { ...toe, y: 0.05 }, top: { ...top, y: heightOn(l.line, u - s * 0.45) }, high: y, way, side: q.angle };
}
function heightOn(line, u) {
  return lerp(sorted(line), u);
}
export const routes = plans.map((r) => {
  const lots = r.lots.map((l) => ({ wide: WIDE, reach: 10.1, ...l, q: index.get(l.lot) }));
  for (const l of lots) {
    l.decks = [];
    for (let k = 1; k < l.line.length; k++) l.decks.push(lay(r, l.q, 'u', l.line[k - 1][0], l.line[k][0], l.line[k - 1][1], l.line[k][1], l.v, l.wide));
    if (l.spur) {
      const [[a, m], [b, n]] = l.spur.nodes;
      l.decks.push(lay(r, l.q, 'v', a, b, m, n, l.spur.u, 0.7));
    }
    for (const [u, v, hu, hv, y] of l.pads ?? []) l.decks.push(lay(r, l.q, 'u', u - hu, u + hu, y, y, v, hv));
  }
  const spot = ({ lot, u, v }) => {
      const q = index.get(lot),
        p = place(q, u, v);
      return { ...p, y: under(p, 40), yaw: q.angle };
    },
    mid = lots[lots.length >> 1].q;
  return {
    id: r.id,
    name: r.name,
    lots,
    x: mid.east,
    z: mid.south,
    ladders: [ladder(r, lots[0], 'start'), ladder(r, lots.at(-1), 'end')],
    boxes: r.boxes.map((o) => ({ id: o.id, route: r.id, ...spot(o) })),
    mark: spot(r.mark),
    glass: r.glass ? spot(r.glass) : null,
  };
});
export const ladders = routes.flatMap((r) => r.ladders);
export const boxes = routes.flatMap((r) => r.boxes);

function level(o, p, slack = 0) {
  if (hypot(p.x - o.x, p.z - o.z) > o.reach + slack) return null;
  const [u, v] = locate(o.q, p),
    [t, c] = o.axis === 'u' ? [u, v] : [v, u];
  if (t < o.a - slack || t > o.b + slack || abs(c - o.mid) > o.half + slack) return null;
  return o.y0 + ((o.y1 - o.y0) * max(0, min(1, (t - o.a) / (o.b - o.a))));
}
// 腳下最高的那塊板子。top 以上的不算。沒有踩到就是 null。
export function under(p, top, slack = 0) {
  let best = null;
  for (const o of decks) {
    const y = level(o, p, slack);
    if (y !== null && y <= top && (best === null || y > best)) best = y;
  }
  return best;
}
// 箱子、石匠的銅牌和鏡架不能踩過去。
const blocks = routes.flatMap((r) => [...r.boxes.map((o) => ({ ...o, r: 0.62 })), { ...r.mark, r: 0.55 }, ...(r.glass ? [{ ...r.glass, r: 0.4 }] : [])]);
const clear = (p) => blocks.every((o) => abs(o.y - p.y) > 2 || hypot(o.x - p.x, o.z - p.z) >= o.r);
// 在板子上走。走不出邊緣，斜著走會沿邊滑過去。要到下一棟得跳。
export function tread(p, dx, dz) {
  const n = Math.ceil(hypot(dx, dz) / 0.1);
  let at = { x: p.x, y: p.y, z: p.z };
  for (let k = 0; k < n; k++) {
    const ux = dx / n,
      uz = dz / n,
      own = decks.find((o) => {
        const y = level(o, at, 0.05);
        return y !== null && abs(y - at.y) < 0.3;
      }),
      a = own?.q.angle ?? 0,
      along = ux * cos(a) - uz * sin(a),
      aside = ux * sin(a) + uz * cos(a);
    let next = null;
    for (const [mx, mz] of [[ux, uz], [along * cos(a), -along * sin(a)], [aside * sin(a), aside * cos(a)]]) {
      const q = { x: at.x + mx, z: at.z + mz },
        y = under(q, at.y + 0.32);
      if (y === null || y < at.y - 0.32) continue;
      q.y = y;
      if (!clear(q) && clear(at)) continue;
      next = q;
      break;
    }
    if (!next) break;
    at = next;
  }
  return at;
}
// 瓦面多高。鏡頭不鑽進屋頂，踩空的人落到這裡就往街上滑。不在這幾棟屋子上就是 null。
const roofed = routes.flatMap((r) => r.lots);
export function tiles(p) {
  for (const l of roofed) {
    if (hypot(p.x - l.q.east, p.z - l.q.south) > 14) continue;
    const [u, v] = locate(l.q, p);
    if (abs(u) > l.reach - 0.2 || abs(v) > l.q.depth / 2 + 0.45) continue;
    return l.skin.u ? lerp(l.skin.u, u) : lerp(l.skin.v, abs(v));
  }
  return null;
}
// 踩空以後落在哪裡：那棟屋子門前的街上。
export function landing(p) {
  const l = roofed.reduce((a, b) => (hypot(a.q.east - p.x, a.q.south - p.z) < hypot(b.q.east - p.x, b.q.south - p.z) ? a : b)),
    [u] = locate(l.q, p);
  return { ...place(l.q, max(-9, min(9, u)), l.q.depth / 2 + 5.4), y: 0.05, way: l.q.angle };
}
// 上去要幾秒。
export const climbTime = (o) => 1.2 + o.high / 4.2;
