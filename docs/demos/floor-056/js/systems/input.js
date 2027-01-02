/**
 * 第 56 層 帕尼村與巨樹古道 — 輸入
 * 職責：鍵盤、滑鼠拖曳、手機搖桿與觸控按鈕
 * 來源：原單檔 index.html 第 5186–5224 行（逐字保留，只改模組邊界）
 * 依賴（kernel 共享）：P, audioInit, canvas, clamp, closeDialogue, doInteract, queueAttack, queueJump, startAirDash, startGame, toggleNight
 * 匯出（kernel 共享）：joy, keys, touchSprint
 */

let kernel;
let drag;


/** 先註冊函數（等同原單檔閉包的函數提升），main 組裝時最先呼叫。 */
export function register(context) {
  kernel = context;
}

/** 依原單檔順序執行本模組的頂層敘述。 */
export async function init(context) {
  kernel = context;


/* ══════════ input ══════════ */
kernel.keys = {};
kernel.joy = {x:0,y:0,on:false};

kernel.touchSprint = false;

const isUIControl=t=>!!(t&&t.closest&&t.closest("button,input,textarea,select,a,[contenteditable='true'],[role='button']"));
const isEditable=t=>!!(t&&(t.isContentEditable||
  (t.closest&&t.closest("input,textarea,[contenteditable]:not([contenteditable='false'])"))));
addEventListener("keydown",e=>{
  if(isEditable(e.target))return; /* LINK START 自訂 ID 等輸入框打字：Space/Enter/E/Q/N 全不穿透遊戲 */
  if(isUIControl(e.target)&&(e.code==="Space"||e.code==="Enter"))return; /* 焦點在 UI 按鈕：讓瀏覽器正常啟動，不攔跳躍 */
  if(["Space","ArrowUp","ArrowDown","ArrowLeft","ArrowRight","Tab"].includes(e.code))e.preventDefault(); // 方向鍵移動同 WASD；Tab 開狀態不切焦點
  if(e.code==="Tab"&&!e.repeat){toggleStatus();return}
  if(e.repeat)return;
  /* 擴充按鍵路由：節奏命中/地圖/Esc 關面板（UI 焦點排除已在上方處理） */
  if(kernel.P.started&&typeof kernel.expansionKey==="function"&&kernel.expansionKey(e.code))return;
  kernel.keys[e.code]=true;
  if(!kernel.P.started&&(e.code==="Enter"||e.code==="Space")){kernel.startGame();return}
  if(e.code==="Space")kernel.queueJump();
  if((e.code==="ShiftLeft"||e.code==="ShiftRight")&&kernel.P.started&&!kernel.P.grounded)kernel.startAirDash();
  if(e.code==="KeyE")kernel.doInteract();
  if(e.code==="KeyN")kernel.toggleNight();
  if(e.code==="KeyF"||e.code==="KeyJ")kernel.queueAttack();
  if(e.code==="KeyQ"&&kernel.bossGuard)kernel.bossGuard(true);
  if(e.code==="KeyC"&&kernel.bossDodge)kernel.bossDodge();
  if(e.code==="Escape"){document.getElementById("lore").classList.remove("on");
    if(typeof kernel.closeDialogue==="function")kernel.closeDialogue();
    /* Esc 萬用脫困：起身/離開望遠鏡/取消點擊移動/關狀態面板 */
    if(kernel.endFurniturePose)kernel.endFurniturePose();
    if(kernel.stopTelescope)kernel.stopTelescope();
    kernel.clickMove=null;if(kernel.navGuide)kernel.navGuide.clearQuest();hideStatus();}
});

addEventListener("keyup",e=>{kernel.keys[e.code]=false;
  if(e.code==="KeyQ"&&kernel.bossGuard)kernel.bossGuard(false)});

drag = null;

/* ── Tab 狀態面板（共用選單優先，缺席時自建簡易狀態卡）── */
let statusEl=null;
function hideStatus(){if(statusEl)statusEl.style.display="none"}
function toggleStatus(){
  if(!kernel.P.started)return;
  if(kernel.sharedMenuOpen&&kernel.closeSharedMenu){kernel.closeSharedMenu();return}
  if(kernel.openSharedMenu){kernel.openSharedMenu("profile");return}
  if(!statusEl){
    statusEl=document.createElement("div");statusEl.id="statusCard";
    statusEl.style.cssText="position:fixed;left:50%;top:50%;transform:translate(-50%,-50%);"+
      "z-index:60;min-width:280px;padding:18px 22px;border-radius:14px;"+
      "background:rgba(10,18,26,.92);border:1px solid rgba(127,212,232,.5);"+
      "color:#e8f2f6;font:15px/1.7 system-ui,sans-serif;display:none";
    document.body.appendChild(statusEl);
  }
  if(statusEl.style.display!=="none"){hideStatus();return}
  const P=kernel.P,st=kernel.expState||{};
  const wpn=kernel.currentWeapon?kernel.currentWeapon().name:"—";
  statusEl.innerHTML="<b style='font-size:18px'>Kirito · Lv.75</b><br>"+
    "HP "+Math.ceil(P.hp)+" / "+P.maxHp+"　耐力 "+Math.round(P.stamina)+" / "+P.maxStamina+"<br>"+
    "武器 "+wpn+"<br>珂爾 "+(st.coins??"—")+"<br>"+
    "任務 "+(st.questText||"自由探索帕尼村")+"<br>"+
    "<span style='opacity:.7'>Tab / Esc 關閉</span>";
  statusEl.style.display="block";
}
kernel.toggleStatus=toggleStatus;

/* ── 左鍵點擊移動：螢幕點 → 地面目標（迭代貼合地形高度）── */
kernel.clickMove=null;
function clickGroundTarget(clientX,clientY){
  const cam=kernel.camera;if(!cam||!kernel.P.started)return null;
  const ndcX=(clientX/innerWidth)*2-1,ndcY=-(clientY/innerHeight)*2+1;
  const v=new kernel.V3(ndcX,ndcY,.5).unproject(cam);
  const dir=v.sub(cam.position).normalize();
  if(dir.y>-.04)return null;               // 點到天空/地平線不移動
  let t=(kernel.P.pos.y-cam.position.y)/dir.y;
  if(t<0)return null; // 鏡頭低於角色高度：交點在鏡頭背後不移動
  let x=0,z=0;
  for(let i=0;i<4;i++){
    x=cam.position.x+dir.x*t;z=cam.position.z+dir.z*t;
    const gy=kernel.groundH(x,z);
    t=(gy-cam.position.y)/dir.y;
    if(t<0)return null;
  }
  x=cam.position.x+dir.x*t;z=cam.position.z+dir.z*t;
  const d=Math.hypot(x-kernel.P.pos.x,z-kernel.P.pos.z);
  if(d<1.1||d>70)return null;
  const r=Math.hypot(x,z);
  if(r>165){x*=165/r;z*=165/r}
  return {x:x,z:z,t:performance.now()};
}
function setClickMove(clientX,clientY){
  if(kernel.dialogue||kernel.uiPanelOpen||kernel.furniturePose||
     kernel.telescopeActive||kernel.bossCinematicActive)return;
  const target=clickGroundTarget(clientX,clientY);
  if(!target)return;
  kernel.clickMove=target;
  if(kernel.navGuide)kernel.navGuide.planForClickMove(target); /* 直線受阻先規劃繞行 */
  if(kernel.clickMarker){
    kernel.clickMarker.position.set(target.x,
      kernel.groundH(target.x,target.z)+.07,target.z);
    kernel.clickMarker.visible=true;
    kernel.clickMarker.material.opacity=.9;
  }
  if(kernel.SFX)kernel.SFX.ui();
}
/* 點擊移動標記環（池化單一 mesh，movement 每幀淡出） */
if(kernel.scene&&kernel.THREE){
  const ring=new kernel.THREE.Mesh(
    new kernel.THREE.RingGeometry(.42,.58,28),
    new kernel.THREE.MeshBasicMaterial({color:0x7fd4e8,transparent:true,
      opacity:0,depthWrite:false,side:kernel.THREE.DoubleSide}));
  ring.rotation.x=-Math.PI/2;ring.visible=false;
  kernel.scene.add(ring);kernel.clickMarker=ring;
}

kernel.canvas.addEventListener("pointerdown",e=>{
  kernel.audioInit();
  if(drag)return; /* 鏡頭拖曳已有擁有者，第二指不覆蓋 */
  drag={x:e.clientX,y:e.clientY,moved:0,t:performance.now(),id:e.pointerId,btn:e.button,type:e.pointerType};
  try{kernel.canvas.setPointerCapture(e.pointerId)}catch(_){}
});

kernel.canvas.addEventListener("pointermove",e=>{
  if(!drag||e.pointerId!==drag.id)return;
  const dx=e.clientX-drag.x,dy=e.clientY-drag.y;
  drag.moved+=Math.abs(dx)+Math.abs(dy);drag.x=e.clientX;drag.y=e.clientY;
  /* 旋轉鏡頭：右鍵拖曳 / 長按左鍵(≥260ms)拖曳 / 觸控拖曳。
     左鍵短按不旋轉，放開時改為點擊移動（Jimmy 2026-12-29 操作定版）。 */
  const rotating=drag.type!=="mouse"||drag.btn===2||
    (drag.btn===0&&performance.now()-drag.t>=260);
  if(kernel.P.started&&rotating){
    kernel.P.camTheta-=dx*.0052;
    kernel.P.camPitch=kernel.clamp(kernel.P.camPitch+dy*.0042,-.32,1.05);
  }
});

kernel.canvas.addEventListener("pointerup",e=>{
  if(!drag||e.pointerId!==drag.id)return;
  /* 左鍵短按（<260ms、位移小）= 點擊移動到該地面點；揮劍改 F/J 與技能鍵 */
  if(kernel.P.started&&drag.type==="mouse"&&e.pointerType==="mouse"&&
     drag.btn===0&&drag.moved<10&&performance.now()-drag.t<260)
    setClickMove(e.clientX,e.clientY);
  drag=null;
});

const endDrag=e=>{if(drag&&e.pointerId===drag.id)drag=null};
kernel.canvas.addEventListener("pointercancel",endDrag);
kernel.canvas.addEventListener("lostpointercapture",endDrag);

kernel.canvas.addEventListener("contextmenu",e=>e.preventDefault());

addEventListener("wheel",e=>{
  if(kernel.telescopeActive){ /* 望遠鏡滾輪變焦 1–5 倍 */
    kernel.telescopeZoom=kernel.clamp((kernel.telescopeZoom||2)-e.deltaY*.0035,1,5);
    return;
  }
  kernel.P.camDistT=kernel.clamp(kernel.P.camDistT+e.deltaY*.006,3.4,11);
},{passive:true});

if(matchMedia("(pointer:coarse)").matches||innerWidth<760)document.body.classList.add("touch");

(function(){
  const el=document.getElementById("joy"),knob=document.getElementById("joyKnob");
  let id=null;
  function set(e){
    const r=el.getBoundingClientRect(),cx=r.left+r.width/2,cy=r.top+r.height/2;
    let dx=(e.clientX-cx)/(r.width/2),dy=(e.clientY-cy)/(r.height/2);
    const m=Math.hypot(dx,dy);if(m>1){dx/=m;dy/=m}
    kernel.joy.x=dx;kernel.joy.y=dy;kernel.joy.on=Math.hypot(dx,dy)>.12;
    knob.style.transform="translate("+(dx*34)+"px,"+(dy*34)+"px)";
  }
  el.addEventListener("pointerdown",e=>{if(id!==null)return;id=e.pointerId;try{el.setPointerCapture(id)}catch(_){}kernel.audioInit();set(e);e.preventDefault()});
  el.addEventListener("pointermove",e=>{if(e.pointerId===id)set(e)});
  const end=e=>{if(e.pointerId!==id)return;id=null;kernel.joy.x=kernel.joy.y=0;kernel.joy.on=false;knob.style.transform=""};
  el.addEventListener("pointerup",end);el.addEventListener("pointercancel",end);el.addEventListener("lostpointercapture",end);
  kernel.resetJoy=()=>{id=null;kernel.joy.x=kernel.joy.y=0;kernel.joy.on=false;knob.style.transform=""};
  const bind=(id2,fn)=>{const b=document.getElementById(id2);
    b.addEventListener("pointerdown",e=>{e.preventDefault();kernel.audioInit();fn(b)})};
  bind("bAtk",()=>kernel.queueAttack());
  bind("bJmp",()=>kernel.queueJump());
  bind("bUse",()=>kernel.doInteract());
  bind("bRun",b=>{if(kernel.P.started&&!kernel.P.grounded){kernel.startAirDash();return}   // in the air it is the dash button
    kernel.touchSprint=!kernel.touchSprint;b.classList.toggle("on",kernel.touchSprint)});
})();

/* 切頁/失焦清除輸入狀態，防止回來後持續移動 */
const clearInput=()=>{kernel.keys={};drag=null;kernel.clickMove=null;if(kernel.resetJoy)kernel.resetJoy();kernel.touchSprint=false};
addEventListener("blur",clearInput);
document.addEventListener("visibilitychange",()=>{if(document.hidden)clearInput()});
}
