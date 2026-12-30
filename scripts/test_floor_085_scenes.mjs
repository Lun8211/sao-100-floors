// 第 85 層流水迴廊與迷宮：畫出來的引道、踏階、樹幹，跟腳下的高度與碰撞逐公尺比對。
import test from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

registerHooks({ resolve: (name, ctx, next) => (name === 'three' ? { url: new URL('../docs/demos/floor-041/three.module.min.js', import.meta.url).href, shortCircuit: true } : next(name, ctx)) }); // 網頁的 importmap

const ROOT = '../docs/demos/floor-085/';
const T = await import('../docs/demos/floor-041/three.module.min.js');
const { NODES, PASSAGE, ROUTE, WAY, dirtShown, onPaving, heightAt } = await import(ROOT + 'data.js');
const { Collider } = await import(ROOT + 'collide.js');
const near = (a, b, tol, note) => assert.ok(Math.abs(a - b) <= tol, `${note}：${a} 應為 ${b}`);
const down = new T.Vector3(0, -1, 0), ray = new T.Raycaster();
const seen = (list, x, y) => { ray.set(new T.Vector3(x, 90, -y), down); return ray.intersectObjects(list, true)[0]?.point.y ?? null; };

// 腳下的高度登記在 ground.js 的模組裡，手機與桌機各載入一份
async function passage(low) {
  globalThis.__f085LowSpec = low;
  const G = await import(ROOT + 'ground.js'), { passagePath, STAIR } = await import(ROOT + 'set-pieces.js'), { buildTerrain, buildRoute } = await import(ROOT + 'nature.js');
  const col = new Collider(), first = PASSAGE.at(PASSAGE.head + 4, 0), top = heightAt(first.x, first.y) + 0.8, before = Object.fromEntries([-0.5, 0.5].map((o) => { const q = PASSAGE.at(PASSAGE.stair - 1, o); return [o, G.groundAt(q.x, q.y)]; }));
  G.layDeck(first.x, first.y, top, 4.05, 2.6, Math.atan2(PASSAGE.uy, PASSAGE.ux)); // 橋面（models.js）
  const path = passagePath({ ground: {} }, col, low, top), terrain = buildTerrain(low, new T.MeshBasicMaterial()), routes = buildRoute({}, low);
  return { low, name: low ? '手機' : '桌機', G, STAIR, col, path, terrain, routes, top, before };
}
const low = process.env.F085_LOW === '1', p = await passage(low);
// 手機的地形格距不同，另開一個行程整份再跑一次
if (!low) test('手機', () => { const env = { ...process.env, F085_LOW: '1' }; delete env.NODE_TEST_CONTEXT; const r = spawnSync(process.execPath, [fileURLToPath(import.meta.url)], { env, encoding: 'utf8' }); assert.equal(r.status, 0, r.stdout); });

test('踏階：腳下的高度跟畫出來的每一級一樣，四級走上 0.7 公尺', () => {
  const { G, STAIR, path, top, name } = p, heights = [];
  for (const o of [-1.7, -0.8, 0, 0.8, 1.7]) for (let i = 0; i < STAIR.steps; i++) for (const t of [0.05, 0.19, 0.33]) {
    const q = PASSAGE.at(PASSAGE.stair + i * STAIR.tread + t, o), h = seen([path], q.x, q.y); near(G.groundAt(q.x, q.y), h, 0.01, `${name} 第 ${i + 1} 級`); if (!o && t === 0.19) heights.push(h);
  }
  const foot = PASSAGE.at(PASSAGE.stair - 0.3, 0), h0 = G.groundAt(foot.x, foot.y); near(heights.at(-1), top, 1e-3, '最上一級跟橋面齊');
  [h0, ...heights].forEach((h, i, a) => { if (i) assert.ok(h - a[i - 1] > 0.1 && h - a[i - 1] < 0.24, `${name} 每級 ${(h - a[i - 1]).toFixed(3)}`); });
});

test('引道對準橋心、貼著地面，走上去的高度跟畫的一樣；兩側矮墩擋路，中間走得過', () => {
  const { G, STAIR, path, terrain, col, name } = p, { road, stair, head } = PASSAGE; let uneven = new Set();
  for (let s = road + 0.5; s < stair - 0.2; s += 0.7) {
    for (const o of [-1.6, -0.8, 0, 0.8, 1.6]) { const q = PASSAGE.at(s, o), h = seen([path], q.x, q.y); assert.ok(h !== null, `${name} 引道缺口 ${s},${o}`); near(G.groundAt(q.x, q.y), h, 0.05, `${name} 引道 ${s.toFixed(1)},${o}`); assert.ok(h > seen([terrain], q.x, q.y), `${name} 引道埋進地裡 ${s},${o}`); }
    let l = 0, r = 0; for (let o = 1.5; o < 2.6; o += 0.02) { const a = PASSAGE.at(s, o), b = PASSAGE.at(s, -o); if (seen([path], a.x, a.y) !== null) l = o; if (seen([path], b.x, b.y) !== null) r = o; } uneven.add(l.toFixed(1)); near(l, r, 0.55, '對準橋心');
  }
  assert.ok(uneven.size >= 3, '兩緣不齊');
  for (let s = road; s < head; s += 0.1) { const q = PASSAGE.at(s, 0); assert.ok(!col.blocked(q.x, q.y, 0.4), `${name} 路中央被擋 ${s}`); }
  for (const sg of [-1, 1]) { const q = PASSAGE.at(head - 0.8, sg * (STAIR.half + STAIR.pier / 2)), e = PASSAGE.at(head - 0.8, sg * (STAIR.half - 0.42)); assert.ok(col.blocked(q.x, q.y, 0.05), '墩子擋路'); assert.ok(!col.blocked(e.x, e.y, 0.4), '貼著墩子走'); assert.ok(seen([path], q.x, q.y) > p.top + 0.3, '墩子比橋面高'); }
});

test('橋旁不畫土路，引道南邊與橋北邊照舊；地圖與標記照看得到的路走', () => {
  const strips = p.routes.children?.length ? p.routes.children : [p.routes], vis = (x, y) => { ray.set(new T.Vector3(x, 90, -y), down); return ray.intersectObjects(strips, true).length > 0; };
  for (const q of ROUTE) { const [s, o] = PASSAGE.to(q.x, q.y); if (Math.abs(o) > 20 || s < 60 || s > PASSAGE.tail + 60) continue; if (s > PASSAGE.road + 8 && s < PASSAGE.tail - 8) { assert.equal(dirtShown(q.x, q.y), 0); assert.ok(!vis(q.x, q.y), `土路還在 ${s}`); } if (s < PASSAGE.road - 6) assert.equal(dirtShown(q.x, q.y), 1); }
  assert.ok(ROUTE.filter((q) => dirtShown(q.x, q.y) < 1).length <= 8, '只有這一段');
  for (let s = PASSAGE.road + 1; s < PASSAGE.tail; s += 3) { const q = PASSAGE.at(s, 0); assert.ok(onPaving(q.x, q.y)); const d = Math.min(...WAY.slice(1).map((b, i) => { const a = WAY[i], dx = b.x - a.x, dy = b.y - a.y, t = Math.max(0, Math.min(1, ((q.x - a.x) * dx + (q.y - a.y) * dy) / (dx * dx + dy * dy))); return Math.hypot(a.x + dx * t - q.x, a.y + dy * t - q.y); })); assert.ok(d < 1.2, `標記離橋心 ${d.toFixed(1)} 公尺 s=${s}`); }
  const n = NODES.find((q) => q.id === 'passage'); assert.ok(onPaving(n.x, n.y));
});
