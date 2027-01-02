// 城裡小動物的地盤和要繞開的東西。只有數字，不碰畫面，Node 可以直接測。
import { step } from './layout.js';
import { springs, world } from './city2-plan.js';
import { benches, feet } from './wisteria-plan.js';
import { pavementAt, townSolids } from './walk.js';

const { sin, cos, hypot, atan2, max, min, PI } = Math;
const yaw = (x, z, tx, tz) => atan2(tx - x, tz - z);
const spot = (x, z, ry, more) => ({ x, z, ry, s: 1, ...more });
// 廣場中央的石階留給人走。
const offStage = (x, z) => hypot(x, z) > 8.5;
// 早市攤位靠街邊的那一側，動物不跑到街心。
const beside = (s) => (x, z) => (x * cos(step) + z * sin(step)) * s > 1.2;
const near = (o, d, a) => ({ x: o.x + d * sin(a), z: o.z + d * cos(a) });

export function placements() {
  const market = (r, x) => world(1, r, x),
    cake = market(122.4, -5.9),
    dye = market(122.4, 5.9);
  const at = (p, to, more) => spot(p.x, p.z, yaw(p.x, p.z, to.x, to.z), more);
  const seat = (id) => benches.find((o) => o.id === id);
  // 樹腳外緣，松鼠繞著它跑。
  const trees = feet.flatMap((o, i) => [0, 1].map((k) => ({ x: o.x, z: o.z, rim: o.r + 2.6, a: i * 1.7 + k * PI * 0.9 })));
  return {
    shibaDog: [
      at({ x: 7.4, z: 6.6 }, { x: 0, z: 14 }, { s: 0.95, roam: 4.6, tether: offStage }),
      at(near(springs[0], 2.9, 1.9), springs[0], { s: 0.95 }),
      at(near(springs[1], 2.9, -1.2), springs[1], { s: 0.95 }),
      at(market(119.4, -6.6), cake, { s: 0.95, tether: beside(-1), roam: 4 }),
    ],
    tabbyCat: [
      at(near(seat('plaza'), 1.9, 2.4), { x: 0, z: 0 }),
      at(near(seat('root1b'), 2.1, 1.2), { x: 0, z: 0 }),
      at(near(seat('root3b'), 2.1, -0.8), { x: 0, z: 0 }),
      at({ x: -9.6, z: 6.4 }, { x: 0, z: 9 }, { tether: offStage }),
      at(market(125.2, 4.4), dye, { tether: beside(1), roam: 3.5 }),
    ],
    cityPigeon: [
      ...[[9.4, 5.1], [9.9, 5.8], [-9.1, 4.4], [-9.8, 5.2], [6.4, -8.6], [-7.6, -7.4]].map(([x, z], k) => spot(x, z, k * 1.9, { s: 1 + 0.02 * (k % 4), tether: offStage })),
      ...springs.flatMap((o, i) => [0.3, 0.9, 3.4].map((a, k) => ({ ...near(o, 3.2 + 0.5 * k, a + i * 2), ry: a * 3, s: 1 + 0.02 * k }))),
      ...[[120.2, -3.1, -1], [120.9, -2.6, -1], [125.4, 2.6, 1], [126.1, 3.2, 1]].map(([r, x, s], k) => ({ ...market(r, x), ry: k * 1.3, s: 1.02, tether: beside(s) })),
    ],
    redSquirrel: trees.slice(0, 8).map((o) => ({ x: o.x + o.rim * sin(o.a), z: o.z + o.rim * cos(o.a), ry: o.a + PI / 2, s: 1, tree: o })),
  };
}
// 動物要繞開的圓。長方形的東西拆成一排圓。
export function rounds(solids = townSolids()) {
  return solids.flatMap((o) => {
    if (o.base > 1) return [];
    if (!(o.hw && o.hd)) return [{ x: o.x, z: o.z, r: o.reach }];
    const r = min(o.hw, o.hd),
      long = max(o.hw, o.hd) - r,
      n = Math.ceil(long / max(r, 0.25)),
      wide = o.hw > o.hd;
    return Array.from({ length: 2 * n + 1 }, (_, k) => {
      const t = n ? ((k - n) / n) * long : 0,
        [u, v] = wide ? [t, 0] : [0, t];
      return { x: o.x + u * o.c + v * o.s, z: o.z - u * o.s + v * o.c, r: r * 1.12 };
    });
  });
}
export function terrain(blocks = rounds()) {
  const around = (x, z, r) => blocks.filter((b) => hypot(b.x - x, b.z - z) < b.r + r);
  // 松鼠沿著樹腳跑一段，或往外找吃的再回來。
  function scamper(o, eye) {
    const { tree } = o,
      route = [],
      on = (a, r = tree.rim) => ({ x: tree.x + r * sin(a), z: tree.z + r * cos(a), y: pavementAt(tree.x, tree.z) });
    let a = atan2(o.x - tree.x, o.z - tree.z);
    const along = (to) => {
      const n = max(1, Math.round((Math.abs(to - a) * tree.rim) / 0.3)),
        from = a;
      for (let i = 1; i <= n; i++) route.push(on(from + ((to - from) * i) / n));
      a = to;
    };
    if (eye) {
      const away = atan2(tree.x - eye.x, tree.z - eye.z),
        d = atan2(sin(away - a), cos(away - a));
      along(a + max(-0.5, min(0.5, d)));
      return route;
    }
    const side = o.rand() < 0.5 ? -1 : 1;
    if (o.rand() < 0.5) {
      along(a + side * o.between(0.08, 0.34));
      return route;
    }
    const close = around(o.x, o.z, 8).filter((b) => hypot(b.x - tree.x, b.z - tree.z) > 1),
      out = [];
    let r = tree.rim,
      b = a;
    for (let i = 0; i < 40 && out.length < 9; i++) {
      const R = min(tree.rim + 3.4, max(tree.rim, r + o.between(-0.2, 0.5))),
        B = b + side * o.between(0.004, 0.022),
        p = on(B, R);
      if (close.some((q) => hypot(q.x - p.x, q.z - p.z) < q.r + 0.12)) continue;
      out.push(p);
      r = R;
      b = B;
    }
    if (out.length < 3) {
      along(a + side * o.between(0.08, 0.2));
      return route;
    }
    route.push(...out, ...out.slice(0, -1).reverse(), on(a));
    return route;
  }
  return { ground: pavementAt, around, scamper };
}
