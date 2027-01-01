// ai_assisted: true · human_reviewed: true
import test from 'node:test';
import assert from 'node:assert/strict';
import {cast,creel,lakeFish} from '../../../docs/demos/floor-054/angling.js';
import {forecast} from '../../../docs/demos/floor-054/weather.js';
import {composeSnapshot} from '../../../docs/shared/almanac/compose.js';
import {FLOOR_WEATHER} from '../../../docs/shared/almanac/floor-weather.js';

const lakeSnapshot=ms=>composeSnapshot(ms,54,{cycle:FLOOR_WEATHER[54]});
const c={season:'spring',weather:'clear',hour:10};
test('同一湖岸依天候、距離、時段與季節選魚，鯨不入池',()=>{
  const pool=(override={},distance)=>lakeFish({...c,...override},distance).map(x=>x.id);
  assert.deepEqual(pool(),['pearl','sun','gold']);
  assert.deepEqual(pool({weather:'rain'}),['pearl','veil','gold']);
  assert.deepEqual(pool({hour:21}),['pearl','star','gold']);
  assert.deepEqual(pool({season:'winter',weather:'rain'},4),['pearl']);
  assert.deepEqual(pool({season:'summer',weather:'overcast'},3),['pearl','gold']);
});
test('S24 接 S17，手釣、斷線、鬆線、搶提、取消、輔助與重送',async()=>{
 const bag=creel(true);
 for(const result of ['success','snap','slack','spooked','abort','skipped']){
   const game=cast(c,54);game.press();game.step(.46);game.release();
   if(result==='abort')game.abort();
   if(result==='skipped')game.autoComplete();
   for(let i=0;i<600&&!game.done;i++){
     const s=game.step(.05);
     if(result==='spooked'&&s.bobber>.02){game.press();game.release()}
     if(s.phase==='bite'||(s.phase==='fight'&&result==='success'&&s.tension<.78&&s.mode!=='dart'))game.press();
     if(result==='slack'||result==='success'&&(s.tension>.78||s.mode==='dart'))game.release();
   }
   const fish=game.result();
   assert.equal(fish.reason||fish.status,result);
   assert.equal(await bag.land(result,fish),['success','skipped'].includes(result));
   assert.equal(await bag.land(result,fish),false);
 }
 assert.equal(bag.total(),2);
});
test('S40 注入與離線塔鐘，季節跨日、停用與故障',()=>{
 // The shared service uses solar terms at JST midnight, not calendar quarters.
 for(const [month,day,before,after] of [
   [2,4,'winter','spring'],[6,6,'spring','plum'],[7,7,'plum','summer'],
   [8,8,'summer','autumn'],[11,8,'autumn','winter']
 ]){
   const ms=Date.UTC(2027,month-1,day)-32400000;
   assert.equal(forecast(ms-1).towerSeason,before);
   assert.equal(forecast(ms).towerSeason,after);
   assert.equal(forecast(ms).season,after==='plum'?'summer':after);
 }
 for(const month of [3,6,9,12]){
  const ms=Date.UTC(2027,month-1,1)-32400000;
  for(const t of [ms-1,ms]){
    const expected=lakeSnapshot(t);
    assert.equal(forecast(t).towerSeason,expected.season);
    assert.equal(forecast(t).kind,expected.weather.kind);
  }
  assert.equal(forecast(ms,{almanac:{now(){throw Error('Offline')}}}).hour,0);
  assert.deepEqual(forecast(ms,{almanac:{now:()=>null}}),forecast(ms));
  assert.equal(forecast(ms,{almanac:{now:()=>({season:'winter',weather:{kind:'rain'}})}}).weather,'rain');
 }
});
test('不同分頁釣到的魚分開結算，拒絕重送、無法讀取時保留損壞原件',async t=>{
 const storage=new Map(),prior=Object.getOwnPropertyDescriptor(globalThis,'localStorage');
 Object.defineProperty(globalThis,'localStorage',{value:{getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,v)},configurable:true});
 t.after(()=>prior?Object.defineProperty(globalThis,'localStorage',prior):delete globalThis.localStorage);
 const a=creel(false),b=creel(false);
 const fish=cast(c,54).autoComplete().outcome;
 assert.equal(await a.land('a',fish),true);
 assert.equal(await b.land('a',fish),false);
 assert.equal(await b.land('b',fish),true);
 assert.equal(creel(false).total(),2);
 const [key]=storage.keys();
 storage.set(key,'{"recent":[],"skills":{"bad":[]}}');
 await assert.rejects(a.land('c',fish));
 assert.equal(storage.get(key),'{"recent":[],"skills":{"bad":[]}}');
});
test('第 54 層的獨立釣台依清單切換陰、雨、晴，與共用曆書一致',()=>{
 for(const [h,m,state,kind] of [[8,10,'lead_clouds','overcast'],[9,10,'needle_rain','rain'],[12,40,'silver_break','clear']]){
   const t=Date.UTC(2027,1,9,h,m);
   const {weather}=lakeSnapshot(t);
   assert.deepEqual([weather.source,weather.shown,weather.kind],['cycle',state,kind]);
   const local=forecast(t);
   assert.deepEqual([local.kind,local.weather],[kind,kind]);
 }
});

test('同刻 S40 與離線一致，明分排程雷雨、乾雷、壞時鐘和其他樓層',()=>{
 const storm=Date.parse('2027-02-09T08:10:00Z');
 const ongoing=ms=>({almanac:{now:()=>lakeSnapshot(ms)}});
 for(const t of [storm,...Array.from({length:365},(_,day)=>Date.UTC(2027,0,day+1,3))]){
   const off=forecast(t),shared=forecast(t-100000,ongoing(t));
   assert.deepEqual(off,shared);
   assert.deepEqual(lakeFish(off),lakeFish(shared));
   assert.deepEqual(forecast(t,{almanac:{now:()=>({floor:55,season:'winter',weather:{kind:'fog'}})}}),off);
 }
 // 樓層清單沒有雷雨，另用同一時刻的全塔排程驗證濕雷。
 const tower=composeSnapshot(storm,54,{config:{mode:'tower'}});
 assert.equal(tower.weather.source,'schedule');
 const at=forecast(storm,{almanac:{now:()=>tower}});
 assert.equal(at.kind,'storm');assert.equal(at.weather,'rain');assert.equal(at.season,'spring');
 assert.deepEqual(lakeFish(at).map(f=>f.id),['pearl','veil','gold']);
 for(const [kind,expected] of [['storm','overcast'],['fog','overcast'],['snow','overcast'],['rain','rain'],['clear','clear']]){
   const c=forecast(storm,{almanac:{now:()=>({weather:{kind,source:'story'}})}});
   assert.equal(c.kind,kind);assert.equal(c.weather,expected);
 }
 assert.equal(forecast(NaN).season,'spring');
 assert.equal(forecast(Infinity,ongoing(storm)).ms,storm);
});
test('魚簍一竿一票，隔 63、64、500 竿仍拒收，未收竿可晚到，取消不可領，練習資料隔離',async()=>{
 const bag=creel(true),fish=cast(c,54).autoComplete().outcome;
 const first=await bag.issue(),later=await bag.issue(),abandoned=await bag.issue();
 assert.equal(await bag.cancel(abandoned),true);
 assert.equal(await bag.land(abandoned,fish),false);
 assert.equal(await bag.land(first,fish),true);
 assert.equal(await bag.land(first,fish),false);
 for(let i=1;i<=500;i++){
   const id=await bag.issue();
   assert.equal(await bag.land(id,fish),true);
   if([63,64,500].includes(i))assert.equal(await bag.land(first,fish),false);
 }
 assert.equal(await bag.land(later,fish),true);
 assert.equal(bag.total(),502);
 assert.equal(creel(true).total(),0);
});
test('保留 v1 魚簍和損毀原文，拒絕舊票及回放，寫入失敗仍可重試一次',async t=>{
 const storage=new Map(),prior=Object.getOwnPropertyDescriptor(globalThis,'localStorage');
 let reject=false;
 const key='laurel-054-creel-v1';
 Object.defineProperty(globalThis,'localStorage',{value:{
   getItem:k=>storage.get(k),
   setItem(k,v){if(reject)throw Error('quota');storage.set(k,v)}
 },configurable:true});
 t.after(()=>prior?Object.defineProperty(globalThis,'localStorage',prior):delete globalThis.localStorage);
 const a=creel(false),b=creel(false),fish=cast(c,54).autoComplete().outcome;
 for(const text of ['','null','[]','{}','{"recent":[]}','{"v":5,"recent":[]}','bad']){
   storage.set(key,text);
   await assert.rejects(a.issue());assert.equal(a.total(),'—');assert.equal(storage.get(key),text);
 }
 storage.clear();
 assert.equal(await a.land('legacy',fish),true);
 const v1={skills:JSON.parse(storage.get(key)).skills,recent:['legacy','1-2-3-4']};
 storage.set(key,JSON.stringify(v1));
 assert.equal(await b.land('1-2-3-4',fish),false);
 assert.equal(await b.land('5-6-7-8',fish),false);
 assert.equal(await b.land('legacy',fish),false);
 const id=await a.issue(),before=storage.get(key);
 reject=true;
 await assert.rejects(b.land(id,fish));
 assert.equal(storage.get(key),before);
 reject=false;
 const paid=await Promise.all([a.land(id,fish),b.land(id,fish)]);
 assert.equal(paid.filter(Boolean).length,1);
 for(let i=0;i<128;i++){
   assert.equal(await a.land(await b.issue(),fish),true);
   if(i>=63)assert.equal(await a.land(id,fish),false);
 }
 const data=JSON.parse(storage.get(key));
 assert.equal(data.open.length,0);assert.equal(data.recent.length,64);
 assert.equal(data.skills.inventory[fish.item],130);assert.equal(data.skills.proficiency.fishing,130);
 assert.equal(await b.land(id,fish),false);assert.equal(await b.land('legacy',fish),false);
 assert.equal(b.total(),130);
});
