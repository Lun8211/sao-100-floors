/**
 * 第 56 層 帕尼村與巨樹古道 — 怪物智能
 * 職責：感知狀態機、碎裂、掉落、蝴蝶
 * 來源：原單檔 index.html 第 6162–6527 行（逐字保留，只改模組邊界）
 * 依賴（kernel 共享）：$, P, PLANE, SFX, TAU, V3, actorVisible, angleDiff, burst, clamp, cnv, creatures, damageNum, damagePlayer, damp, dampAngle, groundH, hitstop, lerp, lineBlocked, night, pick, rng, rr, scene, setActorLOD, steerActor, stopActor, tex, toast
 * 匯出（kernel 共享）：damageCreature, spawnDrop, spawnShards, updateCreatures
 */

let kernel;
let _im, _iq, _iv, _is, shardMesh, shardData, shardHead, dropMesh, dropData, dropHead, butterflyC, butterflyMesh, butterflyData;


function setInstance(mesh,i,x,y,z,sx,sy,sz,rx,ry,rz){
  _iq.setFromEuler(new kernel.THREE.Euler(rx||0,ry||0,rz||0,"YXZ"));
  _im.compose(_iv.set(x,y,z),_iq,_is.set(sx,sy==null?sx:sy,sz==null?sx:sz));
  mesh.setMatrixAt(i,_im);
}

function spawnShards(p,n,cols,power){
  const C=new kernel.THREE.Color();
  for(let i=0;i<n;i++){
    const k=shardHead=(shardHead+1)%190,d=shardData[k],a=kernel.rr(0,kernel.TAU),e=kernel.rr(-.35,1);
    d.p.copy(p).add(new kernel.V3(kernel.rr(-.5,.5),kernel.rr(-.3,.6),kernel.rr(-.5,.5)));
    const sp=kernel.rr(2,7.5)*(power||1);
    d.v.set(Math.cos(a)*sp*Math.sqrt(1-e*e*.55),2+e*5,Math.sin(a)*sp*Math.sqrt(1-e*e*.55));
    d.r.set(kernel.rr(0,3),kernel.rr(0,3),kernel.rr(0,3));d.rv.set(kernel.rr(-9,9),kernel.rr(-9,9),kernel.rr(-9,9));
    d.s=kernel.rr(.55,1.7);d.max=d.life=kernel.rr(.8,1.7);
    shardMesh.setColorAt(k,C.set(kernel.pick(cols||[0x7df2ff,0xbdf4ff,0xffffff,0x3fa8d8])));
  }
  if(shardMesh.instanceColor)shardMesh.instanceColor.needsUpdate=true;
}

function updateShards(dt){
  shardMesh.visible=shardData.some(d=>d.life>0);
  if(!shardMesh.visible)return;
  shardData.forEach((d,i)=>{
    if(d.life<=0){setInstance(shardMesh,i,0,-999,0,0);return}
    d.life-=dt;d.v.y-=7.5*dt;d.v.multiplyScalar(Math.max(0,1-1.15*dt));
    d.p.addScaledVector(d.v,dt);d.r.addScaledVector(d.rv,dt);
    const s=d.s*kernel.clamp(d.life/(d.max*.45),0,1);
    setInstance(shardMesh,i,d.p.x,d.p.y,d.p.z,s,s*1.5,s*.45,d.r.x,d.r.y,d.r.z);
  });
  shardMesh.instanceMatrix.needsUpdate=true;
}

function spawnDrop(p,name){
  const d=dropData[dropHead=(dropHead+1)%36];
  d.active=true;d.name=name;d.t=kernel.rr(0,9);
  d.p.set(p.x,kernel.groundH(p.x,p.z)+.72,p.z);
}

function updateDrops(dt,time){
  dropMesh.visible=dropData.some(d=>d.active);
  if(!dropMesh.visible)return;
  dropData.forEach((d,i)=>{
    if(!d.active){setInstance(dropMesh,i,0,-999,0,0);return}
    const y=d.p.y+Math.sin(time*2.4+d.t)*.14;
    setInstance(dropMesh,i,d.p.x,y,d.p.z,1,1.65,.55,0,time*1.8+d.t,0);
    if(kernel.P.started&&Math.hypot(kernel.P.pos.x-d.p.x,kernel.P.pos.z-d.p.z)<1.7&&Math.abs(kernel.P.pos.y+1-d.p.y)<2.4){
      d.active=false;if(kernel.addMaterial)kernel.addMaterial(d.name,1);else kernel.P.loot[d.name]=(kernel.P.loot[d.name]||0)+1;
      kernel.$("loot").textContent="◆ "+d.name+" ×"+kernel.P.loot[d.name];
      kernel.SFX.pickup();
      kernel.burst(d.p,22,{cols:[0x7df2ff,0xffffff,0xffd75e],s0:1,s1:4,g:-2,life:.8});
      kernel.toast("取得 "+d.name,1.8);
    }
  });
  dropMesh.instanceMatrix.needsUpdate=true;
}

function updateButterflies(time){
  butterflyMesh.visible=kernel.night<.68;
  if(!butterflyMesh.visible)return;
  butterflyData.forEach((d,i)=>{
    const a=time*d.sp+d.ph;
    const x=d.x+Math.cos(a)*d.r+Math.sin(time*.7+d.ph)*.7;
    const z=d.z+Math.sin(a*1.13)*d.r*.72;
    const y=kernel.groundH(x,z)+d.h+Math.sin(time*1.7+d.ph*2)*.38;
    const yaw=Math.atan2(-Math.sin(a)*d.sp,Math.cos(a)*d.sp);
    const flap=.28+.72*Math.abs(Math.sin(time*13+d.ph*4));
    setInstance(butterflyMesh,i,x,y,z,flap,1,1,-.55,yaw,Math.sin(time*2+d.ph)*.18);
  });
  butterflyMesh.instanceMatrix.needsUpdate=true;
}

function creatureOpts(c){
  return {radius:c.sp.radius*c.scale,height:c.sp.height*c.scale,
    stride:c.type==="lizard"?.62:c.type==="youngsnake"?.9:.8,
    playerBlock:false,turn:c.type==="youngsnake"?4.6:7.5,
    rate:c.state==="chase"||c.state==="flee"?4.2:5.5};
}

function callGroup(c,amount){
  if(!c.group||c.callCd>0)return;
  c.callCd=3.5;
  kernel.creatures.forEach(o=>{
    if(o===c||o.group!==c.group||o.deadT>0||o.tame)return;
    if(Math.hypot(o.pos.x-c.pos.x,o.pos.z-c.pos.z)<34){
      o.alert=Math.max(o.alert,amount);
      o.lastSeen=c.lastSeen||{x:kernel.P.pos.x,z:kernel.P.pos.z};o.seenT=0;
      if(o.alert>=1)o.state=o.type==="goat"?"flee":"chase";
    }
  });
}

function setCreatureAlert(c,v){
  const old=c.alert;c.alert=kernel.clamp(v,0,1);
  if(old<1&&c.alert>=1&&!c.tame){
    c.state=c.type==="goat"?"flee":"chase";
    c.lastSeen={x:kernel.P.pos.x,z:kernel.P.pos.z};c.seenT=0;
    if(Math.hypot(kernel.P.pos.x-c.pos.x,kernel.P.pos.z-c.pos.z)<34){
      if(c.type==="dog")kernel.SFX.bark();else kernel.SFX.alert();
    }
    callGroup(c,c.type==="dog"?1:.82);
  }
}

function creatureStimulus(c){
  if(!kernel.P.started||c.tame||c.deadT>0)return 0;
  const dx=kernel.P.pos.x-c.pos.x,dz=kernel.P.pos.z-c.pos.z,d=Math.hypot(dx,dz);
  if(Math.abs(kernel.P.pos.y-c.pos.y)>5.2||d>46)return 0;
  const sight=c.sp.sight*(kernel.night>.55?.8:1);
  const rel=Math.abs(kernel.angleDiff(c.yaw,Math.atan2(dx,dz)));
  let rate=0;
  if(d<sight&&(rel<(c.alert>.18?2.25:1.28)||d<5.5)&&
     !kernel.lineBlocked(c.pos.x,c.pos.y+1.05,c.pos.z,kernel.P.pos.x,kernel.P.pos.y+1.25,kernel.P.pos.z))
    rate=2.0-(d/sight)*1.25+(kernel.P.speed>7?.35:0);
  const hearR=Math.min(c.sp.hear+8,3+kernel.P.noise*1.08);
  if(d<hearR)rate=Math.max(rate,.42+(1-d/hearR)*.75);
  if(d<3.2)rate=Math.max(rate,2.4);
  return rate;
}

function killCreature(c){
  c.deadT=20;c.hp=0;c.alert=0;c.state="dead";c.root.visible=false;
  c.collider.enabled=false;c.vel.set(0,0,0);
  const p=c.pos.clone();p.y+=.8*c.scale;
  kernel.spawnShards(p,c.sp.elite?58:38,
    c.type==="youngsnake"?[0x7df2ff,0xbdf4ff,0xaab6c2,0xffffff]:
    [0x7df2ff,0xbdf4ff,0xffffff,0x3fa8d8],c.sp.elite?1.25:1);
  kernel.burst(p,54,{cols:[0x7df2ff,0xbdf4ff,0xffffff],s0:1,s1:7,g:-2,life:1.5,drag:.8});
  kernel.spawnDrop(c.pos,c.sp.loot);
  kernel.SFX.shatter();
  kernel.toast(c.name+" 討伐 · "+c.sp.loot+" 掉落",2.6);
}

function damageCreature(c,dmg,heavy,hitP){
  if(!c||c.tame||c.deadT>0)return false;
  c.hp=Math.max(0,c.hp-dmg);c.hitT=1;c.stunT=heavy?.52:.34;
  c.lastSeen={x:kernel.P.pos.x,z:kernel.P.pos.z};c.seenT=0;
  setCreatureAlert(c,1);callGroup(c,1);
  let dx=c.pos.x-kernel.P.pos.x,dz=c.pos.z-kernel.P.pos.z;const d=Math.hypot(dx,dz)||1;
  const knock=(heavy?8:5.2)/(c.type==="youngsnake"?1.8:c.type==="lizard"?1.3:1);
  c.vel.x+=dx/d*knock;c.vel.z+=dz/d*knock;
  const _seg=(kernel.P.atkIdx||0)+1,_segCol=kernel.skillVfx?kernel.skillVfx.segColors[kernel.P.atkIdx||0]:0x9feaff;
  kernel.burst(hitP,heavy?58:38,{cols:[_segCol,0xffffff,0xffd9a0,0xff8a34],
    s0:2.5,s1:heavy?10:7.5,g:8,life:.8});
  kernel.spawnShards(hitP,heavy?10:6,[0xbdf4ff,0xffffff,0x7df2ff],.65);
  if(c.type==="youngsnake"||c.type==="lizard")kernel.SFX.clang(heavy);else kernel.SFX.straw();
  if(!(kernel.skillVfx&&kernel.skillVfx.hit(hitP.x,hitP.y,hitP.z,kernel.P.yaw,_seg,{heavy})))
    {kernel.hitstop=heavy?.1:.06;kernel.P.shake=Math.max(kernel.P.shake,heavy?.42:.24)}
  kernel.damageNum(hitP.clone().add(new kernel.V3(0,.75,0)),String(Math.round(dmg*43)),heavy);
  if(c.hp<=0)killCreature(c);
  return true;
}

function animateCreature(c,dt,time){
  const r=c.rig;
  c.moveW=kernel.damp(c.moveW,c.moveSpeed>.2?1:0,7,dt);
  const mw=c.moveW,wind=c.state==="attack"&&!c.struck?
    kernel.clamp(c.attackT/c.windupDur,0,1):0;
  const strike=c.strikeT>0?kernel.clamp(c.strikeT/.22,0,1):0;
  c.root.rotation.y=c.yaw;
  c.root.scale.setScalar(c.scale*(1+c.hitT*.045));
  const rel=kernel.P.started?kernel.clamp(kernel.angleDiff(c.yaw,
    Math.atan2(kernel.P.pos.x-c.pos.x,kernel.P.pos.z-c.pos.z)),-.72,.72):0;
  if(c.type==="youngsnake"||c.type==="snakemother"){
    for(let i=0;i<12;i++){
      const sway=Math.sin(c.gait*2.1-i*.82+time*1.15+c.phase)*(.1+i*.038)*(.45+mw);
      const s=1-i*.055;
      setInstance(r.segs,i,sway,.43+Math.sin(time*1.4-i*.7+c.phase)*.035-i*.012,
        -.18-i*.5,s,s*.9,1.05,0,Math.cos(c.gait*2.1-i*.82)*.22*(.4+mw),0);
    }
    r.segs.instanceMatrix.needsUpdate=true;
    r.head.position.y=r.baseHeadY+c.alert*.34+wind*.38-strike*.22+Math.sin(time*1.6+c.phase)*.045;
    r.head.position.z=r.baseHeadZ-wind*.3+strike*.78;
    r.head.rotation.y=c.alert>.15?rel*.72:Math.sin(time*.45+c.phase)*.28;
    r.head.rotation.x=.08-wind*.22+strike*.3;
    if(r.jaw)r.jaw.rotation.x=.05+c.alert*.14+wind*.68+strike*.25;
    return;
  }
  const offsets=[0,Math.PI,Math.PI,0];
  r.legs.forEach((g,i)=>{
    g.rotation.x=Math.sin(c.gait+offsets[i])*(c.type==="lizard"?.5:.68)*mw
      +(wind&&i<2?.18:0)-(strike&&i<2?.35:0);
  });
  const graze=c.type==="goat"&&mw<.3&&c.alert<.18;
  r.body.position.y=r.baseBodyY+Math.abs(Math.sin(c.gait))*.055*mw
    -wind*.13+strike*.08+Math.sin(time*1.5+c.phase)*.012*(1-mw);
  r.body.position.z=-wind*.18+strike*.24;
  r.body.rotation.x=(c.type==="lizard"?.03:.06)*mw-wind*.12+strike*.16;
  r.body.rotation.z=Math.sin(c.gait)*(c.type==="lizard"?.1:.045)*mw;
  r.body.rotation.y=Math.sin(c.gait)*(c.type==="lizard"?.12:.035)*mw;
  r.head.position.y=r.baseHeadY+(graze?-.4:c.alert*.13)+wind*.1-strike*.08
    +Math.sin(c.gait*2)*.025*mw;
  r.head.position.z=r.baseHeadZ-wind*.22+strike*.42+(graze?.12:0);
  r.head.rotation.y=c.alert>.15?rel*.78:Math.sin(time*.38+c.phase)*.3*(1-mw);
  r.head.rotation.x=graze?.78:c.state==="alert"?.28:
    .04-wind*.18+strike*.34+Math.sin(time*1.3+c.phase)*.04;
  if(r.jaw)r.jaw.rotation.x=.04+c.alert*.12+wind*.72+strike*.2
    +(c.type==="dog"&&mw>.5?.16:0);
  if(r.tail){
    r.tail.rotation.y=Math.sin(c.gait*1.4+time*1.2+c.phase)*
      (c.type==="lizard"?.38:.2)*(.35+mw)+(wind?.25:0);
    r.tail.rotation.x=c.alert>=1?-.18:Math.sin(time*1.1+c.phase)*.06;
  }
}

function updateCreature(c,dt,time){
  if(c.deadT>0){
    c.deadT-=dt;
    if(c.deadT<=0){
      c.hp=c.max;c.alert=0;c.state=c.tame?"graze":"patrol";c.stimulus=0;
      c.pos.set(c.home.x,kernel.groundH(c.home.x,c.home.z),c.home.z);
      c.vel.set(0,0,0);c.collider.enabled=true;c.root.visible=true;
      c.collider.x=c.pos.x;c.collider.z=c.pos.z;
    }
    return;
  }
  c.attackCd-=dt;c.callCd-=dt;c.hitT=Math.max(0,c.hitT-dt*3);
  c.strikeT=Math.max(0,c.strikeT-dt);
  const dPlayer=Math.hypot(kernel.P.pos.x-c.pos.x,kernel.P.pos.z-c.pos.z);
  c.root.visible=kernel.actorVisible(c,c.pos,dPlayer,56,.9,time);
  kernel.setActorLOD(c,dPlayer,26);
  c.perceiveT-=dt;
  if(c.perceiveT<=0){
    c.perceiveT=.14;c.stimulus=creatureStimulus(c);
    if(c.stimulus>0){c.lastSeen={x:kernel.P.pos.x,z:kernel.P.pos.z};c.seenT=0}
  }
  if(c.stimulus>0)setCreatureAlert(c,c.alert+c.stimulus*dt);
  else{
    c.seenT+=dt;
    if(c.state!=="chase"&&c.state!=="attack"&&c.state!=="flee")
      c.alert=Math.max(0,c.alert-dt*.09);
  }
  const opts=creatureOpts(c);
  if(c.stunT>0){
    c.stunT-=dt;kernel.stopActor(c,dt,opts);animateCreature(c,dt,time);return;
  }
  if(c.state==="attack"){
    c.attackT+=dt;
    c.yaw=kernel.dampAngle(c.yaw,Math.atan2(kernel.P.pos.x-c.pos.x,kernel.P.pos.z-c.pos.z),6,dt);
    if(!c.struck&&c.attackT>=c.windupDur){
      c.struck=true;c.strikeT=.24;
      const dx=kernel.P.pos.x-c.pos.x,dz=kernel.P.pos.z-c.pos.z,d=Math.hypot(dx,dz)||1;
      c.vel.x+=dx/d*(c.type==="youngsnake"?8.5:7);
      c.vel.z+=dz/d*(c.type==="youngsnake"?8.5:7);
      if(d<c.sp.range+.85&&Math.abs(kernel.P.pos.y-c.pos.y)<2.5)
        kernel.damagePlayer(c.sp.damage,c.pos,c.type==="youngsnake"?9:6.5);
      kernel.burst(c.pos.clone().add(new kernel.V3(Math.sin(c.yaw)*1.2,.35,Math.cos(c.yaw)*1.2)),16,
        {cols:[0xb8a888,0x8a7a60,0xffd9a0],s0:1,s1:4.5,g:7,life:.65});
      if(c.type==="dog")kernel.SFX.bark();
    }
    if(c.struck)kernel.steerActor(c,kernel.P.pos.x,kernel.P.pos.z,3.5,dt,opts);
    else kernel.stopActor(c,dt,opts);
    if(c.attackT>c.windupDur+.28){
      c.state="recover";c.stateT=c.type==="youngsnake"?.8:.62;
      c.attackCd=kernel.rr(1.0,1.65);
    }
    animateCreature(c,dt,time);return;
  }
  if(c.state==="recover"){
    c.stateT-=dt;kernel.stopActor(c,dt,opts);
    if(c.stateT<=0)c.state=c.alert>=1?"chase":"alert";
    animateCreature(c,dt,time);return;
  }
  if(!c.tame&&c.alert>=1&&c.state!=="return")
    c.state=c.type==="goat"?"flee":"chase";
  else if(!c.tame&&c.alert>.18&&c.state!=="return")c.state="alert";
  else if(c.state==="alert"||c.state==="chase"||c.state==="flee")
    c.state=c.tame?"graze":"patrol";

  if(c.state==="alert"){
    kernel.stopActor(c,dt,opts);
    const t=c.lastSeen||kernel.P.pos;
    c.yaw=kernel.dampAngle(c.yaw,Math.atan2(t.x-c.pos.x,t.z-c.pos.z)
      +Math.sin(time*1.4+c.phase)*.16,4.5,dt);
  }else if(c.state==="flee"){
    let dx=c.pos.x-kernel.P.pos.x,dz=c.pos.z-kernel.P.pos.z;const d=Math.hypot(dx,dz)||1;dx/=d;dz/=d;
    const herd=kernel.creatures.filter(o=>o.group===c.group&&o.deadT<=0);
    if(herd.length){
      const cx=herd.reduce((a,o)=>a+o.pos.x,0)/herd.length;
      const cz=herd.reduce((a,o)=>a+o.pos.z,0)/herd.length;
      dx+=(cx-c.pos.x)*.035;dz+=(cz-c.pos.z)*.035;
    }
    dx+=(c.home.x-c.pos.x)*.012;dz+=(c.home.z-c.pos.z)*.012;
    kernel.steerActor(c,c.pos.x+dx*12,c.pos.z+dz*12,c.sp.chase,dt,opts);
    if(dPlayer>27){c.alert=Math.max(0,c.alert-dt*.28);if(c.alert<.2)c.state="return"}
  }else if(c.state==="chase"){
    const dHome=Math.hypot(c.pos.x-c.home.x,c.pos.z-c.home.z);
    if(c.seenT>7||dPlayer>54||(c.type!=="dog"&&dHome>30)){
      c.alert=.42;c.state="return";
    }else if(dPlayer<c.sp.range&&Math.abs(kernel.P.pos.y-c.pos.y)<2.4&&c.attackCd<=0){
      c.state="attack";c.attackT=0;c.struck=false;
      c.windupDur=c.type==="dog"?.48:c.type==="lizard"?.64:.8;
      kernel.stopActor(c,dt,opts);
    }else{
      let tx=kernel.P.pos.x,tz=kernel.P.pos.z;
      if(c.type==="dog"&&dPlayer>5){
        const dx=(kernel.P.pos.x-c.pos.x)/(dPlayer||1),dz=(kernel.P.pos.z-c.pos.z)/(dPlayer||1);
        const side=((c.seed%3)-1)*3.4+Math.sin(time*.7+c.phase)*1.2;
        tx+=-dz*side-dx*1.2;tz+=dx*side-dz*1.2;
      }
      if(dPlayer<c.sp.range*.76)kernel.stopActor(c,dt,opts);
      else kernel.steerActor(c,tx,tz,c.sp.chase,dt,opts);
    }
  }else if(c.state==="return"){
    const d=kernel.steerActor(c,c.home.x,c.home.z,c.sp.chase*.62,dt,opts);
    if(d<1.4){c.alert=0;c.state="patrol";c.wanderT=0}
  }else{
    c.wanderT-=dt;c.pauseT-=dt;
    if(c.wanderT<=0){
      c.wanderT=kernel.rr(3.5,8);c.pauseT=kernel.rr(.8,3.2);
      const R=c.tame?2.1:c.type==="goat"?9:c.type==="dog"?11:c.type==="lizard"?5:4;
      let tx=c.home.x+kernel.rr(-R,R),tz=c.home.z+kernel.rr(-R,R);
      if(c.group==="goats"||c.group==="dogs"){
        const herd=kernel.creatures.filter(o=>o.group===c.group&&o.deadT<=0);
        const cx=herd.reduce((a,o)=>a+o.home.x,0)/herd.length;
        const cz=herd.reduce((a,o)=>a+o.home.z,0)/herd.length;
        tx=kernel.lerp(tx,cx+kernel.rr(-6,6),.35);tz=kernel.lerp(tz,cz+kernel.rr(-6,6),.35);
      }
      c.target={x:tx,z:tz};
    }
    if(c.pauseT>0)kernel.stopActor(c,dt,opts);
    else{
      const d=kernel.steerActor(c,c.target.x,c.target.z,c.sp.speed*.62,dt,opts);
      if(d<.7)c.pauseT=kernel.rr(1,3.5);
    }
  }
  animateCreature(c,dt,time);
}

function updateCreatures(dt,time){
  /* 2026-12-30 野外擴充效能：>88m 怪物休眠（只跑死亡重生計時），
     同屏啟用 AI 上限自然受距離限制，手機 FPS 仍 PENDING 待實測。 */
  kernel.creatures.forEach(c=>{
    if(c.deadT<=0&&kernel.P&&Math.hypot(kernel.P.pos.x-c.pos.x,kernel.P.pos.z-c.pos.z)>88){
      if(c.root.visible)c.root.visible=false;
      return;
    }
    updateCreature(c,dt,time);
  });
  updateShards(dt);updateDrops(dt,time);updateButterflies(time);
}

/** 先註冊函數（等同原單檔閉包的函數提升），main 組裝時最先呼叫。 */
export function register(context) {
  kernel = context;
  kernel.spawnShards = spawnShards;
  kernel.spawnDrop = spawnDrop;
  kernel.damageCreature = damageCreature;
  kernel.updateCreatures = updateCreatures;
}

/** 依原單檔順序執行本模組的頂層敘述。 */
export async function init(context) {
  kernel = context;

/* ══════════ monster intelligence, shattering, drops and butterflies ══════════ */
_im = new kernel.THREE.Matrix4();
_iq = new kernel.THREE.Quaternion();
_iv = new kernel.V3();
_is = new kernel.V3();

shardMesh = new kernel.THREE.InstancedMesh(new kernel.THREE.TetrahedronGeometry(.16,0),
  new kernel.THREE.MeshStandardMaterial({color:0xffffff,roughness:.18,metalness:.08,
    emissive:0x1b5d6d,emissiveIntensity:.75,flatShading:true}),190);

shardMesh.frustumCulled=false;
shardMesh.castShadow=false;
kernel.scene.add(shardMesh);

shardData = [];
shardHead = 0;

for(let i=0;i<190;i++){shardData.push({life:0,max:1,p:new kernel.V3(0,-999,0),v:new kernel.V3(),
  r:new kernel.V3(),rv:new kernel.V3(),s:1});setInstance(shardMesh,i,0,-999,0,0)}

dropMesh = new kernel.THREE.InstancedMesh(new kernel.THREE.OctahedronGeometry(.24,0),
  new kernel.THREE.MeshStandardMaterial({color:0x9feaff,roughness:.1,metalness:.1,
    emissive:0x2fd8e8,emissiveIntensity:1.8,flatShading:true}),36);

dropMesh.frustumCulled=false;
kernel.scene.add(dropMesh);

dropData = [];
dropHead = 0;

for(let i=0;i<36;i++){dropData.push({active:false,p:new kernel.V3(),name:"",t:0});
  setInstance(dropMesh,i,0,-999,0,0)}

/* butterflies over the flower drifts; fireflies take the night shift */
butterflyC = kernel.cnv(64,48,(g,w,h)=>{
  g.clearRect(0,0,w,h);
  [-1,1].forEach(s=>{
    g.fillStyle="#ffffff";
    g.beginPath();g.ellipse(32+s*15,16,16,10,s*.55,0,7);g.fill();
    g.beginPath();g.ellipse(32+s*12,33,12,8,-s*.5,0,7);g.fill();
    g.fillStyle="rgba(35,28,45,.82)";
    g.beginPath();g.ellipse(32+s*19,14,5,4,s*.5,0,7);g.fill();
    g.beginPath();g.ellipse(32+s*13,34,4,3,0,0,7);g.fill();
  });
  g.fillStyle="#2c241c";g.beginPath();g.ellipse(32,24,3,15,0,0,7);g.fill();
});

butterflyMesh = new kernel.THREE.InstancedMesh(kernel.PLANE(.48,.36),
  new kernel.THREE.MeshBasicMaterial({map:kernel.tex(butterflyC,false),transparent:true,alphaTest:.12,
    side:kernel.THREE.DoubleSide,depthWrite:false}),38);

butterflyMesh.frustumCulled=false;
kernel.scene.add(butterflyMesh);

butterflyData = [];

(function(){
  const centers=[[-12,11],[12,17],[-18,-18],[20,-14],[-20,-62],[44,14],[66,4],[-8,-38],[16,-42]];
  const C=new kernel.THREE.Color(),cols=[0xffb45e,0x8fd8e8,0xe8a8c8,0xfff0b8,0xb8c8ff];
  for(let i=0;i<38;i++){
    const c=centers[i%centers.length];
    butterflyData.push({x:c[0]+kernel.rr(-5,5),z:c[1]+kernel.rr(-5,5),r:kernel.rr(1.5,5.5),
      sp:kernel.rr(.25,.65)*(kernel.rng()>.5?1:-1),ph:kernel.rr(0,20),h:kernel.rr(.7,2.4)});
    butterflyMesh.setColorAt(i,C.set(cols[i%cols.length]));
  }
  if(butterflyMesh.instanceColor)butterflyMesh.instanceColor.needsUpdate=true;
})();


kernel.creatures.forEach((c,i)=>{
  c.stimulus=0;c.perceiveT=(i%9)*.018;c.seenT=99;c.stunT=0;c.attackT=0;
  c.strikeT=0;c.pauseT=kernel.rr(0,2);c.moveW=0;c.windupDur=.6;
  c.rig.baseBodyY=c.rig.body.position.y;
  c.rig.baseHeadY=c.rig.head.position.y;
  c.rig.baseHeadZ=c.rig.head.position.z;
});
}
