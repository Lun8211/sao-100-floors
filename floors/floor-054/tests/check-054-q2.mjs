// MIT · ai_assisted: true · human_reviewed: true
// Q2 餘溫廚房：唯讀菜單、先留著、這一鍋的預覽，以及選料失效時不換魚。
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {creel} from '../../../docs/demos/floor-054/angling.js';
import {openBasket,simmer} from '../../../docs/demos/floor-054/life-core.js';
import {innMenu,pickCatch,pot,missing,catchParts} from '../../../docs/demos/floor-054/inn-menu.js';

const demo=new URL('../../../docs/demos/floor-054/',import.meta.url);
const PLAIN='054_fish_pearl',GOOD='054_fish_pearl@good',STAR='054_fish_star@perfect';
const land=(bag,species,quality)=>bag.issue().then(id=>bag.land(id,{item:'054_fish_'+species,species,quality,status:'success'}));

// One flower purchase, one stall fish, two grades of one species and one rare catch.
async function stocked(){
  const bag=creel(true);
  for(const [species,quality] of [['pearl','normal'],['pearl','good'],['star','perfect']])assert.ok(await land(bag,species,quality));
  assert.ok(await (await openBasket(bag)).apply('buy:fish'));
  return bag;
}

test('Q2.1 The menu lists stall fish, each grade of a catch, flowers and bowls apart, and reading it changes nothing',async()=>{
  const bag=await stocked(),before=JSON.stringify(await bag.basket());
  const menu=innMenu(await openBasket(bag));
  assert.deepEqual(menu.fish.map(f=>[f.id,f.bought,f.species,f.quality,f.count]),[
    ['fish',true,undefined,undefined,1],[PLAIN,false,'pearl','normal',1],[GOOD,false,'pearl','good',1],[STAR,false,'star','perfect',1]]);
  assert.deepEqual([menu.dawn,menu.bowls],[0,{soup:0,stew:0}]);
  assert.deepEqual(catchParts(GOOD),{bought:false,species:'pearl',quality:'good'});
  for(let i=0;i<3;i++)innMenu(await openBasket(bag),new Set([GOOD]));
  assert.equal(JSON.stringify(await bag.basket()),before);
  assert.equal((await openBasket(bag)).tickets,1);
});

test('Q2.2 An empty pantry names what is missing for each dish and offers nothing for free',async()=>{
  const bag=creel(true),menu=innMenu(await openBasket(bag));
  assert.deepEqual([missing(menu,'soup'),missing(menu,'stew',pickCatch(menu,''))],['flower','fish']);
  assert.deepEqual([pot(menu,'soup'),pot(menu,'stew','fish'),menu.usable],[null,null,[]]);
  assert.ok(await (await openBasket(bag)).apply('buy:dawn'));
  const half=innMenu(await openBasket(bag));
  assert.deepEqual([missing(half,'soup'),missing(half,'stew','')],['','fish']);
  assert.deepEqual(pot(half,'soup'),{id:'dawn',use:1,left:0});
});

test('Q2.3 Keeping one grade leaves the other. With every catch kept nothing can reach the pot',async()=>{
  const bag=await stocked(),view=await openBasket(bag),held=new Set([GOOD]);
  let menu=innMenu(view,held);
  assert.deepEqual(menu.usable,['fish',PLAIN,STAR]);
  assert.deepEqual(menu.held,[GOOD]);
  assert.equal(pickCatch(menu,GOOD),'fish','a kept stack is never chosen');
  assert.equal(pot(menu,'stew',GOOD),null);
  assert.deepEqual(pot(menu,'stew',PLAIN),{id:PLAIN,use:1,left:0});
  for(const id of ['fish',PLAIN,STAR])held.add(id);
  menu=innMenu(view,held);
  assert.deepEqual([menu.usable,pickCatch(menu,STAR),missing(menu,'stew',''),missing(menu,'soup')],[[],'','held','flower']);
  held.delete(STAR);
  menu=innMenu(view,held);
  assert.deepEqual([menu.usable,pickCatch(menu,''),missing(menu,'stew',STAR)],[[STAR],STAR,'']);
  // The view kept no state: a fresh visit starts with nothing held.
  assert.deepEqual(innMenu(await openBasket(bag)).held,[]);
});

test('Q2.4 The preview follows the chosen stack, and a lost choice is never replaced by another fish',async()=>{
  const bag=await stocked();
  assert.ok(await land(bag,'pearl','good'));
  const stale=await openBasket(bag),menu=innMenu(stale);
  assert.deepEqual(pot(menu,'stew',GOOD),{id:GOOD,use:1,left:1});
  assert.equal(pickCatch(menu,GOOD),GOOD);
  const meal=()=>simmer('stew').autoComplete().outcome;
  // Another tab cooks both fine catches while this view still shows them.
  for(let i=0;i<2;i++)assert.ok(await (await openBasket(bag)).apply('cook:stew',{catchId:GOOD,meal:meal()}));
  assert.equal(await stale.apply('cook:stew',{catchId:GOOD,meal:meal()}),false);
  const now=await openBasket(bag);
  assert.equal(await now.apply('cook:stew',{catchId:GOOD,meal:meal()}),false,'the stack is gone');
  const after=await openBasket(bag),left=innMenu(after);
  assert.deepEqual(left.usable,['fish',PLAIN,STAR],'no other fish was taken');
  assert.equal(left.bowls.stew,2);
  assert.equal(pot(left,'stew',GOOD),null);
  // A failed or abandoned pot commits nothing either.
  assert.equal(await after.apply('cook:stew',{catchId:STAR,meal:simmer('stew').abort().outcome}),false);
  assert.deepEqual(innMenu(await openBasket(bag)).usable,['fish',PLAIN,STAR]);
});

test('Q2.5 Only eating heals, and one bowl cannot be eaten from two views',async()=>{
  const bag=await stocked();
  const made=await (await openBasket(bag)).apply('cook:stew',{catchId:'fish',meal:simmer('stew').autoComplete('good').outcome});
  assert.deepEqual([made.ok,made.item,made.quality,made.amount,made.event],[true,'stew','good',1,undefined]);
  const a=await openBasket(bag),b=await openBasket(bag);
  assert.ok((await a.apply('eat:stew')).event.effect.heal);
  assert.equal(await a.apply('eat:stew'),false,'the same view cannot commit twice');
  assert.equal(await b.apply('eat:stew'),false);
  assert.equal(innMenu(await openBasket(bag)).bowls.stew,0);
});

test('Q2.3 Q2.6 The kitchen view owns no storage of its own',()=>{
  for(const file of ['inn-menu.js','life.js']){
    const source=readFileSync(new URL(file,demo),'utf8');
    assert.doesNotMatch(source,/localStorage|sessionStorage|indexedDB|document\.cookie/,file);
    assert.match(source,/ai_assisted: true · human_reviewed: true/);
  }
  const life=readFileSync(new URL('life.js',demo),'utf8');
  assert.match(life,/held\.clear\(\)/,'kept fish end with the visit');
});
