import { random } from './chance.js';
import { step } from './layout.js';
import { town, volumes } from './town-plan.js';

// 側街的花牆、小花園、花廊和跨巷彩布擺在哪裡。只算位置，不碰畫面，Node 可以直接測。
const { sin, cos, abs, min, max, hypot, floor, atan2, PI } = Math;
// 樓房局部座標：u 沿面寬，v 朝門口。
const place = (q, u, v) => ({ x: q.east + u * cos(q.angle) + v * sin(q.angle), z: q.south - u * sin(q.angle) + v * cos(q.angle) });
const houses = town.filter((q) => q.type >= 1 && q.type <= 3),
  groves = town.filter((q) => q.id[0] === 'T'),
  key = (i, side, row, col) => [i, side, row, col].join();
const lots = new Map(town.filter((q) => q.row !== undefined).map((q) => [key(q.i, q.side, q.row, q.col), q]));

// 某個高度上，牆面往前伸到哪裡。這個高度沒有牆就傳回 null。
export function wallAt(q, u, y) {
  const fronts = volumes(q).filter((v) => v.base <= y && v.top > y && abs(u - v.x) <= v.width / 2 + 0.01).map((v) => v.front);
  return fronts.length ? max(...fronts) : null;
}
// 窗與窗之間的牆垛，離 want 最近的一根。繩子繫在這裡，不會釘在玻璃上。
const pier = (long, n, want) => {
  let best = 0;
  for (let k = 1; k < n; k++) if (abs((k / n - 0.5) * long - want) < abs(best - want) || k === 1) best = (k / n - 0.5) * long;
  return best;
};
const bays = (q, long) => max(1, min(q.bays, floor(long / 3.83)));

export const HOOK = 5.02,
  VINE = 12,
  SWAG = 5,
  ARBOR = { long: 8, wide: 4.2 },
  BASIN = 2.5;
// 側牆由牆腳爬上來的花。藤貼在牆的後半段，前半段的騎樓和陽台留空。
function climbers(put, r) {
  for (const q of houses)
    for (const e of [-1, 1]) {
      const chance = r(),
        // 隔壁是花園或空地，這面牆從遠處就看得到，一定要有花。
        next = lots.get(key(q.i, q.side, q.row - e * q.side, q.col));
      if (next && next.type !== 4 && chance > 0.74) continue;
      const flush = q.depth / 2 - ([5, 7].includes(q.model) ? 1.5 : q.model === 4 ? 0.2 : q.setback + 0.1),
        back = -q.depth / 2 + 0.15,
        top = max(...volumes(q).filter((v) => abs(e * q.width * 0.5 - (v.x + (e * v.width) / 2)) < 0.05).map((v) => v.top)),
        at = place(q, e * (q.width / 2 + 0.02), (flush + back) / 2);
      // 對街兩面牆一面紫藤、一面薔薇。
      put('vine' + ((e > 0 ? 0 : 1) + (top > 8.6 ? 2 : 0)), q.i, at, q.angle + (e * PI) / 2, [(flush - back) / VINE, 0.93 + 0.13 * r(), 1], { lot: q.id, cap: 150 });
    }
}
// 廣場北側樓房露在外面的山牆：群組轉角與位置、沿面寬的中心、寬、哪一端、用哪一區的花。數字與 plaza.js 的 workshops() 相同。
const halls = [
  [0.68, -16.85, -31.84, 0, 23, -1, 2],
  [0.68, -16.85, -31.84, 0, 23, 1, 0],
  [-0.52, 13.7, -39.4, 0, 12.16, 1, 4],
  [-2.025, 24.7, -27, -39, 18.7, -1, 2],
  [-2.025, 24.7, -27, 0, 21, 1, 3],
  [1.093, 26.54, -51, 29.2, 14.3, 1, 0],
];
// 同一批樓房朝廣場外側的背面。寬的牆爬兩株。
const backs = [
  [0.68, -16.85, -31.84, 0, 23, 0],
  [-0.52, 13.7, -39.4, 0, 12.16, 3],
  [-2.025, 24.7, -27, 0, 21, 2],
  [-2.025, 24.7, -27, -20, 18.7, 4],
  [-2.025, 24.7, -27, -39, 18.7, 0],
  [1.093, 26.54, -51, 0, 14.3, 2],
  [1.093, 26.54, -51, 14.6, 14.3, 3],
  [1.093, 26.54, -51, 29.2, 14.3, 4],
];
function plaza(put) {
  for (const [a, x, z, u, w, i] of backs) {
    const n = w > 16 ? 2 : 1;
    for (let k = 0; k < n; k++) {
      const s = u + ((k + 0.5) / n - 0.5) * w,
        at = { x: x + s * cos(a) - 10.03 * sin(a), z: z - s * sin(a) - 10.03 * cos(a) };
      put('vine' + (k ? 2 : 3), i, at, a + PI, [(w / n - 0.8) / VINE, 1, 1]);
    }
  }
  for (const [a, x, z, u, w, e, i] of halls) {
    const s = u + e * (w / 2 + 0.02),
      at = { x: x + s * cos(a) - 5 * sin(a), z: z - s * sin(a) - 5 * cos(a) };
    put('vine' + (e > 0 ? 3 : 2), i, at, a + (e * PI) / 2, [9.4 / VINE, 1, 1]);
  }
}
// 橫過巷子的彩布與燈串。兩端都要有牆可繫。
function swags(put, r) {
  const tie = (q, a, b, cap) => {
    const dx = b.x - a.x,
      dz = b.z - a.z,
      long = hypot(dx, dz);
    if (long < 6.5 || long > 15) return;
    const kind = 'swag' + (r() < 0.45 ? 0 : 1);
    put(kind, q.i, { x: (a.x + b.x) / 2, z: (a.z + b.z) / 2 }, atan2(-dz, dx), [long / 2 / SWAG, 1, 1], { ends: [a, b], cap });
  };
  for (const q of houses) {
    const across = lots.get(key(q.i, q.side, q.row, q.col + 1)),
      along = lots.get(key(q.i, q.side, q.row + 1, q.col)),
      shift = r() * 2.4,
      dice = r();
    // 沿著巷子每十來公尺一道，走在下面抬眼就看得到。
    for (const want of across && across.type !== 4 ? (dice < 0.62 ? [-4 - shift, 6 - shift] : [shift]) : []) {
      const u = pier(q.width, bays(q, q.width), want),
        w = pier(across.width, bays(across, across.width), want),
        v = wallAt(across, w, HOOK);
      if (v !== null && wallAt(q, u, HOOK) !== null) tie(q, place(q, u, -q.depth / 2 - 0.04), place(across, w, v + 0.04), 112);
    }
    if (along && along.type !== 4 && along.r - q.r < 30 && (dice * 7) % 1 < 0.6) {
      const v = pier(q.depth, bays(q, q.depth), -3),
        w = pier(along.depth, bays(along, along.depth), -3);
      tie(q, place(q, -q.side * (q.width / 2 + 0.04), min(v, 0)), place(along, q.side * (along.width / 2 + 0.04), min(w, 0)), 112);
    }
  }
}
// 側街的擺設多半藏在房屋後面，小件走遠就收起，省下繪製。
const sight = (kind) => (kind.startsWith('tree') ? 200 : /^(median|basin|lamp)/.test(kind) ? 116 : 85);
// 只種了一棵樹的地塊改成小花園。四周的巷子和樹下的石椅維持原樣。
function gardens(put, r) {
  for (const q of groves) {
    const add = (kind, u, v, turn = 0, size = 1) => put(kind, q.i, place(q, u, v), q.angle + turn, size, { lot: q.id, cap: sight(kind) });
    const kind = (q.row * 2 + q.col + (q.side > 0 ? 1 : 0)) % 3,
      flip = r() < 0.5 ? 1 : -1;
    if (kind === 0) {
      for (const s of [-1, 1]) add('median' + ((q.row + (s > 0 ? 1 : 0)) % 2), s * 7.5, 0);
      add('tub', 0, -8, PI / 2);
      add('lamp', flip * 4.6, -7.4);
    } else if (kind === 1) {
      add('basin', flip * 7.1, 0.4);
      add('median' + (q.row % 2), -flip * 7.5, 0);
      add('cafe', flip * 5, -7.2, r() * 6);
      add('bench', flip * 7.1, 4.3, PI);
    } else {
      for (const s of [-1, 1]) {
        add('tree' + (q.row % 2), s * 7.3, s * flip * 6, r() * 6, 0.78 + 0.1 * r());
        add('bed', s * 7.3, s * flip * 6, q.i === 4 ? 0 : -PI / 2, 0.92);
        add('tub', s * 8.2, -s * flip * 5.4);
        add('bench', s * 7.9, 0, (-s * PI) / 2);
      }
      add('lamp', -flip * 7.3, -8.2);
    }
  }
}
// 兩區接縫是斜的，房屋排不進去，留下一塊塊空地。沿接縫擺花廊，兩圈環路的轉角各放一座地標。
export const seams = [420.25, 791.1];
function arbors(put, r) {
  for (let i = 0; i < 5; i++) {
    const a = (i + 0.5) * step,
      axis = (d, x) => ({ x: d * sin(a) + x * cos(a), z: -d * cos(a) + x * sin(a) }),
      beside = town.filter((q) => abs(q.east * cos(a) + q.south * sin(a)) < 55 && q.east * sin(a) - q.south * cos(a) > 0),
      // 路中心線到最近一堵牆或一座花園。
      room = (d) => {
        const p = axis(d, 0);
        let near = 1e9;
        for (const q of beside) {
          const dx = p.x - q.east,
            dz = p.z - q.south;
          if (abs(dx) > 50 || abs(dz) > 50) continue;
          const u = abs(dx * cos(q.angle) - dz * sin(q.angle)) - (q.type === 4 ? 9.6 : q.width / 2),
            v = abs(dx * sin(q.angle) + dz * cos(q.angle)) - (q.type === 4 ? 9.6 : q.depth / 2 + 1.5);
          near = min(near, hypot(max(u, 0), max(v, 0)) + min(max(u, v), 0));
        }
        return near;
      };
    const add = (kind, d, x, turn = 0, size = 1) => put(kind, i, axis(d, x), turn - a, size, { seam: i, cap: /^(tree|landmark|arbor)/.test(kind) ? 300 : 150 });
    for (const d of seams) {
      add('landmark', d, 0);
      for (const s of [-1, 1])
        for (const e of [-1, 1]) {
          add('tree' + (e > 0 ? 1 : 0), d + e * 9, s * 9, r() * 6, 0.95);
          add('bed', d + e * 9, s * 9, i === 4 ? 0 : -PI / 2);
          add('bench', d + e * 9, s * 6.6, (-s * PI) / 2);
        }
    }
    let last = 0,
      turn = i;
    for (let d = 172; d < 850; d += 1) {
      if (d - last < 13 || seams.some((o) => abs(o - d) < 22)) continue;
      const free = min(room(d - 5), room(d), room(d + 5));
      if (free < 9 || d - last < 25) {
        // 窄處只種一棵樹，兩旁照樣走得過去。
        if (free > 5 && free < 9 && d - last > 15) {
          last = d - 6;
          add('tree' + (d % 2), d, 0, r() * 6, 0.9);
          add('bed', d, 0, i === 4 ? 0 : -PI / 2);
        }
        continue;
      }
      // 往前幾公尺還更寬就再走幾步。
      if (d + 4 < 850 && min(room(d - 1), room(d + 4), room(d + 9)) > free + 1.5) continue;
      last = d;
      // 花廊和水池輪流。
      add(turn++ % 2 ? 'basin' : 'arbor', d, 0);
      if (free < 12) continue;
      for (const s of [-1, 1]) {
        add('median' + (s > 0 ? 1 : 0), d, s * 7.2);
        add('lamp', d + s * 6.2, s * 3.6, (-s * PI) / 2);
        if (free > 17)
          for (const e of [-1, 1]) {
            add('tree' + (e > 0 ? 1 : 0), d + e * 6.5, s * 12.6, r() * 6, 0.9 + 0.12 * r());
            add('bed', d + e * 6.5, s * 12.6, i === 4 ? 0 : -PI / 2);
          }
        if (free > 17) add('bench', d, s * 12, (-s * PI) / 2);
      }
    }
  }
}
// 環路從大街口到第一條巷子這一段原本是空的。
function corners(put, r) {
  for (let i = 0; i < 5; i++)
    for (const d of [340, 640])
      for (const s of [-1, 1]) {
        const a = i * step,
          add = (kind, o, x, turn = 0, size = 1) =>
            put(kind, i, { x: (d + o) * sin(a) + s * x * cos(a), z: -(d + o) * cos(a) + s * x * sin(a) }, turn - a, size, { ring: d });
        add('median' + (s > 0 ? 1 : 0), 0, 33.5, PI / 2);
        for (const o of d === 340 ? [-8.6, 8.6] : [])
          for (const e of [-1, 1]) {
            add('tree' + (e > 0 ? 1 : 0), o, 33.5 + e * 6.3, r() * 6, 0.84 + 0.1 * r());
            add('bed', o, 33.5 + e * 6.3, i === 4 ? PI / 2 : 0, 0.95);
          }
      }
}
let made = null;
export function bowers() {
  if (made) return made;
  const list = [],
    r = random(43044),
    put = (kind, i, at, yaw, size = 1, extra = {}) => list.push({ kind, i, ...at, yaw, size, ...extra });
  for (const make of [climbers, plaza, swags, gardens, arbors, corners]) make(put, r);
  return (made = list);
}
