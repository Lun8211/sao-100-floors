// node --test docs/shared/exploration/tests/*.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { exploreInSave } from '../in-save.js';
import { createFloorSave } from '../../aincrad-save/floor-save.js';

// A floor's save as the game has it: only getItem and setItem are certain to be there. `full` refuses writes, `shut` reads as well.
function memory(initial = {}) {
  const data = new Map(Object.entries(initial)), box = {data, full:false, shut:false, writes:[],
    getItem(k) { if (box.shut) throw Error('blocked'); return data.get(k) ?? null; },
    setItem(k, v) { if (box.full || box.shut) throw Error('full'); box.writes.push(k); data.set(k,String(v)); }};
  return box;
}
const key = 'f024x:explored', zones = ['town','harbor','isle'], routes = ['town--harbor'];
const open = (store, old) => exploreInSave({store,key,floor:24,hub:'town',zones,routes,old});
const at = (kind, id) => `${key}/024/${kind}/${id}`;

test('a new player knows the main town, and nothing is written until something is found', () => {
  const store = memory(), map = open(store);
  assert.equal(map.level('town'),'visited');
  assert.equal(map.level('harbor'),'hidden');
  assert.deepEqual(store.writes,[]);
  assert.equal(map.visit('harbor'),true);
  map.walk('town--harbor');
  map.chart(['isle']);
  assert.equal(map.visit('harbor'),false);
  const again = open(store);
  assert.deepEqual([again.level('harbor'),again.level('isle'),again.walked('town--harbor')],['visited','charted',true]);
  assert.deepEqual(again.known(),{visited:['harbor','town'],walked:['town--harbor'],charted:['isle']});
  assert.equal(again.warning,'');
});

test('what the floor kept before is taken in at once, the old text is left as it was, and a second run writes nothing', () => {
  const text = '["town","harbor"]', store = memory({old:text});
  const old = () => ({visited:JSON.parse(store.getItem('old')),walked:['town--harbor'],charted:['isle']});
  const map = open(store,old);
  assert.deepEqual(map.known(),{visited:['harbor','town'],walked:['town--harbor'],charted:['isle']});
  assert.equal(store.getItem('old'),text);
  const once = store.writes.length;
  assert.ok(once > 0);
  open(store,old);
  assert.equal(store.writes.length,once);
});

test('one bad name in the old record is left out and counted; the others come along', () => {
  const store = memory(), map = open(store,() => ({visited:['harbor','No Such Place','gone-zone',7,null],walked:'broken',charted:undefined}));
  assert.equal(map.level('harbor'),'visited');
  assert.equal(map.skipped,5);
  assert.equal(open(store,() => null).skipped,0);
});

test('one damaged entry, or one of a place this version does not know, hides nothing else and stays in the save', () => {
  const start = {[key]:'{"version":1}',[at('visited','harbor')]:'1',[at('visited','isle')]:'???',[at('visited','new-place')]:'1',[at('oops','isle')]:'1'};
  const store = memory(start), map = open(store);
  assert.deepEqual(map.known(),{visited:['harbor','town'],walked:[],charted:[]});
  assert.equal(map.warning,'');
  for (const [k,v] of Object.entries(start)) assert.equal(store.getItem(k),v,k);
  map.visit('isle');
  assert.equal(open(store).level('isle'),'visited');
});

test('a mark that cannot be read counts as missing; a record of a newer version is shown to nobody and never written', () => {
  for (const mark of ['{oops','null','[]','7']) {
    const store = memory({[key]:mark,[at('visited','harbor')]:'1'});
    assert.equal(open(store).level('harbor'),'visited',mark);
    open(store).visit('isle');
    assert.equal(open(store).level('isle'),'visited',mark);
  }
  const store = memory({[key]:'{"version":2}',[at('visited','harbor')]:'1'}), map = open(store,() => ({visited:['harbor']}));
  assert.equal(map.level('harbor'),'visited','the old record is still good');
  map.visit('isle');
  assert.equal(map.level('isle'),'visited','for this visit');
  assert.deepEqual(store.writes,[]);
  assert.equal(map.problem,'newer');
  assert.ok(map.warning);
});

test('no room: the old record and new finds are known now and written as soon as there is room', () => {
  const store = memory();
  store.full = true;
  const map = open(store,() => ({visited:['harbor']}));
  assert.equal(map.level('harbor'),'visited');
  assert.ok(map.unsaved > 0 && map.warning);
  assert.deepEqual([...store.data],[]);
  store.full = false;
  map.visit('isle');
  assert.equal(map.unsaved,0);
  assert.equal(map.warning,'');
  assert.deepEqual(open(store).known().visited,['harbor','isle','town']);
});

test('a save that cannot be read is not written, not even when it recovers', () => {
  const store = memory({[at('visited','harbor')]:'1'});
  store.shut = true;
  const map = open(store,() => ({visited:JSON.parse(store.getItem('old'))}));
  store.shut = false;
  map.visit('isle');
  assert.equal(map.level('isle'),'visited');
  assert.deepEqual(store.writes,[]);
  assert.equal(map.problem,'unread');
  assert.ok(map.warning);
  assert.equal(open(null).level('town'),'visited');
});

test('an old record that cannot be read just now does not stop the new one', () => {
  const store = memory({[key]:'{"version":1}',[at('visited','harbor')]:'1'});
  const map = open(store,() => { throw Error('blocked'); });
  assert.equal(map.level('harbor'),'visited');
  assert.equal(map.visit('isle'),true);
  assert.equal(open(store).level('isle'),'visited');
});

test('two copies of the game on one store both keep what they find', () => {
  const store = memory(), a = open(store), b = open(store);
  a.visit('harbor'); b.visit('isle'); b.walk('town--harbor');
  assert.deepEqual(open(store).known(),{visited:['harbor','isle','town'],walked:['town--harbor'],charted:[]});
});

test('inside a floor save everything from before goes in with one write, and travels with export, import and reset', async () => {
  const map = new Map(), browser = {writes:0,get length() { return map.size; },key:i => [...map.keys()][i] ?? null,getItem:k => map.get(k) ?? null,setItem(k,v) { browser.writes++; map.set(k,String(v)); },removeItem:k => map.delete(k)};
  const file = createFloorSave({floor:24,prefix:'f024x'}), store = await file.openSave({storage:browser});
  open(store,() => ({visited:zones,walked:routes}));
  assert.equal(browser.writes,1);
  const other = await file.openSave({storage:{...memory(),length:0,key:() => null,removeItem() {}}});
  assert.deepEqual(other.importText(store.exportText()),{ok:true});
  assert.equal(open(other).level('isle'),'visited');
  store.reset();
  assert.equal(open(store).level('isle'),'hidden');
});

test('a name nobody can store is refused before anything changes', () => {
  const store = memory();
  assert.throws(() => exploreInSave({store,key,floor:24,hub:'town',zones:['town','Bad Zone']}),TypeError);
  assert.throws(() => open(store).visit('Bad Zone'),TypeError);
  assert.deepEqual(store.writes,[]);
});
