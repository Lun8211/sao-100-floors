/**
 * 第 55 層 鋼鐵要塞格朗札姆 — 名牌與泡泡
 * 職責：浮動名牌與對話泡泡
 * 來源：原單檔 index.html 第 3015–3040 行（逐字保留，只改模組邊界）
 * 依賴（kernel 共享）：V3, camera, clamp
 * 匯出（kernel 共享）：_pv, makeLabel, placeLabel, say
 */

import { interiorAt, labelVisible } from "../systems/expansion-logic.js";

let kernel;



/* ============ floating labels & speech bubbles ============ */
function makeLabel(name,sub,enemy){
  var d=document.createElement("div");d.className="lbl"+(enemy?" enemy":"");
  d.innerHTML='<div class="mark"></div><div class="nm">'+name+(sub?"<small>"+sub+"</small>":"")+
    '</div>'+(enemy?'<div class="mbar"><div class="mfill"></div></div>':"")+'<div class="cur"></div>';
  document.body.appendChild(d);
  var b=document.createElement("div");b.className="bubble";document.body.appendChild(b);
  return {el:d,bubble:b,mark:d.querySelector(".mark"),fill:d.querySelector(".mfill"),
    bar:d.querySelector(".mbar"),bubbleT:0};
}

function placeLabel(L,x,y,z,maxDist){
  /* 室內名牌過濾：玩家在室內只顯示同室內同樓層帶的 NPC，
     牆外怪/NPC 名牌不穿透；玩家在室外亦不看穿牆內名牌。 */
  if(kernel.player&&kernel.xInteriors){
    var pIn=interiorAt(kernel.xInteriors,kernel.player.pos.x,kernel.player.pos.z,kernel.player.pos.y);
    kernel.insideBuilding=pIn||null;
    var tIn=interiorAt(kernel.xInteriors,x,z,Math.max(0,y-2.1));
    if(!labelVisible(pIn,tIn,kernel.player.pos.y,Math.max(0,y-2.1))){
      L.el.style.display="none";L.bubble.style.display="none";return false;}
    /* fix29 名牌視線：隔高牆（>2.2m 碰撞）不顯示，外部內容不穿建築 */
    var px=kernel.player.pos.x,pz=kernel.player.pos.z,py=kernel.player.pos.y;
    if(Math.hypot(x-px,z-pz)>2.2&&kernel.colliders){
      if(!placeLabel.tall||placeLabel.tallN!==kernel.colliders.length){
        placeLabel.tall=kernel.colliders.filter(function(c){return c.y1-c.y0>2.2;});
        placeLabel.tallN=kernel.colliders.length;}
      var blocked=false;
      for(var si=1;si<10&&!blocked;si++){
        var tt=si/10,sx2=px+(x-px)*tt,sz2=pz+(z-pz)*tt,sy2=py+1.6+((y-0.4)-(py+1.6))*tt;
        for(var ci=0;ci<placeLabel.tall.length;ci++){var c=placeLabel.tall[ci];
          if(c.off)continue;
          if(sx2>c.x1&&sx2<c.x2&&sz2>c.z1&&sz2<c.z2&&sy2>c.y0&&sy2<c.y1){blocked=true;break;}}
      }
      if(blocked){L.el.style.display="none";L.bubble.style.display="none";return false;}
    }
  }
  kernel._pv.set(x,y,z);
  var d=kernel._pv.distanceTo(kernel.camera.position);
  kernel._pv.project(kernel.camera);
  if(kernel._pv.z>1||kernel._pv.z<-1||d>(maxDist||42)||Math.abs(kernel._pv.x)>1.08||Math.abs(kernel._pv.y)>1.08){
    L.el.style.display="none";L.bubble.style.display="none";return false;}
  var sx=(kernel._pv.x*0.5+0.5)*window.innerWidth, sy=(-kernel._pv.y*0.5+0.5)*window.innerHeight;
  L.el.style.display="block";L.el.style.left=sx+"px";L.el.style.top=sy+"px";
  L.el.style.opacity=d>30?String(kernel.clamp(1-(d-30)/12,0,1)):"1";
  if(L.bubbleT>0){
    L.bubble.style.display="block";
    L.bubble.style.left=sx+"px";L.bubble.style.top=(sy-L.el.offsetHeight-8)+"px";
  }else L.bubble.style.display="none";
  return true;
}

function say(L,text,secs){L.bubble.textContent=text;L.bubbleT=secs||3.2}

/** 先註冊函數（等同原單檔閉包的函數提升），main 組裝時最先呼叫。 */
export function register(context) {
  kernel = context;
  kernel.makeLabel = makeLabel;
  kernel.placeLabel = placeLabel;
  kernel.say = say;
}

/** 依原單檔順序執行本模組的頂層敘述。 */
export async function init(context) {
  kernel = context;

kernel._pv = new kernel.V3();
}
