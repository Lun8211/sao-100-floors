/**
 * 第 47 層 回憶之丘與繁花之城 — 怪物智能
 * 職責：植物怪物感知狀態機
 * 來源：原單檔 index.html 第 4836–4836 行（逐字保留，只改模組邊界）
 * 依賴（kernel 共享）：FX, M, SPH, Snd, V3, angDiff, angLerp, burst, charMat, clamp, damagePlayer, groundH, makeLabel, monsters, partMesh, placeLabel, player, resolveCollisions, rr, scene, toast
 * 匯出（kernel 共享）：updateMonsters
 */

let kernel;
const _mOthers=[],_mPool=[]; /* 碰撞 extra 重用，避免每怪每幀 filter/map 配置 */



/* ---------- 怪物感知狀態機 ---------- */
function updateMonsters(t,dt){
  if(kernel.player.stealthT>0)kernel.player.stealthT=Math.max(0,kernel.player.stealthT-dt);
  for(const m of kernel.monsters){
    if(m.dead>0){
      m.dead-=dt;
      if(m.label)m.label.style.display="none";
      if(m.dead<=0){ // 重生
        m.hp=m.maxhp;m.state="patrol";m.pos.set(m.home.x,0,m.home.z);m.root.visible=true;
        kernel.burst(m.pos.x,kernel.groundH(m.pos.x,m.pos.z)+1.4,m.pos.z,30,0x9fe0ff,2.4,1,.5,1.5);
      }
      continue;
    }
    const gy=kernel.groundH(m.pos.x,m.pos.z);
    const dx=kernel.player.pos.x-m.pos.x,dz=kernel.player.pos.z-m.pos.z,d=Math.hypot(dx,dz);
    const toP=Math.atan2(dx,dz);
    const inTown=kernel.player.pos.z>-20&&Math.abs(kernel.player.pos.x)<40;
    // 感知：視線錐 + 聽覺（衝刺更吵）
    const stealth=(kernel.player.stealthT||0)>0?.55:1; /* 香水：感知距離縮短 45% */
    const hearR=(kernel.player.sprint&&kernel.player.speed>4?13:kernel.player.speed>1?7:3.6)*stealth;
    const seen=!inTown&&d<m.sight*stealth&&Math.abs(kernel.angDiff(m.yaw,toP))<1.25;
    const heard=!inTown&&d<hearR;
    m.hurtT=Math.max(0,m.hurtT-dt);
    m.timer-=dt;
    let move=0,faceTarget=null;
    if(m.neutral){ /* 中立生物（晨露鹿）：玩家靠近就逃、不攻擊 */
      if(d<11){faceTarget=Math.atan2(m.pos.x-kernel.player.pos.x,m.pos.z-kernel.player.pos.z);move=3.4}
      m.state="patrol";m.alert=0;
    }else
    if(m.state==="patrol"){
      m.alert=Math.max(0,m.alert-dt*.5);
      if(m.timer<0){m.timer=kernel.rr(2.4,5);m.scanYaw=m.yaw+kernel.rr(-1.5,1.5);
        if(Math.hypot(m.pos.x-m.home.x,m.pos.z-m.home.z)>3)m.scanYaw=Math.atan2(m.home.x-m.pos.x,m.home.z-m.pos.z)}
      m.yaw=kernel.angLerp(m.yaw,m.scanYaw!==undefined?m.scanYaw:m.yaw,1-Math.exp(-1.1*dt));
      if(Math.hypot(m.pos.x-m.home.x,m.pos.z-m.home.z)>3.4)move=.8;
      if(seen||heard){m.state="alert";m.timer=2.6;m.alert=.25}
    }else if(m.state==="alert"){
      faceTarget=toP;
      m.alert+=(seen?1.5:heard?.8:-.4)*dt*(1.6-d/m.sight);
      if(m.alert>=1){m.state="chase";m.alert=1;
        // 呼叫同伴
        for(const o of kernel.monsters)if(o!==m&&o.dead<=0&&Math.hypot(o.pos.x-m.pos.x,o.pos.z-m.pos.z)<19&&o.state==="patrol"){
          o.state="alert";o.alert=.65;o.timer=3}
        kernel.burst(m.pos.x,gy+2.6*m.scale,m.pos.z,12,0xffd23e,1.6,.6,0,1);
      }
      else if(m.alert<=0||m.timer<0&&!seen&&!heard){m.state="patrol";m.alert=0}
    }else if(m.state==="chase"){
      faceTarget=toP;
      if(inTown||d>30){m.state="patrol";m.alert=0}
      else if(d<=m.range&&m.timer<=0){m.state="windup";m.timer=m.kind==="flytrap"?.62:m.kind==="anemone"?.78:.7;m.atkT=0}
      else if(d>m.range*.82)move=m.kind==="flytrap"?2.5:m.kind==="anemone"?1.7:1.35;
    }else if(m.state==="windup"){
      faceTarget=toP;m.atkT+=dt;
      if(m.timer<=0){
        m.state="attack";m.timer=m.kind==="gerbera"?.3:.24;m.atkT=0;
        if(m.kind==="flytrap"){
          kernel.Snd.bite();
          if(d<3.6&&Math.abs(kernel.angDiff(m.yaw,toP))<.8)kernel.damagePlayer(m.dmg,m.pos);
          kernel.burst(m.pos.x+Math.sin(m.yaw)*2,gy+1.7,m.pos.z+Math.cos(m.yaw)*2,16,0xc4e8a8,3,.6,-4);
        }else if(m.kind==="anemone"){
          kernel.Snd.bite();
          kernel.burst(m.pos.x,gy+.5,m.pos.z,36,0xc4a8e8,4.6,.8,-5,2);
          if(d<3.9){kernel.damagePlayer(m.dmg,m.pos);kernel.player.slowT=2.2;kernel.toast("麻痺花粉！移動變慢了","",1600)}
        }else{
          kernel.Snd.pollen();
          const mesh=kernel.partMesh([[kernel.SPH(.17,11,9),kernel.M(),0xffc94d],[kernel.SPH(.12,9,7),kernel.M(.1,.06,0),0xe8a83c]],kernel.charMat);
          const from=new kernel.V3(m.pos.x+Math.sin(m.yaw)*.5,gy+2.2*m.scale,m.pos.z+Math.cos(m.yaw)*.5);
          const tgt=new kernel.V3(kernel.player.pos.x+kernel.player.vel.x*.35,kernel.player.y+1.2,kernel.player.pos.z+kernel.player.vel.z*.35);
          const flight=kernel.clamp(d/11,.55,1.3);
          const vel=tgt.clone().sub(from).divideScalar(flight);
          vel.y+=1.6*flight;
          mesh.position.copy(from);kernel.scene.add(mesh);
          kernel.FX.projectiles.push({mesh,pos:from,vel,t:0,dmg:m.dmg});
        }
      }
    }else if(m.state==="attack"){
      m.atkT+=dt;
      if(m.timer<=0){m.state="recover";m.timer=m.kind==="gerbera"?1.5:1.15}
    }else if(m.state==="recover"){
      if(m.timer<=0)m.state=d<26&&!inTown?"chase":"patrol";
    }
    if(faceTarget!==null)m.yaw=kernel.angLerp(m.yaw,faceTarget,1-Math.exp(-(m.state==="windup"?2.2:4.5)*dt));
    if(move>0&&m.hurtT<=0){
      m.pos.x+=Math.sin(m.yaw)*move*dt;
      m.pos.z+=Math.cos(m.yaw)*move*dt;
      _mOthers.length=0;let _mi=0;
      for(const o of kernel.monsters){if(o===m||o.dead>0)continue;
        const e=_mPool[_mi]||(_mPool[_mi]={x:0,z:0,r:.9});_mi++;e.x=o.pos.x;e.z=o.pos.z;e.r=.9;_mOthers.push(e)}
      kernel.resolveCollisions(m.pos,.85*m.scale,_mOthers,kernel.groundH(m.pos.x,m.pos.z));
      m.shuffle=(m.shuffle||0)+dt*move*2.6;
    }
    // 動畫
    const sh=m.shuffle||0;
    m.root.position.set(m.pos.x,kernel.groundH(m.pos.x,m.pos.z)+Math.abs(Math.sin(sh))*.09*(move?1:0),m.pos.z);
    m.root.rotation.y=m.yaw;
    m.root.rotation.z=Math.sin(sh)*.05*(move?1:0)+(m.hurtT>0?Math.sin(t*46)*.07*m.hurtT*3:0);
    const breathe=Math.sin(t*1.6+m.ph);
    const wind=m.state==="windup"?kernel.clamp(m.atkT/.65,0,1):0;
    const atk=m.state==="attack"?1-kernel.clamp(m.atkT/.26,0,1):0;
    const aggro=(m.state==="chase"||m.state==="windup"||m.state==="attack")?1:m.state==="alert"?.5:0;
    if(m.kind==="flytrap"){
      m.neck.rotation.x=.14+breathe*.06+aggro*.22-wind*.55+atk*.95;
      m.neck.rotation.y=Math.sin(t*.7+m.ph)*.18*(1-aggro);
      m.neck.position.z=atk*.85-wind*.2;
      m.head.rotation.x=-.18+Math.sin(t*1.2+m.ph)*.08+wind*.4-atk*.5;
      const open=m.state==="attack"?.04:.34+breathe*.1+aggro*.3+wind*.75;
      for(const {j,s} of m.jaws)j.rotation.x=-s*open;
      m.base.scale.setScalar(1+breathe*.02+wind*.05);
    }else if(m.kind==="anemone"){
      m.crown.rotation.y=Math.sin(t*.5+m.ph)*.3;
      m.crown.position.y=1.55+breathe*.06+wind*.34-atk*.3;
      m.crown.scale.set(1+wind*.14,1-wind*.1+atk*.16,1+wind*.14);
      for(const tn of m.tentacles){
        tn.t.rotation.z=Math.sin(t*1.9+tn.ph)*.2-wind*.55+atk*.8;
        tn.t.rotation.x=Math.cos(t*1.5+tn.ph)*.16;
      }
      m.base.scale.set(1+breathe*.03,1-breathe*.02+wind*.07,1+breathe*.03);
    }else{
      m.neck.rotation.x=breathe*.07+aggro*.16-wind*.42+atk*.6;
      m.neck.rotation.z=Math.sin(t*.9+m.ph)*.09*(1-aggro*.7);
      m.head.rotation.x=.1+Math.sin(t*1.4+m.ph)*.09+wind*.3-atk*.4;
      m.head.rotation.z=Math.sin(t*1.1+m.ph)*.1+(m.state==="windup"?Math.sin(t*30)*.05:0);
      m.petals.forEach((p,i)=>{
        const f=1+Math.sin(t*2.2+p.ph)*.035+wind*.2-atk*.1;
        p.piv.scale.set(f,f,1);
        p.piv.rotation.z=Math.sin(t*.8+p.ph)*.06+wind*.2*(i?1:-1);
      });
    }
    if(m.hurtT>0)m.root.position.x+=Math.sin(t*60)*.05;
    // 名牌 + 血條 + 警戒
    if(!m.label){
      m.label=kernel.makeLabel("np foe");
      m.label.innerHTML="<div class='alert'></div><div class='dia'></div><div class='nm'>"+m.name+" Lv."+m.lv+"</div><div class='bar'><i></i></div>";
      m.barEl=m.label.querySelector("i");m.alertEl=m.label.querySelector(".alert");
    }
    m.barEl.style.width=kernel.clamp(m.hp/m.maxhp*100,0,100)+"%";
    m.alertEl.textContent=m.state==="alert"?"？":(aggro===1?"！":"");
    m.alertEl.style.color=m.state==="alert"?"#ffd23e":"#ff5a4d";
    { const entB=kernel.buildingAt?kernel.buildingAt(m.pos.x,m.pos.z):null;
      const show=kernel.ExpansionLogic
        ?kernel.ExpansionLogic.labelVisibleForInterior(kernel.playerInside?kernel.playerInside.id:null,entB?entB.id:null)
        :true;
      if(!show)m.label.style.display="none";
      else kernel.placeLabel(m.label,m.pos.x,kernel.groundH(m.pos.x,m.pos.z)+(m.kind==="gerbera"?3.6:3.2)*m.scale,m.pos.z,32);
    }
  }
}

/** 先註冊函數（等同原單檔閉包的函數提升），main 組裝時最先呼叫。 */
export function register(context) {
  kernel = context;
  kernel.updateMonsters = updateMonsters;
}

/** 依原單檔順序執行本模組的頂層敘述。 */
export async function init(context) {
  kernel = context;
}
