// 第 85 層試玩資料與幾何檢查：node scripts/test_floor_085.mjs
import assert from 'node:assert/strict';
import { createPotions, POTIONS, POTION_CD } from '../docs/demos/floor-085/potions.js';
import { createTools, TOOLS } from '../docs/demos/floor-085/tools.js';
import { baitFor, handPenalty, BAIT } from '../docs/demos/floor-085/life.js';
import { TEACH, SKILL_STEPS } from '../docs/demos/floor-085/quest.js';
import { CODEX as CX, codexKindOf, codexHTML as cxHTML } from '../docs/demos/floor-085/codex.js';
import { fishFor, herbsFor, missingFor, gameHour, weatherAt, loadMinigames, minigamesEnabled, Life } from '../docs/demos/floor-085/life.js';
import { LIFE_DATA } from '../docs/demos/floor-085/life-data.js';
import { itemInfo as lifeInfo } from '../docs/demos/floor-085/drops.js';
import { createWallet, createVendorShop, createTutorialLock, tradeLine, resultEvent, START_COL } from '../docs/demos/floor-085/shop.js';
import { SHOP_DATA } from '../docs/demos/floor-085/shop-data.js';
import { createBag as mkBag } from '../docs/demos/floor-085/drops.js';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { freeSpot } from '../docs/demos/floor-085/hud-layout.js';
import { Collider, nearestFree } from '../docs/demos/floor-085/collide.js';
import { EarlyTap, EARLY, PlayerCombat, PLAYER, COMBO, SKILLS, GUARD, DODGE, rollShare, STATUS, FOE_STATS, foeDamageMul, dealDamage, Trihead, TRIHEAD } from '../docs/demos/floor-085/combat.js';
import { dodgeStep } from '../docs/demos/floor-024/mover.js';
import { SIDE } from '../docs/demos/floor-085/quest.js';
import { journalHTML } from '../docs/demos/floor-085/journal.js';
import { stepSurface, SFX_KINDS } from '../docs/demos/floor-085/sfx.js';
import { Quest, parseSave, freshState, SAVE_KEY, SAVE_VERSION, STEPS, SPOTS, SLUICE, onRidge, FLAGS } from '../docs/demos/floor-085/quest.js';
import { zoneTrack, TRACKS } from '../docs/demos/floor-085/audio.js';
import { FLOOR, NODES, LAKE, RIDGE, ROUTE, heightAt, walkable, inDisc, pointInPoly, signedDist, routeDist, routeLength, lanternSpots, nearestNode, WATER_LEVEL } from '../docs/demos/floor-085/data.js';
import { canClimb, groundAt } from '../docs/demos/floor-085/ground.js';

const DIR = 'docs/demos/floor-085';
let n = 0;
const test = async (name, fn) => { await fn(); n++; console.log(`ok ${n} - ${name}`); };

const yaml = readFileSync('floors/floor-085/README.md', 'utf8');
await test('九個節點依序 1–9，轉移門為原點', () => {
  assert.equal(NODES.length, 9);
  NODES.forEach((p, i) => assert.equal(p.n, i + 1));
  assert.deepEqual([NODES[0].x, NODES[0].y], [0, 0]);
  assert.ok(yaml.includes('尼德拉特'));
});
await test('節點座標與 map.yaml 提案一致、折線合計約 2057 公尺', () => {
  const want = [[0, 0], [-200, 220], [-450, 490], [-240, 740], [105, 830], [100, 1120], [0, 1270], [-110, 1350], [-160, 1440]];
  NODES.forEach((p, i) => assert.deepEqual([p.x, p.y], want[i]));
  assert.ok(Math.abs(routeLength() - 2057) < 3, routeLength());
});
await test('所有節點在 1800 公尺圓盤內且可行走', () => {
  assert.equal(FLOOR.radius, 900);
  for (const p of NODES) { assert.ok(inDisc(p.x, p.y, 30), p.id); assert.ok(walkable(p.x, p.y), p.id); }
});
await test('湖為簡單多邊形，位於東側且不含任何節點', () => {
  assert.ok(LAKE.length >= 12);
  for (const p of NODES) assert.ok(!pointInPoly(p.x, p.y, LAKE), p.id);
  const cx = LAKE.reduce((s, p) => s + p.x, 0) / LAKE.length;
  assert.ok(cx > 150, `lake centroid x ${cx}`);
  for (const p of LAKE) assert.ok(inDisc(p.x, p.y), 'lake inside disc');
  // 湖畔節點在西岸附近
  const d = signedDist(NODES[4].x, NODES[4].y, LAKE);
  assert.ok(d > 0 && d < 80, `lake node shore dist ${d}`);
});
await test('湖水面低於岸邊、湖心地形在水面下', () => {
  const lx = LAKE.reduce((s, p) => s + p.x, 0) / LAKE.length, ly = LAKE.reduce((s, p) => s + p.y, 0) / LAKE.length;
  if (pointInPoly(lx, ly, LAKE)) assert.ok(heightAt(lx, ly) < WATER_LEVEL);
  for (const p of NODES.slice(0, 6)) assert.ok(heightAt(p.x, p.y) > WATER_LEVEL, p.id);
});
await test('石窟三節點位於北側岩山內，入口在岩山邊緣', () => {
  for (const p of NODES.slice(7)) assert.ok(pointInPoly(p.x, p.y, RIDGE), p.id);
  assert.ok(Math.abs(signedDist(NODES[6].x, NODES[6].y, RIDGE)) < 60);
});
await test('路線連續、經過每個節點、全程可行走且不入湖', () => {
  for (const p of NODES) assert.ok(routeDist(p.x, p.y) < 0.5, p.id);
  for (let i = 0; i < ROUTE.length - 1; i++) {
    const a = ROUTE[i], b = ROUTE[i + 1];
    assert.ok(Math.hypot(b.x - a.x, b.y - a.y) < 40, `gap at ${i}`);
    for (let t = 0; t <= 1; t += 0.25) {
      const x = a.x + (b.x - a.x) * t, y = a.y + (b.y - a.y) * t;
      assert.ok(walkable(x, y), `route blocked at ${x.toFixed(0)},${y.toFixed(0)}`);
    }
  }
});
await test('路面坡度溫和（每公尺高差 < 0.35）', () => {
  for (let i = 0; i < ROUTE.length - 1; i++) {
    const a = ROUTE[i], b = ROUTE[i + 1], L = Math.hypot(b.x - a.x, b.y - a.y);
    const s = Math.abs(heightAt(b.x, b.y) - heightAt(a.x, a.y)) / L;
    assert.ok(s < 0.35, `slope ${s.toFixed(2)} at ${i}`);
  }
});
await test('高度場有限且範圍合理', () => {
  for (let x = -900; x <= 900; x += 60) for (let y = -200; y <= 1600; y += 60) {
    if (!inDisc(x, y)) continue;
    const h = heightAt(x, y);
    assert.ok(Number.isFinite(h) && h > -12 && h < 80, `${x},${y}: ${h}`);
  }
});
await test('燈花沿湖岸、在水外 10 公尺內，數量足夠', () => {
  const s = lanternSpots(900);
  assert.ok(s.length >= 800, s.length);
  for (const p of s) { const d = signedDist(p.x, p.y, LAKE); assert.ok(d >= 1.5 && d <= 10); }
});
await test('不可走出圓盤與湖心', () => {
  assert.ok(!walkable(0, 700 + 890));
  assert.ok(!walkable(950, 700));
});
await test('素材限制：無超過 500KB 圖檔或 3MB glb，未複製共用引擎檔', () => {
  const banned = new Set(['link-start-login.js', 'aincrad-lighting.js', 'shared-rig-loader.js', 'glb-rig-loader.js', 'env-model-loader.js', 'sao-vfx.js', 'three.module.min.js', 'three.module.js']);
  for (const f of readdirSync(DIR)) {
    const st = statSync(join(DIR, f));
    assert.ok(!banned.has(f), `copied shared file ${f}`);
    if (/\.(png|jpe?g|webp)$/i.test(f)) assert.ok(st.size <= 500 * 1024, f);
    if (/\.glb$/i.test(f)) assert.ok(st.size <= 3 * 1024 * 1024, f);
  }
  const html = readFileSync(join(DIR, 'index.html'), 'utf8');
  assert.ok(html.includes("'../../shared/link-start-login.js'"));
  assert.ok(html.includes('nologin'));
});
await test('模組只以相對路徑匯入、無 CDN', () => {
  for (const f of readdirSync(DIR).filter((f) => f.endsWith('.js'))) {
    const src = readFileSync(join(DIR, f), 'utf8');
    for (const m of src.matchAll(/from '([^']+)'/g)) assert.ok(m[1].startsWith('.'), `${f}: ${m[1]}`);
    assert.ok(!/https?:\/\/cdn/.test(src), f);
  }
});
const glbJson = (f) => { const b = readFileSync(f); return JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12)).toString()); };
const tris = (j) => j.meshes.reduce((s, m) => s + m.primitives.reduce((a, p) => a + (p.indices != null ? j.accessors[p.indices].count / 3 : 0), 0), 0);
await test('第二階段模型齊全：建築 8 種、魔物 3 種、Boss，各有 _low，低模三角數較少', () => {
  const need = ['gate', 'stele', 'shop', 'inn', 'house-a', 'house-b', 'grotto', 'bridge'].map((b) => `bld_${b}`).concat(['foe_treefolk', 'foe_mushroom', 'foe_crab', 'boss_trihead']);
  for (const f of need) {
    const hi = glbJson(join(DIR, 'models', `${f}.glb`)), lo = glbJson(join(DIR, 'models', `${f}_low.glb`));
    assert.ok(tris(lo) <= tris(hi), f);
    assert.ok(tris(hi) < (f === "boss_trihead" ? 22000 : 16000), `${f} ${tris(hi)}`); // Boss 第二輪模型核准 fine ≤22k
    assert.ok(!(hi.extensionsUsed || []).some((e) => /draco|meshopt|basisu/i.test(e)), `${f} needs a decoder`);
  }
});
await test('模型大小：每個 glb ≤ 3MB、內嵌貼圖 ≤ 500KB', () => {
  for (const sub of ['models', 'models/env']) for (const f of readdirSync(join(DIR, sub))) {
    const p = join(DIR, sub, f);
    if (statSync(p).isDirectory()) continue;
    if (/\.(jpg|png)$/.test(f)) { assert.ok(statSync(p).size <= 500 * 1024, `${f} texture`); continue; }
    if (!f.endsWith('.glb')) continue;
    assert.ok(statSync(p).size <= 3 * 1024 * 1024, f);
    const j = glbJson(p);
    for (const im of j.images || []) assert.ok(j.bufferViews[im.bufferView].byteLength <= 500 * 1024, `${f} texture`);
  }
});
await test('環境套件：兩級打包含樹（含遠景卡）、草花卡與道具，不內嵌貼圖；石頭改用 field-props', () => {
  const need = ['tree_pine', 'tree_oak', 'tree_twist', 'tree_pine_card', 'card_grass', 'card_fern', 'street_lamp', 'fence_wood', 'stall', 'shore_stones', 'curb_straight', 'rock_spire'];
  for (const f of ['env.glb', 'env_low.glb']) {
    const j = glbJson(join(DIR, 'models', 'env', f));
    const roots = j.scenes[0].nodes.map((i) => j.nodes[i].name);
    for (const n of need) assert.ok(roots.includes(n), `${f} ${n}`);
    assert.ok(!roots.some((n) => /^(rock_(boulder|mossy|slab|cluster)|cave_|tree_willow)/.test(n)), f);
    assert.equal((j.images || []).length, 0, f);
  }
  assert.ok(tris(glbJson(join(DIR, 'models', 'env', 'env_low.glb'))) < tris(glbJson(join(DIR, 'models', 'env', 'env.glb'))));
});
await test('燈籠花、石頭、導板與拉桿的模型零件齊全', () => {
  const names = (f) => glbJson(join(DIR, 'models', 'props', f)).nodes.map((n) => n.name);
  for (const n of ['rock_large', 'rock_medium', 'rock_small', 'lantern_flower', 'lantern_flower_far']) assert.ok(names('field-props.glb').includes(n), n);
  for (const n of ['guide_plate', 'guide_plate_turn', 'return_lever', 'return_lever_arm']) assert.ok(names('sluice-gear.glb').includes(n), n);
});
await test('任務藍花放大的只有花鈴：兩段三角面都掛在莖上，不含葉子', () => {
  const buf = readFileSync(join(DIR, 'models', 'props', 'field-props.glb')), n = buf.readUInt32LE(12), j = JSON.parse(buf.subarray(20, 20 + n)), bin = buf.subarray(28 + n);
  const p = j.meshes[j.nodes.find((q) => q.name === 'lantern_flower').mesh].primitives[0], at = (i) => { const a = j.accessors[i], v = j.bufferViews[a.bufferView]; return (v.byteOffset || 0) + (a.byteOffset || 0); };
  const src = readFileSync(join(DIR, 'lantern-flowers.js'), 'utf8'), bells = JSON.parse(src.match(/BELLS = (\[\[.*?\]\])/)[1]), pos = at(p.attributes.POSITION), idx = at(p.indices), stride = j.bufferViews[j.accessors[p.attributes.POSITION].bufferView].byteStride || 12;
  const low = Array.from({ length: j.accessors[p.indices].count / 3 }, (_, t) => Math.min(...[0, 1, 2].map((k) => bin.readFloatLE(pos + bin.readUInt16LE(idx + (t * 3 + k) * 2) * stride + 4))));
  for (const [a, b] of bells) assert.ok(low.slice(a, b).every((y) => y > 0.6), `${a}-${b}`);
  assert.ok(low.slice(bells[1][1]).every((y) => y < 0.6));
});
await test('建築有 COL_* 碰撞盒與 P_* 互動點；魔物與 Boss 動作齊全', () => {
  for (const b of ['gate', 'shop', 'inn', 'house-a', 'house-b', 'grotto', 'bridge', 'stele']) {
    const names = glbJson(join(DIR, 'models', `bld_${b}.glb`)).nodes.map((n) => n.name);
    assert.ok(names.some((n) => n.startsWith('COL_')), b);
    assert.ok(names.some((n) => n.startsWith('P_')), b);
  }
  assert.ok(glbJson(join(DIR, 'models', 'bld_house-a.glb')).nodes.some((n) => n.name === 'HouseA_SideR'));
  for (const f of ['treefolk', 'mushroom', 'crab']) {
    const clips = glbJson(join(DIR, 'models', `foe_${f}.glb`)).animations.map((a) => a.name);
    for (const c of ['Idle', 'Walk', 'Attack', 'Hit', 'Death']) assert.ok(clips.includes(c), `${f} ${c}`);
  }
  const boss = glbJson(join(DIR, 'models', 'boss_trihead.glb'));
  for (const c of ['Idle', 'Roar', 'RegrowRight']) assert.ok(boss.animations.some((a) => a.name === c), c);
  assert.ok(boss.nodes.some((n) => n.name === 'HeadRight'));
});
await test('碰撞：旋轉矩形與圓擋住玩家，旁邊可通過', () => {
  const c = new Collider();
  c.addBox(10, 10, 4, 1, Math.PI / 4, 'wall');
  c.addCircle(-5, 3, 0.5, 'tree');
  assert.ok(c.blocked(10, 10));
  assert.ok(c.blocked(10 + 3 * Math.SQRT1_2, 10 + 3 * Math.SQRT1_2));
  assert.ok(!c.blocked(10 + 3, 10 - 3));
  assert.ok(c.blocked(-5.6, 3, 0.4) && !c.blocked(-6.2, 3, 0.4));
  assert.ok(!c.blocked(100, 100));
  // 跨格的物件在各格都查得到
  c.addBox(16, 0, 3, 3, 0);
  assert.ok(c.blocked(14.5, 0) && c.blocked(17.5, 0));
});
// ── 第三階段：戰鬥、Boss、任務、存檔 ──
await test('連擊三段倍率遞增，第三段後重新起手；劍技耗 SP 並有冷卻', () => {
  const p = new PlayerCombat();
  const a = p.attack(); assert.equal(a.step, 1);
  p.tick(COMBO[0].dur + 0.01); assert.equal(p.attack().step, 2);
  p.tick(COMBO[1].dur + 0.01); const c = p.attack(); assert.equal(c.step, 3); assert.ok(c.hits[0] > COMBO[0].mult);
  p.tick(COMBO[2].dur + 0.01); assert.equal(p.attack().step, 1);
  p.tick(5); p.sp = 100;
  assert.ok(p.skill('arc')); assert.equal(p.sp, 100 - SKILLS.arc.sp);
  p.tick(SKILLS.arc.dur + 0.01); assert.equal(p.skill('arc'), null, '冷卻中');
  p.tick(SKILLS.arc.cd); p.sp = 10; assert.equal(p.skill('leap'), null, 'SP 不足');
  assert.equal(dealDamage(40, 1.5), 60);
});
await test('早按的攻擊與閃避會在能動時補出一次；太早的閃避與暈眩會說明原因', () => {
  const step = (p, e, sec) => { for (let i = 0; i < Math.round(sec * 60); i++) { p.tick(1 / 60); e.tick(); } };
  const make = () => { const p = new PlayerCombat(), done = [], e = new EarlyTap(p); return { p, e, done, tap: (act) => { const ok = p[act](); if (ok) { e.drop(); return ok; } return e.press(act, () => { p[act](); done.push(act); }); } }; };
  // 每 0.5 秒點一次攻擊：第三段 0.6 秒，早 0.1 秒的那一下也要算
  let k = make(), hits = 0;
  for (let i = 0; i < 12; i++) { if (k.tap('attack')?.hits) hits++; step(k.p, k.e, 0.5); }
  assert.equal(hits + k.done.length, 12);
  k = make(); k.tap('dodge'); step(k.p, k.e, 0.6); assert.equal(k.tap('dodge'), ''); step(k.p, k.e, 0.15); assert.equal(k.done.length, 0, '冷卻沒有縮短');
  step(k.p, k.e, 0.1); assert.deepEqual(k.done, ['dodge']); step(k.p, k.e, 2); assert.equal(k.done.length, 1, '只補一次');
  k = make(); k.tap('dodge'); step(k.p, k.e, 0.8 - EARLY - 0.1); assert.equal(k.tap('dodge'), '閃避冷卻中'); step(k.p, k.e, 1); assert.equal(k.done.length, 0);
  k = make(); k.p.fx.apply('stun'); assert.equal(k.tap('attack'), '暈眩中，無法行動'); step(k.p, k.e, 2); assert.equal(k.done.length, 0);
  k = make(); k.tap('attack'); step(k.p, k.e, 0.2); k.tap('attack'); k.p.hurt(9999); step(k.p, k.e, 1); assert.equal(k.done.length, 0, '倒下就作廢');
});
await test('格擋三成傷害且免異常；0.35 秒內起防或 0.2 秒內出刀為彈開；翻滾全程無敵', () => {
  const p = new PlayerCombat();
  p.guard(true); p.tick(0.5);
  let r = p.incoming({ dmg: 100, status: 'bleed', facingDiff: 0.2 });
  assert.ok(r.guarded); assert.equal(r.dmg, 30); assert.ok(!p.status.bleed);
  r = p.incoming({ dmg: 100, status: 'bleed', facingDiff: 2.5 });
  assert.ok(!r.guarded && r.dmg === 100 && p.status.bleed === STATUS.bleed.dur, '背對不能擋');
  const q = new PlayerCombat(); q.tick(1); q.guard(true); q.tick(GUARD.parry - 0.05);
  assert.ok(q.incoming({ dmg: 100, facingDiff: 0 }).parried); assert.equal(q.hp, PLAYER.hp);
  const deg = (d) => (d * Math.PI) / 180;
  const at = (act, wait, d) => { const c = new PlayerCombat(); c.tick(1); c[act](true); c.tick(wait); return c.incoming({ dmg: 100, facingDiff: deg(d) }); };
  assert.ok(at('guard', 1, 100).guarded, '側面 100 度擋得到');
  const back = at('guard', 1, 120); assert.ok(!back.guarded && back.dmg === 100, '120 度擋不到');
  assert.ok(at('guard', 0.3, 0).parried, '起防 0.30 秒彈開');
  const late = at('guard', 0.4, 0); assert.ok(!late.parried && late.guarded, '起防 0.40 秒只算格擋');
  assert.ok(at('attack', 0.15, 70).parried && !at('attack', 0.3, 0).parried && !at('attack', 0.1, 100).parried, '出刀彈開維持 0.2 秒、75 度');
  const w = new PlayerCombat(); w.tick(1); w.attack(); w.tick(0.1);
  assert.ok(w.incoming({ dmg: 100, facingDiff: 0 }).parried, '出刀彈開');
  assert.ok(!w.incoming({ dmg: 100, facingDiff: 0, parryable: false }).parried);
  // 翻滾：30 步 3.6 公尺，每一步都無敵；結束到下一次之間約 0.35 秒會受傷
  assert.deepEqual([DODGE.dist, DODGE.dur], [3.6, 0.5]); assert.ok(Math.abs(DODGE.cd - DODGE.dur - 0.35) < 1e-9);
  assert.equal(rollShare(0), 0); assert.ok(Math.abs(rollShare(1) - 1) < 1e-9 && rollShare(0.1) > 1 - rollShare(0.9), '開頭最快');
  for (let i = 0; i < 30; i++) assert.ok(Math.abs(DODGE.dist * (rollShare((i + 1) / 30) - rollShare(i / 30)) - dodgeStep(i)) < 1e-9, `第 ${i} 步與第 24 層同距離`);
  const d = new PlayerCombat(); assert.ok(d.dodge());
  for (let i = 0; i < 29; i++) { d.tick(1 / 60); assert.ok(d.incoming({ dmg: 999 }).dodged, `第 ${i} 步`); assert.equal(d.dodge(), null); }
  d.tick(2 / 60); assert.equal(d.incoming({ dmg: 100 }).dmg, 100, '滾完會受傷'); assert.equal(d.dodge(), null, '冷卻中');
  d.tick(0.36); assert.ok(d.dodge(), '可以再滾');
  const u = new PlayerCombat(); u.guard(true); u.tick(1); assert.equal(u.incoming({ dmg: 700, guardable: false, parryable: false }).dmg, 700, '捲浪不能格擋');
});
await test('異常：出血與中毒持續扣血、緩速與孢子降速、暈眩不能行動；HP 歸零為死亡', () => {
  const p = new PlayerCombat();
  p.incoming({ dmg: 0, status: 'bleed' }); p.tick(1);
  assert.ok(Math.abs(p.hp - (PLAYER.hp - STATUS.bleed.dps)) < 1e-6);
  p.fx.apply('slow'); p.fx.apply('spore'); assert.ok(Math.abs(p.speedMul() - STATUS.slow.mul * STATUS.spore.mul) < 1e-9);
  p.fx.apply('stun'); assert.ok(!p.canAct()); assert.equal(p.attack(), null);
  p.incoming({ dmg: 99999 }); assert.ok(p.dead); p.reset(); assert.ok(!p.dead && p.hp === PLAYER.hp);
});
await test('魔物：毒蟹正面格擋、側背弱點；樹人慢而重、蕈菇範圍附加中毒與孢子', () => {
  assert.equal(foeDamageMul('crab', 0.2), 0.15);
  assert.equal(foeDamageMul('crab', Math.PI / 2), 1.5);
  assert.equal(foeDamageMul('crab', Math.PI), 1.5);
  assert.equal(foeDamageMul('crab', 0.2, true), 1, '出招中正面不擋');
  assert.equal(foeDamageMul('treefolk', 0), 1); assert.equal(FOE_STATS.treefolk.exp, FOE_STATS.crab.exp, '樹人的經驗和蟹一樣多');
  const { treefolk: t, mushroom: m, crab: c } = FOE_STATS;
  assert.ok(t.atk > c.atk && t.atk > m.atk && t.tele > c.tele && t.chase < c.chase && !t.stagger);
  assert.ok(m.aoe && m.status.includes('poison') && m.status.includes('spore'));
});
const run = (b, sec, tgt = () => ({ x: 0, y: 0 })) => { const ev = []; for (let i = 0; i < sec * 20; i++) ev.push(...b.update(0.05, tgt)); return ev; };
await test('Boss：九條血條、三段頭擊順序與間隔依 boss.md', () => {
  const b = new Trihead(); b.engaged = true;
  assert.equal(b.barsLeft(), 9); assert.equal(b.tier(), 0);
  assert.equal(Math.round(b.headMax), Math.round(TRIHEAD.hpMax * 0.03));
  const ev = run(b, 14).filter((e) => e.type === 'telegraph').map((e) => e.head);
  assert.deepEqual(ev.slice(0, 4), ['L', 'M', 'R', 'L']);
  assert.ok(!run(new Trihead(), 1).length, '未接戰不出招');
  const b2 = new Trihead(); b2.engaged = true; b2.hp = b2.barSize * 5; assert.equal(b2.tier(), 1);
  assert.deepEqual(run(b2, 9).filter((e) => e.type === 'telegraph').map((e) => e.head).slice(0, 3), ['R', 'L', 'M']);
  const b3 = new Trihead(); b3.engaged = true; b3.hp = b3.barSize * 2; assert.equal(b3.tier(), 2);
  assert.deepEqual(run(b3, 9).filter((e) => e.type === 'telegraph').map((e) => e.head).slice(0, 3), ['M', 'R', 'L']);
});
await test('Boss：斬擊 ×1.2 只計一次；打頭同時扣部位與本體，打軀幹只扣本體', () => {
  const b = new Trihead();
  assert.equal(b.damage(100, 'body').dealt, 120); assert.equal(b.hp, TRIHEAD.hpMax - 120);
  assert.equal(b.heads.L.hp, b.headMax);
  b.damage(50, 'L'); assert.equal(b.heads.L.hp, b.headMax - 60); assert.equal(b.hp, TRIHEAD.hpMax - 180);
  assert.equal(b.damage(100, 'body', 'pierce').dealt, 100);
});
await test('Boss：破壞右頭封印環廳捲浪，重生後下一輪才重新計數；蓄力中破壞立即中斷', () => {
  const b = new Trihead(); b.engaged = true; b.hp = b.barSize * 3 - 1; // 第三段：每輪蓄力
  let ev = run(b, 12);
  assert.ok(ev.some((e) => e.type === 'waveCharge'), '應蓄力');
  // 在蓄力中破壞右頭
  const c = new Trihead(); c.engaged = true; c.hp = c.barSize * 3 - 1;
  for (let i = 0; i < 400 && c.act?.type !== 'wave'; i++) c.update(0.05);
  assert.equal(c.act?.type, 'wave');
  const r = c.damage(c.heads.R.hp, 'R');
  assert.ok(r.broke === 'R' && r.waveCancelled && c.sealed && !c.act);
  ev = run(c, TRIHEAD.regrow.R - 1);
  assert.ok(!ev.some((e) => e.type === 'waveCharge' || e.type === 'wave'), '封印期間不排捲浪');
  assert.ok(!ev.some((e) => e.type === 'telegraph' && e.head === 'R'), '斷頭不出招');
  assert.ok(ev.some((e) => e.type === 'regrowWarn' && e.head === 'R'));
  ev = run(c, 2);
  assert.ok(ev.some((e) => e.type === 'regrow' && e.head === 'R') && !c.sealed);
});
await test('Boss：先破右頭再破左頭，左頭先恢復、右頭仍封招；倒下後無殘留攻擊', () => {
  const b = new Trihead(); b.engaged = true; b.hp = b.barSize * 3 - 1;
  b.damage(b.heads.R.hp, 'R'); run(b, 2); b.damage(b.heads.L.hp, 'L');
  const ev = run(b, TRIHEAD.regrow.L + 0.5);
  assert.ok(ev.some((e) => e.type === 'regrow' && e.head === 'L'));
  assert.ok(b.heads.R.broken && b.sealed && !ev.some((e) => e.type === 'waveCharge'));
  // 部位歸零取消待發的頭擊
  const c = new Trihead(); c.engaged = true; for (let i = 0; i < 200 && c.act?.type !== 'bite'; i++) c.update(0.05);
  const h = c.act.head, r = c.damage(c.heads[h].hp, h); assert.equal(r.cancel, h); assert.equal(c.act, null);
  const d = new Trihead(); d.engaged = true; const k = d.damage(d.hp, 'body'); assert.ok(k.death && d.dead);
  assert.deepEqual(run(d, 10), []);
  // 彈開延長破綻
  const e = new Trihead(); e.parry('M'); assert.equal(e.exposed.M, TRIHEAD.expose + TRIHEAD.parryDroop);
});
await test('任務：第一、二章流程與旗標；看完三處才可改圖，選錯可立即重選', () => {
  const q = new Quest(null);
  assert.equal(q.step.id, 'map');
  q.interact('barrel'); assert.ok(q.flag('flag_f085_route_taken')); assert.equal(q.step.id, 'toLake');
  assert.ok(!q.reachNode('maze')); assert.ok(q.reachNode('lake')); assert.equal(q.step.id, 'lights');
  assert.equal(q.interact('cenzhou').choice, null);
  q.interact('flowers'); q.interact('stone'); assert.equal(q.interact('stone').choice, null);
  const r = q.interact('slope'); assert.equal(r.choice.id, 'lights');
  const bad = q.choose('lights', 0); assert.ok(!bad.ok && bad.retry); assert.ok(!q.flag('flag_f085_lights_read'));
  assert.ok(q.choose('lights', 1).ok); assert.ok(q.flag('flag_f085_lights_read')); assert.equal(q.step.id, 'flow');
});
await test('導板轉到人站的地方時，讓到最近的空位；站得住就不動', () => {
  const c = new Collider(), before = c.addBox(0, 0, 1.3, 0.15, 0), after = c.addBox(0, 0, 1.3, 0.15, 1.1), ok = (x, y) => !c.blocked(x, y);
  after.off = true; assert.ok(ok(-0.3, -0.6)); assert.equal(nearestFree(-0.3, -0.6, ok), null);
  before.off = true; after.off = false; assert.ok(!ok(-0.3, -0.6));
  const to = nearestFree(-0.3, -0.6, ok); assert.ok(ok(to.x, to.y)); assert.ok(Math.hypot(to.x + 0.3, to.y + 0.6) < 0.8);
  assert.equal(nearestFree(0, 0, () => false), null);
});
await test('任務：第三、四章石釘、走錯回岔口、導板與拉桿；人在石脊上不復位', () => {
  const q = new Quest(null); q.s.step = 3; q.set('flag_f085_lights_read'); q.set('flag_f085_route_taken');
  assert.ok(!q.available().includes('inlet'));
  q.interact('studR'); assert.equal(q.interact('studL').choice.id, 'follow');
  assert.ok(q.choose('follow', 0).retry); assert.ok(q.s.studs.L && q.s.studs.R, '記號保留');
  q.choose('follow', 1); assert.ok(q.available().includes('inlet'));
  q.interact('inlet'); assert.ok(q.flag('flag_f085_flow_traced')); assert.equal(q.step.id, 'ridge');
  assert.ok(!q.available().includes('plate'));
  q.interact('spyLever'); assert.ok(q.available().includes('plate'));
  assert.ok(q.choose('plate', 0).retry); assert.ok(!q.ridgeOpen);
  q.choose('plate', 1); assert.ok(q.ridgeOpen && !q.flag('flag_f085_ridge_open'));
  assert.ok(!q.leaveSluice(SLUICE.c.x, SLUICE.c.y), '石脊上禁用復位'); assert.ok(onRidge(SLUICE.c.x, SLUICE.c.y));
  assert.ok(q.leaveSluice(SLUICE.c.x - SLUICE.u.x * 40, SLUICE.c.y - SLUICE.u.y * 40)); assert.ok(!q.ridgeOpen);
  q.choose('plate', 1); q.interact('lever'); assert.ok(q.flag('flag_f085_ridge_open')); assert.equal(q.step.id, 'boss');
  assert.ok(!q.leaveSluice(0, 0), '固定後不復位');
  assert.ok(q.bossDefeated()); assert.equal(q.step.id, 'epilogue'); assert.ok(q.available().includes('exit'));
  assert.ok(!q.bossDefeated(), '只結算一次');
  q.interact('barrel'); assert.equal(q.step.id, 'done');
  assert.equal(q.interact('exit').travel, 'nidrat');
});
await test('存檔：有版本號，損壞、版本不符或越權步驟都安全回退', () => {
  const mem = new Map(), store = { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, v) };
  const q = new Quest(store); q.interact('barrel');
  const saved = JSON.parse(mem.get(SAVE_KEY)); assert.equal(saved.v, SAVE_VERSION); assert.ok(saved.flags.flag_f085_route_taken);
  assert.equal(new Quest(store).step.id, 'toLake');
  assert.deepEqual(parseSave('{oops'), freshState());
  assert.deepEqual(parseSave(JSON.stringify({ v: 99, step: 3 })), freshState());
  assert.equal(parseSave(JSON.stringify({ v: SAVE_VERSION, step: 5, flags: { flag_f085_route_taken: true } })).step, 2);
  const s = parseSave(JSON.stringify({ v: SAVE_VERSION, step: 'x', flags: { evil: true, flag_f085_route_taken: 1 }, studs: [1] }));
  assert.equal(s.step, 0); assert.deepEqual(s.flags, {}); assert.deepEqual(s.studs, {});
  const bad = { getItem: () => { throw new Error('denied'); }, setItem: () => { throw new Error('full'); } };
  const q2 = new Quest(bad); q2.interact('barrel'); assert.equal(q2.step.id, 'toLake');
  assert.equal(FLAGS.length, 5);
});
await test('互動點在可行走地面；配樂對應區域且檔案存在', () => {
  for (const [k, p] of Object.entries(SPOTS)) assert.ok(walkable(p.x, p.y), k);
  assert.equal(STEPS.at(-1).id, 'done');
  assert.equal(zoneTrack('nidrat'), 'town'); assert.equal(zoneTrack('maze'), 'forest'); assert.equal(zoneTrack('lake'), 'lake'); assert.equal(zoneTrack('hall'), 'cave');
  for (const f of Object.values(TRACKS)) for (const type of ['ogg', 'mp3']) { const st = statSync(join(DIR, 'audio', `${f}.${type}`)); assert.ok(st.size > 1000 && st.size < 500 * 1024, `${f}.${type}`); }
});
await test('支線「兩隻左腳鞋」：第二章後接取，依序查看鞋印、找右鞋、送回整備鋪，獎勵只領一次', () => {
  const q = new Quest(null);
  assert.equal(q.side('two-left-shoes'), 'unknown');
  assert.ok(!q.available().includes('prints'));
  q.s.step = 3; q.set('flag_f085_route_taken'); q.set('flag_f085_lights_read');
  const offer = q.interact('cenzhou'); assert.ok(offer.lines.some((l) => l[1].includes('接取')));
  assert.equal(q.side('two-left-shoes'), 'active');
  assert.ok(q.available().includes('prints')); assert.ok(!q.available().includes('cobbler'), '不能跳步交貨');
  assert.deepEqual(q.interact('cobbler').lines, [], '跳步無效');
  q.interact('prints'); assert.ok(q.interact('shoe').pickup);
  const done = q.interact('cobbler'); assert.ok(done.lines.at(-1)[1].includes('兩個左腳印'));
  assert.equal(q.side('two-left-shoes'), 'done');
  assert.ok(!q.available().includes('cobbler'));
  assert.equal(q.interact('cenzhou').accepted, 'across-the-petals', '原支線完成後下一次說話播教學');
  { const l = q.interact('cenzhou').lines; assert.equal(l.length, 1); assert.equal(l[0][0], '岑舟', '教學進行中給提示'); }
});
await test('支線「炭筆畫不住的箭頭」：選低處可重選，兩處都壓在乾石面後完成', () => {
  const q = new Quest(null); q.s.step = 4; for (const f of ['flag_f085_route_taken', 'flag_f085_lights_read', 'flag_f085_flow_traced']) q.set(f);
  q.interact('shaoheng'); assert.equal(q.side('charcoal-arrows'), 'active');
  const c = q.interact('mark1').choice; assert.equal(c.options.length, 2);
  const low = q.choose('mark1', 0); assert.ok(low.retry); assert.equal(q.sideNext('charcoal-arrows').id, 'mark1');
  assert.ok(q.choose('mark1', 1).ok); assert.equal(q.sideNext('charcoal-arrows').id, 'mark2');
  assert.ok(q.choose('mark2', 1).pickup); assert.equal(q.side('charcoal-arrows'), 'done');
  assert.ok(!q.choose('mark2', 1).ok, '重訪不重領');
  for (const sq of SIDE) { assert.ok(sq.reward.note); for (const st of sq.steps) assert.ok(st.spot ? SPOTS[st.spot] : SKILL_STEPS[sq.id]?.[st.id], st.id); }
});
await test('任務日誌：主線與已接支線列出步驟；進行中排前、完成排後；文字轉義', () => {
  const q = new Quest(null);
  let j = q.journal(); assert.equal(j.length, 1); assert.equal(j[0].id, 'main'); assert.ok(j[0].steps.every((s) => !s.done));
  q.interact('barrel'); j = q.journal(); assert.ok(j[0].steps[0].done && !j[0].steps[1].done);
  q.s.step = 3; q.set('flag_f085_lights_read'); q.interact('cenzhou'); q.interact('prints');
  j = q.journal(); const side = j.find((e) => e.id === 'two-left-shoes');
  assert.equal(side.state, 'active'); assert.deepEqual(side.steps.map((s) => s.done), [true, false, false]);
  const html = journalHTML([{ id: 'x', title: '<b>', kind: '支線', state: 'done', steps: [{ text: 'a', done: true }] }, ...j]);
  assert.ok(html.indexOf('data-quest="x"') > html.indexOf('data-quest="main"'), '完成排後'); assert.ok(html.includes('&lt;b&gt;'));
  assert.ok(html.includes('class="now"'));
});
await test('音效：地面種類對應區域與涉水', () => {
  assert.equal(stepSurface('nidrat', false), 'step-stone'); assert.equal(stepSurface('shroud', false), 'step-grass');
  assert.equal(stepSurface('lake', true), 'step-water'); assert.equal(SFX_KINDS.length, 10); // 多了土路的腳步 step-mud
});
await test('NPC：第 85 層專屬模型與手機低模都在，單檔 ≤ 3MB，不再借第 24 層村民', async () => {
  const { NPCS, FOLK } = await import('../docs/demos/floor-085/quest.js');
  for (const d of [...Object.values(NPCS), ...FOLK]) for (const suf of ['', '_low']) {
    const st = statSync(join(DIR, 'models', 'npc', `npc_${d.model}${suf}.glb`)); assert.ok(st.size > 1000 && st.size < 3 * 1024 * 1024, d.model + suf);
  }
  for (const d of FOLK) { assert.ok(walkable(d.x, d.y), d.id); if (d.path) for (let a = 0; a < 6.28; a += 0.4) assert.ok(walkable(d.x + Math.cos(a) * d.path.r, d.y + Math.sin(a) * d.path.r), d.id); }
});
await test('岑舟換鞋：模型有 Shoe_R_Light（預設顯示）與 Boot_R（預設隱藏）；支線完成與讀檔後換成靴子', async () => {
  for (const suf of ['', '_low']) {
    const b = readFileSync(join(DIR, 'models', 'npc', `npc_cenzhou${suf}.glb`)), len = b.readUInt32LE(12), j = JSON.parse(b.subarray(20, 20 + len).toString());
    const node = (nm) => j.nodes.find((x) => x.name === nm);
    assert.ok(node('Shoe_R_Light') && node('Boot_R'), suf); assert.equal(node('Boot_R').extras?.visible, false, suf);
  }
  const mem = new Map(), store = { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, v) };
  const q = new Quest(store); q.s.step = 3; q.set('flag_f085_route_taken'); q.set('flag_f085_lights_read'); q.save();
  assert.ok(!q.shoesPaired); q.interact('cenzhou'); q.interact('prints'); q.interact('shoe'); assert.ok(!q.shoesPaired);
  q.interact('cobbler'); await q.claimed; await new Promise((r) => setTimeout(r, 20));
  assert.ok(q.shoesPaired); assert.equal(q.side('two-left-shoes'), 'done');
  assert.ok(new Quest(store).shoesPaired, '讀檔後仍是成對的鞋');
});
await test('街坊閒聊：依旗標取階段、時段分晨午夜；先劇情句再與時段句交替，進度改變重來，通關後兩句輪流', async () => {
  const { LOCALS, localStage, timeSlot, pickLocal } = await import('../docs/demos/floor-085/quest.js');
  for (const k of ['fisher', 'vendor', 'child']) { assert.equal(LOCALS[k].length, 10); for (const l of LOCALS[k]) assert.ok(['smile', 'worry', 'none'].includes(l.tone)); }
  const F = (...on) => (f) => on.includes(f);
  assert.equal(localStage(F()), 'ch1'); assert.equal(localStage(F('flag_f085_route_taken')), 'ch2');
  assert.equal(localStage(F('flag_f085_route_taken', 'flag_f085_lights_read', 'flag_f085_ridge_open')), 'ch4'); assert.equal(localStage(F('flag_f085_route_taken', 'flag_f085_lights_read')), 'ch3');
  assert.equal(localStage(F('flag_f085_trihead_defeated')), 'after');
  assert.equal(timeSlot(5), 'morning'); assert.equal(timeSlot(9), 'morning'); assert.equal(timeSlot(10), 'noon'); assert.equal(timeSlot(17), 'night'); assert.equal(timeSlot(4), 'night');
  const memo = {};
  assert.equal(pickLocal(memo, 'fisher', 'ch1', 12).when, 'ch1');
  assert.equal(pickLocal(memo, 'fisher', 'ch1', 12).when, 'noon');
  assert.equal(pickLocal(memo, 'fisher', 'ch1', 20).when, 'ch1');
  assert.equal(pickLocal(memo, 'fisher', 'ch2', 20).when, 'ch2', '進度改變先說劇情句');
  const a = [0, 1, 2, 3].map(() => pickLocal(memo, 'child', 'after', 7));
  assert.deepEqual(a.map((l) => l.when), ['after', 'morning', 'after', 'morning']); assert.notEqual(a[0].text, a[2].text);
  const q = new Quest(null); q.hour = () => 8;
  const r = q.interact('vendor'); assert.equal(r.lines.length, 1); assert.equal(r.lines[0][0], '商販'); assert.ok(q.available().includes('child'));
  assert.equal(q.step.id, 'map', '閒聊不改進度');
});
await test('掉落：四種掉落表皆有稀有度與說明；擲骰依機率與數量範圍；背包用共用 createInventory 並存檔', async () => {
  const { ITEMS, RARITY, DROPS, rollDrops, createBag, BAG_KEY } = await import('../docs/demos/floor-085/drops.js');
  for (const k of ['treefolk', 'mushroom', 'crab', 'freshcrab', 'boss']) { assert.ok(DROPS[k].length >= 3, k); for (const [it, p, lo, hi] of DROPS[k]) { assert.ok(ITEMS[it], it); assert.ok(p > 0 && p <= 1 && lo >= 1 && hi >= lo); } }
  for (const [id, it] of Object.entries(ITEMS)) { assert.ok(RARITY[it.rarity], id); assert.ok(it.name && it.desc, id); const st = statSync(join(DIR, 'icons', `${id}.webp`)); assert.ok(st.size > 1000 && st.size < 500 * 1024, id + ' 圖示'); }
  for (const k of ['treefolk', 'mushroom', 'crab', 'freshcrab']) assert.ok(DROPS[k].some(([it]) => ITEMS[it].rarity === 'rare'), k + ' 有稀有掉落');
  assert.deepEqual(rollDrops('crab', () => 0.99), [], '擲高全不掉');
  assert.deepEqual(rollDrops('treefolk', () => 0), [{ item: 'wet_leaf', n: 1 }, { item: 'moss_core', n: 1 }, { item: 'bluebell_knot', n: 1 }]);
  const boss = rollDrops('boss', () => 0.5); assert.deepEqual(boss.map((d) => d.item), ['trihead_scale', 'clearflow_crystal']); assert.equal(boss[0].n, 3);
  let seq = 0; const lcg = () => (seq = (seq * 1103515245 + 12345) % 2147483648) / 2147483648; let rare = 0, common = 0;
  for (let i = 0; i < 4000; i++) for (const d of rollDrops('mushroom', lcg)) { if (d.item === 'glade_gold') rare++; if (d.item === 'frenzy_spore') common++; }
  // 掉落表寫幾成就掉幾成（誤差 3 個百分點內）；蕈菇打得比原本久，機率與份數照體力的比例放大
  const p = Object.fromEntries(DROPS.mushroom); assert.ok(Math.abs(rare / 4000 - p.glade_gold) < 0.03 && Math.abs(common / 4000 - p.frenzy_spore) < 0.03, `rare ${rare} common ${common}`);
  const mem = new Map(), store = { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, v) };
  const bag = createBag(store); assert.ok(bag.add('wet_leaf', 2)); assert.ok(bag.add('clearflow_crystal')); assert.ok(!bag.add('nope')); assert.ok(!bag.add('wet_leaf', 0));
  assert.equal(createBag(store).count('wet_leaf'), 2, '讀檔保留'); assert.equal(bag.list()[0].id, 'clearflow_crystal', '稀有度高者在前');
  mem.set(BAG_KEY, '{bad'); assert.equal(createBag(store).list().length, 0, '損壞存檔從空背包開始');
  const { bagHTML } = await import('../docs/demos/floor-085/journal.js');
  assert.ok(bagHTML(bag.list()).includes('data-item="wet_leaf"')); { const { itemIcon } = await import('../docs/demos/floor-085/drops.js'); assert.equal(itemIcon('wet_leaf'), './icons/wet_leaf.webp'); assert.ok(bagHTML(bag.list(), itemIcon).includes('border-color:#c27cff')); } assert.ok(bagHTML([]).includes('還沒有'));
});
await test('任務人物閒聊：無進行中步驟時依章節說一句，未列章節沿用前一章；ch4 由水流或石脊旗標判定', async () => {
  const { LOCALS, chatterLine, localStage } = await import('../docs/demos/floor-085/quest.js');
  for (const k of ['heqing', 'cenzhou', 'shaoheng']) { assert.equal(LOCALS[k].length, 4, k); assert.ok(chatterLine(k, 'after').when === 'after'); }
  for (const k of ['fisher', 'vendor', 'child']) { assert.equal(LOCALS[k].filter((l) => l.when === 'ch4').length, 2, k); }
  assert.equal(chatterLine('heqing', 'ch3').when, 'ch2', '禾青 ch3 沿用 ch2'); assert.equal(chatterLine('cenzhou', 'ch2').when, 'ch1');
  assert.equal(localStage((f) => f === 'flag_f085_flow_traced' || f === 'flag_f085_lights_read'), 'ch4');
  const q = new Quest(null);
  assert.ok(q.interact('heqing').lines.length > 1, '取圖前仍是主線對話');
  q.interact('barrel'); assert.equal(q.interact('heqing').accepted, 'one-white-stroke', '取圖後第一次先教學');
  q.lifeResult('herbs', { status: 'success', item: 'f085_herbs_01' }); q.lifeResult('alchemy', { status: 'success', item: 'f085_alchemy_01' }); q.interact('heqing');
  const h = q.interact('heqing').lines; assert.equal(h.length, 1); assert.equal(h[0][1], chatterLine('heqing', 'ch2').text);
});
await test('Boss 台詞：21 個事件；旁白依序排隊只說一次；喊聲同句 12 秒、任一喊聲 5 秒冷卻並插隊；字幕逐句顯示', async () => {
  const { BOSS_LINES, BossLines, LINE_SEC } = await import('../docs/demos/floor-085/boss-lines.js');
  assert.equal(BOSS_LINES.length, 21); assert.equal(new Set(BOSS_LINES.map((l) => l.event)).size, 21);
  for (const g of ['opening', 'phase1', 'phase2', 'kirito', 'asuna', 'victory', 'return']) assert.ok(BOSS_LINES.some((l) => l.group === g), g);
  let t = 0; const shown = []; const L = new BossLines({ now: () => t, show: (l) => shown.push(l?.event ?? null) });
  L.group('opening'); assert.ok(!L.fire('hall_enter'), '旁白只說一次'); assert.equal(L.queue.length, 3);
  assert.ok(L.fire('parry')); assert.equal(L.queue[0].event, 'parry', '喊聲插隊');
  t = 2; assert.ok(!L.fire('left_hiss'), '任一喊聲間隔 5 秒'); t = 6; assert.ok(L.fire('left_hiss')); t = 11.5; assert.ok(!L.fire('parry'), '同句 12 秒'); t = 18.1; assert.ok(L.fire('parry'));
  L.reset(); t = 100; L.group('victory'); L.update(); assert.equal(shown.at(-1), 'body_zero'); t += LINE_SEC - 0.1; L.update(); assert.equal(shown.at(-1), 'body_zero');
  t += 0.2; L.update(); assert.equal(shown.at(-1), 'exit_open'); t += LINE_SEC; L.update(); t += LINE_SEC; L.update(); t += LINE_SEC; L.update(); assert.equal(shown.at(-1), null, '說完收起字幕');
});
await test('對話立繪：六人三種表情的檔案都在且 ≤ 500KB；依說話者與語氣選圖，系統行不顯示', async () => {
  for (const id of ['heqing', 'cenzhou', 'shaoheng', 'fisher', 'vendor', 'child']) for (const t of ['none', 'smile', 'worry']) { const st = statSync(join(DIR, 'portraits', `${id}_${t}.webp`)); assert.ok(st.size > 1000 && st.size < 500 * 1024, id + t); }
  const src = readFileSync(join(DIR, 'story.js'), 'utf8'); const m = src.match(/export const PORTRAIT_IDS = (\{[^}]+\})/); assert.ok(m);
  const ids = Object.fromEntries([...m[1].matchAll(/(\S+?): '(\w+)'/g)].map((x) => [x[1], x[2]])); assert.equal(Object.keys(ids).length, 7); assert.equal(ids['希爾文'], 'sylvern'); assert.ok(src.includes('PORTRAIT_PENDING = new Set()')); for (const e of ['none', 'smile', 'worry']) assert.ok(statSync(new URL(`../docs/demos/floor-085/portraits/sylvern_${e}.webp`, import.meta.url)).size <= 500000, `sylvern_${e}`);
  // portraitFor 依 lineTone：標記語氣優先，none 為自然；第一句無標記時微笑
  assert.ok(src.includes("return `./portraits/${id}_${lineTone(line, first) || 'none'}.webp`"));
});
await test('圖鑑：4 魔物、9 區域、12 物品對應遊戲資料；首次解鎖存進主線存檔；未解鎖顯示 ???；損壞欄位忽略', async () => {
  const { CODEX, codexHTML } = await import('../docs/demos/floor-085/codex.js');
  const { ITEMS } = await import('../docs/demos/floor-085/drops.js');
  assert.deepEqual(CODEX.monsters.map((m) => m.id), ['treefolk', 'mushroom', 'freshcrab', 'crab', 'boss', 'sylvern']);
  assert.deepEqual(CODEX.zones.map((z) => z.id), NODES.map((n) => n.id));
  assert.deepEqual(CODEX.drops.map((d) => d.id).sort(), Object.keys(ITEMS).sort());
  const mem = new Map(), store = { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, v) };
  const q = new Quest(store); assert.ok(!q.unlocked('monsters', 'crab'));
  assert.ok(q.unlock('monsters', 'crab')); assert.ok(!q.unlock('monsters', 'crab'), '只解鎖一次'); q.unlock('zones', 'lake'); q.unlock('drops', 'wet_leaf');
  const q2 = new Quest(store); assert.ok(q2.unlocked('monsters', 'crab') && q2.unlocked('zones', 'lake') && q2.unlocked('drops', 'wet_leaf'), '讀檔保留');
  const page = (want, has = (k, id) => q2.unlocked(k, id)) => codexHTML(has, undefined, want), html = page(), shown = (h) => /id="cx-(\w+)"/.exec(h)[1];
  assert.ok(html.includes('毒蟹') && !html.includes('霧樹人</b>')); assert.ok(html.includes('尚未發現 5 項') && page('zones').includes('尚未發現 8 項') && !html.includes('???'));
  for (const k of Object.keys(CODEX)) assert.equal((page(k).match(/class="locked"/g) || []).length, 1, '每類一列尚未發現');
  // 打開時就看得到第一個發現的東西，不是一片空白；選過的那一類優先
  const only = (kind, id) => (k, e) => k === kind && e === id;
  assert.equal(shown(html), 'monsters'); assert.equal(shown(page(undefined, only('zones', 'nidrat'))), 'zones'); assert.equal(shown(page('fish')), 'fish'); assert.equal(shown(page('nope')), 'monsters'); assert.equal(shown(page(undefined, () => false)), 'monsters');
  assert.equal((page('fish').match(/aria-pressed="true"/g) || []).length, 1); assert.match(page('fish'), /data-jump="fish" aria-pressed="true"/);
  assert.equal((html.match(/data-jump=/g) || []).length, 8);
  assert.ok(html.includes('1 / 6'));
  const bad = parseSave(JSON.stringify({ v: SAVE_VERSION, codex: { monsters: { crab: true, 'x<y': true, mushroom: 1 }, zones: [1] } }));
  assert.deepEqual(bad.codex, { monsters: { crab: true }, zones: {}, drops: {}, fish: {}, herbs: {}, ores: {}, alchemy: {}, goods: {} });
});
await test('魔物模型（第三版）：六個 glb 都在且 ≤ 3MB；蟹的受擊半徑、攻擊距離與頭頂高度配合 2.23 公尺新模型', async () => {
  const { FOE_BODY, FOE_STATS } = await import('../docs/demos/floor-085/combat.js');
  for (const k of ['crab', 'treefolk', 'mushroom']) for (const suf of ['', '_low']) { const st = statSync(join(DIR, 'models', `foe_${k}${suf}.glb`)); assert.ok(st.size > 1000 && st.size < 3 * 1024 * 1024, k + suf); }
  assert.ok(FOE_BODY.crab.r >= 1.2 && FOE_BODY.crab.top >= 2.6); assert.ok(FOE_STATS.crab.reach >= 3);
  for (const k of ['crab', 'treefolk', 'mushroom']) assert.ok(FOE_BODY[k], k);
});
await test('商販：調價、買賣、預算、存檔與每日補貨', () => {
  const price = Object.fromEntries(SHOP_DATA.sell.map((e) => [e.id, e.price]));
  assert.equal(price.f085_vendor_dew, 400); assert.equal(price.f085_vendor_amber, 850); assert.equal(price.f085_vendor_bran, 110);
  assert.equal(SHOP_DATA.sell.length, 10); assert.equal(SHOP_DATA.buy.length, 34);
  for (const e of SHOP_DATA.sell) { const st = statSync(join('docs/demos/floor-085/icons', `${e.id}.webp`)); assert.ok(st.size > 1000 && st.size <= 500 * 1024, e.id); }
  for (const ev of ['buy', 'sell', 'insufficient', 'full', 'limit', 'bye']) assert.ok(tradeLine(ev), ev);
  const mem = new Map(), store = { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, String(v)) };
  let t = new Date(2026, 0, 1, 10).getTime(); const now = () => t;
  const bag = mkBag(store), wallet = createWallet(store), shop = createVendorShop({ bag, wallet, store, now });
  assert.equal(wallet.col(), START_COL);
  assert.equal(shop.buy('f085_vendor_dew', 1, { txId: 'a' }).ok, true);
  assert.equal(wallet.col(), START_COL - 400); assert.equal(bag.count('f085_vendor_dew'), 1);
  assert.equal(shop.buy('f085_vendor_dew', 1, { txId: 'a' }).duplicate, true); assert.equal(wallet.col(), START_COL - 400);
  const r = shop.buy('f085_vendor_pick', 1); assert.equal(r.ok, false); assert.equal(resultEvent(r, 'buy'), 'insufficient');
  bag.add('seal_horn', 9);
  let sold = 0; while (shop.sell('seal_horn', 1).ok) sold++;
  assert.equal(sold, 5); assert.equal(resultEvent(shop.sell('seal_horn', 1), 'sell'), 'limit');
  assert.equal(shop.sell('f085_vendor_dew', 1).ok, false);
  // 重新讀檔：Col、背包、庫存都還在
  const bag2 = mkBag(store), w2 = createWallet(store), shop2 = createVendorShop({ bag: bag2, wallet: w2, store, now });
  assert.equal(w2.col(), wallet.col()); assert.equal(bag2.count('seal_horn'), 4); assert.equal(shop2.stock('f085_vendor_dew'), 5);
  assert.equal(shop2.budgetLeft(), 9600 - 5 * 1750);
  t += 86400000; assert.equal(shop2.stock('f085_vendor_dew'), 6); assert.equal(shop2.budgetLeft(), 9600);
});
await test('生活技能：資料對應共用小遊戲、每區有魚有藥、收購清單的魚藥礦都拿得到、缺共用模組時關閉', async () => {
  assert.equal(LIFE_DATA.fish.length, 9); assert.equal(LIFE_DATA.herbs.length, 8); assert.equal(LIFE_DATA.ores.length, 5); assert.equal(LIFE_DATA.alchemy.length, 5);
  for (const z of ['lake', 'passage', 'grotto']) for (const h of [7, 12, 17, 22]) for (const w of ['clear', 'fog', 'rain']) assert.ok(fishFor(z, h, w).species.length > 0, `${z} ${h} ${w}`);
  assert.deepEqual(fishFor('lake', 7, 'fog').species.map((f) => f.id), ['f085_fish_01']); assert.equal(fishFor('lake', 7, 'fog').relaxed, false);
  assert.equal(herbsFor('shroud').length, 4); assert.equal(herbsFor('bounty').length, 4);
  for (const r of LIFE_DATA.alchemy) for (const id of r.order) assert.ok(lifeInfo(id), `${r.id} ${id}`);
  for (const e of SHOP_DATA.buy) assert.ok(lifeInfo(e.id), `buy-back item has a source: ${e.id}`);
  assert.deepEqual(missingFor(LIFE_DATA.alchemy[0], { count: () => 0 }), LIFE_DATA.alchemy[0].order);
  assert.equal(gameHour(true), 22); assert.ok(['clear', 'fog', 'rain'].includes(weatherAt(0)));
  assert.equal(await loadMinigames('./no-such-dir/'), null);
  // 開關：生活技能已開啟（共用小遊戲在 main）；網址 ?minigames=1 也能打開；init 傳 false 時不載入模組
  assert.equal(FLOOR.minigames, true); assert.equal(minigamesEnabled(''), true); assert.equal(minigamesEnabled('?nologin&minigames=1'), true);
  const L = Object.create(Life.prototype); L.spots = []; let loaded = false;
  assert.equal(await Life.prototype.init.call(Object.assign(L, { scene: { add: () => { loaded = true; } } }), [{ kind: 'herbs', x: 0, y: 0 }], './x/', false), false);
  assert.equal(L.spots.length, 0); assert.equal(loaded, false);
  const ids = [...LIFE_DATA.fish, ...LIFE_DATA.herbs, ...LIFE_DATA.ores].map((x) => x.id).concat(LIFE_DATA.alchemy.flatMap((a) => [a.id, a.failure.item]));
  assert.equal(ids.length, 32);
  for (const id of ids) { const st = statSync(join(DIR, 'icons', `${id}.webp`)); assert.ok(st.size > 500 && st.size <= 500 * 1024, id); }
});
await test('Boss 第二輪模型：封印角與水脈材質都在（右頭斷時藏角、水脈脈動）', () => {
  for (const suf of ['', '_low']) { const j = glbJson(join(DIR, 'models', `boss_trihead${suf}.glb`));
    assert.ok(j.nodes.some((n) => n.name === 'SealHornRightMesh'), 'horn' + suf); assert.ok(j.materials.some((m) => m.name === 'TriheadVeinGlow'), 'vein' + suf); }
  const src = readFileSync(join(DIR, 'models.js'), 'utf8'); assert.match(src, /SealHornRightMesh/); assert.match(src, /1\.7 \+ 0\.5 \* Math\.sin/);
});
await test('生活與商品圖鑑：41 項涵蓋全部生活物品與商品；進背包（商品＝買下）才解鎖並存進主線存檔', () => {
  const want = { fish: LIFE_DATA.fish.map((x) => x.id), herbs: LIFE_DATA.herbs.map((x) => x.id), ores: LIFE_DATA.ores.map((x) => x.id),
    alchemy: LIFE_DATA.alchemy.flatMap((a) => [a.id, a.failure.item]), goods: SHOP_DATA.sell.map((e) => e.id) };
  let total = 0;
  for (const [k, ids] of Object.entries(want)) { assert.deepEqual(CX[k].map((e) => e.id).sort(), [...ids].sort(), k); for (const id of ids) assert.equal(codexKindOf(id), k); total += ids.length; }
  assert.equal(total, 42);
  for (const e of SHOP_DATA.sell) assert.ok(CX.goods.find((g) => g.id === e.id).source.endsWith(`（${e.price} Col）`), e.id);
  assert.ok(CX.goods.find((g) => g.id === 'f085_vendor_dew').source.includes('400 Col')); assert.equal(codexKindOf('wet_leaf'), 'drops'); assert.equal(codexKindOf('nope'), null);
  const mem = new Map(), store = { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, String(v)) };
  const q = new Quest(store);
  assert.equal(q.unlocked('fish', 'f085_fish_01'), false);
  assert.ok(!cxHTML((k, id) => q.unlocked(k, id), undefined, 'fish').includes('fish:f085_fish_01'));
  assert.equal(q.unlock('fish', 'f085_fish_01'), true); assert.equal(q.unlock('fish', 'f085_fish_01'), false);
  q.unlock('goods', 'f085_vendor_dew');
  const q2 = new Quest(store); assert.ok(q2.unlocked('fish', 'f085_fish_01') && q2.unlocked('goods', 'f085_vendor_dew'));
  const page = (kind) => cxHTML((k, id) => q2.unlocked(k, id), (id) => `src="./icons/${id}.webp"`, kind), html = page('fish');
  assert.match(html, /<h3 id="cx-fish">魚<small>1 \/ 9<\/small>/); assert.match(page('goods'), /<h3 id="cx-goods">商品<small>1 \/ 10<\/small>/); assert.match(html, /src="\.\/icons\/f085_fish_01\.webp"/);
});
const memStore = () => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)) }; };
await test('藥水：1,000→1,300（12 秒）、共用 30 秒冷卻、用不了時不扣不進冷卻、倒下停止回復、手機鍵先晨露', () => {
  const bag = mkBag(memStore()); bag.add(POTIONS.dew.id, 2); bag.add(POTIONS.amber.id, 1);
  const pc = { hp: 1000, dead: false }, c = { talking: false, minigame: false };
  const P = createPotions({ bag, pc, maxHp: 1500, ctx: () => c });
  const r = P.use('dew'); assert.ok(r.ok); assert.equal(r.msg, '使用晨露回復藥，開始回復'); assert.equal(bag.count(POTIONS.dew.id), 1); assert.equal(P.cooldown, POTION_CD);
  for (let i = 0; i < 130; i++) { P.update(0.1); if (i === 50) pc.hp -= 100; } // 回復途中被咬，回復繼續
  assert.equal(pc.hp, 1200); assert.equal(P.active, false);
  const cd = P.use('amber'); assert.equal(cd.ok, false); assert.equal(cd.reason, 'cooldown'); assert.match(cd.msg, /藥水還在冷卻（17 秒）/); assert.equal(bag.count(POTIONS.amber.id), 1);
  P.update(30); pc.hp = 1500; const full = P.use('dew'); assert.equal(full.reason, 'full'); assert.equal(full.msg, 'HP 已滿，不需要使用晨露回復藥'); assert.equal(P.cooldown, 0); assert.equal(bag.count(POTIONS.dew.id), 1);
  pc.hp = 500; for (const [k, v] of [['talking', 'talking'], ['minigame', 'minigame']]) { c[k] = true; assert.equal(P.use('dew').reason, v); c[k] = false; }
  pc.dead = true; assert.equal(P.use('dew').reason, 'dead'); pc.dead = false;
  assert.equal(bag.count(POTIONS.dew.id), 1); assert.equal(P.cooldown, 0);
  assert.ok(P.use('dew').ok); P.update(3); const mid = pc.hp; pc.dead = true; P.update(1); pc.dead = false; P.update(5); assert.equal(pc.hp, mid, '倒下後回復停止');
  assert.equal(P.use('dew').reason, 'none'); assert.equal(P.use('dew').msg, '背包裡沒有晨露回復藥');
  assert.equal(P.pick(), 'amber'); bag.remove(POTIONS.amber.id, 1); assert.equal(P.pick(), null);
  const pc2 = { hp: 0, dead: false }, b2 = mkBag(memStore()); b2.add(POTIONS.amber.id, 1); const P2 = createPotions({ bag: b2, pc: pc2, maxHp: 1500 }); assert.ok(P2.use('amber').ok); P2.update(20); assert.equal(pc2.hp, 525);
});
await test('釣餌：拋竿才扣；湖畔先浮麩、石窟先沉珠；無餌也能釣；有餌時非常見魚較多', async () => {
  const bag = mkBag(memStore()); assert.equal(baitFor('lake', bag), null);
  bag.add(BAIT.bran, 3); bag.add(BAIT.sinker, 1);
  assert.equal(baitFor('lake', bag), BAIT.bran); assert.equal(baitFor('passage', bag), BAIT.bran); assert.equal(baitFor('grotto', bag), BAIT.sinker);
  bag.remove(BAIT.sinker, 1); assert.equal(baitFor('grotto', bag), BAIT.bran);
  const src = readFileSync(join(DIR, 'life.js'), 'utf8'); assert.match(src, /game\.on\('cast'/); assert.match(src, /bait: !!bait/); assert.match(src, /・無餌/);
  const mg = await import(new URL('../docs/shared/minigames/fishing.js', import.meta.url).href);
  { // 共用模組比較：同一組亂數，有餌時非常見比例較高
    const { pickWeighted } = await import(new URL('../docs/shared/minigames/core.js', import.meta.url).href);
    const sp = LIFE_DATA.fish.filter((f) => f.zones.includes('lake')).map(({ weather: _w, hours: _h, ...f }) => f);
    const rate = (bait) => { let r = 1, rare = 0; const rng = () => ((r = (r * 16807) % 2147483647) / 2147483647); for (let i = 0; i < 1000; i++) { const f = pickWeighted(sp, rng, (x) => (mg.RARITY_WEIGHT[x.rarity] ?? 10) * (x.rarity !== 'common' && bait ? 1.5 : 1)); if (f.rarity !== 'common') rare++; } return rare; };
    assert.ok(rate(false) < rate(true));
  }
});
await test('工具：鎬必需、耐久 30→29、損壞、修理 440／990、Col 不足不修、徒手品質較低、耐久存檔', () => {
  const store = memStore(), bag = mkBag(store), T = createTools({ bag, store });
  assert.equal(T.usable('pick'), false);
  const src = readFileSync(join(DIR, 'life.js'), 'utf8'); assert.match(src, /需要短柄探礦鎬/);
  bag.add(TOOLS.pick.id, 1); T.gained('pick'); assert.equal(T.dur('pick'), 30); assert.equal(T.wear('pick').left, 29); assert.equal(T.label('pick'), '耐久 29/30');
  for (let i = 0; i < 19; i++) T.wear('pick'); assert.equal(T.dur('pick'), 10); assert.equal(T.repairCost('pick'), 440);
  const T2 = createTools({ bag, store }); assert.equal(T2.dur('pick'), 10, '耐久存檔');
  for (let i = 0; i < 9; i++) T.wear('pick'); const last = T.wear('pick'); assert.ok(last.broke); assert.ok(T.broken('pick') && !T.usable('pick')); assert.equal(bag.count(TOOLS.pick.id), 1);
  assert.equal(T.repairCost('pick'), 990);
  let col = 900; const w = { col: () => col, add: (n) => { col += n; } };
  assert.equal(T.repair('pick', w).reason, 'not_enough_col'); assert.equal(col, 900); assert.ok(T.broken('pick'));
  col = 1000; assert.deepEqual(T.repair('pick', w), { ok: true, cost: 990 }); assert.equal(col, 10); assert.equal(T.dur('pick'), 30); assert.equal(T.repair('pick', w).reason, 'full');
  bag.add(TOOLS.pick.id, 1); T.gained('pick'); assert.equal(T.dur('pick'), 30);
  const good = { status: 'success', score: 0.95, quality: 'perfect', intact: 1 };
  const cut = handPenalty(good, 'cut'), dig = handPenalty(good, 'dig');
  assert.ok(cut.score < good.score && dig.score < cut.score); assert.equal(cut.intact, 0.75); assert.equal(dig.intact, 0.5); assert.notEqual(dig.quality, 'perfect');
  assert.equal(handPenalty(good, 'pinch'), good, '摘花徒手不扣');
});
await test('帶路人教學：條件滿足才播、播完即接取（跳過也算）、不重播、主線與原支線優先、小遊戲推進、交付領工具', () => {
  const store = memStore(), q = new Quest(store);
  const r0 = q.interact('heqing'); assert.ok(!r0.accepted, '主線第一步先播主線');
  q.interact('barrel'); assert.ok(q.flag('flag_f085_route_taken'));
  const r1 = q.interact('heqing'); assert.equal(r1.accepted, 'one-white-stroke'); assert.equal(r1.lines.length, 5); assert.deepEqual(r1.lines.at(-1), ['系統', '接取支線「補一道白線」。']);
  assert.deepEqual(r1.give, ['wet_leaf', 'f085_ores_01']);
  assert.ok(r1.lines.slice(0, 4).every((l) => ['smile', 'worry', 'none'].includes(l[2])));
  assert.ok(q.journal().some((j) => j.title === '補一道白線'));
  const q2 = new Quest(store); assert.ok(!q2.interact('heqing').accepted, '重新整理後不重播');
  assert.equal(q2.teachHints().shears, true); assert.equal(q2.teachHints().herb, 'f085_herbs_01');
  assert.equal(q2.lifeResult('herbs', { status: 'fail' }), null);
  assert.deepEqual(q2.lifeResult('herbs', { status: 'success', item: 'f085_herbs_01' }), ['one-white-stroke', 'herb']);
  assert.deepEqual(q2.lifeResult('alchemy', { status: 'success', item: 'f085_alchemy_01' }), ['one-white-stroke', 'brew']);
  const d = q2.interact('heqing'); assert.equal(d.take, 'f085_alchemy_01'); assert.equal(d.reward, 'f085_vendor_shears'); assert.equal(q2.side('one-white-stroke') === 'done' || q2.side('one-white-stroke') === 'ready', true);
  // 岑舟：原支線「兩隻左腳鞋」先給，下一次才教學
  q2.set('flag_f085_lights_read'); q2.s.step = 3;
  assert.equal(q2.interact('cenzhou').accepted, undefined); assert.equal(q2.side('two-left-shoes'), 'active');
  assert.equal(q2.interact('cenzhou').accepted, 'across-the-petals'); assert.equal(q2.teachHints().fish, 'f085_fish_01');
  // 邵衡：條件未到不教
  q2.s.step = 3; assert.ok(!q2.skill('shaoheng'));
  q2.set('flag_f085_flow_traced'); q2.s.step = 4; q2.interact('shaoheng'); assert.equal(q2.interact('shaoheng').accepted, 'under-the-seam'); assert.equal(q2.teachHints().pick, true);
  assert.equal(TEACH.cenzhou.lines.length, 4); assert.equal(TEACH.shaoheng.lines.length, 5);
  for (const [qid, c] of Object.entries(SKILL_STEPS)) assert.ok(c.done.length && c.wait.length, qid);
});
await test('教學材料與練習竿：借來的不能賣、多出來的照常收、用掉後鎖定跟著減；岑舟給短節練習竿', () => {
  const mem = new Map(), store = { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, String(v)) };
  const bag = mkBag(store), wallet = createWallet(store), lock = createTutorialLock(store, bag), shop = createVendorShop({ bag, wallet, store, lock, now: () => new Date(2026, 0, 1, 10).getTime() });
  bag.add('wet_leaf', 1); lock.add('wet_leaf');
  assert.equal(shop.sell('wet_leaf', 1).ok, false);
  bag.add('wet_leaf', 1); assert.equal(shop.sell('wet_leaf', 1).ok, true); assert.equal(bag.count('wet_leaf'), 1);
  assert.equal(shop.sell('wet_leaf', 1).ok, false);
  bag.remove('wet_leaf', 1); bag.add('wet_leaf', 1); assert.equal(shop.sell('wet_leaf', 1).ok, true); // 用掉後鎖定歸零
  assert.equal(createTutorialLock(store).locked('wet_leaf'), 0);
  assert.equal(SKILL_STEPS['across-the-petals'].tool, 'f085_practice_rod');
  assert.ok(SKILL_STEPS['across-the-petals'].give.includes('f085_vendor_bran'));
  assert.equal(lifeInfo('f085_practice_rod').name, '短節練習竿');
  assert.equal(shop.sell('f085_practice_rod', 1).ok, false);
});
await test('希爾文：開石脊且目擊後才能互動；開口即寫 met；兩個選項都回應並起飛；旗標存檔保留', async () => {
  const mem = new Map(), store = { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, v) };
  const q = new Quest(store);
  assert.ok(!q.available().includes('sylvernPerch'));
  q.set('flag_f085_ridge_open'); assert.ok(!q.available().includes('sylvernPerch'), '未目擊');
  q.set('flag_f085_sylvern_seen'); q.save(); assert.ok(q.available().includes('sylvernPerch'));
  const r = q.interact('sylvernPerch'); assert.equal(r.choice.id, 'sylvern'); assert.equal(r.choice.options.length, 2); assert.ok(q.flag('flag_f085_sylvern_met'));
  for (const i of [0, 1]) { const c = q.choose('sylvern', i); assert.equal(c.sylvern, 'leave'); assert.equal(c.lines.length, 2); }
  assert.ok(!q.available().includes('sylvernPerch'), '對話後不再互動');
  const q2 = new Quest(store); assert.ok(q2.flag('flag_f085_sylvern_seen') && q2.flag('flag_f085_sylvern_met'), '讀檔保留');
  assert.ok(walkable(SPOTS.sylvernPerch.x, SPOTS.sylvernPerch.y));
  for (const id of ['fisher', 'vendor', 'child']) { const a = q2.interact(id).lines[0][1], b = q2.interact(id).lines[0][1]; assert.ok(/希爾文|尾巴|一長兩短/.test(a), id + ' 傳聞'); assert.notEqual(a, b, id + ' 傳聞只說一次'); }
});
await test('旅店：隨時可住；HP 滿不收費、錢不夠不住、住了回滿並存檔；不住只道別', async () => {
  const { INN_PRICE } = await import('../docs/demos/floor-085/quest.js');
  const q = new Quest(null); assert.ok(q.available().includes('inn')); assert.ok(SPOTS.inn && walkable(SPOTS.inn.x, SPOTS.inn.y));
  const r = q.interact('inn'); assert.equal(r.choice.id, 'inn'); assert.match(r.lines[0][1], new RegExp(String(INN_PRICE)));
  let state = 'full'; q.innRest = () => state;
  assert.ok(!q.choose('inn', 0).rest); state = 'poor'; const p = q.choose('inn', 0); assert.ok(!p.rest && /不夠/.test(p.lines[0][1]));
  state = 'ok'; assert.ok(q.choose('inn', 0).rest);
  let called = false; q.innRest = () => { called = true; return 'ok'; }; assert.ok(!q.choose('inn', 1).rest); assert.ok(!called, '選「不用了」不收費');
});
await test('小地圖標記：開場只有禾青、商販、旅店；解鎖後才出現岑舟、邵衡；希爾文只在可互動時標出', async () => {
  const { minimapPois } = await import('../docs/demos/floor-085/quest.js');
  const ids = (q) => minimapPois(q).map((p) => p.id).sort();
  const q = new Quest(null); assert.deepEqual(ids(q), ['heqing', 'inn', 'vendor']);
  for (const p of minimapPois(q)) assert.ok(p.ch.length === 1 && Number.isFinite(p.x) && Number.isFinite(p.y), 'one-char label and position');
  q.s.step = 3; assert.ok(ids(q).includes('cenzhou') && ids(q).includes('shaoheng'));
  q.set('flag_f085_ridge_open'); q.set('flag_f085_sylvern_seen'); assert.ok(ids(q).includes('sylvernPerch'));
  q.set('flag_f085_sylvern_met'); assert.ok(!ids(q).includes('sylvernPerch'));
});
await test('鮮蟹：湖畔出沒、鉗擊無毒；毒蟹在石槽且帶毒；兩者都有圖鑑與掉落，主要掉落不同', async () => {
  const { FOE_STATS, FOE_BODY } = await import('../docs/demos/floor-085/combat.js');
  const { DROPS } = await import('../docs/demos/floor-085/drops.js');
  const { CODEX } = await import('../docs/demos/floor-085/codex.js');
  assert.equal(FOE_STATS.freshcrab.name, '鮮蟹'); assert.ok(!FOE_STATS.freshcrab.status, '鮮蟹無毒'); assert.deepEqual(FOE_STATS.crab.status, ['poison']);
  assert.ok(FOE_BODY.freshcrab);
  const mons = Object.fromEntries(CODEX.monsters.map((m) => [m.id, m.name])); assert.equal(mons.freshcrab, '鮮蟹'); assert.equal(mons.crab, '毒蟹');
  assert.equal(DROPS.freshcrab[0][0], 'crab_pincer'); assert.equal(DROPS.crab[0][0], 'trough_shell');
  const src = readFileSync(join(DIR, 'models.js'), 'utf8'); assert.match(src, /\['freshcrab', 'lake'/); assert.match(src, /\['crab', 'passage'/);
});
await test("鮮蟹漁獲：湖畔傍晚到清晨可釣、有價、有圖示與圖鑑", async () => {
  const { LIFE_DATA } = await import("../docs/demos/floor-085/life-data.js");
  const { SHOP_DATA } = await import("../docs/demos/floor-085/shop-data.js");
  const { CODEX_LIFE } = await import("../docs/demos/floor-085/codex-life.js");
  const c = LIFE_DATA.fish.find((f) => f.id === "f085_fish_09"); assert.equal(c.name, "鮮蟹"); assert.deepEqual(c.zones, ["lake"]);
  assert.ok(fishFor("lake", 22, "clear").species.some((f) => f.id === "f085_fish_09")); assert.ok(!fishFor("lake", 12, "clear").species.some((f) => f.id === "f085_fish_09"));
  assert.equal(SHOP_DATA.buy.find((e) => e.id === "f085_fish_09").price, 180); assert.ok(CODEX_LIFE.fish.some((f) => f.id === "f085_fish_09"));
  assert.ok(statSync(join(DIR, "icons", "f085_fish_09.webp")).size > 1000);
});
await test("審查修正：H 熱鍵限 ?debug、希爾文卸載釋放、播放重試節流、Bloom 尺寸夾限", async () => {
  const rd = (f) => readFileSync(join(DIR, f), "utf8");
  assert.match(rd("world.js"), /params\.has\('debug'\) && e\.code === 'KeyH'/);
  const sy = rd("sylvern.js"); assert.match(sy, /this\.shadow\.material\.dispose\(\)/); assert.match(sy, /uncacheRoot\(this\.g\)/); assert.match(sy, /clearTimeout\(this\.perchT\)/); assert.match(sy, /catch \(err\) \{ this\.askAt = performance\.now\(\) \+ AGAIN/);
  const au = rd("audio.js"); assert.match(au, /if \(this\.blocked\) return/); assert.doesNotMatch(au, /a\.paused\) a\.play\(\)/);
  assert.match(rd("post.js"), /qW = Math\.max\(1, W >> 2\)/);
});
await test('合照（S37）：共用模組與第 24 層相同、姿勢 A/C/D、樓層名浮水印、P 鍵與頂列相機鈕、戰鬥與手機面數檢查', async () => {
  const { groupPoses, poseFor } = await import('../docs/demos/floor-024/group-poses.js');
  assert.deepEqual(groupPoses.map((p) => p.id), ['cross', 'peace', 'signature']);
  for (const set of groupPoses) for (const [id, slot] of [['kirito', 'center'], ['asuna', 'left'], ['yuuki', 'right']]) assert.ok(poseFor(set, id, slot), `${set.id} ${id}`);
  const { watermarkText, readiness } = await import('../docs/shared/group-photo/group-photo-core.js');
  const name = /name_zh: "第 85 層：([^"]+)"/.exec(readFileSync(join(DIR, '../../../floors/floor-085/README.md'), 'utf8'))[1];
  const w = readFileSync(join(DIR, 'world.js'), 'utf8');
  assert.ok(w.includes(`floorName: '第 85 層 ${name}'`), '浮水印用樓層名');
  assert.match(watermarkText({ floor: `第 85 層 ${name}`, date: false }), /^SAO 100 Floors · 第 85 層 尼德拉特與清流石窟/);
  assert.equal(readiness({ busy: false, canShoot: () => true, budget: () => 'solo' }).solo, true);
  assert.match(w, /photo\.button\(\{ className: 'round gp-desk', title: byDevice\('合照（P）', '合照'\) \}\)/);
  assert.match(w, /頭目戰中無法合照/); assert.match(w, /戰鬥中無法合照/); assert.match(w, /d < 15\) near = true/);
  assert.match(w, /PHONE_TRIS = 50000/); assert.match(w, /'solo'/);
  assert.match(w, /const photoTrim = /); assert.match(w, /photoTrim\.update\(\)/); assert.match(w, /function countView\(cam\)/);
  const gf = readFileSync(join(DIR, 'group-photo-floor.js'), 'utf8');
  assert.match(gf, /set\.id === 'cross' && want\.sword/); assert.match(gf, /want\.hipHand/);
  assert.ok(poseFor(groupPoses[1], 'kirito', 'center').hipHand, '比 V：主控左手扠腰');
  assert.match(readFileSync(join(DIR, 'group-photo-floor.js'), 'utf8'), /key: 'KeyP'/);
  assert.match(readFileSync(join(DIR, 'index.html'), 'utf8'), /html\.gp-busy body>\*:not\(#stage\)/);
});
test('匯入的本層、別層與共用模組檔案都存在', () => {
  const seen = new Set(), queue = ['world.js', 'index.html'].map((f) => join(DIR, f)), missing = [];
  while (queue.length) {
    const file = queue.pop();
    if (seen.has(file)) continue;
    seen.add(file);
    for (const [, path] of readFileSync(file, 'utf8').replace(/^\s*(?:\/\/|\*|\/\*).*$/gm, '').matchAll(/(?:\bfrom\s*|\bimport\s*\(?\s*)['"](\.{1,2}\/[^'"?]+)/g)) {
      const next = join(file, '..', path);
      if (statSync(next, { throwIfNoEntry: false })) queue.push(next); else missing.push(`${file} -> ${path}`);
    }
  }
  assert.deepEqual(missing, []);
  assert.ok(seen.size > 30);
});
test('遠處建築的可見三角形資料與模型一致', () => {
  const far = JSON.parse(readFileSync(join(DIR, 'models/far-tris.json'), 'utf8')), found = new Set();
  for (const f of readdirSync(join(DIR, 'models')).filter((f) => /^bld_.*_low\.glb$/.test(f))) {
    const buf = readFileSync(join(DIR, 'models', f)), g = JSON.parse(buf.subarray(20, 20 + buf.readUInt32LE(12)));
    for (const node of g.nodes) {
      const d = far[node.name]; if (!d || node.mesh === undefined) continue;
      found.add(node.name);
      assert.equal(g.accessors[g.meshes[node.mesh].primitives[0].indices].count, d.tris * 3, `${node.name} 改過模型後要重跑 scripts/bake_floor_085_far.py`);
      assert.equal(d.seen.length, 8);
      for (const b of d.seen) assert.equal(Buffer.from(b, 'base64').length, Math.ceil(d.tris / 8));
    }
  }
  assert.deepEqual([...found].sort(), Object.keys(far).sort());
});
test('介面擺放：空位時放在原位，被擋住就移到最近的空位，沒有空位時回報重疊', () => {
  const box = (left, top, right, bottom) => ({ left, top, right, bottom });
  assert.deepEqual([freeSpot(100, 40, [], 400, 300, 12)].map((s) => [s.x, s.y, s.hit])[0], [150, 12, 0]);
  const wall = box(0, 0, 400, 60), s = freeSpot(100, 40, [wall], 400, 300, 12);
  assert.ok(s.hit === 0 && s.x === 150 && s.y > 60 && s.y < 70);
  assert.ok(freeSpot(100, 40, [box(0, 0, 400, 300)], 400, 300, 12).hit > 0);
});

// 穿模：腳下高度與碰撞（實際畫面的比對在 browser_floor_085_clip.py）
await test('隔著格線的牆也擋得住，每個方向都一樣', () => {
  for (const edge of [4, 16, -32, 48]) for (const flip of [false, true]) {
    const c = new Collider(), at = (u, v) => (flip ? [v, u] : [u, v]);
    c.addBox(...at(edge + 0.5, 2), ...at(0.499, 3)); // 牆面貼著格線，站的人在鄰格
    assert.ok(c.blocked(...at(edge - 0.2, 2), 0.4), `格線 ${edge}`); assert.ok(!c.blocked(...at(edge - 0.5, 2), 0.4));
  }
  const c = new Collider(); c.addCircle(16.3, 16.3, 0.25, 'a'); assert.ok(c.blocked(15.9, 15.9)); assert.equal(c.hit(15.9, 15.9, 0.4, new Set(['b'])), null);
});
await test('腳站在地坪上，不沉進地形', () => {
  const at = (id) => NODES.find((n) => n.id === id), hall = at('hall'), hh = heightAt(hall.x, hall.y), room = at('sluice');
  assert.ok(Math.abs(groundAt(hall.x + 5, hall.y) - hh - 0.65) < 1e-6); assert.ok(Math.abs(groundAt(hall.x, hall.y + 25) - hh - 0.42) < 1e-6);
  assert.ok(Math.abs(groundAt(room.x + 10, room.y) - heightAt(room.x, room.y) - 0.35) < 1e-6); assert.equal(groundAt(0, 0), 0.96);
  assert.ok(groundAt(88, -110) < -4, '離湖的低地不墊高到水面');
});
await test('陡坡走不上去；主線來回都走得過', () => {
  let steep = 0;
  for (const low of [false, true]) { globalThis.__f085LowSpec = low;
    for (let x = -230; x < 120; x += 7.3) for (let y = 1180; y < 1500; y += 7.1) for (const [dx, dy] of [[0.1, 0], [0, 0.1]]) {
      if (!canClimb(x, y, x + dx, y + dy) || !canClimb(x + dx, y + dy, x, y)) steep++;
    }
    for (let i = 0; i + 1 < ROUTE.length; i++) { const a = ROUTE[i], b = ROUTE[i + 1], n = Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / 0.2);
      for (let k = 0; k < n; k++) { const p = [a.x + (b.x - a.x) * k / n, a.y + (b.y - a.y) * k / n], q = [a.x + (b.x - a.x) * (k + 1) / n, a.y + (b.y - a.y) * (k + 1) / n]; assert.ok(canClimb(...p, ...q) && canClimb(...q, ...p), `主線 (${p.map(Math.round)}) 走得過`); } }
  }
  delete globalThis.__f085LowSpec; assert.ok(steep > 50);
});
console.log(`# ${n} tests passed`);
