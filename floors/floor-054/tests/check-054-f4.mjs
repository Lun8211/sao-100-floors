// ai_assisted: true · human_reviewed: true · MIT
// F4 王街槍騎與攻略隊的攻防訊號。只驗顯示層：肩甲與披風、柱上鉤痕、槍托抵地、
// 頭頂雙輪廓、三種盾姿，以及三種隊形的戰鬥序列與動工前逐筆相同。
// 座標、按鍵、HP 與時間都是直接給的（模擬數值），與瀏覽器實走分開。
// F054_DEMO 可改指向另一份 docs/demos/floor-054/（例如動工前的副本），
// F054_F4_RECORD=1 時只印出隊形紀錄，不比對。
import {register} from 'node:module';
import assert from 'node:assert/strict';
import test from 'node:test';
import {createHash} from 'node:crypto';
const demo=new URL(process.env.F054_DEMO??'../../../docs/demos/floor-054/',import.meta.url);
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
const {createBattle}=await import(new URL('combat.js',demo));
const {createRaid}=await import(new URL('raid.js',demo));
const {createLancer}=await import(new URL('lancer.js',demo));
const recording=!!process.env.F054_F4_RECORD;
const round=(x,n=1e6)=>Math.round(x*n)/n;

function fight(size=2,route='raid',{low=true,hz=60,hp=10000,watch}={}){
  const p=new T.Vector3(0,0,.35),g={zone:'boss',stats:{hp_max:hp},hp,p,raidLow:low};
  const group=new T.Group(),record={hits:[],wins:[],wipes:0};
  const fx={note:noop,play:noop,number:noop,mark:noop,
    hurt(d){record.hits.push(d);g.hp-=d},win(o){record.wins.push(o)},wipe(){record.wipes++}};
  const b=createBattle(g,{boss:{group},outside:{group:new T.Group()}},{has:k=>k===route,world:{raidSize:size}},fx);
  b.reset();
  let t=0;
  function tick(seconds=1/hz){
    for(let i=0;i<Math.round(seconds*hz);i++){b.update(t+=1/hz,1/hz);watch?.(b,g)}
  }
  function wait(stage){
    for(let i=0;i<14*hz&&b.stage!==stage;i++)tick();
    assert.equal(b.stage,stage);
  }
  function open(){
    p.set(0,0,.35);b.swap();tick(.3);
    p.set(1.9,0,2);tick(.74);
    assert.equal(b.stage,'stun');p.z=-.9;
  }
  // Same strokes as check-raid.mjs: the player, or a reserve, lands the phase's last blow.
  function finish(assist=false){
    if(assist){tick(.28);b.strike(true);tick(.85);b.strike(true);tick(.57)}
    else{tick(.13);b.strike(false);tick(.48);b.strike(false);tick(.63);b.strike(true)}
    p.set(0,0,5.2);
  }
  function bait(side){
    wait('hook');p.set(side*3.6,0,-.8);b.swap();p.z=3.5;
  }
  const king=group.getObjectByName('Aster, Knight of the Laurel Gate');
  const party=group.getObjectByName('F054 · Vale Companies');
  return {p,g,b,group,record,tick,wait,open,finish,bait,king,party,scar:group.getObjectByName('hook scar'),
    marker:party.children.at(-1),hud:()=>b.hud.raid,get t(){return t}};
}
// The pauldron and bracer are attached just before each weapon.
function rig(king){
  const body=king.children[0],part=(name,back)=>body.children[body.children.indexOf(body.getObjectByName(name))-back];
  const lance=body.getObjectByName('lance'),hook=body.getObjectByName('hook');
  return {body,lance,hook,rear:part('lance',2),near:part('hook',2),
    butt:()=>lance.localToWorld(new T.Vector3(0,-1.93,0)),
    shoulderLine:()=>(part('lance',2).getWorldPosition(new T.Vector3()).y+part('hook',2).getWorldPosition(new T.Vector3()).y)/2};
}
const poses=[.3,.5,.62,.7,.86];
function weaponDigest(){
  const king=createLancer(),{lance,hook}=rig(king.root),hash=createHash('sha256');
  king.root.position.z=-4;
  for(const move of ['thrust','hook'])for(const phase of [2,3])for(const progress of poses){
    king.update(1.3,1/60,{move,phase,progress});
    for(const [part,at] of [[lance,[0,5.28,0]],[lance,[0,-1.93,0]],[hook,[0,.48,0]],[king.blade,[-.37,1.72,0]]]){
      hash.update(part.localToWorld(new T.Vector3(...at)).toArray().map(v=>v.toFixed(9)).join());
    }
  }
  king.dispose();
  return hash.digest('hex').slice(0,16);
}

// Recorded from the untouched copy (results/_base) with F054_F4_RECORD=1.
const GOLD=JSON.parse(`{
"weapons":"1ecc71b113f8613a",
"2 player":[["stage","yield",null,0,0,0],["stage","dash",null,0,0,0],["stage","stun",null,5.6,1,0],["damage",2240,2240,0],["damage",2240,4480,0],["stage","guard",null,0,1,0],["damage",3920,8400,0],["stage","thrust",1,0,1,0],["hit","thrust",1,0.674741,false,0,[1],[[1,2015,11429]]],["stage","hook",-1,0,1,0],["stage","caught",null,0,1,1],["hit","hook",-1,-1.010073,false,0,[],[]],["stage","ready",null,0,1,1],["stage","yield",null,0,1,1],["stage","dash",null,0,1,1],["stage","stun",null,6.6,2,1],["damage",2240,10640,0],["damage",2240,12880,0],["stage","guard",null,0,2,1],["damage",3920,16800,0],["stage","hook",-1,0,2,1],["stage","caught",null,0,2,2],["hit","hook",-1,1.010073,false,0,[],[]],["stage","ready",null,0,2,2],["aid",4000,2,0,3,2],["stage","yield",null,0,2,2],["stage","dash",null,0,2,2],["stage","stun",null,5.6,3,2],["damage",2240,19040,0],["damage",2240,21280,0],["end",[{"size":2,"playerLast":true,"exp":2300,"playerDamage":25200,"aiDamage":0,"lastName":"你"}],[],0]],
"6 player":[["stage","yield",null,0,0,0],["stage","dash",null,0,0,0],["stage","stun",null,5.6,1,0],["damage",2240,2240,0],["damage",2240,4480,0],["stage","guard",null,0,1,0],["damage",3920,8400,0],["stage","thrust",3,0,1,0],["hit","thrust",3,0.691166,false,0,[3],[[3,2015,6385]]],["stage","hook",-1,0,1,0],["stage","caught",null,0,1,1],["hit","hook",-1,-1.010073,false,0,[2],[[2,2700,5700]]],["stage","ready",null,0,1,1],["stage","yield",null,0,1,1],["stage","dash",null,0,1,1],["stage","stun",null,6.6,2,1],["damage",2240,10640,0],["damage",2240,12880,0],["stage","guard",null,0,2,1],["damage",3920,16800,0],["stage","hook",-1,0,2,1],["stage","caught",null,0,2,2],["hit","hook",-1,1.010073,false,0,[3],[[3,2700,3685]]],["stage","ready",null,0,2,2],["aid",6500,2,1,4,6],["stage","yield",null,0,2,2],["stage","dash",null,0,2,2],["stage","stun",null,5.6,3,2],["damage",2240,19040,0],["damage",2240,21280,0],["end",[{"size":6,"playerLast":true,"exp":2300,"playerDamage":25200,"aiDamage":0,"lastName":"你"}],[],0]],
"6 ally":[["stage","yield",null,0,0,0],["stage","dash",null,0,0,0],["stage","stun",null,5.6,1,0],["damage",2240,2240,0],["damage",2240,4480,0],["stage","guard",null,0,1,0],["damage",3920,8400,0],["stage","thrust",3,0,1,0],["hit","thrust",3,0.691166,false,0,[3],[[3,2015,6385]]],["stage","hook",-1,0,1,0],["stage","caught",null,0,1,1],["hit","hook",-1,-1.010073,false,0,[2],[[2,2700,5700]]],["stage","ready",null,0,1,1],["stage","yield",null,0,1,1],["stage","dash",null,0,1,1],["stage","stun",null,6.6,2,1],["damage",4160,12560,0],["damage",4160,16720,0],["stage","guard",null,0,2,1],["damage",80,16720,80],["stage","hook",-1,0,2,1],["stage","caught",null,0,2,2],["hit","hook",-1,1.010073,false,0,[3],[[3,2700,3685]]],["stage","ready",null,0,2,2],["aid",6500,2,1,4,6],["stage","yield",null,0,2,2],["stage","dash",null,0,2,2],["stage","stun",null,5.6,3,2],["damage",4160,20880,80],["damage",4160,25040,80],["end",[{"size":6,"playerLast":false,"exp":1987,"playerDamage":25040,"aiDamage":160,"lastName":"第1隊 · 4"}],[],0]],
"36 player":[["stage","yield",null,0,0,0],["stage","dash",null,0,0,0],["stage","stun",null,5.6,1,0],["damage",2240,2240,0],["damage",2240,4480,0],["stage","guard",null,0,1,0],["damage",3920,8400,0],["stage","thrust",7,0,1,0],["hit","thrust",7,0.691166,false,0,[7],[[7,2015,6385]]],["stage","hook",-1,0,1,0],["stage","caught",null,0,1,1],["hit","hook",-1,-1.010073,false,0,[6,8],[[6,2700,5700],[8,2700,5700]]],["stage","ready",null,0,1,1],["stage","yield",null,0,1,1],["stage","dash",null,0,1,1],["stage","stun",null,6.6,2,1],["damage",2240,10640,0],["damage",2240,12880,0],["stage","guard",null,0,2,1],["damage",3920,16800,0],["stage","hook",-1,0,2,1],["stage","caught",null,0,2,2],["hit","hook",-1,1.010073,false,0,[3],[[3,2700,5700]]],["stage","ready",null,0,2,2],["aid",6500,2,1,19,36],["stage","yield",null,0,2,2],["stage","dash",null,0,2,2],["stage","stun",null,5.6,3,2],["damage",2240,19040,0],["damage",2240,21280,0],["end",[{"size":36,"playerLast":true,"exp":2300,"playerDamage":25200,"aiDamage":0,"lastName":"你"}],[],0]],
"36 ally":[["stage","yield",null,0,0,0],["stage","dash",null,0,0,0],["stage","stun",null,5.6,1,0],["damage",2240,2240,0],["damage",2240,4480,0],["stage","guard",null,0,1,0],["damage",3920,8400,0],["stage","thrust",7,0,1,0],["hit","thrust",7,0.691166,false,0,[7],[[7,2015,6385]]],["stage","hook",-1,0,1,0],["stage","caught",null,0,1,1],["hit","hook",-1,-1.010073,false,0,[6,8],[[6,2700,5700],[8,2700,5700]]],["stage","ready",null,0,1,1],["stage","yield",null,0,1,1],["stage","dash",null,0,1,1],["stage","stun",null,6.6,2,1],["damage",4160,12560,0],["damage",4160,16720,0],["stage","guard",null,0,2,1],["damage",80,16720,80],["stage","hook",-1,0,2,1],["stage","caught",null,0,2,2],["hit","hook",-1,1.010073,false,0,[3],[[3,2700,5700]]],["stage","ready",null,0,2,2],["aid",6500,2,1,19,36],["stage","yield",null,0,2,2],["stage","dash",null,0,2,2],["stage","stun",null,5.6,3,2],["damage",4160,20880,80],["damage",4160,25040,80],["end",[{"size":36,"playerLast":false,"exp":1987,"playerDamage":25040,"aiDamage":160,"lastName":"第1隊 · 4"}],[],0]]
}`);

// One attack script for every formation: relief draws the first lance, both posts
// are baited, a low-health call is answered, and the last blow goes to either side.
function replay(size,assist,low=true){
  const log=[];let serial=0,stage='',ratio=1;
  const a=fight(size,'teach',{low,watch(b){
    const h=b.hud;
    if(!h)return;
    if(b.stage!==stage){stage=b.stage;log.push(['stage',stage,h.raid.lockedId,h.window,h.passes,h.caught])}
    const hit=h.raid.lastHit;
    if(hit&&hit.serial!==serial){
      serial=hit.serial;
      log.push(['hit',hit.move,hit.id,round(hit.aim),hit.exposed,hit.loss,h.raid.victims,hit.allies.map(m=>[m.id,m.loss,m.hp])]);
    }
    if(h.ratio!==ratio){log.push(['damage',Math.round((ratio-h.ratio)*25200),h.raid.playerDamage,h.raid.aiDamage]);ratio=h.ratio}
  }});
  const {b,g,tick,wait,open,finish,bait,record,hud}=a;
  open();finish();b.recover();wait('thrust');tick(1.7);
  bait(-1);tick(2);wait('ready');open();finish(assist&&size>2);
  bait(1);tick(2);wait('ready');
  g.hp=4000;tick(2.5);log.push(['aid',g.hp,hud().saves,hud().heals,hud().supply,hud().alive]);
  open();finish(assist&&size>2);tick(2.5);
  log.push(['end',record.wins,record.hits,record.wipes]);
  b.dispose();
  return JSON.parse(JSON.stringify(log));
}
const formations=[[2,false],[6,false],[6,true],[36,false],[36,true]];

if(recording)test('印出隊形回歸紀錄',()=>{
  const out={weapons:weaponDigest()};
  for(const [size,assist] of formations)out[size+(assist?' ally':' player')]=replay(size,assist);
  console.log('F4-RECORD '+JSON.stringify(out));
});
else{

test('F4.1 直刺後肩上提、鉤掃側身展肩；肩甲與披風不進武器鏈，握點與端點和動工前相同',()=>{
  const king=createLancer(),{rear,near,body}=rig(king.root);
  const cape=body.children[1].geometry.attributes.position;
  const rest=(move,progress)=>{
    king.update(1.3,1/60,{move,phase:2,progress});
    return {rear:rear.position.clone(),near:near.position.clone(),cloth:cape.array.slice()};
  };
  const idle=rest('thrust',0),thrust=rest('thrust',.5),hook=rest('hook',.5);
  assert.ok(thrust.rear.y-idle.rear.y>=.2,'the rear shoulder climbs');
  assert.ok(thrust.rear.y-idle.rear.y>3*Math.abs(thrust.rear.x-idle.rear.x),'thrust reads as a lift');
  assert.ok(thrust.near.y<idle.near.y,'the front shoulder dips to tilt the line');
  assert.ok(hook.near.x-idle.near.x>=.15,'the hook shoulder opens sideways');
  assert.ok(hook.near.x-idle.near.x>2*Math.abs(hook.near.y-idle.near.y),'hook reads as a spread');
  // Both are back on the body by the contact frame, so the strike itself is unchanged.
  for(const move of ['thrust','hook']){
    const hit=rest(move,.7);
    assert.ok(hit.rear.distanceTo(idle.rear)<1e-9&&hit.near.distanceTo(idle.near)<.02,move);
  }
  // Cloak: the lance-side half is carried up, and its hem arrives after the collar.
  let lifted=0;
  for(let i=0;i<cape.count;i++)if(idle.cloth[3*i]<-.5&&thrust.cloth[3*i+1]-idle.cloth[3*i+1]>.03)lifted++;
  assert.ok(lifted>40,'cloak follows the shoulder: '+lifted);
  king.dispose();
  assert.equal(weaponDigest(),GOLD.weapons);
});

for(const hz of [30,60,120])test('F4.1 '+hz+' Hz 直刺 8 × 2.6 m、鉤掃 5.6 m，皆在 70% 判定，肩部曲線只看進度',()=>{
  const aim=Math.atan2(-4.65,2.92);
  const inside=[[1.29,3.99],[5.59*Math.sin(aim),-4+5.59*Math.cos(aim)]];
  const outside=[[1.31,3.99],[5.61*Math.sin(aim),-4+5.61*Math.cos(aim)]];
  for(const [spots,losses] of [[inside,[3250,2700]],[outside,[]]]){
    const a=fight(2,'raid',{hz,hp:13444}),{b,p,tick,wait,open,record}=a,{rear}=rig(a.king);
    open();b.strike(true);tick(.63);b.strike(true);tick(.63);b.strike(true);
    for(const [i,move] of ['thrust','hook'].entries()){
      p.set(spots[i][0],0,spots[i][1]);wait(move);
      const start=a.t,serial=a.hud().lastHit?.serial??0,expected=(move==='hook'?2.8:2.4)*.7;
      let peak=0;
      while((a.hud().lastHit?.serial??0)===serial){tick();peak=Math.max(peak,rear.position.y-1.483)}
      const elapsed=a.t-start;
      assert.ok(elapsed>=expected-1e-6&&elapsed<=expected+1/hz+1e-6,move+' landed at '+elapsed);
      // Sampled at any rate, the wind-up peaks at the same height.
      if(move==='thrust')assert.ok(Math.abs(peak-.26)<.004,'peak '+peak);
    }
    assert.deepEqual(record.hits,losses);
    b.dispose();
  }
});

test('F4.2 左右柱鉤痕方向不同，只在 caught 期間短暫出現，不在地面也不是紅色',()=>{
  const seen={};
  for(const side of [-1,1]){
    const a=fight(2,'raid',{hp:13444}),{b,tick,wait,open,finish,bait,scar}=a;
    open();finish();
    if(side>0){wait('ready');open();finish()}
    assert.equal(scar.visible,false);
    bait(side);
    while(b.stage==='hook'){assert.equal(scar.visible,false,'no mark before the catch');tick()}
    assert.equal(b.stage,'caught');assert.equal(b.hud.caught,1);
    assert.equal(scar.visible,true);assert.equal(scar.userData.side,side);
    assert.equal(scar.position.x,side*4.65);assert.equal(scar.position.z,-1.08);
    scar.geometry.computeBoundingBox();
    const box=scar.geometry.boundingBox,c=scar.material.color;
    assert.ok(box.min.y>.75&&box.max.y<1.5,'chest height on the post, never the floor');
    assert.ok(Math.max(Math.abs(box.min.x),Math.abs(box.max.x),Math.abs(box.min.z),Math.abs(box.max.z))<.67,'hugs the post');
    assert.ok(c.g>.8&&c.b>.5,'pale stone, not the warning red');
    // Slope of each cut: rise over the distance travelled round the post.
    const q=scar.geometry.attributes.position,slopes=[];
    for(let cut=0;cut<3;cut++){
      const u=new T.Vector3().fromBufferAttribute(q,cut*6),v=new T.Vector3().fromBufferAttribute(q,(7*3+cut)*6+5);
      slopes.push(Math.abs(u.y-v.y)/Math.hypot(u.x-v.x,u.z-v.z));
    }
    seen[side]=slopes;
    let frames=0;
    while(b.stage==='caught'){frames++;tick()}
    assert.ok(frames/60<=1.65+1/60+1e-9,'brief: '+frames/60+' s');
    assert.equal(b.stage,'ready','a caught hook ends the chain, including the twin thrusts');
    assert.equal(scar.visible,false);
    open();assert.equal(b.hud.window,side<0?6.6:5.6);
    b.dispose();
    assert.equal(scar.parent,null);
  }
  assert.ok(Math.max(...seen[-1])<.9,'left: long shallow drags '+seen[-1]);
  assert.ok(Math.min(...seen[1])>1.5,'right: steep chops '+seen[1]);
});

test('F4.2 未退離扇面、未喊退都不留成功痕；誘鉤中重設不殘留',()=>{
  for(const [lure,leave] of [[true,false],[false,true],[false,false]]){
    const a=fight(2,'raid',{hp:13444}),{b,p,tick,wait,open,finish,scar,record}=a;
    open();finish();wait('hook');p.set(-3.6,0,-.8);
    if(lure)b.swap();
    if(leave)p.z=3.5;
    for(let i=0;i<360;i++){tick();assert.equal(scar.visible,false)}
    assert.equal(b.hud.caught,0);
    assert.deepEqual(record.hits,leave?[]:[2700]);
    wait('ready');open();assert.equal(b.hud.window,5.6);
    b.dispose();
  }
  const a=fight(2,'raid',{hp:13444}),{b,tick,open,finish,bait,scar}=a;
  open();finish();bait(-1);tick(2.2);
  assert.equal(b.stage,'caught');assert.equal(scar.visible,true);
  b.reset();
  assert.equal(scar.visible,false);
  assert.equal(a.king.getObjectByName('hook blade').position.length(),0);
  tick(.5);assert.equal(scar.visible,false);
  b.dispose();
});

test('F4.3 破甲最後一段槍托抵地、肩線回升；5.6 與 6.6 秒同一相對進度，臨界幀可攻擊，結束後回護甲',()=>{
  const king=createLancer(),r=rig(king.root);
  const at=progress=>{
    king.update(1.3,1/60,{move:'stun',progress});
    return {butt:r.butt().y,line:r.shoulderLine()};
  };
  const mid=at(.5),planted=at(.9),leaving=at(.999);
  assert.ok(mid.butt>.3,'carried while he is down: '+mid.butt);
  assert.ok(Math.abs(planted.butt)<.02,'butt on the floor: '+planted.butt);
  assert.ok(planted.line-mid.line>.15,'shoulder line climbs: '+(planted.line-mid.line));
  assert.ok(leaving.butt>.3,'lifted again as he stands');
  king.dispose();
  for(const window of [5.6,6.6]){
    const a=fight(2,'raid',{hp:13444}),{b,p,tick,wait,open,finish,bait}=a,pose=rig(a.king);
    if(window>6){open();finish();bait(-1);tick(2);wait('ready')}
    open();assert.equal(b.hud.window,window);
    const frames=Math.round(window*60);
    tick(window*.9-(a.t%1e-9));
    assert.ok(Math.abs(pose.butt().y)<.03,window+' s window plants at 90%: '+pose.butt().y);
    // The window is the existing one: the last stunned frame still takes a hit.
    while(b.stage==='stun'&&b.hud.window-0>0){
      const left=b.hud.cue.match(/([\d.]+) s$/)?.[1];
      if(left==='0.0')break;
      tick();
    }
    let last=0;
    for(let i=0;i<frames&&b.stage==='stun';i++){last=b.hud.ratio;p.set(1.9,0,-.9);b.strike(false);assert.ok(b.hud.ratio<last,'open until the last frame');tick()}
    assert.notEqual(b.stage,'stun');assert.equal(b.hud.armored,true);
    const sealed=b.hud.ratio;
    b.strike(true);assert.equal(b.hud.ratio,sealed);
    assert.ok(pose.butt().y>.3,'no planted lance outside the break');
    b.dispose();
  }
});

test('F4.3 尚未換手時誘鉤成功只扣住短鉤：不跪地、不抵槍、護甲仍在',()=>{
  const a=fight(2,'raid',{hp:13444}),{b,p,tick,open,finish,bait}=a,pose=rig(a.king);
  open();finish();bait(-1);tick(2);
  assert.equal(b.stage,'caught');
  const standing=pose.body.position.y;
  for(let i=0;i<60&&b.stage==='caught';i++){
    assert.ok(pose.body.position.y>1.6,'not kneeling');
    assert.ok(pose.butt().y>.3,'lance not planted');
    assert.equal(b.hud.armored,true);
    const ratio=b.hud.ratio;p.set(0,0,-1);b.strike(true);assert.equal(b.hud.ratio,ratio);p.set(-3.6,0,3.5);
    tick();
  }
  assert.ok(standing>1.6);
  b.dispose();
});

for(const size of [2,6,36])test('F4.4 '+size+' 人 鎖定是倒錐、援護是菱形；瞄玩家或柱角時鎖定輪廓不落在隊友頭上',()=>{
  // Lance drawn by the relief: spike over the locked knight, fixed on the warned line.
  let a=fight(size),{b,p,g,tick,wait,open,finish,marker,hud}=a;
  open();finish();b.recover();wait('thrust');
  const warning=a.group.getObjectByName('ground-warn'),{lockedId,aim}=hud();
  assert.ok(lockedId>0);
  assert.equal(marker.visible,true);assert.equal(marker.userData.kind,'lock');
  const spike=marker.geometry,amber=marker.material.color.getHex();
  for(let i=0;i<90;i++){
    tick();
    assert.equal(marker.userData.kind,'lock');
    assert.ok(Math.abs(Math.atan2(marker.position.x,marker.position.z+4)-aim)<1e-6,'spike stays on the warned line');
    assert.ok(Math.abs(warning.rotation.y+Math.PI/2-aim)<1e-7);
  }
  b.dispose();
  // Lance on the player while relief runs in: diamond on the relief, warning unmoved.
  ({b,p,g,tick,wait,open,finish,marker,hud}=a=fight(size));
  open();finish();p.set(0,0,.35);b.crystal();wait('thrust');
  assert.equal(hud().lockedId,0);assert.equal(marker.visible,false);assert.equal(marker.userData.kind,null);
  const fixed=hud().aim,ground=a.group.getObjectByName('ground-warn');
  g.hp=7000;b.recover();tick();
  assert.equal(marker.visible,true);assert.equal(marker.userData.kind,'aid');
  assert.notEqual(marker.geometry,spike);assert.notEqual(marker.material.color.getHex(),amber);
  const from=marker.position.clone();
  for(let i=0;i<60;i++){
    tick();
    assert.equal(marker.userData.kind,'aid','never the lock outline on a teammate');
    assert.equal(hud().lockedId,0);assert.equal(hud().aim,fixed);
    assert.ok(Math.abs(ground.rotation.y+Math.PI/2-fixed)<1e-7);
  }
  if(size>2)assert.ok(Math.hypot(marker.position.x-from.x,marker.position.z-from.z)>1,'the relief moved, the warning did not');
  b.dispose();
  // Hook on the post with relief active: nobody is marked.
  ({b,p,g,tick,wait,open,finish,marker,hud}=a=fight(size));
  open();finish();wait('hook');g.hp=7000;b.recover();
  for(let i=0;i<60;i++){
    tick();
    assert.equal(hud().lockedId,-1);assert.equal(hud().rescue,true);
    assert.equal(marker.visible,false);assert.equal(marker.userData.kind,null);
  }
  b.dispose();
});

// Instance k of every part belongs to members[k+1] while nobody stands within 0.8 m of the hero.
function squad(size=6){
  const p=new T.Vector3(0,0,5),g={p,hp:13444,stats:{hp_max:13444}};
  const group=new T.Group(),boss=new T.Vector3(0,0,-4);
  const r=createRaid(group,g,{wipe:noop,play:noop,note:noop,number:noop},boss,()=>'Oak');
  r.reset(size,new T.Vector3(-.92,0,3.6));
  const party=group.getObjectByName('F054 · Vale Companies');
  const [torso,,,shield,thigh]=party.children,m=new T.Matrix4(),n=new T.Matrix4();
  let t=0,danger=()=>false;
  const signal={covers:(x,z)=>danger(x,z)};
  const step=(seconds,move='ready')=>{for(let i=0;i<Math.round(seconds*60);i++)r.step(t+=1/60,1/60,move,t,signal,noop)};
  const still=at=>r.step(at,0,'ready',at,signal,noop);
  const spot=id=>{torso.getMatrixAt(id-2,m);return new T.Vector3().setFromMatrixPosition(m)};
  // Shield attitude relative to the wearer's own cuirass.
  const guard=id=>{
    torso.getMatrixAt(id-2,m);shield.getMatrixAt(id-2,n);
    return new T.Quaternion().setFromRotationMatrix(m.invert().multiply(n));
  };
  const stride=id=>{thigh.getMatrixAt(2*(id-2),m);return new T.Euler().setFromRotationMatrix(m,'YXZ').x};
  // Hip swing of both legs. Breathing still moves a kneeling body, striding must not.
  const legs=id=>[0,1].map(k=>{thigh.getMatrixAt(2*(id-2)+k,m);return round(new T.Euler().setFromRotationMatrix(m,'YXZ').x,1e9)});
  return {r,g,p,party,step,still,spot,guard,stride,legs,torso,cover(f){danger=f},dispose:()=>r.dispose()};
}
function cadence(s,id){
  // Sign changes of the stride over two seconds of a frozen walk, and its swing.
  const xs=Array.from({length:240},(_,i)=>{s.still(10+i/120);return s.stride(id)});
  const mean=xs.reduce((a,b)=>a+b)/xs.length;
  let turns=0;
  for(let i=1;i<xs.length;i++)if((xs[i]-mean)*(xs[i-1]-mean)<0)turns++;
  return {turns,swing:Math.max(...xs)-Math.min(...xs)};
}

test('F4.5 後撤 2.6 秒、貼近玩家收盾、掩護和接槍時，盾面和鑲邊不穿過頭盔、盔飾',()=>{
  const s=squad(),[body,cloth,,arm]=s.party.children;
  function triangles(mesh){
    const pos=mesh.geometry.attributes.position,faces=[];
    for(let i=0;i<pos.count;i+=3)faces.push([0,1,2].map(j=>new T.Vector3().fromBufferAttribute(pos,i+j)));
    return faces;
  }
  // Cuirass geometry includes the helmet. Plume bars are on the cloak batch.
  const helmet=[...triangles(body).filter(t=>t.some(v=>v.y>.5)),
    ...triangles(cloth).filter(t=>t.some(v=>v.y>.6))];
  // Eight panels, eight rim bars and four bars of trim at the end of arm(1).
  const shield=triangles(arm).slice(-(8+12*8));
  assert.ok(helmet.length&&shield.length===104);
  const box=new T.Box3().setFromPoints(helmet.flat()),bounds=new T.Box3();
  const ray=new T.Ray(),point=new T.Vector3(),a=new T.Matrix4(),b=new T.Matrix4();
  function crosses(edges,face){
    return edges.some((p,i)=>{
      ray.origin.copy(p);
      const length=ray.direction.subVectors(edges[(i+1)%3],p).length();
      ray.direction.normalize();
      return ray.intersectTriangle(...face,false,point)&&p.distanceTo(point)<=length+1e-8;
    });
  }
  function clear(i,d,id=4){
    body.getMatrixAt(id-2,a);arm.getMatrixAt(id-2,b);
    const relative=a.invert().multiply(b);
    for(const panel of shield){
      const face=panel.map(p=>p.clone().applyMatrix4(relative));
      if(!bounds.setFromPoints(face).intersectsBox(box))continue;
      for(const h of helmet){
        assert.ok(!crosses(h,face)&&!crosses(face,h),'shield clipped helmet on frame '+i+' distance '+d);
      }
    }
  }
  s.step(1/60);
  const p=s.spot(4);
  s.r.damageCohort({covers:(x,z)=>Math.hypot(x-p.x,z-p.z)<.01},100,'thrust');
  assert.deepEqual(s.r.hud().victims,[4]);
  for(let i=1;i<=156;i++){
    s.step(1/60);clear(i,'far');
    const at=s.spot(4);
    for(const d of [1,1.4,1.8,2.2]){
      s.p.set(at.x+d,0,at.z);s.still((i+1)/60);clear(i,d);
    }
    s.p.set(0,0,5);
  }
  s.g.hp=4000;
  for(let i=1;i<=84;i++){
    s.step(1/60);clear(i,'cover',3);clear(i,'tending',2);
  }
  s.r.begin('thrust',2,{x:-4.65,z:-1.08});
  assert.equal(s.r.hud().lockedId,3);
  for(let i=1;i<=105;i++){s.step(1/60,'thrust');clear(i,'cover + locked',3)}
  s.r.reset(6,new T.Vector3(-.92,0,3.6));
  s.g.hp=s.g.stats.hp_max;
  s.r.begin('guard',2,{x:-4.65,z:-1.08});
  s.r.begin('thrust',2,{x:-4.65,z:-1.08});
  assert.equal(s.r.hud().lockedId,2);
  for(let i=1;i<=105;i++){s.step(1/60,'thrust');clear(i,'locked',2)}
  s.dispose();
});

test('F4.5 後撤、掩護、救援各有盾面角度與步態，近身讓出主角，倒下不再邁步',()=>{
  const s=squad(6),{r,g,p}=s;
  g.hp=4000;s.step(1/60);
  assert.equal(r.hud().saves,1);
  // id 3 answers on the right wing and id 2 brings the dressing: both are on the move.
  const run={cover:cadence(s,3),tend:cadence(s,2)};
  // The lance locks the relief, which holds its ground. The dressing waits out the red zone.
  s.cover((x,z)=>Math.hypot(x-p.x,z-p.z)<.1);
  r.begin('thrust',2,{x:-4.65,z:-1.08});
  s.step(3,'thrust');
  assert.equal(r.hud().heals,0);assert.equal(r.hud().supply,5);
  const base=s.guard(5),cover=s.guard(3),tend=s.guard(2);
  assert.ok(Math.hypot(s.spot(2).x-p.x,s.spot(2).z-p.z)<2.4,'the dressing has arrived');
  assert.ok(s.spot(2).y<s.spot(5).y-.15,'and kneels beside the patient');
  assert.ok(s.spot(3).y<s.spot(5).y-.05,'the cover braces low');
  // A reserve is clipped by the lance and falls back.
  const hurt=s.spot(4);
  s.cover((x,z)=>Math.hypot(x-hurt.x,z-hurt.z)<.1);
  r.damageCohort({covers:(x,z)=>Math.hypot(x-hurt.x,z-hurt.z)<.1},100,'thrust');
  assert.deepEqual(r.hud().victims,[4]);
  s.cover(()=>false);s.step(.3,'thrust');
  assert.equal(r.hud().retreating,1);
  const back=s.guard(4);
  run.back=cadence(s,4);
  const all={base,cover,tend,back},names=Object.keys(all);
  for(const [i,u] of names.entries())for(const v of names.slice(i+1)){
    assert.ok(all[u].angleTo(all[v])>.25,u+' / '+v+' shields read alike: '+all[u].angleTo(all[v]));
  }
  assert.ok(run.cover.turns<run.tend.turns&&run.tend.turns<run.back.turns,'shuffle, run, quick step: '+JSON.stringify(run));
  assert.ok(run.back.swing<.8*run.tend.swing&&run.cover.swing<.8*run.tend.swing,'short steps for both guards');
  // Beside the hero the raised shield comes back down, and at arm's length the knight is hidden.
  p.set(s.spot(4).x+1,0,s.spot(4).z);s.still(20);
  assert.ok(s.guard(4).angleTo(base)<.25,'shield lowered next to the hero');
  const shown=s.torso.count;
  p.set(s.spot(4).x+.5,0,s.spot(4).z);s.still(20);
  assert.equal(s.torso.count,shown-1);
  s.dispose();

  // Cut down mid-stride: the stale speed must not keep the legs walking.
  const d=squad(6);
  d.g.hp=9000;d.r.recover();d.step(.2);
  const moving=d.spot(3);
  d.r.damageCohort({covers:(x,z)=>Math.hypot(x-moving.x,z-moving.z)<.1},18000,'thrust');
  assert.equal(d.r.hud().alive,5);
  d.still(30);const one=d.legs(3);
  d.still(30.13);assert.deepEqual(d.legs(3),one,'a fallen knight does not walk');
  d.still(30);const walker=d.legs(2);
  d.still(30.13);assert.notDeepEqual(d.legs(2),walker,'the living still do');
  d.dispose();
});

for(const size of [2,6,36])test('F4.5 '+size+' 人 紅區內不補血、補給只扣一次；高低畫質的存活、補給、受擊名單相同',()=>{
  const supply=2+size/2;
  function run(low){
    const {b,p,g,tick,wait,open,finish,hud,record}=fight(size,'raid',{low}),trace=[];
    open();finish();p.set(0,0,.35);b.crystal();wait('thrust');
    g.hp=7000;b.recover();tick(1.53);
    assert.equal(hud().heals,0);assert.equal(hud().supply,supply);assert.equal(g.hp,7000);
    trace.push(hud());
    tick(.19);assert.deepEqual(record.hits,[3250]);
    p.z=5;tick(.82);
    assert.equal(hud().heals,1);assert.equal(hud().supply,supply-1);assert.equal(g.hp,6250);
    trace.push(hud());
    tick(3);
    assert.equal(hud().heals,1);assert.equal(hud().supply,supply-1);
    // A second call draws the next lance on to the relief, who is hit and retreats.
    wait('ready');open();finish();wait('hook');tick(2);b.recover();wait('thrust');
    const drawn=hud().lockedId;
    assert.ok(drawn>0);tick(1.75);
    assert.ok(hud().victims.includes(drawn));assert.ok(hud().retreating>0);
    trace.push(hud());tick(2);trace.push(hud());
    b.dispose();
    return {trace,record,hp:g.hp};
  }
  const low=run(true),high=run(false);
  assert.deepEqual(low,high);
  assert.equal(low.trace.at(-1).alive,size);
});

for(const [size,assist] of formations)test('F4.6 '+size+' 人'+(assist?'隊友':'玩家')+'尾刀 同一攻擊序列與動工前逐筆相同（鎖定、受擊、破甲、有效傷害、尾刀）',()=>{
  const key=size+(assist?' ally':' player'),log=replay(size,assist);
  assert.deepEqual(log,GOLD[key]);
  // The record itself must contain what it claims to guard.
  const end=log.at(-1)[1][0];
  assert.equal(end.playerLast,!assist);assert.equal(end.size,size);
  assert.equal(end.playerDamage+end.aiDamage,25200);
  assert.equal(end.exp,Math.round(2000*end.playerDamage/25200*(assist?1:1.15)));
  assert.equal(log.filter(e=>e[0]==='stage'&&e[1]==='stun').length,3,'three breaks');
  assert.deepEqual(log.filter(e=>e[0]==='stage'&&e[1]==='stun').map(e=>e[3]),[5.6,6.6,5.6]);
  assert.ok(log.some(e=>e[0]==='hit'&&e[2]>0&&e[6].includes(e[2])),'a locked teammate was the one hit');
  assert.deepEqual(replay(size,assist,false),log,'full-rate animation changes nothing');
});

test('F4.6 團滅後重試：上一輪的頭頂標記、暗化與隊員姿勢不殘留',()=>{
  const p=new T.Vector3(),g={p,hp:13444,stats:{hp_max:13444}};
  let wipes=0;
  const group=new T.Group(),signal={covers:()=>false};
  const r=createRaid(group,g,{wipe(){wipes++},play:noop,note:noop,number:noop},new T.Vector3(0,0,-4),()=>'Oak');
  const party=group.getObjectByName('F054 · Vale Companies'),marker=party.children.at(-1);
  r.reset(36,new T.Vector3(-.92,0,3.6));r.recover();
  r.begin('thrust',2,{x:-4.65,z:-1.08});r.step(1,1/60,'thrust',.1,signal,noop);
  assert.equal(marker.visible,true);assert.equal(marker.userData.kind,'lock');
  assert.ok(party.children[0].count>30);
  for(let i=0;i<2;i++)r.damageCohort({covers:()=>true},18000,'thrust');
  assert.equal(wipes,1);
  r.reset(36,new T.Vector3(-.92,0,3.6));
  assert.equal(party.visible,false);
  assert.equal(marker.visible,false);assert.equal(marker.userData.kind,null);
  for(const part of party.children.slice(0,-1)){assert.equal(part.count,0);assert.equal(part.visible,false)}
  r.step(2,1/60,'ready',.1,signal,noop);
  assert.equal(party.visible,true);assert.equal(marker.visible,false);
  assert.equal(party.children[0].material.color.r,1,'steel is no longer dimmed for a lock');
  assert.equal(r.hud().alive,36);assert.equal(r.hud().lockedId,null);assert.deepEqual(r.hud().victims,[]);
  r.dispose();assert.equal(group.children.length,0);
});

}
