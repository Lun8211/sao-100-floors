// 第 10 層核心入口（乾淨重寫架構，對齊 /workspace/VISUAL_BENCHMARK_SPEC.md）
import * as THREE from 'three';
import { launchLinkStartLogin } from '../../../../shared/link-start-login.js';
import { initFloor10Visuals } from '../visuals/index.js';

import { createLighting, precompileShaders } from './lighting.js';
import { buildWorld } from './world.js';
import { createPlayer } from './player.js';
import { createCameraController, VIEW_PRESETS } from './camera.js';
import { createFloorAudio } from './audio.js';
import { createFloorSave } from './save.js';
import { createSharedMenu } from './ui.js';
import { startDynres } from './dynres.js';
import { createInputController } from './input.js';
import { mountContent } from './contentBridge.js';

const params = new URLSearchParams(location.search);
const isPhone = params.get('quality') === 'phone' ||
  matchMedia('(pointer:coarse)').matches ||
  Math.min(innerWidth, innerHeight) <= 500;
const snowOn = params.get('snow') === '1';

// LINK START 開場（截圖驗收 ?shot= 或 ?nolinkstart 時略過）
if (!params.has('shot') && !params.has('nolinkstart')) {
  launchLinkStartLogin({ floorNumber: 10, floorTitle: '和風竹林與武士之城', allowCustomId: true });
}

// 1. WebGLRenderer + Scene + Camera（對齊標竿）
const glContainer = document.getElementById('gl');
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
const basePR = isPhone ? Math.min(devicePixelRatio || 1, 1.0) : Math.min(devicePixelRatio || 1, 1.35);
renderer.setPixelRatio(basePR);
renderer.setSize(innerWidth, innerHeight);
renderer.info.autoReset = false;
glContainer.appendChild(renderer.domElement);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(54, innerWidth / innerHeight, 0.25, 420);

// 2. 電影級光影管線（aincrad-lighting.js：4× MSAA + Depth Contact AO + 1/4 Bloom + ACES）
const lighting = createLighting(renderer, scene, camera, { isPhone, snow: snowOn });

// 3. 視覺模組（濕潤石板 PBR、固定 4 點光源池、主角補光／輪廓光、第 74 層劍技 VFX、SAO HUD）
//    依 VISUALS_CONTRACT.md 在 compileAsync 之前初始化，讓光源池一次編譯完成
let camCtrl = null;
let player = null;
let inputCtrl = null;

const visuals = initFloor10Visuals({
  THREE,
  scene,
  camera,
  renderer,
  quality: isPhone ? 'phone' : 'desktop',
  locale: 'zh-TW',
  materialsOptions: {
    addDapple: true,
    dapple: { center: [0, -24], width: 60, depth: 50 },
  },
  hudOptions: {
    onCameraPreset: (preset) => {
      if (camCtrl && preset?.id) setView(preset.id);
    },
    onTeleport: (target) => {
      if (!player || !target) return;
      if (Number.isFinite(target.x)) player.state.px = target.x;
      if (Number.isFinite(target.z)) player.state.pz = target.z;
      player.syncTransform();
      camCtrl?.releaseView();
      lighting.invalidateShadow(player.state.px, player.state.pz);
    },
    onSkill: (id) => {
      if (id === 'skill') inputCtrl?.trigger('attack');
      else if (id === 'burst') inputCtrl?.trigger('burst');
      else if (id === 'feint') inputCtrl?.trigger('feint');
    },
  },
});

// 4. 世界場景（InstancedMesh + 靜態幾何合併）與燈籠光源池註冊
const world = buildWorld(scene, visuals.materials, { isPhone, snow: snowOn });
visuals.materials?.setLanternAnchors?.(world.lanternAnchors);
visuals.materials?.setSheenLamps?.(world.lanternAnchors);

// 5. 主角（hero_kirito_floor001，身高 1.74 m）＋ S21 跟隨鏡頭（距離 5.4 m）
player = createPlayer(scene, world, {
  isPhone,
  onAvatarReady: (avatarGroup) => {
    visuals.bindHero(avatarGroup);
    lighting.invalidateShadow(player.state.px, player.state.pz);
  },
});
visuals.bindHero(player.group);
camCtrl = createCameraController(camera, world);

// 6. 共用動態解析度、音效、存檔、選單、輸入
const dynres = startDynres(renderer, { basePixelRatio: basePR });
const audio = createFloorAudio();
const saveApi = await createFloorSave({
  onNotice: (notice) => console.info('[floor-010] save notice:', notice?.zh || notice),
});

let content = null;
const menu = createSharedMenu({
  onQuality: (q) => {
    const pr = q === 'detail' ? Math.min(devicePixelRatio || 1, 1.55) : q === 'smooth' ? 0.85 : basePR;
    dynres.setBasePixelRatio(pr);
  },
  onMute: (m) => audio.setMuted(m),
  onVolume: (kind, val) => audio.setVolume(kind, val),
  onSave: async () => {
    const snap = {
      px: player.state.px,
      pz: player.state.pz,
      yaw: player.state.yaw,
      php: player.state.php,
      flags: { ...player.state.flags },
    };
    const ok = await saveApi.save(snap, content?.onSave?.());
    menu.toast(ok ? '已寫入共用存檔（aincrad-save）。' : '共用存檔寫入失敗。');
  },
  onLoad: async () => {
    const data = await saveApi.load();
    if (!data) { menu.toast('尚無共用存檔。'); return; }
    if (Number.isFinite(data.px)) player.state.px = data.px;
    if (Number.isFinite(data.pz)) player.state.pz = data.pz;
    if (Number.isFinite(data.yaw)) player.state.yaw = data.yaw;
    if (Number.isFinite(data.php)) player.state.php = data.php;
    if (data.flags) player.state.flags = { ...data.flags };
    player.syncTransform();
    const extra = await saveApi.loadContent();
    if (extra) content?.onLoad?.(extra);
    lighting.invalidateShadow(player.state.px, player.state.pz);
    menu.toast('已續玩共用存檔。');
  },
  isBlockedByOverlay: () => !!visuals.hud?.mapOpen,
});

inputCtrl = createInputController({
  canvas: renderer.domElement,
  onLook: (dyaw, dpitch) => {
    player.state.yaw += dyaw;
    camCtrl.setPitch(dpitch);
  },
  onAction: (act) => {
    if (menu.paused) return;
    player.handleAction(act);
    const pos = [player.state.px, 1.5, player.state.pz];
    if (act === 'attack' || act === 'burst') {
      audio.play(act === 'burst' ? 'burst' : 'swing', pos);
      visuals.vfx?.slash?.({
        position: { x: player.state.px, y: 1.25, z: player.state.pz },
        yaw: player.state.yaw,
        heavy: act === 'burst',
      });
      visuals.vfx?.skillName?.({
        name: act === 'burst' ? ['爆發', 'Burst'] : ['水平斬', 'Horizontal'],
        position: { x: player.state.px, y: 2.35, z: player.state.pz },
      });
    } else if (act === 'dodge') audio.play('dodge', pos);
    else if (act === 'parry') audio.play('parry', pos);
  },
  onMoveStart: () => {
    if (!params.has('shot')) camCtrl.releaseView();
  },
});

// 7. 直接靜態匯入並初始化隊友內容模組（js/content/index.js）
content = mountContent({
  THREE,
  scene,
  camera,
  document,
  quality: isPhone ? 'phone' : 'desktop',
  isPhone,
  getModelTemplate: (id) => world.manifest?.templates?.get(id) || null,
  player: player.state,
  state: player.state,
  getPlayerPosition: () => ({ x: player.state.px, y: 0, z: player.state.pz }),
  audio: {
    play: (name) => audio.play(name, [player.state.px, 1.5, player.state.pz]),
    playAt: (url, pos, opts) => audio.playAt(url, pos, opts),
  },
  hud: {
    toast: (text) => menu.toast(text),
    dialog: (opts) => menu.showDialog(opts),
    showClear: (text) => menu.toast(text || 'CONGRATULATIONS! 第 10 層攻略完成'),
  },
  damagePlayer: (amount) => {
    if (player.state.iframeT > 0) return;
    player.state.php = Math.max(0, player.state.php - amount);
    visuals.vfx?.damage?.({ value: Math.round(amount), position: { x: player.state.px, y: 1.8, z: player.state.pz }, player: true });
    audio.play('hit', [player.state.px, 1.5, player.state.pz]);
  },
  setFlag: (name, value) => { player.state.flags[name] = value; },
  locale: 'zh-TW',
});

// 8. 驗收機位函式與 window.__demo 暴露
function setView(view) {
  camCtrl.applyView(view, player, (x, z) => lighting.invalidateShadow(x, z));
}

// 依 URL ?shot= 設定初始機位
const shot = params.get('shot');
if (shot === 'town') setView(snowOn ? 'snow-town' : 'taketori-town');
else if (shot === '1' || shot === 'torii' || shot === 'torii-approach') setView('torii-approach');
else if (shot === 'maze') setView('bamboo-labyrinth');
else if (shot === 'boss') setView('boss-arena');
else player.syncTransform();

// 背景預編譯 shader；驗收要等 PBR 地標與主角就緒後才暴露 __demo，避免 6 秒 settle 拍到佔位幾何
const compiled = precompileShaders(renderer, scene, camera).then((how) => {
  document.documentElement.dataset.shaderPrecompile010 = how;
  return how;
}).catch((err) => {
  console.error('[floor-010] shader precompile failed:', err);
  return 'failed';
});

const avatarReady = player.loadAvatar();
const landmarksReady = world.loadLandmarks();
const bossReady = content?.handle?.ready || Promise.resolve();
Promise.allSettled([avatarReady, landmarksReady, bossReady]).then((results) => {
  for (const r of results) {
    if (r.status === 'rejected') console.error('[floor-010] startup asset failed:', r.reason);
  }
  window.__demo = {
    renderer,
    scene,
    camera,
    setView,
    compiled,
    crystalAllowed: () => player.state.php > 0 && Math.hypot(player.state.px, player.state.pz - 47) <= 12,
  };
  document.documentElement.dataset.floor010Demo = 'ready';
}).catch((err) => {
  console.error('[floor-010] demo ready gate failed:', err);
  window.__demo = { renderer, scene, camera, setView, compiled };
});

let hitStopT = 0;
content?.handle?.on?.('monsterHit', (info) => {
  const m = content.handle.combat?.monsters?.find((x) => x.uid === info?.uid);
  const pos = m ? { x: m.x, y: 1.15, z: m.z } : { x: player.state.px, y: 1.2, z: player.state.pz };
  visuals.vfx?.damage?.({ value: info?.damage ?? 0, position: pos, heavy: !!info?.elite });
  visuals.vfx?.sparks?.({ position: pos, heavy: !!info?.elite });
  hitStopT = Math.max(hitStopT, 0.07);
});
content?.handle?.on?.('monsterDefeated', (info) => {
  const m = content.handle.combat?.monsters?.find((x) => x.uid === info?.uid);
  const pos = m ? { x: m.x, y: 0.9, z: m.z } : { x: player.state.px, y: 0.9, z: player.state.pz };
  visuals.vfx?.shatter?.({ position: pos, count: isPhone ? 28 : 42, exp: info?.xp });
});
content?.handle?.on?.('bossShatter', () => {
  visuals.vfx?.shatter?.({ position: { x: 0, y: 1.1, z: -72 }, count: isPhone ? 48 : 90, size: 1.35 });
  hitStopT = Math.max(hitStopT, 0.12);
});

addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
});

// 9. 主迴圈（每幀 dt 上限 0.05 s）
let lastNow = performance.now();
let gameHour = 9.2;

function loop(now) {
  requestAnimationFrame(loop);
  const frameMs = now - lastNow;
  let dt = Math.min(0.05, Math.max(0, frameMs / 1000));
  lastNow = now;
  dynres.sample(now, frameMs);
  if (hitStopT > 0) {
    hitStopT = Math.max(0, hitStopT - dt);
    dt *= 0.12;
  }

  const paused = menu.paused;
  if (!paused) gameHour = (gameHour + dt * (1 / 60)) % 24;

  const moveVec = inputCtrl.getMoveVector();
  const frameInput = inputCtrl.consumeFrameInput();
  player.update(dt, moveVec, paused);
  world.update(dt, camera);
  camCtrl.update(dt, player);

  const zone = world.zoneAt(player.state.px, player.state.pz);
  const weather = snowOn ? 'overcast_bamboo_shade' : 'clear_morning_mist';
  const wetness = snowOn ? 0.35 : 0.25;

  lighting.update(dt, { hour: gameHour, weather, playerX: player.state.px, playerZ: player.state.pz, zone });
  audio.update({ x: player.state.px, z: player.state.pz }, player.state.yaw, zone);

  // 傳入完整 state 給隊友內容模組（player, hour, weather, zone, paused, noise, iframeT, input）
  content.update(dt, {
    player: {
      x: player.state.px,
      z: player.state.pz,
      px: player.state.px,
      pz: player.state.pz,
      yaw: player.state.yaw,
      hp: player.state.php,
      maxHp: player.state.maxHp,
      php: player.state.php,
      iframeT: player.state.iframeT,
      running: player.state.running,
    },
    hour: gameHour,
    weather,
    zone,
    camera,
    paused,
    noise: player.state.noise,
    iframeT: player.state.iframeT,
    input: frameInput,
  });

  // 更新視覺模組（材質濕度、光源池、主角補光、VFX、SAO HUD）
  visuals.update(dt, {
    player: {
      x: player.state.px,
      z: player.state.pz,
      yaw: player.state.yaw,
      php: player.state.php,
      burstT: player.state.burstT,
    },
    hp: { now: player.state.php, max: player.state.maxHp },
    sp: { now: player.state.sp, max: player.state.maxSp },
    wetness,
    lanternGlow: snowOn ? 1.38 : 1.0,
    paused,
    camera,
  });

  renderer.info.reset();
  lighting.render();
}

requestAnimationFrame(loop);
document.documentElement.dataset.floor010Core = 'ready';

