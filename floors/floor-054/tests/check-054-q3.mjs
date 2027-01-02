// MIT · ai_assisted: true · human_reviewed: true
// Q3 十七號長衣的交班盤。用記錄用繪圖函式跑 counter-tickets.js，不啟動瀏覽器。
// 旗標一律是測試注入。對白用真的 story.js 加假介面，帳本用真的 journey.js 練習檔。
// 這裡只驗可計算的條件。是否好認、是否遮擋，見 results/Q3 的前後圖。venues.js 的接線一行由整合者寫入。
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {register} from 'node:module';

const WIRE='    updates.push(counterTickets(group,mats,batch,{block,orb}).update);\n';
const three=new URL('../../../docs/demos/floor-041/three.module.min.js',import.meta.url);
register('data:text/javascript,'+encodeURIComponent(`
  export async function resolve(name,ctx,next){
    return name==='three'?{url:${JSON.stringify(three.href)},shortCircuit:true}:next(name,ctx);
  }
  // venues.js?bare：拿掉交班盤那一行接線，得到只有既有擺設的花冠鋪。盤身不取亂數，其餘頂點不變。
  export async function load(url,ctx,next){
    const r=await next(url,ctx);
    return url.endsWith('venues.js?bare')?{...r,source:String(r.source).replace(${JSON.stringify(WIRE)},'')}:r;
  }
`));
globalThis.location=new URL('http://localhost/?practice=1');
const T=await import('three');
const demo='../../../docs/demos/floor-054/';
const {counterTickets,handoverState,layout,tray,desk,back,pegs,STATES}=await import(demo+'counter-tickets.js');
const {story}=await import(demo+'story.js');
const {journey}=await import(demo+'journey.js');
const source=name=>readFileSync(new URL(demo+name,import.meta.url),'utf8');
const own=source('counter-tickets.js'), venues=source('venues.js');

const FLAGS=['receipt','short','long','shared','split'];
const SAVES={none:[],ticket:['receipt'],morning:['receipt','short'],afternoon:['receipt','long'],
  both:['receipt','short','long'],shared:['receipt','short','long','shared'],split:['receipt','short','long','split']};
const reader=flags=>{
  const set=new Set(flags);
  return key=>{assert.ok(FLAGS.includes(key),'reads unrelated flag '+key);return set.has(key)};
};

// 記錄用繪圖函式。把每件東西的八個角換回盤面座標 u（東）、h（垂直盤面）、v（朝門口）。
const tilt=new T.Matrix4().makeRotationX(-desk.tilt), origin=new T.Vector3(desk.x,desk.y,desk.z);
function recorder(){
  const items=[];let part='';
  function add(shape,k,c,x,y,z,w,h,d,r=[0,0,0]){
    assert.ok([c,x,y,z,w,h,d,...r].every(Number.isFinite),'non-finite in '+part);
    assert.ok(w>0&&h>0&&d>0,'empty '+shape+' in '+part);
    const half=shape==='orb'?[w,h,d]:[w/2,h/2,d/2];
    const turn=new T.Matrix4().makeRotationFromEuler(new T.Euler(...r));
    const world=new T.Box3(),local=new T.Box3();
    for(let i=0;i<8;i++){
      const p=new T.Vector3(i&1?half[0]:-half[0],i&2?half[1]:-half[1],i&4?half[2]:-half[2]).applyMatrix4(turn).add(new T.Vector3(x,y,z));
      world.expandByPoint(p);local.expandByPoint(p.clone().sub(origin).applyMatrix4(tilt));
    }
    items.push({shape,k,c,part,size:[w,h,d],spin:r[1],lean:r[0]-desk.tilt,world,local,tris:shape==='orb'?36:12});
  }
  return {items,tools:{part(name){part=name},block:(...a)=>add('block',...a),orb:(...a)=>add('orb',...a)}};
}
const drawn=state=>{const r=recorder();layout(r.tools,state);return r.items};
const span=(items,key='local')=>items.reduce((b,i)=>b.union(i[key]),new T.Box3());
const of=(items,name)=>items.filter(i=>i.part===name);
const group=i=>i.part.split(':')[0];
const strip=i=>({...i,world:i.world.min.toArray().concat(i.world.max.toArray()),local:null});
const base=recorder();tray(base.tools);

test('Q3.1 狀態表：七種進度各有一格，缺前置或雙結局回中性', ()=>{
  assert.deepEqual([...STATES].sort(),['neutral',...Object.keys(SAVES)].sort());
  for(const [state,flags] of Object.entries(SAVES))assert.equal(handoverState(reader(flags)),state);
  const seen={};
  for(let m=0;m<32;m++){
    const flags=FLAGS.filter((_,i)=>m>>i&1),has=k=>flags.includes(k);
    const [r,s,l,a,b]=FLAGS.map(has);
    const valid=!(a&&b)&&(r||!(s||l||a||b))&&(!(a||b)||s&&l);
    const state=handoverState(has);
    assert.equal(state==='neutral',!valid,flags.join('+'));
    (seen[state]??=[]).push(flags);
  }
  for(const state of Object.keys(SAVES))assert.equal(seen[state].length,1,state);
  assert.equal(seen.neutral.length,25);
  // 舊檔的值不一定是布林。樣片、通關與舞會進度都不在讀取範圍內。
  assert.equal(handoverState(k=>k==='receipt'?1:k==='long'?'yes':undefined),'afternoon');
});

test('Q3.1 兩種試袖順序在真的帳本上到同一格，交班盤不寫旗標也不動 Col', async t=>{
  const ends=[];
  for(const order of [['short','long'],['long','short']]){
    const journal=await journey();t.after(()=>journal.close());
    const mount=counterTickets(new T.Group(),{mat:new T.Material(),metal:new T.Material(),wood:new T.Material()},fakeBatch());
    const look=()=>{mount.update(0,journal.world,journal.has);return mount.state};
    const trail=[look()];
    for(const key of ['receipt',...order]){assert.equal(await journal.record(key),true);trail.push(look())}
    assert.deepEqual(trail,['none','ticket',order[0]==='short'?'morning':'afternoon','both']);
    const before=[journal.col,JSON.stringify(journal.world),FLAGS.map(journal.has)];
    for(let i=0;i<50;i++)look();
    assert.deepEqual([journal.col,JSON.stringify(journal.world),FLAGS.map(journal.has)],before);
    assert.equal(journal.coatComplete,false);
    const ending=order[0]==='short'?'shared':'split';
    assert.equal(await journal.record(ending),true);
    assert.equal(look(),ending);
    assert.equal(journal.col,before[0]+850);
    assert.equal(await journal.record(ending),false);
    assert.equal(await journal.record(ending==='shared'?'split':'shared'),false);
    assert.equal(look(),ending);assert.equal(journal.col,before[0]+850);
    ends.push(trail.at(-1));
  }
  assert.equal(ends[0],ends[1]);
});

test('Q3.2 交班盤落在東桌既有桌面內，不碰線軸與花盆，離互動點與動線夠遠', ()=>{
  // venues.js 的東桌、線軸與花盆。這幾行若改了，下面的座標要重對。
  for(const line of ['table(s*3.31,-1.15,2.8,1.34);','const x=2.28+i*.38;',"pot('wood',brown,x,1.127,-.85,.143,.284);",
    'planter(s*4.34,.985,-1.24,.26);','block(\'mat\',s<0?fir:wine,s*3.31,.99,-1.15,1.12,.01,1.35);'])
    assert.ok(venues.includes(line),'venues.js changed: '+line);
  const all=[...base.items,...STATES.flatMap(drawn)],box=span(all,'world');
  assert.ok(box.min.x>=1.91&&box.max.x<=4.71&&box.min.z>=-1.82&&box.max.z<=-.48,'leaves the east table');
  assert.ok(box.min.y>=.985-.001,'sinks into the table top '+box.min.y);
  assert.ok(box.max.y<1.45,'taller than a desk tray');
  assert.ok(box.min.x>=2.28+4*.38+.15,'touches the last spool');
  assert.ok(box.min.x>3.31+.56,'covers the runner');
  assert.ok(box.min.z>=-1.24+.26*.88,'touches the planter');
  // 桌子本來就有碰撞盒（3.31±1.4、−1.15±.67）。盤子整個在裡面，走得到的地面沒有變小。
  assert.ok(box.min.x>=3.31-1.4&&box.max.x<=3.31+1.4&&box.min.z>=-1.15-.67&&box.max.z<=-1.15+.67);
  for(const [x,z,range] of [[.84,-2.8,3.4],[-2.9,-1.15,2.42],[0,5.55,1.83]])
    assert.ok(Math.hypot(desk.x-x,desk.z-z)>range+.5,'inside a prompt radius');
  // 不靠近西桌的半票（−2.43,−.78）與畫紙架（−3.91,−.66），也不靠近找零架（1.91,−3.18）。
  for(const [x,z] of [[-2.43,-.78],[-3.91,-.66],[1.91,-3.18],[0,-4.99]])assert.ok(Math.hypot(desk.x-x,desk.z-z)>3);
  assert.deepEqual([...new Set(base.items.map(i=>i.k))].sort(),['mat','metal','wood']);
  assert.ok(base.items.every(i=>i.part==='tray'));
});

test('Q3.2 每種狀態的擺設都在盤內、互不重疊，衣票與花冠半票的做法不同', ()=>{
  const inner={u:desk.width/2-.014,v:desk.depth/2-.014};
  for(const state of STATES){
    const items=drawn(state);
    if(state==='neutral'){assert.equal(items.length,0);continue}
    assert.ok(items.every(i=>['mat','metal'].includes(i.k)),'new batch in '+state);
    // 掛鉤與釘痕貼在直立背板正面，其餘都平放在斜盤面上。
    const hung=items.filter(i=>['hook','rail-mark'].includes(i.part)),flat=items.filter(i=>!hung.includes(i));
    assert.ok(flat.every(i=>Math.abs(i.lean)<1e-9),'leaves the tray plane');
    assert.ok(hung.every(i=>Math.abs(i.lean+desk.tilt)<1e-9&&i.spin===0),'hook is not upright');
    const wall=span(hung,'world');
    assert.ok(wall.min.z>=back.face-1e-9&&wall.max.z<back.face+.02,'hook floats off the back board');
    assert.ok(wall.max.y<=back.peg+.01&&wall.min.x>desk.x-desk.width/2&&wall.max.x<desk.x+desk.width/2);
    const box=span(flat);
    assert.ok(box.min.x>=-inner.u&&box.max.x<=inner.u&&box.min.z>=-inner.v&&box.max.z<=inner.v,state+' spills over the rim');
    assert.ok(box.min.y>=0&&box.max.y<=.135,state+' height '+box.min.y+'…'+box.max.y);
    const parts=Object.entries(Object.groupBy(items,group)).map(([name,list])=>[name,span(list)]);
    for(const [i,[a,p]] of parts.entries())for(const [b,q] of parts.slice(i+1)){
      // 掛鉤掛在背板上，高過盤面的布件。其餘各件在盤面上的投影也互不相疊。
      const apart=p.max.x<q.min.x||q.max.x<p.min.x||p.max.z<q.min.z||q.max.z<p.min.z;
      assert.ok(a==='hook'||b==='hook'?!p.intersectsBox(q):apart,state+': '+a+' overlaps '+b);
    }
    assert.ok(items.reduce((n,i)=>n+i.tris,0)<900,state+' triangles');
  }
  // 花冠半票是象牙色加酒紅封蠟與金環。衣票是薄荷色、寫著 1 與 7、各有一個票孔。
  const cards=of(drawn('none'),'tickets').filter(i=>i.size[0]===.13);
  assert.equal(cards.length,2);
  assert.ok(cards.every(i=>i.c!==0xffe4ad));
  assert.equal(of(drawn('none'),'tickets:hole').length,2);
  assert.equal(of(drawn('none'),'tickets').length,2+2+1+2,'band on each half, one stroke for 1 and two for 7');
});

test('Q3.2 既有擺設（含東桌角花桶重放亂數後的每片葉、梗、花）沒有穿進盤身或任何狀態的擺設', async t=>{
  assert.equal(venues.replaceAll('\r','').split(WIRE).length,2,'wiring line changed: the bare room below would still contain the tray');
  // 假 DOM：畫布繪圖全是空操作，paint 迴圈照跑，亂數消耗次數與瀏覽器相同，花桶的葉子落在同一處。
  const pixels=new Uint8ClampedArray(16);
  const any=()=>new Proxy(function(){},{get:(_,k)=>k===Symbol.toPrimitive?()=>0:k==='data'?pixels:k==='then'?undefined:any(),
    apply:()=>any(),construct:()=>any(),set:()=>true});
  globalThis.document=any();t.after(()=>{delete globalThis.document});
  const {createVenue}=await import(demo+'venues.js?bare');
  const room=new T.Group();createVenue(room,'shop');
  assert.ok(!room.getObjectByName('十七號交班盤'),'bare room still mounts the tray');
  const solids=[];
  const add=shape=>(k,c,x,y,z,w,h,d,r=[0,0,0])=>solids.push({shape,size:[w,h,d],
    inv:new T.Matrix4().compose(new T.Vector3(x,y,z),new T.Quaternion().setFromEuler(new T.Euler(...r)),new T.Vector3(w,h,d)).invert()});
  const tools={part(){},block:add('block'),orb:add('orb')};
  tray(tools);for(const s of STATES)layout(tools,s);
  // 實心件各面內縮 0.5 mm 才算穿進去：桌面頂與背板底共面（y=.985）不算。
  const q=new T.Vector3(),p=new T.Vector3();
  const inside=s=>{q.copy(p).applyMatrix4(s.inv);
    return s.shape==='orb'?q.lengthSq()<1:[q.x,q.y,q.z].every((v,i)=>Math.abs(v)*s.size[i]<s.size[i]/2-.0005)};
  const region=span([...base.items,...STATES.flatMap(drawn)],'world').expandByScalar(.02),poke=new T.Box3();
  let foliage=0,hits=0;
  room.traverse(o=>{
    if(!o.isMesh||!o.geometry.index)return;
    o.updateWorldMatrix(true,false);
    const pos=o.geometry.attributes.position,idx=o.geometry.index.array;
    for(let i=0;i<idx.length;i+=3){
      const P=[0,1,2].map(k=>new T.Vector3().fromBufferAttribute(pos,idx[i+k]).applyMatrix4(o.matrixWorld));
      const tri=new T.Box3().setFromPoints(P);
      if(!tri.intersectsBox(region))continue;
      if(tri.min.y>back.table+.05)foliage++;
      // 每片三角形 2 mm 取樣。
      const n=Math.max(2,Math.ceil(Math.max(P[0].distanceTo(P[1]),P[1].distanceTo(P[2]),P[2].distanceTo(P[0]))/.002));
      for(let a=0;a<=n;a++)for(let b=0;b<=n-a;b++){
        p.set(0,0,0).addScaledVector(P[0],a/n).addScaledVector(P[1],b/n).addScaledVector(P[2],1-(a+b)/n);
        if(region.containsPoint(p)&&solids.some(inside)){hits++;poke.expandByPoint(p)}
      }
    }
  });
  assert.ok(foliage>0,'scan never reached the planter leaves next to the back board');
  assert.equal(hits,0,'existing décor pokes into the tray at '+JSON.stringify([poke.min,poke.max]));
});

test('Q3.2 從東桌前下壓跟隨鏡頭，視線不經吊花與吊線',async t=>{
  const pixels=new Uint8ClampedArray(16);
  const any=()=>new Proxy(function(){},{get:(_,k)=>k===Symbol.toPrimitive?()=>0:k==='data'?pixels:k==='then'?undefined:any(),
    apply:()=>any(),construct:()=>any(),set:()=>true});
  globalThis.document=any();t.after(()=>{delete globalThis.document});
  const {createVenue}=await import(demo+'venues.js?bare');
  const room=new T.Group();createVenue(room,'shop');room.updateMatrixWorld(true);
  assert.ok(!room.getObjectByName('十七號交班盤'));
  const ray=new T.Raycaster(),hits=[];
  for(const pitch of [.21,.45,.68,.90]){
    const eye=new T.Vector3(3.33,1.43+3.76*Math.sin(pitch),.35+3.76*Math.cos(pitch));
    for(const u of [-.25,0,.25])for(const v of [-.14,0,.14]){
      const target=new T.Vector3(desk.x+u,desk.y-v*Math.sin(desk.tilt),desk.z+v*Math.cos(desk.tilt));
      ray.set(eye,target.clone().sub(eye).normalize());ray.far=target.distanceTo(eye)-.01;
      const hit=ray.intersectObject(room)[0];
      if(hit)hits.push([pitch,u,v,hit.point.toArray().map(x=>x.toFixed(2))]);
    }
  }
  assert.deepEqual(hits,[]);
});

test('Q3.3 未試袖時沒有成對金線，試完保留兩道可分辨的染痕',()=>{
  for(const s of ['ticket','afternoon'])assert.equal(of(drawn(s),'hemo').filter(p=>p.c===0xf5c35b).length,0);
  for(const p of of(drawn('morning'),'hemo:stains'))assert.ok(p.size[0]>=.018);
});

test('Q3.3 早班與午後各留各的痕跡，只試一人時另一組保持原樣', ()=>{
  const d=Object.fromEntries(STATES.map(s=>[s,drawn(s)]));
  const marks=['hemo:stains','baicen:oil','baicen:creases'];
  const count=s=>marks.map(m=>of(d[s],m).length);
  assert.deepEqual(count('ticket'),[0,0,0]);
  assert.deepEqual(count('morning'),[2,0,0]);
  assert.deepEqual(count('afternoon'),[0,1,2]);
  for(const s of ['both','shared','split'])assert.deepEqual(count(s),[2,1,2],s);
  assert.deepEqual(of(d.morning,'baicen').map(strip),of(d.ticket,'baicen').map(strip));
  assert.deepEqual(of(d.afternoon,'hemo').map(strip),of(d.ticket,'hemo').map(strip));
  for(const s of ['shared','split'])for(const who of ['hemo','baicen'])
    assert.deepEqual(d[s].filter(i=>group(i)===who).map(strip),d.both.filter(i=>group(i)===who).map(strip));
  // 輪廓：早班袖樣橫放，摺兩道後變短變厚。午後袖樣斜放，放下兩摺後變長變薄。
  const size=(s,who)=>span(of(d[s],who)).getSize(new T.Vector3());
  assert.ok(size('morning','hemo').x<size('ticket','hemo').x-.03&&size('morning','hemo').y>size('ticket','hemo').y*2);
  assert.ok(size('afternoon','baicen').x>size('ticket','baicen').x+.08&&size('afternoon','baicen').y<size('ticket','baicen').y/2);
  assert.ok(of(d.both,'hemo').every(i=>i.spin===0));
  assert.ok(of(d.both,'baicen').every(i=>Math.abs(i.spin)>.3));
  // 痕跡形狀：兩條平行細長的染痕對一塊近圓的油痕。顏色也不同。
  const [s1,s2]=of(d.both,'hemo:stains'),[spot]=of(d.both,'baicen:oil');
  assert.ok(s1.spin===s2.spin&&s1.size[2]/s1.size[0]>5&&s1.shape==='block');
  assert.ok(Math.abs(s1.local.min.x-s2.local.min.x)>.03,'two separate lines');
  assert.ok(spot.shape==='orb'&&spot.size[0]/spot.size[2]<1.5);
  assert.notEqual(s1.c,spot.c);
});

test('Q3.4 未決擺設只在兩人試完且還沒交票時出現，票孔此時磨長', ()=>{
  for(const state of STATES){
    const items=drawn(state),has=name=>items.some(i=>group(i)===name);
    assert.equal(has('shears'),state==='both',state);
    assert.equal(has('button'),state==='both',state);
    const holes=of(items,'tickets:hole');
    assert.equal(holes.length,['none','both','shared','split'].includes(state)?2:0,state);
    for(const h of holes)assert.equal(h.size[0]/h.size[2]>1.8,state!=='none',state+' hole');
    // 接票後、兩人試完前，票在玩家手上。
    assert.equal(has('tickets'),holes.length===2);
  }
});

test('Q3.4 開確認視窗或擱下剪刀都還是未決桌面，確定交票後才換', ()=>{
  const flags=new Set(SAVES.both),writes=[];
  const has=k=>flags.has(k);
  const journal={has,world:{},get complete(){return false},get coatComplete(){return has('shared')||has('split')}};
  const npcs=Object.fromEntries(['shuo','hemo','baicen','partner','zhou'].map(k=>[k,{root:{position:{x:0,z:0}}}]));
  const g={zone:'outside',p:{x:0,z:0},npcs,rescue:{},site:{machines:{frames:[{z:-48}]}}};
  let dialog;
  const ui={say(name,text,choices=[]){dialog={name,text,choices}},note(){}};
  const plot=story(g,journal,ui,{},(key,patch,cb)=>{writes.push(key);flags.add(key);cb?.()},()=>assert.fail('Unexpected travel'));
  const select=pattern=>{const row=dialog.choices.find(([label])=>pattern.test(label));assert.ok(row,String(pattern));dialog=null;row[1]?.()};
  const mount=counterTickets(new T.Group(),{mat:new T.Material(),metal:new T.Material(),wood:new T.Material()},fakeBatch());
  const look=()=>{mount.update(0,journal.world,has);return mount.state};
  const talk=()=>plot.points().find(p=>p.id==='shuo').use();
  talk();assert.equal(look(),'both');
  select(/剪兩領/);
  assert.ok(dialog.choices.some(([label])=>/確定交票/.test(label)));
  assert.equal(look(),'both','confirm dialog is open, nothing is written yet');
  select(/擱下剪刀/);
  assert.deepEqual(writes,[]);assert.equal(look(),'both');
  talk();select(/輪穿/);assert.equal(look(),'both');select(/擱下剪刀/);assert.equal(look(),'both');
  talk();select(/剪兩領/);select(/確定交票/);
  assert.deepEqual(writes,['split']);assert.equal(look(),'split');
});

test('Q3.5 兩種結局的桌面不同：輪穿是縫合票與分餅，披肩是兩段收邊與挪到中間的空鉤', ()=>{
  const shared=drawn('shared'),split=drawn('split');
  const has=(items,name)=>items.some(i=>i.part===name);
  assert.ok(has(shared,'tickets:stitches')&&has(shared,'biscuit')&&!has(shared,'hems'));
  assert.ok(has(split,'hems')&&!has(split,'tickets:stitches')&&!has(split,'biscuit'));
  const cards=items=>of(items,'tickets').filter(i=>i.size[0]===.13).map(i=>i.local).sort((a,b)=>a.min.x-b.min.x);
  const gap=items=>{const [a,b]=cards(items);return b.min.x-a.max.x};
  assert.ok(Math.abs(gap(shared))<.005,'stitched halves meet');
  assert.ok(gap(split)>.2,'cut halves lie apart');
  const seam=span(of(shared,'tickets:stitches')),[left]=cards(shared);
  assert.ok(seam.min.x<left.max.x&&seam.max.x>left.max.x,'stitches cross the tear');
  // 兩段下襬的顏色對應衣架上兩件短披肩（venues.js：x>0 酒紅，否則杉綠）。
  const strips=of(split,'hems').filter(i=>i.size[0]===.25&&i.size[1]>.01);
  assert.deepEqual(strips.map(i=>i.c).sort(),[0x16433f,0x882f3b].sort());
  assert.ok(venues.includes('const hue=x>0?wine:fir,drop=cut?.79:1.34;'));
  for(const s of STATES)if(s!=='neutral')assert.ok(Math.abs(span(of(drawn(s),'hook')).min.x-pegs[s==='split'?1:2])<.01,s);
  assert.equal(pegs[2]-pegs[1],.24);
  for(const s of STATES)assert.equal(drawn(s).some(i=>i.part==='rail-mark'),s==='split');
  // 重讀：同一組旗標畫出同一張桌面。樣片支線與其他旗標不影響。
  for(const s of ['shared','split']){
    assert.deepEqual(drawn(s).map(strip),drawn(s).map(strip));
    for(const extra of [[],['pocket','lining'],['lining'],['cleared','sample','folded','sheet']])
      assert.equal(handoverState(k=>[...SAVES[s],...extra].includes(k)),s);
  }
});

// 假的 batch：照 venues.js 的做法，每個用到的材質鍵在 finish() 時產生一個 Mesh。
function fakeBatch(log=[]){
  return (root,mats)=>{
    const r=recorder();log.push(r);
    return {...r.tools,finish(){
      for(const k of new Set(r.items.map(i=>i.k))){assert.ok(mats[k],'unknown material '+k);root.add(new T.Mesh(new T.BufferGeometry(),mats[k]))}
    }};
  };
}

test('Q3.6 掛載一次，之後換狀態只切顯示，不長節點與材質，不取亂數，不加光源與碰撞', ()=>{
  const mats={wood:new T.Material(),mat:new T.Material(),metal:new T.Material()},room=new T.Group(),main=recorder();
  const seen=new Set();
  const mount=counterTickets(room,mats,fakeBatch(),main.tools);
  // 盤身畫進主批次，掛載點底下只有七組隨進度變的擺設。
  assert.deepEqual(main.items.map(strip),base.items.map(strip));
  assert.equal(room.children.length,1);
  assert.equal(mount.root.children.length,7);
  assert.equal(mount.state,'neutral');
  const census=()=>{
    let nodes=0,meshes=0,shown=0;
    room.traverse(o=>{
      nodes++;assert.ok(!o.isLight);
      if(o.isMesh){meshes++;seen.add(o.material);if(o.visible&&o.parent.visible)shown++}
    });
    return {nodes,meshes,shown};
  };
  const first=census();
  assert.equal(first.shown,0,'nothing extra is drawn on the neutral desk');
  const world={};
  for(let i=0;i<4000;i++){
    const state=STATES[(i>>3)%STATES.length];
    const has=state==='neutral'?(i&8?k=>k==='short':()=>true):reader(SAVES[state]);
    mount.update(i/60,world,has);
    assert.equal(mount.state,state);
    if(i%8)continue;
    const now=census();
    assert.equal(now.nodes,first.nodes);assert.equal(now.meshes,first.meshes);
    assert.ok(now.shown<=2,'at most one mat and one metal draw');
    assert.equal(now.shown>0,state!=='neutral');
    assert.equal(mount.root.children.filter(c=>c.visible).length,state==='neutral'?0:1);
  }
  assert.deepEqual(world,{});
  assert.ok([...seen].every(m=>Object.values(mats).includes(m)));
  let disposed=0;
  mount.root.traverse(o=>o.geometry?.addEventListener('dispose',()=>disposed++));
  mount.dispose();
  assert.equal(room.children.length,0);assert.equal(disposed,first.meshes);
  // 沒給主批次時自備一組盤身，dispose() 一樣收得乾淨。
  const alone=counterTickets(room,mats,fakeBatch());
  assert.equal(alone.root.children.length,7+3);
  alone.dispose();assert.equal(room.children.length,0);
  for(const word of ['colliders','solid(','Light','random','setFlag','record(','addCol','document','window.','localStorage','fetch(','ui.'])
    assert.ok(!own.includes(word),'counter-tickets.js mentions '+word);
  assert.match(own.split('\n')[0],/MIT · ai_assisted: true · human_reviewed: true/);
});

test('Q3.6 接線錨點在 venues.js 各出現一次，更新鉤子的參數順序沒變', ()=>{
  for(const anchor of ["import {paperStand} from './sketch.js';\n",'    updates.push(paperStand(group));\n',
    '  const {block,orb,pot,ring,bar,finish}=batch(group,mats);\n','    for(const fn of updates)fn(t,world,has);\n'])
    assert.equal(venues.split(anchor).length,2,anchor);
  assert.ok(venues.indexOf('updates.push(paperStand(group));')<venues.lastIndexOf('  finish();\n'),'tray must be stamped before the room batch is finished');
});
