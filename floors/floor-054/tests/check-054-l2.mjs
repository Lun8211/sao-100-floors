// MIT · ai_assisted: true · human_reviewed: true
// L2 釣台：畫面讀數與 S24 可輸入時刻、鬆緊線型、本竿名單、失敗建議、按住殘留與結算顯示。
// 用真的 S24 釣魚與真的魚簍（練習記憶體）。DOM 是最小替身，只驗屬性、文字與呼叫次數。
// 不涵蓋實際繪圖、灰階辨識、真實鍵盤重複與 IndexedDB，那些在瀏覽器驗收。
import {register} from 'node:module';
import test from 'node:test';
import assert from 'node:assert/strict';
const demo=new URL('../../../docs/demos/floor-054/',import.meta.url);
const three=new URL('../floor-041/three.module.min.js',demo);
register('data:text/javascript,'+encodeURIComponent(`
 export function resolve(id,ctx,next){
  return id==='three'?{url:${JSON.stringify(three.href)},shortCircuit:true}:next(id,ctx);
 }
`));

class El extends EventTarget{
  constructor(tag='div',attrs={}){
    super();
    Object.assign(this,{tagName:tag.toUpperCase(),attrs:{...attrs},style:{},dataset:{},children:[],textContent:'',
      hidden:'hidden' in attrs,disabled:false,open:false,gone:false});
  }
  setAttribute(k,v){this.attrs[k]=String(v)}
  getAttribute(k){return this.attrs[k]??null}
  set innerHTML(html){
    this.children=[...html.matchAll(/<(\w+)((?:\s+[\w-]+(?:="[^"]*")?)*)\s*\/?>/g)].map(m=>
      new El(m[1],Object.fromEntries([...m[2].matchAll(/([\w-]+)(?:="([^"]*)")?/g)].map(a=>[a[1],a[2]??'']))));
  }
  querySelectorAll(sel){
    const part=sel.match(/^\[data-p=(\w+)\]$/);
    return this.children.filter(c=>part?c.attrs['data-p']===part[1]:c.tagName===sel.toUpperCase());
  }
  querySelector(sel){return this.querySelectorAll(sel)[0]??null}
  closest(){return null}
  focus(){page.activeElement=this}
  showModal(){this.open=true}
  close(){this.open=false;queueMicrotask(()=>this.onclose?.())}
  remove(){this.gone=true}
  setPointerCapture(){}
  append(){}
  click(){if(!this.disabled)this.onclick?.({})}
}
const hud=new El(),world=new El('canvas');
const page=Object.assign(new EventTarget(),{body:new El('body'),hidden:false,activeElement:null,hasFocus:()=>true,
  createElement:tag=>new El(tag),querySelector:sel=>sel==='#hud'?hud:null});
let loop=new Map(),frameId=0,now=1000;
Object.assign(globalThis,{location:{search:''},document:page,window:new EventTarget(),innerHeight:675,
  requestAnimationFrame(fn){loop.set(++frameId,fn);return frameId},cancelAnimationFrame(id){loop.delete(id)}});
const settleTasks=()=>new Promise(done=>setImmediate(done));
async function run(seconds,each){
  for(let i=0;i<Math.round(seconds/.05);i++){
    now+=50;
    const due=[...loop.values()];loop=new Map();
    for(const fn of due)fn(now);
    // Promise work from this frame is done before the next one is drawn.
    await settleTasks();
    if(each?.()===false)break;
  }
}

const {fishingPier,reading,pose,strand,signs,counsel,castRow}=await import(new URL('pier.js',demo));
const {cast,creel,lakeFish}=await import(new URL('angling.js',demo));
const night={season:'spring',hour:21,weather:'rain'};

// A pier on the fake page. The bag counts what the UI asks of the real creel.
function pier(seed=54,fault={}){
  const real=creel(true),calls={issue:0,land:0,cancel:0},exits=[];
  const bag={...real,
    issue(){calls.issue++;return real.issue()},
    cancel(id){calls.cancel++;return real.cancel(id)},
    async land(id,r){
      calls.land++;
      if(fault.slow)await new Promise(done=>{fault.release=done});
      if(fault.reject)throw Error('storage refused');
      if(fault.spent)await real.cancel(id);
      return real.land(id,r);
    },
    balance(){return fault.blind?Promise.reject(Error('unreadable')):fault.stall?new Promise(()=>{}):real.balance()}};
  const start=fishingPier(true,()=>night,seed,bag);
  const open=()=>{
    const before=new Set(page.made);
    start(()=>{exits.push(1);world.focus()});
    return [...page.made].find(b=>!before.has(b));
  };
  return {real,calls,exits,open};
}
page.made=new Set();
page.createElement=tag=>{const el=new El(tag);if(tag==='dialog')page.made.add(el);return el};
const key=(box,type,repeat=false)=>box['on'+type]({type,code:'Space',repeat,stopPropagation(){},preventDefault(){}});
const ui=box=>({title:box.querySelector('strong').textContent,status:box.querySelector('span').textContent,
  row:box.querySelectorAll('small').map(x=>x.textContent),retry:box.querySelector('button'),tag:box.querySelector('em')});
async function castOut(box,hold=.9){
  await run(.1);key(box,'keydown');await run(hold);key(box,'keyup');await run(.1);
  assert.equal(box.dataset.phase,'wait');
}
async function hook(box){
  await run(8,()=>box.dataset.phase!=='bite');
  assert.equal(box.dataset.phase,'bite');
  key(box,'keydown');await run(.1);
  assert.equal(box.dataset.phase,'fight');
}

test('L2.1 四個時點的畫面讀數，就是 S24 當下接受的輸入',()=>{
  // Replay the same seed to each moment and try the input the picture invites.
  const at=(seconds,act)=>{
    const g=cast(night,54);
    g.press();g.step(.9);
    if(seconds===null)return [reading(g.state),g.release(),g];
    g.release();
    let s=g.state;
    for(let t=0;t<seconds*40&&!act(s,g);t++)s=g.step(.025);
    return [reading(g.state),g];
  };
  const [charge,,flung]=at(null);
  assert.equal(charge,'charge');
  assert.equal(flung.phase,'wait','releasing while charging casts');
  assert.ok(flung.state.distance>=12);

  const [nibble,early]=at(8,s=>s.bobber>.2);
  assert.equal(nibble,'nibble');
  assert.equal(early.press().early,true,'a strike on a nibble is an early strike');
  assert.equal(early.state.spooks,1);

  const [bite,sunk]=at(8,s=>s.phase==='bite');
  assert.equal(bite,'bite');
  assert.equal(sunk.press().hooked,true,'a strike on a sunk float hooks');
  assert.equal(reading(sunk.state),'reel');

  // Every frame of a whole careful landing has exactly one reading, and it follows the phase.
  const g=cast(night,54),seen=new Set();
  g.press();g.step(.9);g.release();
  for(let i=0;i<2400&&!g.done;i++){
    const s=g.step(.025),cue=reading(s);
    seen.add(cue);
    assert.equal({wait:s.bobber>.2?'nibble':'drift',bite:'bite',done:'done'}[s.phase]??cue,cue);
    if(s.phase==='fight')assert.ok(['reel','dart','tight','loose'].includes(cue));
    if(s.phase==='bite')g.press();
    if(s.phase==='fight'){if(s.tension>.7||s.mode==='dart')g.release();else g.press()}
  }
  assert.equal(g.result().status,'success');
  for(const cue of ['drift','nibble','bite','reel','dart','done'])assert.ok(seen.has(cue),cue);
});

test('L2.1 竿尖傾角與浮標：起竿、漂浮、試咬、咬實、收線互不相同',()=>{
  const base={time:1,power:0,distance:14,bobber:.02,tension:0,mode:null};
  const rest=pose({...base,phase:'wait'});
  const charge=pose({...base,phase:'cast',power:.8,distance:0});
  const nibbles=[0,1.6,3.1,4.7].map(w=>pose({...base,phase:'wait',bobber:.3},'nibble',w));
  const bite=pose({...base,phase:'bite',bobber:.02});            // S24 has not moved the float yet
  const reel=pose({...base,phase:'fight',tension:.5,mode:'swim',bobber:.02});
  const hard=pose({...base,phase:'fight',tension:.95,mode:'dart',bobber:1});
  assert.ok(charge.dip<-40&&!charge.afloat,'raised rod, float still hanging from the tip');
  assert.ok(Math.abs(charge.float[0]-charge.tip[0])<8&&charge.float[1]>charge.tip[1]);
  assert.ok(Math.abs(rest.dip+4.1)<.2&&rest.afloat);
  const shiver=nibbles.map(p=>p.dip);
  assert.ok(Math.min(...shiver)>rest.dip+5&&Math.max(...shiver)<bite.dip-6,'a nibble sits between rest and a bite');
  assert.ok(Math.max(...shiver)-Math.min(...shiver)>3,'the tip trembles');
  assert.ok(new Set(nibbles.map(p=>p.float[0].toFixed(1))).size>2,'the float shakes sideways');
  assert.ok(nibbles[0].sink>5&&nibbles[0].sink<10&&bite.sink===24&&reel.sink===24);
  assert.ok(bite.dip>15&&reel.dip>bite.dip&&hard.dip>reel.dip+10,'the bend follows the tension');
  assert.equal(pose({...base,phase:'wait',bobber:.3},'nibble',0,0).dip,pose({...base,phase:'wait',bobber:.3},'nibble',0,1).dip);
});

test('L2.2 過緊與過鬆是兩種線型，門檻同 S24，回穩當幀解除',()=>{
  const s=(tension,mode='swim')=>({phase:'fight',tension,mode,bobber:1});
  assert.equal(reading(s(.78)),'tight');
  assert.equal(reading(s(.77)),'reel');
  assert.equal(reading(s(.77,'dart')),'dart');
  assert.equal(reading(s(.099)),'loose');
  assert.equal(reading(s(.1)),'reel');
  assert.equal(reading(s(.02,'rest')),'reel','S24 does not count slack while the fish rests');
  const tip=[620,200],end=[470,280];
  const tight=strand('tight',tip,end,90),loose=strand('loose',tip,end,5,3),plain=strand('reel',tip,end,40);
  assert.match(tight.d,/^M620 200L470 280$/);
  assert.equal(tight.mark.match(/M/g).length,3,'three ticks across the line');
  assert.ok(tight.width>=2.5&&!tight.dash);
  assert.ok(loose.dash&&!loose.mark&&loose.d.match(/L/g).length>=20);
  const ys=[...loose.d.matchAll(/L[\d.-]+ ([\d.-]+)/g)].map(m=>+m[1]);
  assert.ok(Math.max(...ys)>(tip[1]+end[1])/2+30,'a slack line hangs well below the straight one');
  assert.ok(!plain.dash&&!plain.mark&&plain.width<2&&/Q/.test(plain.d));
  for(const k of ['tight','loose'])assert.ok(signs[k][0]&&signs[k][1]&&signs[k][0]!==signs[k][1]);
});

test('L2.3 本竿距離與可釣魚種同列，兩種語言都是全名',()=>{
  const school=lakeFish(night),zh=(a)=>a,en=(a,b)=>b;
  const near=castRow(school,1,true,zh),far=castRow(school,14.7,true,zh);
  assert.equal(near.ids,'pearl');
  assert.equal(far.ids,'pearl veil star gold');
  assert.equal(near.row,'星降湖　／　本竿 1.0 m　▸　珠鱗鯽');
  assert.equal(near.far,'再遠才有　金花鱸 5 m · 紗鯉 8 m · 星斑鱒 12 m');
  assert.equal(far.row,'星降湖　／　本竿 14.7 m　▸　珠鱗鯽 · 紗鯉 · 星斑鱒 · 金花鱸');
  assert.equal(far.far,'此刻湖裡的魚都到得了');
  assert.equal(castRow(school,14.7,true,en).row,'STARFALL LAKE　／　This cast 14.7 m　▸　Pearl dace · Veil carp · Star trout · Golden perch');
  assert.equal(castRow(school,6,false,en).row,'STARFALL LAKE　／　Aim 6.0 m　▸　Pearl dace · Golden perch');
  assert.equal(castRow(school,6,false,en).far,'Farther out　Veil carp 8 m · Star trout 12 m');
  // The boundary is S24's own: at the minimum distance the fish is in.
  assert.equal(castRow(school,12,true,zh).ids,lakeFish(night,12).map(f=>f.id).join(' '));
  assert.equal(castRow(school,11.99,true,zh).ids,lakeFish(night,11.99).map(f=>f.id).join(' '));
});

test('L2.3 收線時名單與本竿距離不變',async()=>{
  const {open}=pier(),box=open();
  await castOut(box);
  const row=ui(box).row[0],school=box.dataset.school,thrown=+box.dataset.distance;
  assert.equal(school,'pearl veil star gold');
  assert.ok(row.includes('本竿 '+thrown.toFixed(1)+' m'));
  await hook(box);
  await run(1.2);
  assert.ok(+box.dataset.distance<thrown-2,'the line has come in');
  assert.equal(ui(box).row[0],row);
  assert.equal(box.dataset.school,school);
  assert.equal(+box.dataset.cast,thrown);
  assert.match(ui(box).status,/^線長 [\d.]+ m　張力 \d+%$/);
  box.oncancel({preventDefault(){}});await run(.1);
});

test('L2.4 斷線、脫鉤、搶提、錯過揚竿各有一句雙語建議，不給獎勵、不延遲再拋',async()=>{
  for(const reason of ['snap','slack','spooked','missed']){
    const [zh,en]=counsel[reason];
    assert.ok(zh.startsWith('下次：')&&en.startsWith('Next cast:'),reason);
    assert.ok(signs[reason][0]&&signs[reason][1]);
  }
  assert.equal(new Set(Object.values(counsel).map(x=>x[0])).size,Object.keys(counsel).length);
  const {open,real,calls,exits}=pier(),box=open();
  const lose={
    async snap(){await hook(box)},                               // keep holding through the dash
    async slack(){await hook(box);key(box,'keyup')},              // never reel
    async spooked(){
      for(let i=1;i<=3;i++){
        await run(.3);key(box,'keydown');key(box,'keyup');await run(.05);
        if(i<3)assert.equal(ui(box).title,'提早了（'+i+'/3），等浮標整顆沉下');
      }
    },
    async missed(){}                                              // never strike
  };
  for(const [reason,how] of Object.entries(lose)){
    await castOut(box);
    await how();
    await run(60,()=>box.dataset.result!==reason&&box.dataset.phase!=='done');
    assert.equal(box.dataset.result,reason);
    const shown=ui(box);
    assert.equal(shown.status,counsel[reason][0],'the advice is on the panel');
    assert.equal(shown.tag.textContent,signs[reason][0],'and the reason is beside the line');
    assert.equal(shown.tag.hidden,false);
    assert.equal(box.dataset.credit,'none');
    assert.equal(shown.retry.disabled,false,'the next cast is not held back');
    assert.equal(await real.balance(),0);
    key(box,'keyup');
    shown.retry.click();await run(.1);
    assert.equal(box.dataset.phase,'ready');
    assert.equal(ui(box).status.includes('下次'),false,'advice is shown once, not carried into the next cast');
  }
  assert.equal(calls.land,0);
  assert.equal(calls.cancel,calls.issue,'every lost cast gave its ticket back');
  box.oncancel({preventDefault(){}});await run(.1);
  assert.equal(exits.length,1);
});

test('L2.5 按住收線時切頁：放線、清掉按住，重複鍵不續收',async()=>{
  const {open}=pier(),box=open();
  await castOut(box);await hook(box);await run(.6);
  assert.equal(box.dataset.held,'Space');
  const before=+box.dataset.tension;
  page.dispatchEvent(new Event('visibilitychange'));
  await run(.6);
  assert.equal(box.dataset.held,'');
  assert.ok(+box.dataset.tension<before-.2,'the line was let go');
  key(box,'keydown',true);await run(.4);                          // the key is physically still down
  assert.equal(box.dataset.held,'');
  assert.match(ui(box).title,/放開後再按住/);
  key(box,'keyup');key(box,'keydown');await run(.3);
  assert.equal(box.dataset.held,'Space');
  assert.doesNotMatch(ui(box).title,/放開後再按住/);
  key(box,'keyup');box.oncancel({preventDefault(){}});await run(.1);
});

test('L2.5 按住時 Esc 與立刻重入：同一次按鍵的重複與放開不外流，新的一竿不被蓄力',async()=>{
  const {open,exits,real,calls}=pier(),box=open();
  await castOut(box);await hook(box);await run(.5);
  box.oncancel({preventDefault(){}});
  await settleTasks();
  assert.deepEqual([exits.length,box.gone,box.open,hud.hidden],[1,true,false,false]);
  assert.equal(page.activeElement,world,'focus is handed back to the world');
  assert.equal(calls.cancel,1,'the unused ticket is cancelled');
  const send=(type,repeat)=>{
    const e=new Event(type,{cancelable:true});
    window.dispatchEvent(Object.assign(e,{code:'Space',repeat}));
    return e.defaultPrevented;
  };
  const next=open();                                              // straight back in, key still down
  assert.equal(send('keydown',true),true,'the repeat is kept from the street');
  key(next,'keydown',true);await run(.3);
  assert.equal(next.dataset.phase,'ready','a held key does not charge the new cast');
  assert.equal(send('keyup',false),true,'so is its release');
  assert.equal(send('keydown',false),false,'the next real press is untouched');
  assert.equal(send('keyup',false),false);
  key(next,'keydown');await run(.2);
  assert.equal(next.dataset.phase,'cast');
  key(next,'keyup');next.oncancel({preventDefault(){}});await run(.1);
  assert.equal(exits.length,2);
  assert.equal(await real.balance(),0);
  // Leaving without a key down installs nothing.
  const calm=open();calm.oncancel({preventDefault(){}});await settleTasks();
  assert.equal(send('keydown',true),false);
});

test('L2.5 輔助存入期間焦點留在釣台，完成時尊重已移到收竿或遊戲的焦點',async()=>{
  for(const action of ['stay','quit','leave','reject']){
    const fault={slow:true,reject:action==='reject'},{open}=pier(54,fault),box=open();
    const [retry,quit]=box.querySelectorAll('button');
    retry.focus();retry.click();await run(.1);
    assert.equal(retry.disabled,true);
    assert.equal(page.activeElement,box,'move focus inside the modal before disabling Assist');
    if(action==='quit')quit.focus();
    if(action==='leave'){
      box.oncancel({preventDefault(){}});box.onclose();await settleTasks();
    }
    fault.release();await run(.1);
    assert.equal(page.activeElement,action==='leave'?world:action==='quit'?quit:retry);
    if(action!=='leave')box.oncancel({preventDefault(){}});
    await settleTasks();
    assert.equal(page.activeElement,world);
  }
});

test('L2.6 輔助、重試與連按交錯：每次上岸只入簍一次',async()=>{
  const {open,real,calls,exits}=pier(),box=open();
  for(let round=1;round<=4;round++){
    // Odd rounds assist a line already in the water, even rounds assist before casting.
    if(round%2){await castOut(box,.1);key(box,'keydown');key(box,'keyup')}
    const {retry}=ui(box);
    retry.click();retry.click();retry.click();
    for(let i=0;i<4;i++){key(box,'keydown');key(box,'keyup')}
    assert.equal(box.dataset.credit,'pending');
    assert.equal(retry.disabled,true);
    await run(.2);
    assert.equal(box.dataset.credit,'assist');
    assert.equal(ui(box).status,'✓ 輔助完成，已入簍　熟練度 '+round);
    assert.deepEqual([calls.land,calls.issue,await real.balance()],[round,round,round]);
    retry.click();await run(.1);
    assert.equal(box.dataset.phase,'ready');
    assert.equal(box.dataset.credit,'');
  }
  box.oncancel({preventDefault(){}});await run(.1);
  assert.deepEqual([calls.land,calls.cancel,await real.balance(),exits.length],[4,0,4,1]);
});

test('L2.6 結算未完成時說明並等存好才收竿，連按 Esc 可直接離開',async()=>{
  const fault={slow:true},{open,real,exits}=pier(54,fault),box=open();
  await castOut(box,.1);
  ui(box).retry.click();await run(.2);
  assert.equal(box.dataset.credit,'pending');
  assert.equal(ui(box).retry.disabled,true);
  ui(box).retry.click();                                          // a disabled button, but also guarded in code
  box.oncancel({preventDefault(){}});await run(.2);
  assert.equal(exits.length,0,'still on screen while the catch is being written');
  assert.match(ui(box).status,/結算未完成，存好後自動收竿/);
  fault.release();await run(.2);
  assert.deepEqual([exits.length,box.gone,await real.balance()],[1,true,1]);

  const again=open();
  await castOut(again,.1);
  ui(again).retry.click();await run(.2);
  again.oncancel({preventDefault(){}});again.onclose();           // Chromium closes on the second Esc without a cancel event
  await settleTasks();
  assert.equal(exits.length,2);
  fault.release();await run(.2);
  assert.equal(await real.balance(),2,'the write still completes exactly once');
});

test('L2.6 存入失敗、票券作廢都不顯示成功；餘額讀不到不算失敗',async()=>{
  for(const [fault,credit,mark,returned] of [[{reject:true},'failed','魚簍無法儲存',1],[{spent:true},'void','已結算或失效',0]]){
    const {open,real,calls}=pier(54,fault),box=open();
    await castOut(box,.1);
    ui(box).retry.click();await run(.2);
    const shown=ui(box);
    assert.equal(box.dataset.credit,credit);
    assert.ok(shown.title.startsWith('未入簍　珠鱗鯽'),shown.title);
    assert.ok(shown.status.startsWith('✕')&&shown.status.includes(mark));
    assert.doesNotMatch(shown.status+shown.title,/✓|收進魚簍|輔助完成/);
    assert.equal(shown.retry.disabled,false);
    assert.deepEqual([calls.land,await real.balance()],[1,0]);
    box.oncancel({preventDefault(){}});await run(.1);
    assert.equal(calls.cancel,returned,'a ticket whose catch could not be written is handed back');
  }
  const {open,real}=pier(54,{blind:true}),box=open();
  await castOut(box,.1);
  ui(box).retry.click();await run(.2);
  assert.equal(box.dataset.credit,'assist');
  assert.equal(ui(box).status,'✓ 輔助完成，已入簍　熟練度 —');
  assert.equal(await real.balance(),1);
  box.oncancel({preventDefault(){}});await run(.1);
  // Once the catch is written, a slow total does not keep the player at the pier.
  const slow=pier(54,{stall:true}),rod=slow.open();
  await castOut(rod,.1);
  ui(rod).retry.click();await run(.2);
  assert.deepEqual([rod.dataset.credit,ui(rod).status,ui(rod).retry.disabled],['assist','✓ 輔助完成，已入簍',false]);
  rod.oncancel({preventDefault(){}});
  assert.equal(slow.exits.length,1);
  assert.equal(await slow.real.balance(),1);
});

test('I2 回報後修正：釣台的 Tab 與 Shift+Tab 在兩顆按鈕間循環，不離開視窗，空白鍵照舊蓄力',async()=>{
  const {open}=pier(),box=open(),[retry,quit]=box.querySelectorAll('button');
  // Returns whether the pier kept the key from the browser, and where the focus is afterwards.
  const tab=(from,shiftKey=false,type='keydown')=>{
    let kept=false;
    page.activeElement=from;
    box['on'+type]({type,key:'Tab',code:'Tab',shiftKey,repeat:false,stopPropagation(){},preventDefault(){kept=true}});
    const at=page.activeElement;
    return [kept,at===retry?'retry':at===quit?'quit':'elsewhere'];
  };
  await run(.1);
  assert.deepEqual(tab(quit),[true,'retry'],'Tab on the last button wraps to the first');
  assert.deepEqual(tab(retry,true),[true,'quit'],'Shift+Tab on the first wraps to the last');
  assert.deepEqual(tab(retry),[false,'retry'],'between the two the browser moves the focus itself');
  assert.deepEqual(tab(quit,true),[false,'quit']);
  assert.deepEqual(tab(box),[true,'retry'],'from the dialog itself');
  assert.deepEqual(tab(box,true),[true,'quit']);
  assert.deepEqual(tab(quit,false,'keyup'),[false,'quit'],'only the key going down moves the focus');
  retry.disabled=true;
  assert.deepEqual(tab(quit),[true,'quit'],'a disabled button is not a stop');
  assert.deepEqual(tab(quit,true),[true,'quit']);
  retry.disabled=false;
  assert.equal(box.dataset.phase,'ready');
  await castOut(box);                                              // Space still charges and casts
  box.oncancel({preventDefault(){}});await run(.1);
});
