/**
 * 第 47 層 回憶之丘與繁花之城 — NPC 智能
 * 職責：NPC 作息、移動與對話智能
 * 來源：原單檔 index.html 第 4649–4669 行（逐字保留，只改模組邊界）
 * 依賴（kernel 共享）：SHRINE, angDiff, angLerp, anim, burst, clamp, damp, dlgState, groundH, makeLabel, npcs, pick, placeLabel, player, poseChar, poseDragon, quest, resolveCollisions, rr, setQuest, showBubble
 * 匯出（kernel 共享）：updateNPCs
 */

let kernel;
let GREETINGS, CHATTER, chatterT;
const _others=[];const _othersPool=[]; /* 碰撞 extra 重用陣列/物件，避免每 NPC 每幀 filter/map 配置 */



/* ---------- NPC 智能 ---------- */
function moveToward(n,tx,tz,speed,dt,stopD){
  const dx=tx-n.pos.x,dz=tz-n.pos.z,d=Math.hypot(dx,dz);
  if(d<(stopD||.4)){n.speed=kernel.damp(n.speed,0,8,dt);return true}
  const desired=Math.atan2(dx,dz);
  // 避障轉向（2026-12-29 修復 3）：前方 0.9m 有碰撞體就往較空的一側偏轉，
  // 不再頂著家具/樹/牆同方向硬走。左右各探一點，選自由的一側。
  if(kernel.isFreeSpot&&d>1.0){
    const fx=Math.sin(desired),fz=Math.cos(desired);
    const py=n._supY!==undefined?n._supY:kernel.groundH(n.pos.x,n.pos.z);
    if(!kernel.isFreeSpot(n.pos.x+fx*.95,n.pos.z+fz*.95,.34,py)){
      const side=(n._escSide||1);
      const lx=n.pos.x+Math.cos(desired)*side*1.0+fx*.45;
      const lz=n.pos.z-Math.sin(desired)*side*1.0+fz*.45;
      const rx2=n.pos.x-Math.cos(desired)*side*1.0+fx*.45;
      const rz2=n.pos.z+Math.sin(desired)*side*1.0+fz*.45;
      const freeL=kernel.isFreeSpot(lx,lz,.34,py),freeR=kernel.isFreeSpot(rx2,rz2,.34,py);
      if(freeL||freeR){
        const tx2=freeL?lx:rx2,tz2=freeL?lz:rz2;
        n.yaw=kernel.angLerp(n.yaw,Math.atan2(tx2-n.pos.x,tz2-n.pos.z),1-Math.exp(-7*dt));
        n.speed=kernel.damp(n.speed,speed*.72,5,dt);
        n.pos.x+=Math.sin(n.yaw)*n.speed*dt;
        n.pos.z+=Math.cos(n.yaw)*n.speed*dt;
        return false;
      }
    }
  }

  n.yaw=kernel.angLerp(n.yaw,desired,1-Math.exp(-6*dt));
  const align=kernel.clamp(1-Math.abs(kernel.angDiff(n.yaw,desired))/1.4,.15,1);
  n.speed=kernel.damp(n.speed,speed*align*kernel.clamp(d/1.4,.35,1),5,dt);
  n.pos.x+=Math.sin(n.yaw)*n.speed*dt;
  n.pos.z+=Math.cos(n.yaw)*n.speed*dt;
  return false;
}

function updateNPCs(t,dt){
  chatterT-=dt;
  if(chatterT<0){
    chatterT=kernel.rr(9,17);
    const [a,b,ta,tb]=kernel.pick(CHATTER);
    const na=kernel.npcs.find(n=>n.id===a),nb=kernel.npcs.find(n=>n.id===b);
    if(na&&nb&&Math.hypot(na.pos.x-kernel.player.pos.x,na.pos.z-kernel.player.pos.z)<30){
      kernel.showBubble(na,ta,3.4);
      setTimeout(()=>{if(nb)kernel.showBubble(nb,tb,3.4)},2100);
    }
  }
  for(const n of kernel.npcs){
    const dp=Math.hypot(kernel.player.pos.x-n.pos.x,kernel.player.pos.z-n.pos.z);
    // 遠距降級（2026-12-23 人口填充效能；2026-12-27 合批輪收緊）：
    // >42m 隱藏+跳過姿勢、22-42m 關投影（陰影 pass 是 draw calls 大來源）
    if(n.id!=="rei"&&!n.talking){
      if(dp>42){
        if(n.ch.root.visible){n.ch.root.visible=false;
          if(n.label)n.label.style.display="none";
          if(n.bubbleEl)n.bubbleEl.style.display="none";}
        continue;
      }
      if(!n.ch.root.visible)n.ch.root.visible=true;
      /* 遠距 LOD（2026-12-27）：>18m 用低模代理 1 mesh，近距切回完整模型 */
      if(n._proxy&&n._detail){
        const far=dp>18&&!n.talking;
        if(n._proxy.visible!==far){n._proxy.visible=far;n._detail.visible=!far;}
      }
      const shadow=dp<22;
      if(n._shadowOn!==shadow){n._shadowOn=shadow;
        if(!n._meshes){n._meshes=[];n.ch.root.traverse(m=>{if(m.isMesh)n._meshes.push(m)})}
        for(const m of n._meshes)m.castShadow=shadow;}
    }
    let action=n.action,lookYaw=0,lookPitch=0,crouch=0,lifeAction;
    n.greeted=Math.max(0,(n.greeted||0)-dt);
    n.waveT=Math.max(0,(n.waveT||0)-dt);
    // 看向玩家
    if(dp<7.5){
      const toP=Math.atan2(kernel.player.pos.x-n.pos.x,kernel.player.pos.z-n.pos.z);
      lookYaw=kernel.clamp(kernel.angDiff(n.yaw,toP),-1.1,1.1);
      lookPitch=kernel.clamp((kernel.player.y+1.55-(kernel.groundH(n.pos.x,n.pos.z)+1.55))/Math.max(1.5,dp),-.3,.3)*-.6;
      if(dp<5&&n.greeted<=0&&!n.talking&&kernel.quest.stage>=0&&n.id!=="rei"){
        n.greeted=26;n.waveT=1.7;
        if(Math.random()<.75)kernel.showBubble(n,kernel.pick(GREETINGS),2.6);
      }
    }
    if(n.talking||(kernel.dlgState&&kernel.dlgState.npc===n)){
      n.speed=kernel.damp(n.speed,0,9,dt);
      const toP=Math.atan2(kernel.player.pos.x-n.pos.x,kernel.player.pos.z-n.pos.z);
      if(!n.sitting)n.yaw=kernel.angLerp(n.yaw,toP,1-Math.exp(-7*dt));
      lookYaw=kernel.clamp(kernel.angDiff(n.yaw,toP),-1,1);
      action=n.sitting?"talk":"talk";
    }else if(kernel.npcLifeControl&&(lifeAction=kernel.npcLifeControl(n,t,dt))!==undefined){
      action=lifeAction; /* 世界擴充作息接管（進建築/回家） */
    }else if(n.id==="rei"){
      if(kernel.quest.stage===1){
        const back=2.3;
        const tx=kernel.player.pos.x-Math.sin(kernel.player.yaw)*back+Math.cos(kernel.player.yaw)*.9;
        const tz=kernel.player.pos.z-Math.cos(kernel.player.yaw)*back-Math.sin(kernel.player.yaw)*.9;
        const d=Math.hypot(tx-n.pos.x,tz-n.pos.z);
        if(d>34){n.pos.set(kernel.player.pos.x+2,0,kernel.player.pos.z+2);kernel.resolveCollisions(n.pos,.34)} /* 玲音瞬移後立即解碰撞 */
        else if(d>1.1)moveToward(n,tx,tz,d>7?7.4:d>3.4?4.6:2.6,dt,1.0);
        else{n.speed=kernel.damp(n.speed,0,8,dt);
          if(dp<6)n.yaw=kernel.angLerp(n.yaw,Math.atan2(kernel.player.pos.x-n.pos.x,kernel.player.pos.z-n.pos.z),1-Math.exp(-4*dt));}
        action=n.speed>.4?null:"carry";
        // 沿途台詞
        n.lineT=(n.lineT||14)-dt;
        if(n.lineT<0&&n.speed>.5){n.lineT=kernel.rr(16,26);
          kernel.showBubble(n,kernel.pick(["琉璃最喜歡這條櫻花道了。","再一下下就到了……","謝謝你陪我來，真的。",
            "花瓣好多，像下雪一樣。","小心，前面花田有怪物的味道。","琉璃，等我。"]),3.2)}
        if(Math.hypot(kernel.player.pos.x-kernel.SHRINE.x,kernel.player.pos.z-kernel.SHRINE.z)<10&&kernel.quest.stage===1)
          kernel.setQuest("靈魂之花","到白石花床前，讓靈魂之花綻放");
      }else if(kernel.quest.stage===2){
        moveToward(n,kernel.SHRINE.x+1.8,kernel.SHRINE.z+3.2,2.4,dt,.3);
        if(n.speed<.3){n.yaw=kernel.angLerp(n.yaw,Math.atan2(kernel.SHRINE.x-n.pos.x,kernel.SHRINE.z-n.pos.z),1-Math.exp(-5*dt));action="pray"}
      }else if(kernel.quest.stage>=3){
        action=n.speed>.4?null:"talk";
        n.timer-=dt;
        if(n.timer<0){n.timer=kernel.rr(4,9);
          n.target={x:kernel.SHRINE.x+kernel.rr(-6,6),z:kernel.SHRINE.z+kernel.rr(2,8)}}
        if(n.target)moveToward(n,n.target.x,n.target.z,1.7,dt,.5);
      }else{
        action="pray";
        n.yaw=kernel.angLerp(n.yaw,Math.PI+Math.sin(t*.2)*.2,1-Math.exp(-2*dt));
        n.speed=kernel.damp(n.speed,0,8,dt);
      }
    }else if(n.id==="yuma"||n.id==="aoi"){
      const A=kernel.anim.coupleA;
      if(n.id==="yuma"){
        const route=[[2,26],[3,12],[2.4,-2],[3,-15],[0,-19],[-3,-13],[-2.4,2],[-4,14],[-6,24],[0,29.5]];
        n.timer-=dt;
        if(n.pauseT>0){n.pauseT-=dt;n.speed=kernel.damp(n.speed,0,7,dt);
          n.yaw=kernel.angLerp(n.yaw,Math.atan2(kernel.anim.coupleB.pos.x-n.pos.x,kernel.anim.coupleB.pos.z-n.pos.z),1-Math.exp(-4*dt));
          action="talk";
        }else if(moveToward(n,route[n.wp%route.length][0],route[n.wp%route.length][1],1.55,dt,.6)){
          n.wp++;if(Math.random()<.45)n.pauseT=kernel.rr(3,7);
        }
        action=n.pauseT>0?action:"hold";n.holdSide=1;
      }else{
        const tx=A.pos.x+Math.cos(A.yaw)*.95,tz=A.pos.z-Math.sin(A.yaw)*.95;
        const d=Math.hypot(tx-n.pos.x,tz-n.pos.z);
        if(d>.35)moveToward(n,tx,tz,kernel.clamp(d*2.2,1.2,4.4),dt,.25);
        else{n.speed=kernel.damp(n.speed,0,8,dt);
          n.yaw=kernel.angLerp(n.yaw,A.pauseT>0?Math.atan2(A.pos.x-n.pos.x,A.pos.z-n.pos.z):A.yaw,1-Math.exp(-5*dt));}
        action=A.pauseT>0&&n.speed<.4?"talk":"hold";n.holdSide=-1;
      }
    }else if(n.id==="pico"){
      n.timer-=dt;
      if(n.timer<0){n.timer=kernel.rr(2.5,6);
        n.target={x:kernel.rr(-18,14),z:kernel.rr(-46,-27)};
        if(Math.random()<.4)kernel.showBubble(n,kernel.pick(["蝴蝶！等我！","這隻是藍色的！","嘿咻——","花粉沾到鼻子了，哈啾！"]),2.2);}
      if(n.target&&moveToward(n,n.target.x,n.target.z,3.6,dt,.5)){crouch=.55;action="arrange"}
    }else if(n.id==="bride"||n.id==="groom"){
      const other=n.id==="bride"?kernel.anim.groom:kernel.anim.bride;
      n.speed=kernel.damp(n.speed,0,8,dt);
      n.yaw=kernel.angLerp(n.yaw,Math.atan2(other.pos.x-n.pos.x,other.pos.z-n.pos.z)+Math.sin(t*.4+(n.id==="bride"?0:2))*.16,1-Math.exp(-3*dt));
      const cyc=(t*.09+(n.id==="bride"?0:.5))%1;
      action=cyc<.42?"talk":cyc<.55?"pray":null;
    }else if(n.route){
      n.timer-=dt;
      if(n.pauseT>0){n.pauseT-=dt;n.speed=kernel.damp(n.speed,0,7,dt)}
      else if(moveToward(n,n.route[n.wp%n.route.length][0],n.route[n.wp%n.route.length][1],n.id==="bard"?1.7:1.45,dt,.55)){
        n.wp++;n.pauseT=kernel.rr(3.5,8);
        n.yaw+=kernel.rr(-.8,.8);
      }
      if(n.speed>.45)action=n.id==="marian"?"carry":null;
    }else{
      n.speed=kernel.damp(n.speed,0,8,dt);
      if(!n.sitting&&dp>4.5)n.yaw=kernel.angLerp(n.yaw,n.home.yaw+Math.sin(t*.26+n.pos.x)*.3,1-Math.exp(-2*dt));
    }
    if(n.waveT>0&&n.speed<2.4)action="wave";
    if(!n.sitting){
      _others.length=0;let _oi=0;
      for(const o of kernel.npcs){if(o===n)continue;
        const e=_othersPool[_oi]||(_othersPool[_oi]={x:0,z:0,r:.34});_oi++;
        e.x=o.pos.x;e.z=o.pos.z;e.r=.34;_others.push(e)}
      kernel.resolveCollisions(n.pos,.34,_others,n._supY!==undefined?n._supY:kernel.groundH(n.pos.x,n.pos.z));
    }
    // 卡住偵測/脫困（2026-12-29 修復 3）：含作息 travel；1.0 秒窗口、
    // 換邊側移（左右交替，不再同方向硬擠），作息路點插入繞行點、多次卡住跳過該路點。
    n.stuckT=(n.stuckT||0)+dt;
    if(n.stuckT>1.0){
      const moved=n.lastPos?Math.hypot(n.pos.x-n.lastPos[0],n.pos.z-n.lastPos[1]):9;
      const travelling=n.life&&n.life.state==='travel';
      const wantMove=travelling||n.speed>.25;
      if(wantMove&&kernel.ExpansionLogic&&kernel.ExpansionLogic.npcStuck(
          {speed:Math.max(n.speed,travelling?.6:0),moved,windowSec:n.stuckT})){
        n._escSide=-(n._escSide||1); // 換邊
        const py=n._supY!==undefined?n._supY:kernel.groundH(n.pos.x,n.pos.z);
        let escaped=false;
        for(const side of [n._escSide,-n._escSide])for(const r of [.95,1.35]){
          const nx=n.pos.x+Math.cos(n.yaw)*side*r-Math.sin(n.yaw)*.3;
          const nz=n.pos.z-Math.sin(n.yaw)*side*r-Math.cos(n.yaw)*.3;
          if(!kernel.isFreeSpot||kernel.isFreeSpot(nx,nz,.34,py)){
            n.pos.x=nx;n.pos.z=nz;escaped=true;break;
          }
        }
        if(!escaped)kernel.resolveCollisions(n.pos,.34,null,py);
        n.yaw+=n._escSide*.9; // 轉向新方向再走
        if(travelling&&n.life.queue.length){
          const wp=n.life.queue[0];
          wp._retries=(wp._retries||0)+1;
          if(wp._retries>=3&&!wp.final)n.life.queue.shift(); // 跳過卡死的非終點路點
          else if(!wp._detour){ // 插入側向繞行點
            n.life.queue.unshift({x:n.pos.x+Math.cos(n.yaw)*n._escSide*1.6,
              z:n.pos.z-Math.sin(n.yaw)*n._escSide*1.6,_detour:true});
          }
        }else if(n.route){n.wp++;n.pauseT=0}
        else if(n.target)n.target=null;
      }
      n.lastPos=[n.pos.x,n.pos.z];n.stuckT=0;
    }
    // NPC 支撐高度含戶外平台/樓板（2026-12-27）：走上轉移門階/花床階不埋腿，高度平滑貼合
    const supY=kernel.floorSupport?kernel.floorSupport(n.pos.x,n.pos.z,
      n._supY!==undefined?n._supY:kernel.groundH(n.pos.x,n.pos.z)):kernel.groundH(n.pos.x,n.pos.z);
    n._supY=n._supY===undefined?supY:kernel.damp(n._supY,supY,12,dt);
    const gy=n._supY;
    n.ch.root.position.set(n.pos.x,gy,n.pos.z);
    n.ch.root.rotation.y=n.yaw;
    kernel.poseChar(n.ch,t,dt,{speed:n.sitting?0:n.speed,action,actionT:t,lookYaw,lookPitch,
      sit:!!n.sitting,crouch,holdSide:n.holdSide});
    // 名牌
    if(!n.label){
      n.label=kernel.makeLabel("np");
      n.label.innerHTML="<div class='dia'></div><div class='nm'>"+n.name+"</div>";
    }
    { // 名牌室內過濾（三層統一）：只顯示同室內（室外只看室外）
      const entB=kernel.buildingAt?kernel.buildingAt(n.pos.x,n.pos.z):n.insideB;
      const show=kernel.ExpansionLogic
        ?kernel.ExpansionLogic.labelVisibleForInterior(kernel.playerInside?kernel.playerInside.id:null,entB?entB.id:null)
        :true;
      if(!show){n.label.style.display="none";if(n.bubbleEl)n.bubbleEl.style.display="none";}
      else{
        kernel.placeLabel(n.label,n.pos.x,gy+1.99*(n.look.scale||1),n.pos.z,26);
        if(n.bubbleEl){
          n.bubbleT-=dt;
          if(n.bubbleT<=0)n.bubbleEl.style.display="none";
          else kernel.placeLabel(n.bubbleEl,n.pos.x,gy+2.20*(n.look.scale||1),n.pos.z,30);
        }
      }
    }
  }
  // 羽龍
  const ds=kernel.anim.dragonState;
  if(ds.mode!=="hidden"){
    ds.t+=dt;
    const rei=kernel.anim.rei;
    if(ds.mode==="circle"){
      const a=ds.t*1.15,r=5.5-Math.min(3,ds.t*.5);
      ds.pos.set(kernel.SHRINE.x+Math.cos(a)*r,kernel.anim.pneuma.y+4.4+Math.sin(ds.t*2.2)*.7,kernel.SHRINE.z+Math.sin(a)*r);
      kernel.anim.dragon.root.rotation.y=Math.atan2(-Math.sin(a),Math.cos(a))+(Math.cos(a)>0?0:0);
      kernel.anim.dragon.root.rotation.y=-a;
      if(Math.random()<.5)kernel.burst(ds.pos.x,ds.pos.y,ds.pos.z,2,0xa8ecd8,.5,1.1,.5);
      if(ds.t>6.5)ds.mode="shoulder";
    }else{
      const gy=kernel.groundH(rei.pos.x,rei.pos.z);
      const tx=rei.pos.x+Math.cos(rei.yaw)*.42,tz=rei.pos.z-Math.sin(rei.yaw)*.42;
      const hover=rei.speed>.5?1.1:0;
      ds.pos.x=kernel.damp(ds.pos.x,tx+Math.sin(t*.8)*hover,3.2,dt);
      ds.pos.z=kernel.damp(ds.pos.z,tz+Math.cos(t*.7)*hover,3.2,dt);
      ds.pos.y=kernel.damp(ds.pos.y,gy+1.72+hover*.8+Math.sin(t*3.2)*.06,3.2,dt);
      kernel.anim.dragon.root.rotation.y=kernel.angLerp(kernel.anim.dragon.root.rotation.y,rei.yaw,1-Math.exp(-4*dt));
    }
    kernel.anim.dragon.root.position.copy(ds.pos);
    kernel.poseDragon(kernel.anim.dragon,t,ds.mode==="circle"?13:7);
  }
}

/** 先註冊函數（等同原單檔閉包的函數提升），main 組裝時最先呼叫。 */
export function register(context) {
  kernel = context;
  kernel.updateNPCs = updateNPCs;
}

/** 依原單檔順序執行本模組的頂層敘述。 */
export async function init(context) {
  kernel = context;

GREETINGS = ["你好呀！","今天的花也開得很好呢。","旅人，歡迎來到弗洛莉亞。","唷！","花瓣沾到你肩膀上了。"];

CHATTER = [
  ["otto","flora","芙蘿拉，廣場那叢風鈴草我修好了。","謝謝奧托！明天請你喝花茶。"],
  ["yuma","aoi","累了嗎？要不要去旅館坐坐？","再走一圈嘛，花還沒看夠。"],
  ["bride","groom","誓詞再練一次？","我、我準備好了！大概！"],
  ["bard","baba","婆婆，今天想聽哪一首？","就那首回憶之丘的吧。"],
  ["silas","bride","下週的天氣系統說是晴天。","太好了！花瓣一定很美。"],
];

chatterT = 7;
}
