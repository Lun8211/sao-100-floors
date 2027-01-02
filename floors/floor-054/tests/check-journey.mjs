// ai_assisted: true · human_reviewed: true
// Node 22.7+ · node --test floors/floor-054/tests/check-journey.mjs
// 直接呼叫遊戲的任務事件。模擬瀏覽器儲存，未測實機 IndexedDB、對話操作或戰鬥平衡。
import assert from 'node:assert/strict';
import test from 'node:test';
import { journey } from '../../../docs/demos/floor-054/journey.js';
import { createDefault, openSave, validate } from '../../../docs/shared/aincrad-save/save.js';

const guards = 'item-f054-hem-guards';

// 僅模擬 save.js 所用的一讀多寫交易。每筆在同一個 microtask 讀最新值、執行回呼、提交或中止。
function storage(t, raw) {
  const data = new Map();
  if (raw !== undefined) data.set('main', raw);
  const db = {
    get raw() { return data.get('main'); },
    read() {
      const doc = JSON.parse(db.raw);
      assert.deepEqual(validate(doc), []);
      return doc;
    },
    open() {
      const request = {result: db};
      queueMicrotask(() => request.onsuccess());
      return request;
    },
    transaction() {
      let aborted = false;
      const pending = new Map();
      const tx = {
        abort() { aborted = true; },
        objectStore() { return tx; },
        put(value, key) { pending.set(key, value); },
        get(key) {
          const request = {};
          queueMicrotask(() => {
            request.result = data.get(key);
            if (!request.onsuccess) return; // 一次讀兩個鍵時，只有主檔那筆會處理結果
            request.onsuccess();
            if (aborted || (db.failCommit && pending.size)) return tx.onabort();
            for (const [k, value] of pending) data.set(k, value);
            tx.oncomplete?.();
          });
          return request;
        },
      };
      return tx;
    },
  };
  const globals = {indexedDB: db, location: {search: ''}, localStorage: null, BroadcastChannel: undefined};
  for (const [key, value] of Object.entries(globals)) {
    const previous = Object.getOwnPropertyDescriptor(globalThis, key);
    Object.defineProperty(globalThis, key, {configurable: true, value});
    t.after(() => {
      if (previous) Object.defineProperty(globalThis, key, previous);
      else delete globalThis[key];
    });
  }
  return db;
}

async function start(t, practice = false) {
  const j = await journey();
  t.after(() => j.close());
  assert.equal(j.practice, practice);
  return j;
}

async function advance(j, ...steps) {
  for (const step of steps) assert.equal(await j.record(step), true, step);
}

const fittings = ['receipt', 'short', 'long'];
const toMill = ['brief', 'raid', 'sample'];
const decisions = [['raid', 'teach'], ['teach', 'raid']];
const coats = [['shared', 'split', 2400], ['split', 'shared', 2100]];

test('主支線跳步不改存檔，開局無法先領獎或賒帳', async t => {
  const db = storage(t);
  const j = await start(t);
  for (const key of ['short', 'long', 'raid', 'teach', 'sample', 'cleared', 'shared', 'split', 'pocket', 'sheet', 'rest']) {
    await assert.rejects(j.record(key), key === 'rest' ? /Insufficient Col/ : /Missing prerequisite/, key);
    assert.equal(db.raw, undefined);
    assert.equal(j.has(key), false);
  }
});

for (const [route, otherRoute] of decisions) {
  test(`只走主線 ${route}，未接長衣仍通關，重讀後可另接支線`, async t => {
    const db = storage(t);
    const a = await start(t);
    assert.equal(a.briefed, false);
    await advance(a, 'brief');
    const b = await start(t);
    assert.equal(b.briefed, true);
    assert.equal(await b.record('brief'), false);
    await assert.rejects(b.record('sample'), /Missing prerequisite/);
    await advance(b, route, 'sample', 'cleared');
    const c = await start(t);
    assert.equal(c.complete, true);
    assert.equal(c.coatComplete, false);
    assert.equal(c.col, 1200);
    assert.equal(await c.record(otherRoute), false);
    for (const ending of ['shared', 'split']) {
      await assert.rejects(c.record(ending), /Missing prerequisite/);
    }
    const victory = db.read();
    assert.deepEqual(victory.world_flags, {
      flag_f054_brief: true, ['flag_f054_' + route]: true, flag_f054_sample: true, flag_f054_cleared: true,
    });
    assert.deepEqual(victory.progression.cleared_bosses, [54]);
    assert.deepEqual(victory.progression.unlocked_floors, [1, 55]);
    assert.equal(victory.player.exp, 2300);
    await advance(c, ...fittings, 'split');
    const d = await start(t);
    assert.equal(d.complete && d.coatComplete, true);
    assert.equal(d.col, 2050);
    const after = db.read();
    assert.deepEqual(after.progression, victory.progression);
    assert.deepEqual(after.inventory, victory.inventory);
    assert.equal(after.player.exp, victory.player.exp);
  });
}

for (const [ending, other] of coats) {
  test(`只交長衣 ${ending}，不會自動接取主線或解鎖上層`, async t => {
    const db = storage(t);
    const a = await start(t);
    await advance(a, ...fittings, ending);
    const b = await start(t);
    assert.equal(b.col, 850);
    assert.equal(b.complete, false);
    assert.equal(b.coatComplete, true);
    assert.equal(b.briefed, false);
    assert.equal(await b.record(other), false);
    for (const key of ['raid', 'teach', 'sample', 'cleared']) {
      await assert.rejects(b.record(key), /Missing prerequisite/);
    }
    const {world_flags, player, inventory, progression} = db.read();
    assert.deepEqual(world_flags, {
      flag_f054_receipt: true, flag_f054_short: true, flag_f054_long: true, ['flag_f054_' + ending]: true,
    });
    assert.equal(player.exp, 0);
    assert.deepEqual(inventory.items, []);
    assert.deepEqual(progression.cleared_bosses, []);
    assert.deepEqual(progression.unlocked_floors, [1]);
    await advance(b, ...toMill, 'cleared');
    assert.equal(b.complete && b.coatComplete, true);
    assert.equal(b.col, 2050);
    assert.equal(await b.record(ending), false);
  });
}

test('接了半票只驗一袖仍能攻略，另一分頁補完支線不覆蓋王房斷點或藥水', async t => {
  const db = storage(t);
  const a = await start(t);
  await advance(a, 'receipt', 'short', 'brief');
  const b = await start(t);
  await advance(a, 'teach', 'sample', 'drink');
  assert.equal(await a.record(null, {scene:'boss', checkpoint:'entry', lift:true, brake:true}), true);
  await assert.rejects(b.record('split'), /Missing prerequisite/);
  await advance(b, 'long');
  const actions = await Promise.all([
    a.record('cleared', {scene:'boss', checkpoint:'clear', phase:'evening'}),
    b.record('shared', {phase:'evening'}),
  ]);
  assert.deepEqual(actions, [true, true]);
  const c = await start(t);
  assert.equal(c.complete && c.coatComplete, true);
  assert.equal(c.col, 2050);
  assert.deepEqual(c.world, {scene:'boss', checkpoint:'clear', lift:true, brake:true, potions:3, phase:'evening'});
  assert.deepEqual(db.read().progression.resume, {floor:54, scene:'boss', safe_point:'clear'});
  assert.equal(await b.record('cleared'), false);
  assert.equal(await a.record('split'), false);
  assert.equal(db.read().player.col, 2050);
});

for (const [first, second] of [['short', 'long'], ['long', 'short']]) {
  for (const [route, otherRoute] of decisions) {
    for (const [ending, other, cost] of coats) {
      test(`${first} → ${second} → ${route} → ${ending}，重開保留試袖、組隊、斷點、結局與房價`, async t => {
        const seed = createDefault(53, 'Tao');
        seed.player.col = 1600;
        seed.progression.unlocked_floors.push(54);
        seed.progression.cleared_bosses.push(53);
        const db = storage(t, JSON.stringify(seed));
        const a = await start(t);
        assert.equal(a.name, 'Tao');
        await advance(a, 'receipt', first);
        assert.equal(await a.record(first), false);
        await assert.rejects(a.record(ending), /Missing prerequisite/);
        await assert.rejects(a.record(route), /Missing prerequisite/);
        await assert.rejects(a.record('sample'), /Missing prerequisite/);
        const b = await start(t);
        assert.equal(b.has(first), true);
        assert.equal(b.has(second), false);
        await advance(b, second);
        await assert.rejects(b.record(route), /Missing prerequisite/);
        await advance(b, 'brief');
        await assert.rejects(b.record('sample'), /Missing prerequisite/);
        await advance(b, route);
        assert.equal(await b.record(otherRoute), false);
        await assert.rejects(b.record('cleared'), /Missing prerequisite/);
        assert.equal(await b.record('sample', {scene: 'field', checkpoint: 'rail'}), true);
        assert.deepEqual(db.read().progression.resume, {floor: 54, scene: 'field', safe_point: 'rail'});
        assert.deepEqual(db.read().progression.unlocked_floors, [1, 54]);
        assert.equal(b.col, 1600);
        await advance(b, 'cleared');
        assert.equal(b.complete, true);
        assert.equal(b.coatComplete, false);
        assert.equal(b.col, 2800);
        assert.deepEqual(db.read().progression.unlocked_floors, [1, 54, 55]);
        const c = await start(t);
        assert.equal(c.world.checkpoint, 'rail');
        await advance(c, ending);
        const d = await start(t);
        assert.equal(d.complete, true);
        assert.equal(d.coatComplete, true);
        for (const key of ['cleared', ending, other, route, otherRoute]) assert.equal(await d.record(key), false);
        assert.equal(d.has(route), true);
        assert.equal(d.has(otherRoute), false);
        assert.equal(d.has(ending), true);
        assert.equal(d.has(other), false);
        assert.equal(d.col, 3650);
        await advance(d, 'rest');
        assert.equal(db.read().player.col, 3650 - cost);
        const before = db.raw;
        await assert.rejects(d.record('rest'), /Insufficient Col/);
        assert.equal(db.raw, before);
      });
    }
  }
}

for (const [first, second] of decisions) {
  test(`舊分頁相反選擇 ${first} 與 ${second}，只接受先提交的一條路線`, async t => {
    const db = storage(t);
    const a = await start(t);
    await advance(a, 'brief');
    const b = await start(t);
    assert.deepEqual(await Promise.all([a.record(first), b.record(second)]), [true, false]);
    for (const j of [a, b, await start(t)]) {
      assert.equal(j.has(first), true);
      assert.equal(j.has(second), false);
    }
    assert.equal(db.read().world_flags['flag_f054_' + second], undefined);
    await advance(b, 'sample', 'cleared');
    assert.equal(db.read().player.col, 1200);
  });

  test(`前版已選 ${first} 的存檔免重接偵察，保留交班選擇`, async t => {
    const seed = createDefault(54);
    for (const key of [...fittings, first]) seed.world_flags['flag_f054_' + key] = true;
    const db = storage(t, JSON.stringify(seed));
    const a = await start(t);
    assert.equal(a.briefed, true);
    assert.equal(a.has('brief'), false);
    assert.equal(await a.record('brief'), false);
    assert.equal(await a.record(second), false);
    await advance(a, 'sample', 'cleared');
    const b = await start(t);
    assert.equal(b.complete, true);
    assert.equal(b.coatComplete, false);
    assert.deepEqual(db.read().world_flags, {...seed.world_flags, flag_f054_sample:true, flag_f054_cleared:true});
    await advance(b, 'shared');
    assert.equal(b.col, 2050);
  });

  test(`前版王房存檔保留斷點與藥水，補選 ${first} 後才能完成首勝`, async t => {
    const seed = createDefault(54);
    for (const key of [...fittings, 'sample']) seed.world_flags['flag_f054_' + key] = true;
    seed.floor054_world = {checkpoint:'entry', scene:'boss', lift:true, brake:true, potions:2};
    const db = storage(t, JSON.stringify(seed));
    const a = await start(t);
    assert.equal(a.briefed, true);
    await assert.rejects(a.record('cleared'), /Missing prerequisite/);
    assert.equal(db.raw, JSON.stringify(seed));
    await advance(a, first);
    const b = await start(t);
    assert.deepEqual(b.world, seed.floor054_world);
    assert.equal(b.has(first), true);
    assert.equal(b.has(second), false);
    await advance(b, 'cleared');
    assert.equal(db.read().player.col, 1200);
    assert.equal(db.read().world_flags.flag_f054_brief, undefined);
  });
}

test('前版已通關可直接交票，不追寫組隊選擇或重發首勝', async t => {
  const seed = createDefault(54);
  for (const key of [...fittings, 'sample', 'cleared']) seed.world_flags['flag_f054_' + key] = true;
  seed.progression.cleared_bosses.push(54);
  seed.progression.unlocked_floors.push(55);
  seed.player.col = 1200;
  const db = storage(t, JSON.stringify(seed));
  const a = await start(t);
  assert.equal(a.complete, true);
  assert.equal(a.briefed, true);
  for (const step of ['brief', 'raid', 'teach', 'cleared']) assert.equal(await a.record(step), false);
  await advance(a, 'split');
  assert.deepEqual(db.read().world_flags, {...seed.world_flags, flag_f054_split:true});
  assert.equal(db.read().player.col, 2050);
});

test('提交失敗不鎖定組隊選擇，再次確認後僅採用成功的分支', async t => {
  const db = storage(t);
  const a = await start(t);
  await advance(a, 'brief');
  const before = db.raw;
  db.failCommit = true;
  await assert.rejects(a.record('raid'));
  assert.equal(db.raw, before);
  assert.equal(a.has('raid'), false);
  db.failCommit = false;
  await advance(a, 'teach', 'sample');
  const b = await start(t);
  assert.equal(b.has('raid'), false);
  assert.equal(b.has('teach'), true);
});

test('外部匯入互相衝突的組隊選擇，拒絕首勝且保留原檔', async t => {
  const seed = createDefault(54);
  for (const key of [...toMill, 'teach']) seed.world_flags['flag_f054_' + key] = true;
  const db = storage(t, JSON.stringify(seed));
  const a = await start(t);
  await assert.rejects(a.record('cleared'), /Missing prerequisite/);
  assert.equal(db.raw, JSON.stringify(seed));
});

test('兩份舊進度同時打倒守層者、選相反結局，首勝與交票各只發一次', async t => {
  const db = storage(t);
  const a = await start(t);
  await advance(a, ...fittings, ...toMill);
  const b = await start(t);
  const wins = await Promise.all([a.record('cleared'), b.record('cleared')]);
  assert.deepEqual(wins.sort(), [false, true]);
  const [shared, split] = await Promise.all([a.record('shared'), b.record('split')]);
  assert.deepEqual([shared, split].sort(), [false, true]);
  const c = await start(t);
  assert.equal(c.has('shared'), shared);
  assert.equal(c.has('split'), split);
  const {player, progression, inventory} = db.read();
  assert.equal(player.exp, 2300);
  assert.equal(player.col, 1200 + 850);
  assert.deepEqual(progression.cleared_bosses, [54]);
  assert.deepEqual(progression.unlocked_floors, [1, 55]);
  assert.deepEqual(progression.last_attack_bonuses, [guards]);
  assert.equal(inventory.items.length, 1);
  const [item] = inventory.items;
  assert.equal(item.item_id, guards);
  assert.equal(item.qty, 1);
  assert.equal(item.durability, 360);
  assert.equal(item.weight_kg, .48);
  assert.equal(item.modifiers.carry_kg, 2);
  assert.equal(item.category, 'equipment');
});

test('全塔已有擊破紀錄而本層缺旗標，舊分頁再結算與重開都不重發首勝', async t => {
  const db = storage(t);
  const a = await start(t);
  await advance(a, ...toMill);
  const other = openSave({floor: 54, channel: null, legacy: null});
  t.after(() => other.close());
  const result = await other.patch(w => {
    w.clearBoss();
    w.addCol(1200);
    w.addExp(2300);
    w.addLastAttackBonus(guards);
    w.addItem(guards, 1, {category: 'equipment', durability: 111});
  });
  assert.equal(result.ok, true, result.reason);
  const before = db.read();
  assert.equal(await a.record('cleared'), false);
  const b = await start(t);
  assert.equal(b.has('cleared'), true);
  assert.equal(await b.record('cleared'), false);
  const after = db.read();
  for (const key of ['player', 'progression', 'inventory']) {
    assert.deepEqual(after[key], before[key], key);
  }
  await advance(b, ...fittings, 'shared');
  assert.equal(db.read().player.col, 1200 + 850);
});

test('喝完四瓶，交錯爭用最後一瓶和重開都不能再喝', async t => {
  const db = storage(t);
  const a = await start(t);
  await advance(a, 'drink', 'drink', 'drink');
  const b = await start(t);
  assert.equal(b.world.potions, 1);
  const drinks = await Promise.all([a.record('drink'), b.record('drink')]);
  assert.deepEqual(drinks.sort(), [false, true]);
  const c = await start(t);
  assert.equal(await c.record('drink'), false);
  assert.equal(c.world.potions, 0);
  assert.equal(db.read().floor054_world.potions, 0);
  assert.equal(c.has('drink'), false);
});

test('已存在但格式損壞的藥水數量不當成初次四瓶，拒喝並保留原檔', async t => {
  const db = storage(t);
  const a = await start(t);
  const other = openSave({floor: 54, channel: null, legacy: null});
  t.after(() => other.close());
  for (const potions of ['unknown', null, -1, 1.5, 5]) {
    const result = await other.patch(w => w.setWorld({potions}));
    assert.equal(result.ok, true, result.reason);
    const raw = db.raw;
    await assert.rejects(a.record('drink'), /Invalid potion count/);
    assert.equal(db.raw, raw);
  }
});

test('兩條支線各領一次，保留交錯寫入的別層進度、裝備與未知擴充', async t => {
  const seed = createDefault(53, 'Tao');
  seed.schema_version = '1.1';
  seed.extra = {achievements: ['seam']};
  seed.floor054_world = {extra: {dye: 'indigo'}};
  const db = storage(t, JSON.stringify(seed));
  const a = await start(t);
  await advance(a, 'lining');
  const b = await start(t);
  assert.equal(await b.record(null, {laundry: true}), true);
  await advance(b, 'folded');
  const other = openSave({floor: 53, channel: null, legacy: null});
  t.after(() => other.close());
  const result = await other.patch(w => {
    w.setFlag('flag_f053_stamp', true);
    w.setWorld({bridge: [1, 2]});
    w.setPlayer({level: 73, hp: 78, exp: 512, col: 35});
    w.addItem('item-f053-sword', 1, {category: 'equipment', durability: 9});
    w.equip('main_hand', 'item-f053-sword');
    w.addKeyItem({item_id: 'item-f053-ticket'});
    w.addCrystals('healing', 3);
    w.clearBoss();
    w.enterFloor();
  });
  assert.equal(result.ok, true, result.reason);
  const before = db.read();
  await advance(a, 'pocket', 'sheet');
  assert.equal(await b.record('sheet'), false);
  assert.equal(await b.record('pocket'), false);
  const after = db.read();
  assert.deepEqual(after.player, {...before.player, col: 35 + 180 + 160});
  assert.deepEqual(after.world_flags, {...before.world_flags, flag_f054_pocket: true, flag_f054_sheet: true});
  assert.equal(after.floor054_world.laundry, true);
  assert.deepEqual(after.floor054_world.extra, seed.floor054_world.extra);
  for (const key of ['schema_version', 'inventory', 'key_items', 'extra', 'floor053_world']) {
    assert.deepEqual(after[key], before[key], key);
  }
  for (const key of ['unlocked_floors', 'cleared_bosses']) {
    assert.deepEqual(after.progression[key], before.progression[key], key);
  }
});

for (const [reason, search, raw] of [
  ['練習', '?practice', JSON.stringify(createDefault(53))],
  ['開發', '?dev=1', JSON.stringify(createDefault(53))],
  ['毀損', '', '{"schema_version":'],
  ['新版', '', JSON.stringify({...createDefault(53), schema_version: '2.0'})],
]) {
  test(`${reason}模式只寫暫存，不改原檔`, async t => {
    const db = storage(t, raw);
    location.search = search;
    const j = await start(t, true);
    await advance(j, ...toMill, 'cleared', ...fittings, 'split');
    assert.equal(j.complete, true);
    assert.equal(j.coatComplete, true);
    assert.equal(db.raw, raw);
    assert.equal((await start(t, true)).complete, false);
  });
}

for (const step of ['cleared', 'shared']) {
  test(`${step} 提交中止時不發獎，重開可補領一次`, async t => {
    const db = storage(t);
    const j = await start(t);
    await advance(j, ...toMill);
    if (step === 'shared') await advance(j, 'cleared', ...fittings);
    const before = db.raw;
    db.failCommit = true;
    await assert.rejects(j.record(step));
    assert.equal(db.raw, before);
    assert.equal(j.has(step), false);
    assert.equal(j.col, db.read().player.col);
    db.failCommit = false;
    const retry = await start(t);
    await advance(retry, step);
    assert.equal(await retry.record(step), false);
    assert.equal(db.read().player.col, step === 'cleared' ? 1200 : 2050);
  });
}

for (const key of ['col', 'exp']) {
  test(`首勝 ${key} 加總超出範圍不能吞掉獎勵`, async t => {
    const doc = createDefault(54);
    doc.player[key] = Number.MAX_SAFE_INTEGER;
    const db = storage(t, JSON.stringify(doc));
    const j = await start(t);
    await advance(j, ...toMill);
    const before = db.raw;
    await assert.rejects(j.record('cleared'), /overflow/);
    assert.equal(db.raw, before);
    assert.equal(j.has('cleared'), false);
  });
}

test('收到花冠後可重整，舞伴只寫一次。先邀舟也可以請小雨同行', async t => {
  const db=storage(t);
  const j=await start(t);
  await assert.rejects(j.record('dance',{firstDance:'boat'}), /Missing invitation/);
  await j.record('brief',{invitation:true,scene:'town',checkpoint:'north',phase:'evening'});
  const other=await start(t);
  assert.equal(other.world.checkpoint,'north');
  assert.equal(other.world.invitation,true);
  for(const route of ['raid','teach'])
    await assert.rejects(other.record(route), /Attend the Starfin Ball/);
  await assert.rejects(other.record(null,{firstDance:'boat'}), /Invalid dance/);
  await assert.rejects(j.record('dance',{firstDance:'npc'}), /Missing invitation/);
  assert.equal(await j.record('dance',{firstDance:'boat'}),true);
  assert.equal(await other.record('dance',{firstDance:'rain'}),false);
  assert.equal(other.world.firstDance,'boat');
  assert.equal(other.col,0);
  await advance(other,'raid','sample','cleared');
  const done=db.read();
  assert.equal(await j.record('dance',{firstDance:'rain'}),false);
  assert.equal(j.world.firstDance,'boat');
  assert.equal(j.col,1200);
  assert.deepEqual(db.read().inventory,done.inventory);
  assert.equal(j.has('dance'),false);
});

test('練習舞會可邀小雨並讓她留城，正式存檔的舊進度可直接演練', async t => {
  const db=storage(t);
  const saved=await start(t);
  await saved.record('brief');
  const snapshot=db.read();
  globalThis.location.search='?practice=1';
  const run=await start(t,true);
  await run.record('brief',{invitation:true});
  await run.record('dance',{firstDance:'rain'});
  await advance(run,'teach','sample','cleared');
  assert.equal(run.world.firstDance,'rain');
  assert.deepEqual(db.read(),snapshot);
  globalThis.location.search='';
  const legacy=await start(t);
  await advance(legacy,'teach','sample','cleared');
  assert.equal(legacy.world.firstDance,undefined);
});

test('月桂護腕要本人選戴，拒絕過時的飾品欄操作，重讀和取下不複製',async t=>{
  const db=storage(t);
  const j=await start(t);
  assert.equal(await j.record('wear',{expected:null}),false);
  await advance(j,...toMill,'cleared');
  assert.equal(j.cuffs.item_id,guards);
  assert.equal(j.equipped,false);
  assert.equal(await j.record('wear',{expected:null}),true);
  assert.equal(j.equipped,true);
  const k=await start(t);
  assert.equal(k.equipped,true);
  assert.equal(await k.record('wear',{expected:null}),false);
  assert.equal(await k.record('remove',{expected:guards}),true);
  assert.equal(k.equipped,false);
  assert.equal(k.col,1200);
  assert.equal(db.read().inventory.items.filter(x=>x.item_id===guards).length,1);
  assert.equal(await j.record('remove',{expected:guards}),false);
});
test('分區口、足跡在讀檔及多分頁寫入後仍正確',async t=>{
  storage(t);
  const j=await start(t),k=await start(t);
  for(const [a,scene,checkpoint] of [[j,'shop','entry'],[k,'lake','south'],[j,'inn','entry'],[k,'lake','north']]){
    assert.ok(await a.record(null,{scene,visit:scene,checkpoint}));
    const fresh=await start(t);
    assert.equal(fresh.world.checkpoint,checkpoint);
    assert.equal(fresh.world.scene,scene);
  }
  assert.deepEqual(k.world.visits,['shop','lake','inn']);
  assert.equal(k.col,0);
});

for(const size of [6,36])for(const playerLast of [true,false]){
 test(size+' 人首次結算與存讀，最後一擊為'+(playerLast?'玩家':'隊友'),async t=>{
   const db=storage(t),j=await start(t);
   await advance(j,...toMill);
   await j.record(null,{scene:'boss',checkpoint:'entry',raidSize:size});
   const result={size,playerLast,playerDamage:23100,aiDamage:2100,exp:888888};
   await assert.rejects(j.record(null,{result}),/Unexpected/);
   await assert.rejects(j.record('cleared',{result:{...result,aiDamage:0}}),/Invalid/);
   assert.equal(await j.record('cleared',{result}),true);
   const after=db.read(),k=await start(t);
   assert.equal(k.col,1200);
   assert.equal(k.world.result.exp,after.player.exp);
   assert.equal(after.player.exp,playerLast?2108:1833);
   assert.equal(!!k.cuffs,playerLast);
   assert.deepEqual(after.progression.unlocked_floors,[1,55]);
   assert.deepEqual(after.progression.last_attack_bonuses,playerLast?[guards]:undefined);
   assert.equal(await k.record('cleared',{result}),false);
   assert.equal(db.read().player.exp,after.player.exp);
 });
}

for (const [step,before,amount] of [['pocket','lining',180],['sheet','folded',160]]) {
  test(step+' · 存檔失敗不換景，重試只觸發一次，重讀仍有紀錄', async t => {
    const db=storage(t),j=await start(t);
    await advance(j,before);
    const previous=db.raw;
    db.failCommit=true;
    await assert.rejects(j.record(step));
    assert.equal(j.has(step),false);
    assert.equal(db.raw,previous);
    db.failCommit=false;
    assert.equal(await j.record(step),true);
    assert.equal(await j.record(step),false);
    const again=await start(t);
    assert.equal(again.has(step),true);
    assert.equal(await again.record(step),false);
    assert.equal(again.col,amount);
  });
}

for(const firstDance of ['rain','boat']){
  for(const [route,other] of decisions){
    test(firstDance+' × '+route+' 雙月可插在花冠門前後，重讀、跨頁重送都不改報酬',async t=>{
      const db=storage(t);
      let j=await start(t);
      await j.record('brief',{invitation:true});
      await assert.rejects(j.record('sketch'),/Missing first dance/);
      await j.record('dance',{firstDance});
      await advance(j,route);
      await assert.rejects(j.record('glint'),/Missing prerequisite/);
      await assert.rejects(j.record('moons'),/Missing prerequisite/);
      const old=db.raw;
      j=await start(t);assert.equal(db.raw,old);
      assert.equal(j.has('sketch'),false);
      if(firstDance==='boat')await advance(j,'sample','cleared');
      const col=j.col;
      for(const key of ['sketch','glint','moons']){
        const second=await start(t);
        assert.equal(await j.record(key),true);
        assert.equal(await second.record(key),false);
        j=await start(t);
        assert.equal(j.has(key),true);assert.equal(j.has(other),false);
        assert.equal(j.world.firstDance,firstDance);
        assert.equal(j.col,col);
        if(key==='sketch')await assert.rejects(j.record('moons'),/Missing prerequisite/);
      }
      if(!j.complete)await advance(j,'sample','cleared');
      assert.equal(j.col,1200);
    });
  }
}
test('沒有首舞紀錄的通關舊檔不補寫雙月或捏造舞伴',async t=>{
  const doc=createDefault(54);
  doc.world_flags.flag_f054_cleared=true;
  const db=storage(t,JSON.stringify(doc)),before=db.raw;
  const old=await start(t);
  assert.equal(old.complete,true);
  for(const k of ['sketch','glint','moons'])await assert.rejects(old.record(k),/Missing first dance/);
  assert.equal(db.raw,before);assert.equal(old.world.firstDance,undefined);
});

// #1097 · 兩個分頁共用同一個欄位，各自的實戰隊伍卻可能不同。
const enterBoss = (j, raidSize) => j.record(null, {scene:'boss', checkpoint:'entry', visit:'boss', raidSize});
function victory(size) {
  const aiDamage = size === 2 ? 0 : 2100;
  return {scene:'boss', checkpoint:'clear', phase:'evening',
    result:{size, playerLast:true, playerDamage:25200 - aiDamage, aiDamage}};
}
async function checkWinner(t, db, size) {
  const fresh = await start(t);
  const {player, inventory, progression} = db.read();
  assert.equal(fresh.complete, true);
  assert.equal(fresh.world.raidSize, size);
  assert.equal(fresh.world.checkpoint, 'clear');
  assert.deepEqual(progression.resume, {floor:54, scene:'boss', safe_point:'clear'});
  assert.deepEqual(progression.cleared_bosses, [54]);
  assert.deepEqual(progression.unlocked_floors, [1, 55]);
  assert.equal(player.col, 1200);
  assert.equal(player.exp, size === 2 ? 2300 : 2108);
  assert.deepEqual(fresh.world.result, {...victory(size).result, exp:player.exp});
  assert.deepEqual(progression.last_attack_bonuses, [guards]);
  assert.deepEqual(inventory.items.map(i => [i.item_id, i.qty]), [[guards, 1]]);
}

for (const retry of [false, true]) {
  test('#1097 · 六人已通關，舊頁雙人' + (retry ? '重試入場' : '入場') + '只同步，不降級斷點', async t => {
    const db = storage(t), a = await start(t);
    await advance(a, ...toMill);
    const b = await start(t);
    if (retry) {
      const before = db.raw;
      db.failCommit = true;
      await assert.rejects(enterBoss(a, 2));
      db.failCommit = false;
      assert.equal(db.raw, before);
    }
    assert.equal(await enterBoss(b, 6), true);
    assert.equal(await b.record('cleared', victory(6)), true);
    assert.equal(await enterBoss(a, 2), false);
    assert.equal(a.complete, true);
    assert.equal(a.world.raidSize, 6);
    await checkWinner(t, db, 6);
  });
}

for (const size of [2, 6, 36]) for (const other of [2, 6, 36]) {
  if (size === other) continue;
  test(`#1097 · ${size} 人入場，另一頁選 ${other} 人，核對本場戰果並只發一次獎`, async t => {
    const db = storage(t), a = await start(t);
    await advance(a, ...toMill);
    const b = await start(t);
    assert.equal(await enterBoss(b, size), true);
    const resumed = await start(t);
    assert.equal(await enterBoss(a, other), true);
    // 喝藥會讀到另一頁最新存檔，不能因此把這場的人數改掉。
    assert.equal(await b.record('drink'), true);
    const before = db.raw;
    for (const j of [b, resumed]) {
      await assert.rejects(j.record('cleared', victory(other)), /Invalid contribution/);
      assert.equal(db.raw, before);
    }
    const winner = size < other ? resumed : b;
    db.failCommit = true;
    await assert.rejects(winner.record('cleared', victory(size)), /storage/);
    db.failCommit = false;
    assert.equal(db.raw, before);
    assert.equal(await winner.record('cleared', victory(size)), true);
    assert.equal(await a.record('cleared', victory(other)), false);
    assert.equal(await winner.record('cleared', victory(size)), false);
    assert.equal(db.read().floor054_world.potions, 3);
    await checkWinner(t, db, size);
  });
}

test('#1097 · 六人與雙人同時結算，只保留先完成交易的場次與一份獎勵', async t => {
  const db = storage(t), a = await start(t);
  await advance(a, ...toMill);
  const b = await start(t);
  assert.equal(await enterBoss(a, 6), true);
  assert.equal(await enterBoss(b, 2), true);
  const [six, two] = await Promise.all([
    a.record('cleared', victory(6)), b.record('cleared', victory(2))
  ]);
  assert.deepEqual([six, two].sort(), [false, true]);
  await checkWinner(t, db, six ? 6 : 2);
});

test('#1097 · 退回塔內、重選後採最新成功入場，不採失敗的入場寫入', async t => {
  const db = storage(t), j = await start(t);
  await advance(j, ...toMill);
  assert.equal(await enterBoss(j, 6), true);
  assert.equal(await j.record(null, {scene:'tower', checkpoint:'door'}), true);
  assert.equal(await enterBoss(j, 36), true);
  db.failCommit = true;
  await assert.rejects(enterBoss(j, 2));
  db.failCommit = false;
  for (const wrong of [2, 6]) await assert.rejects(j.record('cleared', victory(wrong)), /Invalid contribution/);
  assert.equal(await j.record('cleared', victory(36)), true);
  await checkWinner(t, db, 36);
});

for(const retry of [false,true])test('#1097 · 舊頁在南門撤退'+(retry?'失敗後重試':'')+'不降級另一頁的勝利',async t=>{
  const db=storage(t),a=await start(t);
  await advance(a,...toMill);
  const b=await start(t),stale=await start(t);
  const retreat={scene:'tower',visit:'tower',checkpoint:'door'};
  await enterBoss(a,2);
  if(retry){
    db.failCommit=true;
    await assert.rejects(a.record(null,retreat),/storage/);
    db.failCommit=false;
  }
  await enterBoss(b,6);
  assert.equal(await b.record('cleared',victory(6)),true);
  assert.equal(await a.record(null,retreat),false);
  assert.equal(a.complete,true);
  assert.equal(await stale.record(null,{scene:'tower',checkpoint:'entry'}),false);
  await checkWinner(t,db,6);
  assert.equal(await b.record(null,{visit:'town',scene:'town',checkpoint:'home'}),true);
  assert.equal(await a.record(null,retreat),false);
  assert.equal(db.read().progression.resume.safe_point,'home');
});

test('#1097 · 勝利後舊戰鬥的喝藥只同步，不扣藥、不重開王房',async t=>{
  const db=storage(t),a=await start(t);
  await advance(a,...toMill);
  await enterBoss(a,2);
  const b=await start(t);
  await enterBoss(b,6);
  assert.equal(await b.record('cleared',victory(6)),true);
  assert.equal(await a.record('drink'),false);
  assert.equal(a.complete,true);
  assert.equal(a.world.potions,undefined);
  await checkWinner(t,db,6);
});

// Reconnect after both the original commit and the built-in retry failed.
// No BroadcastChannel in this fixture. The transaction itself must guard the save.
async function refuseCommit(db,attempt){
  const before=db.raw;
  db.failCommit=true;
  try { await assert.rejects(attempt(),/storage/); }
  finally { db.failCommit=false; }
  assert.equal(db.raw,before);
}

for(const action of ['restart','identical','award','parade','victory']){
  test('儲存失敗後換檔，重試和背景寫入都不進新檔 · '+action,async t=>{
    t.mock.timers.enable({apis:['Date'],now:Date.UTC(2026,0,1)});
    const db=storage(t),a=await start(t);
    await advance(a,...(action==='victory'?toMill:fittings));
    if(action==='victory')await enterBoss(a,6);
    const attempt=()=>action==='parade'?a.record(null,{welcomeSeen:true}):
      action==='victory'?a.record('cleared',victory(6)):a.record('shared');
    await refuseCommit(db,attempt);
    const b=openSave({floor:54,mirror:false,fallback:'readonly'});
    t.after(()=>b.close());
    const old=db.raw, backup=db.read();
    if(action!=='identical')backup.player.col=4321;
    assert.equal((await b.replace(action==='restart'?null:JSON.stringify(backup),{confirmed:true})).ok,true);
    if(action==='restart')await advance(await start(t),...fittings);
    if(action==='identical')assert.equal(db.raw,old,'匯回同內容時只剩換檔序號能區分');
    const before=db.raw;
    await assert.rejects(attempt(),/replaced/);
    await assert.rejects(a.record(null,{welcomeSeen:true}),/replaced/);
    assert.equal(db.raw,before);
    const fresh=await start(t);
    assert.equal(await fresh.record(null,{welcomeSeen:true}),true);
    assert.equal(db.read().floor054_world.welcomeSeen,true);
  });
}

test('沒換檔，連續儲存錯誤可以重試且只領一次',async t=>{
  const db=storage(t),a=await start(t);
  await advance(a,...fittings);
  for(let i=0;i<2;i++)await refuseCommit(db,()=>a.record('shared'));
  assert.equal(await a.record('shared'),true);
  assert.equal(await a.record('shared'),false);
  assert.equal(db.read().player.col,850);
});

test('進塔儲存失敗後另一頁已入王房，重試不覆寫斷點',async t=>{
  const db=storage(t),a=await start(t);
  await advance(a,...toMill);
  const b=await start(t);
  const tower={visit:'tower',scene:'tower',checkpoint:'entry'};
  await refuseCommit(db,()=>a.record(null,tower));
  await b.record(null,tower);
  await b.record(null,{lift:true,brake:true});
  await enterBoss(b,6);
  const before=db.raw;
  await assert.rejects(a.record(null,tower),/replaced/);
  assert.equal(db.raw,before);
  assert.equal(db.read().progression.resume.scene,'boss');
});
