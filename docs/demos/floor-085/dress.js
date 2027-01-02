// 第四階段美術：環境套件（models/env/env*.glb＋共用圖集）、地表貼圖混合、樹木 LOD、近景草花、城鎮道具、湖水、石窟頂蓋、天空與遠山。
// 套件由 scripts/build_floor_085_env.py 產生、scripts/pack_floor_085_env.py 打包；圖集只下載一次，依材質名稱套上。
import * as T from '../floor-041/three.module.min.js';
import { glb } from './glb.js';
import { image, need } from './files.js';
import { NODES, LAKE, RIDGE, ROUTE, WATER_LEVEL, heightAt, signedDist, routeDist, dirtShown, PASSAGE, northPathDist, MAZE_TREES, nearestNode, rng, caveDist, walkable, inDisc } from './data.js';
import { SPOTS } from './quest.js';
import { blobField } from './kit.js';
import { surfaceAt } from './nature.js';
import { addShell, addSolid, terrainAt } from './ground.js';
import { Collider } from './collide.js';
import { thinProp } from './sight.js';
import { cloneMaterial, patchMaterial } from '../../shared/anime/patch-material.js';
import { createWaterMaterial } from '../../shared/water/water-material.js';

const node = (id) => NODES.find((n) => n.id === id);
const yawTo = (fx, fy) => Math.atan2(fx, -fy);
const smooth = (a, b, v) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };

// ── 載入 ──
export const ENV_FILES = 8; // 一個模型、七張貼圖
/** one：每好一個檔案呼叫一次 */
export async function loadEnv(lowSpec, one = () => {}) {
  const dir = './models/env/';
  const tex = (f, srgb = true, wrap = false) => need(dir + f, image).then((img) => {
    const t = new T.Texture(img); t.needsUpdate = true; one();
    if (srgb) t.colorSpace = T.SRGBColorSpace;
    if (wrap) { t.wrapS = t.wrapT = T.RepeatWrapping; t.anisotropy = lowSpec ? 2 : 8; }
    t.flipY = false; if (wrap) t.flipY = true;
    return t;
  });
  const [gltf, atlas, cards, ...grounds] = await Promise.all([
    glb.loadAsync(dir + (lowSpec ? 'env_low.glb' : 'env.glb')).then((g) => { one(); return g; }),
    tex(lowSpec ? 'env_512.jpg' : 'env_1024.jpg'), tex(lowSpec ? 'cards_512.png' : 'cards_1024.png'),
    ...['grass', 'dirt', 'flagstone', 'sand', 'rockface'].map((g) => tex(`ground_${g}.jpg`, true, true)),
  ]);
  const ground = Object.fromEntries(['grass', 'dirt', 'flagstone', 'sand', 'rockface'].map((g, i) => [g, grounds[i]]));
  const noFlip = (m) => { m.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\n#ifdef DOUBLE_SIDED\nnormal *= faceDirection;\n#endif'); }; return m; };
  const mats = {
    main: new T.MeshLambertMaterial({ map: atlas }),
    card: noFlip(new T.MeshLambertMaterial({ map: cards, alphaTest: 0.5, side: T.DoubleSide })),
    cardglow: noFlip(new T.MeshLambertMaterial({ map: cards, alphaTest: 0.5, side: T.DoubleSide, emissiveMap: cards, emissive: '#bfefff', emissiveIntensity: 0.6 })),
    cloth: new T.MeshLambertMaterial({ map: atlas, side: T.DoubleSide }),
    glow: new T.MeshBasicMaterial({ map: atlas, color: '#fff2c8' }),
  };
  // 每個資產：依材質分組合併成單一幾何（套件節點皆無變換）
  const assets = {};
  for (const root of gltf.scene.children) {
    const parts = {}, cols = [], points = {}; let crown = null;
    root.updateMatrixWorld(true);
    root.traverse((o) => {
      if (o.name.startsWith('P_')) { const p = new T.Vector3(); o.getWorldPosition(p); (points[o.name.replace(/_\d+$/, '')] ||= []).push(p); }
      if (!o.isMesh) return;
      const g = o.geometry.clone().applyMatrix4(o.matrixWorld);
      if (o.name.startsWith('COL_')) { g.computeBoundingBox(); cols.push(g.boundingBox.clone()); return; }
      const k = /cardglow/.test(o.material.name) ? 'cardglow' : (o.material.name.match(/env85_(\w+?)(\.|$)/) || [])[1] || 'main';
      (parts[k] ||= []).push(g); if (/^TreeTwist_Crown/.test(o.name)) crown = g;
    });
    assets[root.name] = { parts: Object.fromEntries(Object.entries(parts).map(([k, gs]) => [k, mergeGeos(gs)])), cols, points };
    if (crown) { const at = parts.main.indexOf(crown), before = parts.main.slice(0, at).reduce((n, g) => n + g.attributes.position.count, 0), main = assets[root.name].parts.main, to = new Float32Array(main.attributes.position.count * 3); to.set(toCores(crown), before * 3); main.setAttribute('toCore', new T.BufferAttribute(to, 3)); }
  }
  return { assets, mats, ground, cards, atlas };
}

/** 樹冠的內芯是幾團互不相連的實心塊：每個頂點到自己那一團中心的向量 */
export function toCores(geo) {
  const P = geo.attributes.position, ix = geo.index, of = Array.from({ length: P.count }, (_, i) => i), top = (i) => { while (of[i] !== i) i = of[i] = of[of[i]]; return i; };
  const same = new Map(); for (let i = 0; i < P.count; i++) { const k = [P.getX(i), P.getY(i), P.getZ(i)].map((v) => v.toFixed(3)).join(); if (same.has(k)) of[top(i)] = top(same.get(k)); else same.set(k, i); }
  for (let t = 0; t < ix.count; t += 3) for (const k of [1, 2]) of[top(ix.getX(t + k))] = top(ix.getX(t));
  const box = new Map(), v = new T.Vector3(), out = new Float32Array(P.count * 3);
  for (let i = 0; i < P.count; i++) { const k = top(i); if (!box.has(k)) box.set(k, new T.Box3()); box.get(k).expandByPoint(v.fromBufferAttribute(P, i)); }
  for (let i = 0; i < P.count; i++) box.get(top(i)).getCenter(v).sub(new T.Vector3().fromBufferAttribute(P, i)).toArray(out, i * 3);
  return out;
}

// 目標卡 street P0：攤位前、整備鋪與旅店門口不長草片
// 目標卡 bounty R4：魔物出生點一圈短草（world.js 依菇菇位置填入）
export const GRASS_HOLES = [];
export const TREE_FERNS = []; // 目標卡 maze R7：迷樹樹腳補蕨叢（草卡系統依區塊生成）
const STREET_CLEAR = [[-19.5, 24.5, 3.2], [-20.5, 5.5, 3.2], [-25.5, 14, 4], [26.5, 18, 4]];

export function mergeGeos(gs, extra) {
  let n = 0, ni = 0;
  for (const g of gs) { n += g.attributes.position.count; ni += g.index ? g.index.count : g.attributes.position.count; }
  const p = new Float32Array(n * 3), nr = new Float32Array(n * 3), uv = new Float32Array(n * 2), idx = new Uint32Array(ni);
  const ex = extra ? new Float32Array(n) : null;
  let o = 0, oi = 0;
  gs.forEach((g, k) => {
    const c = g.attributes.position.count;
    p.set(g.attributes.position.array, o * 3);
    if (g.attributes.normal) nr.set(g.attributes.normal.array, o * 3);
    if (g.attributes.uv) uv.set(g.attributes.uv.array, o * 2);
    if (ex) ex.fill(extra[k], o, o + c);
    if (g.index) for (let i = 0; i < g.index.count; i++) idx[oi + i] = g.index.array[i] + o;
    else for (let i = 0; i < c; i++) idx[oi + i] = i + o;
    oi += g.index ? g.index.count : c; o += c;
  });
  const out = new T.BufferGeometry();
  out.setAttribute('position', new T.BufferAttribute(p, 3));
  out.setAttribute('normal', new T.BufferAttribute(nr, 3));
  out.setAttribute('uv', new T.BufferAttribute(uv, 2));
  if (ex) out.setAttribute('by', new T.BufferAttribute(ex, 1));
  out.setIndex(new T.BufferAttribute(idx, 1));
  out.computeBoundingSphere();
  return out;
}

// ── 地表：五種貼圖依頂點權重混合（splat：泥、石板、沙、岩；其餘為草），以世界座標取樣，岩面三向投影 ──
export function terrainMaterial(ground) {
  const m = new T.MeshLambertMaterial({ vertexColors: true });
  m.onBeforeCompile = (sh) => {
    for (const k of ['grass', 'dirt', 'flagstone', 'sand', 'rockface']) sh.uniforms[`t_${k}`] = { value: ground[k] };
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec4 splat;\nvarying vec4 vSplat;\nvarying vec3 vW;\nvarying vec3 vWN;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvSplat = splat;\nvW = (modelMatrix * vec4(transformed, 1.0)).xyz;\nvWN = normalize(mat3(modelMatrix) * normal);');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
{ vec2 q2 = vW.xz; float cv = 1.0 - smoothstep(45.0, 65.0, distance(q2, vec2(-110.0, -1350.0)));
  totalEmissiveRadiance += vec3(0.012, 0.016, 0.032) * cv * (1.0 - smoothstep(0.6, 0.85, normalize(vWN).y)); } // R30：陰面岩壁冷色補光，不再死黑`)
      .replace('#include <common>', `#include <common>
uniform sampler2D t_grass, t_dirt, t_flagstone, t_sand, t_rockface;
varying vec4 vSplat; varying vec3 vW; varying vec3 vWN; float vWet = 0.0;`)
      .replace('#include <map_fragment>', `
vec2 q = vW.xz;
float big = texture2D(t_grass, q / 61.0).g;
vec3 cg = mix(texture2D(t_grass, q / 7.0).rgb, texture2D(t_grass, q / 23.0 + 0.37).rgb, 0.35) * (0.78 + 0.36 * big) * vec3(0.92, 0.88, 0.7);
vec3 cd = texture2D(t_dirt, q / 6.0).rgb;
vec3 cf = texture2D(t_flagstone, q / 2.6).rgb;
vec3 cs = texture2D(t_sand, q / 8.0).rgb;
vec3 an = abs(normalize(vWN)); an = an / (an.x + an.y + an.z);
vec3 cr = texture2D(t_rockface, vW.zy / 5.5).rgb * an.x + texture2D(t_rockface, q / 5.5).rgb * an.y + texture2D(t_rockface, vW.xy / 5.5).rgb * an.z;
float strata = smoothstep(0.35, 0.8, sin(vW.y * 0.85 + sin(vW.x * 0.045 + vW.z * 0.03) * 2.2));
cr *= mix(vec3(0.82, 0.84, 0.86), vec3(0.74, 0.6, 0.53), strata * 0.6); // 目標卡 grotto P0：紅色岩帶降飽和
cr = mix(cr, vec3(0.36, 0.5, 0.26), smoothstep(0.72, 0.9, an.y * 3.0 - 1.4) * 0.55 * (1.0 - 0.85 * smoothstep(1180.0, 1230.0, -vW.z))); // 石窟內崖腳不鋪亮綠苔
// 目標卡 street/bounty P0：土路邊緣以雜訊打散硬邊，邊帶混細砂礫，路心保持清楚
vec4 sp = vSplat;
{ float st = (1.0 - smoothstep(0.8, 0.95, normalize(vWN).y)) * (1.0 - smoothstep(34.0, 48.0, distance(q, vec2(-108.0, -1355.0)))); // 機關房牆面：地磚紋在陡面拉成魚鱗，留一半，其餘改岩面，收成冷灰、降對比
  sp.w += sp.y * st * 0.5; sp.y *= 1.0 - st * 0.5; cr = mix(cr, mix(vec3(dot(cr, vec3(0.3, 0.59, 0.11))), vec3(0.4), 0.45) * vec3(0.92, 0.97, 1.06), st * 0.85); }
float edge = sp.x * (1.0 - sp.x) * 4.0;
float en = texture2D(t_grass, q / 3.1 + 0.23).g + 0.5 * texture2D(t_grass, q / 1.3 + 0.71).r - 0.75;
sp.x = clamp(sp.x + en * edge * 0.85, 0.0, 1.0);
cd = mix(cd, cs * vec3(0.86, 0.82, 0.76), edge * 0.45 * smoothstep(0.0, 0.3, en + 0.15));
float wg = max(0.0, 1.0 - sp.x - sp.y - sp.z - sp.w);
diffuseColor.rgb *= cg * wg + cd * sp.x + cf * sp.y + cs * sp.z + cr * sp.w;
// 豐饒林道：樹冠篩落的光斑（世界座標 cookie）
float bkt = 1.0 - smoothstep(120.0, 200.0, distance(q, vec2(-450.0, -490.0)));
float ck = sin(q.x * 0.23 + sin(q.y * 0.11) * 2.3) * sin(q.y * 0.21 + sin(q.x * 0.13) * 2.1) + 0.35 * sin(q.x * 0.61 + q.y * 0.47);
diffuseColor.rgb *= mix(1.0, mix(0.52, 1.25, smoothstep(0.1, 0.5, ck)), bkt);
// 目標卡 street/maze R6：樹冠斑駁光影 cookie（城鎮街道避開廣場中心；迷樹林地較強）
{ float stz = (1.0 - smoothstep(110.0, 140.0, length(q))) * smoothstep(24.5, 27.0, length(q));
  float mzz = 1.0 - smoothstep(90.0, 140.0, distance(q, vec2(-240.0, -740.0)));
  float ck3 = sin(q.x * 0.27 + sin(q.y * 0.15) * 2.2) * sin(q.y * 0.25 + sin(q.x * 0.17) * 2.0) + 0.4 * sin(q.x * 0.71 + q.y * 0.53);
  float lit = smoothstep(0.0, 0.4, ck3);
  diffuseColor.rgb *= mix(vec3(1.0), mix(vec3(0.62, 0.66, 0.74), vec3(1.14, 1.06, 0.9), lit), min(1.0, stz * 1.3 + mzz));
  // R14 maze：疊一層細斑（目標卡樹影較碎），加深暗部
  float ck4 = ck3 + 0.55 * sin(q.x * 1.3 + q.y * 0.9) * sin(q.y * 1.1 - q.x * 0.7);
  diffuseColor.rgb *= mix(vec3(1.0), mix(vec3(0.62, 0.66, 0.76), vec3(1.12, 1.06, 0.94), smoothstep(-0.05, 0.3, ck4)), mzz); }
// R29 分區打光：迷樹大塊冷樹影＋路面暖光斑；機關房／石窟牆面冷暗、地面中央亮
{ float mz = 1.0 - smoothstep(70.0, 120.0, distance(q, vec2(-240.0, -740.0)));
  float bigS = sin(q.x * 0.09 + sin(q.y * 0.05) * 2.0) * sin(q.y * 0.08 + sin(q.x * 0.06) * 1.7);
  float sh = smoothstep(-0.1, 0.35, bigS);
  diffuseColor.rgb *= mix(vec3(1.0), mix(vec3(0.6, 0.68, 0.82), vec3(1.0), sh), mz);
  diffuseColor.rgb *= mix(vec3(1.0), vec3(1.12, 1.02, 0.84), mz * sp.x * sh);
  vec2 dc = q * 0.55; vec2 di = floor(dc); vec2 dh = fract(sin(vec2(dot(di, vec2(127.1, 311.7)), dot(di, vec2(269.5, 183.3)))) * 43758.5); float dp = (1.0 - smoothstep(0.12, 0.3, length(fract(dc) - 0.5 - (dh - 0.5) * 0.4) / (0.6 + 0.5 * dh.x))) * step(0.15, dh.y); // R31：圓形光斑（格點抖動）
  diffuseColor.rgb *= mix(vec3(1.0), mix(vec3(0.88, 0.92, 0.98), vec3(1.45, 1.3, 1.0), dp), mz * (0.35 + 0.65 * sp.x)); // R30：細碎暖光斑，路面最強
  float cave = 1.0 - smoothstep(45.0, 65.0, distance(q, vec2(-110.0, -1350.0))); // R30：石窟內段岩壁保留原色岩帶，只壓機關房
  float wall = 1.0 - smoothstep(0.6, 0.85, normalize(vWN).y);
  diffuseColor.rgb *= mix(vec3(1.0), vec3(0.62, 0.7, 0.92), wall * cave); // R30：牆面冷而不黑
  { vec2 A = vec2(0.0, -1270.0), B = vec2(-110.0, -1350.0); vec2 ab = B - A; float t = clamp(dot(q - A, ab) / dot(ab, ab), 0.0, 1.0); float o = length(q - A - ab * t);
    float cor = step(0.02, t) * step(t, 0.75) * (1.0 - wall); // R30 grotto 內段：石路中央暖亮、往崖腳壓暗
    diffuseColor.rgb *= mix(vec3(1.0), mix(vec3(1.12, 1.06, 0.94), vec3(0.62, 0.64, 0.7), smoothstep(3.0, 9.0, o)), cor); }
  float ctr = 1.0 - smoothstep(6.0, 26.0, distance(q, vec2(-108.0, -1348.0)));
  diffuseColor.rgb *= mix(vec3(1.0), mix(vec3(0.72, 0.76, 0.86), vec3(1.15, 1.08, 0.96), ctr), (1.0 - wall) * cave); }
// target street R7: eaves side darker/cooler, road centre slightly warm
{ vec2 pp = vec2(q.x, -q.y); vec2 dd = vec2(-200.0, 220.0) / 297.0; float t = dot(pp, dd); float o = abs(pp.x * dd.y - pp.y * dd.x);
  float zt = smoothstep(14.0, 24.0, t) * (1.0 - smoothstep(110.0, 125.0, t));
  float eave = smoothstep(7.0, 9.0, o) * (1.0 - smoothstep(17.0, 20.0, o)) * zt;
  diffuseColor.rgb *= mix(vec3(1.0), vec3(0.42, 0.48, 0.62), eave);
  diffuseColor.rgb *= mix(vec3(1.0), vec3(1.06, 1.03, 0.94), (1.0 - smoothstep(3.0, 7.0, o)) * zt); }
// 霧林道濕泥：泥地權重 × 斑塊雜訊，壓暗並在掠射角加天光反射
float sht = 1.0 - smoothstep(120.0, 180.0, distance(q, vec2(-200.0, -220.0)));
float wetN = smoothstep(0.35, 0.7, texture2D(t_grass, q / 29.0 + 0.61).r);
vWet = vSplat.x * sht * (0.45 + 0.55 * wetN);
diffuseColor.rgb *= 1.0 - 0.32 * vWet;
// 目標卡 shroud R5：霧林地表疊暖色樹冠斑光，打破整片灰褐
{ float sw = 1.0 - smoothstep(100.0, 160.0, distance(q, vec2(-200.0, -230.0)));
  float ck2 = sin(q.x * 0.31 + sin(q.y * 0.21) * 2.1) * sin(q.y * 0.29 + sin(q.x * 0.17) * 2.4) + 0.35 * sin(q.x * 0.83 - q.y * 0.67);
  diffuseColor.rgb *= mix(vec3(1.0), mix(vec3(0.5, 0.52, 0.6), vec3(1.6, 1.32, 0.9), smoothstep(0.15, 0.45, ck2)), sw); } // R11 shroud: 斑光加密、對比加大（霧會吃掉一半）
// 目標卡 grotto-inner R5：兩側崖腳窄溝濕痕（坡腳一帶），路中不鋪
{ float ic = smoothstep(1180.0, 1230.0, -vW.z); float ny = normalize(vWN).y;
  float band = smoothstep(0.9, 0.97, ny) * (1.0 - smoothstep(0.985, 0.998, ny));
  vWet = max(vWet, band * ic * 0.15); diffuseColor.rgb *= 1.0 - 0.42 * band * ic; }
// 目標卡 grotto P0：石窟內崖腳陰影，往路中漸淡（以坡度當距崖腳的代理）
float inCave = smoothstep(1180.0, 1230.0, -vW.z);
diffuseColor.rgb *= mix(1.0, mix(0.5, 1.0, smoothstep(0.8, 0.997, normalize(vWN).y)), inCave);
{ float lum = dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11)); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(lum) * vec3(0.62, 0.6, 0.56), inCave * wg * 0.85); }
// 目標卡 12-grotto-gate R5：石窟口鋪石壓低明度、加深縫線，石階前有濕斑
{ float gateZone = (1.0 - smoothstep(14.0, 34.0, distance(q, vec2(14.0, -1246.0)))) * inCave;
  vec3 c = diffuseColor.rgb; float l = dot(c, vec3(0.3, 0.59, 0.11));
  c *= mix(1.0, 0.7 * (0.72 + 0.4 * smoothstep(0.25, 0.6, l)), inCave);
  float wn = texture2D(t_grass, q / 5.3 + 0.41).r * 0.6 + texture2D(t_grass, q / 2.1 + 0.13).g * 0.4;
  float wet = smoothstep(0.52, 0.68, wn) * gateZone;
  c *= 1.0 - 0.5 * wet; vWet = max(vWet, wet * 0.8);
  diffuseColor.rgb = c; }
// R11 grotto-inner：峽谷頂透下的大塊日斑，冷影暖光
{ float gd = sin(q.x * 0.19 + sin(q.y * 0.13) * 1.8) * sin(q.y * 0.17 + sin(q.x * 0.11) * 2.0) + 0.3 * sin(q.x * 0.47 - q.y * 0.39);
  float gin = inCave * smoothstep(40.0, 50.0, distance(q, vec2(-108.0, -1355.0)));
  diffuseColor.rgb *= mix(vec3(1.0), mix(vec3(0.62, 0.66, 0.76), vec3(1.25, 1.12, 0.92), smoothstep(0.0, 0.35, gd)), gin); }
// R16 grotto-inner P0：崖壁層理紅褐岩帶（低彩度），只在陡面、隨高度成帶、沿崖略起伏
{ float steep = 1.0 - smoothstep(0.55, 0.8, normalize(vWN).y);
  float zc = inCave * smoothstep(40.0, 50.0, distance(q, vec2(-108.0, -1355.0)));
  float hb = vW.y + 0.6 * sin(q.x * 0.13 + q.y * 0.07) + 0.3 * sin(q.x * 0.41 - q.y * 0.29);
  float band = smoothstep(0.35, 0.8, sin(hb * 0.95)) * (0.6 + 0.4 * smoothstep(-0.2, 0.6, sin(hb * 0.17 + 1.3)));
  float l = dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11));
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(l) * vec3(1.7, 0.95, 0.66), band * steep * zc * 0.85); }
// 目標卡 sluice R6：機關房地面往牆邊壓暗、靠牆濕線、零星水窪，打破平坦石盆
{ float d = distance(q, vec2(-108.0, -1355.0)); float sz = 1.0 - smoothstep(34.0, 48.0, d);
  float ny = normalize(vWN).y; float fl0 = smoothstep(0.8, 0.95, ny);
  float rim = smoothstep(5.0, 20.0, d);
  vec3 c = diffuseColor.rgb;
  c *= mix(vec3(1.0), mix(1.1, 0.45, rim) * vec3(1.0, 0.97, 0.92), sz * fl0);
  float wall = (1.0 - fl0) * sz; c *= 1.0 - 0.35 * wall;
  { float l = dot(c, vec3(0.3, 0.59, 0.11)); c = mix(c, vec3(l) * vec3(0.86, 0.93, 1.05), wall * 0.75); } // R17 sluice：牆面冷灰、與米褐地面分開
  float band = smoothstep(0.6, 0.75, ny) * (1.0 - smoothstep(0.8, 0.9, ny)) * sz;
  c *= 1.0 - 0.55 * band; vWet = max(vWet, band * 0.35);
  float pn = sin(q.x * 0.43 + sin(q.y * 0.31) * 2.0) * sin(q.y * 0.47 + sin(q.x * 0.27) * 1.7) + 0.15 * sin(q.x * 1.9 + q.y * 1.3);
  float pud = smoothstep(0.72, 0.8, pn) * sz * fl0 * smoothstep(4.0, 10.0, d);
  c = mix(c, vec3(0.14, 0.18, 0.2), pud * 0.6);
  diffuseColor.rgb = c; }`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
{ vec3 V = normalize(cameraPosition - vW); float fr = pow(1.0 - max(dot(normalize(vWN), V), 0.0), 4.0);
  totalEmissiveRadiance += vWet * (0.05 + fr * 0.55) * vec3(0.62, 0.7, 0.78); }`);
  };
  return m;
}

// 世界座標貼圖材質（頂面 xz、側面 xy/zy），用於廣場台階、石廳與石室地坪
export function worldMaterial(tex, scale = 5, color = '#ffffff', opts = {}) {
  const { phong, vary, ...rest } = opts;
  const m = phong ? new T.MeshPhongMaterial({ color, ...rest }) : new T.MeshLambertMaterial({ color, ...rest });
  patchMaterial(m, `world ${scale.toFixed(1)}${vary ? ' vary' : ''}`, (sh) => { // 磚的大小寫在程式裡，所以也要寫進名稱，否則不同大小會共用同一支
    sh.uniforms.t_w = { value: tex };
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW2; varying vec3 vN2;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvW2 = (modelMatrix * vec4(transformed, 1.0)).xyz; vN2 = normalize(mat3(modelMatrix) * normal);');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nuniform sampler2D t_w; varying vec3 vW2; varying vec3 vN2;`)
      .replace('#include <map_fragment>', `
vec3 an2 = abs(normalize(vN2));
vec3 tw = an2.y > 0.6 ? texture2D(t_w, vW2.xz / ${scale.toFixed(1)}).rgb : (an2.x > an2.z ? texture2D(t_w, vW2.zy / ${scale.toFixed(1)}).rgb : texture2D(t_w, vW2.xy / ${scale.toFixed(1)}).rgb) * 0.78;
diffuseColor.rgb *= tw;${vary ? `
// 低頻色差打散重複：大尺度取樣同一貼圖的亮度
float lv = dot(texture2D(t_w, vW2.xz / 41.0 + 0.3).rgb, vec3(0.33)) + 0.5 * dot(texture2D(t_w, vW2.xz / 17.0 + 0.7).rgb, vec3(0.33));
diffuseColor.rgb *= mix(vec3(0.9, 0.88, 0.84), vec3(1.06, 1.04, 1.0), smoothstep(0.55, 1.05, lv));` : ''}`);
  });
  return m;
}

// ── 分材質的實例集合 ──
const EAVE_KINDS = /shrub|flower|bush|hedge|barrel|crate/, EAVE_C = new T.Color();
function eaveW(x, y) { const dx = -200 / 297, dy = 220 / 297, t = x * dx + y * dy, o = Math.abs(x * dy - y * dx);
  const sm = (a, b, v) => { const k = Math.min(1, Math.max(0, (v - a) / (b - a))); return k * k * (3 - 2 * k); };
  return sm(7, 9, o) * (1 - sm(17, 20, o)) * sm(14, 24, t) * (1 - sm(110, 125, t)); }
// 順著坡擺：先照坡傾斜，再往下沉到一圈露土都不懸空（最多 0.13 倍，石頭在地面下留了 0.15）。石窟是石地，露土整圈埋掉，可以沉深一點
function sit(it) {
  const { x, y, s } = it, e = 0.8 * s, gx = (terrainAt(x + e, y) - terrainAt(x - e, y)) / (2 * e), gy = (terrainAt(x, y + e) - terrainAt(x, y - e)) / (2 * e), h = terrainAt(x, y);
  const cave = caveDist(x, y) < 60; let low = cave ? 0.045 * s : 0;
  for (let i = 0; i < 12; i++) { const a = i * Math.PI / 6, u = Math.cos(a) * 1.1 * s, v = Math.sin(a) * 1.1 * s; low = Math.max(low, h + gx * u + gy * v - terrainAt(x + u, y + v) + (cave ? 0.045 * s : 0)); }
  it.h = h - Math.min(low, (cave ? 0.25 : 0.13) * s); it.up = new T.Vector3(-gx, 1, gy).normalize();
}
export class Instancer {
  constructor(env) { this.env = env; this.items = new Map(); }
  add(name, x, y, ry = 0, s = 1, h = null) {
    if (!this.env.assets[name]) return;
    const it = { x, y, ry, s, h: h ?? surfaceAt(x, y) - 0.05 };
    // 石頭帶一圈露土：貼著畫出來的地面，順著坡傾斜
    if (this.env.assets[name].ground && h === null) sit(it);
    (this.items.get(name) || this.items.set(name, []).get(name)).push(it);
  }
  build(scene, collider, { solid = [], shadow = false, tag = 'prop', mat = null, cell = 80, whole = [] } = {}) {
    const out = [], lights = [], m4 = new T.Matrix4(), q = new T.Quaternion(), up = new T.Vector3(0, 1, 0), v = new T.Vector3(), s = new T.Vector3(), lean = new T.Quaternion();
    for (const [name, all] of this.items) {
      const a = this.env.assets[name];
      // 依 80 公尺分格，讓視錐與距離剔除生效
      const cells = new Map();
      for (const p of all) { const key = cell >= 1000 || whole.includes(name) ? "all" : `${Math.floor(p.x / cell)}:${Math.floor(p.y / cell)}`; (cells.get(key) || cells.set(key, []).get(key)).push(p); }
      for (const list of cells.values()) for (const [k, geo] of Object.entries(a.parts)) {
        const material = mat?.[k] || this.env.mats[k];
        const im = new T.InstancedMesh(geo, material, list.length);
        list.forEach((p, i) => { q.setFromAxisAngle(up, p.ry); if (p.up) q.premultiply(lean.setFromUnitVectors(up, p.up)); im.setMatrixAt(i, m4.compose(v.set(p.x, p.h, -p.y), q, s.setScalar(p.s))); });
        // 目標卡 street R8：屋簷側（離街軸 8–17 公尺）花叢與灌木壓暗偏冷，與地面同調
        if (EAVE_KINDS.test(name) && list.some((p) => eaveW(p.x, p.y) > 0)) list.forEach((p, i) => { const w = eaveW(p.x, p.y); im.setColorAt(i, EAVE_C.setRGB(1 - 0.45 * w, 1 - 0.38 * w, 1 - 0.22 * w)); });
        im.computeBoundingSphere(); im.name = `${tag}:${name}:${k}`;
        im.castShadow = (shadow === true || (Array.isArray(shadow) && shadow.includes(name))) && k !== 'glow'; im.receiveShadow = true;
        scene.add(im); out.push(im);
      }
      for (const p of all) {
        const c = Math.cos(p.ry), sn = Math.sin(p.ry);
        for (const lp of a.points.P_light || []) lights.push(new T.Vector3(p.x + (c * lp.x + sn * lp.z) * p.s, p.h + lp.y * p.s, -(p.y + (sn * lp.x - c * lp.z) * p.s)));
        if (!collider || !solid.includes(name)) continue;
        for (const b of a.cols) {
          if (b.max.y < 0.5) continue;
          const lx = (b.min.x + b.max.x) / 2 * p.s, lz = (b.min.z + b.max.z) / 2 * p.s;
          collider.addBox(p.x + c * lx + sn * lz, p.y + sn * lx - c * lz, (b.max.x - b.min.x) / 2 * p.s, (b.max.z - b.min.z) / 2 * p.s, p.ry, tag);
        }
      }
    }
    return { meshes: out, lights };
  }
}

export const nearSpot = (x, y, r = 3.5) => Object.values(SPOTS).some((p) => Math.hypot(p.x - x, p.y - y) < r + (p.r || 0));

// ── 樹木：四種樹各三級（精模／低模／交叉卡），依鏡頭距離與視錐每次重排實例 ──
const DARK = new T.Color(0.5, 0.47, 0.45), WHITE = new T.Color(1, 1, 1), SHADE = new T.Color(0.6, 0.66, 0.74);
// 近景模型與遠景卡片交接帶（10 公尺）以螢幕抖動交叉淡入，走動時不再整棵跳換
const BIG = 2; // 放大超過這個倍率的樹（迷樹的地標）看起來近得多，交接的距離跟著倍率拉遠
const TREE_U = { cam: { value: new T.Vector3() }, near: { value: 70 } };
export function treeFade(m, near, U = TREE_U, band = 10, cores = false) {
  const c = m.clone(), prev = m.onBeforeCompile;
  c.onBeforeCompile = (sh, r) => {
    prev?.call(c, sh, r);
    sh.uniforms.uTC = U.cam; sh.uniforms.uTN = U.near;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying float vTD; uniform vec3 uTC;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
#ifdef USE_INSTANCING
float ts = length(instanceMatrix[0].xyz); vTD = distance((modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xz, uTC.xz) / (ts > ${BIG.toFixed(1)} ? ts : 1.0); // 量到樹根，跟 Trees.update 挑近景或遠景的距離同一個算法
#else
vTD = distance((modelMatrix * vec4(transformed, 1.0)).xz, uTC.xz);
#endif`);
    if (cores) sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 toCore;').replace('float ts = length(instanceMatrix[0].xyz);', `float ts = length(instanceMatrix[0].xyz);
if (ts > ${BIG.toFixed(1)} && dot(toCore, toCore) > 0.0) { transformed += toCore * 0.75;
#ifdef USE_INSTANCING_COLOR
vColor.rgb *= 0.3;
#endif
}`); // 放大的樹：葉片之間看得到樹冠的內芯，收小、壓暗成葉隙裡的陰影
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vTD; uniform float uTN;')
      .replace('void main() {', `void main() {
  float tf = smoothstep(uTN - ${band.toFixed(1)}, uTN, vTD);
  float ign = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
  if (${near ? 'ign < tf' : 'ign >= tf'}) discard;`);
  };
  c.customProgramCacheKey = () => `treefade${near ? 1 : 0}${band}${cores ? 'c' : ''}${m.uuid}`;
  return c;
}
/** 固定的樹（迷樹）照身體高度那一段樹幹量碰撞，粗細與斜度都對得上；地標的板根張得開，沿根排小圓 */
export function standTree(collider, geometry, t) {
  const m = new T.Matrix4().makeRotationY(t.ry).scale(new T.Vector3(t.s, t.sy, t.s)).setPosition(t.x, t.h, -t.y);
  if (t.s > 2) addShell(collider, geometry, m, 'tree'); else addSolid(collider, geometry, m, 'tree', { ry: t.ry });
  return m;
}
export class Trees {
  constructor(scene, env, lowSpec, collider, keepOut) {
    this.lowSpec = lowSpec;
    const r = rng(851), sp = lowSpec ? 17 : 12;
    const C = { x: 0, y: 700 }, R = 900;
    const list = { tree_pine: [], tree_oak: [], tree_twist: [] };
    for (let y = C.y - R; y < C.y + R; y += sp) for (let x = C.x - R; x < C.x + R; x += sp) {
      const px = x + (r() - 0.5) * sp * 0.9, py = y + (r() - 0.5) * sp * 0.9;
      if (!inDisc(px, py, 18)) continue;
      if (routeDist(px, py) < 9 || signedDist(px, py, RIDGE) < 8) continue;
      const ld = signedDist(px, py, LAKE);
      if (ld < 7) continue;
      if (Math.hypot(px, py) < 95 && !(py > 30 && Math.abs(px) > 60)) continue;
      if (collider.blocked(px, py, 5) || keepOut?.(px, py)) continue;
      const near = nearestNode(px, py);
      if (near.dist < (near.node.id === 'lake' ? 34 : 22)) continue;
      let kind = 'tree_pine', sy = 1;
      const id = near.node.id;
      if (id === 'bounty') kind = r() < 0.8 ? 'tree_oak' : 'tree_pine';
      // 迷樹的拱形扭樹離路 16 公尺外才種（動態檢查：在路上方形成拱門擋住鏡頭）
      else if (id === 'maze') kind = routeDist(px, py) < 16 ? (r() < 0.6 ? 'tree_oak' : 'tree_pine') : r() < 0.65 ? 'tree_twist' : 'tree_pine';
      else if (id === 'shroud') { kind = 'tree_pine'; sy = 1.8 + r() * 0.5; }
      else if (ld < 45) kind = 'tree_oak'; // 原垂柳成片直條狀，改闊葉（對齊夜景目標）
      else if (id !== 'nidrat') kind = (Math.floor(px * 0.13) + Math.floor(py * 0.11)) % 3 === 0 ? 'tree_oak' : 'tree_pine';
      const sc = 0.85 + r() * 0.5;
      list[kind].push({ x: px, y: py, h: surfaceAt(px, py) - 0.25, s: sc, sy: sc * sy, ry: r() * 6.283, dark: id === 'shroud', maze: id === 'maze' });
    }
    for (const k of Object.keys(list)) list[k] = list[k].filter((t) => !MAZE_TREES.some((o) => Math.hypot(o.x - t.x, o.y - t.y) < 2.6 * o.s)); // 不跟固定的樹長在一起
    for (const o of MAZE_TREES) list[o.kind].push({ ...o, h: surfaceAt(o.x, o.y) - 0.25, sy: o.s, maze: true, fixed: true });
    this.kinds = [];
    this.total = 0;
    for (const [kind, arr] of Object.entries(list)) {
      if (!arr.length) continue;
      this.total += arr.length;
      for (const t of arr) { if (t.fixed) standTree(collider, env.assets[kind].parts.main, t); else collider.addCircle(t.x, t.y, 0.45 * t.s, 'tree'); }
      const lv = (name, nearLv) => Object.entries(env.assets[name].parts).map(([k, g]) => {
        const im = new T.InstancedMesh(g, nearLv ? thinProp(treeFade(env.mats[k], true, TREE_U, 10, !!g.attributes.toCore)) : treeFade(env.mats[k], false), arr.length); im.count = 0; im.frustumCulled = false; im.name = `${name}:${k}`; scene.add(im); return im;
      });
      this.kinds.push({ arr, near: lv(kind, true), far: lv(`${kind}_card`, false) });
    }
    // 目標卡 shroud P0：霧林樹根接地處壓暗（桌機；合成一個網格）
    // 目標卡 maze R8：迷樹樹冠依區塊分成三種色群（黃綠／深綠／橄欖），以低頻雜訊分區
    { const TINTS = [new T.Color(1.12, 1.08, 0.78), new T.Color(0.78, 0.92, 0.78), new T.Color(1.0, 0.9, 0.74)];
      for (const t of Object.values(list).flat()) if (t.maze) { const z = Math.sin(t.x * 0.045 + Math.cos(t.y * 0.037) * 1.8) + Math.sin(t.y * 0.052 - t.x * 0.02); t.tint = TINTS[z > 0.5 ? 0 : z < -0.5 ? 1 : 2]; } }
    { const mz = Object.values(list).flat().filter((t) => t.maze && routeDist(t.x, t.y) < 40); for (const t of mz) TREE_FERNS.push([t.x, t.y, t.s]);
      if (!lowSpec && mz.length) scene.add(blobField(mz.filter((t) => t.s <= BIG).map((t) => [t.x, t.y, 4.2 * t.s]), heightAt, 'maze-roots')); }
    // R18：shroud-roots 弧形貼花已移除（pick.py 確認為淺色弧）
    this.last = new T.Vector3(1e9, 0, 0); this.lastDir = new T.Vector3();
    this.frustum = new T.Frustum(); this.pm = new T.Matrix4(); this.sphere = new T.Sphere();
  }
  update(camera, far) {
    TREE_U.cam.value.copy(camera.position); TREE_U.near.value = this.lowSpec ? 32 : 70;
    const dir = camera.getWorldDirection(new T.Vector3());
    // pass 12：每幀只重建一種樹（輪流），把清單重建的三角形跳動分散到幾幀
    // 傳送：重新開始一輪（仍逐幀分種重建，由傳送淡入遮住）
    if (this.last.distanceTo(camera.position) > 20) this.pending = undefined;
    if (this.pending === undefined || this.pending >= this.kinds.length) {
      if (this.last.distanceTo(camera.position) < 1.5 && dir.dot(this.lastDir) > 0.99) return;
      this.last.copy(camera.position); this.lastDir.copy(dir); this.pending = 0;
    }
    const only = this.kinds[this.pending++];
    camera.updateMatrixWorld();
    this.frustum.setFromProjectionMatrix(this.pm.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    const NEAR = this.lowSpec ? 32 : 70, m4 = new T.Matrix4(), q = new T.Quaternion(), up = new T.Vector3(0, 1, 0), v = new T.Vector3(), s = new T.Vector3();
    const cx = camera.position.x, cz = camera.position.z;
    for (const k of this.kinds) {
      if (only && k !== only) continue;
      let n = 0, f = 0;
      for (const t of k.arr) {
        const away = Math.hypot(t.x - cx, -t.y - cz), d = away / (t.s > BIG ? t.s : 1);
        if (away > far + 10) continue;
        this.sphere.center.set(t.x, t.h + 6, -t.y); this.sphere.radius = 9 * t.sy;
        if (!this.frustum.intersectsSphere(this.sphere)) continue;
        m4.compose(v.set(t.x, t.h, -t.y), q.setFromAxisAngle(up, t.ry), s.set(t.s, t.sy, t.s));
        // 霧林道：樹幹與樹冠壓暗（實例色）
        // 交接帶內兩種都畫，著色器抖動互補
        if (d < NEAR + 1) { for (const im of k.near) { im.setMatrixAt(n, m4); im.setColorAt(n, t.dark ? DARK : t.shade || t.tint || WHITE); } n++; }
        if (d > NEAR - 11) { for (const im of k.far) { im.setMatrixAt(f, m4); im.setColorAt(f, t.shade || WHITE); } f++; }
      }
      for (const im of k.near) { im.count = n; im.visible = n > 0; im.instanceMatrix.needsUpdate = true; if (im.instanceColor) im.instanceColor.needsUpdate = true; }
      for (const im of k.far) { im.count = f; im.visible = f > 0; im.instanceMatrix.needsUpdate = true; if (im.instanceColor) im.instanceColor.needsUpdate = true; }
    }
  }
  /** 迷樹的樹人背後（離路更遠的那邊）的樹壓暗一階，樹人的輪廓才分得出來 */
  shadeBehind(foes) {
    for (const f of foes) { const road = routeDist(f.hx, f.hy); for (const k of this.kinds) for (const t of k.arr) if (t.maze && Math.hypot(t.x - f.hx, t.y - f.hy) < 18 && routeDist(t.x, t.y) > road) t.shade = SHADE; }
  }
  set shadows(on) { for (const k of this.kinds) for (const im of k.near) im.castShadow = on; }
}

// ── 近景草花：鏡頭附近按 32 公尺分塊即時生成並快取，頂點著色器依距離壓低（淡出） ──
const MIX = {
  nidrat: [['card_grass', 6], ['card_flowers_white', 1], ['card_flowers_yellow', 1]],
  shroud: [['card_fern', 4], ['card_grass', 2], ['card_bellflower', 3]],
  bounty: [['card_grass', 5], ['card_fern', 2], ['card_flowers_yellow', 1], ['card_flowers_red', 1]],
  maze: [['card_grass', 3], ['card_fern', 3]],
  lake: [['card_grass', 5], ['card_flowers_white', 1], ['card_bellflower', 1]],
  passage: [['card_grass', 5], ['card_flowers_white', 1], ['card_fern', 1], ['card_flowers_red', 1]],
  grotto: [['card_fern', 2], ['card_grass', 2]],
};
export class Grass {
  constructor(scene, env, lowSpec, collider) {
    Object.assign(this, { scene, env, lowSpec, collider });
    this.CH = lowSpec ? 32 : 48; this.R = lowSpec ? 26 : 46; this.density = lowSpec ? 0.12 : 0.32;
    this.cache = new Map();
    this.uni = { uCamG: { value: new T.Vector3() }, uRG: { value: this.R }, uTime: { value: 0 } };
    const mat = env.mats.card.clone();
    mat.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, this.uni);
      sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_begin>', 'vec3 normal = normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz); vec3 nonPerturbedNormal = normal;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vGW;').replace('#include <map_fragment>', `#include <map_fragment>
// 豐饒林道：草卡降彩度、偏暖黃
float bk = 1.0 - smoothstep(120.0, 200.0, distance(vGW, vec2(-450.0, -490.0)));
diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11))), diffuseColor.rgb, 0.55) * vec3(1.1, 1.0, 0.72), bk);
float ck = sin(vGW.x * 0.23 + sin(-vGW.y * 0.11) * 2.3) * sin(-vGW.y * 0.21 + sin(vGW.x * 0.13) * 2.1) + 0.35 * sin(vGW.x * 0.61 - vGW.y * 0.47);
diffuseColor.rgb *= mix(1.0, mix(0.52, 1.25, smoothstep(0.1, 0.5, ck)), bk);
// R14 maze：草卡跟地表同一組樹影
{ vec2 q = vGW; float mz = 1.0 - smoothstep(90.0, 140.0, distance(q, vec2(-240.0, -740.0)));
  float c3 = sin(q.x * 0.27 + sin(q.y * 0.15) * 2.2) * sin(q.y * 0.25 + sin(q.x * 0.17) * 2.0) + 0.4 * sin(q.x * 0.71 + q.y * 0.53);
  float c4 = c3 + 0.55 * sin(q.x * 1.3 + q.y * 0.9) * sin(q.y * 1.1 - q.x * 0.7);
  diffuseColor.rgb *= mix(1.0, mix(0.5, 1.15, smoothstep(0.0, 0.4, c3)) * mix(0.8, 1.05, smoothstep(-0.05, 0.3, c4)), mz); }
// R11 shroud: 霧林草卡降彩度、壓暗偏冷，跟地面斑光同步
{ float sw = 1.0 - smoothstep(100.0, 160.0, distance(vGW, vec2(-200.0, -230.0)));
  float ck2 = sin(vGW.x * 0.31 + sin(vGW.y * 0.21) * 2.1) * sin(vGW.y * 0.29 + sin(vGW.x * 0.17) * 2.4) + 0.35 * sin(vGW.x * 0.83 - vGW.y * 0.67);
  vec3 g0 = mix(vec3(dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11))), diffuseColor.rgb, 0.6) * vec3(0.78, 0.84, 0.8);
  diffuseColor.rgb = mix(diffuseColor.rgb, g0 * mix(0.6, 1.25, smoothstep(0.15, 0.45, ck2)), sw); }
// target street R7: eaves-side grass cards share the terrain's cool shade
{ vec2 pp = vec2(vGW.x, -vGW.y); vec2 dd = vec2(-200.0, 220.0) / 297.0; float t = dot(pp, dd); float o = abs(pp.x * dd.y - pp.y * dd.x);
  float eave = smoothstep(7.0, 9.0, o) * (1.0 - smoothstep(17.0, 20.0, o)) * smoothstep(14.0, 24.0, t) * (1.0 - smoothstep(110.0, 125.0, t));
  diffuseColor.rgb *= mix(vec3(1.0), vec3(0.34, 0.4, 0.56), eave);
  // street R10: tree dapple on grass cards too (terrain already has it), so it reads where cards cover the ground
  float stz = (1.0 - smoothstep(110.0, 140.0, length(vGW))) * smoothstep(24.5, 27.0, length(vGW));
  float ck3 = sin(vGW.x * 0.27 + sin(-vGW.y * 0.15) * 2.2) * sin(-vGW.y * 0.25 + sin(vGW.x * 0.17) * 2.0) + 0.4 * sin(vGW.x * 0.71 - vGW.y * 0.53);
  diffuseColor.rgb *= mix(vec3(1.0), mix(vec3(0.58, 0.64, 0.74), vec3(1.08, 1.04, 0.92), smoothstep(0.0, 0.4, ck3)), stz); }`);
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float by; uniform vec3 uCamG; uniform float uRG, uTime; varying vec2 vGW;')
        .replace('#include <begin_vertex>', `#include <begin_vertex>
float gd = distance(transformed.xz, uCamG.xz);
float gk = 1.0 - smoothstep(uRG * 0.62, uRG, gd);
float hh = transformed.y - by;
transformed.x += sin(uTime * 1.7 + transformed.x * 0.4 + transformed.z * 0.3) * 0.06 * hh;
transformed.y = by + hh * gk;
vGW = transformed.xz;`);
    };
    this.mat = mat;
  }
  chunk(i, j) {
    const key = `${i}:${j}`;
    if (this.cache.has(key)) return this.cache.get(key);
    const r = rng(i * 7919 + j * 104729 + 85), gs = [], bys = [];
    const n = Math.round(this.CH * this.CH * this.density);
    const m4 = new T.Matrix4(), q = new T.Quaternion(), up = new T.Vector3(0, 1, 0), v = new T.Vector3(), s = new T.Vector3();
    for (let k = 0; k < n; k++) {
      const x = (i + r()) * this.CH, y = (j + r()) * this.CH;
      if (!inDisc(x, y, 22) || !walkable(x, y)) continue;
      if (Math.hypot(x, y) < 24.5 || caveDist(x, y) < 18 || signedDist(x, y, RIDGE) < -2) continue;
      const rt = routeDist(x, y);
      if (rt < 2.6 && dirtShown(x, y) > 0.5 && r() < 0.92) continue;
      { const [s, o] = PASSAGE.to(x, y); if ((s > PASSAGE.road - 1 && s < PASSAGE.foot + 0.3 && Math.abs(o) < (s < PASSAGE.stair - 0.5 ? 2.5 : s < PASSAGE.tail ? 6.3 : 3.2)) || northPathDist(x, y) < 2.4) continue; } // 目標卡 corridor P0：引道、踏階與橋下不長草
      // 目標卡 shroud P1：霧林道路心草更少，植被收回路肩、成簇
      if (x < -120 && x > -300 && y > 140 && y < 320) { if (rt < 6 && r() < 0.9) continue; if (Math.sin(x * 0.19 + Math.cos(y * 0.13) * 2) * Math.cos(y * 0.17) < -0.15 && r() < 0.8) continue; }
      if (GRASS_HOLES.some(([cx, cy, cr]) => Math.hypot(x - cx, y - cy) < cr) && r() < 0.85) continue;
      if (STREET_CLEAR.some(([cx, cy, cr]) => Math.hypot(x - cx, y - cy) < cr)) continue; // 攤前與店門留空
      if (this.collider.blocked(x, y, 0.3)) continue;
      const ld = signedDist(x, y, LAKE);
      const { node } = nearestNode(x, y);
      let name;
      if (ld < 0) continue;
      if (ld < 5) name = r() < 0.55 ? 'card_reeds' : 'card_grass';
      else {
        const mix = MIX[node.id] || MIX.passage, tot = mix.reduce((a, b) => a + b[1], 0);
        let u = r() * tot; for (const [nm, w] of mix) { if ((u -= w) <= 0) { name = nm; break; } }
        // 路旁花較多
        if (rt < 6 && r() < 0.25) name = r() < 0.5 ? 'card_flowers_white' : 'card_flowers_yellow';
      }
      const a = this.env.assets[name]; const g0 = a && (a.parts.card || a.parts.cardglow);
      if (!g0) continue;
      const h = heightAt(x, y), sc = 0.8 + r() * 0.7;
      const g = g0.clone().applyMatrix4(m4.compose(v.set(x, h - 0.04, -y), q.setFromAxisAngle(up, r() * 6.28), s.set(sc, sc * (0.8 + r() * 0.5), sc)));
      const nrm = g.attributes.normal; for (let t = 0; t < nrm.count; t++) nrm.setXYZ(t, 0, 1, 0);
      gs.push(g); bys.push(h - 0.04);
    }
    // 目標卡 maze R7：樹腳一圈蕨叢＋短草，遮住樹幹直插地面的接縫
    for (const [tx, ty, ts] of TREE_FERNS) {
      if (tx < i * this.CH || tx >= (i + 1) * this.CH || ty < j * this.CH || ty >= (j + 1) * this.CH) continue;
      const nf = this.lowSpec ? 2 : 5;
      for (let k = 0; k < nf; k++) {
        const a0 = (k / nf) * 6.28 + r(), rr = (0.9 + r() * 1.1) * ts, x = tx + Math.cos(a0) * rr, y = ty + Math.sin(a0) * rr;
        const g0 = this.env.assets[k % 3 ? 'card_fern' : 'card_grass']?.parts.card; if (!g0) continue;
        const h = heightAt(x, y), sc = 1.0 + r() * 0.6;
        const g = g0.clone().applyMatrix4(m4.compose(v.set(x, h - 0.04, -y), q.setFromAxisAngle(up, r() * 6.28), s.set(sc, sc, sc)));
        const nrm = g.attributes.normal; for (let t = 0; t < nrm.count; t++) nrm.setXYZ(t, 0, 1, 0);
        gs.push(g); bys.push(h - 0.04);
      }
    }
    let mesh = null;
    if (gs.length) {
      mesh = new T.Mesh(mergeGeos(gs, bys), this.mat); mesh.name = 'grass'; mesh.receiveShadow = true;
      mesh.frustumCulled = true; this.scene.add(mesh);
    }
    this.cache.set(key, mesh);
    return mesh;
  }
  update(cam, t) {
    this.uni.uCamG.value.copy(cam); this.uni.uTime.value = t;
    const x = cam.x, y = -cam.z, R = this.R, CH = this.CH;
    const vis = new Set();
    let built = 0;
    for (let j = Math.floor((y - R) / CH); j <= Math.floor((y + R) / CH); j++) for (let i = Math.floor((x - R) / CH); i <= Math.floor((x + R) / CH); i++) {
      const dx = Math.max(0, Math.abs(x - (i + 0.5) * CH) - CH / 2), dy = Math.max(0, Math.abs(y - (j + 0.5) * CH) - CH / 2);
      if (Math.hypot(dx, dy) > R) continue;
      const key = `${i}:${j}`;
      if (!this.cache.has(key) && built++ > 0) continue; // 每幀最多生成一塊（霧林道卡片密，三塊會卡頓）
      const m = this.chunk(i, j); if (m) vis.add(m);
    }
    for (const m of this.cache.values()) if (m) m.visible = vis.has(m);
    if (this.cache.size > 160) for (const [k, m] of this.cache) if (!m || !vis.has(m)) { if (m) { this.scene.remove(m); m.geometry.dispose(); } this.cache.delete(k); }
  }
  hide() { for (const m of this.cache.values()) if (m) m.visible = false; }
  warm(x, y) { this.update(new T.Vector3(x, 0, -y), 0); for (let k = 0; k < 8; k++) this.update(new T.Vector3(x, 0, -y), 0); }
}

// ── 城鎮與野外道具 ──
export function buildProps(scene, env, collider, lowSpec) {
  const I = new Instancer(env), r = rng(4085);
  const ok = (x, y, rad = 1.2) => !nearSpot(x, y) && !collider.blocked(x, y, rad);
  // 廣場：外環街燈、東側長椅、外圈矮籬與花叢（門後與石碑東側）
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + Math.PI / 8, x = Math.cos(a) * 25.5, y = Math.sin(a) * 25.5;
    if (ok(x, y)) I.add('street_lamp', x, y, Math.atan2(-x, y) + Math.PI / 2);
  }
  for (const a of [-0.35, 0, 0.35]) { const x = Math.cos(a) * 27.5, y = Math.sin(a) * 27.5 + 2; if (ok(x, y)) I.add('bench', x, y, yawTo(-x, -y)); }
  for (let i = 0; i < 40; i++) {
    const a = Math.PI * 1.08 + (i / 40) * Math.PI * 0.84 + (i % 2) * 0.01; // 門後（南側）弧形矮籬
    const x = Math.cos(a) * 26.5, y = Math.sin(a) * 26.5;
    if (i % 9 === 4) continue;
    if (ok(x, y, 0.6)) I.add(i % 3 === 1 ? 'shrub_flower' : 'shrub_round', x, y, r() * 6.28, 0.8 + r() * 0.3);
  }
  // 往霧林道的街：兩側籬笆、花箱、街燈、曬衣繩；門前留缺口
  const d = { x: -200 / 297, y: 220 / 297 }, n = { x: d.y, y: -d.x };
  const doors = [48, 66, 84, 102];
  for (let t = 32; t < 116; t += 2) for (const side of [-1, 1]) {
    if (doors.some((u) => Math.abs(u - t) < 2.5)) continue;
    if (((t - 32) / 2) % 6 === 5) continue; // 籬笆分段：每五片留一個缺口
    const off = 7.6, x = d.x * t + n.x * off * side, y = d.y * t + n.y * off * side;
    if (ok(x, y, 0.4)) I.add('fence_wood', x, y, yawTo(n.x, n.y) + (r() - 0.5) * 0.04);
  }
  doors.forEach((t, k) => {
    for (const side of [-1, 1]) {
      const p = (o, dt = 0) => [d.x * (t + dt) + n.x * o * side, d.y * (t + dt) + n.y * o * side];
      for (const dt of [-3.6, 3.6]) { const [x, y] = p(8.3, dt); if (ok(x, y, 0.5)) I.add(k % 2 ? 'flower_box' : 'shrub_flower', x, y, yawTo(n.x * side, n.y * side), 0.9); }
      if ((k % 2 === 1) === (side > 0)) { const [x, y] = p(5.2, 0); if (ok(x, y)) I.add('street_lamp', x, y, yawTo(-n.x * side, -n.y * side) + Math.PI / 2); }
      if (k < 3) { const [x, y] = p(13, 9); if (ok(x, y, 1.5)) I.add('laundry_line', x, y, yawTo(d.x, d.y) + Math.PI / 2); }
    }
  });
  // 整備鋪前攤位與木桶木箱、旅店前長椅
  const stalls = [[-22, 24, yawTo(1, -0.3)], [-23, 5, yawTo(1, 0.3)]];
  for (const [x, y, ry] of stalls) if (ok(x, y, 2)) I.add('stall', x, y, ry);
  const blobs = [[-6, 18, 3.4, 1.8, Math.PI - 0.3], [-25.2, 14, 5, 15], [26.4, 18, 5, 15]]; // 目標卡 street P0：整備鋪、旅店簷下壓暗
  for (const [x, y, ry] of stalls) blobs.push([x, y, 4.6, 3.2, ry]);
  // R15 街道：路緣零星小石（避開攤位與屋前）
  if (!lowSpec) for (let t = 30; t < 108; t += 7.5) { const side = (t | 0) % 2 ? 1 : -1, off = 2.3 + r() * 0.6, x = d.x * t + n.x * off * side, y = d.y * t + n.y * off * side; if (ok(x, y, 0.4)) I.add('rock_mossy', x, y, r() * 6.28, 0.18 + r() * 0.12); }
  for (let t = 34; t < 112; t += 5.5) for (const side of [-1, 1]) blobs.push([d.x * t + n.x * 12.6 * side, d.y * t + n.y * 12.6 * side, 6.5, 3.6, Math.atan2(d.y, d.x)]); // 目標卡 street R9：屋簷陰影帶
  for (const [x, y] of [[-24.5, 20], [-25, 21.2], [-24, 9.5], [-20.2, 26.4], [-19.4, 25.3], [-21, 3.2], [24.5, 25], [25.4, 24], [23.6, 11], [-15.9, 27.6], [-14.8, 28.5], [-15.3, 29.6]]) if (ok(x, y, 0.5)) { I.add(r() < 0.5 ? 'barrel' : 'crate', x, y, r() * 6.28); blobs.push([x, y, 1.5]); }
  // 目標卡 street/plaza P0：攤腳、木桶、石碑的接觸軟陰影（合成一個網格）
  // 目標卡 street R5：路旁樹影斑（避開攤位紅白頂下方）
  const r3 = rng(4242);
  for (let t = 30; t < 118; t += 4.5) for (const side of [-1, 1]) {
    if (r3() < 0.45) continue;
    const off = 4 + r3() * 6, x = d.x * t + n.x * off * side, y = d.y * t + n.y * off * side;
    if (stalls.some(([sx, sy]) => Math.hypot(x - sx, y - sy) < 4)) continue;
    const sz = 3 + r3() * 4; blobs.push([x, y, sz, sz * (0.5 + r3() * 0.4), r3() * 3]);
  }
  scene.add(blobField(blobs, heightAt, 'street-contact'));
  // 南側房舍後的矮石牆
  for (let x = -44; x <= 44; x += 2.2) if (ok(x, -45, 0.4)) I.add('wall', x, -45, 0);
  // 霧林道：苔石；豐饒林道：灌木；路緣石塊
  const r2 = rng(99);
  for (const nd of NODES.slice(1, 6)) for (let i = 0; i < 26; i++) {
    const a = r2() * 6.28, dd = 8 + r2() * 60, x = nd.x + Math.cos(a) * dd, y = nd.y + Math.sin(a) * dd;
    if (routeDist(x, y) < 4 || signedDist(x, y, LAKE) < 2 || !ok(x, y, 1.5)) continue;
    const pick = nd.id === 'lake' ? ['shrub_lake', 'rock_mossy', 'rock_slab'] : nd.id === 'bounty' ? ['shrub_round', 'shrub_flower', 'rock_mossy'] : ['rock_mossy', 'rock_boulder', 'shrub_round', 'rock_cluster'];
    I.add(pick[i % pick.length], x, y, r2() * 6.28, 0.8 + r2() * 0.8);
  }
  // 湖岸：岸石連綴
  for (let i = 0; i < LAKE.length; i++) {
    const a = LAKE[i], b = LAKE[(i + 1) % LAKE.length], L = Math.hypot(b.x - a.x, b.y - a.y);
    for (let s = 0; s < L; s += lowSpec ? 9 : 5.5) {
      const t = s / L, x = a.x + (b.x - a.x) * t, y = a.y + (b.y - a.y) * t;
      const ox = (b.y - a.y) / L, oy = -(b.x - a.x) / L; // 指向外側（多邊形順時針與否不定，取高度較高一側）
      const sgn = heightAt(x + ox * 2, y + oy * 2) > heightAt(x - ox * 2, y - oy * 2) ? 1 : -1;
      const px = x + ox * sgn * 1.2, py = y + oy * sgn * 1.2;
      if (nearSpot(px, py, 1)) continue;
      I.add((s / 5.5 | 0) % 4 === 3 ? 'rock_slab' : 'shore_stones', px, py, Math.atan2(b.y - a.y, b.x - a.x) * -1 + (r() - 0.5) * 0.5, 0.9 + r() * 0.6, Math.max(heightAt(px, py), WATER_LEVEL - 0.3) - 0.1);
    }
  }
  // 石窟入口峽谷：岩柱與岩塊
  const g7 = node('grotto');
  for (let i = 0; i < 18; i++) {
    const a = r2() * 6.28, dd = 10 + r2() * 22, x = g7.x + Math.cos(a) * dd, y = g7.y - 20 + Math.sin(a) * dd;
    if (routeDist(x, y) < 5 || !ok(x, y, 1)) continue;
    I.add(i % 3 ? 'rock_cluster' : 'rock_spire', x, y, r2() * 6.28, (1.2 + r2() * 1.4) * (i % 3 ? 2 : 1)); // 峽谷大，小石群放大才撐得住
  }
  // 燈柱、攤位、木桶等擋住主角時變透；材質另存一份，別處的地面與圍邊不受影響
  const thin = Object.fromEntries(Object.entries(env.mats).map(([k, m]) => [k, thinProp(cloneMaterial(m))]));
  const res = I.build(scene, collider, { mat: thin, solid: ['street_lamp', 'stall', 'barrel', 'crate', 'bench', 'fence_wood', 'wall', 'rock_spire', 'shrub_lake'], shadow: lowSpec ? false : ['street_lamp', 'stall', 'barrel', 'crate', 'rock_boulder', 'rock_spire', 'rock_cluster'], tag: 'prop', cell: lowSpec ? 24 : 160, whole: lowSpec ? [] : ['street_lamp', 'barrel', 'crate', 'bench', 'shrub_flower', 'shrub_round'] }); // 桌機：這幾種不分格，一次畫完
  // 大石的碰撞照畫出來的形狀量（ground.js），要等森林種好以後；這裡先留出不種樹的範圍
  res.room = new Collider();
  for (const p of I.items.get('rock_boulder') || []) { const c = Math.cos(p.ry), n2 = Math.sin(p.ry), u = -0.067 * p.s, w = 0.026 * p.s; res.room.addBox(p.x + c * u + n2 * w, p.y + n2 * u - c * w, 0.788 * p.s, 0.75 * p.s, p.ry); }
  return res;
}

// ── 石窟：機關房前後的谷道。暗色岩洞拱圈移動時擋鏡頭，只留「人在不在谷道裡」的判定 ──
export function buildTunnel() {
  const [g7, s8, h9] = NODES.slice(6);
  const segs = [];
  for (const [a, b, s0, s1] of [[g7, s8, 22, 24], [s8, h9, 23, 36]]) {
    const L = Math.hypot(b.x - a.x, b.y - a.y), ux = (b.x - a.x) / L, uy = (b.y - a.y) / L;
    for (let s = s0; s < L - s1; s += 4) segs.push({ x: a.x + ux * s, y: a.y + uy * s });
  }
  return { inside: (x, y) => segs.some((p) => Math.hypot(p.x - x, p.y - y) < 3.2) };
}

// ── 湖水：細網格帶深度屬性，材質用共用水面 S35 的 grotto 預設；月光碎帶與「霧後拉回深藍」由本層以 onBeforeCompile 疊加 ──
export function buildWater(lowSpec) {
  const xs = LAKE.map((p) => p.x), ys = LAKE.map((p) => p.y);
  const x0 = Math.min(...xs) - 10, x1 = Math.max(...xs) + 10, y0 = Math.min(...ys) - 10, y1 = Math.max(...ys) + 10;
  const st = lowSpec ? 24 : 6, nx = Math.ceil((x1 - x0) / st), ny = Math.ceil((y1 - y0) / st);
  const pos = [], dep = [], idx = [], vid = new Int32Array((nx + 1) * (ny + 1)).fill(-1);
  for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) {
    const x = x0 + i * st, y = y0 + j * st;
    if (signedDist(x, y, LAKE) > st * 1.6) continue;
    vid[j * (nx + 1) + i] = pos.length / 3;
    pos.push(x, WATER_LEVEL, -y);
    dep.push(Math.max(0, WATER_LEVEL - heightAt(x, y))); // 保持 ≥0：岸外頂點由地形遮住，避免共用材質把岸邊淡出成缺口
  }
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const a = vid[j * (nx + 1) + i], b = vid[j * (nx + 1) + i + 1], c = vid[(j + 1) * (nx + 1) + i], e = vid[(j + 1) * (nx + 1) + i + 1];
    if (a < 0 || b < 0 || c < 0 || e < 0) continue;
    idx.push(a, b, c, b, e, c); // 正面朝上（先前反向，從上方看會被背面剔除，白天湖面整片消失）
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  g.setAttribute('depth', new T.Float32BufferAttribute(dep, 1));
  g.setIndex(idx);
  // 原本岸線是 0.25 強度的淺白邊；共用材質的泡沫是整段混色，所以把泡沫色預先壓到同等亮度
  const water = createWaterMaterial(T, { preset: 'grotto', phone: lowSpec, foam: [0.24, 0.36, 0.37] });
  const uni = water.uniforms;
  uni.uMoon = { value: new T.Vector3(0.4, 0.5, -0.7).normalize() };
  const mat = water.material;
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uMoon = uni.uMoon;
    sh.fragmentShader = sh.fragmentShader
      .replace('uniform vec2 uAlpha;', 'uniform vec2 uAlpha;\nuniform vec3 uMoon;')
      .replace('gl_FragColor = vec4(c,', `// 夜晚月光碎影：波紋法線打散成一道光帶
  vec2 mp = vWorld.xz;
  float mg = pow(max(dot(reflect(-uMoon, n), v), 0.0), 48.0);
  c += uNight * (mg * 0.55 * smoothstep(0.2, 0.9, 0.5 + 0.5 * sin(mp.x * 3.1 + mp.y * 2.3 + uTime * 2.0)) + pow(max(dot(reflect(-uMoon, n), v), 0.0), 6.0) * 0.05) * vec3(0.75, 0.88, 1.0);
  gl_FragColor = vec4(c,`)
      .replace('#include <fog_fragment>', `#include <fog_fragment>
  gl_FragColor.rgb = mix(gl_FragColor.rgb, gl_FragColor.rgb * vec3(0.5, 0.66, 1.05) + vec3(mg * 0.25), uNight * 0.7); // R11 lake-night：霧後拉回深藍，留月光碎帶`);
    if (!sh.fragmentShader.includes('uMoon, n)')) throw new Error('floor-085 water: shared water shader changed, moon patch failed');
  };
  mat.customProgramCacheKey = () => 'f085-lake-moon';
  const m = new T.Mesh(g, mat); m.name = 'lake'; m.renderOrder = 1;
  m.userData.uni = uni; m.userData.water = water;
  return m;
}

// 夜晚燈光：固定 4 盞點光源移到最近的燈位（數量不變，避免重編譯著色器）；燈頭光暈
export class LampLights {
  constructor(scene, spots, tex) {
    this.spots = spots;
    this.lights = [0, 1, 2, 3].map(() => { const l = new T.PointLight('#ffc77a', 0, 16, 1.6); scene.add(l); return l; });
    const pg = new T.BufferGeometry().setFromPoints(spots);
    this.halo = new T.Points(pg, new T.PointsMaterial({ size: 2.6, map: tex, color: new T.Color('#ffd38a').multiplyScalar(2.6), transparent: true, opacity: 0, depthWrite: false, blending: T.AdditiveBlending }));
    this.halo.name = 'lamp-halos';
    scene.add(this.halo);
    this.on = false;
  }
  set night(on) { this.on = on; this.halo.material.opacity = on ? 0.9 : 0; this.halo.visible = on; if (!on) this.lights.forEach((l) => { l.intensity = 0; }); }
  update(p) {
    if (!this.on) return;
    const s = this.spots.map((v) => [v, v.distanceToSquared(p)]).sort((a, b) => a[1] - b[1]);
    this.lights.forEach((l, i) => { const e = s[i]; if (!e || e[1] > 70 * 70) { l.intensity = 0; return; } l.position.copy(e[0]); l.intensity = 14; });
  }
}
