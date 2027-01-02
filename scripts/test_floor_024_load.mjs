import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { createPlaceGuard, patience } from '../docs/demos/floor-024/place-guard.js';

const demo = new URL('../docs/demos/floor-024/',import.meta.url);
const settle = () => new Promise(go => setTimeout(go,0));

function setup() {
  const said = [], state = {loaded:false,loads:0,open:false,shown:null,fail:null,done:null,home:0};
  const place = {id:'a',name:'閘室',on:(x,y) => x > 0,loaded:() => state.loaded,load:() => { state.loads++; return new Promise((ok,no) => { state.done = ok; state.fail = no; }); }};
  const panel = {show(o) { state.shown = o; state.open = true; said.push(o.text); },close() { state.open = false; }};
  return {state,guard:createPlaceGuard({places:[place],panel,home:() => state.home++}),said};
}

test('a place whose files are missing stops the player, asks once, and offers another try and the way back', async () => {
  const {state,guard} = setup();
  guard.update(5,-1,0,true);
  assert.deepEqual([guard.open,state.loads],[false,0]);
  guard.update(patience/2,1,0,true);
  assert.equal(guard.open,false,'a moment without it is no news');
  guard.update(patience,1,0,true);
  await settle();
  assert.deepEqual([guard.open,state.loads,state.shown.title,state.shown.again],[true,1,'閘室',null]);
  assert.match(state.shown.text,/還在下載/);
  state.fail(Error('gone'));
  await settle();
  for (let i = 0; i < 100; i++) guard.update(.05,1,0,true);
  assert.equal(state.loads,1,'it does not ask on its own while the player decides');
  assert.match(state.shown.text,/沒有下載完.*遊戲進度不受影響/);
  state.shown.back();
  assert.equal(state.home,1);
  state.shown.again();
  await settle();
  guard.update(.05,1,0,true);
  assert.deepEqual([state.loads,state.shown.again],[2,null]);
  state.loaded = true;
  guard.update(.05,1,0,true);
  assert.deepEqual([guard.open,state.open],[false,false]);
});

test('on the way back the panel is gone, and an old answer does not count for the next visit', async () => {
  const {state,guard} = setup();
  guard.update(2,1,0,true);
  await settle();
  const old = state.fail;
  guard.update(.05,1,0,false);
  assert.deepEqual([guard.open,state.open],[false,false]);
  guard.update(.05,-1,0,true);
  old(Error('late'));
  await settle();
  guard.update(2,1,0,true);
  await settle();
  guard.update(.05,1,0,true);
  assert.match(state.shown.text,/還在下載/);
});

test('every model goes through files.js, which gives up what hangs, and nobody waits for decoration', () => {
  const read = name => readFileSync(new URL(name,demo),'utf8');
  for (const name of readdirSync(demo).filter(n => n.endsWith('.js') && n !== 'files.js')) assert.doesNotMatch(read(name),/FileLoader|TextureLoader|new GLTFLoader\(\)\.loadAsync|fetch\('\.\/world/,name);
  assert.match(read('main.js'),/install\(getSmartGltfLoader\(\),limitTextures\)/);
  assert.doesNotMatch(read('winter-scene.js')+read('xmas.js'),/\bmust\(/);
  // What a failure stops for good would need a new page: each of these clears the way for a later try.
  for (const name of ['folk','town-life','herbalist-npc','pet-view','ruler-view','gear-shops','causeway','reed','isle-props','mist-isles','sunken','chamber','wilds','xmas','weapons','foliage']) assert.match(read(name+'.js'),/later\(/,name);
});
