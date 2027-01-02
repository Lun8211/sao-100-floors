/**
 * 第 56 層 帕尼村與巨樹古道 — 玩家移動物理
 * 職責：加速、跳躍、攻擊時間軸、步頻
 * 來源：原單檔 index.html 第 5558–5650 行（逐字保留，只改模組邊界）
 * 依賴（kernel 共享）：$, DASH_SPEED, DASH_TIME, P, SFX, SWINGS, TAU, TRAIL_N, V3, angleDiff, applyHit, burst, clamp, closeDialogue, creatures, damp, dampAngle, groundH, highestSupport, joy, keys, lowestSupportAbove, moveInput, reduced, resolveCollisions, rig, rng, rr, shedDashGhost, snake, spring, startSwing, subtitle, toast, touchSprint, trailPts, updateStamina
 * 匯出（kernel 共享）：damagePlayer, movePlayerPhysics, perfTime, updatePlayer
 */

let kernel;


function updatePlayerHealth(dt){
  kernel.P.invuln=Math.max(0,kernel.P.invuln-dt);
  kernel.P.hurtT=Math.max(0,kernel.P.hurtT-dt*1.7);
  if(kernel.perfTime-kernel.P.lastDamage>7&&kernel.P.hp<kernel.P.maxHp)
    kernel.P.hp=Math.min(kernel.P.maxHp,kernel.P.hp+dt*2.2);
  const f=kernel.clamp(kernel.P.hp/kernel.P.maxHp,0,1),el=kernel.$("hpFill");
  el.style.width=(f*97)+"%";
  el.style.background=f<.25?"linear-gradient(180deg,#ffc2b8,#e84a38 45%,#9e1f16)":
    f<.55?"linear-gradient(180deg,#ffe2a8,#e8b23c 45%,#a86e14)":
    "linear-gradient(180deg,#b8f7c9,#37d67a 45%,#14a558)";
  kernel.$("hurt").style.opacity=kernel.reduced?kernel.P.hurtT*.35:kernel.P.hurtT*.82;
}

function respawnPlayer(){
  kernel.P.pos.set(-15.5,kernel.groundH(-15.5,3.2),3.2);
  kernel.P.vel.set(0,0,0);kernel.P.vy=0;kernel.P.grounded=true;kernel.P.hp=kernel.P.maxHp;kernel.P.invuln=2;kernel.P.dashT=0;
  kernel.P.stamina=kernel.P.maxStamina;kernel.P.stamDelay=0;
  kernel.P.supportKind="ground";kernel.P.atk=-1;
  kernel.creatures.forEach(c=>{c.alert=0;c.state=c.tame?"graze":"patrol";c.lastSeen=null});
  kernel.snake.alert=0;kernel.snake.attack=null;kernel.snake.attackT=0;
  if(typeof kernel.closeDialogue==="function")kernel.closeDialogue();
  kernel.clickMove=null;
  if(kernel.endFurniturePose)kernel.endFurniturePose();
  if(kernel.stopTelescope)kernel.stopTelescope(true);
  kernel.uiPanelOpen=false;
  kernel.toast("你在帕尼村廣場醒來 · 守門人把你拖了回來",4.2);
  kernel.subtitle("守門人","活著回來就好。門外那東西，不值得拿命換速度。",4);
}

function damagePlayer(amount,from,knock){
  if(!kernel.P.started||kernel.P.invuln>0||kernel.P.hp<=0)return false;
  amount=kernel.armorDamageMul?kernel.armorDamageMul(amount):amount; /* 防具減傷（trade.js） */
  kernel.P.hp=Math.max(0,kernel.P.hp-amount);kernel.P.invuln=.62;kernel.P.lastDamage=kernel.perfTime;kernel.P.hurtT=1;
  kernel.P.shake=Math.max(kernel.P.shake,kernel.clamp(amount*.045,.22,.68));
  kernel.SFX.hurt(amount>10);
  if(from){
    let dx=kernel.P.pos.x-from.x,dz=kernel.P.pos.z-from.z,d=Math.hypot(dx,dz);
    if(d<.01){dx=Math.sin(kernel.P.yaw);dz=Math.cos(kernel.P.yaw);d=1}
    kernel.P.vel.x+=dx/d*(knock||5);kernel.P.vel.z+=dz/d*(knock||5);
    if((knock||5)>7&&kernel.P.grounded){kernel.P.grounded=false;kernel.P.vy=3.2}
  }
  kernel.burst(kernel.P.pos.clone().add(new kernel.V3(0,1.25,0)),18,
    {cols:[0xff6a5e,0xffd0c2,0xffffff],s0:1.5,s1:5.5,g:7,life:.65});
  if(kernel.P.hp<=0)respawnPlayer();
  return true;
}

function movePlayerPhysics(dt){
  const horiz=Math.hypot(kernel.P.vel.x,kernel.P.vel.z)*dt;
  const steps=kernel.clamp(Math.ceil(Math.max(dt/.0167,horiz/.15,Math.abs(kernel.P.vy)*dt/.22)),1,20);
  const h=dt/steps;
  for(let i=0;i<steps;i++){
    const prevY=kernel.P.pos.y;
    kernel.P.pos.x+=kernel.P.vel.x*h;kernel.P.pos.z+=kernel.P.vel.z*h;
    const rr2=Math.hypot(kernel.P.pos.x,kernel.P.pos.z);
    if(rr2>196&&!kernel.bossInArena){kernel.P.pos.x*=196/rr2;kernel.P.pos.z*=196/rr2} /* 2026-12-30 野外擴充：邊界 168→196m（南溪谷+對角區） */
    if(!kernel.P.grounded){
      kernel.P.vy-=(kernel.P.dashT>0?5.2:21)*h;       // hang time through the dash
      kernel.P.pos.y+=kernel.P.vy*h;
    }
    let landed=false;
    if(!kernel.P.grounded&&kernel.P.vy<=0){
      const s=kernel.highestSupport(kernel.P.pos.x,kernel.P.pos.z,prevY+.28);
      if(kernel.P.pos.y<=s.y){
        kernel.P.pos.y=s.y;landed=true;
        const impact=kernel.clamp(-kernel.P.vy/12,.22,1);
        kernel.P.landSpring.v-=impact*7.5;
        kernel.P.vy=0;kernel.P.grounded=true;kernel.P.support=s.s;kernel.P.dashT=0;kernel.P.stamDelay=0;
        kernel.P.supportKind=s.s?(s.s.kind||"deck"):"ground";
        kernel.P.noise=Math.max(kernel.P.noise,10+impact*12);
        kernel.SFX.land();
        kernel.P.shake=Math.max(kernel.P.shake,impact*.16);
        kernel.burst(kernel.P.pos.clone().add(new kernel.V3(0,.12,0)),18,
          {cols:[0xb8a888,0x97876c],s0:1.4,s1:4.4,g:6,life:.8});
      }
    }
    const hit=kernel.resolveCollisions(kernel.P.pos,.36,1.82,{vel:kernel.P.vel});
    if(hit&&kernel.P.dashT>0&&hit.nx*kernel.P.dashDir.x+hit.nz*kernel.P.dashDir.z<-.55){
      kernel.P.dashT=0;                        // stone wins: no grinding through it
      kernel.P.shake=Math.max(kernel.P.shake,.14);
      kernel.burst(kernel.P.pos.clone().add(new kernel.V3(kernel.P.dashDir.x*.45,1.05,kernel.P.dashDir.z*.45)),14,
        {cols:[0xbdf0fa,0xc8b894,0xeaffff],s0:1,s1:3.6,g:6,life:.5});
    }
    if(kernel.P.grounded&&!landed){
      const s=kernel.highestSupport(kernel.P.pos.x,kernel.P.pos.z,prevY+.7);
      if(s.y<prevY-.94){
        kernel.P.grounded=false;kernel.P.vy=0;kernel.P.supportKind="air";kernel.P.support=null;
      }else{
        kernel.P.pos.y=s.y;kernel.P.support=s.s;
        kernel.P.supportKind=s.s?(s.s.kind||"deck"):"ground";
      }
    }else if(kernel.P.vy>0){
      const ceil=kernel.lowestSupportAbove(kernel.P.pos.x,kernel.P.pos.z,prevY+1.5);
      if(ceil&&kernel.P.pos.y+1.82>ceil.y-.1){
        kernel.P.pos.y=ceil.y-1.92;kernel.P.vy=Math.min(kernel.P.vy,0);
      }
    }
  }
}

function updatePlayer(dt,time){
  if(kernel.furniturePose||kernel.telescopeActive){ /* 躺/坐/望遠鏡：鎖移動，姿勢由 furniture/telescope 管 */
    kernel.P.vel.x*=Math.exp(-10*dt);kernel.P.vel.z*=Math.exp(-10*dt);
    kernel.P.atk=-1;kernel.P.jumpPrep=0;kernel.P.dashT=0;kernel.P.speed=0;
    updatePlayerHealth(dt);kernel.updateStamina(dt);
    return;
  }
  if(kernel.bossCinematicActive){ /* Boss 演出中鎖操作（相機由演出接管） */
    kernel.P.vel.x*=Math.exp(-8*dt);kernel.P.vel.z*=Math.exp(-8*dt);
    kernel.P.atk=-1;kernel.P.jumpPrep=0;kernel.P.dashT=0;
    kernel.P.invuln=Math.max(kernel.P.invuln,.5);
    kernel.movePlayerPhysics(dt);updatePlayerHealth(dt);kernel.updateStamina(dt);
    return;
  }
  const inp=kernel.moveInput(),mag=inp.mag,wish=inp.wish;
  const sprint=(kernel.keys.ShiftLeft||kernel.keys.ShiftRight||kernel.touchSprint||Math.hypot(kernel.joy.x,kernel.joy.y)>.92)&&kernel.P.atk<0;
  kernel.P.sprinting=sprint&&mag>.05;
  let topSpeed=(sprint?11.1:3.5)*(kernel.P.atk>=0?.16:1)*(kernel.P.jumpPrep>0?.25:1)*(kernel.carrySlow||1);
  if(kernel.P.grounded&&kernel.P.supportKind==="ladder")topSpeed=Math.min(topSpeed,2.35);
  if(kernel.P.grounded&&kernel.P.supportKind==="treestair")topSpeed=Math.min(topSpeed,sprint?9.2:3.5);
  const target=wish.clone().multiplyScalar(topSpeed*mag);
  if(kernel.P.dashT>0){
    if(mag>.05){                        // held input trims the line, never reverses it
      const cur=Math.atan2(kernel.P.dashDir.x,kernel.P.dashDir.z);
      const d=kernel.angleDiff(cur,Math.atan2(wish.x,wish.z));
      if(Math.abs(d)<=2.35){
        const a=cur+kernel.clamp(d,-1.15*dt,1.15*dt);
        kernel.P.dashDir.x=Math.sin(a);kernel.P.dashDir.z=Math.cos(a);kernel.P.yaw=a;
      }
    }
    kernel.P.dashT-=dt;
    const f=kernel.clamp(kernel.P.dashT/kernel.DASH_TIME,0,1);
    const sp=kernel.DASH_SPEED*(.82+.18*f);    // a breath of falloff at the end
    kernel.P.vel.x=kernel.P.dashDir.x*sp;kernel.P.vel.z=kernel.P.dashDir.z*sp;
    if(kernel.P.dashT<=0){kernel.P.vel.x*=.72;kernel.P.vel.z*=.72}   // hand back at sprint pace, not a glide
    kernel.P.dashFxT-=dt;
    if(kernel.P.dashFxT<=0){
      kernel.P.dashFxT=.028;kernel.shedDashGhost();
      kernel.burst(kernel.P.pos.clone().add(new kernel.V3(-kernel.P.dashDir.x*.3,.9+(kernel.rng()-.5)*.9,-kernel.P.dashDir.z*.3)),3,
        {cols:[0xbdf0fa,0xeaffff],s0:.4,s1:1.4,g:0,life:.4,drag:2,
         vx:-kernel.P.dashDir.x*7.5,vz:-kernel.P.dashDir.z*7.5,vy:0});
    }
  }else{
    // acceleration with weight: quick to start, a breath to stop
    const rate=!kernel.P.grounded?1.6:(mag>.05?7.5:5.2);
    kernel.P.vel.x=kernel.damp(kernel.P.vel.x,target.x,rate,dt);
    kernel.P.vel.z=kernel.damp(kernel.P.vel.z,target.z,rate,dt);
  }
  if(mag>.05&&kernel.P.atk<0&&kernel.P.dashT<=0){
    const wantYaw=Math.atan2(wish.x,wish.z);
    const before=kernel.P.yaw;
    kernel.P.yaw=kernel.dampAngle(kernel.P.yaw,wantYaw,kernel.P.grounded?10:3.2,dt);
    let d=((kernel.P.yaw-before+Math.PI*3)%kernel.TAU)-Math.PI;
    kernel.P.turnRate=kernel.damp(kernel.P.turnRate,kernel.clamp(d/Math.max(dt,.001)*.24,-1.2,1.2),8,dt);
  }else kernel.P.turnRate=kernel.damp(kernel.P.turnRate,0,6,dt);
  /* jump: crouch → launch → land with a spring */
  if(kernel.P.jumpPrep>0){
    kernel.P.jumpPrep-=dt;
    kernel.P.crouch=kernel.damp(kernel.P.crouch,.55,20,dt);
    if(kernel.P.jumpPrep<=0){
      kernel.P.vy=8.8;kernel.P.grounded=false;kernel.P.crouch=0;kernel.SFX.jump();
      kernel.burst(kernel.P.pos.clone().add(new kernel.V3(0,.15,0)),14,{cols:[0xb8a888,0x8a7a60],s0:1,s1:3.4,g:5,life:.7});
    }
  }else kernel.P.crouch=kernel.damp(kernel.P.crouch,0,10,dt);
  kernel.spring(kernel.P.landSpring,0,90,9.5,dt);
  kernel.P.landSpring.x=kernel.clamp(kernel.P.landSpring.x,-.12,.6);
  /* attack timeline, lunge, trail */
  if(kernel.P.atk>=0){
    const sw=kernel.SWINGS[kernel.P.atkIdx];
    kernel.P.atkT+=dt;
    const t=kernel.P.atkT/(sw.dur/(kernel.weaponStats?kernel.weaponStats().speedMul:1));
    if(t>.3&&t<.62&&kernel.P.grounded){
      const f=new kernel.V3(Math.sin(kernel.P.yaw),0,Math.cos(kernel.P.yaw));
      kernel.P.vel.addScaledVector(f,dt*(sw.heavy?17:12));
    }
    if(!kernel.P.atkHit&&t>=.48){kernel.P.atkHit=true;kernel.applyHit()}
    if(t>.16&&t<.82&&!(kernel.skillVfx&&kernel.skillVfx.ready)){
      /* 降級自製劍光：環狀池重用物件/V3，不再每幀 unshift+new（共用劍光就緒時在loop取樣） */
      kernel.rig.root.updateMatrixWorld(true);
      if(!kernel._trailRing)kernel._trailRing=Array.from({length:kernel.TRAIL_N},
        ()=>({age:9,base:new kernel.V3(),tip:new kernel.V3()}));
      kernel._trailHead=((kernel._trailHead||0)+1)%kernel.TRAIL_N;
      const _slot=kernel._trailRing[kernel._trailHead];
      _slot.age=0;
      kernel.rig.sword.localToWorld(_slot.base.set(0,.12,0));
      kernel.rig.sword.localToWorld(_slot.tip.set(0,kernel.weaponTipY||1.14,0));
      kernel.trailPts.length=0;
      for(let i=0;i<kernel.TRAIL_N;i++){
        const e=kernel._trailRing[(kernel._trailHead-i+kernel.TRAIL_N*2)%kernel.TRAIL_N];
        if(e.age<=.17)kernel.trailPts.push(e);
      }
    }
    if(t>=1){
      const next=(kernel.P.atkIdx+1)%3;
      if(kernel.P.atkBuffered)kernel.startSwing((kernel.P.atkQueueSeg||next+1)-1);
      else{kernel.P.atk=-1;kernel.P.atkIdx=next;kernel.P.atkIdle=0;
        if(kernel.skillVfx)kernel.skillVfx.end();
        kernel.rig.sword.userData.blade.material.emissiveIntensity=.25}
      kernel.P.atkQueueSeg=0;
    }
  }else{
    kernel.P.atkIdle=(kernel.P.atkIdle||0)+dt;
    if(kernel.P.atkIdle>1.1)kernel.P.atkIdx=0;
  }
  kernel.movePlayerPhysics(dt);
  /* 點擊移動受阻偵測：想走卻幾乎沒動 1.2s → 先改道繞行（nav-guide），
     改道失敗/次數用完才取消並提示（不原地磨牆） */
  if(kernel.clickMove&&mag>.05){
    if(kernel.P.speed<.3){kernel.P._cmStuck=(kernel.P._cmStuck||0)+dt;
      if(kernel.P._cmStuck>1.2){kernel.P._cmStuck=0;
        if(!(kernel.navGuide&&kernel.navGuide.onStuck())){
          kernel.clickMove=null;
          kernel.toast("前方受阻 · 找不到繞行路線，點擊移動已取消",2.2);}}}
    else kernel.P._cmStuck=0;
  }else kernel.P._cmStuck=0;
  if(kernel.clickMarker&&kernel.clickMarker.visible){
    const m=kernel.clickMarker;
    if(!kernel.clickMove){m.material.opacity-=dt*1.6;
      if(m.material.opacity<=0)m.visible=false;}
    else m.material.opacity=.65+Math.sin(time*6)*.25;
  }
  if(kernel.P.grounded&&kernel.P.dashT>0)kernel.P.dashT=0;
  kernel.P.speed=Math.hypot(kernel.P.vel.x,kernel.P.vel.z);
  kernel.P.accel=kernel.damp(kernel.P.accel,(kernel.P.speed-kernel.P.prevSpeed)/Math.max(dt,.001),7,dt);
  kernel.P.prevSpeed=kernel.P.speed;
  /* gait phase from distance — stride grows with speed, feet never skate */
  if(kernel.P.grounded&&kernel.P.speed>.15){
    const stride=.8+kernel.P.speed*.165;     // ~2.5 steps/s walking, not 3
    kernel.P.phase+=kernel.P.speed*dt/stride*Math.PI;
    const mark=Math.floor(kernel.P.phase/Math.PI);
    if(mark!==kernel.P.stepMark){
      kernel.P.stepMark=mark;kernel.SFX.step(kernel.P.speed>5);
      if(kernel.P.speed>4.6)kernel.burst(kernel.P.pos.clone().add(new kernel.V3(kernel.rr(-.2,.2),.08,kernel.rr(-.2,.2))),
        kernel.P.speed>8?10:4,{cols:[0xa89878,0xc8b894,0x8a7a60],s0:.5,s1:kernel.P.speed>8?3.2:1.6,g:4,life:.7});
    }
  }else if(kernel.P.grounded){
    // settle the feet together instead of freezing mid-stride
    const rest=Math.round(kernel.P.phase/Math.PI)*Math.PI;
    kernel.P.phase=kernel.damp(kernel.P.phase,rest,7,dt);
  }
  const baseNoise=kernel.P.atk>=0?17:kernel.P.speed>7?22:kernel.P.speed>3?12:kernel.P.speed>.4?7:3.5;
  kernel.P.noise=Math.max(baseNoise,kernel.P.noise-dt*18);
  kernel.$("speedfx").style.opacity=kernel.reduced?0:
    Math.max(kernel.clamp((kernel.P.speed-6.4)/4.7,0,1)*.72,kernel.P.dashW*.95);   // speed lines
  updatePlayerHealth(dt);
  kernel.updateStamina(dt);
}

/** 先註冊函數（等同原單檔閉包的函數提升），main 組裝時最先呼叫。 */
export function register(context) {
  kernel = context;
  kernel.damagePlayer = damagePlayer;
  kernel.movePlayerPhysics = movePlayerPhysics;
  kernel.updatePlayer = updatePlayer;
}

/** 依原單檔順序執行本模組的頂層敘述。 */
export async function init(context) {
  kernel = context;

/* ══════════ movement ══════════ */
kernel.perfTime = 0;
}
