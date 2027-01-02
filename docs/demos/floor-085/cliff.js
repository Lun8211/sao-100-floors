// 第六階段美術：崖壁石窟套件（models/cliff，Blender 產生）——石窟入口峽谷與圓形石廳。
// 崖壁以 P_port 首尾相接沿曲線排列；同型零件合併為 InstancedMesh（每種材質一次繪製）。手機改用 _low。
import * as T from '../floor-041/three.module.min.js';
import { glb } from './glb.js';
import { shareSources } from '../../shared/models/texture-budget.js';
import { NODES, heightAt, rng } from './data.js';
import { Kit } from './kit.js';
import { thinHall } from './sight.js';
import { Collider } from './collide.js';
import { addShell, addSolid, layTreads } from './ground.js';
import { mergeMeshes } from './static-batch.js';
import { GATE_ITEMS, GATE_REANCHOR } from './grotto-gate-data.js';
import { mergeGeometries } from '../floor-010/vendor/utils/BufferGeometryUtils.js';

const node = (id) => NODES.find((n) => n.id === id);
const PARTS = ['cliff_straight', 'cliff_mossy', 'falls_veil', 'falls_thin', 'falls_steps',
  'hall_dome', 'stalactites', 'crystal_pillar', 'crystal_ground', 'crystal_wall'];

// 岩層彩度過高：貼圖取樣後往灰階拉回，並略偏冷
function desaturate(m, keep) {
  m.onBeforeCompile = (s) => {
    s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
      diffuseColor.rgb = mix(vec3(dot(diffuseColor.rgb, vec3(0.299, 0.587, 0.114))), diffuseColor.rgb, ${keep.toFixed(2)}) * vec3(0.96, 0.98, 1.0);`);
  };
  m.customProgramCacheKey = () => `desat${keep}`;
  return m;
}

// glb 標準材質 → Lambert（與場景其他物件一致、較省）；發光材質提高強度供泛光抓取
function convert(src, cache) {
  if (cache.has(src.name)) return cache.get(src.name);
  const glow = src.emissive && src.emissive.getHex() && !src.transparent;
  const m = new T.MeshLambertMaterial({
    name: src.name, map: src.map, color: src.color, transparent: src.transparent, alphaTest: src.alphaTest,
    side: src.transparent || src.alphaTest ? T.DoubleSide : T.FrontSide, depthWrite: !src.transparent,
    emissive: src.emissive, emissiveMap: src.emissiveMap, emissiveIntensity: glow ? 4.5 : src.emissiveIntensity,
  });
  if (/strata|moss|main/.test(src.name)) desaturate(m, /strata/.test(src.name) ? 0.5 : 0.75);
  if (src.name === 'GrottoGate_Stone') {
    // 目標卡 12-grotto-gate R5：紅岩帶降飽和壓暗成磚紅灰；苔帶壓暗、雜訊打斷、垂直面變細
    m.onBeforeCompile = (sh) => {
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vGW; varying vec3 vGN;')
        .replace('#include <begin_vertex>', `#include <begin_vertex>
        { mat4 mw = modelMatrix;
          #ifdef USE_INSTANCING
          mw = modelMatrix * instanceMatrix;
          #endif
          vGW = (mw * vec4(transformed, 1.0)).xyz; vGN = normalize(mat3(mw) * objectNormal); }`);
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vGW; varying vec3 vGN;')
        .replace('#include <map_fragment>', `#include <map_fragment>
        { vec3 c = diffuseColor.rgb; float l = dot(c, vec3(0.3, 0.59, 0.11));
          float red = smoothstep(0.04, 0.18, c.r - max(c.g, c.b));
          c = mix(c, mix(vec3(l), c, 0.45) * 0.82, red);
          float moss = smoothstep(0.02, 0.12, c.g - max(c.r, c.b));
          float n = fract(sin(dot(floor(vGW.xz * 1.7 + vGW.y * 0.9), vec2(12.9898, 78.233))) * 43758.5453);
          float n2 = sin(vGW.x * 2.3 + vGW.z * 1.7) * sin(vGW.y * 3.1 + vGW.x * 0.7);
          float vert = 1.0 - smoothstep(0.35, 0.8, abs(normalize(vGN).y));
          float keep = smoothstep(0.15, 0.6, n * 0.6 + n2 * 0.4 + 0.3) * (1.0 - 0.75 * vert);
          vec3 dk = mix(vec3(l) * vec3(0.55, 0.6, 0.5), c * 0.62, 0.55);
          c = mix(c, mix(dk, c * 0.7, keep), moss);
          diffuseColor.rgb = c * 0.9; }`);
    };
    m.customProgramCacheKey = () => 'gate-stone-r5';
  }
  if (/strata/.test(src.name)) {
    // 岩層斜傾：以世界座標剪切 v（相鄰片在接縫處同一世界點偏移相同，岩層連續不斷）
    const prev = m.onBeforeCompile;
    m.onBeforeCompile = (s) => {
      prev(s);
      s.vertexShader = s.vertexShader.replace('#include <uv_vertex>', `#include <uv_vertex>
      #ifdef USE_MAP
      { vec4 wp = modelMatrix * vec4(position, 1.0);
        #ifdef USE_INSTANCING
        wp = modelMatrix * instanceMatrix * vec4(position, 1.0);
        #endif
        vMapUv.y += dot(wp.xz, vec2(0.021, 0.013)); }
      #endif`);
    };
    m.customProgramCacheKey = () => 'desat-strata-shear';
  }
  if (/falls|water/.test(src.name) && m.map) { m.map = m.map.clone(); m.map.wrapT = T.RepeatWrapping; m.map.needsUpdate = true; m.userData.scroll = true; }
  cache.set(src.name, m);
  return m;
}

const partFile = (p, lowSpec) => `./models/cliff/${p}${lowSpec ? '_low' : ''}.glb`, gateFile = (lowSpec) => `./models/grotto-gate-kit${lowSpec ? '_low' : ''}.glb`;
export const cliffFiles = (lowSpec) => [...PARTS.map((p) => partFile(p, lowSpec)), gateFile(lowSpec)];

/** 同一種材質，貼圖換成一半大小的一份；瀏覽器不能縮圖時照用原來的 */
export async function halved(mat) {
  const { image } = mat.map, small = await createImageBitmap(image, { resizeWidth: image.width / 2, resizeHeight: image.height / 2, resizeQuality: 'high', colorSpaceConversion: 'none', premultiplyAlpha: 'none' }).catch(() => null);
  if (small?.width !== image.width / 2) { small?.close(); return mat; }
  const own = Object.assign(mat.clone(), { onBeforeCompile: mat.onBeforeCompile, customProgramCacheKey: mat.customProgramCacheKey });
  own.map = mat.map.clone(); own.map.source = new T.Source(small); own.map.needsUpdate = true; return own;
}

export async function loadCliffKit(lowSpec) {
  const kit = {}, cache = new Map();
  await Promise.all(PARTS.map(async (p) => {
    const g = await glb.loadAsync(partFile(p, lowSpec));
    g.scene.updateMatrixWorld(true);
    const subs = [];
    g.scene.traverse((o) => {
      if (!o.isMesh || o.name.startsWith('COL_')) return;
      const geo = o.geometry.clone().applyMatrix4(o.matrixWorld);
      subs.push({ geo, mat: convert(o.material, cache) });
    });
    kit[p] = subs;
  }));
  // 圓頂外側的苔只在 130 公尺外看得到幾個像素：用一半大小的圖，不必和湖岸岩崖共用整張
  for (const sub of lowSpec ? [] : kit.hall_dome) if (sub.mat.name === 'cliff85_moss') sub.mat = await halved(sub.mat);
  kit.cache = cache;
  kit.materials = [...cache.values()];
  return kit;
}

// 收集擺位，最後每種零件每個子網格一個 InstancedMesh
class Placer {
  constructor(kit) { this.kit = kit; this.list = new Map(); }
  add(part, x, y, h, ry, s = 1, sy = s) {
    const m = new T.Matrix4().compose(new T.Vector3(x, h, -y), new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 1, 0), ry), new T.Vector3(s, sy, s));
    if (!this.list.has(part)) this.list.set(part, []);
    this.list.get(part).push(m);
  }
  // 沒有 COL_ 盒的落地件：依畫出來的形狀加碰撞
  solid(collider, names) {
    for (const [part, ms] of this.list) if (names.test(part)) for (const m of ms) for (const { geo, mat } of this.kit[part]) if (!mat.transparent) addSolid(collider, geo, m, 'rock');
  }
  build(scene, tag, { shadow = false } = {}) {
    const out = [];
    for (const [part, ms] of this.list) for (const { geo, mat } of this.kit[part]) {
      const im = new T.InstancedMesh(geo, mat, ms.length);
      ms.forEach((m, i) => im.setMatrixAt(i, m));
      im.computeBoundingSphere(); im.name = `${tag}-${part}`;
      im.receiveShadow = true; im.castShadow = shadow && !mat.transparent;
      scene.add(im); out.push(im);
    }
    return out;
  }
}

// 崖壁鏈：沿 path(s) 前進，每片從上一片的 P_port_1 接續，朝向下一點（每片轉角不超過約 15°）
function chain(P, path, s0, s1, faceSign, r, { scale = 1.6, types, base, col }) {
  const step = 4 * scale;
  let s = s0, [x, y] = path(s), prev = null, k = 0;
  while (s < s1) {
    let s2 = s, nx, ny;
    do { s2 += 0.5; [nx, ny] = path(s2); } while (Math.hypot(nx - x, ny - y) < step && s2 < s1 + 20);
    let th = Math.atan2(ny - y, nx - x);
    if (prev !== null) { let d = Math.atan2(Math.sin(th - prev), Math.cos(th - prev)); d = Math.max(-0.26, Math.min(0.26, d)); th = prev + d; }
    // 片的正面（局部 +z）在前進方向右側；faceSign=-1 時反向走，讓正面朝路
    const part = types[k++ % types.length], h = base ? base(x, y) : Math.min(heightAt(x, y), heightAt(x + Math.cos(th) * step, y + Math.sin(th) * step)) - 0.6;
    P.add(part, x, y, h, th, scale, scale * (0.9 + r() * 0.25));
    // 碰撞盒：片長 4s、岩體自正面 +1s 往後 3s（正面在前進方向右側）
    if (col) col.addBox(x + Math.cos(th) * 2 * scale - Math.sin(th) * scale, y + Math.sin(th) * 2 * scale + Math.cos(th) * scale, 2 * scale, 2 * scale, th, 'cliff');
    x += Math.cos(th) * step; y += Math.sin(th) * step; prev = th; s = s2;
    void faceSign;
  }
}

// ── 石窟入口峽谷：grotto-gate-kit 層岩牆、石階、晶燈與植物（取代舊崖壁鏈、前景矮崖與 grotto_steps）──
// 擺放來自 grotto-gate-data.js（地形提案版）；同 instanceGroup 合成 InstancedMesh；手機用 _low 並略過 mobile=0 的件。
// 舊瀑布與水晶保留，改貼新牆面（reanchor）。
// 不同的零件檔帶著同一張圖（模型檔裡一位元組不差）；流動的水要自己捲動，所以貼圖分開、像素共用
const SAME = { cliff85_card: 'card', cliff85_cardwater: 'card', cliff85_main: 'main', cliff85_glow: 'main', cliff85_falls: 'water', GrottoGate_Water: 'water' };
// 底色與發光用的是同一張圖，算同一類；其他用途（法線、粗糙度……）各自分開，以後加了也不會被底色蓋掉
export const shareCliff = (cache) => shareSources(cache.values(), (m, slot) => SAME[m.name] && `${SAME[m.name]}:${/^(map|emissiveMap)$/.test(slot) ? 'colour' : slot}`);

export async function loadGateKit(lowSpec, cache) {
  const g = await glb.loadAsync(gateFile(lowSpec));
  const kit = {};
  for (const root of g.scene.children) {
    root.position.set(0, 0, 0); root.rotation.set(0, 0, 0); root.scale.set(1, 1, 1); root.updateMatrixWorld(true);
    const subs = [], cols = [];
    root.traverse((o) => {
      if (!o.isMesh) return;
      const geo = o.geometry.clone().applyMatrix4(o.matrixWorld);
      if (o.name.startsWith('COL_')) { geo.computeBoundingBox(); cols.push(geo.boundingBox.clone()); return; }
      subs.push({ geo, mat: convert(o.material, cache) });
    });
    kit[root.name] = { subs, cols };
  }
  return kit;
}

export function buildGrottoCliffs(scene, kit, lowSpec, collider, gate) {
  const P = new Placer(kit);
  for (const [part, x, y, h, ry, sc] of GATE_REANCHOR[lowSpec ? 'mobile' : 'desktop']) P.add(part, x, y, h, ry, sc);
  P.solid(collider, /crystal_ground|falls_steps/);
  const meshes = P.build(scene, 'grotto', { shadow: !lowSpec });
  // 新套件：按 instanceGroup 分組
  const groups = new Map();
  // R16 grotto-inner P1：右側崖面一道細滲水（沿用入口 Seep 件），內段峽谷方向約 2.51 rad，右壁取 −π
  const INNER = [['GrottoGate_Seep', -43.1, 1315.3, heightAt(-43.1, 1315.3) - 0.3, 2.51 - Math.PI, 1, 1.6, 'GrottoGate_Seep@inner', 1]];
  for (const [piece, x, y, h, ry, sc, sy, grp, mobile] of [...GATE_ITEMS, ...INNER]) {
    if (lowSpec && !mobile) continue;
    const k = gate[piece]; if (!k) continue;
    const m = new T.Matrix4().compose(new T.Vector3(x, h, -y), new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 1, 0), ry), new T.Vector3(sc, sc * sy, sc));
    if (!groups.has(grp)) groups.set(grp, { k, ms: [] });
    groups.get(grp).ms.push(m);
    if (/Strata[ABC]/.test(piece)) for (const { geo, mat } of k.subs) if (!mat.transparent) { addShell(collider, geo, m, 'cliff', 0.45, 2.6); addShell(collider.over ??= new Collider(), geo, m, 'cliff', 2.6, 8); }
    if (/Seep/.test(piece)) for (const { geo, mat } of k.subs) if (!mat.transparent) addSolid(collider, geo, m, 'rock', { ry });
    if (/Steps/.test(piece)) for (const { geo } of k.subs) layTreads(geo, m);
    // 碰撞：COL_ 盒（局部 xz 中心與半寬）轉到平面座標
    const c = Math.cos(ry), sn = Math.sin(ry);
    for (const b of k.cols) {
      const lx = (b.min.x + b.max.x) / 2 * sc, lz = (b.min.z + b.max.z) / 2 * sc;
      // 與 models.js place() 相同的局部→平面換算
      collider.addBox(x + c * lx + sn * lz, y + sn * lx - c * lz, (b.max.x - b.min.x) / 2 * sc, (b.max.z - b.min.z) / 2 * sc, ry, 'cliff');
    }
  }
  const built = [];
  for (const [grp, { k, ms }] of groups) for (const { geo, mat } of k.subs) {
    const im = new T.InstancedMesh(geo, mat, ms.length);
    ms.forEach((m, i) => im.setMatrixAt(i, m));
    im.computeBoundingSphere(); im.name = `gate-${grp}`;
    im.receiveShadow = true; im.castShadow = !lowSpec && !mat.transparent && /@near/.test(grp) && /Strata[ABC]|Lamp/.test(grp);
    built.push(im);
  }
  // 桌機：門前近中景件同材質合成一個網格；水面半透明，仍各自繪製以保留前後順序
  const casters = [], one = lowSpec ? new Map() : mergeMeshes(built.filter((m) => /@(near|mid)/.test(m.name) && !m.material.transparent), 'gate-merged@near');
  for (const im of built) {
    if (!one.has(im)) { scene.add(im); meshes.push(im); }
    if (im.castShadow) casters.push([im, one.get(im) || im]);
  }
  for (const m of new Set(one.values())) { scene.add(m); meshes.push(m); }
  return { meshes, casters, water: meshes.filter((m) => m.material.userData.scroll) };
}

// ── 幻燈湖對岸：低矮層岩崖一列（面向湖畔試玩鏡頭，距離約 230 公尺） ──
export function buildLakeCliffs(scene, kit) {
  const P = new Placer(kit), cx = 140, cy = 790, r = rng(55);
  for (let a = 0.35; a <= 1.45; a += 0.075) {
    const d = 150 + Math.sin(a * 7) * 10, x = cx + Math.sin(a) * d, y = cy + Math.cos(a) * d;
    // 正面朝鏡頭：前進方向為「朝鏡頭方向」轉 +90°
    const fx = cx - x, fy = cy - y, th = Math.atan2(fx, -fy);
    P.add(r() < 0.5 ? 'cliff_straight' : 'cliff_mossy', x, y, -6 + r() * 2, th, 3.2, 1.6 + r() * 0.6);
  }
  return P.build(scene, 'lake-cliff');
}

// ── 圓形石廳：一圈高崖壁、八片圓頂（中央天井）、鐘乳石、水晶柱 ──
export function buildHallCliffs(scene, kit, lowSpec, collider) {
  const h9 = node('hall'), s8 = node('sluice'), hh = heightAt(h9.x, h9.y), r = rng(919), P = new Placer(kit);
  const R = 37, n = lowSpec ? 30 : 38, door = Math.atan2(s8.y - h9.y, s8.x - h9.x);
  // 牆面改為 set-pieces.js 的廢墟拱廊牆（buildHallDress）；這裡只留圓頂、鐘乳石與水晶
  void n; void door;
  const ds = R / 22;
  for (let i = 0; i < 8; i++) P.add('hall_dome', h9.x, h9.y, hh + 2, (i / 8) * Math.PI * 2, ds);
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2 + 0.3, d = 24 + r() * 7;
    P.add('stalactites', h9.x + Math.cos(a) * d, h9.y + Math.sin(a) * d, hh + 2 + 21.5 * ds - (d - 20) * 0.55, r() * 6, 1.6 + r() * 0.8);
  }
  // 水晶柱（取代原本的八面體）：外圈八根
  const lights = [];
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + 0.2, x = h9.x + Math.cos(a) * 30, y = h9.y + Math.sin(a) * 30;
    P.add('crystal_pillar', x, y, hh + 0.4, -a, 1.25);
    collider.addCircle(x, y, 2.2, 'pillar'); lights.push(new T.Vector3(x, hh + 4.2, -y));
  }
  for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2 + 0.5, x = h9.x + Math.cos(a) * 34.5, y = h9.y + Math.sin(a) * 34.5; P.add('crystal_ground', x, y, hh + 0.3, r() * 6, 1.3); }
  P.solid(collider, /crystal_ground/);
  const meshes = P.build(scene, 'hall', { shadow: false });
  // 水晶在首領戰會變透；材質和石窟、圓頂共用，所以這裡用自己的一份
  const own = new Map();
  for (const q of meshes.filter((o) => /crystal/.test(o.name))) {
    const m = q.material;
    if (!own.has(m)) own.set(m, thinHall(Object.assign(m.clone(), { onBeforeCompile: m.onBeforeCompile, customProgramCacheKey: m.customProgramCacheKey })));
    q.material = own.get(m);
  }
  // 金色底座：水晶柱下的冠狀台座（圓台＋一圈尖瓣＋綠寶石），合併成一次繪製
  const k = new Kit();
  for (const v of lights) {
    const x = v.x, z = v.z, y = hh + 0.4;
    k.add(new T.CylinderGeometry(1.9, 2.2, 0.9, 12), '#6b5426', x, y + 0.45, z);
    k.add(new T.CylinderGeometry(1.55, 1.75, 1.5, 12), '#c9a24a', x, y + 1.6, z);
    for (let j = 0; j < 8; j++) { const b = (j / 8) * Math.PI * 2; k.add(new T.ConeGeometry(0.42, 1.3, 4), '#e0bb5c', x + Math.cos(b) * 1.5, y + 2.9, z + Math.sin(b) * 1.5, Math.sin(b) * 0.25, 0, -Math.cos(b) * 0.25); }
    k.add(new T.OctahedronGeometry(0.35, 0), '#4fe0c0', x, y + 1.6, z + 1.65);
  }
  const bases = k.mesh(thinHall(new T.MeshPhongMaterial({ vertexColors: true, shininess: 80, specular: '#ffe2a0' })));
  bases.name = 'hall-crystal-bases'; scene.add(bases); meshes.push(bases);
  // 天井：圓頂頂端的光柱（加色漸層圓錐，交叉數道）
  const top = hh + 2 + 21 * ds, tex = shaftTexture();
  const gs = [];
  const r2 = rng(5);
  for (let i = 0; i < 8; i++) {
    const g = i === 7 ? new T.CylinderGeometry(0.5, 1.3, top - hh, 10, 1, true) : new T.CylinderGeometry(0.7 + r2() * 0.8, 1.8 + r2() * 1.6, top - hh, 10, 1, true);
    g.translate(0, -(top - hh) / 2, 0); g.rotateZ((r2() - 0.5) * 0.35); g.rotateX(0.18 + (r2() - 0.5) * 0.2);
    // 最後一道落在入口側鏡頭與 Boss 之間（圓心往南東 11 公尺）
    const [fx, fy] = i === 7 ? [h9.x + 13 * 0.486 - 6 * 0.874, h9.y - 13 * 0.874 - 6 * 0.486] : [h9.x + Math.cos(i * 0.9 + 2.2) * (9 + r2() * 5), h9.y + Math.sin(i * 0.9 + 2.2) * (9 + r2() * 5)]; // 圍著中央、避開 Boss 本體
    g.translate(fx, top, -fy); gs.push(g);
  }
  const shafts = new T.Mesh(mergeGeometries(gs), new T.MeshBasicMaterial({ map: tex, color: new T.Color('#fff0c8').multiplyScalar(1.8), transparent: true, opacity: 0.6, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide, fog: false }));
  // 側邊往外淡出，看不出圓錐的硬邊；只多幾個運算，沒有多一次繪製
  shafts.material.onBeforeCompile = (s) => {
    s.vertexShader = 'varying float vSide;\n' + s.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n  vSide = dot(normalize(normalMatrix * normal), normalize(mvPosition.xyz));');
    s.fragmentShader = 'varying float vSide;\n' + s.fragmentShader.replace('#include <opaque_fragment>', '#include <opaque_fragment>\n  gl_FragColor.a *= smoothstep(0.25, 0.95, abs(vSide));');
  };
  shafts.name = 'hall-shafts'; shafts.renderOrder = 3; scene.add(shafts); meshes.push(shafts);
  // 破損列柱：外圈 8 根低多邊形石柱（高度不一）與相鄰柱間的半圓拱（部分斷裂），合併一次繪製
  const ck = new Kit(), cr = rng(77), CR = 34.2, tops = [];
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + Math.PI / 8 + 0.2, x = h9.x + Math.cos(a) * CR, y = h9.y + Math.sin(a) * CR;
    const ht = i % 3 === 2 ? 4 + cr() * 2 : 9 + cr() * 1.5;
    ck.add(new T.CylinderGeometry(1.3, 1.5, 0.8, 8), '#9a9688', x, hh + 0.4, -y);
    ck.add(new T.CylinderGeometry(0.85, 0.95, ht, 8), '#b3ad9e', x, hh + 0.8 + ht / 2, -y, (cr() - 0.5) * 0.06, 0, (cr() - 0.5) * 0.06);
    if (ht > 8) ck.add(new T.CylinderGeometry(1.25, 0.95, 0.6, 8), '#a49f90', x, hh + 0.8 + ht + 0.3, -y);
    else ck.add(new T.DodecahedronGeometry(0.9, 0), '#8f8b7e', x + 1.6, hh + 0.7, -y + 0.8, cr(), cr(), 0);
    tops.push({ a, x, y, top: ht > 8 ? hh + 0.8 + ht + 0.6 : null });
    collider.addCircle(x, y, 1.5, 'pillar'); if (ht <= 8) collider.addCircle(x + 1.6, y - 0.8, 0.9, 'rock');
  }
  for (let i = 0; i < 8; i++) {
    const p = tops[i], q = tops[(i + 1) % 8]; if (!p.top || !q.top) continue;
    const mx = (p.x + q.x) / 2, my = (p.y + q.y) / 2, span = Math.hypot(q.x - p.x, q.y - p.y), yaw = Math.atan2(q.y - p.y, q.x - p.x);
    const arc = i % 4 === 1 ? Math.PI * 0.55 : Math.PI; // 每四拱斷一拱
    ck.add(new T.TorusGeometry(span / 2, 0.55, 4, 10, arc), '#b3ad9e', mx, Math.min(p.top, q.top) - 0.2, -my, 0, yaw, 0); // TorusGeometry 在 XY 平面，繞 y 轉到柱間連線
  }
  const cols = ck.mesh(thinHall(new T.MeshLambertMaterial({ vertexColors: true })));
  cols.name = 'hall-colonnade'; scene.add(cols); meshes.push(cols);
  return { meshes, crystalPts: lights };
}

function shaftTexture() {
  const c = document.createElement('canvas'); c.width = 64; c.height = 128;
  const x = c.getContext('2d'), g = x.createLinearGradient(0, 0, 0, 128);
  // 上亮下淡：離地 40% 以下已幾乎透明，Boss 不被光柱蓋住
  g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(0.08, 'rgba(255,255,255,0.8)'); g.addColorStop(0.35, 'rgba(255,255,255,0.4)'); g.addColorStop(0.6, 'rgba(255,255,255,0.08)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 128);
  const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace;
  return t;
}
