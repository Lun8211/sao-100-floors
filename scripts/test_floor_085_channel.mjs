// 第 85 層水流機關房的主槽：畫出來的水、槽底與石脊，跟擋路的範圍、腳下的高度逐公尺比對。
import test from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';

registerHooks({ resolve: (name, ctx, next) => (name === 'three' ? { url: new URL('../docs/demos/floor-041/three.module.min.js', import.meta.url).href, shortCircuit: true } : next(name, ctx)) }); // 網頁的 importmap

const ROOT = '../docs/demos/floor-085/';
const T = await import('../docs/demos/floor-041/three.module.min.js');
const { NODES, landing, walkable } = await import(ROOT + 'data.js');
const { Quest, parseSave, freshState, SLUICE, SPOTS, onRidge } = await import(ROOT + 'quest.js');
const { floorAt, groundAt, canClimb } = await import(ROOT + 'ground.js');
const { Collider } = await import(ROOT + 'collide.js');
const { CHANNEL, CURB, CULVERT, MOUTH: M, Channel, culverts, curbs, inChannel, atChannel } = await import(ROOT + 'channel.js');
const { buildTerrain, buildRoute } = await import(ROOT + 'nature.js');
const { buildCave } = await import(ROOT + 'places.js');
const { mapWorld } = await import(ROOT + 'map-world.js');

const { halfW: W, halfLen: L } = SLUICE, BODY = 0.4; // M：槽口半長，L：擋路範圍的半長，中間是兩端的涵洞
function room(low) {
  globalThis.__f085LowSpec = low;
  const scene = new T.Scene(), col = new Collider(), terrain = buildTerrain(low, new T.MeshBasicMaterial()), routes = buildRoute({}, low);
  scene.add(terrain, routes); buildCave(scene, col, null, terrain.userData.cut); const channel = new Channel(scene, col);
  scene.updateMatrixWorld(true);
  const solid = [terrain, scene.getObjectByName('cave'), channel.ridge], ray = new T.Raycaster();
  // 從上往下看到的實心面與它的高度；看不到東西時是 null
  const seen = (a, b, list = solid) => { const q = atChannel(a, b); ray.set(new T.Vector3(q.x, 90, -q.y), new T.Vector3(0, -1, 0)); scene.updateMatrixWorld(true); return ray.intersectObjects(list, true)[0]?.point.y ?? null; };
  const ok = (x, y) => walkable(x, y) && !col.blocked(x, y, BODY), free = (a, b) => { const q = atChannel(a, b); return ok(q.x, q.y); };
  return { low, scene, col, channel, routes, seen, ok, free };
}
const rooms = [room(false), room(true)], each = (run) => { for (const r of rooms) { globalThis.__f085LowSpec = r.low; run(r, r.low ? '手機' : '桌機'); } };
const near = (a, b, tol, note) => assert.ok(Math.abs(a - b) <= tol, `${note}：${a} 應為 ${b}`);

test('槽口裡看得到槽底，岸邊看到的地面就是腳下的高度', () => each((r, name) => {
  r.channel.set(false, true);
  for (let b = -M + 0.05; b < M - 0.02; b += 0.45) for (const a of [-2.5, -1.5, 0, 1.5, 2.5]) if (Math.abs(b) > CHANNEL.ridge + 0.01) near(r.seen(a, b), CHANNEL.bed, 0.01, `${name} 槽底 ${a},${b.toFixed(2)}`);
  for (let b = -L - 1; b <= L + 1; b += 0.5) for (const a of [-4.5, -3.4, -3.02, 3.02, 3.4, 4.5]) { const q = atChannel(a, b); if (Math.abs(r.seen(a, b) - floorAt(q.x, q.y)) > 0.02) assert.ok(r.seen(a, b) > CHANNEL.rim + 1, `${name} 岸邊 ${a},${b}：看到 ${r.seen(a, b)}，站在 ${floorAt(q.x, q.y)}`); }
  for (let b = -M + 0.1; b < M; b += 0.4) for (let a = -2.9; a < 3; a += 0.4) assert.equal(r.seen(a, b, [r.routes]), null, `${name} 路面橫在水上 ${a},${b}`);
}));

test('擋路的邊就是看得見的邊：未退水整條擋，退水後只留石脊的寬度', () => each((r, name) => {
  const edge = (from, dir, b) => { let a = from; while (r.free(a + dir * 0.005, b) && Math.abs(a) > 0.01) a += dir * 0.005; return Math.abs(a); };
  for (const open of [false, true]) {
    r.channel.set(open, true);
    for (const b of [-8, -6, -4, -2, 2, 4, 6, 8]) for (const [from, dir] of [[-4.4, 1], [4.4, -1]]) if (r.free(from, b)) near(edge(from, dir, b) - BODY, W, 0.011, `${name} ${open ? '退水後' : '退水前'} b=${b}`);
    assert.equal(r.free(0, 0), open, `${name} 石脊`); assert.equal(r.free(-3, 0), open); assert.equal(r.free(0, 5), false);
  }
  const box = new T.Box3().setFromBufferAttribute(r.channel.ridge.geometry.attributes.position);
  near(box.max.x, CHANNEL.ridge, 1e-6, '石脊半寬'); near(box.max.z, W, 0.021, '石脊長');
  let side = 0; while (r.free(0, side + 0.005)) side += 0.005; near(side + BODY, box.max.x, 0.011, `${name} 身體貼到石脊邊`);
  for (let a = -W + 0.02; a < W; a += 0.2) for (let b = -side; b <= side; b += 0.2) { const q = atChannel(a, b); near(r.seen(a, b), groundAt(q.x, q.y), Math.min(...[-1, 1, 3, -3].map((k) => Math.abs(Math.abs(a) - Math.abs(k)))) < 0.06 ? 0.06 : 0.005, `${name} 石脊頂 ${a},${b}`); } // 板縫深 5 公分
}));

test('緣石：外側面就是擋路的邊，石脊兩端留缺口，坡腳高過石頂的地方不放', () => each((r, name) => {
  const list = curbs(); assert.ok(list.length >= 20 && list.length <= 32, `${list.length} 塊`); r.channel.set(true, true);
  for (const s of list) {
    near(Math.abs(s.a) + CURB.wide / 2, W, 1e-9, '外側面'); assert.ok(Math.abs(s.b) - s.len / 2 >= CHANNEL.ridge, '壓到石脊'); assert.ok(Math.abs(s.b) + s.len / 2 <= M + 1e-9, '超出槽口');
    near(r.seen(s.a, s.b), CHANNEL.rim + CURB.up, 0.005, `${name} 石頂 ${s.a},${s.b}`); assert.ok(!r.free(s.a, s.b), '站在緣石上');
    const q = atChannel(Math.sign(s.a) * (W + 0.05), s.b); assert.ok(floorAt(q.x, q.y) < CHANNEL.rim + CURB.up, '埋在坡裡');
  }
}));

test('兩端的涵洞：佔滿槽口到擋路範圍盡頭，岩坡沒有破洞，拱洞正面朝向水', () => each((r, name) => {
  r.channel.set(true, true); const list = culverts(); assert.equal(list.length, 2);
  for (const s of [-1, 1]) for (let b = M + 0.1; b < L; b += 0.3) for (let a = -W + 0.1; a < W; a += 0.4) { assert.ok(r.seen(a, s * b) > CHANNEL.rim + CULVERT.high, `${name} 破洞 ${a},${s * b}`); assert.ok(!r.free(a, s * b), `${name} 站進涵洞 ${a},${s * b}`); }
  const from = new T.Vector3(), dir = new T.Vector3(), ray = new T.Raycaster(), cave = r.scene.getObjectByName('cave');
  const hit = (a, y, s) => { const q = atChannel(a, 0), e = atChannel(a, s); from.set(q.x, y, -q.y); dir.set(e.x - q.x, 0, -(e.y - q.y)); ray.set(from, dir); return ray.intersectObject(cave)[0].distance; };
  for (const s of [-1, 1]) { near(hit(0, CHANNEL.rim + 0.6, s), M + CULVERT.face - 0.02, 0.01, `${name} 拱洞`); for (const a of [-2.4, 2.4]) near(hit(a, CHANNEL.rim + 1.2, s), M, 0.01, `${name} 洞口石面`); }
  for (const s of [-1, 1]) for (let a = -W + 0.05; a < W; a += 0.3) for (const sa of [-0.1, 0.1]) { const q = atChannel(a, s * (M + sa)); assert.ok(floorAt(q.x, q.y) < CHANNEL.rim + CULVERT.high, `${name} 岩坡蓋過涵洞正面 ${a}`); }
}));

test('水面：滿水時蓋過石脊、不高過岸；退水後露出石脊，槽底還有水', () => {
  assert.ok(CHANNEL.full.ridge < CHANNEL.full.water && CHANNEL.full.water < CHANNEL.rim); assert.ok(CHANNEL.open.water < CHANNEL.open.ridge && CHANNEL.open.water > CHANNEL.bed + 0.3); assert.equal(CHANNEL.open.ridge, CHANNEL.rim);
  const { water } = rooms[0].channel, box = new T.Box3().setFromBufferAttribute(water.geometry.attributes.position); near(box.max.x, M, 1e-6, '水長'); near(box.max.z, W, 1e-6, '水寬'); near(box.max.y, 0, 1e-6, '原點在水面');
});

test('導板轉對以後，石脊升到跟岸齊平才放行，兩秒內完成；復位當下就擋住', () => {
  const { channel, free } = rooms[0]; channel.set(false, true); channel.set(true); let t = 0;
  while (!free(0, 0)) { assert.ok(CHANNEL.rim - channel.ridge.position.y >= 0.029, '還沒升起不能走'); assert.ok(!free(-3, 0)); channel.update(1 / 60); t += 1 / 60; assert.ok(t < 2); }
  near(channel.ridge.position.y, CHANNEL.rim, 0.03, '放行時的高度'); for (let i = 0; i < 300; i++) channel.update(1 / 60);
  assert.equal(channel.ridge.position.y, CHANNEL.rim); near(channel.water.position.y, CHANNEL.open.water, 0.01, '水位');
  channel.set(false); assert.ok(!free(0, 0)); for (let i = 0; i < 300; i++) channel.update(1 / 20); assert.equal(channel.ridge.position.y, CHANNEL.full.ridge);
});

test('導板已經轉對的存檔：一載入石脊就在，兩岸走得通', () => {
  const save = (over) => { const s = freshState(); Object.assign(s, over); return parseSave(JSON.stringify(s)); };
  for (const [s, open] of [[save({ step: 4, sluice: { spied: true, plate: false } }), false], [save({ step: 4, sluice: { spied: true, plate: true } }), true], [save({ step: 5, flags: { flag_f085_ridge_open: true } }), true]]) {
    const mem = new Map(), q = new Quest({ getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, v) }); q.s = s; assert.equal(q.ridgeOpen, open);
    for (const r of rooms) { r.channel.set(q.ridgeOpen, true); for (let a = -4; a <= 4; a += 0.1) if (Math.abs(a) < W) assert.equal(r.free(a, 0), open); assert.equal(r.channel.ridge.position.y === CHANNEL.rim, open); }
  }
});

// 0.2 公尺一步，走到走不動為止（world.js 的 step：站得住而且爬得上去）
function flood(r) {
  const S = 0.2, N = 130, seen = new Set(), todo = [[-60, 0]], key = (i, j) => i * 1000 + j; seen.add(key(-60, 0));
  while (todo.length) { const [i, j] = todo.pop(), from = atChannel(i * S, j * S);
    for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const x = i + di, y = j + dj, to = atChannel(x * S, y * S); if (Math.abs(x) > N || Math.abs(y) > N || seen.has(key(x, y)) || !r.ok(to.x, to.y) || !canClimb(from.x, from.y, to.x, to.y)) continue; seen.add(key(x, y)); todo.push([x, y]); } }
  return { far: seen.has(key(40, 0)), spots: [...seen].map((k) => { const i = Math.round(k / 1000); return [i * S, (k - i * 1000) * S]; }) };
}
test('走不進槽裡，也繞不過去：退水前到不了對岸，退水後只有石脊能過', () => each((r, name) => {
  for (const open of [false, true]) {
    r.channel.set(open, true); const { far, spots } = flood(r); assert.equal(far, open, `${name} 對岸`);
    for (const [a, b] of spots) if (Math.abs(a) < W + BODY - 0.001 && Math.abs(b) < L + BODY) assert.ok(open && Math.abs(b) + BODY <= CHANNEL.ridge + 1e-6 && (Math.abs(a) >= W || onRidge(...Object.values(atChannel(a, b)))), `${name} 站在槽裡 ${a},${b}`);
    if (!open) for (const [a, b] of spots) assert.ok(a < 0, `${name} 從槽的兩端繞過去 ${a},${b}`);
  }
}));

test('翻滾、連續衝刺與低幀率都不會掉進去或穿過去', () => each((r, name) => {
  let s = 7; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  for (const open of [false, true]) { r.channel.set(open, true);
    for (let k = 0; k < 300; k++) { let p = atChannel(-4.5, (rnd() - 0.5) * 27); if (!r.ok(p.x, p.y)) continue; const dir = Math.atan2(SLUICE.u.x, SLUICE.u.y) + (rnd() - 0.5) * 2, far = 0.05 + rnd() * 1.2; // 一格最多 1.25 公尺，比最快的翻滾在 20 幀時還遠
      const go = (x, y) => r.ok(x, y) && canClimb(p.x, p.y, x, y) && (p = { x, y }, true);
      for (let i = 0; i < 40; i++) { const x = p.x + Math.sin(dir) * far, y = p.y + Math.cos(dir) * far; go(x, y) || go(x, p.y) || go(p.x, y); const [a, b] = inChannel(p.x, p.y); assert.ok(r.ok(p.x, p.y)); if (!open) assert.ok(a < 0, `${name} 穿到對岸`); else if (Math.abs(a) < W && Math.abs(b) < L) assert.ok(Math.abs(b) + BODY <= CHANNEL.ridge + 1e-6, `${name} 踩在水上 ${a},${b}`); } } }
}));

test('人在槽裡就上岸：石脊沒通回入口這岸，通了到近的那岸', () => each((r, name) => {
  for (const open of [false, true]) { r.channel.set(open, true);
    for (let a = -3.25; a <= 3.3; a += 0.3) for (let b = -M; b <= M; b += 0.4) { const p = atChannel(a, b); if (r.ok(p.x, p.y)) { assert.equal(r.channel.bank(p.x, p.y), null); continue; }
      const to = r.channel.bank(p.x, p.y); assert.ok(to && r.ok(to.x, to.y), `${name} ${a},${b}`); const [ta] = inChannel(to.x, to.y); near(Math.abs(ta), W + BODY + 0.05, 1e-6, '岸邊'); assert.equal(ta > 0, open && a > 0); }
    for (const id of ['plate', 'lever', 'spyLever']) assert.equal(r.channel.bank(SPOTS[id].x, SPOTS[id].y), null); }
  const at = landing(NODES.find((n) => n.id === 'sluice')); assert.ok(r.ok(at.x, at.y)); assert.ok(inChannel(at.x, at.y)[0] < -W - 5, '傳送點與存檔的落點在入口這岸');
}));

test('地圖上的水就是畫出來的水', () => {
  const { water } = mapWorld({ collider: rooms[0].col, placed: [] }), full = water.find((pts) => { const q = pts.map((v) => inChannel(v.x, v.y)); return Math.min(...q.map((v) => v[1])) < -M + 0.01 && Math.max(...q.map((v) => v[1])) > M - 0.01; });
  assert.ok(full); for (const v of full) { const [a, b] = inChannel(v.x, v.y); near(Math.abs(a), W, 0.01, '寬'); near(Math.abs(b), M, 0.01, '長'); }
});
