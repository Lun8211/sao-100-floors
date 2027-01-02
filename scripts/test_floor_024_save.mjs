import assert from 'node:assert/strict';
import test from 'node:test';
import { openSave, saveKey } from '../docs/demos/floor-024/save.js';
import { createMenu } from '../docs/demos/floor-024/menu.js';
import { createSettings } from '../docs/demos/floor-024/settings.js';
import { createLocalBag } from '../docs/demos/floor-024/bag.js';

const storage = (start = {}) => {
  const map = new Map(Object.entries(start));
  return {map,get length() { return map.size; },key:i => [...map.keys()][i] ?? null,getItem:k => map.get(k) ?? null,setItem:(k,v) => map.set(k,String(v)),removeItem:k => map.delete(k)};
};
const at = () => new Date('2026-01-02T03:04:05Z');

test('save: old floor-024 keys move into one versioned object once, and the old keys go', async () => {
  const s = storage({'floor-024:map':'{"a":1}','floor-024.bells':'7','floor-025:map':'x','other':'y'});
  const save = await openSave({storage:s,now:at});
  assert.equal(save.getItem('floor-024:map'),'{"a":1}');
  assert.equal(save.getItem('floor-024.bells'),'7');
  assert.deepEqual([...s.map.keys()].sort(),['floor-024:save','floor-025:map','other']);
  const stored = JSON.parse(s.getItem(saveKey));
  assert.equal(stored.version,1);
  assert.equal(stored.savedAt,'2026-01-02T03:04:05.000Z');
  assert.equal(save.info().moved,2);
  const again = await openSave({storage:s});
  assert.equal(again.getItem('floor-024:map'),'{"a":1}');
  assert.equal(again.info().moved,0);
  await assert.rejects(() => openSave({floor:3,storage:s}));
});
test('save: a damaged or newer save is never overwritten, a copy is kept, and writes say so', async () => {
  for (const bad of ['{not json','{"format":"floor-024-save","version":9,"data":{}}','{"format":"x","version":1,"data":{}}']) {
    const s = storage({[saveKey]:bad,'floor-024:map':'old'});
    const save = await openSave({storage:s});
    assert.equal(s.getItem(saveKey),bad);
    assert.equal(s.getItem(saveKey+'.damaged'),bad);
    assert.equal(s.getItem('floor-024:map'),'old','old keys stay where they are');
    assert.ok(save.info().damaged);
    assert.throws(() => save.setItem('floor-024:hero','kirito'));
    assert.equal(save.getItem('floor-024:hero'),null);
    assert.equal(s.getItem(saveKey),bad);
    assert.equal(save.importText('{}').ok,false);
  }
});
test('save: export and import round-trip, and a wrong text changes nothing', async () => {
  const s = storage(), save = await openSave({storage:s,now:at});
  save.setItem('floor-024:hero','asuna');
  const text = save.exportText(), other = await openSave({storage:storage()});
  assert.deepEqual(other.importText(text),{ok:true});
  assert.equal(other.getItem('floor-024:hero'),'asuna');
  for (const bad of ['','nope','{"format":"floor-024-save","version":1,"data":{"evil":"1"}}','{"format":"floor-024-save","version":1,"data":{"floor-024:a":5}}']) {
    const result = other.importText(bad);
    assert.equal(result.ok,false);
    assert.ok(result.reason);
  }
  assert.equal(other.getItem('floor-024:hero'),'asuna');
});
test('save: a reset clears the run and keeps the settings', async () => {
  const save = await openSave({storage:storage()});
  save.setItem('floor-024:hero','asuna');
  save.setItem('floor-024:settings','{"music":0}');
  save.reset();
  assert.equal(save.getItem('floor-024:hero'),null);
  assert.equal(save.getItem('floor-024:settings'),'{"music":0}');
});
test('menu: progress that could not be read is told on the save page, and nothing is written or asked', async () => {
  for (const [stuck, told] of [['floor-024:wallet',/舊存檔.*沒有建立新存檔.*重新整理/],[saveKey,/無法保存進度.*重新整理/]]) {
    const old = {[stuck]:stuck === saveKey ? JSON.stringify({format:'floor-024-save',version:1,data:{'floor-024:wallet':'900'}}) : '900'};
    const s = storage(old), read = s.getItem;
    s.getItem = k => { if (k === stuck) throw new Error('denied'); return read(k); };
    const save = await openSave({storage:s}), store = {getItem:() => null,setItem:(k,v) => save.setItem(k,v)};
    let reloads = 0;
    const menu = createMenu({save,reload:() => reloads++,bag:createLocalBag({store}),items:{},settings:createSettings(store),sfx:{play() {}},story:{journal:() => []},board:null,objective:() => '',go() {}});
    menu.open('save');
    assert.ok(save.info().lost);
    assert.match(menu.view().save.warning,told);
    assert.match(menu.view().save.warning,/不會保存|會消失/);
    menu.export();
    assert.match(menu.view().note,/可能不完整.*重新整理/);
    assert.equal(menu.reset(),false);
    assert.equal(menu.view().save.confirm,false,'there is nothing to confirm');
    assert.match(menu.view().note,/沒有重置.*重新整理/);
    assert.equal(menu.import(JSON.stringify({format:'floor-024-save',version:1,data:{'floor-024:wallet':'1'}})),false);
    assert.match(menu.view().note,/匯入失敗.*重新整理/);
    assert.equal(reloads,0);
    assert.deepEqual(Object.fromEntries(s.map),old,'the old progress is still there, untouched');
  }
});
test('menu: a save from a newer version asks for a reload, never for an import or a new start; a broken one still offers both', async () => {
  const page = async text => {
    const s = storage({[saveKey]:text}), save = await openSave({storage:s}), store = {getItem:() => null,setItem:(k,v) => save.setItem(k,v)};
    const menu = createMenu({save,reload() {},bag:createLocalBag({store}),items:{},settings:createSettings(store),sfx:{play() {}},story:{journal:() => []},board:null,objective:() => '',go() {}});
    menu.open('save');
    const {warning} = menu.view().save;
    menu.reset();
    return {warning,asked:menu.view().note,kept:s.getItem(saveKey) === text};
  };
  const newer = await page(JSON.stringify({format:'floor-024-save',version:9,savedAt:null,data:{}}));
  assert.match(newer.warning,/較新的版本.*重新整理.*不會保存/);
  assert.doesNotMatch(newer.warning,/匯入|重置|重新開始|毀損/);
  assert.match(newer.asked,/較新的版本.*重新整理/,'the question before a reset says what it would throw away');
  assert.ok(newer.kept);
  const broken = await page('{not json');
  assert.match(broken.warning,/毀損.*匯入備份或重置/);
  assert.doesNotMatch(broken.asked,/較新/);
});
test('menu: the save page shows the time, asks twice before a reset, and reloads after an import', async () => {
  const save = await openSave({storage:storage(),now:at});
  save.setItem('floor-024:hero','asuna');
  let reloads = 0;
  const store = {getItem:k => save.getItem(k),setItem:(k,v) => save.setItem(k,v)};
  const bag = createLocalBag({store}), settings = createSettings(store);
  const menu = createMenu({save,reload:() => reloads++,bag,items:{},settings,sfx:{play() {}},story:{journal:() => []},board:null,objective:() => '',go() {}});
  menu.open();
  assert.ok(menu.view().pages.some(e => e.page === 'save'));
  menu.show('save');
  const first = menu.view().save;
  assert.match(first.saved,/^2026-01-0[123] \d\d:\d\d:\d\d$/);
  assert.equal(first.confirm,false);
  assert.equal(menu.view().save.exported,'');
  menu.export();
  assert.equal(JSON.parse(menu.view().save.exported).data['floor-024:hero'],'asuna');
  menu.reset();
  assert.equal(menu.view().save.confirm,true);
  assert.equal(save.getItem('floor-024:hero'),'asuna','the first press only asks');
  menu.reset(true);
  assert.equal(menu.view().save.confirm,false);
  menu.reset();
  menu.reset();
  assert.equal(save.getItem('floor-024:hero'),null);
  assert.equal(reloads,1);
  menu.import('nope');
  assert.equal(reloads,1);
  menu.import(first.exported || JSON.stringify({format:'floor-024-save',version:1,data:{'floor-024:hero':'kirito'}}));
  assert.equal(reloads,2);
  assert.equal(save.getItem('floor-024:hero'),'kirito');
});
