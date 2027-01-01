/**
 * 第 55 層 鋼鐵要塞格朗札姆 — 玩家本體
 * 職責：玩家狀態、劍光軌跡、傷害數字
 * 來源：原單檔 index.html 第 3915–3957 行（逐字保留，只改模組邊界）
 * 依賴（kernel 共享）：SKIN, V3, _pv, camera, clamp, makeCharacter, makeSword, rr, scene
 * 匯出（kernel 共享）：dmgNumber, pc, player, playerSword, trail, updateDmgNumbers
 */

import { interiorAt, sameInterior } from "../systems/expansion-logic.js";

let kernel;
let dmgPool, dmgIdx;


function dmgNumber(x,y,z,val,crit,heal){
  var d=dmgPool[dmgIdx++%dmgPool.length];
  d.x=x+kernel.rr(-.4,.4);d.y=y;d.z=z;d.t=1.05;d.vy=1.6;
  d.el.textContent=(heal?"+":"")+Math.round(val).toLocaleString("en-US");
  d.el.style.color=heal?"#7de88a":crit?"#ffd24d":"#f2f7fa";
  d.el.style.fontSize=crit?"24px":"17px";
  d.el.style.display="block";
}

function updateDmgNumbers(dt){
  dmgPool.forEach(function(d){
    if(d.t<=0)return;
    d.t-=dt;d.y+=d.vy*dt;d.vy*=1-2.2*dt;
    if(d.t<=0){d.el.style.display="none";return}
    /* fix29 傷害數字隔建築不穿透 */
    if(kernel.player&&kernel.xInteriors){
      var pIn=interiorAt(kernel.xInteriors,kernel.player.pos.x,kernel.player.pos.z,kernel.player.pos.y);
      var dIn=interiorAt(kernel.xInteriors,d.x,d.z,Math.max(0,d.y-2.2));
      if(!sameInterior(pIn,dIn)){d.el.style.display="none";return;}
    }
    kernel._pv.set(d.x,d.y,d.z).project(kernel.camera);
    if(kernel._pv.z>1){d.el.style.display="none";return}
    d.el.style.display="block";
    d.el.style.left=((kernel._pv.x*0.5+0.5)*window.innerWidth)+"px";
    d.el.style.top=((-kernel._pv.y*0.5+0.5)*window.innerHeight)+"px";
    d.el.style.opacity=String(kernel.clamp(d.t*2.4,0,1));
  });
}

/** 先註冊函數（等同原單檔閉包的函數提升），main 組裝時最先呼叫。 */
export function register(context) {
  kernel = context;
  kernel.dmgNumber = dmgNumber;
  kernel.updateDmgNumbers = updateDmgNumbers;
}

/** 依原單檔順序執行本模組的頂層敘述。 */
export async function init(context) {
  kernel = context;


/* ============ player ============ */
kernel.player = {
  pos:new kernel.V3(6.5,0,19.5),vel:new kernel.V3(),yaw:Math.PI+0.32,hp:14200,maxHp:14200,
  speedNow:0,sprinting:false,grounded:true,atkT:0,atkDur:0.42,combo:0,comboWin:0,
  hitDone:false,hurtCd:0,stamina:100,heal:3,ingot:0,col:0 /* Cardinal 定價：起始 0（遷移見 trade.js） */,repK:0,repD:0,deadT:0,stepAcc:0
};

kernel.pc = kernel.makeCharacter({coat:0x2e3d4e,trim:0xc8a04e,armor:0xa8b8c6,hair:0x232833,skin:kernel.SKIN[3],
  cape:0x22303e,scarf:0x9c1f1a,pants:0x232a33,scale:1.02,style:"hero",eyes:0x24486e,seed:11});

kernel.scene.add(kernel.pc.g);

kernel.playerSword = kernel.makeSword(0xd6e2ec,0xc8a04e,1.12);

kernel.playerSword.position.set(0,0.02,0.03);
kernel.playerSword.rotation.x=2.35;

kernel.pc.armR.userData.hand.add(kernel.playerSword);

/* sword arc trail */
kernel.trail = (function(){
  var geo=new kernel.THREE.RingGeometry(0.7,2.15,26,1,0,1.9);
  var m=new kernel.THREE.Mesh(geo,new kernel.THREE.ShaderMaterial({transparent:true,depthWrite:false,
    side:kernel.THREE.DoubleSide,blending:kernel.THREE.AdditiveBlending,
    uniforms:{uA:{value:0},uCol:{value:new kernel.THREE.Color(0x7fc8f0)}},
    vertexShader:"varying vec2 vUv;varying vec3 vP;void main(){vUv=uv;vP=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}",
    fragmentShader:"varying vec3 vP;uniform float uA;uniform vec3 uCol;"+
    "void main(){float r=length(vP.xy);float a=atan(vP.y,vP.x)/1.9;"+
    "float edge=smoothstep(0.7,1.5,r)*(1.0-smoothstep(1.95,2.15,r));"+
    "gl_FragColor=vec4(mix(uCol,vec3(1.0),smoothstep(1.6,2.1,r)),edge*pow(a,1.6)*uA);}"}));
  m.visible=false;kernel.scene.add(m);return m;
})();


/* damage numbers */
dmgPool = [];

for(var di=0;di<24;di++){
  var dd=document.createElement("div");
  dd.style.cssText="position:fixed;z-index:7;pointer-events:none;font-weight:900;letter-spacing:.04em;"+
    "transform:translate(-50%,-50%);text-shadow:0 1px 3px #000,0 0 10px rgba(0,0,0,.5);display:none;font-variant-numeric:tabular-nums";
  document.body.appendChild(dd);dmgPool.push({el:dd,t:0,x:0,y:0,z:0,vy:0});
}

dmgIdx = 0;
}
