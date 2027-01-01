/**
 * 第 47 層 回憶之丘與繁花之城 — 主迴圈
 * 職責：每幀更新與驗收掛鉤 window.__state 等
 * 來源：原單檔 index.html 第 5645–5752 行（逐字保留，只改模組邊界）
 * 依賴（kernel 共享）：$, SHRINE, Snd, anim, applyDayNight, burst, cam, camera, clamp, colliders, damp, dlgState, dmgPool, doInteract, drawMinimap, flashZone, groundH, keys, marker, monsters, nearestInteract, nightT, nightTarget, npcs, player, poseChar, project, quest, questTarget, renderer, scene, startBloomEvent, started, sun, toast, tryAttack, tryJump, updateAmbient, updateFX, updateMonsters, updateNPCs, updatePlayer, updateZone
 * 匯出（kernel 共享）：loop, startGame
 */

let kernel;
let lastT, elapsed, frameCount, fpsT;


function loop(){
  requestAnimationFrame(kernel.loop);
  const now=performance.now();
  let dt=Math.min(.05,(now-lastT)/1000);lastT=now;
  if(dt<=0)dt=.016;
  const realDt=dt; /* 演出模組以真實時間驅動（慢動作不拖慢運鏡） */
  if(kernel.hitstopT>0){kernel.hitstopT-=dt;dt*=.07} /* hitstop 45-90ms 頓幀 */
  if(kernel.timeScale&&kernel.timeScale!==1)dt*=kernel.timeScale; /* Boss 擊殺慢動作 */
  frame(dt,realDt);
}

function frame(dt,realDt){
  const skipRender=realDt===true; if(skipRender)realDt=dt;
  elapsed+=dt;const t=elapsed;
  frameCount++;fpsT+=dt;
  if(fpsT>=1){window.__fps=frameCount;frameCount=0;fpsT=0}
  try{
    kernel.nightT=kernel.damp(kernel.nightT,kernel.nightTarget,.5,dt);
    if(Math.abs(kernel.nightT-kernel.nightTarget)<.002)kernel.nightT=kernel.nightTarget;
    kernel.applyDayNight();
    if(kernel.updateExpansion)kernel.updateExpansion(t,dt);
    kernel.updatePlayer(t,dt);
    kernel.updateNPCs(t,dt);
    kernel.updateMonsters(t,dt);
    if(kernel.updateWild)kernel.updateWild(dt);
    if(kernel.updateBoss)kernel.updateBoss(t,dt);
    if(kernel.bossCine)kernel.bossCine.update(t,realDt||dt); /* 運鏡覆寫在玩家相機之後 */
    kernel.updateAmbient(t,dt);
    kernel.updateFX(dt);
    // 旅館休息對話自動關閉：dist>4.5m 或滿 4 秒淡出
    if(kernel.dlgState&&kernel.dlgState.autoClose&&kernel.ExpansionLogic){
      const ac=kernel.dlgState.autoClose;
      const dist=Math.hypot(kernel.player.pos.x-ac.x,kernel.player.pos.z-ac.z);
      if(kernel.ExpansionLogic.dialogueAutoClose(dist,performance.now()/1000-kernel.dlgState.openedAt))
        kernel.cancelDialogue(true);
    }
    // 對話打字機
    if(kernel.dlgState){
      const line=kernel.dlgState.lines[kernel.dlgState.i];
      if(kernel.dlgState.chars<line.length){
        kernel.dlgState.chars=Math.min(line.length,kernel.dlgState.chars+dt*46);
        kernel.$("dlgtext").textContent=line.slice(0,Math.floor(kernel.dlgState.chars));
        if((kernel.dlgState.chars|0)%3===0)kernel.Snd.talk();
      }
      kernel.$("dlgnext").textContent=kernel.dlgState.i>=kernel.dlgState.lines.length-1?"▼ 關閉":"▼ 繼續";
    }
    // 互動提示
    const it=kernel.started?kernel.nearestInteract():null;
    if(it){kernel.$("promptt").textContent=it.label;kernel.$("prompt").classList.add("on")}
    else kernel.$("prompt").classList.remove("on");
    // 傷害數字
    for(let i=kernel.dmgPool.length-1;i>=0;i--){
      const d=kernel.dmgPool[i];d.t+=dt;d.y+=d.vy*dt;d.vy-=3.4*dt;
      const p=kernel.project(d.x,d.y,d.z);
      if(!p||d.t>1.05){d.d.remove();kernel.dmgPool.splice(i,1);continue}
      d.d.style.left=p[0]+"px";d.d.style.top=p[1]+"px";
      d.d.style.opacity=kernel.clamp(1.4-d.t*1.3,0,1);
      d.d.style.transform=`translate(-50%,-50%) scale(${1+Math.max(0,.5-d.t*2.4)})`;
    }
    // 目標標記
    const tgt=kernel.started?kernel.questTarget():null;
    if(tgt&&kernel.marker){
      kernel.marker.visible=true;
      kernel.marker.position.set(tgt[0],kernel.groundH(tgt[0],tgt[1])+3.4+Math.sin(t*2.4)*.3,tgt[1]);
      kernel.marker.rotation.y=t*2.2;
    }else if(kernel.marker)kernel.marker.visible=false;
    kernel.updateZone(dt);
    if(kernel.started)kernel.drawMinimap(dt);
  }catch(err){
    const d=kernel.$("err");d.style.display="block";d.textContent="發生錯誤："+(err&&err.message||err);
    console.error(err);
  }
  if(!skipRender){
    kernel.anim._shadowT=(kernel.anim._shadowT||0)-dt;
    if(kernel.anim._shadowT<=0){kernel.renderer.shadowMap.needsUpdate=true;kernel.anim._shadowT=.12}
    kernel.renderFrame();
  }
  window.__drawCalls=kernel.renderer.info.render.calls;
  window.__tris=kernel.renderer.info.render.triangles;
}

function startGame(){
  if(kernel.started)return;
  kernel.started=true;kernel.pendingStart=false;
  document.body.classList.add("started"); /* HUD/技能列開始前隱藏，靠此 class 顯示 */
  if(document.activeElement&&document.activeElement.blur)document.activeElement.blur(); /* 防 Space 殘留焦點誤觸按鈕 */
  kernel.Snd.init();kernel.Snd.warp();
  kernel.$("start").classList.add("gone");
  kernel.$("hud").classList.add("on");
  kernel.$("touch").classList.add("playing");
  kernel.cam.yaw=0;kernel.cam.pitch=.22;
  kernel.flashZone("弗洛莉亞","47TH FLOOR · FLORIA");
  setTimeout(()=>kernel.toast("噴泉邊有個一直望著北邊的少女","QUEST"),1600);
  kernel.burst(kernel.player.pos.x,kernel.player.y+1.4,kernel.player.pos.z,44,0x8ad4f2,3,1.2,.8,2);
}

/** 先註冊函數（等同原單檔閉包的函數提升），main 組裝時最先呼叫。 */
export function register(context) {
  kernel = context;
  kernel.loop = loop;
  kernel.startGame = startGame;
}

/** 依原單檔順序執行本模組的頂層敘述。 */
export async function init(context) {
  kernel = context;


/* ---------- 主迴圈 ---------- */
lastT = performance.now();
elapsed = 0;
frameCount = 0;
fpsT = 0;

window.__fps=0;

kernel.$("btnStart").addEventListener("click",e=>{e.currentTarget.blur();kernel.startGame()}); /* 防 Enter/Space 焦點殘留誤觸 */
addEventListener("pointerdown",e=>{ /* 開始前任意處點擊開始（無登入遮罩時；連結/輸入框除外） */
  if(kernel.started)return;
  if(e.target&&e.target.closest&&e.target.closest("a,input,textarea,select"))return;
  if(document.querySelector(".sao-ls-overlay.active"))return; /* 登入遮罩由橋接處理 */
  kernel.startGame();
});
if(kernel.pendingStart)kernel.startGame(); /* 登入遮罩在 init 完成前就被跳過 */

addEventListener("resize",()=>{
  kernel.camera.aspect=innerWidth/innerHeight;kernel.camera.updateProjectionMatrix();
  kernel.renderer.setSize(innerWidth,innerHeight);
});

/* 驗收掛鉤（截圖自檢用） */
window.__warp=(x,z,yaw,pitch,dist)=>{kernel.player.pos.set(x,0,z);kernel.player.y=kernel.groundH(x,z);
  kernel.player.vel.set(0,0,0);if(yaw!==undefined){kernel.player.yaw=yaw;kernel.cam.yaw=yaw+Math.PI}
  if(pitch!==undefined)kernel.cam.pitch=pitch;if(dist)kernel.cam.dist=dist;
  kernel.camera.position.set(x+Math.sin(kernel.cam.yaw)*8,kernel.player.y+4,z+Math.cos(kernel.cam.yaw)*8)};

window.__state=()=>({pos:[kernel.player.pos.x,kernel.player.y,kernel.player.pos.z],hp:kernel.player.hp,stage:kernel.quest.stage,
  started:!!kernel.started,atk:kernel.player.atk,grounded:!!kernel.player.grounded,vy:kernel.player.vy,
  draws:window.__drawCalls,tris:window.__tris,fps:window.__fps,npcs:kernel.npcs.length,monsters:kernel.monsters.length,
  colliders:kernel.colliders.length,night:kernel.nightT,
  inside:kernel.playerInside?kernel.playerInside.id:null,
  buildings:kernel.buildings?kernel.buildings.length:0,
  expansion:kernel.expansionState?{chests:kernel.expansionState.chests.length,
    seeds:kernel.expansionState.seeds.length,viewpoints:kernel.expansionState.viewpoints.length,
    petals:kernel.expansionState.petals,visited:kernel.expansionState.visited.length}:null});

window.__night=v=>{kernel.nightTarget=v?1:0;kernel.nightT=v?1:0};

window.__start=kernel.startGame;

window.__sceneStats=()=>{const rows=[];let total=0,draws=0;
  kernel.scene.traverse(m=>{if(m.isMesh||m.isPoints){draws++;
    const g=m.geometry;if(!g||!g.attributes.position)return;
    let n=(g.index?g.index.count:g.attributes.position.count)/3;
    if(m.isInstancedMesh)n*=m.count;
    total+=n;rows.push([Math.round(n),m.type,m.isInstancedMesh?m.count:1,(m.material&&m.material.type)||""])}});
  rows.sort((a,b)=>b[0]-a[0]);
  return {total:Math.round(total),draws,top:rows.slice(0,22)}};

window.__frame=(n)=>{n=n||30;for(let i=0;i<n-1;i++)frame(.033,true);frame(.033)};

window.__shot=()=>{window.__frame(40);return kernel.renderer.domElement.toDataURL("image/png")};

window.__update=(n,dt)=>{for(let i=0;i<(n||60);i++)frame(dt||.033,true)};

window.__keys=kernel.keys;
window.__attack=kernel.tryAttack;
window.__interact=kernel.doInteract;
window.__jump=kernel.tryJump;

window.__player=kernel.player;
window.__npcs=kernel.npcs;
window.__monsters=kernel.monsters;
window.__quest=kernel.quest;

window.__bloom=()=>{kernel.quest.stage=1;kernel.anim.rei.pos.set(kernel.SHRINE.x+2,0,kernel.SHRINE.z+4);kernel.startBloomEvent()};

window.__camera=kernel.camera;
window.__scene=kernel.scene;
window.__renderer=kernel.renderer;
window.__pose=kernel.poseChar;

window.__groundH=kernel.groundH;
window.__sun=kernel.sun;
}
