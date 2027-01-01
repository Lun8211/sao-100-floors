// 平面與動作的規則檢查。node --test tests/
import test from 'node:test';
import assert from 'node:assert/strict';
import { SHAPES, BLOCKS, TOMBS, LAMPS, GUARDS, PLACES, TERRACE, within } from '../scene/castle-map.mjs';
// 和 core/build.mjs 的 walkable 同一套算法的入口：build.mjs 要用 three，這裡用最小替身載入
import { register } from 'node:module';
register(
  'data:text/javascript,' +
    encodeURIComponent(
      `export async function resolve(s, c, n) { if (s === 'three') return { url: 'data:text/javascript,export class Vector3{} export class Matrix4{} export class Quaternion{} export class Euler{}', shortCircuit: true }; const m = /^((?:\\.\\.\\/)+)(demos|shared)\\/(.*)$/.exec(s); if (m && c.parentURL?.includes('/self-docs/prototypes/')) return n(new URL('docs/' + m[2] + '/' + m[3], c.parentURL.split('self-docs/')[0]).href, c); return n(s, c); }`,
    ),
  import.meta.url,
);
const { walkable } = await import('../core/build.mjs'),
  area = walkable(SHAPES, BLOCKS);
const reach = (from, to) => {
  const key = (x, z) => x + ',' + z,
    seen = new Set(),
    q = [from.map(Math.round)];
  while (q.length) {
    const [x, z] = q.pop(),
      k = key(x, z);
    if (seen.has(k)) continue;
    seen.add(k);
    for (const [a, b] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ])
      if (area.inside(x + a, z + b, 0.35)) q.push([x + a, z + b]);
  }
  return seen.has(key(...to.map(Math.round)));
};
// 平台上的位置：從正南往東幾度、離城中心幾公尺
const spot = (deg, r) => [TERRACE.x + Math.sin((deg * Math.PI) / 180) * r, TERRACE.z + Math.cos((deg * Math.PI) / 180) * r];
test('南門外平台：沿著護欄從東端走到西端，主根底下過得去', () => {
  for (const r of [220.5, 222, 224]) {
    const p = Object.fromEntries(['x', 'z'].map((k, i) => [k, spot(62, r)[i]]));
    for (let d = 62; d >= -62; d -= 0.1) {
      const [x, z] = spot(d, r);
      Object.assign(p, { x, z });
      area.limit(p);
      // 亭子在正中間，望遠鏡與燈架會讓開一點，其餘不能被推走
      assert.ok(Math.hypot(p.x - x, p.z - z) < 1.3, `${d.toFixed(1)} 度、${r}`);
    }
  }
});
test('不可以超過護欄：往雲海走，停在護欄前面；亭子裡也走不出去', () => {
  for (let d = -64; d <= 64; d += 0.5) {
    const [x, z] = spot(d, 222),
      p = { x, z };
    for (let i = 0; i < 200; i++) {
      p.x += Math.sin((d * Math.PI) / 180) * 0.13;
      p.z += Math.cos((d * Math.PI) / 180) * 0.13;
      area.limit(p);
    }
    const r = Math.hypot(p.x - TERRACE.x, p.z - TERRACE.z);
    assert.ok(r < TERRACE.rail - 0.3 || (Math.abs(p.x) < 2.7 && p.z < 547.8), `${d} 度走到 ${r.toFixed(2)}`);
  }
  // 兩頭也有護欄
  for (const s of [-1, 1]) {
    const p = { x: spot(s * 63, 220)[0], z: spot(s * 63, 220)[1] };
    for (let i = 0; i < 200; i++) {
      p.x += s * 0.1;
      p.z -= 0.1;
      area.limit(p);
    }
    assert.ok(Math.abs(Math.atan2(p.x - TERRACE.x, p.z - TERRACE.z)) < TERRACE.half, '沒有從兩頭走出去');
  }
});
test('從階梯出口走得到每個地點', () => {
  for (const [n, p] of Object.entries({
    廣場: [0, 340],
    北門: [0, 121],
    鍛造區: [-120, 320],
    墓園: [95, 210],
    望台: [50, 503],
    暖廳前庭: [-29, 258],
    暖廳門前: [-19, 223],
    平台東端: spot(62, 222),
    平台西端: spot(-62, 222),
  }))
    assert.ok(reach([0, 536], p), n);
});
test('走出邊界會被推回範圍內', () => {
  for (let i = 0; i < 4000; i++) {
    const p = { x: Math.sin(i * 12.9) * 160, z: 320 + Math.sin(i * 78.2) * 220 };
    area.limit(p);
    assert.ok(area.inside(p.x, p.z, 0.3), `${p.x},${p.z}`);
  }
});
test('從兩側慢慢走，不會穿過障礙', () => {
  for (const [x, z, r] of BLOCKS)
    for (let a = 0; a < 6.28; a += 0.5) {
      const p = { x: x + Math.cos(a) * (r + 1), z: z + Math.sin(a) * (r + 1) };
      area.limit(p);
      for (let i = 0; i < 40; i++) {
        p.x += (x - p.x) * 0.05;
        p.z += (z - p.z) * 0.05;
        area.limit(p);
      }
      assert.ok(Math.hypot(p.x - x, p.z - z) >= r + 0.1, `${x},${z}`);
    }
});
test('望台走上去會變高，而且沒有落差超過 30 公分', () => {
  let y = area.stand(6, 497);
  assert.equal(y, 0);
  for (let x = 6; x < 60; x += 0.5) {
    const n = area.stand(x, 497);
    assert.ok(Math.abs(n - y) < 0.3, 'x=' + x);
    y = n;
  }
  assert.equal(y, 7);
});
test('十二座碑：六座刻字、六座空白；燈與守軍都不擋在路中央', () => {
  assert.equal(TOMBS.length, 12);
  assert.equal(TOMBS.filter(t => t.carved).length, 6);
  for (const [x, z] of LAMPS) if (Math.abs(x) < 7 && (z > 352 || z < 288)) assert.ok(Math.abs(x) > 4.5);
  for (const [x, z] of GUARDS) assert.ok(area.inside(x, z), `${x},${z}`);
});
test('地名：平台、階梯出口、南大街各是各的', () => {
  const at = (x, z) => PLACES.find(([id]) => within(SHAPES.find(s => s.id === id), x, z))?.[1];
  assert.equal(at(...spot(40, 222)), 'w.terrace');
  assert.equal(at(...spot(-40, 206)), 'w.terrace');
  assert.equal(at(0, 540), 'w.stairs');
  assert.equal(area.stand(0, 544), 0.3, '站在亭子的地板上，腳沒有陷進去');
  assert.equal(area.stand(0, 535), 0);
  assert.equal(at(0, 460), 'w.southStreet');
  assert.equal(at(...spot(66, 222)), undefined);
});
test('每個形狀都有地名', () => {
  const ids = new Set(PLACES.map(p => p[0]));
  for (const s of SHAPES) if (!['gate', 'step'].includes(s.id)) assert.ok(ids.has(s.id), s.id);
});
