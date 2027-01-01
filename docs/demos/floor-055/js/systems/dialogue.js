/**
 * 第 55 層 鋼鐵要塞格朗札姆 — 對話系統
 * 職責：SAO 風對話窗與打字機
 * 來源：原單檔 index.html 第 4088–4197 行（逐字保留，只改模組邊界）
 * 依賴（kernel 共享）：$, NEST, burst, gainRep, initAudio, player, portalCore, quest, refreshHUD, scene, setObjective, sfx, std, toast
 * 匯出（kernel 共享）：advanceDialogue, checkQuestReady, closeDialogue, closePanels, dlgNPC, ingots, openDialogue, openPanel, panelOpen, teleporting
 */

let kernel;
let dlgIdx, dlgChar, dlgTimer;


/* UI 互斥：地圖/面板/小遊戲（panelOpen，含 xGame）/對話開啟時
   body.modal-open（ui-modal 為舊別名）隱藏周邊操作列/鍵盤提示/觸控鈕，
   全部關閉才恢復。訓練/冰晶挑戰不設 panelOpen，操作鈕保留。 */
function syncModalUI(){
  var open=!!(kernel.dlgNPC||kernel.panelOpen);
  if(typeof document!=="undefined"&&document.body){
    document.body.classList.toggle("modal-open",open);
    document.body.classList.toggle("ui-modal",open);
  }
  return open;
}

function openDialogue(n){
  kernel.dlgNPC=n;dlgIdx=0;syncModalUI();
  kernel.$("dlgName").textContent=n.def.name;
  kernel.$("dlgRole").textContent=n.def.role;
  kernel.$("dlgFac").textContent=n.def.fac||"";
  kernel.$("dlgFac").style.color=n.def.fac==="神聖龍聯合"?"#2c4a7e":n.def.fac==="血盟騎士團"?"#a51f1c":"#6a5638";
  var d=kernel.$("dlg");d.hidden=false;
  requestAnimationFrame(function(){d.classList.add("on","talking")});
  kernel.sfx("chime");typeLine();
  if(kernel.AudioSys)kernel.AudioSys.speak(n.def.lines[0],n.def.name,n.def.role);
}

function typeLine(){
  var line=kernel.dlgNPC.def.lines[dlgIdx];dlgChar=0;
  clearInterval(dlgTimer);
  kernel.$("dlgText").textContent="";
  dlgTimer=setInterval(function(){
    dlgChar+=2;
    kernel.$("dlgText").textContent=line.slice(0,dlgChar);
    if(dlgChar>=line.length)clearInterval(dlgTimer);
  },24);
}

function advanceDialogue(){
  if(!kernel.dlgNPC)return;
  var line=kernel.dlgNPC.def.lines[dlgIdx];
  if(dlgChar<line.length){clearInterval(dlgTimer);dlgChar=line.length;kernel.$("dlgText").textContent=line;return}
  dlgIdx++;
  if(dlgIdx>=kernel.dlgNPC.def.lines.length){
    var n=kernel.dlgNPC;kernel.closeDialogue();
    if(n.def.onEnd&&!n.doneOnce){n.doneOnce=true;dialogueReward(n.def.onEnd);}
    return;
  }
  kernel.sfx("chime");typeLine();
  if(kernel.AudioSys)kernel.AudioSys.speak(kernel.dlgNPC.def.lines[dlgIdx],kernel.dlgNPC.def.name,kernel.dlgNPC.def.role);
}

function closeDialogue(){
  if(kernel.AudioSys)kernel.AudioSys.stopVoice();
  kernel.dlgNPC=null;clearInterval(dlgTimer);syncModalUI();
  var d=kernel.$("dlg");d.classList.remove("on","talking");
  setTimeout(function(){if(!kernel.dlgNPC)d.hidden=true},240);
}

function dialogueReward(id){
  if(id==="quest"){
    kernel.quest.stage=Math.max(kernel.quest.stage,1);
    kernel.setObjective("護衛準備：向軍需官奧黛特領結晶、查看廣場公告欄，然後從轉移門前往 56 層帕尼村。");
    kernel.toast("委託接受","商隊補給線 · 格朗札姆 → 帕尼村",3);
    kernel.sfx("chime");
  }else if(id==="supply"){
    /* 與軍需倉庫互動共用 supplyTaken 旗標：任一邊先領，另一邊不得重領結晶 */
    if(kernel.quest.supplyTaken){
      kernel.quest.supply=true;kernel.refreshHUD();
      kernel.toast("軍需倉庫","今天的份額領過了。奧黛特的帳本記得清清楚楚。",2.6);kernel.checkQuestReady();
    }else{
      kernel.quest.supplyTaken=true;kernel.quest.supply=true;kernel.addBoundPremium?.(2);kernel.refreshHUD();
      kernel.toast("軍需領取","特級回復結晶（綁定）×2　·　奧黛特已登記（不可賣/不可帶出）",2.6);kernel.sfx("heal");kernel.checkQuestReady();
    }
  }else if(id==="dda"){kernel.gainRep(0,1,"盤查通過");}
  else if(id==="forge"){
    kernel.toast("武器維護","布洛克幫你的劍過了火——刃口重新發亮。",2.6);kernel.sfx("hit");
    kernel.burst(kernel.player.pos.x,1.4,kernel.player.pos.z,16,0xffc46a,2.4,2);
  }
}

function checkQuestReady(){
  if(kernel.quest.stage===1&&kernel.quest.supply&&kernel.quest.board){ /* ===1：stage 2/3 後重查不得降級回 2 */
    kernel.quest.stage=2;
    kernel.setObjective("補給與情報都確認了。去轉移門，選擇 56 層帕尼村，跟車出發。");
    kernel.toast("準備完成","轉移門 · 56F 帕尼村",3);
  }
}


/* panels */
function openPanel(id){
  kernel.closePanels();kernel.panelOpen=id;kernel.$(id).style.display="block";kernel.sfx("chime");syncModalUI();
}

function closePanels(){
  ["panelGate","panelBoard","panelInfo"].forEach(function(i){kernel.$(i).style.display="none"});
  kernel.panelOpen=null;syncModalUI();
}

function doTeleport(dest,isPani){
  kernel.closePanels();kernel.initAudio();kernel.sfx("teleport");
  if(kernel.tradeState&&kernel.tradeState().boundPremium>0)
    setTimeout(function(){kernel.toast("綁定結晶留在 55 層","特級回復結晶（綁定）不可帶出，已留在格朗札姆。",3.6)},900);
  kernel.teleporting=1.6;
  kernel.portalCore.material.uniforms.uBoost.value=1;
  kernel.burst(0,3.4,4,80,0x9fd4f0,4,5);
  var f=kernel.$("flash");
  f.style.transition="opacity .5s";f.style.opacity="0.95";
  setTimeout(function(){
    f.style.transition="opacity 1.1s";f.style.opacity="0";
    if(isPani){
      kernel.toast("56F　帕尼村","轉移門亮起——岩村、木門與巨樹古道在光的另一頭。原型在此交棒給 56 層。",5);
      if(kernel.quest.stage>=2){kernel.quest.stage=3;kernel.gainRep(2,2);
        kernel.setObjective("補給線已打通。回來後可以夜探西山白龍，或去峽谷看迷宮塔。");}
      else kernel.setObjective("帕尼的路記下了。先接嘉蓮的護衛委託，再正式跟車上樓。");
    }else{
      kernel.toast(dest,"轉移門的光閃了閃——原型範圍只到格朗札姆，先把這層走完吧。",3.6);
    }
  },620);
}

/** 先註冊函數（等同原單檔閉包的函數提升），main 組裝時最先呼叫。 */
export function register(context) {
  kernel = context;
  kernel.openDialogue = openDialogue;
  kernel.advanceDialogue = advanceDialogue;
  kernel.closeDialogue = closeDialogue;
  kernel.checkQuestReady = checkQuestReady;
  kernel.openPanel = openPanel;
  kernel.syncModalUI = syncModalUI;
  kernel.closePanels = closePanels;
}

/** 依原單檔順序執行本模組的頂層敘述。 */
export async function init(context) {
  kernel = context;


/* ============ dialogue (SAO window, typewriter) ============ */
kernel.dlgNPC = null;
dlgIdx = 0;
dlgChar = 0;
dlgTimer = null;
kernel.panelOpen = null;

kernel.$("dlg").addEventListener("click",function(e){if(e.target&&e.target.id==="dlgContinue")e.target.blur();kernel.advanceDialogue()});

document.querySelectorAll("[data-close]").forEach(function(b){
  b.addEventListener("click",function(){kernel.closePanels()});});

kernel.$("boardBody").innerHTML=
 "<h4>前線情報</h4><p>・75 層偵察隊報告未明，轉移門暫時管制。攻略組待命，勿擅自上前線。</p>"+
 "<p>・55 層守層 Boss 檔案殘缺（攻略於 2024 年 3 月前後完成，名稱未留存）。販售「完整 Boss 攻略」者，一律視為詐欺。</p>"+
 "<p>・西山白龍 X'rphan 夜行性確認。龍巢深坑有反水晶力場，轉移結晶無效。</p>"+
 "<h4>公會徵人</h4><p>・血盟騎士團：盾衛 2 名、後勤 3 名。訓練場找葛倫教官，腳步先於劍。</p>"+
 "<p>・神聖龍聯合（56F 帕尼）：古道巡邏募集中。盤查哨凡斯受理——在血盟總部樓下徵人，膽子不小。</p>"+
 "<h4>生活委託</h4><p>・商隊護衛：格朗札姆 → 帕尼村，嘉蓮車隊。Geocrawler 未除，夜間加給。</p>"+
 "<p>・水晶錠收購：48F 琳達斯大師級鍛造師。來源免問，價錢好談。</p>"+
 "<p>・浴場徵柴、旅店徵夜班廚師、鍛爐巷徵學徒（不怕熱者佳）。</p>";


/* teleport */
kernel.teleporting = 0;

kernel.$("destPani").addEventListener("click",function(){doTeleport("帕尼村",true)});

document.querySelectorAll("[data-dest]").forEach(function(b){
  b.addEventListener("click",function(){doTeleport(b.getAttribute("data-dest"),false)});});


/* crystal ingots in the nest */
kernel.ingots = [];

[[kernel.NEST.x+4.5,kernel.NEST.z+3.5],[kernel.NEST.x-5,kernel.NEST.z+5],[kernel.NEST.x+1,kernel.NEST.z-6.5]].forEach(function(p){
  var g=new kernel.THREE.Group();g.position.set(p[0],0.55,p[1]);kernel.scene.add(g);
  var m=new kernel.THREE.Mesh(new kernel.THREE.OctahedronGeometry(0.42,0),
    kernel.std({color:0xbfe6f4,emissive:0x2f7fa8,emissiveIntensity:1.1,roughness:.08,metalness:.2}));
  m.scale.set(1,1.7,1);m.castShadow=true;g.add(m);
  kernel.ingots.push({g:g,x:p[0],z:p[1],taken:0,mesh:m});
});
}
