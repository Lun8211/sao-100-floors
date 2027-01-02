// 外港南岸：零件都在、整條路線走得通、欄杆擋得住。執行：node --test docs/demos/floor-015/south-quay.test.mjs
// ai_assisted: true · human_reviewed: true
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { southQuay, onSouthQuay, rockWalls } from './disc/south-quay.js';
import { addWalkTriangle, addCollider, deckAt, pushOut } from './disc/field.js';

const props = JSON.parse(readFileSync(new URL('./disc/data/props.json', import.meta.url)));
const extra = JSON.parse(readFileSync(new URL('./disc/data/solid.json', import.meta.url))).props;
const scene = JSON.parse(readFileSync(new URL('./disc/data/scene_market.json', import.meta.url)));
const thin = (e) => (e.length === 5 ? { k: 'cyl', c: [e[0], e[1]], r: e[2], y: [e[3], e[4]] } : { k: 'seg', a: [e[0], e[1]], b: [e[2], e[3]], t: e[4], y: [e[5], e[6]] });
const same = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0], market = [1, 0, 0, 450, 0, 1, 0, 0, 0, 0, 1, -720];
/** 與 placer 的登記方式相同 */
function solid({ c = [], w = [] }, m) {
  const s = Math.max(Math.hypot(m[0], m[8]), Math.hypot(m[2], m[10])), at = (x, z) => [m[0] * x + m[2] * z + m[3], m[8] * x + m[10] * z + m[11]];
  for (const o of c) {
    const [x, z] = at(...(o.c || o.a)), [x2, z2] = o.b ? at(...o.b) : [], y0 = m[7] + o.y[0] * s, y1 = m[7] + o.y[1] * s;
    addCollider({ x, z, ...(o.b && { x2, z2 }), r: (o.r ?? o.t) * s, y0, y1 });
  }
  for (const t of w) addWalkTriangle(...t.map(([x, y, z]) => { const [a, b] = at(x, z); return [a, m[7] + y * m[5], b]; }));
}
solid(scene, market);
solid({ c: southQuay.solid, w: southQuay.walk }, same);
// 遊戲裡這道碰撞沿著畫出來的岩面；高度資料不在主倉，這裡用同樣距離的平面岩壁代替
solid({ c: rockWalls((from, dir) => (-621.2 - from.z) / dir.z) }, same);
for (const [n, m] of southQuay.inst) solid({ c: [...(props[n]?.c || []), ...(extra[n] || []).map(thin)], w: props[n]?.w }, m);

/** 從東棧橋出發，每步 0.3 公尺，記下所有走得到的落腳點 */
const reach = (() => {
  const S = 0.3, seen = new Map(), queue = [[1440, -2305, 19.3]], out = [0, 0], key = (i, j, y) => `${i},${j},${Math.round(y / 3)}`;
  while (queue.length) {
    const [i, j, y] = queue.pop();
    for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const x = (i + a) * S, z = (j + b) * S, h = deckAt(x, z, y);
      if (h === -Infinity || Math.abs(h - y) > 0.62) continue;
      const k = key(i + a, j + b, h); if (seen.has(k)) continue;
      if (pushOut(x, z, h, 0.48, out)) continue;
      seen.set(k, [x, h, z]); queue.push([i + a, j + b, h]);
    }
  }
  return [...seen.values()];
})();
const near = (x, y, z, r = 1.2) => reach.some((p) => Math.hypot(p[0] - x, p[2] - z) < r && Math.abs(p[1] - y) < 0.7);

test('every part exists in the kit', () => {
  assert.deepEqual([...new Set(southQuay.inst.map(([n]) => n))].filter((n) => !props[n]), []);
  assert.ok(southQuay.inst.every(([, m]) => m.length === 12 && m.every(Number.isFinite)));
});

test('the pier leads across the bay to every part of the south shore', () => {
  for (const [name, x, y, z] of [
    ['bridge', 431.8, 19.3, -660], ['landing', 431.8, 19.3, -629], ['cargo yard', 412, 19.3, -627], ['narrow walk', 396, 19.3, -625],
    ['fish yard', 368, 19.3, -627.5], ['corner', 350, 19.3, -624.5], ['lookout', 344, 19.3, -646.8], ['upper houses', 397, 30.1, -626.4], ['upper west end', 385.2, 30.1, -625.8], ['hill stairs', 456.6, 26.6, -630.4]
  ]) assert.ok(near(x, y, z), name);
});

test('the whole quay counts as the market, so its people live in a safe zone', () => {
  assert.deepEqual(reach.filter(([, , z]) => z > -686 && z < -616).filter(([x, , z]) => !onSouthQuay(x, z)).slice(0, 3), []);
  assert.equal(onSouthQuay(400, -670), false);
  assert.equal(onSouthQuay(470, -640), false);
});

test('parts near a lamp are lit, parts away from one are not', () => {
  const lit = southQuay.inst.map(([, , ao, lamp]) => [ao, lamp]).flat();
  assert.ok(lit.every((v) => v >= 0 && v <= 1));
  const deck = southQuay.inst.filter(([n]) => n === 'plank_ramp').map(([, , , lamp]) => lamp);
  assert.ok(Math.max(...deck) > 0.15 && Math.min(...deck) < 0.12);
});

test('every rope is tied at both ends', () => {
  const ends = new Map(), key = (x, y, z) => [x, y, z].map((v) => Math.round(v * 5)).join();
  for (const [n, m] of southQuay.inst) if (n === 'rope_span') for (const t of [0, 1]) { const p = [m[3] + m[2] * t, m[7] + m[6] * t, m[11] + m[10] * t]; ends.set(key(...p), { p, n: (ends.get(key(...p))?.n || 0) + 1 }); }
  const near2 = (a, b) => Math.hypot(a[0] - b[0], a[2] - b[2]) < 0.35 && Math.abs(a[1] - b[1]) < 0.3, all = [...ends.values()];
  // 另一端可以接到別段欄杆、長橋、岩壁裡，或是樓梯與棧橋的出入口
  const mouth = [[425, -625.27], [425, -623.13], [457.6, -631.62], [457.6, -629.18], [419, -687], [423.4, -687], [338, -649]];
  const loose = all.filter((e) => e.n < 2 && !all.some((o) => o !== e && near2(o.p, e.p)) && !(e.p[2] > -613.6) && !(Math.abs(Math.abs(e.p[0] - 431.8) - 2.2) < 0.2 && e.p[2] < -632) && !mouth.some(([x, z]) => Math.hypot(e.p[0] - x, e.p[2] - z) < 0.4));
  assert.deepEqual(loose.map((e) => e.p.map((v) => +v.toFixed(1))), []);
});

test('nobody can step off a deck edge or the end of a pier', () => {
  const ends = [[421.2, -687], [431.8, -686], [396, -627.4], [373, -631.4], [346.5, -640], [342, -649], [420, -632.4], [441, -625]];
  const over = reach.filter(([x, y, z]) => y < 25 && (z > -621.4 || (z > -686.8 && z < -649.3 && Math.abs(x - 431.8) > 2.2) || (x < 429 && z > -648.8 && x > 346.7 && z < -632.6)));
  assert.deepEqual(over.slice(0, 3), []);
  assert.equal(ends.filter(([x, z]) => pushOut(x, z, 19.3, 0.35, [0, 0])).length, ends.length - 1, 'only the bridge mouth is open');
});

test('the bridge leaves room to pass a resident standing in the middle', () => {
  addCollider({ x: 431.8, z: -660, r: 0.4, y0: 19.3, y1: 21 });
  for (const x of [430.4, 433.2]) for (let z = -662; z < -658; z += 0.2) assert.equal(pushOut(x, z, 19.3, 0.48, [0, 0]), false, `${x} ${z}`);
});

test('residents stand on a deck, clear of walls and goods', () => {
  for (const p of southQuay.people) {
    assert.ok(Math.abs(deckAt(p.x, p.z, p.y) - p.y) < 0.05, p.id);
    assert.ok(near(p.x, p.y, p.z, 0.8), `${p.id} ${p.role} can be reached`);
  }
});
