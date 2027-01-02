// MIT · ai_assisted: true · human_reviewed: true
// F3　花庭甲三種變體的預備動作取樣。不開 WebGL，直接跑 combat.js、charge.js、petal-run.js 的
// 真實狀態機，主角座標由測試給定（手設座標、固定 1/60 秒步進）。玩家實走另見 results/F3。
import {register} from 'node:module';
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
const load=file=>import(new URL(file,demo));
const {createBattle}=await load('combat.js');
const {machineRoom}=await load('machinery.js');
const {createBeetle,createPetalBall}=await load('mill.js');
const {petalRun,curbs,createPetalRun}=await load('petal-run.js');
const {bloomRadius}=await load('garden-verge.js');

const FEELER='花庭甲 · 觸鬚',LIP='捲瓣甲 · 腹緣',LINE='捲瓣甲 · 引球線',BELLY='捲瓣甲 · 側腹';
const HOME={x:-.9,z:-30},max=13444;
const fx={play:noop,mark:noop,number:noop,note:noop,win:noop,hurt:noop};
const named=(root,name)=>root.getObjectsByProperty('name',name);

function field(t){
  const p=new T.Vector3(),g={zone:'outside',stats:{hp_max:max},hp:max,p,cool:0};
  const group=new T.Group(),outside=new T.Group(),hits=[];
  const battle=createBattle(g,{boss:{group,machines:machineRoom(group,'boss')},outside:{group:outside,solids:curbs}},
    {has:()=>false},{...fx,hurt(d){hits.push(d);g.hp-=d}});
  t.after(()=>battle.dispose());
  let time=0;
  const bug=z=>outside.children.find(o=>o.isGroup&&o.children.length&&o.position.z===z&&o.position.x!==-7.3);
  const first=bug(HOME.z),legs=first.children.slice(-2),shell=first.children[0];
  const feelers=named(first,FEELER);
  function start(x,z){time=0;g.hp=0;battle.reset();g.hp=max;p.set(x,0,z);hits.length=0}
  const place=r=>{const [x,z]=at(r);p.set(x,0,z)};
  function tick(n=1){for(let i=0;i<n;i++){time+=1/60;battle.update(time,1/60)}}
  const warned=()=>outside.children.some(m=>m.visible&&m.name==='ground-warn');
  // World positions of the two gold beads, with the shell pose applied.
  function tips(){
    outside.updateMatrixWorld(true);
    return feelers.map((f,i)=>f.localToWorld(new T.Vector3((i?1:-1)*.22,.35,.22)));
  }
  const gap=()=>{const [a,b]=tips();return a.distanceTo(b)};
  return {battle,outside,p,hits,g,start,place,tick,first,legs,shell,feelers,warned,tips,gap,bug};
}
function cost(root){
  let triangles=0,draws=0;
  (function walk(o){
    if(!o.visible)return;
    if(o.isMesh){
      const g=o.geometry,all=g.index?g.index.count:g.attributes.position.count;
      triangles+=Math.min(all-g.drawRange.start,g.drawRange.count)/3*(o.isInstancedMesh?o.count:1);draws++;
    }
    o.children.forEach(walk);
  })(root);
  return {triangles,draws};
}
const at=(r,bearing=.58)=>[HOME.x+r*Math.sin(bearing),HOME.z+r*Math.cos(bearing)];

test('F3.1 觸鬚在偵測邊緣只豎起，紅線出現的那一格才合攏',t=>{
  const f=field(t),{feelers}=f;
  assert.equal(feelers.length,2);
  assert.equal(named(createBeetle(false,false).root,FEELER).length,0,'展殼型觸鬚仍與殼同體');
  assert.equal(named(createBeetle(true).root,FEELER).length,0,'捲瓣甲觸鬚仍與殼同體');
  const rest=feelers.map(m=>m.parent);
  t.diagnostic('觸鬚支點初始值 '+rest.map(j=>'p('+j.position.toArray()+') r('+j.rotation.toArray().slice(0,3)+') s('+j.scale.x+')').join(' ｜ '));
  for(const [i,j] of rest.entries()){
    assert.deepEqual(j.position.toArray(),[(i?1:-1)*.2,.49,.45]);
    assert.deepEqual(j.rotation.toArray().slice(0,3),[0,0,0]);
    assert.deepEqual(j.scale.toArray(),[1,1,1]);
  }
  // Stand still on one bearing, from outside awareness to the edge of the rush.
  const rows=[];
  for(const r of [6.6,6.39,6.2,6.03,5.9,5.7,5.5,5.31]){
    f.start(...at(r));f.tick(30);
    const [a,b]=f.tips();
    rows.push({r,gap:f.gap(),top:Math.max(a.y,b.y),state:f.battle.garden,warn:f.warned(),lean:rest[1].rotation.z,size:rest[1].scale.x});
  }
  t.diagnostic(rows.map(o=>o.r+' m 間距 '+o.gap.toFixed(2)+' 高 '+o.top.toFixed(2)).join(' ｜ '));
  for(const o of rows){
    assert.equal(o.state,'idle');assert.equal(o.warn,false);
    assert.ok(o.lean<=.56+1e-9,'the closing angle only belongs to the rush');
    assert.ok(o.gap>.38,'tips stay apart at '+o.r+' m');
  }
  const [out,edge]=[rows[0],rows[1]],[near,last]=[rows.at(-2),rows.at(-1)];
  assert.deepEqual([out.lean,out.size,edge.lean,edge.size],[0,1,0,1],'6.4 m 以外與剛進邊緣都是靜止姿勢');
  assert.ok(near.top>out.top+.3&&last.top>out.top+.3,'豎起後金端高出靜止 0.3 m 以上');
  for(let i=1;i<rows.length;i++)assert.ok(rows[i].top>=rows[i-1].top-.02,'越近越高，壓殼時回落不到 2 cm');
  // Cross the awareness ring sideways without entering 5.3 m.
  f.start(-.9+5.4,-30-.9);
  let peak=0;
  for(let i=0;i<150;i++){
    f.p.z+=1.9/150;f.tick();
    assert.ok(Math.hypot(f.p.x-HOME.x,f.p.z-HOME.z)>5.3);
    assert.equal(f.battle.garden,'idle');assert.equal(f.warned(),false);
    assert.ok(rest[1].rotation.z<=.56+1e-9);
    peak=Math.max(peak,f.tips()[0].y);
  }
  assert.ok(peak>out.top+.3,'經過邊緣時看得到豎起');
  f.place(7.2);f.tick();
  assert.deepEqual([rest[0].rotation.z+0,rest[1].rotation.z,rest[1].scale.x],[0,0,1],'離開後不留姿勢');
  // The red line and the closing snap share one tick, at every frame rate.
  for(const hz of [30,60,120]){
    f.start(...at(5.31));
    for(let i=0;i<hz/2;i++)f.battle.update(i/hz,1/hz);
    const open=f.gap();
    assert.equal(f.warned(),false);
    f.place(5.29);
    f.battle.update(1,1/hz);
    assert.equal(f.battle.garden,'wind');assert.equal(f.warned(),true);
    assert.ok(f.gap()<open*.86,'the tips start to close on the tick of the red line');
    for(let i=1;i<=Math.ceil(.25*hz);i++)f.battle.update(1+i/hz,1/hz);
    assert.ok(f.gap()<.16,'closed within a quarter second, '+f.gap().toFixed(3));
    if(hz===60)t.diagnostic('紅線同格間距 '+open.toFixed(2)+' → 0.25 秒後 '+f.gap().toFixed(2)+' m');
  }
});

test('F3.2 只有撞柱後兩組腿先後撐回，空撲與被砍不出現，傷害一次、冷卻 2.4 秒',t=>{
  const f=field(t),{legs,shell}=f;
  function sample(){return {a:legs[0].scale.y,b:legs[1].scale.y,roll:shell.rotation.z,state:f.battle.garden}}
  // 空撲：鎖線後橫移，直線不經過殘柱。
  f.start(2,-25.6);
  const seen=new Set();
  for(let i=1;i<=260;i++){
    if(i===45)f.p.x=5.2;
    f.tick();const s=sample();seen.add(s.state);
    assert.equal(s.a,s.b,'both tripods move together on a miss');assert.equal(s.roll,0);
  }
  assert.deepEqual([...seen],['wind','dash','idle']);assert.deepEqual(f.hits,[]);
  // 被玩家砍中：只有 hit，沒有 stun。
  f.start(1.1,-28.5);f.tick(20);
  const pitch=shell.rotation.x;
  f.battle.strike(false);f.tick();
  assert.ok(shell.rotation.x<pitch-.2,'a sword hit still rocks the shell back');
  for(let i=0;i<12;i++){f.tick();const s=sample();assert.equal(s.a,s.b);assert.equal(s.roll,0)}
  assert.match(f.battle.points().find(q=>q.id==='bug0').tag,/HP 51%/);
  // 撞柱：鎖線後閃到柱東。
  f.start(-.95,-25.3);
  const rows=[];
  for(let i=1;i<=300;i++){
    if(i===45)f.p.set(2.4,0,-24);
    f.tick();rows.push({i,...sample()});
  }
  assert.deepEqual([...new Set(rows.map(r=>r.state))],['wind','dash','stun','idle']);
  assert.deepEqual(f.hits,[]);
  const stun=rows.filter(r=>r.state==='stun');
  const sunk=stun.filter(r=>r.a<.6&&r.b<.6),lead=stun.filter(r=>r.a>r.b+.2),lag=stun.filter(r=>r.b>r.a+.05);
  assert.ok(sunk.length>40,'both tripods buckle for most of the daze');
  assert.ok(lead.length>=12,'the first tripod is up for at least 0.2 s before the second');
  assert.equal(lag.length,0,'the order never reverses beyond the 3% push overshoot');
  assert.ok(Math.max(...lead.map(r=>Math.abs(r.roll)))>.15,'the shell leans while one tripod is still folded');
  const up=k=>stun.find(r=>r[k]>.8)?.i;
  assert.ok(up('a')<up('b'));
  t.diagnostic('撞柱 '+stun[0].i+' 格，第一組撐回 '+up('a')+' 格，第二組 '+up('b')+' 格，結束 '+(stun.at(-1).i+1)+' 格（60 Hz）');
  const end=rows.at(-1);
  assert.deepEqual([end.a,end.b,end.roll],[1,1,0],'復位後沒有殘留');
  // 站在柱前不閃：一次 1,100，之後 2.4 秒才再鎖線。
  f.start(-.95,-25.3);
  const states=[];
  for(let i=1;i<=400;i++){f.tick();states.push(f.battle.garden)}
  assert.deepEqual(f.hits,[1100]);
  const idle=states.indexOf('idle'),again=states.indexOf('wind',idle);
  assert.ok(Math.abs((again-idle)/60-2.4)<=1.01/60,'cooldown '+(again-idle)+' ticks');
});

test('F3.3 展殼外圈較低較長，末段內圈先壓，0.85 秒落地同格壓平，直撲型不展殼',t=>{
  const b=createBeetle(false,false),petals=b.root.children.find(o=>o.isInstancedMesh),m=new T.Matrix4();
  const tip=i=>{petals.getMatrixAt(i,m);return new T.Vector3(0,.075,1).applyMatrix4(m)};
  const pose=attack=>{b.update(1,1/60,{attack});return [0,1,2,3,4,5,6,7].map(tip)};
  const mean=(list,odd)=>list.filter((_,i)=>i%2===odd).reduce((s,v)=>s+v.y,0)/4;
  const open=pose(.61);
  assert.equal(petals.count,8);
  assert.ok(mean(open,0)-mean(open,1)>.2,'內外圈瓣尖高低差 '+(mean(open,0)-mean(open,1)).toFixed(2));
  const reach=v=>Math.hypot(v.x,v.z+.1);
  assert.ok(reach(open[1])>reach(open[0])+.08,'外圈伸得較遠');
  const start=pose(.72),flat=pose(.99999);
  const spread=list=>Math.max(...list.map(v=>v.y))-Math.min(...list.map(v=>v.y));
  assert.ok(spread(flat)<1e-3,'落地前一刻八瓣同高');
  const rows=[];
  for(const a of [.76,.8,.84,.88,.92,.96]){
    const now=pose(a),done=odd=>(mean(start,odd)-mean(now,odd))/(mean(start,odd)-mean(flat,odd));
    rows.push(a+' 內 '+done(0).toFixed(2)+' 外 '+done(1).toFixed(2));
    assert.ok(done(0)>done(1)+(a>.78&&a<.94?.1:0),'內圈領先 '+rows.at(-1));
  }
  t.diagnostic('attack 進度（0.85 秒為 1）：'+rows.join(' ｜ '));
  b.update(1,1/60,{impact:1});
  const landed=[0,1,2,3,4,5,6,7].map(tip);
  assert.ok(spread(landed)<1e-9);
  assert.ok(Math.abs(landed[0].y-flat[0].y)<2e-3,'落地幀與原本的回彈起點相接');
  // The landing tick and the 2.15 m circle through the real state machine.
  const f=field(t);
  assert.equal(bloomRadius,2.15);
  for(const [x,z] of [[2.6,-39],[-1.2,-56]]){
    const fan=f.bug(z).children.find(o=>o.isInstancedMesh);
    f.start(x,z+1.7);f.tick(33);
    const ring=f.outside.children.find(o=>o.visible&&o.name==='ground-warn');
    assert.deepEqual(ring.scale.toArray(),[2.15,1,2.15]);
    assert.equal(fan.count,8);
    f.tick(18);assert.deepEqual(f.hits,[]);
    f.tick(1);assert.deepEqual(f.hits,[950],'0.85 秒落地');
    const y=[0,1,2,3,4,5,6,7].map(i=>{fan.getMatrixAt(i,m);return new T.Vector3(0,.075,1).applyMatrix4(m).y});
    assert.ok(Math.max(...y)-Math.min(...y)<1e-9,'落地那一格八瓣同高');
    f.start(x,z+1.7);f.tick(51);f.p.z=z+2.16;f.tick(1);assert.deepEqual(f.hits,[],'2.15 m 外不受傷');
  }
  const fan=f.first.children.find(o=>o.isInstancedMesh);
  f.start(-.9,-26);
  for(let i=0;i<400;i++){f.tick();if(fan.visible)assert.equal(fan.count,4,'直撲型只收攏四片')}
});

const lanes=[['left',curbs[0].x,curbs[0]],['mid',-7.3,null],['right',curbs[1].x,curbs[1]]];
function slope(x,z=-37.75){
  const group=new T.Group(),p={x,z},run=createPetalRun({group,solids:curbs},p,fx);
  let i=0;
  const step=(n=1)=>{for(let k=0;k<n;k++){i++;run.update(i/60,1/60)}return i};
  const cue=()=>run.points()[0]?.tag??'';
  return {group,p,run,step,cue,line:group.getObjectByName(LINE),lips:named(group,LIP),belly:group.getObjectByName(BELLY)};
}
function drawn(line){
  const g=line.geometry,pos=g.attributes.position,box=new T.Box3(),v=new T.Vector3();
  for(let i=g.drawRange.start;i<g.drawRange.start+g.drawRange.count;i++){
    box.expandByPoint(v.fromBufferAttribute(pos,i).add(line.position));
  }
  return box;
}

test('F3.4 只有會撞石的兩側把短箭收進石緣凹口，中線保留整排下坡箭，鬆爪或離坡即消失',t=>{
  for(const [name,x,stone] of lanes){
    const s=slope(x);
    s.step(60);
    assert.equal(s.line.visible,true);
    const box=drawn(s.line),count=s.line.geometry.drawRange.count/3;
    t.diagnostic(name+' '+count+' 片 z '+box.min.z.toFixed(2)+' → '+box.max.z.toFixed(2)+' x '+box.min.x.toFixed(2)+' → '+box.max.x.toFixed(2));
    if(stone){
      assert.match(s.cue(),/對準石緣/);
      assert.equal(count,10,'凹口三邊六片加一支短箭四片');
      const face=stone.z-stone.d/2;
      assert.ok(box.max.z<=face&&box.max.z>face-.03,'凹口底邊貼在石頭上坡面');
      assert.ok(box.max.z-box.min.z<1.1,'不再往下坡延伸');
      assert.ok(box.min.x<stone.x+stone.w/2&&box.max.x>stone.x-stone.w/2,'凹口橫跨這一顆石頭');
      const other=curbs.find(c=>c!==stone);
      assert.ok(box.max.x<other.x-other.w/2||box.min.x>other.x+other.w/2,'不碰另一顆');
    }else{
      assert.match(s.cue(),/引到石後/);
      assert.equal(count,36,'九支下坡箭');
      assert.ok(box.max.z-box.min.z>4.5,'整排連續');
      assert.ok(s.line.geometry.drawRange.start>=18,'未瞄準時不畫凹口');
    }
    // 1.6 秒鬆爪的那一格提示就消失。
    assert.equal(s.step(35),95);assert.equal(s.line.visible,true);
    s.step();assert.match(s.cue(),/鬆爪/);assert.equal(s.line.visible,false);
  }
  // 推花途中離開坡道，下一格就收起；從中線重進沒有殘留的凹口。
  const s=slope(curbs[0].x);
  s.step(60);assert.equal(s.line.geometry.drawRange.start,0);
  s.p.x=-4.6;s.step();assert.equal(s.line.visible,false);
  s.p.x=-7.3;s.step(30);
  assert.equal(s.line.visible,true);assert.equal(s.line.geometry.drawRange.count,108);
  assert.equal(s.line.position.x,s.p.x);
});

test('F3.5 腹緣引石後才開、露腹最後 1.1 秒收合，1.6 秒鬆爪與 3.4 秒露腹不變，晚閃與隔石無效',t=>{
  for(const stone of curbs){
    const s=slope(stone.x,stone.z+stone.d/2+.341);
    assert.equal(s.lips.length,2);
    const width=()=>s.lips[0].parent.scale.x;
    let released=0,opened=0,closed=0;
    const rows=[];
    for(let k=0;k<330;k++){
      const i=s.step(),cue=s.cue();
      if(!released&&/鬆爪|露腹/.test(cue))released=i;
      if(!opened&&/露腹/.test(cue))opened=i;
      if(opened&&!closed&&!/露腹/.test(cue))closed=i;
      for(const lip of s.lips){
        assert.equal(lip.visible,s.belly.visible,'腹緣與側腹同時出現');
        assert.equal(lip.parent.scale.x,width(),'兩片對稱');
      }
      if(!opened)assert.equal(s.belly.visible,false,'撞石前不露腹');
      if(opened&&!closed)rows.push({age:(i-opened)/60,width:width(),lean:s.belly.scale.y});
    }
    assert.equal(released,96,'1.6 秒鬆爪');
    assert.equal(opened,103);
    assert.ok(Math.abs(closed-opened-204)<=1,'3.4 秒露腹，'+(closed-opened)+' 格');
    const wide=rows.filter(r=>r.age>.2&&r.age<2.25);
    assert.ok(wide.every(r=>Math.abs(r.width-.18)<1e-9),'露腹期間腹緣收成窄邊');
    const closing=rows.filter(r=>r.age>=2.32);
    for(let k=1;k<closing.length;k++)assert.ok(closing[k].width>closing[k-1].width,'最後 1.1 秒單調收合');
    const warning=rows.find(r=>r.age>1&&r.width>.5);
    assert.ok(warning.lean===1&&warning.age<3.4-1/3,'側腹還沒轉回去，腹緣已蓋過一半（'+warning.age.toFixed(2)+' 秒）');
    assert.ok(rows.at(-1).width>.97);
    t.diagnostic('腹緣寬度：0.5 秒 '+rows[30].width.toFixed(2)+'，2.6 秒 '+rows[156].width.toFixed(2)+'，3.0 秒 '+rows[180].width.toFixed(2)+'，3.38 秒 '+rows.at(-1).width.toFixed(2));
    s.step(120);
    assert.ok(s.lips.every(l=>!l.visible));
  }
  // 中線等鬆爪後才側閃：不撞石，不露腹，腹緣不出現。
  const late=slope(-7.3);
  for(let k=0;k<300;k++){
    if(late.step()>=99)late.p.x=Math.min(-5.9,late.p.x+4.5/60);
    assert.equal(late.belly.visible,false);assert.ok(late.lips.every(l=>!l.visible));
    assert.doesNotMatch(late.cue(),/露腹/);
  }
  // 判定：石後、範圍外不中；露腹的最後一格仍可出劍，腹緣只是預告。
  const hits=[],run=petalRun({...fx,start:noop,release:noop,break:noop,block:()=>hits.push('block'),hit:()=>hits.push('hit'),hurt:n=>hits.push(n)});
  const stone=curbs[0],p={x:stone.x,z:stone.z+stone.d/2+.341};
  while(run.m.state!=='open')run.update(p,1/60);
  run.strike(p,1120,false);assert.equal(run.m.hp,2250,'隔著石頭');
  run.strike({x:-7.3,z:-38.6},1120,false);assert.equal(run.m.hp,2250,'3.1 m 外');
  while(run.m.age<3.4-1.5/60)run.update(p,1/60);
  assert.equal(run.m.state,'open');
  run.strike({x:-7.3,z:-40.5},1120,false);assert.equal(run.m.hp,1130,'收合途中仍在 3.4 秒內');
  run.update(p,1/60);run.update(p,1/60);assert.equal(run.m.state,'return');
  run.strike({x:-7.3,z:-40.5},1120,false);assert.equal(run.m.hp,1130);
  assert.deepEqual(hits,['hit','block']);
});

// 複查後補：腹緣的造型（手設姿勢，非實走，不看時序）。逐點量腹緣到腹甲網格（含肋條）的最近距離。
test('F3.5 腹緣貼著腹甲開合：不懸空、不伸出腹甲之外、不被腹甲或肋條穿出',t=>{
  const bug=createBeetle(true),belly=bug.root.getObjectByName(BELLY),lips=named(bug.root,LIP);
  belly.material.side=T.DoubleSide;
  const plates=belly.geometry.attributes.position,faces=belly.geometry.index.array;
  const face=new T.Triangle(),tri=[new T.Vector3(),new T.Vector3(),new T.Vector3()];
  const p=new T.Vector3(),q=new T.Vector3(),out=new T.Vector3(),ray=new T.Raycaster(),rows=[];
  for(const [gape,lean] of [[0,1],[.25,1],[.5,1],[.75,1],[1,1],[1,.5],[0,.5]]){
    bug.update(0,1/60,{tilt:-lean,gape,stun:.19*lean});
    bug.root.updateMatrixWorld(true);
    out.set(0,-1,0).transformDirection(belly.matrixWorld);
    let near=Infinity,far=0;
    for(const lip of lips){
      const pos=lip.geometry.attributes.position,index=lip.geometry.index.array;
      for(let f=0;f<index.length;f+=3){
        tri.forEach((v,k)=>lip.localToWorld(v.fromBufferAttribute(pos,index[f+k])));
        for(const w of [[1,0,0],[0,1,0],[0,0,1],[.5,.5,0],[0,.5,.5],[.5,0,.5],[1/3,1/3,1/3]]){
          p.set(0,0,0);
          tri.forEach((v,k)=>p.addScaledVector(v,w[k]));
          let gap=Infinity;
          for(let k=0;k<faces.length;k+=3){
            face.setFromAttributeAndIndices(plates,faces[k],faces[k+1],faces[k+2]);
            for(const v of [face.a,face.b,face.c])belly.localToWorld(v);
            gap=Math.min(gap,face.closestPointToPoint(p,q).distanceTo(p));
          }
          near=Math.min(near,gap);far=Math.max(far,gap);
          ray.set(p,out);
          assert.equal(ray.intersectObject(belly).length,0,'腹甲與肋條都在腹緣內側（收起 '+gape+'）');
        }
      }
    }
    rows.push('收起 '+gape+(lean<1?' 側傾 '+lean:'')+'：'+(near*100).toFixed(1)+'–'+(far*100).toFixed(1));
    assert.ok(near>.002,'不貼死在腹甲上');
    assert.ok(far<.065,'最遠處在兩片腹甲之間的溝上方，也不到 6.5 cm（舊平板外緣 16–21 cm）');
  }
  t.diagnostic('腹緣各取樣點到腹甲的最近距離（cm）：'+rows.join(' ｜ '));
  assert.deepEqual(lips.map(l=>l.geometry.index.count/3),[36,36],'每片 36 面，與修正前相同');
});

test('F3.6 三種變體的中斷、死亡重置與重新進坡沒有殘留；新增部件隨場景釋放；可見面數',t=>{
  // 更新只由當格輸入決定：經過極端動作後，與全新個體逐矩陣相同。
  for(const [name,make] of [['直撲',()=>createBeetle(false,true)],['展殼',()=>createBeetle(false,false)],['捲瓣',()=>createBeetle(true)]]){
    const used=make(),fresh=make();
    for(const pose of [{charge:1},{stun:1,hit:1},{stun:.5},{attack:.9},{impact:.7},{push:1,release:1},{tilt:-1,gape:1,stun:.19},{charge:.2,speed:1}]){
      used.update(3.3,1/60,pose);
    }
    used.update(7.1,1/60,{});fresh.update(7.1,1/60,{});
    const flat=b=>{b.root.updateMatrixWorld(true);const out=[];b.root.traverse(o=>out.push(...o.matrixWorld.elements,+o.visible));return out};
    assert.deepEqual(flat(used),flat(fresh),name+'型回到初始姿勢');
  }
  // 鎖線途中換區（battle.reset）與死亡重置。
  const f=field(t),joints=f.feelers.map(m=>m.parent);
  const calm=()=>{
    assert.deepEqual(joints.map(j=>[...j.rotation.toArray().slice(0,3),j.scale.x].map(v=>v+0)),[[0,0,0,1],[0,0,0,1]]);
    assert.deepEqual(f.legs.map(l=>l.scale.toArray()),[[1,1,1],[1,1,1]]);
    assert.equal(f.shell.rotation.z,0);assert.equal(f.warned(),false);
    assert.equal(f.first.children.find(o=>o.isInstancedMesh).visible,false);
  };
  f.start(2,-25.6);f.tick(40);
  assert.ok(joints[1].rotation.z>.7);
  f.p.set(0,0,-10);f.battle.reset();f.tick();calm();
  f.start(-.95,-25.3);
  for(let i=1;i<=150;i++){if(i===45)f.p.set(2.4,0,-24);f.tick()}
  assert.equal(f.battle.garden,'stun');
  f.g.hp=0;f.p.set(0,0,10);f.battle.reset();f.g.hp=max;f.tick();calm();
  assert.equal(f.battle.garden,'idle');
  // 捲瓣甲：推花途中、露腹途中各離坡一次，再從中線重進。
  const roller=f.outside.getObjectByName(LINE),lips=named(f.outside,LIP),belly=f.outside.getObjectByName(BELLY);
  const tag=()=>f.battle.points().find(q=>q.id==='roller')?.tag??'';
  f.start(curbs[0].x,curbs[0].z+curbs[0].d/2+.341);f.tick(60);
  assert.equal(roller.visible,true);assert.equal(roller.geometry.drawRange.start,0);
  f.p.set(-4.6,0,-37.8);f.tick();
  assert.equal(roller.visible,false);
  f.p.set(curbs[0].x,0,curbs[0].z+curbs[0].d/2+.341);f.tick(150);
  assert.match(tag(),/露腹/);assert.ok(lips.every(l=>l.visible)&&belly.visible);
  f.p.set(-4.6,0,-37.8);f.tick();
  assert.ok(lips.every(l=>!l.visible)&&!belly.visible&&!roller.visible,'離坡當格收起腹緣、側腹與引球線');
  f.p.set(-7.3,0,-37.75);f.tick(30);
  assert.match(tag(),/引到石後/);
  assert.equal(roller.geometry.drawRange.count,108,'重進中線沒有留下凹口');
  assert.ok(lips.every(l=>!l.visible&&l.parent.scale.x===1));
  // 釋放：game.js 離頁時走訪場景樹釋放幾何與材質，新增部件都必須掛在樹上，各有自己的幾何。
  const owned=new Set(),materials=new Set();
  f.outside.traverse(o=>{if(o.geometry)owned.add(o.geometry);if(o.material)materials.add(o.material)});
  const parts=[...f.feelers,...lips,roller];
  assert.equal(new Set(parts.map(m=>m.geometry)).size,5);
  for(const m of parts){assert.ok(owned.has(m.geometry));assert.ok(materials.has(m.material))}
  assert.equal(f.feelers[0].material,f.shell.children.find(o=>o.isMesh).material,'觸鬚沿用殼的材質，不另建');
  let freed=0;
  for(const m of parts){m.geometry.addEventListener('dispose',()=>freed++)}
  for(const g of owned)g.dispose();
  assert.equal(freed,5);
  // 可見三角面與繪製數。舊值為 results/_base/docs 以同一算法量得（README 記錄 10,538／11,018／10,402／11,362／16,518／18,274）。
  const table=[];
  const row=(name,old,now)=>{table.push(name+' '+old[0]+'→'+now.triangles+' 面 '+old[1]+'→'+now.draws+' 次');return now};
  const charger=createBeetle(false,true);
  charger.update(1,1/60,{});assert.equal(row('直撲待機',[10538,6],cost(charger.root)).triangles,10602);
  charger.update(1,1/60,{charge:.8});assert.equal(row('直撲蓄力',[11018,7],cost(charger.root)).triangles,11082);
  charger.update(1,1/60,{stun:1});assert.equal(row('直撲撞暈',[10538,6],cost(charger.root)).triangles,10602);
  const bloom=createBeetle(false,false);
  bloom.update(1,1/60,{});assert.deepEqual(row('展殼待機',[10402,5],cost(bloom.root)),{triangles:10402,draws:5});
  bloom.update(1,1/60,{attack:.6});assert.deepEqual(row('展殼',[11362,6],cost(bloom.root)),{triangles:11362,draws:6});
  let peak=0;
  for(const [name,x,stone] of lanes){
    const s=slope(x,stone?stone.z+stone.d/2+.341:-37.75);
    s.step(60);
    const push=row('捲瓣甲推花 '+name,stone?[16518,9]:[16550,9],cost(s.group));
    assert.equal(push.triangles,stone?16524:16550);
    let top=push;
    for(let k=0;k<300;k++){s.step();const c=cost(s.group);if(c.triangles>top.triangles)top=c}
    row('捲瓣甲峰值 '+name,stone?[18274,9]:[16550,9],top);
    assert.equal(top.triangles,stone?18346:16550);
    peak=Math.max(peak,top.triangles);
  }
  assert.equal(peak,18346);
  for(const line of table)t.diagnostic(line);
  assert.ok(createPetalBall().root.isGroup);
});
