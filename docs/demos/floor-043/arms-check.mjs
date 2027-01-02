// 限定武器的檢查：配方對得上手冊、材料拿得到、強化的花費和失敗、存檔往返，以及四把的特性。無需瀏覽器。
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { memoryAdapter, openSave, validate } from '../../shared/aincrad-save/save.js';
import { BASE, COOL, FEATHER, TOP, armOf, arms, attackOf, bankArms, feeOf, fees, fixOf, goods, holdArm, keyOf, noteArms, odds, priceOf, putArm, readArms, scuff, sources, tokens, unarmed, work } from './arms-plan.js';
import { createDuel, JUST } from './duel.js';
import { loot, planOf, wilds } from './duel-plan.js';
import { bills } from './story.js';
import { kindred } from './wares.js';

const rules = JSON.parse(readFileSync(new URL('../../shared/stats/stats-rules.json', import.meta.url))),
  manual = readFileSync(new URL('../../../floors/floor-043/systems-and-gear.md', import.meta.url), 'utf8');

// ---- 資料 ----
const kinds = Object.fromEntries(wilds.map((q) => [q.kind, planOf(q.kind)]));
assert.equal(Object.keys(arms).length, 4);
const found = new Set([...Object.values(kinds).flatMap((k) => k.drops.map((d) => d.id)), ...Object.values(tokens), FEATHER]);
for (const [key, a] of Object.entries(arms)) {
  const row = manual.split('\n').find((l) => l.includes('`' + a.id + '`'));
  assert(row, a.id + ' 不在手冊裡');
  assert(row.includes(`${a.atk} / ${a.wear.toLocaleString('en-US')}`), key + ' 攻擊或耐久和手冊不一致');
  assert(row.includes(a.col.toLocaleString('en-US') + ' Col') && row.includes(priceOf(key, ['metal']).toLocaleString('en-US') + ' Col'), key + ' 工錢和手冊不一致');
  assert.equal(keyOf(a.id), key);
  assert.equal(loot[a.id].category, 'equipment');
  assert(a.needs.every((r) => kindred.includes(r)));
  for (const id of Object.keys(a.items)) assert(loot[id] && sources[id] && found.has(id), id + ' 沒有來源');
  for (const t of [a.name, a.sort, a.note]) assert(t.length === 2 && !/魔法|附魔|magic/i.test(t.join()));
}
// 破境裝備和武器不搶同一份材料。
const used = new Set(Object.values(bills).flatMap((b) => Object.keys(b.items)));
for (const a of Object.values(arms)) for (const id of Object.keys(a.items)) assert(!used.has(id), id + ' 也是別張帳單的材料');
assert(Object.keys(goods).every((id) => loot[id]));

// ---- 花費 ----
{
  const cost = (realms) => fees.reduce((n, _, i) => n + feeOf(i, realms) / odds[i], 0);
  assert.equal(fees.length, TOP);
  assert(odds.every((p, i) => p > 0 && (!i || p <= odds[i - 1])));
  // 手冊：強化 +1 到 +10 一共七千到一萬柯爾。
  assert(cost(['fire']) >= 7000 && cost(['fire']) <= 10000, '強化期望花費 ' + cost(['fire']));
}
const stash = (col, items = {}) => {
  const bag = { ...items };
  return { bag, col: () => col, add: (n) => (col += n), count: (id) => bag[id] ?? 0, take: (id, n) => (assert(bag[id] >= n), (bag[id] -= n)) };
};
{
  const full = (key) => ({ ...arms[key].items });
  for (const key in arms) {
    const realms = arms[key].needs,
      book = stash(20000, full(key));
    if (realms.length) assert.equal(work(book, 'craft', key, { realms: [] }).reason, 'locked');
    const r = work(book, 'craft', key, { realms });
    assert.deepEqual(r.gear, { level: 0, left: arms[key].wear });
    assert.equal(book.col(), 20000 - priceOf(key, realms));
    assert(Object.values(book.bag).every((n) => n === 0));
    assert.equal(work(book, 'craft', key, { realms, gear: r.gear }).reason, 'owned');
  }
  // 少一樣材料或少一塊錢都不動。
  const poor = stash(8499, full('sword'));
  assert.deepEqual([work(poor, 'craft', 'sword', { realms: ['fire', 'metal', 'x'].slice(0, 1).concat('metal') }).ok, poor.col()], [true, 8499 - 6800]);
  const short = stash(99999, { ...full('great'), mat_f043_axle_hub: 0 }),
    r = work(short, 'craft', 'great', { realms: ['wood', 'earth'] });
  assert.deepEqual([r.ok, r.lack, short.col()], [false, 'mat_f043_axle_hub', 99999]);
}
{
  const gear = { level: 9, left: 500 },
    win = work(stash(5000), 'enhance', 'sword', { gear, realms: ['fire'], rng: () => 0 }),
    lose = work(stash(5000), 'enhance', 'sword', { gear, realms: ['fire'], rng: () => 0.999 });
  assert.deepEqual([win.success, win.gear], [true, { level: 10, left: 500 }]);
  // 失敗不掉級、不會碎，最多磨到剩一點耐久。
  assert.deepEqual([lose.ok, lose.success, lose.gear], [true, false, { level: 9, left: 500 - scuff }]);
  assert.equal(work(stash(5000), 'enhance', 'sword', { gear: { level: 9, left: 5 }, realms: ['fire'], rng: () => 0.999 }).gear.left, 1);
  assert.equal(work(stash(5000), 'enhance', 'sword', { gear: { level: 10, left: 500 }, realms: ['fire'] }).reason, 'max');
  assert.equal(work(stash(5000), 'enhance', 'great', { gear: { level: COOL, left: 500 }, realms: ['wood', 'earth'] }).reason, 'cool');
  // 火境打通以後第一次免費，之後照價。
  const book = stash(0),
    gift = work(book, 'enhance', 'sword', { gear: { level: 0, left: 500 }, realms: ['fire'], eased: false });
  assert.deepEqual([gift.ok, gift.free, book.col()], [true, true, 0]);
  assert.equal(work(book, 'enhance', 'sword', { gear: { level: 1, left: 500 }, realms: ['fire'], eased: true }).lack, 'col');
  const mend = stash(5000);
  assert.equal(work(mend, 'repair', 'sword', { gear: { level: 3, left: 200 } }).gear.left, 1200);
  assert.equal(mend.col(), 4000);
  assert.deepEqual([fixOf('sword', 0, []), fixOf('sword', 200, ['metal'])], [1800, 800]);
  assert.equal(work(mend, 'repair', 'sword', { gear: { level: 3, left: 1200 } }).reason, 'not-damaged');
}

// ---- 存檔 ----
{
  const save = openSave({ floor: 43, adapter: memoryAdapter() });
  await save.load();
  const patch = async (fn) => {
    const r = await save.patch(fn);
    assert(r.ok, r.reason);
    return r.doc;
  };
  // 原本裝著別層的劍。
  await patch((w) => (w.addItem('wpn_f001_test', 1, { category: 'equipment' }), w.equip('main_hand', 'wpn_f001_test')));
  let doc = await patch((w) => (putArm(w, 'sword', { level: 0, left: 1200 }), putArm(w, 'rapier', { level: 2, left: 900 }), holdArm(w, 'sword')));
  assert.equal(readArms(doc).worn, 'sword');
  // 換強化等級時只有一把，還拿在手上，製作者留著。
  doc = await patch((w) => putArm(w, 'sword', { level: 1, left: 1100 }));
  const mine = doc.inventory.items.filter((o) => o.item_id === arms.sword.id);
  assert.deepEqual([mine.length, mine[0].enhance_level, mine[0].durability, mine[0].crafted_by, doc.inventory.equipped.main_hand], [1, 1, 1100, '瑪拉', arms.sword.id]);
  assert.deepEqual(readArms(doc).owned, { sword: { level: 1, left: 1100 }, rapier: { level: 2, left: 900 } });
  // 換到另一把再換回來，記得最早那一把。
  doc = await patch((w) => (holdArm(w, 'rapier'), holdArm(w, '')));
  assert.equal(doc.inventory.equipped.main_hand, 'wpn_f001_test');
  doc = await patch((w) => (noteArms(w, { eased: true }), w.setWorld({ ...w.world(), other: 1 }), noteArms(w, { given: ['metal'] })));
  assert.deepEqual([readArms(doc).eased, readArms(doc).given, readArms(doc).before, doc.floor043_world.other], [true, ['metal'], 'wpn_f001_test', 1]);
  // 沒有存檔時打好的補進去，不蓋掉已有的。
  doc = await patch((w) => bankArms(w, { ...unarmed(), owned: { sword: { level: 0, left: 5 }, great: { level: 4, left: 1000 } }, given: ['earth'], worn: 'great' }));
  assert.deepEqual([readArms(doc).owned.sword.level, readArms(doc).owned.great, readArms(doc).worn, readArms(doc).given], [1, { level: 4, left: 1000 }, 'great', ['metal', 'earth']]);
  assert.deepEqual(validate(doc), []);
  // 弄壞的欄位當作完好的新品，不會讓頁面停住。
  assert.deepEqual(readArms({ inventory: { items: [{ item_id: arms.sword.id, category: 'equipment', durability: -3, enhance_level: 'x' }], equipped: {} } }).owned.sword, { level: 0, left: 0 });
  assert.deepEqual(readArms(null), unarmed());
  save.close();
}

// ---- 戰鬥 ----
const table = (kind, arm, z = 2) => {
  const duel = createDuel({ level: 56, rules, camp: [{ id: 'a', kind, level: 56, x: 0, z }], roll: () => 0.5 }),
    at = { x: 0, z: 0 },
    log = [];
  if (arm) duel.wield(armOf(arm, { level: 0, left: arms[arm].wear }));
  const run = (sec) => {
    for (let n = Math.round(sec * 60); n--; ) log.push(...duel.step(1 / 60, at, { facing: null }).events);
  };
  Object.assign(duel.foes[0], { state: 'stagger', t: -999, hold: 0, facing: Math.PI });
  duel.do('attack', 0);
  run(0.5);
  return { duel, at, log, run, foe: duel.foes[0], hits: () => log.filter((e) => e.type === 'hit') };
};
{
  const swing = (kind, arm, z) => {
    const t = table(kind, arm, z);
    t.duel.do('attack', 0);
    t.run(0.6);
    return t.hits()[0]?.amount ?? 0;
  };
  const plain = swing('puppet');
  assert(plain > 0);
  for (const key of ['sword', 'great', 'harpoon', 'rapier']) assert(Math.abs(swing('puppet', key) / plain - attackOf(key) / BASE) < 0.03, key);
  // 對重甲再多百分之八。
  const kind = Object.keys(kinds).find((k) => kinds[k].named && !kinds[k].boss && k !== 'shears');
  assert(Math.abs(swing(kind, 'sword') / swing(kind) - (415 / BASE) * 1.08) < 0.03);
  // 戟搆得到更遠。
  assert.deepEqual([swing('puppet', null, 3.05), swing('puppet', 'harpoon', 3.05) > 0], [0, true]);
}
{
  // 重劍出手慢、耗力多，細劍出手快。
  const speed = (k) => table('puppet', k).duel.stats.attack_speed_mult;
  assert(speed('great') < speed(null) && speed('rapier') > speed(null));
  assert(table('puppet', 'great').duel.stats.sp_cost_mult > table('puppet').duel.stats.sp_cost_mult);
  // 倒鉤把人拉近。
  const t = table('puppet', 'harpoon', 2.8),
    far = t.foe.z - t.at.z;
  t.duel.do('skill', 0, 'rage_spike');
  t.run(1);
  assert(t.log.some((e) => e.type === 'hooked') && t.foe.z - t.at.z < far);
  // 砍中才磨耐久。磨光了攻擊剩一半，特性也沒了。
  assert(t.duel.hero.chipped > 0);
  const dull = armOf('sword', { level: 0, left: 0 });
  assert.deepEqual([dull.power, dull.traits], [(415 / BASE) * 0.5, {}]);
  // 換武器不動血量和體力上限。
  const { max } = t.duel.hero;
  t.duel.wield(armOf(''));
  assert.deepEqual([t.duel.hero.max, t.duel.arm.key], [max, '']);
}
assert(arms.rapier.traits.parry > 0 && JUST + arms.rapier.traits.parry < 0.3);
console.log('PASS arms: 4 weapons, recipes, upgrade costs, save round trip, traits.');
