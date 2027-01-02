import assert from 'node:assert/strict';
import test from 'node:test';
import { ELITE, FIELD, createElites, eliteName, stronger } from '../elite.js';
import { createEliteLook } from '../elite-look.js';

const box = () => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v), m }; };
const crab = { name: '蟹', health: 300, harm: 95, exp: 1, reach: 3, tele: .7, sense: 8 };
const place = (extra) => ({ kind: 'crab', at: [0, 0], ...extra });

test('強化：名字、體力、攻擊、經驗照倍率，指定的長度照體型放大，其餘不變，原本的那份不動', () => {
  const was = structuredClone(crab), big = stronger(crab, { scale: ['reach'] });
  assert.deepEqual(big, { ...crab, name: '蟹 [菁英]', health: 600, harm: 119, exp: 2, reach: 3 * ELITE.scale });
  assert.deepEqual(crab, was);
  const other = stronger({ name: '樹人', hp: 480, atk: 170 }, { health: ['hp'], harm: ['atk'] });
  assert.deepEqual(other, { name: '樹人 [菁英]', hp: 960, atk: 213 });
  assert.equal(eliteName('蟹'), '蟹 [菁英]');
});

test('出現：照機率、一區一隻，每次出現重新擲；同一份數值只算一次', () => {
  let dice = 0; const e = createElites({ key: 't', random: () => dice }), a = {}, b = {}, c = {};
  const spec = e.roll('湖', place(), a, crab);
  assert.equal(spec.name, '蟹 [菁英]');
  assert.equal(e.roll('湖', place(), b, crab), null, '這一區已經有一隻');
  assert.equal(e.roll('林', place(), c, crab), spec);
  assert.equal(e.roll('湖', place(), a, crab), spec, '自己再出現時不算佔位');
  dice = FIELD.chance; assert.equal(e.roll('湖', place(), a, crab), null);
  dice = 0; assert.equal(e.roll('湖', place(), b, crab), spec);
  e.left('湖'); assert.equal(e.roll('湖', place(), a, crab), spec, '收起這一區之後重新算');
  let n = 0; const r = createElites({ key: 't', random: (() => { let s = 1; return () => (s = s * 16807 % 2147483647) / 2147483647; })(), rules: { ...FIELD, most: Infinity } });
  for (let i = 0; i < 20000; i++) if (r.roll('湖', place(), {}, crab)) n++;
  assert.ok(Math.abs(n / 20000 - FIELD.chance) < .01, String(n));
});

test('擊倒後這一區要等，重開網頁照算；普通的被擊倒不算；每層的鍵各自一份', () => {
  const store = box(); let t = 1e6; const make = (key = 't') => createElites({ key, store, now: () => t, random: () => 0 });
  let e = make(); const a = {}, b = {};
  e.roll('湖', place(), a, crab); e.fell('湖', b); assert.equal(store.m.size, 0); e.fell('湖', a);
  assert.equal(e.roll('湖', place(), a, crab), null); assert.ok(e.roll('林', place(), b, crab), '別區照常');
  e = make(); assert.equal(e.roll('湖', place(), a, crab), null);
  assert.ok(make('別層').roll('湖', place(), a, crab));
  t += FIELD.cooldown; assert.ok(make().roll('湖', place(), a, crab));
  e = make(); const c = {}; e.roll('岸', place(), c, crab); e.fell('岸', c); assert.deepEqual(Object.keys(JSON.parse(store.getItem('t'))), ['岸'], '過期的不留');
});

test('存檔壞掉、時鐘被調回去、存不下或沒有 store，都還能玩', () => {
  let t = 1e6; const a = {};
  for (const bad of ['{', 'null', '[1]', '"x"', '{"湖":"x"}']) { const store = box(); store.setItem('t', bad); assert.ok(createElites({ key: 't', store, now: () => t, random: () => 0 }).roll('湖', place(), a, crab), bad); }
  const store = box(); store.setItem('t', JSON.stringify({ 湖: 1e12 })); const e = createElites({ key: 't', store, now: () => t, random: () => 0 });
  assert.equal(e.roll('湖', place(), a, crab), null); t += FIELD.cooldown; assert.ok(e.roll('湖', place(), a, crab), '最多只等一輪');
  const full = createElites({ key: 't', store: { getItem() { throw Error(); }, setItem() { throw Error(); } }, now: () => t, random: () => 0 });
  full.roll('湖', place(), a, crab); full.fell('湖', a); assert.equal(full.roll('湖', place(), a, crab), null);
  assert.throws(() => createElites({}), /key/);
});

test('地點：不站在傳送門旁，也不站在看得到剛到的人的地方；巡邏路線每一公尺都算；指定的種類不會是', () => {
  const rules = { ...FIELD, safe: { gate: 40 }, never: ['fish'] }, asked = [];
  const e = createElites({ key: 't', random: () => 0, rules, near: (x, z, safe, reach) => { asked.push(reach); return Math.hypot(x - 100, z) < Math.max(safe.gate, reach); } });
  assert.ok(e.may(place(), crab)); assert.equal(asked[0], 8 + FIELD.spare);
  assert.ok(!e.may(place({ at: [61, 0] }), crab)); assert.ok(e.may(place({ at: [59, 0] }), crab));
  assert.ok(!e.may(place({ at: [59, 0], stroll: 40 }), crab), '散步會走過去');
  assert.ok(!e.may(place({ patrol: [[0, 0], [200, 0]] }), crab)); assert.ok(e.may(place({ patrol: [[0, 0], [0, 200]] }), crab));
  assert.ok(!e.may(place({ novice: true }), crab)); assert.ok(!e.may(place({ kind: 'fish' }), crab));
  e.force = true; assert.equal(e.roll('湖', place({ kind: 'fish' }), {}, crab), null); assert.ok(e.roll('湖', place({ at: [100, 0] }), {}, crab)); assert.equal(e.force, false);
});

test('樓層可以換自己的強化方式與規則', () => {
  const vary = (spec, at) => ({ ...spec, from: at.kind }), e = createElites({ key: 't', random: () => .5, vary, rules: { ...FIELD, chance: 1, most: 2 } });
  assert.deepEqual([{}, {}, {}].map((f) => e.roll('湖', place(), f, crab)?.from), ['crab', 'crab', undefined]);
});

test('換色：接在材質原本的程式碼後面，只加一次；變回原色不必重新編譯；明暗不變', () => {
  const look = createEliteLook(), seen = [], m = { onBeforeCompile: () => seen.push('own'), customProgramCacheKey: () => 'k', version: 0, set needsUpdate(v) { this.version++; } };
  look.add(m); look.add(m); assert.equal(m.version, 1); assert.equal(m.customProgramCacheKey(), 'kelite-look');
  const shader = { uniforms: {}, fragmentShader: 'void main(){\n#include <map_fragment>\n}' }; m.onBeforeCompile(shader);
  assert.deepEqual(seen, ['own']); assert.equal(shader.fragmentShader.split('uniform vec2 uTurn').length, 2); assert.match(shader.fragmentShader, /#include <map_fragment>\s*diffuseColor\.rgb = eliteColor/);
  const lamp = { onBeforeCompile() {} }, own = { uniforms: {}, fragmentShader: '#include <map_fragment>\n#include <emissivemap_fragment>' }; look.add(lamp, { glow: true }); lamp.onBeforeCompile(own);
  assert.match(own.fragmentShader, /totalEmissiveRadiance = eliteColor/); assert.notEqual(lamp.customProgramCacheKey(), 'elite-look');
  assert.deepEqual({ ...shader.uniforms.uTurn.value }, { x: 1, y: 0 });
  look.wear(ELITE.hue, .5); assert.equal(shader.uniforms.uTurn.value.x, Math.cos(ELITE.hue)); assert.equal(shader.uniforms.uShade.value, .5);
  look.wear(); assert.deepEqual([shader.uniforms.uTurn.value.x, shader.uniforms.uShade.value], [1, 1]); assert.equal(m.version, 1);
});
