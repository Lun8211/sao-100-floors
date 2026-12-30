// ai_assisted: true · human_reviewed: false
// Two tabs of this floor, or this floor and another one, saving over each other (#958). Run: node --test shared-tabs.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { memoryAdapter, openSave, validate } from '../../shared/aincrad-save/save.js';
import { settleBossClear } from './boss-settlement.js';

globalThis.location ??= { search: '' };
// Every tab gets its own copy of the floor's modules, as a page load would give
registerHooks({ resolve(specifier, context, next) {
  const found = next(specifier, context), tab = /[?]tab=\d+/.exec(context.parentURL || '')?.[0];
  return tab && /floor-015\/[^?]+$/.test(found.url) ? { ...found, url: found.url + tab } : found;
} });
let count = 0;
async function tab(map, adapter = memoryAdapter(map)) {
  const tag = `?tab=${++count}`, told = [];
  const world = await import(`./world-data.js${tag}`), progress = await import(`./progress.js${tag}`);
  await progress.openProgress({ adapter, legacy: null, channel: null, reload: () => {}, onNotice: (n, why) => told.push(why) });
  const st = world.loadPersistedState();
  const save = async () => { const r = await world.persistState(st); assert.equal(r.ok, true, JSON.stringify(r)); };
  return { world, progress, st, save, told };
}
const at = (map) => JSON.parse(map.get('main'));
const kept = (map) => at(map).floor015_world;
const floor = async (map, n, fn) => {
  const s = openSave({ floor: n, adapter: memoryAdapter(map), legacy: null, channel: null }); await s.load();
  assert.equal((await s.patch(fn)).ok, true);
};
/** Two tabs that both read the same save, already written once. */
async function pair() {
  const map = new Map(); await (await tab(map)).save();
  return { map, a: await tab(map), b: await tab(map) };
}
/** gainExp() of world-engine.js, numbers only. */
const gain = (st, n) => { st.exp += n; while (st.exp >= st.expNext) { st.lv += 1; st.exp -= st.expNext; st.expNext = Math.round(st.expNext * 1.28); st.hpMax += 45; } };

test('starting Col and EXP on screen are kept when another floor pays before the first write', async () => {
  for (const tenth of [true, false]) {
    const map = new Map();
    if (tenth) await floor(map, 10, (w) => { w.setWorld({ version: 1 }); w.enterFloor({ scene: 'floor010' }); });
    const a = await tab(map), b = await tab(map);
    assert.deepEqual([a.st.col, a.st.exp], [2800, 140]);
    await floor(map, 24, (w) => w.addCol(100));
    a.st.col -= 300;
    await a.save(); await a.save();
    assert.deepEqual([at(map).player.col, at(map).player.exp, at(map).player.level], [2600, 140, 27]);
    await b.save(); // the second tab showed the same starting money: it is not handed out twice
    assert.equal(at(map).player.col, 2600);
    assert.equal((await tab(map)).st.col, 2600);
    assert.deepEqual(validate(at(map)), []);
  }
});

test('the arena and the world do not both hand out the starting money', async () => {
  const map = new Map(), a = await tab(map);
  await floor(map, 15, (w) => settleBossClear(w, { hp: 900, hpMax: 1200 }));
  await a.save();
  assert.equal(at(map).player.col, 2800);
  assert.equal(at(map).world_flags.flag_f015_boss_cleared, true);
});

test('a tab left open does not undo quests, chests, titles, gear or flags another tab saved', async () => {
  const { map, a, b } = await pair();
  Object.assign(a.st.quests.bell_listener, { status: 'completed', pipes: [true, true, true] });
  Object.assign(a.st.quests.quench_seal, { status: 'active', sunkenIron: 2 });
  a.st.world_flags.flag_f015_resonance_pipes_calibrated = true;
  a.st.hasDial = true; a.st.title = '退路守望者'; a.st.openedChests.chest_a = true; a.st.weaponId = 'rapier'; a.st.safePoint = 'sp-a';
  a.world.payReward(a.st, 'quest.bell_listener', () => { a.st.col += 1800; });
  await a.save();
  b.st.safePoint = 'sp-b'; b.st.openedChests.chest_b = true; b.st.quests.quench_seal.sunkenIron = 1; b.st.quests.quench_seal.status = 'active';
  const first = b.save(); b.st.durability = 90; await Promise.all([first, b.save()]); await b.save();
  const w = kept(map), d = at(map);
  assert.deepEqual([w.quests.bell_listener.status, w.quests.bell_listener.pipes, w.quests.quench_seal.sunkenIron], ['completed', [true, true, true], 2]);
  assert.deepEqual([w.openedChests, w.title, w.hasDial, w.weaponId, w.safePoint, w.durability], [{ chest_a: true, chest_b: true }, '退路守望者', true, 'rapier', 'sp-b', 90]);
  assert.deepEqual([d.inventory.equipped.accessory, d.inventory.equipped.main_hand, d.player.col], ['item-f015-tide-gauge-dial', 'f015-rapier', 4600]);
  assert.equal(d.world_flags.flag_f015_resonance_pipes_calibrated, true);
  // The tab that was behind now knows, so it cannot open the chest or finish the quest again
  assert.deepEqual([b.st.quests.bell_listener.status, b.st.openedChests.chest_a, b.st.hasDial], ['completed', true, true]);
  const c = await tab(map);
  assert.deepEqual([c.st.quests.bell_listener.status, c.st.title, c.st.safePoint], ['completed', '退路守望者', 'sp-b']);
  assert.deepEqual(validate(d), []);
});

test('two endings of one quest: the first one saved stands, with its cost and what it unlocks', async () => {
  for (const cableFirst of [true, false]) {
    const { map, a, b } = await pair();
    a.st.materials.fen_leather = 2; b.st.materials.fen_leather = 2; await a.save();
    const cable = (t) => { t.world.payReward(t.st, 'quest.salt_convoy', () => { t.st.materials.fen_leather -= 2; t.st.col += 1600; });
      Object.assign(t.st.quests.salt_convoy, { status: 'completed', choice: 'B' }); t.st.world_flags.flag_f015_cableway_reinforced = true; t.st.freeCablePass = true; };
    const canyon = (t) => { t.world.payReward(t.st, 'quest.salt_convoy', () => { t.st.col += 1600; });
      Object.assign(t.st.quests.salt_convoy, { status: 'completed', choice: 'A', canyonKills: 3 }); t.st.world_flags.flag_f015_salt_convoy_canyon_route = true; };
    (cableFirst ? cable : canyon)(a); (cableFirst ? canyon : cable)(b);
    await a.save(); await b.save(); await b.save(); await a.save();
    const w = kept(map), f = at(map).world_flags;
    assert.deepEqual([w.quests.salt_convoy.choice, w.freeCablePass, f.flag_f015_cableway_reinforced, f.flag_f015_salt_convoy_canyon_route], cableFirst ? ['B', true, true, false] : ['A', false, false, true]);
    assert.equal(at(map).player.col, 4400);
    assert.deepEqual([b.st.quests.salt_convoy.choice, b.st.freeCablePass], cableFirst ? ['B', true] : ['A', false]);
  }
});

test('ring quests: an option that lost unlocks nothing, and further steps win', async () => {
  const { map, a, b } = await pair();
  const [done, going] = Object.entries(a.st.quests).filter(([, q]) => 'got' in q).map(([id]) => id);
  Object.assign(a.st.quests[done], { status: 'completed', choice: 'flag_f015_x_one' }); a.st.world_flags.flag_f015_x_one = true;
  Object.assign(b.st.quests[done], { status: 'completed', choice: 'flag_f015_x_two' }); b.st.world_flags.flag_f015_x_two = true;
  Object.assign(a.st.quests[going], { status: 'active', step: 2, got: 0 }); Object.assign(b.st.quests[going], { status: 'active', step: 1, got: 3 });
  await a.save(); await b.save();
  assert.equal(kept(map).quests[done].choice, 'flag_f015_x_one');
  assert.deepEqual([at(map).world_flags.flag_f015_x_one, at(map).world_flags.flag_f015_x_two], [true, false]);
  assert.deepEqual([kept(map).quests[going].step, kept(map).quests[going].got], [2, 0]);
});

test('two tabs that both level up end where one tab would', async () => {
  for (const [first, second] of [[620, 700], [620, 1500], [90, 700], [700, 90]]) {
    const { map, a, b } = await pair(), one = (await pair()).a.st;
    gain(one, first); gain(one, second);
    a.world.payReward(a.st, 'quest.test_a', () => gain(a.st, first)); await a.save();
    b.world.payReward(b.st, 'quest.test_b', () => gain(b.st, second)); await b.save(); await b.save(); await a.save();
    const p = at(map).player;
    assert.deepEqual([p.level, p.exp, p.hp_max], [one.lv, one.exp, one.hpMax], `${first}+${second}`);
  }
});

test('a page that can only keep things in memory refuses an import and a restart, and changes nothing', async () => {
  const fail = async () => { throw new Error('disk'); };
  const t = await tab(null, { read: fail, update: fail });
  await t.save();
  t.st.col += 500; await t.save();
  const file = new Blob([JSON.stringify((await openSave({ floor: 15, adapter: memoryAdapter(new Map()), legacy: null, channel: null }).patch((w) => w.addCol(4444))).doc)]);
  for (const r of [await t.progress.importProgress(file), await t.progress.restartProgress()]) assert.deepEqual([r.ok, r.reason], [false, 'memory']);
  assert.equal(t.progress.readProgress().player.col, 3300);
  t.st.col += 1; await t.save(); // saving to memory goes on
  assert.equal(t.progress.readProgress().player.col, 3301);
  // The same file is taken when it can be stored
  const map = new Map(), ok = await tab(map); await ok.save();
  assert.equal((await ok.progress.importProgress(file)).ok, true);
  assert.equal(at(map).player.col, 4444);
});

test('one odd quest id in an old save does not stop the whole save', async () => {
  const { map, a } = await pair(), long = 'q'.repeat(59);
  await floor(map, 15, (w) => { const now = kept(map); w.setWorld({ ...now, quests: { ...now.quests, [long]: { status: 'completed' }, 'Odd Id': { status: 'completed' }, salt_convoy: { status: 'completed', choice: 'A' } } }); });
  a.st.col += 5; await a.save();
  assert.equal(at(map).player.col, 2805);
  assert.deepEqual(at(map).reward_claims.f015, ['quest.salt_convoy']);
  assert.equal(kept(map).quests[long].status, 'completed'); // left as it was
  assert.equal(long in a.st.quests, false);
});

test('practice and forged gear from two tabs are both kept', async () => {
  const { mergeWorld } = await import('./save-merge.js');
  const skills = (gather, brew) => ({ v: 1, inventory: {}, proficiency: { gather, brew }, gather: { readyAt: {} } });
  const forge = (x, y) => ({ version: 1, serial: 0, gear: { x: { level: x }, y: { level: y } }, history: [], done: {} });
  const side = (s, f) => ({ world: { lifeSkills: s, forge: f }, flags: {} });
  const out = mergeWorld(side(skills(10, 5), forge(0, 0)), side(skills(14, 5), forge(1, 0)), { floor015_world: { lifeSkills: skills(12, 9), forge: forge(0, 3) } });
  assert.deepEqual(out.world.lifeSkills.proficiency, { gather: 16, brew: 9 });
  assert.deepEqual([out.world.forge.gear.x.level, out.world.forge.gear.y.level], [1, 3]);
});
