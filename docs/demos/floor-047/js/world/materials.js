/**
 * 第 47 層 回憶之丘與繁花之城 — 材質庫
 * 職責：全場共用材質定義
 * 來源：原單檔 index.html 第 557–578 行（逐字保留，只改模組邊界）
 * 依賴（kernel 共享）：awningCanvas, barkC, beamC, brickC, canopyC, cobbleC, doorC, plasterC, roofC, stainC, stoneC, tex, windowC, woodC
 * 匯出（kernel 共享）：MAT
 */

let kernel;


/* ---------- 材質 ---------- */
function std(o){return new kernel.THREE.MeshStandardMaterial(Object.assign({vertexColors:true,roughness:.85,metalness:0},o))}

/** 先註冊函數（等同原單檔閉包的函數提升），main 組裝時最先呼叫。 */
export function register(context) {
  kernel = context;
}

/** 依原單檔順序執行本模組的頂層敘述。 */
export async function init(context) {
  kernel = context;

kernel.MAT = {
  plaster:std({map:kernel.tex(kernel.plasterC),roughness:.85}), // 白牆 roughness 0.85（Gemini 二包）
  wood:std({map:kernel.tex(kernel.woodC),roughness:.82}),
  beam:std({map:kernel.tex(kernel.beamC),roughness:.86}),
  roof:std({map:kernel.tex(kernel.roofC),roughness:.78}),
  stone:std({map:kernel.tex(kernel.stoneC),roughness:.9}),
  cobble:std({map:kernel.tex(kernel.cobbleC),roughness:.88,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2}), // 道路防 z-fight（2026-12-27）
  brick:std({map:kernel.tex(kernel.brickC),roughness:.9,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2}),
  bark:std({map:kernel.tex(kernel.barkC),roughness:.95}),
  canopy:std({map:kernel.tex(kernel.canopyC),roughness:.88}), // Gemini：樹冠/籬球 roughness .88
  solid:std({roughness:.72}),
  cloth:std({roughness:.85,metalness:0,side:kernel.THREE.DoubleSide}), // 布 0.85/0
  metal:std({roughness:.24,metalness:.86}), // 鋼甲 0.24/0.86
  gold:std({roughness:.22,metalness:.90}), // 黃銅 0.22/0.90
  win:new kernel.THREE.MeshStandardMaterial({map:kernel.tex(kernel.windowC,false),emissiveMap:kernel.tex(kernel.windowC,false),emissive:0xffb45e,emissiveIntensity:0,roughness:.4,vertexColors:true}),
  stain:new kernel.THREE.MeshStandardMaterial({map:kernel.tex(kernel.stainC,false),emissiveMap:kernel.tex(kernel.stainC,false),emissive:0xffffff,emissiveIntensity:.34,roughness:.35,vertexColors:true,side:kernel.THREE.DoubleSide}),
  door:std({map:kernel.tex(kernel.doorC,false),roughness:.8}),
  wainscot:std({map:kernel.tex(kernel.woodC),roughness:.78}), // 旅館腰板 #5A3D2B rough .78
  carpetInn:std({roughness:.92}), // 旅館地毯 #7E5E82 rough .92
  chapelRed:std({roughness:.88}), // 教堂 #A8324A
  chapelGold:std({roughness:.32,metalness:.75}), // 教堂 #D4AF5A
  chapelBlue:std({roughness:.4,emissive:0x8fcbe8,emissiveIntensity:.25}), // 教堂 #BCE6FF
  lamp:new kernel.THREE.MeshStandardMaterial({vertexColors:true,roughness:.4,emissive:0xffc06a,emissiveIntensity:.12}),
  crystal:new kernel.THREE.MeshPhysicalMaterial({vertexColors:true,roughness:.12,metalness:.10,transparent:true,opacity:.86,emissive:0x2e7fc4,emissiveIntensity:.35}), // 寶石 0.12/0.10 emissive 0.35
};

["#c44f5e","#2e7d7b","#e0a13c","#7a5fa8","#4f7fc4","#d97a3c"].forEach((c,i)=>{
  kernel.MAT["awn"+i]=new kernel.THREE.MeshStandardMaterial({map:kernel.tex(kernel.awningCanvas(c)),vertexColors:true,roughness:.94,side:kernel.THREE.DoubleSide})});

/* ---------- 建築外殼透視（2026-12-29 實玩修復 5） ----------
 * 牆/屋頂/天花/半木構架/窗改用 *Shell 材質變體（同貼圖參數、獨立批次）。
 * 玩家在室內時，shader 只對「所在建築」footprint 內、且位於相機與玩家之間
 * 的牆面，或高於玩家頭頂 2.3m 的屋頂/樓板/上層牆做 screen-door 淡出
 * （discard 抖動，無透明排序問題）；非所在建築完全不受影響。
 * uniforms 由 expansion.updateExpansion 每幀寫入 kernel.shellUniforms。 */
kernel.shellUniforms = {
  uShellAmt: { value: 0 },                       // 0=不透視 1=全透視（平滑過渡）
  uShellCenter: { value: new kernel.THREE.Vector2(0, 0) },
  uShellAxis: { value: new kernel.THREE.Vector2(1, 0) }, // cos(ry), sin(ry)
  uShellHalf: { value: new kernel.THREE.Vector2(0, 0) }, // w/2+0.9, d/2+0.9（涵蓋屋簷）
  uShellPlayer: { value: new kernel.THREE.Vector3(0, 0, 0) },
  uShellCam: { value: new kernel.THREE.Vector3(0, 0, 0) },
};
function shellify(mat) {
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, kernel.shellUniforms);
    sh.vertexShader = sh.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vShellW;")
      .replace("#include <worldpos_vertex>",
        "#include <worldpos_vertex>\nvShellW = (modelMatrix * vec4(transformed, 1.0)).xyz;");
    sh.fragmentShader = sh.fragmentShader
      .replace("#include <common>", `#include <common>
        varying vec3 vShellW;
        uniform float uShellAmt; uniform vec2 uShellCenter; uniform vec2 uShellAxis;
        uniform vec2 uShellHalf; uniform vec3 uShellPlayer; uniform vec3 uShellCam;`)
      .replace("#include <clipping_planes_fragment>", `#include <clipping_planes_fragment>
        if (uShellAmt > 0.01) {
          vec2 rel = vShellW.xz - uShellCenter;
          vec2 loc = vec2(rel.x * uShellAxis.x - rel.y * uShellAxis.y,
                          rel.x * uShellAxis.y + rel.y * uShellAxis.x);
          if (abs(loc.x) < uShellHalf.x && abs(loc.y) < uShellHalf.y) {
            vec2 toCam = uShellCam.xz - uShellPlayer.xz;
            vec2 toFrag = vShellW.xz - uShellPlayer.xz;
            float camSide = dot(toFrag, toCam) / max(0.001, dot(toCam, toCam));
            bool overhead = vShellW.y > uShellPlayer.y + 2.3;
            bool between = camSide > 0.08 && camSide < 1.35 &&
              vShellW.y < uShellPlayer.y + 3.4;
            if (overhead || between) {
              float h = fract(sin(dot(floor(gl_FragCoord.xy), vec2(12.9898, 78.233))) * 43758.5453);
              if (h < uShellAmt * 0.88) discard;
            }
          }
        }`);
  };
  return mat;
}
kernel.MAT.plasterShell = shellify(std({map:kernel.tex(kernel.plasterC),roughness:.85}));
kernel.MAT.roofShell = shellify(std({map:kernel.tex(kernel.roofC),roughness:.78}));
kernel.MAT.beamShell = shellify(std({map:kernel.tex(kernel.beamC),roughness:.86}));
kernel.MAT.woodShell = shellify(std({map:kernel.tex(kernel.woodC),roughness:.82}));
kernel.MAT.stoneShell = shellify(std({map:kernel.tex(kernel.stoneC),roughness:.9}));
kernel.MAT.winShell = shellify(new kernel.THREE.MeshStandardMaterial({map:kernel.tex(kernel.windowC,false),emissiveMap:kernel.tex(kernel.windowC,false),emissive:0xffb45e,emissiveIntensity:0,roughness:.4,vertexColors:true}));
kernel.MAT.stainShell = shellify(new kernel.THREE.MeshStandardMaterial({map:kernel.tex(kernel.stainC,false),emissiveMap:kernel.tex(kernel.stainC,false),emissive:0xffffff,emissiveIntensity:.34,roughness:.35,vertexColors:true,side:kernel.THREE.DoubleSide}));
// 夜間窗光同步：winShell 跟 win 一起亮（daynight 只改 MAT.win 時補上）
kernel.shellWinMats = [kernel.MAT.win, kernel.MAT.winShell];
}
