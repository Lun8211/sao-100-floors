// 城的接口契約：外部玩法會用到的欄位、門牌、站位、門口、櫃檯、屋頂路線和城門，缺一個就報錯。
// 位置一律讀自原本的模組，不抄寫，原模組改了這裡會跟著查。
import { H, gate, step, tower as towerAt } from './layout.js';
import { FLOORS, RING, STREAM, arches, benches, canopy, cover, feet, floorAt, lanterns, pillars, streamAt, streamWide } from './wisteria-plan.js';
import { index, shops, town } from './town-plan.js';
import { shopLots } from './lots.js';
import { createGround, townSolids, zoneOf } from './walk.js';
import { people, spots, things } from './story.js';
import { doors as roomDoors, homes, keepers, openRooms, rooms, west } from './rooms-plan.js';
import { boxes, decks, ladders, routes as roofs } from './roof-plan.js';
import { caches, doors, lifeSolids, reliefs, trades } from './life-plan.js';
import { places, runner } from './plot-plan.js';
import { routes as walks, thresholds } from './passers-plan.js';
import { rounds } from './night-plan.js';
import { sheds } from './shed-plan.js';
import { spots as stalls } from './stall-plan.js';
import { arrive, box, stops, table } from './way-plan.js';
import { AVENUE, AWNING, BRASS, CAMERA, LINTEL, TERRACE, apart, approach, boxOf, courts, fronts, hallBox, halfWidth, hulls, lane, lines, plazaHalls, ring, world, yards } from './city2-plan.js';

const { abs, cos, hypot, max, min, ceil, PI } = Math;
const inTown = (p) => !p.y && zoneOf(p) === 'city';

// 讀 town-plan 的模組用到的欄位。
export const FIELDS = ['id', 'i', 'side', 'r', 'x', 'type', 'name', 'east', 'south', 'angle', 'seed', 'width', 'depth', 'h', 'model', 'bays', 'door', 'setback', 'workSide', 'levels', 'wall', 'roof', 'wood'];
// 直接寫死的門牌。
export const LOTS = ['S4R01', 'S2R11', ...roofs.flatMap((r) => r.lots.map((l) => l.lot))];
// 所有要站得到的點。kind 只用來分組顯示。
export function anchors() {
  const list = [];
  const add = (kind, id, p, near = 2.2) => list.push({ kind, id, x: p.x, z: p.z, near });
  for (const p of people) if (inTown(p)) add('NPC', p.id, p);
  for (const p of things) if (inTown(p)) add('任務物件', p.id, p);
  for (const p of places) if (inTown(p)) add('支線地點', p.id, p);
  add('支線地點', 'runner', runner);
  for (const r of roomDoors) add('房門', r.id, r.door, 1.2);
  for (const o of homes) add('小屋', o.id, o.door, 1.2);
  for (const r of openRooms) for (const m of r.marks) add('敞開的店', m.id, m, 1.6);
  for (const o of trades) add('行業櫃檯', o.id, o, 1.6);
  for (const o of stalls) add('廣場攤位', o.id, o, 1.8);
  for (const o of caches) add('補給箱', o.id, o, 1.8);
  for (const o of doors) add('掛鈴屋門', o.id, o, 1.8);
  for (const o of reliefs) if (!o.high) add('浮雕', o.id, o, 2);
  for (const o of ladders) add('屋頂梯腳', o.id, o.foot, 0.8);
  for (const o of stops) add('平車站', o.id, arrive(o), 1.6);
  add('測繪台', table.id, table);
  add('收發木箱', box.id, box);
  for (let i = 0; i < 5; i++) add('外城門', 'gate-' + i, world(i, gate - 3, 0), 1);
  return list;
}

export function validateTownPlan({ strict = true, flood = true } = {}) {
  const fails = [],
    groups = new Map();
  let passed = 0;
  const check = (group, ok, why) => {
    const g = groups.get(group) ?? { ok: 0, all: 0 };
    g.all++;
    groups.set(group, g);
    if (ok) (passed++, g.ok++);
    else fails.push(`${group}：${why}`);
  };
  // ---- 欄位和門牌 ----
  for (const q of town) {
    const lack = FIELDS.filter((k) => q[k] === undefined || Number.isNaN(q[k]));
    check('地籍欄位', !lack.length && index.get(q.id) === q, `${q.id} 缺 ${lack}`);
  }
  for (const id of LOTS) check('寫死的門牌', index.has(id), id);
  shopLots.forEach((o, n) => check('店鋪編號', shops.some((q) => q.store === n), `第 ${n} 間沒有樓房`));
  check('店鋪編號', new Set(shopLots.map((o) => o.kind)).size >= 22, '行業不齊');
  check('數量', people.length === 11 && caches.length === 30 && doors.length === 15 && trades.length === 22 && homes.length === 5 && (thresholds.length >= 8), '人、箱、門、櫃檯、小屋或出入的屋門數目不對');
  wisteria(check);
  // ---- 街道規則 ----
  check('尺度', AWNING < BRASS, '棚布高過黃銅線');
  check('尺度', LINTEL >= 4.5 && LINTEL - CAMERA.high > 0.5, '跨街連廊太低');
  check('尺度', AVENUE.near === 8.5 && AVENUE.far === 6.8 && halfWidth(1, 60) > halfWidth(1, 120) && halfWidth(1, 120) > halfWidth(1, 200), '望塔街沒有收窄');
  check('尺度', TERRACE.half * 2 >= 28, '露台不夠寬');
  check('望塔視廊', lines[1].every(([, x]) => x === 0), '望塔街不直');
  const solids = [...townSolids(), ...lifeSolids()],
    ground = createGround({ footing: () => 0, solids });
  // 從廣場邊順著軸線看出去，三層高度都不能碰到東西。
  for (const x of [-1.2, 0, 1.2])
    for (const y of [1.7, 6, 18]) {
      const p = world(1, 12, x),
        q = world(1, gate - 8, x),
        d = hypot(q.x - p.x, q.z - p.z);
      // 轉移門之後才算，廣場中央的門柱不算遮擋。
      const hit = ground.cast({ x: p.x, y, z: p.z }, { x: (q.x - p.x) / d, y: 0, z: (q.z - p.z) / d }, d);
      check('望塔視廊', hit > d, `高 ${y}、偏 ${x} 公尺在 ${hit.toFixed(0)} 公尺處被擋住`);
    }
  // 其餘四街站在廣場口看不穿到城門。
  // ---- 街心淨空 4.2 × 3.8 ----
  for (let i = 0; i < 5; i++)
    for (let r = 50; r <= 212; r += 1.5) {
      const c = lane(i, r),
        bend = (lane(i, r + 1) - lane(i, r - 1)) / 2,
        n = hypot(1, bend);
      let bad = null;
      for (const t of [-1, -0.5, 0, 0.5, 1]) {
        const w = (t * CAMERA.wide) / 2,
          p = world(i, r - (w * bend) / n, c + w / n);
        for (const o of ground.within(p.x, p.z, 3)) {
          if (o.base >= CAMERA.high || o.who) continue;
          const dx = p.x - o.x,
            dz = p.z - o.z,
            gap = o.r !== undefined ? hypot(dx, dz) - o.r : o.hull ? 1 : max(abs(dx * o.c - dz * o.s) - o.hw, abs(dx * o.s + dz * o.c) - o.hd);
          if (gap < 0) bad = o;
        }
      }
      check('街心淨空', !bad, `第 ${i} 街 r=${r}`);
    }
  // ---- 走得到 ----
  const S = 0.5,
    seen = new Set(),
    key = (x, z) => Math.round(x / S) * 8192 + Math.round(z / S);
  const targets = anchors();
  const near = (p) => {
    for (let u = -ceil(p.near / S); u <= ceil(p.near / S); u++) for (let v = -ceil(p.near / S); v <= ceil(p.near / S); v++) if (hypot(u, v) * S <= p.near && seen.has(key(p.x + u * S, p.z + v * S))) return true;
    return false;
  };
  if (flood) {
    const spread = (x, z) => {
      const line = [[Math.round(x / S), Math.round(z / S)]];
      seen.add(key(x, z));
      while (line.length) {
        const [u, v] = line.pop();
        for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const X = (u + a) * S,
            Z = (v + b) * S,
            k = key(X, Z);
          if (seen.has(k)) continue;
          // 內城以外只沿著接駁道和渡口找，不必把整片田野填滿。
          const d = hypot(X, Z);
          if (d > 272 && !corridor(X, Z)) continue;
          if (d > gate + 2 || !ground.free(X, Z, 0.3)) continue;
          seen.add(k);
          line.push([u + a, v + b]);
        }
      }
    };
    spread(0, 12);
    for (const p of targets) check('走得到・' + p.kind, near(p), `${p.id} 從廣場走不到`);
  } else for (const p of targets) check('站得住・' + p.kind, !!ground.settle(p, p.near + 0.6) && hypot(ground.settle(p).x - p.x, ground.settle(p).z - p.z) <= p.near + 0.6, p.id);
  // ---- 人和櫃檯不陷進牆裡 ----
  for (const p of [...spots.values()].filter(inTown)) {
    const others = createGround({ footing: () => 0, solids: solids.filter((o) => hypot(o.x - p.x, o.z - p.z) > 1e-6) });
    check('不陷進牆', others.free(p.x, p.z), p.id);
  }
  // ---- 接駁道 ----
  for (let i = 0; i < 5; i++) {
    let p = { ...world(i, 200, lane(i, 200)), y: 0.05 },
      worst = 0,
      stuck = false;
    for (const q of approach(i).filter((o) => o.r > 210).map((o) => (o.r === gate ? world(i, gate - 4, 0) : o)))
      for (let n = 0; n < 9000; n++) {
        const d = hypot(q.x - p.x, q.z - p.z);
        if (d < 0.8) break;
        const next = ground.move(p, ((q.x - p.x) / d) * 0.3, ((q.z - p.z) / d) * 0.3);
        worst = max(worst, abs(next.y - p.y));
        if (hypot(next.x - p.x, next.z - p.z) < 0.01) {
          stuck = true;
          break;
        }
        p = next;
      }
    const end = world(i, gate - 4, 0);
    check('接駁道', !stuck && hypot(p.x - end.x, p.z - end.z) < 2, `第 ${i} 街走到 ${hypot(p.x, p.z).toFixed(0)} 公尺就斷了`);
    check('接駁道', worst < 0.31, `第 ${i} 街有 ${worst.toFixed(2)} 公尺的落差`);
  }
  // ---- 門中之塔 ----
  // 站在轉移門後 24 公尺，孤塔剛好嵌在門裡：門洞的張角和塔身相差不到一成五。
  {
    const wide = Math.atan(0.98 / 24),
      tall = Math.atan((7.2 - 1.7) / 24);
    check('門中之塔', abs(wide / Math.atan(64 / (towerAt + 24)) - 1) < 0.15 && abs(tall / Math.atan((H - 1.7) / (towerAt + 24)) - 1) < 0.15, '門洞和孤塔對不上');
    const p = world(1, -24, 0);
    check('門中之塔', ground.free(p.x, p.z, 0.3), '那個位置站不了人');
  }
  // 門跟著望塔街轉了方向：前後都能直直走上台階、穿過門洞。
  for (const s of [-1, 1]) {
    let p = { ...world(1, s * 11.5, 0), y: 0.07 };
    const way = world(1, -s, 0);
    for (let n = 0; n < 160; n++) p = ground.move(p, way.x * 0.15, way.z * 0.15);
    const r = p.x * Math.sin(step) - p.z * Math.cos(step);
    check('轉移門', r * s < -10, `從${s > 0 ? '湖' : '城'}那一側走到 ${r.toFixed(1)} 就卡住`);
    let q = { ...world(1, s * 11.5, 0), y: 0.07 };
    for (let n = 0; n < 76; n++) q = ground.move(q, way.x * 0.15, way.z * 0.15);
    check('轉移門', hypot(q.x, q.z) < 0.5 && q.y > 0.6, '走不上傳送門');
  }
  // ---- 屋頂、路人、巡夜 ----
  check('屋頂路線', roofs.length === 4 && boxes.length === 5 && decks.length === 38, '路線、箱子或板道數目不對');
  for (const o of walks) {
    // 整條路連同兩旁都走得過去，進出屋門的那一段除外。
    let bad = '';
    for (let k = 1; k < o.points.length; k++) {
      if (o.home && (k === 1 || k === o.points.length - 1)) continue;
      const [a, b] = [o.points[k - 1], o.points[k]],
        d = hypot(b[0] - a[0], b[1] - a[1]);
      for (let t = 0; t <= d; t += 0.5)
        for (const w of [-o.wide, 0, o.wide]) {
          const x = a[0] + ((b[0] - a[0]) * t - (b[1] - a[1]) * w) / d,
            z = a[1] + ((b[1] - a[1]) * t + (b[0] - a[0]) * w) / d;
          if (!bad && !ground.free(x, z, 0.25)) bad = `${x.toFixed(0)},${z.toFixed(0)}`;
        }
    }
    check('路人路線', !bad, `${o.id} 在 ${bad} 被擋住`);
  }
  // 擺地標的院子要空著，不能被房子或連片屋頂擠進來。
  for (const c of courts) {
    const near = [...hulls, ...yards].filter((o) => apart(c, o.box) < 0);
    check('地標院子', !near.length && hypot(c.x, c.z) > 90, `${c.id} 被 ${near.length} 塊佔住`);
  }
  // 環路整圈走得通，過街樓底下也算。
  ring.forEach((pts, i) => {
    let bad = '';
    for (let n = 1; n < pts.length; n++) {
      const [a, b] = [pts[n - 1], pts[n]],
        d = hypot(b.x - a.x, b.z - a.z);
      for (let t = 0; t <= d; t += 0.5)
        for (const w of [-1.4, 0, 1.4]) {
          const x = a.x + ((b.x - a.x) * t - (b.z - a.z) * w) / d,
            z = a.z + ((b.z - a.z) * t + (b.x - a.x) * w) / d;
          if (!bad && !ground.free(x, z, 0.3) && !people.some((o) => hypot(o.x - x, o.z - z) < 0.8)) bad = `${x.toFixed(0)},${z.toFixed(0)}`;
        }
    }
    check('環路', !bad, `第 ${i} 段在 ${bad} 被擋住`);
  });
  const mass = [...fronts.map((f) => ({ id: f.id, ...boxOf(world(f.i, f.r, f.x).x, world(f.i, f.r, f.x).z, f.angle, f.width / 2, f.depth / 2) })), ...yards.map((o, k) => ({ id: 'yard' + k, ...o.box })), ...plazaHalls.map((o) => ({ id: o.id, ...hallBox(o) })), ...hulls.map((o, k) => ({ id: 'hull' + k, ...o.box }))];
  for (const [k, a] of mass.entries()) {
    const b = mass.slice(k + 1).find((o) => hypot(o.x - a.x, o.z - a.z) < 30 && apart(a, o) < 0.25);
    check('樓房不相疊', !b, `${a.id} 和 ${b?.id}`);
  }
  for (const o of rounds) check('巡夜路線', o.path.every((p) => ground.free(p.x, p.z, 0.25)), o.id);
  const report = { passed, total: passed + fails.length, fails, groups: Object.fromEntries([...groups].map(([k, g]) => [k, `${g.ok}/${g.all}`])) };
  if (strict && fails.length) throw Object.assign(Error(`validateTownPlan：${fails.length} 項不符\n` + fails.slice(0, 40).join('\n')), { report });
  return report;
}
function corridor(x, z) {
  for (let i = 0; i < 5; i++) {
    const a = i * step,
      r = x * Math.sin(a) - z * Math.cos(a),
      u = x * Math.cos(a) + z * Math.sin(a);
    if (r > 180 && abs(u - lane(i, min(r, gate))) < (r > 740 ? 72 : 8)) return true;
  }
  return false;
}

// 紫藤的城另外要守的規矩。
function wisteria(check) {
  check('數量', town.filter((q) => !q.ghost).length === 55, '留下來的樓不是 55 棟');
  // 樹根長椅本來就貼著樹，不算在樹腳淨空裡。
  const spots = anchors().filter((p) => !/^bench-root/.test(p.id));
  // 花河不能流過任務點、店門和房子。
  for (let u = STREAM.from - 2; u <= STREAM.to; u += 3) {
    const o = world(1, u, streamAt(u)),
      far = min(...anchors().filter((p) => !/^bench-/.test(p.id)).map((p) => hypot(p.x - o.x, p.z - o.z))) - streamWide(u),
      wall = min(...town.filter((q) => !q.ghost).map((q) => hypot(q.east - o.x, q.south - o.z) - max(q.width, q.depth) / 2)) - streamWide(u);
    check('花河讓路', far > 2.5 && wall > 2, `離中心 ${u} 公尺的河岸太近：任務點 ${far.toFixed(1)}、房子 ${wall.toFixed(1)}`);
  }
  for (const o of benches) {
    const d = min(...anchors().filter((p) => p.id !== 'bench-' + o.id).map((p) => hypot(p.x - o.x, p.z - o.z)));
    // 水門那張本來就在釣位旁邊，坐的位置是原本的任務點。
    check('長椅', d > 8 || o.id === 'pier', `${o.id} 離別的任務點只有 ${d.toFixed(1)} 公尺`);
  }
  // 任務點、店、門都不能落在拿掉的房子上。
  for (const o of [...feet, ...pillars]) {
    const d = min(...spots.map((p) => hypot(p.x - o.x, p.z - o.z))) - o.r;
    check('樹腳淨空', d > 6, `${o.x.toFixed(0)}, ${o.z.toFixed(0)} 離任務點只有 ${d.toFixed(1)} 公尺`);
  }
  for (const q of town) if (!q.ghost) check('樹腳淨空', min(...[...feet, ...pillars].map((o) => hypot(o.x - q.east, o.z - q.south) - o.r)) > 14, `${q.id} 太靠近樹`);
  check('年輪', FLOORS === 43 && abs(RING * 43 - gate) < 1e-6, '圈數或寬度不對');
  for (let i = 0; i < 5; i++) {
    const a = world(i, gate - 1, 0),
      b = world(i + 0.5, (gate - 1) / cos(PI / 5) - 1, 0);
    check('年輪', floorAt(a.x, a.z) === 43 && floorAt(b.x, b.z) === 43, `第 ${i} 面城牆不在第 43 圈`);
  }
  check('年輪', floorAt(0, 0) === 1, '廣場不在第 1 圈');
  // 從廣場望過去，孤塔整座都框在花拱裡：塔半徑 64 公尺，離中心約 1564 公尺，塔身看到 210 公尺高。街上空的短花串最長十四公尺。
  for (let r = 40; r < gate; r += 20) for (const s of [-1, 0, 1]) {
    const p = world(1, r, s * (64 / 1564) * r);
    check('望塔灣口', cover(p.x, p.z) < 0.02 || canopy(p.x, p.z) - 14 > 1.7 + (210 / 1564) * r, `r=${r} 花冠擋住孤塔`);
  }
  for (const o of arches) check('望塔灣口', o.half > 6.5, '花拱太窄');
  let low = 1e9;
  for (const o of lanterns) low = min(low, canopy(o.x, o.z));
  check('花冠高度', low > 38, `花冠最低只有 ${low.toFixed(0)} 公尺`);
}
