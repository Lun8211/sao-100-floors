/**
 * 第 56 層 帕尼村與巨樹古道 — 對話系統
 * 職責：SAO 風對話泡泡、打字機、環境閒聊
 * 來源：原單檔 index.html 第 5882–6148 行（逐字保留，只改模組邊界）
 * 依賴（kernel 共享）：$, LULU, P, SFX, V3, actorVisible, angleDiff, burst, clamp, damp, dampAngle, dog, easeIO, gatekeeper, groundH, lullabyPlayed, lulu, night, npcs, playLullaby, projectPoint, rng, rr, setActorLOD, snake, steerActor, stopActor, toast
 * 匯出（kernel 共享）：advanceDialogue, animateNPCs, closeDialogue, dialogue, startDialogue
 */

let kernel;
let ambientTalk, NPC_CHATTER;


function npcLines(n){
  if(Array.isArray(n.lines))return n.lines;
  return kernel.night>.55?n.lines.night:n.lines.day;
}

function startDialogue(n){
  kernel.P.atkBuffered=false;kernel.P.jumpPrep=0; /* 對話鎖跳躍/攻擊：先清已排入的緩衝 */
  const indoorLines=typeof kernel.dialogueLinesFor==="function"?kernel.dialogueLinesFor(n):null;
  kernel.dialogue={npc:n,lines:(indoorLines||npcLines(n)).slice(),i:0,chars:0};
  n.talkT=0;n.vel.set(0,0,0);
  kernel.$("dialogueName").textContent=n.name;
  kernel.$("dialogueTitle").textContent=n.title;
  kernel.$("dialogue").style.display="block";
  kernel.SFX.ui();
  if(kernel.AudioSys&&!(n===kernel.lulu&&kernel.night>.55))kernel.AudioSys.speak(kernel.dialogue.lines[0],n.name,n.title);
  if(n===kernel.lulu&&kernel.night>.55){
    kernel.playLullaby();kernel.lullabyPlayed=true;kernel.snake.sleeping=true;
    setTimeout(()=>{if(kernel.snake.dead===0)kernel.toast("峽谷深處，鐵甲的呼吸慢了下來",4)},5200);
  }
}

function closeDialogue(){
  if(kernel.AudioSys)kernel.AudioSys.stopVoice();
  kernel.dialogue=null;kernel.$("dialogue").style.display="none";
}

function advanceDialogue(){
  if(!kernel.dialogue)return;
  if(!kernel.dialogue.lines||!kernel.dialogue.lines.length){
    kernel.closeDialogue();return;}
  const line=kernel.dialogue.lines[kernel.dialogue.i]||"";
  if(kernel.dialogue.chars<line.length){kernel.dialogue.chars=line.length;return}
  kernel.dialogue.i++;kernel.dialogue.chars=0;kernel.SFX.ui();
  if(kernel.dialogue.i>=kernel.dialogue.lines.length)kernel.closeDialogue();
  else if(kernel.AudioSys)kernel.AudioSys.speak(kernel.dialogue.lines[kernel.dialogue.i],kernel.dialogue.npc.name,kernel.dialogue.npc.title);
}

function updateDialogue(dt){
  if(!kernel.dialogue)return;
  const n=kernel.dialogue.npc;
  if(Math.hypot(kernel.P.pos.x-n.pos.x,kernel.P.pos.z-n.pos.z)>5.4){kernel.closeDialogue();return}
  const line=kernel.dialogue.lines[kernel.dialogue.i]||"";
  kernel.dialogue.chars=Math.min(line.length,kernel.dialogue.chars+dt*46);
  const shown=Math.floor(kernel.dialogue.chars);
  const hint=kernel.dialogue.chars<line.length?"E · 顯示全文":
    kernel.dialogue.i>=kernel.dialogue.lines.length-1?"E · 結束":"E ▸";
  if(kernel.dialogue._shown!==shown||kernel.dialogue._line!==kernel.dialogue.i){
    kernel.dialogue._shown=shown;kernel.dialogue._line=kernel.dialogue.i;
    kernel.$("dialogueText").textContent=line.slice(0,shown);
  }
  if(kernel.dialogue._hint!==hint){kernel.dialogue._hint=hint;kernel.$("dialogueNext").textContent=hint;}
  const p=kernel.projectPoint(n.pos.x,n.pos.y+n.labelY+.18,n.pos.z);
  const el=kernel.$("dialogue");
  if(!p){el.style.display="none";return}
  el.style.display="block";
  const x=kernel.clamp(p.x,176,innerWidth-176),y=kernel.clamp(p.y,150,innerHeight-40);
  el.style.transform="translate("+x+"px,"+y+"px) translate(-50%,-112%)";
}

function showAmbient(actor,text,dur){
  if(kernel.dialogue||ambientTalk.t>0)return false;
  ambientTalk.actor=actor;ambientTalk.t=dur||3.2;ambientTalk.cd=7;
  kernel.$("ambientBubble").innerHTML="<b>"+actor.name+"</b>"+text;
  kernel.$("ambientBubble").style.display="block";
  return true;
}

function updateAmbientTalk(dt){
  ambientTalk.cd=Math.max(0,ambientTalk.cd-dt);
  if(ambientTalk.t<=0){kernel.$("ambientBubble").style.display="none";return}
  ambientTalk.t-=dt;
  const a=ambientTalk.actor;
  const p=a&&kernel.projectPoint(a.pos.x,a.pos.y+(a.labelY||2.1)+.15,a.pos.z);
  if(!p||ambientTalk.t<=0){kernel.$("ambientBubble").style.display="none";return}
  const el=kernel.$("ambientBubble");el.style.display="block";
  el.style.transform="translate("+kernel.clamp(p.x,125,innerWidth-125)+"px,"+
    kernel.clamp(p.y,90,innerHeight-30)+"px) translate(-50%,-112%)";
}

function updateNPCChatter(){
  if(kernel.dialogue||ambientTalk.t>0||ambientTalk.cd>0||!kernel.P.started)return;
  for(const row of NPC_CHATTER){
    const a=kernel.npcs.find(n=>n.name===row[0]),b=kernel.npcs.find(n=>n.name===row[1]);
    if(!a||!b)continue;
    if(Math.hypot(a.pos.x-b.pos.x,a.pos.z-b.pos.z)<5.2&&
       Math.hypot(kernel.P.pos.x-a.pos.x,kernel.P.pos.z-a.pos.z)<19){
      const first=kernel.rng()>.5;
      showAmbient(first?a:b,first?row[2]:row[3],3.6);
      a.targetYaw=Math.atan2(b.pos.x-a.pos.x,b.pos.z-a.pos.z);
      b.targetYaw=Math.atan2(a.pos.x-b.pos.x,a.pos.z-b.pos.z);
      return;
    }
  }
}

function updateNPCRoutine(n,dt){
  n.greetCd=Math.max(0,n.greetCd-dt);
  n.waveT=Math.max(0,n.waveT-dt);
  n.nodT=Math.max(0,n.nodT-dt);
  const dPlayer=Math.hypot(kernel.P.pos.x-n.pos.x,kernel.P.pos.z-n.pos.z);
  if(kernel.dialogue&&kernel.dialogue.npc===n){
    kernel.stopActor(n,dt,{radius:.38,height:n===kernel.lulu?1.25:1.82});
    n.action="talk";n.talkT+=dt;
    n.yaw=kernel.dampAngle(n.yaw,Math.atan2(kernel.P.pos.x-n.pos.x,kernel.P.pos.z-n.pos.z),7,dt);
    return;
  }
  if(kernel.P.started&&dPlayer<5.2&&n.greetCd<=0&&!kernel.dialogue){
    n.greetCd=24;
    if(n.opts.helmet||n===kernel.gatekeeper)n.nodT=1.2;else n.waveT=1.7;
    showAmbient(n,n.greet,2.8);
  }
  if(n===kernel.lulu&&kernel.night>.55){
    if(typeof kernel.luluNightExit==="function"&&kernel.luluNightExit(n,dt))return;
    const d=Math.hypot(kernel.LULU.x-n.pos.x,kernel.LULU.z-n.pos.z);
    if(d>.65){
      n.action="walk";
      kernel.steerActor(n,kernel.LULU.x,kernel.LULU.z,n.speed,dt,{radius:.3,height:1.25,stride:.52});
    }else{
      n.action="sing";kernel.stopActor(n,dt,{radius:.3,height:1.25});
      n.yaw=kernel.dampAngle(n.yaw,2.5,3,dt);
    }
    return;
  }
  /* 世界擴充作息：進建築/室內/夜間回家/鐘聲集合/護送（露露夜井已在上方接管） */
  if(typeof kernel.npcSchedule==="function"&&kernel.npcSchedule(n,dt))return;
  if(!n.route.length){kernel.stopActor(n,dt);return}
  if(n.wait>0){
    n.wait-=dt;
    kernel.stopActor(n,dt,{radius:.38,height:n===kernel.lulu?1.25:1.82});
    if(n.targetYaw!=null&&dPlayer>4.5)n.yaw=kernel.dampAngle(n.yaw,n.targetYaw,3.5,dt);
    if(n.wait<=0)n.routeI=(n.routeI+1)%n.route.length;
    return;
  }
  const stop=n.route[n.routeI];
  n.action="walk";
  const d=kernel.steerActor(n,stop[0],stop[1],n.speed,dt,
    {radius:.38,height:n===kernel.lulu?1.25:1.82,stride:n===kernel.lulu?.52:.72});
  if(n.moveSpeed<.09&&d>.7)n.stuckT+=dt;else n.stuckT=0;
  if(d<.58||n.stuckT>3.2){
    n.stuckT=0;n.action=stop[2]||"idle";n.wait=stop[3]||0;
    n.targetYaw=stop[4]!=null?stop[4]:n.yaw;
    if(n.wait<=0)n.routeI=(n.routeI+1)%n.route.length;
  }
}

function animateNPC(n,dt,time){
  const t=time+n.phase;
  n.moveW=kernel.damp(n.moveW,n.moveSpeed>.18?1:0,7,dt);
  const mw=n.moveW,ph=n.gait;
  const amp=(n.opts.dress?.38:.55)*mw;
  [[n.legL,ph],[n.legR,ph+Math.PI]].forEach(pair=>{
    const L=pair[0],p=pair[1],pass=Math.max(0,-Math.cos(p));
    L.hip.rotation.x=-Math.sin(p)*amp;
    L.hip.rotation.z=L.s*.035;
    L.knee.rotation.x=.05+(.12+pass*.72)*mw;
  });
  let chestX=.035+Math.sin(t*1.4)*.018+mw*.1;
  let chestY=Math.sin(ph)*.07*mw+Math.sin(t*.23)*.05*(1-mw);
  let chestZ=Math.sin(ph)*.015*mw;
  let aL={x:Math.sin(ph)*.36*mw-.13,z:-.2,el:-.42-Math.max(0,Math.sin(ph))*.3*mw};
  let aR={x:Math.sin(ph+Math.PI)*.36*mw-.13,z:.2,el:-.42-Math.max(0,-Math.sin(ph))*.3*mw};
  let headPitch=Math.sin(t*.27)*.055;
  if(n.opts.helmet){aR={x:-.14,z:.24,el:-.22};aL={x:-.28,z:-.3,el:-.58}}
  if(n===kernel.gatekeeper){aR={x:-.24+Math.sin(ph+Math.PI)*.08*mw,z:.22,el:-.3}}
  if(n===kernel.lulu){aR={x:-.52+Math.sin(ph+Math.PI)*.1*mw,z:.18,el:-.38}}
  const act=mw>.35?"walk":n.action;
  if(act==="hammer"||act==="chisel"){
    const c=(time*(act==="hammer"?.62:.48)+n.phase)%1;
    const lift=c<.58?kernel.easeIO(c/.58):1-Math.pow((c-.58)/.42,2);
    aR={x:-.55-lift*1.2,z:.28,el:-.28-lift*.78};
    aL={x:-.72,z:-.12,el:-.35};chestX=.24-lift*.1;chestY=.18-lift*.12;headPitch=.22;
    if(c>.94&&!n.clanged){
      n.clanged=true;
      const f=new kernel.V3(Math.sin(n.yaw),0,Math.cos(n.yaw));
      const hit=n.pos.clone().addScaledVector(f,.85);hit.y+=.95;
      if(Math.hypot(kernel.P.pos.x-n.pos.x,kernel.P.pos.z-n.pos.z)<24)kernel.SFX.clang(false);
      kernel.burst(hit,9,{cols:[0xffc26a,0xff8a34,0xd8c9a4],s0:1,s1:4,g:9,life:.6});
    }
    if(c<.5)n.clanged=false;
  }else if(act==="sort"||act==="carry"){
    const k=Math.sin(t*1.7);
    aL={x:-.82+k*.16,z:-.12,el:-.55};aR={x:-.82-k*.16,z:.12,el:-.55};
    chestX=.22+Math.abs(k)*.06;headPitch=.2;
  }else if(act==="laundry"){
    const k=Math.sin(t*1.35);
    aL={x:-1.65+k*.25,z:-.35,el:-.35};aR={x:-1.65-k*.25,z:.35,el:-.35};
    chestX=-.04;headPitch=-.12;
  }else if(act==="garden"||act==="pick"){
    aL={x:-.55,z:-.18,el:-.25};aR={x:-.95+Math.sin(t*1.5)*.18,z:.12,el:-.18};
    chestX=.48;headPitch=.18;
    n.legL.hip.rotation.x=-.35;n.legL.knee.rotation.x=.55;
    n.legR.hip.rotation.x=.18;n.legR.knee.rotation.x=.25;
  }else if(act==="inspect"||act==="look"){
    aR={x:-.78+Math.sin(t*.8)*.08,z:.1,el:-.25};chestX=.14;headPitch=.16;
  }else if(act==="chat"||act==="talk"){
    const k=Math.sin(t*2.1),k2=Math.sin(t*1.37+1);
    aL={x:-.45+k*.18,z:-.28,el:-.75};aR={x:-.58+k2*.24,z:.3,el:-.85};
    chestY+=k*.06;headPitch=.04+Math.sin(t*2.4)*.05;
    if(n.opts.helmet){aR={x:-.14,z:.24,el:-.22};aL={x:-.42+k*.12,z:-.3,el:-.65}}
    if(n===kernel.gatekeeper)aR={x:-.24,z:.22,el:-.3};
  }else if(act==="sing"){
    chestZ=Math.sin(time*1.05)*.09;chestX=.06;
    aL={x:-.75+Math.sin(time*1.05)*.16,z:-.24,el:-1.12};
    headPitch=-.05;
  }else if(act==="guard"){
    chestX=.05;headPitch=.02;
    if(!n.opts.helmet&&n!==kernel.gatekeeper){aL={x:-.35,z:-.12,el:-1.05};aR={x:-.35,z:.12,el:-1.05}}
  }
  if(n.waveT>0&&mw<.6){
    aR={x:-2.55,z:.55+Math.sin(time*9)*.28,el:-.25+Math.sin(time*9)*.3};
  }
  n.hips.position.y=.96
    +Math.cos(ph*2)*.018*mw+Math.sin(t*1.4)*.006*(1-mw)
    -(act==="garden"||act==="pick"?.12:0);
  n.hips.position.x=Math.sin(ph)*.012*mw;
  n.hips.rotation.y=-Math.sin(ph)*.055*mw;
  n.hips.rotation.z=Math.sin(ph)*.026*mw;
  n.chest.rotation.set(chestX,chestY,chestZ);
  n.armL.sh.rotation.set(aL.x,0,aL.z);n.armL.el.rotation.x=aL.el;
  n.armR.sh.rotation.set(aR.x,0,aR.z);n.armR.el.rotation.x=aR.el;
  const d=Math.hypot(kernel.P.pos.x-n.pos.x,kernel.P.pos.z-n.pos.z);
  let wantYaw=Math.sin(t*.19)*.32*(1-mw);
  if(kernel.P.started&&d<8.5){
    const rel=kernel.angleDiff(n.yaw,Math.atan2(kernel.P.pos.x-n.pos.x,kernel.P.pos.z-n.pos.z));
    if(Math.abs(rel)<1.55||(kernel.dialogue&&kernel.dialogue.npc===n)){
      wantYaw=kernel.clamp(rel,-.78,.78);
      if(act!=="hammer"&&act!=="chisel")headPitch=kernel.clamp(headPitch,-.08,.16);
    }
  }
  if(n.nodT>0)headPitch+=Math.sin((1.2-n.nodT)*7)*.14;
  n.neck.rotation.y=kernel.damp(n.neck.rotation.y,wantYaw-chestY*.55,5,dt);
  n.neck.rotation.x=kernel.damp(n.neck.rotation.x,headPitch,5,dt);
  n.neck.rotation.z=act==="sing"?Math.sin(time*1.05+.6)*.13:-chestZ*.85-n.hips.rotation.z*.5;
  /* spring 頭髮/衣物擺動（anime-pilot 方法）：二階彈簧追目標角，
     步伐與轉頭給激勵，落後+過衝取代純 sin 微晃。 */
  if(!n._spr)n._spr={x:0,vx:0,z:0,vz:0};
  const _tx=mw*.16+Math.sin(ph*2)*.05*mw+chestX*.22+Math.sin(time*1.9+n.phase)*.02;
  const _tz=Math.sin(ph)*.06*mw-chestZ*.5+Math.sin(time*1.4+n.phase*2)*.018;
  const _k=46,_c=7.2;
  n._spr.vx+=((_tx-n._spr.x)*_k-n._spr.vx*_c)*dt;n._spr.x+=n._spr.vx*dt;
  n._spr.vz+=((_tz-n._spr.z)*_k-n._spr.vz*_c)*dt;n._spr.z+=n._spr.vz*dt;
  if(n.flow){n.flow.rotation.x=n._spr.x*1.25;n.flow.rotation.z=n._spr.z*1.2}
  if(n.hair){n.hair.rotation.x=n._spr.x*.32;n.hair.rotation.z=n._spr.z*.3}
  if(n.lantern){
    n.lantern.rotation.x=Math.sin(time*1.7+n.gait*.7)*(.12+mw*.14);
    n.lantern.rotation.z=Math.sin(time*1.3+1)*.12;
  }
  n.root.rotation.y=n.yaw;
}

function updateDog(dt,time){
  const u=kernel.dog.userData;
  if(!u.vel){u.vel=new kernel.V3();u.pos=kernel.dog.position;u.moveSpeed=0;u.gait=0}
  const k=kernel.gatekeeper;
  const side=new kernel.V3(Math.cos(k.yaw),0,-Math.sin(k.yaw));
  const back=new kernel.V3(-Math.sin(k.yaw),0,-Math.cos(k.yaw));
  let tx=k.pos.x+side.x*1.35+back.x*1.05;
  let tz=k.pos.z+side.z*1.35+back.z*1.05;
  u.sniffT=Math.max(0,(u.sniffT||0)-dt);
  u.barkCd=Math.max(0,(u.barkCd||0)-dt);
  if(u.sniffT<=0&&kernel.rng()<dt*.035){u.sniffT=2.2;u.sniffX=kernel.dog.position.x+kernel.rr(-2,2);u.sniffZ=kernel.dog.position.z+kernel.rr(-2,2)}
  if(u.sniffT>0){tx=u.sniffX;tz=u.sniffZ}
  const d=Math.hypot(tx-kernel.dog.position.x,tz-kernel.dog.position.z);
  const speed=d>7?4.8:d>2.2?2.7:d>.65?1.25:0;
  const actor={pos:kernel.dog.position,vel:u.vel,yaw:u.yaw,gait:u.gait,moveSpeed:0,collider:u.collider};
  kernel.steerActor(actor,tx,tz,speed,dt,{radius:.34,height:.95,stride:.55,owner:kernel.dog,turn:8});
  u.yaw=actor.yaw;u.gait=actor.gait;u.moveSpeed=actor.moveSpeed;
  kernel.dog.rotation.y=u.yaw;
  const mw=kernel.clamp(u.moveSpeed/1.4,0,1);
  u.legs.forEach((g,i)=>{
    g.rotation.x=Math.sin(u.gait+(i===0||i===3?0:Math.PI))*.62*mw;
  });
  kernel.dog.position.y=kernel.groundH(kernel.dog.position.x,kernel.dog.position.z)+Math.abs(Math.sin(u.gait))*.035*mw;
  u.tail.rotation.y=Math.sin(time*(3+mw*4+kernel.night))*.58;
  const dPlayer=Math.hypot(kernel.P.pos.x-kernel.dog.position.x,kernel.P.pos.z-kernel.dog.position.z);
  kernel.dog.visible=kernel.actorVisible(kernel.dog.userData,kernel.dog.position,dPlayer,50,.7,time);
  kernel.setActorLOD(kernel.dog.userData,dPlayer,21);
  let headYaw=Math.sin(time*.4)*.3*(1-mw);
  if(kernel.P.started&&dPlayer<7){
    headYaw=kernel.clamp(kernel.angleDiff(u.yaw,Math.atan2(kernel.P.pos.x-kernel.dog.position.x,kernel.P.pos.z-kernel.dog.position.z)),-.8,.8);
    if(dPlayer<4.5&&u.barkCd<=0){u.barkCd=14;kernel.SFX.bark()}
  }
  u.head.rotation.y=kernel.damp(u.head.rotation.y,headYaw,6,dt);
  u.head.rotation.x=u.sniffT>0&&mw<.3?.48:Math.sin(time*1.8)*.045-mw*.08;
}

function animateNPCs(dt,time){
  kernel.npcs.forEach(n=>{
    const d=Math.hypot(kernel.P.pos.x-n.pos.x,kernel.P.pos.z-n.pos.z);
    n.root.visible=kernel.actorVisible(n,n.pos,d,50,1.25,time);
    kernel.setActorLOD(n,d,21);
    updateNPCRoutine(n,dt);
    if(n.root.visible)animateNPC(n,dt,time);
  });
  updateDog(dt,time);
  updateNPCChatter();
  updateAmbientTalk(dt);
  updateDialogue(dt);
}

/** 先註冊函數（等同原單檔閉包的函數提升），main 組裝時最先呼叫。 */
export function register(context) {
  kernel = context;
  kernel.startDialogue = startDialogue;
  kernel.closeDialogue = closeDialogue;
  kernel.advanceDialogue = advanceDialogue;
  kernel.animateNPCs = animateNPCs;
}

/** 依原單檔順序執行本模組的頂層敘述。 */
export async function init(context) {
  kernel = context;

/* SAO-style dialogue bubble: typewriter, E / click to complete then advance */
kernel.dialogue = null;

kernel.$("dialogue").addEventListener("click",e=>{e.stopPropagation();kernel.advanceDialogue()});

/* one ambient bubble at a time: greetings and NPC-to-NPC chatter */
ambientTalk = {actor:null,t:0,cd:2};

NPC_CHATTER = [
  ["市集攤主","雲帆商隊領隊","路還沒通？","貨都綁好了，只差一個不犧牲誰的辦法。"],
  ["井邊村民","洗衣村民","露露昨晚又唱歌了。","難怪羊都睡得那麼沉。"],
  ["攻略組劍士","年輕獵人","峽谷的幼蛇還在水晶邊？","在。衝刺聲太大，牠們老遠就抬頭。"],
  ["石匠","洗衣村民","南邊那根樁子我換好了。","那今晚風再大也不怕了。"],
  ["驛站馬伕","雲帆商隊領隊","草料和水都齊了。","好。人和貨，要一起回來。"],
  ["守門人","露露","夜裡別跑太遠，孩子。","我只在井邊唱，門會聽見。"],
  ["市集攤主","攻略組劍士","會議有結論了嗎？","還沒。但至少開始聽村民說話了。"],
];
}
