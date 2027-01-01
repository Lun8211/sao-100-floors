// ai_assisted: true · human_reviewed: true · MIT
// Q4 atlas errands. errand-notes.js is read as plain data. atlas.js is run with
// the same Three.js file as the browser and with test doubles for the dialog only.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {register} from 'node:module';
import {readFileSync} from 'node:fs';

const three=new URL('../../../docs/demos/floor-041/three.module.min.js',import.meta.url);
// A second, English copy of the page modules is loaded with a ?en suffix.
register('data:text/javascript,'+encodeURIComponent(`
  export async function resolve(name,ctx,next){
    if(name==='three')return {url:${JSON.stringify(three.href)},shortCircuit:true};
    if(ctx.parentURL?.endsWith('?en')&&name.startsWith('.')&&!name.includes('/shared/'))return next(name+'?en',ctx);
    return next(name,ctx);
  }
`));
const demo='../../../docs/demos/floor-054/';
const source=name=>readFileSync(new URL(demo+name,import.meta.url),'utf8');
const {errandNotes,errandSpots,SPOTS,KINDS}=await import(demo+'errand-notes.js');
globalThis.location=new URL('http://localhost/');
const zh=await import(demo+'atlas.js');
globalThis.location=new URL('http://localhost/?lang=en');
const en=await import(demo+'atlas.js?en');

const FLAGS=['brief','raid','teach','sample','cleared','receipt','short','long','shared','split','lining','pocket','folded','sheet','sketch','glint','moons'];
const cjk=/[\u3000-\u303f\u4e00-\u9fff\uff00-\uffef]/;
// A journal that can only be read. Any write, or a call to record, fails the test.
function journal(flags=[],world={}){
  const asked=new Set();
  const frozen=Object.freeze(structuredClone(world));
  const has=k=>{assert.ok(FLAGS.includes(k),'unknown flag '+k);asked.add(k);return flags.includes(k)};
  const base={has,world:frozen,col:1234,
    get briefed(){return flags.some(k=>['brief','raid','teach','sample','cleared'].includes(k))},
    get complete(){return flags.includes('cleared')},
    get coatComplete(){return flags.includes('shared')||flags.includes('split')},
    practice:true,record(){assert.fail('the atlas must not record')}};
  const guard=new Proxy(base,{
    set(){assert.fail('write to the journal')},defineProperty(){assert.fail('define on the journal')},
    deleteProperty(){assert.fail('delete from the journal')}});
  return {guard,asked};
}
const notes=(flags,world,scene)=>errandNotes(journal(flags,world).guard,scene);
const errand=(n,id)=>n.errands.find(e=>e.id===id);
const print=(n,i=0)=>n.lines.map(l=>l.label[i]+'|'+l.text[i]).join('\n');
const dance={invitation:true,firstDance:'rain'};

test('Q4.1 errand-notes.js 是唯讀資料：無匯入、無存檔、無網路，各語言成對',()=>{
  const text=source('errand-notes.js');
  assert.doesNotMatch(text,/\bimport\b|\brecord\s*\(|localStorage|sessionStorage|indexedDB|fetch\s*\(|document\.|window\./);
  assert.match(text,/ai_assisted: true · human_reviewed: true/);
  for(const [id,s] of Object.entries(SPOTS)){
    assert.ok(Object.isFrozen(s)&&KINDS[s.kind],id);
    assert.ok(cjk.test(s.name[0])&&s.name[1]&&!cjk.test(s.name[1]),id+' name pair');
    assert.ok(s.at[0]>=8&&s.at[0]<=362&&s.at[1]>=10&&s.at[1]<=212,id+' inside the 370×222 map');
  }
  for(const pair of Object.values(KINDS))assert.ok(cjk.test(pair[0])&&!cjk.test(pair[1]));
});

// Every reachable combination of the four errands, with and without the outdoor scene.
function* everyState(){
  const coats=[[],['receipt'],['receipt','short'],['receipt','long'],['receipt','short','long'],['receipt','short','long','shared'],['receipt','short','long','split']];
  const gloves=[[],['lining'],['lining','pocket']];
  const sheets=[[[],{}],[[],{laundry:true}],[['folded'],{laundry:true}],[['folded','sheet'],{laundry:true}]];
  const moonses=[[[],{}],[['brief'],dance],[['brief','sketch'],dance],[['brief','sketch','glint'],dance],[['brief','sketch','glint','moons'],dance]];
  for(const c of coats)for(const g of gloves)for(const [s,sw] of sheets)for(const [m,mw] of moonses)
    for(const main of [[],['raid','sample'],['raid','sample','cleared']])for(const snagged of [undefined,false,true])
      yield {flags:[...new Set([...c,...g,...s,...m,...main])],world:{...sw,...mw},scene:{snagged,lake:main.length>0}};
}

test('Q4.1 Q4.6 全部進度組合：每件支線恰好出現一次，中英文齊全，只讀既有旗標',()=>{
  let count=0;
  for(const {flags,world,scene} of everyState()){
    const j=journal(flags,world),n=errandNotes(j.guard,scene);
    count++;
    const ids=n.errands.map(e=>e.id);
    assert.deepEqual(ids,world.firstDance?['coat','glove','sheet','moons']:['coat','glove','sheet'],flags.join());
    for(const id of ids)assert.ok(n.lines.some(l=>l.ids.includes(id)),id+' has a line · '+flags.join());
    // Groups stay in order and a finished errand is never listed as pending.
    const order=n.lines.map(l=>['active','fresh','revisit'].indexOf(l.group));
    assert.deepEqual(order,[...order].sort(),flags.join());
    for(const e of n.errands){
      const done={coat:flags.includes('shared')||flags.includes('split'),glove:flags.includes('pocket'),sheet:flags.includes('sheet'),moons:flags.includes('moons')}[e.id];
      assert.equal(e.group==='revisit',done,e.id+' '+e.stage+' · '+flags.join());
      for(const s of e.stops)for(const id of s.spots)assert.ok(SPOTS[id],id);
      const pins=errandSpots(e);
      assert.ok(pins.length>=1&&pins.length<=4);
      // Two markers of one errand never sit on top of each other.
      for(const a of pins)for(const b of pins)if(a.n<b.n)assert.ok(Math.hypot(a.at[0]-b.at[0],a.at[1]-b.at[1])>=15,a.id+' '+b.id);
    }
    for(const l of n.lines){
      assert.ok(cjk.test(l.label[0])&&cjk.test(l.text[0]),'中文 '+l.text[0]);
      assert.ok(l.label[1]&&l.text[1]&&!cjk.test(l.label[1])&&!cjk.test(l.text[1]),'English '+l.text[1]);
    }
    assert.equal(n.lines.some(l=>l.ids[0]==='lake'),!!scene.lake);
  }
  assert.equal(count,7*3*4*5*3*3);
});

test('Q4.2 床單：護網只在當前場景看得到時才說，其餘用保守提示，四步各指一處',()=>{
  const seen=s=>errand(notes([],{},s),'sheet');
  assert.equal(seen({snagged:true}).stage,'net');
  assert.match(seen({snagged:true}).text[0],/護網.*取回/);
  assert.deepEqual(seen({snagged:true}).stops[0].spots,['net']);
  assert.equal(seen({snagged:true}).group,'active');
  assert.equal(seen({snagged:false}).stage,'bench');
  assert.doesNotMatch(seen({snagged:false}).text[0],/護網/);
  // Indoors, at the lake, or after a reload there is no scene state to quote.
  for(const s of [{},{snagged:undefined},{snagged:null}]){
    assert.equal(seen(s).stage,'bench-unseen');
    assert.match(seen(s).text[0],/到場再確認/);
    assert.doesNotMatch(seen(s).text[0],/護網/);
    assert.doesNotMatch(seen(s).text[1],/\bnet\b/i);
  }
  // Carrying: the street side of the inn. A stale net flag from the scene is ignored.
  const carry=errand(notes([],{laundry:true},{snagged:true}),'sheet');
  assert.equal(carry.stage,'window');
  assert.match(carry.text[0],/店外的南窗下.*月牙床牌.*不必進門/);
  assert.equal(SPOTS[carry.stops[0].spots[0]].kind,'front');
  const latch=errand(notes(['folded'],{laundry:true}),'sheet');
  assert.equal(latch.stage,'latch');
  assert.match(latch.text[0],/木栓.*桂花攤的禾沫/);
  assert.equal(latch.stops[0].who,'hemo');
  const done=errand(notes(['folded','sheet'],{laundry:true}),'sheet');
  assert.equal(done.stage,'listen');
  assert.equal(SPOTS[done.stops[0].spots[0]].kind,'indoor');
  assert.match(done.text[0],/進餘溫旅店.*南窗/);
  // Nothing about the reply or listening inside before the latch is back.
  for(const e of [seen({}),seen({snagged:true}),carry,latch])
    assert.doesNotMatch(e.text.join(' '),/碗|收工|再聽|listen|bowl|off work/i,e.stage);
  // After the two capes Hemo no longer stands at the stall.
  const moved=errand(notes(['receipt','short','long','split','folded'],{laundry:true}),'sheet');
  assert.match(moved.text[0],/花冠鋪門外的禾沫/);
  assert.deepEqual(moved.stops[0].spots,['pair']);
});

test('Q4.3 長衣：兩處並列可先到掛燈亭，試完一處只留另一處，兩處完成才交票',()=>{
  const c=flags=>errand(notes(flags),'coat');
  assert.equal(c([]).group,'fresh');
  assert.match(c([]).text[0],/花冠鋪找朔姨/);
  const both=c(['receipt']);
  assert.match(both.text[0],/桂花攤找禾沫（早班）、掛燈亭找柏岑（午後），先去哪邊都行/);
  assert.deepEqual(both.stops.map(s=>s.who),['hemo','baicen']);
  assert.doesNotMatch(both.text[0],/交票/);
  const afterHemo=c(['receipt','short']);
  assert.deepEqual(afterHemo.stops.map(s=>s.who),['baicen']);
  assert.match(afterHemo.text[0],/剩掛燈亭的柏岑/);
  assert.doesNotMatch(afterHemo.text[0],/交票/);
  const afterBaicen=c(['receipt','long']);
  assert.deepEqual(afterBaicen.stops.map(s=>s.who),['hemo']);
  assert.match(afterBaicen.text[0],/剩桂花攤的禾沫/);
  assert.doesNotMatch(afterBaicen.text[0],/交票/);
  assert.match(c(['receipt','short','long']).text[0],/回花冠鋪找朔姨交票/);
  // No price or path before the choice is made.
  for(const flags of [[],['receipt'],['receipt','short'],['receipt','long'],['receipt','short','long']])
    assert.doesNotMatch(c(flags).text.join(' '),/2,100|2,400|守燈小徑|輪穿|短披肩|path|cape/i,flags.join());
});

test('Q4.3 兩種結局不誤導房價與小徑',()=>{
  const fitted=['receipt','short','long'];
  const shared=errand(notes([...fitted,'shared']),'coat');
  assert.match(shared.text[0],/輪穿.*守燈小徑要等花冠門打開.*2,400 Col/);
  assert.doesNotMatch(shared.text[0],/2,100|可通塔口/);
  const open=errand(notes([...fitted,'shared','raid','sample']),'coat');
  assert.match(open.text[0],/守燈小徑在北門西側，可通塔口.*2,400 Col/);
  assert.ok(open.stops.some(s=>s.spots.includes('path')));
  const split=errand(notes([...fitted,'split','raid','sample']),'coat');
  assert.match(split.text[0],/短披肩.*2,100 Col.*守燈小徑不開/);
  assert.doesNotMatch(split.text[0],/2,400|可通塔口/);
  assert.ok(!split.stops.some(s=>s.spots.includes('path')));
  assert.match(split.text[1],/2,100 Col/);
  assert.match(shared.text[1],/2,400 Col/);
});

test('Q4.3 同一人物的兩件事排在同一行：禾沫的試袖與木栓，朔姨的樣片與長衣',()=>{
  const hemo=notes(['receipt','folded'],{laundry:true});
  assert.deepEqual(hemo.lines[0].ids,['coat','sheet']);
  assert.match(hemo.lines[0].text[0],/桂花攤找禾沫，兩件一起辦：早班試袖、交還木栓，先後隨意/);
  assert.match(hemo.lines[0].text[1],/Hemo \(the flower stall\), two errands in one visit: fit the cuff \(morning\), return the latch/);
  // Baicen stays available first.
  assert.deepEqual(hemo.lines[1].ids,['coat']);
  assert.match(hemo.lines[1].text[0],/也可以先到掛燈亭找柏岑：午後試袖/);
  assert.equal(hemo.lines.filter(l=>l.ids.includes('sheet')).length,1);
  // Once one of the two is done the pair separates again.
  assert.ok(notes(['receipt','short','folded'],{laundry:true}).lines.every(l=>l.ids.length===1));
  assert.ok(notes(['receipt','folded','sheet'],{laundry:true}).lines.every(l=>l.ids.length===1));
  const afterBaicen=notes(['receipt','long','folded'],{laundry:true});
  assert.deepEqual(afterBaicen.lines[0].ids,['coat','sheet']);
  assert.equal(afterBaicen.lines.filter(l=>l.ids.includes('coat')).length,1);

  const offer=notes(['lining']);
  assert.deepEqual(offer.lines[0].ids,['coat','glove']);
  assert.match(offer.lines[0].text[0],/找朔姨，兩件一起辦：談長衣、交口袋樣片/);
  const tickets=notes(['lining','receipt','short','long']);
  assert.deepEqual(tickets.lines[0].ids,['coat','glove']);
  assert.match(tickets.lines[0].text[0],/找朔姨，兩件一起辦：交票、交口袋樣片/);
  // While the fittings are open Shuo only takes the sample, as in story.js.
  assert.ok(notes(['lining','receipt']).lines.every(l=>l.ids.length===1));
  assert.ok(notes(['lining','receipt','short']).lines.every(l=>l.ids.length===1));
  assert.ok(notes(['lining','pocket','receipt','short','long']).lines.every(l=>l.ids.length===1));
});

test('Q4.4 口袋：木釘、交樣片、櫃檯三步，拿到樣片不算交件',()=>{
  const g=flags=>errand(notes(flags),'glove');
  assert.equal(g([]).stage,'pegs');
  assert.match(g([]).text[0],/木釘架試戴手套/);
  assert.doesNotMatch(g([]).text.join(' '),/樣片|櫃檯|高架|sample|tall rack|counter/i);
  assert.equal(SPOTS[g([]).stops[0].spots[0]].kind,'wild');
  const held=g(['lining']);
  assert.equal(held.group,'active');
  assert.match(held.text[0],/樣片在手，還沒交。拿給朔姨/);
  assert.doesNotMatch(held.text.join(' '),/高架|布兜|tall rack/i);
  const done=g(['lining','pocket']);
  assert.equal(done.group,'revisit');
  assert.match(done.text[0],/櫃檯旁高架/);
  assert.doesNotMatch(done.text.join(' '),/交給|拿給|Col|deliver|reward/i);
});

test('Q4.4 雙月：首舞前不出現，依取票、倒影、回頭、腳印的順序，未見反光不給答案',()=>{
  for(const flags of [[],['brief'],['brief','sketch','glint','moons']]){
    const n=notes(flags,{invitation:true});
    assert.equal(errand(n,'moons'),undefined);
    assert.doesNotMatch(print(n)+print(n,1),/雙月|月亮|腳印|釣台|Moons|prints|pier/i);
  }
  const m=flags=>errand(notes(flags,dance),'moons');
  assert.equal(m(['brief']).stage,'ticket');
  assert.match(m(['brief']).text[0],/編花檯上的半張取票/);
  assert.equal(m(['brief','sketch']).stage,'sketch');
  assert.match(m(['brief','sketch']).text[0],/星降湖釣台.*沿著倒影望去/);
  assert.equal(m(['brief','sketch','glint']).stage,'glint');
  assert.match(m(['brief','sketch','glint']).text[0],/釣台，按 C 往身後看/);
  assert.equal(m(['brief','sketch','glint','moons']).stage,'prints');
  assert.match(m(['brief','sketch','glint','moons']).text[0],/小腳印.*編花檯.*朔姨/);
  // The look-back key waits for the glint, and the answer waits for the last step.
  for(const flags of [['brief'],['brief','sketch']])
    assert.doesNotMatch(m(flags).text.join(' '),/按 C|身後|press C|behind/i,flags.join());
  for(const flags of [['brief'],['brief','sketch'],['brief','sketch','glint']])
    assert.doesNotMatch(m(flags).text.join(' '),/腳印|舞廳|兩輪|碎|prints|ballroom|two moons/i,flags.join());
});

// --- atlas.js with a stand-in dialog -------------------------------------------
function page(){
  const dom={html:null,inserted:0,focused:null,answers:{children:[]}};
  globalThis.document={querySelector(s){
    if(s==='#text')return {insertAdjacentHTML(where,html){assert.equal(where,'beforebegin');dom.html=html;dom.inserted++}};
    if(s==='#answers')return dom.answers;
    assert.fail('unexpected selector '+s);
  }};
  const ui={say(title,text,choices,kicker){
    // hud.say removes the previous map before it writes the new card.
    dom.html=null;
    Object.assign(dom,{title,text,choices,kicker,lines:text.split('\n')});
    dom.answers.children=choices.map(([label,fn])=>({label,fn,focus(){dom.focused=label}}));
  }};
  dom.press=pattern=>{
    const row=dom.choices.find(([label])=>pattern.test(label));
    assert.ok(row,'no button '+pattern+' in '+dom.choices.map(([k])=>k));
    row[1]();
  };
  return {dom,ui};
}
const scene=(zone,z=10,linen)=>({zone,p:{x:0,z},explored:new Set(),site:{site:linen===undefined?{}:{linen:{snagged:linen}}}});
const quest=()=>({id:'rain',text:'北門缺一名前衛 · 找小雨'});

test('Q4.1 Q4.5 地圖第一行仍是主線，分組列出支線，標示只改閱讀狀態',()=>{
  const {dom,ui}=page(),g=scene('outside',10,false);
  const j=journal(['receipt','folded','lining'],{laundry:true});
  const objective=quest(),snapshot=structuredClone({objective,p:g.p,zone:g.zone});
  let walked=0;
  zh.routeMap(g,j.guard,ui,objective,()=>walked++);
  assert.equal(dom.lines[0],'北門缺一名前衛 · 找小雨');
  assert.equal(dom.lines[1],'— 進行中 —');
  assert.match(dom.lines[2],/^長衣＋床單　桂花攤找禾沫，兩件一起辦/);
  assert.match(dom.lines[3],/^長衣　也可以先到掛燈亭找柏岑/);
  assert.match(dom.lines[4],/^手套　樣片在手/);
  assert.equal(dom.lines.length,5);
  assert.deepEqual(dom.choices.map(([k])=>k),['收起地圖　M','步行全境・4.7 km','標示　長衣','標示　手套','標示　床單']);
  assert.equal(dom.choices[0][1],undefined);
  assert.equal(dom.inserted,1);
  // The desktop layout rule lives inside the map node, so it leaves with the map.
  assert.match(dom.html,/^<div id="atlas"><style>@media[^<]*<\/style><svg /);
  assert.match(dom.html,/<\/svg><\/div>$/);
  assert.doesNotMatch(source('atlas.js'),/\brecord\s*\(|localStorage|sessionStorage|indexedDB|fetch\s*\(|visit\s*\(/);
  assert.equal(dom.html.match(/<svg /g).length,1);
  assert.equal(dom.html.match(/fill="#ffc349"/g).length,1,'the main diamond');
  assert.doesNotMatch(dom.html,/class="errand"/);
  assert.doesNotMatch(dom.kicker,/支線/);
  const plain=dom.html;

  dom.press(/標示　床單/);
  assert.equal(dom.inserted,2);
  assert.equal(dom.html.match(/<svg /g).length,1);
  assert.equal(dom.html.match(/class="errand"/g).length,1);
  assert.match(dom.html,/data-kind="street"[^>]*><title>主街 · 桂花攤<\/title><circle/);
  assert.equal(dom.html.replace(/<g class="errand".*?<\/g>/g,''),plain,'nodes, routes and the diamond are untouched');
  assert.equal(dom.lines[0],'北門缺一名前衛 · 找小雨');
  assert.match(dom.lines[2],/^▶ 長衣＋床單/);
  assert.equal(dom.lines[3],'　① 主街 · 桂花攤');
  assert.match(dom.lines[4],/^長衣　也可以先到/);
  assert.match(dom.kicker,/① 支線$/);
  assert.deepEqual(dom.choices.map(([k])=>k).slice(2),['標示　長衣','標示　手套','取消標示　床單']);
  assert.equal(dom.focused,'取消標示　床單','focus stays on the toggled errand');

  // Another errand replaces the mark. Two places, numbered, after its last line.
  dom.press(/標示　長衣/);
  assert.equal(dom.html.match(/class="errand"/g).length,2);
  assert.match(dom.lines[2],/^▶ 長衣＋床單/);
  assert.match(dom.lines[3],/^▶ 長衣　也可以先到/);
  assert.equal(dom.lines[4],'　① 主街 · 桂花攤　② 主街 · 北門內的掛燈亭');
  assert.equal(dom.focused,'取消標示　長衣');
  dom.press(/標示　手套/);
  assert.match(dom.html,/data-kind="front"[^>]*><title>店外 · 花冠鋪門外<\/title><circle/);
  assert.match(dom.html,/data-kind="indoor"[^>]*><title>室內 · 花冠鋪櫃檯<\/title><rect/);
  dom.press(/取消標示　手套/);
  assert.equal(dom.html,plain);
  assert.equal(dom.lines.length,5);
  assert.equal(dom.focused,'標示　手套');
  // The walk entrance is the caller's own function, and nothing was travelled or written.
  assert.equal(walked,0);
  dom.press(/步行全境/);
  assert.equal(walked,1);
  assert.deepEqual({objective,p:g.p,zone:g.zone},snapshot);
  assert.equal(g.explored.size,0);
  assert.ok([...j.asked].every(k=>FLAGS.includes(k)));
});

test('Q4.5 標示野外不會點亮未到訪的區域，室內、店外、野外各有形狀',()=>{
  const {dom,ui}=page(),g=scene('outside',10,false);
  zh.routeMap(g,journal([],{}).guard,ui,quest(),null);
  const dim=/<circle r="4" stroke="#e7ca90" fill="#192f45"\/><text x="-13" y="4" text-anchor="end" fill="#cee1e7">雲崖花徑/;
  assert.match(dom.html,dim);
  assert.deepEqual(dom.lines,['北門缺一名前衛 · 找小雨','— 還沒開始 —','長衣　在花冠鋪找朔姨，店裡或門外都能談',
    '手套　出北門靠右，野外東側湖畔花庭的木釘架試戴手套','床單　出北門後靠左，西側石凳邊拆下雙摺床單']);
  // No walk on this map: the entrance is absent, the marks remain.
  assert.deepEqual(dom.choices.map(([k])=>k),['收起地圖　M','標示　長衣','標示　手套','標示　床單']);
  dom.press(/標示　床單/);
  assert.match(dom.html,dim);
  assert.match(dom.html,/data-kind="wild"[^>]*><title>野外 · 北門外西側石凳<\/title><path d="M0 -10 9\.5 6\.5H-9\.5Z"/);
  assert.equal(dom.lines.at(-1),'　① 野外 · 北門外西側石凳');
  assert.equal(g.explored.size,0);
  dom.press(/取消標示/);
});

test('Q4.2 地圖只在室外場景讀掛網狀態，進屋或換景後不沿用',()=>{
  const sheetLine=d=>d.lines.find(l=>l.includes('床單　'));
  const a=page();
  zh.routeMap(scene('outside',-30,true),journal().guard,a.ui,quest(),null);
  assert.match(sheetLine(a.dom),/床單掛在護網上/);
  assert.equal(a.dom.lines[1],'— 進行中 —');
  // Indoors a stale object on g.site would still be ignored.
  const b=page();
  zh.routeMap(scene('inn',0,true),journal().guard,b.ui,{id:'street',text:'由南門回到街上'},null);
  assert.match(sheetLine(b.dom),/到場再確認/);
  assert.doesNotMatch(b.dom.text,/護網/);
  const c=page();
  zh.routeMap(scene('outside',10,undefined),journal().guard,c.ui,quest(),null);
  assert.match(sheetLine(c.dom),/到場再確認/);
  const d=page();
  zh.routeMap(scene('outside',10,false),journal().guard,d.ui,quest(),null);
  assert.match(sheetLine(d.dom),/石凳邊拆下雙摺床單/);
});

test('Q4.6 全完成、舊存檔與英文介面',()=>{
  const all=['brief','raid','sample','cleared','receipt','short','long','split','lining','pocket','folded','sheet','sketch','glint','moons'];
  const world={laundry:true,lift:true,brake:true,visits:['lake'],...dance};
  const a=page();
  zh.routeMap(scene('outside'),journal(all,world).guard,a.ui,{done:true,text:'第 055 層已解鎖'},()=>{});
  assert.equal(a.dom.lines[0],'第 055 層已解鎖');
  assert.equal(a.dom.lines[1],'— 可回訪 —');
  assert.deepEqual(a.dom.lines.slice(2).map(l=>l.split('　')[0]),['長衣','手套','床單','雙月','星降湖']);
  assert.doesNotMatch(a.dom.text,/進行中|還沒開始/);
  assert.equal(a.dom.choices.length,6);
  // An older cleared save without a briefing, visits or a dance.
  const b=page();
  zh.routeMap(scene('outside'),journal(['raid','sample','cleared'],{}).guard,b.ui,{done:true,text:'第 055 層已解鎖'},null);
  assert.deepEqual(b.dom.lines.slice(1).map(l=>l.split('　')[0]),['— 還沒開始 —','長衣','手套','床單']);
  assert.doesNotMatch(b.dom.text,/雙月/);

  const c=page();
  en.routeMap(scene('outside',10,false),journal(['receipt','folded','sketch'],{laundry:true,visits:['lake'],...dance}).guard,c.ui,
    {id:'rain',text:'Rehearse with Rain'},()=>{});
  assert.ok(!cjk.test(c.dom.text.replace(/[①②③④▶—　]/g,'')),c.dom.text);
  assert.deepEqual(c.dom.lines,['Rehearse with Rain','— IN PROGRESS —',
    'Coat + Sheet · Hemo (the flower stall), two errands in one visit: fit the cuff (morning), return the latch, in either order',
    'Coat · Or go first to Baicen (the lantern stand): fit the cuff (afternoon)',
    'Moons · At the Starfall Lake pier, lift the empty hook and look out over the water',
    '— NOT STARTED —','Glove · Right past the gate: try the gloves at the peg rack in the lakeside garden, east of the cliff path',
    '— REVISIT —','Lake · Whale watch / Cast a line']);
  assert.deepEqual(c.dom.choices.map(([k])=>k),['Close map  M','Walk the floor · 4.7 km','Mark Coat','Mark Glove','Mark Sheet','Mark Moons']);
  c.dom.press(/Mark Moons/);
  assert.match(c.dom.html,/data-kind="shore"[^>]*><title>Lakeshore · Starfall Lake pier<\/title><circle/);
  assert.ok(c.dom.lines.includes('　① Lakeshore · Starfall Lake pier'));
  assert.match(c.dom.kicker,/① ERRAND$/);
  assert.equal(c.dom.focused,'Unmark Moons');
  assert.ok(!cjk.test(c.dom.html.replace(/　/g,'')),'English map labels');
  c.dom.press(/Unmark Moons/);
});

test('Q4.5 標記不壓到節點與主線菱形',()=>{
  const nodes={boss:[183,22],tower:[183,58],field:[183,94],north:[183,130],town:[183,202],shop:[57,202],inn:[314,202],lake:[314,130],ball:[57,130]};
  for(const [id,{at:[x,y]}] of Object.entries(SPOTS))for(const [name,[u,v]] of Object.entries(nodes)){
    assert.ok(Math.hypot(x-u,y-v)>=16,id+' on node '+name);
    // Only these five nodes can carry the main objective in atlas.js.
    if(['boss','tower','field','north','town'].includes(name))assert.ok(Math.hypot(x-u-17,y-v)>=15,id+' on the diamond of '+name);
  }
});
