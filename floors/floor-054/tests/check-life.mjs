// MIT · ai_assisted: true · human_reviewed: false
import test from 'node:test';
import assert from 'node:assert/strict';
import {creel} from '../../../docs/demos/floor-054/angling.js';
import {openBasket,simmer} from '../../../docs/demos/floor-054/life-core.js';

test('Harvest cancellation, regrowth, permanent cosmetics and swap without duplicate consumption',async()=>{
  let time=4000;
  const bag=creel(true),view=()=>openBasket(bag,()=>time);
  const first=await view();
  assert.ok(first.gather.start('dawn').ok);
  first.gather.cancel();time+=1500;
  assert.equal(await first.apply('pick:dawn'),false);
  assert.equal((await view()).xp('gather'),0);
  for(const kind of ['dawn','dusk']){
    const spot=await view();
    assert.ok(spot.gather.start(kind).ok);
    time+=1249;
    assert.equal(await spot.apply('pick:'+kind),false);
    time++;
    assert.ok(await spot.apply('pick:'+kind));
    assert.equal((await view()).gather.start(kind).ok,false);
    assert.ok(await (await view()).apply('weave:'+kind));
    assert.equal((await view()).worn,kind);
    assert.equal((await view()).count(kind),0);
    assert.equal(await (await view()).apply('weave:'+kind),false);
  }
  assert.ok(await (await view()).apply('wear:dawn'));
  assert.equal((await view()).worn,'dawn');
  assert.ok(await (await view()).apply('wear:dawn'));
  assert.equal((await view()).worn,'');
  assert.equal((await view()).xp('weave'),2);
  time+=8501;
  assert.ok((await view()).gather.start('dawn').ok);
  assert.equal((await openBasket(creel(true))).worn,'');
});

test('Last ticket and stale tabs are serialized. Practice inventory stays in memory.',async()=>{
  const bag=creel(true),a=await openBasket(bag),b=await openBasket(bag);
  assert.ok(await a.apply('buy:dawn'));
  assert.equal(await a.apply('buy:dawn'),false);
  assert.equal(await b.apply('buy:dusk'),false);
  assert.equal(await (await openBasket(bag)).apply('buy:fish'),false);
  assert.ok(await (await openBasket(bag)).apply('sell:dawn'));
  assert.ok(await (await openBasket(bag)).apply('buy:fish'));
  const view=await openBasket(bag);
  assert.equal(view.tickets,0);
  assert.deepEqual(view.fish,['fish']);
  assert.equal(view.count('dawn'),0);
  assert.equal(view.count('dusk'),0);
  assert.equal((await openBasket(creel(true))).tickets,4);
});

test('Catch at the pier during a purchase, then cook an exact grade and serve once',async()=>{
  const bag=creel(true),stale=await openBasket(bag);
  const catchId='054_fish_star@perfect';
  for(const quality of ['perfect','normal']){
    assert.ok(await bag.land(await bag.issue(),{
      item:'054_fish_star',species:'star',quality,status:'success'
    }));
  }
  assert.equal(await stale.apply('buy:dawn'),false);
  assert.equal((await openBasket(bag)).tickets,4);
  const abort=simmer('stew').abort();
  assert.equal(await (await openBasket(bag)).apply('cook:stew',{catchId,meal:abort}),false);
  const before=await openBasket(bag);
  assert.deepEqual(before.fish,['054_fish_star',catchId]);
  const pan=simmer('stew');
  for(let i=0;i<3;i++){pan.press();pan.release();pan.step(.3)}
  pan.press();pan.step(1.25);pan.release();pan.step(.55);
  assert.equal(pan.phase,'serve');
  pan.choose({serve:true});
  assert.equal(pan.result().status,'success');
  assert.ok(await before.apply('cook:stew',{catchId,meal:pan.result()}));
  const bowl=await openBasket(bag);
  assert.deepEqual(bowl.fish,['054_fish_star']);
  assert.equal(bowl.count('stew'),1);
  assert.equal(bowl.xp('cook'),1);
  assert.ok((await bowl.apply('eat:stew')).event.effect.heal);
  assert.equal(await (await openBasket(bag)).apply('eat:stew'),false);
  assert.equal(await bag.balance(),2);
});

test('A rejected storage write does not spend tickets or apply meal effects',async()=>{
  const bag=creel(true),view=()=>openBasket(bag);
  assert.ok(await (await view()).apply('buy:dawn'));
  assert.ok(await (await view()).apply('cook:soup',{meal:simmer('soup').autoComplete().outcome}));
  const reject={basket:bag.basket,commitBasket:async()=>{throw Error('out of space')}};
  await assert.rejects((await openBasket(reject)).apply('eat:soup'),/out of space/);
  await assert.rejects((await openBasket(reject)).apply('buy:dawn'),/out of space/);
  assert.equal((await view()).count('soup'),1);
  assert.equal((await view()).tickets,2);
});
