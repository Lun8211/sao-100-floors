// 第 85 層流水迴廊與迷宮：畫出來的引道、踏階、樹幹，跟腳下的高度與碰撞逐公尺比對。
import test from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { readFileSync } from 'node:fs';

registerHooks({ resolve: (name, ctx, next) => (name === 'three' ? { url: new URL('../docs/demos/floor-041/three.module.min.js', import.meta.url).href, shortCircuit: true } : next(name, ctx)) }); // 網頁的 importmap

const ROOT = '../docs/demos/floor-085/';
const T = await import('../docs/demos/floor-041/three.module.min.js');
const { NODES, MAZE_TREES, routeDist, PASSAGE, NORTH_PATH, northPathDist, ROUTE, WAY, dirtShown, onPaving, heightAt } = await import(ROOT + 'data.js');
const { Collider } = await import(ROOT + 'collide.js');
const near = (a, b, tol, note) => assert.ok(Math.abs(a - b) <= tol, `${note}：${a} 應為 ${b}`);
const down = new T.Vector3(0, -1, 0), ray = new T.Raycaster();
const seen = (list, x, y) => { ray.set(new T.Vector3(x, 90, -y), down); return ray.intersectObjects(list, true)[0]?.point.y ?? null; };

// 腳下的高度登記在 ground.js 的模組裡，手機與桌機各載入一份
async function passage(low) {
  globalThis.__f085LowSpec = low;
  const G = await import(ROOT + 'ground.js'), { passagePath, STAIR } = await import(ROOT + 'set-pieces.js'), { buildTerrain, buildRoute } = await import(ROOT + 'nature.js');
  const col = new Collider(), tops = [PASSAGE.head + 4, PASSAGE.tail - 4].map((s) => { const q = PASSAGE.at(s, 0), top = heightAt(q.x, q.y) + 0.8; G.layDeck(q.x, q.y, top, 4.05, 2.6, Math.atan2(PASSAGE.uy, PASSAGE.ux)); return top; }); // 頭尾兩節橋面（models.js）
  const path = passagePath({ ground: {} }, col, low, ...tops), terrain = buildTerrain(low, new T.MeshBasicMaterial()), routes = buildRoute({}, low);
  // 兩頭的踏階：foot 腳下、deck 橋面邊緣、up 往橋上走的方向
  const ends = [{ side: '南', foot: PASSAGE.stair, deck: PASSAGE.head, up: 1, top: tops[0] }, { side: '北', foot: PASSAGE.foot, deck: PASSAGE.tail, up: -1, top: tops[1] }];
  return { low, name: low ? '手機' : '桌機', G, STAIR, col, path, terrain, routes, ends };
}
const low = process.env.F085_LOW === '1', p = await passage(low);
// 手機的地形格距不同，另開一個行程整份再跑一次
if (!low) test('手機', () => { const env = { ...process.env, F085_LOW: '1' }; delete env.NODE_TEST_CONTEXT; const r = spawnSync(process.execPath, [fileURLToPath(import.meta.url)], { env, encoding: 'utf8' }); assert.equal(r.status, 0, r.stdout); });

test('橋兩頭的踏階：腳下的高度跟畫出來的每一級一樣，四級走上橋面', () => {
  const { G, STAIR, path, ends } = p;
  for (const { side, foot, up, top } of ends) {
    const name = `${p.name}${side}邊`, heights = [];
    for (const o of [-1.7, -0.8, 0, 0.8, 1.7]) for (let i = 0; i < STAIR.steps; i++) for (const t of [0.05, 0.19, 0.33]) {
      const q = PASSAGE.at(foot + up * (i * STAIR.tread + t), o), h = seen([path], q.x, q.y); near(G.groundAt(q.x, q.y), h, 0.01, `${name} 第 ${i + 1} 級`); if (!o && t === 0.19) heights.push(h);
    }
    const g = PASSAGE.at(foot - up * 0.3, 0), h0 = G.groundAt(g.x, g.y); near(heights.at(-1), top, 1e-3, `${name} 最上一級跟橋面齊`);
    [h0, ...heights].forEach((h, i, a) => { if (i) assert.ok(h - a[i - 1] > 0.1 && h - a[i - 1] < 0.24, `${name} 每級 ${(h - a[i - 1]).toFixed(3)}`); });
  }
});

test('北邊的石板路：從踏階彎回土路，貼著地面、踩得到、沒有缺口', () => {
  const { G, path, terrain, routes, col, name } = p, all = NORTH_PATH, joint = all.at(-1); near(routeDist(joint.x, joint.y), 0, 0.01, '接在土路中央'); assert.equal(dirtShown(joint.x, joint.y), 1);
  assert.ok(PASSAGE.to(all[0].x, all[0].y)[1] < 1e-9, '從踏階正中央開始');
  for (let i = 1; i < all.length; i++) { const a = all[i - 1], b = all[i], L = Math.hypot(b.x - a.x, b.y - a.y), nx = -(b.y - a.y) / L, ny = (b.x - a.x) / L;
    if (i > 1) { const z = all[i - 2], turn = Math.acos(((a.x - z.x) * (b.x - a.x) + (a.y - z.y) * (b.y - a.y)) / L / Math.hypot(a.x - z.x, a.y - z.y)); assert.ok(turn < 0.45, `${name} 急彎 ${turn.toFixed(2)}`); }
    for (const t of [0.03, 0.5, 0.97]) for (const o of [-1.4, -0.7, 0, 0.7, 1.4]) { const x = a.x + (b.x - a.x) * t + nx * o, y = a.y + (b.y - a.y) * t + ny * o, s = PASSAGE.to(x, y)[0]; if (s < PASSAGE.foot + 0.05 || (i === all.length - 1 && t > 0.9)) continue;
      const h = seen([path], x, y); assert.ok(h !== null, `${name} 石板路缺口 ${s.toFixed(1)},${o}`); near(G.groundAt(x, y), h, 0.05, `${name} 石板路 ${s.toFixed(1)},${o}`); assert.ok(h > seen([terrain], x, y), `${name} 石板路埋進地裡 ${s.toFixed(1)},${o}`); assert.ok(onPaving(x, y)); assert.ok(!col.blocked(x, y, 0.4), `${name} 路上被擋 ${s.toFixed(1)},${o}`); } }
  const strips = routes.children?.length ? routes.children : [routes], end = PASSAGE.at(PASSAGE.join + 4, 0), after = ROUTE.find((q) => PASSAGE.to(q.x, q.y)[0] > PASSAGE.join && Math.abs(PASSAGE.to(q.x, q.y)[1]) < 60); assert.equal(northPathDist(end.x, end.y) < 2, false);
  for (let t = 0; t < 1; t += 0.1) assert.ok(seen(strips, joint.x + (after.x - joint.x) * t, joint.y + (after.y - joint.y) * t) !== null, `${name} 接口以後沒有土路 ${t.toFixed(1)}`);
});

test('引道對準橋心、貼著地面，走上去的高度跟畫的一樣；兩側矮墩擋路，中間走得過', () => {
  const { G, STAIR, path, terrain, col, name } = p, { road, stair, head } = PASSAGE; let uneven = new Set();
  for (let s = road + 0.5; s < stair - 0.2; s += 0.7) {
    for (const o of [-1.6, -0.8, 0, 0.8, 1.6]) { const q = PASSAGE.at(s, o), h = seen([path], q.x, q.y); assert.ok(h !== null, `${name} 引道缺口 ${s},${o}`); near(G.groundAt(q.x, q.y), h, 0.05, `${name} 引道 ${s.toFixed(1)},${o}`); assert.ok(h > seen([terrain], q.x, q.y), `${name} 引道埋進地裡 ${s},${o}`); }
    let l = 0, r = 0; for (let o = 1.5; o < 2.6; o += 0.02) { const a = PASSAGE.at(s, o), b = PASSAGE.at(s, -o); if (seen([path], a.x, a.y) !== null) l = o; if (seen([path], b.x, b.y) !== null) r = o; } uneven.add(l.toFixed(1)); near(l, r, 0.55, '對準橋心');
  }
  assert.ok(uneven.size >= 3, '兩緣不齊');
  for (const [from, to] of [[road, head], [PASSAGE.tail, PASSAGE.foot]]) for (let s = from; s < to; s += 0.1) { const q = PASSAGE.at(s, 0); assert.ok(!col.blocked(q.x, q.y, 0.4), `${name} 路中央被擋 ${s}`); }
  for (const { side, deck, up, top } of p.ends) for (const sg of [-1, 1]) { const q = PASSAGE.at(deck - up * 0.8, sg * (STAIR.half + STAIR.pier / 2)), e = PASSAGE.at(deck - up * 0.8, sg * (STAIR.half - 0.42)); assert.ok(col.blocked(q.x, q.y, 0.05), `${side} 墩子擋路`); assert.ok(!col.blocked(e.x, e.y, 0.4), `${side} 貼著墩子走`); assert.ok(seen([path], q.x, q.y) > top + 0.3, `${side} 墩子比橋面高`); }
});

test('土路與石窟路面貼著地形：草地不凸出來，路面也不懸空', () => {
  const { G, routes, name } = p, a = [0, 1, 2].map(() => new T.Vector3()), q = new T.Vector3(); let worst = 1, high = 0;
  for (const { geometry: g } of routes.children) for (let t = 0; t < g.index.count; t += 3) {
    a.forEach((v, k) => v.fromBufferAttribute(g.attributes.position, g.index.getX(t + k)));
    for (let i = 0; i <= 8; i++) for (let j = 0; i + j <= 8; j++) { q.set(0, 0, 0).addScaledVector(a[0], i / 8).addScaledVector(a[1], j / 8).addScaledVector(a[2], 1 - (i + j) / 8); const up = q.y - G.terrainAt(q.x, -q.z); worst = Math.min(worst, up); high = Math.max(high, up); }
  }
  assert.ok(worst > 0.01 && high < 0.25, `${name} 離地 ${worst.toFixed(3)} 到 ${high.toFixed(3)}`); // 手機在兩種地形格距交界處最高
});

test('橋旁不畫土路，兩邊石板路以外照舊；地圖與標記照看得到的路走', () => {
  const strips = p.routes.children?.length ? p.routes.children : [p.routes], vis = (x, y) => { ray.set(new T.Vector3(x, 90, -y), down); return ray.intersectObjects(strips, true).length > 0; };
  for (const q of ROUTE) { const [s, o] = PASSAGE.to(q.x, q.y); if (Math.abs(o) > 20 || s < 60 || s > PASSAGE.tail + 60) continue; if (s > PASSAGE.road + 8 && s < PASSAGE.tail - 8) { assert.equal(dirtShown(q.x, q.y), 0); assert.ok(!vis(q.x, q.y), `土路還在 ${s}`); } if (s < PASSAGE.road - 6 || s > PASSAGE.join) assert.equal(dirtShown(q.x, q.y), 1); }
  assert.ok(ROUTE.filter((q) => dirtShown(q.x, q.y) < 1).length <= 8, '只有這一段');
  const walk = []; for (let s = PASSAGE.road + 1; s < PASSAGE.foot; s += 3) walk.push(PASSAGE.at(s, 0));
  for (const q of [...walk, ...NORTH_PATH]) { const s = PASSAGE.to(q.x, q.y)[0]; assert.ok(onPaving(q.x, q.y)); const d = Math.min(...WAY.slice(1).map((b, i) => { const a = WAY[i], dx = b.x - a.x, dy = b.y - a.y, t = Math.max(0, Math.min(1, ((q.x - a.x) * dx + (q.y - a.y) * dy) / (dx * dx + dy * dy))); return Math.hypot(a.x + dx * t - q.x, a.y + dy * t - q.y); })); assert.ok(d < 1.2, `標記離橋心 ${d.toFixed(1)} 公尺 s=${s}`); }
  const n = NODES.find((q) => q.id === 'passage'); assert.ok(onPaving(n.x, n.y));
});

// 從 env.glb 取一種樹的樹幹（不含葉片卡；套件節點都沒有變換）
function trunkOf(kind) {
  const buf = readFileSync(new URL(`${ROOT}models/env/${low ? 'env_low' : 'env'}.glb`, import.meta.url)), n = buf.readUInt32LE(12), j = JSON.parse(buf.toString('utf8', 20, 20 + n)), bin = 28 + n, pos = [];
  const read = (i) => { const a = j.accessors[i], v = j.bufferViews[a.bufferView], at = bin + (v.byteOffset || 0) + (a.byteOffset || 0), w = a.type === 'VEC3' ? 3 : 1, size = { 5126: 4, 5125: 4, 5123: 2 }[a.componentType], st = v.byteStride || w * size; return (k, c = 0) => { const o = at + k * st + c * size; return a.componentType === 5126 ? buf.readFloatLE(o) : size === 4 ? buf.readUInt32LE(o) : buf.readUInt16LE(o); }; };
  const walk = (i) => { const o = j.nodes[i]; if (o.mesh !== undefined) for (const p of j.meshes[o.mesh].primitives) { if (!/env85_main/.test(j.materials[p.material]?.name)) continue; const P = read(p.attributes.POSITION), I = read(p.indices); for (let t = 0; t < j.accessors[p.indices].count; t++) for (let c = 0; c < 3; c++) pos.push(P(I(t), c)); } (o.children || []).forEach(walk); };
  walk(j.nodes.findIndex((o) => o.name === kind)); const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); return g;
}
test('迷宮的樹：碰撞貼著畫出來的樹幹，正路上沒有樹', async () => {
  const { standTree } = await import(ROOT + 'dress.js'), { surfaceAt } = await import(ROOT + 'nature.js'), geo = { tree_twist: trunkOf('tree_twist'), tree_oak: trunkOf('tree_oak') };
  assert.ok(MAZE_TREES.length >= 28 && MAZE_TREES.filter((t) => t.kind === 'tree_twist').length >= 18);
  for (const t of MAZE_TREES) {
    const road = routeDist(t.x, t.y), note = `${p.name} ${t.kind} ${t.x.toFixed(0)},${t.y.toFixed(0)}`; assert.ok(road >= 5 && (t.kind === 'tree_oak' || road >= 16 || t === MAZE_TREES[0]), `${note} 離路 ${road.toFixed(1)}`);
    const col = new Collider(), m = new T.Mesh(geo[t.kind], new T.MeshBasicMaterial({ side: T.DoubleSide })); m.matrixAutoUpdate = false; m.matrix.copy(standTree(col, geo[t.kind], { ...t, sy: t.s, h: surfaceAt(t.x, t.y) - 0.25 })); m.updateMatrixWorld(true);
    const g = p.G.groundAt(t.x, t.y), at = geo[t.kind].attributes.position, v = [0, 1, 2].map(() => new T.Vector3()), body = []; // body：身體高度那一段樹幹表面的點（平面座標）
    for (let i = 0; i < at.count; i += 3) { v.forEach((q, k) => q.fromBufferAttribute(at, i + k).applyMatrix4(m.matrix)); for (let a = 0; a <= 8; a++) for (let b = 0; a + b <= 8; b++) { const w = [8 - a - b, a, b].map((n) => n / 8), c = ['x', 'y', 'z'].map((n) => v[0][n] * w[0] + v[1][n] * w[1] + v[2][n] * w[2]); if (c[1] > g + 0.4 && c[1] < g + 1.6) body.push([c[0], -c[2]]); } }
    for (let i = 0; i < 24; i++) { const a = i / 24 * Math.PI * 2, dx = Math.cos(a), dy = Math.sin(a), R = 5; let drawn = R; for (let h = 0.5; h <= 1.5; h += 0.1) { ray.set(new T.Vector3(t.x + dx * R, g + h, -(t.y + dy * R)), new T.Vector3(-dx, 0, dy)); const hit = ray.intersectObject(m)[0]; if (hit) drawn = Math.min(drawn, hit.distance); }
      let edge = 0; while (edge < R && !col.blocked(t.x + dx * (R - edge), t.y + dy * (R - edge), 0.005)) edge += 0.01;
      assert.ok(drawn < R && edge < R, `${note} 沒有碰撞`); assert.ok(edge - drawn < 0.12, `${note} 人陷進樹幹 ${(edge - drawn).toFixed(2)}`); const ex = t.x + dx * (R - edge), ey = t.y + dy * (R - edge), away = Math.min(...body.map((q) => Math.hypot(q[0] - ex, q[1] - ey))); assert.ok(away < 0.4, `${note} 離樹幹 ${away.toFixed(2)} 公尺就被擋`); }
  }
});

test('迷宮的淺溝：貼著地面，不浮起來也不埋進去', async () => {
  const { brook } = await import(ROOT + 'places.js'), at = brook().attributes.position; assert.ok(at.count / 3 < 800); let lo = 9, hi = -9;
  for (let i = 0; i < at.count; i += 3) for (let u = 0; u <= 1; u += 0.25) for (let v = 0; u + v <= 1; v += 0.25) { const q = [0, 1, 2].map((c) => at.getComponent(i, c) * (1 - u - v) + at.getComponent(i + 1, c) * u + at.getComponent(i + 2, c) * v), d = q[1] - p.G.terrainAt(q[0], -q[2]); lo = Math.min(lo, d); hi = Math.max(hi, d); }
  assert.ok(lo > 0 && hi < 0.16, `${p.name} 離地 ${lo.toFixed(3)}～${hi.toFixed(3)}`);
});

test('迷宮的地標：從路上看過去整棵用近景模型，不停在遠近交接的鏤空裡', async () => {
  const pen = new Proxy({}, { get: () => () => pen, set: () => true }); globalThis.document ??= { createElement: () => ({ getContext: () => pen }) }; // 接地陰影的貼圖只在瀏覽器畫
  const { Trees } = await import(ROOT + 'dress.js'), box = new T.BoxGeometry(1, 1, 1), mat = new T.MeshLambertMaterial(), assets = {};
  for (const k of ['tree_pine', 'tree_oak', 'tree_twist']) { assets[k] = { parts: { main: box } }; assets[`${k}_card`] = { parts: { card: box } }; }
  const trees = new Trees(new T.Scene(), { assets, mats: { main: mat, card: mat } }, low, new Collider()), t = MAZE_TREES[0], kind = trees.kinds.find((k) => k.arr.some((q) => q.x === t.x && q.y === t.y)), m = new T.Matrix4();
  const has = (im) => { for (let i = 0; i < im.count; i++) { im.getMatrixAt(i, m); if (Math.abs(m.elements[12] - t.x) < 0.01 && Math.abs(m.elements[14] + t.y) < 0.01) return true; } return false; };
  const from = (d) => { const c = new T.PerspectiveCamera(60, 1, 0.1, 900); c.position.set(t.x - d * 0.6, 9, -(t.y - d * 0.8)); c.lookAt(t.x, 9, -t.y); trees.last.set(1e9, 0, 0); for (let i = 0; i < 4; i++) trees.update(c, 400); return [has(kind.near[0]), has(kind.far[0])]; };
  const band = low ? 32 : 70; for (const d of [8, 20, band - 6, band * 1.4]) assert.deepEqual(from(d), [true, false], `${p.name} ${d} 公尺`);
  assert.deepEqual(from(band * t.s + 20), [false, true], `${p.name} 遠處用卡片`);
});

test('放大的樹：樹冠每一團內芯各自往自己的中心收', async () => {
  const { toCores, mergeGeos } = await import(ROOT + 'dress.js'), at = [new T.Vector3(2, 5, 0), new T.Vector3(2.8, 5.5, 0.4)]; // 兩團疊在一起，也不能混成一團
  const g = mergeGeos(at.map((c) => new T.SphereGeometry(1, 12, 8).translate(...c.toArray()))), to = toCores(g), half = g.attributes.position.count / 2;
  for (let i = 0; i < half * 2; i++) { const c = new T.Vector3().fromBufferAttribute(g.attributes.position, i).add(new T.Vector3().fromArray(to, i * 3)); assert.ok(c.distanceTo(at[i < half ? 0 : 1]) < 1e-3, `頂點 ${i}`); }
});
