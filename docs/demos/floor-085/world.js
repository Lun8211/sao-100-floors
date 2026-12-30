// 第 85 層試玩：地形、城鎮、五個野外區、石窟、第三人稱移動、小地圖與傳送；第三階段加入戰鬥、劇情與配樂
import { codexKindOf } from './codex.js';
import { Sylvern } from './sylvern.js';
import { createTools, toolOf } from './tools.js';
import { createPotions, POTIONS } from './potions.js';
import { PLAYER } from './combat.js';
import { createWallet, createVendorShop, createTutorialLock, ShopUI } from './shop.js';
import { Life, gameHour } from './life.js';
import * as T from '../floor-041/three.module.min.js';
import { NODES, landing, ZONE_RADIUS, heightAt, nearestNode, walkable, WATER_LEVEL, LAKE, signedDist } from './data.js';
import { CAVE_BOX, HALL, canClimb, groundAt, solidify } from './ground.js';
import { buildTerrain, buildRoute, buildMist } from './nature.js';
import { StaticShadows, FarBuildings, FarFolk, FarHero, FogCull, chunk, mergeByNode } from './static-batch.js';
import { loadEnv, ENV_FILES, terrainMaterial, worldMaterial, Trees, Grass, buildProps, buildTunnel, buildWater, LampLights, mergeGeos, GRASS_HOLES } from './dress.js';
import { LanternFlowers, fieldFile, loadField } from './lantern-flowers.js';
import { glowTexture } from './kit.js';
import { mergeGeometries, mergeVertices } from '../floor-010/vendor/utils/BufferGeometryUtils.js';
import { buildPlazaDress, buildStreetDress, buildHallDress, buildShroudDress, buildBountyDress, buildGrottoFerns, buildPassageDress, buildGodRays, buildPass12Dress } from './set-pieces.js';
import { buildTown, buildZones, buildCave } from './places.js';
import { Hud } from './hud.js';
import { mapWorld } from './map-world.js';
import { Collider, nearestFree } from './collide.js';
import { Kit, LIFT, heroPool, blobShadow, hallDisc, onFloor } from './kit.js';
import { loadModels, modelFiles, placeBuildings, Foes, Boss } from './models.js';
import { sideGoals } from './goals.js';
import { Quest, SLUICE, INN_PRICE, SPOTS as QSPOTS, minimapPois } from './quest.js';
import { Sfx, flowAt, stepAt } from './sfx.js';
import { startSound } from './phone.js';
import { createRollDust } from '../../shared/roll/roll-dust.js';
import { Journal } from './journal.js';
import { createBag, rollDrops, BOSS_COL, ITEMS, itemInfo } from './drops.js';
import { LIFE_DATA } from './life-data.js';
import { Loot } from './loot.js';
import { BossLines } from './boss-lines.js';
import { Fight } from './fight.js';
import { Story, npcFiles, gearFile } from './story.js';
import { Music, zoneTrack } from './audio.js';
import { buildSky } from './sky.js';
import { clearDistance } from '../../shared/camera/follow-camera.js';
import { createWallView } from '../../shared/camera/wall-view.js';
import { Post } from './post.js';
import { createHero } from './hero.js';
import { createSharedHud } from './hud-shared.js';
import { attachFrame } from './hud-frame.js';
import { byDevice } from '../../shared/status-hud/keys.js';
import { openFloorSave, loadExp, saveExp, KEYS, FILE } from './save.js';
import { SavePanel } from './save-panel.js';
import { createHeroBurst } from './burst.js';
import { createBossEntrance } from './entrance.js';
import { createPace } from './pace.js';
import { lookOf } from './look.js';
import { updateSight } from './sight.js';
import { createHallView } from './fight-view.js';
import { lightPeople, lightLead, lightBeast, setPeopleLight, setLeadLight } from '../../shared/anime/people-light.js';
import { createTargetOutline } from '../../shared/outline/target.js';
import { createDynres, enabled as dynresOn } from '../../shared/dynres/dynres.js';
import { initialQuality, sampleQuality } from '../../shared/dynres/quality.js';
import { createFpsMeter } from '../../shared/fps-meter/fps-meter.js';
import { createFloorPhoto } from './group-photo-floor.js';
import { createFeel, hitStop, browserVibrate } from '../../shared/feel/feel.js';
import { buildP2Props, propFiles } from './p2-props.js';
import { createTownsfolk, TOWN } from './townsfolk.js';
import { createFloorRest } from './rest.js';
import { leanShadow } from '../../shared/texture-rest/lean-shadow.js';
import { createWeather } from './weather.js';
import { fieldElites } from './elites.js';
import { createBladeLight } from './blade-light.js';
import { glb, loadEarly } from './glb.js';
import { json, need, onBytes, picture, retry } from './files.js';
import { createLoading, sendTextures, warmShaders } from './loading.js';
import { loadCliffKit, cliffFiles, loadGateKit, shareCliff, buildGrottoCliffs, buildHallCliffs, buildLakeCliffs } from './cliff.js';

const params = new URLSearchParams(location.search);
const touch = matchMedia('(pointer: coarse)').matches;
// ?debug 才顯示 fps、輸入延遲等除錯資訊
if (new URLSearchParams(location.search).has('debug')) document.documentElement.dataset.debug = '';
// 畫質等級：手機與 ?low 是 phone。?quality=laptop|phone|low 指定後不自動降級
const asked = params.get('quality');
let level = initialQuality(touch || params.has('low'), asked), slow = 0, trim = 0, settledAt = performance.now();
const fixedLevel = level === asked, lowSpec = level !== 'laptop';
globalThis.__f085LowSpec = lowSpec;

const renderer = new T.WebGLRenderer({ antialias: !lowSpec, powerPreference: 'high-performance' });
renderer.setSize(innerWidth, innerHeight);
renderer.outputColorSpace = T.SRGBColorSpace;
renderer.toneMapping = T.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.15;
renderer.shadowMap.enabled = !lowSpec;
renderer.shadowMap.type = T.PCFSoftShadowMap;
document.getElementById('stage').appendChild(renderer.domElement);

const scene = new T.Scene();
const camera = new T.PerspectiveCamera(60, innerWidth / innerHeight, 0.3, 700);
const FAR = lowSpec ? 300 : 430;
scene.fog = new T.Fog('#cfe2ee', 110, FAR);

const hemi = new T.HemisphereLight('#d8ecff', '#6e7a40', 1.25);
const sun = new T.DirectionalLight('#ffeccc', 2.9);
const fogShroud = new T.Color('#9fb3c4'); // 目標卡 shroud P0：偏灰藍、較亮，遠松逐層變淡
const SUN_DIR = new T.Vector3(-0.45, 0.75, 0.3).normalize();
sun.position.copy(SUN_DIR).multiplyScalar(300);
if (!lowSpec) {
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -45, right: 45, top: 45, bottom: -45, near: 10, far: 300 });
  sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.04;
  leanShadow(T, renderer, sun, { fine: false }); // 陰影貼圖只留一份 16 位元的深度
  sun.shadow.intensity = 0.8; sun.shadow.radius = 3; // 影子不壓死黑：留三成受光、邊緣再柔一點
}
scene.add(hemi, sun, sun.target);

// 天空全景與兩圈岩嶺
const skyset = buildSky(lowSpec);
scene.add(skyset.sky, skyset.ridges);
// 泛光與暖色調色：桌機預設開，手機預設關（?post=0/1 覆寫）
const post = new Post(renderer);
post.enabled = params.has('post') ? params.get('post') !== '0' : !lowSpec;
// 連續卡頓時先降解析度（?dynres=0 關閉），再依共用規則減少陰影與細節；?fps=1 顯示幀率
const dynres = createDynres({ on: dynresOn(params.get('dynres')), apply: sharpness });
const fpsMeter = createFpsMeter({ getScale: () => (dynres.on ? dynres.scale : null) });
const firstPost = post.enabled;
let look = lookOf(level, trim, { low: lowSpec, dpr: devicePixelRatio, post: firstPost });
function sharpness() { renderer.setPixelRatio(look.ratio * dynres.scale); post.setSize(innerWidth, innerHeight); }
function applyLook() {
  look = lookOf(level, trim, { low: lowSpec, dpr: devicePixelRatio, post: firstPost });
  post.enabled = look.post;
  if (sun.castShadow && sun.shadow.mapSize.x !== look.shadow) {
    if (look.shadow) sun.shadow.mapSize.set(look.shadow, look.shadow); else sun.castShadow = false;
    sun.shadow.map?.dispose(); sun.shadow.map = null;
  }
  sharpness();
}
applyLook();
function watchSpeed(ms) {
  const now = performance.now();
  if (photo?.busy) { settledAt = now; dynres.reset(now); return; } // 合照自己設定解析度
  dynres.sample(now, ms);
  const next = sampleQuality(level, slow, ms, now - settledAt > 3000 && !fixedLevel, trim);
  slow = next.slow;
  if (next.level !== level || next.trim !== trim) { level = next.level; trim = next.trim; applyLook(); }
}
document.addEventListener('visibilitychange', () => { settledAt = performance.now(); dynres.reset(settledAt); });
const moon = new T.Mesh(new T.CircleGeometry(16, 20), new T.MeshBasicMaterial({ color: '#fdf6dc', fog: false }));
scene.add(moon);

// 場景
const t0 = performance.now();
// 載入畫面（loading.js）：全部模型一開始就同時下載，之後每蓋好一區更新一次
const loading = createLoading(document.getElementById('loading'));
const needed = [...modelFiles(lowSpec), ...cliffFiles(lowSpec), ...propFiles(lowSpec), fieldFile, gearFile], spare = npcFiles(lowSpec); // 街坊的模型沒有也能玩
retry.onStuck = (n) => loading.stuck(n); onBytes((sum, active) => loading.bytes(sum, active)); document.querySelector('#loading button').onclick = () => retry.retry();
loading.begin('files', needed.length + spare.length + ENV_FILES);
const [env] = await Promise.all([loadEnv(lowSpec, () => loading.one()), loadEarly({ needed, spare }, () => loading.one(), () => loading.less())]);
const field = await loadField(env);
await loading.begin('build', 6); await loading.next('地形與湖');
const terrain = buildTerrain(lowSpec, terrainMaterial(env.ground));
const water = buildWater(lowSpec);
const routes = buildRoute(env.ground, lowSpec);
scene.add(terrain, routes, water);
// 鏡頭不得低於網格三角面：取所在格四角的最高點
function meshTop(x, y) {
  const B = CAVE_BOX, fine = x > B.x0 + 14 && x < B.x1 - 14 && y > B.y0 + 14 && y < B.y1 - 14;
  const st = fine ? terrain.userData.fine : terrain.userData.step, [ox, oy] = fine ? [B.x0, B.y0] : terrain.userData.origin;
  const i = Math.floor((x - ox) / st), j = Math.floor((y - oy) / st);
  let h = heightAt(x, y);
  for (const [a, b] of [[0, 0], [1, 0], [0, 1], [1, 1]]) h = Math.max(h, heightAt(ox + (i + a) * st, oy + (j + b) * st));
  return h;
}
// glb 建築先擺放，森林再避開建築並登記樹幹碰撞
await loading.next('街道與森林');
const gl = await loadModels(lowSpec);
const collider = new Collider();
const town = buildTown(scene);
const blds = placeBuildings(scene, gl, collider);
const props = buildProps(scene, env, collider, lowSpec);
const tunnel = buildTunnel();
const trees = new Trees(scene, env, lowSpec, collider, (x, y) => props.room.blocked(x, y, 5));
const forest = { total: trees.total };
const grass = new Grass(scene, env, lowSpec, collider);
const lamps = new LampLights(scene, props.lights, glowTexture());
// 各區重點場景（依距離整組顯示）
const p12 = buildPass12Dress(scene, env, lowSpec, terrain);
const pieces = [
  { at: [0, 0], r: 260, list: [...buildPlazaDress(scene, env, lowSpec), ...buildStreetDress(scene, env, lowSpec), ...p12.town] },
  { at: [NODES[1].x, NODES[1].y], r: 260, list: buildShroudDress(scene, trees, env, lowSpec) },
  { at: [NODES[2].x, NODES[2].y], r: 220, list: [...buildBountyDress(scene, lowSpec, terrain), p12.bounty[0]] },
  { at: [NODES[5].x, NODES[5].y], r: 240, list: buildPassageDress(scene, env, blds.bridges || [], collider, lowSpec) },
];
const hallSet = buildHallDress(scene, env, lowSpec, collider);
// 濕石地坪：桌機以天空全景作反射貼圖（手機維持高光假反射）
if (!lowSpec) {
  const fl = hallSet.meshes.find((m) => m.name === 'hall-floor'), env = picture(T, './textures/sky-night-1024.webp', ['#0a1330', '#1c2c55', '#33466e']);
  env.mapping = T.EquirectangularReflectionMapping;
  // 圖到了就自己轉成立方貼圖（three.js 也會這樣轉，但會多留原圖與六份深度，共 8.7 MB）。每面的邊長讓正中央和原圖一樣細；再大只是把同一張圖放大，佔的記憶體卻多出一倍以上
  env.ready.then(() => { const cube = new T.WebGLCubeRenderTarget(Math.ceil(env.image.width / Math.PI), { depthBuffer: false }).fromEquirectangularTexture(renderer, env); env.dispose(); fl.material.envMap = cube.texture; });
  Object.assign(fl.material, { envMap: env, reflectivity: 0.35, combine: T.MixOperation, shininess: 140 });
  fl.material.color.set('#5d6c74'); fl.material.needsUpdate = true;
}
await loading.next('岩崖與石窟');
const cliffKit = await loadCliffKit(lowSpec);
const gateKit = await loadGateKit(lowSpec, cliffKit.cache); shareCliff(cliffKit.cache);
cliffKit.materials = [...cliffKit.cache.values()];
const grottoSet = buildGrottoCliffs(scene, cliffKit, lowSpec, collider, gateKit);
const hallCliffs = buildHallCliffs(scene, cliffKit, lowSpec, collider), hallShafts = hallCliffs.meshes.find((m) => m.name === 'hall-shafts');
// P2 近景道具：依區域整組顯示
await loading.next('路邊的東西');
{ const p2 = await buildP2Props(scene, lowSpec, trees, terrain, collider), N = (id) => NODES.find((n) => n.id === id);
  pieces.push({ at: [N('hall').x, N('hall').y], r: lowSpec ? 90 : 200, list: p2.hall },
    { at: [N('passage').x, N('passage').y], r: 160, list: p2.passage }, { at: [N('shroud').x, N('shroud').y], r: 160, list: p2.shroud },
    { at: [0, 0], r: 200, list: p2.plaza }, { at: [N('bounty').x, N('bounty').y], r: 160, list: p2.bounty }, { at: [N('maze').x, N('maze').y], r: 160, list: p2.maze }, { at: [SLUICE.c.x, SLUICE.c.y], r: 160, list: p2.sluice }, ...p2.fg.map(([at, list]) => ({ at, r: 120, list })), ...p2.p3.map(([at, list]) => ({ at, r: 160, list }))); }
const fallMats = cliffKit.materials.filter((m) => m.userData.scroll);
// 湖對岸低矮岩崖（只在桌機；遠景靠霧壓成剪影）
if (!lowSpec) pieces.push({ at: [NODES[4].x, NODES[4].y], r: 260, list: buildLakeCliffs(scene, cliffKit) });
pieces.push({ at: [NODES[8].x, NODES[8].y], r: lowSpec ? 90 : 200, list: [...hallSet.meshes, ...hallCliffs.meshes] }, { at: [NODES[6].x, NODES[6].y], r: lowSpec ? 110 : 190, list: [...grottoSet.meshes.filter((m) => !/^gate-.*@(near|mid)/.test(m.name)), ...buildGrottoFerns(scene, env, lowSpec)] },
  { at: [NODES[6].x, NODES[6].y], r: lowSpec ? 80 : 120, list: grottoSet.meshes.filter((m) => /^gate-.*@(near|mid)/.test(m.name)) }); // 門前近中景件只在峽谷內顯示
const rays = buildGodRays(scene);
// 門、側件等小零件不投影：省下陰影貼圖的繪製呼叫
for (const b of blds.placed) b.g.traverse((o) => { if (o.isMesh) { o.castShadow = !lowSpec && !/Door|Side|Window|Sign/.test(o.name); o.receiveShadow = true; } });
const townCasters = []; // [投影的零件, 合併後的網格]
// 村舍合併（桌機；手機保留逐棟距離剔除以壓三角面）：同材質的房舍零件烘進世界座標合成一個網格（12 棟房原本各自數個繪製呼叫）
{
  const town = lowSpec ? [] : blds.placed.filter((b) => /^(house-a|house-b|ab|shop|inn|stele|gate|bridge)$/.test(b.kind)), by = new Map(); // R28：流水迴廊拱橋 11 節也一起合併（同材質零件），壓繪製次數
  scene.updateMatrixWorld(true);
  for (const b of town) b.g.traverse((o) => { const grp = b.kind === 'bridge' ? 'bridge' : 'town'; // 橋另成一組，包圍球不跨到主城
    if (!o.isMesh || !o.visible || Array.isArray(o.material) || o.isSkinnedMesh || /Portal|Crystal/.test(o.name) || o.material.transparent) return;
    const names = Object.keys(o.geometry.attributes).filter((k) => !['position', 'normal', 'uv'].includes(k));
    if (names.length || o.morphTargetInfluences) return;
    const k = grp + o.material.uuid;
    if (!by.has(k)) by.set(k, { mat: o.material, gs: [], src: [], grp });
    const e = by.get(k); e.gs.push(o.geometry.clone().applyMatrix4(o.matrixWorld)); e.src.push(o);
  });
  for (const e of by.values()) {
    if (e.src.length < 2) continue;
    for (const o of e.src) o.visible = false, o.userData.merged = true;
    const m = new T.Mesh(mergeGeos(e.gs), e.mat); m.receiveShadow = true; for (const o of e.src) if (o.castShadow) townCasters.push([o, m]); m.name = e.grp === 'bridge' ? 'bridge-merged' : 'town-merged'; m.matrixAutoUpdate = false; scene.add(m);
  }
  for (const b of town) b.merged = true;
}
// 不會動的投影物件合批（桌機）：影子不變，只減少陰影貼圖的繪製次數
if (!lowSpec) {
  const batch = new StaticShadows(scene, sun, NODES);
  for (const [m, ref] of [...grottoSet.casters, ...townCasters]) batch.add(m, ref);
  const still = new Set([...props.meshes, ...pieces.flatMap((p) => p.list)]);
  for (const b of blds.placed) b.g.traverse((o) => { if (o.isMesh && o.visible) still.add(o); });
  for (const m of still) if (m.isMesh && !m.isSkinnedMesh && m.castShadow) batch.add(m);
  batch.build();
}
const bridgeMerged = []; scene.traverse((o) => { if (o.name === 'bridge-merged') bridgeMerged.push(o); });
const bridgeC = (() => { const bs = blds.placed.filter((b) => b.kind === 'bridge'); return bs.length ? { x: bs.reduce((a, b) => a + b.x, 0) / bs.length, y: bs.reduce((a, b) => a + b.y, 0) / bs.length } : { x: 0, y: 0 }; })();
// 目標卡 hall R4：台座光池、水晶燈落地光（加色，一個網格）、外圈柱後霧、boss 冷色邊光
// 目標卡 lake-night R4：岸邊低而寬的加色霧帶（夜晚才開），同時提亮岸線
const shoreMist = (() => {
  const gs = [];
  for (let i = 0; i < LAKE.length; i++) {
    const a = LAKE[i], b = LAKE[(i + 1) % LAKE.length], L = Math.hypot(b.x - a.x, b.y - a.y);
    for (let t = 0; t < L; t += 9) { const x = a.x + (b.x - a.x) * t / L, y = a.y + (b.y - a.y) * t / L, g = new T.PlaneGeometry(22, 7).rotateX(-Math.PI / 2); g.rotateY(-Math.atan2(b.y - a.y, b.x - a.x)); g.translate(x, WATER_LEVEL + 0.35, -y); gs.push(g); }
  }
  const m = new T.Mesh(mergeGeometries(gs), new T.MeshBasicMaterial({ map: glowTexture(), color: new T.Color('#6fa8d8').multiplyScalar(0.32), transparent: true, depthWrite: false, blending: T.AdditiveBlending, fog: false }));
  m.name = 'lake-shore-mist'; m.renderOrder = 3; m.visible = false; scene.add(m); return m;
})();
const hallFog = new T.Color('#0b1c20');
const hallGlow = new T.Group(); hallGlow.name = 'hall-glow'; hallGlow.visible = false; scene.add(hallGlow);
{
  const h9 = NODES[8], hh = heightAt(h9.x, h9.y), gt = glowTexture(), gs = [];
  const pool = new T.Mesh(hallDisc(20), onFloor(new T.MeshBasicMaterial({ map: gt, color: new T.Color('#bfe8ff').multiplyScalar(0.55), transparent: true, blending: T.AdditiveBlending })));
  pool.position.set(h9.x, hh, -h9.y); pool.renderOrder = 2; pool.name = 'hall-pool'; hallGlow.add(pool);
  for (const p of hallCliffs.crystalPts) { const g = new T.PlaneGeometry(6, 6).rotateX(-Math.PI / 2); g.translate(p.x, hh + HALL.outer + LIFT, p.z); gs.push(g); }
  if (gs.length) { const cg = new T.Mesh(mergeGeometries(gs), onFloor(new T.MeshBasicMaterial({ map: gt, color: new T.Color('#5fffe0').multiplyScalar(0.4), transparent: true, blending: T.AdditiveBlending }))); cg.renderOrder = 2; hallGlow.add(cg); }
  const fm = new T.SpriteMaterial({ map: gt, color: '#1d3a40', transparent: true, opacity: 0.5, depthWrite: false });
  for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2 + 0.3, sp = new T.Sprite(fm); sp.position.set(h9.x + Math.cos(a) * 36, hh + 5, -(h9.y + Math.sin(a) * 36)); sp.scale.set(22, 12, 1); hallGlow.add(sp); }
}
// 石廳：水晶柱上的光暈（加色，HDR 色值供泛光抓取）
{
  const halo = new T.Points(new T.BufferGeometry().setFromPoints(hallCliffs.crystalPts), new T.PointsMaterial({ size: 4, map: glowTexture(), color: new T.Color(0.5, 1.0, 0.85).multiplyScalar(2.2), transparent: true, opacity: 0.4, depthWrite: false, blending: T.AdditiveBlending }));
  halo.name = 'hall-crystal-halos'; scene.add(halo); pieces[pieces.length - 2].list.push(halo);
}
const mist = buildMist(scene);
const backFog = new T.Sprite(new T.SpriteMaterial({ map: glowTexture(), color: '#dfe8ee', transparent: true, opacity: 0.42, depthWrite: false }));
backFog.scale.set(13, 10, 1); backFog.visible = false; backFog.name = 'treefolk-backfog'; scene.add(backFog);
// 湖面月光帶：水面上一條朝月亮方位延伸的加色長片，橫向碎紋隨時間滑動（夜晚、湖畔才顯示）
const moonStreak = (() => {
  const c = document.createElement('canvas'); c.width = 64; c.height = 512; const x = c.getContext('2d');
  for (let i = 0; i < 260; i++) { const y = Math.random() * 512, w = 6 + Math.random() * 40 * (1 - y / 700); x.fillStyle = `rgba(220,235,255,${0.25 + Math.random() * 0.6})`; x.fillRect(32 - w / 2 + (Math.random() - 0.5) * 10, y, w, 1 + Math.random() * 2); }
  const fade = x.createLinearGradient(0, 0, 64, 0); fade.addColorStop(0, 'rgba(0,0,0,1)'); fade.addColorStop(0.5, 'rgba(0,0,0,0)'); fade.addColorStop(1, 'rgba(0,0,0,1)');
  x.globalCompositeOperation = 'destination-out'; x.fillStyle = fade; x.fillRect(0, 0, 64, 512);
  const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.wrapT = T.RepeatWrapping;
  const m = new T.Mesh(new T.PlaneGeometry(12, 220).rotateX(-Math.PI / 2).translate(0, 0, -110), new T.MeshBasicMaterial({ map: t, color: new T.Color(0.8, 0.9, 1.1), transparent: true, depthWrite: false, blending: T.AdditiveBlending, fog: false }));
  m.name = 'moon-streak'; m.visible = false; m.renderOrder = 2; scene.add(m);
  return m;
})();
const zones = buildZones(scene, collider);
const cave = buildCave(scene, collider, env.ground, terrain.userData.cut);
solidify(scene, collider, blds.placed.filter((b) => b.kind !== 'grotto'), () => new T.Matrix4()); // 魔物擺放之前
const flowers = new LanternFlowers(scene, field, lowSpec, collider);
pieces.push({ at: [QSPOTS.flowers.x, QSPOTS.flowers.y], r: 90, list: flowers.quest.all });
for (const [x, y] of flowers.quest.holes) GRASS_HOLES.push([x, y, 1.6]);
// 湖畔夜晚螢火：岸邊低空漂浮的月光色光點（一組 Points，頂點著色器飄動，HDR 色供泛光）
const flies = (() => {
  const pts = [], r = (s => () => (s = (s * 16807) % 2147483647) / 2147483647)(4242);
  // 目標卡 lake-night P1：螢火集中在近岸草尖上方（離湖岸 14 公尺內、離地 0.4–1.6 公尺）
  for (const p of flowers.spots || []) { const ld = signedDist(p.x, p.y, LAKE); if (ld > 0 && ld < 14 && r() < 0.55) pts.push(new T.Vector3(p.x + (r() - 0.5) * 5, heightAt(p.x, p.y) + 0.4 + r() * 1.2, -p.y + (r() - 0.5) * 5)); }
  if (!pts.length) for (let i = 0; i < 180; i++) { const x = NODES[4].x + (r() - 0.5) * 120, y = NODES[4].y + (r() - 0.5) * 120; pts.push(new T.Vector3(x, Math.max(heightAt(x, y), WATER_LEVEL) + 0.6 + r() * 2.2, -y)); }
  const m = new T.PointsMaterial({ size: 0.9, map: glowTexture(), color: new T.Color('#cfe8ff').multiplyScalar(3), transparent: true, depthWrite: false, blending: T.AdditiveBlending });
  m.userData.t = { value: 0 };
  m.onBeforeCompile = (sh) => { sh.uniforms.uT = m.userData.t; sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uT;').replace('#include <begin_vertex>', '#include <begin_vertex>\nfloat ph = position.x * 1.7 + position.z * 1.3;\ntransformed += vec3(sin(uT * 0.6 + ph), sin(uT * 0.9 + ph * 1.3) * 0.5, cos(uT * 0.5 + ph)) * 0.8;'); };
  const p = new T.Points(new T.BufferGeometry().setFromPoints(pts.slice(0, lowSpec ? 120 : 260)), m); p.name = 'fireflies'; p.visible = false; scene.add(p);
  return p;
})();
pieces.find((p) => p.list.includes(hallSet.meshes[0])).list.push(cave.swirl); // 石廳的漩渦跟石廳一起顯示
const street = []; // 街邊燈籠、藤籃與花：跟其他小道具用同一個可見距離（手機）
const small = []; // 霧林道的樹根與路樁：140 公尺外只剩兩三個像素又隔著霧，不畫（手機）
// 桌機：小道具照材質與區域合併，碰撞已經量好。手機：橫跨整層或圍著廣場一圈的網格分塊，讓鏡頭外的部分不畫
if (!lowSpec) {
  mergeByNode(scene, [props.meshes], NODES, 'props', { tint: true, pick: /^prop:(?!shore_stones|rock_slab)/ }); // 沿湖岸排開的石頭照舊分格
  mergeByNode(scene, pieces.map((p) => p.list), NODES, 'rims', { pick: /^(hedge|curb|plaza-rock):/ });
} else {
  for (const m of [...routes.children]) chunk(m, 150);
  const ring = /^(p2-curb|hedge:|plaza-beds$)/;
  for (const p of pieces) p.list = p.list.map((m) => {
    if (/^(roots|shroud-posts)$/.test(m.name)) { const g = chunk(m, 60); small.push(g); return g; }
    if (/^(p2-lantern|p2-basket|street-flowers)$/.test(m.name)) { const g = chunk(m, 24); street.push(g); return g; }
    return ring.test(m.name) ? chunk(m, 24) : m;
  });
}
const smallCull = new FogCull(small), streetCull = new FogCull(street);
const fogCull = new FogCull([routes, flowers.reflect, ...zones.meshes]);
const farBuildings = lowSpec && !params.has('nofar') ? new FarBuildings(blds.placed.map((b) => b.g), await need('./models/far-tris.json', json)) : null;
let farFolk = null;
const foes = new Foes(scene, gl, collider, lowSpec);
for (const f of foes.list) if (f.kind === 'mushroom' || f.kind === 'treefolk') GRASS_HOLES.push([f.hx, f.hy, f.kind === 'treefolk' ? 4 : 3.2]); // maze/shroud：樹人腳下也壓草
trees.shadeBehind(foes.list.filter((f) => f.kind === 'treefolk'));
const boss = new Boss(scene, gl, collider);
// 雙面透明材質預設會分背面、正面兩次繪製；卡片類不需要，改單次（城鎮街景省下十餘次繪製呼叫）
scene.traverse((o) => { for (const m of [].concat(o.material || [])) if (m.side === T.DoubleSide && m.transparent) m.forceSinglePass = true; });
const buildMs = performance.now() - t0;

// 存檔：Boss 戰進行中的變動等戰鬥結束才寫入（save.js）；載入完成前的提示留到畫面出現再顯示
const live = { fight: null, hud: null };
const store = await openFloorSave({ hold: () => !!live.fight?.bossBusy, notify: (text) => live.hud?.flash(text) });
addEventListener('storage', (e) => { if (e.key === FILE.saveKey) store.check(); });
addEventListener('pagehide', () => store.flush());
document.addEventListener('visibilitychange', () => { if (document.hidden) store.flush(); });

// 玩家：簡化人形（黑色長外套＋背劍）
const player = new T.Group();
{ const b = blobShadow(1.7); b.material = b.material.clone(); b.material.opacity = 0.58; const c = blobShadow(0.75); c.material = b.material.clone(); c.material.opacity = 0.5; c.position.y = 0.23; c.renderOrder = 2; player.add(b, c); } // 人物腳下接觸影：外圈中淡、腳底深核（不浮也不成黑洞）
const playerRim = { value: 0 };
{
  // 身體各部位合併為單一頂點色網格（省繪製呼叫）
  const kit = new Kit();
  kit.add(new T.CapsuleGeometry(0.34, 0.9, 4, 8), '#23262e', 0, 0.95, 0);
  kit.add(new T.SphereGeometry(0.24, 12, 8), '#f0d2b8', 0, 1.75, 0);
  kit.add(new T.SphereGeometry(0.26, 12, 8, 0, 6.3, 0, 1.7), '#1b1b22', 0, 1.8, 0);
  kit.add(new T.ConeGeometry(0.46, 0.7, 8, 1, true), '#23262e', 0, 0.55, 0);
  const bodyMat = new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide });
  // 目標卡 lake-night P0：夜晚肩線冷色亮邊（Fresnel 加在自發光）
  bodyMat.userData.rim = playerRim;
  bodyMat.onBeforeCompile = (sh) => { sh.uniforms.uRim = bodyMat.userData.rim; sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uRim;').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\nfloat fr = pow(1.0 - abs(dot(normalize(vNormal), normalize(vViewPosition))), 4.0) * smoothstep(0.0, 0.6, normalize(vNormal).y + 0.3);\ntotalEmissiveRadiance += vec3(0.35, 0.6, 1.0) * fr * uRim;'); };
  const body = kit.mesh(bodyMat);
  // 劍掛在右肩樞紐，揮劍時轉動樞紐；rig 供迴旋與翻滾
  const sword = new T.Mesh(new T.BoxGeometry(0.06, 1.1, 0.14), new T.MeshLambertMaterial({ color: '#cfd8e6' }));
  sword.position.set(0, 0.62, 0);
  const pivot = new T.Group(); pivot.position.set(0.36, 1.3, 0.1); pivot.add(sword);
  const rig = new T.Group(); rig.add(body, pivot);
  player.add(rig); player.userData.pivot = pivot; player.userData.rig = rig;
}
scene.add(player);
// 正式角色：沿用第 24 層的英雄模型（hero.js）；載入失敗時保留上面的簡化人形
// 主角預設桐人，可切換亞絲娜、有紀（Tab 依序、Shift+1/2/3 指定、選單「主角」鈕、手機共用介面的隊伍頭像）；預設開啟（桌機 hero_kirito.glb，手機 hero_kirito_phone.glb）；?hero=off 退回簡化人形
await loading.next('主角');
const hero = params.get('hero') === 'off' ? null : await createHero(player, { low: lowSpec, prefer: params.get('hero') || store.getItem(KEYS.hero) || 'kirito', before: (holder) => rest?.bring(holder), cancel: (holder) => rest?.drop(holder) }).catch((e) => { console.warn('hero', e); return null; });
if (hero) player.userData.rig.visible = false;

const state = { x: 0, y: 14, yaw: Math.PI, camYaw: Math.PI, pitch: 0.32, dist: 9, night: false, lastNode: 'nidrat' };
const keys = new Set();
const hud = new Hud({ onTravel: (n) => travel(n), store });

const quest = new Quest(store);
const music = new Music(document.getElementById('mutebtn'), store);
const ok = (x, y) => walkable(x, y) && !collider.blocked(x, y, 0.4);
const step = (nx, ny) => ok(nx, ny) && canClimb(state.x, state.y, nx, ny);
// 保險：不管什麼原因站在東西裡（街坊換位置、讀檔），一移動就慢慢滑到最近能站的地方，鏡頭才不會跟著跳。機關轉動時當下就讓開（story.onShift）
function wayOut() { // 站不住時該去哪裡：落在機關房主槽裡就上岸，其他地方找最近的空位
  const { x, y } = state; if (ok(x, y)) return null;
  const to = story.channel.bank(x, y); return to && ok(to.x, to.y) ? to : nearestFree(x, y, ok);
}
function unstick(dt) {
  const to = wayOut(); if (!to) return;
  const k = Math.min(1, 6 * dt / Math.hypot(to.x - state.x, to.y - state.y)); state.x += (to.x - state.x) * k; state.y += (to.y - state.y) * k;
}
function tryMove(nx, ny) {
  if (step(nx, ny)) { state.x = nx; state.y = ny; }
  else if (step(nx, state.y)) state.x = nx;
  else if (step(state.x, ny)) state.y = ny;
}
// 翻滾時劍放平，伸出約 1.5 公尺：滾動方向（turn 度，左為正）的右邊沒有空間就回報
const tight = (turn) => { const a = state.yaw - turn * Math.PI / 180 + Math.PI / 2; return [0.7, 1, 1.3, 1.55].some((r) => collider.blocked(state.x + Math.sin(a) * r, state.y + Math.cos(a) * r, 0.05)); };
// 腳下的高度，以及身體朝向（turn 度，左為正）前後 0.7 公尺的坡度：在斜坡上翻滾時身體跟著傾斜。只有一邊高低不同是台階邊緣，不算斜坡
const slope = (turn) => { const a = state.yaw - turn * Math.PI / 180, x = Math.sin(a) * 0.7, y = Math.cos(a) * 0.7; const h = groundAt(state.x, state.y), up = groundAt(state.x + x, state.y + y) - h, down = h - groundAt(state.x - x, state.y - y); return up * down > 0 ? Math.max(-0.6, Math.min(0.6, (up + down) / 1.4)) : 0; };
let hallDim = 0;
const fight = new Fight({ scene, camera, foes, boss, player, state, hud, music, quest, lowSpec, tryMove, heading: moveAngle,
  onRespawn: () => { potions?.stop(); const n = standUp(state.lastNode); travel(n); hud.flash(`在 ${n.short} 重新站起`); },
  onBossDefeated: () => { hud.discovered.add('hall'); } });
if (quest.flag('flag_f085_trihead_defeated')) fight.setDefeated();
live.fight = fight; fight.exp = fight.expFrom = loadExp(store); let savedExp = fight.exp;
// 共用打擊手感（docs/shared/feel，來源第 24 層）：命中與受擊的鏡頭晃動、手機震動
const still = matchMedia('(prefers-reduced-motion: reduce)');
const feel = createFeel({ vibrate: browserVibrate(), reducedMotion: still.matches });
{ const own = fight.pop.bind(fight); fight.pop = (text, wp, cls = '') => { if (cls === 'hurt') feel.emit('hurt'); else if ((cls === '' || cls === 'crit') && /\d/.test(text)) feel.landed({ crit: cls === 'crit' }); return own(text, wp, cls); }; }
// 角色動作跟著戰鬥：攻擊、劍技、翻滾
// 劍技名稱跟著目前角色（數值仍是 combat.js 的 arc／leap）
if (hero) { const own = fight.pc.skill.bind(fight.pc); fight.pc.skill = (id) => { const s = own(id); return s && { ...s, name: hero.skillName(id) || s.name }; }; }
if (hero) for (const [k, run] of [['attack', () => hero.attack()], ['skill', (id) => hero.attack(id)], ['dodge', () => hero.dodge()]]) {
  const own = fight[k].bind(fight); fight[k] = (...a) => { const ok = own(...a); if (ok) run(...a); return ok; };
}
// 夜晚與石廳裡人物的臉仍看得清楚，魔物有冷色輪廓（共用 people-light）；主角換人時同樣套用
for (const f of foes.list) f.g.traverse((o) => { if (o.isMesh) lightBeast(o.material); });
fight.useElites(fieldElites({ store, want: params.get('elites') })); // 「名字 [菁英]」，每次出現時擲一次（elites.js）
const farHero = lowSpec && new FarHero();
const heroes = hero ? hero.party().map((p) => ({ id: p.id, holder: null })) : []; // 給 rest.js：沒在場上的人不佔顯示卡
if (hero) for (const p of hero.party()) hero.loaded(p.id).then((h) => { heroes.find((o) => o.id === p.id).holder = h.holder; lightLead(h.holder); farHero && farHero.add(h.holder); }).catch(() => {});
// 音速衝擊鍵（L）的特寫：先停住戰鬥、喊出招式名，再出招（burst.js，共用 docs/shared/burst）
const burst = hero ? createHeroBurst({ chief: { view: () => entrance.view() }, fight, hero, foes, boss, state, collider, heightAt: groundAt, canvas: renderer.domElement }) : null;
const entrance = createBossEntrance({ fight, boss, state, top: (x, y) => Math.max(meshTop(x, y), groundAt(x, y)), win: window });
// 手機的石廳沒有桌機那兩盞點光，首領近看幾乎全黑：特寫時把現有的日光移到鏡頭上方當正面光，結束就還原顏色（位置與強度本來就每幀重算）。只改數值，不多一盞燈、不重編著色器
const CHIEF_LIGHT = { sun: 1.7, sunColor: new T.Color('#a4e8c4'), hemi: 1.4, sky: new T.Color('#a0d0c8'), ground: new T.Color('#3f8a68') }, lit = [sun.color, hemi.color, hemi.groundColor];
let usual = null;
function chiefLight(on) {
  if (!on) { usual?.forEach((c, i) => lit[i].copy(c)); usual = null; return; }
  const at = boss.g.position, L = CHIEF_LIGHT;
  usual ??= lit.map((c) => c.clone());
  sun.color.copy(L.sunColor); hemi.color.copy(L.sky); hemi.groundColor.copy(L.ground); sun.intensity = L.sun; hemi.intensity = L.hemi;
  sun.target.position.set(at.x, at.y + 9, at.z); sun.position.set(camera.position.x, at.y + 18, camera.position.z);
}
const cutting = () => entrance.entering || !!burst?.cutting; // 任一種特寫播放中：戰鬥與主角停住
// 翻滾的起步、背著地與起身：各一次腳步聲與少量塵土或水花。每次 [走到幾成、幾團]
const bladeLight = hero && createBladeLight({ scene, camera, low: lowSpec, calm: still.matches, onCut: (heavy, thrust) => sfx.strike.swing(hero.id, heavy, thrust) }); // 劍光與斬痕（blade-light.js，共用 sword-trail）
if (hero) fight.onCut = (p, dx, dz, heavy) => bladeLight.hit(new T.Vector3(p.x, p.y, p.z), dx, dz, hero.id, heavy);
const rollDust = createRollDust(T, scene, { calm: still.matches }), CONTACTS = [[0, 3], [0.3, 4], [0.77, 3]];
let rolledTo = 0;
function rollContacts(ph) {
  const now = fight.roll?.share ?? 0;
  for (const [at, n] of CONTACTS) if (now > at && rolledTo <= at) {
    const kind = stepAt(state.x, state.y, state.lastNode || 'nidrat');
    sfx.play(kind);
    rollDust.puff([state.x, ph, -state.y], [0, 0], n, { 'step-water': 'water', 'step-stone': 'stone' }[kind] ?? 'mud');
  }
  rolledTo = now;
}
const gear = (await glb.loadAsync(gearFile)).scene;
// 室內暗：加一點自己的亮度，木板與銅件才看得出來
gear.traverse((o) => { if (o.isMesh) { o.material = new T.MeshLambertMaterial({ map: o.material.map, emissive: '#ffffff', emissiveMap: o.material.map, emissiveIntensity: 0.3 }); o.receiveShadow = true; o.castShadow = !lowSpec; } });
const story = new Story({ gear, scene, quest, hud, collider, state, lowSpec, onTravel: (id) => travel(NODES.find((n) => n.id === id)), fight });
story.onShift = () => { const to = wayOut(); if (to) Object.assign(state, to); };
await loading.next('街坊');
await story.loadNpcs();
for (const n of [...Object.values(story.npcs), ...story.folk]) lightPeople(n.g);
story.onArrive = (n) => lightPeople(n.g);
// 街上走動的人（townsfolk.js，共用 town-life）；拍照時先離場
const townsfolk = createTownsfolk({ scene, camera, glb, collider, ground: groundAt, low: lowSpec, shown: () => !photo?.busy });
const standing = [...Object.values(story.npcs), ...story.folk].map((n) => ({ get x() { return n.g.position.x; }, get y() { return -n.g.position.z; } }));
const weather = createWeather({ scene, camera, low: lowSpec, want: params.get('weather') });
// 目前任務目標的暖色描邊（共用 outline，和第 24 層相同）：機關房的導板與拉桿，和湖畔的四株藍花。花用淡藍白的細線，只描花鈴，遠看才是藍花
const goalGlow = createTargetOutline(T, mergeVertices, { plate: [story.sl.plate], lever: [story.sl.arm] }), flowerGlow = createTargetOutline(T, mergeVertices, flowers.quest.bells, { color: 0xd8f0ff, width: lowSpec ? 1 : 2 });
const sfx = new Sfx(music);
startSound(music, sfx);
fight.sfx = sfx; story.sfx = sfx;
const bag0 = createBag(store);
// 拾取同時解鎖圖鑑物品
const bag = { ...bag0, add: (item, n) => { const ok = bag0.add(item, n); if (ok && codexKindOf(item)) quest.unlock(codexKindOf(item), item); return ok; } };
for (const it of bag0.list()) if (codexKindOf(it.id)) quest.unlock(codexKindOf(it.id), it.id);
for (const id of hud.discovered) quest.unlock('zones', id);
if (quest.flag('flag_f085_trihead_defeated')) quest.unlock('monsters', 'boss');
const loot = new Loot(scene, { bag, sfx, hud, heightAt: groundAt });
fight.onDrop = (kind, x, y, elite) => loot.drop(rollDrops(kind, Math.random, elite), x, y);
fight.onBossDrop = () => { wallet.add(BOSS_COL); const l = rollDrops('boss'); for (const d of l) bag.add(d.item, d.n); if (l.length) sfx.play('pickup'); return l.map((d) => ({ ...d, name: ITEMS[d.item].name })); };
const journal = new Journal(quest, sfx, bag, new SavePanel(store, { busy: () => fight.bossBusy }));
const wallet = createWallet(store);
const tutorialLock = createTutorialLock(store, bag);
const shop = createVendorShop({ bag, wallet, store, lock: tutorialLock });
const tools = createTools({ bag, store });
const shopUI = new ShopUI({ shop, bag, wallet, sfx, tools, onClose: (l) => { if (l) hud.flash(`商販：${l[1]}`); } });
story.onShop = () => shopUI.toggle(true);
// 生活技能：共用小遊戲存在時才放採集點（功能檢查見 life.js）
const life = new Life(scene, { bag, hud, sfx, state, quest, names: (id) => itemInfo(id)?.name || id, tools,
  teach: () => quest.teachHints(), onResult: (kind, r) => { const s = quest.lifeResult(kind, r); if (s) { hud.flash('支線進度更新'); story.paintTracker?.(); } } });
// 入門支線的物品往來：接取時領教學材料、交付時交出成品、完成時領工具（已有同款不補耐久）
const sylvern = new Sylvern({ scene, quest, hud, state, lowSpec, sfx, music });
story.onSylvern = (k) => { if (k === 'leave') story.afterClose = () => sylvern.leave(); };
// R24 旅店：收費、HP 回滿、藥水效果結束、存檔，並把倒下後的復活點設在主城
hud.goals = () => { const g = story.target(); return [...(g ? [{ x: g.x, y: g.y }] : []), ...sideGoals(quest, life.spots, state)]; };
hud.goalLine = () => (quest.step.id === 'done' ? '' : `${quest.step.goal}（${quest.step.where}）`);
hud.pois = () => minimapPois(quest); // R25：小地圖標記（任務人物兼生活技能老師、希爾文棲架、商販、旅店）
quest.innRest = () => {
  if (fight.pc.hp >= PLAYER.hp) return 'full';
  if (wallet.col() < INN_PRICE) return 'poor';
  wallet.add(-INN_PRICE); fight.pc.hp = PLAYER.hp; potions?.stop(); state.lastNode = 'nidrat'; quest.save(); return 'ok';
};
story.onEffects = (r) => {
  if (r.rest) { sfx.play('pickup'); hud.flash('旅店：HP 回滿，已存檔'); }
  for (const id of r.give || []) { bag.add(id, 1); tutorialLock.add(id); }
  if (r.take) bag.remove(r.take, 1);
  if (r.reward && bag.count(r.reward) < 1) { bag.add(r.reward, 1); const k = toolOf(r.reward); if (k) tools.gained(k); }
};
// 藥水：數字鍵 1／2、手機「藥」鍵、背包「使用」
const potions = createPotions({ bag, pc: fight.pc, maxHp: PLAYER.hp, ctx: () => ({ talking: story.open, minigame: life.open }) });
const usePotion = (kind) => { if (!kind) { hud.flash('背包裡沒有藥水'); return { ok: false, reason: 'none' }; } const r = potions.use(kind); hud.flash(r.msg); if (r.ok) sfx.play('pickup'); return r; };
journal.extra = (id) => { const k = toolOf(id); if (k) return `<small class="dur">${tools.label(k)}${tools.broken(k) ? '（損壞）' : ''}</small>`;
  const pk = Object.keys(POTIONS).find((q) => POTIONS[q].id === id); return pk ? `<button class="use" data-use="${pk}">使用</button>` : ''; };
journal.onUse = (k) => usePotion(k);
const potionBtn = document.getElementById('b-potion'), potionN = document.getElementById('potion-n');
const lifeSpots = (() => {
  const N = Object.fromEntries(NODES.map((n) => [n.id, n])), out = [];
  for (const [x, y] of [[153, 782], [159, 830], [171, 896]]) out.push({ kind: 'fishing', zone: 'lake', x, y });
  zones.troughs.forEach((tr, k) => out.push({ kind: 'fishing', zone: 'passage', x: tr.x + (k ? 1.6 : -1.6), y: tr.y0 + 30 + k * 18 }));
  const cv = (a, off) => { const g = N.grotto, s = N.sluice, L = Math.hypot(s.x - g.x, s.y - g.y), ux = (s.x - g.x) / L, uy = (s.y - g.y) / L; return { x: g.x + ux * a * L - uy * off, y: g.y + uy * a * L + ux * off }; };
  const ridge = () => quest.flag('flag_f085_ridge_open');
  // 石窟水道：台階細流下的水潭（石脊固定後開放；機關房主槽旁沒有可站的水邊，只放一處）
  const st = grottoSet.meshes.find((m) => m.name === 'grotto-stream');
  if (st) {
    st.updateMatrixWorld();
    for (const [lx, lz] of [[2.3 * 1.35 - 1.2, -4]]) { const v = new T.Vector3(lx, 0, lz).applyMatrix4(st.matrixWorld); out.push({ kind: 'fishing', zone: 'grotto', x: v.x, y: -v.z, gate: ridge }); }
  }
  LIFE_DATA.ores.map((o) => o.id).forEach((id, i) => out.push({ kind: 'mining', ore: id, ...cv(0.08 + i * 0.17, i % 2 ? 5 : -5) }));
  for (const [z, pts] of [['shroud', [[-20, 10], [0, -10], [20, -40]]], ['bounty', [[10, 20], [20, -30], [30, -20]]]]) for (const [dx, dy] of pts) out.push({ kind: 'herbs', zone: z, x: N[z].x + dx, y: N[z].y + dy });
  out.push({ kind: 'alchemy', x: -38, y: 54 });
  return out;
})();
life.init(lifeSpots).then((on) => { life.ready = on; });
document.getElementById('closelife').onclick = () => life.close();
const subEl = document.getElementById('subtitle');
const bossLines = new BossLines({ show: (l) => { subEl.classList.toggle('on', !!l); if (l) { subEl.querySelector('b').textContent = l.speaker; subEl.querySelector('span').textContent = l.text; hud.layout.update(true); } } });
fight.lines = bossLines;
let lifePrompt = false;
let returnSeen = store.getItem(KEYS.returnSeen) === '1';
let stepPhase = 0;
const TALL = new Set(['cliff', 'ruin', 'grotto']);
let camRoom = 99, camNear = 99;
const wallView = createWallView(), LENS = camera.fov;
const hallView = createHallView({ camera, state, fight, boss, collider, ground: groundAt }); // 首領戰的鏡頭與介面
const foot = { x: 1e9, y: 0, h: 0, off: 0 };

// 倒下或重新整理之後從哪裡站起來：石廳退到前一站
function standUp(id) { return NODES.find((n) => n.id === (id === 'hall' ? 'sluice' : id)) || NODES[0]; }
let dark = ''; // 傳送的黑幕底下：先把那一區的貼圖放回顯示卡，再畫第一個畫面
function travel(n) {
  const to = landing(n); dark = 'new';
  state.x = to.x; state.y = to.y; state.yaw = state.camYaw = to.yaw;
  hud.flash(`傳送至　${n.name}`);
  // 傳送淡入：遮住樹木分幀重建與草塊生成
  const fd = document.getElementById('fade'); fd.classList.add('cut'); const lift = () => (dark ? requestAnimationFrame(lift) : fd.classList.remove('cut')); requestAnimationFrame(() => requestAnimationFrame(lift));
}

const start = params.get('node');
if (params.has('all')) NODES.forEach((n) => hud.discovered.add(n.id));
if (start) { const n = NODES.find((m) => m.id === start || String(m.n) === start); if (n) { hud.discovered.add(n.id); travel(n); } }
else { const n = standUp(store.getItem(KEYS.place)); if (n !== NODES[0]) { travel(n); hud.flash(`從 ${n.short} 繼續`); } } // 重新整理後接著玩：回到上次去過的地方

// R29 分區調色表：tint 乘色、sat 彩度、con 對比、vig 暗角、hemi／sun 光強倍率；r 為影響半徑
const GRADES = [
  { id: 'lake', night: true, r: 160, tint: [0.86, 0.98, 1.12], sat: 0.86, con: 1.0, vig: 0.6, hemi: 1.0, sun: 1.5 },
  { id: 'sluice', r: 60, tint: [0.9, 0.96, 1.1], sat: 0.85, con: 1.05, vig: 0.5, hemi: 1.0, sun: 0.9 },
  { id: 'grotto', night: true, r: 60, tint: [0.93, 0.98, 1.05], sat: 0.86, con: 1, vig: 0.6, hemi: 1.4, sun: 1.3 }, // 石窟與迴廊的夜晚：岩壁與地面提亮一點，主角才襯得出來
  { id: 'passage', night: true, r: 120, tint: [0.97, 1.0, 1.02], sat: 0.9, con: 1, vig: 0.6, hemi: 1.3, sun: 1.3 },
  { id: 'grotto', night: false, r: 60, tint: [0.93, 0.98, 1.05], sat: 0.86, con: 1.05, vig: 0.7, hemi: 0.9, sun: 0.95 },
  { id: 'maze', night: true, sky: [0.62, 0.92, 1.45], r: 120, tint: [0.98, 1.0, 1.04], sat: 1.05, con: 1, vig: 0.6, hemi: 1.9, sun: 1.7 }, // 樹下的夜晚：地面提亮，黑衣才襯得出來
  { id: 'bounty', night: true, r: 140, tint: [0.98, 1.0, 1.02], sat: 0.87, con: 1, vig: 0.6, hemi: 1.5, sun: 1.5 },
  { id: 'maze', night: false, sky: [0.62, 0.92, 1.45], r: 120, tint: [0.98, 1.0, 1.04], sat: 1.05, con: 1.1, vig: 0.7, hemi: 0.8, sun: 1.15 },
  { id: 'bounty', night: false, r: 140, tint: [0.98, 1.0, 0.97], sat: 0.87, con: 1.06, vig: 0.7, hemi: 0.88, sun: 1.0 },
  { id: 'passage', night: false, r: 120, tint: [0.97, 1.0, 1.02], sat: 0.9, con: 1.05, vig: 0.65, hemi: 0.92, sun: 1.0 },
  { id: 'nidrat', night: false, r: 140, tint: [1, 1, 0.98], sat: 0.93, con: 1.04, vig: 0.6, hemi: 0.94, sun: 1.0 },
];

// 日夜
function setNight(on) {
  state.night = on;
  document.body.classList.toggle('night', on);
  document.getElementById('nightbtn').setAttribute('aria-pressed', String(on));
  if (on) {
    // 目標卡 lake-night P0：遠林沉進夜霧、岸邊草地偏藍綠
    scene.fog.color.set('#122a44'); scene.fog.near = 22; scene.fog.far = FAR * 0.5;
    hemi.color.set('#78a6d2'); hemi.groundColor.set('#1c4a48'); hemi.intensity = 1.0; sun.color.set('#9fb8ff'); sun.intensity = 0.45;
    mist.lakeMat.opacity = 0.62; shoreMist.visible = true;
    for (const k of trees.kinds) for (const im of [...k.far, ...k.near]) { const m = im.material; m.userData.base ??= m.color.clone(); m.color.copy(m.userData.base).multiplyScalar(k.far.includes(im) ? 0.5 : 0.62); } // 目標卡 lake-night：遠近樹都壓暗，岸線與花光跳出來 // 目標卡 lake-night P0：遠樹壓暗，岸線跳出來
  } else {
    for (const k of trees.kinds) for (const im of [...k.far, ...k.near]) if (im.material.userData.base) im.material.color.copy(im.material.userData.base);
    scene.fog.color.set('#cfe2ee'); scene.fog.near = 110; scene.fog.far = FAR;
    hemi.color.set('#d8ecff'); hemi.groundColor.set('#6e7a40'); hemi.intensity = 1.25; sun.color.set('#ffeccc'); sun.intensity = 2.9;
    mist.lakeMat.opacity = 0.12; shoreMist.visible = false;
  }
  skyset.setNight(on);
  moon.visible = on;
  water.userData.uni.uNight.value = on ? 1 : 0; water.userData.uni.uSky.value.set(on ? '#1d3b66' : '#bfe0f2').multiplyScalar(on ? 0.1 / 0.15 : 0.6); // 共用材質天色係數 mix(1, .15)，換算回原本 mix(.6, .1)
  lamps.night = on; flowers.night = on;
  playerRim.value = on ? 1.3 : 0;
}
setNight((params.get('night') ?? store.getItem(KEYS.night)) === '1');
const toggleNight = () => { setNight(!state.night); store.setItem(KEYS.night, state.night ? '1' : '0'); };
document.getElementById('nightbtn').onclick = toggleNight;

// 輸入
addEventListener('keydown', (e) => {
  if (/^(INPUT|TEXTAREA)$/.test(e.target.tagName)) return;
  keys.add(e.code);
  if (photo?.busy) return; // 合照期間：P 與預覽按鈕由合照模組處理
  if (e.code === 'KeyO' && !e.repeat) journal.toggle();
  if (e.code === 'KeyM') hud.toggleMap();
  if (e.code === 'KeyN') toggleNight();
  if (e.code === 'Escape') { hud.toggleMap(false); if (journal.open) journal.toggle(false); if (shopUI.open) shopUI.toggle(false); if (life.open) life.close(); }
  if (params.has('debug') && e.code === 'KeyH') {
    // 除錯：交戰中直接破壞右頭；未交戰時只切換顯示
    if (fight.tri.engaged && !fight.tri.dead && !fight.tri.heads.R.broken) fight.bossResult(fight.tri.damage(fight.tri.heads.R.hp / 1.2 + 1, 'R'));
    else hud.flash(boss.toggleRightHead() ? '右頭重生（RegrowRight）' : '右頭已斷（除錯：H）');
  }
  if (e.repeat) return;
  if (life.open || shopUI.open) return;
  if (story.open) {
    if (e.code === 'Enter' || e.code === 'KeyE' || e.code === 'Space') story.next();
    if (e.code === 'Escape') story.skip();
    const d = /^Digit([1-9])$/.exec(e.code); if (d && story.choice) story.pick(+d[1] - 1);
    return;
  }
  if (e.code === 'KeyE' && !story.interact() && life.near) life.start();
  // 1、2 是藥水；切換主角用 Tab 依序，或 Shift+1/2/3 指定
  const pick = /^Digit([1-3])$/.exec(e.code);
  if (pick && e.shiftKey) { switchHero(+pick[1]); return; }
  if (e.code === 'Tab' && hero) { e.preventDefault(); switchHero(0); return; }
  if (e.code === 'Digit1') usePotion('dew');
  if (e.code === 'Digit2') usePotion('amber');
  if (e.code === 'KeyJ') fight.attack();
  if (e.code === 'KeyK') fight.skill('arc');
  if (e.code === 'KeyL') fight.skill('leap');
  if (e.code === 'Space') { fight.dodge(moveAngle()); e.preventDefault(); }
  if (e.code === 'KeyQ') fight.guard(true);
});
addEventListener('keyup', (e) => { keys.delete(e.code); if (e.code === 'KeyQ') fight.guard(false); });
addEventListener('blur', () => { keys.clear(); fight.guard(false); });
// 觸控動作鍵
const tap = (id, fn) => document.getElementById(id).addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); fn(); });
tap('b-attack', () => fight.attack());
tap('b-arc', () => fight.skill('arc'));
document.getElementById('herobtn').onclick = () => switchHero(0);
tap('b-leap', () => fight.skill('leap'));
tap('b-dodge', () => fight.dodge(moveAngle()));
const use = () => { if (life.open) return; if (story.open || story.near) return story.interact(); if (life.near) life.start(); };
tap('b-use', use);
tap('b-potion', () => usePotion(potions.pick()));
document.getElementById('prompt').onclick = use;
tap('b-guard', () => fight.guard(true));
for (const ev of ['pointerup', 'pointercancel', 'pointerleave']) document.getElementById('b-guard').addEventListener(ev, () => fight.guard(false));
// 介面：預設是和第 24 層同一套共用外框（hud-frame.js）；?hud=shared 改用共用觸控介面 aincrad-hud，和第 24 層一樣
const shud = params.get('hud') === 'shared' ? await createSharedHud({
  attack: () => fight.attack(), skill: (id) => fight.skill(id), select: (slot) => switchHero(slot), dodge: () => fight.dodge(moveAngle()), use: () => (use(), true),
  run: (on) => { runToggle = on; }, fighting: () => !!fight.tri.engaged, menu: () => journal.toggle(),
  look: (dx, dy) => { state.camYaw -= dx * 0.005; state.pitch = Math.max(0.05, Math.min(1.2, state.pitch + dy * 0.004)); } }) : null;
// 切換主角：slot 0 = 下一位。位置、朝向、血量都留在 player／fight，不重設。
function switchHero(slot) {
  if (!hero || fight.pc.dead) return;
  fight.early.drop();
  const p = slot ? hero.select(slot) : hero.cycle();
  p.then(() => {}).catch((e) => hud.flash('角色載入失敗：' + e.message));
}
function heroLabels() {
  if (!hero) return;
  const name = hero.name, arc = hero.skillName('arc'), leap = hero.skillName('leap');
  const btn = document.getElementById('herobtn'); if (btn) btn.firstChild.textContent = '主角 ' + name;
  for (const [id, t] of [['b-arc', arc], ['b-leap', leap]]) { const b = document.getElementById(id); if (b) b.firstChild.textContent = t; }
  const help = document.getElementById('help'); if (help) help.textContent = help.textContent.replace(/K\/L 劍技（[^）]*）|K\/L 劍技/, `K/L 劍技（${arc}／${leap}）`);
  shud?.setHero(hero.party(), { arc, leap });
}
if (hero) { heroLabels(); hero.onChange((id) => { fight.early.drop(); store.setItem(KEYS.hero, id); heroLabels(); hud.flash(`切換主角：${hero.name}`); }); }
let runToggle = false;
const pace = createPace();
const face = attachFrame({
  attack: () => fight.attack(), skill: (id) => fight.skill(id), dodge: () => fight.dodge(moveAngle()), guard: (on) => fight.guard(on), use: () => (use(), true),
  select: (slot) => switchHero(slot), map: (open) => hud.toggleMap(open), night: toggleNight, sound: () => document.getElementById('mutebtn').click(),
  journal: (on) => journal.toggle(on), potion: (k) => usePotion(k),
}, { fight, story, hud, state, hero, journal, bag, potions, wallet, music, debug: params.has('debug') });
if (shud) shud.minimap(document.getElementById('minimapCanvas'));

// 合照（S37 共用模組）：P 或頂列相機鈕；戰鬥中、頭目戰、15 公尺內有敵人時不能拍。
// 面數：手機一個畫面 50,000 面內。同伴用 _phone 模型；加上兩位同伴會超過時（例如流水迴廊）只拍主角一人。
const PHONE_TRIS = 50000;
let photoEstimate = null;
const triOf = (o) => { let n = 0; o?.traverse((m) => { if (m.isMesh && m.geometry) n += (m.geometry.index ? m.geometry.index.count : m.geometry.attributes.position.count) / 3; }); return n; };
const photo = hero ? createFloorPhoto({
  renderer, scene, camera, render: () => post.render(scene, camera), player, hero,
  ground: (x, z) => groundAt(x, -z),
  free: (x, z) => ok(x, -z) && Math.abs(groundAt(x, -z) - player.position.y) < 0.8,
  level: () => (lowSpec ? 'phone' : 'laptop'),
  notify: (text) => hud.flash(text),
  canShoot() {
    if (story.open || hud.open || journal.open || life.open || shopUI.open) return '請先關閉目前的視窗';
    if (burst?.cutting) return '大招特寫中無法合照';
    if (fight.tri.engaged && !fight.tri.dead) return '頭目戰中無法合照';
    let fighting = false, near = false;
    for (const f of fight.foes.list) {
      if (f.st === 'dead' || !f.g.visible) continue;
      const d = Math.hypot(f.x - state.x, f.y - state.y);
      if (f.st !== 'idle' && d < 40) fighting = true;
      if (d < 15) near = true;
    }
    if (fighting || fight.swing) return '戰鬥中無法合照';
    return near ? '附近有敵人，無法合照' : true;
  },
  budget() {
    if (!lowSpec) return true;
    // 估計：在 CPU 上數合照鏡頭會畫的面數（鎮民不算、成批小物件只算鏡頭內 PHOTO_NEAR 公尺的，和拍照時一樣），加上主角與兩位同伴。
    // 合照鏡頭在主控正前方、胸口高、直式 FOV 50；近（半身）遠（全景）各數一次取大的。
    const extra = hero.party().filter((p) => !p.active).reduce((n, p) => n + (photoTris[p.id] ?? 8000), 0) + (photoTris[hero.id] ?? 8000);
    const h = Math.PI - state.yaw, lens = new T.PerspectiveCamera(50, camera.aspect, camera.near, camera.far);
    const view = (d) => {
      lens.position.set(player.position.x + Math.sin(h) * d, player.position.y + 1.4, player.position.z + Math.cos(h) * d);
      lens.lookAt(player.position.x, player.position.y + 1.3, player.position.z);
      return countView(lens);
    };
    const near = view(3.5), far = view(7);
    photoEstimate = { near, far, extra, total: Math.max(near, far) + extra };
    return photoEstimate.total <= PHONE_TRIS ? true : 'solo';
  },
  hideForShot() {
    const hidden = [], moved = [];
    if (boss.g.visible) { boss.g.visible = false; hidden.push(boss.g); }
    // 手機：鎮民拍照期間先離場（第 24 層手機版同樣讓店主退出畫面），騰出兩位同伴的面數。
    // 用 layers 而不是 visible：本層每幀會重設 visible，layers 不受影響。
    if (lowSpec) for (const n of Object.values(story.npcs)) if (n.g) { n.g.traverse((o) => { moved.push([o, o.layers.mask]); o.layers.set(31); }); }
    if (lowSpec) photoTrim.start();
    return () => { hidden.forEach((o) => { o.visible = true; }); moved.forEach(([o, m]) => { o.layers.mask = m; }); photoTrim.stop(); };
  },
  lights: () => [sun],
  floorName: '第 85 層 尼德拉特與清流石窟',
}) : null;
// 手機合照：合照鏡頭固定，成批（instanced）的花草、路緣、燈籠只留鏡頭看得到、PHOTO_NEAR 公尺內的那幾個，結束時還原。
// 每幀依合照鏡頭重排；別的程式自己會改的批次（例如水沫）跳過。
const PHOTO_NEAR = 30;
const photoTrim = (() => {
  let list = [];
  const fr = new T.Frustum(), pm = new T.Matrix4(), m = new T.Matrix4(), p = new T.Vector3(), sp = new T.Sphere();
  return {
    start() {
      list = [];
      scene.traverse((o) => {
        if (!o.isInstancedMesh || !o.visible || o.count < 2) return;
        o.geometry.boundingSphere || o.geometry.computeBoundingSphere();
        list.push({ o, src: o.instanceMatrix.array.slice(), count: o.count, version: o.instanceMatrix.version, r: o.geometry.boundingSphere.radius });
      });
    },
    update() {
      if (!list.length) return;
      camera.updateMatrixWorld(); fr.setFromProjectionMatrix(pm.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
      for (const e of list) {
        const { o } = e, a = o.instanceMatrix.array;
        if (o.instanceMatrix.version !== e.version) { e.skip = true; continue; }
        if (e.skip) continue;
        let k = 0;
        for (let i = 0; i < e.count; i++) {
          m.fromArray(e.src, i * 16).premultiply(o.matrixWorld); p.setFromMatrixPosition(m);
          sp.set(p, e.r * m.getMaxScaleOnAxis());
          if (p.distanceTo(camera.position) > PHOTO_NEAR + sp.radius || !fr.intersectsSphere(sp)) continue;
          for (let j = 0; j < 16; j++) a[k * 16 + j] = e.src[i * 16 + j];
          k++;
        }
        o.count = k; o.instanceMatrix.needsUpdate = true; e.version = o.instanceMatrix.version;
      }
    },
    stop() {
      for (const e of list) { e.o.count = e.count; if (!e.skip) { e.o.instanceMatrix.array.set(e.src); e.o.instanceMatrix.needsUpdate = true; } }
      list = [];
    },
  };
})();
// 這個鏡頭會畫幾個面（同 three.js 的視錐剔除；不算鎮民與玩家，成批小物件照 photoTrim 的規則）
function countView(cam) {
  cam.updateMatrixWorld();
  const fr = new T.Frustum().setFromProjectionMatrix(new T.Matrix4().multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
  const npcs = new Set(Object.values(story.npcs).map((n) => n.g)), m = new T.Matrix4(), p = new T.Vector3(), sp = new T.Sphere();
  let n = 0;
  const walk = (o) => {
    if (!o.visible || o === player || npcs.has(o) || !o.layers.test(cam.layers)) return;
    if ((o.isMesh || o.isPoints) && o.geometry) {
      const g = o.geometry, per = (g.index ? g.index.count : g.attributes.position.count) / (o.isPoints ? 1 : 3);
      if (o.isInstancedMesh) {
        g.boundingSphere || g.computeBoundingSphere();
        for (let i = 0; i < o.count; i++) {
          o.getMatrixAt(i, m); m.premultiply(o.matrixWorld); p.setFromMatrixPosition(m); sp.set(p, g.boundingSphere.radius * m.getMaxScaleOnAxis());
          if (p.distanceTo(cam.position) <= PHOTO_NEAR + sp.radius && fr.intersectsSphere(sp)) n += per;
        }
      } else if (!o.frustumCulled || fr.intersectsObject(o)) n += per * (g.instanceCount && g.instanceCount < Infinity ? g.instanceCount : 1);
    }
    for (const c of o.children) walk(c);
  };
  walk(scene);
  return Math.round(n);
}
// 同伴模型的面數（含武器），載入後記下，給 budget 用
const photoTris = {};
if (hero) for (const p of hero.party()) hero.loaded(p.id).then((h) => { photoTris[p.id] = triOf(h.holder); }).catch(() => {});
if (photo) document.querySelector('nav.hf')?.insertBefore(photo.button({ className: 'round gp-desk', title: byDevice('合照（P）', '合照') }), document.getElementById('switch'));

// 拖曳轉視角、滾輪／雙指縮放
const drags = new Map();
const cv = renderer.domElement;
cv.addEventListener('pointerdown', (e) => { drags.set(e.pointerId, { x: e.clientX, y: e.clientY }); cv.setPointerCapture(e.pointerId); });
cv.addEventListener('pointermove', (e) => {
  const d = drags.get(e.pointerId); if (!d) return;
  if (drags.size === 2) {
    const [a, b] = [...drags.values()]; const before = Math.hypot(a.x - b.x, a.y - b.y);
    d.x = e.clientX; d.y = e.clientY; const after = Math.hypot(a.x - b.x, a.y - b.y);
    state.dist = T.MathUtils.clamp(state.dist * before / (after || 1), 3.5, 40); return;
  }
  state.camYaw += (e.clientX - d.x) * 0.006; state.pitch = T.MathUtils.clamp(state.pitch + (e.clientY - d.y) * 0.004, -0.15, 1.3);
  d.x = e.clientX; d.y = e.clientY;
});
const up = (e) => drags.delete(e.pointerId);
cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
cv.addEventListener('wheel', (e) => { state.dist = T.MathUtils.clamp(state.dist * (1 + Math.sign(e.deltaY) * 0.1), 3.5, 60); e.preventDefault(); }, { passive: false });

// 畫面大小：每幀比對一次。iPhone 轉向時 resize 可能在新尺寸出來之前就送出，之後不再送，所以不能只靠事件
let viewW = 0, viewH = 0; // 第一幀一定重設：載入中可能已經轉過
function fitView() {
  if (innerWidth === viewW && innerHeight === viewH) return;
  const turned = (innerWidth > innerHeight) !== (viewW > viewH);
  viewW = innerWidth; viewH = innerHeight;
  camera.aspect = viewW / viewH; camera.updateProjectionMatrix(); renderer.setSize(viewW, viewH); post.setSize(viewW, viewH);
  if (turned) { drags.clear(); face.drop(); dispatchEvent(new Event('resize')); } // 再送一次，讓共用觸控介面也換成新方向的排法
  hud.layout.update(true);
}

const stats = () => post.stats; // 整幀：陰影、場景與後製都算
// 主迴圈
const clock = new T.Clock();
const m4 = new T.Matrix4(), v3 = new T.Vector3();
function inputVec() {
  let fx = 0, fy = 0;
  if (hud.open || story.open || shopUI.open || journal.open || life.open || photo?.busy) return [0, 0];
  if (keys.has('KeyW') || keys.has('ArrowUp')) fy += 1;
  if (keys.has('KeyS') || keys.has('ArrowDown')) fy -= 1;
  if (keys.has('KeyA') || keys.has('ArrowLeft')) fx -= 1;
  if (keys.has('KeyD') || keys.has('ArrowRight')) fx += 1;
  const [sx, sy] = shud ? shud.vec() : face.vec();
  return [fx + sx, fy + sy];
}
function moveAngle() { const [fx, fy] = inputVec(); return Math.hypot(fx, fy) > 0.08 ? state.camYaw + Math.atan2(fx, fy) : undefined; }
let rest = null, covered = true, fpsAcc = 0, fpsN = 0, gameTime = 0; // gameTime：遊戲內累計秒數（每幀最多 0.05 秒，慢機器走得比時鐘慢）
const fpsEl = document.getElementById('fps');
function frame() {
  const passed = clock.getDelta(), dt = Math.min(passed, 0.05), t = clock.elapsedTime;
  fpsMeter?.tick(performance.now()); watchSpeed(passed * 1000);
  gameTime += dt;
  fitView();
  // 移動（相對鏡頭方向）
  const [fx, fy] = inputVec();
  const mm = cutting() ? 0 : fight.moveMul();
  const mag = Math.min(1, Math.hypot(fx, fy)) * (mm > 0 ? 1 : 0);
  if (mag > 0.08) {
    unstick(dt);
    const speed = pace.speed({ move: mag, stick: shud ? 0 : Math.hypot(...face.vec()), held: keys.has('ShiftLeft') || keys.has('ShiftRight') || runToggle, boss: fight.tri.engaged && !fight.tri.dead }) * mm;
    const dir = state.camYaw + Math.atan2(fx, fy);
    tryMove(state.x + Math.sin(dir) * speed * dt, state.y + Math.cos(dir) * speed * dt);
    // 腳步聲：依步幅觸發，地面種類依所在區域與是否涉水
    if (speed > 0) stepPhase += speed * dt / (hero ? hero.stepLength(speed) : 0.9);
    if (stepPhase >= 1) { stepPhase -= 1; sfx.play(stepAt(state.x, state.y, state.lastNode || 'nidrat')); }
    if (!fight.busy && !fight.pc.guarding) {
    let dyaw = dir - state.yaw; dyaw = Math.atan2(Math.sin(dyaw), Math.cos(dyaw));
    state.yaw += dyaw * Math.min(1, dt * 12);
    }
  }
  const reading = story.open || hud.open || journal.open || shopUI.open || !!life.open;
  if (reading || photo?.busy) fight.early.drop(); // 開著對話、選單或合照時，先前早按的動作作廢
  if (!reading) entrance.update(dt);
  burst?.update(dt, reading || entrance.entering);
  if (!cutting() && !(reading && !fight.tri.engaged)) fight.update(dt, t); // 特寫期間戰鬥暫停；野外看對話或選單時也停，不會邊看邊挨打
  burst?.draw(reading);
  if (fight.exp !== savedExp) saveExp(store, savedExp = fight.exp);
  story.update(dt, t); sylvern.update(dt);
  if (!cutting()) potions.update(dt); // 任一種特寫期間戰鬥暫停，藥水也暫停
  { const k = potions.pick(), n = k ? bag.count(POTIONS[k].id) : 0, cd = Math.ceil(potions.cooldown); potionBtn.classList.toggle('off', !k); potionN.textContent = cd ? `${cd}s` : k ? `×${n}` : ''; }
  if (life.update() && !story.near && !story.open) { const p = document.getElementById('prompt'); p.classList.add('on'); p.textContent = `E　${life.label(life.near)}`; lifePrompt = true; } else if (lifePrompt && !story.near) { document.getElementById('prompt').classList.remove('on'); lifePrompt = false; }
  loot.update(dt, t, state.x, state.y);
  bossLines.update();
  // 擊敗三頭漩渦後第一次回到尼德拉特：三人的回城台詞（只播一次）
  if (!returnSeen && quest.flag('flag_f085_trihead_defeated') && Math.hypot(state.x, state.y) < 60) {
    returnSeen = true; store.setItem(KEYS.returnSeen, '1'); bossLines.group('return');
  }
  // 踩上或踏下一階時身體在幾格內補上高度差；傳送直接落地
  { const h = groundAt(state.x, state.y), far = Math.hypot(state.x - foot.x, state.y - foot.y), d = foot.h - h;
    foot.off = far > 3 ? 0 : (Math.abs(d) > 0.05 + far * 1.2 && Math.abs(d) < 1.2 ? foot.off + d : foot.off) * Math.exp(-dt * 16);
    Object.assign(foot, { x: state.x, y: state.y, h }); }
  const ph = foot.h + foot.off;
  if (!photo?.busy) {
  player.position.set(state.x, ph + (!hero && mag > 0.08 && !fight.roll ? Math.abs(Math.sin(t * 10)) * 0.06 : 0), -state.y);
  player.rotation.y = -state.yaw;
  rollContacts(ph);
  hero?.update(dt, { time: t, fighting: fight.pc.guarding || !!fight.swing || cutting(), roll: cutting() ? null : fight.roll, tight, slope });
  }
  // 鏡頭
  // 鏡頭被地形擋住時往角色拉近（谷道、岩壁）
  // 背後是崖壁、石門或圓廳外牆：鏡頭停在牆前並抬高往下看，不進岩石裡；離開牆邊後慢慢退回原距離
  const bx = -Math.sin(state.camYaw), by = -Math.cos(state.camYaw); let room = state.dist * Math.cos(state.pitch);
  for (let s = 0.2; s < room; s += 0.3) if (collider.hit(state.x + bx * s, state.y + by * s, 0.25, TALL) || collider.over?.hit(state.x + bx * s, state.y + by * s, 0.25)) { room = Math.max(0.3, s - 0.3); break; }
  camRoom = Math.min(room, camRoom + dt * 8);
  const reach = Math.min(state.dist, camRoom / Math.cos(state.pitch)), lift = Math.min(1.3, (state.dist - reach) * 0.35);
  let cx, cy, ch, d = Math.min(reach, camNear + dt * 8);
  for (; ; d -= 0.2) {
    const cd = d * Math.cos(state.pitch);
    cx = state.x - Math.sin(state.camYaw) * cd; cy = state.y - Math.cos(state.camYaw) * cd;
    ch = ph + 1.6 + lift + d * Math.sin(state.pitch);
    if (d <= 0.6 || (d > 2.5 ? meshTop(cx, cy) + 0.8 < ch : groundAt(cx, cy) + 0.5 < ph + 3.4)) break;
  }
  camNear = d; // 岩坡就在背後時鏡頭靠近主角，不升到岩頂上；離開後慢慢退回
  ch = Math.max(ch, d > 2.5 ? meshTop(cx, cy) + 0.8 : Math.min(ph + 3.4, groundAt(cx, cy) + 0.5));
  { const o = collider.over?.hit(cx, cy, 0.3) || collider.over?.hit(state.x, state.y, 0.3); if (o && lift > 0) ch = Math.min(ch, Math.max(ph + 2.2, o.low - 0.35)); } // 頭上有外挑的岩面
  // 岩洞內：鏡頭壓在洞頂下並拉近
  const inTunnel = tunnel.inside(state.x, state.y);
  if (inTunnel) {
    const roof = heightAt(state.x, state.y) + 4.2;
    if (ch > roof) { const k = Math.max(0.3, (roof - ph - 1.6) / Math.max(0.1, ch - ph - 1.6)); cx = state.x + (cx - state.x) * k; cy = state.y + (cy - state.y) * k; ch = roof; }
  }
  // 鏡頭不進魔物、Boss：共用 follow-camera（#636）的膠囊體射線，擋到即拉近
  {
    const piv = { x: state.x, y: ph + 1.5, z: -state.y }, dx = cx - state.x, dy = ch - piv.y, dz = -cy - piv.z, L = Math.hypot(dx, dy, dz);
    if (L > 0.6) {
      const bodies = [];
      for (const f of foes.list) {
        if (!f.g.visible || Math.hypot(f.x - state.x, f.y - state.y) > L + 4) continue;
        const h = groundAt(f.x, f.y), CAP = { treefolk: [1.1, 3.4], crab: [1.0, 2.0], freshcrab: [1.0, 2.0], mushroom: [0.8, 1.4] }, [r, top] = (CAP[f.kind] || CAP.mushroom).map((v) => v * f.size);
        bodies.push({ capsules: [{ a: { x: f.x, y: h + r * 0.5, z: -f.y }, b: { x: f.x, y: h + top, z: -f.y }, radius: r }] });
      }
      if (boss.g.visible && !boss.g.userData.gone && Math.hypot(boss.x - state.x, boss.y - state.y) < L + 10) bodies.push({ capsules: [{ a: { x: boss.x, y: boss.g.position.y + 2, z: -boss.y }, b: { x: boss.x, y: boss.g.position.y + 8, z: -boss.y }, radius: 3.4 }] });
      if (bodies.length) {
        const dir = { x: dx / L, y: dy / L, z: dz / L }, d = clearDistance(piv, dir, L, { bodies, probeRadius: 0.25, minDistance: 1.2 });
        if (d < L) { cx = piv.x + dir.x * d; ch = piv.y + dir.y * d; cy = -(piv.z + dir.z * d); }
      }
    }
  }
  blds.dark.material.opacity = Math.max(0, Math.min(1, (Math.hypot(camera.position.x - blds.dark.position.x, camera.position.z - blds.dark.position.z) - 9) / 6)); blds.dark.visible = blds.dark.material.opacity > 0; // 走近石門：漆黑的門洞淡出，露出後面的路
  camera.position.set(cx, ch, -cy);
  camera.lookAt(state.x, ph + 1.5, -state.y);
  hallView.update(dt, { off: !!photo?.busy, cut: entrance.entering, holding: drags.size > 0 });
  { // 背後沒有空間：往前看並放寬視角，主角與面前的敵人都在畫面裡。圓廳首領戰與特寫有自己的鏡頭
    const free = !photo?.busy && !cutting() && !entrance.entering && !hallView.weight, back = Math.hypot(camera.position.x - state.x, camera.position.z + state.y), high = camera.position.y - ph;
    const v = free ? wallView.step(dt, { back, high, down: Math.atan2(high - 1.5, back), own: state.pitch, half: LENS * Math.PI / 360, rolling: !!fight.roll }) : wallView.reset();
    if (v) camera.rotation.set(-v.down, -state.camYaw, 0, 'YXZ');
    const fov = v ? v.half * 360 / Math.PI : LENS;
    if (!hallView.weight && Math.abs(camera.fov - fov) > 0.01) { camera.fov = fov; camera.updateProjectionMatrix(); }
  }
  if (entrance.entering) entrance.aim(camera); else if (burst?.cutting) burst.aim(camera, ph); // 特寫鏡頭
  camera.updateMatrixWorld();
  rollDust.update(dt, camera);
  bladeLight?.update(cutting() ? 0 : dt, hero.id, photo?.busy ? () => null : hero.blade);
  { const v = feel.step(dt, hud.open || story.open || cutting()); camera.position.x += v.x; camera.position.y += v.y; camera.position.z += v.z; camera.rotateZ(v.roll); }
  photo?.update(dt); // 合照：鏡頭與三人姿勢，在本層鏡頭之後；下面的距離剔除用合照鏡頭
  if (photo?.busy) photoTrim.update();
  townsfolk.update(player.position, gameHour(state.night), dt, standing);
  hallView.tags();
  shud?.hp(fight.pc.hp, PLAYER.hp);
  skyset.follow(camera);
  sun.position.set(state.x + SUN_DIR.x * 150, ph + SUN_DIR.y * 150, -state.y + SUN_DIR.z * 150); sun.target.position.set(state.x, ph, -state.y);
  { const g = story.target(), id = g === QSPOTS.plate ? 'plate' : g === QSPOTS.lever || g === QSPOTS.spyLever ? 'lever' : null; const bloom = g === QSPOTS.flowers ? 'flowers' : g === QSPOTS.slope ? 'slope' : null, near = g && Math.hypot(state.x - g.x, state.y - g.y) < 40, still = story.open || hud.open || !!photo?.busy; flowers.point(bloom, t); flowerGlow.update(near ? bloom : null, dt, still); goalGlow.update(near ? id : null, dt, still); }
  updateSight(player.position, dt, { indoors: inTunnel || [NODES[7], NODES[8]].some((n) => Math.hypot(state.x - n.x, state.y - n.y) < 40), on: !photo?.busy, foe: hallView.foe });
  moon.position.set(camera.position.x + 240, camera.position.y + 320, camera.position.z - 420); moon.lookAt(camera.position);
  water.userData.uni.uMoon.value.set(240, 320, -420).normalize();
  moonStreak.visible = state.night && water.visible && Math.hypot(state.x - NODES[4].x, state.y - NODES[4].y) < 240;
  if (moonStreak.visible) { moonStreak.position.set(camera.position.x, WATER_LEVEL + 0.05, camera.position.z); moonStreak.rotation.y = Math.atan2(-240, 420); moonStreak.material.map.offset.y = (t * 0.05) % 1; }
  flies.visible = state.night && Math.hypot(state.x - NODES[4].x, state.y - NODES[4].y) < 220; flies.material.userData.t.value = t; flowers.reflect.material.userData.t.value = t;
  // 森林分塊與石窟細網格距離剔除
  { const pc = terrain.children[0]; const bs = pc.userData.sphere; pc.visible = bs.center.distanceTo(camera.position) - bs.radius < scene.fog.far; }
  if (bridgeMerged.length) { const on = Math.hypot(bridgeC.x - camera.position.x, -bridgeC.y - camera.position.z) < scene.fog.far + 60; for (const m of bridgeMerged) m.visible = on; } // R28：合併後的拱橋照舊依距離隱藏
  for (const b of blds.placed) if (!b.merged) b.g.visible = Math.hypot(b.x - camera.position.x, -b.y - camera.position.z) < (lowSpec && b.kind === 'bridge' ? 44 : scene.fog.far + 15); // budget-by-scene：手機流水迴廊只畫近處幾節拱橋
  trees.update(camera, scene.fog.far); flowers.update(camera, scene.fog.far);
  fogCull.update(camera.position, scene.fog.far); smallCull.update(camera.position, 140); streetCull.update(camera.position, look.props);
  flowers.reflect.visible &&= flowers.reflect.material.opacity > 0;
  zones.foam.visible = Math.hypot(camera.position.x - NODES[5].x, -camera.position.z - NODES[5].y + 36) - 50 < scene.fog.far;
  farBuildings?.update(camera.position);
  if (lowSpec) { farFolk ||= story.folk?.length && new FarFolk([...Object.values(story.npcs), ...story.folk].map((n) => n.g)); farFolk?.update?.(camera.position);
    farHero.update(viewH * renderer.getPixelRatio() / (2 * Math.tan(camera.fov * Math.PI / 360) * camera.position.distanceTo(player.position)), !!photo?.busy || cutting()); }
  // 霧團逐一繪製（每團一次呼叫）：只畫 180 公尺內，城鎮街景不再算到霧林道的 40 多團
  // 目標卡 shroud P0：近處霧團（22 公尺內）不擋樹人與玩家
  { // 目標卡 shroud P0：最近的樹人背後留一塊亮霧，把輪廓從背景分出來
    let best = null, bd = 40;
    if (!state.night) for (const f of foes.list) if (f.kind === 'treefolk' && f.g.visible) { const d = Math.hypot(f.x - state.x, f.y - state.y); if (d < bd) { bd = d; best = f; } }
    backFog.visible = !!best;
    if (best) { const dx = best.g.position.x - camera.position.x, dz = best.g.position.z - camera.position.z, L = Math.hypot(dx, dz) || 1; backFog.position.set(best.g.position.x + dx / L * 7, best.g.position.y + 3.2, best.g.position.z + dz / L * 7); }
  }
  for (const sp of mist.group.children) { const d = sp.position.distanceTo(camera.position); sp.visible = d < Math.min(scene.fog.far * 0.9, 180) && (state.night ? d > 12 : d > 30); } // 目標卡 shroud P0：近處霧片避開樹人與玩家
  if (look.grass) grass.update(camera.position, t); else grass.hide();
  water.userData.water.update(dt);
  for (const p of pieces) { const on = Math.hypot(state.x - p.at[0], state.y - p.at[1]) < p.r; for (const m of p.list) m.visible = on; }
  for (const m of fallMats) m.map.offset.y = (t * 0.6) % 1;
  { // P0: dim the cyan floor rings while any red warning is up so it reads clearly
    const warn = fight.foeRings.some((r) => r.g.visible) || Object.values(fight.biteRings).some((r) => r.g.visible);
    hallDim += ((warn ? 1 : 0) - hallDim) * Math.min(1, dt * 8);
    hallSet.ring.material.opacity = (0.6 + Math.sin(t * 1.6) * 0.15) * (1 - 0.94 * hallDim);
  }
  rays.visible = !state.night;
  hallShafts.material.opacity = entrance.entering ? 0.12 : 0.6; if (entrance.entering) hallSet.ring.visible = false; if (life.mesh) life.mesh.visible = !entrance.entering; // 首領特寫：天井光柱調淡，不蓋住頭；地上的環紋與遠處的生活技能標記不入鏡
  lamps.update(player.position);
  water.visible = Math.hypot(camera.position.x - 160, -camera.position.z - 780) < scene.fog.far + 260;
  for (const m of props.meshes) { m.boundingSphere || m.computeBoundingSphere(); m.visible = m.boundingSphere.center.distanceTo(camera.position) - m.boundingSphere.radius < look.props; }
  // 動態：光幕、漩渦、白沫、燈花呼吸
  if (blds.portal) blds.portal.material.opacity = 0.42 + Math.sin(t * 2) * 0.1; // P0：壓低門心白光，保留旋紋
  if (!burst?.cutting) boss.update(dt, state.x, state.y, camera.position);
  cave.swirl.rotation.y = -t * 0.8;
  zones.troughs.forEach((tr, k) => {
    for (let i = 0; i < 12; i++) {
      // 兩槽流速不同：繞回槽慢、順流槽快
      let u = ((t * (tr.dir === 'loop' ? 0.05 : 0.16) + i / 12) % 1), y;
      if (tr.dir === 'loop') { const a = u * Math.PI * 2; y = tr.y1 - 30 + Math.sin(a) * 10; v3.set(tr.x + Math.cos(a) * 0.8, tr.h, -y); }
      else { y = tr.y1 - u * (tr.y1 - tr.y0); v3.set(tr.x + Math.sin(u * 30) * 0.5, tr.h, -y); }
      m4.makeTranslation(v3.x, v3.y, v3.z); zones.foam.setMatrixAt(k * 12 + i, m4);
    }
  });
  zones.foam.instanceMatrix.needsUpdate = true;
  // 區域判定與發現
  const { node, dist } = nearestNode(state.x, state.y);
  const inZone = dist < ZONE_RADIUS;
  // 霧林道：白天壓低能見度、偏藍灰霧與減光
  if (!state.night) {
    const sh = NODES[1], w = Math.max(0, Math.min(1, (170 - Math.hypot(state.x - sh.x, state.y - sh.y)) / 90));
    scene.fog.color.set('#cfe2ee').lerp(fogShroud, w); scene.fog.near = 110 - 70 * w; /* R11 shroud：近處霧變薄，看清樹人與腳下 */ scene.fog.far = FAR - (FAR - 190) * w;
    hemi.intensity = 1.25 - 0.45 * w; sun.intensity = 2.9 - 1.7 * w;
  }
  { // 目標卡 hall R4：石廳內整體壓暗成近黑青，主光留給水晶燈與台座光池
    const h9 = NODES[8], w = Math.max(0, Math.min(1, (70 - Math.hypot(state.x - h9.x, state.y - h9.y)) / 30));
    if (state.night) { hemi.intensity = 1.0; sun.intensity = 0.45; scene.fog.color.set('#122a44'); scene.fog.near = 22; scene.fog.far = FAR * 0.5; }
    if (w > 0) {
      hemi.intensity *= 1 - (lowSpec ? 0.45 : 0.78) * w; sun.intensity *= 1 - 0.9 * w;
      scene.fog.color.lerp(hallFog, w); scene.fog.near = scene.fog.near * (1 - w) + 18 * w; scene.fog.far = scene.fog.far * (1 - w) + 140 * w;
    }
    for (const l of hallSet.lights) l.intensity = 40 + 110 * w;
    hallGlow.visible = w > 0;
    const s8 = NODES[7], cave = state.night ? Math.max(0, Math.min(1, (36 - Math.hypot(state.x - s8.x, state.y - s8.y)) / 12)) : 0; // 夜晚的水流機關房：地面濕暗，黑衣要靠腳邊的光襯出來
    setPeopleLight(state.night ? 1 : w); setLeadLight(state.night ? 1 : w); heroPool.value.set(state.x, -state.y, 0, Math.max(w, 0.8 * cave)); // 主角在暗的石廳裡輪廓有光，黑衣仍是黑的
  }
  { // R29 分區打光與調色：依玩家離各節點距離混合（不加模型、不加燈，桌機走後製、手機只調光強）
    const u = post.comp.uniforms, acc = { sky: [0, 0, 0], tint: [0, 0, 0], sat: 0, vig: 0, con: 0, hemi: 0, sun: 0 }; let tw = 0;
    for (const g of GRADES) {
      if (g.night !== undefined && g.night !== state.night) continue;
      const n = NODES.find((m) => m.id === g.id), w = Math.max(0, Math.min(1, (g.r - Math.hypot(state.x - n.x, state.y - n.y)) / 40));
      if (!w) continue; tw += w;
      for (let i = 0; i < 3; i++) { acc.tint[i] += g.tint[i] * w; acc.sky[i] += (g.sky ? g.sky[i] : 1) * w; }
      acc.sat += g.sat * w; acc.vig += g.vig * w; acc.con += g.con * w; acc.hemi += g.hemi * w; acc.sun += g.sun * w;
    }
    const k = Math.min(1, tw), d = tw > 0 ? 1 / tw : 0, mx = (a, b) => b * (1 - k) + a * d * k;
    u.tint.value.set(mx(acc.tint[0], 1), mx(acc.tint[1], 1), mx(acc.tint[2], 1));
    u.sat.value = mx(acc.sat, 1); u.vig.value = mx(acc.vig, 0.45);
    u.con.value = state.night ? 1 : mx(acc.con, 1); // 加對比會把低於約 0.04 的亮度全切成黑：夜晚的地面與黑衣都在那以下，筆電因此看不見主角（手機沒有這道後製）
    hemi.intensity *= mx(acc.hemi, 1); sun.intensity *= mx(acc.sun, 1);
    skyset.sky.material.color.setRGB(mx(acc.sky[0], 1), mx(acc.sky[1], 1), mx(acc.sky[2], 1)); // R31：迷樹天空偏藍、提亮
    // 天氣（weather.js）：洞裡、圓廳與石窟谷道有岩頂，不下雨
    const by = (id, r) => { const n = NODES.find((m) => m.id === id); return Math.max(0, Math.min(1, (r - Math.hypot(state.x - n.x, state.y - n.y)) / 40)); };
    weather.update(dt, { hour: gameHour(state.night), covered: inTunnel || by('hall', 60) > 0 || by('sluice', 60) > 0, mist: by('shroud', 110), light: { fog: scene.fog, sun, hemi, sky: skyset.sky.material.color, ridges: skyset.ridges.children } }); sfx.rain(weather.rain); sfx.flow(flowAt(state.x, state.y));
  }
  if (dist < 40) hud.discover(node.id);
  if (dist < 40) quest.unlock('zones', node.id);
  if (dist < 40 && state.lastNode !== node.id) store.setItem(KEYS.place, state.lastNode = node.id);
  music.update(dt);
  if (!(fight.tri.engaged && !fight.tri.dead)) music.play(zoneTrack(node.id));
  hud.update(state, state.yaw, node, inZone);
  face.update(dt);
  if (lowSpec) chiefLight(entrance.entering);
  if (covered) return; // 載入畫面還蓋著：只決定看得到什麼，不畫
  if (dark === 'new') { rest.settle(); dark = 'wait'; }
  rest.update(dt);
  if (dark && rest.waiting) { requestAnimationFrame(frame); return; }
  dark = '';
  post.render(scene, camera);
  fpsAcc += dt; fpsN++;
  if (fpsAcc > 1) { fpsEl.textContent = `${Math.round(fpsN / fpsAcc)} fps · ${stats().calls} calls · ${(stats().triangles / 1000).toFixed(1)}k tris`; fpsAcc = fpsN = 0; }
  requestAnimationFrame(frame);
}
rest = createFloorRest({ renderer, scene, camera, state, low: lowSpec, far: FAR, pieces, props: props.meshes, look: () => look, story, foes, boss, townsfolk, town: TOWN, flowers, blds, merged: scene.children.filter((o) => /-merged$/.test(o.name)), sky: skyset.maps, heroes });
// 進場前編好看得到的著色器，第一個畫面也在載入畫面底下畫完，才把它拿掉
frame(); rest.settle(); dark = '';
{ const list = []; scene.traverseVisible((o) => { if (o.material) list.push(o); });
  await loading.begin('paint', 1);
  await sendTextures({ list, send: (x) => renderer.initTexture(x), at: (n, all) => loading.count(n, all), wait: () => loading.say('') });
  await loading.begin('draw', list.length ? 1 : 0, '顯示卡在準備，第一次來會久一點');
  await warmShaders({ list, compile: (o) => post.as(() => renderer.compile(o, camera, scene)), programs: () => renderer.info.programs, at: (n, all) => loading.count(n, all) }); }
hud.setWorld(mapWorld({ collider, placed: blds.placed, forest: trees.kinds.map((k) => ({ kind: k.near[0].name.split(':')[0], arr: k.arr })) }));
await loading.say('就快好了');
covered = false; settledAt = performance.now(); dynres.reset(settledAt); // 載入時間不算卡頓
frame(); requestAnimationFrame(() => loading.end());
live.hud = hud; if (store.problem()) hud.flash(store.problem());

// 測試與截圖用
window.__f085 = {
  scene, renderer, camera, state, place: (x, y, yaw) => { state.x = x; state.y = y; state.yaw = state.camYaw = yaw; },
  travel: (id) => travel(NODES.find((n) => n.id === id || n.n === id)), nodes: NODES, setNight, hud,
  hero, burst, entrance, hallView, switchHero, photo, townsfolk, weather, photoEstimate: () => photoEstimate, sylvern, get rest() { return rest; }, collider, foes, boss, blds, fight, story, quest, music, sfx, journal, bag, loot, bossLines, shop, shopUI, wallet, store, life, LIFE_DATA, tools, potions, usePotion,
  blocked: (x, y) => collider.blocked(x, y, 0.4), ground: groundAt, canClimb,
  get gameTime() { return gameTime; },
  get quality() { return { level, trim, scale: dynres.scale, ratio: renderer.getPixelRatio(), fixed: fixedLevel, ...look }; },
  post, perf: () => ({ ...stats(), geometries: renderer.info.memory.geometries, textures: renderer.info.memory.textures, trees: forest.total, flowers: flowers.count, foes: foes.list.length, buildings: blds.placed.length, colliders: collider.count, buildMs: Math.round(buildMs) }),
  ready: true,
};
