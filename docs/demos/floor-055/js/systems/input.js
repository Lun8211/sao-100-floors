/**
 * 第 55 層 鋼鐵要塞格朗札姆 — 輸入
 * 職責：鍵盤、滑鼠、手機觸控、二段跳與空中衝刺
 * 來源：原單檔 index.html 第 4280–4383 行（逐字保留，只改模組邊界）
 * 依賴（kernel 共享）：$, burst, canvas, clamp, closeDialogue, closePanels, dlgNPC, doInteract, initAudio, openPanel, panelOpen, player, scene, sfx, shake, soundOn, startAttack, toast, toggleNight, useHeal, windGain
 * 匯出（kernel 共享）：airRings, camDist, camPitch, camYaw, joyVec, jump, keys, startGame, started, touchRun
 */

let kernel;
let dragging, dragMoved, lastPX, lastPY, downT, dragPointerId;
let downBtn=0, downX=0, downY=0, downType="mouse", rotating=false; /* fix29 左鍵點擊移動/長按旋轉 */
let airRingGeo = null, airRingPool = [];


function jump(){
  if(kernel.setClickTarget)kernel.setClickTarget(null);
  var p=kernel.player;
  if(p.hp<=0||kernel.dlgNPC||kernel.panelOpen||kernel.furniturePose)return; /* 躺/坐時空白只起身不跳 */
  if(p.grounded){p.vel.y=8.6;p.grounded=false;p.jumps=1;kernel.sfx("step");}
  else if(p.jumps===1){
    /* second jump: SAO-style air step with a ring of light */
    p.jumps=2;p.vel.y=7.8;kernel.sfx("chime");
    kernel.burst(p.pos.x,p.pos.y+0.15,p.pos.z,18,0x9fd4f0,3.2,0.4);
    airRing(p.pos.x,p.pos.y+0.1,p.pos.z,0x7fc8f0);
  }else if(p.jumps>=2&&p.dashT<=0){
    /* repeatable air dash: must finish the last one, costs stamina */
    if(p.stamina<30){kernel.sfx("alert");return;}
    p.stamina-=30;p.dashed=true;p.dashT=0.34;p.vel.y=Math.max(p.vel.y,1.2);
    var dx=Math.sin(p.yaw),dz=Math.cos(p.yaw);
    p.vel.x=dx*17;p.vel.z=dz*17;
    kernel.sfx("swing2");kernel.shake=Math.max(kernel.shake,0.14);
    airRing(p.pos.x,p.pos.y+1.0,p.pos.z,0xffc46a,true);
    kernel.burst(p.pos.x,p.pos.y+1.1,p.pos.z,22,0xffd9a0,2.4,1);
  }
}

/* 空氣環：共用 geometry + 物件池，頻繁二段跳/衝刺不再每發配置/洩漏 GPU 資源 */
function airRing(x,y,z,color,vertical){
  if(!airRingGeo)airRingGeo=new kernel.THREE.RingGeometry(0.42,0.62,30);
  var m=airRingPool.pop();
  if(!m){
    m=new kernel.THREE.Mesh(airRingGeo,
      new kernel.THREE.MeshBasicMaterial({transparent:true,
        side:kernel.THREE.DoubleSide,depthWrite:false,blending:kernel.THREE.AdditiveBlending}));
  }
  m.material.color.set(color);m.material.opacity=0.95;
  m.scale.set(1,1,1);m.rotation.set(0,0,0);m.visible=true;
  m.position.set(x,y,z);
  if(vertical)m.rotation.y=kernel.player.yaw;else m.rotation.x=-Math.PI/2;
  kernel.scene.add(m);kernel.airRings.push({m:m,t:0.42});
}

/* 空氣環到期回收進池（loop 呼叫）；geometry 共用不 dispose，material 隨 mesh 重用 */
function releaseAirRing(m){
  kernel.scene.remove(m);m.visible=false;
  if(airRingPool.length<12)airRingPool.push(m);
  else m.material.dispose(); /* 池滿才釋放 material；geometry 為共用資源不可 dispose */
}

function bindBtn(id,down,up){
  var b=kernel.$(id),activeId=null;
  b.addEventListener("pointerdown",function(e){
    if(activeId!==null)return; /* 第二指不覆寫按鈕狀態 */
    activeId=e.pointerId;
    e.preventDefault();kernel.initAudio();if(!kernel.started)kernel.startGame();b.classList.add("held");down&&down();});
  ["pointerup","pointerleave","pointercancel"].forEach(function(ev){
    b.addEventListener(ev,function(e){
      if(e.pointerId!==activeId)return; /* 只認按下那指的結束事件 */
      activeId=null;b.classList.remove("held");up&&up();});});
}

function startGame(){
  if(kernel.started)return;kernel.started=true;kernel.initAudio();
  if(kernel.syncModalUI)kernel.syncModalUI();else document.body.classList.remove("ui-modal","modal-open");
  var i=kernel.$("intro");i.style.transition="opacity .6s, transform .6s";
  i.style.opacity="0";i.style.transform="translate(-50%,16px)";
  setTimeout(function(){i.style.display="none"},650);
  kernel.toast("第 55 層　格朗札姆","鋼鐵之城 · 血盟騎士團總部",3.6);
  kernel.sfx("chime");
}

/** 先註冊函數（等同原單檔閉包的函數提升），main 組裝時最先呼叫。 */
function setClickTarget(pt){
  kernel.clickTarget=pt?{x:pt.x,z:pt.z,t:0,stuck:0}:null;
  if(kernel.clickMarker){
    kernel.clickMarker.visible=!!pt;
    if(pt){var gy=kernel.groundAt?kernel.groundAt(pt.x,pt.z,kernel.player.pos.y):kernel.player.pos.y;
      kernel.clickMarker.position.set(pt.x,gy+0.07,pt.z);}
  }
}
function clickMove(e){
  if(!kernel.started||kernel.dlgNPC||kernel.panelOpen||kernel.sharedMenuOpen||kernel.furniturePose)return;
  var r=kernel.canvas.getBoundingClientRect();
  var nx=((e.clientX-r.left)/r.width)*2-1, ny=-(((e.clientY-r.top)/r.height)*2-1);
  var v=new kernel.V3(nx,ny,0.5).unproject(kernel.camera);
  var dir=v.sub(kernel.camera.position).normalize();
  if(Math.abs(dir.y)<0.02)return;
  var t=(kernel.player.pos.y-kernel.camera.position.y)/dir.y;
  if(t<0)return;
  var gx=kernel.camera.position.x+dir.x*t, gz=kernel.camera.position.z+dir.z*t;
  var p=kernel.player.pos, d=Math.hypot(gx-p.x,gz-p.z);
  if(d>42){gx=p.x+(gx-p.x)/d*42;gz=p.z+(gz-p.z)/d*42;}
  /* 點到怪物/假人附近=攻擊（保留左鍵打怪手感） */
  var foe=null,fd=2.4;
  (kernel.monsters||[]).forEach(function(m){if(m.dead>0)return;
    var dd=Math.hypot(m.x-gx,m.z-gz);if(dd<fd&&Math.hypot(m.x-p.x,m.z-p.z)<8){fd=dd;foe=m;}});
  (kernel.dummies||[]).forEach(function(m){
    var dd=Math.hypot(m.x-gx,m.z-gz);if(dd<fd&&Math.hypot(m.x-p.x,m.z-p.z)<8){fd=dd;foe=m;}});
  if(foe){kernel.player.yaw=Math.atan2(foe.x-p.x,foe.z-p.z);kernel.setClickTarget(null);kernel.startAttack();return;}
  /* 走 kernel.setClickTarget：nav-guide 包裝它做 A* 規劃/引導線，本地函數會繞過 */
  kernel.setClickTarget({x:gx,z:gz});
}

export function register(context) {
  kernel = context;
  kernel.jump = jump;
  kernel.setClickTarget = setClickTarget;
  kernel.clickTarget = null;
  kernel.releaseAirRing = releaseAirRing;
  kernel.startGame = startGame;
}

/** 依原單檔順序執行本模組的頂層敘述。 */
export async function init(context) {
  kernel = context;


/* ============ input ============ */
kernel.keys = {};
kernel.camYaw = Math.PI+0.22;
kernel.camPitch = 0.07;
kernel.camDist = 11.5;

/* 觸控偵測：coarse pointer 裝置開局就顯示圓鈕/搖桿，非觸控永不顯示 */
if((window.matchMedia&&window.matchMedia("(pointer:coarse)").matches)||"ontouchstart" in window)
  document.body.classList.add("touch");
kernel.joyVec = {x:0,y:0};
kernel.touchRun = false;
kernel.started = false;

window.addEventListener("keydown",function(e){
  /* LINK START 自訂 ID 等輸入框打字時，遊戲鍵（Space/E/Q/N/Enter…）不得穿透 */
  var t=(e.target&&e.target.tagName)?e.target:document.activeElement;
  if(t&&(t.tagName==="INPUT"||t.tagName==="TEXTAREA"||t.tagName==="SELECT"||t.isContentEditable))return;
  if(e.repeat)return;
  kernel.keys[e.code]=true;kernel.initAudio();
  if(!kernel.started)kernel.startGame();
  if(e.code==="KeyE"||e.code==="Enter")kernel.doInteract();
  if(e.code==="KeyJ")kernel.startAttack();
  if(e.code==="KeyQ")kernel.useHeal();
  if(e.code==="KeyN")kernel.toggleNight();
  if(e.code==="Space"){kernel.jump();e.preventDefault();}
  if(e.code==="Tab"){e.preventDefault();
    if(kernel.sharedMenuOpen&&kernel.closeSharedMenu)kernel.closeSharedMenu();
    else if(kernel.openSharedMenu)kernel.openSharedMenu("profile");
    else kernel.openPanel("panelInfo");
    return;}
  if(e.code==="Escape"){
    if(kernel.forceCloseAllModals)kernel.forceCloseAllModals();
    else{kernel.closePanels();kernel.closeDialogue();}
  }
  if(e.code==="KeyF")kernel.$("stats").style.display=kernel.$("stats").style.display==="block"?"none":"block";
});

window.addEventListener("keyup",function(e){kernel.keys[e.code]=false});

/* 失焦/切背景時 keyup 可能遺失，清掉所有持續狀態防卡鍵/卡衝刺/卡拖曳 */
function clearInputState(){
  for(var k in kernel.keys)kernel.keys[k]=false;
  kernel.touchRun=false;kernel.joyVec.x=0;kernel.joyVec.y=0;
  dragging=false;dragPointerId=null;
}
window.addEventListener("blur",clearInputState);
document.addEventListener("visibilitychange",function(){if(document.hidden)clearInputState();});

/* HUD/面板按鈕點完即 blur，避免焦點殘留讓 Space/Enter 誤觸按鈕 */
document.addEventListener("click",function(e){
  var b=e.target&&e.target.closest?e.target.closest("#topbtns button,#btns button,.panel button,#startBtn"):null;
  if(b&&b.blur)b.blur();
});

kernel.airRings = [];
/* fix29 點擊移動標記環 */
try{
  var _cm=new kernel.THREE.Mesh(new kernel.THREE.RingGeometry(0.32,0.46,28),
    new kernel.THREE.MeshBasicMaterial({color:0x9fe8ff,transparent:true,opacity:0.9,
      side:kernel.THREE.DoubleSide,depthWrite:false}));
  _cm.rotation.x=-Math.PI/2;_cm.visible=false;_cm.name="clickTargetMarker";
  kernel.scene.add(_cm);kernel.clickMarker=_cm;
}catch(err){}

dragging = false;
dragPointerId = null;
dragMoved = 0;
lastPX = 0;
lastPY = 0;
downT = 0;

/* 視角拖曳以 pointerId 鎖定擁有者：第二指不覆寫、結束事件比對 ID 才釋放 */
kernel.canvas.addEventListener("pointerdown",function(e){
  if(dragging)return; /* 已有手指/滑鼠在拖曳，忽略後來者防跳鏡 */
  kernel.initAudio();
  if(e.pointerType==="touch")document.body.classList.add("touch");
  dragging=true;dragPointerId=e.pointerId;dragMoved=0;lastPX=e.clientX;lastPY=e.clientY;downT=performance.now();
  downBtn=e.button||0;downX=e.clientX;downY=e.clientY;downType=e.pointerType||"mouse";
  rotating=(downBtn===2||downType!=="mouse"); /* 觸控拖曳即旋轉，不進點擊移動判定 */
  try{kernel.canvas.setPointerCapture(e.pointerId);}catch(err){}
});

kernel.canvas.addEventListener("pointermove",function(e){
  if(!dragging||e.pointerId!==dragPointerId)return;
  var dx=e.clientX-lastPX,dy=e.clientY-lastPY;
  lastPX=e.clientX;lastPY=e.clientY;dragMoved+=Math.abs(dx)+Math.abs(dy);
  /* fix29 左鍵短按=點擊移動；長按(>250ms)或拖曳(>7px)才旋轉；右鍵直接旋轉 */
  if(!rotating&&(Math.hypot(e.clientX-downX,e.clientY-downY)>7||performance.now()-downT>250))rotating=true;
  if(!rotating)return;
  kernel.camYaw-=dx*0.0052;kernel.camPitch=kernel.clamp(kernel.camPitch+dy*0.0042,-0.12,1.05);
});
kernel.canvas.addEventListener("contextmenu",function(e){e.preventDefault();});

function endDrag(e,allowAttack){
  if(!dragging||e.pointerId!==dragPointerId)return;
  dragging=false;dragPointerId=null;
  /* fix29 左鍵短按點擊移動（點敵人=攻擊）；右鍵/觸控輕點不觸發（觸控用搖桿移動、
     拖曳旋轉，與 47/56 一致）；已進旋轉（>250ms 微拖）也不再同時移動 */
  if(allowAttack&&downType==="mouse"&&downBtn===0&&!rotating&&dragMoved<7&&
     performance.now()-downT<320&&kernel.started)clickMove(e);
  rotating=false;
}
kernel.canvas.addEventListener("pointerup",function(e){endDrag(e,true);});
kernel.canvas.addEventListener("pointercancel",function(e){endDrag(e,false);});
kernel.canvas.addEventListener("lostpointercapture",function(e){endDrag(e,false);});

kernel.canvas.addEventListener("wheel",function(e){
  kernel.camDist=kernel.clamp(kernel.camDist+e.deltaY*0.01,5,15);
},{passive:true});

/* joystick */
(function(){
  var joy=kernel.$("joy"),knob=kernel.$("joyKnob"),active=null;
  function setKnob(dx,dy){knob.style.transform="translate(calc(-50% + "+dx+"px),calc(-50% + "+dy+"px))"}
  joy.addEventListener("pointerdown",function(e){
    if(active!==null)return; /* 搖桿已被一指佔用，第二指不覆寫 */
    e.preventDefault();active=e.pointerId;
    try{joy.setPointerCapture(e.pointerId);}catch(err){}
    move(e);kernel.initAudio();});
  joy.addEventListener("pointermove",function(e){if(e.pointerId===active){e.preventDefault();move(e)}});
  function end(e){if(e.pointerId===active){e.preventDefault();active=null;kernel.joyVec.x=0;kernel.joyVec.y=0;setKnob(0,0)}}
  joy.addEventListener("pointerup",end);joy.addEventListener("pointercancel",end);
  joy.addEventListener("lostpointercapture",end);
  function move(e){
    var r=joy.getBoundingClientRect();
    var dx=e.clientX-(r.left+r.width/2),dy=e.clientY-(r.top+r.height/2);
    var d=Math.hypot(dx,dy),max=42;
    if(d>max){dx*=max/d;dy*=max/d;}
    kernel.joyVec.x=dx/max;kernel.joyVec.y=dy/max;setKnob(dx,dy);
  }
})();

bindBtn("btnAtk",function(){kernel.startAttack()});

bindBtn("btnJump",function(){kernel.jump()});

bindBtn("btnAct",function(){kernel.doInteract()});

bindBtn("btnRun",function(){kernel.touchRun=true},function(){kernel.touchRun=false});

kernel.$("btnMap").addEventListener("click",function(){kernel.initAudio();kernel.openPanel("panelInfo")});

kernel.$("btnSound").addEventListener("click",function(){
  kernel.soundOn=!kernel.soundOn;kernel.$("btnSound").textContent="聲音："+(kernel.soundOn?"開":"關");
  if(kernel.windGain)kernel.windGain.gain.value=kernel.soundOn?0.12:0;
});

kernel.$("startBtn").addEventListener("click",kernel.startGame);
}
