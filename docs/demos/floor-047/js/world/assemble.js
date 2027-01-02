/**
 * 第 47 層 回憶之丘與繁花之城 — 世界建置
 * 職責：分步建置流程與載入進度
 * 來源：原單檔 index.html 第 5755–5756 行（逐字保留，只改模組邊界）
 * 依賴（kernel 共享）：$, _mark, applyDayNight, buildFX, buildFlowers, buildMarker, buildMonsters, buildNPCs, buildPlayer, buildShrine, buildTown, buildTrees, camera, drawMapBase, flushBatches, groundH, loop, makeParticles, nightLights, player, scene, updateHUD
 * 匯出（kernel 共享）：（無）
 */

let kernel;


/** 先註冊函數（等同原單檔閉包的函數提升），main 組裝時最先呼叫。 */
export function register(context) {
  kernel = context;
}

/** 依原單檔順序執行本模組的頂層敘述。 */
export async function init(context) {
  kernel = context;


/* ---------- 建置 ---------- */
kernel._mark("preinit");

(async function init(){
  const msg=kernel.$("loadmsg");
  const step=async(t,fn)=>{msg.textContent=t;const _a=performance.now();await new Promise(r=>setTimeout(r,16));const _t=performance.now();fn();};
  await step("正在蓋花街與教堂…",kernel.buildTown);
  await step("正在佈置室內、寶箱與許願池…",kernel.buildExpansion);
  await step("正在鋪回憶之丘的白石…",kernel.buildShrine);
  await step("正在種櫻花與巨大花…",kernel.buildTrees);
  await step("正在灑花海…",()=>{window.__flowers=kernel.buildFlowers()});
  await step("正在搭攀花棚架…",kernel.buildArtPolish); // 批次合併，須在 flushBatches 前
  await step("正在上漆與光影…",()=>{
    kernel.flushBatches();
    for(let i=0;i<4;i++){const L=new kernel.THREE.PointLight(0xffc06a,0,17,1.9);kernel.scene.add(L);kernel.nightLights.push(L)}
  });
  await step("正在放蝴蝶與花瓣…",kernel.makeParticles);
  await step("居民們出門了…",()=>{kernel.buildNPCs();kernel.buildMonsters();kernel.buildPlayer();kernel.weaponShop?.applyVisual();kernel.trade?.applyArmorVisual?.();kernel.buildFX();kernel.buildMarker();kernel.drawMapBase()});
  kernel.player.y=kernel.groundH(kernel.player.pos.x,kernel.player.pos.z);
  kernel.camera.position.set(6,4.5,40);
  kernel.updateHUD();kernel.applyDayNight();
  kernel.$("loading").classList.add("gone");
  kernel._mark("all");
  if(!location.search.includes("noloop"))kernel.loop();
})();
}
