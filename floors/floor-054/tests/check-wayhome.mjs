// MIT · ai_assisted: true · human_reviewed: true
// D · ?wayhome=1 · the planner in wayhome.js and its wiring in terrain.js. No browser.
// The 3,584 fixed expectations live outside the game (check-routes.mjs). This file
// keeps a second, independent search beside the product code so a change that
// breaks the ordering fails here too.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const demo=new URL('../../../docs/demos/floor-054/',import.meta.url);
const {route}=await import(new URL('wayhome.js',demo));
const {links,places,exits,canWalk}=await import(new URL('country.js',demo));
const FLAGS=['sample','lift','brake','cleared','shared'],ids=Object.keys(places);
function journal(mask){
  const world=Object.freeze(Object.fromEntries(FLAGS.map((k,i)=>[k,!!(mask&1<<i)])));
  return Object.freeze({world,has:k=>world[k]===true});
}
// Breadth first over open roads, every simple path kept, then sorted with the stated order.
function reference(from,to,j,leg){
  const queue=[{at:from,path:[],seen:[from],d:0}],found=[];
  for(const u of queue){
    if(u.at===to){found.push(u);continue}
    for(const e of exits(u.at,j,leg))if(e.open&&!u.seen.includes(e.key))
      queue.push({at:e.key,path:[...u.path,e.id],seen:[...u.seen,e.key],d:u.d+links[e.id].length});
  }
  found.sort((a,b)=>{
    if(a.path.length!==b.path.length)return a.path.length-b.path.length;
    if(Math.abs(a.d-b.d)>1e-7)return a.d-b.d;
    const i=a.path.findIndex((id,k)=>id!==b.path[k]);
    return i<0?0:a.path[i]-b.path[i];
  });
  return found[0]?.path??null;
}

test('D 例題：王冠迴廊回月桂城，少換路優先於少走路',()=>{
  assert.deepEqual(route('tower','hall',journal(1),false),[6,4,3]);
  assert.deepEqual(route('tower','hall',journal(17),false),[8,3]);
  // 17 的兩條路只差約 9 公尺，三段的反而短。段數少的仍然勝出。
  const metres=r=>r.reduce((s,id)=>s+links[id].length,0);
  assert.ok(metres([6,4,3])<metres([8,3])&&metres([8,3])-metres([6,4,3])<12);
  assert.deepEqual(route('hall','hall',journal(0),false),[]);
  assert.equal(route('tower','hall',journal(0),false),null,'花冠門未開，迴廊沒有出路');
  assert.equal(route('pegs','hall',journal(31),true),null,'局部模式只有第 0 段');
  assert.deepEqual(route('lake','hall',journal(0),true),[0]);
  assert.equal(route('nowhere','hall',journal(31),false),null);
});

test('D 全部旗標、兩種模式、任意兩點：與獨立搜尋一致，逐站重算不繞圈、不走鎖路',()=>{
  let cases=0,reachable=0,longest=0;
  for(let mask=0;mask<32;mask++)for(const leg of [false,true])for(const from of ids)for(const to of ids){
    const j=journal(mask),got=route(from,to,j,leg),label=[mask,leg,from,to].join('/');
    if(from===to){assert.deepEqual(got,[],label);continue}
    cases++;
    assert.deepEqual(got,reference(from,to,j,leg),label);
    if(!got)continue;
    reachable++;longest=Math.max(longest,got.length);
    let at=from;
    for(let i=0;at!==to;i++){
      assert.ok(i<ids.length,label+' 沒有抵達');
      const next=route(at,to,j,leg);
      assert.deepEqual(next,got.slice(i),label+' 從 '+at+' 重算');
      const road=exits(at,j,leg).find(q=>q.id===next[0]);
      assert.ok(road?.open&&canWalk(next[0],j)&&(!leg||next[0]===0),label+' 走到關閉的路 '+next[0]);
      at=road.key;
    }
  }
  assert.deepEqual([cases,reachable,longest],[3584,1356,5]);
});

test('D 規劃器不記東西：同一輸入重複呼叫結果相同，旗標一變立刻不同',()=>{
  const open={world:{},has:k=>k==='sample'||k==='shared'},shut={world:{},has:k=>k==='sample'};
  const first=route('tower','hall',open,false);
  assert.deepEqual(first,[8,3]);
  assert.deepEqual(route('tower','hall',shut,false),[6,4,3]);
  assert.deepEqual(route('tower','hall',open,false),[8,3]);
  first.push(99);
  assert.deepEqual(route('tower','hall',open,false),[8,3],'回傳的陣列不是共用的');
});

// The test validates header syntax. Human approval is checked separately before submission.
test('D 檔頭保留 AI 註記，審校欄位只能有一個布林值',()=>{
  const intro='// MIT · ai_assisted: true · human_reviewed: ';
  const valid=line=>/^\/\/ MIT · ai_assisted: true · human_reviewed: (?:true|false)$/.test(line);
  for(const state of ['true','false'])assert.ok(valid(intro+state));
  for(const sample of ['// MIT · ai_assisted: true','// MIT · human_reviewed: true',
    intro.replace('true','false')+'false',intro,intro+'0',intro+'yes',intro+'"true"',intro+'falseyes',
    intro+'true · human_reviewed: false',intro+'false · ai_assisted: true'])
    assert.equal(valid(sample),false,sample);
  for(const file of [new URL('wayhome.js',demo),new URL('terrain.js',demo),new URL(import.meta.url)])
    assert.ok(valid(readFileSync(file,'utf8').split(/\r?\n/,1)[0]),file.pathname);
  const first=file=>readFileSync(file,'utf8').split(/\r?\n/,1)[0];
  assert.match(first(new URL('style.css',demo)),/^\/\* MIT · ai_assisted: true · human_reviewed: (?:true|false) \*\/$/);
  assert.match(first(new URL('check-054-wayhome.py',import.meta.url)),/^# MIT · ai_assisted: true · human_reviewed: (?:true|false)$/);
});

test('D 原始碼邊界：規劃器只讀 country.js；步行只在 wayhome 恰為 1 時才載入它，也不多存東西',()=>{
  const own=readFileSync(new URL('wayhome.js',demo),'utf8');
  assert.deepEqual(own.match(/^import .*$/gm),["import {links,exits} from './country.js';"]);
  assert.doesNotMatch(own,/localStorage|sessionStorage|indexedDB|document\.|window\.|location|fetch\s*\(|Math\.random|Date\.|record\s*\(/);
  const walk=readFileSync(new URL('terrain.js',demo),'utf8');
  assert.equal(walk.split("get('wayhome')==='1'?(await import('./wayhome.js')).route:null").length,2,'旗標只讀一次，且完全等於 1');
  assert.equal(walk.split('wayhome').length,4,'沒有第二個入口：註解一次、旗標一次、動態載入一次');
  assert.doesNotMatch(walk,/^import .*wayhome/m,'關閉時不下載規劃器');
  assert.equal(walk.split("plan(at,'hall',journal,legOnly)").length,2,'介面只有一處呼叫規劃器，目的地固定是月桂城');
  // 步行原本就只有這三處碰 sessionStorage，存的仍是路段與出發地。
  assert.equal(walk.split('sessionStorage').length,4);
  assert.match(walk,/sessionStorage\.setItem\(storeKey,JSON\.stringify\(\{\.\.\.route,home\}\)\)/);
  assert.doesNotMatch(walk,/localStorage|indexedDB|record\s*\(/);
  assert.equal(walk.split('setItem').length,2,'只有原本那一處寫入');
});
