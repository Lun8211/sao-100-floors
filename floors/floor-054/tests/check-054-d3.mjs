// MIT · ai_assisted: true · human_reviewed: true
// D3 街上人物的視線、招呼和停步。固定步長 1/60 s 的模擬量測：座標、時間與主角位置都是手設，
// 不是玩家實走。NPC 的 root 朝向照 game.js 的規則寫入（3.8 m 內指向主角）。
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {register} from 'node:module';

const three=new URL('../../../docs/demos/floor-041/three.module.min.js',import.meta.url);
register('data:text/javascript,'+encodeURIComponent(`
  export async function resolve(name,ctx,next){
    return name==='three'?{url:${JSON.stringify(three.href)},shortCircuit:true}:next(name,ctx);
  }
`));
const T=await import('three');
const {createActor}=await import('../../../docs/demos/floor-054/actors.js');

const dt=1/60, REPLY=1.58;   // game.js: reply(a) 為 greeting 1.77 → .19
const V=()=>new T.Vector3();
const bone=(a,n)=>a.root.getObjectByName(n);
const world=(a,n)=>bone(a,n).getWorldPosition(V());
const wrap=a=>Math.atan2(Math.sin(a),Math.cos(a));
function stage(...kinds){
  const scene=new T.Scene(), cast=kinds.map(k=>createActor(k));
  for(const a of cast)scene.add(a.root);
  return {scene,cast,end(){for(const a of cast)a.dispose()}};
}
// 拳心在頭骨座標的位置（頭骨縮放 .8，換回綁定尺寸）。
function fist(a,side='Right'){
  const hand=bone(a,side+'Hand');
  return bone(a,'Head').worldToLocal(hand.localToWorld(V().set(0,-.06,.03)));
}

test('D3.2 小雨、舟、樫的揮手高度、收手節奏與停頓各不相同，仍在同一個回禮時限內',t=>{
  const got={};
  for(const kind of ['partner','zhou','oak']){
    const {scene,cast:[a],end}=stage(kind);
    let rest=0,peak=-9,reach=0,back=null,moves=0,last=0,prev=0,frozen=0,face=9;
    for(let f=0;f<60*4;f++){
      const time=f*dt, since=time-1;
      a.update(time,dt,{talk:since>=0&&since<REPLY,sheathed:true});scene.updateMatrixWorld(true);
      const hand=world(a,'RightHand'), neck=world(a,'Head');
      if(f===50)rest=hand.y;
      if(since<0)continue;
      peak=Math.max(peak,hand.y-neck.y);if(Math.abs(since-.6)<dt/2)reach=Math.abs(hand.x);
      if(since>.5&&back===null&&hand.y<rest+.05)back=since;
      const vx=hand.x-prev;prev=hand.x;
      if(since>.3&&since<.75&&Math.abs(vx)>2e-4&&Math.sign(vx)!==Math.sign(last)){moves++;last=vx}
      if(since>1.02&&since<1.25)frozen=Math.max(frozen,Math.abs(vx));
      const p=fist(a);face=Math.min(face,Math.hypot(p.x/.118,(p.y-.09)/.15,p.z/.125));
    }
    got[kind]={peak,reach,back,moves,frozen,face};
    t.diagnostic(`${kind} 手高於頸 ${peak.toFixed(3)} m，0.6 s 時手離中線 ${reach.toFixed(3)} m，收回 ${back.toFixed(2)} s，.3–.75 s 換向 ${moves} 次，拳到臉 ${face.toFixed(2)} 倍頭半徑`);
    end();
  }
  const {partner,zhou,oak}=got;
  // 剪影：小雨手過頭頂、舟停在下巴以下、樫直臂往外斜舉。
  assert.ok(partner.peak>.2&&oak.peak>.15,'小雨與樫的手要高過頭');
  assert.ok(zhou.peak<0,'舟的手不過下巴');
  assert.ok(partner.peak-zhou.peak>.25,'小雨與舟靠手的高度分開');
  assert.ok(oak.reach>partner.reach+.2&&oak.reach>zhou.reach+.2,'樫的手臂往外伸得比另外兩人遠');
  // 節奏：小雨快擺，舟慢，樫擺一下後停住。
  assert.ok(partner.moves>=3&&zhou.moves<=2,'小雨的擺動要比舟密');
  assert.ok(oak.frozen<4e-4,'樫在高點要停住');
  assert.ok(partner.back<zhou.back&&zhou.back<oak.back,'收手先後：小雨、舟、樫');
  // 原版三人都在 1.78–1.82 s 收回；新動作不得更久。
  for(const k of Object.values(got)){assert.ok(k.back<=1.82);assert.ok(k.face>1.1,'抬手不穿臉')}
});

test('D3.2 揮手中途被打斷，手在 0.45 s 內放下；合照的揮手不會自己收手',()=>{
  for(const kind of ['partner','zhou','oak','hero']){
    const {scene,cast:[a],end}=stage(kind);
    let rest=0;
    for(let f=0;f<60*3;f++){
      const time=f*dt;
      a.update(time,dt,{talk:time>=1&&time<1.5,sheathed:true});scene.updateMatrixWorld(true);
      if(f===50)rest=world(a,'RightHand').y;
      if(Math.abs(time-1.95)<dt/2)assert.ok(world(a,'RightHand').y<rest+.05,kind+' 中斷後要收手');
    }
    for(let f=0;f<60*4;f++){
      a.update(3+f*dt,dt,{sheathed:true});
      a.pose({id:'wave'},{since:f*dt,time:f*dt,slot:'left'});
    }
    scene.updateMatrixWorld(true);
    assert.ok(world(a,'RightHand').y>rest+.3,kind+' 合照揮手要維持');
    end();
  }
});

test('D3.3 視線先動，再頭、胸、髖；頸不翻轉，主角離開後回到原本的朝向',t=>{
  const {scene,cast:[n,hero],end}=stage('partner','hero');
  const home=.4;
  n.root.rotation.y=home;
  const hips=bone(n,'Hips'),chest=bone(n,'Chest'),neck=bone(n,'Neck'),head=bone(n,'Head'),pupil=bone(n,'PupilL');
  const centre=pupil.position.x;
  const q=new T.Quaternion(),fwd=V();
  let time=0,maxNeck=0,maxStep=0,prevYaw=null;
  function step(x,z,moving=true){
    hero.root.position.set(x,0,z);
    hero.update(time,dt,{speed:moving?.8:0,sheathed:true});
    if(Math.hypot(x,z)<3.8)n.root.rotation.y=Math.atan2(x,z);     // game.js 的寫法
    scene.updateMatrixWorld(true);
    n.update(time,dt,{sheathed:true});scene.updateMatrixWorld(true);
    maxNeck=Math.max(maxNeck,Math.abs(neck.rotation.y+head.rotation.y));
    head.getWorldQuaternion(q);fwd.set(0,0,1).applyQuaternion(q);
    const yaw=Math.atan2(fwd.x,fwd.z);
    if(prevYaw!==null)maxStep=Math.max(maxStep,Math.abs(wrap(yaw-prevYaw)));
    prevYaw=yaw;time+=dt;
  }
  // 主角站在右前方 3 m 外圈之外，再一步踏進 3.8 m：root 當幀轉 1.2 rad。
  for(let f=0;f<120;f++)step(-6,5,false);
  const bodyBefore=n.root.rotation.y+hips.rotation.y;
  const reached={};
  for(let f=0;f<150;f++){
    step(-2.6,2.2,false);
    const since=f*dt, target=Math.atan2(-2.6,2.2), owed=Math.abs(wrap(target-bodyBefore));
    if(f===0)assert.ok(Math.abs(wrap(n.root.rotation.y+hips.rotation.y-bodyBefore))<.05,'root 轉向的那一幀，身體不得跟著瞬轉');
    const done={eyes:Math.abs(pupil.position.x-centre)/.0068,
      head:Math.abs(neck.rotation.y+head.rotation.y)/.8,
      hips:1-Math.abs(wrap(target-n.root.rotation.y-hips.rotation.y))/owed};
    for(const [k,v] of Object.entries(done))if(reached[k]===undefined&&v>.4)reached[k]=since;
  }
  t.diagnostic('達 40% 的時刻 '+JSON.stringify(reached));
  assert.ok(reached.eyes<reached.head&&reached.head<reached.hips,'順序：眼、頭、髖');
  assert.ok(Math.abs(hips.rotation.y)<.03,'2.5 s 後身體要正對主角');
  // 由正前方走到背後再繞回來，接著走遠。
  const path=s=>s<5?[-7+2.8*s,2.2]:s<6?[7,2.2-4.4*(s-5)]:s<11?[7-2.8*(s-6),-2.2]:[-7,-2.2-3*(s-11)];
  maxNeck=maxStep=0;prevYaw=null;
  for(let f=0;f<60*14;f++)step(...path(f*dt));
  for(let f=0;f<60*4;f++)step(...path(14),false);
  t.diagnostic(`頸加頭最大偏轉 ${maxNeck.toFixed(3)} rad，頭部世界朝向每幀最大變化 ${maxStep.toFixed(3)} rad`);
  assert.ok(maxNeck<=.85,'頸與頭相對胸口不超過 49°');
  assert.ok(maxStep<.16,'沒有瞬間轉頭（原版 1.36 rad）');
  assert.ok(Math.abs(wrap(n.root.rotation.y+hips.rotation.y-home))<.03,'主角走遠後身體回到原本朝向');
  assert.ok(Math.abs(neck.rotation.y)<.02&&Math.abs(pupil.position.x-centre)<.0007,'不再盯著主角離開的方向');
  // 主角站在正後方 5.5 m：在注意距離內，但超過轉角，視線要收回。
  for(let f=0;f<180;f++)step(-5.5*Math.sin(home),-5.5*Math.cos(home),false);
  assert.ok(Math.abs(neck.rotation.y)<.02,'背後的目標不扭頭去看');
  // 主角停在側前方 5.5 m 不過來：先看一眼，幾秒後收回，不整晚扭著頭。
  const off=home+.9;
  for(let f=0;f<90;f++)step(5.5*Math.sin(off),5.5*Math.cos(off),false);
  assert.ok(Math.abs(neck.rotation.y+head.rotation.y)>.4,'側前方的人會先看一眼');
  for(let f=0;f<360;f++)step(5.5*Math.sin(off),5.5*Math.cos(off),false);
  assert.ok(Math.abs(neck.rotation.y)<.03,'對方站著不過來，視線收回');
  end();
});

test('D3.3 走路、拔劍或格擋時不帶轉身偏移，舟的盾跟著身體轉',()=>{
  const {scene,cast:[n,hero],end}=stage('zhou','hero');
  const hips=bone(n,'Hips'),shield=bone(n,'Shield'),q=new T.Quaternion(),face=V();
  hero.root.position.set(2,0,2);hero.update(0,dt,{sheathed:true});
  let time=0;
  const run=(frames,state)=>{for(let f=0;f<frames;f++){time+=dt;scene.updateMatrixWorld(true);n.update(time,dt,state)}};
  run(60,{sheathed:true});
  n.root.rotation.y=1.3;run(6,{sheathed:true});
  const owed=hips.rotation.y;
  assert.ok(owed<-.8,'轉身途中髖部還欠著角度');
  scene.updateMatrixWorld(true);
  // 盾面法線在身體座標裡應與站定時一致：相對 root 多轉了同一個欠角。
  shield.getWorldQuaternion(q);face.set(0,0,1).applyQuaternion(q);
  const plate=Math.atan2(face.x,face.z);
  assert.ok(Math.abs(wrap(plate-(1.3+owed)))<.12,'盾跟身體，不跟 root');
  for(const state of [{speed:1,sheathed:true},{guard:true,sheathed:true},{attack:.4}]){
    n.root.rotation.y+=1.1;run(5,{sheathed:true});
    run(18,state);
    const clean=createActor('zhou');
    for(let f=0;f<18;f++)clean.update(time-(17-f)*dt,dt,state);
    assert.ok(Math.abs(hips.rotation.y-bone(clean,'Hips').rotation.y)<.07,'殘留轉身 '+JSON.stringify(state));
    clean.dispose();
    run(40,{sheathed:true});
  }
  end();
});

test('D3.4 眨眼、呼吸與重心週期按角色錯開，可重現且不取用 Math.random',t=>{
  const random=Math.random;
  try{
    const record=kind=>{
      Math.random=random;   // three.js 建物件時取 UUID，與原版相同
      const a=createActor(kind), eyes=bone(a,'Eyes'), chest=bone(a,'Chest'), hips=bone(a,'Hips');
      Math.random=()=>{throw new Error('update must not sample Math.random')};
      const blinks=[],breath=[],shift=[];let shut=false,b0=0,s0=0;
      for(let f=0;f<60*60;f++){
        const time=f*dt;a.update(time,dt,{sheathed:true});
        if(eyes.scale.y<.5&&!shut){blinks.push(time);shut=true}
        if(eyes.scale.y>.9)shut=false;
        if(b0<=0&&chest.rotation.x>0)breath.push(time);b0=chest.rotation.x;
        if(s0<=0&&hips.position.x>0)shift.push(time);s0=hips.position.x;
      }
      a.dispose();
      const period=x=>(x[x.length-1]-x[0])/(x.length-1);
      return {blinks,breath:period(breath),shift:period(shift)};
    };
    const cast={partner:record('partner'),zhou:record('zhou'),oak:record('oak')};
    assert.deepEqual(record('partner').blinks,cast.partner.blinks,'重入後眨眼時刻相同');
    assert.deepEqual(record('oak').blinks,cast.oak.blinks);
    const names=Object.keys(cast);
    let closest=9;
    for(let i=0;i<3;i++)for(let j=i+1;j<3;j++){
      const a=cast[names[i]],b=cast[names[j]];
      let together=0;
      for(const x of a.blinks)for(const y of b.blinks){closest=Math.min(closest,Math.abs(x-y));if(Math.abs(x-y)<.1)together++}
      // 各自獨立的眨眼偶爾會碰在一起；整齊同眨會是全部重合。
      assert.ok(together<=.25*Math.min(a.blinks.length,b.blinks.length),`${names[i]} 與 ${names[j]} 在 0.1 s 內同眨 ${together} 次`);
      assert.ok(Math.abs(a.breath-b.breath)/a.breath>.05,'呼吸週期至少差 5%');
      assert.ok(Math.abs(a.shift-b.shift)/a.shift>.2,'重心週期至少差 20%');
    }
    for(const [k,v] of Object.entries(cast))
      t.diagnostic(`${k} 60 s 眨眼 ${v.blinks.length} 次，呼吸 ${v.breath.toFixed(2)} s，重心 ${v.shift.toFixed(2)} s`);
    t.diagnostic(`任兩人最接近的眨眼相差 ${closest.toFixed(3)} s`);
    for(const x of cast.partner.blinks)
      assert.ok(!(cast.zhou.blinks.some(y=>Math.abs(x-y)<.2)&&cast.oak.blinks.some(y=>Math.abs(x-y)<.2)),'三人不同時眨眼');
    assert.ok(cast.partner.blinks.length>cast.zhou.blinks.length&&cast.zhou.blinks.length>cast.oak.blinks.length);
  }finally{Math.random=random}
});

test('D3.5 花冠、披肩與盾：抬手不穿臉不壓花環，插槽不動，花冠不抖',t=>{
  const {scene,cast:[hero,zhou],end}=stage('hero','zhou');
  hero.equip({crown:'dawn'});
  const head=bone(hero,'Head'),band=bone(hero,'FloralWreath'),q=new T.Quaternion(),before=new T.Quaternion();
  let ring=9,face=9,speed=null,jolt=0;
  for(let f=0;f<60*4;f++){
    const time=f*dt;hero.update(time,dt,{talk:time>=1&&time<2.63,sheathed:true});scene.updateMatrixWorld(true);
    const p=band.worldToLocal(bone(hero,'RightHand').localToWorld(V().set(0,-.06,.03)));
    // 花環：半徑 .213 的圈，花瓣外伸約 .02，拳頭半徑約 .06（綁定尺寸）。
    ring=Math.min(ring,Math.hypot(Math.hypot(p.x,p.z)-.213,p.y)-.08);
    const s=fist(hero);face=Math.min(face,Math.hypot(s.x/.118,(s.y-.09)/.15,s.z/.125));
    head.getWorldQuaternion(q);
    if(f){
      const now=2*Math.acos(Math.min(1,Math.abs(before.invert().multiply(q).w)))/dt;
      if(speed!==null)jolt=Math.max(jolt,Math.abs(now-speed)/dt);
      speed=now;
    }
    before.copy(q);
  }
  t.diagnostic(`拳到花環淨距 ${ring.toFixed(3)} m，拳到臉 ${face.toFixed(2)} 倍頭半徑，頭部角加速度峰值 ${jolt.toFixed(1)} rad/s²`);
  assert.ok(ring>.02,'戴花冠揮手，拳頭不碰花環');
  assert.ok(face>1.1,'拳頭不進臉');
  assert.ok(jolt<24.8,'花冠晃動不高於原版 24.8 rad/s²');
  // 插槽：骨的父節點與位置都不變。
  const slot=(a,name,parent,at)=>{
    const b=bone(a,name);assert.equal(b.parent.name,parent);
    assert.deepEqual(b.position.toArray().map(x=>+x.toFixed(4)),at);
  };
  slot(hero,'FloralWreath','Head',[0,.147,0]);
  slot(hero,'socket_weapon_r','RightHand',[-.003,-.061,.026]);
  slot(hero,'socket_back_sheath','Chest',[0,.035,-.175]);
  slot(zhou,'Shield','LeftHand',[.075,-.03,.14]);
  slot(zhou,'socket_weapon_l','LeftHand',[.003,-.061,.026]);
  // 直接檢查握持位置。角度 < −.6 會把拳心推入盾板，無法代表握住盾背。
  const shield=bone(zhou,'Shield'),hand=bone(zhou,'LeftHand');
  const mesh=zhou.root.children.find(o=>o.isSkinnedMesh),idx=mesh.skeleton.bones.indexOf(shield);
  const {skinIndex,position}=mesh.geometry.attributes;
  const vertices=[],byIndex=new Map();
  for(let i=0;i<position.count;i++)if(skinIndex.getX(i)===idx){
    const v=V().fromBufferAttribute(position,i).applyMatrix4(mesh.bindMatrix).applyMatrix4(mesh.skeleton.boneInverses[idx]);
    vertices.push(v);byIndex.set(i,v);
  }
  const gap=()=>{
    const centre=shield.worldToLocal(hand.localToWorld(V().set(0,-.06,.03)));
    const back=Math.min(...vertices.filter(p=>Math.hypot(p.x-centre.x,p.y-centre.y)<.12).map(p=>p.z));
    return back-centre.z;
  };
  let minGap=Infinity,maxGap=-Infinity;
  for(let f=0;f<180;f++){
    zhou.update(f*dt,dt,{sheathed:true,talk:f>=60});scene.updateMatrixWorld(true);
    const clearance=gap();
    minGap=Math.min(minGap,clearance);maxGap=Math.max(maxGap,clearance);
  }
  t.diagnostic(`拳心至盾背 ${(minGap*100).toFixed(2)}–${(maxGap*100).toFixed(2)} cm`);
  assert.ok(minGap>0&&maxGap<.05,'拳心留在盾背，仍可接觸盾面');
  // 由北門機位向雙眼與嘴唇投射線段，檢查盾面與邊框的三角形。
  const camera=V().set(3.18,1.43,-17.04+5.3*9/16);
  zhou.root.position.set(3.45,0,-16.8);
  const triangles=[],target=V(),indices=mesh.geometry.index;
  for(let i=0;i<indices.count;i+=3){
    const tri=[0,1,2].map(k=>byIndex.get(indices.getX(i+k)));
    if(tri.every(Boolean))triangles.push(tri);
  }
  assert.ok(triangles.length>500);
  for(let f=0;f<90;f++){
    const time=f*dt;
    zhou.root.rotation.y=-.54+.24*T.MathUtils.smoothstep(time,.04,.74);
    zhou.update(time,dt,{sheathed:true,meeting:true,guard:time<.58,talk:time>.48});scene.updateMatrixWorld(true);
    const clearance=gap();
    assert.ok(clearance>0&&clearance<.05,'北門拳心至盾背 '+clearance);
    const eye=shield.worldToLocal(camera.clone());
    for(const [part,x] of [['Eyes',.045],['Eyes',-.045],['Mouth',0]]){
      const point=shield.worldToLocal(bone(zhou,part).localToWorld(V().set(x,0,0)));
      const ray=new T.Ray(eye,point.clone().sub(eye).normalize());
      const blocked=triangles.some(([a,b,c])=>ray.intersectTriangle(a,b,c,false,target)&&eye.distanceTo(target)<eye.distanceTo(point));
      assert.ok(!blocked,part+' hidden at '+time);
    }
  }
  for(let f=0;f<40;f++)zhou.update(1+f*dt,dt,{guard:true,sheathed:true});
  assert.ok(Math.abs(bone(zhou,'LeftHand').rotation.x)<.01);
  end();
  // 披肩：上臂軸線在披肩下緣以上超出披肩截面的量，揮手時不得比垂手多 3 cm（原版多 10 與 6.5 cm）。
  for(const kind of ['hemo','baicen']){
    const {scene,cast:[a],end}=stage(kind);a.equip({shawl:true});
    const cape=bone(a,'HalfShawl'),arm=bone(a,'LeftArm'),elbow=bone(a,'LeftForeArm');
    const rows=[[1.268,.331,.222],[1.358,.32,.207],[1.427,.213,.173]], origin=1.377+.125+.022;
    let idle=0,wave=0;
    for(let f=0;f<60*3;f++){
      const time=f*dt;a.update(time,dt,{talk:time>=1&&time<1+REPLY,sheathed:true});scene.updateMatrixWorld(true);
      const p0=arm.getWorldPosition(V()),p1=elbow.getWorldPosition(V());
      for(let k=0;k<=10;k++){
        const p=cape.worldToLocal(p0.clone().lerp(p1,k/10)), y=p.y+origin;
        if(y<rows[0][0]||y>rows[2][0])continue;
        const [lo,hi]=y<rows[1][0]?[rows[0],rows[1]]:[rows[1],rows[2]], u=(y-lo[0])/(hi[0]-lo[0]);
        const rx=lo[1]+(hi[1]-lo[1])*u, rz=lo[2]+(hi[2]-lo[2])*u;
        const out=(Math.hypot(p.x/rx,(p.z+.093)/rz)-1)*Math.min(rx,rz)+.07;
        if(time<1)idle=Math.max(idle,out);else wave=Math.max(wave,out);
      }
    }
    t.diagnostic(`${kind} 披肩外露：垂手 ${idle.toFixed(3)} m，揮手 ${wave.toFixed(3)} m`);
    assert.ok(wave-idle<.03,kind+' 的上臂不從披肩正面穿出');
    assert.ok(world(a,'LeftHand').y>0);
    end();
  }
});

test('D3.6 揮手、對話、合照連續兩輪後回到走路與站姿，戰鬥中沒有殘留笑容與偏轉',()=>{
  const face=/Eyes|Wink|Mouth|Brow|Lip|Pupil/;
  for(const kind of ['hero','partner','zhou','oak']){
    const {scene,cast:[a,b],end}=stage(kind,kind);
    const arm=bone(a,'RightArm');
    let time=0;
    const both=(frames,state,first=true)=>{for(let f=0;f<frames;f++){time+=dt;if(first)a.update(time,dt,state);b.update(time,dt,state)}};
    both(30,{sheathed:true});
    for(let round=0;round<2;round++){
      // 只有 a 經歷：揮手 → 對話暫停（dt 0）→ 合照姿勢 → 走路。
      for(let f=0;f<48;f++){time+=dt;a.update(time,dt,{talk:true,sheathed:true});b.update(time,dt,{sheathed:true})}
      assert.ok(arm.rotation.x<-1);
      a.update(time,0,{sheathed:true});
      assert.ok(arm.rotation.x>-.35,kind+' 對話暫停時手不得凍在半空');
      for(let f=0;f<30;f++){
        time+=dt;a.update(time,dt,{sheathed:true});b.update(time,dt,{sheathed:true});
        a.pose({id:round?'salute':'wave'},{since:f*dt,time:f*dt,slot:'right'});
      }
      both(40,{speed:.8,sheathed:true});
      both(70,{sheathed:true});
    }
    scene.updateMatrixWorld(true);
    a.root.traverse(o=>{
      if(!o.isBone||face.test(o.name))return;
      const twin=bone(b,o.name);
      assert.ok(o.quaternion.angleTo(twin.quaternion)<.004,`${kind} ${o.name} 殘留 ${o.quaternion.angleTo(twin.quaternion).toFixed(4)}`);
      assert.ok(o.scale.distanceTo(twin.scale)<1e-6,`${kind} ${o.name} 縮放殘留`);
    });
    if(a.blade)assert.equal(a.blade.visible,b.blade.visible);
    // 剛揮完手就出劍：笑容立刻收掉，軀幹沒有多出來的偏轉。
    for(let f=0;f<30;f++){time+=dt;a.update(time,dt,{talk:true,sheathed:true});b.update(time,dt,{sheathed:true})}
    for(let f=0;f<12;f++){time+=dt;const state={attack:.2+f*.02};a.update(time,dt,state);b.update(time,dt,state)}
    assert.ok(Math.abs(bone(a,'Brow1').rotation.z)<.002,kind+' 出劍時沒有殘留笑容');
    for(const name of ['Hips','Spine','Chest','Neck'])
      assert.ok(bone(a,name).quaternion.angleTo(bone(b,name).quaternion)<.004,kind+' 出劍時 '+name+' 殘留偏轉');
    end();
  }
});

// 複查後補：破關後 homecoming.stage 與 game.js 居民迴圈同一幀各更新一次（先演出朝向、talk:false，
// 再轉向主角、talk:true），兩處的時間基準不同（t 與 t+speechOffset），主角最後更新。時間模擬、手設座標。
test('D3.2/D3.3 同一幀被更新兩次時，回禮的手照樣舉起，身體轉到主角再回演出朝向',()=>{
  for(const [kind,x,z,S] of [['zhou',-1.85,-18.28,1.1],['zhou',3.01,-15.94,-.13],['partner',1.57,-15.51,.21]]){
    const {scene,cast:[n,solo,hero],end}=stage(kind,kind,'hero');
    n.root.position.set(x,0,z);solo.root.position.set(x,0,z);hero.root.position.set(x+1.6,0,z+2.4);
    const P=Math.atan2(1.6,2.4), offset=7.3, calm={speed:0,sheathed:true,talk:false}, hi={talk:true,sheathed:true};
    const hand=a=>world(a,'RightHand').y, body=a=>wrap(a.root.rotation.y+bone(a,'Hips').rotation.y);
    let time=0;
    const frame=reply=>{
      time+=dt;
      n.root.rotation.y=S;scene.updateMatrixWorld(true);n.update(time,dt,calm);
      if(reply){n.root.rotation.y=P;scene.updateMatrixWorld(true);n.update(time+offset,dt,hi)}
      // 對照：同一個人只被居民迴圈更新（破關前的呼叫方式）。
      solo.root.rotation.y=reply?P:S;scene.updateMatrixWorld(true);solo.update(time+offset,dt,reply?hi:calm);
      hero.update(time,dt,{talk:reply,sheathed:true});scene.updateMatrixWorld(true);
    };
    for(let f=0;f<120;f++)frame(false);
    const rest=hand(n),rest2=hand(solo);
    let peak=0,peak2=0;
    for(let f=0;f<Math.round(REPLY/dt);f++){
      frame(true);peak=Math.max(peak,hand(n)-rest);peak2=Math.max(peak2,hand(solo)-rest2);
      if(f===60)assert.ok(Math.abs(wrap(body(n)-P))<.06,`${kind} 回禮 1 s 時身體離主角方位 ${wrap(body(n)-P).toFixed(3)} rad`);
    }
    assert.ok(peak2>.4,`${kind} 對照組回禮抬手 ${peak2.toFixed(3)} m`);
    // 兩人待機基準的呼吸相位不同（time 與 time+offset），抬手量容許差 3 cm。
    assert.ok(Math.abs(peak-peak2)<.03,`${kind} 同幀兩次更新抬手 ${peak.toFixed(3)} m，單次 ${peak2.toFixed(3)} m`);
    for(let f=0;f<120;f++)frame(false);
    assert.ok(Math.abs(hand(n)-rest)<.02,`${kind} 回禮後手沒放下：${(hand(n)-rest).toFixed(3)} m`);
    assert.ok(Math.abs(wrap(body(n)-S))<.05,`${kind} 回禮後沒回演出朝向：${wrap(body(n)-S).toFixed(3)} rad`);
    end();
  }
});
