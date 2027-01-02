/**
 * 第 56 層 帕尼村與巨樹古道 — 主迴圈
 * 職責：每幀更新順序與驗收掛鉤 window.__floor56
 * 來源：原單檔 index.html 第 6817–6954 行（逐字保留，只改模組邊界）
 * 依賴（kernel 共享）：$, DASH_COST, DASH_SPEED, DASH_STEER, DASH_TIME, DUMMY, FLY, NOTES, P, SFX, STAM_DELAY, STAM_REGEN_AIR, STAM_REGEN_GROUND, V3, adaptive, advanceDialogue, animateNPCs, animatePlayer, applyDayNight, audioTick, camera, clamp, closeDialogue, collideRock, colliderPush, colliders, composer, creatures, currentPrompt, damageCreature, damagePlayer, damp, dialogue, dmgPool, doInteract, doorOpen, doorS, doorTarget, dummy, dummyWob, dynamicColliders, flags, groundH, highestSupport, hitstop, keys, lineBlocked, moveInput, movePlayerPhysics, night, nightT, noteData, npcs, perfTime, queueAttack, queueJump, renderer, resolveCollisions, rig, rng, rockGeo, rr, scene, silenceShown, snake, snakeEyes, snakeJaw, snakeWeak, spawnNote, startAirDash, startDialogue, startGame, subtitle, supports, toast, toggleNight, updateAmbient, updateCamera, updateCreatures, updateDashGhosts, updateDoorColliders, updateFire, updateImp, updateLabels, updatePlayer, updatePrompts, updateSmoke, updateSnake, updateSnakeAI, updateSnakeColliders, updateStamina, updateTrail, useBloom
 * 匯出（kernel 共享）：（無）
 */

let kernel;
let last, firstFrame, frameNo, _eb;let _swordBase,_swordTip;


function loop(){
  requestAnimationFrame(loop);
  const nowMs=performance.now();
  const realDt=(nowMs-last)/1000;
  let dt=Math.min(.05,realDt);last=nowMs;
  const rawDt=dt;
  if(kernel.hitstop>0){kernel.hitstop-=dt;dt*=.07}                 // impact freeze
  if(kernel.bossCineSlowFactor)dt*=kernel.bossCineSlowFactor();    // Boss 擊殺演出慢動作
  kernel.perfTime+=dt;
  const time=kernel.perfTime;
  try{
    kernel.night=kernel.damp(kernel.night,kernel.nightT,1.15,rawDt);
    if(Math.abs(kernel.night-kernel.nightT)<.002)kernel.night=kernel.nightT;
    let lookTarget=null;
    if(kernel.P.started){
      kernel.updatePlayer(dt,time);
      lookTarget=kernel.updatePrompts();
      const dSnake=kernel.P.pos.distanceTo(kernel.snake.headPos);
      if(!lookTarget&&dSnake<44&&kernel.snake.dead===0)lookTarget=kernel.snake.headPos;
      /* Gemini：村內安全圈隱藏 Geocrawler 血條 HUD；近距離（<30m）/仇恨/戰鬥才顯示，
         離開 40m 且無仇恨才收起（遲滯避免閃爍）。combat 受擊時直接加 on，條件與此一致 */
      const inVillage=Math.hypot(kernel.P.pos.x,kernel.P.pos.z)<(kernel.WALL_R||36);
      const snakeEngaged=kernel.snake.alert>=1||!!kernel.snake.attack||kernel.snake.hitT>0;
      if(kernel.snake.dead===0&&(!inVillage||kernel.snake.attack)&&(dSnake<30||snakeEngaged))
        kernel.$("boss").classList.add("on");
      else if((inVillage&&!kernel.snake.attack)||(dSnake>40&&!snakeEngaged)||kernel.snake.dead>0)
        kernel.$("boss").classList.remove("on");
      if(kernel.night>.55&&dSnake<42&&kernel.snake.dead===0&&!kernel.silenceShown){
        kernel.silenceShown=true;
        kernel.subtitle("","蟲鳴，驟然停了。",3.2);
        kernel.snake.roarT=Math.max(kernel.snake.roarT,.7);kernel.SFX.roar();kernel.P.shake=Math.max(kernel.P.shake,.22);
      }
      if(dSnake>70)kernel.silenceShown=false;
    }
    if(kernel.updateFurniture)kernel.updateFurniture(dt);
    kernel.animatePlayer(dt,time,lookTarget);
    if(kernel.applyFurniturePose)kernel.applyFurniturePose();
    kernel.animateNPCs(dt,time);
    if(typeof kernel.updateExpansion==="function")kernel.updateExpansion(dt,time);
    if(typeof kernel.updateTrade==="function")kernel.updateTrade(dt,time);
    if(typeof kernel.updateWild==="function")kernel.updateWild(dt,time);
    if(typeof kernel.updateExt==="function")kernel.updateExt(dt,time);
    if(kernel.updateNavGuide)kernel.updateNavGuide(dt,time); /* 導航引導線/標記 */
    if(typeof kernel.updateArtPolish==="function")kernel.updateArtPolish(dt,time);
    if(kernel.updateLabyrinthGate)kernel.updateLabyrinthGate(dt,time);
    kernel.updateCreatures(dt,time);
    if(kernel.updateBoss)kernel.updateBoss(dt,time);
    /* serpent state */
    if(kernel.snake.sleeping&&kernel.snake.dead===0)kernel.snake.sleepT=kernel.damp(kernel.snake.sleepT,1,.14,dt);
    kernel.snake.awake=1-kernel.snake.sleepT;
    kernel.snake.hitT=Math.max(0,kernel.snake.hitT-dt*2.4);
    kernel.snake.roarT=Math.max(0,kernel.snake.roarT-dt*.55);
    if(kernel.snake.dead>0){kernel.snake.dead-=dt;
      if(kernel.snake.dead<=0){kernel.snake.hp=kernel.snake.max;kernel.snake.sleepT=0;kernel.snake.sleeping=false;
        kernel.$("bosshpFill").style.transform="scaleX(1)";
        kernel.toast("峽谷深處，鐵甲重新盤踞（原型重生）",3.6)}}
    {const dh=kernel.P.pos.distanceTo(kernel.snake.headPos),detail=dh<40;
      kernel.snakeJaw.visible=detail;kernel.snakeWeak.visible=detail;
      kernel.snakeEyes.forEach(e=>e.visible=detail);}
    kernel.updateSnakeAI(dt,time);
    /* 效能：玩家遠離峽谷（>150m）時蛇身矩陣每 20 幀更新一次，
       近距離/交戰全速；碰撞體同步降頻（遠距不影響玩法） */
    {const sd=kernel.P.pos.distanceTo(kernel.snake.headPos);
     if(sd<150||kernel.snake.alert>0||frameNo%20===0){
       kernel.updateSnake(time,dt);
       kernel.updateSnakeColliders(time);
     }}
    if(kernel.snake.sleepT>.6&&kernel.rng()<dt*1.4)
      kernel.spawnNote(kernel.snake.headPos.clone().add(new kernel.V3(kernel.rr(-1.5,1.5),2,kernel.rr(-1.5,1.5))));
    /* door, dummy, flags */
    kernel.doorOpen=kernel.damp(kernel.doorOpen,kernel.doorTarget,1.6,dt);
    kernel.doorS.rotation.y=-kernel.doorOpen*1.68+Math.sin(time*.8)*.012*(kernel.doorOpen>.1&&kernel.doorOpen<.9?1:.3);
    kernel.updateDoorColliders();
    kernel.dummyWob*=Math.exp(-3.2*dt);
    kernel.dummy.rotation.x=Math.sin(time*17)*.14*kernel.dummyWob;
    kernel.dummy.rotation.z=Math.cos(time*14.5)*.1*kernel.dummyWob;
    kernel.dummy.visible=Math.hypot(kernel.P.pos.x-kernel.DUMMY.x,kernel.P.pos.z-kernel.DUMMY.z)<36;
    kernel.flags.forEach((f,i)=>{
      if(!f.mesh)return;
      f.mesh.visible=Math.hypot(kernel.P.pos.x-f.x,kernel.P.pos.z-f.z)<105;
      if(!f.mesh.visible)return;
      const p=f.mesh.geometry.attributes.position,base=f.mesh.userData.base;
      for(let j=0;j<p.count;j++){
        const x=base[j*3],y=base[j*3+1],t=x/(3*f.s);
        p.setZ(j,Math.sin(time*5.2-t*7+i*2+y*1.5)*.34*t*f.s+Math.sin(time*9-t*13)*.1*t);
        p.setY(j,y+Math.sin(time*3.4-t*5+i)*.12*t*f.s-t*t*.22*f.s);
      }
      p.needsUpdate=true;
      f.mesh.rotation.y=f.ry+Math.sin(time*.4+i)*.16;
    });
    kernel.dmgPool.forEach(d=>{if(d.life>0){d.life-=rawDt;
      d.s.position.y+=d.vy*rawDt;d.vy*=Math.exp(-2.4*rawDt);
      d.s.material.opacity=kernel.clamp(d.life/.4,0,1);
      if(d.life<=0)d.s.visible=false}});
    kernel.updateTrail(rawDt);kernel.updateDashGhosts(rawDt);
    if(kernel.skillVfx){
      if(kernel.skillVfx.ready&&kernel.P.atk>=0){ /* animatePlayer後沿劍身取樣 */
        if(!_swordBase){_swordBase=new kernel.V3();_swordTip=new kernel.V3();}
        kernel.rig.root.updateMatrixWorld(true);
        kernel.rig.sword.localToWorld(_swordBase.set(0,.12,0));
        kernel.rig.sword.localToWorld(_swordTip.set(0,kernel.weaponTipY||1.14,0));
        kernel.skillVfx.sample(_swordBase,_swordTip);
      }
      kernel.skillVfx.update(rawDt);
    }
    kernel.FLY.p.visible=kernel.night>.03;
    kernel.NOTES.p.visible=kernel.noteData.some(d=>d.life>0);
    kernel.updateImp(dt);kernel.updateFire(time,dt);kernel.updateSmoke(time,dt,kernel.night);
    kernel.updateAmbient(time,dt,kernel.night,kernel.P.pos);
    kernel.applyDayNight(time);
    kernel.audioTick(time,kernel.night,kernel.P.pos);
    kernel.updateCamera(rawDt,time);
    kernel.updateLabels();
    kernel.adaptive(Math.min(realDt,2));
    frameNo++;if(frameNo%2===0)kernel.renderer.shadowMap.needsUpdate=true;
    kernel.renderFrame();
    if(firstFrame){firstFrame=false;
      console.log("Floor 56 — draw calls:",kernel.renderer.info.render.calls,
        "triangles:",kernel.renderer.info.render.triangles);}
  }catch(e){
    const d=kernel.$("err");d.style.display="block";d.textContent="發生錯誤："+(e.stack||e.message||e);
    throw e;
  }
}

/** 先註冊函數（等同原單檔閉包的函數提升），main 組裝時最先呼叫。 */
export function register(context) {
  kernel = context;
}

/** 依原單檔順序執行本模組的頂層敘述。 */
export async function init(context) {
  kernel = context;

/* ══════════ main loop ══════════ */
last = performance.now();
firstFrame = true;
frameNo = 0;

window.__floor56={renderer: kernel.renderer,scene: kernel.scene,camera: kernel.camera,P: kernel.P,snake: kernel.snake,rig: kernel.rig,npcs: kernel.npcs,creatures: kernel.creatures,colliders: kernel.colliders,supports: kernel.supports,
  dynamicColliders: kernel.dynamicColliders,keys: kernel.keys,startGame: kernel.startGame,toggleNight: kernel.toggleNight,queueAttack: kernel.queueAttack,queueJump: kernel.queueJump,doInteract: kernel.doInteract,
  animatePlayer: kernel.animatePlayer,animateNPCs: kernel.animateNPCs,updatePlayer: kernel.updatePlayer,updateCreatures: kernel.updateCreatures,updateCamera: kernel.updateCamera,applyDayNight: kernel.applyDayNight,
  updateSnake: kernel.updateSnake,updateSnakeAI: kernel.updateSnakeAI,updateSnakeColliders: kernel.updateSnakeColliders,groundH: kernel.groundH,resolveCollisions: kernel.resolveCollisions,highestSupport: kernel.highestSupport,
  lineBlocked: kernel.lineBlocked,damageCreature: kernel.damageCreature,damagePlayer: kernel.damagePlayer,startDialogue: kernel.startDialogue,advanceDialogue: kernel.advanceDialogue,closeDialogue: kernel.closeDialogue,
  startAirDash: kernel.startAirDash,updateStamina: kernel.updateStamina,moveInput: kernel.moveInput,rockGeo: kernel.rockGeo,collideRock: kernel.collideRock,colliderPush: kernel.colliderPush,movePlayerPhysics: kernel.movePlayerPhysics,
  dash:{speed:kernel.DASH_SPEED,time:kernel.DASH_TIME,cost:kernel.DASH_COST,steer:kernel.DASH_STEER,
    regenGround:kernel.STAM_REGEN_GROUND,regenAir:kernel.STAM_REGEN_AIR,delay:kernel.STAM_DELAY},
  setNight:v=>{kernel.nightT=v;kernel.night=v},getNight:()=>kernel.night,
  getDialogue:()=>kernel.dialogue,getPrompt:()=>kernel.currentPrompt,
  setDoor:v=>{kernel.doorTarget=v;kernel.doorOpen=v;kernel.doorS.rotation.y=-v*1.68;kernel.updateDoorColliders()},
  expansion:()=>({state:kernel.expState,buildings:(kernel.buildings||[]).map(b=>({id:b.id,name:b.name,
      doorOpen:b.door?b.door.open:null,door:{x:b.door.cx,z:b.door.cz},spots:b.spots})),
    explore:kernel.explore?{chests:kernel.explore.chests.map(c=>({id:c.id,opened:c.opened,x:c.x,z:c.z})),
      stelae:kernel.explore.stelae.map(s=>({id:s.id,done:s.done})),
      viewpoints:kernel.explore.viewpoints.map(v=>({id:v.id,done:v.done})),
      devices:Object.fromEntries(Object.entries(kernel.explore.devices).map(([k,v])=>
        [k,Array.isArray(v)?v.map(l=>({on:l.on})):{on:v.on,open:v.open,up:v.up,raised:v.raised,lift:v.lift}]))}:null,
    npcSched:kernel.npcs.map(n=>({name:n.name,title:n.title,x:n.pos.x,z:n.pos.z,
      mode:n.sched?n.sched.mode:null,building:n.sched&&n.sched.building?n.sched.building.id:null,
      inside:kernel.buildingAt?!!kernel.buildingAt(n.pos.x,n.pos.z,n.pos.y):null})),
    schedTeleports:kernel.schedTeleports||0,well:kernel.wellState,
    escort:kernel.escortState,statue:kernel.masonStatue?kernel.masonStatue.stage:null}),
  expHooks:{forceNpcIndoor:kernel.forceNpcIndoor,startChisel:kernel.startChiselGame,
    startWellDraw:kernel.startWellDraw,rhythmHit:kernel.rhythmHit,rhythmState:kernel.rhythmState,rhythmJudge:kernel.rhythmJudge,
    startEscort:kernel.startEscort,ringBell:kernel.ringBell,buyItem:kernel.buyItem,
    sellItem:kernel.sellItem,openChest:kernel.openChestById,resetSave:kernel.resetExpansionSave},
  getDoor:()=>({open:kernel.doorOpen,target:kernel.doorTarget}),
  navGuide:kernel.navGuide,
  teleport:(x,z,y,yaw)=>{kernel.P.pos.set(x,y==null?kernel.groundH(x,z):y,z);kernel.P.vel.set(0,0,0);
    kernel.P.vy=0;kernel.P.grounded=true;if(yaw!=null)kernel.P.yaw=yaw;return kernel.P.pos},
  debugState:()=>{
    const nearNPC=kernel.npcs.slice().sort((a,b)=>
      Math.hypot(kernel.P.pos.x-a.pos.x,kernel.P.pos.z-a.pos.z)-Math.hypot(kernel.P.pos.x-b.pos.x,kernel.P.pos.z-b.pos.z))[0];
    const nearMonster=kernel.creatures.filter(c=>c.deadT<=0).slice().sort((a,b)=>
      Math.hypot(kernel.P.pos.x-a.pos.x,kernel.P.pos.z-a.pos.z)-Math.hypot(kernel.P.pos.x-b.pos.x,kernel.P.pos.z-b.pos.z))[0];
    return {
      player:{x:kernel.P.pos.x,y:kernel.P.pos.y,z:kernel.P.pos.z,hp:kernel.P.hp,speed:kernel.P.speed,grounded:kernel.P.grounded,
        supportKind:kernel.P.supportKind,noise:kernel.P.noise,vy:kernel.P.vy,yaw:kernel.P.yaw,
        dashT:kernel.P.dashT,stamina:kernel.P.stamina,maxStamina:kernel.P.maxStamina,stamDelay:kernel.P.stamDelay,
        dashReady:!kernel.P.grounded&&kernel.P.dashT<=0&&kernel.P.stamina>=kernel.DASH_COST,
        loot:Object.assign({},kernel.P.loot)},
      door:{open:kernel.doorOpen,target:kernel.doorTarget},
      dialogue:kernel.dialogue?{name:kernel.dialogue.npc.name,i:kernel.dialogue.i,chars:kernel.dialogue.chars}:null,
      prompt:kernel.currentPrompt?kernel.currentPrompt.txt:null,
      nearestNPC:nearNPC?{name:nearNPC.name,x:nearNPC.pos.x,z:nearNPC.pos.z,
        action:nearNPC.action,moveSpeed:nearNPC.moveSpeed}:null,
      nearestMonster:nearMonster?{name:nearMonster.name,type:nearMonster.type,
        x:nearMonster.pos.x,z:nearMonster.pos.z,hp:nearMonster.hp,alert:nearMonster.alert,
        state:nearMonster.state}:null,
      monsters:kernel.creatures.map(c=>({name:c.name,type:c.type,hp:c.hp,alert:c.alert,
        state:c.state,x:c.pos.x,z:c.pos.z,deadT:c.deadT})),
      snake:{hp:kernel.snake.hp,alert:kernel.snake.alert,attack:kernel.snake.attack?kernel.snake.attack.type:null,
        sleepT:kernel.snake.sleepT,head:{x:kernel.snake.headPos.x,y:kernel.snake.headPos.y,z:kernel.snake.headPos.z}},
      counts:{colliders:kernel.colliders.length,dynamic:kernel.dynamicColliders.length,supports:kernel.supports.length,
        npcs:kernel.npcs.length,creatures:kernel.creatures.length},
      render:{calls:kernel.renderer.info.render.calls,triangles:kernel.renderer.info.render.triangles},
      lookout:window.__treeLookout||null,
    };
  }};

_eb = kernel.$("enter");
_eb.disabled=false;
_eb.textContent="進入樓層";

requestAnimationFrame(loop);
}
