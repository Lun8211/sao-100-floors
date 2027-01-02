/**
 * 第 47 層 回憶之丘與繁花之城 — 晝夜
 * 職責：天色與夜間螢火蟲氛圍
 * 來源：原單檔 index.html 第 5183–5199 行（逐字保留，只改模組邊界）
 * 依賴（kernel 共享）：$, MAT, Snd, V3, anim, cloudMesh, hemi, lerp, renderer, scene, skyUni, sstep, sun, toast
 * 匯出（kernel 共享）：applyDayNight, nightLights, nightT, nightTarget, toggleNight
 */

let kernel;
let DAY, DUSK, NIGHT;


function toggleNight(){
  kernel.nightTarget=kernel.nightTarget?0:1;
  kernel.toast(kernel.nightTarget?"夜幕降臨——螢火蟲醒來了":"晨光回到花田","",2100);
  kernel.Snd.ui();
}

function applyDayNight(){
  // 天空/光照/霧/時鐘由共用天空系統接管（sky-system.js + sky-preset.js），
  // 本函數只保留本層夜間氛圍物件（窗光、路燈、螢火蟲、花粉）。
  if(kernel.SkySystem)kernel.SkySystem.frame();
  const n=kernel.sstep(.35,.85,kernel.nightT);
  kernel.MAT.win.emissiveIntensity=n*1.25; if(kernel.MAT.winShell)kernel.MAT.winShell.emissiveIntensity=n*1.25;
  kernel.MAT.lamp.emissiveIntensity=kernel.lampOverride===0?0.02:(.12+n*2.4); /* 路燈開關 */
  kernel.MAT.stain.emissiveIntensity=.34+n*.9; if(kernel.MAT.stainShell)kernel.MAT.stainShell.emissiveIntensity=.34+n*.9;
  if(kernel.anim.rose)kernel.anim.rose.material.emissiveIntensity=.4+n*1.1;
  if(kernel.anim.fireflies)kernel.anim.fireflies.pts.material.opacity=n*.95;
  if(kernel.anim.pollen)kernel.anim.pollen.pts.material.opacity=(1-n)*.75;
  for(const L of kernel.nightLights)L.intensity=kernel.lampOverride===0?0:n*14;
}

/** 先註冊函數（等同原單檔閉包的函數提升），main 組裝時最先呼叫。 */
export function register(context) {
  kernel = context;
  kernel.toggleNight = toggleNight;
  kernel.applyDayNight = applyDayNight;
}

/** 依原單檔順序執行本模組的頂層敘述。 */
export async function init(context) {
  kernel = context;


/* ---------- 晝夜 ---------- */
kernel.nightT = 0;
kernel.nightTarget = 0;

DAY = {top:new kernel.THREE.Color(0x2e86de),mid:new kernel.THREE.Color(0x8ec3e8),bot:new kernel.THREE.Color(0xf2ddc0),
  fog:new kernel.THREE.Color(0xd8ecff),sun:new kernel.THREE.Color(0xfff0d4),sunI:2.9,hemiI:.55,exp:1.10,
  sunDir:new kernel.V3(.55,.62,.35).normalize(),env:.5};

DUSK = {top:new kernel.THREE.Color(0x3a4a7d),mid:new kernel.THREE.Color(0xd97a6a),bot:new kernel.THREE.Color(0xf2b06a),
  fog:new kernel.THREE.Color(0xe0b49a),sun:new kernel.THREE.Color(0xffb070),sunI:2.1,hemiI:.4,exp:1.08,
  sunDir:new kernel.V3(-.78,.16,.3).normalize(),env:.34};

NIGHT = {top:new kernel.THREE.Color(0x0a1428),mid:new kernel.THREE.Color(0x1c2c4c),bot:new kernel.THREE.Color(0x3a3a5c),
  fog:new kernel.THREE.Color(0x141e30),sun:new kernel.THREE.Color(0xa8c4e8),sunI:.55,hemiI:.15,exp:.98,
  sunDir:new kernel.V3(-.48,.58,-.42).normalize(),env:.16};

kernel.nightLights = [];
}
