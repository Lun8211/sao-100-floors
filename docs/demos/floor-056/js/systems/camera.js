/**
 * 第 56 層 帕尼村與巨樹古道 — 相機
 * 職責：跟隨相機、碰撞拉近、震動
 * 來源：原單檔 index.html 第 6715–6717 行（逐字保留，只改模組邊界）
 * 依賴（kernel 共享）：P, V3, camera, cameraClearPoint, clamp, damp, dialogue, easeIO, groundH, reduced, rr
 * 匯出（kernel 共享）：camBlend, camFrom, camLook, lookFrom, updateCamera
 */

let kernel;


function updateCamera(dt,time){
  if(!kernel.P.started){
    const t=time*.055;
    kernel.camera.position.set(
      6+Math.sin(t)*5-Math.min(5,time*.18),
      6.2+Math.sin(time*.11)*1.0,
      15.5+Math.cos(t*.8)*3.2);
    kernel.camLook.set(-27+Math.sin(time*.07)*5,5.4+Math.sin(time*.09)*.8,-4);
    kernel.camera.lookAt(kernel.camLook);
    return;
  }
  /* Boss 演出接管相機（進場運鏡/擊殺慢動作，見 boss-cinematic.js） */
  if(kernel.bossCineUpdate&&kernel.bossCineUpdate(dt,time))return;
  /* 望遠鏡接管（systems/telescope.js）：目鏡眼位+FOV 拉近環視 */
  if(kernel.telescopeCamera&&kernel.telescopeCamera(dt,time))return;
  kernel.P.camDist=kernel.damp(kernel.P.camDist,kernel.P.camDistT,6,dt);
  /* Gemini：對話雙人三分鏡——鏡頭移到 NPC→玩家軸線側前方 35°，
     同框兩人（注視點偏向 NPC）；對話結束自動回到跟隨鏡頭，不改移動/朝向狀態 */
  if(kernel.dialogue&&kernel.dialogue.npc&&kernel.camBlend>=1){
    const n=kernel.dialogue.npc;
    const ax=kernel.P.pos.x-n.pos.x,az=kernel.P.pos.z-n.pos.z;
    const sep=Math.hypot(ax,az)||1,ux=ax/sep,uz=az/sep;
    const ang=35*Math.PI/180,ca=Math.cos(ang),sa=Math.sin(ang);
    const dx=ux*ca+uz*sa,dz=-ux*sa+uz*ca; // 軸線方向繞 Y 轉 35°
    const dist=kernel.clamp(3.4+sep*.55,3.6,5.4);
    const midX=(kernel.P.pos.x+n.pos.x)/2,midZ=(kernel.P.pos.z+n.pos.z)/2;
    const midY=(kernel.P.pos.y+n.pos.y)/2;
    const look=new kernel.V3(
      kernel.P.pos.x+(n.pos.x-kernel.P.pos.x)*.62,midY+1.28,
      kernel.P.pos.z+(n.pos.z-kernel.P.pos.z)*.62);
    let want=new kernel.V3(midX+dx*dist,midY+1.62,midZ+dz*dist);
    if(typeof kernel.cameraClearPoint==="function")want=kernel.cameraClearPoint(look,want);
    want.y=Math.max(want.y,kernel.groundH(want.x,want.z)+.55);
    kernel.camera.position.x=kernel.damp(kernel.camera.position.x,want.x,5,dt);
    kernel.camera.position.y=kernel.damp(kernel.camera.position.y,want.y,5,dt);
    kernel.camera.position.z=kernel.damp(kernel.camera.position.z,want.z,5,dt);
    kernel.camLook.x=kernel.damp(kernel.camLook.x,look.x,6,dt);
    kernel.camLook.y=kernel.damp(kernel.camLook.y,look.y,6,dt);
    kernel.camLook.z=kernel.damp(kernel.camLook.z,look.z,6,dt);
    kernel.P.shake*=Math.exp(-7*dt);
    kernel.camera.lookAt(kernel.camLook);
    return;
  }
  const target=kernel.P.pos.clone().add(new kernel.V3(0,1.60,0));
  /* Gemini 二包室內過肩鏡頭：offsetX +0.42m（右肩）、dist 1.9m、fov 62°；
     牆面/門框由 interiors 淡出（shellFade），故 clear-point 忽略 house/door，
     相機不被拉到貼背；家具/壁爐仍擋鏡頭防穿家具。 */
  const inside=typeof kernel.buildingAt==="function"&&kernel.buildingAt(kernel.P.pos.x,kernel.P.pos.z);
  const IC=kernel.INDOOR_CAM;
  const effPitch=inside?kernel.clamp(kernel.P.camPitch,-.18,.38):kernel.P.camPitch;
  const effDist=inside?IC.dist:kernel.P.camDist;
  const cp=Math.cos(effPitch),sp=Math.sin(effPitch);
  const right=new kernel.V3(Math.cos(kernel.P.camTheta),0,-Math.sin(kernel.P.camTheta));
  if(inside)target.addScaledVector(right,IC.offsetX*.55); // 注視點右移，主角落畫面左側
  let want=target.clone().add(new kernel.V3(
    Math.sin(kernel.P.camTheta)*cp,sp+.12,Math.cos(kernel.P.camTheta)*cp).multiplyScalar(effDist));
  if(inside)want.addScaledVector(right,IC.offsetX*.45);
  if(kernel.camBlend>=1&&typeof kernel.cameraClearPoint==="function")
    want=kernel.cameraClearPoint(target,want,inside?IC.ignoreKinds:null);
  want.y=Math.max(want.y,kernel.groundH(want.x,want.z)+.55);
  if(kernel.camBlend<1&&kernel.camFrom){
    kernel.camBlend=Math.min(1,kernel.camBlend+dt/1.5);
    const e=kernel.easeIO(kernel.camBlend);
    kernel.camera.position.copy(kernel.camFrom).lerp(want,e);
    kernel.camLook.copy(kernel.lookFrom).lerp(target,e);
  }else{
    kernel.camera.position.x=kernel.damp(kernel.camera.position.x,want.x,14,dt);
    kernel.camera.position.y=kernel.damp(kernel.camera.position.y,want.y,10,dt);
    kernel.camera.position.z=kernel.damp(kernel.camera.position.z,want.z,14,dt);
    kernel.camLook.copy(target);
  }
  if(kernel.P.shake>.003&&!kernel.reduced){ /* Boss/受擊自製shake保留，命中shake由feel接手 */
    kernel.camLook.x+=kernel.rr(-1,1)*kernel.P.shake*.22;kernel.camLook.y+=kernel.rr(-1,1)*kernel.P.shake*.18;
    kernel.camera.position.y+=kernel.rr(-1,1)*kernel.P.shake*.1;
  }
  kernel.P.shake*=Math.exp(-7*dt);
  if(kernel.skillVfx){const v=kernel.skillVfx.view;
    kernel.camera.position.x+=v.x;kernel.camera.position.y+=v.y;kernel.camera.position.z+=v.z;}
  kernel.camera.lookAt(kernel.camLook);
  if(kernel.skillVfx&&kernel.skillVfx.view.roll)kernel.camera.rotateZ(kernel.skillVfx.view.roll);
  const inNow=typeof kernel.buildingAt==="function"&&kernel.buildingAt(kernel.P.pos.x,kernel.P.pos.z);
  const wantFov=(inNow?kernel.INDOOR_CAM.fov
    :(kernel.P.fov||54)+kernel.P.sprintW*10+kernel.P.atkW*2.5+(kernel.reduced?0:kernel.P.dashW*6.5))
    -(kernel.skillVfx?kernel.skillVfx.view.fov:0); /* feel FOV收縮 */
  if(Math.abs(kernel.camera.fov-wantFov)>.05){
    kernel.camera.fov=kernel.damp(kernel.camera.fov,wantFov,5,dt);kernel.camera.updateProjectionMatrix();
  }
}

/** 先註冊函數（等同原單檔閉包的函數提升），main 組裝時最先呼叫。 */
export function register(context) {
  kernel = context;
  kernel.updateCamera = updateCamera;
}

/** 依原單檔順序執行本模組的頂層敘述。 */
export async function init(context) {
  kernel = context;

/* ══════════ camera ══════════ */
kernel.camBlend = 0;
kernel.camFrom = null;
kernel.lookFrom = null;

kernel.camLook = new kernel.V3(-24,5,-2);
kernel.INDOOR_CAM = {offsetX:.42, dist:3.6, fov:66, /* 2026-12-29b 室內擴大後鏡頭拉遠，寬敞感才看得出來（原 2.6m/60°） */
  /* 室內牆/屋頂會淡出透視，相機不被家具/壁爐/箱桶拉到貼背俯視
     （原只忽略 house/door，家具擋鏡頭使 clear=.2、主角佔滿畫面） */
  ignoreKinds:new Set(["house","houserock","door","furniture","fireplace",
    "crate","barrel","sack","grainbin","plant","rail","stairside"])};
}
