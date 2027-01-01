/**
 * 第 55 層 鋼鐵要塞格朗札姆 — 互動系統
 * 職責：水晶錠採集與互動點
 * 來源：原單檔 index.html 第 4206–4269 行（逐字保留，只改模組邊界）
 * 依賴（kernel 共享）：advanceDialogue, burst, checkQuestReady, closePanels, dlgNPC, dmgNumber, dragon, dummies, gates, ingots, initAudio, npcs, openDialogue, openPanel, panelOpen, player, quest, refreshHUD, sfx, shake, startAttack, toast
 * 匯出（kernel 共享）：currentInteract, doInteract, findInteract, useHeal
 */

import { interiorAt, sameInterior, lineOfSightBlocked, interactHeightOk } from "./expansion-logic.js";

let kernel;


function findInteract(){
  var p=kernel.player.pos,best=null,bestD=3.6;
  var pIn=kernel.xInteriors?interiorAt(kernel.xInteriors,p.x,p.z,p.y):null;
  kernel.insideBuilding=pIn||null;
  function consider(x,z,d,label,fn,y,boundary){
    var ty=y===undefined?0:y;
    if(!interactHeightOk(p.y,ty))return; /* |Δy|<1.8，隔樓層不觸發 */
    var dist=Math.hypot(x-p.x,z-p.z);
    if(!(dist<d&&dist<bestD+1.2&&(!best||dist<best.dist)))return;
    /* 室內外一致 + 視線 raycast：隔牆/隔床/隔櫃台不觸發。
       門是室內外邊界點（boundary）：門心落在室內 footprint 邊緣，
       室外玩家也要能觸發，故跳過室內外一致與視線（半徑已收緊 1.6m）。 */
    if(boundary){best={label:label,fn:fn,dist:dist};return;}
    if(kernel.xInteriors&&!sameInterior(pIn,interiorAt(kernel.xInteriors,x,z,ty)))return;
    if(kernel.colliders&&dist>0.9&&
       lineOfSightBlocked(kernel.colliders,p.x,p.y,p.z,x,ty,z))return;
    best={label:label,fn:fn,dist:dist};
  }
  try{ kernel.npcs.forEach(function(n){
    consider(n.x,n.z,3.2,"跟 "+n.def.name+" 說話",function(){kernel.openDialogue(n)},n.y);
  }); }catch(err){ console.warn("[interact] npc source",err); }
  consider(0,7.6,3.6,"轉移門 · 選擇目的地",function(){kernel.openPanel("panelGate")});
  consider(9,11.5,3.4,"廣場公告欄",function(){
    kernel.openPanel("panelBoard");
    if(!kernel.quest.board){kernel.quest.board=true;setTimeout(kernel.checkQuestReady,400);}
  });
  consider(-9.5,10.5,3.4,"商隊路線圖 · 格朗札姆 ⇄ 帕尼",function(){
    kernel.toast("商隊補給線","55 格朗札姆 → 轉移門盤查哨 → 56 帕尼村。Geocrawler 未除，夜間勿獨行。",4.2);
    kernel.sfx("chime");
  });
  Object.keys(kernel.gates).forEach(function(k){var gt=kernel.gates[k];
    consider(gt.lever.x,gt.lever.z,3.2,(gt.target>0.5?"關閉":"開啟")+gt.name,function(){
      gt.target=gt.target>0.5?0:1;kernel.sfx("gate");kernel.shake=Math.max(kernel.shake,0.22);
      kernel.toast(gt.name,gt.target?"鋼門緩緩開啟，冷風灌進大道。":"鋼門落下，格朗札姆今夜無事。",2.4);
    });
  });
  consider(34.8,12.4,3.6,"領取軍需結晶",function(){
    if(kernel.quest.supplyTaken){kernel.toast("軍需倉庫","今天的份額領過了。奧黛特的帳本記得清清楚楚。",2.6);return}
    kernel.quest.supplyTaken=true;kernel.quest.supply=true;kernel.addBoundPremium?.(2);kernel.refreshHUD();kernel.sfx("heal");
    kernel.burst(34.8,1.2,12.4,18,0x9fe8b0,2.4,2);
    kernel.toast("軍需領取","特級回復結晶（綁定）×2　·　已登記（不可賣/不可帶出）",2.6);kernel.checkQuestReady();
  });
  consider(0,-18.6,3.6,"血盟騎士團總部",function(){
    kernel.toast("血盟騎士團總部","大門開著——接待大廳、迴廊與兩翼會議廳/騎士宿舍都可進去參觀。",4);
    kernel.sfx("chime");
  });
  consider(99,2,4.2,"迷宮區入口",function(){
    kernel.toast("第 55 層迷宮區","守層 Boss 原著未描寫、檔案殘缺。門後只有揚塵與前人的斷劍——這一層的答案，等層主來寫。",4.6);
    kernel.sfx("roar");
  });
  try{ if(kernel.expansionInteractables){ /* 世界擴充互動點（建築玩法/釣魚/探索/機關） */
    kernel.expansionInteractables().forEach(function(it){
      consider(it.x,it.z,it.r,it.label,it.fn,it.y,it.door);
    });
  } }catch(err){ console.warn("[interact] expansion source",err); }
  try{ if(kernel.wildInteractables){
    kernel.wildInteractables().forEach(function(it){
      consider(it.x,it.z,it.r,it.label,it.fn,it.y);});
  } }catch(err){ console.warn("[interact] wild source",err); }
  try{ if(kernel.extInteractables){ /* 延伸互動點（特價牌/商隊車/篝火烹飪/使魔） */
    kernel.extInteractables().forEach(function(it){
      consider(it.x,it.z,it.r,it.label,it.fn,it.y);});
  } }catch(err){ console.warn("[interact] ext source",err); }
  try{ if(kernel.furnitureInteractables){ /* 室內家具：床/椅/櫃/物品（最近者優先） */
    kernel.furnitureInteractables().forEach(function(it){
      consider(it.x,it.z,it.r,it.label,it.fn,it.y);});
  } }catch(err){ console.warn("[interact] furniture source",err); }
  try{ kernel.dummies.forEach(function(dm){
    consider(dm.x,dm.z,2.4,"訓練假人（用劍技打它）",function(){kernel.startAttack()});
  }); }catch(err){ console.warn("[interact] dummy source",err); }
  try{ kernel.ingots.forEach(function(ig){
    if(ig.taken>0)return;
    consider(ig.x,ig.z,2.8,kernel.dragon.state==="sleep"?"悄悄採集水晶錠":"採集水晶錠",function(){
      ig.taken=120;ig.g.visible=false;kernel.player.ingot++;kernel.refreshHUD();kernel.sfx("chime");
      kernel.burst(ig.x,1,ig.z,30,0xbfe6fa,3,2.6);
      kernel.toast("水晶錠","稀有金屬入手。來源……就別問了。48 層琳達斯的大師級鍛造師在等它。",3.6);
      if(kernel.dragon.state==="sleep"&&Math.random()<0.45){
        kernel.dragon.state="wake";kernel.dragon.t=1.6;kernel.sfx("dragon");kernel.shake=0.6;
        setTimeout(function(){kernel.toast("糟了","水晶碰撞的聲音，吵醒了西山之主。",3)},700);
      }
    });
  }); }catch(err){ console.warn("[interact] ingot source",err); }
  return best;
}

/* fix29 互動卡死防護：Esc 一鍵清所有 modal 狀態，位置回到安全站位 */
function forceCloseAllModals(){
  try{ if(kernel.xMinigame&&kernel.xMinigame.active())kernel.xMinigame.cancel(); }catch(err){}
  try{ if(kernel.closeSharedMenu)kernel.closeSharedMenu(); }catch(err){}
  try{ kernel.closeDialogue(); }catch(err){ kernel.dlgNPC=null; }
  try{ kernel.closePanels(); }catch(err){}
  if(kernel.panelOpen==="xGame")kernel.panelOpen=null;
  kernel.xCamOverride=null;
  try{ if(kernel.furniturePose&&kernel.endFurniturePose)kernel.endFurniturePose(); }catch(err){}
  if(kernel.setClickTarget)kernel.setClickTarget(null);
  if(kernel.keys)for(var k in kernel.keys)kernel.keys[k]=false;
  kernel.currentInteract=null;
  if(kernel.syncModalUI)kernel.syncModalUI();
}

function doInteract(){
  kernel.initAudio();
  /* 演出期間 E/Enter 只作跳過鍵，不同時觸發互動（避免進場跳過誤撤退等） */
  if(kernel.bossPolish&&kernel.bossPolish.isCinematic()){
    kernel.currentInteract=null;kernel.bossPolish.skipCinematic();return;
  }
  if(kernel.dlgNPC){kernel.currentInteract=null;kernel.advanceDialogue();return}
  if(kernel.panelOpen){kernel.currentInteract=null;kernel.closePanels();return}
  /* 按下時用 kernel.findInteract 重算：boss.js 會包裝它加入塔門/風箱/餘燼等
     互動點，提示（loop.js）用的也是包裝版；直接呼叫本模組 findInteract
     會漏掉那些點，造成提示有、按 E 沒反應。 */
  try{
    kernel.currentInteract=kernel.findInteract();
    if(kernel.currentInteract)kernel.currentInteract.fn();
  }catch(err){
    console.warn("[interact] doInteract failed, resetting modals",err);
    forceCloseAllModals();
    kernel.toast("互動","剛才的互動出了點問題，已重置，可以再試一次。",2.4);
  }
}

function useHeal(){
  if(kernel.player.heal<=0||kernel.player.hp<=0||kernel.player.hp>=kernel.player.maxHp)return;
  kernel.player.heal--;
  var amt=Math.min(kernel.player.maxHp-kernel.player.hp,5200);
  kernel.player.hp+=amt;kernel.sfx("heal");
  kernel.dmgNumber(kernel.player.pos.x,kernel.player.pos.y+2.2,kernel.player.pos.z,amt,false,true);
  kernel.burst(kernel.player.pos.x,kernel.player.pos.y+1.2,kernel.player.pos.z,34,0x8fe8a0,2.2,3.4);
  kernel.refreshHUD();
}

/** 先註冊函數（等同原單檔閉包的函數提升），main 組裝時最先呼叫。 */
export function register(context) {
  kernel = context;
  kernel.findInteract = findInteract;
  kernel.doInteract = doInteract;
  kernel.useHeal = useHeal;
  kernel.forceCloseAllModals = forceCloseAllModals;
}

/** 依原單檔順序執行本模組的頂層敘述。 */
export async function init(context) {
  kernel = context;


/* ============ interactions ============ */
kernel.currentInteract = null;
}
