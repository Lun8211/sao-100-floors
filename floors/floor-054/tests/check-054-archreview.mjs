// MIT · ai_assisted: true · human_reviewed: true
// C · ?archreview=1。用真的 story.js、rescue.js、machinery.js 小步推進，位置直接給定。
// 這裡只驗判定與紀錄；介面、焦點、畫面在瀏覽器測試 check-054-archreview.py。
import {register} from 'node:module';
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import test from 'node:test';
const demo=new URL('../../../docs/demos/floor-054/',import.meta.url);
const three=new URL('../floor-041/three.module.min.js',demo);
register('data:text/javascript,'+encodeURIComponent(`
  export function resolve(id,ctx,next){
    return id==='three'?{url:${JSON.stringify(three.href)},shortCircuit:true}:next(id,ctx);
  }
`));
const noop=()=>{};
const canvas={
  createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)}),
  createRadialGradient:()=>({addColorStop:noop}),putImageData:noop,fillRect:noop,
};
globalThis.document={createElement:()=>({getContext:()=>canvas})};
globalThis.location={search:''};
const T=await import('three');
const {machineRoom}=await import(new URL('machinery.js',demo));
const {yielded,laneBlocked,PASS_TIME}=await import(new URL('rescue.js',demo));
const {story}=await import(new URL('story.js',demo));
const {createArchRecord,createArchReview,LANE}=await import(new URL('arch-review.js',demo));

// 往數值變大的方向挪 d 個最小單位，用來找「門檻前一格／剛好」。
const bits=new DataView(new ArrayBuffer(8));
function nudge(v,d){
  bits.setFloat64(0,v);bits.setBigInt64(0,bits.getBigInt64(0)+BigInt(v>0?d:-d));return bits.getFloat64(0);
}
// 門檻若被改動，這裡不會一格一格找下去，64 格內找不到就直接失敗。
function edge(ok,guess){
  let v=guess,n=0;
  while(!ok(v)&&n++<64)v=nudge(v,1);
  while(ok(nudge(v,-1))&&n++<64)v=nudge(v,-1);
  assert.ok(n<64,'門檻不在預期的數值附近 '+guess);
  return [nudge(v,-1),v];
}
function rig(route,record=true){
  const p=new T.Vector3(),group=new T.Group(),machines=machineRoom(group,'outside');
  const g={p,zone:'outside',site:{group,machines},
    npcs:Object.fromEntries(['shuo','hemo','baicen','partner','zhou'].map(k=>[k,{root:{position:{x:0,z:0}}}]))};
  if(record)g.archReview=createArchRecord();
  const saved=[],notes=[];
  const main=story(g,{has:k=>k===route||saved.includes(k),world:{}},{note:s=>notes.push(s)},{play:noop},
    (key,opts,done)=>{saved.push(key);done?.()},noop);
  main.reset();
  return {g,p,main,saved,notes,
    tick(n=1,dt=1/60){for(let i=0;i<n;i++){main.update(dt);machines.update(dt,p)}},
    invite(x=0,z=-46.5){p.set(x,0,z);main.points().find(q=>q.id==='arch').use()},
    get last(){return g.archReview?.last??null}};
}
const sum=(n,dt)=>{let t=0;for(let i=0;i<n;i++)t+=dt;return t};
const routes=[['raid','rain'],['teach','oak']];

test('C 紀錄：只留一筆數值副本，未讓開的擋路不成立，重邀與清空都看不到舊的',()=>{
  const r=createArchRecord(),p={x:0,z:-46.5},q={x:.2,z:-44.6};
  assert.equal(r.last,null);
  r.blocked(p,q,.3);assert.equal(r.last,null,'沒有邀請');
  r.begin(p,'oak');r.blocked(p,q,.3);assert.equal(r.last,null,'沒有先讓開');
  r.begin(p,'oak');p.x=1.9;p.z=-45;r.yielded(p,.5);p.x=.4;r.blocked(p,q,.25);
  p.x=9;q.z=9;
  assert.deepEqual(r.last,{who:'oak',origin:{x:0,z:-46.5,t:0},aside:{x:1.9,z:-45,t:.5},back:{x:.4,z:-45,t:.25},partner:{x:.2,z:-44.6,t:.25}});
  assert.ok(Object.isFrozen(r.last));
  r.yielded(p,1);r.blocked(p,q,1);assert.equal(r.last.back.t,.25,'同一次邀請不會被後來的呼叫改寫');
  r.begin(p,'rain');assert.equal(r.last,null);
  r.yielded(p,.1);r.blocked(p,q,.1);assert.equal(r.last.who,'rain');
  r.clear();assert.equal(r.last,null);
});

test('C 劍路寬度與 rescue.js 同一個數，兩側剛好 1.15 不擋路',()=>{
  for(const s of [-1,1]){
    assert.equal(laneBlocked({x:s*LANE}),false);
    assert.equal(laneBlocked({x:s*nudge(LANE,-1)}),true);
  }
});

for(const [route,who] of routes)for(const side of [-1,1]){
  test(`C ${who} ${side<0?'左':'右'} · 沒讓夠：三個門檻各差一格都留在原指引，沒有回看`,()=>{
    const cases=[
      ['|x| 1.55',0,a=>({x:side*a,z:-45}),1.55],
      ['離起步 1.15',side*.5,a=>({x:side*a,z:-45}),1.65],
      ['後退 0.95',0,z=>({x:side*1.9,z}),-46.5+.95],
    ];
    for(const [name,ox,at,guess] of cases){
      const origin={x:ox,z:-46.5};
      const [below,exact]=edge(v=>yielded(origin,at(v)),guess);
      assert.ok(Math.abs(exact-guess)<1e-9,name);
      const a=rig(route);
      a.invite(ox);
      assert.equal(a.main.rehearsal,'draw');
      for(const [x,z] of [[ox,-46.5],[side*1.9,-46.5],[ox,-45]]){a.p.set(x,0,z);a.tick(40)}
      Object.assign(a.p,at(below));a.tick(120);
      assert.equal(a.main.rehearsal,'draw',name+' 前一格');
      assert.equal(a.last,null,name+' 等待時沒有回看');
      assert.equal(a.main.stopped,false);
      Object.assign(a.p,at(exact));a.tick(1);
      assert.equal(a.main.rehearsal,'dash',name+' 剛好');
      assert.equal(a.last,null);
      const b=rig(route);
      b.invite(ox);Object.assign(b.p,at(nudge(exact,1)));b.tick(1);
      assert.equal(b.main.rehearsal,'dash',name+' 之後');
      a.main.dispose();b.main.dispose();
    }
  });

  test(`C ${who} ${side<0?'左':'右'} · 回來太早：只留這一次，立即重邀就清掉，等通過再回身照原路開門`,()=>{
    const a=rig(route);
    a.invite();a.tick(17);
    a.p.set(side*1.9,0,-45);a.tick(1);
    assert.equal(a.main.rehearsal,'dash');
    a.tick(12);
    a.p.x=side*.5;a.tick(1);
    assert.equal(a.main.rehearsal,'meet');assert.equal(a.main.stopped,true);
    assert.match(a.notes.at(-1),/擋住劍路了。回門前按 F/,'原提示不變');
    const r=a.last;
    assert.ok(Object.isFrozen(r));
    assert.equal(r.who,who);
    assert.deepEqual(r.origin,{x:0,z:-46.5,t:0});
    assert.deepEqual(r.aside,{x:side*1.9,z:-45,t:sum(18,1/60)});
    assert.deepEqual({x:r.back.x,z:r.back.z},{x:side*.5,z:-45});
    assert.equal(r.back.t,sum(13,1/60),'取樣在 t 歸零之前');
    assert.ok(r.back.t>0&&r.back.t<PASS_TIME);
    assert.equal(r.partner.x,0);
    assert.ok(r.partner.z<-46.5+1.86&&r.partner.z>-47.08,'同伴還在路上');
    a.p.set(0,0,-46.5);
    assert.deepEqual(a.last,r,'之後的走動不會改到紀錄');
    // 退讓動畫還沒結束就能再邀，舊紀錄同時消失。
    a.invite();
    assert.equal(a.main.rehearsal,'draw');assert.equal(a.last,null);
    a.p.set(side*1.9,0,-45);a.tick(240);
    assert.deepEqual(a.saved,['sample']);assert.equal(a.main.rehearsal,'done');
    assert.equal(a.last,null,'成功後不殘留');
    a.main.dispose();
  });
}

test('C 0.65 秒邊界：前一步與同一步仍算擋路（先驗擋路），切換後回身成功',()=>{
  const dt=.05;
  let pass=1;while(sum(pass,dt)<PASS_TIME)pass++;
  for(const side of [-1,1])for(const [name,step,blocked] of [['前一步',pass-1,true],['同一步',pass,true],['切換後',pass+1,false]]){
    const a=rig('teach');
    a.invite();a.p.set(side*1.9,0,-45);a.tick(1,dt);
    assert.equal(a.main.rehearsal,'dash');
    a.tick(step-1,dt);
    a.p.x=side*.5;a.tick(1,dt);
    if(blocked){
      assert.equal(a.main.rehearsal,'meet',name);
      assert.equal(a.last.back.t,sum(step,dt),name);
      assert.equal(a.last.back.t>=PASS_TIME,name==='同一步');
      assert.deepEqual(a.saved,[]);
    }else{
      assert.notEqual(a.main.rehearsal,'meet',name);assert.equal(a.last,null,name);
      a.tick(200,dt);assert.deepEqual(a.saved,['sample']);
    }
    a.main.dispose();
  }
});

test('C 暫停不虛增：夾著 dt=0 的更新，紀錄的秒數與位置完全相同',()=>{
  const run=pause=>{
    const a=rig('raid');
    const go=n=>{for(let i=0;i<n;i++){a.tick(1);if(pause)a.tick(3,0)}};
    a.invite();go(25);a.p.set(-1.9,0,-45);go(20);a.p.x=-.3;go(1);
    const r=a.last;a.main.dispose();return r;
  };
  const plain=run(false);
  assert.ok(plain);assert.deepEqual(run(true),plain);
});

// Only DOM ownership and command routing here. Pixel dimensions and native focus
// are checked against the actual rendered SVG in check-054-archreview.py.
function withReview(run){
  const prior=globalThis.document,observer=globalThis.MutationObserver;
  class Element extends EventTarget{
    append(...items){this.firstChild=items[0];this.lastChild=items.at(-1)}
    prepend(...items){this.append(...items)}
    replaceChildren(...items){this.append(...items)}
    setAttribute(k,v){this[k]=v}
  }
  const dialog=new Element(),world=new Element(),text=new Element(),controls=new Element();
  const nodes={'#text':text,'#controls':controls,'#dialog':dialog};
  const board=()=>text.firstChild?.id==='archBoard'?text.firstChild:null;
  const ui={
    say(_,words){text.textContent=words;dialog.open=true;document.activeElement=dialog},
    close(){dialog.open=false;document.activeElement=world;dialog.dispatchEvent(new Event('close'))}
  };
  const key=(node,params={})=>{
    const e=Object.assign(new Event('keydown',{cancelable:true}),{code:'KeyX',...params});
    node.dispatchEvent(e);return e.defaultPrevented;
  };
  try{
    globalThis.document={head:new Element(),activeElement:world,
      createElement:()=>new Element(),createElementNS:()=>new Element(),
      querySelector:s=>s==='#archBoard'?board():nodes[s]};
    globalThis.MutationObserver=class{observe(){}};
    const view=createArchReview(new URLSearchParams('archreview=1'),ui,world,()=>dialog.open);
    function fail(t=.15){
      view.begin({x:0,z:-46.5},'rain');
      view.yielded({x:1.6,z:-45.4},.4);
      view.blocked({x:1.1,z:-45.4},{x:0,z:-46.5},t);
    }
    run({world,dialog,text,view,fail,board,key,ui});
  }finally{
    globalThis.document=prior;
    if(observer)globalThis.MutationObserver=observer;else delete globalThis.MutationObserver;
  }
}

test('C 關閉後移除回看圖，能重看，舊關閉事件也不能抹掉新畫面',()=>withReview(({world,dialog,view,fail,board,key,ui})=>{
  fail();key(world);
  assert.ok(board());
  key(dialog);
  assert.equal(board(),null,'收起後還留著影像');
  assert.ok(view.last,'收起時保留同一次的原始數值');
  key(world);const reopened=board();assert.ok(reopened);
  dialog.dispatchEvent(new Event('close'));
  assert.equal(board(),reopened,'前一次 close 可能延遲到再次打開後');
  ui.close();
  view.begin({x:0,z:-46.5},'oak');
  assert.equal(view.last,null);assert.equal(key(world),false);
  assert.equal(board(),null);
}));

test('C X 不能吃掉輸入法、組合鍵、重複或失去焦點的輸入',()=>withReview(({world,dialog,fail,board,key})=>{
  fail();
  const ignore=[{keyCode:229},{isComposing:true},{ctrlKey:true},{altKey:true},{metaKey:true},{repeat:true}];
  for(const params of ignore){
    assert.equal(key(world,params),false,String(Object.keys(params)));
    assert.equal(board(),null);
  }
  document.activeElement=dialog;assert.equal(key(world),false);
  document.activeElement=world;assert.equal(key(world),true);
  for(const params of ignore){
    assert.equal(key(dialog,params),false,String(Object.keys(params)));
    assert.ok(board());
  }
  assert.equal(key(dialog),true);
}));

test('C 回身貼近 0.65 秒時不能把畫面說成已可回身',()=>withReview(({world,dialog,fail,board,key})=>{
  for(const t of [.649,.65,.656]){
    fail(t);key(world);
    assert.match(board()['aria-label'],/尚未通過/);
    assert.match(board().innerHTML,/通過前/);
    key(dialog);
  }
}));

test('C 同伴正通過起點時，起點不應蓋住同伴記號',()=>withReview(({world,fail,board,key})=>{
  fail(.45);key(world);
  const markup=board().innerHTML;
  const [,px,py]=markup.match(/<path d="M([\d.]+) ([\d.]+)l6 12h-12Z" class="solid"/);
  const [,ox,oy]=markup.match(/<circle cx="([\d.]+)" cy="([\d.]+)" r="6" class="mark"/);
  assert.ok(Math.max(Math.abs(px-ox),Math.abs(Number(py)+7-oy))>=14,'三角形和起點疊在一起');
}));

test('C 掛點不改判定：有無紀錄器，逐格的階段、退讓與提示完全相同',()=>{
  const run=record=>{
    const a=rig('teach',record),trace=[];
    const go=n=>{for(let i=0;i<n;i++){a.tick(1);trace.push([a.main.rehearsal,a.main.stopped,a.notes.length,a.saved.length])}};
    a.invite();go(30);a.p.set(1.9,0,-45);go(10);a.p.x=1.1;go(90);
    a.p.set(0,0,-46.5);a.invite();go(5);a.p.set(-1.9,0,-45);go(240);
    a.main.dispose();return {trace,notes:a.notes,saved:a.saved};
  };
  assert.deepEqual(run(true),run(false));
});

test('C 清空：換場重設、走遠放棄都不留紀錄',()=>{
  const fail=()=>{
    const a=rig('raid');
    a.invite();a.p.set(1.9,0,-45);a.tick(8);a.p.x=0;a.tick(1);
    assert.ok(a.last);return a;
  };
  const a=fail();a.main.reset();assert.equal(a.last,null,'換場');a.main.dispose();
  const b=fail();b.tick(120);assert.ok(b.last,'站在原地可以一直重看');
  b.p.set(0,0,-38);b.tick(2);assert.equal(b.last,null,'走遠');b.main.dispose();
});

test('C 開關：只有完全等於 1 才建立，其餘在碰到文件之前就回傳 null',()=>{
  for(const q of ['','archreview','archreview=0','archreview=true','archreview=1x','archreview=01','bosscue=1'])
    assert.equal(createArchReview(new URLSearchParams(q)),null,q);
  assert.throws(()=>createArchReview(new URLSearchParams('archreview=1&bosscue=1')),'啟用時才會用到 document.head');
});

// Content checks validate attribution, not whether a person has granted approval.
// Keep the actual review decision in the source header and submission checklist.
function validHeader(line){
  return /^(?:\/\/|\/\*|#) (?:MIT · )?ai_assisted: true · human_reviewed: (?:true|false)(?: · .+)?(?: \*\/)?$/.test(line)
    &&line.match(/\b(?:ai_assisted|human_reviewed)\b/g)?.length===2;
}
test('C 檔頭須保留 AI 註記，審校欄位只能有一個布林值',()=>{
  const intro='// MIT · ai_assisted: true · human_reviewed: ';
  for(const state of ['true','false'])assert.ok(validHeader(intro+state));
  for(const sample of ['// MIT · ai_assisted: true','// human_reviewed: true',
    intro.replace('true','false')+'false',intro+'0',intro+'unreviewed',intro+'falseyes',
    intro+'true · human_reviewed: false',intro+'false · ai_assisted: false'])
    assert.equal(validHeader(sample),false,sample);
  const files=['arch-review.js','arch-review.css','story.js','game.js'].map(n=>new URL(n,demo));
  files.push(new URL(import.meta.url),new URL('check-054-archreview.py',import.meta.url));
  for(const file of files)assert.ok(validHeader(readFileSync(file,'utf8').split(/\r?\n/,1)[0]),file.pathname);
});

test('C 唯讀：新模組不存檔、不連網、不用亂數，維持原接入範圍',()=>{
  const read=n=>readFileSync(new URL(n,demo),'utf8');
  const own=read('arch-review.js');
  assert.doesNotMatch(own,/localStorage|sessionStorage|indexedDB|document\.cookie|fetch\s*\(|\brecord\s*\(|\bsave\s*\(|Math\.random|\.position\.|setFlag/);
  assert.equal(read('story.js').split('g.archReview?.').length-1,5);
  assert.equal(read('game.js').split('\n').filter(l=>/ArchReview/.test(l)).length,2,'game.js 只有兩行');
});
