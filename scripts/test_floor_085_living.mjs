// 第 85 層從第 24 層共用過來的項目：地面預兆、街上的人、近景天氣、異常狀態（[菁英] 在 test_floor_085_elite.mjs）。
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import test from 'node:test';
import * as T from '../docs/demos/floor-041/three.module.min.js';
import { covers } from '../docs/shared/ground-warn/ground-warn-core.js';
import { FOE_STATS, angDiff } from '../docs/demos/floor-085/combat.js';
import { rng } from '../docs/demos/floor-085/data.js';

// 頁面的 importmap 把 'three' 指到第 41 層那一份，這裡照做
const at = (path) => new URL('../docs/demos/' + path, import.meta.url).href;
registerHooks({ resolve: (name, ctx, next) => (name === 'three' ? { url: at('floor-041/three.module.min.js'), shortCircuit: true } : name.startsWith('three/addons/') ? { url: at('floor-010/vendor/' + name.slice(13)), shortCircuit: true } : next(name, ctx)) });
const { createMark, foeArea } = await import('../docs/demos/floor-085/ground-mark.js');

test('預兆的範圍就是原本會受傷的範圍：蕈菇是圓，其他是正面的扇形', () => {
  const r = rng(43);
  for (const [kind, S] of Object.entries(FOE_STATS)) for (let i = 0; i < 4000; i++) {
    const x = r() * 200 - 100, y = r() * 200 - 100, yaw = r() * 12 - 6, px = x + r() * 10 - 5, py = y + r() * 10 - 5, d = Math.hypot(px - x, py - y);
    const hurt = S.aoe ? d < S.reach : d < S.reach + 0.4 && angDiff(Math.PI - yaw, Math.atan2(px - x, py - y)) < 1.1;
    assert.equal(covers(foeArea(kind, x, y, yaw), px, -py), hurt, kind);
  }
});

// 直線的 length 只往前延伸：起點沒有退到身體後面，緊貼在背後的人就會在標示外受傷
const lineReaches = (a, foe, body) => a.length === undefined || [0, 0.5, 1].every((k) => covers(a, foe.x - Math.sin(a.facing) * body * k, foe.z - Math.cos(a.facing) * body * k));
test('沒有任何預兆是起點停在身體中心的直線', () => {
  const foe = { x: 3, z: -8 };
  for (const kind of Object.keys(FOE_STATS)) for (const yaw of [0, 0.9, 2.7, -1.6]) assert.ok(lineReaches(foeArea(kind, foe.x, -foe.z, yaw), foe, 1), kind);
  // 首領的預兆直接寫在 fight.js：有人改用直線時，要先在這裡補上檢查
  const shows = [...readFileSync(new URL('../docs/demos/floor-085/fight.js', import.meta.url), 'utf8').matchAll(/\.show\(\{([^}]*)\}\)/g)].map((m) => m[1]);
  assert.ok(shows.length && shows.every((s) => /radius:/.test(s) && !/length:/.test(s)), shows.join(' | '));
  // 這個檢查抓得到錯的寫法
  const wrong = { ...foe, facing: 0.9, length: 7, width: 2.6 }, right = { x: foe.x - Math.sin(0.9), z: foe.z - Math.cos(0.9), facing: 0.9, length: 8, width: 2.6 };
  assert.ok(!lineReaches(wrong, foe, 1) && lineReaches(right, foe, 1 - 1e-6));
});

test('預兆貼著高低不平的地面、在鞋底下，水平方向的形狀不變；被擊退時跟著走', () => {
  const scene = new T.Scene(), hill = (x, y) => Math.sin(x * 0.3) * 0.8 + y * 0.2, mark = createMark({ scene, ground: hill }), v = new T.Vector3();
  const check = (area) => {
    mark.g.updateMatrixWorld(true); const p = mark.g.geometry.attributes.position; let wide = 0;
    for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).applyMatrix4(mark.g.matrixWorld); const up = v.y - hill(v.x, -v.z); assert.ok(up > 0 && up < 0.05, `離地 ${up}`); wide = Math.max(wide, Math.hypot(v.x - area.x, v.z - area.z)); }
    assert.ok(Math.abs(wide - area.radius * 1.02 * Math.SQRT2) < 1e-4);
    // 著色器在網格自己的平面上畫：朝自己的 +x 張開 halfAngle、半徑 1
    const r = rng(7), inv = mark.g.matrixWorld.clone().invert(), half = mark.g.material.uniforms.uHalfAngle.value;
    for (let i = 0; i < 2000; i++) { const x = area.x + r() * 9 - 4.5, z = area.z + r() * 9 - 4.5; v.set(x, 0, z).applyMatrix4(inv); assert.equal(Math.hypot(v.x, v.z) < 1 && Math.abs(Math.atan2(v.z, v.x)) < half, mark.covers(x, -z)); }
  };
  const a = foeArea('treefolk', 12, -7, 2.1); mark.show(a); check(a); mark.progress(0.5);
  const b = foeArea('treefolk', 12.5, -7.4, 2.1); mark.follow(b); check(b);
  assert.equal(mark.g.material.uniforms.uProgress.value, 0.5, '進度不重來');
  assert.ok(mark.g.material.depthTest && !mark.g.material.depthWrite);
  mark.land(); for (let i = 0; i < 20; i++) mark.update(1 / 60); assert.ok(!mark.g.visible && !mark.area);
});

test('預兆跨在圓廳那種台階上時沿著邊緣摺下去，高的那一側不會被切成鋸齒', () => {
  const step = (x, y) => (Math.hypot(x, y) < 14 ? 0.65 : 0.42), mark = createMark({ scene: new T.Scene(), ground: step }), v = new T.Vector3();
  mark.show({ x: 13.2, z: 1.7, radius: 3.5 }); mark.g.updateMatrixWorld(true);
  const p = mark.g.geometry.attributes.position, ix = mark.g.geometry.index, at = (i) => v.fromBufferAttribute(p, i).applyMatrix4(mark.g.matrixWorld).clone(), r = rng(5); let under = 0, n = 0;
  for (let t = 0; t < ix.count; t += 3) for (let k = 0; k < 6; k++) {
    let [a, b] = [r(), r()]; if (a + b > 1) [a, b] = [1 - a, 1 - b];
    const q = at(ix.getX(t)).multiplyScalar(1 - a - b).addScaledVector(at(ix.getX(t + 1)), a).addScaledVector(at(ix.getX(t + 2)), b), up = q.y - step(q.x, -q.z);
    n++; if (up < 0) under++; assert.ok(up < 0.27);
  }
  assert.ok(under / n < 0.01, `${under}/${n} 個取樣點在地面下`);
});

const { STREETS, CROWD, POOL, openRoutes, avoid } = await import('../docs/demos/floor-085/townsfolk.js');
const { SPELL, FADE, spellAt, createWeather } = await import('../docs/demos/floor-085/weather.js');
const { bake, coarse, mergeByNode } = await import('../docs/demos/floor-085/static-batch.js');
const { routeDist } = await import('../docs/demos/floor-085/data.js');

test('街上的人只走廣場石板與土路；路中間被擋住的整條不用', () => {
  const all = openRoutes(() => true); assert.equal(all.length, STREETS.length);
  for (const s of STREETS) for (const [x, y] of s.points) assert.ok(Math.hypot(x, y) < 24 || routeDist(x, y) < 3, `${s.id} ${x},${y}`);
  assert.deepEqual(openRoutes((x, y) => !(Math.hypot(x, y) > 40)).map((r) => r.id), STREETS.filter((s) => s.id !== 'north-street').map((s) => s.id));
  assert.ok(CROWD.phone < CROWD.laptop && CROWD.laptop <= POOL);
  const me = { x: 1, y: 2 }, npc = { x: 5, y: 5 }; assert.deepEqual(avoid(me, [npc]), [npc, me, me]);
});

test('街上的人：全鎮沒有兩個一樣的人；相像的人不走在一起，看得到的人不會突然換長相', async () => {
  const { OUTFITS, POOL, CROWD, createMingle } = await import('../docs/demos/floor-085/townsfolk.js'), { createCrowd } = await import('../docs/shared/town-life/walk.js'), { hexToLinear } = await import('../docs/shared/town-life/looks.js');
  // 裙褲的顏色兩兩分得開：同一個明暗下的差距（CIELAB），原本那組最近的兩套只差 7
  const lab = (hex) => { const [r, g, b] = hexToLinear(hex), f = (v) => (v > 0.008856 ? Math.cbrt(v) : 7.787 * v + 16 / 116), x = f((0.4124 * r + 0.3576 * g + 0.1805 * b) / 0.9505), y = f(0.2126 * r + 0.7152 * g + 0.0722 * b), z = f((0.0193 * r + 0.1192 * g + 0.9505 * b) / 1.089); return [116 * y - 16, 500 * (x - y), 200 * (y - z)]; };
  for (const [i, a] of OUTFITS.entries()) for (const b of OUTFITS.slice(i + 1)) { const p = lab(a[1]), q = lab(b[1]); assert.ok(Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]) > 25, `${a[1]} ${b[1]}`); }
  const look = (m) => `${m.kind}|${m.index % OUTFITS.length}`, share = {};
  for (const cap of [CROWD.phone, CROWD.laptop]) for (const mix of [false, true]) {
    const r = rng(11), crowd = createCrowd(openRoutes(() => true), POOL, { rng: r, kinds: 4 }), { members } = crowd; members.forEach((m, i) => { m.index = i; });
    let drawn = new Set(), pairs = 0, same = 0; const me = { x: 0, y: -14 }, ahead = (m) => (m.y - me.y) * me.x - (m.x - me.x) * me.y > 0, mingle = mix && createMingle(members, (m) => !drawn.has(m) || (!ahead(m) && Math.hypot(m.x - me.x, m.y - me.y) > 18));
    for (let i = 0; i < 12000; i++) {
      me.x = Math.cos(i / 900) * 14; me.y = Math.sin(i / 900) * 14; const was = new Map([...drawn].filter(ahead).map((m) => [m, look(m)]));
      if (mix) mingle(); crowd.update(1 / 30, 12, me);
      for (const [m, l] of was) assert.equal(look(m), l, '看得到的人換了長相');
      drawn = new Set([...members].sort((a, b) => Math.hypot(a.x - me.x, a.y - me.y) - Math.hypot(b.x - me.x, b.y - me.y)).slice(0, cap));
      if (i % 30 || i < 600) continue;
      assert.equal(new Set(members.map(look)).size, POOL, '兩個人一模一樣');
      const list = [...drawn]; for (const [k, a] of list.entries()) for (const b of list.slice(k + 1)) if (ahead(a) && ahead(b) && Math.hypot(a.x - b.x, a.y - b.y) < 8) { pairs++; if (a.kind === b.kind) same++; }
    }
    share[`${cap} ${mix}`] = same / pairs;
  }
  for (const cap of [CROWD.phone, CROWD.laptop]) assert.ok(share[`${cap} true`] < 0.12 && share[`${cap} true`] < share[`${cap} false`], JSON.stringify(share));
  if (process.env.SHOW) console.log(share);
});

test('天氣每段頭尾漸變，換段的那一刻強度是零', () => {
  for (let i = 0; i < 400; i++) { assert.ok(spellAt(i * SPELL).k === 0); const mid = spellAt((i + 0.5) * SPELL); assert.equal(mid.k, mid.type === 'clear' ? 0 : 1); }
  let last = spellAt(0).k; for (let ms = 0; ms < SPELL * 6; ms += 250) { const { k } = spellAt(ms); assert.ok(Math.abs(k - last) <= 250 / FADE + 1e-9); last = k; }
});

test('晴天不動原本的光與霧，也不建立雨層；頭上有岩頂時雨天也一樣', () => {
  const camera = new T.PerspectiveCamera(), light = () => ({ fog: { near: 10, far: 100 }, sun: { intensity: 2 }, hemi: { intensity: 1 }, sky: new T.Color(1, 1, 1), ridges: [{ material: { opacity: 0 } }] });
  for (const [want, covered] of [['clear', false], ['rain', true], ['fog', true]]) {
    const w = createWeather({ scene: new T.Scene(), camera, low: false, want }), l = light(); w.update(0.016, { hour: 12, covered, mist: 0, light: l });
    assert.equal(w.layer, null); assert.deepEqual([l.fog.near, l.fog.far, l.sun.intensity, l.sky.r, l.ridges[0].material.opacity], [10, 100, 2, 1, 1]);
  }
});

test('雨與霧：白天光變弱，夜晚不再減弱，黑衣才看得見', () => {
  const camera = new T.PerspectiveCamera();
  for (const want of ['rain', 'fog']) for (const [hour, same] of [[12, false], [22, true]]) {
    const w = createWeather({ scene: new T.Scene(), camera, low: true, want }), l = { fog: { near: 10, far: 100 }, sun: { intensity: 2 }, hemi: { intensity: 1.5 }, sky: { r: 1, g: 1, b: 1 }, ridges: [] };
    camera.position.x += 20; w.update(0.016, { hour, covered: false, mist: 0, light: l });
    assert.ok(l.fog.far < 100, '天氣有作用'); assert.equal(l.sun.intensity === 2 && l.hemi.intensity === 1.5, same, `${want} ${hour}`);
  }
});

test('合併小道具：三角形數、位置與每個實例的顏色都不變', () => {
  const scene = new T.Scene(), mat = new T.MeshStandardMaterial(), box = new T.BoxGeometry(), a = new T.InstancedMesh(box, mat, 2), b = new T.Mesh(box, mat), nodes = [{ id: 'l', x: -50, y: 0 }, { id: 'r', x: 50, y: 0 }];
  a.name = 'p:a'; b.name = 'p:b'; b.position.set(40, 0, 3); a.setMatrixAt(0, new T.Matrix4().makeTranslation(-40, 0, 0)); a.setMatrixAt(1, new T.Matrix4().makeTranslation(45, 0, 0)); a.setColorAt(0, new T.Color(1, 0, 0)); a.setColorAt(1, new T.Color(0, 1, 0));
  scene.add(a, b); const list = [a, b]; mergeByNode(scene, [list], nodes, 'm', { tint: true });
  assert.equal(list.length, 2); assert.equal(list.reduce((s, m) => s + m.geometry.index.count / 3, 0), 36);
  const left = list.find((m) => m.name === 'm:l').geometry; assert.deepEqual([...left.attributes.color.array.slice(0, 3)], [1, 0, 0]); left.computeBoundingBox(); assert.equal(left.boundingBox.min.x, -40.5);
  const right = list.find((m) => m.name === 'm:r').geometry.attributes.color.array; assert.deepEqual([...right.slice(0, 3), ...right.slice(-3)], [0, 1, 0, 1, 1, 1]);
  const ball = new T.SphereGeometry(1, 48, 32), less = coarse(ball, 10); assert.ok(less.index.count < ball.index.count / 2 && less.attributes.position === ball.attributes.position); assert.ok(bake([{ geo: ball, matrix: new T.Matrix4() }], ['position']).index.count === ball.index.count);
});

const { PlayerCombat, PLAYER, STATUS } = await import('../docs/demos/floor-085/combat.js');

test('異常狀態：總扣血量是每秒扣血 × 秒數，與畫面更新率無關；時間到就解除，再中一次重新計時', () => {
  for (const id of ['bleed', 'poison']) for (const fps of [20, 30, 60, 144]) {
    const p = new PlayerCombat(), S = STATUS[id]; let sum = 0; p.fx.apply(id);
    for (let i = 0; i < fps * (S.dur + 1); i++) sum += p.tick(1 / fps);
    assert.equal(sum, S.dps * S.dur, `${id} ${fps}`); assert.equal(p.hp, PLAYER.hp - sum); assert.deepEqual(p.status, {});
  }
  const p = new PlayerCombat(); p.fx.apply('slow'); for (let i = 0; i < 60; i++) p.tick(0.05); p.fx.apply('slow'); for (let i = 0; i < 60; i++) p.tick(0.05);
  assert.equal(p.speedMul(), STATUS.slow.mul); assert.ok(p.dodge(), '緩速時仍可翻滾');
  p.fx.apply('stun'); assert.ok(!p.canAct()); for (let i = 0; i < 21; i++) p.tick(0.05); assert.ok(p.canAct()); assert.ok(p.fx.apply('stun'));
  for (const v of p.fx.view()) assert.ok(v.name && v.glyph && v.text && v.share <= 1);
  p.hp = 5; p.fx.apply('bleed'); for (let i = 0; i < 30; i++) p.tick(0.05); assert.ok(p.dead); p.reset(); assert.deepEqual([p.status, p.hp], [{}, PLAYER.hp]);
});

test('每種魔物一個特色；格擋、彈開與翻滾都不會中', () => {
  assert.deepEqual(Object.fromEntries(Object.entries(FOE_STATS).map(([k, s]) => [k, s.status || []])), { treefolk: ['slow'], mushroom: ['poison', 'spore'], crab: ['poison'], freshcrab: [] });
  const p = new PlayerCombat(); p.tick(1); p.guard(true); p.tick(1); p.incoming({ dmg: 100, status: 'slow' }); p.guard(false); p.tick(1); p.dodge(); p.incoming({ dmg: 100, status: 'slow' });
  assert.deepEqual(p.status, {});
});

const { NODES } = await import('../docs/demos/floor-085/data.js');

const { createBladeLight, cutAt } = await import('../docs/demos/floor-085/blade-light.js');

test('劍光只在出招的那幾步出現，揮完就收起來；突刺畫直光，手機少一次繪製', () => {
  const move = { hits: [[7, 13]] }, stab = { hits: [[7, 13], [20, 24]], thrust: [false, true] };
  assert.deepEqual([4, 5, 13, 14].map((s) => cutAt(move, s)), [-1, 0, 0, -1]); assert.equal(cutAt(stab, 19), 1); assert.equal(cutAt({}, 5), -1);
  for (const low of [false, true]) {
    const scene = new T.Scene(), camera = new T.PerspectiveCamera(), b = createBladeLight({ scene, camera, low }); assert.equal(b.g.children.length, low ? 2 : 3);
    const swing = (m, step) => (h, t) => { h.set(0, 1, 0); t.set(Math.sin(step / 5), 1.5, Math.cos(step / 5)); return { move: m, step }; }, rest = () => null;
    for (let i = 0; i < 30; i++) b.update(1 / 60, 'kirito', rest); assert.ok(!b.g.visible);
    for (let s = 0; s < 14; s++) b.update(1 / 60, 'asuna', swing(move, s)); assert.ok(b.g.visible && b.g.children[0].geometry.drawRange.count > 0);
    b.hit(new T.Vector3(1, 1, 1), 1, 0, 'yuuki', true); b.update(1 / 60, 'yuuki', rest); assert.equal(b.g.children[1].count, 1);
    for (let i = 0; i < 40; i++) b.update(1 / 60, 'kirito', rest); assert.ok(!b.g.visible && b.cut === -1);
    for (let s = 18; s < 22; s++) b.update(1 / 60, 'asuna', swing(stab, s)); assert.ok(b.g.children[1].count >= 1 && b.g.children[0].geometry.drawRange.count === 0);
  }
});

test('腳步聲看腳下是什麼：廣場與橋面是石面、土路與湖岸是泥沙、其餘草地、水裡是水聲', async () => {
  const { stepAt } = await import('../docs/demos/floor-085/sfx.js'), { ROUTE, LAKE, signedDist, heightAt, WATER_LEVEL, walkable } = await import('../docs/demos/floor-085/data.js');
  assert.equal(stepAt(0, -12, 'nidrat'), 'step-stone'); assert.equal(stepAt(40, -40, 'nidrat'), 'step-grass');
  const p = ROUTE[5]; assert.equal(stepAt(p.x, p.y, 'nidrat'), 'step-mud'); assert.equal(stepAt(p.x + 12, p.y + 12, 'shroud'), 'step-grass');
  for (const id of ['grotto', 'sluice', 'hall']) { const n = NODES.find((m) => m.id === id); if (heightAt(n.x, n.y) > WATER_LEVEL) assert.equal(stepAt(n.x, n.y, id), 'step-stone', id); }
  const seen = new Set(); const n = NODES.find((m) => m.id === 'lake'), r = rng(3);
  for (let i = 0; i < 4000; i++) { const x = n.x + r() * 160 - 80, y = n.y + r() * 160 - 80; if (!walkable(x, y)) continue; const k = stepAt(x, y, 'lake'); seen.add(k); if (signedDist(x, y, LAKE) > 7 && k === 'step-water') assert.ok(heightAt(x, y) < WATER_LEVEL); }
  assert.deepEqual([...seen].sort(), ['step-grass', 'step-mud', 'step-water']);
});

test('街坊的作息：商販不動，換過的地方離傳送門、旅店與整備鋪都有距離', async () => {
  const { FOLK, placeOf, SPOTS } = await import('../docs/demos/floor-085/quest.js');
  for (const def of FOLK) for (const hour of [6, 12, 21]) {
    const p = placeOf(def, hour); if (def.id === 'vendor') assert.deepEqual([p.x, p.y], [def.x, def.y]);
    assert.ok(Math.hypot(p.x, p.y) > 8 + (p.r || 0)); for (const id of ['inn', 'cobbler', 'heqing', 'barrel']) assert.ok(Math.hypot(p.x - SPOTS[id].x, p.y - SPOTS[id].y) > 5, `${def.id} ${hour} ${id}`);
  }
  assert.equal(new Set([6, 12, 21].map((h) => JSON.stringify(placeOf(FOLK.find((f) => f.id === 'fisher'), h)))).size, 3);
});
