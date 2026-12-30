/**
 * 第 55 層 鋼鐵要塞格朗札姆 — 精緻化（Jimmy 2026-12-27 核准全面優化）
 * 職責：引用公開庫共用資產升級廣場/大道/城牆（嚴禁複製 GLB，只用相對路徑引用）：
 *       winter-christmas-pack（雪松/幼松、花環燈柱、火盆、雪堆、攤位，CC BY-SA 4.0，
 *       作者 Km，見 README 署名）、floor-001 env_fountain 噴泉、castle_stone CC0 PBR
 *       城牆材質、shared/models 城門衛兵、自寫紅旗風吹 shader、噴泉水面 shader。
 * 模式（學 floor-001）：程序 fallback 先行（首幀就有形）、GLB 非同步升級取代；
 *       同款重複件 InstancedMesh 合批（1 draw call/款）、樹木 LOD1 遠景切換、
 *       距離隱藏；小道具不投陰影省 shadow pass。無新增 PointLight（火光用
 *       emissive + Points 光暈）。?nobeautify 可整組關閉（效能對照/除錯）。
 * NPC：城門衛兵 GLB 兩名守總部台階（46k 面/名、合批 1 call、70m 隱藏）；
 *       血盟盾衛單件 144k 面過重，本輪跳過（面數控制）；既有 NPC 套 anime-pilot
 *       方法的 toon 邊緣光（rim fresnel，onBeforeCompile 注入共用人物材質）。
 * SimReady：寫實工業風與本層不搭且需逐件減面管線，本輪跳過不硬塞（見 README）。
 * 依賴（kernel 共享）：MAT, THREE, applySky, player, scene, solid
 * 匯出（kernel 共享）：beautify055（驗收：ready/loaded/failed/drawCallsAdded）
 */
let kernel;
const WINTER = '../../../../shared/winter-christmas-pack/props/';
const SHARED_MODELS = '../../../../shared/models/';
const PBR = '../../../floor-001/textures/pbr/';

/* 每款一組：placements 同款合批；h=目標高度(m)；hide=距離隱藏(m)；lod=LOD1 檔 */
const SETS = [
  { key: 'youngPine', src: 'winter', file: 'f090_alpine_pine_young.glb',
    lod: 'f090_alpine_pine_young_lod1.glb', kind: 'pine', hide: 150, cast: true,
    at: [{ x: -15, z: -12.5, h: 9, ry: 0.4 }, { x: 15, z: -12.5, h: 9.6, ry: 2.1 }, /* fix29b 避雕像/台階 */
         { x: -15, z: 20.5, h: 8.4, ry: 1.2 }, { x: 15.5, z: 20, h: 9, ry: 3.4 }] },
  { key: 'wideCedar', src: 'winter', file: 'f090_alpine_pine_wide.glb',
    lod: 'f090_alpine_pine_wide_lod1.glb', kind: 'pine', hide: 160, cast: true,
    at: [{ x: -26, z: -16.5, h: 13, ry: 0.8 }, { x: 46.3, z: -31, h: 13.6, ry: 2.6 }] }, /* fix29 移出訓練場/公寓牆 */
  /* fix29 garland 燈柱移除，路燈統一 lampPost（art-polish 補位） */
  { key: 'brazier', src: 'winter', file: 'f090_brazier_stone.glb', kind: 'brazier',
    hide: 95, cast: false, flame: true,
    at: [{ x: -8.8, z: 1.5, h: 1.25, ry: 0.3 }, { x: 8.8, z: 1.5, h: 1.25, ry: 1.8 },
         { x: -8.8, z: -15.8, h: 1.25, ry: 2.4 }, { x: 8.8, z: -15.8, h: 1.25, ry: 0.9 }] },
  { key: 'snowbankA', src: 'winter', file: 'f090_snowbank_a.glb', kind: 'snow',
    hide: 115, cast: false,
    at: [{ x: -43.5, z: -33, h: 1.0, ry: 0.7 }, { x: 43.5, z: 33, h: 1.1, ry: 2.9 }, /* fix29 移出角塔 */
         { x: -20, z: -36.2, h: 0.9, ry: 0.1 }, { x: 20, z: 36.2, h: 0.95, ry: 3.2 }] },
  { key: 'snowbankB', src: 'winter', file: 'f090_snowbank_b.glb', kind: 'snow',
    hide: 115, cast: false,
    at: [{ x: 43.5, z: -33, h: 1.0, ry: 1.9 }, { x: -43.5, z: 33, h: 1.05, ry: 0.2 },
         { x: 20, z: -36.2, h: 0.9, ry: 2.7 }, { x: -20, z: 36.2, h: 0.95, ry: 1.4 }] },
  { key: 'stallRed', src: 'winter', file: 'f090_stall_red.glb', kind: 'stall',
    hide: 105, cast: true, solid: [3.1, 2.1],
    at: [{ x: -17.8, z: 7.8, h: 2.65, ry: 0.55 }] }, /* fix29b 鐵匠擴大，攤位北移出建築 */
  { key: 'stallWarm', src: 'winter', file: 'f090_stall_warm.glb', kind: 'stall',
    hide: 105, cast: true, solid: [3.1, 2.1],
    at: [{ x: -25.5, z: 6.8, h: 2.65, ry: 0.95 }] }, /* fix29b 離鐵匠新前牆/NPC 路徑 */
  { key: 'stallGreen', src: 'winter', file: 'f090_stall_green.glb', kind: 'stall',
    hide: 105, cast: true, solid: [3.1, 2.1],
    at: [{ x: 21.5, z: 15, h: 2.65, ry: -0.55 }] },
  { key: 'gateGuard', src: 'shared', file: 'npcs/npc_town_gate_guard.glb', kind: 'guard',
    hide: 70, cast: true, solid: [0.7, 0.7],
    at: [{ x: -3.4, z: -14.4, h: 1.8, ry: 0 }, { x: 3.4, z: -14.4, h: 1.8, ry: 0 }] }, /* fix29b 台階前移 */
];
const FOUNTAIN = { x: 0, z: -11, h: 4.6, hide: 110 };

/* ---- 程序 fallback（GLB 到達前先有形；材質全用既有 MAT，不新增貼圖） ---- */
function fallbackMesh(kind, h) {
  const T = kernel.THREE, g = new T.Group(), M = kernel.MAT;
  const add = (geo, mat, x, y, z, sx, sy, sz) => {
    const m = new T.Mesh(geo, mat); m.position.set(x, y, z);
    if (sx) m.scale.set(sx, sy, sz); m.castShadow = true; m.receiveShadow = true; g.add(m); return m;
  };
  if (kind === 'pine') {
    add(new T.CylinderGeometry(0.14, 0.24, h * 0.22, 7), M.trunk, 0, h * 0.11, 0);
    for (let i = 0; i < 4; i++) {
      const t = i / 3, r = h * (0.30 - t * 0.19);
      add(new T.ConeGeometry(r, h * 0.34, 10), M.pineSnow, 0, h * (0.30 + i * 0.19), 0);
      add(new T.ConeGeometry(r * 0.7, h * 0.16, 10), M.cream, 0, h * (0.38 + i * 0.19), 0);
    }
  } else if (kind === 'pillar') {
    add(new T.CylinderGeometry(0.09, 0.16, h, 8), M.darkSteel, 0, h / 2, 0);
    add(new T.SphereGeometry(0.30, 12, 9), M.lampGlow, 0, h * 0.94, 0);
    add(new T.TorusGeometry(0.34, 0.09, 6, 14), M.pine, 0, h * 0.72, 0).rotation.x = Math.PI / 2;
  } else if (kind === 'brazier') {
    add(new T.CylinderGeometry(0.55, 0.30, h, 10), M.stone, 0, h / 2, 0);
    /* fix29 火焰由 flame-fx 統一註冊，不再黃錐 */
  } else if (kind === 'snow') {
    add(new T.SphereGeometry(1, 12, 8), M.snow, 0, 0, 0, h * 1.7, h * 0.75, h * 1.2);
  } else if (kind === 'stall') {
    add(new T.BoxGeometry(2.9, 1.15, 1.9), M.wood, 0, 0.58, 0);
    add(new T.ConeGeometry(2.15, 0.95, 4), M.red, 0, h - 0.48, 0).rotation.y = Math.PI / 4;
    [[-1.35, -0.85], [1.35, -0.85], [-1.35, 0.85], [1.35, 0.85]].forEach(p =>
      add(new T.CylinderGeometry(0.06, 0.06, h - 0.7, 6), M.darkWood, p[0], (h - 0.7) / 2, p[1]));
  } else if (kind === 'guard') {
    add(new T.CapsuleGeometry(0.30, h * 0.52, 4, 10), M.steel, 0, h * 0.52, 0);
    add(new T.SphereGeometry(0.17, 12, 9), M.cream, 0, h * 0.93, 0);
    add(new T.BoxGeometry(0.55, 0.8, 0.08), M.red, -0.42, h * 0.5, 0.18);
  } else if (kind === 'fountain') {
    add(new T.CylinderGeometry(2.45, 2.65, 0.85, 18), M.stone, 0, 0.43, 0);
    add(new T.CylinderGeometry(0.32, 0.55, 2.2, 10), M.stone, 0, 1.6, 0);
    add(new T.CylinderGeometry(1.25, 0.7, 0.4, 14), M.stone, 0, 2.85, 0);
    add(new T.CylinderGeometry(0.16, 0.3, 1.1, 8), M.stone, 0, 3.55, 0);
    add(new T.SphereGeometry(0.34, 12, 9), M.trim, 0, 4.3, 0);
  }
  return g;
}

/* GLB 第一件 mesh 的幾何烘焙正規化（高=1、置中、落地 y=0）供 InstancedMesh 合批 */
function normalizedGeo(gltf) {
  const T = kernel.THREE; let mesh = null;
  gltf.scene.updateMatrixWorld(true);
  gltf.scene.traverse(n => { if (!mesh && n.isMesh) mesh = n; });
  if (!mesh) return null;
  const geo = mesh.geometry.clone().applyMatrix4(mesh.matrixWorld);
  geo.computeBoundingBox();
  const bb = geo.boundingBox, size = new T.Vector3(), ctr = new T.Vector3();
  bb.getSize(size); bb.getCenter(ctr);
  if (size.y <= 0) return null;
  const s = 1 / size.y;
  geo.applyMatrix4(new T.Matrix4().makeTranslation(-ctr.x, -bb.min.y, -ctr.z));
  geo.applyMatrix4(new T.Matrix4().makeScale(s, s, s));
  const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
  mats.forEach(m => { if (m && m.map) { m.map.colorSpace = T.SRGBColorSpace; m.map.anisotropy = 4; }
    if (m) m.envMapIntensity = 1.05; });
  return { geo, mat: mesh.material };
}

function instanced(set, norm) {
  const T = kernel.THREE;
  const im = new T.InstancedMesh(norm.geo, norm.mat, set.at.length);
  const m4 = new T.Matrix4(), q = new T.Quaternion(), e = new T.Euler(),
    v = new T.Vector3(), sc = new T.Vector3();
  set.at.forEach((p, i) => {
    e.set(0, p.ry || 0, 0); q.setFromEuler(e);
    m4.compose(v.set(p.x, 0, p.z), q, sc.set(p.h, p.h, p.h));
    im.setMatrixAt(i, m4);
  });
  im.instanceMatrix.needsUpdate = true;
  im.castShadow = !!set.cast; im.receiveShadow = true;
  im.name = 'beautify055:' + set.key;
  kernel.scene.add(im);
  return im;
}

/* ---- 自寫紅旗風吹 shader（合併 4 面垂旗 = 1 draw call） ---- */
function buildWindBanners() {
  const T = kernel.THREE;
  const spots = [ // [x, 頂 y, z, ry, 寬, 高]
    [-5.4, 6.1, 15.8, 0, 1.5, 3.2], [5.4, 6.1, 15.8, 0, 1.5, 3.2],
    [-10.6, 12.6, -20.5, 0, 1.7, 3.8], [10.6, 12.6, -20.5, 0, 1.7, 3.8]]; /* fix29 離柱/牆面>波幅，防紅旗穿石牆 */
  const geos = [];
  spots.forEach((s, i) => {
    const g = new T.PlaneGeometry(s[4], s[5], 10, 14);
    g.translate(0, -s[5] / 2, 0); // 頂邊為懸掛軸
    const n = g.attributes.position.count, ph = new Float32Array(n).fill(i * 1.7);
    g.setAttribute('aPhase', new T.BufferAttribute(ph, 1));
    g.applyMatrix4(new T.Matrix4().makeRotationY(s[3]));
    g.applyMatrix4(new T.Matrix4().makeTranslation(s[0], s[1], s[2]));
    geos.push(g.toNonIndexed ? g : g);
  });
  const merged = T.BufferGeometryUtils.mergeGeometries(
    geos.map(g => g.index ? g.toNonIndexed() : g), false);
  const mat = new T.ShaderMaterial({
    side: T.DoubleSide,
    uniforms: { uTime: { value: 0 } },
    vertexShader: `
      attribute float aPhase; uniform float uTime;
      varying vec2 vUv; varying float vShade;
      void main(){
        vUv = uv;
        vec3 p = position;
        float hang = 1.0 - uv.y;               // 越靠下擺幅越大
        float w1 = sin(uTime*2.6 + aPhase + uv.y*5.2 + uv.x*2.0);
        float w2 = sin(uTime*4.3 + aPhase*2.0 + uv.y*9.0);
        p.z += (w1*0.16 + w2*0.05) * hang;
        p.x += sin(uTime*1.9 + aPhase + uv.y*3.0) * 0.07 * hang;
        vShade = 0.82 + 0.18 * cos(uTime*2.6 + aPhase + uv.y*5.2 + uv.x*2.0);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
      }`,
    fragmentShader: `
      varying vec2 vUv; varying float vShade;
      void main(){
        vec3 red = vec3(0.62, 0.07, 0.09);
        vec3 col = red;
        // 血盟白十字（程序繪製，不用貼圖）
        float cross = step(abs(vUv.x-0.5), 0.09) * step(0.30, vUv.y) * step(vUv.y, 0.86)
                    + step(abs(vUv.y-0.66), 0.055) * step(0.24, vUv.x) * step(vUv.x, 0.76);
        col = mix(col, vec3(0.93, 0.90, 0.84), clamp(cross, 0.0, 1.0));
        float edge = smoothstep(0.0, 0.035, vUv.x) * smoothstep(1.0, 0.965, vUv.x)
                   * smoothstep(0.0, 0.02, vUv.y);
        col *= vShade * (0.75 + 0.25 * edge);
        gl_FragColor = vec4(col, 1.0);
      }`,
  });
  const mesh = new T.Mesh(merged, mat);
  mesh.name = 'beautify055:wind-banners'; mesh.frustumCulled = false;
  kernel.scene.add(mesh);
  return mat;
}

/* ---- 噴泉水面 shader（fresnel + 漣漪，1 draw call）+ 水幕（1 call） ---- */
function buildFountainWater() {
  const T = kernel.THREE;
  const uni = { uTime: { value: 0 } };
  const waterMat = new T.ShaderMaterial({
    transparent: true, depthWrite: false, uniforms: uni,
    vertexShader: `varying vec2 vUv; varying vec3 vWp;
      void main(){ vUv = uv; vec4 wp = modelMatrix * vec4(position,1.0); vWp = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp; }`,
    fragmentShader: `uniform float uTime; varying vec2 vUv; varying vec3 vWp;
      void main(){
        vec2 c = vUv - 0.5; float r = length(c) * 2.0;
        float ripple = sin(r*26.0 - uTime*3.2) * 0.5 + sin(r*47.0 - uTime*5.1) * 0.3;
        vec3 viewDir = normalize(cameraPosition - vWp);
        float fres = pow(1.0 - max(viewDir.y, 0.0), 2.0);
        vec3 deep = vec3(0.10, 0.28, 0.42), sky = vec3(0.72, 0.84, 0.95);
        vec3 col = mix(deep, sky, clamp(fres + ripple*0.08, 0.0, 1.0));
        col += smoothstep(0.75, 1.0, ripple) * 0.25;      // 水花高光
        float alpha = smoothstep(1.0, 0.92, r) * 0.88;
        gl_FragColor = vec4(col, alpha);
      }`,
  });
  const disc = new T.Mesh(new T.CircleGeometry(2.25, 28), waterMat);
  disc.rotation.x = -Math.PI / 2;
  disc.position.set(FOUNTAIN.x, 0.82, FOUNTAIN.z);
  disc.name = 'beautify055:fountain-water';
  kernel.scene.add(disc);
  const sheetMat = new T.ShaderMaterial({
    transparent: true, depthWrite: false, side: T.DoubleSide, uniforms: uni,
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
    fragmentShader: `uniform float uTime; varying vec2 vUv;
      void main(){
        float streak = sin(vUv.x*90.0 + sin(vUv.y*7.0 - uTime*6.0)*2.0)*0.5+0.5;
        float fall = fract(vUv.y*1.6 + uTime*0.85);
        float a = (0.10 + streak*0.16) * smoothstep(0.0,0.25,fall) * smoothstep(1.0,0.55,fall)
                * smoothstep(0.0,0.18,vUv.y);
        gl_FragColor = vec4(vec3(0.78,0.89,0.97), a);
      }`,
  });
  const sheet = new T.Mesh(
    new T.CylinderGeometry(1.05, 1.55, 1.9, 20, 1, true), sheetMat);
  sheet.position.set(FOUNTAIN.x, 1.85, FOUNTAIN.z);
  sheet.name = 'beautify055:fountain-sheet';
  kernel.scene.add(sheet);
  return { uni, meshes: [disc, sheet] };
}

/* ---- castle_stone CC0 PBR 升級城牆石材（非同步換 map，失敗保留程序紋理） ---- */
function upgradeStonePbr(state) {
  const T = kernel.THREE, loader = new T.TextureLoader();
  const load = f => new Promise((res, rej) =>
    loader.load(new URL(PBR + f, import.meta.url).href, res, undefined, rej));
  Promise.all([load('castle_stone_diff.webp'), load('castle_stone_nor.webp'),
               load('castle_stone_rough.webp')]).then(([diff, nor, rough]) => {
    [diff, nor, rough].forEach(t => {
      t.wrapS = t.wrapT = T.RepeatWrapping; t.anisotropy = 8; });
    diff.colorSpace = T.SRGBColorSpace;
    [kernel.MAT.stone, kernel.MAT.stoneTile].forEach(m => {
      if (!m) return;
      m.map = diff; m.normalMap = nor; m.roughnessMap = rough;
      m.normalScale = new T.Vector2(0.7, 0.7);
      m.color = new T.Color(0xc9d9ea); m.roughness = 1.0; m.needsUpdate = true;
    });
    state.pbrStone = true;
    console.info('[beautify055] castle_stone CC0 PBR 已套用城牆石材');
  }).catch(e => console.info('[beautify055] castle_stone 載入失敗，保留程序石紋', e));
}

/* ---- anime-pilot 方法：toon 邊緣光注入共用人物材質（不增 draw call） ---- */
function applyToonRim() {
  const seen = new Set();
  kernel.scene.traverse(o => {
    if (!o.isMesh) return;
    const mats = Array.isArray(o.material) ? o.material : [o.material];
    mats.forEach(m => {
      if (!m || seen.has(m) || !m.vertexColors || m.userData._beautifyRim) return;
      seen.add(m); m.userData._beautifyRim = true;
      const prev = m.onBeforeCompile;
      m.onBeforeCompile = (shader, renderer) => {
        if (prev) prev(shader, renderer);
        shader.vertexShader = shader.vertexShader
          .replace('#include <common>', '#include <common>\nvarying vec3 vRimN;')
          .replace('#include <beginnormal_vertex>',
            '#include <beginnormal_vertex>\nvRimN = normalize(normalMatrix * objectNormal);');
        shader.fragmentShader = shader.fragmentShader
          .replace('#include <common>', '#include <common>\nvarying vec3 vRimN;')
          .replace('#include <opaque_fragment>',
            `float rimF = pow(1.0 - abs(normalize(vRimN).z), 3.0);
             outgoingLight += vec3(0.55, 0.68, 0.85) * rimF * 0.16;
             #include <opaque_fragment>`);
      };
      m.needsUpdate = true;
    });
  });
  return seen.size;
}

export function register(context) {
  kernel = context;
  kernel.beautify055 = { ready: false, loaded: [], failed: [], pbrStone: false };
}

export async function init(context) {
  kernel = context;
  const state = kernel.beautify055;
  if (new URLSearchParams(location.search).has('nobeautify')) { state.ready = true; return; }
  if (!kernel.scene || !kernel.THREE) { state.ready = true; return; }
  const T = kernel.THREE;

  /* 1) 程序 fallback 先行 + 碰撞先掛（GLB 失敗也不穿模/不擋路） */
  const fallbacks = new Map();
  SETS.forEach(set => {
    const grp = new T.Group(); grp.name = 'beautify055:fallback:' + set.key;
    set.at.forEach(p => {
      const f = fallbackMesh(set.kind, p.h);
      f.position.set(p.x, 0, p.z); f.rotation.y = p.ry || 0; grp.add(f);
      if (set.solid && kernel.solid)
        kernel.solid(p.x, p.z, set.solid[0], set.solid[1], 0, p.h, p.ry || 0);
      if (set.kind === 'pine' && kernel.solid) kernel.solid(p.x, p.z, 0.9, 0.9, 0, 3);
      if (set.kind === 'pillar' && kernel.solid) kernel.solid(p.x, p.z, 0.55, 0.55, 0, 3.8);
      if (set.kind === 'brazier' && kernel.solid) kernel.solid(p.x, p.z, 1.0, 1.0, 0, 1.3);
    });
    kernel.scene.add(grp); fallbacks.set(set.key, grp);
  });
  const fountainFallback = fallbackMesh('fountain', FOUNTAIN.h);
  fountainFallback.position.set(FOUNTAIN.x, 0, FOUNTAIN.z);
  fountainFallback.name = 'beautify055:fallback:fountain';
  kernel.scene.add(fountainFallback);
  if (kernel.solid) kernel.solid(FOUNTAIN.x, FOUNTAIN.z, 4.7, 4.7, 0, 1.0);

  /* 2) 立即生效的 shader 件 + PBR + toon rim */
  const bannerMat = buildWindBanners();
  const water = buildFountainWater();
  upgradeStonePbr(state);
  state.toonRimMaterials = applyToonRim();

  /* fix29 火盆火焰改 flame-fx shader+餘燼（原黃錐+光暈方塊感） */
  const brazierSet = SETS.find(s => s.key === 'brazier');
  if (kernel.registerFlame) brazierSet.at.forEach(p => kernel.registerFlame(p.x, 1.28, p.z, 0.95));

  /* 3) GLB 非同步升級（逐款延遲，避免首幀同時解壓） */
  const live = []; // {set, lod0, lod1, cx, cz}
  let winterLoader = null, smartLoader = null;
  const jobs = SETS.map((set, i) => new Promise(resolve => {
    setTimeout(async () => {
      try {
        let loader;
        if (set.src === 'shared') {
          if (!smartLoader) {
            const mod = await import('../../../../shared/models/rig-loader.js')
              .catch(() => import('../../../floor-001/glb-rig-loader.js'));
            smartLoader = mod.getSmartGltfLoader();
          }
          loader = smartLoader;
        } else {
          if (!winterLoader) {
            const mod = await import('three/addons/loaders/GLTFLoader.js');
            winterLoader = new mod.GLTFLoader();
          }
          loader = winterLoader;
        }
        const base = set.src === 'shared' ? SHARED_MODELS : WINTER;
        const loadOne = file => new Promise((res, rej) =>
          loader.load(new URL(base + file, import.meta.url).href, res, undefined, rej));
        const gltf = await loadOne(set.file);
        const norm = normalizedGeo(gltf);
        if (!norm) throw new Error('no mesh');
        const lod0 = instanced(set, norm);
        let lod1 = null;
        if (set.lod) {
          try {
            const norm1 = normalizedGeo(await loadOne(set.lod));
            if (norm1) { lod1 = instanced(set, norm1); lod1.visible = false;
              lod1.name = 'beautify055:' + set.key + ':lod1'; }
          } catch (_e) { /* LOD1 失敗只用 LOD0 + 距離隱藏 */ }
        }
        const fb = fallbacks.get(set.key);
        if (fb) { kernel.scene.remove(fb); fallbacks.delete(set.key); }
        const cx = set.at.reduce((a, p) => a + p.x, 0) / set.at.length;
        const cz = set.at.reduce((a, p) => a + p.z, 0) / set.at.length;
        live.push({ set, lod0, lod1, cx, cz });
        state.loaded.push(set.key);
        console.info('[beautify055] GLB 已升級', set.key, set.file);
      } catch (e) {
        state.failed.push(set.key);
        console.info('[beautify055] GLB 載入失敗，保留程序 fallback', set.key, e);
      }
      resolve();
    }, 500 + i * 450);
  }));

  /* 噴泉 env GLB（floor-001 共用載入器，marble preset 校準） */
  const fountainJob = new Promise(resolve => {
    setTimeout(async () => {
      try {
        const mod = await import('../../../floor-001/env-model-loader.js');
        const r = await mod.loadEnvGlb('env_fountain.glb',
          { targetHeight: FOUNTAIN.h, sinkY: 0.03, preset: 'marble' });
        if (!r || !r.group) throw new Error('env loader null');
        r.group.position.set(FOUNTAIN.x, 0, FOUNTAIN.z);
        r.group.name = 'beautify055:fountain';
        kernel.scene.add(r.group);
        kernel.scene.remove(fountainFallback);
        live.push({ set: { key: 'fountain', hide: FOUNTAIN.hide, at: [FOUNTAIN] },
          lod0: r.group, lod1: null, cx: FOUNTAIN.x, cz: FOUNTAIN.z });
        state.loaded.push('fountain');
        console.info('[beautify055] GLB 已升級 fountain env_fountain.glb');
      } catch (e) {
        state.failed.push('fountain');
        console.info('[beautify055] 噴泉 GLB 失敗，保留程序噴泉', e);
      }
      resolve();
    }, 900);
  });

  /* 4) 每幀克制更新：shader 時間、火焰、距離隱藏/LOD（掛 applySky 鏈） */
  const fm4 = new T.Matrix4(), fq = new T.Quaternion(), fe = new T.Euler(),
    fv = new T.Vector3(), fs = new T.Vector3();
  let lastCull = 0;
  function tick() {
    const t = performance.now() / 1000;
    bannerMat.uniforms.uTime.value = t;
    water.uni.uTime.value = t;
    if (t - lastCull < 0.25) return;
    lastCull = t;
    const px = kernel.player && kernel.player.pos ? kernel.player.pos.x : 0;
    const pz = kernel.player && kernel.player.pos ? kernel.player.pos.z : 0;
    live.forEach(L => {
      const d = Math.hypot(L.cx - px, L.cz - pz);
      const vis = d < L.set.hide;
      if (L.lod1) { // 整組 LOD 切換（同款集中在廣場一帶，85m 切 LOD1）
        L.lod0.visible = vis && d < 85;
        L.lod1.visible = vis && d >= 85;
      } else L.lod0.visible = vis;
    });
    const fd = Math.hypot(FOUNTAIN.x - px, FOUNTAIN.z - pz);
    water.meshes.forEach(m => { m.visible = fd < FOUNTAIN.hide; });
  }
  tick();
  const prevApplySky = kernel.applySky;
  if (prevApplySky) kernel.applySky = function () { prevApplySky(); tick(); };

  Promise.all([...jobs, fountainJob]).then(() => {
    state.ready = true;
    state.drawCallsAdded = live.length + 3; // 合批件 + 旗1 + 水2（火焰併入 flame-fx 全層合批）
    console.info('[beautify055] 精緻化完成 loaded=', state.loaded.join(','),
      'failed=', state.failed.join(',') || '無');
  });
}
