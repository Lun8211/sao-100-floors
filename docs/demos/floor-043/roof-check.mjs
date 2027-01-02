// 屋頂路線：梯子搆得到、板子不穿瓦、每個樓縫跑著就跳得過去，箱子和暗記都走得到。
import assert from 'node:assert/strict';
import { boxes, climbTime, decks, ladders, landing, routes, tiles, tread, under } from './roof-plan.js';
import { PACE, createGround, townSolids } from './walk.js';
import { lifeSolids } from './life-plan.js';

const { hypot, abs, cos, sin, max } = Math;
const ground = createGround({ footing: () => 0, solids: [...townSolids([]), ...lifeSolids()] });
const at = (q, u, v) => ({ x: q.east + u * cos(q.angle) + v * sin(q.angle), z: q.south - u * sin(q.angle) + v * cos(q.angle) });

assert.equal(routes.length, 4);
assert.equal(boxes.length, 5);
for (const o of ladders) {
  assert(ground.free(o.foot.x, o.foot.z, 0.4), o.id + ' 梯腳被擋住');
  assert(abs(under(o.top, o.top.y + 0.1) - o.top.y) < 0.02, o.id + ' 頂上踩空');
  assert(climbTime(o) < 6);
}
// 板子都在瓦面以上。
for (const o of decks)
  for (let t = o.a; t <= o.b; t += 0.2)
    for (const c of [-o.half, 0, o.half]) {
      const p = o.axis === 'u' ? at(o.q, t, o.mid + c) : at(o.q, o.mid + c, t),
        tile = tiles(p);
      assert(tile === null || o.y0 + ((o.y1 - o.y0) * (t - o.a)) / (o.b - o.a) > tile + 0.05, `${o.route} ${o.q.id} ${t.toFixed(1)} 穿進瓦裡`);
    }
// 走一遍：朝目標直走，走到頭就起跳。和 trek.js 用同一組重力。
function go(from, to, pace = PACE.run) {
  let p = { ...from },
    lift = 0,
    rising = 0,
    jumps = 0;
  const dt = 1 / 60;
  for (let n = 0; n < 60 * 60; n++) {
    const far = hypot(to.x - p.x, to.z - p.z);
    if (far < 0.8 && !lift) return { p, jumps };
    const dx = ((to.x - p.x) / far) * pace * dt,
      dz = ((to.z - p.z) / far) * pace * dt;
    if (!lift && !rising) {
      const next = tread(p, dx, dz);
      if (hypot(next.x - p.x, next.z - p.z) < pace * dt * 0.3) ((rising = 5.9), jumps++);
      else p = next;
      continue;
    }
    p = { x: p.x + dx, y: p.y, z: p.z + dz };
    rising -= (rising > 0 ? 17 : 23) * dt;
    lift = max(0, lift + rising * dt);
    const y = p.y + lift,
      deck = under(p, y + max(0.12, -rising * dt * 1.1), 0.12);
    if (deck !== null) {
      p.y = deck;
      lift = max(0, y - deck);
      if (!lift && rising < 0) rising = 0;
    } else {
      p.y = 0;
      lift = y;
      if (y < 6) return { p, fell: true, jumps };
    }
  }
  return { p, lost: true, jumps };
}
let jumps = 0;
for (const r of routes) {
  const [start, end] = r.ladders,
    // 沿著每棟的木板道中線走。
    stops = r.lots.flatMap((l) => l.line.map(([u], k) => at(l.q, u + (k === 0 ? -Math.sign(u) * 0.3 : k === l.line.length - 1 ? -Math.sign(u) * 0.3 : 0), l.v)));
  for (const [first, list] of [[start, stops], [end, [...stops].reverse()]]) {
    let p = first.top;
    for (const s of list) {
      const o = go(p, s);
      assert(!o.fell && !o.lost, `${r.id} 從 ${first.end} 走不完，停在 ${o.p.y.toFixed(1)} 公尺`);
      p = o.p;
      jumps += o.jumps;
    }
  }
  for (const goal of [...boxes.filter((b) => b.route === r.id), r.mark, ...(r.glass ? [r.glass] : [])]) {
    const near = decks.some((o) => {
      for (let t = o.a; t <= o.b; t += 0.15) for (let c = -o.half; c <= o.half; c += 0.15) {
        const q = o.axis === 'u' ? at(o.q, t, o.mid + c) : at(o.q, o.mid + c, t);
        const d = hypot(q.x - goal.x, q.z - goal.z);
        if (d > 0.7 && d < 1.3 && abs(under(q, 40) - goal.y) < 0.4) return true;
      }
      return false;
    });
    assert(near, `${r.id} 有東西搆不到`);
  }
}
// 掉下來落在門前的街上，站得住人。
for (const o of decks) {
  const p = landing(o);
  assert(ground.settle(p, 4), o.q.id + ' 掉下來沒地方站');
}
console.log(`PASS roofs: ${routes.length} routes, ${decks.length} decks, ${boxes.length} boxes, ${jumps} jumps walked both ways`);
