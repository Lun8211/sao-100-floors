// MIT · ai_assisted: true · human_reviewed: true
// Node 22.7+ · node --test floors/floor-054/tests/check-054-onelife.mjs
// 一命挑戰（試驗，?onelife=1）的帳本規則、同幀仲裁與旅程分流。
// 只測純函式與記憶體旅程。實機 IndexedDB、Web Locks、雙分頁與畫面在 check-054-onelife.py。
import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import {initial,check,step,arbitrate,DB,TROPHIES,FINDS,outlook,lossNotice} from '../../../docs/demos/floor-054/one-life-core.js';

test('收藏地點、趟次與剩餘計數空間必須有效，舊檔可以沒有 first',()=>{
  const valid={...initial(),stage:'cleared',serial:3,rev:6,trophies:['post-pin']};
  const {first,...legacy}=valid;
  assert.equal(check(legacy),legacy);
  const entry=(serial,at)=>({'post-pin':{serial,at}});
  for(const first of [[],new Date(),{'post-pin':null},entry(0,'boss'),entry(4,'boss'),entry(1,'gate'),entry(1,'town')]){
    assert.throws(()=>check({...valid,first}),/unknown-or-corrupt/);
  }
  assert.throws(()=>check({...valid,trophies:Array(1)}),/unknown-or-corrupt/);
  assert.equal(check({...valid,first:entry(1,'boss')}).first['post-pin'].serial,1);
  for(const over of [{rev:Number.MAX_SAFE_INTEGER-1},{rev:Number.MAX_SAFE_INTEGER},{serial:Number.MAX_SAFE_INTEGER}]){
    const v={...valid,...over};
    assert.throws(()=>step(v,{type:'start',rev:v.rev,serial:v.serial,roll:.5}),/unknown-or-corrupt/);
  }
});

const ENDED={defeat:'defeated',abandon:'abandoned'};

const source=name=>readFileSync(new URL('../../../docs/demos/floor-054/'+name,import.meta.url),'utf8');
// 出發要帶亂數，帶回要帶見證與地點。沒特別指定時用不中獎的 0.5、空手、合法地點。
const FILL={start:{roll:.5},retire:{found:[],at:'gate'},clear:{found:[],at:'boss'}};
const send=(a,type,extra)=>step(a,{type,rev:a.rev,serial:a.serial,...FILL[type],...extra});
const trip=(a,end,found=[],roll=.5,at)=>send(send(a,'start',{roll}),end,FILL[end]&&{found,...(at&&{at})});

test('一趟只能結束一次，結束後不能補送別的結局',()=>{
  const live=send(initial(),'start'),rest={schema:1,serial:1,shards:0,trophies:[],first:{}};
  assert.deepEqual(live,{...rest,rev:1,stage:'live',direct:false});
  for(const [type,stage] of [['defeat','defeated'],['abandon','abandoned'],['retire','retired'],['clear','cleared']]){
    const done=send(live,type);
    assert.deepEqual(done,{...rest,rev:2,stage},'結束後不留下這一趟的抽選結果');
    for(const again of ['defeat','abandon','retire','clear'])assert.throws(()=>send(done,again),/closed/);
    // 新的一趟要新的 start，趟次往上加，收藏與保底進度原樣帶著。
    assert.deepEqual(send(done,'start'),{...live,serial:2,rev:3});
  }
  assert.deepEqual(live,{...rest,rev:1,stage:'live',direct:false},'輸入不被改動');
});

test('進行中不能再出發，過期的頁面不能寫',()=>{
  const live=send(initial(),'start');
  assert.throws(()=>send(live,'start'),/busy/);
  assert.throws(()=>step(live,{type:'retire',rev:0,serial:1}),/stale/);
  assert.throws(()=>step(live,{type:'retire',rev:1,serial:0}),/stale/);
  assert.throws(()=>step(initial(),{type:'start',rev:1,serial:0}),/stale/);
  assert.throws(()=>send(initial(),'retire'),/closed/);
  for(const type of ['win','reward','elite','__proto__','toString',undefined])assert.throws(()=>send(live,type),/unknown-event/);
});

test('看不懂的挑戰檔一律拒絕，不覆寫',()=>{
  const good={schema:1,serial:3,rev:7,stage:'retired',shards:0,trophies:['pressed-petal','moon-clasp'],first:{'moon-clasp':{serial:2,at:'gate'}}};
  assert.equal(check(good),good);
  // T1 時期沒有 first 欄位的挑戰檔仍然讀得懂。
  const old={schema:1,serial:3,rev:7,stage:'retired',shards:2,trophies:['pressed-petal']};
  assert.equal(check(old),old);
  assert.deepEqual(send(old,'start').first,{});
  for(const bad of [null,undefined,'x',{},{...good,schema:2},{...good,rev:-1},{...good,rev:1.5},{...good,serial:'3'},
    {...good,stage:'won'},{...good,stage:'idle'},{...initial(),serial:1},{...good,shards:4},{...good,shards:-1},
    {...good,trophies:'moon-clasp'},{...good,trophies:['moon-clasp','moon-clasp']},{...good,trophies:['laurel-cuffs']},
    {...good,shards:1},{...good,direct:true},{...good,stage:'live',direct:'yes'},{...good,first:null},{...good,first:{'post-pin':{serial:1,at:'boss'}}}]){
    assert.throws(()=>check(bad),/unknown-or-corrupt/,JSON.stringify(bad));
    assert.throws(()=>step(bad,{type:'start',rev:bad?.rev,serial:bad?.serial}),/unknown-or-corrupt/);
  }
});

test('同一幀先判死亡，其餘保留先到的',()=>{
  const fold=types=>types.map(type=>({type})).reduce(arbitrate,null).type;
  assert.equal(fold(['clear','defeat']),'defeat');
  assert.equal(fold(['defeat','clear']),'defeat');
  assert.equal(fold(['clear','clear','defeat','clear']),'defeat');
  assert.equal(fold(['clear']),'clear');
  const first={type:'defeat',detail:{move:'hook'}};
  assert.equal(arbitrate(first,{type:'defeat',detail:{move:'thrust'}}),first,'第一個致命招留作死因');
});

test('挑戰模組不碰共用存檔，主程式在連線前分流',()=>{
  for(const name of ['one-life.js','one-life-core.js']){
    const text=source(name);
    assert.doesNotMatch(text,/aincrad-save|journey|localStorage|sessionStorage|BroadcastChannel/,name);
  }
  assert.notEqual(DB,'aincrad-save');
  const game=source('game.js');
  const gate=game.indexOf("params.get('onelife')==='1'?await oneLife():null"),save=game.indexOf('journey(!!trial)');
  assert.ok(gate>0&&save>gate,'入口必須在 journey() 之前，且只認精確的 1');
  assert.equal(game.match(/journey\(/g).length,1);
});

test('挑戰旅程只在記憶體：不開 IndexedDB、localStorage、頻道，直達北門集結點',async t=>{
  // 共用存檔會吞掉儲存例外並退回暫存，所以另外記下每一次碰觸。
  const touched=[];
  const hit=what=>{touched.push(what);throw Error(what)};
  const trap=name=>new Proxy(function(){},{get(_,k){hit(name+'.'+String(k))},apply(){hit(name)},construct(){hit(name)}});
  const before=Object.fromEntries(['location','indexedDB','localStorage','sessionStorage','BroadcastChannel'].map(k=>[k,Object.getOwnPropertyDescriptor(globalThis,k)]));
  t.after(()=>{for(const [k,d] of Object.entries(before))d?Object.defineProperty(globalThis,k,d):delete globalThis[k]});
  const put=(k,value)=>Object.defineProperty(globalThis,k,{value,configurable:true,writable:true});
  put('location',{search:'?onelife=1'});
  for(const k of ['indexedDB','localStorage','sessionStorage','BroadcastChannel'])put(k,trap(k));
  const {journey}=await import('../../../docs/demos/floor-054/journey.js');
  const j=await journey(true);
  assert.deepEqual(touched,[]);
  assert.equal(j.practice,true);assert.equal(j.trial,true);
  for(const key of ['brief','raid','sample'])assert.ok(j.has(key),key);
  for(const key of ['teach','cleared','receipt','shared','split'])assert.ok(!j.has(key),key);
  assert.deepEqual(j.world,{scene:'town',checkpoint:'north',phase:'morning',raidSize:2,potions:4,
    welcomeSeen:true,invitation:true,firstDance:'rain',lift:true,brake:true});
  assert.equal(j.col,0);assert.equal(j.complete,false);assert.equal(j.cuffs,undefined);
  // 不能藉由底層旅程送出普通結局、改人數、交衣票或挾帶其他欄位。
  assert.equal(await j.record('cleared',{}),false);
  assert.equal(await j.record(null,{visit:'boss',raidSize:6,scene:'boss',checkpoint:'entry'}),false);
  assert.equal(await j.record('shared',{}),false);
  assert.equal(await j.record('drink',{result:{size:2}}),false);
  assert.equal(j.world.potions,4);assert.equal(j.world.raidSize,2);
  assert.equal(j.col,0);assert.equal(j.complete,false);assert.equal(j.cuffs,undefined);
  assert.equal(j.coatComplete,false);
  // 物資只在這一趟的記憶體裡動。
  assert.equal(await j.record('drink',{}),true);
  assert.equal(j.world.potions,3);
  assert.equal(await j.record(null,{visit:'boss',raidSize:2,scene:'boss',checkpoint:'entry'}),true);
  j.close();
  // 下一趟是全新的旅程：藥水重發，沒有上一趟的痕跡。
  const next=await journey(true);
  assert.equal(next.world.potions,4);assert.equal(next.world.scene,'town');
  next.close();
  assert.deepEqual(touched,[]);
  // 反證：同一組陷阱下，一般模式一定會去碰持久儲存。
  put('location',{search:''});
  const normal=await journey();
  normal.close();
  assert.ok(touched.some(x=>x.startsWith('indexedDB')),'陷阱抓得到一般模式的存檔連線');
});

test('成品機率在出發時固定：0.09999 算中，0.10 不算',()=>{
  for(const [roll,direct] of [[0,true],[.09999,true],[.1,false],[.10000001,false],[.999999,false]]){
    assert.equal(send(initial(),'start',{roll}).direct,direct,String(roll));
  }
  for(const roll of [undefined,null,'0.05',NaN,-.01,1,1.5,Infinity]){
    assert.throws(()=>send(initial(),'start',{roll}),/bad-roll/,String(roll));
  }
  // 中獎的那一趟要擊破月痕甲並帶回才成品。倒下、放棄、沒打到都不給，也不留到下一趟。
  assert.deepEqual(trip(initial(),'retire',['elite'],.09999).trophies,['moon-clasp']);
  assert.deepEqual(trip(initial(),'clear',['elite'],.09999).trophies,['moon-clasp']);
  for(const end of ['defeat','abandon'])assert.deepEqual(trip(initial(),end,['elite'],.09999),{schema:1,serial:1,rev:2,stage:ENDED[end],shards:0,trophies:[],first:{}});
  const missed=trip(initial(),'retire',[],.09999);
  assert.deepEqual([missed.trophies,missed.shards,'direct' in missed],[[],0,false]);
  assert.equal(trip(missed,'retire',['elite'],.1).shards,1,'上一趟的中獎不會留下來');
  assert.equal(trip(initial(),'retire',['elite'],.1).shards,1);
});

test('月痕鱗扣：沒中留一片，第四次符合條件必得，倒下不加不扣，成品後不再堆片',()=>{
  let a=initial();
  for(const n of [1,2,3]){
    a=trip(a,'retire',['elite']);
    assert.deepEqual([a.shards,a.trophies],[n,[]]);
  }
  for(const end of ['defeat','abandon']){
    a=trip(a,end,['elite']);
    assert.deepEqual([a.shards,a.trophies],[3,[]],end+' 不加也不扣');
  }
  a=trip(a,'retire',[]);
  assert.deepEqual([a.shards,a.trophies],[3,[]],'沒擊破月痕甲的帶回不算一次');
  a=trip(a,'retire',['elite'],.5,'doors');
  assert.deepEqual([a.shards,a.trophies,a.first],[0,['moon-clasp'],{'moon-clasp':{serial:a.serial,at:'doors'}}]);
  const again=trip(a,'retire',['elite'],.01);
  assert.deepEqual([again.shards,again.trophies,again.first],[0,['moon-clasp'],a.first],'同一件只留一件');
});

test('桂花壓片與折槍柱針：帶回才算，柱針還要擊倒阿斯特',()=>{
  const petal=trip(initial(),'retire',['beetle']);
  assert.deepEqual([petal.trophies,petal.first],[['pressed-petal'],{'pressed-petal':{serial:1,at:'gate'}}]);
  const twice=trip(petal,'retire',['beetle'],.5,'doors');
  assert.deepEqual([twice.trophies,twice.first],[petal.trophies,petal.first],'第二次不會多一枚，首次帶回地點不變');
  for(const end of ['defeat','abandon'])assert.deepEqual(trip(initial(),end,['beetle','hook']).trophies,[]);
  assert.deepEqual(trip(initial(),'retire',['hook']).trophies,[],'只按 Q 誘鉤後撤退不給柱針');
  assert.deepEqual(trip(initial(),'clear',[]).trophies,[],'沒誘鉤的擊倒不給柱針');
  const pin=trip(initial(),'clear',['hook']);
  assert.deepEqual([pin.trophies,pin.first],[['post-pin'],{'post-pin':{serial:1,at:'boss'}}]);
  const all=trip(initial(),'clear',['beetle','elite','hook'],.05);
  assert.deepEqual(all.trophies,['pressed-petal','moon-clasp','post-pin']);
});

test('終局指令只收看得懂的見證與地點，拒絕時帳本不動',()=>{
  const live=send(initial(),'start'),frozen=structuredClone(live);
  for(const found of [undefined,null,'elite',{0:'elite'},['elite','elite'],['boss'],['moon-clasp'],[1],['elite',undefined]]){
    assert.throws(()=>send(live,'retire',{found}),/bad-events/,JSON.stringify(found));
    assert.throws(()=>send(live,'clear',{found}),/bad-events/,JSON.stringify(found));
  }
  for(const at of [undefined,'boss','town','']){assert.throws(()=>send(live,'retire',{at}),/bad-place/,String(at))}
  for(const at of [undefined,'gate','doors']){assert.throws(()=>send(live,'clear',{at}),/bad-place/,String(at))}
  assert.deepEqual(live,frozen);
  // 倒下與放棄不看見證，帶了也不會入帳。
  assert.deepEqual(send(live,'defeat',{found:['elite','beetle','hook'],at:'boss'}).trophies,[]);
});

test('同一筆結算重送不會重複入帳',()=>{
  const live=send(initial(),'start'),cmd={type:'retire',rev:live.rev,serial:live.serial,found:['elite'],at:'gate'};
  const done=step(live,cmd);
  assert.equal(done.shards,1);
  assert.throws(()=>step(done,cmd),/stale/,'舊頁面重送同一筆');
  assert.throws(()=>step(done,{...cmd,rev:done.rev}),/closed/,'補上新的 rev 也不能再結一次');
});

// 01-PRESSURE：選單、王房門前、撤退確認共用的唯讀摘要。對所有收藏 × 鱗片 × 本趟見證 × 兩種語言窮舉，
// 每一句都拿 step() 的實際入帳結果來對，不另寫一份期望值。
test('門前摘要和入帳規則逐條對應：空手不虛報損失，已有的不暗示重領，抽取結果不外露',()=>{
  const subsets=xs=>xs.reduce((a,x)=>a.concat(a.map(s=>[...s,x])),[[]]);
  const changed=(a,b)=>b.shards!==a.shards||b.trophies.length!==a.trophies.length;
  let cases=0;
  for(const trophies of subsets(TROPHIES))for(const shards of trophies.includes('moon-clasp')?[0]:[0,1,2,3])
  for(const found of subsets(['beetle','elite','hook'])){
    const live=direct=>({...initial(),serial:2,rev:3,stage:'live',shards,trophies,direct,
      first:Object.fromEntries(trophies.map(t=>[t,{serial:1,at:'boss'}]))});
    const end=(direct,type)=>step(check(live(direct)),{type,rev:3,serial:2,at:type==='clear'?'boss':'doors',
      found:type==='clear'?found:found.filter(e=>e!=='hook')});
    const own=id=>trophies.includes(id),has=e=>found.includes(e);
    for(const lang of [0,1]){
      const text=(at,direct=false,potions=3)=>outlook(live(direct),found,potions,at).map(s=>s[lang]).join('\n');
      const door=text('doors'),menu=text('menu'),retreat=text('retreat'),where=JSON.stringify({trophies,shards,found,lang});
      cases++;
      // 同一份摘要：撤退確認的每一行都原樣出現在選單與門前。
      for(const line of retreat.split('\n'))assert.ok(menu.includes(line)&&door.includes(line),where);
      assert.ok(door.startsWith(menu),where);
      // 出發時抽好的結果不影響任何一個字。
      for(const at of ['doors','menu','retreat'])assert.equal(text(at,true),text(at,false),where);
      assert.doesNotMatch(door,/direct|true|false|undefined|NaN|null/,where);
      assert.doesNotMatch(door,lang?/[\u3400-\u9fff]/:/[A-Za-z]/,where);
      // 藥水數來自呼叫端。撤退確認不列藥水。
      for(const n of [0,4]){
        assert.ok(text('doors',false,n).includes(lang?'Potions left: '+n:'剩 '+n+' 瓶')&&text('menu',false,n).includes(lang?'Potions left: '+n:'剩 '+n+' 瓶'),where);
        assert.equal(text('retreat',false,n),retreat,where);
      }
      const says=(zh,en)=>door.includes(lang?en:zh);
      // 桂花：沒有壓片時帶回才會多一枚。
      const petal=has('beetle')&&!own('pressed-petal');
      assert.equal(end(false,'retire').trophies.includes('pressed-petal')&&!own('pressed-petal'),petal,where);
      assert.equal(says('帶回就成為桂花壓片','it becomes the pressed osmanthus'),petal,where);
      assert.equal(says('桂花壓片已經有了','already own the pressed osmanthus'),has('beetle')&&own('pressed-petal'),where);
      // 月痕鱗：兩種抽取結果都成扣才說必成。已有扣飾不再累積。其餘只說算一份，不說這一趟會不會中。
      const clasp=direct=>end(direct,'retire').trophies.includes('moon-clasp')&&!own('moon-clasp');
      assert.equal(says('必成月痕鱗扣','certain to make the clasp'),clasp(true)&&clasp(false),where);
      assert.equal(says('帶回算一份','a return counts once'),clasp(true)&&!clasp(false),where);
      assert.equal(says('帶回也不再累積','no more scales are kept'),has('elite')&&own('moon-clasp'),where);
      if(clasp(true)&&!clasp(false))assert.equal(end(false,'retire').shards,shards+1,where);
      assert.equal(says('現有 '+shards+'／3','you hold '+shards+' of 3'),has('elite')&&!own('moon-clasp')&&shards<3,where);
      // 柱針：這一趟有槍尖、而且還沒有柱針，擊倒才會多一枚。撤退帶不走。
      const pin=has('hook')&&!own('post-pin');
      assert.equal(end(false,'clear').trophies.includes('post-pin')&&!own('post-pin'),pin,where);
      assert.ok(!end(false,'retire').trophies.includes('post-pin')||own('post-pin'),where);
      assert.equal(says('擊倒阿斯特才帶得走','only if you defeat Aster'),pin,where);
      assert.equal(says('折槍柱針只有門後拿得到','only won beyond these doors'),!own('post-pin'),where);
      assert.equal(says('擊倒阿斯特不會多一枚','adds no second one'),own('post-pin')&&trophies.length<3,where);
      // 損失：帳本真的會因帶回而改變時才說會失去。倒下與放棄本來就不加不扣。
      const stake=[true,false].some(d=>changed(live(d),end(d,'clear')));
      assert.equal(says('倒下或放棄會失去','Falling or abandoning loses'),stake,where);
      assert.equal(says('還沒有東西可失去','has nothing to lose yet'),!found.length,where);
      assert.equal(says('倒下不會再少什麼','a fall costs nothing more'),!stake&&found.length>0,where);
      for(const type of ['defeat','abandon'])assert.ok(!changed(live(false),step(live(false),{type,rev:3,serial:2})),where);
      assert.ok(says('不能撤退','no retreat'),where);
      assert.equal(says('三件收藏都已帶回','All three keepsakes are already yours'),trophies.length===3,where);
      assert.equal(says('身上還沒有這一趟的收穫','You carry nothing from this run yet'),!found.length,where);
    }
  }
  assert.equal(cases,(4*4+4)*8*2,'收藏 8 種（有扣飾時鱗片只能是 0）× 鱗片 × 見證 8 種 × 兩種語言');
});

test('放棄確認、倒下與放棄的損失清單只列帶得回且能入帳的物件，與門前逐件一致',()=>{
  const subsets=xs=>xs.reduce((a,x)=>a.concat(a.map(s=>[...s,x])),[[]]);
  let cases=0;
  for(const trophies of subsets(TROPHIES))for(const shards of trophies.includes('moon-clasp')?[0]:[0,1,2,3])
  for(const found of subsets(['beetle','elite','hook'])){
    const a={...initial(),stage:'live',serial:2,rev:3,trophies,shards,direct:false};
    const clear=items=>step(a,{type:'clear',serial:2,rev:3,at:'boss',found:items});
    // 逐件拿掉見證，直接看通關帳本是否改變。只檢查件數會漏掉新舊混雜的情況。
    const all=clear(found);
    const lost=found.filter(e=>{
      const without=clear(found.filter(x=>x!==e));
      return without.shards!==all.shards||without.trophies.length!==all.trophies.length;
    });
    for(const ask of [true,false]){
      const notices=lossNotice(a,found,ask);
      assert.deepEqual(notices,lossNotice({...a,direct:true},found,ask),'抽取結果不得影響提示');
      for(const lang of [0,1]){
        const text=notices[lang],where=JSON.stringify({trophies,shards,found,ask,lang});
        assert.doesNotMatch(text,lang?/[\u3400-\u9fff]/:/[A-Za-z]/,where);
        const prefix=ask?['會失去　','You would lose: ']:['失去　本趟撿到的','Lost from this run: '];
        if(lost.length){
          const names=lost.map(e=>FINDS[e][lang]).join(lang?', ':'、');
          assert.equal(text,prefix[lang]+names,where);
          if(!found.includes('hook')){
            const door=outlook(a,found,3,'doors').map(line=>line[lang]).join('\n');
            assert.ok(door.includes((lang?'Falling or abandoning loses ':'倒下或放棄會失去　')+names+(lang?'.':'。')),where);
          }
        }else{
          assert.doesNotMatch(text,/會失去|失去　本趟撿到的|You would lose|Lost from this run/,where);
          assert.match(text,found.length?/都已收藏|already own/:/沒有東西可失去|空手|nothing to lose|carried nothing/,where);
        }
        cases++;
      }
    }
  }
  assert.equal(cases,640);
});

test('三個畫面都從 one-life.js 的同一份摘要取字',()=>{
  assert.equal(source('story.js').split("g.trial.outlook('doors')").length,2);
  assert.equal(source('game.js').split("trial.outlook('menu')").length,2);
  const own=source('one-life.js');
  assert.equal(own.split("view('retreat')").length,2);
  assert.equal(own.split('outlook(state,[...found],potions(),at)').length,2);
  assert.doesNotMatch(own,/state\.direct|\.direct\b/,'畫面不讀抽取結果');
});
