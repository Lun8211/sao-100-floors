// 無需 GPU。花牆、小花園、花廊和跨巷彩布的位置：該靠牆的靠牆，該讓路的讓路。
import assert from 'node:assert/strict';
import { ARBOR, BASIN, HOOK, SWAG, VINE, bowers, wallAt } from './bower-plan.js';
import { step } from './layout.js';
import { lifeSolids } from './life-plan.js';
import { routes } from './passers-plan.js';
import { people, things } from './story.js';
import { index, streetsOfWard, town, townView, volumes } from './town-plan.js';
import { createGround, furnitureSolids, townSolids } from './walk.js';

const { cos, sin, hypot, abs, min, max } = Math;
const list = bowers(),
  of = (test) => list.filter((p) => test.test(p.kind));
assert.equal(bowers(), list, '每次都要拿到同一份，畫面和碰撞才對得上');
for (const p of list) assert([p.x, p.z, p.yaw, ...[p.size].flat()].every(Number.isFinite) && p.i >= 0 && p.i < 5, p.kind);

// 換到樓房自己的座標。
const inward = (q, p) => {
  const x = p.x - q.east,
    z = p.z - q.south;
  return [x * cos(q.angle) - z * sin(q.angle), x * sin(q.angle) + z * cos(q.angle)];
};
// 藤一定貼在自己那棟樓的側牆上，左右兩端都有牆。
let vines = 0;
for (const p of of(/^vine/)) {
  if (!p.lot) continue;
  const q = index.get(p.lot),
    e = Math.sign(inward(q, p)[0]);
  vines++;
  for (const t of [-1, 1]) {
    const x = (t * p.size[0] * VINE) / 2,
      [u, v] = inward(q, { x: p.x + x * cos(p.yaw), z: p.z - x * sin(p.yaw) });
    assert(abs(abs(u) - q.width / 2) < 0.05, p.lot + ' 的藤離開了牆面');
    assert(volumes(q).some((o) => abs(e * q.width * 0.5 - (o.x + (e * o.width) / 2)) < 0.05 && v > -q.depth / 2 && v < o.front + 0.01), p.lot + ' 的藤伸到牆外');
  }
}
assert(vines > 2500);
// 彩布的兩頭都繫在牆上，掛得夠高，人和跟隨鏡頭從底下過得去。
assert(HOOK - 1.45 > 3.4);
for (const p of of(/^swag/)) {
  for (const [t, a] of p.ends.entries()) {
    const x = (t * 2 - 1) * SWAG * p.size[0];
    assert(hypot(p.x + x * cos(p.yaw) - a.x, p.z - x * sin(p.yaw) - a.z) < 1e-6, '繩子沒有拉到牆邊');
    const held = town.some((q) => {
      if (q.type < 1 || q.type > 3 || hypot(q.east - a.x, q.south - a.z) > 16) return false;
      const [u, v] = inward(q, a);
      return (abs(abs(u) - q.width / 2) < 0.06 && abs(v) < q.depth / 2) || abs(v + q.depth / 2) < 0.06 || abs(v - (wallAt(q, u, HOOK) ?? 99)) < 0.06;
    });
    assert(held, '繩子沒有繫在牆上');
  }
}
// 落地的擺設不碰房屋，也不佔巷子和人走的路。
const standing = list.filter((p) => !/^(vine|swag)/.test(p.kind)),
  furniture = furnitureSolids(standing),
  touch = (o, x, z, pad) => {
    const dx = x - o.x,
      dz = z - o.z;
    return o.r ? hypot(dx, dz) < o.r + pad : hypot(max(0, abs(dx * o.c - dz * o.s) - o.hw), max(0, abs(dx * o.s + dz * o.c) - o.hd)) < pad;
  },
  cells = new Map();
for (const o of furniture)
  for (let a = Math.floor((o.x - 8) / 16); a <= Math.floor((o.x + 8) / 16); a++)
    for (let b = Math.floor((o.z - 8) / 16); b <= Math.floor((o.z + 8) / 16); b++) {
      const k = a + ',' + b;
      if (!cells.has(k)) cells.set(k, []);
      cells.get(k).push(o);
    }
const hit = (x, z, pad) => (cells.get(Math.floor(x / 16) + ',' + Math.floor(z / 16)) ?? []).find((o) => touch(o, x, z, pad));
assert(furniture.length > 3000);
const base = createGround({ footing: () => 0, solids: townSolids() });
const buried = [];
for (const o of furniture) {
  const spots = o.r ? [[0, 0], [o.r, 0], [-o.r, 0], [0, o.r], [0, -o.r]] : [-1, 0, 1].flatMap((a) => [-1, 0, 1].map((b) => [a * o.hw * o.c + b * o.hd * o.s, -a * o.hw * o.s + b * o.hd * o.c]));
  if (spots.some(([x, z]) => !base.free(o.x + x, o.z + z, 0.05))) buried.push(`${o.x.toFixed(0)},${o.z.toFixed(0)}`);
}
assert.equal(buried.length, 0, `${buried.length} 件擺設插進房屋或別的東西：${buried.slice(0, 12).join(' ')}`);
const clear = (x, z, pad, what) => {
  const o = hit(x, z, pad);
  assert(!o, `${what} 被擋住：${x.toFixed(1)}, ${z.toFixed(1)}`);
};
for (const road of streetsOfWard()) {
  // 斜邊旁的巷子會穿過空地中央，那裡四面都走得通，不必留一條線。
  const along = road.depth > road.width;
  for (let d = -road.depth / 2; d <= road.depth / 2; d += 1) {
    const r = road.r - (along ? d : 0),
      x = road.x,
      cx = road.east + d * sin(road.angle),
      cz = road.south + d * cos(road.angle);
    if (!along || r < 0 || abs(x) > r * Math.tan(step / 2) - 24) continue;
    clear(cx, cz, 0.8, '巷子');
  }
}
for (const o of routes) {
  const n = o.points.length;
  for (let k = 0; k < n - (o.loop ? 0 : 1); k++) {
    const [a, b] = [o.points[k], o.points[(k + 1) % n]],
      long = hypot(b[0] - a[0], b[1] - a[1]);
    for (let d = 0; d <= long; d += 0.8) clear(a[0] + ((b[0] - a[0]) * d) / long, a[1] + ((b[1] - a[1]) * d) / long, 0.5 + min(o.wide ?? 0, 0.8), '行人路線 ' + o.id);
  }
}
for (const p of [...people, ...things]) clear(p.x, p.z, 1.3, p.id ?? '擺設');
for (const o of lifeSolids()) clear(o.x, o.z, 0.9, '街上的東西');
for (const q of town) {
  const { eye } = townView(q);
  clear(eye[0], eye[2], 0.4, q.id + ' 的觀景點');
}
// 花廊從頭走到尾。
const whole = createGround({ footing: () => 0, solids: townSolids(standing) });
for (const p of of(/^arbor/))
  for (let v = -ARBOR.long / 2 - 1; v <= ARBOR.long / 2 + 1; v += 0.4) assert(whole.free(p.x + v * sin(p.yaw), p.z + v * cos(p.yaw), 0.6), '花廊中間走不過去');
console.log('花事通過：', of(/^vine/).length, '面花牆', of(/^swag/).length, '道彩布', of(/^arbor/).length, '座花廊', of(/^basin/).length, '座水池');
