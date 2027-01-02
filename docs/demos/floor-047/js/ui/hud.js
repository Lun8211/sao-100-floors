/**
 * 第 47 層 回憶之丘與繁花之城 — HUD 與對話介面
 * 職責：名牌、泡泡、傷害數字、對話
 * 來源：原單檔 index.html 第 4303–4369 行（逐字保留，只改模組邊界）
 * 依賴（kernel 共享）：$, ExpansionLogic, Snd, V3, camera, clamp, player, rr
 * 匯出（kernel 共享）：advanceDialogue, dlgState, dmgPool, flashZone, loreOpen, makeLabel, openDialogue, placeLabel, project, setQuest, spawnDmg, toast, toggleLore, updateHUD, zoneCur, zoneT
 */

let kernel;
let labelLayer, fxLayer, _pv, _zoneTitleTimer;


function makeLabel(cls){
  const d=document.createElement("div");d.className=cls;d.style.display="none";
  labelLayer.appendChild(d);return d;
}

function project(x,y,z){
  _pv.set(x,y,z).project(kernel.camera);
  if(_pv.z>1||_pv.z<-1)return null;
  return [(_pv.x*.5+.5)*innerWidth,(-_pv.y*.5+.5)*innerHeight,_pv.z];
}

function placeLabel(el,x,y,z,maxD){
  const d=Math.hypot(x-kernel.player.pos.x,z-kernel.player.pos.z);
  if(d>(maxD||34)){el.style.display="none";return false}
  const p=kernel.project(x,y,z);
  if(!p||p[0]<-90||p[0]>innerWidth+90||p[1]<-60||p[1]>innerHeight+60){el.style.display="none";return false}
  el.style.display="block";
  el.style.left=p[0]+"px";el.style.top=p[1]+"px";
  el.style.opacity=kernel.clamp(1.25-d/(maxD||34),0,1);
  el.style.zIndex=String(100-Math.min(99,d|0));
  return true;
}

function spawnDmg(x,y,z,text,cls){
  const d=document.createElement("div");d.className="dmg "+(cls||"");d.textContent=text;
  fxLayer.appendChild(d);
  kernel.dmgPool.push({d,x:x+kernel.rr(-.3,.3),y,z,t:0,vy:2.3});
}

function toast(main,sub,ms){
  const d=document.createElement("div");d.className="toast";
  d.innerHTML=(sub?"<small>"+sub+"</small>":"")+main;
  kernel.$("toasts").appendChild(d);
  setTimeout(()=>{d.classList.add("out");setTimeout(()=>d.remove(),450)},ms||2900);
  while(kernel.$("toasts").children.length>3)kernel.$("toasts").firstChild.remove();
}

function syncAudioPanel(){ // 對話/探索手冊開啟時隱藏 BGM 音量/語音列
  if(kernel.AudioSys&&kernel.AudioSys.setPanelHidden)
    kernel.AudioSys.setPanelHidden(!!kernel.dlgState||!!kernel.exploreOpen);
}
function openDialogue(name,title,lines,onDone,npc,opts){
  if(kernel.dlgState&&kernel.dlgState.npc)kernel.dlgState.npc.talking=false; /* 事件中途覆寫對話時先重置舊 NPC，防永遠卡 talking */
  kernel.dlgState={name,title,lines:lines.slice(),i:0,chars:0,onDone,npc,
    autoClose:(opts&&opts.autoClose)||null,openedAt:performance.now()/1000};
  kernel.$("dlgname").innerHTML=name+(title?"<span>"+title+"</span>":"");
  const dlgEl=kernel.$("dlg");dlgEl.classList.remove("fading");dlgEl.hidden=false;dlgEl.classList.add("on","talking");
  syncAudioPanel();
  kernel.$("dlgtext").textContent="";
  kernel.Snd.ui();
  if(kernel.AudioSys)kernel.AudioSys.speak(lines[0],name,title);
}

function advanceDialogue(){
  if(!kernel.dlgState)return;
  const line=kernel.dlgState.lines[kernel.dlgState.i];
  if(kernel.dlgState.chars<line.length){kernel.dlgState.chars=line.length;kernel.$("dlgtext").textContent=line;return}
  kernel.dlgState.i++;kernel.dlgState.chars=0;kernel.Snd.ui();
  if(kernel.AudioSys&&kernel.dlgState.i<kernel.dlgState.lines.length)kernel.AudioSys.speak(kernel.dlgState.lines[kernel.dlgState.i],kernel.dlgState.name,kernel.dlgState.title);
  if(kernel.dlgState.i>=kernel.dlgState.lines.length){
    const cb=kernel.dlgState.onDone;kernel.dlgState=null;
    if(kernel.AudioSys)kernel.AudioSys.stopVoice();
    const dlgEl=kernel.$("dlg");dlgEl.classList.remove("on","talking");dlgEl.hidden=true;syncAudioPanel();
    if(cb)cb();
  }
}

function cancelDialogue(fade){ /* Esc/自動關閉：不執行 onDone；fade=淡出（旅館休息對話） */
  if(!kernel.dlgState)return;
  if(kernel.dlgState.npc)kernel.dlgState.npc.talking=false; /* 不重置 NPC 會永遠卡 talking */
  kernel.dlgState=null;
  if(kernel.AudioSys)kernel.AudioSys.stopVoice();
  const el=kernel.$("dlg");
  if(fade){el.classList.add("fading");setTimeout(()=>{el.classList.remove("on","talking","fading");el.hidden=true},380);}
  else{el.classList.remove("on","talking");el.hidden=true}
  syncAudioPanel();
}

function toggleLore(force){ /* 考據分層面板：開啟時 movement/tryJump/tryAttack/doInteract 依 loreOpen 鎖輸入 */
  const el=kernel.$("lore47");if(!el)return;
  const next=force!==undefined?!!force:!kernel.loreOpen;
  if(next&&(kernel.dlgState||kernel.choiceEl||kernel.tradeOpen))return; /* 對話/選單/交易中不疊考據 */
  kernel.loreOpen=next;
  if(!next&&el.contains(document.activeElement))document.activeElement.blur(); /* 防 Space 殘留焦點誤觸關閉鈕 */
  if(kernel.loreOpen){ /* 單一面板狀態：開考據先關手冊/共用選單 */
    if(kernel.exploreOpen&&kernel.toggleExplore)kernel.toggleExplore(false);
    if(kernel.sharedMenuOpen&&kernel.closeSharedMenu)kernel.closeSharedMenu();
  }
  el.classList.toggle("on",kernel.loreOpen);
  el.setAttribute("aria-hidden",kernel.loreOpen?"false":"true");
  if(kernel.loreOpen&&kernel.clearInputState)kernel.clearInputState(); /* 開面板清卡鍵 */
  if(kernel.Snd)kernel.Snd.ui();
}

function setQuest(t,d){kernel.$("questt").textContent=t;kernel.$("questd").textContent=d}

function updateHUD(){
  const f=kernel.clamp(kernel.player.hp/kernel.player.maxhp,0,1);
  kernel.$("hpfill").style.width="calc("+(f*100)+"% - 4px)";
  kernel.$("hpfill").className=f<.35?"low":"";
  kernel.$("hpnum").textContent=Math.max(0,Math.round(kernel.player.hp)).toLocaleString()+" / "+kernel.player.maxhp.toLocaleString();
  kernel.$("colnum").textContent=kernel.player.col.toLocaleString();
  const st=kernel.$("stfill");if(st){st.style.width=kernel.clamp(kernel.player.stamina,0,100)+"%";
    st.className=kernel.player.stamina<30?"low":""}
}

function flashZone(name,sub){
  // 區域切換/進門：先取消前一標題的淡出 timer，再觸發新區名並重計 2.5 秒，
  // 舊 timer 不會把新標題提前淡掉（timer 本體在 ExpansionLogic，可測）。
  if(!_zoneTitleTimer)_zoneTitleTimer=kernel.ExpansionLogic.createZoneTitleTimer({
    delay:2500,
    onShow:(n,s)=>{
      kernel.$("zfname").textContent=n;kernel.$("zfsub").textContent=s||"47TH FLOOR";
      kernel.$("zoneflash").style.opacity=1;kernel.zoneT=2.5;
    },
    onFade:()=>{kernel.$("zoneflash").style.opacity=0;kernel.zoneT=0},
  });
  _zoneTitleTimer.show(name,sub);
}

/** 先註冊函數（等同原單檔閉包的函數提升），main 組裝時最先呼叫。 */
export function register(context) {
  kernel = context;
  kernel.makeLabel = makeLabel;
  kernel.project = project;
  kernel.placeLabel = placeLabel;
  kernel.spawnDmg = spawnDmg;
  kernel.toast = toast;
  kernel.openDialogue = openDialogue;
  kernel.advanceDialogue = advanceDialogue;
  kernel.cancelDialogue = cancelDialogue;
  kernel.setQuest = setQuest;
  kernel.updateHUD = updateHUD;
  kernel.flashZone = flashZone;
  kernel.toggleLore = toggleLore;
  kernel.syncAudioPanel = syncAudioPanel;
}

/** 依原單檔順序執行本模組的頂層敘述。 */
export async function init(context) {
  kernel = context;


/* ---------- UI：名牌 / 泡泡 / 傷害數字 / 對話 ---------- */
labelLayer = kernel.$("labels");
fxLayer = kernel.$("fx");

_pv = new kernel.V3();

kernel.dmgPool = [];

kernel.dlgState = null;

{ /* 對話框 pointerdown + touchstart 備援；跨事件型別 500ms 內去重，防一次觸控推進兩句 */
  let _dlgT=0,_dlgType="";
  const dlgAdvance=type=>{const now=performance.now();
    if(type!==_dlgType&&now-_dlgT<500)return;_dlgT=now;_dlgType=type;kernel.advanceDialogue()};
  kernel.$("dlg").addEventListener("pointerdown",e=>{e.stopPropagation();dlgAdvance("pointer")});
  kernel.$("dlgContinue").addEventListener("click",e=>{if(e.detail===0){e.currentTarget.blur();dlgAdvance("key")}});
  kernel.$("dlg").addEventListener("touchstart",e=>{e.preventDefault();e.stopPropagation();dlgAdvance("touch")},{passive:false});
}
kernel.loreOpen=false;
{ const bl=kernel.$("btnLore"),lc=kernel.$("loreClose");
  if(bl)bl.addEventListener("click",e=>{kernel.Snd.init();toggleLore();e.currentTarget.blur()});
  if(lc)lc.addEventListener("click",e=>{toggleLore(false);e.currentTarget.blur()});
}

kernel.zoneCur = "";
kernel.zoneT = 0;
}
