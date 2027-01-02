/**
 * 第 55 層 鋼鐵要塞格朗札姆 — 晝夜
 * 職責：天色與夜間氛圍
 * 來源：原單檔 index.html 第 4386–4427 行（逐字保留，只改模組邊界）
 * 依賴（kernel 共享）：$, MAT, V3, hemi, initAudio, lerp, nightLights, renderer, rim, scene, sfx, skyUni, smooth, startGame, started, sun, toast
 * 匯出（kernel 共享）：applySky, nightT, nightTarget, toggleNight
 */

let kernel;
let PAL;


function toggleNight(){
  kernel.nightTarget=kernel.nightTarget?0:1;
  kernel.$("btnNight").textContent=kernel.nightTarget?"迎接黎明":"夜幕降臨";
  if(kernel.nightTarget)kernel.toast("夜幕降臨","西山方向傳來低吼——白龍 X'rphan 是夜行性的。",3.6);
  else kernel.toast("黎明","晴雪藍天下冷光耀眼，商隊開始套車。",3);
  kernel.sfx("chime");
}

function applySky(){
  // 天空/光照/霧/時鐘由共用天空系統接管（sky-system.js + sky-preset.js），
  // 本函數只保留本層夜間燈光與發光材質。
  if(kernel.SkySystem)kernel.SkySystem.frame();
  var k=kernel.smooth(kernel.nightT);
  var lampMul=(kernel.lampBuffActive55&&kernel.lampBuffActive55())?1.4:1; /* 要塞燈油 +40% */
  kernel.nightLights.forEach(function(l){l.intensity=k*52*lampMul});
  kernel.MAT.lampGlow.emissiveIntensity=(1.3+k*1.8)*lampMul;
  kernel.MAT.glass.emissiveIntensity=0.08;              /* #2A3B4C 玻璃夜間不自亮 */
  if(kernel.MAT.winLit)kernel.MAT.winLit.emissiveIntensity=k*0.65; /* #FFBA66 × .65（約 60% 窗） */
}

/** 先註冊函數（等同原單檔閉包的函數提升），main 組裝時最先呼叫。 */
export function register(context) {
  kernel = context;
  kernel.toggleNight = toggleNight;
  kernel.applySky = applySky;
}

/** 依原單檔順序執行本模組的頂層敘述。 */
export async function init(context) {
  kernel = context;


/* ============ day / night ============ */
kernel.nightT = 0;
kernel.nightTarget = 0;

kernel.$("btnNight").addEventListener("click",function(){kernel.initAudio();if(!kernel.started)kernel.startGame();kernel.toggleNight()});

PAL = {
  day:{top:new kernel.THREE.Color(0x1f6bc1),mid:new kernel.THREE.Color(0x63a8e8),bot:new kernel.THREE.Color(0xdff2ff),
    fog:new kernel.THREE.Color(0xc7d9e8),sun:new kernel.THREE.Color(0xfff0d8),sunI:1.8,hemiI:0.9,rimI:0.7,exp:1.12,
    sunPos:new kernel.V3(66,42,34),fogN:55,fogF:230},
  night:{top:new kernel.THREE.Color(0x0a1424),mid:new kernel.THREE.Color(0x16263c),bot:new kernel.THREE.Color(0x2a3444),
    fog:new kernel.THREE.Color(0x16202e),sun:new kernel.THREE.Color(0x9fc0e8),sunI:0.85,hemiI:0.3,rimI:0.5,exp:1.05,
    sunPos:new kernel.V3(-58,66,-42),fogN:52,fogF:280}
};


/* compass */
(function(){
  var inner=kernel.$("compassInner"),marks=[["北",0],["東北",45],["東",90],["東南",135],["南",180],["西南",225],["西",270],["西北",315]];
  var html="";
  for(var rep=-1;rep<=1;rep++)marks.forEach(function(m){
    html+='<i style="left:'+((m[1]+rep*360)*1.6)+'px;'+(m[0].length===1?"font-weight:800;color:#fff":"color:#9db4c4;font-size:9.5px")+'">'+m[0]+"</i>";
  });
  inner.innerHTML=html;
})();
}
